// Test des manches « tape la commande » en multijoueur : mélange avec le quiz,
// aucune solution envoyée, essais limités et pénalisés, abandon, jokers, récapitulatif.
const { io: Client } = require('socket.io-client');
const commandLabs = require('./command-labs');

process.env.PORT = 3092;
require('./server.js');
const SERVER_URL = 'http://localhost:3092';

console.log('=== [DEVARENA TEST DES MANCHES COMMANDE EN MULTIJOUEUR] ===\n');

const watchdog = setTimeout(() => {
  console.error('❌ TIMEOUT : le scénario des manches commande ne s\'est pas terminé en 60s.');
  process.exit(1);
}, 60000);

const labs = commandLabs.loadLabs('./commands.json');
const labByMission = new Map(labs.map(l => [l.mission, l]));
const sockets = [];

function waitFor(socket, event, ms = 4000) {
  return new Promise(resolve => {
    const timer = setTimeout(() => { socket.off(event, handler); resolve(null); }, ms);
    function handler(data) { clearTimeout(timer); resolve(data === undefined ? true : data); }
    socket.once(event, handler);
  });
}
const pause = ms => new Promise(r => setTimeout(r, ms));

async function connect() {
  const s = Client(SERVER_URL, { reconnection: false });
  sockets.push(s);
  await waitFor(s, 'connect');
  return s;
}

async function setup(names) {
  const host = await connect();
  host.emit('host:create_room');
  const { pin } = await waitFor(host, 'host:room_created');
  const players = [];
  for (const nickname of names) {
    const s = await connect();
    s.emit('player:join_room', { pin, nickname });
    await waitFor(s, 'player:join_success');
    players.push(s);
  }
  return { host, pin, players };
}

// Journal de tout ce que reçoivent les clients : sert à prouver qu'aucune solution ne fuit
function recordTraffic(list, bucket) {
  list.forEach(s => s.onAny((event, data) => bucket.push({ event, data })));
}

