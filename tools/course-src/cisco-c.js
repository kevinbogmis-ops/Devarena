// Cisco IOS, leçons 27 à 32. Les sorties ne sont pas écrites ici : elles viennent du simulateur (voir cisco-states.js), car aucun équipement
// Cisco n'était disponible. Leur mise en forme suit de vrais relevés (projet public ntc-templates).
const S = (say, cmd, x = {}) => ({ say, cmd, ...x });
const T = (say) => ({ say });
module.exports = [
{
  t: "ACL nommées et ACL étendues", goal: "Filtrer le trafic avec une liste d'accès nommée et étendue, et la lire.",  steps: [
    T("Une **ACL** (liste de contrôle d'accès) est une suite de règles `permit` / `deny` lues **dans l'ordre** ; la première qui correspond s'applique. Une ACL **étendue** filtre sur la source, la destination, le protocole et le port ; une ACL **nommée** se lit et se modifie plus facilement qu'une numérotée."),
    S("On crée une ACL étendue nommée `WEB-ONLY`. L'invite passe en `R1(config-ext-nacl)#`.", "ip access-list extended WEB-ONLY", { title: "Créer l'ACL" }),
    S("Première règle : on autorise le réseau 192.168.10.0/24 à joindre n'importe quel serveur en HTTPS (TCP 443). Le masque générique `0.0.0.255` est l'inverse du masque de sous-réseau.", "permit tcp 192.168.10.0 0.0.0.255 any eq 443", { title: "Autoriser le HTTPS" }),
    S("Deuxième règle : HTTP (TCP 80).", "permit tcp 192.168.10.0 0.0.0.255 any eq 80", { title: "Autoriser le HTTP" }),
    S("Troisième : on refuse **explicitement** le reste, avec `log` pour tracer les paquets rejetés. (Il existe de toute façon un `deny any` implicite à la fin de toute ACL.)", "deny ip any any log", { title: "Tout refuser en journalisant" }),
    S("On sort du mode ACL et on applique la liste sur l'interface **vers le réseau interne**, dans le sens **entrant** (`in`) : les paquets sont filtrés dès leur arrivée.", "interface gigabitethernet0/1", { alt: ["interface g0/1", "int g0/1"], title: "Choisir l'interface" }),
    S("L'application se fait avec `ip access-group`.", "ip access-group WEB-ONLY in", { title: "Appliquer sur l'interface" }),
    S("On vérifie : `show access-lists` liste les règles avec un **compteur** de correspondances (`matches`) et un numéro de séquence.", "do show access-lists WEB-ONLY", { title: "Lire les compteurs" }),
    T("**Piège** : l'**ordre** compte (une règle large placée trop haut masque les suivantes) et le `deny` implicite final bloque tout ce qui n'est pas autorisé, y compris le trafic de routage ou de gestion que tu as oublié. Une ACL appliquée dans le mauvais sens (`in` au lieu de `out`) ne filtre pas ce que tu crois. Règle de pratique : ACL étendue au plus près de la **source**, ACL standard au plus près de la **destination**.")
  ],
  recap: ["ACL : règles lues dans l'ordre, `deny` implicite à la fin.", "`ip access-list extended NOM`, puis `permit`/`deny` ; `ip access-group NOM in|out` sur l'interface.", "`show access-lists` affiche les règles et leurs compteurs."],
  quiz: [["Que fait une ACL à la fin de ses règles ?", ["Un deny implicite", "Un permit implicite", "Rien", "Elle redémarre"], "Tout ce qui n'est pas explicitement autorisé est refusé."], ["Où place-t-on une ACL étendue ?", ["Au plus près de la source", "Au plus près de la destination", "Sur le switch d'accès uniquement", "N'importe où"], "On bloque le trafic tôt, avant qu'il traverse le réseau."], ["Quelle commande applique une ACL à une interface ?", ["ip access-group NOM in", "access-list apply NOM", "ip filter NOM", "permit interface NOM"], "On précise aussi le sens : in ou out."]]
},
{
  t: "HSRP : une passerelle redondante", goal: "Configurer deux routeurs pour partager une adresse de passerelle virtuelle.",  steps: [
    T("Si le routeur qui sert de **passerelle par défaut** tombe, tout un réseau perd la sortie. **HSRP** (Hot Standby Router Protocol, propre à Cisco) fait partager à deux routeurs une **adresse IP virtuelle** : les postes pointent dessus, et l'un des routeurs en prend la charge, l'autre le relève en cas de panne."),
    S("Sur R1, interface côté LAN (192.168.10.2/24) : on déclare le groupe 1 et l'adresse virtuelle **192.168.10.1**, celle que les postes utilisent comme passerelle. R2 la porte déjà : R1 se place en veille.", "standby 1 ip 192.168.10.1", { title: "Adresse virtuelle" }),
    S("R1 doit être le routeur **actif** : on lui donne la priorité la plus haute (100 par défaut).", "standby 1 priority 110", { title: "Priorité" }),
    S("Une priorité plus haute ne suffit pas : R2 est déjà actif et garde le rôle. `preempt` autorise R1 à le **prendre** tout de suite, et à le reprendre quand il revient après une panne.", "standby 1 preempt", { title: "Reprendre la main" }),
    S("On vérifie : R1 est actif, R2 en veille (standby), l'adresse virtuelle est bien celle attendue.", "do show standby brief", { title: "Lire l'état" }),
    S("`show standby` donne le détail : temporisateurs, adresse MAC virtuelle (préfixe `0000.0c07.ac` suivi du numéro de groupe) et historique.", "do show standby", { title: "Le détail" }),
    T("**Piège** : la configuration doit être **cohérente des deux côtés** (même groupe, même adresse virtuelle, des adresses réelles différentes). HSRP ne protège que la passerelle : si tu veux aussi résister à la panne du lien en amont, suis-le avec `standby 1 track` (qui baisse la priorité si l'interface de sortie tombe). HSRP est propriétaire Cisco ; son équivalent ouvert est **VRRP**.")
  ],
  recap: ["HSRP partage une IP virtuelle entre deux routeurs : l'un actif, l'autre en veille.", "`standby 1 ip`, `priority`, `preempt` ; `show standby brief` pour contrôler.", "Les postes ont l'adresse virtuelle comme passerelle ; VRRP est l'équivalent ouvert."],
  quiz: [["À quoi sert HSRP ?", ["À rendre la passerelle par défaut redondante", "À chiffrer le routage", "À filtrer des paquets", "À distribuer des adresses IP"], "Une IP virtuelle survit à la panne d'un routeur."], ["Que fait preempt ?", ["Permet de reprendre le rôle actif au retour du routeur prioritaire", "Bloque les paquets", "Change l'adresse MAC", "Désactive HSRP"], "Sinon le routeur de secours reste actif."], ["Quel protocole ouvert est l'équivalent ?", ["VRRP", "OSPF", "STP", "LACP"], "VRRP est standardisé (RFC)."]]
},
{
  t: "DHCP relais et DHCP snooping", goal: "Faire traverser un routeur aux requêtes DHCP et protéger le réseau des faux serveurs.",  steps: [
    T("Les requêtes DHCP sont des **diffusions** : un routeur ne les transmet pas. Si le serveur DHCP est dans un autre réseau, il faut un **relais** (`ip helper-address`) qui les convertit en messages dirigés vers le serveur. Et pour empêcher un faux serveur DHCP sur le LAN, le commutateur applique le **DHCP snooping**."),
    S("Sur R1, on entre dans l'interface côté clients.", "interface gigabitethernet0/1", { alt: ["interface g0/1", "int g0/1"], title: "Interface des clients" }),
    S("Le relais : les diffusions DHCP reçues sur cette interface sont renvoyées en unicast vers le serveur 10.0.0.10.", "ip helper-address 10.0.0.10", { title: "Relais" }),
    S("Sur le commutateur, on active le **snooping** globalement puis pour le VLAN 10.", "ip dhcp snooping", { title: "Activer le snooping" }),
    S("Puis pour le VLAN concerné.", "ip dhcp snooping vlan 10", { title: "Pour le VLAN 10" }),
    S("Le port qui mène au **vrai serveur** (ou au routeur) est déclaré **de confiance** : lui seul peut envoyer des réponses DHCP. Tous les autres ports sont « non fiables » par défaut.", "interface gigabitethernet0/24", { alt: ["interface g0/24", "int g0/24"], title: "Port de confiance" }),
    S("`ip dhcp snooping trust` marque le port comme fiable.", "ip dhcp snooping trust", { title: "Faire confiance" }),
    S("`show ip dhcp snooping` résume l'état et les ports.", "do show ip dhcp snooping", { title: "Contrôler" }),
    T("**Piège** : si tu oublies de déclarer le port du serveur comme **trust**, plus aucun client n'obtient d'adresse, car le commutateur jette les réponses légitimes. Le snooping construit aussi une table d'associations (MAC, IP, port) réutilisée par d'autres protections comme l'inspection ARP dynamique.")
  ],
  recap: ["`ip helper-address` relaie les diffusions DHCP vers un serveur distant.", "Le DHCP snooping n'accepte les réponses que sur les ports `trust`.", "Oublier le port de confiance coupe l'attribution d'adresses."],
  quiz: [["Pourquoi un relais DHCP ?", ["Le routeur ne transmet pas les diffusions", "Pour chiffrer DHCP", "Pour doubler le débit", "Pour changer les VLAN"], "Le relais convertit la diffusion en message vers le serveur."], ["Quel port déclare-t-on trust ?", ["Celui qui mène au vrai serveur DHCP", "Tous les ports", "Ceux des clients", "Aucun"], "Les réponses d'un faux serveur sur un autre port sont rejetées."], ["Quelle commande active le snooping pour un VLAN ?", ["ip dhcp snooping vlan 10", "dhcp snooping on 10", "snooping vlan 10", "ip dhcp trust vlan 10"], "On l'active aussi globalement avec ip dhcp snooping."]]
},
{
  t: "PortFast et BPDU Guard", goal: "Accélérer les ports d'accès et les protéger des boucles.",  steps: [
    T("Quand un câble est branché, STP fait passer le port par plusieurs états avant de transmettre (jusqu'à environ 30 secondes avec le STP classique) : un poste qui démarre peut croire qu'il n'a pas de réseau. Sur un port qui ne mène qu'à un **poste de travail**, ce délai est inutile : **PortFast** passe le port directement en transmission."),
    S("On choisit un port d'accès.", "interface fastethernet0/5", { alt: ["interface f0/5", "int f0/5", "interface fa0/5"], title: "Un port d'accès" }),
    S("Le port est en mode accès puis PortFast est activé. Le commutateur prévient que PortFast ne doit servir que pour des postes.", "spanning-tree portfast", { title: "Activer PortFast" }),
    S("**BPDU Guard** coupe le port (état `err-disabled`) si un message STP (BPDU) y arrive : c'est le signe qu'un commutateur a été branché là, ce qui pourrait créer une boucle ou modifier la topologie.", "spanning-tree bpduguard enable", { title: "Activer BPDU Guard" }),
    S("Imaginons qu'un petit commutateur soit branché sur ce port : le garde réagit.", "do show interfaces fastethernet0/5 status", { alt: ["do show interfaces f0/5 status"], title: "Port désactivé" }),
    S("Le journal explique la cause.", "do show logging | include BPDU", { title: "Le journal" }),
    S("Après avoir retiré l'équipement fautif, on réactive le port en le coupant puis en le rallumant.", "shutdown", { title: "Couper" }),
    S("Et on le remet en marche.", "no shutdown", { title: "Remettre" }),
    T("**Piège** : ne **jamais** activer PortFast sur un lien vers un autre commutateur. Les deux protections vont ensemble : PortFast pour la rapidité, BPDU Guard pour la sûreté. On peut aussi les activer par défaut sur tous les ports d'accès avec `spanning-tree portfast default` et `spanning-tree portfast bpduguard default`, ou récupérer automatiquement un port en erreur avec `errdisable recovery`.")
  ],
  recap: ["PortFast : un port d'accès passe tout de suite en transmission.", "BPDU Guard : le port reçoit un BPDU → `err-disabled`.", "Relancer un port bloqué : `shutdown` puis `no shutdown`."],
  quiz: [["À quoi sert PortFast ?", ["À éviter l'attente STP sur un port de poste", "À chiffrer le port", "À agréger des liens", "À créer un VLAN"], "Le port transmet immédiatement."], ["Que fait BPDU Guard à la réception d'un BPDU ?", ["Il met le port en err-disabled", "Il ignore le message", "Il change le VLAN", "Il redémarre le switch"], "Il protège contre les boucles et les commutateurs non prévus."], ["Où activer PortFast ?", ["Sur les ports vers les postes", "Sur les liens entre commutateurs", "Sur les ports de trunk", "Partout"], "Jamais vers un autre commutateur."]]
},
{
  t: "NTP, journaux Syslog et SNMP", goal: "Synchroniser l'horloge, envoyer les journaux et exposer la supervision.",  steps: [
    T("Trois services indispensables en exploitation : **NTP** pour avoir l'**heure exacte** (sans elle, les journaux de plusieurs équipements ne se recoupent pas), **Syslog** pour **envoyer les journaux** à un serveur central, **SNMP** pour que l'outil de supervision interroge l'équipement."),
    S("NTP : on désigne un serveur de temps.", "ntp server 10.0.0.5", { title: "Serveur NTP" }),
    S("On contrôle la synchronisation : `synchronized` indique que l'horloge est calée (cela peut prendre quelques minutes).", "do show ntp status", { title: "Contrôler NTP" }),
    S("Syslog : on envoie les messages vers un serveur central, pour garder une trace même si l'équipement redémarre.", "logging host 10.0.0.6", { title: "Serveur de journaux" }),
    S("Seuls les messages de gravité **warnings** (niveau 4) et plus sévères sont envoyés. Les niveaux vont de 0 (emergencies) à 7 (debugging).", "logging trap warnings", { title: "Niveau de gravité" }),
    S("Pour que les journaux portent un horodatage lisible (date, heure, millisecondes), on l'active.", "service timestamps log datetime msec", { title: "Horodatage" }),
    S("SNMP : on définit une **communauté** en **lecture seule** (`ro`). C'est le « mot de passe » de SNMPv2c. Attention : il circule en clair, à ne jamais laisser à `public`.", "snmp-server community Sup3r-Cle-2026 ro", { title: "Communauté SNMP" }),
    S("On vérifie les journaux : `show logging` montre la configuration et les derniers messages.", "do show logging | include Logging to", { title: "Contrôler Syslog" }),
    T("**Piège** : SNMPv1 et v2c n'ont ni chiffrement ni vraie authentification : préfère **SNMPv3** (utilisateurs, authentification et chiffrement), et limite l'accès par une ACL. Sans NTP, un incident réparti sur plusieurs équipements est quasiment impossible à reconstituer, car leurs horloges divergent.")
  ],
  recap: ["`ntp server` + `show ntp status` : heure fiable.", "`logging host` + `logging trap niveau` : journaux centralisés.", "SNMPv2c : communauté en clair ; préfère SNMPv3."],
  quiz: [["Pourquoi synchroniser l'heure ?", ["Pour que les journaux des équipements se recoupent", "Pour augmenter le débit", "Pour activer le SSH", "Pour créer des VLAN"], "Sans heure commune, impossible de reconstituer un incident."], ["Que contrôle `logging trap warnings` ?", ["Le niveau minimal de gravité envoyé au serveur", "La taille du journal", "Le nombre de serveurs", "Le port UDP"], "Niveaux 0 à 4 (emergencies à warnings)."], ["Quelle version de SNMP chiffre les échanges ?", ["SNMPv3", "SNMPv1", "SNMPv2c", "Aucune"], "v1 et v2c transmettent la communauté en clair."]]
},
{
  t: "IPv6 sur un routeur Cisco", goal: "Activer le routage IPv6 et configurer des adresses sur les interfaces.",  steps: [
    T("**IPv6** remplace progressivement IPv4 : adresses de 128 bits écrites en hexadécimal (`2001:db8:10::1`). Sur un routeur Cisco, il faut d'abord **activer le routage IPv6**, qui est désactivé par défaut, puis configurer les interfaces. Le préfixe `2001:db8::/32` est réservé à la documentation, on l'utilise donc pour les exemples."),
    S("On active le routage IPv6 globalement.", "ipv6 unicast-routing", { title: "Activer le routage" }),
    S("On configure l'interface côté LAN.", "interface gigabitethernet0/1", { alt: ["interface g0/1", "int g0/1"], title: "Choisir l'interface" }),
    S("L'adresse se donne avec sa **longueur de préfixe** (`/64` pour un réseau local, usage standard).", "ipv6 address 2001:db8:10::1/64", { title: "Adresse globale" }),
    S("Les clients se configurent seuls grâce aux **annonces de routeur** (SLAAC) : aucune configuration DHCP n'est nécessaire dans le cas simple. L'interface est allumée.", "no shutdown", { title: "Allumer" }),
    S("`show ipv6 interface brief` montre aussi l'adresse **link-local** (préfixe `FE80::`), créée automatiquement : c'est elle qu'utilisent les voisins et le routage.", "do show ipv6 interface brief", { title: "Lire les interfaces" }),
    S("Une route statique IPv6 par défaut : tout le trafic inconnu part vers le routeur voisin `2001:db8:ff::2`.", "ipv6 route ::/0 2001:db8:ff::2", { title: "Route par défaut" }),
    S("On contrôle la table de routage IPv6 : `C` connecté, `L` local, `S` statique.", "do show ipv6 route", { title: "La table de routage" }),
    T("**Piège** : sans `ipv6 unicast-routing`, le routeur a des adresses IPv6 mais ne **route** pas entre ses interfaces et n'envoie pas d'annonces aux clients. N'oublie pas non plus que les **ACL IPv4 ne filtrent pas l'IPv6** : il faut des ACL `ipv6 access-list` dédiées, sinon un réseau reste ouvert côté IPv6.")
  ],
  recap: ["`ipv6 unicast-routing` active le routage IPv6.", "`ipv6 address adresse/64` configure une interface ; l'adresse link-local FE80:: est automatique.", "`show ipv6 interface brief`, `show ipv6 route` ; les ACL IPv4 ne s'appliquent pas à IPv6."],
  quiz: [["Quelle commande active le routage IPv6 ?", ["ipv6 unicast-routing", "ip routing ipv6", "ipv6 enable", "ipv6 route on"], "Il est désactivé par défaut."], ["Quel préfixe a une adresse link-local ?", ["FE80::/10", "2001:db8::/32", "::1/128", "FC00::/7"], "Elle est créée automatiquement sur chaque interface."], ["Une ACL IPv4 filtre-t-elle l'IPv6 ?", ["Non, il faut une ACL IPv6", "Oui, automatiquement", "Seulement en entrée", "Seulement sur les trunks"], "Les deux protocoles ont des ACL séparées."]]
}
];
