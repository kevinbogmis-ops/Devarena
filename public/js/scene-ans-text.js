// ==========================================================================
// DEVARENA - LIRE UN PLAYBOOK (scènes vivantes Ansible)
// Un lecteur YAML et un évaluateur Jinja2, réduits à ce que les leçons utilisent. Rien n'est exécuté (pas d'eval).
// Le lecteur garde la position de chaque clé : les erreurs montrent la bonne ligne, et la scène peut l'éclairer.
//   parse(texte)            → valeur JS ; where(objet) → { line, col, keys: { clé: { line, col, vline, vcol } } }
//   render(texte, ctx)      → valeur (native si le texte n'est qu'une expression) ; ctx.get(nom) rend une variable
//   test(expression, ctx)   → vrai ou faux (when, until, changed_when...)
// Ce qui n'est pas connu lève `Unsure` : la page garde alors la vraie sortie, et ne propose pas l'essai.
// ==========================================================================

const AnsText = (() => {
  class Unsure extends Error {}
  class Fail extends Error { constructor(msg, at) { super(msg); this.at = at; } }        // une erreur que le vrai Ansible signalerait
  const unsure = m => { throw new Unsure(m); };
  const POS = new WeakMap(), where = o => POS.get(o);

  // --- YAML ---
  const QUOTES = 'YAML parsing failed: This may be an issue with missing quotes around a template block.';
  const COLON = 'YAML parsing failed: Colons in unquoted values must be followed by a non-space character.';
  const ESC = { n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/', 0: '\0' };
  function scalar(t) {
    if (t === '' || t === '~' || t === 'null') return null;
    if (/^(true|True|yes|on)$/.test(t)) return true;
    if (/^(false|False|no|off)$/.test(t)) return false;
    if (/^[-+]?(0|[1-9]\d*)$/.test(t)) return Number(t);
    if (/^0\d+$/.test(t) || /^[-+]?\d+\.\d+$/.test(t)) unsure('nombre ' + t);
    return t;
  }
  // Une valeur sur une ligne : texte entre guillemets, liste [ ], table { }
  function inline(t, at) {
    let i = 0;
    const ws = () => { while (t[i] === ' ') i++; };
    function str(q) {
      let s = '';
      for (i++; i < t.length; i++) {
        if (q === '"' && t[i] === '\\') s += ESC[t[++i]] ?? unsure('échappement');
        else if (t[i] === q) { if (q === '\'' && t[i + 1] === q) { s += q; i++; } else { i++; return s; } } else s += t[i];
      }
      return unsure('guillemets');
    }
    function value(stop) {
      ws();
      if (t[i] === '"' || t[i] === '\'') return str(t[i]);
      if (t[i] === '[') { const a = []; i++; for (ws(); t[i] !== ']'; ws()) { a.push(value(',]')); ws(); if (t[i] === ',') i++; else if (t[i] !== ']') unsure('liste'); } i++; return a; }
      if (t[i] === '{') {
        if (t[i + 1] === '{') throw new Fail(QUOTES, at);
        const o = {};
        i++;
        for (ws(); t[i] !== '}'; ws()) { const k = value(':'); ws(); if (t[i] !== ':') unsure('table'); i++; o[k] = value(',}'); ws(); if (t[i] === ',') i++; else if (t[i] !== '}') unsure('table'); }
        i++;
        return o;
      }
      const s = i;
      while (i < t.length && !(stop && stop.includes(t[i]))) i++;
      return scalar(t.slice(s, i).trim());
    }
    const v = value('');
    ws();
    if (i < t.length && t[i] !== '#') unsure('fin de ligne');
    return v;
  }
  const KEY = /^("[^"]*"|'[^']*'|[^\s#"'[{][^#]*?):(?=\s|$)\s*/;
  const comment = t => { let q = ''; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === q && t[i - 1] !== '\\') q = ''; } else if (c === '"' || c === '\'' && !/\w/.test(t[i - 1] || ' ')) q = c; else if (c === '#' && (!i || t[i - 1] === ' ')) return t.slice(0, i).trimEnd(); } return t.trimEnd(); };
  function parse(text) {
    const src = text.split('\n'), L = [];
    src.forEach((s, n) => { const t = comment(s); if (t.trim() && !/^---/.test(t)) L.push({ n: n + 1, ind: t.length - t.trimStart().length, t: t.trim() }); });
    let p = 0;
    function block(ind) {
      const l = L[p];
      return /^-(\s|$)/.test(l.t) ? seq(ind) : KEY.test(l.t) ? map(ind) : (p++, inline(l.t, { line: l.n, col: l.ind + 1 }));
    }
    function seq(ind) {
      const a = [];
      while (p < L.length && L[p].ind === ind && /^-(\s|$)/.test(L[p].t)) {
        const l = L[p], rest = l.t.slice(1), lead = rest.length - rest.trimStart().length + 1;
        if (!rest.trim()) { p++; a.push(p < L.length && L[p].ind > ind ? block(L[p].ind) : null); continue; }
        L[p] = { n: l.n, ind: ind + lead, t: rest.trim() };
        a.push(block(ind + lead));
      }
      if (p < L.length && L[p].ind > ind) unsure('retrait');
      return a;
    }
    function map(ind) {
      const o = {}, pos = { line: L[p].n, col: L[p].ind + 1, keys: {} };
      POS.set(o, pos);
      while (p < L.length && L[p].ind === ind && !/^-(\s|$)/.test(L[p].t)) {
        const l = L[p], m = KEY.exec(l.t);
        if (!m) unsure('clé attendue');
        const k = m[1].replace(/^(["'])(.*)\1$/, '$2'), rest = l.t.slice(m[0].length), at = { line: l.n, col: ind + 1, vline: l.n, vcol: ind + m[0].length + 1 };
        pos.keys[k] = at;
        p++;
        if (/^[|>]-?$/.test(rest)) {
          let j = l.n, raw = [];
          while (j < src.length && (!src[j].trim() || src[j].length - src[j].trimStart().length > ind)) raw.push(src[j++]);
          while (raw.length && !raw[raw.length - 1].trim()) raw.pop();
          const cut = Math.min(...raw.filter(x => x.trim()).map(x => x.length - x.trimStart().length));
          raw = raw.map(x => x.slice(cut));
          o[k] = raw.join(rest[0] === '|' ? '\n' : ' ') + (rest[1] === '-' ? '' : '\n');
          while (p < L.length && L[p].n <= j) p++;
        } else if (rest) {
          if (!/^["'[{]/.test(rest) && /:\s/.test(rest) || p < L.length && L[p].ind > ind && KEY.test(L[p].t) && !/^["'[{]/.test(rest)) throw new Fail(COLON, { line: l.n, col: ind + m[0].length + rest.indexOf(':') + 1 });
          o[k] = inline(rest, { line: l.n, col: at.vcol });
        } else if (p < L.length && (L[p].ind > ind || L[p].ind === ind && /^-(\s|$)/.test(L[p].t))) { at.vline = L[p].n; at.vcol = L[p].ind + 1; o[k] = block(L[p].ind); } else o[k] = null;
      }
      if (p < L.length && L[p].ind > ind) {
        const l = L[p], c = l.t.lastIndexOf(':');
        if (c === l.t.length - 1) throw new Fail(COLON, { line: l.n, col: l.ind + c + 1 });
        unsure('retrait');
      }
      return o;
    }
    if (!L.length) return null;
    const v = block(L[0].ind);
    if (p < L.length) {
      const l = L[p], c = l.t.lastIndexOf(':');
      if (c === l.t.length - 1 && l.ind) throw new Fail(COLON, { line: l.n, col: l.ind + c + 1 });
      unsure('YAML');
    }
    return v;
  }

  // --- Écriture à la façon de Python et de JSON ---
  const py = v => (v === null || v === undefined ? 'None' : v === true ? 'True' : v === false ? 'False' : typeof v === 'number' ? String(v)
    : typeof v === 'string' ? (v.includes('\'') && !v.includes('"') ? `"${v}"` : `'${v.replace(/\\/g, '\\\\').replace(/'/g, '\\\'').replace(/\n/g, '\\n')}'`)
      : Array.isArray(v) ? `[${v.map(py).join(', ')}]` : `{${Object.entries(v).map(([k, x]) => `${py(k)}: ${py(x)}`).join(', ')}}`);
  const text = v => (typeof v === 'string' ? v : py(v));
  function json(v, ind) { // comme json.dumps(sort_keys=True) ; ind : retrait, ou undefined pour tout écrire sur une ligne
    if (v === null || v === undefined) return 'null';
    if (typeof v !== 'object') return JSON.stringify(v);
    const list = Array.isArray(v), e = list ? v.map(x => json(x, ind)) : Object.keys(v).sort().map(k => `${JSON.stringify(k)}: ${json(v[k], ind)}`), [a, b] = list ? '[]' : '{}';
    if (!e.length) return a + b;
    return ind === undefined ? a + e.join(', ') + b : `${a}\n${e.join(',\n').split('\n').map(l => ' '.repeat(ind) + l).join('\n')}\n${b}`;
  }

  // --- Jinja2 : les expressions ---
  const NONE = { undef: true };
  const undef = msg => ({ undef: true, msg });
  const isU = v => !!v && typeof v === 'object' && v.undef === true;
  const need = v => { if (isU(v)) throw new Fail(v.msg); return v; };
  const TOK = /\s*(?:(\d+(?:\.\d+)?)|('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|([A-Za-z_]\w*)|(==|!=|<=|>=|\/\/|\*\*|[-+*/%~<>()[\]{},.:|=]))/y;
  function tokens(s) {
    const out = [];
    TOK.lastIndex = 0;
    while (TOK.lastIndex < s.length) {
      if (!s.slice(TOK.lastIndex).trim()) break;
      const m = TOK.exec(s) || unsure('expression ' + s);
      out.push(m[1] ? { t: 'num', v: m[1].includes('.') ? unsure('décimal') : Number(m[1]) } : m[2] ? { t: 'str', v: m[2].slice(1, -1).replace(/\\(.)/g, (x, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c === '\'' || c === '"' || c === '\\' ? c : x)) } : m[3] ? { t: 'id', v: m[3] } : { t: 'op', v: m[4] });
    }
    return out;
  }
  const truthy = v => !(v === false || v === null || v === 0 || v === '' || Array.isArray(v) && !v.length || typeof v === 'object' && v && !Array.isArray(v) && !Object.keys(v).length);
  const same = (a, b) => json(a) === json(b);
  const re = s => { try { return new RegExp(s); } catch (e) { return unsure('motif'); } };
  const list = v => (Array.isArray(v) ? v : typeof v === 'string' ? [...v] : v && typeof v === 'object' ? Object.keys(v) : unsure('liste attendue'));
  const cmp = (a, b) => (typeof a === typeof b ? a < b ? -1 : a > b ? 1 : 0 : unsure('comparaison'));
  const TESTS = { match: (v, p) => re('^(?:' + p + ')').test(text(v)), search: (v, p) => re(p).test(text(v)), equalto: same, even: v => v % 2 === 0, odd: v => v % 2 !== 0 };
  const FILTERS = {
    default: (v, d = '', all) => (isU(v) || all && !truthy(v) ? d : v),
    join: (v, s = '') => list(v).map(text).join(s), upper: v => text(v).toUpperCase(), lower: v => text(v).toLowerCase(), capitalize: v => { const s = text(v); return s.slice(0, 1).toUpperCase() + s.slice(1).toLowerCase(); },
    length: v => list(v).length, count: v => list(v).length, string: text, list, trim: v => text(v).trim(),
    int: (v, d = 0) => (typeof v === 'number' ? Math.trunc(v) : v === true ? 1 : v === false ? 0 : /^\s*[-+]?\d+\s*$/.test(v) ? Number(v) : /^\s*[-+]?\d+\.\d+\s*$/.test(v) ? Math.trunc(Number(v)) : d),
    first: v => list(v)[0], last: v => list(v)[list(v).length - 1], reverse: v => (typeof v === 'string' ? [...v].reverse().join('') : [...list(v)].reverse()), unique: v => list(v).filter((x, i, a) => a.findIndex(y => same(x, y)) === i),
    sort: v => { const a = [...list(v)]; return a.every(x => typeof x === 'string') ? a.sort((x, y) => cmp(x.toLowerCase(), y.toLowerCase())) : a.sort(cmp); },
    min: v => [...list(v)].sort(cmp)[0], max: v => [...list(v)].sort(cmp).pop(), sum: v => list(v).reduce((a, b) => a + b, 0),
    replace: (v, a, b) => text(v).split(a).join(b), split: (v, s) => (s === undefined ? text(v).split(/\s+/).filter(Boolean) : text(v).split(s)), basename: v => text(v).split('/').pop(), dirname: v => text(v).split('/').slice(0, -1).join('/'),
    bool: v => (typeof v === 'boolean' ? v : /^(yes|on|1|true)$/i.test(text(v)))
  };
  FILTERS.d = FILTERS.default;

  function compile(src) {
    const T = tokens(src);
    let i = 0;
    const is = (v, t = 'op') => T[i] && T[i].t === t && T[i].v === v, eat = (v, t) => (is(v, t) ? (i++, true) : false), must = v => { if (!eat(v)) unsure(`« ${v} » attendu`); };
    const word = v => eat(v, 'id');
    function ternary() { const a = or(); if (!word('if')) return a; const c = or(), b = word('else') ? ternary() : null; return x => (truthy(need(c(x))) ? a(x) : b ? b(x) : NONE); }
    function or() { let a = and(); while (word('or')) { const l = a, r = and(); a = x => { const v = need(l(x)); return truthy(v) ? v : r(x); }; } return a; }
    function and() { let a = not(); while (word('and')) { const l = a, r = not(); a = x => { const v = need(l(x)); return truthy(v) ? r(x) : v; }; } return a; }
    function not() { if (word('not')) { const a = not(); return x => !truthy(need(a(x))); } return compare(); }
    function compare() {
      let a = add();
      for (;;) {
        const l = a, op = T[i] && T[i].t === 'op' && /^(==|!=|<|>|<=|>=)$/.test(T[i].v) ? T[i++].v : is('in', 'id') ? (i++, 'in') : is('not', 'id') && T[i + 1] && T[i + 1].v === 'in' ? (i += 2, 'notin') : is('is', 'id') ? (i++, 'is') : '';
        if (!op) return a;
        if (op === 'is') {
          const no = word('not'), n = (T[i++] || unsure('test')).v;
          const args = is('(') ? call() : T[i] && T[i].t === 'str' ? (a1 => [() => a1])(T[i++].v) : [];
          a = x => { const v = l(x), r = n === 'defined' ? !isU(v) : n === 'undefined' ? isU(v) : n === 'none' ? v === null : n === 'changed' || n === 'failed' || n === 'skipped' ? !!need(v)[n] : (TESTS[n] || unsure('test ' + n))(need(v), ...args.map(f => f(x))); return no ? !r : r; };
          continue;
        }
        const r = add();
        a = x => { const p = need(l(x)), q = need(r(x)); return op === '==' ? same(p, q) : op === '!=' ? !same(p, q) : op === 'in' || op === 'notin' ? (typeof q === 'string' ? q.includes(p) : list(q).some(e => same(e, p))) === (op === 'in') : op === '<' ? cmp(p, q) < 0 : op === '>' ? cmp(p, q) > 0 : op === '<=' ? cmp(p, q) <= 0 : cmp(p, q) >= 0; };
      }
    }
    function add() {
      let a = mul();
      while (is('+') || is('-') || is('~')) { const op = T[i++].v, l = a, r = mul(); a = x => { const p = need(l(x)), q = need(r(x)); if (op === '~') return text(p) + text(q); if (Array.isArray(p) && Array.isArray(q) && op === '+') return [...p, ...q]; if (typeof p !== typeof q || typeof p !== 'number' && (op === '-' || typeof p !== 'string')) unsure('addition'); return op === '+' ? p + q : p - q; }; }
      return a;
    }
    function mul() {
      let a = unary();
      while (is('*') || is('//') || is('%') || is('/')) { const op = T[i++].v, l = a, r = unary(); a = x => { const p = need(l(x)), q = need(r(x)); if (op === '*' && typeof p === 'string' && typeof q === 'number') return p.repeat(q); if (typeof p !== 'number' || typeof q !== 'number' || op === '/' || !q) unsure('calcul'); return op === '*' ? p * q : op === '%' ? ((p % q) + q) % q : Math.floor(p / q); }; }
      return a;
    }
    function unary() { if (eat('-')) { const a = unary(); return x => -need(a(x)); } return postfix(atom()); }
    function call() { const a = []; must('('); while (!eat(')')) { if (T[i].t === 'id' && T[i + 1] && T[i + 1].v === '=') { const n = T[i].v; i += 2; const f = ternary(); f.key = n; a.push(f); } else a.push(ternary()); if (!is(')')) must(','); } return a; }
    function get(v, k) {
      need(v);
      if (Array.isArray(v) || typeof v === 'string') { if (typeof k !== 'number') return unsure('attribut ' + k); const n = k < 0 ? v.length + k : k; return n in Object(v) ? v[n] : undef('list object has no element ' + k); }
      if (v && typeof v === 'object') { if (v.$open && !(k in v)) unsure('attribut ' + k); return Object.prototype.hasOwnProperty.call(v, k) ? v[k] : undef(`object of type 'dict' has no attribute '${k}'`); }
      return unsure('attribut');
    }
    function postfix(a0) {
      let a = a0;
      for (;;) {
        const l = a;
        if (eat('.')) { const k = T[i++].v; if (is('(')) unsure('méthode'); a = x => get(l(x), k); } else if (eat('[')) { const k = ternary(); if (is(':')) unsure('tranche'); must(']'); a = x => get(l(x), need(k(x))); } else if (eat('|')) {
          let n = T[i++].v;
          while (eat('.')) n = T[i++].v;
          const args = is('(') ? call() : [];
          if (n === 'map' || n === 'select' || n === 'reject') {
            a = x => { const v = list(need(l(x))), A = args.map(f => f(x)); if (n === 'map') return args[0].key === 'attribute' ? v.map(e => need(get(e, A[0]))) : v.map(e => (FILTERS[A[0]] || unsure('filtre ' + A[0]))(e, ...A.slice(1))); return v.filter(e => (A.length ? (TESTS[A[0]] || unsure('test ' + A[0]))(e, ...A.slice(1)) : truthy(e)) === (n === 'select')); };
          } else { const f = Object.prototype.hasOwnProperty.call(FILTERS, n) ? FILTERS[n] : unsure('filtre ' + n); a = x => { const v = l(x); return f(n === 'default' || n === 'd' ? v : need(v), ...args.map(g => need(g(x)))); }; }
        } else return a;
      }
    }
    function atom() {
      const t = T[i++] || unsure('expression vide');
      if (t.t === 'num' || t.t === 'str') return () => t.v;
      if (t.t === 'op') {
        if (t.v === '(') { const a = ternary(); must(')'); return a; }
        if (t.v === '[') { const a = []; while (!eat(']')) { a.push(ternary()); if (!is(']')) must(','); } return x => a.map(f => need(f(x))); }
        if (t.v === '{') { const a = []; while (!eat('}')) { const k = ternary(); must(':'); a.push([k, ternary()]); if (!is('}')) must(','); } return x => Object.fromEntries(a.map(([k, v]) => [need(k(x)), need(v(x))])); }
        return unsure('expression');
      }
      if (/^(true|True)$/.test(t.v)) return () => true;
      if (/^(false|False)$/.test(t.v)) return () => false;
      if (/^(none|None)$/.test(t.v)) return () => null;
      if (is('(')) { const args = call(); return x => (x.call || (n => unsure('fonction ' + n)))(t.v, args.map(f => need(f(x)))); }
      return x => { const v = x.get(t.v); return v === undefined ? undef(`'${t.v}' is undefined`) : v; };
    }
    const f = ternary();
    if (i < T.length) unsure('expression ' + src);
    return f;
  }
  const evaluate = (src, ctx) => compile(src)(ctx);
  function test(src, ctx) { const v = need(evaluate(src, ctx)); return typeof v === 'boolean' ? v : unsure('condition non booléenne'); }

  // --- Jinja2 : les textes à trous ---
  function pieces(s) {
    const out = [];
    let i = 0;
    while (i < s.length) {
      const j = s.slice(i).search(/\{[{%#]/);
      if (j < 0) { out.push({ k: 'txt', v: s.slice(i) }); break; }
      if (j) out.push({ k: 'txt', v: s.slice(i, i + j) });
      i += j;
      const kind = s[i + 1], close = { '{': '}}', '%': '%}', '#': '#}' }[kind];
      let e = i + 2, q = '';
      for (; e < s.length && (q || !s.startsWith(close, e)); e++) { if (q) { if (s[e] === q && s[e - 1] !== '\\') q = ''; } else if (kind !== '#' && (s[e] === '"' || s[e] === '\'')) q = s[e]; }
      if (e >= s.length) unsure('accolades');
      const v = s.slice(i + 2, e).trim();
      if (/^-|-$/.test(v) && kind === '%') unsure('tiret de bloc');
      i = e + 2;
      if (kind === '{') out.push({ k: 'exp', v }); else { if (kind === '%') out.push({ k: 'blk', v }); if (s[i] === '\n') i++; } // trim_blocks : la fin de ligne après un bloc disparaît
    }
    return out;
  }
  function build(P, ctx) {
    let i = 0;
    function run(c, on, stops) {
      let s = '';
      while (i < P.length) {
        const p = P[i];
        if (p.k === 'txt') { if (on) s += p.v; i++; } else if (p.k === 'exp') { if (on) s += text(need(evaluate(p.v, c))); i++; } else {
          const [w] = p.v.split(/\s/);
          if (stops.includes(w)) return s;
          i++;
          if (w === 'if') {
            let done = false, cond = on && truthy(need(evaluate(p.v.slice(2), c)));
            for (;;) {
              const t = run(c, on && cond && !done, ['elif', 'else', 'endif']);
              if (on && cond && !done) { s += t; done = true; }
              const e = (P[i++] || unsure('endif')).v;
              if (e === 'endif') break;
              cond = e === 'else' ? true : on && !done && truthy(need(evaluate(e.slice(4), c)));
            }
          } else if (w === 'for') {
            const m = /^for (\w+) in (.+)$/.exec(p.v) || unsure('for'), from = i, all = on ? list(need(evaluate(m[2], c))) : [];
            if (!all.length) run(c, false, ['endfor']);
            all.forEach((v, n) => { i = from; s += run({ ...c, get: k => (k === m[1] ? v : k === 'loop' ? { index: n + 1, index0: n, first: !n, last: n === all.length - 1 } : c.get(k)) }, on, ['endfor']); });
            i++;
          } else unsure('bloc ' + w);
        }
      }
      if (stops.length) unsure('bloc non fermé');
      return s;
    }
    return run(ctx, true, []);
  }
  function render(s, ctx) {
    if (typeof s !== 'string') return Array.isArray(s) ? s.map(x => render(x, ctx)) : s && typeof s === 'object' ? Object.fromEntries(Object.entries(s).map(([k, v]) => [k, render(v, ctx)])) : s;
    if (!/\{[{%#]/.test(s)) return s;
    const P = pieces(s);
    return P.length === 1 && P[0].k === 'exp' ? need(evaluate(P[0].v, ctx)) : build(P, ctx);
  }
  // Les noms de variables cités par un texte ou une expression
  const names = s => (typeof s === 'string' ? [...new Set(pieces(s).filter(p => p.k !== 'txt').flatMap(p => idents(p.v)))] : Array.isArray(s) ? s.flatMap(names) : s && typeof s === 'object' ? Object.values(s).flatMap(names) : []);
  function idents(e) { let T; try { T = tokens(e); } catch (x) { return []; } return T.filter((t, i) => t.t === 'id' && !(i && T[i - 1].t === 'op' && /^[.|]$/.test(T[i - 1].v)) && !(T[i + 1] && T[i + 1].v === '(') && !/^(if|else|elif|endif|for|endfor|in|is|not|and|or|defined|undefined|true|false|none)$/i.test(t.v)).map(t => t.v); }

  return { Unsure, Fail, unsure, parse, where, scalar, inline, py, text, json, evaluate, test, render, names, idents, isU, need, undef };
})();
