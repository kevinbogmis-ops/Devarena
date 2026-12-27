// Éditeur admin (questions et labs), protégé par ADMIN_TOKEN.
// questions.json et commands.json restent les sources de vérité : chaque
// écriture réécrit le fichier, puis PostgreSQL est resynchronisé (questions).
const express = require('express');
const fs = require('fs');
const crypto = require('crypto');
const db = require('./db');
const commandLabs = require('./command-labs');
const { loadCourses, lessonErrors, saveLesson } = require('./courses');
const store = require('./store');
const metrics = require('./metrics');

const router = express.Router();
const allQuestions = store.questions;
const allLabs = store.labs;
const { QUESTIONS_FILE, COMMANDS_FILE } = store;

// ==========================================================================
// ÉDITEUR DE QUESTIONS — API admin protégée par token (header x-admin-token).
// questions.json reste la source de vérité : chaque écriture réécrit le
// fichier PUIS resynchronise PostgreSQL (upsert + delete ciblé).
// ==========================================================================
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';

// timeLimit imposé par le niveau (même échelle que la banque existante)
const DIFFICULTY_TIME_LIMITS = {
  'Débutant': 20,
  'Intermédiaire': 25,
  'Avancé': 30,
  'Expert': 35
};
const VALID_DIFFICULTIES = Object.keys(DIFFICULTY_TIME_LIMITS);

// Limitation des tentatives de token : par visiteur ET au global, sur une
// fenêtre glissante. Derrière le tunnel Cloudflare, toutes les requêtes arrivent
// du conteneur cloudflared : l'adresse réelle du visiteur est dans CF-Connecting-IP
// (posé par Cloudflare). En accès direct (LAN), cet en-tête peut être falsifié
// pour changer de « visiteur » : la limite globale borne alors le nombre d'essais.
const ADMIN_MAX_FAILS = parseInt(process.env.ADMIN_MAX_FAILS, 10) || 10;
const ADMIN_GLOBAL_MAX_FAILS = parseInt(process.env.ADMIN_GLOBAL_MAX_FAILS, 10) || 50;
const ADMIN_FAIL_WINDOW_MS = parseInt(process.env.ADMIN_FAIL_WINDOW_MS, 10) || 15 * 60 * 1000;
const adminFailures = new Map(); // visiteur -> horodatages des échecs récents
let adminGlobalFailures = [];

function adminClientKey(req) {
  return req.get('cf-connecting-ip') || req.ip || 'inconnu';
}

function recentFailures(timestamps, now) {
  return timestamps.filter(t => now - t < ADMIN_FAIL_WINDOW_MS);
}

// Comparaison en temps constant (empreintes de même longueur) : la durée de la
// réponse ne révèle rien sur le nombre de caractères corrects
function adminTokenMatches(given) {
  const a = crypto.createHash('sha256').update(String(given || '')).digest();
  const b = crypto.createHash('sha256').update(ADMIN_TOKEN).digest();
  return crypto.timingSafeEqual(a, b);
}

function requireAdmin(req, res, next) {
  if (!ADMIN_TOKEN) {
    res.status(503).json({ error: "Éditeur désactivé : définir la variable d'environnement ADMIN_TOKEN." });
    return;
  }

  const now = Date.now();
  const key = adminClientKey(req);
  const clientFails = recentFailures(adminFailures.get(key) || [], now);
  adminGlobalFailures = recentFailures(adminGlobalFailures, now);

  // Bloqué : même le bon token est refusé jusqu'à la fin de la fenêtre
  const clientLocked = clientFails.length >= ADMIN_MAX_FAILS;
  if (clientLocked || adminGlobalFailures.length >= ADMIN_GLOBAL_MAX_FAILS) {
    const oldest = clientLocked ? clientFails[0] : adminGlobalFailures[0];
    const retrySec = Math.max(1, Math.ceil((oldest + ADMIN_FAIL_WINDOW_MS - now) / 1000));
    res.set('Retry-After', String(retrySec));
    res.status(429).json({ error: `Trop de tentatives de connexion. Réessaie dans ${Math.ceil(retrySec / 60)} min.` });
    return;
  }

  if (!adminTokenMatches(req.get('x-admin-token'))) {
    clientFails.push(now);
    adminFailures.set(key, clientFails);
    adminGlobalFailures.push(now);
    metrics.inc('devarena_admin_login_failures_total');
    // Ménage des visiteurs dont tous les échecs sont expirés
    if (adminFailures.size > 500) {
      for (const [k, list] of adminFailures) {
        if (recentFailures(list, now).length === 0) adminFailures.delete(k);
      }
    }
    console.warn(`[Admin] Token invalide depuis ${key} (${clientFails.length}/${ADMIN_MAX_FAILS} sur ${Math.round(ADMIN_FAIL_WINDOW_MS / 60000)} min).`);
    res.status(401).json({ error: 'Token admin invalide.' });
    return;
  }

  adminFailures.delete(key);
  next();
}

