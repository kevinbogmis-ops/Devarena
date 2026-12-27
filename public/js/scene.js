// ==========================================================================
// DEVARENA - SCÈNE DES COURS
// Une seule fenêtre, des objets persistants : à chaque étape on compare le nouvel
// état à l'ancien, puis les objets voyagent (fichier → index → commit → distant)
// au lieu d'être redessinés. Sobre : un déplacement court, un halo à l'arrivée.
// Dépend de icons.js (icon) et de client.js (escapeHtmlCommon).
// ==========================================================================

const SCENE_MOTION_KEY = 'devarena_courses_motion';
function sceneMotionOff() {
  try { return localStorage.getItem(SCENE_MOTION_KEY) === 'off'; } catch (e) { return false; }
}
function sceneSetMotion(on) {
  try { localStorage.setItem(SCENE_MOTION_KEY, on ? 'on' : 'off'); } catch (e) { /* stockage refusé */ }
}
const SCENE_FLIGHT_MS = 650;
const SCENE_GAP = 84, SCENE_X0 = 44, SCENE_Y0 = 62, SCENE_LANE = 64;

function createScene(root) {
  // Actives par défaut (déplacements courts) ; l'apprenant peut les couper avec le bouton de la leçon
  const reduceMotion = () => sceneMotionOff();
  const esc = escapeHtmlCommon;

  root.innerHTML = `
    <div class="sc-caption" aria-live="polite"></div>
    <div class="sc-grid">
      <div class="sc-zone" data-zone="work"><div class="sc-head"><span>Dossier de travail</span><small>tes fichiers</small></div><div class="sc-body" data-body="work"></div></div>
      <div class="sc-zone" data-zone="index"><div class="sc-head"><span>Index</span><small>zone de préparation</small></div><div class="sc-body" data-body="index"></div></div>
      <div class="sc-zone sc-repo is-empty" data-zone="repo"><div class="sc-head"><span>Dépôt local</span><small>.git</small></div>
        <div class="sc-body sc-repo-body" data-body="repo"><p class="viz-empty sc-placeholder">Pas encore de dépôt (.git)</p><div class="sc-graph" hidden><svg class="sc-edges" aria-hidden="true"></svg></div></div></div>
      <div class="sc-zone sc-remote" data-zone="remote" hidden><div class="sc-head"><span>Dépôt distant</span><small>GitHub, GitLab…</small></div><div class="sc-body" data-body="remote"></div></div>
    </div>
    <div class="sc-fly" aria-hidden="true"></div>`;

  const caption = root.querySelector('.sc-caption');
  const layer = root.querySelector('.sc-fly');
  const zone = n => root.querySelector(`[data-zone="${n}"]`);
  const body = n => root.querySelector(`[data-body="${n}"]`);
  const graph = root.querySelector('.sc-graph');
  const edgesSvg = root.querySelector('.sc-edges');
  const els = new Map();     // clé → élément (puces, nœuds, étiquettes)
  const edges = new Map();   // "parent>enfant" → <path>
  const timers = [];

  function rel(el) {
    const r = el.getBoundingClientRect(), b = root.getBoundingClientRect();
    return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height };
  }

  function dropEl(key, ghost) {
    const el = els.get(key);
    if (!el) return;
    els.delete(key);
    if (ghost) {
      el.className = 'viz-file mark-removed';
      timers.push(setTimeout(() => el.remove(), 1300));
    } else {
      el.remove();
    }
  }

  function reveal(el) {
    if (!el) return;
    el.classList.remove('sc-pending');
    el.classList.add('sc-arrive');
    timers.push(setTimeout(() => el.classList.remove('sc-arrive'), 900));
  }

  function fly(from, toEl, label, delay, done, shrink) {
    const to = rel(toEl);
    const f = document.createElement('div');
    f.className = 'sc-flyer';
    f.textContent = label;
    f.style.cssText = `left:${from.x}px;top:${from.y}px;width:${from.w}px;height:${from.h}px;`;
    layer.appendChild(f);
    const dx = to.x + to.w / 2 - (from.x + from.w / 2);
    const dy = to.y + to.h / 2 - (from.y + from.h / 2);
    const lift = Math.min(36, Math.abs(dy) * 0.25 + 14);
    const endScale = shrink ? 0.25 : 1;
    const a = f.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx / 2}px,${dy / 2 - lift}px) scale(1.06)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px,${dy}px) scale(${endScale})`, opacity: shrink ? 0.5 : 0.95 }
    ], { duration: SCENE_FLIGHT_MS, delay, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });
    a.onfinish = () => { f.remove(); done(); };
  }

  function chipEl(key, cls, name, tag, container) {
    let el = els.get(key);
    if (!el) {
      el = document.createElement('span');
      el.dataset.key = key;
      els.set(key, el);
    }
    el.innerHTML = `${icon('square-terminal', 14)}${esc(name)}${tag ? `<em>${tag}</em>` : ''}`;
    el.dataset.cls = cls;
    container.appendChild(el);
    return el;
  }

  // `a` est-il un ancêtre de `b` ? (git reset fait reculer une branche)
  function isEarlier(commits, a, b) {
    const parents = {};
    commits.forEach(c => { parents[c.id] = c.parents || []; });
    const todo = [...(parents[b] || [])], seen = new Set();
    while (todo.length) {
      const id = todo.pop();
      if (id === a) return true;
      if (!seen.has(id)) { seen.add(id); todo.push(...(parents[id] || [])); }
    }
    return false;
  }

  function setMark(el, base, mark) {
    el.className = base + (mark ? ' mark-' + mark : '');
  }

  function render(state, prev) {
    const animate = !!prev && !reduceMotion();
    const oldRects = new Map();
    if (animate) els.forEach((el, k) => oldRects.set(k, rel(el)));
    timers.splice(0).forEach(clearTimeout);
    layer.innerHTML = '';

    const prevWork = prev ? prev.work : state.work;
    const prevIndex = prev ? prev.index : state.index;
    const prevCommits = prev ? prev.commits : state.commits;
    const prevIds = new Set(prevCommits.map(c => c.id));
    const prevRefs = prev ? prev.refs : state.refs;
    const prevRemote = prev && prev.remote ? prev.remote : [];
    const flights = [];            // { from, el, label, shrink }
    const events = [];             // phrases du bandeau
    const touched = new Set();     // zones concernées

    // --- Dépôt local : création / placeholder ---
    const repoZone = zone('repo');
    const repoCreated = state.repo && prev && !prev.repo;
    repoZone.classList.toggle('is-empty', !state.repo);
    root.querySelector('.sc-placeholder').hidden = state.repo;
    graph.hidden = !state.repo;
    if (repoCreated) { events.unshift('Le dépôt .git est créé dans ton dossier.'); touched.add('repo'); }

    // --- Dossier de travail ---
    const wantWork = new Set();
    state.work.forEach(f => {
      const key = 'w:' + f.name;
      wantWork.add(key);
      const staged = state.index.includes(f.name);
      const shown = staged && f.s !== 'ok' ? 'staged' : f.s;
      const tag = shown === 'staged' ? 'préparé' : shown === 'new' ? 'non suivi' : shown === 'mod' ? 'modifié' : shown === 'conflict' ? 'en conflit' : shown === 'ignored' ? 'ignoré' : '';
      const was = prevWork.find(x => x.name === f.name);
      const wasStaged = prevIndex.includes(f.name);
      const isNew = prev && !was;
      const changed = prev && was && (was.s !== f.s || wasStaged !== staged);
      const el = chipEl(key, shown, f.name, tag, body('work'));
      setMark(el, `viz-file viz-file-${shown}`, isNew ? 'new' : changed ? 'changed' : '');
      if (isNew || changed) touched.add('work');
      if (changed && shown === 'mod') events.push(`${f.name} est maintenant modifié.`);
      if (changed && shown === 'conflict') events.push(`${f.name} est en conflit : Git attend ta décision.`);
    });
    [...els.keys()].filter(k => k.startsWith('w:') && !wantWork.has(k)).forEach(k => { dropEl(k, animate); touched.add('work'); });

    // --- Index ---
    const wantIdx = new Set();
    state.index.forEach(name => {
      const key = 'i:' + name;
      wantIdx.add(key);
      const isNew = prev && !prevIndex.includes(name);
      const el = chipEl(key, 'staged', name, '', body('index'));
      setMark(el, 'viz-file viz-file-staged', isNew ? 'new' : '');
      if (isNew) {
        touched.add('index');
        const src = oldRects.get('w:' + name);
        if (animate && src) {
          el.classList.add('sc-pending');
          flights.push({ from: src, el, label: name });
          // Un commit défait (git reset --soft) rend ses changements à l'index ; sinon c'est un git add
          const undone = prevCommits.find(c => !state.commits.some(x => x.id === c.id));
          events.push(undone && state.commits.length < prevCommits.length
            ? `Les changements du commit ${undone.id} restent dans l'index.`
            : `${name} part du dossier de travail vers l'index.`);
        }
      }
    });
    const removedIdx = [...els.keys()].filter(k => k.startsWith('i:') && !wantIdx.has(k));
    const removedIdxRects = removedIdx.map(k => oldRects.get(k)).filter(Boolean);
    removedIdx.forEach(k => { dropEl(k, animate); touched.add('index'); });

    // --- Dépôt distant ---
    const hasRemote = Array.isArray(state.remote);
    zone('remote').hidden = !hasRemote;
    if (hasRemote) {
      const wantRem = new Set();
      const bodyR = body('remote');
      bodyR.querySelectorAll('.sc-remote-empty').forEach(n => n.remove());
      state.remote.forEach(id => {
        const key = 'm:' + id;
        wantRem.add(key);
        let el = els.get(key);
        const isNew = !el;
        if (!el) { el = document.createElement('span'); el.dataset.key = key; el.textContent = id; els.set(key, el); bodyR.appendChild(el); }
        el.className = 'viz-remote-commit' + (prev && !prevRemote.includes(id) ? ' mark-new' : '');
        if (prev && !prevRemote.includes(id)) {
          touched.add('remote');
          const local = prevIds.has(id) ? els.get('n:' + id) : null;     // push : un commit local part
          if (animate && local && isNew) {
            el.classList.add('sc-pending');
            flights.push({ from: rel(local), el, label: id, shrink: false });
          }
        }
      });
      [...els.keys()].filter(k => k.startsWith('m:') && !wantRem.has(k)).forEach(k => dropEl(k, false));
      if (!state.remote.length) bodyR.insertAdjacentHTML('beforeend', '<p class="viz-empty sc-remote-empty">Dépôt distant vide</p>');
      const pushed = state.remote.filter(id => prev && !prevRemote.includes(id) && prevIds.has(id));
      if (pushed.length) events.push('Les commits partent vers le dépôt distant.');
    }

    // --- Graphe des commits ---
    if (state.repo) {
      const commits = state.commits;
      const lanes = commits.length ? Math.max(...commits.map(c => c.lane)) + 1 : 1;
      const width = SCENE_X0 * 2 + Math.max(0, commits.length - 1) * SCENE_GAP + 70;
      // Étiquettes empilées sur un même commit : elles montent (voie 0) ou descendent (autres voies), le graphe s'agrandit pour les contenir.
      const refCount = {}, laneOf = {};
      Object.values(state.refs).forEach(id => { refCount[id] = (refCount[id] || 0) + 1; });
      commits.forEach(c => { laneOf[c.id] = c.lane; });
      let stackUp = 1, stackDown = 1;
      Object.entries(refCount).forEach(([id, n]) => { if (laneOf[id] === undefined) return; if (laneOf[id] > 0) stackDown = Math.max(stackDown, n); else stackUp = Math.max(stackUp, n); });
      const y0 = SCENE_Y0 + (stackUp - 1) * 26;
      const height = y0 + (lanes - 1) * SCENE_LANE + (lanes > 1 ? 96 + (stackDown - 1) * 26 : 66);
      graph.style.width = width + 'px';
      graph.style.height = height + 'px';
      body('repo').scrollLeft = width; // montre les commits les plus récents
      edgesSvg.setAttribute('width', width);
      edgesSvg.setAttribute('height', height);
      const pos = {};
      commits.forEach((c, i) => { pos[c.id] = { x: SCENE_X0 + i * SCENE_GAP, y: y0 + c.lane * SCENE_LANE }; });

      const wantNodes = new Set();
      const newCommits = [];
      commits.forEach(c => {
        const key = 'n:' + c.id;
        wantNodes.add(key);
        let el = els.get(key);
        const isNew = prev && !prevIds.has(c.id);
        if (!el) {
          el = document.createElement('div');
          el.dataset.key = key;
          el.innerHTML = `<span class="sc-dot"></span><span class="sc-nid">${esc(c.id)}</span><span class="sc-nmsg">${esc(c.msg)}</span>`;
          el.title = c.msg;
          els.set(key, el);
          graph.appendChild(el);
        }
        el.style.left = pos[c.id].x + 'px';
        el.style.top = pos[c.id].y + 'px';
        el.className = 'sc-node' + (isNew ? ' mark-new' : '');
        if (isNew) newCommits.push({ c, el });
      });
      [...els.keys()].filter(k => k.startsWith('n:') && !wantNodes.has(k)).forEach(k => dropEl(k, false));

      // Source du vol d'un nouveau commit : l'index qui se vide, ou le distant (pull)
      newCommits.forEach(({ c, el }, i) => {
        touched.add('repo');
        let from = null, label = c.id;
        const remoteChip = els.get('m:' + c.id);
        if (removedIdxRects.length && state.index.length < prevIndex.length) {
          from = removedIdxRects[Math.min(i, removedIdxRects.length - 1)];
          label = removedIdx[Math.min(i, removedIdx.length - 1)].slice(2);
        } else if (remoteChip) {
          from = rel(remoteChip);
        }
        el.classList.add('sc-pending');
        if (animate && from) {
          flights.push({ from, el, label, shrink: true });
        } else {
          flights.push({ from: null, el, label: '' });
        }
        events.push(from && removedIdxRects.length ? `Le commit ${c.id} est enregistré dans le dépôt.` : from ? `Le commit ${c.id} arrive depuis le dépôt distant.` : `Le commit ${c.id} est ajouté au dépôt.`);
      });

      // Lignes entre commits : les nouvelles se dessinent après l'arrivée
      const delay = flights.some(f => f.from) ? SCENE_FLIGHT_MS : 0;
      const wantEdges = new Set();
      commits.forEach(c => (c.parents || []).forEach(pid => {
        const a = pos[pid], b = pos[c.id];
        if (!a) return;
        const key = `${pid}>${c.id}`;
        wantEdges.add(key);
        let path = edges.get(key);
        const d = `M${a.x} ${a.y} C ${(a.x + b.x) / 2} ${a.y}, ${(a.x + b.x) / 2} ${b.y}, ${b.x} ${b.y}`;
        const isNew = !path;
        if (!path) {
          path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          edges.set(key, path);
          edgesSvg.appendChild(path);
        }
        path.setAttribute('d', d);
        path.setAttribute('class', 'sc-edge' + (prev && !prevIds.has(c.id) ? ' is-new' : ''));
        if (isNew && animate) {
          path.style.opacity = '0';
          timers.push(setTimeout(() => {
            const len = path.getTotalLength();
            path.style.opacity = '';
            path.animate([{ strokeDasharray: len, strokeDashoffset: len }, { strokeDasharray: len, strokeDashoffset: 0 }], { duration: 450, easing: 'ease-out' });
          }, delay));
        }
      }));
      [...edges.keys()].filter(k => !wantEdges.has(k)).forEach(k => { edges.get(k).remove(); edges.delete(k); });

      // Étiquettes de branches et HEAD : elles glissent vers leur nouveau commit
      const byCommit = {};
      Object.entries(state.refs).forEach(([name, id]) => { (byCommit[id] = byCommit[id] || []).push(name); });
      const wantRefs = new Set();
      Object.entries(byCommit).forEach(([id, names]) => {
        names.sort().forEach((name, k) => {
          const key = 'r:' + name;
          wantRefs.add(key);
          const c = commits.find(x => x.id === id);
          if (!c || !pos[id]) return;
          const isHead = name === state.head;
          let el = els.get(key);
          const created = !el;
          if (!el) { el = document.createElement('div'); el.dataset.key = key; els.set(key, el); graph.appendChild(el); }
          const moved = prev && (prevRefs[name] !== id || (isHead && prev.head !== state.head));
          el.textContent = (isHead ? 'HEAD → ' : '') + name;
          el.className = 'sc-ref' + (isHead ? ' is-head' : '') + (moved || (prev && created) ? ' is-changed' : '');
          el.style.transitionDelay = (moved && animate ? delay : 0) + 'ms';
          el.style.left = pos[id].x + 'px';
          el.style.top = (c.lane > 0 ? pos[id].y + 60 + k * 26 : pos[id].y - 46 - k * 26) + 'px';
          if (moved) {
            touched.add('repo');
            if (!newCommits.length) events.push(isHead && prev.head !== state.head ? `HEAD pointe maintenant sur ${name}.` : `${name} ${isEarlier(prevCommits, id, prevRefs[name]) ? 'recule' : 'avance'} sur ${id}.`);
          }
        });
      });
      [...els.keys()].filter(k => k.startsWith('r:') && !wantRefs.has(k)).forEach(k => dropEl(k, false));
    }

    // --- Index vidé sans commit (restore --staged) ---
    if (prev && removedIdx.length && !flights.some(f => f.shrink)) {
      removedIdx.forEach(k => events.push(`${k.slice(2)} est retiré de l'index.`));
    }

    // --- Bandeau et zones actives ---
    caption.textContent = prev ? [...new Set(events)].slice(0, 2).join(' ') : '';
    ['work', 'index', 'repo', 'remote'].forEach(n => zone(n).classList.toggle('is-active', touched.has(n)));

    // --- Lancer les vols ---
    if (!animate) {
      flights.forEach(f => f.el.classList.remove('sc-pending'));
      return;
    }
    flights.forEach((f, i) => {
      if (!f.from) { reveal(f.el); return; }
      fly(f.from, f.el, f.label, i * 90, () => reveal(f.el), f.shrink);
    });
  }

  return { render };
}
