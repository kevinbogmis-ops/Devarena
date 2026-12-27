// Générateur des leçons Git (outil de développement, hors image Docker).
// Usage : node tools/course-build-git.js [git-24 git-25 …]   (sans argument : toutes les leçons de tools/course-src/git.js)
// - Chaque leçon tourne dans un conteneur jetable : les commandes sont exécutées et leur vraie sortie recopiée.
// - La scène (fichiers, index, commits, branches, distant) est lue dans le dépôt après chaque étape, jamais écrite à la main.
// - Les leçons sont remplacées ou ajoutées dans le module « git » de courses.json ; les autres leçons ne bougent pas.
// Champs d'une étape : say, title, cmd, alt, m (motif accepté), run (commande réellement lancée si elle diffère, ex. saisie
// interactive), before (gestes invisibles avant l'étape : éditer un fichier…), out (sortie écrite à la main), sub, max, keep.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const IMAGE = 'devarena-sb-git';
const COURSES = path.join(__dirname, '..', 'courses.json');
const spec = require('./course-src/git.js');
const wanted = process.argv.slice(2);

function docker(args, input) {
  const r = spawnSync('docker', args, { encoding: 'utf8', input, env: { ...process.env, MSYS_NO_PATHCONV: '1' }, timeout: 120000 });
  if (r.error) throw r.error;
  return { code: r.status, text: (r.stdout || '').replace(/\r/g, ''), err: r.stderr };
}

// Relevé de l'état du dépôt : une ligne par information, facile à relire
const PROBE = `
D=$(git rev-parse --git-dir 2>/dev/null) || { echo norepo; ls -A | sed 's/^/file /'; exit 0; }
cd "$(git rev-parse --show-toplevel)"
echo repo
git symbolic-ref -q --short HEAD | sed 's/^/head /'
git rev-parse -q --verify HEAD 2>/dev/null | sed 's/^/at /'
find . -path ./.git -prune -o -type f -print | sed 's|^\\./|file |' | sort
git status --porcelain=v1 --ignored --untracked-files=all | sed 's/^/st /'
git for-each-ref --format='ref %(refname) %(if)%(*objectname)%(then)%(*objectname)%(else)%(objectname)%(end)' refs/heads refs/remotes refs/tags
echo "main $(git rev-list --first-parent \${LANE0:-main} 2>/dev/null | tr '\\n' ' ')"
git log --all HEAD --topo-order --reverse --format='commit %H|%P|%s' 2>/dev/null
R=$(git config remote.origin.url); [ -n "$R" ] && [ -d "\${REMOTE_DIR:-$R}" ] && git --git-dir="\${REMOTE_DIR:-$R}" log --all --topo-order --reverse --format='remote %H' 2>/dev/null
exit 0`;

