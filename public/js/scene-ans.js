// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LE DÉCOR ANSIBLE
// À gauche, ton projet (les vrais fichiers) et le fichier ouvert. Au centre, Ansible, qui tourne sur ton poste.
// Au fond, les machines, rangées par groupe : chaque étagère montre ce qui est vraiment posé dessus.
// Ansible y envoie un module par SSH, le module agit, répond, puis s'efface : rien ne reste installé.
// Devant, le tableau : une ligne par tâche et une colonne par machine, ou le détail d'un calcul.
// L'état d'une étape est décrit en tête de scene-ans-sim.js. Les films sont dans scene-ans-films.js.
// Dépend de scene3d.js, scene-ans-text.js et scene-ans-sim.js.
// ==========================================================================

const AnsWorld = (() => {
  const { iso, mix, clamp, slab, wall, quad, laptop, along, ease } = Scene3d;
  const Sim = AnsSim, POSTE = Sim.POSTE;
  const RH = 0.36, CH = 0.187, MAXC = 46, MAXR = 13, YP = 7.2, YB = 13.5, XB = 7.2;
  const near = (x, y) => x + y;
  const TONE = { ok: '#76d275', changed: '#f3d08a', skipped: '#8c94a8', failed: '#ea8f8f', unreachable: '#ea8f8f', '+': '#76d275', '-': '#ea8f8f', bad: '#ea8f8f', dim: '#8c94a8', key: '#f3d08a', '': '#dfe3ec' };
  const CELL = { ok: ['#2f6b4a', 'ok'], changed: ['#8a6d33', 'changed'], skipped: ['#3a4152', 'skip'], failed: ['#7d4448', 'échec'], unreachable: ['#7d4448', 'absente'] };
  const cut = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  const label = h => (h === POSTE ? 'ton poste' : h);
  // Le squelette d'un rôle contient des fichiers vides de sens ici : on ne montre que ceux qui servent
  const NOISE = /README|\/tests\/|\/(vars|handlers)\/main\.yml$/;

  // --- Tout ce qui peut apparaître ou disparaître : clé → détail ---
  function facts(S) {
    const F = new Map();
    Object.entries(S.files).forEach(([p, t]) => { if (!NOISE.test(p)) F.set('fi:' + p, { p, t }); });
    Object.keys(S.vault || {}).forEach(p => F.set('lk:' + p, { p }));
    Object.keys(S.coll || {}).forEach(n => F.set('co:' + n, { n, v: S.coll[n] }));
    let I = null;
    try { I = Sim.inventory(S, Sim.config(S).inventory || (S.files['hotes.yml'] ? 'hotes.yml' : undefined)); } catch (e) { /* inventaire illisible : aucune machine à ajouter */ }
    Object.keys(I ? I.hosts : {}).forEach(h => { if (!S.m[h]) F.set('vm:' + h, { h, ghost: true }); });
    Object.entries(S.m).forEach(([h, M]) => {
      Object.entries(M.fs).forEach(([p, e]) => F.set(`on:${h}:${p}`, { h, n: p, c: e.c, d: e.d, mode: e.mode, own: e.own, kind: e.d ? 'dossier' : 'fichier' }));
      M.pk.forEach(n => F.set(`on:${h}:pk/${n}`, { h, n, kind: 'paquet' }));
      M.gr.forEach(g => { if (!M.us.some(u => u.n === g.n)) F.set(`on:${h}:gr/${g.n}`, { h, n: g.n, kind: 'groupe' }); });
      M.us.forEach(u => F.set(`on:${h}:us/${u.n}`, { h, n: u.n, kind: 'compte', g: u.g.join(', ') }));
    });
    return F;
  }
  const hostOf = k => k.split(':')[1];

  // --- Le plan de la leçon : quelles machines sont en jeu ---
  function plan(lesson) {
    const n = Number(lesson.id.split('-')[1]), L = { id: lesson.id, n, lesson, hosts: [] };
    const add = h => { if (!L.hosts.includes(h)) L.hosts.push(h); };
    lesson.steps.forEach((s, i) => { if (s.cmd) Sim.run(s.cmd, i ? lesson.steps[i - 1].state : lesson.steps[0].state.was).acts.forEach(a => touched(a).forEach(add)); });
    L.reg = n === 22;                                           // la leçon des collections montre Galaxy
    if (!L.hosts.length) (L.reg ? [POSTE] : Sim.MACHINES).forEach(add);
    L.tools = n === 18;                                         // seule leçon où les paquets installés comptent
    return L;
  }
  // Les machines qu'une action concerne
  function touched(a) {
    if (a.k === 'adhoc') return a.hosts;
    if (a.k === 'play') return [...new Set((a.map || []).flatMap(p => p.hosts))];
    if (a.k === 'ssh') return a.bad ? [] : [a.to];
    if (/^(cat|rm|edit|write|touch|ls)$/.test(a.k) && /^\//.test(a.p || '')) return [a.h];
    if (a.k === 'id') return [a.h];
    return a.k === 'inv' ? Object.keys(a.I.hosts) : [];
  }

  // --- La géométrie d'un film ---
  function geometry(L, S, acts) {
    const G = { L, cli: [1.4, 10.9] }, order = [POSTE, 'web1', 'web2', 'web3', 'db1'];
    G.hosts = [...new Set([...L.hosts, ...acts.flatMap(touched), ...[...S.keys].filter(k => k.startsWith('vm:')).map(hostOf)])].sort((a, b) => (order.indexOf(a) + 9) % 9 - (order.indexOf(b) + 9) % 9);
    G.many = G.hosts.length > 1;
    const n = G.hosts.length;
    G.rw = n === 1 ? 7 : n === 2 ? 5.8 : n === 3 ? 5.2 : 4.6;
    G.fit = Math.floor((G.rw - 0.55) / CH);
    G.x0 = n === 1 ? 8 : n === 2 ? 6 : 3.8;
    const on = h => [...S.keys].filter(k => k.startsWith(`on:${h}:`) && (L.tools || k !== `on:${h}:pk/tree`)).sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
    const rank = k => (/:pk\//.test(k) ? 1 : /:gr\//.test(k) ? 2 : /:us\//.test(k) ? 3 : 0);
    G.things = on;
    G.rows = Math.max(3, ...G.hosts.map(h => on(h).length));
    G.tall = G.rows <= 4;
    G.dh = G.tall ? 0.88 : 0.52;
    G.top = 0.24 + G.rows * G.dh + 0.62;
    G.rack = h => [G.x0 + Math.max(0, G.hosts.indexOf(h)) * (G.rw + 0.7), -1.2];
    G.row = k => { const h = hostOf(k), [x, y] = G.rack(h), i = Math.max(0, on(h).indexOf(k)); return [x, y, 0.2 + (G.rows - 1 - i) * G.dh]; };
    G.code = [0, 6, 9.4, 4.2];
    G.core = [11.2, 6.2, 3.2, 2.6];
    G.reg = [16.8, -2.4, 4.6, 2.6];
    G.coll = [15.2, 6.4, 0];
    const fi = [...S.keys].filter(k => k.startsWith('fi:')).sort((a, b) => fileRank(a) - fileRank(b) || (a < b ? -1 : 1));
    G.fi = fi;
    G.gap = Math.min(1.5, 8.6 / Math.max(1, fi.length));
    G.file = k => [0.5 + Math.max(0, fi.indexOf(k)) * G.gap, 8.9, 0];
    G.spot = id => {
      const [k, h] = id.split(':');
      if (k === 'fi' || k === 'lk') { const q = G.file('fi:' + id.slice(3)); return [q[0] + 0.5, q[1], 0.7]; }
      if (k === 'vm') { const [x, y] = G.rack(h); return [x + G.rw / 2, y + 1.5, G.top * 0.55]; }
      if (k === 'on') { const q = G.row(id); return [q[0] + G.rw / 2, q[1] + 1.5, q[2] + 0.3]; }
      if (k === 'co') return [G.coll[0] + 1, G.coll[1] + 0.6, 0.6];
      const all = [G.x0 + (G.hosts.length * (G.rw + 0.7) - 0.7) / 2, 0.3, G.top * 0.5];
      return { cli: [2.6, 12.4, 1], core: [12.8, 7.5, 0.8], code: [4.4, YP, 2.4], board: [11, YB, 2.2], all, reg: [G.reg[0] + 2.2, G.reg[1] + 1.2, 0.8], mid: [mix(12.8, all[0], 0.5), 3.6, 1], left: [8.6, 8.6, 1.4] }[id] || [11, 6, 0.6];
    };
    return G;
  }
  const fileRank = k => (/^fi:[^/]*\.yml$/.test(k) ? (k === 'fi:site.yml' ? 0 : 1) : /\//.test(k) ? 2 : /inventaire/.test(k) ? 3 : 4);

  // --- Le monde d'un film ---
  function world(L, before, snaps, after) {
    const all = [before, ...snaps, after], S = { L, before, after, keys: new Set(), data: new Map() }, F = all.map(facts), end = F[F.length - 1];
    F.forEach(f => f.forEach((d, k) => { S.keys.add(k); if (!S.data.has(k)) S.data.set(k, { was: d, now: d }); S.data.get(k).now = d; }));
    end.forEach((d, k) => { S.data.get(k).now = d; });
    S.has = k => end.has(k);
    S.had = k => F[0].has(k);
    return S;
  }
  // Un objet présent avant et après a-t-il changé ?
  const altered = (a, b) => ['c', 't', 'mode', 'g', 'v'].some(x => a[x] !== b[x]);

  // --- Dessin ---
  const fade = (g, depth, pts, fill, o, edge, w = 1.3, attr = '') => g.raw(depth, `<g ${attr} opacity="${o.toFixed(2)}">${g.poly(pts, fill, 0.96, `stroke="${edge}" stroke-width="${w}" stroke-linejoin="round"`)}</g>`);
  const panelSize = p => ({ w: Math.max(5.6, Math.max(p.title.length, ...p.rows.map(r => r.t.length)) * CH + 0.5), n: Math.min(MAXR, p.rows.length) });

  // Une étiquette qui tomberait sur le tableau affiché est masquée
  function veiled(film, v, at) {
    const [px, py] = iso(...at);
    return film.boards.some((b, n) => {
      if (v('bd:' + n, 0) < 0.3) return false;
      const { w, h } = boardSize(b), a = iso(XB, YB, 0), c = iso(XB + w, YB, 0), t = (px - a[0]) / (c[0] - a[0]), low = mix(a[1], c[1], clamp(t, 0, 1));
      return t > -0.25 && t < 1.15 && py > low - (a[1] - iso(XB, YB, h + 0.35)[1]) - 70 && py < low + 14;
    });
  }
  function files(g, G, film, v) {
    const S = film.world;
    slab(g, -200, ...G.code, 'ton projet', '#171c29', 'code');
    G.fi.forEach((k, i) => {
      const o = v(k, S.has(k) ? 1 : 0), [x, y] = G.file(k), d = S.data.get(k).now, on = film.panels.some((p, n) => p.key === k && v('pnl:' + n, n ? 0 : 1) > 0.5), rev = v('rev:' + k, 1), lock = v('lk:' + d.p, S.has('lk:' + d.p) ? 1 : 0);
      if (o <= 0.01) return;
      const c = lock > 0.5 ? '#5a4a7d' : on ? '#2f6f68' : /cfg|inventaire|hotes|pass/.test(k) ? '#3a4152' : '#3a4a6b';
      g.box(near(x, y) + 2, x, y, (1 - o) * 1.2, Math.min(1, G.gap - 0.25), 0.16, 1.05, rev < 1 && rev > 0 ? '#e3b765' : c, { o, id: k });
      [0.72, 0.5, 0.28].forEach((z, n) => g.line(near(x, y) + 2.1, [[x + 0.14, y + 0.17, z + (1 - o) * 1.2], [x + [0.62, 0.42, 0.55][n] * Math.min(1, G.gap - 0.3), y + 0.17, z + (1 - o) * 1.2]], '#c9cfdd', 1.4, 0.6 * o));
      const at = [x + 0.5, y + 0.5, i % 2 ? -0.5 : -0.05];
      if (o > 0.3) g.tag(k, at, d.p, lock > 0.5 ? 'chiffré' : '', veiled(film, v, at) ? 99 : on ? 1.8 : 2.4 + i * 0.05);
    });
    film.panels.forEach((p, n) => {
      const o = v('pnl:' + n, n ? 0 : 1);
      if (o <= 0.01) return;
      const { w, n: rows } = panelSize(p), h = rows * RH + 0.72, x = 0.4, D = near(x, YP), lit = g.lit('panel'), sc = v('sc:' + n, 0);
      fade(g, D, quad(x, YP, 0.12, w, h), '#0f131c', o, lit > 0.05 ? '#5ad1c0' : '#4d5872', lit > 0.05 ? 2 : 1.3, g.attr('panel'));
      fade(g, D + 0.01, quad(x, YP, 0.12 + h - 0.42, w, 0.42), p.far ? '#2b2750' : '#1d2536', o, '#1d2536');
      wall(g, D + 0.02, x + 0.16, YP, 0.12 + h - 0.31, p.title, '#c9cfdd', o, null, 10);
      p.rows.forEach((r, i) => {
        const at = i - sc, edge = Math.min(1, at + 1, rows - at);
        if (edge <= 0.02) return;
        const z = 0.12 + h - 0.72 - at * RH, hl = v(`cl:${n}/${r.i}`, 0), a = o * edge;
        if (hl > 0.02) g.raw(D + 0.03, g.poly(quad(x + 0.06, YP, z - 0.09, w - 0.12, RH), '#5ad1c0', 0.22 * hl * a));
        if (p.fresh && p.fresh.includes(r.i)) g.raw(D + 0.03, g.poly(quad(x + 0.06, YP, z - 0.09, w - 0.12, RH), '#e3b765', 0.2 * a));
        wall(g, D + 0.04 + i * 0.001, x + 0.18, YP, z, r.t, /^\s*#/.test(r.t) ? '#8c94a8' : hl > 0.4 ? '#ffffff' : /^\s*- (name|hosts):|^\[|^\S[^=]*:$/.test(r.t) ? '#8fe6da' : '#dfe3ec', a);
      });
      if (p.rows.length > rows) { // la barre de défilement
        const H = rows * RH, a = rows / p.rows.length, z = 0.24 + H * (1 - a) * (1 - sc / (p.rows.length - rows));
        g.raw(D + 0.05, g.poly(quad(x + w - 0.16, YP, z, 0.07, H * a), '#5b6478', 0.9 * o));
      }
    });
  }

  function mats(g, G, S) {
    const D = -330, end = G.hosts.length, X = (i, d) => G.x0 + i * (G.rw + 0.7) + d;
    if (G.hosts.includes(POSTE)) { const i = G.hosts.indexOf(POSTE); slab(g, D + 5, X(i, -0.3), -2, G.rw + 0.6, 3.4, 'ton poste', '#1a2233', 'vm:' + POSTE); }
    let I = null;
    try { I = Sim.inventory(S.after, Sim.config(S.after).inventory || (S.after.files['hotes.yml'] ? 'hotes.yml' : undefined)); } catch (e) { /* inventaire illisible */ }
    const far = G.hosts.filter(h => h !== POSTE), groups = I ? Object.keys(I.groups).filter(n => I.groups[n].hosts.length && n !== 'all') : [], used = [];
    groups.forEach(n => {
      const at = I.groups[n].hosts.map(h => G.hosts.indexOf(h)).filter(i => i >= 0 && !used.includes(i)).sort((a, b) => a - b);
      if (!at.length || at[at.length - 1] - at[0] !== at.length - 1) return;
      used.push(...at);
      slab(g, D + 6 + at[0], X(at[0], -0.3), -2, at.length * (G.rw + 0.7) - 0.1, 3.4, n === 'ungrouped' ? 'sans groupe' : 'groupe ' + n, '#1a2233', 'gp:' + n);
    });
    const rest = far.map(h => G.hosts.indexOf(h)).filter(i => !used.includes(i));
    rest.forEach(i => slab(g, D + 6 + i, X(i, -0.3), -2, G.rw + 0.6, 3.4, 'hors inventaire', '#1a2233', null));
    // Un groupe de groupes entoure les autres
    const big = I ? Object.keys(I.groups).find(n => n !== 'all' && I.groups[n].kids.length) : null;
    if (big && far.length > 1) { const f = G.hosts.indexOf(far[0]); g.floor(D + 2, X(f, -0.2), 2.05, -0.3, `groupe ${big} : ${I.groups[big].kids.join(' + ')}`, 11, '#8c94a8', 0.9); g.line(D + 1, [[X(f, -0.45), -2.2, -0.5], [X(f, -0.45), 2.3, -0.5], [X(end - 1, G.rw + 0.45), 2.3, -0.5], [X(end - 1, G.rw + 0.45), -2.2, -0.5]], '#4a5a7d', 1.4, 0.9, '6 5'); }
  }

  function machines(g, G, film, v, T) {
    const S = film.world;
    mats(g, G, S);
    G.hosts.forEach((h, n) => {
      const id = 'vm:' + h, ghost = !S.after.m[h], [x, y] = G.rack(h), D = -260 + n * 6, up = ghost ? v(id, S.has(id) || !S.keys.has(id) ? 1 : 0) : 1, busy = v('busy:' + h, 0), f = y + 1.4, bad = v('cut:' + h, 0);
      if (up <= 0.02) return;
      if (ghost) { // annoncée dans l'inventaire, introuvable sur le réseau
        const e = [[x, f, 0], [x + G.rw, f, 0], [x + G.rw, f, G.top], [x, f, G.top], [x, f, 0]];
        g.line(D, e, bad > 0.4 ? '#ea8f8f' : '#5b6478', 1.6, up, '7 6'); g.line(D, [[x, f, G.top], [x, y, G.top], [x + G.rw, y, G.top], [x + G.rw, f, G.top]], '#5b6478', 1.2, 0.8 * up, '7 6');
        wall(g, D + 1, x + 0.3, f, G.top / 2, 'introuvable', '#8c94a8', up, null, 13);
        g.tag(id, [x + G.rw / 2, y, G.top + 0.5], h, 'aucune machine', 1.3);
        return;
      }
      g.box(D, x, y, 0, G.rw, 1.4, G.top, busy > 0.3 ? '#3a4a6b' : '#2a3347', { id });
      wall(g, D + 0.4, x + 0.24, f + 0.01, G.top - 0.4, label(h), '#ffffff', 1, null, 13, true);
      // Le voyant : la réponse de la dernière tâche
      Object.keys(CELL).forEach(st => {
        const o = v(`led:${h}:${st}`, 0);
        if (o <= 0.02) return;
        const w = CELL[st][1].length * CH * 1.05 + 0.3;
        fade(g, D + 0.5, quad(x + G.rw - w - 0.2, f + 0.01, G.top - 0.52, w, 0.4), CELL[st][0], o, TONE[st], 1.2);
        wall(g, D + 0.51, x + G.rw - w - 0.05, f + 0.02, G.top - 0.39, CELL[st][1], '#ffffff', o);
      });
      for (let i = 0; i < G.rows; i++) fade(g, D + 0.5, quad(x + 0.14, f, 0.2 + i * G.dh, G.rw - 0.28, G.dh - 0.1), '#10151f', 0.9, '#28324a', 0.8, g.attr(id));
      G.things(h).forEach((k, i) => {
        const o = v(k, S.has(k) ? 1 : 0), q = S.data.get(k), rev = v('rev:' + k, 1), d = rev >= 0.5 ? q.now : q.was, z = G.row(k)[2], pull = (1 - o) * 1.8;
        if (o <= 0.02) return;
        const c = v('look:' + k, 0) > 0.3 ? '#3f6f9a' : rev > 0 && rev < 1 ? '#8a6d33' : d.kind === 'dossier' ? '#3f4b66' : d.kind === 'paquet' ? '#8a6d33' : /compte|groupe/.test(d.kind) ? '#7a4a68' : '#2f6f68';
        g.box(D + 1 + i * 0.01 + (pull > 0.05 ? 3 : 0), x + 0.14, f + pull - 0.1, z, G.rw - 0.28, 0.2, G.dh - 0.1, c, { o: Math.min(1, o * 1.6), id: k });
        const w = D + 1.004 + i * 0.01 + (pull > 0.05 ? 3 : 0), fy = f + 0.11 + pull, first = d.kind === 'fichier' ? cut((d.c || '').split('\n').filter(Boolean).join(' / ') || 'vide', G.fit) : d.kind === 'compte' ? 'compte' + (d.g ? ', groupe ' + d.g : '') : d.kind === 'dossier' ? 'dossier' : d.kind;
        wall(g, w, x + 0.28, fy, z + (G.tall ? 0.48 : 0.13), cut(d.kind === 'dossier' ? d.n + '/' : d.n, G.fit), '#ffffff', o, null, 11);
        if (G.tall) wall(g, w, x + 0.28, fy, z + 0.12, first, '#dfe3ec', o * 0.8, null, 10);
        g.tag(k, [x + G.rw / 2, f + 0.2 + pull, z + 0.25], cut(d.n, 26), '', 99);
      });
      g.tag(id, [x + G.rw / 2, y, G.top + 0.5], h === POSTE ? 'localhost' : h, h === POSTE ? 'ton poste' : 'en SSH', 1.3 + n * 0.01);
      // Le module en visite : il arrive, travaille, puis disparaît
      film.jobs.filter(j => j.h === h && T >= j.t0 && T < j.t1).forEach(j => {
        const r = (T - j.t0) / (j.t1 - j.t0), go = Math.min(1, r / 0.34), p = along([[12.8, 6.4, 1.5], [x + G.rw / 2, 3.6, 2.2], [x + G.rw / 2, f + 0.6, 0.02]], ease(go)), o = r > 0.86 ? (1 - r) / 0.14 : 1, w = Math.max(1.5, j.m.length * CH * 1.1 + 0.35);
        g.box(640, p[0] - w / 2, p[1] - 0.45, p[2], w, 0.9, 0.62, '#4b4580', { o });
        wall(g, 640.1, p[0] - w / 2 + 0.16, p[1] + 0.46, p[2] + 0.22, j.m, '#ffffff', o, null, 11, true);
        if (go >= 1 && r < 0.86) [0, 1, 2].forEach(i => { const c = iso(p[0] - 0.3 + i * 0.3, p[1], 0.95); g.raw(640.2, `<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="3" fill="${Math.floor(r * 26) % 3 === i ? '#5ad1c0' : '#6b659c'}"/>`); });
      });
    });
  }

  function engine(g, G, film, v) {
    const S = film.world, [x, y, w, l] = G.core, D = near(x, y) + 2, work = v('work', 0);
    g.box(D, x, y, 0, w, l, 1.35, '#4b4580', { id: 'core' });
    wall(g, D + 0.01, x + 0.3, y + l + 0.01, 0.8, 'ansible', '#ffffff', 1, null, 13.5, true);
    [0, 1, 2, 3, 4].forEach(n => { const p = iso(x + 0.45 + n * 0.42, y + l + 0.01, 0.36); g.raw(D + 0.02, `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.4" fill="${work > 0 && work < 1 && Math.floor(work * 22) % 5 === n ? '#5ad1c0' : '#6b659c'}"/>`); });
    g.tag('core', [x + w / 2, y, 1.8], 'Ansible', 'sur ton poste', 2.6);
    [...S.keys].filter(k => k.startsWith('co:')).forEach((k, i) => {
      const o = v(k, S.has(k) ? 1 : 0), fly = v('get:' + k, 1), [a, b] = [G.coll[0], G.coll[1] + i * 1.3], from = [G.reg[0] + 1.4, G.reg[1] + 1], n = k.slice(3);
      if (o <= 0.02) return;
      const q = [mix(from[0], a, fly), mix(from[1], b, fly), Math.sin(fly * Math.PI) * 1.8];
      g.box(fly < 1 ? 700 : D + 1, ...q, 2.9, 1.05, 0.85, '#8a6d33', { o, id: k });
      wall(g, fly < 1 ? 700.1 : D + 1.1, q[0] + 0.2, q[1] + 1.06, q[2] + 0.32, n, '#ffffff', o, null, 11.5, true);
      g.tag(k, [q[0] + 1.4, q[1] + 0.4, q[2] + 1.3], n, (S.data.get(k).now || {}).v || '', 2.2);
    });
    if (S.L.reg) {
      const [a, b, c, d] = G.reg;
      slab(g, -320, a, b, c, d, 'galaxy', '#1a2233', 'reg');
      [[0.4, 0.5, 0], [1.6, 0.5, 0], [2.8, 0.5, 0], [1, 0.5, 0.75], [2.2, 0.5, 0.75]].forEach(([p, q, z], i) => g.box(-310 + i, a + p, b + q, z, 1.05, 0.9, 0.7, i === 3 ? '#8a6d33' : '#3a4152', { id: 'reg' }));
      g.tag('reg', [a + 2.2, b + 0.6, 2.1], 'galaxy.ansible.com', '', 2.5);
    }
  }

  // Le tableau : sa taille, et le cadrage qui le montre en entier
  const KW = 1.62;                                              // largeur d'une case de la grille
  function boardSize(b) {
    const text = Math.max(b.title.length + 2, ...b.rows.map(r => r.t.length)) * CH * 1.09 + 0.6;
    if (b.cols) { const t = Math.max(3.6, Math.max(...b.rows.map(r => r.t.length)) * CH * 1.09 + 0.5); return { t, w: Math.max(6.4, t + b.cols.length * KW + 0.2, b.title.length * CH * 1.1 + 0.5), h: Math.max(3, b.rows.length) * 0.46 + 1.22 }; }
    return { w: Math.max(6.4, text), h: Math.max(3, b.rows.length) * 0.42 + 0.78 };
  }
  function boardFocus(b) {
    const { w, h } = boardSize(b), a = iso(XB, YB, h + 0.35), c = iso(XB + w, YB, 0);
    return [[XB + w / 2, YB, h / 2 + 0.2], Math.max(400, c[0] - a[0] + 70, (c[1] - a[1] + 46) / 0.62)];
  }
  function board(g, G, film, v) {
    film.boards.forEach((b, n) => {
      const o = v('bd:' + n, 0);
      if (o <= 0.01) return;
      const { w, h, t: tw } = boardSize(b), x = XB, z = 0.35 + (1 - o) * 0.5, D = near(x, YB) + 30, lit = g.lit('board');
      [x + 0.5, x + w - 0.7].forEach(a => g.box(D - 1, a, YB - 0.12, 0, 0.18, 0.12, 0.4, '#3a4152', { o }));
      fade(g, D, quad(x, YB, z, w, h), '#0f131c', o, lit > 0.05 ? '#5ad1c0' : '#6b659c', lit > 0.05 ? 2 : 1.5, g.attr('board'));
      fade(g, D + 0.01, quad(x, YB, z + h - 0.46, w, 0.46), '#2b2750', o, '#2b2750');
      wall(g, D + 0.02, x + 0.2, YB, z + h - 0.33, b.title, '#eef0f5', o, null, 11, true);
      const dh = b.cols ? 0.46 : 0.42, z0 = z + h - (b.cols ? 1.26 : 0.82);
      if (b.cols) b.cols.forEach((c, i) => wall(g, D + 0.03, x + tw + i * KW + 0.1, YB, z + h - 0.82, cut(label(c) === 'ton poste' ? 'localhost' : c, 9), '#8c94a8', o, null, 10));
      b.rows.forEach((r, i) => {
        const q = z0 - i * dh, a = v(`br:${n}:${i}`, 1) * o, hl = v(`bh:${n}:${i}`, 0), off = r.off && v(`br:${n}:${i}`, 1) >= 1;
        if (a <= 0.02) return;
        if (hl > 0.02) g.raw(D + 0.03, g.poly(quad(x + 0.08, YB, q - 0.11, w - 0.16, dh - 0.01), '#5ad1c0', 0.2 * hl));
        wall(g, D + 0.04 + i * 0.001, x + 0.22 + (1 - v(`br:${n}:${i}`, 1)) * 0.6, YB, q, r.t, TONE[r.tone] || TONE[''], a * (off ? 0.55 : 1), null, 11.4);
        if (off) g.line(D + 0.05, [[x + 0.22, YB, q + 0.11], [x + 0.22 + r.t.length * CH * 1.09, YB, q + 0.11]], '#ea6b6f', 1.3, 0.7 * a);
        (r.cells || []).forEach((st, c) => {
          const full = v(`gc:${n}:${i}:${c}`, 0) * o, px = x + tw + c * KW + 0.05;
          fade(g, D + 0.04, quad(px, YB, q - 0.08, KW - 0.12, dh - 0.09), '#171c29', o, '#28324a', 0.8);
          if (!st || full <= 0.02) return;
          fade(g, D + 0.05, quad(px, YB, q - 0.08, KW - 0.12, dh - 0.09), CELL[st][0], full, TONE[st], 1);
          wall(g, D + 0.06, px + 0.1, YB, q + 0.03, CELL[st][1], '#ffffff', full, null, 10);
        });
      });
      g.tag('board', [x + w / 2, YB, z + h + 0.35], b.title, '', 99);
    });
  }

  function draw(g, film, T) {
    const G = film.geo, v = (k, d) => film.val(k, T, d);
    machines(g, G, film, v, T);
    files(g, G, film, v);
    laptop(g, ...G.cli, v);
    // Les liaisons : ton projet rejoint Ansible, qui joint chaque machine
    g.cable(-120, [[9.4, 7.6, 0.1], [11.2, 7.6, 0.1]], '#4a5a7d', 4, 1);
    G.hosts.forEach(h => {
      const c = G.rack(h)[0] + G.rw / 2, bad = v('cut:' + h, 0) > 0.4, ghost = !film.world.after.m[h], up = ghost ? v('vm:' + h, film.world.has('vm:' + h) || !film.world.keys.has('vm:' + h) ? 1 : 0) : 1;
      g.cable(-121, [[12.8, 6.2, 0.1], [12.8, 3.8, 0.1], [c, 3.8, 0.1], [c, 1.5, 0.1]], bad ? '#ea6b6f' : ghost ? '#3a4152' : '#4a5a7d', 4, ghost ? 0.8 : 1, up);
    });
    const far = G.hosts.some(h => h !== POSTE);
    g.floor(-119, 13.1, 5.9, 0.02, far ? 'SSH' : 'en direct', 11, '#8c94a8', 0.9);
    engine(g, G, film, v);
    board(g, G, film, v);
  }

  function view(film) {
    const G = film.geo, end = G.x0 + G.hosts.length * (G.rw + 0.7), pts = [iso(G.cli[0] - 0.4, G.cli[1] + 3, 0), iso(0, 6, 4), iso(XB + 8.3, YB, 0.2), iso(XB, YB, 0), iso(14.6, 6.2, 1.4), iso(G.x0 - 0.5, -2.2, 0), iso(G.x0, 0.2, G.top + 0.8), iso(end, -2.2, G.top + 0.2), iso(end, 2, -0.5)];
    film.panels.forEach(p => pts.push(iso(0.4, YP, Math.min(MAXR, p.rows.length) * RH + 1)));
    if (G.L.reg) pts.push(iso(G.reg[0] + G.reg[2], G.reg[1], 2.4));
    film.boards.forEach(b => { const { w, h } = boardSize(b); pts.push(iso(XB + w, YB, 0), iso(XB, YB, h + 0.35)); });
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { min: [Math.min(...xs) - 24, Math.min(...ys) - 18], max: [Math.max(...xs) + 24, Math.max(...ys) + 14] };
  }

  const codeRows = text => text.split('\n').map((t, i) => ({ i, t: cut(t, MAXC) })).filter(r => r.t.trim() && r.t !== '---');
  return { plan, facts, world, geometry, altered, codeRows, draw, view, boardFocus, touched, cut, label, CELL, MAXR, YP, YB };
})();
