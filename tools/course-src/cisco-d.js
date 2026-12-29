// Cisco IOS, leçons 33 à 37. Les sorties ne sont pas écrites ici : elles viennent du simulateur (voir cisco-states.js), car aucun équipement
// Cisco n'était disponible. Leur mise en forme suit de vrais relevés (projet public ntc-templates).
const S = (say, cmd, x = {}) => ({ say, cmd, ...x });
const T = (say) => ({ say });
module.exports = [
{
  t: "Administrer un commutateur à distance", goal: "Donner une adresse et une passerelle à un switch de niveau 2.",  steps: [
    T("Un commutateur de niveau 2 transmet des trames : il n'a **pas besoin d'adresse IP** pour cela. Mais pour l'administrer à distance (SSH, supervision), il lui en faut une. Comme ses ports n'acceptent pas d'adresse, on la donne à une interface **virtuelle**, liée à un VLAN : la **SVI**."),
    S("On crée d'abord un VLAN réservé à l'administration, séparé des utilisateurs.", "vlan 99", { title: "Le VLAN d'administration" }),
    S("L'interface virtuelle porte le numéro du VLAN.", "interface vlan 99", { alt: ["int vlan 99", "interface vlan99"], title: "L'interface virtuelle" }),
    S("On lui donne l'adresse du commutateur.", "ip address 192.168.99.2 255.255.255.0", { title: "L'adresse" }),
    S("On l'active. Elle ne passe `up` que si le VLAN existe **et** qu'au moins un port de ce VLAN est actif.", "no shutdown", { alt: ["no shut"], title: "Activer" }),
    S("Le commutateur ne route pas : pour répondre à un poste d'un **autre** réseau, il lui faut une passerelle, comme à un ordinateur. La commande se tape en configuration **globale**.", "ip default-gateway 192.168.99.254", { title: "La passerelle" }),
    S("On vérifie l'adresse et l'état de l'interface virtuelle.", "do show ip interface brief", { alt: ["do sh ip int br"], title: "Vérifier" }),
    T("**Piège** : `ip default-gateway` ne sert que si le routage IP est **désactivé**. Sur un commutateur de niveau 3 où tu as tapé `ip routing`, elle est ignorée : utilise `ip route 0.0.0.0 0.0.0.0 192.168.99.254`. Symptôme typique d'un oubli : le switch répond depuis son propre réseau, mais pas depuis les autres.")
  ],
  recap: ["Un switch de niveau 2 reçoit son adresse sur une interface virtuelle : `interface vlan N`.", "`ip default-gateway` lui permet de répondre aux autres réseaux.", "Avec `ip routing` actif, on utilise une route par défaut à la place."],
  quiz: [["Où configurer l'adresse d'administration d'un switch de niveau 2 ?", ["Sur une interface VLAN (SVI)", "Sur chaque port", "Sur le port console", "Nulle part, c'est impossible"], "Les ports physiques d'un switch de niveau 2 n'acceptent pas d'adresse IP."], ["Le switch répond depuis son réseau mais pas depuis les autres. Que manque-t-il ?", ["ip default-gateway", "un trunk", "le spanning tree", "un pool DHCP"], "Sans passerelle, il ne sait pas renvoyer la réponse hors de son réseau."], ["Quand `ip default-gateway` est-elle ignorée ?", ["Quand le routage IP est activé", "Quand SSH est activé", "Quand le VLAN 1 est éteint", "Jamais"], "On configure alors une route par défaut avec `ip route`."]]
},
{
  t: "VTP : partager les VLAN, et le piège à connaître", goal: "Lire l'état de VTP et brancher un switch sans effacer les VLAN du réseau.",  steps: [
    T("**VTP** (propre à Cisco) recopie la liste des VLAN d'un commutateur à l'autre à travers les trunks : on crée un VLAN une fois, il apparaît partout. Un **serveur** crée et diffuse, un **client** reçoit, un switch en mode **transparent** gère ses VLAN seul et se contente de relayer."),
    S("`show vtp status` résume la situation. Trois lignes comptent : le **domaine**, le **mode** et surtout le **numéro de révision**, augmenté à chaque modification.", "show vtp status", { alt: ["sh vtp status"], title: "Lire l'état" }),
    T("Le danger est là : la **révision la plus haute gagne**, quel que soit le rôle de l'équipement. Un switch d'occasion, même domaine, révision 52 et trois VLAN : dès son branchement, tous les autres adoptent **sa** liste. Les VLAN absents disparaissent, et tous les ports qui les utilisaient tombent."),
    S("Parade, **avant** de brancher un switch récupéré : on se connecte à lui par la console, câble réseau débranché.", "configure terminal", { alt: ["conf t"], title: "Sur le switch récupéré" }),
    S("On le passe en mode transparent, ce qui remet sa révision à **zéro**.", "vtp mode transparent", { title: "Neutraliser le nouveau venu" }),
    S("On contrôle, câble réseau toujours débranché.", "do show vtp status | include Revision|Operating", { m: "^(do )?sh(ow)? vtp status \\| i(nclude)? (Revision(\\|Operating)?|Operating\\|Revision)$", title: "Contrôler" }),
    T("Beaucoup d'équipes gardent **tous** leurs switchs en mode transparent (ou `vtp mode off` quand le modèle le permet) et créent leurs VLAN avec un outil d'automatisation : un peu plus de travail, mais aucun effacement en chaîne possible. La version 3 de VTP corrige aussi le défaut : seul un **serveur primaire** désigné peut modifier la liste."),
    T("**Piège** : changer le nom de domaine remet aussi la révision à zéro, mais effacer la configuration de démarrage **ne suffit pas** : sur un switch, les VLAN et l'état VTP sont dans un fichier à part, `vlan.dat`, en mémoire flash.")
  ],
  recap: ["VTP recopie les VLAN entre switchs d'un même domaine, par les trunks.", "La révision la plus haute écrase les autres : un switch récupéré peut effacer tous les VLAN.", "Avant de le brancher : `vtp mode transparent`, puis vérifier que la révision vaut 0."],
  quiz: [["Quel switch impose sa liste de VLAN ?", ["Celui au numéro de révision le plus élevé", "Le plus ancien", "Celui qui a le plus de VLAN", "Celui qui a la plus petite adresse MAC"], "D'où le danger d'un switch récupéré à la révision élevée."], ["Que faire avant de brancher un switch d'occasion ?", ["Le passer en mode transparent et vérifier la révision 0", "Lui donner une adresse IP", "Activer PortFast", "Augmenter sa révision"], "Le mode transparent remet la révision à zéro."], ["Où sont enregistrés les VLAN d'un switch ?", ["Dans vlan.dat, en flash", "Dans la startup-config uniquement", "Dans la table MAC", "Sur le serveur DHCP"], "`erase startup-config` ne les efface donc pas."]]
},
{
  t: "Inspection ARP dynamique (DAI)", goal: "Empêcher un poste de se faire passer pour la passerelle.",  steps: [
    T("**ARP** demande « qui a l'adresse 192.168.10.1 ? » et croit la première réponse, sans rien vérifier. Un poste malveillant peut donc répondre « c'est moi » à la place de la passerelle et voir passer tout le trafic : c'est l'**empoisonnement ARP**. La **DAI** (*Dynamic ARP Inspection*) fait vérifier chaque message ARP par le commutateur."),
    S("Vérifier, mais avec quoi ? Avec la table construite par le **DHCP snooping** (leçon 29) : quelle MAC a reçu quelle adresse, sur quel port. La DAI en dépend, il faut donc l'activer avant.", "show ip dhcp snooping binding", { title: "La table de référence" }),
    S("La table est remplie : on peut passer en configuration.", "configure terminal", { alt: ["conf t"], title: "Passer en configuration" }),
    S("On active l'inspection sur le VLAN des postes.", "ip arp inspection vlan 10", { title: "Activer la DAI" }),
    S("Tous les ports sont alors **non fiables**. Le lien vers le routeur doit être déclaré fiable : la passerelle a une adresse fixe, elle n'est pas dans la table.", "interface gigabitethernet0/1", { alt: ["interface g0/1", "int g0/1"], title: "Le port du routeur" }),
    S("Les messages ARP reçus par ce port ne seront pas contrôlés.", "ip arp inspection trust", { title: "Port de confiance" }),
    S("Le poste de fa0/7 prétend être `192.168.10.1`. Or la table lui attribue `192.168.10.37` : le message est jeté, et le journal donne le port, la MAC et l'adresse usurpée.", "do show logging | include DAI", { title: "Une usurpation bloquée" }),
    T("**Piège** : les machines à **adresse fixe** (imprimante, serveur) n'ont pas fait de demande DHCP, donc ne sont pas dans la table : la DAI les coupe. Déclare-les avec une ACL ARP, ou ajoute l'association à la main (`ip source binding`). Autre limite : la DAI plafonne les messages ARP des ports non fiables (15 par seconde par défaut) et met en `err-disabled` celui qui dépasse.")
  ],
  recap: ["Empoisonnement ARP : un poste se fait passer pour la passerelle et intercepte le trafic.", "La DAI compare chaque ARP à la table du DHCP snooping, et jette ce qui ne correspond pas.", "`ip arp inspection vlan N`, `ip arp inspection trust` vers le routeur ; penser aux adresses fixes."],
  quiz: [["Sur quoi s'appuie la DAI pour vérifier un message ARP ?", ["La table du DHCP snooping", "La table de routage", "Le spanning tree", "Le DNS"], "Elle connaît l'association MAC, adresse IP et port de chaque client DHCP."], ["Quel port déclare-t-on fiable ?", ["Celui qui mène au routeur ou à un autre switch", "Ceux des postes", "Aucun", "Tous"], "La passerelle a une adresse fixe, absente de la table."], ["Après activation, une imprimante à adresse fixe ne répond plus. Pourquoi ?", ["Elle n'est pas dans la table DHCP snooping", "Elle n'a pas de VLAN", "Elle est trop lente", "La DAI bloque l'impression"], "Il faut l'ajouter à la main ou par une ACL ARP."]]
},
{
  t: "OSPF en plusieurs aires : les types de LSA", goal: "Comprendre ce que les routeurs s'échangent et ce que l'ABR résume.",  steps: [
    T("Dans une aire OSPF, chaque routeur connaît la **carte complète**. Sur un grand réseau, cette carte devient lourde, et la moindre coupure oblige tout le monde à recalculer. On découpe donc en **aires**, reliées à l'aire 0. Un routeur à cheval sur deux aires est un **ABR** (*Area Border Router*)."),
    S("Les morceaux de carte s'appellent des **LSA**. R1 affiche les siens, classés par type.", "show ip ospf database", { title: "La base OSPF" }),
    T("**Type 1** (*Router Link States*) : chaque routeur décrit ses propres liens. **Type 2** (*Net Link States*) : sur un segment Ethernet, le routeur désigné (**DR**) décrit qui y est branché. Ces deux types ne sortent **jamais** de leur aire."),
    T("**Type 3** (*Summary Net Link States*) : l'**ABR** annonce les réseaux d'une aire dans l'autre, sans donner la carte. R1 sait donc que `172.16.0.0` est joignable **par 2.2.2.2**, rien de plus. C'est ce qui allège les calculs."),
    S("Dans la table de routage, ces réseaux portent le code **`O IA`** (*inter area*), au lieu de `O` pour ceux de la même aire.", "show ip route ospf", { title: "Une route inter-aires" }),
    S("Sur l'ABR, on peut aller plus loin et annoncer **un seul** grand réseau à la place de dizaines de petits : dans R2, sous `router ospf 1`.", "area 1 range 172.16.0.0 255.255.0.0", { title: "Résumer sur l'ABR" }),
    T("Pour les routes venues d'**ailleurs** (une route par défaut, un autre protocole), le routeur qui les injecte est un **ASBR** : il émet des LSA de **type 5**, et l'ABR indique où le trouver par un **type 4**."),
    T("**Piège** : toutes les aires doivent toucher l'**aire 0**. Une aire reliée seulement à une autre aire reste isolée, même si les voisins sont en état `FULL`. Et un résumé trop large attire du trafic vers des réseaux qui n'existent pas.")
  ],
  recap: ["Type 1 : les liens d'un routeur. Type 2 : un segment, décrit par le DR. Ils restent dans leur aire.", "Type 3 : l'ABR annonce les réseaux d'une aire aux autres (routes `O IA`).", "Type 5 : routes externes, émises par un ASBR ; type 4 : où trouver cet ASBR."],
  quiz: [["Quel LSA l'ABR produit-il pour annoncer les réseaux d'une autre aire ?", ["Type 3", "Type 1", "Type 2", "Type 5"], "Le résumé inter-aires, sans la carte détaillée."], ["Que signifie `O IA` dans la table de routage ?", ["Une route OSPF venue d'une autre aire", "Une route OSPF inactive", "Une route externe", "Une route par défaut"], "IA pour inter area."], ["Pourquoi découper en aires ?", ["Pour limiter la taille de la carte et des recalculs", "Pour chiffrer les échanges", "Pour se passer de l'aire 0", "Pour augmenter le débit"], "Une coupure dans une aire n'oblige pas les autres à tout recalculer."]]
},
{
  t: "Tunnel, MTU et MSS : quand seuls les gros paquets échouent", goal: "Reconnaître et corriger un problème de MTU sur un VPN.",  steps: [
    T("Un tunnel (GRE, IPsec) **enveloppe** chaque paquet dans un autre : l'enveloppe prend de la place. Le lien physique accepte 1500 octets (la **MTU**) ; une fois l'enveloppe retirée, il reste environ 1400 octets utiles. Un paquet de 1500 ne passe plus tel quel."),
    T("Le symptôme est déroutant : le ping répond, la connexion SSH s'ouvre, mais une page web **se fige** ou un transfert de fichier bloque. Les petits paquets passent, pas les gros."),
    S("On le prouve avec un gros ping et l'interdiction de fragmenter (`df-bit`) : il échoue.", "ping 10.255.0.2 size 1500 df-bit", { title: "1500 octets : échec" }),
    S("Avec 1400 octets, tout passe : c'est bien une question de taille.", "ping 10.255.0.2 size 1400 df-bit", { title: "1400 octets : succès" }),
    S("On passe en configuration pour corriger.", "configure terminal", { alt: ["conf t"], title: "Passer en configuration" }),
    S("On corrige sur l'interface du tunnel.", "interface tunnel0", { alt: ["interface tunnel 0", "int tunnel0", "int tu0"], title: "L'interface tunnel" }),
    S("On annonce d'abord la vraie taille utile.", "ip mtu 1400", { title: "La MTU du tunnel" }),
    S("Puis on fait en sorte que TCP n'envoie jamais trop gros. À l'ouverture d'une connexion, chaque machine annonce son **MSS**, la quantité de données maximale par segment. Le routeur réécrit cette valeur au passage : 1400 moins 20 octets d'en-tête IP et 20 d'en-tête TCP, soit **1360**.", "ip tcp adjust-mss 1360", { title: "Le MSS" }),
    T("**Piège** : `adjust-mss` n'agit que sur **TCP**. Un flux UDP (voix, DNS volumineux, certains VPN) n'en profite pas. Et ne bloque pas tout l'ICMP dans tes ACL : les routeurs s'en servent pour prévenir qu'un paquet est trop gros (« fragmentation needed »). Le filtrer, c'est créer ce problème.")
  ],
  recap: ["Un tunnel réduit la taille utile : environ 1400 octets au lieu de 1500.", "Test : `ping … size 1500 df-bit`, puis plus petit jusqu'à ce que ça passe.", "Remède : `ip mtu 1400` et `ip tcp adjust-mss 1360` sur l'interface tunnel."],
  quiz: [["Le ping répond mais les pages web se figent dans un VPN. Première piste ?", ["La MTU", "Le DNS", "Le mot de passe", "Le spanning tree"], "Seuls les gros paquets sont perdus."], ["Pourquoi 1360 pour une MTU de 1400 ?", ["On retire 20 octets d'en-tête IP et 20 d'en-tête TCP", "C'est la moitié de la MTU physique", "C'est une valeur au hasard", "On retire l'en-tête Ethernet"], "Le MSS ne compte que les données transportées par TCP."], ["Sur quels flux `ip tcp adjust-mss` agit-elle ?", ["TCP uniquement", "UDP uniquement", "Tous", "ICMP uniquement"], "Le routeur réécrit une valeur propre à l'ouverture des connexions TCP."]]
}
];
