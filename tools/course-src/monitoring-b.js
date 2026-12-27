// Monitoring, leçons 7 à 13 : PromQL. Collecte toutes les 2 s dans ces leçons pour obtenir des fenêtres courtes.
const { CONF } = require('./monitoring-lib.js');
const T = (say, z) => (z ? { say, z } : { say });
const SETUP = CONF('', '2s') + "\nstart_ne; start_prom\n(timeout 300 sh -c 'while :; do :; done' >/dev/null 2>&1 &)\nsleep 14";
const Q = (e) => `promtool query instant http://localhost:9090 '${e}'`;
const M = (e) => ({ cmd: Q(e), m: '^promtool query instant http://localhost:9090 .+$' });
const INIT = { cibles: ["node_exporter : localhost:9100"], prom: ["Prometheus : collecte toutes les 2 s"], sorties: [] };
module.exports = [
{
  t: "PromQL : sélecteurs et filtres de labels", goal: "Choisir précisément les séries avec les opérateurs de labels.",
  setup: SETUP, init: INIT,
  steps: [
    T("Une requête PromQL commence par un **sélecteur** : le nom d'une métrique, suivi de filtres entre accolades. Ici on utilise `promtool query instant`, qui évalue une requête et affiche chaque série et sa valeur."),
    { say: "Sans filtre, on obtient **toutes** les séries de la métrique : une par cœur et par mode.", ...M('node_cpu_seconds_total{cpu="0"}'), title: "Un cœur" },
    { say: "`=~` est une correspondance par **expression régulière** : ici les modes `user` ou `system`.", ...M('node_cpu_seconds_total{cpu="0",mode=~"user|system"}'), title: "Regex" },
    { say: "`!=` exclut une valeur, `!~` exclut une regex. On garde tout sauf `idle` et `iowait`, pour les cœurs numérotés 0.", ...M('node_cpu_seconds_total{cpu="0",mode!~"idle|iowait|irq|nice|softirq|steal"}'), title: "Exclure" },
    { say: "On peut aussi sélectionner par **nom de métrique** avec le label spécial `__name__` : toutes les charges moyennes.", ...M('{__name__=~"node_load.*"}'), title: "Par nom" },
    { say: "Ajouter une durée entre crochets donne un **vecteur sur une durée** : les derniers points de chaque série, avec leur horodatage. C'est la matière première de `rate()`.", ...M('up[6s]'), title: "Sur une durée" },
    T("**Piège** : un sélecteur sans nom de métrique ni filtre précis (`{job=~\".+\"}`) parcourt **toutes** les séries et peut ralentir Prometheus. Filtre toujours par un nom de métrique et par les labels qui t'intéressent.")
  ],
  recap: ["`métrique{label=\"x\"}` : `=`, `!=`, `=~` (regex), `!~`.", "`__name__` sélectionne par nom ; `[durée]` donne un vecteur sur une durée.", "Évite les sélecteurs trop larges."],
  quiz: [["Quel opérateur filtre par expression régulière ?", ["=~", "==", "!=", "~="], "!~ est son contraire."], ["Que renvoie up[6s] ?", ["Les points des 6 dernières secondes", "La valeur actuelle", "La moyenne", "Le maximum"], "Un vecteur sur une durée."], ["Pourquoi éviter un sélecteur trop large ?", ["Il parcourt beaucoup de séries et ralentit Prometheus", "Il est interdit", "Il supprime des données", "Il change les labels"], "Toujours viser la métrique et les labels voulus."]]
},
{
  t: "Les compteurs : rate et increase", goal: "Transformer un compteur qui monte en une vitesse par seconde.",
  setup: SETUP, init: INIT,
  steps: [
    T("Un **compteur** (`counter`) ne fait que **croître** : sa valeur brute n'intéresse presque jamais. Ce qui compte, c'est la **vitesse** à laquelle il augmente. `rate()` calcule l'augmentation **moyenne par seconde** sur une fenêtre de temps."),
    { say: "La valeur brute : le temps CPU cumulé en mode `user` depuis le démarrage de la machine, en secondes. Un nombre énorme et peu parlant.", ...M('node_cpu_seconds_total{cpu="0",mode="user"}'), title: "Valeur brute" },
    { say: "`rate(...[10s])` donne les **secondes CPU consommées par seconde**, c'est-à-dire la fraction d'un cœur utilisée (0,05 = 5 %). La fenêtre doit contenir **au moins deux points** : compter 4 fois l'intervalle de collecte est la règle usuelle.", ...M('rate(node_cpu_seconds_total{cpu="0",mode="user"}[10s])'), title: "rate" },
    { say: "`increase()` donne l'**augmentation totale** sur la fenêtre (c'est `rate` multiplié par la durée). Pratique pour compter des événements sur une période.", ...M('increase(node_cpu_seconds_total{cpu="0",mode="user"}[10s])'), title: "increase" },
    { say: "En additionnant sur les modes (`sum`), on obtient le nombre de **cœurs utilisés** hors temps d'inactivité.", ...M('sum(rate(node_cpu_seconds_total{mode!="idle"}[10s]))'), title: "Cœurs utilisés" },
    { say: "`irate()` ne regarde que les **deux derniers points** : plus réactif, mais plus nerveux. On le réserve aux courbes très détaillées ; `rate()` convient aux alertes.", ...M('irate(node_cpu_seconds_total{cpu="0",mode="user"}[10s])'), title: "irate" },
    T("**Piège** : `rate()` ne s'applique qu'aux **compteurs**. Sur une jauge, il donne un résultat absurde. Et on prend toujours `rate` **avant** `sum` (`sum(rate(...))`), jamais l'inverse : le redémarrage d'un processus remet un compteur à zéro, et `rate` sait le corriger, pas `sum`.")
  ],
  recap: ["`rate(compteur[fenêtre])` = augmentation moyenne par seconde.", "`increase()` = augmentation totale sur la fenêtre ; `irate()` = les deux derniers points.", "Fenêtre ≥ 4 × intervalle de collecte ; `sum(rate(...))`, jamais `rate(sum(...))`."],
  quiz: [["Que calcule rate() ?", ["L'augmentation moyenne par seconde d'un compteur", "La valeur actuelle", "La somme des séries", "Le maximum"], "Il corrige aussi les remises à zéro."], ["rate() sur une jauge, c'est :", ["Une erreur de raisonnement", "Recommandé", "Obligatoire", "Équivalent à increase"], "rate suppose un compteur croissant."], ["Quel ordre est correct ?", ["sum(rate(m[5m]))", "rate(sum(m)[5m])", "sum(m[5m])", "rate(m)"], "On agrège après avoir calculé le débit par série."]]
},
{
  t: "Les jauges : moyennes, écarts et prévisions", goal: "Résumer une valeur qui monte et descend sur une période.",
  setup: SETUP, init: INIT,
  steps: [
    T("Une **jauge** (`gauge`) peut monter et descendre : mémoire libre, charge, température. On la lit directement, ou on la **résume** sur une fenêtre avec les fonctions `*_over_time`."),
    { say: "La mémoire disponible instantanée, en octets.", ...M('node_memory_MemAvailable_bytes'), title: "Valeur actuelle" },
    { say: "La **moyenne** des dernières secondes lisse les petites variations.", ...M('avg_over_time(node_load1[10s])'), title: "avg_over_time" },
    { say: "`max_over_time` garde le **pic** de la fenêtre : utile pour ne pas rater un dépassement bref.", ...M('max_over_time(node_load1[10s])'), title: "max_over_time" },
    { say: "`delta()` donne la **variation** entre le début et la fin de la fenêtre (positive ou négative).", ...M('delta(node_memory_MemAvailable_bytes[10s])'), title: "delta" },
    { say: "`predict_linear` **prolonge la tendance** : voici la mémoire disponible prévue dans une heure (3600 s), si la pente actuelle continue. C'est la base des alertes « le disque sera plein dans 4 heures ».", ...M('predict_linear(node_memory_MemAvailable_bytes[10s], 3600)'), title: "Prévision" },
    T("**Piège** : une prévision linéaire sur une fenêtre **trop courte** (comme ici, pour la démonstration) est très instable. En production, on prend des fenêtres de quelques heures (`[6h]`) pour prévoir sur plusieurs heures. Et `avg_over_time` cache les pics : pour une alerte, regarde aussi `max_over_time`.")
  ],
  recap: ["Une jauge se lit directement ; `avg/max/min_over_time` la résument sur une fenêtre.", "`delta()` : variation sur la fenêtre ; `predict_linear()` : projection.", "Fenêtres longues pour les prévisions (`[6h]` en production)."],
  quiz: [["Quelle fonction garde le pic d'une jauge ?", ["max_over_time", "avg_over_time", "delta", "rate"], "Elle évite de rater un dépassement bref."], ["À quoi sert predict_linear ?", ["Prévoir une valeur future selon la tendance", "Calculer un débit", "Compter des séries", "Supprimer des labels"], "Typique : disque plein dans N heures."], ["Pourquoi une fenêtre longue pour prédire ?", ["Une fenêtre courte rend la pente instable", "C'est plus rapide", "C'est obligatoire", "Pour économiser de la mémoire"], "Plus de points = tendance plus fiable."]]
},
{
  t: "Agréger : sum, avg, by et without", goal: "Regrouper des séries pour obtenir une vue d'ensemble.",
  setup: SETUP, init: INIT,
  steps: [
    T("Sur un parc de serveurs, on ne veut pas une courbe par cœur mais une vue **agrégée**. Les opérateurs `sum`, `avg`, `min`, `max`, `count`, `topk` combinent plusieurs séries ; `by` (garder ces labels) et `without` (retirer ces labels) choisissent comment regrouper."),
    { say: "`count` compte les séries. On compte les **cœurs** : une série par cœur après regroupement `by (cpu)`.", ...M('count(count by (cpu) (node_cpu_seconds_total))'), title: "Combien de cœurs" },
    { say: "`sum by (mode)` additionne les cœurs mais **garde** le label `mode` : le débit CPU par mode.", ...M('sum by (mode) (rate(node_cpu_seconds_total[10s]))'), title: "sum by" },
    { say: "`without (cpu)` fait l'inverse : il **retire** `cpu` et garde tout le reste. Le résultat est le même ici, mais conserve aussi `job`, `instance`.", ...M('sum without (cpu) (rate(node_cpu_seconds_total{mode="user"}[10s]))'), title: "without" },
    { say: "`avg` donne la moyenne sur les cœurs : la fraction moyenne d'un cœur utilisée par chaque mode.", ...M('avg by (mode) (rate(node_cpu_seconds_total[10s]))'), title: "avg" },
    { say: "`topk(n, …)` ne garde que les **n plus grandes** valeurs : ici les 2 modes les plus actifs.", ...M('topk(2, sum by (mode) (rate(node_cpu_seconds_total[10s])))'), title: "topk" },
    T("**Piège** : agréger **fait perdre** des labels : si tu écris `sum(...)` sans `by`, tu n'as plus qu'un seul chiffre, sans `instance` ni `job`. Pour une alerte, garde au moins `by (instance)` pour savoir **quelle** machine pose problème.")
  ],
  recap: ["`sum`, `avg`, `min`, `max`, `count`, `topk` combinent des séries.", "`by (labels)` garde ces labels ; `without (labels)` les retire.", "Garde `instance` dans les alertes pour savoir quelle cible est en cause."],
  quiz: [["Que fait sum by (mode) ?", ["Additionne en gardant le label mode", "Additionne tout en un chiffre", "Retire le label mode", "Trie par mode"], "Une valeur par mode."], ["Quelle différence entre by et without ?", ["by garde les labels listés, without les retire", "Aucune", "without trie", "by supprime les séries"], "Ils expriment la même idée de deux façons."], ["Que renvoie topk(2, m) ?", ["Les 2 plus grandes valeurs", "Les 2 premières séries", "La moyenne de 2", "Les 2 plus petites"], "bottomk fait l'inverse."]]
},
{
  t: "Opérateurs, comparaisons et correspondance de labels", goal: "Calculer un ratio entre deux métriques et filtrer par seuil.",
  setup: SETUP, init: INIT,
  steps: [
    T("PromQL permet les **opérations arithmétiques** entre séries (`+ - * / %`), les **comparaisons** (`> < == !=`) et les opérateurs logiques (`and`, `or`, `unless`). Entre deux vecteurs, les séries sont **appariées** quand leurs labels sont identiques."),
    { say: "Le pourcentage de mémoire disponible : on divise deux jauges de même forme.", ...M('node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes * 100'), title: "Un ratio" },
    { say: "Une comparaison **filtre** : on garde les séries dont la valeur satisfait la condition (ici toutes, la charge est inférieure à 100).", ...M('node_load1 < 100'), title: "Filtrer par seuil" },
    { say: "Avec `bool`, la comparaison **renvoie 0 ou 1** au lieu de filtrer : pratique pour des indicateurs.", ...M('node_load1 > bool 100'), title: "Le modificateur bool" },
    { say: "Pour apparier des séries dont les labels diffèrent, `on (label)` ne regarde que les labels listés. Ici, la **charge par cœur** : on divise la charge par le nombre de cœurs de la même instance.", ...M('node_load1 / on (instance) count by (instance) (node_cpu_seconds_total{mode="idle"})'), title: "Apparier avec on()" },
    { say: "`and` garde les séries de gauche qui ont une correspondance à droite : les cibles qui répondent **et** dont la charge est raisonnable.", ...M('up == 1 and on (instance) node_load1 < 100'), title: "Opérateur logique" },
    T("**Piège** : si les labels ne correspondent pas, le résultat est **vide**, sans erreur : on croit à une absence de données alors que c'est l'appariement qui échoue. Vérifie les labels des deux côtés (`on`, `ignoring`) quand une division renvoie du vide.")
  ],
  recap: ["`+ - * /` et `> < == !=` entre séries de mêmes labels.", "`bool` renvoie 0/1 au lieu de filtrer ; `on()` / `ignoring()` règlent l'appariement.", "Un résultat vide peut venir de labels qui ne correspondent pas."],
  quiz: [["Que fait `> bool 100` ?", ["Renvoie 0 ou 1 au lieu de filtrer", "Compare deux chaînes", "Supprime les séries", "Arrondit"], "Utile pour construire des indicateurs."], ["À quoi sert on(instance) ?", ["Apparier seulement sur le label instance", "Activer une alerte", "Trier", "Renommer"], "Les autres labels sont ignorés pour l'appariement."], ["Une division renvoie du vide : cause probable ?", ["Les labels des deux côtés ne correspondent pas", "Le disque est plein", "Prometheus est arrêté", "La requête est trop longue"], "Aucune erreur n'est signalée."]]
},
{
  t: "Histogrammes et percentiles", goal: "Calculer une latence au 90e percentile avec histogram_quantile.",
  setup: CONF('  - job_name: prometheus\n    static_configs:\n      - targets: ["localhost:9090"]\n', '2s') + "\nstart_ne; start_prom\n(while true; do curl -s 'localhost:9090/api/v1/query?query=up' >/dev/null; sleep 0.05; done &)\nsleep 16", init: { cibles: ["node_exporter : localhost:9100", "Prometheus lui-même : localhost:9090"], prom: ["Prometheus : collecte toutes les 2 s"], sorties: [] },
  steps: [
    T("Une moyenne de latence **cache les cas lents**. Un **histogramme** compte les requêtes dans des **tranches** (buckets) de durée : « combien de requêtes ont pris moins de 0,1 s, moins de 0,5 s… ». On en déduit des **percentiles**. Prometheus mesure ses propres requêtes HTTP : on s'en sert, en lui envoyant du trafic en tâche de fond."),
    { say: "Les buckets sont **cumulatifs** : chaque `le` (« inférieur ou égal à ») contient aussi tous les précédents. Le dernier, `+Inf`, contient toutes les requêtes.", ...M('prometheus_http_request_duration_seconds_bucket{handler="/api/v1/query"}'), sub: [[/ => \d[\d.e+-]*/, ' => N']], title: "Les buckets" },
    { say: "Deux autres séries accompagnent chaque histogramme : `_count` (nombre d'observations) et `_sum` (somme des durées).", ...M('prometheus_http_request_duration_seconds_count{handler="/api/v1/query"}'), sub: [[/ => \d+/, ' => N']], title: "Count" },
    { say: "La **durée moyenne** : débit de la somme divisé par le débit du nombre de requêtes.", ...M('rate(prometheus_http_request_duration_seconds_sum{handler="/api/v1/query"}[10s]) / rate(prometheus_http_request_duration_seconds_count{handler="/api/v1/query"}[10s])'), title: "Durée moyenne" },
    { say: "`histogram_quantile(0.9, …)` estime le **90e percentile** : 90 % des requêtes sont plus rapides que cette valeur. On agrège les buckets par `le` avant le calcul.", ...M('histogram_quantile(0.9, sum by (le) (rate(prometheus_http_request_duration_seconds_bucket{handler="/api/v1/query"}[10s])))'), title: "Percentile 90" },
    { say: "Le **99e percentile** (`0.99`) montre la queue lente, ce que vivent les utilisateurs les moins chanceux.", ...M('histogram_quantile(0.99, sum by (le) (rate(prometheus_http_request_duration_seconds_bucket{handler="/api/v1/query"}[10s])))'), title: "Percentile 99" },
    T("**Piège** : un percentile n'est qu'une **estimation** : la précision dépend des limites de buckets choisies. Si tes requêtes se concentrent entre deux limites, l'estimation est grossière : place les limites autour de ton objectif de latence (SLO). On peut agréger des histogrammes entre serveurs, pas des percentiles déjà calculés.")
  ],
  recap: ["Un histogramme = buckets `_bucket{le=…}` + `_sum` + `_count`.", "`histogram_quantile(0.9, sum by (le) (rate(..._bucket[5m])))` estime un percentile.", "Les percentiles sont des estimations : choisis les buckets autour de ton objectif."],
  quiz: [["Pourquoi préférer un percentile à une moyenne ?", ["La moyenne cache les requêtes lentes", "Il est plus rapide à calculer", "Il est plus précis", "Il est obligatoire"], "p99 montre la queue lente."], ["Que contient le bucket +Inf ?", ["Toutes les observations", "Les plus lentes seulement", "Les erreurs", "Rien"], "Les buckets sont cumulatifs."], ["Peut-on moyenner des percentiles de plusieurs serveurs ?", ["Non, il faut agréger les buckets", "Oui toujours", "Seulement p50", "Seulement la nuit"], "Agrège les buckets puis calcule le percentile."]]
},
{
  t: "Requêtes types pour une machine", goal: "Écrire les requêtes classiques : CPU, mémoire, disque, réseau.",
  setup: SETUP, init: INIT,
  steps: [
    T("Voici les requêtes à connaître pour surveiller un serveur Linux avec node_exporter. Chacune mélange ce qu'on vient d'apprendre : `rate`, `avg`, ratios, `predict_linear`."),
    { say: "**CPU utilisé en %** : 100 moins la part de temps `idle` moyenne sur les cœurs.", ...M('100 * (1 - avg(rate(node_cpu_seconds_total{mode="idle"}[10s])))'), title: "CPU en %" },
    { say: "**Mémoire utilisée en %** : on part de `MemAvailable`, qui tient compte du cache récupérable (plus fiable que « libre »).", ...M('100 * (1 - node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)'), title: "Mémoire en %" },
    { say: "**Charge par cœur** : une valeur proche de 1 signifie que la machine est pleinement occupée ; au-dessus, des processus attendent.", ...M('node_load1 / scalar(count(count by (cpu) (node_cpu_seconds_total)))'), title: "Charge par cœur" },
    { say: "**Débit réseau entrant** en octets par seconde, sur l'interface `eth0`.", ...M('rate(node_network_receive_bytes_total{device="eth0"}[10s])'), title: "Réseau" },
    { say: "**Disque utilisé en %** : sur un vrai serveur on cible le point de montage voulu (`mountpoint=\"/\"`) et on exclut les systèmes de fichiers virtuels (`fstype!~\"tmpfs|overlay\"`). Ici, un montage du conteneur.", ...M('100 * (1 - node_filesystem_avail_bytes{mountpoint="/etc/hosts"} / node_filesystem_size_bytes{mountpoint="/etc/hosts"})'), title: "Disque en %" },
    T("**Piège** : le `CPU %` ci-dessus compte **tout** ce qui n'est pas `idle`, y compris l'attente du disque (`iowait`) et le temps pris par les autres machines virtuelles (`steal`) : une machine peut sembler occupée alors qu'elle ne fait qu'attendre. Garde la requête `rate(node_cpu_seconds_total{mode=\"iowait\"}[5m])` sous la main. Et pour une alerte, ne te base jamais sur un seul instantané : utilise `for:` (leçon sur les alertes).")
  ],
  recap: ["CPU % : `100 * (1 - avg(rate(...{mode=\"idle\"}[5m])))`.", "Mémoire % : `100 * (1 - MemAvailable / MemTotal)` ; charge par cœur : `load1 / nombre de cœurs`.", "Réseau : `rate(node_network_receive_bytes_total[5m])` ; disque : ratio `avail / size`."],
  quiz: [["Quelle métrique mémoire est la plus fiable pour « disponible » ?", ["MemAvailable", "MemFree", "Cached", "SwapFree"], "Elle inclut le cache récupérable."], ["Que signifie une charge par cœur supérieure à 1 ?", ["Des processus attendent leur tour", "La machine est inactive", "Le disque est plein", "Le réseau est saturé"], "La machine est saturée."], ["Comment obtenir un débit réseau ?", ["rate() sur un compteur d'octets", "La valeur brute", "avg_over_time", "delta sans rate"], "Les octets échangés forment un compteur."]]
}
];
