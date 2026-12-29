// Petit jq des scènes vivantes Monitoring : lecture d'un filtre et application à du JSON. Écrit à la main, sans eval.
// Confronté au vrai jq 1.7. Ce qu'il ne connaît pas lève { unsure: true }.
const MonJq = (() => {
  const unsure = (why) => { throw Object.assign(new Error(why), { unsure: true }); };
  const stop = (msg) => { throw Object.assign(new Error(msg), { jq: msg }); };

  // ---------- JSON : les nombres gardent leur écriture d'origine (1.100 reste 1.100), comme jq 1.7 ----------
  function parseAll(text) {
    let i = 0; const out = [];
    const line = () => text.slice(0, i).split('\n').length;
    const col = () => i - text.lastIndexOf('\n', i - 1) - 1;
    const bad = (msg) => { throw Object.assign(new Error(msg), { json: msg, out }); };
    const ws = () => { while (i < text.length && /\s/.test(text[i])) i++; };
    function value() {
      ws();
      const c = text[i];
      if (c === undefined) return bad(`Unfinished JSON term at EOF at line ${text.split('\n').length}, column ${text.length - text.lastIndexOf('\n') - 1}`);
      if (c === '{') {
        i++; const o = {}; ws();
        if (text[i] === '}') { i++; return o; }
        for (;;) {
          ws();
          if (text[i] === undefined) return value();
          if (text[i] === '}') { i++; return bad(`Expected another key-value pair at line ${line()}, column ${col()}`); }
          const k = value(); if (typeof k !== 'string') return unsure('JSON');
          ws(); if (text[i] === undefined) return value(); if (text[i] !== ':') return unsure('JSON'); i++;
          o[k] = value(); ws();
          if (text[i] === ',') { i++; continue; }
          if (text[i] === '}') { i++; return o; }
          if (text[i] === undefined) return value();
          return unsure('JSON');
        }
      }
      if (c === '[') {
        i++; const a = []; ws();
        if (text[i] === ']') { i++; return a; }
        for (;;) {
          ws();
          if (text[i] === ']') { i++; return bad(`Expected another array element at line ${line()}, column ${col()}`); }
          a.push(value()); ws();
          if (text[i] === ',') { i++; continue; }
          if (text[i] === ']') { i++; return a; }
          if (text[i] === undefined) return value();
          return unsure('JSON');
        }
      }
      if (c === '"') { const m = /^"(?:[^"\\]|\\.)*"/s.exec(text.slice(i)); if (!m) return unsure('JSON'); i += m[0].length; return JSON.parse(m[0]); }
      const m = /^[^\s,:{}[\]"]+/.exec(text.slice(i));
      if (!m) return unsure('JSON');
      i += m[0].length;
      if (m[0] === 'true') return true;
      if (m[0] === 'false') return false;
      if (m[0] === 'null') return null;
      if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(m[0])) { const n = Number(m[0]); return String(n) === m[0] ? n : Object.assign(new Number(n), { raw: m[0] }); }
      if (text[i] === '\n') i++;
      return bad(`Invalid numeric literal at ${i >= text.length ? 'EOF at ' : ''}line ${line()}, column ${col()}`);
    }
    for (;;) { ws(); if (i >= text.length) return out; out.push(value()); }
  }
  const un = (x) => (x instanceof Number ? Number(x) : x);
  const kind = (x) => (x === null || x === undefined ? 'null' : x instanceof Number ? 'number' : Array.isArray(x) ? 'array' : typeof x);
  const number = (n) => { if (!Number.isFinite(n)) return n > 0 ? '1.7976931348623157e+308' : Number.isNaN(n) ? 'null' : '-1.7976931348623157e+308'; return Math.abs(n) >= 1e17 ? String(n).replace(/^(\d)(\d*)$/, (_, a, b) => { const r = b.replace(/0+$/, ''); return `${a}${r ? `.${r}` : ''}e+${b.length}`; }) : String(n); };
  function write(v, compact, pad = '') {
    const k = kind(v);
    if (k === 'number') return v instanceof Number ? v.raw : number(v);
    if (k === 'string') return JSON.stringify(v).replace(/\x7f/g, '\\u007f');
    if (k === 'null' || k === 'boolean') return String(v);
    const items = k === 'array' ? v.map((x) => write(x, compact, `${pad}  `)) : Object.keys(v).map((n) => `${JSON.stringify(n)}:${compact ? '' : ' '}${write(v[n], compact, `${pad}  `)}`);
    const [a, b] = k === 'array' ? '[]' : '{}';
    if (!items.length) return a + b;
    return compact ? a + items.join(',') + b : `${a}\n${items.map((x) => `${pad}  ${x}`).join(',\n')}\n${pad}${b}`;
  }

  // ---------- Filtre ----------
  const SYM = /^(?:\?\/\/|\/\/|==|!=|<=|>=|\|=|\+=|-=|\*=|\/=|\.\.|[.[\]{}(),:|?+\-*/%<>=;$])/;
  function lex(src) {
    const out = []; let i = 0;
    const compile = (msg) => { throw Object.assign(new Error(msg), { compile: `jq: error: ${msg} (Unix shell quoting issues?) at <top-level>, line ${src.split('\n').length}:\n${src}\njq: 1 compile error` }); };
    out.compile = compile;
    while (i < src.length) {
      const rest = src.slice(i);
      let m = /^(?:\s+|#[^\n]*)/.exec(rest);
      if (m) { i += m[0].length; continue; }
      if (rest[0] === '"') {
        const parts = ['']; i++;
        for (;;) {
          if (i >= src.length) unsure('chaîne');
          if (src[i] === '"') { i++; break; }
          if (src[i] === '\\') {
            if (src[i + 1] === '(') { let d = 1; let j = i + 2; while (j < src.length && d) { if (src[j] === '(') d++; else if (src[j] === ')') d--; j++; } if (d) unsure('chaîne'); parts.push(parse(src.slice(i + 2, j - 1)), ''); i = j; continue; }
            const u = /^\\u[0-9a-fA-F]{4}/.exec(src.slice(i)); const raw = u ? u[0] : src.slice(i, i + 2);
            try { parts[parts.length - 1] += JSON.parse(`"${raw}"`); } catch { unsure('échappement'); }
            i += raw.length; continue;
          }
          parts[parts.length - 1] += src[i++];
        }
        out.push({ t: 'str', parts }); continue;
      }
      m = /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(rest);
      if (m) { out.push({ t: 'num', v: parseAll(m[0])[0] }); i += m[0].length; continue; }
      m = /^@\w+/.exec(rest) || /^[A-Za-z_]\w*/.exec(rest);
      if (m) { out.push({ t: m[0][0] === '@' ? 'fmt' : 'id', v: m[0], glued: src[i - 1] === '.' }); i += m[0].length; continue; }
      m = SYM.exec(rest);
      if (!m) unsure('caractère');
      out.push({ t: m[0] }); i += m[0].length;
    }
    return out;
  }
  const PREC = { ',': 2, '//': 3, or: 5, and: 6, '==': 7, '!=': 7, '<': 7, '>': 7, '<=': 7, '>=': 7, '+': 8, '-': 8, '*': 9, '/': 9, '%': 9 };
  function parse(src) {
    const k = lex(src); let i = 0;
    const end = () => k.compile('syntax error, unexpected end of file');
    const is = (t) => k[i] && k[i].t === t;
    const word = (v) => k[i] && k[i].t === 'id' && k[i].v === v;
    const need = (t) => { if (!k[i]) end(); if (k[i].t !== t) unsure(`jq : ${t}`); return k[i++]; };
    function pipe() { const l = expr(2); if (is('|')) { i++; return { k: 'pipe', l, r: pipe() }; } return l; }
    function expr(min) {
      let l = post();
      for (;;) {
        const o = k[i]; if (!o) return l;
        const op = o.t === 'id' ? o.v : o.t;
        if (!(op in PREC) || PREC[op] < min) return l;
        i++;
        const r = expr(op === '//' ? PREC[op] : PREC[op] + 1);
        l = op === ',' ? { k: 'comma', l, r } : { k: 'op', op, l, r };
      }
    }
    function post() {
      let e = term();
      for (;;) {
        if (is('?')) { i++; e = { k: 'try', e }; continue; }
        if (is('.') && k[i + 1] && (k[i + 1].t === 'id' || k[i + 1].t === 'str' || k[i + 1].t === '[')) { i++; if (is('[')) continue; e = { k: 'get', e, by: name() }; continue; }
        if (is('[')) { e = bracket(e); continue; }
        if (word('as')) unsure('variable jq');
        return e;
      }
    }
    const name = () => { const t = k[i++]; return t.t === 'id' ? { k: 'lit', v: t.v } : { k: 'str', parts: t.parts }; };
    function bracket(e) {
      i++;
      if (is(']')) { i++; return { k: 'iter', e }; }
      if (is(':')) { i++; const to = pipe(); need(']'); return { k: 'slice', e, to }; }
      const a = pipe();
      if (is(':')) { i++; if (is(']')) { i++; return { k: 'slice', e, from: a }; } const to = pipe(); need(']'); return { k: 'slice', e, from: a, to }; }
      need(']');
      return { k: 'get', e, by: a };
    }
    function term() {
      const t = k[i];
      if (!t) return end();
      if (t.t === '.') { i++; const n = k[i]; if (n && (n.t === 'str' || (n.t === 'id' && n.glued))) return { k: 'get', e: { k: 'id' }, by: name() }; return { k: 'id' }; }
      if (t.t === '..') { i++; return { k: 'rec' }; }
      if (t.t === 'num') { i++; return { k: 'lit', v: t.v }; }
      if (t.t === 'str') { i++; return { k: 'str', parts: t.parts }; }
      if (t.t === '-') { i++; return { k: 'neg', e: post() }; }
      if (t.t === '(') { i++; const e = pipe(); need(')'); return e; }
      if (t.t === '[') { i++; if (is(']')) { i++; return { k: 'arr' }; } const e = pipe(); need(']'); return { k: 'arr', e }; }
      if (t.t === '{') return object();
      if (t.t === 'fmt') { i++; if (!/^@(tsv|csv|json|text)$/.test(t.v)) unsure(t.v); if (is('str')) unsure('format'); return { k: 'fmt', f: t.v }; }
      if (t.t === 'id') {
        i++;
        if (/^(null|true|false)$/.test(t.v)) return { k: 'lit', v: { null: null, true: true, false: false }[t.v] };
        if (t.v === 'if') { const list = []; let other = { k: 'id' }; do { const c = pipe(); if (!word('then')) unsure('if'); i++; list.push([c, pipe()]); } while (word('elif') && ++i); if (word('else')) { i++; other = pipe(); } if (!word('end')) unsure('if'); i++; return { k: 'if', list, other }; }
        if (/^(reduce|foreach|def|try|label|import|include|limit|input|inputs|env|now|path|paths|del|walk|splits|sub|gsub|capture|match|scan)$/.test(t.v)) unsure(`jq ${t.v}`);
        const args = [];
        if (is('(')) { i++; for (;;) { args.push(pipe()); if (is(';')) { i++; continue; } need(')'); break; } }
        const f = Object.prototype.hasOwnProperty.call(FN, t.v) ? FN[t.v] : null;
        if (!f || !f.n.includes(args.length)) throw Object.assign(new Error('jq'), { compile: `jq: error: ${t.v}/${args.length} is not defined at <top-level>, line 1:\n${src}\njq: 1 compile error` });
        return { k: 'call', f: t.v, args };
      }
      return unsure(`jq : ${t.t}`);
    }
    function object() {
      i++; const list = [];
      if (is('}')) { i++; return { k: 'obj', list }; }
      for (;;) {
        const t = k[i]; if (!t) end();
        let key; let val;
        if (t.t === 'id') { key = { k: 'lit', v: t.v }; i++; } else if (t.t === 'str') { key = { k: 'str', parts: t.parts }; i++; } else if (t.t === '(') { i++; key = pipe(); need(')'); } else unsure('clé');
        if (is(':')) { i++; val = expr(3); while (is('|')) { i++; val = { k: 'pipe', l: val, r: expr(3) }; } } else val = { k: 'get', e: { k: 'id' }, by: key };
        list.push([key, val]);
        if (is(',')) { i++; continue; }
        need('}');
        return { k: 'obj', list };
      }
    }
    if (!k.length) return { k: 'id' };
    const e = pipe();
    if (i < k.length) unsure('jq');
    return e;
  }

  // ---------- Application ----------
  const RANK = ['null', 'boolean', 'number', 'string', 'array', 'object'];
  function cmp(a, b) {
    a = un(a); b = un(b); const x = kind(a); const y = kind(b);
    if (x !== y) return RANK.indexOf(x) - RANK.indexOf(y);
    if (x === 'null') return 0;
    if (x === 'array') { for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = cmp(a[i], b[i]); if (c) return c; } return a.length - b.length; }
    if (x === 'object') { const A = Object.keys(a).sort(); const B = Object.keys(b).sort(); const c = cmp(A, B); if (c) return c; for (const n of A) { const d = cmp(a[n], b[n]); if (d) return d; } return 0; }
    return a < b ? -1 : a > b ? 1 : 0;
  }
  const truth = (x) => x !== null && x !== undefined && x !== false;
  const brief = (v) => { let s = write(v, true); if (new TextEncoder().encode(s).length > 11) s = `${s.slice(0, 11)}...`; return `${kind(v)} (${s})`; };
  function get(v, n) {
    const a = kind(v); const b = kind(n); n = un(n);
    if (a === 'null' && (b === 'string' || b === 'number' || b === 'null')) return null;
    if (a === 'object' && b === 'string') return v[n] === undefined || !Object.prototype.hasOwnProperty.call(v, n) ? null : v[n];
    if (a === 'array' && b === 'number') { const j = Math.floor(n); return v[j < 0 ? v.length + j : j] ?? null; }
    return stop(`Cannot index ${a} with ${b}${b === 'string' ? ` "${n}"` : ''}`);
  }
  const text = (v) => (typeof v === 'string' ? v : write(v, true));
  const math = {
    '+': (a, b) => { const x = kind(a); const y = kind(b); if (x === 'null') return b; if (y === 'null') return a; if (x === y && x === 'number') return un(a) + un(b); if (x === y && x === 'string') return a + b; if (x === y && x === 'array') return [...a, ...b]; if (x === y && x === 'object') return { ...a, ...b }; return stop(`${brief(a)} and ${brief(b)} cannot be added`); },
    '-': (a, b) => { const x = kind(a); const y = kind(b); if (x === 'number' && y === 'number') return un(a) - un(b); if (x === 'array' && y === 'array') return a.filter((v) => !b.some((w) => !cmp(v, w))); return stop(`${brief(a)} and ${brief(b)} cannot be subtracted`); },
    '*': (a, b) => { if (kind(a) === 'number' && kind(b) === 'number') return un(a) * un(b); if (/^(stringnumber|numberstring|objectobject)$/.test(kind(a) + kind(b))) unsure('*'); return stop(`${brief(a)} and ${brief(b)} cannot be multiplied`); },
    '/': (a, b) => { if (kind(a) === 'number' && kind(b) === 'number') { if (!un(b)) return stop(`${brief(a)} and ${brief(b)} cannot be divided because the divisor is zero`); return un(a) / un(b); } if (kind(a) === 'string' && kind(b) === 'string') return a.split(b); return stop(`${brief(a)} and ${brief(b)} cannot be divided`); },
    '%': (a, b) => { if (kind(a) !== 'number' || kind(b) !== 'number' || !Math.trunc(b)) unsure('%'); return Math.trunc(a) % Math.trunc(b); }
  };
  const list = (v) => { const t = kind(v); if (t === 'array') return v; if (t === 'object') return Object.keys(v).map((n) => v[n]); return stop(`Cannot iterate over ${t === 'null' ? 'null (null)' : brief(v)}`); };
  const arr = (v, what) => (kind(v) === 'array' ? v : what === 'iterated over' ? stop(`${brief(v)} and ${brief(v)} cannot be iterated over`) : stop(`${brief(v)} cannot be ${what}, as it is not an array`));
  const need = (v, t, msg) => (kind(v) === t ? v : msg ? stop(msg) : unsure('type'));
  const one = (f) => ({ n: [0], f: (v) => [f(v)] });
  const by = (f, v, what) => arr(list(v) && v, what).map((x) => ({ x, by: run(f, x) }));
  const FN = {
    length: one((v) => { const t = kind(v); if (t === 'null') return 0; if (t === 'number') return Math.abs(v); if (t === 'string') return [...v].length; if (t === 'boolean') return stop(`${brief(v)} has no length`); return Array.isArray(v) ? v.length : Object.keys(v).length; }),
    keys: one((v) => (Array.isArray(v) ? v.map((_, i) => i) : kind(v) === 'object' ? Object.keys(v).sort() : stop(`${brief(v)} has no keys`))),
    values: { n: [0], f: (v) => (v === null ? [] : [v]) },
    not: one((v) => !truth(v)), type: one(kind), empty: { n: [0], f: () => [] },
    tostring: one(text), tojson: one((v) => write(v, true)), fromjson: one((v) => parseAll(need(v, 'string'))[0]),
    tonumber: one((v) => (kind(v) === 'number' ? v : kind(v) === 'string' && v.trim() && !Number.isNaN(Number(v)) ? Number(v) : kind(v) === 'string' ? unsure('tonumber') : stop(`${brief(v)} cannot be parsed as a number`))),
    floor: one((v) => Math.floor(need(v, 'number', `${brief(v)} number required`))), ceil: one((v) => Math.ceil(need(v, 'number', `${brief(v)} number required`))), round: one((v) => Math.round(need(v, 'number', `${brief(v)} number required`))), sqrt: one((v) => Math.sqrt(need(v, 'number', `${brief(v)} number required`))),
    add: { n: [0, 1], f: (v, a) => [(a ? run(a, v) : list(v)).reduce((x, y) => math['+'](x, y), null)] },
    any: { n: [0, 1], f: (v, a) => [list(v).some((x) => (a ? run(a, x).some(truth) : truth(x)))] }, all: { n: [0, 1], f: (v, a) => [list(v).every((x) => (a ? run(a, x).every(truth) : truth(x)))] },
    map: { n: [1], f: (v, a) => [list(v).flatMap((x) => run(a, x))] },
    select: { n: [1], f: (v, a) => run(a, v).filter(truth).map(() => v) },
    first: { n: [0, 1], f: (v, a) => (a ? run(a, v).slice(0, 1) : [get(v, 0)]) }, last: { n: [0, 1], f: (v, a) => (a ? run(a, v).slice(-1) : [get(v, -1)]) },
    range: { n: [1, 2], f: (v, a, b) => run(a, v).flatMap((x) => (b ? run(b, v) : [null]).flatMap((y) => { const [s, e] = b ? [un(x), un(y)] : [0, un(x)]; if (e - s > 10000) unsure('range'); const o = []; for (let n = s; n < e; n++) o.push(n); return o; })) },
    sort: one((v) => arr(v, 'sorted').slice().sort(cmp)), sort_by: { n: [1], f: (v, a) => [by(a, v, 'sorted').sort((x, y) => cmp(x.by, y.by)).map((x) => x.x)] },
    group_by: { n: [1], f: (v, a) => { const o = []; by(a, v, 'grouped').sort((x, y) => cmp(x.by, y.by)).forEach((x) => { const l = o[o.length - 1]; if (l && !cmp(l.by, x.by)) l.g.push(x.x); else o.push({ by: x.by, g: [x.x] }); }); return [o.map((x) => x.g)]; } },
    unique: one((v) => arr(v, 'sorted').slice().sort(cmp).filter((x, i, a) => !i || cmp(x, a[i - 1]))), unique_by: { n: [1], f: (v, a) => [by(a, v, 'grouped').sort((x, y) => cmp(x.by, y.by)).filter((x, i, l) => !i || cmp(x.by, l[i - 1].by)).map((x) => x.x)] },
    min: one((v) => arr(v, 'iterated over').reduce((a, b) => (cmp(b, a) < 0 ? b : a), v[0] ?? null)), max: one((v) => arr(v, 'iterated over').reduce((a, b) => (cmp(b, a) >= 0 ? b : a), v[0] ?? null)),
    min_by: { n: [1], f: (v, a) => [by(a, v, 'iterated over').reduce((x, y) => (!x || cmp(y.by, x.by) < 0 ? y : x), null)?.x ?? null] }, max_by: { n: [1], f: (v, a) => [by(a, v, 'iterated over').reduce((x, y) => (!x || cmp(y.by, x.by) >= 0 ? y : x), null)?.x ?? null] },
    reverse: one((v) => (kind(v) === 'null' ? [] : kind(v) === 'string' ? [...v].reverse().join('') : arr(v, 'reversed').slice().reverse())), flatten: one((v) => arr(v, 'flattened').flat(Infinity)),
    to_entries: one((v) => Array.isArray(v) ? v.map((value, key) => ({ key, value })) : Object.keys(need(v, 'object', `${brief(v)} has no keys`)).map((key) => ({ key, value: v[key] }))), from_entries: one((v) => Object.fromEntries(list(v).map((e) => [text(e.key ?? e.name ?? e.k ?? null), e.value ?? e.v ?? null]))),
    has: { n: [1], f: (v, a) => run(a, v).map((n) => (v === null ? false : kind(v) === 'object' && kind(n) === 'string' ? n in v : kind(v) === 'array' && kind(n) === 'number' ? n >= 0 && n < v.length : stop(`Cannot check whether ${kind(v)} has a ${kind(n)} key`))) },
    contains: { n: [1], f: (v, a) => { const c = (x, y) => { if (kind(x) !== kind(y)) stop(`${brief(x)} and ${brief(y)} cannot have their containment checked`); if (kind(x) === 'string') return x.includes(y); if (kind(x) === 'array') return y.every((q) => x.some((p) => kind(p) === kind(q) && c(p, q))); if (kind(x) === 'object') return Object.keys(y).every((n) => n in x && c(x[n], y[n])); return !cmp(x, y); }; return run(a, v).map((y) => c(v, y)); } },
    startswith: { n: [1], f: (v, a) => run(a, v).map((s) => (kind(v) === 'string' && kind(s) === 'string' ? v.startsWith(s) : stop('startswith() requires string inputs'))) }, endswith: { n: [1], f: (v, a) => run(a, v).map((s) => (kind(v) === 'string' && kind(s) === 'string' ? v.endsWith(s) : stop('endswith() requires string inputs'))) },
    ltrimstr: { n: [1], f: (v, a) => run(a, v).map((s) => (kind(v) === 'string' && kind(s) === 'string' && v.startsWith(s) ? v.slice(s.length) : v)) }, rtrimstr: { n: [1], f: (v, a) => run(a, v).map((s) => (s && kind(v) === 'string' && kind(s) === 'string' && v.endsWith(s) ? v.slice(0, -s.length) : v)) },
    test: { n: [1], f: (v, a) => run(a, v).map((r) => { if (kind(v) !== 'string') stop(`${brief(v)} cannot be matched, as it is not a string`); if (/\(\?|\\[^.dwsDWS|+*()/[\]-]/.test(r)) unsure('regex'); try { return new RegExp(r).test(v); } catch { return unsure('regex'); } }) },
    split: { n: [1], f: (v, a) => run(a, v).map((s) => (kind(v) === 'string' && kind(s) === 'string' ? (v === '' ? [] : v.split(s)) : stop('split input and separator must be strings'))) },
    join: { n: [1], f: (v, a) => run(a, v).map((s) => list(v).map((x) => (x === null ? '' : /number|boolean|string/.test(kind(x)) ? text(x) : stop(`${brief(s)} and ${brief(x)} cannot be added`))).join(s)) },
    ascii_downcase: one((v) => need(v, 'string', 'explode input must be a string').replace(/[A-Z]/g, (c) => c.toLowerCase())), ascii_upcase: one((v) => need(v, 'string', 'explode input must be a string').replace(/[a-z]/g, (c) => c.toUpperCase())),
    todate: one((v) => (kind(v) === 'number' && Number.isInteger(un(v)) ? new Date(un(v) * 1000).toISOString().replace('.000', '') : unsure('todate'))),
    recurse: { n: [0], f: (v) => run({ k: 'rec' }, v) }
  };
  [['numbers', 'number'], ['strings', 'string'], ['booleans', 'boolean'], ['nulls', 'null'], ['arrays', 'array'], ['objects', 'object']].forEach(([n, t]) => { FN[n] = { n: [0], f: (v) => (kind(v) === t ? [v] : []) }; });
  // Au fil de l'eau : ce qui est calculé avant une erreur est affiché, comme le vrai jq
  function* flow(e, v) {
    if (e.k === 'pipe') { for (const x of flow(e.l, v)) yield* flow(e.r, x); } else if (e.k === 'comma') { yield* flow(e.l, v); yield* flow(e.r, v); } else if (e.k === 'iter') { for (const x of flow(e.e, v)) yield* list(x); } else yield* run(e, v);
  }
  function run(e, v) {
    if (e.k === 'id') return [v];
    if (e.k === 'lit') return [e.v];
    if (e.k === 'str') return e.parts.reduce((acc, p) => (typeof p === 'string' ? acc.map((s) => s + p) : run(p, v).flatMap((x) => acc.map((s) => s + text(x)))), ['']);
    if (e.k === 'pipe') return run(e.l, v).flatMap((x) => run(e.r, x));
    if (e.k === 'comma') return [...run(e.l, v), ...run(e.r, v)];
    if (e.k === 'get') return run(e.e, v).flatMap((x) => run(e.by, v).map((n) => get(x, n)));
    if (e.k === 'iter') return run(e.e, v).flatMap(list);
    if (e.k === 'slice') return run(e.e, v).map((x) => { if (x === null) return null; if (!Array.isArray(x) && typeof x !== 'string') return stop(`Cannot index ${kind(x)} with object`); const [a, b] = [e.from, e.to].map((n) => (n ? un(run(n, v)[0]) : undefined)); return x.slice(a === undefined ? 0 : Math.floor(a), b === undefined ? undefined : Math.ceil(b)); });
    if (e.k === 'try') { try { return run(e.e, v); } catch (x) { if (x.jq) return []; throw x; } }
    if (e.k === 'arr') return [e.e ? run(e.e, v) : []];
    if (e.k === 'neg') return run(e.e, v).map((x) => (kind(x) === 'number' ? -un(x) : stop(`${brief(x)} cannot be negated`)));
    if (e.k === 'rec') { const o = []; const go = (x) => { o.push(x); if (x && typeof x === 'object' && !(x instanceof Number)) list(x).forEach(go); }; go(v); return o; }
    if (e.k === 'obj') return e.list.reduce((acc, [k, x]) => run(k, v).flatMap((n) => { if (kind(n) !== 'string') stop(`Object keys must be strings`); return run(x, v).flatMap((y) => acc.map((o) => ({ ...o, [n]: y }))); }), [{}]);
    if (e.k === 'if') { for (const [c, t] of e.list) { const r = run(c, v); if (r.length !== 1) unsure('if'); if (truth(r[0])) return run(t, v); } return run(e.other, v); }
    if (e.k === 'fmt') {
      if (e.f === '@json') return [write(v, true)];
      if (e.f === '@text') return [text(v)];
      const name = e.f.slice(1);
      if (!Array.isArray(v)) return stop(`${brief(v)} cannot be ${name}-formatted, only array`);
      return [v.map((x) => { const t = kind(x); if (t === 'null') return ''; if (t === 'object' || t === 'array') return stop(`${brief(x)} is not valid in a ${name} row`); if (t !== 'string') return text(x); return name === 'tsv' ? x.replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n').replace(/\r/g, '\\r') : `"${x.replace(/"/g, '""')}"`; }).join(name === 'tsv' ? '\t' : ',')];
    }
    if (e.k === 'call') return FN[e.f].f(v, ...e.args);
    if (e.op === '//') { const l = run(e.l, v).filter(truth); return l.length ? l : run(e.r, v); }
    if (e.op === 'and' || e.op === 'or') return run(e.l, v).flatMap((a) => (e.op === 'and' ? !truth(a) : truth(a)) ? [e.op === 'or'] : run(e.r, v).map(truth));
    return run(e.r, v).flatMap((b) => run(e.l, v).map((a) => {
      if (math[e.op]) return math[e.op](a, b);
      const c = cmp(a, b);
      return { '==': !c, '!=': !!c, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[e.op];
    }));
  }

  // jq <filtre> sur un texte : { out: lignes, err: lignes d'erreur, code }
  function apply(filter, input, { raw = false, compact = false, file = '<stdin>', exit = false } = {}) {
    let tree;
    try { tree = parse(filter); } catch (e) { if (e.compile) return { out: [], err: e.compile.split('\n'), code: 3 }; throw e; }
    let docs; let broken = null;
    try { docs = parseAll(input); } catch (e) { if (!e.json) throw e; docs = e.out; broken = e.json; }
    const out = []; const err = []; let code = 0; let last;
    docs.forEach((d) => {
      try { for (const x of flow(tree, d)) { last = x; out.push(...(raw && typeof x === 'string' ? x : write(x, compact)).split('\n')); } } catch (e) {
        if (!e.jq) throw e;
        if (docs.length > 1) unsure('ligne de l’erreur');
        err.push(`jq: error (at ${file}:${input.split('\n').length - 1}): ${e.jq}`); code = 5;
      }
    });
    if (broken) { err.push(`jq: parse error: ${broken}`); code = 5; }
    if (exit && !code) code = docs.length && last !== undefined ? (truth(last) ? 0 : 1) : 4;
    return { out, err, code };
  }
  return { apply, parse, run, parseAll, write };
})();
