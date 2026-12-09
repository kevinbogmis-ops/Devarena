const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const db = require('./db');
const commandLabs = require('./command-labs');

const app = express();
const server = http.createServer(app);

// CORS configurable : CORS_ORIGIN='*' par défaut (pratique en LAN/dev où les
// joueurs arrivent de smartphones), à restreindre en prod via une liste
// d'origines séparées par des virgules (ex: CORS_ORIGIN="https://devarena.fr").
const rawCorsOrigin = process.env.CORS_ORIGIN || '*';
const corsOrigin = rawCorsOrigin === '*'
  ? '*'
  : rawCorsOrigin.split(',').map(o => o.trim()).filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

// Paramètres de nettoyage des salles en mémoire (surchargeable pour les tests)
const ROOM_SWEEP_INTERVAL_MS = parseInt(process.env.ROOM_SWEEP_INTERVAL_MS, 10) || 5 * 60 * 1000;
const ROOM_GAMEOVER_TTL_MS = parseInt(process.env.ROOM_GAMEOVER_TTL_MS, 10) || 30 * 60 * 1000;
const ROOM_IDLE_TTL_MS = parseInt(process.env.ROOM_IDLE_TTL_MS, 10) || 2 * 60 * 60 * 1000;

// Garde-fous contre les abus (un client modifié, un script) : nombre de salles,
// joueurs par salle, et messages Socket.io par seconde et par connexion
const MAX_ROOMS = parseInt(process.env.MAX_ROOMS, 10) || 500;
const MAX_PLAYERS_PER_ROOM = parseInt(process.env.MAX_PLAYERS_PER_ROOM, 10) || 50;
const SOCKET_MAX_EVENTS_PER_SEC = parseInt(process.env.SOCKET_MAX_EVENTS_PER_SEC, 10) || 20;

// Chargement des questions depuis questions.json (source de vérité pour le seed,
// et solution de repli si PostgreSQL est indisponible).
// QUESTIONS_FILE surchargeable pour les tests (copie de travail isolée).
const QUESTIONS_FILE = process.env.QUESTIONS_FILE || path.join(__dirname, 'questions.json');
let allQuestions = [];
try {
  const data = fs.readFileSync(QUESTIONS_FILE, 'utf8');
  allQuestions = JSON.parse(data);
  console.log(`[DevArena] ${allQuestions.length} questions chargées depuis questions.json.`);
} catch (err) {
  console.error('[DevArena] Erreur lors du chargement de questions.json:', err);
  allQuestions = [];
}

// Initialisation de PostgreSQL : schéma + seed des questions + rechargement depuis la base.
// En cas d'échec, l'application continue en mode fichier (questions.json).
let dbReady = false;
(async () => {
  try {
    await db.init();
    await db.seedQuestions(allQuestions);
    const dbQuestions = await db.loadQuestions();
    if (dbQuestions.length > 0) {
      allQuestions = dbQuestions;
    }
    dbReady = true;
    console.log(`[DevArena] PostgreSQL prêt : ${allQuestions.length} questions chargées depuis la base.`);
  } catch (err) {
    console.warn(`[DevArena] PostgreSQL indisponible (${err.message}). Mode fichier actif, aucune persistance.`);
  }
})();

// Middlewares
app.disable('x-powered-by');
app.use(cors({ origin: corsOrigin }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Endpoints HTTP
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    activeRooms: Object.keys(rooms).length,
    totalQuestions: allQuestions.length,
    database: dbReady ? 'connected' : 'unavailable',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/scores/top', async (req, res) => {
  if (!dbReady) {
    res.status(503).json({ error: 'Base de données indisponible, pas de persistance des scores.' });
    return;
  }
  try {
    const limit = Math.min(50, parseInt(req.query.limit, 10) || 10);
    const topScores = await db.getTopScores(limit);
    res.json({ topScores });
  } catch (err) {
    console.error('[DB] Erreur lors de la lecture du top scores:', err.message);
    res.status(500).json({ error: 'Erreur lors de la lecture des scores.' });
  }
});

app.get('/api/questions/stats', (req, res) => {
  const categories = {};
  allQuestions.forEach(q => {
    categories[q.category] = (categories[q.category] || 0) + 1;
  });
  res.json({
    total: allQuestions.length,
    categories
  });
});

// ==========================================================================
// LABS « TAPE LA COMMANDE » — entraînement solo dans un terminal simulé.
// Les solutions restent côté serveur : le navigateur soumet sa commande.
// ==========================================================================
const COMMANDS_FILE = process.env.COMMANDS_FILE || path.join(__dirname, 'commands.json');
let allLabs = [];
try {
  allLabs = commandLabs.loadLabs(COMMANDS_FILE);
  console.log(`[DevArena] ${allLabs.length} labs de commandes chargés depuis commands.json.`);
} catch (err) {
  console.error('[DevArena] Erreur lors du chargement de commands.json:', err.message);
}

function findLab(req, res) {
  const lab = allLabs.find(l => l.id === parseInt(req.params.id, 10));
  if (!lab) res.status(404).json({ error: 'Lab introuvable.' });
  return lab;
}

app.get('/api/labs', (req, res) => {
  res.json({ labs: allLabs.map(commandLabs.publicLab) });
});

app.post('/api/labs/:id/check', (req, res) => {
  const lab = findLab(req, res);
  if (!lab) return;
  const answer = req.body && req.body.answer;
  if (typeof answer !== 'string' || !answer.trim()) {
    return res.status(400).json({ error: 'Commande vide.' });
  }
  if (answer.length > commandLabs.MAX_ANSWER_LENGTH) {
    return res.status(400).json({ error: `Commande trop longue (${commandLabs.MAX_ANSWER_LENGTH} caractères max).` });
  }
  if (commandLabs.isAccepted(lab, answer)) {
    return res.json({ correct: true, solution: lab.solution, explanation: lab.explanation });
  }
  res.json({ correct: false, near: commandLabs.nearMiss(lab, answer) });
});

// Abandon : la solution est révélée (le client ne compte pas le lab comme réussi)
app.post('/api/labs/:id/reveal', (req, res) => {
  const lab = findLab(req, res);
  if (!lab) return;
  res.json({ solution: lab.solution, explanation: lab.explanation });
});

// ==========================================================================
// MODE RÉVISION — quiz solo sur la banque de questions, sans hôte ni chrono.
// Même principe que la partie : les questions partent sans la bonne réponse,
// et chaque réponse est vérifiée ici. La progression vit dans le navigateur.
// ==========================================================================
app.get('/api/revision/questions', (req, res) => {
  res.json({
    questions: allQuestions.map(q => ({
      id: q.id,
      category: q.category,
      difficulty: q.difficulty,
      question: q.question,
      codeSnippet: q.codeSnippet || null,
      options: q.options
    }))
  });
});