// Toute l'API admin : le token d'abord, la lecture du corps ensuite (un import de questions dépasse 100 Ko)
router.use('/api/admin', requireAdmin, express.json({ limit: '2mb' }));

function validateQuestionPayload(body) {
  const errors = [];
  if (!body || typeof body !== 'object') return ['Payload JSON manquant.'];
  if (typeof body.category !== 'string' || !body.category.trim()) {
    errors.push('Catégorie requise.');
  }
  if (!VALID_DIFFICULTIES.includes(body.difficulty)) {
    errors.push(`Difficulté invalide (attendu : ${VALID_DIFFICULTIES.join(', ')}).`);
  }
  if (typeof body.question !== 'string' || body.question.trim().length < 10) {
    errors.push('Énoncé requis (10 caractères minimum).');
  }
  if (!Array.isArray(body.options) || body.options.length !== 4 ||
      body.options.some(o => typeof o !== 'string' || !o.trim())) {
    errors.push('Exactement 4 options non vides requises.');
  }
  if (!Number.isInteger(body.correctIndex) || body.correctIndex < 0 || body.correctIndex > 3) {
    errors.push('correctIndex doit être un entier entre 0 et 3.');
  }
  if (body.codeSnippet != null && typeof body.codeSnippet !== 'string') {
    errors.push('codeSnippet doit être une chaîne.');
  }
  if (body.explanation != null && typeof body.explanation !== 'string') {
    errors.push('explanation doit être une chaîne.');
  }
  if (body.lesson != null && body.lesson !== '' && !loadCourses().lessons.has(body.lesson)) {
    errors.push(`Leçon inconnue : ${String(body.lesson).slice(0, 40)}.`);
  }
  return errors;
}

function buildQuestionFromPayload(body, id) {
  return {
    id,
    category: body.category.trim(),
    difficulty: body.difficulty,
    question: body.question.trim(),
    codeSnippet: (body.codeSnippet || '').trim() || null,
    options: body.options.map(o => o.trim()),
    correctIndex: body.correctIndex,
    timeLimit: DIFFICULTY_TIME_LIMITS[body.difficulty],
    explanation: (body.explanation || '').trim() || null,
    ...(body.lesson && { lesson: body.lesson })
  };
}

// Réécrit questions.json puis resynchronise la base. Écriture directe (pas de
// temp+rename) pour rester compatible avec un bind mount Docker du fichier.
async function persistQuestions(deletedId = null) {
  fs.writeFileSync(QUESTIONS_FILE, JSON.stringify(allQuestions, null, 2) + '\n', 'utf8');
  if (store.state.dbReady) {
    try {
      if (deletedId !== null) await db.deleteQuestion(deletedId);
      await db.seedQuestions(allQuestions);
    } catch (err) {
      // Le fichier (source de vérité) est à jour ; la base se resynchronisera au prochain démarrage
      console.error('[Admin] Fichier écrit mais échec de synchro PostgreSQL :', err.message);
    }
  }
}

// Liste complète (avec correctIndex — réservée à l'admin, jamais envoyée aux joueurs)
router.get('/api/admin/questions', (req, res) => {
  res.json({
    total: allQuestions.length,
    difficulties: VALID_DIFFICULTIES,
    questions: allQuestions
  });
});

router.post('/api/admin/questions', async (req, res) => {
  const validationErrors = validateQuestionPayload(req.body);
  if (validationErrors.length > 0) {
    res.status(400).json({ error: validationErrors.join(' ') });
    return;
  }
  const nextId = allQuestions.reduce((max, q) => Math.max(max, q.id), 0) + 1;
  const question = buildQuestionFromPayload(req.body, nextId);
  allQuestions.push(question);
  try {
    await persistQuestions();
  } catch (err) {
    allQuestions.pop();
    console.error('[Admin] Échec d\'écriture de questions.json :', err.message);
    res.status(500).json({ error: 'Échec d\'écriture du fichier questions.json.' });
    return;
  }
  console.log(`[Admin] Question #${question.id} ajoutée (${question.category} / ${question.difficulty}).`);
  res.status(201).json({ question });
});

