// Moteur de jeu temps réel : salles, manches, scores, jokers, reconnexions.
// L'état des salles vit en mémoire ; seule la fin de partie est enregistrée en base.
const crypto = require('crypto');
const db = require('./db');
const store = require('./store');
const metrics = require('./metrics');
const commandLabs = require('./command-labs');
const { lessonFor } = require('./courses');

const allQuestions = store.questions;
const allLabs = store.labs;
let io = null;

// Paramètres de nettoyage des salles en mémoire (surchargeable pour les tests)
const ROOM_SWEEP_INTERVAL_MS = parseInt(process.env.ROOM_SWEEP_INTERVAL_MS, 10) || 5 * 60 * 1000;
const ROOM_GAMEOVER_TTL_MS = parseInt(process.env.ROOM_GAMEOVER_TTL_MS, 10) || 30 * 60 * 1000;
const ROOM_IDLE_TTL_MS = parseInt(process.env.ROOM_IDLE_TTL_MS, 10) || 2 * 60 * 60 * 1000;

// Garde-fous contre les abus (un client modifié, un script) : nombre de salles,
// joueurs par salle, et messages Socket.io par seconde et par connexion
const MAX_ROOMS = parseInt(process.env.MAX_ROOMS, 10) || 500;
const MAX_PLAYERS_PER_ROOM = parseInt(process.env.MAX_PLAYERS_PER_ROOM, 10) || 50;
const SOCKET_MAX_EVENTS_PER_SEC = parseInt(process.env.SOCKET_MAX_EVENTS_PER_SEC, 10) || 20;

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

// Manches « tape la commande » : temps selon le niveau (taper prend plus de temps
// que cliquer), nombre d'essais limité (empêche de deviner par force brute) et
// pénalité par essai raté (la réussite rapporte au moins le plancher de 150 pts)
const COMMAND_TIME_LIMITS = { 'Débutant': 40, 'Intermédiaire': 50, 'Avancé': 60, 'Expert': 75 };
const COMMAND_MAX_ATTEMPTS = 8;
const COMMAND_WRONG_PENALTY = 75;
const COMMAND_POINTS_FLOOR = 150;

