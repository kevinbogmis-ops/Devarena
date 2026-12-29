// ==========================================================================
// DEVARENA - SCÈNE VIVANTE SUPABASE : LE TERMINAL ET LA PLATEFORME
// Un petit shell (tubes, redirections, variables), psql (scene-supa-psql.js), et autour de la base : l'API REST, Auth, Storage,
// Realtime, les Edge Functions, le CLI Supabase et le pooler. L'API REST traduit la demande en SQL, puis l'exécute avec le rôle de l'appelant.
// Le SQL est confronté à un vrai PostgreSQL 16. Les services, eux, suivent la documentation : aucun vrai projet Supabase n'a servi.
//
// L'état : { files, vars, db, svc: { users, buckets, serve, fns, pushed, live }, pool, conn, pkgs }
// SupaSim.run(commande, état) rend { state, out, acts, sure, why, exact, code }
// Dépend de scene-supa-sql.js, scene-supa-db.js et scene-supa-psql.js.
// ==========================================================================

const SupaSim = (() => {
  const Q = SupaSql, D = SupaDb, P = SupaPsql, { Unsure, unsure, PgError, show, base } = Q, copy = D.copy;
  const ALICE = '11111111-1111-1111-1111-111111111111', BOB = '22222222-2222-2222-2222-222222222222', HOST = 'https://abcdefghijklmnop.supabase.co', LOCAL = 'http://127.0.0.1:54321';
  const HOLE = '\u0001'; // une valeur qui change d'une machine à l'autre : si elle arrive à l'écran, la réponse n'est pas calculable
  const b64 = s => { const B = new TextEncoder().encode(s), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let o = ''; for (let i = 0; i < B.length; i += 3) { const n = B[i] << 16 | (B[i + 1] || 0) << 8 | (B[i + 2] || 0); o += A[n >> 18] + A[n >> 12 & 63] + (i + 1 < B.length ? A[n >> 6 & 63] : '=') + (i + 2 < B.length ? A[n & 63] : '='); } return o; };
  const unb64 = s => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', out = []; let n = 0, k = 0; for (const c of s.replace(/=+$/, '')) { const v = A.indexOf(c); if (v < 0) break; n = n << 6 | v; k += 6; if (k >= 8) { k -= 8; out.push(n >> k & 255); n &= (1 << k) - 1; } } return new TextDecoder().decode(new Uint8Array(out)); };
  const empty = () => ({ files: {}, vars: { SUPABASE_URL: HOST, SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_exemple', SUPABASE_SECRET_KEY: 'sb_secret_exemple', ACCESS_TOKEN: 'eyJhbGciOi…alice' }, db: D.empty(), svc: {} });

  // ------------------------------------------------------------------------
  // Le shell : lecture. Un mot = morceaux { k: 's' | 'v', v, q (protégé par des guillemets) }
  // ------------------------------------------------------------------------
  function read(src) {
    let i = 0;
    const bad = () => unsure('shell : ' + src.slice(i, i + 20)), sp = () => { while (src[i] === ' ' || src[i] === '\t' || src[i] === '\\' && src[i + 1] === '\n') i += src[i] === '\\' ? 2 : 1; };
    const dollar = q => { const m = /^\$(?:\{(\w+)\}|(\w+))/.exec(src.slice(i)); if (!m) { if (/^\$[({]/.test(src.slice(i))) bad(); i++; return { k: 's', v: '$', q }; } i += m[0].length; return { k: 'v', n: m[1] || m[2], q }; };
    function word() {
      const w = [], add = (v, q) => { const l = w[w.length - 1]; if (l && l.k === 's' && l.q === q) l.v += v; else w.push({ k: 's', v, q }); };
      while (i < src.length) {
        const c = src[i];
        if (c === '\'') { const e = src.indexOf('\'', i + 1); if (e < 0) bad(); add(src.slice(i + 1, e), true); i = e + 1; } else if (c === '"') {
          i++; add('', true);
          while (src[i] !== '"') { if (i >= src.length || src[i] === '`') bad(); if (src[i] === '\\' && /["\\$`]/.test(src[i + 1])) { add(src[i + 1], true); i += 2; } else if (src[i] === '$') w.push(dollar(true)); else add(src[i++], true); }
          i++;
        } else if (c === '\\') { add(src[i + 1], true); i += 2; } else if (c === '$') w.push(dollar(false)); else if (/[\s;|&()<>]/.test(c)) break; else { if (/[`*?]/.test(c) && !/=/.test(src.slice(src.lastIndexOf(' ', i), i))) bad(); add(c, false); i++; }
      }
      return w;
    }
    function redir() { const m = /^(2>&1|2>|&>|>>|>|<)/.exec(src.slice(i)); if (!m) return null; i += m[0].length; if (m[1] === '2>&1') return { t: m[1] }; if (src[i] === '<') bad(); sp(); return { t: m[1], to: word() }; }
    function command() {
      const set = [], words = [], re = []; sp(); const a = i;
      for (;;) {
        sp(); const r = redir(); if (r) { re.push(r); continue; }
        if (i >= src.length || /[;|&\n]/.test(src[i])) break;
        const m = !words.length && /^(\w+)=/.exec(src.slice(i)); if (m) { i += m[0].length; set.push([m[1], /[\s;|&]/.test(src[i] || ' ') ? [] : word()]); continue; }
        const b = i; words.push(word()); if (i === b) bad();
      }
      return { set, words, re, src: src.slice(a, i).trim() };
    }
    const L = []; let link = ';';
    for (;;) {
      sp(); while (src[i] === '\n') { i++; sp(); } if (i >= src.length) return L;
      const pipe = [command()]; sp(); while (src[i] === '|' && src[i + 1] !== '|') { i++; pipe.push(command()); sp(); }
      if (pipe.some(c => !c.words.length && !c.set.length)) bad();
      L.push({ link, pipe });
      if (src.startsWith('&&', i)) { link = '&&'; i += 2; } else if (src.startsWith('||', i)) { link = '||'; i += 2; } else if (src[i] === ';' || src[i] === '\n') { link = ';'; i++; } else if (i < src.length) bad();
    }
  }

  const lines = t => { const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); return l; }, ends = l => (l.length ? l.join('\n') + '\n' : '');
  const push = (X, a) => { X.acts.push(a); return a; };
  const FILTER = /^(cut|head|tail|wc|grep|base64|sort)$/;

  const JOBS = {
    echo: (X, a) => { const n = a[0] === '-n'; return (n ? a.slice(1) : a).join(' ') + (n ? '' : '\n'); },
    cat: (X, a, inp) => (a.length ? a.map(p => { const t = X.S.files[p]; if (t === undefined) { X.err(`cat: ${p}: No such file or directory`); X.code = 1; return ''; } return t; }).join('') : inp),
    wc: (X, a, inp) => (a[0] === '-l' && a.length === 1 ? (inp.match(/\n/g) || []).length + '\n' : unsure('wc')),
    cut: (X, a, inp) => {
      let d = '\t', f = null, c = null; for (let i = 0; i < a.length; i++) { if (a[i] === '-d') d = a[++i]; else if (a[i].startsWith('-d')) d = a[i].slice(2); else if (a[i].startsWith('-f')) f = a[i].slice(2) || a[++i]; else if (a[i].startsWith('-c')) c = a[i].slice(2) || a[++i]; else unsure('cut'); }
      const span = s => { const m = /^(\d*)(-?)(\d*)$/.exec(s) || unsure('cut'); return [Number(m[1] || 1), m[2] ? Number(m[3] || 1e9) : Number(m[1])]; };
      // cut -c compte des octets avec les outils GNU
      if (c) { const [x, y] = span(c); return ends(lines(inp).map(l => { const B = new TextEncoder().encode(l).slice(x - 1, y), s = new TextDecoder().decode(B); return s.includes('\ufffd') ? s.replace(/\ufffd+$/, '') : s; })); }
      const [x, y] = span(f || unsure('cut')); return ends(lines(inp).map(l => (l.includes(d) ? l.split(d).slice(x - 1, y).join(d) : l)));
    },
    head: (X, a, inp) => { const m = /^(?:-n ?)?-?(\d+)$/.exec(a.join(' ')) || (a.length ? unsure('head') : [0, 10]); return ends(lines(inp).slice(0, Number(m[1]))); },
    tail: (X, a, inp) => { const m = /^(?:-n ?)?-?(\d+)$/.exec(a.join(' ')) || (a.length ? unsure('tail') : [0, 10]); return ends(lines(inp).slice(-Number(m[1]))); },
    sort: (X, a, inp) => (a.length ? unsure('sort') : ends(lines(inp).sort())),
    grep: (X, a, inp) => { const f = a.filter(x => /^-/.test(x)).join(''), [p, file, more] = a.filter(x => !/^-/.test(x)); if (/[^-civE]/.test(f) || more) unsure('grep'); const re = new RegExp(p, f.includes('i') ? 'i' : ''), L = lines(file === undefined ? inp : X.S.files[file] ?? unsure('grep')).filter(l => re.test(l) !== f.includes('v')); X.code = L.length ? 0 : 1; return f.includes('c') ? L.length + '\n' : ends(L); },
    base64: (X, a, inp) => (/^(-d|--decode)$/.test(a[0] || '') ? unb64(inp.replace(/\s/g, '')) : a.length ? unsure('base64') : b64(inp) + '\n'),
    ls: (X, a) => { const d = (a[0] || '').replace(/\/$/, ''); if (/^-/.test(d)) unsure('ls'); const L = [...new Set(Object.keys(X.S.files).filter(p => (d ? p.startsWith(d + '/') : true)).map(p => (d ? p.slice(d.length + 1) : p).split('/')[0]))].filter(n => n[0] !== '.').sort(); if (!L.length && d) unsure('ls'); return ends(L); },
    rm: (X, a) => { a.forEach(p => { if (X.S.files[p] === undefined) unsure('rm'); delete X.S.files[p]; push(X, { k: 'rm', p }); }); return ''; },
    sed: (X, a, inp) => {
      const inPlace = a[0] === '-i', r = inPlace ? a.slice(1) : a, m = /^s(.)((?:\\.|(?!\1).)*)\1((?:\\.|(?!\1).)*)\1(g?)$/.exec(r[0] || '') || unsure('sed'); if (/[\\+?(|]/.test(m[2]) || /[\\&]/.test(m[3])) unsure('sed');
      const t = r[1] === undefined ? inp : X.S.files[r[1]] ?? unsure('sed'), out = lines(t).map(l => l.replace(new RegExp(m[2].replace(/[{}]/g, '\\$&'), m[4]), () => m[3])).join('\n') + '\n';
      if (!inPlace) return out; const old = X.S.files[r[1]]; X.S.files[r[1]] = out; push(X, { k: 'write', p: r[1], old, how: 'sed' }); return '';
    },
    export: (X, a) => { a.forEach(x => { const m = /^(\w+)=([\s\S]*)$/.exec(x) || unsure('export'); X.S.vars[m[1]] = m[2]; push(X, { k: 'var', n: m[1], v: m[2] }); }); return ''; },
    source: (X, a) => { const t = X.S.files[a[0]] ?? unsure('source'), set = []; lines(t).forEach(l => { if (!l.trim() || l[0] === '#') return; const m = /^(\w+)=(\S*)$/.exec(l) || unsure('source'); X.S.vars[m[1]] = m[2]; set.push(m[1]); }); push(X, { k: 'source', p: a[0], set }); return ''; },
    true: () => '', mkdir: () => '', psql, pg_dump: dump, pgbench: bench, curl, supabase: cli, npm, node
  };

  // ------------------------------------------------------------------------
  // psql et pg_dump
  // ------------------------------------------------------------------------
  const START = { now: Date.UTC(2026, 11, 28, 10, 0, 0) };
  function psql(X, a, inp) {
    const S = X.S, jobs = [], o = { ...START, seed: 0 }; let port = 5432, file = null;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (/^-[qtAX]*c$/.test(x)) { [...x.slice(1, -1)].forEach(f => flag(f)); jobs.push({ c: a[++i] ?? unsure('psql -c') }); } else if (/^-[qtAX]*f$/.test(x)) { [...x.slice(1, -1)].forEach(f => flag(f)); file = a[++i]; const t = S.files[file]; if (t === undefined) { X.err(`psql: error: ${file}: No such file or directory`); X.code = 1; return ''; } jobs.push({ f: file, text: t, dump: /PostgreSQL database dump/.test(t) }); } else if (/^-[qtAX]+$/.test(x)) [...x.slice(1)].forEach(f => flag(f)); else if (x === '-v') { if (a[++i] !== 'ON_ERROR_STOP=1') unsure('psql -v'); o.stop = true; } else if (x === '-p') port = Number(a[++i]); else if (x === '-d' || x === '-h' || x === '-U') i++; else unsure('psql ' + x);
    }
    function flag(f) { if (f === 'q') o.quiet = true; else if (f === 't') o.tuples = true; else if (f === 'A') o.raw = true; }
    if (!jobs.length) { if (!inp) unsure('psql interactif'); jobs.push({ f: '<stdin>', text: inp }); }
    if (port !== 5432 && !(port === 6543 && S.pool)) unsure('port ' + port);
    push(X, { k: 'psql', port, file, jobs: jobs.map(j => j.c || j.f), opt: { ...o } });
    if (jobs.length === 1 && /pg_stat_activity/.test(jobs[0].c || '')) {
      if (!/^select count\(\*\) as (\w+) from pg_stat_activity where datname = 'tp' and pid <> pg_backend_pid\(\)$/.test(jobs[0].c) || o.tuples) unsure('pg_stat_activity');
      const n = S.conn || 0; push(X, { k: 'sql', a: { k: 'conns', n, scan: [], role: 'postgres', src: jobs[0].c } }); return P.table([{ n: RegExp.$1, ty: 'bigint' }], [[null, n]]);
    }
    const r = P.session(S.db, jobs, o); if (r.acts.some(q => q.soft)) X.soft = true;
    r.acts.forEach(q => push(X, { k: 'sql', a: q, db: q.S }));
    const out = []; r.out.forEach(([fd, t]) => { if (fd === 1) { if (X.merged || X.direct) { X.send(t); } else out.push(t); } else X.err(t, true); });
    X.code = r.code; return out.join('');
  }

  // La sauvegarde d'une table simple (colonnes, compteur, clé primaire), telle que pg_dump 16 l'écrit
  function dump(X, a) {
    let name = null, what = 'all'; a.forEach((x, i) => { let m; if (x === '--no-owner') return; if ((m = /^--table=([\w.]+)$/.exec(x))) name = m[1]; else if (x === '-t') name = a[i + 1]; else if (a[i - 1] === '-t') return; else if (x === '--schema-only') what = 'schema'; else if (x === '--data-only') what = 'data'; else unsure('pg_dump ' + x); });
    if (!a.includes('--no-owner') || !name) unsure('pg_dump sans table'); name = name.replace(/^public\./, '');
    const k = 'public.' + name, t = X.S.db.t[k]; if (!t) { X.err('pg_dump: error: no matching tables were found'); X.code = 1; push(X, { k: 'dump', none: name }); return ''; }
    const pk = t.idx.find(x => x.pk), ser = t.cols.find(c => c.serial); if (t.cons.some(c => c.k !== 'pk') || t.idx.length > (pk ? 1 : 0) || t.pol.length || t.trg.length || t.rls || t.ident || t.cols.some(c => c.gen || c.ident || c.def && !c.serial) || !t.acl) unsure('sauvegarde de cette table');
    const seq = `public.${name}_id_seq`, B = [], sec = (n, ty, body) => B.push(`--\n-- Name: ${n}; Type: ${ty}; Schema: public; Owner: -\n--\n\n${body}\n`), cols = t.cols.map(c => c.n), cell = (v, ty) => (v === null ? '\\N' : show(v, ty).replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n'));
    if (ser && ser.n !== 'id') unsure('compteur');
    if (what !== 'data') sec(name, 'TABLE', `CREATE TABLE ${k} (\n${t.cols.map(c => `    ${c.n} ${c.ty}${c.nn ? ' NOT NULL' : ''}`).join(',\n')}\n);`);
    if (what !== 'data' && ser) { sec(`${name}_id_seq`, 'SEQUENCE', `CREATE SEQUENCE ${seq}\n    AS integer\n    START WITH 1\n    INCREMENT BY 1\n    NO MINVALUE\n    NO MAXVALUE\n    CACHE 1;`); sec(`${name}_id_seq`, 'SEQUENCE OWNED BY', `ALTER SEQUENCE ${seq} OWNED BY ${k}.id;`); sec(`${name} id`, 'DEFAULT', `ALTER TABLE ONLY ${k} ALTER COLUMN id SET DEFAULT nextval('${seq}'::regclass);`); }
    if (what !== 'schema') { B.push(`--\n-- Data for Name: ${name}; Type: TABLE DATA; Schema: public; Owner: -\n--\n\nCOPY ${k} (${cols.join(', ')}) FROM stdin;\n${ends(t.rows.map(r => t.cols.map((c, i) => cell(r[i + 1], c.ty)).join('\t')))}\\.\n`); if (ser) { const q = X.S.db.q[seq] || [1, 0]; B.push(`--\n-- Name: ${name}_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -\n--\n\nSELECT pg_catalog.setval('${seq}', ${q[0]}, ${q[1] ? 'true' : 'false'});\n`); } }
    if (what !== 'data') { if (pk) sec(`${name} ${pk.n}`, 'CONSTRAINT', `ALTER TABLE ONLY ${k}\n    ADD CONSTRAINT ${pk.n} PRIMARY KEY (${pk.cols.join(', ')});`); if (D.API.some(r => t.acl[r] !== 'arwdDxt')) unsure('droits'); sec(`TABLE ${name}`, 'ACL', D.API.map(r => `GRANT ALL ON TABLE ${k} TO ${r};`).join('\n')); if (ser) sec(`SEQUENCE ${name}_id_seq`, 'ACL', D.API.map(r => `GRANT ALL ON SEQUENCE ${seq} TO ${r};`).join('\n')); }
    const key = 'Ex3mpl3'.padEnd(63, 'AbCdEf0123'), H = `--\n-- PostgreSQL database dump\n--\n\n\\restrict ${key}\n\n-- Dumped from database version 16.16 (Debian 16.16-1.pgdg13+1)\n-- Dumped by pg_dump version 16.16 (Debian 16.16-1.pgdg13+1)\n\nSET statement_timeout = 0;\nSET lock_timeout = 0;\nSET idle_in_transaction_session_timeout = 0;\nSET client_encoding = 'UTF8';\nSET standard_conforming_strings = on;\nSELECT pg_catalog.set_config('search_path', '', false);\nSET check_function_bodies = false;\nSET xmloption = content;\nSET client_min_messages = warning;\nSET row_security = off;\n${what === 'data' ? '' : '\nSET default_tablespace = \'\';\n\nSET default_table_access_method = heap;\n'}`;
    const text = `${H}\n${B.join('\n\n')}\n\n--\n-- PostgreSQL database dump complete\n--\n\n\\unrestrict ${key}\n\n`; push(X, { k: 'dump', on: k, n: t.rows.length, what, text }); return text;
  }

  // La charge : combien de clients, combien de vraies connexions
  function bench(X, a) {
    let c = 1, t = 10, port = 5432, f = null, db = null; for (let i = 0; i < a.length; i++) { if (a[i] === '-n') continue; if (a[i] === '-f') f = a[++i]; else if (a[i] === '-c') c = Number(a[++i]); else if (a[i] === '-t') t = Number(a[++i]); else if (a[i] === '-p') port = Number(a[++i]); else if (/^-/.test(a[i])) unsure('pgbench ' + a[i]); else db = a[i]; }
    if (!f || X.S.files[f] === undefined || db !== 'tp' || !(c > 0 && t > 0) || !X.S.pool || ![5432, 6543].includes(port)) unsure('pgbench'); const pool = port === 6543, max = 100, act = push(X, { k: 'bench', c, t, port, pool, max, size: X.S.pool.size, f });
    if (c > X.S.pool.max) unsure('max_client_conn');
    // Le pooler garde ses vraies connexions ouvertes : elles comptent dans le plafond
    const open = X.S.conn || 0; X.err(`pgbench (16.16 (Debian 16.16-1.pgdg13+1))`);
    if (!pool && c + open > max) { act.fail = max - open; X.err(`pgbench: error: connection to server at "127.0.0.1", port 5432 failed: FATAL:  sorry, too many clients already\npgbench: error: could not create connection for client ${max - open}`); X.code = 1; return ''; }
    if (pool) X.S.conn = Math.max(open, Math.min(c, X.S.pool.size)); const n = c * t;
    return `transaction type: ${f}\nscaling factor: 1\nquery mode: simple\nnumber of clients: ${c}\nnumber of threads: 1\nmaximum number of tries: 1\nnumber of transactions per client: ${t}\nnumber of transactions actually processed: ${n}/${n}\nnumber of failed transactions: 0 (0.000%)\nlatency average = ${HOLE} ms\ninitial connection time = ${HOLE} ms\ntps = ${HOLE} (without initial connection time)\n`;
  }

  // ------------------------------------------------------------------------
  // L'API REST : la demande HTTP devient une instruction SQL, exécutée avec le rôle de l'appelant
  // ------------------------------------------------------------------------
  const J = JSON.stringify, lit = v => `'${String(v).replace(/'/g, '\'\'')}'`, id = n => (/^[a-z_][a-z0-9_]*$/.test(n) ? n : `"${n}"`);
  const OPS = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };
  const pgBody = e => J({ code: e.code, details: e.detail || null, hint: e.hint || null, message: e.message });
  // Qui parle ? La clé donne l'application, le jeton donne l'utilisateur
  function caller(S, key, token) {
    if (!key) return { status: 401, body: J({ message: 'No API key found in request', hint: 'No `apikey` request header or url param was found.' }), stop: 'nokey' };
    const pub = key === S.vars.SUPABASE_PUBLISHABLE_KEY || key === S.vars.SUPABASE_ANON_KEY, sec = key === S.vars.SUPABASE_SECRET_KEY; if (!pub && !sec) return { status: 401, body: J({ message: 'Invalid API key', hint: 'Double check your Supabase `anon` or `service_role` API key.' }), stop: 'badkey' };
    if (token && token !== key) { if (token !== S.vars.ACCESS_TOKEN) return { status: 401, body: J({ code: 'PGRST301', details: 'Expected 3 parts in JWT; got 1', hint: null, message: 'JWSError (CompactDecodeError Invalid number of parts: Expected 3 parts; got 1)' }), stop: 'badtoken' }; return { role: 'authenticated', uid: ALICE, key: sec ? 'secret' : 'pub' }; }
    return { role: sec ? 'service_role' : 'anon', key: sec ? 'secret' : 'pub' };
  }
  const claims = w => (w.uid ? { 'request.jwt.claims': J({ sub: w.uid, role: w.role }) } : { 'request.jwt.claims': J({ role: w.role }) });
  // Exécute une instruction au nom de l'appelant ; rend { act, cols, rows } ou { err }
  function as(X, w, sql) {
    const S = new D.Session(X.S.db, { ...START, seed: 0, role: w.role, vars: claims(w) }), keep = copy(X.S.db); D.source(sql); let q;
    try { q = Q.parse(sql)[0]; const r = S.exec(q, false); S.flush(); r.act.tag = r.tag; r.act.S = copy(X.S.db); return { act: r.act, cols: r.cols, rows: r.rows }; } catch (e) { if (!(e instanceof PgError)) throw e; const act = Object.assign(S.act || {}, { k: q ? q.k : 'syntax', err: e.message, code: e.code, src: sql, e, q }); S.failed(); if (S.tx) S.close(false); X.S.db = keep; act.S = copy(keep); return { act, err: e }; }
  }
  const rowJson = (cols, r) => '{' + cols.map((c, i) => `${J(c.n)}:${J(D.toJson(r[i + 1], c.ty))}`).join(',') + '}';
  const rowsJson = (cols, rows) => '[' + rows.map(r => rowJson(cols, r)).join(', \n ') + ']';

  function filters(t, L) {
    const col = n => { if (!/^[a-z_]\w*$/.test(n)) unsure('filtre ' + n); return `${t}.${id(n)}`; };
    return L.map(([n, v]) => {
      const m = /^(not\.)?(\w+)\.([\s\S]*)$/.exec(v); if (!m || !(m[2] in OPS || ['like', 'ilike', 'in', 'is'].includes(m[2]))) return { bad: v, n };
      const not = !!m[1], [, , op, x] = m; let s;
      if (OPS[op]) s = `${col(n)} ${OPS[op]} ${lit(x)}`; else if (op === 'like' || op === 'ilike') s = `${col(n)} ${op} ${lit(x.replace(/\*/g, '%'))}`; else if (op === 'in') { const p = /^\((.*)\)$/.exec(x) || unsure('in'); s = `${col(n)} in (${p[1].split(',').map(y => lit(y.replace(/^"(.*)"$/, '$1'))).join(', ')})`; } else { if (!/^(null|true|false)$/.test(x)) unsure('is'); s = `${col(n)} is ${x}`; }
      return { sql: not ? `not (${s})` : s, n };
    });
  }
  function rest(X, r, w) {
    const name = r.path.replace(/^\/rest\/v1\/?/, '').split('/'), S = X.S, prefer = r.head.prefer || '';
    if (!name[0]) return { status: 200, body: J({ swagger: '2.0', info: { title: 'standard public schema', version: '12.2.3' } }), root: true };
    let body = null; if (r.data !== undefined) { try { body = JSON.parse(r.data); } catch (e) { return { status: 400, body: J({ code: 'PGRST102', details: null, hint: null, message: 'Empty or invalid json' }) }; } }
    const done = (x, status, text, more = {}) => ({ status: x.err ? x.err.code === '42501' && w.role === 'anon' ? 401 : { 42501: 403, 23505: 409, 23503: 409, '42P01': 404 }[x.err.code] || 400 : status, body: x.err ? pgBody(x.err) : text, act: x.act, sql: x.act.src, ...more });
    if (name[0] === 'rpc') {
      const f = S.db.f['public.' + name[1]], keys = Object.keys(body || {}); if (r.m !== 'POST') unsure('RPC en ' + r.m);
      if (!f || f.a.length !== keys.length || f.a.some(p => !keys.includes(p.n))) return { status: 404, body: J({ code: 'PGRST202', details: `Searched for the function public.${name[1]}${keys.length ? ` with parameter${keys.length > 1 ? 's' : ''} ${keys.join(', ')} or with a single unnamed json/jsonb parameter` : ' without parameters or with a single unnamed json/jsonb parameter'}, but no matches were found in the schema cache.`, hint: null, message: `Could not find the function public.${name[1]}${keys.length ? `(${keys.join(', ')})` : ' without parameters'} in the schema cache` }), lost: true };
      const set = f.out || f.setof, x = as(X, w, `select ${set ? '* from ' : ''}${name[1]}(${f.a.map(p => (body[p.n] === null ? 'null' : lit(typeof body[p.n] === 'object' ? J(body[p.n]) : body[p.n]) + '::' + base(p.ty))).join(', ')})`); return done(x, 200, x.err ? '' : set ? rowsJson(x.cols, x.rows) : J(D.toJson(x.rows[0][1], x.cols[0].ty)));
    }
    const k = 'public.' + name[0], t = S.db.t[k] || S.db.v[k]; if (name.length > 1) unsure('chemin');
    if (!t) { const near = [...Object.keys(S.db.t), ...Object.keys(S.db.v)].find(n => n.startsWith('public.') && (n.startsWith(k) || k.startsWith(n))); return { status: 404, body: J({ code: 'PGRST205', details: null, hint: near ? `Perhaps you meant the table '${near}'` : null, message: `Could not find the table '${k}' in the schema cache` }), lost: true }; }
    const F = filters(name[0], r.query.filter(([n]) => !['select', 'order', 'limit', 'offset'].includes(n))), P1 = Object.fromEntries(r.query), bad = F.find(f => f.bad !== undefined);
    if (bad) return { status: 400, body: J({ code: 'PGRST100', details: `unexpected ${J(bad.bad[0] || 'end of input')} expecting "not" or operator (eq, gt, ...)`, hint: null, message: `"failed to parse filter (${bad.bad})" (line 1, column 1)` }), unread: bad.bad };
    const sel = (P1.select || '*').replace(/\s/g, ''), list = sel === '*' ? '*' : sel.split(',').map(c => { if (!/^[a-z_]\w*$/.test(c)) unsure('select=' + c); return `${name[0]}.${id(c)}`; }).join(', '), where = F.length ? ` where ${F.map(f => f.sql).join(' and ')}` : '', back = /return=representation/.test(prefer), ret = back ? ` returning ${list}` : '';
    if (r.m === 'GET' || r.m === 'HEAD') {
      const ord = P1.order ? ' order by ' + P1.order.split(',').map(o => { const [c, d] = o.split('.'); return `${name[0]}.${id(c)}${d === 'desc' ? ' desc' : ''}`; }).join(', ') : '', off = Number(P1.offset || 0), x = as(X, w, `select ${list} from ${name[0]}${where}${ord}${P1.limit ? ` limit ${Number(P1.limit)}` : ''}${off ? ` offset ${off}` : ''}`);
      if (x.err) return done(x); const n = x.rows.length; let tot = '*'; if (/count=exact/.test(prefer)) { const c = as(X, w, `select count(*) from ${name[0]}${where}`); tot = c.rows[0][1]; }
      return done(x, tot !== '*' && n < tot ? 206 : 200, rowsJson(x.cols, x.rows), { range: `${n ? `${off}-${off + n - 1}` : '*'}/${tot}`, n });
    }
    if (r.m === 'POST') { const L = Array.isArray(body) ? body : [body]; if (!body || !L.length) unsure('corps vide'); const keys = Object.keys(L[0]); const miss = keys.find(c => !t.cols.some(y => y.n === c)); if (miss) return { status: 400, body: J({ code: 'PGRST204', details: null, hint: null, message: `Could not find the '${miss}' column of '${name[0]}' in the schema cache` }), lost: true }; const x = as(X, w, keys.length ? `insert into ${name[0]} (${keys.map(id).join(', ')}) values ${L.map(o => `(${keys.map(c => val(o[c])).join(', ')})`).join(', ')}${ret}` : unsure('corps vide')); return done(x, 201, back && !x.err ? rowsJson(x.cols, x.rows) : ''); }
    if (r.m === 'PATCH' || r.m === 'DELETE') { if (!F.length) return { status: 400, body: J({ code: '21000', details: null, hint: null, message: `${r.m === 'PATCH' ? 'UPDATE' : 'DELETE'} requires a WHERE clause` }), safe: true }; const x = as(X, w, (r.m === 'PATCH' ? `update ${name[0]} set ${Object.entries(body || unsure('corps vide')).map(([c, v]) => `${id(c)} = ${val(v)}`).join(', ')}` : `delete from ${name[0]}`) + where + ret); return done(x, back ? 200 : 204, back && !x.err ? rowsJson(x.cols, x.rows) : ''); }
    return unsure('méthode ' + r.m);
  }
  const val = v => (v === null ? 'null' : lit(typeof v === 'object' ? J(v) : v));

  // --- Auth ---
  function auth(X, r, w) {
    const U = X.S.svc.users = X.S.svc.users || [], p = r.path.replace('/auth/v1', ''); let b = {}; if (r.data) { try { b = JSON.parse(r.data); } catch (e) { unsure('corps'); } }
    const no = (status, code, msg, x) => ({ status, body: J({ code: status, error_code: code, msg, ...x }), refused: code });
    if (p === '/signup' && r.m === 'POST') {
      if (!/^\S+@\S+\.\S+$/.test(b.email || '')) return no(400, 'validation_failed', 'Unable to validate email address: invalid format');
      if ((b.password || '').length < 6) return no(422, 'weak_password', 'Password should be at least 6 characters.', { weak_password: { reasons: ['length'] } });
      const old = U.find(u => u.email === b.email), n = U.length; if (!old) U.push({ id: /^alice@/.test(b.email) ? ALICE : /^bob@/.test(b.email) ? BOB : D.uuidOf(900 + n), email: b.email, pw: b.password }); const u = old || U[n];
      return { status: 200, body: J({ id: u.id, email: u.email, confirmation_sent_at: '2026-12-10T10:00:00Z' }), user: u.email, fresh: !old };
    }
    if (p === '/token' && r.m === 'POST' && r.query.some(([n, v]) => n === 'grant_type' && v === 'password')) {
      const u = U.find(x => x.email === b.email); if (!u || u.pw !== b.password) return no(400, 'invalid_credentials', 'Invalid login credentials'); if (!u.ok) return no(400, 'email_not_confirmed', 'Email not confirmed');
      return { status: 200, body: J({ access_token: 'eyJhbGciOiJIUzI1NiJ9…', token_type: 'bearer', expires_in: 3600, refresh_token: 'x7k2…', user: { id: u.id.slice(0, 4) + '…', email: u.email } }), user: u.email, login: true };
    }
    if (p === '/user' && r.m === 'GET') { if (!w.uid) return no(401, 'no_authorization', 'This endpoint requires a valid Bearer token'); const u = U.find(x => x.id === w.uid) || unsure('utilisateur'); return { status: 200, body: J({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email }), user: u.email }; }
    return unsure('Auth ' + p);
  }

  // --- Storage : `rule` est la politique déjà en place dans le projet de la leçon (chacun dans son dossier) ---
  function storage(X, r, w) {
    const B = X.S.svc.buckets = X.S.svc.buckets || {}, p = r.path.replace('/storage/v1/', ''), no = (n, error, message) => ({ status: n === 404 || n === 409 ? 400 : n === 403 ? 400 : n, body: J({ statusCode: String(n), error, message }), refused: message }); let b = {}; if (r.data) b = JSON.parse(r.data);
    const wall = () => no(403, 'Unauthorized', 'new row violates row-level security policy');
    if (p === 'bucket' && r.m === 'POST') { if (w.role !== 'service_role') return { ...wall(), rls: true }; if (B[b.name]) return no(409, 'Duplicate', 'The resource already exists'); B[b.name] = { public: !!b.public, objs: [] }; return { status: 200, body: J({ name: b.name }), bucket: b.name }; }
    let m;
    if ((m = /^object\/public\/([^/]+)\/(.+)$/.exec(p)) && r.m === 'GET') { const k = B[m[1]], o = k && k.objs.find(x => x.n === m[2]); if (!k || !k.public) return no(404, 'Bucket not found', 'Bucket not found'); if (!o) return no(404, 'not_found', 'Object not found'); return unsure('contenu du fichier'); }
    if ((m = /^object\/sign\/([^/]+)\/(.+)$/.exec(p)) && r.m === 'POST') { const k = B[m[1]], o = k && k.objs.find(x => x.n === m[2]); if (!o || !(w.role === 'service_role' || o.owner === w.uid)) return { ...no(404, 'not_found', 'Object not found'), hidden: !!o }; if (!(b.expiresIn > 0)) unsure('expiresIn'); o.sign = b.expiresIn; return { status: 200, body: J({ signedURL: `/object/sign/${m[1]}/${m[2]}?token=eyJ…` }), bucket: m[1], obj: m[2], sign: b.expiresIn }; }
    if ((m = /^object\/([^/]+)\/(.+)$/.exec(p))) {
      const k = B[m[1]], o = k && k.objs.find(x => x.n === m[2]), mine = w.role === 'service_role' || w.uid && m[2].split('/')[0] === 'alice';
      if (r.m === 'POST') { if (!k) return no(404, 'Bucket not found', 'Bucket not found'); if (!r.file) unsure('fichier'); if (X.S.files[r.file] === undefined) unsure('fichier absent'); if (!mine) return { ...wall(), rls: true, bucket: m[1], obj: m[2] }; if (o) return no(409, 'Duplicate', 'The resource already exists'); k.objs.push({ n: m[2], owner: w.uid || null, from: r.file }); return { status: 200, body: J({ Key: `${m[1]}/${m[2]}` }), bucket: m[1], obj: m[2], up: r.file }; }
      if (r.m === 'GET' && (!o || !(w.role === 'service_role' || o.owner === w.uid && w.uid))) return { ...no(404, 'not_found', 'Object not found'), hidden: !!o };
      if (r.m === 'DELETE' && o && mine) { k.objs.splice(k.objs.indexOf(o), 1); return { status: 200, body: J({ message: 'Successfully deleted' }), bucket: m[1], obj: m[2], del: true }; }
    }
    return unsure('Storage ' + p);
  }

  // --- Edge Functions : on lit le petit programme de la leçon ---
  function edge(X, r) {
    const n = r.path.replace('/functions/v1/', ''), S = X.S, V = S.svc, near = r.url.startsWith(LOCAL), f = near ? V.serve && S.files[`supabase/functions/${n}/index.ts`] : V.fns && V.fns[n], tok = (r.head.authorization || '').replace(/^Bearer /, '');
    if (near && !V.serve) return { dead: true };
    if (!f) return near ? unsure('fonction absente') : { status: 404, body: J({ code: 'NOT_FOUND', message: 'Requested function was not found' }), lost: true };
    if (!tok) return { status: 401, body: near ? J({ msg: 'Error: Missing authorization header' }) : J({ code: 401, message: 'Missing authorization header' }), refused: 'jeton', fn: n };
    if (tok !== S.vars.ACCESS_TOKEN && !/^eyJ/.test(tok)) return near ? unsure('jeton refusé en local') : { status: 401, body: J({ code: 401, message: 'Invalid JWT' }), refused: 'jeton', fn: n };
    const a = /const \{ ([\w, ]+) \} = await req\.json\(\)/.exec(f), b = /JSON\.stringify\(\{ (\w+): `([^`]*)` \}\)/.exec(f); if (!a || !b) unsure('programme'); let body; try { body = JSON.parse(r.data || ''); } catch (e) { unsure('corps'); }
    return { status: 200, body: J({ [b[1]]: b[2].replace(/\$\{(\w+)\}/g, (m, k) => (a[1].split(/, */).includes(k) ? String(body[k]) : unsure('variable'))) }), fn: n, near };
  }

  function request(X, r) {
    const S = X.S, url = r.url.replace(/^(https?:\/\/[^/?]+)/, ''), [path, qs = ''] = url.split('?'); r.path = path; r.query = qs ? qs.split('&').map(x => { const i = x.indexOf('='); return [decodeURIComponent(x.slice(0, i)), decodeURIComponent(x.slice(i + 1))]; }) : [];
    const far = r.url.startsWith(HOST), near = r.url.startsWith(LOCAL); if (!far && !near) unsure('adresse ' + r.url);
    const svc = (/^\/(rest|auth|storage|functions)\/v1/.exec(path) || unsure('service'))[1], key = r.head.apikey, tok = (r.head.authorization || '').replace(/^Bearer /, '');
    let w = {}, a; if (svc === 'functions') a = edge(X, r); else { w = caller(S, svc === 'storage' ? key || tok && S.vars.SUPABASE_PUBLISHABLE_KEY : key, tok); if (w.stop === 'badtoken' && svc !== 'rest') unsure('jeton'); a = w.stop ? w : { rest, auth, storage }[svc](X, r, w); }
    return push(X, { k: 'http', svc, near, r, role: w.role || null, uid: w.uid || null, key: w.key || null, ...a });
  }
  function curl(X, a) {
    const r = { m: null, url: null, head: {}, js: false }; let o = null, w = null, only = false;
    for (let i = 0; i < a.length; i++) {
      const x = a[i];
      if (x === '-X') r.m = a[++i]; else if (x === '-H') { const m = /^([\w-]+):\s*(.*)$/.exec(a[++i]) || unsure('en-tête'); r.head[m[1].toLowerCase()] = m[2]; } else if (x === '-d' || x === '--data') { r.data = a[++i]; r.m = r.m || 'POST'; } else if (x === '-F') { const m = /^\w+=@(.+)$/.exec(a[++i]) || unsure('-F'); r.file = m[1]; r.m = r.m || 'POST'; } else if (x === '-o') o = a[++i]; else if (x === '-w') w = a[++i]; else if (/^-[sSI]+$/.test(x)) { if (x.includes('I')) { only = true; r.m = 'HEAD'; } } else if (/^https?:/.test(x)) r.url = x; else if (/^\//.test(x)) unsure('adresse vide'); else unsure('curl ' + x);
    }
    r.m = r.m || 'GET'; if (!r.url) unsure('curl sans adresse');
    if (/[ [\]{}]/.test(r.url)) unsure('adresse mal encodée');
    if (/^(POST|PATCH)$/.test(r.m) && r.data !== undefined && !/json/.test(r.head['content-type'] || '') && !/\/auth\//.test(r.url)) unsure('sans Content-Type');
    const R = request(X, r); if (R.dead) { X.code = 7; return ''; }
    if (o && o !== '/dev/null') unsure('curl -o'); const code = w ? (w === '%{http_code}\\n' || w === '%{http_code}' ? w.replace('%{http_code}', R.status).replace('\\n', '\n') : unsure('curl -w')) : '';
    if (only) return `HTTP/2 ${R.status} \ndate: ${HOLE}\ncontent-type: application/json; charset=utf-8\n${R.range ? `content-range: ${R.range}\n` : ''}`;
    return (o ? '' : R.body) + code;
  }

  // ------------------------------------------------------------------------
  // supabase-js : on lit les appels enchaînés du programme, un par un
  // ------------------------------------------------------------------------
  function npm(X, a) {
    if (a.join(' ') !== 'install @supabase/supabase-js') unsure('npm ' + a.join(' ')); const again = (X.S.pkgs || []).length; X.S.pkgs = ['@supabase/supabase-js']; push(X, { k: 'npm', again: !!again }); if (again) unsure('npm install une seconde fois'); return 'added 14 packages in 3s\n';
  }
  // Un objet ou une valeur JavaScript simple → valeur
  function jsValue(s) { const t = s.trim(); if (t === '') return undefined; const j = t.replace(/'((?:[^'\\]|\\.)*)'/g, (m, x) => J(x.replace(/\\'/g, '\''))).replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":'); try { return JSON.parse(j); } catch (e) { return unsure('valeur ' + t); } }
  function args(s) { const L = []; let d = 0, q = null, b = ''; for (const c of s) { if (q) { b += c; if (c === q) q = null; continue; } if (c === '\'' || c === '"') q = c; if ('([{'.includes(c)) d++; if (')]}'.includes(c)) d--; if (c === ',' && !d) { L.push(b); b = ''; } else b += c; } if (b.trim()) L.push(b); return L; }
  function chain(s) { // .from('x').select(…)… → [[nom, arguments]]
    const L = []; let i = 0;
    while (i < s.length) { const m = /^\s*\.(\w+)\(/.exec(s.slice(i)); if (!m) { if (s.slice(i).trim()) unsure('suite ' + s.slice(i, i + 20)); break; } i += m[0].length; let d = 1, q = null; const a = i; for (; i < s.length && d; i++) { const c = s[i]; if (q) { if (c === q) q = null; continue; } if (c === '\'' || c === '"' || c === '`') q = c; else if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; } L.push([m[1], s.slice(a, i - 1)]); }
    return L;
  }
  function jsCall(X, src) {
    const L = chain(src).filter(([n]) => n !== 'throwOnError'), r = { m: 'GET', url: '', head: { apikey: X.S.vars.SUPABASE_PUBLISHABLE_KEY }, js: true, src: src.trim() }, q = []; let one = false;
    if (L[0][0] === 'rpc') { const [n, o] = args(L[0][1]); r.m = 'POST'; r.data = J(jsValue(o || '{}')); r.url = `${HOST}/rest/v1/rpc/${jsValue(n)}`; if (L.length > 1) unsure('rpc'); } else {
      if (L[0][0] !== 'from') unsure('supabase.' + L[0][0]); r.url = `${HOST}/rest/v1/${jsValue(L[0][1])}`;
      L.slice(1).forEach(([n, t]) => {
        const a = args(t).map(jsValue);
        if (n === 'select') { q.push('select=' + encodeURIComponent((a[0] || '*').replace(/\s/g, ''))); if (r.m !== 'GET') r.head.prefer = 'return=representation'; } else if (n === 'insert') { r.m = 'POST'; r.data = J(a[0]); } else if (n === 'update') { r.m = 'PATCH'; r.data = J(a[0]); } else if (n === 'delete') r.m = 'DELETE'; else if (n in OPS || n === 'is') q.push(`${a[0]}=${n}.${encodeURIComponent(a[1])}`); else if (n === 'like' || n === 'ilike') q.push(`${a[0]}=${n}.${encodeURIComponent(a[1])}`); else if (n === 'in') q.push(`${a[0]}=in.(${a[1].join(',')})`); else if (n === 'order') q.push(`order=${a[0]}.${a[1] && a[1].ascending === false ? 'desc' : 'asc'}`); else if (n === 'limit') q.push('limit=' + a[0]); else if (n === 'range') q.push(`offset=${a[0]}`, `limit=${a[1] - a[0] + 1}`); else if (n === 'single') one = true; else unsure('.' + n + '()');
      });
    }
    if (one) unsure('.single()'); if (q.length) r.url += '?' + q.join('&'); const R = request(X, r), ok = R.status < 300; let v = null; try { v = R.body ? JSON.parse(R.body) : null; } catch (e) { unsure('réponse'); }
    return ok ? { data: v, error: null, status: R.status } : { data: null, error: v, status: R.status };
  }
  // console.log écrit comme Node
  function inspect(v, pad = 0, top = true) {
    if (typeof v === 'string') return top ? v : v.includes('\'') ? (v.includes('"') ? unsure('guillemets') : `"${v}"`) : `'${v}'`; if (v === null || typeof v !== 'object') return String(v);
    const arr = Array.isArray(v), L = arr ? v.map(x => inspect(x, pad + 2, false)) : Object.entries(v).map(([k, x]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`}: ${inspect(x, pad + 2, false)}`); if (!L.length) return arr ? '[]' : '{}'; if (arr && L.length > 6) unsure('longue liste');
    const deep = x => (x && typeof x === 'object' ? 1 + Math.max(0, ...Object.values(x).map(deep)) : 0), n = L.length + (L.length + pad + 1 + 10) + L.reduce((s, x) => s + [...x].length, 0), [a, b] = arr ? '[]' : '{}';
    if (deep(v) <= 3 && n <= 80 && !L.some(x => x.includes('\n'))) return `${a} ${L.join(', ')} ${b}`; const g = ' '.repeat(pad); return `${a}\n${g}  ${L.join(`,\n${g}  `)}\n${g}${b}`;
  }
  function node(X, a) {
    const f = a[0], src = X.S.files[f] ?? unsure('programme absent'); if (a.length > 1 || !(X.S.pkgs || []).length) unsure('supabase-js n\'est pas installé');
    push(X, { k: 'node', p: f }); let out = '', left = src.replace(/^\s*\/\/.*$/gm, '').replace(/^import .*$/gm, '').replace(/^const supabase = createClient\([^\n]*\)$/m, '');
    if (/postgres_changes/.test(src)) return listen(X, f, left);
    const V = {}; const val1 = e => { const p = e.trim().split('.'); if (!(p[0] in V)) return jsValue(e); return p.slice(1).reduce((o, k) => (o === null || o === undefined ? unsure('valeur nulle') : o[k]), V[p[0]]); };
    while (left.trim()) {
      left = left.trimStart(); let m;
      if ((m = /^(?:const|let) \{ ([^}]+) \} = await supabase((?:\s*\.\w+\((?:[^()]|\([^()]*\))*\))+);?/.exec(left))) { const r = jsCall(X, m[2]); m[1].split(',').forEach(p => { const [n, as1] = p.split(':').map(x => x.trim()); if (!(n in r)) unsure(n); V[as1 || n] = r[n]; }); } else if ((m = /^await supabase((?:\s*\.\w+\((?:[^()]|\([^()]*\))*\))+);?/.exec(left))) jsCall(X, m[1]); else if ((m = /^if \((\w+)\) throw \1;?/.exec(left))) { if (V[m[1]]) unsure('exception'); } else if ((m = /^console\.log\((.*)\);?/.exec(left))) { const t = args(m[1]).map(x => inspect(val1(x))).join(' '); push(X, { k: 'log', text: t }); out += t + '\n'; } else unsure('instruction ' + left.slice(0, 30));
      left = left.slice(m[0].length);
    }
    return out;
  }
  // Realtime : le programme s'abonne, puis un message est inséré par quelqu'un d'autre
  function listen(X, f, src) {
    const S = X.S, ev = (/event: '([*A-Z]+)'/.exec(src) || unsure('event'))[1], tb = (/table: '(\w+)'/.exec(src) || unsure('table'))[1], ch = (/\.channel\('(\w+)'\)/.exec(src) || unsure('canal'))[1], k = 'public.' + tb; if (!S.db.t[k] || !/c\.eventType, c\.new/.test(src)) unsure('programme');
    let out = `Abonné au canal « ${ch} ».\n`; push(X, { k: 'sub', ch, on: k, ev }); const x = as(X, { role: 'service_role' }, `insert into ${tb} (salon, texte) values ('general', 'Bonjour !')`); if (x.err) unsure('insertion');
    const t = S.db.t[k], row = t.rows[t.rows.length - 1]; push(X, { k: 'sql', a: { ...x.act, other: true } });
    const pub = (S.db.p.supabase_realtime || []).includes(k); let why = pub ? null : 'pub'; if (!why && ev !== '*' && ev !== 'INSERT') why = 'event';
    if (!why) { const see = as(X, { role: 'anon' }, `select id from ${tb}`); if (see.err) why = 'droit'; else if (!see.rows.length) why = 'rls'; }
    push(X, { k: 'event', on: k, id: row[0], why }); if (why) return out;
    const o = Object.fromEntries(t.cols.map((c, i) => [c.n, D.toJson(row[i + 1], c.ty)])); return out + `Changement reçu : INSERT ${inspect(o)}\n`;
  }

  // ------------------------------------------------------------------------
  // Le CLI Supabase
  // ------------------------------------------------------------------------
  const CONFIG = '# Réglages du projet local\nproject_id = "devarena"\n\n[api]\nport = 54321\n\n[functions.bonjour]\nverify_jwt = true\n';
  function cli(X, a) {
    const S = X.S, V = S.svc, c = a.join(' '); let m;
    if (c === 'init') { if (S.files['supabase/config.toml']) unsure('projet déjà créé'); S.files['supabase/config.toml'] = CONFIG; push(X, { k: 'cli', what: 'init', p: 'supabase/config.toml' }); return 'Generate VS Code settings for Deno? [y/N] n\nFinished supabase init.\n'; }
    if ((m = /^migration new (\w+)$/.exec(c))) { const n = Object.keys(S.files).filter(p => p.startsWith('supabase/migrations/')).length, p = `supabase/migrations/2026121010${String(n * 5).padStart(2, '0')}00_${m[1]}.sql`; S.files[p] = ''; push(X, { k: 'cli', what: 'new', p }); return `Created new migration at ${p}\n`; }
    if (c === 'db push') { const L = Object.keys(S.files).filter(p => p.startsWith('supabase/migrations/')).sort(), done = V.pushed = V.pushed || [], todo = L.filter(p => !done.includes(p.split('/').pop())).map(p => p.split('/').pop()); push(X, { k: 'cli', what: 'push', todo }); if (todo.some(n => !S.files['supabase/migrations/' + n].trim())) unsure('migration vide'); V.pushed.push(...todo); return todo.length ? todo.map(n => `Applying migration ${n}...\n`).join('') + 'Finished supabase db push.\n' : 'Remote database is up to date.\n'; }
    if (c === 'functions serve') { const L = Object.keys(S.files).map(p => /^supabase\/functions\/(\w+)\/index\.ts$/.exec(p)).filter(Boolean).map(x => x[1]); V.serve = true; push(X, { k: 'cli', what: 'serve', fns: L }); return `Serving functions on ${LOCAL}/functions/v1/<function-name>\n${L.map(n => ` - ${LOCAL}/functions/v1/${n}\n`).join('')}`; }
    if ((m = /^functions deploy (\w+)$/.exec(c))) { const p = `supabase/functions/${m[1]}/index.ts`; if (S.files[p] === undefined) unsure('fonction absente'); V.fns = { ...V.fns, [m[1]]: S.files[p] }; push(X, { k: 'cli', what: 'deploy', fn: m[1], p }); return `Deploying Function: ${m[1]} (script size: 1.2kB)\nDeployed Functions on project abcdefghijklmnop: ${m[1]}\n`; }
    return unsure('supabase ' + c);
  }

  // ------------------------------------------------------------------------
  // Exécution
  // ------------------------------------------------------------------------
  function execute(cmd, S0) {
    const X = { S: copy(S0), acts: [], screen: '', code: 0, soft: false, merged: null, direct: false, mute: false };
    X.S.svc = X.S.svc || {}; const S = X.S; let env = {}, uses = null;
    // Sortie d'erreur : à l'écran, mêlée à la sortie (2>&1), ou perdue (2>/dev/null)
    X.send = t => { if (X.merged) X.merged.push(t); else X.screen += t; };
    X.err = (t, raw) => { const s = raw ? t : t + '\n'; if (X.merged) X.merged.push(s); else if (!X.mute) X.screen += s; };
    const part = p => { if (p.k === 's') return p.v; const v = env[p.n] ?? S.vars[p.n]; if (v === undefined && !/^(HOME|USER|PWD)$/.test(p.n)) { uses.push({ n: p.n, v: '' }); return ''; } if (v === undefined) unsure('$' + p.n); uses.push({ n: p.n, v }); return v; };
    const flat = w => w.map(part).join('');
    const expand = w => { const out = ['']; let some = w.some(p => p.q || p.k === 's' && p.v); w.forEach(p => { const v = part(p); if (p.q || p.k === 's') { out[out.length - 1] += v; return; } const f = v.split(/[ \t\n]+/); out[out.length - 1] += f[0]; f.slice(1).forEach(x => out.push(x)); if (v.trim()) some = true; }); return some ? out.filter((x, i) => x !== '' || i === 0) : []; };
    function one(c, inp, last) {
      uses = []; const to = c.re.find(r => r.t === '>' || r.t === '>>'), both = c.re.some(r => r.t === '2>&1'), drop = c.re.find(r => r.t === '2>' || r.t === '&>'), from = c.re.find(r => r.t === '<'); if (drop && flat(drop.to) !== '/dev/null') unsure('2> fichier');
      const file = to && flat(to.to); if (from) { const p = flat(from.to); inp = S.files[p] ?? unsure('fichier lu'); push(X, { k: 'feed', p }); }
      const was = [X.merged, X.mute, X.direct]; X.merged = both ? [] : null; X.mute = !!drop; X.direct = last && !to && !both; X.code = 0; const at = X.acts.length; let out = '';
      if (!c.words.length) c.set.forEach(([n, w]) => { S.vars[n] = flat(w); push(X, { k: 'var', n, v: S.vars[n] }); }); else {
        env = Object.fromEntries(c.set.map(([n, w]) => [n, flat(w)])); const [name, ...a] = c.words.flatMap(expand), f = JOBS[name] || unsure('commande ' + name);
        out = f(X, a, inp || ''); env = {};
        if (name === 'cat' && a.length && S.files[a[0]] !== undefined) push(X, { k: 'look', p: a[0], n: a.length }); else if (FILTER.test(name)) push(X, { k: 'filter', name, args: a, in: a.length && S.files[a[a.length - 1]] !== undefined && /grep/.test(name) ? S.files[a[a.length - 1]] : inp || '', out }); else if (name === 'echo' && !to) push(X, { k: 'echo', out }); else if (name === 'ls') push(X, { k: 'ls', out });
      }
      if (both) out = X.merged.join('') + out; [X.merged, X.mute, X.direct] = was;
      if (to && file !== '/dev/null') { const old = S.files[file]; S.files[file] = (to.t === '>>' ? old || '' : '') + out; push(X, { k: 'write', p: file, old: old ?? null, more: to.t === '>>' }); }
      X.acts.slice(at).forEach(x => { x.src = x.src || c.src; if (!x.uses) x.uses = uses; if (x.done) return; x.done = true; x.S = x.db ? { ...copy({ ...S, db: null }), db: x.db } : copy(S); delete x.db; });
      return to ? '' : out;
    }
    const h = /^cat > (\S+) <<'?(\w+)'?\n([\s\S]*?\n)\2\s*$/.exec(cmd);
    if (h) { const old = S.files[h[1]]; S.files[h[1]] = h[3]; push(X, { k: 'write', p: h[1], old: old ?? null, S: copy(S), src: cmd.split('\n')[0], uses: [] }); return X; }
    read(cmd).forEach(({ link, pipe }) => { if (link === '&&' && X.code || link === '||' && !X.code) return; let data = ''; pipe.forEach((c, i) => { data = one(c, data, i === pipe.length - 1); if (i < pipe.length - 1) { const l = X.acts[X.acts.length - 1]; if (l) l.piped = true; } }); X.screen += data; });
    return X;
  }
  function run(cmd, S0) {
    try {
      const X = execute(cmd, S0), T = X.screen.split('\n'); if (X.screen.includes(HOLE)) unsure('une mesure propre à la machine'); while (T.length && T[T.length - 1] === '') T.pop();
      return { state: X.S, out: T, acts: X.acts, sure: true, exact: !X.soft, code: X.code };
    } catch (e) { if (!(e instanceof Unsure)) throw e; return { state: copy(S0), out: [], acts: [], sure: false, exact: false, why: e.message, code: 0 }; }
  }
  return { run, empty, ALICE, BOB, HOST, LOCAL, inspect };
})();
