// ==========================================================================
// DEVARENA - HOST CONTROLLER (Écran Maître du Jeu)
// ==========================================================================

const socket = io();

// Éléments du DOM
const views = {
  lobby: document.getElementById('view-lobby'),
  countdown: document.getElementById('view-countdown'),
  question: document.getElementById('view-question'),
  result: document.getElementById('view-result'),
  podium: document.getElementById('view-podium')
};

const pinDisplay = document.getElementById('room-pin-display');
const playerCountBadge = document.getElementById('player-count-badge');
const playerGrid = document.getElementById('player-lobby-grid');
const startBtn = document.getElementById('btn-start-game');
const inviteUrlText = document.getElementById('invite-url');
const lobbyEmpty = document.getElementById('lobby-empty');
const answerDeck = document.getElementById('answer-deck');
const hostAnswerGrid = document.getElementById('host-answer-grid');
const hostCommandBanner = document.getElementById('host-command-banner');
const hostCommandHint = document.getElementById('host-command-hint');
let hostCommandHintText = ''; // indice de la manche commande en cours, affiché à mi-temps

// Question View elements
const qCategoryBadge = document.getElementById('q-category-badge');
const qDifficultyBadge = document.getElementById('q-difficulty-badge');
const qProgressText = document.getElementById('q-progress-text');
const qText = document.getElementById('q-text');
const qCodeBox = document.getElementById('q-code-box');
const qAnswerA = document.getElementById('host-ans-a');
const qAnswerB = document.getElementById('host-ans-b');
const qAnswerC = document.getElementById('host-ans-c');
const qAnswerD = document.getElementById('host-ans-d');
const hostAnswerButtons = [qAnswerA, qAnswerB, qAnswerC, qAnswerD];

const answeredCounter = document.getElementById('answered-counter-text');
const timerText = document.getElementById('host-timer-text');
const timerCircle = document.getElementById('host-timer-progress');
const circumference = 2 * Math.PI * 28; // r=28 => ~175.92

// Result View elements
const resQuestion = document.getElementById('result-question');
const resVotes = document.getElementById('result-votes');
const resExplanation = document.getElementById('result-explanation');
const resLeaderboardList = document.getElementById('result-leaderboard-list');
const btnNextQuestion = document.getElementById('btn-next-question');

// Podium View elements
const podiumContainer = document.getElementById('podium-steps-container');
const finalLeaderboardList = document.getElementById('final-leaderboard-list');
const btnRestart = document.getElementById('btn-restart-game');

let currentRoomPin = null;
let currentMaxTime = 20;

// --- Animations ---
// Le grand écran anime par défaut (mouvements courts qui montrent qui arrive, répond,
// monte ou descend). Bouton « Animations » dans l'en-tête pour tout couper.
const MOTION_KEY = 'devarena_host_motion';
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
let motionOn = true;
try { motionOn = localStorage.getItem(MOTION_KEY) !== 'off'; } catch (e) { /* stockage indisponible */ }

function applyMotion() {
  window.fx.setMotion(motionOn);
  const btn = document.getElementById('motion-toggle-btn');
  if (!btn) return;
  btn.innerHTML = `${icon('activity')} Animations ${motionOn ? 'activées' : 'coupées'}`;
  btn.setAttribute('aria-pressed', String(motionOn));
}
applyMotion();
document.getElementById('motion-toggle-btn')?.addEventListener('click', () => {
  motionOn = !motionOn;
  try { localStorage.setItem(MOTION_KEY, motionOn ? 'on' : 'off'); } catch (e) { /* ignore */ }
  applyMotion();
});

function animate(el, keyframes, options) {
  if (!motionOn || !el || !el.animate) return;
  el.animate(keyframes, { duration: 400, easing: EASE_OUT, fill: 'backwards', ...options });
}

// --- Touches des joueurs (salle d'attente et question en cours) ---
let roomPlayers = [];
let answeredNicknames = new Set();

function playerCapHtml(p) {
  const letter = (p.nickname.trim().charAt(0) || '?').toUpperCase();
  return `<span class="cap" style="--h: ${avatarHue(p.avatarIndex)}">${escapeHtml(letter)}</span><span class="cap-name">${escapeHtml(p.nickname)}</span>`;
}

