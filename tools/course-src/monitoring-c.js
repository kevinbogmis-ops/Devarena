// Monitoring, leçons 14 à 17 : exposer ses propres métriques et découvrir les cibles.
const { CONF } = require('./monitoring-lib.js');
const T = (say, z) => (z ? { say, z } : { say });
const Q = (e) => `promtool query instant http://localhost:9090 '${e}'`;
const M = (e) => ({ cmd: Q(e), m: '^promtool query instant http://localhost:9090 .+$' });
const APP = `cat > app.py <<'EOF'
from http.server import BaseHTTPRequestHandler, HTTPServer

compteur = {}

class H(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/metrics":
            lignes = ["# HELP app_requetes_total Requêtes reçues, par chemin.",
                      "# TYPE app_requetes_total counter"]
            for chemin, n in compteur.items():
                lignes.append('app_requetes_total{chemin="%s"} %d' % (chemin, n))
            corps = "\\n".join(lignes) + "\\n"
        else:
            compteur[self.path] = compteur.get(self.path, 0) + 1
            corps = "ok\\n"
        self.send_response(200)
        self.send_header("Content-Type", "text/plain; version=0.0.4")
        self.end_headers()
        self.wfile.write(corps.encode())

    def log_message(self, *a):
        pass

HTTPServer(("127.0.0.1", 8000), H).serve_forever()
EOF`;
module.exports = [
{
  t: "Le collecteur textfile : publier une métrique depuis un script", goal: "Exposer l'état d'une tâche (sauvegarde) sans écrire de serveur.",
  setup: "mkdir -p textfile",
  init: { cibles: ["node_exporter : localhost:9100"], prom: [], sorties: [] },
  steps: [
    T("Tout n'a pas besoin d'un exporter dédié. Pour un **script** (sauvegarde, cron), `node_exporter` propose le collecteur **textfile** : le script écrit un fichier `.prom` dans un dossier surveillé, et l'exporter republie son contenu."),
    { say: "Le script écrit la date de la dernière sauvegarde réussie. **Il écrit d'abord un fichier temporaire puis le renomme** : l'exporter ne lit jamais un fichier à moitié écrit.", cmd: "cat > sauvegarde.sh <<'EOF'\n#!/bin/bash\nf=textfile/sauvegarde.prom\ncat > \"$f.tmp\" <<METRIC\n# HELP sauvegarde_derniere_reussite_timestamp_seconds Date de la derniere sauvegarde reussie.\n# TYPE sauvegarde_derniere_reussite_timestamp_seconds gauge\nsauvegarde_derniere_reussite_timestamp_seconds $(date +%s)\nMETRIC\nmv \"$f.tmp\" \"$f\"\nEOF", z: { cibles: ["node_exporter : localhost:9100", "sauvegarde.sh → textfile/"] }, title: "Écrire le script" },
    { say: "On l'exécute puis on regarde le fichier produit : c'est le format d'exposition habituel.", cmd: "bash sauvegarde.sh && cat textfile/sauvegarde.prom", sub: [[/\d{10}$/, '1797000000']], title: "Produire la métrique" },
    { say: "On démarre `node_exporter` en lui indiquant le dossier avec `--collector.textfile.directory`.", cmd: "node_exporter --collector.textfile.directory=textfile > /tmp/ne.log 2>&1 &", m: "^node_exporter --collector\\.textfile\\.directory[ =]textfile.*$", after: "wait_http localhost:9100/metrics", title: "Activer le collecteur" },
    { say: "La métrique du script apparaît parmi celles de la machine.", cmd: "curl -s localhost:9100/metrics | grep '^sauvegarde_'", sub: [[/ \S+$/, ' 1.797e+09']], m: "^curl -s localhost:9100/metrics \\| grep .+sauvegarde.*$", title: "Elle est publiée" },
    { say: "L'exporter signale aussi si la lecture du dossier a réussi, et la date de modification de chaque fichier : de quoi détecter un script qui ne tourne plus.", cmd: "curl -s localhost:9100/metrics | grep -E '^node_textfile_(scrape_error|mtime_seconds\\{file)'", sub: [[/(mtime_seconds\{[^}]*\}) .*$/, '$1 1.797e+09']], title: "Surveiller le collecteur" },
    T("**Piège** : si le script plante, l'ancien fichier **reste** et la métrique garde sa dernière valeur : elle paraît saine alors que plus rien n'est mis à jour. C'est pourquoi on publie une **date** (`..._timestamp_seconds`) et on alerte sur `time() - date > seuil`, plutôt qu'un simple état « réussi ».")
  ],
  recap: ["Le collecteur textfile republie les fichiers `*.prom` d'un dossier (`--collector.textfile.directory`).", "Écrire dans un fichier temporaire puis `mv` (écriture atomique).", "Publier une date de dernière réussite et alerter sur son ancienneté."],
  quiz: [["Pourquoi écrire puis renommer le fichier ?", ["Éviter qu'il soit lu à moitié écrit", "Gagner du temps", "Compresser", "Le chiffrer"], "Le renommage est atomique."], ["Quelle métrique publier pour une sauvegarde ?", ["La date de dernière réussite", "Un booléen « ok »", "Le nom du script", "Le nombre de fichiers"], "Une date permet de détecter un script arrêté."], ["Quel indicateur montre qu'un fichier n'est plus mis à jour ?", ["node_textfile_mtime_seconds", "up", "node_load1", "node_uname_info"], "Il donne la date de modification."]]
},
{
  t: "Une application qui expose /metrics", goal: "Faire exposer ses propres compteurs à une application et les collecter.",
  setup: CONF('', '2s') + "\n" + APP + "\nstart_ne; start_prom",
  init: { cibles: ["node_exporter : localhost:9100"], prom: ["Prometheus : collecte toutes les 2 s"], sorties: [] },
  steps: [
    T("Les métriques les plus utiles sont **celles de ton application** : requêtes, erreurs, durées. Il suffit d'exposer un point `/metrics` au format texte, à la main ou avec une **bibliothèque cliente** (Python, Go, Node.js, Java…). Voici une petite application qui compte ses requêtes par chemin."),
    { say: "Le code : un compteur par chemin, et une route `/metrics` qui l'écrit au format Prometheus.", cmd: "cat app.py", max: 30, title: "Le code" },
    { say: "On lance l'application sur le port 8000.", cmd: "python3 app.py > /tmp/app.log 2>&1 &", m: "^python3 app\\.py.*$", after: "wait_http localhost:8000/metrics", z: { cibles: ["node_exporter : localhost:9100", "application : localhost:8000"] }, title: "Démarrer l'application" },
    { say: "On simule du trafic : trois visites de la page d'accueil et une du panier.", cmd: "for p in / / / /panier; do curl -s localhost:8000$p > /dev/null; done; curl -s localhost:8000/metrics", title: "Générer du trafic" },
    { say: "On déclare la nouvelle cible dans `prometheus.yml`.", cmd: "cat >> prometheus.yml <<'EOF'\n  - job_name: app\n    static_configs:\n      - targets: [\"localhost:8000\"]\nEOF", z: { prom: ["Prometheus : jobs node et app"] }, title: "Ajouter le job" },
    { say: "Pas besoin de redémarrer : on **recharge** la configuration à chaud (grâce à `--web.enable-lifecycle`). `promtool check config` aurait pu la valider avant.", cmd: "curl -s -X POST localhost:9090/-/reload", after: "sleep 8", title: "Recharger" },
    { say: "Les compteurs de l'application sont maintenant des séries Prometheus, avec les labels du code et ceux du job.", ...M('app_requetes_total'), title: "Interroger" },
    T("**Piège** : un compteur d'application **repart de zéro** à chaque redémarrage : c'est normal, `rate()` corrige cette remise à zéro. En revanche, ne mets **jamais** une valeur à forte variété en label (identifiant d'utilisateur, URL complète avec paramètres) : chaque valeur crée une série.")
  ],
  recap: ["Une application expose `/metrics` en texte (à la main ou avec une bibliothèque cliente).", "On ajoute un `job` dans `prometheus.yml` et on recharge avec `POST /-/reload`.", "Pas de label à forte variété (utilisateur, URL complète)."],
  quiz: [["Comment recharger la configuration sans redémarrer ?", ["POST /-/reload (avec --web.enable-lifecycle)", "Redémarrer le serveur", "Supprimer le dossier data", "Modifier /etc/hosts"], "L'option lifecycle doit être activée."], ["Que fait rate() après un redémarrage de l'application ?", ["Corrige la remise à zéro du compteur", "Renvoie une erreur", "Efface l'historique", "Double la valeur"], "Il détecte la baisse et la traite comme une remise à zéro."], ["Quel label éviter ?", ["Un identifiant d'utilisateur", "Le code de statut", "Le nom de l'endpoint", "L'environnement"], "Trop de valeurs différentes créent trop de séries."]]
},
{
  t: "Noms, unités et cardinalité", goal: "Écrire de bonnes métriques et repérer celles qui coûtent trop cher.",
  setup: CONF('', '2s') + `
mkdir -p textfile
{ echo '# HELP demo_requetes_total Requetes par utilisateur.'; echo '# TYPE demo_requetes_total counter'; for i in $(seq 1 300); do echo "demo_requetes_total{utilisateur=\\"u$i\\"} 1"; done; } > textfile/demo.prom
{ echo '# HELP demo_erreurs_total Erreurs par statut.'; echo '# TYPE demo_erreurs_total counter'; for s in 400 404 500; do echo "demo_erreurs_total{statut=\\"$s\\"} 1"; done; } > textfile/erreurs.prom
printf '# HELP demo_latence_ms Latence.\\n# TYPE demo_latence_ms gauge\\ndemo_latence_ms 12\\n# HELP demo_requetes Requetes.\\n# TYPE demo_requetes counter\\ndemo_requetes 5\\n' > textfile/mauvais.prom
start_ne --collector.textfile.directory=textfile; start_prom; sleep 8`,
  init: { cibles: ["node_exporter + textfile"], prom: ["Prometheus : collecte toutes les 2 s"], sorties: [] },
  steps: [
    T("Chaque **combinaison unique de labels** est une **série** à stocker en mémoire et sur disque : c'est la **cardinalité**. Elle est le premier facteur de coût d'un Prometheus. Ici, deux métriques de démonstration : l'une avec un label `utilisateur` (300 valeurs), l'autre avec un label `statut` (3 valeurs)."),
    { say: "Avec `utilisateur`, une seule métrique crée **300 séries**.", ...M('count(demo_requetes_total)'), title: "Label à forte variété" },
    { say: "Avec `statut`, la même idée n'en crée que **3**.", ...M('count(demo_erreurs_total)'), title: "Label à faible variété" },
    { say: "Pour repérer les métriques les plus coûteuses d'un serveur réel, l'API `status/tsdb` classe les noms de métriques par nombre de séries. La nôtre arrive en tête.", cmd: "curl -s localhost:9090/api/v1/status/tsdb | jq -r '.data.seriesCountByMetricName[0:3][] | \"\\(.name) \\(.value)\"'", m: "^curl -s localhost:9090/api/v1/status/tsdb.*$", title: "Les plus grosses métriques" },
    { say: "`promtool check metrics` **lint** une sortie `/metrics` selon les conventions : ici il repère deux métriques mal nommées (`demo_latence_ms` et `demo_requetes`).", cmd: "curl -s localhost:9100/metrics | grep -E 'demo_(latence|requetes)' | promtool check metrics", m: "^curl -s localhost:9100/metrics .*promtool check metrics$", title: "Vérifier les conventions" },
    T("**Les conventions de nommage** : `snake_case`, un préfixe d'application (`app_`), l'**unité de base** en suffixe (`_seconds`, `_bytes`), `_total` pour un compteur, un nom qui ne dépend pas des labels. Mauvais : `temps_reponse_ms`. Bon : `app_requete_duree_seconds`."),
    T("**Piège** : la cardinalité se **multiplie** : 3 statuts × 50 chemins × 100 instances = 15 000 séries pour une seule métrique. Réfléchis au produit des valeurs avant d'ajouter un label, et mets l'identité fine (utilisateur, identifiant de requête) dans les **journaux**, pas dans les métriques.")
  ],
  recap: ["Cardinalité = nombre de séries ; chaque combinaison de labels en crée une.", "`/api/v1/status/tsdb` et `promtool check metrics` repèrent les excès et les écarts de convention.", "Noms : snake_case, unité de base, `_total` pour les compteurs ; identité fine dans les journaux."],
  quiz: [["Que devient le nombre de séries si on ajoute un label à 100 valeurs ?", ["Il est multiplié par 100", "Il augmente de 100", "Il ne change pas", "Il est divisé par 100"], "La cardinalité se multiplie."], ["Quel est le bon nom pour une durée ?", ["app_requete_duree_seconds", "duree_ms", "tempsReponse", "latence"], "Unité de base, snake_case, préfixe."], ["Où mettre l'identifiant d'une requête ?", ["Dans les journaux", "Dans un label de métrique", "Dans le nom de la métrique", "Dans l'unité"], "Les métriques agrègent, les journaux détaillent."]]
}
];