router.put('/api/admin/questions/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const index = allQuestions.findIndex(q => q.id === id);
  if (index === -1) {
    res.status(404).json({ error: `Question #${id} introuvable.` });
    return;
  }
  const validationErrors = validateQuestionPayload(req.body);
  if (validationErrors.length > 0) {
    res.status(400).json({ error: validationErrors.join(' ') });
    return;
  }
  const previous = allQuestions[index];
  allQuestions[index] = buildQuestionFromPayload(req.body, id);
  try {
    await persistQuestions();
  } catch (err) {
    allQuestions[index] = previous;
    console.error('[Admin] Échec d\'écriture de questions.json :', err.message);
    res.status(500).json({ error: 'Échec d\'écriture du fichier questions.json.' });
    return;
  }
  console.log(`[Admin] Question #${id} modifiée.`);
  res.json({ question: allQuestions[index] });
});

router.delete('/api/admin/questions/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const index = allQuestions.findIndex(q => q.id === id);
  if (index === -1) {
    res.status(404).json({ error: `Question #${id} introuvable.` });
    return;
  }
  const [removed] = allQuestions.splice(index, 1);
  try {
    await persistQuestions(id);
  } catch (err) {
    allQuestions.splice(index, 0, removed);
    console.error('[Admin] Échec d\'écriture de questions.json :', err.message);
    res.status(500).json({ error: 'Échec d\'écriture du fichier questions.json.' });
    return;
  }
  console.log(`[Admin] Question #${id} supprimée (${removed.category}).`);
  res.json({ deleted: id, total: allQuestions.length });
});

// Import d'un fichier exporté par l'éditeur (ou écrit à la main) : tout ou rien.
// Un id connu met la question à jour ; sans id (ou avec un id inconnu), elle est ajoutée,
// sauf si le même énoncé existe déjà. Rien n'est jamais supprimé. `dryRun` : aperçu sans écriture.
const MAX_IMPORT = 1000;
router.post('/api/admin/questions/import', async (req, res) => {
  const { questions, dryRun } = req.body || {};
  if (!Array.isArray(questions) || questions.length === 0) return res.status(400).json({ error: 'Ce fichier ne contient aucune question.' });
  if (questions.length > MAX_IMPORT) return res.status(400).json({ error: `Trop de questions (${MAX_IMPORT} maximum par import).` });

  const errors = [];
  questions.forEach((q, i) => {
    const e = validateQuestionPayload(q);
    if (e.length) errors.push(`Question ${i + 1} du fichier : ${e.join(' ')}`);
  });
  if (errors.length) {
    const more = errors.length > 5 ? ` Et ${errors.length - 5} autre(s) question(s) à corriger.` : '';
    return res.status(400).json({ error: `Import refusé, rien n'a été modifié. ${errors.slice(0, 5).join(' ')}${more}` });
  }

  const next = allQuestions.slice();
  const known = new Set(next.map(q => q.question));
  const count = { added: 0, updated: 0, unchanged: 0 };
  let nextId = next.reduce((max, q) => Math.max(max, q.id), 0) + 1;
  questions.forEach(q => {
    const at = Number.isInteger(q.id) ? next.findIndex(x => x.id === q.id) : -1;
    if (at === -1) {
      if (known.has(q.question.trim())) { count.unchanged++; return; }
      next.push(buildQuestionFromPayload(q, nextId++));
      count.added++;
    } else {
      const updated = buildQuestionFromPayload(q, q.id);
      if (JSON.stringify(updated) === JSON.stringify(buildQuestionFromPayload(next[at], q.id))) { count.unchanged++; return; }
      next[at] = updated;
      count.updated++;
    }
    known.add(q.question.trim());
  });
  if (dryRun || count.added + count.updated === 0) return res.json({ ...count, written: false });

  // Le tableau est partagé avec le moteur de jeu : on remplace son contenu, jamais le tableau
  const previous = allQuestions.slice();
  allQuestions.splice(0, allQuestions.length, ...next);
  try {
    await persistQuestions();
  } catch (err) {
    allQuestions.splice(0, allQuestions.length, ...previous);
    console.error('[Admin] Échec d\'écriture de questions.json :', err.message);
    return res.status(500).json({ error: 'Échec d\'écriture du fichier questions.json.' });
  }
  console.log(`[Admin] Import : ${count.added} question(s) ajoutée(s), ${count.updated} modifiée(s).`);
  res.json({ ...count, written: true });
});

