// ==========================================================================
// DEVARENA - MODE RÉVISION (quiz solo, sans hôte ni chrono)
// Les questions arrivent sans la bonne réponse : chaque réponse est vérifiée
// par le serveur (POST /api/revision/:id/check), qui renvoie l'explication.
// Progression dans le navigateur (client.js : loadRevisionProgress...).
// Répétition espacée : une question réussie revient 1, 3, 7 puis 21 jours plus
// tard ; une erreur la fait repartir de zéro et revenir dans la session (2 fois
// max). Maîtrisée = réussie au moins deux fois, à un jour d'écart ou plus.
// ==========================================================================

const DIFFICULTY_ORDER = ['Débutant', 'Intermédiaire', 'Avancé', 'Expert'];
const SESSION_SIZES = [10, 20, 50];
const DUE_SESSION_SIZE = 20; // « À revoir aujourd'hui » se fait par séances courtes
const MAX_REQUEUE = 2;      // nombre de retours d'une même question dans une session
const REQUEUE_DISTANCE = 3; // elle revient 3 questions plus loin

const $ = (id) => document.getElementById(id);
const views = { setup: $('view-setup'), session: $('view-session'), summary: $('view-summary') };
const optionButtons = [...document.querySelectorAll('.rev-option')];

let questions = [];
let progress = loadRevisionProgress();
let selectedCategory = null;
let selectedDifficulty = null;
let sessionSize = SESSION_SIZES[0];

let queue = [];             // ids à poser, dans l'ordre
let queuePos = 0;
let requeueCount = {};
let sessionStats = null;    // { asked, firstTryCorrect, wrong: Set, masteredBefore }
let answered = false;
let resetArmTimer = null;
let sessionMode = 'mix';    // 'mix' | 'errors' | 'due'

// --- Statut d'une question ---

function statusOf(id) {
  const e = progress[id];
  if (!e) return 'new';
  if (e.lastResult === 'ko') return 'review';
  if (e.box >= REVISION_MASTERY_BOX) return 'mastered';
  return 'learning';
}

// Questions à revoir aujourd'hui, toutes catégories : les ratées, puis les plus en retard
function dueQuestions() {
  const rank = q => (statusOf(q.id) === 'review' ? 0 : progress[q.id].due);
  return questions.filter(q => isRevisionDue(progress[q.id])).sort((a, b) => rank(a) - rank(b));
}

// « demain », « dans 3 jours »
function formatDue(due) {
  const days = Math.round((revisionDueDate(due, 0) - revisionDueDate(Date.now(), 0)) / 86400000);
  if (days <= 0) return 'aujourd\'hui';
  return days === 1 ? 'demain' : `dans ${days} jours`;
}

function byId(id) {
  return questions.find(q => q.id === id);
}

