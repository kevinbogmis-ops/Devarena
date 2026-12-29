// ==========================================================================
// DEVARENA - SCÈNES VIVANTES : LE KIT COMMUN
// Ce que partagent les scènes Supabase et Monitoring : ton poste (terminal, fichiers, variables), des armoires à tiroirs au fond,
// un poste central, le tableau de réponse devant, les outils pour raconter un film, et la page (essais, fiches, découpe de la commande).
// Une techno fournit ses faits (`facts` : clé → détail), son poste central, ses films et ses textes.
//   Clés d'un fait : fi:<fichier> {p, t}, va:<variable> {n, v}, rs:<armoire> {n, sub, lamp, side}, rw:<armoire>|<tiroir> {a, b, tone},
//   gl:<armoire> : une vitre devant l'armoire.
// Dépend de scene3d.js.
// ==========================================================================

const SceneKit = (() => {
  const { iso, mix, clamp, slab, wall, quad, laptop } = Scene3d;
  const RH = 0.36, CH = 0.187, MAXC = 46, MAXR = 13, YP = 7.2, YB = 13.5, XB = 7.2;
  const TONE = { ok: '#76d275', warm: '#f3d08a', bad: '#ea8f8f', dim: '#8c94a8', key: '#8fe6da', '': '#dfe3ec' };
  const ROW = { obj: '#2f6f68', set: '#54457a', msg: '#35618a', hid: '#333a4a', key: '#86692f', bad: '#7d4448', log: '#3f4b66', who: '#7a4a68' };
  const LAMP = { ok: ['#2f6b4a', '#76d275'], warm: ['#8a6d33', '#f3d08a'], off: ['#3a4152', '#8c94a8'], bad: ['#7d4448', '#ea8f8f'] };
  const chars = t => [...t].length, cut = (t, n) => (chars(t) > n ? [...t].slice(0, n - 1).join('') + '…' : t), near = (x, y) => x + y;
  const resOf = k => k.slice(3).split('|')[0], codeRows = text => text.trim() ? text.split('\n').map((t, i) => ({ i, t: cut(t, MAXC) })).filter(r => r.t.trim()) : [{ i: 0, t: '(fichier vide)' }];

  // --- Le plan : ce qui peut apparaître pendant la leçon ---
  function plan(lesson, W) {
    const L = { id: lesson.id, n: Number(lesson.id.split('-')[1]), lesson, W };
    const all = lesson.steps.flatMap((x, i) => [x.state.was || (i ? lesson.steps[i - 1] : x).state, x.state]);
    L.keys = [...new Set(all.flatMap(S => [...W.facts(S, L).keys()]))];
    L.left = L.keys.some(k => /^(fi|va):/.test(k));
    return L;
  }
  // Un objet présent avant et après a-t-il changé ?
  const altered = (a, b) => ['t', 'v', 'a', 'b', 'tone', 'n', 'lamp', 'sub'].some(x => a[x] !== b[x]);
  function world(L, before, snaps, after) {
    const all = [before, ...snaps, after], S = { L, before, after, keys: new Set(), data: new Map(), rank: new Map() }, F = all.map(x => L.W.facts(x, L)), end = F[F.length - 1];
    F.forEach(f => { let i = 0; f.forEach((d, k) => { S.keys.add(k); if (!S.data.has(k)) S.data.set(k, { was: d, now: d }); S.data.get(k).now = d; if (k.startsWith('rw:')) S.rank.set(k, d.at ?? i); i++; }); });
    end.forEach((d, k) => { S.data.get(k).now = d; });
    F[0].forEach((d, k) => { S.data.get(k).was = d; });
    S.has = k => end.has(k); S.had = k => F[0].has(k);
    return S;
  }

  // --- La géométrie d'un film. Les armoires au fond sont regroupées par socle (`side`) ---
  function geometry(L, S) {
    const G = { L, cli: [1.4, 10.9] }, keys = [...new Set([...L.keys, ...S.keys])], of = re => keys.filter(k => re.test(k)), O = L.W.ORDER;
    const rank = k => O.indexOf(k.slice(3, 5));
    G.cabs = of(/^rs:/).sort((a, b) => rank(a) - rank(b)); if (L.W.pick) G.cabs = L.W.pick(G.cabs, S, L);
    const n = Math.max(1, G.cabs.length);
    G.rw = n === 1 ? 7 : n === 2 ? 5.9 : n === 3 ? 5.3 : n === 4 ? 4.8 : 4.4;
    G.fit = Math.floor((G.rw - 0.55) / CH); G.x0 = n === 1 ? 8 : n === 2 ? 6 : n < 5 ? 3.8 : 2;
    G.rowsOf = id => [...S.keys].filter(k => k.startsWith(`rw:${id}|`)).sort((a, b) => S.rank.get(a) - S.rank.get(b));
    G.rows = Math.min(9, Math.max(3, ...G.cabs.map(k => G.rowsOf(k.slice(3)).length)));
    G.tall = G.rows <= 5; G.dh = G.tall ? 0.98 : 0.54; G.top = 0.24 + G.rows * G.dh + 0.62; G.deep = 1.4;
    G.cab = id => [G.x0 + Math.max(0, G.cabs.indexOf('rs:' + id)) * (G.rw + 0.7), -1.2];
    G.row = k => { const id = resOf(k), [x, y] = G.cab(id), i = Math.max(0, G.rowsOf(id).indexOf(k)); return [x, y, 0.2 + (G.rows - 1 - Math.min(i, G.rows - 1)) * G.dh]; };
    G.end = G.x0 + G.cabs.length * (G.rw + 0.7);
    G.code = [0, 6, 9.4, 4.2]; G.core = [L.left ? 11.2 : 7.4, 6.2, 4.3, 2.4];
    G.fi = of(/^fi:/).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)); G.va = of(/^va:/);
    G.gap = G.va.length ? Math.min(1.5, (9 - Math.min(4, G.va.length) * 2.3) / Math.max(1, G.fi.length)) : Math.min(1.5, 8.6 / Math.max(1, G.fi.length));
    G.file = k => [0.5 + Math.max(0, G.fi.indexOf(k)) * G.gap, 8.9, 0];
    G.vgap = G.va.length ? Math.min(2.5, (9.1 - 0.4 - G.fi.length * G.gap) / G.va.length) : 2;
    G.vari = k => [0.5 + G.fi.length * G.gap + Math.max(0, G.va.indexOf(k)) * G.vgap, 8.9, 0];
    G.spot = id => spot(G, id);
    return G;
  }
  function spot(G, id) {
    const k = id.slice(0, 3), more = G.L.W.spot && G.L.W.spot(G, id); if (more) return more;
    if (k === 'fi:') { const q = G.file(id); return [q[0] + 0.5, q[1], 0.7]; }
    if (k === 'va:') { const q = G.vari(id); return [q[0] + 1, q[1], 0.7]; }
    if (k === 'rw:') { const q = G.row(id); return [q[0] + G.rw / 2, q[1] + G.deep + 0.1, q[2] + 0.3]; }
    if (k === 'gl:') { const [x, y] = G.cab(id.slice(3)); return [x + G.rw / 2, y + G.deep + 0.9, G.top * 0.5]; }
    if (k === 'rs:') { const [x, y] = G.cab(id.slice(3)); return [x + G.rw / 2, y + G.deep, G.top * 0.55]; }
    const [cx, cy, cw, cl] = G.core, all = [(G.x0 + G.end) / 2, 0.3, G.top * 0.45];
    return { cli: [2.6, 12.4, 1], core: [cx + cw / 2, cy + cl / 2, 1.2], door: [cx + cw / 2, cy + cl + 0.4, 1], code: [4.4, YP, 2.4], board: [11, YB, 2.2], all, mid: [mix(cx + 1, all[0], 0.5), 3.2, 1], left: [G.L.left ? 8.4 : 5.6, 8.8, 1.3] }[id] || [11, 6, 0.6];
  }

  // --- Dessin ---
  const fade = (g, depth, pts, fill, o, edge, w = 1.3, attr = '') => g.raw(depth, `<g ${attr} opacity="${o.toFixed(2)}">${g.poly(pts, fill, 0.96, `stroke="${edge}" stroke-width="${w}" stroke-linejoin="round"`)}</g>`);
  const panelSize = p => ({ w: Math.max(5.6, Math.max(chars(p.title), ...p.rows.map(r => chars(r.t))) * CH + 0.5), n: Math.min(MAXR, p.rows.length) });
  const hex = (a, b, t) => { const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(mix(v, y[i], t)).toString(16).padStart(2, '0')).join(''); };
  // Une étiquette qui tomberait sur le tableau affiché est masquée
  function veiled(film, v, at) {
    const [px, py] = iso(...at);
    return film.boards.some((b, n) => {
      if (v('bd:' + n, 0) < 0.3) return false;
      const { w, h } = boardSize(b), a = iso(XB, YB, 0), c = iso(XB + w, YB, 0), t = (px - a[0]) / (c[0] - a[0]), low = mix(a[1], c[1], clamp(t, 0, 1));
      return t > -0.25 && t < 1.15 && py > low - (a[1] - iso(XB, YB, h + 0.35)[1]) - 70 && py < low + 14;
    });
  }

  // Ton poste : les fichiers, les variables du shell, et le fichier ouvert
  function files(g, G, film, v) {
    const S = film.world; if (!G.L.left && !G.fi.length && !G.va.length) return;
    slab(g, -200, ...G.code, 'ton poste', '#171c29', 'code');
    G.fi.forEach((k, i) => {
      if (!S.keys.has(k)) return;
      const o = v(k, S.has(k) ? 1 : 0), [x, y] = G.file(k), d = S.data.get(k).now, on = film.panels.some((p, n) => p.key === k && v('pnl:' + n, n ? 0 : 1) > 0.5), rev = v('rev:' + k, 1);
      if (o <= 0.01) return;
      g.box(near(x, y) + 2, x, y, (1 - o) * 1.2, Math.min(1, G.gap - 0.25), 0.16, 1.05, rev < 1 && rev > 0 ? '#e3b765' : on ? '#2f6f68' : '#3a4a6b', { o, id: k });
      [0.72, 0.5, 0.28].forEach((z, n) => g.line(near(x, y) + 2.1, [[x + 0.14, y + 0.17, z + (1 - o) * 1.2], [x + [0.62, 0.42, 0.55][n] * Math.min(1, G.gap - 0.3), y + 0.17, z + (1 - o) * 1.2]], '#c9cfdd', 1.4, 0.6 * o));
      const at = [x + 0.5, y + 0.5, i % 2 ? -0.5 : -0.05];
      if (o > 0.3) g.tag(k, at, cut(d.p.split('/').pop(), 26), '', veiled(film, v, at) ? 99 : on ? 1.8 : 2.4 + i * 0.05);
    });
    G.va.forEach(k => {
      if (!S.keys.has(k)) return;
      const o = v(k, S.has(k) ? 1 : 0), [x, y] = G.vari(k), q = S.data.get(k), d = v('rev:' + k, 1) >= 0.5 ? q.now : q.was, w = G.vgap - 0.25, D = near(x, y) + 2, fit = Math.floor((w - 0.2) / CH);
      if (o <= 0.01) return;
      g.box(D, x, y, (1 - o) * 1.2, w, 0.4, 0.95, '#86692f', { o, id: k });
      wall(g, D + 0.1, x + 0.12, y + 0.41, 0.55 + (1 - o) * 1.2, cut('$' + d.n, fit), '#ffffff', o, null, 11); wall(g, D + 0.1, x + 0.12, y + 0.41, 0.2 + (1 - o) * 1.2, cut(d.v.replace(/\s+/g, ' '), fit), '#f3d08a', o, null, 10);
      g.tag(k, [x + w / 2, y + 0.4, 1.4], '$' + d.n, '', 99);
    });
    film.panels.forEach((p, n) => {
      const o = v('pnl:' + n, n ? 0 : 1); if (o <= 0.01) return;
      const { w, n: rows } = panelSize(p), h = rows * RH + 0.72, x = 0.4, D = near(x, YP), lit = g.lit('panel'), sc = v('sc:' + n, 0);
      fade(g, D, quad(x, YP, 0.12, w, h), '#0f131c', o, lit > 0.05 ? '#5ad1c0' : '#4d5872', lit > 0.05 ? 2 : 1.3, g.attr('panel')); fade(g, D + 0.01, quad(x, YP, 0.12 + h - 0.42, w, 0.42), '#1d2536', o, '#1d2536');
      wall(g, D + 0.02, x + 0.16, YP, 0.12 + h - 0.31, p.title, '#c9cfdd', o, null, 10);
      p.rows.forEach((r, i) => {
        const at = i - sc, edge = Math.min(1, at + 1, rows - at); if (edge <= 0.02) return;
        const z = 0.12 + h - 0.72 - at * RH, hl = v(`cl:${n}/${r.i}`, 0), a = o * edge;
        if (hl > 0.02) g.raw(D + 0.03, g.poly(quad(x + 0.06, YP, z - 0.09, w - 0.12, RH), '#5ad1c0', 0.22 * hl * a));
        if (p.fresh && p.fresh.includes(r.i)) g.raw(D + 0.03, g.poly(quad(x + 0.06, YP, z - 0.09, w - 0.12, RH), '#e3b765', 0.2 * a));
        wall(g, D + 0.04 + i * 0.001, x + 0.18, YP, z, r.t, hl > 0.4 ? '#ffffff' : /^\s*(--|#|\/\/)/.test(r.t) ? '#8c94a8' : '#dfe3ec', a);
      });
      if (p.rows.length > rows) { const H = rows * RH, a = rows / p.rows.length, z = 0.24 + H * (1 - a) * (1 - sc / (p.rows.length - rows)); g.raw(D + 0.05, g.poly(quad(x + w - 0.16, YP, z, 0.07, H * a), '#5b6478', 0.9 * o)); }
    });
  }

  // Les socles : armoires voisines du même groupe
  function mats(g, G, S) {
    const seen = [];
    G.cabs.forEach((k, i) => { const d = S.data.get(k), w = d ? d.now.side : (G.L.W.sideOf ? G.L.W.sideOf(k) : ''), l = seen[seen.length - 1]; if (l && l.w === w) l.n++; else seen.push({ w, i, n: 1 }); });
    seen.forEach(x => { const X = G.x0 + x.i * (G.rw + 0.7) - 0.3; slab(g, -324 + x.i, X, -2, x.n * (G.rw + 0.7) - 0.1, 3.7, x.w, '#1a2233', 'sd:' + x.w); g.tag('sd:' + x.w, [X + 1.6, 1.6, -0.4], x.w, '', 99); });
  }

  // Une armoire : son titre, son voyant, ses tiroirs. look: = regardé, hid: = écarté par une règle, out: = écarté par un filtre
  function cabinet(g, G, film, v, k, n) {
    const S = film.world; if (!S.keys.has(k)) return;
    const o = v(k, S.has(k) ? 1 : 0), id = k.slice(3), [x, y] = G.cab(id), D = -262 + n * 8, q = S.data.get(k), d = v('rev:' + k, 1) >= 0.5 ? q.now : q.was, f = y + G.deep, up = (1 - o) * 1.6;
    if (o <= 0.02) return;
    g.box(D, x, y, up, G.rw, G.deep, G.top, '#2a3347', { id: k, o });
    const lampW = d.lamp ? chars(d.lamp.split('/')[0]) * CH * 1.05 + 0.3 : 0;
    wall(g, D + 0.4, x + 0.24, f + 0.01, up + G.top - 0.4, cut(d.n, Math.floor((G.rw - lampW - 0.6) / (CH * 1.17))), '#ffffff', o, null, 13, true);
    if (d.lamp) { const [t, tone] = d.lamp.split('/'); fade(g, D + 0.5, quad(x + G.rw - lampW - 0.2, f + 0.01, up + G.top - 0.52, lampW, 0.4), LAMP[tone][0], o, LAMP[tone][1], 1.2); wall(g, D + 0.51, x + G.rw - lampW - 0.05, f + 0.02, up + G.top - 0.39, t, '#ffffff', o); }
    for (let i = 0; i < G.rows; i++) fade(g, D + 0.5, quad(x + 0.14, f, up + 0.2 + i * G.dh, G.rw - 0.28, G.dh - 0.1), '#10151f', 0.9 * o, '#28324a', 0.8, g.attr(k));
    G.rowsOf(id).slice(0, G.rows).forEach((r, i) => {
      const on = v(r, S.has(r) ? 1 : 0), a = on * o, p = S.data.get(r), rev = v('rev:' + r, 1), t = rev >= 0.5 ? p.now : p.was, z = up + G.row(r)[2], pull = (1 - on) * 1.8 + v('look:' + r, 0) * 0.22, far = pull > 0.3 ? 3 : 0;
      if (a <= 0.02) return;
      const c = v('look:' + r, 0), h = v('hid:' + r, 0), w = v('out:' + r, 0), fy = f + 0.11 + pull, wd = D + 1.004 + i * 0.01 + far; let col = rev > 0 && rev < 1 ? '#8a6d33' : hex(ROW[t.tone] || ROW.obj, '#4a86a8', c); if (h > 0.02) col = hex(col, '#5a3038', h); if (w > 0.02) col = hex(col, '#272d3a', w);
      g.box(D + 1 + i * 0.01 + far, x + 0.14, f + pull - 0.1, z, G.rw - 0.28, 0.2, G.dh - 0.1, col, { o: Math.min(1, a * 1.6), id: r });
      const faint = (t.tone === 'hid' ? 0.62 : 1) * (1 - 0.55 * Math.max(h, w));
      wall(g, wd, x + 0.28, fy, z + (G.tall ? 0.56 : 0.14), G.tall ? cut(t.a, G.fit) : cut(t.b ? `${t.a} : ${t.b}` : t.a, G.fit), '#ffffff', a * faint, null, 11);
      if (G.tall && t.b) wall(g, wd, x + 0.28, fy, z + 0.13, cut(t.b, G.fit), '#dfe3ec', a * 0.8 * faint, null, 10);
      if (h > 0.3) wall(g, wd + 0.001, x + G.rw - 1.35, fy, z + 0.13, 'caché', '#ea8f8f', h * o, null, 10);
      g.tag(r, [x + G.rw / 2, f + 0.2 + pull, z + 0.25], cut(t.a, 26), '', 99);
    });
    const gl = 'gl:' + id;
    if (S.keys.has(gl)) { // la vitre : chaque ligne la traverse, ou non
      const w = v(gl, S.has(gl) ? 1 : 0), e = S.data.get(gl), t = v('rev:' + gl, 1) >= 0.5 ? e.now : e.was, yy = f + 0.95 + (1 - w) * 0.8, b = v('hot:' + gl, 0), c = b > 0.4 ? '#ea8f8f' : '#e3b765';
      if (w * o > 0.02) {
        g.glass(D + 5, [[x - 0.1, yy, 0.05], [x + G.rw + 0.1, yy, 0.05], [x + G.rw + 0.1, yy, G.top + 0.75], [x - 0.1, yy, G.top + 0.75]], c, gl, w * o);
        fade(g, D + 5.1, quad(x - 0.1, yy + 0.01, G.top + 0.75, Math.min(G.rw + 0.2, chars(t.a) * CH * 1.05 + 0.4), 0.42), '#3a3122', w * o, c, 1.2, g.attr(gl)); wall(g, D + 5.2, x + 0.06, yy + 0.02, G.top + 0.89, t.a, '#f3d08a', w * o, null, 10.5);
        g.tag(gl, [x + G.rw / 2, yy, G.top * 0.55], t.a, '', 99);
      }
    }
    if (o > 0.3) g.tag(k, [x + G.rw / 2, y, up + G.top + 0.95], cut(d.n, 28), d.sub, 1.3 + n * 0.01);
  }

  // Le tableau : sa taille, et le cadrage qui le montre en entier
  function boardSize(b) { return { w: Math.max(b.curve ? 5 : 6.4, Math.max(chars(b.title) + 2, ...b.rows.map(r => chars(r.t))) * CH * 1.09 + 0.6), h: Math.max(3, b.rows.length) * 0.42 + 0.78 }; }
  function boardFocus(b) { const { w, h } = boardSize(b), a = iso(XB, YB, h + 0.35), c = iso(XB + w, YB, 0); return [[XB + w / 2, YB, h / 2 + 0.2], Math.max(400, c[0] - a[0] + 70, (c[1] - a[1] + 46) / 0.62)]; }
  function board(g, G, film, v) {
    film.boards.forEach((b, n) => {
      const o = v('bd:' + n, 0); if (o <= 0.01) return;
      const { w, h } = boardSize(b), x = XB, z = 0.35 + (1 - o) * 0.5, D = near(x, YB) + 30, lit = g.lit('board');
      [x + 0.5, x + w - 0.7].forEach(a => g.box(D - 1, a, YB - 0.12, 0, 0.18, 0.12, 0.4, '#3a4152', { o }));
      fade(g, D, quad(x, YB, z, w, h), '#0f131c', o, lit > 0.05 ? '#5ad1c0' : '#6b659c', lit > 0.05 ? 2 : 1.5, g.attr('board')); fade(g, D + 0.01, quad(x, YB, z + h - 0.46, w, 0.46), '#2b2750', o, '#2b2750');
      wall(g, D + 0.02, x + 0.2, YB, z + h - 0.33, b.title, '#eef0f5', o, null, 11, true);
      if (b.curve) G.L.W.curve(g, G, b, { x, z, w, h, D, o, k: v('cv:' + n, 0) });
      b.rows.forEach((r, i) => {
        const q = z + h - 0.82 - i * 0.42, k = v(`br:${n}:${i}`, 1), out = r.off ? v(`bo:${n}`, 0) : 0, a = k * o, hl = v(`bh:${n}:${i}`, 0); if (a <= 0.02) return;
        if (hl > 0.02) g.raw(D + 0.03, g.poly(quad(x + 0.08, YB, q - 0.11, w - 0.16, 0.41), '#5ad1c0', 0.2 * hl));
        wall(g, D + 0.04 + i * 0.001, x + 0.22 + (1 - k) * 0.6, YB, q, r.t, TONE[r.tone] || TONE[''], a * (1 - 0.66 * out), null, 11.4);
      });
      g.tag('board', [x + w / 2, YB, z + h + 0.35], b.title, '', 99);
    });
  }

  // Le poste central : un titre et trois lignes, chacune avec un voyant. film.gates = [{ title, rows: [[texte, couleur]] }]
  function core(g, G, film, v) {
    const [x, y, w, l] = G.core, D = near(x, y) + 2, f = y + l + 0.01; g.box(D, x, y, 0, w, l, 2.35, '#4b4580', { id: 'core' });
    film.gates.forEach((q, n) => {
      const o = v('gt:' + n, n ? 0 : 1); if (o <= 0.02) return;
      wall(g, D + 0.01, x + 0.26, f, 1.88, q.title, '#ffffff', o, null, 13.5, true);
      q.rows.forEach(([t, tone], i) => { const p = iso(x + 0.42, f, 1.42 - i * 0.44 + 0.1); g.raw(D + 0.02, `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.6" fill="${TONE[tone] || '#6b659c'}" opacity="${o.toFixed(2)}"/>`); wall(g, D + 0.02, x + 0.66, f, 1.42 - i * 0.44, cut(t, 19), tone && tone !== 'dim' ? '#ffffff' : '#b7b1dd', o, null, 10.5); });
    });
    g.tag('core', [x + w / 2, y, 2.9], G.L.W.coreName || film.gates[0].title, '', 2.2);
  }
  function draw(g, film, T) {
    const G = film.geo, v = (k, d) => film.val(k, T, d), [cx, cy, cw] = G.core, mx = clamp(cx + cw / 2, G.x0 + 1, G.end - 1);
    mats(g, G, film.world); G.cabs.forEach((k, n) => cabinet(g, G, film, v, k, n)); files(g, G, film, v); laptop(g, ...G.cli, v);
    g.cable(-120, G.L.left ? [[9.4, cy + 1.4, 0.05], [cx, cy + 1.4, 0.05]] : [[3.6, 12.2, 0.05], [cx + 1, 12.2, 0.05], [cx + 1, cy + 2.4, 0.05]], '#4a5a7d', 4, 1);
    if (G.cabs.length) g.cable(-121, [[cx + cw / 2, cy, 0.05], [cx + cw / 2, 3.8, 0.05], [mx, 3.8, 0.05], [mx, 1.7, 0.05]], '#4a5a7d', 4, 1);
    core(g, G, film, v); if (G.L.W.extra) G.L.W.extra(g, G, film, v); board(g, G, film, v);
  }
  function view(film) {
    const G = film.geo, pts = [iso(G.cli[0] - 0.4, G.cli[1] + 3, 0), iso(0, 6, 3.4), iso(XB + 7, YB, 0.2), iso(XB, YB, 0), iso(G.core[0] + G.core[2], 6.2, 2.4)];
    if (G.cabs.length) pts.push(iso(G.x0 - 0.5, -2.2, 0), iso(G.x0, 0.2, G.top + 0.8), iso(G.end, -2.2, G.top + 0.4), iso(G.end, 2, -0.5));
    film.panels.forEach(p => pts.push(iso(0.4, YP, Math.min(MAXR, p.rows.length) * RH + 1)));
    film.boards.forEach(b => { const { w, h } = boardSize(b); pts.push(iso(XB + w, YB, 0), iso(XB, YB, h + 0.35)); });
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { min: [Math.min(...xs) - 24, Math.min(...ys) - 18], max: [Math.max(...xs) + 24, Math.max(...ys) + 14] };
  }

  // ------------------------------------------------------------------------
  // Raconter un film. X = { F, L, S, G, files, cur, left, pn, state }
  // ------------------------------------------------------------------------
  const nums = (v, a, b) => Math.max(a, Math.min(b, v)), q = s => '`' + String(s).replace(/`/g, '\'') + '`', nb = (n, one, many = one + 's') => `${n} ${n > 1 ? many : one}`;
  const list = (a, n = 4) => (a.length > n ? `${a.slice(0, n - 1).map(q).join(', ')} et ${a.length - n + 1} autres` : a.map(q).join(', ').replace(/`, `([^`]*)`$/, '` et `$1`'));
  const time = t => nums(1.2 + t.length / 60, 1.8, 4.6);
  const AT = { code: ['code', 440], board: ['board', 470], core: ['core', 430], door: ['door', 400], cli: ['cli', 360], left: ['left', 540], mid: ['mid', 640] };
  const wide = X => ['all', [470, 620, 780, 900, 1000][X.G.cabs.length - 1] || (X.G.cabs.length ? 1000 : 620)];
  const closeTo = (X, k) => 470 + (X.G.rows > 4 ? 70 : 0) + (X.S.has('gl:' + resOf(k)) || X.S.had('gl:' + resOf(k)) ? 70 : 0);
  const T = {
    say: (X, title, text, where) => X.F.chapter(time(text), title, text, where === 'board' && X.bf ? X.bf : where === 'all' ? wide(X) : typeof where === 'string' && /^(r[sw]|gl):/.test(where) ? [where, closeTo(X, where)] : AT[where] || where || null),
    print(X, c, n, a = 0.3, b = 0.95) { if (!X.left) return c; const k = Math.max(0, Math.min(X.left, Math.round(n))); X.left -= k; if (k) c.print(k, a, b); return c; },
    typed: c => c.set('typed', 0, 1, 0, 0.22).cue('key', 0.04),
    go(X, c, from, to, label, a, b, tone) { const p = X.G.spot(from), r = X.G.spot(to), z = Math.max(p[2], r[2]) + 1.1; return c.send([p, [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2, z], r], cut(label, 34), a, b, tone === 'key' ? 'ok' : tone); },
    lit: (c, ks, a = 0.4, b = 0.95) => { ks.forEach(k => c.glow(k, a, b)); return c; },
    look: (c, k, a, b) => c.set('look:' + k, 0, 1, a, a + (b - a) * 0.3).set('look:' + k, 1, 0, b - (b - a) * 0.3, b),
    // Un état tenu (caché, écarté) jusqu'à T.clear
    hold(X, c, k, a, b) { if (X.held.has(k)) return; c.set(k, 0, 1, a, b); X.held.add(k); },
    clear(X, c, a = 0, b = 0.15) { X.held.forEach(k => c.set(k, 1, 0, a, b)); X.held.clear(); },
    // Le poste central change de lignes
    gate(X, c, title, rows, a = 0.1, b = 0.3) { const l = X.F.gates[X.gn], now = JSON.stringify([title, rows]); if (l && JSON.stringify([l.title, l.rows]) === now) return; X.F.gates.push({ title, rows }); const n = X.F.gates.length - 1; if (X.gn !== undefined) c.set('gt:' + X.gn, 1, 0, a, (a + b) / 2); c.set('gt:' + n, 0, 1, (a + b) / 2, b).cue('pick', b); X.gn = n; },
    panel(X, file, text) { let n = X.F.panels.findIndex(p => p.file === file && p.text === text); if (n < 0) { X.F.panels.push({ key: 'fi:' + file, file, title: file, text, rows: codeRows(text), fresh: null, sc: 0 }); n = X.F.panels.length - 1; } return n; },
    open(X, c, file, text = X.files[file], a = 0, b = 0.2) { const n = T.panel(X, file, text); if (n !== X.pn) { if (X.pn >= 0) c.set('pnl:' + X.pn, 1, 0, a, b); c.set('pnl:' + n, 0, 1, a, b).cue('read', a); X.pn = n; } return X.F.panels[n]; },
    scroll(X, c, rows, a) {
      const p = X.F.panels[X.pn], at = rows.map(i => p.rows.findIndex(r => r.i === i)).filter(i => i >= 0), win = Math.min(MAXR, p.rows.length); if (!at.length) return;
      const lo = Math.min(...at), hi = Math.max(...at), to = lo >= p.sc && hi < p.sc + win ? p.sc : nums(hi - lo + 1 >= win ? lo : lo - 2, 0, p.rows.length - win); if (to !== p.sc) { c.set('sc:' + X.pn, p.sc, to, a, Math.min(1, a + 0.14)); p.sc = to; }
    },
    edit(X, c, file, text, a = 0.1, b = 0.4) { const old = (X.files[file] || '').split('\n'), p = T.open(X, c, file, text, a, b); if (X.files[file] !== undefined) p.fresh = text.split('\n').map((l, i) => (l.trim() && !old.includes(l) ? i : -1)).filter(i => i >= 0); X.files[file] = text; return c.cue('pick', b); },
    mark(X, c, what, a = 0.1, b = 0.98) {
      const p = X.F.panels[X.pn]; if (!p) return c; const rows = p.text.split('\n').map((l, i) => (what.test(l) ? i : -1)).filter(i => i >= 0);
      rows.slice(0, 14).forEach((i, k) => { const s = a + Math.min(0.2, k * 0.03); c.set(`cl:${X.pn}/${i}`, 0, 1, s, s + 0.07).set(`cl:${X.pn}/${i}`, 1, 0, b - 0.05, b); }); if (rows.length) { T.scroll(X, c, rows.slice(0, 14), Math.max(0, a - 0.1)); c.cue('line', a); } return c;
    },
    board(X, c, title, rows, a = 0, b = 0.9, more = {}) {
      const F = X.F, n = F.boards.length, max = more.max || 12, wideC = more.wide || 54, R = rows.length > max ? [...rows.slice(0, max - 1), { t: `… et ${rows.length - max + 1} de plus`, tone: 'dim' }] : rows;
      F.boards.push({ title: cut(title.replace(/`/g, ''), 50), rows: R.map(r => ({ ...r, t: cut(r.t, wideC) })), ...more }); if (X.bn !== undefined) c.set('bd:' + X.bn, 1, 0, a, a + 0.08); c.set('bd:' + n, 0, 1, a, a + 0.12);
      R.forEach((r, i) => { const s = a + 0.12 + (b - a - 0.2) * i / Math.max(1, R.length); c.set(`br:${n}:${i}`, 0, 1, s, s + 0.07); if (i < 8) c.cue('line', s, i); }); if (more.curve) c.set('cv:' + n, 0, 1, a + 0.15, b);
      X.bn = n; X.bf = boardFocus(F.boards[n]); if (c.focus === AT.board || c.focus && Array.isArray(c.focus[0]) && c.focus[0][1] === YB) c.focus = X.bf; return n;
    },
    settle(X, c, state, a = 0.35, b = 0.8, only = null) {
      const next = X.L.W.facts(state, X.L), diff = [];
      new Set([...X.cur.keys(), ...next.keys()]).forEach(k => { if (only && !only(k)) return; const x = X.cur.has(k), y = next.has(k); if (x !== y) diff.push([k, y ? 1 : 0]); else if (x && altered(X.cur.get(k), next.get(k))) diff.push([k, 2]); });
      diff.forEach(([k, on], i) => { const s = a + (b - a) * 0.4 * i / Math.max(1, diff.length), e = s + (b - a) * 0.6; if (on === 2) { c.set('rev:' + k, 0, 1, s, e); X.cur.set(k, next.get(k)); return; } if (on && X.S.had(k)) c.set('rev:' + k, 0, 1, s, s + 0.001); c.set(k, 1 - on, on, s, e); if (on) X.cur.set(k, next.get(k)); else X.cur.delete(k); });
      if (diff.length) c.cue(diff.some(l => l[1]) ? 'land' : 'drop', b); return diff.length;
    }
  };
  // Une visite guidée : [titre, texte, lieu (clé, ou début de clé suivi de *), lignes à surligner ou action]
  function tour(X, L, cat) {
    L.forEach(([title, words, where, what], i) => {
      const at = /\*$/.test(where || '') ? [...X.cur.keys()].find(x => x.startsWith(where.slice(0, -1))) || 'all' : where, c = T.say(X, title, words, at);
      if (cat && !i) { T.typed(c); if (X.files[cat] !== undefined) T.open(X, c, cat); T.go(X, c, 'code', 'cli', cat, 0.45, 0.95, 'warm'); }
      if (what instanceof RegExp) T.mark(X, c, what); else if (what) what(c, X); else if (at && X.cur.has(at)) c.glow(at, 0.1, 0.9);
      if (cat) T.print(X, c, X.left / (L.length - i));
    });
    const l = L[L.length - 1]; X.done(l[0], l[1]);
  }
  // Le squelette d'un film : prépare X, laisse `tell(X, acts)` raconter, puis pose l'état final
  function film(ctx, L, { run, tell, TOURS, gate, first }) {
    const F = new Scene3d.Film(), before = ctx.before, r = ctx.cmd ? run(ctx.cmd, before) : null, acts = r ? r.acts : [], S = world(L, before, acts.map(a => a.S).filter(Boolean), ctx.after), G = geometry(L, S), key = `${L.n}:${ctx.i + 1}`;
    Object.assign(F, { panels: [], boards: [], gates: [], world: S, geo: G });
    const X = { F, ctx, L, S, G, key, state: before, files: { ...before.files }, cur: L.W.facts(before, L), left: ctx.out.length, pn: -1, held: new Set(), run: r };
    X.done = (a, b) => { F.done = [a, b]; }; F.gates.push(gate(X, acts)); X.gn = 0;
    const names = Object.keys(before.files), open = first ? first(X, names) : names.find(f => ctx.cmd && ctx.cmd.includes(f)) || names[0]; if (open) X.pn = T.panel(X, open, before.files[open]);
    if (ctx.waiting) F.chapter(0.01, 'À toi', 'Tape la commande pour voir ce qu\'elle fait ici. En attendant, touche un objet pour savoir ce que c\'est.', null); else if (!ctx.cmd) { if (TOURS[key]) tour(X, TOURS[key]); else F.chapter(1, 'À retenir', 'La scène suit ce qui vient de se passer.', null); } else if (!acts.length) { T.typed(T.say(X, 'Commande lancée', 'Voici sa réponse.', 'cli')); T.print(X, T.say(X, 'La réponse', 'Elle est affichée dans le terminal.', 'cli'), X.left); } else tell(X, acts);
    const end = F.chapters[F.chapters.length - 1], n = ctx.waiting ? 0 : T.settle(X, end, ctx.after, 0.1, 0.6);
    if (n && ctx.cmd) F.untold = nb(n, 'objet'); if (X.left && ctx.cmd) end.print(X.left, 0.3, 0.95);
    T.clear(X, end, 0.94, 0.99); if (!F.done) F.done = [end.title, end.text]; F.home = [[10, 4.6, 0.8], 780]; return F;
  }

  // ------------------------------------------------------------------------
  // La page : essais libres, découpe de la commande, étapes
  // ------------------------------------------------------------------------
  const SIGNS = { '|': 'Envoie la sortie à la commande suivante, au lieu de l\'afficher.', '&&': 'Lance la suite seulement si la première a réussi.', ';': 'Puis lance la suite, dans tous les cas.', '>': 'Écrit la sortie dans ce fichier.', '>>': 'Ajoute la sortie à la fin de ce fichier.', '<': 'Donne le contenu de ce fichier à la commande.', '2>&1': 'Joint les messages d\'erreur à la sortie normale.' };
  // Découpe sans perdre un caractère : ce qui est entre guillemets reste entier
  function split(cmd) { const out = []; let cur = '', quote = ''; for (let i = 0; i < cmd.length; i++) { const c = cmd[i]; if (c === '\\' && quote !== '\'') { cur += c + (cmd[++i] || ''); continue; } if (quote) { cur += c; if (c === quote) quote = ''; } else if (c === '\'' || c === '"') { quote = c; cur += c; } else if (c === ' ') { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; }
  const strip = w => w.replace(/^(['"])([\s\S]*)\1$/, '$2');
  // D = { CMDS, OPTS: { nom: { option: aide } }, FLAG (options sans valeur), plain(mot, nom, rang, précédents), sub(option, mot, ctx) → mots plus fins }
  function words(cmd, ctx, D, dropFor) {
    const here = /^(cat) (> \S+) (<<'?\w+'?[\s\S]*)$/.exec(cmd); if (here) return [{ text: here[1], help: 'Ici, `cat` recopie ce qui suit.' }, { text: here[2], short: '>', help: 'Écrit le texte dans ce fichier.' }, { text: here[3], short: '<<', help: 'Tout ce qui suit, jusqu\'au mot de fin, est le texte du fichier.' }];
    const raw = split(cmd), out = []; let name = '', n = 0, past = []; const reset = () => { name = ''; n = 0; past = []; };
    for (let i = 0; i < raw.length; i++) {
      const w = raw[i], end = /;$/.test(w) && w.length > 1 && !/^['"].*['"]$/.test(w), b = end ? w.slice(0, -1) : w, tail = end ? ' Le `;` enchaîne sur la suite.' : '', add = x => out.push(x);
      if (!w) { if (out.length) out[out.length - 1].text += ' '; else add({ text: '' }); continue; }
      const re = /^(2>|>>|>|<)(\S*)$/.exec(b);
      if (re && b !== '2>&1') { const t = re[2] ? '' : raw[++i] || '', z = (re[2] || t).replace(/;$/, ''); add({ text: t ? `${w} ${t}` : w, short: re[1], help: z === '/dev/null' ? re[1] === '2>' ? 'Jette les messages d\'erreur.' : 'Jette la sortie : elle n\'intéresse personne ici.' : (SIGNS[re[1]] || '').replace('ce fichier', q(z)) }); if (/;$/.test(t || w)) reset(); continue; }
      if (SIGNS[b]) { add({ text: w, help: SIGNS[b] + tail }); if (b !== '2>&1') reset(); continue; }
      if (!name) { const e = /^([A-Za-z_]+)=/.exec(b); if (e) { add({ text: w, short: e[1] + '=', help: `Donne une valeur à ${q('$' + e[1])}.` + tail }); continue; } name = b; add({ text: w, help: (D.CMDS[b] || 'Une commande.') + tail }); if (end) reset(); continue; }
      if (b[0] === '-' && b.length > 1) {
        const eq = /^(--[\w.-]+)=(.*)$/.exec(b), key = eq ? eq[1] : b, O = D.OPTS[name] || {}, h = O[key] || (/^-\d+$/.test(b) ? `Garde ${b.slice(1)} ligne${b === '-1' ? '' : 's'}.` : /^-c\d/.test(b) && name === 'cut' ? `Garde les caractères ${b.slice(2).replace('-', ' à ')}.` : /^-f\d/.test(b) ? `Garde le morceau n° ${b.slice(2)}.` : /^-d./.test(b) && name === 'cut' ? `Coupe à chaque ${q(b.slice(2))}.` : ''), takes = !eq && !(D.FLAG[name] || []).includes(b) && /\{v\}/.test(h);
        const parts = !eq && D.sub && raw[i + 1] !== undefined && D.sub(name, b, raw[i + 1], ctx); if (parts) { add({ text: w, help: (O[key + '+'] || h).replace('{v}', '…') }); i++; parts.forEach(add); past.push(b); if (/;$/.test(raw[i]) && !/^['"].*['"]$/.test(raw[i])) reset(); continue; }
        const val = eq ? eq[2] : takes ? strip((raw[i + 1] || '').replace(/;$/, '')) : '';
        const text = takes && raw[i + 1] !== undefined ? `${w} ${raw[++i]}` : w, x = { text, short: takes || eq ? key : undefined, help: h.replace('{v}', cut(val.replace(/`/g, '\''), 44)) + (/;$/.test(text) && !/^['"].*['"]$/.test(raw[i]) ? ' Le `;` enchaîne sur la suite.' : ''), drop: dropFor ? dropFor(text, ctx) : undefined }; add(x); past.push(b); if (/;$/.test(text) && !/['"]$/.test(text)) reset(); continue;
      }
      const fine = D.sub && D.sub(name, null, b, ctx, n); if (fine) { fine.forEach(add); n++; continue; }
      add({ text: w, help: (D.plain(strip(b), name, n, past, raw[i - 1]) || '') + tail }); n++; past.push(b); if (end) reset();
    }
    return out.map(w => { ['help', 'drop', 'short'].forEach(k => { if (!w[k]) delete w[k]; }); return w; });
  }

  // spec : { run, Films, World, TRIES, READS, D, info(id, film, end, add), noise(acts, cmd) → vrai si l'essai n'apprend rien, DROP }
  function create(root, lesson, hooks, spec) {
    const W = spec.World, L = plan(lesson, W), beforeOf = i => lesson.steps[i].state.was || (i > 0 ? lesson.steps[i - 1] : lesson.steps[0]).state;
    const simulate = (cmd, state) => { const r = spec.run(cmd, state); return { after: r.state, out: r.out, sure: r.sure, code: r.code }; };
    // Un essai est proposé si la scène sait le calculer, et s'il montre quelque chose
    function worth(cmd, state) {
      const at = (spec.TRIES[L.n] || []).find(x => x[1] === cmd); if (at && at[2] && !at[2](state)) return false;
      const own = new Set([...cmd.matchAll(/(?:^|\s)([A-Z_]+)=/g)].map(m => m[1])); if (!/'[^']*\$/.test(cmd) && [...cmd.matchAll(/\$\{?([A-Z_]{3,})/g)].some(m => !own.has(m[1]) && state.vars[m[1]] === undefined)) return false;
      const r = spec.run(cmd, state); if (!r.sure || !r.acts.length || spec.noise && spec.noise(r, cmd, state)) return false;
      return spec.READS.test(cmd) || r.code !== 0 || !!at && /\bessai\b/.test(at[3] || '') || JSON.stringify(r.state) !== JSON.stringify(state) || r.acts.some(a => a.a && a.a.err);
    }
    function tries(state, ctx) {
      if (ctx.idle && ctx.waiting) return []; const all = (spec.TRIES[L.n] || []).filter(([, cmd]) => cmd !== ctx.cmd && worth(cmd, state)).map(([label, cmd]) => ({ label, cmd }));
      const k = all.length > 4 && !ctx.free ? ctx.i % all.length : 0; return [...all.slice(k), ...all.slice(0, k)].slice(0, 4);
    }
    // Ce que donnerait la même commande sans cette option
    function dropFor(text, ctx) { if (!ctx.cmd || !spec.DROP || !spec.DROP.test(text)) return undefined; const cmd = ctx.cmd.replace(' ' + text, ''); if (cmd === ctx.cmd || !worth(cmd, ctx.before)) return undefined; const r = simulate(cmd, ctx.before); return r.out.join('\n') !== ctx.out.join('\n') ? { cmd, before: ctx.before, after: r.after, out: r.out } : undefined; }
    function info(id, film, end) {
      const A = end ? film.world.after : film.world.before, acts = [], add = (label, cmd) => { if (end && acts.length < 2 && worth(cmd, A)) acts.push({ label, cmd }); };
      if (id.startsWith('fi:')) { const p = id.slice(3); add('Le lire', 'cat ' + p); const i = spec.info(id, film, end, add, A) || {}; return { title: p, text: i.text || 'Un fichier de ton poste.', code: 'cat ' + p, tries: acts }; }
      if (id.startsWith('va:')) { const n = id.slice(3), v = film.world.data.get(id).now.v; add('L\'afficher', `echo $${n}`); const i = spec.info(id, film, end, add, A) || {}; return { title: '$' + n, text: `${i.text || 'Une variable du shell.'} Elle vaut ${q(cut(v.replace(/\s+/g, ' '), 90))}.`, code: `echo $${n}`, tries: acts }; }
      const p = film.panels[0], i = spec.info(id, film, end, add, A); if (i) return { ...i, tries: acts };
      if (id === 'panel' && p) return { title: p.title, text: 'Le contenu du fichier ouvert. S\'il est long, seules les lignes utiles sont montrées.', code: 'cat ' + p.title };
      return id === 'code' ? { title: 'Ton poste', text: 'Tes fichiers et les variables du shell. Rien n\'en sort tant qu\'une commande ne l\'envoie pas.', code: 'ls' } : null;
    }
    let geo = null; const decor = { film: ctx => { const f = spec.Films.film(ctx, L); geo = f.geo; return f; }, draw, view, spot: id => geo.spot(id), info, words: (cmd, ctx) => words(cmd, ctx, spec.D, dropFor), tries, simulate, ...spec.decor };
    const player = root && Scene3d.createPlayer(root, decor, hooks);
    function context(i, waiting) { const s = lesson.steps[i], before = beforeOf(i); return waiting ? { i, cmd: null, out: [], before, after: before, idle: true, waiting: true } : { i, cmd: s.cmd || null, out: s.out || [], before, after: s.state, idle: !s.cmd }; }
    // mode : 'wait' (commande à taper), 'play' (joue le film), 'end' (étape déjà vue)
    return { live: true, decor, context, player, step(i, mode, typed) { player.show({ ...context(i, mode === 'wait'), shown: typed }, mode === 'play' && !sceneMotionOff() ? 'play' : 'end'); }, stop() { if (player) player.stop(); } };
  }
  return { plan, world, geometry, altered, codeRows, draw, view, boardFocus, boardSize, cut, chars, resOf, wall, quad, fade, hex, MAXR, YP, YB, XB, CH, TONE, T, tour, film, create, split, strip, q, nb, list };
})();
