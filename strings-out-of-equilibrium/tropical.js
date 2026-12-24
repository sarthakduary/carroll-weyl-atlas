'use strict';

(() => {
  const preview = document.currentScript.dataset.preview;
  const canvas = preview ? document.getElementById(preview) : document.querySelector('.model canvas');
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) return;

  const turn = Math.PI * 2;
  const width = 1000;
  const height = 720;
  const segments = 84;

  let seed = 1127;
  function random() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }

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
  const sea = { light: '#a4f5ee', ink: '#28bcbb', glow: glow('22,162,184') };
  const honey = { light: '#ffe6ad', ink: '#ed9041', glow: glow('255,148,52') };
  const iris = { light: '#c6baff', ink: '#695dff', glow: glow('100,80,245') };

  // Cross sections are Cassini ovals. The two complex square roots below
  // trace opposite halves of one closed string before the pinch, then trace
  // two separate closed strings. At the join they meet in a figure eight.
  function section(t, sign) {
    const r = Math.abs(t);
    const outer = 113 + (t < 0 ? 57 * r ** 2 : 138 * r ** 1.54);
    const split = 4750 * t * (1 + 1.4 * Math.min(0, t) ** 2) ** 2;
    const center = (outer * outer + split) / 2;
    const orbit = (outer * outer - split) / 2;
    const twist = 0.57 * t + 0.21 * Math.sin(4.2 * t);
    const cos = Math.cos(twist), sin = Math.sin(twist);
    const x = 332 * t;
    const dy = 7 * Math.sin(4.2 * t);
    const dz = -54 * Math.sin(3 * t);
    const axisY = Math.max(0, t) * sign * 198;
    const axisZ = Math.max(0, t) * sign * 52;
    const points = [];
    for (let i = 0; i <= segments; i++) {
      const a = turn * (i / segments - 0.5);
      const re = center + orbit * Math.cos(a);
      const im = orbit * Math.sin(a);
      const length = Math.hypot(re, im);
      const y = sign * Math.sqrt(Math.max(0, length + re) / 2);
      const z = sign * Math.sign(im) * Math.sqrt(Math.max(0, length - re) / 2);
      const ripple = 1 + r ** 2 * (0.04 * Math.sin(2 * a) - 0.025 * Math.cos(3 * a));
      const flare = (14 * Math.sin(a + 0.2) - (t > 0 ? 0.25 * z : 0)) * r * r;
      points.push({
        x: x + flare, axisX: x * 1.14,
        y: (y * cos - z * sin) * ripple + dy,
        z: (y * sin + z * cos) * ripple + dz,
        axisY, axisZ, u: 0, v: 0
      });
    }
    return { t, points };
  }

  const steps = 70;
  function sleeve(sign) {
    const rings = [];
    for (let i = -steps; i <= steps; i++) rings.push(section(i / steps, sign));
    return { rings, color: sign < 0 ? honey : iris };
  }
  const sleeves = [sleeve(-1), sleeve(1)];
  const dust = Array.from({ length: 1850 }, () => ({
    s: random(), phase: random() * turn,
    index: Math.floor(random() * segments), size: 0.55 + random() ** 4 * 1.70,
    velocity: 0.03 + random() * 0.06, spread: random() ** 3 * 65
  }));
  const lines = Array.from({ length: 2 * steps + 1 }, () => 0.074 + random() ** 3 * 0.30);
  const threads = Array.from({ length: segments }, () => 0.056 + random() ** 4 * 0.54);

  function project(yaw, pitch, roll, contraction) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    let fit = 1;
    for (const { rings } of sleeves) {
      for (const { points } of rings) {
        for (const p of points) {
          const x = p.x + (p.axisX - p.x) * contraction;
          const y = p.y + (p.axisY - p.y) * contraction;
          const z = p.z + (p.axisZ - p.z) * contraction;
          const horizontal = cy * x + sy * z;
          const depth = -sy * x + cy * z;
          const vertical = cp * y - sp * depth;
          const scale = 0.97 / (1 - (sp * y + cp * depth) / 1700);
          p.u = (cr * horizontal - sr * vertical) * scale;
          p.v = (sr * horizontal + cr * vertical) * scale;
          fit = Math.max(fit, Math.abs(p.v) / 311, Math.abs(p.u) / 413);
        }
      }
    }
    context.scale(1 / fit, 1 / fit);
  }

  function stroke(color, thickness, brightness) {
    context.strokeStyle = color;
    context.lineWidth = thickness;
    context.globalAlpha = brightness;
    context.stroke();
  }
  function arc(ring) {
    context.beginPath();
    for (const p of ring.points) context.lineTo(p.u, p.v);
  }
  function halo(p, tile, radius, alpha) {
    if (alpha < 0.012) return;
    context.globalAlpha = alpha;
    context.drawImage(tile, p.u - radius, p.v - radius, 2 * radius, 2 * radius);
  }

  function illuminate(ring, color, strength) {
    const radius = ring.t < 0 ? 32 : 25;
    for (let i = 0; i < segments; i += 3) {
      const p = ring.points[i];
      halo(p, color.glow, radius * 3.0, 0.1 * strength);
      halo(p, color.glow, radius, 0.31 * strength);
    }
    arc(ring);
    stroke(color.ink, 13, 0.11 * strength);
    stroke(color.light, 5, 0.35 * strength);
    stroke('#fffbea', 1.8, strength);
  }

  function drawSurface({ rings, color }, phase, opacity) {
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      const palette = ring.t < 0 ? sea : color;
      if (i % 6 === 0) {
        for (let j = 0; j < segments; j += 10) {
          halo(ring.points[j], palette.glow, 99, 0.032 * opacity);
        }
      }
      arc(ring);
      stroke(palette.light, 0.76, lines[i] * (i % 10 === 0 ? 2.0 : 0.63) * opacity);
    }

    const start = rings[0].points[segments / 2];
    const end = rings[2 * steps].points[segments / 2];
    const gradient = context.createLinearGradient(start.u, start.v, end.u, end.v);
    gradient.addColorStop(0, sea.light);
    gradient.addColorStop(0.37, sea.ink);
    gradient.addColorStop(0.62, color.ink);
    gradient.addColorStop(1, color.light);
    for (let j = 0; j < segments; j++) {
      context.beginPath();
      for (const ring of rings) {
        const index = j + Math.sin(j * Math.PI / segments) * Math.sin(j * 0.18 + ring.t * 3) * 6;
        const k = Math.floor(index);
        const fraction = index - k;
        const a = ring.points[k];
        const b = ring.points[k + 1];
        context.lineTo(a.u + (b.u - a.u) * fraction, a.v + (b.v - a.v) * fraction);
      }
      stroke(gradient, 0.82, threads[j] * opacity);
    }
    const position = phase * 2 * steps;
    const index = Math.floor(position);
    const fraction = position - index;
    const moving = rings[index].points.map((a, j) => {
      const b = rings[index + 1].points[j];
      return { u: a.u + (b.u - a.u) * fraction, v: a.v + (b.v - a.v) * fraction };
    });
    const strength = Math.min(0.63, 3.5 * Math.min(phase, 1 - phase)) * opacity;
    illuminate({ points: moving, t: phase - 0.5 }, index < steps ? sea : color, strength);
    illuminate(rings[0], sea, opacity);
    illuminate(rings[2 * steps], color, opacity);
  }

  function drawDust({ rings, color }, clock) {
    for (const particle of dust) {
      const pos = ((particle.s + particle.velocity * clock) % 1) * 2 * steps;
      const i = Math.floor(pos);
      const a = rings[i].points[particle.index];
      const b = rings[i + 1].points[particle.index];
      const u = a.u + (pos - i) * (b.u - a.u) + particle.spread * Math.cos(particle.phase);
      const v = a.v + (pos - i) * (b.v - a.v) + particle.spread * Math.sin(particle.phase);
      const size = particle.size;
      context.globalAlpha = 0.52 + 0.47 * Math.cos(clock + particle.phase);
      const palette = i < steps ? sea : color;
      context.fillStyle = palette.light;
      if (size > 2.0) {
        context.drawImage(palette.glow, u - 8, v - 8, 16, 16);
      }
      context.fillRect(u - size / 2, v - size / 2, size, size);
    }
  }

  // Near the tropical limit, closed leaves shrink to points along three edges.
  function drawEdge(point, palette, opacity, phase) {
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(point.u, point.v);
    stroke(palette.ink, 28, 0.055 * opacity);
    stroke(palette.ink, 12, 0.2 * opacity);
    stroke(palette.light, 4, 0.62 * opacity);
    stroke('#fffdea', 1.6, opacity);
    for (let i = 0; i < 30; i++) {
      const t = (i + 0.5) / 30;
      halo({ u: point.u * t, v: point.v * t }, palette.glow, 85, 0.08 * opacity);
    }
    const pulse = { u: point.u * phase, v: point.v * phase };
    for (const p of [point, pulse]) {
      halo(p, palette.glow, 88, opacity);
      halo(p, palette.glow, 40, opacity);
      halo(p, palette.glow, 14, opacity);
      context.fillStyle = '#fffcea';
      context.beginPath();
      context.arc(p.u, p.v, p === point ? 6 : 3, 0, turn);
      context.fill();
    }
  }

  function render(clock, yaw, pitch, roll, contraction = 0) {
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, canvas.width / 2, canvas.height / 2);
    context.clearRect(-width / 2, -height / 2, width, height);
    context.globalCompositeOperation = 'lighter';
    context.lineJoin = 'round';
    project(yaw, pitch, roll, contraction);
    const phase = (clock * 0.12 + 0.68) % 1;
    const surfaceOpacity = (1 - contraction) ** 0.85;
    for (const part of sleeves) {
      if (surfaceOpacity > 0.025) drawSurface(part, phase, surfaceOpacity);
      drawDust(part, clock);
    }
    if (contraction > 0.5) {
      const opacity = (contraction * 2 - 1) ** 2;
      drawEdge(sleeves[0].rings[0].points[0], sea, opacity, Math.max(0, 1 - phase * 2));
      for (const { rings, color } of sleeves) {
        drawEdge(rings[2 * steps].points[0], color, opacity, Math.max(0, phase * 2 - 1));
      }
    }
  }

  const model = canvas.parentElement;
  const poster = model.querySelector('img');

  function drawFrame(elapsed, yawOffset, pitchOffset, collapse = 0) {
    const yaw = -0.55 + yawOffset + 0.11 * Math.sin(elapsed * 0.29);
    const pitch = 0.12 + pitchOffset + 0.20 * Math.sin(elapsed * 0.34);
    const eased = collapse * collapse * (3 - 2 * collapse);
    render(elapsed, yaw, pitch, -0.09 + 0.075 * Math.sin(elapsed * 0.22), eased);
    poster.hidden = true;
  }

  if (preview) {
    window.registerAtlasPreview(canvas, (time, x, y) => drawFrame(time, x * .53, y * .38));
    return;
  }

  // Playback
  const switchView = document.getElementById('switch-view');
  const caption = document.getElementById('figure-label');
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
  let collapse = 0;
  let graph = false;

  function paint() {
    drawFrame(elapsed, yawOffset, pitchOffset, collapse);
  }

  function animate(now) {
    frame = requestAnimationFrame(animate);
    const delta = now - lastFrame;
    if (delta < 1000 / 26) return;
    lastFrame = now;
    const seconds = Math.min(delta, 80) / 1000;
    elapsed += seconds;
    collapse = Math.min(1, Math.max(0, collapse + (graph ? seconds : -seconds)));
    paint();
  }

  function syncPlayback() {
    motion.classList.toggle('paused', paused);
    motion.title = paused ? 'Play animation' : 'Pause animation';
    motion.setAttribute('aria-label', motion.title);
    if (paused && collapse !== Number(graph)) {
      collapse = Number(graph);
      paint();
    }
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
    canvas.width = Math.min(target, 1320);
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
  switchView.addEventListener('click', () => {
    graph = !graph;
    caption.textContent = graph ? 'Tropical graph' : 'Tropical worldsheet';
    switchView.textContent = graph ? 'Show surface' : 'Show graph';
    model.setAttribute('aria-label', graph
      ? 'Three edges meet at a single vertex. Rotate with the arrow keys and reset with Home.'
      : 'One closed string splits into two. Rotate with the arrow keys and reset with Home.');
    syncPlayback();
  });
  switchView.hidden = false;
  motion.addEventListener('click', () => {
    paused = !paused;
    syncPlayback();
  });
  model.tabIndex = 0;
  model.classList.add('interactive');
  motion.hidden = false;
  syncPlayback();
})();
