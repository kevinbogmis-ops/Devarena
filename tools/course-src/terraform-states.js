// États de scène du module Terraform. Rien n'est décrit à la main : on part des fichiers écrits par `setup`,
// puis on joue les commandes (et les changements cachés, `hidden`) avec le petit Terraform de la page
// (public/js/scene-tf-sim.js). Seuls les tirages au sort viennent des vraies sorties.
// Usage : node tools/course-states.js terraform
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const box = vm.createContext({ console, TextEncoder });
['scene-tf-hcl.js', 'scene-tf-sim.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '../../public/js', f), 'utf8'), box));
const Sim = vm.runInContext('TfSim', box);
const LESSONS = [...require('./terraform-a.js'), ...require('./terraform-b.js'), ...require('./terraform-c.js')];

// Les tirages au sort des vraies leçons (noms, mots de passe, identifiants)
const SEED = {
  3: { 'random_pet.nom': ['live-puma'] },
  5: { lineage: '9efb7e84-d536-b322-9f58-c9ca0ae81f03' },
  9: { 'random_pet.serveur': ['happy-sloth'] },
  14: { 'terraform_data.notification': ['32bd24d8-da5b-b9dd-fd09-35603de818c3', 'dbf0e1a9-00e6-a00b-e60d-d1ece04e3ff4'] }
};

function start(n) {
  const L = LESSONS[n - 1], S = { files: {}, real: {}, tf: { default: { serial: 0, res: [], outs: {} } }, ws: 'default', where: '', got: {}, mods: [] };
  if (SEED[n]) S.seed = SEED[n];
  for (const m of L.setup.matchAll(/cat > (\S+) <<'EOF'\n([\s\S]*?)\nEOF/g)) S.files[m[1]] = m[2];
  const other = /^echo "([^"]*)" > (\S+)$/m.exec(L.setup);
  if (other) S.real[other[2]] = { c: other[1] + '\n', by: 'autre' };
  return ['terraform init', 'terraform apply -auto-approve'].reduce((s, c) => (L.setup.includes(c) ? play(c, s, n) : s), S);
}
function play(cmd, S, n) {
  const r = Sim.run(cmd, S);
  if (!r.sure) throw new Error(`terraform-${n} : « ${cmd} » n'est pas simulée`);
  return r.state;
}

module.exports = (id, steps) => {
  const n = Number(id.split('-')[1]), src = LESSONS[n - 1].steps;
  let S = start(n);
  return steps.map((s, i) => {
    const was = S;
    if (src[i].hidden) S = play(src[i].hidden, S, n);
    if (s.cmd) S = play(s.cmd, S, n);
    return i ? S : { ...S, was };
  });
};
