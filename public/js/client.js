// ==========================================================================
// DEVARENA - CLIENT COMMON UTILITIES
// ==========================================================================



function escapeHtmlCommon(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Texte sûr, avec les `extraits` entre accents graves rendus en <code>
// Hors du code, les espaces avant « : ; ? ! » » et après « deviennent insécables (pas de ponctuation seule en début de ligne).
function formatInlineCode(text) {
  return escapeHtmlCommon(text).split(/`([^`]+)`/).map((part, i) => i % 2
    ? `<code>${part}</code>`
    : part.replace(/« /g, '«\u00a0').replace(/ (?=[»:;?!](\s|[.,)]|$))/g, '\u00a0')).join('');
}

// Lien « revoir la leçon » d'une question ratée. `lesson` = { title, link } calculé par le serveur.
function lessonLinkHtml(lesson, newTab) {
  if (!lesson || !/^[\w/-]+$/.test(lesson.link)) return '';
  const label = lesson.id ? 'Revoir la leçon' : 'Revoir le cours';
  return `<a class="recap-lab-link" href="cours.html#${lesson.link}"${newTab ? ' target="_blank" rel="noopener"' : ''}>${icon('book-open')} ${label} : ${formatInlineCode(lesson.title)}</a>`;
}

// Explication d'une question en HTML sûr : les commandes citées entre apostrophes
// ('docker ps') sont rendues en <code>. L'apostrophe ouvrante doit suivre un espace
// ou un début de texte, pour ne pas confondre avec les élisions (« l'image », « C'est »).
const EXPLANATION_QUOTE_RE = /(^|[\s(«])'([^'\n]{1,60}?)'(?=[\s.,;:!?)»]|$)/g;

function formatExplanationHtml(text) {
  const raw = String(text || '');
  let html = '';
  let last = 0;
  let match;
  EXPLANATION_QUOTE_RE.lastIndex = 0;
  while ((match = EXPLANATION_QUOTE_RE.exec(raw)) !== null) {
    const quoteStart = match.index + match[1].length;
    html += formatInlineCode(raw.slice(last, quoteStart)) + `<code>${escapeHtmlCommon(match[2])}</code>`;
    last = quoteStart + match[2].length + 2;
  }
  return html + formatInlineCode(raw.slice(last));
}

// Progression du mode révision, partagée entre revision.html et la fin de partie
// multijoueur (les questions ratées en partie reviennent en révision).
// Par question : { attempts, correct, streak, lastResult: 'ok' | 'ko', lastSeen }.
const REVISION_PROGRESS_KEY = 'devarena_revision_progress';

// Répétition espacée : `box` = palier atteint (0 = ratée), `due` = date de la prochaine révision.
// Réussir une question arrivée à échéance la fait monter d'un palier ; la rater la ramène à 0.
const REVISION_INTERVALS = [0, 1, 3, 7, 21]; // jours d'attente, par palier
const REVISION_MASTERY_BOX = 2;              // palier à partir duquel une question est maîtrisée

// Minuit (heure locale) du jour de `from`, plus `days` jours : l'heure de la séance ne compte pas
function revisionDueDate(from, days) {
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

function loadRevisionProgress() {
  let progress;
  try {
    progress = JSON.parse(localStorage.getItem(REVISION_PROGRESS_KEY)) || {};
  } catch (e) {
    return {};
  }
  // Progression d'avant la répétition espacée : palier déduit de la série de réussites
  Object.values(progress).forEach(entry => {
    if (Number.isInteger(entry.box)) return;
    entry.box = entry.lastResult === 'ko' ? 0 : Math.min(entry.streak || 0, 2);
    entry.due = revisionDueDate(entry.lastSeen || 0, REVISION_INTERVALS[entry.box]);
  });
  return progress;
}

function isRevisionDue(entry, now = Date.now()) {
  return !!entry && entry.due <= now;
}

function saveRevisionProgress(progress) {
  try {
    localStorage.setItem(REVISION_PROGRESS_KEY, JSON.stringify(progress));
  } catch (e) {
    /* stockage indisponible (navigation privée...) : progression non conservée */
  }
}

// Monte d'un palier si l'échéance est arrivée. Réussir en avance ne change rien au
// calendrier : seul l'espacement prouve que c'est retenu.
function promoteReview(entry, now) {
  if (!isRevisionDue(entry, now)) return;
  entry.box = Math.min(entry.box + 1, REVISION_INTERVALS.length - 1);
  entry.due = revisionDueDate(now, REVISION_INTERVALS[entry.box]);
}

// Enregistre une réponse du mode révision et planifie la suivante
function recordRevisionAnswer(progress, questionId, isCorrect, now = Date.now()) {
  const entry = progress[questionId] || { attempts: 0, correct: 0, streak: 0, lastResult: null, lastSeen: 0, box: 0, due: 0 };
  entry.attempts += 1;
  entry.lastSeen = now;
  if (isCorrect) {
    entry.correct += 1;
    entry.streak += 1;
    entry.lastResult = 'ok';
    promoteReview(entry, now);
  } else {
    entry.streak = 0;
    entry.lastResult = 'ko';
    entry.box = 0;
    entry.due = now;
  }
  progress[questionId] = entry;
  return entry;
}

// --- Labs : même calendrier que les questions ---
const LABS_PROGRESS_KEY = 'devarena_labs_progress';
const LAB_MAX_CLEAN_FAILS = 2; // au-delà (ou avec l'indice), le lab revient dès le lendemain

function loadLabsProgress() {
  let progress;
  try { progress = JSON.parse(localStorage.getItem(LABS_PROGRESS_KEY)) || {}; } catch (e) { return {}; }
  // Labs réussis avant la répétition espacée : date inconnue, donc à revoir maintenant
  Object.values(progress).forEach(entry => {
    if (Number.isInteger(entry.box)) return;
    Object.assign(entry, { box: entry.solved ? 1 : 0, due: 0, lastSeen: 0 });
  });
  return progress;
}

// Un lab revient s'il a été réussi, ou si sa solution a été vue ; les autres sont simplement à faire
function isLabDue(entry, now = Date.now()) {
  return !!entry && (entry.solved || entry.revealed) && isRevisionDue(entry, now);
}

// Lab résolu. Renvoie false si la solution vient d'être vue : il faudra revenir le lendemain.
function recordLabSuccess(entry, { fails = 0, hinted = false } = {}, now = Date.now()) {
  if (entry.revealed && !isRevisionDue(entry, now)) return false;
  entry.solved = true;
  entry.revealed = false;
  entry.lastSeen = now;
  if (hinted || fails > LAB_MAX_CLEAN_FAILS) {
    entry.box = 1;
    entry.due = revisionDueDate(now, REVISION_INTERVALS[1]);
  } else {
    promoteReview(entry, now);
  }
  return true;
}

// Solution affichée : retour au départ, à retenter le lendemain (un lab déjà réussi le reste)
function recordLabReveal(entry, now = Date.now()) {
  if (!entry.solved) entry.revealed = true;
  entry.lastSeen = now;
  entry.box = 0;
  entry.due = revisionDueDate(now, 1);
}

// « demain », « dans 3 jours »
function formatDue(due) {
  const days = Math.round((revisionDueDate(due, 0) - revisionDueDate(Date.now(), 0)) / 86400000);
  if (days <= 0) return 'aujourd\'hui';
  return days === 1 ? 'demain' : `dans ${days} jours`;
}

// Bloc « À revoir aujourd'hui » des pages Révision et Labs (éléments #rev-today-*)
function renderDueToday({ items, upcoming, sessionSize, noun, firstTime }) {
  const el = id => document.getElementById('rev-today-' + id);
  const n = items.length;
  const plural = count => `${noun}${count > 1 ? 's' : ''}`;
  const nextDue = upcoming.length ? Math.min(...upcoming) : null;
  const nextCount = upcoming.filter(d => d === nextDue).length;
  const next = nextDue ? `${nextCount} ${plural(nextCount)} à revoir ${formatDue(nextDue)}.` : '';

  el('count').className = `cap${n ? ' cap-ivory' : ''}`;
  el('count').textContent = n;
  el('title').textContent = n ? `${plural(n)} à revoir aujourd'hui` : 'Rien à revoir aujourd\'hui';
  if (n > sessionSize) el('text').textContent = `Par séances de ${sessionSize}, en commençant par le plus urgent.`;
  else if (n > 0) el('text').textContent = next;
  else el('text').textContent = next ? `Tu es à jour. Ensuite : ${next}` : firstTime;

  el('btn').style.display = n ? '' : 'none';
  el('btn').innerHTML = `${icon('play')} ${n > sessionSize ? `Commencer par ${sessionSize}` : 'Réviser maintenant'}`;
  el('list').style.display = n ? '' : 'none';
  el('items').innerHTML = items.map(i => `<li>${techLogoHtml(i.category)}<span>${formatInlineCode(i.text)}</span>${i.missed ? `<em>${noun === 'question' ? 'ratée' : 'solution vue'}</em>` : ''}</li>`).join('');
}

