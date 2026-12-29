// ==========================================================================
// DEVARENA - SCÈNE VIVANTE MONITORING : LE DÉCOR
// À gauche ton poste. Au centre le programme qui répond (node_exporter, Prometheus, Alertmanager, Grafana) et l'horloge du laboratoire.
// Au fond, des armoires : ce que chaque cible publie, les cibles suivies, les séries gardées, les règles et leurs alertes, les silences,
// ce que l'équipe a reçu, et ce que Grafana connaît. Devant, le tableau, avec la courbe des mesures.
// Dépend de scene-kit.js, scene-mon-tsdb.js, scene-mon-promql.js et scene-mon-sim.js.
// ==========================================================================

const MonWorld = (() => {
  const B = MonTsdb, P = MonPromql, Sim = MonSim, { iso, mix, clamp } = Scene3d, { cut, nb } = SceneKit, big = n => n.toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ');
  const flat = t => String(t).replace(/\s+/g, ' ').trim(), clock = t => B.iso(t, false).slice(11, 19), safe = (f, z) => { try { return f(); } catch (e) { if (!e.unsure) throw e; return z; } };
  // Un nombre court, lisible de loin
  function short(v) {
    if (!Number.isFinite(v)) return P.go(v); const a = Math.abs(v); if (a > 1.79e9 && a < 1.8e9) return String(Math.round(v));
    for (const [k, u] of [[1e12, ' T'], [1e9, ' G'], [1e6, ' M']]) if (a >= k) return String(Number((v / k).toPrecision(4))).replace('.', ',') + u; if (a && a < 1e-4) return v.toExponential(1).replace('.', ','); return String(Number(v.toPrecision(4))).replace('.', ',');
  }
  // Ce que la leçon regarde : les métriques montrées dans l'armoire d'une cible, puis dans celle de Prometheus
  const CPU = 'node_cpu_seconds_total', AVAIL = 'node_memory_MemAvailable_bytes', TOTAL = 'node_memory_MemTotal_bytes', HTTP = 'prometheus_http_request_duration_seconds';
  const PUB = {
    1: ['node_load1', 'node_load5', 'node_load15'], 2: [CPU, 'node_load1', 'node_filesystem_avail_bytes', 'go_gc_duration_seconds'], 3: ['node_load1', CPU, AVAIL], 4: ['node_load1', CPU, AVAIL], 7: [CPU, 'node_load1', 'node_load5', 'node_load15'], 8: [CPU], 9: [AVAIL, 'node_load1'], 10: [CPU], 11: [AVAIL, TOTAL, 'node_load1', CPU],
    12: [HTTP, 'prometheus_http_requests_total'], 13: [CPU, AVAIL, TOTAL, 'node_load1', 'node_network_receive_bytes_total', 'node_filesystem_avail_bytes', 'node_filesystem_size_bytes'], 14: ['sauvegarde_derniere_reussite_timestamp_seconds', 'node_textfile_mtime_seconds', 'node_textfile_scrape_error'], 15: ['node_load1', CPU], 16: ['demo_requetes_total', 'demo_erreurs_total', 'demo_latence_ms', 'demo_requetes']
  };
  const KEPT = { 4: ['up'], 6: ['up'], 7: [CPU, 'node_load1', 'node_load5', 'node_load15', 'up'], 8: [CPU], 9: [AVAIL, 'node_load1'], 10: [CPU], 11: [AVAIL, TOTAL, 'node_load1', CPU, 'up'], 12: [HTTP + '_bucket', HTTP + '_count', HTTP + '_sum'], 13: PUB[13], 15: ['app_requetes_total', 'up'], 16: ['demo_requetes_total', 'demo_erreurs_total', CPU], 17: ['up'], 18: [CPU, 'instance:cpu_utilisation:ratio'], 19: ['up'], 23: ['up'], 25: ['up', CPU, AVAIL] };
  // Leçons où plusieurs exporters tiennent dans une seule armoire, et celles où l'on ne montre pas les cibles
  const GROUP = [6, 17, 18, 19, 20, 21], NOEX = [22, 23, 24, 25, 26], NOTG = [22, 24], EACH = ['up', 'app_requetes_total'];
  const TYPE = { c: 'compteur', g: 'jauge', s: 'résumé', h: 'histogramme', u: 'sans type', counter: 'compteur', gauge: 'jauge', summary: 'résumé', histogram: 'histogramme', untyped: 'sans type' };
  const COLLECT = { cpu: 'le temps des processeurs', meminfo: 'la mémoire', loadavg: 'la charge', filesystem: 'les disques montés', netdev: 'le trafic réseau', diskstats: 'les lectures et écritures' };
  const sideOf = k => ({ ex: 'ce qui publie des métriques', tg: 'Prometheus', se: 'Prometheus', ru: 'Prometheus', cf: 'Prometheus', sn: 'Prometheus', am: 'Alertmanager', si: 'Alertmanager', rc: 'l\'équipe', gf: 'Grafana', gs: 'Grafana', gt: 'Grafana' }[k.slice(3, 5)]);
  const seen = (S, k) => S.log.some(e => e[1] === k), labels = (l, no = []) => Object.keys(l).filter(k => !no.includes(k) && k !== '__name__').sort().map(k => `${k} ${l[k]}`).join(' · ');

  function publishes(S, port, L) {
    const F = safe(() => B.expose(S, port, S.at), null); if (!F) return []; const n = F.reduce((s, f) => s + f.rows.length, 0), rows = [];
    if (L.n === 5) {
      const v = B.now(S, 'ne:' + port, S.at), on = B.enabled(v), show = Object.keys(COLLECT).filter(c => on.includes(c)); show.forEach(c => rows.push(['c' + c, c, COLLECT[c], 'obj']));
      if (on.length > show.length) rows.push(['rest', `… ${on.length - show.length} autres collecteurs`, '', 'hid']); return rows;
    }
    const list = port === 8000 ? ['app_requetes_total'] : PUB[L.n] || []; let k = 0;
    list.forEach(m => { const f = F.find(x => x.n === m); if (!f || !f.rows.length) return; k += f.rows.length; if (port === 8000) { f.rows.forEach(r => rows.push(['r' + r.l.chemin, r.l.chemin, `${nb(r.v, 'visite')} · compteur`, 'obj'])); return; } const one = f.rows.length === 1, fixed = one && (S.ov && S.ov[m] !== undefined || /^(node_textfile_scrape_error|node_memory_MemTotal_bytes|demo_\w+)$/.test(m)); rows.push(['m' + m, m, `${TYPE[f.t]} · ${fixed ? 'vaut ' + short(f.rows[0].v) : nb(f.rows.length, 'série')}`, 'obj']); });
    if (port === 8000 && !rows.length) rows.push(['none', 'aucune visite comptée', '', 'hid']); if (port !== 8000 && n > k) rows.push(['rest', `… ${big(n - k)} autres séries`, '', 'hid']); return rows;
  }

  // Tout ce qu'on voit, à partir de l'état : clé → détail
  // Chaque appel rend sa propre copie : un film modifie la sienne en avançant
  const memo = new WeakMap();
  const facts = (S, L) => { if (!memo.has(S)) memo.set(S, list(S, L)); return new Map(memo.get(S)); };
  function list(S, L) {
    const M = new Map();
    Object.entries(S.files).forEach(([p, t]) => M.set('fi:' + p, { p, t })); Object.entries(S.vars).forEach(([n, v]) => M.set('va:' + n, { n, v }));
    const cab = (id, n, sub, lamp, rows) => { M.set('rs:' + id, { n, sub, lamp, side: sideOf('rs:' + id) }); rows.forEach(([k, a, b, tone], at) => M.set(`rw:${id}|${k}`, { a: String(a), b: b ? String(b) : '', tone, at })); };
    const run = k => (B.now(S, k, S.at) ? 'en marche/ok' : 'arrêté/bad'), ports = [...new Set(S.log.map(e => e[1]).filter(k => k.startsWith('ne:') || k === 'app'))];
    if (GROUP.includes(L.n)) cab('ex:all', 'exporters', 'un par machine', null, ports.map(k => { const on = !!B.now(S, k, S.at); return [k, `${Sim.nameOf(k)} :${Sim.portOf(k)}`, on ? 'en marche' : 'arrêté', on ? 'obj' : 'bad']; }));
    else if (!NOEX.includes(L.n)) ports.forEach(k => cab('ex:' + Sim.portOf(k), k === 'app' ? 'app.py' : 'node_exporter', 'port ' + Sim.portOf(k), run(k), B.now(S, k, S.at) ? publishes(S, Sim.portOf(k), L) : []));
    if (L.n === 12) cab('ex:9090', 'Prometheus', 'il se mesure lui-même', run('pr'), publishes(S, 9090, L));
    if (seen(S, 'pr') && !NOTG.includes(L.n)) prometheus(S, L, cab, run('pr'));
    if (seen(S, 'am')) {
      const A = safe(() => B.alertmanager(S), null), got = A ? A.got : [];
      cab('am:a', 'alertes reçues', 'port 9093', run('am'), got.length ? got.map(a => [a.fp, `${a.l.alertname || ''}${a.l.instance ? ' ' + a.l.instance : ''}`, a.sil.length ? 'masquée par un silence' : a.inh ? 'masquée par une plus grave' : 'active', a.sil.length || a.inh ? 'hid' : 'bad']) : [['v', 'aucune alerte', '', 'hid']]);
      if (L.n === 21) cab('si:a', 'silences', 'qui, pourquoi, combien de temps', null, S.am.sil.length ? S.am.sil.map(s => [s.id, s.m.map(m => `${m.n}${m.op}${m.v}`).join(', '), S.at >= s.to ? 'terminé' : `jusqu'à ${clock(s.to).slice(0, 5)} · ${s.who}`, S.at >= s.to ? 'hid' : 'set']) : [['v', 'aucun silence', '', 'hid']]);
    }
    if (seen(S, 'hook')) { const A = safe(() => B.alertmanager(S), null), N = A ? A.sent.filter(n => n.ok) : []; cab('rc:h', 'messages reçus', 'recepteur.py, port 5001', run('hook'), N.length ? N.slice(-5).map((n, i) => ['n' + i, `${n.fire.length ? 'firing' : 'resolved'} : ${Object.values(n.g).join(', ') || 'toutes'}`, `${nb(n.fire.length + n.res.length, 'alerte')} · ${clock(n.t)}`, n.fire.length ? 'msg' : 'obj']) : [['v', 'rien reçu', '', 'hid']]); }
    grafana(S, L, cab, run); return M;
  }
  function prometheus(S, L, cab, lamp) {
    const on = lamp[0] === 'e', T = on ? safe(() => Sim.targetList({ S }).act, []) : [];
    cab('tg:p', 'cibles', 'Prometheus, port 9090', lamp, T.length ? T.map(a => [`${a.L.l.instance}/${a.L.l.job}`, a.L.l.instance, `${labels(a.L.l, ['instance'])}${a.health === 'down' ? ' · ne répond pas' : a.health === 'unknown' ? ' · bientôt visitée' : ''}`, a.health === 'up' ? 'obj' : a.health === 'down' ? 'bad' : 'hid']) : [['v', on ? 'aucune cible' : 'Prometheus est arrêté', '', 'hid']]);
    const names = KEPT[L.n];
    if (names) {
      const rows = []; if (on) names.forEach(m => {
        const v = safe(() => B.query(S, m).v, []); if (!v.length) return; if (EACH.includes(m)) { v.forEach(s => rows.push([`${m}/${P.key(s.l)}`, m === 'up' ? `up = ${s.v}  ${s.l.instance}` : `${s.l.chemin} = ${s.v}`, m === 'up' ? labels(s.l, ['instance']) : m, m === 'up' && !s.v ? 'bad' : 'obj'])); return; } rows.push(['m' + m, m, nb(v.length, 'série'), /:/.test(m) ? 'key' : 'obj']);
      });
      if (L.n === 17 && on) ['nodes', 'prometheus'].forEach(j => { const v = safe(() => B.query(S, `count({__name__=~"go_.*", job="${j}"})`).v, []); rows.push(['g' + j, `go_* de ${j}`, v.length ? nb(v[0].v, 'série') : 'jetées avant d\'être rangées', v.length ? 'obj' : 'hid']); });
      cab('se:p', 'séries gardées', 'la base de Prometheus', null, rows.length ? rows : [['v', on ? 'rien pour l\'instant' : 'on ne peut plus les lire', '', 'hid']]);
    }
    if (L.n >= 18 && L.n <= 21) {
      const D = on ? safe(() => B.open(S), null) : null, G = D ? D.plan.filter(g => g.to === Infinity || g.to > S.at) : [], rows = [];
      G.forEach(g => g.g.rules.forEach(r => { rows.push(['r' + r.name, r.name, r.rec ? '= ' + flat(r.src) : `si ${flat(r.src)}${r.wait ? ` pendant ${r.wait} s` : ''}`, r.rec ? 'key' : 'set']); if (!r.rec) Sim.liveAlerts(S).filter(a => a.r === r).forEach(a => rows.push([`a${r.name}/${P.key(a.l)}`, `${a.fire === null ? 'pending' : 'firing'} : ${a.l.instance || r.name}`, a.fire === null ? 'on attend encore' : 'envoyée à Alertmanager', a.fire === null ? 'key' : 'bad'])); }));
      cab('ru:p', L.n === 18 ? 'règles' : 'règles et alertes', L.n === 18 ? 'calculées à l\'avance' : 'vérifiées en boucle', null, rows.length ? rows : [['v', 'aucune règle', '', 'hid']]);
    }
    if (L.n === 26) {
      const v = B.now(S, 'pr', S.at); cab('cf:p', 'réglages', 'fixés au démarrage', null, !v ? [] : [['t', 'durée gardée : ' + (v.time === '0s' ? 'sans limite' : v.time), 'retention.time', 'set'], ['s', 'taille gardée : ' + (v.size === '0B' ? 'sans limite' : v.size), 'retention.size', 'set'], ['a', 'API d\'administration : ' + (v.adm ? 'ouverte' : 'fermée'), 'enable-admin-api', v.adm ? 'bad' : 'hid'], ['l', 'rechargement à chaud : ' + (v.life ? 'ouvert' : 'fermé'), 'enable-lifecycle', v.life ? 'obj' : 'hid']]);
      cab('sn:d', 'dossier data', 'sur le disque', null, [['w', 'wal, chunks_head', 'les mesures récentes', 'log'], ...(S.snaps || []).map((t, i) => ['s' + i, `instantané de ${clock(t)}`, 'data/snapshots', 'obj'])]);
    }
  }
  function grafana(S, L, cab, run) {
    if (!seen(S, 'gf')) return; const v = B.now(S, 'gf', S.at), lamp = run('gf');
    if (L.n === 22) cab('gf:g', 'comptes', 'port 3000', lamp, v ? [['a', 'admin', v.pw === 'admin' ? 'mot de passe par défaut' : 'mot de passe changé', v.pw === 'admin' ? 'bad' : 'obj'], ['o', 'Main Org.', 'organisation n° 1', 'who']] : []);
    if (L.n !== 24) cab('gs:g', 'sources de données', L.n === 22 ? 'ce que Grafana interroge' : 'Grafana, port 3000', L.n === 22 ? null : lamp, v && v.ds.length ? v.ds.map(d => [d.uid, d.name, `${d.url}${d.def ? ' · par défaut' : ''}`, 'obj']) : [['v', 'aucune source', '', 'hid']]);
    if (L.n >= 24) { const D = v ? safe(() => Sim.boards(S), []) : []; cab('gt:g', 'tableaux de bord', L.n === 24 ? 'Grafana, port 3000' : 'lus dans des fichiers', L.n === 24 ? lamp : null, D.length ? D.flatMap(b => [['t' + b.o.uid, b.o.title, `uid ${b.o.uid}`, 'set'], ...(((b.o.templating || {}).list) || []).map(x => [`v${b.o.uid}/${x.name}`, '$' + x.name, 'variable', 'key']), ...(b.o.panels || []).map((p, i) => [`p${b.o.uid}/${i}`, p.title, `panneau ${p.type}`, 'obj'])]) : [['v', 'aucun tableau', '', 'hid']]); }
  }

  // L'horloge du laboratoire, à droite du poste central
  function extra(g, G, film, v) {
    const [cx, cy, cw] = G.core, x = cx + cw + 0.5, y = cy + 1.2, D = x + y + 2, k = v('clk', 0), C = film.clock || [0, 0]; if (!C[0]) return;
    g.box(D, x, y, 0, 2.5, 0.5, 1.25, '#2a3347', { id: 'clock' }); SceneKit.fade(g, D + 0.1, SceneKit.quad(x + 0.14, y + 0.51, 0.2, 2.22, 0.78), '#10151f', 1, k > 0 && k < 1 ? '#f3d08a' : '#4d5872', 1.3, g.attr('clock'));
    SceneKit.wall(g, D + 0.2, x + 0.34, y + 0.52, 0.44, clock(mix(C[0], C[1], k)), k > 0 && k < 1 ? '#f3d08a' : '#dfe3ec', 1, null, 15, true); g.tag('clock', [x + 1.2, y, 1.7], 'l\'heure du laboratoire', '', 99);
  }
  const spot = (G, id) => (id === 'clock' ? [G.core[0] + G.core[2] + 1.7, G.core[1] + 1.7, 1.1] : null);

  // La courbe d'un tableau : curve = { at, n (lignes qu'elle occupe), sets: [{ p: [[t, v]], tone }], win: [a, b], from, to, slope }
  const INK = { key: '#5ad1c0', dim: '#5b6478', warm: '#f3d08a', bad: '#ea8f8f' };
  function curve(g, G, b, { x, z, w, h, D, o, k }) {
    const C = b.curve, y = SceneKit.YB, X0 = x + 1.75, X1 = x + w - 0.45, top = z + h - 0.86 - C.at * 0.42 + 0.02, bot = top - C.n * 0.42 + 1.05, all = C.sets.flatMap(s => s.p.map(p => p[1])).concat(C.slope ? C.slope.map(p => p[1]) : []); if (!all.length) return;
    let lo = Math.min(...all), hi = Math.max(...all); if (hi - lo < Math.abs(hi) * 1e-9 || hi === lo) { const d = Math.abs(hi) * 0.1 || 1; lo -= d; hi += d; } const px = t => mix(X0, X1, clamp((t - C.from) / (C.to - C.from), 0, 1)), pz = q => mix(bot + 0.12, top - 0.12, (q - lo) / (hi - lo)), pt = (t, q) => iso(px(t), y, pz(q)).map(n => n.toFixed(1)).join(','), line = (P1, c, n, dash = '') => `<polyline points="${P1.map(p => pt(...p)).join(' ')}" fill="none" stroke="${c}" stroke-width="${n}" stroke-linejoin="round" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''} opacity="${o.toFixed(2)}"/>`;
    if (C.win) SceneKit.fade(g, D + 0.05, SceneKit.quad(px(C.win[0]), y, bot, px(C.win[1]) - px(C.win[0]), top - bot), '#5ad1c0', 0.13 * o, '#5ad1c0', 1);
    [bot, top].forEach(q => { const a = iso(X0, y, q), c = iso(X1, y, q); g.raw(D + 0.06, `<path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${c[0].toFixed(1)} ${c[1].toFixed(1)}" stroke="#3a4152" stroke-width="1" opacity="${o.toFixed(2)}"/>`); });
    const say = (t, xx, q, c = '#8c94a8') => SceneKit.wall(g, D + 0.2, xx, y, q, t, c, o, null, 9.5); say(cut(short(hi), 9), x + 0.2, top - 0.3); say(cut(short(lo), 9), x + 0.2, bot + 0.02); say(clock(C.from), X0, bot - 0.32); say(clock(C.to), X1 - 1.45, bot - 0.32);
    C.sets.forEach((s, i) => { const n = Math.max(1, Math.ceil(s.p.length * k)), Q = s.p.slice(0, n), c = INK[s.tone] || INK.key; if (Q.length > 1) g.raw(D + 0.1 + i * 0.001, line(Q, c, s.tone === 'dim' ? 1.2 : 2)); if (s.tone !== 'dim' || s.p.length === 1) Q.forEach(p => { const a = iso(px(p[0]), y, pz(p[1])); g.raw(D + 0.15 + i * 0.001, `<circle cx="${a[0].toFixed(1)}" cy="${a[1].toFixed(1)}" r="3.4" fill="${c}" stroke="#0f131c" stroke-width="1.5" opacity="${o.toFixed(2)}"/>`); }); });
    if (C.slope && k > 0.6) g.raw(D + 0.16, line(C.slope, INK.warm, 1.8, '5 4'));
  }
  return { facts, sideOf, extra, spot, curve, short, clock, safe, flat, labels, TYPE, COLLECT, HTTP, big, coreName: 'le programme qui répond', ORDER: ['ex', 'tg', 'se', 'cf', 'sn', 'ru', 'am', 'si', 'rc', 'gf', 'gs', 'gt'] };
})();
