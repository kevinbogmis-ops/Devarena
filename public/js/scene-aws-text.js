// ==========================================================================
// DEVARENA - SCÈNE VIVANTE AWS : LIRE ET FILTRER DES RÉPONSES
// Le petit langage de `--query` (JMESPath), celui de `jq`, l'écriture abrégée des options (Key=a,Value=b)
// et les trois formats de sortie de l'AWS CLI. Tout est écrit à la main : la page interdit `eval`.
// Une clé absente de la réponse simulée lève `Unsure` : mieux vaut se taire que répondre « None » à tort.
// Dans une réponse, une clé qui vaut null est une clé que le vrai AWS ne renvoie pas.
// ==========================================================================

const AwsText = (() => {
  class Unsure extends Error {}
  const unsure = w => { throw new Unsure(w); };
  // Un nombre à virgule : le CLI l'écrit toujours avec sa décimale
  class Real { constructor(v) { this.v = v; } text() { return Number.isInteger(this.v) ? this.v + '.0' : String(this.v); } toJSON() { return this.v; } valueOf() { return this.v; } }
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Real);
  const falsy = v => v === null || v === undefined || v === false || v === '' || Array.isArray(v) && !v.length || isObj(v) && !Object.keys(v).length;

  // --- JMESPath ---
  const POWER = { '|': 1, '||': 2, '&&': 3, '==': 5, '!=': 5, '<': 5, '>': 5, '<=': 5, '>=': 5, '[]': 9, '*': 20, '[?': 21, '.': 40, '!': 45, '{': 50, '[': 55, '(': 60 };
  function tokens(src) {
    const re = /\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*)`|([A-Za-z_]\w*)|(-?\d+)|(\[\?|\[\]|\|\||&&|==|!=|<=|>=|[[\]{}().,:|&@*<>!]))/y, out = [];
    while (re.lastIndex < src.trimEnd().length) {
      const at = re.lastIndex, m = re.exec(src);
      if (!m) unsure('--query illisible à partir de ' + src.slice(at));
      out.push(m[1] !== undefined ? { k: 'id', v: m[1] } : m[2] !== undefined ? { k: 'lit', v: m[2] } : m[3] !== undefined ? { k: 'lit', v: JSON.parse(m[3]) } : m[4] ? { k: 'id', v: m[4] } : m[5] ? { k: 'num', v: Number(m[5]) } : { k: m[6] });
    }
    return out;
  }
  const ME = { t: 'me' };
  function parse(src) {
    const T = tokens(src); let i = 0;
    const k = () => (T[i] ? T[i].k : 'eof'), power = () => POWER[k()] || 0, eat = x => { if (k() !== x) unsure('--query : ' + src); return T[i++]; };
    function expr(p) { let l = head(); while (p < power()) l = next(l); return l; }
    function after(p) { // la suite d'une projection
      if (power() < 10) return ME;
      if (k() === '.') { i++; return dot(p); }
      return expr(p);
    }
    function dot(p) { if (k() === '[') { i++; return many(); } return expr(p); }
    function many() { const list = [expr(0)]; while (k() === ',') { i++; list.push(expr(0)); } eat(']'); return { t: 'list', list }; }
    function bracket(l) { // après « [ »
      if (k() === '*') { i++; eat(']'); return { t: 'proj', l, r: after(20) }; }
      const part = [null, null, null]; let n = 0, slice = false;
      while (k() !== ']') { if (k() === ':') { n++; slice = true; i++; } else part[n] = eat('num').v; }
      eat(']');
      return slice ? { t: 'proj', l: { t: 'slice', l, part }, r: after(20) } : { t: 'index', l, i: part[0] };
    }
    function where(l) { const c = expr(0); eat(']'); return { t: 'filter', l, c, r: k() === '[]' ? ME : after(21) }; }
    function head() {
      const x = T[i++] || { k: 'eof' };
      if (x.k === 'id' && k() === '(') { i++; const a = []; while (k() !== ')') { a.push(expr(0)); if (k() === ',') i++; } eat(')'); return { t: 'fn', n: x.v, a }; }
      if (x.k === 'id') return { t: 'field', n: x.v };
      if (x.k === 'lit') return { t: 'lit', v: x.v };
      if (x.k === '@') return ME;
      if (x.k === '&') return { t: 'ref', e: expr(0) };
      if (x.k === '!') return { t: 'not', e: expr(45) };
      if (x.k === '*') return { t: 'values', l: ME, r: after(20) };
      if (x.k === '[]') return { t: 'proj', l: { t: 'flat', l: ME }, r: after(9) };
      if (x.k === '[?') return where(ME);
      if (x.k === '(') { const e = expr(0); eat(')'); return e; }
      if (x.k === '{') { const o = []; while (k() !== '}') { const n = eat('id').v; eat(':'); o.push([n, expr(0)]); if (k() === ',') i++; } i++; return { t: 'hash', o }; }
      if (x.k === '[') return ['num', ':', '*'].includes(k()) ? bracket(ME) : many();
      return unsure('--query : ' + src);
    }
    function next(l) {
      const x = T[i++].k;
      if (x === '.') { if (k() === '*') { i++; return { t: 'values', l, r: after(20) }; } return { t: 'sub', l, r: dot(40) }; }
      if (x === '|' || x === '||' || x === '&&') return { t: x, l, r: expr(POWER[x]) };
      if (/[=<>!]/.test(x)) return { t: 'cmp', op: x, l, r: expr(5) };
      if (x === '[]') return { t: 'proj', l: { t: 'flat', l }, r: after(9) };
      if (x === '[?') return where(l);
      if (x === '[') return bracket(l);
      return unsure('--query : ' + src);
    }
    const e = expr(0);
    if (k() !== 'eof') unsure('--query : ' + src);
    return e;
  }
  const FN = {
    length: ([a]) => (typeof a === 'string' ? a.length : Array.isArray(a) ? a.length : Object.keys(a).length),
    contains: ([a, b]) => (a || []).includes(b), starts_with: ([a, b]) => a.startsWith(b), ends_with: ([a, b]) => a.endsWith(b),
    join: ([s, a]) => a.join(s), sort: ([a]) => [...a].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)), reverse: ([a]) => [...a].reverse(), keys: ([a]) => Object.keys(a),
    to_number: ([a]) => Number(a), sum: ([a]) => a.reduce((x, y) => x + y, 0), to_string: ([a]) => (typeof a === 'string' ? a : JSON.stringify(a)),
    sort_by: ([a, f]) => [...a].sort((x, y) => (f(x) < f(y) ? -1 : f(x) > f(y) ? 1 : 0)), max_by: ([a, f]) => a.reduce((x, y) => (f(y) > f(x) ? y : x), a[0])
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function find(e, v) {
    const keep = a => a.filter(x => x !== null && x !== undefined);
    switch (e.t) {
      case 'me': return v;
      case 'lit': return e.v;
      case 'field':
        if (!isObj(v)) return null;
        if (!(e.n in v) && /^[A-Z]/.test(e.n)) unsure(`champ ${e.n} non simulé`);
        return v[e.n] === undefined ? null : v[e.n];
      case 'sub': { const l = find(e.l, v); return l === null ? null : find(e.r, l); }
      case 'index': { const l = find(e.l, v); return Array.isArray(l) ? l.at(e.i) ?? null : null; }
      case 'slice': { const l = find(e.l, v); return Array.isArray(l) ? l.slice(e.part[0] ?? 0, e.part[1] ?? undefined) : null; }
      case 'flat': { const l = find(e.l, v); return Array.isArray(l) ? l.flatMap(x => (Array.isArray(x) ? x : [x])) : null; }
      case 'proj': { const l = find(e.l, v); return Array.isArray(l) ? keep(l.map(x => find(e.r, x))) : null; }
      case 'values': { const l = find(e.l, v); return isObj(l) ? keep(Object.values(l).map(x => find(e.r, x))) : null; }
      case 'filter': { const l = find(e.l, v); return Array.isArray(l) ? keep(l.filter(x => !falsy(find(e.c, x))).map(x => find(e.r, x))) : null; }
      case 'list': return v === null ? null : e.list.map(x => find(x, v));
      case 'hash': return v === null ? null : Object.fromEntries(e.o.map(([n, x]) => [n, find(x, v)]));
      case '|': return find(e.r, find(e.l, v));
      case '||': { const l = find(e.l, v); return falsy(l) ? find(e.r, v) : l; }
      case '&&': { const l = find(e.l, v); return falsy(l) ? l : find(e.r, v); }
      case 'not': return falsy(find(e.e, v));
      case 'cmp': { const a = find(e.l, v), b = find(e.r, v); return e.op === '==' ? same(a, b) : e.op === '!=' ? !same(a, b) : typeof a !== 'number' || typeof b !== 'number' ? null : e.op === '<' ? a < b : e.op === '>' ? a > b : e.op === '<=' ? a <= b : a >= b; }
      case 'fn': if (!FN[e.n]) unsure('fonction ' + e.n); return FN[e.n](e.a.map(x => (x.t === 'ref' ? y => find(x.e, y) : find(x, v))));
      default: return unsure('--query');
    }
  }
  const query = (src, v) => find(parse(src), v);

  // --- jq : chemins, tubes, objets, select ---
  function jq(src, input) {
    const T = src.match(/"(?:[^"\\]|\\.)*"|\.\[|\.[A-Za-z_]\w*|==|!=|[A-Za-z_]\w*|\d+|[.[\]{}(),|:]/g) || []; let i = 0;
    const eat = x => { if (T[i++] !== x) unsure('filtre jq ' + src); };
    const pipe = () => { let l = comma(); while (T[i] === '|') { i++; const a = l, b = comma(); l = v => a(v).flatMap(b); } return l; };
    const comma = () => { let l = test(); while (T[i] === ',') { i++; const a = l, b = test(); l = v => [...a(v), ...b(v)]; } return l; };
    const test = () => { const l = term(); if (T[i] !== '==' && T[i] !== '!=') return l; const op = T[i++], r = term(); return v => [same(l(v)[0], r(v)[0]) === (op === '==')]; };
    const get = (v, n) => (v === null || v === undefined ? null : v[n] === undefined ? null : v[n]);
    function term() {
      const x = T[i++]; let f;
      if (x === '.') f = v => [v];
      else if (x === '.[') { i--; T[i] = '['; f = v => [v]; }
      else if (/^\.\w/.test(x)) f = v => [get(v, x.slice(1))];
      else if (/^"/.test(x)) { const s = JSON.parse(x); if (/\\\(/.test(x)) unsure('jq'); f = () => [s]; }
      else if (/^\d/.test(x)) f = () => [Number(x)];
      else if (x === '(') { f = pipe(); eat(')'); }
      else if (x === '[') { const e = pipe(); eat(']'); f = v => [e(v)]; }
      else if (x === '{') {
        const o = [];
        while (T[i] !== '}') { const n = T[i++].replace(/^"|"$/g, ''); if (T[i] === ':') { i++; o.push([n, term()]); } else o.push([n, v => [get(v, n)]]); if (T[i] === ',') i++; }
        i++; f = v => [Object.fromEntries(o.map(([n, e]) => [n, e(v)[0]]))];
      } else if (x === 'length') f = v => [v === null ? 0 : FN.length([v])];
      else if (x === 'keys') f = v => [Object.keys(v).sort()];
      else if (x === 'fromjson') f = v => [JSON.parse(v)];
      else if (x === 'select' || x === 'map') { eat('('); const e = pipe(); eat(')'); f = x === 'select' ? v => (e(v)[0] ? [v] : []) : v => [v.flatMap(e)]; }
      else unsure('filtre jq ' + src);
      for (;;) {
        const a = f, y = T[i];
        if (/^\.\w/.test(y || '')) { i++; f = v => a(v).map(w => get(w, y.slice(1))); }
        else if (y === '[' || y === '.[') {
          i++;
          if (T[i] === ']') { i++; f = v => a(v).flatMap(w => (w === null ? unsure('jq : null') : Object.values(w))); } else { const n = /^"/.test(T[i]) ? JSON.parse(T[i]) : Number(T[i]); i++; eat(']'); f = v => a(v).map(w => get(w, n)); }
        } else return f;
      }
    }
    const f = pipe();
    if (i < T.length) unsure('filtre jq ' + src);
    return f(input);
  }

  // --- L'écriture abrégée : Key=a,Value=b  A=[{B=c},{B=d}]  Name=n,Values=x,y ---
  function short(s) {
    let i = 0;
    const word = stop => { let w = ''; if (s[i] === '"' || s[i] === '\'') { const q = s[i++]; while (i < s.length && s[i] !== q) w += s[i++]; i++; return w; } while (i < s.length && !stop.includes(s[i])) w += s[i++]; return w; };
    function value(inside) {
      if (s[i] === '[') { const a = []; i++; while (s[i] !== ']') { if (i > s.length) unsure('option abrégée'); a.push(value(']')); if (s[i] === ',') i++; } i++; return a; }
      if (s[i] === '{') { i++; const o = pairs('}'); i++; return o; }
      return word(',' + inside);
    }
    function pairs(end) {
      const o = {};
      while (i < s.length && s[i] !== end) {
        const n = word('=' + end); i++;
        let v = value(end);
        while (s[i] === ',' && !/^,\s*[\w:.-]+=/.test(s.slice(i)) && i + 1 < s.length) { i++; v = [].concat(v, value(end)); }
        o[n.trim()] = n.trim() === 'Values' ? [].concat(v) : v;
        if (s[i] === ',') i++;
      }
      return o;
    }
    return pairs('');
  }

  // --- Les formats de sortie ---
  const strip = v => (Array.isArray(v) ? v.map(strip) : isObj(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined).map(([k, x]) => [k, strip(x)])) : v);
  const num = v => (v instanceof Real ? v.text() : String(v));
  function json(v, pad = 4, gap = '') {
    if (v instanceof Real) return v.text();
    if (Array.isArray(v)) return v.length ? '[\n' + v.map(x => gap + ' '.repeat(pad) + json(x, pad, gap + ' '.repeat(pad))).join(',\n') + '\n' + gap + ']' : '[]';
    if (isObj(v)) { const k = Object.keys(v); return k.length ? '{\n' + k.map(n => `${gap}${' '.repeat(pad)}${JSON.stringify(n)}: ${json(v[n], pad, gap + ' '.repeat(pad))}`).join(',\n') + '\n' + gap + '}' : '{}'; }
    return JSON.stringify(v === undefined ? null : v);
  }
  const py = v => (v === true ? 'True' : v === false ? 'False' : v === null || v === undefined ? 'None' : num(v));
  const leaf = v => v === null || typeof v !== 'object' || v instanceof Real;
  function text(v) {
    const out = [];
    const line = a => out.push(a.join('\t'));
    function put(x, id, keys) { if (leaf(x)) out.push(py(x)); else if (Array.isArray(x)) list(x, id); else dict(x, id, keys); }
    function scalars(a, id) { if (id) a.forEach(x => line([id.toUpperCase(), py(x)])); else line(a.map(py)); }
    function list(a, id) {
      if (!a.length) return;
      if (a.some(isObj)) { const keys = [...new Set(a.flatMap(x => Object.keys(x).filter(k => leaf(x[k]))))]; a.forEach(x => put(x, id, keys)); } else if (a.some(Array.isArray)) { const s = a.filter(leaf); if (s.length) scalars(s, id); a.filter(x => !leaf(x)).forEach(x => put(x, id)); } else scalars(a, id);
    }
    function dict(o, id, keys) {
      const names = Object.keys(o).sort(), s = keys ? [...keys].sort().map(k => (k in o ? py(o[k]) : '')) : names.filter(k => leaf(o[k])).map(k => py(o[k]));
      if (s.length) line(id ? [id.toUpperCase(), ...s] : s);
      names.filter(k => (keys ? !keys.includes(k) : !leaf(o[k]))).forEach(k => put(o[k], k));
    }
    put(v);
    return out.join('\n') + (out.length ? '\n' : '');
  }
  // Un tableau simple : des valeurs seules, ou des lignes de même longueur
  function table(v, title) {
    if (!Array.isArray(v) || !v.length || !v.every(x => leaf(x) || Array.isArray(x) && x.every(leaf))) unsure('--output table sur cette forme');
    const rows = v.every(leaf) ? v.map(x => [py(x)]) : v.map(r => r.map(py)), n = rows[0].length;
    if (rows.some(r => r.length !== n)) unsure('tableau irrégulier');
    const w = Array.from({ length: n }, (_, i) => Math.max(...rows.map(r => r[i].length)) + 4), total = () => w.reduce((a, b) => a + b, 0) + n - 1;
    for (let i = 0; total() < title.length + 4; i = (i + 1) % n) w[i]++;
    const mid = (s, l) => { const a = Math.floor((l - s.length) / 2); return ' '.repeat(a) + s + ' '.repeat(l - s.length - a); };
    const bar = '+' + w.map(x => '-'.repeat(x)).join('+') + '+';
    return ['-'.repeat(total() + 2), '|' + mid(title, total()) + '|', bar, ...rows.map(r => '|' + r.map((c, i) => '  ' + c.padEnd(w[i] - 2)).join('|') + '|'), bar].join('\n') + '\n';
  }
  function show(v, format, title) {
    if (format === 'text') return text(v);
    if (format === 'table') return table(v, title);
    if (format !== 'json') unsure('format ' + format);
    return isObj(v) && !Object.keys(v).length ? '' : json(v) + '\n';
  }
  return { Unsure, unsure, query, jq, short, show, strip, json, Real, isObj };
})();
