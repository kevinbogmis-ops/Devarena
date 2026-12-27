// ==========================================================================
// DEVARENA - PETIT TERRAFORM (scènes vivantes)
// Il lit vraiment les fichiers .tf de la leçon, les compare à l'état et à la réalité, et en déduit le plan.
// Il ne connaît que ce que les leçons utilisent : fichiers locaux, valeurs aléatoires, terraform_data.
// Le reste lève `Unsure` : la page garde alors la vraie sortie de la leçon, et ne propose pas l'essai.
//
// L'état d'une étape : {
//   files: { 'main.tf': texte },            le code du projet
//   real:  { 'bonjour.txt': { c, by } },    ce qui existe vraiment (by : 'tf', 'cmd' ou 'autre')
//   tf:    { default: { serial, res: [{ a, type, name, key, mod, v, deps }], outs } }, ws, where: chemin de l'état
//   got:   { local: '2.9.1' }, mods: ['readme'], backend: ''    ce que « init » a installé
//   seed:  { 'random_pet.nom': ['happy-sloth'] }                les tirages au sort de la vraie leçon
//   plan:  { file, opt, serial, files }     un plan enregistré
// }
// run(cmd, état) → { state, out, code, acts, sure, exact } ; acts raconte ce qui s'est passé, pour les films.
// Dépend de scene-tf-hcl.js.
// ==========================================================================

