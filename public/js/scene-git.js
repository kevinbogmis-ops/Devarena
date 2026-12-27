// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LE DÉCOR GIT
// Devant : ton dossier et l'index. Au milieu : le dépôt local, une file de commits reliés à leur parent,
// avec des étiquettes (les branches) plantées dessus. Au fond, en hauteur : le dépôt en ligne.
// État d'une étape (dans courses.json) :
//   { repo, work: [{ name, s: 'new'|'mod'|'ok'|'conflict'|'ignored' }], index: [noms], commits: [{ id, msg, lane, parents, files }],
//     refs: { main: id, 'origin/main': id, 'v1.0': id }, head: 'main' | '' (détaché, alors at: id), remote: [ids] }
//   et ce que complète tools/course-src/git-states.js : gh, up, more, del, lost, stash, config, keys, hook, marks, pr, issues.
// Les films sont dans scene-git-films.js. Dépend de scene3d.js.
// ==========================================================================

const GitWorld = (() => {
  const { iso, mix, tint } = Scene3d;
  const B = 1.05, PITCH = 1.75, H = 0.6;       // un commit : côté, écart, hauteur
  const ZM = 1.1;                              // hauteur du dépôt en ligne
  const LINE = 13, TEXT = 3;                   // message d'un commit : caractères par ligne, place au sol
  const PAPER = { new: '#76d275', mod: '#e3b765', ok: '#c9cfdd', conflict: '#ea6b6f', ignored: '#5b6478' };
  const STATUS = { new: 'nouveau', mod: 'modifié', ok: 'à jour', conflict: 'en conflit', ignored: 'ignoré' };

  const isTag = n => /^v\d/.test(n);
  const isTrack = n => /^(origin|upstream)\//.test(n);
  function hue(n) {
    if (isTag(n)) return '#e3b765';
    if (isTrack(n)) return '#8fa3c8';
    if (n === 'main') return '#5ad1c0';
    return ['#9d8df1', '#e08a6d', '#5b9cf5'][[...n].reduce((s, c) => s + c.charCodeAt(0), 0) % 3];
  }
  const headId = s => s.head ? (s.refs || {})[s.head] : s.at;
  // Le commit a fait-il partie de l'histoire de tip ? (tip compris)
  function history(s, tip) {
    const by = new Map([...(s.commits || []), ...(s.more || [])].map(c => [c.id, c])), seen = new Set(), todo = [tip];
    while (todo.length) { const id = todo.pop(); if (!id || seen.has(id)) continue; seen.add(id); (by.get(id)?.parents || []).forEach(p => todo.push(p)); }
    return seen;
  }

  // --- La commande, découpée ---
  const VALUED = /^(-m|-am|-C|-t|-b|-c)$/;
  const TWO = { bisect: 1, remote: 1, stash: 1, auth: 1 };
  const tokens = cmd => String(cmd || '').match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
  const bare = t => t.replace(/"([^"]*)"|'([^']*)'/g, (m, a, b) => a !== undefined ? a : b);
  function parse(cmd) {
    const raw = tokens(cmd), p = { tool: raw[0] || '', verb: '', opts: [], args: [], words: [], raw: String(cmd || '') };
    p.get = (...ks) => { const o = p.opts.find(x => ks.includes(x.k)); return o && o.v; };
    if (!/^(git|gh)$/.test(p.tool)) { p.args = raw.slice(1).map(bare); return p; }
    let i = 1;
    p.verb = raw[i++] || '';
    if (TWO[p.verb] && raw[i] && !raw[i].startsWith('-')) p.verb += ' ' + raw[i++];
    p.words.push({ raw: raw.slice(0, i), verb: true });
    for (; i < raw.length; i++) {
      const t = raw[i], value = VALUED.test(t) && !(t === '-c' && p.verb !== 'switch') && raw[i + 1] !== undefined, attached = /^-S./.test(t);
      if (!t.startsWith('-')) { p.args.push(bare(t)); p.words.push({ raw: [t] }); continue; }
      const o = { k: attached ? '-S' : t, v: value ? bare(raw[i + 1]) : attached ? bare(t.slice(2)) : true, raw: raw.slice(i, i + (value ? 2 : 1)) };
      if (value) i++;
      p.opts.push(o);
      p.words.push(o);
    }
    return p;
  }

  // --- Le plan, fixé pour toute la leçon ---
  function plan(lesson) {
    const L = { id: lesson.id, files: new Map(), index: new Map(), col: new Map(), meta: new Map(), lanes: 1, cols: 3, lost: false, sites: [], lonely: false, config: false, keys: false, stash: false, hook: false };
    const low = (used, from) => { let i = from; while (used.has(i)) i++; return i; };
    lesson.steps.forEach(({ state: s, cmd }) => {
      (s.work || []).forEach(f => { if (!L.files.has(f.name)) L.files.set(f.name, L.files.size); });
      [...(s.index || []), ...(s.del || [])].forEach(n => { if (!L.index.has(n)) L.index.set(n, L.index.size); });
      const all = [...(s.commits || []), ...(s.more || [])];
      all.forEach(c => {
        L.meta.set(c.id, c);
        if (c.lane) L.lanes = 2;
        if (L.col.has(c.id)) return;
        const used = new Set(all.map(x => L.col.get(x.id)).filter(x => x !== undefined));
        L.col.set(c.id, low(used, Math.max(-1, ...(c.parents || []).map(p => L.col.get(p) ?? -1)) + 1));
      });
      L.cols = Math.max(L.cols, ...[...L.col.values()].map(v => v + 1));
      if (s.lost || /--amend|rebase|reset/.test(cmd || '')) L.lost = true;
      if (s.gh && !L.sites.includes('gh')) L.sites.push('gh');
      if (s.up && !L.sites.includes('up')) L.sites.push('up');
      if ((s.more || []).length) L.lonely = true;
      ['config', 'keys', 'stash', 'hook'].forEach(k => { if (s[k]) L[k] = true; });
      if (s.repo) L.repo = true;
    });
    if (/-(5|6)$/.test(lesson.id)) L.cols += 1; // une place pour les essais
    if (lesson.id === 'git-28') L.cols = 6; // le commit ouvert prend de la place
    if (/-(1|2|3|4|21|23)$/.test(lesson.id)) { L.lost = L.lost || lesson.id !== 'git-1'; L.cols = Math.max(4, L.cols); }
    return L;
  }

  function geometry(L) {
    const lostY = 0.4, lane0 = L.lost ? 1.8 : 0.5, laneY = l => lane0 + 1.5 * l;
    const DR = laneY(L.lanes - 1) + B + 0.25 + TEXT + 0.45, WR = 0.7 + PITCH * L.cols + 0.3;
    const DM = 0.5 + 1.5 * (L.lanes - 1) + B + 0.25 + (L.lonely ? TEXT + 0.45 : 0.6), my = l => -1.7 - DM + 0.5 + 1.5 * l;
    const per = L.files.size > 4 ? 3 : Math.max(2, L.files.size), rows = Math.ceil(Math.max(1, L.files.size) / per);
    const FY = DR + 0.9, FD = 1.9 + 1.7 * rows, WW = 0.7 + 1.85 * per, IX = WW + 0.9, WI = 0.7 + 1.75 * Math.max(2, L.index.size), SX = IX + WI + 0.7;
    const G = {
      lostY, laneY, DR, WR, DM, FY, FD, WW, IX, WI, SX, B,
      x: col => 0.7 + PITCH * col,
      site: k => k * (WR + 1),
      my,
      file: n => { const i = L.files.get(n) ?? 0; return [0.55 + 1.85 * (i % per), FY + 1.1 + 1.7 * Math.floor(i / per)]; },
      slot: n => [IX + 0.55 + 1.75 * (L.index.get(n) ?? 0), FY + 1.1],
      cli: [-3.9, FY + 0.4], note: [-3.7, Math.max(0.8, DR - 2.4)], key: [-2.9, FY + 4],
      gate: [IX + WI / 2 - 1.1, DR + 0.45]
    };
    const up = (p, z) => [p[0], p[1], z];
    G.fileMid = n => { const [x, y] = G.file(n); return [x + 0.48, y + 0.06, 0.8]; };
    G.slotMid = n => { const [x, y] = G.slot(n); return [x + 0.48, y + 0.06, 0.8]; };
    G.commitMid = (S, id) => { const [x, y] = cpos(S, L, G, id); return [x + B / 2, y + B / 2, 0.5]; };
    G.siteMid = (S, k, id) => { const c = S.col(id), m = L.meta.get(id) || S.all.get(id) || {}; return [G.site(k) + G.x(c) + B / 2, my(m.lane || 0) + B / 2, ZM + 0.5]; };
    G.cliMid = [-2.7, FY + 1.8, 0.9];
    G.cable = k => [[k ? WR - 0.6 : 1.1, 0.1, 0.1], [k ? WR - 0.6 : 1.1, -0.7, 0.1], [k ? G.site(k) + 1.1 : 1.1, -0.9, ZM * 0.7], [k ? G.site(k) + 1.1 : 1.1, -1.7, ZM]];
    G.toIndex = n => [G.fileMid(n), [G.file(n)[0] + 0.5, FY + FD * 0.5, 1.5], [IX + 0.4, FY + 1.2, 1.4], G.slotMid(n)];
    G.toCli = (from, z = 0.6) => [from, [0, FY + FD * 0.35, z], G.cliMid];
    G.spot = (id, S) => {
      const [k, ...r] = id.split(':'), n = r.join(':');
      if (k === 'w') return G.fileMid(n);
      if (k === 'x') return G.slotMid(n);
      if (k === 'c') return G.commitMid(S, n);
      if (k === 'r') return S && S.refs.some(q => q.name === n) ? up(G.commitMid(S, S.refs.find(q => q.name === n).now || S.refs.find(q => q.name === n).was), 1.2) : [3, 2, 1];
      if (k === 'm') return G.siteMid(S, r[0] === 'up' ? 1 : 0, r[1]);
      return {
        cli: G.cliMid, work: [WW / 2, FY + FD / 2, 0.6], index: [IX + WI / 2, FY + FD / 2, 0.6], repo: [WR / 2, DR / 2, 0.4], front: [IX, FY + 1, 0.4], commit: [IX, FY - 0.6, 0.5],
        gh: [WR / 2, -1.7 - DM / 2, ZM + 0.3], up: [G.site(1) + WR / 2, -1.7 - DM / 2, ZM + 0.3], sky: [WR / 2 + (L.sites.length > 1 ? WR / 2 : 0), -0.8, 0.8], config: up(G.note, 0.8), keys: [-2.2, FY + 4.3, 0.5], stash: [SX + 1, FY + 1.4, 0.7], hook: [G.gate[0] + 1.1, G.gate[1], 0.8], all: [WR / 2 - 1, DR * 0.6, 0.4]
      }[id] || [3, 3, 0.4];
    };
    return G;
  }

  // Où est un commit, à l'instant T (v : valeurs du film) ou à la fin (sans v)
  function cpos(S, L, G, id, v = (k, d) => d) {
    const c = S.commits.find(q => q.id === id) || { lane: (L.meta.get(id) || {}).lane || 0 };
    const lane = mix(c.wasLane ?? c.lane ?? 0, c.lane ?? 0, v('c:' + id + ':lane', 1)), lost = v('c:' + id + ':lost', c.lost ? 1 : 0);
    return [mix(G.x(S.col(id)), G.x(c.lostCol ?? S.col(id)), lost), mix(G.laneY(lane), G.lostY, lost), lost];
  }

  // --- Dessin ---
  const near = (x, y) => x + y;
  function draw(g, film, T) {
    const L = film.plan, G = film.geo, S = film.world, v = (k, d) => film.val(k, T, d);
    const repo = v('repo', S.repo ? 1 : 0);
    slab(g, 0, G.FY, G.WW, G.FD, 0, 'ton dossier', 1, 'work');
    if (L.repo || L.id === 'git-9') {
      outline(g, G.IX, G.FY, G.WI, G.FD, 'index', 1 - repo);
      outline(g, 0, 0, G.WR, G.DR, 'dépôt', 1 - repo);
      slab(g, G.IX, G.FY, G.WI, G.FD, 0, 'index', repo, 'index');
      slab(g, 0, 0, G.WR, G.DR, 0, 'dépôt local (.git)', repo, 'repo', true);
    }
    laptop(g, G);
    L.sites.forEach((k, i) => site(g, L, G, S, S.sites.find(s => s.key === k), i, v));
    S.files.forEach(f => file(g, G, f, v, S.repo || repo > 0.5));
    S.index.forEach(x => sheet(g, G, S, L, x, v));
    S.commits.forEach(c => links(g, S, L, G, c, v));
    S.commits.forEach(c => commit(g, S, L, G, c, v));
    refs(g, S, L, G, v);
    if (L.config) notebook(g, G, S, v);
    if (L.keys) keyring(g, L, G, S, v);
    if (L.stash) shelf(g, G, S, v);
    if (L.hook) hook(g, G, S, v);
    objects(g, S, L, G, v);
  }

  function slab(g, x, y, w, d, z, name, o, id, right) {
    if (o <= 0.01) return;
    const z0 = z - 0.5 - (1 - o) * 2;
    g.box(-200 + y, x, y, z0, w, d, 0.5, z ? '#1a2233' : '#171c29', { line: 1.5, o, id });
    for (let i = 1; i < w; i += 2) g.line(-199 + y, [[x + i, y, z0 + 0.51], [x + i, y + d, z0 + 0.51]], '#eef0f5', 0.6, 0.045 * o);
    for (let i = 1; i < d; i += 2) g.line(-199 + y, [[x, y + i, z0 + 0.51], [x + w, y + i, z0 + 0.51]], '#eef0f5', 0.6, 0.045 * o);
    g.floor(-198 + y, right ? Math.max(x + 0.2, x + w - 0.25 - name.length * 0.215) : x + 0.2, y + d - 0.14, z0 + 0.52, name, 11.5, '#8c94a8', 0.9 * o);
  }
  function outline(g, x, y, w, d, name, o) {
    if (o <= 0.01) return;
    g.line(-120, [[x, y, 0], [x + w, y, 0], [x + w, y + d, 0], [x, y + d, 0], [x, y, 0]], '#8c94a8', 1.2, 0.4 * o, '5 6');
    g.floor(-119, x + 0.2, y + d - 0.14, 0, name + ' : pas encore', 11, '#8c94a8', 0.7 * o);
  }

  function laptop(g, G) {
    const [x, y] = G.cli, lit = g.lit('cli');
    g.box(near(x, y) - 1, x, y, 0, 2.2, 3, 0.16, '#3a4152', { id: 'cli' });
    const lines = [0, 1, 2].map(i => {
      const a = iso(x - 0.4, y + 2.6, 1.75 - i * 0.35), b = iso(x - 0.4, y + 2.6 - [1.9, 1.1, 1.5][i], 1.75 - i * 0.35);
      return `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${i ? '#4a5266' : '#5ad1c0'}" stroke-width="2.4" stroke-linecap="round"/>`;
    }).join('');
    g.raw(near(x, y) - 2, `<g data-id="cli" class="fs-hit">${g.poly([iso(x, y, 0.16), iso(x, y + 3, 0.16), iso(x - 0.5, y + 3, 2.1), iso(x - 0.5, y, 2.1)], '#0e1118', 1, `stroke="${lit > 0.05 ? '#5ad1c0' : '#5b6478'}" stroke-width="1.4"`)}${lines}</g>`);
    g.tag('cli', [x + 0.4, y + 1.4, 2.7], 'Ton terminal', '', 6);
  }

  // Une feuille debout : un fichier, avec quelques lignes de texte
  function page(g, depth, x, y, z, color, { o = 1, id, s = 1, mark = '', folder } = {}) {
    if (o <= 0.01 || s <= 0.02) return;
    if (folder) { g.box(depth, x, y - 0.3, z, 0.95 * s, 0.7 * s, 0.5 * s, tint('#e3b765', 0.55), { o, id }); return; }
    g.box(depth, x, y, z, 0.95 * s, 0.12, 1.25 * s, tint(color, 0.62), { o, id });
    [1.02, 0.8, 0.58, 0.36].forEach((h, i) => {
      const hot = mark === 'mod' && i === 2 ? '#f3d08a' : mark === 'conflict' ? (i < 2 ? '#5ad1c0' : '#9d8df1') : tint(color, 1.45);
      g.line(depth + 0.005, [[x + 0.14 * s, y + 0.13, z + h * s], [x + (0.14 + [0.62, 0.42, 0.55, 0.34][i]) * s, y + 0.13, z + h * s]], hot, mark === 'mod' && i === 2 || mark === 'conflict' ? 3 : 1.6, 0.85 * o);
    });
  }
  function file(g, G, f, v, repo) {
    const k = 'w:' + f.name, o = v(k + ':vis', f.base);
    if (o <= 0.01) return;
    const [x, y] = G.file(f.name), s = v(k + ':rev', 1) > 0.5 || !f.was ? f.now || f.was : f.was, off = s === 'ignored';
    page(g, near(x, y) + 1, x, y, (1 - o) * 1.3, PAPER[s], { o: off ? o * 0.55 : o, id: k, mark: s, folder: f.name.endsWith('/') });
    g.tag(k, [x + 0.5, y, 1.75 + (1 - o) * 1.3], f.name, repo ? (f.name.endsWith('/') && s === 'new' ? 'dossier' : s === 'ok' ? '' : STATUS[s]) : '', s === 'ok' ? 2.5 : 2);
  }
  // Une copie dans l'index. fly : trajet depuis le dossier ; go : elle entre dans le commit
  function sheet(g, G, S, L, x, v) {
    const k = 'x:' + x.name, o = v(k + ':vis', x.base);
    if (o <= 0.01) return;
    const a = v(k + ':fly', 1), go = v(k + ':go', 0), from = G.file(x.name), to = G.slot(x.name), into = S.target ? cpos(S, L, G, S.target, v) : to;
    let px = mix(from[0], to[0], a), py = mix(from[1], to[1], a), pz = Math.sin(a * Math.PI) * 1.5;
    if (go > 0) { px = mix(px, into[0] + 0.3, go); py = mix(py, into[1] + 0.5, go); pz = Math.sin(go * Math.PI) * 1.8 + 0.4 * go; }
    page(g, a < 1 || go > 0 ? 300 : near(px, py) + 1, px, py, pz, x.del ? '#ea6b6f' : '#76d275', { o: x.del ? o * 0.6 : o, id: k, s: 1 - 0.55 * go });
    if (go < 0.1) g.tag(k, [px + 0.5, py, pz + 1.75], x.name, x.del ? 'à supprimer' : 'préparé', 2.2);
  }

  const wrap = msg => {
    const out = [''];
    String(msg).split(' ').forEach(w => {
      if ((out[out.length - 1] + ' ' + w).trim().length <= LINE || !out[out.length - 1]) out[out.length - 1] = (out[out.length - 1] + ' ' + w).trim(); else out.push(w);
    });
    const cut = out.slice(0, 3).map(l => l.length > LINE + 2 ? l.slice(0, LINE + 1) + '…' : l);
    if (out.length > 3) cut[2] = cut[2].replace(/…$/, '').slice(0, LINE) + '…';
    return cut;
  };
  // Le message, écrit au sol devant le commit
  function words(g, depth, x, y, z, msg, o) {
    if (o <= 0.02) return;
    const size = 10.5, lines = wrap(msg);
    lines.forEach((l, i) => g.floor(depth, x + 0.34 + 0.42 * i + (3 - lines.length) * 0.16, y + 0.2 + l.length * size * 0.62 / 34, z, l, size, '#c9cfdd', 0.85 * o, 'y'));
  }

  const colorOf = c => c.lane ? '#7c6fd0' : '#3d8f84';
  function block(g, depth, x, y, z, c, { o = 1, id, color, seal = 0 } = {}) {
    g.box(depth, x, y, z, B, B, H, color || colorOf(c), { o, id });
    const p = iso(x + 0.14, y + 0.72, z + H);
    g.raw(depth + 0.003, `<text transform="matrix(0.866,0.5,-0.866,0.5,${p[0].toFixed(1)},${p[1].toFixed(1)})" font-size="11.5" font-weight="500" fill="#eef0f5" fill-opacity="${(0.95 * o).toFixed(2)}" class="fs-floor">${c.id}</text>`);
    if (seal > 0.01) { const q = iso(x + B, y + B / 2, z + H / 2); g.raw(depth + 0.004, `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${(9 * seal).toFixed(1)}" fill="#e3b765" stroke="#7a5c1e" stroke-width="1.4" fill-opacity="${o}"/>`); }
  }
  function links(g, S, L, G, c, v) {
    const o = v(`c:${c.id}:vis`, c.base), t = v(`c:${c.id}:link`, 1);
    if (o <= 0.01) return;
    const [x, y, lost] = cpos(S, L, G, c.id, v);
    (c.parents || []).forEach((p, i) => {
      if (!S.commits.some(q => q.id === p)) return;
      const seen = v(`c:${p}:vis`, S.commits.find(q => q.id === p).base), [px, py] = cpos(S, L, G, p, v);
      if (seen <= 0.01) return;
      const a = [x + 0.1, y + B / 2, 0.16], b = [px + B - 0.05, py + B / 2, 0.16], m = a[0] - 0.55, lit = v('hl:l:' + c.id, 0);
      const path = Math.abs(a[1] - b[1]) < 0.05 ? [a, b] : [a, [m, a[1], 0.16], [m, b[1], 0.16], b];
      g.cable(-8 + near(x, y) * 0.001, path, lit > 0.3 ? '#eef0f5' : lost > 0.5 ? '#5b6478' : i ? '#7c6fd0' : colorOf(c), 3.6, t, o * (1 - 0.55 * lost));
    });
  }
  function commit(g, S, L, G, c, v) {
    const k = 'c:' + c.id, o = v(k + ':vis', c.base);
    if (o <= 0.01) return;
    const [x, y, lost] = cpos(S, L, G, c.id, v), z = (1 - v(k + ':land', 1)) * 1.7, d = near(x, y) + B;
    const m = v('mark:' + c.id, c.mark ? 1 : 0) > 0.5 ? c.mark || c.wasMark : '';
    block(g, z > 0.05 ? 250 : d, x, y, z, c, { o: o * (1 - 0.6 * lost), id: k, color: m === 'bad' ? '#a8484d' : m === 'good' ? '#3f8f4d' : lost > 0.5 ? '#5b6478' : undefined, seal: c.signed ? v(k + ':seal', 1) : 0 });
    words(g, -7, x, G.laneY(L.lanes - 1) + B + 0.25, 0.02, c.msg, o * (1 - lost) * (z > 0.8 ? 0 : 1));
    if (m) g.tag(k, [x - 0.45, y + 1.35, z + 0.4], m === 'bad' ? 'mauvais' : 'bon', '', 1.2); // à gauche, pour laisser l'identifiant lisible
    else g.tag(k, [x + B / 2, y + B / 2, z + H + 0.35], c.msg.length > 26 ? c.msg.slice(0, 25) + '…' : c.msg, lost > 0.5 ? 'sans étiquette' : c.id, 99);
  }

  // --- Les étiquettes ---
  // Rang d'une étiquette sur son commit : les branches en bas, les repères du distant au-dessus
  const order = n => n === 'main' ? 0 : isTrack(n) ? 3 : isTag(n) ? 2 : 1;
  function level(list, name, side) {
    const at = list.find(r => r.name === name)[side];
    return list.filter(r => r[side] === at).sort((a, b) => order(a.name) - order(b.name) || a.name.localeCompare(b.name)).findIndex(r => r.name === name);
  }
  const height = n => H + 1.15 + 0.98 * n;
  const SIDE = 1.3; // le nom d'une étiquette s'écrit à droite de son drapeau, pour ne pas cacher les commits d'avant
  function flag(g, id, name, x, y, z, base, o, small, rank, lit) {
    if (o <= 0.01) return;
    const c = hue(name), d = near(x, y) + 1.4 + z * 0.01;
    g.line(d, [[x, y, base], [x, y, z]], tint(c, 0.8), 2, 0.9 * o);
    g.raw(d + 0.002, `<g opacity="${o.toFixed(2)}" ${g.attr(id)}>${g.poly([iso(x, y, z - 0.12), iso(x + 1, y, z - 0.3), iso(x, y, z - 0.56)], c, isTrack(name) ? 0.35 : 0.95, `stroke="${lit ? '#ffffff' : tint(c, 1.2)}" stroke-width="${lit ? 2 : 1}" stroke-linejoin="round"`)}</g>`);
    g.tag(id, [x + SIDE, y - SIDE, z - 0.2], name, small, rank);
  }
  function refs(g, S, L, G, v) {
    const spot = (r, side) => { const id = r[side] || r.now || r.was, [x, y] = cpos(S, L, G, id, v); return [x + B / 2, y + B / 2, height(level(S.refs, r.name, r[side] ? side : r.now ? 'now' : 'was'))]; };
    const where = {}, h = v('head', 1), moving = v('level', 1);
    S.refs.forEach(r => {
      const o = v(`r:${r.name}:vis`, r.base);
      const a = r.was ? spot(r, 'was') : null, b = r.now ? spot(r, 'now') : a, t = r.was && r.now && r.was !== r.now ? v(`r:${r.name}:at`, 1) : moving, from = a || b;
      const p = [mix(from[0], b[0], t), mix(from[1], b[1], t), mix(from[2], b[2], t) + (r.was !== r.now ? Math.sin(t * Math.PI) * 0.9 : 0)];
      where[r.name] = p;
      const on = S.head.now === r.name && h > 0.5 || S.head.was === r.name && h <= 0.5;
      flag(g, 'r:' + r.name, r.name, ...p, H, o, on ? 'HEAD' : isTag(r.name) ? 'version' : '', on ? 0.5 : isTrack(r.name) ? 1.6 : 1, on || g.lit('r:' + r.name) > 0.3);
    });
    // HEAD : là où tu te trouves
    const pin = side => { const n = S.head[side]; if (n && where[n]) return where[n]; const id = S.head[side + 'At']; if (!id) return null; const [x, y] = cpos(S, L, G, id, v); return [x + B / 2, y + B / 2, height(S.refs.filter(r => r[side] === id).length)]; };
    const a = pin('was'), b = pin('now') || a, o = v('headvis', b ? 1 : 0);
    if (!b || o <= 0.01) return;
    const f = a || b, x = mix(f[0], b[0], h), y = mix(f[1], b[1], h), R = 0.78;
    g.line(-6, [[x - R, y - R, 0.03], [x + R, y - R, 0.03], [x + R, y + R, 0.03], [x - R, y + R, 0.03], [x - R, y - R, 0.03]], '#eef0f5', 2.2, 0.85 * o);
    const free = h > 0.5 ? !S.head.now : !S.head.was && S.head.wasAt;
    if (free) flag(g, 'head', 'HEAD', x, y, mix(f[2], b[2], h), H, o, 'détaché', 0.4, true);
  }

  // --- Le dépôt en ligne ---
  function site(g, L, G, S, s, i, v) {
    if (!s) return;
    const o = v('site:' + s.key, s.base);
    const link = v('link:' + s.key, s.link ? 1 : 0), x0 = G.site(i), y0 = -1.7 - G.DM;
    if (o <= 0.01) return;
    slab(g, x0, y0, G.WR, G.DM, ZM, `${s.name ? 'GitHub : ' + s.name : 'GitHub'}`, o, s.key, true);
    g.cable(-150, G.cable(i), v('ssh', s.link === 'ssh' ? 1 : 0) > 0.5 ? '#e3b765' : '#8fa3c8', 5, link, o);
    if (link > 0.6) g.tag('link:' + s.key, [G.cable(i)[2][0], -0.8, 0.9], s.key === 'up' ? 'upstream' : 'origin', v('ssh', s.link === 'ssh' ? 1 : 0) > 0.5 ? 'ssh' : 'https', 3);
    const at = id => { const m = L.meta.get(id) || S.all.get(id) || {}; return [x0 + G.x(S.col(id)), G.my(m.lane || 0), m]; };
    s.commits.forEach(c => {
      const a = v(`m:${s.key}:${c.id}`, c.base) * o;
      if (a <= 0.01) return;
      const [x, y, m] = at(c.id), z = ZM + (1 - a) * 1.2;
      (m.parents || []).forEach(p => {
        const q = s.commits.find(e => e.id === p);
        if (!q || v(`m:${s.key}:${p}`, q.base) < 0.5) return;
        const [px, py] = at(p), A = [x + 0.1, y + B / 2, ZM + 0.16], D = [px + B, py + B / 2, ZM + 0.16], mid = A[0] - 0.55;
        g.cable(-140, Math.abs(A[1] - D[1]) < 0.05 ? [A, D] : [A, [mid, A[1], A[2]], [mid, D[1], A[2]], D], '#6f83a8', 3.2, a, a);
      });
      block(g, near(x, y) + B - 40, x, y, z, { ...m, id: c.id }, { o: a, id: `m:${s.key}:${c.id}`, color: m.lane ? '#5d5a8f' : '#4a6382' });
      if (!S.commits.some(q => q.id === c.id) || v(`c:${c.id}:vis`, S.commits.find(q => q.id === c.id).base) < 0.5) words(g, -39, x, G.my(L.lanes - 1) + B + 0.25, ZM + 0.02, m.msg || '', a);
      g.tag(`m:${s.key}:${c.id}`, [x + B / 2, y + B / 2, z + 0.9], m.msg || c.id, 'en ligne', 99);
    });
    s.refs.forEach(r => {
      const spot = side => { const id = r[side] || r.now || r.was, [x, y] = at(id); return [x + B / 2, y + B / 2, ZM + height(level(s.refs, r.name, r[side] ? side : r.now ? 'now' : 'was'))]; };
      const a = spot('was'), b = spot('now'), t = v(`mr:${s.key}:${r.name}:at`, 1), vis = v(`mr:${s.key}:${r.name}:vis`, r.base) * o;
      if (vis <= 0.01) return;
      const p = a.map((q, k) => mix(q, b[k], t)), c = hue(r.name), d = near(p[0], p[1]) - 38;
      g.line(d, [[p[0], p[1], ZM + H], p], tint(c, 0.8), 2, 0.9 * vis);
      g.raw(d + 0.002, `<g opacity="${vis.toFixed(2)}" ${g.attr(`mr:${s.key}:${r.name}`)}>${g.poly([iso(p[0], p[1], p[2] - 0.12), iso(p[0] + 1, p[1], p[2] - 0.3), iso(p[0], p[1], p[2] - 0.56)], c, 0.95, `stroke="${tint(c, 1.2)}"`)}</g>`);
      g.tag(`mr:${s.key}:${r.name}`, [p[0] + SIDE, p[1] - SIDE, p[2] - 0.2], r.name, '', 1.8);
    });
    if (s.key === 'gh' && S.pr) bridge(g, S, at, v);
    if (s.key === 'gh') S.issues.forEach(q => {
      const a = v('issue', q.base), open = v('issue:open', q.open ? 1 : 0) > 0.5, x = x0 + G.WR - 2.4, y = y0 + 0.6;
      page(g, near(x, y) - 39, x, y, ZM + (1 - a) * 1.2, open ? '#76d275' : '#9d8df1', { o: a, id: 'issue' });
      if (a > 0.3) g.tag('issue', [x + 0.5, y, ZM + 1.8], 'Issue #' + q.n, open ? 'ouverte' : 'fermée', 1.5);
    });
  }
  // La Pull Request : un pont proposé entre deux branches
  function bridge(g, S, at, v) {
    const o = v('pr', S.pr.base);
    if (o <= 0.01) return;
    const from = at(S.pr.tip), to = at(S.pr.root), a = [from[0] + B / 2, from[1] + B / 2], b = [to[0] + B / 2, to[1] + B / 2], path = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16 * o; const bow = Math.sin(t * Math.PI); path.push([mix(a[0], b[0], t) - bow, mix(a[1], b[1], t) + bow, ZM + H + 0.1 + bow * 0.9]); } // le pont passe à gauche des étiquettes
    const st = v('pr:state', 1) > 0.5 ? S.pr.state : S.pr.was || S.pr.state;
    g.line(-20, path, { open: '#e3b765', approved: '#76d275', merged: '#9d8df1' }[st], 4, 0.9, st === 'open' ? '7 7' : '');
    g.tag('pr', [mix(a[0], b[0], 0.5) - 2.4, mix(a[1], b[1], 0.5) + 2.4, ZM + H + 1.2], 'Pull Request #' + S.pr.n, { open: 'ouverte', approved: 'approuvée', merged: 'fusionnée' }[st], 0.8);
  }

  // --- Le reste du matériel ---
  function notebook(g, G, S, v) {
    const [x, y] = G.note, n = S.config.length;
    g.box(near(x, y), x, y, 0, 2.1, 0.2, 1.7, '#4a4333', { id: 'config' });
    S.config.forEach((c, i) => { const t = v('config:' + i, 1); if (t > 0.01) g.line(near(x, y) + 0.01 + i * 0.001, [[x + 0.2, y + 0.21, 1.4 - i * 0.27], [x + 0.2 + (0.7 + 0.16 * (c.length % 6)) * t, y + 0.21, 1.4 - i * 0.27]], v('hl:config:' + i, 0) > 0.2 ? '#f3d08a' : '#c9b98a', 3, 1); });
    g.tag('config', [x + 1, y, 2.15], '~/.gitconfig', n ? n + ' réglage' + (n > 1 ? 's' : '') : 'vide', 1.4);
  }
  // Une clé : un anneau et une tige
  function key(g, depth, x, y, z, color, o, id, s = 1) {
    if (o <= 0.01) return;
    const p = iso(x, y, z + 0.3), q = iso(x + 1 * s, y, z + 0.3);
    g.raw(depth, `<g opacity="${o.toFixed(2)}" ${g.attr(id)}><line x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q[0].toFixed(1)}" y2="${q[1].toFixed(1)}" stroke="${color}" stroke-width="5" stroke-linecap="round"/><line x1="${(q[0] - 3).toFixed(1)}" y1="${(q[1] - 2).toFixed(1)}" x2="${(q[0] - 3).toFixed(1)}" y2="${(q[1] + 8).toFixed(1)}" stroke="${color}" stroke-width="4" stroke-linecap="round"/><circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="9" fill="#11141c" stroke="${color}" stroke-width="5"/></g>`);
  }
  function keyring(g, L, G, S, v) {
    const K = S.keys, [x, y] = G.key, d = near(x, y);
    if (K.token) { const o = v('k:token', 1); key(g, d, x + 0.4, y, 0.3 + (1 - o), '#e3b765', o, 'k:token'); g.tag('k:token', [x + 2.6, y - 1, 0.5], 'Jeton', 'rangé', 1.5); return; }
    if (K.agent) { const o = v('k:agent', 1); g.box(d - 0.5, x - 0.3, y - 0.1, 0, 2.3, 0.7, 0.35, '#2b3a4d', { o, id: 'k:agent' }); g.tag('k:agent', [x + 1.6, y + 4.2, 0], 'Agent SSH', '', 3); }
    if (K.priv) { const o = v('k:priv', 1); key(g, d, x, y, v('k:loaded', K.loaded ? 1 : 0) * 0.35 + (1 - o), '#ea6b6f', o, 'k:priv'); g.tag('k:priv', [x + 2.9, y - 1, 0.5], 'Clé privée', 'reste ici', 1.5); }
    if (K.pub) { const o = v('k:pub', 1); key(g, d + 2, x + 0.2, y + 1.7, 1 - o, '#5ad1c0', o, 'k:pub'); g.tag('k:pub', [x + 3, y + 0.8, 0.4], 'Clé publique', '.pub', 1.6); }
    const hub = v('k:hub', K.hub ? 1 : 0), hx = L.sites.length ? G.WR - 1.7 : 0;
    if (hub > 0.01 && L.sites.length) { key(g, -30, hx, -1.7 - G.DM + 0.6, ZM + (1 - hub), '#5ad1c0', hub, 'k:hub'); g.tag('k:hub', [hx + 0.5, -1.7 - G.DM + 0.6, ZM + 1.1], 'Clé publique', 'enregistrée', 1.5); }
  }
  function shelf(g, G, S, v) {
    const x = G.SX, y = G.FY, o = v('stash', S.stash.length ? 1 : 0);
    slab(g, x, y, 2.4, G.FD, 0, 'réserve', 1, 'stash');
    if (o <= 0.01) return;
    const t = v('stash:at', 1), from = G.file(S.stash[0] || 'app.py'), px = mix(from[0], x + 0.6, t), py = mix(from[1], y + 1.1, t);
    page(g, t < 1 ? 300 : near(px, py) + 1, px, py, Math.sin(t * Math.PI) * 1.8, '#e3b765', { o, id: 'stash', mark: 'mod' });
    g.tag('stash', [px + 0.5, py, 1.75 + Math.sin(t * Math.PI) * 1.8], 'stash@{0}', 'de côté', 1.5);
  }
  // Le hook : un portique entre l'index et le dépôt
  function hook(g, G, S, v) {
    const [x, y] = G.gate, on = v('hook', S.hook === 'on' ? 1 : 0), bad = v('hook:bad', 0), color = bad > 0.3 ? '#ea6b6f' : on > 0.5 ? '#76d275' : '#5b6478', d = near(x, y) + 2;
    [0, 2.1].forEach(k => g.box(d + k * 0.01, x + k, y - 0.1, 0, 0.18, 0.2, 1.7, tint(color, 0.7), { id: 'hook' }));
    g.box(d + 0.05, x, y - 0.1, 1.7, 2.28, 0.2, 0.2, color, { id: 'hook' });
    if (bad > 0.05) g.glass(d + 0.04, [[x + 0.18, y, 0], [x + 2.1, y, 0], [x + 2.1, y, 1.7], [x + 0.18, y, 1.7]], '#ea6b6f', 'hook', bad);
    g.tag('hook', [x + 1.1, y, 2.3], 'pre-commit', on > 0.5 ? 'actif' : 'pas exécutable', 1.3);
  }
  // Un commit ouvert : son dossier (tree) et ses fichiers (blobs)
  function objects(g, S, L, G, v) {
    const o = v('obj:tree', S.open ? S.open.tree : 0);
    if (o <= 0.01 || !S.open) return;
    const [x, y] = cpos(S, L, G, S.open.id, v), tx = x + 2.6, b = v('obj:blob', S.open.blob);
    g.cable(240, [[x + B, y + 0.5, 0.3], [tx + 0.1, y + 0.5, 0.3]], '#e3b765', 3, o);
    g.box(241, tx, y, 0, B, B, 0.5 * o, '#8a6d33', { o, id: 'obj:tree' });
    g.tag('obj:tree', [tx + 0.5, y + 0.5, 1.1], 'tree', S.open.treeId, 1.2);
    S.open.blobs.forEach(([id, name], i) => {
      const bx = tx + 2.6, by = y - 0.7 + 2.5 * i;
      g.cable(240, [[tx + B, y + 0.5, 0.25], [tx + B + 0.4, y + 0.5, 0.25], [tx + B + 0.4, by + 0.3, 0.25], [bx, by + 0.3, 0.25]], '#c9cfdd', 3, b);
      page(g, 242 + i, bx, by + 0.3, 0, '#c9cfdd', { o: b, id: 'obj:blob' + i });
      g.tag('obj:blob' + i, [bx + 0.5, by + 0.3, 1.7], 'blob ' + id, name, 1.3);
    });
  }

  function view(film) {
    const L = film.plan, G = film.geo, right = Math.max(L.repo || L.id === 'git-9' ? G.WR : 0, L.stash ? G.SX + 2.4 : L.repo ? G.IX + G.WI : G.WW), front = G.FY + Math.max(G.FD, L.keys ? 6.2 : 3.6), back = L.sites.length ? -1.7 - G.DM : L.repo ? 0 : G.DR - 1, wide = L.sites.length ? G.site(L.sites.length - 1) + G.WR : right;
    const pts = [iso(G.cli[0] - 0.6, front - 1), iso(G.cli[0] - 0.6, G.FY, 2.4), iso(0, back, L.sites.length ? 4 : 2.4), iso(wide, back, 3), iso(wide, L.sites.length ? -1.7 : G.DR, 0), iso(right, G.FY + G.FD, -0.5), iso(0, G.FY + G.FD, -0.5)];
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { min: [Math.min(...xs) - 14, Math.min(...ys) - 8], max: [Math.max(...xs) + 14, Math.max(...ys) + 12] };
  }

  return { parse, tokens, plan, geometry, cpos, draw, view, headId, history, isTag, isTrack, hue, STATUS, B, ZM };
})();
