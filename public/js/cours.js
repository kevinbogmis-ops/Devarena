// ==========================================================================
// DEVARENA - COURS : leçons courtes avec visualisation pas à pas.
// Chaque étape décrit l'état complet de la scène (dossier de travail, index,
// dépôt, distant) : l'affichage se contente de le dessiner et de souligner
// ce qui vient de changer.
// ==========================================================================

const PROGRESS_KEY = 'devarena_courses_progress';
const $ = id => document.getElementById(id);

let course = null;      // { modules: [...] }
let lesson = null;      // leçon ouverte
let stepIndex = 0;
let stepRan = [];       // étapes dont la commande a été exécutée
let quizOrder = [];
let quizPos = 0;
let quizScore = 0;
let progress = loadProgress();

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
  return escapeHtmlCommon(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function allLessons() {
  return course.modules.flatMap(m => m.lessons.map(l => ({ module: m, lesson: l })));
}

// --- Vue 1 : liste des modules et leçons ---

function renderList() {
  const box = $('course-modules');
  box.innerHTML = '';
  course.modules.forEach(m => {
    const done = m.lessons.filter(l => progress[l.id] && progress[l.id].done).length;
    const card = document.createElement('section');
    card.className = 'terminal-window module-card';
    card.innerHTML = `
      <div class="terminal-header">
        <div class="terminal-dots"><span class="dot dot-red"></span><span class="dot dot-yellow"></span><span class="dot dot-green"></span></div>
        <span class="terminal-title">cours --module ${escapeHtmlCommon(m.id)}</span>
        <div class="terminal-status"><span>${done} / ${m.lessons.length} terminées</span></div>
      </div>
      <div class="lesson-body">
        <h2 class="module-title">${techLogoHtml(m.category)}${escapeHtmlCommon(m.title)}</h2>
        <p class="lesson-goal">${fmt(m.intro)}</p>
        <ol class="lesson-list"></ol>
        ${m.more ? `<p class="module-more"><a href="${escapeHtmlCommon(m.more.url)}" target="_blank" rel="noopener">${escapeHtmlCommon(m.more.label)}</a></p>` : ''}
      </div>`;
    const ol = card.querySelector('.lesson-list');
    m.lessons.forEach((l, i) => {
      const p = progress[l.id];
      const li = document.createElement('li');
      li.innerHTML = `
        <button type="button" class="lesson-row">
          <span class="lesson-num">${i + 1}</span>
          <span class="lesson-row-text"><strong>${escapeHtmlCommon(l.title)}</strong><small>${escapeHtmlCommon(l.goal)}</small></span>
          <span class="lesson-meta">${p && p.done ? `${icon('check', 14)} ${p.score}/${p.total}` : `${l.minutes} min`}</span>
        </button>`;
      li.firstElementChild.addEventListener('click', () => { playSound('playClick'); location.hash = l.id; });
      ol.appendChild(li);
    });
    box.appendChild(card);
  });
}

// --- Visualisation ---

function fileChip(f, staged, mark) {
  if (staged && f.s !== 'ok') f = { name: f.name, s: 'staged' };
  const tag = f.s === 'staged' ? 'préparé' : f.s === 'new' ? 'non suivi' : f.s === 'mod' ? 'modifié' : '';
  return `<span class="viz-file viz-file-${f.s}${mark ? ' mark-' + mark : ''}">${icon('square-terminal', 14)}${escapeHtmlCommon(f.name)}${tag ? `<em>${tag}</em>` : ''}</span>`;
}

function graphSvg(state, prev) {
  const commits = state.commits;
  if (!commits.length) return '<p class="viz-empty">Aucun commit pour l\'instant</p>';
  const prevIds = new Set(prev ? prev.commits.map(c => c.id) : commits.map(c => c.id));
  const prevRefs = prev ? prev.refs : state.refs;
  const GAP = 96, X0 = 48, Y0 = 52, LANE = 56;
  const pos = {};
  commits.forEach((c, i) => { pos[c.id] = { x: X0 + i * GAP, y: Y0 + c.lane * LANE }; });
  const lanes = Math.max(...commits.map(c => c.lane)) + 1;
  const width = X0 * 2 + (commits.length - 1) * GAP + 60;
  const height = Y0 + (lanes - 1) * LANE + 52 + (lanes > 1 ? 30 : 0);
  let lines = '', nodes = '', pills = '';
  commits.forEach(c => {
    (c.parents || []).forEach(pid => {
      const a = pos[pid], b = pos[c.id];
      if (!a) return;
      lines += `<path d="M${a.x} ${a.y} C ${(a.x + b.x) / 2} ${a.y}, ${(a.x + b.x) / 2} ${b.y}, ${b.x} ${b.y}" class="viz-edge${prevIds.has(c.id) ? '' : ' is-new'}"/>`;
    });
  });
  const refsByCommit = {};
  Object.entries(state.refs).forEach(([name, id]) => { (refsByCommit[id] = refsByCommit[id] || []).push(name); });
  commits.forEach(c => {
    const p = pos[c.id];
    const isNew = !prevIds.has(c.id);
    const msg = c.msg.length > 15 ? c.msg.slice(0, 14) + '…' : c.msg;
    nodes += `<g><title>${escapeHtmlCommon(c.msg)}</title><circle cx="${p.x}" cy="${p.y}" r="${isNew ? 11 : 9}" class="viz-node${isNew ? ' is-new' : ''}"/>
      <text x="${p.x}" y="${p.y + 26}" text-anchor="middle" class="viz-id${isNew ? ' is-new' : ''}">${escapeHtmlCommon(c.id)}</text>
      <text x="${p.x}" y="${p.y + 40}" text-anchor="middle" class="viz-msg${isNew ? ' is-new' : ''}">${escapeHtmlCommon(msg)}</text></g>`;
    (refsByCommit[c.id] || []).forEach((name, k) => {
      const isHead = name === state.head;
      const moved = prev && prevRefs[name] !== c.id;
      const headMoved = prev && isHead && prev.head !== state.head;
      const w = name.length * 7 + (isHead ? 58 : 18);
      const py = c.lane > 0 ? p.y + 50 + k * 24 : p.y - 40 - k * 24;
      pills += `<g transform="translate(${p.x - w / 2},${py})"><rect width="${w}" height="20" rx="6" class="viz-ref${isHead ? ' is-head' : ''}${moved || headMoved ? ' is-changed' : ''}"/>
        <text x="${w / 2}" y="14" text-anchor="middle" class="viz-ref-text${isHead ? ' is-head' : ''}">${isHead ? 'HEAD → ' : ''}${escapeHtmlCommon(name)}</text></g>`;
    });
  });
  return `<svg class="viz-graph" width="${width}" height="${height + 24}" viewBox="0 -24 ${width} ${height + 24}" role="img" aria-label="Historique des commits">${lines}${nodes}${pills}</svg>`;
}

function zoneHtml(key, title, sub, inner, flash) {
  return `<div class="viz-zone viz-${key}${flash ? ' flash' : ''}"><div class="viz-zone-head"><span>${title}</span><small>${sub}</small></div><div class="viz-zone-body">${inner}</div></div>`;
}

// Dessine la scène. Avec `prev`, ce qui vient d'apparaître (vert), de changer (orange)
// ou de disparaître (rouge, fantôme barré) est coloré jusqu'à l'étape suivante.
function renderViz(state, prev) {
  const sig = (s, k) => JSON.stringify(s ? s[k] : null);
  const changed = k => prev && sig(prev, k) !== sig(state, k);
  const find = (arr, name) => arr.find(f => f.name === name);

  let work = state.work.map(f => {
    const staged = state.index.includes(f.name);
    let mark = '';
    if (prev) {
      const was = find(prev.work, f.name);
      if (!was) mark = 'new';
      else if (was.s !== f.s || prev.index.includes(f.name) !== staged) mark = 'changed';
    }
    return fileChip(f, staged, mark);
  });
  if (prev) {
    prev.work.filter(f => !find(state.work, f.name)).forEach(f => {
      work.push(`<span class="viz-file mark-removed">${icon('square-terminal', 14)}${escapeHtmlCommon(f.name)}</span>`);
    });
  }
  const workInner = work.length ? work.join('') : '<p class="viz-empty">Vide</p>';

  let index = state.index.map(n => `<span class="viz-file viz-file-staged${prev && !prev.index.includes(n) ? ' mark-new' : ''}">${icon('square-terminal', 14)}${escapeHtmlCommon(n)}</span>`);
  if (prev) {
    prev.index.filter(n => !state.index.includes(n)).forEach(n => {
      index.push(`<span class="viz-file mark-removed">${icon('square-terminal', 14)}${escapeHtmlCommon(n)}</span>`);
    });
  }
  const indexInner = index.length ? index.join('') : '<p class="viz-empty">Rien de préparé</p>';

  const repoInner = state.repo ? graphSvg(state, prev) : '<p class="viz-empty">Pas encore de dépôt (.git)</p>';
  let html = zoneHtml('work', 'Dossier de travail', 'tes fichiers', workInner, changed('work') || (prev && changed('index')));
  html += zoneHtml('index', 'Index', 'zone de préparation', indexInner, changed('index'));
  html += zoneHtml('repo', 'Dépôt local', '.git', repoInner, changed('commits') || changed('refs') || changed('head') || changed('repo'));
  if (state.remote) {
    const prevRemote = prev && prev.remote ? prev.remote : [];
    const r = state.remote.length
      ? state.remote.map(id => `<span class="viz-remote-commit${prev && !prevRemote.includes(id) ? ' mark-new' : ''}">${escapeHtmlCommon(id)}</span>`).join('')
      : '<p class="viz-empty">Dépôt distant vide</p>';
    html += zoneHtml('remote', 'Dépôt distant', 'GitHub, GitLab…', r, changed('remote'));
  }
  $('viz').innerHTML = html;
}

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
  input.value = hasCmd && ran ? step.cmd : '';
  input.disabled = ran;
  $('step-run').disabled = ran;
  $('step-reveal').style.display = 'none';
  setFeedback(hasCmd && ran ? 'Commande exécutée.' : '', hasCmd && ran ? 'ok' : '');
  $('step-next').disabled = !ran;
  $('step-next').innerHTML = (i === n - 1 ? 'Terminer' : 'Suivant') + ' ' + icon('arrow-right');

  const before = i > 0 ? lesson.steps[i - 1].state : null;
  if (ran) {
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
  setFeedback(t[0] === want[0] && t[1] === want[1]
    ? 'Presque : la bonne commande, mais vérifie les options ou le nom.'
    : t[0] === want[0] ? 'Le bon outil, mais pas la bonne sous-commande.' : 'Ce n\'est pas la commande attendue. Relis l\'explication.', 'ko');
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
  const before = stepIndex > 0 ? lesson.steps[stepIndex - 1].state : null;
  renderViz(step.state, before);
  renderTerm(normalizeCmd(typed), step.out);
  $('step-next').focus({ preventScroll: true });
}

function openLesson(id) {
  const found = allLessons().find(x => x.lesson.id === id);
  if (!found) { closeLesson(); return; }
  lesson = found.lesson;
  stepRan = [];
  $('view-list').style.display = 'none';
  $('view-lesson').style.display = '';
  $('lesson-title').textContent = lesson.title;
  $('lesson-goal').innerHTML = fmt(lesson.goal);
  $('lesson-steps-view').style.display = '';
  $('lesson-end').style.display = 'none';
  document.title = `DevArena | ${lesson.title}`;
  showStep(0, false);
  window.scrollTo(0, 0);
}

function closeLesson() {
  lesson = null;
  document.title = 'DevArena | Cours';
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
  const labLink = $('lesson-lab-link');
  if (lesson.labs && lesson.labs.length) {
    labLink.href = `labs.html?lab=${lesson.labs[0]}`;
    labLink.style.display = '';
  } else {
    labLink.style.display = 'none';
  }
  const list = allLessons();
  const idx = list.findIndex(x => x.lesson.id === lesson.id);
  $('lesson-following').style.display = idx < list.length - 1 ? '' : 'none';
}

function route() {
  const id = decodeURIComponent(location.hash.slice(1));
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
  $('lesson-back').addEventListener('click', () => { history.pushState('', '', location.pathname); route(); });
  $('step-form').addEventListener('submit', submitCommand);
  $('step-reveal').addEventListener('click', () => { $('step-input').value = lesson.steps[stepIndex].cmd; $('step-input').focus(); setFeedback('Voici la commande : valide avec Entrée.', 'warn'); });
  $('step-prev').addEventListener('click', () => { playSound('playClick'); showStep(stepIndex - 1, false); });
  $('step-next').addEventListener('click', () => {
    playSound('playClick');
    if (stepIndex === lesson.steps.length - 1) showEnd(); else showStep(stepIndex + 1, true);
  });
  $('quiz-next').addEventListener('click', () => {
    playSound('playClick');
    if (quizPos + 1 < lesson.quiz.length) { quizPos++; showQuestion(); } else finishLesson();
  });
  $('lesson-again').addEventListener('click', () => openLesson(lesson.id));
  $('lesson-following').addEventListener('click', () => {
    const list = allLessons();
    const idx = list.findIndex(x => x.lesson.id === lesson.id);
    location.hash = list[idx + 1].lesson.id;
  });
  window.addEventListener('hashchange', route);
  route();
}

init();
