/* auth.js — connexion / inscription avec Supabase Auth */
let currentUser = null;
let authMode = 'login';   // 'login' | 'signup'

const AUTH_ERRORS = {
  'Invalid login credentials': 'Email ou mot de passe incorrect.',
  'User already registered': 'Un compte existe déjà avec cet email.',
  'Email not confirmed': "Confirmez d'abord votre email (lien reçu par mail).",
};

function openAuth(message = '') {
  if (!sb) { showToast('Backend non configuré : renseignez config.js'); return; }
  setAuthMode('login');
  $('authMsg').textContent = message;
  $('authError').hidden = true;
  openOverlay('authModal');
  setTimeout(() => $('authEmail').focus(), 50);
}

function setAuthMode(mode) {
  authMode = mode;
  $('authTabLogin').classList.toggle('active', mode === 'login');
  $('authTabSignup').classList.toggle('active', mode === 'signup');
  $('authSubmit').textContent = mode === 'login' ? 'Se connecter' : 'Créer mon compte';
  $('authPass').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  $('authError').hidden = true;
}

function showAuthError(msg, info = false) {
  const box = $('authError');
  box.textContent = msg;
  box.classList.toggle('is-info', info);
  box.hidden = false;
}

async function submitAuth(e) {
  e.preventDefault();
  const email = $('authEmail').value.trim();
  const password = $('authPass').value;
  $('authSubmit').disabled = true;
  const { data, error } = authMode === 'signup'
    ? await sb.auth.signUp({ email, password })
    : await sb.auth.signInWithPassword({ email, password });
  $('authSubmit').disabled = false;
  if (error) return showAuthError(AUTH_ERRORS[error.message] || error.message);
  if (authMode === 'signup' && !data.session) {   // confirmation par email activée dans Supabase
    return showAuthError('Compte créé ! Vérifiez votre boîte mail pour confirmer, puis connectez-vous.', true);
  }
  closeOverlay('authModal');
  $('authPass').value = '';
  showToast('Connecté');
}

function setUser(user) {
  const changed = (user?.id ?? null) !== (currentUser?.id ?? null);
  currentUser = user;
  renderAuth();
  if (changed) loadFavorites();
}

function renderAuth() {
  const btn = $('authBtn');
  if (currentUser) {
    btn.classList.add('logged');
    btn.innerHTML = `<span class="avatar-initial">${esc((currentUser.email || '?')[0])}</span>`;
    $('userEmail').textContent = currentUser.email;
  } else {
    btn.classList.remove('logged');
    btn.innerHTML = '<i class="ti ti-user"></i> <span>Connexion</span>';
    $('userMenu').hidden = true;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  $('authBtn').addEventListener('click', e => {
    e.stopPropagation();
    if (currentUser) $('userMenu').hidden = !$('userMenu').hidden; else openAuth();
  });
  $('authClose').addEventListener('click', () => closeOverlay('authModal'));
  $('authModal').addEventListener('click', e => { if (e.target === $('authModal')) closeOverlay('authModal'); });
  $('authTabLogin').addEventListener('click', () => setAuthMode('login'));
  $('authTabSignup').addEventListener('click', () => setAuthMode('signup'));
  $('authForm').addEventListener('submit', submitAuth);
  $('menuFavs').addEventListener('click', () => { $('userMenu').hidden = true; showFavorites(); });
  $('menuLogout').addEventListener('click', async () => { $('userMenu').hidden = true; await sb.auth.signOut(); showToast('Déconnecté'); });
  document.addEventListener('click', e => { if (!e.target.closest('.nav-right')) $('userMenu').hidden = true; });

  if (!sb) { $('authBtn').title = 'Backend non configuré (voir config.js)'; return; }
  // setTimeout : on ne lance pas d'appel Supabase directement dans le callback (risque de blocage connu)
  sb.auth.onAuthStateChange((_event, session) => setTimeout(() => setUser(session?.user ?? null), 0));
  sb.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
});