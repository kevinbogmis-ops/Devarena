// ==========================================================================
// DEVARENA - SCÈNE VIVANTE SUPABASE : LIRE DU SQL
// Le découpage du texte, la grammaire (un arbre par instruction), les types et leurs valeurs, et l'écriture d'une
// expression comme PostgreSQL la réaffiche (`\d`). Tout est écrit à la main : la page interdit `eval`.
// Ce que ce petit PostgreSQL ne connaît pas lève `Unsure` : la page garde alors la vraie sortie, et ne propose pas l'essai.
// Une erreur que le vrai PostgreSQL rendrait est une `PgError`, avec sa position dans le texte.
// ==========================================================================

const SupaSql = (() => {
  class Unsure extends Error {}
  const unsure = w => { throw new Unsure(w); };
  class PgError extends Error {
    constructor(code, msg, more = {}) { super(msg); this.code = code; Object.assign(this, more); }
  }
  const fail = (code, msg, more) => { throw new PgError(code, msg, more); };

  // --- Le découpage ---
  const OPS = ['->>', '#>>', '!~~*', '<=', '>=', '<>', '!=', '||', '::', '->', '#>', '@>', '<@', '@@', '?|', '?&', '~~', '~*', '!~', ':=', '=>', '&&'];
  function lex(src) {
    const T = []; let i = 0;
    const add = (k, v, p, x = {}) => T.push({ k, v, p, e: i, ...x });
    while (i < src.length) {
      const c = src[i], p = i;
      if (/\s/.test(c)) { i++; continue; }
      if (src.startsWith('--', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (src.startsWith('/*', i)) { const e = src.indexOf('*/', i); if (e < 0) fail('42601', `unterminated /* comment at or near "${src.slice(i)}"`, { pos: i }); i = e + 2; continue; }
      if (c === '\'' || /[eE]/.test(c) && src[i + 1] === '\'') {
        const esc = c !== '\''; if (esc) { i++; if (src.slice(i).includes('\\')) unsure('chaîne E\'…\''); }
        let v = ''; i++;
        for (;;) {
          if (i >= src.length) fail('42601', `unterminated quoted string at or near "${src.slice(p)}"`, { pos: p });
          if (src[i] === '\'') { if (src[i + 1] === '\'') { v += '\''; i += 2; continue; } i++; break; }
          v += src[i++];
        }
        add('str', v, p); continue;
      }
      if (c === '"') { const e = src.indexOf('"', i + 1); if (e < 0) fail('42601', `unterminated quoted identifier at or near "${src.slice(p)}"`, { pos: p }); i = e + 1; add('id', src.slice(p + 1, e), p, { q: true }); continue; }
      const d = /^\$(\w*)\$/.exec(src.slice(i));
      if (d) { const e = src.indexOf(d[0], i + d[0].length); if (e < 0) fail('42601', `unterminated dollar-quoted string at or near "${src.slice(p)}"`, { pos: p }); i = e + d[0].length; add('str', src.slice(p + d[0].length, e), p, { dollar: true }); continue; }
      const r = /^\$(\d+)/.exec(src.slice(i));
      if (r) { i += r[0].length; add('param', Number(r[1]), p); continue; }
      const n = /^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
      if (n) { i += n[0].length; if (/[A-Za-z_]/.test(src[i] || '')) fail('42601', `trailing junk after numeric literal at or near "${/^\S*?\w+/.exec(src.slice(p))[0].slice(0, n[0].length + 1)}"`, { pos: p }); add('num', n[0], p); continue; }
      const w = /^[A-Za-zÀ-ÿ_][\wÀ-ÿ$]*/.exec(src.slice(i));
      if (w) { i += w[0].length; add('id', w[0].toLowerCase(), p); continue; }
      const o = OPS.find(x => src.startsWith(x, i));
      i += o ? o.length : 1;
      if (!o && !'+-*/%^=<>()[],;.:|&#~?@!'.includes(c)) { if (c === '\\') unsure('barre oblique inverse'); fail('42601', `syntax error at or near "${c}"`, { pos: p }); }
      add('op', o || c, p);
    }
    T.push({ k: 'eof', v: '', p: src.length, e: src.length });
    return T;
  }

  // Les mots que PostgreSQL refuse comme nom de colonne ou de table sans guillemets
  const RESERVED = new Set('all analyse analyze and any array as asc asymmetric both case cast check collate column constraint create current_date current_role current_time current_timestamp current_user default deferrable desc distinct do else end except false fetch for foreign from grant group having in initially intersect into lateral leading limit localtime localtimestamp not null offset on only or order placing primary references returning select session_user some symmetric system_user table then to trailing true union unique user using variadic when where window with'.split(' '));
  const JOINERS = new Set('authorization binary collation concurrently cross current_schema freeze full ilike inner is isnull join left like natural notnull outer overlaps right similar tablesample verbose'.split(' '));

  // --- Les types ---
  const TYPE = {
    int: 'integer', int4: 'integer', integer: 'integer', serial: 'integer', bigint: 'bigint', int8: 'bigint', bigserial: 'bigint', smallint: 'smallint', int2: 'smallint',
    numeric: 'numeric', decimal: 'numeric', real: 'real', float4: 'real', float8: 'double precision', float: 'double precision', text: 'text', varchar: 'character varying', boolean: 'boolean', bool: 'boolean',
    uuid: 'uuid', date: 'date', timestamptz: 'timestamp with time zone', timestamp: 'timestamp without time zone', interval: 'interval', json: 'json', jsonb: 'jsonb', tsvector: 'tsvector', tsquery: 'tsquery', regclass: 'regclass', void: 'void', trigger: 'trigger', name: 'name', record: 'record'
  };
  const NUM = ['smallint', 'integer', 'bigint', 'numeric', 'real', 'double precision'], INTS = ['smallint', 'integer', 'bigint'];
  const isNum = t => NUM.includes(t), isText = t => t === 'text' || t === 'character varying' || t === 'name', isTime = t => t === 'date' || /^timestamp/.test(t);
  const base = t => t.replace(/\(.*\)/, ''), mod = t => (/\((.*)\)/.exec(t) || [])[1];

  // ------------------------------------------------------------------------
  // La grammaire
  // ------------------------------------------------------------------------
  function parser(src) {
    const T = lex(src); let i = 0;
    const at = (n = 0) => T[Math.min(i + n, T.length - 1)];
    const bad = (t = at()) => (t.k === 'eof' ? fail('42601', 'syntax error at end of input', { pos: src.length }) : fail('42601', `syntax error at or near "${src.slice(t.p, t.e)}"`, { pos: t.p }));
    const isW = (w, n = 0) => { const t = at(n); return t.k === 'id' && !t.q && t.v === w; };
    const isO = (o, n = 0) => { const t = at(n); return t.k === 'op' && t.v === o; };
    const words = l => { const W = l.split(' '); if (!W.every((w, n) => isW(w, n))) return false; i += W.length; return true; };
    const op = o => (isO(o) ? (i++, true) : false);
    const need = l => { l.split(' ').forEach(w => { if (!isW(w)) bad(); i++; }); };
    const needO = o => { if (!isO(o)) bad(); i++; };
    const ident = (loose = false) => { const t = at(); if (t.k !== 'id' || !t.q && RESERVED.has(t.v) || !t.q && !loose && JOINERS.has(t.v)) bad(); i++; return t.v; };
    const list = f => { const L = [f()]; while (op(',')) L.push(f()); return L; };
    const paren = f => { needO('('); const r = f(); needO(')'); return r; };
    const qname = () => { const p = at().p, a = ident(); if (op('.')) return { s: a, n: ident(true), p }; return { s: null, n: a, p }; };
    const string = () => { const t = at(); if (t.k !== 'str') bad(); i++; return t.v; };

    function type() {
      const t = at(); let n = null;
      if (words('timestamp with time zone')) n = 'timestamp with time zone';
      else if (words('timestamp without time zone')) n = 'timestamp without time zone';
      else if (words('double precision')) n = 'double precision';
      else if (words('character varying')) n = 'character varying';
      if (!n) { const q = qname(); n = q.s && q.s !== 'pg_catalog' ? `${q.s}.${q.n}` : at(-1).q ? q.n : Object.hasOwn(TYPE, q.n) ? TYPE[q.n] : q.n; if (/serial$/.test(q.n) && !q.s) return { n, serial: true, p: t.p }; }
      if (isO('(') && (n === 'numeric' || n === 'character varying')) { i++; const a = list(() => { const x = at(); if (x.k !== 'num') bad(); i++; return x.v; }); needO(')'); n += `(${n === 'numeric' && a.length === 1 ? a[0] + ',0' : a.join(',')})`; }
      if (op('[')) { needO(']'); n += '[]'; }
      return { n, p: t.p };
    }

    // --- Les expressions, du moins au plus prioritaire ---
    const node = (t, p, x) => ({ t, p, ...x });
    const expr = () => or();
    function or() { let l = and(); while (isW('or')) { const p = at().p; i++; l = node('or', p, { l, r: and() }); } return l; }
    function and() { let l = not(); while (isW('and')) { const p = at().p; i++; l = node('and', p, { l, r: not() }); } return l; }
    function not() { if (isW('not')) { const p = at().p; i++; return node('not', p, { e: not() }); } return is(); }
    function is() {
      let l = compare();
      while (isW('is')) {
        const p = at().p; i++;
        const no = words('not');
        if (words('null')) l = node('isnull', p, { e: l, no });
        else if (words('true')) l = node('isbool', p, { e: l, v: true, no });
        else if (words('false')) l = node('isbool', p, { e: l, v: false, no });
        else if (words('distinct from')) l = node('distinct', p, { l, r: compare(), no });
        else bad();
      }
      return l;
    }
    function compare() {
      let l = like();
      while (['=', '<', '>', '<=', '>=', '<>', '!='].some(o => isO(o))) {
        const t = at(); i++; const o = t.v === '!=' ? '<>' : t.v;
        if (isW('any') || isW('all') || isW('some')) { const all = at().v === 'all'; i++; l = node('any', t.p, { op: o, l, all, r: paren(() => (isW('select') || isW('with') ? node('sub', at().p, { q: query() }) : expr())) }); continue; }
        l = node('bin', t.p, { op: o, l, r: like() });
      }
      return l;
    }
    function like() {
      let l = other();
      for (;;) {
        const p = at().p, no = isW('not') && ['like', 'ilike', 'in', 'between'].some(w => isW(w, 1));
        if (no) i++;
        if (isW('like') || isW('ilike')) { const o = at().v; i++; l = node('like', p, { op: o, l, r: other(), no }); } else if (words('in')) {
          needO('(');
          if (isW('select') || isW('with')) l = node('insub', p, { e: l, q: query(), no }); else l = node('in', p, { e: l, l: list(expr), no });
          needO(')');
        } else if (words('between')) { const a = other(); need('and'); l = node('between', p, { e: l, a, b: other(), no }); } else return l;
      }
    }
    const MIXED = ['||', '->', '->>', '#>', '#>>', '@>', '<@', '@@', '?', '?|', '?&', '~', '~*', '!~', '~~', '&&'];
    function other() { let l = plus(); while (at().k === 'op' && MIXED.includes(at().v)) { const t = at(); i++; l = node('bin', t.p, { op: t.v, l, r: plus() }); } return l; }
    function plus() { let l = times(); while (isO('+') || isO('-')) { const t = at(); i++; l = node('bin', t.p, { op: t.v, l, r: times() }); } return l; }
    function times() { let l = power(); while (isO('*') || isO('/') || isO('%')) { const t = at(); i++; l = node('bin', t.p, { op: t.v, l, r: power() }); } return l; }
    function power() { let l = unary(); while (isO('^')) { const t = at(); i++; l = node('bin', t.p, { op: '^', l, r: unary() }); } return l; }
    function unary() { if (isO('-') || isO('+')) { const t = at(); i++; const e = unary(); return t.v === '+' ? e : e.t === 'num' ? node('num', t.p, { v: '-' + e.v }) : node('neg', t.p, { e }); } return postfix(primary()); }
    function postfix(e) {
      for (;;) {
        const p = at().p;
        if (op('::')) { const y = type(); e = node('cast', p, { e, to: y.n, tp: y.p }); } else if (op('[')) { const n = expr(); if (isO(':')) unsure('tranche de tableau'); needO(']'); e = node('at', p, { e, i: n }); } else return e;
      }
    }
    function primary() {
      const t = at(), p = t.p;
      if (t.k === 'num') { i++; return node('num', p, { v: t.v }); }
      if (t.k === 'str') { i++; return node('str', p, { v: t.v }); }
      if (t.k === 'param') { i++; return node('param', p, { i: t.v }); }
      if (op('(')) {
        if (isW('select') || isW('with') || isW('values')) { const q = query(); needO(')'); return node('sub', p, { q }); }
        const L = list(expr); needO(')');
        return L.length > 1 ? node('row', p, { l: L }) : L[0];
      }
      if (t.k !== 'id') bad();
      if (!t.q) {
        if (words('null')) return node('null', p);
        if (words('true')) return node('bool', p, { v: true });
        if (words('false')) return node('bool', p, { v: false });
        if (words('current_date')) return node('fn', p, { n: 'current_date', a: [], bare: true });
        if (words('current_timestamp') || words('localtimestamp')) return node('fn', p, { n: t.v, a: [], bare: true });
        if (['current_user', 'session_user', 'current_role', 'user'].includes(t.v)) { i++; return node('fn', p, { n: t.v === 'user' ? 'current_user' : t.v, a: [], bare: true }); }
        if (isW('exists') && isO('(', 1)) { i += 2; const q = query(); needO(')'); return node('exists', p, { q }); }
        if (isW('array') && isO('[', 1)) { i += 2; const l = isO(']') ? [] : list(expr); needO(']'); return node('array', p, { l }); }
        if (isW('cast') && isO('(', 1)) { i += 2; const e = expr(); need('as'); const y = type(); needO(')'); return node('cast', p, { e, to: y.n, tp: y.p }); }
        if (isW('extract') && isO('(', 1)) { i += 2; const f = at().v; i++; need('from'); const e = expr(); needO(')'); return node('fn', p, { n: 'extract', a: [node('str', p, { v: f }), e] }); }
        if (isW('position') && isO('(', 1)) { i += 2; const a = plus(); need('in'); const b = expr(); needO(')'); return node('fn', p, { n: 'position', a: [b, a] }); }
        if (isW('case')) {
          i++; const e = isW('when') ? null : expr(), w = [];
          while (words('when')) { const c = expr(); need('then'); w.push([c, expr()]); }
          if (!w.length) bad();
          const z = words('else') ? expr() : null; need('end');
          return node('case', p, { e, w, z });
        }
        if ((t.v === 'interval' || t.v === 'date' || t.v === 'timestamptz' || t.v === 'timestamp') && at(1).k === 'str') { i++; const v = string(); return node('cast', p, { e: node('str', at(-1).p, { v }), to: TYPE[t.v], tp: p }); }
      }
      if (isO('(', 1) || isO('.', 1) && at(2).k === 'id' && isO('(', 3)) {
        const q = (t.q || !RESERVED.has(t.v)) ? { n: t.v, s: null } : bad(); i++;
        if (op('.')) { q.s = q.n; q.n = at().v; i++; }
        i++;
        const F = node('fn', p, { n: q.n, s: q.s, a: [] });
        if (op('*')) F.star = true; else if (!isO(')')) {
          F.distinct = words('distinct');
          F.a = list(() => { if (at().k === 'id' && (isO('=>', 1) || isO(':=', 1))) { const n = at().v; i += 2; return { ...expr(), named: n }; } return expr(); });
          if (words('order by')) F.order = orderBy();
        }
        needO(')');
        if (isW('filter') && isO('(', 1)) { i += 2; need('where'); F.filter = expr(); needO(')'); }
        if (words('over')) F.over = isO('(') ? windowDef() : { ref: ident() };
        return F;
      }
      const a = [ident(true)];
      while (op('.')) { if (op('*')) return node('star', p, { of: a[0] }); a.push(ident(true)); }
      return node('col', p, a.length > 1 ? { of: a[a.length - 2], n: a[a.length - 1] } : { of: null, n: a[0] });
    }
    function windowDef() {
      needO('('); const w = { part: [], order: [] };
      if (words('partition by')) w.part = list(expr);
      if (words('order by')) w.order = orderBy();
      if (isW('rows') || isW('range')) {
        const mode = at().v; i++;
        const edge = () => { if (words('unbounded preceding')) return -Infinity; if (words('unbounded following')) return Infinity; if (words('current row')) return 0; const n = at(); if (n.k !== 'num') bad(); i++; const v = Number(n.v); if (words('preceding')) return -v; need('following'); return v; };
        if (words('between')) { const a = edge(); need('and'); w.frame = { mode, a, b: edge() }; } else w.frame = { mode, a: edge(), b: 0 };
      }
      needO(')'); return w;
    }
    const orderBy = () => list(() => { const e = expr(), o = { e, desc: false }; if (words('asc')) o.desc = false; else if (words('desc')) o.desc = true; if (words('nulls first')) o.first = true; else if (words('nulls last')) o.first = false; return o; });

    // --- select ---
    function query() {
      const p = at().p, q = { k: 'select', p, ctes: [] };
      if (words('with')) {
        q.rec = words('recursive'); if (q.rec) unsure('with recursive');
        q.ctes = list(() => { const n = ident(); if (isO('(')) unsure('colonnes de CTE'); need('as'); words('not materialized') || words('materialized'); needO('('); const b = isW('select') || isW('with') || isW('values') ? query() : dml(); needO(')'); return { n, q: b }; });
        if (!isW('select') && !isW('values')) { const d = dml(); d.ctes = q.ctes; return d; }
      }
      Object.assign(q, core());
      while (isW('union') || isW('intersect') || isW('except')) { const o = at().v; i++; const all = words('all'); (q.sets = q.sets || []).push({ o, all, q: isO('(') ? paren(query) : { k: 'select', ctes: [], ...core() } }); }
      if (words('order by')) q.order = orderBy();
      for (;;) {
        if (words('limit')) q.limit = words('all') ? null : plus(); else if (words('offset')) { q.offset = plus(); words('rows') || words('row'); } else if (words('fetch first')) { q.limit = at().k === 'num' ? primary() : node('num', 0, { v: '1' }); words('rows') || need('row'); need('only'); } else break;
      }
      if (words('for update')) q.lock = true;
      return q;
    }
    function core() {
      if (words('values')) return { values: list(() => paren(() => list(expr))), cols: [] };
      need('select');
      const q = {};
      if (words('distinct')) { q.distinct = true; if (words('on')) q.on = paren(() => list(expr)); } else words('all');
      q.cols = isW('from') || at().k === 'eof' || isO(';') || isO(')') ? [] : list(target);
      if (words('into')) q.into = list(() => ident());
      if (words('from')) q.from = list(tableRef);
      if (words('where')) q.where = expr();
      if (words('group by')) q.group = list(expr);
      if (words('having')) q.having = expr();
      if (isW('window')) unsure('clause window');
      return q;
    }
    function target() {
      const p = at().p;
      if (op('*')) return { star: true, p };
      const e = expr();
      if (e.t === 'star') return { star: true, of: e.of, p };
      let as = null;
      if (words('as')) { const t = at(); if (t.k !== 'id') bad(); i++; as = t.v; } else if (at().k === 'id' && (at().q || !RESERVED.has(at().v) && !JOINERS.has(at().v))) as = ident();
      return { e, as, p };
    }
    function tableOne() {
      let t; const p = at().p, lateral = words('lateral');
      if (op('(')) { if (!(isW('select') || isW('with') || isW('values'))) { i--; bad(); } const q = query(); needO(')'); t = { t: 'subq', q, p }; } else {
        words('only'); const q = qname();
        if (op('(')) { const a = isO(')') ? [] : list(expr); needO(')'); t = { t: 'call', s: q.s, n: q.n, a, p: q.p }; if (words('with ordinality')) t.ord = true; } else t = { t: 'table', s: q.s, n: q.n, p: q.p };
      }
      t.lateral = lateral;
      const as = words('as');
      if (as || at().k === 'id' && (at().q || !RESERVED.has(at().v) && !JOINERS.has(at().v) && at().v !== 'set')) { t.as = ident(); if (op('(')) { t.names = list(() => ident()); needO(')'); } }
      return t;
    }
    function tableRef() {
      let l = tableOne();
      for (;;) {
        const p = at().p; let kind = null;
        if (words('cross join')) { l = { t: 'join', kind: 'cross', l, r: tableOne(), p }; continue; }
        if (isW('natural')) unsure('natural join');
        if (words('inner join') || words('join')) kind = 'inner'; else if (words('left outer join') || words('left join')) kind = 'left'; else if (words('right outer join') || words('right join')) kind = 'right'; else if (words('full outer join') || words('full join')) kind = 'full';
        if (!kind) return l;
        const r = tableOne(), j = { t: 'join', kind, l, r, p };
        if (words('on')) j.on = expr(); else if (words('using')) j.using = paren(() => list(() => ident())); else bad();
        l = j;
      }
    }

    // --- insert, update, delete ---
    const returning = q => { if (words('returning')) q.ret = list(target); return q; };
    function dml() {
      const p = at().p;
      if (words('insert into')) {
        const q = { k: 'insert', p, ctes: [], tb: qname() };
        if (words('as')) q.as = ident();
        if (isO('(') && !(isW('select', 1) || isW('with', 1))) q.cols = paren(() => list(() => ({ p: at().p, n: ident(true) })));
        if (words('default values')) q.defaults = true; else if (words('values')) q.rows = list(() => paren(() => list(() => (isW('default') ? (i++, { t: 'default', p: at(-1).p }) : expr())))); else if (isW('select') || isW('with') || isO('(')) q.q = isO('(') ? paren(query) : query(); else bad();
        if (words('on conflict')) {
          const c = q.conflict = { on: null };
          if (op('(')) { c.on = list(() => ident()); needO(')'); } else if (words('on constraint')) c.cons = ident();
          need('do');
          if (!words('nothing')) { need('update set'); c.set = list(assign); if (words('where')) c.where = expr(); }
        }
        return returning(q);
      }
      if (words('update')) {
        words('only'); const q = { k: 'update', p, ctes: [], tb: qname() };
        if (words('as')) q.as = ident(); else if (at().k === 'id' && !isW('set')) q.as = ident();
        need('set'); q.set = list(assign);
        if (words('from')) q.from = list(tableRef);
        if (words('where')) q.where = expr();
        return returning(q);
      }
      if (words('delete from')) {
        words('only'); const q = { k: 'delete', p, ctes: [], tb: qname() };
        if (words('as')) q.as = ident(); else if (at().k === 'id' && !isW('where') && !isW('using') && !isW('returning')) q.as = ident();
        if (words('using')) q.from = list(tableRef);
        if (words('where')) q.where = expr();
        return returning(q);
      }
      return bad();
    }
    const assign = () => { if (isO('(')) unsure('affectation multiple'); const p = at().p, n = ident(true); needO('='); return { n, p, e: isW('default') ? (i++, { t: 'default', p }) : expr() }; };

    // --- create table ---
    const action = () => (words('cascade') ? 'CASCADE' : words('restrict') ? 'RESTRICT' : words('no action') ? null : words('set null') ? 'SET NULL' : (need('set default'), 'SET DEFAULT'));
    function refs() { const r = { tb: qname(), cols: null }; if (isO('(')) r.cols = paren(() => list(() => ident())); for (;;) { if (words('on delete')) r.del = action(); else if (words('on update')) r.upd = action(); else return r; } }
    function columnCons(c) {
      for (;;) {
        const p = at().p, name = words('constraint') ? ident() : null;
        if (words('not null')) c.nn = true; else if (words('null')) c.nn = false; else if (words('primary key')) { c.nn = true; c.cons.push({ k: 'pk', cols: [c.n], name }); } else if (words('unique')) c.cons.push({ k: 'uq', cols: [c.n], name }); else if (words('check')) { const a = at(1).p; needO('('); const e = expr(); c.cons.push({ k: 'ck', e, src: src.slice(a, at().p), name }); needO(')'); } else if (words('references')) c.cons.push({ k: 'fk', cols: [c.n], ref: refs(), name }); else if (words('default')) { const a = at().p, e = other(); c.def = e; c.defSrc = src.slice(a, at(-1).e); } else if (words('generated always as identity')) c.ident = 'ALWAYS'; else if (words('generated by default as identity')) c.ident = 'BY DEFAULT'; else if (words('generated always as')) { needO('('); const e = expr(); needO(')'); need('stored'); c.gen = e; } else if (words('collate')) unsure('collate'); else { if (name) bad(); return p; }
      }
    }
    function column() { const p = at().p, n = ident(true), y = type(), c = { n, p, ty: y.n, tp: y.p, cons: [] }; if (y.serial) { c.serial = true; c.nn = true; } columnCons(c); return c; }
    function tableCons() {
      const name = words('constraint') ? ident() : null, cols = () => paren(() => list(() => ident()));
      let c;
      if (words('primary key')) c = { k: 'pk', cols: cols() }; else if (words('unique')) c = { k: 'uq', cols: cols() }; else if (words('check')) c = { k: 'ck', e: paren(expr) }; else if (words('foreign key')) { const l = cols(); need('references'); c = { k: 'fk', cols: l, ref: refs() }; } else bad();
      if (words('not valid')) c.notValid = true;
      return { ...c, name };
    }
    const isCons = () => ['constraint', 'primary', 'unique', 'check', 'foreign'].some(w => isW(w));

    function funArgs() { return paren(() => (isO(')') ? [] : list(() => { words('in'); if (isW('out') || isW('variadic')) unsure('argument out'); const p = at().p; let n = null; const k = i; const a = at(); if (a.k === 'id' && at(1).k === 'id') { i++; n = a.v; } else i = k; const y = type(); let d; if (words('default') || op('=')) d = expr(); return { n, ty: y.n, d, p }; }))); }
    const roles = () => list(() => { words('group'); const t = at(); if (t.k !== 'id') bad(); i++; return { n: t.v, p: t.p }; });
    const option = () => { const n = ident(); return { n, v: op('=') ? (i++, at(-1).v) : 'true' }; };

    function create(p) {
      const re = words('or replace');
      if (words('table')) {
        const q = { k: 'table', p, ine: words('if not exists'), tb: qname(), cols: [], cons: [] };
        if (words('as')) { q.k = 'tableas'; q.q = query(); return q; }
        needO('('); if (!isO(')')) list(() => { if (isCons()) q.cons.push(tableCons()); else if (isW('like')) unsure('like'); else q.cols.push(column()); }); needO(')');
        return q;
      }
      if (words('view')) { const q = { k: 'view', p, re, tb: qname() }; if (isO('(')) unsure('colonnes de vue'); if (words('with')) q.opts = paren(() => list(option)); need('as'); const a = at().p; q.q = query(); q.text = src.slice(a, at(-1).e); return q; }
      if (words('materialized view')) { const q = { k: 'matview', p, ine: words('if not exists'), tb: qname() }; need('as'); const a = at().p; q.q = query(); q.text = src.slice(a, at(-1).e); return q; }
      if (isW('unique') || isW('index')) {
        const uq = words('unique'); need('index'); if (words('concurrently')) unsure('concurrently');
        const q = { k: 'index', p, uq, ine: words('if not exists') }; if (!isW('on')) q.n = ident(); need('on'); q.tb = qname(); q.m = words('using') ? ident() : 'btree';
        q.cols = paren(() => list(() => { const o = isO('('), e = o ? paren(expr) : other(); if (at().k === 'id' && !isW('asc') && !isW('desc')) q.cls = ident(); const d = words('desc') || (words('asc'), false); return { e, desc: d }; }));
        if (words('where')) q.where = expr();
        return q;
      }
      if (words('function')) {
        const q = { k: 'function', p, re, f: qname(), a: funArgs(), lang: 'sql', vol: 'volatile', set: [] };
        if (words('returns')) { if (words('setof')) { q.setof = true; q.ret = type().n; } else if (words('table')) { q.setof = true; q.ret = 'record'; q.out = paren(() => list(() => ({ n: ident(true), ty: type().n }))); } else { const y = type(); q.ret = y.n; q.rp = y.p; } }
        for (;;) {
          if (words('language')) q.lang = at().k === 'str' ? string() : ident(); else if (isW('immutable') || isW('stable') || isW('volatile')) { q.vol = at().v; i++; } else if (words('strict') || words('returns null on null input')) q.strict = true; else if (words('security definer')) q.definer = true; else if (words('security invoker')) q.definer = false; else if (words('set')) { const n = ident(); op('=') || need('to'); q.set.push([n, at().v]); i++; } else if (words('as')) { q.bp = at().p; q.body = string(); } else break;
        }
        return q;
      }
      if (words('trigger')) {
        const q = { k: 'trigger', p, n: ident(), when: words('before') ? 'BEFORE' : (need('after'), 'AFTER'), ev: [] };
        do { const w = at().v; if (!['insert', 'update', 'delete'].includes(w)) bad(); i++; q.ev.push(w.toUpperCase()); if (words('of')) unsure('update of'); } while (words('or'));
        need('on'); q.tb = qname(); q.each = words('for each row') || !words('for each statement') && false; if (words('when')) { q.cond = paren(expr); unsure('when d\'un déclencheur'); }
        if (!words('execute function')) need('execute procedure'); q.f = qname(); needO('('); needO(')'); return q;
      }
      if (words('type')) { const q = { k: 'type', p, f: qname() }; need('as'); if (!words('enum')) unsure('type composé'); q.l = paren(() => (isO(')') ? [] : list(string))); return q; }
      if (words('policy')) {
        const q = { k: 'policy', p, n: ident(), cmd: 'ALL', to: null }; need('on'); q.tb = qname();
        if (words('as')) { if (words('restrictive')) q.strict = true; else need('permissive'); }
        if (words('for')) { const w = at().v; if (!['all', 'select', 'insert', 'update', 'delete'].includes(w)) bad(); i++; q.cmd = w.toUpperCase(); }
        if (words('to')) q.to = roles();
        if (words('using')) { q.up = at().p; q.using = paren(expr); } if (words('with check')) { q.cp = at().p; q.check = paren(expr); }
        return q;
      }
      if (words('schema')) return { k: 'schema', p, ine: words('if not exists'), n: ident() };
      if (words('publication')) { const q = { k: 'publication', p, n: ident(), l: [] }; if (words('for table')) q.l = list(qname); else if (words('for all tables')) q.all = true; return q; }
      if (words('extension')) unsure('extension');
      if (isW('sequence') || isW('role') || isW('database') || isW('user') || isW('domain') || isW('procedure') || isW('rule')) unsure('create ' + at().v);
      return bad();
    }
    function alter(p) {
      if (words('table')) {
        const q = { k: 'altertable', p, ie: words('if exists') }; words('only'); q.tb = qname();
        q.l = list(() => {
          const a = at().p;
          if (words('add')) { if (isCons()) return { a: 'cons', c: tableCons() }; words('column'); const ine = words('if not exists'); return { a: 'add', ine, c: column() }; }
          if (words('drop constraint')) { const ie = words('if exists'); return { a: 'dropcons', ie, n: ident(), casc: words('cascade') }; }
          if (words('drop')) { words('column'); const ie = words('if exists'); return { a: 'drop', ie, n: ident(true), p: a, casc: words('cascade') }; }
          if (words('enable row level security')) return { a: 'rls', v: true };
          if (words('disable row level security')) return { a: 'rls', v: false };
          if (words('force row level security')) return { a: 'force', v: true };
          if (words('no force row level security')) return { a: 'force', v: false };
          if (words('replica identity')) return { a: 'ident', v: words('full') ? 'f' : words('nothing') ? 'n' : (need('default'), 'd') };
          if (words('rename to')) return { a: 'name', n: ident() };
          if (words('rename')) { words('column'); const f = ident(true); need('to'); return { a: 'rename', f, n: ident(true) }; }
          if (words('validate constraint')) return { a: 'validate', n: ident() };
          if (words('alter')) {
            words('column'); const n = ident(true);
            if (words('set not null')) return { a: 'nn', n, v: true };
            if (words('drop not null')) return { a: 'nn', n, v: false };
            if (words('set default')) return { a: 'def', n, e: expr() };
            if (words('drop default')) return { a: 'def', n, e: null };
            unsure('alter column');
          }
          if (isW('enable') || isW('disable') || isW('owner') || isW('set')) unsure('alter table ' + at().v);
          return bad();
        });
        return q;
      }
      if (words('view')) { const q = { k: 'alterview', p, tb: qname() }; if (words('set')) q.opts = paren(() => list(option)); else unsure('alter view'); return q; }
      if (words('publication')) { const q = { k: 'alterpub', p, n: ident() }; q.a = words('add') ? 'add' : words('drop') ? 'drop' : (need('set'), 'set'); need('table'); q.l = list(qname); return q; }
      if (words('type')) { const q = { k: 'altertype', p, f: qname() }; if (!words('add value')) unsure('alter type'); q.ine = words('if not exists'); q.v = string(); if (isW('before') || isW('after')) { q.pos = at().v; i++; q.ref = string(); } return q; }
      return unsure('alter ' + at().v);
    }
    function drop(p) {
      const KIND = [['table', 'table'], ['materialized view', 'matview'], ['view', 'view'], ['index', 'index'], ['function', 'function'], ['type', 'type'], ['schema', 'schema'], ['publication', 'publication']];
      if (words('policy')) { const q = { k: 'drop', what: 'policy', p, ie: words('if exists'), n: ident() }; need('on'); q.tb = qname(); return q; }
      if (words('trigger')) { const q = { k: 'drop', what: 'trigger', p, ie: words('if exists'), n: ident() }; need('on'); q.tb = qname(); return q; }
      const f = KIND.find(k => words(k[0]));
      if (!f) return unsure('drop ' + at().v);
      const q = { k: 'drop', what: f[1], p, ie: words('if exists') };
      q.l = list(() => { const n = qname(); if (f[1] === 'function' && isO('(')) n.a = funArgs().map(a => a.ty); return n; });
      q.casc = words('cascade') || (words('restrict'), false);
      return q;
    }
    const PRIV = ['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger', 'usage', 'execute', 'all', 'create'];
    function grant(p, k) {
      const q = { k, p }; if (k === 'revoke' && words('grant option for')) unsure('grant option');
      if (isW('all')) { i++; words('privileges'); q.pr = ['all']; } else q.pr = list(() => { const w = at(); if (w.k !== 'id' || !PRIV.includes(w.v)) { if (w.k === 'id') unsure('grant d\'un rôle'); bad(); } i++; if (isO('(')) unsure('droit par colonne'); return w.v; });
      need('on'); if (words('all tables in schema')) { q.on = 'all'; q.l = list(() => ({ n: ident() })); } else if (words('function')) { q.on = 'function'; q.l = list(() => { const n = qname(); if (isO('(')) n.a = funArgs().map(a => a.ty); return n; }); } else if (words('schema')) { q.on = 'schema'; q.l = list(() => ({ n: ident() })); } else { if (isW('all') || isW('sequence')) unsure('grant'); words('table'); q.on = 'table'; q.l = list(qname); }
      need(k === 'grant' ? 'to' : 'from'); q.to = roles(); words('cascade'); return q;
    }

    function statement() {
      const t = at(), p = t.p;
      if (t.k !== 'id' && !isO('(')) bad();
      if (isW('select') || isW('with') || isW('values') || isO('(')) return isO('(') ? paren(query) : query();
      if (isW('insert') || isW('update') || isW('delete')) return dml();
      if (words('create')) return create(p);
      if (words('alter')) return alter(p);
      if (words('drop')) return drop(p);
      if (words('grant')) return grant(p, 'grant');
      if (words('revoke')) return grant(p, 'revoke');
      if (words('begin') || words('start transaction')) { words('transaction') || words('work'); if (isW('isolation')) unsure('isolation'); return { k: 'begin', p }; }
      if (words('commit') || words('end')) { words('transaction') || words('work'); return { k: 'commit', p }; }
      if (words('abort')) return { k: 'rollback', p };
      if (words('rollback')) { words('transaction') || words('work'); if (words('to')) { words('savepoint'); return { k: 'rollto', p, n: ident() }; } return { k: 'rollback', p }; }
      if (words('savepoint')) return { k: 'savepoint', p, n: ident() };
      if (words('release')) { words('savepoint'); return { k: 'release', p, n: ident() }; }
      if (words('reset')) { if (words('role')) return { k: 'set', p, n: 'role', v: 'none', reset: true }; return { k: 'set', p, n: dotted(), v: null, reset: true }; }
      if (words('set')) {
        const local = words('local') || (words('session'), false);
        if (words('role')) { const v = at(); if (v.k !== 'id' && v.k !== 'str') bad(); i++; return { k: 'set', p, local, n: 'role', v: v.v, vp: v.p }; }
        const n = dotted(); op('=') || need('to'); const v = at(); if (!['id', 'str', 'num'].includes(v.k)) bad(); i++; if (isO(',')) unsure('liste de valeurs'); return { k: 'set', p, local, n, v: v.v };
      }
      if (words('show')) return { k: 'show', p, n: dotted() };
      if (words('explain')) { const q = { k: 'explain', p }; if (isO('(')) unsure('options d\'explain'); q.an = words('analyze'); if (words('verbose')) unsure('verbose'); q.q = statement(); return q; }
      if (words('analyze') || words('vacuum')) { const k = t.v; if (words('analyze')) unsure('vacuum analyze'); return { k, p, tb: at().k === 'id' ? qname() : null }; }
      if (words('refresh materialized view')) { if (words('concurrently')) unsure('concurrently'); return { k: 'refresh', p, tb: qname() }; }
      if (words('truncate')) { words('table'); const q = { k: 'truncate', p, l: list(qname) }; q.restart = words('restart identity'); q.casc = words('cascade'); return q; }
      if (['copy', 'do', 'call', 'comment', 'lock', 'listen', 'notify', 'prepare', 'execute', 'declare', 'fetch', 'merge', 'cluster', 'reindex', 'security'].includes(t.v)) unsure(t.v);
      return bad();
    }
    const dotted = () => { let n = ident(true); while (op('.')) n += '.' + ident(true); return n; };

    // Toutes les instructions du texte, avec leur place
    function all() {
      const L = [];
      for (;;) {
        while (op(';'));
        if (at().k === 'eof') return L;
        const a = at().p, s = statement();
        if (at().k !== 'eof' && !isO(';')) bad();
        s.src = src.slice(a, at(-1).e); L.push(s);
      }
    }
    return { all, expr: () => { const e = expr(); if (at().k !== 'eof') bad(); return e; }, rawExpr: expr, query, dml, T, at, words, isW, op, isO, ident, type, statement, bad, needO, need, get i() { return i; }, set i(v) { i = v; }, src };
  }
  const parse = src => parser(src).all();

  // ------------------------------------------------------------------------
  // Les nombres exacts (numeric) : un entier géant et une échelle
  // ------------------------------------------------------------------------
  const Num = {
    of(s) { s = String(s); const m = /^\s*([+-]?)(\d*)\.?(\d*)(?:[eE]([+-]?\d+))?\s*$/.exec(s); if (!m || !(m[2] + m[3])) return null; let i = BigInt((m[2] + m[3]) || 0), sc = m[3].length; const x = Number(m[4] || 0); if (x > 0) { const k = Math.min(x, sc); sc -= k; i *= 10n ** BigInt(x - k); } else sc -= x; return { i: m[1] === '-' ? -i : i, s: sc }; },
    text({ i, s }) { const n = i < 0n; let t = String(n ? -i : i); if (s) { t = t.padStart(s + 1, '0'); t = t.slice(0, -s) + '.' + t.slice(-s); } return (n ? '-' : '') + t; },
    up: (a, s) => (s > a.s ? { i: a.i * 10n ** BigInt(s - a.s), s } : a),
    pair(a, b) { const s = Math.max(a.s, b.s); return [Num.up(a, s), Num.up(b, s), s]; },
    add(a, b) { const [x, y, s] = Num.pair(a, b); return { i: x.i + y.i, s }; },
    sub(a, b) { const [x, y, s] = Num.pair(a, b); return { i: x.i - y.i, s }; },
    mul: (a, b) => ({ i: a.i * b.i, s: a.s + b.s }),
    cmp(a, b) { const [x, y] = Num.pair(a, b); return x.i < y.i ? -1 : x.i > y.i ? 1 : 0; },
    round(a, s) { if (s >= a.s) return s < 0 ? a : Num.up(a, s); const d = 10n ** BigInt(a.s - s), n = a.i < 0n, v = n ? -a.i : a.i, r = (v + d / 2n) / d; const o = { i: n ? -r : r, s }; return s < 0 ? { i: o.i * 10n ** BigInt(-s), s: 0 } : o; },
    trunc(a, s) { if (s >= a.s) return Num.up(a, s); return { i: a.i / 10n ** BigInt(a.s - s), s }; },
    // L'échelle d'une division : au moins 16 chiffres significatifs, comme select_div_scale
    div(a, b) {
      const W = n => { const v = String(n.i < 0n ? -n.i : n.i), l = v.length - n.s, w = Math.ceil(l / 4) - 1; if (n.i === 0n) return [0, 0]; const lead = v.padStart(Math.max(v.length, n.s + 1), '0'), pad = lead.slice(0, lead.length - n.s).padStart(Math.ceil(Math.max(1, lead.length - n.s) / 4) * 4, '0') + lead.slice(lead.length - n.s).padEnd(Math.ceil(n.s / 4) * 4, '0'); let k = 0; while (pad.slice(k * 4, k * 4 + 4) === '0000') k++; return [Math.ceil(Math.max(1, lead.length - n.s) / 4) - 1 - k, Number(pad.slice(k * 4, k * 4 + 4)), w]; };
      const [wa, fa] = W(a), [wb, fb] = W(b); let q = wa - wb; if (fa <= fb) q--;
      const s = Math.min(1000, Math.max(16 - q * 4, a.s, b.s, 0)), n = a.i * 10n ** BigInt(s - a.s + b.s + 1), r = n / b.i;
      return Num.round({ i: r, s: s + 1 }, s);
    }
  };

  // ------------------------------------------------------------------------
  // Les valeurs : lecture et écriture, par type
  // ------------------------------------------------------------------------
  const DAY = 86400000, two = n => String(n).padStart(2, '0');
  const dateText = d => { const x = new Date(d * DAY); return `${x.getUTCFullYear()}-${two(x.getUTCMonth() + 1)}-${two(x.getUTCDate())}`; };
  const timeText = (ms, tz) => { const x = new Date(ms), f = x.getUTCMilliseconds(); return `${dateText(Math.floor(ms / DAY))} ${two(x.getUTCHours())}:${two(x.getUTCMinutes())}:${two(x.getUTCSeconds())}${f ? '.' + String(f).padStart(3, '0').replace(/0+$/, '') : ''}${tz ? '+00' : ''}`; };
  function parseTime(s) {
    const m = /^\s*(\d{4})-(\d\d?)-(\d\d?)(?:[T ](\d\d?):(\d\d)(?::(\d\d)(?:\.(\d+))?)?)?\s*(Z|[+-]\d\d(?::?\d\d)?)?\s*$/i.exec(s);
    if (!m) return null;
    const [y, mo, d] = [m[1], m[2], m[3]].map(Number), day = Date.UTC(y, mo - 1, d), x = new Date(day);
    if (x.getUTCMonth() !== mo - 1 || x.getUTCDate() !== d) return { range: true };
    const z = m[8] && !/z/i.test(m[8]) ? (/^([+-])(\d\d):?(\d\d)?/.exec(m[8]).slice(1).reduce((a, v, k) => (k === 0 ? v === '-' ? -1 : 1 : k === 1 ? [a, Number(v)] : a[0] * (a[1] * 60 + Number(v || 0))), 1)) : 0;
    return { ms: day + ((Number(m[4] || 0) * 60 + Number(m[5] || 0)) * 60 + Number(m[6] || 0)) * 1000 + Number(((m[7] || '') + '000').slice(0, 3)) - z * 60000 };
  }
  const UNIT = { year: ['m', 12], month: ['m', 1], mon: ['m', 1], week: ['d', 7], day: ['d', 1], hour: ['ms', 3600000], minute: ['ms', 60000], min: ['ms', 60000], second: ['ms', 1000], sec: ['ms', 1000] };
  function parseInterval(s) {
    const v = { m: 0, d: 0, ms: 0 }; let ok = false;
    s.replace(/([+-]?\d+(?:\.\d+)?)\s*([a-z]+)|(\d+):(\d\d)(?::(\d\d))?/gi, (q, n, u, h, mi, se) => { if (h !== undefined) { v.ms += ((Number(h) * 60 + Number(mi)) * 60 + Number(se || 0)) * 1000; ok = true; return ''; } const k = UNIT[u.toLowerCase().replace(/s$/, '')]; if (k) { v[k[0]] += Number(n) * k[1]; ok = true; } return ''; });
    return ok ? v : null;
  }
  const s1 = (n, w) => `${n} ${w}${Math.abs(n) === 1 ? '' : 's'}`;
  const intervalText = v => {
    const y = Math.trunc(v.m / 12), mo = v.m % 12, a = Math.abs(v.ms), h = Math.floor(a / 3600000), t = `${v.ms < 0 ? '-' : ''}${two(h)}:${two(Math.floor(a / 60000) % 60)}:${two(Math.floor(a / 1000) % 60)}${a % 1000 ? '.' + String(a % 1000).padStart(3, '0').replace(/0+$/, '') : ''}`;
    return [y ? s1(y, 'year') : '', mo ? s1(mo, 'mon') : '', v.d ? s1(v.d, 'day') : '', v.ms || !v.m && !v.d ? t : ''].filter(Boolean).join(' ');
  };
  // jsonb trie ses clés : les plus courtes d'abord, puis par ordre alphabétique
  const bytes = s => new TextEncoder().encode(s);
  const keyOrder = (a, b) => { const x = bytes(a), y = bytes(b); if (x.length !== y.length) return x.length - y.length; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  const jsonText = v => (Array.isArray(v) ? `[${v.map(jsonText).join(', ')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort(keyOrder).map(k => `${JSON.stringify(k)}: ${jsonText(v[k])}`).join(', ')}}` : JSON.stringify(v));
  const arrayText = (a, t) => `{${a.map(v => { if (v === null) return 'NULL'; const s = show(v, t); return s === '' || /[{}",\\\s]/.test(s) || /^null$/i.test(s) ? `"${s.replace(/(["\\])/g, '\\$1')}"` : s; }).join(',')}}`;
  function show(v, t) {
    if (v === null || v === undefined) return '';
    const b = base(t);
    if (b.endsWith('[]')) return arrayText(v, b.slice(0, -2));
    if (b === 'boolean') return v ? 't' : 'f';
    if (b === 'date') return dateText(v);
    if (/^timestamp/.test(b)) return timeText(v, b === TYPE.timestamptz);
    if (b === 'interval') return intervalText(v);
    if (b === 'json') return v.raw !== undefined ? v.raw : JSON.stringify(v.j);
    if (b === 'jsonb') return jsonText(v.j);
    if (b === 'tsvector') return v.map(([w, p]) => `'${w}'${p.length ? ':' + p.join(',') : ''}`).join(' ');
    if (b === 'tsquery') return queryText(v);
    if (b === 'double precision' || b === 'real') return Number.isInteger(v) && Math.abs(v) < 1e15 ? String(v) : String(b === 'real' ? Number(v.toPrecision(v < 1 ? 7 : 6)) : v).replace(/e([+-])(\d)$/, 'e$10$2');
    if (b === 'record') return `(${v.v.map((x, i) => { const s = show(x, v.t[i]); return x !== null && (s === '' || /[(),"\\\s]/.test(s)) ? `"${s.replace(/(["\\])/g, '$1$1')}"` : s; }).join(',')})`;
    return String(v);
  }
  function queryText(q) { return q.w !== undefined ? `'${q.w}'` : q.o === '!' ? `!${q.a.w !== undefined || q.a.o === '!' ? queryText(q.a) : `( ${queryText(q.a)} )`}` : [q.a, q.b].map(x => (q.o !== '|' && x.o === '|' ? `( ${queryText(x)} )` : queryText(x))).join(` ${q.o} `); }

  const TNAME = t => ({ integer: 'integer', bigint: 'bigint', 'character varying': 'character varying' }[t] || t);
  // Un texte devient une valeur du type demandé
  function read(s, t, pos, enums) {
    const b = base(t), bad = () => fail('22P02', `invalid input syntax for type ${TNAME(b)}: "${s}"`, { pos });
    if (b.endsWith('[]')) { if (!/^\{.*\}$/.test(s)) fail('22P02', `malformed array literal: "${s}"`, { pos, detail: 'Array value must start with "{" or dimension information.' }); const x = s.slice(1, -1); if (/["\\{]/.test(x)) unsure('tableau'); return x ? x.split(',').map(v => (/^\s*null\s*$/i.test(v) ? null : read(v.trim(), b.slice(0, -2), pos, enums))) : []; }
    if (INTS.includes(b)) { if (!/^\s*[+-]?\d+\s*$/.test(s)) bad(); const n = Number(s), max = b === 'integer' ? 2147483647 : b === 'smallint' ? 32767 : Number.MAX_SAFE_INTEGER; if (Math.abs(n) > max) fail('22003', `value "${s}" is out of range for type ${b}`, { pos }); return n; }
    if (b === 'numeric') { const n = Num.of(s); if (!n) bad(); return fit(Num.text(n), t); }
    if (b === 'double precision' || b === 'real') { if (!/^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(s)) bad(); return Number(s); }
    if (b === 'boolean') { const x = s.trim().toLowerCase(); if (x && ['true', 'yes', 'on', '1'].some(w => w.startsWith(x) && (x !== 'o'))) return true; if (x && ['false', 'no', 'off', '0'].some(w => w.startsWith(x) && (x !== 'o'))) return false; return bad(); }
    if (b === 'uuid') { const h = s.toLowerCase().replace(/[{}-]/g, ''); if (!/^[0-9a-f]{32}$/.test(h)) bad(); return h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'); }
    if (isTime(b)) { if (/^\s*(now|today|tomorrow|yesterday)\s*$/i.test(s)) unsure('date spéciale'); const x = parseTime(s); if (!x) { if (/\d/.test(s) && !/^\s*[a-zé]/i.test(s)) unsure('date'); fail('22007', `invalid input syntax for type ${TNAME(b)}: "${s}"`, { pos }); } if (x.range) fail('22008', `date/time field value out of range: "${s}"`, { pos }); return b === 'date' ? Math.floor(x.ms / DAY) : x.ms; }
    if (b === 'interval') { const x = parseInterval(s); return x || fail('22007', `invalid input syntax for type interval: "${s}"`, { pos }); }
    if (b === 'json' || b === 'jsonb') { try { return b === 'json' ? { j: JSON.parse(s), raw: s } : { j: JSON.parse(s) }; } catch (e) { return unsure('JSON mal formé'); } }
    if (b === 'character varying') return fit(s, t);
    if (isText(b) || b === 'unknown' || b === 'regclass') return s;
    const y = enums && enums[b.includes('.') ? b : 'public.' + b];
    if (y) { if (!y.l.includes(s)) fail('22P02', `invalid input value for enum ${b.replace(/^public\./, '')}: "${s}"`, { pos }); return s; }
    return unsure('type ' + t);
  }
  // Une valeur passe dans une colonne à taille fixée
  function fit(v, t) {
    if (v === null) return v;
    const b = base(t), m = mod(t);
    if (!m) return v;
    if (b === 'numeric') { const [p, s] = m.split(',').map(Number), n = Num.round(Num.of(v), s), i = String(n.i < 0n ? -n.i : n.i); if (n.i !== 0n && i.length - s > p - s) fail('22003', 'numeric field overflow', { detail: `A field with precision ${p}, scale ${s} must round to an absolute value less than ${p - s ? '10^' + (p - s) : '1'}.` }); return Num.text(n); }
    if (b === 'character varying' && [...v].length > Number(m)) fail('22001', `value too long for type character varying(${m})`);
    return v;
  }
  const coll = new Intl.Collator('en-US');
  function cmp(a, b, t) {
    const y = base(t);
    if (y === 'numeric') return Num.cmp(Num.of(a), Num.of(b));
    if (isText(y) || y === 'unknown') return a === b ? 0 : coll.compare(a, b) || (a < b ? -1 : 1);
    if (y.endsWith('[]')) { for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = cmp(a[i], b[i], y.slice(0, -2)); if (c) return c; } return a.length - b.length; }
    if (y === 'jsonb') { const p = jsonText(a.j), q = jsonText(b.j); if (p === q) return 0; if (typeof a.j === 'number' && typeof b.j === 'number') return a.j - b.j; if (typeof a.j === 'string' && typeof b.j === 'string') return a.j < b.j ? -1 : 1; return unsure('ordre de jsonb'); }
    if (y === 'interval') { const f = v => (v.m * 30 + v.d) * DAY + v.ms; return f(a) - f(b); }
    if (y === 'boolean') return Number(a) - Number(b);
    return a < b ? -1 : a > b ? 1 : 0;
  }

  // ------------------------------------------------------------------------
  // Le plein texte : les racines françaises, relevées sur un vrai PostgreSQL (dictionnaire « french »)
  // ------------------------------------------------------------------------
  const STEM = {};
  const roots = pairs => pairs.split(' ').forEach(p => { const [w, r] = p.split('='); STEM[w] = r === undefined ? w : r; });
  roots('activation=activ active=activ activer=activ api article=articl articles=articl au= base=bas bases=bas chat chats=chat chercher=cherch clé clés=clé compte=compt comptes=compt contre=contr de= des= donnée=don données=don erreur et= génère=géner générée=géner générer=géner index jeton la= lent les=le ligne=lign lignes=lign mot mots=mot niveau note=not notes=not pas= perdre=perdr perdu perte=pert politique=polit politiques=polit postgresql premiers=premi privée=priv projet projets=projet propose=propos protège=proteg protègent protéger=proteg publique=publiqu quotidien quotidiennes=quotidien rapide=rapid recherche=recherch requête=requêt sauvegarde=sauvegard sauvegardes=sauvegard sécurisé=sécuris sécuriser=sécuris sécurité=sécur serveur ses= supabase=supabas table=tabl tables=tabl texte=text textes=text une= utilisateur=utilis utilisateurs=utilis');
  const wordsOf = s => s.match(/[\p{L}\p{N}_]+/gu) || [];
  function vector(conf, s) {
    const M = new Map();
    wordsOf(s).forEach((w, i) => { const l = lexeme(conf, w); if (l) { if (!M.has(l)) M.set(l, []); M.get(l).push(i + 1); } });
    return [...M.entries()].sort((a, b) => keyOrder(a[0], b[0]) && (bytesCmp(a[0], b[0])));
  }
  const bytesCmp = (a, b) => { const x = bytes(a), y = bytes(b); for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i]; return x.length - y.length; };
  // null : mot vide (ignoré)
  function lexeme(conf, w) { const l = w.toLowerCase(); if (conf === 'simple' || /^\d+$/.test(l)) return l; if (conf !== 'french') return unsure('dictionnaire ' + conf); if (!(l in STEM)) return unsure('racine de ' + l); return STEM[l] || null; }
  const join2 = (o, a, b) => (!a ? b : !b ? a : { o, a, b });
  function tsquery(conf, s, how) {
    if (how !== 'to') { // websearch et plain : des mots, « - » pour exclure, des guillemets pour une suite
      const L = []; if (how === 'web' && /"/.test(s)) unsure('phrase exacte');
      (s.match(how === 'web' ? /-?[\p{L}\p{N}_]+/gu : /[\p{L}\p{N}_]+/gu) || []).forEach(w => { if (how === 'web' && w === 'or') { L.push('|'); return; } const no = w[0] === '-', x = lexeme(conf, no ? w.slice(1) : w); if (x) L.push(no ? { o: '!', a: { w: x } } : { w: x }); });
      let r = null, or = null; L.forEach(x => { if (x === '|') { or = join2('|', or, r); r = null; } else r = join2('&', r, x); }); return join2('|', or, r);
    }
    const T = s.match(/[\p{L}\p{N}_]+|[&|!()]|'[^']*'|\S/gu) || []; let i = 0;
    const bad = () => fail('42601', `syntax error in tsquery: "${s}"`);
    const atom = () => { const t = T[i++]; if (t === undefined) bad(); if (t === '!') { const a = atom(); return a ? { o: '!', a } : null; } if (t === '(') { const r = or(); if (T[i++] !== ')') bad(); return r; } if (!/^[\p{L}\p{N}_]+$/u.test(t)) return /^[<'*:]/.test(t) ? unsure('opérateur de tsquery') : bad(); const x = lexeme(conf, t); return x ? { w: x } : null; };
    const and = () => { let l = atom(); while (T[i] === '&') { i++; l = join2('&', l, atom()); } return l; };
    const or = () => { let l = and(); while (T[i] === '|') { i++; l = join2('|', l, and()); } return l; };
    if (!T.length) return null;
    const r = or(); if (i < T.length) bad();
    return r;
  }
  const matches = (v, q) => (!q ? false : q.w !== undefined ? v.some(x => x[0] === q.w) : q.o === '!' ? !matches(v, q.a) : q.o === '&' ? matches(v, q.a) && matches(v, q.b) : matches(v, q.a) || matches(v, q.b));
  function rank(v, q) { // les deux calculs de ts_rank, poids par défaut (0.1)
    const W = []; (function walk(x) { if (!x) return; if (x.w !== undefined) { if (!W.includes(x.w)) W.push(x.w); } else { walk(x.a); if (x.b) walk(x.b); } })(q);
    const pos = W.map(w => (v.find(x => x[0] === w) || [w, null])[1]); if (!q) return 0;
    if (q.o === '&' && W.length > 1) {
      let res = -1; pos.forEach((p, i) => { if (!p) return; for (let k = 0; k < i; k++) if (pos[k]) p.forEach(a => pos[k].forEach(b => { const d = Math.abs(a - b) || 16383, c = Math.sqrt(0.01 * (d > 100 ? 1e-30 : 1 / (1.005 + 0.05 * Math.exp(d / 1.5 - 2)))); res = res < 0 ? c : 1 - (1 - res) * (1 - c); })); });
      return Math.fround(res < 0 ? 1e-20 : res);
    }
    let res = 0; pos.forEach(p => { if (!p) return; let r = 0; p.forEach((x, j) => { r += 0.1 / ((j + 1) * (j + 1)); }); res += (0.1 + r - 0.1) / 1.64493406685; });
    return Math.fround(res / Math.max(1, W.length));
  }

  // ------------------------------------------------------------------------
  // Réécrire une expression comme PostgreSQL la montre. tight : sans parenthèses superflues (\d), sinon pg_get_expr
  // ------------------------------------------------------------------------
  const quoteId = n => (/^[a-z_][a-z0-9_]*$/.test(n) && !RESERVED.has(n) ? n : `"${n}"`);
  const BARE = ['num', 'str', 'null', 'bool', 'col', 'fn', 'cast', 'at', 'array', 'sub', 'exists', 'case'];
  // ty(e) : le type d'une expression, donné par le moteur
  function deparse(e, ty, tight = false, top = true) {
    const D = x => deparse(x, ty, tight, false), P = s => (tight && top ? s : `(${s})`), W = x => { const s = D(x); return tight && x.t === 'bin' && !s.startsWith('(') ? `(${s})` : s; };
    const lit = (v, t) => `'${v.replace(/'/g, '\'\'')}'::${t}`;
    const bin = (l, o, r) => {
      let a = D(l), b = D(r); const tl = ty(l), tr = ty(r);
      if (l.t === 'str' && tr !== 'unknown') a = lit(l.v, isText(tr) ? 'text' : tr); if (r.t === 'str' && tl !== 'unknown') b = lit(r.v, isText(tl) ? 'text' : tl);
      if (tl === 'numeric' && INTS.includes(tr)) b = r.t === 'num' ? r.v.startsWith('-') ? `'${r.v}'::integer::numeric` : `${r.v}::numeric` : b + '::numeric';
      if (tr === 'numeric' && INTS.includes(tl)) a = l.t === 'num' ? `${l.v}::numeric` : a + '::numeric';
      return `${a} ${o} ${b}`;
    };
    if (tight && !top) { // une sous-expression garde ses parenthèses
      if (!BARE.includes(e.t)) { const s = deparse(e, ty, tight, true); return s.startsWith('(') && balanced(s) ? s : `(${s})`; }
    }
    switch (e.t) {
      case 'num': return e.v.startsWith('-') ? `'${e.v}'::integer` : e.v;
      case 'str': return lit(e.v, ty(e) === 'unknown' ? 'text' : ty(e));
      case 'null': return 'NULL';
      case 'bool': return String(e.v);
      case 'col': return (e.of && !e.own ? quoteId(e.of) + '.' : '') + quoteId(e.n);
      case 'and': case 'or': { const F = x => (x.t === e.t ? [...F(x.l), ...F(x.r)] : [x]); return P(F(e).map(x => W(x)).join(` ${e.t.toUpperCase()} `)); }
      case 'not': return P(`NOT ${W(e.e)}`);
      case 'isnull': return P(`${D(e.e)} IS ${e.no ? 'NOT ' : ''}NULL`);
      case 'bin': return P(bin(e.l, e.op, e.r));
      case 'between': { const a = { t: 'bin', op: '>=', l: e.e, r: e.a }, b = { t: 'bin', op: '<=', l: e.e, r: e.b }; if (e.no) return unsure('not between'); return deparse({ t: 'and', l: a, r: b }, ty, tight, top); }
      case 'in': if (e.no || !isText(ty(e.e)) || e.l.some(x => x.t !== 'str')) return unsure('écriture de in'); return P(`${D(e.e)} = ANY (ARRAY[${e.l.map(x => lit(x.v, 'text')).join(', ')}])`);
      case 'like': return P(`${D(e.l)} ${e.no ? '!' : ''}~~${e.op === 'ilike' ? '*' : ''} ${e.r.t === 'str' ? lit(e.r.v, 'text') : D(e.r)}`);
      case 'cast': { const x = e.e; if (x.t === 'str') return lit(x.v, e.to); const s = D(x); return tight ? `${s}::${e.to}` : `(${s.startsWith('(') && balanced(s) ? s.slice(1, -1).startsWith('(') || BARE.includes(x.t) ? s : s.slice(1, -1) : s})::${e.to}`; }
      case 'fn': if (e.bare) return e.n.toUpperCase(); if (e.over || e.star || e.filter) return unsure('écriture d\'une fenêtre'); return `${e.s ? e.s + '.' : ''}${e.n}(${e.a.map((x, i) => (x.t === 'str' ? lit(x.v, e.at ? e.at[i] : 'text') : deparse(x, ty, tight, true).replace(/^\((.*)\)$/s, (m, s) => (balanced(m) ? s : m)))).join(', ')})`;
      case 'sub': { const q = e.q; if (q.from || q.where || q.cols.length !== 1 || q.ctes.length) return unsure('écriture d\'une sous-requête'); const c = q.cols[0], n = c.as || (c.e.t === 'fn' ? c.e.n : '"?column?"'); return `( SELECT ${D(c.e)} AS ${quoteId(n)})`; }
      case 'at': return `(${D(e.e)})[${D(e.i)}]`;
      default: return unsure('écriture de ' + e.t);
    }
  }
  function balanced(s) { let n = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '(') n++; if (s[i] === ')') n--; if (!n && i < s.length - 1) return false; } return true; }

  return { Unsure, unsure, PgError, fail, lex, parser, parse, Num, TYPE, NUM, INTS, isNum, isText, isTime, base, mod, show, read, fit, cmp, jsonText, keyOrder, DAY, dateText, timeText, parseInterval, vector, tsquery, matches, rank, roots, deparse, quoteId, RESERVED };
})();
