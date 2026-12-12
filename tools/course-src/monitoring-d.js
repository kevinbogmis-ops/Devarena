// Monitoring, leçons 18 à 21 : règles d'enregistrement, alertes, Alertmanager, silences.
const T = (say, z) => (z ? { say, z } : { say });
const Q = (e) => `promtool query instant http://localhost:9090 '${e}'`;
const M = (e) => ({ cmd: Q(e), m: '^promtool query instant http://localhost:9090 .+$' });
const TS = [/\d{4}-\d\d-\d\d \d\d:\d\d:\d\d \w+/g, '2026-12-12 12:00:00 UTC'];

const DEUX = `cat > prometheus.yml <<'EOF'
global:
  scrape_interval: 2s
  evaluation_interval: 2s
scrape_configs:
  - job_name: nodes
    static_configs:
      - targets: ["localhost:9100", "localhost:9101"]
EOF`;
const STACK = `cat > prometheus.yml <<'EOF'
global:
  scrape_interval: 2s
  evaluation_interval: 2s
alerting:
  alertmanagers:
    - static_configs:
        - targets: ["localhost:9093"]
rule_files:
  - alertes.yml
scrape_configs:
  - job_name: nodes
    static_configs:
      - targets: ["localhost:9100", "localhost:9101"]
EOF
cat > alertes.yml <<'EOF'
groups:
  - name: disponibilite
    rules:
      - alert: InstanceDown
        expr: up == 0
        for: 4s
        labels:
          severity: critical
        annotations:
          summary: "{{ $labels.instance }} ne répond plus"
EOF
cat > recepteur.py <<'EOF'
from http.server import BaseHTTPRequestHandler, HTTPServer

class H(BaseHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        with open("/tmp/webhook.log", "a") as f:
            f.write(self.rfile.read(n).decode() + "\\n")
        self.send_response(200)
        self.end_headers()

    def log_message(self, *a):
        pass

HTTPServer(("127.0.0.1", 5001), H).serve_forever()
EOF
(python3 recepteur.py >/dev/null 2>&1 &)
cat > alertmanager.yml <<'EOF'
route:
  receiver: equipe
  group_by: [alertname]
  group_wait: 3s
  group_interval: 10s
  repeat_interval: 1h
receivers:
  - name: equipe
    webhook_configs:
      - url: http://localhost:5001/
inhibit_rules:
  - source_matchers: ['severity="critical"']
    target_matchers: ['severity="warning"']
    equal: ['instance']
EOF`;
const START = "start_ne; NEPORT=9101 start_ne --web.listen-address=:9101";
const ZI = { cibles: ["localhost:9100", "localhost:9101"], prom: ["Prometheus : collecte toutes les 2 s"], sorties: [] };
module.exports = [
{
  t: "Règles d'enregistrement", goal: "Précalculer une requête coûteuse sous forme d'une nouvelle série.",
  setup: DEUX + "\nstart_ne; start_prom\n(timeout 300 sh -c 'while :; do :; done' >/dev/null 2>&1 &)\nsleep 12",
  init: { cibles: ["node_exporter : localhost:9100"], prom: ["Prometheus : collecte toutes les 2 s"], sorties: [] },
  steps: [
    T("Certaines requêtes sont **lourdes** (agrégation sur des milliers de séries) ou **répétées** à chaque rafraîchissement d'un tableau de bord. Une **règle d'enregistrement** (recording rule) évalue la requête à intervalle régulier et **stocke le résultat** comme une nouvelle série, prête à lire."),
    { say: "On écrit une règle dans un fichier. Le nom suit la convention `niveau:métrique:opérations` : ici l'utilisation CPU, par instance, sous forme de ratio.", cmd: "cat > regles.yml <<'EOF'\ngroups:\n  - name: machine\n    interval: 2s\n    rules:\n      - record: instance:cpu_utilisation:ratio\n        expr: 1 - avg by (instance) (rate(node_cpu_seconds_total{mode=\"idle\"}[10s]))\nEOF", z: { prom: ["Prometheus : collecte toutes les 2 s", "regles.yml : 1 règle d'enregistrement"] }, title: "Écrire la règle" },
    { say: "`promtool check rules` vérifie la syntaxe **et** les expressions PromQL.", cmd: "promtool check rules regles.yml", sub: [[/^\s+SUCCESS:/, 'SUCCESS:']], title: "Vérifier" },
    { say: "On déclare le fichier dans la configuration avec `rule_files`, puis on recharge à chaud.", cmd: "cat >> prometheus.yml <<'EOF'\nrule_files:\n  - regles.yml\nEOF", title: "Déclarer le fichier" },
    { say: "Rechargement de la configuration, puis quelques secondes pour la première évaluation.", cmd: "curl -s -X POST localhost:9090/-/reload", after: "sleep 8", title: "Recharger" },
    { say: "La nouvelle série existe : on la lit comme n'importe quelle métrique. Une boucle occupe un cœur de ce laboratoire, d'où une valeur non nulle.", ...M('instance:cpu_utilisation:ratio'), title: "La série enregistrée" },
    { say: "L'API des règles indique leur état de santé et le temps d'évaluation.", cmd: "curl -s localhost:9090/api/v1/rules | jq -r '.data.groups[0].rules[0] | [.name, .health] | @tsv'", m: "^curl -s localhost:9090/api/v1/rules.*$", title: "État de la règle" },
    T("**Piège** : ne précalcule pas tout. Chaque règle ajoute une série à stocker et une évaluation à chaque cycle. Réserve-les aux requêtes **lourdes** ou **partagées** (tableaux de bord, alertes). Et en changeant le nom d'une règle, l'ancienne série reste en place jusqu'à la fin de la rétention.")
  ],
  recap: ["Une règle d'enregistrement stocke le résultat d'une requête sous un nouveau nom (`record:`).", "Convention `niveau:métrique:opérations` ; `promtool check rules` vérifie le fichier.", "On la déclare dans `rule_files` puis on recharge ; à réserver aux requêtes lourdes ou partagées."],
  quiz: [["À quoi sert une règle d'enregistrement ?", ["Précalculer une requête coûteuse en nouvelle série", "Envoyer une alerte", "Supprimer des séries", "Chiffrer les données"], "On lit ensuite la série précalculée."], ["Quel outil vérifie un fichier de règles ?", ["promtool check rules", "amtool check-config", "prometheus --check", "grafana-cli"], "Il valide aussi les expressions."], ["Quelle convention de nom ?", ["niveau:métrique:opérations", "metrique.valeur", "CamelCase", "nom-court"], "Ex. instance:cpu_utilisation:ratio."]]
},
{
  t: "Règles d'alerte : seuils, durée et états", goal: "Écrire une alerte et suivre ses états pending et firing.",
  setup: DEUX + "\n" + START + "; start_prom; sleep 8",
  init: ZI,
  steps: [
    T("Une **règle d'alerte** est une requête PromQL qui, quand elle renvoie quelque chose, déclenche une alerte. Elle a un **nom**, une **expression**, une durée `for` (la condition doit rester vraie ce temps-là), des **labels** (pour le routage) et des **annotations** (texte lisible). États : `inactive` → `pending` (condition vraie, durée pas écoulée) → `firing` (envoyée)."),
    { say: "On écrit l'alerte la plus utile : une cible ne répond plus. `for: 10s` évite de réveiller quelqu'un pour une micro-coupure (en production, on prend plutôt 5 minutes).", cmd: "cat > alertes.yml <<'EOF'\ngroups:\n  - name: disponibilite\n    rules:\n      - alert: InstanceDown\n        expr: up == 0\n        for: 10s\n        labels:\n          severity: critical\n        annotations:\n          summary: \"{{ $labels.instance }} ne répond plus\"\nEOF", z: { sorties: ["alertes.yml : InstanceDown (up == 0, 10 s)"] }, title: "Écrire l'alerte" },
    { say: "Vérification de la syntaxe.", cmd: "promtool check rules alertes.yml", sub: [[/^\s+SUCCESS:/, 'SUCCESS:']], title: "Vérifier" },
    { say: "On l'active et on recharge.", cmd: "cat >> prometheus.yml <<'EOF'\nrule_files:\n  - alertes.yml\nEOF", title: "Activer" },
    { say: "Rechargement à chaud de la configuration, puis quelques secondes pour la première évaluation.", cmd: "curl -s -X POST localhost:9090/-/reload", after: "sleep 5", title: "Recharger" },
    { say: "Rien ne se passe tant que tout va bien : la liste des alertes actives est vide.", cmd: "curl -s localhost:9090/api/v1/alerts | jq '.data.alerts | length'", m: "^curl -s localhost:9090/api/v1/alerts.*$", title: "Pas d'alerte" },
    { say: "On **arrête** le second exporter. Au bout d'une collecte, `up == 0` est vrai : l'alerte passe en `pending`, car les 10 secondes ne sont pas écoulées.", cmd: "pkill -f 'listen-address=:9101'", after: "sleep 6", z: { cibles: ["localhost:9100", "localhost:9101 : arrêtée"] }, title: "Une cible tombe" },
    { say: "L'état est `pending`.", cmd: "curl -s localhost:9090/api/v1/alerts | jq -r '.data.alerts[] | [.labels.alertname, .labels.instance, .state] | @tsv'", m: "^curl -s localhost:9090/api/v1/alerts.*$", z: { sorties: ["InstanceDown 9101 : pending"] }, title: "pending" },
    { say: "Après la durée `for`, elle passe en `firing` : c'est l'état qui déclenche l'envoi vers Alertmanager.", cmd: "sleep 12; curl -s localhost:9090/api/v1/alerts | jq -r '.data.alerts[] | [.labels.alertname, .labels.instance, .state] | @tsv'", m: "^.curl -s localhost:9090/api/v1/alerts.$", z: { sorties: ["InstanceDown 9101 : firing"] }, title: "firing" },
    T("**Piège** : sans `for`, la moindre fluctuation déclenche une alerte (flapping). À l'inverse, un `for` trop long retarde la détection. Écris des alertes sur des **symptômes** qui touchent l'utilisateur (erreurs, latence) plutôt que sur chaque cause possible, et ajoute `summary` et un lien de procédure (runbook) en annotation.")
  ],
  recap: ["Règle d'alerte : `alert`, `expr`, `for`, `labels`, `annotations`.", "États : inactive → pending (condition vraie) → firing (durée `for` écoulée).", "`for` évite les fausses alertes ; alerte sur des symptômes, pas sur chaque cause."],
  quiz: [["Que signifie l'état pending ?", ["La condition est vraie mais la durée for n'est pas écoulée", "L'alerte est envoyée", "L'alerte est résolue", "La règle est invalide"], "À la fin de for, elle devient firing."], ["À quoi sert for ?", ["Éviter les alertes sur des fluctuations brèves", "Définir le destinataire", "Choisir la sévérité", "Accélérer l'évaluation"], "La condition doit durer."], ["Où met-on le texte lisible de l'alerte ?", ["Dans les annotations", "Dans le nom de la règle", "Dans for", "Dans expr"], "Les labels servent au routage, les annotations au texte."]]
},
{
  t: "Alertmanager : regrouper, router, notifier", goal: "Faire parvenir une alerte déclenchée à un destinataire.",
  setup: STACK + "\n" + START + "; start_prom; sleep 5",
  init: ZI,
  steps: [
    T("Prometheus **détecte** ; il n'envoie ni courriel ni message. Il transmet les alertes à **Alertmanager**, qui les **regroupe** (dix alertes du même incident = une notification), les **route** vers le bon destinataire selon leurs labels, et gère répétitions, silences et inhibitions."),
    { say: "Prometheus connaît Alertmanager par le bloc `alerting` de sa configuration (déjà présent dans ce laboratoire).", cmd: "grep -A4 '^alerting' prometheus.yml", title: "Le lien avec Prometheus" },
    { say: "Le fichier d'Alertmanager : un **arbre de routage** (`route`) et des **récepteurs** (`receivers`). `group_by` regroupe par nom d'alerte, `group_wait` attend un peu avant le premier envoi pour grouper les alertes qui arrivent ensemble. Ici le récepteur est un simple webhook local qui enregistre ce qu'il reçoit (en vrai : courriel, Slack, PagerDuty).", cmd: "cat alertmanager.yml", max: 20, title: "La configuration" },
    { say: "`amtool` (fourni avec Alertmanager) vérifie le fichier.", cmd: "amtool check-config alertmanager.yml", title: "Vérifier" },
    { say: "On démarre Alertmanager (port 9093).", cmd: "alertmanager --config.file=alertmanager.yml > /tmp/am.log 2>&1 &", m: "^alertmanager --config\\.file[ =]alertmanager\\.yml.*$", after: "wait_http localhost:9093/-/ready", z: { sorties: ["Alertmanager :9093 → webhook"] }, title: "Démarrer" },
    { say: "On arrête une cible : Prometheus passe l'alerte en `firing`, la transmet, et Alertmanager l'accueille.", cmd: "pkill -f 'listen-address=:9101'; sleep 16; amtool alert query --alertmanager.url=http://localhost:9093", sub: [TS], m: "^.amtool alert query.$", z: { cibles: ["localhost:9100", "localhost:9101 : arrêtée"] }, title: "L'alerte arrive" },
    { say: "Le récepteur a bien reçu la notification : un seul message JSON, groupé, avec l'état `firing` et les labels de l'alerte.", cmd: "jq -c '{status, groupLabels, alertes: [.alerts[].labels.instance]}' /tmp/webhook.log", sub: [], title: "La notification reçue" },
    T("**Piège** : si Alertmanager est inaccessible, **les alertes ne partent nulle part** et Prometheus ne vous prévient pas. Surveille donc la surveillance : une alerte « Watchdog » qui est **toujours** active, et un contrôle externe qui prévient quand elle disparaît. Et garde `repeat_interval` raisonnable (heures) pour ne pas harceler l'équipe.")
  ],
  recap: ["Prometheus détecte, Alertmanager regroupe, route et notifie.", "`route` (arbre, `group_by`, `group_wait`, `repeat_interval`) et `receivers` ; `amtool check-config` valide.", "Surveille la chaîne d'alerte elle-même (alerte Watchdog toujours active)."],
  quiz: [["Quel composant envoie les notifications ?", ["Alertmanager", "node_exporter", "Grafana", "promtool"], "Prometheus ne fait que détecter."], ["Que fait group_by ?", ["Regroupe les alertes en une notification", "Supprime des alertes", "Change la sévérité", "Choisit le port"], "Évite le déluge de messages."], ["Comment vérifier le fichier d'Alertmanager ?", ["amtool check-config", "promtool check rules", "curl /-/ready", "alertmanager --test"], "amtool est son outil en ligne de commande."]]
},
{
  t: "Silences et inhibitions", goal: "Faire taire une alerte pendant une maintenance et éviter les doublons.",
  setup: STACK + "\n" + START + "; start_prom\n(alertmanager --config.file=alertmanager.yml >/tmp/am.log 2>&1 &)\nwait_http localhost:9093/-/ready\npkill -f 'listen-address=:9101'\nsleep 16",
  init: { cibles: ["localhost:9100", "localhost:9101 : arrêtée"], prom: ["Prometheus : collecte toutes les 2 s"], sorties: ["InstanceDown 9101 : firing", "Alertmanager :9093"] },
  steps: [
    T("Pendant une **maintenance**, on sait qu'un serveur est arrêté : recevoir l'alerte est inutile. Un **silence** masque les alertes qui correspondent à des critères, pour une durée donnée. Une **inhibition** (règle de configuration) en supprime d'autres automatiquement quand une alerte plus grave est active."),
    { say: "On dit à `amtool` où se trouve Alertmanager, une fois pour toutes, dans son fichier de configuration.", cmd: "mkdir -p ~/.config/amtool && echo 'alertmanager.url: http://localhost:9093' > ~/.config/amtool/config.yml", title: "Configurer amtool" },
    { say: "L'alerte `InstanceDown` est active depuis l'arrêt de la cible.", cmd: "amtool alert query", sub: [TS], title: "L'alerte est active" },
    { say: "On crée un **silence** d'une heure pour cette alerte, avec un commentaire (obligatoire : qui, pourquoi). La commande affiche l'identifiant du silence.", cmd: "amtool silence add alertname=InstanceDown --comment=\"maintenance du serveur 9101\" --duration=1h", sub: [[/[0-9a-f]{8}-[0-9a-f-]{27}/, '0f3c9a52-1c8e-4d7a-9b61-2e4f6a8d1c35']], z: { sorties: ["InstanceDown 9101 : silencée 1 h"] }, title: "Créer un silence" },
    { say: "Par défaut, `amtool alert query` ne montre plus rien : l'alerte est masquée. `--silenced` affiche aussi les alertes silencées.", cmd: "amtool alert query --silenced", sub: [TS], title: "Alerte masquée" },
    { say: "Le silence se consulte avec `silence query` : critères, fin, auteur, commentaire.", cmd: "amtool silence query", sub: [TS, [/[0-9a-f]{8}-[0-9a-f-]{27}/, '0f3c9a52-1c8e-4d7a-9b61-2e4f6a8d1c35'], [/\broot\b|\S+@\S+/, 'root']], title: "Consulter" },
    { say: "Fin de maintenance : on **expire** le silence plutôt que d'attendre la fin de l'heure (`-q` n'affiche que l'identifiant).", cmd: "amtool silence expire $(amtool silence query -q) && amtool alert query", sub: [TS], m: "^amtool silence expire .+$", title: "Lever le silence" },
    { say: "Les **inhibitions** sont dans `alertmanager.yml` : quand une alerte `critical` est active, les alertes `warning` de la **même instance** sont supprimées, car elles n'apportent rien de plus.", cmd: "grep -A4 inhibit_rules alertmanager.yml", title: "Inhibition" },
    T("**Piège** : un silence **sans date de fin raisonnable** ou oublié masque de vraies pannes pendant des semaines. Mets toujours une durée courte, un commentaire clair, et revois la liste des silences actifs régulièrement. Un silence cache la notification, pas la panne : l'alerte reste visible dans Prometheus.")
  ],
  recap: ["`amtool silence add critère --comment=… --duration=…` masque une alerte ; `silence expire` la rend.", "`amtool alert query [--silenced]` pour voir les alertes ; `amtool silence query` pour les silences.", "Une inhibition (dans `alertmanager.yml`) supprime les alertes moins graves quand une plus grave est active."],
  quiz: [["Quand utiliser un silence ?", ["Pendant une maintenance prévue", "Pour supprimer une alerte définitivement", "Pour changer un seuil", "Pour désactiver Prometheus"], "Il masque temporairement les notifications."], ["Que fait une inhibition ?", ["Supprime des alertes moins graves quand une plus grave est active", "Retarde toutes les alertes", "Chiffre les messages", "Change le port"], "Exemple : critical inhibe warning pour la même instance."], ["Quel risque d'un silence oublié ?", ["Masquer de vraies pannes", "Ralentir Prometheus", "Corrompre les données", "Perdre la configuration"], "D'où une durée courte et un commentaire."]]
}
];