app.post('/api/revision/:id/check', (req, res) => {
  const question = allQuestions.find(q => q.id === parseInt(req.params.id, 10));
  if (!question) return res.status(404).json({ error: 'Question introuvable.' });
  const answerIndex = req.body && req.body.answerIndex;
  if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex > 3) {
    return res.status(400).json({ error: 'answerIndex doit être un entier entre 0 et 3.' });
  }
  res.json({
    correct: answerIndex === question.correctIndex,
    correctIndex: question.correctIndex,
    correctAnswerText: question.options[question.correctIndex],
    explanation: question.explanation || null
  });
});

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
    explanation: (body.explanation || '').trim() || null
  };
}

// Réécrit questions.json puis resynchronise la base. Écriture directe (pas de
// temp+rename) pour rester compatible avec un bind mount Docker du fichier.
async function persistQuestions(deletedId = null) {
  fs.writeFileSync(QUESTIONS_FILE, JSON.stringify(allQuestions, null, 2) + '\n', 'utf8');
  if (dbReady) {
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
app.get('/api/admin/questions', requireAdmin, (req, res) => {
  res.json({
    total: allQuestions.length,
    difficulties: VALID_DIFFICULTIES,
    questions: allQuestions
  });
});

app.post('/api/admin/questions', requireAdmin, async (req, res) => {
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

app.put('/api/admin/questions/:id', requireAdmin, async (req, res) => {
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

app.delete('/api/admin/questions/:id', requireAdmin, async (req, res) => {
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

app.get('/api/admin/labs', requireAdmin, (req, res) => {
  res.json({
    total: allLabs.length,
    difficulties: commandLabs.DIFFICULTIES,
    labs: allLabs.map(serializeLab)
  });
});

// Essai d'une commande sur un brouillon de lab (rien n'est enregistré)
app.post('/api/admin/labs/try', requireAdmin, (req, res) => {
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

app.post('/api/admin/labs', requireAdmin, (req, res) => {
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

app.put('/api/admin/labs/:id', requireAdmin, (req, res) => {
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

app.delete('/api/admin/labs/:id', requireAdmin, (req, res) => {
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

// État en mémoire vive (RAM)
const rooms = {};

// Helper: Générer un code PIN à 6 chiffres réellement unique.
// Retourne null si le serveur héberge déjà MAX_ROOMS salles.
function generateRoomPin() {
  if (Object.keys(rooms).length >= MAX_ROOMS) {
    return null;
  }
  let pin;
  do {
    pin = Math.floor(100000 + Math.random() * 900000).toString();
  } while (rooms[pin]);
  return pin;
}

// Jeton secret (hôte ou joueur) : seul son détenteur peut reprendre la place
function newSecretToken() {
  return crypto.randomBytes(16).toString('hex');
}

function tokenMatches(given, expected) {
  if (typeof given !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Le PIN arrive du client : n'importe quel type est possible
function cleanPinOf(pin) {
  return pin == null ? '' : String(pin).trim();
}

// La salle n'est pilotable que par le socket de l'hôte (authentifié par son jeton
// à la création ou à la reconnexion), jamais par un joueur qui connaît le PIN
function getHostedRoom(socket, pin) {
  const room = rooms[cleanPinOf(pin)];
  return room && room.hostSocketId === socket.id ? room : null;
}

// Ferme une salle : timers arrêtés, joueurs prévenus, état supprimé
function closeRoom(pin, message) {
  const room = rooms[pin];
  if (!room) return;
  clearInterval(room.tickInterval);
  clearTimeout(room.timer);
  clearTimeout(room.startTimer);
  clearTimeout(room.hostGraceTimer);
  io.to(`room:${pin}`).emit('game:host_disconnected', { message });
  delete rooms[pin];
}

// Question telle qu'envoyée aux clients : SANS la bonne réponse ni l'explication
function buildQuestionPayload(room) {
  const currentQ = room.questions[room.currentQuestionIndex];
  return {
    questionNumber: room.currentQuestionIndex + 1,
    totalQuestions: room.questions.length,
    category: currentQ.category,
    difficulty: currentQ.difficulty,
    question: currentQ.question,
    codeSnippet: currentQ.codeSnippet,
    options: currentQ.options,
    timeLimit: room.questionTimeLimit
  };
}

// Même question, pour un client qui revient en cours de manche
function buildResumedQuestionPayload(room) {
  const elapsedSec = Math.floor((Date.now() - room.questionStartTime) / 1000);
  return {
    ...buildQuestionPayload(room),
    remainingSec: Math.max(0, room.questionTimeLimit - elapsedSec)
  };
}

// Helper: Mélanger un tableau (Fisher-Yates)
function shuffleArray(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Helper: Catalogue des questions disponibles { catégorie: { difficulté: nombre } }
function getQuestionCatalog() {
  const matrix = {};
  allQuestions.forEach(q => {
    const cat = q.category || 'Autre';
    const diff = q.difficulty || 'Normal';
    if (!matrix[cat]) matrix[cat] = {};
    matrix[cat][diff] = (matrix[cat][diff] || 0) + 1;
  });
  return matrix;
}

// Helper: Filtrer la banque selon les catégories et niveaux choisis (tableaux vides = tout)
function filterQuestions(categories, difficulties) {
  let pool = allQuestions;
  if (Array.isArray(categories) && categories.length > 0) {
    pool = pool.filter(q => categories.includes(q.category));
  }
  if (Array.isArray(difficulties) && difficulties.length > 0) {
    pool = pool.filter(q => difficulties.includes(q.difficulty));
  }
  return pool;
}

// ==========================================================================
// SYSTÈME DE JOKERS - Jauge d'énergie ⚡ et arsenal de l'arène
// ==========================================================================

const ENERGY_MAX = 100;

const JOKERS = {
  fifty: {
    id: 'fifty', name: '--fifty', icon: '🎯', type: 'defensive', cost: 30,
    desc: 'Élimine 2 mauvaises réponses de ton écran.'
  },
  shield: {
    id: 'shield', name: 'try/catch', icon: '🛡️', type: 'defensive', cost: 40,
    desc: 'Ta série 🔥 survit même si tu réponds faux à cette question.'
  },
  boost: {
    id: 'boost', name: 'sudo boost', icon: '🚀', type: 'defensive', cost: 45,
    desc: 'Ta réponse à cette question vaut le double de points.'
  },
  ddos: {
    id: 'ddos', name: 'DDoS.sh', icon: '💥', type: 'offensive', cost: 25,
    desc: 'Fait glitcher l\'écran du joueur au-dessus de toi pendant 4s.'
  },
  rot13: {
    id: 'rot13', name: 'rot13 --attack', icon: '🕵️', type: 'offensive', cost: 35,
    desc: 'Chiffre les réponses du joueur au-dessus de toi pendant 5s.'
  },
  steal: {
    id: 'steal', name: 'exploit --steal', icon: '💰', type: 'offensive', cost: 60,
    desc: 'Vole immédiatement 10% des points du joueur au-dessus de toi.'
  }
};

// Gain d'énergie sur bonne réponse : 10 ⚡ × multiplicateur de streak (plafonné à x3)
function energyGain(streak) {
  const multiplier = Math.min(3, 1 + 0.5 * (streak - 1));
  return Math.round(10 * multiplier);
}

// Cible d'une attaque : le joueur connecté juste au-dessus de l'attaquant au
// classement (mécanisme de remontée). Le n°1 attaque le n°2.
function pickTarget(room, attackerId) {
  const ranking = getConnectedPlayers(room).sort((a, b) => b.score - a.score);
  if (ranking.length < 2) return null;
  const idx = ranking.findIndex(p => p.id === attackerId);
  if (idx === -1) return null;
  return idx === 0 ? ranking[1] : ranking[idx - 1];
}

// Helper: Marquer une salle comme active (pour le nettoyage des salles abandonnées)
function touchRoom(pin) {
  const room = rooms[pin];
  if (room) room.lastActivity = Date.now();
}

// Helper: Joueurs actuellement connectés d'une salle
function getConnectedPlayers(room) {
  return Object.values(room.players).filter(p => p.connected !== false);
}

// Helper: Diffuser la liste des joueurs (avec état de connexion) à toute la salle
function broadcastPlayerList(pin) {
  const room = rooms[pin];
  if (!room) return;
  room.lastActivity = Date.now();
  const playerList = Object.values(room.players).map(p => ({
    id: p.id,
    nickname: p.nickname,
    avatarIndex: p.avatarIndex,
    score: p.score,
    connected: p.connected !== false
  }));
  io.to(`room:${pin}`).emit('room:player_list_updated', {
    players: playerList,
    count: playerList.length,
    connectedCount: playerList.filter(p => p.connected).length
  });
}

// Délai de grâce avant fermeture d'une salle dont l'hôte s'est déconnecté
// (permet un rechargement de page ou une micro-coupure sans détruire la partie)
const HOST_GRACE_MS = 45000;

// Ce qu'un joueur reçoit de son propre état (sans jeton ni données internes)
function ownPlayerView(p) {
  return {
    id: p.id,
    nickname: p.nickname,
    score: p.score,
    streak: p.streak,
    totalCorrect: p.totalCorrect,
    lastPoints: p.lastPoints,
    avatarIndex: p.avatarIndex,
    energy: p.energy
  };
}

// Constructeur du classement (utilisé pour les résultats de manche et la resync hôte)
function buildLeaderboard(room) {
  return Object.values(room.players)
    .sort((a, b) => b.score - a.score)
    .map((p, idx) => ({
      rank: idx + 1,
      id: p.id,
      nickname: p.nickname,
      score: p.score,
      lastPoints: p.lastPoints,
      streak: p.streak,
      avatarIndex: p.avatarIndex
    }));
}

// Payload de fin de manche (réémis tel quel à l'hôte lors d'une reconnexion)
function buildRoundEndedPayload(room) {
  const currentQ = room.questions[room.currentQuestionIndex];
  const optionStats = [0, 0, 0, 0];
  Object.values(room.answers).forEach(ans => {
    if (ans.answerIndex >= 0 && ans.answerIndex < 4) optionStats[ans.answerIndex]++;
  });
  const leaderboard = buildLeaderboard(room);
  return {
    correctIndex: currentQ.correctIndex,
    // Texte de la bonne réponse : sur le grand écran, les options ont déjà disparu
    correctAnswerText: currentQ.options[currentQ.correctIndex],
    explanation: currentQ.explanation,
    optionStats,
    leaderboard: leaderboard.slice(0, 5),
    fullLeaderboard: leaderboard,
    isLastQuestion: room.currentQuestionIndex >= room.questions.length - 1
  };
}

// Payload de fin de partie (podium)
function buildGameOverPayload(room) {
  const finalRanking = Object.values(room.players)
    .sort((a, b) => b.score - a.score)
    .map((p, idx) => ({
      rank: idx + 1,
      id: p.id,
      nickname: p.nickname,
      score: p.score,
      totalCorrect: p.totalCorrect,
      totalQuestions: room.questions.length,
      avatarIndex: p.avatarIndex,
      accuracy: Math.round((p.totalCorrect / Math.max(1, room.questions.length)) * 100)
    }));
  return {
    podium: finalRanking.slice(0, 3),
    fullRanking: finalRanking,
    totalQuestions: room.questions.length,
    finalRanking
  };
}

// Gestion des WebSockets
io.on('connection', (socket) => {
  console.log(`[Socket] Connexion établie: ${socket.id}`);

  // Limite de débit : au-delà de SOCKET_MAX_EVENTS_PER_SEC messages par seconde,
  // les messages suivants sont ignorés (un client normal en envoie quelques-uns)
  let eventWindowStart = Date.now();
  let eventCount = 0;
  let floodLogged = false;
  socket.use((packet, next) => {
    const now = Date.now();
    if (now - eventWindowStart >= 1000) {
      eventWindowStart = now;
      eventCount = 0;
      floodLogged = false;
    }
    eventCount++;
    if (eventCount > SOCKET_MAX_EVENTS_PER_SEC) {
      if (!floodLogged) {
        floodLogged = true;
        console.warn(`[Socket] ${socket.id} dépasse ${SOCKET_MAX_EVENTS_PER_SEC} messages/s : messages ignorés.`);
      }
      return; // message abandonné
    }
    next();
  });

  // Enregistre un gestionnaire robuste : données manquantes ou mal formées
  // remplacées par {}, et une exception ne fait jamais tomber le serveur
  // (sans ce filet, un seul message vide arrêtait toutes les parties).
  const on = (event, handler) => {
    socket.on(event, (payload) => {
      const data = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
      try {
        handler(data);
      } catch (err) {
        console.error(`[Socket] Erreur dans ${event} (${socket.id}) :`, err);
      }
    });
  };

  // --- 1. CRÉATION D'UNE SALLE PAR L'HÔTE ---
  on('host:create_room', () => {
    // Une connexion n'héberge qu'une salle : l'ancienne est fermée
    const previousPin = socket.data.hostedPin;
    if (previousPin && rooms[previousPin] && rooms[previousPin].hostSocketId === socket.id) {
      socket.leave(`room:${previousPin}`);
      socket.leave(`host:${previousPin}`);
      closeRoom(previousPin, "L'arène a été fermée : le Maître du jeu en a ouvert une nouvelle.");
    }

    const pin = generateRoomPin();
    if (!pin) {
      socket.emit('error_message', { message: 'Le serveur est saturé, réessayez dans un instant.' });
      return;
    }
    const hostToken = newSecretToken();
    rooms[pin] = {
      pin,
      hostSocketId: socket.id,
      hostToken,
      hostConnected: true,
      hostGraceTimer: null,
      startTimer: null,
      lastActivity: Date.now(),
      state: 'LOBBY', // LOBBY, QUESTION, ROUND_RESULT, GAME_OVER
      players: {}, // socketId -> { id, nickname, score, streak, totalCorrect, lastPoints }
      questions: [],
      currentQuestionIndex: -1,
      questionStartTime: null,
      questionTimeLimit: 20,
      answers: {}, // socketId -> { answerIndex, timeTakenMs, points, isCorrect }
      timer: null,
      tickInterval: null,
      settings: {
        questionCount: Math.min(10, allQuestions.length),
        shuffle: true
      }
    };

    socket.join(`room:${pin}`);
    socket.join(`host:${pin}`);
    socket.data.hostedPin = pin;

    console.log(`[Room ${pin}] Salle créée par l'hôte ${socket.id}`);
    // Le jeton n'est envoyé qu'à l'hôte : il le garde pour reprendre la salle
    socket.emit('host:room_created', {
      pin,
      hostToken,
      totalQuestionsAvailable: allQuestions.length,
      catalog: getQuestionCatalog()
    });
  });

  // --- 1bis. RECONNEXION DE L'HÔTE (rechargement de page / micro-coupure) ---
  // Le PIN est connu de tous les joueurs : seul le jeton prouve qu'on est l'hôte.
  on('host:reconnect', ({ pin, hostToken }) => {
    const cleanPin = cleanPinOf(pin);
    const room = rooms[cleanPin];

    if (!room || !tokenMatches(hostToken, room.hostToken)) {
      // Salle expirée, fermée, ou jeton absent/faux : le client créera une nouvelle salle
      if (room) console.warn(`[Room ${cleanPin}] Reprise de l'hôte refusée (jeton invalide) pour ${socket.id}.`);
      socket.emit('host:reconnect_failed');
      return;
    }

    // Annuler le délai de grâce et réassocier le socket de l'hôte
    if (room.hostGraceTimer) {
      clearTimeout(room.hostGraceTimer);
      room.hostGraceTimer = null;
    }
    // Ancienne connexion de l'hôte encore ouverte (réseau qui bascule) : elle ne reçoit plus rien
    const previousHost = io.sockets.sockets.get(room.hostSocketId);
    if (previousHost && previousHost.id !== socket.id) {
      previousHost.leave(`room:${cleanPin}`);
      previousHost.leave(`host:${cleanPin}`);
      previousHost.data.hostedPin = null;
    }
    room.hostSocketId = socket.id;
    room.hostConnected = true;
    socket.join(`room:${cleanPin}`);
    socket.join(`host:${cleanPin}`);
    socket.data.hostedPin = cleanPin;

    console.log(`[Room ${cleanPin}] Hôte reconnecté (${socket.id}), reprise à l'état ${room.state}.`);

    // Rétablir le contexte de la salle côté hôte
    socket.emit('host:reconnected', {
      pin: cleanPin,
      totalQuestionsAvailable: allQuestions.length,
      catalog: getQuestionCatalog(),
      state: room.state
    });
    broadcastPlayerList(cleanPin);

    // Resynchroniser la vue de jeu en cours
    if (room.state === 'QUESTION') {
      socket.emit('game:question_started', buildResumedQuestionPayload(room));
      const connected = getConnectedPlayers(room);
      socket.emit('host:player_answered_count', {
        answeredCount: connected.filter(p => room.answers[p.id] !== undefined).length,
        totalPlayers: connected.length
      });
    } else if (room.state === 'ROUND_RESULT') {
      socket.emit('game:round_ended', buildRoundEndedPayload(room));
    } else if (room.state === 'GAME_OVER') {
      socket.emit('game:game_over', buildGameOverPayload(room));
    }

    // Informer les joueurs que le Maître du jeu est de retour
    io.to(`room:${cleanPin}`).emit('game:host_resumed');
  });

  // --- 2. REJOINDRE UNE SALLE (JOUEUR) ---
  // Chaque joueur reçoit un jeton de reprise à son arrivée. Revenir dans la partie
  // (rechargement, écran verrouillé, passage du Wi-Fi à la 4G) exige ce jeton :
  // connaître le pseudo d'un joueur ne suffit plus pour prendre sa place.
  on('player:join_room', ({ pin, nickname, rejoinToken }) => {
    const cleanPin = cleanPinOf(pin);
    const cleanNickname = (typeof nickname === 'string' ? nickname : '').trim().substring(0, 16);

    const room = rooms[cleanPin];
    if (!room) {
      socket.emit('player:join_error', { message: 'Code PIN introuvable. Vérifiez le code affiché par le Host.' });
      return;
    }

    if (!cleanNickname) {
      socket.emit('player:join_error', { message: 'Veuillez saisir un pseudo valide.' });
      return;
    }

    if (room.state === 'GAME_OVER') {
      socket.emit('player:join_error', { message: 'Cette partie est terminée. Demandez un nouveau PIN au Maître du jeu.' });
      return;
    }

    const sameNicknameId = Object.keys(room.players).find(id =>
      room.players[id].nickname.toLowerCase() === cleanNickname.toLowerCase()
    );

    // --- REPRISE : même joueur, prouvé par son jeton ---
    // Fonctionne aussi si l'ancienne connexion n'est pas encore détectée comme
    // perdue (changement de réseau) : elle est alors remplacée.
    if (sameNicknameId && tokenMatches(rejoinToken, room.players[sameNicknameId].rejoinToken)) {
      resumePlayer(room, cleanPin, sameNicknameId);
      return;
    }

    if (room.state !== 'LOBBY') {
      const isAbsentPlayer = sameNicknameId && room.players[sameNicknameId].connected === false;
      socket.emit('player:join_error', {
        message: isAbsentPlayer
          ? 'Ce pseudo appartient à un joueur déconnecté : il ne peut revenir que depuis son propre appareil.'
          : 'La partie est déjà en cours. Attends la prochaine pour rejoindre !'
      });
      return;
    }

    if (sameNicknameId) {
      socket.emit('player:join_error', { message: 'Ce pseudo est déjà utilisé dans cette arène. Choisissez-en un autre !' });
      return;
    }

    if (Object.keys(room.players).length >= MAX_PLAYERS_PER_ROOM) {
      socket.emit('player:join_error', { message: `Cette arène est pleine (${MAX_PLAYERS_PER_ROOM} joueurs maximum).` });
      return;
    }

    // Enregistrement du joueur
    room.players[socket.id] = {
      id: socket.id,
      nickname: cleanNickname,
      rejoinToken: newSecretToken(),
      score: 0,
      streak: 0,
      totalCorrect: 0,
      lastPoints: 0,
      avatarIndex: Math.floor(Math.random() * 8),
      connected: true,
      energy: 0,
      jokersUsed: { defensive: false, offensive: false },
      shieldActive: false,
      boostActive: false,
      attackedUntil: {},
      mistakes: []          // questions ratées, renvoyées au joueur en fin de partie
    };

    socket.join(`room:${cleanPin}`);
    socket.data.roomPin = cleanPin;
    socket.data.nickname = cleanNickname;

    console.log(`[Room ${cleanPin}] Joueur "${cleanNickname}" (${socket.id}) a rejoint.`);

    // Confirmer au joueur (le jeton de reprise n'est envoyé qu'à lui)
    socket.emit('player:join_success', {
      pin: cleanPin,
      player: ownPlayerView(room.players[socket.id]),
      rejoinToken: room.players[socket.id].rejoinToken,
      jokers: Object.values(JOKERS),
      energyMax: ENERGY_MAX
    });

    // Mettre à jour la liste des joueurs pour l'hôte et la salle
    broadcastPlayerList(cleanPin);
  });

  // Réassocie un joueur (score, série, énergie, réponse en cours) à ce socket
  function resumePlayer(room, cleanPin, oldId) {
    const playerData = room.players[oldId];

    if (oldId !== socket.id) {
      delete room.players[oldId];
      playerData.id = socket.id;
      room.players[socket.id] = playerData;
      if (room.answers[oldId] !== undefined) {
        room.answers[socket.id] = room.answers[oldId];
        delete room.answers[oldId];
      }
      // Ancienne connexion encore ouverte (autre onglet, réseau qui bascule) : on la coupe
      const oldSocket = io.sockets.sockets.get(oldId);
      if (oldSocket) {
        oldSocket.emit('player:join_error', { message: 'Ta place a été reprise depuis une autre page.' });
        oldSocket.disconnect(true);
      }
    }
    playerData.connected = true;

    socket.join(`room:${cleanPin}`);
    socket.data.roomPin = cleanPin;
    socket.data.nickname = playerData.nickname;

    console.log(`[Room ${cleanPin}] Reprise de "${playerData.nickname}" (score conservé : ${playerData.score} pts).`);

    socket.emit('player:join_success', {
      pin: cleanPin,
      player: ownPlayerView(playerData),
      rejoinToken: playerData.rejoinToken,
      resumed: true,
      state: room.state,
      jokers: Object.values(JOKERS),
      energyMax: ENERGY_MAX
    });

    // Renvoyer la question en cours pour reprendre la partie immédiatement
    if (room.state === 'QUESTION') {
      socket.emit('game:question_started', {
        ...buildResumedQuestionPayload(room),
        alreadyAnswered: room.answers[socket.id] !== undefined
      });
    }

    broadcastPlayerList(cleanPin);
  }

  // --- 3. DÉMARRAGE DU JEU PAR L'HÔTE ---
  on('host:start_game', ({ pin, questionCount = 10, shuffle = true, categories = [], difficulties = [] }) => {
    const cleanPin = cleanPinOf(pin);
    const room = getHostedRoom(socket, cleanPin);

    if (!room) {
      // Salle inconnue, ou demande venant d'un autre socket que l'hôte (joueur
      // qui connaît le PIN) : refusé. L'hôte légitime revient par host:reconnect.
      console.log(`[Host Error] Démarrage refusé pour "${cleanPin}" (salle inconnue ou socket non hôte).`);
      socket.emit('error_message', { message: 'Salle introuvable ou expirée. Veuillez recharger la page.' });
      return;
    }

    // Partie déjà lancée (double clic, message rejoué) : ignoré
    if (room.state !== 'LOBBY') return;

    if (!Array.isArray(categories)) categories = [];
    if (!Array.isArray(difficulties)) difficulties = [];

    const playerCount = Object.keys(room.players).length;
    if (playerCount === 0) {
      socket.emit('error_message', { 
        message: '⚠️ Aucun joueur n\'a encore rejoint cette arène ! Rejoignez depuis /player.html avec le code PIN ' + cleanPin + ' pour démarrer.' 
      });
      return;
    }

    // Filtrage par catégories et niveaux choisis par l'hôte (vide = tout)
    const filteredPool = filterQuestions(categories, difficulties);
    if (filteredPool.length === 0) {
      socket.emit('error_message', {
        message: '⚠️ Aucune question ne correspond aux filtres choisis. Élargissez la sélection de catégories ou de niveaux.'
      });
      return;
    }

    // Préparation de la liste des questions
    let selectedQuestions = shuffle ? shuffleArray(filteredPool) : [...filteredPool];
    const count = Math.min(Math.max(1, parseInt(questionCount, 10) || 10), selectedQuestions.length);
    room.questions = selectedQuestions.slice(0, count);
    room.currentQuestionIndex = -1;
    room.state = 'STARTING';
    Object.values(room.players).forEach(p => { p.mistakes = []; });

    const filterInfo = [
      categories.length > 0 ? `catégories: ${categories.join(', ')}` : 'toutes catégories',
      difficulties.length > 0 ? `niveaux: ${difficulties.join(', ')}` : 'tous niveaux'
    ].join(' | ');
    console.log(`[Room ${cleanPin}] Démarrage: ${room.questions.length} questions (${filterInfo}) et ${playerCount} joueurs.`);

    io.to(`room:${cleanPin}`).emit('game:starting', {
      totalQuestions: room.questions.length,
      countdown: 3
    });

    // Timer mémorisé : un arrêt pendant le compte à rebours l'annule
    room.startTimer = setTimeout(() => {
      room.startTimer = null;
      startNextQuestion(cleanPin);
    }, 3500);
  });

  // --- 3bis. ARRÊT DE LA PARTIE PAR L'HÔTE (mauvais filtre, faux départ...) ---
  // Ramène toute la salle au lobby : même PIN, joueurs conservés, scores remis à zéro.
  on('host:abort_game', ({ pin }) => {
    const cleanPin = cleanPinOf(pin);
    const room = getHostedRoom(socket, cleanPin);
    if (!room) return;
    if (room.state === 'LOBBY' || room.state === 'GAME_OVER') return;

    clearInterval(room.tickInterval);
    clearTimeout(room.timer);
    clearTimeout(room.startTimer);
    room.startTimer = null;
    room.state = 'LOBBY';
    room.questions = [];
    room.currentQuestionIndex = -1;
    room.answers = {};
    room.lastActivity = Date.now();

    // Retour aux règles du lobby : les joueurs déconnectés sont retirés,
    // les présents repartent de zéro (score, série, énergie, jokers)
    Object.keys(room.players).forEach(id => {
      const p = room.players[id];
      if (p.connected === false) {
        delete room.players[id];
        return;
      }
      p.score = 0;
      p.streak = 0;
      p.totalCorrect = 0;
      p.lastPoints = 0;
      p.energy = 0;
      p.jokersUsed = { defensive: false, offensive: false };
      p.shieldActive = false;
      p.boostActive = false;
      p.attackedUntil = {};
      p.mistakes = [];
    });

    console.log(`[Room ${cleanPin}] Partie arrêtée par l'hôte — retour au lobby (${Object.keys(room.players).length} joueur(s) conservé(s)).`);

    io.to(`room:${cleanPin}`).emit('game:aborted', {
      message: "Le Maître du jeu a arrêté la partie. Retour à la salle d'attente !"
    });
    broadcastPlayerList(cleanPin);
  });

  // --- 4. RÉPONSE D'UN JOUEUR ---
  on('player:submit_answer', ({ pin: rawPin, answerIndex }) => {
    const pin = cleanPinOf(rawPin);
    const room = rooms[pin];
    if (!room || room.state !== 'QUESTION') {
      return;
    }

    // Réponse forcément A, B, C ou D (index 0 à 3) : le reste est ignoré
    if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex > 3) {
      return;
    }

    const player = room.players[socket.id];
    if (!player) return;

    // Si déjà répondu pour cette question, ignorer (anti-triche / anti-spam)
    if (room.answers[socket.id] !== undefined) {
      return;
    }

    const now = Date.now();
    const timeTakenMs = Math.max(50, now - room.questionStartTime);
    const maxTimeMs = room.questionTimeLimit * 1000;
    const currentQ = room.questions[room.currentQuestionIndex];

    const isCorrect = answerIndex === currentQ.correctIndex;
    let points = 0;

    if (isCorrect) {
      // Formule Kahoot! optimisée : 1000 * (1 - (temps / temps_max)) avec plancher à 150 pts
      const timeRatio = Math.min(1, Math.max(0, timeTakenMs / maxTimeMs));
      const basePoints = Math.round(1000 * (1 - timeRatio));

      // Bonus de streak (+50 pts par bonne réponse consécutive après la première, max 250)
      const streakBonus = player.streak > 0 ? Math.min(250, player.streak * 50) : 0;
      points = Math.max(150, basePoints) + streakBonus;

      // Joker sudo boost : la réponse vaut le double
      if (player.boostActive) {
        points *= 2;
      }

      player.streak += 1;
      player.totalCorrect += 1;

      // Gain d'énergie ⚡ : 10 × multiplicateur de streak (plafonné à x3, jauge max 100)
      player.energy = Math.min(ENERGY_MAX, player.energy + energyGain(player.streak));
    } else {
      // Joker try/catch : la série survit à une mauvaise réponse
      if (!player.shieldActive) {
        player.streak = 0;
      }
      points = 0;
    }

    // Les effets boost et bouclier sont consommés par la réponse
    player.boostActive = false;
    player.shieldActive = false;

    player.score += points;
    player.lastPoints = points;

    room.answers[socket.id] = {
      answerIndex,
      timeTakenMs,
      points,
      isCorrect
    };

    // Accusé de réception immédiat au joueur
    socket.emit('player:answer_acknowledged', {
      answerIndex,
      receivedAt: now
    });

    const connectedPlayers = getConnectedPlayers(room);
    const answeredCount = connectedPlayers.filter(p => room.answers[p.id] !== undefined).length;
    const totalPlayers = connectedPlayers.length;

    // Mise à jour du compteur pour l'hôte
    io.to(`host:${pin}`).emit('host:player_answered_count', {
      answeredCount,
      totalPlayers
    });

    // Si tous les joueurs connectés ont répondu, fin immédiate de la question
    if (answeredCount >= totalPlayers && totalPlayers > 0) {
      console.log(`[Room ${pin}] Tous les joueurs connectés (${answeredCount}/${totalPlayers}) ont répondu. Clôture anticipée.`);
      endQuestionRound(pin);
    }
  });

  // --- 4bis. UTILISATION D'UN JOKER PAR UN JOUEUR ---
  on('player:use_joker', ({ pin: rawPin, jokerId }) => {
    const pin = cleanPinOf(rawPin);
    const room = rooms[pin];
    const fail = (message) => socket.emit('joker:error', { message });

    if (!room || room.state !== 'QUESTION') {
      return fail('Les jokers ne s\'utilisent que pendant une question.');
    }
    const player = room.players[socket.id];
    if (!player) return;

    // hasOwn : '__proto__' ou 'constructor' ne doivent pas passer pour des jokers
    const joker = typeof jokerId === 'string' && Object.prototype.hasOwnProperty.call(JOKERS, jokerId)
      ? JOKERS[jokerId]
      : null;
    if (!joker) return fail('Joker inconnu.');

    if (room.answers[socket.id] !== undefined) {
      return fail('Trop tard : tu as déjà répondu à cette question.');
    }
    if (player.jokersUsed[joker.type]) {
      return fail(`Tu as déjà utilisé un joker ${joker.type === 'defensive' ? 'défensif' : 'offensif'} sur cette question.`);
    }
    if (player.energy < joker.cost) {
      return fail(`Énergie insuffisante : il te faut ${joker.cost} ⚡ (tu en as ${player.energy}).`);
    }

    let targetNickname = null;
    let stolenAmount = 0;

    if (joker.type === 'offensive') {
      const target = pickTarget(room, socket.id);
      if (!target) {
        return fail('Aucun adversaire connecté à attaquer.');
      }

      if (jokerId === 'ddos' || jokerId === 'rot13') {
        const now = Date.now();
        const duration = jokerId === 'ddos' ? 4000 : 5000;
        target.attackedUntil = target.attackedUntil || {};
        if ((target.attackedUntil[jokerId] || 0) > now) {
          return fail('Ta cible est déjà sous cette attaque !');
        }
        target.attackedUntil[jokerId] = now + duration;
        io.to(target.id).emit('joker:attacked', {
          type: jokerId,
          from: player.nickname,
          duration
        });
      } else if (jokerId === 'steal') {
        stolenAmount = Math.floor(target.score * 0.10);
        if (stolenAmount <= 0) {
          return fail('Ta cible n\'a pas assez de points à voler.');
        }
        target.score -= stolenAmount;
        player.score += stolenAmount;
        io.to(target.id).emit('joker:attacked', {
          type: 'steal',
          from: player.nickname,
          amount: stolenAmount
        });
      }
      targetNickname = target.nickname;
    } else {
      // Jokers défensifs
      if (jokerId === 'fifty') {
        const currentQ = room.questions[room.currentQuestionIndex];
        const wrongIndexes = [0, 1, 2, 3].filter(i => i !== currentQ.correctIndex);
        const removedIndexes = shuffleArray(wrongIndexes).slice(0, 2);
        socket.emit('joker:fifty_result', { removedIndexes });
      } else if (jokerId === 'shield') {
        player.shieldActive = true;
      } else if (jokerId === 'boost') {
        player.boostActive = true;
      }
    }

    // Débit de l'énergie et verrou par type pour cette question
    player.energy -= joker.cost;
    player.jokersUsed[joker.type] = true;

    console.log(`[Room ${pin}] ⚔️ ${player.nickname} utilise ${joker.name}${targetNickname ? ` sur ${targetNickname}` : ''} (reste ${player.energy} ⚡).`);

    socket.emit('joker:use_ack', {
      jokerId,
      energy: player.energy,
      scoreAfter: player.score,
      stolenAmount,
      target: targetNickname
    });

    // Fil d'événements sur l'écran du Maître du jeu
    io.to(`host:${pin}`).emit('host:joker_event', {
      from: player.nickname,
      jokerId,
      jokerName: joker.name,
      icon: joker.icon,
      target: targetNickname
    });
  });

  // --- 5. PASSAGE À LA QUESTION SUIVANTE PAR L'HÔTE ---
  on('host:next_question', ({ pin }) => {
    const room = getHostedRoom(socket, pin);
    if (!room) return;
    if (room.state === 'ROUND_RESULT') {
      startNextQuestion(room.pin);
    }
  });

  // --- 6. GESTION DES DÉCONNEXIONS ---
  socket.on('disconnect', () => {
    console.log(`[Socket] Déconnexion: ${socket.id}`);
    
    // Si c'est un hôte
    for (const pin in rooms) {
      const room = rooms[pin];
      if (room.hostSocketId === socket.id) {
        // Délai de grâce : la partie continue, l'hôte peut se reconnecter (refresh, coupure)
        console.log(`[Room ${pin}] Hôte déconnecté — période de grâce de ${HOST_GRACE_MS / 1000}s avant fermeture.`);
        room.hostConnected = false;
        io.to(`room:${pin}`).emit('game:host_paused', {
          message: "Le Maître du jeu s'est déconnecté... reconnexion en cours."
        });

        if (room.hostGraceTimer) clearTimeout(room.hostGraceTimer);
        room.hostGraceTimer = setTimeout(() => {
          console.log(`[Room ${pin}] Délai de grâce écoulé, l'hôte n'est pas revenu. Fermeture de la salle.`);
          room.hostGraceTimer = null;
          closeRoom(pin, "L'arène a été fermée : le Maître du jeu ne s'est pas reconnecté à temps.");
        }, HOST_GRACE_MS);
        return;
      }
      
      // Si c'est un joueur
      if (room.players[socket.id]) {
        const pName = room.players[socket.id].nickname;

        if (room.state === 'LOBBY' || room.state === 'GAME_OVER') {
          // Hors partie : suppression définitive
          console.log(`[Room ${pin}] Joueur "${pName}" déconnecté (retiré du lobby).`);
          delete room.players[socket.id];
          delete room.answers[socket.id];
        } else {
          // En pleine partie : on conserve le joueur pour permettre la reconnexion
          console.log(`[Room ${pin}] Joueur "${pName}" déconnecté en cours de partie (score conservé, reconnexion possible).`);
          room.players[socket.id].connected = false;
        }

        broadcastPlayerList(pin);

        // Si on était en question et qu'avec ce départ tous les connectés restants ont répondu
        if (room.state === 'QUESTION') {
          const connectedPlayers = getConnectedPlayers(room);
          const answeredCount = connectedPlayers.filter(p => room.answers[p.id] !== undefined).length;
          io.to(`host:${pin}`).emit('host:player_answered_count', {
            answeredCount,
            totalPlayers: connectedPlayers.length
          });
          if (connectedPlayers.length > 0 && answeredCount >= connectedPlayers.length) {
            endQuestionRound(pin);
          }
        }
      }
    }
  });
});

// Helper: Lancement d'une question
function startNextQuestion(pin) {
  const room = rooms[pin];
  if (!room) return;
  room.lastActivity = Date.now();

  clearInterval(room.tickInterval);
  clearTimeout(room.timer);

  room.currentQuestionIndex++;

  if (room.currentQuestionIndex >= room.questions.length) {
    // Fin de la partie
    finishGame(pin);
    return;
  }

  const currentQ = room.questions[room.currentQuestionIndex];
  room.state = 'QUESTION';
  room.answers = {};
  room.questionTimeLimit = currentQ.timeLimit || 20;
  room.questionStartTime = Date.now();

  // Réinitialisation des jokers pour la nouvelle question (1 défensif + 1 offensif max)
  Object.values(room.players).forEach(p => {
    p.jokersUsed = { defensive: false, offensive: false };
    p.shieldActive = false;
    p.boostActive = false;
  });

  // Diffusé SANS la bonne réponse ni l'explication pour éviter la triche
  io.to(`room:${pin}`).emit('game:question_started', buildQuestionPayload(room));
  io.to(`host:${pin}`).emit('host:player_answered_count', {
    answeredCount: 0,
    totalPlayers: getConnectedPlayers(room).length
  });

  // Ticks de synchronisation du timer
  let remainingSec = room.questionTimeLimit;
  room.tickInterval = setInterval(() => {
    remainingSec--;
    if (remainingSec >= 0) {
      io.to(`room:${pin}`).emit('game:timer_tick', { remainingSec });
    }
    if (remainingSec <= 0) {
      clearInterval(room.tickInterval);
    }
  }, 1000);

  // Minuteur de fin de question
  room.timer = setTimeout(() => {
    endQuestionRound(pin);
  }, room.questionTimeLimit * 1000 + 300); // 300ms de marge de sécurité réseau
}

// Helper: Fin de la question en cours et calcul des résultats
function endQuestionRound(pin) {
  const room = rooms[pin];
  if (!room || room.state !== 'QUESTION') return;
  room.lastActivity = Date.now();

  clearInterval(room.tickInterval);
  clearTimeout(room.timer);

  room.state = 'ROUND_RESULT';
  const currentQ = room.questions[room.currentQuestionIndex];
  const leaderboard = buildLeaderboard(room);

  // Top 5 partagé avec les joueurs (indispensable en partie à distance,
  // où personne ne voit l'écran de l'hôte)
  const topFive = leaderboard.slice(0, 5).map(l => ({
    rank: l.rank,
    nickname: l.nickname,
    score: l.score,
    avatarIndex: l.avatarIndex,
    lastPoints: l.lastPoints
  }));

  // Notifier chaque joueur individuellement avec son résultat personnalisé
  Object.values(room.players).forEach(player => {
    const playerAnswer = room.answers[player.id];
    const isCorrect = playerAnswer ? playerAnswer.isCorrect : false;
    const pointsGained = playerAnswer ? playerAnswer.points : 0;
    const currentRankObj = leaderboard.find(l => l.id === player.id);
    const rank = currentRankObj ? currentRankObj.rank : 1;

    // Question ratée (ou sans réponse) : mémorisée pour le récapitulatif de fin de partie
    if (!isCorrect) {
      if (!Array.isArray(player.mistakes)) player.mistakes = [];
      player.mistakes.push({
        questionId: currentQ.id,
        questionNumber: room.currentQuestionIndex + 1,
        category: currentQ.category,
        difficulty: currentQ.difficulty,
        question: currentQ.question,
        codeSnippet: currentQ.codeSnippet || null,
        yourAnswer: playerAnswer ? currentQ.options[playerAnswer.answerIndex] : null,
        correctAnswer: currentQ.options[currentQ.correctIndex],
        explanation: currentQ.explanation || null
      });
    }

    io.to(player.id).emit('player:round_result', {
      isCorrect,
      hasAnswered: !!playerAnswer,
      pointsGained,
      currentScore: player.score,
      rank,
      streak: player.streak,
      energy: player.energy,
      correctIndex: currentQ.correctIndex,
      correctOptionLetter: ['A', 'B', 'C', 'D'][currentQ.correctIndex],
      correctAnswerText: currentQ.options[currentQ.correctIndex],
      explanation: currentQ.explanation,
      topFive
    });
  });

  // Notifier toute la salle avec la révélation et le classement
  io.to(`room:${pin}`).emit('game:round_ended', buildRoundEndedPayload(room));
}

// Helper: Fin définitive de la partie et podium
function finishGame(pin) {
  const room = rooms[pin];
  if (!room) return;

  room.state = 'GAME_OVER';

  const payload = buildGameOverPayload(room);
  const finalRanking = payload.finalRanking;

  console.log(`[Room ${pin}] Partie terminée ! Vainqueur: ${finalRanking[0]?.nickname || 'Aucun'} avec ${finalRanking[0]?.score || 0} pts.`);

  // Persistance du résultat en base (sans bloquer la fin de partie côté joueurs)
  if (dbReady && finalRanking.length > 0) {
    db.saveGameResults(pin, finalRanking, room.questions.length)
      .then(gameId => console.log(`[DB] Partie ${pin} enregistrée (id=${gameId}).`))
      .catch(err => console.error(`[DB] Échec de l'enregistrement de la partie ${pin}:`, err.message));
  }

  io.to(`room:${pin}`).emit('game:game_over', payload);

  // Récapitulatif personnel : chaque joueur reçoit uniquement SES erreurs
  Object.values(room.players).forEach(player => {
    if (player.connected === false) return;
    io.to(player.id).emit('player:game_recap', {
      totalQuestions: room.questions.length,
      mistakes: player.mistakes || []
    });
  });
}

// Nettoyage périodique des salles abandonnées (évite la fuite mémoire) :
// - salle terminée (GAME_OVER) inactive depuis ROOM_GAMEOVER_TTL_MS
// - toute salle inactive depuis ROOM_IDLE_TTL_MS (hôte parti, partie oubliée...)
function sweepRooms() {
  const now = Date.now();
  let removed = 0;
  for (const pin in rooms) {
    const room = rooms[pin];
    const idleFor = now - (room.lastActivity || 0);
    const ttl = room.state === 'GAME_OVER' ? ROOM_GAMEOVER_TTL_MS : ROOM_IDLE_TTL_MS;
    if (idleFor > ttl) {
      closeRoom(pin, "L'arène a été fermée pour inactivité.");
      removed++;
    }
  }
  if (removed > 0) {
    console.log(`[Cleanup] ${removed} salle(s) inactive(s) supprimée(s). Restantes : ${Object.keys(rooms).length}.`);
  }
}
const roomSweepInterval = setInterval(sweepRooms, ROOM_SWEEP_INTERVAL_MS);
roomSweepInterval.unref?.(); // ne pas empêcher l'arrêt du process

// Démarrage du serveur HTTP & WebSocket
server.listen(PORT, () => {
  console.log('====================================================');
  console.log(`🚀 [DevArena] Serveur opérationnel sur le port ${PORT}`);
  console.log(`🌐 Accès Web : http://localhost:${PORT}`);
  console.log(`🎮 Mode Host  : http://localhost:${PORT}/host.html`);
  console.log(`📱 Mode Player: http://localhost:${PORT}/player.html`);
  console.log('====================================================');
});

// Arrêt propre : `docker stop` envoie SIGTERM. Sans ce handler, Node (PID 1
// dans le conteneur) ignore le signal et Docker le tue après 10s (exit 137).
let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[DevArena] ${signal} reçu, arrêt en cours...`);
  // Filet de sécurité si une fermeture reste bloquée
  setTimeout(() => process.exit(1), 5000).unref();
  // io.close() ferme les sockets clients puis le serveur HTTP
  io.close(() => {
    db.pool.end()
      .catch(() => {})
      .finally(() => {
        console.log('[DevArena] Arrêt terminé.');
        process.exit(0);
      });
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
