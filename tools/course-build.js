// Générateur des leçons d'un module à partir de tools/course-src/<module>.js (outil de développement, hors image Docker).
// Usage : node tools/course-build.js <module> [--no-run]
// - Les commandes d'une étape (champ `cmd`) sont EXÉCUTÉES dans un conteneur jetable (sandbox) et leur vraie sortie
//   est recopiée dans `out`, sauf si l'étape fournit déjà `out` (sortie d'exemple écrite à la main).
// - Le résultat remplace le module du même id dans courses.json (les autres modules sont conservés).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const [, , modId, flag] = process.argv;
// --from N : ne (re)construit que les leçons de rang >= N ; les précédentes sont reprises telles quelles de courses.json
const fromAt = process.argv.indexOf('--from');
const FROM = fromAt > 0 ? parseInt(process.argv[fromAt + 1], 10) : 0;
if (!modId) { console.error('Usage : node tools/course-build.js <module> [--no-run]'); process.exit(1); }
const spec = require(path.join(__dirname, 'course-src', modId + '.js'));
const COURSES = path.join(__dirname, '..', 'courses.json');
const sb = spec.sandbox || null;
const MAX_LINES = 16;

const q = s => "'" + String(s).replace(/'/g, "'\\''") + "'";

// Leçons à plusieurs machines (sb.machines : { nom: ip }) : des conteneurs neufs pour chaque leçon, sur un réseau à part
const docker = (...args) => spawnSync('docker', args, { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
const boxes = sb && sb.machines ? Object.entries(sb.machines) : [];
function machines(up) {
  boxes.forEach(([name]) => docker('rm', '-f', `${sb.net}-${name}`));
  if (!up) return;
  boxes.forEach(([name, ip]) => {
    const r = docker('run', '-d', '--rm', '--name', `${sb.net}-${name}`, '--hostname', name, '--network', sb.net, '--network-alias', name, '--ip', ip, '--user', 'root', '--entrypoint', '/usr/sbin/sshd', sb.image, '-D');
    if (r.status) throw new Error(`machine ${name} : ${r.stderr}`);
  });
}

function runLesson(lesson, attempt = 1) {
  const runnable = lesson.steps.map((s, i) => ({ s, i })).filter(({ s }) => s.cmd && s.out === undefined && !s.noRun);
  if (!runnable.length || !sb || flag === '--no-run') return {};
  const script = [`export LESSON=${lesson.id}`, sb.pre || '', spec.clock ? "printf '\\n@@T0 %s\\n' $(date +%s.%3N)" : '', lesson.setup || ''].join('\n') + '\n' + lesson.steps.map((s, i) => {
    if (!s.cmd || s.out !== undefined || s.noRun) return s.hidden ? s.hidden : '';
    return `${spec.clock ? `printf '\\n@@T%s' $(date +%s.%3N)\n` : ''}printf '\\n@@S${i}\\n'\n${(s.pre ? s.pre + '\n' : '')}eval ${q(s.run || s.cmd)} </dev/null 2>&1\n${s.after || ''}`;
  }).join('\n') + '\n';
  // Relevé facultatif en fin de leçon (spec.record), pour caler le simulateur d'une scène vivante sur de vraies mesures
  const rec = spec.record && process.env.RECORD_DIR ? `\nprintf '\\n@@T%s\\n@@REC\\n' $(date +%s.%3N)\n${spec.record}\n` : '';
  const post = [sb.post, lesson.post].filter(Boolean).join('\n');
  const full = script + rec + (post ? `\nprintf '\\n@@END\\n'\n` + post : '');
  const args = sb.exec
    ? ['exec', '-t', sb.exec, sb.shell || 'sh', ...(sb.shellArgs || ['-c']), full]
    : ['run', '--rm', '-t', ...(sb.args || []), '--entrypoint', sb.shell || 'bash', sb.image, ...(sb.shellArgs || ['-c']), full];
  machines(true);
  const r = spawnSync('docker', args, { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' }, timeout: 300000, maxBuffer: 1 << 24 });
  machines(false);
  if (r.status === null) throw new Error(lesson.id + ' : exécution interrompue');
  const text = (r.stdout || '').replace(/\r/g, '').split('\n@@END')[0];
  if (process.env.DEBUG_LESSON === lesson.id) console.error(r.status, r.signal, text.slice(-1500));
  const outs = {};
  if (spec.clock) outs.shift = Number((/@@T0 ([\d.]+)/.exec(text) || [])[1]) - spec.clock.base;
  if (rec) fs.writeFileSync(path.join(process.env.RECORD_DIR, lesson.id + '.txt'), text);
  text.split('\n@@REC')[0].replace(/\n@@T[\d.]+(?=\n|$)/g, '').split(/\n@@S(\d+)\n/).forEach((part, k, arr) => { if (k % 2 === 1) outs[Number(part)] = arr[k + 1]; });
  const missing = runnable.filter(({ i }) => outs[i] === undefined);
  if (missing.length && attempt < 3) { console.error(`${lesson.id} : sorties manquantes (étapes ${missing.map(m => m.i + 1)}), nouvel essai ${attempt + 1}`); return runLesson(lesson, attempt + 1); }
  return outs;
}

function clean(raw, lesson, step, d) {
  let lines = String(raw || '').replace(/[^\n]\x08/g, '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\s+$/g, '').split('\n').map(l => l.replace(/\s+$/g, ''));
  if (d) lines = lines.map(l => spec.clock.shift(l, d));
  const subs = [...(spec.sub || []), ...(lesson.sub || []), ...(step.sub || [])];
  lines = lines.map(l => subs.reduce((acc, [re, rep]) => acc.replace(re, rep), l));
  if (spec.drop) lines = lines.filter(l => !spec.drop.test(l));
  if (step.drop) lines = lines.filter(l => !step.drop.test(l));
  const max = (spec.ignoreStepMax ? spec.max : step.max || spec.max) || MAX_LINES;
  if (lines.length > max) lines = [...lines.slice(0, max - 4), '...', ...lines.slice(-3)];
  return lines.filter((l, i) => !(l === '' && (i === 0 || i === lines.length - 1)));
}

const modules = JSON.parse(fs.readFileSync(COURSES, 'utf8'));
const existing = modules.modules.find(m => m.id === modId);
if (boxes.length) docker('network', 'create', '--subnet', sb.subnet, sb.net);
const lessons = spec.lessons.map((L, n) => {
  const id = `${modId}-${n + 1}`;
  if (FROM && n + 1 < FROM) {
    const kept = existing && existing.lessons.find(l => l.id === id);
    if (!kept) throw new Error(`${id} absente de courses.json : impossible de la reprendre avec --from`);
    return kept;
  }
  const lesson = { ...L, id };
  const outs = runLesson(lesson);
  let state = JSON.parse(JSON.stringify({ zones: lesson.init || {} }));
  const steps = lesson.steps.map((s, i) => {
    if (s.z) state = { zones: { ...state.zones, ...JSON.parse(JSON.stringify(s.z)) } };
    const st = { say: s.say, state: JSON.parse(JSON.stringify(state)) };
    if (s.cmd) {
      st.cmd = s.cmd;
      if (s.alt) st.alt = s.alt;
      if (s.m) st.match = s.m;
      const raw = s.out !== undefined ? s.out : outs[i];
      if (raw === undefined && sb && flag !== '--no-run' && !s.noRun) throw new Error(`${id} étape ${i + 1} : aucune sortie capturée pour « ${s.cmd} »`);
      const out = s.out !== undefined ? (Array.isArray(s.out) ? s.out : String(s.out).split('\n')) : clean(raw, lesson, s, outs.shift);
      if (out.length && !(out.length === 1 && out[0] === '')) st.out = out;
    }
    if (s.title) st.title = s.title;
    return st;
  });
  if (spec.states) spec.states(id, steps).forEach((s, i) => { steps[i].state = s; }); // scène vivante : états structurés
  const quiz = (L.quiz || []).map(([qq, opts, why], k) => {
    const rot = (n * 3 + k * 2 + 1) % 4; // la bonne réponse est donnée en premier, puis déplacée
    const o = opts.slice(); const right = o.shift(); o.splice(rot, 0, right);
    return { q: qq, options: o, answer: rot, why };
  });
  return { id, title: L.t, minutes: L.min || 4, goal: L.goal, steps, recap: L.recap, quiz, labs: L.labs || [] };
});
if (boxes.length) docker('network', 'rm', sb.net);

let at = 0;
let sections = spec.module.sections.map(([title, count]) => { const ids = lessons.slice(at, at + count).map(l => l.id); at += count; return { title, lessons: ids }; });
if (process.env.PARTIAL) { /* module en cours d'écriture : on ne garde que les leçons déjà écrites */ } else if (at !== lessons.length) throw new Error(`sections : ${at} leçons réparties pour ${lessons.length} écrites`);
if (process.env.PARTIAL) { const have = new Set(lessons.map(l => l.id)); sections = sections.map(sec => ({ ...sec, lessons: sec.lessons.filter(i => have.has(i)) })).filter(sec => sec.lessons.length); }
// Les labs sont rattachés après coup (tools/labs-*.js) : une reconstruction ne doit pas les perdre
const linked = new Map((JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'courses.json'), 'utf8')).modules.find(m => m.id === modId)?.lessons || []).map(l => [l.id, l.labs]));
lessons.forEach(l => { if (!l.labs?.length && linked.get(l.id)?.length) l.labs = linked.get(l.id); });
const mod = { id: modId, category: spec.module.category, scene: spec.module.scene || 'zones', title: spec.module.title, intro: spec.module.intro, more: spec.module.more, zones: spec.module.zones, lessons, sections };
const idx = modules.modules.findIndex(m => m.id === modId);
if (idx >= 0) modules.modules[idx] = mod; else modules.modules.push(mod);
fs.writeFileSync(COURSES, JSON.stringify(modules, null, 2) + '\n');
console.log(`${modId} : ${lessons.length} leçons, ${lessons.reduce((a, l) => a + l.steps.length, 0)} étapes écrites dans courses.json`);
