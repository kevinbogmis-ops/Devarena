// ==========================================================================
// DEVARENA - SCÈNE VIVANTE MONITORING : LE TERMINAL
// Un petit shell (tubes, redirections, boucles, tâches de fond) et les programmes des leçons : node_exporter, prometheus, alertmanager,
// grafana, curl, promtool, amtool, jq. Les réponses sont calculées à partir de scene-mon-tsdb.js (les collectes), scene-mon-promql.js
// et scene-mon-jq.js, et leur forme suit de vrais relevés (Prometheus 3.17, node_exporter 1.13, Alertmanager 0.35, Grafana 13).
//
// L'état : { files, vars, dirs, at (heure de la prochaine commande), log (journal, voir scene-mon-tsdb.js), am: { sil, add }, … }
// MonSim.run(commande, état) rend { state, out, acts, sure, why, exact, code }
// ==========================================================================

const MonSim = (() => {
  const B = MonTsdb, P = MonPromql, { unsure, HOST, HOLE } = B, copy = o => JSON.parse(JSON.stringify(o)), J = JSON.stringify;
  const empty = () => ({ files: {}, vars: {}, dirs: [], at: B.BASE, log: [], am: { sil: [], add: [] } });
  const HOME = '/root', CWD = '/root/tp', HOOKLOG = '/tmp/webhook.log', AMTOOL = '~/.config/amtool/config.yml';
  const lines = t => { const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); return l; }, ends = l => (l.length ? l.join('\n') + '\n' : '');

  // ------------------------------------------------------------------------
  // Le shell : lecture. Un mot = morceaux { k: 's' texte | 'v' variable | 'c' commande | 'a' calcul, v, q (entre guillemets) }
  // ------------------------------------------------------------------------
  function read(src) {
    let i = 0; const here = [], bad = w => unsure(`shell ${w || ''} : ${src.slice(i, i + 20)}`);
    const sp = () => { for (;;) { if (src[i] === ' ' || src[i] === '\t') i++; else if (src[i] === '\\' && src[i + 1] === '\n') i += 2; else if (src[i] === '#') while (i < src.length && src[i] !== '\n') i++; else return; } };
    function inside(n) { let d = n, a = i, q = ''; for (; i < src.length; i++) { const c = src[i]; if (q) { if (c === q) q = ''; } else if (c === '\'' || c === '"') q = c; else if (c === '(') d++; else if (c === ')' && !--d) { const t = src.slice(a, i); i++; return t; } } return bad('parenthèse'); }
    function dollar(q) {
      if (src.startsWith('$((', i)) { i += 3; const t = inside(2); if (!t.endsWith(')')) bad(); return { k: 'a', v: t.slice(0, -1), q }; }
      if (src.startsWith('$(', i)) { i += 2; return { k: 'c', v: inside(1), q }; }
      const m = /^\$(?:\{(\w+)\}|(\w+|\?))/.exec(src.slice(i)); if (!m) { if (src[i + 1] === '{') bad(); i++; return { k: 's', v: '$', q }; } i += m[0].length; return { k: 'v', v: m[1] || m[2], q };
    }
    function word() {
      const w = [], add = (v, q) => { const l = w[w.length - 1]; if (l && l.k === 's' && l.q === q) l.v += v; else w.push({ k: 's', v, q }); };
      while (i < src.length) {
        const c = src[i];
        if (c === '\'') { const e = src.indexOf('\'', i + 1); if (e < 0) bad(); add(src.slice(i + 1, e), true); i = e + 1; } else if (c === '"') {
          i++; add('', true);
          while (src[i] !== '"') { if (i >= src.length || src[i] === '`') bad(); if (src[i] === '\\' && /["\\$`]/.test(src[i + 1])) { add(src[i + 1], true); i += 2; } else if (src[i] === '$') w.push(dollar(true)); else add(src[i++], true); }
          i++;
        } else if (c === '\\') { add(src[i + 1], true); i += 2; } else if (c === '$') w.push(dollar(false)); else if (/[\s;|&()<>]/.test(c)) break; else { if (c === '`') bad(); add(c, false); i++; }
      }
      return w;
    }
    function redir() {
      const m = /^(2>&1|2>|&>|>>|>|<<|<)/.exec(src.slice(i)); if (!m) return null; i += m[0].length; if (m[1] === '2>&1') return { t: m[1] }; if (src[i] === '<' || src[i] === '-') bad(); sp(); const r = { t: m[1], to: word() };
      if (r.t === '<<') { r.end = r.to.map(p => p.v).join(''); r.raw = r.to.some(p => p.q); here.push(r); } return r;
    }
    // Le texte des documents « <<FIN » commence à la ligne suivante
    const drain = () => { while (here.length) { const r = here.shift(), L = src.slice(i).split('\n'), n = L.indexOf(r.end); if (n < 0) bad('FIN'); r.text = ends(L.slice(0, n)); i += L.slice(0, n + 1).join('\n').length; if (src[i] === '\n' && here.length) i++; } };
    const kw = w => new RegExp(`^${w}(?=[\\s;]|$)`).test(src.slice(i));
    function command() {
      const c = { set: [], words: [], re: [] }; sp(); const a = i;
      if (kw('for')) {
        i += 3; sp(); c.loop = /^\w+/.exec(src.slice(i))[0]; i += c.loop.length; sp(); if (!kw('in')) bad(); i += 2; c.over = [];
        for (;;) { sp(); if (/[;\n]/.test(src[i] || ';')) break; c.over.push(word()); } i++; blank(); if (!kw('do')) bad(); i += 2; c.body = list('done'); i += 4; for (;;) { sp(); const r = redir(); if (!r) break; c.re.push(r); }
      } else if (/^(while|until|if|case|function|\(|\{)(?=\s|\()|^\(/.test(src.slice(i))) bad();
      else for (;;) {
        sp(); const r = redir(); if (r) { c.re.push(r); continue; }
        if (i >= src.length || /[;|&\n)]/.test(src[i])) break;
        const m = !c.words.length && /^(\w+)=/.exec(src.slice(i)); if (m) { i += m[0].length; c.set.push([m[1], /[\s;|&]/.test(src[i] || ' ') ? [] : word()]); continue; }
        const b = i; c.words.push(word()); if (i === b) bad();
      }
      c.src = src.slice(a, i).trim(); return c;
    }
    const blank = () => { for (;;) { sp(); if (src[i] === '\n') { i++; drain(); } else return; } };
    function list(stop) {
      const L = []; let link = ';';
      for (;;) {
        blank(); if (i >= src.length) { if (stop) bad(stop); return L; } if (stop && kw(stop)) return L;
        const pipe = [command()]; sp(); while (src[i] === '|' && src[i + 1] !== '|') { i++; blank(); pipe.push(command()); sp(); }
        if (pipe.some(c => !c.words.length && !c.set.length && !c.loop)) bad(); const l = { link, pipe }; L.push(l);
        if (src.startsWith('&&', i)) { link = '&&'; i += 2; } else if (src.startsWith('||', i)) { link = '||'; i += 2; } else if (src[i] === '&') { l.bg = true; link = ';'; i++; } else if (src[i] === ';' || src[i] === '\n') { link = ';'; if (src[i++] === '\n') drain(); } else if (i < src.length) bad();
      }
    }
    return list(null);
  }

  // ------------------------------------------------------------------------
  // Les fichiers
  // ------------------------------------------------------------------------
  const path = p => { p = p.replace(new RegExp(`^${HOME}/`), '~/').replace(/^~\/tp\//, '').replace(/^(\.\/)+/, ''); if (/(^|\/)\.\.?(\/|$)/.test(p)) unsure('chemin'); return p.replace(/\/+$/, '') || '/'; };
  const VOLATILE = /^\/tmp\/(ne|prometheus|am|grafana|app|p|ne\d?)\.log$/;
  function fileOf(X, name) {
    const p = path(name), S = X.S; if (p === HOOKLOG) { const A = B.alertmanager(S), L = A ? A.sent.filter(n => n.ok) : []; if (!L.length) return undefined; return L.map(n => J(B.webhook(n)).replace(/&/g, '\\u0026') + '\n\n').join(''); }
    if (VOLATILE.test(p)) unsure('journal d’un programme'); if (/^(\/|data\/)/.test(p) && S.files[p] === undefined) unsure('fichier du système'); return S.files[p];
  }
  const tracked = p => /\.(prom|json)$/.test(p);
  function put(X, name, text) { const p = path(name); if (p.startsWith('/tmp/')) { if (/\.log$/.test(p)) return; } else if (p[0] === '/') unsure('chemin'); if (tracked(p)) B.track(X.S, p, text); X.S.files[p] = text; }
  const isDir = (X, p) => { p = path(p); return p === '.' || (X.S.dirs || []).includes(p) || Object.keys(X.S.files).some(f => f.startsWith(p + '/')); };
  const push = (X, a) => { X.acts.push(a); return a; };

  // ------------------------------------------------------------------------
  // Les programmes qui restent en marche : journal, port, délai avant de répondre
  // ------------------------------------------------------------------------
  const SVC = { app: ['app.py', 8000, 0.2], hook: ['recepteur.py', 5001, 0.2], pr: ['Prometheus', 9090, 0.5], am: ['Alertmanager', 9093, 0.5], gf: ['Grafana', 3000, 3.9] };
  const nameOf = k => (k.startsWith('ne:') ? 'node_exporter' : SVC[k][0]), portOf = k => (k.startsWith('ne:') ? Number(k.slice(3)) : SVC[k][1]);
  const alive = S => [...new Set(S.log.filter(e => !e[1].startsWith('f:')).map(e => e[1]))].filter(k => B.now(S, k, S.at));
  const byPort = (S, port) => alive(S).find(k => portOf(k) === port);
  function launch(X, key, v, cmd) {
    const S = X.S, port = portOf(key), taken = byPort(S, port); if (!X.bg) unsure('un programme lancé au premier plan garde la main');
    if (taken) { X.code = 1; return push(X, { k: 'start', svc: key, port, err: 'port', by: taken, cmd }); }
    B.note(S, key, { ...v, t0: B.r3(S.at), c: cmd }); X.started = Math.max(X.started || 0, S.at + (SVC[key] ? SVC[key][2] : 0.4)); return push(X, { k: 'start', svc: key, port, cmd, v });
  }
  const ready = (S, k) => { const t0 = B.since(S, k, S.at); if (S.at < t0 + (SVC[k] ? SVC[k][2] : 0.4)) unsure('ce programme démarre encore'); return k; };
  const flags = (a, ok) => { const o = {}; for (let i = 0; i < a.length; i++) { const m = /^--?([\w.-]+)(?:=([\s\S]*))?$/.exec(a[i]); if (!m) unsure('argument ' + a[i]); const w = ok[m[1]]; if (!w) unsure('option --' + m[1]); o[m[1]] = w === 1 ? m[2] === undefined ? true : unsure('option') : m[2] === undefined ? a[++i] ?? unsure('valeur') : m[2]; } return o; };

  function nodeExporter(X, a) {
    const v = { dis: false, on: [], off: [], tf: '' }; let port = 9100;
    for (let i = 0; i < a.length; i++) {
      let m;
      if (a[i] === '--collector.disable-defaults') v.dis = true; else if ((m = /^--web\.listen-address(?:=(.*))?$/.exec(a[i]))) { const t = m[1] ?? a[++i]; m = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)?:(\d+)$/.exec(t) || unsure('adresse'); port = Number(m[2]); } else if ((m = /^--collector\.textfile\.directory(?:=(.*))?$/.exec(a[i]))) v.tf = m[1] ?? a[++i];
      else if ((m = /^--(no-)?collector\.([\w]+)$/.exec(a[i]))) { if (!B.collectors().includes(m[2])) unsure('collecteur ' + m[2]); (m[1] ? v.off : v.on).push(m[2]); } else unsure('option ' + a[i]);
    }
    v.tf = v.tf && path(v.tf); launch(X, 'ne:' + port, v, ['node_exporter', ...a].join(' ')); return '';
  }
  // Ce que Prometheus lit au démarrage et au rechargement
  function loaded(X, file, was) {
    const S = X.S, text = S.files[path(file)]; if (text === undefined) return { err: `open ${file}: no such file or directory`, p: file };
    let c; try { c = B.config(text); } catch (e) { if (!e.cfg) throw e; return { err: `parsing YAML file ${file}: ${e.cfg}`, p: file, text }; }
    const rules = {}; for (const f of c.rules) { const t = S.files[path(f)]; if (t === undefined) continue; try { B.rules(t, f); } catch (e) { if (!e.rule) throw e; return { bad: e.rule[0], p: f, conf: text, rules: was ? was.rules : {} }; } rules[f] = t; }
    return { conf: text, rules };
  }
  const PROM = { 'config.file': 2, 'web.enable-lifecycle': 1, 'web.enable-admin-api': 1, 'storage.tsdb.retention.time': 2, 'storage.tsdb.retention.size': 2, 'web.listen-address': 2, 'log.level': 2 };
  const SIZE = { KB: 'KiB', MB: 'MiB', GB: 'GiB', TB: 'TiB' };
  const span = s => { const n = B.duration(s, () => unsure('durée')); for (const [u, k] of [['y', 31536000], ['w', 604800], ['d', 86400], ['h', 3600], ['m', 60]]) if (n && n % k === 0) return n / k + u; return n + 's'; };
  function prometheus(X, a) {
    if (a.join(' ') === '--version') unsure('version'); const o = flags(a, PROM), f = o['config.file'] || unsure('config.file'); if (o['web.listen-address'] && !/^(0\.0\.0\.0)?:9090$/.test(o['web.listen-address'])) unsure('autre port');
    const time = o['storage.tsdb.retention.time'], size = o['storage.tsdb.retention.size']; if (size && !/^\d+(KB|MB|GB|TB)$/.test(size)) unsure('taille'); if (time) span(time);
    const c = loaded(X, f, null); if (!X.bg) unsure('un programme lancé au premier plan garde la main'); if (c.err || c.bad) { X.code = 1; push(X, { k: 'start', svc: 'pr', port: 9090, err: 'conf', why: c.err || c.bad, p: c.p, cmd: 'prometheus' }); return ''; }
    launch(X, 'pr', { ...c, file: f, life: !!o['web.enable-lifecycle'], adm: !!o['web.enable-admin-api'], time: time ? span(time) : size ? '0s' : '15d', size: size ? size.replace(/[KMGT]B/, u => SIZE[u]) : '0B' }, ['prometheus', ...a].join(' ')); if (!X.S.dirs.includes('data')) X.S.dirs.push('data'); return '';
  }
  function reload(X) {
    const was = B.now(X.S, 'pr', X.S.at), c = loaded(X, was.file, was), M = `(--config.file="${was.file}")`;
    if (c.err) { B.note(X.S, 'pr', { ...was, bad: true }); return { status: 500, body: `failed to reload config: couldn't load configuration ${M}: ${c.err}\n`, why: c.err, p: c.p }; }
    if (c.bad) { B.note(X.S, 'pr', { ...was, conf: c.conf, bad: true }); return { status: 500, body: `failed to reload config: one or more errors occurred while applying the new configuration ${M}\n`, why: c.bad, p: c.p }; }
    const v = { ...was, ...c }; delete v.bad; B.note(X.S, 'pr', v); return { status: 200, body: '', same: was.conf === c.conf && J(was.rules) === J(c.rules) && !was.bad, was: was.conf };
  }
  function amServer(X, a) {
    const f = flags(a, { 'config.file': 2 })['config.file'] || unsure('config.file'), text = X.S.files[path(f)]; if (text === undefined) unsure('fichier absent');
    try { B.amConfig(text); } catch (e) { if (!e.cfg) throw e; X.code = 1; push(X, { k: 'start', svc: 'am', port: 9093, err: 'conf', why: e.cfg, p: f, cmd: 'alertmanager' }); return ''; }
    launch(X, 'am', { conf: text }, ['alertmanager', ...a].join(' ')); return '';
  }
  function python(X, a) {
    const p = path(a[0] || unsure('python')), t = X.S.files[p]; if (a.length > 1 || t === undefined) unsure('python');
    if (p === 'app.py' && /app_requetes_total\{chemin="%s"\} %d/.test(t) && /8000\), H\)/.test(t)) { launch(X, 'app', { n: {} }, 'python3 app.py'); return ''; }
    if (p === 'recepteur.py' && /webhook\.log/.test(t)) { launch(X, 'hook', { on: 1 }, 'python3 recepteur.py'); return ''; } return unsure('ce script');
  }
  const YA = (X, f) => { try { return B.yaml(X.S.files[f], () => unsure('YAML')); } catch (e) { if (e.unsure) throw e; return unsure('YAML'); } };
  function grafana(X, a) {
    if (a[0] !== 'server' || a.slice(1).join(' ') !== '--homepath=/usr/share/grafana') unsure('grafana ' + a.join(' '));
    const all = Object.keys(X.S.files), ds = all.filter(f => /^provisioning\/datasources\/.*\.ya?ml$/.test(f)).flatMap(f => YA(X, f).datasources || []).map((d, i) => ({ id: i + 1, uid: d.uid || unsure('uid tiré au sort'), name: d.name, type: d.type, access: d.access || 'proxy', url: d.url, def: !!d.isDefault, ro: d.editable !== true }));
    const dir = all.filter(f => /^provisioning\/dashboards\/.*\.ya?ml$/.test(f)).flatMap(f => YA(X, f).providers || []).map(p => path((p.options || {}).path || unsure('path')));
    launch(X, 'gf', { ds, dir, pw: 'admin' }, 'grafana server'); return '';
  }
  function pkill(X, a) {
    const full = a[0] === '-f', w = full ? a[1] : a[0]; if (!w || a.length > (full ? 2 : 1) || /^-/.test(w)) unsure('pkill'); const re = new RegExp(w), cmd = k => { const v = B.now(X.S, k, X.S.at); return v.c; };
    const hit = alive(X.S).filter(k => (full ? re.test(cmd(k)) : re.test(cmd(k).split(' ')[0].split('/').pop()))); if (hit.some(k => /^python/.test(cmd(k))) && !full && /^python3?$/.test(w) === false) unsure('pkill');
    hit.forEach(k => B.note(X.S, k, null)); X.code = hit.length ? 0 : 1; push(X, { k: 'kill', hit, w }); return '';
  }

  // ------------------------------------------------------------------------
  // Les réponses HTTP de chaque service. r = { m, path, q (paramètres), user, body, port }
  // ------------------------------------------------------------------------
  const reply = (status, body, more = {}) => ({ status, body, ...more });
  const vlabels = l => B.sorted(l), stamp = t => Number(t.toFixed(3));
  function promql(X, src, t, note) {
    const trace = []; let tree;
    try { tree = P.parse(src); } catch (e) { if (!e.promql) throw e; Object.assign(note, { src, err: e.promql, kind: 'syntaxe' }); return { bad: `invalid parameter "query": ${e.promql}` }; }
    try { const r = B.query(X.S, src, t, (e, out) => { trace.push([e, out]); }); Object.assign(note, { src, tree, res: r, trace, t }); return { r }; } catch (e) { if (!e.exec) throw e; Object.assign(note, { src, tree, err: e.exec, kind: 'calcul' }); return { exec: e.exec }; }
  }
  const fail = (status, type, error) => reply(status, J({ status: 'error', errorType: type, error })), good = (data, more) => reply(200, J({ status: 'success', data }), more);
  const result = (r, t) => (r.type === 'vector' ? r.v.map(s => ({ metric: vlabels(s.l), value: [stamp(t), P.go(s.v)] })) : r.type === 'matrix' ? r.v.map(s => ({ metric: vlabels(s.l), values: s.p.map(([a, v]) => [stamp(a), P.go(v)]) })) : [stamp(t), r.type === 'scalar' ? P.go(r.v) : r.v]);
  const names = (S, m, a = 0) => B.open(S).db.select(m, S.at - (a || 36000), S.at).filter(s => s.p.length).map(s => s.l), selector = t => { const e = P.parse(t); return e.k === 'vec' ? e.m : unsure('match[]'); };
  const when = (v, n) => (v === undefined ? { bad: `invalid parameter "${n}": cannot parse "" to a valid timestamp` } : /^\d+(\.\d+)?$/.test(v) ? { t: Number(v) } : unsure('date'));
  function targetList(X) {
    const S = X.S, D = B.open(S), e = D.epochs[D.epochs.length - 1], T = e ? B.targets(S, e.cfg, S.at) : [], live = D.loops.filter(L => L.to === Infinity);
    const act = live.map(L => { const g = D.times(L, -Infinity, S.at), t = g[g.length - 1], r = t === undefined ? null : D.scrape(L, t); return { L, t, r, health: !r ? 'unknown' : r.err ? 'down' : 'up', err: !r || !r.err ? '' : r.err === '404' ? 'server returned HTTP status 404 Not Found' : r.err === 'refused' ? `Get "${L.url}": dial tcp [::1]:${L.port}: connect: connection refused` : HOLE }; }).sort((a, b) => (a.L.job.name < b.L.job.name ? -1 : a.L.job.name > b.L.job.name ? 1 : 0));
    return { act, dropped: T.filter(x => x.drop), jobs: e ? e.cfg.jobs : [] };
  }
  const alertJson = a => ({ labels: vlabels(a.l), annotations: vlabels(a.ann || {}), state: a.fire === null ? 'pending' : 'firing', activeAt: B.iso(a.on).replace('Z', HOLE), value: expo(a.v) });
  const expo = v => { if (!Number.isFinite(v)) return P.go(v); const [m, e] = v.toExponential().split('e'); return `${m}e${e[0]}${e.slice(1).padStart(2, '0')}`; };
  // Prometheus réécrit l'expression à sa façon : on ne la rend que si elle est déjà écrite ainsi
  const tidy = t => (/\s{2,}|[^\s=!<>~][=!<>+*/%-]+[^\s=~!<>"]|'|,\S|\n/.test(t.replace(/\{[^}]*\}|\[[^\]]*\]/g, '')) ? HOLE : t);
  const liveAlerts = S => B.open(S).alerts.filter(a => a.end === null || a.end === undefined);
  function promApi(X, r, act) {
    const S = X.S, V = B.now(S, 'pr', S.at), p = r.path, q = r.q; let m;
    if (p === '/-/healthy' || p === '/-/ready') { act.what = 'santé'; return r.m === 'GET' ? reply(200, p === '/-/ready' ? 'Prometheus Server is Ready.\n' : 'Prometheus Server is Healthy.\n') : reply(405, 'Method Not Allowed\n'); }
    if (p === '/-/reload') { act.what = 'reload'; if (!V.life) return reply(403, 'Lifecycle API is not enabled.', { off: 'life' }); if (r.m !== 'POST' && r.m !== 'PUT') return reply(405, 'Only POST or PUT requests allowed', { off: 'post' }); const x = reload(X); Object.assign(act, { why: x.why, p: x.p, same: x.same, was: x.was }); return x; }
    if (p === '/metrics') { act.what = 'métriques'; act.F = B.expose(S, 9090, S.at); X.soft = true; return reply(200, ends(B.print(act.F))); }
    if (p === '/') { act.what = 'page'; return reply(302, '<a href="/query">Found</a>.\n\n'); }
    if (!p.startsWith('/api/v1/')) return reply(404, '404 page not found\n', { lost: true }); const u = p.slice(8);
    if (u === 'query') { act.what = 'query'; const src = q.query || '', t = q.time === undefined ? S.at : when(q.time, 'time').t; act.Q = {}; const x = promql(X, src, t, act.Q); if (x.bad) return fail(400, 'bad_data', x.bad); if (x.exec) return fail(422, 'execution', x.exec); return good({ resultType: x.r.type, result: result(x.r, t) }); }
    if (u === 'query_range') {
      act.what = 'query_range'; const a = when(q.start, 'start'), b = when(q.end, 'end'); if (a.bad || b.bad) return fail(400, 'bad_data', a.bad || b.bad); if (q.step === undefined) return fail(400, 'bad_data', 'invalid parameter "step": cannot parse "" to a valid duration');
      const st = /^\d+(\.\d+)?$/.test(q.step) ? Number(q.step) : B.duration(q.step, () => unsure('step')); act.Q = {}; const x = range(X, q.query || '', a.t, b.t, st, act.Q); return x.bad ? fail(400, 'bad_data', x.bad) : x.exec ? fail(422, 'execution', x.exec) : good({ resultType: 'matrix', result: x.v.map(s => ({ metric: vlabels(s.l), values: s.p.map(([k, v]) => [stamp(k), P.go(v)]) })) });
    }
    if (u === 'targets') { act.what = 'targets'; const T = targetList(X); act.T = T; T.act.some((a, i) => i && a.L.job.name === T.act[i - 1].L.job.name) && (X.loose = true); return good({ activeTargets: T.act.map(a => ({ discoveredLabels: { __address__: a.L.host + ':' + a.L.port, __metrics_path__: a.L.path, __scheme__: 'http', __scrape_interval__: span(a.L.iv + 's'), __scrape_timeout__: HOLE, job: a.L.job.name }, labels: vlabels(a.L.l), scrapePool: a.L.job.name, scrapeUrl: a.L.url, globalUrl: a.L.url.replace(/localhost|127\.0\.0\.1/, HOST), lastError: a.err, lastScrape: a.t ? B.iso(a.t).replace('Z', HOLE) : '0001-01-01T00:00:00Z', lastScrapeDuration: HOLE, health: a.health, scrapeInterval: span(a.L.iv + 's'), scrapeTimeout: span(a.L.job.to + 's') })), droppedTargets: T.dropped.map(d => ({ discoveredLabels: vlabels(d.d), scrapePool: d.job.name })), droppedTargetCounts: Object.fromEntries(T.jobs.map(j => [j.name, T.dropped.filter(d => d.job === j).length])) }); }
    if (u === 'alerts') { act.what = 'alerts'; act.A = liveAlerts(S); return good({ alerts: act.A.map(alertJson) }); }
    if (u === 'rules') {
      act.what = 'rules'; const D = B.open(S), G = D.plan.filter(g => g.to === Infinity || g.to > S.at); act.G = G; const A = liveAlerts(S);
      return good({ groups: G.map(g => ({ name: g.g.name, file: g.g.file, rules: g.g.rules.map(x => { const run = g.last !== undefined, base = { health: !run ? 'unknown' : x.err ? 'err' : 'ok', ...(x.err ? { lastError: x.err } : {}), evaluationTime: run ? HOLE : 0, lastEvaluation: run ? HOLE : '0001-01-01T00:00:00Z' }; if (x.rec) return { name: x.name, query: tidy(x.src), labels: vlabels(x.labels), ...base, type: 'recording' }; const mine = A.filter(a => a.r === x); return { state: !run ? 'unknown' : mine.some(a => a.fire !== null) ? 'firing' : mine.length ? 'pending' : 'inactive', name: x.name, query: tidy(x.src), duration: x.wait, keepFiringFor: 0, labels: vlabels(x.labels), annotations: vlabels(x.ann), alerts: mine.map(alertJson), ...base, type: 'alerting' }; }), interval: g.iv, limit: 0, evaluationTime: g.last === undefined ? 0 : HOLE, lastEvaluation: g.last === undefined ? '0001-01-01T00:00:00Z' : HOLE })) });
    }
    if ((m = /^label\/(\w+)\/values$/.exec(u))) { act.what = 'label'; act.n = m[1]; const L = names(S, q['match[]'] ? selector(q['match[]']) : [{ n: '__name__', op: '=~', v: '.+' }]); act.v = [...new Set(L.map(l => l[m[1]]).filter(x => x !== undefined))].sort(); return good(act.v); }
    if (u === 'labels') { act.what = 'labels'; act.v = [...new Set(names(S, q['match[]'] ? selector(q['match[]']) : [{ n: '__name__', op: '=~', v: '.+' }]).flatMap(l => Object.keys(l)))].sort(); return good(act.v); }
    if (u === 'series') { act.what = 'series'; if (!q['match[]']) return fail(400, 'bad_data', 'no match[] parameter provided'); const L = names(S, selector(q['match[]'])); act.v = L; return good(L.map(vlabels)); }
    if (u === 'metadata') { act.what = 'metadata'; act.n = q.metric || unsure('metric'); const f = [9100, 9101, 8000, 9090].filter(k => byPort(S, k)).flatMap(k => B.expose(S, k, S.at)).find(x => x.n === act.n); return good(f ? { [f.n]: [{ type: f.t === 'untyped' ? 'unknown' : f.t, unit: '', help: f.h }] } : {}); }
    if (u === 'alertmanagers') { act.what = 'alertmanagers'; const D = B.open(S), e = D.epochs[D.epochs.length - 1]; return good({ activeAlertmanagers: e.cfg.am.map(h => ({ url: `http://${h}/api/v2/alerts` })), droppedAlertmanagers: [] }); }
    if (u === 'status/flags') { act.what = 'flags'; return good({ 'config.file': V.file, [HOLE]: HOLE, 'query.lookback-delta': '5m', 'query.timeout': '2m', 'storage.tsdb.path': 'data/', 'storage.tsdb.retention.size': V.size, 'storage.tsdb.retention.time': V.time, 'web.enable-admin-api': String(V.adm), 'web.enable-lifecycle': String(V.life), 'web.listen-address': '0.0.0.0:9090' }); }
    if (u === 'status/buildinfo') { act.what = 'build'; return good({ version: '3.17.0', revision: HOLE, branch: 'HEAD', buildUser: HOLE, buildDate: HOLE, goVersion: 'go1.27.4' }); }
    if (u === 'status/runtimeinfo') { act.what = 'runtime'; return good({ startTime: HOLE, CWD, hostname: HOST, serverTime: HOLE, reloadConfigSuccess: !V.bad, lastConfigTime: HOLE, corruptionCount: 0, goroutineCount: HOLE, GOMAXPROCS: 28, storageRetention: [V.time !== '0s' && V.time, V.size !== '0B' && V.size].filter(Boolean).join(' or ') }); }
    if (u === 'status/tsdb') {
      act.what = 'tsdb'; const L = names(S, [{ n: '__name__', op: '=~', v: '.+' }]), by = {}; L.forEach(l => { by[l.__name__] = (by[l.__name__] || 0) + 1; }); const top = Object.entries(by).sort((a, b) => b[1] - a[1]), tie = n => top.filter(x => x[1] === n).length > 1; act.n = L.length; act.top = top.slice(0, 3);
      return good({ headStats: { numSeries: L.length, numLabelPairs: HOLE, chunkCount: S.at - (B.since(S, 'pr', S.at)) < 200 ? L.length : HOLE, minTime: HOLE, maxTime: HOLE }, seriesCountByMetricName: top.slice(0, 10).map(([n, v]) => ({ name: tie(v) ? HOLE : n, value: v })), labelValueCountByLabelName: HOLE, memoryInBytesByLabelName: HOLE, seriesCountByLabelValuePair: HOLE });
    }
    if (u === 'admin/tsdb/snapshot') { act.what = 'snapshot'; if (r.m !== 'POST' && r.m !== 'PUT') return reply(405, 'Method Not Allowed\n'); if (!V.adm) return reply(503, J({ status: 'error', errorType: 'unavailable', error: 'admin APIs disabled' }), { off: 'adm' }); const n = `${B.iso(S.at, false).replace(/[-:]/g, '')}-${HOLE}`; S.snaps = [...(S.snaps || []), S.at]; return good({ name: n }); }
    if (u === 'admin/tsdb/delete_series') unsure('suppression de séries'); if (/^(status|admin|targets|format|parse)/.test(u)) unsure('API ' + u); return reply(404, '404 page not found\n', { lost: true });
  }
  function range(X, src, a, b, st, note) {
    let tree; try { tree = P.parse(src); } catch (e) { if (!e.promql) throw e; Object.assign(note, { src, err: e.promql, kind: 'syntaxe' }); return { bad: `invalid parameter "query": ${e.promql}` }; }
    if (!st || (b - a) / st > 400) unsure('trop de points'); const M = new Map(), ty = P.type(tree); if (/range|string/.test(ty)) unsure('type'); 
    try { for (let k = 0; ; k++) { const t = B.r3(a + k * st); if (t > b + 1e-9) break; const r = B.query(X.S, src, t); (r.type === 'scalar' ? [{ l: {}, v: r.v }] : r.v).forEach(s => { const id = P.key(s.l); if (!M.has(id)) M.set(id, { l: s.l, p: [] }); M.get(id).p.push([t, s.v]); }); } } catch (e) { if (!e.exec) throw e; Object.assign(note, { src, tree, err: e.exec, kind: 'calcul' }); return { exec: e.exec }; }
    const v = [...M.values()].sort((x, y) => P.compare(x.l, y.l)); Object.assign(note, { src, tree, from: a, to: b, step: st, res: { type: 'matrix', v } }); return { v };
  }

  // --- Alertmanager ---
  const uuid = S => { const h = n => Math.floor(B.hash(`${n}/${S.at}/${S.am.sil.length}`) * 4294967296).toString(16).padStart(8, '0'), t = h(1) + h(2) + h(3) + h(4); return `${t.slice(0, 8)}-${t.slice(8, 12)}-4${t.slice(13, 16)}-9${t.slice(17, 20)}-${t.slice(20, 32)}`; };
  const silState = (s, t) => (t >= s.to ? 'expired' : t < s.from ? 'pending' : 'active');
  const amAlert = (a, A) => { const by = a.sil.map(s => s.id).sort(); return { annotations: vlabels(a.ann || {}), endsAt: B.iso(a.hand ? a.from + 300 : a.last + 240), fingerprint: a.fp, receivers: [{ name: B.pick(A.C.root, a.l).to }], startsAt: B.iso(a.from), status: { inhibitedBy: a.inh ? [HOLE] : [], mutedBy: [], silencedBy: by, state: by.length || a.inh ? 'suppressed' : 'active' }, updatedAt: HOLE, generatorURL: a.gen ? B.url(a.gen) : '', labels: vlabels(a.l) }; };
  function amApi(X, r, act) {
    const S = X.S, p = r.path; if (p === '/-/healthy' || p === '/-/ready') { act.what = 'santé'; return reply(200, 'OK'); } const A = B.alertmanager(S); act.am = A;
    if (p === '/api/v2/alerts' && r.m === 'GET') { act.what = 'alertes'; const on = (k, d = true) => (r.q[k] === undefined ? d : r.q[k] === 'true'), L = A.got.filter(a => (a.sil.length || a.inh ? a.sil.length && on('silenced') || a.inh && on('inhibited') : on('active'))).sort((a, b) => (a.fp < b.fp ? -1 : 1)); act.L = L; return reply(200, J(L.map(a => amAlert(a, A))) + '\n'); }
    if (p === '/api/v2/silences' && r.m === 'GET') { act.what = 'silences'; return reply(200, J(S.am.sil.slice().sort((a, b) => a.to - b.to).map(s => ({ id: s.id, status: { state: silState(s, S.at) }, updatedAt: HOLE, comment: s.why, createdBy: s.who, endsAt: B.iso(s.to), matchers: s.m.map(m => ({ isEqual: m.op[0] === '=', isRegex: /~/.test(m.op), name: m.n, value: m.v })), startsAt: B.iso(s.from) }))) + '\n'); }
    return unsure('API d’Alertmanager ' + p);
  }

  // --- Grafana ---
  const DS = d => ({ id: d.id, uid: d.uid, orgId: 1, name: d.name, type: d.type, typeLogoUrl: 'public/plugins/prometheus/img/prometheus_logo.svg', access: d.access, url: d.url, user: '', database: '', basicAuth: false });
  // Les tableaux provisionnés : le dossier est relu toutes les dix secondes ; un JSON cassé laisse l'ancienne version en place
  function boards(S) {
    const V = B.now(S, 'gf', S.at), t0 = B.since(S, 'gf', S.at), M = new Map(), scan = [t0 + 1]; if (!V) return []; while (scan[scan.length - 1] + 10 <= S.at) scan.push(scan[scan.length - 1] + 10);
    scan.forEach(t => { const now = new Map(V.dir.flatMap(d => B.fileAt(S, t, p => p.startsWith(d + '/') && p.endsWith('.json')))); [...M.keys()].forEach(p => { if (!now.has(p)) M.delete(p); }); now.forEach(([text], p) => { let o; try { o = JSON.parse(text); } catch { return; } if (!o.title || !o.uid) unsure('tableau sans titre'); M.set(p, { p, o }); }); });
    return [...M.values()].sort((a, b) => (a.o.title < b.o.title ? -1 : 1));
  }
  const slug = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  function gfApi(X, r, act) {
    const S = X.S, p = r.path, V = B.now(S, 'gf', S.at), save = v => B.note(S, 'gf', { ...V, ...v }); let m;
    if (p === '/api/health') { act.what = 'santé'; return reply(200, '{\n  "database": "ok",\n  "version": "13.3.3",\n  "commit": "7d4519f76bb81ccccbce79f9743bb2e2adf6a814"\n}'); }
    if (!p.startsWith('/api/')) unsure('page de Grafana'); act.user = r.user;
    if (!r.user) return reply(401, '{"extra":null,"message":"Unauthorized","messageId":"auth.unauthorized","statusCode":401,"traceID":""}\n', { stop: 'compte' });
    if (r.user !== 'admin:' + V.pw) return reply(401, '{"extra":null,"message":"Invalid username or password","messageId":"password-auth.failed","statusCode":401,"traceID":""}\n', { stop: 'passe' });
    const json = () => { try { return JSON.parse(r.body); } catch { return unsure('corps JSON'); } }, msg = (s, t, more) => reply(s, J({ message: t }), more);
    if (p === '/api/org') { act.what = 'org'; return reply(200, '{"id":1,"name":"Main Org.","address":{"address1":"","address2":"","city":"","zipCode":"","state":"","country":""}}'); }
    if (p === '/api/user/password' && r.m === 'PUT') { act.what = 'passe'; const o = json(); if (o.oldPassword !== V.pw) return reply(400, '{"statusCode":400,"messageId":"user.password-missmatch","message":"Invalid old password"}', { no: 'ancien' }); if (o.newPassword.length < 4) return reply(400, '{"statusCode":400,"messageId":"password.password-policy-too-short","message":"New password is too short"}', { no: 'court' }); save({ pw: o.newPassword }); return reply(200, '{"message":"User password changed"}'); }
    if (p === '/api/datasources' && r.m === 'GET') { act.what = 'sources'; act.n = V.ds.length; return reply(200, J(V.ds.map(d => { const o = DS(d), { type, ...z } = o; return { id: z.id, uid: z.uid, orgId: 1, name: z.name, type, typeName: 'Prometheus', typeLogoUrl: z.typeLogoUrl, access: z.access, url: z.url, user: '', database: '', basicAuth: false, isDefault: d.def, jsonData: {}, readOnly: d.ro }; }))); }
    if (p === '/api/datasources' && r.m === 'POST') { act.what = 'ajout'; const o = json(); if (V.ds.some(d => d.name === o.name)) return msg(409, 'data source with the same name already exists', { no: 'nom' }); if (o.type !== 'prometheus') unsure('type de source'); const d = { id: V.ds.length + 1, uid: o.uid || HOLE, name: o.name, type: o.type, access: o.access || 'proxy', url: o.url || '', def: o.isDefault || !V.ds.length, ro: false }; save({ ds: [...V.ds, d] }); act.d = d; return reply(200, J({ datasource: { ...DS(d), basicAuthUser: '', withCredentials: false, isDefault: d.def, jsonData: {}, secureJsonFields: {}, version: 1, readOnly: false, apiVersion: '' }, id: d.id, message: 'Datasource added', name: d.name })); }
    if ((m = /^\/api\/datasources\/uid\/([\w-]+)(\/health)?$/.exec(p))) {
      const d = V.ds.find(x => x.uid === m[1]); act.uid = m[1];
      if (m[2]) { act.what = 'test'; if (!d) return msg(404, 'Unable to load datasource metadata', { no: 'uid' }); const e = reach(X, d); if (e) return reply(400, J({ message: `Post "${d.url}/api/v1/query": ${e} - There was an error returned querying the Prometheus API.`, status: 'ERROR' }), { no: 'mort' }); return reply(200, '{"details":{"application":"Prometheus","features":{"rulerApiEnabled":false}},"message":"Successfully queried the Prometheus API.","status":"OK"}'); }
      if (r.m === 'DELETE') { act.what = 'retrait'; if (!d) return msg(404, 'Data source not found', { no: 'uid' }); if (d.ro) return msg(403, 'Cannot delete read-only data source', { no: 'lecture' }); save({ ds: V.ds.filter(x => x !== d) }); return reply(200, J({ id: d.id, message: 'Data source deleted' })); }
      act.what = 'source'; if (!d) return msg(404, 'Data source not found', { no: 'uid' }); return reply(200, J({ ...DS(d), basicAuthUser: '', withCredentials: false, isDefault: d.def, jsonData: {}, secureJsonFields: {}, version: 1, readOnly: d.ro, apiVersion: '' }));
    }
    if ((m = /^\/api\/datasources\/proxy\/uid\/([\w-]+)(\/.*)$/.exec(p))) { act.what = 'proxy'; act.uid = m[1]; const d = V.ds.find(x => x.uid === m[1]); if (!d) unsure('proxy vers une source absente'); if (reach(X, d)) return reply(502, '', { no: 'mort' }); act.sub = {}; const x = promApi(X, { ...r, path: m[2] }, act.sub); return x; }
    if (p === '/api/search') { act.what = 'recherche'; const w = (r.q.query || '').toLowerCase(), L = boards(S).filter(b => b.o.title.toLowerCase().includes(w)); act.v = L.map(b => b.o.title); act.w = r.q.query; return reply(200, J(L.map(b => ({ id: HOLE, uid: b.o.uid, orgId: 1, title: b.o.title, uri: 'db/' + slug(b.o.title), url: `/d/${b.o.uid}/${slug(b.o.title)}`, slug: '', type: 'dash-db', tags: b.o.tags || [], isStarred: false, sortMeta: 0, isDeleted: false })))); }
    if ((m = /^\/api\/dashboards\/uid\/([\w-]+)$/.exec(p))) { const b = boards(S).find(x => x.o.uid === m[1]); act.uid = m[1]; act.what = r.m === 'DELETE' ? 'effacer' : 'tableau'; if (!b) return msg(404, 'Dashboard not found', { no: 'uid' }); if (r.m === 'DELETE') return msg(400, 'provisioned dashboard cannot be deleted', { no: 'fichier' }); act.o = b.o; const o = b.o; return reply(200, J({ meta: { type: 'db', slug: slug(o.title), url: `/d/${o.uid}/${slug(o.title)}`, version: 1, provisioned: true, provisionedExternalId: b.p.split('/').pop(), created: HOLE }, dashboard: { id: HOLE, ...B.sorted(o), version: 1 } })); }
    if (p === '/api/ds/query' && r.m === 'POST') {
      act.what = 'ds'; const o = json(), qs = o.queries || unsure('queries'), res = {}; if (qs.length !== 1 || !qs[0].instant) unsure('requête de panneau'); const y = qs[0], d = V.ds.find(x => x.uid === (y.datasource || {}).uid); if (!d) return reply(404, '{"message":"Data source not found"}', { no: 'uid' });
      act.src = y.expr; const e = reach(X, d), id = y.refId; act.sub = { Q: {} }; if (e) return reply(502, J({ results: { [id]: { error: `Post "${d.url}/api/v1/query": ${e}`, errorSource: 'downstream', status: 502, frames: [] } } }), { no: 'mort' });
      const x = promql(X, y.expr, S.at, act.sub.Q), ran = `Expr: ${y.expr}\nStep: 15s`, none = { schema: { refId: id, meta: { typeVersion: [0, 0], custom: { calculatedMinStep: 15000 }, executedQueryString: ran }, fields: [] }, data: { values: [] } };
      if (x.exec) unsure('erreur de calcul'); if (x.bad) { res[id] = { error: `bad_data: ${x.bad}`, errorSource: 'downstream', status: 400, frames: [none] }; return reply(400, J({ results: res })); } if (x.r.type !== 'vector') unsure('type de réponse');
      const face = l => { const n = l.__name__ || '', z = Object.keys(l).filter(k => k !== '__name__').sort().map(k => `${k}=${J(l[k])}`).join(', '); return n + (z ? `{${z}}` : ''); }, ms = Math.round(S.at * 1000);
      res[id] = { status: 200, frames: x.r.v.length ? x.r.v.map((s, i) => ({ schema: { refId: id, meta: { type: 'numeric-multi', typeVersion: [0, 1], custom: { ...(i ? {} : { calculatedMinStep: 15000 }), resultType: 'vector' }, ...(i ? {} : { executedQueryString: ran }) }, fields: [{ name: 'Time', type: 'time', typeInfo: { frame: 'time.Time' }, config: { interval: 15000 } }, { name: s.l.__name__ || 'Value', type: 'number', typeInfo: { frame: 'float64' }, labels: vlabels(s.l), config: { displayNameFromDS: face(s.l) || y.expr } }] }, data: { values: [[ms], [Number.isFinite(s.v) ? s.v : null]] } })) : [none] }; return reply(200, J({ results: res }));
    }
    if (/^\/api\/(rien|inconnu|test)/.test(p)) return reply(404, '{"message":"Not found"}\n', { lost: true }); return unsure('API de Grafana ' + p);
  }
  const reach = (X, d) => { const m = /^http:\/\/(localhost|127\.0\.0\.1):(\d+)$/.exec(d.url) || unsure('adresse de la source'), k = byPort(X.S, Number(m[2])); if (k && k !== 'pr') unsure('source'); return k ? null : `dial tcp ${m[1] === 'localhost' ? '[::1]' : '127.0.0.1'}:${m[2]}: connect: connection refused`; };

  // Une demande HTTP, quel que soit le programme qui l'envoie
  function http(X, r, act) {
    const S = X.S, k = byPort(S, r.port); act.svc = k || null; if (!k) return null; ready(S, k); const p = r.path;
    if (k.startsWith('ne:')) { act.what = p === '/metrics' ? 'métriques' : 'page'; if (p === '/metrics') { act.F = B.expose(S, r.port, S.at); return reply(200, ends(B.print(act.F))); } return p === '/' ? reply(200, HOLE) : reply(404, '404 page not found\n', { lost: true }); }
    if (k === 'app') { const n = { ...B.now(S, 'app', S.at).n }; if (r.m !== 'GET') unsure('méthode'); act.what = p === '/metrics' ? 'métriques' : 'page'; if (p === '/metrics') { act.F = B.expose(S, 8000, S.at); return reply(200, `# HELP app_requetes_total Requêtes reçues, par chemin.\n# TYPE app_requetes_total counter\n${act.F.length ? ends(B.print(act.F).slice(2)) : ''}`); } const full = r.full; n[full] = (n[full] || 0) + 1; act.n = n[full]; B.note(S, 'app', { ...B.now(S, 'app', S.at), n }); return reply(200, 'ok\n'); }
    if (k === 'pr') return promApi(X, r, act); if (k === 'am') return amApi(X, r, act); if (k === 'gf') return gfApi(X, r, act); return unsure('récepteur');
  }

  const enc = t => encodeURIComponent(t).replace(/%20/g, '+'), dec = t => { try { return decodeURIComponent(t.replace(/\+/g, ' ')); } catch { return unsure('adresse'); } };
  function curl(X, a) {
    const o = { m: null, urls: [], data: [], H: [] };
    for (let i = 0; i < a.length; i++) {
      const w = a[i], val = () => a[++i] ?? unsure('valeur de ' + w);
      if (/^-[sSgGfLi]+$/.test(w)) { if (/[Li]/.test(w)) unsure('curl ' + w); [...w.slice(1)].forEach(c => { o[c] = true; }); } else if (w === '-o') o.o = val(); else if (w === '-w') o.w = val(); else if (w === '-X') o.m = val(); else if (w === '-u') o.u = val(); else if (w === '-H') o.H.push(val()); else if (w === '-d' || w === '--data') o.data.push(val()); else if (w === '--data-urlencode') { const v = val(), e = v.indexOf('='); o.data.push(e < 0 ? enc(v) : `${v.slice(0, e)}=${enc(v.slice(e + 1))}`); } else if (w === '--fail') o.f = true; else if (w === '--silent') o.s = true; else if (w[0] === '-') unsure('curl ' + w); else o.urls.push(w);
    }
    if (!o.urls.length) unsure('adresse'); if (o.o && o.o !== '/dev/null') unsure('-o'); let out = '';
    for (const u of o.urls) {
      const act = push(X, { k: 'http', via: 'curl', url: u }); if (!o.g && /[[\]{}]/.test(u)) { act.glob = true; X.code = 3; if (o.S || !o.s) unsure('curl [3]'); continue; }
      const m = /^(?:http:\/\/)?([\w.-]+)(?::(\d+))?(\/[^?#]*)?(?:\?([^#]*))?$/.exec(u); if (!m) unsure('adresse'); if (!/^(localhost|127\.0\.0\.1|poste)$/.test(m[1])) unsure('réseau'); const body = o.data.join('&'), qs = o.G ? [m[4], body].filter(Boolean).join('&') : m[4] || '';
      const Q = {}; const take = t => t.split('&').filter(Boolean).forEach(x => { const e = x.indexOf('='); Q[dec(e < 0 ? x : x.slice(0, e))] = e < 0 ? '' : dec(x.slice(e + 1)); }), port = Number(m[2] || 80); take(qs); const isJson = o.H.some(h => /content-type:\s*application\/json/i.test(h)); if (o.data.length && !o.G && !isJson) take(body);
      const r = { m: o.m || (o.data.length && !o.G ? 'POST' : 'GET'), path: m[3] || '/', full: (m[3] || '/') + (m[4] ? '?' + m[4] : ''), q: Q, user: o.u, body, port }; Object.assign(act, { port, path: r.path, m: r.m, q: Q });
      if (port === 3000 && r.m === 'POST' && !isJson) unsure('Content-Type'); const z = http(X, r, act);
      if (!z) { act.refused = true; X.code = 7; if (o.S || !o.s) X.err(`curl: (7) Failed to connect to ${m[1]} port ${port} after 0 ms: Couldn't connect to server\n`); if (o.w) out += w1(o.w, '000'); continue; }
      const { status, body: text, ...more } = z; Object.assign(act, { status, body: text, r: more }); X.code = 0; if (o.f && status >= 400) { X.code = 22; if (o.S || !o.s) X.err(`curl: (22) The requested URL returned error: ${status}\n`); } else if (!o.o) out += text; if (o.w) out += w1(o.w, String(status)); if (!o.s && X.piped) unsure('barre de progression');
    }
    return out;
  }
  const w1 = (f, code) => { const t = f.replace(/%\{http_code\}|%\{response_code\}/g, code).replace(/\\n/g, '\n').replace(/\\t/g, '\t'); if (/%\{/.test(t)) unsure('-w'); return t; };

  // ------------------------------------------------------------------------
  // promtool
  // ------------------------------------------------------------------------
  const point = t => String(stamp(t));
  function query(X, url, r, act) { const m = /^(\w+):\/\/([\w.-]+)(?::(\d+))?\/?$/.exec(url); if (!m) return { sch: /^([\w.-]+):/.exec(url)?.[1] || unsure('adresse') }; if (m[1] !== 'http' || !/^(localhost|127\.0\.0\.1)$/.test(m[2])) unsure('adresse'); act.port = Number(m[3] || 80); const k = byPort(X.S, act.port); act.svc = k || null; if (!k) { act.refused = true; return { net: `dial tcp ${m[2] === 'localhost' ? '[::1]' : '127.0.0.1'}:${act.port}: connect: connection refused` }; } if (k !== 'pr') unsure('ce n’est pas Prometheus'); ready(X.S, k); return {}; }
  function promtool(X, a) {
    const S = X.S, bye = t => { X.code = 1; X.err(t + '\n'); return ''; };
    if (a[0] === 'check' && a[1] === 'config') {
      if (a.length !== 3) unsure('promtool'); const f = a[2], act = push(X, { k: 'check', what: 'config', p: f }); if (S.files[path(f)] === undefined) { act.lost = true; return bye(`promtool: error: path '${f}' does not exist, try --help`); }
      X.say(`Checking ${f}\n`); let c; const no = t => { act.err = t; X.err(`  FAILED: ${t}\n`); X.say('\n'); X.code = 1; return ''; }; try { c = B.config(S.files[path(f)]); } catch (e) { if (!e.cfg) throw e; return no(`parsing YAML file ${f}: ${e.cfg}`); }
      for (const r of c.rules) if (S.files[path(r)] === undefined) { act.miss = r; return no(`${J(r)} does not point to an existing file`); } act.rules = c.rules; if (c.rules.length) X.say(`  SUCCESS: ${c.rules.length} rule files found\n`);
      X.say(`${c.rules.length ? ' ' : '  '}SUCCESS: ${f} is valid prometheus config file syntax\n\n`); c.rules.forEach(r => checkRules(X, r, act)); return '';
    }
    if (a[0] === 'check' && a[1] === 'rules') { if (a.length !== 3) unsure('promtool'); const act = push(X, { k: 'check', what: 'rules', p: a[2] }); if (S.files[path(a[2])] === undefined) { act.lost = true; return bye(`promtool: error: path '${a[2]}' does not exist, try --help`); } checkRules(X, a[2], act); return ''; }
    if (a[0] === 'check' && a[1] === 'metrics') { const act = push(X, { k: 'check', what: 'metrics' }), L = lint(X.inp); act.L = L; if (L.length) { X.code = 3; X.err(ends(L.map(x => `${x[0]} ${x[1]}`))); } return ''; }
    if (a[0] === 'check' && a[1] === 'healthy' || a[1] === 'ready') unsure('promtool check ' + a[1]);
    if (a[0] === 'query' && a[1] === 'instant') {
      const time = a.find(x => /^--time/.test(x)); if (time) unsure('--time'); const w = a.slice(2).filter(x => !/^--/.test(x)); if (w.length < a.length - 2) unsure('option'); if (w.length < 2) { push(X, { k: 'usage' }); return bye(`promtool: error: required argument '${w.length ? 'expr' : 'server'}' not provided, try --help`); } if (w.length > 2) { push(X, { k: 'usage', more: w[2] }); return bye(`promtool: error: unexpected ${w[2]}, try --help`); }
      const act = push(X, { k: 'http', via: 'promtool', what: 'query', url: w[0], path: '/api/v1/query', m: 'POST', q: { query: w[1] } }), z = query(X, w[0], null, act); if (z.sch) { act.scheme = z.sch; return bye(`query error: Post "${w[0]}": unsupported protocol scheme "${z.sch}"`); } if (z.net) return bye(`query error: Post "${w[0].replace(/\/$/, '')}/api/v1/query": ${z.net}`);
      act.Q = {}; const x = promql(X, w[1], S.at, act.Q); act.status = x.bad ? 400 : x.exec ? 422 : 200; if (x.bad) return bye(`query error: bad_data: ${x.bad}`); if (x.exec) return bye(`query error: execution: ${x.exec}`); const r = x.r, t = point(S.at);
      if (r.type === 'string') return bye('query error: bad_response: unexpected value type "string"'); if (r.type === 'scalar') return `scalar: ${P.go(r.v)} @[${t}]\n`; return r.v.map(s => `${label(s.l)} =>${r.type === 'vector' ? ` ${P.go(s.v)} @[${t}]` : s.p.map(([k, v]) => `\n${P.go(v)} @[${point(k)}]`).join('')}`).join('\n') + '\n';
    }
    if (a[0] === 'query' && a[1] === 'range') {
      const o = { step: null }, w = a.slice(2).filter(x => { const m = /^--(step|start|end)=(.*)$/.exec(x); if (m) o[m[1]] = m[2]; else if (/^--/.test(x)) unsure('option'); return !m; }); if (w.length !== 2 || !o.step) unsure('promtool query range'); const act = push(X, { k: 'http', via: 'promtool', what: 'query_range', url: w[0], path: '/api/v1/query_range', m: 'POST', q: { query: w[1] } }), z = query(X, w[0], null, act); if (z.sch || z.net) return bye(`query error: Post "${w[0]}/api/v1/query_range": ${z.net || unsure('adresse')}`);
      const b = o.end ? Number(o.end) : S.at, st = B.duration(o.step, () => unsure('step')), from = o.start ? Number(o.start) : b - 300; act.Q = {}; const x = range(X, w[1], from, b, st, act.Q); if (x.bad) return bye(`query error: bad_data: ${x.bad}`); if (x.exec) return bye(`query error: execution: ${x.exec}`); act.status = 200; return x.v.map(s => `${label(s.l)} =>${s.p.map(([k, v]) => `\n${P.go(v)} @[${point(k)}]`).join('')}`).join('\n') + '\n';
    }
    if (a[0] === 'query' && a[1] === 'labels' && a.length === 4) { const act = push(X, { k: 'http', via: 'promtool', what: 'label', url: a[2], path: `/api/v1/label/${a[3]}/values`, m: 'GET', q: {}, n: a[3] }), z = query(X, a[2], null, act); if (z.sch || z.net) unsure('adresse'); promApi(X, { m: 'GET', path: act.path, q: {} }, act); act.status = 200; return ends(act.v); }
    return unsure('promtool ' + a.slice(0, 2).join(' '));
  }
  const label = l => { const n = l.__name__ || '', z = Object.keys(l).filter(k => k !== '__name__').sort().map(k => `${k}=${J(l[k])}`).join(', '); return n && !z ? n : `${n}{${z}}`; };
  function checkRules(X, f, act) {
    X.say(`Checking ${f}\n`); let G; try { G = B.rules(X.S.files[path(f)], f); } catch (e) { if (!e.rule) throw e; act.err = e.rule[0]; act.bad = f; X.err('  FAILED:\n' + ends(e.rule)); X.code = 1; return; }
    const seen = {}, dup = []; G.forEach(g => g.rules.forEach(r => { const k = J([r.name, B.sorted(r.labels)]); if (seen[k]) dup.push(r); seen[k] = 1; })); act.G = G;
    if (dup.length) { act.dup = dup[0].name; X.err(`  FAILED:\nlint error ${dup.length} duplicate rule(s) found.\n${dup.map(r => `Metric: ${r.name}\nLabel(s):\n${Object.keys(r.labels).length ? unsure('étiquettes') : ''}`).join('')}Might cause inconsistency while recording expressions\n\n`); return; } X.say(`  SUCCESS: ${G.reduce((n, g) => n + g.rules.length, 0)} rules found\n\n`);
  }
  // Les conventions de nommage, telles que promtool les vérifie
  const UNITS = { milliseconds: 'seconds', microseconds: 'seconds', nanoseconds: 'seconds', minutes: 'seconds', hours: 'seconds', days: 'seconds', kilobytes: 'bytes', megabytes: 'bytes', gigabytes: 'bytes', bits: 'bytes', percent: 'ratio', percents: 'ratio' }, ABBR = ['s', 'ms', 'us', 'ns', 'sec', 'b', 'kb', 'mb', 'gb', 'tb', 'pb', 'm', 'h', 'd'];
  function lint(text) {
    let F; try { F = B.readExpo(text); } catch (e) { if (!e.expo) throw e; return unsure('texte illisible'); } const out = []; if (/^[^#\n]*\S$/.test(text.split('\n').pop()) && !text.endsWith('\n')) unsure('fin'); const help = new Set([...text.matchAll(/^# HELP (\S+) \S/gm)].map(m => m[1]));
    F.forEach(f => {
      const n = f.n, w = n.split('_'), add = t => out.push([n, t]); if (!help.has(n)) add('no help text');
      const u = w.find(x => UNITS[x]); if (u) add(`use base unit "${UNITS[u]}" instead of "${u}"`);
      if (f.t === 'counter' && !n.endsWith('_total')) add('counter metrics should have "_total" suffix'); if (f.t !== 'counter' && f.t !== 'untyped' && n.endsWith('_total')) add('non-counter metrics should not have "_total" suffix');
      if (!/histogram|summary/.test(f.t) && f.t !== 'untyped') { if (n.endsWith('_bucket')) add('non-histogram metrics should not have "_bucket" suffix'); if (n.endsWith('_count')) add('non-histogram and non-summary metrics should not have "_count" suffix'); if (n.endsWith('_sum')) add('non-histogram and non-summary metrics should not have "_sum" suffix'); }
      const ty = ['counter', 'gauge', 'summary', 'histogram'].find(t => t === f.t && w.includes(t)); if (ty) add(`metric name should not include type '${ty}'`); if (n.includes(':')) add('metric names should not contain \':\''); if (/[a-z][A-Z]/.test(n)) add('metric names should be written in \'snake_case\' not \'camelCase\''); if (w.some(x => ABBR.includes(x.toLowerCase()))) add('metric names should not contain abbreviated units');
    });
    return out.sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1));
  }

  // ------------------------------------------------------------------------
  // amtool
  // ------------------------------------------------------------------------
  const table = (head, rows) => { const all = [head, ...rows], w = head.map((h, i) => Math.max(...all.map(r => [...r[i]].length)) + 2); return ends(all.map(r => r.map((c, i) => c + ' '.repeat(w[i] - [...c].length)).join(''))); }, utc = (t, S) => B.iso(t + (S.sec || 0), false).replace('T', ' ').replace('Z', ' UTC'), mshow = m => `${m.n}${m.op}${J(m.v)}`;
  function amtool(X, a) {
    const S = X.S, bye = (t, act) => { X.code = 1; if (act) act.err = t; X.err(`amtool: error: ${t}\n\n`); return ''; }, o = {}, w = [];
    for (let i = 0; i < a.length; i++) { const m = /^--([\w.-]+)(?:=([\s\S]*))?$/.exec(a[i]), sh = { '-c': 'comment', '-d': 'duration', '-a': 'author', '-o': 'output' }[a[i]]; if (sh) o[sh] = a[++i]; else if (a[i] === '-q') o.q = true; else if (m) { if (/^(silenced|inhibited|active|unprocessed|expired|quiet)$/.test(m[1])) o[m[1]] = true; else if (/^(alertmanager\.url|comment|duration|author|output|config\.file|annotation|start|end)$/.test(m[1])) o[m[1]] = m[2] ?? a[++i]; else unsure('option ' + a[i]); } else if (a[i][0] === '-') unsure('option ' + a[i]); else w.push(a[i]); }
    if (o.quiet) o.q = true; if (o.start || o.end || o.annotation) unsure('option'); const [c, d] = w;
    if (c === 'check-config') {
      const f = w[1] || unsure('fichier'), act = push(X, { k: 'check', what: 'am', p: f }); if (S.files[path(f)] === undefined) { act.lost = true; return bye(`path '${f}' does not exist`); } let C; try { C = B.amConfig(S.files[path(f)]); } catch (e) { if (!e.cfg) throw e; act.err = e.cfg; X.err(`Checking '${f}'  FAILED: ${e.cfg}\n\n`); return bye('failed to validate 1 file(s)'); }
      act.C = C; return `Checking '${f}'  SUCCESS\nFound:\n - global config\n - route\n - ${C.inh.length} inhibit rules\n - ${C.receivers.length} receivers\n - 0 templates\n\n`;
    }
    if (c === 'config' && d === 'routes' && o['config.file']) {
      const f = o['config.file'], t = S.files[path(f)]; if (t === undefined) unsure('fichier'); let C; try { C = B.amConfig(t); } catch (e) { if (!e.cfg) throw e; return bye(e.cfg, push(X, { k: 'check', what: 'am', p: f })); } if (w[2] === 'test') { const l = Object.fromEntries(w.slice(3).map(x => { const m = /^(\w+)=(.*)$/.exec(x) || unsure('étiquette'); return [m[1], m[2]]; })), r = B.pick(C.root, l); push(X, { k: 'route', l, to: r.to, p: f }); return r.to + '\n'; }
      if (w[2] === 'show') { push(X, { k: 'route', all: C, p: f }); if (C.root.kids.length) unsure('arbre'); return `Routing tree:\n.\n└── default-route  receiver: ${C.root.to}\n\n`; } unsure('routes');
    }
    const url = o['alertmanager.url'] || (S.files[AMTOOL] !== undefined ? YA(X, AMTOOL)['alertmanager.url'] : undefined), act = push(X, { k: 'am', what: `${c} ${d || ''}`.trim(), o, url, saved: !o['alertmanager.url'] }); if (!url) { act.lost = 'url'; X.code = 1; act.err = 'url'; X.err('amtool: error: required flag --alertmanager.url not provided\n'); return ''; }
    const m = /^http:\/\/(localhost|127\.0\.0\.1):(\d+)\/?$/.exec(url) || unsure('adresse'), q = { active: true, inhibited: false, silenced: false, unprocessed: false };
    if (c === 'alert' && (!d || d === 'query' || d === 'add') || c === 'silence' && /^(add|query|expire)$/.test(d || '')) act.ok = 1; else unsure('amtool ' + w.join(' ')); if (o.silenced || o.inhibited || o.unprocessed || o.active) { q.active = !!o.active; ['inhibited', 'silenced', 'unprocessed'].forEach(k => { q[k] = !!o[k]; }); }
    const dead = byPort(S, Number(m[2])) !== 'am'; if (dead) { act.refused = true; if (c !== 'alert' || d === 'add') unsure('message de connexion'); return bye(`Get "${url.replace(/\/$/, '')}/api/v2/alerts?active=${q.active}&inhibited=${q.inhibited}&silenced=${q.silenced}&unprocessed=${q.unprocessed}": dial tcp ${m[1] === 'localhost' ? '[::1]' : '127.0.0.1'}:${m[2]}: connect: connection refused`, act); }
    ready(S, 'am'); const match = L => L.map((x, i) => (!i && /^[\w-]+$/.test(x) ? { n: 'alertname', op: '=', v: x } : B.matcher(x))), A = B.alertmanager(S); act.am = A;
    if (c === 'alert' && d === 'add') { const l = Object.fromEntries(w.slice(2).map((x, i) => { const z = /^(\w+)=(.*)$/.exec(x); return z ? [z[1], z[2]] : i ? unsure('étiquette') : ['alertname', x]; })); S.am.add.push({ l, ann: {}, t: B.r3(S.at) }); act.l = l; return ''; }
    if (c === 'alert') {
      if (o.q) unsure('-q'); const M = match(w.slice(2)); act.M = M; const L = A.got.filter(x => B.fits(M, x.l) && (x.sil.length || x.inh ? x.sil.length && q.silenced || x.inh && q.inhibited : q.active)).sort((x, y) => x.from - y.from); act.L = L; const st = x => (x.sil.length || x.inh ? 'suppressed' : 'active');
      if (o.output === 'json') return J(L.map(x => amAlert(x, A))).replace(/&/g, '\\u0026') + '\n'; if (o.output === 'extended') return table(['Labels', 'Annotations', 'Starts At', 'Ends At', 'Generator URL', 'State'], L.map(x => [Object.entries(vlabels(x.l)).map(([k, v]) => `${k}=${J(v)}`).join(' '), Object.entries(vlabels(x.ann || {})).map(([k, v]) => `${k}=${J(v)}`).join(' '), utc(x.from, S), utc(x.hand ? x.from + 300 : x.last + 240, S), x.gen ? B.url(x.gen) : '', st(x)])); if (o.output && o.output !== 'simple') unsure('-o');
      return table(['Alertname', 'Starts At', 'Summary', 'State'], L.map(x => [x.l.alertname || '', utc(x.from, S), (x.ann || {}).summary || '', st(x)]));
    }
    if (d === 'add') { if (!w.slice(2).length) return bye('no matchers specified', act); if (!o.comment) return bye('comment required by config', act); const n = B.duration(o.duration || '1h', e => { act.err = e; return null; }); if (n === null) return bye(act.err, act); const s = { id: S.am.next || uuid(S), m: match(w.slice(2)), from: B.r3(S.at), to: B.r3(S.at + n), who: o.author || 'root', why: o.comment }; if (!S.am.next) X.soft = true; delete S.am.next; S.am.sil.push(s); act.s = s; act.hit = A.got.filter(x => B.fits(s.m, x.l)); return s.id + '\n'; }
    if (d === 'query') { const M = match(w.slice(2)), L = S.am.sil.filter(s => (silState(s, S.at) === 'expired') === !!o.expired && M.every(x => s.m.some(y => mshow(y) === mshow(x)))).sort((x, y) => x.to - y.to); act.S1 = L; if (o.q) return ends(L.map(s => s.id)); if (o.output && o.output !== 'simple') unsure('-o'); return table(['ID', 'Matchers', 'Ends At', 'Created By', 'Comment'], L.map(s => [s.id, s.m.map(mshow).join('  '), utc(s.to, S), s.who, s.why])); }
    const ids = w.slice(2); if (!ids.length) return bye('no silence IDs specified', act); act.ids = []; for (const id of ids) { const s = S.am.sil.find(x => x.id === id && silState(x, S.at) !== 'expired'); if (!s) return bye('[DELETE /silence/{silenceID}][404] deleteSilenceNotFound', act); s.to = B.r3(S.at); act.ids.push(id); act.s = s; } return '';
  }

  // ------------------------------------------------------------------------
  // Les commandes ordinaires. Chacune rend sa sortie ; X.inp est ce qui arrive par le tube
  // ------------------------------------------------------------------------
  const bre = (t, ext, i) => { const j = ext ? t : t.replace(/\\([|(){}+?])|([|(){}+?])/g, (m, a, b) => (a ? a : '\\' + b)); try { return new RegExp(j, i ? 'i' : ''); } catch { return unsure('expression régulière'); } };
  function source(X, name, files, last) {
    if (!files.length) return X.inp; if (files.length > 1) unsure(name + ' : plusieurs fichiers'); const t = fileOf(X, files[0]); if (t === undefined) { if (isDir(X, files[0])) unsure('dossier'); X.code = name === 'grep' ? 2 : 1; X.err(`${name}: ${name === 'head' || name === 'tail' ? `cannot open '${files[0]}' for reading` : files[0]}: No such file or directory\n`); return null; } push(X, { k: 'look', p: path(files[0]), by: last || name }); return t;
  }
  const count = a => { let n = 10; const f = []; for (let i = 0; i < a.length; i++) { const m = /^-(?:n)?(\d+)$/.exec(a[i]); if (m) n = Number(m[1]); else if (a[i] === '-n') n = /^\d+$/.test(a[i + 1]) ? Number(a[++i]) : unsure('-n'); else if (a[i][0] === '-') unsure('option'); else f.push(a[i]); } return [n, f]; };
  const RUN = {
    cat(X, a) { if (a.some(x => x[0] === '-')) unsure('cat -'); if (!a.length) return X.inp; return a.map(f => { const t = fileOf(X, f); if (t === undefined) { if (isDir(X, f)) unsure('dossier'); X.code = 1; X.err(`cat: ${f}: No such file or directory\n`); return ''; } push(X, { k: 'look', p: path(f), by: 'cat' }); return t; }).join(''); },
    echo(X, a) { let n = false; if (a[0] === '-n') { n = true; a = a.slice(1); } if (/^-e/.test(a[0])) unsure('echo -e'); return a.join(' ') + (n ? '' : '\n'); },
    grep(X, a) {
      const o = { A: 0, B: 0 }; let re = null; const f = []; for (let i = 0; i < a.length; i++) { let m; if ((m = /^-([ABC])(\d*)$/.exec(a[i]))) { const n = Number(m[2] || a[++i]); if (m[1] !== 'B') o.A = n; if (m[1] !== 'A') o.B = n; } else if (a[i] === '-e') re = a[++i]; else if (/^-[cEvioqnFh]+$/.test(a[i])) [...a[i].slice(1)].forEach(c => { o[c] = true; }); else if (a[i][0] === '-' && a[i].length > 1) unsure('grep ' + a[i]); else if (re === null) re = a[i]; else f.push(a[i]); }
      if (re === null) unsure('grep'); const t = source(X, 'grep', f); if (t === null) return ''; const R = bre(o.F ? re.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&') : re, o.E || o.F, o.i), L = lines(t), hit = L.map(l => R.test(l) !== !!o.v), n = hit.filter(Boolean).length; X.code = n ? 0 : 1; X.re = re; X.kept = n; if (o.q) return ''; if (o.c) return n + '\n';
      if (o.o) { const G = new RegExp(R.source, R.flags + 'g'); return ends(L.filter((l, i) => hit[i]).flatMap(l => l.match(G).filter(Boolean))); } const keep = new Set(); hit.forEach((h, i) => { if (h) for (let k = i - o.B; k <= i + o.A; k++) if (k >= 0 && k < L.length) keep.add(k); });
      const out = []; let prev = null; [...keep].sort((x, y) => x - y).forEach(i => { if ((o.A || o.B) && prev !== null && i > prev + 1) out.push('--'); out.push((o.n ? `${i + 1}${hit[i] ? ':' : '-'}` : '') + L[i]); prev = i; }); return ends(out);
    },
    head(X, a) { const [n, f] = count(a), t = source(X, 'head', f); return t === null ? '' : ends(lines(t).slice(0, n)); },
    tail(X, a) { const [n, f] = count(a), t = source(X, 'tail', f); return t === null ? '' : ends(lines(t).slice(-n)); },
    wc(X, a) { if (a[0] !== '-l') unsure('wc'); const t = source(X, 'wc', a.slice(1)); return t === null ? '' : `${(t.match(/\n/g) || []).length}${a[1] ? ' ' + a[1] : ''}\n`; },
    sort(X, a) { const o = {}, f = []; let k = 0; a.forEach(x => { let m; if ((m = /^-k(\d+)([nr]*)$/.exec(x))) { k = Number(m[1]); [...m[2]].forEach(c => { o[c] = true; }); } else if (/^-[nru]+$/.test(x)) [...x.slice(1)].forEach(c => { o[c] = true; }); else if (x[0] === '-') unsure('sort ' + x); else f.push(x); }); const t = source(X, 'sort', f); if (t === null) return ''; const key = l => (k ? l.trim().split(/\s+/).slice(k - 1).join(' ') : l), num = l => parseFloat(key(l)) || 0, by = (x, y) => (x < y ? -1 : x > y ? 1 : 0); let L = lines(t).sort((x, y) => { const d = o.n ? num(x) - num(y) : by(key(x), key(y)); return (o.r ? -1 : 1) * (d || by(x, y)); }); if (o.u) L = L.filter((x, i) => !i || x !== L[i - 1]); return ends(L); },
    uniq(X, a) { const c = a[0] === '-c'; if (a.length > (c ? 1 : 0)) unsure('uniq'); const G = []; lines(X.inp).forEach(l => { const p = G[G.length - 1]; if (p && p[0] === l) p[1]++; else G.push([l, 1]); }); return ends(G.map(([l, n]) => (c ? `${String(n).padStart(7)} ${l}` : l))); },
    awk(X, a) { const m = /^\{ ?print ((?:\$\d+|\$NF)(?:, ?(?:\$\d+|\$NF))*) ?\}$/.exec(a[0] || ''); if (!m || a.length > 1) unsure('awk'); const c = m[1].split(/, ?/); return ends(lines(X.inp).map(l => { const w = l.trim().split(/\s+/); return c.map(k => (k === '$0' ? l : k === '$NF' ? w[w.length - 1] : w[Number(k.slice(1)) - 1]) ?? '').join(' '); })); },
    cut(X, a) { const t = a.join(' '), m = /^-d ?(.) -f ?(\d+)$/.exec(t); if (!m) unsure('cut'); return ends(lines(X.inp).map(l => (l.includes(m[1]) ? l.split(m[1])[Number(m[2]) - 1] ?? '' : l))); },
    sed(X, a) {
      const inPlace = a[0] === '-i', w = inPlace ? a.slice(1) : a, m = /^s([/|#])((?:\\.|(?!\1).)*)\1((?:\\.|(?!\1).)*)\1(g?)$/.exec(w[0] || ''); if (!m || w.length !== (inPlace ? 2 : w.length)) unsure('sed'); if (/\\[1-9]|&/.test(m[3])) unsure('sed'); const R = new RegExp(bre(m[2].replace(/\\([/|#])/g, '$1'), false).source, m[4]), by = m[3].replace(/\\(.)/g, '$1'), f = w[1], t = f === undefined ? X.inp : fileOf(X, f); if (t === undefined) { X.code = 2; X.err(`sed: can't read ${f}: No such file or directory\n`); return ''; }
      const out = ends(lines(t).map(l => l.replace(R, () => by))); if (!inPlace) return out; const old = t; put(X, f, out); push(X, { k: 'write', p: path(f), old, sed: true, same: old === out }); return '';
    },
    seq(X, a) { const [x, y] = a.length > 1 ? a.map(Number) : [1, Number(a[0])]; if (!(y - x < 200)) unsure('seq'); return ends(Array.from({ length: Math.max(0, y - x + 1) }, (_, i) => String(x + i))); },
    date(X, a) { if (a.length !== 1 || a[0] !== '+%s') unsure('date'); return Math.floor(X.S.at) + '\n'; },
    sleep(X, a) { const n = Number(a[0]); if (!(n >= 0 && n <= 300)) unsure('sleep'); push(X, { k: 'sleep', n, from: X.S.at }); X.S.at = B.r3(X.S.at + n); return ''; },
    true: () => '', false: X => { X.code = 1; return ''; },
    mkdir(X, a) { const p = a[0] === '-p' ? a.slice(1) : a; p.forEach(d => { const q = path(d); if (isDir(X, q)) { if (a[0] !== '-p') { X.code = 1; X.err(`mkdir: cannot create directory '${d}': File exists\n`); } } else X.S.dirs.push(q); push(X, { k: 'mkdir', p: q }); }); return ''; },
    rm(X, a) { const f = a.filter(x => !/^-[rf]+$/.test(x)), force = a.some(x => /^-.*f/.test(x)); if (a.some(x => /^-.*r/.test(x))) unsure('rm -r'); f.forEach(x => { const p = path(x); if (X.S.files[p] === undefined) { if (!force) { X.code = 1; X.err(`rm: cannot remove '${x}': No such file or directory\n`); } return; } if (tracked(p)) B.track(X.S, p, null); const old = X.S.files[p]; delete X.S.files[p]; const d = p.split('/').slice(0, -1).join('/'); if (d && !X.S.dirs.includes(d)) X.S.dirs.push(d); push(X, { k: 'rm', p, old }); }); return ''; },
    mv(X, a) { if (a.length !== 2 || a[0][0] === '-') unsure('mv'); const [p, q] = a.map(path), t = X.S.files[p]; if (t === undefined || isDir(X, q)) unsure('mv'); const old = X.S.files[q] ?? null, d = p.split('/').slice(0, -1).join('/'); if (d && !X.S.dirs.includes(d)) X.S.dirs.push(d); if (tracked(p)) B.track(X.S, p, null); delete X.S.files[p]; put(X, q, t); push(X, { k: 'mv', p, q, old }); return ''; },
    cp(X, a) { if (a.length !== 2 || a[0][0] === '-') unsure('cp'); const t = X.S.files[path(a[0])]; if (t === undefined || isDir(X, a[1])) unsure('cp'); const old = X.S.files[path(a[1])] ?? null; put(X, a[1], t); push(X, { k: 'write', p: path(a[1]), old, from: path(a[0]) }); return ''; },
    ls(X, a) { if (a.length > 1 || /^-/.test(a[0] || '')) unsure('ls'); const d = path(a[0] || '.'), S = X.S; if (d === 'data/snapshots') { push(X, { k: 'ls', p: d }); if (!(S.snaps || []).length) { X.code = 2; X.err('ls: cannot access \'data/snapshots\': No such file or directory\n'); return ''; } return ends(S.snaps.map(() => HOLE)); } if (d === 'data') { push(X, { k: 'ls', p: d }); if (!isDir(X, 'data')) unsure('data'); return ends(['chunks_head', 'lock', 'queries.active', ...((S.snaps || []).length ? ['snapshots'] : []), 'wal']); } if (S.files[d] !== undefined) return a[0] + '\n'; if (!isDir(X, d)) { X.code = 2; X.err(`ls: cannot access '${a[0]}': No such file or directory\n`); return ''; } const pre = d === '.' ? '' : d + '/', L = new Set([...Object.keys(S.files), ...S.dirs].filter(p => p.startsWith(pre) && p !== d && !/^[/~]/.test(p)).map(p => p.slice(pre.length).split('/')[0])); push(X, { k: 'ls', p: d }); return ends([...L].sort()); },
    du(X, a) { if (a.join(' ') !== '-sh data') unsure('du'); push(X, { k: 'du' }); return `${HOLE}\tdata\n`; },
    jq(X, a) {
      const o = {}; let f = null; const files = []; a.forEach(x => { if (/^-[rcen]+$/.test(x)) { if (/n/.test(x)) unsure('jq -n'); [...x.slice(1)].forEach(c => { o[c] = true; }); } else if (x[0] === '-') unsure('jq ' + x); else if (f === null) f = x; else files.push(x); }); if (f === null) f = '.'; if (files.length > 1) unsure('jq'); let t = X.inp; const act = push(X, { k: 'jq', f, p: files[0] && path(files[0]) });
      if (files.length) { t = fileOf(X, files[0]); if (t === undefined) { X.code = 2; act.lost = true; X.err(`jq: error: Could not open file ${files[0]}: No such file or directory\n`); return ''; } } if (t.includes(HOLE) && /\b(length|keys|to_entries|sort(_by)?|group_by|unique(_by)?|min(_by)?|max(_by)?|add)\b/.test(f)) unsure('calcul sur une valeur inconnue');
      const r = MonJq.apply(f, t, { raw: o.r, compact: o.c, file: files[0], exit: o.e }); X.code = r.code; act.out = r.out; if (r.err.length) { act.err = r.err.join('\n'); X.err(ends(r.err)); } return ends(r.out);
    },
    node_exporter: nodeExporter, prometheus, alertmanager: amServer, python3: python, grafana, pkill, curl, promtool, amtool,
    bash(X, a) { if (a.length !== 1) unsure('bash'); const t = X.S.files[path(a[0])]; if (t === undefined) unsure('script absent'); push(X, { k: 'script', p: path(a[0]), t }); return script(X, t); }
  };
  const SERVER = /^(node_exporter|prometheus|alertmanager|python3|grafana)$/, FILTER = /^(grep|head|tail|wc|sort|uniq|awk|cut|sed)$/;

  // ------------------------------------------------------------------------
  // Exécution
  // ------------------------------------------------------------------------
  function calc(X, t) { const v = t.replace(/\$\(([^()]*(?:\([^()]*\))?[^()]*)\)/g, (m, c) => sub(X, c)).replace(/\$?([A-Za-z_]\w*)/g, (m, n) => X.env[n] ?? X.S.vars[n] ?? '0'); if (!/^[\d\s+\-*/%()]+$/.test(v)) unsure('calcul'); let i = 0; const T = v.match(/\d+|[+\-*/%()]/g), atom = () => { const x = T[i++]; if (x === '(') { const r = sum(); i++; return r; } if (x === '-') return -atom(); return Number(x); }, mul = () => { let l = atom(); while (/^[*/%]$/.test(T[i] || '')) { const op = T[i++], r = atom(); l = op === '*' ? l * r : op === '/' ? Math.trunc(l / r) : l % r; } return l; }, sum = () => { let l = mul(); while (/^[+-]$/.test(T[i] || '')) { const op = T[i++], r = mul(); l = op === '+' ? l + r : l - r; } return l; }; return String(sum()); }
  function sub(X, src) { const keep = [X.out, X.inp, X.sayTo]; X.out = []; X.inp = ''; script(X, src, true); const t = X.out.map(x => x[1]).join(''); [X.out, X.inp, X.sayTo] = keep; return t.replace(/\n+$/, ''); }
  const part = (X, p) => (p.k === 's' ? p.v : p.k === 'c' ? sub(X, p.v) : p.k === 'a' ? calc(X, p.v) : p.v === '?' ? String(X.code) : X.env[p.v] ?? X.S.vars[p.v] ?? ({ HOME, USER: 'root', PWD: CWD }[p.v] || ''));
  const flat = (X, w) => w.map(p => part(X, p)).join('');
  function expand(X, w) {
    const out = ['']; let some = w.some(p => p.q || p.k === 's' && p.v); const bare = w.length === 1 && w[0].k === 's' && !w[0].q ? w[0].v : null;
    if (bare && /[*?[]/.test(bare) && !/[=:]/.test(bare)) { const re = new RegExp(`^${bare.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]')}$`), hit = Object.keys(X.S.files).filter(p => re.test(p)).sort(); return hit.length ? hit : [bare]; } if (bare && /^\{.*,.*\}$|\w\{.*,.*\}/.test(bare)) unsure('accolades');
    w.forEach(p => { const v = part(X, p); if (p.q || p.k === 's') { out[out.length - 1] += v; return; } const f = v.split(/[ \t\n]+/); out[out.length - 1] += f[0]; f.slice(1).forEach(x => out.push(x)); if (v.trim()) some = true; }); if (some && w[0] && w[0].k === 's' && !w[0].q && /^~\//.test(out[0])) out[0] = HOME + out[0].slice(1); return some ? out.filter((x, i) => x !== '' || i === 0) : [];
  }
  // Une commande : rend ce qui part dans le tube
  function one(X, c, inp, last, bg) {
    const S = X.S, to = c.re.find(r => r.t === '>' || r.t === '>>' || r.t === '&>'), join = c.re.some(r => r.t === '2>&1' || r.t === '&>'), drop = c.re.find(r => r.t === '2>'), from = c.re.find(r => r.t === '<'), doc = c.re.find(r => r.t === '<<'); if (drop && flat(X, drop.to) !== '/dev/null') unsure('2> fichier');
    if (doc) inp = doc.raw ? doc.text : doc.text.replace(/\$\(([^)]*)\)|\$(\w+)/g, (m, a, b) => (a ? sub(X, a) : part(X, { k: 'v', v: b }))); if (from) { inp = fileOf(X, flat(X, from.to)) ?? unsure('fichier lu'); push(X, { k: 'look', p: path(flat(X, from.to)), by: '<' }); }
    const at = X.acts.length, keep = { inp: X.inp, say: X.say, err: X.err, bg: X.bg, piped: X.piped, env: X.env }; let out = ''; X.inp = inp; X.bg = bg; X.piped = !last; X.say = t => { out += t; }; X.err = t => { if (join) out += t; else if (!drop) keep.err(t); }; X.code = 0;
    if (c.loop) { const old = X.env; c.over.flatMap(w => expand(X, w)).forEach(v => { X.env = { ...X.env, [c.loop]: v }; const o = X.out; X.out = []; X.inp = ''; play(X, c.body); out += X.out.map(x => x[1]).join(''); X.out = o; }); X.env = old; } else if (!c.words.length) c.set.forEach(([n, w]) => { S.vars[n] = flat(X, w); push(X, { k: 'var', n, v: S.vars[n] }); }); else {
      X.env = { ...X.env, ...Object.fromEntries(c.set.map(([n, w]) => [n, flat(X, w)])) }; const [name, ...a] = c.words.flatMap(w => expand(X, w)), f = Object.hasOwn(RUN, name) ? RUN[name] : null; if (!f) unsure('commande ' + name); if (bg && !SERVER.test(name)) unsure('tâche de fond');
      const before = X.acts.length, t = f(X, a) || ''; out += t; if (FILTER.test(name) && !(name === 'sed' && a[0] === '-i')) push(X, { k: 'filter', name, args: a, in: X.acts.length > before && X.acts[before].k === 'look' ? fileOf(X, X.acts[before].p) : inp, out, kept: X.kept }); else if (name === 'echo' && !to) push(X, { k: 'echo', out }); if (!SERVER.test(name) && name !== 'sleep' && !/^(echo|cat|true|date|seq)$/.test(name)) S.at = B.r3(S.at + 0.004);
    }
    if (to) { const p = flat(X, to.to); if (p !== '/dev/null' && !(bg && /\.log$/.test(p))) { const key = path(p), old = S.files[key]; put(X, p, (to.t === '>>' ? old || '' : '') + out); if (S.files[key] !== undefined) push(X, { k: 'write', p: key, old: old ?? null, more: to.t === '>>', from: c.words.length ? flat(X, c.words[0]) : '' }); } out = ''; }
    X.acts.slice(at).forEach(x => { x.src = x.src || c.src; if (!x.S) x.S = copy(S); }); Object.assign(X, keep); return out;
  }
  function play(X, L) { L.forEach(({ link, pipe, bg }) => { if (link === '&&' && X.code || link === '||' && !X.code) return; if (bg && pipe.length > 1) unsure('tube en tâche de fond'); let data = ''; pipe.forEach((c, i) => { const n = X.acts.length; data = one(X, c, data, i === pipe.length - 1, bg); if (i < pipe.length - 1) X.acts.slice(n).slice(-1).forEach(a => { a.piped = true; }); }); if (bg) X.code = 0; X.out.push([1, data]); }); }
  function script(X, t, quiet) { const was = X.err; if (!quiet) X.err = s => { X.out.push([2, s]); }; const o = X.out; X.out = quiet ? X.out : []; if (!quiet) X.err = was; play(X, read(t)); if (quiet) return ''; const r = X.out.map(x => x[1]).join(''); X.out = o; return r; }
  function execute(cmd, S0) {
    const X = { S: copy(S0), acts: [], out: [], code: 0, inp: '', env: {}, soft: false }; X.say = t => { X.out.push([1, t]); }; X.err = t => { X.out.push([2, t]); }; play(X, read(cmd));
    if (X.started) X.S.at = B.r3(Math.max(X.S.at, X.started) + 0.1); X.S.at = B.r3(X.S.at + 0.02); return X;
  }
  function run(cmd, S0) {
    try {
      const X = execute(cmd, S0), t = X.out.map(x => x[1]).join(''); if (t.includes(HOLE)) unsure('une mesure propre à la machine'); if (Object.values(X.S.files).some(f => f.includes(HOLE))) unsure('une valeur inconnue dans un fichier'); const T = t.split('\n').map(l => l.replace(/[ \t]+$/, '')); while (T.length && T[T.length - 1] === '') T.pop();
      return { state: X.S, out: T, acts: X.acts, sure: true, exact: !X.soft && !X.loose, code: X.code };
    } catch (e) { if (!e.unsure) throw e; return { state: copy(S0), out: [], acts: [], sure: false, exact: false, why: e.message, code: 0 }; }
  }
  // Pour les étapes d'une leçon : la vraie sortie est connue, seuls l'état et le récit comptent
  function replay(cmd, S0) { try { const X = execute(cmd, S0); return { state: X.S, acts: X.acts, sure: true, code: X.code, out: X.out.map(x => x[1]).join('') }; } catch (e) { if (!e.unsure) throw e; return { state: copy(S0), acts: [], sure: false, why: e.message, out: '' }; } }

  return { run, replay, read, empty, alive, byPort, nameOf, portOf, targetList, liveAlerts, boards, silState, mshow, label, utc, span, path, HOOKLOG, AMTOOL, SVC };
})();
