// Test de sécurité du temps réel : rôle d'hôte protégé par jeton, reprise de
// place joueur protégée par jeton, lancement unique, messages mal formés sans
// plantage, réponses et jokers validés, limites (joueurs, salles, débit).
const { io: Client } = require('socket.io-client');

process.env.PORT = 3093;
process.env.MAX_PLAYERS_PER_ROOM = '4';
process.env.MAX_ROOMS = '6';
process.env.SOCKET_MAX_EVENTS_PER_SEC = '10';
require('./server.js');
const SERVER_URL = 'http://localhost:3093';

console.log('=== [DEVARENA TEST DE SÉCURITÉ TEMPS RÉEL] ===\n');

const watchdog = setTimeout(() => {
  console.error('❌ TIMEOUT : le scénario de sécurité ne s\'est pas terminé en 60s.');
  process.exit(1);
}, 60000);

const sockets = [];

// Attend un événement ; null si rien n'arrive avant le délai
function waitFor(socket, event, ms = 3000) {
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      resolve(null);
    }, ms);
    function handler(data) {
      clearTimeout(timer);
      resolve(data === undefined ? true : data);
    }
    socket.once(event, handler);
  });
}

async function connect() {
  const s = Client(SERVER_URL, { reconnection: false });
  sockets.push(s);
  await waitFor(s, 'connect');
  return s;
}

async function createRoom() {
  const host = await connect();
  host.emit('host:create_room');
  const created = await waitFor(host, 'host:room_created');
  if (!created) throw new Error('Création de salle impossible.');
  return { host, pin: created.pin, hostToken: created.hostToken };
}

async function join(pin, nickname, rejoinToken) {
  const s = await connect();
  const errorP = waitFor(s, 'player:join_error');
  const successP = waitFor(s, 'player:join_success');
  s.emit('player:join_room', { pin, nickname, rejoinToken });
  const result = await Promise.race([errorP, successP]);
  return { socket: s, result, ok: !!(result && result.player) };
}

async function health() {
  return fetch(`${SERVER_URL}/health`).then(r => r.json());
}

const pause = ms => new Promise(r => setTimeout(r, ms));

