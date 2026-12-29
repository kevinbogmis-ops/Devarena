// ==========================================================================
// DEVARENA - COURS : leçons courtes avec visualisation pas à pas.
// Chaque étape décrit l'état complet de la scène (dossier de travail, index,
// dépôt, distant) : l'affichage se contente de le dessiner et de souligner
// ce qui vient de changer.
// ==========================================================================

const PROGRESS_KEY = 'devarena_courses_progress';
// Modules à scène vivante (décor en relief, un film par commande)
const LIVE_SCENES = { docker: createDockerScene, k8s: createK8sScene, git: createGitScene, linux: createLinuxScene, net: createNetScene, tf: createTfScene, ans: createAnsScene, aws: createAwsScene, cisco: createCiscoScene, supa: createSupaScene, mon: createMonScene };
const $ = id => document.getElementById(id);

let course = null;      // catalogue { modules: [...] } : leçons sans leur contenu
const fullModules = new Map(); // id de module -> promesse du module complet (chargé à la première leçon)
let lesson = null;      // leçon ouverte
let stepIndex = 0;
let stepRan = [];       // étapes dont la commande a été exécutée
let quizOrder = [];
let quizPos = 0;
let quizScore = 0;
let progress = loadProgress();
let currentModule = null; // module ouvert dans la vue liste (null = catalogue)

// Progression des labs (écrite par labs.js) : lue ici pour montrer l'avancement cours + labs
function labStats(lessons) {
  const p = loadLabsProgress();
  const ids = [...new Set(lessons.flatMap(l => l.labs || []))];
  return { done: ids.filter(id => p[id] && p[id].solved).length, total: ids.length };
}
let labsCatalog = null; // missions des labs (GET /api/labs), chargées au besoin
async function loadLabsCatalog() {
  if (labsCatalog) return labsCatalog;
  try {
    const res = await fetch('/api/labs');
    const data = await res.json();
    labsCatalog = new Map((data.labs || []).map(l => [l.id, l]));
  } catch (e) { labsCatalog = new Map(); }
  return labsCatalog;
}

function loadProgress() {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || {}; } catch (e) { return {}; }
}
function saveProgress() {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); } catch (e) { /* stockage plein ou refusé */ }
}
function playSound(name) {
  if (window.soundManager && typeof window.soundManager[name] === 'function') window.soundManager[name]();
}