// Met à jour une rangée sans la redessiner : seules les touches qui changent bougent
function renderCaps(container, players, onNew) {
  if (!container) return;
  const existing = new Map([...container.children].map(el => [el.dataset.nick, el]));
  players.forEach(p => {
    let el = existing.get(p.nickname);
    if (!el) {
      el = document.createElement('div');
      el.className = 'cap-slot';
      el.dataset.nick = p.nickname;
      el.innerHTML = playerCapHtml(p);
      container.appendChild(el);
      if (onNew) onNew(el);
    }
    existing.delete(p.nickname);
    el.classList.toggle('is-offline', p.connected === false);
  });
  existing.forEach(el => el.remove());
  container.classList.toggle('is-dense', players.length > 18);
}

function renderAnswerDeck() {
  renderCaps(answerDeck, roomPlayers);
  if (!answerDeck) return;
  [...answerDeck.children].forEach(el => {
    el.classList.toggle('is-answered', answeredNicknames.has(el.dataset.nick));
  });
}

const ARRIVE = [
  { transform: 'translateY(-28px)', opacity: 0 },
  { transform: 'translateY(6px)', opacity: 1, offset: 0.7 },
  { transform: 'none', opacity: 1 }
];

function renderPin(pin) {
  if (!pinDisplay) return;
  pinDisplay.innerHTML = String(pin).split('').map(d => `<span class="cap cap-ivory">${escapeHtml(d)}</span>`).join('');
  pinDisplay.setAttribute('aria-label', `Code PIN : ${String(pin).split('').join(' ')}`);
  [...pinDisplay.children].forEach((el, i) => animate(el, ARRIVE, { delay: i * 60, duration: 360 }));
}

function selectedRadio(name, fallback) {
  const checked = document.querySelector(`input[name="${name}"]:checked`);
  return checked ? checked.value : fallback;
}

// --- Filtres catégories & niveaux ---
const DIFFICULTY_ORDER = ['Débutant', 'Intermédiaire', 'Avancé', 'Expert'];
const categoryChipsContainer = document.getElementById('category-filter-chips');
const difficultyChipsContainer = document.getElementById('difficulty-filter-chips');
const filterCountDisplay = document.getElementById('filter-question-count');

let questionCatalog = {};            // { catégorie: { difficulté: nombre } }
let labCatalog = {};                 // idem pour les labs « tape la commande »
const selectedCategories = new Set();   // vide = toutes
const selectedDifficulties = new Set(); // vide = tous

// Nombre de questions correspondant aux filtres actuels
function countMatching(catalog) {
  let total = 0;
  Object.keys(catalog).forEach(cat => {
    if (selectedCategories.size > 0 && !selectedCategories.has(cat)) return;
    Object.keys(catalog[cat]).forEach(diff => {
      if (selectedDifficulties.size > 0 && !selectedDifficulties.has(diff)) return;
      total += catalog[cat][diff];
    });
  });
  return total;
}
function countMatchingQuestions() { return countMatching(questionCatalog); }

function updateFilterCount() {
  const total = countMatchingQuestions();
  if (filterCountDisplay) {
    filterCountDisplay.textContent = total === 0
      ? 'Aucune question avec ce filtre'
      : `${total} questions et ${countMatching(labCatalog)} labs disponibles`;
    filterCountDisplay.classList.toggle('is-empty', total === 0);
  }
  if (startBtn) {
    startBtn.disabled = total === 0;
  }
}

function setChip(chip, on) {
  chip.classList.toggle('active', on);
  chip.setAttribute('aria-pressed', String(on));
}

// Crée une puce cliquable. selectionSet vide = « Tout » actif.
function makeChip(label, count, selectionSet, allChipRef) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'filter-chip';
  chip.setAttribute('aria-pressed', 'false');
  chip.innerHTML = techLogoHtml(label) + escapeHtml(label);
  if (count !== null) chip.title = `${count} questions`;

  chip.addEventListener('click', () => {
    window.soundManager.playClick();
    if (selectionSet.has(label)) {
      selectionSet.delete(label);
    } else {
      selectionSet.add(label);
    }
    // Si tout est décoché, on revient au mode « Tout »
    setChip(chip, selectionSet.has(label));
    if (allChipRef) setChip(allChipRef, selectionSet.size === 0);
    updateFilterCount();
  });

  return chip;
}

