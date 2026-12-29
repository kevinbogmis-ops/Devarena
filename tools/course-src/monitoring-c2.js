// Monitoring, leçon 17 : découverte de cibles et relabeling.
const T = (say, z) => (z ? { say, z } : { say });
const Q = (e) => `promtool query instant http://localhost:9090 '${e}'`;
const M = (e) => ({ cmd: Q(e), m: '^promtool query instant http://localhost:9090 .+$' });
module.exports = [
{
  t: "Découverte de cibles et relabeling", goal: "Ajouter des cibles sans redémarrer, et transformer les labels.",
  setup: `cat > cibles.json <<'EOF'
[ { "targets": ["localhost:9100"], "labels": { "env": "prod" } } ]
EOF
cat > prometheus.yml <<'EOF'
global:
  scrape_interval: 2s
scrape_configs:
  - job_name: nodes
    file_sd_configs:
      - files: ["cibles.json"]
        refresh_interval: 5s
    relabel_configs:
      - source_labels: [__address__]
        regex: "localhost:(.*)"
        target_label: port
        replacement: "$1"
    metric_relabel_configs:
      - source_labels: [__name__]
        regex: "go_.*"
        action: drop
  - job_name: prometheus
    static_configs:
      - targets: ["localhost:9090"]
EOF
start_ne; NEPORT=9101 start_ne --web.listen-address=:9101; start_prom; sleep 10`,
  init: { cibles: ["cibles.json : localhost:9100 (prod)"], prom: ["découverte par fichier (file_sd)"], sorties: [] },
  steps: [
    T("Écrire chaque cible à la main dans `prometheus.yml` ne tient pas dès qu'il y a des dizaines de serveurs. La **découverte de services** permet de les lire ailleurs : Kubernetes, AWS, DNS, ou simplement un **fichier** (`file_sd_configs`) qu'un script ou un outil de déploiement met à jour. Prometheus le relit tout seul."),
    { say: "Le fichier de cibles : une liste de groupes, chacun avec ses adresses et ses labels.", cmd: "cat cibles.json", title: "Le fichier de cibles" },
    { say: "Pour l'instant, une seule cible est suivie.", cmd: "curl -s localhost:9090/api/v1/targets | jq -r '.data.activeTargets[] | select(.labels.job==\"nodes\") | .labels.instance'", m: "^curl -s localhost:9090/api/v1/targets.*$", title: "Une cible" },
    { say: "On ajoute un second serveur **dans le fichier seulement**, sans toucher à Prometheus. Il surveille le fichier et le relit dès qu'il change ; `refresh_interval` fixe une relecture régulière, par sécurité.", cmd: "cat > cibles.json <<'EOF'\n[ { \"targets\": [\"localhost:9100\", \"localhost:9101\"], \"labels\": { \"env\": \"prod\" } } ]\nEOF", after: "sleep 9", z: { cibles: ["cibles.json : 9100 et 9101 (prod)"] }, title: "Ajouter une cible" },
    { say: "La seconde cible est apparue, sans rechargement ni redémarrage.", cmd: "curl -s localhost:9090/api/v1/targets | jq -r '.data.activeTargets[] | select(.labels.job==\"nodes\") | .labels.instance' | sort", m: "^curl -s localhost:9090/api/v1/targets.*$", title: "Deux cibles" },
    { say: "Le **relabeling** transforme les labels **avant** la collecte (`relabel_configs`). Ici, une règle extrait le port de l'adresse dans un nouveau label `port`.", ...M('up{job="nodes"}'), title: "Un label calculé" },
    { say: "`metric_relabel_configs` agit **après** la collecte, sur chaque série : ici on a **supprimé** (`drop`) toutes les métriques `go_*` du job `nodes`. Le job `prometheus`, lui, les conserve.", ...M('count({__name__=~"go_.*", job="prometheus"})'), title: "Séries conservées" },
    { say: "Pour le job `nodes`, aucune série `go_*` : la requête ne renvoie rien (`or vector(0)` force un zéro lisible).", ...M('count({__name__=~"go_.*", job="nodes"}) or vector(0)'), title: "Séries supprimées" },
    T("**Piège** : le relabeling **avant** collecte (`relabel_configs`) agit sur les **cibles** et leurs labels `__meta_*` ; le relabeling **après** (`metric_relabel_configs`) agit sur les **séries** reçues. Les confondre est l'erreur classique. Un label qui commence par `__` est retiré dès que le relabeling des cibles est terminé.")
  ],
  recap: ["`file_sd_configs` relit un fichier de cibles : ajouter un serveur ne demande aucun redémarrage.", "`relabel_configs` : avant collecte, sur les cibles ; `metric_relabel_configs` : après, sur les séries.", "Les labels `__...` sont internes et disparaissent après la collecte."],
  quiz: [["À quoi sert file_sd_configs ?", ["Lire la liste des cibles dans un fichier relu automatiquement", "Stocker les données", "Envoyer des alertes", "Chiffrer le trafic"], "Un outil peut ainsi mettre à jour la liste."], ["Que fait metric_relabel_configs avec action: drop ?", ["Supprime des séries après la collecte", "Supprime des cibles", "Redémarre l'exporter", "Renomme le job"], "Pratique pour réduire la cardinalité."], ["Quand agit relabel_configs ?", ["Avant la collecte, sur les cibles", "Après le stockage", "Sur les alertes", "Sur Grafana"], "Il ajuste les labels de la cible avant le scrape."]]
}
];