function filteredQuestions() {
  return questions
    .filter(q => !selectedCategory || q.category === selectedCategory)
    .filter(q => !selectedDifficulty || q.difficulty === selectedDifficulty);
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function playSound(name) {
  if (window.soundManager && typeof window.soundManager[name] === 'function') {
    window.soundManager[name]();
  }
}

function showView(name) {
  Object.entries(views).forEach(([key, el]) => { el.style.display = key === name ? '' : 'none'; });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// --- Vue 1 : progression et filtres ---

function makeChip(label, countText, active, onClick) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = `filter-chip${active ? ' active' : ''}`;
  chip.innerHTML = `${techLogoHtml(label)}${escapeHtmlCommon(label)}${countText ? `<span class="chip-count">${countText}</span>` : ''}`;
  chip.addEventListener('click', () => {
    playSound('playClick');
    onClick();
    renderSetup();
  });
  return chip;
}

// Bloc « À revoir aujourd'hui » : la première chose à faire en arrivant
function renderToday() {
  const due = dueQuestions();
  const n = due.length;
  const upcoming = questions.map(q => progress[q.id]).filter(e => e && !isRevisionDue(e)).map(e => e.due);
  const nextDue = upcoming.length ? Math.min(...upcoming) : null;
  const nextCount = upcoming.filter(d => d === nextDue).length;

  $('rev-today-count').className = `cap${n ? ' cap-ivory' : ''}`;
  $('rev-today-count').textContent = n;
  $('rev-today-title').textContent = n ? `question${n > 1 ? 's' : ''} à revoir aujourd'hui` : 'Rien à revoir aujourd\'hui';
  const next = nextDue ? `${nextCount} question${nextCount > 1 ? 's' : ''} à revoir ${formatDue(nextDue)}.` : '';
  if (n > 0) $('rev-today-text').textContent = n > DUE_SESSION_SIZE ? `Par séances de ${DUE_SESSION_SIZE}, en commençant par les ratées et les plus en retard.` : next;
  else $('rev-today-text').textContent = next ? `Tu es à jour. Ensuite : ${next}` : 'Lance une première session : les questions vues reviendront ici au bon moment.';

  $('rev-today-btn').style.display = n ? '' : 'none';
  $('rev-today-btn').innerHTML = `${icon('play')} ${n > DUE_SESSION_SIZE ? `Réviser les ${DUE_SESSION_SIZE} premières` : 'Réviser maintenant'}`;
  $('rev-start-btn').className = `btn ${n ? 'btn-secondary' : 'btn-primary'}`;
  $('rev-today-list').style.display = n ? '' : 'none';
  $('rev-today-items').innerHTML = due.map(q => `<li>${techLogoHtml(q.category)}<span>${formatInlineCode(q.question)}</span>${statusOf(q.id) === 'review' ? '<em>ratée</em>' : ''}</li>`).join('');
}

function renderSetup() {
  renderToday();
  const mastered = questions.filter(q => statusOf(q.id) === 'mastered').length;
  $('rev-mastered-text').textContent = `${mastered} / ${questions.length} maîtrisées`;
  $('rev-stat-review').textContent = questions.filter(q => statusOf(q.id) === 'review').length;
  $('rev-stat-learning').textContent = questions.filter(q => statusOf(q.id) === 'learning').length;
  $('rev-stat-mastered').textContent = mastered;
  $('rev-stat-new').textContent = questions.filter(q => statusOf(q.id) === 'new').length;

  const categories = [...new Set(questions.map(q => q.category))];
  const catChips = $('rev-category-chips');
  catChips.innerHTML = '';
  catChips.appendChild(makeChip('Toutes', `${mastered}/${questions.length}`, !selectedCategory, () => { selectedCategory = null; }));
  categories.forEach(cat => {
    const inCat = questions.filter(q => q.category === cat);
    const m = inCat.filter(q => statusOf(q.id) === 'mastered').length;
    catChips.appendChild(makeChip(cat, `${m}/${inCat.length}`, selectedCategory === cat, () => { selectedCategory = cat; }));
  });

  const diffChips = $('rev-difficulty-chips');
  diffChips.innerHTML = '';
  diffChips.appendChild(makeChip('Tous', '', !selectedDifficulty, () => { selectedDifficulty = null; }));
  DIFFICULTY_ORDER.filter(d => questions.some(q => q.difficulty === d)).forEach(d => {
    diffChips.appendChild(makeChip(d, '', selectedDifficulty === d, () => { selectedDifficulty = d; }));
  });

  const sizeChips = $('rev-size-chips');
  sizeChips.innerHTML = '';
  SESSION_SIZES.forEach(size => {
    sizeChips.appendChild(makeChip(`${size} questions`, '', sessionSize === size, () => { sessionSize = size; }));
  });

  const pool = filteredQuestions();
  const poolMastered = pool.filter(q => statusOf(q.id) === 'mastered').length;
  const poolReview = pool.filter(q => statusOf(q.id) === 'review').length;
  $('rev-progress-fill').style.width = pool.length ? `${Math.round((poolMastered / pool.length) * 100)}%` : '0%';
  $('rev-filter-summary').textContent = pool.length === 0
    ? 'Aucune question ne correspond à ce filtre.'
    : `${pool.length} question${pool.length > 1 ? 's' : ''} dans ce filtre : ${poolMastered} maîtrisée${poolMastered > 1 ? 's' : ''}, ${poolReview} ratée${poolReview > 1 ? 's' : ''}.`;

  $('rev-start-btn').disabled = pool.length === 0;
  $('rev-review-btn').disabled = poolReview === 0;
  $('rev-review-btn').innerHTML = `${icon('repeat')} Revoir mes erreurs (${poolReview})`;
}

// --- Construction d'une session ---

// Priorité : ratées, puis à échéance, puis jamais vues, puis en avance (en cours, maîtrisées)
function buildQueue(mode) {
  if (mode === 'due') return shuffle(dueQuestions().slice(0, DUE_SESSION_SIZE).map(q => q.id));
  const groups = { review: [], due: [], new: [], learning: [], mastered: [] };
  filteredQuestions().forEach(q => {
    const status = statusOf(q.id);
    groups[status !== 'review' && isRevisionDue(progress[q.id]) ? 'due' : status].push(q.id);
  });
  const order = mode === 'errors' ? ['review'] : ['review', 'due', 'new', 'learning', 'mastered'];
  return order.flatMap(name => shuffle(groups[name])).slice(0, sessionSize);
}

function startSession(mode) {
  const ids = buildQueue(mode);
  if (ids.length === 0) return;
  queue = ids;
  sessionMode = mode;
  queuePos = 0;
  requeueCount = {};
  sessionStats = {
    asked: 0,
    firstTryCorrect: 0,
    seen: new Set(),
    wrong: new Set(),
    masteredBefore: questions.filter(q => statusOf(q.id) === 'mastered').length
  };
  playSound('playClick');
  showView('session');
  showQuestion();
}

// --- Vue 2 : session ---

function showQuestion() {
  const q = byId(queue[queuePos]);
  if (!q) return endSession();
  answered = false;

  $('rev-term-title').textContent = `student@devarena:~/revision/${q.category.toLowerCase()}`;
  $('rev-position').textContent = `${queuePos + 1} / ${queue.length}`;
  $('rev-category-badge').textContent = q.category;
  $('rev-category-badge').className = `badge badge-${q.category.toLowerCase()}`;
  $('rev-difficulty-badge').textContent = q.difficulty || '';

  const status = statusOf(q.id);
  const statusBadge = $('rev-status-badge');
  if (status === 'review') {
    statusBadge.textContent = 'Ratée';
    statusBadge.className = 'badge badge-status-review';
    statusBadge.style.display = '';
  } else if (status === 'new') {
    statusBadge.textContent = 'Nouvelle';
    statusBadge.className = 'badge badge-status-new';
    statusBadge.style.display = '';
  } else {
    statusBadge.style.display = 'none';
  }

  $('rev-question-text').innerHTML = formatInlineCode(q.question);
  const codeBox = $('rev-code-box');
  if (q.codeSnippet) {
    codeBox.textContent = q.codeSnippet;
    codeBox.style.display = 'block';
  } else {
    codeBox.style.display = 'none';
  }

  optionButtons.forEach((btn, i) => {
    btn.querySelector('.key-text').textContent = q.options[i];
    btn.disabled = false;
    btn.classList.remove('correct-reveal', 'dimmed', 'wrong-pick', 'pressed');
  });

  $('rev-feedback').style.display = 'none';
  $('rev-next-btn').style.display = 'none';
}

async function answer(index) {
  if (answered) return;
  const q = byId(queue[queuePos]);
  if (!q) return;
  answered = true;
  optionButtons.forEach(b => { b.disabled = true; });
  optionButtons[index].classList.add('pressed');

  let result;
  try {
    const res = await fetch(`/api/revision/${q.id}/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answerIndex: index })
    });
    result = await res.json();
    if (!res.ok) throw new Error(result.error || 'Erreur serveur');
  } catch (e) {
    answered = false;
    optionButtons.forEach(b => { b.disabled = false; b.classList.remove('pressed'); });
    $('rev-feedback').style.display = 'block';
    $('rev-feedback-title').textContent = 'Serveur injoignable, réessaie.';
    $('rev-feedback-explanation').innerHTML = '';
    return;
  }

  recordRevisionAnswer(progress, q.id, result.correct);
  saveRevisionProgress(progress);

  const firstTime = !sessionStats.seen.has(q.id);
  sessionStats.seen.add(q.id);
  sessionStats.asked += 1;
  if (result.correct && firstTime) sessionStats.firstTryCorrect += 1;
  if (!result.correct) sessionStats.wrong.add(q.id);
  if (result.correct) sessionStats.wrong.delete(q.id);

  optionButtons.forEach((btn, i) => {
    if (i === result.correctIndex) btn.classList.add('correct-reveal');
    else if (i === index) btn.classList.add('wrong-pick');
    else btn.classList.add('dimmed');
  });

  const letter = 'ABCD'[result.correctIndex];
  const title = $('rev-feedback-title');
  title.className = `rev-feedback-title ${result.correct ? 'ok' : 'ko'}`;
  title.textContent = result.correct
    ? 'Bonne réponse'
    : `Raté. La bonne réponse : [${letter}] ${result.correctAnswerText}`;
  $('rev-feedback-explanation').innerHTML = result.explanation
    ? `<span class="explanation-label">${icon('lightbulb')} Pourquoi ?</span> ${formatExplanationHtml(result.explanation)}`
    : '';

  // Une erreur revient un peu plus loin dans la session (dans la limite de MAX_REQUEUE)
  let requeued = false;
  if (!result.correct && (requeueCount[q.id] || 0) < MAX_REQUEUE) {
    requeueCount[q.id] = (requeueCount[q.id] || 0) + 1;
    queue.splice(Math.min(queuePos + 1 + REQUEUE_DISTANCE, queue.length), 0, q.id);
    requeued = true;
  }
  $('rev-feedback-requeue').innerHTML = requeued
    ? `${icon('repeat')} Elle reviendra un peu plus loin dans cette session.`
    : `${icon('calendar')} Prochaine révision ${formatDue(progress[q.id].due)}.`;
  $('rev-position').textContent = `${queuePos + 1} / ${queue.length}`;

  $('rev-feedback').style.display = 'block';
  $('rev-next-btn').style.display = '';
  $('rev-next-btn').innerHTML = `${queuePos + 1 < queue.length ? 'Suivant' : 'Voir le bilan'} ${icon('arrow-right')}`;
  $('rev-next-btn').focus({ preventScroll: true });
  playSound(result.correct ? 'playCorrect' : 'playWrong');
}

function next() {
  if (!answered) return;
  queuePos += 1;
  if (queuePos >= queue.length) return endSession();
  playSound('playClick');
  showQuestion();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// --- Vue 3 : bilan ---

function endSession() {
  const stats = sessionStats;
  const distinct = stats ? stats.seen.size : 0;
  const masteredNow = questions.filter(q => statusOf(q.id) === 'mastered').length;
  const gained = stats ? masteredNow - stats.masteredBefore : 0;
  const stillWrong = stats ? stats.wrong.size : 0;

  const scoreEl = $('rev-summary-score');
  scoreEl.textContent = distinct
    ? `${stats.firstTryCorrect} / ${distinct} du premier coup`
    : 'Session vide';
  const ratio = distinct ? stats.firstTryCorrect / distinct : 0;
  scoreEl.className = `rev-summary-score ${ratio >= 0.8 ? 'good' : ratio >= 0.5 ? 'medium' : 'low'}`;
  const parts = [];
  if (gained > 0) parts.push(`${gained} nouvelle${gained > 1 ? 's' : ''} question${gained > 1 ? 's' : ''} maîtrisée${gained > 1 ? 's' : ''}`);
  parts.push(stillWrong > 0
    ? `${stillWrong} question${stillWrong > 1 ? 's' : ''} encore ratée${stillWrong > 1 ? 's' : ''}`
    : 'aucune erreur en suspens');
  const dueLeft = dueQuestions().length;
  parts.push(dueLeft > 0 ? `reste ${dueLeft} à revoir aujourd'hui` : 'rien d\'autre à revoir aujourd\'hui');
  const summary = parts.join(' · ');
  $('rev-summary-text').textContent = `${summary.charAt(0).toUpperCase()}${summary.slice(1)}. Total : ${masteredNow} / ${questions.length} questions maîtrisées.`;

  // Après une séance du jour, on propose de la finir avant d'ouvrir une session libre
  sessionMode = sessionMode === 'due' && dueLeft > 0 ? 'due' : 'mix';
  $('rev-summary-again-btn').innerHTML = `${icon('play')} ${sessionMode === 'due' ? 'Continuer les révisions du jour' : 'Nouvelle session'}`;
  $('rev-summary-review-btn').style.display = stillWrong > 0 ? '' : 'none';

  renderSetup();
  showView('summary');
  if (distinct > 0 && stats.firstTryCorrect === distinct && window.fx) {
    window.fx.confetti({ durationMs: 2500 });
  }
  playSound('playVictory');
}

// --- Réinitialisation (2 clics, comme les autres actions destructrices) ---

function disarmReset() {
  clearTimeout(resetArmTimer);
  const btn = $('rev-reset-btn');
  btn.classList.remove('is-armed');
  btn.textContent = 'Réinitialiser ma progression';
}

$('rev-reset-btn').addEventListener('click', () => {
  const btn = $('rev-reset-btn');
  if (!btn.classList.contains('is-armed')) {
    btn.classList.add('is-armed');
    btn.textContent = 'Confirmer : tout effacer ?';
    resetArmTimer = setTimeout(disarmReset, 3000);
    return;
  }
  disarmReset();
  progress = {};
  saveRevisionProgress(progress);
  renderSetup();
});

// --- Événements ---

optionButtons.forEach(btn => {
  btn.addEventListener('click', () => answer(parseInt(btn.dataset.index, 10)));
});
$('rev-next-btn').addEventListener('click', next);
$('rev-stop-btn').addEventListener('click', endSession);
$('rev-today-btn').addEventListener('click', () => startSession('due'));
$('rev-start-btn').addEventListener('click', () => startSession('mix'));
$('rev-review-btn').addEventListener('click', () => startSession('errors'));
$('rev-summary-again-btn').addEventListener('click', () => startSession(sessionMode));
$('rev-summary-review-btn').addEventListener('click', () => startSession('errors'));
$('rev-summary-setup-btn').addEventListener('click', () => { renderSetup(); showView('setup'); });

document.addEventListener('keydown', (e) => {
  if (views.session.style.display === 'none' || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toLowerCase();
  const index = ['a', 'b', 'c', 'd'].indexOf(key) >= 0 ? ['a', 'b', 'c', 'd'].indexOf(key) : ['1', '2', '3', '4'].indexOf(key);
  if (!answered && index >= 0) {
    e.preventDefault();
    answer(index);
  } else if (answered && (e.key === 'Enter' || e.key === ' ') && document.activeElement !== $('rev-next-btn')) {
    e.preventDefault();
    next();
  }
});

onProgressChanged(REVISION_PROGRESS_KEY, () => {
  progress = loadRevisionProgress();
  if (questions.length) renderSetup();
});

// --- Chargement ---

async function init() {
  try {
    const res = await fetch('/api/revision/questions');
    const data = await res.json();
    questions = Array.isArray(data.questions) ? data.questions : [];
  } catch (e) {
    questions = [];
  }
  if (questions.length === 0) {
    $('rev-filter-summary').textContent = 'Impossible de charger les questions. Vérifie que le serveur DevArena tourne.';
    $('rev-start-btn').disabled = true;
    $('rev-review-btn').disabled = true;
    $('rev-today').style.display = 'none';
    return;
  }
  renderSetup();
  // Lien direct depuis le récapitulatif de fin de partie : revision.html?mode=erreurs
  if (new URLSearchParams(location.search).get('mode') === 'erreurs'
      && questions.some(q => statusOf(q.id) === 'review')) {
    sessionSize = SESSION_SIZES[SESSION_SIZES.length - 1];
    startSession('errors');
  }
}

init();