function renderFilterChips() {
  if (!categoryChipsContainer || !difficultyChipsContainer) return;

  // --- Catégories ---
  categoryChipsContainer.innerHTML = '';
  const allCatChip = document.createElement('button');
  allCatChip.type = 'button';
  allCatChip.className = 'filter-chip';
  setChip(allCatChip, true);
  allCatChip.textContent = 'Toutes';
  allCatChip.addEventListener('click', () => {
    window.soundManager.playClick();
    selectedCategories.clear();
    categoryChipsContainer.querySelectorAll('.filter-chip').forEach(c => setChip(c, c === allCatChip));
    updateFilterCount();
  });
  categoryChipsContainer.appendChild(allCatChip);

  Object.keys(questionCatalog).sort((a, b) => a.localeCompare(b)).forEach(cat => {
    const count = Object.values(questionCatalog[cat]).reduce((s, n) => s + n, 0);
    categoryChipsContainer.appendChild(makeChip(cat, count, selectedCategories, allCatChip));
  });

  // --- Niveaux ---
  difficultyChipsContainer.innerHTML = '';
  const allDiffChip = document.createElement('button');
  allDiffChip.type = 'button';
  allDiffChip.className = 'filter-chip';
  setChip(allDiffChip, true);
  allDiffChip.textContent = 'Tous';
  allDiffChip.addEventListener('click', () => {
    window.soundManager.playClick();
    selectedDifficulties.clear();
    difficultyChipsContainer.querySelectorAll('.filter-chip').forEach(c => setChip(c, c === allDiffChip));
    updateFilterCount();
  });
  difficultyChipsContainer.appendChild(allDiffChip);

  const allDiffs = new Set();
  Object.values(questionCatalog).forEach(byDiff => Object.keys(byDiff).forEach(d => allDiffs.add(d)));
  DIFFICULTY_ORDER.filter(d => allDiffs.has(d)).forEach(diff => {
    let count = 0;
    Object.values(questionCatalog).forEach(byDiff => { count += byDiff[diff] || 0; });
    difficultyChipsContainer.appendChild(makeChip(diff, count, selectedDifficulties, allDiffChip));
  });

  updateFilterCount();
}

function switchView(viewName) {
  document.body.dataset.view = viewName;
  Object.keys(views).forEach(k => {
    if (views[k]) {
      views[k].style.display = (k === viewName) ? '' : 'none';
    }
  });
}

const hostErrorBanner = document.getElementById('host-error-banner');
const btnCopyInvite = document.getElementById('btn-copy-invite');

function showHostError(msg) {
  if (hostErrorBanner) {
    hostErrorBanner.textContent = msg;
    hostErrorBanner.style.display = 'block';
    setTimeout(() => {
      hostErrorBanner.style.display = 'none';
    }, 6000);
  } else {
    alert(msg);
  }
}

const customUrlInput = document.getElementById('custom-public-url');

// Récupérer l'URL de base d'invitation (Cloudflare ou Origin)
function getBaseInviteUrl() {
  const customUrl = customUrlInput ? customUrlInput.value.trim() : '';
  if (customUrl) {
    return customUrl.replace(/\/+$/, '');
  }
  return window.location.origin;
}

// Fonction de rendu dynamique du QR Code
function renderLobbyQrCode(pin) {
  if (!pin) return;
  const qrContainer = document.getElementById('lobby-qrcode');
  if (qrContainer && typeof window.QRCode !== 'undefined') {
    try {
      qrContainer.innerHTML = '';
      const baseUrl = getBaseInviteUrl();
      const inviteUrl = `${baseUrl}/player.html?pin=${pin}`;
      if (inviteUrlText) inviteUrlText.textContent = `${baseUrl.replace(/^https?:\/\//, '')}/player.html`;
      new window.QRCode(qrContainer, {
        text: inviteUrl,
        width: 176,
        height: 176,
        colorDark: '#090d13',
        colorLight: '#ffffff'
      });
    } catch (e) {
      console.error('[Host] Erreur génération QR Code :', e);
    }
  }
}

// Initialisation de l'input d'URL personnalisée (mémoire locale)
if (customUrlInput) {
  const savedUrl = localStorage.getItem('devarena_custom_url');
  if (savedUrl) {
    customUrlInput.value = savedUrl;
  }
  
  customUrlInput.addEventListener('input', () => {
    localStorage.setItem('devarena_custom_url', customUrlInput.value.trim());
    renderLobbyQrCode(currentRoomPin);
  });
}

// 1. Initialisation / reconnexion de la salle
// Le PIN et le jeton secret de l'hôte sont mémorisés dans sessionStorage : un
// rechargement de page (ou une micro-coupure réseau) reprend la salle plutôt que
// d'en créer une neuve. Le jeton prouve au serveur que c'est bien l'hôte (le PIN,
// lui, est connu de tous les joueurs).
const HOST_SESSION_KEY = 'devarena_host_session';
let currentHostToken = null;

