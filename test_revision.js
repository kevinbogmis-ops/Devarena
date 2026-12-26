// Test du mode révision (quiz solo) : la liste des questions ne contient ni la
// bonne réponse ni l'explication ; la vérification renvoie le verdict, la bonne
// réponse et l'explication ; les entrées invalides sont refusées.
// Mode fichier forcé via une DATABASE_URL injoignable.
const PORT = 3094;
process.env.PORT = String(PORT);
process.env.DATABASE_URL = 'postgresql://devarena:devarena@127.0.0.1:59999/devarena';

require('./server.js');
const BASE = `http://localhost:${PORT}`;

console.log('=== [DEVARENA TEST DU MODE RÉVISION] ===\n');

const watchdog = setTimeout(() => {
  console.error('❌ TIMEOUT : le scénario du mode révision ne s\'est pas terminé en 20s.');
  process.exit(1);
}, 20000);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function check(id, body) {
  const res = await fetch(`${BASE}/api/revision/${id}/check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  let json = {};
  try { json = await res.json(); } catch (_) { /* réponse vide */ }
  return { status: res.status, json };
}

async function run() {
  await new Promise(r => setTimeout(r, 800));
  const bank = require('./questions.json');

  // 1. Liste complète, sans réponse ni explication
  const listRes = await fetch(`${BASE}/api/revision/questions`);
  const { questions } = await listRes.json();
  assert(listRes.status === 200 && questions.length === bank.length, `Liste incomplète (${questions && questions.length}/${bank.length})`);
  const leaked = questions.filter(q => 'correctIndex' in q || 'explanation' in q);
  assert(leaked.length === 0, `${leaked.length} question(s) exposent leur réponse ou leur explication`);
  assert(questions.every(q => q.id && q.question && Array.isArray(q.options) && q.options.length === 4 && q.category), 'Champs publics manquants');
  console.log(`1. ✓ GET /api/revision/questions : ${questions.length} questions, sans bonne réponse ni explication`);

  // 2. Bonne réponse sur toute la banque
  for (const q of bank) {
    const { status, json } = await check(q.id, { answerIndex: q.correctIndex });
    assert(status === 200 && json.correct === true, `Question ${q.id} : la bonne réponse est refusée`);
    assert(json.correctIndex === q.correctIndex && json.correctAnswerText === q.options[q.correctIndex], `Question ${q.id} : bonne réponse mal renvoyée`);
    assert(json.explanation === q.explanation, `Question ${q.id} : explication manquante`);
    assert(json.lesson && (q.lesson ? json.lesson.link === q.lesson : json.lesson.link.startsWith('m/')), `Question ${q.id} : lien vers la leçon incorrect (${JSON.stringify(json.lesson)})`);
  }
  console.log(`2. ✓ Les ${bank.length} bonnes réponses sont acceptées, avec explication`);

  // 3. Mauvaise réponse : verdict faux, bonne réponse et explication fournies
  const q1 = bank[0];
  const wrong = await check(q1.id, { answerIndex: (q1.correctIndex + 1) % 4 });
  assert(wrong.status === 200 && wrong.json.correct === false, 'Mauvaise réponse acceptée');
  assert(wrong.json.correctIndex === q1.correctIndex && wrong.json.explanation, 'Correction absente après une erreur');
  console.log('3. ✓ Mauvaise réponse : refusée, avec la bonne réponse et l\'explication');

  // 4. Entrées invalides
  assert((await check(99999, { answerIndex: 0 })).status === 404, 'Question inexistante : 404 attendu');
  assert((await check(q1.id, {})).status === 400, 'Sans réponse : 400 attendu');
  assert((await check(q1.id, { answerIndex: 4 })).status === 400, 'answerIndex 4 : 400 attendu');
  assert((await check(q1.id, { answerIndex: '1' })).status === 400, 'answerIndex texte : 400 attendu');
  console.log('4. ✓ Erreurs : 404 question inexistante, 400 réponse absente / hors bornes / non entière');

  // 5. Règles de progression (client.js chargé dans un faux navigateur)
  const fs = require('fs');
  const vm = require('vm');
  const store = {};
  const ctx = {
    document: { addEventListener() {}, getElementById() { return null; } },
    window: {},
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(require('path').join(__dirname, 'public/js/client.js'), 'utf8')
    + '\nthis.api = { recordRevisionAnswer, markQuestionsForReview, loadRevisionProgress, isRevisionDue, loadLabsProgress, recordLabSuccess, recordLabReveal, isLabDue };', ctx);
  const { recordRevisionAnswer, markQuestionsForReview, loadRevisionProgress, isRevisionDue } = ctx.api;

  const p = {};
  recordRevisionAnswer(p, 7, true);
  assert(p[7].streak === 1 && p[7].lastResult === 'ok', 'Une bonne réponse doit donner une série de 1');
  recordRevisionAnswer(p, 7, false);
  assert(p[7].streak === 0 && p[7].lastResult === 'ko' && p[7].attempts === 2, 'Une erreur doit remettre la série à zéro et marquer « à revoir »');
  recordRevisionAnswer(p, 7, true);
  recordRevisionAnswer(p, 7, true);
  assert(p[7].streak === 2 && p[7].correct === 3, 'Deux bonnes réponses d\'affilée = série de 2');

  markQuestionsForReview([3, 5]);
  const saved = loadRevisionProgress();
  assert(saved[3].lastResult === 'ko' && saved[5].lastResult === 'ko', 'Les erreurs de partie doivent arriver « à revoir » en révision');
  assert(isRevisionDue(saved[3]), 'Une erreur de partie doit être à revoir le jour même');
  console.log('5. ✓ Progression : erreur → à revoir, série de réussites, erreurs de partie importées');

  // 6. Répétition espacée : 1, 3, 7, 21 jours, à partir du jour civil (pas de l'heure)
  const at = (day, hour) => new Date(2026, 2, 20 + day, hour).getTime(); // traverse le changement d'heure du 29 mars
  const midnight = day => new Date(2026, 2, 20 + day).getTime();
  const s = {};
  let day = 0;
  [[1, 1], [2, 3], [3, 7], [4, 21], [4, 21]].forEach(([box, wait]) => {
    recordRevisionAnswer(s, 9, true, at(day, 22));
    assert(s[9].box === box && s[9].due === midnight(day + wait), `Palier ${box} : prochaine révision attendue ${wait} jour(s) plus tard`);
    assert(!isRevisionDue(s[9], at(day + wait - 1, 23)) && isRevisionDue(s[9], at(day + wait, 7)), `Palier ${box} : due dès le matin du jour prévu, pas avant`);
    day += wait;
  });
  const before = { ...s[9] };
  recordRevisionAnswer(s, 9, true, at(day - 5, 12));
  assert(s[9].box === before.box && s[9].due === before.due, 'Réussir en avance ne doit pas changer le calendrier');
  recordRevisionAnswer(s, 9, false, at(day - 4, 12));
  assert(s[9].box === 0 && isRevisionDue(s[9], at(day - 4, 12)), 'Une erreur ramène au départ, à revoir tout de suite');
  recordRevisionAnswer(s, 9, true, at(day - 4, 13));
  recordRevisionAnswer(s, 9, true, at(day - 4, 14));
  assert(s[9].box === 1 && s[9].due === midnight(day - 3), 'Réussir plusieurs fois le même jour ne compte qu\'une fois');
  console.log('6. ✓ Répétition espacée : 1, 3, 7 puis 21 jours ; erreur → départ ; bachoter le même jour ne compte pas');

  // 7. Progression enregistrée avant la répétition espacée : reprise sans perte
  store.devarena_revision_progress = JSON.stringify({
    1: { attempts: 4, correct: 4, streak: 4, lastResult: 'ok', lastSeen: at(0, 15) },
    2: { attempts: 1, correct: 1, streak: 1, lastResult: 'ok', lastSeen: at(0, 15) },
    3: { attempts: 1, correct: 0, streak: 0, lastResult: 'ko', lastSeen: at(0, 15) }
  });
  const old = loadRevisionProgress();
  assert(old[1].box === 2 && old[1].due === midnight(3) && old[1].correct === 4, 'Ancienne question maîtrisée : reste maîtrisée, à revoir après 3 jours');
  assert(old[2].box === 1 && old[2].due === midnight(1), 'Ancienne question en cours : à revoir le lendemain');
  assert(old[3].box === 0 && old[3].due === midnight(0), 'Ancienne question ratée : à revoir tout de suite');
  console.log('7. ✓ Ancienne progression convertie sans rien perdre');

  // 7bis. Labs : même calendrier, solution vue = à refaire le lendemain
  const { loadLabsProgress, recordLabSuccess, recordLabReveal, isLabDue } = ctx.api;
  const fresh = () => ({ solved: false, attempts: 0, hinted: false, revealed: false, lastSeen: 0, box: 0, due: 0 });
  const lab = fresh();
  assert(!isLabDue(lab), 'Un lab jamais réussi est à faire, pas à revoir');
  assert(recordLabSuccess(lab, { fails: 2 }, at(0, 10)) && lab.solved && lab.due === midnight(1), 'Premier succès : revient demain');
  recordLabSuccess(lab, {}, at(1, 10));
  assert(lab.box === 2 && lab.due === midnight(4), 'Deuxième succès à l\'échéance : revient 3 jours plus tard');
  recordLabSuccess(lab, { hinted: true }, at(4, 10));
  assert(lab.box === 1 && lab.due === midnight(5), 'Réussi avec l\'indice : revient le lendemain');
  recordLabReveal(lab, at(5, 10));
  assert(lab.solved && lab.box === 0 && lab.due === midnight(6), 'Solution revue : le lab reste réussi mais revient le lendemain');
  const seen = fresh();
  recordLabReveal(seen, at(0, 10));
  assert(!recordLabSuccess(seen, {}, at(0, 11)) && !seen.solved, 'Recopier la solution le jour même ne valide pas le lab');
  assert(recordLabSuccess(seen, {}, at(1, 8)) && seen.solved && !seen.revealed, 'Le lendemain, un lab dont la solution a été vue peut être validé');
  store.devarena_labs_progress = JSON.stringify({ 1: { solved: true, attempts: 1, hinted: false, revealed: false }, 2: { solved: false, attempts: 3, hinted: false, revealed: false } });
  const oldLabs = loadLabsProgress();
  assert(oldLabs[1].solved && isLabDue(oldLabs[1]) && !isLabDue(oldLabs[2]), 'Labs déjà réussis : gardés, et à revoir');
  console.log('7bis. ✓ Labs : même calendrier, indice ou solution = retour le lendemain, anciens labs conservés');

  // 8. Sauvegarde : export, contrôle du fichier, fusion
  vm.runInContext(fs.readFileSync(require('path').join(__dirname, 'public/js/backup.js'), 'utf8')
    + '\nthis.backup = { buildBackup, parseBackup, mergeProgress, readLocalProgress, writeProgress, progressCounts };', ctx);
  const { buildBackup, parseBackup, mergeProgress, readLocalProgress, writeProgress, progressCounts } = ctx.backup;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const rev = (box, lastResult, seen, due) => ({ attempts: 3, correct: 2, streak: box, lastResult, lastSeen: seen, box, due });
  const now = at(10, 12);
  store.devarena_courses_progress = JSON.stringify({ 'git-1': { done: true, score: 1, total: 2 }, 'git-2': { done: true, score: 2, total: 2 } });
  store.devarena_labs_progress = JSON.stringify({ 5: { solved: true, attempts: 2, hinted: false, revealed: false }, 6: { solved: false, attempts: 1, hinted: false, revealed: true } });
  store.devarena_revision_progress = JSON.stringify({ 1: rev(2, 'ok', at(1, 9), midnight(4)), 2: rev(0, 'ko', at(8, 9), at(8, 9)) });
  const local = readLocalProgress(now);
  const roundTrip = parseBackup(JSON.stringify(buildBackup(now)), now);
  assert(same([roundTrip.courses, roundTrip.labs, roundTrip.revision], [local.courses, local.labs, local.revision]), 'Un export relu doit redonner la même progression');
  assert(same(mergeProgress(local, roundTrip), local), 'Réimporter sa propre sauvegarde ne doit rien changer');

  const other = {
    app: 'devarena', version: 1, exportedAt: new Date(now).toISOString(),
    courses: { 'git-1': { done: true, score: 2, total: 2 }, 'git-2': { done: true, score: 0, total: 2 }, 'docker-1': { done: true, score: 1, total: 1 } },
    labs: { 5: { solved: false, attempts: 9, hinted: true, revealed: true }, 6: { solved: true, attempts: 1, hinted: false, revealed: false } },
    revision: { 1: rev(0, 'ko', at(9, 9), at(9, 9)), 2: rev(3, 'ok', at(2, 9), midnight(9)), 3: rev(4, 'ok', at(400, 9), midnight(900)) }
  };
  const merged = mergeProgress(local, parseBackup(JSON.stringify(other), now));
  assert(merged.courses['git-1'].score === 2 && merged.courses['git-2'].score === 2 && merged.courses['docker-1'], 'Cours : meilleur score gardé, leçons réunies');
  assert(merged.labs[5].solved && merged.labs[6].solved && !merged.labs[6].revealed, 'Labs : réussi sur un appareil = réussi');
  assert(merged.revision[1].lastResult === 'ko' && merged.revision[2].lastResult === 'ko', 'Révision : la réponse la plus récente fait foi, dans les deux sens');
  assert(merged.revision[3].lastSeen === now && merged.revision[3].due === midnight(31), 'Horloge en avance : dates ramenées à des valeurs plausibles');

  const evil = parseBackup(JSON.stringify({
    ...other,
    courses: { 'git-1': { done: true, score: '<img src=x>', total: 2 }, 'x"><b>': { done: true, score: 1, total: 1 }, 'git-3': { done: true, score: 1, total: 1, extra: '<b>' } },
    labs: JSON.parse('{"__proto__": {"solved": true}, "constructor": {"solved": true}, "7": {"solved": "oui", "attempts": -4}}'),
    revision: { 1: { ...rev(2, 'ok', 1, 1), box: 99 }, 2: { ...rev(2, 'ok', 1, 1), due: 'demain' }, 3: null, 4: rev(2, '<b>', 1, 1) }
  }), now);
  assert(same(evil.courses, { 'git-3': { done: true, score: 1, total: 1 } }), 'Cours : entrées piégées ou champs inconnus non filtrés');
  assert(same(evil.labs, { 7: { solved: false, attempts: 0, hinted: false, revealed: false, lastSeen: 0, box: 0, due: 0 } }), 'Labs : entrées piégées non filtrées');
  assert(Object.keys(evil.revision).length === 0, 'Révision : entrées invalides non filtrées');
  const refused = text => { try { parseBackup(text, now); return ''; } catch (e) { return e.message; } };
  assert(['pas du json', 'null', '[]', '{}', '{"app":"autre","version":1}'].every(t => /pas une sauvegarde/.test(refused(t))), 'Un fichier étranger doit être refusé');
  assert(/plus récente/.test(refused(JSON.stringify({ ...other, version: 2 }))), 'Version future : refusée avec une explication');
  assert(/aucune progression/.test(refused('{"app":"devarena","version":1}')), 'Sauvegarde vide : refusée');

  // Écriture tout ou rien : la dernière écriture échoue, tout doit revenir comme avant
  const snapshot = { ...store };
  const { setItem } = ctx.localStorage;
  let writes = 0;
  ctx.localStorage.setItem = (k, v) => { if (++writes === 3) throw new Error('quota'); setItem(k, v); };
  let writeError = '';
  try { writeProgress(merged); } catch (e) { writeError = e.message; }
  ctx.localStorage.setItem = setItem;
  assert(/n'a pas changé/.test(writeError) && same(store, snapshot), 'Écriture refusée : la progression d\'avant doit être intacte');
  writeProgress(merged);
  assert(same(progressCounts(readLocalProgress(now)), { lessons: 3, labs: 2, seen: 3, mastered: 1 }), 'Bilan après import incorrect');
  console.log('8. ✓ Sauvegarde : aller-retour, fusion, fichiers étrangers ou piégés refusés, écriture tout ou rien');

  // 9. Cours : catalogue léger, module à la demande, réponses compressées
  const courses = require('./courses.json');
  const catRes = await fetch(`${BASE}/api/courses`);
  const catalog = await catRes.json();
  assert(catRes.headers.get('content-encoding'), 'Le catalogue doit être compressé');
  assert(catalog.modules.map(m => m.id).join() === courses.modules.map(m => m.id).join(), 'Modules manquants dans le catalogue');
  catalog.modules.forEach((m, i) => {
    assert(m.lessons.length === courses.modules[i].lessons.length, `${m.id} : leçons manquantes dans le catalogue`);
    m.lessons.forEach(l => assert(l.id && l.title && l.goal && !l.steps && !l.quiz && !l.recap, `${l.id} : le catalogue doit décrire la leçon sans son contenu`));
  });
  for (const m of courses.modules) {
    const full = await (await fetch(`${BASE}/api/courses/${m.id}`)).json();
    assert(JSON.stringify(full) === JSON.stringify(m), `Module ${m.id} incomplet`);
  }
  assert((await fetch(`${BASE}/api/courses/inconnu`)).status === 404, 'Module inconnu : 404 attendu');
  console.log(`9. ✓ Cours : catalogue sans contenu, ${courses.modules.length} modules complets à la demande, compression, 404`);

  console.log('\n✅ MODE RÉVISION VALIDÉ : QUESTIONS SANS RÉPONSE, CORRECTION CÔTÉ SERVEUR, ERREURS GÉRÉES, RÉPÉTITION ESPACÉE, SAUVEGARDE, COURS À LA DEMANDE !');
}

run()
  .then(() => {
    clearTimeout(watchdog);
    process.exit(0);
  })
  .catch(err => {
    console.error(`\n❌ ÉCHEC : ${err.message}`);
    process.exit(1);
  });
