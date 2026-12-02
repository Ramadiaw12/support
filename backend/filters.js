/* filters.js — état GLOBAL des filtres, partagé par les livres et les ressources */
const F = { cat: 'all', lic: 'all', lang: 'all', fav: false };
const NO_LICENSE = 'Non précisée';

/* Un élément passe-t-il les filtres globaux ? (key = "book:b1" / "resource:3") */
function passGlobal(item, key) {
  if (F.cat !== 'all' && item.cat !== F.cat) return false;
  if (F.lic !== 'all' && (item.license || NO_LICENSE) !== F.lic) return false;
  if (F.lang !== 'all' && (item.lang || 'Français') !== F.lang) return false;
  if (F.fav && !favorites.has(key)) return false;
  return true;
}
const isDefaultView = () => F.cat === 'all' && F.lic === 'all' && F.lang === 'all' && !F.fav;

function refreshAll() { buildBooks(); applyFilters(); renderFilterNote(); }

function setCategory(cat) { F.cat = cat; syncFilterUI(); refreshAll(); }

/* Aligne l'apparence des contrôles sur l'état F */
function syncFilterUI() {
  document.querySelectorAll('[data-bfilter]').forEach(b => b.classList.toggle('active', b.dataset.bfilter === F.cat));
  document.querySelectorAll('.cat-card').forEach(c => c.classList.toggle('active-cat', c.dataset.cat === F.cat));
  $('fLic').value = F.lic;
  $('fLang').value = F.lang;
  $('fFav').classList.toggle('active', F.fav);
}

function resetFilters() {
  Object.assign(F, { cat: 'all', lic: 'all', lang: 'all', fav: false });
  $('bookSearch').value = '';
  $('mainSearch').value = '';
  setActiveFilter('all');           // puces "type" des ressources (app.js)
  syncFilterUI();
  refreshAll();
}

function showFavorites() {
  F.fav = true;
  syncFilterUI();
  refreshAll();
  $('livres').scrollIntoView({ behavior: 'smooth' });
}

/* Rappel sous le titre des ressources : sans lui, on ne comprendrait pas pourquoi la liste est réduite */
function renderFilterNote() {
  const note = $('resFilterNote');
  const parts = [];
  if (F.cat !== 'all') parts.push(`Catégorie « ${esc(F.cat)} »`);
  if (F.lic !== 'all') parts.push(`Licence « ${esc(F.lic)} »`);
  if (F.lang !== 'all') parts.push(`Langue « ${esc(F.lang)} »`);
  if (F.fav) parts.push('Favoris uniquement');
  note.hidden = !parts.length;
  note.innerHTML = parts.length
    ? `<i class="ti ti-filter"></i> Filtres actifs : ${parts.join(' · ')} <button class="link-btn" onclick="resetFilters()">Réinitialiser</button>`
    : '';
}

function initFilters() {
  const fill = (select, values, label) => {
    select.innerHTML = `<option value="all">${label}</option>` + values.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  };
  fill($('fLic'), [...new Set([...BOOKS, ...RESOURCES].map(i => i.license || NO_LICENSE))].sort(), 'Toutes les licences');
  fill($('fLang'), [...new Set(BOOKS.map(b => b.lang || 'Français'))].sort(), 'Toutes les langues');
  $('fLic').addEventListener('change', e => { F.lic = e.target.value; refreshAll(); });
  $('fLang').addEventListener('change', e => { F.lang = e.target.value; refreshAll(); });
  $('fFav').addEventListener('click', () => {
    if (!F.fav && !currentUser) { openAuth('Connectez-vous pour retrouver vos favoris.'); return; }
    F.fav = !F.fav;
    syncFilterUI();
    refreshAll();
  });
  $('fReset').addEventListener('click', resetFilters);
}
document.addEventListener('DOMContentLoaded', initFilters);