function getSavedHostSession() {
  try { return JSON.parse(sessionStorage.getItem(HOST_SESSION_KEY) || 'null'); } catch (e) { return null; }
}
function saveHostSession(pin, hostToken) {
  try { sessionStorage.setItem(HOST_SESSION_KEY, JSON.stringify({ pin, hostToken })); } catch (e) { /* ignore */ }
}
function clearHostSession() {
  try { sessionStorage.removeItem(HOST_SESSION_KEY); } catch (e) { /* ignore */ }
}

// À chaque (re)connexion du socket : reprendre la salle en mémoire/session, sinon en créer une
socket.on('connect', () => {
  const saved = getSavedHostSession();
  const knownPin = currentRoomPin || (saved && saved.pin);
  const knownToken = currentHostToken || (saved && saved.hostToken);
  if (knownPin && knownToken) {
    console.log(`[Host] Tentative de reconnexion à la salle ${knownPin}...`);
    socket.emit('host:reconnect', { pin: knownPin, hostToken: knownToken });
  } else {
    socket.emit('host:create_room');
  }
});

// Échec de reconnexion (salle expirée) : on repart sur une salle neuve
socket.on('host:reconnect_failed', () => {
  console.log('[Host] Reconnexion impossible (salle expirée), création d\'une nouvelle salle.');
  clearHostSession();
  currentRoomPin = null;
  currentHostToken = null;
  socket.emit('host:create_room');
});

socket.on('host:room_created', ({ pin, hostToken, totalQuestionsAvailable, catalog, labCatalog: labCat }) => {
  currentRoomPin = pin;
  currentHostToken = hostToken;
  saveHostSession(pin, hostToken);
  renderPin(pin);
  console.log(`[Host] Salle prête avec le PIN ${pin} (${totalQuestionsAvailable} questions dispo)`);

  questionCatalog = catalog || {};
  labCatalog = labCat || {};
  renderFilterChips();

  renderLobbyQrCode(pin);
  switchView('lobby');
  // Ambiance arcade (démarre au 1er clic si l'autoplay est bloqué par le navigateur)
  window.soundManager.startMusic();
});

// Reconnexion réussie : rétablir le contexte. La vue précise (question/résultat/podium)
// est ensuite fixée par l'événement de jeu resynchronisé qui suit.
socket.on('host:reconnected', ({ pin, catalog, labCatalog: labCat, state }) => {
  currentRoomPin = pin;
  renderPin(pin);
  questionCatalog = catalog || {};
  labCatalog = labCat || {};
  renderFilterChips();
  renderLobbyQrCode(pin);
  console.log(`[Host] Reconnecté à la salle ${pin} (état: ${state})`);

  if (state !== 'GAME_OVER') {
    window.soundManager.startMusic();
  }
  if (state === 'LOBBY') {
    switchView('lobby');
  }
  // QUESTION / ROUND_RESULT / GAME_OVER : la vue est fixée par l'événement suivant
});

// Bouton copier le lien d'invitation direct
if (btnCopyInvite) {
  btnCopyInvite.addEventListener('click', () => {
    if (!currentRoomPin) return;
    const baseUrl = getBaseInviteUrl();
    const inviteUrl = `${baseUrl}/player.html?pin=${currentRoomPin}`;
    navigator.clipboard.writeText(inviteUrl).then(() => {
      btnCopyInvite.innerHTML = `${icon('check')} Lien copié`;
      window.soundManager.playClick();
      setTimeout(() => {
        btnCopyInvite.innerHTML = `${icon('copy')} Copier le lien d'invitation`;
      }, 2500);
    }).catch(() => {
      prompt('Copiez ce lien à partager aux joueurs :', inviteUrl);
    });
  });
}

// 2. Mise à jour de la liste des joueurs dans le lobby
let connectedPlayersCount = 0;

socket.on('room:player_list_updated', ({ players, count, connectedCount }) => {
  const nbConnected = (typeof connectedCount === 'number') ? connectedCount : count;
  // Blip radar quand un joueur rejoint le lobby
  if (nbConnected > connectedPlayersCount) {
    window.soundManager.playJoin();
  }
  connectedPlayersCount = nbConnected;
  if (playerCountBadge) playerCountBadge.textContent = `${nbConnected} joueur${nbConnected > 1 ? 's' : ''}`;

  roomPlayers = players;
  renderCaps(playerGrid, players, el => animate(el, ARRIVE));
  if (lobbyEmpty) lobbyEmpty.style.display = players.length === 0 ? '' : 'none';
  renderAnswerDeck();
});

