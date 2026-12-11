// Réseau, leçons 1 à 13. Sandbox : conteneur Debian privilégié ; les topologies à plusieurs « machines » utilisent des espaces de noms réseau (ip netns).
const TOPO = `ip netns add a; ip netns add r; ip netns add b
ip link add va type veth peer name ra; ip link set va netns a; ip link set ra netns r
ip link add vb type veth peer name rb; ip link set vb netns b; ip link set rb netns r
ip -n a addr add 10.0.1.2/24 dev va; ip -n r addr add 10.0.1.1/24 dev ra
ip -n r addr add 10.0.2.1/24 dev rb; ip -n b addr add 10.0.2.2/24 dev vb
for n in a r b; do ip -n $n link set lo up; done
ip -n a link set va up; ip -n r link set ra up; ip -n r link set rb up; ip -n b link set vb up
ip netns exec r sysctl -qw net.ipv4.ip_forward=0`;
module.exports = [
{
  t: "Adresse IP, passerelle et premier regard", goal: "Lire l'adresse IP d'une machine et savoir par où sort son trafic.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Un **réseau** relie des machines pour qu'elles s'échangent des données. Chaque interface d'une machine possède une **adresse IP**, qui l'identifie et dit à quel réseau elle appartient." },
    { say: "`ip -br address` résume les interfaces : leur nom, leur état et leur adresse. `lo` est l'interface de **bouclage** (127.0.0.1), la machine qui se parle à elle-même. L'autre est la carte réseau.", cmd: "ip -br address", z: { machine: ["lo : 127.0.0.1/8", "eth0 : 172.17.0.x/16"] }, title: "Mes adresses" },
    { say: "L'adresse est suivie d'un `/16` : c'est le **masque** (leçon 4), qui dit quelle part de l'adresse désigne le réseau. Les machines du même réseau se joignent **directement**.", z: {} },
    { say: "`ip route` affiche la **table de routage**. La ligne `default via ...` désigne la **passerelle** : le routeur qui reçoit tout ce qui sort du réseau local.", cmd: "ip route", z: { reseau: ["réseau local : 172.17.0.0/16", "passerelle : 172.17.0.1"] }, title: "Ma passerelle" },
    { say: "`ping` envoie un petit message pour vérifier qu'une machine répond. Ici, la machine elle-même.", cmd: "ping -c 2 127.0.0.1", max: 8, title: "Un premier ping" },
    { say: "**Piège** : une adresse IP n'est pas liée à la machine mais à une **interface** à un **instant donné**. Elle peut changer (DHCP) et une machine peut en avoir plusieurs, une par interface, voire plusieurs sur la même." }
  ],
  recap: ["Chaque interface a une adresse IP ; `lo` est le bouclage.", "`ip -br address` liste les adresses, `ip route` la table de routage.", "La passerelle (`default via`) est la sortie du réseau local."],
  quiz: [["Que désigne `default via 172.17.0.1` ?", ["La passerelle vers les autres réseaux", "L'adresse de la machine", "Le serveur DNS", "Le masque"], "Tout trafic hors du réseau local part par là."], ["À quoi sert 127.0.0.1 ?", ["La machine se parle à elle-même", "Joindre le routeur", "Accéder à Internet", "Joindre le DNS"], "C'est l'adresse de bouclage."]]
},
{
  t: "Les couches : modèle OSI et TCP/IP", goal: "Situer chaque outil et chaque protocole dans la bonne couche.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Pour comprendre un réseau, on le découpe en **couches** : chacune rend un service à celle du dessus et s'appuie sur celle du dessous. Le modèle **OSI** en compte 7 ; le modèle **TCP/IP**, utilisé en pratique, en regroupe 4 : accès réseau, Internet, transport, application.", z: { reseau: ["7 Application : HTTP, DNS, SSH", "4 Transport : TCP, UDP (ports)", "3 Réseau : IP (adresses, routage)", "2 Liaison : Ethernet (adresses MAC)", "1 Physique : câble, Wi-Fi"] } },
    { say: "**Couche 2 (liaison)** : les adresses **MAC**, propres à chaque carte réseau, valables sur le réseau local.", cmd: "ip -br link", title: "Couche 2" },
    { say: "**Couche 3 (réseau)** : les adresses **IP** et le routage entre réseaux.", cmd: "ip -br address", title: "Couche 3" },
    { say: "**Couche 4 (transport)** : les **ports** et les protocoles TCP/UDP. `ss -tuln` liste les ports TCP et UDP en écoute (ici, aucun).", cmd: "ss -tuln", title: "Couche 4" },
    { say: "**Couche 7 (application)** : le protocole que parlent les programmes, comme HTTP. Chaque requête est **encapsulée** : le message HTTP est placé dans un segment TCP, dans un paquet IP, dans une trame Ethernet.", cmd: "curl -sI https://example.com | head -n 3", m: "^curl -sI https://example\\.com/?( \\| head -n 3)?$", title: "Couche 7" },
    { say: "**Piège** : on dépanne **de bas en haut** : câble et lien (1-2), adresse et route (3), port et service (4), application (7). Un « site ne marche pas » peut venir de n'importe quelle couche." }
  ],
  recap: ["Couches : physique, liaison (MAC), réseau (IP), transport (ports), application.", "Chaque couche encapsule la précédente : HTTP dans TCP dans IP dans Ethernet.", "Diagnostiquer de bas en haut."],
  quiz: [["À quelle couche appartiennent les adresses IP ?", ["La couche réseau (3)", "La couche liaison (2)", "La couche transport (4)", "La couche physique (1)"], "Les adresses MAC sont en couche 2."], ["Les ports TCP/UDP se situent à la couche…", ["Transport (4)", "Réseau (3)", "Application (7)", "Liaison (2)"], "Ils identifient un service sur une machine."]]
},
{
  t: "Une adresse IPv4 en binaire", goal: "Lire une adresse IPv4 comme 32 bits répartis en 4 octets.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Une adresse **IPv4** est un nombre de **32 bits**, écrit en 4 **octets** de 8 bits, chacun en décimal (0 à 255) : `192.168.1.10`. Les ordinateurs la manipulent en binaire ; savoir passer de l'un à l'autre aide à comprendre les masques." },
    { say: "Chaque octet vaut la somme de ses bits : 128, 64, 32, 16, 8, 4, 2, 1. Par exemple 192 = 128 + 64 = `11000000`. `ipcalc` affiche l'adresse en binaire à côté du décimal.", cmd: "ipcalc 192.168.1.10", max: 9, title: "En binaire" },
    { say: "On peut convertir un octet soi-même avec Python : `format(n, '08b')` écrit n sur 8 bits.", cmd: "python3 -c \"print(format(192, '08b'), format(168, '08b'), format(1, '08b'), format(10, '08b'))\"", m: "^python3 -c .+$", title: "Convertir à la main" },
    { say: "Sens inverse : `int('11000000', 2)` redonne le décimal.", cmd: "python3 -c \"print(int('11000000', 2))\"", m: "^python3 -c .+$", title: "Retour en décimal" },
    { say: "Il existe 2³² ≈ 4,3 milliards d'adresses IPv4, ce qui s'est révélé insuffisant : d'où le **NAT** (leçon 20) et **IPv6** (leçon 26).", z: {} },
    { say: "**Piège** : un octet ne dépasse jamais 255 : `192.168.1.256` n'est pas une adresse valide. Et `192.168.001.010` avec des zéros devant peut être interprété comme de l'octal par certains outils : n'écris jamais de zéros inutiles." }
  ],
  recap: ["IPv4 = 32 bits en 4 octets de 0 à 255.", "Valeurs des bits : 128, 64, 32, 16, 8, 4, 2, 1.", "Pas de zéros inutiles devant les octets."],
  quiz: [["Combien de bits dans une adresse IPv4 ?", ["32", "16", "64", "128"], "4 octets × 8 bits."], ["Que vaut 11000000 en décimal ?", ["192", "128", "224", "240"], "128 + 64 = 192."]]
},
{
  t: "Masque de sous-réseau et notation CIDR", goal: "Lire un masque et calculer réseau, diffusion et nombre d'hôtes.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Le **masque** sépare dans l'adresse la partie **réseau** (bits à 1) de la partie **machine** (bits à 0). `255.255.255.0` s'écrit en **CIDR** `/24` : 24 bits pour le réseau, 8 pour les machines. Voyons un exemple concret.", cmd: "ipcalc 192.168.1.10/24", max: 9, title: "Un /24" },
    { say: "Lecture : le **réseau** est `192.168.1.0` (tous les bits machine à 0), la **diffusion** (broadcast) `192.168.1.255` (tous à 1). Entre les deux, **254 machines** utilisables : 2⁸ − 2, car on retire l'adresse du réseau et celle de diffusion.", z: {} },
    { say: "Plus le préfixe est **long**, plus le réseau est **petit**. Un `/16` offre 65 534 machines.", cmd: "ipcalc 10.20.0.0/16 | grep -E \"Netmask|Hosts\"", m: "^ipcalc 10\\.20\\.0\\.0/16( \\| grep .+)?$", title: "Un /16" },
    { say: "Un `/30` ne contient que 2 machines : il sert aux liaisons point à point entre deux routeurs.", cmd: "ipcalc 10.0.0.0/30 | grep -E \"Netmask|HostMin|HostMax|Hosts\"", m: "^ipcalc 10\\.0\\.0\\.0/30( \\| grep .+)?$", title: "Un /30" },
    { say: "Pour savoir si deux machines sont sur le même réseau, on applique le masque à chacune : si les résultats sont égaux, elles se joignent directement. Sinon, elles passent par un routeur.", cmd: "ipcalc 192.168.1.200/25 | grep -E \"Network|Broadcast\"", m: "^ipcalc 192\\.168\\.1\\.200/25( \\| grep .+)?$", title: "Quel réseau ?" },
    { say: "**Piège** : `192.168.1.200/25` n'est **pas** dans le réseau `192.168.1.0` mais dans `192.168.1.128/25` : un /25 coupe le dernier octet en deux. C'est la confusion classique des débutants en sous-réseaux." }
  ],
  recap: ["CIDR : `/n` = n bits de réseau ; plus n est grand, plus le réseau est petit.", "Machines utilisables = 2^(32−n) − 2.", "Réseau = bits machine à 0 ; diffusion = bits machine à 1."],
  quiz: [["Combien de machines dans un /24 ?", ["254", "256", "255", "128"], "256 adresses moins réseau et diffusion."], ["Quel masque correspond à /25 ?", ["255.255.255.128", "255.255.255.192", "255.255.255.0", "255.255.254.0"], "Le dernier octet commence par 1 puis sept 0 : 128."]]
},
{
  t: "Découper en sous-réseaux", goal: "Diviser un réseau en plusieurs sous-réseaux de même taille.",
  init: { machine: [], reseau: ["192.168.10.0/24"], flux: [] },
  steps: [
    { say: "Un seul grand réseau mélange tout le monde : mauvaise sécurité, diffusions envahissantes. On le **découpe** en sous-réseaux (un par service, un par site…). On **emprunte** des bits de la partie machine pour les ajouter à la partie réseau.", z: {} },
    { say: "Un `/24` découpé en `/26` donne **4 sous-réseaux** (2 bits empruntés : 2² = 4) de 64 adresses chacun. `sipcalc -s 26` les énumère.", cmd: "sipcalc 192.168.10.0/24 -s 26", max: 12, z: { reseau: ["192.168.10.0/26", "192.168.10.64/26", "192.168.10.128/26", "192.168.10.192/26"] }, title: "Découper" },
    { say: "On détaille le deuxième sous-réseau : plage utilisable, diffusion, nombre de machines.", cmd: "ipcalc 192.168.10.64/26 | grep -E \"Network|HostMin|HostMax|Broadcast|Hosts\"", m: "^ipcalc 192\\.168\\.10\\.64/26( \\| grep .+)?$", title: "Un sous-réseau" },
    { say: "Méthode rapide : la **taille du bloc** = 256 − (dernier octet du masque). Pour `255.255.255.192`, 256 − 192 = 64 : les sous-réseaux commencent aux multiples de 64 (0, 64, 128, 192).", z: {} },
    { say: "Quelle machine est où ? `192.168.10.130` est entre 128 et 191 : c'est le troisième sous-réseau. On le vérifie.", cmd: "sipcalc 192.168.10.130/26 | grep -E \"Network address|Broadcast|Usable\"", m: "^sipcalc 192\\.168\\.10\\.130/26( \\| grep .+)?$", title: "Retrouver le réseau" },
    { say: "**Piège** : on **ne mélange pas** les tailles sans méthode. Pour des besoins différents (50, 20 et 10 machines), on utilise le **VLSM** : on découpe par ordre décroissant (un /26 pour 50, un /27 pour 20, un /28 pour 10), en alignant chaque bloc sur sa taille." }
  ],
  recap: ["Découper = emprunter des bits machine : n bits donnent 2ⁿ sous-réseaux.", "Taille du bloc = 256 − octet du masque ; les réseaux démarrent à ses multiples.", "VLSM : tailles différentes, du plus grand au plus petit."],
  quiz: [["En combien de sous-réseaux un /24 se découpe-t-il en /26 ?", ["4", "2", "8", "6"], "2 bits empruntés : 2² = 4."], ["Quelle est la taille d'un bloc /27 ?", ["32 adresses", "64 adresses", "16 adresses", "30 adresses"], "2⁵ = 32 adresses (30 utilisables)."]]
},
{
  t: "Adresses privées, publiques et spéciales", goal: "Reconnaître les plages réservées et savoir ce qui est routable sur Internet.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Certaines plages sont **privées** (RFC 1918) : utilisables librement en interne, **jamais routées sur Internet**. Ce sont `10.0.0.0/8`, `172.16.0.0/12` et `192.168.0.0/16`. Tout le reste est **public** (sauf plages spéciales).", z: { reseau: ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"] } },
    { say: "Le module `ipaddress` de Python sait classer une adresse.", cmd: "python3 -c \"import ipaddress as i; [print(a, i.ip_address(a).is_private) for a in ['10.1.2.3','172.20.5.9','192.168.0.1','8.8.8.8']]\"", m: "^python3 -c .+$", title: "Privée ou publique ?" },
    { say: "Plages **spéciales** à connaître : `127.0.0.0/8` (bouclage), `169.254.0.0/16` (**APIPA** : une machine qui n'a pas trouvé de serveur DHCP s'auto-attribue une adresse de ce type), `224.0.0.0/4` (multicast), `0.0.0.0` (« toutes les interfaces » ou « inconnue »).", cmd: "python3 -c \"import ipaddress as i; [print(a, 'bouclage' if i.ip_address(a).is_loopback else 'lien local' if i.ip_address(a).is_link_local else 'multicast' if i.ip_address(a).is_multicast else '-') for a in ['127.0.0.1','169.254.10.20','224.0.0.1']]\"", m: "^python3 -c .+$", title: "Plages spéciales" },
    { say: "Un `172.17.x.x` de Docker est **privé** : c'est pourquoi les conteneurs sortent sur Internet via du **NAT** (leçon 20).", cmd: "ip -br address show eth0", title: "Et mon adresse ?" },
    { say: "**Piège** : les plages privées de deux entreprises **se chevauchent** souvent (`192.168.1.0/24` partout). Au moment de relier deux réseaux (VPN, fusion), il faut renuméroter ou traduire. Planifie ton plan d'adressage dès le départ." }
  ],
  recap: ["Privées : 10/8, 172.16/12, 192.168/16 ; non routables sur Internet.", "Spéciales : 127/8 bouclage, 169.254/16 APIPA, 224/4 multicast.", "Anticiper les chevauchements lors de l'interconnexion."],
  quiz: [["Quelle adresse est privée ?", ["172.20.5.9", "172.32.5.9", "8.8.8.8", "100.200.1.1"], "172.16.0.0/12 couvre 172.16 à 172.31."], ["Que signifie une adresse en 169.254.x.x ?", ["Le DHCP n'a pas répondu (APIPA)", "Une adresse Internet", "Un serveur DNS", "Le bouclage"], "La machine s'est auto-attribuée une adresse locale."]]
},
{
  t: "ICMP et ping", goal: "Tester la joignabilité d'une machine et lire le résultat.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "`ping` envoie des messages **ICMP echo request** et attend des **echo reply** : il mesure si la machine répond et en combien de temps. `-c 3` limite à 3 essais (sous Windows : `-n 3`).", cmd: "ping -c 3 127.0.0.1", max: 8, title: "Ping local" },
    { say: "Lecture : `ttl` est la durée de vie restante du paquet (décrémentée à chaque routeur), `time` le **délai aller-retour** (RTT). La ligne finale résume les pertes et les délais min/moyen/max.", z: {} },
    { say: "On joint une adresse publique : un **serveur DNS** de Cloudflare.", cmd: "ping -c 3 1.1.1.1", max: 8, title: "Vers Internet" },
    { say: "Quand la destination n'existe pas ou n'est pas joignable, on obtient des échecs. `-W 1` attend 1 s au maximum par réponse. Ici, une adresse du réseau de documentation (RFC 5737), qui ne répond jamais.", cmd: "ping -c 2 -W 1 192.0.2.1", max: 8, title: "Sans réponse" },
    { say: "**Piège** : l'absence de réponse au ping ne prouve pas que la machine est éteinte : de nombreux pare-feu **bloquent l'ICMP**. Et inversement, un ping réussi ne prouve pas que le **service** (web, base) fonctionne : on teste ensuite le port." }
  ],
  recap: ["`ping` envoie des echo ICMP et mesure le délai aller-retour.", "TTL décroît à chaque routeur ; perte = 100 % si injoignable.", "Un ping muet ne prouve rien : l'ICMP est souvent filtré."],
  quiz: [["À quoi sert le TTL ?", ["Limiter la durée de vie d'un paquet", "Mesurer la bande passante", "Chiffrer le paquet", "Choisir le port"], "Il évite les boucles infinies."], ["Un ping échoue : la machine est-elle forcément éteinte ?", ["Non, l'ICMP peut être filtré", "Oui", "Oui si le TTL est bas", "Oui si le DNS répond"], "Un pare-feu peut bloquer l'ICMP."]]
},
{
  t: "traceroute : le chemin d'un paquet", goal: "Voir par quels routeurs passe un paquet pour atteindre sa destination.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "`traceroute` révèle la **route** : il envoie des paquets avec un TTL de 1, puis 2, puis 3… Chaque routeur qui décrémente le TTL à zéro répond « temps dépassé », ce qui dévoile son adresse. `-n` évite les résolutions DNS (plus rapide)." },
    { say: "Premiers sauts vers un serveur public. Chaque ligne est un routeur avec trois mesures de délai ; `* * *` signifie « pas de réponse » (routeur qui ne répond pas, pas forcément une panne).", cmd: "traceroute -n -m 4 1.1.1.1", max: 8, sub: [[/\d+\.\d+ ms/g, "x.xx ms"]], title: "Le chemin" },
    { say: "`ip route get` indique **sans rien envoyer** par quelle interface et quelle passerelle partira un paquet vers une destination : c'est le premier saut de traceroute.", cmd: "ip route get 1.1.1.1", title: "Le premier saut" },
    { say: "Pour une destination du réseau local, pas de passerelle : le paquet part directement.", cmd: "ip route get 172.17.0.5", title: "Réseau local" },
    { say: "**Piège** : le chemin d'**aller** et celui de **retour** peuvent différer. Et les délais d'un saut intermédiaire ne s'additionnent pas : un routeur peut répondre lentement à traceroute tout en transmettant vite le trafic réel." }
  ],
  recap: ["`traceroute -n destination` liste les routeurs traversés.", "`* * *` : pas de réponse à ce saut.", "`ip route get adresse` donne le premier saut sans envoyer de paquet."],
  quiz: [["Comment traceroute découvre-t-il les routeurs ?", ["En faisant augmenter le TTL", "En lisant la table de routage distante", "Par DNS", "Par ARP"], "Chaque routeur répond quand le TTL atteint zéro."], ["Que signifie `* * *` ?", ["Pas de réponse à ce saut", "Une adresse masquée", "Une panne certaine", "Un pare-feu local"], "Le routeur peut simplement ne pas répondre."]]
},
{
  t: "Adresses MAC et ARP", goal: "Comprendre comment une machine retrouve l'adresse MAC d'une autre sur le réseau local.",
  setup: `${TOPO}`,
  init: { machine: ["a : 10.0.1.2", "r : 10.0.1.1 (routeur)"], reseau: [], flux: [] },
  steps: [
    { say: "Sur un réseau local, les trames Ethernet sont livrées grâce aux adresses **MAC** (48 bits, propres à chaque carte), pas aux adresses IP. Pour envoyer à `10.0.1.1`, la machine `a` doit d'abord connaître **sa MAC** : c'est le rôle du protocole **ARP**. Nous utilisons ici deux machines virtuelles reliées (`a` et le routeur `r`).", z: {} },
    { say: "L'adresse MAC de la carte de `a` : champ `link/ether`.", cmd: "ip -n a link show va", title: "Ma MAC" },
    { say: "Au départ, la table des voisins (**cache ARP**) de `a` est vide.", cmd: "ip -n a neigh", title: "Voisins connus" },
    { say: "On envoie un ping : `a` diffuse d'abord une question ARP (« qui a 10.0.1.1 ? »), le routeur répond avec sa MAC, puis le ping part.", cmd: "ip netns exec a ping -c 1 10.0.1.1", max: 6, z: { flux: ["a → tous : ARP « qui a 10.0.1.1 ? »", "r → a : ARP « moi, MAC aa:bb… »", "a → r : ICMP echo"] }, title: "Un ping" },
    { say: "Le cache ARP contient maintenant l'entrée apprise : IP ↔ MAC, état `REACHABLE`.", cmd: "ip -n a neigh", sub: [[/lladdr [0-9a-f:]+/, "lladdr 2a:5e:10:93:c4:7b"]], title: "Le cache ARP" },
    { say: "**Piège** : ARP n'a aucune authentification : une machine malveillante peut répondre à la place d'une autre (**ARP spoofing**) et détourner le trafic. Les commutateurs managés proposent des protections (Dynamic ARP Inspection)." }
  ],
  recap: ["Sur un réseau local, la livraison repose sur les adresses MAC.", "ARP associe une adresse IP à une adresse MAC (cache : `ip neigh`).", "ARP n'est pas authentifié : risque d'usurpation."],
  quiz: [["À quoi sert ARP ?", ["Trouver l'adresse MAC d'une adresse IP locale", "Résoudre un nom en IP", "Attribuer une IP", "Chiffrer le trafic"], "Il fait le lien IP ↔ MAC."], ["Quelle commande affiche le cache ARP ?", ["ip neigh", "ip route", "ip addr", "ss"], "neighbour = voisin."]]
},
{
  t: "Configurer une adresse et une interface", goal: "Ajouter une adresse IP à une interface, l'activer et vérifier.",
  init: { machine: [], reseau: [], flux: [] },
  steps: [
    { say: "Une adresse peut être **statique** (écrite à la main, pour un serveur) ou **dynamique**, distribuée par un serveur **DHCP** (poste de travail, Wi-Fi). Pour s'entraîner sans toucher à la vraie carte, on crée une interface **virtuelle** de type `dummy`.", z: {} },
    { say: "`ip link add` crée l'interface. Elle existe mais est **éteinte** (`DOWN`) et n'a pas d'adresse.", cmd: "ip link add dum0 type dummy && ip -br address show dum0", m: "^ip link add dum0 type dummy( && ip -br address show dum0)?$", z: { machine: ["dum0 : DOWN, sans adresse"] }, title: "Créer l'interface" },
    { say: "`ip address add` attribue une adresse avec son masque.", cmd: "ip address add 10.99.0.1/24 dev dum0", z: { machine: ["dum0 : DOWN, 10.99.0.1/24"] }, title: "Ajouter l'adresse" },
    { say: "`ip link set ... up` active l'interface.", cmd: "ip link set dum0 up && ip -br address show dum0", m: "^ip link set dum0 up( && ip -br address show dum0)?$", z: { machine: ["dum0 : UP, 10.99.0.1/24"] }, title: "Activer" },
    { say: "L'ajout de l'adresse a créé automatiquement une **route** pour son réseau.", cmd: "ip route show dev dum0", title: "La route associée" },
    { say: "**Piège** : ces commandes modifient la configuration **en mémoire** ; au redémarrage, tout disparaît. La configuration durable passe par les fichiers du système (netplan, NetworkManager, `/etc/network/interfaces`). Et deux machines ne doivent jamais avoir la même adresse (conflit IP)." }
  ],
  recap: ["`ip link add`, `ip address add`, `ip link set ... up`.", "Ajouter une adresse crée la route du réseau correspondant.", "Statique ou DHCP ; configuration durable dans les fichiers système."],
  quiz: [["Quelle commande attribue une adresse ?", ["ip address add 10.0.0.1/24 dev eth0", "ip link add 10.0.0.1", "ip route add 10.0.0.1", "ifconfig up"], "Il faut l'adresse, le masque et l'interface."], ["Cette configuration survit-elle au redémarrage ?", ["Non, elle est en mémoire", "Oui", "Oui avec sudo", "Seulement pour dummy"], "Il faut l'écrire dans la configuration persistante."]]
},
{
  t: "Router entre deux réseaux", goal: "Faire communiquer deux réseaux distincts grâce à un routeur.",
  setup: `${TOPO}`,
  init: { machine: ["a : 10.0.1.2/24", "r (routeur) : 10.0.1.1 et 10.0.2.1", "b : 10.0.2.2/24"], reseau: ["réseau 1 : 10.0.1.0/24", "réseau 2 : 10.0.2.0/24"], flux: [] },
  steps: [
    { say: "Trois machines virtuelles : `a` (réseau 10.0.1.0/24), `b` (réseau 10.0.2.0/24) et un **routeur** `r` qui touche les deux. Les machines ne se voient pas directement : c'est le routeur qui fait le lien.", cmd: "ip -n r -br address", title: "Le routeur" },
    { say: "`a` joint le routeur sans problème : même réseau.", cmd: "ip netns exec a ping -c 1 10.0.1.1", max: 6, title: "Même réseau" },
    { say: "Mais `b` est sur un autre réseau, et `a` ne sait pas comment l'atteindre : aucune route.", cmd: "ip netns exec a ping -c 1 10.0.2.2", title: "Autre réseau : échec" },
    { say: "On indique à `a` et à `b` que **leur passerelle par défaut** est le routeur (« pour tout ce qui n'est pas ici, passe par lui »).", hidden: "ip -n a route add default via 10.0.1.1; ip -n b route add default via 10.0.2.1", z: {} },
    { say: "Le paquet part maintenant vers le routeur, mais celui-ci **ne transmet pas** : le **forwarding** IP est désactivé par défaut sur une machine Linux (par sécurité).", cmd: "ip netns exec a ping -c 1 -W 1 10.0.2.2", title: "Le routeur ne transmet pas" },
    { say: "On active le transfert de paquets sur le routeur.", cmd: "ip netns exec r sysctl -w net.ipv4.ip_forward=1", title: "Activer le forwarding" },
    { say: "Le ping traverse le routeur : le TTL a perdu 1 au passage.", cmd: "ip netns exec a ping -c 1 10.0.2.2", max: 6, z: { flux: ["a → r → b : ping, TTL 63"] }, title: "Ça passe" },
    { say: "**Piège** : il faut **deux sens** : `a` doit savoir joindre `b` **et** `b` doit savoir répondre à `a`. Une route manquante au retour donne des pings « sans réponse », qui ressemblent à une panne à l'aller." }
  ],
  recap: ["Un routeur relie plusieurs réseaux ; les machines le désignent comme passerelle.", "Sous Linux, `net.ipv4.ip_forward=1` permet de transmettre.", "Le routage doit exister dans les deux sens."],
  quiz: [["Que faire si un ping vers un autre réseau échoue ?", ["Vérifier route, passerelle et forwarding", "Redémarrer le navigateur", "Changer le DNS", "Changer le masque"], "Les causes sont presque toujours de couche 3."], ["Pourquoi le TTL diminue-t-il de 1 ?", ["Le paquet a traversé un routeur", "Il a été chiffré", "Il a changé de réseau seulement", "C'est un bug"], "Chaque routeur décrémente le TTL."]]
},
{
  t: "Tables de routage et routes statiques", goal: "Lire une table de routage et ajouter des routes précises.",
  setup: `${TOPO}
ip -n a route add default via 10.0.1.1; ip -n b route add default via 10.0.2.1
ip netns exec r sysctl -qw net.ipv4.ip_forward=1`,
  init: { machine: ["a : 10.0.1.2/24", "r : 10.0.1.1 / 10.0.2.1", "b : 10.0.2.2/24"], reseau: ["10.0.1.0/24", "10.0.2.0/24"], flux: [] },
  steps: [
    { say: "La **table de routage** associe à chaque destination une **sortie** : directe, ou via un routeur. À chaque paquet, Linux choisit la route la **plus précise** (le plus long préfixe). La machine `a` a ici une route directe pour son réseau et une route par défaut.", cmd: "ip -n a route", title: "La table de a" },
    { say: "`ip route get` simule la décision pour une destination.", cmd: "ip -n a route get 10.0.2.2", title: "Quelle route ?" },
    { say: "On supprime la route par défaut et on la remplace par une **route statique** vers le seul réseau voulu : 10.0.2.0/24 via le routeur. C'est plus restrictif : seul ce réseau est joignable.", cmd: "ip -n a route del default && ip -n a route add 10.0.2.0/24 via 10.0.1.1", m: "^ip -n a route del default && ip -n a route add 10\\.0\\.2\\.0/24 via 10\\.0\\.1\\.1$", title: "Route statique" },
    { say: "La table a changé : plus de ligne `default`.", cmd: "ip -n a route", title: "La nouvelle table" },
    { say: "Le réseau 10.0.2.0/24 reste joignable… mais pas Internet, faute de route par défaut.", cmd: "ip netns exec a ping -c 1 10.0.2.2 && ip netns exec a ping -c 1 8.8.8.8", m: "^ip netns exec a ping -c 1 10\\.0\\.2\\.2 && ip netns exec a ping -c 1 8\\.8\\.8\\.8$", max: 10, title: "Test" },
    { say: "**Piège** : une route statique ne s'adapte pas aux pannes. Sur de grands réseaux, des protocoles de **routage dynamique** (OSPF, BGP) échangent les routes entre routeurs. Et les routes ajoutées avec `ip route` ne survivent pas au redémarrage." }
  ],
  recap: ["La table de routage choisit la route la plus précise (plus long préfixe).", "`ip route`, `ip route get`, `ip route add|del`.", "Routes statiques simples ; OSPF/BGP pour le dynamique."],
  quiz: [["Quelle route est choisie quand plusieurs correspondent ?", ["La plus précise (plus long préfixe)", "La première de la liste", "La plus récente", "La plus courte"], "/24 l'emporte sur /8, et sur la route par défaut."], ["Que signifie « route par défaut » ?", ["Destination inconnue : passer par la passerelle", "Route de secours inutile", "Route vers le DNS", "Route de bouclage"], "0.0.0.0/0 correspond à tout."]]
},
{
  t: "Ports et sockets", goal: "Comprendre ce qu'est un port et savoir qui écoute sur quoi.",
  setup: `nc -l 9000 >/dev/null 2>&1 &
python3 -m http.server 8000 --bind 0.0.0.0 >/dev/null 2>&1 &
sleep 1`,
  init: { machine: ["service : nc sur 9000", "service : http.server sur 8000"], reseau: [], flux: [] },
  steps: [
    { say: "Une adresse IP désigne une **machine** ; un **port** (0 à 65535) désigne un **service** sur cette machine. Un **socket** est le couple adresse + port d'un côté d'une connexion. Les ports connus : 22 (SSH), 53 (DNS), 80 (HTTP), 443 (HTTPS), 3306 (MySQL), 5432 (PostgreSQL).", z: {} },
    { say: "`ss -tln` liste les **ports TCP en écoute** (`-t` TCP, `-l` listening, `-n` numérique). Deux services écoutent : un sur 8000, un sur 9000. `0.0.0.0` signifie « sur toutes les interfaces ».", cmd: "ss -tln", title: "Qui écoute ?" },
    { say: "`-p` ajoute le **processus** qui possède le port : indispensable pour répondre à « qu'est-ce qui occupe le port 8000 ? ».", cmd: "ss -tlnp", sub: [[/pid=\d+/g, "pid=1234"], [/fd=\d+/g, "fd=3"]], title: "Quel programme ?" },
    { say: "`nc -z` (zéro entrée/sortie) teste si un port **accepte** une connexion. Code retour 0 = ouvert.", cmd: "nc -z -v 127.0.0.1 8000", title: "Tester un port ouvert" },
    { say: "Et un port fermé : la machine répond « refusé ».", cmd: "nc -z -v 127.0.0.1 8001", title: "Tester un port fermé" },
    { say: "**Piège** : un port « fermé » (connexion refusée tout de suite) diffère d'un port « filtré » par un pare-feu (aucune réponse, délai d'attente). Cette différence guide le diagnostic. Et les ports inférieurs à 1024 sont réservés à l'administrateur." }
  ],
  recap: ["Port = identifie un service sur une machine ; socket = adresse + port.", "`ss -tlnp` : qui écoute et quel processus.", "Refusé ≠ filtré : réponse immédiate ou silence."],
  quiz: [["Comment connaître le programme qui utilise le port 8000 ?", ["ss -tlnp", "ping", "ip route", "traceroute"], "-p affiche le processus."], ["Un connect qui expire sans réponse suggère…", ["Un pare-feu qui filtre", "Un port fermé", "Un DNS erroné", "Un masque faux"], "Un port fermé répond « refusé »."]]
},
{
  t: "Transport : TCP et UDP", goal: "Comparer TCP (connecté, fiable) et UDP (sans connexion) sur de vrais échanges.",
  setup: `nc -l 9000 > /tmp/tcp.txt 2>&1 &
nc -u -l 9001 > /tmp/udp.txt 2>&1 &
sleep 1`,
  init: { machine: ["écoute TCP 9000", "écoute UDP 9001"], reseau: [], flux: [] },
  steps: [
    { say: "**TCP** établit une **connexion** (poignée de main), numérote les octets, retransmet ce qui est perdu et garantit l'ordre : web, mail, SSH, bases de données. **UDP** envoie des **datagrammes** sans connexion ni garantie, mais plus vite et sans attente : DNS, voix, vidéo, jeux.", z: {} },
    { say: "On envoie une ligne en **TCP** vers l'écouteur du port 9000. `-N` ferme la connexion à la fin de l'entrée.", cmd: "echo \"bonjour en TCP\" | nc -N 127.0.0.1 9000", title: "Envoi TCP" },
    { say: "L'écouteur a reçu le message.", cmd: "cat /tmp/tcp.txt", title: "Reçu" },
    { say: "Même chose en **UDP** (`-u`) vers le port 9001. Pas de connexion à établir : le datagramme part directement.", cmd: "echo \"bonjour en UDP\" | nc -u -w 1 127.0.0.1 9001", title: "Envoi UDP" },
    { say: "Reçu aussi : en local, rien ne se perd.", cmd: "cat /tmp/udp.txt", title: "Reçu" },
    { say: "Mais sur un vrai réseau, **rien ne dit** qu'un datagramme UDP est arrivé : `nc -zu` sur un port UDP fermé n'affiche pas toujours d'erreur. C'est à l'application de gérer les pertes.", cmd: "nc -zvu -w 1 127.0.0.1 9999; echo \"code : $?\"", m: "^nc -zvu -w 1 127\\.0\\.0\\.1 9999; echo \"code : \\$\\?\"$", title: "UDP sans garantie" },
    { say: "**Piège** : « UDP est non fiable » ne veut pas dire « mauvais ». Les protocoles qui l'utilisent (DNS, QUIC/HTTP3) ajoutent leurs propres mécanismes de fiabilité si besoin." }
  ],
  recap: ["TCP : connexion, ordre, retransmission. UDP : datagrammes, sans garantie, rapide.", "`nc host port` (TCP) et `nc -u` (UDP) pour tester.", "UDP : l'application gère les pertes."],
  quiz: [["Quel protocole choisir pour une visioconférence ?", ["UDP", "TCP uniquement", "ICMP", "ARP"], "Mieux vaut perdre une image que la retarder."], ["Que garantit TCP ?", ["Livraison dans l'ordre et sans perte", "Chiffrement", "Rapidité maximale", "Anonymat"], "Au prix d'une connexion et de retransmissions."]]
}
];
