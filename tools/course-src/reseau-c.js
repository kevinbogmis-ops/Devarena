// Réseau, leçons 30 à 34 (approfondissement ; les leçons 27 à 29 sont reprises de reseau-a/b).
module.exports = [
{
  t: "curl avancé : méthodes, en-têtes, redirections et délais", goal: "Envoyer des requêtes HTTP complètes à une API et comprendre les réponses.",
  setup: `cat > srv.py <<'EOF'
from http.server import BaseHTTPRequestHandler, HTTPServer
import json, time

class H(BaseHTTPRequestHandler):
    def reponse(self, code, corps):
        data = json.dumps(corps, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == '/ancien':
            self.send_response(301)
            self.send_header('Location', '/nouveau')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return
        if self.path == '/lent':
            time.sleep(3)
        if self.path == '/prive' and self.headers.get('Authorization') != 'Bearer secret':
            return self.reponse(401, {'erreur': 'non authentifie'})
        self.reponse(200, {'methode': 'GET', 'chemin': self.path})

    def do_POST(self):
        n = int(self.headers.get('Content-Length', 0))
        self.reponse(201, {'methode': 'POST', 'recu': self.rfile.read(n).decode(), 'type': self.headers.get('Content-Type')})

    def log_message(self, *a):
        pass

HTTPServer(('127.0.0.1', 8080), H).serve_forever()
EOF
(python3 srv.py >/dev/null 2>&1 &)
sleep 1`,
  init: { machine: ["API de test : 127.0.0.1:8080"], reseau: [], flux: [] },
  steps: [
    { say: "Une petite API tourne sur le port 8080. Par défaut, `curl` envoie une requête **GET**. `-s` supprime la barre de progression.", cmd: "curl -s http://127.0.0.1:8080/api", title: "GET" },
    { say: "Pour envoyer des données : `-X POST` choisit la méthode, `-H` ajoute un **en-tête** (ici le type du contenu) et `-d` fournit le corps. Le serveur répond `201 Created` avec ce qu'il a reçu.", cmd: "curl -s -X POST -H \"Content-Type: application/json\" -d '{\"nom\":\"alice\"}' http://127.0.0.1:8080/api", m: "^curl -s -X POST -H .Content-Type: application/json. -d .+ http://127\\.0\\.0\\.1:8080/api$", title: "POST avec un corps JSON" },
    { say: "Cette ressource exige une **authentification**. Sans jeton, le serveur répond **401** ; `-w` n'affiche ici que le code de statut.", cmd: "curl -s -o /dev/null -w \"%{http_code}\\n\" http://127.0.0.1:8080/prive", m: "^curl -s -o /dev/null -w .+ http://127\\.0\\.0\\.1:8080/prive$", title: "401 sans jeton" },
    { say: "Avec l'en-tête `Authorization: Bearer …`, la même requête réussit : **200**. C'est ainsi qu'on appelle la plupart des API (le jeton ici est factice).", cmd: "curl -s -o /dev/null -w \"%{http_code}\\n\" -H \"Authorization: Bearer secret\" http://127.0.0.1:8080/prive", m: "^curl -s -o /dev/null -w .+ -H .Authorization: Bearer secret. http://127\\.0\\.0\\.1:8080/prive$", title: "200 avec jeton" },
    { say: "Une **redirection** (301) indique un nouvel emplacement dans l'en-tête `Location`. `curl` ne la suit pas tout seul : on voit juste la réponse de redirection.", cmd: "curl -si http://127.0.0.1:8080/ancien | head -n 3", m: "^curl -si http://127\\.0\\.0\\.1:8080/ancien( \\| head -n ?\\d+)?$", sub: [[/^Date: .+/, "Date: Thu, 10 Dec 2026 10:00:00 GMT"]], title: "Une redirection" },
    { say: "`-L` suit les redirections jusqu'à la destination finale : on obtient la réponse de `/nouveau`.", cmd: "curl -sL http://127.0.0.1:8080/ancien", title: "Suivre avec -L" },
    { say: "Un serveur lent peut bloquer un script pour toujours. `-m 1` fixe un **délai maximal** de 1 seconde ; `curl` s'arrête avec le code **28** (timeout).", cmd: "curl -s -m 1 http://127.0.0.1:8080/lent; echo \"code curl : $?\"", m: "^curl -s -m ?1 http://127\\.0\\.0\\.1:8080/lent; echo .code curl : \\$\\?.$", title: "Limiter le temps" },
    { say: "**Piège** : `-k` désactive la vérification des certificats HTTPS : pratique pour un test local, dangereux en production (n'importe qui peut se faire passer pour le serveur). Et un jeton passé sur la ligne de commande reste dans l'historique du shell et la liste des processus." }
  ],
  recap: ["`-X` méthode, `-H` en-tête, `-d` corps ; `-w \"%{http_code}\"` affiche le statut.", "`-L` suit les redirections ; `-m` limite la durée (code 28 en cas de dépassement).", "Une API se protège souvent par `Authorization: Bearer <jeton>` ; 401 = non authentifié."],
  quiz: [["Quelle option envoie un corps de requête ?", ["-d", "-o", "-L", "-m"], "`-d` fournit les données, et passe en POST par défaut."], ["Que signifie le code de sortie 28 de curl ?", ["Le délai maximal est dépassé", "Le serveur a répondu 28", "Une redirection a été suivie", "Le certificat est invalide"], "C'est le timeout, déclenché par `-m` ou `--connect-timeout`."], ["Que fait `curl -L` ?", ["Suit les redirections", "Affiche les en-têtes", "Ignore les certificats", "Limite le temps"], "Il se rend à l'adresse indiquée par `Location`."]]
},
{
  t: "Scanner ses propres ports avec nmap", goal: "Découvrir quels ports répondent sur une machine dont on est responsable.",
  setup: `(python3 -m http.server 8080 --bind 127.0.0.1 >/dev/null 2>&1 &)
(python3 -m http.server 9000 --bind 127.0.0.1 >/dev/null 2>&1 &)
sleep 1`,
  init: { machine: ["serveur web : 127.0.0.1:8080", "serveur web : 127.0.0.1:9000"], reseau: [], flux: [] },
  steps: [
    { say: "`nmap` est le scanneur de ports de référence : il teste quels ports d'une machine acceptent des connexions. **Règle d'or : ne scanne que tes propres machines ou celles pour lesquelles tu as une autorisation écrite.** Ici, on se scanne soi-même.", cmd: "ss -tln", title: "Ce qui écoute vraiment" },
    { say: "On demande un état précis pour quelques ports. `open` : un service répond ; `closed` : la machine répond mais rien n'écoute ; `filtered` : un pare-feu ne répond pas.", cmd: "nmap -p 22,80,8080,9000 127.0.0.1", m: "^nmap -p ?22,80,8080,9000 127\\.0\\.0\\.1$", sub: [[/at \d{4}-\d\d-\d\d \d\d:\d\d \w+/, "at 2026-12-12 10:00 UTC"], [/scanned in [\d.]+ seconds/, "scanned in 0.05 seconds"], [/Host is up \(.+\)\./, "Host is up (0.00010s latency)."]], title: "Quelques ports" },
    { say: "`-F` (fast) teste les 100 ports les plus courants : un survol rapide.", cmd: "nmap -F 127.0.0.1", m: "^nmap -F 127\\.0\\.0\\.1$", sub: [[/at \d{4}-\d\d-\d\d \d\d:\d\d \w+/, "at 2026-12-12 10:00 UTC"], [/scanned in [\d.]+ seconds/, "scanned in 0.05 seconds"], [/Host is up \(.+\)\./, "Host is up (0.00010s latency)."], [/Not shown: \d+ closed tcp ports.*/, "Not shown: 98 closed tcp ports (conn-refused)"]], title: "Un survol rapide" },
    { say: "`-sV` interroge les services ouverts pour deviner leur **nom et leur version**. Précieux pour un inventaire (ou pour repérer un logiciel périmé).", cmd: "nmap -sV -p 8080 127.0.0.1", m: "^nmap -sV -p ?8080 127\\.0\\.0\\.1$", sub: [[/at \d{4}-\d\d-\d\d \d\d:\d\d \w+/, "at 2026-12-12 10:00 UTC"], [/scanned in [\d.]+ seconds/, "scanned in 7.00 seconds"], [/Host is up \(.+\)\./, "Host is up (0.00010s latency)."]], title: "Identifier le service" },
    { say: "Pour un résultat lisible par un script : `-oG -` écrit le format « greppable » sur la sortie standard.", cmd: "nmap -p 8080,9000 -oG - 127.0.0.1 | grep Ports", m: "^nmap -p ?8080,9000 -oG - 127\\.0\\.0\\.1( \\| grep .+)?$", title: "Une sortie pour les scripts" },
    { say: "**Piège** : un scan agressif sur un réseau qui n'est pas le tien peut être illégal et déclenche des alertes. Et l'état `filtered` ne signifie pas « fermé » : un pare-feu qui ignore les paquets masque l'état réel du port." }
  ],
  recap: ["`nmap -p ports hôte` donne l'état de ports précis ; `-F` survole les 100 plus courants.", "États : `open`, `closed`, `filtered` (un pare-feu ne répond pas).", "`-sV` identifie le service ; ne scanne que ce que tu as le droit de tester."],
  quiz: [["Que signifie `filtered` ?", ["Un pare-feu empêche de connaître l'état du port", "Le port est ouvert", "Le port est fermé", "Le service est arrêté"], "Aucune réponse n'est reçue : on ne sait pas si un service écoute."], ["Quelle option identifie la version du service ?", ["-sV", "-F", "-p", "-oG"], "`-sV` interroge les ports ouverts pour deviner le logiciel."], ["Quelle est la règle avant de scanner ?", ["Avoir l'autorisation de tester la cible", "Prévenir le fournisseur d'accès", "Utiliser un VPN", "Scanner uniquement la nuit"], "Un scan non autorisé peut être illégal."]]
},
{
  t: "nftables : le pare-feu moderne de Linux", goal: "Créer une table, une chaîne et une règle avec nft, et en observer l'effet.",
  setup: `(python3 -m http.server 8080 --bind 127.0.0.1 >/dev/null 2>&1 &)
sleep 1`,
  init: { machine: ["serveur web : 127.0.0.1:8080"], reseau: ["aucune règle"], flux: [] },
  steps: [
    { say: "**nftables** remplace iptables dans les distributions récentes : une seule commande, `nft`, une syntaxe plus lisible. La structure : une **table** contient des **chaînes**, qui contiennent des **règles**. Au départ, rien : tout passe.", cmd: "nft list ruleset", title: "Aucune règle" },
    { say: "Le serveur web local répond normalement, code 200.", cmd: "curl -s -o /dev/null -w \"%{http_code}\\n\" -m 2 http://127.0.0.1:8080/", m: "^curl -s -o /dev/null -w .+ -m ?2 http://127\\.0\\.0\\.1:8080/$", title: "Avant le filtrage" },
    { say: "On crée une table `filtre` de famille `inet` (IPv4 et IPv6), puis une chaîne `entree` accrochée au point **input** (paquets destinés à cette machine) avec une politique par défaut `accept`.", cmd: "nft add table inet filtre && nft add chain inet filtre entree '{ type filter hook input priority 0 ; policy accept ; }'", m: "^nft add table inet filtre && nft add chain inet filtre entree .+$", z: { reseau: ["table inet filtre", "chaîne entree (input, accept)"] }, title: "Table et chaîne" },
    { say: "Une règle : les paquets TCP à destination du port 8080 sont comptés (`counter`) puis rejetés en silence (`drop`).", cmd: "nft add rule inet filtre entree tcp dport 8080 counter drop", z: { reseau: ["table inet filtre", "chaîne entree (input, accept)", "règle : tcp 8080 → drop"] }, title: "Bloquer un port" },
    { say: "Même requête : elle n'aboutit plus, `curl` abandonne après 2 secondes et affiche `000` (aucune réponse HTTP).", cmd: "curl -s -o /dev/null -w \"%{http_code}\\n\" -m 2 http://127.0.0.1:8080/", m: "^curl -s -o /dev/null -w .+ -m ?2 http://127\\.0\\.0\\.1:8080/$", title: "Après le filtrage" },
    { say: "`nft list ruleset` montre la configuration et le **compteur** : des paquets ont bien été rejetés par notre règle.", cmd: "nft list ruleset", title: "Lire les règles et les compteurs" },
    { say: "`nft flush ruleset` efface tout : la machine est de nouveau ouverte.", cmd: "nft flush ruleset && curl -s -o /dev/null -w \"%{http_code}\\n\" -m 2 http://127.0.0.1:8080/", m: "^nft flush ruleset( && curl .+)?$", z: { reseau: ["aucune règle"] }, title: "Tout effacer" },
    { say: "**Piège** : ces règles vivent **en mémoire** : elles disparaissent au redémarrage tant qu'elles ne sont pas enregistrées (`nft list ruleset > /etc/nftables.conf` puis activation du service `nftables`). Et `flush ruleset` à distance, sur une machine à politique `drop`, peut te couper de ton propre SSH : garde toujours une autre porte." }
  ],
  recap: ["Hiérarchie nftables : table → chaîne → règle.", "`nft add table`, `nft add chain … hook input`, `nft add rule … tcp dport 8080 drop`.", "`nft list ruleset` affiche tout, compteurs compris ; `nft flush ruleset` efface (en mémoire seulement)."],
  quiz: [["Quelle commande liste toutes les règles nftables ?", ["nft list ruleset", "nft show all", "iptables -L", "nft dump"], "`nft list ruleset` montre tables, chaînes, règles et compteurs."], ["À quoi sert un `hook input` ?", ["Filtrer les paquets destinés à la machine", "Filtrer les paquets en transit", "Filtrer les paquets sortants", "Journaliser le DNS"], "`input` concerne le trafic entrant vers la machine."], ["Les règles survivent-elles à un redémarrage ?", ["Non, sauf si on les enregistre", "Oui, toujours", "Seulement en IPv6", "Seulement avec drop"], "Elles sont chargées en mémoire par `nft`."]]
},
{
  t: "tc netem : simuler la latence et la perte de paquets", goal: "Dégrader volontairement une interface pour tester une application face à un mauvais réseau.",
  post: "tc qdisc del dev lo root 2>/dev/null",
  init: { machine: ["interface lo"], reseau: [], flux: [] },
  steps: [
    { say: "Pour savoir comment une application réagit sur un réseau lent ou instable, on peut **fabriquer** ces conditions. L'outil `tc` (traffic control) a un module, **netem**, qui ajoute délai, perte, duplication. On teste sur l'interface locale `lo`. Mesure de départ : le ping vers soi-même est quasi instantané.", cmd: "ping -c 3 127.0.0.1 | tail -n 2", m: "^ping -c ?3 127\\.0\\.0\\.1( \\| tail -n ?\\d+)?$", sub: [[/time \d+ms/, "time 2ms"], [/= [\d.]+\/[\d.]+\/[\d.]+\/[\d.]+ ms/, "= 0.040/0.060/0.080/0.020 ms"]], title: "Mesure de référence" },
    { say: "`tc qdisc add dev lo root netem delay 100ms` ajoute **100 ms** de délai à chaque paquet sortant de `lo`. Un ping aller-retour traverse l'interface deux fois : environ 200 ms.", cmd: "tc qdisc add dev lo root netem delay 100ms", z: { reseau: ["lo : netem delay 100ms"] }, title: "Ajouter 100 ms" },
    { say: "Le ping passe de moins d'une milliseconde à environ 200 ms.", cmd: "ping -c 3 127.0.0.1 | tail -n 2", m: "^ping -c ?3 127\\.0\\.0\\.1( \\| tail -n ?\\d+)?$", sub: [[/time \d+ms/, "time 2004ms"]], title: "Le ping ralenti" },
    { say: "`tc qdisc show` confirme la discipline de file en place sur l'interface.", cmd: "tc qdisc show dev lo", title: "Vérifier" },
    { say: "On remplace la règle par une perte totale (`change` modifie la règle existante) : plus aucun paquet ne passe.", cmd: "tc qdisc change dev lo root netem loss 100%", z: { reseau: ["lo : netem loss 100%"] }, title: "Couper le réseau" },
    { say: "Le ping n'obtient plus aucune réponse : 100 % de perte.", cmd: "ping -c 2 -W 1 127.0.0.1 | tail -n 2", m: "^ping -c ?2 -W ?1 127\\.0\\.0\\.1( \\| tail -n ?\\d+)?$", sub: [[/time \d+ms/, "time 1001ms"]], title: "100 % de perte" },
    { say: "On supprime la règle pour revenir à la normale.", cmd: "tc qdisc del dev lo root && tc qdisc show dev lo", m: "^tc qdisc del dev lo root( && tc qdisc show dev lo)?$", z: { reseau: [] }, title: "Retour à la normale" },
    { say: "**Piège** : `netem` agit sur le trafic **sortant** d'une interface. Appliqué sur la bonne interface d'un serveur de production, il coupe réellement le service ! Réserve ces tests à un environnement de test, et retire toujours la règle ensuite." }
  ],
  recap: ["`tc qdisc add dev INTERFACE root netem delay 100ms` ajoute de la latence ; `loss N%` de la perte.", "`tc qdisc change …` modifie ; `tc qdisc del dev INTERFACE root` retire.", "netem agit sur le trafic sortant de l'interface."],
  quiz: [["Quelle commande ajoute 100 ms de latence sur lo ?", ["tc qdisc add dev lo root netem delay 100ms", "ip link set lo delay 100", "ping --delay 100", "nft add delay 100ms"], "netem est une discipline de file (qdisc) de tc."], ["Pourquoi un ping vers lo affiche-t-il ~200 ms avec 100 ms de délai ?", ["Le délai s'applique à l'aller et au retour", "Le ping double les délais par défaut", "netem ajoute toujours 100 ms de plus", "Le DNS rajoute du temps"], "Chaque sens traverse l'interface : 100 ms + 100 ms."], ["Comment revenir à la normale ?", ["tc qdisc del dev lo root", "tc reset", "ip link restart lo", "netem off"], "On supprime la discipline racine."]]
},
{
  t: "Un pont (bridge) : construire un switch virtuel", goal: "Relier deux machines virtuelles à un pont Linux et observer sa table d'adresses MAC.",
  post: "ip netns del h1 2>/dev/null; ip netns del h2 2>/dev/null; ip link del br0 2>/dev/null",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Un **switch** relie des machines dans un même réseau local en retransmettant les trames selon les adresses MAC. Linux sait en faire un, un **pont** (bridge). On va en construire un avec deux « machines » isolées dans des espaces de noms réseau (`h1` et `h2`). D'abord le pont lui-même.", cmd: "ip link add br0 type bridge && ip link set br0 up && ip -br link show type bridge", m: "^ip link add br0 type bridge && ip link set br0 up( && ip -br link show type bridge)?$", sub: [[/\b([0-9a-f]{2}:){5}[0-9a-f]{2}\b/g, "aa:bb:cc:00:00:01"]], z: { reseau: ["br0 (pont)"] }, title: "Créer le pont" },
    { say: "Pour brancher une machine, on crée un **câble virtuel** : une paire `veth` (`v1` côté pont, `p1` côté machine). `p1` part dans l'espace `h1` avec l'adresse 10.1.0.1 ; `v1` est branché au pont (`master br0`).", cmd: "ip netns add h1 && ip link add v1 type veth peer name p1 && ip link set p1 netns h1 && ip link set v1 master br0 up && ip -n h1 address add 10.1.0.1/24 dev p1 && ip -n h1 link set p1 up", m: "^ip netns add h1 && .+$", z: { machine: ["h1 : 10.1.0.1"], reseau: ["br0 (pont)", "v1 branché"] }, title: "Brancher h1" },
    { say: "On répète pour la seconde machine `h2` (10.1.0.2).", cmd: "ip netns add h2 && ip link add v2 type veth peer name p2 && ip link set p2 netns h2 && ip link set v2 master br0 up && ip -n h2 address add 10.1.0.2/24 dev p2 && ip -n h2 link set p2 up", m: "^ip netns add h2 && .+$", z: { machine: ["h1 : 10.1.0.1", "h2 : 10.1.0.2"], reseau: ["br0 (pont)", "v1, v2 branchés"] }, title: "Brancher h2" },
    { say: "`bridge link` liste les ports du pont : les deux extrémités `v1` et `v2`, en état `forwarding`.", cmd: "bridge link | grep -o 'v[12]@.*master br0 state [a-z]*'", m: "^bridge link( \\| .+)?$", title: "Les ports du pont" },
    { say: "`h1` joint `h2` à travers le pont : une seule étape, car ils sont dans le même réseau local.", cmd: "ip netns exec h1 ping -c 2 10.1.0.2", sub: [[/time=[\d.]+ ms/g, "time=0.05 ms"], [/= [\d.]+\/[\d.]+\/[\d.]+\/[\d.]+ ms/, "= 0.04/0.05/0.06/0.01 ms"], [/time \d+ms/, "time 1001ms"]], title: "La communication" },
    { say: "Le pont **apprend** les adresses MAC des machines qui parlent et les range dans sa table. `bridge fdb` la liste : on filtre sur les ports `v1` et `v2`.", cmd: "bridge fdb show br br0 | grep -E 'dev v[12] ' | grep -v permanent | wc -l", m: "^bridge fdb .+$", title: "La table MAC du pont" },
    { say: "**Piège** : un pont a pour rôle de relier, pas de filtrer. Relier deux ponts par deux liens crée une **boucle** et une tempête de diffusion, d'où le protocole STP (spanning tree), activable avec `ip link set br0 type bridge stp_state 1`." }
  ],
  recap: ["Un pont Linux (`ip link add br0 type bridge`) joue le rôle d'un switch.", "Une paire `veth` est un câble virtuel ; une extrémité est branchée au pont (`master br0`).", "`bridge link` liste les ports ; `bridge fdb` la table des adresses MAC apprises."],
  quiz: [["Quel équipement un bridge Linux imite-t-il ?", ["Un switch", "Un routeur", "Un pare-feu", "Un modem"], "Il retransmet les trames selon les adresses MAC."], ["À quoi sert une paire veth ?", ["À relier deux interfaces comme un câble virtuel", "À chiffrer un lien", "À agréger deux lignes", "À router du trafic"], "Ce qui entre d'un côté ressort de l'autre."], ["Que contient la table du pont (fdb) ?", ["Les adresses MAC apprises par port", "Les routes IP", "Les règles de pare-feu", "Les enregistrements DNS"], "Le pont associe chaque MAC au port où il l'a vue."]]
}
];