// Gestion des messages d'erreurs du serveur
socket.on('error_message', ({ message }) => {
  showHostError(message);
  window.soundManager.playWrong();
  if (startBtn) {
    startBtn.disabled = false;
    startBtn.textContent = 'Lancer la partie';
  }
});

// 3. Déclenchement du démarrage
if (startBtn) {
  startBtn.addEventListener('click', () => {
    window.soundManager.playClick();

    if (connectedPlayersCount === 0) {
      showHostError(`Aucun joueur n'a encore rejoint le salon. Connecte-toi depuis un autre onglet ou smartphone sur /player.html avec le PIN ${currentRoomPin || '---'}.`);
      window.soundManager.playWrong();
      return;
    }

    startBtn.disabled = true;
    startBtn.textContent = 'Lancement...';

    socket.emit('host:start_game', {
      pin: currentRoomPin,
      questionCount: selectedRadio('question-count', 30),
      commandCount: selectedRadio('command-count', 0),
      shuffle: true,
      categories: [...selectedCategories],
      difficulties: [...selectedDifficulties]
    });
  });
}

// Compte à rebours avant le jeu
socket.on('game:starting', ({ totalQuestions, countdown }) => {
  switchView('countdown');
  const countDisplay = document.getElementById('starting-countdown-number');
  let currentSec = countdown;
  const PRESS = [{ transform: 'none' }, { transform: 'translateY(14px)', offset: 0.3 }, { transform: 'none' }];
  if (countDisplay) countDisplay.textContent = currentSec;
  animate(countDisplay, PRESS);

  const interval = setInterval(() => {
    currentSec--;
    if (currentSec > 0) {
      if (countDisplay) countDisplay.textContent = currentSec;
      animate(countDisplay, PRESS);
      window.soundManager.playTick();
    } else {
      clearInterval(interval);
    }
  }, 1000);
});

