// ==========================================================================
// DEVARENA - LABS « TAPE LA COMMANDE » (entraînement solo)
// La page reçoit les missions sans les solutions ; chaque commande est
// vérifiée par le serveur (POST /api/labs/:id/check).
// Progression stockée dans le navigateur (localStorage), sans compte.
// ==========================================================================

const DIFFICULTY_ORDER = ['Débutant', 'Intermédiaire', 'Avancé', 'Expert'];
const DUE_SESSION_SIZE = 10; // « À revoir aujourd'hui » se fait par séances courtes

const categoryChips = document.getElementById('lab-category-chips');
const difficultyChips = document.getElementById('lab-difficulty-chips');
const todoOnlyToggle = document.getElementById('lab-todo-only');
const progressText = document.getElementById('labs-progress-text');
const progressFill = document.getElementById('labs-progress-fill');

const termTitle = document.getElementById('lab-term-title');
const positionLabel = document.getElementById('lab-position');
const labBody = document.getElementById('lab-body');
const labEmpty = document.getElementById('lab-empty');
const categoryBadge = document.getElementById('lab-category-badge');
const difficultyBadge = document.getElementById('lab-difficulty-badge');
const statusBadge = document.getElementById('lab-status-badge');
const missionText = document.getElementById('lab-mission');
const contextBlock = document.getElementById('lab-context');
const logArea = document.getElementById('lab-log');
const labForm = document.getElementById('lab-form');
const labInput = document.getElementById('lab-input');
const submitBtn = document.getElementById('lab-submit');
const hintBtn = document.getElementById('lab-hint-btn');
const revealBtn = document.getElementById('lab-reveal-btn');
const nextBtn = document.getElementById('lab-next-btn');
const hintBox = document.getElementById('lab-hint');
const explanationBox = document.getElementById('lab-explanation');

let labs = [];
let progress = loadLabsProgress();
let selectedCategory = null;   // null = toutes
let selectedDifficulty = null; // null = tous
let currentLab = null;
let locked = false;            // lab résolu ou solution révélée : saisie terminée
let failsOnCurrent = 0;
let revealArmTimer = null;
const commandHistory = [];
let historyIndex = -1;

// Lien avec les cours : labId -> { moduleIdx, lessonIdx, lessonId, title }
const COURSE_ORDER_KEY = 'devarena_labs_course_order';
let courseModules = [];
const lessonOfLab = new Map();
let courseOrder = localStorage.getItem(COURSE_ORDER_KEY) !== '0'; // true = suit l'ordre des leçons
let reviewQueue = null; // séance « À revoir aujourd'hui » : ids des labs, ou null
let hintedNow = false; // indice demandé pendant l'essai en cours
let wantedLab = null; // ?lab=ID, consommé une seule fois

// --- Progression (localStorage, toujours protégé : navigation privée, etc.) ---

function saveProgress() {
  try {
    localStorage.setItem(LABS_PROGRESS_KEY, JSON.stringify(progress));
  } catch (e) {
    /* stockage indisponible : la progression vit le temps de la page */
  }
}

function entryFor(id) {
  if (!progress[id]) progress[id] = { solved: false, attempts: 0, hinted: false, revealed: false, lastSeen: 0, box: 0, due: 0 };
  return progress[id];
}

function isSolved(id) {
  return !!(progress[id] && progress[id].solved);
}

// Labs à revoir aujourd'hui, toutes catégories : solution vue d'abord, puis les plus en retard
function dueLabs() {
  const rank = l => (progress[l.id].box === 0 ? -1 : progress[l.id].due);
  return labs.filter(l => isLabDue(progress[l.id])).sort((a, b) => rank(a) - rank(b));
}

function renderToday() {
  renderDueToday({
    items: dueLabs().map(l => ({ category: l.category, text: l.mission, missed: progress[l.id].box === 0 })),
    upcoming: labs.map(l => progress[l.id]).filter(e => e && (e.solved || e.revealed) && !isRevisionDue(e)).map(e => e.due),
    sessionSize: DUE_SESSION_SIZE,
    noun: 'lab',
    firstTime: 'Réussis un premier lab : il reviendra ici demain, puis de plus en plus tard.'
  });
}

function startReview() {
  const due = dueLabs().slice(0, DUE_SESSION_SIZE);
  if (!due.length) return;
  playSound('playClick');
  reviewQueue = due.map(l => l.id);
  showLab(due[0]);
  document.getElementById('lab-terminal').scrollIntoView({ behavior: 'smooth' });
}

// --- Utilitaires d'affichage ---