// ==========================================================================
// ÉDITEUR DE LABS — même principe que les questions : commands.json reste la
// source de vérité, réécrit à chaque modification (pas de base de données).
// ==========================================================================
const MAX_LAB_PATTERN_LENGTH = 500;

// Version écrite dans le fichier : sans les champs compilés (_fold, _accepted, _patterns)
function serializeLab(lab) {
  const out = { id: lab.id, category: lab.category, difficulty: lab.difficulty, mission: lab.mission };
  if (lab.context) out.context = lab.context;
  out.solution = lab.solution;
  if (lab.accepted && lab.accepted.length) out.accepted = lab.accepted;
  if (lab.patterns && lab.patterns.length) out.patterns = lab.patterns;
  if (lab.ignoreCase) out.ignoreCase = true;
  out.hint = lab.hint;
  out.explanation = lab.explanation;
  return out;
}

function validateLabPayload(body) {
  const errors = [];
  if (!body || typeof body !== 'object') return ['Payload JSON manquant.'];
  const requiredText = { category: 'Catégorie', solution: 'Solution', hint: 'Indice', explanation: 'Explication' };
  Object.entries(requiredText).forEach(([field, label]) => {
    if (typeof body[field] !== 'string' || !body[field].trim()) errors.push(`${label} requise.`);
  });
  if (typeof body.mission !== 'string' || body.mission.trim().length < 10) {
    errors.push('Mission requise (10 caractères minimum).');
  }
  if (!commandLabs.DIFFICULTIES.includes(body.difficulty)) {
    errors.push(`Difficulté invalide (attendu : ${commandLabs.DIFFICULTIES.join(', ')}).`);
  }
  if (typeof body.solution === 'string' && body.solution.length > commandLabs.MAX_ANSWER_LENGTH) {
    errors.push(`Solution trop longue (${commandLabs.MAX_ANSWER_LENGTH} caractères max).`);
  }
  if (body.context != null && typeof body.context !== 'string') errors.push('Le contexte doit être un texte.');
  if (body.ignoreCase != null && typeof body.ignoreCase !== 'boolean') errors.push('ignoreCase doit être un booléen.');
  if (body.accepted != null && (!Array.isArray(body.accepted) || body.accepted.some(a => typeof a !== 'string'))) {
    errors.push('Les variantes acceptées doivent être une liste de commandes.');
  }
  if (body.patterns != null) {
    if (!Array.isArray(body.patterns)) {
      errors.push('Les motifs doivent être une liste.');
    } else {
      body.patterns.filter(p => typeof p !== 'string' || p.trim()).forEach(p => {
        if (typeof p !== 'string' || !p.startsWith('^') || !p.endsWith('$')) {
          errors.push(`Motif non ancré (doit commencer par ^ et finir par $) : ${p}`);
        } else if (p.length > MAX_LAB_PATTERN_LENGTH) {
          errors.push(`Motif trop long (${MAX_LAB_PATTERN_LENGTH} caractères max).`);
        } else {
          try { new RegExp(p); } catch (e) { errors.push(`Motif invalide (${e.message}).`); }
        }
      });
    }
  }
  return errors;
}

function buildLabFromPayload(body, id) {
  const clean = list => (Array.isArray(list) ? list.map(s => s.trim()).filter(Boolean) : []);
  return commandLabs.compileLab({
    id,
    category: body.category.trim(),
    difficulty: body.difficulty,
    mission: body.mission.trim(),
    context: (body.context || '').trim() || undefined,
    solution: body.solution.trim(),
    accepted: clean(body.accepted),
    patterns: clean(body.patterns),
    ignoreCase: body.ignoreCase === true,
    hint: body.hint.trim(),
    explanation: body.explanation.trim()
  });
}

// Écriture directe (compatible bind mount), comme pour questions.json
function persistLabs() {
  fs.writeFileSync(COMMANDS_FILE, JSON.stringify(allLabs.map(serializeLab), null, 2) + '\n', 'utf8');
}

router.get('/api/admin/labs', (req, res) => {
  res.json({
    total: allLabs.length,
    difficulties: commandLabs.DIFFICULTIES,
    labs: allLabs.map(serializeLab)
  });
});

