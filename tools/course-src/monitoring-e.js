// Monitoring, leçons 22 à 26 : Grafana (piloté par son API) et exploitation de Prometheus.
const { CONF } = require('./monitoring-lib.js');
const T = (say, z) => (z ? { say, z } : { say });
const BASE = CONF('', '2s') + '\nstart_ne; start_prom; sleep 8';
const DS = `mkdir -p provisioning/datasources provisioning/dashboards dashboards
cat > provisioning/datasources/prometheus.yaml <<'EOF'
apiVersion: 1
datasources:
  - name: Prometheus
    type: prometheus
    uid: prometheus
    access: proxy
    url: http://localhost:9090
    isDefault: true
EOF`;
const DASH = `cat > provisioning/dashboards/fournisseur.yaml <<'EOF'
apiVersion: 1
providers:
  - name: machine
    type: file
    options:
      path: /root/tp/dashboards
EOF
cat > dashboards/machine.json <<'EOF'
{
  "uid": "machine",
  "title": "Machine",
  "schemaVersion": 39,
  "refresh": "10s",
  "time": { "from": "now-15m", "to": "now" },
  "templating": { "list": [
    { "name": "instance", "type": "query", "refresh": 1,
      "datasource": { "type": "prometheus", "uid": "prometheus" },
      "query": "label_values(up, instance)" }
  ] },
  "panels": [
    { "id": 1, "type": "timeseries", "title": "CPU utilisé (%)",
      "gridPos": { "x": 0, "y": 0, "w": 12, "h": 8 },
      "datasource": { "type": "prometheus", "uid": "prometheus" },
      "fieldConfig": { "defaults": { "unit": "percent", "min": 0, "max": 100 }, "overrides": [] },
      "targets": [ { "refId": "A", "expr": "100 * (1 - avg(rate(node_cpu_seconds_total{mode=\\"idle\\", instance=\\"$instance\\"}[1m])))" } ] },
    { "id": 2, "type": "gauge", "title": "Mémoire utilisée (%)",
      "gridPos": { "x": 12, "y": 0, "w": 6, "h": 8 },
      "datasource": { "type": "prometheus", "uid": "prometheus" },
      "fieldConfig": { "defaults": { "unit": "percent", "min": 0, "max": 100,
        "thresholds": { "mode": "absolute", "steps": [ { "color": "green", "value": null }, { "color": "orange", "value": 70 }, { "color": "red", "value": 90 } ] } }, "overrides": [] },
      "targets": [ { "refId": "A", "expr": "100 * (1 - node_memory_MemAvailable_bytes{instance=\\"$instance\\"} / node_memory_MemTotal_bytes{instance=\\"$instance\\"})" } ] }
  ]
}
EOF`;
const INIT = { cibles: ["node_exporter : localhost:9100"], prom: ["Prometheus :9090"], sorties: [] };
const API = "curl -s -u admin:admin";
module.exports = [
{
  t: "Grafana : démarrer et piloter par l'API", goal: "Lancer Grafana et vérifier son état avec son API HTTP.",
  setup: BASE, init: INIT,
  steps: [
    T("**Prometheus** stocke et interroge les métriques ; **Grafana** les **affiche** en tableaux de bord. Grafana n'a pas de données propres : il interroge des **sources de données** (Prometheus, journaux, bases SQL…). Tout ce qu'on fait dans son interface web se fait aussi par une **API HTTP**, ce qui permet de l'automatiser. Ici, comme il n'y a pas d'écran, on la pilote en ligne de commande."),
    { say: "On démarre Grafana (port 3000). Le premier lancement crée sa base interne, ce qui prend quelques secondes.", cmd: "grafana server --homepath=/usr/share/grafana > /tmp/grafana.log 2>&1 &", m: "^grafana server .*$", after: "wait_http localhost:3000/api/health", z: { sorties: ["Grafana :3000"] }, title: "Démarrer" },
    { say: "`/api/health` ne demande aucune authentification : version et état de la base interne.", cmd: "curl -s localhost:3000/api/health | jq -c .", m: "^curl -s localhost:3000/api/health.*$", sub: [[/"commit":"[0-9a-f]+"/, '"commit":"7d4519f"']], title: "Santé" },
    { say: "Le compte par défaut est `admin` / `admin` (défini ici par une variable d'environnement). On l'utilise pour interroger l'API : voici l'organisation par défaut.", cmd: "curl -s -u admin:admin localhost:3000/api/org | jq -c '{id, name}'", m: "^curl -s -u admin:.+ localhost:3000/api/org.*$", title: "L'organisation" },
    { say: "Aucune source de données n'est encore configurée : la liste est vide.", cmd: "curl -s -u admin:admin localhost:3000/api/datasources | jq length", m: "^curl -s -u admin:.+ localhost:3000/api/datasources.*$", title: "Pas encore de source" },
    { say: "Premier réflexe de sécurité : **changer le mot de passe par défaut**. L'API le permet aussi.", cmd: "curl -s -X PUT -u admin:admin -H 'Content-Type: application/json' -d '{\"oldPassword\":\"admin\",\"newPassword\":\"MotDePasse-2026\",\"confirmNew\":\"MotDePasse-2026\"}' localhost:3000/api/user/password | jq -r .message", m: "^curl -s -X PUT -u admin:.+ localhost:3000/api/user/password.*$", title: "Changer le mot de passe" },
    T("**Piège** : Grafana écoute par défaut sur toutes les interfaces avec `admin/admin` : sur Internet, c'est une porte ouverte. Change le mot de passe, place-le derrière un proxy HTTPS, et ne mets jamais d'identifiants dans une URL. Les données de Grafana (utilisateurs, tableaux de bord enregistrés par l'interface) sont dans sa base interne : sauvegarde-la, ou mieux, définis tout en **fichiers** (leçons suivantes).")
  ],
  recap: ["Grafana affiche ; il interroge des sources de données (Prometheus…).", "Son API HTTP (`/api/health`, `/api/org`, `/api/datasources`) permet de tout automatiser.", "Changer `admin/admin` d'emblée ; sauvegarder sa base ou tout définir en fichiers."],
  quiz: [["Que stocke Grafana ?", ["Des tableaux de bord et sa configuration, pas les métriques", "Les métriques de Prometheus", "Les journaux système", "Les sauvegardes"], "Les données viennent des sources."], ["Quel point d'accès ne demande pas d'authentification ?", ["/api/health", "/api/org", "/api/datasources", "/api/user"], "Il sert aux contrôles de santé."], ["Premier réglage de sécurité à faire ?", ["Changer le mot de passe admin par défaut", "Désactiver l'API", "Augmenter la rétention", "Changer de port"], "admin/admin est connu de tous."]]
},
{
  t: "Grafana : ajouter Prometheus comme source de données", goal: "Déclarer la source de données par un fichier de provisionnement.",
  setup: BASE + "\n" + DS, init: INIT,
  steps: [
    T("On peut ajouter une source de données par l'interface (clics), mais un clic ne se **versionne** pas, ne se rejoue pas sur un autre serveur et se perd à la reconstruction. Le **provisionnement** déclare tout dans des **fichiers YAML** lus au démarrage : c'est la bonne pratique."),
    { say: "Le fichier est déjà prêt dans ce laboratoire : une source nommée `Prometheus`, de type `prometheus`, avec un **identifiant stable** (`uid`) et l'URL du serveur. `access: proxy` signifie que c'est le serveur Grafana qui interroge Prometheus, pas le navigateur.", cmd: "cat provisioning/datasources/prometheus.yaml", title: "Le fichier de provisionnement" },
    { say: "On démarre Grafana : il lit le dossier de provisionnement au lancement.", cmd: "grafana server --homepath=/usr/share/grafana > /tmp/grafana.log 2>&1 &", m: "^grafana server .*$", after: "wait_http localhost:3000/api/health", z: { sorties: ["Grafana :3000 → source Prometheus"] }, title: "Démarrer" },
    { say: "La source est apparue, sans aucun clic.", cmd: "curl -s -u admin:admin localhost:3000/api/datasources | jq -c '.[] | {name, type, url, isDefault}'", m: "^curl -s -u admin:.+ localhost:3000/api/datasources.*$", title: "La source existe" },
    { say: "Grafana sait **tester** la connexion à une source.", cmd: "curl -s -u admin:admin localhost:3000/api/datasources/uid/prometheus/health | jq -c '{status, message}'", m: "^curl -s -u admin:.+ localhost:3000/api/datasources/uid/prometheus/health.*$", title: "Tester la connexion" },
    { say: "Et on peut interroger Prometheus **à travers** Grafana, en passant par son proxy de source de données.", cmd: "curl -s -u admin:admin 'localhost:3000/api/datasources/proxy/uid/prometheus/api/v1/query?query=up' | jq -c '.data.result[0].value[1]'", m: "^curl -s -u admin:.+ .+/api/datasources/proxy/uid/prometheus/.+$", title: "Une requête via Grafana" },
    T("**Piège** : un `uid` fixe est essentiel : les tableaux de bord y font **référence**. Si tu le laisses se générer, un tableau de bord copié sur un autre serveur ne retrouve plus sa source. Et les secrets (mot de passe, jeton) vont dans `secureJsonData`, alimentés par des variables d'environnement, jamais en clair dans un dépôt.")
  ],
  recap: ["Le provisionnement déclare sources et tableaux de bord en fichiers YAML, lus au démarrage.", "`uid` fixe pour que les tableaux de bord retrouvent leur source.", "`/api/datasources/uid/…/health` teste la connexion ; secrets dans `secureJsonData`."],
  quiz: [["Pourquoi provisionner plutôt que cliquer ?", ["C'est versionnable et reproductible", "C'est plus joli", "C'est obligatoire", "C'est plus sécurisé par nature"], "Un clic ne se rejoue pas."], ["Que signifie access: proxy ?", ["Grafana interroge lui-même la source", "Le navigateur interroge la source", "La source est chiffrée", "La source est en lecture seule"], "Le navigateur n'a pas besoin d'accéder à Prometheus."], ["Pourquoi fixer l'uid ?", ["Les tableaux de bord y font référence", "Pour le chiffrer", "Pour la vitesse", "Pour changer le port"], "Sans uid stable, les liens se brisent."]]
},
{
  t: "Tableaux de bord en JSON et provisionnement", goal: "Écrire un tableau de bord sous forme de fichier et le charger automatiquement.",
  setup: BASE + "\n" + DS + "\n" + DASH, init: INIT,
  steps: [
    T("Un **tableau de bord** Grafana est un document **JSON** : titre, plage de temps, variables, et une liste de **panneaux** (graphiques, jauges). On peut l'écrire à la main, l'exporter depuis l'interface (« Export as JSON »), le versionner et le charger automatiquement par un **fournisseur** (provider) de provisionnement."),
    { say: "Le **fournisseur** dit à Grafana dans quel dossier chercher des tableaux de bord.", cmd: "cat provisioning/dashboards/fournisseur.yaml", title: "Le fournisseur" },
    { say: "Le tableau de bord, écrit à la main : un `uid` stable, une variable `instance`, et deux panneaux (le CPU en courbe, la mémoire en jauge colorée par seuils). Chaque panneau a un type, une **requête PromQL** (`expr`), une **unité** (`percent`) et des options d'affichage.", cmd: "cat dashboards/machine.json", max: 40, title: "Le tableau de bord" },
    { say: "Avant de le charger, on vérifie au moins que le JSON est **valide**.", cmd: "jq . dashboards/machine.json > /dev/null && echo JSON valide", title: "Valider le JSON" },
    { say: "On démarre Grafana : le fournisseur lit le dossier et crée le tableau de bord.", cmd: "grafana server --homepath=/usr/share/grafana > /tmp/grafana.log 2>&1 &", m: "^grafana server .*$", after: "wait_http localhost:3000/api/health; sleep 3", z: { sorties: ["Grafana :3000", "tableau de bord « Machine » (2 panneaux)"] }, title: "Démarrer" },
    { say: "La recherche l'a trouvé.", cmd: "curl -s -u admin:admin 'localhost:3000/api/search?query=Machine' | jq -c '.[] | {title, uid, type}'", m: "^curl -s -u admin:.+ .+/api/search.*$", title: "Il est chargé" },
    { say: "On relit sa définition par l'API : le JSON de la base est celui du fichier.", cmd: "curl -s -u admin:admin localhost:3000/api/dashboards/uid/machine | jq -c '.dashboard.panels | map(.title)'", m: "^curl -s -u admin:.+ localhost:3000/api/dashboards/uid/machine.*$", title: "Les panneaux" },
    T("**Piège** : un tableau de bord provisionné est en **lecture seule** dans l'interface par défaut (on l'édite en fichier). C'est voulu : la source de vérité reste le dépôt. Pour partir d'un modèle, construis-le dans l'interface, **exporte le JSON**, retire l'`id` numérique (garde l'`uid`) et range-le dans ton dépôt.")
  ],
  recap: ["Un tableau de bord = un JSON (uid, variables, panneaux avec `expr`, unité, seuils).", "Un fournisseur (`providers`, `type: file`) charge les JSON d'un dossier au démarrage.", "Source de vérité = fichiers versionnés ; export JSON depuis l'interface pour amorcer."],
  quiz: [["Que contient un panneau ?", ["Un type, une requête (expr), une unité, des options d'affichage", "Un mot de passe", "Une règle de pare-feu", "Un exporter"], "Il est décrit en JSON."], ["Comment charger automatiquement des tableaux de bord ?", ["Un provider de provisionnement vers un dossier", "Les copier dans /tmp", "Redémarrer Prometheus", "Les envoyer par courriel"], "Grafana relit le dossier."], ["Pourquoi un tableau de bord provisionné est-il en lecture seule ?", ["La source de vérité est le fichier", "Par manque de droits", "Il est chiffré", "Il est trop gros"], "On modifie le fichier, pas l'interface."]]
},
{
  t: "Variables, unités et requêtes d'un tableau de bord", goal: "Comprendre comment un panneau devient une requête et comment filtrer par variable.",
  setup: BASE + "\n" + DS + "\n" + DASH + "\n(grafana server --homepath=/usr/share/grafana >/tmp/grafana.log 2>&1 &)\nwait_http localhost:3000/api/health; sleep 3", init: { cibles: ["node_exporter : localhost:9100"], prom: ["Prometheus :9090"], sorties: ["Grafana :3000", "tableau de bord « Machine »"] },
  steps: [
    T("Une **variable** de tableau de bord (menu déroulant en haut de page) évite de dupliquer un panneau par serveur : la requête contient `$instance`, remplacé par la valeur choisie. Les **unités** (`percent`, `bytes`, `s`) et les **seuils** règlent l'affichage sans toucher aux données."),
    { say: "La variable `instance` est de type `query` : ses valeurs viennent d'une requête sur Prometheus, `label_values(up, instance)`.", cmd: "jq -c '.templating.list[0] | {name, type, query}' dashboards/machine.json", title: "La variable" },
    { say: "Les panneaux l'utilisent dans leur requête : `$instance` sera substitué.", cmd: "jq -r '.panels[].targets[].expr' dashboards/machine.json", max: 6, title: "Les requêtes des panneaux" },
    { say: "La liste que proposera le menu, obtenue ici directement auprès de Prometheus (c'est ce que fait `label_values`).", cmd: "curl -s localhost:9090/api/v1/label/instance/values | jq -c .data", m: "^curl -s localhost:9090/api/v1/label/instance/values.*$", title: "Les valeurs du menu" },
    { say: "Quand on ouvre le tableau de bord, Grafana envoie chaque requête à `/api/ds/query`. On peut faire pareil : la requête `up`, avec les labels et la valeur renvoyés.", cmd: "curl -s -u admin:admin -H 'Content-Type: application/json' localhost:3000/api/ds/query -d '{\"queries\":[{\"refId\":\"A\",\"datasource\":{\"type\":\"prometheus\",\"uid\":\"prometheus\"},\"expr\":\"up\",\"instant\":true}],\"from\":\"now-5m\",\"to\":\"now\"}' | jq -c '.results.A.frames[0] | {labels: .schema.fields[1].labels, valeur: .data.values[1]}'", m: "^curl -s -u admin:.+ -H .+ localhost:3000/api/ds/query .+$", title: "Une requête de panneau" },
    { say: "Les seuils de la jauge mémoire (vert, orange à 70 %, rouge à 90 %) sont dans le JSON, pas dans la requête : on change l'apparence sans toucher aux données.", cmd: "jq -c '.panels[1].fieldConfig.defaults | {unit, seuils: [.thresholds.steps[].value]}' dashboards/machine.json", title: "Unités et seuils" },
    T("**Piège** : une variable sans valeur par défaut ou dont la requête ne renvoie rien donne des panneaux **vides** sans message d'erreur clair. Teste la requête de la variable dans Prometheus d'abord. Et reste prudent sur le **taux de rafraîchissement** (`refresh`) : un tableau de bord ouvert par 50 personnes toutes les 5 secondes charge Prometheus, d'où l'intérêt des règles d'enregistrement.")
  ],
  recap: ["Variable `query` : `label_values(up, instance)` alimente un menu ; `$instance` est substitué dans les requêtes.", "Un panneau est une requête envoyée à `/api/ds/query` ; unités et seuils ne changent que l'affichage.", "Modérer `refresh` et précalculer les requêtes lourdes."],
  quiz: [["À quoi sert une variable de tableau de bord ?", ["Réutiliser un panneau pour plusieurs cibles", "Chiffrer les données", "Changer le thème", "Supprimer des alertes"], "On choisit l'instance dans un menu."], ["Où se règlent les seuils de couleur ?", ["Dans fieldConfig du panneau", "Dans prometheus.yml", "Dans l'exporter", "Dans Alertmanager"], "Ils ne modifient pas les données."], ["Que se passe-t-il si la requête d'une variable ne renvoie rien ?", ["Les panneaux restent vides", "Grafana plante", "Prometheus s'arrête", "Les alertes partent"], "Teste la requête dans Prometheus."]]
},
{
  t: "Exploitation : rétention, sauvegarde et santé de Prometheus", goal: "Régler la conservation des données, sauvegarder et surveiller Prometheus lui-même.",
  setup: BASE, init: INIT,
  steps: [
    T("Prometheus stocke ses données dans une base temporelle locale (**TSDB**). En production, il faut savoir **combien de temps** il les garde, **combien de place** elles prennent, comment les **sauvegarder**, et le **surveiller** comme tout autre service."),
    { say: "La **rétention** par défaut est de 15 jours. On la lit dans les paramètres de démarrage.", cmd: "curl -s localhost:9090/api/v1/status/flags | jq -r '.data[\"storage.tsdb.retention.time\"]'", m: "^curl -s localhost:9090/api/v1/status/flags.*$", title: "Rétention actuelle" },
    { say: "On redémarre Prometheus avec une rétention de 7 jours **et** un plafond de taille (le premier seuil atteint supprime les plus vieux blocs).", cmd: "pkill prometheus; prometheus --config.file=prometheus.yml --storage.tsdb.retention.time=7d --storage.tsdb.retention.size=1GB --web.enable-admin-api > /tmp/prometheus.log 2>&1 &", m: "^.*prometheus --config\\.file[ =]prometheus\\.yml .retention.$", after: "wait_http localhost:9090/-/ready", title: "Régler la rétention" },
    { say: "On vérifie : Prometheus affiche `1w` (une semaine, soit 7 jours) et `1GiB`.", cmd: "curl -s localhost:9090/api/v1/status/flags | jq -r '.data | [.[\"storage.tsdb.retention.time\"], .[\"storage.tsdb.retention.size\"]] | @tsv'", m: "^curl -s localhost:9090/api/v1/status/flags.*$", title: "Nouvelle rétention" },
    { say: "L'espace occupé se mesure avec `du` ; la règle usuelle est environ **1 à 2 octets par échantillon** : `échantillons par seconde × rétention × 2`.", cmd: "du -sh data", sub: [[/^\S+/, '1.2M']], title: "Place utilisée" },
    { say: "Pour **sauvegarder**, l'API d'administration crée un instantané cohérent sans arrêter le serveur (l'option `--web.enable-admin-api` est nécessaire).", cmd: "curl -s -X POST localhost:9090/api/v1/admin/tsdb/snapshot | jq -r .status", m: "^curl -s -X POST localhost:9090/api/v1/admin/tsdb/snapshot.*$", title: "Créer un instantané" },
    { say: "Il est rangé dans `data/snapshots/` : c'est ce dossier qu'on copie vers un stockage externe.", cmd: "ls data/snapshots | wc -l", title: "Où est la sauvegarde" },
    { say: "Prometheus **se surveille lui-même** : nombre de séries actives, échantillons ajoutés par seconde, corruption éventuelle.", cmd: "curl -s localhost:9090/api/v1/status/tsdb | jq -c '.data.headStats | {numSeries, chunkCount}'", m: "^curl -s localhost:9090/api/v1/status/tsdb.*$", title: "État de la base" },
    T("**Piège** : l'API d'administration (suppression, instantanés) **ne doit pas** être exposée : active-la seulement si nécessaire et protège l'accès. Prometheus n'est **pas** un stockage durable : un seul serveur, un seul disque. Pour la **haute disponibilité**, on lance **deux Prometheus identiques**, et pour garder des années d'historique on envoie les données vers un stockage distant (`remote_write` : Thanos, Mimir, VictoriaMetrics).")
  ],
  recap: ["Rétention : `--storage.tsdb.retention.time` et `--storage.tsdb.retention.size` (15 jours par défaut).", "Place ≈ échantillons par seconde × rétention × 1-2 octets ; sauvegarde par l'instantané `admin/tsdb/snapshot`.", "Haute disponibilité : deux Prometheus identiques ; long terme : `remote_write`."],
  quiz: [["Quelle est la rétention par défaut ?", ["15 jours", "24 heures", "1 an", "Illimitée"], "On la règle avec retention.time."], ["Comment sauvegarder sans arrêter Prometheus ?", ["L'API d'instantané (snapshot) de la TSDB", "Copier le dossier pendant l'écriture", "Redémarrer en lecture seule", "Supprimer le WAL"], "Elle exige l'API d'administration activée."], ["Comment assurer la haute disponibilité ?", ["Deux Prometheus identiques qui collectent les mêmes cibles", "Un seul serveur plus gros", "Un Grafana de plus", "Un exporter de plus"], "Chacun a sa propre copie des données."]]
}
];