function readState(text, order) {
  const st = { repo: false, work: [], index: [], commits: [], refs: {}, head: 'main' };
  const files = [], status = {}, trunk = new Set(), remote = [];
  let at = null, onBranch = false;
  const short = h => h.slice(0, 4);
  text.split('\n').forEach(l => {
    const [k, ...r] = l.split(' '); const v = r.join(' ');
    if (k === 'repo') st.repo = true;
    else if (k === 'head') { st.head = v; onBranch = true; }
    else if (k === 'at') at = short(v);
    else if (k === 'file') files.push(v);
    else if (k === 'st') status[v.slice(3).replace(/^.* -> /, '')] = v.slice(0, 2);
    else if (k === 'ref') {
      const name = v.split(' ')[0].replace(/^refs\/(heads|remotes|tags)\//, '');
      if (name !== 'origin/HEAD') st.refs[name] = short(v.split(' ')[1]);
    } else if (k === 'main') v.split(' ').filter(Boolean).forEach(h => trunk.add(h));
    else if (k === 'commit') { const [h, p, m] = v.split('|'); full[short(h)] = h; st.commits.push({ id: short(h), msg: m, lane: trunk.has(h) ? 0 : 1, parents: p.split(' ').filter(Boolean).map(short) }); }
    else if (k === 'remote') remote.push(short(v));
  });
  if (st.repo && !onBranch && at) { st.refs.HEAD = at; st.head = ''; }
  // Ordre d'affichage stable : un commit déjà montré garde sa place, les nouveaux vont à droite
  st.commits.forEach(c => { if (!order.includes(c.id)) order.push(c.id); });
  st.commits.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  if (new Set(st.commits.map(c => c.id)).size !== st.commits.length) throw new Error('deux commits ont le même identifiant court');
  files.filter(f => !f.startsWith('.git/')).forEach(name => {
    const s = status[name];
    const kind = !st.repo ? 'new' : !s ? 'ok' : s === '!!' ? 'ignored' : /U|AA|DD/.test(s) ? 'conflict' : (s === '??' || s[0] === 'A') ? 'new' : 'mod';
    st.work.push({ name, s: kind });
  });
  Object.entries(status).forEach(([name, s]) => { if (/[MADRC]/.test(s[0]) && !/U|AA|DD/.test(s)) st.index.push(name); });
  if (remote.length) st.remote = remote;
  return st;
}

function clean(text, step) {
  if (step.fix) text = step.fix(text.trim());
  let lines = text.replace(/Rebasing \(\d+\/\d+\) */g, '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\s+$/, '').split('\n').map(l => l.replace(/\s+$/, ''));
  [...(spec.sub || []), ...(step.sub || [])].forEach(([re, to]) => { lines = lines.map(l => l.replace(re, to)); });
  if (step.keep) lines = lines.filter(l => step.keep.test(l));
  const max = step.max || 20;
  if (lines.length > max) lines = [...lines.slice(0, max - (step.cut ? 1 : 2)), '...', ...(step.cut ? [] : [lines[lines.length - 1]])];
  return lines.length === 1 && lines[0] === '' ? [] : lines;
}

// Un texte ou une variante peut citer un identifiant réel : {{hash:message}} (4 caractères) ou {{hash7:message}}
function cite(text, state) {
  return text.replace(/\{\{hash(7?):(.+?)\}\}/g, (_, long, msg) => {
    const c = state.commits.find(x => x.msg === msg);
    if (!c) throw new Error(`commit « ${msg} » introuvable`);
    return long ? full[c.id].slice(0, 7) : c.id;
  });
}
const full = {};

function buildLesson(L) {
  const box = docker(['run', '-d', '--rm', IMAGE, 'sleep', '600']);
  if (box.code !== 0) throw new Error('conteneur : ' + box.err);
  const id = box.text.trim();
  let clock = Date.parse('2026-12-10T09:00:00Z') / 1000;
  const env = () => { clock += 60; return ['-e', `GIT_AUTHOR_DATE=${clock} +0100`, '-e', `GIT_COMMITTER_DATE=${clock} +0100`, '-e', 'GIT_EDITOR=true', '-e', 'PAGER=cat', '-e', 'GIT_MERGE_AUTOEDIT=no', ...Object.entries(L.env || {}).flatMap(([k, v]) => ['-e', `${k}=${v}`])]; };
  let cwd = L.cwd || '/projet';
  const sh = (script, dir = cwd) => docker(['exec', '-i', ...env(), '-w', dir, id, 'sh'], script);
  // c "message" : tout commiter, avec une minute de plus à chaque fois
  const HELP = `T=${clock}; c() { T=$((T+60)); export GIT_AUTHOR_DATE="$T +0100" GIT_COMMITTER_DATE="$T +0100"; git add -A && git commit -q -m "$1"; }\n`;
  try {
    if (L.setup) { const r = sh('set -e\n' + HELP + L.setup, '/projet'); if (r.code !== 0) throw new Error(`${L.id} : préparation en échec\n${r.text}${r.err}`); clock += 3600; }
    const order = [];
    const steps = L.steps.map((s, i) => {
      if (s.before) { const r = sh('set -e\n' + HELP + s.before); if (r.code !== 0) throw new Error(`${L.id} étape ${i + 1} : geste préparatoire en échec\n${r.text}${r.err}`); clock += 600; }
      const st = { say: s.say };
      let out;
      if (s.cmd) {
        const r = s.out && !s.run ? { text: '' } : sh('exec 2>&1\n' + (s.run || s.cmd));
        out = s.out || clean(r.text, s);
        if (process.env.VERBOSE) console.log(`${L.id}.${i + 1} $ ${s.cmd}  [${r.code}]\n   ${out.join('\n   ')}`);
      }
      if (s.cd) cwd = s.cd;
      const state = readState(sh(PROBE).text, order);
      if (s.state) Object.assign(state, s.state(state));
      if (process.env.VERBOSE) console.log('   >> ' + JSON.stringify({ w: state.work.map(w => w.name + ':' + w.s).join(' '), i: state.index.join(' '), c: state.commits.map(c => c.id + (c.lane ? "'" : '')).join(' '), refs: state.refs, head: state.head, remote: state.remote }));
      st.state = state;
      if (s.cmd) {
        st.cmd = s.cmd;
        if (s.alt) st.alt = s.alt.map(a => cite(a, state));
        if (s.m) st.match = s.m;
        if (out.length) st.out = out;
      }
      if (s.title) st.title = s.title;
      st.say = cite(st.say, state);
      return st;
    });
    const quiz = L.quiz.map(([q, opts, why], k) => {
      const rot = (L.id.length + L.id.charCodeAt(L.id.length - 1) + k * 2 + 1) % 4; // bonne réponse donnée en premier, puis déplacée
      const o = opts.slice(); const right = o.shift(); o.splice(rot, 0, right);
      return { q, options: o, answer: rot, why };
    });
    return { id: L.id, title: L.title, minutes: L.minutes, goal: L.goal, steps, recap: L.recap, quiz, labs: L.labs || [] };
  } finally {
    docker(['rm', '-f', id]);
  }
}

const file = JSON.parse(fs.readFileSync(COURSES, 'utf8'));
const mod = file.modules.find(m => m.id === 'git');
spec.lessons.filter(L => !wanted.length || wanted.includes(L.id)).forEach(L => {
  const lesson = buildLesson(L);
  const at = mod.lessons.findIndex(l => l.id === L.id);
  if (at >= 0) { lesson.labs = [...new Set([...mod.lessons[at].labs, ...lesson.labs])]; mod.lessons[at] = lesson; } else mod.lessons.push(lesson);
  console.log(`${L.id} : ${lesson.steps.length} étapes`);
});
// Les sections donnent l'ordre d'affichage du module
const have = new Map(mod.lessons.map(l => [l.id, l]));
mod.sections = spec.sections.map(([title, ids]) => ({ title, lessons: ids.filter(i => have.has(i)) }));
mod.lessons = mod.sections.flatMap(s => s.lessons.map(i => have.get(i)));
if (mod.lessons.length !== have.size) throw new Error('une leçon n’est rangée dans aucune section');
mod.scene = 'git';
mod.lessons.forEach(l => spec.states(l.id, l.steps).forEach((state, i) => { l.steps[i].state = state; }));
fs.writeFileSync(COURSES, JSON.stringify(file, null, 2) + '\n');
