// Réseau, leçons 14 à 26.
const TOPO = `ip netns add a; ip netns add r; ip netns add b
ip link add va type veth peer name ra; ip link set va netns a; ip link set ra netns r
ip link add vb type veth peer name rb; ip link set vb netns b; ip link set rb netns r
ip -n a addr add 10.0.1.2/24 dev va; ip -n r addr add 10.0.1.1/24 dev ra
ip -n r addr add 10.0.2.1/24 dev rb; ip -n b addr add 10.0.2.2/24 dev vb
for n in a r b; do ip -n $n link set lo up; done
ip -n a link set va up; ip -n r link set ra up; ip -n r link set rb up; ip -n b link set vb up
ip -n a route add default via 10.0.1.1; ip -n b route add default via 10.0.2.1
ip netns exec r sysctl -qw net.ipv4.ip_forward=1`;
module.exports = [
{
  t: "DNS : résoudre un nom en adresse", goal: "Comprendre le rôle du DNS et interroger un serveur avec dig.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Les humains retiennent des **noms** (`example.com`), les machines utilisent des **adresses IP**. Le **DNS** est l'annuaire qui traduit l'un en l'autre. Une machine interroge un **résolveur** (celui de son fournisseur ou d'une entreprise) qui, si besoin, interroge à son tour d'autres serveurs." },
    { say: "`dig +short` donne seulement la réponse : l'adresse (enregistrement **A**, IPv4) du nom.", cmd: "dig +short example.com A", title: "Un enregistrement A" },
    { say: "`dig` sans option montre la requête et la réponse complètes : la section `ANSWER` contient le résultat, avec sa **durée de vie** (TTL, en secondes), pendant laquelle les caches peuvent le réutiliser.", cmd: "dig example.com A +noall +answer", title: "Réponse détaillée" },
    { say: "Quel résolveur ma machine utilise-t-elle ? C'est le fichier `/etc/resolv.conf`.", cmd: "cat /etc/resolv.conf | grep nameserver", m: "^cat /etc/resolv\\.conf( \\| grep .+)?$", title: "Mon résolveur" },
    { say: "On peut interroger un autre serveur avec `@` : ici celui de Cloudflare, `1.1.1.1`.", cmd: "dig @1.1.1.1 +short example.com A", title: "Choisir le serveur" },
    { say: "**Piège** : « internet ne marche pas » est souvent « le DNS ne marche pas ». Test : `ping 1.1.1.1` répond mais `ping example.com` échoue ? C'est le DNS, pas le réseau." }
  ],
  recap: ["Le DNS traduit un nom en adresse IP.", "`dig +short nom type`, `dig @serveur nom`.", "Le TTL fixe la durée de mise en cache ; `/etc/resolv.conf` désigne le résolveur."],
  quiz: [["Si ping 1.1.1.1 marche mais pas ping example.com, que soupçonner ?", ["Le DNS", "Le câble", "Le masque", "La passerelle"], "L'IP directe passe, donc la couche 3 est bonne."], ["Que fixe le TTL d'une réponse DNS ?", ["La durée de mise en cache", "La vitesse", "Le port", "La route"], "Les caches la réutilisent jusqu'à expiration."]]
},
{
  t: "Types d'enregistrements DNS", goal: "Distinguer A, AAAA, CNAME, MX, TXT, NS et savoir les interroger.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Un nom peut porter plusieurs types d'**enregistrements**. **A** : adresse IPv4. **AAAA** : adresse IPv6. **CNAME** : alias vers un autre nom. **MX** : serveurs de messagerie. **TXT** : texte libre (SPF, vérifications). **NS** : serveurs faisant autorité pour la zone.", z: {} },
    { say: "**NS** : qui détient la vérité sur `example.com` ?", cmd: "dig +short example.com NS", title: "NS" },
    { say: "**MX** : où envoyer le courrier du domaine. Le nombre est la **priorité** (le plus petit d'abord).", cmd: "dig +short gmail.com MX", title: "MX" },
    { say: "**TXT** : souvent des politiques anti-usurpation d'e-mails (SPF).", cmd: "dig +short gmail.com TXT | head -n 3", m: "^dig \\+short gmail\\.com TXT( \\| head -n 3)?$", max: 4, title: "TXT" },
    { say: "**AAAA** : l'équivalent IPv6.", cmd: "dig +short example.com AAAA @1.1.1.1", title: "AAAA" },
    { say: "**Résolution inverse** (PTR) : de l'adresse vers le nom.", cmd: "dig +short -x 1.1.1.1 @1.1.1.1", title: "PTR" },
    { say: "**Piège** : un **CNAME** ne peut pas coexister avec d'autres enregistrements sur le même nom, et ne s'utilise pas à la racine du domaine (`example.com`). Après une modification DNS, les anciens caches durent jusqu'à la fin du TTL : baisse-le avant une migration." }
  ],
  recap: ["A/AAAA : adresses ; CNAME : alias ; MX : mail ; TXT : texte ; NS : serveurs de la zone.", "`dig +short nom TYPE` ; `dig -x` pour l'inverse.", "TTL : à baisser avant une migration."],
  quiz: [["Quel type indique les serveurs de messagerie ?", ["MX", "A", "TXT", "NS"], "MX = Mail eXchanger."], ["Que fait un CNAME ?", ["Désigne un autre nom (alias)", "Donne une IPv6", "Fixe un port", "Chiffre la zone"], "Le nom pointe vers un autre nom."]]
},
{
  t: "Le fichier hosts et l'ordre de résolution", goal: "Savoir comment le système résout un nom avant d'interroger le DNS.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Avant d'interroger le DNS, le système consulte un fichier local : `/etc/hosts` (sous Windows : `C:\\Windows\\System32\\drivers\\etc\\hosts`). Il sert à nommer des machines locales ou à rediriger un nom pendant des tests.", cmd: "cat /etc/hosts | head -n 4", m: "^cat /etc/hosts( \\| head -n 4)?$", title: "Le fichier" },
    { say: "L'ordre est défini dans `/etc/nsswitch.conf` : `files` (hosts) puis `dns`.", cmd: "grep ^hosts /etc/nsswitch.conf", title: "L'ordre" },
    { say: "On déclare un nom inventé, `appli.test`, pour l'adresse 10.20.30.40.", cmd: "echo \"10.20.30.40 appli.test\" >> /etc/hosts", title: "Un nom local" },
    { say: "`getent hosts` demande au **système** (et non au DNS seulement) : il trouve notre nom.", cmd: "getent hosts appli.test", title: "Résoudre" },
    { say: "`dig`, lui, interroge **uniquement le DNS** : il ne connaît pas notre fichier. D'où la différence de résultat entre deux outils.", cmd: "dig +short appli.test", title: "Le DNS ne le connaît pas" },
    { say: "**Piège** : un nom oublié dans `/etc/hosts` fait croire à un problème DNS ou applicatif qu'on ne retrouve pas : « ça marche chez moi, pas ailleurs ». Quand un nom pointe vers la mauvaise machine, regarde ce fichier et `getent hosts`." }
  ],
  recap: ["`/etc/hosts` est consulté avant le DNS (`nsswitch.conf`).", "`getent hosts nom` suit la même logique que les applications ; `dig` interroge le DNS seul.", "Un hosts oublié provoque des pannes difficiles à comprendre."],
  quiz: [["Quel outil reflète la résolution des applications ?", ["getent hosts", "dig", "ping -f", "traceroute"], "Il passe par nsswitch, hosts compris."], ["Où déclarer un nom local sous Linux ?", ["/etc/hosts", "/etc/passwd", "/var/dns", "/etc/ports"], "C'est le premier maillon de la résolution."]]
},
{
  t: "DHCP : obtenir une configuration automatiquement", goal: "Comprendre la séquence DORA et lire un bail DHCP.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Configurer chaque poste à la main est impossible à grande échelle. Un serveur **DHCP** distribue automatiquement **adresse IP, masque, passerelle et DNS** pour une durée limitée appelée **bail**.", z: {} },
    { say: "La conversation se déroule en quatre messages, **DORA** : **D**iscover (le client crie « y a-t-il un serveur ? » en diffusion), **O**ffer (le serveur propose une adresse), **R**equest (le client la demande), **A**cknowledge (le serveur confirme).", z: { flux: ["client → tous : DISCOVER", "serveur → client : OFFER 192.168.1.50", "client → serveur : REQUEST", "serveur → client : ACK (bail 24 h)"] } },
    { say: "Le client n'a pas encore d'adresse : il envoie depuis `0.0.0.0` vers `255.255.255.255` (diffusion), sur les ports UDP 68 (client) et 67 (serveur). On vérifie que ces ports sont connus du système.", cmd: "grep -E \"^(bootps|bootpc)\" /etc/services", title: "Les ports" },
    { say: "Côté machine, `ip address` marque une adresse obtenue par DHCP avec `dynamic` et affiche la durée restante du bail (`valid_lft`). Voici celle de notre conteneur (statique ici : `forever`).", cmd: "ip -4 address show eth0 | grep -E \"inet|valid_lft\"", m: "^ip -4 address show eth0( \\| grep .+)?$", sub: [[/brd \S+/, "brd 172.17.255.255"]], title: "Le bail" },
    { say: "**Piège** : deux serveurs DHCP sur le même réseau (une box oubliée, un routeur de test) distribuent des configurations contradictoires. Et un conflit apparaît si on fixe à la main une adresse comprise dans la plage distribuée : **réserve** les adresses statiques en dehors de la plage." }
  ],
  recap: ["DHCP distribue IP, masque, passerelle, DNS pour la durée d'un bail.", "DORA : Discover, Offer, Request, Acknowledge (UDP 67/68).", "Un seul serveur DHCP par réseau ; adresses statiques hors de la plage."],
  quiz: [["Que signifie DORA ?", ["Discover, Offer, Request, Acknowledge", "DNS, Open, Route, Allow", "Detect, Offer, Route, Add", "Data, Option, Reply, Ack"], "Les quatre messages de l'attribution."], ["Pourquoi le client envoie-t-il en diffusion ?", ["Il n'a pas encore d'adresse ni ne connaît le serveur", "Pour chiffrer", "Pour aller plus vite", "Par tradition"], "Il ne sait pas où est le serveur."]]
},
{
  t: "HTTP avec curl", goal: "Lire une requête et une réponse HTTP et interpréter les codes de statut.",
  setup: `mkdir -p /srv/www && echo "<h1>Bonjour</h1>" > /srv/www/index.html
(cd /srv/www && python3 -m http.server 8080 --bind 127.0.0.1 >/dev/null 2>&1 &)
sleep 1`,
  init: { machine: ["serveur web : 127.0.0.1:8080"], reseau: [], flux: [] },
  steps: [
    { say: "**HTTP** est le protocole du web : le client envoie une **requête** (méthode + chemin), le serveur répond par un **statut** (code), des **en-têtes** et un **corps**. `curl` est l'outil de référence pour le tester. Un serveur web tourne sur le port 8080.", z: {} },
    { say: "`curl` affiche le corps de la réponse.", cmd: "curl -s http://127.0.0.1:8080/", title: "Le corps" },
    { say: "`-i` ajoute les **en-têtes** : la première ligne contient le **code de statut** (`200 OK`).", cmd: "curl -si http://127.0.0.1:8080/ | head -n 6", m: "^curl -si http://127\\.0\\.0\\.1:8080/ ?( \\| head -n \\d+)?$", sub: [[/^Date: .+/, "Date: Thu, 10 Dec 2026 10:00:00 GMT"]], title: "Les en-têtes" },
    { say: "Une page inexistante renvoie **404**. `-w` formate une sortie personnalisée : on n'affiche que le code.", cmd: "curl -s -o /dev/null -w \"%{http_code}\\n\" http://127.0.0.1:8080/absent", m: "^curl -s -o /dev/null -w .+$", title: "Le code 404" },
    { say: "Familles de codes : **2xx** succès, **3xx** redirection, **4xx** erreur du client (404 introuvable, 403 interdit, 401 non authentifié), **5xx** erreur du serveur (500, 502, 503).", z: {} },
    { say: "`-v` montre tout l'échange, dont les en-têtes de la **requête** envoyée (lignes `>`) et de la réponse (`<`).", cmd: "curl -sv http://127.0.0.1:8080/ -o /dev/null 2>&1 | grep -E \"^[<>] (GET|HTTP|Host)\"", m: "^curl -sv .+$", title: "Requête et réponse" },
    { say: "**Piège** : un 5xx est un problème **côté serveur**, un 4xx **côté demande**. Et un 200 ne garantit pas que le contenu est le bon : un serveur mal configuré peut renvoyer 200 avec une page d'erreur." }
  ],
  recap: ["HTTP : requête (méthode, chemin) → réponse (statut, en-têtes, corps).", "`curl -i`, `-v`, `-w \"%{http_code}\"`.", "2xx succès, 3xx redirection, 4xx client, 5xx serveur."],
  quiz: [["Que signifie un code 503 ?", ["Erreur côté serveur (indisponible)", "Page introuvable", "Accès interdit", "Redirection"], "5xx = le serveur n'a pas pu répondre."], ["Quelle option de curl affiche les en-têtes de réponse ?", ["-i", "-s", "-o", "-L"], "-I n'envoie que HEAD."]]
},
{
  t: "HTTPS et certificats TLS", goal: "Comprendre ce que TLS apporte et inspecter un certificat.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "**HTTPS** = HTTP à l'intérieur d'une session **TLS**. TLS apporte trois choses : **confidentialité** (chiffrement), **intégrité** (on ne peut pas modifier les données en transit) et **authentification** du serveur grâce à son **certificat**, signé par une **autorité de certification** (AC) que le client connaît.", z: {} },
    { say: "`openssl s_client` ouvre une connexion TLS et affiche le certificat du serveur. On ne garde que le sujet, l'émetteur et les dates.", cmd: "echo | openssl s_client -connect example.com:443 -servername example.com 2>/dev/null | openssl x509 -noout -subject -issuer -dates", m: "^echo \\| openssl s_client .+$", sub: [[/notBefore=.+/, "notBefore=Jan 15 00:00:00 2026 GMT"], [/notAfter=.+/, "notAfter=Jan 15 23:59:59 2027 GMT"], [/issuer=.+/, "issuer=C=US, O=DigiCert Inc, CN=DigiCert Global G3 TLS ECC SHA384 2020 CA1"]], title: "Le certificat" },
    { say: "Le certificat contient le **nom** du site (dans le champ SAN ; les clients modernes ignorent l'ancien champ CN), l'**émetteur** et la **période de validité**. Si le nom ne correspond pas à l'adresse demandée, ou si la date est dépassée, le client refuse.", z: {} },
    { say: "`curl -v` montre la négociation : version de TLS, algorithme, et la vérification du certificat.", cmd: "curl -sv https://example.com -o /dev/null 2>&1 | grep -E \"SSL connection|TLSv|subject:|issuer:\"", m: "^curl -sv https://example\\.com .+$", sub: [[/subject:.+/, "subject: CN=example.com"], [/issuer:.+/, "issuer: C=US; O=DigiCert Inc; CN=DigiCert Global G3 TLS ECC SHA384 2020 CA1"]], title: "La négociation" },
    { say: "Un certificat **auto-signé** n'est signé par aucune AC connue : `curl` le refuse (`-k` désactive la vérification : à réserver aux tests).", cmd: "openssl req -x509 -newkey rsa:2048 -nodes -keyout /tmp/k.pem -out /tmp/c.pem -subj \"/CN=machine.test\" -days 30 2>/dev/null && openssl x509 -in /tmp/c.pem -noout -subject -issuer", m: "^openssl req -x509 .+$", title: "Un certificat auto-signé" },
    { say: "**Piège** : `-k` (ou `verify=False` dans un script) supprime la protection contre l'usurpation : ne le garde jamais en production. Et surveille les **dates d'expiration** : un certificat expiré coupe un service du jour au lendemain." }
  ],
  recap: ["TLS : confidentialité, intégrité, authentification via certificat d'AC.", "`openssl s_client`, `curl -v` pour inspecter.", "Auto-signé = non fiable ; surveiller l'expiration."],
  quiz: [["Qui signe un certificat de confiance ?", ["Une autorité de certification", "Le navigateur de l'utilisateur", "Le serveur DNS", "Le routeur"], "Le client fait confiance à la liste d'AC."], ["Que fait curl -k ?", ["Ignore la vérification du certificat", "Active TLS", "Garde la connexion", "Change le port"], "À éviter hors tests."]]
},
{
  t: "SSH : se connecter à distance en sécurité", goal: "Comprendre l'authentification par clé et tester une connexion SSH.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "**SSH** (port 22) ouvre une session distante **chiffrée**, remplaçant Telnet qui transmettait tout en clair. Deux façons de s'authentifier : un **mot de passe**, ou une **paire de clés** (privée, secrète, gardée par vous ; publique, déposée sur le serveur) : bien plus sûr.", z: {} },
    { say: "On génère une paire de clés ed25519, sans phrase secrète ici pour la démonstration (en vrai, protège-la).", cmd: "ssh-keygen -t ed25519 -f /tmp/id_demo -N \"\" -C \"stagiaire@poste\" -q && ls /tmp/id_demo*", m: "^ssh-keygen -t ed25519 .+$", title: "Générer" },
    { say: "La clé **publique** se partage ; la **privée** ne quitte jamais votre machine.", cmd: "cat /tmp/id_demo.pub", sub: [[/AAAAC3\S+/, "AAAAC3Nz…(clé publique)"]], title: "La clé publique" },
    { say: "L'**empreinte** (fingerprint) permet de vérifier une clé sans la comparer octet par octet. Le client s'en sert aussi pour reconnaître un serveur au premier contact.", cmd: "ssh-keygen -lf /tmp/id_demo.pub", sub: [[/SHA256:\S+/, "SHA256:Ab1…xyz"]], title: "L'empreinte" },
    { say: "Pour se connecter : `ssh utilisateur@serveur`. Tu ajoutes d'abord ta clé publique dans `~/.ssh/authorized_keys` sur le serveur (`ssh-copy-id` le fait pour toi) ; ensuite plus de mot de passe. Voici l'option utile pour déboguer : `-v` ; et sans serveur ici, on regarde l'erreur d'une connexion refusée.", cmd: "ssh -o ConnectTimeout=2 -o BatchMode=yes utilisateur@127.0.0.1 true", m: "^ssh .+$", title: "Se connecter" },
    { say: "Un fichier `~/.ssh/config` évite de retaper les options : `Host prod` / `HostName 192.0.2.10` / `User deploy` / `IdentityFile ~/.ssh/id_ed25519` puis simplement `ssh prod`.", z: {} },
    { say: "**Piège** : permissions trop larges sur la clé privée (`chmod 600`) et SSH la refuse. Et ne désactive jamais la vérification de l'empreinte du serveur : c'est la protection contre l'usurpation (attaque de l'homme du milieu)." }
  ],
  recap: ["SSH : session chiffrée, authentification par mot de passe ou par clés.", "`ssh-keygen -t ed25519`, clé publique sur le serveur, privée gardée secrète.", "`~/.ssh/config` pour les raccourcis ; vérifier l'empreinte du serveur."],
  quiz: [["Quelle clé se partage ?", ["La clé publique", "La clé privée", "Les deux", "Aucune"], "La privée ne sort jamais de votre machine."], ["Pourquoi préférer les clés aux mots de passe ?", ["Plus difficile à deviner ou voler", "Plus rapide à taper", "Plus facile à partager", "Obligatoire"], "Un mot de passe peut être deviné ou hameçonné."]]
},
{
  t: "NAT : partager une adresse publique", goal: "Comprendre le NAT et le voir à l'œuvre avec iptables.",
  setup: `${TOPO}
ip netns exec r iptables -t nat -F`,
  init: { machine: ["a : 10.0.1.2 (privée)", "r : routeur, adresse « publique » 10.0.2.1", "b : 10.0.2.2 (Internet simulé)"], reseau: [], flux: [] },
  steps: [
    { say: "Les adresses privées ne sont pas routées sur Internet. Le **NAT** (traduction d'adresses) permet à tout un réseau privé de sortir **derrière une seule adresse publique** : le routeur réécrit l'adresse source des paquets sortants et mémorise la correspondance pour aiguiller les réponses. Ici, `a` (privé) veut joindre `b` (Internet simulé) ; le routeur `r` est entre les deux.", z: {} },
    { say: "Sans NAT, `b` voit les paquets arriver avec l'adresse source **privée** de `a` (10.0.1.2). On écoute côté `b` avec `tcpdump` pendant un ping de `a`.", cmd: "ip netns exec b timeout 3 tcpdump -ni vb -c 2 icmp & sleep 1; ip netns exec a ping -c 1 -W 1 10.0.2.2 >/dev/null; wait", m: "^ip netns exec b timeout 3 tcpdump .+$", sub: [[/^\d\d:\d\d:\d\d\.\d+/, "10:00:00.000000"], [/listening on.+/, "listening on vb, link-type EN10MB (Ethernet), snapshot length 262144 bytes"]], max: 8, title: "Sans NAT" },
    { say: "On active le **masquerade** sur la sortie du routeur : chaque paquet qui sort par `rb` prend l'adresse de `rb`.", cmd: "ip netns exec r iptables -t nat -A POSTROUTING -o rb -j MASQUERADE", title: "Activer le NAT" },
    { say: "Même test : `b` ne voit plus que l'adresse du routeur (10.0.2.1), jamais celle de `a`.", cmd: "ip netns exec b timeout 3 tcpdump -ni vb -c 2 icmp & sleep 1; ip netns exec a ping -c 1 -W 1 10.0.2.2 >/dev/null; wait", m: "^ip netns exec b timeout 3 tcpdump .+$", sub: [[/^\d\d:\d\d:\d\d\.\d+/, "10:00:00.000000"], [/listening on.+/, "listening on vb, link-type EN10MB (Ethernet), snapshot length 262144 bytes"]], max: 8, title: "Avec NAT" },
    { say: "La table de traduction du routeur (`conntrack`) mémorise chaque connexion. Une règle `DNAT` fait l'inverse : elle redirige un port public vers une machine privée (« redirection de port », pour exposer un serveur interne).", z: {} },
    { say: "**Piège** : le NAT n'est pas un pare-feu : il cache les adresses mais ne filtre pas. Il complique aussi les protocoles qui transportent des adresses dans leurs données et les connexions entrantes (d'où la redirection de ports). IPv6 vise justement à s'en passer." }
  ],
  recap: ["NAT : réécrire les adresses pour partager une adresse publique.", "`iptables -t nat -A POSTROUTING -o <if> -j MASQUERADE` (source NAT).", "DNAT = redirection de ports ; NAT ≠ pare-feu."],
  quiz: [["Que voit Internet derrière un NAT ?", ["L'adresse publique du routeur", "Les adresses privées", "Les adresses MAC", "Rien"], "Les adresses privées sont masquées."], ["Que fait une règle DNAT ?", ["Redirige un port public vers une machine interne", "Chiffre le trafic", "Bloque un port", "Change le DNS"], "On expose ainsi un serveur privé."]]
},
{
  t: "Pare-feu : filtrer avec iptables", goal: "Bloquer et autoriser du trafic avec des règles et vérifier l'effet.",
  setup: `${TOPO}
ip netns exec b sh -c 'python3 -m http.server 8080 --bind 10.0.2.2 >/dev/null 2>&1 &'
sleep 1`,
  init: { machine: ["a : client", "r : routeur / pare-feu", "b : serveur web 10.0.2.2:8080"], reseau: [], flux: [] },
  steps: [
    { say: "Un **pare-feu** décide, paquet par paquet, de laisser passer ou de bloquer, selon des **règles** (adresses, ports, protocoles). Sous Linux, `iptables` pilote le noyau (Netfilter) ; les règles se lisent **de haut en bas**, la première qui correspond s'applique. La chaîne `FORWARD` concerne le trafic **traversant** le routeur.", z: {} },
    { say: "Au départ, tout passe : le client `a` joint le serveur web de `b` à travers `r`.", cmd: "ip netns exec a curl -s -m 3 -o /dev/null -w \"%{http_code}\\n\" http://10.0.2.2:8080/", m: "^ip netns exec a curl .+$", title: "Avant" },
    { say: "On **interdit** le port 8080 en traversée (`DROP` : le paquet est jeté sans réponse).", cmd: "ip netns exec r iptables -A FORWARD -p tcp --dport 8080 -j DROP", z: { flux: ["règle : FORWARD tcp 8080 → DROP"] }, title: "Bloquer" },
    { say: "Le client n'a plus de réponse : la requête **expire** (`000` = pas de réponse HTTP).", cmd: "ip netns exec a curl -s -m 3 -o /dev/null -w \"%{http_code}\\n\" http://10.0.2.2:8080/", m: "^ip netns exec a curl .+$", title: "Après" },
    { say: "On liste les règles avec des **compteurs** : la règle a vu des paquets.", cmd: "ip netns exec r iptables -L FORWARD -n -v --line-numbers", sub: [[/^(\d+\s+)\d+(\s+)\d+[KMG]?/, "$1 4 $2 240"]], title: "Lire les règles" },
    { say: "`REJECT` répond « refusé » tout de suite (le client le sait vite) ; `DROP` se tait (le client attend). `DROP` est plus discret ; `REJECT` plus pratique à déboguer. On supprime la règle pour rétablir.", cmd: "ip netns exec r iptables -D FORWARD -p tcp --dport 8080 -j DROP && ip netns exec a curl -s -m 3 -o /dev/null -w \"%{http_code}\\n\" http://10.0.2.2:8080/", m: "^ip netns exec r iptables -D FORWARD .+$", title: "Rétablir" },
    { say: "**Piège** : l'**ordre** compte, et la **politique par défaut** de la chaîne (`ACCEPT` ou `DROP`) s'applique à ce qu'aucune règle ne couvre. Ne modifie jamais un pare-feu distant sans avoir prévu un moyen de revenir (si une mauvaise règle coupe ta connexion SSH, il ne reste que la console de la machine)." }
  ],
  recap: ["Règles lues de haut en bas ; politique par défaut pour le reste.", "`iptables -A | -D | -L -n -v` ; `DROP` silencieux, `REJECT` explicite.", "Toujours garder un accès de secours avant de changer un pare-feu."],
  quiz: [["Différence DROP / REJECT ?", ["DROP se tait, REJECT répond refusé", "Aucune", "REJECT chiffre", "DROP est temporaire"], "Le client d'un DROP attend jusqu'au délai."], ["Quelle chaîne filtre le trafic traversant un routeur ?", ["FORWARD", "INPUT", "OUTPUT", "PREROUTING"], "INPUT : vers la machine, OUTPUT : depuis elle."]]
},
{
  t: "Capturer le trafic avec tcpdump", goal: "Observer de vrais paquets pour comprendre ou diagnostiquer.",
  setup: `${TOPO}
ip netns exec b sh -c 'python3 -m http.server 8080 --bind 10.0.2.2 >/dev/null 2>&1 &'
sleep 1`,
  init: { machine: ["a : client", "b : serveur web 10.0.2.2:8080"], reseau: [], flux: [] },
  steps: [
    { say: "`tcpdump` capture les paquets qui passent sur une interface : l'outil ultime quand on doute de ce qui circule vraiment. `-n` évite les résolutions de noms, `-i` choisit l'interface, `-c` limite le nombre de paquets, et une **expression** filtre (`icmp`, `tcp port 80`, `host 10.0.1.2`).", z: {} },
    { say: "On capture le trafic ICMP côté serveur pendant un ping du client.", cmd: "ip netns exec b timeout 4 tcpdump -ni vb -c 2 icmp & sleep 1; ip netns exec a ping -c 1 10.0.2.2 >/dev/null; wait", m: "^ip netns exec b timeout 4 tcpdump .+$", sub: [[/^\d\d:\d\d:\d\d\.\d+/, "10:00:00.000000"], [/listening on.+/, "listening on vb, link-type EN10MB (Ethernet), snapshot length 262144 bytes"]], max: 8, title: "ICMP" },
    { say: "On capture maintenant la **poignée de main TCP** d'une requête web : trois paquets, `SYN` (le client demande), `SYN-ACK` (le serveur accepte), `ACK` (le client confirme). Dans la sortie, `[S]`, `[S.]`, `[.]` désignent ces drapeaux.", cmd: "ip netns exec b timeout 5 tcpdump -ni vb -c 3 'tcp port 8080' & sleep 1; ip netns exec a curl -s -m 3 -o /dev/null http://10.0.2.2:8080/; wait", m: "^ip netns exec b timeout 5 tcpdump .+$", sub: [[/^\d\d:\d\d:\d\d\.\d+/, "10:00:00.000000"], [/listening on.+/, "listening on vb, link-type EN10MB (Ethernet), snapshot length 262144 bytes"]], max: 10, title: "La poignée de main" },
    { say: "`-w fichier.pcap` enregistre pour une analyse ultérieure dans Wireshark ; `-r fichier.pcap` relit une capture.", z: {} },
    { say: "**Piège** : capturer exige des droits élevés et **expose des données sensibles** (mots de passe en clair sur HTTP, etc.). Capture uniquement ce que tu es autorisé à voir, filtre au plus juste et ne garde pas les fichiers inutilement." }
  ],
  recap: ["`tcpdump -ni interface [-c N] expression`.", "Poignée de main TCP : SYN, SYN-ACK, ACK.", "`-w`/`-r` pour enregistrer/relire ; attention aux données sensibles."],
  quiz: [["Que montre `[S.]` ?", ["Un SYN-ACK", "Un SYN seul", "Une fin de connexion", "Un reset"], "S = SYN, point = ACK."], ["Quelle option évite la résolution DNS ?", ["-n", "-c", "-w", "-i"], "Plus rapide et plus lisible."]]
},
{
  t: "Diagnostiquer une panne réseau, couche par couche", goal: "Appliquer une méthode de bas en haut pour localiser une panne.",
  setup: `${TOPO}
ip netns exec b sh -c 'python3 -m http.server 8080 --bind 10.0.2.2 >/dev/null 2>&1 &'
sleep 1
ip -n a route del default`,
  init: { machine: ["a : client (panne)", "r : routeur", "b : serveur web 10.0.2.2:8080"], reseau: [], flux: [] },
  steps: [
    { say: "Un utilisateur dit : « je n'arrive pas à ouvrir le site du serveur web ». On ne devine pas : on suit une **méthode de bas en haut**. Interface et lien (2), adresse et passerelle (3), joignabilité (3), puis port (4) et application (7).", cmd: "ip netns exec a curl -s -m 3 -o /dev/null -w \"%{http_code}\\n\" http://10.0.2.2:8080/", m: "^ip netns exec a curl .+$", title: "Le symptôme" },
    { say: "**Couches 1-2 : l'interface est-elle active ?** Statut `UP`.", cmd: "ip -n a -br link show va", title: "Lien" },
    { say: "**Couche 3 : a-t-elle une adresse ?** Oui.", cmd: "ip -n a -br address show va", title: "Adresse" },
    { say: "**Quelle route pour joindre le serveur ?** Aucune : « Network is unreachable ». La table n'a **pas de passerelle par défaut**.", cmd: "ip -n a route get 10.0.2.2", title: "Route" },
    { say: "La table confirme : seul le réseau local est connu.", cmd: "ip -n a route", title: "La table" },
    { say: "On ajoute la passerelle, puis on retente.", cmd: "ip -n a route add default via 10.0.1.1 && ip netns exec a ping -c 1 10.0.2.2", m: "^ip -n a route add default via 10\\.0\\.1\\.1 && ip netns exec a ping .+$", max: 6, title: "Corriger" },
    { say: "Le réseau est rétabli ; on vérifie le **service** (couche 7).", cmd: "ip netns exec a curl -s -m 3 -o /dev/null -w \"%{http_code}\\n\" http://10.0.2.2:8080/", m: "^ip netns exec a curl .+$", title: "Vérifier" },
    { say: "**Piège** : ne saute pas d'étape. Un diagnostic ordonné (lien → adresse → route → ping → port → application) localise la couche fautive en quelques commandes ; et note ce que tu as changé pour pouvoir annuler." }
  ],
  recap: ["Méthode : lien, adresse, route, joignabilité, port, application.", "`ip link`, `ip address`, `ip route get`, `ping`, `ss`/`nc`, `curl`.", "« Network is unreachable » : manque de route."],
  quiz: [["« Network is unreachable » signifie…", ["Pas de route vers cette destination", "Le serveur est éteint", "Le DNS est faux", "Le port est fermé"], "C'est un défaut de couche 3 local."], ["Dans quel ordre diagnostiquer ?", ["De la couche basse à la couche haute", "De l'application vers le câble", "Au hasard", "Par le DNS d'abord"], "Chaque couche suppose la précédente."]]
},
{
  t: "VLAN et segmentation", goal: "Comprendre pourquoi et comment on cloisonne un réseau local.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Sur un même commutateur, toutes les machines partagent par défaut le même **domaine de diffusion** : une diffusion les atteint toutes. Un **VLAN** (réseau local virtuel) découpe **logiquement** un commutateur en plusieurs réseaux étanches : comptabilité, serveurs, invités… Chacun est un réseau IP distinct.", z: { reseau: ["VLAN 10 : comptabilité 192.168.10.0/24", "VLAN 20 : serveurs 192.168.20.0/24", "VLAN 30 : invités 192.168.30.0/24"] } },
    { say: "Entre deux commutateurs, un seul lien (**trunk**) transporte tous les VLAN : chaque trame porte une **étiquette** 802.1Q de 4 octets avec le numéro de VLAN (1 à 4094).", z: {} },
    { say: "Sous Linux, on crée une interface VLAN sur une carte avec `ip link add ... type vlan id N`. Ici sur une interface factice.", cmd: "ip link add base0 type dummy && ip link add link base0 name base0.10 type vlan id 10 && ip -d link show base0.10 | grep -E \"vlan|base0\"", m: "^ip link add base0 type dummy && .+$", sub: [[/addrgenmode.+/, ""], [/\s+$/, ""]], title: "Créer un VLAN" },
    { say: "L'interface `base0.10` est l'extrémité du VLAN 10 : on lui donne une adresse, comme à une interface ordinaire.", cmd: "ip address add 192.168.10.1/24 dev base0.10 && ip link set base0 up && ip link set base0.10 up && ip -br address show base0.10", m: "^ip address add 192\\.168\\.10\\.1/24 dev base0\\.10 && .+$", title: "L'adresser" },
    { say: "Pour que deux VLAN communiquent, il faut un **routeur** (ou un commutateur de niveau 3) : c'est le point où on applique des règles de filtrage entre services.", z: {} },
    { say: "**Piège** : un VLAN **segmente**, il ne **chiffre** pas : une erreur de configuration d'un trunk (« VLAN hopping ») peut le contourner. La sécurité vient du filtrage entre VLAN, pas seulement de leur existence." }
  ],
  recap: ["VLAN : cloisonnement logique d'un commutateur (un réseau IP par VLAN).", "Trunk 802.1Q : plusieurs VLAN étiquetés sur un lien.", "Communiquer entre VLAN exige un routeur ; filtrer à ce niveau."],
  quiz: [["À quoi sert un VLAN ?", ["Cloisonner un réseau local logiquement", "Accélérer Internet", "Chiffrer le Wi-Fi", "Attribuer des IP"], "Chaque VLAN est un domaine de diffusion séparé."], ["Qui permet à deux VLAN de communiquer ?", ["Un routeur", "Un câble croisé", "Le DNS", "Le DHCP"], "Ce sont des réseaux IP distincts."]]
},
{
  t: "VPN et tunnels", goal: "Comprendre l'encapsulation d'un tunnel en créant un tunnel GRE.",
  setup: `${TOPO}`,
  init: { machine: ["a : 10.0.1.2", "b : 10.0.2.2", "r : routeur"], reseau: [], flux: [] },
  steps: [
    { say: "Un **tunnel** encapsule des paquets dans d'autres paquets pour relier deux réseaux à travers un troisième. Un **VPN** ajoute le **chiffrement** et l'authentification (IPsec, WireGuard, OpenVPN) : on se comporte comme si on était sur le réseau distant, sans que l'Internet intermédiaire voie le contenu.", z: {} },
    { say: "On construit un tunnel **GRE** (sans chiffrement, mais très lisible) entre `a` (10.0.1.2) et `b` (10.0.2.2), qui traverse le routeur. Chaque côté crée une interface `tun0`.", cmd: "ip -n a tunnel add tun0 mode gre local 10.0.1.2 remote 10.0.2.2 ttl 64 && ip -n b tunnel add tun0 mode gre local 10.0.2.2 remote 10.0.1.2 ttl 64", m: "^ip -n a tunnel add tun0 .+$", z: { flux: ["tunnel GRE a ⇄ b"] }, title: "Créer" },
    { say: "On donne à chaque extrémité une adresse du réseau **interne du tunnel** (172.31.0.0/30) et on l'active.", cmd: "ip -n a address add 172.31.0.1/30 dev tun0 && ip -n a link set tun0 up && ip -n b address add 172.31.0.2/30 dev tun0 && ip -n b link set tun0 up && ip -n a -br address show tun0", m: "^ip -n a address add 172\\.31\\.0\\.1/30 .+$", sub: [[/tun0@NONE/, "tun0"]], title: "Adresser" },
    { say: "Les deux extrémités se joignent par leurs adresses de tunnel.", cmd: "ip netns exec a ping -c 1 172.31.0.2", max: 6, title: "Tester" },
    { say: "Côté routeur, on regarde ce qui circule réellement : des paquets **GRE** (protocole 47) qui contiennent nos pings, pas des pings « nus ».", cmd: "ip netns exec r timeout 4 tcpdump -ni ra -c 2 proto gre & sleep 1; ip netns exec a ping -c 1 172.31.0.2 >/dev/null; wait", m: "^ip netns exec r timeout 4 tcpdump .+$", sub: [[/^\d\d:\d\d:\d\d\.\d+/, "10:00:00.000000"], [/listening on.+/, "listening on ra, link-type EN10MB (Ethernet), snapshot length 262144 bytes"]], max: 8, title: "Sur le fil" },
    { say: "**Piège** : GRE n'est **pas chiffré** : quiconque voit le trafic lit le contenu. Pour un VPN réel, utilise WireGuard ou IPsec. Et un tunnel réduit la **MTU** (taille maximale) : des paquets trop gros peuvent être perdus (problème classique de fragmentation)." }
  ],
  recap: ["Tunnel = encapsulation ; VPN = tunnel + chiffrement et authentification.", "GRE est lisible mais non chiffré ; WireGuard/IPsec pour le chiffrement.", "L'encapsulation réduit la MTU."],
  quiz: [["Qu'ajoute un VPN à un simple tunnel ?", ["Chiffrement et authentification", "De la vitesse", "Un DNS", "Un NAT"], "Un tunnel seul n'est pas confidentiel."], ["Quel protocole IP est GRE ?", ["47", "6 (TCP)", "17 (UDP)", "1 (ICMP)"], "Il s'identifie par le numéro 47."]]
},
{
  t: "MTU et fragmentation", goal: "Comprendre la taille maximale d'un paquet et diagnostiquer un problème de MTU.",
  setup: `${TOPO}
ip -n r link set ra mtu 1000`,
  init: { machine: ["a : 10.0.1.2", "r : routeur (MTU 1000 côté a)", "b : 10.0.2.2"], reseau: [], flux: [] },
  steps: [
    { say: "La **MTU** (Maximum Transmission Unit) est la taille maximale d'un paquet sur un lien : **1500 octets** sur Ethernet. Un paquet plus gros doit être **fragmenté**, ou rejeté si le drapeau « ne pas fragmenter » (DF) est posé. Cette taille se lit sur chaque interface.", cmd: "ip -n a link show va | head -n 1", sub: [[/<.+?>/, "<BROADCAST,MULTICAST,UP,LOWER_UP>"]], title: "La MTU de a" },
    { say: "Dans notre maquette, le lien côté `a` du routeur a une MTU réduite à 1000. Un petit paquet passe.", cmd: "ip netns exec a ping -c 1 -s 500 -M do 10.0.2.2", max: 6, title: "Petit paquet" },
    { say: "Un gros paquet (1400 octets de données) avec DF (`-M do`) ne passe pas : le routeur répond « message trop long » (ICMP *fragmentation needed*).", cmd: "ip netns exec a ping -c 1 -s 1400 -M do 10.0.2.2", max: 6, title: "Gros paquet" },
    { say: "`tracepath` découvre automatiquement la **MTU du chemin** (PMTU).", cmd: "ip netns exec a tracepath -n 10.0.2.2", max: 8, sub: [[/\d+\.\d+ms/g, "0.12ms"]], title: "Découvrir la PMTU" },
    { say: "**Piège** : certains pare-feu **bloquent l'ICMP** : l'émetteur ne reçoit jamais « fragmentation needed » et la connexion se fige sur les gros transferts alors que les petits requêtes passent (symptôme classique avec les VPN et tunnels, dont la MTU est plus petite). Solution : ajuster la MTU ou le MSS TCP." }
  ],
  recap: ["MTU Ethernet : 1500 octets ; plus grand = fragmentation ou rejet (DF).", "`ping -s taille -M do`, `tracepath` pour la PMTU.", "Bloquer l'ICMP casse la découverte de PMTU."],
  quiz: [["MTU Ethernet standard ?", ["1500 octets", "576 octets", "9000 octets", "65535 octets"], "9000 correspond aux jumbo frames."], ["Symptôme typique d'un problème de MTU ?", ["Petites requêtes OK, gros transferts bloqués", "Rien ne marche", "Seul le DNS échoue", "Ping très lent"], "Seuls les gros paquets sont perdus."]]
},
{
  t: "IPv6", goal: "Reconnaître et manipuler les adresses IPv6.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "**IPv6** compte **128 bits** (contre 32) : 3,4 × 10³⁸ adresses, de quoi se passer du NAT. On l'écrit en **huit groupes de 4 chiffres hexadécimaux** séparés par `:`, avec deux simplifications : on retire les zéros de tête d'un groupe, et on remplace **une seule** suite de groupes nuls par `::`.", z: {} },
    { say: "Python sait compresser et étendre une adresse.", cmd: "python3 -c \"import ipaddress as i; a=i.ip_address('2001:0db8:0000:0000:0000:0000:0000:0001'); print(a.compressed); print(a.exploded)\"", m: "^python3 -c .+$", title: "Compresser" },
    { say: "Le préfixe joue le rôle du masque : un `/64` est la taille normale d'un réseau local (64 bits de réseau, 64 bits pour les machines).", cmd: "python3 -c \"import ipaddress as i; n=i.ip_network('2001:db8:abcd:12::/64'); print(n.num_addresses)\"", m: "^python3 -c .+$", title: "Un /64" },
    { say: "Types principaux : `::1` (bouclage), `fe80::/10` (**lien local**, utilisée automatiquement sur chaque interface), `fc00::/7` (privée), `2000::/3` (publique), `ff00::/8` (multicast). Il n'y a plus de diffusion : le multicast la remplace.", cmd: "ip -6 -br address", title: "Mes adresses" },
    { say: "Les outils acceptent IPv6 : `ping -6`, `curl -6`, `dig AAAA`. Ici, le bouclage.", cmd: "ping -6 -c 1 ::1", max: 6, sub: [[/time=[\d.]+ ms/, "time=0.04 ms"]], title: "Ping IPv6" },
    { say: "**Piège** : IPv6 n'est pas « un IPv4 avec de plus longues adresses » : les adresses sont attribuées différemment (SLAAC, plusieurs par interface), ARP est remplacé par NDP, et le pare-feu doit être configuré pour IPv6 **séparément** (un pare-feu IPv4 seul laisse IPv6 grand ouvert)." }
  ],
  recap: ["IPv6 : 128 bits, hexadécimal, `::` remplace une suite de zéros (une seule fois).", "Un réseau local est un /64 ; fe80::/10 est le lien local.", "NDP remplace ARP ; filtrer IPv6 à part."],
  quiz: [["Combien de bits dans une adresse IPv6 ?", ["128", "64", "32", "256"], "Quatre fois IPv4."], ["Que représente fe80::/10 ?", ["Les adresses de lien local", "Les adresses publiques", "Le bouclage", "Le multicast"], "Valables seulement sur le réseau local immédiat."]]
}
];