// Texte sûr, avec les `extraits` entre accents graves rendus en <code>
function formatInline(text) {
  return escapeHtmlCommon(text).replace(/`([^`]+)`/g, '<code>$1</code>');
}

function logLine(html, kind = '') {
  const line = document.createElement('div');
  line.className = `lab-log-line ${kind}`;
  line.innerHTML = html;
  logArea.appendChild(line);
  logArea.scrollTop = logArea.scrollHeight;
}

function playSound(name) {
  if (window.soundManager && typeof window.soundManager[name] === 'function') {
    window.soundManager[name]();
  }
}

// --- Filtres ---

function courseRank(lab) {
  const at = lessonOfLab.get(lab.id);
  return at ? at.moduleIdx * 1000 + at.lessonIdx : Number.MAX_SAFE_INTEGER;
}

function filteredLabs() {
  const byDifficulty = (a, b) => (DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty)) || (a.id - b.id);
  return labs
    .filter(l => !selectedCategory || l.category === selectedCategory)
    .filter(l => !selectedDifficulty || l.difficulty === selectedDifficulty)
    .sort(courseOrder && lessonOfLab.size ? (a, b) => (courseRank(a) - courseRank(b)) || byDifficulty(a, b) : byDifficulty);
}

// Ouvre un lab en ajustant le filtre de difficulté s'il le masquait
function openLab(lab) {
  reviewQueue = null;
  if (!filteredLabs().some(l => l.id === lab.id)) selectedDifficulty = null;
  renderChips();
  renderProgress();
  showLab(lab);
}

// Parcours : les leçons du module choisi, avec les labs réussis de chacune
function renderPath() {
  const box = document.getElementById('lab-path');
  if (!box) return;
  const mod = courseOrder && selectedCategory ? courseModules.find(m => m.category === selectedCategory) : null;
  const items = mod ? mod.lessons.map((l, i) => ({ l, num: i + 1, mine: (l.labs || []).map(id => labs.find(x => x.id === id)).filter(Boolean) })).filter(x => x.mine.length) : [];
  if (!items.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
  const current = currentLab ? lessonOfLab.get(currentLab.id) : null;
  box.style.display = '';
  box.innerHTML = `<div class="labs-filter-label">Parcours ${escapeHtmlCommon(mod.title)} : un lab par leçon</div><ol class="lab-path-list"></ol>`;
  const ol = box.querySelector('ol');
  items.forEach(({ l, num, mine }) => {
    const done = mine.filter(x => isSolved(x.id)).length;
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `lab-path-item${done === mine.length ? ' done' : ''}${current && current.lessonId === l.id ? ' current' : ''}`;
    btn.innerHTML = `<span class="lab-path-num">${num}</span><span class="lab-path-title">${escapeHtmlCommon(l.title)}</span><span class="lab-path-count">${done} / ${mine.length}</span>`;
    btn.addEventListener('click', () => { playSound('playClick'); openLab(mine.find(x => !isSolved(x.id)) || mine[0]); });
    li.appendChild(btn);
    ol.appendChild(li);
  });
  const cur = ol.querySelector('.current');
  if (cur && ol.scrollHeight > ol.clientHeight) ol.scrollTop = Math.max(0, cur.offsetTop - ol.offsetTop - 40);
}

function makeChip(label, countText, active, onClick) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = `filter-chip${active ? ' active' : ''}`;
  chip.innerHTML = `${techLogoHtml(label)}${escapeHtmlCommon(label)}${countText ? `<span class="chip-count">${countText}</span>` : ''}`;
  chip.addEventListener('click', () => {
    playSound('playClick');
    onClick();
  });
  return chip;
}

function renderChips() {
  const categories = [...new Set(labs.map(l => l.category))];
  categoryChips.innerHTML = '';
  categoryChips.appendChild(makeChip('Toutes', `${labs.filter(l => isSolved(l.id)).length}/${labs.length}`, !selectedCategory, () => {
    selectedCategory = null;
    onFilterChange();
  }));
  categories.forEach(cat => {
    const inCat = labs.filter(l => l.category === cat);
    const solved = inCat.filter(l => isSolved(l.id)).length;
    categoryChips.appendChild(makeChip(cat, `${solved}/${inCat.length}`, selectedCategory === cat, () => {
      selectedCategory = cat;
      onFilterChange();
    }));
  });

  difficultyChips.innerHTML = '';
  difficultyChips.appendChild(makeChip('Tous', '', !selectedDifficulty, () => {
    selectedDifficulty = null;
    onFilterChange();
  }));
  DIFFICULTY_ORDER
    .filter(d => labs.some(l => l.difficulty === d))
    .forEach(d => {
      difficultyChips.appendChild(makeChip(d, '', selectedDifficulty === d, () => {
        selectedDifficulty = d;
        onFilterChange();
      }));
    });
}

function renderProgress() {
  const list = filteredLabs();
  const solvedInFilter = list.filter(l => isSolved(l.id)).length;
  const solvedTotal = labs.filter(l => isSolved(l.id)).length;
  renderToday();
  progressText.textContent = `${solvedTotal} / ${labs.length} réussis`;
  progressFill.style.width = list.length ? `${Math.round((solvedInFilter / list.length) * 100)}%` : '0%';
  renderPath();
}

function onFilterChange() {
  reviewQueue = null;
  renderChips();
  renderProgress();
  showLab(takeWantedLab() || pickFirst());
}

// ?lab=ID : ouvre directement ce lab (récapitulatif de partie, cours), une seule fois
function takeWantedLab() {
  const lab = Number.isInteger(wantedLab) ? labs.find(l => l.id === wantedLab) : null;
  wantedLab = null;
  return lab;
}

// --- Navigation entre labs ---

function pickFirst() {
  const list = filteredLabs();
  return list.find(l => !isSolved(l.id)) || (todoOnlyToggle.checked ? null : list[0]) || null;
}

function pickNext() {
  const list = filteredLabs();
  if (list.length === 0) return null;
  const start = currentLab ? list.findIndex(l => l.id === currentLab.id) : -1;
  for (let step = 1; step <= list.length; step++) {
    const candidate = list[(start + step) % list.length];
    if (!todoOnlyToggle.checked || !isSolved(candidate.id)) return candidate;
  }
  return null;
}

function showEmpty(message) {
  currentLab = null;
  labBody.style.display = 'none';
  labEmpty.style.display = 'block';
  labEmpty.innerHTML = message;
  positionLabel.textContent = '';
  termTitle.textContent = 'student@devarena:~/labs';
}

function showLab(lab) {
  if (!lab) {
    const list = filteredLabs();
    showEmpty(list.length > 0
      ? 'Tous les labs de ce filtre sont réussis. Change de filtre, ou décoche « Seulement les labs pas encore réussis » pour les rejouer.'
      : 'Aucun lab ne correspond à ce filtre.');
    return;
  }

  currentLab = lab;
  locked = false;
  failsOnCurrent = 0;
  hintedNow = false;
  historyIndex = -1;
  disarmReveal();

  labBody.style.display = 'block';
  labEmpty.style.display = 'none';

  const order = reviewQueue || filteredLabs().map(l => l.id);
  positionLabel.textContent = `${reviewQueue ? 'révision ' : ''}${order.indexOf(lab.id) + 1} / ${order.length}`;
  termTitle.textContent = `student@devarena:~/labs/${lab.category.toLowerCase()}`;

  const at = lessonOfLab.get(lab.id);
  const lessonLink = document.getElementById('lab-lesson-link');
  if (lessonLink) {
    if (at) {
      lessonLink.href = `cours.html#${encodeURIComponent(at.lessonId)}`;
      lessonLink.textContent = `Leçon ${at.lessonIdx + 1} : ${at.title}`;
      lessonLink.style.display = '';
    } else {
      lessonLink.style.display = 'none';
    }
  }
  renderPath();

  categoryBadge.textContent = lab.category;
  categoryBadge.className = `badge badge-${lab.category.toLowerCase()}`;
  difficultyBadge.textContent = lab.difficulty;

  const entry = progress[lab.id];
  if (isLabDue(entry)) {
    statusBadge.textContent = 'À revoir';
    statusBadge.className = 'badge badge-status-review';
    statusBadge.style.display = '';
  } else if (entry && entry.solved) {
    statusBadge.textContent = 'Réussi';
    statusBadge.className = 'badge badge-status-ok';
    statusBadge.style.display = '';
  } else if (entry && entry.revealed) {
    statusBadge.textContent = 'Solution vue';
    statusBadge.className = 'badge badge-status-seen';
    statusBadge.style.display = '';
  } else {
    statusBadge.style.display = 'none';
  }

  missionText.textContent = lab.mission;
  if (lab.context) {
    contextBlock.textContent = lab.context;
    contextBlock.style.display = 'block';
  } else {
    contextBlock.style.display = 'none';
  }

  logArea.innerHTML = '';
  logLine(`<span class="lab-comment"># Lab n°${lab.id}. Tape la commande, puis Entrée.</span>`);

  hintBox.style.display = 'none';
  explanationBox.style.display = 'none';
  labInput.value = '';
  setInputEnabled(true);
  hintBtn.disabled = false;
  revealBtn.disabled = false;

  // Pas de focus automatique sur écran tactile : le clavier virtuel masquerait la mission
  if (!window.matchMedia('(pointer: coarse)').matches) labInput.focus();
}

