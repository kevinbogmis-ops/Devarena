// Routes publiques d'apprentissage : labs « tape la commande » et mode révision.
// Les solutions et bonnes réponses restent côté serveur.
const express = require('express');
const commandLabs = require('./command-labs');
const store = require('./store');
const fs = require('fs');
const path = require('path');

const router = express.Router();
const allLabs = store.labs;
const allQuestions = store.questions;

// ==========================================================================
// COURS — leçons courtes avec visualisation pas à pas (courses.json, relu dès que le
// fichier change sur le disque : pas de redémarrage après une modification).
//   GET /api/courses          catalogue : modules et leçons, sans leur contenu
//   GET /api/courses/:module  un module complet (étapes, récapitulatifs, quiz)
// Les quiz de cours sont de l'auto-évaluation : leurs réponses partent avec la leçon.
// ==========================================================================
const COURSES_FILE = process.env.COURSES_FILE || path.join(__dirname, 'courses.json');

let coursesCache = { stamp: null, catalog: null, modules: new Map() };

function loadCourses() {
  const { mtimeMs, size } = fs.statSync(COURSES_FILE);
  const stamp = `${mtimeMs}-${size}`;
  if (coursesCache.stamp !== stamp) {
    const { modules, ...rest } = JSON.parse(fs.readFileSync(COURSES_FILE, 'utf8'));
    const catalog = {
      ...rest,
      modules: modules.map(m => ({
        ...m,
        lessons: m.lessons.map(({ id, title, goal, minutes, labs }) => ({ id, title, goal, minutes, labs }))
      }))
    };
    coursesCache = { stamp, catalog, modules: new Map(modules.map(m => [m.id, m])) };
  }
  return coursesCache;
}

function sendCourses(res, pick) {
  try {
    const data = pick(loadCourses());
    if (data) res.json(data);
    else res.status(404).json({ error: 'Module introuvable.' });
  } catch (err) {
    console.error('[Courses] Lecture impossible :', err.message);
    res.status(500).json({ error: 'Cours indisponibles.' });
  }
}

router.get('/api/courses', (req, res) => sendCourses(res, c => c.catalog));
router.get('/api/courses/:module', (req, res) => sendCourses(res, c => c.modules.get(req.params.module)));

// ==========================================================================
// LABS « TAPE LA COMMANDE » — entraînement solo dans un terminal simulé.
// Les solutions restent côté serveur : le navigateur soumet sa commande.
// ==========================================================================
function findLab(req, res) {
  const lab = allLabs.find(l => l.id === parseInt(req.params.id, 10));
  if (!lab) res.status(404).json({ error: 'Lab introuvable.' });
  return lab;
}

router.get('/api/labs', (req, res) => {
  res.json({ labs: allLabs.map(commandLabs.publicLab) });
});

router.post('/api/labs/:id/check', (req, res) => {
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
router.post('/api/labs/:id/reveal', (req, res) => {
  const lab = findLab(req, res);
  if (!lab) return;
  res.json({ solution: lab.solution, explanation: lab.explanation });
});

// ==========================================================================
// MODE RÉVISION — quiz solo sur la banque de questions, sans hôte ni chrono.
// Même principe que la partie : les questions partent sans la bonne réponse,
// et chaque réponse est vérifiée ici. La progression vit dans le navigateur.
// ==========================================================================
router.get('/api/revision/questions', (req, res) => {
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

router.post('/api/revision/:id/check', (req, res) => {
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

module.exports = router;
