// Prépare public/js/scene-mon-data.js : les vrais relevés dont part la scène vivante Monitoring.
// 1. RECORD_DIR=<dossier> node tools/course-build.js monitoring   → un relevé par leçon (monitoring-N.txt)
// 2. dans le bac à sable : curl -s localhost:9100/metrics > node.txt ; curl -s localhost:9090/metrics > prometheus.txt (même dossier)
// 3. node tools/mon-data.js <dossier>
const fs = require('fs');
const path = require('path');

const DIR = process.argv[2];
if (!DIR) { console.error('Usage : node tools/mon-data.js <dossier des relevés>'); process.exit(1); }
const read = f => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r/g, '');
// Leçons dont on garde les mesures (PromQL) ; les autres utilisent celles de la leçon 10
const LESSONS = [7, 8, 9, 10, 11, 12, 13, 18];
// Des durées internes, sans intérêt pour les leçons : la page les fait varier elle-même
const SKIP = /^node_(scrape_collector_duration|softnet|cooling|time_seconds)/;

const SHORT = { counter: 'c', gauge: 'g', summary: 's', histogram: 'h', untyped: 'u' };
function compact(text) {
  const out = []; const keys = []; let help = ''; let fam = '';
  text.split('\n').forEach(l => {
    let m;
    if ((m = /^# HELP (\S+) (.*)$/.exec(l))) { [, fam, help] = m; return; }
    if ((m = /^# TYPE (\S+) (\w+)$/.exec(l))) { if (m[1] !== fam) help = ''; fam = m[1]; out.push(`${fam}|${SHORT[m[2]]}|${help}`); return; }
    if (!l) return;
    m = /^([^ {]+)(\{.*\})? (\S+)$/.exec(l);
    out.push(` ${m[1].slice(fam.length)}${m[2] || ''} ${m[3]}`);
    const labels = {}; for (const x of (m[2] || '').matchAll(/(\w+)="((?:[^"\\]|\\.)*)"/g)) if (x[2] !== '') labels[x[1]] = x[2];
    for (const k of ['le', 'quantile']) if (/^\d+$/.test(labels[k] || '')) labels[k] += '.0';
    keys.push([m[1], labels, m[3]]);
  });
  return { text: out.join('\n'), keys };
}
const id = (n, l) => n + JSON.stringify(Object.entries(l).filter(([k]) => k !== 'instance' && k !== 'job').sort());
// Les horodatages du relevé de base sont ramenés à l'horloge des leçons
const node = compact(read('node.txt')); const prom = compact(read('prometheus.txt'));
const boot = Number(/^node_boot_time_seconds (\S+)$/m.exec(read('node.txt'))[1]); const taken = Number(/^node_time_seconds (\S+)$/m.exec(read('node.txt'))[1]);
node.text = node.text.replace(/^ (1\.79\d+e\+09)$/gm, (x, v) => (Number(v) === boot ? ` ${Math.round(1797000000 - (taken - boot))}` : ' 1797000000'));
prom.text = prom.text.replace(/^ (1\.79\d+e\+09)$/gm, ' 1797000000').replace(/ (1\.79\d+e\+12)$/gm, ' 1797000000000');

const rec = {};
LESSONS.forEach(n => {
  const raw = read(`monitoring-${n}.txt`); const t0 = Number(/@@T0 ([\d.]+)/.exec(raw)[1]);
  const all = JSON.parse(raw.split('@@REC\n')[1].trim().split('\n')[0]).data.result;
  const pick = (test, base) => {
    const list = all.filter(s => test(s.metric)); const up = list.find(s => s.metric.__name__ === 'up'); if (!up) return null;
    const g = up.values.map(v => Number((v[0] - t0).toFixed(3))); const at = new Map(base.keys.map((k, i) => [id(k[0], k[1]), i]));
    const s = list.map(x => {
      const { __name__: name, ...l } = x.metric; const i = at.get(id(name, l));
      if (i === undefined || SKIP.test(name) || !(base === node ? /^node_/ : /^prometheus_http_requ/).test(name) || x.values.length !== g.length) return null;
      const v = x.values.map(y => y[1]); if (v.every(y => y === v[0]) && Number(v[0]) === Number(base.keys[i][2])) return null;
      const cents = v.every(y => /^\d+(\.\d{1,2})?$/.test(y));
      if (v.every(y => y === v[0])) return `${i}=${v[0]}${' '.repeat(v.length - 1)}`;
      return cents ? `${i}:${v[0]} ${v.slice(1).map((y, k) => Math.round((Number(y) - Number(v[k])) * 100)).join(' ')}` : `${i}=${v.map((y, k) => (k && y === v[k - 1] ? '' : y)).join(' ')}`;
    }).filter(Boolean);
    return { g, s: s.join(';') };
  };
  const a = pick(m => m.instance === 'localhost:9100', node); const b = pick(m => m.job === 'prometheus', prom);
  rec[n] = { g: a.g, s: a.s, ...(b ? { p: b.g, ps: b.s } : {}) };
});
const q = t => '`' + t.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';
fs.writeFileSync(path.join(__dirname, '../public/js/scene-mon-data.js'), `// Vrais relevés de node_exporter 1.13 et de Prometheus 3.17, faits dans le laboratoire des leçons Monitoring.
// Fichier produit par tools/mon-data.js : ne pas le modifier à la main.
// node, prom : « nom|type|aide » puis une ligne « étiquettes valeur » par série.
// rec[leçon] : g = instants des collectes, s = séries qui changent (n° de ligne, première valeur, puis écarts en centièmes après « : », ou valeurs après « = »).
const MonData = {
  node: ${q(node.text)},
  prom: ${q(prom.text)},
  rec: ${JSON.stringify(rec)}
};
`);
// Les horaires de toutes les leçons, pour tools/course-src/monitoring-states.js
const times = {};
fs.readdirSync(DIR).filter(f => /^monitoring-\d+\.txt$/.test(f)).forEach(f => {
  const raw = read(f); const t0 = Number(/@@T0 ([\d.]+)/.exec(raw)[1]); const n = /\d+/.exec(f)[0]; const frac = t0 % 1; const T = { f: Number((frac >= 0.5 ? frac - 1 : frac).toFixed(3)), s: {}, up: {}, rule: {} };
  for (const m of raw.matchAll(/@@T([\d.]+)\n@@S(\d+)/g)) T.s[m[2]] = Number((m[1] - t0).toFixed(3));
  const end = /@@T([\d.]+)\n@@REC/.exec(raw); if (end) T.s.end = Number((end[1] - t0).toFixed(3));
  try {
    JSON.parse(raw.split('@@REC\n')[1].trim().split('\n')[0]).data.result.forEach(s => {
      const m = s.metric; const g = s.values.map(v => Number((v[0] - t0).toFixed(3)));
      if (m.__name__ === 'up') T.up[`${m.instance}/${m.job}`] = g; else if (/:|^ALERTS$/.test(m.__name__)) T.rule[m.__name__] = Math.min(T.rule[m.__name__] ?? Infinity, g[0]);
    });
  } catch { /* leçon sans Prometheus */ }
  times[n] = T; // f : fraction de seconde perdue quand les dates affichées sont ramenées à l'horloge des leçons
});
fs.writeFileSync(path.join(__dirname, 'course-src/monitoring-times.json'), `${JSON.stringify(times)}\n`);
console.log('scene-mon-data.js et monitoring-times.json écrits');
