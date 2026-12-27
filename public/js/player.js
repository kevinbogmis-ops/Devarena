// ==========================================================================
// DEVARENA - PLAYER CONTROLLER (Écran Joueur Mobile-First)
// ==========================================================================

const socket = io();

// Vues
const views = {
  join: document.getElementById('view-player-join'),
  waiting: document.getElementById('view-player-waiting'),
  question: document.getElementById('view-player-question'),
  answered: document.getElementById('view-player-answered'),
  result: document.getElementById('view-player-result'),
  gameOver: document.getElementById('view-player-gameover')
};

// Formulaire Join
const inputPin = document.getElementById('player-pin-input');
const inputNick = document.getElementById('player-nick-input');
const btnJoin = document.getElementById('btn-player-join');
const joinErrorMsg = document.getElementById('player-join-error');

// Waiting
const waitingPinBadge = document.getElementById('waiting-pin-badge');
const waitingPlayerAvatar = document.getElementById('waiting-player-avatar');
const waitingPlayerName = document.getElementById('waiting-player-name');

// Question & Timer
const playerHeaderScore = document.getElementById('player-header-score');
const playerHeaderStreak = document.getElementById('player-header-streak');
const playerProgressText = document.getElementById('player-progress-text');
const playerCategoryBadge = document.getElementById('player-category-badge');
const playerDifficultyBadge = document.getElementById('player-difficulty-badge');
const playerQuestionText = document.getElementById('player-question-text');
const playerCodeBox = document.getElementById('player-code-box');
const playerTimerText = document.getElementById('player-timer-text');
const playerTimerBar = document.getElementById('player-timer-bar');

// Manche « tape la commande » (saisie au clavier à la place des 4 touches)
const answerGrid = document.getElementById('player-answer-grid');
const answerHelp = document.getElementById('player-answer-help');
const commandBox = document.getElementById('player-command-box');
const commandForm = document.getElementById('player-command-form');
const commandInput = document.getElementById('player-command-input');
const commandSubmit = document.getElementById('player-command-submit');
const commandFeedback = document.getElementById('player-command-feedback');
const commandHintBox = document.getElementById('player-command-hint');
const commandSkip = document.getElementById('player-command-skip');
let playerIsCommand = false;
let commandHintText = '';

const btnAnsA = document.getElementById('player-btn-a');
const btnAnsB = document.getElementById('player-btn-b');
const btnAnsC = document.getElementById('player-btn-c');
const btnAnsD = document.getElementById('player-btn-d');
const playerButtons = [btnAnsA, btnAnsB, btnAnsC, btnAnsD];

// Feedback Result
const feedbackBox = document.getElementById('player-feedback-box');
const feedbackIcon = document.getElementById('player-feedback-icon');
const feedbackTitle = document.getElementById('player-feedback-title');
const feedbackPoints = document.getElementById('player-feedback-points');
const feedbackRank = document.getElementById('player-feedback-rank');
const playerCorrectAnswerText = document.getElementById('player-correct-answer-text');
const playerExplanationText = document.getElementById('player-explanation-text');

// Game Over
const finalRankBadge = document.getElementById('final-player-rank');
const finalScoreBadge = document.getElementById('final-player-score');

let myRoomPin = '';
let myNickname = '';
let myScore = 0;
let myStreak = 0;
let myAvatarIndex = 0;
let playerMaxTime = 20;

// ==========================================================================
// SYSTÈME DE JOKERS - État, rendu et effets
// ==========================================================================
let jokersCatalog = [];       // reçu du serveur au join
let myEnergy = 0;
let energyMax = 100;
let jokersUsedLocal = { defensive: false, offensive: false };
let hasAnsweredThisQuestion = false;
let activeJokerBadges = {};   // jokerId -> true (boost/shield actifs affichés)
let pendingJokerId = null;    // joker en attente de confirmation

const jokersBar = document.getElementById('player-jokers-bar');
const energyBar = document.getElementById('player-energy-bar');
const energyText = document.getElementById('player-energy-text');
const arsenalGuide = document.getElementById('arsenal-guide');
const jokerOverlay = document.getElementById('joker-confirm-overlay');
const jokerConfirmCmd = document.getElementById('joker-confirm-cmd');
const jokerConfirmDesc = document.getElementById('joker-confirm-desc');
const jokerConfirmCost = document.getElementById('joker-confirm-cost');
const jokerConfirmRun = document.getElementById('joker-confirm-run');
const jokerConfirmCancel = document.getElementById('joker-confirm-cancel');
const attackBanner = document.getElementById('attack-banner');

function updateEnergyDisplay() {
  if (energyBar) energyBar.style.width = `${Math.min(100, (myEnergy / energyMax) * 100)}%`;
  if (energyText) energyText.textContent = myEnergy;
}

