// Métriques au format Prometheus, sans dépendance. Elles sont servies sur un port à part
// (METRICS_PORT), jamais sur celui des joueurs : le tunnel public ne peut donc pas les exposer.
const http = require('http');
const { monitorEventLoopDelay } = require('perf_hooks');

const BUCKETS = [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5]; // secondes
const LOOP_RESOLUTION_MS = 20;
const loopDelay = monitorEventLoopDelay({ resolution: LOOP_RESOLUTION_MS });

const COUNTERS = {
  devarena_games_total: 'Parties, par étape (started, finished, aborted).',
  devarena_answers_total: 'Réponses de joueurs, par type de manche et résultat.',
  devarena_jokers_total: 'Jokers utilisés, par joker.',
  devarena_socket_errors_total: 'Messages Socket.io dont le traitement a échoué, par événement.',
  devarena_socket_dropped_total: 'Messages Socket.io ignorés car envoyés trop vite.',
  devarena_admin_login_failures_total: 'Tokens admin refusés.'
};
const counters = new Map(Object.keys(COUNTERS).map(name => [name, new Map()]));
const requests = new Map(); // labels -> { counts, sum, count }

const escapeLabel = v => String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
const labelText = labels => Object.entries(labels).map(([k, v]) => `${k}="${escapeLabel(v)}"`).join(',');

// Les valeurs de labels viennent toujours d'une liste fermée (jamais un pseudo, un PIN ou une URL)
function inc(name, labels = {}) {
  const series = counters.get(name), key = labelText(labels);
  series.set(key, (series.get(key) || 0) + 1);
}

// Déclare une série à 0 dès le démarrage. Sans cela elle apparaît directement à 1,
// et increase() dans Prometheus ne voit pas ce premier événement.
function declare(name, labels = {}) {
  counters.get(name).set(labelText(labels), 0);
}
['started', 'finished', 'aborted'].forEach(stage => declare('devarena_games_total', { stage }));
['quiz', 'command'].forEach(round => ['correct', 'wrong'].forEach(result => declare('devarena_answers_total', { round, result })));
declare('devarena_socket_dropped_total');
declare('devarena_admin_login_failures_total');

// Durée des requêtes HTTP. Le label est le modèle de route (/api/labs/:id/check), pas l'URL reçue :
// sinon chaque adresse visitée par un robot créerait une série.
function httpMetrics(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const path = req.path || '';
    const route = req.route ? req.route.path
      : path.startsWith('/api/') ? 'api (inconnue)'
      : res.statusCode < 400 ? 'fichiers' : 'introuvable';
    const seconds = Number(process.hrtime.bigint() - start) / 1e9;
    const key = labelText({ route, code: res.statusCode });
    if (!requests.has(key)) requests.set(key, { counts: BUCKETS.map(() => 0), sum: 0, count: 0 });
    const h = requests.get(key);
    BUCKETS.forEach((le, i) => { if (seconds <= le) h.counts[i]++; });
    h.sum += seconds;
    h.count++;
  });
  next();
}

function render(rooms, dbReady) {
  const out = [];
  const metric = (name, type, help, samples) => {
    out.push(`# HELP ${name} ${help}`, `# TYPE ${name} ${type}`);
    samples.forEach(([labels, value, suffix = '']) => out.push(`${name}${suffix}${labels ? `{${labels}}` : ''} ${value}`));
  };
  const gauge = (name, help, value) => metric(name, 'gauge', help, [['', value]]);

  const all = Object.values(rooms);
  const players = all.flatMap(r => Object.values(r.players)).filter(p => p.connected !== false);
  const cpu = process.cpuUsage();
  gauge('devarena_rooms', 'Salles ouvertes.', all.length);
  gauge('devarena_players_connected', 'Joueurs connectés.', players.length);
  gauge('devarena_database_up', 'PostgreSQL utilisable (1) ou mode fichier (0).', dbReady ? 1 : 0);
  gauge('devarena_event_loop_delay_p99_seconds', 'Retard de la boucle d\'événements de Node depuis la dernière collecte (99e centile).', Math.max(0, (loopDelay.percentile(99) || 0) / 1e9 - LOOP_RESOLUTION_MS / 1000)); // la mesure inclut l'intervalle d'échantillonnage
  loopDelay.reset();
  gauge('process_resident_memory_bytes', 'Mémoire occupée par le processus.', process.memoryUsage.rss());
  gauge('process_start_time_seconds', 'Date de démarrage du processus.', Math.round(Date.now() / 1000 - process.uptime()));
  metric('process_cpu_seconds_total', 'counter', 'Temps processeur consommé.', [['', (cpu.user + cpu.system) / 1e6]]);

  counters.forEach((series, name) => {
    metric(name, 'counter', COUNTERS[name], series.size ? [...series].map(([k, v]) => [k, v]) : []);
  });
  metric('devarena_http_request_duration_seconds', 'histogram', 'Durée des requêtes HTTP, par route et code.',
    [...requests].flatMap(([key, h]) => [
      ...BUCKETS.map((le, i) => [`${key},le="${le}"`, h.counts[i], '_bucket']),
      [`${key},le="+Inf"`, h.count, '_bucket'],
      [key, h.sum, '_sum'],
      [key, h.count, '_count']
    ]));
  return out.join('\n') + '\n';
}

// Démarre le port des métriques. Sans METRICS_PORT : rien n'est ouvert.
function listen(port, { rooms, state }) {
  loopDelay.enable();
  const server = http.createServer((req, res) => {
    if (req.url !== '/metrics') { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
    res.end(render(rooms, state.dbReady));
  });
  server.on('error', err => console.error(`[Métriques] Port ${port} indisponible :`, err.message));
  server.listen(port, () => console.log(`[Métriques] Disponibles sur le port ${port} (/metrics).`));
  server.unref();
  return server;
}

module.exports = { inc, declare, httpMetrics, listen };
