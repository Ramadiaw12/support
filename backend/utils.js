/* utils.js — petits outils partagés, client Supabase, appel à l'API */
const CFG = window.TECHSHARE || {};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* Minuscules + sans accents : "Sécurité" et "securite" deviennent identiques */
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/* Client Supabase. Reste null tant que config.js n'est pas rempli : le site fonctionne alors sans backend. */
const sb = (window.supabase
  && /^https:\/\/.+\.supabase\.co/.test(CFG.SUPABASE_URL || '')
  && CFG.SUPABASE_ANON_KEY && !/VOTRE/.test(CFG.SUPABASE_ANON_KEY))
  ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY) : null;

/* Appel de notre API FastAPI. auth:true joint le jeton de l'utilisateur connecté. */
async function api(path, { method = 'GET', body, auth = false, signal } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const { data } = sb ? await sb.auth.getSession() : { data: {} };
    if (!data.session) throw new Error('AUTH_REQUIRED');
    headers.Authorization = 'Bearer ' + data.session.access_token;
  }
  const res = await fetch(CFG.API_URL + path, { method, headers, signal, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    const err = new Error(typeof e.detail === 'string' ? e.detail : `Requête refusée (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

/* Fenêtres modales : on ne rend le scroll à la page que si plus aucune n'est ouverte */
const openOverlay = id => { $(id).classList.add('open'); document.body.style.overflow = 'hidden'; };
const closeOverlay = id => {
  $(id).classList.remove('open');
  if (!document.querySelector('.modal-overlay.open')) document.body.style.overflow = '';
};

const spinner = msg => `<div class="ai-loading"><div class="pdf-spinner"></div><span>${esc(msg)}</span></div>`;
function errorHtml(e) {
  const msg = e.message === 'AUTH_REQUIRED' ? 'Votre session a expiré, reconnectez-vous.'
    : e instanceof TypeError ? "Impossible de joindre l'API. Est-elle démarrée ?" : e.message;
  return `<div class="ai-error"><i class="ti ti-alert-triangle"></i><span>${esc(msg)}</span></div>`;
}