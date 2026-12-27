// ==========================================================================
// DEVARENA - SCÈNE DES COURS : DOCKER
// Même principe que scene.js (objets persistants, comparaison état précédent/nouvel état),
// pour les objets Docker : registre → images locales → conteneurs, avec ports, volumes, réseaux.
// État attendu (tout est facultatif) :
//   { registry: ['nginx:1.27'],            // images disponibles en ligne (zone masquée si absent)
//     images:   ['nginx:1.27'],            // images téléchargées / construites
//     containers: [{ name, image, status: 'running'|'exited', ports: ['8080:80'], env: ['K=V'], opts: ['lecture seule'],
//                    mounts: ['todo-data:/etc/todos'], nets: ['todo-net'], data: 'texte' }],
//     volumes:  ['todo-data'],             // zone masquée si absent
//     networks: ['todo-net'] }             // zone masquée si absent
// Dépend de icons.js (icon), de client.js (escapeHtmlCommon) et de scene.js (sceneMotionOff, SCENE_FLIGHT_MS).
// ==========================================================================

function createDockerScene(root) {
  const esc = escapeHtmlCommon;
  const reduceMotion = () => sceneMotionOff();

  root.innerHTML = `
    <div class="sc-caption" aria-live="polite"></div>
    <div class="sc-grid dk-grid">
      <div class="sc-zone dk-wide" data-zone="registry" hidden><div class="sc-head"><span>Registre</span><small>Docker Hub, en ligne</small></div><div class="sc-body" data-body="registry"></div></div>
      <div class="sc-zone dk-wide" data-zone="images"><div class="sc-head"><span>Images</span><small>sur ton ordinateur, en lecture seule</small></div><div class="sc-body" data-body="images"></div></div>
      <div class="sc-zone dk-wide" data-zone="containers"><div class="sc-head"><span>Conteneurs</span><small>des processus isolés lancés depuis une image</small></div><div class="sc-body dk-cards" data-body="containers"></div></div>
      <div class="sc-zone" data-zone="volumes" hidden><div class="sc-head"><span>Volumes</span><small>données conservées</small></div><div class="sc-body" data-body="volumes"></div></div>
      <div class="sc-zone" data-zone="networks" hidden><div class="sc-head"><span>Réseaux</span><small>qui voit qui</small></div><div class="sc-body" data-body="networks"></div></div>
    </div>
    <div class="sc-fly" aria-hidden="true"></div>`;

  const caption = root.querySelector('.sc-caption');
  const layer = root.querySelector('.sc-fly');
  const zone = n => root.querySelector(`[data-zone="${n}"]`);
  const body = n => root.querySelector(`[data-body="${n}"]`);
  const els = new Map();
  const timers = [];

  const rel = el => {
    const r = el.getBoundingClientRect(), b = root.getBoundingClientRect();
    return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height };
  };

  function dropEl(key, ghost) {
    const el = els.get(key);
    if (!el) return;
    els.delete(key);
    if (ghost) {
      el.classList.add('mark-removed');
      timers.push(setTimeout(() => el.remove(), 1300));
    } else el.remove();
  }

  function reveal(el) {
    el.classList.remove('sc-pending');
    el.classList.add('sc-arrive');
    timers.push(setTimeout(() => el.classList.remove('sc-arrive'), 900));
  }

  function fly(from, toEl, label, delay, done) {
    const to = rel(toEl);
    const f = document.createElement('div');
    f.className = 'sc-flyer';
    f.textContent = label;
    f.style.cssText = `left:${from.x}px;top:${from.y}px;width:${from.w}px;height:${from.h}px;`;
    layer.appendChild(f);
    const dx = to.x + to.w / 2 - (from.x + from.w / 2);
    const dy = to.y + to.h / 2 - (from.y + from.h / 2);
    const lift = Math.min(36, Math.abs(dy) * 0.25 + 14);
    const a = f.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx / 2}px,${dy / 2 - lift}px) scale(1.06)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px,${dy}px) scale(1)`, opacity: 0.95 }
    ], { duration: SCENE_FLIGHT_MS, delay, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' });
    a.onfinish = () => { f.remove(); done(); };
  }

  function chip(key, container, html, cls) {
    let el = els.get(key);
    const created = !el;
    if (!el) { el = document.createElement('span'); el.dataset.key = key; els.set(key, el); }
    el.innerHTML = html;
    el.className = cls;
    container.appendChild(el);
    return { el, created };
  }

  const portText = p => { const [h, c] = String(p).split(':'); return c ? `localhost:${h} → conteneur :${c}` : p; };

  function cardHtml(c) {
    const run = c.status === 'running';
    const lines = [];
    lines.push(`<div class="dk-line"><span class="dk-k">image</span><span>${esc(c.image)}</span></div>`);
    (c.ports || []).forEach(p => lines.push(`<div class="dk-line"><span class="dk-k">port</span><span>${esc(portText(p))}</span></div>`));
    (c.env || []).forEach(e => lines.push(`<div class="dk-line"><span class="dk-k">env</span><span>${esc(e)}</span></div>`));
    (c.opts || []).forEach(e => lines.push(`<div class="dk-line"><span class="dk-k">réglage</span><span>${esc(e)}</span></div>`));
    (c.mounts || []).forEach(m => lines.push(`<div class="dk-line"><span class="dk-k">monté</span><span>${esc(m)}</span></div>`));
    (c.nets || []).forEach(n => lines.push(`<div class="dk-line"><span class="dk-k">réseau</span><span>${esc(n)}</span></div>`));
    if (c.data) lines.push(`<div class="dk-line"><span class="dk-k">données</span><span>${esc(c.data)}</span></div>`);
    return `<div class="dk-card-head">${icon('box', 15)}<strong>${esc(c.name)}</strong><em class="dk-status ${run ? 'is-run' : 'is-stop'}">${run ? 'en cours' : 'arrêté'}</em></div>${lines.join('')}`;
  }

  function render(state, prev) {
    const animate = !!prev && !reduceMotion();
    const oldRects = new Map();
    if (animate) els.forEach((el, k) => oldRects.set(k, rel(el)));
    timers.splice(0).forEach(clearTimeout);
    layer.innerHTML = '';
    const events = [], touched = new Set(), flights = [];
    const P = prev || state;

    // Registre
    const hasReg = Array.isArray(state.registry);
    zone('registry').hidden = !hasReg;
    if (hasReg) {
      const want = new Set();
      state.registry.forEach(n => { want.add('r:' + n); chip('r:' + n, body('registry'), `${icon('cloud', 14)}${esc(n)}`, 'viz-file dk-chip'); });
      [...els.keys()].filter(k => k.startsWith('r:') && !want.has(k)).forEach(k => dropEl(k, false));
    }

    // Images
    const images = state.images || [], prevImages = P.images || [];
    const wantImg = new Set();
    images.forEach(n => {
      const key = 'i:' + n, isNew = prev && !prevImages.includes(n);
      wantImg.add(key);
      const { el } = chip(key, body('images'), `${icon('layers', 14)}${esc(n)}`, 'viz-file dk-chip' + (isNew ? ' mark-new' : ''));
      if (isNew) {
        touched.add('images');
        const src = oldRects.get('r:' + n);
        const reg = els.get('r:' + n);
        if (animate && (src || reg)) { el.classList.add('sc-pending'); flights.push({ from: src || rel(reg), el, label: n }); events.push(`L'image ${n} est téléchargée depuis le registre.`); }
        else events.push(`L'image ${n} est maintenant sur ton ordinateur.`);
      }
    });
    [...els.keys()].filter(k => k.startsWith('i:') && !wantImg.has(k)).forEach(k => { dropEl(k, animate); touched.add('images'); events.push(`L'image ${k.slice(2)} est supprimée.`); });
    body('images').querySelectorAll('.viz-empty').forEach(n => n.remove());
    if (!images.length) body('images').insertAdjacentHTML('beforeend', '<p class="viz-empty">Aucune image</p>');

    // Conteneurs
    const cs = state.containers || [], prevCs = P.containers || [];
    const wantC = new Set();
    cs.forEach(c => {
      const key = 'c:' + c.name, was = prevCs.find(x => x.name === c.name);
      wantC.add(key);
      const isNew = prev && !was;
      const changed = prev && was && JSON.stringify(was) !== JSON.stringify(c);
      let el = els.get(key);
      if (!el) { el = document.createElement('div'); el.dataset.key = key; els.set(key, el); }
      el.innerHTML = cardHtml(c);
      el.className = 'dk-card' + (c.status === 'running' ? ' is-run' : ' is-stop') + (isNew ? ' mark-new' : changed ? ' mark-changed' : '');
      body('containers').appendChild(el);
      if (isNew) {
        touched.add('containers');
        const src = oldRects.get('i:' + c.image) || (els.get('i:' + c.image) && rel(els.get('i:' + c.image)));
        if (animate && src) { el.classList.add('sc-pending'); flights.push({ from: src, el, label: c.image }); }
        events.push(`Un conteneur « ${c.name} » est créé à partir de l'image ${c.image}${c.status === 'running' ? ' et démarre' : ''}.`);
      } else if (changed) {
        touched.add('containers');
        if (was.status !== c.status) events.push(c.status === 'running' ? `${c.name} redémarre.` : `${c.name} s'arrête : le conteneur existe encore, avec ses données.`);
        else events.push(`${c.name} a changé.`);
      }
    });
    [...els.keys()].filter(k => k.startsWith('c:') && !wantC.has(k)).forEach(k => { dropEl(k, animate); touched.add('containers'); events.push(`${k.slice(2)} est supprimé : sa couche d'écriture, et ses données, disparaissent avec lui.`); });
    body('containers').querySelectorAll('.viz-empty').forEach(n => n.remove());
    if (!cs.length) body('containers').insertAdjacentHTML('beforeend', '<p class="viz-empty">Aucun conteneur</p>');

    // Volumes et réseaux
    [['volumes', 'v:', 'hard-drive'], ['networks', 'n:', 'network']].forEach(([zn, pre, ic]) => {
      const list = state[zn], prevList = P[zn] || [];
      zone(zn).hidden = !Array.isArray(list);
      if (!Array.isArray(list)) return;
      const want = new Set();
      list.forEach(n => {
        const key = pre + n, isNew = prev && !prevList.includes(n);
        want.add(key);
        chip(key, body(zn), `${icon(ic, 14)}${esc(n)}`, 'viz-file dk-chip' + (isNew ? ' mark-new' : ''));
        if (isNew) { touched.add(zn); events.push(zn === 'volumes' ? `Le volume ${n} est créé : il vit en dehors des conteneurs.` : `Le réseau ${n} est créé.`); }
      });
      [...els.keys()].filter(k => k.startsWith(pre) && !want.has(k)).forEach(k => { dropEl(k, animate); touched.add(zn); });
      body(zn).querySelectorAll('.viz-empty').forEach(n => n.remove());
      if (!list.length) body(zn).insertAdjacentHTML('beforeend', '<p class="viz-empty">Aucun</p>');
    });

    caption.textContent = prev ? [...new Set(events)].slice(0, 2).join(' ') : '';
    ['registry', 'images', 'containers', 'volumes', 'networks'].forEach(n => zone(n).classList.toggle('is-active', touched.has(n)));

    if (!animate) { flights.forEach(f => f.el.classList.remove('sc-pending')); return; }
    flights.forEach((f, i) => fly(f.from, f.el, f.label, i * 90, () => reveal(f.el)));
  }

  return { render };
}
