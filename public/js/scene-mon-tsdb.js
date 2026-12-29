// ==========================================================================
// DEVARENA - SCÈNE VIVANTE MONITORING : LE TEMPS QUI PASSE
// Ce que Prometheus a collecté, recalculé à la demande : qui écoutait sur quel port, à quels instants une collecte a eu lieu,
// ce qu'elle a rapporté, ce que les règles ont calculé, ce qu'Alertmanager a reçu et envoyé.
// Les valeurs viennent de vrais relevés (scene-mon-data.js) ; entre deux relevés et après le dernier, elles sont prolongées.
//
// L'état garde seulement un journal : S.log = [[instant, clé, valeur]], avec pour clés
//   ne:<port> (options de node_exporter), app (compteurs), pr (Prometheus : configuration, règles, options), am (Alertmanager),
//   f:<fichier> ([texte, date] ; texte = 1 : la version actuelle, lue dans S.files), hook (récepteur de webhooks), et S.off (instant de la première collecte de chaque cible, relevé).
// Dépend de scene-mon-data.js, scene-mon-promql.js et scene-ans-text.js (lecture du YAML).
// ==========================================================================

const MonTsdb = (() => {
  const P = MonPromql;
  const unsure = why => { throw Object.assign(new Error(why), { unsure: true }); };
  const BASE = 1797000000, HOST = 'poste', HOLE = '\uE000'; // HOLE : une valeur propre à la machine ; si elle arrive à l'écran, la réponse n'est pas calculable
  const r3 = t => Math.round(t * 1000) / 1000;
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ h >>> 13) >>> 0) / 4294967296; };

  // ------------------------------------------------------------------------
  // Le format d'exposition : lecture et écriture
  // ------------------------------------------------------------------------
  // Nombre écrit comme l'exposition Go : avec un exposant à partir d'un million
  function sci(v) {
    if (!Number.isFinite(v)) return P.go(v);
    const e = v === 0 ? 0 : Number(v.toExponential().split('e')[1]);
    if (e < -4 || e >= 6 && v.toExponential().split('e')[0].replace(/[-.]/g, '').length <= 21 && e >= Math.max(6, 0)) { const [m, x] = v.toExponential().split('e'); return `${m}e${x[0]}${x.slice(1).padStart(2, '0')}`; }
    return P.go(v);
  }
  const LAB = /([a-zA-Z_]\w*)="((?:[^"\\]|\\.)*)"/g;
  const labels = t => { const o = {}; for (const m of t.matchAll(LAB)) o[m[1]] = m[2].replace(/\\(.)/g, (x, c) => (c === 'n' ? '\n' : c)); return o; };
  const inner = l => Object.keys(l).filter(k => k !== '__name__').sort().map(k => `${k}="${String(l[k]).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`).join(',');
  const TYPES = { c: 'counter', g: 'gauge', s: 'summary', h: 'histogram', u: 'untyped' };
  // Les relevés compacts : « nom|type|aide » puis une ligne « étiquettes valeur » par série
  function table(src) {
    const F = []; let n = 0;
    src.split('\n').forEach(l => {
      if (!l) return;
      if (l[0] !== ' ') { const [name, t, ...h] = l.split('|'); F.push({ n: name, t: TYPES[t], h: h.join('|'), rows: [] }); return; }
      const f = F[F.length - 1], m = /^ (?:([^ {]*)\{(.*)\}|([^ {]*)) (\S+)$/.exec(l), suf = m[1] || m[3] || '';
      f.rows.push({ i: n++, m: f.n + suf, l: labels(m[2] || ''), v: Number(m[4].replace('+Inf', 'Infinity')) });
    });
    return F;
  }
  let NODE = null, PROM = null;
  const nodeBase = () => NODE || (NODE = table(MonData.node)), promBase = () => PROM || (PROM = table(MonData.prom));
  // Un texte au format d'exposition (fichier .prom, réponse d'une application)
  function readExpo(text, file) {
    const F = new Map(), seen = new Set(), bad = m => { throw Object.assign(new Error(m), { expo: m }); }, fam = n => { if (!F.has(n)) F.set(n, { n, t: 'untyped', h: null, rows: [] }); return F.get(n); };
    if (text && !text.endsWith('\n')) bad('fin');
    text.split('\n').forEach((l, k) => {
      let m;
      if (!l.trim()) return;
      if ((m = /^# HELP (\S+) (.*)$/.exec(l))) { fam(m[1]).h = m[2]; return; }
      if ((m = /^# TYPE (\S+) (\w+)$/.exec(l))) { if (!Object.values(TYPES).includes(m[2])) unsure('type'); fam(m[1]).t = m[2]; return; }
      if (l[0] === '#') return;
      m = /^([a-zA-Z_:][\w:]*)(?:\{([^}]*)\})?[ \t]+(\S+)$/.exec(l);
      if (!m) unsure('exposition');
      const v = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(m[3]) ? Number(m[3]) : m[3] === '+Inf' ? Infinity : m[3] === 'NaN' ? NaN : null;
      if (v === null) bad(`text format parsing error in line ${k + 1}: expected float as value, got "${m[3]}"`);
      const b = m[1].replace(/_(bucket|sum|count)$/, ''), f = F.has(b) && /histogram|summary/.test(F.get(b).t) ? F.get(b) : fam(m[1]), L = labels(m[2] || '');
      const id = `${m[1]} ${P.key(L)}`; if (seen.has(id)) bad('doublon'); seen.add(id);
      f.rows.push({ m: m[1], l: L, v });
    });
    F.forEach(f => { if (f.h === null) f.h = file ? `Metric read from ${file}` : ''; });
    return [...F.values()].filter(f => f.rows.length);
  }
  const print = F => F.flatMap(f => [f.h || f.h === '' && f.keep ? `# HELP ${f.n} ${f.h}` : null, `# TYPE ${f.n} ${f.t}`, ...f.rows.map(r => { const l = inner(r.l); return `${r.m}${l ? `{${l}}` : ''} ${sci(r.v)}`; })]).filter(l => l !== null);

  // ------------------------------------------------------------------------
  // Le journal
  // ------------------------------------------------------------------------
  const last = (S, k, t = Infinity) => { let v; for (const [at, key, val] of S.log) if (key === k && at <= t) v = [at, val]; return v; };
  const now = (S, k, t) => { const v = last(S, k, t); return v ? v[1] : null; };
  // Depuis quand ce programme tourne (début du dernier démarrage)
  const since = (S, k, t = Infinity) => { let v = null, on = null; for (const [at, key, val] of S.log) if (key === k && at <= t) { if (!val) on = null; else if (on === null || val.t0 === at) on = at; v = on; } return v; };
  // Un fichier suivi change : sa version précédente entre dans le journal, la nouvelle reste dans S.files
  function track(S, p, text) { const e = [...S.log].reverse().find(x => x[1] === 'f:' + p); if (e && e[2] && e[2][0] === 1) e[2] = [S.files[p], e[2][1]]; note(S, 'f:' + p, text === null ? null : [1, r3(Math.floor(S.at * 100) / 100)]); }
  const note = (S, k, v) => { S.log.push([r3(S.at), k, v]); };

  // Les collecteurs de node_exporter et leurs familles de métriques
  const COL = { arp: /^node_arp_/, bonding: /^$/, conntrack: /^node_nf_conntrack_/, cpu: /^node_cpu_/, diskstats: /^node_disk_/, entropy: /^node_entropy_/, filefd: /^node_filefd_/, filesystem: /^node_filesystem_/, kernel_hung: /^node_kernel_hung/, loadavg: /^node_load\d+$/, meminfo: /^node_memory_/, netclass: /^node_network_(?!receive|transmit_(?!queue))/, netdev: /^node_network_(receive|transmit_(?!queue))/, netstat: /^node_netstat_/, os: /^node_os_/, pressure: /^node_pressure_/, selinux: /^node_selinux_/, sockstat: /^node_sockstat_/, softnet: /^node_softnet_/, stat: /^node_(boot_time_seconds|context_switches_total|forks_total|intr_total|procs_\w+)$/, textfile: /^node_textfile_/, thermal_zone: /^node_(cooling_device|thermal_zone)_/, time: /^node_time_/, timex: /^node_timex_/, udp_queues: /^node_udp_queues$/, uname: /^node_uname_info$/, vmstat: /^node_vmstat_/ };
  let ALL = null;
  const collectors = () => ALL || (ALL = nodeBase().find(f => f.n === 'node_scrape_collector_success').rows.map(r => r.l.collector));
  const enabled = ex => collectors().filter(c => (ex.dis ? ex.on.includes(c) : !ex.off.includes(c)));

  // La valeur d'une série de la machine à l'instant t
  const recs = {};
  function record(n) {
    if (recs[n]) return recs[n];
    const R = MonData.rec[n], out = { g: R.g.map(x => BASE + x), s: new Map(), pg: (R.p || []).map(x => BASE + x), ps: new Map() }, d = x => Math.round(x * 100) / 100;
    const load = (src, into) => (src || '').split(';').filter(Boolean).forEach(t => { const [i, mode, body] = /^(\d+)([:=])(.*)$/.exec(t).slice(1), v = []; body.split(' ').forEach((x, k) => v.push(k === 0 ? Number(x) : mode === ':' ? d(v[k - 1] + Number(x) / 100) : x === '' ? v[k - 1] : Number(x))); into.set(Number(i), v); });
    load(R.s, out.s); load(R.ps, out.ps);
    return (recs[n] = out);
  }
  function along(g, v, t, counter, id, load) {
    const n = v.length - 1;
    if (!n) return v[0];
    for (let k = 0; k <= n; k++) if (Math.abs(g[k] - t) < 0.0005) return v[k];
    const whole = v.whole ??= v.every(Number.isInteger), round = x => (whole ? Math.floor(x + 1e-6) : Math.floor(x * 100 + 1e-6) / 100);
    if (counter) {
      const pace = (v[n] - v[0]) / (g[n] - g[0]);
      if (t > g[n]) return round(v[n] + pace * (t - g[n]) + (pace > 0 ? pace * 0.05 * Math.sin(t * 1.7 + id) + 0 : 0));
      if (t < g[0]) return Math.max(0, round(v[0] - pace * (g[0] - t)));
      const k = g.findIndex(x => x > t) - 1; return round(v[k] + (v[k + 1] - v[k]) * (t - g[k]) / (g[k + 1] - g[k]));
    }
    if (t < g[0]) return v[0];
    if (t <= g[n]) return v[g.findIndex(x => x > t) - 1];
    if (load) return Math.round((load + (v[n] - load) * Math.exp((g[n] - t) / 60)) * 100) / 100;
    // Une jauge continue de bouger autour de ses dernières valeurs
    const lo = Math.min(...v), hi = Math.max(...v), step = whole && v.every(x => x % 4096 === 0) ? 4096 : whole ? 1 : 0.01, x = v[n] + (hi - lo) * 0.4 * (hash(`${id}/${Math.floor(t)}`) - 0.5);
    return Math.round(x / step) * step;
  }
  // Deux essais partent souvent du même passé : les derniers relevés recalculés sont gardés
  const pages = new Map();
  function machine(S, port, ex, t) {
    if (ex.tf) return page(S, port, ex, t);
    const k = JSON.stringify([port, t, since(S, 'ne:' + port, t), ex, S.rec, S.busy, S.ov]);
    if (!pages.has(k)) { if (pages.size > 150) pages.delete(pages.keys().next().value); pages.set(k, page(S, port, ex, t)); }
    return pages.get(k);
  }
  function page(S, port, ex, t) {
    const on = new Set(enabled(ex)), R = record(S.rec || 10), t0 = since(S, 'ne:' + port, t), keep = f => { const c = f.c ??= Object.keys(COL).find(k => COL[k].test(f.n)) || ''; return c ? on.has(c) : true; };
    const F = nodeBase().filter(keep).map(f => ({ ...f, rows: f.rows.filter(r => !/^node_scrape_collector_/.test(f.n) || on.has(r.l.collector)).map(r => {
      let v = r.v;
      const key = r.k ??= r.m + (Object.keys(r.l).length ? `{${inner(r.l)}}` : '');
      if (S.ov && S.ov[key] !== undefined) v = S.ov[key];
      else if (f.n === 'node_time_seconds') v = r3(t + 0.004); else if (f.n === 'process_start_time_seconds') v = Math.round(t0 * 100) / 100;
      else if (f.n === 'node_scrape_collector_duration_seconds') v = Number((r.v * (0.8 + 0.5 * hash(key + t))).toPrecision(4));
      else if (f.n === 'promhttp_metric_handler_requests_total') v = r.l.code === '200' ? Math.max(0, count(S, port, t)) : 0;
      else if (R.s.has(r.i)) v = along(R.g, R.s.get(r.i), t, f.t === 'counter' || /_total$/.test(f.n), r.i, f.n === 'node_load1' ? (S.busy ? 1.02 : 0.12) : 0);
      return { ...r, v };
    }) }));
    if (on.has('textfile') && ex.tf) {
      let err = 0; const mt = [], seen = new Map(F.map(f => [f.n, f])), dir = ex.tf.replace(/\/$/, '');
      fileAt(S, t, p => p.startsWith(dir + '/') && !p.slice(dir.length + 1).includes('/') && p.endsWith('.prom')).forEach(([p, [text, m]]) => {
        let G; try { G = expo(text, p); } catch (e) { if (!e.expo) throw e; err = 1; return; }
        mt.push([p, m]); G.forEach(g => { if (seen.has(g.n)) unsure('métrique en double'); seen.set(g.n, g); F.push({ ...g, keep: true, rows: g.rows.slice().sort((a, b) => P.compare(a.l, b.l)) }); });
      });
      if (!S.files[dir] && !Object.keys(S.files).some(p => p.startsWith(dir + '/'))) { if (!(S.dirs || []).includes(dir)) err = 1; }
      seen.get('node_textfile_scrape_error').rows[0].v = err;
      if (mt.length) F.push({ n: 'node_textfile_mtime_seconds', t: 'gauge', h: 'Unixtime mtime of textfiles successfully read.', rows: mt.sort().map(([p, m]) => ({ m: 'node_textfile_mtime_seconds', l: { file: p }, v: m })) });
      F.sort((a, b) => (a.n < b.n ? -1 : 1));
    }
    return F;
  }
  const count = (S, port, t) => Math.round((t - since(S, 'ne:' + port, t)) / 2);
  // Les fichiers suivis, tels qu'ils étaient à l'instant t
  function fileAt(S, t, want) { const M = new Map(); for (const [at, k, v] of S.log) if (at <= t && k.startsWith('f:') && want(k.slice(2))) { if (v) M.set(k.slice(2), v[0] === 1 ? [S.files[k.slice(2)], v[1]] : v); else M.delete(k.slice(2)); } return [...M].sort((a, b) => (a[0] < b[0] ? -1 : 1)); }
  function itself(S, t) {
    const R = S.rec ? record(S.rec) : null, pr = now(S, 'pr', t), t0 = since(S, 'pr', t);
    return promBase().map(f => ({ ...f, rows: f.rows.map(r => {
      let v = r.v;
      if (f.n === 'process_start_time_seconds') v = Math.round(t0 * 100) / 100; else if (f.n === 'prometheus_config_last_reload_successful') v = pr.bad ? 0 : 1;
      else if (R && R.ps.has(r.i)) v = along(R.pg, R.ps.get(r.i), t, f.t !== 'gauge', r.i);
      return { ...r, v };
    }) }));
  }
  // Ce que répond un port de la machine à l'instant t : des familles de métriques, ou null si personne n'écoute
  function expose(S, port, t) {
    const ex = now(S, 'ne:' + port, t); if (ex) return machine(S, port, ex, t);
    if (port === 9090 && now(S, 'pr', t)) return itself(S, t);
    const app = port === 8000 && now(S, 'app', t);
    if (app) return Object.keys(app.n).length ? [{ n: 'app_requetes_total', t: 'counter', h: 'Requêtes reçues, par chemin.', rows: Object.entries(app.n).map(([c, v]) => ({ m: 'app_requetes_total', l: { chemin: c }, v })) }] : [];
    if (port === 9093 && now(S, 'am', t) || port === 3000 && now(S, 'gf', t)) unsure('métriques de ce service');
    return null;
  }

  // ------------------------------------------------------------------------
  // La configuration de Prometheus
  // ------------------------------------------------------------------------
  const DUR = /^(?=\d)((\d+)y)?((\d+)w)?((\d+)d)?((\d+)h)?((\d+)m)?((\d+)s)?((\d+)ms)?$/;
  function duration(v, fail) {
    const t = String(v); if (t === '0') return 0;
    if (DUR.test(t)) return P.seconds(t);
    const m = /^\d+([^\d.]+)/.exec(t); return fail(m && !/^(y|w|d|h|m|s|ms)$/.test(m[1]) ? `unknown unit ${JSON.stringify(m[1])} in duration ${JSON.stringify(t)}` : `not a valid duration string: ${JSON.stringify(t)}`);
  }
  const line = (text, key, n = 0) => { const L = text.split('\n'); let k = 0; for (let i = 0; i < L.length; i++) if (new RegExp(`^\\s*(- )*\\s*${key}\\s*:`).test(L[i]) && k++ === n) return i + 1; return unsure('ligne'); };
  function yaml(text, fail) {
    const tab = text.split('\n').findIndex(l => /^ *\t/.test(l)); if (tab >= 0) fail(`yaml: line ${tab + 1}: found a tab character that violates indentation`);
    try { return AnsText.parse(text).v ?? AnsText.parse(text); } catch (e) { return unsure('YAML : ' + e.message); }
  }
  const fields = (o, ok, text, type, fail) => { const bad = Object.keys(o).filter(k => !ok.includes(k)); if (!bad.length) return; if (bad.length > 1) unsure('champs'); fail(`yaml: unmarshal errors:\n  line ${line(text, bad[0])}: field ${bad[0]} not found in type ${type}`); };
  const TOP = ['global', 'scrape_configs', 'rule_files', 'alerting', 'runtime', 'scrape_config_files', 'remote_write', 'remote_read', 'storage', 'tracing', 'otlp'];
  const JOB = ['job_name', 'scrape_interval', 'scrape_timeout', 'metrics_path', 'scheme', 'static_configs', 'file_sd_configs', 'relabel_configs', 'metric_relabel_configs', 'honor_labels', 'honor_timestamps', 'params', 'basic_auth', 'tls_config', 'sample_limit', 'authorization', 'follow_redirects', 'enable_http2', 'body_size_limit', 'label_limit', 'target_limit', 'http_sd_configs', 'dns_sd_configs', 'kubernetes_sd_configs', 'ec2_sd_configs', 'consul_sd_configs'];
  const HARD = /^(params|basic_auth|tls_config|sample_limit|authorization|\w+_limit|(http|dns|kubernetes|ec2|consul)_sd_configs|honor_labels|scheme|runtime|scrape_config_files|remote_\w+|storage|tracing|otlp)$/;
  // Lit prometheus.yml. Rend { jobs, rules (fichiers), am (adresses d'Alertmanager), every } ou lève { cfg: message }
  function config(text) {
    const fail = m => { throw Object.assign(new Error(m), { cfg: m }); };
    const c = text.trim() ? yaml(text, fail) : {}; if (!c || typeof c !== 'object' || Array.isArray(c)) unsure('configuration');
    fields(c, TOP, text, 'config.plain', fail); if (Object.keys(c).some(k => HARD.test(k))) unsure('option de configuration');
    const g = c.global || {}; fields(g, ['scrape_interval', 'scrape_timeout', 'evaluation_interval', 'external_labels', 'query_log_file', 'rule_query_offset'], text, 'config.plain', fail);
    if (g.external_labels || g.query_log_file || g.rule_query_offset) unsure('option globale');
    const G = { iv: g.scrape_interval === undefined ? 60 : duration(g.scrape_interval, fail), ev: g.evaluation_interval === undefined ? 60 : duration(g.evaluation_interval, fail), to: g.scrape_timeout === undefined ? 10 : duration(g.scrape_timeout, fail) };
    if (g.scrape_timeout !== undefined && G.to > G.iv) fail('global scrape timeout greater than scrape interval');
    if (!G.iv || !G.ev) unsure('intervalle nul');
    const host = a => { if (/\//.test(a)) fail(`${JSON.stringify(a)} is not a valid hostname`); return a; }, names = new Set();
    const relabel = L => (L || []).map(r => { fields(r, ['source_labels', 'separator', 'regex', 'modulus', 'target_label', 'replacement', 'action'], text, 'relabel.plain', fail); const a = r.action || 'replace'; if (!/^(replace|keep|drop|labeldrop|labelkeep)$/.test(a)) unsure('action'); if (a === 'replace' && !r.target_label) unsure('target_label'); P.regex(String(r.regex ?? '(.*)')); return { from: r.source_labels || [], sep: r.separator ?? ';', re: new RegExp(`^(?:${r.regex ?? '(.*)'})$`, 's'), src: String(r.regex ?? '(.*)'), to: r.target_label, by: String(r.replacement ?? '$1'), a }; });
    const jobs = (c.scrape_configs || []).map(j => {
      fields(j, JOB, text, 'config.plain', fail); if (Object.keys(j).some(k => HARD.test(k))) unsure('option du job');
      if (!j.job_name) fail('job_name is empty');
      const iv = j.scrape_interval === undefined ? G.iv : duration(j.scrape_interval, fail), to = j.scrape_timeout === undefined ? Math.min(G.to, iv) : duration(j.scrape_timeout, fail);
      if (to > iv) fail(`scrape timeout greater than scrape interval for scrape config with job name ${JSON.stringify(j.job_name)}`);
      return { name: String(j.job_name), iv, to, path: j.metrics_path || '/metrics', stat: (j.static_configs || []).map(s => ({ targets: (s.targets || []).map(String).map(host), labels: s.labels || {} })), files: (j.file_sd_configs || []).flatMap(f => { if (f.refresh_interval !== undefined) duration(f.refresh_interval, fail); return f.files || []; }), rel: relabel(j.relabel_configs), met: relabel(j.metric_relabel_configs) };
    });
    jobs.forEach(j => { if (names.has(j.name)) fail(`found multiple scrape configs with job name ${JSON.stringify(j.name)}`); names.add(j.name); });
    const am = ((c.alerting || {}).alertmanagers || []).flatMap(a => { if (Object.keys(a).some(k => k !== 'static_configs')) unsure('alertmanagers'); return (a.static_configs || []).flatMap(s => s.targets.map(host)); });
    if (c.alerting && Object.keys(c.alerting).some(k => k !== 'alertmanagers')) unsure('alerting');
    const rules = c.rule_files || []; if (rules.some(f => /[*?[]/.test(f))) unsure('motif de fichiers');
    return { jobs, rules, am, every: G.ev, iv: G.iv };
  }
  // Lit un fichier de règles. Lève { rule: [messages] }
  function rules(text, file) {
    const errs = [], fail = m => { throw Object.assign(new Error(m), { rule: [`${file}: ${m}`] }); };
    const c = text.trim() ? yaml(text, fail) : {}; fields(c, ['groups'], text, 'rulefmt.RuleGroups', fail);
    const tag = {};
    (c.groups || []).forEach(g => { fields(g, ['name', 'interval', 'rules', 'limit', 'query_offset', 'labels'], text, 'rulefmt.RuleGroup', fail); if (g.limit || g.query_offset || g.labels) unsure('groupe de règles'); (g.rules || []).forEach(r => fields(r, ['record', 'alert', 'expr', 'for', 'keep_firing_for', 'labels', 'annotations'], text, 'rulefmt.Rule', fail)); });
    const twice = m => { throw Object.assign(new Error(m), { rule: [`${file}: ${m}`, `${file}: ${m}`] }); };
    const out = (c.groups || []).map(g => ({ name: String(g.name), file, every: g.interval === undefined ? null : duration(g.interval, twice), rules: (g.rules || []).map((r, i) => {
      if (r.keep_firing_for || r.record && (r.for || r.annotations) || !r.record === !r.alert) unsure('règle');
      const name = r.record || r.alert, wait = r.for === undefined ? 0 : duration(r.for, twice); let tree = null;
      if (r.record && !/^[a-zA-Z_:][\w:]*$/.test(r.record)) unsure('nom de règle');
      const src = String(r.expr ?? ''); if (!src) unsure('expr');
      try { tree = P.parse(src); } catch (e) { if (!e.promql) throw e; const k = (tag[src] = (tag[src] || 0) + 1) - 1, L = text.split('\n'); let n = -1, seen = 0; L.forEach((l, x) => { if (n < 0 && /^\s*(- )?expr:/.test(l) && l.includes(src) && seen++ === k) n = x; }); if (n < 0) unsure('position'); errs.push(`${file}: ${n + 1}:${L[n].indexOf(src) + 1}: group ${JSON.stringify(String(g.name))}, rule ${i + 1}, ${JSON.stringify(name)}: could not parse expression: ${e.promql}`); }
      if (r.annotations) Object.values(r.annotations).forEach(a => template(String(a), {}, 0));
      return { rec: r.record, name, src, tree, wait, labels: Object.fromEntries(Object.entries(r.labels || {}).map(([k, v]) => [k, String(v)])), ann: Object.fromEntries(Object.entries(r.annotations || {}).map(([k, v]) => [k, String(v)])) };
    }) }));
    if (errs.length) throw Object.assign(new Error(errs[0]), { rule: errs });
    return out;
  }
  const human = v => { if (v === 0 || !Number.isFinite(v)) return P.go(v); const a = Math.abs(v); if (a >= 1) { let x = v, p = ''; for (const u of ['k', 'M', 'G', 'T', 'P']) { if (Math.abs(x) < 1000) break; x /= 1000; p = u; } return `${Number(x.toPrecision(4))}${p}`; } return unsure('humanize'); };
  function template(t, l, v) {
    return t.replace(/\{\{\s*(.*?)\s*\}\}/g, (m, e) => {
      let k; if ((k = /^\$labels\.(\w+)$/.exec(e))) return l[k[1]] ?? '';
      if (e === '$value') { const e2 = v === 0 ? 0 : Math.floor(Math.log10(Math.abs(v))); return e2 >= 21 || e2 < -4 ? unsure('valeur') : P.go(v); }
      if (e === '$value | humanize') return human(v);
      if (e === '$value | humanizePercentage') return `${Number((v * 100).toPrecision(4))}%`;
      if ((k = /^\$value \| printf "%\.(\d)f"$/.exec(e))) return v.toFixed(Number(k[1]));
      return unsure('modèle ' + e);
    });
  }

  // ------------------------------------------------------------------------
  // Les collectes : une boucle par cible, un instant tous les « scrape_interval »
  // ------------------------------------------------------------------------
  function relabel(l, list) {
    let o = { ...l };
    for (const r of list) {
      const v = r.from.map(n => o[n] ?? '').join(r.sep), m = r.re.exec(v);
      if (r.a === 'keep') { if (!m) return null; } else if (r.a === 'drop') { if (m) return null; } else if (r.a === 'labeldrop') o = Object.fromEntries(Object.entries(o).filter(([k]) => !r.re.test(k))); else if (r.a === 'labelkeep') o = Object.fromEntries(Object.entries(o).filter(([k]) => r.re.test(k))); else if (m) { const x = r.by.replace(/\$(?:(\d+)|\{(\d+)\}|(\w+))/g, (y, a, b) => m[a ?? b] ?? ''); if (x) o[r.to] = x; else delete o[r.to]; }
    }
    return o;
  }
  function targets(S, cfg, t) {
    return cfg.jobs.flatMap(j => {
      const groups = [...j.stat]; j.files.forEach(f => {
        if (/[*?]/.test(f)) unsure('motif');
        // Un fichier illisible ne change rien : Prometheus garde la dernière liste qu'il a su lire
        let v = null; S.log.forEach(([at, k, x]) => { if (at > t || k !== 'f:' + f) return; if (!x) { v = null; return; } const text = x[0] === 1 ? S.files[f] : x[0]; try { const y = /\.json$/.test(f) ? JSON.parse(text) : yaml(text, () => { throw new Error('yaml'); }); if (Array.isArray(y)) v = y; } catch { /* la version d'avant reste */ } });
        if (!v) return; v.forEach(g => groups.push({ targets: g.targets || [], labels: g.labels || {}, file: f })); });
      return groups.flatMap(g => g.targets.map(a => {
        const d = { __address__: a, __metrics_path__: j.path, __scheme__: 'http', job: j.name, ...Object.fromEntries(Object.entries(g.labels).map(([k, v]) => [k, String(v)])) }, l = relabel(d, j.rel); if (!l) return { job: j, drop: true, d };
        const url = `http://${l.__address__}${l.__metrics_path__}`, o = { instance: l.instance || l.__address__ }; Object.keys(l).forEach(k => { if (!k.startsWith('__')) o[k] = l[k]; });
        return { job: j, l: o, url, d, port: Number(/:(\d+)$/.exec(l.__address__)?.[1] || 80), host: l.__address__.replace(/:\d+$/, ''), path: l.__metrics_path__ };
      }));
    });
  }
  // La clé d'une série collectée ne change jamais : elle n'est écrite qu'une fois
  const KEYS = new WeakMap(), keyOf = l => { let k = KEYS.get(l); if (k === undefined) KEYS.set(l, k = P.key(l)); return k; };
  const memo = new Map();
  const cached = (k, f) => { if (!memo.has(k)) { if (memo.size > 400) memo.clear(); memo.set(k, f()); } return memo.get(k); };
  const expo = (text, file) => { const r = cached(`x${file}\n${text}`, () => { try { return { ok: readExpo(text, file) }; } catch (e) { return { e }; } }); if (r.e) throw r.e; return r.ok; };
  const conf = text => { const r = cached('c' + text, () => { try { return { ok: config(text) }; } catch (e) { return { e }; } }); if (r.e) throw r.e; return r.ok; };
  const ruleset = (text, file) => { const r = cached(`r${file}\n${text}`, () => { try { return { ok: rules(text, file) }; } catch (e) { return { e }; } }); if (r.e) throw r.e; return r.ok; };

  function build(S) {
    const loops = [], epochs = [], t1 = S.at; let cur = null;
    // Les moments où la liste des cibles peut changer : une configuration chargée, un fichier de découverte modifié
    S.log.forEach(([t, k, v]) => {
      if (t > t1) return;
      if (k === 'pr') {
        if (!v) { if (cur) cur.to = t; cur = null; loops.forEach(L => { if (L.to === Infinity) { L.to = t; L.kill = true; } }); return; }
        const fresh = !cur || v.t0 === t, cfg = conf(v.conf); if (cur) cur.to = t; cur = { t, to: Infinity, cfg, v, fresh }; epochs.push(cur);
        sync(t);
      } else if (k.startsWith('f:') && cur && cur.cfg.jobs.some(j => j.files.includes(k.slice(2)))) sync(t);
    });
    function sync(t) {
      const T = targets(S, cur.cfg, t).filter(x => !x.drop), id = x => JSON.stringify([x.url, P.key(x.l), x.job.iv]), ids = new Set(T.map(id));
      loops.forEach(L => { if (L.to === Infinity && !ids.has(L.id)) L.to = t + 0.5; });
      T.forEach(x => {
        const k = id(x), old = loops.find(L => L.id === k && L.to === Infinity); if (old) { if (old.met !== x.job.met) old.seen = new WeakMap(); old.met = x.job.met; return; }
        const key = `${x.l.instance}/${x.l.job}`, seen = S.off && S.off[key], from = t + 5, iv = x.job.iv, ph = seen === undefined ? BASE + hash(key + iv) * iv : seen, off = seen && seen >= t && !loops.some(L => L.key === key) ? seen : r3(ph + Math.ceil((from - ph) / iv) * iv);
        loops.push({ id: k, key, l: x.l, url: x.url, port: x.port, host: x.host, path: x.path, iv: x.job.iv, off, from: t, to: Infinity, met: x.job.met, seen: new WeakMap(), job: x.job });
      });
    }
    const times = (L, a, b) => { const o = [], end = Math.min(b, L.to, t1); if (end < L.off) return o; const g = S.grid && S.grid[L.key]; if (g && g[0] === L.off) { g.forEach(t => { if (t > a && t <= end) o.push(t); }); const z = g[g.length - 1]; for (let k = Math.max(1, Math.ceil((a - z) / L.iv)); ; k++) { const t = r3(z + k * L.iv); if (t > end) break; if (t > a) o.push(t); } return o; } for (let k = Math.max(0, Math.floor((a - L.off) / L.iv)); ; k++) { const t = r3(L.off + k * L.iv); if (t > end) break; if (t > a) o.push(t); } return o; };
    // Une collecte : les séries obtenues, avec les étiquettes de la cible
    const store = new Map();
    function scrape(L, t) {
      const key = `${loops.indexOf(L)}@${t}`; if (store.has(key)) return store.get(key);
      const local = /^(localhost|127\.0\.0\.1|poste)$/.test(L.host), F = local && L.path === '/metrics' ? expose(S, L.port, t) : null, err = !local ? 'dns' : F ? '' : L.path !== '/metrics' && expose(S, L.port, t) ? '404' : 'refused', M = new Map(); let n = 0, kept = 0;
      const add = (m, l, v) => { if (!M.has(m)) M.set(m, []); M.get(m).push([l, v]); };
      (F || []).forEach(f => f.rows.forEach(r => {
        n++; if (L.seen.has(r.l)) { const o = L.seen.get(r.l); if (o) { kept++; add(o.__name__, o, r.v); } return; }
        let l = { __name__: r.m, ...r.l }; if (l.le && /^\d+$/.test(l.le)) l.le += '.0'; if (l.quantile && /^\d+$/.test(l.quantile)) l.quantile += '.0';
        Object.keys(l).forEach(k => { if (l[k] === '') delete l[k]; else if (k in L.l) { l[`exported_${k}`] = l[k]; } }); l = { ...l, ...L.l };
        const o = relabel(l, L.met); L.seen.set(r.l, o); if (!o) return; kept++; add(o.__name__, o, r.v);
      }));
      const D = err === 'refused' ? 0.0006 : 0.0141, own = (m, v) => add(m, { __name__: m, ...L.l }, v);
      own('up', err ? 0 : 1); own('scrape_duration_seconds', Number((D * (0.8 + 0.5 * hash(key))).toFixed(9))); own('scrape_samples_scraped', n); own('scrape_samples_post_metric_relabeling', kept);
      const prev = r3(t - L.iv); own('scrape_series_added', prev < L.off ? kept : 0);
      const r = { t, M, err, n, kept }; store.set(key, r); return r;
    }
    const D = { S, loops, epochs, times, scrape, made: [], groups: [], alerts: [] };

    // Les règles : évaluées dans l'ordre du temps, leurs résultats deviennent des séries
    const made = new Map(); // clé → { l, p, order }
    const write = (l, t, v) => { const k = P.key(l); if (!made.has(k)) made.set(k, { l, p: [] }); made.get(k).p.push([t, v]); };
    const plan = [];
    epochs.forEach(e => { const G = (e.v.rules ? Object.entries(e.v.rules) : []).flatMap(([f, text]) => ruleset(text, f)); G.forEach(g => { const iv = g.every || e.cfg.every, name = `${g.file}/${g.name}`, before = plan.find(p => p.name === name && p.to === e.t && !e.fresh), seen = S.roff && S.roff[name], ph = seen === undefined ? BASE + hash(name) * iv : seen, start = before && before.iv === iv ? before.next(e.t) : r3(ph + Math.ceil((e.t - ph) / iv) * iv); const p = { name, g, iv, start, to: e.to, st: new Map(before ? before.st : []), prev: before, e, next: x => { let k = Math.max(0, Math.ceil((x - start) / iv)); return r3(start + k * iv); }, n: 0, out: new Map() }; if (before) p.st = before.st; plan.push(p); }); });
    let clock = -Infinity;
    function advance(to) {
      to = Math.min(to, t1);
      for (;;) {
        let best = null, bt = Infinity;
        plan.forEach(p => { const t = r3(p.start + p.n * p.iv); if (t <= to && t < p.to && t < bt) { bt = t; best = p; } });
        if (!best) break;
        best.n++; clock = bt; evaluateGroup(best, bt); if (best.n > 900) unsure('trop de temps écoulé');
      }
    }
    function evaluateGroup(p, t) {
      p.last = t;
      p.g.rules.forEach((r, i) => {
        const prev = p.out.get(i) || new Set(), next = new Set(); let v = []; r.err = null;
        try { const x = P.evaluate(r.tree, t, db, null, 300, p.e.cfg.every); v = x.type === 'scalar' ? [{ l: {}, v: x.v }] : x.type === 'vector' ? x.v : unsure('règle'); } catch (e) { if (!e.exec) throw e; r.err = e.exec; }
        if (r.rec) v.forEach(s => { const l = { ...s.l, ...r.labels, __name__: r.rec }; next.add(P.key(l)); write(l, t, s.v); });
        else {
          const id = p.name + '/' + i; if (!p.st.has(id)) p.st.set(id, new Map()); const A = p.st.get(id), seen = new Set();
          v.forEach(s => {
            const l = { ...s.l }; delete l.__name__; Object.entries(r.labels).forEach(([k, x]) => { l[k] = template(x, s.l, s.v); }); l.alertname = r.name; const k = P.key(l); seen.add(k);
            let a = A.get(k); if (!a || a.end) { a = { l, on: t, r, file: p.name, fire: null, end: null }; A.set(k, a); D.alerts.push(a); }
            a.v = s.v; a.ann = Object.fromEntries(Object.entries(r.ann).map(([n, x]) => [n, template(x, s.l, s.v)])); if (a.fire === null && t - a.on >= r.wait - 1e-6) a.fire = t; a.seen = t;
          });
          A.forEach((a, k) => { if (!seen.has(k) && !a.end) { a.end = t; if (a.fire === null) A.delete(k); } });
          A.forEach(a => { if (a.end) return; const l = { ...a.l, __name__: 'ALERTS', alertstate: a.fire === null ? 'pending' : 'firing' }, f = { ...a.l, __name__: 'ALERTS_FOR_STATE' }; next.add(P.key(l)); next.add(P.key(f)); write(l, t, 1); write(f, t, Math.floor(a.on)); });
        }
        prev.forEach(k => { if (!next.has(k)) made.get(k).p.push([t, null]); }); p.out.set(i, next);
      });
      // Une règle retirée ou renommée : ses anciennes séries s'arrêtent à la première évaluation du nouveau groupe
      if (p.n === 1 && p.prev) { const all = new Set([...p.out.values()].flatMap(x => [...x])); p.prev.out.forEach(x => x.forEach(k => { if (!all.has(k)) made.get(k).p.push([t, null]); })); }
    }
    const db = { select(m, a, b) {
      const eq = m.find(x => x.n === '__name__' && x.op === '='), out = new Map(), miss = { }, put = (k, l, t, v) => { if (!out.has(k)) out.set(k, { l, p: [] }); out.get(k).p.push([t, v]); };
      loops.slice().sort((x, y) => x.off - y.off).forEach(L => {
        if (m.some(x => x.n in L.l && !P.hit(x, L.l[x.n])) && !L.met.length) return;
        const T = times(L, a, b); let prev = new Set();
        T.forEach(t => {
          const R = scrape(L, t).M, here = new Set();
          (eq ? [eq.v] : [...R.keys()]).forEach(n => (R.get(n) || []).forEach(([l, v]) => { if (!m.every(x => P.hit(x, l[x.n] ?? ''))) return; const k = keyOf(l); here.add(k); put(k, l, t, v); }));
          prev.forEach(k => { if (!here.has(k)) out.get(k).p.push([t, null]); }); prev = here;
        });
        // Cible retirée de la configuration : ses séries s'arrêtent aussitôt
        if (L.to <= b && !L.kill && T.length) prev.forEach(k => out.get(k).p.push([L.to, null]));
      });
      made.forEach((s, k) => { if (!m.every(x => P.hit(x, s.l[x.n] ?? ''))) return; s.p.forEach(([t, v]) => { if (t > a && t <= b) put(k, s.l, t, v); }); });
      void miss;
      return [...out.values()].map(s => ({ l: s.l, p: s.p.sort((x, y) => x[0] - y[0]) }));
    } };
    Object.assign(D, { db, advance, plan, made, get clock() { return clock; } });
    return D;
  }
  // La base telle qu'elle est à l'instant S.at (seules les dernières restent en mémoire)
  const bases = new Map();
  function open(S) { const key = JSON.stringify([S.at, S.rec, S.log, S.log.filter(e => e[2] && e[2][0] === 1).map(e => S.files[e[1].slice(2)]), S.off, S.ov, S.busy]); if (!bases.has(key)) { if (bases.size > 15) bases.delete(bases.keys().next().value); const D = build(S); D.advance(S.at); bases.set(key, D); } return bases.get(key); }
  const query = (S, src, t = S.at, trace) => { const D = open(S), e = D.epochs[D.epochs.length - 1]; return P.evaluate(P.parse(src), t, D.db, trace, 300, e ? e.cfg.every : 60); };

  // ------------------------------------------------------------------------
  // Alertmanager : ce qu'il a reçu, ce qu'il retient, ce qu'il envoie
  // ------------------------------------------------------------------------
  const MATCH = /^\s*([a-zA-Z_]\w*)\s*(=~|!~|!=|=)\s*("(?:[^"\\]|\\.)*"|[^"]*)\s*$/;
  const matcher = t => { const m = MATCH.exec(t); if (!m) return unsure('critère ' + t); return { n: m[1], op: m[2], v: m[3][0] === '"' ? JSON.parse(m[3]) : m[3] }; };
  const fits = (M, l) => M.every(m => P.hit(m, l[m.n] ?? ''));
  function amConfig(text) {
    const fail = m => { throw Object.assign(new Error(m), { cfg: m }); }, c = yaml(text, fail);
    fields(c, ['global', 'route', 'receivers', 'inhibit_rules', 'templates', 'time_intervals', 'mute_time_intervals', 'tracing'], text, 'config.plain', fail);
    if (c.global || c.templates || c.time_intervals || c.mute_time_intervals || c.tracing) unsure('option d’Alertmanager');
    if (!c.route) fail('no routes provided');
    const names = (c.receivers || []).map(r => String(r.name)), used = [];
    const route = (r, up) => { fields(r, ['receiver', 'group_by', 'group_wait', 'group_interval', 'repeat_interval', 'matchers', 'match', 'match_re', 'continue', 'routes', 'mute_time_intervals', 'active_time_intervals'], text, 'config.plain', fail); if (r.match || r.match_re || r.mute_time_intervals || r.active_time_intervals) unsure('route'); const d = (k, z) => (r[k] === undefined ? up ? up[k] : z : duration(r[k], fail)), o = { to: r.receiver || up && up.to, by: r.group_by || (up ? up.by : []), group_wait: d('group_wait', 30), group_interval: d('group_interval', 300), repeat_interval: d('repeat_interval', 14400), m: (r.matchers || []).map(matcher), more: !!r.continue }; used.push(o.to); o.kids = (r.routes || []).map(k => route(k, o)); return o; };
    const root = route(c.route, null); if (!root.to) fail('root route must specify a default receiver'); if (root.m.length) fail('root route must not have any matchers');
    used.forEach(n => { if (!names.includes(n)) fail(`undefined receiver ${JSON.stringify(n)} used in route`); }); if (new Set(names).size < names.length) unsure('récepteur en double');
    const receivers = (c.receivers || []).map(r => { if (Object.keys(r).some(k => !/^(name|webhook_configs)$/.test(k))) unsure('récepteur'); return { name: String(r.name), urls: (r.webhook_configs || []).map(w => { if (Object.keys(w).some(k => !/^(url|send_resolved)$/.test(k))) unsure('webhook'); return { url: w.url, res: w.send_resolved !== false }; }) }; });
    const inh = (c.inhibit_rules || []).map(r => { if (Object.keys(r).some(k => !/^(source_matchers|target_matchers|equal)$/.test(k))) unsure('inhibition'); return { s: (r.source_matchers || []).map(matcher), t: (r.target_matchers || []).map(matcher), eq: r.equal || [] }; });
    return { root, receivers, inh };
  }
  const amConf = text => { const r = cached('a' + text, () => { try { return { ok: amConfig(text) }; } catch (e) { return { e }; } }); if (r.e) throw r.e; return r.ok; };
  const pick = (r, l) => { for (const k of r.kids) if (fits(k.m, l)) { if (k.more) unsure('continue'); return pick(k, l); } return r; };
  // L'empreinte d'un jeu d'étiquettes (FNV-1a sur 64 bits), comme Prometheus et Alertmanager
  function print64(l) { let h = 14695981039346656037n; const B = b => { h = BigInt.asUintN(64, (h ^ BigInt(b)) * 1099511628211n); }; Object.keys(l).sort().forEach(k => { new TextEncoder().encode(k).forEach(B); B(255); new TextEncoder().encode(l[k]).forEach(B); B(255); }); return h.toString(16).padStart(16, '0'); }
  const iso = (t, ms = true) => { const s = new Date(Math.round(t * 1000)).toISOString(); return ms ? s : s.replace(/\.\d+Z/, 'Z'); };
  function alertmanager(S) {
    const A = last(S, 'am', S.at); if (!A || !A[1]) return null;
    const t0 = since(S, 'am', S.at), C = amConf(A[1].conf), D = open(S), now1 = S.at, got = [];
    if (S.log.some(([t, k, v]) => k === 'am' && v && t > t0)) unsure('rechargement d’Alertmanager');
    // Les alertes de Prometheus : envoyées au déclenchement, répétées chaque minute, puis à la fin
    D.alerts.filter(a => a.fire !== null).forEach(a => {
      const e = D.epochs.find(x => a.fire >= x.t && a.fire < x.to), send = e && e.cfg.am.some(h => /^(localhost|127\.0\.0\.1):9093$/.test(h)), stop = a.end ?? Infinity; if (!send) return;
      let t = a.fire; while (t < t0 && t < stop && t <= now1) t += 60; if (t > now1 || t >= stop) return;
      const down = last(S, 'pr', S.at), dead = down && !down[1] ? down[0] + 240 : Infinity;
      got.push({ l: a.l, ann: a.ann, from: a.fire, in: t, end: a.end !== null && a.end <= now1 ? a.end : dead <= now1 ? dead : null, gen: a.r.src, last: now1 - (now1 - a.fire) % 60 });
    });
    (S.am.add || []).forEach(a => { if (a.t >= t0) { got.push({ l: a.l, ann: a.ann, from: a.t, in: a.t, end: a.t + 300 <= now1 ? a.t + 300 : null, gen: null, hand: true }); } });
    const live = (a, t) => a.in <= t && !(a.end !== null && a.end <= t), quiet = (a, t) => (S.am.sil || []).filter(s => s.from <= t && t < s.to && fits(s.m, a.l)), muted = (a, t) => C.inh.some(r => fits(r.t, a.l) && got.some(b => b !== a && live(b, t) && fits(r.s, b.l) && !fits(r.t, b.l) && r.eq.every(n => (a.l[n] ?? '') === (b.l[n] ?? ''))));
    got.forEach(a => { a.sil = quiet(a, now1); a.inh = muted(a, now1); a.live = live(a, now1); a.fp = print64(a.l); });
    // Les groupes : on attend group_wait, puis on ne renvoie que ce qui a changé, tous les group_interval
    const sent = [], G = new Map();
    got.forEach(a => { const r = pick(C.root, a.l), by = r.by.includes('...') ? Object.keys(a.l) : r.by, k = by.filter(n => a.l[n] !== undefined).sort().map(n => [n, a.l[n]]), id = JSON.stringify([r.to, k]); if (!G.has(id)) G.set(id, { r, g: Object.fromEntries(k), all: [] }); G.get(id).all.push(a); });
    G.forEach(g => {
      g.all.sort((a, b) => a.in - b.in); let t = g.all[0].in + g.r.group_wait, told = null, when = 0;
      for (let n = 0; t <= now1 && n < 500; n++, t += g.r.group_interval) {
        const list = g.all.filter(a => a.in <= t && !quiet(a, t).length && !muted(a, t)), fire = list.filter(a => live(a, t)), res = list.filter(a => !live(a, t) && told && told.fire.includes(a)), key = fire.map(a => a.l), changed = !told ? fire.length : fire.some(a => !told.fire.includes(a)) || res.length || fire.length && t - when >= g.r.repeat_interval; void key;
        if (!changed) continue;
        const first = !told, w = C.receivers.find(x => x.name === g.r.to).urls; w.forEach(u => { if (!fire.length && !u.res) return; const port = Number(/:(\d+)/.exec(u.url)?.[1]); sent.push({ t, url: u.url, ok: port === 5001 && !!nowHook(S, t), to: g.r.to, g: g.g, fire, res, first }); }); told = { fire: fire.slice() }; when = t;
      }
    });
    sent.sort((a, b) => a.t - b.t);
    return { t0, C, got: got.filter(a => a.live), all: got, sent };
  }
  const nowHook = (S, t) => now(S, 'hook', t);
  const ALPHA = (a, b) => P.compare(a.l, b.l);
  const url = expr => `http://${HOST}:9090/graph?g0.expr=${encodeURIComponent(expr).replace(/%20/g, '+').replace(/[!'()*]/g, c => (c === '(' || c === ')' || c === '*' || c === '!' || c === '\'' ? '%' + c.charCodeAt(0).toString(16).toUpperCase() : c))}&g0.tab=1`;
  function webhook(n) {
    const one = a => ({ status: n.fire.includes(a) ? 'firing' : 'resolved', labels: sorted(a.l), annotations: sorted(a.ann || {}), startsAt: iso(a.from), endsAt: n.fire.includes(a) ? '0001-01-01T00:00:00Z' : iso(a.end), generatorURL: a.gen ? url(a.gen) : '', fingerprint: a.fp }), list = [...n.fire, ...n.res].sort(ALPHA), same = f => { const x = { ...f(list[0]) }; list.forEach(a => Object.keys(x).forEach(k => { if (f(a)[k] !== x[k]) delete x[k]; })); return sorted(x); };
    return { receiver: n.to, status: n.fire.length ? 'firing' : 'resolved', alerts: list.map(one), notification_reason: n.first ? 'first notification' : HOLE, groupLabels: sorted(n.g), commonLabels: same(a => a.l), commonAnnotations: same(a => a.ann || {}), routeLabels: {}, externalURL: `http://${HOST}:9093`, version: '4', groupKey: `{}:{${Object.keys(n.g).sort().map(k => `${k}=${JSON.stringify(n.g[k])}`).join(', ')}}`, truncatedAlerts: 0 };
  }
  const sorted = l => Object.fromEntries(Object.keys(l).sort().map(k => [k, l[k]]));

  return { BASE, HOST, HOLE, unsure, sci, print, readExpo, table, nodeBase, promBase, expose, collectors, enabled, last, now, since, note, track, config: conf, rules: ruleset, amConfig: amConf, targets, open, query, alertmanager, webhook, pick, matcher, fits, fileAt, duration, iso, sorted, url, print64, r3, hash, inner, yaml };
})();