// `code` et **gras**, après échappement
function fmt(text) {
  return formatInlineCode(text).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

// Contenu d'un module (étapes, quiz). Un échec n'est pas gardé : on pourra réessayer.
function loadModule(id) {
  if (!fullModules.has(id)) {
    const loading = fetch('/api/courses/' + encodeURIComponent(id)).then(res => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
    loading.catch(() => fullModules.delete(id));
    fullModules.set(id, loading);
  }
  return fullModules.get(id);
}
let lessonModule = null; // module de la leçon ouverte

// --- Vue 1 : catalogue des modules, puis leçons du module choisi ---

const isDone = l => !!(progress[l.id] && progress[l.id].done);
const moduleOf = id => course.modules.find(m => m.lessons.some(l => l.id === id));

function renderList() {
  const m = currentModule && course.modules.find(x => x.id === currentModule);
  if (m) renderModule(m); else renderCatalog();
}

function renderCatalog() {
  document.title = 'DevArena | Cours';
  const box = $('course-modules');
  const doneAll = course.modules.reduce((n, m) => n + m.lessons.filter(isDone).length, 0);
  const totalAll = course.modules.reduce((n, m) => n + m.lessons.length, 0);
  box.innerHTML = `
    <h1 class="catalog-title">Cours</h1>
    <p class="lesson-goal">${course.modules.length} parcours, ${totalAll} leçons courtes avec une scène qui montre ce qui se passe vraiment. ${doneAll ? `Tu en as terminé ${doneAll}.` : 'Choisis une techno pour commencer.'}</p>
    <div class="module-grid"></div>
    <p class="module-more"><a href="progression.html">Sauvegarder ou transférer ma progression</a></p>`;
  const grid = box.querySelector('.module-grid');
  course.modules.forEach(m => {
    const done = m.lessons.filter(isDone).length, total = m.lessons.length;
    const next = m.lessons.find(l => !isDone(l));
    const ls = labStats(m.lessons);
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'module-tile';
    tile.innerHTML = `
      <span class="module-tile-head">${techLogoHtml(m.category)}<strong>${escapeHtmlCommon(m.title)}</strong></span>
      <span class="module-tile-intro">${fmt(m.intro)}</span>
      <span class="module-tile-bar" aria-hidden="true"><i style="width:${Math.round(100 * done / total)}%"></i></span>
      ${ls.total ? `<span class="module-tile-bar module-tile-bar-labs" aria-hidden="true"><i style="width:${Math.round(100 * ls.done / ls.total)}%"></i></span>` : ''}
      <span class="module-tile-meta"><span>${done} / ${total} leçons${ls.total ? ` · ${ls.done} / ${ls.total} labs` : ''}</span><span class="module-tile-go">${done === total ? 'Revoir' : done ? 'Reprendre' : 'Commencer'} ${icon('arrow-right', 14)}</span></span>`;
    tile.title = next ? 'Prochaine leçon : ' + next.title : 'Tout est terminé';
    tile.addEventListener('click', () => { playSound('playClick'); location.hash = 'm/' + m.id; });
    grid.appendChild(tile);
  });
}

function lessonRow(m, l) {
  const p = progress[l.id];
  const lp = labStats([l]);
  const li = document.createElement('li');
  li.innerHTML = `
    <button type="button" class="lesson-row">
      <span class="lesson-num">${m.lessons.indexOf(l) + 1}</span>
      <span class="lesson-row-text"><strong>${escapeHtmlCommon(l.title)}</strong><small>${escapeHtmlCommon(l.goal)}</small></span>
      <span class="lesson-meta">${lp.total ? `<span class="lesson-labs-count${lp.done === lp.total ? ' all' : ''}" title="Labs réussis">${lp.done}/${lp.total} lab${lp.total > 1 ? 's' : ''}</span> ` : ''}${p && p.done ? `${icon('check', 14)} ${p.score}/${p.total}` : `${l.minutes} min`}</span>
    </button>`;
  li.firstElementChild.addEventListener('click', () => { playSound('playClick'); location.hash = l.id; });
  return li;
}

function renderModule(m) {
  document.title = 'DevArena | ' + m.title;
  const box = $('course-modules');
  const done = m.lessons.filter(isDone).length, total = m.lessons.length;
  const next = m.lessons.find(l => !isDone(l));
  const mls = labStats(m.lessons);
  box.innerHTML = `
    <button type="button" class="btn-sound-toggle" id="module-back">${icon('arrow-left')} Tous les cours</button>
    <h1 class="module-title">${techLogoHtml(m.category)}${escapeHtmlCommon(m.title)}</h1>
    <p class="lesson-goal">${fmt(m.intro)}</p>
    <div class="module-summary">
      <span class="module-tile-bar" aria-hidden="true"><i style="width:${Math.round(100 * done / total)}%"></i></span>
      <span>${done} / ${total} terminées</span>
      ${mls.total ? `<span class="module-tile-bar module-tile-bar-labs" aria-hidden="true"><i style="width:${Math.round(100 * mls.done / mls.total)}%"></i></span><span>${mls.done} / ${mls.total} labs</span>` : ''}
      ${mls.total ? `<a class="btn btn-secondary" href="labs.html?cat=${encodeURIComponent(m.category)}">Parcours de labs</a>` : ''}
      ${next ? `<button type="button" class="btn btn-primary" id="module-resume">${done ? 'Reprendre' : 'Commencer'} : ${escapeHtmlCommon(next.title)}</button>` : ''}
    </div>
    <div id="module-body"></div>
    ${m.more ? `<p class="module-more"><a href="${escapeHtmlCommon(m.more.url)}" target="_blank" rel="noopener">${escapeHtmlCommon(m.more.label)}</a></p>` : ''}`;
  $('module-back').addEventListener('click', () => { history.pushState('', '', location.pathname); route(); });
  const resume = $('module-resume');
  if (resume) resume.addEventListener('click', () => { playSound('playClick'); location.hash = next.id; });
  const body = $('module-body');
  const byId = new Map(m.lessons.map(l => [l.id, l]));
  const groups = m.sections && m.sections.length ? m.sections.map(s => ({ title: s.title, lessons: s.lessons.map(id => byId.get(id)) })) : [{ title: '', lessons: m.lessons }];
  const firstOpen = groups.findIndex(g => g.lessons.some(l => !isDone(l)));
  groups.forEach((g, gi) => {
    const gDone = g.lessons.filter(isDone).length;
    const ol = document.createElement('ol');
    ol.className = 'lesson-list';
    g.lessons.forEach(l => ol.appendChild(lessonRow(m, l)));
    if (!g.title) { body.appendChild(ol); return; }
    const det = document.createElement('details');
    det.className = 'module-section';
    det.open = gi === (firstOpen < 0 ? 0 : firstOpen);
    det.innerHTML = `<summary><span class="module-section-title">${escapeHtmlCommon(g.title)}</span><span class="module-section-count">${gDone} / ${g.lessons.length}</span></summary>`;
    det.appendChild(ol);
    body.appendChild(det);
  });
}

// --- Visualisation ---

let scene = null;
function renderViz(state, prev) { scene.render(state, prev); }

function renderTerm(cmd, out) {
  const term = $('viz-term');
  if (!cmd) { term.textContent = ''; term.style.display = 'none'; return; }
  term.style.display = '';
  term.innerHTML = `<span class="viz-prompt">$</span> ${escapeHtmlCommon(cmd)}` + (out && out.length ? '\n' + out.map(escapeHtmlCommon).join('\n') : '');
}

// --- Vue 2 : une leçon ---

// Normalise une commande tapée : espaces multiples, guillemets typographiques, « ; » final
function normalizeCmd(text) {
  return String(text || '').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').trim().replace(/\s+/g, ' ').replace(/;$/, '');
}

function isAcceptedCmd(step, typed) {
  const t = normalizeCmd(typed);
  if (!t) return false;
  if (t === normalizeCmd(step.cmd)) return true;
  if (scene && scene.accepts && scene.accepts(stepIndex, t)) return true;
  if ((step.alt || []).some(a => t === normalizeCmd(a))) return true;
  return !!step.match && new RegExp(step.match).test(t);
}

let attempts = 0;
const isTouch = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

function setFeedback(text, kind) {
  const el = $('step-feedback');
  el.textContent = text;
  el.className = 'step-feedback' + (kind ? ' is-' + kind : '');
}

function showStep(i, animate) {
  stepIndex = i;
  attempts = 0;
  const step = lesson.steps[i];
  const n = lesson.steps.length;
  $('step-counter').textContent = `étape ${i + 1} / ${n}`;
  $('step-dots').innerHTML = lesson.steps.map((_, k) => `<span class="${k < i ? 'is-done' : k === i ? 'is-current' : ''}"></span>`).join('');
  $('step-title').textContent = step.title || '';
  $('step-title').style.display = step.title ? '' : 'none';
  $('step-say').innerHTML = fmt(step.say);
  $('step-prev').disabled = i === 0;

  const hasCmd = !!step.cmd;
  const ran = !hasCmd || stepRan[i];
  const input = $('step-input');
  $('step-form').style.display = hasCmd ? '' : 'none';
  document.querySelector('#step-form .lab-ps1').textContent = hasCmd && scene.prompt ? scene.prompt(i) : '$';
  input.value = hasCmd && ran ? step.cmd : '';
  input.disabled = ran;
  $('step-run').disabled = ran;
  $('step-reveal').style.display = 'none';
  setFeedback(hasCmd && ran ? 'Commande exécutée.' : '', hasCmd && ran ? 'ok' : '');
  $('step-next').disabled = !ran;
  $('step-next').innerHTML = (i === n - 1 ? 'Terminer' : 'Suivant') + ' ' + icon('arrow-right');

  const before = i > 0 ? lesson.steps[i - 1].state : null;
  if (scene.live) {
    scene.step(i, !ran ? 'wait' : animate ? 'play' : 'end');
    if (!ran && !isTouch()) input.focus({ preventScroll: true });
  } else if (ran) {
    renderViz(step.state, animate ? before : null);
    renderTerm(step.cmd, step.out);
  } else {
    renderViz(before || step.state, null);
    renderTerm(null);
    if (!isTouch()) input.focus({ preventScroll: true });
  }
}

function submitCommand(ev) {
  ev.preventDefault();
  const step = lesson.steps[stepIndex];
  if (!step.cmd || stepRan[stepIndex]) return;
  const typed = $('step-input').value;
  if (!normalizeCmd(typed)) { setFeedback('Tape la commande, puis Entrée.', 'warn'); return; }
  if (isAcceptedCmd(step, typed)) { completeStep(typed); return; }
  attempts++;
  playSound('playWrong');
  const t = normalizeCmd(typed).split(' ');
  const want = normalizeCmd(step.cmd).split(' ');
  const said = scene.refusal && scene.refusal(stepIndex, normalizeCmd(typed)); // le message que l'équipement afficherait
  setFeedback((t[0] === want[0] && t[1] === want[1]
    ? 'Presque : la bonne commande, mais vérifie les options ou le nom.'
    : t[0] === want[0] ? 'Le bon outil, mais pas la bonne sous-commande.' : 'Ce n\'est pas la commande attendue. Relis l\'explication.')
    + (said ? ` L'équipement répondrait : ${said}` : ''), 'ko');
  if (attempts >= 2) $('step-reveal').style.display = '';
}

function completeStep(typed) {
  const step = lesson.steps[stepIndex];
  stepRan[stepIndex] = true;
  playSound('playCorrect');
  $('step-input').disabled = true;
  $('step-run').disabled = true;
  $('step-reveal').style.display = 'none';
  setFeedback('Bien joué, commande exécutée.', 'ok');
  $('step-next').disabled = false;
  $('step-next').focus({ preventScroll: true });
  if (scene.live) {
    scene.step(stepIndex, 'play', normalizeCmd(typed));
    revealScene();
    return;
  }
  const before = stepIndex > 0 ? lesson.steps[stepIndex - 1].state : null;
  renderViz(step.state, before);
  renderTerm(normalizeCmd(typed), step.out);
}

// Petit écran : la scène est sous le texte, on l'amène à l'écran quand elle s'anime
function revealScene() {
  const r = $('viz').getBoundingClientRect();
  if (r.top < 0 || r.bottom > innerHeight) $('viz').scrollIntoView({ block: 'start', behavior: 'smooth' });
}

function goNext() {
  playSound('playClick');
  if (stepIndex === lesson.steps.length - 1) showEnd(); else showStep(stepIndex + 1, true);
}

async function openLesson(id) {
  const summary = moduleOf(id);
  if (!summary) { closeLesson(); return; }
  const hash = location.hash;
  let mod;
  try {
    if (!$('course-modules').childElementCount) $('course-modules').innerHTML = '<p class="lesson-goal">Chargement de la leçon…</p>';
    mod = await loadModule(summary.id);
  } catch (e) {
    if (location.hash !== hash) return;
    closeLesson();
    $('course-modules').innerHTML = '<p class="lesson-goal">Impossible de charger cette leçon. Vérifie ta connexion.</p><button type="button" class="btn btn-secondary" id="lesson-retry">Réessayer</button>';
    $('lesson-retry').addEventListener('click', route);
    return;
  }
  if (location.hash !== hash) return; // l'apprenant est parti ailleurs pendant le chargement
  const found = mod.lessons.find(l => l.id === id);
  if (!found) { closeLesson(); return; }
  lesson = found;
  lessonModule = mod;
  stepRan = [];
  stopScene();
  scene = mod.scene === 'zones' ? createZonesScene($('viz'), mod.zones)
    : LIVE_SCENES[mod.scene]($('viz'), lesson, { term: $('viz-term'), onNext: () => { goNext(); $('view-lesson').scrollIntoView({ block: 'start' }); } });
  $('viz-legend').style.display = scene.live ? 'none' : '';
  $('lesson-steps-view').classList.toggle('has-live-scene', !!scene.live);
  $('view-list').style.display = 'none';
  $('view-lesson').style.display = '';
  $('lesson-title').textContent = lesson.title;
  $('lesson-goal').innerHTML = fmt(lesson.goal);
  $('lesson-steps-view').style.display = '';
  $('lesson-end').style.display = 'none';
  fitLesson();
  document.title = `DevArena | ${lesson.title}`;
  showStep(0, false);
  window.scrollTo(0, 0);
}

// Grand écran : la leçon tient dans la fenêtre, sans défiler. La sortie du terminal va sous la commande tapée,
// la scène garde toute la hauteur libre. Sur téléphone, la sortie reste sous la scène.
const WIDE = window.matchMedia('(min-width: 861px) and (min-height: 640px), (min-width: 1200px) and (min-height: 520px)');
function fitLesson() {
  const fit = !!(scene && scene.live) && $('lesson-steps-view').style.display !== 'none';
  document.body.classList.toggle('is-lesson-fit', fit);
  const term = $('viz-term'), left = fit && WIDE.matches;
  if (left) $('step-form').after(term); else $('viz').after(term);
}

// Une scène vivante a une boucle d'animation : on l'arrête en quittant la leçon
function stopScene() {
  if (scene && scene.stop) scene.stop();
  scene = null;
}

function closeLesson() {
  stopScene();
  lesson = null;
  lessonModule = null;
  fitLesson();
  $('view-lesson').style.display = 'none';
  $('view-list').style.display = '';
  renderList();
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function showEnd() {
  $('lesson-steps-view').style.display = 'none';
  fitLesson();
  $('lesson-end').style.display = '';
  $('recap-list').innerHTML = lesson.recap.map(r => `<li>${fmt(r)}</li>`).join('');
  quizOrder = lesson.quiz.map((_, i) => i);
  quizPos = 0;
  quizScore = 0;
  $('lesson-done').style.display = 'none';
  $('quiz-box').style.display = lesson.quiz.length ? '' : 'none';
  if (lesson.quiz.length) showQuestion(); else finishLesson();
  window.scrollTo(0, 0);
}

function showQuestion() {
  const q = lesson.quiz[quizOrder[quizPos]];
  $('quiz-counter').textContent = `question ${quizPos + 1} / ${lesson.quiz.length}`;
  $('quiz-q').innerHTML = fmt(q.q);
  $('quiz-why').style.display = 'none';
  $('quiz-next').style.display = 'none';
  const opts = shuffle(q.options.map((text, i) => ({ text, ok: i === q.answer })));
  const box = $('quiz-options');
  box.innerHTML = '';
  opts.forEach((o, k) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'quiz-option';
    b.dataset.ok = o.ok ? '1' : '';
    b.innerHTML = `<span class="quiz-letter">${'ABCD'[k]}</span><span>${fmt(o.text)}</span>`;
    b.addEventListener('click', () => answerQuestion(b, o.ok, q));
    box.appendChild(b);
  });
}

function answerQuestion(btn, ok, q) {
  const box = $('quiz-options');
  if (box.dataset.locked === '1') return;
  box.dataset.locked = '1';
  if (ok) quizScore++;
  const all = [...box.children];
  all.forEach(b => { b.disabled = true; });
  if (!ok) btn.classList.add('is-wrong');
  all.forEach(b => { if (b.dataset.ok === '1') b.classList.add('is-right'); });
  playSound(ok ? 'playCorrect' : 'playWrong');
  $('quiz-why').innerHTML = `${icon('lightbulb')} ${fmt(q.why)}`;
  $('quiz-why').style.display = '';
  $('quiz-next').style.display = '';
  $('quiz-next').innerHTML = (quizPos + 1 < lesson.quiz.length ? 'Suivant' : 'Terminer') + ' ' + icon('arrow-right');
  box.dataset.locked = '';
}

// Liste les labs de la leçon (état + mission) ; le bouton ouvre le premier lab à faire
async function showLessonLabs() {
  const labLink = $('lesson-lab-link');
  const box = $('lesson-labs');
  const ids = lesson.labs || [];
  if (!ids.length) { labLink.style.display = 'none'; box.style.display = 'none'; return; }
  const current = lesson.id;
  const catalog = await loadLabsCatalog();
  if (!lesson || lesson.id !== current) return; // l'apprenant a changé de leçon entre-temps
  const p = loadLabsProgress();
  const solved = id => !!(p[id] && p[id].solved);
  const todo = ids.find(id => !solved(id));
  const doneCount = ids.filter(solved).length;
  labLink.href = `labs.html?lab=${todo || ids[0]}`;
  labLink.innerHTML = `${icon('square-terminal')} ${doneCount === ids.length ? 'Refaire les labs' : 'Pratiquer dans les labs'} (${doneCount} / ${ids.length})`;
  labLink.style.display = '';
  box.innerHTML = ids.map(id => {
    const lab = catalog.get(id);
    return `<a class="lesson-lab-chip${solved(id) ? ' solved' : ''}" href="labs.html?lab=${id}">${solved(id) ? icon('check', 14) : icon('terminal', 14)}<span>${escapeHtmlCommon(lab ? lab.mission : 'Lab ' + id)}</span></a>`;
  }).join('');
  box.style.display = '';
}

function finishLesson() {
  const total = lesson.quiz.length;
  const best = progress[lesson.id];
  progress[lesson.id] = { done: true, score: best && best.score > quizScore ? best.score : quizScore, total };
  saveProgress();
  $('quiz-box').style.display = 'none';
  $('lesson-done').style.display = '';
  $('lesson-done-text').textContent = total
    ? (quizScore === total ? `Leçon terminée, ${quizScore} bonne${quizScore > 1 ? 's' : ''} réponse${quizScore > 1 ? 's' : ''} sur ${total}.` : `Leçon terminée : ${quizScore} / ${total}. Tu peux revoir les étapes pour fixer les idées.`)
    : 'Leçon terminée.';
  playSound('playCorrect');
  showLessonLabs();
  const list = lessonModule.lessons;
  const idx = list.findIndex(x => x.id === lesson.id);
  $('lesson-following').style.display = idx < list.length - 1 ? '' : 'none';
}

function route() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (id.startsWith('m/')) { currentModule = id.slice(2); closeLesson(); return; }
  currentModule = null;
  if (id) openLesson(id); else closeLesson();
}

async function init() {
  try {
    const res = await fetch('/api/courses');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    course = await res.json();
  } catch (err) {
    $('course-modules').innerHTML = '<p class="lesson-goal">Les cours sont indisponibles pour le moment.</p>';
    return;
  }
  $('lesson-back').addEventListener('click', () => { location.hash = 'm/' + (lessonModule ? lessonModule.id : ''); });
  const motionBtn = $('motion-toggle');
  const paintMotion = () => { const off = sceneMotionOff(); motionBtn.textContent = off ? 'Animations coupées' : 'Animations'; motionBtn.setAttribute('aria-pressed', String(!off)); };
  motionBtn.addEventListener('click', () => { sceneSetMotion(sceneMotionOff()); paintMotion(); });
  paintMotion();
  $('step-form').addEventListener('submit', submitCommand);
  $('step-reveal').addEventListener('click', () => { $('step-input').value = lesson.steps[stepIndex].cmd; $('step-input').focus(); setFeedback('Voici la commande : valide avec Entrée.', 'warn'); });
  $('step-prev').addEventListener('click', () => { playSound('playClick'); showStep(stepIndex - 1, false); });
  $('step-next').addEventListener('click', goNext);
  $('quiz-next').addEventListener('click', () => {
    playSound('playClick');
    if (quizPos + 1 < lesson.quiz.length) { quizPos++; showQuestion(); } else finishLesson();
  });
  WIDE.addEventListener('change', fitLesson);
  $('lesson-again').addEventListener('click', () => openLesson(lesson.id));
  $('lesson-following').addEventListener('click', () => {
    const list = lessonModule.lessons;
    const idx = list.findIndex(x => x.id === lesson.id);
    location.hash = list[idx + 1].id;
  });
  window.addEventListener('hashchange', route);
  onProgressChanged(null, () => { progress = loadProgress(); if (!lesson) renderList(); });
  route();
}

init();