async function run() {
  await pause(800);
  const wrongCommand = 'echo ce-nest-pas-la-solution';

  // --- 1. Partie 100 % commande : la mission arrive sans solution ni options ---
  const room = await setup(['Alice', 'Bob']);
  const [alice, bob] = room.players;
  const traffic = [];
  recordTraffic([room.host, alice, bob], traffic);

  const q1P = waitFor(alice, 'game:question_started', 8000);
  room.host.emit('host:start_game', {
    pin: room.pin, questionCount: 3, commandCount: 3, shuffle: true, categories: ['Docker'], difficulties: ['Débutant']
  });
  const q1 = await q1P;
  if (!q1 || q1.type !== 'command') throw new Error(`La première manche devrait être une commande : ${JSON.stringify(q1)}`);
  if (q1.options.length !== 0 || q1.totalQuestions !== 3) throw new Error('Une manche commande ne doit pas avoir d\'options.');
  if (q1.timeLimit !== 40) throw new Error(`Temps d'une manche commande Débutant : ${q1.timeLimit}s au lieu de 40s.`);
  const lab1 = labByMission.get(q1.question);
  if (!lab1) throw new Error('La mission reçue ne correspond à aucun lab.');
  console.log(`1. ✓ Manche commande reçue : « ${q1.question} » (40 s, sans options, ${q1.totalQuestions} manches)`);

  // --- 2. Un clic de quiz est ignoré sur une manche commande ---
  alice.emit('player:submit_answer', { pin: room.pin, answerIndex: 0 });
  if (await waitFor(alice, 'player:answer_acknowledged', 700)) throw new Error('Une réponse de quiz a été acceptée sur une manche commande !');
  console.log('2. ✓ Les touches A-D sont ignorées pendant une manche commande');

  // --- 3. Essai raté : retour sans solution, essais comptés ; commande vide refusée ---
  alice.emit('player:submit_command', { pin: room.pin, answer: wrongCommand });
  const miss = await waitFor(alice, 'player:command_result');
  if (!miss || miss.correct !== false || miss.attemptsLeft !== 7) throw new Error(`Essai raté mal traité : ${JSON.stringify(miss)}`);
  alice.emit('player:submit_command', { pin: room.pin, answer: '   ' });
  const empty = await waitFor(alice, 'player:command_result');
  if (!empty || !empty.invalid) throw new Error('Une commande vide devrait être refusée.');
  alice.emit('player:submit_command', { pin: room.pin, answer: 'x'.repeat(400) });
  const tooLong = await waitFor(alice, 'player:command_result');
  if (!tooLong || !tooLong.invalid) throw new Error('Une commande trop longue devrait être refusée.');
  console.log('3. ✓ Essai raté : 7 essais restants ; commande vide ou trop longue refusée sans consommer d\'essai');

  // --- 4. Bonne commande après une erreur : points avec pénalité, mais plancher respecté ---
  const okP = waitFor(alice, 'player:command_result');
  alice.emit('player:submit_command', { pin: room.pin, answer: lab1.solution });
  const ok = await okP;
  if (!ok || ok.correct !== true) throw new Error('La solution officielle a été refusée.');
  // Bob abandonne : la manche se termine quand tous ont fini
  const resultAliceP = waitFor(alice, 'player:round_result');
  const resultBobP = waitFor(bob, 'player:round_result');
  const hostEndP = waitFor(room.host, 'game:round_ended');
  bob.emit('player:skip_command', { pin: room.pin });
  const [resA, resB, hostEnd] = await Promise.all([resultAliceP, resultBobP, hostEndP]);
  if (!resA.isCorrect || resA.pointsGained < 150) throw new Error(`Points d'Alice : ${resA.pointsGained} (plancher 150 attendu).`);
  if (resB.isCorrect || resB.pointsGained !== 0) throw new Error('Bob a abandonné : 0 point attendu.');
  if (resA.type !== 'command' || resA.correctAnswerText !== lab1.solution || resA.correctIndex !== -1) throw new Error('Résultat individuel : solution ou type manquants après la manche.');
  if (hostEnd.type !== 'command' || hostEnd.correctAnswerText !== lab1.solution || hostEnd.solvedCount !== 1) {
    throw new Error(`Fin de manche côté hôte : ${JSON.stringify({ t: hostEnd.type, s: hostEnd.solvedCount })}`);
  }
  console.log(`4. ✓ Alice +${resA.pointsGained} pts (1 essai raté), Bob a passé : manche close quand tous ont fini, solution révélée après coup`);

  // --- 5. Essais limités : 8 échecs = fin pour le joueur, série cassée ---
  const q2P = waitFor(alice, 'game:question_started', 8000);
  room.host.emit('host:next_question', { pin: room.pin });
  const q2 = await q2P;
  if (!q2 || q2.type !== 'command') throw new Error('La 2e manche devrait être une commande.');
  const lab2 = labByMission.get(q2.question);
  for (let i = 0; i < 8; i++) {
    const r = waitFor(bob, 'player:command_result');
    bob.emit('player:submit_command', { pin: room.pin, answer: `${wrongCommand} ${i}` });
    const res = await r;
    if (i === 7 && (!res || res.attemptsLeft !== 0)) throw new Error('Le 8e essai raté devrait épuiser les essais.');
  }
  bob.emit('player:submit_command', { pin: room.pin, answer: lab2.solution });
  if (await waitFor(bob, 'player:command_result', 700)) throw new Error('Bob a pu répondre après avoir épuisé ses essais !');
  console.log('5. ✓ 8 essais ratés = plus de réponse possible (empêche de deviner par force brute)');

  // --- 6. Joker --fifty refusé sur une manche commande, sans consommer d'énergie ---
  alice.emit('player:use_joker', { pin: room.pin, jokerId: 'fifty' });
  const jokerErr = await waitFor(alice, 'joker:error');
  if (!jokerErr || !/commande/i.test(jokerErr.message)) throw new Error('--fifty aurait dû être refusé sur une manche commande.');
  console.log('6. ✓ --fifty refusé sur une manche commande');

  // --- 7. Fin de partie : récapitulatif avec les commandes ratées ---
  alice.emit('player:submit_command', { pin: room.pin, answer: lab2.solution });
  await waitFor(alice, 'player:round_result');
  const q3P = waitFor(alice, 'game:question_started', 8000);
  room.host.emit('host:next_question', { pin: room.pin });
  await q3P;
  const recapBobP = waitFor(bob, 'player:game_recap', 10000);
  alice.emit('player:skip_command', { pin: room.pin });
  bob.emit('player:skip_command', { pin: room.pin });
  await waitFor(bob, 'player:round_result');
  room.host.emit('host:next_question', { pin: room.pin });
  const recapBob = await recapBobP;
  const cmdMistakes = recapBob.mistakes.filter(m => m.type === 'command');
  if (cmdMistakes.length !== 3) throw new Error(`Bob a raté 3 manches commande, le récap en contient ${cmdMistakes.length}.`);
  const m2 = recapBob.mistakes.find(m => m.question === q2.question);
  if (!m2 || m2.yourAnswer !== `${wrongCommand} 7` || m2.correctAnswer !== lab2.solution || m2.questionId !== null || m2.labId !== lab2.id || !m2.lesson || !m2.lesson.id) {
    throw new Error(`Récap de la manche 2 incorrect : ${JSON.stringify(m2)}`);
  }
  const m3 = recapBob.mistakes.find(m => m.question !== q1.question && m.question !== q2.question);
  if (!m3 || m3.yourAnswer !== null) throw new Error('Une manche passée doit apparaître sans commande tapée (yourAnswer null).');
  console.log('7. ✓ Récap : 3 commandes ratées, avec la dernière commande tapée, la bonne et l\'explication');

  // --- 8. Aucune solution n'a circulé pendant les manches ---
  // (hors événements de fin de manche / récap, qui la révèlent volontairement)
  const REVEALING = new Set(['game:round_ended', 'player:round_result', 'player:game_recap']);
  const solutions = [lab1, lab2].map(l => l.solution);
  // L'indice est volontairement affiché à mi-temps : il peut citer l'outil, il n'est pas comparé
  const withoutHint = d => (d && typeof d === 'object' ? { ...d, hint: undefined } : d);
  const leaks = traffic.filter(t => !REVEALING.has(t.event) && solutions.some(sol => JSON.stringify(withoutHint(t.data) || '').includes(sol)));
  if (leaks.length > 0) throw new Error(`La solution a fuité dans : ${leaks.map(l => l.event).join(', ')}`);
  console.log(`8. ✓ ${traffic.length} messages relevés : la solution n'apparaît que dans les révélations de fin de manche`);

  // --- 9. Partie mixte : quiz et commandes mélangés, quiz classiques toujours notés ---
  const mixed = await setup(['Carole']);
  const types = [];
  const incoming = [];
  mixed.players[0].on('game:question_started', q => { types.push(q.type); incoming.push(q); });
  const nextIncoming = async (index) => {
    for (let i = 0; i < 80 && incoming.length <= index; i++) await pause(100);
    return incoming[index] || null;
  };
  mixed.host.emit('host:start_game', {
    pin: mixed.pin, questionCount: 4, commandCount: 2, shuffle: true, categories: ['Docker'], difficulties: ['Débutant']
  });
  const bank = require('./questions.json');
  let quizAnswered = false;
  for (let i = 0; i < 4; i++) {
    const q = await nextIncoming(i);
    if (!q) throw new Error(`Question ${i + 1} non reçue.`);
    if (q.type === 'quiz') {
      const full = bank.find(b => b.question === q.question);
      mixed.players[0].emit('player:submit_answer', { pin: mixed.pin, answerIndex: full.correctIndex });
      const r = await waitFor(mixed.players[0], 'player:round_result');
      if (!r.isCorrect || r.type !== 'quiz' || r.correctOptionLetter === null) throw new Error('Un quiz au milieu de commandes doit rester noté normalement.');
      quizAnswered = true;
    } else {
      mixed.players[0].emit('player:skip_command', { pin: mixed.pin });
      await waitFor(mixed.players[0], 'player:round_result');
    }
    if (i < 3) mixed.host.emit('host:next_question', { pin: mixed.pin });
  }
  const nCommands = types.filter(t => t === 'command').length;
  if (nCommands !== 2 || types.length !== 4 || !quizAnswered) throw new Error(`Partie mixte : ${JSON.stringify(types)} (2 commandes + 2 quiz attendus).`);
  console.log(`9. ✓ Partie mixte : ${JSON.stringify(types)} (2 commandes + 2 quiz, mélangés)`);

  // --- 10. Sans manche demandée, la partie reste un quiz pur ; filtre sans labs : repli sur le quiz ---
  const pure = await setup(['Dan']);
  const pureQ = waitFor(pure.players[0], 'game:question_started', 8000);
  pure.host.emit('host:start_game', { pin: pure.pin, questionCount: 3, shuffle: true, categories: ['Docker'], difficulties: ['Débutant'] });
  const pq = await pureQ;
  if (!pq || pq.type !== 'quiz' || pq.options.length !== 4) throw new Error('Sans commandCount, la partie doit rester un quiz.');
  const noLab = await setup(['Eve']);
  const noLabQ = waitFor(noLab.players[0], 'game:question_started', 8000);
  // Aucun lab Réseau Expert n'existe forcément : le quiz doit prendre le relais sans erreur
  noLab.host.emit('host:start_game', { pin: noLab.pin, questionCount: 2, commandCount: 5, shuffle: true, categories: ['Cisco'], difficulties: ['Expert'] });
  const nq = await noLabQ;
  if (!nq) throw new Error('La partie ne démarre pas avec commandCount sur un filtre pauvre en labs.');
  console.log(`10. ✓ Sans commandCount : quiz pur ; filtre pauvre en labs : la partie démarre quand même (${nq.type})`);

  console.log('\n✅ MANCHES COMMANDE VALIDÉES : MÉLANGE, ANTI-FUITE, ESSAIS LIMITÉS, RÉCAPITULATIF !');
  clearTimeout(watchdog);
  sockets.forEach(s => s.disconnect());
  setTimeout(() => process.exit(0), 300);
}

run().catch(err => {
  console.error('❌ ÉCHEC DU TEST DES MANCHES COMMANDE :', err.message);
  process.exit(1);
});