// Guide de l'arsenal affiché dans la salle d'attente
function renderArsenalGuide() {
  if (!arsenalGuide || jokersCatalog.length === 0) return;
  arsenalGuide.innerHTML = `
    <div class="arsenal-title">Arsenal : tes bonnes réponses chargent ta jauge d'énergie</div>
    ${jokersCatalog.map(j => `
      <div class="arsenal-item">
        <span class="arsenal-icon">${icon(j.icon, 18)}</span>
        <div>
          <div class="arsenal-name">${j.name}</div>
          <div class="arsenal-desc">${j.desc}</div>
        </div>
        <span class="arsenal-cost">${icon('zap', 14)} ${j.cost}</span>
      </div>
    `).join('')}
  `;
}

// Barre de jokers pendant une question
function renderJokersBar() {
  if (!jokersBar) return;
  jokersBar.innerHTML = '';
  jokersCatalog.forEach(j => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.dataset.joker = j.id;
    const isUsedActive = !!activeJokerBadges[j.id];
    const isBlocked = hasAnsweredThisQuestion || jokersUsedLocal[j.type] || myEnergy < j.cost;

    chip.className = 'joker-chip ' + (isUsedActive ? 'used-active' : (isBlocked ? 'disabled' : 'affordable'));
    chip.innerHTML = `
      <span class="joker-icon">${icon(j.icon, 20)}</span>
      <span class="joker-cost">${isUsedActive ? 'actif' : j.cost}</span>
    `;
    chip.title = `${j.name} : ${j.desc}`;
    chip.setAttribute('aria-label', `Joker ${j.name}, ${isUsedActive ? 'actif' : `${j.cost} d'énergie`}`);
    // aria-disabled plutôt que disabled : le joker reste lisible au clavier et au lecteur d'écran
    chip.setAttribute('aria-disabled', String(isBlocked || isUsedActive));

    chip.addEventListener('click', () => {
      if (isBlocked || isUsedActive) return;
      window.soundManager.playClick();
      openJokerConfirm(j);
    });

    jokersBar.appendChild(chip);
  });
}

const playerMain = document.querySelector('.player-main');
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeJokerConfirm(); });

function openJokerConfirm(joker) {
  pendingJokerId = joker.id;
  if (jokerConfirmCmd) jokerConfirmCmd.textContent = `$ ./${joker.name.replace(/\s+/g, '_')}`;
  if (jokerConfirmDesc) jokerConfirmDesc.textContent = joker.desc;
  if (jokerConfirmCost) jokerConfirmCost.textContent = `Coût : ${joker.cost} d'énergie (disponible : ${myEnergy})`;
  if (jokerOverlay) {
    jokerOverlay.style.display = 'flex';
    playerMain.inert = true; // le clavier reste dans la fenêtre
    jokerConfirmRun.focus({ preventScroll: true });
  }
}

function closeJokerConfirm() {
  if (!pendingJokerId) return;
  const chip = document.querySelector(`[data-joker="${pendingJokerId}"]`);
  pendingJokerId = null;
  if (jokerOverlay) jokerOverlay.style.display = 'none';
  playerMain.inert = false;
  if (chip) chip.focus({ preventScroll: true });
}

if (jokerConfirmRun) {
  jokerConfirmRun.addEventListener('click', () => {
    if (pendingJokerId) {
      window.soundManager.playClick();
      socket.emit('player:use_joker', { pin: myRoomPin, jokerId: pendingJokerId });
    }
    closeJokerConfirm();
  });
}
if (jokerConfirmCancel) {
  jokerConfirmCancel.addEventListener('click', closeJokerConfirm);
}
if (jokerOverlay) {
  jokerOverlay.addEventListener('click', (e) => {
    if (e.target === jokerOverlay) closeJokerConfirm();
  });
}

let bannerTimeout = null;
function showBanner(message, isNotice = false) {
  if (!attackBanner) return;
  attackBanner.textContent = message;
  attackBanner.className = 'attack-banner' + (isNotice ? ' notice' : '');
  attackBanner.style.display = 'block';
  clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => {
    attackBanner.style.display = 'none';
  }, 3500);
}

