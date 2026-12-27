// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LE DÉCOR LINUX
// Devant : l'atelier, où tournent les programmes (bash, puis ceux qu'il lance), reliés par des tubes.
// Les lignes de texte sont de vraies lignes : on les voit entrer dans un programme et en sortir.
// Derrière : le disque, un arbre de dossiers posés les uns dans les autres. Entre les deux, le noyau : tout accès passe par lui.
// À gauche au fond, selon la leçon : les comptes, le réseau, l'horloge de cron, les dépôts de paquets...
// L'état d'une étape est décrit en tête de scene-linux-sim.js. Les films sont dans scene-linux-films.js.
// Dépend de scene3d.js et scene-linux-sim.js.
// ==========================================================================

const LinuxWorld = (() => {
  const { iso, mix, tint, clamp, ease } = Scene3d;
  const Sim = LinuxSim, base = Sim.base;
  const WALL = 1.5, RH = 0.36, FONT = 10.5, CH = 0.187, Z0 = 0.35, MAX = 8, WIDE = 34;   // les panneaux de texte
  const USERS = { root: '#ea6b6f', student: '#5ad1c0', alice: '#9d8df1', bob: '#5b9cf5' };
  const color = u => USERS[u] || '#c9cfdd';
  const BACK = -2.5;                                            // bord avant du disque
  const near = (x, y) => x + y;

  // --- Le plan de la leçon ---
  function plan(lesson) {
    const n = Number(lesson.id.split('-')[1]), L = { id: lesson.id, n, paths: [], rights: /^(12|13|14|15|34)$/.test(n), inodes: n === 30, annex: { 16: 'users', 20: 'cron', 21: 'boot', 22: 'net', 26: 'repo', 35: 'fds' }[n] || '', gate: true };
    lesson.steps.forEach(({ state: s }) => [s.was, s].forEach(x => x && x.fs.forEach(f => { if (!L.paths.includes(f.p)) L.paths.push(f.p); })));
    if (n === 34) L.paths = L.paths.filter(p => !/usr\/bin\/(chfn|gpasswd|umount|chsh|newgrp|mount)$/.test(p));
    return L;
  }

  // --- Le disque : chaque dossier est un plateau, posé dans son parent ---
  const nice = p => p === '/home/student' ? '~  (/home/student)' : p === '/' ? '/' : base(p);
  function layout(L, files) {
    const known = [...L.paths, ...files.map(f => f.p).filter(p => !L.paths.includes(p))].filter(p => !(L.n === 34 && /usr\/bin\/(chfn|gpasswd|umount|chsh|newgrp|mount)$/.test(p)));
    const isDir = p => files.some(f => f.p === p && f.d) || known.some(q => q !== p && q.startsWith(p === '/' ? '/' : p + '/'));
    const up = p => { for (let q = Sim.parent(p); ; q = Sim.parent(q)) { if (q !== p && known.includes(q)) return q; if (q === '/') return null; } };
    const cell = L.rights ? [2.15, 1.75] : [1.5, 1.45], pos = new Map();
    const pack = (list, min) => {
      const target = Math.max(min, ...list.map(b => b.w), Math.sqrt(list.reduce((s, b) => s + b.w * b.l, 0)) * 1.45);
      let x = 0, y = 0, row = 0, w = 0;
      list.forEach(b => { if (x && x + b.w > target + 0.01) { x = 0; y += row + 0.2; row = 0; } b.x = x; b.y = y; x += b.w + 0.2; row = Math.max(row, b.l); w = Math.max(w, x - 0.2); });
      return { w, l: y + row };
    };
    const measure = p => {
      if (!isDir(p)) return { p, w: cell[0], l: cell[1] };
      const list = known.filter(q => up(q) === p).map(measure).sort((a, b) => !!a.kids - !!b.kids), min = Math.max(1.7, nice(p).length * 0.215 + 0.2), k = pack(list, min);
      return { p, kids: list, w: Math.max(min, k.w) + 0.5, l: Math.max(L.rights ? 1.5 : 1, k.l) + 0.85 };
    };
    const roots = known.filter(p => !up(p)).map(measure), all = pack(roots, 3), W = all.w + 0.8, D = all.l + 0.9, X = 1.4;
    const put = (b, x, y, z, deep) => { pos.set(b.p, { x, y, z, w: b.w, l: b.l, dir: !!b.kids, deep }); (b.kids || []).forEach(k => put(k, x + 0.25 + k.x, y + 0.25 + k.y, z + 0.16, deep + 1)); };
    roots.forEach(b => put(b, X + 0.4 + b.x, BACK - D + 0.3 + b.y, 0, 0));
    return { pos, X, W: W + (L.inodes ? 3.4 : 0), D, inner: W };
  }

  // --- La rangée de programmes : un panneau de texte, un programme, un panneau... ---
  const LOG = /^(\S+) - - \[[^:]*:(\S+) [^\]]*\] "\w+ (\S+) [^"]*" (\d+) (\d+)$/;
  function brief(t) {
    const m = LOG.exec(t);
    if (m) return `${m[1]} … ${m[3]} … ${m[4]} ${m[5]}`;
    t = String(t).replace(/\t/g, '  ').replace(/^ {5,}(?=\d+ )/, '  ');
    return t.length > WIDE ? t.slice(0, WIDE - 1) + '…' : t;
  }
  // Les lignes à montrer : toutes s'il y en a peu, sinon celles qui comptent
  function pick(lines, keep = []) {
    if (lines.length && lines.length <= 3 && !lines[0].b && lines.some(l => l.t.length > WIDE) && !lines.some(l => LOG.test(l.t))) {
      return lines.flatMap((l, i) => { const out = ['']; l.t.replace(/\t/g, '  ').split(/(?<=[: ])/).forEach(p => { if ((out[out.length - 1] + p).length > WIDE - 2 && out[out.length - 1]) out.push('  '); out[out.length - 1] += p; }); return out.map((t, k) => ({ i, t, cont: k > 0, err: l.err })); }).slice(0, MAX + 1);
    }
    const n = lines.length, row = i => ({ i, t: lines[i].b || brief(lines[i].t), err: lines[i].err });
    if (n <= MAX) return lines.map((_, i) => row(i));
    const set = new Set(keep.slice(0, 4).concat(keep.slice(-2)));
    [0, n - 1, 1, 2, n - 2, 3, 4, 5].forEach(i => { if (set.size < MAX - 1) set.add(i); });
    const list = [...set].sort((a, b) => a - b), out = [];
    list.forEach((i, k) => { if (k && i > list[k - 1] + 1) out.push({ i: -1, t: '⋮' }); out.push(row(i)); });
    return out;
  }
  const panelW = (rows, title) => Math.max(2.2, Math.max(title.length * 0.95, ...rows.map(r => r.t.length)) * CH + 0.45);
  const panelH = p => p.rows.length * RH + 0.62;
  function lay(pipe) {
    let x = 0.5;
    const putPanel = p => { if (!p) return; p.w = panelW(p.rows, p.title); p.x = x; x += p.w + 0.35; };
    putPanel(pipe.feed);
    pipe.stages.forEach(s => { s.w = Math.max(1.5, s.label.length * 0.215 + 0.4); s.x = x; x += s.w + 0.35; putPanel(s.panel); });
    pipe.end = x;
  }

  function geometry(L, S) {
    const D = layout(L, S.files), RW = Math.max(8.4, ...S.pipes.map(p => p.end + (L.annex === 'net' ? 3.2 : 0.3))), G = { ...D, RW, L };
    G.eth = RW - 1.4;
    G.cli = [-4.2, 0.5];
    G.cliMid = [-2.9, 2, 0.9];
    G.bash = [0.5, 2.5];
    G.gate = [-0.7, -1.1];
    G.annex = [-7.4, BACK - 4.6, 5.9, 4.6];
    G.resident = i => [0.5 + 2.3 * i, 2.5];
    G.file = p => { const q = D.pos.get(p); if (!q) return [D.X + 1, BACK - 1, 0.5]; return q.dir ? [q.x + q.w / 2, q.y + q.l / 2, q.z + 0.3] : [q.x + 0.6, q.y + 0.5, q.z + 0.8]; };
    G.stage = (i, k) => { const s = (S.pipes[i] || { stages: [] }).stages[k]; return s ? [s.x + s.w / 2, WALL + 0.2, 0.7] : [2, WALL, 0.7]; };
    G.panel = p => [p.x + p.w / 2, WALL, Z0 + panelH(p) / 2];
    G.gateMid = [G.gate[0] + 1, G.gate[1], 0.7];
    G.toDisk = (from, p) => [from, [from[0], -0.6, 0.6], [G.gateMid[0], -0.6, 0.6], G.gateMid, [G.gateMid[0], BACK + 0.4, 0.6], G.file(p)];
    G.inode = i => { const k = [...new Set(S.files.map(f => f.i).filter(Boolean))].indexOf(i); return [D.X + D.inner + 0.5, BACK - 1.9 - 2.1 * Math.max(0, k), 0]; };
    // Cadre qui montre la rangée de xa à xb
    G.frame = (xa, xb, h = 3) => [[(xa + xb) / 2, WALL, Z0 + h / 2 - 0.2], Math.max((xb - xa) * 29.4 + 130, ((xb - xa) * 17 + h * 34 + 90) * 1.35)];
    G.spot = id => {
      const [k, ...r] = id.split(':'), n = r.join(':');
      if (k === 'f') return G.file(n);
      if (k === 'm') return G.stage(r[0], r[1]);
      if (k === 'pn') { const p = S.pipes[r[0]] && (r[1] === 'in' ? S.pipes[r[0]].feed : S.pipes[r[0]].stages[r[1]].panel); return p ? G.panel(p) : [2, 1, 1]; }
      if (k === 'pid') { const q = G.resident(Math.max(0, S.procs.findIndex(p => String(p.pid) === n))); return [q[0] + 0.7, q[1] + 0.5, 0.6]; }
      if (k === 'var') { const q = G.resident(1 + Math.max(0, S.vars.findIndex(v => v.n === n))); return [q[0] + 0.7, q[1] + 0.5, 0.6]; }
      if (k === 'cron') return [G.annex[0] + 3.9, G.annex[1] + 1.4, 1.2];
      if (k === 'user') return [G.annex[0] + 1 + 1.5 * Math.max(0, S.users.findIndex(u => u.n === n)), G.annex[1] + 1, 0.8];
      return {
        cli: G.cliMid, disk: [D.X + D.W / 2, BACK - D.D / 2, 0.4], bench: [RW / 2, 1.8, 0.5], gate: G.gateMid,
        annex: [G.annex[0] + G.annex[2] / 2, G.annex[1] + G.annex[3] / 2, 0.7], all: [RW / 2 - 0.5, -1.2, 0.5],
        clock: [G.annex[0] + 1.3, G.annex[1] + 1.2, 1.3], gw: [G.annex[0] + 4.3, G.annex[1] + 3, 0.6], web: [G.annex[0] + 1.6, G.annex[1] + 1.6, 1]
      }[id] || [3, 0, 0.5];
    };
    return G;
  }

  // --- Formes de base ---
  function slab(g, depth, x, y, w, d, name, fill, id, o = 1) {
    g.box(depth, x, y, -0.5, w, d, 0.5, fill, { line: 1.5, id, o });
    for (let i = 1; i < w; i += 2) g.line(depth + 0.1, [[x + i, y, 0.01], [x + i, y + d, 0.01]], '#eef0f5', 0.6, 0.045 * o);
    for (let i = 1; i < d; i += 2) g.line(depth + 0.1, [[x, y + i, 0.01], [x + w, y + i, 0.01]], '#eef0f5', 0.6, 0.045 * o);
    g.floor(depth + 0.2, x + 0.2, y + d - 0.14, 0.02, name, 11.5, '#8c94a8', 0.9 * o);
  }
  // Texte sur un mur face à nous. hot : [début, fin] d'un morceau éclairé
  function wall(g, depth, x, y, z, text, col, o = 1, hot = null, size = FONT, bold = false) {
    if (o <= 0.02 || !text) return;
    const p = iso(x, y, z), e = escapeHtmlCommon;
    const inner = hot ? `${e(text.slice(0, hot[0]))}<tspan fill="#f3d08a">${e(text.slice(hot[0], hot[1]))}</tspan>${e(text.slice(hot[1]))}` : e(text);
    g.raw(depth, `<text xml:space="preserve" transform="matrix(0.866,0.5,0,1,${p[0].toFixed(1)},${p[1].toFixed(1)})" font-size="${size}"${bold ? ' font-weight="500"' : ''} fill="${col}" fill-opacity="${o.toFixed(2)}" class="fs-floor">${inner}</text>`);
  }
  const quad = (x, y, z, w, h) => [iso(x, y, z), iso(x + w, y, z), iso(x + w, y, z + h), iso(x, y, z + h)];

  function laptop(g, G, S, v) {
    const [x, y] = G.cli, lit = g.lit('cli');
    g.box(near(x, y) - 1, x, y, 0, 2.2, 3, 0.16, '#3a4152', { id: 'cli' });
    const n = v('typed', 1);
    const lines = [0, 1, 2].map(i => {
      const a = iso(x - 0.4, y + 2.6, 1.75 - i * 0.35), b = iso(x - 0.4, y + 2.6 - [1.9, 1.1, 1.5][i] * (i ? 1 : n), 1.75 - i * 0.35);
      return `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${i ? '#4a5266' : '#5ad1c0'}" stroke-width="2.4" stroke-linecap="round"/>`;
    }).join('');
    g.raw(near(x, y) - 2, `<g data-id="cli" class="fs-hit">${g.poly([iso(x, y, 0.16), iso(x, y + 3, 0.16), iso(x - 0.5, y + 3, 2.1), iso(x - 0.5, y, 2.1)], '#0e1118', 1, `stroke="${lit > 0.05 ? '#5ad1c0' : '#5b6478'}" stroke-width="1.4"`)}${lines}</g>`);
    g.tag('cli', [x + 0.4, y + 1.4, 2.7], 'Ton terminal', '', 6);
  }
  function gate(g, G, v) {
    const [x, y] = G.gate, bad = v('gate:bad', 0), ok = v('gate:ok', 0), c = bad > 0.3 ? '#ea6b6f' : ok > 0.3 ? '#76d275' : '#7f8aa6', d = -60;
    [0, 1.85].forEach((k, i) => g.box(d + i, x + k, y - 0.1, 0, 0.18, 0.22, 1.45, tint(c, 0.7), { id: 'gate' }));
    g.box(d + 2, x, y - 0.1, 1.45, 2.03, 0.22, 0.22, c, { id: 'gate' });
    if (bad > 0.05) g.glass(d + 1.5, [[x + 0.18, y, 0], [x + 1.85, y, 0], [x + 1.85, y, 1.45], [x + 0.18, y, 1.45]], '#ea6b6f', 'gate', bad);
    g.tag('gate', [x + 1, y, 2.05], 'noyau', bad > 0.3 ? 'refusé' : ok > 0.3 ? 'accordé' : '', bad > 0.3 || ok > 0.3 ? 0.6 : 7);
  }

  // --- Le disque ---
  // Les 9 voyants des droits : une ligne pour toi, une pour le groupe, une pour les autres
  function plate(g, depth, x, y, z, m, o, s = 1, hot = -1) {
    const sp = m.length > 3 ? Number(m[0]) : 0, d = [...m.slice(-3)].map(Number), a = 0.25 * s;
    d.forEach((bits, r) => [4, 2, 1].forEach((b, c) => {
      const on = bits & b, extra = c === 2 && sp & [4, 2, 1][r], X = x + c * a * 1.22, Z = z + (2 - r) * a * 1.22;
      g.raw(depth + 0.01, g.poly(quad(X, y, Z, a, a), extra ? '#e3b765' : on ? '#5ad1c0' : '#0e1118', o, `stroke="${hot === r ? '#ffffff' : extra ? '#f3d08a' : on ? '#8fe6da' : '#3a4152'}" stroke-width="${hot === r ? 1.6 : 0.8}"`));
    }));
  }
  function tray(g, G, f, v) {
    const q = G.pos.get(f.p), o = v('f:' + f.p + ':vis', f.base), k = 'f:' + f.p;
    if (!q || o <= 0.01) return;
    const virtual = f.p.startsWith('/proc'), here = v('hl:' + k, 0), d = -290 + q.deep * 4 + near(q.x, q.y) * 0.02;
    const now = v('pin', 1) > 0.5 ? G.S.cwd : G.S.wasCwd, on = now === f.p, z = q.z + (1 - o) * 1.6;
    g.box(d, q.x, q.y, z, q.w, q.l, 0.14, virtual ? '#232038' : on ? '#1f3338' : ['#1d2433', '#222a3b', '#283145', '#2e384f'][Math.min(3, q.deep)], { o: virtual ? o * 0.8 : o, id: k, line: on ? 2.4 : 1.6 });
    if (here > 0.05 || virtual) g.line(d + 0.1, [[q.x, q.y, z + 0.15], [q.x + q.w, q.y, z + 0.15], [q.x + q.w, q.y + q.l, z + 0.15], [q.x, q.y + q.l, z + 0.15], [q.x, q.y, z + 0.15]], virtual && here <= 0.05 ? '#9d8df1' : '#5ad1c0', 1.6, virtual ? 0.6 : here, virtual ? '4 5' : '');
    const m = v('mode:' + f.p, 1) > 0.5 ? f.mode : f.wasMode || f.mode;
    g.floor(d + 0.2, q.x + 0.18, q.y + q.l - 0.14, z + 0.15, nice(f.p) + (f.p === '/' || f.p === '/home/student' ? '' : '/'), 11, on ? '#5ad1c0' : '#a9b1c4', 0.95 * o);
    if (G.L.rights && /partage|equipe|^\/tmp$/.test(f.p) && G.L.n === 34) { plate(g, d + 0.6, q.x + q.w - 1.1, q.y + 0.2, z + 0.25, m, o); g.tag(k, [q.x + q.w / 2, q.y + 0.3, z + 1.5], base(f.p) + '/', m, 2.2); } else g.tag(k, [q.x + q.w / 2, q.y + q.l / 2, z + 0.6], nice(f.p), f.d ? 'dossier' : '', 99);
  }
  const KIND = f => f.l ? 'link' : /\.(tar\.gz|zip|gz)$/.test(f.p) ? 'pack' : f.z !== undefined && f.t === undefined ? (/bin\//.test(f.p) || /games/.test(f.p) ? 'prog' : 'bin') : 'text';
  function place(G, p) { const q = G.pos.get(p); return q ? [q.x + 0.22, q.y + (G.L.rights ? 0.75 : 0.6), q.z] : [G.X + 1, BACK - 1, 0]; }
  function sheet(g, G, f, v) {
    const k = 'f:' + f.p, o = v(k + ':vis', f.base);
    if (o <= 0.01) return;
    let [x, y, z] = place(G, f.p);
    const t = v(k + ':fly', 1), s = G.L.rights ? 1.5 : 1, fresh = v(k + ':rev', 1) > 0.5, m = v('mode:' + f.p, 1) > 0.5 ? f.mode : f.wasMode || f.mode, own = v('own:' + f.p, 1) > 0.5 ? f.own : f.wasOwn || f.own;
    if (t < 1 && f.from) { const a = place(G, f.from); x = mix(a[0], x, t); y = mix(a[1], y, t); z = mix(a[2], z, t) + Math.sin(t * Math.PI) * 1.6; } else z += (1 - o) * 1.1;
    const kind = KIND(f), d = t < 1 ? 700 : -200 + near(x, y), virtual = f.p.startsWith('/proc');
    const exec = Number(m.slice(-3)[0]) & 1, tone = virtual ? '#9d8df1' : kind === 'link' ? '#8fa3c8' : kind === 'pack' ? '#d9a05b' : kind === 'prog' ? (m.length > 3 ? '#ea8f6b' : '#7fb4d9') : exec ? '#76d275' : kind === 'bin' ? '#8b93b5' : '#c9cfdd';
    if (kind === 'pack') { g.box(d, x, y - 0.55, z, 0.95 * s, 0.85, 0.75, tint(tone, 0.62), { o, id: k }); g.line(d + 0.01, [[x, y - 0.12, z + 0.76], [x + 0.95, y - 0.12, z + 0.76]], '#f3d08a', 3, 0.8 * o); } else if (kind === 'prog' && !G.L.rights) { g.box(d, x, y - 0.5, z, 0.95, 0.75, 0.5, tint(tone, 0.6), { o, id: k }); } else {
      g.box(d, x, y, z, 0.95 * s, 0.12, 1.2 * s, tint(tone, kind === 'link' ? 0.45 : 0.6), { o: kind === 'link' ? o * 0.75 : o, id: k });
      const n = Math.min(5, Sim.lines((fresh ? f.t : f.wasT) || '').length);
      if (G.L.rights) plate(g, d + 0.01, x + 0.26, y + 0.13, z + 0.5, m, o, 1.15, v('look:' + f.p, 0) > 0.5 ? G.S.rank : -1);
      else if (kind === 'text' && !f.l) for (let i = 0; i < n; i++) { const hot = i === n - 1 && v(k + ':new', 0) > 0.3; g.line(d + 0.01 + i * 0.001, [[x + 0.14, y + 0.13, z + 1 - i * 0.19], [x + 0.14 + [0.62, 0.42, 0.55, 0.34, 0.5][i], y + 0.13, z + 1 - i * 0.19]], hot ? '#f3d08a' : tint(tone, 1.45), hot ? 3 : 1.6, 0.85 * o); }
      if (G.L.rights) g.box(d + 0.02, x, y + 0.12, z, 0.95 * s, 0.02, 0.22, color(own.split(':')[0]), { o });
    }
    const quiet = G.L.n === 34 && /usr\/bin\/(su|sudo)$/.test(f.p);
    g.tag(k, [x + 0.48 * s, y, z + (kind === 'pack' ? 1.25 : kind === 'prog' && !G.L.rights ? 1 : 1.2 * s + 0.4)], base(f.p), G.L.rights ? `${m} ${own.split(':')[0]}` : f.l ? '→ ' + f.l : '', quiet ? 4 : f.base && f.wasBase && !f.touched ? 3 : 2);
    if (f.l) { // le lien symbolique montre un chemin
      const p = Sim.abs({ cwd: Sim.parent(f.p) }, f.l), c = G.S.files.find(q => q.p === p), live = c ? v('f:' + p + ':vis', c.base) : 0, b = place(G, p), a = v(k + ':arrow', 1) * o;
      g.cable(d + 0.5, [[x + 0.45, y + 0.3, z + 0.1], [x + 0.45, y + 0.85, z + 0.1], [b[0] + 0.45, y + 0.85, z + 0.1], [b[0] + 0.45, b[1] + 0.3, b[2] + 0.1]], live > 0.5 ? '#8fa3c8' : '#ea6b6f', 2.4, a, a * (live > 0.5 ? 0.9 : 0.6));
    }
  }
  // Les données elles-mêmes, et les noms qui y mènent
  function inodes(g, G, S, v) {
    const all = [...new Set(S.files.map(f => f.i).filter(Boolean))];
    all.forEach(i => {
      const names = S.files.filter(f => f.i === i), o = Math.max(...names.map(f => v('f:' + f.p + ':vis', f.base))), [x, y] = G.inode(i), f = names[0];
      if (o <= 0.01) return;
      g.box(-150, x, y, 0, 1.9, 1.2, 0.55, f.l ? '#4a5a7d' : '#3d8f84', { o, id: 'i:' + i });
      g.floor(-149, x + 0.2, y + 0.75, 0.56, String(i), 11.5, '#eef0f5', 0.95 * o);
      g.tag('i:' + i, [x + 1, y + 0.6, 1.15], 'inode ' + i, f.l ? 'un chemin' : `${names.filter(q => v('f:' + q.p + ':vis', q.base) > 0.5).length} nom(s)`, 1.5);
      names.forEach(q => { const [a, b, z] = place(G, q.p), t = v('f:' + q.p + ':vis', q.base); g.cable(-152, [[a + 0.5, b - 0.1, z + 0.1], [a + 0.5, b - 0.45, z + 0.1], [x - 0.35, b - 0.45, 0.1], [x - 0.35, y + 0.6, 0.1], [x, y + 0.6, 0.1]], f.l ? '#6f83a8' : '#5ad1c0', 3, t, t); });
    });
  }
  function pin(g, G, S, v) {
    const spot = p => { const q = G.pos.get(p); return q ? [q.x + 0.3, q.y + q.l - 0.62, q.z + 0.14] : null; }, b = spot(S.cwd), a = spot(S.wasCwd) || b;
    if (!b) return;
    const t = v('pin', 1), x = mix(a[0], b[0], t), y = mix(a[1], b[1], t), z = mix(a[2], b[2], t) + Math.sin(t * Math.PI) * 1.8;
    g.line(-90, [[x, y, z], [x, y, z + 1.5]], '#5ad1c0', 2.2, 1);
    g.raw(-89.9, `<g data-id="pin" class="fs-hit">${g.poly([iso(x, y, z + 1.5), iso(x + 0.8, y, z + 1.3), iso(x, y, z + 1.05)], '#5ad1c0', 0.95, 'stroke="#8fe6da" stroke-width="1"')}</g>`);
    g.tag('pin', [x - 0.6, y + 0.6, z + 1.75], 'tu es ici', '', S.wasCwd !== S.cwd ? 0.7 : 3.4);
  }

  // --- L'atelier ---
  function machine(g, G, i, k, s, v) {
    const id = `m:${i}:${k}`, o = v(id, 1) * v('pl:' + i, 1);
    if (o <= 0.01) return;
    const work = v('run:' + id, 0), busy = work > 0 && work < 1, c = s.sudo || s.unknown ? '#7d4448' : s.inside ? '#2f5f5a' : '#3a4a6b', z = (1 - o) * 1.2;
    g.box(near(s.x, WALL) + 0.5, s.x, WALL - 0.45, z, s.w, 1, 1.15, c, { o, id });
    wall(g, near(s.x, WALL) + 0.6, s.x + 0.2, WALL + 0.56, z + 0.72, s.label, '#eef0f5', o, null, 11.5, true);
    [0, 1, 2].forEach(n => { const p = iso(s.x + 0.32 + n * 0.3, WALL + 0.56, z + 0.32); g.raw(near(s.x, WALL) + 0.61, `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6" fill="${busy && Math.floor(work * 14) % 3 === n ? '#5ad1c0' : '#55617f'}" fill-opacity="${o.toFixed(2)}"/>`); });
    // Le nom sous la machine quand la place est libre : il ne cache plus le panneau d'à côté
    const low = s.x > 0.6 + 2.3 * (G.S.procs.length + G.S.vars.length);
    g.tag(id, low ? [s.x + s.w / 2 + 0.4, WALL + 1.1, -0.1] : [s.x + s.w / 2, WALL, 1.75], s.label, s.unknown ? 'introuvable' : s.sudo ? 'en root' : s.inside ? 'dans bash' : 'programme', s.sudo ? 1.4 : 4);
  }
  function panel(g, p, id, v, o) {
    if (!p || o <= 0.01) return;
    const h = panelH(p), d = near(p.x, WALL) - 0.2, lit = g.lit(id), edge = p.tone === 'bad' ? '#ea6b6f' : p.tone === 'file' ? '#8fa3c8' : p.tone === 'args' ? '#e3b765' : '#4d5872';
    g.raw(d, `<g ${g.attr(id)} opacity="${o.toFixed(2)}">${g.poly(quad(p.x, WALL, Z0, p.w, h), '#0f131c', 0.96, `stroke="${lit > 0.05 ? '#5ad1c0' : edge}" stroke-width="${lit > 0.05 ? 2 : 1.3}" stroke-linejoin="round"`)}${g.poly(quad(p.x, WALL, Z0 + h - 0.42, p.w, 0.42), edge, 0.2)}</g>`);
    wall(g, d + 0.01, p.x + 0.16, WALL, Z0 + h - 0.31, p.title, '#c9cfdd', o, null, 10);
    g.tag(id, [p.x + p.w / 2, WALL, Z0 + h + 0.3], p.title, '', 99);
  }
  const rowAt = (p, r) => [p.x + 0.18, WALL, Z0 + panelH(p) - 0.42 - 0.3 - r * RH];
  // Les lignes d'un panneau d'entrée : celles qui servent restent claires, les autres pâlissent
  function rows(g, p, o, used, done, marks, shown) {
    p.rows.forEach((r, n) => {
      const a = shown === undefined ? 1 : clamp(shown * (p.rows.length + 1) - n), use = !used || r.i < 0 || used.has(r.i), q = rowAt(p, n);
      const col = r.err ? '#ea8f8f' : use ? '#dfe3ec' : '#8c94a8';
      wall(g, near(p.x, WALL) + 0.1 + n * 0.001, ...q, r.t, col, o * a * (use ? 1 : 1 - 0.68 * done), marks && use && done > 0 && r.i >= 0 && !r.cont ? marks(r) : null);
      if (!use && done > 0.02 && !r.cont) g.line(near(p.x, WALL) + 0.11, [[q[0], WALL, q[2] + 0.1], [q[0] + r.t.length * CH * done, WALL, q[2] + 0.1]], '#ea6b6f', 1.2, 0.5 * o);
      if (r.bar !== undefined) bar(g, p, r, n, o * a);
    });
  }
  function bar(g, p, r, n, o) {
    const q = rowAt(p, n);
    g.raw(near(p.x, WALL) + 0.05, g.poly(quad(q[0] - 0.08, WALL, q[2] - 0.09, Math.max(0.05, (p.w - 0.25) * r.bar) * Math.min(1, o), RH - 0.04), r.hot ? '#e3b765' : '#3d8f84', 0.42 * o));
  }
  // Les lignes qui traversent un programme
  function flow(g, G, i, k, s, prev, v) {
    const p = s.panel, id = `m:${i}:${k}`, t = v('run:' + id, 1), o = v('pl:' + i, 1);
    if (!p || t <= 0) return;
    const n = p.rows.length, mouth = [s.x + s.w / 2, WALL, 0.95];
    p.rows.forEach((r, m) => {
      const w = clamp((t * (n + 2) - m) / 2), to = rowAt(p, m), d = near(p.x, WALL) + 0.1 + m * 0.001;
      if (w <= 0) return;
      const col = r.err ? '#ea8f8f' : r.i < 0 ? '#8c94a8' : '#dfe3ec';
      if (w >= 1) { wall(g, d, ...to, r.t, col, o, r.hot || null); if (r.bar !== undefined) bar(g, p, r, m, o); return; }
      const from = r.i >= 0 && !r.cont ? s.out[r.i].from : [], e = ease(w);
      if (w > 0.5) { const e2 = (e - 0.5) * 2; wall(g, 600 + m, mix(mouth[0], to[0], e2), WALL, mix(mouth[2], to[2], e2), r.t, '#8fe6da', o); }
      if (w < 0.55) from.slice(0, 6).forEach(f => {
        let a;
        let txt;
        if (typeof f === 'number') { const x = prev ? prev.rows.findIndex(q => q.i === f) : -1; if (x < 0) return; a = rowAt(prev, x); txt = prev.rows[x].t; } else if (String(f).startsWith('/')) { a = G.file(f); txt = base(f); } else return;
        const e2 = Math.min(1, e * 2);
        wall(g, 600 + m, mix(a[0], mouth[0], e2), mix(a[1], WALL, e2), mix(a[2], mouth[2], e2) + (typeof f === 'number' ? 0 : Math.sin(e2 * Math.PI) * 1.2), txt, '#8fe6da', o * (1 - e2 * 0.4));
      });
    });
  }
  function pipes(g, G, S, v) {
    S.pipes.forEach((p, i) => {
      const o = v('pl:' + i, i === S.pipes.length - 1 ? 1 : 0);
      if (o <= 0.01) return;
      const used = s => new Set(s.out.flatMap(l => l.from).filter(f => typeof f === 'number'));
      const xs = [p.feed, ...p.stages.flatMap(s => [s, s.panel])].filter(Boolean);
      xs.slice(1).forEach((b, k) => { const a = xs[k]; g.cable(near(a.x + a.w, WALL) - 0.5, [[a.x + a.w - 0.1, WALL + 0.05, 0.62], [b.x + 0.1, WALL + 0.05, 0.62]], '#5b6b8c', 7, v('tube:' + i, 1) * o, o); });
      if (p.feed) {
        const s = p.stages[p.feed.to || 0], id = `pn:${i}:in`, a = v(id, 1) * o, done = v(`run:m:${i}:${p.feed.to || 0}`, 1);
        panel(g, p.feed, id, v, a);
        rows(g, p.feed, a, p.feed.tone === 'args' || s.whole ? null : used(s), done, p.feed.marks, v('fill:' + i, 1));
      }
      p.stages.forEach((s, k) => {
        machine(g, G, i, k, s, v);
        if (!s.panel) return;
        const prev = k ? p.stages[k - 1].panel : p.feed, next = p.stages[k + 1], run = v(`run:m:${i}:${k}`, 1);
        panel(g, s.panel, `pn:${i}:${k}`, v, Math.min(1, run * 6) * o * v(`pn:${i}:${k}`, 1));
        const nextRun = next ? v(`run:m:${i}:${k + 1}`, 1) : 0;
        if (next && nextRun > 0 && !next.whole) rows(g, s.panel, o, used(next), nextRun, next.marks); else flow(g, G, i, k, s, prev, v);
      });
    });
  }

  // --- Les programmes qui restent ---
  function residents(g, G, S, v) {
    S.procs.forEach((p, i) => {
      const id = 'pid:' + p.pid, o = v(id, p.base), [x, y] = G.resident(i);
      if (o <= 0.01) return;
      const bad = v('sig:' + p.pid, 0), shell = p.cmd === 'bash', c = bad > 0.3 ? (p.kill ? '#ea6b6f' : '#e3b765') : shell ? '#2f5f5a' : /systemd|cron/.test(p.cmd) ? '#4f4a7d' : '#3a5a4a', w = shell ? 1.5 : 1.7;
      g.box(near(x, y) + 2, x, y, (1 - o) * 0.9, w, 0.95, 0.85 * Math.max(0.15, o), c, { o, id });
      wall(g, near(x, y) + 2.1, x + 0.18, y + 0.96, (1 - o) * 0.9 + 0.36, p.cmd.split(' ')[0], '#eef0f5', o, null, 11, true);
      g.tag(id, [x + w / 2 + 0.5, y + 1.35, -0.1], shell ? 'bash' : p.cmd, shell ? S.user : p.pid === 'nginx' ? 'service' : 'PID ' + p.pid, shell ? 2.6 : 1.7);
    });
    S.vars.forEach((q, i) => {
      const id = 'var:' + q.n, o = v(id, q.base), [x, y] = G.resident(i + 1), out = v('exp:' + q.n, q.env ? 1 : 0) > 0.5;
      if (o <= 0.01) return;
      g.box(near(x, y) + 2, x, y + 0.2, (1 - o) * 0.9, 1.5, 0.12, 0.85, out ? '#8a6d33' : '#3a4152', { o, id });
      wall(g, near(x, y) + 2.1, x + 0.14, y + 0.33, 0.45, q.n.length > 9 ? q.n.slice(0, 8) + '…' : q.n, '#eef0f5', o, null, 10);
      g.tag(id, [x + 0.9, y + 0.9, -0.1], q.n === 'PATH' ? 'PATH' : `${q.n}=${q.v}`, out ? 'exportée' : 'dans bash', 1.8);
    });
  }

  // --- L'annexe, selon la leçon ---
  const NAMES = { users: 'comptes', cron: 'horloge', boot: 'services', net: 'réseau', repo: 'dépôts Debian', fds: 'descripteurs' };
  function pawn(g, depth, x, y, z, c, o, id, s = 1) {
    if (o <= 0.01) return;
    g.box(depth, x, y, z, 0.6 * s, 0.4 * s, 0.75 * s, tint(c, 0.6), { o, id });
    const p = iso(x + 0.3 * s, y + 0.2 * s, z + 1.05 * s);
    g.raw(depth + 0.01, `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${(9 * s).toFixed(1)}" fill="${c}" fill-opacity="${o.toFixed(2)}" ${g.attr(id)}/>`);
  }
  function annex(g, G, S, v) {
    const kind = G.L.annex, [x, y, w, d] = G.annex, D = -400;
    if (!kind) return;
    slab(g, D, x, y, w, d, NAMES[kind], '#1a2233', 'annex');
    if (kind === 'users') {
      S.users.forEach((u, i) => { const o = v('user:' + u.n, u.base); pawn(g, D + 10 + i, x + 0.7 + 1.5 * i, y + 0.9, (1 - o), color(u.n), o, 'user:' + u.n); if (o > 0.1) g.tag('user:' + u.n, [x + 1 + 1.5 * i, y + 1, 1.75 + (1 - o)], u.n, 'uid ' + u.id, 1.5); });
      S.groups.forEach((q, i) => {
        const o = v('group:' + q.n, q.base), X = x + 2.2 + i * 2.4, Y = y + 2.4;
        g.box(D + 20, X, Y, 0, 2.4, 1.4, 0.12, '#33406a', { o, id: 'group:' + q.n });
        const m = v('member:' + q.n, q.members.length ? 1 : 0);
        pawn(g, D + 21, X + 0.9, Y + 0.5, 0.12 + (1 - m) * 0.8, color(q.members[0] || q.was[0] || 'alice'), m, 'group:' + q.n, 0.8);
        if (o > 0.1) g.tag('group:' + q.n, [X + 1.2, Y + 1, -0.2], 'groupe ' + q.n, m > 0.5 ? (q.members[0] || q.was[0]) : 'vide', 1.6);
      });
    }
    if (kind === 'cron') {
      const p = iso(x + 1.3, y + 1.2, 1.3), t = v('clock', 0), R = 27, hand = (a, r, sw) => `<line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${(p[0] + Math.sin(a) * r).toFixed(1)}" y2="${(p[1] - Math.cos(a) * r).toFixed(1)}" stroke="#eef0f5" stroke-width="${sw}" stroke-linecap="round"/>`;
      g.raw(D + 10, `<g ${g.attr('clock')}><circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${R}" fill="#141926" stroke="${v('hl:clock', 0) > 0.1 ? '#5ad1c0' : '#8c94a8'}" stroke-width="3"/>${hand(t * Math.PI * 2, R - 6, 2)}${hand(1 + t * 0.1, R - 13, 3.2)}</g>`);
      g.tag('clock', [x + 1.3, y + 1.2, 2.45], 'cron regarde l\'heure', '', 1.8);
      const o = v('cron', S.cron.length || S.wasCron.length ? (S.cron.length ? 1 : 0) : 0), list = S.cron.length ? S.cron : S.wasCron;
      g.box(D + 20, x + 2.6, y + 2.3, 0, 2.8, 0.14, 1.2, '#4a4333', { id: 'cron' });
      if (o > 0.02) list.slice(0, 2).forEach((l, i) => wall(g, D + 21, x + 2.72, y + 2.45, 0.8 - i * 0.35, l.length > 15 ? l.slice(0, 14) + '…' : l, '#f3d08a', o, null, 9.5));
      g.tag('cron', [x + 4, y + 2.4, 1.65], 'ta crontab', o > 0.5 ? list.length + ' tâche' : 'vide', 1.6);
    }
    if (kind === 'boot') {
      const on = v('boot', S.boot ? 1 : 0), X = x + 1.2, Y = y + 1.8, k = '#76d275';
      g.box(D + 10, X, Y, 0, 3.4, 0.16, 1.5, '#33406a', { id: 'boot' });
      wall(g, D + 11, X + 0.2, Y + 0.17, 1.05, 'au démarrage', '#c9cfdd', 1, null, 10.5);
      wall(g, D + 11, X + 0.2, Y + 0.17, 0.45, 'nginx', '#eef0f5', 1, null, 11.5, true);
      g.raw(D + 11, g.poly(quad(X + 2.1, Y + 0.17, 0.38, 0.95, 0.36), on > 0.5 ? k : '#4a5266', 0.9) + g.poly(quad(X + 2.14 + 0.47 * on, Y + 0.17, 0.42, 0.4, 0.28), '#eef0f5', 1));
      g.tag('boot', [X + 1.7, Y, 1.95], 'à lancer au démarrage', on > 0.5 ? 'oui' : 'non', 1.5);
    }
    if (kind === 'net') {
      const gx = x + 3.9, gy = y + 2.7, q = iso(x + 1.6, y + 1.6, 1);
      g.cable(D + 5, [[gx + 0.5, gy, 0.3], [gx + 0.5, y + 1.6, 0.3], [x + 2.2, y + 1.6, 0.6]], '#8fa3c8', 4, 1);
      g.box(D + 10, gx, gy, 0, 1.3, 0.9, 0.5, '#4a5a7d', { id: 'gw' });
      g.tag('gw', [gx + 0.7, gy + 0.4, 1], 'passerelle', '172.17.0.1', 1.8);
      g.raw(D + 9, `<g ${g.attr('web')}><circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="25" fill="#1d2b44" stroke="${v('hl:web', 0) > 0.1 ? '#5ad1c0' : '#8fa3c8'}" stroke-width="2"/><ellipse cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" rx="10" ry="25" fill="none" stroke="#8fa3c8" stroke-width="1.2"/><path d="M${(q[0] - 25).toFixed(1)} ${q[1].toFixed(1)}h50" stroke="#8fa3c8" stroke-width="1.2"/></g>`);
      g.tag('web', [x + 1.6, y + 1.6, 2.2], 'Internet', '', 1.9);
      const ex = G.eth;
      g.cable(-45, [[ex + 0.4, 0.1, 0.3], [ex + 0.4, -1.9, 0.3], [gx + 1, -1.9, 0.3], [gx + 1, gy + 0.9, 0.3]], '#8fa3c8', 5, 1);
      g.box(-30, ex, 0.1, 0, 1, 0.6, 0.5, '#4a6382', { id: 'eth0' });
      g.tag('eth0', [ex + 0.5, 0.2, 1], 'eth0', '172.17.0.2', 1.7);
      g.box(-31, ex - 2, 0.1, 0, 1, 0.6, 0.5, '#4f4a7d', { id: 'lo' });
      g.cable(-29, [[ex - 1.9, 0.5, 0.5], [ex - 1.9, 0.5, 1.1], [ex - 1.1, 0.5, 1.1], [ex - 1.1, 0.5, 0.5]], '#9d8df1', 3.5, 1);
      g.tag('lo', [ex - 1.5, 0.2, 1.4], 'lo', '127.0.0.1', 1.7);
    }
    if (kind === 'repo') {
      [[0.5, 0.7, 0], [1.7, 0.7, 0], [2.9, 0.7, 0], [1.1, 0.7, 0.65], [2.3, 0.7, 0.65]].forEach(([a, b, z], i) => g.box(D + 10 + i, x + a, y + b, z, 1.1, 0.9, 0.62, '#6b4d2b', { id: 'repo' }));
      g.tag('repo', [x + 2.2, y + 1, 2], 'paquets', 'deb.debian.org', 1.6);
      const o = v('lists', S.lists ? 1 : 0), t = v('lists:at', 1), a = [x + 4.3, y + 2.6, 0.2], b = [G.X + 0.2, -1.95, 0];
      const p = a.map((q, i) => mix(q, b[i], t));
      g.box(t < 1 ? 650 : -70, p[0], p[1], p[2] + Math.sin(t * Math.PI) * 1.5, 0.95, 0.12, 0.95, '#7a86a8', { o, id: 'lists' });
      if (o > 0.1) g.tag('lists', [p[0] + 0.5, p[1], p[2] + 1.35 + Math.sin(t * Math.PI) * 1.5], 'liste des paquets', '', 2);
    }
    if (kind === 'fds') {
      const list = S.fds, n = Math.max(6, list.length);
      list.forEach((q, i) => {
        const o = v('fd:' + i, 1), X = x + 0.5 + (i % 3) * 1.8, Y = y + 0.9 + Math.floor(i / 3) * 1.7;
        g.box(D + 10 + i, X, Y, 0, 1.4, 0.9, 0.3 * (n > 0 ? 1 : 1), o > 0.5 ? (q.bad ? '#7d4448' : '#2f5f5a') : '#232a3a', { id: 'fd:' + i });
        g.floor(D + 11 + i, X + 0.2, Y + 0.6, 0.31, String(q.n), 12.5, '#eef0f5', 0.4 + 0.6 * o);
        g.tag('fd:' + i, [X + 0.7, Y + 0.5, 0.85], o > 0.5 ? q.name : 'libre', q.bad && o > 0.5 ? 'refusé' : '', 1.6 + i * 0.01);
      });
    }
  }

  function draw(g, film, T) {
    const G = film.geo, S = film.world, v = (k, d) => film.val(k, T, d);
    slab(g, -300, G.X, BACK - G.D, G.W, G.D, G.L.inodes ? 'les noms' : 'disque', '#171c29', 'disk');
    if (G.L.inodes) g.floor(-299, G.X + G.inner + 0.3, BACK - 0.14, 0.02, 'les données', 11.5, '#8c94a8', 0.9);
    annex(g, G, S, v);
    S.files.filter(f => f.d).forEach(f => tray(g, G, f, v));
    if (G.L.inodes) inodes(g, G, S, v);
    S.files.filter(f => !f.d && G.pos.get(f.p)).forEach(f => sheet(g, G, f, v));
    pin(g, G, S, v);
    slab(g, -50, 0, 0, G.RW, 4, '', '#171c29', 'bench');
    g.floor(-49, 0.6 + 2.3 * Math.max(1, S.procs.length + S.vars.length), 3.86, 0.02, 'programmes en cours (mémoire)', 11.5, '#8c94a8', 0.9);
    gate(g, G, v);
    laptop(g, G, S, v);
    pipes(g, G, S, v);
    residents(g, G, S, v);
    const cr = v('crate', 0);
    if (cr > 0.01 && cr < 0.99 && S.crate) { const a = [G.annex[0] + 3, G.annex[1] + 1.6, 0.4], b = G.file(S.crate); g.box(700, mix(a[0], b[0], cr), mix(a[1], b[1], cr), mix(a[2], b[2], cr) + Math.sin(cr * Math.PI) * 1.6, 1, 0.85, 0.6, '#a4753d'); }
  }

  function view(film) {
    const G = film.geo, pts = [iso(0, 4, -0.5), iso(G.RW, 0, 0.5), iso(G.RW, 4, -0.5), iso(G.X, BACK - G.D, 1.6), iso(G.X + G.W, BACK - G.D, 1.2), iso(G.X + G.W, BACK, -0.5), iso(G.cli[0], G.cli[1] + 3, 0), iso(G.cli[0], G.cli[1], 2.6)];
    if (G.L.annex) pts.push(iso(G.annex[0], G.annex[1], 2.4), iso(G.annex[0], G.annex[1] + G.annex[3], 0));
    film.world.pipes.forEach(p => { [p.feed, ...p.stages.map(s => s.panel)].filter(Boolean).forEach(q => pts.push(iso(q.x, WALL, Z0 + panelH(q) + 0.4))); });
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { min: [Math.min(...xs) - 26, Math.min(...ys) - 22], max: [Math.max(...xs) + 26, Math.max(...ys) + 14] };
  }

  return { plan, geometry, lay, pick, brief, panelH, draw, view, color, nice, KIND, WALL, MAX, LOG };
})();
