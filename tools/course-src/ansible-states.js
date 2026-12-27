// États de scène du module Ansible. Rien n'est décrit à la main : on part des fichiers écrits par le bac à sable
// et par `setup`, puis on joue les commandes (et les changements cachés, `hidden`) avec le petit Ansible de la page
// (public/js/scene-ans-sim.js). Seules les lignes chiffrées de la leçon Vault viennent de la vraie sortie.
// Usage : node tools/course-states.js ansible
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const box = vm.createContext({ console, TextEncoder });
['scene-tf-hcl.js', 'scene-tf-sim.js', 'scene-ans-text.js', 'scene-ans-sim.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '../../public/js', f), 'utf8'), box));
const Sim = vm.runInContext('AnsSim', box);
const LESSONS = ['a', 'b', 'c', 'd'].flatMap(x => require(`./ansible-${x}.js`));
const SKELETON = { dirs: ['files', 'templates'], files: { 'README.md': 'Role Name\n=========\n', 'handlers/main.yml': '---\n# handlers file for roles/web\n', 'meta/main.yml': '---\n', 'vars/main.yml': '---\n# vars file for roles/web\n', 'tests/inventory': 'localhost\n', 'tests/test.yml': '---\n' } }; // ansible-galaxy role init

function start(n, pre) {
  const machine = () => ({ fs: {}, pk: ['tree'], us: [], gr: [] }), S = { files: {}, dirs: [], m: { localhost: machine(), web1: machine(), web2: machine(), db1: machine() }, vault: {}, coll: {} };
  const text = pre + '\n' + (LESSONS[n - 1].setup || ''), put = (p, c) => { if (p[0] === '/') S.m.localhost.fs[p] = { c, mode: '0644', own: 'student' }; else S.files[p] = c; };
  if (/role init roles\/web/.test(text)) { S.dirs = SKELETON.dirs.map(d => 'roles/web/' + d); Object.entries(SKELETON.files).forEach(([p, c]) => put('roles/web/' + p, c)); }
  const jobs = [...text.matchAll(/^cat > (\S+) <<'(EOF|FIN)'\n([\s\S]*?\n)\2$/gm)].map(m => [m.index, m[1], m[3]]);
  for (const m of text.matchAll(/^printf '([^']*)' > (\S+)$/gm)) jobs.push([m.index, m[2], m[1].replace(/\\n/g, '\n')]);
  for (const m of text.matchAll(/^echo "([^"]*)" > (\S+)$/gm)) jobs.push([m.index, m[2], m[1] + '\n']);
  jobs.sort((a, b) => a[0] - b[0]).forEach(([, p, c]) => put(p, c));
  for (const m of text.matchAll(/^sed 's\/(.*?)\/(.*)\/' (\S+) > (\S+)$/gm)) put(m[4], S.files[m[3]].split('\n').map(l => l.replace(new RegExp(m[1]), () => m[2].replace(/\\n/g, '\n'))).join('\n'));
  return S;
}
function play(cmd, S, n) {
  const r = Sim.run(cmd, S);
  if (!r.sure) throw new Error(`ansible-${n} : « ${cmd} » n'est pas simulée (${r.why})`);
  return r.state;
}

module.exports = pre => (id, steps) => {
  const n = Number(id.split('-')[1]), src = LESSONS[n - 1].steps;
  let S = start(n, pre);
  const secret = steps.find(s => /^head .*secrets/.test(s.cmd || ''));
  if (secret) S.seed = secret.out.slice(1);
  return steps.map((s, i) => {
    const was = S;
    if (src[i].hidden) S = play(src[i].hidden, S, n);
    if (s.cmd) S = play(s.cmd, S, n);
    return i ? S : { ...S, was };
  });
};
