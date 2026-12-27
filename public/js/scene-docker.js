// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LE DÉCOR DOCKER
// Une machine en relief : ton terminal, le moteur, les images en couches, les
// conteneurs (couche d'écriture + cloisons + programme), volumes, réseaux, ports.
// État d'une étape (dans courses.json, tout est facultatif) :
//   { registry: ['nginx:1.27'], images: ['nginx:1.27'],
//     containers: [{ name, image, status: 'running'|'exited', ports: ['8080:80'], env: ['K=V'], opts: ['lecture seule'],
//                    mounts: ['todo-data:/etc/todos'], nets: ['todo-net'], data: 'texte' }],
//     volumes: ['todo-data'], networks: ['todo-net'] }
// Les films sont dans scene-docker-films.js. Dépend de scene3d.js.
// ==========================================================================

const DockerWorld = (() => {
  const { iso, clamp, mix } = Scene3d;
  const W = 2.4, CY = 5.4, H = 2.3, B = 0.28;            // conteneur : côté, position, hauteur des cloisons, plancher
  const VY = 3.1, IY = 0.5;                              // volumes, images
  const NET_COLORS = ['#5ad1c0', '#9d8df1', '#e3b765', '#5b9cf5', '#e08a6d', '#76d275'];
  const BASE_COLORS = { nginx: '#4a90da', alpine: '#6d9bc3', redis: '#c26a63', postgres: '#5784b8', registry: '#7f8ca8', 'hello-world': '#4a90da' };
  const OWN = '#9d8df1';                                 // couches ajoutées par un build
  // Nombre de couches vérifié avec « docker image inspect » (les autres images : 4, sans l'affirmer)
  const LAYERS = { nginx: 7, alpine: 1, postgres: 10 };
  // Images construites dans les leçons : image de départ + couches ajoutées
  const BUILT = {
    'hello:1.0': ['alpine', 3], 'hello:2.0': ['alpine', 0], 'layers:1': ['alpine', 4], 'greet:1': ['alpine', 1], 'greet:2': ['alpine', 1],
    'hello-c:multi': ['', 1], 'hello-c:single': ['alpine', 3], 'hello-c:build': ['alpine', 3], 'whoami-app:latest': ['alpine', 1],
    'web-health:latest': ['nginx', 0], 'fuite:1.0': ['alpine', 1], 'propre:1.0': ['alpine', 1], 'localhost:5000/hello:1.0': ['alpine', 1]
  };
  const repo = n => String(n).replace(/^localhost:\d+\//, '').split(':')[0];
  const isLocal = n => /^localhost:/.test(n) || /\(amd64/.test(n);
  const netName = n => String(n).split(' ')[0];

  function layersOf(name) {
    const b = BUILT[name];
    if (!b) { const k = repo(name); return { colors: Array(LAYERS[k] || 4).fill(BASE_COLORS[k] || '#4a90da'), known: !!LAYERS[k] }; }
    const base = b[0] ? Array(LAYERS[b[0]]).fill(BASE_COLORS[b[0]]) : [];
    return { colors: [...base, ...Array(b[1]).fill(OWN)], known: true, own: b[1] };
  }

  // --- La commande, découpée ---
  const VALUED = /^(--name|-p|-v|-e|--network|--memory|--cpus|--restart|--cap-drop|--tmpfs|--user|--security-opt|--volumes-from|--platform|-o|--subnet|--gateway|--tail|--filter|--format|-f|-t|--build-arg|--target|--secret|--opt)$/;
  function parse(cmd) {
    const raw = (String(cmd || '').match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || []);
    const clean = raw.map(t => t.replace(/"([^"]*)"|'([^']*)'/g, (m, a, b) => a !== undefined ? a : b));
    const p = { tool: clean[0], verb: '', opts: [], args: [], words: [], raw: String(cmd || '') };
    if (p.tool !== 'docker') { p.args = clean.slice(1); return p; }
    let i = 1;
    p.verb = clean[i++] || '';
    if (/^(image|container|volume|network|compose|buildx|system)$/.test(p.verb) && clean[i]) p.verb += ' ' + clean[i++];
    p.words.push(raw.slice(0, i));
    const runLike = /^(run|exec|compose run)$/.test(p.verb);
    for (; i < clean.length; i++) {
      const t = clean[i];
      if (t === '&&' || t === '|') { p.words.push(raw.slice(i)); break; }
      if (runLike && p.args.length) { p.args.push(...clean.slice(i)); p.words.push(raw.slice(i)); break; }
      if (t.startsWith('-')) {
        const flag = p.verb === 'network create' && t === '-d' ? 'driver' : t;
        const valued = !t.includes('=') && (flag === 'driver' || VALUED.test(t)) && !(t === '-f' && /^(rm|container prune)$/.test(p.verb)) && !(t === '-t' && p.verb === 'logs');
        const o = { k: t, v: valued ? clean[i + 1] : t.includes('=') ? t.split('=').slice(1).join('=') : true, raw: raw.slice(i, i + (valued ? 2 : 1)) };
        if (valued) i++;
        p.opts.push(o);
        p.words.push(o);
      } else { p.args.push(t); p.words.push([raw[i]]); }
    }
    p.get = k => { const o = p.opts.find(x => x.k === k); return o && o.v; };
    p.all = k => p.opts.filter(x => x.k === k).map(x => x.v);
    return p;
  }

  // Conteneur décrit par un « docker run » (utile pour ceux qui ne restent pas : --rm)
  function fromRun(p, nth = 0) {
    const nets = p.all('--network').filter(n => n !== 'none' && n !== 'host');
    const mounts = p.all('-v').map(m => m.replace(/^\$\(pwd\)/, '.'));
    return {
      name: p.get('--name') || 'éphémère' + (nth || ''), image: withTag(p.args[0]), status: 'running', ports: p.all('-p'), env: p.all('-e'), mounts, nets,
      temp: !p.get('--name'), args: p.args.slice(1), alone: p.get('--network') === 'none', shared: p.get('--network') === 'host',
      readonly: !!p.get('--read-only'), limits: [p.get('--memory') && p.get('--memory').replace('m', ' Mo'), p.get('--cpus') && p.get('--cpus').replace('.', ',') + ' CPU'].filter(Boolean).join(', ')
    };
  }
  const withTag = n => /:[^/]+$/.test(n || '') ? n : (n || '') + ':latest';
  const sameImage = (a, b) => a === b || withTag(a) === withTag(b);

  // --- Le plan de la machine, fixé pour toute la leçon : chaque objet garde sa place ---
  function plan(lesson) {
    const slot = new Map(), image = new Map(), volume = new Map(), net = new Map(), files = new Map(), temp = [];
    const lowest = used => { let i = 0; while (used.has(i)) i++; return i; };
    const alias = new Map();
    let folder = false, hub = false, room = 1, shelf = 1;
    lesson.steps.forEach((s, i) => {
      const prev = i ? lesson.steps[i - 1].state : s.state, p = parse(s.cmd);
      const live = [...prev.containers, ...s.state.containers].map(c => c.name);
      live.forEach(n => { if (!slot.has(n)) slot.set(n, lowest(new Set(live.filter(x => slot.has(x)).map(x => slot.get(x))))); });
      const used = new Set(live.map(n => slot.get(n)));
      temp[i] = lowest(used);
      if (/^(run|compose run)$/.test(p.verb) && !s.state.containers.some(c => c.name === p.get('--name'))) room = Math.max(room, temp[i] + 1);
      room = Math.max(room, ...[...used].map(x => x + 1));
      if (p.verb === 'tag') alias.set(p.args[1], p.args[0]);
      [...prev.images, ...s.state.images].forEach(n => { if (!alias.has(n) && !image.has(n)) image.set(n, image.size); });
      if (/FROM .* AS build/.test((lesson.steps[0].out || []).join()) && p.verb === 'build') shelf = Math.max(shelf, image.size + 1);
      (s.state.volumes || []).concat(prev.volumes || []).forEach(n => {
        if (volume.has(n)) return;
        const owner = s.state.containers.find(c => (c.mounts || []).some(m => m.startsWith(n + ':')));
        volume.set(n, owner ? slot.get(owner.name) : lowest(new Set(volume.values())));
      });
      (s.state.networks || []).concat(prev.networks || []).forEach(n => { if (!net.has(netName(n))) net.set(netName(n), net.size); });
      const f = fileOf(s.cmd);
      if (f) { folder = true; if (!files.has(f.name)) files.set(f.name, { from: f.made ? i : -1 }); }
      if (/build|compose/.test(p.verb) || /\$\(pwd\)/.test(s.cmd || '')) folder = true;
      if ((s.state.registry || []).some(n => !isLocal(n)) || /Pulling from library/.test((s.out || []).join())) hub = true;
    });
    const nets = net.size, imgs = Math.max(shelf, image.size, 1);
    const XM = Math.max(4.7 + 3.8 * Math.max(room, ...[...volume.values()].map(v => v + 1)), 3.8 + 3 * imgs, 8.6);
    const YM = Math.max(nets ? 9 + 0.55 * nets : 9.6, folder ? 10 : 9.6);
    const firstRun = lesson.steps.findIndex(s => /^docker run/.test(s.cmd || ''));
    return { firstRun, slot, image, volume, net, files, temp, alias, folder, hub, XM, YM };
  }

  // Fichier du dossier concerné par une commande de base
  function fileOf(cmd) {
    if (!cmd) return null;
    let m;
    if ((m = cmd.match(/>\s*([\w./-]+)$/)) && /^echo/.test(cmd)) return { name: m[1].split('/').pop(), path: m[1], made: !/>>/.test(cmd) };
    if ((m = cmd.match(/^(?:cat|head(?: -\d+)?) ([\w./-]+)$/))) return { name: m[1].split('/').pop(), path: m[1] };
    if ((m = cmd.match(/^docker cp \S+ (?:\.\/)?([\w.-]+)$/))) return { name: m[1], path: m[1], made: true };
    if ((m = cmd.match(/\/backup\/([\w.-]+\.tar)/)) && /tar c/.test(cmd)) return { name: m[1], path: m[1], made: true };
    return null;
  }

  // --- Positions et chemins ---
  function geometry(L) {
    const cx = i => 4.8 + 3.8 * i, ix = i => 3.7 + 3 * i, vx = i => cx(i) + 0.95, ny = i => 8.6 + 0.55 * i;
    const hub = [L.XM - 3.6, -6.2], E = [1.1, 4.9];
    const G = {
      cx, ix, vx, ny, hub, E, XM: L.XM, YM: L.YM,
      toEngine: [[-2.4, 6, 0.14], [E[0], 6, 0.14]],
      toFolder: [[-3.2, 7.4, 0.14], [-3.2, 9, 0.14], [0.6, 9, 0.3]],
      folderToEngine: [[1.7, 8.1, 0.3], [1.7, 6.9, 0.3]],
      toImage: i => [[2.3, 4.9, 0.14], [2.3, 2.85, 0.14], [ix(i) + 1.1, 2.85, 0.14], [ix(i) + 1.1, 2.4, 0.3]],
      toContainer: i => [[3.1, 5.05, 0.14], [cx(i) + W / 2, 5.05, 0.14], [cx(i) + W / 2, CY + 0.9, 0.6]],
      toVolume: i => [[3.1, 5.05, 0.14], [3.5, 5.05, 0.14], [3.5, 3.7, 0.14], [vx(i), 3.7, 0.3]],
      toNet: i => [[2.4, 6.9, 0.14], [2.4, ny(i) + 0.17, 0.14], [3.4, ny(i) + 0.17, 0.2]],
      toHub: [[2, 4.9, 0.14], [2, -1.4, 0.14], [hub[0] + 1.2, -1.4, 0.14], [hub[0] + 1.2, hub[1] + 3.4, 0.4]],
      fromHub: i => [[hub[0] + 1.2, hub[1] + 1.4, 2.4], [ix(i) + 1.1, IY + 1, 2.4]],
      volumeCable: (v, c) => [[vx(v) + 0.75, VY + 1.2, 0.16], [vx(v) + 0.75, 4.7, 0.16], [cx(c) + 1.9, 4.7, 0.16], [cx(c) + 1.9, CY, 0.3]],
      bindCable: c => [[2.8, 8.25, 0.2], [cx(c) + 2.05, 8.25, 0.2], [cx(c) + 2.05, CY + W, 0.3]],
      netCable: (n, c, k = 0) => [[cx(c) + 0.4 + 0.5 * k, CY + W, 0.24], [cx(c) + 0.4 + 0.5 * k, ny(n) + 0.17, 0.24]],
      portPipe: c => [[cx(c) + 1.4, L.YM, 0.4], [cx(c) + 1.4, CY + W, 0.4]],
      // Une visite depuis ton terminal : elle passe par le port publié, pas par le moteur
      visit: (c, inside = true) => [[-3.2, 7.4, 0.1], [-3.2, L.YM + 1.6, 0.1], [cx(c) + 1.4, L.YM + 1.6, 0.1], [cx(c) + 1.4, L.YM + 0.1, 0.4],
        ...(inside ? [[cx(c) + 1.4, CY + W, 0.4], [cx(c) + 1.4, CY + 1.3, 0.6]] : [])],
      // D'un conteneur à un autre par un réseau commun
      overNet: (a, n, b, ka = 0, kb = 0) => [[cx(a) + 1.3, CY + 1.4, 0.6], [cx(a) + 0.4 + 0.5 * ka, CY + W, 0.3], [cx(a) + 0.4 + 0.5 * ka, ny(n) + 0.17, 0.3],
        [cx(b) + 0.4 + 0.5 * kb, ny(n) + 0.17, 0.3], [cx(b) + 0.4 + 0.5 * kb, CY + W, 0.3], [cx(b) + 1.3, CY + 1.4, 0.6]],
      registry: c => [cx(c) + 0.9, CY + 0.9, 0.9]
    };
    G.spot = (id, world) => {
      const [k, n] = [id.split(':')[0], id.slice(id.indexOf(':') + 1)];
      const c = world && world.containers.find(x => 'c:' + x.name === id || id.startsWith('c:' + x.name + ':'));
      if (c) return [cx(c.slot) + 1.2, CY + 1.2, 1];
      if (k === 'i') { const im = world && world.images.find(x => x.name === n); return [ix(im ? im.slot : G.shelf(n)) + 1.1, IY + 1, 0.9]; }
      if (k === 'v') return [vx(L.volume.get(n) || 0) + 1, 4.4, 0.6];
      if (k === 'n') return [Math.min(L.XM / 2 + 1, 8), ny(L.net.get(n) || 0), 0.4];
      return { cli: [-3, 6, 0.8], engine: [E[0] + 1, E[1] + 1, 0.6], hub: [hub[0] + 1.4, hub[1] + 1.4, 1], folder: [1.7, 8.8, 0.4], left: [0, 6.5, 0.4], out: [cx(0) + 1, L.YM, 0.4] }[k] || [5, 5, 0];
    };
    G.shelf = n => { const a = L.alias.get(n) || n; return L.image.has(a) ? L.image.get(a) : L.image.size; };
    return G;
  }

  // --- Dessin ---
  function draw(g, film, T) {
    const L = film.plan, G = film.geo, S = film.world, v = (k, d) => film.val(k, T, d);
    const { XM, YM } = L;
    // La machine
    g.box(-100, -0.4, -0.4, -0.5, XM + 0.4, YM + 0.4, 0.5, '#171c29', { line: 1.5 });
    for (let i = 1; i < XM; i += 2) g.line(-99, [[i, 0, 0.01], [i, YM - 0.3, 0.01]], '#eef0f5', 0.6, 0.045);
    for (let i = 1; i < YM; i += 2) g.line(-99, [[0, i, 0.01], [XM - 0.3, i, 0.01]], '#eef0f5', 0.6, 0.045);
    g.floor(-98, 0.1, YM - 0.35, 0.02, 'ta machine', 11, '#8c94a8', 0.55);
    // Câbles de service
    const on = v('engine', 1);
    [G.toEngine, G.toContainer(0).slice(0, 2)].forEach(w => g.line(-60, w, '#5ad1c0', 1.4, 0.26 * on));
    if (L.folder) g.line(-60, G.folderToEngine, '#e3b765', 1.4, 0.3);

    drawLaptop(g, v);
    // Le moteur : une touche mécanique, qui s'enfonce quand il travaille
    const c = film.at(T), busy = c.engine && T < film.total;
    const [ex, ey] = G.E;
    g.box(ex + ey, ex - 0.15, ey - 0.15, 0, 2.3, 2.3, 0.35, '#1d3c39', { o: 0.35 + 0.65 * on });
    g.box(ex + ey + 0.1, ex, ey, 0.35, 2, 2, busy ? 0.42 + 0.06 * Math.sin(T * 9) : 0.55, on < 0.5 ? '#39404f' : busy ? '#5ad1c0' : '#3d8f84', { id: 'engine', o: 0.35 + 0.65 * on });
    g.tag('engine', [ex + 1, ey + 1, 1.75], 'Moteur Docker', on < 0.5 ? 'pas installé' : 'dockerd', 3);

    if (L.hub || film.hub) drawHub(g, G, film);
    if (L.folder) drawFolder(g, L, film, v);
    S.networks.forEach(n => drawNet(g, L, G, n, v));
    S.images.forEach(im => drawImage(g, G, im, v, film));
    S.volumes.forEach(o => drawVolume(g, G, o, v));
    S.containers.forEach(o => drawContainer(g, L, G, S, o, v));
  }

  function drawLaptop(g, v) {
    const x = -4.6, y = 4.6, lit = g.lit('cli');
    g.box(-5, x, y, 0, 2.2, 3, 0.16, '#3a4152', { id: 'cli' });
    const lines = [0, 1, 2].map(i => {
      const a = iso(x - 0.4, y + 2.6, 1.75 - i * 0.35), b = iso(x - 0.4, y + 2.6 - [1.9, 1.1, 1.5][i], 1.75 - i * 0.35);
      return `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${i ? '#4a5266' : '#5ad1c0'}" stroke-width="2.4" stroke-linecap="round"/>`;
    }).join('');
    g.raw(-6, `<g data-id="cli" class="fs-hit">${g.poly([iso(x, y, 0.16), iso(x, y + 3, 0.16), iso(x - 0.5, y + 3, 2.1), iso(x - 0.5, y, 2.1)], '#0e1118', 1, `stroke="${lit > 0.05 ? '#5ad1c0' : '#5b6478'}" stroke-width="1.4"`)}${lines}</g>`);
    g.tag('cli', [x + 0.4, y + 1.4, 2.7], 'Ton terminal', '', 2);
  }

  function drawHub(g, G, film) {
    const [x, y] = G.hub;
    g.line(-60, G.toHub, '#5b9cf5', 1.2, 0.3, '4 5');
    g.box(-30, x - 0.5, y - 0.5, -0.3, 4.4, 4, 0.35, '#1a2233');
    [[0, 0, 2.1], [1.7, 0, 1.5], [0, 1.7, 1.1]].forEach(([dx, dy, h], i) => g.box(-28 + i, x + dx, y + dy, 0.05, 1.4, 1.3, h, '#2a3550', { id: 'hub' }));
    g.tag('hub', [x + 1.2, y + 0.8, 3], 'Docker Hub', 'registre', 3);
  }

  function drawFolder(g, L, film, v) {
    g.box(9, 0.6, 8.1, 0, 2.2, 1.5, 0.14, '#7a6538', { id: 'folder' });
    g.box(9.1, 0.6, 8.1, 0.14, 0.9, 0.18, 0.14, '#7a6538', { id: 'folder' });
    let k = 0;
    L.files.forEach((f, name) => {
      const base = f.from < film.i || f.from === -1 ? 1 : 0, o = v('f:' + name, base), hot = v('hl:f:' + name, 0);
      if (o > 0.01) g.box(9.2 + k * 0.1, 0.8 + (k % 4) * 0.45, 8.5 + (k % 2) * 0.35, 0.14 + (1 - o) * 1.4, 0.34, 0.09, 0.62 + 0.25 * hot, hot > 0.1 ? '#e3b765' : '#c9cfdd', { o, id: 'folder' });
      k++;
    });
    g.tag('folder', [1.7, 8.9, 1.35], 'Ton dossier', '', 4);
  }

  function drawNet(g, L, G, n, v) {
    const o = v('n:' + n.name, n.base);
    if (o <= 0.01) return;
    const i = L.net.get(n.name), y = G.ny(i), x0 = 3.4, x1 = mix(x0, L.XM - 0.9, o), id = 'n:' + n.name, dull = /^(host|none)$/.test(n.name);
    const color = dull ? '#5b6478' : NET_COLORS[i % NET_COLORS.length];
    g.box(-20 + i, x0, y, 0, x1 - x0, 0.34, 0.12, dull ? '#2a3040' : Scene3d.tint(color, 0.5), { id });
    g.floor(-19 + i, x0 + 0.15, y + 0.28, 0.13, n.name + (n.note ? ' ' + n.note : ''), 9.5, dull ? '#a3a9b8' : Scene3d.tint(color, 1.5), o);
    if (n.note === '(interne)') g.box(-18 + i, x1, y - 0.06, 0, 0.12, 0.46, 0.5, '#ea6b6f', { id, o });
    else if (!/^none$/.test(n.name)) g.line(-21 + i, [[x1, y + 0.17, 0.06], [L.XM + 0.9, y + 0.17, 0.06]], color, 1.6, 0.6 * o, '3 4');
    g.tag(id, [L.XM - 1.6, y + 0.17, 0.5], n.name, 'réseau', 99); // nom déjà écrit sur le câble : étiquette pour le clavier seulement
  }

  function drawVolume(g, G, o, v) {
    const a = v('v:' + o.name, o.base);
    if (a <= 0.01) return;
    const x = G.vx(o.slot), id = 'v:' + o.name, d = x + VY + 1.3, z = (1 - a) * 1.6;
    g.box(d, x, VY, z, 1.5, 1.2, 0.62, '#b98a3a', { o: a, id });
    g.box(d + 0.01, x + 0.12, VY + 0.12, z + 0.62, 1.26, 0.96, 0.1, '#d9a441', { o: a, id });
    const full = v(id + ':file', o.full ? 1 : 0);
    if (full > 0.01) g.box(d + 0.02, x + 0.5, VY + 0.55, z + 0.72, 0.36, 0.09, 0.5 * full, '#eef0f5', { o: a * full, id });
    g.tag(id, [x + 0.75, VY + 0.6, 1.6], o.name, 'volume', 4);
  }

  function drawImage(g, G, im, v, film) {
    const o = v('i:' + im.name, im.base);
    if (o <= 0.01) return;
    const x = G.ix(im.slot), id = 'i:' + im.name, d = x + IY + 1;
    if (im.alias) { g.tag(id, [x + 1.1, IY + 1, 0.7 + 0.2 * im.count + 1 + 0.4 * (1 - o)], im.name, 'autre nom', 3); return; }
    g.box(d - 1, x - 0.2, IY - 0.2, 0, 2.6, 2.4, 0.3, '#232a3b', { o, id });
    const src = film.src[im.name];
    let top = 0;
    im.colors.forEach((color, k) => {
      const t = v(`l:${im.name}:${k}`, 1);
      if (t <= 0.01) return;
      const goal = [x, IY, 0.32 + k * 0.2], from = src || [x, IY, 3], q = [0, 1, 2].map(j => mix(from[j], goal[j], t));
      if (t < 1) q[2] += Math.sin(t * Math.PI) * (src ? 2 : 0);
      if (t > 0.9) top = k + 1;
      g.box(t < 1 ? 300 + k : d + k * 0.01, q[0], q[1], q[2], 2.2, 2, 0.15, Scene3d.tint(color, 0.78 + 0.22 * (k + 1) / im.colors.length), { o, id });
    });
    const lab = v('lab:' + im.name, 0);   // conteneur de travail d'un RUN pendant un build
    if (lab > 0.01) {
      const z = 0.36 + top * 0.2;
      g.glass(d + 0.5, [[x, IY + 2, z], [x + 2.2, IY + 2, z], [x + 2.2, IY + 2, z + 1.2], [x, IY + 2, z + 1.2]], '#5ad1c0', null, lab);
      g.glass(d + 0.5, [[x + 2.2, IY, z], [x + 2.2, IY + 2, z], [x + 2.2, IY + 2, z + 1.2], [x + 2.2, IY, z + 1.2]], '#5ad1c0', null, lab);
      g.box(d + 0.4, x + 0.8, IY + 0.7, z, 0.6, 0.6, 0.6, '#57b36a', { o: lab });
    }
    const n = im.colors.length;
    g.tag(id, [x + 1.1, IY + 1, 0.9 + 0.2 * n], im.ghost ? 'Étape « build »' : im.name, im.ghost ? 'temporaire' : top < n ? 'incomplète' : im.known ? (n > 1 ? n + ' couches' : '1 couche') : 'image', film.home && film.home[0] === id ? 1 : 4);
  }

  function drawContainer(g, L, G, S, c, v) {
    const k = 'c:' + c.name, a = v(k + ':vis', c.base);
    if (a <= 0.01) return;
    const run = c.run ? 1 : 0, x = G.cx(c.slot), y = CY, d = x + y + W, r = B;
    const ly = v(k + ':ly', 1), wr = v(k + ':wr', 1), w = [0, 1, 2].map(i => v(`${k}:w${i}`, run)), on = v(k + ':on', run);
    const hit = s => ({ id: k + ':' + s });
    const imgColor = (layersOf(c.image).colors.slice(-1)[0]) || OWN;
    // Les couches de l'image, partagées : un simple socle à sa couleur
    g.box(d - 0.5, x - 0.1, y - 0.1, 0, W + 0.2, W + 0.2, 0.14 * ly, Scene3d.tint(imgColor, 0.55), { o: a * ly, ...hit('base') });
    g.box(d - 0.4, x, y, 0.14 + (1 - wr) * 2.4, W, W, 0.14, c.readonly ? '#596174' : '#d9a441', { o: a * wr, ...hit('write') });
    // Cloisons : processus (fond), fichiers (gauche), réseau (devant)
    const z = i => r + H * w[i];
    g.glass(d - 0.3, [[x, y, r], [x + W, y, r], [x + W, y, z(0)], [x, y, z(0)]], '#8ab4ff', k + ':pid', w[0] > 0 ? a : 0);
    g.glass(d - 0.29, [[x, y, r], [x, y + W, r], [x, y + W, z(1)], [x, y, z(1)]], '#e3b765', k + ':mnt', w[1] > 0 ? a : 0);
    // Fichier écrit dans la couche du conteneur
    const file = v(k + ':file', 0);
    if (file > 0.01) g.box(d - 0.1, x + 1.65, y + 1.75, r, 0.36, 0.09, 0.55 * file, '#eef0f5', { o: a * file, ...hit('write') });
    if ((c.env || []).length) g.box(d - 0.25, x + 0.15, y + 0.15, r + (1 - v(k + ':env', 1)) * 1.6, 0.75, 0.5, 0.12, '#9d8df1', { o: a * v(k + ':env', 1), ...hit('env') });
    // Le programme
    const up = v(k + ':pr', 1);
    g.box(d, x + 0.95, y + 0.75, r, 0.9, 0.9, 0.18 + 0.72 * on, on > 0.5 ? '#57b36a' : '#39404f', { o: a * up, ...hit('proc'), cls: on > 0.95 ? 'fs-alive' : '' });
    const ex = v(k + ':ex', 0);
    if (ex > 0.01) g.box(d + 0.1, x + 0.3, y + 1.6, r + (1 - ex) * 0.8, 0.6, 0.6, 0.55, '#e08a6d', { o: a * ex, ...hit('ex') });
    // Raccordements : volumes, dossier, réseaux, ports
    (c.mounts || []).forEach((m, i) => {
      const src = m.split(':')[0], t = v(`${k}:m${i}`, run ? 1 : 0.35) * a;
      if (src.startsWith('.') || src.startsWith('/')) g.cable(-10, G.bindCable(c.slot), '#c69a45', 4, t);
      else if (L.volume.has(src)) g.cable(-10, G.volumeCable(L.volume.get(src), c.slot), '#c69a45', 4, t);
    });
    (c.nets || []).forEach((n, i) => { if (L.net.has(n)) g.cable(d + 0.2, G.netCable(L.net.get(n), c.slot, i), NET_COLORS[L.net.get(n) % NET_COLORS.length], 4, v(`${k}:n:${n}`, run), a); });
    g.glass(d + 0.5, [[x + W, y, r], [x + W, y + W, r], [x + W, y + W, z(2)], [x + W, y, z(2)]], '#5ad1c0', k + ':net', w[2] > 0 ? a : 0);
    g.glass(d + 0.51, [[x, y + W, r], [x + W, y + W, r], [x + W, y + W, z(2)], [x, y + W, z(2)]], '#5ad1c0', k + ':net', w[2] > 0 ? a : 0);
    const cap = c.limits ? v(k + ':cap', run) * a : 0;
    if (cap > 0.01) g.glass(d + 0.6, [[x, y, r + H], [x + W, y, r + H], [x + W, y + W, r + H], [x, y + W, r + H]], '#e08a6d', k + ':cap', cap);
    if ((c.ports || []).length) {
      const p = v(k + ':po', run) * a, px = x + 1.4;
      g.cable(d + 0.3, G.portPipe(c.slot), '#2fa598', 9, p);
      g.box(d + 0.4, px - 0.4, L.YM - 0.35, 0, 0.8, 0.5, 0.8 * p, '#2fa598', { o: p, ...hit('port') });
      if (p > 0.5) g.tag(k + ':port', [px, L.YM + 0.7, 0.2], 'Port ' + c.ports[0].split(':')[0], '', 3);
    }
    if (c.health) {
      const h = v(k + ':health', { sain: 1, 'défaillant': 2 }[c.health] || 0), q = iso(x + W, y, r + H + 0.25), color = h < 0.5 ? '#e3b765' : h < 1.5 ? '#76d275' : '#ea6b6f';
      g.raw(d + 0.7, `<g ${g.attr(k + ':health')} opacity="${a.toFixed(2)}"><circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="8" fill="${color}"/><circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="12" fill="none" stroke="${color}" stroke-opacity=".4" stroke-width="2"/></g>`);
    }
    // Images rangées dans un registre local
    if (c.image.startsWith('registry')) S.stored.forEach((n, i) => {
      const o = v('r:' + n.name, n.base) * a;
      if (o > 0.01) [0, 1].forEach(j => g.box(d - 0.2 + j * 0.01 + i * 0.03, x + 1.6, y + 0.1 + i * 0.75, r + 0.02 + j * 0.16 + (1 - o) * 1.4, 0.65, 0.6, 0.12, j ? OWN : BASE_COLORS.alpine, { o, ...hit('store') }));
    });
    if (Math.max(ly, wr) < 0.05) return;
    const open = Math.max(...w), state = v(k + ':stop', run ? 0 : 1) > 0.5 && c.showStop !== false;
    const small = on > 0.5 ? (c.note || 'en cours') : state && wr > 0.9 ? 'arrêté' : '';
    g.tag(k, [x + W / 2, y + W / 2, open > 0.3 ? r + H + 0.75 : 1.5], c.temp ? 'Conteneur' : c.name, c.temp ? '' : small, 1);
    // Les noms des cloisons, seulement quand elles montent
    if (v(k + ':names', 0) > 0.5) {
      if (w[0] > 0.5) g.tag(k + ':pid', [x + W / 2, y - 0.3, 1.9], 'Processus', '', 0);
      if (w[1] > 0.5) g.tag(k + ':mnt', [x - 0.4, y + W - 0.3, 1.6], 'Fichiers', '', 0);
      if (w[2] > 0.5) g.tag(k + ':net', [x + W + 0.4, y + W - 0.6, 1.1], 'Réseau', '', 0);
    }
  }

  function view(film) {
    const L = film.plan, G = film.geo, pts = [iso(-0.4, L.YM + 1), iso(L.XM + 0.6, 0), iso(L.XM, L.YM + 1.2), iso(0, 0, 2), iso(-5.1, 7.6, 0), iso(-5.1, 4.6, 3)];
    if (L.hub || film.hub) pts.push(iso(G.hub[0], G.hub[1], 3), iso(G.hub[0] + 4.6, G.hub[1], 0));
    pts.push(iso(L.XM, 0, 2));
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { min: [Math.min(...xs) - 20, Math.min(...ys) - 10], max: [Math.max(...xs) + 20, Math.max(...ys) + 14] };
  }

  return { parse, fromRun, withTag, sameImage, plan, geometry, draw, view, layersOf, fileOf, isLocal, repo, netName, clamp, NET_COLORS };
})();
