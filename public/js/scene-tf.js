// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LE DÉCOR TERRAFORM
// À gauche, ton code (les vrais fichiers .tf). Au fond, l'état : une armoire, un tiroir par ressource.
// À droite, la réalité : ce qui existe vraiment. Au centre, Terraform et ses providers, qui comparent les trois.
// Devant, le tableau où il écrit son plan (ou le détail d'un calcul, ou les résultats des tests).
// L'état d'une étape est décrit en tête de scene-tf-sim.js. Les films sont dans scene-tf-films.js.
// Dépend de scene3d.js, scene-tf-hcl.js et scene-tf-sim.js.
// ==========================================================================

const TfWorld = (() => {
  const { iso, mix, clamp, slab, wall, quad, laptop } = Scene3d;
  const Sim = TfSim;
  const RH = 0.36, CH = 0.187, MAXC = 44, MAXR = 13, YP = 7.2, YB = 13.5, DH = 0.64;
  const near = (x, y) => x + y;
  const TONE = { '+': '#76d275', '-': '#ea8f8f', '~': '#f3d08a', '±': '#f0a27a', ok: '#76d275', bad: '#ea8f8f', dim: '#8c94a8', key: '#f3d08a', '': '#dfe3ec' };
  const cut = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  const EXTRA = { 21: { p: 'p-9hUg', c: '4 octets' } };          // un objet qui existait avant Terraform

  // --- Tout ce qui peut apparaître ou disparaître : clé → détail ---
  function facts(S, L) {
    const F = new Map();
    Object.entries(S.files).forEach(([p, t]) => F.set('fi:' + p, { p, t }));
    if (S.plan) F.set('fi:' + S.plan.file, { p: S.plan.file, t: '', bin: 1 });
    Object.entries(S.real).forEach(([p, r]) => F.set('re:' + p, { p, ...r }));
    if (EXTRA[L.n]) F.set('re:' + EXTRA[L.n].p, { ...EXTRA[L.n], by: Object.values(S.tf).some(t => t.res.length) ? 'tf' : 'autre' });
    Object.entries(S.tf).forEach(([w, t]) => {
      F.set('ws:' + w, { w });
      t.res.forEach(r => F.set(`st:${w}/${r.a}`, { w, r }));
      Object.entries(t.outs).forEach(([n, o]) => F.set(`ou:${w}/${n}`, { w, n, o }));
    });
    F.set('on:' + S.ws, {});
    Object.keys(S.got || {}).forEach(p => F.set('pv:' + p, { p, v: S.got[p] }));
    if (S.where) F.set('wh:' + S.where, {});
    return F;
  }

  // --- Le plan de la leçon ---
  function plan(lesson) {
    const n = Number(lesson.id.split('-')[1]), states = lesson.steps.flatMap(s => [s.state.was, s.state]).filter(Boolean), L = { id: lesson.id, n, lesson };
    L.calc = /^(10|17|29)$/.test(n);                             // une leçon de calcul : ni état ni réalité à montrer
    L.real = !L.calc && states.some(s => Object.keys(s.real).length) || !!EXTRA[n] || n === 1 || n === 6;
    L.reg = lesson.steps.some(s => /^terraform init/.test(s.cmd || '')) && n !== 18;
    L.order = [];
    states.forEach(s => facts(s, L).forEach((d, k) => { if (/^re:/.test(k) && !L.order.includes(k)) L.order.push(k); }));
    return L;
  }

  // --- Le code affiché : une version courte du fichier ---
  function codeRows(text, keep = []) {
    let rows = text.split('\n').map((t, i) => ({ i, t })).filter(r => r.t.trim());
    const hot = r => keep.includes(r.i);
    const trim = f => { if (rows.length > MAXR) rows = rows.filter(r => hot(r) || !f(r)); };
    trim(r => /^\s+[}\])]+,?$/.test(r.t));
    trim(r => /^\s*(description|type)\s*=/.test(r.t));
    trim(r => /^\s*[}\])]+$/.test(r.t) || /^#/.test(r.t));
    if (rows.length > MAXR) {
      // On garde ce qui sert et les en-têtes, puis on remplit avec le début
      const must = rows.filter(r => hot(r) || /^\S.*\{$/.test(r.t)), out = new Set(must.slice(0, MAXR));
      rows.forEach(r => { if (out.size < MAXR) out.add(r); });
      rows = rows.filter(r => out.has(r));
    }
    return rows.map(r => ({ i: r.i, t: cut(r.t, MAXC) }));
  }

  // --- La géométrie d'un film ---
  function geometry(L, S) {
    const G = { L, cli: [1.4, 10.9] };
    const cabs = [...S.keys].filter(k => k.startsWith('ws:')).map(k => k.slice(3)), many = cabs.length > 1;
    const addr = [...S.keys].filter(k => /^(st|ou):/.test(k)).map(k => k.replace(/^\w+:[^/]*\//, '').length + (k[0] === 'o' ? 7 : 0));
    G.cw = many ? 4 : clamp(Math.max(18, ...addr) * CH + 0.9, 4.6, 7.4);
    G.fit = Math.floor((G.cw - 0.6) / CH);
    const per = w => [...S.keys].filter(k => k.startsWith(`st:${w}/`) || k.startsWith(`ou:${w}/`)).sort((a, b) => (a[0] === b[0] ? (a < b ? -1 : 1) : a[0] === 's' ? -1 : 1));
    G.rows = Math.max(3, ...cabs.map(w => per(w).length));
    G.cab = w => [4.2 + Math.max(0, cabs.indexOf(w)) * (G.cw + 0.6), -0.9];
    G.cabs = cabs;
    G.state = [3.4, -2.2, 1.6 + cabs.length * (G.cw + 0.6) - 0.6, 3.6];
    G.top = 0.3 + G.rows * DH + 0.14;
    G.drawer = k => { const w = k.slice(3).split('/')[0], [x, y] = G.cab(w), l = per(w), i = Math.max(0, l.indexOf(k)); return [x, y, 0.3 + (G.rows - 1 - i) * DH]; };
    G.code = [0, 6, 9.2, 4.2];
    G.core = [11.2, 6.2, 3, 2.6];
    G.heart = [12.7, 7.5, 1.6];
    const pv = [...S.keys].filter(k => k.startsWith('pv:')).map(k => k.slice(3)).sort();
    G.pvs = pv;
    G.pv = p => [14.5, 6.2 + Math.max(0, pv.indexOf(p)) * 1.4, 0];
    // La réalité : des panneaux, deux par rangée (trois s'il y en a beaucoup)
    const re = [...new Set([...L.order.filter(k => S.keys.has(k)), ...[...S.keys].filter(k => k.startsWith('re:'))])], col = re.length > 6 ? 3 : 2, bw = Math.max(3.1, Math.min(4.6, Math.max(0, ...re.map(k => k.length - 3)) * 0.2 + 0.4));
    G.bw = bw;
    G.real = [17, 3, col * (bw + 0.45) + 0.6, Math.max(2, Math.ceil(re.length / col)) * 2.1 + 1.1];
    G.item = k => { const i = Math.max(0, re.indexOf(k)); return [G.real[0] + 0.5 + (i % col) * (bw + 0.45), G.real[1] + 1 + Math.floor(i / col) * 2.1, 0]; };
    G.reg = [12.6, -3.6, 4.4, 2.4];
    const fi = [...S.keys].filter(k => k.startsWith('fi:')).sort((a, b) => (a === 'fi:main.tf' ? -1 : b === 'fi:main.tf' ? 1 : a < b ? -1 : 1));
    G.gap = Math.min(1.5, 8.4 / Math.max(1, fi.length));
    G.file = k => [0.5 + Math.max(0, fi.indexOf(k)) * G.gap, 8.9, 0];
    G.fi = fi;
    G.spot = id => {
      const [k] = id.split(':');
      if (k === 'fi') { const q = G.file(id); return [q[0] + 0.5, q[1], 0.7]; }
      if (k === 're') { const q = G.item(id); return [q[0] + bw / 2, q[1], 0.7]; }
      if (k === 'st' || k === 'ou') { const q = G.drawer(id); return [q[0] + G.cw / 2, q[1] + 1.1, q[2] + 0.3]; }
      if (k === 'ws') { const q = G.cab(id.slice(3)); return [q[0] + G.cw / 2, q[1] + 1.1, G.top / 2]; }
      if (k === 'pv') { const q = G.pv(id.slice(3)); return [q[0] + 0.9, q[1] + 0.5, 0.6]; }
      return { cli: [2.6, 12.4, 1], core: [12.7, 7.5, 0.8], code: [4.4, YP, 2.4], board: [11, YB, 2.2], state: [G.state[0] + G.state[2] / 2, 0, G.top / 2], real: [G.real[0] + G.real[2] / 2, G.real[1] + G.real[3] / 2, 0.5], reg: [G.reg[0] + 2.2, G.reg[1] + 1.2, 0.8], mid: [14.5, 6.4, 0.6], left: [8.6, 8.6, 1.4] }[id] || [11, 6, 0.6];
    };
    return G;
  }

  // --- Le monde d'un film ---
  function world(L, before, snaps, after) {
    const all = [before, ...snaps, after], S = { L, before, after, keys: new Set(), data: new Map() };
    const F = all.map(s => facts(s, L)), end = F[F.length - 1];
    F.forEach(f => f.forEach((d, k) => { S.keys.add(k); if (!S.data.has(k)) S.data.set(k, { was: d, now: d }); S.data.get(k).now = d; }));
    end.forEach((d, k) => { S.data.get(k).now = d; });
    S.has = k => end.has(k);
    S.had = k => F[0].has(k);
    S.text = (p, last) => { const d = S.data.get('fi:' + p); return d ? (last ? d.now : d.was).t : ''; };
    // Contenus qui changent sans que l'objet apparaisse ou disparaisse
    S.revs = [...S.keys].filter(k => /^(re|fi):/.test(k) && S.has(k) && S.had(k) && (F[0].get(k).c !== end.get(k).c || F[0].get(k).t !== end.get(k).t || F[0].get(k).by !== end.get(k).by));
    return S;
  }

  // --- Dessin ---
  const fade = (g, depth, pts, fill, o, edge, w = 1.3, attr = '') => g.raw(depth, `<g ${attr} opacity="${o.toFixed(2)}">${g.poly(pts, fill, 0.96, `stroke="${edge}" stroke-width="${w}" stroke-linejoin="round"`)}</g>`);
  function files(g, G, film, v) {
    const S = film.world;
    slab(g, -200, ...G.code, 'ton code', '#171c29', 'code');
    G.fi.forEach((k, i) => {
      const o = v(k, S.has(k) ? 1 : 0), [x, y] = G.file(k), d = S.data.get(k).now, on = film.panels.some((p, n) => p.key === k && v('pnl:' + n, n ? 0 : 1) > 0.5), rev = v('rev:' + k, 1), new1 = rev < 1 && rev > 0;
      if (o <= 0.01) return;
      const c = d.bin ? '#4f4a7d' : on ? '#2f6f68' : /lock|gitignore/.test(k) ? '#3a4152' : '#3a4a6b';
      g.box(near(x, y) + 2, x, y, (1 - o) * 1.2, Math.min(1, G.gap - 0.25), 0.16, 1.05, new1 ? '#e3b765' : c, { o, id: k });
      [0.72, 0.5, 0.28].forEach((z, n) => g.line(near(x, y) + 2.1, [[x + 0.14, y + 0.17, z + (1 - o) * 1.2], [x + [0.62, 0.42, 0.55][n] * Math.min(1, G.gap - 0.3), y + 0.17, z + (1 - o) * 1.2]], '#c9cfdd', 1.4, 0.6 * o));
      if (o > 0.3) g.tag(k, [x + 0.5, y + 0.5, i % 2 ? -0.5 : -0.05], d.p, d.bin ? 'plan enregistré' : '', on ? 1.8 : 2.4 + i * 0.05);
    });
    film.panels.forEach((p, n) => {
      const o = v('pnl:' + n, n ? 0 : 1);
      if (o <= 0.01) return;
      const w = Math.max(5.6, Math.max(p.title.length, ...p.rows.map(r => r.t.length)) * CH + 0.5), h = p.rows.length * RH + 0.72, x = 0.4, D = near(x, YP), lit = g.lit('panel');
      fade(g, D, quad(x, YP, 0.12, w, h), '#0f131c', o, lit > 0.05 ? '#5ad1c0' : '#4d5872', lit > 0.05 ? 2 : 1.3, g.attr('panel'));
      fade(g, D + 0.01, quad(x, YP, 0.12 + h - 0.42, w, 0.42), '#1d2536', o, '#1d2536');
      wall(g, D + 0.02, x + 0.16, YP, 0.12 + h - 0.31, p.title, '#c9cfdd', o, null, 10);
      p.rows.forEach((r, i) => {
        const z = 0.12 + h - 0.72 - i * RH, hl = v(`cl:${n}/${r.i}`, 0), fresh = p.fresh && p.fresh.includes(r.i);
        if (hl > 0.02) g.raw(D + 0.03, g.poly(quad(x + 0.06, YP, z - 0.09, w - 0.12, RH), '#5ad1c0', 0.22 * hl * o));
        if (fresh) g.raw(D + 0.03, g.poly(quad(x + 0.06, YP, z - 0.09, w - 0.12, RH), '#e3b765', 0.2 * o));
        wall(g, D + 0.04 + i * 0.001, x + 0.18, YP, z, r.t, r.t.trim().startsWith('#') ? '#8c94a8' : hl > 0.4 ? '#ffffff' : /^\S/.test(r.t) ? '#8fe6da' : '#dfe3ec', o * (v(`dimc:${n}`, 0) > 0.5 && hl < 0.3 ? 0.45 : 1));
      });
    });
  }

  function cabinet(g, G, film, v) {
    const S = film.world, D = -260, [sx, sy, sw, sl] = G.state;
    slab(g, D - 20, sx, sy, sw, sl, 'l\'état', '#1a2233', 'state');
    G.cabs.forEach((w, n) => {
      const o = v('ws:' + w, S.has('ws:' + w) ? 1 : 0), on = v('on:' + w, S.has('on:' + w) ? 1 : 0);
      if (o <= 0.01) return;
      const [x, y] = G.cab(w), d = D + n * 5, id = 'ws:' + w, c = on > 0.5 ? '#3a4a6b' : '#2a3347';
      g.box(d, x, y, 0, G.cw, 1.1, G.top * Math.max(0.1, o), c, { o, id });
      // Les emplacements vides
      for (let i = 0; i < G.rows; i++) fade(g, d + 0.5, quad(x + 0.14, y + 1.1, 0.3 + i * DH, G.cw - 0.28, DH - 0.1), '#10151f', o * 0.9, '#28324a', 0.8, g.attr(id));
      const path = Sim.statePath(S.after, w), many = G.cabs.length > 1;
      g.tag(id, [x + G.cw / 2, y, G.top + 0.45], many ? w : 'l\'état', many ? on > 0.5 ? 'ici' : '' : v('moved', 1) > 0.5 ? path : Sim.statePath(S.before, w), many ? 1.2 + n * 0.01 : 2);
    });
    [...S.keys].filter(k => /^(st|ou):/.test(k)).forEach((k, i) => {
      const o = v(k, S.has(k) ? 1 : 0), w = k.slice(3).split('/')[0], a = k.slice(4 + w.length), out = k[0] === 'o';
      if (o <= 0.01 || v('ws:' + w, 1) < 0.5) return;
      const [x, y, z] = G.drawer(k), pull = (1 - o) * 2.6 + v('pull:' + k, 0) * 0.7, d = D + G.cabs.indexOf(w) * 5 + 1 + i * 0.01, bad = v('miss:' + k, 0);
      g.box(d + (pull > 0.05 ? 3 : 0), x + 0.14, y + 1.1 + pull - 0.12, z, G.cw - 0.28, 0.2, DH - 0.1, bad > 0.4 ? '#7d4448' : out ? '#5a4a7d' : '#2f6f68', { o: Math.min(1, o * 1.6), id: k });
      wall(g, d + 0.004 + (pull > 0.05 ? 3 : 0), x + 0.3, y + 1.19 + pull, z + 0.17, cut(out ? 'sortie ' + a : a, G.fit), '#eef0f5', o);
      g.tag(k, [x + G.cw / 2, y + 1.3 + pull, z + 0.25], cut(a, 26), '', 99);
    });
  }

  function terraform(g, G, film, v) {
    const S = film.world, [x, y, w, l] = G.core, D = near(x, y) + 2, work = v('work', 0);
    g.box(D, x, y, 0, w, l, 1.35, '#4b4580', { id: 'core' });
    wall(g, D + 0.01, x + 0.3, y + l + 0.01, 0.8, 'terraform', '#ffffff', 1, null, 13.5, true);
    [0, 1, 2, 3].forEach(n => { const p = iso(x + 0.45 + n * 0.42, y + l + 0.01, 0.36); g.raw(D + 0.02, `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.4" fill="${work > 0 && work < 1 && Math.floor(work * 22) % 4 === n ? '#5ad1c0' : '#6b659c'}"/>`); });
    g.tag('core', [x + w / 2, y, 1.8], 'Terraform', S.L.calc ? '' : 'compare', 2.8);
    G.pvs.forEach(p => {
      const id = 'pv:' + p, o = v(id, S.has(id) ? 1 : 0), [a, b] = G.pv(p);
      if (o <= 0.01 || S.L.calc) return;
      const fly = v('get:' + p, 1), from = [G.reg[0] + 1.4, G.reg[1] + 1, 0.4], q = [mix(from[0], a, fly), mix(from[1], b, fly), Math.sin(fly * Math.PI) * 1.8];
      g.box(fly < 1 ? 700 : D + 1, q[0], q[1], q[2], 1.9, 1.05, 0.85, p === 'local' ? '#8a6d33' : '#7a4a68', { o, id });
      wall(g, fly < 1 ? 700.1 : D + 1.1, q[0] + 0.2, q[1] + 1.06, q[2] + 0.32, p, '#ffffff', o, null, 12, true);
      g.tag(id, [q[0] + 1, q[1] + 0.4, q[2] + 1.3], 'provider ' + p, (S.data.get(id).now || {}).v || '', 2.2);
    });
    if (S.L.reg) {
      const [a, b, c, d] = G.reg;
      slab(g, -320, a, b, c, d, 'registre', '#1a2233', 'reg');
      [[0.4, 0.5, 0], [1.6, 0.5, 0], [2.8, 0.5, 0], [1, 0.5, 0.75], [2.2, 0.5, 0.75]].forEach(([p, q, z], i) => g.box(-310 + i, a + p, b + q, z, 1.05, 0.9, 0.7, i === 3 ? '#8a6d33' : i === 4 ? '#7a4a68' : '#3a4152', { id: 'reg' }));
      g.tag('reg', [a + 2.2, b + 0.6, 2.1], 'registry.terraform.io', '', 2.6);
    }
  }

  function reality(g, G, film, v) {
    const S = film.world;
    if (!S.L.real) return;
    slab(g, -150, ...G.real, 'la réalité', '#171c29', 'real');
    [...S.keys].filter(k => k.startsWith('re:')).forEach(k => {
      const o = v(k, S.has(k) ? 1 : 0), [x, y] = G.item(k), rev = v('rev:' + k, 1), q = S.data.get(k), d = rev >= 0.5 ? q.now : q.was;
      if (o <= 0.01) return;
      const z = (1 - o) * 1.4, c = d.by === 'tf' ? '#2f6f68' : d.by === 'cmd' ? '#8a6d33' : '#4a5266', D = near(x, y) + 20, bad = v('miss:' + k, 0);
      g.box(D, x, y, z, G.bw, 0.34, 1.35 * Math.max(0.12, o), bad > 0.4 ? '#7d4448' : rev > 0 && rev < 1 ? '#8a6d33' : c, { o, id: k });
      const f = y + 0.35, n = Math.floor((G.bw - 0.35) / CH);
      wall(g, D + 0.01, x + 0.18, f, z + 0.9, cut(d.p, Math.floor(n * 0.92)), '#ffffff', o, null, 11.5, true);
      const l = (d.c || '').split('\n').filter(Boolean);
      wall(g, D + 0.02, x + 0.18, f, z + 0.48, d.hot ? '••••••••' : cut(l[0] || 'vide', n), '#dfe3ec', o * 0.95);
      if (l.length > 1) wall(g, D + 0.02, x + 0.18, f, z + 0.14, cut(d.hot ? '' : l[1], n), '#dfe3ec', o * 0.75);
      g.tag(k, [x + G.bw / 2, y, z + 2.1], cut(d.p, 24), d.by === 'tf' ? 'géré' : d.by === 'cmd' ? 'écrit par la commande' : 'hors Terraform', d.by === 'tf' ? 1.6 : 1.5);
    });
    // Qui dépend de qui
    const o = v('links', 0);
    if (o > 0.02) (film.links || []).forEach(([a, b]) => { const p = G.spot('re:' + a), q = G.spot('re:' + b); g.cable(690, [[p[0], p[1], 1.5], [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 2.4], [q[0], q[1], 1.5]], '#e3b765', 3, o); });
  }

  // Un tableau : sa taille, et le cadrage qui le montre en entier
  const boardSize = b => ({ w: Math.max(6.4, Math.max(b.title.length + 2, ...b.rows.map(r => r.t.length)) * CH * 1.09 + 0.6), h: Math.max(3, b.rows.length) * 0.42 + 0.78 });
  function boardFocus(b) {
    const { w, h } = boardSize(b), a = iso(7.2, YB, h + 0.35), c = iso(7.2 + w, YB, 0);
    return [[7.2 + w / 2, YB, h / 2 + 0.2], Math.max(400, c[0] - a[0] + 70, (c[1] - a[1] + 46) / 0.62)];
  }
  // Le tableau : le plan, un calcul, des résultats
  function board(g, G, film, v) {
    film.boards.forEach((b, n) => {
      const o = v('bd:' + n, 0);
      if (o <= 0.01) return;
      const { w, h } = boardSize(b), x = 7.2, z = 0.35 + (1 - o) * 0.5, D = near(x, YB) + 30, lit = g.lit('board');
      [x + 0.5, x + w - 0.7].forEach(a => g.box(D - 1, a, YB - 0.12, 0, 0.18, 0.12, 0.4, '#3a4152', { o }));
      fade(g, D, quad(x, YB, z, w, h), '#0f131c', o, lit > 0.05 ? '#5ad1c0' : '#6b659c', lit > 0.05 ? 2 : 1.5, g.attr('board'));
      fade(g, D + 0.01, quad(x, YB, z + h - 0.46, w, 0.46), '#2b2750', o, '#2b2750');
      wall(g, D + 0.02, x + 0.2, YB, z + h - 0.33, b.title, '#eef0f5', o, null, 11, true);
      b.rows.forEach((r, i) => {
        const a = v(`br:${n}:${i}`, 1) * o, q = z + h - 0.82 - i * 0.42, hl = v(`bh:${n}:${i}`, 0), off = r.off && v(`br:${n}:${i}`, 1) >= 1;
        if (a <= 0.02) return;
        if (hl > 0.02) g.raw(D + 0.03, g.poly(quad(x + 0.08, YB, q - 0.11, w - 0.16, 0.41), '#5ad1c0', 0.2 * hl));
        wall(g, D + 0.04 + i * 0.001, x + 0.22 + (1 - v(`br:${n}:${i}`, 1)) * 0.6, YB, q, r.t, TONE[r.tone] || TONE[''], a * (off ? 0.55 : 1), null, 11.4);
        if (off) g.line(D + 0.05, [[x + 0.22, YB, q + 0.11], [x + 0.22 + r.t.length * CH * 1.09, YB, q + 0.11]], '#ea6b6f', 1.3, 0.7 * a);
      });
      g.tag('board', [x + w / 2, YB, z + h + 0.35], b.title, '', 99);
    });
  }

  function draw(g, film, T) {
    const G = film.geo, S = film.world, v = (k, d) => film.val(k, T, d);
    if (!S.L.calc) cabinet(g, G, film, v);
    files(g, G, film, v);
    laptop(g, ...G.cli, v);
    // Les liaisons : code, état et réalité rejoignent Terraform
    const c = (p, o = 1) => g.cable(-120, p, '#4a5a7d', 4, 1, o);
    c([[9.2, 7.6, 0.1], [11.2, 7.6, 0.1]]);
    if (!S.L.calc) c([[8.4, 1.4, 0.1], [8.4, 4, 0.1], [12, 4, 0.1], [12, 6.2, 0.1]]);
    if (S.L.real) c([[14.2, 7.4, 0.1], [17, 7.4, 0.1]]);
    terraform(g, G, film, v);
    reality(g, G, film, v);
    board(g, G, film, v);
  }

  function view(film) {
    const G = film.geo, L = G.L, pts = [iso(G.cli[0] - 0.4, G.cli[1] + 3, 0), iso(0, 6, 4), iso(15.5, YB, 0.2), iso(7.2, YB, 0), iso(16.4, 6.2, 1.4)];
    film.panels.forEach(p => pts.push(iso(0.4, YP, p.rows.length * RH + 1)));
    if (!L.calc) pts.push(iso(G.state[0], G.state[1], 0), iso(G.state[0] + 0.8, -0.9, G.top + 0.8), iso(G.state[0] + G.state[2], G.state[1], G.top));
    if (L.real) pts.push(iso(G.real[0] + G.real[2], G.real[1], 1.6), iso(G.real[0] + G.real[2], G.real[1] + G.real[3], -0.5), iso(G.real[0], G.real[1] + G.real[3], -0.5));
    if (L.reg) pts.push(iso(G.reg[0] + G.reg[2], G.reg[1], 1.4), iso(G.reg[0], G.reg[1], 2.2));
    film.boards.forEach(b => { const { w, h } = boardSize(b); pts.push(iso(7.2 + w, YB, 0), iso(7.2, YB, h + 0.35)); });
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { min: [Math.min(...xs) - 24, Math.min(...ys) - 18], max: [Math.max(...xs) + 24, Math.max(...ys) + 14] };
  }

  return { plan, facts, world, geometry, codeRows, draw, view, boardFocus, cut, YP, YB };
})();