// Transformation rot13 des textes de réponse
function rot13(str) {
  return str.replace(/[a-zA-Z]/g, c => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
}

// --- Réception des événements jokers ---

socket.on('joker:use_ack', ({ jokerId, energy, scoreAfter, stolenAmount, target, reflected }) => {
  myEnergy = energy;
  const joker = jokersCatalog.find(j => j.id === jokerId);
  if (joker) jokersUsedLocal[joker.type] = true;

  if (jokerId === 'boost' || jokerId === 'shield' || jokerId === 'revert') {
    activeJokerBadges[jokerId] = true;
  }
  if (reflected) {
    // git revert chez la cible : l'attaque se retourne contre nous (le vol est géré par joker:attacked)
    showBanner(`${target} avait un git revert : ton attaque t'est retombée dessus.`);
  } else if (jokerId === 'steal' && stolenAmount > 0) {
    myScore = scoreAfter;
    if (playerHeaderScore) playerHeaderScore.textContent = `${myScore} pts`;
    showBanner(`Exploit réussi : +${stolenAmount} pts volés à ${target}`, true);
  } else if (target) {
    showBanner(`Attaque lancée sur ${target}`, true);
  } else if (joker) {
    showBanner(`${joker.name} activé`, true);
  }

  updateEnergyDisplay();
  renderJokersBar();
  // Jingle propre au joker activé
  window.soundManager.playJokerActivate(jokerId);
});

socket.on('joker:error', ({ message }) => {
  showBanner(message);
  window.soundManager.playWrong();
});

socket.on('joker:fifty_result', ({ removedIndexes }) => {
  removedIndexes.forEach(idx => {
    const btn = playerButtons[idx];
    if (btn) {
      btn.disabled = true;
      btn.style.opacity = '0.25';
    }
  });
});

socket.on('joker:attacked', ({ type, from, duration, amount }) => {
  window.soundManager.playAttacked(type);

  if (type === 'ddos') {
    showBanner(`DDoS reçu de ${from}`);
    document.body.classList.add('under-ddos');
    setTimeout(() => document.body.classList.remove('under-ddos'), duration || 4000);

  } else if (type === 'rot13') {
    showBanner(`${from} a chiffré tes réponses`);
    if (playerIsCommand && playerQuestionText) {
      const mission = playerQuestionText.textContent;
      playerQuestionText.textContent = rot13(mission);
      setTimeout(() => { playerQuestionText.textContent = mission; }, duration || 5000);
      return;
    }
    const originals = [];
    playerButtons.forEach((btn, i) => {
      const span = btn.querySelector('.key-text');
      if (span) {
        originals[i] = span.textContent;
        span.textContent = rot13(span.textContent);
        span.classList.add('rot13-scrambled');
      }
    });
    setTimeout(() => {
      playerButtons.forEach((btn, i) => {
        const span = btn.querySelector('.key-text');
        if (span && originals[i] !== undefined) {
          span.textContent = originals[i];
          span.classList.remove('rot13-scrambled');
        }
      });
    }, duration || 5000);

  } else if (type === 'steal') {
    myScore = Math.max(0, myScore - (amount || 0));
    if (playerHeaderScore) playerHeaderScore.textContent = `${myScore} pts`;
    showBanner(`${from} t'a volé ${amount} pts avec un exploit`);

  } else if (type === 'virus') {
    showBanner(`${from} t'a infecté avec virus.exe : −30 % de points sur cette question`);
    document.body.classList.add('infected');

  } else if (type === 'mitm') {
    showBanner(`${from} intercepte ta connexion : il récupère 25 % de tes points si tu réponds juste`);
  }
});

// git revert déclenché : l'attaque est repartie vers son auteur
socket.on('joker:reverted', ({ from, amount, scoreAfter }) => {
  if (Number.isInteger(amount) && amount > 0 && Number.isInteger(scoreAfter)) {
    myScore = scoreAfter;
    if (playerHeaderScore) playerHeaderScore.textContent = `${myScore} pts`;
  }
  showBanner(`git revert : l'attaque de ${from} lui est renvoyée${amount > 0 ? ` (+${amount} pts)` : ''}`, true);
  activeJokerBadges.revert = false;
  renderJokersBar();
  window.soundManager.playJokerActivate('revert');
});

// MITM : la cible a répondu juste, on touche notre part
socket.on('joker:mitm_gain', ({ amount, from, scoreAfter }) => {
  if (Number.isInteger(scoreAfter)) {
    myScore = scoreAfter;
    if (playerHeaderScore) playerHeaderScore.textContent = `${myScore} pts`;
  }
  showBanner(`MITM : +${amount} pts interceptés chez ${from}`, true);
  window.soundManager.playJokerActivate('steal');
});

// --- Session de reconnexion (survit au rechargement de la page) ---
// Le jeton de reprise, donné par le serveur à l'arrivée, est le seul moyen de
// récupérer sa place (score, série) : le pseudo seul ne suffit pas.
const SESSION_KEY = 'devarena_session';
let myRejoinToken = null;

function saveSession() {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ pin: myRoomPin, nickname: myNickname, rejoinToken: myRejoinToken }));
  } catch (e) { /* stockage indisponible : reconnexion auto désactivée */ }
}

// Copie dans localStorage (survit à la fermeture de l'onglet) : en retapant le même
// PIN et le même pseudo sur ce téléphone, le joueur retrouve sa place.
const REJOIN_TOKENS_KEY = 'devarena_rejoin_tokens';
const REJOIN_TOKEN_TTL_MS = 6 * 60 * 60 * 1000;

function rejoinTokenKey(pin, nickname) {
  return `${pin}:${String(nickname).trim().toLowerCase()}`;
}

function loadRejoinTokens() {
  try {
    const all = JSON.parse(localStorage.getItem(REJOIN_TOKENS_KEY) || '{}');
    return all && typeof all === 'object' ? all : {};
  } catch (e) {
    return {};
  }
}

