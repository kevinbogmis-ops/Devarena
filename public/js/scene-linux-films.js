// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LES FILMS LINUX
// Une ligne de commande se raconte toujours de la même façon : bash la lit, remplace ce qu'il doit remplacer,
// lance les programmes et les relie. Chaque programme lit des lignes, en rend d'autres, ou change quelque chose.
// Tout vient de la trace du petit shell (scene-linux-sim.js) ; quand il ne sait pas calculer, de la vraie sortie.
// Dépend de scene3d.js, scene-linux-sim.js et scene-linux.js.
// ==========================================================================

const LinuxFilms = (() => {
  const W = LinuxWorld, Sim = LinuxSim, { base } = Sim;
  const short = (s, n = 34) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const plural = (n, one, many) => `${n} ${n > 1 ? many || one + 's' : one}`;
  const q = s => '`' + s + '`', list = a => a.length < 2 ? a.map(q).join('') : a.slice(0, -1).map(q).join(', ') + ' et ' + q(a[a.length - 1]);
  const uniq = a => [...new Set(a)];
  const WHO = ['le propriétaire', 'membre du groupe', 'dans « les autres »'], ACT = { r: 'lire', w: 'écrire', x: 'exécuter' };
  const LEFTOVER = 'La scène suit ce qui vient de se passer.';

  // --- Quel champ regarde la commande ? Pour l'éclairer dans la ligne ---
  function field(line, sep, n) {
    let at = 0;
    const parts = sep ? line.split(sep) : line.trim().split(/\s+/);
    for (let i = 0; i < n - 1; i++) at = line.indexOf(sep || /\s/.exec(line.slice(at))?.[0] || ' ', at + parts[i].length) + 1;
    return parts[n - 1] === undefined ? null : [parts[n - 1], at];
  }
  function marker(s) {
    const a = s.argv, find = (r, txt, pos) => { const full = s.fed[r.i]; let k = r.t === full ? pos : /^\d/.test(txt) && txt.length < 5 ? r.t.lastIndexOf(txt) : r.t.indexOf(txt); if (k < 0) k = r.t.indexOf(txt); return k < 0 ? null : [k, k + txt.length]; };
    if (s.name === 'cut') { const d = (/-d\s*(\S+)/.exec(s.argv.join(' ')) || [])[1] || ';', n = Number(a[a.indexOf('-f') + 1]); return r => { const f = field(s.fed[r.i], d, n); return f && find(r, ...f); }; }
    if (s.name === 'awk') {
      const m = [...a.find(x => x.includes('{') || x.includes('$')).matchAll(/\$(\d+)/g)].map(x => Number(x[1])).filter(Boolean), sep = (a.find(x => x.startsWith('-F')) || '').slice(2);
      return m.length ? r => { const f = field(s.fed[r.i], sep, m[0]); return f && find(r, ...f); } : null;
    }
    if (s.name === 'grep' && !a.some(x => /^-\w*v/.test(x))) { const p = a.slice(1).find(x => !x.startsWith('-')); let re; try { re = new RegExp(p, a.some(x => /^-\w*i/.test(x)) ? 'i' : ''); } catch (e) { return null; } return r => { const m = re.exec(r.t); return m && m[0] ? [m.index, m.index + m[0].length] : null; }; }
    return null;
  }
  const diff = (a, b) => { let i = 0, j = 0; while (i < b.length && a[i] === b[i]) i++; while (j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return b.length - j > i ? [i, b.length - j] : null; };

  // --- Avant et après, réunis ---
  function world(ctx, L) {
    const b = ctx.before, a = ctx.after, res = ctx.cmd ? Sim.run(ctx.cmd, b, { real: ctx.out }) : null, S = { cwd: a.cwd, wasCwd: b.cwd, user: a.user, host: a.host, res, rank: 2 };
    const mb = new Map(b.fs.map(f => [f.p, f])), ma = new Map(a.fs.map(f => [f.p, f])), own = f => Sim.owner(f) + ':' + Sim.group(f);
    const fxs = res ? res.pipes.flatMap(p => p.stages.flatMap(s => s.fx)) : [];
    S.files = uniq([...mb.keys(), ...ma.keys()]).map(p => {
      const x = mb.get(p), y = ma.get(p), f = y || x;
      return { p, d: f.d, l: f.l, i: f.i, z: f.z, t: f.t, wasT: x && x.t, mode: Sim.mode(f), wasMode: x && Sim.mode(x), own: own(f), wasOwn: x && own(x), base: y ? 1 : 0, wasBase: x ? 1 : 0 };
    });
    // Ce qui naît et disparaît dans la même commande
    fxs.forEach(f => { if ((f.k === 'new' || f.k === 'copy') && !S.files.some(x => x.p === f.p)) S.files.push({ p: f.p, d: f.d, t: f.text || '', mode: f.d ? '755' : '644', own: 'student:student', base: 0, wasBase: 0 }); });
    fxs.forEach(f => { const x = f.p && S.files.find(y => y.p === f.p); if (x) { x.touched = true; if ((f.k === 'copy' || f.k === 'move') && !x.wasBase) x.from = f.from; } });
    S.file = p => S.files.find(f => f.p === p);

    const procs = s => [...(s.procs || [{ pid: 1, cmd: 'bash' }]), ...(s.svc ? [{ pid: 'nginx', cmd: 'nginx' }] : [])], pb = procs(b), pa = procs(a);
    S.procs = uniq([...pb, ...pa].map(p => p.pid)).map(pid => ({ ...[...pa, ...pb].find(p => p.pid === pid), base: pa.some(p => p.pid === pid) ? 1 : 0, was: pb.some(p => p.pid === pid) }));
    fxs.filter(f => f.k === 'spawn').forEach(f => { if (!S.procs.some(p => p.pid === f.pid)) S.procs.push({ pid: f.pid, cmd: res.pipes.flatMap(p => p.stages).find(s => s.fx.includes(f)).argv.join(' '), base: 0 }); });
    fxs.filter(f => f.k === 'signal' && f.sig === 'KILL').forEach(f => { const p = S.procs.find(x => x.pid === f.pid); if (p) p.kill = true; });
    const vars = s => [...Object.entries(s.vars || {}).map(([n, v]) => ({ n, v })), ...Object.entries(s.env || {}).map(([n, v]) => ({ n, v, env: true }))], vb = vars(b), va = vars(a);
    S.vars = uniq([...vb, ...va].map(v => v.n)).map(n => ({ ...(va.find(v => v.n === n) || vb.find(v => v.n === n)), base: va.some(v => v.n === n) ? 1 : 0, was: vb.find(v => v.n === n) }));

    const ub = b.users || [], ua = a.users || [];
    S.users = uniq([...ub, ...ua].map(u => u.n)).map(n => ({ ...[...ua, ...ub].find(u => u.n === n), base: ua.some(u => u.n === n) ? 1 : 0, was: ub.some(u => u.n === n) }));
    const gb = b.groups || {}, ga = a.groups || {};
    S.groups = uniq([...Object.keys(gb), ...Object.keys(ga)]).map(n => ({ n, members: ga[n] || [], was: gb[n] || [], base: ga[n] ? 1 : 0, old: !!gb[n] }));
    S.cron = a.cron || [];
    S.wasCron = b.cron || [];
    S.boot = a.boot;
    S.lists = a.lists;
    S.fds = [[0, 'entrée'], [1, 'sortie'], [2, 'erreurs']].map(([n, name]) => ({ n, name }));
    if (L.n === 35) fxs.forEach(f => { if (f.k === 'fd') S.fds.push({ n: f.n, name: f.p, more: true }); if (f.k === 'nofd') S.fds.push({ n: S.fds.length, name: f.p, bad: true, more: true }); });
    if (L.n === 35 && /\/fd/.test(ctx.cmd || '')) S.fds.push({ n: 10, name: 'autre', more: true }, { n: 11, name: 'autre', more: true });

    // Les programmes et leurs panneaux
    S.pipes = [];
    const any = res && /\$\w/.test(ctx.cmd) && /\becho\b/.test(ctx.cmd);
    (res ? res.pipes : []).forEach(p => {
      if (p.skipped) return;
      const run = p.stages.filter(s => s.name && !(s.fx.length && s.fx.every(f => f.k === 'spawn')));
      const P = { src: p, stages: run, bg: p.bg };
      run.forEach((s, k) => {
        s.prior = run[k - 1];
        // Fichiers système et sorties recopiées : la scène n'en a qu'un extrait, on ne compte donc pas les lignes
        s.partial = s.reads.some(p => /^\/(etc|proc)/.test(p)) || s.name === 'env' || !!s.prior && (s.prior.opaque || s.prior.partial && !/^(head|tail|wc|grep)$/.test(s.prior.name));
        const last = k === run.length - 1, next = run[k + 1];
        s.label = (s.sudo && s.name !== 'sudo' ? 'sudo ' : '') + base(s.name);
        s.inside = Sim.BUILTIN.test(s.name) && !s.sudo;
        s.tty = last && !s.redir.to;
        if (s.inplace) s.out = s.inplace;
        if (last && s.err.length) s.out = [...s.err.map(t => ({ t, from: [], err: true })), ...s.out];
        if (last && p.err.length > s.err.length && !s.out.length) s.late = p.err;
        const quiet = s.hidden && s.hidden.length && !s.out.length;
        if (quiet) s.out = s.hidden.map(t => ({ t, from: [], err: true }));
        const wild = s.words.some(w => w.via.length) && s.name !== 'export' || any && s.name === 'echo';
        if (!k) {
          if (s.script && s.name !== 'find') { const t = Sim.lines((b.fs.find(f => f.p === s.script) || a.fs.find(f => f.p === s.script) || {}).t); P.feed = { title: base(s.script), tone: 'file', rows: W.pick(t.map(x => ({ t: x })), uniq(s.trace || [])), exec: s.trace }; s.whole = true; } else if (wild && !(s.fed && s.fed.length)) { P.feed = { title: 'ce que reçoit ' + base(s.name), tone: 'args', rows: W.pick(s.argv.map(t => ({ t }))) }; s.args = true; } else if (s.fed && s.fed.length) P.feed = { title: (uniq(s.reads).map(base).join(' + ') || 'entrée') + (s.partial ? ' (extrait)' : ''), tone: 'file', rows: W.pick(s.fed.map(t => ({ t })), uniq(s.out.flatMap(l => l.from)).filter(f => typeof f === 'number')) };
          if (P.feed && s.fed && !s.args && !s.whole) P.feed.marks = marker(s);
        } else s.marks = s.fed ? marker(s) : null;
        columns(s);
        if (s.name === 'sort' || s.name === 'cat' || s.name === 'tee' || s.name === 'tr') s.keepAll = true;
        if (s.out.length || s.redir.to && s.saved) {
          const only = s.out.length && s.out.every(l => l.err), rows = W.pick(s.out, next ? uniq(next.out.flatMap(l => l.from)).filter(f => typeof f === 'number') : []);
          s.panel = { title: quiet ? '/dev/null' : s.inplace ? base(s.reads[0]) + ' (nouveau)' : s.saved ? (s.path === '/dev/null' ? '/dev/null' : base(s.path)) : last ? 'à l\'écran' : 'sortie de ' + base(s.name) + (s.name === 'env' ? ' (extrait)' : ''), tone: only ? 'bad' : s.saved ? 'file' : '', rows };
          s.quiet = quiet;
          decorate(s, k ? run[k - 1] : null);
        }
      });
      if (P.stages.length) { W.lay(P); S.pipes.push(P); }
      P.sets = p.stages.flatMap(s => s.sets);
      P.fx = p.stages.flatMap(s => s.fx.filter(f => f.k === 'spawn'));
      P.alone = !P.stages.length;
      S.all = [...(S.all || []), P];
    });
    S.crate = (fxs.find(f => f.k === 'pkg' || f.k === 'nopkg') || {}).p;
    S.todo = changes(b, a);
    return S;
  }
  // Un tableau trop large : on ne dessine que les colonnes qui comptent (la vraie sortie est dans le terminal)
  const COLUMNS = { 'ps aux': [0, 1, 2, 7, 10], 'ps -ef': [0, 1, 2, 7], df: [1, 2, 3, 4, 5], free: [0, 1, 2, 6] };
  function columns(s) {
    if (s.name === 'top') s.out.forEach(l => { const w = l.t.trim().split(/\s+/); if (w.length > 11 && /^(\d+|PID)$/.test(w[0])) l.b = [w[0].padStart(4), w[1].padEnd(7), w[8].padStart(5), w[9].padStart(5), w[11]].join(' '); });
    const keep = COLUMNS[s.name === 'ps' ? 'ps ' + s.argv[1] : s.name];
    if (!keep) return;
    const last = keep[keep.length - 1], rows = s.out.map((l, i) => { const w = l.t.trim().split(/\s+/); if (s.name === 'free' && !i) w.unshift(''); return keep.map(k => (k === last ? w.slice(k).join(' ') : w[k]) || ''); }), size = keep.map((_, k) => Math.max(...rows.map(r => r[k].length)));
    s.out.forEach((l, i) => { l.b = rows[i].map((t, k) => t.padEnd(size[k])).join('  ').trimEnd(); });
    s.part = true;
  }
  // Barres et morceaux éclairés dans les sorties
  function decorate(s, prev) {
    const R = s.panel.rows, at = r => s.out[r.i], num = r => parseFloat((/^\s*(\d+)\s/.exec(r.i >= 0 ? at(r).t : '') || [])[1]);
    if (s.name === 'uniq' && s.argv.includes('-c') || s.name === 'sort' && prev && prev.name === 'uniq' || s.name === 'head' && prev && prev.name === 'sort' && /^\s+\d/.test(s.out[0] ? s.out[0].t : '')) { const max = Math.max(...R.map(r => num(r) || 0)); R.forEach(r => { if (num(r)) r.bar = num(r) / max * 0.9; }); }
    if (s.name === 'du' || s.name === 'sort' && prev && prev.name === 'du') { const u = { K: 1, M: 1024 }, kb = t => { const m = /^([\d.]+)([KM]?)/.exec(t); return m ? m[1] * (u[m[2]] || 1) : 0; }, max = Math.max(...s.out.map(l => kb(l.t))); R.forEach(r => { if (r.i >= 0) r.bar = kb(at(r).t) / max * 0.95; }); }
    if (s.name === 'df') R.forEach(r => { const m = r.i > 0 && /(\d+)%/.exec(at(r).t); if (m) { r.bar = m[1] / 100; r.hot = null; } });
    if (s.name === 'free') R.forEach(r => { const m = r.i > 0 && /:\s+([\d.]+)Gi\s+([\d.]+)(Gi|B)/.exec(at(r).t); if (m) r.bar = m[3] === 'B' ? 0 : m[2] / m[1]; });
    if (s.name === 'sed' && s.fed) R.forEach(r => { if (r.i >= 0 && at(r).hot) { const h = diff(s.fed[at(r).from[0]], r.t); if (h) r.hot = h; } });
    if (s.part) s.panel.title += ' (extrait)';
  }
  // Tout ce qui diffère entre avant et après : chaque film doit le raconter
  function changes(b, a) {
    const out = new Set(), mb = new Map(b.fs.map(f => [f.p, f])), ma = new Map(a.fs.map(f => [f.p, f])), J = JSON.stringify;
    ma.forEach((f, p) => { const x = mb.get(p); if (!x) out.add('+' + p); else if (x.t !== f.t || x.z !== f.z) out.add('t' + p); if (x && Sim.mode(x) !== Sim.mode(f)) out.add('m' + p); if (x && (Sim.owner(x) !== Sim.owner(f) || Sim.group(x) !== Sim.group(f))) out.add('o' + p); });
    mb.forEach((f, p) => { if (!ma.has(p)) out.add('-' + p); });
    if (a.cwd !== b.cwd) out.add('cwd');
    ['procs', 'vars', 'env', 'users', 'groups', 'cron', 'svc', 'boot', 'lists'].forEach(k => { if (J(a[k] || 0) !== J(b[k] || 0) && !(J(a[k]) === '{}' && !b[k]) && !(J(a[k]) === '[]' && !b[k])) out.add(k); });
    return out;
  }

  // --- Le film ---
  function film(ctx, L) {
    const F = new Scene3d.Film(), S = world(ctx, L), G = W.geometry(L, S), X = { F, S, L, G, ctx, out: ctx.out || [], after: ctx.after };
    G.S = S;
    Object.assign(F, { plan: L, geo: G, world: S, i: ctx.i });
    X.ALL = L.annex ? null : ['all', Math.max(760, (G.RW + 10) * 29)];
    X.DISK = ['disk', Math.max(430, (G.W + G.D) * 29.4 + 120)];
    X.BENCH = ['bench', Math.max(560, G.RW * 34)];
    X.ANNEX = ['annex', 480];
    F.home = X.ALL;
    if (!ctx.cmd) lecture(X);
    else {
      S.pipes.forEach((p, i) => { F.tracks.set('pl:' + i, []); });
      let i = -1, before = null;
      S.all.forEach((p, k) => { if (!p.alone) i++; tellPipe(X, p, p.alone ? -1 : i, k, before); before = p; });
      if (S.todo.size) everything(X, F.chapter(1.6, 'Et voilà le résultat', LEFTOVER, X.ALL));
    }
    if (!F.done) { const c = F.chapters[F.chapters.length - 1]; F.done = [c.title, c.text]; }
    return F;
  }
  // Filet de sécurité : remet tout à l'état d'arrivée
  function everything(X, c) {
    X.S.todo.forEach(k => {
      const p = k.slice(1);
      if (k[0] === '+' && p[0] === '/') c.set(`f:${p}:vis`, 0, 1);
      if (k[0] === '-' && p[0] === '/') c.set(`f:${p}:vis`, 1, 0);
    });
    X.S.todo.clear();
  }
  const did = (X, ...ks) => ks.forEach(k => X.S.todo.delete(k));

  // --- Bash lit la ligne et lance ---
  const START_SAY = {
    1: s => s.unknown ? [`Bash cherche ${q(s.name)}`, 'Ce n\'est pas une commande interne. Il fouille alors chaque dossier du PATH, un par un.'] : s.denied && s.denied.op === 'x' ? [`Bash veut lancer ${q(base(s.name))}`, 'Le chemin est donné en entier : pas besoin de chercher dans le PATH. Il faut maintenant que le noyau accepte.'] : s.inside ? [`${q(s.name)} fait partie de bash`, 'Pas de programme à lancer : le shell s\'en charge lui-même.']
      : s.script ? [s.name === 'bash' ? 'Un second bash démarre' : `Bash lance ${q(base(s.script))}`, s.name === 'bash' ? `Ton shell en lance un autre, et lui confie ${q(base(s.script))}. Il lira le fichier ligne par ligne.` : 'La première ligne du fichier dit quel interpréteur doit le lire. Sans elle, bash s\'en occupe.']
        : [`Bash lance ${q(base(s.name))}`, 'Il trouve le programme sur le disque et le démarre : un nouveau processus, qui disparaîtra une fois son travail fini.'],
    2: () => ['Deux programmes, un tube', 'Bash les démarre en même temps. Le tube `|` relie la sortie du premier à l\'entrée du second.'],
    n: n => [`${['', '', '', 'Trois', 'Quatre', 'Cinq'][n]} programmes à la chaîne`, 'Ils démarrent tous ensemble. Chacun ne connaît que ce qui entre par son tube et ce qui en sort.']
  };
  function tellPipe(X, p, i, k, prev) {
    const { F, G, L } = X;
    if (p.sets.length) setVars(X, p);
    if (p.fx.length) spawn(X, p);
    if (p.alone) return;
    const n = p.stages.length, first = p.stages[0], end = p.end;
    const text = n === 1 ? (first.sudo ? ['sudo prend le relais', first.name === 'sudo' ? 'Pas de commande à lancer cette fois : il va seulement relire ses règles pour ton compte.' : `Il vérifie que ton compte a le droit, puis lance ${q(base(first.name))} au nom de root.`] : START_SAY[1](first)) : n === 2 ? START_SAY[2]() : START_SAY.n(n);
    const op = k && prev && prev.bg ? '&' : p.src.op;
    const again = k && n === 1 && !first.sudo && !first.script ? { ';': 'Puis la commande suivante', '&&': 'Tout s\'est bien passé : la suite', '&': 'Sans attendre, la suite' }[op] : null;
    const why = { '&&': '`&&` ne lance la suite que si la commande d\'avant a réussi.', '&': 'La tâche de fond continue de son côté. Bash passe tout de suite à la commande suivante.' }[op] || '`;` enchaîne sans condition : la suite part même après une erreur.';
    const c = F.chapter(n > 1 ? 2.3 : 1.7, again || text[0], k ? (first.inside ? `${q(first.name)} fait partie de bash. ` : '') + why : text[1], n > 1 ? G.frame(0, end) : G.frame(-1.5, Math.max(4, first.x + first.w + 1)));
    X.launch = c;
    // Un seul groupe de programmes à la fois sur l'établi
    if (prev && !prev.alone) c.set('pl:' + (i - 1), 1, 0, 0, 0.15);
    F.tracks.get('pl:' + i).length = 0;
    c.set('pl:' + i, 0, 1, 0, 0.05);
    if (!k) c.set('typed', 0, 1, 0, 0.25).send([G.cliMid, [-0.4, 3, 0.8], [1.2, 3, 0.9]], 'la ligne', 0.02, 0.35);
    p.stages.forEach((s, j) => {
      const a = 0.35 + 0.45 * j / n;
      c.set(`m:${i}:${j}`, 0, 1, a, a + 0.18).cue('start', a);
      c.set(`run:m:${i}:${j}`, 0, 0, 0, 0.01);
    });
    c.set('tube:' + i, 0, 1, 0.7, 1);
    if (n > 1) c.cue('plug', 0.85);
    if (p.feed) c.set(`pn:${i}:in`, 0, 0, 0, 0.01).set('fill:' + i, 0, 0, 0, 0.01);
    p.stages.forEach((s, j) => tellStage(X, p, i, s, j));
    const w = G.frame(Math.max(-0.2, (p.feed || p.stages[0]).x - 0.4), end, 3.4);
    // À la fin, le résultat doit se lire : on cadre les panneaux, sauf si l'important est ailleurs
    const far = p.stages.some(s => s.fx.some(f => /^(user|nouser|group|member|cron|nocron|svc|boot|lists|pkg|nopkg|fd|nofd)$/.test(f.k)));
    if (p.stages.some(s => s.panel) && !far && !L.rights && !L.inodes) { F.home = n > 3 ? G.frame(p.stages[n - 2].x - 2.6, end, 3.4) : w; F.close = true; } else { F.home = X.ALL; F.close = false; }
  }

  function span(X, p, j) {
    const s = p.stages[j], a = j ? p.stages[j - 1].panel || p.stages[j - 1] : p.feed || s, b = s.panel || s;
    return X.G.frame(a.x - 0.3, b.x + (b.w || 2) + 0.3, 3.2);
  }
  function tellStage(X, p, i, s, j) {
    const { F, G } = X, id = `m:${i}:${j}`, at = span(X, p, j);
    // 1. Ce que bash a remplacé avant de lancer
    if (!j && s.args) {
      const [t, say] = expansion(s), c = F.chapter(2.3, t, say, G.frame(-0.5, s.x + s.w, 3.2));
      c.set(`pn:${i}:in`, 0, 1, 0, 0.2).set('fill:' + i, 0, 1, 0.1, 0.8);
      s.argv.slice(0, 6).forEach((_, n) => c.cue('read', 0.15 + n * 0.1, n));
      s.words.filter(w => w.via.includes('glob')).flatMap(w => w.out).forEach(o => c.glow('f:' + Sim.abs(X.ctx.before, o), 0, 0.7));
    }
    // 2. Le noyau contrôle, et parfois refuse
    if (s.denied) { denied(X, s, id, at, i, j); return; }
    if (OPAQUE[key(s)]) { OPAQUE[key(s)](X, s, { id, at, i, j, p }); afterFx(X, s, i, j); return; }
    // 3. Le fichier s'ouvre
    if (!j && p.feed && !s.args) {
      const f = s.script || s.reads[0], c = F.chapter(s.script ? 1.9 : 1.6, s.script ? 'Il lit le script' : `${q(base(s.name))} ouvre ${s.reads.length > 1 ? 'les fichiers' : q(base(f))}`, s.script ? 'Une ligne à la fois, de haut en bas.' : s.via ? `${q(base(s.via))} est un lien : le noyau suit le chemin et ouvre ${q(base(f))}.` : `Il demande le contenu au noyau${s.partial && !/^\/proc/.test(f) ? ', qui vérifie d\'abord les droits' : ''}. ${/^\/proc/.test(f) ? 'Ce fichier n\'est pas sur le disque : le noyau l\'écrit à l\'instant où on le lit.' : s.partial ? '' : `${plural(s.fed ? s.fed.length : p.feed.rows.length, 'ligne')} à lire.`}`, G.frame(p.feed.x - 0.6, p.feed.x + p.feed.w + 1.4, 3.6));
      c.set(`pn:${i}:in`, 0, 1, 0.35, 0.6).set('fill:' + i, 0, 1, 0.45, 0.95).glow('f:' + f, 0.05, 0.6).set('gate:ok', 0, 1, 0.12, 0.2).set('gate:ok', 1, 0, 0.5, 0.6);
      c.send([...G.toDisk(G.stage(i, j), s.via || f)].reverse(), base(f), 0.05, 0.42).cue('land', 0.5);
    }
    // 4. Le travail lui-même
    const say = WORK[s.name] && (s.panel || !s.fx.length && s.name !== 'systemctl' && s.name !== 'crontab') ? WORK[s.name](s, X) : s.unknown ? ['Introuvable', 'Aucun dossier ne contient ce nom. Vérifie les majuscules et l\'orthographe : Linux ne devine pas. Le code de retour vaut 127.'] : null;
    if (s.name === 'find') walk(X, s, i, j, at);
    else if (s.name === 'which') search(X, s, i, j, at);
    else if (s.script) runScript(X, p, s, i, j, at);
    else if (s.panel && say) {
      const rows = s.panel.rows.length, tail = !p.stages[j + 1], c = F.chapter(Math.min(3.2, 1.7 + 0.2 * rows), say[0], say[1], at);
      c.set('run:' + id, 0, 1, 0.08, 0.88);
      for (let n = 0; n < Math.min(5, rows); n++) c.cue(s.out[0] && s.out[0].err ? 'deny' : 'read', 0.2 + 0.6 * n / rows, n);
      s.out.flatMap(l => l.from).filter(f => String(f).startsWith('/')).slice(0, 12).forEach((f, n, all) => c.glow('f:' + f, 0.1 + 0.6 * n / all.length, 0.35 + 0.6 * n / all.length));
      if (tail && s.tty) c.print(s.out.length, 0.3, 0.9);
    } else if (say) F.chapter(1.7, say[0], say[1], at).set('run:' + id, 0, 1, 0.1, 0.8).cue('read', 0.3);
    else X.launch.set('run:' + id, 0, 1, 0.98, 1);
    afterFx(X, s, i, j);
    // 5. Où va la sortie
    if (s.quiet) F.chapter(1.8, 'L\'erreur part au trou noir', '`2>` détourne le canal des erreurs. `/dev/null` avale tout ce qu\'on lui donne : tu ne vois rien, mais la commande a bien échoué.', at).set(`pn:${i}:${j}`, 1, 0.25, 0.4, 1).cue('drop', 0.5);
    else if (s.saved && s.path === '/dev/null') F.chapter(1.7, 'La sortie est jetée', '`/dev/null` avale tout. On ne garde que ce qui compte ici : la commande a-t-elle réussi ?', at).set(`pn:${i}:${j}`, 1, 0.25, 0.4, 1).cue('drop', 0.5);
    else if (s.saved) {
      const f = s.fx.find(x => x.redir) || {}, add = f.k === 'append', blank = f.k === 'write' && !(X.S.file(s.path) || {}).wasT, c = F.chapter(2.2, add ? `Ajouté à la fin de ${q(base(s.path))}` : blank ? `Le texte entre dans ${q(base(s.path))}` : f.k === 'write' ? `${q(base(s.path))} est écrasé` : `Un nouveau fichier, ${q(base(s.path))}`, add ? '`>>` garde ce qu\'il y avait et écrit à la suite.' : blank ? 'Un seul `>` remplace tout le contenu. Ici le fichier était vide : rien n\'est perdu.' : f.k === 'write' ? 'Un seul `>` : l\'ancien contenu est perdu, sans question.' : '`>` branche la sortie sur un fichier au lieu de l\'écran. Rien ne s\'affiche : tout est dedans.', X.ALL);
      c.send(G.toDisk(G.panel(s.panel), s.path), base(s.path), 0, 0.55);
      if (f.k === 'new') c.set(`f:${s.path}:vis`, 0, 1, 0.5, 0.75).cue('land', 0.7); else c.set(`f:${s.path}:rev`, 0, 1, 0.55, 0.6).set(`f:${s.path}:new`, 0, 1, 0.55, 0.65).set(`f:${s.path}:new`, 1, 0, 0.9, 1).cue('land', 0.6);
      did(X, '+' + s.path, 't' + s.path);
    }
  }
  const key = s => s.opaque ? (s.name === 'systemctl' || s.name === 'apt-get' || s.name === 'apt-cache' || s.name === 'ip' ? s.name + ' ' + s.argv.slice(1).filter(a => !a.startsWith('-'))[0] : s.name === 'ls' && s.argv[1] !== '--help' ? '' : s.name === 'ls' ? 'help' : s.name === 'man' && s.argv[1] === '-k' ? 'man -k' : s.name === 'ps' || s.name === 'bash' ? s.name + ' ' + s.argv[1] : base(s.name)) : '';

  // --- Ce que bash remplace ---
  function expansion(s) {
    const via = k => s.words.filter(w => w.via.includes(k)), g = via('glob')[0], b = via('brace')[0], sub = s.subs[0], v = via('var');
    if (sub) return ['La commande entre parenthèses d\'abord', `Bash joue ${q(short(sub.raw, 40))}, récupère sa sortie (${q(short(sub.out, 20))}) et la met à sa place dans la phrase.`];
    if (g) return [`${q(g.raw)} devient ${plural(g.out.length, 'nom')}`, `C'est bash qui regarde dans le dossier et remplace le joker. ${q(base(s.name))} ne voit jamais l'étoile, seulement ${list(g.out.slice(0, 4))}.`.replace('l\'étoile', /\*/.test(g.raw) ? 'l\'étoile' : 'le joker')];
    if (b) return [`Les accolades donnent ${b.out.length} mots`, `Bash les fabrique sans regarder le disque : ${list(b.out.slice(0, 3))}.`];
    if (v.length) { const bad = v[0].out[0]; return ['Bash remplace les variables', `${list(uniq(v.map(w => (/\$(\w+|[?!$])/.exec(w.raw) || [''])[0]).filter(Boolean)))} : la valeur prend la place du nom, puis ${q(base(s.name))} reçoit ${q(short(bad, 30))}.`]; }
    return ['Entre apostrophes, rien ne bouge', `Bash transmet le texte tel quel : ${q(base(s.name))} reçoit ${q(short(s.argv[1], 30))}, avec le signe dollar.`];
  }

  // --- Les programmes qui transforment des lignes ---
  const has = (s, l) => s.argv.slice(1).some(a => new RegExp(`^-[A-Za-z]*${l}`).test(a)), opt = (s, k) => s.argv[s.argv.indexOf(k) + 1];
  const errOnly = s => s.out.length && s.out.every(l => l.err);
  const fail = s => ['Un message d\'erreur', `Il sort par le canal des erreurs, et le code de retour vaut ${s.code}. ${q(base(s.name))} n'a rien changé.`];
  const wrap = o => Object.fromEntries(Object.entries(o).map(([k, f]) => [k, (s, X) => errOnly(s) && s.name !== 'crontab' && !s.fx.some(x => x.k !== 'null') ? fail(s) : f(s, X)]));
  const WORK = wrap({
    cat: s => ['Tout est recopié', s.redir.to ? 'Chaque ligne part vers la sortie, dans l\'ordre.' : s.via ? 'Le contenu affiché est celui du fichier visé, pas celui du lien.' : `${q('cat')} recopie chaque ligne telle quelle, dans l'ordre. Le fichier ne change pas.`],
    head: s => {
      const n = Number(opt(s, '-n')) || 10, rest = s.fed ? s.fed.length - s.out.length : 0;
      return [n > 1 ? `Les ${n} premières lignes` : 'La première ligne', `${s.prior && s.partial ? `Il ferme le tube dès qu'il en a ${n} : le programme d'avant n'a pas besoin d'aller plus loin` : s.partial ? `${q('head')} s'arrête là : le reste du fichier ne sort pas` : `${q('head')} s'arrête là : ${rest > 1 ? `les ${rest} autres ne sortent pas` : rest ? 'la dernière ne sort pas' : 'il n\'y en avait pas plus'}`}.${s.argv.includes('-n') ? ' Sans `-n`, il en montrerait 10.' : ''}`];
    },
    tail: s => s.live ? ['Il reste branché', 'D\'abord les 10 dernières lignes, puis chaque nouvelle ligne dès qu\'elle est écrite. Il ne s\'arrête qu\'avec Ctrl+C.'] : [`Les ${s.out.length} dernières lignes`, 'Dans un journal, le plus récent est en bas : c\'est presque toujours là qu\'il faut regarder.'],
    wc: s => [`${plural(s.fed ? s.fed.length : 0, 'ligne')}, un seul nombre`, `${q('wc -l')} ne garde aucune ligne : il les compte et rend le total.`],
    grep: s => {
      const n = s.out.length, p = s.argv.slice(1).find(a => !a.startsWith('-')), all = s.fed ? s.fed.length : 0;
      if (has(s, 'c')) return ['Il compte au lieu d\'afficher', `Chaque ligne qui contient ${q(p)} ajoute 1. Seul le total sort.`];
      if (has(s, 'v')) return [`Tout sauf ${q(p)}`, `${q('-v')} inverse le tri : une ligne qui contient le motif est écartée. Il en reste ${n} sur ${all}.`];
      if (!n) return ['Aucune ligne ne correspond', `${q(p)} n'apparaît nulle part. ${q('grep')} n'affiche rien et rend le code 1.`];
      return [`${n > 1 ? n + ' lignes passent' : 'Une ligne passe'}`, `Chaque ligne est comparée à ${q(short(p, 24))}. ${s.partial ? 'Les autres sont écartées.' : all > n ? `${all - n === 1 ? 'Une est écartée' : all - n + ' sont écartées'}.` : 'Toutes correspondent.'}${has(s, 'i') ? ' `-i` : majuscules ou minuscules, c\'est pareil.' : ''}${has(s, 'n') ? ' `-n` ajoute le numéro de la ligne.' : ''}`];
    },
    sort: s => [has(s, 'n') || has(s, 'h') ? (has(s, 'r') ? 'Du plus grand au plus petit' : 'Du plus petit au plus grand') : 'Par ordre alphabétique', `${q('sort')} attend d'avoir reçu toutes les lignes, puis les rend dans l'ordre.${has(s, 'k') ? ` Il compare la colonne ${opt(s, '-k')}.` : ''}${has(s, 'u') ? ' `-u` ne garde qu\'un exemplaire de chaque.' : ''}${has(s, 'n') ? ' `-n` lit des nombres : 10 vient après 2.' : has(s, 'h') ? ' `-h` comprend les unités : 1M dépasse 900K.' : ''}`],
    uniq: s => {
      const names = s.out.map(l => l.t.replace(/^\s*\d+ /, '')), miss = names.find((t, i) => names.indexOf(t) !== i);
      if (miss) return ['Des doublons passent encore', `${q('uniq')} ne compare que deux lignes voisines. ${q(miss)} revient plus loin : il fallait trier avant.`];
      return [has(s, 'c') ? 'Les voisines identiques se rejoignent' : 'Un seul exemplaire de chaque', `Les lignes identiques qui se suivent n'en font plus qu'une.${has(s, 'c') ? ' `-c` écrit devant combien elles étaient.' : ''}`];
    },
    cut: s => [`Seule la colonne ${opt(s, '-f')} sort`, `${q('cut')} coupe chaque ligne à chaque ${q((/-d\s*(\S+)/.exec(s.argv.join(' ')) || [])[1] || 'tabulation')} et ne garde que ce morceau.`],
    tr: s => ['Caractère par caractère', has(s, 'd') ? 'Les caractères donnés sont supprimés, un par un.' : `Chaque lettre de ${q(s.argv[1])} est remplacée par celle qui a le même rang dans ${q(s.argv[2])}.`],
    awk: s => {
      const p = s.argv.find(a => /[{$]/.test(a)), cond = /^([^{]+)\{|^([^{]+)$/.exec(p), c = cond && (cond[1] || cond[2]).trim(), end = /END/.test(p), n = s.fed ? s.fed.length : 0;
      if (end) return ['Un total à la fin', `${/\+=/.test(p) ? 'À chaque ligne, la colonne s\'ajoute à une variable.' : `À chaque ligne où ${q(short(c.replace(/END/, ''), 24))} est vrai, le compteur avance.`} \`END\` attend la dernière ligne pour afficher le résultat.`];
      if (c) return [`${s.out.length > 1 ? s.out.length + ' lignes sur ' + n : 'Une ligne sur ' + n}`, `La condition ${q(short(c, 26))} est testée sur chaque ligne. ${/print/.test(p) ? 'Pour celles qui passent, seules les colonnes demandées sortent.' : 'Celles qui passent sortent entières.'}`];
      return [(p.match(/\$/g) || []).length > 1 ? 'Une phrase par ligne' : `La colonne ${(/\$(\d+)/.exec(p) || [])[1]} de chaque ligne`, `${q('awk')} découpe chaque ligne ${s.argv.some(a => a.startsWith('-F')) ? 'à chaque ' + q(s.argv.find(a => a.startsWith('-F')).slice(2)) : 'aux espaces'} : \`$1\` est le premier morceau, \`$2\` le deuxième, et ainsi de suite.`];
    },
    sed: s => {
      const x = s.argv.slice(1).find(a => !a.startsWith('-')), n = s.out.filter(l => l.hot).length;
      if (/d$/.test(x)) return ['La ligne visée disparaît', `${q(x)} supprime les lignes qui contiennent le motif. Seulement dans ce qui s'affiche : le fichier garde tout.`];
      if (/p$/.test(x)) return ['Seulement les lignes demandées', '`-n` fait taire `sed`, `p` lui dit d\'imprimer. Sans `-n`, tout sortirait, et ces lignes deux fois.'];
      if (/\\1/.test(x)) return ['Les morceaux changent de place', 'Chaque parenthèse retient un morceau de la ligne. `\\1` et `\\2` les redonnent, dans l\'ordre que tu veux.'];
      return [n > 1 ? `${n} lignes modifiées` : n ? 'Une ligne modifiée' : 'Rien à remplacer', `${q(short(x, 30))} : dans chaque ligne, le premier texte trouvé est remplacé par le second.${s.inplace ? ' `-i` écrit le résultat dans le fichier.' : ' Le fichier, lui, ne change pas.'}`];
    },
    tee: s => ['Un T de plomberie', `Ce qui entre sort deux fois : une copie dans ${list(s.argv.slice(1).filter(a => !a.startsWith('-')))}, une autre qui continue son chemin.${has(s, 'a') ? ' `-a` écrit à la suite.' : ''}`],
    xargs: s => {
      const cmd = (s.calls[0] || []).filter(a => a)[0], n = s.calls.length;
      if (cmd === 'echo') return [n > 1 ? `${n} lancements de ${q('echo')}` : 'Un seul lancement', `${q('xargs')} transforme les mots reçus en arguments. ${s.argv.includes('-n') ? '`-n 1` : un mot par lancement.' : 'Sans `-n`, il les donne tous d\'un coup.'}`];
      return [`Les lignes deviennent des arguments`, `${q(cmd)} ne lit pas son entrée. ${q('xargs')} écrit donc la commande pour lui : ${q(short(s.calls[0].join(' '), 60))}.`];
    },
    echo: s => [s.out.length ? `${q('echo')} répète` : 'Rien à dire', 'Il écrit ses arguments, séparés par une espace, puis passe à la ligne.'],
    printf: () => ['Le texte est fabriqué', '`printf` remplace chaque `\\n` par un vrai retour à la ligne. `echo` le laisserait tel quel.'],
    ls: s => {
      const n = uniq(s.out.flatMap(l => l.from)).length;
      if (s.path === '/dev/null') return ['Il lit le dossier', 'Le noyau répond comme d\'habitude. Seul change l\'endroit où part la réponse.'];
      if (s.argv.includes('-l') || has(s, 'l')) return ['Une ligne par élément', 'Le noyau donne la fiche de chacun : type et droits, propriétaire, groupe, taille, date. Le nom vient en dernier.'];
      return [s.opaque ? 'La liste des noms' : n === 1 ? 'Un seul nom' : n ? plural(n, 'nom') : 'Dossier vide', `${q('ls')} demande au noyau ce que contient le dossier${s.argv[1] && !s.args ? ' ' + q(s.argv[1]) : s.args ? '' : ' courant'}. Il ne lit pas le contenu des fichiers.`];
    },
    stat: s => ['La fiche du fichier', s.argv.join(' ').includes('%h') ? 'L\'inode (le numéro des données), le nombre de noms qui y mènent, puis le nom lui-même.' : s.argv.join(' ').includes('%N') ? 'Un lien symbolique affiche le chemin qu\'il contient.' : s.argv.join(' ').includes('%s') ? 'Taille annoncée : 0 octet. Rien n\'est rangé sur le disque.' : 'Les droits en chiffres, puis en lettres, puis le nom.'],
    readlink: s => ['Le chemin écrit dans le lien', `Un lien symbolique ne contient que ça : ${q(s.out[0] ? s.out[0].t : '')}. ${q('readlink')} ne vérifie pas que la cible existe.`],
    whoami: s => [`Tu es ${q(s.out[0].t)}`, s.sudo ? 'Le temps de cette commande seulement. La suivante sera de nouveau lancée par ton compte.' : 'Chaque processus appartient à un compte. Celui-ci a hérité du tien.'],
    hostname: s => [`La machine s'appelle ${q(s.out[0].t)}`, 'Le noyau garde ce nom en mémoire. Utile à vérifier avant de taper une commande risquée sur un serveur.'],
    uname: () => ['Le noyau se présente', '`uname` pose la question au noyau lui-même. Tout ce que tu vois ici passe par lui.'],
    pwd: s => ['Où es-tu ?', `Bash s'en souvient en permanence : ${q(s.out[0].t)}. Un chemin sans \`/\` au début part de là.`],
    umask: () => ['Les droits retirés d\'office', '`0022` : le groupe et les autres perdent le droit d\'écrire. Un fichier naît donc en 644, un dossier en 755.'],
    ulimit: s => s.out.length ? ['Le plafond de ce shell', `${s.out[0].t} fichiers ouverts au plus, connexions et tubes compris. Les programmes lancés d'ici en héritent.`] : ['Le plafond change', 'Pour ce shell et ce qu\'il lancera, rien d\'autre.'],
    id: s => [s.argv[1] ? `La carte d'identité de ${q(s.argv[1])}` : 'Ta carte d\'identité', `Le système ne connaît que des numéros : ${q((s.out[0].t.match(/uid=\d+/) || [''])[0])}. Les noms sont là pour nous.`],
    groups: s => ['Les groupes du compte', `${s.out[0].t.split(' ').length > 1 ? 'Chacun apporte ses droits.' : 'Un seul : celui qui porte son nom.'} Les droits « groupe » d'un fichier s'appliquent à ses membres.`],
    getent: () => ['Une ligne de la base', 'Le nom, le mot de passe (jamais ici), le numéro, puis les membres ou le compte.'],
    jobs: s => [s.out.length ? plural(s.out.length, 'tâche') + ' de fond' : 'Aucune tâche', 'Bash garde la liste de ce qu\'il a lancé avec `&`. Un autre terminal ne la verrait pas.'],
    pgrep: s => [`${plural(s.out.length, 'processus', 'processus')} à ce nom`, 'Le noyau donne la liste des processus, `pgrep` garde ceux dont le nom correspond. Le premier nombre est le PID.'],
    ps: () => ['La liste des processus', 'Le noyau connaît tout ce qui tourne.'],
    env: () => ['Une copie de l\'environnement', '`env` est un programme : il n\'a reçu que les variables exportées. Une variable simple serait restée dans bash.'],
    type: s => [s.out[0].t.includes('builtin') ? 'Une commande interne' : 'Un programme du disque', `Bash cherche ce que veut dire ${q(s.argv[1])} pour lui.${s.out[0].t.includes('builtin') ? ' Il n\'y a aucun programme à lancer : changer de dossier, seul le shell peut le faire pour lui-même.' : ''}`],
    crontab: s => s.out.length ? (s.out[0].err ? ['Aucune crontab', 'Ton compte n\'a encore rien demandé à cron.'] : ['Ta crontab, relue', 'Une ligne par tâche : cinq champs pour l\'horaire, puis la commande.']) : ['La crontab est installée', '`-` veut dire « lis ce qui arrive par le tube ».'],
    du: s => [has(s, 's') ? 'Un total par dossier' : 'Fichier par fichier', `${q('du')} additionne la place occupée sur le disque.${has(s, 'h') ? ' `-h` écrit des tailles lisibles.' : ' Sans `-h`, ce sont des kilo-octets.'}`],
    tar: s => has(s, 't') ? ['Le sommaire de l\'archive', '`-t` lit la liste sans rien extraire.'] : ['La liste défile', '`-v` nomme chaque fichier au passage.'],
    rm: () => ['Il dit ce qu\'il fait', '`-v` affiche chaque suppression.'],
    systemctl: s => ['La réponse de systemd', `${q(s.out[0].t)}.`],
    zip: () => ['Au travail', '`zip` range les fichiers.'],
    bash: s => s.argv[1] === '-c' ? ['Il joue la ligne donnée', 'Le plafond baissé ne vaut que pour ce second bash et ce qu\'il lance. Deux messages d\'erreur arrivent à l\'écran : voyons pourquoi.'] : ['Ce que le script affiche', 'Les messages sortent dans l\'ordre.']
  });

  // find : il visite tout l'arbre et teste chaque élément
  function walk(X, s, i, j, at) {
    const { F } = X, n = s.walk.length, hit = s.walk.filter(w => w.ok).length, crit = s.argv.slice(1).filter(a => a.startsWith('-') && a !== '-exec' && a !== '-print0')[0], arg = crit && s.argv[s.argv.indexOf(crit) + 1];
    const c = F.chapter(Math.min(3.4, 1.2 + n * 0.3), 'Il visite tout l\'arbre', crit ? `Chaque élément passe le test ${q(crit + ' ' + arg)}. ${/^\/usr/.test(s.argv[1]) ? hit : `${hit} sur ${n}`} ${hit > 1 ? 'passent' : 'passe'}.` : `Dossier par dossier, sans rien sauter : ${plural(n, 'élément')}.`, X.DISK);
    s.walk.forEach((w, k) => { const a = k / n * 0.9; c.glow('f:' + w.p, a, Math.min(1, a + (w.ok ? 0.3 : 0.08))).cue(w.ok ? 'read' : 'line', a, w.ok ? Math.min(6, k) : 0); });
    if (!s.panel) return;
    const e = F.chapter(1.9, s.calls ? `${plural(s.calls.length, 'lancement')} de ${q(s.calls[0] ? s.calls[0][0] : '')}` : 'Les chemins trouvés', s.calls ? '`{}` est remplacé par le chemin trouvé, et la commande part une fois par fichier. `\\;` marque la fin de la commande.' : s.zero ? '`-print0` sépare les noms par un caractère nul : même une espace dans un nom ne trompe plus personne.' : 'Chaque chemin part du dossier que tu as donné.', at);
    e.set(`run:m:${i}:${j}`, 0, 1, 0.05, 0.85).cue('arrive', 0.4);
    if (s.tty) e.print(s.out.length, 0.2, 0.9);
  }
  // which : le PATH, dossier par dossier
  function search(X, s, i, j, at) {
    const { F, S } = X, c = F.chapter(2.2, 'Le PATH, dossier par dossier', 'Dans l\'ordre, jusqu\'au premier dossier qui contient ce nom. C\'est ainsi que bash trouve tes commandes.', X.DISK), dirs = S.files.filter(f => f.d && /bin$|games$/.test(f.p)), found = s.out[0] && !s.out[0].err ? s.out[0].t : '';
    dirs.forEach((d, k) => c.glow('f:' + d.p, k / dirs.length * 0.7, k / dirs.length * 0.7 + 0.3).cue('line', k / dirs.length * 0.7));
    if (S.file(found)) c.glow('f:' + found, 0.6, 1);
    const e = F.chapter(1.5, 'Trouvé', `${q(found)} : c'est ce programme qui sera lancé quand tu tapes ${q(s.argv[1])}.`, at).set(`run:m:${i}:${j}`, 0, 1, 0.05, 0.8);
    if (s.tty) e.print(1, 0.3, 0.6);
  }
  // Un script : le curseur descend, saute, revient
  function runScript(X, p, s, i, j, at) {
    const { F } = X, n = base(s.script), T = s.trace || [], args = s.argv.slice(s.name === 'bash' ? 2 : 1), sauve = n === 'sauvegarde.sh';
    const say = sauve ? (args.length !== 1 ? ['Il manque l\'argument', '`$#` vaut 0 : le test échoue et la fonction `usage` s\'exécute. Le message part sur le canal des erreurs, puis `exit 1`.'] : s.code ? ['Ce n\'est pas un dossier', `${q('[ -d "$src" ]')} vérifie avant d'agir. Le script s'arrête avec le code 2, sans avoir touché à rien.`] : ['La boucle fait un tour par fichier', '`$f` prend chaque nom à son tour. `basename` enlève le dossier devant.'])
      : n === 'salut.sh' ? (args.length ? [`${q('$1')} vaut ${q(args[0])}`, 'Le premier mot tapé après le nom du script. Il remplace la valeur par défaut.'] : ['Aucun argument : la valeur par défaut', '`${1:-monde}` se lit : le premier argument, ou `monde` s\'il n\'y en a pas.'])
        : n === 'test.sh' ? ['Une condition, puis trois tours', '`[ -d /tmp ]` demande si le dossier existe. Puis `for` donne à `i` les valeurs 1, 2 et 3.'] : ['Il exécute chaque ligne', 'Exactement comme si tu les avais tapées, l\'une après l\'autre.'];
    const c = F.chapter(Math.min(4.2, 2 + T.length * 0.28), say[0], say[1], at);
    c.set('exec:' + i, 0, Math.max(1, T.length), 0.02, 0.92).set(`run:m:${i}:${j}`, 0, 1, 0.15, 0.95);
    T.slice(0, 8).forEach((_, k) => c.cue('read', 0.05 + 0.8 * k / T.length, k % 5));
    if (s.tty) c.print(s.out.length, 0.3, 0.95);
  }

  // Un refus : qui demande, sur quel fichier, avec quels droits
  function denied(X, s, id, at, i, j) {
    const { F, G, S } = X, d = s.denied, me = d.shell ? S.user : s.user;
    S.rank = d.who;
    const has3 = d.mode.slice(-3), bits = Number(has3[d.who]), rwx = ['r', 'w', 'x'].map((k, n) => bits & [4, 2, 1][n] ? k : '-').join('');
    const what = d.op === 'sticky' ? 'supprimer' : d.op === 'own' ? 'changer la fiche de' : ACT[d.op];
    const c = F.chapter(2.4, `${d.shell || d.op === 'x' ? 'Bash' : q(base(s.name))} demande à ${what} ${q(base(d.p))}`, d.shell ? `C'est bash, avec tes droits, qui ouvre le fichier derrière \`>\`. ${s.sudo ? 'Pas sudo.' : 'Avant même que la commande ne travaille.'}` : 'Un programme ne touche jamais un fichier directement. Il demande au noyau, qui vérifie les droits.', X.ALL);
    c.send(G.toDisk(G.stage(i, j), d.p).slice(0, 4), what, 0.05, 0.6).glow('f:' + d.p, 0.5, 1).set('look:' + d.p, 0, 1, 0.55, 0.6);
    const why = d.op === 'sticky' ? `\`/tmp\` porte le sticky bit : seuls le propriétaire du fichier (${d.o}), celui du dossier et root peuvent supprimer.` : d.op === 'own' ? `Seul root peut donner un fichier à quelqu'un d'autre${/chmod/.test(s.name) ? ', et seul son propriétaire peut changer ses droits' : ''}.` : `${q(base(d.p))} appartient à ${q(d.o)}, groupe ${q(d.g)}, droits ${has3}. Tu es \`${me}\`, ${WHO[d.who]} : ${q(rwx)}. Pas de ${q(d.op)}.`;
    const e = F.chapter(2.6, 'Refusé', why, X.ALL);
    e.set('gate:bad', 0, 1, 0.05, 0.2).set('gate:bad', 1, 0, 0.85, 1).cue('deny', 0.1).set('look:' + d.p, 1, 1).set('run:' + id, 0, 1, 0.4, 0.8).print(s.err.length, 0.5, 0.8);
    e.set('look:' + d.p, 1, 0, 0.98, 1);
  }

  // --- Ce qui change sur la machine ---
  function afterFx(X, s, i, j) {
    const groups = [];
    // D'abord les fichiers ouverts, ensuite ce qui s'y écrit, enfin les refus
    const order = { fd: 0, nofd: 2 }, list = s.fx.filter(f => !f.redir && f.k !== 'null' && (X.L.n === 35 || !/fd$/.test(f.k)));
    if (list.some(f => f.k === 'fd')) list.sort((a, b) => (order[a.k] ?? 1) - (order[b.k] ?? 1));
    list.forEach(f => { const g = groups[groups.length - 1]; if (g && g[0].k === f.k && !(f.k === 'write')) g.push(f); else groups.push([f]); });
    groups.forEach(g => (FX[g[0].k] || (() => {}))(X, g, s, i, j));
  }
  const each = (n, k) => [0.1 + 0.7 * k / n, 0.1 + 0.7 * (k + 0.9) / n];
  const FX = {
    new(X, g, s, i, j) {
      const dirs = g.filter(f => f.d), names = g.map(f => q(base(f.p)));
      const say = s.name === 'mkdir' ? [g.length > 1 ? `${g.length} dossiers, du parent à l'enfant` : `Le dossier ${names[0]} apparaît`, g.length > 1 ? `\`-p\` crée d'abord ${names[0]}, puis ${names[1]} dedans.` : 'Un dossier est une liste de noms. Celui-ci est vide pour l\'instant.']
        : s.name === 'touch' ? [g.length > 1 ? `${g.length} fichiers vides` : 'Un fichier vide', g.length > 1 ? 'Un par nom reçu. Zéro octet chacun.' : `${names[0]} existe, avec zéro octet dedans. Sur un fichier existant, \`touch\` ne changerait que la date.`]
          : s.name === 'useradd' ? ['Son dossier personnel', '`-m` crée `/home/alice`, qui lui appartient.'] : s.name === 'tee' || s.name === 'bash' ? [g.length > 1 ? 'Les fichiers s\'écrivent' : 'Sa copie sur le disque', g.length > 1 ? `${names.join(', ')} : chacun reçoit sa copie.` : `${names[0]} n'existait pas : ${q('tee')} le crée et y écrit tout ce qui passe.`] : ['Sur le disque', names.join(', ') + '.'];
      const c = X.F.chapter(1.5 + 0.35 * Math.min(4, g.length), say[0], say[1], X.DISK);
      c.send(X.G.toDisk(X.G.stage(i, j), g[0].p), dirs.length ? 'mkdir' : 'créer', 0, 0.3);
      g.forEach((f, k) => { const [a, b] = each(g.length, k); c.set(`f:${f.p}:vis`, 0, 1, 0.2 + a * 0.7, 0.2 + b * 0.7 + 0.08).cue('land', Math.min(1, 0.2 + b * 0.7), k); did(X, '+' + f.p); });
    },
    write(X, g, s, i, j) {
      const p = g[0].p, c = X.F.chapter(1.8, `${q(base(p))} est réécrit`, s.name === 'tee' ? '`tee` écrase le contenu, sauf avec `-a`.' : s.name === 'cp' ? 'Le fichier existait : son contenu est remplacé, sans question.' : 'Le résultat prend la place de l\'ancien contenu.', X.DISK);
      c.send(X.G.toDisk(X.G.stage(i, j), p), 'écrire', 0, 0.45).set(`f:${p}:rev`, 0, 1, 0.45, 0.5).set(`f:${p}:new`, 0, 1, 0.45, 0.6).set(`f:${p}:new`, 1, 0, 0.9, 1).cue('land', 0.5);
      did(X, 't' + p);
    },
    append(X, g, s, i, j) {
      const p = g[0].p, c = X.F.chapter(1.7, `Une ligne de plus dans ${q(base(p))}`, '`-a` garde le contenu et écrit à la suite.', X.DISK);
      c.send(X.G.toDisk(X.G.stage(i, j), p), 'ajouter', 0, 0.45).set(`f:${p}:rev`, 0, 1, 0.45, 0.5).set(`f:${p}:new`, 0, 1, 0.45, 0.6).set(`f:${p}:new`, 1, 0, 0.9, 1).cue('land', 0.5);
      did(X, 't' + p);
    },
    date(X, g) { X.F.chapter(1.4, 'La date change', `${q(base(g[0].p))} existait déjà : seule sa date est mise à jour.`, X.DISK).glow('f:' + g[0].p); },
    copy(X, g, s) {
      const c = X.F.chapter(2 + 0.2 * Math.min(4, g.length), s.name === 'sed' ? 'Une copie de secours' : g.length > 1 ? `${g.length} éléments copiés` : 'Un second fichier, identique', s.name === 'sed' ? `Avant d'écrire, \`sed\` garde l'original dans ${q(base(g[0].p))}.` : `${q(base(g[0].from))} ne bouge pas. ${q(base(g[0].p))} a son propre contenu : modifier l'un ne change pas l'autre.`, X.DISK);
      g.forEach((f, k) => { const [a, b] = each(g.length, k); c.glow('f:' + f.from, a, b).set(`f:${f.p}:vis`, 0, 1, a, a + 0.03).set(`f:${f.p}:fly`, 0, 1, a, b).cue('send', a).cue('land', b, k); did(X, '+' + f.p); });
    },
    move(X, g) {
      const f = g[0], same = Sim.parent(f.from) === Sim.parent(f.p), c = X.F.chapter(2, same ? 'Il change de nom' : `Rangé dans ${q(base(Sim.parent(f.p)))}`, same ? `${q(base(f.from))} devient ${q(base(f.p))}. Le contenu n'est pas recopié : seul le nom change dans le dossier.` : 'Le nom quitte un dossier pour un autre. Sur le même disque, c\'est immédiat, même pour un fichier énorme.', X.DISK);
      g.forEach(x => { c.set(`f:${x.from}:vis`, 1, 0, 0.1, 0.13).set(`f:${x.p}:vis`, 0, 1, 0.1, 0.13).set(`f:${x.p}:fly`, 0, 1, 0.1, 0.8); did(X, '+' + x.p, '-' + x.from); });
      c.cue('send', 0.1).cue('land', 0.8);
    },
    del(X, g, s, i, j) {
      const inode = X.L.inodes, home = s.name === 'userdel', f = X.S.file(g[0].p);
      const say = home ? ['Son dossier aussi', '`-r` efface `/home/alice` et tout ce qu\'il contient.'] : g[0].crushed ? ['L\'ancien est écrasé', `Un fichier portait déjà ce nom : \`${s.name}\` le remplace sans demander.`]
        : inode ? ['Un nom en moins', f && f.l ? 'Le lien disparaît. Le fichier visé n\'est pas touché.' : 'Seul le nom est effacé. Les données restent tant qu\'un autre nom y mène. Le raccourci, lui, vise maintenant le vide.']
          : [g.length > 1 ? `${g.length} éléments supprimés` : 'Supprimé', g.length > 1 && s.argv.some(a => /^-.*r/.test(a)) ? 'Tout ce que contient le dossier d\'abord, le dossier ensuite. Aucune corbeille.' : 'Pas de corbeille, pas de confirmation : pour le récupérer, il faut une sauvegarde.'];
      const c = X.F.chapter(1.7 + 0.2 * Math.min(4, g.length), say[0], say[1], X.DISK);
      c.send(X.G.toDisk(X.G.stage(i, j), g[0].p), s.name === 'userdel' ? 'supprimer' : 'rm', 0, 0.3, 'warm');
      g.forEach((x, k) => { const [a, b] = each(g.length, k); c.set(`f:${x.p}:vis`, 1, 0, 0.2 + a * 0.7, 0.2 + b * 0.75).cue('drop', 0.2 + a * 0.7); did(X, '-' + x.p); });
    },
    mode(X, g, s, i, j) {
      g.forEach(f => {
        const m = s.argv[1], L3 = d => ['r', 'w', 'x'].map((k, n) => d & [4, 2, 1][n] ? k : '-').join(''), d = f.now.slice(-3), sp = f.now.length > 3 ? f.now[0] : '', name = base(f.p);
        const sum = v => [4, 2, 1].filter(b => v & b).join(' + ') || '0';
        const say = sp ? [`Un chiffre de plus devant : ${sp}`, sp === '1' ? 'Le sticky bit. Tout le monde peut déposer un fichier ici, mais chacun ne supprime que les siens.' : sp === '2' ? 'Le SGID. Un fichier créé ici prendra le groupe du dossier, pas celui de son auteur.' : 'Le SUID : le programme tournera avec l\'identité de son propriétaire.']
          : /^\d+$/.test(m) ? [`${d} se lit ${L3(+d[0])} ${L3(+d[1])} ${L3(+d[2])}`, `Propriétaire : ${d[0]} = ${sum(+d[0])}. Groupe : ${d[1]} = ${sum(+d[1])}. Les autres : ${d[2]} = ${sum(+d[2])}. (r = 4, w = 2, x = 1)`]
            : [m.includes('+') ? 'Un voyant s\'allume' : 'Un voyant s\'éteint', `${q(m)} : ${m.includes('+') ? 'on ajoute' : 'on retire'} ${{ r: 'la lecture', w: 'l\'écriture', x: 'l\'exécution' }[m.slice(-1)]}${/^[+-]/.test(m) ? ' pour les trois' : ''}. ${q(name)} passe de ${f.was} à ${f.now}. Son contenu n'a pas changé.`];
        const c = X.F.chapter(2.6, say[0], say[1], X.DISK);
        c.send(X.G.toDisk(X.G.stage(i, j), f.p), 'chmod', 0, 0.4).set('mode:' + f.p, 0, 1, 0.45, 0.5).glow('f:' + f.p, 0.4, 1).cue('pick', 0.48).cue('ready', 0.55);
        did(X, 'm' + f.p);
      });
    },
    own(X, g, s, i, j) {
      const f = g[0], c = X.F.chapter(2.3, `${q(base(f.p))} change de mains`, `De \`${f.was}\` à \`${f.now}\`. Le contenu et les droits (${X.S.file(f.p).mode}) restent les mêmes, mais ils ne s'appliquent plus aux mêmes personnes.`, X.DISK);
      c.send(X.G.toDisk(X.G.stage(i, j), f.p), 'chown', 0, 0.4).set('own:' + f.p, 0, 1, 0.45, 0.5).glow('f:' + f.p, 0.4, 1).cue('land', 0.5);
      did(X, 'o' + f.p);
    },
    cwd(X, g, s) {
      const f = g[0], up = f.from.startsWith(f.p === '/' ? '/' : f.p + '/'), c = X.F.chapter(2.1, up ? 'Tu remontes' : `Tu entres dans ${q(base(f.p))}`, `${s.argv[1] === '..' ? '`..` désigne le dossier parent. ' : !s.argv[1] || s.argv[1] === '~' ? 'Sans argument, `cd` ramène chez toi. ' : ''}Rien ne bouge sur le disque : c'est bash qui retient un nouveau dossier courant.`, X.DISK);
      c.set('pin', 0, 1, 0.15, 0.85).cue('send', 0.15).cue('land', 0.85).glow('f:' + f.p, 0.7, 1);
      did(X, 'cwd');
      X.F.done = [`Te voilà dans ${q(X.L.n === 2 ? base(f.p) : f.p)}`, 'Pas de message : c\'est normal. `pwd` te le confirmerait.'];
    },
    link(X, g) {
      const f = g[0], c = X.F.chapter(2.4, 'Un second nom, les mêmes données', `${q(base(f.p))} mène au même inode que ${q(base(f.from))}. Aucun n'est « l'original » : ce sont deux noms à égalité.`, X.DISK);
      c.set(`f:${f.p}:vis`, 0, 1, 0.1, 0.7).cue('plug', 0.65).glow('i:' + X.S.file(f.p).i, 0.6, 1);
      did(X, '+' + f.p);
    },
    symlink(X, g) {
      const f = g[0], c = X.F.chapter(2.4, 'Un raccourci', `${q(base(f.p))} est un petit fichier à part, avec son propre inode. Il ne contient qu'un chemin : ${q(f.to)}.`, X.DISK);
      c.set(`f:${f.p}:vis`, 0, 1, 0.05, 0.4).set(`f:${f.p}:arrow`, 0, 1, 0.45, 0.95).cue('land', 0.4).cue('plug', 0.9);
      did(X, '+' + f.p);
    },
    user(X, g) {
      const n = g[0].n, c = X.F.chapter(2.2, `Le compte ${q(n)} existe`, 'Un compte n\'est qu\'une ligne de plus dans `/etc/passwd`, avec un numéro : le premier libre à partir de 1000.', X.ALL);
      c.set('user:' + n, 0, 1, 0.3, 0.7).cue('land', 0.7).glow('f:/etc/passwd', 0.05, 0.6).set('f:/etc/passwd:rev', 0, 1, 0.2, 0.25).set('f:/etc/passwd:new', 0, 1, 0.2, 0.3).set('f:/etc/passwd:new', 1, 0, 0.9, 1);
      did(X, 'users', 't/etc/passwd', 'gids');
    },
    nouser(X, g) {
      const n = g[0].n, m = X.S.groups.filter(x => x.was.includes(n)), c = X.F.chapter(2, `Le compte ${q(n)} est retiré`, `Sa ligne quitte \`/etc/passwd\`${m.length ? `, et le groupe ${q(m[0].n)} perd son membre` : ''}.`, X.ALL);
      c.set('user:' + n, 1, 0, 0.2, 0.7).cue('drop', 0.2).glow('f:/etc/passwd', 0, 0.6).set('f:/etc/passwd:rev', 0, 1, 0.2, 0.25);
      m.forEach(x => c.set('member:' + x.n, 1, 0, 0.3, 0.8));
      did(X, 'users', 'groups', 't/etc/passwd');
    },
    group(X, g) { X.F.chapter(1.8, `Un groupe, ${q(g[0].n)}`, 'Vide pour l\'instant. Un groupe sert à donner les mêmes droits à plusieurs comptes.', X.ANNEX).set('group:' + g[0].n, 0, 1, 0.15, 0.7).set('member:' + g[0].n, 0, 0, 0, 0.1).cue('land', 0.65); did(X, 'groups'); },
    member(X, g, s) { const a = /a/.test(s.argv[1]); X.F.chapter(1.9, `${q(g[0].n)} rejoint le groupe`, a ? '`-a` ajoute sans rien enlever. Il faudra se reconnecter pour que le nouveau groupe prenne effet.' : 'Sans `-a`, ses autres groupes supplémentaires viennent d\'être remplacés.', X.ANNEX).set('member:' + g[0].g, 0, 1, 0.2, 0.8).cue('land', 0.75); did(X, 'groups'); },
    signal(X, g, s, i, j) {
      g.forEach(f => {
        const p = X.S.procs.find(x => x.pid === f.pid), nine = f.sig === 'KILL', at = X.G.spot('pid:' + f.pid);
        const c = X.F.chapter(1.9, nine ? 'SIGKILL : le noyau coupe' : 'SIGTERM : une demande polie', nine ? 'Le processus ne reçoit rien et ne peut rien enregistrer : le noyau le supprime.' : `${q(p.cmd)} est prévenu. Il peut finir ce qu'il fait, puis s'arrêter de lui-même.`, X.BENCH);
        c.send([X.G.stage(i, j), [X.G.stage(i, j)[0], 2.2, 1.2], at], nine ? 'KILL' : 'TERM', 0, 0.45, nine ? 'bad' : 'warm').set('sig:' + f.pid, 0, 1, 0.4, 0.5);
        c.set('pid:' + f.pid, 1, 0, nine ? 0.55 : 0.6, nine ? 0.6 : 1).cue(nine ? 'drop' : 'stop', nine ? 0.55 : 0.6);
      });
      if (s.late) X.F.chapter(1.2, 'Bash te prévient', 'Il surveille ses tâches de fond et annonce leur fin.', X.BENCH).print(s.late.length, 0.1, 0.6);
      did(X, 'procs');
    },
    env(X, g) {
      g.forEach(f => {
        const path = f.n === 'PATH', old = X.S.vars.find(v => v.n === f.n).was;
        const c = X.F.chapter(2.2, path ? 'Un dossier de plus dans le PATH' : `${q(f.n)} est exportée`, path ? '`$PATH:` devant garde les anciens dossiers. Le nouveau passe en dernier : il ne sera fouillé que si les autres n\'ont rien.' : 'Chaque programme lancé ensuite recevra une copie. Sans `export`, elle resterait dans bash.', X.BENCH);
        if (!old) c.set('var:' + f.n, 0, 1, 0.1, 0.5).cue('land', 0.5);
        c.set('exp:' + f.n, old && old.env ? 1 : 0, 1, 0.55, 0.7).cue('ready', 0.65);
        if (path && X.S.file('/home/student/bin')) c.glow('f:/home/student/bin', 0.5, 1);
      });
      did(X, 'env', 'vars');
    },
    cron(X) {
      const c = X.F.chapter(2, 'La tâche est enregistrée', 'Ta crontab est un fichier du système, un par compte. Le service cron la surveille.', X.ANNEX).set('cron', 0, 1, 0.2, 0.7).cue('land', 0.6);
      c.glow('cron', 0.5, 1);
      X.F.chapter(3, 'Chaque minute, cron compare', 'Il regarde l\'heure, relit les cinq champs, et lance la commande si tout correspond. Cinq étoiles : à chaque minute.', X.ANNEX).set('clock', 0, 2, 0, 1).cue('read', 0.5).cue('read', 0.98, 2).glow('cron', 0.45, 0.65).glow('clock', 0.85, 1);
      did(X, 'cron');
    },
    nocron(X) {
      X.F.chapter(2, 'Toute la crontab disparaît', '`-r` efface toutes les tâches d\'un coup, sans question. Sur le clavier, le `r` touche le `e` de `crontab -e` (modifier).', X.ANNEX).set('cron', 1, 0, 0.3, 0.7).cue('drop', 0.3);
      did(X, 'cron');
    },
    svc(X, g, s, i, j) {
      const on = g[g.length - 1].on, c = X.F.chapter(2.3, on ? 'systemd lance nginx' : 'systemd arrête nginx', on ? 'Il lit la description du service, démarre le programme et garde un œil dessus. `systemctl` ne fait que transmettre ta demande.' : 'Il envoie SIGTERM, attend, et n\'insiste qu\'en dernier recours.', X.BENCH);
      c.send([X.G.stage(i, j), [X.G.stage(i, j)[0], 2.3, 1.1], X.G.spot('pid:1')], on ? 'start' : 'stop', 0, 0.35);
      if (on === 2) c.set('pid:nginx', 1, 0, 0.35, 0.55).set('pid:nginx', 0, 1, 0.65, 0.9); else c.set('pid:nginx', on ? 0 : 1, on ? 1 : 0, 0.4, 0.8);
      c.cue(on ? 'start' : 'stop', 0.5);
      did(X, 'svc');
      if (on && !X.S.boot) X.F.done = ['Il tourne, jusqu\'au prochain redémarrage', 'L\'interrupteur « au démarrage » est toujours sur non : `start` ne s\'en occupe pas.'];
    },
    boot(X, g) {
      const on = g[0].on;
      X.F.chapter(2.2, on ? 'Inscrit au démarrage' : 'Retiré du démarrage', on ? '`enable` crée un lien que systemd lira à chaque démarrage. Seul, il ne lance rien maintenant.' : 'Le lien est supprimé. Le service, s\'il tourne, continue.', X.ANNEX).set('boot', on ? 0 : 1, on ? 1 : 0, 0.35, 0.6).cue('pick', 0.4).cue('ready', 0.6);
      did(X, 'boot');
    },
    lists(X) { X.F.chapter(2.4, 'La liste des paquets arrive', 'Les noms, les versions, les empreintes. Aucun logiciel n\'est installé ni mis à jour.', X.ALL).set('lists', 0, 1, 0.05, 0.1).set('lists:at', 0, 1, 0.1, 0.8).cue('send', 0.1).cue('land', 0.8); did(X, 'lists'); },
    pkg(X, g) {
      const p = g[0].p, c = X.F.chapter(2.8, 'Le paquet descend et se déballe', `Un paquet est une archive : ses fichiers sont posés à leur place dans le système, ici ${q(p)}. apt vérifie sa signature au passage.`, X.ALL);
      c.set('crate', 0, 1, 0.05, 0.6).cue('send', 0.05).cue('land', 0.6).set(`f:${p}:vis`, 0, 1, 0.6, 0.85).cue('ready', 0.85);
      did(X, '+' + p);
    },
    nopkg(X, g) { X.F.chapter(1.9, 'Ses fichiers sont retirés', 'dpkg sait exactement ce que le paquet avait posé. Rien d\'autre n\'est touché, et la configuration reste.', X.DISK).set(`f:${g[0].p}:vis`, 1, 0, 0.2, 0.7).cue('drop', 0.2); did(X, '-' + g[0].p); },
    pack(X, g) {
      const f = g[0], c = X.F.chapter(2.8, `${plural(f.from.length, 'élément')} dans une seule boîte`, `${q(base(f.p))} contient les noms, les droits et le contenu.${f.gz ? ' Le tout est compressé.' : ' Sans compression.'} Les originaux restent en place.`, X.DISK);
      f.from.forEach((p, k) => { const [a, b] = each(f.from.length, k); c.glow('f:' + p, a, b).send([X.G.file(p), [(X.G.file(p)[0] + X.G.file(f.p)[0]) / 2, (X.G.file(p)[1] + X.G.file(f.p)[1]) / 2, 2], X.G.file(f.p)], base(p), a, b + 0.08); });
      c.set(`f:${f.p}:vis`, 0, 1, 0, 0.2);
      did(X, '+' + f.p, 't' + f.p);
    },
    unpack(X, g) {
      const f = g[0], c = X.F.chapter(2.8, 'La boîte rend ses fichiers', 'L\'arborescence est recréée à l\'identique. L\'archive reste là, intacte.', X.DISK).glow('f:' + f.p, 0, 1);
      f.made.forEach((p, k) => { const [a, b] = each(f.made.length, k); c.set(`f:${p}:vis`, 0, 1, a, b).cue('land', b, k); did(X, '+' + p); });
      if (!f.made.length) c.cue('land', 0.5);
    },
    fd(X, g) {
      X.F.chapter(2.4, 'Trois numéros déjà pris', `0, 1 et 2 : l'entrée, la sortie, les erreurs. \`tee\` ouvre ${list(g.map(f => f.p).slice(0, 5))} et prend les numéros suivants.`, X.ANNEX).set('fd:0', 1, 1);
      const c = X.F.chapters[X.F.chapters.length - 1];
      X.S.fds.forEach((f, k) => { if (f.more && !f.bad) c.set('fd:' + k, 0, 1, 0.2 + 0.2 * (k - 3), 0.3 + 0.2 * (k - 3)).cue('plug', 0.3 + 0.2 * (k - 3)); else if (f.bad) c.set('fd:' + k, 0, 0, 0, 1); });
      g.forEach(f => { X.held = [...(X.held || []), f.p]; });
    },
    nofd(X, g) {
      const c = X.F.chapter(2.4, 'Too many open files', `Le plafond est à 6 : les numéros 0 à 5 sont pris. Le noyau refuse ${list(g.map(f => f.p))}.`, X.ANNEX);
      X.S.fds.forEach((f, k) => { if (f.bad) c.set('fd:' + k, 0, 1, 0.2, 0.3).cue('deny', 0.25); });
    }
  };
  function setVars(X, p) {
    p.sets.forEach(f => X.F.chapter(1.9, `Bash retient ${q(f.n)}`, `Un nom, une valeur : ${q(short(f.v, 24))}. Pas d'espace autour du \`=\`, sinon bash croirait à une commande nommée ${q(f.n)}.`, X.BENCH).set('var:' + f.n, 0, 1, 0.2, 0.7).cue('land', 0.65));
    did(X, 'vars');
  }
  function spawn(X, p) {
    p.fx.forEach(f => {
      const r = X.S.procs.find(x => x.pid === f.pid), c = X.F.chapter(1.7, 'Bash lance en tâche de fond', '`&` dit de ne pas attendre la fin.', X.BENCH);
      c.set('typed', 0, 1, 0, 0.25).send([X.G.cliMid, [-0.4, 3, 0.8], [1.2, 3, 0.9]], 'la ligne', 0, 0.35).set('pid:' + f.pid, 0, 1, 0.4, 0.8).cue('start', 0.45);
      X.F.chapter(1.6, 'Il tourne, et tu as la main', `${q(r.cmd)} porte le PID ${f.pid} ici. Le terminal est libre pour la commande suivante.`, X.BENCH).glow('pid:' + f.pid).glow('cli', 0.3, 1).cue('ready', 0.4);
    });
    did(X, 'procs');
  }

  // --- Les commandes dont on montre la vraie sortie ---
  // show(titre, texte, cadrage, prélude) : un premier chapitre dit d'où vient l'information, le second l'affiche
  const show = (a, b, pre) => (X, s, o) => {
    if (a) { const c = X.F.chapter(2.2, a[0], a[1], typeof a[2] === 'string' ? X[a[2]] : a[2] || X.ALL); if (pre) pre(c, X, s, o); }
    if (!s.panel) return;
    const c = X.F.chapter(Math.min(3, 1.7 + 0.18 * s.panel.rows.length), b[0], typeof b[1] === 'function' ? b[1](s, X) : b[1], o.at);
    c.set('run:' + o.id, 0, 1, 0.05, 0.85).cue('read', 0.3).cue('read', 0.5, 1).cue('read', 0.7, 2);
    if (s.tty) c.print(s.out.length, 0.2, 0.9);
  };
  const ask = (label, id) => (c, X, s, o) => c.send([X.G.stage(o.i, o.j), [X.G.stage(o.i, o.j)[0], -0.6, 0.6], [X.G.gateMid[0], -0.6, 0.6], X.G.gateMid], label, 0, 0.6).set('gate:ok', 0, 1, 0.55, 0.65).set('gate:ok', 1, 0, 0.95, 1) && id && c.glow(id, 0.5, 1);
  const procs = (c, X, s, o) => { ask('la liste', '')(c, X, s, o); X.S.procs.forEach((p, k) => c.glow('pid:' + p.pid, 0.45 + 0.1 * k, 0.75 + 0.1 * k > 1 ? 1 : 0.75 + 0.1 * k)); };
  const OPAQUE = {
    help: show(null, ['Le programme se décrit lui-même', '`--help` n\'exécute rien : le programme affiche son mode d\'emploi et s\'arrête. Entre crochets, ce qui est facultatif.']),
    man: show(['Le manuel est sur le disque', 'Chaque programme installé apporte sa page. Aucune connexion nécessaire.', 'ALL'], ['La page s\'ouvre', 'Toujours le même plan : NAME, SYNOPSIS, DESCRIPTION, puis les options. Le chiffre entre parenthèses est la section du manuel.']),
    'man -k': show(['Il cherche dans les descriptions', 'Une ligne résume chaque page du manuel. `-k` les fouille toutes.', 'ALL'], ['Trois commandes en parlent', 'Le nom, la section, puis le résumé. Il ne reste qu\'à ouvrir la bonne page.']),
    sudo: show(['Les règles de sudo', 'Elles sont écrites dans `/etc/sudoers`. sudo les relit à chaque fois.', 'ALL'], ['Ce que ton compte peut faire', '`(ALL) NOPASSWD: ALL` : tout, sans mot de passe. Pratique pour s\'entraîner, bien trop large pour un serveur.']),
    'ps aux': show(['Le noyau connaît tout ce qui tourne', '`ps` lui demande la liste et la met en forme. C\'est une photo : l\'instant d\'après, elle a déjà vieilli.', 'BENCH'], ['Une ligne par processus', '`ps` se voit lui-même : il tournait au moment de la photo. `S` : il dort en attendant quelque chose, `R` : il travaille.'], procs),
    'ps -ef': show(['Qui a lancé qui ?', 'Chaque processus a un parent. Ici, bash a lancé tous les autres.', 'BENCH'], ['La colonne PPID', 'Le numéro du parent. Tous remontent au PID 1, le premier processus lancé.'], procs),
    top: show(['Une photo, encore et encore', '`top` repose la question toutes les 3 secondes.', 'BENCH'], ['D\'abord la machine, ensuite les processus', 'La charge, le processeur, la mémoire, puis les processus les plus gourmands en premier.'], procs),
    'systemctl status': show(['systemd connaît l\'état de chaque service', '`systemctl` lui pose la question. Il est le premier processus de la machine, PID 1.', 'BENCH'], ['Chargé, mais inactif', (s, X) => X.after.svc ? 'Actif : le programme tourne en ce moment.' : '`disabled` : pas lancé au démarrage. `inactive` : ne tourne pas maintenant. Ce sont deux questions différentes.'], (c, X, s, o) => c.send([X.G.stage(o.i, o.j), [X.G.stage(o.i, o.j)[0], 2.3, 1.1], X.G.spot('pid:1')], 'status', 0, 0.5).glow('pid:1', 0.5, 1).glow('boot', 0.6, 1)),
    'systemctl enable': show(null, ['Le lien est créé', 'Ces lignes sont des informations, pas des erreurs.']),
    'systemctl disable': show(null, ['Le lien est supprimé', 'Le service ne sera plus lancé au démarrage.']),
    journalctl: show(['systemd garde ce que disent les services', 'Tout ce qu\'un service écrit arrive dans un seul journal. `-u` n\'en garde qu\'un.', 'BENCH'], ['Les dernières lignes de nginx', 'Quand un service refuse de démarrer, la raison est presque toujours ici.'], c => c.glow('pid:1', 0.1, 0.6).glow('pid:nginx', 0.4, 1).cue('read', 0.4)),
    'ip address': show(['Deux interfaces', '`lo` boucle sur la machine elle-même. `eth0` est la prise vers l\'extérieur.', 'ALL'], ['Une ligne par interface', 'Son nom, son état, son adresse. `/16` : les deux premiers nombres désignent le réseau, le reste la machine.'], c => c.glow('lo', 0.05, 0.5).glow('eth0', 0.45, 1).cue('read', 0.1).cue('read', 0.5, 2)),
    'ip route': show(['Par où sortir ?', 'Le voisinage est joignable directement. Pour tout le reste, on confie le paquet à la passerelle.', 'ALL'], ['Deux règles', '`default via 172.17.0.1` : l\'adresse de la passerelle. La seconde ligne couvre le réseau local.'], (c, X) => c.send([[X.G.eth + 0.5, 0.3, 0.4], [X.G.eth + 0.5, -1.9, 0.4], [X.G.annex[0] + 4.9, -1.9, 0.4], X.G.spot('gw')], 'un paquet', 0.05, 0.6).glow('gw', 0.55, 1)),
    ss: show(['Qui écoute sur cette machine ?', 'Un service réseau demande au noyau de lui réserver un port. `ss` lit la liste.', 'ALL'], ['Seulement les titres', 'Aucun programme n\'écoute : personne ne pourrait se connecter à cette machine.'], ask('les ports', 'eth0')),
    curl: show(['La demande part sur Internet', 'Elle sort par `eth0`, traverse la passerelle, et la réponse revient par le même chemin.', 'ALL'], ['200 : tout va bien', 'La première ligne donne le code. Les suivantes sont les en-têtes : des informations sur la réponse, sans la page elle-même.'], (c, X) => { const way = [[X.G.eth + 0.5, 0.3, 0.4], [X.G.eth + 0.5, -1.9, 0.4], [X.G.annex[0] + 4.9, -1.9, 0.4], X.G.spot('gw'), X.G.spot('web')]; c.send(way, 'HEAD /', 0, 0.45).send([...way].reverse(), '200', 0.5, 1).glow('web', 0.4, 0.6); }),
    df: show(['La place sur chaque système de fichiers', '`df` ne parcourt aucun dossier : le noyau tient le compte à jour.', 'ALL'], ['1 % utilisé', '`Size` la taille, `Used` l\'occupé, `Avail` le libre. La barre montre la part prise.'], ask('l\'espace', 'disk')),
    free: show(['La mémoire vive', 'Celle où vivent les programmes en cours. Elle se vide quand la machine s\'éteint.', 'BENCH'], ['Regarde la dernière colonne', '`available` : ce qu\'un nouveau programme peut obtenir. Le cache (`buff/cache`) est rendu dès qu\'on en a besoin.'], ask('la mémoire', 'bench')),
    uptime: show(['Depuis quand, et avec quelle charge ?', 'Le noyau compte les processus qui travaillent ou attendent leur tour.', 'BENCH'], ['Trois moyennes', 'Sur 1, 5 et 15 minutes. À comparer au nombre de cœurs : une charge de 4 est normale sur 4 cœurs, trop forte sur un seul.'], ask('la charge', 'gate')),
    unzip: show(null, ['Le sommaire du zip', '`-l` liste sans extraire : taille, date et nom de chaque fichier.']),
    'apt-get update': show(['apt interroge les dépôts', 'Des serveurs qui publient les paquets de Debian. Leur adresse est dans `/etc/apt/sources.list`.', 'ALL'], ['Dépôt par dépôt', '`Get` : une liste téléchargée. Il faut le refaire de temps en temps, sinon apt travaille avec de vieilles versions.'], (c, X, s, o) => c.send([X.G.stage(o.i, o.j), [1.2, -1.6, 1], X.G.spot('annex')], 'update', 0, 0.6).glow('repo', 0.5, 1)),
    'apt-cache policy': show(['Il lit la liste locale', 'Aucune connexion : la réponse est dans ce que `apt update` a rapporté.', 'ALL'], ['Pas installé, mais disponible', '`Installed` : la version présente, ici aucune. `Candidate` : celle qui serait installée.'], c => c.glow('lists', 0.1, 1).cue('read', 0.3)),
    'apt-get install': show(null, ['Les étapes défilent', '`Unpacking` pose les fichiers, `Setting up` termine les réglages. Les `triggers` mettent à jour le manuel et le cache des bibliothèques.']),
    'apt-get remove': show(null, ['C\'est fait', '`purge` aurait aussi retiré les fichiers de configuration.']),
    cowsay: show(['Le programme installé se lance', 'On donne son chemin complet : `/usr/games` n\'est pas toujours dans le PATH.', 'DISK'], ['La vache parle', 'Un programme venu d\'un paquet se lance comme les autres.'], (c, X) => c.glow('f:/usr/games/cowsay', 0, 1).cue('read', 0.2)),
    dpkg: show(['dpkg tient le registre', 'Il sait quels fichiers chaque paquet a posés. apt s\'appuie sur lui.', 'DISK'], ['La liste des fichiers', 'Les dossiers traversés, puis le programme. `head` n\'en montrera que le début.'], c => c.glow('f:/usr/games/cowsay', 0.1, 1).cue('read', 0.2)),
    'bash -x': (X, s, o) => {
      const c = X.F.chapter(1.8, 'Il lit le script', 'Une ligne à la fois, avec `-x` pour tout annoncer.', X.G.frame(o.p.feed.x - 0.6, o.p.feed.x + o.p.feed.w + 1.4, 3.6));
      c.set(`pn:${o.i}:in`, 0, 1, 0.1, 0.4).set('fill:' + o.i, 0, 1, 0.2, 0.9).glow('f:' + s.script, 0, 0.6).cue('land', 0.3);
      X.F.chapter(3.4, 'Chaque ligne est annoncée', 'Le `+` marque la commande qui va partir, variables déjà remplacées. Deux `+` : une commande dans une commande. `2>&1` envoie ces annonces dans le tube.', o.at).set('run:' + o.id, 0, 1, 0.1, 0.9).set('exec:' + o.i, 0, s.trace.length, 0.05, 0.9).cue('read', 0.2).cue('read', 0.5, 2).cue('read', 0.8, 3);
    }
  };

  // --- Les étapes sans commande ---
  const T = (X, d, t, say, at) => X.F.chapter(d, t, say, at || X.ALL);
  const TOURS = {
    '1:0': X => { T(X, 2.2, 'Le terminal n\'est qu\'une fenêtre', 'Il affiche du texte et transmet ce que tu tapes.').glow('cli').set('typed', 0, 1, 0.1, 0.7).cue('key', 0.2).cue('key', 0.4).cue('key', 0.6); T(X, 2.4, 'Bash, lui, comprend', 'C\'est un programme qui tourne en permanence : il lit ta ligne, lance ce qu\'il faut et attend la suivante.', X.BENCH).send([X.G.cliMid, [-0.4, 3, 0.8], [1.2, 3, 0.9]], 'la ligne', 0, 0.45).glow('pid:1', 0.4, 1); T(X, 2.4, 'Le noyau a le dernier mot', 'Fichiers, réseau, mémoire, processus : aucun programme n\'y touche sans passer par lui.').glow('gate').cue('ready', 0.4); },
    '7:0': X => { T(X, 2, 'Un fichier de 40 lignes', '`cat` les enverrait toutes d\'un coup : le début aurait déjà quitté l\'écran.', X.DISK).glow('f:/home/student/journal.log').cue('read', 0.2); T(X, 2, 'On ne lit que le bout utile', 'Le début avec `head`, la fin avec `tail`, page par page avec `less`.', X.DISK).glow('f:/home/student/journal.log', 0.2, 1); },
    '10:0': X => { T(X, 2.2, 'Une entrée, deux sorties', 'Tout programme naît avec trois canaux : l\'entrée (0), la sortie (1) et les erreurs (2).', X.BENCH).glow('pid:1').cue('plug', 0.2).cue('plug', 0.45).cue('plug', 0.7); T(X, 2.4, 'D\'habitude, tout mène au terminal', 'Le clavier d\'un côté, l\'écran de l\'autre. Le shell peut brancher un fichier ou un autre programme à la place.').send([[1.2, 3, 0.9], [-0.4, 3, 0.8], X.G.cliMid], 'sortie', 0, 0.45).send([[1.2, 3, 0.9], [-0.4, 3.4, 0.5], X.G.cliMid], 'erreurs', 0.5, 0.95, 'bad'); },
    '12:1': X => { const p = '/home/student/droits/script.sh', r = '/home/student/droits/prive.txt'; X.S.rank = 0; T(X, 2.4, 'Trois lignes de trois voyants', 'De gauche à droite : lire, écrire, exécuter. De haut en bas : toi, le groupe, les autres.', X.DISK).glow('f:' + p).set('look:' + p, 0, 1, 0.3, 0.35).cue('read', 0.3); T(X, 2.4, '`prive.txt` est à toi seul', 'Les deux lignes du bas sont éteintes : ni le groupe ni les autres ne peuvent même le lire.', X.DISK).glow('f:' + r).set('look:' + p, 1, 0, 0, 0.05).cue('read', 0.2, 2); },
    '13:0': X => { T(X, 2.4, 'Chaque voyant a une valeur', 'Lire vaut 4, écrire 2, exécuter 1. On additionne les voyants allumés d\'une ligne.', X.DISK).glow('f:/home/student/octal/a.txt').cue('read', 0.2).cue('read', 0.45, 2).cue('read', 0.7, 4); T(X, 2.4, 'Une ligne, un chiffre', 'Ces trois fichiers sont en 644 : 4 + 2 pour toi, 4 pour le groupe, 4 pour les autres.', X.DISK).glow('f:/home/student/octal/b.txt', 0, 0.6).glow('f:/home/student/octal/c.sh', 0.4, 1); },
    '15:0': X => { T(X, 2.2, 'Deux comptes, deux pouvoirs', 'Ce qui est marqué `root` ne t\'appartient pas. Le bandeau au pied de chaque fichier donne son propriétaire.', X.DISK).glow('f:/etc/shadow').cue('read', 0.3); T(X, 2.2, 'sudo emprunte l\'identité', 'Une seule commande tourne au nom de root, puis tu redeviens toi. Chaque usage est noté dans un journal.', X.BENCH).glow('pid:1', 0, 0.6).glow('gate', 0.4, 1).cue('ready', 0.5); },
    '17:0': X => { T(X, 2.2, 'Un programme en cours', 'Sur le disque, c\'est un fichier. Lancé, il devient un processus : de la mémoire, un propriétaire, un numéro.', X.BENCH).glow('pid:7', 0, 0.7).cue('start', 0.2); T(X, 2.2, 'Chacun son PID', 'Le noyau distribue les numéros. C\'est par eux qu\'on désigne un processus à arrêter.', X.BENCH).glow('pid:1', 0, 0.4).glow('pid:7', 0.3, 0.7).glow('pid:8', 0.6, 1).cue('read', 0.1).cue('read', 0.4, 2).cue('read', 0.7, 4); },
    '20:1': X => { T(X, 2.4, 'Cinq champs, une question', 'Minute, heure, jour du mois, mois, jour de la semaine. Cron ne lance que si les cinq correspondent.', X.ANNEX).glow('cron').cue('read', 0.2); T(X, 2.8, '`30 2 * * 1-5`', 'Minute 30, heure 2, n\'importe quel jour du mois, n\'importe quel mois, du lundi (1) au vendredi (5).', X.ANNEX).set('clock', 0, 1.5, 0, 1).glow('clock', 0.6, 1).cue('read', 0.7, 3); },
    '20:4': X => { T(X, 2.4, '`*/5` : toutes les 5 minutes', 'L\'étoile veut dire « toutes », `/5` en garde une sur cinq.', X.ANNEX).set('clock', 0, 3, 0, 1).cue('read', 0.3).cue('read', 0.6).cue('read', 0.9); T(X, 2.2, 'Un doute ? Lis de gauche à droite', '`0 3 * * *` : minute 0, heure 3, tous les jours. Donc chaque nuit à 3 h.', X.ANNEX).glow('cron').glow('clock', 0.4, 1); },
    '21:0': X => { T(X, 2.3, 'Le premier processus', 'Le noyau lance systemd, et systemd lance tout le reste : réseau, connexions, serveurs.', X.BENCH).glow('pid:1').cue('start', 0.2); T(X, 2.3, 'Deux réglages par service', 'Est-ce qu\'il tourne maintenant ? Est-ce qu\'il sera lancé au démarrage ? Ici, nginx répond non aux deux.', X.ANNEX).glow('boot').cue('read', 0.4); },
    '22:1': X => { T(X, 2.2, '`lo` : la machine se parle', 'Un programme peut en joindre un autre sans que rien ne sorte.').glow('lo').cue('read', 0.3); T(X, 2.4, '`eth0` : la sortie', 'Tout ce qui part ailleurs passe par cette prise, puis par la passerelle.').glow('eth0', 0, 0.5).send([[X.G.eth + 0.5, 0.3, 0.4], [X.G.eth + 0.5, -1.9, 0.4], [X.G.annex[0] + 4.9, -1.9, 0.4], X.G.spot('gw'), X.G.spot('web')], 'un paquet', 0.2, 1); }
  };
  // Les pièges : une phrase, l'objet concerné, et souvent un essai à faire
  const TRAPS = {
    1: ['Une lettre compte', 'Linux distingue `whoami` et `Whoami` : le second n\'existe pas. Et une commande qui se tait a généralement réussi.', 'pid:1'],
    2: ['Absolu ou relatif', 'Un chemin qui commence par `/` part de la racine et marche de partout. Sinon, il part du drapeau « tu es ici ».', 'pin'],
    3: ['`/bin` ou `/usr/bin` ?', 'Sur les systèmes récents, le premier est un lien vers le second. C\'est le même dossier, vu par deux chemins.', 'f:/usr/bin'],
    4: ['Écraser ou ajouter ?', 'Un chevron remplace tout, deux chevrons complètent. Aucun des deux ne te demandera confirmation.', 'f:/home/student/appli/README.md'],
    5: ['`rm -rf` ne pose pas de question', 'Une espace de trop dans le chemin suffit à viser autre chose. Un `ls` sur le même chemin, d\'abord, évite bien des drames.', 'disk'],
    6: ['`cd` n\'est pas un programme', 'Il fait partie de bash : son aide s\'obtient avec `help cd`, pas avec `man cd`.', 'pid:1'],
    7: ['Un fichier énorme avec `cat`', 'Tout défile et rien ne reste lisible. `less` ne charge que ce que tu regardes ; `q` pour en sortir.', 'f:/home/student/journal.log'],
    8: ['Le point veut dire « n\'importe quoi »', 'Le motif est une expression régulière. Pour chercher un vrai point : `grep -F`, ou `\\.`', 'f:/home/student/app.log'],
    9: ['Des guillemets autour du motif', 'Sans eux, bash remplace `*.py` par les noms du dossier courant avant que `find` ne le voie.', 'f:/home/student/projet'],
    10: ['Les erreurs passent à côté', '`>` ne détourne que la sortie. Pour les erreurs : `2>`. Pour les deux ensemble : `> fichier 2>&1`.', 'pid:1'],
    11: ['Trier avant de compter', '`uniq` ne voit que les lignes voisines. Et sans `-n`, `sort` range 10 avant 2, comme dans un dictionnaire.', 'f:/home/student/gens.csv'],
    12: ['`x` sur un dossier', 'Il donne le droit d\'y entrer, et `r` celui de lister ses noms. Sans `x`, impossible d\'ouvrir ce qu\'il contient.', 'f:/home/student/droits'],
    13: ['777 n\'est pas une solution', 'Les neuf voyants allumés : n\'importe quel compte peut modifier le fichier. Cherche plutôt le bon propriétaire.', 'f:/home/student/octal/c.sh'],
    14: ['`chown -R` va jusqu\'au bout', 'Il change tout ce qu\'il trouve sous le chemin donné. Sur `/`, il rend le système inutilisable : relis avant Entrée.', 'f:/home/student/partage'],
    15: ['Comprendre avant de forcer', 'Un fichier créé avec sudo appartient à root : ton compte ne pourra plus le modifier ensuite.', 'f:/etc/shadow'],
    17: ['100 % n\'est pas une panne', 'Un calcul occupe normalement un cœur entier. Ce qui doit alerter : une charge qui monte sans raison, ou la mémoire qui s\'épuise.', 'bench'],
    18: ['`kill` d\'abord, `kill -9` en dernier', 'Avec `-9`, le programme n\'a pas le temps d\'enregistrer : fichiers à moitié écrits, verrous oubliés.', 'pid:1'],
    19: ['Ne remplace jamais le PATH', 'Sans `$PATH:` devant, bash ne sait plus où chercher et ne trouve même plus `ls`. Ferme le terminal : la valeur revient.', 'var:PATH'],
    21: ['`start` n\'est pas `enable`', '`start` agit maintenant, `enable` au prochain démarrage. Vérifie les deux : `is-active` et `is-enabled`.', 'boot'],
    22: ['Un port ouvert n\'est pas une réponse', '`ss` dit qu\'un programme écoute. `curl` dit ce qu\'il répond. Il faut les deux pour conclure.', 'eth0'],
    23: ['Plein, avec de la place', 'Chaque fichier occupe un inode, et leur nombre est limité. `df -i` montre s\'il en reste.', 'disk'],
    24: ['L\'archive hors du dossier', 'Créée dedans, elle essaierait de se ranger elle-même. `c` crée, `t` liste, `x` extrait.', 'f:/home/student/site.tar.gz'],
    25: ['Les espaces comptent', '`nom=valeur` sans espace, `[ -d /tmp ]` avec. Et `set -euo pipefail` en tête arrête le script à la première erreur.', 'f:/home/student/test.sh'],
    27: ['`-i` sans filet', 'Le fichier est réécrit sans retour possible. Essaie d\'abord sans `-i`, ou garde un `.bak`.', 'f:/home/student/serveur.conf.bak'],
    28: ['Apostrophes, pas guillemets', 'Entre guillemets doubles, bash remplacerait `$1` avant que `awk` ne le voie.', 'f:/home/student/equipe.txt'],
    29: ['Une espace dans un nom', 'Sans guillemets, bash y voit deux noms. Et `rm *` vise tout le dossier courant.', 'pin'],
    30: ['Relatif au lien, pas à toi', 'Le chemin écrit dans un lien symbolique part du dossier où se trouve le lien.', 'f:/home/student/raccourci.txt'],
    31: ['`sudo` ne couvre pas `>`', 'C\'est bash qui ouvre le fichier derrière `>`, avec tes droits. D\'où `echo texte | sudo tee fichier`.', 'gate'],
    32: ['Sans `set -e`, il continue', 'Un `cd` raté suivi de `rm -rf *` vide le mauvais dossier. Arrêter à la première erreur l\'aurait évité.', 'f:/home/student/sauvegarde.sh'],
    33: ['`sort` avant `uniq`', 'Oublié, les comptes sont faux sans aucun message. Vérifie aussi les numéros de colonnes sur une ligne d\'exemple.', 'f:/home/student/access.log'],
    34: ['Jamais SUID sur un script', 'Linux l\'ignore. Sur un vrai programme, il ouvre une faille. Une règle `sudo` précise vaut mieux.', 'f:/usr/bin/passwd'],
    35: ['Relever la limite ne répare pas', 'Si le nombre de descripteurs grimpe sans cesse, le programme oublie de les fermer. La panne ne fait que reculer.', 'annex']
  };
  function lecture(X) {
    const { ctx, L, F } = X;
    if (ctx.waiting) { F.chapter(0.01, 'À toi', 'Tape la commande pour voir ce qu\'elle fait ici. En attendant, touche un objet pour savoir ce que c\'est.', null); return; }
    const tour = TOURS[`${L.n}:${ctx.i}`];
    if (tour) { tour(X); return; }
    const [t, say, id] = TRAPS[L.n] || ['À retenir', 'Touche un objet pour savoir ce que c\'est.', 'bench'];
    const c = F.chapter(2.4, t, say, /^f:|^pin$|^disk$/.test(id) ? X.DISK : L.annex && /annex|boot/.test(id) ? X.ANNEX : X.ALL).cue('pick', 0.1);
    if (id !== 'annex') c.glow(id, 0.05, 1);
  }

  return { film, short, plural, q, LEFTOVER, TRAPS, OPAQUE, key };
})();
