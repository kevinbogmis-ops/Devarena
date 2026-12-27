// ==========================================================================
// DEVARENA - ÉDITEUR DE COURS : modifier une leçon existante (textes, commandes, quiz).
// S'appuie sur admin.js (connexion, appels API, onglets) via window.devarenaAdmin.
// La scène d'une étape est un état JSON : repliée, pour les corrections ponctuelles.
// ==========================================================================
(function () {
  'use strict';
  const admin = window.devarenaAdmin;
  const { $, api, state, showView, logout, escapeHtml } = admin;
  let editing = null; // leçon ouverte (copie de travail)
  let feedbackTimer;

  const lines = text => text.split('\n').map(s => s.trim()).filter(Boolean);
  const field = (label, key, value, { rows = 0, code = false, help = '' } = {}, id) => `
    <div class="input-group">
      <label class="input-label" for="${id}">${label}${help ? ` <span class="admin-lesson-help">${help}</span>` : ''}</label>
      ${rows
        ? `<textarea id="${id}" data-key="${key}" rows="${rows}" class="input-field admin-textarea${code ? ' admin-code' : ''}">\n${escapeHtml(value)}</textarea>` // le premier saut de ligne est avalé par HTML
        : `<input type="text" id="${id}" data-key="${key}" class="input-field${code ? ' admin-code' : ''}">`}
    </div>`;

  // --- Liste des leçons ---
  admin.openCourses = function () {
    const select = $('admin-lesson-module');
    if (!select.options.length) {
      select.innerHTML = state.modules.map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.category || m.title)}</option>`).join('');
    }
    renderLessons();
  };

  function renderLessons() {
    const mod = state.modules.find(m => m.id === $('admin-lesson-module').value);
    const search = $('admin-lesson-search').value.trim().toLowerCase();
    // Une recherche porte sur tous les modules
    const all = search ? state.modules.flatMap(m => m.lessons) : mod.lessons;
    const visible = all.filter(l => !search || `${l.id} ${l.title} ${l.goal}`.toLowerCase().includes(search));
    $('admin-lesson-count').textContent = `${visible.length} leçon${visible.length > 1 ? 's' : ''}`;
    $('admin-lesson-list').innerHTML = visible.map(l => `
      <div class="admin-row">
        <span class="admin-row-id admin-row-lesson">${escapeHtml(l.id)}</span>
        <span class="admin-row-question" title="${escapeHtml(l.goal)}">${escapeHtml(l.title)}</span>
        <span class="admin-row-actions">
          <a class="btn-admin-action" href="cours.html#${encodeURIComponent(l.id)}" target="_blank" rel="noopener" title="Voir la leçon" aria-label="Voir la leçon ${escapeHtml(l.title)}">${icon('eye')}</a>
          <button type="button" class="btn-admin-action" data-lesson="${escapeHtml(l.id)}" title="Modifier" aria-label="Modifier la leçon ${escapeHtml(l.title)}">${icon('pencil')}</button>
        </span>
      </div>`).join('') || '<div class="admin-empty">Aucune leçon ne correspond.</div>';
  }

  function showFeedback(message, isError = false) {
    const box = $('admin-lesson-feedback');
    box.textContent = message;
    box.classList.toggle('is-error', isError);
    box.style.display = 'block';
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { box.style.display = 'none'; }, 5000);
  }

  // --- Formulaire ---
  async function openLesson(id) {
    const mod = state.modules.find(m => m.lessons.some(l => l.id === id));
    try {
      const full = await api('/api/courses/' + encodeURIComponent(mod.id));
      editing = full.lessons.find(l => l.id === id);
    } catch (err) {
      return showFeedback(err.message, true);
    }
    $('admin-lesson-form-title').textContent = `devarena-admin --edit-lesson ${id}`;
    $('admin-lesson-title').value = editing.title;
    $('admin-lesson-minutes').value = editing.minutes;
    $('admin-lesson-goal').value = editing.goal;
    $('admin-lesson-recap').value = editing.recap.join('\n');
    $('admin-lesson-labs').value = (editing.labs || []).join(', ');
    $('admin-lesson-error').style.display = 'none';
    renderSteps();
    renderQuiz();
    showView('lessonForm');
    window.scrollTo(0, 0);
  }

  function renderSteps(open = -1) {
    $('admin-lesson-steps').innerHTML = editing.steps.map((s, i) => `
      <details class="admin-step" data-step="${i}"${i === open ? ' open' : ''}>
        <summary><span class="admin-row-id">${i + 1}</span> <span>${escapeHtml(s.title || s.say.replace(/[*`]/g, '').slice(0, 70))}</span></summary>
        <div class="admin-step-body">
          ${field('Titre', 'title', '', {}, `st-title-${i}`)}
          ${field('Explication', 'say', s.say, { rows: 4 }, `st-say-${i}`)}
          ${field('Commande à taper', 'cmd', s.cmd || '', { rows: (s.cmd || '').split('\n').length, code: true, help: '(vide : étape de lecture)' }, `st-cmd-${i}`)}
          ${field('Autres écritures acceptées', 'alt', (s.alt || []).join('\n'), { rows: 2, code: true, help: '(une par ligne)' }, `st-alt-${i}`)}
          ${field('Motif accepté', 'match', '', { code: true, help: '(regex ancrée ^…$)' }, `st-match-${i}`)}
          ${field('Sortie affichée', 'out', (s.out || []).join('\n'), { rows: Math.min(10, Math.max(3, (s.out || []).length)), code: true }, `st-out-${i}`)}
          <details><summary>Scène (JSON)</summary>${field('État affiché à droite', 'state', JSON.stringify(s.state, null, 2), { rows: 10, code: true }, `st-state-${i}`)}</details>
          <div class="admin-step-actions">
            <button type="button" class="btn btn-secondary" data-do="copy">Dupliquer l'étape</button>
            <button type="button" class="btn btn-secondary" data-do="remove"${editing.steps.length === 1 ? ' disabled' : ''}>Retirer l'étape</button>
          </div>
        </div>
      </details>`).join('');
    // Les valeurs d'une ligne passent par .value : aucun guillemet à échapper
    editing.steps.forEach((s, i) => ['title', 'match'].forEach(k => { $(`st-${k}-${i}`).value = s[k] || ''; }));
  }

  function renderQuiz() {
    $('admin-lesson-quiz').innerHTML = editing.quiz.map((q, i) => `
      <fieldset class="admin-quiz" data-quiz="${i}">
        <legend>Question ${i + 1}</legend>
        ${field('Énoncé', 'q', '', {}, `qz-q-${i}`)}
        <div class="admin-options-grid">${q.options.map((o, k) => `
          <div class="admin-option-row">
            <input type="radio" name="qz-answer-${i}" value="${k}" id="qz-r-${i}-${k}" aria-label="Bonne réponse : ${'ABCD'[k]}"${k === q.answer ? ' checked' : ''}>
            <label for="qz-r-${i}-${k}" class="admin-option-label">${'ABCD'[k]}</label>
            <input type="text" class="input-field admin-option-input" id="qz-o-${i}-${k}" aria-label="Réponse ${'ABCD'[k]}">
          </div>`).join('')}</div>
        ${field('Explication', 'why', q.why, { rows: 2 }, `qz-why-${i}`)}
      </fieldset>`).join('');
    editing.quiz.forEach((q, i) => {
      $(`qz-q-${i}`).value = q.q;
      q.options.forEach((o, k) => { $(`qz-o-${i}-${k}`).value = o; });
    });
  }

  // Lit le formulaire dans `editing`. Lève une erreur lisible si une scène n'est pas du JSON.
  function readLesson() {
    editing.title = $('admin-lesson-title').value.trim();
    editing.minutes = parseInt($('admin-lesson-minutes').value, 10);
    editing.goal = $('admin-lesson-goal').value.trim();
    editing.recap = lines($('admin-lesson-recap').value);
    editing.labs = $('admin-lesson-labs').value.split(/[,\s]+/).filter(Boolean).map(Number);
    editing.steps = editing.steps.map((_, i) => {
      const v = k => $(`st-${k}-${i}`).value;
      let scene;
      try { scene = JSON.parse(v('state')); } catch (cause) { throw new Error(`Étape ${i + 1} : la scène n'est pas un JSON valide.`, { cause }); }
      const out = v('out').replace(/\s+$/, '');
      return {
        say: v('say').trim(), state: scene, title: v('title').trim(), cmd: v('cmd').trim(), match: v('match').trim(),
        ...(lines(v('alt')).length && { alt: lines(v('alt')) }), ...(out && { out: out.split('\n') })
      };
    });
    editing.quiz = editing.quiz.map((q, i) => ({
      q: $(`qz-q-${i}`).value.trim(),
      options: q.options.map((_, k) => $(`qz-o-${i}-${k}`).value.trim()),
      answer: Number(document.querySelector(`input[name="qz-answer-${i}"]:checked`).value),
      why: $(`qz-why-${i}`).value.trim()
    }));
  }

  function showError(message) {
    const box = $('admin-lesson-error');
    box.textContent = message;
    box.style.display = 'block';
  }

  async function saveLesson(e) {
    e.preventDefault();
    $('admin-lesson-error').style.display = 'none';
    try {
      readLesson();
      const { lesson } = await api('/api/admin/lessons/' + encodeURIComponent(editing.id), { method: 'PUT', body: JSON.stringify(editing) });
      const entry = state.modules.flatMap(m => m.lessons).find(l => l.id === lesson.id);
      Object.assign(entry, { title: lesson.title, goal: lesson.goal, minutes: lesson.minutes, labs: lesson.labs });
      renderLessons();
      showView('courses');
      showFeedback(`Leçon « ${lesson.title} » enregistrée.`);
    } catch (err) {
      if (err.status === 401) return logout();
      showError(err.message);
    }
  }

  $('admin-lesson-module').addEventListener('change', renderLessons);
  $('admin-lesson-search').addEventListener('input', renderLessons);
  $('admin-lesson-list').addEventListener('click', e => {
    const btn = e.target.closest('[data-lesson]');
    if (btn) openLesson(btn.dataset.lesson);
  });
  $('admin-lesson-steps').addEventListener('click', e => {
    const btn = e.target.closest('[data-do]');
    if (!btn) return;
    const i = Number(btn.closest('[data-step]').dataset.step);
    try { readLesson(); } catch (err) { return showError(err.message); }
    if (btn.dataset.do === 'copy') editing.steps.splice(i + 1, 0, structuredClone(editing.steps[i]));
    else editing.steps.splice(i, 1);
    renderSteps(btn.dataset.do === 'copy' ? i + 1 : -1);
  });
  $('admin-lesson-form').addEventListener('submit', saveLesson);
  $('admin-lesson-cancel').addEventListener('click', () => showView('courses'));
})();
