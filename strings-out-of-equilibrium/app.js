(() => {
  const form = document.getElementById('tools');
  const search = document.getElementById('search');
  const sort = document.getElementById('sort');
  const list = document.getElementById('paper-list');
  const result = document.getElementById('result');
  const empty = document.getElementById('empty');
  const buttons = Array.from(form.querySelectorAll('button[data-topic]'));
  const normalize = (text) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const records = Array.from(list.children).map((node) => ({
    node,
    title: node.querySelector('h3').textContent,
    topic: node.dataset.topic,
    date: node.dataset.date,
    searchText: normalize(node.textContent)
  }));
  let topic = '';

  function applyFilters() {
    const terms = normalize(search.value.trim()).replace(/\barxiv:\s*/g, '').split(/\s+/).filter(Boolean);
    const matches = records.filter(record => (!topic || record.topic === topic) &&
      terms.every(term => record.searchText.includes(term)));
    const visible = new Set(matches.map(record => record.node));
    const ordered = [...records].sort((a, b) => {
      if (sort.value === 'title') return a.title.localeCompare(b.title);
      return sort.value === 'oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
    });
    for (const record of ordered) {
      record.node.hidden = !visible.has(record.node);
      list.append(record.node);
    }
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.topic === topic));
    const total = records.length;
    result.textContent = matches.length === total ? total + ' papers' : matches.length + ' of ' + total + ' papers';
    empty.hidden = matches.length !== 0;
  }

  function readUrl() {
    const params = new URLSearchParams(location.search);
    const requested = params.get('topic') || '';
    topic = buttons.some(button => button.dataset.topic === requested) ? requested : '';
    search.value = params.get('q') || '';
    const ordering = params.get('sort');
    sort.value = ['oldest', 'title'].includes(ordering) ? ordering : 'newest';
    applyFilters();
  }

  function updateUrl(push = false) {
    const url = new URL(location.href);
    const values = { topic, q: search.value.trim(), sort: sort.value === 'newest' ? '' : sort.value };
    for (const [name, value] of Object.entries(values)) {
      if (value) url.searchParams.set(name, value);
      else url.searchParams.delete(name);
    }
    if (location.protocol === 'file:') return;
    url.hash = 'collection';
    if (url.href !== location.href) history[push ? 'pushState' : 'replaceState'](null, '', url);
  }

  if (!records.length) return;
  form.hidden = false;
  form.addEventListener('submit', event => event.preventDefault());
  search.addEventListener('input', () => { applyFilters(); updateUrl(); });
  sort.addEventListener('change', () => { applyFilters(); updateUrl(true); });
  for (const button of buttons) {
    button.addEventListener('click', () => {
      topic = button.dataset.topic;
      applyFilters();
      updateUrl(true);
    });
  }
  document.getElementById('clear').addEventListener('click', () => {
    search.value = '';
    topic = '';
    applyFilters();
    updateUrl(true);
    search.focus();
  });
  window.addEventListener('popstate', readUrl);
  readUrl();
})();
