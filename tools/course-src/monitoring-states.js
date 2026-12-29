// États de scène du module Monitoring. On part des fichiers et des programmes lancés par `setup`, aux instants mesurés pendant
// la génération (monitoring-times.json, écrit par tools/mon-data.js), puis on joue les commandes avec le petit laboratoire de la page
// (public/js/scene-mon-sim.js). Usage : node tools/course-states.js monitoring
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const box = vm.createContext({ console, TextEncoder, TextDecoder });
['ans-text', 'mon-data', 'mon-promql', 'mon-jq', 'mon-tsdb', 'mon-sim'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, `../../public/js/scene-${f}.js`), 'utf8'), box));
const { Sim, Db } = vm.runInContext('({ Sim: MonSim, Db: MonTsdb })', box);
const LESSONS = ['a', 'b', 'c', 'c2', 'd', 'e'].flatMap(x => require(`./monitoring-${x}.js`));
const TIMES = require('./monitoring-times.json');

const NE = 'node_exporter > /tmp/ne.log 2>&1 &', NE2 = 'node_exporter --web.listen-address=:9101 > /tmp/ne2.log 2>&1 &', PROM = 'prometheus --config.file=prometheus.yml --web.enable-lifecycle --web.enable-admin-api > /tmp/prometheus.log 2>&1 &';
const DUO = [[0.01, NE], [0.52, PROM]], TRIO = [[0.01, NE], [0.52, NE2], [1.03, PROM]], HOOK = [0.005, 'python3 recepteur.py > /dev/null 2>&1 &'];
// Ce que `setup` lance, et quand
const START = {
  1: [[0.01, NE]], 2: [[0.01, NE]], 3: [[0.01, NE]], 4: DUO, 5: [[0.01, NE]], 6: TRIO, 14: [], 15: DUO, 16: [[0.02, 'node_exporter --collector.textfile.directory=textfile > /tmp/ne.log 2>&1 &'], [0.53, PROM]], 17: TRIO, 19: TRIO,
  25: [...DUO, [13.05, 'grafana server --homepath=/usr/share/grafana > /tmp/grafana.log 2>&1 &']],
  20: [HOOK, ...TRIO], 21: [HOOK, ...TRIO, [1.54, 'alertmanager --config.file=alertmanager.yml > /tmp/am.log 2>&1 &'], [2.05, 'pkill -f listen-address=:9101']]
};
const expo = (help, type, rows) => `# HELP ${help}\n# TYPE ${help.split(' ')[0]} ${type}\n${rows.join('\n')}\n`;
const FILES = {
  16: {
    'textfile/demo.prom': expo('demo_requetes_total Requetes par utilisateur.', 'counter', Array.from({ length: 300 }, (x, i) => `demo_requetes_total{utilisateur="u${i + 1}"} 1`)),
    'textfile/erreurs.prom': expo('demo_erreurs_total Erreurs par statut.', 'counter', ['400', '404', '500'].map(s => `demo_erreurs_total{statut="${s}"} 1`)),
    'textfile/mauvais.prom': expo('demo_latence_ms Latence.', 'gauge', ['demo_latence_ms 12']) + expo('demo_requetes Requetes.', 'counter', ['demo_requetes 5'])
  }
};

function play(S, cmd, n) {
  const r = Sim.replay(cmd, S);
  if (!r.sure) throw new Error(`monitoring-${n} : « ${cmd.slice(0, 200)} » n'est pas simulée (${r.why})`);
  return r;
}
function start(n) {
  const S = Sim.empty(), T = TIMES[n], abs = x => Db.r3(Db.BASE + x), setup = LESSONS[n - 1].setup || '', B = Object.entries(T.up);
  if (n >= 7 && n <= 13 || n === 18) S.rec = n;
  if (B.length) { S.off = Object.fromEntries(B.map(([k, g]) => [k, abs(g[0])])); S.grid = Object.fromEntries(B.map(([k, g]) => [k, g.map(abs)])); }
  if (n >= 7 && n <= 13 && n !== 12 || n === 18) S.busy = true;
  if (n === 18) S.roff = { 'regles.yml/machine': abs(T.rule['instance:cpu_utilisation:ratio']) }; else if (T.rule.ALERTS) S.roff = { 'alertes.yml/disponibilite': abs(T.rule.ALERTS) };
  if (n >= 20 && n < 22) S.sec = T.f;
  if (n === 21) S.am.next = '0f3c9a52-1c8e-4d7a-9b61-2e4f6a8d1c35';
  const files = { ...(FILES[n] || {}) }; for (const m of setup.matchAll(/^cat > (\S+) <<'(\w+)'\n([\s\S]*?\n)\2$/gm)) files[m[1]] = m[3];
  S.at = abs(0.001); Object.entries(files).forEach(([p, t]) => { S.files[p] = t; if (/\.(prom|json)$/.test(p)) Db.track(S, p, t); });
  if (/mkdir -p textfile/.test(setup)) S.dirs.push('textfile');
  // Les mesures affichées par la leçon elle-même, quand elles ne viennent pas d'un relevé
  if ([1, 2, 5].includes(n)) { S.ov = {}; LESSONS[n - 1].seen.forEach(l => { const m = /^(node_[^ ]+) (\S+)$/.exec(l); if (m) S.ov[m[1]] = Number(m[2]); }); }
  return (START[n] || DUO).reduce((s, [t, c]) => { s.at = abs(t); return play(s, c, n).state; }, S);
}

module.exports = (id, steps, probe) => {
  const n = Number(id.split('-')[1]), T = TIMES[n]; LESSONS[n - 1].seen = steps.flatMap(s => s.out || []);
  let S = start(n); const at = i => { for (let k = i; k < steps.length; k++) if (T.s[k] !== undefined) return T.s[k]; return T.s.end; };
  S.at = Db.r3(Db.BASE + at(0));
  const out = [], first = JSON.parse(JSON.stringify(S));
  steps.forEach((s, i) => {
    const from = JSON.parse(JSON.stringify(S));
    if (s.cmd) {
      // L'instant exact de la réponse est écrit dans certaines sorties : on s'y cale
      const t = /=> \S+ @\[([\d.]+)\]|"value":\[([\d.]+),/.exec((s.out || []).join('\n')); if (t) from.at = (i ? out[i - 1] : first).at = Number(t[1] || t[2]);
      const r = play(from, s.cmd, `${n}:${i + 1}`); if (probe) probe(n, i, s, from); S = r.state; S.at = Db.r3(Db.BASE + at(i + 1));
    }
    out.push(i ? S : { ...S });
  });
  out[0].was = first; return out;
};
module.exports.Sim = Sim;