function setInputEnabled(enabled) {
  labInput.disabled = !enabled;
  submitBtn.disabled = !enabled;
}

function lockLab() {
  locked = true;
  setInputEnabled(false);
  hintBtn.disabled = true;
  revealBtn.disabled = true;
  disarmReveal();
  renderChips();
  renderProgress();
  nextBtn.focus();
}

function showExplanation(solution, explanation) {
  explanationBox.innerHTML = `
    <div class="lab-solution">Solution : <code>${escapeHtmlCommon(solution)}</code></div>
    <div>${formatInline(explanation)}</div>`;
  explanationBox.style.display = 'block';
}

// --- Actions ---

const NEAR_MESSAGES = {
  subcommand: "Presque : bon outil et bonne sous-commande. Vérifie les options et les arguments.",
  command: "Bon outil, mais pas la bonne sous-commande ou les bons arguments.",
  none: "Ce n'est pas la commande attendue."
};

async function submitCommand(event) {
  event.preventDefault();
  if (!currentLab || locked) return;
  const answer = labInput.value.trim();
  if (!answer) return;

  commandHistory.push(answer);
  historyIndex = -1;
  logLine(`<span class="lab-ps1">$</span> ${escapeHtmlCommon(answer)}`, 'cmd');
  labInput.value = '';
  setInputEnabled(false);

  const lab = currentLab;
  try {
    const res = await fetch(`/api/labs/${lab.id}/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answer })
    });
    const data = await res.json();
    if (currentLab !== lab) return; // l'utilisateur a changé de lab entre-temps

    if (!res.ok) {
      logLine(`${escapeHtmlCommon(data.error || 'Erreur du serveur.')}`, 'warn');
      setInputEnabled(true);
      labInput.focus();
      return;
    }

    const entry = entryFor(lab.id);
    if (data.correct) {
      const counted = recordLabSuccess(entry, { fails: failsOnCurrent, hinted: hintedNow });
      saveProgress();
      logLine(counted ? 'Correct.' : 'Correct, mais tu viens de voir la solution : refais-le demain pour le valider.', 'ok');
      logLine(`<span class="lab-comment"># Prochaine révision ${formatDue(entry.due)}.</span>`);
      showExplanation(data.solution, data.explanation);
      playSound('playCorrect');
      lockLab();
    } else {
      entry.attempts += 1;
      saveProgress();
      failsOnCurrent += 1;
      logLine(escapeHtmlCommon(NEAR_MESSAGES[data.near] || NEAR_MESSAGES.none), 'ko');
      if (failsOnCurrent === 2 && hintBox.style.display === 'none') {
        logLine('<span class="lab-comment"># Besoin d\'un coup de pouce ? Essaie « Indice ».</span>');
      }
      playSound('playWrong');
      setInputEnabled(true);
      labInput.focus();
    }
  } catch (e) {
    logLine('Serveur injoignable, réessaie.', 'warn');
    setInputEnabled(true);
  }
}