// Essai d'une commande sur un brouillon de lab (rien n'est enregistré)
router.post('/api/admin/labs/try', (req, res) => {
  const draft = req.body && req.body.lab;
  const answer = req.body && req.body.answer;
  const errors = validateLabPayload(draft);
  if (errors.length > 0) return res.status(400).json({ error: errors.join(' ') });
  if (typeof answer !== 'string' || !answer.trim()) return res.status(400).json({ error: 'Commande à tester vide.' });
  const lab = buildLabFromPayload(draft, 0);
  res.json({
    accepted: commandLabs.isAccepted(lab, answer),
    near: commandLabs.nearMiss(lab, answer),
    normalized: commandLabs.normalizeCommand(answer)
  });
});

router.post('/api/admin/labs', (req, res) => {
  const errors = validateLabPayload(req.body);
  if (errors.length > 0) return res.status(400).json({ error: errors.join(' ') });
  const nextId = allLabs.reduce((max, l) => Math.max(max, l.id), 0) + 1;
  const lab = buildLabFromPayload(req.body, nextId);
  allLabs.push(lab);
  try {
    persistLabs();
  } catch (err) {
    allLabs.pop();
    console.error('[Admin] Échec d\'écriture de commands.json :', err.message);
    return res.status(500).json({ error: 'Échec d\'écriture du fichier commands.json.' });
  }
  console.log(`[Admin] Lab #${lab.id} ajouté (${lab.category} / ${lab.difficulty}).`);
  res.status(201).json({ lab: serializeLab(lab) });
});

router.put('/api/admin/labs/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const index = allLabs.findIndex(l => l.id === id);
  if (index === -1) return res.status(404).json({ error: `Lab #${id} introuvable.` });
  const errors = validateLabPayload(req.body);
  if (errors.length > 0) return res.status(400).json({ error: errors.join(' ') });
  const previous = allLabs[index];
  allLabs[index] = buildLabFromPayload(req.body, id);
  try {
    persistLabs();
  } catch (err) {
    allLabs[index] = previous;
    console.error('[Admin] Échec d\'écriture de commands.json :', err.message);
    return res.status(500).json({ error: 'Échec d\'écriture du fichier commands.json.' });
  }
  console.log(`[Admin] Lab #${id} modifié.`);
  res.json({ lab: serializeLab(allLabs[index]) });
});

router.delete('/api/admin/labs/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const index = allLabs.findIndex(l => l.id === id);
  if (index === -1) return res.status(404).json({ error: `Lab #${id} introuvable.` });
  const [removed] = allLabs.splice(index, 1);
  try {
    persistLabs();
  } catch (err) {
    allLabs.splice(index, 0, removed);
    console.error('[Admin] Échec d\'écriture de commands.json :', err.message);
    return res.status(500).json({ error: 'Échec d\'écriture du fichier commands.json.' });
  }
  console.log(`[Admin] Lab #${id} supprimé (${removed.category}).`);
  res.json({ deleted: id, total: allLabs.length });
});

// ==========================================================================
// ÉDITEUR DE COURS — modification d'une leçon existante (textes, commandes, quiz).
// ==========================================================================
router.put('/api/admin/lessons/:id', (req, res) => {
  const module = [...loadCourses().modules.values()].find(m => m.lessons.some(l => l.id === req.params.id));
  if (!module) return res.status(404).json({ error: `Leçon ${req.params.id} introuvable.` });
  const errors = lessonErrors(req.body, module, new Set(allLabs.map(l => l.id)));
  if (errors.length > 0) return res.status(400).json({ error: `À corriger : ${errors.join(' ')}` });

  const { title, minutes, goal, steps, recap, quiz, labs } = req.body;
  const lesson = {
    id: req.params.id, title: title.trim(), minutes, goal: goal.trim(),
    // Seuls les champs connus sont écrits dans le fichier
    steps: steps.map(({ say, state, title: name, cmd, alt, match, out }) => ({
      say, state,
      ...(name && { title: name }), ...(cmd && { cmd }), ...(alt && alt.length && { alt }), ...(match && { match }), ...(out && out.length && { out })
    })),
    recap,
    quiz: quiz.map(({ q, options, answer, why }) => ({ q, options, answer, why })),
    labs: labs || []
  };
  try {
    saveLesson(module.id, lesson);
  } catch (err) {
    console.error('[Admin] Échec d\'écriture de courses.json :', err.message);
    return res.status(500).json({ error: 'Échec d\'écriture du fichier courses.json.' });
  }
  console.log(`[Admin] Leçon ${lesson.id} modifiée.`);
  res.json({ lesson });
});

module.exports = router;
