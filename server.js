// Point d'entrée : assemble Express, Socket.io et les modules du projet.
//   store.js           données partagées (questions, labs, état de la base)
//   routes-learning.js labs « tape la commande » et mode révision
//   routes-admin.js    éditeur admin (questions et labs)
//   game.js            moteur de jeu temps réel (salles, scores, jokers)
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const compression = require('compression');
const path = require('path');
const db = require('./db');
const store = require('./store');
const game = require('./game');
const metrics = require('./metrics');

const app = express();
const server = http.createServer(app);

// CORS configurable : CORS_ORIGIN='*' par défaut (pratique en LAN/dev où les
// joueurs arrivent de smartphones), à restreindre en prod via une liste
// d'origines séparées par des virgules (ex: CORS_ORIGIN="https://devarena.fr").
const rawCorsOrigin = process.env.CORS_ORIGIN || '*';
const corsOrigin = rawCorsOrigin === '*'
  ? '*'
  : rawCorsOrigin.split(',').map(o => o.trim()).filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

store.initDatabase();
game.attach(io);

// Middlewares
app.disable('x-powered-by');
app.use(metrics.httpMetrics);

// En-têtes de sécurité. Tous les scripts de l'app sont des fichiers de ce serveur
// (aucun script inline) : 'self' suffit. Les styles inline sont utilisés dans les
// pages, d'où 'unsafe-inline' pour les styles uniquement. Les polices viennent de Google Fonts.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self' ws: wss:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ');
app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': CONTENT_SECURITY_POLICY,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer'
  });
  next();
});
app.use(cors({ origin: corsOrigin }));
app.use(compression()); // pages, scripts et JSON (cours, labs, questions) : environ 4 fois plus légers
const parseJson = express.json();
// L'éditeur a son propre lecteur (corps plus gros, lu seulement après la vérification du token)
app.use((req, res, next) => (req.path.startsWith('/api/admin/') ? next() : parseJson(req, res, next)));
app.use(express.static(path.join(__dirname, 'public')));

// Endpoints HTTP
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: process.uptime(),
    activeRooms: Object.keys(game.rooms).length,
    totalQuestions: store.questions.length,
    database: store.state.dbReady ? 'connected' : 'unavailable',
    timestamp: new Date().toISOString()
  });
});


app.get('/api/scores/top', async (req, res) => {
  if (!store.state.dbReady) {
    res.status(503).json({ error: 'Base de données indisponible, pas de persistance des scores.' });
    return;
  }
  try {
    const limit = Math.min(50, parseInt(req.query.limit, 10) || 10);
    const topScores = await db.getTopScores(limit);
    res.json({ topScores });
  } catch (err) {
    console.error('[DB] Erreur lors de la lecture du top scores:', err.message);
    res.status(500).json({ error: 'Erreur lors de la lecture des scores.' });
  }
});

app.get('/api/questions/stats', (req, res) => {
  const categories = {};
  store.questions.forEach(q => {
    categories[q.category] = (categories[q.category] || 0) + 1;
  });
  res.json({
    total: store.questions.length,
    categories
  });
});

app.use(require('./routes-learning'));
app.use(require('./routes-admin'));

// Démarrage du serveur HTTP & WebSocket
server.listen(PORT, () => {
  console.log('====================================================');
  console.log(`🚀 [DevArena] Serveur opérationnel sur le port ${PORT}`);
  console.log(`🌐 Accès Web : http://localhost:${PORT}`);
  console.log(`🎮 Mode Host  : http://localhost:${PORT}/host.html`);
  console.log(`📱 Mode Player: http://localhost:${PORT}/player.html`);
  console.log('====================================================');
});

if (process.env.METRICS_PORT) metrics.listen(Number(process.env.METRICS_PORT), { rooms: game.rooms, state: store.state });

// Arrêt propre : `docker stop` envoie SIGTERM. Sans ce handler, Node (PID 1
// dans le conteneur) ignore le signal et Docker le tue après 10s (exit 137).
let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[DevArena] ${signal} reçu, arrêt en cours...`);
  // Filet de sécurité si une fermeture reste bloquée
  setTimeout(() => process.exit(1), 5000).unref();
  // io.close() ferme les sockets clients puis le serveur HTTP
  io.close(() => {
    db.pool.end()
      .catch(() => {})
      .finally(() => {
        console.log('[DevArena] Arrêt terminé.');
        process.exit(0);
      });
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
