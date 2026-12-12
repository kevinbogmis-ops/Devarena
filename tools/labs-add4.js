// Labs « tape la commande » du module Monitoring (un par leçon, plus quelques extras). Idempotent.
// Usage : node tools/labs-add4.js   (à lancer après la construction du module dans courses.json)
const fs = require('fs');
const path = require('path');
const { compileLab, isAccepted } = require('../command-labs');
const ROOT = path.join(__dirname, '..');
const labsFile = path.join(ROOT, 'commands.json');
const coursesFile = path.join(ROOT, 'courses.json');
const labs = JSON.parse(fs.readFileSync(labsFile, 'utf8'));
const courses = JSON.parse(fs.readFileSync(coursesFile, 'utf8'));
const r = String.raw;
const D = 'Débutant', I = 'Intermédiaire', A = 'Avancé';
const PQ = r`promtool query instant http://localhost:9090 `;
const U = 'promtool query instant http://localhost:9090';

// [catégorie, niveau, leçon, mission, solution, motifs, indice, explication]
const N = [
  ['Monitoring', D, 'monitoring-1', "Récupère en HTTP les métriques de node_exporter (port 9100, silencieux).", 'curl -s localhost:9100/metrics', [r`^curl -s (http://)?(localhost|127\.0\.0\.1):9100/metrics( \| .+)?$`], "Un simple GET sur /metrics.", "Un scrape de Prometheus n'est qu'une requête HTTP GET sur /metrics."],
  ['Monitoring', D, 'monitoring-2', "Affiche l'aide, le type et la valeur de la métrique node_load1 (ligne # HELP et les 2 lignes suivantes) avec grep -A2.", "curl -s localhost:9100/metrics | grep -A2 '^# HELP node_load1 '", [r`^curl -s localhost:9100/metrics \| grep -A ?2 \^# HELP node_load1 ?$`], "grep -A2 affiche 2 lignes après la correspondance.", "# HELP décrit la métrique, # TYPE donne son type (ici gauge), puis vient la valeur."],
  ['Monitoring', D, 'monitoring-3', "Vérifie la syntaxe du fichier prometheus.yml avant de démarrer.", 'promtool check config prometheus.yml', [r`^promtool check config \S+$`], "Un outil nommé promtool, sous-commande check.", "Une erreur détectée ici évite une panne au démarrage."],
  ['Monitoring', D, 'monitoring-4', "Interroge Prometheus (http://localhost:9090) avec promtool pour obtenir la métrique up.", `${U} 'up'`, [r`^promtool query instant http://localhost:9090 up$`], "promtool query instant URL requête.", "up vaut 1 si le dernier scrape a réussi, 0 sinon."],
  ['Monitoring', I, 'monitoring-5', "Lance node_exporter avec uniquement les collecteurs cpu et meminfo (désactive tous les collecteurs par défaut).", 'node_exporter --collector.disable-defaults --collector.cpu --collector.meminfo', [r`^node_exporter(?= .*--collector\.disable-defaults)(?= .*--collector\.cpu)(?= .*--collector\.meminfo).*$`], "Une option remet tous les collecteurs à zéro.", "Moins de collecteurs, moins de séries à stocker."],
  ['Monitoring', D, 'monitoring-6', "Affiche les cibles qui ne répondent plus (up égal à 0).", `${U} 'up == 0'`, [r`^promtool query instant http://localhost:9090 up ?== ?0$`], "Une comparaison sur la métrique up.", "up == 0 est l'alerte la plus utile : une cible ne répond plus."],
  ['Monitoring', I, 'monitoring-7', "Sélectionne le temps CPU du cœur 0 pour les modes user ou system, avec une expression régulière sur le label mode.", `${U} 'node_cpu_seconds_total{cpu="0",mode=~"user|system"}'`, [r`^promtool query instant http://localhost:9090 node_cpu_seconds_total\{cpu=0, ?mode=~user\|system\}$`], "L'opérateur de regex est =~.", "=~ est une correspondance par expression régulière, !~ son contraire."],
  ['Monitoring', I, 'monitoring-8', "Calcule la vitesse (par seconde, sur 10 s) du temps CPU en mode user du cœur 0.", `${U} 'rate(node_cpu_seconds_total{cpu="0",mode="user"}[10s])'`, [r`^promtool query instant http://localhost:9090 rate\(node_cpu_seconds_total\{cpu=0, ?mode=user\}\[\w+\]\)$`], "La fonction s'appelle rate ; la fenêtre est entre crochets.", "rate() ne s'applique qu'aux compteurs."],
  ['Monitoring', I, 'monitoring-9', "Calcule la moyenne de node_load1 sur les 10 dernières secondes.", `${U} 'avg_over_time(node_load1[10s])'`, [r`^promtool query instant http://localhost:9090 avg_over_time\(node_load1\[\w+\]\)$`], "Une fonction en _over_time.", "Les fonctions *_over_time résument une jauge sur une fenêtre."],
  ['Monitoring', I, 'monitoring-10', "Additionne le débit CPU par mode (sur 10 s) en gardant le label mode.", `${U} 'sum by (mode) (rate(node_cpu_seconds_total[10s]))'`, [r`^promtool query instant http://localhost:9090 sum by ?\(mode\) ?\(rate\(node_cpu_seconds_total\[\w+\]\)\)$`], "sum by (label) (…).", "On agrège après avoir calculé rate() sur chaque série."],
  ['Monitoring', I, 'monitoring-11', "Calcule le pourcentage de mémoire disponible (MemAvailable divisée par MemTotal, fois 100).", `${U} 'node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes * 100'`, [r`^promtool query instant http://localhost:9090 node_memory_MemAvailable_bytes ?/ ?node_memory_MemTotal_bytes( ?\* ?100)?$`], "Une division entre deux jauges.", "Les deux séries ont les mêmes labels : l'appariement est automatique."],
  ['Monitoring', A, 'monitoring-12', "Estime le 90e percentile de la durée des requêtes HTTP de Prometheus (prometheus_http_request_duration_seconds_bucket) sur 10 s.", `${U} 'histogram_quantile(0.9, sum by (le) (rate(prometheus_http_request_duration_seconds_bucket[10s])))'`, [r`^promtool query instant http://localhost:9090 histogram_quantile\(0\.9, ?sum by ?\(le\) ?\(rate\(prometheus_http_request_duration_seconds_bucket(\{handler=/api/v1/query\})?\[\w+\]\)\)\)$`], "histogram_quantile(0.9, sum by (le) (rate(…_bucket[…]))).", "On agrège les buckets par le avant d'estimer le percentile."],
  ['Monitoring', I, 'monitoring-13', "Calcule le pourcentage de CPU utilisé : 100 × (1 − moyenne du débit en mode idle sur 10 s).", `${U} '100 * (1 - avg(rate(node_cpu_seconds_total{mode="idle"}[10s])))'`, [r`^promtool query instant http://localhost:9090 100 ?\* ?\(1 ?- ?avg\(rate\(node_cpu_seconds_total\{mode=idle\}\[\w+\]\)\)\)$`], "100 * (1 - avg(rate(…{mode=idle}[…]))).", "Le temps d'inactivité moyen est le complément de l'utilisation."],
  ['Monitoring', I, 'monitoring-14', "Lance node_exporter en lui indiquant le dossier textfile pour le collecteur textfile.", 'node_exporter --collector.textfile.directory=textfile', [r`^node_exporter --collector\.textfile\.directory[ =]\S+.*$`], "--collector.textfile.directory=dossier.", "Le script écrit un fichier .prom, l'exporter le republie."],
  ['Monitoring', I, 'monitoring-15', "Recharge à chaud la configuration de Prometheus (silencieux, requête POST).", 'curl -s -X POST localhost:9090/-/reload', [r`^curl -s -X POST (http://)?localhost:9090/-/reload$`], "Un POST sur /-/reload.", "Nécessite --web.enable-lifecycle (ou le signal SIGHUP)."],
  ['Monitoring', I, 'monitoring-16', "Vérifie les conventions de nommage des métriques exposées par node_exporter avec promtool.", 'curl -s localhost:9100/metrics | promtool check metrics', [r`^curl -s localhost:9100/metrics( \| grep .+)? \| promtool check metrics$`], "On envoie /metrics dans promtool check metrics.", "Il signale par exemple les noms avec unités abrégées ou les compteurs sans _total."],
  ['Monitoring', I, 'monitoring-17', "Liste les cibles surveillées par Prometheus via son API HTTP (silencieux).", 'curl -s localhost:9090/api/v1/targets', [r`^curl -s (http://)?localhost:9090/api/v1/targets( \| jq .+)?$`], "Un point d'accès sous /api/v1.", "Chaque cible a son URL, son état et ses labels."],
  ['Monitoring', I, 'monitoring-18', "Vérifie le fichier de règles regles.yml avec promtool.", 'promtool check rules regles.yml', [r`^promtool check rules \S+$`], "promtool check rules fichier.", "Il valide la syntaxe et les expressions PromQL."],
  ['Monitoring', I, 'monitoring-19', "Affiche les alertes actives (pending ou firing) de Prometheus via son API.", 'curl -s localhost:9090/api/v1/alerts', [r`^curl -s (http://)?localhost:9090/api/v1/alerts( \| jq .+)?$`], "Un point d'accès /api/v1/alerts.", "pending = condition vraie mais for non écoulé ; firing = envoyée à Alertmanager."],
  ['Monitoring', I, 'monitoring-20', "Vérifie la configuration d'Alertmanager (alertmanager.yml) avec amtool.", 'amtool check-config alertmanager.yml', [r`^amtool check-config \S+$`], "L'outil d'Alertmanager s'appelle amtool.", "Il liste aussi les routes, récepteurs et règles d'inhibition trouvés."],
  ['Monitoring', A, 'monitoring-21', "Crée un silence d'une heure sur l'alerte InstanceDown avec le commentaire « maintenance ».", 'amtool silence add alertname=InstanceDown --comment="maintenance" --duration=1h', [r`^amtool silence add alertname=InstanceDown(?= .*--comment[ =]\S)(?= .*--duration[ =]1h).*$`], "amtool silence add critère --comment --duration.", "Le commentaire est obligatoire : qui, pourquoi."],
  ['Monitoring', D, 'monitoring-22', "Interroge l'état de santé de Grafana (port 3000) via son API, sans authentification.", 'curl -s localhost:3000/api/health', [r`^curl -s (http://)?localhost:3000/api/health( \| jq .+)?$`], "Un point d'accès /api/health.", "Il renvoie la version et l'état de la base interne."],
  ['Monitoring', I, 'monitoring-23', "Liste les sources de données de Grafana avec le compte admin (mot de passe admin).", 'curl -s -u admin:admin localhost:3000/api/datasources', [r`^curl -s -u admin:\S+ (http://)?localhost:3000/api/datasources( \| jq .+)?$`], "-u utilisateur:motdepasse.", "Provisionner la source par fichier évite de la configurer à la main."],
  ['Monitoring', I, 'monitoring-24', "Cherche le tableau de bord « Machine » avec l'API de recherche de Grafana (compte admin).", "curl -s -u admin:admin 'localhost:3000/api/search?query=Machine'", [r`^curl -s -u admin:\S+ (http://)?localhost:3000/api/search(\?query=\S*)?( \| jq .+)?$`], "Un point d'accès /api/search avec ?query=.", "Chaque résultat donne le titre et l'uid du tableau de bord."],
  ['Monitoring', A, 'monitoring-25', "Affiche les requêtes (expr) de tous les panneaux du fichier dashboards/machine.json avec jq (sortie brute).", "jq -r '.panels[].targets[].expr' dashboards/machine.json", [r`^jq -r \.panels\[\]\.targets\[\]\.expr dashboards/machine\.json$`], "jq -r avec le chemin .panels[].targets[].expr.", "Les requêtes contiennent $instance, remplacé par la valeur de la variable."],
  ['Monitoring', A, 'monitoring-26', "Démarre Prometheus avec prometheus.yml et une rétention des données de 7 jours.", 'prometheus --config.file=prometheus.yml --storage.tsdb.retention.time=7d', [r`^prometheus(?= .*--config\.file[ =]\S+)(?= .*--storage\.tsdb\.retention\.time[ =]7d).*$`], "Une option --storage.tsdb.retention.time.", "15 jours par défaut ; --storage.tsdb.retention.size plafonne aussi la taille."],
  ['Monitoring', A, 'monitoring-26', "Crée un instantané (sauvegarde) de la base de Prometheus via l'API d'administration (POST, silencieux).", 'curl -s -X POST localhost:9090/api/v1/admin/tsdb/snapshot', [r`^curl -s -X POST (http://)?localhost:9090/api/v1/admin/tsdb/snapshot( \| jq .+)?$`], "Un POST sur /api/v1/admin/tsdb/snapshot.", "Nécessite --web.enable-admin-api ; l'instantané va dans data/snapshots/."],
  ['Monitoring', I, 'monitoring-3', "Démarre Prometheus avec la configuration prometheus.yml en autorisant le rechargement à chaud.", 'prometheus --config.file=prometheus.yml --web.enable-lifecycle', [r`^prometheus(?= .*--config\.file[ =]\S+)(?= .*--web\.enable-lifecycle).*$`], "Deux options : --config.file et --web.enable-lifecycle.", "Sans --web.enable-lifecycle, POST /-/reload est refusé."]
];

let created = 0;
for (const row of N) {
  const [category, difficulty, lesson, mission, solution, patterns, hint, explanation] = row;
  let lab = labs.find(l => l.category === category && l.solution === solution);
  if (!lab) {
    lab = { id: Math.max(...labs.map(l => l.id)) + 1, category, difficulty, mission, solution, patterns, hint, explanation };
    const c = compileLab(lab);
    if (!isAccepted(c, solution)) throw new Error('solution refusée par ses propres motifs : ' + solution);
    labs.push(lab);
    created++;
  }
  const m = courses.modules.find(x => x.lessons.some(l => l.id === lesson));
  if (!m) throw new Error('leçon introuvable : ' + lesson);
  const l = m.lessons.find(x => x.id === lesson);
  l.labs = [...new Set([...(l.labs || []), lab.id])];
}
fs.writeFileSync(labsFile, JSON.stringify(labs, null, 2) + '\n');
fs.writeFileSync(coursesFile, JSON.stringify(courses, null, 2) + '\n');
const missing = courses.modules.flatMap(m => m.lessons.filter(l => !(l.labs || []).length).map(l => l.id));
console.log('labs :', labs.length, '| créés :', created, '| leçons sans lab :', missing.length, missing.join(' '));
