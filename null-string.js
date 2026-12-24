'use strict';

(() => {
  const preview = document.currentScript.dataset.preview;
  const canvas = preview ? document.getElementById(preview) : document.querySelector('.model canvas');
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return;

  const turn = Math.PI * 2;
  const resolution = 288;
  const width = 1000;
  const height = 720;
  let extent;

  // In temporal gauge each generator is X(t,s) = (t, r(s) + t n(s)).
  // The two terms of n form an orthonormal frame perpendicular to r'(s).
  // Thus |n| = 1 and n · (r' + t n') = 0 throughout the sweep.
  const generators = Array.from({ length: resolution }, (_, i) => {
    const s = turn * i / resolution;
    const x = Math.cos(s);
    const y = Math.sin(s);
    const z = 0.39 * Math.sin(2 * s) + 0.05 * Math.cos(3 * s);
    const slope = 0.78 * Math.cos(2 * s) - 0.15 * Math.sin(3 * s);
    const twist = 1.32 + 0.51 * Math.sin(s + 0.5);
    const radial = Math.cos(twist);
    const normal = Math.sin(twist) / Math.hypot(1, slope);
    return {
      x, y, z,
      nx: radial * x + normal * slope * y,
      ny: radial * y - normal * slope * x,
      nz: normal,
      u: 0, v: 0, depth: 0, du: 0, dv: 0, dz: 0
    };
  });

  function setCamera(yaw, pitch, roll) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    let reach = 1;
    for (const point of generators) {
      const u = cy * point.x - sy * point.y;
      const y = sy * point.x + cy * point.y;
      const v = sp * y - cp * point.z;
      point.u = cr * u - sr * v;
      point.v = sr * u + cr * v;
      point.depth = cp * y + sp * point.z;

      const du = cy * point.nx - sy * point.ny;
      const dy = sy * point.nx + cy * point.ny;
      const dv = sp * dy - cp * point.nz;
      point.du = cr * du - sr * dv;
      point.dv = sr * du + cr * dv;
      point.dz = cp * dy + sp * point.nz;
      // Fit the entire sweep even when the camera is dragged above the loop.
      for (const t of [-0.4, 0.4]) {
        const distance = 1 - (point.depth + t * point.dz) / 5;
        const yExtent = Math.abs(point.v + t * point.dv) / distance;
        reach = Math.max(reach, yExtent);
      }
    }
    extent = 331 / reach;
  }

  function arc(start, time, brush, lineWidth, alpha) {
    context.strokeStyle = brush;
    context.lineWidth = lineWidth;
    context.globalAlpha = alpha;
    context.beginPath();
    for (let i = 0; i <= resolution / 2; i++) {
      const p = generators[(i + start) % resolution];
      const scale = extent / (1 - (p.depth + time * p.dz) / 5);
      context.lineTo((p.u + time * p.du) * scale, (p.v + time * p.dv) * scale);
    }
    context.stroke();
  }

  // Use a repeatable distribution of fibres and point sources, so that
  // resizing or pausing a frame never regenerates the texture.
  let seed = 1127;
  function random() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }
  const fibers = Array.from({ length: 116 }, () => {
    const t = 2 * random() - 1;
    return {
      time: t * 0.385,
      width: 0.47 + 1.14 * random() ** 2,
      brightness: (0.18 + random() ** 2 * 0.58) * (1 - t ** 4)
    };
  });

  function glow(color) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 96;
    const paint = tile.getContext('2d');
    const gradient = paint.createRadialGradient(48, 48, 0, 48, 48, 48);
    for (const [radius, opacity] of [[0, 1], [0.1, 0.84], [0.25, 0.45], [0.5, 0.12], [1, 0]]) {
      gradient.addColorStop(radius, 'rgba(' + color + ',' + opacity + ')');
    }
    paint.fillStyle = gradient;
    paint.fillRect(0, 0, 96, 96);
    return tile;
  }
  const shadow = glow('0,0,3');
  const amber = glow('255,153,65');
  const blue = glow('31,144,215');
  const rose = glow('219,99,64');
  const sparks = Array.from({ length: 2800 }, () => ({
    index: Math.floor(random() * resolution),
    time: (random() * 2 - 1) * 0.48,
    offset: random() * turn,
    size: 0.45 + 2.08 * random() ** 4,
    speed: random() * 0.8 + 0.4
  }));

  function drawLight(start, time, clock) {
    for (let j = 0; j < resolution / 2; j += 2) {
      const i = (start + j) % resolution;
      const p = generators[i];
      const scale = extent / (1 - (p.depth + time * p.dz) / 5);
      const x = (p.u + time * p.du) * scale;
      const y = (p.v + time * p.dv) * scale;
      const power = 0.5 + 0.5 * Math.sin(i * turn / resolution * 5 + clock * 0.72);
      context.globalAlpha = 0.063 + power * 0.072;
      context.drawImage(x > 40 ? rose : blue, x - 119, y - 119, 238, 238);
      context.globalAlpha = 0.14 + power * 0.23;
      context.drawImage(amber, x - 29, y - 29, 58, 58);
    }
  }

  function drawDust(time, clock) {
    context.fillStyle = '#b9eaff';
    for (const particle of sparks) {
      const p = generators[particle.index];
      const phase = particle.offset + clock * particle.speed;
      const t = particle.time + 0.055 * Math.sin(phase);
      const scale = extent / (1 - (p.depth + t * p.dz) / 5);
      const x = (p.u + t * p.du) * scale;
      const y = (p.v + t * p.dv) * scale;
      const size = particle.size;
      context.globalAlpha = (0.48 + 0.44 * Math.cos(phase)) * (1 - Math.abs(t));
      if (Math.abs(t - time) < 0.05 && size > 1.3) {
        const radius = size * 5;
        context.drawImage(amber, x - radius, y - radius, radius * 2, radius * 2);
      }
      context.fillRect(x - size / 2, y - size / 2, size, size);
    }
  }

  function render(clock, yaw, pitch, roll) {
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, canvas.width / 2, canvas.height / 2);
    context.clearRect(-width / 2, -height / 2, width, height);
    context.globalCompositeOperation = 'lighter';
    context.lineJoin = 'round';
    setCamera(yaw, pitch, roll);
    const time = 0.20 * Math.sin(clock * 0.5);
    const spectrum = context.createLinearGradient(-340, 0, 340, 0);
    spectrum.addColorStop(0, '#63effa');
    spectrum.addColorStop(0.38, '#358dff');
    spectrum.addColorStop(0.72, '#9587f2');
    spectrum.addColorStop(1, '#ffb269');
    const offset = Math.round(yaw / turn * resolution);
    const near = (resolution - offset % resolution) % resolution;
    const far = (near + resolution / 2) % resolution;
    drawRibbon(far, time, clock, spectrum, 0.76);

    // A translucent foreground ribbon dims the more distant strand as they cross.
    context.globalCompositeOperation = 'source-over';
    for (let i = 0; i < resolution / 2; i += 2) {
      const p = generators[(near + i) % resolution];
      const scale = extent / (1 - (p.depth + time * p.dz) / 5);
      const x = (p.u + time * p.du) * scale;
      const y = (p.v + time * p.dv) * scale;
      context.globalAlpha = 0.55 * Math.sin(i * turn / resolution) ** 2;
      context.drawImage(shadow, x - 119, y - 119, 238, 238);
    }
    context.globalCompositeOperation = 'lighter';
    drawRibbon(near, time, clock, spectrum, 1);
    drawDust(time, clock);
  }

  function drawRibbon(start, time, clock, spectrum, strength) {
    drawLight(start, time, clock);
    for (const fiber of fibers) {
      const distance = Math.abs(fiber.time - time);
      const opacity = fiber.brightness * (0.5 + 0.46 * Math.exp(-9 * distance));
      arc(start, fiber.time, spectrum, fiber.width, opacity * strength);
    }
    arc(start, time, '#ffa446', 17, 0.06 * strength);
    arc(start, time, '#ffb46b', 7, 0.23 * strength);
    arc(start, time, '#ffdb8f', 3, 0.8 * strength);
    arc(start, time, '#fffbe6', 1.4, strength);
  }

  const model = canvas.parentElement;
  const poster = model.querySelector('img');

  function drawFrame(elapsed, yawOffset, pitchOffset) {
    const yaw = -0.12 + yawOffset + 0.39 * Math.sin(elapsed * 0.18);
    const pitch = 0.11 + pitchOffset + 0.14 * Math.sin(elapsed * 0.31);
    render(elapsed, yaw, pitch, -0.24 + 0.06 * Math.sin(elapsed * 0.23));
    poster.hidden = true;
  }

  if (preview) {
    window.registerAtlasPreview(canvas, (time, x, y) => drawFrame(time, x * .53, y * .38));
    return;
  }

  // Playback
  const motion = document.getElementById('motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches;
  let visible = false;
  let frame = 0;
  let lastFrame = 0;
  let elapsed = 0;
  let yawOffset = 0;
  let pitchOffset = 0;
  let drag = null;

  function paint() {
    drawFrame(elapsed, yawOffset, pitchOffset);
  }

  function animate(now) {
    frame = requestAnimationFrame(animate);
    const delta = now - lastFrame;
    if (delta < 1000 / 32) return;
    lastFrame = now;
    elapsed += Math.min(delta, 80) / 1000;
    paint();
  }

  function syncPlayback() {
    motion.classList.toggle('paused', paused);
    motion.title = paused ? 'Play animation' : 'Pause animation';
    motion.setAttribute('aria-label', motion.title);
    if (paused || !visible || document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else if (!frame) {
      lastFrame = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }

  function rotate(yaw, pitch) {
    yawOffset = yaw % turn;
    pitchOffset = Math.max(-1.45, Math.min(1.23, pitch));
    if (paused) paint();
  }

  model.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    model.setPointerCapture(event.pointerId);
    drag = { x: event.clientX, y: event.clientY, yaw: yawOffset, pitch: pitchOffset };
  });
  model.addEventListener('pointermove', event => {
    if (!drag || !model.hasPointerCapture(event.pointerId)) return;
    const radians = turn / model.clientWidth;
    rotate(drag.yaw + (event.clientX - drag.x) * radians,
           drag.pitch + (event.clientY - drag.y) * radians);
  });
  model.addEventListener('lostpointercapture', () => { drag = null; });
  model.addEventListener('keydown', event => {
    const step = Math.PI / 18;
    const offsets = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0],
      ArrowUp: [0, -step], ArrowDown: [0, step]
    };
    if (event.key === 'Home') {
      rotate(0, 0);
    } else if (Object.hasOwn(offsets, event.key)) {
      const [yaw, pitch] = offsets[event.key];
      rotate(yawOffset + yaw, pitchOffset + pitch);
    } else {
      return;
    }
    event.preventDefault();
  });

  new ResizeObserver(() => {
    const target = Math.round(model.clientWidth * Math.min(2, devicePixelRatio));
    canvas.width = Math.min(target, 1440);
    canvas.height = Math.round(canvas.width * height / width);
    if (poster.hidden) paint();
  }).observe(model);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncPlayback();
  }).observe(model);
  document.addEventListener('visibilitychange', syncPlayback);
  reduced.addEventListener('change', () => {
    paused = reduced.matches;
    syncPlayback();
  });
  motion.addEventListener('click', () => {
    paused = !paused;
    syncPlayback();
  });
  model.tabIndex = 0;
  model.classList.add('interactive');
  motion.hidden = false;
  syncPlayback();
})();
