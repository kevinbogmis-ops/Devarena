// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LE DÉCOR KUBERNETES
// À gauche le plan de contrôle (API, mémoire du cluster, contrôleurs, planificateur),
// à droite le ou les nœuds, où tournent les pods. Les objets (Deployment, Service, Secret...)
// sont des fiches rangées dans la mémoire : seuls les pods sont de vrais programmes.
// État d'une étape (dans courses.json, tout est facultatif) :
//   { files: ['pod.yaml'], spaces: ['demo'], addons: ['dns'|'traefik'|'metrics'],
//     node: { cordon: true, taint: 'dedie=gpu', labels: ['disktype=ssd'] }, nodes: 2,
//     objects: [{ kind: 'Deployment', name: 'web', replicas: 2, image, ... }],
//     pods: [{ name, image, owner: 'Deployment/web', labels: ['app=web'], ns, node: 0,
//              status: 'Pending'|'ContainerCreating'|'Init'|'Completed'|'Error'|'ErrImagePull'|..., ready: false,
//              why: 'cpu'|'cordon'|'selector', env: ['Secret/db'], pvc: 'donnees', init, containers, secure }] }
// Les films sont dans scene-k8s-films.js. Dépend de scene3d.js.
// ==========================================================================

const K8sWorld = (() => {
  const { iso, mix, tint } = Scene3d;
  const P = 1.7, H = 1.5;                       // pod : côté, hauteur
  const NX = 8.6, YM = 9.6;                     // début du premier nœud, profondeur
  const KINDS = {
    Deployment: '#5b9cf5', StatefulSet: '#5b9cf5', DaemonSet: '#5b9cf5', Job: '#5b9cf5', CronJob: '#5b9cf5',
    Service: '#5ad1c0', Ingress: '#5ad1c0', ConfigMap: '#9d8df1', Secret: '#e08a6d', PersistentVolumeClaim: '#d9a441',
    NetworkPolicy: '#ea6b6f', ServiceAccount: '#c9cfdd', Role: '#c9cfdd', RoleBinding: '#c9cfdd',
    HorizontalPodAutoscaler: '#76d275', ResourceQuota: '#e3b765', LimitRange: '#e3b765', Namespace: '#e3b765'
  };
  const SHORT = { PersistentVolumeClaim: 'PVC', HorizontalPodAutoscaler: 'HPA' };
  const ADDONS = { dns: ['CoreDNS', 'annuaire'], traefik: ['Traefik', 'entrée HTTP'], metrics: ['Metrics Server', 'mesures'] };
  const BAD = { Error: 'en erreur', ErrImagePull: 'image introuvable', ImagePullBackOff: 'image introuvable', CrashLoopBackOff: 'redémarre en boucle' };
  const RUNS = p => !p.status || p.status === 'Running';
  const isReady = p => RUNS(p) && p.ready !== false;
  const key = o => o.kind + '/' + o.name;

  // Couleur d'un conteneur : on doit voir la version changer pendant une mise à jour
  const imageColor = n => /^nginx:1\.27/.test(n) ? '#57b36a' : /^nginx:1\.28/.test(n) ? '#9d8df1' : /^nginx/.test(n) ? '#ea6b6f' : /^busybox/.test(n) ? '#e3b765' : '#7f8ca8';
  // « web-66d47686b4-92gt4 » → « …92gt4 », « web~1 » → « web, copie 1 »
  const label = n => n.replace(/^.+-[a-z0-9]{8,10}-([a-z0-9]{5})$/, '…$1').replace(/^calcul~1$/, 'pod du Job').replace(/~(\d+)$/, ', copie $1');

  // --- La commande, découpée ---
  const VALUED = /^(-o|-n|-f|-l|-L|-p|-k|-c)$/;
  const TWO = /^(set|rollout|config|auth|create)$/;
  const tokens = cmd => String(cmd || '').match(/(?:[^\s"'$]+|"[^"]*"|'[^']*'|\$\((?:[^()]|\([^()]*\))*\)|\$)+/g) || [];
  const bare = t => t.replace(/"([^"]*)"|'([^']*)'/g, (m, a, b) => a !== undefined ? a : b);
  function parse(cmd) {
    const raw = tokens(cmd), p = { tool: raw[0] || '', verb: '', opts: [], args: [], prog: [], words: [], rest: '', raw: String(cmd || '') };
    p.get = (...ks) => { const o = p.opts.find(x => ks.includes(x.k)); return o && o.v; };
    if (p.tool !== 'kubectl') { p.args = raw.slice(1).map(bare); return p; }
    let i = 1;
    p.verb = raw[i++] || '';
    if (TWO.test(p.verb) && raw[i]) p.verb += ' ' + raw[i++];
    if (p.verb === 'create secret') i++;
    p.words.push({ raw: raw.slice(0, i), verb: true });
    for (; i < raw.length; i++) {
      const t = raw[i];
      if (/^(&&|\||>)$/.test(t)) { p.rest = raw.slice(i).join(' '); p.words.push({ raw: raw.slice(i), rest: t }); break; }
      if (t === '--') { p.prog = raw.slice(i + 1).map(bare); p.words.push({ raw: raw.slice(i), prog: true }); break; }
      if (t.startsWith('-')) {
        const eq = t.includes('='), valued = !eq && VALUED.test(t);
        const o = { k: eq ? t.split('=')[0] : t, v: valued ? bare(raw[i + 1]) : eq ? bare(t.slice(t.indexOf('=') + 1)) : true, raw: raw.slice(i, i + (valued ? 2 : 1)) };
        if (valued) i++;
        p.opts.push(o);
        p.words.push(o);
      } else { p.args.push(bare(t)); p.words.push({ raw: [t] }); }
    }
    return p;
  }
  // « a && b » : les commandes jouées à la suite
  function chain(cmd) {
    const list = [[]];
    tokens(cmd).forEach(t => t === '&&' ? list.push([]) : list[list.length - 1].push(t));
    return list.map(l => l.join(' ')).filter(c => c && !/^sleep|^kubectl rollout status .*dev\/null/.test(c));
  }

  // Un sélecteur « app=web » choisit-il ce pod ?
  const matches = (sel, pod) => String(sel).split(',').every(s => (pod.labels || []).includes(s.trim()));

  // --- Le plan, fixé pour toute la leçon : chaque objet garde sa place ---
  function plan(lesson) {
    const L = { id: lesson.id, slot: new Map(), obj: new Map(), files: new Map(), spaces: [], addons: [], folder: false, first: -1 };
    let room = 1;
    const low = used => { let i = 0; while (used.has(i)) i++; return i; };
    lesson.steps.forEach((s, i) => {
      const now = s.state, prev = i ? lesson.steps[i - 1].state : now, live = [...(prev.pods || []), ...(now.pods || [])];
      (now.spaces || []).forEach(n => { if (!L.spaces.includes(n)) L.spaces.push(n); });
      live.forEach(p => { if (!L.slot.has(p.name)) L.slot.set(p.name, low(new Set(live.map(x => L.slot.get(x.name)).filter(x => x !== undefined)))); });
      room = Math.max(room, ...live.map(p => L.slot.get(p.name) + 1));
      (now.objects || []).forEach(o => { if (!L.obj.has(key(o))) L.obj.set(key(o), L.obj.size); });
      (now.addons || []).forEach(a => { if (!L.addons.includes(a)) L.addons.push(a); });
      (now.files || []).forEach(f => { L.folder = true; if (!L.files.has(f)) L.files.set(f, i); });
      if (L.first < 0 && i && (now.pods || []).length > (prev.pods || []).length) L.first = i;
    });
    if (lesson.steps.some(s => /--replicas=\d+ --dry-run|--max=4/.test(s.cmd || ''))) room += 3; // « Rejouer sans --dry-run », montée en charge
    // Namespaces : une bande de sol chacun, le pod « web » de la leçon va dans la sienne
    if (L.spaces.length) { L.zones = [[0, 2], [2, 1], [3, 1]]; L.slot.set('web', 3); room = 4; }
    const fleet = (lesson.steps[lesson.steps.length - 1].state.objects || []).some(o => o.kind === 'DaemonSet');
    if (!fleet && !L.spaces.length) room += lesson.steps.some(s => (s.state.objects || []).some(o => /Deployment|Service|Quota/.test(o.kind))) ? 1 : 0; // une place libre pour les essais
    L.cols = L.spaces.length ? 4 : fleet ? 1 : room <= 3 ? Math.max(2, room) : Math.ceil(room / 2);
    L.rows = !L.spaces.length && room > 3 ? 2 : 1;
    L.room = L.cols * L.rows;
    return L;
  }

  function geometry(L) {
    const wide = 2.4 + 2.5 * L.cols + 0.6, n = L.obj.size, pitch = Math.min(1.7, 6 / Math.max(1, n));
    const nx = k => NX + k * (wide + 0.8);
    const px = (s, node = 0) => nx(node) + 2.4 + 2.5 * (s % L.cols), py = s => L.rows > 1 && s >= L.cols ? 1.5 : 4.6;
    const G = {
      wide, nx, px, py, YM, end: k => nx(k) + wide,
      sx: i => 0.8 + pitch * i, rail: i => 7.4 + 0.75 * i, vol: (s, node) => [px(s, node) + 0.2, 1.7],
      toApi: [[-2.4, 6, 0.14], [0.9, 6, 0.14]],
      toFolder: [[-3.2, 7.6, 0.14], [-3.2, 9, 0.3]],
      fromFolder: [[-1.9, 9.4, 0.3], [0.2, 9.4, 0.3], [0.2, 6, 0.3], [0.9, 6, 0.3]],
      toMemory: i => [[1.9, 5, 0.14], [1.9, 2.5, 0.14], [G.sx(i) + 0.4, 2.5, 0.14], [G.sx(i) + 0.4, 1.3, 0.9]],
      toCtl: [[2.9, 5.7, 0.14], [4.35, 5.7, 0.14], [4.35, 4.3, 0.3]],
      toSch: [[2.9, 5.7, 0.14], [6.25, 5.7, 0.14], [6.25, 4.3, 0.3]],
      ctlToWait: i => [[4.35, 4.3, 0.3], [4.35, 6.6, 0.14], [G.wait(i)[0] + 0.8, 7.9, 0.8]],
      toKubelet: (k = 0) => [[2.9, 5.7, 0.14], [nx(k) + 0.4, 5.7, 0.14]],
      toPod: (s, k = 0) => [[nx(k) + 1.5, 5.7, 0.14], [nx(k) + 1.95, 5.7, 0.14], [nx(k) + 1.95, 3.9, 0.14], [px(s, k) + P / 2, 3.9, 0.14], [px(s, k) + P / 2, py(s) + P / 2, 0.7]],
      wait: i => [3.5 + 1.85 * (i % 2), 7.2 - 0.25 * Math.floor(i / 2)],
      addon: [NX + 0.35, 1.5],
      toAddon: s => [[px(s) + P / 2, py(s) + P / 2, 0.7], [px(s) + P / 2, 3.9, 0.14], [NX + 1, 3.9, 0.14], [NX + 1, 2.4, 0.5]],
      column: s => px(s) + (py(s) < 4 ? P + 0.4 : 0.85),
      // D'un pod vers un câble de Service, puis vers un autre pod
      overService: (from, r, to) => [...(from === null ? [[G.gate, YM, 0.4], [G.gate, G.rail(r) + 0.2, 0.3]] : [[px(from) + 0.85, py(from) + P / 2, 0.7], [px(from) + 0.85, py(from) + P, 0.3], [G.column(from), py(from) + P + 0.2, 0.3], [G.column(from), G.rail(r) + 0.2, 0.3]]),
        [G.column(to), G.rail(r) + 0.2, 0.3], [G.column(to), py(to) + P + 0.2, 0.3], [px(to) + 0.85, py(to) + P, 0.4], [px(to) + 0.85, py(to) + P / 2, 0.7]],
      podToPod: (a, b) => [[px(a) + P / 2, py(a) + P / 2, 0.7], [px(a) + P / 2, 6.9, 0.3], [px(b) + P / 2, 6.9, 0.3], [px(b) + P / 2, py(b) + P / 2, 0.7]],
      addonToPod: s => [...G.toAddon(s)].reverse()
    };
    G.gate = G.end(0) - 1.1;
    G.spot = (id, S) => {
      const n = id.slice(id.indexOf(':') + 1), pod = S && S.pods.find(p => id === 'p:' + p.name || id.startsWith('p:' + p.name + ':'));
      if (pod) return [px(pod.slot, pod.node || 0) + P / 2, py(pod.slot) + P / 2, 0.8];
      if (id.startsWith('o:')) return [G.sx(L.obj.get(n) || 0) + 0.4, 1.2, 0.8];
      if (id.startsWith('s:')) return [nx(0) + 2 + L.cols * 1.2, 7, 0.4];
      if (id.startsWith('v:')) { const o = S && S.pods.find(p => p.pvc === n); return [G.vol(o ? o.slot : 0)[0] + 0.7, 2.4, 0.6]; }
      return { cli: [-3, 6, 0.8], api: [1.9, 6, 0.6], etcd: [3.6, 1.2, 0.8], ctl: [4.35, 3.6, 0.6], sch: [6.25, 3.6, 0.6], wait: [5.2, 7.8, 0.6], kubelet: [nx(0) + 0.9, 5.7, 0.6],
        node: [nx(0) + wide / 2, 4.8, 0.5], control: [3.7, 4.8, 0.5], folder: [-3, 9.3, 0.4], left: [-0.6, 6.2, 0.4], addon: [NX + 1, 2.1, 0.8], gate: [G.gate, YM, 0.4], barrier: [nx(0), 7, 0.5] }[id] || [6, 5, 0];
    };
    return G;
  }

  // --- Dessin ---
  function draw(g, film, T) {
    const L = film.plan, G = film.geo, S = film.world, v = (k, d) => film.val(k, T, d), busy = id => film.at(T).busy === id && T < film.total;
    slab(g, 0, 7.6, 'plan de contrôle', 1);
    for (let k = 0; k < S.nodes; k++) slab(g, G.nx(k), G.wide, 'noeud' + (k + 1), v('node:' + k, 1));
    // Câbles de service
    [G.toApi, G.toCtl, G.toSch, G.toKubelet(), [[1.9, 5, 0.14], [1.9, 2.3, 0.14]]].forEach(w => g.line(-60, w, '#5ad1c0', 1.4, 0.24));
    laptop(g);
    if (L.folder) folder(g, L, film, v);
    control(g, L, G, S, v, busy, T);
    for (let k = 0; k < S.nodes; k++) nodeKit(g, L, G, S, k, v, busy, T);
    S.objects.forEach(o => { card(g, L, G, o, v); if (o.kind === 'Service') service(g, L, G, S, o, v); if (o.kind === 'PersistentVolumeClaim') volume(g, L, G, S, o, v); });
    S.objects.filter(o => o.kind === 'NetworkPolicy').forEach(o => wall(g, L, G, S, o, v));
    S.pods.forEach(p => pod(g, L, G, S, p, v));
  }

  function slab(g, x, w, name, o) {
    if (o <= 0.01) return;
    const z = -0.5 - (1 - o) * 2;
    g.box(-200 + x, x, 0, z, w, YM, 0.5, '#171c29', { line: 1.5, o });
    for (let i = 1; i < w; i += 2) g.line(-90, [[x + i, 0, z + 0.51], [x + i, YM, z + 0.51]], '#eef0f5', 0.6, 0.045 * o);
    for (let i = 1; i < YM; i += 2) g.line(-90, [[x, i, z + 0.51], [x + w, i, z + 0.51]], '#eef0f5', 0.6, 0.045 * o);
    g.floor(-89, x + 0.25, YM - 0.15, z + 0.52, name, 12, '#8c94a8', 0.75 * o);
  }

  function laptop(g) {
    const x = -4.6, y = 4.6, lit = g.lit('cli');
    g.box(-5, x, y, 0, 2.2, 3, 0.16, '#3a4152', { id: 'cli' });
    const lines = [0, 1, 2].map(i => {
      const a = iso(x - 0.4, y + 2.6, 1.75 - i * 0.35), b = iso(x - 0.4, y + 2.6 - [1.9, 1.1, 1.5][i], 1.75 - i * 0.35);
      return `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${i ? '#4a5266' : '#5ad1c0'}" stroke-width="2.4" stroke-linecap="round"/>`;
    }).join('');
    g.raw(-6, `<g data-id="cli" class="fs-hit">${g.poly([iso(x, y, 0.16), iso(x, y + 3, 0.16), iso(x - 0.5, y + 3, 2.1), iso(x - 0.5, y, 2.1)], '#0e1118', 1, `stroke="${lit > 0.05 ? '#5ad1c0' : '#5b6478'}" stroke-width="1.4"`)}${lines}</g>`);
    g.tag('cli', [x + 0.4, y + 1.4, 2.7], 'Ton terminal', 'kubectl', 3);
  }

  function folder(g, L, film, v) {
    const x = -4.2, y = 8.6;
    g.box(5, x, y, 0, 2.3, 1.5, 0.14, '#7a6538', { id: 'folder' });
    g.box(5.1, x, y, 0.14, 0.9, 0.18, 0.14, '#7a6538', { id: 'folder' });
    [...L.files].forEach(([name, from], k) => {
      const o = v('f:' + name, from < film.i || from === 0 ? 1 : 0), hot = v('hl:f:' + name, 0);
      if (o > 0.01) g.box(5.2 + k * 0.1, x + 0.3 + (k % 3) * 0.6, y + 0.5 + (k % 2) * 0.3, 0.14 + (1 - o) * 1.4, 0.4, 0.09, 0.66 + 0.25 * hot, hot > 0.1 ? '#e3b765' : '#c9cfdd', { o, id: 'folder' });
    });
    g.tag('folder', [x + 1.1, y + 1.4, -0.35], 'Tes fichiers', '', 6);
  }

  function control(g, L, G, S, v, busy, T) {
    const press = id => busy(id) ? 0.42 + 0.06 * Math.sin(T * 9) : 0.55;
    // L'API : tout passe par elle
    g.box(6.8, 0.75, 4.85, 0, 2.3, 2.3, 0.3, '#1d3c39');
    g.box(6.9, 0.9, 5, 0.3, 2, 2, press('api'), busy('api') ? '#5ad1c0' : '#3d8f84', { id: 'api' });
    g.tag('api', [1.9, 6, 1.6], 'API', 'la porte', 2);
    [['ctl', 3.7, 'Contrôleurs', 'comparent'], ['sch', 5.6, 'Planificateur', 'place']].forEach(([id, x, name, small]) => {
      g.box(x + 3, x - 0.1, 2.9, 0, 1.5, 1.5, 0.2, '#232a3b');
      g.box(x + 3.1, x, 3, 0.2, 1.3, 1.3, press(id), busy(id) ? '#e3b765' : '#7a6a45', { id });
      g.tag(id, [x + 0.65, 3.6, 1.45], name, small, 5);
    });
    // La mémoire : les fiches y sont rangées debout
    g.box(1.5, 0.5, 0.5, 0, 6.7, 1.5, 0.3, '#232a3b', { id: 'etcd' });
    g.tag('etcd', [6.9, 0.7, 0.85], 'Mémoire du cluster', 'etcd', S.objects.length ? 8 : 4);
    // La salle d'attente des pods sans nœud
    g.line(-58, [[3.4, 7, 0.02], [7.2, 7, 0.02], [7.2, 9, 0.02], [3.4, 9, 0.02], [3.4, 7, 0.02]], '#8c94a8', 1.2, 0.55, '5 5');
    g.floor(-57, 3.6, 7.5, 0.02, 'pods sans nœud', 10, '#8c94a8', 0.75);
  }

  function nodeKit(g, L, G, S, k, v, busy, T) {
    const x = G.nx(k), o = v('node:' + k, 1), info = S.node, first = k === 0;
    g.box(x + 6.6, x + 0.4, 5, 0, 1.1, 1.4, busy('kubelet') ? 0.5 + 0.06 * Math.sin(T * 9) : 0.62, busy('kubelet') ? '#5b9cf5' : '#3d5f8f', { id: 'kubelet', o });
    if (first) g.tag('kubelet', [x + 0.95, 5.7, 1.35], 'kubelet', 'agent', 5);
    if (first) L.addons.slice(0, 1).forEach(a => {
      const [ax, ay] = G.addon;
      g.box(ax + ay + 1.2, ax, ay, 0, 1.4, 1.4, 0.18, '#232a3b');
      g.box(ax + ay + 1.3, ax + 0.15, ay + 0.15, 0.18, 1.1, 1.1, 0.8, '#7f8ca8', { id: 'addon' });
      g.tag('addon', [ax + 0.7, ay + 0.7, 1.7], ADDONS[a][0], ADDONS[a][1], 4);
    });
    if (first && L.zones) L.spaces.forEach((n, i) => {
      const t = v('ns:' + n, S.spaces.includes(n) ? 1 : 0), [at, w] = L.zones[i], x0 = G.px(at) - 0.25, x1 = G.px(at + w - 1) + P + 0.25;
      if (t < 0.01) return;
      g.line(-56, [[x0, 3.6, 0.02], [x1, 3.6, 0.02], [x1, 7, 0.02], [x0, 7, 0.02], [x0, 3.6, 0.02]], '#e3b765', 1.6, 0.8 * t);
      g.floor(-55, x0 + 0.1, 7.45, 0.02, n, 11, '#e3b765', t);
    });
    // Barrière : cordon (rien n'entre) ou taint (seulement ceux qui la tolèrent)
    if (!first) return;
    const bar = v('barrier', info.cordon || info.taint ? 1 : 0), why = info.taint || info.wasTaint ? 'taint ' + (info.taint || info.wasTaint) : 'nœud fermé';
    if (bar > 0.01) {
      g.glass(x - 0.2, [[x + 0.05, 0.2, 0], [x + 0.05, YM - 0.2, 0], [x + 0.05, YM - 0.2, 1.6 * bar], [x + 0.05, 0.2, 1.6 * bar]], '#ea6b6f', 'barrier', bar);
      g.tag('barrier', [x, 8.6, 1.9], why, '', 1);
    }
    const lab = v('nodelabel', (info.labels || []).length ? 1 : 0), text = (info.labels || [])[0];
    if (lab > 0.01 && text) { g.box(x + 9.4, x + 0.4, 8.2, 0, 0.12, 0.9, 0.9 * lab, '#e3b765', { o: lab, id: 'node' }); g.tag('node', [x + 0.6, 8.6, 1.5], text, 'étiquette', 2); }
  }

  // Une fiche : un objet de l'API, debout dans la mémoire
  function card(g, L, G, o, v) {
    const id = 'o:' + key(o), a = v(id, o.base);
    if (a <= 0.01) return;
    const x = G.sx(L.obj.get(key(o)) ?? 0), z = 0.3 + (1 - a) * 1.8, color = KINDS[o.kind] || '#8c94a8', now = v('rev:' + key(o), 1) > 0.5 || !o.was ? o : { ...o, ...o.was };
    g.box(3 + x * 0.01, x, 1.1, z, 0.85, 0.14, 1.15, tint(color, 0.62), { o: a, id });
    // Quelques lignes d'écriture sur la face avant
    [0.9, 0.68, 0.46].forEach((h, i) => g.line(3.005 + x * 0.01, [[x + 0.14, 1.25, z + h], [x + 0.14 + [0.55, 0.38, 0.48][i], 1.25, z + h]], tint(color, 1.5), 1.6, 0.8 * a));
    g.tag(id, [x + 0.42, 1.1, 1.75 + 0.35 * ((L.obj.get(key(o)) || 0) % 2)], o.name, (SHORT[o.kind] || o.kind) + detail(o.kind === 'PersistentVolumeClaim' && v('v:' + o.name, 1) < 0.5 ? { ...now, status: 'Pending' } : now), 4 + (L.obj.get(key(o)) || 0) * 0.01);
  }
  const detail = o => o.replicas !== undefined ? ' ×' + o.replicas : o.kind === 'NetworkPolicy' ? (o.deny ? ' refuser' : ' autoriser') : o.hard ? ` ${o.used || 0}/${o.hard}` : o.kind === 'PersistentVolumeClaim' ? (o.status === 'Bound' ? ' lié' : ' en attente') : '';

  // Un Service : une adresse stable, reliée aux pods prêts qui portent la bonne étiquette
  function service(g, L, G, S, o, v) {
    const a = v('o:' + key(o), o.base);
    if (a <= 0.01) return;
    const i = S.objects.filter(x => x.kind === 'Service').indexOf(o), y = G.rail(i), x0 = G.nx(0) + 2.1, x1 = mix(x0, G.end(0) - 0.4, a), id = 's:' + o.name, color = '#5ad1c0';
    g.box(30 + i, x0, y, 0, x1 - x0, 0.4, 0.16, o.type === 'Headless' ? '#3a4152' : tint(color, 0.5), { id, o: a });
    g.floor(31 + i, x0 + 0.2, y + 0.32, 0.17, 'service ' + o.name + (o.type === 'Headless' ? ' (sans adresse)' : ''), 10, tint(color, 1.5), a);
    g.tag(id, [x1 - 0.8, y + 0.2, 0.7], o.name, 'Service', 99);
    S.pods.filter(p => matches(o.sel, p)).forEach(p => {
      const t = a * v('p:' + p.name + ':rd', p.isReady ? 1 : 0) * v('p:' + p.name + ':vis', p.base) * (v('p:' + p.name + ':at', p.placed) > 0.95 ? 1 : 0), c = G.column(p.slot);
      g.cable(29, [[c, y + 0.1, 0.2], [c, G.py(p.slot) + P + 0.2, 0.2], [G.px(p.slot) + 0.85, G.py(p.slot) + P, 0.25]], color, 4, t, a);
    });
    if (o.type === 'NodePort') {
      const x = G.gate, open = v('gate', 1) * a, port = v('rev:' + key(o), 1) > 0.5 || !o.was ? o.nodePort : o.was.nodePort;
      g.cable(32, [[x, YM, 0.4], [x, y + 0.2, 0.3]], '#2fa598', 9, open);
      g.box(33, x - 0.4, YM - 0.35, 0, 0.8, 0.5, 0.85 * open, '#2fa598', { id: 'gate', o: open });
      if (open > 0.5) g.tag('gate', [x, YM + 0.7, 0.2], 'Port ' + port, 'du nœud', 2);
    }
  }

  // Le disque attribué à une demande de stockage
  function volume(g, L, G, S, o, v) {
    const id = 'v:' + o.name, a = v(id, o.status === 'Bound' ? o.base : 0);
    if (a <= 0.01) return;
    const users = S.pods.filter(p => p.pvc === o.name), s = users.length ? users[0].slot : 0, [x, y] = G.vol(s), z = (1 - a) * 1.6;
    g.box(x + y + 1.3, x, y, z, 1.4, 1.1, 0.6, '#b98a3a', { o: a, id });
    g.box(x + y + 1.31, x + 0.12, y + 0.12, z + 0.6, 1.16, 0.86, 0.1, '#d9a441', { o: a, id });
    const full = v(id + ':file', 1);
    if (full > 0.01) g.box(x + y + 1.32, x + 0.5, y + 0.5, z + 0.7, 0.36, 0.09, 0.5 * full, '#eef0f5', { o: a * full, id });
    g.tag(id, [x + 0.7, y + 0.5, 1.6], o.name, 'disque ' + (o.size || ''), 5);
    users.forEach(p => { const t = a * v('p:' + p.name + ':pvc', RUNS(p) ? 1 : 0.35) * v('p:' + p.name + ':vis', p.base), px = G.px(p.slot) + P / 2; g.cable(-9, [[x + 0.7, y + 1.1, 0.16], [px, 3.4, 0.16], [px, G.py(p.slot), 0.3]], '#c69a45', 4, t); });
  }

  // Une règle réseau : un écran devant les pods visés
  function wall(g, L, G, S, o, v) {
    const a = v('o:' + key(o), o.base);
    if (a <= 0.01) return;
    S.pods.filter(p => o.deny ? p.base && !/client|intrus/.test(p.name) : matches(o.sel, p)).forEach(p => {
      const x = G.px(p.slot) - 0.2, y = G.py(p.slot) + P + 0.25, [x0, x1] = o.deny ? [x, x + P + 0.4] : [x + 0.65, x + 1.45], color = o.deny ? '#ea6b6f' : '#76d275';
      g.glass(27 + (o.deny ? 0 : 0.5), [[x0, y, 0], [x1, y, 0], [x1, y, 1.5 * a], [x0, y, 1.5 * a]], color, 'o:' + key(o), a);
    });
  }

  function pod(g, L, G, S, p, v) {
    const k = 'p:' + p.name, a = v(k + ':vis', p.base);
    if (a <= 0.01) return;
    const at = v(k + ':at', p.placed), w = G.wait(p.waitSlot || 0), to = [G.px(p.slot, p.node || 0), G.py(p.slot)], x = mix(w[0], to[0], at), y = mix(w[1], to[1], at), z = Math.sin(at * Math.PI) * 1.6;
    const d = at > 0.02 && at < 0.98 ? 200 : x + y + P, run = v(k + ':run', RUNS(p) ? 1 : 0), rd = v(k + ':rd', p.isReady ? 1 : 0), bad = v(k + ':bad', BAD[p.status] ? 1 : 0), done = v(k + ':done', p.status === 'Completed' ? 1 : 0), ini = v(k + ':ini', p.status === 'Init' ? 1 : 0);
    const tone = bad > 0.5 ? '#ea6b6f' : rd > 0.5 ? '#5ad1c0' : at < 0.5 || done > 0.5 ? '#8c94a8' : '#e3b765', hit = s => ({ id: s ? k + ':' + s : k });
    g.box(d - 0.5, x, y, z, P, P, 0.14, p.secure ? '#596174' : tint(tone, 0.55), { o: a * (0.55 + 0.45 * at), ...hit() });
    const h = z + 0.14 + H;
    g.glass(d - 0.3, [[x, y, z + 0.14], [x + P, y, z + 0.14], [x + P, y, h], [x, y, h]], tone, k, a);
    g.glass(d - 0.29, [[x, y, z + 0.14], [x, y + P, z + 0.14], [x, y + P, h], [x, y, h]], tone, k, a);
    const cs = p.containers || ['c'], size = cs.length > 1 ? 0.56 : 0.76;
    if (p.init && ini > 0.01) g.box(d - 0.1, x + 0.2, y + 0.2, z + 0.14, 0.5, 0.5, 0.5 * ini, '#e3b765', { o: a, ...hit('init') });
    cs.forEach((c, i) => {
      const cx = x + (cs.length > 1 ? 0.24 + 0.68 * i : 0.47), color = run > 0.5 ? imageColor(p.image) : bad > 0.5 ? '#6e3a40' : '#39404f';
      g.box(d + 0.01 * i, cx, y + 0.5, z + 0.14, size, size, 0.14 + (size - 0.1) * run, i ? '#5b9cf5' : color, { o: a * (0.35 + 0.65 * Math.max(run, at)), ...hit('c' + i), cls: run > 0.95 ? 'fs-alive' : '' });
    });
    (p.env || []).forEach((e, i) => { const t = v(k + ':env', at) * a; if (t > 0.01) g.box(d - 0.2, x + 1.15, y + 0.12 + 0.4 * i, z + 0.14 + (1 - t) * 1.4, 0.42, 0.34, 0.12, KINDS[e.split('/')[0]], { o: t, ...hit('env') }); });
    g.glass(d + 0.5, [[x + P, y, z + 0.14], [x + P, y + P, z + 0.14], [x + P, y + P, h], [x + P, y, h]], tone, k, a);
    g.glass(d + 0.51, [[x, y + P, z + 0.14], [x + P, y + P, z + 0.14], [x + P, y + P, h], [x, y + P, h]], tone, k, a);
    const q = iso(x + P, y, h + 0.2), lamp = bad > 0.5 ? '#ea6b6f' : rd > 0.5 ? '#76d275' : done > 0.5 || at < 0.5 ? '#8c94a8' : '#e3b765';
    g.raw(d + 0.6, `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="6" fill="${lamp}" fill-opacity="${a.toFixed(2)}" data-id="${k}" class="fs-hit"/>`);
    const small = bad > 0.5 ? BAD[p.status] || 'en erreur' : done > 0.5 ? 'terminé' : at < 0.5 ? 'en attente' : ini > 0.5 ? 'préparation' : rd > 0.5 ? 'prêt' : run > 0.5 ? 'pas prêt' : 'démarre';
    g.tag(k, [x + P / 2, y + P / 2, h + 0.55], label(p.name), small, bad > 0.5 ? 0.5 : p.owner ? 1.5 : 1);
  }

  function view(film) {
    const L = film.plan, G = film.geo, x1 = G.end(film.world.nodes - 1), pts = [iso(-5.1, L.folder ? 10.2 : 7.6), iso(-5.1, 4.6, 3), iso(0, 0, 1), iso(3, 0, 2.2), iso(x1, 0, 1.4), iso(x1, YM, -0.5), iso(0, YM, -0.5)];
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { min: [Math.min(...xs) - 16, Math.min(...ys) - 10], max: [Math.max(...xs) + 16, Math.max(...ys) + 14] };
  }

  return { parse, chain, tokens, matches, plan, geometry, draw, view, key, label, isReady, RUNS, BAD, KINDS, SHORT, ADDONS };
})();