function rememberRejoinToken(pin, nickname, token) {
  try {
    const now = Date.now();
    const all = loadRejoinTokens();
    Object.keys(all).forEach(k => { if (!all[k] || now - all[k].at > REJOIN_TOKEN_TTL_MS) delete all[k]; });
    all[rejoinTokenKey(pin, nickname)] = { token, at: now };
    localStorage.setItem(REJOIN_TOKENS_KEY, JSON.stringify(all));
  } catch (e) { /* ignore */ }
}

function getStoredRejoinToken(pin, nickname) {
  const entry = loadRejoinTokens()[rejoinTokenKey(pin, nickname)];
  return entry && Date.now() - entry.at <= REJOIN_TOKEN_TTL_MS ? entry.token : null;
}

function clearSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
}

function getSavedSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
  } catch (e) {
    return null;
  }
}

// Reconnexion automatique : à chaque (re)connexion du socket, si on était en partie
// (dans cette page ou avant un rechargement), on retente de rejoindre avec le même pseudo.
let initialAutoRejoinDone = false;
socket.on('connect', () => {
  if (myRoomPin && myNickname) {
    console.log('[Player] Socket reconnecté, tentative de reprise de la partie...');
    socket.emit('player:join_room', { pin: myRoomPin, nickname: myNickname, rejoinToken: myRejoinToken });
  } else if (!initialAutoRejoinDone) {
    initialAutoRejoinDone = true;
    const saved = getSavedSession();
    if (saved && saved.pin && saved.nickname) {
      console.log('[Player] Session trouvée, tentative de reconnexion automatique...');
      socket.emit('player:join_room', {
        pin: saved.pin,
        nickname: saved.nickname,
        rejoinToken: saved.rejoinToken || getStoredRejoinToken(saved.pin, saved.nickname)
      });
    }
  }
});

function switchView(viewName) {
  Object.keys(views).forEach(k => {
    if (views[k]) {
      views[k].style.display = (k === viewName) ? 'flex' : 'none';
    }
  });
}

// Détection et pré-remplissage automatique du PIN depuis l'URL (?pin=123456)
document.addEventListener('DOMContentLoaded', () => {
  const urlParams = new URLSearchParams(window.location.search);
  const pinFromUrl = urlParams.get('pin');
  if (pinFromUrl && inputPin) {
    inputPin.value = pinFromUrl.trim();
    if (inputNick) inputNick.focus();
  }
});

// 1. Rejoindre la salle (le formulaire ne recharge jamais la page ; la CSP interdit onsubmit="")
document.getElementById('join-form')?.addEventListener('submit', e => e.preventDefault());
if (btnJoin) {
  btnJoin.addEventListener('click', (e) => {
    e.preventDefault();
    const pin = (inputPin.value || '').trim();
    const nickname = (inputNick.value || '').trim();

    if (!pin || !nickname) {
      showError('Veuillez renseigner le code PIN et votre pseudo.');
      return;
    }

    window.soundManager.playClick();
    joinErrorMsg.style.display = 'none';
    btnJoin.disabled = true;
    btnJoin.textContent = 'Connexion au serveur...';

    socket.emit('player:join_room', { pin, nickname, rejoinToken: getStoredRejoinToken(pin, nickname) });
  });
}

function showError(msg) {
  if (joinErrorMsg) {
    joinErrorMsg.textContent = msg;
    joinErrorMsg.style.display = 'block';
  }
  if (btnJoin) {
    btnJoin.disabled = false;
    btnJoin.textContent = 'Se connecter';
  }
}

socket.on('player:join_error', ({ message }) => {
  // Si une reconnexion auto échoue (partie terminée...), on oublie la session
  clearSession();
  switchView('join');
  showError(message);
  window.soundManager.playWrong();
});

socket.on('player:join_success', ({ pin, player, rejoinToken, resumed, state, jokers, energyMax: srvEnergyMax }) => {
  myRoomPin = pin;
  myNickname = player.nickname;
  if (rejoinToken) {
    myRejoinToken = rejoinToken;
    rememberRejoinToken(pin, player.nickname, rejoinToken);
  }
  myAvatarIndex = player.avatarIndex;
  myScore = player.score || 0;
  myStreak = player.streak || 0;
  myEnergy = player.energy || 0;
  if (Array.isArray(jokers)) jokersCatalog = jokers;
  if (srvEnergyMax) energyMax = srvEnergyMax;
  renderArsenalGuide();
  updateEnergyDisplay();
  saveSession();

  if (waitingPinBadge) waitingPinBadge.textContent = `#${pin}`;
  if (waitingPlayerAvatar) waitingPlayerAvatar.innerHTML = avatarMarkup(myAvatarIndex, myNickname, true);
  if (waitingPlayerName) waitingPlayerName.textContent = myNickname;

  if (resumed && state === 'LOBBY') {
    // Reprise avant le lancement (réseau qui a basculé) : retour à la salle d'attente
    switchView('waiting');
  } else if (resumed && state !== 'QUESTION') {
    // Reconnecté entre deux questions : écran d'attente avec confirmation
    switchView('answered');
    const statusMsg = document.getElementById('answered-status-msg');
    if (statusMsg) {
      statusMsg.textContent = `Reconnecté. Score conservé : ${myScore} pts. En attente de la prochaine question...`;
    }
  } else if (!resumed) {
    switchView('waiting');
  }
  // Si resumed en plein QUESTION : le serveur renvoie game:question_started juste après.

  window.soundManager.playCorrect();
  window.soundManager.startMusic();
});