// Progression modifiée ailleurs (autre onglet, ou import puis bouton Retour) : la page doit la
// relire, sinon son prochain enregistrement écraserait la nouvelle. `key` null = toutes les clés.
function onProgressChanged(key, reload) {
  window.addEventListener('storage', e => { if (key === null || e.key === null || e.key === key) reload(); });
  window.addEventListener('pageshow', e => { if (e.persisted) reload(); });
}

function markQuestionsForReview(questionIds) {
  const progress = loadRevisionProgress();
  questionIds.forEach(id => recordRevisionAnswer(progress, id, false));
  saveRevisionProgress(progress);
}

// Date courte d'une partie (ex : « 3 sept. 2026 ») — distingue les homonymes du Hall of Fame
function formatGameDate(isoDate) {
  if (!isoDate) return '';
  try {
    return new Date(isoDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch (e) {
    return '';
  }
}

// Chargement et rendu du Hall of Fame (meilleurs scores all-time depuis la base).
// Inerte si l'élément #hall-of-fame n'est pas présent sur la page.
async function loadHallOfFame() {
  const container = document.getElementById('hall-of-fame');
  const list = document.getElementById('hall-of-fame-list');
  if (!container || !list) return;

  try {
    const res = await fetch('/api/scores/top?limit=10');
    if (!res.ok) return; // 503 = base indisponible : on masque simplement la section
    const { topScores } = await res.json();
    if (!Array.isArray(topScores) || topScores.length === 0) return;

    list.innerHTML = topScores.map((s, idx) => `
      <div class="leaderboard-item">
        <div class="player-info">
          <span class="rank-badge top-${idx + 1}">${idx + 1}</span>
          <span class="player-name">${escapeHtmlCommon(s.nickname)}</span>
        </div>
        <div style="text-align: right;">
          <span class="player-score">${s.score} pts</span>
          <div style="font-size: 0.72rem; color: var(--text-muted);">${s.total_correct}/${s.total_questions} bonnes${formatGameDate(s.played_at) ? ' · ' + formatGameDate(s.played_at) : ''}</div>
        </div>
      </div>
    `).join('');

    container.style.display = 'block';
  } catch (e) {
    /* réseau ou base indisponible : la section reste masquée */
  }
}

document.addEventListener('DOMContentLoaded', loadHallOfFame);

// Initialisation globale du bouton de son
document.addEventListener('DOMContentLoaded', () => {
  const soundBtn = document.getElementById('sound-toggle-btn');
  if (soundBtn && window.soundManager) {
    const updateSoundBtn = () => {
      const muted = window.soundManager.isMuted();
      const label = soundBtn.hasAttribute('data-compact') ? '' : (muted ? ' Son coupé' : ' Son activé');
      soundBtn.innerHTML = icon(muted ? 'volume-x' : 'volume-2') + label;
      soundBtn.setAttribute('aria-label', muted ? 'Activer le son' : 'Couper le son');
    };
    updateSoundBtn();

    soundBtn.addEventListener('click', () => {
      window.soundManager.toggleMute();
      updateSoundBtn();
      if (!window.soundManager.isMuted()) {
        window.soundManager.playClick();
      }
    });
  }
});

// Logo d'une technologie (puces de filtre) : renvoie '' pour tout ce qui n'est pas une catégorie
const TECH_SLUGS = ['docker', 'kubernetes', 'terraform', 'ansible', 'aws', 'git', 'linux', 'cisco', 'reseau', 'supabase', 'monitoring'];
function techLogoHtml(label) {
  const slug = String(label || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return TECH_SLUGS.includes(slug) ? `<span class="tech-logo tech-${slug}" aria-hidden="true"></span>` : '';
}
