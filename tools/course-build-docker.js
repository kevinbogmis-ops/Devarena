// Générateur des leçons Docker 27 et suivantes (outil de développement, hors image Docker).
// Usage : node tools/course-build-docker.js   (les leçons 1 à 26, écrites à la main, ne bougent pas)
// Les commandes sont exécutées dans un démon Docker JETABLE, pour ne rien toucher sur la machine :
//   docker run -d --privileged --name devarena-dind --hostname poste -e DOCKER_TLS_CERTDIR= docker:29-dind
// Étape : say, title, cmd, m (motif), alt, d (changement d'état de la scène), out (exemple écrit à la main), run, sub, keep, drop, max.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const COURSES = path.join(__dirname, '..', 'courses.json');
const q = s => "'" + String(s).replace(/'/g, "'\\''") + "'";

const courses = JSON.parse(fs.readFileSync(COURSES, 'utf8'));
const mod = courses.modules.find(m => m.id === 'docker');
const { sections, lessons } = require('./course-src/docker.js');

lessons.forEach((L, n) => {
  const script = `mkdir -p /tp && cd /tp && rm -rf /tp/*\n${L.setup || ''}\n` + L.steps.map((s, i) => s.cmd && s.out === undefined
    ? `${s.before || ''}\nprintf '\\n@@S${i}\\n'\neval ${q(s.run || s.cmd)} </dev/null 2>&1\n${s.after || ''}` : '').join('\n')
    + `\nprintf '\\n@@END\\n'\n${L.post || ''}\n`;
  const r = spawnSync('docker', ['exec', '-i', 'devarena-dind', 'sh'], { input: script, encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 24 });
  if (r.status === null) throw new Error(L.id + ' : exécution interrompue');
  const outs = {};
  r.stdout.replace(/\r/g, '').split('\n@@END')[0].split(/\n@@S(\d+)\n/).forEach((p, k, arr) => { if (k % 2) outs[p] = arr[k + 1]; });
  let state = { images: [], containers: [], ...L.init };
  const steps = L.steps.map((s, i) => {
    state = { ...state, ...s.d };
    const st = { say: s.say, state: JSON.parse(JSON.stringify(state)) };
    if (s.title) st.title = s.title;
    if (!s.cmd) return st;
    st.cmd = s.cmd;
    if (s.alt) st.alt = s.alt;
    if (s.m) st.match = s.m;
    if (s.out === undefined && outs[i] === undefined) throw new Error(`${L.id} étape ${i + 1} : aucune sortie`);
    let lines = Array.isArray(s.out) ? s.out : String(s.out !== undefined ? s.out : outs[i]).trimEnd().split('\n').map(l => l.trimEnd());
    lines = lines.map(l => (s.sub || []).reduce((a, [re, to]) => a.replace(re, to), l));
    if (s.keep) lines = lines.filter(l => s.keep.test(l));
    if (s.drop) lines = lines.filter(l => !s.drop.test(l));
    if (lines.length > (s.max || 16)) lines = [...lines.slice(0, (s.max || 16) - 1), '...'];
    if (lines.join('')) st.out = lines;
    return st;
  });
  const quiz = L.quiz.map(([qq, opts, why], k) => {
    const rot = (n * 3 + k * 2 + 1) % 4, o = opts.slice(), right = o.shift();
    o.splice(rot, 0, right);
    return { q: qq, options: o, answer: rot, why };
  });
  const at = mod.lessons.findIndex(l => l.id === L.id);
  const lesson = { id: L.id, title: L.t, minutes: L.min || 4, goal: L.goal, steps, recap: L.recap, quiz, labs: (mod.lessons[at] || {}).labs || [] };
  if (at >= 0) mod.lessons[at] = lesson; else mod.lessons.push(lesson);
});
mod.sections = sections;
const order = sections.flatMap(s => s.lessons);
mod.lessons.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
fs.writeFileSync(COURSES, JSON.stringify(courses, null, 2) + '\n');
console.log(`docker : ${lessons.length} leçons reconstruites, ${mod.lessons.length} au total`);