async function run() {
  await pause(800);
  const bank = require('./questions.json');

  // --- 1. Un joueur ne peut pas prendre le rôle d'hôte ---
  const { host, pin } = await createRoom();
  const alice = await join(pin, 'Alice');
  const mallory = await join(pin, 'Mallory');
  if (!alice.ok || !mallory.ok) throw new Error('Les joueurs n\'ont pas pu rejoindre.');
  if (alice.result.player.rejoinToken !== undefined) {
    throw new Error('Le jeton de reprise ne doit pas figurer dans les données du joueur (seulement à part).');
  }

  mallory.socket.emit('host:reconnect', { pin });
  if (!await waitFor(mallory.socket, 'host:reconnect_failed')) throw new Error('host:reconnect sans jeton accepté !');
  mallory.socket.emit('host:reconnect', { pin, hostToken: 'f'.repeat(32) });
  if (!await waitFor(mallory.socket, 'host:reconnect_failed')) throw new Error('host:reconnect avec un faux jeton accepté !');
  console.log('1. ✓ Reprise du rôle d\'hôte refusée sans le bon jeton');

  const startedByMallory = waitFor(alice.socket, 'game:starting', 1200);
  mallory.socket.emit('host:start_game', { pin, questionCount: 3, shuffle: false });
  if (await startedByMallory) throw new Error('Un joueur a pu lancer la partie à la place de l\'hôte !');
  console.log('2. ✓ Un joueur ne peut pas lancer la partie');

  // --- 2. Double lancement : la question 1 n'est pas sautée ---
  const seen = [];
  alice.socket.on('game:question_started', q => seen.push(q.questionNumber));
  host.emit('host:start_game', { pin, questionCount: 3, shuffle: false });
  host.emit('host:start_game', { pin, questionCount: 3, shuffle: false });
  await pause(4500);
  if (seen.length !== 1 || seen[0] !== 1) {
    throw new Error(`Double lancement : questions reçues ${JSON.stringify(seen)} au lieu de [1].`);
  }
  console.log('3. ✓ Double lancement ignoré : seule la question 1 est envoyée');

  // Un joueur ne pilote ni la suite ni l'arrêt
  const abortedByMallory = waitFor(alice.socket, 'game:aborted', 800);
  mallory.socket.emit('host:abort_game', { pin });
  if (await abortedByMallory) throw new Error('Un joueur a pu arrêter la partie !');
  console.log('4. ✓ Un joueur ne peut pas arrêter la partie');

  // --- 3. Réponses et jokers validés ---
  for (const bad of ['0', 7, -1, 1.5, null]) {
    mallory.socket.emit('player:submit_answer', { pin, answerIndex: bad });
  }
  if (await waitFor(mallory.socket, 'player:answer_acknowledged', 800)) {
    throw new Error('Une réponse hors de A-D a été acceptée !');
  }
  mallory.socket.emit('player:use_joker', { pin, jokerId: '__proto__' });
  const protoError = await waitFor(mallory.socket, 'joker:error', 1000);
  if (!protoError || !/inconnu/i.test(protoError.message)) throw new Error('Le joker __proto__ n\'a pas été refusé !');
  mallory.socket.emit('player:submit_answer', { pin, answerIndex: (bank[0].correctIndex + 1) % 4 });
  if (!await waitFor(mallory.socket, 'player:answer_acknowledged')) throw new Error('Une réponse valide a été ignorée !');
  console.log('5. ✓ Réponses hors A-D et joker « __proto__ » refusés, réponse valide acceptée');

  // --- 4. Messages mal formés : le serveur ne tombe pas ---
  const junk = await connect();
  junk.emit('player:join_room');
  junk.emit('player:join_room', null);
  junk.emit('player:join_room', { pin: 123456, nickname: 42 });
  junk.emit('host:start_game', { pin, categories: 'Docker', difficulties: 5 });
  junk.emit('host:next_question');
  junk.emit('player:use_joker', 'texte');
  junk.emit('host:reconnect', ['tableau']);
  await pause(600);
  const h = await health();
  if (h.status !== 'ok') throw new Error('Le serveur ne répond plus après des messages mal formés !');
  console.log('6. ✓ Messages vides ou mal formés : le serveur reste debout');

  // --- 5. Reprise d'une place joueur : jeton obligatoire ---
  const aliceToken = alice.result.rejoinToken;
  alice.socket.disconnect();
  await pause(400);
  const impostor = await join(pin, 'alice');
  if (impostor.ok) throw new Error('Quelqu\'un a repris la place d\'Alice avec son seul pseudo !');
  const impostorBadToken = await join(pin, 'Alice', 'a'.repeat(32));
  if (impostorBadToken.ok) throw new Error('Quelqu\'un a repris la place d\'Alice avec un faux jeton !');
  const alice2 = await join(pin, 'Alice', aliceToken);
  if (!alice2.ok || !alice2.result.resumed) throw new Error('Alice n\'a pas pu revenir avec son jeton.');
  console.log('7. ✓ Place d\'Alice protégée : refusée sans jeton, reprise avec le bon jeton');

  // Reprise alors que l'ancienne connexion est encore ouverte (réseau qui bascule)
  const kicked = waitFor(alice2.socket, 'disconnect');
  const alice3 = await join(pin, 'Alice', aliceToken);
  if (!alice3.ok || !alice3.result.resumed) throw new Error('Reprise refusée alors que l\'ancienne connexion était ouverte.');
  if (!await kicked) throw new Error('L\'ancienne connexion d\'Alice n\'a pas été coupée.');
  console.log('8. ✓ Reprise possible même si l\'ancienne connexion est encore ouverte (elle est coupée)');

  // --- 6. Limites ---
  const room2 = await createRoom();
  for (const nick of ['P1', 'P2', 'P3', 'P4']) {
    const p = await join(room2.pin, nick);
    if (!p.ok) throw new Error(`${nick} refusé alors que l'arène n'est pas pleine.`);
  }
  const fifth = await join(room2.pin, 'P5');
  if (fifth.ok || !/pleine/i.test(fifth.result && fifth.result.message)) throw new Error('5e joueur accepté malgré MAX_PLAYERS_PER_ROOM=4 !');
  console.log('9. ✓ Arène pleine : 5e joueur refusé (MAX_PLAYERS_PER_ROOM=4)');

  // Une connexion n'héberge qu'une salle à la fois
  const before = (await health()).activeRooms;
  room2.host.emit('host:create_room');
  await waitFor(room2.host, 'host:room_created');
  await pause(200);
  if ((await health()).activeRooms !== before) throw new Error('Un hôte a pu cumuler plusieurs salles !');
  console.log('10. ✓ Un hôte qui crée une nouvelle salle ferme l\'ancienne');

  // MAX_ROOMS=6 : 2 salles existent déjà
  let refused = false;
  for (let i = 0; i < 6; i++) {
    const s = await connect();
    s.emit('host:create_room');
    const err = waitFor(s, 'error_message', 1000);
    const ok = await waitFor(s, 'host:room_created', 1000);
    if (!ok && /satur/i.test(((await err) || {}).message || '')) { refused = true; break; }
  }
  if (!refused || (await health()).activeRooms !== 6) throw new Error('MAX_ROOMS non respecté !');
  console.log('11. ✓ Serveur plein : création refusée au-delà de MAX_ROOMS=6');

  // Débit : au-delà de 10 messages/s, les suivants sont ignorés
  const flooder = await connect();
  let replies = 0;
  flooder.on('player:join_error', () => replies++);
  for (let i = 0; i < 40; i++) flooder.emit('player:join_room', { pin: '000000', nickname: 'Flood' });
  await pause(800);
  if (replies > 10 || replies === 0) throw new Error(`Limite de débit non respectée : ${replies} réponses sur 40 messages.`);
  console.log(`12. ✓ Limite de débit : ${replies} messages traités sur 40 envoyés en rafale`);

  // En-têtes HTTP : pas d'iframe, pas de script étranger, pas de signature Express
  const page = await fetch(`${SERVER_URL}/admin.html`);
  const csp = page.headers.get('content-security-policy') || '';
  if (!/script-src 'self'(;|$)/.test(csp) || !csp.includes("frame-ancestors 'none'")) throw new Error(`CSP absente ou trop permissive : ${csp}`);
  if (page.headers.get('x-frame-options') !== 'DENY' || page.headers.get('x-content-type-options') !== 'nosniff') {
    throw new Error('En-têtes X-Frame-Options / nosniff manquants.');
  }
  if (page.headers.get('x-powered-by')) throw new Error('L\'en-tête x-powered-by révèle encore Express.');
  const api = await fetch(`${SERVER_URL}/health`);
  if (!api.headers.get('content-security-policy')) throw new Error('Les réponses API n\'ont pas les en-têtes de sécurité.');
  console.log('13. ✓ En-têtes de sécurité : CSP sans script étranger, pas d\'iframe, nosniff, pas de x-powered-by');

  console.log('\n✅ SÉCURITÉ TEMPS RÉEL VALIDÉE : HÔTE ET JOUEURS PROTÉGÉS, SERVEUR ROBUSTE !');
  clearTimeout(watchdog);
  sockets.forEach(s => s.disconnect());
  setTimeout(() => process.exit(0), 300);
}

run().catch(err => {
  console.error('❌ ÉCHEC DU TEST DE SÉCURITÉ :', err.message);
  process.exit(1);
});
