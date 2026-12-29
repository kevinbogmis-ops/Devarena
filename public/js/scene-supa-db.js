// ==========================================================================
// DEVARENA - SCÈNE VIVANTE SUPABASE : LE PETIT POSTGRESQL
// Il exécute l'arbre lu par scene-supa-sql.js sur un état en JSON, avec les mêmes contrôles et dans le même ordre que le vrai :
// droits (grant), politiques RLS, contraintes, déclencheurs, transactions. Il garde le récit de chaque instruction :
// quelles lignes ont été lues, lesquelles une politique a cachées, lesquelles un `where` a écartées.
//
// L'état : { t, v, f, y, sc, q, p, c } ; t : tables, v : vues, f : fonctions, y : types énumérés, sc : schémas, q : séquences,
//          p : publications, c : compteur des identifiants tirés au sort (toujours les mêmes, pour que la scène se rejoue)
//   table  { cols: [{ n, ty, nn, def, gen, ident }], rows: [[rang, v1, v2…]], n, cons, idx, pol, trg, rls, force, ident, acl }
// Les expressions rangées (défauts, contraintes, politiques) sont gardées comme texte SQL.
// Dépend de scene-supa-sql.js.
// ==========================================================================

const SupaDb = (() => {
  const Q = SupaSql, { unsure, fail, PgError, Num, isNum, isText, isTime, INTS, NUM, base, show, read, fit, cmp, DAY } = Q;
  const copy = o => JSON.parse(JSON.stringify(o));
  const TS = Q.TYPE.timestamptz, FLOAT = 'double precision';
  const API = ['anon', 'authenticated', 'service_role'], ROLES = ['postgres', ...API];
  const empty = () => ({ t: {}, v: {}, f: {}, y: {}, sc: { public: { anon: 'U', authenticated: 'U', service_role: 'U' }, auth: { anon: 'U', authenticated: 'U', service_role: 'U' } }, q: {}, p: {}, c: 0 });
  const keyOf = (s, n) => `${s || 'public'}.${n}`, bare = k => k.replace(/^public\./, ''), last = k => k.slice(k.indexOf('.') + 1), schemaOf = k => k.slice(0, k.indexOf('.'));

  // Les expressions rangées sous forme de texte ne sont relues qu'une fois
  const memo = new Map();
  const exprOf = src => { if (!memo.has(src)) memo.set(src, Q.parser(src).expr()); return memo.get(src); };
  const queryOf = src => { const k = 'q:' + src; if (!memo.has(k)) memo.set(k, Q.parse(src)[0]); return memo.get(k); };

  // Une table trop grande pour être écrite dans l'état : ses lignes sont recalculées, toujours les mêmes
  const BIG = new Map();
  function rowsOf(t) {
    if (!t.big) return t.rows;
    if (!BIG.has(t.big)) { const L = []; let x = 12345; for (let i = 1; i <= t.big; i++) { x = (x * 1103515245 + 12345) % 2147483648; L.push([i, i, Math.round(x / 2147483648 * 1000), 'clic']); } BIG.set(t.big, L); }
    return BIG.get(t.big);
  }

  // Un identifiant « au hasard », mais toujours le même à la même étape
  function uuidOf(n) { let h = 2166136261 ^ n, s = ''; for (let i = 0; s.length < 32; i++) { h = Math.imul(h ^ (i + 7), 16777619) >>> 0; h ^= h >>> 13; s += (h >>> 0).toString(16).padStart(8, '0'); } s = s.slice(0, 12) + '4' + s.slice(13, 16) + '89ab'[parseInt(s[16], 16) % 4] + s.slice(17, 32); return s.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'); }

  // ------------------------------------------------------------------------
  // Les fonctions : { sig, ret, f, loose } ; loose : appelée même avec un argument NULL
  // ------------------------------------------------------------------------
  const FN = {}, def = (names, sig, ret, f, x = {}) => names.split(' ').forEach(n => (FN[n] = FN[n] || []).push({ sig, ret, f, ...x }));
  const T = 'text', I = 'integer', N = 'numeric', D = FLOAT, J = 'jsonb';
  const chars = s => [...s];
  def('upper', [T], T, a => a.toUpperCase()); def('lower', [T], T, a => a.toLowerCase());
  def('length char_length character_length', [T], I, a => chars(a).length); def('octet_length', [T], I, a => new TextEncoder().encode(a).length);
  def('trim btrim', [T], T, a => a.replace(/^ +| +$/g, '')); def('ltrim', [T], T, a => a.replace(/^ +/, '')); def('rtrim', [T], T, a => a.replace(/ +$/, ''));
  def('substring substr', [T, I], T, (a, i) => chars(a).slice(Math.max(0, i - 1)).join('')); def('substring substr', [T, I, I], T, (a, i, n) => chars(a).slice(Math.max(0, i - 1), Math.max(0, i - 1 + n)).join(''));
  def('left', [T, I], T, (a, n) => chars(a).slice(0, n < 0 ? n : Math.max(0, n)).join('')); def('right', [T, I], T, (a, n) => (n === 0 ? '' : chars(a).slice(-n).join('')));
  def('replace', [T, T, T], T, (a, b, c) => (b ? a.split(b).join(c) : a)); def('split_part', [T, T, I], T, (a, b, n) => a.split(b).at(n > 0 ? n - 1 : n) || '');
  def('initcap', [T], T, a => a.toLowerCase().replace(/[\p{L}\p{N}]+/gu, w => w[0].toUpperCase() + w.slice(1))); def('reverse', [T], T, a => chars(a).reverse().join('')); def('repeat', [T, I], T, (a, n) => a.repeat(Math.max(0, n)));
  def('starts_with', [T, T], 'boolean', (a, b) => a.startsWith(b)); def('strpos position', [T, T], I, (a, b) => { const i = a.indexOf(b); return i < 0 ? 0 : chars(a.slice(0, i)).length + 1; });
  def('lpad', [T, I, T], T, (a, n, p) => (chars(a).length >= n ? chars(a).slice(0, n).join('') : a.padStart(n, p))); def('rpad', [T, I, T], T, (a, n, p) => (chars(a).length >= n ? chars(a).slice(0, n).join('') : a.padEnd(n, p)));
  def('string_to_array', [T, T], 'text[]', (a, s) => (a === '' ? [] : a.split(s))); def('array_to_string', ['anyarray', T], T, (a, s, x) => a.filter(v => v !== null).map(v => show(v, x.t[0].slice(0, -2))).join(s));
  def('array_length', ['anyarray', I], I, (a, d) => (d !== 1 || !a.length ? null : a.length)); def('cardinality', ['anyarray'], I, a => a.length); def('array_append', ['anyarray', 'any'], x => x[0], (a, v) => [...a, v], { loose: true });
  const same = x => x[0];
  def('abs', ['num'], same, (a, x) => (x.t[0] === N ? a.replace(/^-/, '') : Math.abs(a)));
  def('round', [N], N, a => Num.text(Num.round(Num.of(a), 0))); def('round', [N, I], N, (a, n) => Num.text(Num.round(Num.of(a), n))); def('round', [D], D, a => { const r = Math.round(a); return Math.abs(a % 1) === 0.5 ? 2 * Math.round(a / 2) : r; });
  def('trunc', [N], N, a => Num.text(Num.trunc(Num.of(a), 0))); def('trunc', [N, I], N, (a, n) => Num.text(Num.trunc(Num.of(a), n)));
  def('ceil ceiling', [N], N, a => { const n = Num.of(a), t = Num.trunc(n, 0); return Num.text(Num.cmp(t, n) < 0 ? { i: t.i + 1n, s: 0 } : t); }); def('floor', [N], N, a => { const n = Num.of(a), t = Num.trunc(n, 0); return Num.text(Num.cmp(t, n) > 0 ? { i: t.i - 1n, s: 0 } : t); });
  def('ceil ceiling', [D], D, a => Math.ceil(a)); def('floor', [D], D, a => Math.floor(a)); def('sqrt', [D], D, a => Math.sqrt(a)); def('mod', [I, I], I, (a, b) => a % b);
  def('random', [], D, () => unsure('random()')); def('gen_random_uuid', [], 'uuid', x => { x.S.db.c++; return uuidOf(x.S.db.c + x.S.seed); }, { vol: true });
  def('now transaction_timestamp statement_timestamp clock_timestamp current_timestamp', [], TS, x => x.S.now); def('current_date', [], 'date', x => Math.floor(x.S.now / DAY));
  def('version', [], T, () => 'PostgreSQL 16.16 (Debian) on x86_64-pc-linux-gnu, 64-bit'); def('current_user current_role', [], 'name', x => x.S.role); def('session_user', [], 'name', () => 'postgres'); def('current_database', [], 'name', () => 'tp'); def('current_schema', [], 'name', () => 'public'); def('pg_backend_pid', [], I, () => 4242);
  def('current_setting', [T], T, (n, x) => { const v = x.S.setting(n); return v === undefined ? fail('42704', `unrecognized configuration parameter "${n}"`) : v; }); def('current_setting', [T, 'boolean'], T, (n, b, x) => { const v = x.S.setting(n); return v === undefined ? b ? null : fail('42704', `unrecognized configuration parameter "${n}"`) : v; });
  def('set_config', [T, T, 'boolean'], T, (n, v, l, x) => { x.S.set(n, v, l); return v; });
  def('auth.uid', [], 'uuid', x => x.S.uid()); def('auth.role', [], T, x => { const c = x.S.claims(); return c && c.role ? c.role : 'anon'; });
  const TRUNC = { minute: d => d - d % 60000, hour: d => d - d % 3600000, day: d => Math.floor(d / DAY) * DAY, month: d => { const x = new Date(d); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1); }, year: d => Date.UTC(new Date(d).getUTCFullYear(), 0, 1), week: d => { const n = Math.floor(d / DAY); return (n - (n + 3) % 7) * DAY; } };
  def('date_trunc', [T, TS], TS, (u, d) => (TRUNC[u] || (() => unsure('date_trunc ' + u)))(d));
  const PART = { year: d => d.getUTCFullYear(), month: d => d.getUTCMonth() + 1, day: d => d.getUTCDate(), hour: d => d.getUTCHours(), minute: d => d.getUTCMinutes(), dow: d => d.getUTCDay(), isodow: d => d.getUTCDay() || 7 };
  def('extract', [T, TS], N, (u, d) => String((PART[u] || (() => unsure('extract ' + u)))(new Date(d))));
  def('to_char', [TS, T], T, (d, f) => { const x = new Date(d), p = n => String(n).padStart(2, '0'); if (/[^YMDHI24S/:\- ]/.test(f)) unsure('to_char ' + f); return f.replace(/YYYY|MM|DD|HH24|MI|SS/g, k => ({ YYYY: x.getUTCFullYear(), MM: p(x.getUTCMonth() + 1), DD: p(x.getUTCDate()), HH24: p(x.getUTCHours()), MI: p(x.getUTCMinutes()), SS: p(x.getUTCSeconds()) }[k])); });
  def('concat', ['...any'], T, (...a) => { const x = a.pop(); return a.map((v, i) => show(v, x.t[i])).join(''); }, { loose: true });
  def('concat_ws', [T, '...any'], T, (s, ...a) => { const x = a.pop(); return s === null ? null : a.map((v, i) => (v === null ? null : show(v, x.t[i + 1]))).filter(v => v !== null).join(s); }, { loose: true });
  def('format', [T, '...any'], T, (f, ...a) => { const x = a.pop(); let i = 0; if (/%[^sIL%]/.test(f)) unsure('format'); return f.replace(/%([sIL%])/g, (m, k) => { if (k === '%') return '%'; const v = show(a[i], x.t[++i]); return k === 'I' ? Q.quoteId(v) : k === 'L' ? `'${v.replace(/'/g, '\'\'')}'` : v; }); }, { loose: true });
  def('jsonb_typeof', [J], T, a => (a.j === null ? 'null' : Array.isArray(a.j) ? 'array' : typeof a.j)); def('jsonb_array_length', [J], I, a => (Array.isArray(a.j) ? a.j.length : fail('22023', `cannot get array length of a${typeof a.j === 'object' ? ' non-array' : ' scalar'}`)));
  const setPath = (v, p, n, add) => { if (!p.length) return n; const o = Array.isArray(v) ? [...v] : { ...v }, k = Array.isArray(v) ? (Number(p[0]) + v.length * (Number(p[0]) < 0 ? 1 : 0)) : p[0]; if (v === null || typeof v !== 'object') return v; if (p.length > 1 && !(k in o)) return v; if (!(k in o) && !add) return v; o[k] = setPath(o[k], p.slice(1), n, add); return o; };
  def('jsonb_set', [J, 'text[]', J], J, (a, p, n) => ({ j: setPath(a.j, p, n.j, true) })); def('jsonb_set', [J, 'text[]', J, 'boolean'], J, (a, p, n, c) => ({ j: setPath(a.j, p, n.j, c) }));
  const toJson = (v, t) => { const b = base(t); if (v === null || v === undefined) return null; if (b.endsWith('[]')) return v.map(x => toJson(x, b.slice(0, -2))); if (b === 'json' || b === 'jsonb') return v.j; if (b === 'boolean') return v; if (b === N) return Object.assign(Number(v), {}); if (isNum(b)) return v; if (/^timestamp/.test(b)) return show(v, t).replace(' ', 'T').replace(/\+00$/, '+00:00'); if (b === 'record') return Object.fromEntries(v.v.map((x, i) => [v.n[i], toJson(x, v.t[i])])); return show(v, t); };
  const build = (a, x) => { if (a.length % 2) fail('22023', 'argument list must have even number of elements', { hint: `The arguments of ${x.fn}() must consist of alternating keys and values.` }); const o = {}; for (let i = 0; i < a.length; i += 2) o[show(a[i], x.t[i])] = toJson(a[i + 1], x.t[i + 1]); return o; };
  def('jsonb_build_object', ['...any'], J, (...a) => { const x = a.pop(); return { j: build(a, x) }; }, { loose: true }); def('to_jsonb', ['any'], J, (a, x) => ({ j: toJson(a, x.t[0]) }));
  def('to_tsvector', [T, T], 'tsvector', (c, s) => Q.vector(c, s)); def('to_tsquery', [T, T], 'tsquery', (c, s) => Q.tsquery(c, s, 'to')); def('websearch_to_tsquery', [T, T], 'tsquery', (c, s) => Q.tsquery(c, s, 'web')); def('plainto_tsquery', [T, T], 'tsquery', (c, s) => Q.tsquery(c, s, 'plain')); def('ts_rank', ['tsvector', 'tsquery'], 'real', (v, q) => Q.rank(v, q));
  def('pg_sleep', [D], 'void', () => ''); def('nextval', ['regclass'], 'bigint', (n, x) => x.S.next(n)); def('currval', [T], 'bigint', () => unsure('currval')); def('setval', [T, I, 'boolean'], 'bigint', (n, v, c, x) => { x.S.db.q[keyOf(n.includes('.') ? n.split('.')[0] : null, n.split('.').pop())] = [v, c ? 1 : 0]; return v; });
  const AGG = {
    count: t => ({ t: 'bigint', f: L => L.length }),
    sum: ([t]) => { if (base(t) === N || t === 'bigint') return { t: N, f: L => (L.length ? Num.text(L.reduce((a, v) => Num.add(a, Num.of(v)), { i: 0n, s: 0 })) : null) }; if (INTS.includes(t)) return { t: 'bigint', f: L => (L.length ? L.reduce((a, v) => a + v, 0) : null) }; if (t === D) return { t: D, f: L => (L.length ? L.reduce((a, v) => a + v, 0) : null) }; return null; },
    avg: ([t]) => (isNum(base(t)) && t !== D ? { t: N, f: L => (L.length ? Num.text(Num.div(L.reduce((a, v) => Num.add(a, Num.of(v)), { i: 0n, s: 0 }), Num.of(L.length))) : null) } : t === D ? { t: D, f: L => (L.length ? L.reduce((a, v) => a + v, 0) / L.length : null) } : null),
    min: ([t]) => (/^(boolean|jsonb|uuid)$/.test(t) ? null : { t: t === 'unknown' ? T : base(t), f: L => (L.length ? L.reduce((a, v) => (cmp(v, a, t) < 0 ? v : a)) : null) }), max: ([t]) => (/^(boolean|jsonb|uuid)$/.test(t) ? null : { t: t === 'unknown' ? T : base(t), f: L => (L.length ? L.reduce((a, v) => (cmp(v, a, t) > 0 ? v : a)) : null) }),
    bool_and: ([t]) => (t === 'boolean' ? { t, f: L => (L.length ? L.every(Boolean) : null) } : null), bool_or: ([t]) => (t === 'boolean' ? { t, f: L => (L.length ? L.some(Boolean) : null) } : null),
    string_agg: ([t, s]) => ((isText(t) || t === 'unknown') && s ? { t: T, f: (L, A) => (L.length ? L.map((v, i) => (i ? A[i][1] : '') + v).join('') : null) } : null),
    array_agg: ([t]) => ({ t: base(t) + '[]', nulls: true, f: L => (L.length ? L : null) }),
    jsonb_agg: ([t]) => ({ t: J, nulls: true, f: L => (L.length ? { j: L.map(v => toJson(v, t)) } : null) })
  };
  const WIN = {
    row_number: () => 'bigint', rank: () => 'bigint', dense_rank: () => 'bigint', ntile: () => I, percent_rank: () => D, lag: t => t[0], lead: t => t[0], first_value: t => t[0], last_value: t => t[0]
  };

  // --- D'un type à l'autre ---
  // Conversion sans la demander : null si elle n'existe pas
  function implicit(from, to) {
    const a = base(from), b = base(to);
    if (a === b) return v => v;
    if (isNum(a) && isNum(b) && NUM.indexOf(b) > NUM.indexOf(a)) return convert(a, b);
    if (isText(a) && isText(b)) return v => v;
    if (a === 'date' && b === TS) return v => v * DAY;
    if (a === 'timestamp without time zone' && b === TS) return v => v;
    return null;
  }
  function convert(from, to, X) {
    const a = base(from), b = base(to), enums = X && X.db.y;
    if (a === b) return v => (v === null ? null : fit(v, to));
    if (isNum(a) && isNum(b)) {
      if (b === N) return v => (v === null ? null : fit(String(v), to));
      if (INTS.includes(b)) return v => { if (v === null) return null; const n = a === N ? Number(Num.text(Num.round(Num.of(v), 0))) : INTS.includes(a) ? v : Math.abs(v % 1) === 0.5 ? 2 * Math.round(v / 2) : Math.round(v); if (b === I && Math.abs(n) > 2147483647) fail('22003', 'integer out of range'); return n; };
      return v => (v === null ? null : Number(v));
    }
    if (isText(b)) return v => (v === null ? null : fit(a === 'boolean' ? String(v) : show(v, from), to));
    if (isText(a) || a === 'unknown') return v => (v === null ? null : read(v, to, undefined, enums));
    if (a === 'boolean' && b === I) return v => (v === null ? null : Number(v));
    if (a === I && b === 'boolean') return v => (v === null ? null : v !== 0);
    if (isTime(a) && b === 'date') return v => (v === null ? null : Math.floor(v / DAY));
    if (a === 'date' && isTime(b)) return v => (v === null ? null : v * DAY);
    if (isTime(a) && isTime(b)) return v => v;
    if (a === 'json' && b === J) return v => (v === null ? null : { j: v.j });
    if (a === J && b === 'json') return v => (v === null ? null : { j: v.j, raw: Q.jsonText(v.j) });
    if (a === J && isNum(b)) return v => (v === null ? null : typeof v.j === 'number' ? convert(N, to)(String(v.j)) : fail('22023', `cannot cast jsonb ${v.j === null ? 'null' : typeof v.j} to type ${b}`));
    if (a === J && b === 'boolean') return v => (v === null ? null : typeof v.j === 'boolean' ? v.j : fail('22023', `cannot cast jsonb ${v.j === null ? 'null' : typeof v.j} to type boolean`));
    if (a.endsWith('[]') && b.endsWith('[]')) { const f = convert(a.slice(0, -2), b.slice(0, -2), X); return f && (v => (v === null ? null : v.map(f))); }
    return null;
  }

  function distance(a, b) { const p = Array.from({ length: b.length + 1 }, (x, i) => i); for (let i = 1; i <= a.length; i++) { let d = p[0]; p[0] = i; for (let j = 1; j <= b.length; j++) { const t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, d + (a[i - 1] === b[j - 1] ? 0 : 1)); d = t; } } return p[b.length]; }
  const strip = e => JSON.stringify(e, (k, v) => (k === 'p' || k === 'tp' || k === 'own' || k === 'as' ? undefined : v));
  const TAGGED = { integer: 'int4', bigint: 'int8', smallint: 'int2', boolean: 'bool', 'timestamp with time zone': 'timestamptz', 'timestamp without time zone': 'timestamp', 'character varying': 'varchar', 'double precision': 'float8', real: 'float4' };

  // ------------------------------------------------------------------------
  // Une session : un rôle, des réglages, une transaction peut-être ouverte
  // ------------------------------------------------------------------------
  class Session {
    constructor(db, { now = Date.UTC(2026, 11, 10, 10), seed = 0, role = 'postgres', vars = {} } = {}) {
      this.db = db; this.now = now; this.seed = seed; this.role = role; this.base = { role, vars: { ...vars } }; this.vars = { ...vars }; this.tx = null; this.notes = []; this.depth = 0; this.act = null; this.fns = 0;
    }
    note(level, msg, more = {}) { this.notes.push({ level, msg, ...more }); }
    setting(n) { if (n === 'role') return this.role; if (n === 'search_path') return '"$user", public'; return this.vars[n.toLowerCase()]; }
    set(n, v, local) {
      if (!this.tx && local) return;
      this.vars[n.toLowerCase()] = v; if (!local) (this.tx ? this.tx.keep.vars : this.base.vars)[n.toLowerCase()] = v;
    }
    claims() { const v = this.vars['request.jwt.claims']; if (!v) return null; try { return JSON.parse(v); } catch (e) { return fail('22P02', 'invalid input syntax for type json', { detail: `Token "${v}" is invalid.` }); } }
    uid() { const c = this.claims(); return c && c.sub ? read(c.sub, 'uuid') : null; }
    bypass(role = this.role) { return role === 'postgres' || role === 'service_role'; }
    next(n) { const k = keyOf(n.includes('.') ? n.split('.')[0] : null, n.split('.').pop()), q = this.db.q[k]; if (!q) fail('42P01', `relation "${n}" does not exist`); if (this.role !== 'postgres' && schemaOf(k) !== 'public') fail('42501', `permission denied for sequence ${last(k)}`); if (q[1]) q[0]++; else q[1] = 1; return q[0]; }

    // --- Les droits ---
    can(o, pr, role = this.role) { return role === 'postgres' || ((o.acl || {})[role] || '').includes(pr) || ((o.acl || {})[''] || '').includes(pr); }
    schema(s, pos) { const o = this.db.sc[s]; if (!o) return false; if (this.role !== 'postgres' && !(o[this.role] || '').includes('U')) fail('42501', `permission denied for schema ${s}`, { pos }); return true; }
    owner(o, what) { if (this.role !== 'postgres') fail('42501', `must be owner of ${what}`); return o; }
    table(q, { soft, view } = {}) {
      const k = keyOf(q.s, q.n), t = this.db.t[k];
      if (q.s && !this.schema(q.s, q.p)) { if (soft) return null; fail(view ? '42P01' : '42P01', `relation "${q.s}.${q.n}" does not exist`, { pos: q.p }); }
      if (!t && !soft) { if (this.db.v[k]) return null; fail('42P01', `relation "${q.s ? q.s + '.' : ''}${q.n}" does not exist`, { pos: q.p }); }
      return t ? { k, t } : null;
    }

    // --- Les politiques : chaque ligne passe, ou non ---
    policies(t, cmd) { return t.pol.filter(p => (p.cmd === cmd || p.cmd === 'ALL') && (!p.to || p.to.includes(this.role) || p.to.includes('public'))); }
    guarded(t) { return t.rls && !this.bypass(); }
    scopeOf(k, t, as) { return { tb: [{ as: as || last(k), cols: t.cols, k }] }; }
    judge(k, t, cmd, src) {
      const L = this.policies(t, cmd).map(p => { const s = src(p); return s ? { p, b: this.cond(exprOf(s), this.scopeOf(k, t), 'POLICY') } : { p, b: () => true }; });
      const ok = L.filter(x => !x.p.strict), and = L.filter(x => x.p.strict);
      return { who: ok.map(x => x.p.n), test: row => ({ ok: ok.some(x => x.b({ v: [row] }) === true) && !and.some(x => x.b({ v: [row] }) !== true), by: ok.filter(x => x.b({ v: [row] }) === true).map(x => x.p.n), no: (and.find(x => x.b({ v: [row] }) !== true) || { p: {} }).p.n }) };
    }
    see(k, t, cmds = ['SELECT']) { // les lignes que ce rôle peut voir, modifier ou supprimer
      const rows = rowsOf(t); if (!this.guarded(t)) return { rows, hid: [], by: {} };
      if (this.fns++ > 60) fail('42P17', `infinite recursion detected in policy for relation "${last(k)}"`);
      const J = cmds.map(c => this.judge(k, t, c, p => p.using)), hid = [], by = {}, L = rows.filter(r => { const v = J.map(j => j.test(r)), ok = v.every(x => x.ok); if (ok) by[r[0]] = v[0].by; else hid.push(r[0]); return ok; });
      this.fns--;
      return { rows: L, hid, by, pol: J[0].who };
    }
    wrote(k, t, row, cmd, reads) { // with check, avant toute contrainte
      if (!this.guarded(t)) return;
      const j = this.judge(k, t, cmd, p => p.check || (cmd === 'INSERT' && p.cmd !== 'ALL' ? null : p.using)).test(row), miss = x => { this.act.wall = { k, row: [...row], cmd, pol: this.policies(t, cmd).map(p => p.n) }; fail('42501', `new row violates row-level security policy ${x ? `"${x}" ` : ''}for table "${last(k)}"`); };
      if (!j.ok) miss(j.no);
      if (reads) { const s = this.judge(k, t, 'SELECT', p => p.using).test(row); if (!s.ok) miss(s.no); }
    }

    // ----------------------------------------------------------------------
    // Une expression : son type, et comment la calculer
    // sc : { tb: [{ as, cols, k }], outer, params, group, wins, where }
    // ----------------------------------------------------------------------
    cond(e, sc, where) { const b = this.to(this.bind(e, sc), 'boolean', () => fail('42804', `argument of ${where} must be type boolean, not type ${base(b.t)}`, { pos: e.p })); return env => b.f(env); }
    // Un texte entre guillemets prend le type qu'on attend de lui
    to(b, t, no) { if (b.t === 'unknown') { if (b.lit === undefined) return { t, f: b.f }; const v = read(b.lit, t, b.p, this.db.y); return { t, f: () => v }; } const f = implicit(b.t, t); if (!f) return no ? no() : null; return b.t === t ? b : { t, f: env => { const v = b.f(env); return v === null ? null : f(v); } }; }
    type(n, p) { const b = base(n).replace(/\[\]$/, ''); if (Object.values(Q.TYPE).includes(b)) return n; const k = keyOf(b.includes('.') ? b.split('.')[0] : null, b.split('.').pop()); if (!this.db.y[k]) fail('42704', `type "${b}" does not exist`, { pos: p }); return n.replace(b, bare(k)); }

    column(e, sc) {
      for (let s = sc, up = 0; s; s = s.outer, up++) {
        const hit = [];
        (s.tb || []).forEach((t, i) => { if (e.of && t.as !== e.of) return; const j = t.cols.findIndex(c => c.n === e.n); if (j >= 0 && !(t.hide && t.hide.includes(e.n) && !e.of)) hit.push([i, j, t]); });
        if (hit.length > 1) fail('42702', `column reference "${e.n}" is ambiguous`, { pos: e.p });
        if (hit.length) { const [i, j, t] = hit[0], n = up; return { t: t.cols[j].ty, f: env => { let x = env; for (let q = 0; q < n; q++) x = x.up; const r = x.v[i]; return r ? r[j + 1] ?? null : null; }, at: up ? null : [i, j], col: e.n }; }
        const v = s.params && s.params.find(p => (e.of ? p.rec && p.n === e.of : p.n === e.n));
        if (v) { const n = up, get = env => { let x = env; for (let q = 0; q < n; q++) x = x.up; return x.vars; }; if (e.of) { const j = v.cols.findIndex(c => c.n === e.n); if (j < 0) fail('42703', `record "${e.of}" has no field "${e.n}"`); return { t: v.cols[j].ty, f: env => { const r = get(env)[v.n]; return r ? r[j + 1] ?? null : fail('55000', `record "${v.n}" is not assigned yet`); } }; } return { t: v.ty, f: env => get(env)[v.n] ?? null }; }
        if (e.of && (s.tb || []).some(t => t.as === e.of)) { if (s.tb.find(t => t.as === e.of).sys) unsure('colonne système ' + e.n); fail('42703', `column ${e.of}.${e.n} does not exist`, { pos: e.p, ...this.near(e, s) }); }
      }
      if (e.of) { const all = []; for (let s = sc; s; s = s.outer) all.push(...(s.tb || [])); const t = all.find(x => x.k && last(x.k) === e.of); if (t) fail('42P01', `invalid reference to FROM-clause entry for table "${e.of}"`, { pos: e.p, hint: `Perhaps you meant to reference the table alias "${t.as}".` }); fail('42P01', `missing FROM-clause entry for table "${e.of}"`, { pos: e.p }); }
      if ((sc.tb || []).some(t => t.sys)) unsure('colonne système ' + e.n);
      return fail('42703', `column "${e.n}" does not exist`, { pos: e.p, ...this.near(e, sc) });
    }
    near(e, sc) {
      const L = []; let best = 4;
      for (let s = sc; s; s = s.outer) (s.tb || []).forEach(t => { if (e.of && t.as !== e.of) return; t.cols.forEach(c => { const d = distance(e.n, c.n); if (d > 3 || d > e.n.length / 2 || d > best) return; if (d < best) { best = d; L.length = 0; } L.push(`"${t.as}.${c.n}"`); }); });
      return L.length === 1 ? { hint: `Perhaps you meant to reference the column ${L[0]}.` } : L.length === 2 ? { hint: `Perhaps you meant to reference the column ${L[0]} or the column ${L[1]}.` } : {};
    }

    bind(e, sc) {
      const B = x => this.bind(x, sc), g = sc.group;
      if (g && !g.inside) {
        const k = strip(e), i = g.keys.findIndex(x => x.k === k || x.b.at && e.t === 'col' && (() => { try { const c = this.column(e, { ...sc, group: null }); return c.at && c.at.join() === x.b.at.join(); } catch (q) { return false; } })());
        if (i >= 0) return { ...g.keys[i].b, f: env => env.keys[i], at: undefined, col: g.keys[i].b.col };
      }
      switch (e.t) {
        case 'num': return /^-?\d+$/.test(e.v) ? Math.abs(Number(e.v)) <= 2147483647 ? { t: I, f: () => Number(e.v), n: Number(e.v) } : Number.isSafeInteger(Number(e.v)) ? { t: 'bigint', f: () => Number(e.v) } : { t: N, f: () => e.v } : { t: N, f: () => Num.text(Num.of(e.v)) };
        case 'str': return { t: 'unknown', lit: e.v, p: e.p, f: () => e.v };
        case 'null': return { t: 'unknown', f: () => null };
        case 'bool': return { t: 'boolean', f: () => e.v };
        case 'param': { const v = (sc.params || [])[e.i - 1]; if (!v) fail('42P02', `there is no parameter $${e.i}`, { pos: e.p }); return this.column({ n: v.n, p: e.p, only: true }, { params: sc.params }); }
        case 'col': {
          const c = this.column(e, sc);
          if (g && !g.inside && c.at) { const t = sc.tb[c.at[0]]; if (!(t.pk && t.pk.every(p => g.keys.some(k => k.b.at && k.b.at[0] === c.at[0] && t.cols[k.b.at[1]].n === p)))) fail('42803', `column "${t.as}.${e.n}" must appear in the GROUP BY clause or be used in an aggregate function`, { pos: e.p }); }
          return c;
        }
        case 'star': return unsure('table.*');
        case 'and': case 'or': { const w = e.t.toUpperCase(), l = this.cond(e.l, sc, w), r = this.cond(e.r, sc, w), stop = e.t === 'or'; return { t: 'boolean', f: env => { const a = l(env); if (a === stop) return stop; const b = r(env); return b === stop ? stop : a === null || b === null ? null : !stop; } }; }
        case 'not': { const x = this.cond(e.e, sc, 'NOT'); return { t: 'boolean', f: env => { const v = x(env); return v === null ? null : !v; } }; }
        case 'isnull': { const x = B(e.e); return { t: 'boolean', f: env => (x.f(env) === null) !== !!e.no }; }
        case 'isbool': { const x = this.cond(e.e, sc, `IS ${e.no ? 'NOT ' : ''}${String(e.v).toUpperCase()}`); return { t: 'boolean', f: env => (x(env) === e.v) !== !!e.no }; }
        case 'distinct': { const x = this.pair('=', B(e.l), B(e.r), e.p); return { t: 'boolean', f: env => { const a = x.l.f(env), b = x.r.f(env), eq = a === null || b === null ? a === b : cmp(a, b, x.ty) === 0; return eq === !!e.no; } }; }
        case 'neg': { const x = B(e.e); if (!isNum(base(x.t))) fail('42883', `operator does not exist: - ${x.t}`, { pos: e.p, hint: 'No operator matches the given name and argument type. You might need to add an explicit type cast.' }); return { t: x.t, f: env => { const v = x.f(env); return v === null ? null : typeof v === 'string' ? Num.text({ i: -Num.of(v).i, s: Num.of(v).s }) : -v; } }; }
        case 'bin': return this.binary(e, B(e.l), B(e.r));
        case 'like': { const no = () => fail('42883', `operator does not exist: ${B(e.l).t} ${e.no ? '!' : ''}~~${e.op === 'ilike' ? '*' : ''} ${B(e.r).t}`, { pos: e.p, hint: 'No operator matches the given name and argument types. You might need to add explicit type casts.' }), l = this.to(B(e.l), T, no), r = this.to(B(e.r), T, no); return { t: 'boolean', f: env => { const a = l.f(env), b = r.f(env); if (a === null || b === null) return null; const re = new RegExp('^' + b.replace(/\\(.)|[.*+?^${}()|[\]]|%|_/gs, (m, q) => (q ? q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : m === '%' ? '.*' : m === '_' ? '.' : '\\' + m)) + '$', 'su' + (e.op === 'ilike' ? 'i' : '')); return re.test(a) !== !!e.no; } }; }
        case 'in': { const l = B(e.e), L = e.l.map(x => this.pair('=', l, B(x), e.p)); return { t: 'boolean', f: env => { let nul = false; for (const x of L) { const a = x.l.f(env), b = x.r.f(env); if (a === null || b === null) { nul = true; continue; } if (cmp(a, b, x.ty) === 0) return !e.no; } return nul ? null : !!e.no; } }; }
        case 'between': return this.bind({ t: 'and', p: e.p, l: { t: 'bin', op: '>=', l: e.e, r: e.a, p: e.p }, r: { t: 'bin', op: '<=', l: e.e, r: e.b, p: e.p } }, sc) && (() => { const x = this.bind({ t: 'and', l: { t: 'bin', op: '>=', l: e.e, r: e.a, p: e.p }, r: { t: 'bin', op: '<=', l: e.e, r: e.b, p: e.p } }, sc); return e.no ? { t: 'boolean', f: env => { const v = x.f(env); return v === null ? null : !v; } } : x; })();
        case 'cast': {
          const t = this.type(e.to, e.tp), x = B(e.e);
          if (x.t === 'unknown' && x.lit !== undefined) { const v = read(x.lit, t, x.p, this.db.y); return { t, f: () => v }; }
          if (x.t === 'unknown') return { t, f: x.f };
          const f = convert(x.t, t, this); if (!f) fail('42846', `cannot cast type ${base(x.t)} to ${base(t)}`, { pos: e.p });
          return { t, f: env => f(x.f(env)), col: x.col };
        }
        case 'case': {
          const w = e.w.map(([c, r]) => [e.e ? B({ t: 'bin', op: '=', l: e.e, r: c, p: c.p }) : { f: this.cond(c, sc, 'CASE/WHEN') }, B(r)]), z = e.z ? B(e.z) : { t: 'unknown', f: () => null }, r = this.common([...w.map(x => x[1]), z], 'CASE');
          return { t: r.t, f: env => { const i = w.findIndex(x => x[0].f(env) === true); return r.l[i < 0 ? w.length : i].f(env); } };
        }
        case 'array': { if (!e.l.length) fail('42P18', 'cannot determine type of empty array', { pos: e.p, hint: 'Explicitly cast to the desired type, for example ARRAY[]::integer[].' }); const r = this.common(e.l.map(B), 'ARRAY'); return { t: base(r.t) + '[]', f: env => r.l.map(x => x.f(env)) }; }
        case 'at': { const x = B(e.e), i = this.to(B(e.i), I); if (!i) unsure('indice'); if (!x.t.endsWith('[]')) fail('42804', `cannot subscript type ${base(x.t)} because it does not support subscripting`, { pos: e.e.p }); return { t: x.t.slice(0, -2), f: env => { const a = x.f(env), n = i.f(env); return a === null || n === null ? null : a[n - 1] ?? null; }, col: x.col }; }
        case 'sub': { const q = this.plan(e.q, sc); if (q.cols.length !== 1) fail('42601', 'subquery must return only one column', { pos: e.p }); return { t: q.cols[0].ty, f: env => { const L = q.run(env); if (L.length > 1) fail('21000', 'more than one row returned by a subquery used as an expression'); return L.length ? L[0][1] : null; }, col: q.cols[0].n }; }
        case 'exists': { const q = this.plan(e.q, sc); return { t: 'boolean', f: env => q.run(env).length > 0 }; }
        case 'insub': { const q = this.plan(e.q, sc); if (q.cols.length !== 1) fail('42601', 'subquery has too many columns', { pos: e.p }); const x = this.pair('=', B(e.e), { t: q.cols[0].ty, f: env => env }, e.p); return { t: 'boolean', f: env => { const a = x.l.f(env), L = q.run(env); if (!L.length) return !!e.no; if (a === null) return null; let nul = false; for (const r of L) { const b = x.r.f(r[1]); if (r[1] === null) { nul = true; continue; } if (cmp(a, b, x.ty) === 0) return !e.no; } return nul ? null : !!e.no; } }; }
        case 'any': {
          if (e.r.t === 'sub') { if (e.op !== '=' || e.all) unsure('any(select)'); return this.bind({ t: 'insub', p: e.p, e: e.l, q: e.r.q }, sc); }
          const l = B(e.l), r = B(e.r); let el = r.t.endsWith('[]') ? r.t.slice(0, -2) : null, rf = r.f;
          if (r.t === 'unknown' && r.lit !== undefined) { el = l.t === 'unknown' ? T : base(l.t); const v = read(r.lit, el + '[]', r.p, this.db.y); rf = () => v; } if (!el) fail('42809', 'op ANY/ALL (array) requires array on right side', { pos: e.p });
          const x = this.pair(e.op, l, { t: el, f: v => v }, e.p), test = CMP[e.op];
          return { t: 'boolean', f: env => { const a = x.l.f(env), L = rf(env); if (a === null || L === null) return null; const v = L.map(b => (b === null ? null : test(cmp(a, x.r.f(b), x.ty)))); return e.all ? v.includes(false) ? false : v.includes(null) ? null : true : v.includes(true) ? true : v.includes(null) ? null : false; } };
        }
        case 'fn': return this.call(e, sc);
        default: return unsure('expression ' + e.t);
      }
    }
    // Le type commun à plusieurs branches
    common(L, what) {
      let t = 'unknown'; L.forEach(b => { if (b.t === 'unknown') return; if (t === 'unknown' || t !== b.t && implicit(t, b.t) && !implicit(b.t, t)) t = b.t; else if (!implicit(b.t, t)) fail('42804', `${what} types ${base(t)} and ${base(b.t)} cannot be matched`, { pos: b.p }); else if (base(b.t) === base(t) && b.t !== t) t = base(t); });
      if (t === 'unknown') t = T;
      return { t, l: L.map(b => this.to(b, t) || unsure('type commun')) };
    }
    // Deux valeurs à comparer doivent avoir le même type
    pair(op, l, r, p) {
      const no = () => fail('42883', `operator does not exist: ${base(l.t)} ${op} ${base(r.t)}`, { pos: p, hint: 'No operator matches the given name and argument types. You might need to add explicit type casts.' });
      if (l.t === 'unknown' && r.t === 'unknown') return { l: this.to(l, T), r: this.to(r, T), ty: T };
      if (l.t === 'unknown') return { l: this.to(l, base(r.t)), r, ty: r.t };
      if (r.t === 'unknown') return { l, r: this.to(r, base(l.t)), ty: l.t };
      if (l.t === 'json' || r.t === 'json') no();
      if (implicit(r.t, l.t)) return { l, r: this.to(r, base(l.t)), ty: base(l.t) };
      if (implicit(l.t, r.t)) return { l: this.to(l, base(r.t)), r, ty: base(r.t) };
      return no();
    }
    binary(e, l, r) {
      const op = e.op, no = () => fail('42883', `operator does not exist: ${base(l.t)} ${op} ${base(r.t)}`, { pos: e.p, hint: 'No operator matches the given name and argument types. You might need to add explicit type casts.' });
      const both = (t, a, b, f) => ({ t, f: env => { const x = a.f(env), y = b.f(env); return x === null || y === null ? null : f(x, y); } });
      if (CMP[op]) { const x = this.pair(op, l, r, e.p); return both('boolean', x.l, x.r, (a, b) => CMP[op](cmp(a, b, x.ty))); }
      const lt = base(l.t), rt = base(r.t);
      if ('+-*/%^'.includes(op)) {
        if (isTime(lt) || isTime(rt) || lt === 'interval' || rt === 'interval') {
          if (lt === 'interval' && op === '+') return this.binary(e, r, l);
          if (isTime(lt) && (rt === 'interval' || rt === 'unknown')) { const d = this.to(r, 'interval'), s = op === '-' ? -1 : 1; if (!'+-'.includes(op)) no(); return both(lt === 'date' ? Q.TYPE.timestamp : lt, l, d, (a, v) => { const x = new Date(lt === 'date' ? a * DAY : a); if (v.m) { const day = x.getUTCDate(); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + s * v.m); x.setUTCDate(Math.min(day, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate())); } return x.getTime() + s * (v.d * DAY + v.ms); }); }
          if (lt === 'date' && INTS.includes(rt)) return both('date', l, r, (a, b) => (op === '-' ? a - b : a + b));
          if (lt === 'date' && rt === 'date' && op === '-') return both(I, l, r, (a, b) => a - b);
          if (isTime(lt) && isTime(rt) && op === '-') return both('interval', l, r, (a, b) => { const x = (lt === 'date' ? a * DAY : a) - (rt === 'date' ? b * DAY : b); return { m: 0, d: Math.trunc(x / DAY), ms: x % DAY }; });
          return unsure('calcul de dates');
        }
        if (lt === J && op === '-' && (rt === 'unknown' || isText(rt))) { const k = this.to(r, T); return both(J, l, k, (a, b) => { if (Array.isArray(a.j)) return { j: a.j.filter(x => x !== b) }; const o = { ...a.j }; delete o[b]; return { j: o }; }); }
        let t = lt === 'unknown' ? rt : rt === 'unknown' ? lt : NUM[Math.max(NUM.indexOf(lt), NUM.indexOf(rt))]; if (!isNum(t) || lt !== 'unknown' && !isNum(lt) || rt !== 'unknown' && !isNum(rt)) no(); if (op === '^' && t !== N) t = D;
        const a = this.to(l, t), b = this.to(r, t), zero = () => fail('22012', 'division by zero');
        if (t === N) { if (op === '^') unsure('puissance'); return both(N, a, b, (x, y) => { const p = Num.of(x), q = Num.of(y); if (op === '+') return Num.text(Num.add(p, q)); if (op === '-') return Num.text(Num.sub(p, q)); if (op === '*') return Num.text(Num.mul(p, q)); if (q.i === 0n) zero(); if (op === '/') return Num.text(Num.div(p, q)); const [m, n, s] = Num.pair(p, q); return Num.text({ i: m.i % n.i, s }); }); }
        return both(t, a, b, (x, y) => { const v = op === '+' ? x + y : op === '-' ? x - y : op === '*' ? x * y : op === '^' ? x ** y : y === 0 ? zero() : op === '%' ? x % y : INTS.includes(t) ? Math.trunc(x / y) : x / y; if (t === I && Math.abs(v) > 2147483647) fail('22003', 'integer out of range'); return v; });
      }
      if (op === '||') {
        if (lt === J || rt === J) { const a = this.to(l, J, no), b = this.to(r, J, no); return both(J, a, b, (x, y) => ({ j: Array.isArray(x.j) || Array.isArray(y.j) ? [].concat(x.j, y.j) : typeof x.j === 'object' && typeof y.j === 'object' ? { ...x.j, ...y.j } : unsure('||') })); }
        if (lt.endsWith('[]')) return rt.endsWith('[]') ? both(lt, l, r, (x, y) => [...x, ...y]) : both(lt, l, this.to(r, lt.slice(0, -2), no), (x, y) => [...x, y]);
        if (!isText(lt) && !isText(rt) && lt !== 'unknown' && rt !== 'unknown') no();
        const a = lt === 'unknown' ? this.to(l, T) : { f: env => { const v = l.f(env); return v === null ? null : isText(lt) ? v : lt === 'boolean' ? String(v) : show(v, l.t); } }, b = rt === 'unknown' ? this.to(r, T) : { f: env => { const v = r.f(env); return v === null ? null : isText(rt) ? v : rt === 'boolean' ? String(v) : show(v, r.t); } };
        return both(T, a, b, (x, y) => x + y);
      }
      if (['->', '->>'].includes(op)) {
        if (lt !== J && lt !== 'json') no();
        const k = rt === 'unknown' ? this.to(r, T) : r, get = (a, b) => (a.j === null || typeof a.j !== 'object' ? undefined : Array.isArray(a.j) ? typeof b === 'number' ? a.j.at(b) : undefined : typeof b === 'number' ? undefined : Object.hasOwn(a.j, b) ? a.j[b] : undefined);
        if (!isText(k.t) && !INTS.includes(base(k.t))) no();
        return op === '->' ? both(lt, l, k, (a, b) => { const v = get(a, b); return v === undefined ? null : { j: v }; }) : both(T, l, k, (a, b) => { const v = get(a, b); return v === undefined || v === null ? null : typeof v === 'string' ? v : lt === J ? Q.jsonText(v) : JSON.stringify(v); });
      }
      if (['#>', '#>>'].includes(op)) { const p = this.to(r, 'text[]', no); if (lt !== J) no(); const get = (a, b) => b.reduce((v, k) => (v === null || v === undefined || typeof v !== 'object' ? undefined : v[k]), a.j); return op === '#>' ? both(J, l, p, (a, b) => { const v = get(a, b); return v === undefined ? null : { j: v }; }) : both(T, l, p, (a, b) => { const v = get(a, b); return v === undefined || v === null ? null : typeof v === 'string' ? v : Q.jsonText(v); }); }
      if (op === '@>' || op === '<@') {
        const has = (a, b) => (Array.isArray(b) ? Array.isArray(a) && b.every(y => a.some(x => has(x, y))) : b && typeof b === 'object' ? a && typeof a === 'object' && !Array.isArray(a) && Object.keys(b).every(k => Object.hasOwn(a, k) && has(a[k], b[k])) : Array.isArray(a) ? a.includes(b) : a === b);
        const [x, y] = op === '@>' ? [l, r] : [r, l]; if (base(x.t) === J || base(y.t) === J) { const a = this.to(x, J, no), b = this.to(y, J, no); return both('boolean', a, b, (p, q) => has(p.j, q.j)); }
        const t = x.t === 'unknown' ? y.t : x.t; if (!t.endsWith('[]')) no(); return both('boolean', this.to(x, t, no), this.to(y, t, no), (p, q) => q.every(v => p.some(w => cmp(v, w, t.slice(0, -2)) === 0)));
      }
      if (op === '?') { if (lt !== J) no(); return both('boolean', l, this.to(r, T, no), (a, b) => (Array.isArray(a.j) ? a.j.includes(b) : a.j !== null && typeof a.j === 'object' ? Object.hasOwn(a.j, b) : a.j === b)); }
      if (op === '@@') { if (lt !== 'tsvector' || rt !== 'tsquery') no(); return both('boolean', l, r, (v, q) => Q.matches(v, q)); }
      return unsure('opérateur ' + op);
    }

    call(e, sc) {
      const S = this, name = e.n, g = sc.group, dead = types => fail('42883', `function ${e.s ? e.s + '.' : ''}${name}(${types.map(base).join(', ')}) does not exist`, { pos: e.p, hint: 'No function matches the given name and argument types. You might need to add explicit type casts.' });
      if (!e.s && name === 'coalesce') { const r = this.common(e.a.map(x => this.bind(x, sc)), 'COALESCE'); return { t: r.t, f: env => { for (const x of r.l) { const v = x.f(env); if (v !== null) return v; } return null; } }; }
      if (!e.s && name === 'nullif') { const l = this.bind(e.a[0], sc), x = this.pair('=', l, this.bind(e.a[1], sc), e.p); return { t: l.t === 'unknown' ? T : l.t, f: env => { const a = x.l.f(env), b = x.r.f(env); return a !== null && b !== null && cmp(a, b, x.ty) === 0 ? null : a; } }; }
      if (!e.s && (name === 'greatest' || name === 'least')) { const r = this.common(e.a.map(x => this.bind(x, sc)), name.toUpperCase()), s = name === 'greatest' ? 1 : -1; return { t: r.t, f: env => r.l.map(x => x.f(env)).filter(v => v !== null).reduce((a, v) => (a === null || cmp(v, a, r.t) * s > 0 ? v : a), null) }; }
      if (!e.s && (name === 'pg_typeof')) { const t = this.bind(e.a[0], sc).t; return { t: T, f: () => base(t) }; }
      if (!e.s && e.over) return this.window(e, sc);
      if (!e.s && AGG[name]) {
        if (!g) fail('42803', `aggregate functions are not allowed in ${sc.where || 'WHERE'}`, { pos: e.p });
        if (g.inside) fail('42803', 'aggregate function calls cannot be nested', { pos: e.p });
        const inner = { ...sc, group: { ...g, inside: true } }, a = e.star ? [] : e.a.map(x => { const b = this.bind(x, inner); return b.t === 'unknown' ? this.to(b, T) : b; }), d = AGG[name](a.map(x => x.t));
        if (!d || !e.star && !a.length) dead(a.map(x => x.t));
        const o = (e.order || []).map(x => ({ ...x, b: this.bind(x.e, inner) })), w = e.filter && this.cond(e.filter, inner, 'FILTER'), i = g.aggs.length;
        g.aggs.push(rows => { let R = w ? rows.filter(r => w(r) === true) : rows; if (o.length) R = this.sorted(R, o); let A = R.map(r => a.map(x => x.f(r))); if (!d.nulls && !e.star) A = A.filter(x => x[0] !== null); if (e.distinct) { const s = new Set(); A = A.filter(x => { const k = JSON.stringify(x[0]); return !s.has(k) && s.add(k); }); if (name !== 'count') A.sort((x, y) => cmp(x[0], y[0], a[0].t)); } return d.f(e.star ? A : A.map(x => x[0]), A); });
        return { t: d.t, f: env => env.agg[i] };
      }
      if (!e.s && WIN[name]) fail('42809', `window function ${name} requires an OVER clause`, { pos: e.p });
      const k = keyOf(e.s, name), user = this.db.f[k];
      if (e.s && !['pg_catalog'].includes(e.s) && !this.schema(e.s, e.p)) fail('3F000', `schema "${e.s}" does not exist`, { pos: e.p });
      if (user) return this.userCall(e, sc, k, user, dead);
      const a = e.a.map(x => this.bind(x, sc)), L = FN[e.s && e.s !== 'pg_catalog' ? k : name];
      if (e.a.some(x => x.named)) unsure('arguments nommés');
      if (!L) { if (!e.s && KNOWN.has(name)) unsure('fonction ' + name); dead(a.map(x => x.t)); }
      for (const o of L) {
        const v = o.sig.findIndex(x => x.startsWith('...')), sig = v < 0 ? o.sig : [...o.sig.slice(0, v), ...a.slice(v).map(() => 'any')];
        if (sig.length !== a.length) continue;
        const c = a.map((b, i) => { const t = sig[i]; if (t === 'any') return b.t === 'unknown' ? S.to(b, T) : b; if (t === 'num') return isNum(base(b.t)) ? b : null; if (t === 'anyarray') return b.t.endsWith('[]') ? b : null; if (b.t === 'unknown') return S.to(b, t); return implicit(b.t, t) ? S.to(b, t) : null; });
        if (c.some(x => !x)) continue;
        const t = c.map(x => x.t), ret = typeof o.ret === 'function' ? o.ret(t) : o.ret, x = { S, t, fn: name };
        return { t: ret, f: env => { const v1 = c.map(b => b.f(env)); return !o.loose && v1.some(q => q === null) ? null : o.f(...v1, x); }, fn: name };
      }
      return dead(a.map(x => x.t));
    }
    // Une fonction écrite par l'apprenant
    userCall(e, sc, k, F, dead) {
      const a0 = e.a.map(x => this.bind(x, sc)), by = F.a.map((p, i) => { const j = e.a.findIndex(x => x.named && x.named === p.n); return j >= 0 ? a0[j] : i < e.a.length && !e.a[i].named ? a0[i] : p.d ? this.bind(exprOf(p.d), {}) : null; });
      if (a0.length > F.a.length || by.some(x => !x)) dead(a0.map(x => x.t));
      const a = by.map((b, i) => this.to(b, F.a[i].ty) || dead(a0.map(x => x.t))), S = this;
      if (F.ret === 'trigger') fail('0A000', 'trigger functions can only be called as triggers', { pos: e.p });
      return { t: F.setof ? F.ret : F.ret, set: F.setof, name: k, fn: last(k), f: env => { const v = a.map(x => x.f(env)); return S.invoke(k, F, v); } };
    }
    invoke(k, F, args) {
      if (!this.can(F, 'X')) fail('42501', `permission denied for function ${last(k)}`);
      if (F.strict && args.some(v => v === null)) return null;
      if (this.depth > 20) unsure('appels imbriqués');
      const role = this.role; if (F.definer) this.role = 'postgres'; this.depth++;
      if (this.act) (this.act.calls = this.act.calls || []).push({ k, args: args.map((v, i) => show(v, F.a[i].ty)), role: this.role });
      try {
        const vars = {}, params = F.a.map((p, i) => { const n = p.n || '$' + (i + 1); vars[n] = args[i]; return { n, ty: p.ty }; });
        if (F.lang === 'plpgsql') return this.plpgsql(k, F, params, vars);
        const L = memo.get('f:' + F.body) || Q.parse(F.body); memo.set('f:' + F.body, L); let r = null;
        L.forEach(q => { r = this.query(q, { params }, { vars }); });
        if (F.setof) return r.rows; if (F.ret === 'void') return ''; if (!r || !r.rows.length) return null;
        const f = convert(r.cols[0].ty, F.ret, this); return f ? f(r.rows[0][1]) : r.rows[0][1];
      } finally { this.role = role; this.depth--; }
    }

    // --- PL/pgSQL : variables, conditions, affectations, raise, et du SQL ---
    program(body) {
      const key = 'pl:' + body; if (memo.has(key)) return memo.get(key);
      const P = Q.parser(body), vars = [], line = p => 1 + (body.slice(0, p).match(/\n/g) || []).length, semi = () => P.needO(';');
      if (P.words('declare')) while (!P.isW('begin')) { const n = P.ident(); if (P.words('constant')) unsure('constante'); if (P.at(1).v === '%') unsure('%type'); const y = P.type(); let d = null; if (P.op(':=') || P.op('=') || P.words('default')) d = P.rawExpr(); vars.push({ n, ty: y.n, d }); semi(); }
      const block = stop => { const L = []; while (!stop.some(w => P.isW(w))) L.push(stmt()); return L; };
      function stmt() {
        const t = P.at(), l = line(t.p), out = x => ({ ...x, l });
        if (P.words('return')) { if (P.isW('query') || P.isW('next')) unsure('return query'); if (P.op(';')) return out({ k: 'return' }); if ((P.isW('new') || P.isW('old')) && P.isO(';', 1)) { const v = P.at().v; P.i++; semi(); return out({ k: 'return', rec: v }); } const e = P.rawExpr(); semi(); return out({ k: 'return', e }); }
        if (P.words('if')) { const w = []; let c = P.rawExpr(); P.need('then'); w.push([c, block(['elsif', 'elseif', 'else', 'end'])]); while (P.words('elsif') || P.words('elseif')) { c = P.rawExpr(); P.need('then'); w.push([c, block(['elsif', 'elseif', 'else', 'end'])]); } const z = P.words('else') ? block(['end']) : []; P.need('end if'); semi(); return out({ k: 'if', w, z }); }
        if (P.words('raise')) { const lv = ['exception', 'notice', 'warning', 'info', 'log', 'debug'].find(w => P.words(w)) || 'exception', f = P.at(); if (f.k !== 'str') unsure('raise'); P.i++; const a = []; while (P.op(',')) a.push(P.rawExpr()); const x = {}; if (P.words('using')) do { const n = P.ident(true); P.needO('='); x[n] = P.rawExpr(); } while (P.op(',')); semi(); return out({ k: 'raise', lv, f: f.v, a, x }); }
        if (P.words('perform')) { const e = P.rawExpr(); if (!P.isO(';')) unsure('perform'); semi(); return out({ k: 'perform', e }); }
        if (P.words('null')) { semi(); return out({ k: 'null' }); }
        if (['for', 'loop', 'while', 'begin', 'case', 'execute', 'open', 'get', 'exit', 'foreach'].some(w => P.isW(w))) unsure('PL/pgSQL : ' + t.v);
        if (P.isO(':=', 1) || P.isO('=', 1) || P.isO('.', 1)) { const n = P.ident(true); let of = null, f = n; if (P.op('.')) { of = n; f = P.ident(true); } P.op(':=') || P.needO('='); const e = P.rawExpr(); semi(); return out({ k: 'let', of, n: f, e }); }
        const a = t.p, q = P.statement(), b = P.at(-1).e; semi(); return out({ k: 'sql', q, src: body.slice(a, b) });
      }
      P.need('begin'); const code = block(['end', 'exception']); if (P.isW('exception')) unsure('bloc exception'); P.need('end'); P.op(';');
      const r = { vars, code }; memo.set(key, r); return r;
    }
    plpgsql(k, F, params, vars, recs = []) {
      const G = this.program(F.body), sc = { params: [...params, ...recs] }, S = this, env = { vars }, sig = `${last(k)}(${F.a.map(p => base(p.ty)).join(',')})`;
      G.vars.forEach(v => { v.t = S.type(v.ty); sc.params.push({ n: v.n, ty: v.t }); vars[v.n] = v.d ? S.to(S.bind(v.d, sc), v.t).f(env) : null; });
      const OUT = {}, where = (s, w, q) => (q ? `SQL statement "${q}"\n` : '') + `PL/pgSQL function ${sig} line ${s.l} at ${w}`, guard = (s, w, f, q) => { try { return f(); } catch (e) { if (e instanceof PgError && e.pos === undefined) e.context = (e.context ? e.context + '\n' : '') + where(s, w, q); else if (e instanceof PgError) unsure('erreur dans une fonction : ' + e.message); throw e; } };
      const run = L => {
        for (const s of L) {
          if (s.k === 'return') { if (s.rec) return { rec: vars[s.rec] }; if (!s.e) return { v: F.ret === 'void' ? '' : null }; return guard(s, 'RETURN', () => { const b = S.bind(s.e, sc), f = b.t === 'unknown' ? S.to(b, F.ret).f : (x => { const c = convert(b.t, F.ret, S); return c(b.f(x)); }); return { v: F.ret === 'trigger' ? null : f(env) }; }); }
          if (s.k === 'if') { const w = s.w.find(([c]) => guard(s, 'IF', () => S.cond(c, sc, 'IF')(env) === true)), r = run(w ? w[1] : s.z); if (r !== OUT) return r; } else if (s.k === 'let') {
            guard(s, 'assignment', () => {
              const b = S.bind(s.e, sc), T1 = t => (b.t === 'unknown' ? S.to(b, t).f(env) : (convert(b.t, t, S) || unsure('affectation'))(b.f(env)));
              if (s.of) { const r = sc.params.find(p => p.rec && p.n === s.of), j = r ? r.cols.findIndex(c => c.n === s.n) : -1; if (j < 0) fail('42703', `record "${s.of}" has no field "${s.n}"`); vars[s.of][j + 1] = T1(r.cols[j].ty); (S.act.sets = S.act.sets || []).push({ f: k, n: s.n, v: show(vars[s.of][j + 1], r.cols[j].ty) }); } else { const p = sc.params.find(x => x.n === s.n); if (!p) unsure('variable inconnue'); vars[s.n] = T1(p.ty); }
            });
          } else if (s.k === 'raise') {
            let i = 0; const a = s.a.map(x => { const b = S.bind(x, sc); return show(b.f(env), b.t === 'unknown' ? T : b.t) || (b.f(env) === null ? '<NULL>' : ''); }), msg = s.f.replace(/%%|%/g, m => (m === '%%' ? '%' : a[i++])), X = {}; Object.entries(s.x).forEach(([n, e]) => { X[n] = S.bind(e, sc).f(env); });
            if (s.lv !== 'exception') { if (['notice', 'warning', 'info'].includes(s.lv)) S.note(s.lv.toUpperCase(), msg); continue; }
            fail(X.errcode || 'P0001', msg, { detail: X.detail, hint: X.hint, context: where(s, 'RAISE'), raised: k });
          } else if (s.k === 'perform') guard(s, 'PERFORM', () => S.bind(s.e, sc).f(env)); else if (s.k === 'sql') {
            guard(s, 'SQL statement', () => {
              if (['begin', 'commit', 'rollback', 'savepoint'].includes(s.q.k)) unsure('transaction dans une fonction');
              const into = s.q.into, r = S.query({ ...s.q, into: null }, sc, env);
              if (into) into.forEach((n, i) => { const p = sc.params.find(x => x.n === n); if (!p) fail('42601', `"${n}" is not a known variable`); vars[n] = r.rows.length ? convert(r.cols[i].ty, p.ty, S)(r.rows[0][i + 1]) : null; }); else if (s.q.k === 'select') fail('42601', 'query has no destination for result data', { hint: 'If you want to discard the results of a SELECT, use PERFORM instead.' });
            }, s.src);
          }
        }
        return OUT;
      };
      const r = run(G.code);
      if (r === OUT) { if (F.ret === 'void') return ''; fail('2F005', 'control reached end of function without RETURN', { context: `PL/pgSQL function ${sig}` }); }
      return F.ret === 'trigger' ? r.rec === undefined ? null : r.rec : r.v;
    }

    // --- Les fonctions de fenêtre ---
    window(e, sc) {
      const S = this, name = e.n, inner = { ...sc, wins: null }; if (!sc.wins) fail('42P20', `window functions are not allowed in ${sc.where || 'WHERE'}`, { pos: e.p });
      if (e.over.ref) unsure('fenêtre nommée');
      const a = e.a.map(x => { const b = this.bind(x, inner); return b.t === 'unknown' ? this.to(b, T) : b; }), agg = AGG[name] ? AGG[name](a.map(x => x.t)) : null, ty = agg ? agg.t : WIN[name] ? WIN[name](a.map(x => x.t)) : fail('42809', `OVER specified, but ${name} is not a window function nor an aggregate function`, { pos: e.p });
      if (!agg && AGG[name]) unsure('fenêtre');
      const part = e.over.part.map(x => ({ b: this.bind(x, inner) })), order = e.over.order.map(x => ({ ...x, b: this.bind(x.e, inner) })), fr = e.over.frame, i = sc.wins.length;
      if (e.filter || e.distinct) unsure('fenêtre filtrée');
      sc.wins.push({ sort: [...part, ...order], run(rows) {
        const L = S.sorted(rows, [...part, ...order]), same = (x, y, by) => by.every(o => { const p = o.b.f(x), q = o.b.f(y); return p === null || q === null ? p === q : cmp(p, q, o.b.t) === 0; });
        for (let s = 0; s < L.length;) {
          let n = s; while (n < L.length && same(L[s], L[n], part)) n++;
          const P = L.slice(s, n), peers = P.map((r, j) => { let q = j; while (q + 1 < P.length && same(r, P[q + 1], order)) q++; return q; }), first = P.map((r, j) => { let q = j; while (q > 0 && same(r, P[q - 1], order)) q--; return q; });
          let dense = 0;
          P.forEach((r, j) => {
            if (j === 0 || first[j] === j) dense++;
            const arg = q => a[0].f(P[q]); let v;
            if (agg) { const lo = fr ? fr.mode === 'range' && fr.a !== -Infinity ? unsure('range') : Math.max(0, j + fr.a) : 0, hi = fr ? fr.b === 0 && fr.mode === 'range' ? peers[j] : Math.min(P.length - 1, j + fr.b) : order.length ? peers[j] : P.length - 1, W = P.slice(lo, hi + 1), A = W.map(x => a.map(y => y.f(x))).filter(x => e.star || agg.nulls || x[0] !== null); v = agg.f(e.star ? A : A.map(x => x[0]), A); } else if (name === 'row_number') v = j + 1; else if (name === 'rank') v = first[j] + 1; else if (name === 'dense_rank') v = dense; else if (name === 'percent_rank') v = P.length > 1 ? first[j] / (P.length - 1) : 0; else if (name === 'ntile') { const k = a[0].f(r), q = Math.floor(P.length / k), m = P.length % k; v = j < m * (q + 1) ? Math.floor(j / (q + 1)) + 1 : m + Math.floor((j - m * (q + 1)) / Math.max(1, q)) + 1; } else if (name === 'first_value') v = arg(0); else if (name === 'last_value') v = arg(fr ? unsure('last_value') : order.length ? peers[j] : P.length - 1); else { const d = a[1] ? a[1].f(r) : 1, q = j + (name === 'lag' ? -d : d); v = P[q] ? arg(q) : a[2] ? a[2].f(r) : null; }
            (r.win = r.win || [])[i] = v;
          });
          s = n;
        }
        return L;
      } });
      return { t: ty, f: env => env.win[i], fn: name };
    }
    sorted(rows, by) {
      const K = rows.map(r => ({ r, k: by.map(o => o.b.f(r)) }));
      K.sort((x, y) => { for (let i = 0; i < by.length; i++) { const a = x.k[i], b = y.k[i], o = by[i]; if (a === null || b === null) { if (a === b) continue; const first = o.first === undefined ? o.desc : o.first; return (a === null) === first ? -1 : 1; } const c = cmp(a, b, o.b.t); if (c) return o.desc ? -c : c; } return 0; });
      return K.map(x => x.r);
    }

    // ----------------------------------------------------------------------
    // Lire : d'où viennent les lignes, puis where, group by, order by, limit
    // ----------------------------------------------------------------------
    source(t, sc, ctes) {
      const S = this, deep = this.level;
      if (t.t === 'join') {
        const L = this.source(t.l, sc, ctes), R = this.source(t.r, sc, ctes), tb = [...L.tb, ...R.tb], n = L.tb.length, m = R.tb.length; let on = null;
        this.unique(tb, t.p);
        if (t.using) { const pairs = t.using.map(c => ({ t: 'bin', op: '=', p: t.p, l: { t: 'col', n: c, of: L.tb.find(x => x.cols.some(y => y.n === c))?.as, p: t.p }, r: { t: 'col', n: c, of: R.tb.find(x => x.cols.some(y => y.n === c))?.as, p: t.p } })); t.on = pairs.reduce((a, b) => ({ t: 'and', l: a, r: b, p: t.p })); R.tb[0].hide = t.using; if (t.kind === 'right' || t.kind === 'full') unsure('using'); }
        if (t.on) on = this.cond(t.on, { tb, outer: sc.outer, params: sc.params, where: 'JOIN conditions' }, 'JOIN/ON');
        return { tb, run: env => {
          const A = L.run(env), B = R.run(env), out = [], used = new Set(), nl = Array(n).fill(null), nr = Array(m).fill(null);
          A.forEach(a => { let hit = false; B.forEach((b, i) => { const v = [...a, ...b]; if (on && on({ ...env, v }) !== true) return; hit = true; used.add(i); out.push(v); }); if (!hit && (t.kind === 'left' || t.kind === 'full')) out.push([...a, ...nr]); });
          if (t.kind === 'right' || t.kind === 'full') B.forEach((b, i) => { if (!used.has(i)) out.push([...nl, ...b]); });
          return out;
        } };
      }
      if (t.lateral && t.t === 'subq') unsure('lateral');
      if (t.t === 'subq') { const q = this.plan(t.q, { outer: sc.outer, params: sc.params }, ctes); if (!t.as) t.as = 'unnamed_subquery'; return { tb: [{ as: t.as, cols: this.rename(q.cols, t.names) }], run: env => q.run(env).map(r => [r]) }; }
      if (t.t === 'call') {
        const as = t.as || t.n, B = t.a.map(x => this.bind(x, { outer: sc.outer, params: sc.params })), user = this.db.f[keyOf(t.s, t.n)];
        if (t.ord) unsure('with ordinality');
        if (t.n === 'generate_series' && !t.s) { const c = B.map(b => this.to(b, I) || unsure('generate_series')); return { tb: [{ as, cols: [{ n: t.names ? t.names[0] : t.as || t.n, ty: I }] }], run: env => { const [a, b, s = 1] = c.map(x => x.f(env)), L = []; if ((b - a) / s > 100000) unsure('trop de lignes'); for (let i = a; s > 0 ? i <= b : i >= b; i += s) L.push([[null, i]]); return L; } }; }
        if (t.n === 'unnest' && !t.s) { if (!B[0].t.endsWith('[]')) unsure('unnest'); return { tb: [{ as, cols: [{ n: t.names ? t.names[0] : t.as || t.n, ty: B[0].t.slice(0, -2) }] }], run: env => (B[0].f(env) || []).map(v => [[null, v]]) }; }
        const b = this.call({ t: 'fn', s: t.s, n: t.n, a: t.a, p: t.p }, { outer: sc.outer, params: sc.params });
        if (user && user.setof) { const rel = this.db.t[keyOf(null, user.ret)], cols = user.out || (rel ? rel.cols : [{ n: t.as || t.n, ty: user.ret }]); return { tb: [{ as, cols: this.rename(cols, t.names) }], run: env => b.f(env).map(r => [r]) }; }
        return { tb: [{ as, cols: [{ n: t.names ? t.names[0] : t.as || t.n, ty: b.t }] }], run: env => [[[null, b.f(env)]]] };
      }
      const c = !t.s && ctes.find(x => x.n === t.n);
      if (c) return { tb: [{ as: t.as || t.n, cols: this.rename(c.cols, t.names) }], run: env => c.rows(env).map(r => [r]) };
      const sys = SYS[t.s && t.s !== 'pg_catalog' ? `${t.s}.${t.n}` : t.n];
      if (sys && (!this.db.t[keyOf(t.s, t.n)])) { const [cols, rows] = sys(this); return { tb: [{ as: t.as || t.n, cols, sys: true }], run: () => rows.map(r => [[null, ...r]]) }; }
      if (/^pg_/.test(t.n) || t.s === 'information_schema' || t.s === 'auth') unsure('table système ' + t.n);
      const hit = this.table(t, { view: true }), k = keyOf(t.s, t.n);
      if (hit) {
        const T1 = hit.t; if (!this.can(T1, 'r')) fail('42501', `permission denied for table ${t.n}`);
        const pk = (T1.cons.find(x => x.k === 'pk') || {}).cols, role = this.role;
        return { tb: [{ as: t.as || t.n, cols: this.rename(T1.cols, t.names), k, pk }], run: () => { const was = S.role; S.role = role; const r = S.see(k, T1), n = { k, as: t.as, hid: r.hid, by: r.by, pol: r.pol, all: rowsOf(T1).length, deep, role }; S.role = was; if (S.act) S.act.scan.push(n); return r.rows.map(x => [x]); } };
      }
      const V = this.db.v[k]; if (!this.can(V, 'r')) fail('42501', `permission denied for ${V.mat ? 'materialized view' : 'view'} ${t.n}`);
      if (V.mat) return { tb: [{ as: t.as || t.n, cols: V.cols, k }], run: () => { if (S.act) S.act.scan.push({ k, as: t.as, hid: [], all: V.rows.length, deep, mat: true }); return V.rows.map(x => [x]); } };
      const role = this.role; if (!V.inv) this.role = 'postgres'; this.level++;
      let q; try { q = this.plan(queryOf(V.src), {}); } finally { this.role = role; this.level--; }
      return { tb: [{ as: t.as || t.n, cols: q.cols, k }], run: () => { const was = S.role; if (S.act) (S.act.views = S.act.views || []).push({ k, inv: !!V.inv, role: V.inv ? role : 'postgres' }); S.role = V.inv ? role : 'postgres'; try { return q.run({}).map(r => [r]); } finally { S.role = was; } } };
    }
    rename(cols, names) { return names ? cols.map((c, i) => (names[i] ? { ...c, n: names[i] } : c)) : cols; }
    unique(tb, p) { const s = new Set(); tb.forEach(t => { if (s.has(t.as)) fail('42712', `table name "${t.as}" specified more than once`, { pos: undefined }); s.add(t.as); }); }

    nameOf(e) {
      if (e.t === 'col') return e.n; if (e.t === 'fn') return e.n; if (e.t === 'cast') { const n = this.nameOf(e.e); return n === '?column?' ? TAGGED[base(e.to)] || base(e.to).replace(/\[\]$/, '') : n; }
      if (e.t === 'case') { const n = e.z ? this.nameOf(e.z) : '?column?'; return n === '?column?' ? 'case' : n; } if (e.t === 'at') return this.nameOf(e.e); if (e.t === 'array') return 'array'; if (e.t === 'exists') return 'exists'; if (e.t === 'sub') { const c = e.q.cols[0]; return !c ? '?column?' : c.as || (c.star ? '?column?' : this.nameOf(c.e)); } if (e.t === 'row') return 'row';
      return '?column?';
    }
    targets(cols, sc) {
      return cols.flatMap(c => {
        if (c.star) { if (!sc.tb.length) fail('42601', 'SELECT * with no tables specified is not valid', { pos: c.p }); if (sc.tb.some(t => t.sys)) unsure('* sur une table système'); const L = sc.tb.map((t, i) => [t, i]).filter(([t]) => !c.of || t.as === c.of); if (!L.length) fail('42P01', `missing FROM-clause entry for table "${c.of}"`, { pos: c.p }); return L.flatMap(([t, i]) => t.cols.map((x, j) => ({ x, j, t, i })).filter(q => !(t.hide && t.hide.includes(q.x.n) && !c.of)).map(({ x, j, t: tt, i: ii }) => ({ n: x.n, ty: x.ty, ...(sc.group ? { b: this.bind({ t: 'col', of: tt.as, n: x.n, p: c.p }, sc) } : { b: { t: x.ty, f: env => { const r = env.v[ii]; return r ? r[j + 1] ?? null : null; } } }) }))); }
        let b = this.bind(c.e, sc); if (b.t === 'unknown') b = this.to(b, T); if (b.set) unsure('fonction à plusieurs lignes dans le select');
        return [{ n: c.as || this.nameOf(c.e), ty: b.t, b, e: c.e, as: c.as }];
      });
    }
    // Prépare une requête : les erreurs de noms et de types sortent ici, avant de lire la moindre ligne
    plan(q, up = {}, ctes = []) {
      const S = this;
      if (q.k !== 'select') { const r = this.write(q, up, ctes); return { cols: r.cols, run: env => r.run(env).rows }; }
      const mine = [...ctes];
      q.ctes.forEach(c => { const p = this.plan(c.q, up, mine); let kept = null; mine.unshift({ n: c.n, cols: p.cols, rows: env => (kept = kept || p.run(env)) }); mine[0].reset = () => { kept = null; }; });
      const fresh = () => mine.slice(0, q.ctes.length).forEach(c => c.reset());
      const outer = up.tb || up.outer ? up : null, base0 = { outer, params: up.params };
      if (q.values) { const L = q.values.map(r => r.map(e => this.bind(e, { ...base0, tb: [] }))), n = L[0].length; if (L.some(r => r.length !== n)) fail('42601', 'VALUES lists must all be the same length', { pos: q.values.find(r => r.length !== n)[0].p }); const C = Array.from({ length: n }, (x, i) => this.common(L.map(r => r[i]), 'VALUES')); const body = env => L.map((r, i) => [null, ...C.map(c => c.l[i].f({ ...env, up: env, v: [] }))]); return this.tail(q, C.map((c, i) => ({ n: 'column' + (i + 1), ty: c.t })), body, base0); }
      let src = { tb: [], run: () => [[]] };
      (q.from || []).forEach((t, i) => { const r = this.source(t, base0, mine); if (!i) { src = r; return; } const l = src; src = { tb: [...l.tb, ...r.tb], run: env => { const B = r.run(env); return l.run(env).flatMap(a => B.map(b => [...a, ...b])); } }; });
      this.unique(src.tb);
      const sc = { tb: src.tb, ...base0, wins: [], where: 'WHERE' };
      const where = q.where && this.cond(q.where, { ...sc, wins: null }, 'WHERE');
      const said = JSON.stringify([q.cols, q.having || 0, q.order || 0], (k, v) => (k === 'q' ? undefined : v && v.t === 'fn' && !v.over && !v.s && AGG[v.n] ? '@@agg' : v)).includes('@@agg');
      let g = null;
      if (q.group || said || q.having) {
        g = sc.group = { keys: [], aggs: [] };
        (q.group || []).forEach(e => {
          let x = e; if (e.t === 'num') { const c = q.cols[Number(e.v) - 1]; if (!c) fail('42P10', `GROUP BY position ${e.v} is not in select list`, { pos: e.p }); x = c.e; } else if (e.t === 'col' && !e.of && !src.tb.some(t => t.cols.some(c => c.n === e.n))) { const c = q.cols.find(y => y.as === e.n); if (c) x = c.e; }
          g.keys.push({ k: strip(x), b: this.bind(x, { ...sc, group: null, wins: null, where: 'GROUP BY' }) });
        });
      }
      const cols = this.targets(q.cols, sc), having = q.having && this.cond(q.having, { ...sc, wins: null }, 'HAVING');
      const order = (q.sets ? [] : q.order || []).map(o => {
        if (o.e.t === 'num') { const c = cols[Number(o.e.v) - 1]; if (!c) fail('42P10', `ORDER BY position ${o.e.v} is not in select list`, { pos: o.e.p }); return { ...o, b: c.b }; }
        if (o.e.t === 'col' && !o.e.of) { const c = cols.filter(x => x.n === o.e.n); if (c.length) return { ...o, b: c[0].b }; }
        const b = this.bind(o.e, sc); if (q.distinct && !q.on && !cols.some(c => c.e && strip(c.e) === strip(o.e))) fail('42P10', 'for SELECT DISTINCT, ORDER BY expressions must appear in select list', { pos: o.e.p }); return { ...o, b };
      });
      const on = q.on && q.on.map(e => ({ b: this.bind(e, sc) })), N1 = v => (v === undefined || v === null ? undefined : this.to(this.bind(v, { ...base0, tb: [], where: 'LIMIT' }), 'bigint') || fail('42804', `argument of LIMIT must be type bigint, not type ${this.bind(v, base0).t}`, { pos: v.p })), lim = N1(q.limit), off = N1(q.offset), top = this.level;
      const run = env0 => {
        fresh();
        const mark = S.act ? S.act.scan.length : 0; let R = src.run({ ...env0 }).map(v => ({ v, up: env0, vars: env0.vars }));
        if (where) R = R.filter(r => where(r) === true);
        if (S.act) S.act.scan.slice(mark).filter(s => s.deep === top && !s.kept).forEach(s => { const i = src.tb.findIndex(t => t.k === s.k && (!s.as || t.as === s.as)); if (i < 0) return; s.kept = [...new Set(R.map(r => r.v[i] && r.v[i][0]).filter(x => x))]; });
        if (g) {
          const M = new Map(); R.forEach(r => { r.keys = g.keys.map(k => k.b.f(r)); const k = JSON.stringify(r.keys.map((v, i) => (v !== null && base(g.keys[i].b.t) === N ? Number(v) : v))); if (!M.has(k)) M.set(k, []); M.get(k).push(r); });
          if (!g.keys.length && !M.size) M.set('', []);
          R = [...M.values()].map(L => ({ v: L.length ? L[0].v : src.tb.map(() => null), up: env0, vars: env0.vars, keys: L.length ? L[0].keys : [], agg: g.aggs.map(f => f(L)), n: L.length, from: L }));
          if (S.act && top === 0 && !S.act.groups) S.act.groups = R.map(r => ({ keys: r.keys, n: r.n, ids: r.from.map(x => x.v.map(y => (y ? y[0] : null))) }));
          if (g.keys.length) { R = S.sorted(R, g.keys.map((k, i) => ({ b: { t: k.b.t, f: r => r.keys[i] } }))); if (!order.length && S.act && R.length > 1) S.act.loose = true; }
          if (having) { const n = R.length; R = R.filter(r => having(r) === true); if (S.act && top === 0) S.act.dropped = n - R.length; }
        }
        sc.wins.forEach(w => { R = w.run(R); });
        if (on) { R = S.sorted(R, order.length ? order : on); const s = new Set(); R = R.filter(r => { const k = JSON.stringify(on.map(o => o.b.f(r))); return !s.has(k) && s.add(k); }); } else if (order.length) R = S.sorted(R, order);
        let out = R.map(r => { const o = [null, ...cols.map(c => c.b.f(r))]; o.from = r.v; return o; });
        if (q.distinct && !on) { const s = new Set(); out = out.filter(r => { const k = JSON.stringify(r); return !s.has(k) && s.add(k); }); if (!order.length) { out = S.sorted(out, cols.map((c, i) => ({ b: { t: c.ty, f: r => r[i + 1] } }))); if (S.act && out.length > 1) S.act.loose = true; } }
        if (q.sets) return out;
        const a = off ? off.f(env0) || 0 : 0, n = lim ? lim.f(env0) : null; if (n !== null && n < 0) fail('2201W', 'LIMIT must not be negative'); if (a < 0) fail('2201X', 'OFFSET must not be negative');
        if (S.act && top === 0) S.act.cut = out.length;
        return n === null && !a ? out : out.slice(a, n === null ? undefined : a + n);
      };
      const C = cols.map(c => ({ n: c.n, ty: c.ty }));
      if (!q.sets) return { cols: C, run, lim, off, src, grouped: !!g };
      return this.tail(q, C, run, base0);
    }
    // union, except, intersect ; puis order by et limit sur l'ensemble
    tail(q, cols, body, base0) {
      const S = this, parts = (q.sets || []).map(s => ({ ...s, p: this.plan(s.q, base0) }));
      parts.forEach(s => { if (s.p.cols.length !== cols.length) fail('42601', `each ${s.o.toUpperCase()} query must have the same number of columns`, { pos: s.q.cols && s.q.cols[0] ? s.q.cols[0].p : undefined }); cols = cols.map((c, i) => { const d = s.p.cols[i]; if (c.ty === d.ty) return c; if (implicit(c.ty, d.ty)) return { ...c, ty: d.ty }; if (!implicit(d.ty, c.ty)) fail('42804', `${s.o.toUpperCase()} types ${base(c.ty)} and ${base(d.ty)} cannot be matched`, { pos: s.q.cols[i].p }); return c; }); });
      const order = (q.sets || q.values ? q.order || [] : []).map(o => { const i = o.e.t === 'num' ? Number(o.e.v) - 1 : cols.findIndex(c => o.e.t === 'col' && c.n === o.e.n); if (i < 0) unsure('order by d\'une union'); return { ...o, b: { t: cols[i].ty, f: r => r[i + 1] } }; });
      const uniq = L => { const s = new Set(); return L.filter(r => { const k = JSON.stringify([...r]); return !s.has(k) && s.add(k); }); }, val = v => (v === undefined || v === null ? null : S.bind(v, { tb: [] }).f({}));
      return { cols, run: env => { let L = body(env); parts.forEach(s => { const R = s.p.run(env), K = new Set(R.map(r => JSON.stringify([...r]))); if (s.o === 'union') { L = [...L, ...R]; if (!s.all) L = uniq(L); } else { if (s.all) unsure(s.o + ' all'); L = uniq(L).filter(r => K.has(JSON.stringify([...r])) === (s.o === 'intersect')); } }); if (order.length) L = S.sorted(L, order); else if (parts.some(s => !s.all)) L = S.sorted(L, cols.map((c, i) => ({ b: { t: c.ty, f: r => r[i + 1] } }))); const a = val(q.offset) || 0, n = val(q.limit); return L.slice(a, n === null ? undefined : a + n); } };
    }

    // ----------------------------------------------------------------------
    // Écrire
    // ----------------------------------------------------------------------
    // La valeur qui entre dans une colonne
    assign(c, e, sc) { const b = this.bind(e, sc); if (b.t === 'unknown') return this.to(b, c.ty).f; const f = implicit(b.t, c.ty) || isNum(base(b.t)) && isNum(base(c.ty)) || isText(base(c.ty)) || isTime(base(b.t)) && isTime(base(c.ty)) ? convert(b.t, c.ty, this) : null; if (!f) fail('42804', `column "${c.n}" is of type ${base(c.ty)} but expression is of type ${base(b.t)}`, { pos: e.p, hint: 'You will need to rewrite or cast the expression.' }); return env => f(b.f(env)); }
    fallback(c) { if (c.ident) return () => this.next(c.seq); if (!c.def) return () => null; const e = exprOf(c.def); return this.assign(c, e, { tb: [], where: 'DEFAULT expressions' }); }
    // Ordre du vrai PostgreSQL : colonnes calculées, not null, check, puis unicité
    generated(k, t, row) { t.cols.forEach((c, i) => { if (c.gen) row[i + 1] = this.assign(c, exprOf(c.gen), this.scopeOf(k, t))({ v: [row] }); }); }
    rowText(t, row) { const s = `(${t.cols.map((c, i) => { const v = row[i + 1]; if (v === null || v === undefined) return 'null'; const x = show(v, c.ty); return x.length > 64 ? x.slice(0, 64) + '...' : x; }).join(', ')})`; return this.guarded(t) ? {} : { detail: `Failing row contains ${s}.` }; }
    checks(k, t, row, skip) {
      t.cols.forEach((c, i) => { if (c.nn && (row[i + 1] === null || row[i + 1] === undefined)) { this.act.broke = { k, n: c.n, kind: 'nn', row: [...row] }; fail('23502', `null value in column "${c.n}" of relation "${last(k)}" violates not-null constraint`, this.rowText(t, row)); } });
      t.cons.filter(c => c.k === 'ck').sort((a, b) => (a.n < b.n ? -1 : 1)).forEach(c => { if (this.cond(exprOf(c.src), this.scopeOf(k, t), 'CHECK')({ v: [row] }) === false) { this.act.broke = { k, n: c.n, kind: 'ck', row: [...row] }; fail('23514', `new row for relation "${last(k)}" violates check constraint "${c.n}"`, this.rowText(t, row)); } });
      return skip ? null : this.clash(k, t, row, true);
    }
    clash(k, t, row, loud) {
      for (const x of t.idx.filter(q => q.uq)) {
        if (x.where) unsure('index partiel unique');
        const val = r => x.cols.map(c => { const b = this.bind(exprOf(c), this.scopeOf(k, t)); return [b.f({ v: [r] }), b.t]; }), a = val(row); if (a.some(v => v[0] === null)) continue;
        const hit = rowsOf(t).find(r => r[0] !== row[0] && val(r).every((v, i) => v[0] !== null && cmp(v[0], a[i][0], a[i][1]) === 0));
        if (hit) { if (!loud) return { x, hit }; this.act.broke = { k, n: x.n, kind: 'uq', row: [...row], with: hit[0] }; fail('23505', `duplicate key value violates unique constraint "${x.n}"`, this.guarded(t) ? {} : { detail: `Key (${x.cols.join(', ')})=(${a.map(v => show(...v)).join(', ')}) already exists.` }); }
      }
      return null;
    }
    // Les clés étrangères sont vérifiées à la fin de l'instruction
    linked(k, t, rows) {
      t.cons.filter(c => c.k === 'fk').forEach(c => rows.forEach(row => {
        const i = c.cols.map(n => t.cols.findIndex(x => x.n === n) + 1), v = i.map(j => row[j]); if (v.some(x => x === null)) return;
        const P = this.db.t[c.ref.t], j = c.ref.cols.map(n => P.cols.findIndex(x => x.n === n) + 1), hit = P.rows.find(r => j.every((q, n) => cmp(r[q], v[n], P.cols[q - 1].ty) === 0));
        (this.act.links = this.act.links || []).push({ from: k, id: row[0], to: c.ref.t, hit: hit ? hit[0] : null, v: v.map((x, n) => show(x, t.cols[i[n] - 1].ty)).join(', ') });
        if (!hit) { this.act.broke = { k, n: c.n, kind: 'fk', row: [...row], to: c.ref.t }; fail('23503', `insert or update on table "${last(k)}" violates foreign key constraint "${c.n}"`, this.guarded(t) || this.guarded(P) ? {} : { detail: `Key (${c.cols.join(', ')})=(${v.map((x, n) => show(x, t.cols[i[n] - 1].ty)).join(', ')}) is not present in table "${last(c.ref.t)}".` }); }
      }));
    }
    // Un parent disparaît ou change : que deviennent ses enfants ?
    orphans(k, t, gone, now = null) {
      Object.entries(this.db.t).forEach(([ck, C]) => C.cons.filter(c => c.k === 'fk' && c.ref.t === k).forEach(c => {
        const j = c.ref.cols.map(n => t.cols.findIndex(x => x.n === n) + 1), i = c.cols.map(n => C.cols.findIndex(x => x.n === n) + 1);
        gone.forEach((old, n0) => {
          if (now && j.every(q => cmp(old[q], now[n0][q], t.cols[q - 1].ty) === 0)) return;
          const kids = C.rows.filter(r => i.every((q, n) => r[q] !== null && cmp(r[q], old[j[n]], C.cols[q - 1].ty) === 0)); if (!kids.length) return;
          const act = now ? c.ref.upd : c.ref.del;
          if (act === 'CASCADE' && !now) { C.rows = C.rows.filter(r => !kids.includes(r)); (this.act.cascade = this.act.cascade || []).push({ k: ck, ids: kids.map(r => r[0]), how: 'del' }); this.orphans(ck, C, kids); } else if (act === 'CASCADE') { kids.forEach(r => i.forEach((q, n) => { r[q] = now[n0][j[n]]; })); (this.act.cascade = this.act.cascade || []).push({ k: ck, ids: kids.map(r => r[0]), how: 'upd' }); } else if (act === 'SET NULL') { kids.forEach(r => i.forEach(q => { r[q] = null; })); kids.forEach(r => this.checks(ck, C, r, true)); (this.act.cascade = this.act.cascade || []).push({ k: ck, ids: kids.map(r => r[0]), how: 'null' }); } else if (act === 'SET DEFAULT') unsure('set default'); else { this.act.broke = { k, n: c.n, kind: 'ref', row: [...old], to: ck }; fail('23503', `update or delete on table "${last(k)}" violates foreign key constraint "${c.n}" on table "${last(ck)}"`, { detail: `Key (${c.ref.cols.join(', ')})=(${j.map(q => show(old[q], t.cols[q - 1].ty)).join(', ')}) is still referenced from table "${last(ck)}".` }); }
        });
      }));
    }
    // Les déclencheurs d'une ligne
    fire(k, t, when, ev, neu, old) {
      let row = neu || old;
      for (const g of [...t.trg].sort((a, b) => (a.n < b.n ? -1 : 1))) {
        if (g.when !== when || !g.ev.includes(ev)) continue;
        const F = this.db.f[g.f]; if (!F) unsure('fonction de déclencheur'); const vars = { new: neu ? neu : null, old, tg_op: ev, tg_table_name: last(k), tg_when: when, tg_name: g.n };
        (this.act.fired = this.act.fired || []).push({ k, n: g.n, f: g.f, ev, id: row[0] });
        const role = this.role; if (F.definer) this.role = 'postgres'; this.depth++; let r;
        try { r = this.plpgsql(g.f, F, [], vars, [{ n: 'new', rec: true, cols: t.cols }, { n: 'old', rec: true, cols: t.cols }, { n: 'tg_op', ty: T }, { n: 'tg_table_name', ty: 'name' }, { n: 'tg_when', ty: T }, { n: 'tg_name', ty: 'name' }]); } finally { this.role = role; this.depth--; }
        if (when === 'BEFORE') { if (!r) return null; if (neu) { neu = r; row = r; } }
      }
      return neu || old;
    }

    write(q, up = {}, ctes = []) {
      const S = this, hit = this.table(q.tb), NAME = { insert: 'a', update: 'w', delete: 'd' }[q.k], CMD = q.k.toUpperCase();
      if (!hit) unsure('écrire dans une vue');
      const { k, t } = hit, as = q.as || last(k), mine = [...ctes], params = up.params; if (t.big) unsure('grande table');
      if (!this.can(t, NAME)) fail('42501', `permission denied for table ${last(k)}`);
      q.ctes.forEach(c => { const p = this.plan(c.q, up, mine); let kept = null; mine.unshift({ n: c.n, cols: p.cols, rows: env => (kept = kept || p.run(env)) }); });
      const outer = up.tb || up.outer ? up : null, sc = { tb: [{ as, cols: t.cols, k }], outer, params, where: q.k.toUpperCase() };
      const colOf = c => { const i = t.cols.findIndex(x => x.n === c.n); if (i < 0) fail('42703', `column "${c.n}" of relation "${last(k)}" does not exist`, { pos: c.p }); return i; };
      const reads = !!q.ret || !!q.where, sel = () => { if (reads && !this.can(t, 'r')) fail('42501', `permission denied for table ${last(k)}`); };
      let run, all = sc;
      if (q.k === 'insert') {
        const cols = q.cols ? q.cols.map(colOf) : t.cols.map((c, i) => i); if (new Set(cols).size < cols.length) { const d = q.cols.find((c, i) => q.cols.findIndex(x => x.n === c.n) < i); fail('42701', `column "${d.n}" specified more than once`, { pos: d.p }); }
        const more = (n, p) => { if (n > cols.length) fail('42601', 'INSERT has more expressions than target columns', { pos: p }); if (n < cols.length && q.cols) fail('42601', 'INSERT has more target columns than expressions', { pos: q.cols[n].p }); };
        const never = (i, p) => { const c = t.cols[i]; if (c.gen) fail('428C9', `cannot insert a non-DEFAULT value into column "${c.n}"`, { detail: `Column "${c.n}" is a generated column.` }); if (c.ident === 'ALWAYS') fail('428C9', `cannot insert a non-DEFAULT value into column "${c.n}"`, { detail: `Column "${c.n}" is an identity column defined as GENERATED ALWAYS.`, hint: 'Use OVERRIDING SYSTEM VALUE to override.' }); return p; };
        let lists;
        if (q.defaults) lists = () => [cols.map(() => undefined)]; else if (q.rows) {
          const n = q.rows[0].length; const odd = q.rows.find(r => r.length !== n); if (odd) fail('42601', 'VALUES lists must all be the same length', { pos: odd[0].p });
          more(n, (q.rows[0][cols.length] || {}).p);
          const L = q.rows.map(r => r.map((e, i) => { if (e.t === 'default') return null; const f = this.assign(t.cols[cols[i]], e, { tb: [], outer, params, where: 'VALUES' }); never(cols[i]); return f; }));
          lists = env => L.map(r => r.map(f => (f ? f({ v: [], up: env, vars: env.vars }) : undefined)));
        } else { const p = this.plan(q.q, up, mine); more(p.cols.length, q.q.cols && q.q.cols[cols.length] ? q.q.cols[cols.length].p : undefined); const f = p.cols.map((c, i) => { never(cols[i]); const to = t.cols[cols[i]].ty, g = implicit(c.ty, to) || isNum(base(c.ty)) && isNum(base(to)) || isText(base(to)) ? convert(c.ty, to, S) : null; if (!g) fail('42804', `column "${t.cols[cols[i]].n}" is of type ${base(to)} but expression is of type ${base(c.ty)}`, { pos: q.q.cols && q.q.cols[i] ? q.q.cols[i].p : undefined, hint: 'You will need to rewrite or cast the expression.' }); return g; }); lists = env => p.run(env).map(r => f.map((g, i) => g(r[i + 1]))); }
        const D0 = t.cols.map(c => (c.gen ? () => null : null)), C = q.conflict; let cset = null, cwhere = null, target = null;
        if (C) {
          if (this.guarded(t)) unsure('on conflict avec RLS');
          if (C.on) { target = t.idx.find(x => x.uq && x.cols.length === C.on.length && x.cols.every(c => C.on.includes(c))); if (!target) fail('42P10', 'there is no unique or exclusion constraint matching the ON CONFLICT specification'); } else if (C.cons) { target = t.idx.find(x => x.n === C.cons) || fail('42704', `constraint "${C.cons}" for table "${last(k)}" does not exist`); } else if (C.set) fail('42601', 'ON CONFLICT DO UPDATE requires inference specification or constraint name', { pos: undefined, hint: 'For example, ON CONFLICT (column_name).' });
          if (C.set) { const s2 = { tb: [{ as, cols: t.cols, k }, { as: 'excluded', cols: t.cols }], outer, params }; cset = C.set.map(x => { const i = colOf(x); return [i, x.e.t === 'default' ? S.fallback(t.cols[i]) : S.assign(t.cols[i], x.e, s2)]; }); cwhere = C.where && this.cond(C.where, s2, 'WHERE'); }
        }
        run = env => {
          const L = lists(env), out = [], fill = t.cols.map((c, i) => D0[i] || S.fallback(c)); S.act.ins = S.act.ins || [];
          L.forEach(v => {
            let row = [t.n || 1]; t.cols.forEach((c, i) => { const j = cols.indexOf(i); row.push(j >= 0 && v[j] !== undefined ? v[j] : fill[i]({ v: [], vars: env.vars })); }); S.act.defs = t.cols.filter((c, i) => (cols.indexOf(i) < 0 || v[cols.indexOf(i)] === undefined) && (c.def || c.ident)).map(c => c.n);
            row = S.fire(k, t, 'BEFORE', 'INSERT', row, null); if (!row) return;
            S.generated(k, t, row); S.wrote(k, t, row, 'INSERT', reads); S.checks(k, t, row, true);
            const dup = S.clash(k, t, row, !C); if (dup && C && target && dup.x !== target) S.clash(k, t, row, true);
            if (dup) { if (!cset) { (S.act.skipped = S.act.skipped || []).push(dup.hit[0]); return; } const old = dup.hit, neu = [...old]; if (cwhere && cwhere({ v: [old, row] }) !== true) return; cset.forEach(([i, f]) => { neu[i + 1] = f({ v: [old, row] }); }); S.replace(k, t, [[old, neu]]); out.push(neu); (S.act.upd = S.act.upd || []).push(neu[0]); return; }
            t.n = row[0] + 1; t.rows.push(row); out.push(row); S.act.ins.push(row[0]); S.fire(k, t, 'AFTER', 'INSERT', row, null);
          });
          S.linked(k, t, out); return out;
        };
      } else {
        sel();
        let from = null;
        if (q.from) { q.from.forEach((x, i) => { const r = this.source(x, { outer, params }, mine); if (!i) from = r; else { const l = from; from = { tb: [...l.tb, ...r.tb], run: env => { const B = r.run(env); return l.run(env).flatMap(a => B.map(b => [...a, ...b])); } }; } }); all = { ...sc, tb: [...sc.tb, ...from.tb] }; this.unique(all.tb); }
        const set = (q.set || []).map(x => { const i = colOf(x), c = t.cols[i]; if (x.e.t !== 'default' && (c.gen || c.ident === 'ALWAYS')) fail('428C9', `column "${c.n}" can only be updated to DEFAULT`, { detail: `Column "${c.n}" is ${c.gen ? 'a generated column' : 'an identity column defined as GENERATED ALWAYS'}.` }); return [i, x.e.t === 'default' ? this.fallback(c) : this.assign(c, x.e, all)]; }), where = q.where && this.cond(q.where, all, 'WHERE');
        const dbl = (q.set || []).find((x, i) => q.set.findIndex(y => y.n === x.n) < i); if (dbl) fail('42601', `multiple assignments to same column "${dbl.n}"`);
        run = env => {
          const seen = S.see(k, t, reads || q.set && /"t":"col"/.test(JSON.stringify(q.set)) ? [CMD, 'SELECT'] : [CMD]), F = from ? from.run(env) : [[]], hits = [];
          seen.rows.forEach(r => { const f = F.find(x => !where || where({ v: [r, ...x], up: env, vars: env.vars }) === true); if (f) hits.push([r, f]); });
          S.act.scan.push({ k, hid: seen.hid, by: seen.by, pol: seen.pol, all: t.rows.length, kept: hits.map(h => h[0][0]), deep: 0, w: true, role: S.role });
          if (q.k === 'delete') {
            const gone = hits.filter(([r]) => S.fire(k, t, 'BEFORE', 'DELETE', null, r)).map(h => h[0]); t.rows = t.rows.filter(r => !gone.includes(r)); S.act.del = [...(S.act.del || []), ...gone.map(r => r[0])]; S.orphans(k, t, gone); gone.forEach(r => S.fire(k, t, 'AFTER', 'DELETE', null, r)); const o = gone.map(r => r); o.env = hits.filter(h => gone.includes(h[0])).map(h => h[1]); return o;
          }
          const L = []; hits.forEach(([old, f]) => {
            let neu = [...old]; set.forEach(([i, g]) => { neu[i + 1] = g({ v: [old, ...f], up: env, vars: env.vars }); });
            neu = S.fire(k, t, 'BEFORE', 'UPDATE', neu, old); if (!neu) return; S.generated(k, t, neu); S.wrote(k, t, neu, 'UPDATE', reads); L.push([old, neu, f]);
          });
          S.replace(k, t, L); S.act.upd = [...(S.act.upd || []), ...L.map(x => x[1][0])]; (S.act.cols = S.act.cols || []).push(...(q.set || []).map(x => x.n));
          const o = L.map(x => x[1]); o.env = L.map(x => x[2]); return o;
        };
      }
      if (q.ret) sel();
      const ret = q.ret ? this.targets(q.ret, { ...all, where: 'RETURNING' }) : [];
      return { cols: ret.map(c => ({ n: c.n, ty: c.ty })), run: env => { const R = run(env); return { n: R.length, rows: q.ret ? R.map((r, i) => [null, ...ret.map(c => c.b.f({ v: [r, ...((R.env || [])[i] || [])], up: env, vars: env.vars }))]) : [], ids: R.map(r => r[0]) }; } };
    }
    // Une ligne modifiée est réécrite à la fin de la table, comme dans le vrai PostgreSQL
    replace(k, t, L) {
      L.forEach(([old, neu]) => { this.checks(k, t, neu, true); this.clash(k, t, neu, true); t.rows = t.rows.filter(r => r[0] !== old[0]); t.rows.push(neu); });
      this.orphans(k, t, L.map(x => x[0]), L.map(x => x[1])); this.linked(k, t, L.map(x => x[1])); L.forEach(([old, neu]) => this.fire(k, t, 'AFTER', 'UPDATE', neu, old));
    }

    // Une requête complète : { cols, rows, n }
    query(q, sc = {}, env = {}) {
      this.level = this.level || 0;
      if (q.k === 'select') { const p = this.plan(q, sc); return { cols: p.cols, rows: p.run(env), k: 'select' }; }
      if (['insert', 'update', 'delete'].includes(q.k)) { const w = this.write(q, sc), r = w.run(env); return { cols: w.cols, rows: r.rows, n: r.n, ids: r.ids, k: q.k, ret: !!q.ret }; }
      return DDL[q.k] ? DDL[q.k](this, q) : unsure('instruction ' + q.k);
    }

    // ----------------------------------------------------------------------
    // Une instruction envoyée par psql
    // ----------------------------------------------------------------------
    // Rend { tag, cols, rows, act } ; lève PgError. multi : plusieurs instructions dans le même envoi
    exec(q, multi = false) {
      const act = this.act = { k: q.k, src: q.src, role: this.role, uid: null, scan: [], tx: !!this.tx && !this.tx.implicit, q };
      try { act.uid = this.uid(); } catch (e) { act.uid = null; }
      this.notes = []; this.fns = 0; this.level = 0;
      const T1 = this.tx, real = T1 && !T1.implicit;
      if (T1 && T1.dead && !['rollback', 'commit', 'rollto'].includes(q.k)) fail('25P02', 'current transaction is aborted, commands ignored until end of transaction block');
      const done = (tag, x = {}) => ({ tag, act, notes: this.notes, ...x });
      switch (q.k) {
        case 'begin': if (real) this.note('WARNING', 'there is already a transaction in progress'); else this.open(false); return done('BEGIN');
        case 'commit': case 'rollback': { if (!real) { this.note('WARNING', 'there is no transaction in progress'); if (T1) this.close(q.k === 'commit'); return done(q.k.toUpperCase()); } const ok = q.k === 'commit' && !T1.dead; act.undo = !ok; this.close(ok); act.role = this.role; return done(ok ? 'COMMIT' : 'ROLLBACK'); }
        case 'savepoint': if (!real) fail('25P01', 'SAVEPOINT can only be used in transaction blocks'); T1.points.push({ n: q.n, db: copy(this.db), role: this.role, vars: { ...this.vars } }); return done('SAVEPOINT');
        case 'release': { if (!real) fail('25P01', 'RELEASE SAVEPOINT can only be used in transaction blocks'); const i = T1.points.findLastIndex(p => p.n === q.n); if (i < 0) fail('3B001', `savepoint "${q.n}" does not exist`); T1.points.length = i; return done('RELEASE'); }
        case 'rollto': { if (!real) fail('25P01', 'ROLLBACK TO SAVEPOINT can only be used in transaction blocks'); const i = T1.points.findLastIndex(p => p.n === q.n); if (i < 0) fail('3B001', `savepoint "${q.n}" does not exist`); const p = T1.points[i]; this.restore(p.db); this.role = p.role; this.vars = { ...p.vars }; T1.points.length = i + 1; T1.dead = false; act.undo = true; return done('ROLLBACK'); }
        case 'set': {
          if (q.local && !this.tx) this.note('WARNING', 'SET LOCAL can only be used in transaction blocks');
          if (q.n === 'role') { const r = q.v === 'none' ? 'postgres' : q.v; if (!ROLES.includes(r)) fail('22023', `role "${r}" does not exist`); if (!q.local || this.tx) { this.role = r; if (!q.local) (this.tx ? this.tx.keep : this.base).role = r; } act.role = this.role; act.to = r; } else {
            if (q.reset) { delete this.vars[q.n]; return done('RESET'); }
            if (!q.n.includes('.')) { if (!['search_path', 'statement_timeout', 'client_min_messages', 'timezone', 'lock_timeout'].includes(q.n)) unsure('réglage ' + q.n); if (q.n === 'timezone' || q.n === 'search_path') unsure(q.n); }
            this.set(q.n, q.v, q.local);
          }
          try { act.uid = this.uid(); } catch (e) { act.uid = null; }
          return done(q.reset ? 'RESET' : 'SET');
        }
        case 'show': { const v = { max_connections: '100', server_version: '16.16', role: this.role === 'postgres' ? 'none' : this.role, search_path: '"$user", public', server_encoding: 'UTF8', wal_level: 'replica' }[q.n] ?? this.vars[q.n]; if (v === undefined) { if (q.n.includes('.')) fail('42704', `unrecognized configuration parameter "${q.n}"`); unsure('show ' + q.n); } return done('SHOW', { cols: [{ n: q.n === 'role' ? 'role' : q.n, ty: T }], rows: [[null, v]] }); }
        default:
      }
      if (!this.tx) this.open(true, !multi);
      const r = this.query(q), M = { insert: `INSERT 0 ${r.n}`, update: `UPDATE ${r.n}`, delete: `DELETE ${r.n}` }, out = { cols: r.cols && r.cols.length || r.k === 'select' ? r.cols : null, rows: r.rows };
      Object.assign(act, { cols: out.cols, rows: out.rows, ids: r.ids, n: r.n, ...(r.act || {}) });
      const tag = r.k === 'select' ? null : r.tag || M[r.k];
      if (this.tx.auto) this.close(true);
      return done(tag, out);
    }
    open(implicit, auto) { this.tx = { implicit, auto, db: copy(this.db), points: [], dead: false, role: this.role, vars: { ...this.vars }, keep: { role: this.base.role, vars: { ...this.base.vars } } }; }
    // Les séquences ne reviennent jamais en arrière
    restore(old) { const q = this.db.q, c = this.db.c, was = copy(old); Object.keys(was.q).forEach(k => { if (q[k]) was.q[k] = q[k]; }); was.c = c; Object.keys(this.db).forEach(k => { delete this.db[k]; }); Object.assign(this.db, was); }
    close(ok) { const t = this.tx; if (!t) return; if (!ok) this.restore(t.db); else this.base = t.keep; this.tx = null; this.role = this.base.role; this.vars = { ...this.base.vars }; }
    // Une erreur annule l'instruction, ou condamne la transaction ouverte
    failed() { const t = this.tx; if (!t) return; if (t.implicit) this.close(false); else t.dead = true; }
    // Fin de l'envoi : la transaction implicite est validée
    flush() { if (this.tx && this.tx.implicit) this.close(true); }
  }

  const CMP = { '=': c => c === 0, '<>': c => c !== 0, '<': c => c < 0, '>': c => c > 0, '<=': c => c <= 0, '>=': c => c >= 0 };
  // Des fonctions qui existent dans PostgreSQL, mais que ce petit moteur ne sait pas jouer
  const KNOWN = new Set('age ascii chr md5 sha256 encode decode regexp_replace regexp_matches regexp_split_to_table regexp_match quote_ident quote_literal to_date to_timestamp to_number make_date date_part justify_interval pg_size_pretty pg_total_relation_size pg_relation_size pg_table_size pg_get_viewdef pg_get_functiondef json_agg json_build_object jsonb_object_agg json_object_agg row_to_json jsonb_each jsonb_object_keys jsonb_array_elements jsonb_pretty jsonb_strip_nulls to_json ts_headline setweight phraseto_tsquery percentile_cont mode stddev variance corr every exp ln log power pi sign cos sin div gcd width_bucket nth_value cume_dist generate_series unnest generate_subscripts array_position array_remove has_table_privilege col_description obj_description txid_current pg_cancel_backend pg_terminate_backend translate overlay similarity'.split(' '));

  // ------------------------------------------------------------------------
  // Les tables système, réduites aux colonnes utiles
  // ------------------------------------------------------------------------
  const txt = n => n.split(' ').map(x => ({ n: x, ty: 'name' }));
  const SYS = {
    pg_extension: () => [txt('extname'), [['plpgsql']]],
    pg_roles: () => [[...txt('rolname'), ...['rolbypassrls', 'rolsuper', 'rolcanlogin'].map(n => ({ n, ty: 'boolean' }))], ROLES.map(r => [r, r === 'postgres' || r === 'service_role', r === 'postgres', r === 'postgres'])],
    pg_policies: S => [[...txt('schemaname tablename policyname'), { n: 'permissive', ty: T }, { n: 'roles', ty: 'name[]' }, { n: 'cmd', ty: T }, { n: 'qual', ty: T }, { n: 'with_check', ty: T }], Object.entries(S.db.t).flatMap(([k, t]) => t.pol.map(p => [schemaOf(k), last(k), p.n, p.strict ? 'RESTRICTIVE' : 'PERMISSIVE', p.to || ['public'], p.cmd, p.using ? shown(S, k, t, p.using) : null, p.check ? shown(S, k, t, p.check) : null]))],
    pg_publication_tables: S => [txt('pubname schemaname tablename'), Object.entries(S.db.p).flatMap(([n, L]) => L.map(k => [n, schemaOf(k), last(k)]))],
    pg_tables: S => [[...txt('schemaname tablename tableowner'), { n: 'rowsecurity', ty: 'boolean' }], Object.entries(S.db.t).map(([k, t]) => [schemaOf(k), last(k), 'postgres', !!t.rls])],
    pg_indexes: S => [[...txt('schemaname tablename indexname'), { n: 'indexdef', ty: T }], Object.entries(S.db.t).flatMap(([k, t]) => t.idx.map(x => [schemaOf(k), last(k), x.n, `CREATE ${x.uq ? 'UNIQUE ' : ''}INDEX ${Q.quoteId(x.n)} ON ${k} USING ${x.m} (${x.cols.map((c, i) => x.show[i]).join(', ')})`]))],
    'information_schema.columns': S => [[...txt('table_schema table_name column_name'), { n: 'data_type', ty: T }, { n: 'is_nullable', ty: T }, { n: 'column_default', ty: T }], Object.entries(S.db.t).flatMap(([k, t]) => t.cols.map(c => [schemaOf(k), last(k), c.n, S.db.y[keyOf(null, c.ty)] ? 'USER-DEFINED' : base(c.ty), c.nn ? 'NO' : 'YES', c.def || null]))]
  };
  // Une expression de politique ou de contrainte, telle que PostgreSQL la réaffiche
  const typer = (S, sc) => e => { try { return base(S.bind(e, sc).t); } catch (x) { if (x instanceof PgError) return 'unknown'; throw x; } };
  function shown(S, k, t, src, tight = false) { const sc = { tb: [{ as: last(k), cols: t.cols, k }] }, ty = typer(S, sc); return Q.deparse(exprOf(src), e => (e.t === 'str' ? 'unknown' : ty(e)), tight); }

  // ------------------------------------------------------------------------
  // Créer, modifier, supprimer des objets
  // ------------------------------------------------------------------------
  const ACL = k => (schemaOf(k) === 'public' ? Object.fromEntries(API.map(r => [r, 'arwdDxt'])) : {});
  const taken = (S, k) => S.db.t[k] || S.db.v[k] || S.db.q[k] || Object.values(S.db.t).some(t => t.idx.some(x => x.n === last(k)));
  const free = (S, k, name) => { let n = name, i = 0; while (taken(S, `${schemaOf(k)}.${n}`) || S.names && S.names.has(n)) n = name + ++i; return n; };
  const rel = q => (q.s ? q.s + '.' : '') + q.n;
  const place = (S, q) => { if (q.s && !S.db.sc[q.s]) fail('3F000', `schema "${q.s}" does not exist`, { pos: q.p }); if (S.role !== 'postgres') fail('42501', `permission denied for schema ${q.s || 'public'}`, { pos: q.p }); return keyOf(q.s, q.n); };
  const clean = e => { if (JSON.stringify(e).includes('"t":"sub"')) return true; return false; };
  // Le texte d'une valeur par défaut, comme \d l'écrit : 'brouillon'::statut
  function defText(S, c) { const b = S.bind(c.def, { tb: [], where: 'DEFAULT expressions' }); S.assign({ n: c.n, ty: c.ty }, c.def, { tb: [] }); if (c.def.t === 'str') return `'${c.def.v.replace(/'/g, '\'\'')}'::${base(c.ty)}`; if (c.def.t === 'null') return 'NULL::' + base(c.ty); if (c.def.t === 'num' && c.def.v.startsWith('-')) return `'${c.def.v}'::integer`; return Q.deparse(c.def, e => (e.t === 'str' ? 'unknown' : base(S.bind(e, { tb: [] }).t)), true) && (b ? Q.deparse(c.def, typer(S, { tb: [] }), true) : ''); }
  function addColumn(S, k, t, c) {
    if (t.cols.some(x => x.n === c.n)) fail('42701', `column "${c.n}" of relation "${last(k)}" already exists`);
    const o = { n: c.n, ty: S.type(c.ty, c.tp) }; if (c.nn) o.nn = true;
    if (c.serial) { const q = free(S, k, `${last(k)}_${c.n}_seq`); S.db.q[`${schemaOf(k)}.${q}`] = [1, 0]; const full = schemaOf(k) === 'public' ? q : `${schemaOf(k)}.${q}`; o.def = `nextval('${full}'::regclass)`; o.serial = true; o.seq = full; }
    if (c.ident) { const q = free(S, k, `${last(k)}_${c.n}_seq`); S.db.q[`${schemaOf(k)}.${q}`] = [1, 0]; o.ident = c.ident; o.nn = true; o.seq = schemaOf(k) === 'public' ? q : `${schemaOf(k)}.${q}`; }
    if (c.def) { if (JSON.stringify(c.def).includes('"t":"col"')) fail('0A000', 'cannot use column reference in DEFAULT expression', { pos: c.def.p }); o.def = defText(S, { ...c, ty: o.ty }); }
    t.cols.push(o); return o;
  }
  function addCons(S, k, t, c, only) {
    const n = last(k), col = x => { if (!t.cols.some(y => y.n === x)) fail('42703', `column "${x}" ${c.k === 'fk' ? 'referenced in foreign key constraint' : 'named in key'} does not exist`); return x; };
    const used = [];
    if (c.k === 'pk') { if (t.cons.some(x => x.k === 'pk')) fail('42P16', `multiple primary keys for table "${n}" are not allowed`); c.cols.map(col); t.cols.forEach(x => { if (c.cols.includes(x.n)) x.nn = true; }); const name = c.name || free(S, k, `${n}_pkey`); uniqueOn(S, k, t, { n: name, uq: true, m: 'btree', cols: c.cols, show: c.cols, pk: true }); t.cons.push({ n: name, k: 'pk', cols: c.cols }); return name; }
    if (c.k === 'uq') { c.cols.map(col); const name = c.name || free(S, k, `${n}_${c.cols.join('_')}_key`); uniqueOn(S, k, t, { n: name, uq: true, m: 'btree', cols: c.cols, show: c.cols, cons: true }); t.cons.push({ n: name, k: 'uq', cols: c.cols }); return name; }
    if (c.k === 'ck') {
      const src = SRC(c.e), sc = S.scopeOf(k, t); S.cond(c.e, { ...sc, where: 'check constraints' }, 'CHECK'); if (clean(c.e)) fail('0A000', 'cannot use subquery in check constraint', { pos: c.e.p });
      JSON.stringify(c.e, (q, v) => { if (v && v.t === 'col' && !used.includes(v.n)) used.push(v.n); return v; });
      const name = c.name || (() => { let b = `${n}_${used.length === 1 || only && used.length === 1 ? used[0] + '_' : ''}check`, i = 0; const z = b; while (t.cons.some(x => x.n === b)) b = z + ++i; return b; })();
      if (t.cons.some(x => x.n === name)) fail('42710', `constraint "${name}" for relation "${n}" already exists`);
      const f = S.cond(c.e, sc, 'CHECK'); if (!c.notValid && rowsOf(t).some(r => f({ v: [r] }) === false)) { S.act.broke = { k, n: name, kind: 'old', row: rowsOf(t).find(r => f({ v: [r] }) === false) }; fail('23514', `check constraint "${name}" of relation "${n}" is violated by some row`); }
      t.cons.push({ n: name, k: 'ck', src, ...(c.notValid ? { nv: true } : {}) }); return name;
    }
    c.cols.map(col); const pk = keyOf(c.ref.tb.s, c.ref.tb.n), P = pk === k ? t : S.db.t[pk]; if (!P) fail('42P01', `relation "${rel(c.ref.tb)}" does not exist`);
    const cols = c.ref.cols || ((P.cons.find(x => x.k === 'pk') || fail('42704', `there is no primary key for referenced table "${c.ref.tb.n}"`)).cols);
    cols.forEach(x => { if (!P.cols.some(y => y.n === x)) fail('42703', `column "${x}" referenced in foreign key constraint does not exist`); });
    if (cols.length !== c.cols.length) fail('42830', 'number of referencing and referenced columns for foreign key disagree');
    if (!P.idx.some(x => x.uq && x.cols.length === cols.length && x.cols.every(y => cols.includes(y)))) fail('42830', `there is no unique constraint matching given keys for referenced table "${c.ref.tb.n}"`);
    const name = c.name || (() => { let b = `${n}_${c.cols.join('_')}_fkey`, i = 0; const z = b; while (t.cons.some(x => x.n === b)) b = z + ++i; return b; })();
    c.cols.forEach((x, i) => { const a = t.cols.find(y => y.n === x), b = P.cols.find(y => y.n === cols[i]); if (!implicit(a.ty, b.ty) && !implicit(b.ty, a.ty)) fail('42804', `foreign key constraint "${name}" cannot be implemented`, { detail: `Key columns "${x}" and "${cols[i]}" are of incompatible types: ${base(a.ty)} and ${base(b.ty)}.` }); });
    const o = { n: name, k: 'fk', cols: c.cols, ref: { t: pk, cols } }; if (c.ref.del) o.ref.del = c.ref.del; if (c.ref.upd) o.ref.upd = c.ref.upd; if (c.notValid) o.nv = true;
    t.cons.push(o); if (t.rows.length && !c.notValid) { const all = t.cons; t.cons = [o]; try { S.linked(k, t, t.rows); } finally { t.cons = all; } } return name;
  }
  function uniqueOn(S, k, t, x) { t.idx.push(x); for (const r of rowsOf(t)) { if (!x.uq || t.big) break; const all = t.idx; t.idx = [x]; const c = S.clash(k, t, r, false); t.idx = all; if (c) { t.idx.pop(); const b = x.cols.map(q => { const f = S.bind(exprOf(q), S.scopeOf(k, t)); return show(f.f({ v: [r] }), f.t); }); fail('23505', `could not create unique index "${x.n}"`, { detail: `Key (${x.cols.join(', ')})=(${b.join(', ')}) is duplicated.` }); } } }
  let SOURCE = ''; // le texte en cours d'exécution : sert à garder l'écriture d'origine d'une expression
  const SRC = e => { const p = spanOf(e); return p; };
  // Réécrit une expression en SQL simple (elle est relue telle quelle ensuite)
  function spanOf(e) {
    const W = x => `(${spanOf(x)})`, lit = v => `'${String(v).replace(/'/g, '\'\'')}'`, no = e.no ? 'not ' : '';
    switch (e.t) {
      case 'num': return e.v; case 'str': return lit(e.v); case 'null': return 'null'; case 'bool': return String(e.v); case 'col': return (e.of ? Q.quoteId(e.of) + '.' : '') + Q.quoteId(e.n);
      case 'and': case 'or': return `${W(e.l)} ${e.t} ${W(e.r)}`; case 'not': return 'not ' + W(e.e); case 'isnull': return `${W(e.e)} is ${no}null`; case 'isbool': return `${W(e.e)} is ${no}${e.v}`; case 'distinct': return `${W(e.l)} is ${no}distinct from ${W(e.r)}`; case 'neg': return '-' + W(e.e);
      case 'bin': return `${/^(num|col|str|fn)$/.test(e.l.t) ? spanOf(e.l) : W(e.l)} ${e.op} ${/^(num|col|str|fn|sub)$/.test(e.r.t) ? spanOf(e.r) : W(e.r)}`; case 'like': return `${W(e.l)} ${no}${e.op} ${W(e.r)}`; case 'in': return `${W(e.e)} ${no}in (${e.l.map(spanOf).join(', ')})`; case 'between': return `${spanOf(e.e)} ${no}between ${W(e.a)} and ${W(e.b)}`; case 'cast': return `${W(e.e)}::${e.to}`;
      case 'fn': if (e.over || e.distinct || e.order || e.filter) return unsure('expression rangée'); return e.bare ? e.n : `${e.s ? e.s + '.' : ''}${Q.quoteId(e.n)}(${e.star ? '*' : e.a.map(spanOf).join(', ')})`; case 'at': return `${W(e.e)}[${spanOf(e.i)}]`; case 'array': return `array[${e.l.map(spanOf).join(', ')}]`; case 'case': return `case ${e.e ? spanOf(e.e) + ' ' : ''}${e.w.map(([a, b]) => `when ${spanOf(a)} then ${spanOf(b)}`).join(' ')}${e.z ? ' else ' + spanOf(e.z) : ''} end`;
      case 'any': return `${W(e.l)} ${e.op} ${e.all ? 'all' : 'any'} (${spanOf(e.r)})`; case 'param': return '$' + e.i;
      case 'sub': return `(${SOURCE.slice(e.q.p, endOf(e.q.p))})`; case 'exists': return `exists (${SOURCE.slice(e.q.p, endOf(e.q.p))})`; case 'insub': return `${W(e.e)} ${no}in (${SOURCE.slice(e.q.p, endOf(e.q.p))})`;
      default: return unsure('expression rangée : ' + e.t);
    }
  }
  function endOf(p) { let n = 0, q = false; for (let i = p; i < SOURCE.length; i++) { const c = SOURCE[i]; if (c === '\'') q = !q; if (q) continue; if (c === '(') n++; if (c === ')' && n-- === 0) return i; } return SOURCE.length; }
  const views = (S, k) => Object.entries(S.db.v).filter(([, v]) => new RegExp(`\\b${last(k)}\\b`).test(v.src));
  const colsOf = (S, q) => { const act = S.act; S.act = null; try { return S.plan(q); } finally { S.act = act; } };
  const FKIND = { table: 'table', view: 'view', matview: 'materialized view', index: 'index', function: 'function', type: 'type', schema: 'schema', publication: 'publication' };

  const DDL = {
    table(S, q) {
      const k = place(S, q.tb); if (taken(S, k)) { if (q.ine) { S.note('NOTICE', `relation "${q.tb.n}" already exists, skipping`); return { tag: 'CREATE TABLE', act: { none: true } }; } fail('42P07', `relation "${q.tb.n}" already exists`); }
      const t = { cols: [], rows: [], n: 1, cons: [], idx: [], pol: [], trg: [], acl: ACL(k) }, inline = [];
      q.cols.forEach(c => { if (t.cols.some(x => x.n === c.n)) fail('42701', `column "${c.n}" specified more than once`); addColumn(S, k, t, c); c.cons.forEach(x => inline.push([x, true])); });
      q.cols.filter(c => c.gen).forEach(c => { S.assign({ n: c.n, ty: S.type(c.ty) }, c.gen, S.scopeOf(k, t)); t.cols.find(x => x.n === c.n).gen = SRC(c.gen); });
      const L = [...inline, ...q.cons.map(c => [c, false])]; ['ck', 'pk', 'uq', 'fk'].forEach(w => L.filter(([c]) => c.k === w).forEach(([c, o]) => addCons(S, k, t, c, o)));
      S.db.t[k] = t; return { tag: 'CREATE TABLE', act: { made: k } };
    },
    tableas(S, q) { const k = place(S, q.tb); if (taken(S, k)) fail('42P07', `relation "${q.tb.n}" already exists`); const p = S.plan(q.q), R = p.run({}); S.db.t[k] = { cols: p.cols.map(c => ({ n: c.n, ty: c.ty })), rows: R.map((r, i) => [i + 1, ...r.slice(1)]), n: R.length + 1, cons: [], idx: [], pol: [], trg: [], acl: ACL(k) }; return { tag: 'SELECT ' + R.length, act: { made: k } }; },
    view(S, q) {
      const k = place(S, q.tb), old = S.db.v[k]; if (taken(S, k) && !(q.re && old && !old.mat)) fail('42P07', `relation "${q.tb.n}" already exists`);
      const p = colsOf(S, q.q); if (old) old.cols.forEach((c, i) => { if (!p.cols[i]) fail('42P16', 'cannot drop columns from view'); if (p.cols[i].n !== c.n) fail('42P16', `cannot change name of view column "${c.n}" to "${p.cols[i].n}"`, { hint: 'Use ALTER VIEW ... RENAME COLUMN ... to change name of view column instead.' }); });
      const inv = (q.opts || []).find(o => o.n === 'security_invoker'); if ((q.opts || []).some(o => o.n !== 'security_invoker')) unsure('option de vue');
      S.db.v[k] = { src: q.text, cols: p.cols, acl: old ? old.acl : ACL(k), ...(inv && inv.v !== 'false' ? { inv: true } : {}) }; return { tag: 'CREATE VIEW', act: { made: k } };
    },
    matview(S, q) { const k = place(S, q.tb); if (taken(S, k)) fail('42P07', `relation "${q.tb.n}" already exists`); const p = S.plan(q.q), R = p.run({}); S.db.v[k] = { mat: true, src: q.text, cols: p.cols, rows: R.map((r, i) => [i + 1, ...r.slice(1)]), acl: ACL(k) }; return { tag: 'SELECT ' + R.length, act: { made: k } }; },
    refresh(S, q) { const k = keyOf(q.tb.s, q.tb.n), v = S.db.v[k]; if (!v) fail('42P01', `relation "${rel(q.tb)}" does not exist`); if (!v.mat) fail('0A000', `"${q.tb.n}" is not a materialized view`); S.owner(v, 'materialized view ' + q.tb.n); const R = S.plan(queryOf(v.src)).run({}); v.rows = R.map((r, i) => [i + 1, ...r.slice(1)]); return { tag: 'REFRESH MATERIALIZED VIEW', act: { on: k } }; },
    index(S, q) {
      const h = S.table(q.tb); if (!h) unsure('index sur une vue'); const { k, t } = h; S.owner(t, 'table ' + last(k));
      const name = c => (c.e.t === 'col' ? c.e.n : c.e.t === 'fn' ? c.e.n : 'expr'), n = q.n || free(S, k, `${last(k)}_${q.cols.map(name).join('_')}_idx`); if (taken(S, `${schemaOf(k)}.${n}`)) { if (q.ine) { S.note('NOTICE', `relation "${n}" already exists, skipping`); return { tag: 'CREATE INDEX', act: { none: true } }; } fail('42P07', `relation "${n}" already exists`); }
      if (!['btree', 'gin', 'gist', 'hash', 'brin'].includes(q.m)) fail('42704', `access method "${q.m}" does not exist`);
      const ty = q.cols.map(c => S.bind(c.e, { ...S.scopeOf(k, t), where: 'index expressions' }).t); if (q.m === 'gin') ty.forEach(x => { if (!/^(jsonb|tsvector)$/.test(x) && !x.endsWith('[]') && !q.cls) fail('42704', `data type ${base(x)} has no default operator class for access method "gin"`, { hint: 'You must specify an operator class for the index or define a default operator class for the data type.' }); }); if (q.cls) unsure('classe d\'opérateurs'); if (['gist', 'brin'].includes(q.m)) unsure(q.m); if (q.where) unsure('index partiel');
      const T0 = typer(S, S.scopeOf(k, t)); const x = { n, m: q.m, uq: q.uq || undefined, cols: q.cols.map(c => SRC(c.e)), show: q.cols.map(c => { const s = Q.deparse(c.e, T0, true); return (c.e.t === 'col' || c.e.t === 'fn' ? s : `(${s})`) + (c.desc ? ' DESC' : ''); }) }; uniqueOn(S, k, t, x); return { tag: 'CREATE INDEX', act: { on: k, idx: n } };
    },
    function(S, q) {
      const k = place(S, q.f), old = S.db.f[k], a = q.a.map(p => ({ n: p.n, ty: S.type(p.ty, p.p), ...(p.d ? { d: SRC(p.d) } : {}) })); if (!q.body) unsure('fonction sans corps');
      if (old && (old.a.length !== a.length || old.a.some((p, i) => base(p.ty) !== base(a[i].ty)))) unsure('fonction surchargée'); if (old && !q.re) fail('42723', `function "${q.f.n}" already exists with same argument types`);
      if (!['sql', 'plpgsql'].includes(q.lang)) { if (/^(plpython3u|plv8|plperl)$/.test(q.lang)) unsure(q.lang); fail('42704', `language "${q.lang}" does not exist`); }
      const ret = q.ret === 'record' || S.db.t[keyOf(null, q.ret)] ? q.ret : S.type(q.ret, q.rp); if (old && base(old.ret) !== base(ret)) fail('42P13', 'cannot change return type of existing function', { hint: `Use DROP FUNCTION ${q.f.n}(${a.map(p => base(p.ty)).join(',')}) first.` });
      const F = { a, ret, lang: q.lang, vol: q.vol, body: q.body, acl: old ? old.acl : { '': 'X', ...(schemaOf(k) === 'public' ? Object.fromEntries(API.map(r => [r, 'X'])) : {}) } }; if (q.setof) F.setof = true; if (q.out) F.out = q.out.map(c => ({ n: c.n, ty: S.type(c.ty) })); if (q.definer) F.definer = true; if (q.strict) F.strict = true; if (q.set.length) F.set = q.set;
      if (q.lang === 'plpgsql') S.program(q.body); else { // le corps SQL est vérifié tout de suite
        let L; try { L = Q.parse(q.body); } catch (e) { if (e instanceof PgError) unsure('corps de fonction : ' + e.message); throw e; } const params = a.map((p, i) => ({ n: p.n || '$' + (i + 1), ty: p.ty })), act = S.act; S.act = null;
        try { L.forEach((s, i) => { if (s.k !== 'select') return; const p = S.plan(s, { params }); if (i === L.length - 1 && !F.setof && ret !== 'void') { if (p.cols.length !== 1) unsure('retour'); if (!implicit(p.cols[0].ty, ret)) fail('42P13', `return type mismatch in function declared to return ${base(ret)}`, { detail: `Actual return type is ${base(p.cols[0].ty)}.`, context: `SQL function "${q.f.n}"` }); } }); } catch (e) { if (e instanceof PgError && e.pos !== undefined) { e.pos += q.bp + 2; } throw e; } finally { S.act = act; }
      }
      S.db.f[k] = F; return { tag: 'CREATE FUNCTION', act: { made: k, fn: true } };
    },
    trigger(S, q) { const h = S.table(q.tb); if (!h) unsure('déclencheur sur une vue'); const { k, t } = h; S.owner(t, 'table ' + last(k)); const f = keyOf(q.f.s, q.f.n), F = S.db.f[f]; if (!F) fail('42883', `function ${rel(q.f)}() does not exist`); if (F.ret !== 'trigger') fail('42P17', `function ${rel(q.f)} must return type trigger`); if (t.trg.some(x => x.n === q.n)) fail('42710', `trigger "${q.n}" for relation "${last(k)}" already exists`); if (!q.each) unsure('déclencheur par instruction'); t.trg.push({ n: q.n, when: q.when, ev: q.ev, f }); return { tag: 'CREATE TRIGGER', act: { on: k, trg: q.n } }; },
    type(S, q) { const k = place(S, q.f); if (S.db.y[k] || S.db.t[k]) fail('42710', `type "${q.f.n}" already exists`); const d = q.l.find((v, i) => q.l.indexOf(v) < i); if (d) fail('23505', 'duplicate key value violates unique constraint "pg_enum_typid_label_index"', { detail: 'Key…' }) || unsure('doublon'); S.db.y[k] = { l: q.l }; return { tag: 'CREATE TYPE', act: { made: k, type: true } }; },
    altertype(S, q) { const y = S.db.y[keyOf(q.f.s, q.f.n)]; if (!y) fail('42704', `type "${q.f.n}" does not exist`); if (y.l.includes(q.v)) { if (q.ine) { S.note('NOTICE', `enum label "${q.v}" already exists, skipping`); return { tag: 'ALTER TYPE', act: { none: true } }; } fail('42710', `enum label "${q.v}" already exists`); } const i = q.ref ? y.l.indexOf(q.ref) : -1; if (q.ref && i < 0) fail('22023', `"${q.ref}" is not an existing enum label`); y.l.splice(q.ref ? i + (q.pos === 'after' ? 1 : 0) : y.l.length, 0, q.v); return { tag: 'ALTER TYPE', act: { on: keyOf(q.f.s, q.f.n) } }; },
    policy(S, q) {
      const h = S.table(q.tb); if (!h) unsure('politique sur une vue'); const { k, t } = h; S.owner(t, 'table ' + last(k)); (q.to || []).forEach(r => { if (![...ROLES, 'public'].includes(r.n)) fail('42704', `role "${r.n}" does not exist`); });
      if (q.cmd === 'INSERT' && q.using) fail('42601', 'only WITH CHECK expression allowed for INSERT'); if (['SELECT', 'DELETE'].includes(q.cmd) && q.check) fail('42601', 'WITH CHECK cannot be applied to SELECT or DELETE'); if (t.pol.some(p => p.n === q.n)) fail('42710', `policy "${q.n}" for table "${last(k)}" already exists`);
      const sc = { ...S.scopeOf(k, t), where: 'policy expressions' }, act = S.act; S.act = null; try { if (q.using) S.cond(q.using, sc, 'POLICY'); if (q.check) S.cond(q.check, sc, 'POLICY'); } finally { S.act = act; }
      const p = { n: q.n, cmd: q.cmd, to: q.to ? q.to.map(r => r.n) : null }; if (q.using) p.using = SRC(q.using); if (q.check) p.check = SRC(q.check); if (q.strict) p.strict = true; t.pol.push(p); return { tag: 'CREATE POLICY', act: { on: k, pol: q.n, off: !t.rls } };
    },
    schema(S, q) { if (S.role !== 'postgres') fail('42501', 'permission denied for database tp'); if (S.db.sc[q.n]) { if (q.ine) { S.note('NOTICE', `schema "${q.n}" already exists, skipping`); return { tag: 'CREATE SCHEMA', act: { none: true } }; } fail('42P06', `schema "${q.n}" already exists`); } S.db.sc[q.n] = {}; return { tag: 'CREATE SCHEMA', act: { schema: q.n } }; },
    publication(S, q) { if (q.all) unsure('for all tables'); if (S.db.p[q.n]) fail('42710', `publication "${q.n}" already exists`); S.db.p[q.n] = q.l.map(x => S.table(x).k); return { tag: 'CREATE PUBLICATION', act: { pub: q.n } }; },
    alterpub(S, q) { const P = S.db.p[q.n]; if (!P) fail('42704', `publication "${q.n}" does not exist`); q.l.forEach(x => { const k = S.table(x).k, i = P.indexOf(k); if (q.a === 'add') { if (i >= 0) fail('42710', `relation "${last(k)}" is already member of publication "${q.n}"`); P.push(k); } else if (q.a === 'drop') { if (i < 0) fail('42704', `relation "${last(k)}" is not part of the publication`); P.splice(i, 1); } }); if (q.a === 'set') S.db.p[q.n] = q.l.map(x => S.table(x).k); return { tag: 'ALTER PUBLICATION', act: { pub: q.n, l: q.l.map(x => keyOf(x.s, x.n)) } }; },
    alterview(S, q) { const v = S.db.v[keyOf(q.tb.s, q.tb.n)]; if (!v) fail('42P01', `relation "${rel(q.tb)}" does not exist`); q.opts.forEach(o => { if (o.n !== 'security_invoker') unsure('option de vue'); if (o.v === 'false' || o.v === 'off') delete v.inv; else v.inv = true; }); return { tag: 'ALTER VIEW', act: { on: keyOf(q.tb.s, q.tb.n) } }; },
    altertable(S, q) {
      const k = keyOf(q.tb.s, q.tb.n), t = S.db.t[k]; if (!t) { if (q.ie) { S.note('NOTICE', `relation "${rel(q.tb)}" does not exist, skipping`); return { tag: 'ALTER TABLE', act: { none: true } }; } if (S.db.v[k]) unsure('alter table sur une vue'); fail('42P01', `relation "${rel(q.tb)}" does not exist`); } S.owner(t, 'table ' + last(k));
      const col = (n, w) => t.cols.find(c => c.n === n) || fail('42703', `column "${n}"${w === false ? '' : ` of relation "${last(k)}"`} does not exist`), done = [], later = [];
      q.l.forEach(a => {
        if (a.a === 'add') {
          if (a.ine && t.cols.some(c => c.n === a.c.n)) { S.note('NOTICE', `column "${a.c.n}" of relation "${last(k)}" already exists, skipping`); return; }
          const c = addColumn(S, k, t, a.c), big = rowsOf(t).length; if (t.big) unsure('grande table'); if (a.c.gen) { S.assign(c, a.c.gen, S.scopeOf(k, t)); c.gen = SRC(a.c.gen); } const f = c.gen ? () => null : S.fallback(c);
          t.rows.forEach(r => { r.push(f({ v: [] })); }); later.push(() => { if (c.gen) t.rows.forEach(r => S.generated(k, t, r)); if (c.nn && big && t.rows.some(r => r[t.cols.indexOf(c) + 1] === null)) { S.act.broke = { k, n: c.n, kind: 'nn' }; fail('23502', `column "${c.n}" of relation "${last(k)}" contains null values`); } }); a.c.cons.forEach(x => later.push(() => addCons(S, k, t, x, true))); done.push(c.n);
        } else if (a.a === 'cons') later.push(() => done.push(addCons(S, k, t, a.c))); else if (a.a === 'dropcons') { const i = t.cons.findIndex(c => c.n === a.n); if (i < 0) { if (a.ie) { S.note('NOTICE', `constraint "${a.n}" of relation "${last(k)}" does not exist, skipping`); return; } fail('42704', `constraint "${a.n}" of relation "${last(k)}" does not exist`); } if (['pk', 'uq'].includes(t.cons[i].k) && Object.values(S.db.t).some(x => x.cons.some(c => c.k === 'fk' && c.ref.t === k))) unsure('contrainte utilisée'); t.cons.splice(i, 1); t.idx = t.idx.filter(x => x.n !== a.n); } else if (a.a === 'drop') {
          const i = t.cols.findIndex(c => c.n === a.n); if (i < 0) { if (a.ie) { S.note('NOTICE', `column "${a.n}" of relation "${last(k)}" does not exist, skipping`); return; } col(a.n); } const re = new RegExp(`\\b${a.n}\\b`); if (t.pol.some(p => re.test(p.using + ' ' + p.check)) || views(S, k).length || t.cols.some(c => c.gen && re.test(c.gen)) || Object.values(S.db.t).some(x => x.cons.some(c => c.k === 'fk' && c.ref.t === k && c.ref.cols.includes(a.n)))) unsure('colonne utilisée ailleurs');
          t.cols.splice(i, 1); t.rows.forEach(r => r.splice(i + 1, 1)); t.cons = t.cons.filter(c => !(c.cols ? c.cols.includes(a.n) : re.test(c.src))); t.idx = t.idx.filter(x => !x.cols.some(c => re.test(c)));
        } else if (a.a === 'rls') { if (a.v) t.rls = true; else delete t.rls; } else if (a.a === 'force') { if (a.v) t.force = true; else delete t.force; } else if (a.a === 'ident') { if (a.v === 'd') delete t.ident; else t.ident = a.v; } else if (a.a === 'nn') { const c = col(a.n), i = t.cols.indexOf(c) + 1; if (a.v && t.rows.some(r => r[i] === null)) { S.act.broke = { k, n: a.n, kind: 'nn' }; fail('23502', `column "${a.n}" of relation "${last(k)}" contains null values`); } if (!a.v && t.cons.some(x => x.k === 'pk' && x.cols.includes(a.n))) fail('42P16', `column "${a.n}" is in a primary key`); if (a.v) c.nn = true; else delete c.nn; } else if (a.a === 'def') { const c = col(a.n); if (a.e) c.def = defText(S, { n: c.n, ty: c.ty, def: a.e }); else delete c.def; } else if (a.a === 'rename') {
          const c = col(a.f, false); if (t.cols.some(x => x.n === a.n)) fail('42701', `column "${a.n}" of relation "${last(k)}" already exists`); if (views(S, k).length || t.pol.length || t.cons.some(x => x.k === 'ck') || t.cols.some(x => x.gen)) unsure('colonne citée ailleurs'); c.n = a.n; const f = L => L && L.map(x => (x === a.f ? a.n : x)); t.cons.forEach(x => { x.cols = f(x.cols); }); t.idx.forEach(x => { x.cols = f(x.cols); x.show = f(x.show); });
        } else if (a.a === 'validate') { const c = t.cons.find(x => x.n === a.n) || fail('42704', `constraint "${a.n}" of relation "${last(k)}" does not exist`); if (c.k === 'ck') { const f = S.cond(exprOf(c.src), S.scopeOf(k, t), 'CHECK'), bad = t.rows.find(r => f({ v: [r] }) === false); if (bad) { S.act.broke = { k, n: c.n, kind: 'old', row: bad }; fail('23514', `check constraint "${c.n}" of relation "${last(k)}" is violated by some row`); } } else S.linked(k, { ...t, cons: [c] }, t.rows); delete c.nv; } else if (a.a === 'name') unsure('renommer une table');
      });
      later.forEach(f => f()); return { tag: 'ALTER TABLE', act: { on: k, l: q.l.map(a => a.a), cols: done } };
    },
    drop(S, q) {
      const D0 = S.db, TAG = 'DROP ' + (FKIND[q.what] || q.what).toUpperCase(), gone = [], hold = [], notes = [];
      if (q.what === 'policy' || q.what === 'trigger') { const h = S.table(q.tb); if (!h) unsure('vue'); S.owner(h.t, 'table ' + last(h.k)); const L = q.what === 'policy' ? h.t.pol : h.t.trg, i = L.findIndex(x => x.n === q.n), w = q.what === 'policy' ? 'policy' : 'trigger'; if (i < 0) { if (q.ie) { S.note('NOTICE', `${w} "${q.n}" for relation "${last(h.k)}" does not exist, skipping`); return { tag: TAG, act: { none: true } }; } fail('42704', `${w} "${q.n}" for table "${last(h.k)}" does not exist`); } L.splice(i, 1); return { tag: TAG, act: { on: h.k, [w === 'policy' ? 'unpol' : 'untrg']: q.n } }; }
      q.l.forEach(n => {
        const k = keyOf(n.s, n.n), miss = (w = FKIND[q.what]) => { if (q.ie) { S.note('NOTICE', `${w} "${n.n}" does not exist, skipping`); return true; } return fail(q.what === 'table' ? '42P01' : '42704', `${w} "${rel(n)}" does not exist`); };
        if (q.what === 'table') {
          const t = D0.t[k]; if (!t) { if (D0.v[k]) fail('42809', `"${n.n}" is not a table`, { hint: `Use DROP ${D0.v[k].mat ? 'MATERIALIZED ' : ''}VIEW to remove a ${D0.v[k].mat ? 'materialized ' : ''}view.` }); miss(); return; } S.owner(t, 'table ' + last(k));
          Object.entries(D0.t).forEach(([ck, C]) => { if (!q.l.some(x => keyOf(x.s, x.n) === ck)) C.cons.filter(c => c.k === 'fk' && c.ref.t === k).forEach(c => hold.push([`constraint ${c.n} on table ${bare(ck)}`, `table ${bare(k)}`, () => { C.cons = C.cons.filter(x => x !== c); }])); });
          views(S, k).forEach(([v, V]) => hold.push([`${V.mat ? 'materialized view' : 'view'} ${bare(v)}`, `table ${bare(k)}`, () => { if (views(S, v).length) unsure('vues en chaîne'); delete D0.v[v]; }]));
          Object.values(D0.p).forEach(P => { const i = P.indexOf(k); if (i >= 0) gone.push(() => P.splice(i, 1)); }); gone.push(() => { t.cols.filter(c => c.seq).forEach(c => delete D0.q[c.seq.includes('.') ? c.seq : 'public.' + c.seq]); delete D0.t[k]; });
        } else if (q.what === 'view' || q.what === 'matview') { const v = D0.v[k]; if (!v) { if (D0.t[k]) fail('42809', `"${n.n}" is not a view`, { hint: 'Use DROP TABLE to remove a table.' }); miss(); return; } if (!!v.mat !== (q.what === 'matview')) fail('42809', `"${n.n}" is not a ${q.what === 'view' ? 'view' : 'materialized view'}`, { hint: `Use DROP ${v.mat ? 'MATERIALIZED VIEW' : 'VIEW'} to remove a ${v.mat ? 'materialized view' : 'view'}.` }); if (views(S, k).length) unsure('vues en chaîne'); gone.push(() => delete D0.v[k]); } else if (q.what === 'index') { const t = Object.entries(D0.t).find(([, x]) => x.idx.some(y => y.n === n.n)); if (!t) { miss(); return; } const x = t[1].idx.find(y => y.n === n.n); if (x.pk || x.cons) fail('2BP01', `cannot drop index ${n.n} because constraint ${n.n} on table ${bare(t[0])} requires it`, { hint: `You can drop constraint ${n.n} on table ${bare(t[0])} instead.` }); gone.push(() => { t[1].idx = t[1].idx.filter(y => y !== x); }); gone.on = t[0]; } else if (q.what === 'function') {
          const F = D0.f[k]; if (!F || n.a && (n.a.length !== F.a.length || n.a.some((y, i) => base(y) !== base(F.a[i].ty)))) { const s = n.a ? `${rel(n)}(${n.a.map(base).join(',')})` : null; if (q.ie) { S.note('NOTICE', `function ${s || rel(n) + '()'} does not exist, skipping`); return; } fail('42883', s ? `function ${s} does not exist` : `could not find a function named "${rel(n)}"`); }
          Object.entries(D0.t).forEach(([ck, C]) => { C.trg.filter(x => x.f === k).forEach(x => hold.push([`trigger ${x.n} on table ${bare(ck)}`, `function ${bare(k)}(${F.a.map(p => base(p.ty)).join(',')})`, () => { C.trg = C.trg.filter(y => y !== x); }])); if (C.pol.some(p => `${p.using} ${p.check}`.includes(n.n + '(')) || C.cols.some(c => `${c.def} ${c.gen}`.includes(n.n + '('))) unsure('fonction utilisée'); }); if (Object.values(D0.v).some(v => v.src.includes(n.n + '('))) unsure('fonction utilisée'); gone.push(() => delete D0.f[k]);
        } else if (q.what === 'type') { const y = D0.y[k]; if (!y) { miss(); return; } Object.entries(D0.t).forEach(([ck, C]) => C.cols.filter(c => base(c.ty) === bare(k)).forEach(c => hold.push([`column ${c.n} of table ${bare(ck)}`, `type ${bare(k)}`, () => unsure('type en cascade')]))); gone.push(() => delete D0.y[k]); } else if (q.what === 'publication') { if (!D0.p[n.n]) { miss(); return; } gone.push(() => delete D0.p[n.n]); } else unsure('drop ' + q.what);
      });
      if (hold.length && !q.casc) { const w = `${FKIND[q.what]} ${bare(keyOf(q.l[0].s, q.l[0].n))}${q.what === 'function' ? `(${D0.f[keyOf(q.l[0].s, q.l[0].n)].a.map(p => base(p.ty)).join(',')})` : ''}`; S.act.holds = hold.map(h => h[0]); if (q.l.length > 1) unsure('plusieurs objets retenus'); fail('2BP01', `cannot drop ${w} because other objects depend on it`, { detail: hold.map(h => `${h[0]} depends on ${h[1]}`).join('\n'), hint: 'Use DROP ... CASCADE to drop the dependent objects too.' }); }
      if (hold.length) { notes.push(...hold.map(h => h[0])); S.note('NOTICE', hold.length === 1 ? `drop cascades to ${notes[0]}` : `drop cascades to ${hold.length} other objects`, hold.length > 1 ? { detail: notes.map(x => 'drop cascades to ' + x).join('\n') } : {}); hold.forEach(h => h[2]()); }
      gone.forEach(f => f()); return { tag: TAG, act: { gone: q.l.map(x => keyOf(x.s, x.n)), also: notes, on: gone.on } };
    },
    grant(S, q) {
      const MAP = { select: 'r', insert: 'a', update: 'w', delete: 'd', truncate: 'D', references: 'x', trigger: 't' }, on = q.on === 'all' ? Object.keys(S.db.t).filter(k => schemaOf(k) === q.l[0].n).map(k => ({ s: schemaOf(k), n: last(k) })) : q.l, keys = [];
      q.to.forEach(r => { if (![...ROLES, 'public'].includes(r.n)) fail('42704', `role "${r.n}" does not exist`); });
      on.forEach(n => {
        if (q.on === 'schema') { const c = S.db.sc[n.n]; if (!c) fail('3F000', `schema "${n.n}" does not exist`); if (S.role !== 'postgres') unsure('grant'); if (q.pr.some(p => p !== 'usage' && p !== 'all')) unsure('droit de schéma'); q.to.forEach(r => { if (r.n === 'public') unsure('public'); if (q.k === 'grant') c[r.n] = 'U'; else delete c[r.n]; }); return; }
        const k = keyOf(n.s, n.n), o = q.on === 'function' ? S.db.f[k] : S.db.t[k] || S.db.v[k]; if (!o || q.on === 'function' && n.a && n.a.length !== o.a.length) fail(q.on === 'function' ? '42883' : '42P01', q.on === 'function' ? `function ${rel(n)}(${(n.a || []).map(base).join(', ')}) does not exist` : `relation "${rel(n)}" does not exist`); if (S.role !== 'postgres') fail('42501', `permission denied for ${q.on === 'function' ? 'function' : 'table'} ${n.n}`);
        const P = q.pr[0] === 'all' ? q.on === 'function' ? ['X'] : ['a', 'r', 'w', 'd', 'D', 'x', 't'] : q.pr.map(p => (q.on === 'function' ? p === 'execute' ? 'X' : fail('0LP01', `invalid privilege type ${p.toUpperCase()} for function`) : MAP[p] || fail('0LP01', `invalid privilege type ${p.toUpperCase()} for table`))); keys.push(k);
        q.to.forEach(r => { const id = r.n === 'public' ? '' : r.n; if (id === 'postgres') unsure('droits du propriétaire'); const has = new Set((o.acl[id] || '').split('')); P.forEach(p => { if (q.k === 'grant') has.add(p); else has.delete(p); }); const s = 'arwdDxtX'.split('').filter(p => has.has(p)).join(''); if (s) o.acl[id] = s; else delete o.acl[id]; });
      });
      return { tag: q.k.toUpperCase(), act: { keys, to: q.to.map(r => r.n), pr: q.pr, what: q.on } };
    },
    revoke(S, q) { return DDL.grant(S, q); },
    truncate(S, q) { const L = q.l.map(x => S.table(x)), keys = L.map(x => x.k); L.forEach(({ k, t }) => { if (!S.can(t, 'D')) fail('42501', `permission denied for table ${last(k)}`); const c = Object.entries(S.db.t).find(([ck, C]) => !keys.includes(ck) && C.cons.some(x => x.k === 'fk' && x.ref.t === k)); if (c && q.casc) { S.note('NOTICE', `truncate cascades to table "${last(c[0])}"`); c[1].rows = []; keys.push(c[0]); } else if (c) fail('0A000', 'cannot truncate a table referenced in a foreign key constraint', { detail: `Table "${last(c[0])}" references "${last(k)}".`, hint: `Truncate table "${last(c[0])}" at the same time, or use TRUNCATE ... CASCADE.` }); t.rows = []; if (q.restart) t.cols.filter(x => x.seq).forEach(x => { S.db.q[x.seq.includes('.') ? x.seq : 'public.' + x.seq] = [1, 0]; }); }); return { tag: 'TRUNCATE TABLE', act: { keys } }; },
    analyze(S, q) { const h = q.tb && S.table(q.tb); if (h) h.t.an = true; return { tag: 'ANALYZE', act: { on: h && h.k } }; },
    vacuum() { return unsure('vacuum'); },
    // Le plan : seulement ce que ce petit moteur sait chiffrer, sur la grande table de la leçon
    explain(S, q) {
      const s = q.q; if (s.k !== 'select' || !s.from || s.from.length > 1 || s.from[0].t !== 'table') unsure('plan'); const { k, t } = S.table(s.from[0]) || {}; if (!t || !t.big || s.group || s.order || s.having) unsure('plan'); S.plan(s);
      const w = s.where, count = s.cols.length === 1 && s.cols[0].e && s.cols[0].e.t === 'fn' && s.cols[0].e.star, col = w && w.t === 'bin' && w.op === '=' && w.l.t === 'col' ? w.l.n : null, n = last(k), wd = count ? 0 : 13; if (w && (!col || w.r.t !== 'num') || !w && s.limit || !count && !s.cols[0].star) unsure('plan'); let L, used = null;
      const val = w && w.r.v, ix = col && t.idx.find(x => x.cols[0] === col);
      if (!w) L = [`Seq Scan on ${n}  (cost=0.00..771.00 rows=${t.big} width=${wd})`]; else if (col === 'id') { used = ix.n; L = [`Index ${count ? 'Only ' : ''}Scan using ${ix.n} on ${n}  (cost=0.29..8.31 rows=1 width=${wd})`, `  Index Cond: (id = ${val})`]; } else if (col !== 'utilisateur' || val < 1 || val > 999) unsure('plan'); else if (!ix) L = [`Seq Scan on ${n}  (cost=0.00..896.00 rows=48 width=${wd})`, `  Filter: (utilisateur = ${val})`]; else { used = ix.n; if (count) L = [`Index Only Scan using ${ix.n} on ${n}  (cost=0.29..5.13 rows=48 width=0)`, `  Index Cond: (utilisateur = ${val})`]; else L = [`Bitmap Heap Scan on ${n}  (cost=4.66..130.25 rows=48 width=${wd})`, `  Recheck Cond: (utilisateur = ${val})`, `  ->  Bitmap Index Scan on ${ix.n}  (cost=0.00..4.65 rows=48 width=0)`, `        Index Cond: (utilisateur = ${val})`]; }
      if (s.limit) unsure('plan'); if (count) { const c = !w ? ['896.00', '896.01'] : used && col !== 'id' ? ['5.25', '5.26'] : used ? ['8.31', '8.32'] : ['896.12', '896.13']; L = [`Aggregate  (cost=${c[0]}..${c[1]} rows=1 width=8)`, `  ->  ${L[0]}`, ...L.slice(1).map(x => '      ' + x)]; }
      const hits = !w ? t.big : rowsOf(t).filter(r => r[t.cols.findIndex(c => c.n === col) + 1] === Number(val)).length; if (q.an) L = [...L, 'Planning Time: 0.176 ms', `Execution Time: ${used ? '0.174' : '3.412'} ms`];
      return { k: 'explain', tag: 'EXPLAIN', cols: [{ n: 'QUERY PLAN', ty: T }], rows: L.map(x => [null, x]), act: { on: k, used, seq: !used, hits, big: t.big, an: q.an, soft: q.an, count } };
    }
  };

  const source = s => { SOURCE = s; };
  return { Session, empty, copy, rowsOf, keyOf, bare, last, schemaOf, exprOf, queryOf, shown, source, API, ROLES, toJson, SYS, uuidOf, typer };
})();
