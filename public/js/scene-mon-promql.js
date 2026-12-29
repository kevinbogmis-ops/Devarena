// Petit PromQL des scènes vivantes Monitoring : lecture d'une requête (avec les messages d'erreur de Prometheus)
// et calcul sur des échantillons. Écrit à la main, sans eval. Confronté au vrai Prometheus 3.17.
// Ce qu'il ne connaît pas lève { unsure: true } : la page garde alors la vraie sortie et ne propose pas l'essai.
// Échantillons : db.select(filtres, de, à) rend [{ l: étiquettes, p: [[instant, valeur ou null (série disparue)]] }], de < instant ≤ à.
const MonPromql = (() => {
  const unsure = (why) => { throw Object.assign(new Error(why), { unsure: true }); };

  // ---------- Lecture ----------
  const AGG = ['sum', 'avg', 'count', 'min', 'max', 'group', 'stddev', 'stdvar', 'topk', 'bottomk', 'count_values', 'quantile'];
  const PARAM = { topk: 'scalar', bottomk: 'scalar', quantile: 'scalar', count_values: 'string' };
  const WORDS = ['by', 'without', 'on', 'ignoring', 'group_left', 'group_right', 'bool', 'offset'];
  const SETOPS = ['and', 'or', 'unless'];
  const UNIT = { ms: 0.001, s: 1, m: 60, h: 3600, d: 86400, w: 604800, y: 31536000 };
  const DUR = /^(?:\d+(?:ms|[smhdwy]))+/;
  const seconds = (txt) => { let n = 0; txt.replace(/(\d+)(ms|[smhdwy])/g, (_, a, u) => { n += a * UNIT[u]; }); return n; };

  function parse(src) {
    const fail = (pos, msg) => {
      const before = src.slice(0, pos);
      throw Object.assign(new Error(msg), { promql: `${before.split('\n').length}:${pos - before.lastIndexOf('\n')}: parse error: ${msg}`, pos });
    };
    // Prometheus vérifie les types une fois toute la requête lue : une faute d'écriture passe avant
    const typed = [];
    const later = (pos, msg) => typed.push([pos, msg]);
    let at = 0; let paren = 0; let brace = false; let bracket = false;

    function str(q) {
      const from = at; let out = '';
      at++;
      while (at < src.length && src[at] !== q) {
        if (q !== '`' && src[at] === '\n') break;
        if (q !== '`' && src[at] === '\\') {
          const c = src[at + 1];
          const map = { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', "'": "'", a: '\x07', b: '\b', f: '\f', v: '\v' };
          if (c === undefined) break;
          if ((c === '"' || c === "'") && c !== q) fail(from, `unknown escape sequence U+00${c.charCodeAt(0).toString(16).toUpperCase()} '${c}'`);
          if (!(c in map)) { if (/[xuU0-7]/.test(c)) unsure('séquence'); fail(from, `unknown escape sequence U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')} '${c}'`); }
          out += map[c]; at += 2; continue;
        }
        out += src[at++];
      }
      if (src[at] !== q) fail(from, 'unterminated quoted string');
      at++;
      return { t: 'str', v: out, raw: src.slice(from, at), pos: from };
    }

    function token() {
      while (at < src.length && (/\s/.test(src[at]) || src[at] === '#')) { if (src[at] === '#') while (at < src.length && src[at] !== '\n') at++; else at++; }
      const pos = at; const c = src[at];
      if (c === undefined) {
        if (brace) fail(pos, 'unexpected end of input inside braces');
        if (bracket) fail(pos, 'unclosed left bracket');
        if (paren > 0) fail(pos, 'unclosed left parenthesis');
        return { t: 'eof', pos };
      }
      if (c === '"' || c === "'" || c === '`') return str(c);
      if (brace) {
        const id = /^[A-Za-z_][\w]*/.exec(src.slice(at));
        if (id) { at += id[0].length; return { t: 'id', v: id[0], pos }; }
        if (c === ',') { at++; return { t: ',', pos }; }
        if (c === '}') { at++; brace = false; return { t: '}', pos }; }
        if (c === '=') { at++; if (src[at] === '~') { at++; return { t: 'match', v: '=~', pos }; } return { t: 'match', v: '=', pos }; }
        if (c === '!') {
          at++;
          if (src[at] === '=' || src[at] === '~') { at++; return { t: 'match', v: '!' + src[at - 1], pos }; }
          if (src[at] === undefined) unsure('fin après !');
          fail(at - 1, `unexpected character after '!' inside braces: '${src[at]}'`);
        }
        if (c.charCodeAt(0) > 127) unsure('caractère');
        fail(pos, `unexpected character inside braces: '${c}'`);
      }
      const rest = src.slice(at);
      if (/^\d|^\.\d/.test(rest)) {
        const d = DUR.exec(rest);
        if (d && !/^[\w.]/.test(rest.slice(d[0].length))) { at += d[0].length; return { t: 'dur', v: seconds(d[0]), raw: d[0], pos }; }
        const n = /^(?:0[xX][0-9a-fA-F]+|(?:\d[\d_]*)?\.?\d*(?:[eE][+-]?\d+)?)/.exec(rest)[0];
        if (/^[\w.]/.test(rest.slice(n.length))) fail(pos, `bad number or duration syntax: ${JSON.stringify(rest.slice(0, n.length + (/^\./.test(rest.slice(n.length)) ? 1 : 0)))}`);
        at += n.length;
        return { t: 'num', v: Number(n.replace(/_/g, '')), raw: n, pos };
      }
      const id = /^[A-Za-z_:][\w:]*/.exec(rest);
      if (id && !(bracket && id[0][0] === ':')) {
        at += id[0].length;
        const low = id[0].toLowerCase();
        if (/^(inf|nan)$/.test(low)) return { t: 'num', v: low === 'inf' ? Infinity : NaN, raw: id[0], pos };
        if (WORDS.includes(low)) return { t: 'word', v: low, raw: id[0], pos };
        if (SETOPS.includes(low) || low === 'atan2') return { t: 'op', v: low, raw: id[0], pos };
        return { t: 'id', v: id[0], low, pos };
      }
      at++;
      if ('+-*/%^'.includes(c)) return { t: 'op', v: c, pos };
      if (c === '=') {
        if (src[at] === '=') { at++; return { t: 'op', v: '==', pos }; }
        if (src[at] === '~') fail(at - 1, "unexpected character after '=': '~'");
        return { t: '=', pos };
      }
      if (c === '!') {
        if (src[at] === '=') { at++; return { t: 'op', v: '!=', pos }; }
        if (src[at] === undefined) unsure('fin après !');
        fail(at - 1, `unexpected character after '!': '${src[at]}'`);
      }
      if (c === '<' || c === '>') { if (src[at] === '=') { at++; return { t: 'op', v: c + '=', pos }; } return { t: 'op', v: c, pos }; }
      if (c === '(') { paren++; return { t: '(', pos }; }
      if (c === ')') { paren--; if (paren < 0) fail(at, "unexpected right parenthesis ')'"); return { t: ')', pos }; }
      if (c === '{') { brace = true; return { t: '{', pos }; }
      if (c === '[') { bracket = true; return { t: '[', pos }; }
      if (c === ']') { bracket = false; return { t: ']', pos }; }
      if (c === ',' || c === '@') return { t: c, pos };
      if (c === ':' && bracket) return { t: ':', pos };
      if (c.charCodeAt(0) > 127) unsure('caractère');
      if (bracket && c === '$') fail(pos, "unexpected character in duration expression: '$'");
      fail(pos, `unexpected character: '${c}'`);
    }

    let ahead = null;
    const peek = () => ahead || (ahead = token());
    const next = () => { const k = peek(); ahead = null; return k; };
    const name = (k) => {
      if (k.t === 'eof') return 'end of input';
      if (k.t === 'id') return AGG.includes(k.low) ? `<aggr:${k.low}>` : `identifier "${k.v}"`;
      if (k.t === 'num') return `number "${k.raw}"`;
      if (k.t === 'dur') return `duration "${k.raw}"`;
      if (k.t === 'str') return `string ${JSON.stringify(k.raw)}`;
      if (k.t === 'op') return `<op:${k.v}>`;
      if (k.t === 'word') return `<${k.v}>`;
      if (k.t === 'match') return `"${k.v}"`;
      return `"${k.t}"`;
    };
    const wrong = (k, ctx, want) => fail(k.pos, `unexpected ${name(k)}${ctx ? ` in ${ctx}` : ''}${want ? `, expected ${want}` : ''}`);

    const LEVEL = { or: 1, and: 2, unless: 2, '==': 3, '!=': 3, '<': 3, '>': 3, '<=': 3, '>=': 3, '+': 4, '-': 4, '*': 5, '/': 5, '%': 5, atan2: 5, '^': 6 };
    function binary(min) {
      let left = unary();
      for (;;) {
        const k = peek();
        if (k.t !== 'op' || LEVEL[k.v] < min) return left;
        next();
        const node = { k: 'bin', op: k.v, l: left, pos: left.pos, opPos: k.pos, bool: false, match: null };
        if (peek().t === 'word' && peek().v === 'bool') { if (LEVEL[k.v] !== 3) unsure('bool'); next(); node.bool = true; }
        if (peek().t === 'word' && (peek().v === 'on' || peek().v === 'ignoring')) {
          const on = next().v === 'on';
          node.match = { on, labels: labels('grouping opts'), card: 'one' };
          if (peek().t === 'word' && /^group_/.test(peek().v)) {
            if (SETOPS.includes(k.v)) unsure('groupe sur un opérateur ensembliste');
            node.match.card = next().v === 'group_left' ? 'left' : 'right';
            node.match.include = peek().t === '(' ? labels('grouping opts') : [];
          }
        }
        node.r = binary(k.v === '^' ? LEVEL[k.v] : LEVEL[k.v] + 1);
        left = check(node);
      }
    }
    function check(n) {
      const cmp = LEVEL[n.op] === 3; const set = SETOPS.includes(n.op);
      const L = type(n.l); const R = type(n.r);
      if (cmp && !n.bool && L === 'scalar' && R === 'scalar') later(n.opPos, 'comparisons between scalars must use BOOL modifier');
      if (!/scalar|vector/.test(L) || L === 'range vector') later(n.l.pos, 'binary expression must contain only scalar and instant vector types');
      if (!/scalar|vector/.test(R) || R === 'range vector') later(n.r.pos, 'binary expression must contain only scalar and instant vector types');
      if (set && (L === 'scalar' || R === 'scalar')) later(n.pos, `set operator "${n.op}" not allowed in binary scalar expression`);
      if (n.match && (L === 'scalar' || R === 'scalar')) unsure('correspondance avec un nombre');
      return n;
    }
    function unary() {
      const k = peek();
      if (k.t === 'op' && (k.v === '+' || k.v === '-')) {
        next();
        const e = binary(LEVEL['^']); const ty = type(e);
        if (ty !== 'scalar' && ty !== 'instant vector') later(k.pos, `unary expression only allowed on expressions of type scalar or instant vector, got "${ty}"`);
        return { k: 'neg', sign: k.v, e, pos: k.pos };
      }
      return postfix(primary());
    }
    function postfix(e) {
      for (;;) {
        const k = peek();
        if (k.t === '[') {
          next();
          const a = peek();
          if (a.t !== 'num' && a.t !== 'dur') { if (a.t === 'eof') next(); if (a.t !== ']') unsure('durée calculée'); wrong(a, 'subquery or range selector', 'number, duration, step(), or range()'); }
          next();
          const range = a.v;
          const c = peek();
          if (c.t === ':') {
            next();
            let step = null;
            if (peek().t !== ']') { const s = next(); if (s.t !== 'num' && s.t !== 'dur') unsure('pas'); step = s.v; if (!(step > 0)) fail(s.pos, 'duration must be greater than 0'); }
            if (peek().t !== ']') unsure('sous-requête');
            next();
            if (type(e) !== 'instant vector') later(e.pos, `subquery is only allowed on instant vector, got ${type(e)} instead`);
            e = { k: 'sub', e, range, step, offset: 0, pos: e.pos };
            continue;
          }
          if (c.t !== ']') unsure('durée calculée');
          if (!(range > 0)) fail(a.pos, 'duration must be greater than 0');
          next();
          if (e.k !== 'vec') fail(k.pos, 'ranges only allowed for vector selectors');
          if (e.offset || e.hasAt) fail(k.pos, 'no offset modifiers allowed before range');
          e = { k: 'mat', vec: e, range, offset: 0, pos: e.pos };
          continue;
        }
        if (k.t === 'word' && k.v === 'offset') {
          next();
          let sign = 1;
          if (peek().t === 'op' && /[+-]/.test(peek().v)) sign = next().v === '-' ? -1 : 1;
          const d = peek();
          if (d.t !== 'num' && d.t !== 'dur') { if (d.t !== 'eof' && d.t !== 'id') unsure('décalage'); wrong(d, 'offset', 'number, duration, step(), or range()'); }
          next();
          if (!/^(vec|mat|sub)$/.test(e.k)) fail(e.pos, 'offset modifier must be preceded by an instant vector selector or range vector selector or a subquery');
          e.offset = sign * d.v;
          continue;
        }
        if (k.t === '@') {
          next();
          const d = next();
          if (d.t === 'num') e.at = d.v;
          else if (d.t === 'id' && /^(start|end)$/.test(d.v) && peek().t === '(') { next(); if (next().t !== ')') unsure('@'); } else unsure('@');
          if (!/^(vec|mat|sub)$/.test(e.k)) unsure('@');
          e.hasAt = true;
          continue;
        }
        return e;
      }
    }
    function labels(ctx) {
      const o = peek();
      if (o.t !== '(') wrong(o, ctx, '"("');
      next();
      const out = [];
      for (;;) {
        const k = peek();
        if (k.t === ')') { next(); return out; }
        const word = k.t === 'word' || (k.t === 'op' && /[a-z]/.test(k.v)) ? k.raw : k.t === 'id' ? k.v : k.t === 'str' ? k.v : null;
        if (word === null || /:/.test(word)) wrong(k, ctx, 'label');
        next(); out.push(word);
        const c = peek();
        if (c.t === ',') next(); else if (c.t !== ')') wrong(c, ctx, '"," or ")"');
      }
    }
    function selector(metric, pos) {
      const list = [];
      let named = metric;
      if (peek().t === '{') {
        next();
        for (;;) {
          let k = peek();
          if (k.t === '}') { next(); break; }
          if (k.t !== 'id' && k.t !== 'str') wrong(k, 'label matching', 'identifier or "}"');
          next();
          const op = peek();
          if (k.t === 'str' && (op.t === ',' || op.t === '}')) {
            if (named) fail(pos, `metric name must not be set twice: "${named}" or "${k.v}"`);
            named = k.v;
          } else {
            if (op.t !== 'match') wrong(op, 'label matching', 'label matching operator');
            next();
            const v = peek();
            if (v.t !== 'str') wrong(v, 'label matching', 'string');
            next();
            if (/~/.test(op.v)) regex(v.v, k.pos, fail);
            list.push({ n: k.v, op: op.v, v: v.v });
          }
          k = peek();
          if (k.t === ',') next(); else if (k.t !== '}') wrong(k, 'label matching', '"," or "}"');
        }
      }
      const twice = metric && list.find((m) => m.n === '__name__' && m.op === '=');
      if (twice) fail(pos, `metric name must not be set twice: "${metric}" or "${twice.v}"`);
      if (named) list.push({ n: '__name__', op: '=', v: named });
      if (!list.some((m) => !hit(m, ''))) fail(pos, 'vector selector must contain at least one non-empty matcher');
      return { k: 'vec', m: list, name: named || '', offset: 0, pos };
    }
    function primary() {
      const k = peek();
      if (k.t === 'num' || k.t === 'dur') { next(); return { k: 'num', v: k.v, pos: k.pos }; }
      if (k.t === 'str') { next(); return { k: 'str', v: k.v, pos: k.pos }; }
      if (k.t === '{') return selector('', k.pos);
      if (k.t === '(') {
        next();
        const e = binary(1);
        const c = peek();
        if (c.t !== ')') wrong(c);
        next();
        return { k: 'par', e, pos: k.pos };
      }
      if (k.t === 'id') {
        next();
        const nx = peek();
        if (AGG.includes(k.low) && (nx.t === '(' || (nx.t === 'word' && /^(by|without)$/.test(nx.v)))) return aggregate(k);
        if (nx.t === '(') return call(k);
        return selector(k.v, k.pos);
      }
      if (k.t === 'word' && /^(by|without|on|ignoring|offset)$/.test(k.v)) {
        // Mot réservé employé comme nom de métrique : accepté par Prometheus
        next();
        if (peek().t === '(') wrong(peek());
        return selector(k.raw, k.pos);
      }
      return wrong(k);
    }
    function args(k) {
      next();
      const list = [];
      if (peek().t === ')') { next(); return list; }
      for (;;) {
        list.push(binary(1));
        const c = peek();
        if (c.t === ',') { next(); if (peek().t === ')') unsure('virgule finale'); continue; }
        if (c.t === ')') { next(); return list; }
        wrong(c);
      }
    }
    function aggregate(k) {
      const node = { k: 'agg', op: k.low, pos: k.pos, without: false, by: [] };
      const group = () => { const w = next(); node.without = w.v === 'without'; node.by = labels('grouping opts'); node.grouped = true; };
      if (peek().t === 'word') group();
      if (peek().t !== '(') wrong(peek(), 'aggregation');
      const list = args(k);
      if (!node.grouped && peek().t === 'word' && /^(by|without)$/.test(peek().v)) group();
      if (!list.length) fail(k.pos, 'no arguments for aggregate expression provided');
      const want = PARAM[node.op] ? 2 : 1;
      if (list.length !== want) fail(k.pos, `wrong number of arguments for aggregate expression provided, expected ${want}, got ${list.length}`);
      node.e = list[want - 1];
      if (type(node.e) !== 'instant vector') later(node.e.pos, `expected type instant vector in aggregation expression, got ${type(node.e)}`);
      if (want === 2) {
        node.param = list[0];
        if (type(node.param) !== PARAM[node.op]) later(node.param.pos, `expected type ${PARAM[node.op]} in aggregation parameter, got ${type(node.param)}`);
      }
      return node;
    }
    function call(k) {
      const list = args(k);
      if (/^(limitk|limit_ratio)$/.test(k.v)) fail(k.pos, `${k.v}() is experimental and must be enabled with --enable-feature=promql-experimental-functions`);
      const f = Object.prototype.hasOwnProperty.call(FN, k.v) ? FN[k.v] : null;
      if (!f) {
        if (/^(double_exponential_smoothing|info|mad_over_time|sort_by_label|sort_by_label_desc|ts_of_\w+|first_over_time)$/.test(k.v)) fail(k.pos, `function "${k.v}" is not enabled`);
        if (/^(histogram_|a?(cos|sin|tan)h?$|deg$|rad$)/.test(k.v)) unsure(`fonction ${k.v}`);
        fail(k.pos, `unknown function with name "${k.v}"`);
      }
      const min = f.a.length - (f.opt || 0);
      if (list.length < min || (list.length > f.a.length && !f.more)) {
        if (f.opt || f.more) { if (list.length < min) later(k.pos, `expected at least ${min} argument(s) in call to "${k.v}", got ${list.length}`); else later(k.pos, `expected at most ${f.a.length} argument(s) in call to "${k.v}", got ${list.length}`); }
        else later(k.pos, `expected ${f.a.length} argument(s) in call to "${k.v}", got ${list.length}`);
      }
      list.forEach((e, i) => { const w = TYPE[f.a[Math.min(i, f.a.length - 1)]]; if (!w) return; if (type(e) !== w) later(e.pos, `expected type ${w} in call to function "${k.v}", got ${type(e)}`); });
      return { k: 'call', fn: k.v, args: list, pos: k.pos };
    }

    if (peek().t === 'eof') throw Object.assign(new Error('vide'), { promql: src.trim() ? '1:1: parse error: no expression found in input' : 'unknown position: parse error: no expression found in input' });
    const tree = binary(1);
    if (peek().t !== 'eof') wrong(peek());
    if (typed.length) fail(...typed[0]);
    return tree;
  }

  const TYPE = { v: 'instant vector', r: 'range vector', n: 'scalar', s: 'string' };
  function type(n) {
    if (n.k === 'num') return 'scalar';
    if (n.k === 'str') return 'string';
    if (n.k === 'vec' || n.k === 'agg') return 'instant vector';
    if (n.k === 'mat' || n.k === 'sub') return 'range vector';
    if (n.k === 'par' || n.k === 'neg') return type(n.e);
    if (n.k === 'call') return TYPE[FN[n.fn].ret || 'v'];
    return type(n.l) === 'scalar' && type(n.r) === 'scalar' ? 'scalar' : 'instant vector';
  }

  // ---------- Expressions régulières (ancrées, comme RE2) ----------
  const cache = new Map();
  function regex(src, pos, fail) {
    const bad = (msg) => { if (fail) fail(pos, `error parsing regexp: ${msg}`); throw new Error(msg); };
    if (/\(\?[=!<]|\\[1-9]|\\[zZ]/.test(src)) unsure('expression régulière');
    if (/^[*+?]/.test(src)) bad(`missing argument to repetition operator: \`${src[0]}\``);
    try { new RegExp(`^(?:${src})$`); } catch {
      const bare = src.replace(/\\./g, '');
      if (/\[[^\]]*$/.test(bare)) bad(`missing closing ]: \`${bare.slice(bare.lastIndexOf('['))}\``);
      if (bare.split('(').length > bare.split(')').length) bad(`missing closing ): \`${src}\``);
      if (bare.split('(').length < bare.split(')').length) bad(`unexpected ): \`${src}\``);
      unsure('expression régulière');
    }
  }
  const re = (src) => { if (!cache.has(src)) cache.set(src, new RegExp(`^(?:${src})$`, 's')); return cache.get(src); };
  const hit = (m, v) => (m.op === '=' ? v === m.v : m.op === '!=' ? v !== m.v : m.op === '=~' ? re(m.v).test(v) : !re(m.v).test(v));

  // ---------- Calcul ----------
  // Somme compensée de Neumaier, comme Prometheus : même arrondi au dernier chiffre
  function kahan() {
    let s = 0; let c = 0;
    return {
      add(x) { const t = s + x; if (!Number.isFinite(t)) c = 0; else if (Math.abs(s) >= Math.abs(x)) c += (s - t) + x; else c += (x - t) + s; s = t; },
      sum: () => s + c,
      avg: (n) => s / n + c / n
    };
  }
  const total = (list) => { const k = kahan(); list.forEach((x) => k.add(x)); return k.sum(); };
  const mean = (list) => { const k = kahan(); list.forEach((x) => k.add(x)); return k.avg(list.length); };
  function quantile(q, list) {
    if (!list.length || Number.isNaN(q)) return NaN;
    if (q < 0) return -Infinity;
    if (q > 1) return Infinity;
    const v = list.slice().sort((a, b) => a - b);
    const rank = q * (v.length - 1);
    const lo = Math.max(0, Math.floor(rank)); const hi = Math.min(v.length - 1, lo + 1);
    const w = rank - Math.floor(rank);
    return v[lo] * (1 - w) + v[hi] * w;
  }
  function variance(list) {
    let n = 0; let mu = 0; let aux = 0; let cm = 0; let ca = 0;
    const add = (x, s, c) => { const t = s + x; return [t, c + (Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s)]; };
    list.forEach((x) => { n++; const d = x - (mu + cm); [mu, cm] = add(d / n, mu, cm); [aux, ca] = add(d * (x - (mu + cm)), aux, ca); });
    return (aux + ca) / n;
  }
  function spread(list) { let m = 0; let s = 0; list.forEach((x, i) => { const d = x - m; m += d / (i + 1); s += d * (x - m); }); return s / list.length; }
  // topk et bottomk : un tas de k éléments, comme Prometheus (l'ordre des égalités en dépend)
  function best(list, k, top) {
    const less = (a, b) => (top ? a.v < b.v : a.v > b.v); const h = [];
    const swap = (i, j) => { [h[i], h[j]] = [h[j], h[i]]; };
    const up = (j) => { for (let i = (j - 1) >> 1; j > 0 && less(h[j], h[i]); j = i, i = (j - 1) >> 1) swap(i, j); };
    const down = (i) => { for (;;) { let j = 2 * i + 1; if (j >= h.length) return; if (j + 1 < h.length && less(h[j + 1], h[j])) j++; if (!less(h[j], h[i])) return; swap(i, j); i = j; } };
    if (!k) return h;
    list.forEach((s) => { if (h.length < k) { h.push(s); up(h.length - 1); } else if (less(h[0], s)) { h[0] = s; down(0); } });
    return h.sort((a, b) => (less(b, a) ? -1 : less(a, b) ? 1 : 0));
  }
  function extrapolated(p, from, to, range, counter, perSecond) {
    if (p.length < 2) return null;
    let r = p[p.length - 1][1] - p[0][1];
    if (counter) for (let i = 1; i < p.length; i++) if (p[i][1] < p[i - 1][1]) r += p[i - 1][1];
    const ms = (a, b) => (Math.round(a * 1000) - Math.round(b * 1000)) / 1000;
    let start = ms(p[0][0], from); let end = ms(to, p[p.length - 1][0]);
    const span = ms(p[p.length - 1][0], p[0][0]); const gap = span / (p.length - 1);
    if (start >= gap * 1.1) start = gap / 2;
    if (counter) {
      let zero = start;
      if (r > 0 && p[0][1] >= 0) zero = span * (p[0][1] / r);
      if (zero < start) start = zero;
    }
    if (end >= gap * 1.1) end = gap / 2;
    let f = (span + start + end) / span;
    if (perSecond) f /= range;
    return r * f;
  }
  function instantRate(p, perSecond) {
    if (p.length < 2) return null;
    const [a, b] = p.slice(-2);
    const d = perSecond && b[1] < a[1] ? b[1] : b[1] - a[1];
    const dt = Math.round((b[0] - a[0]) * 1000);
    return dt === 0 ? null : perSecond ? d / (dt / 1000) : d;
  }
  function regression(p, at) {
    const X = kahan(); const Y = kahan(); const XY = kahan(); const X2 = kahan();
    let flat = true;
    p.forEach(([t, v], i) => { if (i && v !== p[0][1]) flat = false; const x = Math.round((t - at) * 1000) / 1e3; X.add(x); Y.add(v); XY.add(x * v); X2.add(x * x); });
    if (flat) return [0, p[0][1]];
    const n = p.length; const sx = X.sum(); const sy = Y.sum();
    const slope = (XY.sum() - sx * sy / n) / (X2.sum() - sx * sx / n);
    return [slope, sy / n - slope * sx / n];
  }
  function bucketQuantile(q, list) {
    if (Number.isNaN(q)) return NaN;
    if (q < 0) return -Infinity;
    if (q > 1) return Infinity;
    let b = list.slice().sort((x, y) => x.le - y.le);
    if (!b.length || b[b.length - 1].le !== Infinity) return NaN;
    b = b.reduce((acc, x) => { const l = acc[acc.length - 1]; if (l && l.le === x.le) l.n += x.n; else acc.push({ ...x }); return acc; }, []);
    for (let i = 1; i < b.length; i++) if (b[i].n < b[i - 1].n || Math.abs(b[i].n - b[i - 1].n) <= 1e-12 * Math.abs(b[i].n + b[i - 1].n)) b[i].n = b[i - 1].n;
    if (b.length < 2) return NaN;
    const all = b[b.length - 1].n;
    if (!all) return NaN;
    let rank = q * all;
    let i = b.slice(0, -1).findIndex((x) => x.n >= rank); if (i < 0) i = b.length - 1;
    if (i === b.length - 1) return b[b.length - 2].le;
    if (i === 0 && b[0].le <= 0) return b[0].le;
    let from = 0; let n = b[i].n;
    if (i > 0) { from = b[i - 1].le; n -= b[i - 1].n; rank -= b[i - 1].n; }
    return from + (b[i].le - from) * (rank / n);
  }
  const bound = (le) => (le === '+Inf' ? Infinity : Number(le));

  const bare = (l) => { const o = { ...l }; delete o.__name__; return o; };
  const key = (l) => Object.keys(l).filter((k) => l[k] !== '').sort().map((k) => `${k}\u0001${l[k]}`).join('\u0002');
  const compare = (a, b) => {
    const A = Object.keys(a).sort(); const B = Object.keys(b).sort();
    for (let i = 0; i < Math.min(A.length, B.length); i++) {
      if (A[i] !== B[i]) return A[i] < B[i] ? -1 : 1;
      if (a[A[i]] !== b[B[i]]) return a[A[i]] < b[B[i]] ? -1 : 1;
    }
    return A.length - B.length;
  };
  const stop = (msg) => { throw Object.assign(new Error(msg), { exec: msg }); };

  // Fonctions : a = types des arguments (v vecteur, r durée, n nombre, s texte), opt = facultatifs, ret = type rendu
  const each = (f, keep) => (c, t, args) => c.vec(args[0], t).map((s) => ({ l: keep ? s.l : bare(s.l), v: f(s.v) }));
  const over = (f, keep) => (c, t, args) => c.mat(args[args.length - 1], t).map((s) => ({ l: keep ? s.l : bare(s.l), v: f(s.p.map((x) => x[1]), s, c, t, args) })).filter((s) => s.v !== null);
  const date = (f) => (c, t, args) => (args.length ? c.vec(args[0], t).map((s) => ({ l: bare(s.l), v: f(new Date(Math.floor(s.v) * 1000)) })) : [{ l: {}, v: f(new Date(Math.floor(t) * 1000)) }]);
  const clamp = (lo, hi) => (c, t, args) => { const a = lo(c, t, args); const b = hi(c, t, args); return a > b ? [] : c.vec(args[0], t).map((s) => ({ l: bare(s.l), v: Math.max(a, Math.min(b, s.v)) })); };
  const range = (counter, perSecond) => over((v, s) => extrapolated(s.p, s.from, s.to, s.range, counter, perSecond));
  const FN = {
    rate: { a: 'r', f: range(true, true) }, increase: { a: 'r', f: range(true, false) }, delta: { a: 'r', f: range(false, false) },
    irate: { a: 'r', f: over((v, s) => instantRate(s.p, true)) }, idelta: { a: 'r', f: over((v, s) => instantRate(s.p, false)) },
    deriv: { a: 'r', f: over((v, s) => (v.length < 2 ? null : regression(s.p, s.p[0][0])[0])) },
    predict_linear: { a: 'rn', f: (c, t, args) => c.mat(args[0], t).filter((s) => s.p.length > 1).map((s) => { const [k, b] = regression(s.p, t); return { l: bare(s.l), v: k * c.num(args[1], t) + b }; }) },
    changes: { a: 'r', f: over((v) => v.filter((x, i) => i && x !== v[i - 1]).length) },
    resets: { a: 'r', f: over((v) => v.filter((x, i) => i && x < v[i - 1]).length) },
    avg_over_time: { a: 'r', f: over(mean) }, sum_over_time: { a: 'r', f: over(total) }, count_over_time: { a: 'r', f: over((v) => v.length) },
    min_over_time: { a: 'r', f: over((v) => Math.min(...v)) }, max_over_time: { a: 'r', f: over((v) => Math.max(...v)) },
    last_over_time: { a: 'r', f: over((v) => v[v.length - 1], true) }, present_over_time: { a: 'r', f: over(() => 1) },
    stddev_over_time: { a: 'r', f: over((v) => Math.sqrt(variance(v))) }, stdvar_over_time: { a: 'r', f: over(variance) },
    quantile_over_time: { a: 'nr', f: (c, t, args) => c.mat(args[1], t).map((s) => ({ l: bare(s.l), v: quantile(c.num(args[0], t), s.p.map((x) => x[1])) })) },
    absent_over_time: { a: 'r', f: (c, t, args) => (c.mat(args[0], t).length ? [] : [{ l: absentLabels(args[0]), v: 1 }]) },
    absent: { a: 'v', f: (c, t, args) => (c.vec(args[0], t).length ? [] : [{ l: absentLabels(args[0]), v: 1 }]) },
    abs: { a: 'v', f: each(Math.abs) }, ceil: { a: 'v', f: each(Math.ceil) }, floor: { a: 'v', f: each(Math.floor) },
    exp: { a: 'v', f: each(Math.exp) }, ln: { a: 'v', f: each(Math.log) }, log2: { a: 'v', f: each(Math.log2) }, log10: { a: 'v', f: each(Math.log10) },
    sqrt: { a: 'v', f: each(Math.sqrt) }, sgn: { a: 'v', f: each(Math.sign) }, sin: { a: 'v', f: each(Math.sin) }, cos: { a: 'v', f: each(Math.cos) },
    round: { a: 'vn', opt: 1, f: (c, t, args) => { const inv = 1 / (args[1] ? c.num(args[1], t) : 1); return c.vec(args[0], t).map((s) => ({ l: bare(s.l), v: Math.floor(s.v * inv + 0.5) / inv })); } },
    clamp: { a: 'vnn', f: clamp((c, t, a) => c.num(a[1], t), (c, t, a) => c.num(a[2], t)) },
    clamp_min: { a: 'vn', f: clamp((c, t, a) => c.num(a[1], t), () => Infinity) }, clamp_max: { a: 'vn', f: clamp(() => -Infinity, (c, t, a) => c.num(a[1], t)) },
    scalar: { a: 'v', ret: 'n', f: (c, t, args) => { const v = c.vec(args[0], t); return v.length === 1 ? v[0].v : NaN; } },
    vector: { a: 'n', f: (c, t, args) => [{ l: {}, v: c.num(args[0], t) }] },
    time: { a: '', ret: 'n', f: (c, t) => t }, pi: { a: '', ret: 'n', f: () => Math.PI },
    timestamp: { a: 'v', f: (c, t, args) => { const e = strip(args[0]); return e.k === 'vec' ? c.raw(e, t).map((s) => ({ l: bare(s.l), v: s.t })) : c.vec(e, t).map((s) => ({ l: bare(s.l), v: t })); } },
    sort: { a: 'v', f: (c, t, args) => c.vec(args[0], t).sort((a, b) => a.v - b.v) }, sort_desc: { a: 'v', f: (c, t, args) => c.vec(args[0], t).sort((a, b) => b.v - a.v) },
    hour: { a: 'v', opt: 1, f: date((d) => d.getUTCHours()) }, minute: { a: 'v', opt: 1, f: date((d) => d.getUTCMinutes()) }, month: { a: 'v', opt: 1, f: date((d) => d.getUTCMonth() + 1) },
    year: { a: 'v', opt: 1, f: date((d) => d.getUTCFullYear()) }, day_of_week: { a: 'v', opt: 1, f: date((d) => d.getUTCDay()) }, day_of_month: { a: 'v', opt: 1, f: date((d) => d.getUTCDate()) },
    days_in_month: { a: 'v', opt: 1, f: date((d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()) },
    histogram_quantile: { a: 'nv', f: (c, t, args) => {
      const q = c.num(args[0], t); const groups = new Map();
      c.vec(args[1], t).forEach((s) => { if (s.l.le === undefined || Number.isNaN(bound(s.l.le))) return; const l = bare(s.l); delete l.le; const k = key(l); if (!groups.has(k)) groups.set(k, { l, b: [] }); groups.get(k).b.push({ le: bound(s.l.le), n: s.v }); });
      return [...groups.values()].map((g) => ({ l: g.l, v: bucketQuantile(q, g.b) }));
    } },
    label_replace: { a: 'vssss', f: (c, t, args) => {
      const [dst, rep, src, rx] = args.slice(1).map((x) => strip(x).v);
      try { regex(rx); } catch (e) { if (e.unsure) throw e; stop(`invalid regular expression in label_replace(): ${rx}`); }
      return c.vec(args[0], t).map((s) => {
        const m = re(rx).exec(s.l[src] || ''); if (!m) return s;
        const l = { ...s.l }; const v = rep.replace(/\$(?:(\d+)|\{(\w+)\}|(\w+))/g, (_, n, b) => { if (n === undefined && !/^\d+$/.test(b || '')) unsure('groupe nommé'); return m[n || b] || ''; });
        if (v) l[dst] = v; else delete l[dst];
        return { ...s, l };
      });
    } },
    label_join: { a: 'vsss', more: true, f: (c, t, args) => { const [dst, sep, ...src] = args.slice(1).map((x) => strip(x).v); return c.vec(args[0], t).map((s) => ({ ...s, l: { ...s.l, [dst]: src.map((n) => s.l[n] || '').join(sep) } })); } }
  };
  Object.values(FN).forEach((f) => { f.a = f.a.split(''); });
  const strip = (e) => (e.k === 'par' ? strip(e.e) : e);
  function absentLabels(e) {
    const s = strip(e); const v = s.k === 'mat' ? s.vec : s;
    if (v.k !== 'vec') return {};
    const out = {}; const seen = {};
    v.m.forEach((m) => { if (m.n === '__name__') return; seen[m.n] = (seen[m.n] || 0) + 1; if (m.op === '=' && seen[m.n] === 1) out[m.n] = m.v; else delete out[m.n]; });
    return out;
  }

  const ARITH = {
    '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b, '^': (a, b) => a ** b, atan2: Math.atan2,
    '==': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b
  };
  const COMP = ['==', '!=', '<', '>', '<=', '>='];
  const show = (l) => `{${Object.keys(l).sort().map((k) => `${k}=${JSON.stringify(l[k])}`).join(', ')}}`;

  // trace (facultative) : reçoit chaque étape du calcul, pour la raconter ({ e, t, out })
  function evaluate(tree, t0, db, trace, lookback = 300, every = 60) {
    const c = { raw, vec, mat, num };
    function uniq(list) {
      const seen = new Set();
      list.forEach((s) => { const k = key(s.l); if (seen.has(k)) stop('vector cannot contain metrics with the same labelset'); seen.add(k); });
      return list;
    }
    function raw(e, t) {
      const at = (e.at !== undefined ? e.at : t) - e.offset;
      return db.select(e.m, at - lookback, at).map((s) => ({ l: s.l, t: s.p[s.p.length - 1][0], v: s.p[s.p.length - 1][1] })).filter((s) => s.v !== null);
    }
    function mat(e, t) {
      e = strip(e);
      const at = (e.at !== undefined ? e.at : t) - e.offset;
      if (e.k === 'mat') return db.select(e.vec.m, at - e.range, at).map((s) => ({ l: s.l, p: s.p.filter((x) => x[1] !== null), from: at - e.range, to: at, range: e.range })).filter((s) => s.p.length);
      const step = e.step || every; const by = new Map();
      if (e.range / step > 2000) unsure('trop de points');
      for (let x = Math.floor((at - e.range) / step) * step + step; x <= at + 1e-9; x += step) {
        vec(e.e, x).forEach((s) => { const k = key(s.l); if (!by.has(k)) by.set(k, { l: s.l, p: [], from: at - e.range, to: at, range: e.range }); by.get(k).p.push([x, s.v]); });
      }
      return [...by.values()];
    }
    function num(e, t) {
      e = strip(e);
      if (e.k === 'num') return e.v;
      if (e.k === 'neg') return e.sign === '-' ? -num(e.e, t) : num(e.e, t);
      if (e.k === 'call') return FN[e.fn].f(c, t, e.args);
      const v = ARITH[e.op](num(e.l, t), num(e.r, t));
      return typeof v === 'boolean' ? Number(v) : v;
    }
    function vec(e, t) {
      e = strip(e);
      let out;
      if (e.k === 'vec') out = raw(e, t).map(({ l, v }) => ({ l, v }));
      else if (e.k === 'neg') out = e.sign === '-' ? uniq(vec(e.e, t).map((s) => ({ l: bare(s.l), v: -s.v }))) : vec(e.e, t);
      else if (e.k === 'call') { out = FN[e.fn].f(c, t, e.args); uniq(out); } else if (e.k === 'agg') out = aggregate(e, t);
      else out = binary(e, t);
      if (trace && t === t0) trace(e, out);
      return out;
    }
    function aggregate(e, t) {
      const groups = new Map();
      const param = e.param && e.op !== 'count_values' ? num(e.param, t) : null;
      vec(e.e, t).forEach((s) => {
        let l;
        if (e.without) { l = bare(s.l); e.by.forEach((n) => delete l[n]); } else { l = {}; e.by.forEach((n) => { if (s.l[n] !== undefined) l[n] = s.l[n]; }); }
        if (e.op === 'count_values') l[strip(e.param).v] = go(s.v);
        const k = key(l);
        if (!groups.has(k)) groups.set(k, { l, s: [] });
        groups.get(k).s.push(s);
      });
      return [...groups.values()].flatMap((g) => {
        const v = g.s.map((s) => s.v);
        if (e.op === 'topk' || e.op === 'bottomk') { return best(g.s, Math.max(0, Math.trunc(param)), e.op === 'topk'); }
        const f = { sum: () => total(v), avg: () => mean(v), count: () => v.length, count_values: () => v.length, group: () => 1, min: () => Math.min(...v), max: () => Math.max(...v), stddev: () => Math.sqrt(spread(v)), stdvar: () => spread(v), quantile: () => quantile(param, v) }[e.op];
        return [{ l: g.l, v: f() }];
      });
    }
    function binary(e, t) {
      const f = ARITH[e.op]; const cmp = COMP.includes(e.op);
      if (type(e.r) === 'scalar' || type(e.l) === 'scalar') {
        const left = type(e.r) === 'scalar'; const n = num(left ? e.r : e.l, t);
        return uniq(vec(left ? e.l : e.r, t).flatMap((s) => {
          const v = left ? f(s.v, n) : f(n, s.v);
          if (!cmp) return [{ l: bare(s.l), v }];
          return e.bool ? [{ l: bare(s.l), v: Number(v) }] : v ? [s] : [];
        }));
      }
      const L = vec(e.l, t); const R = vec(e.r, t); const m = e.match || { on: false, labels: [], card: 'one' };
      const sig = (l) => { if (m.on) { const o = {}; m.labels.forEach((n) => { if (l[n] !== undefined) o[n] = l[n]; }); return o; } const o = bare(l); m.labels.forEach((n) => delete o[n]); return o; };
      if (SETOPS.includes(e.op)) {
        const right = new Set(R.map((s) => key(sig(s.l))));
        if (e.op === 'and') return L.filter((s) => right.has(key(sig(s.l))));
        if (e.op === 'unless') return L.filter((s) => !right.has(key(sig(s.l))));
        const left = new Set(L.map((s) => key(sig(s.l))));
        return [...L, ...R.filter((s) => !left.has(key(sig(s.l))))];
      }
      const [many, one, side] = m.card === 'right' ? [R, L, 'left'] : [L, R, 'right'];
      if (!many.length || !one.length) return [];
      const ones = new Map();
      one.forEach((s) => {
        const g = sig(s.l); const k = key(g);
        if (ones.has(k)) stop(`found duplicate series for the match group ${show(g)} on the ${side} hand-side of the operation: [${show(ones.get(k).l)}, ${show(s.l)}];many-to-many matching not allowed: matching labels must be unique on one side`);
        ones.set(k, s);
      });
      const done = new Set();
      return many.flatMap((s) => {
        const g = sig(s.l); const k = key(g); const o = ones.get(k);
        if (!o) return [];
        const r = m.card === 'right' ? f(o.v, s.v) : f(s.v, o.v);
        let v = r;
        if (cmp) { if (e.bool) v = Number(r); else if (!r) return []; else v = m.card === 'right' ? o.v : s.v; }
        let l = { ...s.l };
        if (!cmp || e.bool) delete l.__name__;
        if (m.card === 'one') {
          if (m.on) l = g; else m.labels.forEach((n) => delete l[n]);
          if (done.has(k)) stop('multiple matches for labels: many-to-one matching must be explicit (group_left/group_right)');
          done.add(k);
        } else {
          (m.include || []).forEach((n) => { if (o.l[n]) l[n] = o.l[n]; else delete l[n]; });
          const kk = key(l);
          if (done.has(kk)) stop('multiple matches for labels: grouping labels must ensure unique matches');
          done.add(kk);
        }
        return [{ l, v }];
      });
    }
    const ty = type(tree);
    if (ty === 'scalar') return { type: 'scalar', v: num(tree, t0) };
    if (ty === 'string') return { type: 'string', v: strip(tree).v };
    if (ty === 'range vector') { const v = mat(tree, t0).sort((a, b) => compare(a.l, b.l)); if (trace) trace(strip(tree), v); return { type: 'matrix', v }; }
    return { type: 'vector', v: uniq(vec(tree, t0)) };
  }

  // Nombre écrit comme Go : décimal sans exposant ('f', -1)
  function go(v) {
    if (Number.isNaN(v)) return 'NaN';
    if (!Number.isFinite(v)) return v > 0 ? '+Inf' : '-Inf';
    if (Object.is(v, -0)) return '-0';
    const s = String(v);
    if (!/e/.test(s)) return s;
    const [, sign, a, b = '', x] = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(s); const n = Number(x); const d = a + b;
    return sign + (n < 0 ? `0.${'0'.repeat(-n - 1)}${d}` : d.padEnd(n + 1, '0'));
  }

  return { parse, evaluate, type, hit, regex, go, key, compare, show, strip, FN, AGG, seconds, kahan };
})();