function showHint() {
  if (!currentLab || locked) return;
  hintBox.innerHTML = `${icon('lightbulb')} ${formatInline(currentLab.hint)}`;
  hintBox.style.display = 'block';
  entryFor(currentLab.id).hinted = true;
  hintedNow = true;
  saveProgress();
  playSound('playClick');
}

function disarmReveal() {
  clearTimeout(revealArmTimer);
  revealBtn.classList.remove('is-armed');
  revealBtn.innerHTML = `${icon('eye')} Solution`;
}

// Révéler la solution demande deux clics (comme l'arrêt de partie côté Host)
async function revealSolution() {
  if (!currentLab || locked) return;
  if (!revealBtn.classList.contains('is-armed')) {
    revealBtn.classList.add('is-armed');
    revealBtn.textContent = 'Confirmer ?';
    revealArmTimer = setTimeout(disarmReveal, 3000);
    return;
  }
  disarmReveal();

  const lab = currentLab;
  try {
    const res = await fetch(`/api/labs/${lab.id}/reveal`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok || currentLab !== lab) return;
    const entry = entryFor(lab.id);
    recordLabReveal(entry);
    saveProgress();
    logLine('<span class="lab-comment"># Solution affichée. Ce lab reviendra demain.</span>');
    showExplanation(data.solution, data.explanation);
    lockLab();
  } catch (e) {
    logLine('Serveur injoignable, réessaie.', 'warn');
  }
}