// Enregistre la réponse définitive d'un joueur (quiz ou commande) : points, série,
// énergie ⚡, jokers consommés, compteur de l'hôte, et clôture anticipée si tous ont fini.
function registerAnswer(pin, room, player, { answerIndex, isCorrect, timeTakenMs, penalty = 0 }) {
  metrics.inc('devarena_answers_total', {
    round: room.questions[room.currentQuestionIndex].type === 'command' ? 'command' : 'quiz',
    result: isCorrect ? 'correct' : 'wrong'
  });
  let points;

  if (isCorrect) {
    // Formule Kahoot! optimisée : 1000 * (1 - (temps / temps_max)) avec plancher à 150 pts
    const timeRatio = Math.min(1, Math.max(0, timeTakenMs / (room.questionTimeLimit * 1000)));
    const basePoints = Math.round(1000 * (1 - timeRatio)) - penalty;

    // Bonus de streak (+50 pts par bonne réponse consécutive après la première, max 250)
    const streakBonus = player.streak > 0 ? Math.min(250, player.streak * 50) : 0;
    points = Math.max(COMMAND_POINTS_FLOOR, basePoints) + streakBonus;

    // Joker sudo boost : la réponse vaut le double
    if (player.boostActive) {
      points *= 2;
    }

    // Joker virus.exe : -30 % des points de cette question
    if (player.virusActive) {
      points = Math.round(points * (1 - VIRUS_POINTS_LOSS));
    }

    // Joker MITM : l'attaquant intercepte 25 % de ces points (la cible garde tout)
    const interceptor = player.mitmBy ? room.players[player.mitmBy] : null;
    if (interceptor && interceptor.connected !== false) {
      const gain = Math.floor(points * MITM_POINTS_SHARE);
      if (gain > 0) {
        interceptor.score += gain;
        io.to(interceptor.id).emit('joker:mitm_gain', {
          amount: gain,
          from: player.nickname,
          scoreAfter: interceptor.score
        });
      }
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
  player.revertActive = false;
  player.virusActive = false;
  player.mitmBy = null;

  player.score += points;
  player.lastPoints = points;

  room.answers[player.id] = { answerIndex, timeTakenMs, points, isCorrect };

  // Accusé de réception immédiat au joueur
  io.to(player.id).emit('player:answer_acknowledged', { answerIndex, receivedAt: Date.now() });

  // Mise à jour du compteur pour l'hôte
  const progress = answerProgress(room);
  const { answeredCount, totalPlayers } = progress;
  io.to(`host:${pin}`).emit('host:player_answered_count', progress);

  // Si tous les joueurs connectés ont répondu, fin immédiate de la question
  if (answeredCount >= totalPlayers && totalPlayers > 0) {
    console.log(`[Room ${pin}] Tous les joueurs connectés (${answeredCount}/${totalPlayers}) ont répondu. Clôture anticipée.`);
    endQuestionRound(pin);
  }
}

// Avancement des réponses, pour l'écran hôte uniquement : combien, et qui (pas quoi)
function answerProgress(room) {
  const connected = getConnectedPlayers(room);
  const answered = connected.filter(p => room.answers[p.id] !== undefined);
  return {
    answeredCount: answered.length,
    totalPlayers: connected.length,
    answeredNicknames: answered.map(p => p.nickname)
  };
}

// Question telle qu'envoyée aux clients : SANS la bonne réponse ni l'explication
function buildQuestionPayload(room) {
  const currentQ = room.questions[room.currentQuestionIndex];
  return {
    questionNumber: room.currentQuestionIndex + 1,
    totalQuestions: room.questions.length,
    category: currentQ.category,
    difficulty: currentQ.difficulty,
    type: currentQ.type || 'quiz',
    question: currentQ.question,
    codeSnippet: currentQ.codeSnippet,
    options: currentQ.options || [],
    // Indice d'une manche commande : le client ne l'affiche qu'à mi-temps
    hint: currentQ.type === 'command' ? currentQ.hint : undefined,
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
function getQuestionCatalog(source = allQuestions) {
  const matrix = {};
  source.forEach(q => {
    const cat = q.category || 'Autre';
    const diff = q.difficulty || 'Normal';
    if (!matrix[cat]) matrix[cat] = {};
    matrix[cat][diff] = (matrix[cat][diff] || 0) + 1;
  });
  return matrix;
}

// Un lab « tape la commande » devient une manche : la solution reste dans l'objet
// serveur (champ lab / solution), jamais dans les payloads envoyés aux clients
function labToRound(lab) {
  return {
    type: 'command',
    id: null,
    labId: lab.id,
    lab,
    category: lab.category,
    difficulty: lab.difficulty,
    question: lab.mission,
    codeSnippet: lab.context || null,
    options: [],
    hint: lab.hint,
    solution: lab.solution,
    explanation: lab.explanation,
    timeLimit: COMMAND_TIME_LIMITS[lab.difficulty] || 50
  };
}

// Helper: Filtrer la banque selon les catégories et niveaux choisis (tableaux vides = tout)
function filterQuestions(categories, difficulties, source = allQuestions) {
  let pool = source;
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
    id: 'fifty', name: '--fifty', icon: 'crosshair', type: 'defensive', cost: 30,
    desc: 'Élimine 2 mauvaises réponses de ton écran.'
  },
  shield: {
    id: 'shield', name: 'try/catch', icon: 'shield', type: 'defensive', cost: 40,
    desc: 'Ta série survit même si tu réponds faux à cette question.'
  },
  boost: {
    id: 'boost', name: 'sudo boost', icon: 'rocket', type: 'defensive', cost: 45,
    desc: 'Ta réponse à cette question vaut le double de points.'
  },
  ddos: {
    id: 'ddos', name: 'DDoS.sh', icon: 'activity', type: 'offensive', cost: 25,
    desc: 'Fait glitcher l\'écran du joueur au-dessus de toi pendant 4s.'
  },
  rot13: {
    id: 'rot13', name: 'rot13 --attack', icon: 'eye-off', type: 'offensive', cost: 35,
    desc: 'Chiffre les réponses du joueur au-dessus de toi pendant 5s.'
  },
  steal: {
    id: 'steal', name: 'exploit --steal', icon: 'coins', type: 'offensive', cost: 60,
    desc: 'Vole immédiatement 10% des points du joueur au-dessus de toi.'
  },
  revert: {
    id: 'revert', name: 'git revert', icon: 'undo', type: 'defensive', cost: 50,
    desc: 'La prochaine attaque reçue pendant cette question est annulée et renvoyée à l\'attaquant.'
  },
  virus: {
    id: 'virus', name: 'virus.exe', icon: 'bug', type: 'offensive', cost: 40,
    desc: 'Infecte le joueur au-dessus de toi : il perd 30% de ses points sur cette question (s\'il n\'a pas encore répondu).'
  },
  mitm: {
    id: 'mitm', name: 'MITM', icon: 'network', type: 'offensive', cost: 50,
    desc: 'Intercepte le joueur au-dessus de toi : si sa réponse est juste, tu gagnes 25% de ses points (il ne perd rien).'
  }
};
Object.keys(JOKERS).forEach(joker => metrics.declare('devarena_jokers_total', { joker }));

const VIRUS_POINTS_LOSS = 0.30;
const MITM_POINTS_SHARE = 0.25;

// Effets de jokers valables pour UNE question : remis à zéro à chaque nouvelle question
function resetJokerEffects(p) {
  p.jokersUsed = { defensive: false, offensive: false };
  p.shieldActive = false;
  p.boostActive = false;
  p.revertActive = false;
  p.virusActive = false;
  p.mitmBy = null;
}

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
      avatarIndex: p.avatarIndex,
      previousRank: p.previousRank || null
    }));
}

