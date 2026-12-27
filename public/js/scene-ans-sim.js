// ==========================================================================
// DEVARENA - PETIT ANSIBLE (scènes vivantes)
// Il lit vraiment l'inventaire et les playbooks de la leçon, joue les tâches sur des machines simulées, et note tout.
// Il ne connaît que les modules des leçons. Le reste lève `Unsure` : la page garde alors la vraie sortie.
//
// L'état d'une étape : {
//   files: { 'site.yml': texte }, dirs: ['roles/web/files'],   le projet, sur le poste
//   m: { localhost: { fs: { '/tmp/a': { c, mode, own } | { d: 1, mode, own } }, pk: [paquets], us: [comptes], gr: [groupes] }, web1, web2, db1 },
//   vault: { 'secrets.yml': { p: texte en clair, k: mot de passe } }, coll: { 'ansible.posix': '2.2.2' }, seed: [lignes chiffrées réelles]
// }
// run(cmd, état) → { state, out, code, acts, sure, exact } ; acts raconte ce qui s'est passé, pour les films.
// Dépend de scene-ans-text.js, et de scene-tf-sim.js pour l'empreinte SHA-1.
// ==========================================================================

const AnsSim = (() => {
  const X = AnsText, { Unsure, Fail, unsure, json, text, py } = X;
  const clone = v => JSON.parse(JSON.stringify(v));
  const HOME = '/home/student', DIR = HOME + '/projet', POSTE = 'localhost', MACHINES = ['web1', 'web2', 'db1'];
  const lines = t => { const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); return l; };
  const size = t => new TextEncoder().encode(t).length;
  const NOHOST = h => `Failed to connect to the host via ssh: ssh: Could not resolve hostname ${h}: Name or service not known`;

  function md5(t) {
    const b = [...new TextEncoder().encode(t)], n = b.length * 8, rot = (x, k) => (x << k | x >>> 32 - k) >>> 0;
    const K = Array.from({ length: 64 }, (x, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0), R = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    b.push(128);
    while (b.length % 64 !== 56) b.push(0);
    for (let i = 0; i < 8; i++) b.push(i > 3 ? 0 : n >>> i * 8 & 255);
    let h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
    for (let o = 0; o < b.length; o += 64) {
      const w = Array.from({ length: 16 }, (x, i) => (b[o + i * 4] | b[o + i * 4 + 1] << 8 | b[o + i * 4 + 2] << 16 | b[o + i * 4 + 3] << 24) >>> 0);
      let [p, q, r, s] = h;
      for (let i = 0; i < 64; i++) {
        const [f, g] = i < 16 ? [q & r | ~q & s, i] : i < 32 ? [s & q | ~s & r, (5 * i + 1) % 16] : i < 48 ? [q ^ r ^ s, (3 * i + 5) % 16] : [r ^ (q | ~s), 7 * i % 16];
        [p, s, r, q] = [s, r, q, (q + rot((p + (f >>> 0) + K[i] + w[g]) % 4294967296, R[(i >> 4) * 4 + i % 4])) % 4294967296];
      }
      h = [p, q, r, s].map((v, i) => (v + h[i]) % 4294967296);
    }
    return h.map(v => [0, 8, 16, 24].map(k => (v >>> k & 255).toString(16).padStart(2, '0')).join('')).join('');
  }

  // --- Les fichiers du poste et des machines ---
  const ROOTS = ['/', '/tmp', '/etc', '/home', HOME, '/root', '/usr', '/usr/bin', '/bin', '/var'];
  const norm = p => p.replace(/\/+/g, '/').replace(/(.)\/$/, '$1').replace(/^\.\//, '');
  const parent = p => p.slice(0, p.lastIndexOf('/')) || (p[0] === '/' ? '/' : '');
  const project = (h, p) => (h !== POSTE ? null : p.startsWith(DIR + '/') ? p.slice(DIR.length + 1) : p[0] === '/' ? null : p);
  const folder = (S, p) => (S.dirs || []).includes(p) || Object.keys(S.files).some(f => f.startsWith(p + '/'));
  function get(S, h, p0) {
    const p = norm(p0), q = project(h, p);
    if (q !== null) return S.files[q] !== undefined ? { c: S.files[q], mode: '0644', own: 'student' } : !q || q === '.' || folder(S, q) ? { d: 1, mode: '0755', own: 'student' } : undefined;
    if (h === POSTE && p[0] !== '/') return undefined;
    return (S.m[h] || unsure('machine ' + h)).fs[p] || (ROOTS.includes(p) || p === DIR ? { d: 1, mode: '0755', own: 'root' } : undefined);
  }
  const free = (S, h, p, root) => root || !!project(h, p) || p.startsWith('/tmp/') || p.startsWith(HOME + '/');
  function put(S, h, p0, e) {
    const p = norm(p0), q = project(h, p);
    if (q !== null) { if (e.d) (S.dirs = S.dirs || []).push(q); else S.files[q] = e.c; } else S.m[h].fs[p] = { ...S.m[h].fs[p], ...e };
  }
  function del(S, h, p0) {
    const p = norm(p0), q = project(h, p), box = q !== null ? S.files : S.m[h].fs, k0 = q !== null ? q : p;
    Object.keys(box).forEach(k => { if (k === k0 || k.startsWith(k0 + '/')) delete box[k]; });
    if (q !== null) S.dirs = (S.dirs || []).filter(d => d !== q && !d.startsWith(q + '/'));
  }

  // --- L'inventaire et la configuration ---
  function config(S, env = {}) {
    const o = {}, t = S.files['ansible.cfg'];
    if (t && !/^\s*\[/.test(t)) unsure('ansible.cfg sans section');
    if (t !== undefined) lines(t).forEach(l => { const m = /^\s*([a-z_]+)\s*=\s*(.*?)\s*$/.exec(l); if (m) o[m[1]] = m[2]; else if (l.trim() && !/^\s*[[#;]/.test(l)) unsure('ansible.cfg'); });
    if (env.ANSIBLE_FORKS) o.forks = env.ANSIBLE_FORKS;
    return o;
  }
  const lit = v => (/^-?\d+$/.test(v) ? Number(v) : /^(True|False)$/.test(v) ? v === 'True' : v.replace(/^(["'])(.*)\1$/, '$2'));
  function inventory(S, file) {
    const I = { groups: { all: { hosts: [], kids: [], vars: {} }, ungrouped: { hosts: [], kids: [], vars: {} } }, hosts: {}, file, yaml: /\.ya?ml$/.test(file || '') }, G = n => (I.groups[n] = I.groups[n] || { hosts: [], kids: [], vars: {} });
    const host = (n, g, v = {}) => { I.hosts[n] = { ...I.hosts[n], ...v }; if (!G(g).hosts.includes(n)) G(g).hosts.push(n); };
    if (!file) return I;
    const t = S.files[file];
    if (t === undefined) return unsure('inventaire absent');
    if (I.yaml) {
      const walk = (n, o) => {
        const g = G(n);
        Object.keys(o || {}).forEach(k => { if (!/^(hosts|children|vars)$/.test(k)) unsure('inventaire'); });
        Object.entries((o && o.hosts) || {}).forEach(([h, v]) => host(h, n, v || {}));
        Object.assign(g.vars, (o && o.vars) || {});
        Object.entries((o && o.children) || {}).forEach(([c, v]) => { G(c); if (!g.kids.includes(c)) g.kids.push(c); walk(c, v); });
      };
      Object.entries(X.parse(t)).forEach(([n, o]) => walk(n, o));
    } else {
      let g = 'ungrouped', k = '';
      lines(t).forEach(l0 => {
        const l = l0.replace(/\s+#.*$/, '').trim();
        if (!l || /^[#;]/.test(l)) return;
        const m = /^\[([\w-]+)(?::(children|vars))?\]$/.exec(l);
        if (m) { g = m[1]; k = m[2] || ''; G(g); return; }
        if (k === 'children') { G(l); G(g).kids.push(l); return; }
        if (k === 'vars') { const [n, ...v] = l.split('='); G(g).vars[n.trim()] = lit(v.join('=').trim()); return; }
        const [n, ...v] = l.split(/\s+/);
        if (!/^[\w.-]+$/.test(n) || v.some(x => !x.includes('='))) unsure('inventaire');
        host(n, g, Object.fromEntries(v.map(x => { const i = x.indexOf('='); return [x.slice(0, i), lit(x.slice(i + 1))]; })));
      });
    }
    const kids = new Set(Object.values(I.groups).flatMap(x => x.kids));
    I.groups.all.kids = ['ungrouped', ...I.groups.all.kids.filter(x => x !== 'ungrouped'), ...Object.keys(I.groups).filter(x => x !== 'all' && x !== 'ungrouped' && !kids.has(x))];
    return I;
  }
  const members = (I, g) => [...new Set([...I.groups[g].hosts, ...I.groups[g].kids.flatMap(k => members(I, k))])];
  const groupsOf = (I, h) => Object.keys(I.groups).filter(g => g !== 'all' && members(I, g).includes(h));
  const depth = (I, g) => (g === 'all' ? 0 : 1 + Math.max(0, ...Object.keys(I.groups).filter(p => I.groups[p].kids.includes(g)).map(p => depth(I, p))));
  function pattern(I, p, warn) {
    let sel = [];
    const one = x => {
      if (x === 'all' || x === '*') return members(I, 'all');
      if (I.groups[x]) return members(I, x);
      if (I.hosts[x]) return [x];
      if (/^(localhost|127\.0\.0\.1)$/.test(x)) return [POSTE];
      if (x.includes('*')) { const r = new RegExp('^' + x.replace(/[.]/g, '\\.').replace(/\*/g, '.*') + '$'); const f = members(I, 'all').filter(h => r.test(h)); if (f.length) return f; }
      if (warn) warn.push(`[WARNING]: Could not match supplied host pattern, ignoring: ${x}`);
      return [];
    };
    const all = p.split(/[:,]/).filter(Boolean);
    [...all.filter(x => !/^[&!]/.test(x)), ...all.filter(x => x[0] === '&'), ...all.filter(x => x[0] === '!')].forEach(x => {
      if (x[0] === '&') { const o = one(x.slice(1)); sel = sel.filter(h => o.includes(h)); } else if (x[0] === '!') { const o = one(x.slice(1)); sel = sel.filter(h => !o.includes(h)); } else one(x).forEach(h => { if (!sel.includes(h)) sel.push(h); });
    });
    return sel;
  }
  // Les variables d'une machine, de la source la plus faible à la plus forte
  function hostLayers(S, I, h) {
    const gs = ['all', ...groupsOf(I, h).sort((a, b) => depth(I, a) - depth(I, b) || (a < b ? -1 : 1))], out = [];
    const file = p => { const f = [p + '.yml', p + '.yaml'].find(x => S.files[x] !== undefined); if (f) out.push({ from: f, vars: X.parse(S.files[f]) || {}, file: f }); };
    gs.forEach(g => { if (Object.keys(I.groups[g].vars).length) out.push({ from: `${I.file} [${g}:vars]`, vars: I.groups[g].vars, file: I.file }); });
    gs.forEach(g => file('group_vars/' + g));
    if (Object.keys(I.hosts[h] || {}).length) out.push({ from: I.file, vars: I.hosts[h], file: I.file });
    file('host_vars/' + h);
    return out;
  }
  const flat = L => Object.assign({}, ...L.map(l => l.vars));

  // --- Les faits d'une machine ---
  const FACTS = h => ({ distribution: 'Debian', distribution_file_parsed: true, distribution_file_path: '/etc/os-release', distribution_file_variety: 'Debian', distribution_major_version: '12', distribution_minor_version: '15', distribution_release: 'bookworm', distribution_version: '12.15', hostname: h === POSTE ? 'poste' : h, os_family: 'Debian', processor_vcpus: 4 });

  // --- Un petit shell, le même sur le poste et sur les machines ---
  function shlex(cmd, keep) {
    const out = [];
    let cur = '', on = false, q = '';
    for (let i = 0; i < cmd.length; i++) {
      const c = cmd[i];
      if (q) { if (c === q) q = ''; else if (c === '\\' && q === '"' && /["\\$`]/.test(cmd[i + 1])) cur += cmd[++i]; else cur += c; if (keep) cur = cur.slice(0, cur.length); continue; }
      if (c === '"' || c === '\'') { q = c; on = true; continue; }
      if (c === '\\') { cur += cmd[++i]; on = true; continue; }
      if (/\s/.test(c)) { if (on) out.push(cur); cur = ''; on = false; continue; }
      cur += c; on = true;
    }
    if (q) unsure('guillemets');
    if (on) out.push(cur);
    return out;
  }
  // Découpe en suites (; &&), tubes et redirections, sans regarder entre guillemets
  function split(cmd) {
    const seq = [];
    let q = '', cur = '', stages = [], join = '';
    const stage = () => { stages.push(cur.trim()); cur = ''; }, end = j => { stage(); if (stages.some(s => !s)) unsure('commande vide'); seq.push({ join, stages }); stages = []; join = j; };
    for (let i = 0; i < cmd.length; i++) {
      const c = cmd[i];
      if (q) { cur += c; if (c === q) q = ''; } else if (c === '"' || c === '\'') { q = c; cur += c; } else if (c === '\\') cur += c + cmd[++i]; else if (cmd.startsWith('&&', i)) { end('&&'); i++; } else if (cmd.startsWith('||', i)) unsure('||'); else if (c === '|') stage(); else if (c === ';') end(';'); else cur += c;
    }
    end('');
    return seq;
  }
  function redirects(s) { // « cmd > f 2>&1 » → { cmd, to, add, err }
    const r = { cmd: '' };
    let q = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { r.cmd += c; if (c === q) q = ''; continue; }
      if (c === '"' || c === '\'') { q = c; r.cmd += c; continue; }
      const m = /^\s*(2>&1|2>\s*\/dev\/null|>>|>)\s*/.exec(s.slice(i));
      if (m && (c === '>' || c === '2' || c === ' ')) {
        i += m[0].length;
        if (m[1] === '2>&1') r.join = true; else if (m[1][0] === '2') r.err = true; else { const f = /^\S+/.exec(s.slice(i)) || unsure('redirection'); r.to = f[0]; r.add = m[1] === '>>'; i += f[0].length; }
        i--;
        continue;
      }
      r.cmd += c;
    }
    r.cmd = r.cmd.trim();
    return r;
  }
  const rx = (p, ext) => { if (/\\[(|{]|\[:/.test(p)) unsure('motif'); try { return new RegExp(ext ? p : p.replace(/([|()+?{}])/g, '\\$1')); } catch (e) { return unsure('motif'); } };
  const no = (name, p, m = 'No such file or directory') => ({ out: '', err: `${name}: ${p}: ${m}\n`, code: 1 });
  const COUNT = 'n=$(cat /tmp/essai 2>/dev/null || echo 0); n=$((n+1)); echo $n > /tmp/essai; echo $n';
  function shell(E, cmd, stdin = '') { // E : { S, h, root, acts, env, code }
    if (cmd === COUNT) { const n = Number((get(E.S, E.h, '/tmp/essai') || { c: '0' }).c) + 1; put(E.S, E.h, '/tmp/essai', { c: n + '\n', mode: '0644', own: 'student' }); return { out: n + '\n', err: '', code: 0 }; }
    let out = '', err = '', code = 0;
    for (const s of split(cmd)) {
      if (s.join === '&&' && code) continue;
      let pipe = s === split(cmd)[0] ? stdin : '';
      s.stages.forEach((raw, i) => {
        const r = redirects(raw), seen = (E.acts || []).length, x = tool(E, r.cmd, pipe, s.stages.length > 1, i);
        E.code = code = x.code || 0;
        let o = x.out;
        if (r.join) o = x.err ? x.err + x.out : x.out; else if (!r.err) err += x.err || '';
        if (r.to) { if (r.to !== '/dev/null') { const old = r.add && get(E.S, E.h, r.to); put(E.S, E.h, r.to, { c: (old ? old.c : '') + o, mode: '0644', own: E.root ? 'root' : 'student' }); (E.acts || []).push({ k: 'write', p: r.to, h: E.h, add: !!r.add }); } else if (E.acts && E.acts.length) E.acts[E.acts.length - 1].quiet = true; o = ''; }
        // Chaque geste garde l'état qu'il laisse derrière lui, et si sa sortie part ailleurs qu'à l'écran
        (E.acts || []).slice(seen).forEach(a => { a.S = clone(E.S); a.quiet = i < s.stages.length - 1 || !!r.to; });
        pipe = o;
      });
      out += pipe;
    }
    return { out, err, code };
  }

  function tree(S, root) {
    const all = [...Object.keys(S.files), ...(S.dirs || []).map(d => d + '/')], out = [root || '.'];
    let nd = 1, nf = 0;
    const at = (dir, pad) => {
      const names = [...new Set(all.filter(p => p.startsWith(dir) && p !== dir).map(p => p.slice(dir.length).split('/')[0]))].filter(n => n && n[0] !== '.').sort();
      names.forEach((n, i) => {
        const last = i === names.length - 1, isDir = all.some(p => p.startsWith(dir + n + '/'));
        out.push(`${pad}${last ? '└── ' : '├── '}${n}`);
        if (isDir) { nd++; at(dir + n + '/', pad + (last ? '    ' : '│\u00a0\u00a0 ')); } else nf++;
      });
    };
    at(root ? root + '/' : '', '');
    return [...out, '', `${nd} director${nd > 1 ? 'ies' : 'y'}, ${nf} file${nf > 1 ? 's' : ''}`].join('\n') + '\n';
  }

  // Les différences entre deux textes (plus longue suite commune)
  function script(a, b) {
    const T = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) T[i][j] = a[i] === b[j] ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
    const out = [];
    let i = 0, j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) out.push([' ', a[i], i++, j++]);
      else if (i < a.length && (j >= b.length || T[i + 1][j] >= T[i][j + 1])) out.push(['-', a[i], i++, j]);
      else out.push(['+', b[j], i, j++]);
    }
    return out;
  }
  function unified(a, b, from, to) {
    const cut = t => lines(t).map((l, i, x) => (i === x.length - 1 && t && !t.endsWith('\n') ? l + '\n\\ No newline at end of file' : l));
    const ops = script(cut(a), cut(b)), near = ops.map((o, i) => ops.slice(Math.max(0, i - 3), i + 4).some(x => x[0] !== ' ')), out = [`--- ${from}`, `+++ ${to}`];
    for (let i = 0; i < ops.length; i++) {
      if (!near[i]) continue;
      let j = i;
      while (j < ops.length && near[j]) j++;
      const H = ops.slice(i, j), n1 = H.filter(o => o[0] !== '+').length, n2 = H.filter(o => o[0] !== '-').length, r = (s, n) => (n === 1 ? s + 1 : `${n ? s + 1 : s},${n}`);
      out.push(`@@ -${r(H[0][2], n1)} +${r(H[0][3], n2)} @@`, ...H.flatMap(o => (o[0] + o[1]).split('\n')));
      i = j;
    }
    return [...out, ''];
  }
  function plainDiff(a, b) { // la commande diff
    const ops = script(lines(a), lines(b)), out = [];
    for (let i = 0; i < ops.length; i++) {
      if (ops[i][0] === ' ') continue;
      let j = i;
      while (j < ops.length && ops[j][0] !== ' ') j++;
      const D = ops.slice(i, j).filter(o => o[0] === '-'), A = ops.slice(i, j).filter(o => o[0] === '+'), x = ops[i][2], y = ops[i][3], r = (s, n) => (n > 1 ? `${s + 1},${s + n}` : s + 1);
      out.push(D.length && A.length ? `${r(x, D.length)}c${r(y, A.length)}` : D.length ? `${r(x, D.length)}d${y}` : `${x}a${r(y, A.length)}`, ...D.map(o => '< ' + o[1]), ...(D.length && A.length ? ['---'] : []), ...A.map(o => '> ' + o[1]));
      i = j;
    }
    return out;
  }

  function idLine(S, h, n) {
    const M = S.m[h], u = n === 'student' ? { id: 1000, g: [] } : (M.us || []).find(x => x.n === n);
    if (!u) return null;
    const gid = u.gid || u.id;
    return `uid=${u.id}(${n}) gid=${gid}(${n}) groups=${[`${gid}(${n})`, ...u.g.map(g => `${M.gr.find(x => x.n === g).id}(${g})`)].join(',')}`;
  }

  function tool(E, cmd, stdin, piped, rank) {
    const { S, h } = E, act = a => { if (E.acts) E.acts.push(a); }, ok = (out, code = 0) => ({ out, err: '', code });
    const env = {};
    let argv = shlex(cmd.replace(/\$\?/g, String(E.code || 0)));
    while (/^[A-Z_]+=/.test(argv[0] || '')) { const i = argv[0].indexOf('='); env[argv[0].slice(0, i)] = argv[0].slice(i + 1); argv = argv.slice(1); }
    if (Object.keys(env).some(k => k !== 'ANSIBLE_FORKS' && k !== 'ANSIBLE_NOCOLOR')) unsure('variable d\'environnement');
    if (/\$[({A-Za-z]/.test(cmd) || !argv.length) unsure('variable du shell');
    const [name, ...a] = argv, opts = a.filter(x => /^-/.test(x)), files = a.filter(x => !/^-/.test(x));
    if (/^ansible/.test(name)) return E.h === POSTE && !E.root && E.acts ? ansible(E, name, a, env, piped) : unsure('ansible à distance');
    switch (name) {
      case 'true': case '/bin/true': return ok('');
      case 'false': case '/bin/false': return ok('', 1);
      case 'hostname': return ok((h === POSTE ? 'poste' : h) + '\n');
      case 'sleep': return ok('');
      case 'echo': return ok(a.join(' ') + '\n');
      case 'id': {
        if (a.join() === '-un') return ok((E.root ? 'root' : 'student') + '\n');
        if (a.length !== 1 || opts.length) return unsure('id');
        const l = idLine(S, h, a[0]);
        act({ k: 'id', n: a[0], h, found: !!l });
        return l ? ok(l + '\n') : { out: '', err: `id: ‘${a[0]}’: no such user\n`, code: 1 };
      }
      case 'sh': case 'bash': return a[0] === '-c' && a.length === 2 ? shell({ ...E, acts: null }, a[1]) : unsure('sh');
      case 'ssh': {
        const to = a[0];
        if (h !== POSTE || !E.acts || a.length < 2) return unsure('ssh');
        if (!S.m[to] || to === POSTE) { act({ k: 'ssh', to, bad: true, cmd: a.slice(1).join(' ') }); return { out: '', err: `ssh: Could not resolve hostname ${to}: Name or service not known\n`, code: 255 }; }
        const before = clone(S.m[to].fs), r = shell({ S, h: to, root: false, acts: null }, a.slice(1).join(' '));
        act({ k: 'ssh', to, cmd: a.slice(1).join(' '), tool: a[1], out: r.out, code: r.code, touch: moved(before, S.m[to].fs), p: files[files.length - 1] });
        return r;
      }
      case 'cat': {
        if (opts.length) return unsure('cat');
        if (!files.length) return ok(stdin);
        let out = '';
        for (const f of files) { const e = get(S, h, f); if (f === '/etc/shadow') { if (E.root) unsure('cat'); return no('cat', f, 'Permission denied'); } if (!e) { act({ k: 'cat', p: f, h, bad: true }); return no('cat', f); } if (e.d) return no('cat', f, 'Is a directory'); if (e.own === 'root' && /^0?600/.test(e.mode)) return no('cat', f, 'Permission denied'); out += e.c; act({ k: 'cat', p: f, h, c: e.c }); }
        return ok(out);
      }
      case 'ls': {
        if (opts.length) return unsure('ls');
        const f = files[0] || '', e = get(S, h, f || '.');
        if (f && !e) return f === '/etc/shadow' ? unsure('ls') : { out: '', err: `ls: cannot access '${f}': No such file or directory\n`, code: 2 };
        if (f && !e.d) return ok(f + '\n');
        const q = project(h, norm(f || '.')), box = q !== null ? [...Object.keys(S.files), ...(S.dirs || []).map(d => d + '/x')] : ROOTS.includes(norm(f)) && f !== '/tmp' ? unsure('ls') : Object.keys(S.m[h].fs), base = q !== null ? (q === '.' ? '' : q + '/') : norm(f) + '/';
        act({ k: 'ls', p: f, h });
        return ok([...new Set(box.filter(p => p.startsWith(base)).map(p => p.slice(base.length).split('/')[0]))].filter(n => n && n[0] !== '.').sort().map(n => n + '\n').join(''));
      }
      case 'touch': { const r = []; files.forEach(f => { if (!get(S, h, parent(norm(f)) || '.')) unsure('touch'); if (!get(S, h, f)) put(S, h, f, { c: '', mode: '0644', own: E.root ? 'root' : 'student' }); r.push(f); }); act({ k: 'touch', p: r[0], h }); return ok(''); }
      case 'rm': case 'rmdir': {
        for (const f of files) { const e = get(S, h, f); if (!e) { act({ k: 'rm', p: f, h, bad: true }); return { out: '', err: `${name === 'rm' ? 'rm: cannot' : 'rmdir: failed to'} remove '${f}': No such file or directory\n`, code: 1 }; } if (e.d && name === 'rm' && !opts.some(o => /r/.test(o)) || !free(S, h, norm(f), E.root)) return unsure('rm'); del(S, h, f); act({ k: 'rm', p: f, h, dir: !!e.d }); }
        return ok('');
      }
      case 'tree': act({ k: 'tree', p: files[0] || '' }); return folder(S, files[0] || '') || !files.length ? ok(tree(S, files[0])) : unsure('tree');
      case 'diff': {
        const [p, q] = files.map(f => (get(S, h, f) || unsure('diff')).c), d = plainDiff(p, q);
        act({ k: 'diff', a: files[0], b: files[1], d });
        return ok(d.map(l => l + '\n').join(''), d.length ? 1 : 0);
      }
      case 'sed': {
        if (a[0] !== '-i' || a.length !== 3) return unsure('sed');
        const e = get(S, h, a[2]);
        if (!e) { act({ k: 'edit', p: a[2], h, bad: true }); return { out: '', err: `sed: can't read ${a[2]}: No such file or directory\n`, code: 2 }; }
        const m = /^s([/#|])((?:\\.|(?!\1).)*)\1((?:\\.|(?!\1).)*)\1(g?)$/.exec(a[1]), d = /^\/((?:\\.|[^/])*)\/d$/.exec(a[1]);
        let t;
        if (m) { const r = rx(m[2].replace(/\\([/#])/g, '$1')), to = m[3].replace(/\\([/#])/g, '$1'); if (/&|\\\d/.test(to)) unsure('sed'); t = lines(e.c).map(l => l.replace(new RegExp(r.source, m[4]), () => to.replace(/\\n/g, '\n'))); } else if (d) t = lines(e.c).filter(l => !rx(d[1]).test(l)); else return unsure('sed');
        const c = t.join('\n') + (e.c.endsWith('\n') ? '\n' : '');
        act({ k: 'edit', p: a[2], h, was: e.c, now: c, same: c === e.c });
        put(S, h, a[2], { c });
        return ok('');
      }
      case 'grep': {
        const E1 = opts.some(o => /E/.test(o)), after = Number((/^-A\s*(\d+)$/.exec(opts.find(o => /^-A/.test(o)) || '') || [0, 0])[1]), count = opts.includes('-c');
        if (opts.some(o => !/^-(E|c|A\d+)$/.test(o))) return unsure('grep');
        const src = files[1] ? get(S, h, files[1]) : { c: stdin };
        if (!src) return no('grep', files[1]);
        const L = lines(src.c), hit = L.map(l => rx(files[0], E1).test(l)), out = [];
        let last = -1;
        L.forEach((l, i) => { if (hit.slice(Math.max(0, i - after), i + 1).some(Boolean)) { if (after && last >= 0 && i > last + 1) out.push('--'); out.push(l); last = i; } });
        act({ k: 'grep', re: files[0], from: L.length, kept: out, file: files[1], rank });
        return ok(count ? hit.filter(Boolean).length + '\n' : out.map(l => l + '\n').join(''), hit.some(Boolean) ? 0 : 1);
      }
      case 'head': case 'tail': {
        const i = a.indexOf('-n'), n = i < 0 ? 10 : Number(a[i + 1]), f = a.filter((x, k) => i < 0 || k !== i && k !== i + 1)[0], src = f ? get(S, h, f) : { c: stdin };
        if (!src || !n) return unsure(name);
        const L = lines(src.c), k = name === 'head' ? L.slice(0, n) : L.slice(-n);
        act({ k: name, n, from: L.length, kept: k, file: f });
        return ok(k.map(l => l + '\n').join(''));
      }
      case 'wc': {
        const src = files[0] ? get(S, h, files[0]) : { c: stdin }, n = { '-l': () => (src.c.match(/\n/g) || []).length, '-w': () => src.c.split(/\s+/).filter(Boolean).length, '-c': () => size(src.c) }[opts.join('')];
        if (!src || !n) return unsure('wc');
        act({ k: 'wc', n: n(), what: opts.join('') });
        return ok(n() + (files[0] ? ' ' + files[0] : '') + '\n');
      }
      default: return unsure('commande ' + name);
    }
  }
  // Ce qui a bougé entre deux disques
  const moved = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(p => JSON.stringify(a[p]) !== JSON.stringify(b[p]));

  // --- Les modules ---
  const RAWS = ['command', 'shell'], short = m => m.replace(/^ansible\.(builtin|legacy)\./, '');
  const own = root => (root ? { uid: 0, gid: 0, owner: 'root', group: 'root' } : { uid: 1000, gid: 1000, owner: 'student', group: 'student' });
  const octal = m => { const s = String(m); return s.length < 4 ? '0' + s : s; };
  function changeFile(R, C, p, now, extra = {}) { // écrit un texte si besoin, et note la différence
    const old = get(R.S, R.h, p), was = old ? old.c : null;
    if (old && old.d) unsure('dossier');
    const mode = extra.mode ? octal(extra.mode) : old ? old.mode : '0644', diff = was !== now;
    const changed = diff || old && extra.mode && mode !== old.mode;
    if (diff) R.diff.push(...unified(was || '', now, was === null && !extra.keep ? 'before' : `before: ${extra.from || p}`, `after: ${extra.to || p}`));
    if (changed && !C.check) put(R.S, R.h, p, { c: now, mode, own: old ? old.own : own(C.root).owner });
    if (changed) R.touch.push(p);
    return { changed: !!changed, mode, fresh: was === null, was };
  }
  const MOD = {
    ping: () => ({ ping: 'pong' }),
    setup(a, C, R) {
      const F = FACTS(R.h), f = a.filter;
      if (f === undefined) unsure('setup');
      if (!/^ansible_(distribution\*|hostname|os_family)$/.test(f)) unsure('faits ' + f);
      const r = new RegExp('^' + f.replace(/\*/g, '.*') + '$');
      return { ansible_facts: Object.fromEntries(Object.entries(F).map(([k, v]) => ['ansible_' + k, v]).filter(([k]) => r.test(k))) };
    },
    debug(a) { return a.var !== undefined ? { [a.var]: a.$val } : { msg: a.msg === undefined ? 'Hello world!' : a.msg }; },
    set_fact(a, C, R) { R.facts = a; return { ansible_facts: a }; },
    command(a, C, R) { return run1(a, C, R, false); },
    shell(a, C, R) { return run1(a, C, R, true); },
    copy(a, C, R) {
      const p = norm(a.dest || unsure('dest')), txt = typeof a.content === 'string' ? a.content : a.content !== undefined ? text(a.content) : unsure('src'), sum = TfSim.sha1(txt);
      const o = own(C.root), dir = parent(p);
      if (!get(R.S, R.h, dir) && !C.check) return { $fail: `Destination directory ${dir} does not exist`, checksum: sum };
      if (!free(R.S, R.h, p, C.root)) return { $fail: `Destination ${dir} not writable`, checksum: sum };
      const r = changeFile(R, C, p, txt, { mode: a.mode });
      if (C.check) return { changed: r.changed };
      const base = { changed: r.changed, checksum: sum, dest: p, gid: o.gid, group: o.group, mode: r.mode, owner: o.owner, size: size(txt), state: 'file', uid: o.uid };
      return r.changed ? { ...base, md5sum: md5(txt), src: `${HOME}/.ansible/tmp/ansible-tmp-1/.source${/\.\w+$/.exec(p) || ''}` } : { ...base, path: p };
    },
    template(a, C, R) {
      const f = ['templates/' + a.src, a.src].map(x => (C.roleDir ? [C.roleDir + '/' + x, x] : [x])).flat().find(x => R.S.files[x] !== undefined);
      if (!f) { const s = [`${DIR}/templates/${a.src}`, `${DIR}/${a.src}`]; if (C.roleDir) unsure('modèle absent'); return { $fail: `Could not find or access '${a.src}'\nSearched in:\n\t${[...s, ...s].join('\n\t')} on the Ansible Controller.`, $kind: 'action' }; }
      const now = X.render(R.S.files[f], C.ctx), p = norm(a.dest);
      if (!get(R.S, R.h, parent(p)) || !free(R.S, R.h, p, C.root)) unsure('dest');
      const r = changeFile(R, C, p, now, { mode: a.mode, to: `${HOME}/.ansible/tmp/${a.src}` });
      R.tpl = { src: f, dest: p, text: R.S.files[f], out: now };
      return { changed: r.changed, dest: p };
    },
    file(a, C, R) {
      const p = norm(a.path || a.dest || unsure('path')), e = get(R.S, R.h, p), st = a.state || (e ? e.d ? 'directory' : 'file' : 'file'), o = own(C.root);
      const look = (from, to) => R.diff.push(...unified(`{\n    "path": ${JSON.stringify(p)},\n    "state": "${from}"\n}\n`, `{\n    "path": ${JSON.stringify(p)},\n    "state": "${to}"\n}\n`, 'before', 'after'));
      if (!free(R.S, R.h, p, C.root)) unsure('droits');
      if (st === 'absent') { if (e) { look(e.d ? 'directory' : 'file', 'absent'); if (!C.check) del(R.S, R.h, p); R.touch.push(p); } return { changed: !!e, path: p, state: 'absent' }; }
      if (st !== 'directory' || e && !e.d) return unsure('file ' + st);
      const mode = a.mode ? octal(a.mode) : e ? e.mode : '0755', changed = !e || mode !== e.mode;
      if (!e) look('absent', 'directory');
      if (changed && !C.check) { const parts = p.split('/'); for (let i = 2; i <= parts.length; i++) { const q = parts.slice(0, i).join('/'); if (!get(R.S, R.h, q) || q === p) put(R.S, R.h, q, { d: 1, mode: q === p ? mode : '0755', own: o.owner }); } }
      if (changed) R.touch.push(p);
      if (C.check && !e) return { changed: true, path: p, state: 'directory' };
      return { changed, gid: o.gid, group: o.group, mode, owner: o.owner, path: p, size: 4096, state: 'directory', uid: o.uid };
    },
    lineinfile(a, C, R) {
      const p = norm(a.path || unsure('path')), e = get(R.S, R.h, p), st = a.state || 'present', r = a.regexp !== undefined ? rx(a.regexp, true) : null, D = { from: `${p} (content)`, to: `${p} (content)`, keep: true };
      if (Object.keys(a).some(k => !/^(path|regexp|line|state|create)$/.test(k))) unsure('lineinfile');
      if (st === 'absent') {
        if (!e) return { changed: false, msg: 'file not present' };
        const L = lines(e.c), k = L.filter(l => !(r ? r.test(l) : l === a.line)), n = L.length - k.length;
        const c = changeFile(R, C, p, k.map(l => l + '\n').join(''), D);
        return { backup: '', changed: c.changed, found: n, msg: n ? `${n} line(s) removed` : '' };
      }
      if (!e && !a.create) return { $fail: `Destination ${p} does not exist !`, rc: 257 };
      if (!get(R.S, R.h, parent(p))) { if (C.check) unsure('check'); return { $fail: 'dossier absent', $odd: unsure('dossier absent') }; }
      const L = e ? lines(e.c) : [], i = r ? L.findLastIndex(l => r.test(l)) : -1, has = L.includes(a.line);
      let msg = '';
      if (i >= 0) { if (L[i] !== a.line) { L[i] = a.line; msg = 'line replaced'; } } else if (!has) { L.push(a.line); msg = 'line added'; }
      R.why = i >= 0 ? msg ? 'replace' : 'same' : has ? 'same' : r ? 'none' : 'blind';
      const c = changeFile(R, C, p, L.map(l => l + '\n').join(''), D);
      return { backup: '', changed: c.changed, msg };
    },
    blockinfile(a, C, R) {
      const p = norm(a.path), e = get(R.S, R.h, p), A = '# BEGIN ANSIBLE MANAGED BLOCK', Z = '# END ANSIBLE MANAGED BLOCK';
      if (!e && !a.create) return C.check ? unsure('check') : { $fail: `Path ${p} does not exist !`, rc: 257 };
      if (Object.keys(a).some(k => !/^(path|block|create)$/.test(k))) unsure('blockinfile');
      const L = e ? lines(e.c) : [], i = L.indexOf(A), j = L.indexOf(Z), B = [A, ...lines(a.block), Z];
      if (i >= 0 && j > i) L.splice(i, j - i + 1, ...B); else L.push(...B);
      const c = changeFile(R, C, p, L.map(l => l + '\n').join(''), { from: `${p} (content)`, to: `${p} (content)`, keep: true });
      return { changed: c.changed, msg: c.changed ? 'Block inserted' : '' };
    },
    stat(a, C, R) {
      const p = norm(a.path), e = get(R.S, R.h, p);
      R.touch2 = p;
      if (!e) return { changed: false, stat: { exists: false } };
      return { changed: false, stat: { exists: true, isdir: !!e.d, isreg: !e.d, path: p, mode: e.mode, size: e.d ? 4096 : size(e.c), $open: true } };
    },
    assert(a, C) {
      const L = Array.isArray(a.that) ? a.that : [a.that];
      for (const t of L) if (!X.test(t, C.ctx)) return { $fail: a.fail_msg || 'Assertion failed', $kind: 'action', $pretty: true, assertion: t, evaluated_to: false };
      return { changed: false, msg: a.success_msg || 'All assertions passed', $show: true };
    },
    apt(a, C, R) {
      const M = R.S.m[R.h], want = [].concat(a.name), st = a.state || 'present', has = n => M.pk.includes(n);
      if (!C.root || !/^(present|absent)$/.test(st) || want.some(n => !/^(cowsay|tree|sl|jq)$/.test(n))) unsure('apt');
      const ch = want.filter(n => has(n) !== (st === 'present'));
      if (ch.length && !C.check) M.pk = st === 'present' ? [...M.pk, ...ch] : M.pk.filter(n => !ch.includes(n));
      R.pk = ch;
      return { changed: ch.length > 0, $long: true };
    },
    group(a, C, R) {
      const M = R.S.m[R.h], e = M.gr.find(g => g.n === a.name), st = a.state || 'present';
      if (!C.root) unsure('droits');
      if (st === 'present' && !e) { if (!C.check) M.gr.push({ n: a.name, id: nextId(M) }); return { changed: true, $long: true }; }
      if (st === 'absent' && e) { if (M.us.some(u => u.n === a.name)) unsure('groupe principal'); if (!C.check) M.gr = M.gr.filter(g => g !== e); return { changed: true, name: a.name, state: 'absent' }; }
      return { changed: false, $long: st === 'present', name: a.name, state: st };
    },
    user(a, C, R) {
      const M = R.S.m[R.h], e = M.us.find(u => u.n === a.name), st = a.state || 'present', g = a.groups ? String(a.groups).split(',') : null;
      if (!C.root) unsure('droits');
      if (st === 'absent') { if (e && !C.check) { M.us = M.us.filter(u => u !== e); M.gr = M.gr.filter(x => x.n !== a.name); } return e ? { changed: true, force: false, name: a.name, remove: false, state: 'absent', $long: true } : { changed: false, name: a.name, state: 'absent' }; }
      if (g && g.some(n => !M.gr.some(x => x.n === n))) return C.check ? unsure('check') : { $fail: `Group ${g.find(n => !M.gr.some(x => x.n === n))} does not exist` };
      if (!e) { if (!C.check) { const id = 1001 + M.us.length, gid = nextId(M); M.gr.push({ n: a.name, id: gid }); M.us.push({ n: a.name, id, gid, g: g || [] }); } return { changed: true, $long: true }; }
      const same = !g || JSON.stringify(e.g) === JSON.stringify(g);
      if (!same && !C.check) e.g = a.append ? [...new Set([...e.g, ...g])] : g;
      return { changed: !same, $long: true };
    },
    wait_for(a, C, R) {
      if (a.port !== undefined) { R.wait = { port: a.port, bad: true, s: a.timeout }; return { $fail: `Timeout when waiting for 127.0.0.1:${a.port}`, elapsed: Number(a.timeout) }; }
      const p = norm(a.path), slow = !get(R.S, R.h, p) && R.later.length;
      if (slow) R.later.splice(0).forEach(f => f());
      const e = get(R.S, R.h, p), o = own(false);
      R.wait = { p, slow: !!slow, bad: !e, s: Number(a.timeout) };
      if (!e) return { $fail: `Timeout when waiting for file ${p}`, elapsed: Number(a.timeout) };
      return { changed: false, elapsed: slow ? unsure2 : 0, gid: o.gid, group: o.group, match_groupdict: {}, match_groups: [], mode: e.mode, owner: o.owner, path: p, port: null, search_regex: null, size: e.d ? 4096 : size(e.c), state: e.d ? 'directory' : 'file', uid: o.uid };
    }
  };
  const unsure2 = 1, nextId = M => Math.max(1000, ...M.gr.map(g => g.id)) + 1;
  function run1(a, C, R, viaShell) { // command et shell
    const raw = a._raw_params !== undefined ? a._raw_params : a.cmd, argv = viaShell ? null : shlex(raw), cmd = viaShell ? raw : argv;
    if (a.creates && get(R.S, R.h, a.creates)) return { changed: false, rc: 0, stdout: `skipped, since ${a.creates} exists`, msg: `Did not run command since '${a.creates}' exists`, cmd, $why: 'creates' };
    if (a.removes && !get(R.S, R.h, a.removes)) return { changed: false, rc: 0, stdout: `skipped, since ${a.removes} does not exist`, msg: `Did not run command since '${a.removes}' does not exist`, cmd, $why: 'removes' };
    if (C.check) return { $skip: !(a.creates || a.removes), $dry: true, changed: !!(a.creates || a.removes), rc: 0, stdout: '', stderr: '', cmd, msg: 'Command would have run if not in check mode' };
    const before = clone(R.S.m[R.h].fs), E = { S: R.S, h: R.h, root: C.root, acts: null }, slow = /\bsleep (\d+)/.exec(raw);
    if (slow) R.secs = Number(slow[1]);
    if (C.async) { R.later.push(() => shell(E, viaShell ? raw : argv.map(quote).join(' '))); return { changed: true, ansible_job_id: 'j1', started: 1, finished: 0 }; }
    let r;
    try { r = viaShell ? shell(E, raw) : tool(E, argv.map(quote).join(' '), '', false, 0); } catch (e) {
      if (!(e instanceof Unsure) || viaShell || !/^commande /.test(e.message) || !/^nexiste/.test(argv[0])) throw e;
      return { $fail: `Error executing command: [Errno 2] No such file or directory: b'${argv[0]}'`, $text: 'Error executing command.', rc: 2, stdout: '', stderr: '', cmd };
    }
    R.touch.push(...moved(before, R.S.m[R.h].fs));
    const out = r.out.replace(/\n+$/, ''), err = r.err.replace(/\n+$/, ''), res = { changed: true, cmd, delta: '...', end: '...', msg: '', rc: r.code, start: '...', stderr: err, stderr_lines: lines(err).filter((x, i, l) => l.length > 1 || x), stdout: out, stdout_lines: lines(out).filter((x, i, l) => l.length > 1 || x) };
    if (r.code) { res.msg = 'The command exited with a non-zero return code.'; res.$fail = res.msg; }
    return res;
  }
  const quote = w => (/^[\w@%+=:,./-]+$/.test(w) ? w : `'${w.replace(/'/g, '\'\\\'\'')}'`);

  // --- Les arguments « clé=valeur » d'une commande ad hoc ---
  function pairs(s) {
    const o = {};
    let rest = s.trim(), m;
    while (rest && (m = /^(\w+)=((?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\{\{.*?\}\}|\S)*)\s*/.exec(rest))) { o[m[1]] = /^(["']).*\1$/s.test(m[2]) ? m[2].slice(1, -1) : m[2]; o[m[1]] = o[m[1]].replace(/\\n/g, '\n').replace(/\\t/g, '\t'); rest = rest.slice(m[0].length); }
    return rest ? unsure('arguments ' + s) : o;
  }
  function rawArgs(s) { // command: "touch x creates=x"
    const o = {}, w = s.split(' ').filter(x => { const m = /^(creates|removes)=(.+)$/.exec(x); if (m) o[m[1]] = m[2]; return !m; });
    return { _raw_params: w.join(' '), ...o };
  }

  // --- Lire un playbook ---
  const WORDS = new Set(['name', 'when', 'loop', 'register', 'changed_when', 'failed_when', 'ignore_errors', 'notify', 'tags', 'vars', 'become', 'delegate_to', 'run_once', 'until', 'retries', 'delay', 'async', 'poll', 'block', 'rescue', 'always']);
  const PLAY = new Set(['name', 'hosts', 'tasks', 'handlers', 'roles', 'vars', 'vars_files', 'gather_facts', 'become', 'serial', 'strategy', 'tags']);
  const arr = v => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
  function yaml(S, f) {
    const t = S.vault && S.vault[f] ? unsure('chiffré') : S.files[f];
    if (t === undefined) throw new Fail(`Unable to retrieve file contents. Could not find or access '${DIR}/${f}' on the Ansible Controller: [Errno 2] No such file or directory: '${DIR}/${f}' If you are using a module and expect the file to exist on the remote, see the remote_src option.`);
    try { return X.parse(t); } catch (e) { if (e instanceof Fail && e.at && !e.at.file) e.at = { ...e.at, file: f }; throw e; }
  }
  function node(S, t, f, up) {
    const pos = X.where(t), kw = { ...up, tags: [...(up.tags || []), ...arr(t.tags)], when: [...(up.when || []), ...arr(t.when).map(e => ({ e, at: pos.keys.when, file: f }))], layers: t.vars ? [...up.layers, { from: up.include ? 'l\'inclusion' : 'la tâche', vars: t.vars, rank: 5 }] : up.layers, become: t.become !== undefined ? t.become : up.become };
    if (t.block) { if (Object.keys(t).some(k => !WORDS.has(k))) unsure('bloc'); const N = x => (x || []).flatMap(y => node(S, y, f, { ...kw })); return [{ block: N(t.block), rescue: N(t.rescue), always: N(t.always), name: t.name, at: pos, file: f }]; }
    const keys = Object.keys(t).filter(k => !WORDS.has(k));
    if (keys.length !== 1) unsure('tâche');
    const mod = short(keys[0]), args = t[keys[0]], name = t.name !== undefined ? t.name : mod, n = { ...kw, name, mod, t, args, file: f, at: pos, key: pos.keys[keys[0]], role: up.role };
    if (mod === 'import_tasks') return yaml(S, f.includes('/') && S.files[args] === undefined ? parent(f) + '/' + args : args).flatMap(x => node(S, x, args, { ...kw, include: true }));
    if (mod !== 'include_tasks' && !MOD[mod]) { if (/^(package|service|systemd|git|get_url|pip|fetch|unarchive|meta|uri|script|slurp|replace|async_status|pause|fail|find|cron)$/.test(mod)) unsure('module ' + mod); throw new Fail(`couldn't resolve module/action '${keys[0]}'. This often indicates a misspelling, missing collection, or incorrect module path.`, { line: pos.line, col: pos.col, file: f }); }
    return [n];
  }
  function role(S, r, pos, up, seen = []) {
    const n = typeof r === 'string' ? r : r.role || r.name, d = 'roles/' + n, opt = p => (S.files[`${d}/${p}/main.yml`] !== undefined ? yaml(S, `${d}/${p}/main.yml`) : null);
    if (!folder(S, d)) throw new Fail(`The role '${n}' was not found in: ansible.legacy:${DIR}/roles:${HOME}/.ansible/roles:/usr/share/ansible/roles:/etc/ansible/roles:${DIR}/roles:${DIR}`, pos);
    if (seen.includes(n)) unsure('rôle en boucle');
    const layers = [...up.layers], meta = opt('meta') || {}, params = typeof r === 'object' && r.vars, U = { ...up, role: n, tags: [...(up.tags || []), ...arr(r.tags)] };
    const before = arr(meta.dependencies).map(x => role(S, x, { file: `${d}/meta/main.yml`, ...(typeof x === 'object' ? { line: X.where(x).line, col: X.where(x).col } : {}) }, up, [...seen, n]));
    const def = opt('defaults'), vr = opt('vars');
    if (def) layers.push({ from: `${d}/defaults/main.yml`, vars: def, rank: 0, file: `${d}/defaults/main.yml` });
    if (vr) layers.push({ from: `${d}/vars/main.yml`, vars: vr, rank: 4, file: `${d}/vars/main.yml` });
    if (params) layers.push({ from: 'l\'appel du rôle', vars: params, rank: 7 });
    const T = (opt('tasks') || []).flatMap(t => node(S, t, `${d}/tasks/main.yml`, { ...U, layers })), H = (opt('handlers') || []).flatMap(t => node(S, t, `${d}/handlers/main.yml`, { ...U, layers }));
    return { tasks: [...before.flatMap(b => b.tasks), ...T], handlers: [...before.flatMap(b => b.handlers), ...H], roles: [...before.flatMap(b => b.roles), n] };
  }
  function playbook(S, f) {
    const doc = yaml(S, f);
    if (!Array.isArray(doc)) unsure('playbook');
    return doc.map(p => {
      const pos = X.where(p), up = { layers: [], tags: arr(p.tags) }, bad = Object.keys(p).find(k => !PLAY.has(k));
      if (bad) throw new Fail(`'${bad}' is not a valid attribute for a Play`, { line: pos.keys[bad].line, col: pos.keys[bad].col, file: f });
      const R = arr(p.roles).map(r => role(S, r, { file: f, line: 0, col: 0 }, up));
      return { p, f, name: p.name || text(p.hosts), hosts: p.hosts, pos, tasks: [...R.flatMap(r => r.tasks), ...(p.tasks || []).flatMap(t => node(S, t, f, up))], handlers: [...R.flatMap(r => r.handlers), ...(p.handlers || []).flatMap(t => node(S, t, f, { ...up, handler: true }))], roles: R.flatMap(r => r.roles) };
    });
  }

  // --- Les messages d'erreur, avec l'extrait du fichier ---
  // Une description trop longue est coupée entre deux mots, à 120 caractères
  function shorten(t) {
    if (t.length <= 120) return t;
    let s = '';
    for (const w of t.split(/\s+/)) { if ((s + ' ' + w).trim().length + 6 > 120) break; s = (s + ' ' + w).trim(); }
    return s + ' [...]';
  }
  function origin(S, at) {
    const src = S.files[at.file].split('\n'), n = at.line, w = String(n).length, cut = l => (l.length + w + 1 > 117 ? l.slice(0, 116 - w) + '...' : l);
    return [`Origin: ${DIR}/${at.file}:${n}:${at.col}`, '', ...[n - 2, n - 1, n].filter(k => k > 0).map(k => `${String(k).padStart(w)} ${cut(src[k - 1])}`.trimEnd()), `${' '.repeat(w + at.col)}^ column ${at.col}`];
  }
  const RAW_HELP = { quotes: ['', '', 'For example:', '', '    raw: {{ some_var }}', '', 'Should be:', '', '    raw: "{{ some_var }}"'], colon: ['', '', 'For example:', '', '    raw: echo \'name: ansible\'', '', 'Should be:', '', '    raw: "echo \'name: ansible\'"'] };
  function loadError(S, e) { return [`[ERROR]: ${e.message}`, ...(e.at && e.at.line ? origin(S, e.at) : []), ...(/missing quotes/.test(e.message) ? RAW_HELP.quotes : /^YAML.*Colons/.test(e.message) ? RAW_HELP.colon : [])]; }

  // --- Jouer un playbook ---
  function play(E, f, O) {
    const { S } = E, out = [], acts = { k: 'play', file: f, plays: [], check: O.check, diff: O.diff, opts: O, recap: {}, code: 0 }, seen = new Set();
    E.acts.push(acts);
    const say = (...l) => out.push(...l), done = (code, why) => { acts.code = code; if (why) acts.why = why; return { out: out.map(l => l + '\n').join(''), err: '', code }; };
    if (S.files[f] === undefined) { acts.bad = 'absent'; say(`[ERROR]: the playbook: ${f} could not be found`); return done(1); }
    const I = inventory(S, O.inv);
    let P;
    try { P = playbook(S, f); } catch (e) { if (!(e instanceof Fail)) throw e; acts.bad = /YAML/.test(e.message) ? 'yaml' : /attribute for a Play/.test(e.message) ? 'attribut' : /Unable to retrieve file/.test(e.message) ? 'fichier' : /module/.test(e.message) ? 'module' : /role/.test(e.message) ? 'role' : 'fichier'; acts.msg = e.message; acts.at = e.at; say(...loadError(S, e)); return done(4); }
    const limit = O.limit ? pattern(I, O.limit, out) : null, banner = t => say('', `${t} ${'*'.repeat(Math.max(3, 79 - [...t].length))}`);
    if (limit && !limit.length) { acts.bad = 'limite'; say('[ERROR]: Specified inventory, host pattern and/or --limit leaves us with no hosts to target.'); return done(1); }
    const keep = t => { const g = t.tags, on = O.tags ? O.tags.some(x => g.includes(x)) || g.includes('always') : !g.includes('never'); return on && !(O.skip || []).some(x => g.includes(x)); };
    const leafs = L => L.flatMap(t => (t.block ? [...leafs(t.block), ...leafs(t.rescue), ...leafs(t.always)] : [t])), title = t => (t.role ? `${t.role} : ${t.name}` : t.name), tagText = g => `TAGS: [${[...new Set(g)].sort().join(', ')}]`;
    const targets = p => { const w = [], h = pattern(I, text(p.hosts), w); return limit ? h.filter(x => limit.includes(x)) : h; };
    acts.map = P.map(p => ({ name: p.name, hosts: targets(p), pattern: text(p.hosts), line: p.pos.line, tasks: leafs(p.tasks).map(t => ({ name: title(t), line: t.at.line, file: t.file, tags: t.tags, mod: t.mod, on: keep(t) })) }));
    if (O.syntax) { acts.mode = 'syntax'; say('', `playbook: ${f}`); return done(0); }
    if (O.list) {
      acts.mode = O.list;
      say('', `playbook: ${f}`);
      P.forEach((p, i) => {
        say('', `  play #${i + 1} (${text(p.hosts)}): ${p.name}\t${tagText(p.p.tags ? arr(p.p.tags) : [])}`);
        if (O.list === 'hosts') { const h = targets(p); say(`    pattern: ['${text(p.hosts)}']`, `    hosts (${h.length}):`, ...h.map(x => '      ' + x)); }
        if (O.list === 'tasks') say('    tasks:', ...leafs(p.tasks).filter(keep).map(t => `      ${title(t)}\t${tagText(t.tags)}`));
        if (O.list === 'tags') say(`      TASK TAGS: [${[...new Set(leafs(p.tasks).flatMap(t => t.tags))].sort().join(', ')}]`);
      });
      return done(0);
    }
    const stat = h => (acts.recap[h] = acts.recap[h] || { ok: 0, changed: 0, unreachable: 0, failed: 0, skipped: 0, rescued: 0, ignored: 0 });
    const reg = {}, FX = {}, later = [];
    let dead = new Set();

    // Le contexte d'une tâche sur une machine : les sources de variables, de la plus forte à la plus faible
    function context(p, t, h, item, hosts, params) {
      const L = [];
      if (O.extra) L.push({ from: '-e', vars: O.extra });
      (params || []).concat(t.layers.filter(l => l.rank >= 5)).reverse().forEach(l => L.push(l));
      L.push({ from: 'une tâche précédente', vars: reg[h] || {}, reg: true });
      t.layers.filter(l => l.rank === 4).forEach(l => L.push(l));
      [...p.vf].reverse().forEach(l => L.push(l));
      if (p.p.vars) L.push({ from: 'les `vars` du play', vars: p.p.vars, file: f });
      [...hostLayers(S, I, h)].reverse().forEach(l => L.push(l));
      t.layers.filter(l => l.rank === 0).forEach(l => L.push(l));
      const magic = { inventory_hostname: h, inventory_hostname_short: h, group_names: groupsOf(I, h).filter(g => g !== 'ungrouped').sort(), ansible_play_hosts: hosts, ansible_play_batch: hosts, ansible_play_hosts_all: hosts, ansible_check_mode: !!O.check, ansible_facts: FX[h] || {}, groups: Object.fromEntries(Object.keys(I.groups).map(g => [g, members(I, g)])) };
      if (item !== undefined) magic.item = item;
      const ctx = {
        L, busy: new Set(),
        get(n) {
          if (Object.prototype.hasOwnProperty.call(magic, n)) return magic[n];
          const l = L.find(x => Object.prototype.hasOwnProperty.call(x.vars, n));
          if (!l) { if (/^ansible_/.test(n)) unsure('variable ' + n); return undefined; }
          if (l.reg || typeof l.vars[n] !== 'string' && typeof l.vars[n] !== 'object') return l.vars[n];
          if (ctx.busy.has(n)) unsure('variable en boucle');
          ctx.busy.add(n);
          try { return X.render(l.vars[n], ctx); } finally { ctx.busy.delete(n); }
        },
        call: (n, a) => lookup(E, n, a),
        // D'où vient chaque variable citée
        trace: names => [...new Set(names)].filter(n => !Object.prototype.hasOwnProperty.call(magic, n)).map(n => { const all = L.filter(x => Object.prototype.hasOwnProperty.call(x.vars, n)); let v; try { v = ctx.get(n); } catch (e) { v = undefined; } return { n, v, reg: !!(all[0] && all[0].reg), from: all.length ? all[0].from : '', all: all.map(x => ({ from: x.from, v: x.vars[n], file: x.file })) }; })
      };
      return ctx;
    }

    // Une tâche, sur une machine, pour un élément de boucle
    function once(p, t, h, item, hosts, params, A) {
      const ctx = context(p, t, h, item, hosts, params), H = t.delegate || h, R = { S, h: H, diff: [], touch: [], later };
      const res = { h, item, st: 'ok', touch: [], uses: ctx.trace([...X.names(t.args), ...t.when.flatMap(w => X.idents(w.e === true || w.e === false ? '' : w.e)), ...(t.mod === 'debug' && t.args && t.args.var ? [t.args.var] : [])]) };
      for (const w of t.when) {
        try { if (w.e === false || typeof w.e === 'string' && !X.test(w.e, ctx)) { res.st = 'skipped'; res.cond = w.e; res.data = { changed: false, skipped: true, skip_reason: 'Conditional result was False' }; return res; } } catch (e) {
          if (!(e instanceof Fail)) throw e;
          const m = `A 'when' expression failed: Error while evaluating conditional: ${e.message}`;
          return { ...res, st: 'failed', undef: e.message, short: { msg: `Task failed: ${m}` }, msg: m, chain: [[m, { ...pick(w.at), file: w.file }]] };
        }
      }
      if (!S.m[H]) { const m = NOHOST(H); return { ...res, st: 'unreachable', msg: m, short: { changed: false, msg: `Task failed: ${m}`, unreachable: true } }; }
      let args = t.args;
      try {
        if (typeof args === 'string') args = RAWS.includes(t.mod) ? rawArgs(args) : pairs(args);
        const lazy = t.mod === 'assert' ? { ...args, that: null } : t.mod === 'debug' ? args : args || {}, bits = {};
        for (const k of Object.keys(lazy || {})) { try { bits[k] = X.render(lazy[k], ctx); } catch (e) { if (e instanceof Fail) e.key = k; throw e; } }
        if (t.mod === 'debug' && args.var) { const v = X.evaluate(args.var, ctx); if (X.isU(v)) unsure('debug var'); bits.$val = v; }
        if (t.mod === 'assert') bits.that = args.that;
        args = bits;
      } catch (e) {
        if (!(e instanceof Fail)) throw e;
        const long = /^ansible\.builtin\./.test(Object.keys(t.t).find(k => short(k) === t.mod)) ? 'ansible.builtin.' + t.mod : t.mod, m2 = `Error while resolving value for '${e.key}': ${e.message}`, m1 = `Finalization of task args for '${long}' failed`, k = X.where(t.args), at = k && k.keys[e.key];
        return { ...res, st: 'failed', undef: e.message, msg: `${m1}: ${m2}`, short: { msg: `Task failed: ${m1}: ${m2}` }, chain: [[m1 + '.', { ...pick(t.key, true), file: t.file }], [m2, at ? { line: at.vline, col: at.vcol, file: t.file } : { ...pick(t.key), file: t.file }]] };
      }
      const C = { root: !!t.become && true, check: O.check, ctx, async: t.t.async && t.t.poll === 0, roleDir: t.role ? 'roles/' + t.role : '' };
      if (t.t.async && t.t.poll !== 0) unsure('async');
      let data = MOD[t.mod](args, C, R), tries = 1;
      const judge = d => { // changed_when et failed_when lisent le résultat enregistré
        const c2 = { ...ctx, get: n => (n === t.t.register ? d : ctx.get(n)) };
        if (t.t.changed_when !== undefined && !d.$skip) { d.changed = typeof t.t.changed_when === 'boolean' ? t.t.changed_when : X.test(t.t.changed_when, c2); d.changed_when_result = d.changed; }
        if (t.t.failed_when !== undefined && !d.$skip) { const b = arr(t.t.failed_when).some(e => (typeof e === 'boolean' ? e : X.test(e, c2))); if (b && !d.$fail) unsure('failed_when'); if (!b) delete d.$fail; }
        return c2;
      };
      let c2 = judge(data);
      if (t.t.until !== undefined && !data.$skip) {
        const max = t.t.retries === undefined ? 3 : t.t.retries, log = [];
        while (!X.test(t.t.until, c2) && tries <= max) { log.push(`FAILED - RETRYING: [${h}]: ${title(t)} (${max - tries} retries left).`); data = MOD[t.mod](args, C, R); c2 = judge(data); tries++; }
        res.tries = tries; res.log = log; res.max = max; res.good = X.test(t.t.until, c2);
        data.attempts = res.good ? tries : max;
        if (!res.good) data.$fail = data.$fail || data.msg;
      }
      Object.assign(res, { touch: R.touch, diff: R.diff, secs: R.secs || 0, why: R.why, tpl: R.tpl, pk: R.pk, wait: R.wait, at: H, data, args });
      if (data.$why) res.why = data.$why;
      if (data.$skip) { res.st = 'skipped'; res.dry = true; } else if (data.$dry) { res.st = 'changed'; res.dry = true; } else if (data.$fail !== undefined) { res.st = 'failed'; res.msg = data.$fail; } else res.st = data.changed ? 'changed' : 'ok';
      if (R.facts) { reg[h] = reg[h] || {}; Object.assign(reg[h], R.facts); }
      A.mod = t.mod;
      return res;
    }
    const pick = (k, whole) => ({ line: whole ? k.line : k.vline || k.line, col: whole ? k.col : k.vcol || k.col });
    const clean = d => Object.fromEntries(Object.entries(d).filter(([k]) => k[0] !== '$'));
    // Ce qu'Ansible écrit pour un résultat
    function report(t, r) {
      const who = `[${r.h}${t.delegate && t.delegate !== r.h ? ` -> ${t.delegate}` : ''}]`, it = r.item !== undefined ? ` => (item=${text(r.item)})` : '', L = [];
      if (r.log) L.push(...r.log);
      if (O.diff && r.diff && r.diff.length) L.push(...r.diff);
      if (r.st === 'failed' || r.st === 'unreachable') {
        const kind = r.chain || r.st === 'unreachable' ? '' : t.mod === 'template' ? '' : t.mod === 'assert' ? 'Action failed: ' : 'Module failed: ', first = r.data && r.data.$text ? r.msg : r.msg, head = `[ERROR]: Task failed: ${kind}${first}`, at = { line: t.at ? t.at.line : 0, col: t.at ? t.at.col : 0, file: t.file };
        if (!(r.log && !r.msg) && !seen.has(at.line + head)) {
          seen.add(at.line + head);
          L.push(head);
          if (t.at) {
            if (r.chain) { L.push('', 'Task failed.', ...origin(S, at)); r.chain.forEach(([m, a]) => L.push('', '<<< caused by >>>', '', m, ...origin(S, a))); L.push(''); } else if (t.mod === 'template') L.push('', 'Task failed.', ...origin(S, at), '', '<<< caused by >>>', '', ...first.split('\n'), ''); else L.push(...origin(S, at), '');
          }
        }
        const d = r.short || { ...clean(r.data), changed: !!r.data.changed, msg: r.data.msg === undefined || r.data.$text ? r.data.$text || r.msg : r.data.msg };
        if (r.item !== undefined) unsure('échec dans une boucle');
        L.push(...(r.data && r.data.$pretty ? `fatal: ${who}: FAILED! => ${json(d, 4)}`.split('\n') : [`fatal: ${who}: ${r.st === 'failed' ? 'FAILED' : 'UNREACHABLE'}! => ${json(d)}`]));
        if (t.t && t.t.ignore_errors && r.st === 'failed') L.push('...ignoring');
        return L;
      }
      if (r.st === 'skipped') return it ? unsure('boucle sautée') : [...L, `skipping: ${who}`];
      const show = t.mod === 'debug' || r.data.$show;
      return [...L, ...`${r.st}: ${who}${it}${show ? ` => ${json(clean(r.data), 4)}` : ''}`.split('\n')];
    }

    for (const p of P) {
      p.vf = [];
      for (const v of arr(p.p.vars_files)) {
        const X1 = S.vault && S.vault[v];
        if (X1 && X1.k !== O.pass) {
          const why = O.pass === undefined ? 'Attempting to decrypt but no vault secrets found.' : 'Decryption failed (no vault secrets were found that could decrypt).';
          acts.bad = O.pass === undefined ? 'coffre' : 'clef';
          say(`[ERROR]: Invalid vars_files file '${DIR}/${v}': ${why}`, '', `Invalid vars_files file '${DIR}/${v}'.`, '', '<<< caused by >>>', '', why, `Origin: ${DIR}/${v}`);
          return done(1);
        }
        p.vf.push({ from: v, file: v, vars: X.parse(X1 ? X1.p : S.files[v] === undefined ? unsure('vars_files') : S.files[v]) || {}, open: !!X1 });
        if (X1) acts.opened = v;
      }
      const all = targets(p).filter(h => !dead.has(h));
      if (!targets(p).length) { banner(`PLAY [${p.name}]`); say('skipping: no hosts matched'); continue; }
      const s = p.p.serial, n = s === undefined ? all.length : typeof s === 'number' ? s : /^\d+%$/.test(s) ? Math.max(1, Math.floor(all.length * parseInt(s, 10) / 100)) : unsure('serial'), lots = [];
      for (let i = 0; i < all.length; i += n) lots.push(all.slice(i, i + n));
      if (p.p.strategy && !/^(linear|free)$/.test(p.p.strategy)) unsure('stratégie');
      const gather = p.p.gather_facts !== false;
      for (const [b, hosts] of lots.entries()) {
        const A = { name: p.name, hosts, lot: b, lots: lots.length, all, free: p.p.strategy === 'free', tasks: [], line: p.pos.line, handlers: p.handlers.length, roles: p.roles, forks: O.forks };
        acts.plays.push(A);
        banner(`PLAY [${p.name}]`);
        let alive = [...hosts], last = null;
        const notified = [];
        const score = (h, r, t) => {
          const c = stat(h);
          if (r.st === 'failed') { if (t.t && t.t.ignore_errors) { c.ok++; c.ignored++; } else c.failed++; } else if (r.st === 'unreachable') c.unreachable++; else if (r.st === 'skipped') c.skipped++; else { c.ok++; if (r.st === 'changed') c.changed++; }
        };
        // Une tâche sur un groupe de machines ; rend celles qui ont échoué
        const task = (t0, hs, params) => {
          const t = { ...t0, become: t0.become !== undefined ? t0.become : p.p.become !== undefined ? p.p.become : O.become };
          if (t.t && t.t.delegate_to) { t.delegate = t.t.delegate_to; if (t.delegate !== POSTE) unsure('delegate_to'); }
          const T = { name: title(t), mod: t.mod, line: t.at ? t.at.line : 0, file: t.file, handler: t.handler, become: t.become, once: !!(t.t && t.t.run_once), delegate: t.delegate, res: [], tags: t.tags, notify: arr(t.t && t.t.notify), rescue: t.rescue, args: t.args, register: t.t && t.t.register, when: t.when.map(w => w.e), loop: !!(t.t && t.t.loop), when0: 0 };
          const on = T.once ? hs.slice(0, 1) : hs;
          let R = on.map(h => {
            if (!t.t || t.t.loop === undefined) return [once(p, t, h, undefined, hosts, params, T)];
            const items = X.render(t.t.loop, context(p, t, h, undefined, hosts, params));
            if (!Array.isArray(items)) unsure('loop');
            return items.map(x => once(p, t, h, x, hosts, params, T));
          });
          R.forEach((l, i) => { // le résultat enregistré, un seul par machine
            const h = on[i], r = l[0], n1 = t.t && t.t.register;
            if (n1) { reg[h] = reg[h] || {}; const d = l.length === 1 && r.item === undefined ? { ...clean(r.data || r.short || {}), failed: r.st === 'failed', $open: true } : { results: l.map(x => clean(x.data)), changed: l.some(x => x.st === 'changed'), $open: true }; (T.once ? hs : [h]).forEach(x => { reg[x] = reg[x] || {}; reg[x][n1] = d; }); }
            const st = l.some(x => x.st === 'failed') ? 'failed' : l.some(x => x.st === 'changed') ? 'changed' : l.every(x => x.st === 'skipped') ? 'skipped' : l.some(x => x.st === 'unreachable') ? 'unreachable' : 'ok';
            T.res.push({ h, st, items: l, ignored: !!(t.t && t.t.ignore_errors) && st === 'failed', secs: Math.max(...l.map(x => x.secs || 0)), touch: l.flatMap(x => x.touch) });
          });
          // Les plus rapides répondent d'abord (sauf avec une seule machine à la fois)
          if (T.notify.length && T.res.some(r => r.st === 'changed')) { const x = T.notify.find(y => !p.handlers.some(z => z.name === y)); if (x) { acts.bad = 'handler'; acts.missing = x; T.after = clone(S.m); A.tasks.push(T); say(`[ERROR]: The requested handler '${x}' was not found in either the main handlers list nor in the listening handlers list`); throw Object.assign(new Error('stop'), { stop: 1 }); } }
          const order = T.res.map((r, i) => i).sort((a, b1) => (O.forks === 1 ? 0 : T.res[a].secs - T.res[b1].secs) || a - b1);
          order.forEach(i => { const l = R[i]; l.forEach(r => say(...report(t, r))); });
          if (T.notify.length) T.res.forEach(r => { if (r.st === 'changed') T.notify.forEach(x => { notified.push([x, r.h]); T.rang = true; }); });
          T.after = clone(S.m);
          A.tasks.push(T);
          return { T, R, bad: T.res.filter(r => (r.st === 'failed' || r.st === 'unreachable') && !r.ignored).map(r => r.h) };
        };
        const include = (t, hs) => {
          banner(`TASK [${title(t)}]`);
          const h = hs[0], items = t.t.loop !== undefined ? X.render(t.t.loop, context(p, t, h, undefined, hosts)) : [undefined], T = { name: title(t), mod: 'include_tasks', line: t.at.line, file: t.file, res: hs.map(x => ({ h: x, st: 'ok', items: [], touch: [], secs: 0 })), tags: t.tags, notify: [], when: [], inc: items.map(x => (x === undefined ? '' : text(x))) }, files = items.map(x => X.render(typeof t.args === 'string' ? t.args : t.args.file, context(p, t, h, x, hosts)));
          if (t.when.length || hs.length > 1) unsure('include');
          items.forEach((x, i) => { say(`included: ${DIR}/${files[i]} for ${hs.join(', ')}${x === undefined ? '' : ` => (item=${text(x)})`}`); hs.forEach(z => { stat(z).ok++; }); });
          T.after = clone(S.m); A.tasks.push(T);
          let L = hs;
          items.forEach((x, i) => {
            const vars = t.layers.filter(l => l.rank >= 5).map(l => ({ from: 'l\'inclusion', rank: 5, vars: X.render(l.vars, { ...context(p, t, h, x, hosts), get: n => (n === 'item' ? x : context(p, t, h, x, hosts).get(n)) }) }));
            L = sweep(yaml(S, files[i]).flatMap(y => node(S, y, files[i], { layers: vars, tags: t.tags, become: t.become })), L);
          });
          return L;
        };
        // Une liste de tâches, bloc par bloc ; rend les machines encore en course
        function sweep(list, hs) {
          let live = [...hs];
          for (const t of list) {
            if (!live.length) break;
            if (t.block) {
              if (!leafs([t]).some(keep)) continue;
              const inside = [], from = live, save = A.block;
              A.block = { inside, rescue: t.rescue.length > 0 };
              live = sweep(t.block, live);
              A.block = save;
              const fell = from.filter(h => !live.includes(h) && !dead.has(h));
              if (fell.length && t.rescue.length) { fell.forEach(h => { stat(h).failed--; stat(h).rescued++; }); A.saved = (A.saved || []).concat(fell); live = from.filter(h => live.includes(h) || sweep(t.rescue, fell).includes(h)); }
              if (t.always.length) { const w = sweep(t.always, from.filter(h => !dead.has(h))); live = live.filter(h => w.includes(h)); }
              continue;
            }
            if (!keep(t)) continue;
            if (t.mod === 'include_tasks') { live = include(t, live); continue; }
            const n0 = out.length;
            banner(`${t.handler ? 'RUNNING HANDLER' : 'TASK'} [${title(t)}]`);
            const { T, bad } = task(t, live);
            T.n = out.length - n0;
            T.res.forEach(r => { const c = { ...r }; score(r.h, c, t); });
            T.block = !!(A.block && A.block.rescue);
            T.res.forEach(r => { if (r.st === 'unreachable') dead.add(r.h); });
            live = live.filter(h => !bad.includes(h));
          }
          return live;
        }
        const facts = { name: 'Gathering Facts', mod: 'setup', args: null, layers: [], when: [], tags: ['always'] };
        const collect = hs => { banner('TASK [Gathering Facts]'); const T = { name: 'Gathering Facts', mod: 'setup', facts: true, res: [], tags: [], notify: [], when: [], line: 0 }; hs.forEach(h => { if (!S.m[h]) { const m = NOHOST(h); T.res.push({ h, st: 'unreachable', items: [{ h, st: 'unreachable', msg: m, touch: [] }], touch: [], secs: 0 }); say(...report(facts, { h, st: 'unreachable', msg: m, short: { changed: false, msg: 'Task failed: ' + m, unreachable: true } })); stat(h).unreachable++; dead.add(h); } else { FX[h] = { ...FACTS(h), $open: true }; say(`ok: [${h}]`); stat(h).ok++; T.res.push({ h, st: 'ok', items: [], touch: [], secs: 0 }); } }); T.after = clone(S.m); A.tasks.push(T); return hs.filter(h => S.m[h]); };
        try {
          if (A.free) { // chacun son rythme : on rejoue la file de chaque machine, puis on range par heure d'arrivée
            const log = [];
            if (gather || leafs(p.tasks).some(t => t.block || t.mod === 'include_tasks' || t.t.notify)) unsure('free');
            hosts.forEach(h => { let clock = 0; for (const t of p.tasks.filter(keep)) { const k = out.length, { T, bad } = task(t, [h]); T.res.forEach(r => score(r.h, r, t)); clock += T.res[0].secs; T.clock = clock; log.push({ at: clock, t, L: out.splice(k), T }); if (bad.length) break; } });
            log.sort((a, b1) => a.at - b1.at);
            log.forEach(x => { if (last !== x.t) banner(`TASK [${title(x.t)}]`); last = x.t; say(...x.L); });
            A.tasks = log.map(x => x.T);
          } else {
            if (gather) alive = collect(alive);
            alive = sweep(p.tasks, alive);
            for (const h of p.handlers) { const on = alive.filter(x => notified.some(([n1, y]) => n1 === h.name && y === x)); if (on.length) alive = sweep([h], on).concat(alive.filter(x => !on.includes(x))); }
          }
        } catch (e) { if (!e.stop) throw e; return done(1); }
        A.failed = hosts.filter(h => !alive.includes(h) && !A.free);
        if (A.failed.length === hosts.length) { A.stopped = b < lots.length - 1; A.failed.forEach(h => dead.add(h)); break; }
        A.failed.forEach(h => dead.add(h));
      }
    }
    later.splice(0).forEach(g => g());
    say('', `PLAY RECAP ${'*'.repeat(69)}`, ...Object.keys(acts.recap).sort().map(h => { const c = acts.recap[h]; return `${h.padEnd(26)} : ${['ok', 'changed', 'unreachable', 'failed', 'skipped', 'rescued', 'ignored'].map(k => `${k}=${String(c[k]).padEnd(4)}`).join(' ')}`.trimEnd(); }), '');
    const R = Object.values(acts.recap);
    return done(R.some(c => c.failed) ? 2 : R.some(c => c.unreachable) ? 4 : 0);
  }

  // Les lookups lisent sur le poste, jamais sur les machines
  function lookup(E, n, a) {
    if (n !== 'lookup' && n !== 'query') unsure('fonction ' + n);
    const p = short(a[0]), S = E.S, one = {
      file() { const t = S.files[a[1]]; if (t === undefined) throw new Fail(`The lookup plugin '${a[0]}' failed: Unable to access the file '${a[1]}': File not found. Use -vvvvv to see paths searched.`); return t.replace(/\s+$/, ''); },
      env: () => ({ HOME, USER: '', NOPE: '' }[a[1]] ?? unsure('env')),
      ini() { const m = /^(\w+) section=(\w+) file=(\S+)$/.exec(a[1]) || unsure('ini'), L = lines(S.files[m[3]] === undefined ? unsure('ini') : S.files[m[3]]), i = L.indexOf(`[${m[2]}]`), v = L.slice(i + 1).find(l => l.split('=')[0].trim() === m[1]); return v ? v.split('=').slice(1).join('=').trim() : ''; },
      pipe: () => shell({ S, h: POSTE, acts: null }, a[1]).out.replace(/\s+$/, '')
    }[p] || unsure('lookup ' + p);
    (E.looks = E.looks || []).push({ p, arg: a[1], q: n === 'query' });
    const v = one();
    return n === 'query' ? [v] : v;
  }

  // --- Les commandes ansible-* ---
  function flags(a, spec) { // spec : { '-m': 'mod', '--check': true... }
    const o = { rest: [], raw: [] };
    for (let i = 0; i < a.length; i++) {
      let w = a[i], v;
      if (/^--[\w-]+=/.test(w)) { v = w.slice(w.indexOf('=') + 1); w = w.slice(0, w.indexOf('=')); }
      if (w[0] !== '-') { o.rest.push(w); continue; }
      const s = spec[w];
      if (s === undefined) unsure('option ' + w);
      if (s[0] === '!') o[s.slice(1)] = true; else { if (v === undefined) v = a[++i]; if (v === undefined) unsure('option ' + w); if (o[s] !== undefined && s === 'extra') o[s] = [].concat(o[s], v); else o[s] = v; }
      o.raw.push(w);
    }
    return o;
  }
  const COMMON = { '-i': 'inv', '--inventory': 'inv', '--limit': 'limit', '-l': 'limit', '-e': 'extra', '--extra-vars': 'extra', '--check': '!check', '-C': '!check', '--diff': '!diff', '-D': '!diff', '--become': '!become', '-b': '!become', '-f': 'forks', '--forks': 'forks', '--list-hosts': '!hosts', '--vault-password-file': 'passfile' };
  function extras(S, v) {
    return Object.assign({}, ...[].concat(v).map(x => { if (x[0] === '{') { try { return JSON.parse(x); } catch (e) { return unsure('-e'); } } if (x[0] === '@') return X.parse(S.files[x.slice(1)] === undefined ? unsure('-e @') : S.files[x.slice(1)]); return pairs(x); }));
  }
  const JSON4 = v => json(v, 4);
  function ansible(E, name, a, env, piped) {
    const { S, acts } = E, act = o => { acts.push(o); return o; }, ok = (L, code = 0) => ({ out: L.map(l => l + '\n').join(''), err: '', code });
    const cfg = config(S, env), base = o => ({ ...o, inv: o.inv || cfg.inventory, forks: Number(o.forks || cfg.forks || 5), extra: o.extra ? extras(S, o.extra) : null, pass: o.passfile ? (S.files[o.passfile] === undefined ? unsure('clef') : S.files[o.passfile].trim()) : undefined });
    if (name === 'ansible-playbook') {
      const o = flags(a, { ...COMMON, '--tags': 'tags', '-t': 'tags', '--skip-tags': 'skip', '--list-tasks': '!tasks', '--list-tags': '!lt', '--syntax-check': '!syntax' });
      if (o.rest.length !== 1) unsure('playbook');
      const modes = [o.hosts && 'hosts', o.tasks && 'tasks', o.lt && 'tags'].filter(Boolean);
      if (modes.length > 1) unsure('listes');
      E.looks = [];
      const r = play(E, o.rest[0], { ...base(o), tags: o.tags && o.tags.split(','), skip: o.skip && o.skip.split(','), list: modes[0] }), A = acts.find(x => x.k === 'play' && !x.text);
      A.text = r.out; A.looks = E.looks; A.piped = piped;
      return r;
    }
    if (name === 'ansible') {
      if (a[0] === '--version') { act({ k: 'version', opaque: true }); return ok([]); }
      const o = base(flags(a, { ...COMMON, '-m': 'mod', '--module-name': 'mod', '-a': 'args', '--args': 'args', '--become-user': 'as' })), I = inventory(S, o.inv), warn = [];
      if (o.rest.length !== 1 || o.as) unsure('ansible');
      let hosts = pattern(I, o.rest[0], warn);
      if (o.limit) { const l = pattern(I, o.limit, warn); hosts = hosts.filter(h => l.includes(h)); }
      const A = act({ k: 'adhoc', pat: o.rest[0], hosts, mod: short(o.mod || 'command'), args: o.args || '', list: o.hosts, I, become: o.become, check: o.check, res: [] });
      if (o.hosts) return ok([...warn, `  hosts (${hosts.length}):`, ...hosts.map(h => '    ' + h)]);
      if (!hosts.length) { A.none = true; return ok([...warn, '[WARNING]: No hosts matched, nothing to do']); }
      const M = A.mod, raw = RAWS.includes(M), args = raw ? rawArgs(A.args) : A.args ? pairs(A.args) : {}, out = [...warn], seen = new Set(), info = shorten(`{'action': '${o.mod || 'command'}', 'args': ${py(args)}, 'timeout': 0, 'async_val': 0, 'poll': 15}`);
      let code = 0;
      const err = (m, more = []) => { if (seen.has(m)) return; seen.add(m); out.push(`[ERROR]: Task failed: ${m}`, ...more, `Origin: <adhoc '${o.mod || 'command'}' task>`, '', info, ''); };
      E.looks = [];
      for (const h of hosts) {
        const magic = { inventory_hostname: h, group_names: groupsOf(I, h), groups: Object.fromEntries(Object.keys(I.groups).map(g => [g, members(I, g)])) }, v = { ...flat(hostLayers(S, I, h)), ...o.extra, ...magic }, ctx = { get: n => (Object.prototype.hasOwnProperty.call(v, n) ? X.render(v[n], ctx) : /^ansible_/.test(n) ? unsure(n) : undefined), call: (n, b) => lookup(E, n, b) };
        if (!MOD[M]) {
          if (!/^(pong|pin|copie)$/.test(M)) unsure('module ' + M);
          const m = `Cannot resolve '${M}' to an action or module.`;
          if (!seen.has(m)) { seen.add(m); out.push(`[ERROR]: Task failed: ${m}`, '', 'Task failed.', `Origin: <adhoc '${M}' task>`, '', info, '', '<<< caused by >>>', '', m, 'Origin: <CLI option \'-m\'>', '', M, ''); }
          out.push(...`${h} | FAILED! => ${JSON4({ changed: false, msg: 'Task failed: ' + m })}`.split('\n'));
          A.res.push({ h, st: 'failed', msg: m }); A.bad = 'module'; code = 2;
          continue;
        }
        if (!S.m[h]) { const m = NOHOST(h); err(m); out.push(...`${h} | UNREACHABLE! => ${JSON4({ changed: false, msg: 'Task failed: ' + m, unreachable: true })}`.split('\n')); A.res.push({ h, st: 'unreachable', msg: m }); code = 4; continue; }
        const R = { S, h, diff: [], touch: [], later: [] }, before = clone(S.m[h]);
        let d;
        try {
          const b = {};
          for (const k of Object.keys(args)) { try { b[k] = X.render(args[k], ctx); } catch (e) { if (e instanceof Fail) e.key = k; throw e; } }
          if (M === 'debug' && args.var) { const z = X.evaluate(args.var, ctx); if (X.isU(z)) unsure('debug var'); b.$val = z; }
          if (o.diff) unsure('--diff');
          d = MOD[M](b, { root: !!o.become, check: o.check, ctx }, R);
          if (M === 'stat' && d.stat.exists) A.opaque = true;
        } catch (e) {
          if (!(e instanceof Fail)) throw e;
          const m2 = `Error while resolving value for '${e.key}': ${e.message}`, m1 = `Finalization of task args for 'ansible.builtin.${M}' failed`;
          if (!seen.has(m2)) { seen.add(m2); out.push(`[ERROR]: Task failed: ${m1}: ${m2}`, '', 'Task failed.', `Origin: <adhoc '${M}' task>`, '', info, '', '<<< caused by >>>', '', m1 + '.', 'Origin: <CLI option \'-m\'>', '', M, '', '<<< caused by >>>', '', m2, 'Origin: <CLI option \'-a\'>', '', args[e.key], ''); }
          out.push(...`${h} | FAILED! => ${JSON4({ changed: false, msg: `Task failed: ${m1}: ${m2}` })}`.split('\n'));
          A.res.push({ h, st: 'failed', undef: e.message, msg: m2 }); code = 2;
          continue;
        }
        const res = Object.fromEntries(Object.entries(d).filter(([k]) => k[0] !== '$')), st = d.$fail !== undefined ? 'failed' : d.$skip ? 'skipped' : d.changed ? 'changed' : 'ok', W = { ok: 'SUCCESS', changed: 'CHANGED', failed: 'FAILED', skipped: 'SKIPPED' }[st];
        if (M === 'debug') delete res.changed;
        if (d.$long && !o.check) A.opaque = true;
        if (d.$fail !== undefined) err('Module failed: ' + d.$fail);
        if (st === 'failed') code = 2;
        if (d.$skip) unsure('--check');
        if (raw) out.push(...`${h} | ${W} | rc=${d.rc} >>\n${st === 'failed' ? [d.stdout, d.stderr].join('') + (d.$text || d.$fail) : d.stdout + (d.$why ? d.msg : '')}`.split('\n')); else out.push(...`${h} | ${st === 'failed' ? 'FAILED!' : W} => ${JSON4(st === 'failed' ? { changed: false, msg: d.$fail, ...res } : M === 'debug' ? res : { changed: !!d.changed, ...res })}`.split('\n'));
        A.res.push({ h, st, data: d, touch: R.touch, args, before: before.fs, why: R.why || d.$why, wait: R.wait, pk: R.pk });
      }
      A.looks = E.looks; A.code = code; A.text = out;
      return ok(out, code);
    }
    if (name === 'ansible-inventory') {
      const o = flags(a, { ...COMMON, '--graph': '!graph', '--vars': '!vars', '--host': 'host', '--list': '!list' }), I = inventory(S, o.inv || cfg.inventory), A = act({ k: 'inv', I, graph: o.graph, vars: o.vars, host: o.host, list: o.list });
      if (o.host) { if (!I.hosts[o.host]) unsure('--host'); const L = hostLayers(S, I, o.host); A.layers = L; A.v = flat(L); return ok(JSON4(A.v).split('\n')); }
      if (o.graph) {
        const out = [], V = v => Object.keys(v).sort().map(k => `{${k} = ${text(v[k])}}`), walk = (g, d) => {
          const pad = '  ' + '|  '.repeat(d);
          I.groups[g].kids.forEach(k => { out.push(`${pad}|--@${k}:`); walk(k, d + 1); });
          I.groups[g].hosts.forEach(h => { out.push(`${pad}|--${h}`); if (o.vars) V(flat(hostLayers(S, I, h))).forEach(x => out.push(`${pad}|  |--${x}`)); });
          if (o.vars) V(flat([{ vars: I.groups[g].vars }])).forEach(x => out.push(`${pad}|--${x}`));
        };
        if (o.vars && Object.keys(S.files).some(f => /^group_vars/.test(f))) unsure('--vars');
        walk('all', 0);
        return ok(['@all:', ...out]);
      }
      if (o.list) {
        const J = { _meta: { hostvars: Object.fromEntries(Object.keys(I.hosts).map(h => [h, flat(hostLayers(S, I, h))]).filter(([, v]) => Object.keys(v).length)), profile: 'inventory_legacy' } };
        Object.keys(I.groups).forEach(g => { const x = I.groups[g], r = {}; if (x.kids.length) r.children = x.kids; if (x.hosts.length) r.hosts = x.hosts; if (Object.keys(r).length) J[g] = r; });
        return ok(JSON4(J).split('\n'));
      }
      return unsure('inventaire');
    }
    if (name === 'ansible-vault') {
      const verb = a[0], o = flags(a.slice(1), { '--vault-password-file': 'passfile' }), f = o.rest[0], z = (S.vault = S.vault || {})[f];
      if (!o.passfile || S.files[o.passfile] === undefined || S.files[f] === undefined || o.rest.length !== 1) unsure('vault');
      const key = S.files[o.passfile].trim(), A = act({ k: 'vault', verb, f, key: o.passfile }), DEC = 'Decryption failed (no vault secrets were found that could decrypt).', fail = (h, why, path = '') => ok([`[ERROR]: ${h} '${path}${f}': ${why}`, '', `${h} '${path}${f}'.`, '', '<<< caused by >>>', '', why, `Origin: ${DIR}/${f}`], 1);
      if (verb === 'encrypt') { if (z) { A.bad = 'deja'; return ok(['[ERROR]: input is already encrypted'], 1); } const p = S.files[f]; S.vault[f] = { p, k: key }; S.files[f] = ['$ANSIBLE_VAULT;1.1;AES256', ...cipher(S, p)].join('\n') + '\n'; return ok(['Encryption successful']); }
      if (verb === 'view') { if (!z) return unsure('view'); if (z.k !== key) { A.bad = 'clef'; return fail('Failed to view', DEC); } A.clear = z.p; return ok(lines(z.p)); }
      if (verb === 'decrypt') { if (!z) { A.bad = 'clair'; return fail('Failed to decrypt', 'Input is not vault encrypted data.', DIR + '/'); } if (z.k !== key) { A.bad = 'clef'; return fail('Failed to decrypt', DEC, DIR + '/'); } S.files[f] = z.p; delete S.vault[f]; return ok(['Decryption successful']); }
      return unsure('vault ' + verb);
    }
    if (name === 'ansible-config') {
      if (a.join(' ') !== 'dump --only-changed') unsure('config');
      const F = `${DIR}/ansible.cfg`, on = S.files['ansible.cfg'] !== undefined, raw = config(S), L = [['ANSIBLE_NOCOLOR', 'env: ANSIBLE_NOCOLOR', 'True'], ['ANSIBLE_NOCOWS', 'env: ANSIBLE_NOCOWS', 'True'], ['CONFIG_FILE', '', on ? F : 'None'], ['DEPRECATION_WARNINGS', 'env: ANSIBLE_DEPRECATION_WARNINGS', 'False'], ['INVENTORY_UNPARSED_WARNING', 'env: ANSIBLE_INVENTORY_UNPARSED_WARNING', 'False'], ['LOCALHOST_WARNING', 'env: ANSIBLE_LOCALHOST_WARNING', 'False'], ['PAGER', 'env: PAGER', 'cat']];
      const K = { inventory: ['DEFAULT_HOST_LIST', v => `['${DIR}/${v}']`], interpreter_python: ['INTERPRETER_PYTHON', v => v], host_key_checking: ['HOST_KEY_CHECKING', v => v], retry_files_enabled: ['RETRY_FILES_ENABLED', v => v], forks: ['DEFAULT_FORKS', v => v], timeout: ['DEFAULT_TIMEOUT', v => v] };
      Object.entries(raw).forEach(([k, v]) => { const m = K[k] || unsure('réglage ' + k); if (!(k === 'forks' && (env.ANSIBLE_FORKS || v === '5'))) L.push([m[0], F, m[1](v)]); });
      if (env.ANSIBLE_FORKS) L.push(['DEFAULT_FORKS', 'env: ANSIBLE_FORKS', env.ANSIBLE_FORKS]);
      L.sort((x, y) => (x[0] < y[0] ? -1 : 1));
      act({ k: 'config', L: L.map(([n, from, v]) => ({ n, v, from: from.startsWith('env') ? 'env' : from ? 'fichier' : '' })), env: Object.keys(env)[0], on });
      return ok([...L.map(([n, from, v]) => `${n}(${from}) = ${v}`), '', 'GALAXY_SERVERS:']);
    }
    if (name === 'ansible-galaxy' && a[0] === 'collection') {
      S.coll = S.coll || {};
      if (a[1] === 'list') { const N = Object.keys(S.coll); act({ k: 'galaxy', verb: 'list', N }); if (!N.length) unsure('aucune collection'); const w = Math.max(10, ...N.map(n => n.length)); return ok(['', `# ${HOME}/.ansible/collections/ansible_collections`, `${'Collection'.padEnd(w)} Version`, `${'-'.repeat(w)} -------`, ...N.map(n => `${n.padEnd(w)} ${S.coll[n]}`)]); }
      if (a[1] === 'install') { const f = a[2] === '-r' ? S.files[a[3]] : null, N = f ? (X.parse(f).collections || []).map(c => c.name || c) : a.slice(2), had = N.every(n => S.coll[n]); if (!N.length || N.some(n => n !== 'ansible.posix')) unsure('collection'); N.forEach(n => { S.coll[n] = '2.2.2'; }); act({ k: 'galaxy', verb: 'install', N, had, opaque: true }); return ok([]); }
      return unsure('galaxy');
    }
    if (name === 'ansible-doc') { act({ k: 'doc', what: a.filter(x => x[0] !== '-')[0], list: a.includes('-l'), opaque: true }); return ok([]); }
    return unsure(name);
  }
  // Le vrai chiffrement est celui de la leçon ; un autre texte reçoit des chiffres stables de même forme
  function cipher(S, p) {
    const n = Math.max(6, Math.ceil(size(p) / 16) * 32 / 80 + 5 | 0), out = [...(S.seed || [])];
    for (let i = out.length; i < n; i++) out.push((TfSim.sha1(p + i) + TfSim.sha1(i + p)).replace(/[a-f]/g, c => String(c.charCodeAt(0) - 94)).slice(0, 80));
    return out;
  }

  // --- Jouer une ligne de commande sur une copie de l'état ---
  function run(cmd, state) {
    const S = clone(state), acts = [], E = { S, h: POSTE, root: false, acts, code: 0 };
    try {
      const r = shell(E, cmd.replace(/^cd [^&;]+&& /, '')), o = r.err && r.out ? r.err + r.out : r.err || r.out, L = trim(lines(o));
      return { state: S, out: L, code: r.code, acts, sure: true, exact: !acts.some(a => a.opaque) };
    } catch (e) {
      if (!(e instanceof Unsure)) throw e;
      return { state: clone(state), out: [], code: 0, acts: [], sure: false, exact: false, why: e.message };
    }
  }
  const trim = L => { let a = L.map(l => l.trimEnd()); while (a.length && !a[0]) a = a.slice(1); while (a.length && !a[a.length - 1]) a = a.slice(0, -1); return a; };

  return { run, clone, get, inventory, members, groupsOf, pattern, hostLayers, flat, playbook, config, short, tree, lines, unified, moved, MACHINES, POSTE, DIR, folder, X };
})();
