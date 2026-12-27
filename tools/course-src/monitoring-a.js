// Monitoring, leçons 1 à 6 : les bases. Sorties réelles (Prometheus 3.17, node_exporter 1.13).
const { CONF } = require('./monitoring-lib.js');
const T = (say, z) => (z ? { say, z } : { say });
module.exports = [
{
  t: "Superviser : métriques, journaux, traces", goal: "Comprendre ce qu'est une métrique et comment Prometheus la récupère.",
  setup: "start_ne",
  init: { cibles: ["node_exporter : machine locale"], prom: [], sorties: [] },
  steps: [
    T("**Superviser**, c'est mesurer en continu ce que fait un système pour détecter un problème **avant** les utilisateurs et comprendre une panne après coup. Trois sources de signal : les **métriques** (des nombres dans le temps : charge, requêtes par seconde), les **journaux** (des événements texte) et les **traces** (le parcours d'une requête entre services). Prometheus s'occupe des **métriques**."),
    { say: "Une métrique est exposée en **texte clair** par un petit serveur HTTP, ici `node_exporter`, qui décrit la machine. On lit la charge moyenne du système (sur 1, 5 et 15 minutes).", cmd: "curl -s localhost:9100/metrics | grep -E '^node_load(1|5|15) '", m: "^curl -s localhost:9100/metrics \\| grep .+node_load.+$", title: "Une métrique en clair" },
    { say: "Un exporter publie des **centaines** de séries. On compte combien n'ont que le préfixe `node_` (celles de la machine).", cmd: "curl -s localhost:9100/metrics | grep -c '^node_'", title: "Combien de séries" },
    { say: "Prometheus ne reçoit rien : c'est lui qui **va chercher** (scrape) les métriques en HTTP à intervalles réguliers. Un scrape n'est qu'un `GET`. On le vérifie : code 200 et un corps de quelques centaines de lignes.", cmd: "curl -s -o /dev/null -w \"%{http_code}\\n\" localhost:9100/metrics", m: "^curl -s -o /dev/null -w .+ localhost:9100/metrics$", z: { prom: ["scrape : GET /metrics toutes les N secondes"] }, title: "Un scrape = un GET" },
    T("Ce modèle **pull** a un avantage : si une cible ne répond plus, Prometheus le voit tout de suite (`up = 0`). Pour surveiller un service, on regarde souvent les **4 signaux d'or** : la **latence**, le **trafic**, les **erreurs** et la **saturation** (CPU, mémoire, disque pleins)."),
    T("**Piège** : une métrique mesure un **état agrégé**, jamais un événement précis. Elle te dit que les erreurs montent, pas quelle requête a échoué : pour cela, il faut les journaux ou les traces. Garde les trois ensemble.")
  ],
  recap: ["Métriques (nombres), journaux (événements), traces (parcours) : trois signaux complémentaires.", "Prometheus **récupère** (pull) les métriques exposées en texte sur `/metrics`.", "Les 4 signaux d'or : latence, trafic, erreurs, saturation."],
  quiz: [["Comment Prometheus obtient-il les métriques ?", ["Il les récupère en HTTP à intervalle régulier (pull)", "Les applications les lui envoient", "Il lit les journaux", "Il écoute le réseau"], "Chaque cible expose /metrics ; Prometheus fait un GET."], ["Que mesure un signal d'or de saturation ?", ["L'utilisation des ressources (CPU, mémoire, disque)", "Le nombre d'utilisateurs", "Le prix", "La version du logiciel"], "Une ressource saturée précède souvent la panne."], ["Que ne peut PAS dire une métrique ?", ["Quelle requête précise a échoué", "Que les erreurs augmentent", "Que le CPU est à 90 %", "Que la cible ne répond plus"], "Pour le détail d'un événement, on utilise journaux et traces."]]
},
{
  t: "Le format d'exposition et les quatre types", goal: "Lire une métrique : nom, labels, valeur, type.",
  setup: "start_ne",
  init: { cibles: ["node_exporter : machine locale"], prom: [], sorties: [] },
  steps: [
    T("Chaque métrique publiée suit un format simple : une ligne d'aide `# HELP`, une ligne de type `# TYPE`, puis une ou plusieurs **séries** `nom{labels} valeur`."),
    { say: "On lit l'aide, le type et la valeur de la charge à une minute.", cmd: "curl -s localhost:9100/metrics | grep -A2 '^# HELP node_load1 '", m: "^curl -s localhost:9100/metrics \\| grep -A ?2 .+node_load1.+$", title: "Aide, type, valeur" },
    { say: "Quatre **types** existent. On compte combien de familles de chaque type publie cet exporter : **counter** (compteur qui ne fait que monter), **gauge** (jauge qui monte et descend), **histogram** et **summary** (distributions). Les séries sans type déclaré sont dites `untyped`.", cmd: "curl -s localhost:9100/metrics | grep '^# TYPE' | awk '{print $4}' | sort | uniq -c", title: "Les types" },
    { say: "Un **counter** : le temps CPU cumulé, par cœur (`cpu`) et par mode (`mode`). Il ne diminue jamais (sauf redémarrage) : on s'en sert avec `rate()`, vu plus tard.", cmd: "curl -s localhost:9100/metrics | grep '^node_cpu_seconds_total{cpu=\"0\"' | head -n 3", m: "^curl -s localhost:9100/metrics \\| grep .+node_cpu_seconds_total.+$", title: "Un compteur avec des labels" },
    { say: "Une **gauge** : l'espace disque disponible, qui peut monter ou descendre. Les **labels** (`device`, `mountpoint`…) distinguent les séries d'une même métrique.", cmd: "curl -s localhost:9100/metrics | grep '^node_filesystem_avail_bytes' | head -n 2", m: "^curl -s localhost:9100/metrics \\| grep .+node_filesystem_avail_bytes.+$", title: "Une jauge" },
    T("Un **histogram** publie des **buckets** cumulatifs (`_bucket{le=\"0.5\"}`), un `_sum` et un `_count` : c'est lui qui permet de calculer des **percentiles** de latence. Nous le verrons avec `histogram_quantile`."),
    T("**Piège** : le nom d'une métrique suit des conventions : `_total` pour un compteur, une **unité de base** en suffixe (`_seconds`, `_bytes`, jamais des millisecondes ou des Mo). Chaque combinaison **unique de labels** crée une série distincte : trop de valeurs différentes (identifiants d'utilisateurs…) fait exploser la mémoire.")
  ],
  recap: ["Une série = `nom{labels} valeur` ; `# HELP` et `# TYPE` la décrivent.", "Types : counter (monte), gauge (monte/descend), histogram et summary (distributions).", "Noms : `_total` pour les compteurs, unités de base (`_seconds`, `_bytes`)."],
  quiz: [["Quel type ne fait que croître ?", ["counter", "gauge", "summary", "label"], "Un compteur repart à zéro seulement au redémarrage du processus."], ["Que fait un label ?", ["Distingue les séries d'une même métrique", "Renomme la métrique", "Supprime des données", "Chiffre la valeur"], "Chaque combinaison de labels est une série."], ["Quel type calcule des percentiles de latence ?", ["histogram", "gauge", "counter", "label"], "Les buckets permettent histogram_quantile."]]
},
{
  t: "Installer et lancer Prometheus", goal: "Écrire une configuration, la vérifier et démarrer Prometheus.",
  setup: "start_ne",
  init: { cibles: ["node_exporter : localhost:9100"], prom: [], sorties: [] },
  steps: [
    T("Prometheus est **un seul binaire** et un fichier de configuration YAML. Le fichier dit **à quelle fréquence** collecter (`scrape_interval`) et **quoi** collecter (`scrape_configs`, une liste de jobs)."),
    { say: "On écrit une configuration minimale : un job `node` qui récupère `localhost:9100` toutes les 5 secondes (15 s est la valeur usuelle ; on raccourcit ici pour la démonstration).", cmd: "cat > prometheus.yml <<'EOF'\nglobal:\n  scrape_interval: 5s\nscrape_configs:\n  - job_name: node\n    static_configs:\n      - targets: [\"localhost:9100\"]\nEOF", z: { prom: ["prometheus.yml : job node, 5 s"] }, title: "Écrire la configuration" },
    { say: "`promtool` (fourni avec Prometheus) **vérifie** la syntaxe avant de démarrer : une erreur ici évite une panne au démarrage.", cmd: "promtool check config prometheus.yml", sub: [[/^\s+SUCCESS:/, 'SUCCESS:']], title: "Vérifier la configuration" },
    { say: "On lance le serveur en arrière-plan. `--web.enable-lifecycle` autorise le rechargement à chaud de la configuration (utile plus tard). Les données vont dans le dossier `data/`.", cmd: "prometheus --config.file=prometheus.yml --web.enable-lifecycle > /tmp/prometheus.log 2>&1 &", m: "^prometheus --config\\.file[ =]prometheus\\.yml.*$", after: "wait_http localhost:9090/-/ready; sleep 12", z: { prom: ["prometheus.yml : job node, 5 s", "serveur Prometheus :9090"] }, title: "Démarrer" },
    { say: "Deux points de contrôle : `/-/healthy` (le processus vit) et `/-/ready` (il est prêt à répondre).", cmd: "curl -s localhost:9090/-/healthy localhost:9090/-/ready", title: "Santé" },
    { say: "L'API liste les **cibles** : l'URL scrapée et leur état (`up`).", cmd: "curl -s localhost:9090/api/v1/targets | jq -r '.data.activeTargets[] | [.labels.job, .scrapeUrl, .health] | @tsv'", m: "^curl -s localhost:9090/api/v1/targets.*$", z: { sorties: ["cible node : up"] }, title: "Les cibles" },
    T("L'interface web est sur `http://localhost:9090` : l'onglet **Query** pour tester des requêtes, **Status → Target health** pour l'état des cibles (« Graph » et « Targets » avant la version 3). **Piège** : par défaut les données sont gardées **15 jours** et rien n'est protégé par un mot de passe ; on règle la rétention avec `--storage.tsdb.retention.time` et on place un proxy ou un `web.config` devant.")
  ],
  recap: ["Prometheus = un binaire + `prometheus.yml` (`global`, `scrape_configs`).", "`promtool check config` valide avant de démarrer ; `--web.enable-lifecycle` permet le rechargement.", "Contrôles : `/-/healthy`, `/-/ready`, `/api/v1/targets`."],
  quiz: [["Quel outil valide la configuration ?", ["promtool check config", "prometheus --test", "curl /-/check", "node_exporter --check"], "On évite ainsi une erreur au démarrage."], ["Que fait scrape_interval ?", ["Définit la fréquence de collecte", "Définit la durée de conservation", "Définit le port", "Définit le mot de passe"], "15 secondes par défaut en production."], ["Quel point d'accès indique que Prometheus est prêt ?", ["/-/ready", "/metrics", "/alerts", "/targets"], "/-/healthy dit seulement que le processus vit."]]
},
{
  t: "Interroger Prometheus : API et première requête", goal: "Poser une requête instantanée et une requête sur une durée.",
  setup: CONF() + "\nstart_ne; start_prom; sleep 8",
  init: { cibles: ["node_exporter : localhost:9100"], prom: ["prometheus.yml : job node, 5 s", "serveur Prometheus :9090"], sorties: [] },
  steps: [
    T("On interroge Prometheus avec un langage dédié, **PromQL**. Chaque requête renvoie soit un **vecteur instantané** (une valeur par série, à l'instant présent), soit une **matrice** (plusieurs valeurs sur une durée)."),
    { say: "La métrique spéciale `up` vaut **1** si le dernier scrape de la cible a réussi, **0** sinon. C'est la première requête à connaître.", cmd: "curl -s 'localhost:9090/api/v1/query?query=up' | jq -c '.data.result'", sub: [[/"value":\[[\d.]+,/, '"value":[1797000000.000,']], title: "La requête up" },
    { say: "Prometheus a ajouté tout seul les labels `job` et `instance`. Pour envoyer une requête avec des caractères spéciaux, on utilise `--data-urlencode`. On n'affiche que la valeur.", cmd: "curl -s localhost:9090/api/v1/query --data-urlencode 'query=up{job=\"node\"}' | jq -r '.data.result[0].value[1]'", m: "^curl -s localhost:9090/api/v1/query --data-urlencode .+$", title: "Filtrer et extraire" },
    { say: "`promtool query instant` est plus court à taper et affiche un résultat lisible.", cmd: "promtool query instant http://localhost:9090 'up'", m: "^promtool query instant http://localhost:9090 .+$", title: "Avec promtool" },
    { say: "Une **requête sur une durée** (`query_range`) renvoie une **matrice** : une liste de points horodatés par série, pour tracer une courbe.", cmd: "curl -s localhost:9090/api/v1/query_range --data-urlencode 'query=up' --data-urlencode \"start=$(($(date +%s)-20))\" --data-urlencode \"end=$(date +%s)\" --data-urlencode 'step=5' | jq -r '.data.resultType'", m: "^curl -s localhost:9090/api/v1/query_range .+$", title: "Une requête sur une durée" },
    T("**Piège** : une requête invalide renvoie un code **400** (paramètre incorrect) ou **422** (expression impossible à calculer), et un corps JSON `\"status\":\"error\"` avec un message. Autre surprise : une requête valide qui ne trouve **rien** réussit, avec une liste vide. Un nom de métrique mal écrit ne provoque donc aucune erreur.")
  ],
  recap: ["`up` vaut 1 si le scrape a réussi ; `job` et `instance` sont ajoutés automatiquement.", "`/api/v1/query` (instantané) et `/api/v1/query_range` (matrice).", "`promtool query instant URL 'requête'` pour tester en ligne de commande."],
  quiz: [["Que vaut up quand une cible ne répond plus ?", ["0", "1", "-1", "La série disparaît"], "Prometheus enregistre 0 pour un scrape échoué."], ["Quelle API renvoie une matrice ?", ["query_range", "query", "targets", "labels"], "Elle prend start, end et step."], ["Quels labels Prometheus ajoute-t-il tout seul ?", ["job et instance", "host et port", "env et app", "nom et type"], "Ils identifient la cible."]]
},
{
  t: "node_exporter : les métriques de la machine", goal: "Savoir ce que node_exporter expose et choisir ses collecteurs.",
  setup: "start_ne",
  init: { cibles: ["node_exporter : localhost:9100"], prom: [], sorties: [] },
  steps: [
    T("`node_exporter` est l'exporter officiel pour les **machines Linux** : il lit `/proc` et `/sys` et publie CPU, mémoire, disque, réseau, charge. Il se compose de **collecteurs** que l'on active ou désactive."),
    { say: "La mémoire totale de la machine, en **octets** (l'unité de base).", cmd: "curl -s localhost:9100/metrics | grep '^node_memory_MemTotal_bytes'", sub: [[/\d[\d.e+]+$/, '1.6e+10']], m: "^curl -s localhost:9100/metrics \\| grep .+node_memory.+$", title: "Mémoire totale" },
    { say: "Le trafic réseau est un **compteur** d'octets reçus par interface : on en tirera un débit avec `rate()`.", cmd: "curl -s localhost:9100/metrics | grep '^node_network_receive_bytes_total' | head -n 2", sub: [[/\d[\d.e+]+$/, '3.2e+06']], m: "^curl -s localhost:9100/metrics \\| grep .+node_network.+$", title: "Réseau" },
    { say: "Chaque collecteur signale s'il a réussi : `node_scrape_collector_success` vaut 1. On vérifie ceux du CPU et de la mémoire.", cmd: "curl -s localhost:9100/metrics | grep -E '^node_scrape_collector_success\\{collector=\"(cpu|meminfo)\"'", m: "^curl -s localhost:9100/metrics \\| grep .+node_scrape_collector_success.+$", title: "État des collecteurs" },
    { say: "Avant de restreindre, on compte les séries `node_` publiées avec tous les collecteurs par défaut.", cmd: "curl -s localhost:9100/metrics | grep -c '^node_'", title: "Avant" },
    { say: "On redémarre l'exporter avec **uniquement** deux collecteurs : `--collector.disable-defaults` désactive tous ceux par défaut, puis on active `cpu` et `meminfo`.", cmd: "pkill node_exporter; node_exporter --collector.disable-defaults --collector.cpu --collector.meminfo > /tmp/ne.log 2>&1 &", m: "^.*node_exporter --collector\\.disable-defaults.*$", after: "wait_http localhost:9100/metrics", title: "Choisir ses collecteurs" },
    { say: "Il n'expose plus que le CPU et la mémoire : bien moins de séries, donc moins de stockage et de bruit.", cmd: "curl -s localhost:9100/metrics | grep -c '^node_'", title: "Après restriction" },
    T("**Piège** : dans un **conteneur**, node_exporter décrit le conteneur ou l'hôte selon ses montages ; pour surveiller l'hôte il faut lui donner accès à `/proc` et `/sys` de l'hôte (`--path.rootfs`). Et il ne publie rien sur les conteneurs eux-mêmes : c'est le rôle d'un autre exporter (cAdvisor).")
  ],
  recap: ["node_exporter publie CPU, mémoire, disque, réseau, charge d'une machine Linux.", "Les collecteurs s'activent avec `--collector.<nom>` ; `--collector.disable-defaults` repart de zéro.", "`node_scrape_collector_success` indique si chaque collecteur fonctionne."],
  quiz: [["Que surveille node_exporter ?", ["Une machine Linux (CPU, mémoire, disque, réseau)", "Une base PostgreSQL", "Un site web", "Un cluster Kubernetes"], "Chaque système a son exporter."], ["Quelle unité utiliser dans les noms de métriques ?", ["L'unité de base (secondes, octets)", "Les millisecondes", "Les mégaoctets", "Aucune"], "Les conversions se font à l'affichage."], ["Comment réduire le nombre de séries publiées ?", ["Désactiver des collecteurs", "Augmenter scrape_interval", "Ajouter des labels", "Redémarrer Prometheus"], "Moins de collecteurs, moins de séries."]]
},
{
  t: "Cibles, jobs et labels", goal: "Surveiller plusieurs cibles et lire les labels job et instance.",
  setup: `cat > prometheus.yml <<'EOF'
global:
  scrape_interval: 5s
scrape_configs:
  - job_name: nodes
    static_configs:
      - targets: ["localhost:9100"]
        labels:
          env: prod
      - targets: ["localhost:9101"]
        labels:
          env: test
EOF
start_ne; NEPORT=9101 start_ne --web.listen-address=:9101; start_prom; sleep 8`,
  init: { cibles: ["localhost:9100 (prod)", "localhost:9101 (test)"], prom: ["job nodes : 2 cibles"], sorties: [] },
  steps: [
    T("Un **job** regroupe des cibles qui font la même chose (les serveurs web, les bases…). Chaque cible est une **instance** (`hôte:port`). On peut leur ajouter des **labels** personnalisés, comme l'environnement."),
    { say: "Voici la configuration de ce laboratoire : un job `nodes` avec deux cibles, chacune ayant son label `env`.", cmd: "cat prometheus.yml", title: "La configuration" },
    { say: "Prometheus affiche pour chaque cible son instance, son label `env` et son état.", cmd: "curl -s localhost:9090/api/v1/targets | jq -r '.data.activeTargets[] | [.labels.instance, .labels.env, .health] | @tsv' | sort", m: "^curl -s localhost:9090/api/v1/targets.*$", title: "Les deux cibles" },
    { say: "La même information vue par PromQL : `up` porte tous ces labels. Un label sert ensuite à **filtrer** et **regrouper** les requêtes.", cmd: "curl -s localhost:9090/api/v1/query --data-urlencode 'query=up' | jq -r '.data.result[] | \"\\(.metric.instance) env=\\(.metric.env) up=\\(.value[1])\"' | sort", m: "^curl -s localhost:9090/api/v1/query .+$", title: "Les labels dans up" },
    { say: "On arrête le second exporter : au prochain scrape, sa valeur `up` passe à **0**.", cmd: "pkill -f 'listen-address=:9101'; sleep 7; curl -s localhost:9090/api/v1/query --data-urlencode 'query=up == 0' | jq -r '.data.result[] | .metric.instance'", m: "^pkill .+$", z: { cibles: ["localhost:9100 (prod)", "localhost:9101 (test) : arrêtée"], sorties: ["alerte potentielle : 9101 ne répond plus"] }, title: "Une cible tombe" },
    T("`up == 0` est l'alerte la plus utile qui soit : elle dit **qu'une cible ne répond plus**. **Piège** : un `up` à 1 ne garantit pas que le service rend le bon résultat, seulement que l'exporter répond ; surveille aussi les métriques métier ou les erreurs.")
  ],
  recap: ["Un job = un groupe de cibles ; une instance = `hôte:port`.", "`labels:` ajoute des labels personnalisés (ex. `env`) aux cibles d'un groupe.", "`up == 0` repère une cible qui ne répond plus."],
  quiz: [["Que représente le label instance ?", ["L'adresse hôte:port de la cible", "Le nom du job", "L'environnement", "La version"], "Prometheus le déduit de la cible."], ["À quoi sert un label personnalisé comme env ?", ["Filtrer et regrouper les requêtes", "Chiffrer les données", "Changer le port", "Augmenter la rétention"], "On écrit par exemple up{env=\"prod\"}."], ["Que garantit up = 1 ?", ["Que l'exporter répond", "Que l'application est correcte", "Que le disque n'est pas plein", "Que le réseau est rapide"], "Le service peut tout de même mal fonctionner."]]
}
];
