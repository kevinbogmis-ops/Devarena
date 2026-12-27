// Métriques Prometheus : port séparé, format, compteurs de partie, aucune donnée personnelle
process.env.PORT = 3093;
process.env.METRICS_PORT = 3094;
process.env.DATABASE_URL = 'postgresql://x:x@127.0.0.1:59999/x'; // mode fichier
process.env.ADMIN_TOKEN = 'test-metrics';
require('./server');
const { io } = require('socket.io-client');

const APP = 'http://localhost:3093';
const wait = (socket, event) => new Promise(resolve => socket.once(event, resolve));
const read = () => fetch('http://localhost:3094/metrics').then(r => r.text());
const watchdog = setTimeout(() => { console.error('❌ Délai dépassé.'); process.exit(1); }, 30000);

function check(ok, label, detail = '') {
  if (!ok) throw new Error(`${label} ${detail}`);
  console.log(`✓ ${label}`);
}
// Valeur d'une série : value(texte, 'devarena_rooms') ou value(texte, 'x_total{joker="fifty"}')
const value = (text, series) => {
  const line = text.split('\n').find(l => l.startsWith(series + ' '));
  return line ? Number(line.slice(series.length + 1)) : undefined;
};

async function run() {
  await new Promise(r => setTimeout(r, 800));
  const onPublicPort = await fetch(`${APP}/metrics`);
  check(onPublicPort.status === 404, 'Le port des joueurs (donc le tunnel) ne sert pas les métriques');
  check((await fetch('http://localhost:3094/')).status === 404, 'Le port des métriques ne sert rien d\'autre');

  const host = io(APP), player = io(APP);
  host.emit('host:create_room', {});
  const { pin } = await wait(host, 'host:room_created');
  player.emit('player:join_room', { pin, nickname: 'PseudoSecret' });
  await wait(player, 'player:join_success');
  host.emit('host:start_game', { pin, questionCount: 2, shuffle: false });
  await wait(player, 'game:question_started');
  player.emit('player:submit_answer', { pin, answerIndex: 0 });
  await wait(host, 'game:round_ended');
  await fetch(`${APP}/api/labs/1/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"answer":"x"}' });
  await fetch(`${APP}/api/nexiste-pas-1`);
  await fetch(`${APP}/robot-curieux.php`);
  await fetch(`${APP}/api/admin/questions`, { headers: { 'x-admin-token': 'faux' } });

  const text = await read();
  const bad = text.split('\n').filter(l => l && !/^# (HELP|TYPE) \w+ .+$/.test(l) && !/^\w+(\{(\w+="(\\.|[^"\\])*",?)+\})? -?[\d.e+-]+$/.test(l));
  check(!bad.length, 'Chaque ligne respecte le format Prometheus', bad[0]);
  check(value(text, 'devarena_rooms') === 1 && value(text, 'devarena_players_connected') === 1, 'Salles et joueurs en cours');
  check(value(text, 'devarena_database_up') === 0, 'Base absente signalée');
  check(value(text, 'devarena_games_total{stage="started"}') === 1, 'Partie lancée comptée');
  const answers = ['correct', 'wrong'].map(r => value(text, `devarena_answers_total{round="quiz",result="${r}"}`) || 0);
  check(answers[0] + answers[1] === 1, 'Réponse comptée');
  check(value(text, 'devarena_admin_login_failures_total') === 1, 'Token admin refusé compté');
  check(text.includes('route="/api/labs/:id/check",code="200"'), 'Les routes sont regroupées par modèle');
  check(!/PseudoSecret|nexiste-pas|robot-curieux/.test(text) && !text.includes(pin), 'Ni pseudo, ni PIN, ni adresse demandée dans les métriques');

  host.emit('host:abort_game', { pin });
  await wait(player, 'game:aborted');
  check(value(await read(), 'devarena_games_total{stage="aborted"}') === 1, 'Partie arrêtée comptée');
  console.log('\n✅ MÉTRIQUES VALIDÉES');
  clearTimeout(watchdog);
  process.exit(0);
}
run().catch(err => { console.error('❌', err.message); process.exit(1); });
