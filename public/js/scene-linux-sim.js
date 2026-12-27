// ==========================================================================
// DEVARENA - SCÈNE VIVANTE LINUX : LE PETIT SHELL
// Joue une ligne de commande sur une copie de l'état et garde la trace de tout ce qui se passe :
// quels programmes sont lancés, quelle ligne de sortie vient de quelle ligne d'entrée, quels fichiers changent.
// Les films et les essais libres s'appuient dessus. test_scenes.js compare ses réponses aux vraies sorties des leçons.
// Ce n'est pas un vrai shell : il ne connaît que ce que les leçons utilisent.
//
// État : { user, host, cwd, home, when, fs: [{ p, d, t, m, o, g, z, i, l, dt }], procs: [{ pid, cmd, job }], vars, env,
//          users, groups, cron, svc, boot, pkgs, lists, umask, limit }
//   p chemin · d dossier · t contenu · m droits (644) · o/g propriétaire et groupe (student) · z taille · i inode · l cible d'un lien
// ==========================================================================

const LinuxSim = (() => {
  const copy = o => JSON.parse(JSON.stringify(o));
  const PATHS = ['/usr/local/sbin', '/usr/local/bin', '/usr/sbin', '/usr/bin', '/sbin', '/bin'];
  const BUILTIN = /^(cd|echo|type|export|jobs|umask|ulimit|pwd|printf|kill|exit|source|help)$/;

  // --- Les chemins et les droits ---
  const parent = p => p === '/' ? '/' : p.slice(0, p.lastIndexOf('/')) || '/';
  const base = p => p === '/' ? '/' : p.slice(p.lastIndexOf('/') + 1);
  const home = s => s.home || '/home/student';
  function abs(s, p) {
    if (p === '~' || p.startsWith('~/')) p = home(s) + p.slice(1);
    if (!p.startsWith('/')) p = s.cwd + '/' + p;
    const out = [];
    p.split('/').forEach(x => { if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); });
    return '/' + out.join('/');
  }
  const at = (s, p) => s.fs.find(f => f.p === p);
  const kids = (s, p) => s.fs.filter(f => f.p !== '/' && parent(f.p) === p);
  const mode = f => f.m || (f.d ? '755' : '644');
  const owner = f => f.o || 'student', group = f => f.g || f.o || 'student';
  const size = f => f.d ? 4096 : f.l ? f.l.length : f.z !== undefined ? f.z : new TextEncoder().encode(f.t || '').length;
  const lines = t => t ? t.replace(/\n$/, '').split('\n') : [];
  const groupsOf = (s, u) => [u, ...Object.keys(s.groups || {}).filter(g => s.groups[g].includes(u))];
  // Qui es-tu pour ce fichier ? 0 : propriétaire, 1 : groupe, 2 : les autres
  const rank = (s, u, f) => owner(f) === u ? 0 : groupsOf(s, u).includes(group(f)) ? 1 : 2;
  const BIT = { r: 4, w: 2, x: 1 };
  const can = (s, u, f, op) => u === 'root' && op !== 'x' || !!(Number(mode(f).slice(-3)[u === 'root' ? 0 : rank(s, u, f)]) & BIT[op]);
  function letters(f) {
    const m = mode(f), sp = m.length > 3 ? Number(m[0]) : 0;
    const r = [...m.slice(-3)].flatMap(d => ['r', 'w', 'x'].map((c, i) => Number(d) & [4, 2, 1][i] ? c : '-'));
    if (sp & 4) r[2] = r[2] === 'x' ? 's' : 'S';
    if (sp & 2) r[5] = r[5] === 'x' ? 's' : 'S';
    if (sp & 1) r[8] = r[8] === 'x' ? 't' : 'T';
    return (f.d ? 'd' : f.l ? 'l' : '-') + r.join('');
  }
  // Suit un lien symbolique
  const follow = (s, p) => { const f = at(s, p); return f && f.l ? follow(s, abs({ ...s, cwd: parent(p) }, f.l)) : f; };

  // --- La ligne de commande, découpée ---
  const OPS = ['2>&1', '>&2', '&&', '||', '>>', '2>', ';', '|', '&', '>'];
  function lex(src) {
    const out = [];
    let cur = '', q = '', deep = 0;
    const push = () => { if (cur) out.push({ w: cur }); cur = ''; };
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (q) { cur += c; if (c === '\\' && q === '"') cur += src[++i]; else if (c === q) q = ''; continue; }
      if (c === '\\') { cur += c + (src[++i] || ''); continue; }
      if (c === '$' && src[i + 1] === '(') { deep++; cur += '$('; i++; continue; }
      if (deep) { if (c === '(') deep++; if (c === ')') deep--; cur += c; continue; }
      if (c === '"' || c === '\'') { q = c; cur += c; continue; }
      if (c === ' ') { push(); continue; }
      const op = OPS.find(o => src.startsWith(o, i) && (!o.startsWith('2') || !cur));
      if (op) { push(); out.push({ op }); i += op.length - 1; continue; }
      cur += c;
    }
    push();
    return out;
  }
  // Liste de tubes : [{ op, stages: [{ words, redir }], bg }]
  function parse(src) {
    const list = [];
    let pipe = { op: '', stages: [{ words: [], redir: {} }] };
    const last = () => pipe.stages[pipe.stages.length - 1], close = op => { if (last().words.length || pipe.stages.length > 1) list.push(pipe); pipe = { op, stages: [{ words: [], redir: {} }] }; };
    const t = lex(src);
    for (let i = 0; i < t.length; i++) {
      const { w, op } = t[i];
      if (w) last().words.push(w);
      else if (op === '|') pipe.stages.push({ words: [], redir: {} });
      else if (op === '>' || op === '>>') { last().redir.to = t[++i].w; last().redir.add = op === '>>'; }
      else if (op === '2>') last().redir.err = t[++i].w;
      else if (op === '2>&1') last().redir.merge = true;
      else if (op === '>&2') last().redir.toErr = true;
      else { if (op === '&') pipe.bg = true; close(op); }
    }
    close('');
    return list;
  }

  // --- Ce que le shell remplace avant de lancer : accolades, variables, $(...), jokers ---
  const glob = p => new RegExp('^' + p.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$');
  function braces(w) {
    const m = /^((?:[^'"{]|"[^"]*"|'[^']*')*)\{([^{}'"]*(?:,|\.\.)[^{}'"]*)\}(.*)$/.exec(w);
    if (!m || m[1].endsWith('$')) return [w];
    const r = /^(-?\d+)\.\.(-?\d+)$/.exec(m[2]), parts = r ? Array.from({ length: Math.abs(r[2] - r[1]) + 1 }, (_, i) => String(Number(r[1]) + (Number(r[2]) >= Number(r[1]) ? i : -i))) : m[2].split(',');
    return parts.flatMap(p => braces(m[1] + p + m[3]));
  }
  function value(sh, n) {
    if (n === '?') return String(sh.code);
    if (n === '$') return String(sh.pid || 1);
    if (n === '!') return String(sh.last || '');
    const { s } = sh, all = { ...(s.vars || {}), ...(s.env || {}) };
    if (all[n] !== undefined) return all[n];
    return { HOME: home(s), USER: s.user, SHELL: '/bin/bash', PATH: PATHS.join(':'), PWD: s.cwd }[n] || '';
  }
  function expand(w, sh) {
    const via = new Set();
    const list = braces(w);
    if (list.length > 1) via.add('brace');
    const out = list.flatMap(x => {
      let txt = '', wild = '', q = '', magic = false;
      const add = (c, safe) => { txt += c; wild += safe && /[*?[\]]/.test(c) ? '\u0001' : c; };
      if (/^~(\/|$)/.test(x)) { x = home(sh.s) + x.slice(1); }
      for (let i = 0; i < x.length; i++) {
        const c = x[i];
        if (!q && (c === '"' || c === '\'')) { q = c; continue; }
        if (c === q) { q = ''; continue; }
        if (c === '\\' && q !== '\'') { const n = x[i + 1]; if (!q || /["$\\`]/.test(n)) { add(n, true); i++; } else add(c, true); continue; }
        if (c === '$' && q !== '\'') {
          if (x[i + 1] === '(') {
            let d = 1, j = i + 2;
            for (; j < x.length && d; j++) { if (x[j] === '(') d++; if (x[j] === ')') d--; }
            const r = run(x.slice(i + 2, j - 1), sh.s, { quiet: true });
            via.add('sub');
            sh.subs.push({ raw: x.slice(i, j), out: r.out.join(' ') });
            [...r.out.join(' ')].forEach(k => add(k, true));
            i = j - 1;
            continue;
          }
          const m = /^\$(\w+|[?$!#])/.exec(x.slice(i));
          if (m) { via.add('var'); [...value(sh, m[1])].forEach(k => add(k, true)); i += m[0].length - 1; continue; }
        }
        if (!q && /[*?[]/.test(c)) magic = true;
        add(c, !!q);
      }
      if (!magic || wild.includes('\u0001')) return [txt];
      const full = abs(sh.s, txt), dir = parent(full), pre = txt.includes('/') ? txt.slice(0, txt.lastIndexOf('/') + 1) : '';
      const hit = kids(sh.s, dir).filter(f => glob(base(full)).test(base(f.p)) && (!base(f.p).startsWith('.') || base(full).startsWith('.'))).map(f => pre + base(f.p)).sort();
      if (!hit.length) return [txt];
      via.add('glob');
      return hit;
    });
    return { raw: w, out, via: [...via] };
  }

  // --- awk, en tout petit : motif { actions }, champs, variables, print, END ---
  function awk(prog, fs, input) {
    const toks = [...prog.matchAll(/\s*("(?:[^"\\]|\\.)*"|\/(?:[^/\\]|\\.)+\/|\d+(?:\.\d+)?|[A-Za-z_]\w*|\+\+|\+=|==|!=|>=|<=|&&|\|\||[{}();,$+\-*/<>=~!])/g)].map(m => m[1]);
    let i = 0, vars = {}, f = [];
    const peek = () => toks[i], eat = t => { if (t && toks[i] !== t) throw new Error('awk : ' + prog); return toks[i++]; };
    const num = v => parseFloat(v) || 0, isNum = v => v !== '' && !isNaN(v);
    const get = n => n === 'NF' ? f.length - 1 : n === 'NR' ? vars.NR || 0 : vars[n] === undefined ? '' : vars[n];
    // Chaque nœud est une fonction
    function prim() {
      const t = eat();
      if (t === '(') { const e = or(); eat(')'); return e; }
      if (t === '$') { const e = prim(); return () => { const k = num(e()); return f[k] === undefined ? '' : f[k]; }; }
      if (t[0] === '"') { const v = JSON.parse(t); return () => v; }
      if (t[0] === '/') { const re = new RegExp(t.slice(1, -1)); return () => re.test(f[0]) ? 1 : 0; }
      if (/^\d/.test(t)) return () => Number(t);
      if (peek() === '++') { eat(); return () => { const v = num(get(t)); vars[t] = v + 1; return v; }; }
      if (peek() === '+=') { eat(); const e = or(); return () => (vars[t] = num(get(t)) + num(e())); }
      if (peek() === '=') { eat(); const e = or(); return () => (vars[t] = e()); }
      return () => get(t);
    }
    const bin = (next, ops) => () => { let a = next(); while (ops[peek()]) { const o = ops[eat()], l = a, r = next(); a = () => o(l(), r()); } return a; };
    const mul = bin(prim, { '*': (a, b) => num(a) * num(b), '/': (a, b) => num(a) / num(b) });
    const sum = bin(mul, { '+': (a, b) => num(a) + num(b), '-': (a, b) => num(a) - num(b) });
    const cat = () => { let a = sum(); while (peek() && /^["$\w(]/.test(peek())) { const l = a, r = sum(); a = () => String(l()) + String(r()); } return a; };
    const cmp = (a, b) => isNum(a) && isNum(b) ? num(a) - num(b) : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
    const rel = bin(cat, { '==': (a, b) => +(cmp(a, b) === 0), '!=': (a, b) => +(cmp(a, b) !== 0), '>': (a, b) => +(cmp(a, b) > 0), '<': (a, b) => +(cmp(a, b) < 0), '>=': (a, b) => +(cmp(a, b) >= 0), '<=': (a, b) => +(cmp(a, b) <= 0) });
    const and = bin(rel, { '&&': (a, b) => +(!!num(a) && !!num(b)) });
    const or = bin(and, { '||': (a, b) => +(!!num(a) || !!num(b)) });
    const rules = [];
    while (i < toks.length) {
      const r = { when: 'line', test: null, acts: null };
      if (peek() === 'END' || peek() === 'BEGIN') r.when = eat(); else if (peek() !== '{') r.test = or();
      if (peek() === '{') {
        eat();
        r.acts = [];
        while (peek() !== '}') {
          if (peek() === ';') { eat(); continue; }
          if (peek() === 'print') {
            eat();
            const a = [];
            while (peek() && !/^[};]$/.test(peek())) { a.push(cat()); if (peek() === ',') eat(); }
            r.acts.push({ print: a });
          } else r.acts.push({ run: or() });
        }
        eat('}');
      }
      rules.push(r);
    }
    const out = [], used = new Set();
    const fire = (r, n) => {
      if (r.test && !num(r.test())) return;
      used.add(n);
      (r.acts || [{ print: [] }]).forEach(a => { if (a.run) a.run(); else out.push({ t: a.print.length ? a.print.map(e => String(e())).join(' ') : f[0], from: r.when === 'END' ? [...used].filter(k => k >= 0) : [n] }); });
    };
    f = [''];
    rules.filter(r => r.when === 'BEGIN').forEach(r => fire(r, -1));
    input.forEach((l, n) => { f = [l, ...(fs ? l.split(fs) : l.trim().split(/\s+/))]; vars.NR = n + 1; rules.filter(r => r.when === 'line').forEach(r => fire(r, n)); });
    rules.filter(r => r.when === 'END').forEach(r => fire(r, -1));
    return out;
  }

  // --- sed : s///, p, d, avec un numéro, un intervalle ou un motif ---
  function sed(script, ext, silent, input) {
    const m = /^(?:(\d+)(?:,(\d+))?|\/((?:[^/\\]|\\.)+)\/)?([spd])(.*)$/.exec(script);
    if (!m) return null;
    const re = (x, fl) => new RegExp(ext ? x : x.replace(/\\([()|+?{}])|([()|+?{}])/g, (a, b, c) => b || '\\' + c), fl);
    const on = (l, n) => m[1] ? n + 1 >= +m[1] && n + 1 <= +(m[2] || m[1]) : m[3] ? re(m[3]).test(l) : true;
    const sub = m[4] === 's' && m[5].slice(1).split(m[5][0]), rule = sub && re(sub[0], (sub[2] || '').includes('g') ? 'g' : ''), to = sub && sub[1].replace(/\$/g, '$$$$').replace(/\\(\d)/g, '$$$1').replace(/&/g, '$$&');
    const out = [];
    input.forEach((l, n) => {
      const hit = on(l, n);
      if (m[4] === 'd') { if (!hit && !silent) out.push({ t: l, from: [n] }); return; }
      const t = sub && hit ? l.replace(rule, to) : l;
      if (!silent) out.push({ t, from: [n], hot: t !== l });
      if ((m[4] === 'p' || sub && /p/.test(sub[2] || '')) && hit) out.push({ t, from: [n] });
    });
    return out;
  }

  // --- Les scripts des leçons : ce que fait chaque ligne ---
  function script(f, args, c) {
    const t = lines(f.t), find = s => t.findIndex(l => l.includes(s)), say = (x, s) => { c.out(x); c.trace.push(find(s)); }, n = base(f.p);
    if (n === 'salut.sh') { c.trace.push(1); say('Bonjour ' + (args[0] || 'monde'), 'echo'); return 0; }
    if (n === 'test.sh') { say('/tmp existe', 'if ['); [1, 2, 3].forEach(k => say('tour ' + k, 'for i')); return 0; }
    if (n === 'sauvegarde.sh') {
      const src = args[0], dir = src && at(c.s, abs(c.s, src)), bad = (m, s, code) => { c.err(m); c.trace.push(find(s)); return code; };
      c.trace.push(1, find('[ $# -eq 1 ]'));
      if (args.length !== 1) return bad(`usage : ${c.as || n} dossier`, 'echo "usage', 1);
      c.trace.push(find('src='));
      if (!dir || !dir.d) return bad(`erreur : ${src} n'est pas un dossier`, '[ -d "$src" ]', 2);
      c.trace.push(find('[ -d "$src" ]'));
      const list = kids(c.s, dir.p).map(k => base(k.p)).filter(k => k.endsWith('.txt')).sort();
      (list.length ? list : ['*.txt']).forEach(k => { c.trace.push(find('for f')); say('sauvegarde de ' + k, 'echo "sauvegarde'); });
      say('fini', 'echo "fini"');
      return 0;
    }
    t.forEach((l, i) => { const m = /^echo (.*)$/.exec(l); if (m) { c.out(m[1].replace(/["']/g, '')); c.trace.push(i); } });
    return 0;
  }

  // --- Les commandes ---
  const flags = (argv, valued = '') => {
    const o = { _: [] };
    for (let i = 1; i < argv.length; i++) {
      const a = argv[i];
      if (!/^-[A-Za-z0]/.test(a) || a.length < 2) { o._.push(a); continue; }
      for (let j = 1; j < a.length; j++) {
        if (valued.includes(a[j])) { o[a[j]] = a.slice(j + 1) || argv[++i]; break; }
        o[a[j]] = true;
      }
    }
    return o;
  };
  // Lit les fichiers donnés, sinon l'entrée standard
  function input(c, files) {
    if (!files.length) return c.stdin || [];
    const all = [];
    let ok = true;
    files.forEach(n => { const f = c.open(n, 'r'); if (!f) { ok = false; return; } all.push(...lines(f.t)); });
    c.fed = ok || all.length ? all : null;
    return c.fed;
  }
  const NOFILE = 'No such file or directory', NOPERM = 'Permission denied';
  const filter = (valued, fn) => c => {
    const o = flags(c.argv, valued), skip = fn.skip || 0, src = input(c, o._.slice(skip));
    if (!src) return 1;
    return fn(c, src, o) || 0;
  };
  const withSkip = (n, fn) => Object.assign(fn, { skip: n });
  function create(c, p, extra) {
    const f = { p, ...extra };
    if (c.user !== 'student') f.o = c.user;
    const dir = at(c.s, parent(p));
    if (dir && mode(dir).length > 3 && Number(mode(dir)[0]) & 2) f.g = group(dir);
    c.s.fs.push(f);
    return f;
  }
  // Écrit dans un fichier (redirection, tee)
  function write(c, name, text, add, who) {
    const p = abs(c.s, name), f = follow(c.s, p) || at(c.s, p);
    if (p === '/dev/null') { c.fx({ k: 'null' }); return true; }
    if (f && f.d) { c.err(`${who}${name}: Is a directory`); return false; }
    if (f && !can(c.s, c.user, f, 'w')) { c.deny(f, 'w'); c.err(`${who}${name}: ${NOPERM}`); return false; }
    const dir = at(c.s, parent(p));
    if (!f && dir && !can(c.s, c.user, dir, 'w')) { c.deny(dir, 'w'); c.err(`${who}${name}: ${NOPERM}`); return false; }
    if (f) { const was = f.t || ''; f.t = (add ? was : '') + text; delete f.z; c.fx({ k: add ? 'append' : 'write', p: f.p, was, text }); } else { create(c, p, { t: text }); c.fx({ k: 'new', p, text }); }
    return true;
  }
  function remove(c, p) { c.s.fs = c.s.fs.filter(f => f.p !== p && !f.p.startsWith(p + '/')); }
  const pad = (v, n) => String(v).padStart(n);

  const CMD = {
    echo: c => { c.out(c.argv.slice(1).join(' ')); },
    printf: c => { const t = c.argv[1].replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\'); lines(t).forEach(l => c.out(l)); },
    whoami: c => { c.out(c.user); },
    hostname: c => { c.out(c.s.host || 'poste'); },
    uname: c => { c.out(c.argv[1] === '-n' ? c.s.host || 'poste' : 'Linux'); },
    pwd: c => { c.out(c.s.cwd); },
    umask: c => { c.out(c.s.umask || '0022'); },
    ulimit: c => { if (c.argv[2]) { c.s.limit = Number(c.argv[2]); return 0; } c.out(c.s.limit || 1024); },
    cd: c => {
      const name = c.argv[1] || '~', p = abs(c.s, name), f = at(c.s, p);
      if (!f) { c.err(`bash: cd: ${name}: ${NOFILE}`); return 1; }
      if (!f.d) { c.err(`bash: cd: ${name}: Not a directory`); return 1; }
      if (!can(c.s, c.user, f, 'x')) { c.deny(f, 'x'); c.err(`bash: cd: ${name}: ${NOPERM}`); return 1; }
      const from = c.s.cwd;
      c.s.cwd = p;
      c.fx({ k: 'cwd', p, from });
    },
    ls: c => {
      if (c.argv[1] === '--help') { c.opaque = true; return 0; }
      const o = flags(c.argv), names = o._.length ? o._ : ['.'], singles = [], dirs = [], rows = [];
      let code = 0;
      names.forEach(n => {
        const f = at(c.s, abs(c.s, n));
        if (!f) { c.err(`ls: cannot access '${n}': ${NOFILE}`); code = 2; } else if (f.d && !o.d) dirs.push([n, f]); else singles.push([n, f]);
      });
      const seen = f => o.a || !base(f.p).startsWith('.');
      dirs.forEach(([, f]) => { if (!can(c.s, c.user, f, 'r')) { c.deny(f, 'r'); c.err(`ls: cannot open directory '${o._[0] || '.'}': ${NOPERM}`); code = 2; } else { c.look(f.p); if (f.more) c.opaque = true; rows.push(...kids(c.s, f.p).filter(seen).sort((a, b) => base(a.p) < base(b.p) ? -1 : 1).map(k => [base(k.p), k])); } });
      const all = [...singles.sort((a, b) => a[0] < b[0] ? -1 : 1), ...rows];
      if (!o.l) { if (c.tty) { if (all.length) c.out(all.map(r => r[0]).join('  '), all.map(r => r[1].p)); } else all.forEach(r => c.out(r[0], [r[1].p])); return code; }
      const w = k => Math.max(...all.map(r => String(k(r[1])).length)), wo = w(owner), wg = w(group), wz = w(size);
      if (dirs.length) c.out('total ' + rows.reduce((n, r) => n + (r[1].d ? 4 : Math.ceil(size(r[1]) / 4096) * 4), 0));
      all.forEach(([n, f]) => c.out(`${letters(f)} ${f.d ? 2 + kids(c.s, f.p).filter(k => k.d).length - (f.n || 0) : links(c.s, f)} ${owner(f).padEnd(wo)} ${group(f).padEnd(wg)} ${pad(size(f), wz)} ${f.dt || c.s.when || 'Dec 11 16:40'} ${n}${f.l ? ' -> ' + f.l : ''}`, [f.p]));
      return code;
    },
    cat: filter('', (c, src) => { src.forEach((l, i) => c.out(l, [i])); return c.bad ? 1 : 0; }),
    head: filter('n', (c, src, o) => { src.slice(0, Number(o.n || 10)).forEach((l, i) => c.out(l, [i])); }),
    tail: filter('n', (c, src, o) => { const n = Number(o.n || 10), k = Math.max(0, src.length - n); src.slice(k).forEach((l, i) => c.out(l, [k + i])); if (o.f) c.live = true; }),
    wc: filter('', (c, src, o) => { c.out(src.length + (o._.length ? ' ' + o._[0] : ''), src.map((_, i) => i)); }),
    grep: filter('', withSkip(1, (c, src, o) => {
      const p = o._[0], re = new RegExp(o.F ? p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : o.E ? p : p.replace(/[+?{}()|]/g, '\\$&'), o.i ? 'i' : ''), hit = [];
      src.forEach((l, i) => { if (re.test(l) !== !!o.v) hit.push(i); });
      if (o.c) c.out(hit.length, hit); else hit.forEach(i => c.out((o.n ? i + 1 + ':' : '') + src[i], [i]));
      return hit.length ? 0 : 1;
    })),
    sort: filter('kt', (c, src, o) => {
      const field = l => o.k ? l.split(o.t || /\s+/).slice(parseInt(o.k, 10) - 1).join(o.t || ' ') : l, UNIT = { K: 1e3, M: 1e6, G: 1e9 };
      const val = l => { const m = /^\s*(-?[\d.]+)([KMG]?)/.exec(field(l)); return m ? m[1] * (o.h ? UNIT[m[2]] || 1 : 1) : 0; }, str = (a, b) => a < b ? -1 : a > b ? 1 : 0;
      let idx = src.map((_, i) => i).sort((a, b) => { const d = (o.n || o.h ? val(src[a]) - val(src[b]) : str(field(src[a]), field(src[b]))) || str(src[a], src[b]); return o.r ? -d : d; });
      if (o.u) idx = idx.filter((i, k) => !k || src[i] !== src[idx[k - 1]]);
      idx.forEach(i => c.out(src[i], o.u ? src.map((_, j) => j).filter(j => src[j] === src[i]) : [i]));
    }),
    uniq: filter('', (c, src, o) => {
      const runs = [];
      src.forEach((l, i) => { if (i && l === src[i - 1]) runs[runs.length - 1].push(i); else runs.push([i]); });
      runs.filter(r => !o.d || r.length > 1).forEach(r => c.out((o.c ? pad(r.length, 7) + ' ' : '') + src[r[0]], r));
    }),
    cut: filter('df', (c, src, o) => { src.forEach((l, i) => { const p = l.split(o.d || '\t'); c.out(p.length < 2 ? l : String(o.f).split(',').map(k => p[k - 1] || '').join(o.d || '\t'), [i]); }); }),
    tr: c => {
      const o = flags(c.argv), set = x => x.replace(/(\w)-(\w)/g, (_, a, b) => Array.from({ length: b.charCodeAt(0) - a.charCodeAt(0) + 1 }, (__, i) => String.fromCharCode(a.charCodeAt(0) + i)).join('')), a = set(o._[0]), b = o._[1] && set(o._[1]);
      (c.stdin || []).forEach((l, i) => c.out([...l].map(k => { const n = a.indexOf(k); return n < 0 ? k : o.d ? '' : b[Math.min(n, b.length - 1)]; }).join(''), [i]));
    },
    awk: c => {
      const o = flags(c.argv, 'F'), src = input(c, o._.slice(1));
      if (!src) return 2;
      awk(o._[0], o.F, src).forEach(l => c.out(l.t, l.from));
    },
    sed: c => {
      const o = { n: false, E: false, i: null }, rest = [];
      c.argv.slice(1).forEach(a => { if (a.startsWith('-i')) o.i = a.slice(2); else if (/^-[nE]+$/.test(a)) [...a.slice(1)].forEach(k => { o[k] = true; }); else rest.push(a); });
      const src = input(c, rest.slice(1));
      if (!src) return 1;
      const res = sed(rest[0], o.E, o.n, src);
      if (o.i === null) { res.forEach(l => c.out(l.t, l.from, { hot: l.hot })); return 0; }
      const p = abs(c.s, rest[1]), f = at(c.s, p);
      if (o.i) { create(c, p + o.i, { t: f.t }); c.fx({ k: 'copy', from: p, p: p + o.i }); }
      const was = f.t;
      f.t = res.map(l => l.t).join('\n') + '\n';
      c.fx({ k: 'write', p, was, text: f.t });
      c.inplace = res;
    },
    tee: c => {
      const o = flags(c.argv), max = c.s.limit || 1024, text = (c.stdin || []).map(l => l + '\n').join('');
      o._.forEach((n, i) => { if (3 + i >= max) { c.err(`tee: ${n}: Too many open files`); c.fx({ k: 'nofd', p: n }); } else { c.fx({ k: 'fd', n: 3 + i, p: n }); write(c, n, text, o.a, 'tee: '); } });
      (c.stdin || []).forEach((l, i) => c.out(l, [i]));
    },
    xargs: c => {
      const o = {}, a = c.argv.slice(1);
      while (a[0] && a[0].startsWith('-')) { const k = a.shift(); if (k === '-n') o.n = Number(a.shift()); else o[k[1]] = true; }
      const words = (c.stdin || []).flatMap((l, i) => (o['0'] ? [l] : l.trim().split(/\s+/)).filter(Boolean).map(t => ({ t, i }))), cmd = a.length ? a : ['echo'], step = o.n || Math.max(1, words.length);
      c.calls = [];
      let code = 0;
      for (let k = 0; k < Math.max(1, words.length); k += step) {
        const part = words.slice(k, k + step), sub = c.child([...cmd, ...part.map(w => w.t)]);
        c.calls.push(sub.argv);
        sub.lines.forEach((l, j) => c.out(l.t, cmd[0] === 'echo' || !part[j] ? [...new Set(part.map(w => w.i))] : [part[j].i]));
        if (sub.code) code = 123;
      }
      return code;
    },
    find: c => {
      const a = c.argv.slice(1), roots = [];
      while (a.length && !a[0].startsWith('-')) roots.push(a.shift());
      const tests = [];
      let exec = null;
      while (a.length) {
        const k = a.shift();
        if (k === '-exec') { exec = a.splice(0, a.indexOf(';')); a.shift(); } else if (k === '-print0') c.zero = true; else tests.push([k, a.shift()]);
      }
      const hits = [];
      c.walk = [];
      const visit = (f, name) => {
        const ok = tests.every(([k, v]) => k === '-name' ? glob(v).test(base(f.p)) : k === '-type' ? (v === 'd') === !!f.d : k === '-size' ? Math.ceil(size(f) / (v.endsWith('M') ? 1048576 : 1024)) > parseInt(v.slice(1), 10) : k === '-perm' ? mode(f).length > 3 && !!(Number(mode(f)[0]) & Number(v.slice(1, 2))) : true);
        c.walk.push({ p: f.p, ok });
        if (ok) hits.push([name, f.p]);
        if (f.d) kids(c.s, f.p).forEach(k => visit(k, (name === '/' ? '' : name) + '/' + base(k.p)));
      };
      (roots.length ? roots : ['.']).forEach(r => { const f = at(c.s, abs(c.s, r)); if (f) visit(f, r); else c.err(`find: '${r}': ${NOFILE}`); });
      if (!exec) hits.forEach(([n, p]) => c.out(n, [p]));
      else { c.calls = []; hits.forEach(([n, p]) => { const sub = c.child(exec.map(x => x === '{}' ? n : x)); c.calls.push(sub.argv); sub.lines.forEach(l => c.out(l.t, [p])); }); }
      return c.bad ? 1 : 0;
    },
    mkdir: c => {
      const o = flags(c.argv);
      let code = 0;
      o._.forEach(n => {
        const p = abs(c.s, n), up = [];
        if (at(c.s, p)) { if (!o.p) { c.err(`mkdir: cannot create directory '${n}': File exists`); code = 1; } return; }
        for (let q = parent(p); !at(c.s, q); q = parent(q)) up.unshift(q);
        if (up.length && !o.p) { c.err(`mkdir: cannot create directory '${n}': ${NOFILE}`); code = 1; return; }
        [...up, p].forEach(q => { create(c, q, { d: 1 }); c.fx({ k: 'new', p: q, d: 1 }); });
      });
      return code;
    },
    touch: c => {
      let code = 0;
      flags(c.argv)._.forEach(n => {
        const p = abs(c.s, n), dir = at(c.s, parent(p));
        if (at(c.s, p)) { c.fx({ k: 'date', p }); return; }
        if (!dir) { c.err(`touch: cannot touch '${n}': ${NOFILE}`); code = 1; return; }
        if (!can(c.s, c.user, dir, 'w')) { c.deny(dir, 'w'); c.err(`touch: cannot touch '${n}': ${NOPERM}`); code = 1; return; }
        create(c, p, { t: '' });
        c.fx({ k: 'new', p });
      });
      return code;
    },
    cp: c => {
      const o = flags(c.argv), to = o._.pop(), T = abs(c.s, to), dir = at(c.s, T);
      let code = 0;
      o._.forEach(n => {
        const p = abs(c.s, n), f = at(c.s, p), q = dir && dir.d ? T + '/' + base(p) : T;
        if (!f) { c.err(`cp: cannot stat '${n}': ${NOFILE}`); code = 1; return; }
        if (f.d && !o.r && !o.a) { c.err(`cp: -r not specified; omitting directory '${n}'`); code = 1; return; }
        if (!f.d && !can(c.s, c.user, f, 'r')) { c.deny(f, 'r'); c.err(`cp: cannot open '${n}' for reading: ${NOPERM}`); code = 1; return; }
        c.s.fs.filter(x => x.p === p || x.p.startsWith(p + '/')).forEach(x => {
          const r = q + x.p.slice(p.length), old = at(c.s, r);
          if (old) { c.fx({ k: 'write', p: r, was: old.t, text: x.t }); old.t = x.t; } else { create(c, r, { ...copy(x), p: r, i: undefined, o: undefined, g: undefined }); c.fx({ k: 'copy', from: x.p, p: r }); }
        });
      });
      return code;
    },
    mv: c => {
      const o = flags(c.argv), to = o._.pop(), T = abs(c.s, to), dir = at(c.s, T);
      let code = 0;
      o._.forEach(n => {
        const p = abs(c.s, n), f = at(c.s, p), q = dir && dir.d ? T + '/' + base(p) : T;
        if (!f) { c.err(`mv: cannot stat '${n}': ${NOFILE}`); code = 1; return; }
        if (at(c.s, q)) { c.fx({ k: 'del', p: q, crushed: 1 }); remove(c, q); }
        c.s.fs.forEach(x => { if (x.p === p || x.p.startsWith(p + '/')) { const from = x.p; x.p = q + x.p.slice(p.length); c.fx({ k: 'move', from, p: x.p }); } });
      });
      return code;
    },
    rm: c => {
      const o = flags(c.argv);
      let code = 0;
      o._.forEach(n => {
        const p = abs(c.s, n), f = at(c.s, p), dir = at(c.s, parent(p)), fail = m => { c.err(`rm: cannot remove '${n}': ${m}`); code = 1; };
        if (!f) { if (!o.f) fail(NOFILE); return; }
        if (f.d && !o.r) { fail('Is a directory'); return; }
        if (dir && !can(c.s, c.user, dir, 'w')) { c.deny(dir, 'w'); fail(NOPERM); return; }
        if (dir && mode(dir).length > 3 && Number(mode(dir)[0]) & 1 && ![owner(f), owner(dir), 'root'].includes(c.user)) { c.deny(f, 'sticky'); fail('Operation not permitted'); return; }
        c.s.fs.filter(x => x.p === p || x.p.startsWith(p + '/')).reverse().forEach(x => c.fx({ k: 'del', p: x.p }));
        remove(c, p);
        if (o.v) c.out(`removed '${n}'`);
      });
      return code;
    },
    ln: c => {
      const o = flags(c.argv), [from, to] = o._, p = abs(c.s, to), src = at(c.s, abs(c.s, from));
      if (at(c.s, p)) { c.err(`ln: failed to create ${o.s ? 'symbolic' : 'hard'} link '${to}': File exists`); return 1; }
      if (o.s) { create(c, p, { l: from, i: Math.max(248842, ...c.s.fs.map(f => f.i || 0)) + 1, m: '777' }); c.fx({ k: 'symlink', p, to: from }); return 0; }
      if (!src) { c.err(`ln: failed to access '${from}': ${NOFILE}`); return 1; }
      create(c, p, { ...copy(src), p });
      c.fx({ k: 'link', p, from: src.p });
    },
    stat: c => {
      const o = flags(c.argv, 'c');
      let code = 0;
      o._.forEach(n => {
        const f = at(c.s, abs(c.s, n));
        if (!f) { c.err(`stat: cannot statx '${n}': ${NOFILE}`); code = 1; return; }
        c.look(f.p);
        const v = { i: f.i || 248842, h: f.d ? 2 : links(c.s, f), n, a: mode(f), A: letters(f), s: size(f), U: owner(f), G: group(f), N: f.l ? `'${n}' -> '${f.l}'` : `'${n}'` };
        c.out(o.c.replace(/%([ihnaAsUGN])/g, (_, k) => v[k]), [f.p]);
      });
      return code;
    },
    du: c => {
      const o = flags(c.argv), k = f => f.d ? 4 + kids(c.s, f.p).reduce((n, x) => n + k(x), 0) : Math.ceil(size(f) / 4096) * 4;
      const human = n => !o.h ? String(n) : n < 1024 ? n + 'K' : (Math.ceil(n / 1024 * 10) / 10).toFixed(1) + 'M';
      const show = (f, name, top) => { if (f.d) kids(c.s, f.p).forEach(x => show(x, name + '/' + base(x.p))); if (top || !o.s && (f.d || o.a)) c.out(human(k(f)) + '\t' + name, [f.p], { kb: k(f) }); };
      (o._.length ? o._ : ['.']).forEach(n => { const f = at(c.s, abs(c.s, n)); if (f) show(f, n, true); else { c.err(`du: cannot access '${n}': ${NOFILE}`); } });
      return c.bad ? 1 : 0;
    },
    readlink: c => { const f = at(c.s, abs(c.s, c.argv[1])); if (!f || !f.l) return 1; c.look(f.p); c.out(f.l, [f.p]); },
    chmod: c => {
      const o = c.argv.slice(1), m = o.shift();
      let code = 0;
      o.forEach(n => {
        const f = at(c.s, abs(c.s, n));
        if (!f) { c.err(`chmod: cannot access '${n}': ${NOFILE}`); code = 1; return; }
        if (c.user !== 'root' && owner(f) !== c.user) { c.deny(f, 'own'); c.err(`chmod: changing permissions of '${n}': Operation not permitted`); code = 1; return; }
        const was = mode(f);
        if (/^\d+$/.test(m)) f.m = m;
        else {
          const r = /^([ugoa]*)([+-])([rwx]+)$/.exec(m), d = [...was.slice(-3)].map(Number), who = !r[1] || r[1].includes('a') ? [0, 1, 2] : [...r[1]].map(k => 'ugo'.indexOf(k)), bits = [...r[3]].reduce((x, k) => x | BIT[k], 0);
          who.forEach(k => { d[k] = r[2] === '+' ? d[k] | bits : d[k] & ~bits; });
          f.m = was.slice(0, -3) + d.join('');
        }
        c.fx({ k: 'mode', p: f.p, was, now: mode(f) });
      });
      return code;
    },
    chown: c => {
      const [who, ...names] = flags(c.argv)._, [u, g] = who.split(':');
      let code = 0;
      names.forEach(n => {
        const f = at(c.s, abs(c.s, n));
        if (c.user !== 'root') { c.deny(f, 'own'); c.err(`chown: changing ownership of '${n}': Operation not permitted`); code = 1; return; }
        const was = owner(f) + ':' + group(f);
        if (!g) f.g = group(f);
        if (u) f.o = u;
        if (g) f.g = g;
        c.fx({ k: 'own', p: f.p, was, now: owner(f) + ':' + group(f) });
      });
      return code;
    },
    id: c => {
      const u = c.argv[1] || c.user, s = c.s, uid = u === 'root' ? 0 : ((s.users || []).find(x => x.n === u) || (u === 'student' ? { id: 1000 } : {})).id;
      if (uid === undefined) { c.err(`id: '${u}': no such user`); return 1; }
      c.out(`uid=${uid}(${u}) gid=${uid}(${u}) groups=${groupsOf(s, u).map((g, i) => `${i ? (s.gids || {})[g] : uid}(${g})`).join(',')}`);
    },
    groups: c => { c.out(groupsOf(c.s, c.argv[1] || c.user).join(' ')); },
    getent: c => {
      const [, db, n] = c.argv, u = (c.s.users || []).find(x => x.n === n);
      if (db === 'passwd') { if (!u) return 2; c.out(passwd(u)); return 0; }
      const g = (c.s.groups || {})[n];
      if (!g && !u) return 2;
      c.out(g ? `${n}:x:${c.s.gids[n]}:${g.join(',')}` : `${n}:x:${u.id}:`);
    },
    useradd: c => {
      if (root(c, 'useradd', '/etc/passwd')) return 1;
      const o = flags(c.argv, 's'), n = o._[0], id = Math.max(1000, ...c.s.users.map(u => u.id), ...Object.values(c.s.gids || {})) + 1, u = { n, id, sh: o.s || '/bin/sh' };
      if (c.s.users.some(x => x.n === n)) { c.err(`useradd: user '${n}' already exists`); return 9; }
      c.s.users.push(u);
      const f = at(c.s, '/etc/passwd');
      if (f) f.t += passwd(u) + '\n';
      c.fx({ k: 'user', n });
      if (o.m && at(c.s, '/home')) { c.s.fs.push({ p: '/home/' + n, d: 1, o: n }); c.fx({ k: 'new', p: '/home/' + n, d: 1 }); }
    },
    userdel: c => {
      if (root(c, 'userdel', '/etc/passwd')) return 1;
      const o = flags(c.argv), n = o._[0], f = at(c.s, '/etc/passwd');
      if (!c.s.users.some(u => u.n === n)) { c.err(`userdel: user '${n}' does not exist`); return 6; }
      c.s.users = c.s.users.filter(u => u.n !== n);
      if (f) f.t = lines(f.t).filter(l => !l.startsWith(n + ':')).join('\n') + '\n';
      Object.keys(c.s.groups || {}).forEach(g => { c.s.groups[g] = c.s.groups[g].filter(x => x !== n); });
      c.fx({ k: 'nouser', n });
      if (o.r && at(c.s, '/home/' + n)) { remove(c, '/home/' + n); c.fx({ k: 'del', p: '/home/' + n }); }
    },
    groupadd: c => {
      if (root(c, 'groupadd', '/etc/group')) return 1;
      const n = c.argv[1];
      c.s.gids = c.s.gids || {};
      c.s.groups = c.s.groups || {};
      c.s.gids[n] = Math.max(...c.s.users.map(u => u.id), ...Object.values(c.s.gids)) + 1;
      c.s.groups[n] = [];
      c.fx({ k: 'group', n });
    },
    usermod: c => {
      if (root(c, 'usermod', '/etc/group')) return 1;
      const [g, n] = flags(c.argv)._, add = /a/.test(c.argv[1]);
      if (!add) Object.keys(c.s.groups).forEach(k => { c.s.groups[k] = c.s.groups[k].filter(x => x !== n); });
      c.s.groups[g].push(n);
      c.fx({ k: 'member', g, n });
    },
    sleep: () => 0,
    jobs: c => { const j = (c.s.procs || []).filter(p => p.job); j.forEach((p, i) => c.out(`[${p.job}]${i === j.length - 1 ? '+' : i === j.length - 2 ? '-' : ' '}  Running                 ${p.cmd} &`, [p.pid])); },
    kill: c => {
      const a = c.argv.slice(1), sig = a[0] && a[0].startsWith('-') ? a.shift().slice(1) : 'TERM', nine = /^(9|KILL)$/.test(sig);
      let code = 0;
      a.forEach(t => {
        const p = (c.s.procs || []).find(x => t[0] === '%' ? x.job === Number(t.slice(1)) : x.pid === Number(t));
        if (!p) { c.err(t[0] === '%' ? `bash: kill: ${t}: no such job` : `bash: kill: (${t}) - No such process`); code = 1; return; }
        c.s.procs = c.s.procs.filter(x => x !== p);
        c.fx({ k: 'signal', sig: nine ? 'KILL' : 'TERM', pid: p.pid });
        if (nine && p.job) c.late = `[${p.job}]+  Killed                  ${p.cmd}`;
      });
      return code;
    },
    pkill: c => {
      const nine = c.argv.includes('-9'), n = c.argv[c.argv.length - 1], hit = (c.s.procs || []).filter(p => base(p.cmd.split(' ')[0]).includes(n));
      hit.forEach(p => c.fx({ k: 'signal', sig: nine ? 'KILL' : 'TERM', pid: p.pid }));
      c.s.procs = (c.s.procs || []).filter(p => !hit.includes(p));
      return hit.length ? 0 : 1;
    },
    pgrep: c => { const o = flags(c.argv), hit = (c.s.procs || []).filter(p => base(p.cmd.split(' ')[0]).includes(o._[0])); hit.forEach(p => c.out(p.pid + (o.a ? ' ' + p.cmd : ''), [p.pid])); return hit.length ? 0 : 1; },
    export: c => {
      c.argv.slice(1).forEach(a => {
        const [n, ...v] = a.split('='), val = v.length ? v.join('=') : (c.s.vars || {})[n];
        c.s.env = c.s.env || {};
        const was = c.s.env[n];
        c.s.env[n] = val;
        if (c.s.vars) delete c.s.vars[n];
        c.fx({ k: 'env', n, v: val, was });
      });
    },
    env: c => { const e = { HOME: home(c.s), USER: c.user, PATH: PATHS.join(':'), ...(c.s.env || {}) }; Object.keys(e).forEach(k => c.out(k + '=' + e[k], ['env:' + k])); },
    crontab: c => {
      const a = c.argv[1];
      if (a === '-l') { if (!(c.s.cron || []).length) { c.err(`no crontab for ${c.user}`); return 1; } c.s.cron.forEach((l, i) => c.out(l, ['cron:' + i])); return 0; }
      if (a === '-r') { c.fx({ k: 'nocron' }); c.s.cron = []; return 0; }
      c.s.cron = [...(c.stdin || [])];
      c.fx({ k: 'cron' });
    },
    systemctl: c => {
      const a = c.argv.filter(x => x !== '--now'), v = a[1], now = c.argv.includes('--now');
      if (v === 'is-active' || v === 'is-enabled') { const on = v === 'is-active' ? c.s.svc : c.s.boot; c.out(v === 'is-active' ? (on ? 'active' : 'inactive') : on ? 'enabled' : 'disabled'); return on ? 0 : 3; }
      if (v === 'status') { c.opaque = true; return 0; }
      if (c.user !== 'root') { c.err('Failed to ' + v + ' nginx.service: Interactive authentication required.'); return 1; }
      const was = [c.s.svc, c.s.boot];
      if (v === 'start' || v === 'restart' || v === 'enable' && now) c.s.svc = 1;
      if (v === 'stop' || v === 'disable' && now) c.s.svc = 0;
      if (v === 'enable') c.s.boot = 1;
      if (v === 'disable') c.s.boot = 0;
      if (v === 'restart' && was[0]) c.fx({ k: 'svc', on: 2 });
      if (c.s.svc !== was[0]) c.fx({ k: 'svc', on: c.s.svc });
      if (c.s.boot !== was[1]) c.fx({ k: 'boot', on: c.s.boot });
      if (v === 'enable' || v === 'disable') c.opaque = true;
    },
    'apt-get': c => {
      const v = c.argv[1], n = c.argv.slice(2).filter(a => !a.startsWith('-'))[0];
      if (c.user !== 'root') { c.err('E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)', 'E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?'); return 100; }
      c.opaque = true;
      if (v === 'update') { c.s.lists = 1; c.fx({ k: 'lists' }); return 0; }
      if (v === 'install' && !c.s.lists) { c.opaque = false; c.err(`E: Unable to locate package ${n}`); return 100; }
      const p = '/usr/games/' + n;
      if (v === 'install') { c.s.pkgs = [n]; if (!at(c.s, p)) { c.s.fs.push({ p, o: 'root', m: '755', z: 4646 }); c.fx({ k: 'pkg', n, p }); } }
      if (v === 'remove') { c.s.pkgs = []; remove(c, p); c.fx({ k: 'nopkg', n, p }); }
    },
    which: c => { const n = c.argv[1]; if (n === 'cd' || !n) return 1; c.search = n; c.out(n === 'cowsay' ? '/usr/games/cowsay' : '/usr/bin/' + n); },
    type: c => { const n = c.argv[1]; c.out(BUILTIN.test(n) ? `${n} is a shell builtin` : `${n} is /usr/bin/${n}`); },
    tar: c => {
      const o = flags(c.argv.map((a, i) => i === 1 && !a.startsWith('-') ? '-' + a : a), 'fC'), A = abs(c.s, o.f), f = at(c.s, A);
      const name = x => x.p.slice(c.s.cwd.length + 1) + (x.d ? '/' : '');
      if (o.c) {
        const src = o._.flatMap(n => tree(c.s, abs(c.s, n))), pack = src.map(x => ({ n: name(x), d: x.d, t: x.t })), z = o.z ? 180 : 10240;
        if (f) { f.pack = pack; f.z = z; } else create(c, A, { pack, z });
        c.fx({ k: 'pack', p: A, from: src.map(x => x.p), gz: !!o.z });
        if (o.v) src.forEach(x => c.out(name(x), [x.p]));
        return 0;
      }
      if (!f) { c.err(`tar (child): ${o.f}: Cannot open: ${NOFILE}`, 'tar: Child returned status 2', 'tar: Error is not recoverable: exiting now'); return 2; }
      if (o.t) { c.look(A); f.pack.forEach(x => c.out(x.n, [A])); return 0; }
      const to = o.C ? abs(c.s, o.C) : c.s.cwd, made = [];
      f.pack.forEach(x => { const p = to + '/' + x.n.replace(/\/$/, ''); if (!at(c.s, p)) { create(c, p, x.d ? { d: 1 } : { t: x.t }); made.push(p); } if (o.v) c.out(x.n, [A]); });
      c.fx({ k: 'unpack', p: A, made });
    },
    zip: c => {
      const o = flags(c.argv), [n, ...src] = o._, A = abs(c.s, n), list = src.flatMap(x => o.r ? tree(c.s, abs(c.s, x)) : [at(c.s, abs(c.s, x))]);
      create(c, A, { pack: list.map(x => ({ n: x.p.slice(c.s.cwd.length + 1) + (x.d ? '/' : ''), d: x.d, t: x.t })), z: 640 });
      c.fx({ k: 'pack', p: A, from: list.map(x => x.p), gz: true });
    },
    bash: c => {
      const a = c.argv.slice(1);
      if (a[0] === '-c') {
        const s = copy(c.s), r = run(a[1], c.s, { keep: true });
        c.inner = r;
        c.s.fs = r.state.fs;
        c.s.limit = s.limit;
        r.pipes.forEach(p => p.stages.forEach(x => x.fx.forEach(c.fx)));
        r.out.forEach(l => c.out(l));
        return r.code;
      }
      const debug = a[0] === '-x' && a.shift(), f = at(c.s, abs(c.s, a[0]));
      if (!f) { c.err(`bash: ${a[0]}: ${NOFILE}`); return 127; }
      c.as = a[0];
      c.trace = [];
      c.script = f.p;
      if (debug) c.opaque = true;
      return script(f, a.slice(1), c);
    }
  };
  CMD.ps = CMD.top = CMD.man = CMD.ip = CMD.ss = CMD.curl = CMD.df = CMD.free = CMD.uptime = CMD.unzip = CMD.journalctl = CMD['apt-cache'] = CMD.dpkg = CMD.cowsay = c => { c.opaque = true; };
  function links(s, f) { return f.i ? s.fs.filter(x => x.i === f.i).length : 1; }
  function tree(s, p) { const f = at(s, p); return f ? [f, ...(f.d ? kids(s, p).sort((a, b) => !!a.d - !!b.d).flatMap(k => tree(s, k.p)) : [])] : []; }
  const passwd = u => `${u.n}:x:${u.id}:${u.id}::${u.n === 'root' ? '/root' : '/home/' + u.n}:${u.sh || '/bin/bash'}`;
  function root(c, tool, file) {
    if (c.user === 'root') return false;
    c.deny(at(c.s, file) || { p: file, o: 'root' }, 'w');
    c.err(`${tool}: ${NOPERM}.`, `${tool}: cannot lock ${file}; try again later.`);
    return true;
  }

  // --- Lancer un programme ---
  function launch(argv, s, { stdin = null, tty = true, user = s.user } = {}) {
    const c = {
      argv, s, stdin, tty, user, lines: [], errs: [], fxs: [], reads: [], looks: [], trace: [],
      out: (t, from, more) => { c.lines.push({ t: String(t), from: from || [], ...more }); },
      err: (...t) => { c.bad = true; c.errs.push(...t); },
      fx: f => { c.fxs.push(f); },
      look: p => { c.looks.push(p); },
      deny: (f, op) => { c.denied = { p: f.p, op, who: rank(s, user, f), mode: mode(f), o: owner(f), g: group(f) }; },
      open: n => {
        const p = abs(s, n), f = follow(s, p), me = argv[0];
        const no = m => { c.err(me === 'grep' || me === 'cat' || me === 'tail' || me === 'wc' ? `${me}: ${n}: ${m}` : me === 'head' ? `head: cannot open '${n}' for reading: ${m}` : me === 'sort' ? `sort: cannot read: ${n}: ${m}` : me === 'sed' ? `sed: can't read ${n}: ${m}` : `${me}: ${n}: ${m}`); return null; };
        if (at(s, p) && at(s, p).l) c.via = p;
        if (!f) return no(NOFILE);
        if (f.d) return no('Is a directory');
        if (!can(s, user, f, 'r')) { c.deny(f, 'r'); return no(NOPERM); }
        c.reads.push(f.p);
        return f;
      },
      child: a => { const r = launch(a, s, { stdin: null, tty: false, user }); c.fxs.push(...r.fxs); c.errs.push(...r.errs); return r; }
    };
    const n = argv[0];
    if (n.includes('/')) {
      const f = at(s, abs(s, n));
      if (n === '/usr/games/cowsay' && f) { c.opaque = true; c.code = 0; return c; }
      if (!f) { c.err(`bash: ${n}: ${NOFILE}`); c.code = 127; return c; }
      if (!can(s, user, f, 'x')) { c.deny(f, 'x'); c.err(`bash: ${n}: ${NOPERM}`); c.code = 126; return c; }
      c.as = n;
      c.script = f.p;
      c.code = script(f, argv.slice(1), c);
      return c;
    }
    if (!CMD[n]) { c.unknown = true; c.err(`bash: ${n}: command not found`); c.code = 127; return c; }
    c.code = CMD[n](c) || 0;
    return c;
  }

  // --- Jouer toute la ligne ---
  // real : la vraie sortie, pour les commandes que ce petit shell ne sait pas calculer
  function run(cmd, before, { real = null, keep = false } = {}) {
    const sh = { s: copy(before), code: 0, last: '', subs: [] }, res = { pipes: [], out: [], code: 0 };
    if (keep) sh.s.limit = before.limit;
    parse(cmd).forEach((pl, k, all) => {
      const joint = k ? all[k].op : '';
      if (joint === '&&' && sh.code || joint === '||' && !sh.code) { res.pipes.push({ skipped: true, stages: [], op: joint }); return; }
      const pipe = { op: joint, bg: pl.bg, stages: [], out: [], err: [] };
      let feed = null;
      pl.stages.forEach((st, n) => {
        sh.subs = [];
        const words = st.words.map(w => expand(w, sh)), stage = { raw: st.words.join(' '), words, subs: sh.subs, redir: { ...st.redir }, fx: [], out: [], err: [], sets: [] };
        pipe.stages.push(stage);
        while (words.length && /^[A-Za-z_]\w*=/.test(words[0].raw)) {
          const [name, ...v] = words.shift().out[0].split('=');
          sh.s.vars = { ...(sh.s.vars || {}), [name]: v.join('=') };
          stage.sets.push({ k: 'var', n: name, v: v.join('=') });
        }
        if (!words.length) { sh.code = 0; stage.name = ''; return; }
        let argv = words.flatMap(w => w.out), user = sh.s.user;
        if (argv[0] === 'sudo') { stage.sudo = true; user = 'root'; argv = argv.slice(1); }
        stage.user = user;
        if (stage.sudo && argv[0] === '-l') { Object.assign(stage, { name: 'sudo', argv: ['sudo', '-l'], opaque: true, code: 0, out: [], reads: [], looks: [] }); sh.code = 0; return; }
        if (pl.bg) {
          const pid = Math.max(20, ...(sh.s.procs || []).map(p => p.pid)) + 1, job = Math.max(sh.s.jobs || 0, ...(sh.s.procs || []).map(p => p.job || 0)) + 1;
          sh.s.jobs = job;
          sh.s.procs = [...(sh.s.procs || []), { pid, cmd: argv.join(' '), job }];
          sh.last = pid;
          Object.assign(stage, { name: argv[0], argv, code: 0, reads: [], looks: [], fx: [{ k: 'spawn', pid }] });
          sh.code = 0;
          return;
        }
        const last = n === pl.stages.length - 1, c = launch(argv, sh.s, { stdin: feed, tty: last && !st.redir.to, user });
        Object.assign(stage, { name: argv[0], argv, code: c.code, out: c.lines, err: c.errs, fx: c.fxs, reads: c.reads, looks: c.looks, denied: c.denied, fed: c.fed || feed, calls: c.calls, walk: c.walk, trace: c.trace, script: c.script, opaque: c.opaque, via: c.via, inplace: c.inplace, inner: c.inner, zero: c.zero, live: c.live, unknown: c.unknown });
        if (st.redir.merge) { stage.out = [...stage.err.map(t => ({ t, from: [], err: true })), ...stage.out]; stage.err = []; }
        if (st.redir.to) {
          // C'est le shell qui ouvre le fichier, avec tes droits à toi : sudo n'y change rien
          const w = { s: sh.s, user: sh.s.user, fx: f => stage.fx.push({ ...f, redir: true }), err: t => { stage.err = [t]; }, deny: (f, op) => { stage.denied = { p: f.p, op, who: rank(sh.s, sh.s.user, f), mode: mode(f), o: owner(f), g: group(f), shell: true }; } };
          stage.saved = write(w, st.redir.to.replace(/["']/g, ''), stage.out.map(l => l.t + '\n').join(''), st.redir.add, 'bash: ');
          stage.path = abs(sh.s, st.redir.to);
          if (!stage.saved) { stage.out = []; stage.name = argv[0]; stage.fx = stage.fx.filter(f => f.redir); c.code = 1; }
        }
        if (st.redir.err) { stage.hidden = stage.err; stage.err = []; stage.fx.push({ k: 'null', err: true }); }
        feed = stage.saved === undefined ? stage.out.map(l => l.t) : [];
        sh.code = c.code;
        pipe.err.push(...stage.err);
        if (c.late) pipe.err.push(c.late);
      });
      const end = pipe.stages[pipe.stages.length - 1];
      pipe.out = end.redir.to ? [] : end.out.map(l => l.t);
      res.out.push(...pipe.err, ...pipe.out);
      res.pipes.push(pipe);
    });
    res.code = sh.code;
    res.state = sh.s;
    res.exact = !res.pipes.some(p => p.stages.some(s => s.opaque || s.live || s.unknown));
    if (real) {
      // Une commande que le petit shell ne sait pas calculer : on montre la vraie sortie
      res.pipes.forEach(p => {
        const n = p.stages.findIndex(s => s.opaque);
        if (n < 0) return;
        const solo = res.pipes.filter(q => q !== p).every(q => !q.out || !q.out.length), mine = solo ? real : real.slice(res.pipes.slice(0, res.pipes.indexOf(p)).reduce((k, q) => k + (q.out || []).length, 0));
        p.stages.forEach((s, i) => { if (i < n) return; const cut = i === n && p.stages[n + 1] && p.stages[n + 1].name === 'head'; s.out = mine.map((t, j) => ({ t, from: i > n ? [j] : [] })); if (cut) s.out.push({ t: '…', from: [] }); if (i > n) s.fed = p.stages[i - 1].out.map(l => l.t); });
        p.out = mine;
      });
      res.out = real;
    }
    return res;
  }

  return { run, parse, lex, expand, abs, at, kids, parent, base, mode, letters, owner, group, size, lines, can, rank, groupsOf, home, copy, PATHS, BUILTIN };
})();