// Couleur d'avatar la moins portée dans la salle : deux joueurs ne se ressemblent
// qu'une fois les 12 teintes épuisées (AVATAR_HUES, public/js/icons.js)
const AVATAR_COUNT = 12;
function pickAvatarIndex(room) {
  const used = new Array(AVATAR_COUNT).fill(0);
  Object.values(room.players).forEach(p => { used[p.avatarIndex % AVATAR_COUNT]++; });
  return used.indexOf(Math.min(...used));
}

// Payload de fin de manche (réémis tel quel à l'hôte lors d'une reconnexion)
function buildRoundEndedPayload(room) {
  const currentQ = room.questions[room.currentQuestionIndex];
  const optionStats = [0, 0, 0, 0];
  Object.values(room.answers).forEach(ans => {
    if (ans.answerIndex >= 0 && ans.answerIndex < 4) optionStats[ans.answerIndex]++;
  });
  const leaderboard = buildLeaderboard(room);
  const isCommand = currentQ.type === 'command';
  return {
    type: currentQ.type || 'quiz',
    question: currentQ.question,
    options: isCommand ? [] : currentQ.options,
    correctIndex: isCommand ? -1 : currentQ.correctIndex,
    // Texte de la bonne réponse : sur le grand écran, les options ont déjà disparu
    correctAnswerText: isCommand ? currentQ.solution : currentQ.options[currentQ.correctIndex],
    solvedCount: Object.values(room.answers).filter(a => a.isCorrect).length,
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
function onConnection(socket) {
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
      metrics.inc('devarena_socket_dropped_total');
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
        metrics.inc('devarena_socket_errors_total', { event });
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
      catalog: getQuestionCatalog(),
      labCatalog: getQuestionCatalog(allLabs)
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
      labCatalog: getQuestionCatalog(allLabs),
      state: room.state
    });
    broadcastPlayerList(cleanPin);

    // Resynchroniser la vue de jeu en cours
    if (room.state === 'QUESTION') {
      socket.emit('game:question_started', buildResumedQuestionPayload(room));
      socket.emit('host:player_answered_count', answerProgress(room));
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
      avatarIndex: pickAvatarIndex(room),
      previousRank: null,   // rang avant la manche en cours (null à la première)
      connected: true,
      energy: 0,
      jokersUsed: { defensive: false, offensive: false },
      shieldActive: false,
      boostActive: false,
      revertActive: false,
      virusActive: false,
      mitmBy: null,
      attackedUntil: {},
      mistakes: [],         // questions ratées, renvoyées au joueur en fin de partie
      commandAttempts: 0,   // essais ratés sur la manche commande en cours
      lastWrongCommand: null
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
  on('host:start_game', ({ pin, questionCount = 10, commandCount = 0, shuffle = true, categories = [], difficulties = [] }) => {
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
        message: 'Aucun joueur n\'a encore rejoint cette arène. Rejoignez depuis /player.html avec le code PIN ' + cleanPin + ' pour démarrer.' 
      });
      return;
    }

    // Filtrage par catégories et niveaux choisis par l'hôte (vide = tout)
    const filteredPool = filterQuestions(categories, difficulties);
    const labPool = filterQuestions(categories, difficulties, allLabs);
    const wantedCommands = Math.min(50, Math.max(0, parseInt(commandCount, 10) || 0));
    if (filteredPool.length === 0 && (wantedCommands === 0 || labPool.length === 0)) {
      socket.emit('error_message', {
        message: 'Aucune question ne correspond aux filtres choisis. Élargissez la sélection de catégories ou de niveaux.'
      });
      return;
    }

    // Préparation de la liste : quiz et manches commande mélangés. Si le filtre
    // contient moins de quiz que demandé, les manches commande comblent le reste.
    const total = Math.max(1, parseInt(questionCount, 10) || 10);
    const commandsWanted = Math.min(Math.max(wantedCommands, total - filteredPool.length), labPool.length, total);
    const quizCount = Math.min(total - commandsWanted, filteredPool.length);
    // shuffle:false (tests) conserve l'ordre des fichiers : quiz d'abord, puis commandes
    const ordered = list => (shuffle ? shuffleArray(list) : [...list]);
    const quizPart = ordered(filteredPool).slice(0, quizCount);
    const commandPart = ordered(labPool).slice(0, commandsWanted).map(labToRound);
    room.questions = shuffle ? shuffleArray([...quizPart, ...commandPart]) : [...quizPart, ...commandPart];
    room.currentQuestionIndex = -1;
    room.state = 'STARTING';
    metrics.inc('devarena_games_total', { stage: 'started' });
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
      resetJokerEffects(p);
      p.attackedUntil = {};
      p.mistakes = [];
    });

    metrics.inc('devarena_games_total', { stage: 'aborted' });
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

    const currentQ = room.questions[room.currentQuestionIndex];
    // Les manches « commande » se jouent avec player:submit_command
    if (currentQ.type === 'command') return;

    registerAnswer(pin, room, player, {
      answerIndex,
      isCorrect: answerIndex === currentQ.correctIndex,
      timeTakenMs: Math.max(50, Date.now() - room.questionStartTime)
    });
  });

  // --- 4ter. MANCHE « TAPE LA COMMANDE » : essai, abandon ---
  on('player:submit_command', ({ pin: rawPin, answer }) => {
    const pin = cleanPinOf(rawPin);
    const room = rooms[pin];
    if (!room || room.state !== 'QUESTION') return;
    const player = room.players[socket.id];
    const currentQ = room.questions[room.currentQuestionIndex];
    if (!player || currentQ.type !== 'command' || room.answers[socket.id] !== undefined) return;

    if (typeof answer !== 'string' || !answer.trim() || answer.length > commandLabs.MAX_ANSWER_LENGTH) {
      socket.emit('player:command_result', {
        correct: false, invalid: true, attemptsLeft: COMMAND_MAX_ATTEMPTS - player.commandAttempts
      });
      return;
    }

    const timeTakenMs = Math.max(50, Date.now() - room.questionStartTime);
    if (commandLabs.isAccepted(currentQ.lab, answer)) {
      registerAnswer(pin, room, player, {
        answerIndex: -1,
        isCorrect: true,
        timeTakenMs,
        penalty: COMMAND_WRONG_PENALTY * player.commandAttempts
      });
      socket.emit('player:command_result', { correct: true });
      return;
    }

    player.commandAttempts += 1;
    player.lastWrongCommand = answer.trim().slice(0, commandLabs.MAX_ANSWER_LENGTH);
    const attemptsLeft = COMMAND_MAX_ATTEMPTS - player.commandAttempts;
    socket.emit('player:command_result', {
      correct: false,
      near: commandLabs.nearMiss(currentQ.lab, answer),
      attemptsLeft
    });
    // Plus d'essais : même issue qu'un abandon (pas de points, série remise à zéro)
    if (attemptsLeft <= 0) {
      registerAnswer(pin, room, player, { answerIndex: -1, isCorrect: false, timeTakenMs });
    }
  });

  on('player:skip_command', ({ pin: rawPin }) => {
    const pin = cleanPinOf(rawPin);
    const room = rooms[pin];
    if (!room || room.state !== 'QUESTION') return;
    const player = room.players[socket.id];
    const currentQ = room.questions[room.currentQuestionIndex];
    if (!player || currentQ.type !== 'command' || room.answers[socket.id] !== undefined) return;
    registerAnswer(pin, room, player, {
      answerIndex: -1,
      isCorrect: false,
      timeTakenMs: Math.max(50, Date.now() - room.questionStartTime)
    });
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

    // Pas d'options à éliminer sur une manche commande : refusé avant tout débit d'énergie
    if (jokerId === 'fifty' && room.questions[room.currentQuestionIndex].type === 'command') {
      return fail('--fifty ne sert à rien sur une manche commande (il n\'y a pas d\'options).');
    }

    if (room.answers[socket.id] !== undefined) {
      return fail('Trop tard : tu as déjà répondu à cette question.');
    }
    if (player.jokersUsed[joker.type]) {
      return fail(`Tu as déjà utilisé un joker ${joker.type === 'defensive' ? 'défensif' : 'offensif'} sur cette question.`);
    }
    if (player.energy < joker.cost) {
      return fail(`Énergie insuffisante : il te faut ${joker.cost} d'énergie (tu en as ${player.energy}).`);
    }

    let targetNickname = null;
    let stolenAmount = 0;

    let reflected = false;

    if (joker.type === 'offensive') {
      const picked = pickTarget(room, socket.id);
      if (!picked) {
        return fail('Aucun adversaire connecté à attaquer.');
      }

      // git revert : l'attaque est renvoyée. `victim` subit l'effet, `source` en est l'auteur.
      reflected = !!picked.revertActive;
      const victim = reflected ? player : picked;
      const source = reflected ? picked : player;

      if (jokerId === 'ddos' || jokerId === 'rot13') {
        const now = Date.now();
        const duration = jokerId === 'ddos' ? 4000 : 5000;
        victim.attackedUntil = victim.attackedUntil || {};
        if ((victim.attackedUntil[jokerId] || 0) > now) {
          return fail('Ta cible est déjà sous cette attaque !');
        }
        victim.attackedUntil[jokerId] = now + duration;
        io.to(victim.id).emit('joker:attacked', {
          type: jokerId,
          from: source.nickname,
          duration,
          reflected
        });
      } else if (jokerId === 'steal') {
        stolenAmount = Math.floor(victim.score * 0.10);
        if (stolenAmount <= 0) {
          return fail('Ta cible n\'a pas assez de points à voler.');
        }
        victim.score -= stolenAmount;
        source.score += stolenAmount;
        io.to(victim.id).emit('joker:attacked', {
          type: 'steal',
          from: source.nickname,
          amount: stolenAmount,
          reflected
        });
      } else if (jokerId === 'virus' || jokerId === 'mitm') {
        if (room.answers[victim.id] !== undefined) {
          return fail('Ta cible a déjà répondu : trop tard pour ' + joker.name + '.');
        }
        if (jokerId === 'virus') {
          if (victim.virusActive) return fail('Ta cible est déjà infectée !');
          victim.virusActive = true;
        } else {
          if (victim.mitmBy) return fail('Ta cible est déjà sous écoute !');
          victim.mitmBy = source.id;
        }
        io.to(victim.id).emit('joker:attacked', { type: jokerId, from: source.nickname, reflected });
      }

      if (reflected) {
        picked.revertActive = false;
        // Le porteur du git revert est prévenu (et reçoit les points si c'était un vol)
        io.to(picked.id).emit('joker:reverted', {
          from: player.nickname,
          type: jokerId,
          amount: jokerId === 'steal' ? stolenAmount : 0,
          scoreAfter: picked.score
        });
      }
      const target = picked;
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
      } else if (jokerId === 'revert') {
        player.revertActive = true;
      }
    }

    // Débit de l'énergie et verrou par type pour cette question
    player.energy -= joker.cost;
    player.jokersUsed[joker.type] = true;

    console.log(`[Room ${pin}] ⚔️ ${player.nickname} utilise ${joker.name}${targetNickname ? ` sur ${targetNickname}` : ''} (reste ${player.energy} ⚡).`);

    metrics.inc('devarena_jokers_total', { joker: jokerId });
    socket.emit('joker:use_ack', {
      jokerId,
      energy: player.energy,
      scoreAfter: player.score,
      // Un vol renvoyé fait perdre des points à l'attaquant : le gain annoncé est nul
      stolenAmount: reflected ? 0 : stolenAmount,
      target: targetNickname,
      reflected
    });

    // Fil d'événements sur l'écran du Maître du jeu
    io.to(`host:${pin}`).emit('host:joker_event', {
      from: player.nickname,
      jokerId,
      jokerName: joker.name,
      icon: joker.icon,
      target: targetNickname,
      reflected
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
          const progress = answerProgress(room);
          io.to(`host:${pin}`).emit('host:player_answered_count', progress);
          if (progress.totalPlayers > 0 && progress.answeredCount >= progress.totalPlayers) {
            endQuestionRound(pin);
          }
        }
      }
    }
  });
}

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
  // Rang avant la manche : le grand écran montre qui monte et qui descend
  buildLeaderboard(room).forEach(l => {
    room.players[l.id].previousRank = room.currentQuestionIndex > 0 ? l.rank : null;
  });
  Object.values(room.players).forEach(p => { p.commandAttempts = 0; p.lastWrongCommand = null; });
  room.answers = {};
  room.questionTimeLimit = currentQ.timeLimit || 20;
  room.questionStartTime = Date.now();

  // Réinitialisation des jokers pour la nouvelle question (1 défensif + 1 offensif max)
  Object.values(room.players).forEach(resetJokerEffects);

  // Diffusé SANS la bonne réponse ni l'explication pour éviter la triche
  io.to(`room:${pin}`).emit('game:question_started', buildQuestionPayload(room));
  io.to(`host:${pin}`).emit('host:player_answered_count', answerProgress(room));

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
      const isCommand = currentQ.type === 'command';
      player.mistakes.push({
        type: currentQ.type || 'quiz',
        questionId: isCommand ? null : currentQ.id,
        labId: isCommand ? currentQ.labId : null,
        questionNumber: room.currentQuestionIndex + 1,
        category: currentQ.category,
        difficulty: currentQ.difficulty,
        question: currentQ.question,
        codeSnippet: currentQ.codeSnippet || null,
        yourAnswer: isCommand
          ? player.lastWrongCommand
          : (playerAnswer ? currentQ.options[playerAnswer.answerIndex] : null),
        correctAnswer: isCommand ? currentQ.solution : currentQ.options[currentQ.correctIndex],
        explanation: currentQ.explanation || null,
        lesson: lessonFor(currentQ)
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
      type: currentQ.type || 'quiz',
      correctIndex: currentQ.type === 'command' ? -1 : currentQ.correctIndex,
      correctOptionLetter: currentQ.type === 'command' ? null : ['A', 'B', 'C', 'D'][currentQ.correctIndex],
      correctAnswerText: currentQ.type === 'command' ? currentQ.solution : currentQ.options[currentQ.correctIndex],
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
  metrics.inc('devarena_games_total', { stage: 'finished' });

  const payload = buildGameOverPayload(room);
  const finalRanking = payload.finalRanking;

  console.log(`[Room ${pin}] Partie terminée ! Vainqueur: ${finalRanking[0]?.nickname || 'Aucun'} avec ${finalRanking[0]?.score || 0} pts.`);

  // Persistance du résultat en base (sans bloquer la fin de partie côté joueurs)
  if (store.state.dbReady && finalRanking.length > 0) {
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

// Branche le moteur sur le serveur Socket.io et lance le nettoyage périodique
function attach(ioServer) {
  io = ioServer;
  io.on('connection', onConnection);
  const sweepInterval = setInterval(sweepRooms, ROOM_SWEEP_INTERVAL_MS);
  sweepInterval.unref?.(); // ne pas empêcher l'arrêt du process
}

module.exports = { attach, rooms };
