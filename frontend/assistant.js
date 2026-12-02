/* assistant.js — résumé et questions sur le contenu d'un lien (appelle l'API, connexion requise) */
let aiKey = null;
let aiBusy = false;

/* Mini rendu Markdown SÉCURISÉ : on échappe le HTML d'abord, puis on ne crée que <p>, <ul>, <li>, <strong> */
function mdLite(text) {
  const bold = s => s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  let html = '', inList = false;
  for (const line of esc(text).split('\n')) {
    const m = line.match(/^\s*[-*•]\s+(.*)/);
    if (m) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${bold(m[1])}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    if (line.trim()) html += `<p>${bold(line)}</p>`;
  }
  return html + (inList ? '</ul>' : '');
}

function openAssistant(key) {
  const found = itemByKey(key);
  if (!found) return;
  if (!sb || !currentUser) { openAuth("Connectez-vous pour utiliser l'assistant IA."); return; }
  aiKey = key;
  $('aiTitle').textContent = found.item.title;
  $('aiChat').innerHTML = '';
  openOverlay('aiModal');
  aiTab('summary');
  loadSummary(false);
}

function aiTab(tab) {
  $('aiTabSummary').classList.toggle('active', tab === 'summary');
  $('aiTabAsk').classList.toggle('active', tab === 'ask');
  $('aiPanelSummary').hidden = tab !== 'summary';
  $('aiPanelAsk').hidden = tab !== 'ask';
  if (tab === 'ask') $('aiQuestion').focus();
}

async function loadSummary(refresh) {
  const key = aiKey, box = $('aiSummary');
  box.innerHTML = spinner('Analyse du document… (la première fois, comptez 20 à 60 s)');
  try {
    const r = await api('/api/summary', { method: 'POST', auth: true, body: { item_key: key, refresh } });
    if (key !== aiKey) return;   // l'utilisateur a changé de document entre-temps
    box.innerHTML = mdLite(r.summary) + (r.cached ? '<p class="ai-meta">Résumé déjà généré (en cache)</p>' : '');
  } catch (e) {
    if (key === aiKey) box.innerHTML = errorHtml(e);
  }
}

function addBubble(role, html) {
  const chat = $('aiChat');
  const div = document.createElement('div');
  div.className = 'ai-msg ' + role;
  div.innerHTML = html;
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
  return div;
}

async function sendQuestion(q) {
  q = q.trim();
  if (q.length < 3 || aiBusy) return;
  aiBusy = true;
  $('aiQuestion').value = '';
  addBubble('user', esc(q));
  const bubble = addBubble('bot', spinner('Je cherche dans le document…'));
  try {
    const r = await api('/api/ask', { method: 'POST', auth: true, body: { item_key: aiKey, question: q } });
    const sources = r.sources.map(s => `<li>${esc(s.excerpt)}</li>`).join('');
    bubble.innerHTML = mdLite(r.answer)
      + `<details class="ai-sources"><summary>Passages utilisés (${r.sources.length})</summary><ol>${sources}</ol></details>`;
  } catch (e) {
    bubble.innerHTML = errorHtml(e);
  } finally {
    aiBusy = false;
    $('aiChat').scrollTop = $('aiChat').scrollHeight;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  $('aiClose').addEventListener('click', () => closeOverlay('aiModal'));
  $('aiModal').addEventListener('click', e => { if (e.target === $('aiModal')) closeOverlay('aiModal'); });
  $('aiRefresh').addEventListener('click', () => loadSummary(true));
  $('aiSend').addEventListener('click', () => sendQuestion($('aiQuestion').value));
  $('aiQuestion').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendQuestion($('aiQuestion').value); } });
  document.querySelectorAll('.ai-chip').forEach(c => c.addEventListener('click', () => sendQuestion(c.textContent)));
});

/* Échap ferme la fenêtre du dessus (assistant ou connexion) sans fermer celle du dessous */
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  for (const id of ['aiModal', 'authModal']) {
    if ($(id)?.classList.contains('open')) { closeOverlay(id); e.stopImmediatePropagation(); return; }
  }
});