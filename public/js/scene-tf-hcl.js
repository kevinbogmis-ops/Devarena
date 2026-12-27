// ==========================================================================
// DEVARENA - PETIT LECTEUR HCL (scènes vivantes Terraform)
// Lit le texte d'un fichier .tf (blocs, arguments, expressions, modèles « ${...} ») et calcule les expressions
// des leçons. Écrit à la main : pas d'eval, interdit par la CSP. Ce qu'il ne connaît pas lève `Unsure`,
// et la page n'affirme alors rien.
// ==========================================================================

const TfHcl = (() => {
  class Unsure extends Error {}
  const UNK = { unknown: true };                                   // « known after apply »
  const known = v => v !== UNK && !(Array.isArray(v) ? v.some(x => !known(x)) : v && typeof v === 'object' && Object.values(v).some(x => !known(x)));

  // --- Lecture ---
  function parse(text, file = 'main.tf') {
    let p = 0;
    const line = at => text.slice(0, at === undefined ? p : at).split('\n').length;
    const fail = m => { throw new Unsure(`${file}:${line()} ${m}`); };
    const gap = nl => { for (;;) { const m = (nl ? /^(\s+|(#|\/\/)[^\n]*|\/\*[\s\S]*?\*\/)/ : /^([ \t\r]+|(#|\/\/)[^\n]*)/).exec(text.slice(p)); if (!m) return; p += m[0].length; } };
    const peek = s => text.startsWith(s, p);
    const eat = (s, nl) => { gap(nl); if (!peek(s)) return false; p += s.length; return true; };
    const need = (s, nl) => { if (!eat(s, nl)) fail(`« ${s} » attendu`); };
    const word = () => { const m = /^[A-Za-z_][\w-]*/.exec(text.slice(p)); if (!m) return null; p += m[0].length; return m[0]; };

    // Un texte entre guillemets : morceaux fixes, ${...} et directives %{...}
    function template(stop) {
      const parts = [];
      let s = '';
      const flush = () => { if (s) parts.push({ k: 'lit', v: s }); s = ''; };
      while (p < text.length && !(stop && peek(stop))) {
        if (peek('$${')) { s += '${'; p += 3; } else if (peek('${')) { flush(); p += 2; const e = expr(true); need('}', true); parts.push({ k: 'in', e }); } else if (peek('%{')) {
          flush(); p += 2; if (peek('~')) p++;
          gap(true); const w = word(), d = { k: 'dir', w };
          if (w === 'for') { gap(true); d.a = word(); if (eat(',', true)) { gap(true); d.b = word(); } need('in', true); d.e = expr(true); } else if (w === 'if') d.e = expr(true);
          gap(true); if (peek('~')) { p++; d.trim = 1; } need('}', true);
          if (d.trim) { const m = /^\s*?\n?[ \t]*/.exec(text.slice(p)); p += m[0].length; }
          parts.push(d);
        } else if (stop === '"' && peek('\\')) { const c = text[p + 1]; s += { n: '\n', t: '\t', '"': '"', '\\': '\\' }[c] || c; p += 2; } else s += text[p++];
      }
      flush();
      if (stop) need(stop);
      return { k: 'tpl', parts };
    }

    const BIN = [['||'], ['&&'], ['==', '!='], ['>=', '<=', '>', '<'], ['+', '-'], ['*', '/', '%']];
    function expr(nl) {
      const c = binary(0, nl);
      if (!eat('?', nl)) return c;
      const a = expr(nl); need(':', nl);
      return { k: 'if', c, a, b: expr(nl) };
    }
    function binary(n, nl) {
      if (n === BIN.length) return unary(nl);
      let l = binary(n + 1, nl);
      for (;;) {
        gap(nl);
        const op = BIN[n].find(o => peek(o) && !(o === '=' ));
        if (!op) return l;
        p += op.length;
        l = { k: 'op', op, l, r: binary(n + 1, nl) };
      }
    }
    function unary(nl) {
      gap(nl);
      if (peek('!') && !peek('!=')) { p++; return { k: 'not', e: unary(nl) }; }
      if (peek('-')) { p++; return { k: 'neg', e: unary(nl) }; }
      return postfix(primary(nl), nl);
    }
    function postfix(e) {
      for (;;) {
        if (peek('...')) return e;
        if (peek('[*]')) { p += 3; e = { k: 'splat', e, path: [] }; while (peek('.')) { p++; e.path.push(word()); } } else if (peek('[')) { p++; const i = expr(true); need(']', true); e = { k: 'at', e, i }; } else if (peek('.') && /[A-Za-z_\d]/.test(text[p + 1] || '')) { p++; const m = /^\d+/.exec(text.slice(p)); if (m) { p += m[0].length; e = { k: 'at', e, i: { k: 'num', v: +m[0] } }; } else e = { k: 'get', e, n: word() }; } else return e;
      }
    }
    function primary(nl) {
      gap(nl);
      const s = p, c = text[p];
      if (c === '"') { p++; return Object.assign(template('"'), { s, e: p }); }
      if (c === '(') { p++; const e = expr(true); need(')', true); return { k: 'par', e }; }
      if (/\d/.test(c)) { const m = /^\d+(\.\d+)?/.exec(text.slice(p)); p += m[0].length; return { k: 'num', v: Number(m[0]) }; }
      if (c === '[' || c === '{') {
        p++; const end = c === '[' ? ']' : '}';
        gap(true);
        if (/^for\s/.test(text.slice(p, p + 4))) {
          p += 3; gap(true); const f = { k: 'for', out: c, a: word() };
          if (eat(',', true)) { gap(true); f.b = word(); }
          need('in', true); f.e = expr(true); need(':', true); f.v = expr(true);
          if (eat('=>', true)) { f.key = f.v; f.v = expr(true); }
          gap(true); if (/^if\s/.test(text.slice(p, p + 3))) { p += 2; f.c = expr(true); }
          need(end, true);
          return f;
        }
        const items = [];
        while (!eat(end, true)) {
          if (c === '[') items.push(expr(true)); else {
            gap(true); const w = peek('"') ? null : word(), key = w ? { k: 'tpl', parts: [{ k: 'lit', v: w }] } : expr(true);
            if (!eat('=', true)) need(':', true);
            items.push([key, expr(true)]);
          }
          eat(',', true);
        }
        return { k: c === '[' ? 'list' : 'map', items };
      }
      const w = word();
      if (!w) fail('expression attendue');
      if (w === 'true' || w === 'false') return { k: 'num', v: w === 'true' };
      if (w === 'null') return { k: 'num', v: null };
      if (peek('(')) { p++; const args = []; while (!eat(')', true)) { args.push(expr(true)); eat(',', true); } return { k: 'call', n: w, args }; }
      return { k: 'ref', n: w, line: line(s) };
    }

    function body(end) {
      const B = { attrs: [], blocks: [] };
      for (;;) {
        gap(true);
        if (end ? eat('}') : p >= text.length) return B;
        const s = p, ln = line(), n = word();
        if (!n) fail('nom attendu');
        gap();
        if (peek('=') && !peek('==')) { p++; const e = expr(); B.attrs.push({ n, e, line: ln, src: text.slice(s, p) }); gap(); continue; }
        const labels = [];
        for (;;) { gap(); if (peek('"')) { p++; const t = template('"'); labels.push(t.parts.map(x => x.v).join('')); } else break; }
        need('{');
        const b = body(true);
        B.blocks.push({ type: n, labels, line: ln, end: line(), col: s - text.lastIndexOf('\n', s - 1), len: n.length, file, ...b });
      }
    }
    return { body: () => body(false), template: () => template(null), expr: () => { const e = expr(true); gap(true); if (p < text.length) fail('texte en trop'); return e; } };
  }

  // Les noms cités par une expression : « local_file.base.filename » → ['local_file', 'base', 'filename']
  function refs(e, out = []) {
    if (!e || typeof e !== 'object') return out;
    if (Array.isArray(e)) { e.forEach(x => refs(x, out)); return out; }
    if (e.k === 'get' || e.k === 'at' || e.k === 'splat') {
      const path = [];
      let q = e;
      while (q.k === 'get' || q.k === 'at' || q.k === 'splat') { if (q.k === 'get') path.unshift(q.n); else path.unshift(q.k === 'at' ? '[]' : '[*]'); if (q.k === 'at') refs(q.i, out); q = q.e; }
      if (q.k === 'ref') { out.push({ path: [q.n, ...path], line: q.line }); return out; }
      return refs(q, out);
    }
    Object.values(e).forEach(x => { if (x && typeof x === 'object') refs(x, out); });
    return out;
  }

  // --- Calcul ---
  const str = v => (v === null ? fail('null dans un texte') : typeof v === 'object' ? fail('texte attendu') : String(v));
  const fail = m => { throw new Unsure(m); };
  const list = (a, kind) => Object.assign(a, { kind });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const FN = {
    upper: s => str(s).toUpperCase(), lower: s => str(s).toLowerCase(), title: s => str(s).replace(/(^|\s)\S/g, c => c.toUpperCase()), trimspace: s => str(s).trim(),
    join: (s, a) => a.map(str).join(s), split: (s, t) => list(t.split(s), 'list'), replace: (s, a, b) => str(s).split(a).join(b),
    length: a => (typeof a === 'string' ? [...a].length : Array.isArray(a) ? a.length : Object.keys(a).length),
    merge: (...m) => Object.assign({}, ...m), keys: m => Object.keys(m).sort(), values: m => Object.keys(m).sort().map(k => m[k]),
    lookup: (m, k, d) => (k in m ? m[k] : d), contains: (a, v) => a.some(x => same(x, v)), distinct: a => list(a.filter((x, i) => a.findIndex(y => same(x, y)) === i), 'list'),
    zipmap: (k, v) => Object.fromEntries(k.map((x, i) => [x, v[i]])), flatten: a => a.flat(Infinity), coalesce: (...a) => a.find(x => x !== null && x !== '') ?? fail('coalesce'),
    concat: (...a) => a.flat(), reverse: a => [...a].reverse(), sort: a => list([...a].sort(), 'list'), toset: a => list([...new Set(a)].sort(), 'set'), tolist: a => list([...a], 'list'), tostring: str, tonumber: v => (Number.isFinite(Number(v)) ? Number(v) : fail('nombre')),
    range: (a, b) => list(b === undefined ? Array.from({ length: a }, (_, i) => i) : Array.from({ length: b - a }, (_, i) => a + i), 'list'), index: (a, v) => a.findIndex(x => same(x, v)), element: (a, i) => a[i % a.length], slice: (a, i, j) => a.slice(i, j),
    max: Math.max, min: Math.min, sum: a => a.reduce((x, y) => x + y, 0), abs: Math.abs, ceil: Math.ceil, floor: Math.floor, substr: (s, i, n) => [...s].slice(i, n < 0 ? undefined : i + n).join(''),
    format: (f, ...a) => { let i = 0; return f.replace(/%(0?)(\d*)([sdv%])/g, (m, z, w, t) => (t === '%' ? '%' : str(a[i++]).padStart(+w || 0, z ? '0' : ' '))); },
    jsonencode: v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x))
  };
  // C : { ref(path, C) → valeur, hot : une valeur sensible a été lue, trace : [étapes du calcul], file(chemin) }
  function ev(e, C) {
    switch (e.k) {
      case 'num': return e.v;
      case 'lit': return e.v;
      case 'par': return ev(e.e, C);
      case 'tpl': return tpl(e.parts, C);
      case 'if': { const c = ev(e.c, C); if (c === UNK) return UNK; const r = ev(c ? e.a : e.b, C); note(C, e, { c, r }); return r; }
      case 'not': { const v = ev(e.e, C); return v === UNK ? UNK : !v; }
      case 'neg': { const v = ev(e.e, C); return v === UNK ? UNK : -v; }
      case 'op': {
        const a = ev(e.l, C);
        if (a !== UNK && (e.op === '&&' && !a || e.op === '||' && a)) return e.op === '||';
        const b = ev(e.r, C);
        if (a === UNK || b === UNK) return UNK;
        const r = { '==': () => same(a, b), '!=': () => !same(a, b), '>=': () => a >= b, '<=': () => a <= b, '>': () => a > b, '<': () => a < b, '+': () => a + b, '-': () => a - b, '*': () => a * b, '/': () => a / b, '%': () => a % b, '&&': () => !!b, '||': () => !!b }[e.op]();
        note(C, e, { a, b, r });
        return r;
      }
      case 'list': return e.items.map(x => ev(x, C));
      case 'map': return Object.fromEntries(e.items.map(([k, v]) => [str(ev(k, C)), ev(v, C)]));
      case 'at': case 'get': case 'ref': return path(e, C);
      case 'splat': { const l = ev(e.e, C); if (l === UNK) return UNK; return (Array.isArray(l) ? l : [l]).map(x => e.path.reduce((q, n) => q[n], x)); }
      case 'for': {
        const src = ev(e.e, C);
        if (src === UNK) return UNK;
        const all = Array.isArray(src) ? src.map((v, i) => [src.kind === 'set' ? v : i, v]) : Object.keys(src).sort().map(k => [k, src[k]]), out = [], rows = [];
        all.forEach(([k, v]) => {
          const D = { ...C, vars: { ...C.vars, ...(e.b ? { [e.a]: k, [e.b]: v } : { [e.a]: v }) }, trace: null, up: C.up || C };
          const keep = !e.c || ev(e.c, D);
          rows.push({ from: e.b ? k : v, keep, to: keep ? (e.key ? [ev(e.key, D), ev(e.v, D)] : ev(e.v, D)) : null });
          if (keep) out.push(rows[rows.length - 1].to);
        });
        const r = e.out === '{' ? Object.fromEntries(out) : out;
        note(C, e, { rows, r });
        return r;
      }
      case 'call': {
        if (e.n === 'try') { for (const a of e.args) { try { const r = ev(a, C); if (r !== undefined) { note(C, e, { args: e.args.map(x => (x === a ? 'ok' : 'erreur')), r }); return r; } } catch (x) { if (!(x instanceof Unsure)) throw x; } } return fail('try'); }
        if (e.n === 'templatefile') { const f = ev(e.args[0], C), vars = ev(e.args[1], C); return tpl(parse(C.file(f), f).template().parts, { ...C, vars, ref: () => fail('modèle') }); }
        if (!FN[e.n]) return fail('fonction ' + e.n);
        const args = e.args.map(a => ev(a, C));
        if (args.some(a => !known(a))) return UNK;
        const r = FN[e.n](...args);
        note(C, e, { args, r });
        return r;
      }
      default: return fail(e.k);
    }
  }
  const note = (C, e, d) => { if (C.trace) C.trace.push({ k: e.k, n: e.n || e.op, ...d }); };
  function path(e, C) {
    const steps = [];
    let q = e;
    while (q.k === 'get' || q.k === 'at') { steps.unshift(q.k === 'get' ? q.n : ev(q.i, C)); q = q.e; }
    if (q.k !== 'ref') return steps.reduce(pick, ev(q, C));
    if (C.vars && q.n in C.vars) return steps.reduce(pick, C.vars[q.n]);
    return C.ref([q.n, ...steps], C, pick);
  }
  const pick = (v, n) => { if (v === UNK) return UNK; if (v === null || typeof v !== 'object' || !(n in v)) return fail(`pas de « ${n} »`); return v[n]; };
  function tpl(parts, C) {
    if (parts.length === 1 && parts[0].k === 'in') return ev(parts[0].e, C);
    let i = 0;
    const walk = (D, on) => {
      let s = '', unk = false;
      for (; i < parts.length; i++) {
        const q = parts[i];
        if (q.k === 'lit') { s += q.v; continue; }
        if (q.k === 'in') { if (on) { const v = ev(q.e, D); if (v === UNK) unk = true; else s += str(v); } continue; }
        if (q.w === 'endfor' || q.w === 'endif' || q.w === 'else') break;
        if (q.w === 'for') {
          const src = on ? ev(q.e, D) : [], from = ++i;
          if (!src.length) { i = from; walk(D, false); }
          src.forEach((v, n) => { i = from; const r = walk({ ...D, vars: { ...D.vars, ...(q.b ? { [q.a]: n, [q.b]: v } : { [q.a]: v }) } }, on); if (r === UNK) unk = true; else s += r; });
          continue;
        }
        return fail('directive ' + q.w);
      }
      return unk ? UNK : s;
    };
    return walk(C, true);
  }

  // Une valeur comme l'affiche « terraform console »
  function show(v, pad = '') {
    if (v === null) return 'null';
    if (typeof v === 'string') return JSON.stringify(v);
    if (typeof v !== 'object') return String(v);
    if (Array.isArray(v)) { const w = v.kind === 'list' ? ['tolist([', '])'] : v.kind === 'set' ? ['toset([', '])'] : ['[', ']']; return v.length ? `${w[0]}\n${v.map(x => `${pad}  ${show(x, pad + '  ')},\n`).join('')}${pad}${w[1]}` : w.join(''); }
    const k = Object.keys(v).sort();
    return k.length ? `{\n${k.map(x => `${pad}  ${JSON.stringify(x)} = ${show(v[x], pad + '  ')}\n`).join('')}${pad}}` : '{}';
  }

  // Le format standard : deux espaces par niveau, les « = » voisins alignés
  function format(text) {
    let depth = 0;
    const rows = text.split('\n').map(raw => {
      const t = raw.trim(), bare = t.replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/#.*/, '');
      const open = (bare.match(/[[{(]/g) || []).length - (bare.match(/[\]})]/g) || []).length;
      if (/^[\]})]/.test(bare)) depth--;
      const m = /^([\w-]+)\s*=(?!=)\s*(.*)$/.exec(t), r = { t, d: Math.max(0, depth), m, multi: open > 0 };
      depth += open + (/^[\]})]/.test(bare) ? 1 : 0);
      return r;
    });
    let i = 0;
    while (i < rows.length) {
      if (!rows[i].m) { i++; continue; }
      let j = i;
      while (j < rows.length && rows[j].m && rows[j].d === rows[i].d && !(rows[j].multi && j > i)) { j++; if (rows[j - 1].multi) break; }
      const w = Math.max(...rows.slice(i, j).map(r => r.m[1].length));
      rows.slice(i, j).forEach(r => { r.t = `${r.m[1].padEnd(w)} = ${r.m[2]}`; });
      i = j;
    }
    return rows.map(r => (r.t ? '  '.repeat(r.d) + r.t : '')).join('\n');
  }

  return { parse, ev, refs, show, format, known, UNK, Unsure, FN };
})();