const TfSim = (() => {
  const H = TfHcl, { UNK, Unsure, known } = H;
  const clone = v => JSON.parse(JSON.stringify(v));
  const VERSION = '1.17.3', CATALOG = { local: '2.9.1', random: '3.9.1' };
  const unsure = m => { throw new Unsure(m); };

  // --- Empreinte d'un contenu : c'est l'identifiant que le provider « local » donne à un fichier ---
  function sha1(text) {
    const b = [...new TextEncoder().encode(text)], n = b.length * 8, w = new Array(80), rot = (x, k) => (x << k | x >>> 32 - k) >>> 0;
    b.push(128);
    while (b.length % 64 !== 56) b.push(0);
    for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : n >>> i * 8 & 255);
    let h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
    for (let o = 0; o < b.length; o += 64) {
      for (let i = 0; i < 80; i++) w[i] = i < 16 ? (b[o + i * 4] << 24 | b[o + i * 4 + 1] << 16 | b[o + i * 4 + 2] << 8 | b[o + i * 4 + 3]) >>> 0 : rot(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
      let [x, y, z, t, e] = h;
      for (let i = 0; i < 80; i++) {
        const [f, k] = i < 20 ? [y & z | ~y & t, 0x5a827999] : i < 40 ? [y ^ z ^ t, 0x6ed9eba1] : i < 60 ? [y & z | y & t | z & t, 0x8f1bbcdc] : [y ^ z ^ t, 0xca62c1d6];
        [x, y, z, t, e] = [(rot(x, 5) + f + e + k + w[i]) % 4294967296, x, rot(y, 30), z, t];
      }
      h = [x, y, z, t, e].map((v, i) => (v + h[i]) % 4294967296);
    }
    return h.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }

  // --- Les types de ressources des leçons ---
  // args : arguments, calc : valeurs calculées, soft : modifiable sans tout recréer, hide : masqué à l'affichage
  const TYPES = {
    local_file: { args: ['content', 'filename'], calc: ['id'], pad: 20, more: 9 },
    local_sensitive_file: { args: ['content', 'filename'], calc: ['id'], hide: ['content'], pad: 20, more: 9 },
    random_pet: { args: ['length', 'separator', 'prefix'], calc: ['id'], def: { length: 2, separator: '-' } },
    random_id: { args: ['byte_length', 'prefix'], calc: ['b64_std', 'b64_url', 'dec', 'hex', 'id'] },
    random_password: { args: ['length', 'special', 'upper', 'lower', 'numeric'], calc: ['id', 'result'], def: { special: true }, hide: ['result'] },
    terraform_data: { args: ['input', 'triggers_replace'], calc: ['id', 'output'], soft: ['input'] }
  };
  const providerOf = type => ({ local: 'local', random: 'random' }[type.split('_')[0]] || (type === 'terraform_data' ? null : unsure('type ' + type)));
  const PETS = ['calm-otter', 'brave-heron', 'quick-lynx', 'merry-finch', 'sunny-badger'], CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  // Le tirage : celui de la vraie leçon tant qu'il y en a, puis une suite fixe
  function draw(S, a, type, v) {
    const n = (S.drawn = S.drawn || {})[a] || 0, seeds = (S.seed || {})[a] || [];
    S.drawn[a] = n + 1;
    if (n < seeds.length) return seeds[n];
    const h = sha1(a + n);
    if (type === 'random_pet') return PETS[parseInt(h.slice(0, 4), 16) % PETS.length];
    if (type === 'random_id') return h.slice(0, v.byte_length * 2);
    if (type === 'random_password') return Array.from({ length: v.length }, (_, i) => CHARS[parseInt(sha1(h + i).slice(0, 4), 16) % CHARS.length]).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
  }
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function idOf(hex) { // random_id : les mêmes octets, écrits de plusieurs façons
    let bits = '', s = '';
    for (const c of hex) bits += parseInt(c, 16).toString(2).padStart(4, '0');
    for (let i = 0; i < bits.length; i += 6) s += B64[parseInt(bits.slice(i, i + 6).padEnd(6, '0'), 2)];
    const dec = String(parseInt(hex, 16));
    return { b64_std: s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4), b64_url: s, dec, hex, id: s };
  }
  const hexOf = id => { let bits = ''; for (const c of id) { const k = B64.indexOf(c); if (k < 0) unsure('identifiant'); bits += k.toString(2).padStart(6, '0'); } return (bits.slice(0, Math.floor(bits.length / 8) * 8).match(/.{4}/g) || []).map(b => parseInt(b, 2).toString(16)).join(''); };
  function computed(S, a, type, v) {
    if (/^local_/.test(type)) return { id: sha1(v.content) };
    if (type === 'random_id') return idOf(draw(S, a, type, v));
    if (type === 'random_password') return { id: 'none', result: draw(S, a, type, v) };
    if (type === 'terraform_data') return { id: draw(S, a, type, v), output: v.input === undefined ? null : v.input };
    return { id: draw(S, a, type, v) };
  }

  // --- La configuration d'un dossier ---
  const dirOf = f => (f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '');
  function blocks(files, dir) {
    const out = [];
    Object.keys(files).filter(f => /\.tf$/.test(f) && dirOf(f) === dir).sort().forEach(f => { const B = H.parse(files[f], f).body(); B.attrs.length && unsure('argument hors bloc'); out.push(...B.blocks); });
    return out;
  }
  const attr = (b, n) => { const a = b.attrs.find(x => x.n === n); return a && a.e; };
  const byType = (bs, t) => bs.filter(b => b.type === t);
  function requires(files) {
    const req = {}, all = Object.keys(files).filter(f => /\.tf$/.test(f)).map(dirOf);
    [...new Set(all)].forEach(d => blocks(files, d).forEach(b => {
      if (b.type === 'terraform') byType(b.blocks, 'required_providers').forEach(r => r.attrs.forEach(a => { const v = H.ev(a.e, { ref: () => unsure('version') }); req[a.n] = { source: v.source, version: v.version }; }));
      if (b.type === 'resource' || b.type === 'data') { const p = providerOf(b.labels[0]); if (p && !req[p]) req[p] = { source: 'hashicorp/' + p }; }
    }));
    return req;
  }
  const nice = v => v.split(',').map(x => { const m = /^\s*(~>|>=|<=|=|<|>)?\s*([\d.]+)/.exec(x) || unsure('version'); return [m[1] || '=', m[2]]; });
  const constraint = v => nice(v).map(([o, n]) => (o === '~>' ? `~> ${n}` : `${o === '=' ? '' : o + ' '}${n.split('.').concat('0', '0').slice(0, 3).join('.')}`)).join(', ');
  const num = v => v.split('.').concat('0', '0').slice(0, 3).reduce((a, x) => a * 1000 + Number(x), 0);
  const fits = (v, c) => !c || nice(c).every(([o, n]) => { const a = num(v), b = num(n), up = n.split('.').slice(0, -1); up[up.length - 1]++; return { '~>': () => a >= b && a < num(up.join('.')), '>=': () => a >= b, '<=': () => a <= b, '=': () => a === b, '<': () => a < b, '>': () => a > b }[o](); });

  // Un message d'erreur, dans son cadre
  const srcLine = (files, f, n) => files[f].split('\n')[n - 1];
  const where = (files, b, n = b.line) => `  on ${b.file} line ${n}${b.type === 'variable' ? '' : `, in ${b.type} ${b.labels.map(x => `"${x}"`).join(' ')}`}:\n   ${n}: ${srcLine(files, b.file, n)}`;
  class Fault extends Error { constructor(title, body, info = {}) { super(title); this.title = title; this.body = body; Object.assign(this, info); } }
  const frame = (kind, title, body) => ['╷', ...`${kind}: ${title}\n${body ? '\n' + body : ''}`.trimEnd().split('\n').map(l => ('│ ' + l).trimEnd()), '╵'];

  // --- Les variables d'entrée ---
  function typeName(e) { return e ? e.k === 'ref' ? e.n : e.k === 'call' ? e.n : 'any' : 'any'; }
  function convert(v, t, name, flag, files, b) {
    const k = typeName(t);
    const bad = what => { throw new Fault('Invalid value for input variable', `${where(files, b)}\n\nUnsuitable value for var.${name} ${flag ? `set using -var="${name}=..."` : 'set'}: ${what} is required.`, { variable: name, value: v, why: 'type', block: b }); };
    if (k === 'any' || v === null) return v;
    if (k === 'string') return typeof v === 'object' ? bad('string') : String(v);
    if (k === 'number') return typeof v !== 'object' && String(v).trim() && Number.isFinite(Number(v)) ? Number(v) : bad('a number');
    if (k === 'bool') return /^(true|false)$/.test(v) ? String(v) === 'true' : bad('a bool');
    if (typeof v === 'string') v = H.ev(H.parse(v).expr(), { ref: () => unsure('valeur') });
    if (k === 'list' || k === 'set') { if (!Array.isArray(v)) bad(`${k} of string`); return k === 'set' ? H.FN.toset(v) : H.FN.tolist(v); }
    return v;
  }

  // ------------------------------------------------------------------------
  // Le plan. opt : { vars, env, destroy, refreshOnly, replace: [], target: [] }
  // real(res) : pendant un apply, crée vraiment la ressource et rend ses valeurs
  // ------------------------------------------------------------------------
  const addr = (M, type, name, key) => `${M.pre}${type}.${name}${key === undefined ? '' : `[${JSON.stringify(key)}]`}`;
  const byAddr = (x, y) => { const m = r => (/^module\./.test(r.a) ? 1 : 0); return m(x) - m(y) || (x.a < y.a ? -1 : 1); };
  const cell = S => S.tf[S.ws] || (S.tf[S.ws] = { serial: 0, res: [], outs: {} });

  function engine(S, opt, live) {
    const files = S.files, E = { S, opt, res: new Map(), datas: [], used: {}, warns: [], order: [], moves: [], vals: {} };
    // Ce qu'on relit d'abord : chaque ressource de l'état existe-t-elle encore, telle quelle ?
    E.prior = clone(cell(S).res);
    E.refresh = E.prior.map(r => {
      const file = /^local_/.test(r.type), now = file && S.real[r.v.filename], ok = !file || !!now && sha1(now.c) === r.v.id;
      return { a: r.a, id: r.v.id, file: file ? r.v.filename : null, ok, gone: file && !now, type: r.type };
    });
    E.lost = E.prior.filter(r => !E.refresh.find(x => x.a === r.a).ok);
    E.prior = E.prior.filter(r => !E.lost.includes(r));

    const root = { dir: '', pre: '', args: null, path: '.' };
    const load = M => { if (!M.bs) M.bs = blocks(files, M.dir); return M.bs; };
    // Les noms cités existent-ils ?
    E.verify = M => {
      load(M).forEach(b => {
        const scan = (q, own) => { q.attrs.forEach(a => { if (own && q === b && a.n === 'type' && b.type === 'variable') return; H.refs(a.e).forEach(r => check(r, a)); }); q.blocks.forEach(x => scan(x, false)); };
        const check = ({ path: p, line }, a) => {
          const at = a.line + (line || 1) - 1, full = where(files, { ...b }, a.line), n = p[1];
          if (b.type === 'variable' && !p[1]) return;
          if (p[0] === 'var' && !byType(M.bs, 'variable').some(v => v.labels[0] === n)) throw new Fault('Reference to undeclared input variable', `${full}\n\nAn input variable with the name "${n}" has not been declared. This variable can be declared with a variable "${n}" {} block.`, { missing: 'var.' + n, line: at, block: b });
          if (p[0] === 'local' && !byType(M.bs, 'locals').some(l => l.attrs.some(x => x.n === n))) throw new Fault('Reference to undeclared local value', `${full}\n\nA local value with the name "${n}" has not been declared.`, { missing: 'local.' + n, block: b });
          if (TYPES[p[0]] && !byType(M.bs, 'resource').some(r => r.labels[0] === p[0] && r.labels[1] === n)) throw new Fault('Reference to undeclared resource', `${full}\n\nA managed resource "${p[0]}" "${n}" has not been declared in the ${M.pre ? 'module' : 'root module'}.`, { missing: `${p[0]}.${n}`, block: b });
        };
        if (b.type === 'resource') { const T = TYPES[b.labels[0]] || unsure('type'); b.attrs.forEach(a => { if (![...T.args, 'count', 'for_each', 'depends_on', 'provider'].includes(a.n)) throw new Fault('Unsupported argument', `${where(files, b, a.line)}\n\nAn argument named "${a.n}" is not expected here.`, { missing: a.n, block: b }); }); }
        if (b.type !== 'moved' && b.type !== 'import') scan(b, true);
      });
      byType(M.bs, 'module').forEach(b => E.verify(sub(M, b.labels[0])));
    };

    const rawVars = (() => {
      const tfvars = files['terraform.tfvars'] ? Object.fromEntries(H.parse(files['terraform.tfvars'], 'terraform.tfvars').body().attrs.map(a => [a.n, H.ev(a.e, { ref: () => unsure('tfvars') })])) : {};
      return n => (n in (opt.vars || {}) ? [opt.vars[n], '-var'] : n in tfvars ? [tfvars[n], 'terraform.tfvars'] : n in (opt.env || {}) ? [opt.env[n], 'TF_VAR_' + n] : null);
    })();
    function variable(M, n, C) {
      const b = byType(load(M), 'variable').find(v => v.labels[0] === n) || unsure('variable ' + n), key = M.pre + n;
      if (attr(b, 'sensitive')) C.hot = (C.up || C).hot = true;
      if (key in E.used) return E.used[key].v;
      const given = M.args ? (n in M.args ? [M.args[n], 'module'] : null) : rawVars(n), def = attr(b, 'default');
      if (!given && !def) throw new Fault('No value for required variable', `${where(files, b)}\n\nThe root module input variable "${n}" is not set, and has no default value. Use a -var or -var-file command line argument to provide a value for this variable.`, { variable: n, why: 'absente', block: b });
      const v = convert(given ? given[0] : H.ev(def, { ref: () => unsure('default') }), attr(b, 'type'), n, given && given[1] === '-var', files, b);
      E.used[key] = { v, from: given ? given[1] : 'default', hot: !!attr(b, 'sensitive') };
      byType(b.blocks, 'validation').forEach(q => {
        const D = ctx(M);
        if (H.ev(attr(q, 'condition'), D) === false) throw new Fault('Invalid value for variable', `${where(files, b)}\n    ├────────────────\n    │ var.${n} is ${JSON.stringify(v)}\n\n${H.ev(attr(q, 'error_message'), D)}\n\nThis was checked by the validation rule at ${b.file}:${q.line},${q.col}-${q.col + q.len}.`, { variable: n, value: v, why: 'validation', msg: H.ev(attr(q, 'error_message'), D), block: b });
      });
      return v;
    }
    const ctx = (M, vars = {}, more = {}) => ({ M, vars, file: f => files[f.replace(/^\.\//, '')] ?? unsure('fichier ' + f), ref: (p, C, pick) => ref(M, p, C, pick), ...more });
    E.ctx = () => ctx(root);
    function ref(M, p, C, pick) {
      const [k, n, ...rest] = p, go = (v, r = rest) => r.reduce(pick, v);
      if (k === 'var') return go(variable(M, n, C));
      if (k === 'local') { const a = byType(load(M), 'locals').flatMap(b => b.attrs).find(x => x.n === n) || unsure('local'); return go(H.ev(a.e, { ...C, vars: {}, up: C.up || C })); }
      if (k === 'path') return n === 'module' ? M.path : '.';
      if (k === 'terraform' && n === 'workspace') return S.ws;
      if (k === 'module') { const c = sub(M, n), o = byType(load(c), 'output').find(b => b.labels[0] === rest[0]) || unsure('sortie'); return go(H.ev(attr(o, 'value'), ctx(c)), rest.slice(1)); }
      if (k === 'data') return go(data(M, n, rest[0]), rest.slice(1));
      if (k === 'output') { const o = byType(load(root), 'output').find(b => b.labels[0] === n) || unsure('sortie'); return H.ev(attr(o, 'value'), ctx(root)); }
      if (!TYPES[k]) return unsure(k);
      const R = resource(M, k, n), hide = TYPES[k].hide || [];
      if (hide.includes(rest[rest.length - 1])) C.hot = (C.up || C).hot = true;
      return go(R.many === 'count' ? R.inst.map(i => i.now) : R.many ? Object.fromEntries(R.inst.map(i => [i.key, i.now])) : R.inst[0].now);
    }
    function data(M, type, n) {
      const a = `${M.pre}data.${type}.${n}`, old = E.datas.find(d => d.a === a);
      if (old) return old.v;
      if (type !== 'local_file') unsure('data');
      const b = byType(load(M), 'data').find(x => x.labels[0] === type && x.labels[1] === n) || unsure('data'), f = H.ev(attr(b, 'filename'), ctx(M)), r = S.real[f];
      if (!r) throw new Fault('Read local file data source error', `  with ${a},\n${where(files, b)}\n\nThe file at given path cannot be read.\n\n+Original Error: open ${f}: no such file or directory`, { block: b, data: a, file: f });
      const v = { content: r.c, filename: f, id: sha1(r.c) };
      E.datas.push({ a, file: f, v });
      return v;
    }
    function sub(M, n) {
      M.subs = M.subs || {};
      if (M.subs[n]) return M.subs[n];
      const b = byType(load(M), 'module').find(x => x.labels[0] === n) || unsure('module'), dir = H.ev(attr(b, 'source'), {}).replace(/^\.\//, '');
      if (!Object.keys(files).some(f => dirOf(f) === dir)) unsure('module absent');
      const c = M.subs[n] = { dir, pre: `${M.pre}module.${n}.`, name: n, path: dir, args: {} };
      b.attrs.filter(a => a.n !== 'source' && a.n !== 'version').forEach(a => { c.args[a.n] = H.ev(a.e, ctx(M)); });
      return c;
    }

    // Une ressource : ses exemplaires, comparés à ce que l'état connaît
    const busy = new Set();
    function resource(M, type, name) {
      const id = `${M.pre}${type}.${name}`;
      if (E.res.has(id)) return E.res.get(id);
      if (busy.has(id)) unsure('boucle');
      busy.add(id);
      const b = byType(load(M), 'resource').find(r => r.labels[0] === type && r.labels[1] === name) || unsure('ressource ' + id), T = TYPES[type] || unsure(type);
      const deps = [...new Set(H.refs([b.attrs.map(a => a.e), b.blocks.map(x => [x.attrs.map(a => a.e), x.blocks.map(y => y.attrs.map(a => a.e))])]).filter(r => TYPES[r.path[0]] && r.path[1] !== name).map(r => `${M.pre}${r.path[0]}.${r.path[1]}`))];
      deps.forEach(d => { const [t, n] = d.slice(M.pre.length).split('.'); resource(M, t, n); });
      const cnt = attr(b, 'count'), each = attr(b, 'for_each'), R = { id, b, M, many: cnt ? 'count' : each ? 'each' : '', deps, inst: [] };
      let keys = [[undefined, {}]];
      if (cnt) keys = Array.from({ length: H.ev(cnt, ctx(M)) }, (_, i) => [i, { count: { index: i } }]);
      if (each) { const v = H.ev(each, ctx(M)); if (!known(v)) unsure('for_each'); keys = (Array.isArray(v) ? v.map(k => [k, k]) : Object.keys(v).sort().map(k => [k, v[k]])).map(([k, val]) => [k, { each: { key: k, value: val } }]); }
      const life = byType(b.blocks, 'lifecycle')[0], ignore = life && attr(life, 'ignore_changes') ? (attr(life, 'ignore_changes').items || []).map(x => x.n) : [], flag = n => !!(life && attr(life, n) && H.ev(attr(life, n), {}));
      keys.forEach(([key, vars]) => {
        const a = addr(M, type, name, key), v = { ...(T.def || {}) }, hot = [...(T.hide || [])];
        const D = ctx(M, vars);
        if (opt.target && opt.target.length && !want(id, a)) { const p = E.prior.find(x => x.a === a); R.inst.push({ a, key, now: p ? p.v : new Proxy({}, { get: () => UNK, has: () => true }), skip: true, was: p }); return; }
        (life ? byType(life.blocks, 'precondition') : []).forEach(q => {
          if (H.ev(attr(q, 'condition'), D) !== false) return;
          const ln = q.attrs.find(x => x.n === 'condition').line, vs = H.refs(attr(q, 'condition')).filter(r => r.path[0] === 'var').map(r => `var.${r.path[1]} is ${JSON.stringify(variable(M, r.path[1], {}))}`);
          E.bad = E.bad || new Fault('Resource precondition failed', `${where(files, b, ln)}\n    ├────────────────\n${vs.map(x => '    │ ' + x).join('\n')}\n\n${H.ev(attr(q, 'error_message'), D)}`, { why: 'precondition', a, msg: H.ev(attr(q, 'error_message'), D), block: b });
        });
        if (E.bad && E.bad.a === a) { R.inst.push({ a, key, now: new Proxy({}, { get: () => UNK, has: () => true }), skip: true }); return; }
        T.args.forEach(n => { const e = attr(b, n); if (!e) return; const C = ctx(M, vars); v[n] = H.ev(e, C); if (C.hot && !hot.includes(n)) hot.push(n); });
        if (type === 'local_file' || type === 'local_sensitive_file') { if (v.content !== UNK) v.content = String(v.content); }
        const p = E.prior.find(x => x.a === a), I = { a, key, type, name, mod: M.name || '', b, hot, was: p, cfg: v, prevent: flag('prevent_destroy'), cbd: flag('create_before_destroy'), prov: byType(b.blocks, 'provisioner') };
        if (p) {
          ignore.forEach(n => { v[n] = p.v[n]; });
          const diff = T.args.filter(n => JSON.stringify(v[n] === UNK ? '\0' : v[n] ?? null) !== JSON.stringify(p.v[n] ?? null)), force = (opt.replace || []).includes(a);
          I.diff = diff;
          I.act = force ? 'replace' : !diff.length ? 'noop' : diff.some(n => !(T.soft || []).includes(n)) ? 'replace' : 'update';
          I.asked = force;
        } else { I.act = 'create'; I.diff = T.args.filter(n => v[n] !== undefined); }
        // Un déplacement ou un import ne crée rien
        const imp = E.imports && E.imports.find(x => x.a === a);
        if (imp && !p) { I.act = 'import'; I.was = { a, v: imp.v }; I.now = imp.v; } else if (I.act === 'noop') I.now = p.v; else if (live) I.now = live(I, deps); else {
          const keep = I.act === 'update' ? Object.fromEntries(T.calc.map(n => [n, n === 'output' ? UNK : p.v[n]])) : Object.fromEntries(T.calc.map(n => [n, UNK]));
          if (type === 'terraform_data' && v.input === undefined) keep.output = null;
          I.now = { ...v, ...keep };
        }
        I.now = Object.assign({}, I.now);
        R.inst.push(I);
        E.order.push(I);
      });
      R.inst.forEach(i => { i.deps = deps; });
      busy.delete(id);
      E.res.set(id, R);
      return R;
    }
    // -target : la ressource, et ce dont elle dépend
    let wanted = null;
    function want(id, a) {
      if (!wanted) { wanted = new Set(opt.target); const more = t => { const n = t.replace(/\[.*/, '').split('.'); byType(load(root), 'resource').filter(b => b.labels[0] === n[0] && b.labels[1] === n[1]).forEach(b => H.refs(b.attrs.map(x => x.e)).filter(r => TYPES[r.path[0]]).forEach(r => { const d = `${r.path[0]}.${r.path[1]}`; if (!wanted.has(d)) { wanted.add(d); more(d); } })); }; [...wanted].forEach(more); }
      return wanted.has(id) || wanted.has(a);
    }

    E.build = () => {
      load(root);
      E.verify(root);
      byType(root.bs, 'variable').forEach(b => variable(root, b.labels[0], {}));
      byType(root.bs, 'moved').forEach(b => {
        const name = n => { const e = attr(b, n); return H.refs(e)[0].path.join('.'); }, from = name('from'), to = name('to');
        const r = E.prior.find(x => x.a === from);
        if (r && !E.prior.some(x => x.a === to)) { r.was = from; r.a = to; [r.type, r.name] = to.split('.'); E.moves.push({ from, to, file: r.v.filename }); }
      });
      E.imports = byType(root.bs, 'import').map(b => { const a = H.refs(attr(b, 'to'))[0].path.join('.'), id = H.ev(attr(b, 'id'), {}); return { a, id, v: imported(a.split('.')[0], id) }; });
      const walk = M => { load(M).forEach(b => { if (b.type === 'resource') resource(M, ...b.labels); if (b.type === 'data') data(M, ...b.labels); if (b.type === 'module') walk(sub(M, b.labels[0])); }); };
      if (!opt.destroy) walk(root);
      // Ce que l'état connaît et que le code ne décrit plus
      E.gone = E.prior.filter(r => opt.destroy || !E.order.some(i => i.a === r.a) && ![...E.res.values()].some(R => R.inst.some(i => i.a === r.a))).map(r => {
        const R = E.res.get(r.a.replace(/\[.*\]$/, '')), k = /\[(.*)\]$/.exec(r.a);
        return { a: r.a, type: r.type, name: r.name, key: r.key, mod: r.mod, was: r, act: 'delete', hot: TYPES[r.type].hide || [], deps: r.deps || [], why: opt.destroy ? '' : R && k ? R.many === 'count' ? `index [${k[1]}] is out of range for count` : `key [${k[1]}] is not in for_each map` : `${r.a} is not in configuration` };
      }).filter(r => !(opt.target && opt.target.length) || opt.target.includes(r.a));
      const kept = [...E.order.filter(i => i.act !== 'noop' || E.moves.some(m => m.to === i.a)), ...E.gone].sort(byAddr);
      const keepers = [...E.gone.map(g => { const [t, n] = g.a.replace(/^(module\.\w+\.)*/, '').replace(/\[.*/, '').split('.'), b = byType(root.bs, 'resource').find(x => x.labels[0] === t && x.labels[1] === n), l = b && byType(b.blocks, 'lifecycle')[0]; return l && attr(l, 'prevent_destroy') && H.ev(attr(l, 'prevent_destroy'), {}) ? { a: g.a, b } : null; }), ...E.order.filter(i => i.act === 'replace' && i.prevent)].filter(Boolean);
      if (keepers.length) { const k = keepers[0]; E.bad = E.bad || new Fault('Instance cannot be destroyed', `${where(files, k.b).replace(/, in .*:/, ':')}\n\nResource ${k.a} has lifecycle.prevent_destroy set, but the plan calls for this resource to be destroyed. To avoid this error and continue with the plan, either disable lifecycle.prevent_destroy or reduce the scope of the plan using the -target option.`, { why: 'prevent', a: k.a, block: k.b, keepers: keepers.map(x => x.a) }); }
      E.changes = opt.refreshOnly ? [] : kept;
      // Les sorties
      const old = cell(S).outs || {};
      E.outs = {};
      if (!opt.destroy) byType(root.bs, 'output').forEach(b => { const C = ctx(root); let v; try { v = H.ev(attr(b, 'value'), C); } catch (e) { if (!(opt.target && opt.target.length) || !(e instanceof Unsure)) throw e; return; } if (known(v) && typeof v === 'object') v = clone(v); E.outs[b.labels[0]] = { v, hot: !!attr(b, 'sensitive') }; });
      E.outdiff = [...new Set([...Object.keys(old), ...Object.keys(E.outs)])].sort().map(n => { const a = old[n], b = E.outs[n]; return { n, was: a && a.v, now: b && b.v, hot: (a || b).hot || b && b.hot, act: !a ? '+' : !b ? '-' : known(b.v) && JSON.stringify(a.v) === JSON.stringify(b.v) ? '' : '~' }; }).filter(d => d.act);
      if (opt.refreshOnly) E.outdiff = [];
      // Les vérifications « check » : elles préviennent, sans bloquer
      if (!opt.destroy) byType(root.bs, 'check').forEach(b => byType(b.blocks, 'assert').forEach(q => { const D = ctx(root), r = H.ev(attr(q, 'condition'), D), at = q.attrs.find(x => x.n === 'condition').line; E.checks = (E.checks || []).concat({ name: b.labels[0], ok: r !== false, msg: H.ev(attr(q, 'error_message'), D) }); if (r === false) E.warns.push(['Check block assertion failed', `${where(files, b, at)}\n    ├────────────────\n${H.refs(attr(q, 'condition')).filter(x => x.path[0] === 'var').map(x => `    │ var.${x.path[1]} is ${JSON.stringify(variable(root, x.path[1], {}))}`).join('\n')}\n\n${H.ev(attr(q, 'error_message'), D)}`]); }));
      if (opt.target && opt.target.length) E.warns.unshift(['Resource targeting is in effect', 'You are creating a plan with the -target option, which means that the result of this plan may not represent all of the changes requested by the current configuration.\n\nThe -target option is not for routine use, and is provided only for exceptional situations such as recovering from errors or mistakes, or when Terraform specifically suggests to use it as part of an error message.']);
      const n = t => E.changes.filter(c => t.includes(c.act)).length;
      E.sum = { add: n(['create', 'replace']), change: n(['update']), kill: n(['delete', 'replace']), imp: n(['import']) };
      E.empty = !E.changes.length && !E.outdiff.length;
      if (E.bad) { E.bad.part = planText(E, { trouble: 1 }); E.bad.refresh = E.refresh; throw E.bad; }
      return E;
    };
    return E;
  }
  function imported(type, id) {
    if (type !== 'random_id') unsure('import');
    const hex = hexOf(id);
    return { byte_length: hex.length / 2, ...idOf(hex) };
  }

  // --- L'affichage d'un plan ---
  const DESC = { create: '  + create', delete: '  - destroy', update: '  ~ update in-place', replace: '-/+ destroy and then create replacement', cbd: '+/- create replacement and then destroy' };
  // Une collection dans un plan : chaque ligne porte son signe. ind = colonne de la valeur
  const box = v => v && typeof v === 'object', pads = n => ' '.repeat(n);
  function tree(v, ind, m) {
    if (!box(v)) return H.show(v);
    if (Array.isArray(v)) return v.length ? `[\n${v.map(x => `${pads(ind + 2)}${m} ${tree(x, ind + 4, m)},\n`).join('')}${pads(ind)}]` : '[]';
    const k = Object.keys(v).sort(), w = Math.max(0, ...k.map(x => x.length));
    return k.length ? `{\n${k.map(x => `${pads(ind + 2)}${m} ${x.padEnd(w)} = ${tree(v[x], ind + 4, m)}\n`).join('')}${pads(ind)}}` : '{}';
  }
  // Plus longue suite commune : [signe, élément] dans l'ordre
  function align(a, b, eq) {
    const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = eq(a[i], b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const R = [];
    for (let i = 0, j = 0; i < a.length || j < b.length;) if (i < a.length && j < b.length && eq(a[i], b[j])) { R.push([' ', a[i]]); i++; j++; } else if (i < a.length && (j >= b.length || L[i + 1][j] >= L[i][j + 1])) R.push(['-', a[i++]]); else R.push(['+', b[j++]]);
    return R;
  }
  const less = (n, what) => `# (${n} unchanged ${what}${n > 1 ? 's' : ''} hidden)`;
  function delta(a, b, ind) {
    if (!box(a) || !box(b) || Array.isArray(a) !== Array.isArray(b)) return `${tree(a, ind, '-')} -> ${tree(b, ind, '+')}`;
    const eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    if (!Array.isArray(a)) {
      const k = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort(), w = Math.max(...k.map(x => x.length)), same = k.filter(x => x in a && x in b && eq(a[x], b[x]));
      const rows = k.filter(x => !same.includes(x)).map(x => `${pads(ind + 2)}${!(x in a) ? '+' : !(x in b) ? '-' : '~'} ${x.padEnd(w)} = ${!(x in a) ? tree(b[x], ind + 4, '+') : !(x in b) ? tree(a[x], ind + 4, '-') : delta(a[x], b[x], ind + 4)}`);
      return `{\n${[...rows, ...(same.length ? [pads(ind + 4) + less(same.length, 'attribute')] : [])].join('\n')}\n${pads(ind)}}`;
    }
    // On ne garde qu'un élément inchangé de chaque côté d'un changement
    const R = align(a, b, eq);
    const show = R.map((r, i) => r[0] !== ' ' || !!R[i + 1] && R[i + 1][0] !== ' ' || !!R[i - 1] && R[i - 1][0] !== ' '), out = [];
    for (let i = 0; i < R.length;) if (show[i]) { out.push(`${pads(ind + 2)}${R[i][0]} ${tree(R[i][1], ind + 4, R[i][0])},`); i++; } else { let n = 0; while (i < R.length && !show[i]) { n++; i++; } out.push(pads(ind + 4) + less(n, 'element')); }
    return `[\n${out.join('\n')}\n${pads(ind)}]`;
  }
  const json = s => { if (typeof s !== 'string' || !/^[[{]/.test(s)) return null; try { return JSON.parse(s); } catch (e) { return null; } };
  function value(v, hot, m = '+') {
    if (hot) return '(sensitive value)';
    if (v === UNK) return '(known after apply)';
    if (typeof v === 'string' && v.includes('\n')) return `<<-EOT\n${v.replace(/\n$/, '').split('\n').map(l => '            ' + l).join('\n')}\n        EOT`;
    if (json(v)) return `jsonencode(\n${pads(12)}${tree(json(v), 12, m)}\n${pads(8)})`;
    return tree(v, 8, m);
  }
  function resourceText(c) {
    const T = TYPES[c.type], names = [...T.args, ...T.calc].sort(), out = [], pad = T.pad || Math.max(...names.filter(n => (c.now || c.was.v)[n] !== undefined).map(n => n.length));
    const mark = { create: '+', delete: '-', update: '~', replace: c.cbd ? '+/-' : '-/+', noop: ' ', import: ' ' }[c.act], q = c.a;
    const say = { create: 'will be created', delete: 'will be destroyed', update: 'will be updated in-place', replace: c.asked ? 'will be replaced, as requested' : 'must be replaced', import: 'will be imported', noop: '' }[c.act];
    const moved = c.was && c.was.was;
    out.push(c.act === 'noop' && moved ? `  # ${moved} has moved to ${q}` : `  # ${q} ${say}`);
    if (c.why) out.push(`  # (because ${c.why})`);
    out.push(`${mark.padStart(3)} resource "${c.type}" "${c.name}" {`);
    let hidden = 0;
    names.forEach(n => {
      const a = c.was && c.was.v[n], b = c.act === 'delete' ? undefined : c.now[n], hot = c.hot && c.hot.includes(n), k = n.padEnd(pad);
      if (c.act === 'create') { if (b !== undefined && b !== null) out.push(`      + ${k} = ${value(b, hot)}`); return; }
      if (c.act === 'delete') { if (a !== undefined && a !== null) out.push(`      - ${k} = ${value(a, hot, '-')} -> null`); return; }
      const same = b !== UNK && JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
      if (same) { if (n === 'id') out.push(`        ${k} = ${value(a, hot)}`); else if (a !== undefined && a !== null) hidden++; return; }
      const force = c.act === 'replace' && T.args.includes(n) && !(T.soft || []).includes(n) ? ' # forces replacement' : '';
      if (typeof a === 'string' && typeof b === 'string' && (a + b).includes('\n') && !hot) { const L = s => s.replace(/\n$/, '').split('\n'); out.push(`      ~ ${k} = <<-EOT${force}`, ...align(L(a), L(b), (x, y) => x === y).map(([m, l]) => `          ${m} ${l}`), '        EOT'); } else if (json(a) && json(b) && !hot) out.push(`      ~ ${k} = jsonencode(\n          ~ ${delta(json(a), json(b), 12)}${force}\n        )`); else out.push(`      ~ ${k} = ${hot ? '(sensitive value)' : `${value(a)} -> ${value(b)}`}${force}`);
    });
    hidden += T.more ? { replace: 2, noop: 8, update: 8 }[c.act] || 0 : 0;
    if (hidden) out.push(`        # (${hidden} unchanged attribute${hidden > 1 ? 's' : ''} hidden)`);
    out.push('    }');
    return out.join('\n').split('\n');
  }
  function outText(E) { return E.outdiff.length ? ['', 'Changes to Outputs:', ...E.outdiff.flatMap(d => { const w = Math.max(...E.outdiff.map(x => x.n.length)), one = (v, m) => (d.hot ? '(sensitive value)' : v === UNK || !known(v) ? '(known after apply)' : tree(v, 4, m)); return `  ${d.act} ${d.n.padEnd(w)} = ${d.act === '+' ? one(d.now, '+') : d.act === '-' ? `${one(d.was, '-')} -> null` : !d.hot && box(d.was) && box(d.now) && known(d.now) ? delta(d.was, d.now, 4) : `${one(d.was, '-')} -> ${one(d.now, '+')}`}`.split('\n'); })] : []; }
  const warnText = (E, later) => E.warns.filter(w => !later || !/^Check/.test(w[0])).flatMap(w => ['', ...frame('Warning', ...w)]);
  const reads = E => E.datas.flatMap(d => [`${d.a}: Reading...`, `${d.a}: Read complete after 0s [id=${d.v.id}]`]);
  const refreshed = E => { const mv = a => (E.moves.find(m => m.from === a) || { to: a }).to; return [...reads(E), ...E.refresh.map(r => `${mv(r.a)}: Refreshing state... [id=${r.id}]`)]; };
  const NOCHANGE = ['No changes. Your infrastructure matches the configuration.', '', 'Terraform has compared your real infrastructure against your configuration and found no differences, so no changes are needed.'];
  const RULE = '─'.repeat(77);
  const total = E => `Plan: ${E.sum.imp ? `${E.sum.imp} to import, ` : ''}${E.sum.add} to add, ${E.sum.change} to change, ${E.sum.kill} to destroy.`;
  function planText(E, { end = '', saved, trouble, later } = {}) {
    const out = [...(saved ? [] : refreshed(E))];
    if (out.length) out.push('');
    if (E.opt.refreshOnly) {
      if (!E.lost.length) return [...out, 'No changes. Your infrastructure still matches the configuration.', '', 'Terraform has checked that the real remote objects still match the result of your most recent changes, and found no differences.'];
      out.push('Note: Objects have changed outside of Terraform', '', 'Terraform detected the following changes made outside of Terraform since the last "terraform apply" which may have affected this plan:', '');
      E.lost.forEach(r => { const t = resourceText({ a: r.a, act: 'delete', type: r.type, name: r.name, was: r, hot: TYPES[r.type].hide }); t[0] = `  # ${r.a} has been deleted`; out.push(...t, ''); });
      return [...out, 'This is a refresh-only plan, so Terraform will not take any actions to undo these. If you were expecting these changes then you can apply this plan to record the updated values in the Terraform state without changing any remote objects.', ...(end ? ['', RULE, '', 'Note: You didn\'t use the -out option to save this plan, so Terraform can\'t guarantee to take exactly these actions if you run "terraform apply" now.'] : [])];
    }
    if (E.empty && trouble) return out;
    if (E.empty) return [...out, ...(E.opt.destroy ? ['No changes. No objects need to be destroyed.', '', 'Either you have not created any objects yet or the existing objects were already deleted outside of Terraform.'] : NOCHANGE), ...warnText(E, later)];
    if (E.changes.length) {
      const kinds = [...new Set(E.changes.map(c => (c.act === 'replace' && c.cbd ? 'cbd' : c.act)))].filter(k => DESC[k]);
      if (kinds.length) out.push('Terraform used the selected providers to generate the following execution plan. Resource actions are indicated with the following symbols:', ...['create', 'update', 'delete', 'replace', 'cbd'].filter(k => kinds.includes(k)).map(k => DESC[k]), '');
      out.push(trouble ? 'Terraform planned the following actions, but then encountered a problem:' : 'Terraform will perform the following actions:', '');
      E.changes.forEach(c => out.push(...resourceText(c), ''));
      out.push(total(E));
    }
    out.push(...outText(E));
    if (!E.changes.length) out.push('', 'You can apply this plan to save these new output values to the Terraform state, without changing any real infrastructure.');
    out.push(...warnText(E, later));
    if (end === 'plan') out.push('', RULE, '', 'Note: You didn\'t use the -out option to save this plan, so Terraform can\'t guarantee to take exactly these actions if you run "terraform apply" now.');
    if (end && end !== 'plan') out.push('', RULE, '', `Saved the plan to: ${end}`, '', 'To perform exactly these actions, run the following command to apply:', `    terraform apply "${end}"`);
    return out;
  }

  // --- Appliquer ---
  function apply(S, opt, files) {
    const plan = engine(S, opt).build(), log = [], done = [], T = cell(S), code = S.files, before = JSON.stringify([T.res, T.outs]), full = T.res.length > 0 || Object.keys(T.outs).length > 0;
    if (files) S.files = files;
    const drop = (r, why) => { log.push(`${r.a}: Destroying... [id=${r.v.id}]`, `${r.a}: Destruction complete after 0s`); if (/^local_/.test(r.type)) delete S.real[r.v.filename]; done.push({ k: 'kill', a: r.a, file: /^local_/.test(r.type) ? r.v.filename : null, type: r.type, why, res: r, S: clone(S) }); T.res = T.res.filter(x => x.a !== r.a); done[done.length - 1].S = clone(S); };
    // D'abord l'état : ressources déplacées, ou disparues
    plan.moves.forEach(m => { const r = T.res.find(x => x.a === m.from); r.a = m.to; [r.type, r.name] = m.to.split('.'); done.push({ k: 'move', ...m, S: clone(S) }); });
    plan.lost.forEach(r => { T.res = T.res.filter(x => x.a !== r.a); });
    if (opt.refreshOnly) { T.serial++; S.files = code; return { plan, log, done, S }; }
    // Une ressource est détruite avant celles dont elle dépend
    const dead = plan.changes.filter(c => c.act === 'delete' || c.act === 'replace' && !c.cbd), rank = c => { const seen = new Set(), go = a => { if (seen.has(a)) return 0; seen.add(a); const r = [...plan.changes, ...plan.order].find(x => x.a.replace(/\[.*/, '') === a); return r ? 1 + Math.max(0, ...(r.deps || []).map(go)) : 0; }; return go(c.a.replace(/\[.*/, '')); };
    dead.map(c => [rank(c), c]).sort((a, b) => b[0] - a[0] || (a[1].a < b[1].a ? -1 : 1)).forEach(([, c]) => drop(c.was, c.act));
    const E2 = engine(S, { ...opt, replace: [] }, (I, deps) => {
      const { a, type, cfg, prov } = I, upd = I.act === 'update', v = { ...cfg };
      log.push(`${a}: ${upd ? 'Modifying... [id=' + I.was.v.id + ']' : 'Creating...'}`);
      const old = plan.changes.find(c => c.a === a), cbd = old && old.act === 'replace' && old.cbd;
      Object.assign(v, upd ? { ...I.was.v, ...cfg, output: cfg.input } : computed(S, a, type, v));
      const file = /^local_/.test(type) ? v.filename : null;
      if (file) S.real[file] = { c: v.content, by: 'tf', ...(type === 'local_sensitive_file' ? { hot: 1 } : {}) };
      const ran = [];
      if (!upd) prov.forEach(p => {
        const cmd = H.ev(p.attrs.find(x => x.n === 'command').e, { ref: (q, C, pick) => (q[0] === 'self' ? q.slice(1).reduce(pick, v) : unsure('self')) }), m = /^echo '([^']*)' > (\S+)$/.exec(cmd) || unsure('local-exec');
        log.push(`${a}: Provisioning with 'local-exec'...`, `${a} (local-exec): Executing: ["/bin/sh" "-c" ${JSON.stringify(cmd)}]`);
        S.real[m[2]] = { c: m[1] + '\n', by: 'cmd' };
        ran.push({ cmd, file: m[2] });
      });
      log.push(`${a}: ${upd ? 'Modifications' : 'Creation'} complete after 0s [id=${v.id}]`);
      const res = { a, type, name: I.name, ...(I.key === undefined ? {} : { key: I.key }), ...(I.mod ? { mod: I.mod } : {}), ...(I.hot.some(n => !(TYPES[type].hide || []).includes(n)) ? { hot: I.hot.filter(n => !(TYPES[type].hide || []).includes(n)) } : {}), v: JSON.parse(JSON.stringify(v)), deps };
      T.res = T.res.filter(x => x.a !== a).concat(res).sort(byAddr);
      done.push({ k: upd ? 'edit' : 'make', a, file, type, res, ran, S: clone(S) });
      if (cbd) drop(old.was, 'replace');
      return v;
    });
    E2.build();
    E2.order.filter(i => i.act === 'import').forEach(i => { log.push(`${i.a}: Importing... [id=${i.now.id}]`, `${i.a}: Import complete [id=${i.now.id}]`); T.res.push({ a: i.a, type: i.type, name: i.name, v: clone(i.now), deps: [] }); done.push({ k: 'import', a: i.a, type: i.type, S: clone(S) }); });
    T.outs = opt.destroy ? {} : clone(E2.outs);
    if (opt.destroy || !E2.datas.length) delete T.data; else T.data = E2.datas.map(d => ({ a: d.a, v: d.v }));
    // Le compteur avance à chaque écriture (relevé sur le vrai Terraform) : une par création ou suppression, plus une au bilan
    const ops = plan.sum.add + plan.sum.change + plan.sum.kill + plan.sum.imp, outs = plan.outdiff.length > 0;
    if (JSON.stringify([T.res, T.outs]) === before) T.serial += plan.sum.kill && !plan.lost.length ? 1 : 0; else T.serial += ops + (full || outs || ops > 1 ? 1 : 0);
    T.lineage = T.lineage || (S.seed || {}).lineage || sha1(S.ws).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*/, '$1-$2-$3-$4-$5');
    S.files = code;
    return { plan, log, done, S, checks: E2 };
  }
  function outputs(T, wide) { const n = Object.keys(T.outs).sort(), w = wide ? Math.max(...n.map(x => x.length)) : 0; return n.flatMap(k => `${k.padEnd(w)} = ${T.outs[k].hot ? '<sensitive>' : H.show(T.outs[k].v)}`.split('\n')); }
  const applied = (r, d) => { const s = r.plan.sum; return d ? `Destroy complete! Resources: ${s.kill} destroyed.` : `Apply complete! Resources: ${s.imp ? s.imp + ' imported, ' : ''}${s.add} added, ${s.change} changed, ${s.kill} destroyed.`; };

  // --- Le fichier d'état ---
  const typeOf = v => (Array.isArray(v) ? (v.kind ? [v.kind, v.length ? typeOf(v[0]) : 'string'] : ['tuple', v.map(typeOf)]) : v && typeof v === 'object' ? ['object', Object.fromEntries(Object.keys(v).sort().map(k => [k, typeOf(v[k])]))] : v === null ? 'dynamic' : { boolean: 'bool' }[typeof v] || typeof v);
  function stateJson(S, ws = S.ws) {
    const T = S.tf[ws] || { serial: 0, res: [], outs: {} }, groups = [];
    T.res.forEach(r => { const k = r.a.replace(/\[.*/, ''); let q = groups.find(x => x.k === k); if (!q) { q = { k, list: [], r }; groups.push(q); } q.list.push(r); });
    const val = v => (v === undefined || v === null ? null : { value: v, type: typeOf(v) });
    const HASH = '...', attrs = r => {
      const v = r.v;
      if (/^local_/.test(r.type)) { const hot = r.type === 'local_sensitive_file', p = hot ? '0700' : '0777'; return { content: v.content, content_base64: null, content_base64sha256: HASH, content_base64sha512: HASH, content_md5: HASH, content_sha1: v.id, content_sha256: HASH, content_sha512: HASH, directory_permission: p, file_permission: p, filename: v.filename, id: v.id, ...(hot ? {} : { sensitive_content: null }), source: null }; }
      if (r.type === 'random_pet') return { id: v.id, keepers: null, length: v.length, prefix: v.prefix || null, separator: v.separator };
      if (r.type === 'random_id') return { b64_std: v.b64_std, b64_url: v.b64_url, byte_length: v.byte_length, dec: v.dec, hex: v.hex, id: v.id, keepers: null, prefix: v.prefix || null };
      if (r.type === 'random_password') return { bcrypt_hash: HASH, id: v.id, keepers: null, length: v.length, lower: v.lower !== false, min_lower: 0, min_numeric: 0, min_special: 0, min_upper: 0, number: v.numeric !== false, numeric: v.numeric !== false, override_special: null, result: v.result, special: v.special, upper: v.upper !== false };
      return { id: v.id, input: val(v.input), output: val(v.output), store: null, triggers_replace: val(v.triggers_replace) };
    };
    const hot = r => [...({ local_file: ['sensitive_content'], local_sensitive_file: ['content', 'content_base64'], random_password: ['bcrypt_hash', 'result'] }[r.type] || []), ...(r.hot || [])].map(n => [{ type: 'get_attr', value: n }]);
    const above = (r, seen = new Set()) => { (r.deps || []).forEach(d => { if (!seen.has(d)) { seen.add(d); T.res.filter(x => x.a.replace(/\[.*/, '') === d).forEach(x => above(x, seen)); } }); return [...seen].sort(); };
    const src = t => `provider["${t === 'terraform_data' ? 'terraform.io/builtin/terraform' : 'registry.terraform.io/hashicorp/' + providerOf(t)}"]`;
    return JSON.stringify({
      version: 4, terraform_version: VERSION, serial: T.serial, lineage: T.lineage || '', outputs: Object.fromEntries(Object.entries(T.outs).map(([k, o]) => [k, { value: o.v, type: typeOf(o.v), ...(o.hot ? { sensitive: true } : {}) }])),
      resources: (T.data || []).map(d => { const [, t, n] = d.a.split('.'), v = d.v; return { mode: 'data', type: t, name: n, provider: src(t), instances: [{ schema_version: 0, attributes: { content: v.content, content_base64: HASH, content_base64sha256: HASH, content_base64sha512: HASH, content_md5: HASH, content_sha1: v.id, content_sha256: HASH, content_sha512: HASH, filename: v.filename, id: v.id }, sensitive_attributes: [], identity_schema_version: 0 }] }; }).concat(groups.map(g => ({ ...(g.r.mod ? { module: 'module.' + g.r.mod } : {}), mode: 'managed', type: g.r.type, name: g.r.name, provider: src(g.r.type), instances: g.list.map(r => ({ ...(r.key === undefined ? {} : { index_key: r.key }), schema_version: r.type === 'random_password' ? 3 : 0, attributes: attrs(r), sensitive_attributes: hot(r), identity_schema_version: 0, ...(above(r).length ? { dependencies: above(r) } : {}) })) }))),
      check_results: null
    }, null, 2);
  }
  function stateShow(r) {
    const T = TYPES[r.type], names = [...T.args, ...T.calc].filter(n => r.v[n] !== undefined && r.v[n] !== null).concat(T.pad ? ['content_sha1'] : []).sort(), pad = T.pad || Math.max(...names.map(n => n.length)), out = [`# ${r.a}:`, `resource "${r.type}" "${r.name}" {`];
    names.forEach(n => { const v = n === 'content_sha1' ? r.v.id : r.v[n]; out.push(...`    ${n.padEnd(pad)} = ${value(v, (T.hide || []).concat(r.hot || []).includes(n)).replace(/\n {4}/g, '\n')}`.split('\n')); if (n === 'content_sha1') out.push('    ...'); });
    return [...out, '}'];
  }

  // --- Les commandes terraform ---
  const SCRUB = ['', 'You may now begin working with Terraform. Try running "terraform plan" to see', 'any changes that are required for your infrastructure. All Terraform commands', 'should now work.', '', 'If you ever set or change modules or backend configuration for Terraform,', 'rerun this command to reinitialize your working directory. If you forget, other', 'commands will detect it and remind you to do so if necessary.'];
  function init(S, a) {
    const out = ['Initializing the backend...'], req = requires(S.files), act = { k: 'init', got: [], old: Object.keys(S.got || {}), req }, bs = blocks(S.files, ''), up = a.includes('-upgrade');
    const back = byType(bs, 'terraform').flatMap(b => byType(b.blocks, 'backend'))[0];
    if (back) {
      if (back.labels[0] !== 'local') unsure('backend');
      const to = H.ev(attr(back, 'path'), {});
      if (S.where !== to) {
        const has = (S.tf.default || { res: [] }).res.length > 0;
        if (has && !a.includes('-migrate-state') && !a.includes('-reconfigure')) throw new Fault('Backend initialization required, please run "terraform init"', 'Reason: Backend configuration changed.', { why: 'backend' });
        act.move = { from: S.where || 'terraform.tfstate', to };
        S.where = to; S.backend = 'local';
        out.push('', 'Successfully configured the backend "local"! Terraform will automatically', 'use this backend unless the backend configuration changes.');
      }
    }
    const mods = byType(bs, 'module').map(b => ({ n: b.labels[0], src: H.ev(attr(b, 'source'), {}) }));
    if (mods.length) { const fresh = mods.filter(m => !(S.mods || []).includes(m.n)); out.push('', 'Initializing modules...', ...fresh.map(m => `- ${m.n} in ${m.src.replace(/^\.\//, '')}`)); act.mods = fresh; S.mods = mods.map(m => m.n); }
    out.push('', 'Initializing provider plugins...');
    if (Object.keys(S.files).some(f => /\.tf$/.test(f) && /^\s*resource\s+"terraform_data"/m.test(S.files[f]))) out.push('- terraform.io/builtin/terraform is built in to Terraform');
    const names = Object.keys(req).sort(), lock = S.files['.terraform.lock.hcl'] && !up;
    const find = [], inst = [];
    const wrong = names.find(p => !fits(CATALOG[p] || unsure('provider ' + p), req[p].version));
    names.forEach(p => {
      const c = req[p].version, v = CATALOG[p];
      if (p === wrong) { find.push(lock && (S.got || {})[p] ? `- Reusing version ${v} of hashicorp/${p} from the dependency lock file` : `- Finding hashicorp/${p} versions matching "${constraint(c)}"...`); return; }
      if (lock && (S.got || {})[p]) { find.push(`- Reusing ${'previous version of hashicorp/' + p} from the dependency lock file`.replace('previous version', `version ${v}`)); inst.push(`- Using previously-installed hashicorp/${p} v${v}`); } else { find.push(c ? `- Finding hashicorp/${p} versions matching "${constraint(c)}"...` : `- Finding latest version of hashicorp/${p}...`); if ((S.got || {})[p]) inst.push(`- Using previously-installed hashicorp/${p} v${v}`); else inst.push(`- Installing hashicorp/${p} v${v}...`, `- Installed hashicorp/${p} v${v} (signed by HashiCorp)`); act.got.push({ p, v, c: c || '' }); }
    });
    out.push(...find, ...inst);
    if (wrong) {
      const c = constraint(req[wrong].version), held = lock && (S.got || {})[wrong];
      throw new Fault('Failed to query available provider packages', `Could not retrieve the list of available versions for provider hashicorp/${wrong}: ${held ? `locked provider registry.terraform.io/hashicorp/${wrong} ${held} does not match configured version constraint ${c}; must use terraform init -upgrade to allow selection of new versions` : `no available releases match the given constraints ${c}`}\n\nTo see which modules are currently depending on hashicorp/${wrong} and what versions are specified, run the following command:\n    terraform providers`, { why: held ? 'verrou' : 'version', provider: wrong, constraint: c, held, log: out });
    }
    S.got = Object.fromEntries(names.map(p => [p, CATALOG[p]]));
    if (act.got.length && names.length) {
      S.files['.terraform.lock.hcl'] = `# This file is maintained automatically by "terraform init".\n# Manual edits may be lost in future updates.\n${names.map(p => `\nprovider "registry.terraform.io/hashicorp/${p}" {\n  version     = "${CATALOG[p]}"\n${req[p].version ? `  constraints = "${constraint(req[p].version)}"\n` : ''}  hashes = [\n    ...\n  ]\n}`).join('\n')}\n`;
      if (!lock) out.push('', 'Terraform has created a lock file .terraform.lock.hcl to record the provider', 'selections it made above. Include this file in your version control repository', 'so that Terraform can guarantee to make the same selections by default when', 'you run "terraform init" in the future.');
    }
    out.push('', 'Terraform has been successfully initialized!', ...SCRUB);
    return { out, act };
  }
  // Avant toute chose : « init » a-t-il été fait ?
  function ready(S) {
    const miss = Object.keys(requires(S.files)).filter(p => !(S.got || {})[p]).sort(), bs = blocks(S.files, ''), back = byType(bs, 'terraform').flatMap(b => byType(b.blocks, 'backend'))[0];
    if (back && S.where !== H.ev(attr(back, 'path'), {})) throw new Fault('Backend initialization required, please run "terraform init"', 'Reason: Initial configuration of the requested backend "local"\n\nThe "backend" is the interface that Terraform uses to store state,\nperform operations, etc. If this message is showing up, it means that the\nTerraform configuration you\'re using is using a custom configuration for\nthe Terraform backend.', { why: 'backend' });
    const mod = byType(bs, 'module').find(b => !(S.mods || []).includes(b.labels[0]));
    if (mod) throw new Fault('Module not installed', `${where(S.files, mod)}\n\nThis module is not yet installed. Run "terraform init" to install all modules required by this configuration.`, { why: 'module' });
    const req = requires(S.files), off = Object.keys(req).filter(p => (S.got || {})[p] && !fits(S.got[p], req[p].version)).sort();
    if (off.length) throw new Fault('Inconsistent dependency lock file', `The following dependency selections recorded in the lock file are inconsistent with the current configuration:\n${off.map(p => `  - provider registry.terraform.io/hashicorp/${p}: locked version selection ${S.got[p]} doesn't match the updated version constraints "${constraint(req[p].version)}"`).join('\n')}\n\nTo update the locked dependency selections to match a changed configuration, run:\n  terraform init -upgrade`, { why: 'verrou', provider: off[0], constraint: constraint(req[off[0]].version), held: S.got[off[0]] });
    if (miss.length) throw new Fault('Inconsistent dependency lock file', `The following dependency selections recorded in the lock file are inconsistent with the current configuration:\n${miss.map(p => `  - provider registry.terraform.io/hashicorp/${p}: required by this configuration but no version is selected`).join('\n')}\n\nTo make the initial dependency selections that will initialize the dependency lock file, run:\n  terraform init`, { why: 'init', miss });
  }
  function options(a, env) {
    const o = { vars: {}, env, replace: [], target: [] }, rest = [];
    for (let i = 0; i < a.length; i++) {
      const m = /^--?([\w-]+)(?:=([\s\S]*))?$/.exec(a[i]);
      if (!m) { rest.push(a[i]); continue; }
      const val = () => (m[2] !== undefined ? m[2] : a[++i]);
      if (m[1] === 'var') { const v = val(), k = v.indexOf('='); if (k < 0) unsure('-var'); o.vars[v.slice(0, k)] = v.slice(k + 1); } else if (m[1] === 'replace' || m[1] === 'target') o[m[1]].push(val()); else if (m[1] === 'out') o.out = val(); else if (m[1] === 'refresh-only') o.refreshOnly = true; else if (m[1] === 'destroy') o.destroy = true; else if (m[1] === 'detailed-exitcode') o.detailed = true; else if (m[1] === 'input') o.quiet = m[2] === 'false'; else if (m[1] === 'auto-approve') o.yes = true; else if (!/^(no-color|lock-timeout|compact-warnings)$/.test(m[1])) unsure('option ' + a[i]);
    }
    o.rest = rest;
    return o;
  }

  function terraform(S, argv, stdin, env, piped) {
    const [cmd, ...a] = argv, T = cell(S), ok = (out, act, code = 0) => ({ out, act, code });
    const EMPTY = ['The state file is empty. No resources are represented.'];
    if (cmd === 'version' || cmd === '-version') return ok([`Terraform v${VERSION}`, 'on linux_amd64', ...Object.entries(S.got || {}).map(([p, v]) => `+ provider registry.terraform.io/hashicorp/${p} v${v}`)], { k: 'version' });
    if (cmd === 'init') { const r = init(S, a); return ok(r.out, r.act); }
    if (cmd === 'fmt') {
      const rec = a.includes('-recursive'), list = Object.keys(S.files).filter(f => /\.(tf|tfvars|tftest\.hcl)$/.test(f) && (rec || !f.includes('/'))).sort(), bad = list.filter(f => H.format(S.files[f]) !== S.files[f]);
      const act = { k: 'fmt', list, bad, check: a.includes('-check') };
      if (!act.check) bad.forEach(f => { S.files[f] = H.format(S.files[f]); });
      return ok(bad, act, act.check && bad.length ? 3 : 0);
    }
    if (cmd === 'providers') { const r = requires(S.files), n = Object.keys(r).sort(); 
      const REG = 'registry.terraform.io/hashicorp/', IN = 'terraform.io/builtin/terraform', own = dir => { const sub = Object.fromEntries(Object.entries(S.files).filter(([f]) => dirOf(f) === dir)), q = requires(sub), l = Object.keys(q).sort().map(p => `provider[${REG}${p}]${q[p].version ? ' ' + constraint(q[p].version) : ''}`); if (blocks(S.files, dir).some(b => b.type === 'resource' && b.labels[0] === 'terraform_data')) l.push(`provider[${IN}]`); return l; };
      const draw2 = (dir, pad) => { const l = [...own(dir).map(t => [t]), ...byType(blocks(S.files, dir), 'module').map(b => [`module.${b.labels[0]}`, H.ev(attr(b, 'source'), {}).replace(/^\.\//, '')])]; return l.flatMap(([t, d], i) => { const last = i === l.length - 1; return [`${pad}${last ? '└' : '├'}── ${t}`, ...(d ? draw2(d, pad + (last ? '    ' : '│   ')) : [])]; }); };
      const used = [...new Set([...T.res, ...(T.data || []).map(d => ({ type: d.a.split('.')[1] }))].map(x => (x.type === 'terraform_data' ? IN : REG + providerOf(x.type))))].sort();
      return ok(['', 'Providers required by configuration:', '.', ...draw2('', ''), ...(used.length ? ['', 'Providers required by state:', ...used.flatMap(u => ['', `    provider[${u}]`])] : [])], { k: 'providers', list: n, req: r });
    }
    if (cmd === 'workspace') {
      const [s, n] = a, act = { k: 'ws', sub: s, from: S.ws, to: n };
      if (s === 'show') return ok([S.ws], act);
      if (s === 'list') return ok([...Object.keys(S.tf).sort((x, y) => (x === 'default' ? -1 : y === 'default' ? 1 : x < y ? -1 : 1)).map(w => `${w === S.ws ? '*' : ' '} ${w}`), ''], act);
      if (s === 'new') { if (S.tf[n]) return { out: [], err: [`Workspace "${n}" already exists`], act: { ...act, bad: 1 }, code: 1 }; S.tf[n] = { serial: 0, res: [], outs: {} }; S.ws = n; return ok([`Created and switched to workspace "${n}"!`, '', 'You\'re now on a new, empty workspace. Workspaces isolate their state,', 'so if you run "terraform plan" Terraform will not see any existing state', 'for this configuration.'], act); }
      if (s === 'select') { if (!S.tf[n]) return { out: [], err: ['', `Workspace "${n}" doesn't exist.`, '', 'You can create this workspace with the "new" subcommand ', 'or include the "-or-create" flag with the "select" subcommand.'], act: { ...act, bad: 1 }, code: 1 }; if (S.ws === n) return ok([], act); S.ws = n; return ok([`Switched to workspace "${n}".`], act); }
      if (s === 'delete') { if (!S.tf[n] || n === S.ws || S.tf[n].res.length) unsure('workspace delete'); delete S.tf[n]; return ok([`Deleted workspace "${n}"!`], act); }
      return unsure('workspace');
    }
    if (cmd === 'output') {
      const n = a.find(x => x[0] !== '-'), raw = a.includes('-raw'), json = a.includes('-json'), act = { k: 'output', n, raw, json, outs: clone(T.outs) }, J = v => JSON.stringify(v);
      if (n && !T.outs[n]) unsure('sortie');
      if (n) { const v = T.outs[n].v; return { out: raw ? [String(v)] : json ? [J(v)] : H.show(v).split('\n'), act, code: 0, bare: raw }; }
      if (json) return ok(JSON.stringify(Object.fromEntries(Object.keys(T.outs).sort().map(k => [k, { sensitive: !!T.outs[k].hot, type: typeOf(T.outs[k].v), value: T.outs[k].v }])), null, 2).split('\n'), act);
      if (!Object.keys(T.outs).length) unsure('sans sortie');
      return ok(outputs(T, false), act);
    }
    if (cmd === 'state') {
      const [s, ...r] = a, act = { k: 'state', sub: s, a: r };
      if (s === 'list') return ok([...(T.data || []).map(x => x.a), ...T.res.map(x => x.a)], act);
      if (s === 'show') { const x = T.res.find(q => q.a === r[0]); if (!x) return { out: [], err: ['No instance found for the given address!', '', 'This command requires that the address references one specific instance.', 'To view the available instances, use "terraform state list". Please modify ', 'the address to reference a specific instance.'], act: { ...act, bad: 1 }, code: 1 }; return { ...ok(stateShow(x), act), part: !!TYPES[x.type].pad }; }
      if (s === 'rm') { const x = T.res.filter(q => q.a === r[0]); if (!x.length) unsure('state rm'); T.res = T.res.filter(q => q.a !== r[0]); T.serial++; return ok([`Removed ${r[0]}`, 'Successfully removed 1 resource instance(s).'], act); }
      if (s === 'mv') { const x = T.res.find(q => q.a === r[0]); if (!x || r.length !== 2) unsure('state mv'); x.a = r[1]; [x.type, x.name] = r[1].split('.'); T.serial++; return ok([`Move "${r[0]}" to "${r[1]}"`, 'Successfully moved 1 object(s).'], act); }
      if (s === 'pull') return ok(stateJson(S).split('\n'), act);
      return unsure('state ' + s);
    }
    if (cmd === 'show') {
      const json = a.includes('-json'), f = a.find(x => x[0] !== '-'), act = { k: 'show', json, file: f };
      if (f) {
        if (!S.plan || S.plan.file !== f) unsure('plan');
        const Q = { ...S, files: S.plan.files }, E = engine(Q, S.plan.opt).build();
        act.plan = brief(E);
        return { ...ok(json ? ['{…}'] : planText(E, { saved: 1 }), act), doc: json ? { resource_changes: E.changes.map(c => ({ address: c.a, type: c.type, change: { actions: { create: ['create'], delete: ['delete'], update: ['update'], replace: ['delete', 'create'] }[c.act] } })) } : null };
      }
      if (json) return { ...ok(['{…}'], act), doc: { format_version: '1.0', terraform_version: VERSION, values: { outputs: T.outs, root_module: { resources: [...(T.data || []).map(d => ({ address: d.a, mode: 'data' })), ...T.res.filter(r => !r.mod).map(r => ({ address: r.a, mode: 'managed', type: r.type, name: r.name, values: r.v }))] } } } };
      return T.res.length ? { ...ok([...T.res.flatMap((r, i) => [...(i ? [''] : []), ...stateShow(r)]), ...(Object.keys(T.outs).length ? ['', '', 'Outputs:', '', ...outputs(T, true)] : [])], act), part: T.res.some(r => TYPES[r.type].pad) } : ok(EMPTY, act);
    }
    if (cmd === 'graph') { const E = engine(S, { vars: {} }).build(), links = []; E.res.forEach(R => R.deps.forEach(d => links.push([R.id, d]))); const n = [...E.res.keys()].sort(); return ok(['digraph G {', '  rankdir = "RL";', '  node [shape = rect, fontname = "sans-serif"];', ...n.map(x => `  "${x}" [label="${x}"];`), ...links.sort().map(([x, y]) => `  "${x}" -> "${y}";`), '}'], { k: 'graph', links }); }

    // Les commandes qui lisent tout le code
    ready(S);
    if (cmd === 'validate') { const E = engine(S, { vars: {} }); E.verify({ dir: '', pre: '', args: null, path: '.' }); return ok(['Success! The configuration is valid.', ''], { k: 'validate' }); }
    if (cmd === 'console') {
      const src = (stdin || []).join('\n').trim() || unsure('console'), E = engine(S, { vars: {}, env }), C = { ...E.ctx(), trace: [] };
      const v = H.ev(H.parse(src).expr(), C);
      return ok(known(v) ? H.show(v).split('\n') : ['(known after apply)'], { k: 'console', src, trace: JSON.parse(JSON.stringify(C.trace.map(t => ({ ...t, shown: t.r === undefined ? '' : flat(t.r) })))), value: H.show(v), v: known(v) ? JSON.parse(JSON.stringify(v)) : null });
    }
    if (cmd === 'import') { const [to, id] = a, v = imported(to.split('.')[0], id), [type, name] = to.split('.'); if (T.res.some(r => r.a === to)) throw new Fault('Resource already managed by Terraform', `Terraform is already managing a remote object for ${to}. To import to this address you must first remove the existing object from the state.`, { why: 'import', a: to, log: [`${to}: Importing from ID "${id}"...`, `${to}: Import prepared!`, `  Prepared ${type} for import`] }); if (!blocks(S.files, '').some(b => b.type === 'resource' && b.labels.join('.') === to)) unsure('import sans bloc'); T.res.push({ a: to, type, name, v, deps: [] }); T.serial++; T.lineage = T.lineage || sha1(to); return ok([`${to}: Importing from ID "${id}"...`, `${to}: Import prepared!`, `  Prepared ${type} for import`, `${to}: Refreshing state... [id=${id}]`, '', 'Import successful!', '', 'The resources that were imported are shown above. These resources are now in', 'your Terraform state and will henceforth be managed by Terraform.', ''], { k: 'import', a: to, id }); }
    if (cmd === 'test') return tests(S);
    const wrap = l => (piped && l.length > 78 && !/^([│\s]|[\w.[\]"]+( \(local-exec\))?: )/.test(l) ? l.split(' ').reduce((r, w) => { if ((r[r.length - 1] + ' ' + w).length > 78) r.push(w); else r[r.length - 1] += ' ' + w; return r; }, ['']).map(x => x.trim()) : [l]);
    if (cmd === 'plan') {
      const o = options(a, env), E = engine(S, o).build();
      if (o.out) S.plan = { file: o.out, opt: { vars: o.vars, env: o.env, destroy: !!o.destroy, replace: o.replace, target: o.target }, serial: T.serial, ws: S.ws, files: clone(S.files) };
      const out = planText(E, { end: o.refreshOnly ? (E.lost.length ? 'plan' : '') : E.empty ? '' : o.out || 'plan' });
      return ok(out.flatMap(wrap), { k: 'plan', plan: brief(E), opt: o }, o.detailed && !E.empty ? 2 : 0);
    }
    if (cmd === 'apply' || cmd === 'destroy') {
      let o = options(a, env), files = null;
      const file = o.rest[0];
      if (file) {
        if (!S.plan || S.plan.file !== file) unsure('plan enregistré');
        if (S.plan.serial !== T.serial || S.plan.ws !== S.ws) throw new Fault('Saved plan is stale', 'The given plan file can no longer be applied because the state was changed by another operation after the plan was created.', { why: 'stale' });
        o = { ...S.plan.opt, yes: true, saved: file }; files = S.plan.files;
      }
      if (cmd === 'destroy') o.destroy = true;
      if (!o.yes) unsure('confirmation');
      const r = apply(S, o, files), E = r.plan, tail = T.outs && Object.keys(T.outs).length && !o.destroy ? ['', 'Outputs:', '', ...outputs(T, false)] : [];
      const w = o.target && o.target.length ? [['Applied changes may be incomplete', 'The plan was created with the -target option in effect, so some changes requested in the configuration may have been ignored and the output values may not be fully updated. Run the following command to verify that no other changes are pending:\n    terraform plan\n\nNote that the -target option is not suitable for routine use, and is provided only for exceptional situations such as recovering from errors or mistakes, or when Terraform specifically suggests to use it as part of an error message.']] : (r.checks || E).warns;
      const out = [...(file ? [] : [...planText(E, { later: 1 }), ...(r.log.length ? [''] : [])]), ...r.log, ...w.flatMap(x => ['', ...frame('Warning', ...x)]), '', applied(r, cmd === 'destroy'), ...tail];
      return ok(out.flatMap(wrap), { k: 'apply', destroy: !!o.destroy, plan: brief(E), done: r.done, opt: o, outs: clone(T.outs) });
    }
    return unsure('terraform ' + cmd);
  }
  // Ce que les films retiennent d'un plan
  // Une valeur sur une seule ligne
  const flat = v => (typeof v === 'string' && v[0] !== '"' && /\n/.test(v) ? v : H.show(v)).replace(/,?\s*\n\s*/g, ', ').replace(/([[{(]), /g, '$1 ').replace(/, ([\]})])/g, ' $1');
  const one = v => (v === UNK ? '(connu après apply)' : v === undefined || v === null ? 'null' : flat(typeof v === 'string' ? v.replace(/\n$/, '') : v));
  const lite = v => (v === UNK ? '(connu après apply)' : v);
  function brief(E) {
    return { refresh: E.refresh, datas: E.datas.map(d => ({ a: d.a, file: d.file })), moves: E.moves, lost: E.lost.map(r => r.a), used: JSON.parse(JSON.stringify(E.used, (k, v) => lite(v))), sum: E.sum, empty: E.empty, warns: E.warns.map(w => w[0]), checks: E.checks || [], outdiff: E.outdiff.map(d => ({ n: d.n, act: d.act, now: d.hot ? '(masqué)' : known(d.now) && d.now !== undefined ? flat(d.now) : '(connu après apply)' })), refreshOnly: !!E.opt.refreshOnly, destroy: !!E.opt.destroy, wants: E.order.map(i => ({ a: i.a, file: i.now && known(i.now.filename) ? i.now.filename : null })),
      changes: E.changes.map(c => ({ a: c.a, act: c.act, type: c.type, mod: c.mod || '', why: c.why || '', asked: !!c.asked, diff: c.diff || [], vals: /^(replace|update)$/.test(c.act) ? (c.diff || []).map(n => ({ n, was: c.hot.includes(n) ? '(masqué)' : one(c.was.v[n]), now: c.hot.includes(n) ? '(masqué)' : one(c.now[n]) })) : [], file: c.act === 'delete' ? c.was.v.filename : c.now && known(c.now.filename) ? c.now.filename : null, from: c.was && c.was.was, deps: c.deps })) };
  }

  // --- terraform test ---
  function tests(S) {
    const list = Object.keys(S.files).filter(f => /^(tests\/)?[^/]+\.tftest\.hcl$/.test(f)).sort(), out = [], act = { k: 'test', files: [], pass: 0, fail: 0 };
    if (!list.length) unsure('tests');
    list.forEach(f => {
      const runs = byType(H.parse(S.files[f], f).body().blocks, 'run'), F = { f, runs: [], ok: true };
      out.push(`${f}... in progress`);
      runs.forEach(b => {
        const vb = byType(b.blocks, 'variables')[0], vars = {}, R = { n: b.labels[0], ok: true, msg: '', note: '' }, box = [];
        if ((attr(b, 'command') || {}).n !== 'plan') unsure('test apply');
        if (vb) vb.attrs.forEach(x => { vars[x.n] = H.ev(x.e, {}); });
        R.vars = vars;
        const want = attr(b, 'expect_failures');
        let E = null, bad = null;
        try { E = engine({ ...clone(S), tf: { default: { serial: 0, res: [], outs: {} } }, ws: 'default' }, { vars }).build(); } catch (e) { if (!(e instanceof Fault)) throw e; bad = e; }
        if (want) { R.want = true; R.ok = !!bad; if (!bad) box.push(...frame('Error', 'Missing expected failure', `${where(S.files, b, b.attrs.find(x => x.n === 'expect_failures').line)}\n\nThe checkable object, ${H.refs(want)[0].path.join('.')}, was expected to report an error but did not.`)); } else if (bad) { R.ok = false; box.push(...frame('Error', bad.title, bad.body)); } else byType(b.blocks, 'assert').forEach(q => {
          const c = attr(q, 'condition'), C = E.ctx();
          if (H.ev(c, C) !== false) return;
          R.ok = false;
          const ln = q.attrs.find(x => x.n === 'condition').line, l = c.k === 'op' ? H.ev(c.l, C) : null, r = c.k === 'op' ? H.ev(c.r, C) : null;
          R.msg = H.ev(attr(q, 'error_message'), C); R.got = l; R.exp = r;
          box.push(...frame('Error', 'Test assertion failed', `${where(S.files, b, ln)}\n    ├────────────────\n    │ Diff:\n    │ --- actual\n    │ +++ expected\n    │ - ${JSON.stringify(l)}\n    │ + ${JSON.stringify(r)}\n\n${R.msg}`));
        });
        out.push(`  run "${b.labels[0]}"... ${R.ok ? 'pass' : 'fail'}`, ...box);
        act[R.ok ? 'pass' : 'fail']++;
        F.ok = F.ok && R.ok;
        F.runs.push(R);
      });
      out.push(`${f}... tearing down`, `${f}... ${F.ok ? 'pass' : 'fail'}`);
      act.files.push(F);
    });
    out.push('', act.fail ? `Failure! ${act.pass} passed, ${act.fail} failed.` : `Success! ${act.pass} passed, 0 failed.`);
    return { out, act, code: act.fail ? 1 : 0 };
  }

  // ------------------------------------------------------------------------
  // Le petit shell autour
  // ------------------------------------------------------------------------
  function tokens(cmd) {
    const out = [];
    let cur = null, raw = '', quote = '';
    const push = () => { if (cur !== null) out.push({ w: cur, raw }); cur = null; raw = ''; };
    for (let i = 0; i < cmd.length; i++) {
      const c = cmd[i];
      if (quote) { raw += c; if (c === quote) quote = ''; else if (c === '\\' && quote === '"' && /["\\$]/.test(cmd[i + 1])) { cur += cmd[++i]; raw += cmd[i]; } else cur += c; continue; }
      if (c === '"' || c === '\'') { quote = c; raw += c; cur = cur || ''; continue; }
      if (c === ' ') { push(); continue; }
      const op = /^(2>&1|&&|\|\||>>|[|;>])/.exec(cmd.slice(i));
      if (op && (cur === null || op[0] !== '2>&1')) { push(); out.push({ op: op[0] }); i += op[0].length - 1; continue; }
      cur = (cur || '') + c; raw += c;
    }
    if (quote) unsure('guillemet');
    push();
    return out;
  }
  const lines = t => { const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); return l; };
  const statePath = (S, ws = S.ws) => (ws === 'default' ? S.where || 'terraform.tfstate' : `terraform.tfstate.d/${ws}/terraform.tfstate`);
  const hasState = (S, ws = S.ws) => !!(S.tf[ws] && (S.tf[ws].serial || S.tf[ws].res.length));
  function listing(S, dir = '') {
    const all = [...Object.keys(S.files), ...Object.keys(S.real), ...(S.plan ? [S.plan.file] : []), ...Object.keys(S.tf).filter(w => hasState(S, w)).map(w => statePath(S, w)), ...(Object.keys(S.got || {}).length ? ['.terraform/providers'] : [])];
    return [...new Set(all.filter(f => !dir || f.startsWith(dir + '/')).map(f => f.slice(dir ? dir.length + 1 : 0).split('/')[0]))].sort();
  }
  function read(S, f) {
    if (f in S.files) return S.files[f].replace(/\n?$/, '\n');
    if (S.real[f]) return S.real[f].c;
    const w = Object.keys(S.tf).find(x => hasState(S, x) && statePath(S, x) === f);
    return w ? stateJson(S, w) + '\n' : null;
  }
  const rx = (p, E) => { if (/\\\(|\[:/.test(p)) unsure('motif'); return new RegExp(E ? p : p.replace(/([|()+?{}])/g, '\\$1')); };
  // Une commande du système. Rend { out, code, act }
  function tool(S, argv, stdin) {
    const [c, ...a] = argv, flags = a.filter(x => /^-/.test(x) && x !== '--'), rest = a.filter(x => !/^-/.test(x));
    const input = f => { if (f === undefined) return stdin || unsure('entrée'); const t = read(S, f); return t === null ? null : lines(t); }, no = f => ({ out: [], err: [c === 'cat' ? `cat: can't open '${f}': No such file or directory` : `${c}: ${f}: No such file or directory`], code: 1, act: { k: c, bad: f } });
    if (c === 'ls') {
      const dir = rest[0] ? rest[0].replace(/\/$/, '') : '', dot = flags.includes('-a'), l = [...(dot ? ['.', '..'] : []), ...listing(S, dir).filter(f => dot || f[0] !== '.')], w = Math.max(0, ...l.map(x => x.length)) + 2, col = Math.max(1, Math.floor(80 / w)), rows = Math.ceil(l.length / col);
      if (dir && !listing(S, dir).length) return { out: [], err: [`ls: ${dir}: No such file or directory`], code: 1, act: { k: 'ls', bad: dir } };
      return { out: Array.from({ length: rows }, (_, r) => l.filter((x, i) => i % rows === r).map(x => x.padEnd(w)).join('').trimEnd()), code: 0, act: { k: 'ls', list: l, dir } };
    }
    if (c === 'tree') {
      const out = ['.'], n = { d: 1, f: 0 }, all = [...Object.keys(S.files), ...Object.keys(S.real), ...Object.keys(S.tf).filter(w => hasState(S, w)).map(w => statePath(S, w))].filter(f => f[0] !== '.');
      const walk = (dir, pad) => { const l = [...new Set(all.filter(f => f.startsWith(dir)).map(f => f.slice(dir.length).split('/')[0]))].sort(); l.forEach((x, i) => { const last = i === l.length - 1, d = all.some(f => f.startsWith(dir + x + '/')); out.push(`${pad}${last ? '└──' : '├──'} ${x}`); n[d ? 'd' : 'f']++; if (d) walk(dir + x + '/', pad + (last ? '    ' : '│   ')); }); };
      walk('', '');
      return { out: [...out, '', `${n.d} director${n.d > 1 ? 'ies' : 'y'}, ${n.f} file${n.f > 1 ? 's' : ''}`], code: 0, act: { k: 'tree' } };
    }
    if (c === 'cat') { const out = []; for (const f of rest) { const l = input(f); if (!l) return no(f); out.push(...l); } return { out: rest.length ? out : stdin, code: 0, act: { k: 'cat', f: rest[0] }, part: rest[0] === '.terraform.lock.hcl' }; }
    if (c === 'echo') return { out: [a.join(' ')], code: 0, act: { k: 'echo', t: a.join(' ') } };
    if (c === 'printf') return { out: a[0].replace(/\\n$/, '').split('\\n'), code: 0, act: { k: 'echo', t: a[0] } };
    if (c === 'head' || c === 'tail') { const i = a.indexOf('-n'), n = i >= 0 ? Number(a[i + 1]) : 10, f = a.find((x, k) => !/^-/.test(x) && k !== i + 1), l = input(f); if (!l) return no(f); return { out: c === 'head' ? l.slice(0, n) : l.slice(-n), code: 0, act: { k: c, n, f, all: l.length } }; }
    if (c === 'wc') { const l = input(rest[0]); if (!l) return no(rest[0]); const size = String(flags.includes('-c') ? new TextEncoder().encode(l.join('\n')).length + (l.bare ? 0 : 1) : l.length); return { out: [rest[0] ? `${size} ${rest[0]}` : size], code: 0, act: { k: 'wc', bytes: flags.includes('-c') } }; }
    if (c === 'grep') {
      let after = 0, E = false, count = false, inv = false, pat = null, file;
      for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '--' && pat === null) { pat = a[++i]; } else if (/^-A\d*$/.test(x)) after = Number(x.slice(2) || a[++i]); else if (/^-[Ecviq]+$/.test(x) && pat === null) { E = E || x.includes('E'); count = count || x.includes('c'); inv = inv || x.includes('v'); } else if (pat === null) pat = x; else file = x; }
      const l = input(file), r = rx(pat, E);
      if (!l) return no(file);
      const keep = new Set();
      let n = 0;
      l.forEach((x, i) => { if (r.test(x) !== inv) { n++; for (let k = 0; k <= after; k++) if (i + k < l.length) keep.add(i + k); } });
      return { out: count ? [String(n)] : l.filter((x, i) => keep.has(i)), code: n ? 0 : 1, act: { k: 'grep', pat, count, n, all: l.length, f: file, hits: l.map((x, i) => (r.test(x) !== inv ? i : -1)).filter(i => i >= 0) } };
    }
    if (c === 'jq') {
      const q = rest[0], d = stdin && stdin.doc || unsure('jq');
      if (/^\.resource_changes\[\] \| \{adresse: \.address, actions: \.change\.actions\}$/.test(q)) return { out: d.resource_changes.map(r => JSON.stringify({ adresse: r.address, actions: r.change.actions })), code: 0, act: { k: 'jq', q } };
      if (q === '.values.root_module.resources[].address') return { out: d.values.root_module.resources.map(r => r.address), code: 0, act: { k: 'jq', q } };
      if (q === '.resource_changes[].change.actions[]') return { out: d.resource_changes.flatMap(r => r.change.actions), code: 0, act: { k: 'jq', q } };
      return unsure('jq');
    }
    if (c === 'rm') { const list = rest; for (const f of list) if (!(f in S.files) && !S.real[f]) return { ...no(f), err: [`rm: can't remove '${f}': No such file or directory`] }; list.forEach(f => { delete S.files[f]; delete S.real[f]; }); return { out: [], code: 0, act: { k: 'rm', list } }; }
    if (c === 'sed' && flags[0] === '-i') {
      const f = rest[1], t = f in S.files ? S.files[f] : S.real[f] ? S.real[f].c : unsure('sed');
      let m = /^s\/((?:\\.|[^/])*)\/((?:\\.|[^/])*)\/(g?)$/.exec(rest[0]), next;
      if (m) { const r = rx(m[1].replace(/\\\//g, '/')), to = m[2].replace(/\\\//g, '/').replace(/\\n/g, '\n').replace(/\$/g, '$$$$'); next = t.split('\n').map(l => l.replace(new RegExp(r.source, m[3]), to)).join('\n'); } else if ((m = /^\/(.*)\/d$/.exec(rest[0]))) next = t.split('\n').filter(l => !rx(m[1]).test(l)).join('\n'); else return unsure('sed');
      const was = t.split('\n'), now = next.split('\n');
      if (f in S.files) S.files[f] = next; else S.real[f] = { ...S.real[f], c: next };
      return { out: [], code: 0, act: { k: 'edit', f, src: f in S.files, same: next === t, rows: now.map((l, i) => (l !== was[i] ? i : -1)).filter(i => i >= 0).slice(0, 6), from: m[1], to: m[2] } };
    }
    return unsure(c);
  }

  function run(cmd, state) {
    const S = clone(state), out = [], acts = [], tk = tokens0(cmd);
    let code = 0, sure = true, part = false;
    if (!tk) return { state: S, out, code: 1, acts, sure: false, exact: 0 };
    let i = 0, skip = false;
    try {
      while (i < tk.length) {
        // Un tronçon : des programmes reliés par des tubes, jusqu'à ; ou &&
        const seg = [[]];
        let end = '', to = null, add = false, err = false;
        for (; i < tk.length; i++) {
          const t = tk[i];
          if (t.op === ';' || t.op === '&&') { end = t.op; i++; break; }
          if (t.op === '|') seg.push([]); else if (t.op === '>' || t.op === '>>') { to = tk[++i].w; add = t.op === '>>'; } else if (t.op === '2>&1') err = true; else if (t.op) unsure(t.op); else seg[seg.length - 1].push(t);
        }
        if (!skip) {
          let flow = null, errs = [];
          seg.forEach((words, k) => {
            const env = {};
            let a = words.map(t => (/^'/.test(t.raw) ? t.w : t.w.replace(/\$\?/g, code)));
            while (/^[A-Z_]\w*=/i.test(a[0] || '') && a.length > 1) { const [n, ...v] = a.shift().split('='); if (/^TF_VAR_/.test(n)) env[n.slice(7)] = v.join('='); else unsure('variable ' + n); }
            let r;
            const n0 = acts.length;
            if (a[0] === 'terraform') {
              const before = clone(S);
              try { r = terraform(S, a.slice(1), flow, env, k < seg.length - 1); } catch (e) {
                if (!(e instanceof Fault)) throw e;
                Object.keys(S).forEach(x => delete S[x]); Object.assign(S, before);
                const pre = [...(e.log || []), ...(e.part || [])], pick = /^(plan|apply|destroy)$/.test(a[1]), quiet = a.includes('-input=false');
                if (e.why === 'absente' && pick && !quiet) pre.push(`var.${e.variable}`, '  Enter a value: ');
                if (e.data) pre.push(`${e.data}: Reading...`, '');
                if (a[1] === 'plan' && (e.data || ['validation', 'type'].includes(e.why))) pre.push('Planning failed. Terraform encountered an error while generating this plan.', '');
                const ln = e.block ? e.block.line : 0;
                r = { out: pre, err: frame('Error', e.title, e.body), code: 1, act: { k: 'error', cmd: a[1], title: e.title, why: e.why || '', variable: e.variable, value: e.value, msg: e.msg, missing: e.missing, a: e.a, miss: e.miss, file: e.block && e.block.file, row: ln - 1, provider: e.provider, constraint: e.constraint, keepers: e.keepers, data: e.data, lost: e.file, held: e.held, ask: e.why === 'absente' && pick && !quiet, refresh: e.refresh || [] } };
              }
            } else r = tool(S, a, flow);
            if (r.part) part = true;
            code = r.code;
            r.act.argv = a; r.act.env = env; r.act.code = r.code; r.act.piped = k < seg.length - 1; r.act.S = clone(S);
            acts.splice(n0, 0, r.act);
            const e2 = r.err || [];
            if (k === seg.length - 1 || !err) errs = errs.concat(k === seg.length - 1 && !to ? [] : err ? [] : e2);
            flow = Object.assign(k === seg.length - 1 && !to || err ? [...r.out, ...e2] : [...r.out], { doc: r.doc, bare: r.bare });
          });
          if (to) {
            if (to !== '/dev/null') {
              const t = flow.join('\n') + '\n', code2 = /\.(tf|tfvars|hcl|tftpl)$/.test(to), old = code2 ? S.files[to] || '' : (S.real[to] || {}).c || '';
              if (code2) S.files[to] = (add ? old.replace(/\n?$/, old ? '\n' : '') : '') + t.replace(/\n$/, ''); else S.real[to] = { c: (add ? old : '') + t, by: 'autre' };
              acts[acts.length - 1].to = to; acts[acts.length - 1].S = clone(S);
              acts[acts.length - 1].wrote = code2;
            } else acts[acts.length - 1].mute = true;
            flow = errs;
          } else flow = [...errs, ...flow];
          out.push(...flow);
        }
        skip = end === '&&' && code !== 0 || skip && end !== ';';
      }
    } catch (e) {
      if (!(e instanceof Unsure)) throw e;
      sure = false;
      if (run.debug) console.log('   incertain :', e.message);
    }
    return { state: sure ? S : clone(state), out: sure ? out : [], code, acts: sure ? acts : [], sure, exact: sure && !part ? 1 : 0, part: sure && part };
  }
  function tokens0(cmd) { try { return tokens(cmd); } catch (e) { if (!(e instanceof Unsure)) throw e; return null; } }

  // La sortie d'un essai, raccourcie comme dans les leçons
  function trim(out, max = 24) {
    const l = out.filter(x => !/^\s*[+~-] (content_(base64sha(256|512)|md5|sha(1|256|512))|directory_permission|file_permission)\s/.test(x) && !/^─+$/.test(x)).filter((x, i, a) => x || a[i - 1]);
    while (l.length && !l[l.length - 1]) l.pop();
    const note = l.findIndex(x => /^Note: You didn't use/.test(x));
    if (note > 0) { l.length = note; while (!l[l.length - 1]) l.pop(); }
    return l.length > max ? [...l.slice(0, max - 6), '...', ...l.slice(-5)] : l;
  }

  return { run, flat, clone, sha1, blocks, attr, requires, listing, read, statePath, hasState, tokens, trim, stateJson, TYPES, addr, cell, VERSION, engine, H };
})();
