// États de scène du module AWS. On part des fichiers et des ressources créés par `setup`, puis on joue les commandes
// (et les changements cachés, `hidden` et `after`) avec le petit AWS de la page (public/js/scene-aws-sim.js).
// Les identifiants que la leçon montre viennent de sa vraie sortie (SEED) ; les autres sont fabriqués.
// Usage : node tools/course-states.js aws
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const box = vm.createContext({ console, TextEncoder, TextDecoder });
['scene-aws-text.js', 'scene-aws-sim.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '../../public/js', f), 'utf8'), box));
const Sim = vm.runInContext('AwsSim', box);
const LESSONS = ['a', 'b', 'c', 'd'].flatMap(x => require(`./aws-${x}.js`));
// Leçons où le réseau par défaut du compte sert ou se voit
const NET = [11, 12, 13, 14, 15, 16, 31, 33, 34];
// Un second appel de la fonction, pour comparer démarrage à froid et à chaud
const SIDE = { 32.4: "aws lambda invoke --function-name bonjour --payload '{\"nom\":\"Ada\"}' reponse.json >/dev/null" };
const ID = /\b(vpc|i|subnet)-[0-9a-f]{17}\b/g;

function play(cmd, S, n) {
  const r = Sim.run(cmd, S);
  if (!r.sure) throw new Error(`aws-${n} : « ${cmd} » n'est pas simulée (${r.why})`);
  return r.state;
}
function start(n, steps) {
  const S = { files: {}, vars: {}, r: {}, t: 0, n: n * 100, seed: {} };
  steps.forEach(s => { for (const m of (s.out || []).join('\n').matchAll(ID)) { const l = S.seed[m[1]] = S.seed[m[1]] || []; if (!l.includes(m[0])) l.push(m[0]); } for (const m of (s.out || []).join('\n').matchAll(/targetgroup\/web\/(\w+)/g)) S.seed.arn = [m[1]]; for (const m of (s.out || []).join('\n').matchAll(/"UserId": "([a-z0-9]{20})"/g)) S.seed.uid = [m[1]]; for (const m of (s.out || []).join('\n').matchAll(/^(ami-\w+)$/gm)) S.ami = m[1]; });
  const mine = S.seed; if (NET.includes(n)) { S.seed = {}; Sim.defaults(S); S.seed = mine; }
  return setup(S, LESSONS[n - 1].setup || '', n);
}
// Le script de départ : fichiers, puis commandes jouées une à une
function setup(S, text, n) {
  text = text.replace(/^curl .*$/m, '').replace(/^python3 -m zipfile -c (\S+) (\S+)$/m, (m, z) => { S.files[z] = '(archive : app.py)\n'; return ''; });
  text = text.replace(/^cat > (\S+) <<'(EOF|FIN)'\n([\s\S]*?\n)\2$/gm, (m, p, q, c) => { S.files[p] = c; return ''; }).replace(/mkdir -p \S+ && /g, '');
  text.split('\n').filter(l => l.trim()).forEach(l => { S = play(l, S, n); });
  S.t = 0;
  return S;
}

module.exports = (id, steps) => {
  const n = Number(id.split('-')[1]), src = LESSONS[n - 1].steps;
  let S = start(n, steps);
  return steps.map((s, i) => {
    const was = S;
    // Ce qui change sans que l'apprenant ne tape rien : `after` de l'étape précédente, `hidden`, et SIDE
    [i && src[i - 1].after, src[i].hidden, SIDE[`${n}.${i + 1}`]].filter(Boolean).forEach(c => { S = play(c, S, n); });
    const from = S;
    if (s.cmd) S = play(s.cmd, S, n);
    return !i || from !== was ? { ...S, was: from } : S;
  });
};