// 4. Début d'une question
socket.on('game:question_started', (q) => {
  switchView('question');
  currentMaxTime = q.timeLimit || 20;

  // Réinitialiser le fil d'événements jokers
  if (jokerEventFeed) {
    jokerEventFeed.innerHTML = '';
    jokerEventFeed.style.display = 'none';
  }

  // Toutes les touches des joueurs se relèvent
  answeredNicknames = new Set();
  renderAnswerDeck();

  // Metas
  if (qProgressText) qProgressText.textContent = `Question ${q.questionNumber} / ${q.totalQuestions}`;
  if (qCategoryBadge) {
    qCategoryBadge.textContent = q.category;
    qCategoryBadge.className = `badge badge-${q.category.toLowerCase()}`;
  }
  if (qDifficultyBadge) qDifficultyBadge.textContent = q.difficulty;
  // Effet machine à écrire sur l'énoncé (sauté en cas de reconnexion en cours de question)
  if (qText) {
    if (window.fx && typeof q.remainingSec !== 'number') {
      window.fx.typewriter(qText, q.question.replace(/`/g, ''), 700, () => { qText.innerHTML = formatInlineCode(q.question); });
    } else {
      qText.innerHTML = formatInlineCode(q.question);
    }
  }

  // Snippet de code
  if (qCodeBox) {
    if (q.codeSnippet) {
      qCodeBox.style.display = 'block';
      qCodeBox.textContent = q.codeSnippet;
    } else {
      qCodeBox.style.display = 'none';
    }
  }

  // Manche commande : pas d'options, la mission se joue au téléphone
  const isCommand = q.type === 'command';
  if (hostAnswerGrid) hostAnswerGrid.style.display = isCommand ? 'none' : '';
  if (hostCommandBanner) hostCommandBanner.style.display = isCommand ? '' : 'none';
  if (hostCommandHint) hostCommandHint.textContent = '';
  hostCommandHintText = isCommand ? (q.hint || '') : '';

  // Options
  (q.options || []).forEach((optText, idx) => {
    const textSpan = hostAnswerButtons[idx].querySelector('.key-text');
    if (textSpan) textSpan.textContent = optText;
  });

  // Timer UI (en cas de reconnexion, repartir du temps restant réel)
  const startingSec = (typeof q.remainingSec === 'number') ? q.remainingSec : currentMaxTime;
  if (timerCircle) {
    timerCircle.style.strokeDasharray = circumference;
    timerCircle.style.strokeDashoffset = circumference - (startingSec / currentMaxTime) * circumference;
    timerCircle.classList.remove('warning', 'danger');
  }
  if (timerText) {
    timerText.textContent = startingSec;
    timerText.classList.remove('danger');
  }

  window.soundManager.playTick();
});

// Ticks de chronomètre
socket.on('game:timer_tick', ({ remainingSec }) => {
  if (hostCommandHintText && hostCommandHint && remainingSec <= currentMaxTime / 2) {
    hostCommandHint.innerHTML = `${icon('lightbulb')} ${escapeHtml(hostCommandHintText)}`;
  }
  if (timerText) {
    timerText.textContent = remainingSec;
    timerText.classList.toggle('danger', remainingSec <= 5);
  }
  if (timerCircle) {
    const offset = circumference - (remainingSec / currentMaxTime) * circumference;
    timerCircle.style.strokeDashoffset = offset;

    if (remainingSec <= 5) {
      timerCircle.classList.add('danger');
      timerCircle.classList.remove('warning');
      // Tick qui monte en fréquence : la tension grimpe à chaque seconde
      window.soundManager.playTick(remainingSec);
    } else if (remainingSec <= 10) {
      timerCircle.classList.add('warning');
    }
  }
});

// Compteur de réponses reçues
socket.on('host:player_answered_count', ({ answeredCount, totalPlayers, answeredNicknames: nicknames }) => {
  if (answeredCounter) {
    answeredCounter.textContent = `${answeredCount} / ${totalPlayers} réponses`;
  }
  if (Array.isArray(nicknames)) {
    if (nicknames.length > answeredNicknames.size) window.soundManager.playClick();
    answeredNicknames = new Set(nicknames);
    renderAnswerDeck();
  }
});

// Fil d'événements jokers pendant la question
const jokerEventFeed = document.getElementById('joker-event-feed');

socket.on('host:joker_event', ({ from, icon: jokerIcon, jokerName, target, reflected }) => {
  if (!jokerEventFeed) return;
  jokerEventFeed.style.display = 'flex';
  const line = document.createElement('div');
  line.innerHTML = `${icon(jokerIcon || 'swords')} <span>${escapeHtml(from)} lance ${escapeHtml(jokerName)}${target ? ` sur ${escapeHtml(target)}` : ''}${reflected ? ' (renvoyé par git revert)' : ''}</span>`;
  jokerEventFeed.appendChild(line);
  // Les 2 derniers événements suffisent : le fil ne doit pas pousser les réponses
  while (jokerEventFeed.children.length > 2) jokerEventFeed.firstChild.remove();
  animate(line, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 250 });
  window.soundManager.playTick();
});

// 5. Fin du round & Révélation
const LETTERS = ['A', 'B', 'C', 'D'];

// Répartition des votes : la bonne réponse garde sa touche en couleur et prend une
// barre verte, les autres s'éteignent
function renderVotes({ options, optionStats, correctIndex, fullLeaderboard }) {
  const votes = optionStats || [0, 0, 0, 0];
  const total = Math.max(1, votes.reduce((a, b) => a + b, 0));
  const silent = Math.max(0, (fullLeaderboard || []).length - votes.reduce((a, b) => a + b, 0));
  resVotes.innerHTML = (options || []).map((text, i) => `
    <div class="vote key-${LETTERS[i].toLowerCase()}${i === correctIndex ? ' is-correct' : ''}">
      <span class="key-badge">${LETTERS[i]}</span>
      <div class="vote-body">
        <div class="vote-text">${escapeHtml(text)}${i === correctIndex ? `&nbsp;<span class="vote-check">${icon('check', 20)}<span class="sr-only">Bonne réponse</span></span>` : ''}</div>
        <div class="vote-track"><div class="vote-bar" style="transform: scaleX(${votes[i] / total})"></div></div>
      </div>
      <span class="vote-count" title="${votes[i]} vote${votes[i] > 1 ? 's' : ''}">${votes[i]}</span>
    </div>`).join('') + (silent > 0 ? `<p class="votes-silent">${silent} joueur${silent > 1 ? 's' : ''} sans réponse</p>` : '');
  resVotes.querySelectorAll('.vote-bar').forEach((bar, i) => {
    animate(bar, [{ transform: 'scaleX(0)' }, { transform: `scaleX(${votes[i] / total})` }], { duration: 700, delay: 150 });
  });
}

function renderCommandResult({ correctAnswerText, solvedCount, fullLeaderboard }) {
  const total = (fullLeaderboard || []).length;
  resVotes.innerHTML = `
    <div class="command-answer">
      <span class="command-answer-label">Commande attendue</span>
      <code><span class="command-prompt">$</span> ${escapeHtml(correctAnswerText || '')}</code>
      <span class="command-answer-count">${solvedCount ? `${solvedCount} joueur${solvedCount > 1 ? 's' : ''} sur ${total} l'${solvedCount > 1 ? 'ont' : 'a'} trouvée` : "Personne ne l'a trouvée"}</span>
    </div>`;
}

function rankMoveHtml(p) {
  const delta = p.previousRank ? p.previousRank - p.rank : 0;
  if (delta === 0) return '<span class="rank-move"></span>';
  const up = delta > 0;
  return `<span class="rank-move ${up ? 'is-up' : 'is-down'}">${icon(up ? 'chevron-up' : 'chevron-down', 18)}${Math.abs(delta)}<span class="sr-only"> place${Math.abs(delta) > 1 ? 's' : ''} ${up ? 'gagnée' : 'perdue'}${Math.abs(delta) > 1 ? 's' : ''}</span></span>`;
}

function renderRanking(leaderboard) {
  resLeaderboardList.innerHTML = leaderboard.map(p => `
    <div class="rank-row">
      <span class="rank-badge top-${p.rank}">${p.rank}</span>
      ${avatarMarkup(p.avatarIndex, p.nickname)}
      <span class="player-name">${escapeHtml(p.nickname)}</span>
      ${p.streak > 1 ? `<span class="streak" title="${p.streak} bonnes réponses de suite">${icon('flame', 16)} ${p.streak}</span>` : ''}
      ${rankMoveHtml(p)}
      <span class="points-gain">${p.lastPoints > 0 ? `+${p.lastPoints}` : ''}</span>
      <span class="player-score">${p.score}</span>
    </div>`).join('');

  const rows = [...resLeaderboardList.children];
  const step = rows.length > 1 ? rows[1].offsetTop - rows[0].offsetTop : 64;
  leaderboard.forEach((p, i) => {
    // Chaque ligne part de son ancienne place et glisse vers la nouvelle
    const from = p.previousRank ? Math.min(p.previousRank, 6) - 1 : i;
    animate(rows[i], [
      { transform: `translateY(${(from - i) * step}px)`, opacity: from > 4 ? 0 : 1 },
      { transform: 'none', opacity: 1 }
    ], { duration: 700, delay: 900 });
    if (p.lastPoints > 0) {
      window.fx.countUp(rows[i].querySelector('.player-score'), p.score - p.lastPoints, p.score, { duration: 800 });
    }
  });
}

socket.on('game:round_ended', (round) => {
  const { type, question, explanation, leaderboard, isLastQuestion } = round;
  switchView('result');

  if (resQuestion) resQuestion.innerHTML = formatInlineCode(question);
  if (resVotes) (type === 'command' ? renderCommandResult : renderVotes)(round);
  if (resExplanation) {
    resExplanation.innerHTML = explanation
      ? `<div class="explanation-text explanation-host">${formatExplanationHtml(explanation)}</div>` : '';
  }
  if (resLeaderboardList) renderRanking(leaderboard);

  // Bouton suivant
  if (btnNextQuestion) {
    btnNextQuestion.textContent = isLastQuestion ? 'Voir le podium final' : 'Question suivante';
  }

  // Roulement de tambour puis accord de révélation
  window.soundManager.playReveal();
  setTimeout(() => window.soundManager.playCorrect(), 700);
});

if (btnNextQuestion) {
  btnNextQuestion.addEventListener('click', () => {
    window.soundManager.playClick();
    socket.emit('host:next_question', { pin: currentRoomPin });
  });
}

// --- Arrêt de la partie (mauvais filtre, faux départ...) ---
// Confirmation à 2 clics : le 1er arme le bouton en rouge, le 2e envoie l'arrêt.
function setupAbortButton(btn) {
  if (!btn) return;
  const originalText = btn.textContent;
  btn.addEventListener('click', () => {
    if (!btn.dataset.armed) {
      window.soundManager.playClick();
      btn.dataset.armed = '1';
      btn.textContent = 'Confirmer l\'arrêt ?';
      btn.classList.add('is-armed');
      setTimeout(() => {
        btn.dataset.armed = '';
        btn.textContent = originalText;
        btn.classList.remove('is-armed');
      }, 3000);
      return;
    }
    btn.dataset.armed = '';
    btn.textContent = originalText;
    btn.classList.remove('is-armed');
    socket.emit('host:abort_game', { pin: currentRoomPin });
  });
}
setupAbortButton(document.getElementById('btn-abort-question'));
setupAbortButton(document.getElementById('btn-abort-result'));

// Retour au lobby après un arrêt : PIN et joueurs conservés, prêt à relancer
socket.on('game:aborted', () => {
  if (startBtn) {
    startBtn.disabled = false;
    startBtn.textContent = 'Lancer la partie';
  }
  updateFilterCount();
  switchView('lobby');
  window.soundManager.playWrong();
});

// 6. Fin du Jeu & Podium
socket.on('game:game_over', ({ podium, fullRanking }) => {
  switchView('podium');

  if (podiumContainer) {
    // Ordre à l'écran : 2e, 1er, 3e. Révélation : 3e, 2e, puis 1er.
    podiumContainer.innerHTML = [podium[1], podium[0], podium[2]].filter(Boolean).map(p => `
      <div class="podium-step" data-rank="${p.rank}">
        ${avatarMarkup(p.avatarIndex, p.nickname, true)}
        <div class="podium-name">${escapeHtml(p.nickname)}</div>
        <div class="podium-score">${p.score} pts</div>
        <div class="podium-cap podium-cap-${p.rank}"><span class="podium-face">${p.rank}</span></div>
      </div>`).join('');
    const REVEAL_DELAY = { 3: 300, 2: 1200, 1: 2300 };
    podiumContainer.querySelectorAll('.podium-step').forEach(step => {
      animate(step, [
        { transform: 'translateY(140px)', opacity: 0 },
        { transform: 'none', opacity: 1 }
      ], { duration: 700, delay: REVEAL_DELAY[step.dataset.rank] });
    });
  }

  // Confettis quand la 1re place se dévoile
  setTimeout(() => window.fx.confetti({ durationMs: 4500 }), motionOn ? 2600 : 0);

  // Tableau complet des scores
  if (finalLeaderboardList) {
    finalLeaderboardList.innerHTML = fullRanking.map(p => `
      <div class="leaderboard-item">
        <div class="player-info">
          <span class="rank-badge top-${p.rank}">${p.rank}</span>
          ${avatarMarkup(p.avatarIndex, p.nickname)}
          <span class="player-name">${escapeHtml(p.nickname)}</span>
        </div>
        <div style="text-align: right;">
          <span class="player-score">${p.score} pts</span>
          <div style="font-size: 0.75rem; color: var(--text-muted);">${p.totalCorrect}/${p.totalQuestions} (${p.accuracy}%)</div>
        </div>
      </div>
    `).join('');
      }

  window.soundManager.stopMusic();
  window.soundManager.playVictory();

  // Charger le Hall of Fame all-time (la partie vient d'être enregistrée en base)
  loadHostHallOfFame();
});

async function loadHostHallOfFame() {
  const container = document.getElementById('host-hall-of-fame');
  const list = document.getElementById('host-hall-of-fame-list');
  if (!container || !list) return;
  try {
    const res = await fetch('/api/scores/top?limit=10');
    if (!res.ok) return;
    const { topScores } = await res.json();
    if (!Array.isArray(topScores) || topScores.length === 0) return;

    list.innerHTML = topScores.map((s, idx) => `
      <div class="leaderboard-item">
        <div class="player-info">
          <span class="rank-badge top-${idx + 1}">${idx + 1}</span>
          <span class="player-name">${escapeHtml(s.nickname)}</span>
        </div>
        <div style="text-align: right;">
          <span class="player-score">${s.score} pts</span>
          <div style="font-size: 0.72rem; color: var(--text-muted);">${s.total_correct}/${s.total_questions} bonnes${formatGameDate(s.played_at) ? ' · ' + formatGameDate(s.played_at) : ''}</div>
        </div>
      </div>
    `).join('');
    container.style.display = 'block';
  } catch (e) {
    /* base indisponible : section masquée */
  }
}

if (btnRestart) {
  btnRestart.addEventListener('click', () => {
    // Nouvelle arène : on oublie le PIN pour forcer la création d'une salle neuve
    clearHostSession();
    currentRoomPin = null;
    currentHostToken = null;
    window.location.reload();
  });
}

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
}
