// Test des jokers git revert (renvoie l'attaque), virus.exe (-30 % de points) et MITM (+25 % pour l'attaquant).
const { io: Client } = require('socket.io-client');

process.env.PORT = 3091;
require('./server.js');
const { rooms } = require('./game.js');
const SERVER_URL = 'http://localhost:3091';
const questionBank = require('./questions.json');

console.log('=== [DEVARENA TEST DES JOKERS REVERT / VIRUS / MITM] ===\n');

const watchdog = setTimeout(() => {
  console.error('❌ TIMEOUT : le scénario ne s\'est pas terminé en 45s.');
  process.exit(1);
}, 45000);

const waitFor = (socket, event) => new Promise(resolve => socket.once(event, resolve));
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

async function run() {
  await new Promise(r => setTimeout(r, 800));

  const host = Client(SERVER_URL);
  await waitFor(host, 'connect');
  host.emit('host:create_room');
  const { pin } = await waitFor(host, 'host:room_created');

  const join = async (nickname) => {
    const s = Client(SERVER_URL);
    await waitFor(s, 'connect');
    s.emit('player:join_room', { pin, nickname });
    const info = await waitFor(s, 'player:join_success');
    return { s, id: s.id, info };
  };
  const alice = await join('Alice');
  const bob = await join('Bob');
  const catalog = alice.info.jokers.map(j => j.id);
  assert(['revert', 'virus', 'mitm'].every(id => catalog.includes(id)), `Catalogue incomplet : ${catalog}`);
  console.log('1. ✓ Les 3 nouveaux jokers sont dans le catalogue');

  const players = () => rooms[pin].players;
  const fill = () => { players()[alice.id].energy = 100; players()[bob.id].energy = 100; };
  const answer = (who, qIndex, delay = 0) =>
    setTimeout(() => who.s.emit('player:submit_answer', { pin, answerIndex: questionBank[qIndex].correctIndex }), delay);

  host.emit('host:start_game', { pin, questionCount: 6, shuffle: false });

  // --- Q1 : Alice prend la tête (Bob 2e, donc Alice est sa cible) ---
  await waitFor(alice.s, 'game:question_started');
  answer(alice, 0);
  answer(bob, 0, 250);
  await waitFor(alice.s, 'player:round_result');

  // --- Q2 : virus.exe de Bob sur Alice -> -30 % ---
  host.emit('host:next_question', { pin });
  await waitFor(alice.s, 'game:question_started');
  fill();
  const virusSeen = waitFor(alice.s, 'joker:attacked');
  bob.s.emit('player:use_joker', { pin, jokerId: 'virus' });
  const bobAck = await waitFor(bob.s, 'joker:use_ack');
  const atk = await virusSeen;
  assert(atk.type === 'virus' && atk.from === 'Bob' && !atk.reflected, `Attaque virus mal routée : ${JSON.stringify(atk)}`);
  assert(bobAck.energy === 60, `virus.exe doit coûter 40 ⚡ (reste ${bobAck.energy})`);
  const resV = waitFor(alice.s, 'player:round_result');
  answer(alice, 1);
  answer(bob, 1, 250);
  const rv = await resV;
  // Sans virus : max 1000 + 50 de série = 1050 ; avec -30 % : 735 au plus
  assert(rv.pointsGained > 0 && rv.pointsGained <= 735, `virus.exe inopérant : ${rv.pointsGained} pts (attendu ≤ 735)`);
  console.log(`2. ✓ virus.exe : Alice infectée ne marque que ${rv.pointsGained} pts (≤ 735)`);

  // --- Q3 : MITM sur une cible qui a déjà répondu = refusé ; sinon +25 % pour Bob ---
  host.emit('host:next_question', { pin });
  await waitFor(alice.s, 'game:question_started');
  fill();
  alice.s.emit('player:submit_answer', { pin, answerIndex: questionBank[2].correctIndex });
  await waitFor(alice.s, 'player:answer_acknowledged');
  bob.s.emit('player:use_joker', { pin, jokerId: 'mitm' });
  const tooLate = await waitFor(bob.s, 'joker:error');
  assert(/déjà répondu/.test(tooLate.message), `Message inattendu : ${tooLate.message}`);
  assert(players()[bob.id].energy === 100, 'Un MITM refusé ne doit pas coûter d\'énergie');
  const bobScoreBefore = players()[bob.id].score;
  const resM = waitFor(alice.s, 'player:round_result');
  answer(bob, 2, 100);
  await resM;
  assert(players()[bob.id].score > bobScoreBefore, 'Bob a répondu juste, son score doit monter');
  console.log('3. ✓ MITM/virus refusés sans débit quand la cible a déjà répondu');

  // --- Q4 : MITM avant la réponse d'Alice ---
  host.emit('host:next_question', { pin });
  await waitFor(alice.s, 'game:question_started');
  fill();
  bob.s.emit('player:use_joker', { pin, jokerId: 'mitm' });
  await waitFor(bob.s, 'joker:use_ack');
  const gainP = waitFor(bob.s, 'joker:mitm_gain');
  const resA = waitFor(alice.s, 'player:round_result');
  const aliceBefore = players()[alice.id].score;
  answer(alice, 3);
  answer(bob, 3, 250);
  const gain = await gainP;
  const ra = await resA;
  assert(gain.from === 'Alice' && gain.amount === Math.floor(ra.pointsGained * 0.25) && gain.amount > 0,
    `Gain MITM incorrect : ${JSON.stringify(gain)} pour ${ra.pointsGained} pts`);
  assert(players()[alice.id].score === aliceBefore + ra.pointsGained, 'Alice ne doit rien perdre avec un MITM');
  console.log(`4. ✓ MITM : Bob intercepte ${gain.amount} pts (25 % de ${ra.pointsGained}), Alice garde tout`);

  // --- Q5 : git revert d'Alice contre le DDoS de Bob -> Bob subit son propre DDoS ---
  host.emit('host:next_question', { pin });
  await waitFor(alice.s, 'game:question_started');
  fill();
  alice.s.emit('player:use_joker', { pin, jokerId: 'revert' });
  await waitFor(alice.s, 'joker:use_ack');
  const bobHit = waitFor(bob.s, 'joker:attacked');
  const aliceNotice = waitFor(alice.s, 'joker:reverted');
  bob.s.emit('player:use_joker', { pin, jokerId: 'ddos' });
  const ack5 = await waitFor(bob.s, 'joker:use_ack');
  const hit = await bobHit;
  const notice = await aliceNotice;
  assert(ack5.reflected === true, 'Bob doit apprendre que son attaque a été renvoyée');
  assert(hit.type === 'ddos' && hit.reflected === true && hit.from === 'Alice', `Renvoi mal routé : ${JSON.stringify(hit)}`);
  assert(notice.from === 'Bob', `Alice doit être prévenue : ${JSON.stringify(notice)}`);
  assert(players()[alice.id].revertActive === false, 'git revert est consommé par l\'attaque renvoyée');
  console.log('5. ✓ git revert : le DDoS de Bob est renvoyé à Bob, Alice est prévenue');
  answer(alice, 4);
  answer(bob, 4, 250);
  await waitFor(alice.s, 'player:round_result');

  // --- Q6 : git revert + exploit --steal : c'est Alice qui vole Bob ---
  host.emit('host:next_question', { pin });
  await waitFor(alice.s, 'game:question_started');
  fill();
  alice.s.emit('player:use_joker', { pin, jokerId: 'revert' });
  await waitFor(alice.s, 'joker:use_ack');
  const aScore = players()[alice.id].score;
  const bScore = players()[bob.id].score;
  const bobHit2 = waitFor(bob.s, 'joker:attacked');
  const aliceNotice2 = waitFor(alice.s, 'joker:reverted');
  bob.s.emit('player:use_joker', { pin, jokerId: 'steal' });
  const ack6 = await waitFor(bob.s, 'joker:use_ack');
  const hit2 = await bobHit2;
  const notice2 = await aliceNotice2;
  const amount = Math.floor(bScore * 0.10);
  assert(ack6.reflected && ack6.stolenAmount === 0, 'Un vol renvoyé ne doit pas annoncer de gain à l\'attaquant');
  assert(hit2.type === 'steal' && hit2.amount === amount, `Montant du vol renvoyé incorrect : ${JSON.stringify(hit2)}`);
  assert(notice2.amount === amount && notice2.scoreAfter === aScore + amount, `Alice doit gagner ${amount} : ${JSON.stringify(notice2)}`);
  assert(players()[bob.id].score === bScore - amount, 'Bob (attaquant) perd les points renvoyés');
  console.log(`6. ✓ git revert + exploit --steal : Alice vole ${amount} pts à Bob`);

  console.log('\n✅ JOKERS REVERT / VIRUS / MITM VALIDÉS !');
  clearTimeout(watchdog);
  process.exit(0);
}

run().catch(err => {
  console.error('❌ ÉCHEC :', err.message);
  process.exit(1);
});
