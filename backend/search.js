/* search.js — recherche intelligente : API (sémantique + mots-clés), repli local si l'API est éteinte */
function itemByKey(key) {
  const i = key.indexOf(':');
  const kind = key.slice(0, i), id = key.slice(i + 1);
  const item = (kind === 'book' ? BOOKS : RESOURCES).find(x => String(x.id) === id);
  return item ? { kind, item } : null;
}

function openItem(key) {
  const found = itemByKey(key);
  if (!found) return;
  found.kind === 'book' ? openBookModal(found.item.id) : openModal(found.item.id);
}

/* Repli sans serveur : on compte les mots de la requête présents dans chaque fiche (sans accents) */
function localSearch(q) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  const rows = [
    ...BOOKS.map(b => ({ key: 'book:' + b.id, hay: [b.title, b.author, b.desc, b.cat, ...(b.tags || [])] })),
    ...RESOURCES.map(r => ({ key: 'resource:' + r.id, hay: [r.title, r.desc, r.cat, r.type, ...(r.tags || [])] })),
  ];
  return rows
    .map(r => ({ key: r.key, score: words.filter(w => norm(r.hay.join(' ')).includes(w)).length }))
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

function initSmartSearch(input, panel) {
  let timer, controller, active = -1;
  const rows = () => [...panel.querySelectorAll('.sp-row')];
  const close = () => { panel.hidden = true; active = -1; };
  const highlight = () => rows().forEach((r, i) => r.classList.toggle('active', i === active));
  const choose = key => { close(); openItem(key); };

  function render(results, smart) {
    const known = results.map(r => ({ ...r, found: itemByKey(r.key) })).filter(r => r.found);   // ignore les clés périmées
    const list = known.map(r => `
      <button class="sp-row" data-key="${esc(r.key)}">
        <i class="ti ${r.found.kind === 'book' ? 'ti-book-2' : 'ti-file-text'}"></i>
        <span class="sp-main"><span class="sp-title">${esc(r.found.item.title)}</span>
        <span class="sp-sub">${esc(r.found.item.cat || '')}${r.found.item.type ? ' · ' + esc(r.found.item.type) : ''}</span></span>
      </button>`).join('');
    const foot = smart
      ? '<i class="ti ti-sparkles"></i> Recherche par sens + mots-clés'
      : '<i class="ti ti-wifi-off"></i> API indisponible : recherche simple';
    panel.innerHTML = (list || '<div class="sp-state">Aucun résultat</div>') + `<div class="sp-foot">${foot}</div>`;
    panel.hidden = false;
    active = -1;
  }

  async function run(q) {
    controller?.abort();                       // une nouvelle frappe annule la requête précédente
    controller = new AbortController();
    panel.hidden = false;
    panel.innerHTML = `<div class="sp-state"><div class="pdf-spinner"></div> Recherche…</div>`;
    try {
      const data = await api('/api/search?' + new URLSearchParams({ q, limit: 8 }), { signal: controller.signal });
      render(data.results, true);
    } catch (e) {
      if (e.name !== 'AbortError') render(localSearch(q), false);
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) return close();
    timer = setTimeout(() => run(q), 350);     // "debounce" : on attend la fin de la frappe
  });
  input.addEventListener('keydown', e => {
    const r = rows();
    if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(active + 1, r.length - 1); highlight(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); highlight(); }
    else if (e.key === 'Enter' && r.length) { e.preventDefault(); choose(r[Math.max(active, 0)].dataset.key); }
    else if (e.key === 'Escape') { close(); input.blur(); }
  });
  panel.addEventListener('click', e => { const row = e.target.closest('.sp-row'); if (row) choose(row.dataset.key); });
}

document.addEventListener('DOMContentLoaded', () => {
  initSmartSearch($('navSearch'), $('navPanel'));
  initSmartSearch($('heroSearch'), $('heroPanel'));
  document.addEventListener('click', e => {
    if (!e.target.closest('.smart-search')) document.querySelectorAll('.search-panel').forEach(p => { p.hidden = true; });
  });
});