// 2. Démarrage de la partie
socket.on('game:starting', () => {
  switchView('waiting');
  const waitingText = document.getElementById('waiting-status-text');
  if (waitingText) {
    waitingText.textContent = 'Lancement de la partie... Prépare-toi.';
  }
});

// 3. Question en cours
socket.on('game:question_started', (q) => {
  // Reconnexion en pleine question alors qu'on avait déjà répondu : écran d'attente
  if (q.alreadyAnswered) {
    switchView('answered');
    const statusMsg = document.getElementById('answered-status-msg');
    if (statusMsg) {
      statusMsg.textContent = 'Reconnecté. Ta réponse à cette question est déjà enregistrée.';
    }
    playerMaxTime = q.timeLimit || 20;
    return;
  }

  switchView('question');

  playerMaxTime = q.timeLimit || 20;

  // Réinitialisation de l'état des jokers pour la nouvelle question
  hasAnsweredThisQuestion = false;
  showAnsweredKey(null);
  const answeredTimer = document.getElementById('answered-timer');
  if (answeredTimer) answeredTimer.style.display = 'none';
  jokersUsedLocal = { defensive: false, offensive: false };
  activeJokerBadges = {};
  document.body.classList.remove('infected');
  closeJokerConfirm();
  renderJokersBar();
  updateEnergyDisplay();

  if (playerProgressText) playerProgressText.textContent = `Q ${q.questionNumber}/${q.totalQuestions}`;
  if (playerHeaderScore) playerHeaderScore.textContent = `${myScore} pts`;
  if (playerHeaderStreak) playerHeaderStreak.innerHTML = myStreak > 1 ? `${icon('flame', 14)} ${myStreak}` : '';

  // Manche commande : champ de saisie à la place des 4 touches
  playerIsCommand = q.type === 'command';
  commandHintText = playerIsCommand ? (q.hint || '') : '';
  if (answerGrid) answerGrid.style.display = playerIsCommand ? 'none' : '';
  if (answerHelp) answerHelp.style.display = playerIsCommand ? 'none' : '';
  if (commandBox) commandBox.style.display = playerIsCommand ? 'block' : 'none';
  if (playerIsCommand) resetCommandBox();

  // Affichage de la question et des métadonnées (machine à écrire, sauf reconnexion)
  if (playerQuestionText) {
    if (window.fx && typeof q.remainingSec !== 'number' && !playerIsCommand) {
      window.fx.typewriter(playerQuestionText, q.question.replace(/`/g, ''), 550, () => { playerQuestionText.innerHTML = formatInlineCode(q.question); });
    } else {
      playerQuestionText.innerHTML = formatInlineCode(q.question);
    }
  }
  if (playerCategoryBadge) {
    playerCategoryBadge.textContent = q.category;
    playerCategoryBadge.className = `badge badge-${(q.category || 'devops').toLowerCase()}`;
  }
  if (playerDifficultyBadge) playerDifficultyBadge.textContent = q.difficulty || 'Normal';

  // Bloc de code
  if (playerCodeBox) {
    if (q.codeSnippet) {
      playerCodeBox.style.display = 'block';
      playerCodeBox.textContent = q.codeSnippet;
    } else {
      playerCodeBox.style.display = 'none';
    }
  }

  // Réinitialiser le timer (en cas de reconnexion, repartir du temps restant réel)
  const startingSec = (typeof q.remainingSec === 'number') ? q.remainingSec : playerMaxTime;
  if (playerTimerText) playerTimerText.textContent = `${startingSec}s`;
  if (playerTimerBar) {
    playerTimerBar.style.width = `${Math.max(0, startingSec / playerMaxTime) * 100}%`;
    playerTimerBar.style.backgroundColor = 'var(--color-d)';
    playerTimerBar.classList.remove('player-timer-urgent');
  }

  // Réinitialiser les boutons de réponse
  playerButtons.forEach((btn, idx) => {
    btn.disabled = false;
    btn.classList.remove('pressed');
    btn.style.opacity = '';
    const textSpan = btn.querySelector('.key-text');
    if (textSpan && q.options[idx]) {
      textSpan.textContent = q.options[idx];
      textSpan.classList.remove('rot13-scrambled');
    }
  });

  window.soundManager.playTick();
});

// Décompte du chronomètre côté joueur
socket.on('game:timer_tick', ({ remainingSec }) => {
  if (playerTimerText) playerTimerText.textContent = `${remainingSec}s`;
  revealCommandHintIfDue(remainingSec);

  // Écran d'attente après réponse : afficher le temps max avant la révélation
  const answeredTimer = document.getElementById('answered-timer');
  const answeredTimerSec = document.getElementById('answered-timer-sec');
  if (answeredTimer && answeredTimerSec && hasAnsweredThisQuestion) {
    answeredTimer.style.display = 'block';
    answeredTimerSec.textContent = remainingSec;
  }
  if (playerTimerBar) {
    const ratio = Math.max(0, remainingSec / playerMaxTime);
    playerTimerBar.style.width = `${ratio * 100}%`;
    if (remainingSec <= 5) {
      playerTimerBar.style.backgroundColor = 'var(--color-a)';
      playerTimerBar.classList.add('player-timer-urgent');
      // Tick de tension uniquement si le joueur n'a pas encore répondu
      if (!hasAnsweredThisQuestion) {
        window.soundManager.playTick(remainingSec);
      }
    } else if (remainingSec <= 10) {
      playerTimerBar.style.backgroundColor = 'var(--color-c)';
    }
  }
});

// --- Manche « tape la commande » ---
function resetCommandBox() {
  if (commandInput) { commandInput.value = ''; commandInput.disabled = false; }
  if (commandSubmit) commandSubmit.disabled = false;
  if (commandFeedback) { commandFeedback.textContent = ''; commandFeedback.className = 'command-feedback'; }
  if (commandHintBox) { commandHintBox.style.display = 'none'; commandHintBox.textContent = ''; }
  if (commandSkip) { commandSkip.classList.remove('is-armed'); commandSkip.innerHTML = `${icon('skip-forward')} Passer cette manche`; }
  // Pas d'autofocus sur écran tactile : le clavier masquerait la mission
  if (commandInput && window.matchMedia && !window.matchMedia('(pointer: coarse)').matches) commandInput.focus();
}

// L'indice n'apparaît qu'à mi-temps
function revealCommandHintIfDue(remainingSec) {
  if (playerIsCommand && commandHintText && commandHintBox && remainingSec <= playerMaxTime / 2) {
    commandHintBox.innerHTML = `${icon('lightbulb')} ${escapeHtmlCommon(commandHintText)}`;
    commandHintBox.style.display = 'block';
  }
}

if (commandForm) {
  commandForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const answer = (commandInput.value || '').trim();
    if (!answer || hasAnsweredThisQuestion) return;
    commandSubmit.disabled = true; // réactivé à la réponse du serveur
    socket.emit('player:submit_command', { pin: myRoomPin, answer });
  });
}

if (commandSkip) {
  commandSkip.addEventListener('click', () => {
    if (hasAnsweredThisQuestion) return;
    // Deux clics : évite de passer la manche d'un faux mouvement
    if (!commandSkip.classList.contains('is-armed')) {
      commandSkip.classList.add('is-armed');
      commandSkip.textContent = 'Sûr ? Clique encore pour passer';
      return;
    }
    hasAnsweredThisQuestion = true;
    closeJokerConfirm();
    socket.emit('player:skip_command', { pin: myRoomPin });
    switchView('answered');
  });
}

const COMMAND_NEAR_MESSAGES = {
  subcommand: 'Presque ! Le bon outil et la bonne sous-commande : vérifie les options.',
  command: 'Le bon outil, mais pas la bonne sous-commande.'
};

socket.on('player:command_result', ({ correct, near, attemptsLeft, invalid }) => {
  if (correct) {
    hasAnsweredThisQuestion = true;
    closeJokerConfirm();
    window.soundManager.playLock();
    switchView('answered');
    return;
  }
  window.soundManager.playWrong();
  if (commandSubmit) commandSubmit.disabled = false;
  if (commandFeedback) {
    const base = invalid ? 'Commande vide ou trop longue.' : (COMMAND_NEAR_MESSAGES[near] || "Ce n'est pas ça.");
    commandFeedback.textContent = attemptsLeft > 0
      ? `${base} (${attemptsLeft} essai${attemptsLeft > 1 ? 's' : ''} restant${attemptsLeft > 1 ? 's' : ''})`
      : 'Plus d\'essais pour cette manche.';
    commandFeedback.className = 'command-feedback command-feedback-wrong';
  }
  if (attemptsLeft <= 0) {
    hasAnsweredThisQuestion = true;
    closeJokerConfirm();
    switchView('answered');
  } else if (commandInput) {
    commandInput.select();
  }
});

// Écran « réponse envoyée » : rappelle la touche choisie (sinon une icône d'envoi)
function showAnsweredKey(btn) {
  const holder = document.getElementById('answered-key');
  if (!holder) return;
  if (!btn) { holder.innerHTML = icon('send', 32); return; }
  const letter = btn.querySelector('.key-badge').textContent;
  holder.innerHTML = `<span class="answered-cap key-${letter.toLowerCase()}"><span class="key-badge">${letter}</span></span>`;
}

// Clics sur les touches A, B, C, D
playerButtons.forEach((btn, index) => {
  btn.addEventListener('click', () => {
    window.soundManager.playLock();

    // Verrouillage immédiat pour éviter le double-envoi
    hasAnsweredThisQuestion = true;
    closeJokerConfirm();
    playerButtons.forEach(b => b.disabled = true);
    btn.classList.add('pressed');

    socket.emit('player:submit_answer', {
      pin: myRoomPin,
      answerIndex: index
    });

    // Passer à l'écran d'attente, avec la touche choisie enfoncée
    showAnsweredKey(btn);
    switchView('answered');
  });
});

socket.on('player:answer_acknowledged', () => {
  const statusMsg = document.getElementById('answered-status-msg');
  if (statusMsg) {
    statusMsg.textContent = 'Réponse transmise au serveur... En attente de la clôture du round.';
  }
});

// 4. Résultat individuel du round
socket.on('player:round_result', (result) => {
  document.body.classList.remove('infected');
  switchView('result');

  myScore = result.currentScore;
  myStreak = result.streak;
  if (typeof result.energy === 'number') {
    myEnergy = result.energy;
    updateEnergyDisplay();
  }

  if (result.isCorrect) {
    feedbackBox.className = 'feedback-screen feedback-correct';
    feedbackIcon.innerHTML = icon('check', 40);
    feedbackTitle.textContent = 'Bonne réponse';
        // Les points gagnés comptent devant les yeux du joueur
    if (window.fx) {
      window.fx.countUp(feedbackPoints, 0, result.pointsGained, { prefix: '+', suffix: ' pts', duration: 1000 });
    } else {
      feedbackPoints.textContent = `+${result.pointsGained} pts`;
    }
    window.soundManager.playCorrect();
  } else {
    feedbackBox.className = 'feedback-screen feedback-wrong';
    feedbackIcon.innerHTML = icon('x', 40);
    feedbackTitle.textContent = result.hasAnswered ? 'Mauvaise réponse' : 'Temps écoulé';
        feedbackPoints.textContent = `+0 pt`;
    window.soundManager.playWrong();
  }

  if (feedbackRank) {
    feedbackRank.textContent = `Tu es actuellement #${result.rank} au classement`;
  }

  // Affichage de la solution validée et de l'explication technique
  if (playerCorrectAnswerText) {
    const text = result.correctAnswerText || '';
    if (result.type === 'command') {
      playerCorrectAnswerText.textContent = `$ ${text}`;
    } else {
      const letter = result.correctOptionLetter || ['A', 'B', 'C', 'D'][result.correctIndex || 0];
      playerCorrectAnswerText.textContent = `[${letter}] ${text}`;
    }
  }

  if (playerExplanationText) {
    playerExplanationText.innerHTML = result.explanation
      ? `<span class="explanation-label">${icon('lightbulb')} Pourquoi ?</span> ${formatExplanationHtml(result.explanation)}`
      : 'Validation terminée par le moteur DevArena.';
  }

  // Top 5 de l'arène : la ligne du joueur est mise en évidence
  const top5List = document.getElementById('player-top5-list');
  if (top5List && Array.isArray(result.topFive)) {
    top5List.innerHTML = result.topFive.map(p => {
      const isMe = p.nickname === myNickname;
      return `
      <div class="leaderboard-item leaderboard-compact${isMe ? ' is-me' : ''}">
        <div class="player-info">
          <span class="rank-badge top-${p.rank}">${p.rank}</span>
          ${avatarMarkup(p.avatarIndex, p.nickname)}
          <span class="player-name">${escapeHtmlCommon(p.nickname)}${isMe ? ' <small class="me-tag">toi</small>' : ''}</span>
        </div>
        <span class="player-score">${p.score} pts</span>
      </div>`;
    }).join('');
    if (window.fx) window.fx.staggerList(top5List, 70);
  }
});

// 5. Fin de la partie
socket.on('game:game_over', ({ fullRanking }) => {
  clearSession();
  switchView('gameOver');

  const me = fullRanking.find(p => p.id === socket.id);
  if (me) {
    if (finalRankBadge) {
      finalRankBadge.className = `podium-cap final-cap podium-cap-${Math.min(me.rank, 4)}`;
      finalRankBadge.innerHTML = `<span class="podium-face">${me.rank}</span>`;
    }
    if (finalScoreBadge) finalScoreBadge.textContent = `${me.score} pts (${me.accuracy}% de réussite)`;
    // Pluie de confettis pour le champion de l'arène
    if (me.rank === 1 && me.score > 0 && window.fx) {
      window.fx.confetti({ durationMs: 4000 });
    }
  }

  window.soundManager.stopMusic();
  window.soundManager.playVictory();

  // Le récapitulatif arrive juste après (player:game_recap) : on part d'un bloc vide
  const recap = document.getElementById('player-recap');
  if (recap) recap.style.display = 'none';
});

// Récapitulatif de fin de partie : les questions ratées, à relire à froid
socket.on('player:game_recap', ({ totalQuestions, mistakes }) => {
  const recap = document.getElementById('player-recap');
  const list = document.getElementById('player-recap-list');
  const intro = document.getElementById('player-recap-intro');
  const count = document.getElementById('player-recap-count');
  if (!recap || !list || !intro || !Array.isArray(mistakes)) return;

  if (mistakes.length === 0) {
    count.textContent = 'Sans faute';
    intro.textContent = `Sans faute sur ${totalQuestions} question${totalQuestions > 1 ? 's' : ''} : rien à revoir.`;
    list.innerHTML = '';
  } else {
    count.textContent = `${mistakes.length} à revoir`;
    intro.textContent = `${mistakes.length} question${mistakes.length > 1 ? 's' : ''} sur ${totalQuestions} t'${mistakes.length > 1 ? 'ont' : 'a'} échappé. Relis la bonne réponse et le pourquoi : c'est là qu'on apprend.`;
    list.innerHTML = mistakes.map(m => `
      <div class="recap-item">
        <div class="recap-meta">
          <span class="recap-qnum">Q${m.questionNumber}</span>
          <span class="badge badge-${escapeHtmlCommon((m.category || '').toLowerCase())}">${escapeHtmlCommon(m.category)}</span>
          ${m.difficulty ? `<span class="badge badge-devops">${escapeHtmlCommon(m.difficulty)}</span>` : ''}
        </div>
        <div class="recap-question">${formatInlineCode(m.question)}</div>
        ${m.codeSnippet ? `<pre class="recap-code">${escapeHtmlCommon(m.codeSnippet)}</pre>` : ''}
        <div class="recap-answer recap-wrong">${m.yourAnswer !== null ? `${icon('x')} ${m.type === 'command' ? 'Ta commande' : 'Ta réponse'} : ${escapeHtmlCommon(m.yourAnswer)}` : (m.type === 'command' ? 'Pas de commande validée' : 'Pas de réponse à temps')}</div>
        <div class="recap-answer recap-right">${icon('check')} ${m.type === 'command' ? 'Commande attendue' : 'Bonne réponse'} : ${escapeHtmlCommon(m.correctAnswer)}</div>
        ${m.explanation ? `<div class="recap-explanation">${formatExplanationHtml(m.explanation)}</div>` : ''}
        <div class="recap-links">${lessonLinkHtml(m.lesson)}${Number.isInteger(m.labId) ? `<a class="recap-lab-link" href="labs.html?lab=${m.labId}">${icon('square-terminal')} Refaire ce lab</a>` : ''}</div>
      </div>`).join('');
  }

  // Les questions ratées rejoignent le mode révision (« à revoir » sur cet appareil)
  const missedIds = mistakes.map(m => m.questionId).filter(Number.isInteger);
  if (missedIds.length > 0 && typeof markQuestionsForReview === 'function') {
    markQuestionsForReview(missedIds);
  }
  const revisionLink = document.getElementById('player-recap-revision-link');
  if (revisionLink) revisionLink.style.display = missedIds.length > 0 ? '' : 'none';

  recap.style.display = 'block';
  if (window.fx) window.fx.staggerList(list, 60);
});

// L'hôte a arrêté la partie : retour à la salle d'attente, compteurs remis à zéro
socket.on('game:aborted', ({ message }) => {
  myScore = 0;
  myStreak = 0;
  myEnergy = 0;
  hasAnsweredThisQuestion = false;
  jokersUsedLocal = { defensive: false, offensive: false };
  activeJokerBadges = {};
  closeJokerConfirm();
  updateEnergyDisplay();
  if (playerHeaderScore) playerHeaderScore.textContent = '0 pts';
  if (playerHeaderStreak) playerHeaderStreak.textContent = '';
  const answeredTimer = document.getElementById('answered-timer');
  if (answeredTimer) answeredTimer.style.display = 'none';

  const waitingText = document.getElementById('waiting-status-text');
  if (waitingText) {
    waitingText.textContent = 'Partie arrêtée par le maître du jeu. En attente d\'un nouveau lancement...';
  }
  switchView('waiting');
  showBanner(message || 'Le maître du jeu a arrêté la partie.', true);
  window.soundManager.playWrong();
});

// L'hôte s'est déconnecté temporairement (période de grâce) : on prévient sans bloquer
socket.on('game:host_paused', ({ message }) => {
  showBanner(message || 'Le maître du jeu se reconnecte...');
});

// L'hôte est revenu
socket.on('game:host_resumed', () => {
  showBanner('Le maître du jeu est de retour', true);
});

// Déconnexion définitive de l'hôte (grâce écoulée)
socket.on('game:host_disconnected', ({ message }) => {
  clearSession();
  alert(message);
  window.location.reload();
});