function goNext() {
  playSound('playClick');
  if (reviewQueue) {
    const next = reviewQueue[reviewQueue.indexOf(currentLab && currentLab.id) + 1];
    if (next) { showLab(labs.find(l => l.id === next)); renderProgress(); return; }
    endReview();
    return;
  }
  showLab(pickNext());
  renderProgress();
}

function endReview() {
  reviewQueue = null;
  renderProgress();
  const left = dueLabs().length;
  showEmpty(`<p>${left ? `Séance terminée. Il reste ${left} lab${left > 1 ? 's' : ''} à revoir aujourd'hui.` : 'Révision du jour terminée.'}</p>
    <button type="button" class="btn btn-primary" id="lab-after-review">${left ? 'Continuer les révisions du jour' : 'Passer à un nouveau lab'}</button>`);
  document.getElementById('lab-after-review').addEventListener('click', () => { if (left) startReview(); else { showLab(pickFirst()); renderProgress(); } });
}

// Historique des commandes : flèches haut/bas, comme dans un vrai terminal
labInput.addEventListener('keydown', (e) => {
  if (commandHistory.length === 0) return;
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    historyIndex = historyIndex === -1 ? commandHistory.length - 1 : Math.max(0, historyIndex - 1);
    labInput.value = commandHistory[historyIndex];
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (historyIndex === -1) return;
    historyIndex += 1;
    if (historyIndex >= commandHistory.length) {
      historyIndex = -1;
      labInput.value = '';
    } else {
      labInput.value = commandHistory[historyIndex];
    }
  }
});

// Lab terminé : Entrée passe au suivant
document.addEventListener('keydown', (e) => {
  if (locked && e.key === 'Enter' && document.activeElement !== nextBtn) {
    e.preventDefault();
    goNext();
  }
});

labForm.addEventListener('submit', submitCommand);
hintBtn.addEventListener('click', showHint);
revealBtn.addEventListener('click', revealSolution);
nextBtn.addEventListener('click', goNext);
const courseOrderToggle = document.getElementById('lab-course-order');
if (courseOrderToggle) {
  courseOrderToggle.checked = courseOrder;
  courseOrderToggle.addEventListener('change', () => {
    courseOrder = courseOrderToggle.checked;
    reviewQueue = null;
    try { localStorage.setItem(COURSE_ORDER_KEY, courseOrder ? '1' : '0'); } catch (e) { /* stockage indisponible */ }
    renderProgress();
    if (currentLab) showLab(currentLab); // met à jour la position dans la liste
  });
}
document.getElementById('rev-today-btn').addEventListener('click', startReview);
todoOnlyToggle.addEventListener('change', () => {
  reviewQueue = null;
  renderProgress();
  if (todoOnlyToggle.checked && currentLab && isSolved(currentLab.id)) showLab(pickNext());
  else if (!currentLab) showLab(pickFirst());
});

onProgressChanged(LABS_PROGRESS_KEY, () => {
  progress = loadLabsProgress();
  if (labs.length) { renderChips(); renderProgress(); }
});

// --- Chargement ---

async function init() {
  try {
    const res = await fetch('/api/labs');
    const data = await res.json();
    labs = Array.isArray(data.labs) ? data.labs : [];
  } catch (e) {
    labs = [];
  }
  if (labs.length === 0) {
    showEmpty('Impossible de charger les labs. Vérifie que le serveur DevArena tourne.');
    return;
  }
  // Lien avec les cours (facultatif : sans cours, les labs restent utilisables)
  try {
    const res = await fetch('/api/courses');
    const data = await res.json();
    courseModules = Array.isArray(data.modules) ? data.modules : [];
    courseModules.forEach((m, moduleIdx) => m.lessons.forEach((l, lessonIdx) => {
      (l.labs || []).forEach(id => {
        if (!lessonOfLab.has(id)) lessonOfLab.set(id, { moduleIdx, lessonIdx, lessonId: l.id, title: l.title });
      });
    }));
  } catch (e) {
    courseModules = [];
  }
  const params = new URLSearchParams(location.search);
  wantedLab = Number.parseInt(params.get('lab'), 10);
  const requested = Number.isInteger(wantedLab) ? labs.find(l => l.id === wantedLab) : null;
  const cat = params.get('cat');
  if (requested) selectedCategory = requested.category;
  else if (cat && labs.some(l => l.category === cat)) selectedCategory = cat;
  renderChips();
  renderProgress();
  showLab(takeWantedLab() || pickFirst());
}

init();
