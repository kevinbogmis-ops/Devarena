// Données partagées entre les modules : banque de questions, labs, état de la base.
// Les tableaux sont modifiés en place (jamais réassignés) : tous les modules qui
// les ont importés voient donc toujours les mêmes données.
const fs = require('fs');
const path = require('path');
const db = require('./db');
const commandLabs = require('./command-labs');

// QUESTIONS_FILE / COMMANDS_FILE surchargeables pour les tests (copie de travail isolée)
const QUESTIONS_FILE = process.env.QUESTIONS_FILE || path.join(__dirname, 'questions.json');
const COMMANDS_FILE = process.env.COMMANDS_FILE || path.join(__dirname, 'commands.json');

// Chargement des questions depuis questions.json (source de vérité pour le seed,
// et solution de repli si PostgreSQL est indisponible).
const questions = [];
try {
  questions.push(...JSON.parse(fs.readFileSync(QUESTIONS_FILE, 'utf8')));
  console.log(`[DevArena] ${questions.length} questions chargées depuis questions.json.`);
} catch (err) {
  console.error('[DevArena] Erreur lors du chargement de questions.json:', err);
}

const labs = [];
try {
  labs.push(...commandLabs.loadLabs(COMMANDS_FILE));
  console.log(`[DevArena] ${labs.length} labs de commandes chargés depuis commands.json.`);
} catch (err) {
  console.error('[DevArena] Erreur lors du chargement de commands.json:', err.message);
}

const state = { dbReady: false };

// Initialisation de PostgreSQL : schéma + seed des questions + rechargement depuis la base.
// En cas d'échec, l'application continue en mode fichier (questions.json).
async function initDatabase() {
  try {
    await db.init();
    await db.seedQuestions(questions);
    const dbQuestions = await db.loadQuestions();
    if (dbQuestions.length > 0) {
      questions.splice(0, questions.length, ...dbQuestions);
    }
    state.dbReady = true;
    console.log(`[DevArena] PostgreSQL prêt : ${questions.length} questions chargées depuis la base.`);
  } catch (err) {
    console.warn(`[DevArena] PostgreSQL indisponible (${err.message}). Mode fichier actif, aucune persistance.`);
  }
}

module.exports = { QUESTIONS_FILE, COMMANDS_FILE, questions, labs, state, initDatabase };
