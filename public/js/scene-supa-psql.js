// ==========================================================================
// DEVARENA - SCÈNE VIVANTE SUPABASE : LE PETIT PSQL
// Envoie les instructions au petit PostgreSQL (scene-supa-db.js) et écrit la réponse comme le vrai psql :
// tableaux alignés, comptes de lignes, messages d'erreur avec la ligne et le repère, commandes `\d`, `\dt`, `\df`...
// ==========================================================================

const SupaPsql = (() => {
  const Q = SupaSql, D = SupaDb, { unsure, PgError, show, base, isNum } = Q;
  const len = s => [...s].length, pad = (s, n) => s + ' '.repeat(Math.max(0, n - len(s))), padL = (s, n) => ' '.repeat(Math.max(0, n - len(s))) + s;
  const right = t => isNum(base(t)) || t === 'oid';

  // Un tableau aligné. opt : { title, foot, quiet (-t), raw (-A) }
  function table(cols, rows, opt = {}) {
    const T = rows.map(r => cols.map((c, i) => show(r[i + 1], c.ty).split('\n'))), foot = opt.foot === undefined ? `(${rows.length} row${rows.length === 1 ? '' : 's'})` : opt.foot;
    if (opt.raw) { if (T.some(r => r.some(c => c.length > 1))) unsure('texte sur plusieurs lignes'); return [...(opt.quiet ? [] : [cols.map(c => c.n).join('|')]), ...T.map(r => r.map(c => c[0]).join('|')), ...(opt.quiet || !foot ? [] : [foot])].join('\n') + (opt.quiet && !T.length ? '' : '\n'); }
    if (!cols.length) return opt.quiet ? '\n' : `--\n${foot}\n\n`;
    const W = cols.map((c, i) => Math.max(opt.quiet ? 0 : len(c.n), ...T.map(r => Math.max(...r[i].map(len))), 0));
    const line = (cells, more) => cells.map((c, i) => ' ' + (right(cols[i].ty) ? padL(c, W[i]) : pad(c, W[i])) + (more && more[i] ? '+' : i < cols.length - 1 ? ' ' : '')).join('|').trimEnd();
    const body = T.flatMap(r => { const h = Math.max(...r.map(c => c.length)); return Array.from({ length: h }, (x, k) => line(r.map(c => c[k] ?? ''), r.map(c => k < c.length - 1))); });
    if (opt.quiet) return body.join('\n') + '\n' + '\n';
    const head = cols.map((c, i) => { const s = W[i] - len(c.n), a = Math.floor(s / 2); return ' ' + ' '.repeat(a) + c.n + ' '.repeat(s - a) + ' '; }).join('|').trimEnd(), rule = W.map(w => '-'.repeat(w + 2)).join('+');
    const all = W.reduce((a, w) => a + w + 3, 0) - 1, title = opt.title ? [' '.repeat(Math.max(0, Math.floor((all - len(opt.title)) / 2))) + opt.title] : [];
    return [...title, head, rule, ...body, ...(foot ? foot.split('\n') : [])].join('\n') + '\n' + (opt.tail === false ? '' : '\n');
  }

  // Le repère sous l'erreur : la ligne est coupée à 60 caractères, comme dans libpq
  function pointer(sql, pos) {
    const at = [...sql.slice(0, pos)].length, ch = [...sql].map(c => (c === '\t' ? ' ' : c));
    let a = at, b = at, n = 1; while (a > 0 && ch[a - 1] !== '\n') a--; while (b < ch.length && ch[b] !== '\n' && ch[b] !== '\r') b++;
    for (let i = 0; i < a; i++) if (ch[i] === '\n') n++;
    let cutA = false, cutB = false;
    if (b - a > 60) { if (a + 60 >= at + 10) { while (b - a > 60) b--; cutB = true; } else { while (at + 10 < b) { b--; cutB = true; } while (b - a > 60) { a++; cutA = true; } } }
    const head = `LINE ${n}: ${cutA ? '...' : ''}`;
    return [head + ch.slice(a, b).join('') + (cutB ? '...' : ''), ' '.repeat(head.length + at - a) + '^'];
  }
  const errorText = (e, sql, where = '') => [`${where}ERROR:  ${e.message}`, ...(e.pos !== undefined && e.pos !== null ? pointer(sql, e.pos) : []), ...(e.detail ? ['DETAIL:  ' + e.detail] : []), ...(e.hint ? ['HINT:  ' + e.hint] : []), ...(e.context ? ['CONTEXT:  ' + e.context] : [])].join('\n') + '\n';
  const noteText = (n, where = '') => `${where}${n.level}:  ${n.msg}\n${n.detail ? 'DETAIL:  ' + n.detail + '\n' : ''}${n.hint ? 'HINT:  ' + n.hint + '\n' : ''}`;

  // ------------------------------------------------------------------------
  // Les commandes de psql : \d, \dt, \df...
  // ------------------------------------------------------------------------
  const col = (...n) => n.map(x => ({ n: x, ty: 'text' }));
  const rowsAs = L => L.map(r => [null, ...r]);
  const byName = (a, b) => (a[0] + '.' + a[1] < b[0] + '.' + b[1] ? -1 : 1);
  const KIND = S => [...Object.entries(S.db.t).map(([k]) => [k, 'table']), ...Object.entries(S.db.v).map(([k, v]) => [k, v.mat ? 'materialized view' : 'view']), ...Object.keys(S.db.q).map(k => [k, 'sequence'])];
  function relations(S, what, name) {
    const L = KIND(S).filter(([k, t]) => what.includes(t) && (name ? D.last(k) === name && (S.db.sc[D.schemaOf(k)] !== undefined) && D.schemaOf(k) === 'public' : D.schemaOf(k) === 'public')).map(([k, t]) => [D.schemaOf(k), D.last(k), t, 'postgres']).sort(byName);
    if (!L.length) return name ? `Did not find any relation named "${name}".\n` : 'Did not find any relations.\n';
    return table(col('Schema', 'Name', 'Type', 'Owner'), rowsAs(L), { title: 'List of relations' });
  }
  function indexLine(t, x) { return `    "${x.n}" ${x.pk ? 'PRIMARY KEY, ' : x.cons ? 'UNIQUE CONSTRAINT, ' : x.uq ? 'UNIQUE, ' : ''}${x.m} (${x.show.join(', ')})`; }
  const fkText = (c, B = D.bare) => `FOREIGN KEY (${c.cols.join(', ')}) REFERENCES ${B(c.ref.t)}(${c.ref.cols.join(', ')})${c.ref.upd ? ' ON UPDATE ' + c.ref.upd : ''}${c.ref.del ? ' ON DELETE ' + c.ref.del : ''}${c.nv ? ' NOT VALID' : ''}`;
  function describe(S, name) {
    const [s, n] = name.includes('.') ? name.split('.') : ['public', name], k = `${s}.${n}`, t = S.db.t[k], v = S.db.v[k];
    if (!t && !v) { for (const [tk, x] of Object.entries(S.db.t)) { const i = x.idx.find(y => y.n === n); if (i) { if (i.cols.some(c => !/^\w+$/.test(c))) unsure('\\d d\'un index'); return { text: table(col('Column', 'Type', 'Key?', 'Definition'), rowsAs(i.cols.map(c => [c, base(x.cols.find(y => y.n === c).ty), 'yes', c])), { title: `Index "${D.schemaOf(tk)}.${n}"`, foot: `${i.pk ? 'primary key, ' : i.uq ? 'unique, ' : ''}${i.m}, for table "${tk}"` }), k: tk }; } } if (S.db.q[k]) unsure('\\d d\'une séquence'); return { text: `Did not find any relation named "${name}".\n`, none: true }; }
    const cols = (t || v).cols, foot = [], C = cols.map(c => [c.n, c.ty, '', c.nn ? 'not null' : '', c.gen ? `generated always as (${D.shown(S, k, t, c.gen, true)}) stored` : c.ident ? `generated ${c.ident.toLowerCase()} as identity` : c.def || '']);
    if (t) {
      const idx = [...t.idx].sort((a, b) => (b.pk ? 1 : 0) - (a.pk ? 1 : 0) || (a.n < b.n ? -1 : 1)); if (idx.length) foot.push('Indexes:', ...idx.map(x => indexLine(t, x)));
      const of = w => t.cons.filter(c => c.k === w).sort((a, b) => (a.n < b.n ? -1 : 1)); if (of('ck').length) foot.push('Check constraints:', ...of('ck').map(c => `    "${c.n}" CHECK (${D.shown(S, k, t, c.src, true)})${c.nv ? ' NOT VALID' : ''}`));
      if (of('fk').length) foot.push('Foreign-key constraints:', ...of('fk').map(c => `    "${c.n}" ${fkText(c)}`));
      const from = Object.entries(S.db.t).flatMap(([ck, x]) => x.cons.filter(c => c.k === 'fk' && c.ref.t === k).map(c => [c.n, `    TABLE "${D.bare(ck)}" CONSTRAINT "${c.n}" ${fkText(c)}`])).sort((a, b) => (a[0] < b[0] ? -1 : 1)); if (from.length) foot.push('Referenced by:', ...from.map(x => x[1]));
      if (t.pol.length || t.rls) foot.push(`Policies${t.rls ? t.force ? ' (forced row security enabled)' : t.pol.length ? '' : ' (row security enabled)' : ' (row security disabled)'}:${t.pol.length ? '' : ' (none)'}`, ...[...t.pol].sort((a, b) => (a.n < b.n ? -1 : 1)).flatMap(p => [`    POLICY "${p.n}"${p.strict ? ' AS RESTRICTIVE' : ''}${p.cmd === 'ALL' ? '' : ' FOR ' + p.cmd}`, ...(p.to ? [`      TO ${p.to.join(',')}`] : []), ...(p.using ? [`      USING (${D.shown(S, k, t, p.using)})`] : []), ...(p.check ? [`      WITH CHECK (${D.shown(S, k, t, p.check)})`] : [])]));
      if (t.trg.length) foot.push('Triggers:', ...[...t.trg].sort((a, b) => (a.n < b.n ? -1 : 1)).map(x => `    ${x.n} ${x.when} ${['INSERT', 'DELETE', 'UPDATE'].filter(e => x.ev.includes(e)).join(' OR ')} ON ${D.bare(k)} FOR EACH ROW EXECUTE FUNCTION ${D.bare(x.f)}()`));
      const pubs = Object.entries(S.db.p).filter(([, L]) => L.includes(k)); if (pubs.length) foot.push('Publications:', ...pubs.map(([p]) => `    "${p}"`));
      if (t.ident) foot.push(`Replica Identity: ${t.ident === 'f' ? 'FULL' : 'NOTHING'}`);
    }
    return { k, text: table(col('Column', 'Type', 'Collation', 'Nullable', 'Default'), rowsAs(C), { title: `${t ? 'Table' : v.mat ? 'Materialized view' : 'View'} "${k}"`, foot: foot.join('\n') }) };
  }
  function functions(S, name) {
    const [s, n] = name && name.includes('.') ? name.split('.') : [null, name]; if (/[*?]/.test(name || '')) unsure('motif');
    const L = Object.entries(S.db.f).filter(([k]) => (n ? D.last(k) === n && (s ? D.schemaOf(k) === s : D.schemaOf(k) === 'public') : D.schemaOf(k) === 'public')).map(([k, f]) => [D.schemaOf(k), D.last(k), f.out ? `TABLE(${f.out.map(c => `${c.n} ${base(c.ty)}`).join(', ')})` : (f.setof ? 'SETOF ' : '') + base(f.ret), f.a.map(p => `${p.n ? p.n + ' ' : ''}${base(p.ty)}${p.d ? ' DEFAULT ' + p.d : ''}`).join(', '), 'func']).sort(byName);
    if (L.some(l => / DEFAULT /.test(l[3]))) unsure('défaut d\'argument');
    return table(col('Schema', 'Name', 'Result data type', 'Argument data types', 'Type'), rowsAs(L), { title: 'List of functions' });
  }
  const aclText = (o, all) => (o.acl ? ['postgres', ...D.API, ''].filter(r => r === 'postgres' || o.acl[r]).map(r => `${r}=${r === 'postgres' ? all : o.acl[r]}/postgres`).join('\n') : '');
  function meta(S, line) {
    const [c, ...a] = line.trim().split(/\s+/); if (a.length > 1) unsure(line);
    const n = a[0] && a[0].replace(/;$/, ''); if (/[*?]/.test(n || '')) unsure('motif');
    switch (c) {
      case '\\d': if (!n) return { text: relations(S, ['table', 'view', 'materialized view', 'sequence']), all: true }; return describe(S, n);
      case '\\dt': return { text: relations(S, ['table'], n), all: true };
      case '\\dv': return { text: relations(S, ['view'], n), all: true };
      case '\\dm': return { text: relations(S, ['materialized view'], n), all: true };
      case '\\df': return { text: functions(S, n), fn: n, all: true };
      case '\\di': { if (n) unsure('\\di nom'); const L = Object.entries(S.db.t).filter(([k]) => D.schemaOf(k) === 'public').flatMap(([k, t]) => t.idx.map(x => ['public', x.n, 'index', 'postgres', D.last(k)])).sort(byName); return { text: L.length ? table(col('Schema', 'Name', 'Type', 'Owner', 'Table'), rowsAs(L), { title: 'List of relations' }) : 'Did not find any relations.\n', all: true }; }
      case '\\dp': case '\\z': {
        const L = KIND(S).filter(([k]) => D.schemaOf(k) === 'public' && (!n || D.last(k) === n)).map(([k, t]) => { const o = S.db.t[k] || S.db.v[k], T = S.db.t[k]; return ['public', D.last(k), t, o ? aclText(o, 'arwdDxt') : ['postgres', ...D.API].map(r => `${r}=rwU/postgres`).join('\n'), '', T ? [...T.pol].sort((x, y) => (x.n < y.n ? -1 : 1)).map(p => `${p.n}${p.strict ? ' (RESTRICTIVE)' : ''}${p.cmd === 'ALL' ? '' : ` (${{ SELECT: 'r', INSERT: 'a', UPDATE: 'w', DELETE: 'd' }[p.cmd]})`}:${p.using ? `\n  (u): ${D.shown(S, k, T, p.using)}` : ''}${p.check ? `\n  (c): ${D.shown(S, k, T, p.check)}` : ''}${p.to ? `\n  to: ${p.to.join(', ')}` : ''}`).join('\n') : '']; }).sort(byName);
        return { text: table(col('Schema', 'Name', 'Type', 'Access privileges', 'Column privileges', 'Policies'), rowsAs(L), { title: 'Access privileges' }), all: true };
      }
      case '\\dT': { const L = Object.keys(S.db.y).filter(k => D.schemaOf(k) === 'public' && (!n || D.last(k) === n)).map(k => ['public', D.last(k), '']).sort(byName); return { text: table(col('Schema', 'Name', 'Description'), rowsAs(L), { title: 'List of data types' }), all: true }; }
      case '\\dn': { if (n) unsure('\\dn'); const L = Object.keys(S.db.sc).sort().map(k => [k, k === 'public' ? 'pg_database_owner' : 'postgres']); return { text: table(col('Name', 'Owner'), rowsAs(L), { title: 'List of schemas' }), all: true }; }
      case '\\du': return { text: table(col('Role name', 'Attributes'), rowsAs([['anon', 'Cannot login'], ['authenticated', 'Cannot login'], ['postgres', 'Superuser, Create role, Create DB, Replication, Bypass RLS'], ['service_role', 'Cannot login, Bypass RLS']]), { title: 'List of roles', foot: '' }), all: true };
      default: return unsure('commande ' + c);
    }
  }

  // ------------------------------------------------------------------------
  // Une session complète. jobs : [{ c: texte } | { f: nom, text }] ; opt : { quiet, tuples, raw, stop }
  // Rend { out: [[1 | 2, texte]], code, acts }
  // ------------------------------------------------------------------------
  function session(db, jobs, opt = {}) {
    const S = new D.Session(db, opt), out = [], acts = []; let code = 0;
    const err = t => out.push([2, t]), say = t => out.push([1, t]);
    const report = r => {
      r.notes.forEach(n => err(noteText(n, r.where || '')));
      if (r.cols) { say(table(r.cols, r.rows, { quiet: opt.tuples, raw: opt.raw, foot: undefined })); if (r.tag && /^(INSERT|UPDATE|DELETE)/.test(r.tag) && !opt.quiet && !opt.tuples) say(r.tag + '\n'); } else if (r.tag && !opt.quiet) say(r.tag + '\n');
    };
    function run(sql, one, where) {
      const only = one || null; let L;
      D.source(sql);
      const oops = (e, q) => { const act = Object.assign(S.act || {}, { k: q ? q.k : 'syntax', err: e.message, code: e.code, src: q ? q.src : sql, e, q }); if (!q) { act.scan = []; act.role = S.role; } S.failed(); (S.notes || []).forEach(n => err(noteText(n, where || ''))); err(errorText(e, sql, where)); act.S = D.copy(db); act.tx = !!S.tx && !S.tx.implicit; acts.push(act); return false; };
      try { L = only || Q.parse(sql); } catch (e) { if (!(e instanceof PgError)) throw e; S.act = null; S.notes = []; if (S.tx && !S.tx.implicit) S.tx.dead = true; return oops(e, null); }
      for (const q of L) {
        let r; try { r = S.exec(q, L.length > 1); } catch (e) { if (!(e instanceof PgError)) throw e; return oops(e, q); }
        r.where = where; report(r); r.act.S = D.copy(db); r.act.tag = r.tag; r.act.after = { role: S.role, tx: !!S.tx && !S.tx.implicit }; r.act.notes = r.notes; acts.push(r.act);
      }
      S.flush(); return true;
    }
    for (const j of jobs) {
      let ok;
      if (j.f !== undefined) ok = file(j); else if (/^\s*\\/.test(j.c)) { S.act = null; const m = meta(S, j.c); if (S.tx && S.tx.dead) unsure('transaction condamnée'); if (opt.tuples || opt.raw) unsure('options de psql'); (m.none || /^Did not/.test(m.text) ? err : say)(m.text); acts.push({ k: 'meta', src: j.c.trim(), on: m.k, fn: m.fn, none: m.none || /^Did not/.test(m.text), text: m.text, scan: [], role: S.role, S: D.copy(db) }); ok = !(m.none || /^Did not/.test(m.text)); } else if (!j.c.trim()) ok = true; else ok = run(j.c);
      code = ok ? 0 : j.f !== undefined ? 0 : 1; if (!ok && opt.stop) { code = j.f !== undefined ? 3 : 1; break; }
      if (!ok && j.f !== undefined && opt.stop) break;
    }
    if (S.tx) { const act = { k: 'closed', scan: [], role: 'postgres', src: '', undo: true }; S.close(false); act.S = D.copy(db); if (!acts.length || acts[acts.length - 1].err === undefined) acts.push(act); else acts[acts.length - 1].S = D.copy(db); }
    return { out, acts, code };

    // Un fichier : une instruction à la fois, et les données de « copy … from stdin »
    function file(j) {
      const text = j.text; let at = 0, fine = true, quiet = opt.quiet;
      while (at < text.length) {
        const rest = text.slice(at), m = /^(\s|--[^\n]*(\n|$))+/.exec(rest); if (m) { at += m[0].length; continue; }
        if (rest[0] === '\\') { const e = rest.indexOf('\n'), l = e < 0 ? rest : rest.slice(0, e); if (!/^\\(un)?restrict/.test(l)) unsure(l); at += l.length; continue; }
        const e = endOf(rest), sql = rest.slice(0, e), lineNo = 1 + (text.slice(0, at + e - (sql.endsWith(';') ? 1 : 0)).match(/\n/g) || []).length, where = `psql:${j.f}:${lineNo}: `; at += e;
        const cp = /^copy\s+([\w.]+)\s*\(([^)]*)\)\s+from\s+stdin\s*;$/i.exec(sql.trim());
        if (cp) { const end = text.indexOf('\n\\.', at), data = text.slice(text.indexOf('\n', at) + 1, end + 1); at = end + 3; copyIn(cp, data); continue; }
        if (/^(set|select\s+pg_catalog\.set_config|alter\s+table\s+(only\s+)?[\w.]+\s+owner|alter\s+sequence|create\s+sequence|alter\s+table\s+only|alter\s+table\s+[\w.]+\s+alter|grant|select\s+pg_catalog\.setval)\b/i.test(sql.trim()) && j.dump) { dumped(sql.trim().replace(/\s+/g, ' ')); continue; }
        opt.quiet = quiet; const ok = run(sql.replace(/;$/, ''), null, where); if (!ok) { fine = false; if (opt.stop) return false; }
      }
      return fine;
    }
    function endOf(s) { let q = null, n = 0; for (let i = 0; i < s.length; i++) { if (q) { if (s.startsWith(q, i)) { i += q.length - 1; q = null; } continue; } if (s[i] === '\'') q = '\''; else if (s.startsWith('--', i)) { i = s.indexOf('\n', i); if (i < 0) return s.length; } else { const d = /^\$\w*\$/.exec(s.slice(i, i + 40)); if (d) { q = d[0]; i += q.length - 1; } else if (s[i] === '(') n++; else if (s[i] === ')') n--; else if (s[i] === ';' && n <= 0) return i + 1; } } return s.length; }
    function copyIn(cp, data) { const k = D.keyOf(...cp[1].includes('.') ? cp[1].split('.') : [null, cp[1]]), t = db.t[k], names = cp[2].split(',').map(x => x.trim()); if (!t) unsure('copy'); const L = data.split('\n').filter(l => l !== ''), ids = []; L.forEach(l => { const v = l.split('\t'), r = [t.n++]; t.cols.forEach(c => { const i = names.indexOf(c.n); r.push(i < 0 || v[i] === '\\N' ? null : Q.read(v[i], c.ty, undefined, db.y)); }); t.rows.push(r); ids.push(r[0]); }); if (!opt.quiet) say(`COPY ${L.length}\n`); acts.push({ k: 'copy', on: k, ins: ids, n: L.length, src: `copy ${cp[1]} from stdin`, scan: [], role: 'postgres', S: D.copy(db) }); }
    // Les instructions que pg_dump écrit autour des tables
    function dumped(sql) {
      let m; const push = (k, x = {}) => acts.push({ k, src: sql.replace(/;$/, ''), scan: [], role: 'postgres', S: D.copy(db), ...x });
      if (/^select pg_catalog\.set_config/i.test(sql)) { say(table([{ n: 'set_config', ty: 'text' }], [[null, '']])); push('prep'); return; }
      if ((m = /^select pg_catalog\.setval\('([\w.]+)', (\d+), (true|false)\)/i.exec(sql))) { db.q[m[1]] = [Number(m[2]), m[3] === 'true' ? 1 : 0]; say(table([{ n: 'setval', ty: 'bigint' }], [[null, Number(m[2])]])); push('setval', { v: m[2] }); return; }
      if ((m = /^create sequence ([\w.]+)/i.exec(sql))) { db.q[m[1]] = [1, 0]; if (!opt.quiet) say('CREATE SEQUENCE\n'); push('prep'); return; }
      if (/^(set|alter sequence|grant)\b/i.test(sql)) { if (!opt.quiet) say(`${/^set/i.test(sql) ? 'SET' : /^grant/i.test(sql) ? 'GRANT' : 'ALTER SEQUENCE'}\n`); push('prep'); return; }
      if ((m = /^alter table only ([\w.]+) alter column (\w+) set default nextval\('([\w.]+)'::regclass\)/i.exec(sql))) { const c = db.t[m[1]].cols.find(x => x.n === m[2]); c.def = `nextval('${D.bare(m[3])}'::regclass)`; c.serial = true; c.seq = D.bare(m[3]); if (!opt.quiet) say('ALTER TABLE\n'); push('prep'); return; }
      run(sql.replace(/^alter table only/i, 'alter table').replace(/;$/, ''));
    }
  }
  return { table, session, errorText, meta, pointer };
})();
