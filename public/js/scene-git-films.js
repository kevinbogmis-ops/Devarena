// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LES FILMS GIT
// Presque tout se résume à trois gestes : une copie va dans l'index, l'index devient un commit,
// une étiquette (branche) change de commit. Les films le montrent, dans les deux sens et à distance.
// Chaque film lit la commande tapée, l'état avant/après et la vraie sortie de la leçon.
// Dépend de scene3d.js et scene-git.js.
// ==========================================================================

const GitFilms = (() => {
  const W = GitWorld;
  const short = (s, n = 34) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const plural = (n, one, many) => `${n} ${n > 1 ? many || one + 's' : one}`;
  const list = a => a.map(x => `\`${x}\``).join(', ');
  const uniq = a => [...new Set(a)];

  // --- Avant et après, réunis : chaque objet sait ce qu'il était et ce qu'il devient ---
  function world(ctx, L) {
    const b = ctx.before, a = ctx.after, S = { repo: a.repo, all: new Map() };
    const by = (l, k = 'name') => new Map((l || []).map(x => [x[k], x]));
    [b, a].forEach(s => [...(s.more || []), ...(s.commits || [])].forEach(c => S.all.set(c.id, c)));
    const fb = by(b.work), fa = by(a.work);
    S.files = uniq([...fb.keys(), ...fa.keys()]).map(name => ({ name, was: fb.get(name)?.s, now: fa.get(name)?.s, base: fa.has(name) ? 1 : 0 }));
    const staged = s => [...(s.index || []).map(n => [n, 1]), ...(s.del || []).map(n => [n, 2])], ib = new Map(staged(b)), ia = new Map(staged(a));
    S.index = uniq([...ib.keys(), ...ia.keys()]).map(name => ({ name, was: ib.get(name), now: ia.get(name), del: (ia.get(name) || ib.get(name)) === 2, base: ia.has(name) ? 1 : 0 }));

    // Les commits sans étiquette restent un moment dans le dépôt : on les montre au fond
    const cb = by(b.commits, 'id'), ca = by(a.commits, 'id'), lb = b.lost || [], la = a.lost || [], back = new Set();
    const meta = id => ca.get(id) || cb.get(id) || S.all.get(id) || L.meta.get(id);
    S.commits = uniq([...cb.keys(), ...lb, ...ca.keys(), ...la]).map(id => {
      const now = ca.has(id), lost = !now && la.includes(id), m = meta(id);
      const c = { ...m, was: cb.has(id) || lb.includes(id), now: now || lost, lost, wasLost: !cb.has(id) && lb.includes(id), lane: (now ? ca.get(id) : m).lane || 0, wasLane: (cb.get(id) || m).lane || 0, base: now || lost ? 1 : 0, mark: (a.marks || {})[id], wasMark: (b.marks || {})[id] };
      S.all.set(id, m);
      return c;
    });
    const dyn = new Map();
    S.col = id => L.col.get(id) ?? dyn.get(id) ?? 0;
    [...ca.values()].filter(c => !L.col.has(c.id)).forEach(c => {
      const used = new Set([...ca.keys()].filter(id => id !== c.id && (L.col.has(id) || dyn.has(id))).map(S.col));
      let i = Math.max(-1, ...(c.parents || []).map(S.col)) + 1;
      while (used.has(i)) i++;
      dyn.set(c.id, i);
    });
    S.commits.filter(c => c.lost || c.wasLost || !c.now).forEach(c => { let i = S.col(c.id); while (back.has(i)) i++; back.add(i); c.lostCol = i; });

    const rb = b.refs || {}, ra = a.refs || {};
    S.refs = uniq([...Object.keys(rb), ...Object.keys(ra)]).map(name => ({ name, was: rb[name], now: ra[name], base: ra[name] ? 1 : 0 }));
    const pin = s => W.headId(s) ? { name: s.head || '', at: W.headId(s) } : {};
    S.head = { was: pin(b).name, wasAt: pin(b).at, now: pin(a).name, nowAt: pin(a).at };

    S.sites = L.sites.map(key => {
      const x = b[key], y = a[key], ids = s => key === 'gh' ? s.remote || [] : (s.up || {}).commits || [], refB = (x || {}).refs || {}, refA = (y || {}).refs || {}, ci = ids(b), cn = ids(a);
      return {
        key, name: (y || x || {}).name || '', was: !!x, now: !!y, base: 1, link: (y || {}).link, wasLink: (x || {}).link,
        commits: uniq([...ci, ...cn]).map(id => ({ id, was: ci.includes(id), now: cn.includes(id), base: cn.includes(id) ? 1 : 0 })),
        refs: uniq([...Object.keys(refB), ...Object.keys(refA)]).map(name => ({ name, was: refB[name], now: refA[name], base: refA[name] ? 1 : 0 }))
      };
    });
    S.stash = (a.stash || []).length ? a.stash : [];
    S.wasStash = b.stash || [];
    S.config = a.config || b.config || [];
    S.keys = a.keys || {};
    S.hook = a.hook;
    S.issues = (a.issues || []).map(q => ({ ...q, base: 1, was: (b.issues || [])[0] }));
    if (a.pr) {
      const refs = a.gh.refs, tip = refs[a.pr.from] || (S.all.get(refs[a.pr.to]).parents || [])[1], root = a.pr.state === 'merged' ? (b.gh.refs || {})[a.pr.to] : refs[a.pr.to];
      S.pr = { ...a.pr, base: 1, was: (b.pr || {}).state, tip, root: root === refs[a.pr.to] && a.pr.state === 'merged' ? S.all.get(root).parents[0] : root };
    }
    if (L.id === 'git-28' && a.repo) { const n = ctx.waiting ? ctx.i - 1 : ctx.i; S.open = { id: S.head.nowAt, treeId: 'a84a', blobs: [['95f5', 'README.md'], ['a125', 'app.py']], tree: n >= 1 ? 1 : 0, blob: n >= 2 ? 1 : 0 }; }

    // Ce qui change : chaque film doit tout raconter
    const T = S.todo = new Set(), diff = (k, x, y) => { if (JSON.stringify(x) !== JSON.stringify(y)) T.add(k); };
    diff('repo', !!b.repo, !!a.repo);
    S.files.forEach(f => diff('w:' + f.name, f.was, f.now));
    S.index.forEach(x => diff('x:' + x.name, x.was, x.now));
    S.commits.forEach(c => { diff('c:' + c.id, [c.was, c.wasLost], [c.now, c.lost]); if (c.was && c.now) diff('lane:' + c.id, c.wasLane, c.lane); diff('mark:' + c.id, c.wasMark, c.mark); });
    S.refs.forEach(r => diff('r:' + r.name, r.was, r.now));
    diff('head', [S.head.was, S.head.wasAt], [S.head.now, S.head.nowAt]);
    S.sites.forEach(s => { s.commits.forEach(c => diff(`m:${s.key}:${c.id}`, c.was, c.now)); s.refs.forEach(r => diff(`mr:${s.key}:${r.name}`, r.was, r.now)); diff('link:' + s.key, s.wasLink, s.link); });
    diff('stash', (b.stash || []).length, (a.stash || []).length);
    S.config.forEach((c, i) => { if (i >= (b.config || []).length) T.add('config:' + i); });
    Object.keys(S.keys).forEach(k => diff('k:' + k, !!(b.keys || {})[k], !!S.keys[k]));
    diff('hook', b.hook, a.hook);
    diff('pr', b.pr, a.pr);
    diff('issue', b.issues, a.issues);
    return S;
  }

  // --- Le tournage ---
  function film(ctx, L, G) {
    const F = new Scene3d.Film(), S = world(ctx, L), out = ctx.out || [];
    Object.assign(F, { plan: L, geo: G, world: S, i: ctx.i });
    const X = { F, S, L, G, out, ctx, p: W.parse(ctx.cmd), all: out.join('\n') };
    X.msg = id => `« ${short((S.all.get(id) || L.meta.get(id) || {}).msg, 40)} »`;
    X.commit = id => S.commits.find(c => c.id === id);
    X.born = S.commits.filter(c => c.now && !c.was);
    X.site = k => S.sites.find(s => s.key === k);
    // Cadrages
    const reach = (w, d) => (w + d) * 29.4 + 90;
    Object.assign(X, { REPO: ['repo', Math.max(560, reach(G.WR, G.DR))], FRONT: ['front', Math.max(600, reach(G.IX + G.WI, G.FD) + 40)], MID: ['commit', Math.max(660, reach(G.IX + G.WI, G.FD + 3))], SKY: ['sky', Math.max(720, reach(G.WR * (L.sites.length || 1), G.DM + G.DR) * 0.9)], CLI: [[-1, G.FY + 1, 0.6], 560], ALL: null });
    F.home = X.REPO;
    if (!ctx.cmd) lecture(X);
    else {
      (PICK[X.p.verb && X.p.tool !== 'gh' ? X.p.verb : X.p.tool] || other)(X);
      settle(X);
    }
    if (!F.done) { const c = F.chapters[F.chapters.length - 1]; F.done = [c.title, c.text]; }
    return F;
  }
  // Rien ne doit apparaître en douce : un changement oublié ici fait échouer les tests
  function settle(X) {
    if (!X.S.todo.size) return;
    const c = X.F.chapter(1.6, 'Et voilà le résultat', LEFTOVER, X.ALL);
    everything(X, c);
  }
  const LEFTOVER = 'La scène suit ce qui vient de se passer.';

  // --- Les gestes ---
  const take = (X, prefix, f = () => true) => [...X.S.todo].filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length)).filter(f).map(n => { X.S.todo.delete(prefix + n); return n; });
  const steps = (n, a, b) => i => [a + (b - a) * i / Math.max(1, n), a + (b - a) * (i + 1) / Math.max(1, n)];

  // Des copies partent du dossier vers l'index
  function stage(X, c, names, a = 0.05, b = 0.95) {
    const at = steps(names.length, a, b);
    names.forEach((n, i) => {
      const [t0, t1] = at(i);
      X.S.todo.delete('x:' + n);
      if (!X.S.index.some(x => x.name === n)) X.S.index.push({ name: n, base: 0 });
      c.set(`x:${n}:vis`, 0, 1, t0, t0 + 0.02).set(`x:${n}:fly`, 0, 1, t0, t1).glow('w:' + n, t0, t1).cue('send', t0).cue('land', t1, i);
    });
    return c;
  }
  function unstage(X, c, a = 0.2, b = 0.8, f) {
    take(X, 'x:', n => !X.S.index.find(x => x.name === n).now && (!f || f(n))).forEach(n => c.set(`x:${n}:vis`, 1, 0, a, b).cue('drop', a));
    return c;
  }
  // Tout ce qui attend dans l'index entre dans le nouveau commit
  function seal(X, c, id, a = 0.05, b = 0.75) {
    const S = X.S, go = S.index.filter(x => x.was || !x.now && X.used?.includes(x.name)), at = steps(go.length, a, b - 0.15);
    S.target = id;
    go.forEach((x, i) => { const [t0, t1] = at(i), k = 'x:' + x.name; S.todo.delete(k); c.set(k + ':go', 0, 1, t0, t1).set(k + ':vis', 1, 0, t1 - 0.02, t1).cue('send', t0); });
    place(X, c, id, b - 0.3, b);
    take(X, 'w:', n => { const f = S.files.find(x => x.name === n); return f.was && f.now === 'ok'; }).forEach(n => c.set(`w:${n}:rev`, 0, 1, b, b + 0.02));
    return c;
  }
  function place(X, c, id, a, b) {
    X.S.todo.delete('c:' + id);
    return c.set(`c:${id}:vis`, 0, 1, a, a + (b - a) * 0.4).set(`c:${id}:land`, 0, 1, a, b).cue('land', b, X.S.col(id));
  }
  const link = (c, id, a = 0.05, b = 0.6) => c.set(`c:${id}:link`, 0, 1, a, b).cue('line', a);
  // Les étiquettes changent de commit
  function refs(X, c, a = 0.1, b = 0.9, f = () => true) {
    const names = take(X, 'r:', n => f(n)), S = X.S;
    names.forEach(n => {
      const r = S.refs.find(x => x.name === n);
      if (r.was && r.now) c.set(`r:${n}:at`, 0, 1, a, b); else c.set(`r:${n}:vis`, r.now ? 0 : 1, r.now ? 1 : 0, a, r.now ? b : Math.min(b, a + 0.4));
      if (!r.now) c.cue('drop', a);
    });
    if (names.length) c.set('level', 0, 1, a, b).cue('plug', b);
    take(X, 'lane:').forEach(id => c.set(`c:${id}:lane`, 0, 1, a, b));
    if (S.todo.has('head') && f(S.head.now || 'HEAD')) { S.todo.delete('head'); c.set('head', 0, 1, a, b); if (!S.head.wasAt) c.set('headvis', 0, 1, a, b); }
    return c;
  }
  // Le dossier de travail est réécrit
  function files(X, c, a = 0.15, b = 0.85) {
    const names = take(X, 'w:'), at = steps(names.length, a, b);
    names.forEach((n, i) => {
      const f = X.S.files.find(x => x.name === n), [t0, t1] = at(i);
      if (f.was && f.now) c.set(`w:${n}:rev`, 0, 1, t1 - 0.02, t1).glow('w:' + n, t0, t1).cue(f.now === 'conflict' ? 'deny' : 'land', t1, i);
      else c.set(`w:${n}:vis`, f.now ? 0 : 1, f.now ? 1 : 0, t0, t1).cue(f.now ? 'land' : 'drop', f.now ? t1 : t0, i);
    });
    return names;
  }
  // Des commits perdent leur étiquette (ou la retrouvent)
  function shelve(X, c, a = 0.1, b = 0.9) {
    const ids = take(X, 'c:', id => X.commit(id).was);
    ids.forEach(id => {
      const q = X.commit(id);
      if (q.now && !q.lost) c.set(`c:${id}:lost`, 1, 0, a, b).cue('land', b);
      else { c.set(`c:${id}:lost`, 0, 1, a, b).cue('stop', a); if (!q.now) c.set(`c:${id}:vis`, 1, 0, a + (b - a) * 0.7, b); }
    });
    return ids;
  }
  const push1 = (X, key, id) => [X.G.commitMid(X.S, id), ...X.G.cable(key === 'up' ? 1 : 0), X.G.siteMid(X.S, key === 'up' ? 1 : 0, id)];
  // Des commits montent vers le dépôt en ligne
  function upload(X, c, a = 0.05, b = 0.85) {
    const ids = take(X, 'm:gh:', id => X.site('gh').commits.find(q => q.id === id).now), at = steps(ids.length, a, b);
    ids.forEach((id, i) => { const [t0, t1] = at(i); c.send(push1(X, 'gh', id), id, t0, t1).set('m:gh:' + id, 0, 1, t1 - 0.08, t1).cue('land', t1, i); });
    return ids;
  }
  function download(X, c, key, ids, a = 0.05, b = 0.85) {
    const at = steps(ids.length, a, b);
    ids.forEach((id, i) => { const [t0, t1] = at(i); X.S.todo.delete('c:' + id); c.send([...push1(X, key, id)].reverse(), id, t0, t1, 'warm').set(`c:${id}:vis`, 0, 1, t1 - 0.08, t1).set(`c:${id}:link`, 0, 1, t1 - 0.02, Math.min(1, t1 + 0.1)).cue('land', t1, i); });
    return c;
  }
  // Côté GitHub : branches et commits qui changent
  function online(X, c, key, a = 0.1, b = 0.9) {
    const s = X.site(key);
    take(X, `m:${key}:`).forEach(id => { const q = s.commits.find(x => x.id === id); c.set(`m:${key}:${id}`, q.now ? 0 : 1, q.now ? 1 : 0, a, b - 0.2).cue(q.now ? 'land' : 'drop', q.now ? b - 0.2 : a); });
    take(X, `mr:${key}:`).forEach(n => {
      const r = s.refs.find(x => x.name === n);
      if (r.was && r.now) c.set(`mr:${key}:${n}:at`, 0, 1, a + 0.2, b).cue('plug', b); else c.set(`mr:${key}:${n}:vis`, r.now ? 0 : 1, r.now ? 1 : 0, a + 0.2, b).cue(r.now ? 'plug' : 'drop', r.now ? b : a + 0.2);
    });
    return c;
  }
  // Tout ce qui reste à montrer, en une fois
  function everything(X, c) {
    const S = X.S;
    if (S.todo.delete('repo')) c.set('repo', S.repo ? 0 : 1, S.repo ? 1 : 0, 0, 0.4);
    const born = take(X, 'c:', id => !X.commit(id).was);
    born.forEach((id, i) => { place(X, c, id, 0.1 + 0.1 * i, 0.4 + 0.1 * i); c.set(`c:${id}:link`, 0, 1, 0.4 + 0.1 * i, 0.6 + 0.1 * i); });
    shelve(X, c, 0.1, 0.6);
    files(X, c, 0.05, 0.6);
    const add = S.index.filter(x => S.todo.has('x:' + x.name) && x.now && !x.was).map(x => x.name);
    if (add.length) stage(X, c, add, 0.55, 0.95);
    unstage(X, c, 0.1, 0.5);
    take(X, 'x:');
    refs(X, c, 0.5, 0.9);
    S.sites.forEach(s => { online(X, c, s.key); if (S.todo.delete('link:' + s.key)) c.set('link:' + s.key, s.wasLink ? 1 : 0, 1, 0.1, 0.8); });
    take(X, 'config:').forEach(i => c.set('config:' + i, 0, 1, 0.1, 0.6));
    take(X, 'mark:').forEach(id => c.set('mark:' + id, X.commit(id).mark ? 0 : 1, X.commit(id).mark ? 1 : 0, 0.3, 0.6));
    take(X, 'k:').forEach(k => c.set('k:' + k, 0, 1, 0.1, 0.6));
    ['stash', 'hook', 'pr', 'issue'].forEach(k => S.todo.delete(k));
  }

  // La réponse arrive dans le terminal
  function answer(X, title, text, from, d = 1.7) {
    const c = X.F.chapter(d, title, text, X.CLI).send(X.G.toCli(from || X.G.commitMid(X.S, X.S.head.nowAt)), '', 0, 0.45, 'warm').glow('cli', 0.4, 1);
    return c.print(X.out.length, 0.45, 0.95);
  }
  const idsIn = (X, lines) => uniq(lines.map(l => (l.match(/\b([0-9a-f]{4})[0-9a-f]{3,36}\b/) || [])[1]).filter(id => id && X.commit(id)));
  // Le regard passe d'un commit à l'autre
  function walk(X, c, ids, a = 0, b = 1, hot) {
    const at = steps(ids.length, a, b);
    ids.forEach((id, i) => { const [t0, t1] = at(i); c.glow('c:' + id, t0, hot && hot.includes(id) ? 1 : t1).cue('read', t0, i); if (i < ids.length - 1) c.glow('l:' + id, t0, t1); });
    return c;
  }
  const me = X => X.S.head.now || 'HEAD';

  // --- Dossier et index ---
  function init(X) {
    const c = X.F.chapter(2.6, 'Git crée un dossier caché, `.git`'.replace(/`/g, ''), 'Tout l\'historique tiendra là : le dépôt, et l\'index qui prépare le prochain commit. Efface ce dossier, et il ne reste que tes fichiers.', X.ALL);
    X.S.todo.delete('repo');
    c.set('repo', 0, 1, 0.1, 0.8).cue('wall', 0.1, 0).cue('wall', 0.4, 4);
    X.F.chapter(2.2, 'Tes fichiers n\'ont pas bougé', `${list(X.S.files.map(f => f.name))} est toujours là, au même endroit. Git le voit, mais ne le suit pas encore.`, X.FRONT).glow('w:app.py', 0.1, 0.9).print(X.out.length, 0.1, 0.5);
    X.F.done = ['Le dépôt est prêt, et vide', 'Rien n\'est encore enregistré. Il faudra préparer un fichier, puis créer un premier commit.'];
  }
  function status(X) {
    const { S, F, G, all } = X, wide = X.p.get('-s'), gh = X.site('gh');
    const c = F.chapter(2.4, 'Git compare les trois zones', 'Le dernier commit avec l\'index, puis l\'index avec ton dossier. Il regarde, il ne change rien.', X.MID);
    if (S.head.nowAt) c.glow('c:' + S.head.nowAt, 0, 0.4).cue('read', 0, 0);
    S.index.forEach(x => c.glow('x:' + x.name, 0.3, 0.6));
    S.files.forEach((f, i) => c.glow('w:' + f.name, 0.45, 0.95).cue('read', 0.45 + 0.08 * i, 2 + i));
    if (/behind/.test(all)) F.chapter(2, 'Un repère a avancé', '`origin/main` est plus loin que `main`. Git compte les commits entre les deux : tu as un commit de retard.', X.REPO).glow('r:origin/main', 0, 0.5).glow('r:main', 0.4, 1);
    else if (gh && gh.refs[0] && S.refs.some(r => r.name === 'origin/main') && gh.refs.find(r => r.name === 'main').now !== S.refs.find(r => r.name === 'origin/main').now) F.chapter(2.6, 'Il ne demande rien à GitHub', '`origin/main` est un souvenir : la position de `main` lors de ta dernière synchronisation. Le nouveau commit en ligne lui échappe.', X.SKY).glow('r:origin/main', 0, 0.6).glow('m:gh:' + gh.refs.find(r => r.name === 'main').now, 0.4, 1);
    if (S.files.some(f => f.now === 'ignored' && f.was !== 'ignored')) files(X, F.chapter(2, 'Il lit le `.gitignore`'.replace(/`/g, ''), 'Chaque nom est comparé aux règles. Ce qui correspond est écarté, sans être supprimé.', X.FRONT));
    const off = S.files.filter(f => f.now === 'ignored').length;
    const [t, s] = /Unmerged|unmerged/.test(all) ? ['Un fichier attend ta décision', '`both modified` : modifié des deux côtés. Et la sortie de secours est écrite juste au-dessus : `git merge --abort`.']
      : /behind/.test(all) ? ['Un commit de retard', 'Il peut être rattrapé par une avance rapide : tu n\'as rien de ton côté qui gêne.']
      : /up to date/.test(all) ? ['« À jour »… avec ce qu\'il connaît', 'Git ne ment pas, il ignore. Pour savoir ce qui se passe en ligne, il faut d\'abord un `git fetch`.']
      : wide && off ? ['Les fichiers ignorés ont disparu de la liste', `${plural(off, 'élément')} : toujours dans ton dossier, mais Git n'en parle plus. Le \`.gitignore\`, lui, se commite.`]
      : wide ? ['« ?? » : pas encore suivi', 'Git voit tout, y compris ce qui n\'a rien à faire dans l\'historique : le journal, les secrets, le dossier généré.']
      : ['`app.py` n\'est pas suivi'.replace(/`/g, ''), 'Git le voit et te donne même la commande suivante, entre parenthèses.'];
    answer(X, t, s, G.fileMid(S.files[0].name));
  }
  function add(X) {
    const { S, F, G, p, all } = X;
    if (p.get('-h')) { F.chapter(1.4, 'Git lit son propre manuel', 'Tout est sur ta machine : l\'aide marche aussi sans connexion.', X.CLI).glow('cli', 0, 1).cue('read', 0.2); answer(X, 'Un rappel court', '`-h` : les options principales, une ligne chacune. `git help add` ouvre le manuel complet.', [0.5, G.FY + 1, 0.4]); return; }
    const names = S.index.filter(x => S.todo.has('x:' + x.name) && x.now).map(x => x.name), one = names[0] || p.args[0];
    if (p.get('-p')) {
      F.chapter(2.4, 'Git découpe tes changements', 'Il montre un morceau à la fois et te demande : on le prépare ? Tu réponds `y` ou `n`.', X.FRONT).glow('w:' + one, 0, 1).cue('read', 0.1, 0).cue('read', 0.5, 3).print(Math.ceil(X.out.length / 2), 0.2, 0.9);
      stage(X, F.chapter(2.2, '`y` : le premier morceau part'.replace(/`/g, ''), 'Seule la correction de `login()` est copiée dans l\'index.', X.FRONT), names);
      F.chapter(1.8, '« n » : le second reste ici', '`logout()` attend dans ton dossier. Le même fichier est donc à la fois préparé et modifié.', X.FRONT).glow('w:' + one, 0, 1).cue('deny', 0.2).print(Math.floor(X.out.length / 2), 0.1, 0.8);
      F.done = ['Un fichier, deux commits à venir', 'L\'index garde ce que tu lui as donné, pas ce que le fichier est devenu.'];
      return;
    }
    if (!names.length) { F.chapter(1.6, 'Rien à préparer', 'Le contenu est déjà le même dans l\'index.', X.FRONT).glow('w:' + one, 0, 1); return; }
    const fresh = S.files.filter(f => !f.was && f.now).map(f => f.name);
    if (fresh.length) files(X, F.chapter(1.4, 'Tu viens de créer ' + fresh[0], 'Il est dans ton dossier. Le dernier commit, lui, est parti sans lui.', X.FRONT), 0.1, 0.6);
    const solved = X.ctx.before.commits?.some(q => W.headId(X.ctx.before) !== q.id) && X.L.id === 'git-16';
    if (/CRLF/.test(all)) F.chapter(2, 'Git repère les fins de ligne', '`notes.txt` finit ses lignes à la manière de Windows. Le réglage `core.autocrlf` demande de les enregistrer à la manière de Linux.', X.FRONT).glow('w:' + one, 0, 1).cue('read', 0.2).print(X.out.length, 0.3, 0.8);
    stage(X, F.chapter(1.6 + 0.7 * names.length, names.length > 1 ? `${names.length} copies partent dans l'index` : 'Une copie part dans l\'index', solved ? 'Pour un conflit, `git add` veut dire : « j\'ai tranché, voici la version à garder ».' : 'Git photographie le contenu à cet instant. Ton fichier ne bouge pas, et l\'index garde cette version-là.', X.FRONT), names);
    const skip = S.files.filter(f => f.now === 'ignored');
    if (skip.length && p.args[0] === '.') { const c = F.chapter(1.8, 'Le reste est laissé de côté', `${list(skip.map(f => f.name))} : le \`.gitignore\` les écarte, même avec un point qui veut dire « tout ».`, X.FRONT); skip.forEach((f, i) => c.glow('w:' + f.name, 0.1 * i, 0.9).cue('deny', 0.1 + 0.2 * i)); }
    if (F.chapters.length < 2) { const c = F.chapter(1.5, solved ? 'Pour Git, c\'est tranché' : 'L\'original et sa copie', solved ? 'Le fichier n\'est plus marqué en conflit. La fusion est prête à être enregistrée.' : 'Deux exemplaires, pour l\'instant identiques. Seul celui de droite partira dans le commit.', X.FRONT); names.forEach(n => c.glow('w:' + n, 0, 0.6).glow('x:' + n, 0.3, 1)); c.cue('read', 0.2); }
    F.done = solved ? ['Le conflit est réglé', 'Il manque le commit qui termine la fusion.'] : ['Prêt pour le prochain commit', `Si tu modifies encore ${one ? '`' + one + '`' : 'un fichier'}, il faudra refaire \`git add\` : l'index ne suit pas ton dossier.`];
  }
  function commit(X) {
    const { S, F, G, p, out, ctx } = X, amend = p.get('--amend'), empty = p.get('--allow-empty'), born = X.born[0], branch = S.head.now, n = out.length;
    const waiting = S.index.filter(x => x.was).map(x => x.name);
    if (p.get('-am') || p.get('-a')) { X.used = S.files.filter(f => f.was === 'mod').map(f => f.name); stage(X, F.chapter(1.6, '-a prépare à ta place', 'Tous les fichiers déjà suivis et modifiés passent dans l\'index. Un fichier nouveau, lui, aurait été oublié.', X.FRONT), X.used); } else if (born && !waiting.length && !amend && !empty) { X.used = [S.files[0].name]; stage(X, F.chapter(1.8, 'Tu écris le code, puis git add', `\`${X.used[0]}\` est modifié, une copie part dans l'index. Le geste habituel, en accéléré.`, X.FRONT), X.used); }
    if (S.hook === 'on') {
      const gate = [G.gate[0] + 1.1, G.gate[1], 0.7], c = F.chapter(2.2, 'Le hook passe d\'abord', 'Avant d\'enregistrer, Git lance `pre-commit`. Le script lit ce qui attend dans l\'index et cherche un `TODO`.', X.MID).send([G.slotMid(waiting[0] || 'login.py'), gate], waiting[0], 0.05, 0.6, born ? 'ok' : 'bad').glow('hook', 0.4, 1);
      if (!born) {
        c.set('hook:bad', 0, 0, 0, 0.01);
        F.chapter(2, 'Il en trouve un : refusé', 'Le script se termine par autre chose que 0. Git s\'arrête là : aucun commit, et l\'index reste comme il était.', X.MID).set('hook:bad', 0, 1, 0, 0.2).set('hook:bad', 1, 0, 0.75, 1).cue('deny', 0.05).print(n, 0.2, 0.6);
        F.done = ['Commit refusé', 'Rien n\'est perdu. Termine le travail, refais `git add`, puis recommence.'];
        return;
      }
    }
    if (!born) {
      F.chapter(1.8, 'L\'index est vide', 'Un commit enregistre ce qui est dans l\'index, pas ce qui est dans ton dossier. Ici, il n\'y a rien à enregistrer.', X.FRONT).glow('index', 0, 1).cue('deny', 0.4);
      answer(X, 'Pas de commit', 'Git te le dit et propose la suite : `git add` d\'abord.', G.spot('index', S));
      return;
    }
    if (amend) {
      const old = S.commits.find(q => q.was && !q.wasLost && (q.lost || !q.now)), c = F.chapter(2, 'L\'ancien commit perd sa place', `Un commit ne se modifie jamais. Git met ${X.msg(old.id)} de côté et va en fabriquer un autre au même endroit.`, X.REPO);
      shelve(X, c);
    }
    const two = born.parents.length > 1, count = (born.files || []).length;
    seal(X, F.chapter(2.2, amend ? 'Un nouveau commit le remplace' : waiting.length && S.index.every(x => x.del) ? 'La suppression devient un commit' : waiting.length > 1 ? 'L\'index devient un commit' : 'La copie devient un commit', amend ? (waiting.length ? 'Même message, plus le fichier oublié. Son contenu a changé, donc son identifiant aussi.' : 'Même contenu, autre message : il lui faut quand même un nouvel identifiant.') : empty ? 'Sans aucun changement, juste pour voir l\'historique avancer. `--allow-empty` l\'autorise.' : `Une photo complète du projet (${plural(count || 1, 'fichier')}), un message, un auteur, une date. Son identifiant est calculé à partir de tout ça.`, X.MID), born.id);
    if (born.signed) F.chapter(1.8, 'Le sceau', '`-S` : Git signe le commit avec ta clé privée. Quiconque a ta clé publique peut vérifier que c\'est bien toi.', X.REPO).set(`c:${born.id}:seal`, 0, 1, 0.2, 0.5).cue('plug', 0.5).glow('k:priv', 0, 0.5);
    const c = F.chapter(2, two ? 'Relié à ses deux parents' : born.parents.length ? 'Relié à son parent' : 'Le tout premier', (two ? 'Un commit de fusion se souvient des deux lignes.' : born.parents.length ? `Il retient celui d'avant, ${X.msg(born.parents[0])}. C'est cette chaîne qui forme l'historique.` : 'Il n\'a pas de parent : l\'historique commence ici.') + (branch ? ` Puis l'étiquette \`${branch}\` ${S.head.wasAt ? 'avance' : 'se pose'} dessus.` : ''), X.REPO);
    link(c, born.id, 0, 0.4);
    refs(X, c, 0.4, 0.9);
    c.print(n, 0.5, 0.9);
    F.done = amend ? ['Remplacé, pas corrigé', 'C\'est pour ça qu\'on ne le fait que sur un commit pas encore poussé : les autres auraient gardé l\'ancien.']
      : two ? ['La fusion est terminée', 'Les deux lignes sont réunies, avec la version que tu as choisie.']
      : ctx.i === 1 && X.L.id === 'git-2' || !born.parents.length ? ['Ton premier point de sauvegarde', 'Tu pourras toujours y revenir, quoi que devienne ton dossier.']
      : S.refs.some(r => r.name === 'main') && branch !== 'main' && branch ? ['Seule ta branche a avancé', '`main` n\'a pas bougé. C\'est tout l\'intérêt : ton travail en cours ne la touche pas.']
      : ['Enregistré', `\`${branch}\` montre maintenant ${X.msg(born.id)}. L'index est vide, prêt pour la suite.`];
  }
  function diff(X) {
    const { S, F, G, p } = X, staged = p.get('--staged') || p.get('--cached'), n = (S.files.find(f => f.now === 'mod') || S.files[0]).name, head = S.head.nowAt;
    const c = F.chapter(2.4, staged ? 'L\'index face au dernier commit' : 'Ton dossier face à l\'index', staged ? 'Qu\'est-ce qui partira au prochain commit ? Git compare la copie préparée avec celle du dernier commit.' : 'Qu\'as-tu changé sans le préparer ? Git compare, ligne par ligne, ton fichier avec la dernière version qu\'il connaît.', staged ? X.MID : X.MID);
    const a = staged ? G.slotMid(n) : G.fileMid(n), b = staged || !S.index.some(x => x.now && x.name === n) ? G.commitMid(S, head) : G.slotMid(n);
    c.glow(staged ? 'x:' + n : 'w:' + n, 0, 1).glow('c:' + head, 0.2, 1).send([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2], b], n, 0, 0.45, 'warm').send([b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2], a], 'pareil ?', 0.5, 0.95, 'warm');
    answer(X, X.out.length ? 'Une ligne de différence' : 'Aucune différence', X.out.length ? '`+` : une ligne en plus. `-` serait une ligne en moins. Les lignes sans signe situent l\'endroit.' : 'Rien ne s\'affiche : les deux versions sont identiques.', a);
  }
  function rm(X) {
    const { S, F, p } = X, n = p.args[0], keep = p.get('--cached');
    const c = F.chapter(1.9, keep ? 'Une suppression est préparée' : 'Supprimé, et préparé', keep ? `Dans l'index seulement : au prochain commit, \`${n}\` ne fera plus partie du projet.` : `\`${n}\` quitte ton dossier, et l'index note la suppression. Deux gestes en un.`, X.FRONT);
    S.todo.delete('x:' + n);
    c.set(`x:${n}:vis`, 0, 1, 0.4, 0.8).cue('land', 0.8).print(X.out.length, 0.6, 0.9);
    if (!keep) { files(X, c, 0.05, 0.5); F.chapter(1.6, 'Les anciens commits l\'ont toujours', `Supprimer un fichier ne change pas le passé : \`${n}\` reste dans ceux qui le contiennent.`, X.REPO).glow('c:' + S.head.nowAt, 0, 1).cue('read', 0.1, 2); }
    else files(X, F.chapter(1.7, 'Le fichier reste sur ton disque', 'Git cesse de le suivre, et le `.gitignore` l\'écarte désormais.', X.FRONT), 0.2, 0.7);
    F.done = keep ? ['Oublié par Git, gardé par toi', 'Il reste à commiter. Les anciens commits, eux, contiennent toujours le fichier.'] : ['Il reste à commiter', 'Tant que ce n\'est pas fait, `git restore --staged` puis `git restore` ramènent le fichier.'];
  }
  function mv(X) {
    const { S, F, p } = X, [from, to] = p.args;
    const c = F.chapter(1.8, 'Le fichier change de nom', `\`${from}\` devient \`${to}\` sur ton disque. Le contenu est le même.`, X.FRONT);
    files(X, c, 0.1, 0.8);
    stage(X, F.chapter(1.6, 'Et le changement est préparé', 'Un ajout et une suppression, posés dans l\'index. Git reconnaîtra le renommage en comparant les contenus.', X.FRONT), S.index.filter(x => x.now).map(x => x.name));
    F.done = ['Renommé et préparé', 'Renommer avec un autre outil puis tout préparer donnerait le même résultat.'];
  }
  function restore(X) {
    const { S, F, G, p } = X, n = p.args[0];
    if (p.get('--staged')) {
      unstage(X, F.chapter(1.8, 'La copie quitte l\'index', 'Le contraire de `git add`. Seule la copie préparée est retirée.', X.FRONT));
      F.chapter(1.6, 'Ton fichier est intact', `Tes changements sont toujours dans \`${n}\`. Ils ne partiront simplement pas dans le prochain commit.`, X.FRONT).glow('w:' + n, 0.1, 0.9);
      F.done = ['Retiré de l\'index, rien de perdu', 'Tu peux refaire `git add` quand tu veux.'];
      return;
    }
    F.chapter(2, 'La version enregistrée revient', `Git reprend \`${n}\` tel qu'il le connaît et le recopie dans ton dossier.`, X.MID).send([G.commitMid(S, S.head.nowAt), [G.file(n)[0] + 1, G.FY - 0.5, 1.8], G.fileMid(n)], n, 0.05, 0.85, 'warm').glow('c:' + S.head.nowAt, 0, 0.5);
    files(X, F.chapter(1.6, 'Tes changements sont écrasés', 'Ils n\'étaient enregistrés nulle part : ni index, ni commit. Git ne peut pas les retrouver.', X.FRONT), 0.05, 0.5);
    F.done = ['Le fichier est comme au dernier commit', 'La seule commande de cette leçon qui perd vraiment du travail. À utiliser en connaissance de cause.'];
  }

  // --- Lire l'historique ---
  function log(X) {
    const { S, F, p, out } = X, ids = idsIn(X, out), head = S.head.nowAt, range = p.args.find(a => a.includes('..'));
    if (p.get('-1')) {
      F.chapter(1.6, 'Git part de HEAD', 'Le commit où tu te trouves. `-1` : il s\'arrête au premier.', X.REPO).glow('c:' + head, 0, 1).cue('read', 0.1);
      answer(X, 'Le commit en détail', 'L\'identifiant complet, l\'auteur, la date et le message.');
      return;
    }
    if (p.get('-S')) {
      const seen = S.commits.filter(c => !c.lost).map(c => c.id).reverse();
      walk(X, F.chapter(0.6 + 0.7 * seen.length, 'Git ouvre chaque commit', `Pour chacun, il compte combien de fois \`${p.get('-S')}\` apparaît. Seuls ceux qui ont changé ce nombre sont retenus.`, X.REPO), seen, 0, 1, ids);
      answer(X, `${plural(ids.length, 'commit')} ${ids.length > 1 ? 'ont' : 'a'} touché ce mot`, 'Le plus ancien l\'a introduit. Très utile pour savoir quand une ligne est apparue ou a disparu.');
      return;
    }
    if (range) {
      const [from] = range.split('..'), stop = S.commits.filter(c => !ids.includes(c.id) && !c.lost).pop();
      F.chapter(1.8, 'Deux bornes', `De \`${from}\`, exclu, jusqu'à \`HEAD\`, inclus. Tout ce qui est accessible depuis la seconde mais pas depuis la première.`, X.REPO).glow('c:' + stop.id, 0, 0.6).cue('deny', 0.1).glow('c:' + head, 0.4, 1);
      walk(X, F.chapter(1.8, 'Ce qu\'il y a entre les deux', `${plural(ids.length, 'commit')}, du plus récent au plus ancien.`, X.REPO), ids);
      answer(X, 'Seulement la différence', 'La même écriture marche entre deux branches : `main..feature/login` liste ce que la branche apporte.');
      return;
    }
    const everyone = p.get('--all');
    F.chapter(1.5, everyone ? 'Git part de toutes les étiquettes' : 'Git part de HEAD', everyone ? '`--all` : toutes les branches, pas seulement la tienne.' : 'Le commit où tu te trouves. Il ne connaît que ce chemin-là.', X.REPO).glow('c:' + head, 0, 1).cue('read', 0.1);
    walk(X, F.chapter(0.6 + 0.6 * ids.length, 'Puis il remonte de parent en parent', S.commits.some(c => c.parents.length > 1 && c.now) ? 'Arrivé au commit de fusion, il suit les deux lignes, jusqu\'au tout premier.' : 'Chaque commit connaît celui d\'avant. Il suffit de suivre les liens jusqu\'au tout premier.', X.REPO), ids);
    answer(X, 'Du plus récent au plus ancien', p.get('--graph') ? '`*` est un commit, les traits sont les liens. C\'est la scène que tu vois ici, dessinée avec des caractères.' : 'Un commit par ligne : le début de son identifiant, puis son message.');
  }
  function show(X) {
    const { S, F, p } = X, name = p.args[0], tag = W.isTag(name), id = tag ? S.refs.find(r => r.name === name).now : idsIn(X, X.out)[0];
    if (tag) F.chapter(1.8, 'D\'abord l\'étiquette', `\`${name}\` est annotée : elle a son propre auteur, sa date et son message.`, X.REPO).glow('r:' + name, 0, 1).cue('read', 0.1);
    else F.chapter(2, 'HEAD~1 : un cran en arrière', 'Git part de `HEAD` et remonte d\'un parent. Pas besoin de recopier un identifiant.', X.REPO).glow('c:' + S.head.nowAt, 0, 0.5).glow('l:' + S.head.nowAt, 0.2, 0.7).glow('c:' + id, 0.5, 1).cue('read', 0.1).cue('read', 0.5, 3);
    if (tag) F.chapter(1.6, 'Puis le commit qu\'elle désigne', X.msg(id) + ' : c\'est le contenu exact de la version 1.0.', X.REPO).glow('c:' + id, 0, 1).cue('read', 0.1, 3);
    answer(X, 'Le détail', tag ? 'L\'étiquette, puis le commit et ce qu\'il a changé.' : '`--stat` : les fichiers touchés, sans le détail des lignes.', X.G.commitMid(S, id));
  }
  function tag(X) {
    const { S, F, p } = X, name = p.args[0];
    if (!name) { const c = F.chapter(1.4, 'Git lit ses étiquettes', 'Les versions sont rangées dans le dépôt, à côté des branches.', X.REPO); S.refs.filter(r => W.isTag(r.name)).forEach(r => c.glow('r:' + r.name, 0, 1)); c.cue('read', 0.2); answer(X, 'Une seule version', 'Elle n\'est encore que sur ta machine.'); return; }
    F.chapter(1.4, 'Le commit courant', `${X.msg(S.head.nowAt)} : c'est lui qui devient la version 1.0.`, X.REPO).glow('c:' + S.head.nowAt, 0, 1).cue('read', 0.1);
    refs(X, F.chapter(1.8, `L'étiquette ${name} est posée`, 'Annotée (`-a`) : elle retient qui l\'a posée, quand et pourquoi.', X.REPO), 0.1, 0.7);
    F.done = ['Un nom qui ne bouge plus', 'Au prochain commit, `main` avancera. `v1.0` restera ici : c\'est ce qui la distingue d\'une branche.'];
  }
  function reflog(X) {
    const { S, F, out } = X, order = out.map(l => l.slice(0, 4)).filter(id => X.commit(id));
    F.chapter(1.8, 'Git tient un journal de bord', 'À chaque fois que `HEAD` bouge, une ligne s\'ajoute. Ce journal est sur ta machine, il n\'est jamais poussé.', X.REPO).glow('c:' + S.head.nowAt, 0, 1).cue('read', 0.1);
    walk(X, F.chapter(0.5 * order.length + 0.6, 'Tout ton trajet, à l\'envers', 'Du plus récent au plus ancien. Les commits du fond n\'ont plus d\'étiquette, mais le journal se souvient d\'eux.', X.REPO), order);
    answer(X, 'Le commit perdu est là', `\`HEAD@{3}\` : ${X.msg('081a')}. Un commit sans étiquette reste récupérable plusieurs semaines.`);
  }
  function blame(X) {
    const { S, F, G, out } = X, ids = out.map(l => (l.match(/^\^?([0-9a-f]{4})/) || [])[1]);
    F.chapter(1.5, 'Git prend chaque ligne du fichier', 'Pour chacune, une seule question : quel commit l\'a modifiée en dernier ?', X.FRONT).glow('w:app.py', 0, 1).cue('read', 0.1);
    ids.forEach((id, i) => F.chapter(1.7, `Ligne ${i + 1}`, i ? `Réécrite par ${X.msg(id)}. Voilà notre suspect.` : `Elle date de ${X.msg(id)}, le tout premier commit.`, X.MID).send([G.commitMid(S, id), [G.commitMid(S, id)[0], G.FY - 0.4, 1.6], G.fileMid('app.py')], id, 0.05, 0.85, i ? 'bad' : 'warm').glow('c:' + id, 0, 1));
    answer(X, 'Qui, quand, et dans quel commit', '`prix + qte` au lieu de `prix * qte`. Le commit dit aussi pourquoi : lis son message avant d\'accuser.', G.fileMid('app.py'));
  }

  // --- Branches ---
  function enter(X, text) { // HEAD change de commit : le dossier suit
    const { S, F, G } = X, to = S.head.nowAt, some = [...S.todo].some(k => k.startsWith('w:'));
    const c = F.chapter(some ? 2.2 : 1.8, 'Ton dossier est réécrit', text || (some ? `Git y remet les fichiers de ${X.msg(to)}. Ce qui n'appartient qu'à l'autre branche disparaît du dossier, pas du dépôt.` : `Il correspond maintenant à ${X.msg(to)}. Les noms sont les mêmes, le contenu peut changer.`), X.MID);
    c.send([G.commitMid(S, to), [G.WW / 2, G.FY - 0.4, 1.8], G.spot('work', S)], 'fichiers', 0, 0.45, 'warm');
    if (!files(X, c, 0.4, 0.95).length) S.files.forEach(f => c.glow('w:' + f.name, 0.45, 1));
    return c;
  }
  function sw(X) {
    const { S, F, p, out } = X, fresh = p.get('-c'), name = fresh || p.args[0];
    if (/^fatal/.test(out[0] || '')) { F.chapter(1.6, 'Cette branche n\'existe pas', `Sans \`-c\`, Git cherche une étiquette \`${name}\`. Il n'y en a pas.`, X.REPO).cue('deny', 0.3).glow('repo', 0, 1); answer(X, 'Refusé', '`-c` veut dire « crée-la ». C\'est ce qui évite de créer une branche par faute de frappe.'); return; }
    if (fresh) {
      const c = F.chapter(1.9, 'Une étiquette de plus', `\`${name}\` se pose sur le commit courant. Rien n'est copié : une branche, c'est un nom collé sur un commit.`, X.REPO);
      const head = S.todo.delete('head');
      refs(X, c, 0.1, 0.8);
      const d = F.chapter(1.6, 'Et tu montes dessus', `\`HEAD\` désigne maintenant \`${name}\`. C'est elle qui avancera au prochain commit.`, X.REPO).glow('r:' + name, 0, 1).print(out.length, 0.4, 0.8);
      if (head) d.set('head', 0, 1, 0, 0.5).cue('plug', 0.5);
      F.done = ['Deux étiquettes, un seul commit', 'Les branches se sépareront au prochain commit.'];
      return;
    }
    refs(X, F.chapter(1.7, `HEAD passe sur ${name}`, 'Les branches ne bougent pas : c\'est toi qui te déplaces.', X.REPO).print(out.length, 0.6, 1), 0.1, 0.8);
    enter(X);
    const old = X.site('gh'), late = old && S.refs.find(r => r.name === 'origin/main');
    F.done = late && old.refs[0] && old.refs[0].now !== late.now ? ['« À jour »… d\'après son dernier passage', 'En ligne, `main` a déjà reçu la fusion. Git ne le sait pas encore : il faut un `git pull`.'] : S.head.now === 'main' && S.files.some(f => f.was && !f.now) ? ['Rien n\'est perdu', `${list(S.files.filter(f => f.was && !f.now).map(f => f.name))} est rangé dans le commit de l'autre branche. Il reviendra quand tu y retourneras.`] : [`Tu es sur ${name}`, 'Tes prochains commits iront sur cette ligne.'];
  }
  function branch(X) {
    const { S, F, p, out } = X, locals = S.refs.filter(r => !W.isTrack(r.name) && !W.isTag(r.name));
    const del = p.get('-d') || p.get('-D');
    if (del) {
      const n = p.args[0], r = S.refs.find(q => q.name === n), id = r.was, inside = W.history(X.ctx.before, S.head.wasAt).has(id);
      F.chapter(1.9, 'Garde-fou : est-elle fusionnée ?', inside ? `Le dernier commit de \`${n}\` fait déjà partie de \`${me(X)}\`. Rien ne serait perdu.` : `${X.msg(id)} n'existe que sur \`${n}\`. Sans étiquette, on ne saurait plus le retrouver.`, X.REPO).glow('c:' + id, 0, 1).glow('r:' + n, 0, 1).cue('read', 0.1);
      if (r.now) { answer(X, 'Git refuse', 'Aucune étiquette n\'a bougé. `-D` forcerait la suppression : à garder pour un travail dont tu ne veux vraiment plus.'); return; }
      const c = F.chapter(1.6, 'L\'étiquette est retirée', p.get('-D') && !inside ? 'Le commit reste dans le dépôt, sans étiquette. `git reflog` le retrouverait pendant quelques semaines.' : 'Seulement l\'étiquette. Les commits font partie de l\'historique de `main`, ils y restent.', X.REPO);
      refs(X, c, 0.1, 0.8);
      shelve(X, c, 0.3, 0.9);
      c.print(out.length, 0.4, 0.8);
      return;
    }
    const merged = p.get('--merged'), hit = merged ? locals.filter(r => W.history(X.ctx.after, S.head.nowAt).has(r.now)) : locals;
    const c = F.chapter(2.2, merged ? 'Qui est déjà dans main ?' : 'Git lit ses étiquettes', merged ? 'Il remonte l\'historique de `main` et note les branches dont le dernier commit s\'y trouve.' : 'Pour chaque branche, le commit qu\'elle montre. `*` marque celle où tu es.', X.REPO);
    hit.forEach((r, i) => c.glow('r:' + r.name, 0.1 + 0.25 * i, 1).cue('read', 0.1 + 0.25 * i, i));
    if (merged) S.commits.filter(q => W.history(X.ctx.after, S.head.nowAt).has(q.id)).forEach(q => c.glow('c:' + q.id, 0, 0.9));
    answer(X, merged ? '`fix/typo` peut partir'.replace(/`/g, '') : `${plural(locals.length, 'branche')}`, merged ? 'Son travail est entièrement dans `main`. `feature/panier` n\'est pas dans la liste : elle a un commit d\'avance.' : 'Le nom, le début de l\'identifiant, puis le message du dernier commit.');
  }
  function advance(X, title, text, c) { // avance rapide
    c = c || X.F.chapter(2, title, text, X.REPO);
    refs(X, c, 0.15, 0.7);
    files(X, c, 0.6, 0.95);
    return c;
  }
  function merge(X) {
    const { S, F, p, out } = X, src = p.args[0], b = me(X), was = S.head.wasAt, now = S.head.nowAt, tip = src && (S.refs.find(r => r.name === src) || {}).was;
    if (p.get('--abort')) {
      const c = F.chapter(2, 'La fusion est abandonnée', 'Git remet ton dossier et l\'index comme avant. Les branches, elles, n\'avaient pas bougé.', X.MID);
      unstage(X, c, 0.1, 0.4);
      files(X, c, 0.3, 0.9);
      F.done = ['Retour au calme', 'Rien n\'a été perdu : les deux versions sont toujours dans leurs commits.'];
      return;
    }
    const conflict = S.files.some(f => f.now === 'conflict');
    if (!conflict && was === now) { F.chapter(1.6, 'Déjà à jour', `\`${b}\` contient déjà tout ce que \`${src}\` apporte.`, X.REPO).glow('r:' + src, 0, 1); return; }
    if (!conflict && !X.born.length) {
      F.chapter(2, `${b} n'a rien de nouveau`, `En partant de \`${src}\` et en remontant, Git retombe sur \`${b}\`. Rien à mélanger : il suffit d'avancer.`, X.REPO).glow('c:' + tip, 0, 0.5).glow('l:' + tip, 0.2, 0.8).glow('c:' + was, 0.5, 1).cue('read', 0.1, 3).cue('read', 0.5);
      advance(X, `L'étiquette ${b} avance`, 'Aucun nouveau commit. Les deux étiquettes désignent maintenant le même, et ton dossier suit.').print(out.length, 0.4, 0.9);
      F.done = src.startsWith('upstream') ? ['Ton dépôt local est à jour', 'Ton fork en ligne, lui, ne l\'est pas encore : `git push` l\'y enverra.'] : ['Avance rapide (fast-forward)', 'Le cas le plus simple. Il n\'est possible que si la branche qui reçoit n\'a pas bougé.'];
      return;
    }
    const mine = W.history(X.ctx.before, was), base = [...W.history(X.ctx.before, tip)].filter(id => mine.has(id)).sort((x, y) => S.col(y) - S.col(x))[0];
    F.chapter(2.2, 'Git cherche l\'ancêtre commun', `${X.msg(base)} : le dernier commit partagé, là où les deux lignes se sont séparées.`, X.REPO).glow('c:' + was, 0, 0.5).glow('c:' + tip, 0, 0.5).glow('l:' + was, 0.2, 0.7).glow('l:' + tip, 0.2, 0.7).glow('c:' + base, 0.5, 1).cue('read', 0.05, 4).cue('read', 0.5);
    if (conflict) {
      F.chapter(2, 'La même ligne, deux versions', 'Chaque côté a changé le titre à sa façon. Git ne choisit pas à ta place.', X.REPO).glow('c:' + was, 0, 1).glow('c:' + tip, 0, 1).cue('deny', 0.4);
      files(X, F.chapter(2, 'Il écrit les deux dans ton fichier', 'Séparées par des marqueurs. La fusion est en pause, `main` n\'a pas avancé.', X.FRONT).print(out.length, 0.4, 0.9), 0.1, 0.5);
      F.done = ['Une pause, pas une panne', 'Rien n\'est cassé. À toi de trancher, ou d\'annuler avec `git merge --abort`.'];
      return;
    }
    const id = X.born[0].id, c = F.chapter(2, 'Un commit pour réunir les deux', 'Les changements de chaque côté depuis cet ancêtre sont rassemblés. Ils touchent des endroits différents : aucun conflit.', X.REPO);
    c.send([X.G.commitMid(S, was), X.G.commitMid(S, id)], '', 0, 0.5).send([X.G.commitMid(S, tip), X.G.commitMid(S, id)], '', 0.05, 0.55, 'warm');
    place(X, c, id, 0.45, 0.8);
    const d = F.chapter(2.2, 'Il a deux parents', `L'étiquette \`${b}\` avance dessus, et les fichiers venus de l'autre ligne arrivent dans ton dossier.`, X.REPO).print(out.length, 0.4, 0.9);
    link(d, id, 0, 0.4);
    advance(X, '', '', d);
    F.done = src.startsWith('origin') ? ['Les deux travaux sont réunis', 'Le tien et celui de l\'équipe. Tu contiens tout ce qui est en ligne : le push passera.'] : ['Un commit de fusion', `\`${src}\` n'a pas bougé. Tu peux continuer dessus, ou la supprimer.`];
  }
  function rebase(X) {
    const { S, F, G, p, out } = X, born = X.born.map(c => c.id), olds = S.commits.filter(c => c.was && (c.lost || !c.now || !X.L.id.endsWith('25'))).map(c => c.id);
    if (p.get('-i')) {
      F.chapter(2.4, 'Git te donne la liste', 'Les trois derniers commits, du plus ancien au plus récent. `fixup` : fonds celui-ci dans la ligne au-dessus.', X.REPO).print(3, 0.1, 0.7).glow('c:' + olds[0], 0, 0.5).glow('c:' + olds[1], 0.3, 0.8).glow('c:' + olds[2], 0.6, 1).cue('read', 0, 0).cue('read', 0.3, 1).cue('read', 0.6, 2);
      shelve(X, F.chapter(1.8, 'Les anciens sont mis de côté', 'On ne modifie pas des commits, on en refait. Git repart de « Premier commit ».', X.REPO));
      const c = F.chapter(2.2, 'Deux commits fondus en un', '« Ajoute le login » absorbe « oups login » : même résultat dans le code, une seule histoire à lire.', X.REPO);
      c.send([G.commitMid(S, olds[0]), G.commitMid(S, born[0])], '', 0, 0.45).send([G.commitMid(S, olds[1]), G.commitMid(S, born[0])], '', 0.1, 0.55, 'warm');
      place(X, c, born[0], 0.45, 0.75);
      link(c, born[0], 0.75, 1);
      const d = F.chapter(2, 'Puis le suivant est rejoué', '« Ajoute le logout » est refait par-dessus, et l\'étiquette `main` arrive sur lui.', X.REPO).print(out.length - 3, 0.6, 0.95);
      place(X, d, born[1], 0, 0.35);
      link(d, born[1], 0.35, 0.55);
      refs(X, d, 0.5, 0.95);
      F.done = ['Un historique propre', 'Nouveaux identifiants pour tous les commits refaits. À faire avant de pousser, jamais après.'];
      return;
    }
    const base = S.refs.find(r => r.name === p.args[0]).now, mine = S.commits.filter(c => c.was && c.lane === 1).map(c => c.id);
    F.chapter(2.2, 'Git met tes commits de côté', `${mine.map(X.msg).join(', ')} : ce que ta branche a de plus que \`${p.args[0]}\`.`, X.REPO).glow('c:' + mine[0], 0, 0.8).glow('c:' + mine[1], 0.2, 1).cue('read', 0, 0).cue('read', 0.3, 2);
    born.forEach((id, i) => {
      const c = F.chapter(2, i ? 'Puis le deuxième' : 'Le premier est rejoué au bout de main', i ? 'Même changement, nouveau parent, nouvel identifiant.' : `Comme si tu venais de l'écrire, à partir de ${X.msg(base)}. C'est une copie : l'original n'est pas touché.`, X.REPO);
      c.send([G.commitMid(S, mine[i]), [(G.commitMid(S, mine[i])[0] + G.commitMid(S, id)[0]) / 2, G.commitMid(S, id)[1], 2.4], G.commitMid(S, id)], mine[i], 0, 0.5, 'warm').glow('c:' + mine[i], 0, 0.5);
      place(X, c, id, 0.45, 0.75);
      link(c, id, 0.72, 1);
    });
    const c = F.chapter(2, 'Ta branche saute sur les copies', 'L\'historique est droit. Les originaux ne tiennent plus que par `origin/feature/login`, le souvenir de ce qui est en ligne.', X.REPO).print(out.length, 0.5, 0.9);
    refs(X, c, 0.1, 0.7);
    files(X, c, 0.6, 0.95);
    F.done = ['Rejoués, pas déplacés', 'Tes deux commits existent maintenant en double : les anciens en ligne, les nouveaux chez toi.'];
  }
  function cherry(X) {
    const { S, F, G, p, out } = X, src = (S.refs.find(r => r.name === p.args[0]) || {}).now, id = X.born[0].id;
    F.chapter(1.8, 'Un seul commit t\'intéresse', `\`${p.args[0]}\` désigne ${X.msg(src)}. Celui d'avant, le paiement, reste où il est.`, X.REPO).glow('c:' + src, 0, 1).cue('read', 0.1);
    const c = F.chapter(2.2, 'Git copie le changement', 'Pas le commit : ce qu\'il a modifié. Il l\'applique ici et en fait un nouveau commit, avec son propre identifiant.', X.REPO).send([G.commitMid(S, src), [G.commitMid(S, id)[0] + 1, 2.6, 2.4], G.commitMid(S, id)], 'le changement', 0, 0.55, 'warm').glow('c:' + src, 0, 0.5);
    place(X, c, id, 0.5, 0.8);
    link(c, id, 0.8, 1);
    refs(X, F.chapter(1.8, `${me(X)} avance`, 'La correction arrive dans ton dossier. Le paiement, lui, n\'est pas venu avec.', X.REPO).print(out.length, 0.3, 0.8), 0.1, 0.6);
    files(X, F.chapters[F.chapters.length - 1], 0.5, 0.95);
    F.done = ['La correction, sans le reste', 'Même message des deux côtés, mais deux commits différents.'];
  }
  function revert(X) {
    const { S, F, G, out } = X, id = X.born[0].id, bad = S.head.wasAt;
    F.chapter(1.8, 'Git lit ce que le commit a changé', `${X.msg(bad)} avait ajouté \`config.yml\`. Il est déjà en ligne : on n'y touche pas.`, X.REPO).glow('c:' + bad, 0, 1).cue('read', 0.1);
    const c = F.chapter(2, 'Et fabrique le changement inverse', 'Un ajout devient une suppression. Le résultat est un commit comme un autre, à la suite.', X.REPO).send([G.commitMid(S, bad), [(G.commitMid(S, bad)[0] + G.commitMid(S, id)[0]) / 2, G.commitMid(S, id)[1], 1.8], G.commitMid(S, id)], 'l\'inverse', 0, 0.5, 'warm');
    place(X, c, id, 0.45, 0.8);
    link(c, id, 0.8, 1);
    const d = F.chapter(1.9, 'main avance, le fichier disparaît', '`config.yml` quitte ton dossier. L\'erreur reste dans l\'historique, avec son annulation juste après.', X.MID).print(out.length, 0.3, 0.8);
    refs(X, d, 0.05, 0.5);
    files(X, d, 0.45, 0.9);
    F.done = ['Annulé sans réécrire l\'histoire', 'Tes collègues recevront ce commit normalement, avec leur prochain `git pull`.'];
  }
  function reset(X) {
    const { S, F, G, p, out } = X, hard = p.get('--hard'), soft = p.get('--soft'), moved = S.head.wasAt !== S.head.nowAt, back = S.commits.some(c => c.wasLost && !c.lost), name = me(X);
    if (moved) {
      const c = F.chapter(2.1, back ? `${name} retrouve son commit` : `L'étiquette ${name} recule`, back ? 'Le journal savait où il était. L\'étiquette revient dessus, et il reprend sa place dans l\'historique.' : `Elle désigne maintenant ${X.msg(S.head.nowAt)}. Le commit d'après n'a plus d'étiquette : il passe à l'arrière-plan.`, X.REPO);
      refs(X, c, 0.05, 0.6);
      shelve(X, c, 0.35, 0.95);
    }
    if (soft) {
      const n = S.index.filter(x => x.now && !x.was).map(x => x.name), d = F.chapter(1.9, 'Ses changements restent préparés', '`--soft` ne touche ni à l\'index ni à ton dossier. Tout est prêt à être recommité, autrement.', X.MID);
      n.forEach(k => { S.todo.delete('x:' + k); d.set(`x:${k}:vis`, 0, 1, 0.2, 0.6).cue('land', 0.6); });
      files(X, d, 0.4, 0.9);
      F.done = ['Le commit est défait, pas le travail', 'Pratique pour regrouper ou réécrire un commit pas encore poussé.'];
    } else if (hard) {
      const c = F.chapter(2, back ? 'Le dossier est réécrit' : 'L\'index et le dossier suivent', back ? 'Les fichiers reviennent tels qu\'ils étaient dans ce commit.' : '`--hard` : les deux sont remis comme dans ce commit. Une modification jamais commitée serait perdue pour de bon.', X.MID).send([G.commitMid(S, S.head.nowAt), [G.WW / 2, G.FY - 0.4, 1.8], G.spot('work', S)], 'fichiers', 0, 0.5, back ? 'ok' : 'bad').print(out.length, 0.5, 0.9);
      unstage(X, c, 0.1, 0.4);
      if (!files(X, c, 0.45, 0.9).length) S.files.forEach(f => c.glow('w:' + f.name, 0.5, 1));
      F.done = back ? ['Retrouvé', 'Un commit fait n\'est presque jamais perdu. Une modification jamais commitée, si.'] : ['Tout est revenu en arrière', 'Le commit écarté attend au fond : `git reflog` saura le retrouver.'];
    } else {
      const c = F.chapter(1.9, moved ? 'L\'index est vidé, ton dossier reste' : 'La branche ne bouge pas, l\'index se vide', `Le mode par défaut (\`--mixed\`)${moved ? '' : ' sur `HEAD` : aucun commit à défaire'}. Tes changements sont toujours dans ton dossier, à préparer de nouveau.`, X.FRONT).print(out.length, 0.3, 0.8);
      unstage(X, c);
      files(X, c, 0.4, 0.9);
      F.chapter(1.6, 'Ton travail est toujours là', 'Le fichier garde sa ligne orange : modifié, et rien de préparé.', X.FRONT).glow('w:' + S.files[0].name, 0, 1).cue('read', 0.1);
      F.done = ['Sorti de l\'index, rien de perdu', 'Le fichier est modifié, mais plus rien n\'est préparé.'];
    }
  }
  function stash(X) {
    const { S, F, G, p, out } = X, f = (S.wasStash[0] || S.stash[0] || 'app.py');
    if (p.verb === 'stash list') { F.chapter(1.3, 'Git ouvre la réserve', 'Chaque mise de côté a un numéro. `stash@{0}` est la plus récente.', X.FRONT).glow('stash', 0, 1).cue('read', 0.1); answer(X, 'Une mise de côté', 'WIP : travail en cours. Git a noté la branche et le commit de départ.', G.spot('stash', S)); return; }
    S.todo.delete('stash');
    if (p.verb === 'stash pop') {
      const c = F.chapter(2.2, 'Tes changements reviennent', 'Git les réapplique sur ton dossier, puis vide la réserve (`Dropped`).', X.FRONT).send([G.spot('stash', S), [G.IX, G.FY + 0.6, 2], G.fileMid(f)], f, 0.05, 0.6, 'warm').set('stash', 1, 0, 0.05, 0.25).print(out.length, 0.4, 0.95);
      S.stash = [f];
      files(X, c, 0.5, 0.75);
      F.chapter(1.4, 'La réserve est vide', '`Dropped` : ce rangement a servi, Git le jette.', X.FRONT).glow('stash', 0, 0.8).glow('w:' + f, 0.3, 1);
      F.done = ['Tu reprends où tu en étais', 'La réserve est vide. `git stash apply` aurait réappliqué sans la vider.'];
      return;
    }
    F.chapter(2.2, 'Tes changements partent en réserve', 'Git les range à part, hors de l\'historique visible. Aucune branche ne bouge.', X.FRONT).set('stash', 0, 1, 0.05, 0.1).set('stash:at', 0, 1, 0.05, 0.85).cue('send', 0.05).cue('land', 0.85);
    files(X, F.chapter(1.5, 'Ton dossier redevient propre', `\`${f}\` est comme au dernier commit. Tu peux changer de branche et t'occuper de l'urgence.`, X.FRONT).print(out.length, 0.3, 0.8), 0.05, 0.5);
    F.done = ['De côté, pas perdu', '`git stash pop` ramènera tout.'];
  }

  // --- À distance ---
  function remote(X) {
    const { S, F, G, p } = X, [name, url] = p.args, k = name === 'upstream' ? 'up' : 'gh', repo = (X.site(k) || {}).name;
    if (p.verb === 'remote') { const c = F.chapter(1.5, 'Git lit son carnet d\'adresses', 'Il est dans le dépôt, sur ta machine. Rien ne part sur le réseau.', X.SKY); S.sites.forEach((s, i) => c.glow('link:' + s.key, 0.2 * i, 1).cue('read', 0.1 + 0.3 * i, i)); answer(X, S.sites.length > 1 ? 'Deux adresses' : 'Une adresse', S.sites.length > 1 ? '`origin` : ton fork, où tu peux pousser. `upstream` : l\'original, que tu lis seulement.' : '`fetch` pour recevoir, `push` pour envoyer : la même, en général.', [1.2, 0.5, 0.4]); return; }
    if (p.verb === 'remote set-url') {
      S.todo.delete('link:gh');
      F.chapter(2, 'Le même dépôt, une autre porte', 'L\'adresse commençait par `https://`. Avec `git@github.com:`, Git passe par SSH et se sert de ta clé.', X.SKY).set('ssh', 0, 1, 0.5, 0.52).cue('plug', 0.5).glow('link:gh', 0, 1).send(G.cable(0), 'ssh', 0.55, 0.95, 'warm');
      F.chapter(1.4, 'Ni commit ni fichier n\'a bougé', 'Seule l\'adresse a changé, dans la configuration du dépôt.', X.SKY).glow('repo', 0, 1);
      F.done = ['Origin passe par ta clé', 'Plus de jeton à saisir. `git remote -v` montre la nouvelle adresse.'];
      return;
    }
    S.todo.delete('link:' + k);
    F.chapter(2, `Un nom pour une adresse : ${name}`, `\`${name}\` désigne désormais \`${repo || short(url, 30)}\`. Un raccourci, noté dans la configuration du dépôt.`, X.SKY).set('link:' + k, 0, 1, 0.1, 0.8).cue('plug', 0.8);
    F.chapter(1.5, 'Rien n\'est envoyé', 'Git ne vérifie même pas que l\'adresse existe. Aucun commit n\'a bougé.', X.SKY).glow('link:' + k, 0, 1);
    F.done = ['Le câble est branché', k === 'up' ? 'Reste à demander ce qu\'il y a au bout, avec `git fetch upstream`.' : 'Le premier `git push` fera passer les commits.'];
  }
  function clone(X) {
    const { S, F, p } = X, repo = X.site('gh').name;
    S.todo.delete('repo');
    F.chapter(2, 'Un dépôt neuf, sur ta machine', '`git clone` crée le dossier et son `.git`. Pas besoin de `git init`.', X.ALL).set('repo', 0, 1, 0.1, 0.8).cue('wall', 0.1, 0).cue('wall', 0.4, 4).print(1, 0.2, 0.6);
    S.todo.delete('link:gh');
    const c = F.chapter(2.2, 'Tout l\'historique descend', 'Pas seulement les derniers fichiers : tous les commits. L\'adresse est notée sous le nom `origin`.', X.SKY).set('link:gh', 0, 1, 0, 0.25).cue('plug', 0.25);
    download(X, c, 'gh', X.born.map(q => q.id), 0.25, 0.9);
    const d = F.chapter(2.2, 'main est posée, le dossier se remplit', `\`main\` est à toi, \`origin/main\` est le souvenir de GitHub. Les fichiers du dernier commit arrivent dans \`${short(p.args[0].split('/').pop().replace('.git', ''), 20)}\`.`, X.ALL);
    refs(X, d, 0.05, 0.5);
    files(X, d, 0.45, 0.9);
    F.done = ['Une copie complète', `Tu peux tout lire et commiter sans connexion. ${repo === 'ada/projet' && X.L.id === 'git-19' ? 'Ici, `origin` est ton fork, pas l\'original.' : ''}`.trim()];
  }
  function push(X) {
    const { S, F, G, p, out, all } = X, gh = X.site('gh'), n = p.args[1], force = p.get('--force-with-lease');
    const cable = G.cable(0);
    if (/Authentication failed/.test(all)) {
      F.chapter(2, 'GitHub demande qui tu es', 'Tes commits sont prêts à partir, mais la porte est fermée : il faut prouver ton identité.', X.SKY).send(cable, 'mot de passe', 0.05, 0.75, 'bad').glow('gh', 0.6, 1);
      answer(X, 'Refusé', 'Le mot de passe du compte ne marche plus ici depuis des années. Ton code n\'y est pour rien.');
      return;
    }
    if (p.get('--delete')) {
      F.chapter(1.6, 'Un ordre part vers GitHub', `Supprimer la branche \`${p.args[1]}\`, là-bas. Rien d'autre n'est envoyé.`, X.SKY).send(cable, 'supprime ' + p.args[1], 0.05, 0.8, 'warm');
      const c = online(X, F.chapter(1.9, 'Elle disparaît en ligne', `Et ton repère \`origin/${p.args[1]}\` avec elle. Les commits restent : \`main\` les contient.`, X.SKY).print(out.length, 0.4, 0.8), 'gh', 0, 0.6);
      refs(X, c, 0.4, 0.8);
      return;
    }
    if (/rejected/.test(all)) {
      const tip = gh.refs.find(r => r.name === (S.head.now)).now, late = /fetch first/.test(all);
      F.chapter(2.2, 'Git propose tes commits', late ? 'GitHub regarde si ton historique contient le sien.' : 'GitHub compare : les commits qu\'il connaît ne sont pas dans ce que tu envoies.', X.SKY).send(cable, S.head.nowAt, 0.05, 0.8, 'bad').glow('m:gh:' + tip, 0.6, 1);
      F.chapter(2, late ? 'Il a un commit que tu n\'as pas' : 'Tes copies n\'en descendent pas', late ? `${X.msg(tip)} : accepter ton push l'effacerait. Refusé.` : 'Après un rebase, ta branche ne prolonge plus celle qui est en ligne : elle la remplace. Un push simple ne le permet pas.', X.SKY).glow('m:gh:' + tip, 0, 1).cue('deny', 0.2);
      answer(X, 'Push refusé, rien de cassé', late ? 'Ton commit est toujours chez toi. Il faut d\'abord récupérer celui de l\'équipe.' : 'Ici c\'est normal, et c\'est toi qui as réécrit la branche. N\'écoute pas le conseil de `git pull`.');
      return;
    }
    const tagged = W.isTag(n || '');
    if (tagged) { F.chapter(1.8, 'L\'étiquette part seule', 'Un `git push` ordinaire n\'envoie pas les étiquettes de version : il faut la nommer.', X.SKY).send(cable, n, 0.05, 0.85, 'warm').glow('r:' + n, 0, 0.5); online(X, F.chapter(1.6, 'GitHub la pose sur le même commit', 'Le commit y était déjà. La version apparaît sur la page du dépôt.', X.SKY).print(out.length, 0.3, 0.8), 'gh'); return; }
    const fresh = gh.commits.filter(c => c.now && !c.was);
    if (force) F.chapter(1.8, 'Vérification : personne n\'a poussé entre-temps ?', '`--force-with-lease` compare avec ton repère `origin/feature/login`. S\'il ne correspond plus, Git s\'arrête.', X.SKY).glow('r:origin/feature/login', 0, 0.7).glow('mr:gh:feature/login', 0.3, 1).cue('read', 0.1).cue('read', 0.4, 3);
    const nothing = !fresh.length;
    const c = F.chapter(1 + 0.8 * Math.max(1, fresh.length), nothing ? 'Rien à envoyer' : 'Tes commits montent', nothing ? 'GitHub a déjà ces commits.' : `${plural(fresh.length, 'commit')} que GitHub n'avait pas. Des copies : les tiens restent chez toi.`, X.SKY);
    upload(X, c);
    const name = S.head.now, d = F.chapter(2, force ? 'La branche en ligne est remplacée' : gh.refs.find(r => r.name === name && r.was) ? 'La branche en ligne avance' : 'La branche apparaît en ligne', force ? 'Les anciens commits n\'ont plus d\'étiquette, ni en ligne ni chez toi. Ils passent à l\'arrière-plan.' : `\`${name}\` là-bas montre le même commit qu'ici, et ton repère \`origin/${name}\` le note.`, X.SKY).print(out.length, 0.4, 0.9);
    online(X, d, 'gh', 0, 0.6);
    refs(X, d, 0.4, 0.9);
    shelve(X, d, 0.4, 0.95);
    F.done = force ? ['Remplacé en connaissance de cause', 'Acceptable sur ta propre branche. Jamais sur `main`, où d\'autres ont pris appui sur les anciens commits.'] : S.refs.some(r => r.name === 'main') && name !== 'main' ? ['Ta branche est en ligne', '`main` n\'a pas bougé. Tu peux maintenant proposer tes changements.'] : ['Les deux dépôts sont identiques', 'Jusqu\'au prochain commit, chez toi ou chez un collègue.'];
  }
  // La moitié commune à fetch et pull
  function receive(X, key) {
    const { S, F } = X, site = X.site(key), pre = key === 'up' ? 'upstream' : 'origin', ids = X.born.map(c => c.id).filter(id => site.commits.some(c => c.id === id && c.now));
    if (key === 'up' && [...S.todo].some(k => k.startsWith('m:up:'))) online(X, F.chapter(2, 'Pendant ce temps, l\'original avance', 'Les mainteneurs ont ajouté un commit dans `equipe/projet`. Ni ton fork ni ta machine ne l\'ont.', X.SKY), 'up');
    F.chapter(1.4, `Git interroge ${pre}`, 'Qu\'est-ce que tu as que je n\'ai pas ?', X.SKY).send(X.G.cable(key === 'up' ? 1 : 0), 'du nouveau ?', 0.05, 0.85);
    if (ids.length) download(X, F.chapter(1.2 + 0.7 * ids.length, ids.length > 1 ? 'Les commits descendent' : 'Le commit descend', `${ids.map(X.msg).join(', ')} : rangé dans ton dépôt, relié à son parent.`, X.SKY), key, ids);
    return { ids, pre };
  }
  function fetch(X) {
    const { S, F, p, out } = X, key = p.args[0] === 'upstream' ? 'up' : 'gh', prune = p.get('--prune');
    const { pre } = receive(X, key), gone = S.refs.find(r => r.was && !r.now), moved = S.refs.some(r => W.isTrack(r.name) && r.was !== r.now);
    if (gone) { refs(X, F.chapter(2, 'Un repère ne correspond plus à rien', `\`${gone.name}\` : la branche a été supprimée en ligne. \`--prune\` retire le repère.`, X.REPO).print(out.length, 0.3, 0.8), 0.2, 0.8); F.done = ['Plus de fantôme', 'Sans `--prune`, les repères des branches supprimées s\'accumulent.']; return; }
    if (!moved) { F.chapter(1.5, 'Rien de nouveau', 'Tes repères sont déjà à jour.' + (prune ? ' Aucun fantôme à retirer.' : ''), X.REPO).glow(`r:${pre}/main`, 0, 1); return; }
    refs(X, F.chapter(2, `Seul le repère ${pre}/main avance`, 'Ta branche `main` ne bouge pas, ton dossier non plus. Tu peux regarder avant de décider.', X.REPO).print(out.length, 0.4, 0.9), 0.1, 0.7);
    F.done = ['Téléchargé, pas mélangé', '`git fetch` est sans danger : il ne touche jamais à ton travail.'];
  }
  function pull(X) {
    const { S, F, out } = X, { ids, pre } = receive(X, 'gh'), move = S.refs.find(r => r.name === `${pre}/main`);
    if (move && move.was !== move.now) refs(X, F.chapter(1.5, `Le repère ${pre}/main avance`, 'Première moitié de `git pull` : c\'est exactement un `git fetch`.', X.REPO).print(Math.min(2, out.length), 0.3, 0.8), 0.1, 0.7, n => W.isTrack(n));
    else if (!ids.length) F.chapter(1.2, 'Déjà téléchargé', 'Le `git fetch` d\'avant a tout rapporté. Il ne reste qu\'à intégrer.', X.REPO).glow(`r:${pre}/main`, 0, 1);
    if (S.head.wasAt === S.head.nowAt) {
      const tip = move.now;
      F.chapter(2.2, 'Mais les deux lignes ont divergé', `Tu as ${X.msg(S.head.nowAt)}, l'équipe a ${X.msg(tip)}. Fusionner ou rebaser ? Git refuse de décider à ta place.`, X.REPO).glow('c:' + S.head.nowAt, 0, 1).glow('c:' + tip, 0, 1).cue('deny', 0.3);
      answer(X, 'Récupéré, pas intégré', 'Le commit de l\'équipe est arrivé chez toi. Il reste à réunir les deux lignes.');
      return;
    }
    const rest = Math.max(0, out.length - F.prints.reduce((s, q) => s + q.n, 0));
    advance(X, 'Puis main le rattrape', 'Seconde moitié : la fusion. Tu n\'avais rien de nouveau de ton côté, c\'est une avance rapide, et ton dossier suit.').print(rest, 0.3, 0.9);
    F.done = ['À jour', '`git pull` = `git fetch` puis `git merge`.'];
  }

  // --- Chercher le commit fautif ---
  function bisect(X) {
    const { S, F, p, out } = X, what = p.verb.split(' ')[1], marks = take(X, 'mark:'), n = out.length;
    const paint = (c, a, b) => marks.forEach((id, i) => c.set('mark:' + id, X.commit(id).mark ? 0 : 1, X.commit(id).mark ? 1 : 0, a + 0.2 * i, b + 0.2 * i).cue(X.commit(id).mark === 'bad' ? 'deny' : 'arrive', a + 0.2 * i).glow('c:' + id, a, 1));
    if (what === 'reset') {
      const c = F.chapter(2, 'Retour sur ta branche', '`HEAD` se rattache à `main` et les marques sont effacées.', X.REPO).print(n, 0.3, 0.8);
      paint(c, 0.05, 0.3);
      refs(X, c, 0.2, 0.8);
      enter(X, 'Il retrouve les fichiers du dernier commit de `main`.');
      F.done = ['Enquête terminée', 'Il reste à corriger, ou à annuler le fautif avec `git revert`.'];
      return;
    }
    const c = F.chapter(2.2, what === 'start' ? 'Deux bornes' : what === 'good' ? 'Bon : le bug vient après' : 'Mauvais : le voilà', what === 'start' ? '`HEAD` est mauvais, `v1.0` était bon. Le coupable est quelque part entre les deux.' : what === 'good' ? 'Ce commit et tous ceux d\'avant sont hors de cause. Git n\'y reviendra pas.' : 'Celui d\'avant est bon, celui-ci est mauvais. Il ne reste aucun autre candidat.', X.REPO);
    paint(c, 0.1, 0.3);
    if (S.head.wasAt !== S.head.nowAt) {
      refs(X, F.chapter(1.8, what === 'start' ? 'Git coupe au milieu' : 'Il coupe encore', `${X.msg(S.head.nowAt)} : ${what === 'start' ? '`HEAD` s\'y pose, sans étiquette. On dit qu\'il est détaché.' : 'le commit suivant à tester.'}`, X.REPO).print(n, 0.4, 0.9), 0.1, 0.7);
      enter(X, 'Il contient les fichiers de ce commit-là. À toi de tester.');
      F.done = ['À toi de tester', 'Le bug est-il là ? Réponds `git bisect good` ou `git bisect bad`.'];
    } else answer(X, 'Trouvé en deux essais', `${X.msg('1c23')} : l'auteur, la date et les fichiers touchés. Sur 1 000 commits, une dizaine d'essais suffirait.`);
  }

  // --- Sous le capot ---
  function catFile(X) {
    const { S, F, p, all } = X, what = p.args[0] || '', id = S.head.nowAt;
    if (/gpgsig/.test(all)) { F.chapter(1.8, 'Git ouvre le commit', 'La signature est rangée dedans, à côté de l\'auteur : elle fait partie du commit.', X.REPO).glow('c:' + id, 0, 1).cue('read', 0.1); answer(X, 'Le bloc gpgsig', 'Change une virgule dans le commit, et la signature ne correspond plus.'); return; }
    if (/:/.test(what)) { F.chapter(1.7, 'Du commit au fichier', '`HEAD:app.py` : Git suit le tree, trouve le nom, puis ouvre le blob.', X.REPO).glow('c:' + id, 0, 0.4).glow('obj:tree', 0.25, 0.7).glow('obj:blob1', 0.6, 1).cue('read', 0, 0).cue('read', 0.3, 2).cue('read', 0.6, 4); answer(X, 'Le contenu, rien d\'autre', 'Un blob ne connaît pas son nom : c\'est le tree qui le lui donne.'); return; }
    if (/tree/.test(what)) { F.chapter(2.2, 'Le tree : un dossier', 'Une liste de noms, chacun avec la clé de son contenu.', X.REPO).glow('obj:tree', 0, 0.6).set('obj:blob', 0, 1, 0.25, 0.75).cue('send', 0.25).cue('land', 0.55).cue('land', 0.75, 2); answer(X, 'Deux fichiers, deux clés', 'Deux fichiers identiques partageraient la même clé, donc le même blob : Git ne range jamais deux fois le même contenu.'); return; }
    F.chapter(2.2, 'Git ouvre le commit', 'Quelques lignes de texte : un parent, un auteur, un message, et la clé d\'un dossier, le tree.', X.REPO).glow('c:' + id, 0, 0.6).set('obj:tree', 0, 1, 0.3, 0.8).cue('read', 0).cue('land', 0.8);
    answer(X, 'Un commit est tout petit', 'Il ne contient pas tes fichiers : il dit où les trouver.');
  }
  function cat(X) {
    const { S, F, G, p } = X, f = p.args[0], own = S.files.some(x => x.name === f);
    const T = {
      '.git/HEAD': [() => F.chapter(1.6, 'HEAD est un simple fichier texte', 'Il ne contient pas un commit, mais le nom d\'une branche.', X.REPO).glow('r:main', 0.3, 1).glow('repo', 0, 0.5), 'Tu es sur main', 'Changer de branche, c\'est réécrire cette ligne.'],
      '.git/refs/heads/main': [() => F.chapter(1.6, 'Et une branche aussi', 'Un fichier à son nom, avec un identifiant de commit dedans.', X.REPO).glow('r:main', 0, 0.7).glow('c:' + S.head.nowAt, 0.4, 1), 'Voilà toute la branche', '40 caractères et un retour à la ligne. C\'est pour ça qu\'en créer une ne coûte rien.'],
      '.git/hooks/pre-commit': [() => F.chapter(1.6, 'Un script, rien de plus', 'Il est rangé dans `.git/hooks`. Son nom dit à Git quand le lancer.', X.MID).glow('hook', 0, 1), 'Il cherche un TODO', '`exit 1` : terminer par autre chose que 0, c\'est dire non.'],
      '.gitattributes': [() => { files(X, F.chapter(1.6, 'Un réglage qui voyage avec le projet', 'Commité à la racine, il vaut pour toute l\'équipe.', X.FRONT), 0.1, 0.6); }, 'Trois règles', 'Texte détecté tout seul, scripts toujours en LF, images jamais converties.'],
      'README.md': [() => F.chapter(1.5, 'Le fichier source', 'Du texte simple. C\'est GitHub qui le met en forme en l\'affichant.', X.FRONT).glow('w:README.md', 0, 1), 'Des signes, pas des boutons', '`#` devient un titre, `**` met en gras, `- [ ]` fait une case à cocher.'],
      'app.py': [() => F.chapter(1.6, 'Les deux versions dans un seul fichier', 'Au-dessus de `=======`, la tienne. En dessous, celle de l\'autre branche.', X.FRONT).glow('w:app.py', 0, 1), 'À toi de trancher', 'Garde l\'une, l\'autre, ou un mélange. Les trois lignes de marqueurs doivent disparaître.']
    };
    if (/\.pub$/.test(f)) {
      F.chapter(1.5, 'La clé publique', 'Celle qui finit par `.pub`. Tu peux la montrer à tout le monde.', X.CLI).glow('k:pub', 0, 1).cue('read', 0.1).print(X.out.length, 0.3, 0.9);
      if (S.todo.delete('k:hub')) F.chapter(2.2, 'Tu l\'enregistres sur GitHub', 'Settings, SSH and GPG keys, New SSH key : une copie de la clé publique va dans ton compte. La privée ne bouge pas.', X.ALL).send([G.spot('keys', S), [-1.5, 1, 1.5], G.spot('gh', S)], 'clé publique', 0, 0.75).set('k:hub', 0, 1, 0.7, 0.95).cue('plug', 0.95);
      F.done = ['GitHub a la serrure, tu as la clé', 'Il pourra vérifier que tu possèdes la clé privée, sans jamais la voir.'];
      return;
    }
    const t = T[f];
    if (t) t[0](); else F.chapter(1.4, 'Le fichier s\'ouvre', 'Une simple lecture.', X.FRONT);
    F.chapters[0].glow('cli', 0.6, 1);
    answer(X, t ? t[1] : 'Son contenu', t ? t[2] : 'Rien n\'a changé.', own ? G.fileMid(f) : [2, 1, 0.5]);
  }

  // --- Réglages, clés, connexion ---
  function config(X) {
    const { S, F, G, p } = X, i = Number(take(X, 'config:')[0] ?? -1), k = p.args[0];
    if (p.get('--list')) { const c = F.chapter(1.7, 'Git relit ses réglages', '`--show-origin` ajoute le fichier d\'où vient chaque valeur.', X.CLI); S.config.forEach((x, j) => c.glow('config:' + j, 0.2 * j, 0.2 * j + 0.4).cue('read', 0.2 * j, j)); answer(X, 'Tout vient du même carnet', 'Un réglage noté dans le dépôt lui-même (sans `--global`) passerait avant celui-ci.', G.spot('config', S)); return; }
    const WHY = { 'user.name': 'Ce nom sera écrit dans chacun de tes commits.', 'user.email': 'C\'est lui qui relie tes commits à ton compte GitHub.', 'init.defaultBranch': 'La première branche de tes futurs dépôts s\'appellera `main`, comme sur GitHub.', 'core.editor': 'Git ouvrira VS Code et attendra que tu fermes l\'onglet.', 'core.autocrlf': 'Les fins de ligne de Windows seront converties au moment d\'enregistrer.', 'gpg.format': 'Tes signatures utiliseront une clé SSH au lieu d\'une clé GPG.', 'user.signingkey': 'La clé à utiliser pour signer. La publique suffit à la désigner.' };
    const c = F.chapter(2, 'Une ligne dans ton carnet', `\`--global\` : le fichier \`~/.gitconfig\`, valable pour tous tes projets sur cette machine.`, [G.spot('config', S), 520]).send([G.cliMid, [-2.4, G.FY - 0.5, 1.4], G.spot('config', S)], short(k, 24), 0, 0.6);
    if (i >= 0) c.set('config:' + i, 0, 1, 0.55, 0.9).cue('land', 0.9);
    if ([...S.todo].some(x => x.startsWith('w:'))) files(X, F.chapter(1.6, 'Un fichier arrive de Windows', '`notes.txt` finit ses lignes en CRLF. Rien ne le montre dans un éditeur.', X.FRONT), 0.1, 0.6);
    const why = WHY[Object.keys(WHY).find(w => w.toLowerCase() === k.toLowerCase())];
    F.chapter(1.7, 'Ce que ça change', why, X.CLI).glow('config:' + i, 0, 1).glow('config', 0, 1).cue('read', 0.2);
    F.done = [`${k} est réglé`, `À faire une seule fois. \`git config --global ${k}\`, sans valeur, affiche ce que Git a retenu.`];
  }
  function version(X) {
    X.F.chapter(1.4, 'Git répond depuis ta machine', 'C\'est un programme installé ici. Aucun site, aucune connexion.', X.CLI).glow('cli', 0, 1).cue('read', 0.2);
    answer(X, 'Il est installé', 'Ton numéro sera peut-être différent. Si la commande est introuvable, installe Git depuis git-scm.com.', [0.5, X.G.FY + 1, 0.4]);
  }
  function gh(X) {
    const { F, G, S } = X;
    F.chapter(2, 'La connexion passe par ton navigateur', 'GitHub te donne un code à usage unique, tu le confirmes sur le site.', X.SKY).send(G.cable(0), 'code', 0.05, 0.8, 'warm').print(X.out.length, 0.2, 0.8);
    S.todo.delete('k:token');
    F.chapter(1.9, 'Un jeton est rangé pour toi', 'Dans le coffre de ton système. Git le présentera à ta place, tu n\'auras rien à recopier.', X.CLI).send([...G.cable(0)].reverse().concat([G.spot('keys', S)]), 'jeton', 0, 0.6).set('k:token', 0, 1, 0.55, 0.85).cue('land', 0.85);
    F.done = ['GitHub te reconnaît', 'Le prochain push passera.'];
  }
  function keygen(X) {
    const { F, S } = X;
    ['k:priv', 'k:pub'].forEach(k => S.todo.delete(k));
    F.chapter(2.4, 'Deux clés naissent ensemble', 'Ce que l\'une signe, l\'autre peut le vérifier. On ne peut pas retrouver la privée à partir de la publique.', X.CLI).set('k:priv', 0, 1, 0.1, 0.45).cue('land', 0.45).set('k:pub', 0, 1, 0.45, 0.85).cue('land', 0.85, 3).print(X.out.length, 0.2, 0.9);
    F.chapter(1.7, 'La rouge ne quitte jamais ta machine', 'Celui qui la copie peut se faire passer pour toi. La phrase secrète la protège.', X.CLI).glow('k:priv', 0, 1);
    F.done = ['Une paire de clés', 'La privée reste ici, la publique ira sur GitHub.'];
  }
  function agent(X) {
    const { F, S } = X, on = S.todo.delete('k:agent');
    if (on) { F.chapter(1.8, 'Un petit programme démarre', 'L\'agent garde tes clés ouvertes en mémoire, le temps de la session.', X.CLI).set('k:agent', 0, 1, 0.1, 0.7).cue('start', 0.3).print(X.out.length, 0.4, 0.8); F.chapter(1.4, 'Il tourne en arrière-plan', '`Agent pid` : son numéro de processus. `eval` donne à ton terminal de quoi le joindre.', X.CLI).glow('k:agent', 0, 1).cue('read', 0.2); F.done = ['L\'agent attend une clé', 'Il ne sait encore rien : c\'est `ssh-add` qui lui confie la tienne.']; return; }
    S.todo.delete('k:loaded');
    F.chapter(1.8, 'La clé privée est confiée à l\'agent', 'Tu donnes la phrase secrète une seule fois. Ensuite, c\'est lui qui signe quand on le lui demande.', X.CLI).set('k:loaded', 0, 1, 0.2, 0.7).cue('plug', 0.7).glow('k:priv', 0, 1).print(X.out.length, 0.5, 0.9);
    F.chapter(1.4, 'Elle reste sur ta machine', 'L\'agent la garde en mémoire. Il ne la donne à personne, il s\'en sert à ta place.', X.CLI).glow('k:agent', 0, 1);
    F.done = ['Prête à servir', 'La clé n\'est pas envoyée à GitHub, ni maintenant ni plus tard.'];
  }
  function ssh(X) {
    const { F, G, S } = X;
    F.chapter(2, 'GitHub lance un défi', 'Il t\'envoie quelque chose à signer. Seul celui qui a la clé privée peut répondre.', X.ALL).send([G.spot('gh', S), [-1.5, 1, 1.5], G.spot('keys', S)], 'signe ça', 0, 0.8, 'warm').glow('k:hub', 0, 0.4);
    F.chapter(2, 'L\'agent signe, GitHub vérifie', 'La réponse part, pas la clé. GitHub la contrôle avec la clé publique que tu as enregistrée.', X.ALL).glow('k:priv', 0, 0.4).send([G.spot('keys', S), [-1.5, 1, 1.5], G.spot('gh', S)], 'signature', 0.1, 0.75).glow('k:hub', 0.6, 1);
    answer(X, 'Bonjour ada', 'Il te reconnaît. « no shell access » est normal : on se connecte pour Git, pas pour ouvrir un terminal chez eux.', G.spot('gh', S));
  }
  function chmod(X) {
    X.S.todo.delete('hook');
    X.F.chapter(1.6, 'Le droit de s\'exécuter', '`+x` : sans lui, le script n\'est qu\'un texte, et Git l\'ignore.', X.MID).set('hook', 0, 1, 0.3, 0.6).cue('plug', 0.6).glow('hook', 0, 1);
    X.F.chapter(1.5, 'Le portique s\'allume', 'Il est sur le chemin de l\'index vers le dépôt. Le prochain commit devra passer dessous.', X.MID).glow('hook', 0, 1).cue('arrive', 0.2);
    X.F.done = ['Le contrôle est en place', 'Il sera lancé avant chaque commit de ce dépôt, sur cette machine seulement.'];
  }
  function python(X) {
    const { F, G, S } = X;
    F.chapter(1.7, 'Le test tourne sur ce commit-là', 'Ton dossier contient les fichiers d\'avant. `total(5, 3)` doit donner 15.', X.FRONT).glow('w:test.py', 0, 0.7).glow('w:app.py', 0.3, 1).cue('spin', 0.1);
    answer(X, 'Le calcul est juste', 'Le bug n\'est pas encore là. Il est donc arrivé plus tard.', G.fileMid('test.py'));
    void S;
  }
  function other(X) {
    if (X.p.tool === 'cd') { const c = X.F.chapter(1.5, 'Tu entres dans le projet', 'Git se repère au dossier où tu es : les commandes suivantes parleront de ce dépôt.', X.FRONT).cue('read', 0.1); X.S.files.forEach(f => c.glow('w:' + f.name, 0, 1)); X.F.chapter(1.2, 'Prêt à travailler', '`git clone` a créé un dossier au nom du dépôt.', X.ALL).glow('repo', 0, 1); return; }
    X.F.chapter(1.5, 'La commande s\'exécute', 'Rien ne change dans le dépôt.', X.CLI).glow('cli', 0, 1).print(X.out.length, 0.3, 0.9);
  }

  const PICK = {
    '--version': version, init, status, add, commit, diff, rm, mv, restore, log, show, tag, reflog, blame, switch: sw, branch, merge, rebase, 'cherry-pick': cherry, revert, reset,
    stash, 'stash list': stash, 'stash pop': stash, remote, 'remote add': remote, 'remote set-url': remote, clone, push, fetch, pull,
    'bisect start': bisect, 'bisect good': bisect, 'bisect bad': bisect, 'bisect reset': bisect, 'cat-file': catFile, config,
    cat, chmod, python3: python, gh, 'ssh-keygen': keygen, eval: agent, 'ssh-add': agent, ssh
  };

  // --- Les étapes sans commande ---
  function lecture(X) {
    const { ctx, L, S, F } = X;
    if (ctx.waiting) { F.chapter(0.01, 'À toi', 'Tape la commande pour voir ce qu\'elle fait ici. En attendant, touche un objet pour savoir ce que c\'est.', null); return; }
    const tour = TOURS[`${L.id}:${ctx.i + 1}`];
    if (typeof tour === 'function') tour(X);
    else if (tour) { const c = F.chapter(2.4, tour[0], tour[1], X[tour[2]] || X.ALL); everything(X, c); if (tour[3]) tour[3].forEach((id, i) => c.glow(id, 0.15 * i, 1)); }
    settle(X);
    if (F.chapters.length) return;
    const at = S.head.nowAt, changed = S.files.filter(f => f.now === 'mod').map(f => f.name);
    F.chapter(0.01, 'Point de départ', (at ? `Tu es sur \`${me(X)}\`, au commit ${X.msg(at)}.` : S.repo ? 'Le dépôt existe, mais il est vide.' : 'Pas encore de dépôt ici.') + (changed.length ? ` ${list(changed)} est modifié.` : at ? ' Ton dossier est propre.' : '') + ' Touche un objet pour savoir ce que c\'est.', null);
  }
  const TOURS = {
    'git-9:1'(X) {
      X.F.chapter(2.2, 'Git est sur ta machine', 'Un programme et un dossier caché dans ton projet. Les emplacements vides montrent ce qu\'il créera.', X.ALL).glow('cli', 0, 0.6).cue('read', 0.1);
      X.F.chapter(2, 'Un carnet de réglages', 'Avant de commencer, Git veut savoir qui tu es. Il le note ici, une fois pour toutes.', [X.G.spot('config', X.S), 520]).glow('config', 0, 1).cue('read', 0.2, 2);
    },
    'git-1:1': ['Un dossier ordinaire', '`app.py` est sur ton disque, et nulle part ailleurs. Si tu l\'écrases, l\'ancienne version est perdue.', 'ALL', ['w:app.py']],
    'git-2:1'(X) {
      X.F.chapter(2, 'Ton dossier', 'C\'est là que tu travailles. Git regarde, sans rien enregistrer.', X.FRONT).glow('w:app.py', 0, 1).cue('read', 0.1);
      X.F.chapter(2, 'L\'index', 'La zone de préparation. Tu y poses ce qui doit partir dans le prochain commit.', X.FRONT).glow('index', 0, 1).cue('read', 0.1, 2);
      X.F.chapter(2, 'Le dépôt', 'Les commits s\'y rangent l\'un après l\'autre, et n\'en bougent plus.', X.REPO).glow('repo', 0, 1).cue('read', 0.1, 4);
      X.F.done = ['Trois zones, un sens de circulation', 'Du dossier vers l\'index avec `git add`, de l\'index vers le dépôt avec `git commit`.'];
    },
    'git-3:1': ['Une ligne de plus dans app.py', 'Le dossier et le dépôt ne disent plus la même chose. Git le verra dès que tu lui poseras la question. La ligne orange est nouvelle.', 'FRONT', ['w:app.py']],
    'git-10:3': ['Une liste de ce qu\'il faut ignorer', 'Un fichier texte de plus, `.gitignore`. Il n\'agit pas encore : regarde ce que Git répond maintenant.', 'FRONT'],
    'git-4:1'(X) { walk(X, X.F.chapter(2.4, 'Une chaîne de commits', 'Chacun connaît celui d\'avant. `main` est posée sur le dernier, et `HEAD` te dit que tu es dessus.', X.REPO), X.S.commits.map(c => c.id)); },
    'git-23:1'(X) { const ids = X.S.commits.map(c => c.id).reverse(); X.F.chapter(1.4, 'HEAD : ici', 'Le commit où tu te trouves.', X.REPO).glow('c:' + ids[0], 0, 1).cue('read', 0.1); X.F.chapter(1.4, 'HEAD~1 : un cran avant', 'Son parent.', X.REPO).glow('c:' + ids[1], 0, 1).cue('read', 0.1, 2); X.F.chapter(1.4, 'HEAD~2 : deux crans', 'Et ainsi de suite, autant que tu veux.', X.REPO).glow('c:' + ids[2], 0, 1).cue('read', 0.1, 4); },
    'git-8:3': ['Autre situation', '`config.yml` est modifié, et une copie est déjà dans l\'index. Elle ne devait pas partir.', 'FRONT'],
    'git-8:5'(X) { const c = X.F.chapter(2.2, 'Troisième situation', 'Tout est propre, mais le dernier commit est une erreur, et `origin/main` le montre : il est déjà en ligne.', X.REPO); everything(X, c); c.glow('c:0b4b', 0.3, 1).glow('r:origin/main', 0.3, 1); },
    'git-5:1'(X) { X.F.chapter(2, 'main est une étiquette', 'Un nom posé sur un commit. Elle avance toute seule quand tu commites.', X.REPO).glow('r:main', 0, 1).cue('read', 0.1); },
    'git-5:3': ['Tu écris login.py, puis git add', 'Le fichier naît dans ton dossier, et une copie attend dans l\'index.', 'FRONT'],
    'git-6:1'(X) { X.F.chapter(2, 'Une branche d\'avance', '`fix/typo` a un commit de plus. `main` est exactement là où elle était au départ.', X.REPO).glow('r:fix/typo', 0, 0.6).glow('r:main', 0.4, 1).cue('read', 0.1); },
    'git-6:3': ['Les deux lignes ont avancé', 'Un commit sur `main`, un autre sur `feature/login`, à partir du même point. Elles ont divergé.', 'REPO'],
    'git-16:1'(X) { X.F.chapter(2.2, 'La même ligne, changée deux fois', 'Une version sur `main`, une autre sur `feature/titre`. Chacune est valable de son côté.', X.REPO).glow('c:c3d4', 0, 1).glow('c:e5f6', 0.3, 1).cue('read', 0.1).cue('read', 0.4, 3); },
    'git-16:5': ['Tu tranches dans ton éditeur', 'Une seule version, plus de marqueurs. Pour Git, le conflit est encore ouvert.', 'FRONT'],
    'git-22:1'(X) { X.F.chapter(2.2, 'Les étiquettes s\'accumulent', 'Quatre au même endroit, une en avance. Les grises sont les repères de ce qui est en ligne.', X.REPO).glow('r:fix/typo', 0, 0.7).glow('r:feature/panier', 0.3, 1).glow('r:origin/old', 0.5, 1).cue('read', 0.1).cue('read', 0.4, 3); },
    'git-21:1': ['Un travail à moitié fini', '`app.py` a une ligne de débogage. Pas question d\'en faire un commit, ni de la perdre.', 'FRONT', ['w:app.py']],
    'git-20:1'(X) { X.F.chapter(1.8, 'Une faute dans le dernier message', '`origin/main` est resté un cran derrière : personne d\'autre n\'a encore ce commit.', X.REPO).glow('c:fc2c', 0, 1).glow('r:origin/main', 0.4, 1).cue('read', 0.1); },
    'git-12:1'(X) { X.F.chapter(1.8, 'GitHub : un autre ordinateur', 'Pas ta machine, un site. Pour l\'instant, il n\'y a rien à toi là-bas.', X.SKY).glow('gh', 0, 1).cue('read', 0.1); },
    'git-12:2': ['Un dépôt naît en ligne', 'Avec un premier commit : le README que tu as coché. La branche `main` est posée dessus.', 'SKY'],
    'git-12:3'(X) { X.F.chapter(1.8, 'Un commit, une branche, un fichier', 'La même chose que chez toi, rangée sur les serveurs de GitHub.', X.SKY).glow('m:gh:7a3d', 0, 1).glow('mr:gh:main', 0.3, 1).cue('read', 0.1); },
    'git-12:4': ['Commit changes, et main avance', 'Le bouton du site fait un vrai commit. Aucun Git installé chez toi n\'a été nécessaire.', 'SKY'],
    'git-12:5'(X) { X.F.chapter(1.8, 'Et ta machine n\'en sait rien', 'Ton dossier est vide. Les deux côtés ne se parlent que lorsque tu le demandes.', X.ALL).glow('work', 0, 1).cue('read', 0.1); },
    'git-7:1'(X) { X.F.chapter(1.8, 'Un dépôt vide, là-haut', 'Il existe, mais rien ne le relie au tien.', X.SKY).glow('gh', 0, 1).cue('read', 0.1); },
    'git-7:4': ['Un collègue pousse', 'Son commit arrive en ligne et `main` avance là-bas. Chez toi, `origin/main` ne bouge pas : c\'est un souvenir.', 'SKY'],
    'git-13:3'(X) { X.F.chapter(1.9, 'Un jeton à la place du mot de passe', 'Une longue suite de caractères, créée sur le site, avec une date de fin et des droits limités. Volée, elle fait moins de dégâts.', X.SKY).glow('gh', 0, 1).cue('read', 0.1); },
    'git-31:1'(X) { X.F.chapter(1.8, 'Aujourd\'hui, le câble est en https', 'Chaque échange demande un jeton. Avec une paire de clés, c\'est ta machine qui fera la preuve.', X.SKY).glow('link:gh', 0, 1).cue('read', 0.1); },
    'git-11:1'(X) { X.F.chapter(1.8, 'Le projet existe, mais ailleurs', 'Un commit en ligne, rien chez toi.', X.SKY).glow('m:gh:0587', 0, 1).cue('read', 0.1); },
    'git-14:1'(X) { X.F.chapter(2, 'En ligne, main a avancé', '« Ajoute la v2 » vient d\'arriver là-haut. Chez toi, `origin/main` est resté sur l\'ancien commit.', X.SKY).glow('m:gh:13cf', 0, 0.7).glow('r:origin/main', 0.4, 1).cue('read', 0.1).cue('read', 0.5, 3); },
    'git-15:1'(X) { X.F.chapter(2.2, 'Chacun son commit', 'Le tien n\'est qu\'ici, celui de l\'équipe n\'est que là-haut. Ils partent du même parent.', X.SKY).glow('c:4663', 0, 0.7).glow('m:gh:10f7', 0.4, 1).cue('read', 0.1).cue('read', 0.5, 3); },
    'git-18:1'(X) { X.F.chapter(1.8, 'Le README, vitrine du dépôt', 'Un fichier comme un autre, que GitHub affiche en premier.', X.SKY).glow('w:README.md', 0, 0.6).glow('gh', 0.4, 1).cue('read', 0.1); },
    'git-18:3'(X) { X.S.todo.delete('issue'); X.F.chapter(2, 'Une issue : une fiche à traiter', 'Elle vit sur GitHub, pas dans tes commits. Un numéro, un titre, une discussion.', X.SKY).set('issue', 0, 1, 0.1, 0.6).set('issue:open', 1, 1, 0, 0.01).cue('land', 0.6); },
    'git-18:4'(X) {
      X.S.todo.delete('issue');
      X.F.chapter(1.8, 'Closes #12', 'Ces deux mots dans une Pull Request la relient à l\'issue.', X.SKY).set('issue:open', 1, 1, 0, 0.01).glow('issue', 0, 1).cue('read', 0.1);
      X.F.chapter(1.8, 'Fusion : l\'issue se ferme seule', 'Quand la Pull Request est fusionnée, GitHub ferme la fiche et garde le lien entre les deux.', X.SKY).set('issue:open', 1, 0, 0.4, 0.42).cue('arrive', 0.4).glow('issue', 0.3, 1);
    },
    'git-17:4'(X) { X.S.todo.delete('pr'); X.F.chapter(2.2, 'Tu proposes un pont', 'De `feature/login` (compare) vers `main` (base). Rien n\'est fusionné : c\'est une demande, et un endroit pour en discuter.', X.SKY).set('pr', 0, 1, 0.1, 0.7).cue('line', 0.1).cue('arrive', 0.7); },
    'git-17:5'(X) { X.S.todo.delete('pr'); X.F.chapter(2.2, 'L\'équipe relit', 'Commentaires, corrections poussées sur la même branche, tests automatiques. Puis une approbation : le pont passe au vert.', X.SKY).set('pr:state', 0, 1, 0.6, 0.62).cue('arrive', 0.6).glow('mr:gh:feature/login', 0, 0.6); },
    'git-17:6'(X) {
      X.S.todo.delete('pr');
      const c = X.F.chapter(2.4, 'Le bouton Merge', 'GitHub crée un commit de fusion et fait avancer `main`. Puis **Delete branch** retire l\'étiquette devenue inutile.'.replace(/\*\*/g, '`'), X.SKY).set('pr:state', 0, 1, 0.3, 0.32);
      online(X, c, 'gh', 0.1, 0.9);
      X.F.chapter(1.6, 'Chez toi, rien n\'a bougé', '`main` et `origin/main` sont toujours sur l\'ancien commit. La leçon suivante s\'en occupe.', X.REPO).glow('r:main', 0, 1).glow('r:origin/main', 0, 1);
    },
    'git-33:1'(X) { X.F.chapter(2, 'La fusion est faite, là-haut', 'Un commit de fusion que ton dépôt ne connaît pas. Et tu es encore sur `feature/login`.', X.SKY).glow('m:gh:ab42', 0, 0.7).glow('r:feature/login', 0.4, 1).cue('read', 0.1).cue('read', 0.5, 3); },
    'git-19:1'(X) {
      const { S, F, G } = X, a = G.siteMid(S, 1, '189d'), b = G.siteMid(S, 0, '189d');
      F.chapter(1.7, 'L\'original appartient à l\'équipe', 'Tu peux le lire, pas y écrire.', X.SKY).glow('up', 0, 1).cue('read', 0.1);
      F.chapter(2.2, 'Fork : une copie dans ton compte', 'Même historique, autre propriétaire. Ici, tu as tous les droits.', X.SKY).send([a, [(a[0] + b[0]) / 2, a[1], 3], b], '189d', 0.05, 0.75, 'warm').set('m:gh:189d', 0, 1, 0.7, 0.9).set('mr:gh:main:vis', 0, 1, 0.75, 0.95).cue('land', 0.9);
      F.done = ['Deux dépôts en ligne', 'GitHub retient le lien entre les deux : c\'est lui qui permettra d\'ouvrir une Pull Request vers l\'original.'];
    },
    'git-24:1'(X) { X.F.chapter(2.2, 'Ta branche part d\'un vieux main', 'Pendant que tu écrivais tes deux commits, `main` a avancé avec « Ajoute la doc ».', X.REPO).glow('c:47a7', 0, 0.6).glow('r:feature/login', 0.3, 1).glow('r:main', 0.5, 1).cue('read', 0.1).cue('read', 0.5, 3); },
    'git-25:1': ['Deux idées dans un seul fichier', 'La correction de `login()` et la nouvelle fonction `logout()`. Un `git add` normal prendrait tout.', 'FRONT', ['w:app.py']],
    'git-35:1'(X) { X.F.chapter(2.2, 'Une correction à emporter, une nouveauté à laisser', '`version-1` est restée au départ. Sur `main`, la faille est corrigée, mais le paiement est entre les deux.', X.REPO).glow('r:version-1', 0, 0.6).glow('c:ccb5', 0.4, 1).cue('read', 0.1).cue('read', 0.5, 3); },
    'git-26:1'(X) { X.F.chapter(2, 'Trois commits, rien de poussé', 'Aucun repère `origin/main` : cet historique n\'appartient qu\'à toi. Tu peux le réécrire.', X.REPO).glow('r:main', 0, 1).cue('read', 0.1); },
    'git-27:1'(X) { walk(X, X.F.chapter(2.4, 'Un bon départ, une mauvaise arrivée', '`v1.0` calculait juste, `main` calcule faux. Quatre commits à examiner.', X.REPO), X.S.commits.map(c => c.id)); },
    'git-28:1'(X) { X.F.chapter(1.8, 'Ouvrons le dernier commit', 'Vu de près, c\'est un petit texte qui renvoie à d\'autres objets.', X.REPO).glow('c:' + X.S.head.nowAt, 0, 1).cue('read', 0.1); },
    'git-29:1'(X) { X.F.chapter(2, 'Un portique sur le chemin', 'Entre l\'index et le dépôt. `login.py` est préparé, et il contient encore un `TODO`.', X.MID).glow('hook', 0, 1).glow('x:login.py', 0.4, 1).cue('read', 0.1); },
    'git-36:1'(X) { X.F.chapter(1.8, 'Un nom, ça s\'invente', 'L\'auteur d\'un commit vient de ce carnet, que chacun remplit comme il veut. Une clé, elle, ne s\'invente pas.', X.CLI).glow('config', 0, 0.7).glow('k:priv', 0.4, 1).cue('read', 0.1); },
    'git-36:6'(X) { X.S.todo.delete('k:hub'); X.F.chapter(2, 'GitHub doit connaître ta clé', 'Ajoutée une seconde fois dans ton compte, avec le type Signing Key. Le badge Verified apparaîtra sur tes commits signés.', X.ALL).send([X.G.spot('keys', X.S), [-1.5, 1, 1.5], X.G.spot('gh', X.S)], 'clé publique', 0, 0.55).set('k:hub', 0, 1, 0.5, 0.7).glow('k:pub', 0, 0.6).cue('plug', 0.7); },
    'git-30:1': ['Deux réglages manquent', 'L\'éditeur des messages, et les fins de ligne. Les trois premiers viennent de la leçon « Installer et configurer Git ».', 'ALL', ['config']]
  };

  return { film, short, plural, LEFTOVER };
})();
