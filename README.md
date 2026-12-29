# ⚡ DevArena - Le Kahoot! des Développeurs & DevOps

[![CI](https://github.com/kevinbogmis-ops/Devarena/actions/workflows/ci.yml/badge.svg)](https://github.com/kevinbogmis-ops/Devarena/actions/workflows/ci.yml)

**DevArena** est une application web de quiz multijoueur en temps réel conçue sur-mesure pour les étudiants et professionnels de l'informatique (Dev, Réseau, DevOps, Cloud, Cyber).

![Une question en cours sur le grand écran : les touches des joueurs s'allument quand ils répondent](docs/screenshots/question.png)

---

## 💡 Pourquoi DevArena ?

J'ai créé DevArena pour travailler mes bases en informatique avec mes amis, qui vivent dans des villes différentes. Réviser seul, c'est vite pénible : l'idée était d'en faire un jeu qu'on lance ensemble à distance, qui donne envie d'en savoir plus et rend l'apprentissage agréable.

Le projet est **toujours en amélioration** : il évolue au fil des parties et des retours.

---

## 🎮 Comment jouer

1. **Le Maître du jeu (Host)** ouvre l'écran Host sur un grand écran (ou en partage d'écran), choisit les catégories, le niveau et le nombre de questions.
2. **Les joueurs** rejoignent depuis leur smartphone avec le **code PIN** ou en scannant le **QR code**, puis choisissent un pseudo.
3. Chaque question est chronométrée : **plus on répond vite et juste, plus on marque**. Les bonnes réponses remplissent la jauge d'énergie ⚡ qui débloque les **jokers**.
4. Après chaque question : la bonne réponse **et son explication**, les statistiques et le Top 5. En fin de partie : podium, **Hall of Fame** all-time, et pour chaque joueur un **récapitulatif de ses erreurs** (sa réponse, la bonne, et le pourquoi) à relire à froid.

| Accueil | Lobby du Maître du jeu |
|---|---|
| ![Page d'accueil](docs/screenshots/accueil.png) | ![Lobby Host avec PIN, QR code et filtres](docs/screenshots/host-lobby.png) |

![Une leçon de réseau : un paquet traverse le routeur, scène, explication et essais libres côte à côte](docs/screenshots/cours.png)

---

## 🃏 Les jokers

Chaque bonne réponse remplit une **jauge d'énergie ⚡ (max 100)**. Plus la série de bonnes réponses 🔥 est longue, plus elle se remplit vite :

| Série en cours | 1 | 2 | 3 | 4 | 5 et + |
|---|---|---|---|---|---|
| Énergie gagnée | +10 ⚡ | +15 ⚡ | +20 ⚡ | +25 ⚡ | +30 ⚡ (plafond x3) |

Cette énergie se dépense en jokers, **pendant une question et avant d'avoir répondu**.

### 🛡️ Jokers défensifs (pour soi)

| Joker | Coût | Effet |
|---|---|---|
| 🎯 `--fifty` | 30 ⚡ | Élimine 2 mauvaises réponses de ton écran |
| 🛡️ `try/catch` | 40 ⚡ | Ta série 🔥 survit même si tu réponds faux |
| 🚀 `sudo boost` | 45 ⚡ | Ta réponse à cette question vaut le double de points |
| ↩️ `git revert` | 50 ⚡ | La prochaine attaque reçue pendant cette question est annulée et **renvoyée à son auteur** (un `exploit --steal` renvoyé te rapporte les points à toi) |

### ⚔️ Jokers offensifs (contre un adversaire)

| Joker | Coût | Effet |
|---|---|---|
| 💥 `DDoS.sh` | 25 ⚡ | Fait glitcher l'écran de la cible pendant 4 s |
| 🕵️ `rot13 --attack` | 35 ⚡ | Chiffre les réponses de la cible pendant 5 s |
| 💰 `exploit --steal` | 60 ⚡ | Vole immédiatement 10 % des points de la cible |
| 🦠 `virus.exe` | 40 ⚡ | La cible perd 30 % de ses points sur cette question si elle répond juste |
| 🕸️ `MITM` | 50 ⚡ | Si la cible répond juste, tu gagnes 25 % de ses points (elle ne perd rien) |

### Règles

- **Ciblage automatique** : une attaque vise toujours le joueur **juste au-dessus de toi** au classement (le n°1 attaque le n°2). Le leader est donc le plus exposé, ce qui permet aux autres de remonter.
- **Maximum 1 joker défensif + 1 joker offensif par question.**
- Une même attaque ne se cumule pas : impossible de DDoS un joueur déjà sous DDoS, ni d'infecter ou d'espionner deux fois la même cible.
- `virus.exe` et `MITM` ne marchent que si la cible **n'a pas encore répondu** (sinon refusé, sans débit d'énergie).
- Chaque utilisation s'affiche en direct sur l'écran du Maître du jeu.

---

## ⌨️ Manches commande en partie

Dans le lobby, l'hôte choisit **« Manches commande »** (aucune, 2, 5 ou 10). Ces missions (les mêmes que les [labs](#️-labs-commandes-dans-le-navigateur)) sont **mélangées aux questions** du quiz, selon les catégories et niveaux filtrés.

- **Sur l'écran de l'hôte** : la mission s'affiche, sans options. Sur le téléphone : un terminal où taper la commande. Variantes acceptées comme dans les labs (options dans le désordre, formes longues, `sudo`...).
- **Points** : même formule que le quiz (plus vite = plus de points, plancher 150, bonus de série), moins **75 pts par essai raté**. Temps de réponse : Débutant 40 s, Intermédiaire 50 s, Avancé 60 s, Expert 75 s.
- **8 essais maximum** par manche, puis plus de réponse possible (impossible de deviner par force brute). Un essai raté indique si le bon outil ou la bonne sous-commande a été trouvé.
- **Indice à mi-temps**, bouton **« Passer »** (deux clics). La manche se termine dès que tous les joueurs ont réussi ou passé.
- **Jokers** : `--fifty` est refusé (pas d'options) ; `rot13 --attack` chiffre la mission de la cible ; les autres jokers fonctionnent normalement.
- **Récapitulatif de fin de partie** : pour chaque commande ratée, ta dernière tentative, la commande attendue et l'explication.
- La solution n'est jamais envoyée avant la fin de la manche (anti-triche, vérifié par un test).

---

## 🧮 Calcul des points

Le score est calculé **côté serveur** : les questions sont envoyées aux joueurs **sans la bonne réponse** (anti-triche).

$$\text{Points} = \max\left(150,\ 1000 \times \left(1 - \frac{\text{Temps de réponse}}{\text{Temps limite}}\right)\right) + \text{Bonus de série}$$

- **Bonus de série** : +50 pts par bonne réponse consécutive (plafonné à +250).
- **Plancher** : une bonne réponse rapporte au moins 150 pts, même à la dernière seconde.
- `sudo boost` double le total. Mauvaise réponse = 0 pt et série remise à zéro (sauf `try/catch`).
- **Temps limite selon le niveau** : Débutant 20 s, Intermédiaire 25 s, Avancé 30 s, Expert 35 s.

---

## 🚀 Fonctionnalités clés

- **Temps réel avec WebSockets** : synchronisation instantanée via `Socket.io` entre l'écran du Host et les smartphones.
- **Banque de 242 questions techniques** : 11 catégories, **Cisco (25), Docker (24), AWS (24), Linux (24), Réseau (21), Terraform (20), Ansible (20), Supabase (20), Git (20), Kubernetes (20), Monitoring (24)**, sur 4 niveaux : **Débutant, Intermédiaire, Avancé, Expert**.
- **Parties sur mesure** : filtres multi-sélection par catégorie et niveau, de 5 à 50 questions (mode Marathon).
- **Jokers & jauge d'énergie** : voir [Les jokers](#-les-jokers).
- **Classements** : Top 5 envoyé aux joueurs après chaque question, podium animé, **Hall of Fame** all-time (PostgreSQL).
- **Apprendre de ses erreurs** : chaque question a une explication, affichée à tous après la manche. En fin de partie, chaque joueur reçoit la liste de ses questions ratées avec la bonne réponse, l'explication et un lien vers **la leçon qui traite le sujet**.
- **Reconnexion** : un joueur qui perd le réseau revient avec son score et sa série (depuis le même appareil : un jeton secret protège sa place, son pseudo seul ne suffit pas) ; si l'écran Host se ferme, la partie continue 45 s le temps qu'il revienne.
- **Partie protégée** : seul l'écran Host (authentifié par un jeton secret, pas par le PIN que tout le monde connaît) peut lancer, enchaîner ou arrêter la partie ; les messages mal formés sont ignorés sans faire tomber le serveur, et le nombre de salles, de joueurs et de messages par seconde est plafonné.
- **Contrôle du Host** : arrêt de partie à tout moment, retour au lobby avec les mêmes joueurs pour relancer.
- **Éditeur** : questions, labs et cours modifiables depuis une interface protégée par token (voir plus bas).
- **Supervision** : métriques Prometheus, alertes et tableau de bord Grafana prêts à l'emploi (voir [Supervision](#-supervision-prometheus-et-grafana)).
- **Accessible** : contrastes de 4,5:1, jeu utilisable au clavier, annonces pour lecteur d'écran.
- **Manches « tape la commande » en partie** : l'hôte mélange des missions aux questions ; chaque joueur tape la commande sur son téléphone, plus vite = plus de points (voir [Manches commande](#️-manches-commande-en-partie)).
- **Mode révision** : quiz solo sur les 242 questions, sans hôte ni chrono, en **répétition espacée** : une question réussie revient après 1, 3, 7 puis 21 jours, une question ratée repart de zéro, y compris celles ratées en partie multijoueur (voir [Mode révision](#-mode-révision-quiz-solo)).
- **Labs commandes** : entraînement solo dans un terminal simulé, directement dans le navigateur et sur mobile : une mission, tu tapes la commande. Un lab réussi revient selon la même répétition espacée (voir [Labs commandes](#️-labs-commandes-dans-le-navigateur)).
- **Labs pratiques** : terminal Docker reproductible avec DSOXLab pour pratiquer Terraform, Docker, Linux… sur de vrais systèmes (voir [Labs pratiques](#-labs-pratiques-dsoxlab)).
- **Cours illustrés** : 11 modules de 26 à 37 leçons courtes (365 au total : Git, Docker, Linux, Terraform, Ansible, Kubernetes, Réseau, Cisco, AWS, Supabase, Monitoring ; 5 min max par leçon) avec, à côté des commandes à taper, une scène qui montre ce qui se passe vraiment (dossier/index/dépôt pour Git, conteneurs pour Docker, fichiers/état/ressources pour les autres), quiz de fin et lien vers les labs. Les sorties affichées sont de **vraies sorties** rejouées dans des bacs à sable jetables (générateur `tools/`), sauf le module Cisco (aucun équipement : sorties d'exemple, calées sur de vrais relevés IOS publics quand il en existe), les appels API/Auth/Storage/CLI de Supabase (exemples) et AWS (émulateur moto : compte et identifiants fictifs) ; chaque module le dit dans son introduction. Cours originaux ; pour aller plus loin : [stephane-robert.info](https://www.stephane-robert.info/docs/).
- **Scènes vivantes (les 11 modules)** : la machine, le dépôt, le projet, les serveurs, le compte cloud, le cluster, la base ou le réseau dessinés en relief et un film par commande. Avec Linux, les lignes d'un fichier passent d'un programme à l'autre par les tubes, `sort` les croise, `grep` en écarte, et le noyau accepte ou refuse chaque accès au disque. Avec Git, la copie d'un fichier part dans l'index, devient un commit, l'étiquette de la branche avance, les commits montent sur GitHub. Avec Docker, l'image arrive couche par couche, les cloisons du conteneur montent, le port se branche. Avec Terraform, le code est comparé à l'état et à la réalité, la différence s'écrit sur le tableau du plan, le provider crée l'objet et un tiroir de l'état le retient. Avec Ansible, le playbook est lu tâche par tâche, un petit module part vers chaque machine, compare, n'agit que s'il le faut, puis s'efface, et la grille des résultats se remplit. Avec AWS, la demande est signée, passe la porte de l'API (qui es-tu, as-tu le droit), le service agit dans sa région, et la réponse revient avant d'être réduite par `--query`. Avec Kubernetes, l'API range la fiche, un contrôleur voit l'écart, le planificateur choisit un nœud, le kubelet lance le pod. Avec le réseau, le paquet sort par la carte, demande son chemin à la table de routage, se fait renommer par le NAT, arrêter par le pare-feu, ou emballer dans un tunnel, et les adresses se lisent bit par bit. Avec Cisco, chaque mode de l'IOS est une marche d'escalier, la ligne tapée s'écrit dans la configuration, et l'on voit aussitôt ce qu'elle change : un voyant, une route, un VLAN, un port bloqué. Avec Supabase, la requête passe d'abord les droits, puis la vitre de la RLS, et seules les lignes permises sortent des tiroirs. Avec Monitoring, Prometheus va chercher les mesures chez chaque cible, une requête PromQL se calcule étape par étape sur une vraie courbe, et une panne devient une alerte qui traverse Alertmanager jusqu'à l'équipe. On remonte le temps avec la barre, on touche les objets pour savoir ce qu'ils sont, on rejoue la commande sans une option pour voir la différence, le tout avec de petits bruitages. La scène, l'explication et les essais libres tiennent ensemble dans l'écran, sans défiler. Pour Cisco, aucun équipement n'a servi : les sorties viennent d'un petit IOS simulé, écrit pour ce cours. Pour Supabase, le SQL est calculé par un petit PostgreSQL écrit pour ce cours et comparé au vrai, mais les réponses de l'API, d'Auth et de Storage sont des exemples. Pour Monitoring, le petit Prometheus de la page part de vrais relevés et a été comparé au vrai.
- **Design « ink »** : thème sombre bleuté, un seul accent, police `Geist` (interface) et `Geist Mono` (code), icônes Lucide en ligne, tout en touches de clavier mécanique (PIN, joueurs, réponses, podium). Le grand écran montre qui a répondu, la répartition des votes et qui monte au classement ; bouton « Animations » pour couper les mouvements.
- **Son 100 % généré** : bruitages 8-bit et musique de fond chiptune synthétisés par la Web Audio API, **aucun fichier audio**.
- **Prêt pour Docker** : image Alpine multi-stage, utilisateur non-root, `HEALTHCHECK`, arrêt propre ; Docker Compose avec PostgreSQL et tunnel Cloudflare pour jouer à distance en HTTPS.

---

## 📁 Structure du projet

```
devarena/
├── server.js                  # Point d'entrée : Express, en-têtes de sécurité, Socket.io
├── game.js                    # Moteur temps réel : salles, manches, scores, jokers
├── store.js                   # Données partagées (questions, labs, état de la base)
├── courses.js                 # Lecture des cours, catalogue, lien question ou lab → leçon
├── metrics.js                 # Métriques Prometheus (port interne séparé)
├── routes-learning.js         # API des cours, des labs commandes et du mode révision
├── routes-admin.js            # API de l'éditeur admin
├── db.js                      # Module PostgreSQL (schéma, seed, parties, top scores)
├── questions.json             # Banque de 242 questions (source de vérité)
├── commands.json              # 393 labs « tape la commande » (mission, variantes, indice, explication)
├── courses.json               # 365 leçons illustrées (source de vérité)
├── command-labs.js            # Vérification des commandes côté serveur
├── curriculum/, tools/        # Programmes de cours et générateurs de leçons (développement)
├── monitoring/                # Prometheus, alertes et tableau de bord Grafana
├── docker-compose.yml         # App + PostgreSQL + profils tunnel, supervision et labs
├── Dockerfile                 # Image Alpine multi-stage, non-root, HEALTHCHECK
├── package.json               # Dépendances (express, socket.io, pg, cors, compression)
├── test_*.js                  # Suites de tests (validation, e2e, reconnexion, jokers...)
├── lab/Dockerfile             # Terminal de labs DSOXLab (profils lab / lab-docker)
├── docs/screenshots/          # Captures d'écran du README
└── public/                    # Frontend Vanilla HTML5 / CSS3 / JS (sans build)
    ├── index.html             # Accueil (Host / Player, Hall of Fame)
    ├── host.html              # Écran Maître du jeu (PIN, QR code, filtres, podium)
    ├── player.html            # Écran joueur mobile-first (4 touches, jokers)
    ├── admin.html             # Éditeur (questions, labs, cours)
    ├── cours.html             # Cours : leçons, scène pas à pas, quiz
    ├── labs.html              # Labs commandes (terminal d'entraînement solo)
    ├── revision.html          # Mode révision (quiz solo, progression locale)
    ├── progression.html       # Bilan, sauvegarde et import de la progression
    ├── css/style.css          # Design system « ink » (Geist, un accent, aucune lueur)
    └── js/
        ├── client.js          # Utilitaires partagés
        ├── host.js            # Contrôleur de l'écran Host
        ├── player.js          # Contrôleur de l'écran joueur
        ├── admin.js           # Contrôleur de l'éditeur (admin-courses.js : onglet Cours)
        ├── cours.js           # Contrôleur des cours (scene*.js : les scènes animées)
        ├── labs.js            # Contrôleur des labs commandes
        ├── revision.js        # Contrôleur du mode révision
        ├── backup.js          # Export, contrôle et fusion de la progression (progression.js : la page)
        ├── fx.js              # Animations (machine à écrire, compteurs, confettis)
        ├── sound.js           # Synthé Web Audio (bruitages + musique chiptune)
        └── qrcode.js          # Génération du QR code
```

---

## 💻 Démarrage en local

### 1. Installation des dépendances
```bash
cd devarena
npm install
```

### 2. Lancement du serveur
```bash
npm start
```

Rendez-vous ensuite sur :
- **Accueil** : `http://localhost:3000`
- **Maître du jeu (Host)** : `http://localhost:3000/host.html`
- **Joueurs** : `http://localhost:3000/player.html`

Sans base PostgreSQL, le serveur fonctionne en **mode fichier** (pas de Hall of Fame).

### 3. Tests
```bash
npm test            # les 15 suites
npm run lint        # ESLint
npm run test:coverage   # avec mesure de couverture
```
15 suites : validation des questions, des labs et du HTML, scènes vivantes des cours (tous les films des 11 modules), cycle de jeu complet, reconnexion joueur, jokers, nouveaux jokers (revert, virus, MITM), reconnexion hôte, durcissement, éditeur, labs commandes, récapitulatif de fin de partie, mode révision, sécurité du temps réel, manches commande, métriques.

Les mêmes tests tournent automatiquement sur GitHub Actions à chaque push (avec l'audit de sécurité des dépendances et le build de l'image Docker), ainsi que chaque lundi pour repérer les nouvelles failles publiées.

Sans Node.js installé, les tests peuvent tourner dans un conteneur jetable :
```bash
docker run --rm -v "${PWD}:/app" -w /app node:24-alpine npm test
```

---

## 🐳 Déploiement avec Docker Compose (app + PostgreSQL)

La stack complète (application + base PostgreSQL 16) se lance avec Docker Compose :

```bash
# Construire et démarrer app + base de données
docker compose up -d --build

# L'application est disponible sur le port 3300 (configurable) :
# http://localhost:3300
curl http://localhost:3300/health

# Arrêter la stack (les données PostgreSQL sont conservées dans le volume pgdata)
docker compose down

# Tout supprimer, y compris les données
docker compose down -v
```

Le port hôte est configurable via la variable `DEVARENA_PORT` (défaut : `3300`) :
```bash
DEVARENA_PORT=8088 docker compose up -d
```

### 🗄️ Persistance PostgreSQL

- Au démarrage, le serveur crée automatiquement le schéma (`questions`, `games`, `game_players`) puis **seed la table `questions` depuis `questions.json`** (upsert idempotent : le fichier JSON reste la source de vérité, toute modification est répercutée au redémarrage).
- Chaque partie terminée est enregistrée en base (classement final, scores, précision).
- **Top scores globaux** : `GET /api/scores/top?limit=10`.
- Si PostgreSQL est indisponible (ex. `npm start` sans base), le serveur fonctionne en **mode fichier** avec `questions.json`, sans persistance.
- Connexion configurable via `DATABASE_URL` (défaut : `postgresql://devarena:devarena@localhost:5432/devarena`).

### ⚙️ Variables d'environnement

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port d'écoute du serveur Node.js |
| `DATABASE_URL` | `postgresql://devarena:devarena@localhost:5432/devarena` | Connexion PostgreSQL |
| `CORS_ORIGIN` | `*` | Origines autorisées (`*` en dev ; en prod, liste séparée par des virgules, ex. `https://devarena.fr`) |
| `ADMIN_TOKEN` | *(vide)* | Token d'accès à l'éditeur de questions (`/admin.html`). **Vide = éditeur désactivé** (l'API admin répond 503) |
| `ADMIN_MAX_FAILS` | `10` | Échecs de token tolérés par visiteur avant blocage temporaire de l'éditeur (429) |
| `ADMIN_GLOBAL_MAX_FAILS` | `50` | Échecs de token tolérés au total, tous visiteurs confondus, avant blocage |
| `ADMIN_FAIL_WINDOW_MS` | `900000` (15 min) | Fenêtre de comptage des échecs (et durée du blocage) |
| `QUESTIONS_FILE` | `questions.json` | Chemin du fichier de questions (surchargé par les tests pour travailler sur une copie) |
| `COMMANDS_FILE` | `commands.json` | Chemin du fichier des labs commandes (idem) |
| `COURSES_FILE` | `courses.json` | Chemin du fichier des cours (idem) |
| `METRICS_PORT` | *(vide)* | Port des métriques Prometheus. Vide = aucun port ouvert. `9464` dans Docker Compose, non publié |
| `ROOM_GAMEOVER_TTL_MS` | `1800000` (30 min) | Délai avant suppression d'une salle terminée |
| `ROOM_IDLE_TTL_MS` | `7200000` (2 h) | Délai avant suppression d'une salle inactive |
| `ROOM_SWEEP_INTERVAL_MS` | `300000` (5 min) | Fréquence de nettoyage des salles abandonnées |
| `MAX_ROOMS` | `500` | Nombre maximum de salles simultanées sur le serveur |
| `MAX_PLAYERS_PER_ROOM` | `50` | Nombre maximum de joueurs par salle |
| `SOCKET_MAX_EVENTS_PER_SEC` | `20` | Messages temps réel acceptés par seconde et par connexion (au-delà, ignorés) |

### 📝 Éditeur de questions, de labs et de cours (admin)

Une interface d'administration permet de gérer la banque de questions, **les labs commandes et les cours** sans toucher au JSON à la main (trois onglets) :

- **Accès** : `http://localhost:3300/admin.html` (bouton « ⚙️ Éditeur » dans l'en-tête de l'accueil).
- **Protection** : token obligatoire, défini via `ADMIN_TOKEN` (fichier `.env` à la racine pour docker compose, non versionné). Sans token configuré, l'éditeur est désactivé.
- **Anti-force brute** : après 10 tokens invalides en 15 minutes, un visiteur est bloqué jusqu'à la fin de la fenêtre (même avec le bon token), et au-delà de 50 échecs au total l'éditeur se ferme pour tout le monde. Derrière le tunnel Cloudflare, chaque visiteur est identifié par sa vraie adresse (`CF-Connecting-IP`). Le token est comparé en temps constant.
- **Fonctionnalités** : liste avec recherche + filtres catégorie/niveau, ajout, modification, suppression (double confirmation). Le `timeLimit` est déduit automatiquement du niveau (Débutant 20s / Intermédiaire 25s / Avancé 30s / Expert 35s). Un **aperçu** montre la question telle que les joueurs la verront, et un champ choisit la leçon proposée en cas d'erreur.
- **Import et export** : l'export télécharge en JSON les questions affichées ; l'import montre d'abord ce qu'il va faire, met à jour les questions dont l'`id` existe, ajoute les autres et ne supprime rien. Une seule question invalide et rien n'est importé.
- **Cours** : titre, objectif, étapes (texte, commande, écritures acceptées, sortie, scène), points à retenir, quiz et labs liés d'une leçon existante. Créer ou supprimer une leçon passe par les générateurs de `tools/`, et relancer un générateur remplace les retouches faites ici.
- **Persistance** : `questions.json` reste la **source de vérité** : chaque écriture réécrit le fichier (monté en volume dans le conteneur, donc versionnable dans git) puis resynchronise PostgreSQL. Les modifications sont immédiatement visibles par le moteur de jeu.
- **Labs** : mission, contexte, solution, variantes acceptées et motifs (un par ligne), option « ignorer la casse », indice, explication. Un **banc d'essai** teste une commande sur le brouillon avant d'enregistrer. Les labs sont écrits dans `commands.json` (monté en volume lui aussi) et jouables aussitôt.
- **API** : `GET/POST /api/admin/questions`, `PUT/DELETE /api/admin/questions/:id`, `GET/POST /api/admin/labs`, `PUT/DELETE /api/admin/labs/:id`, `POST /api/admin/labs/try`, `POST /api/admin/questions/import`, `PUT /api/admin/lessons/:id` (header `x-admin-token`).

Test de persistance de bout en bout. Il enregistre une partie fictive : donne-lui une base jetable, jamais la vraie.
```bash
docker run -d --rm --name devarena-pgtest -e POSTGRES_PASSWORD=test -p 55432:5432 postgres:16-alpine
DATABASE_URL=postgresql://postgres:test@localhost:55432/postgres npm run test:db
docker rm -f devarena-pgtest
```

### Build Docker seul (sans base)
```bash
docker build -t devarena-app .
docker run -d -p 3000:3000 --name devarena devarena-app
```

---

## 🌍 Exposition publique en HTTPS (Cloudflare Tunnel)

Pour jouer avec des joueurs distants (smartphones hors du réseau local), on expose l'app en HTTPS via **Cloudflare Tunnel** : aucun port à ouvrir sur la box, certificat HTTPS et WebSockets gérés automatiquement.

### Mode éphémère (zéro configuration, URL aléatoire)
```bash
# Démarrer l'app + la base, puis le tunnel
docker compose up -d
docker compose --profile tunnel up -d

# Récupérer l'URL publique https://xxxx.trycloudflare.com
docker compose logs cloudflared | grep trycloudflare.com
```
L'URL change à chaque redémarrage du tunnel. Idéale pour une session ponctuelle.

**Astuce QR code** : collez l'URL `https://...trycloudflare.com` dans le champ *« URL Cloudflare Tunnel »* de l'écran Host. Le QR code et le lien d'invitation pointeront alors vers l'adresse publique, scannables par n'importe quel smartphone.

### Mode permanent (URL/domaine fixe, compte Cloudflare requis)
```bash
# 1. Créer un tunnel sur https://one.dash.cloudflare.com et copier le token
# 2. Le lancer (URL/domaine stable) :
TUNNEL_TOKEN="votre-token" docker compose --profile tunnel-named up -d
```

### Arrêter le tunnel
```bash
docker compose --profile tunnel down     # ou --profile tunnel-named
```

> 🔒 En exposition publique, pensez à restreindre `CORS_ORIGIN` à votre domaine (voir le tableau des variables d'environnement).

---

## 📈 Supervision (Prometheus et Grafana)

```bash
docker compose --profile monitoring up -d
```

- **Grafana** : `http://localhost:3301`, tableau de bord « DevArena » en lecture seule, sans compte (joueurs, réponses, jokers, requêtes HTTP, mémoire).
- **Prometheus** : `http://localhost:9090`, avec 6 alertes (application injoignable, base absente, erreurs, ralentissement, tentatives sur l'éditeur). Elles s'affichent dans l'onglet Alerts ; aucune notification n'est envoyée.
- **Rien n'est exposé** : les deux pages ne répondent que sur cette machine, et l'application sert ses métriques sur un port interne que le tunnel ne relaie pas. Elles ne contiennent ni pseudo ni PIN.

Ports modifiables avec `GRAFANA_PORT` et `PROMETHEUS_PORT`. Pour arrêter : `docker compose --profile monitoring stop prometheus grafana`.

---

## 📚 Mode révision (quiz solo)

Pour réviser seul les 242 questions, à son rythme : **`http://localhost:3300/revision.html`** (bouton « 📚 Révision » dans l'en-tête de l'accueil). Pas d'hôte, pas de chrono, et ça marche sur téléphone.

- **Après chaque réponse** : la bonne réponse et l'explication (« 💡 Pourquoi ? »).
- **Répétition espacée** : une question réussie revient le lendemain, puis après 3, 7 et 21 jours. Une question ratée repart de zéro et revient un peu plus loin dans la même session. Elle est **maîtrisée** quand elle est réussie deux fois, à au moins un jour d'écart.
- **À revoir aujourd'hui** : la page affiche en premier les questions arrivées à échéance (liste, séances de 20), et l'accueil en rappelle le nombre.
- **Lien avec le multijoueur** : les questions ratées en partie sont à revoir le jour même, et le récapitulatif de fin de partie propose de les réviser tout de suite.
- **Progression** par catégorie (maîtrisées / total), filtres par catégorie et niveau, sessions de 10, 20 ou 50 questions, bouton « Revoir mes erreurs ».
- **Clavier** : touches A à D (ou 1 à 4) pour répondre, Entrée pour continuer.
- **Sans compte** : la progression reste dans le navigateur (bouton de réinitialisation à double confirmation). La page **« Ma progression »** (`/progression.html`) la sauvegarde dans un fichier (cours, labs et révision) et l'importe sur un autre appareil : les deux progressions sont réunies, avec un aperçu avant de valider. Comme en partie, la bonne réponse n'est envoyée qu'après la réponse du joueur.

---

## ⌨️ Labs commandes (dans le navigateur)

Pour mémoriser les commandes, sans rien installer : **`http://localhost:3300/labs.html`** (bouton « ⌨️ Labs » dans l'en-tête de l'accueil). Ça marche aussi sur téléphone.

Chaque lab donne une **mission** (« Liste les pods de tous les namespaces ») et tu tapes la commande dans un terminal simulé :

- **Variantes acceptées** : ordre des options, formes longues (`--all` pour `-a`), abréviations Cisco (`sh ip int br`), `sudo` ou invite `$` collée.
- **Retour immédiat** : « Presque » si l'outil et la sous-commande sont bons, sinon un message plus général. Après deux erreurs, un rappel de l'indice.
- **💡 Indice**, puis **👁 Solution** (deux clics), suivie d'une **explication** du pourquoi. Un lab dont la solution a été vue n'est pas compté comme réussi : il faudra le retenter.
- **Filtres** par catégorie et niveau, mode « seulement les labs pas encore réussis », **progression** gardée dans le navigateur (sans compte).
- **Anti-triche** : comme pour le quiz, les solutions ne sont jamais envoyées au navigateur ; chaque commande est vérifiée par le serveur.

393 labs sur les 11 catégories, du niveau Débutant à Expert : Docker (32), Kubernetes (36), Git (43), Linux (39), Terraform (34), Ansible (31), Réseau (36), Cisco (42), AWS (36), Supabase (36), Monitoring (28). Chaque leçon de cours (365) a au moins un lab rattaché.

**Ajouter un lab** : depuis l'onglet « Labs commandes » de l'éditeur admin (avec banc d'essai), ou directement dans [`commands.json`](commands.json) avec `mission`, `solution`, `hint`, `explanation` et, si besoin, `accepted` (autres écritures exactes), `patterns` (expressions régulières ancrées, pour les options dans le désordre) et `ignoreCase` (CLI insensibles à la casse comme Cisco IOS). `npm test` vérifie le format et que la solution est bien acceptée.

---

## 🧪 Labs pratiques (DSOXLab)

Pour passer de la théorie à la pratique, DevArena fournit un **terminal de labs reproductible** basé sur [DSOXLab](https://github.com/stephrobert/dsoxlab), le moteur de labs de [Stéphane Robert](https://www.stephane-robert.info). Chaque lab donne une mission, puis **vérifie l'état réel du système** (pas les commandes tapées) et attribue un score.

Tout tourne dans Docker, en versions figées (voir [`lab/Dockerfile`](lab/Dockerfile)) : DSOXLab 0.5.5, Terraform 1.16.7, client Docker 27.5.1 et les catalogues fixés à un commit précis. Rien à installer sur sa machine, pas même Python.

### Labs « shell » (Terraform, Linux…)
```bash
docker compose --profile lab run --rm lab
```
Un terminal s'ouvre avec `dsoxlab` prêt. Par exemple :
```bash
dsoxlab demo && cd ~/.local/share/dsoxlab/demo   # lab de découverte
dsoxlab course premiers-pas                       # le cours
dsoxlab challenge premiers-pas                    # la mission
dsoxlab check premiers-pas                        # la vérification et le score

cd ~/catalogs/terraform && dsoxlab list-labs      # 91 labs Terraform
```

### Labs Docker
```bash
docker compose --profile lab-docker run --rm lab-docker
cd ~/catalogs/containers && dsoxlab list-labs

# Après la session, arrêter le moteur Docker du lab :
docker compose --profile lab-docker stop dind
```
Ce profil ajoute un moteur `docker:dind` **privilégié**, nécessaire pour construire et lancer des conteneurs dans le lab : à utiliser **uniquement en local**.

### Bon à savoir

- **Progression conservée** dans le volume `labhome` (catalogues et scores). Pour repartir de zéro : `docker volume rm devarena_labhome`.
- **Autres catalogues** : `dsoxlab catalog add linux` (ou `ansible`…) depuis le terminal du lab.
- **Export des résultats** en JSON : `dsoxlab export`.
- **Isolation** : les labs tournent sur un réseau séparé (`labnet`), sans port publié, jamais exposés par le tunnel Cloudflare.

| Type de lab | En conteneur |
|---|---|
| Labs « shell » (Terraform, une partie de Linux) | ✅ Testé : lab Terraform validé 7/7 |
| Labs Docker | ✅ Testé avec le profil `lab-docker` : lab validé 7/7 |
| Labs « vm » (la majorité du catalogue Linux) | ❌ Nécessitent KVM : utiliser [l'appliance VM officielle](https://github.com/stephrobert/dsoxlab/blob/main/docs/appliance.md) |

> **Crédits** : DSOXLab (licence Apache 2.0) et ses catalogues de labs (licence CC BY 4.0) sont l'œuvre de **Stéphane Robert**, [www.stephane-robert.info](https://www.stephane-robert.info). DevArena ne fait que les assembler dans un environnement Docker.

---

## 🛠️ En cours d'amélioration

DevArena évolue au fil des parties. Quelques idées dans la liste :

- Éditeur : créer une leçon complète depuis la page
- Toujours plus de questions et de catégories

Idées de questions, de jokers ou retours de partie : les **issues** et **pull requests** sont les bienvenues !

---

## 👨‍💻 Auteur & Copyright

- **Auteur & Concepteur** : **Kevin BOGMIS**
- **Projet** : DevArena (2026)
- **Licence** : [MIT](LICENSE)
