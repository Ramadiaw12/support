/* favorites.js — favoris : stockés dans Supabase, protégés par RLS (chacun ne voit que les siens) */
let favorites = new Set();   // clés "book:b1" / "resource:3"

/* Bouton cœur. Le HTML est régénéré à chaque rendu, donc il reflète toujours l'état courant. */
function favBtn(key, withLabel = false) {
  const on = favorites.has(key);
  return `<button class="fav-btn${withLabel ? ' fav-btn--modal' : ''}${on ? ' is-fav' : ''}" data-key="${esc(key)}"
    aria-label="Ajouter aux favoris" title="Favori" onclick="event.stopPropagation();toggleFavorite(this.dataset.key)">
    <i class="ti ${on ? 'ti-heart-filled' : 'ti-heart'}"></i>${withLabel ? ' Favori' : ''}</button>`;
}

/* Met à jour tous les cœurs déjà affichés + le compteur */
function refreshFavUI() {
  document.querySelectorAll('.fav-btn').forEach(b => {
    const on = favorites.has(b.dataset.key);
    b.classList.toggle('is-fav', on);
    const icon = b.querySelector('i');
    if (icon) icon.className = 'ti ' + (on ? 'ti-heart-filled' : 'ti-heart');
  });
  const count = $('favCount');
  if (count) count.textContent = favorites.size;
  if (F.fav) refreshAll();     // filtre "favoris" actif : la liste doit suivre
}

async function loadFavorites() {
  favorites = new Set();
  if (sb && currentUser) {
    const { data, error } = await sb.from('favorites').select('item_key');
    if (!error) data.forEach(r => favorites.add(r.item_key));
  }
  if (!currentUser && F.fav) { F.fav = false; syncFilterUI(); }
  refreshFavUI();
}

/* Mise à jour optimiste : le cœur change tout de suite, on annule si le serveur refuse */
async function toggleFavorite(key) {
  if (!sb || !currentUser) { openAuth('Connectez-vous pour enregistrer vos favoris.'); return; }
  const had = favorites.has(key);
  had ? favorites.delete(key) : favorites.add(key);
  refreshFavUI();
  const { error } = had
    ? await sb.from('favorites').delete().eq('item_key', key)
    : await sb.from('favorites').insert({ item_key: key });   // user_id est rempli par la base (auth.uid())
  if (error) {
    had ? favorites.add(key) : favorites.delete(key);
    refreshFavUI();
    showToast('Impossible de modifier le favori');
  }
}