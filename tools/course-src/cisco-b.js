// Cisco IOS, leçons 14 à 26. Sorties d'exemple écrites à la main (aucun équipement Cisco disponible).
const S = (say, cmd, out, x = {}) => ({ say, cmd, out, ...x });
const T = (say) => ({ say });
const L = (...a) => a.join('\n');
module.exports = [
{
  t: "Route statique", goal: "Indiquer à un routeur comment joindre un réseau distant.",
  init: { equip: ["R1 (192.168.1.0/24) ⇄ R2 (10.0.0.0/30) ⇄ réseau 172.16.0.0/16"], liens: [], table: ["C 192.168.1.0/24", "C 10.0.0.0/30"] },
  steps: [
    T("R1 connaît ses réseaux **connectés**, mais pas ceux qui se trouvent derrière R2. Une **route statique** est une entrée écrite à la main : « pour aller vers tel réseau, passe par tel voisin »."),
    S("Syntaxe : `ip route <réseau> <masque> <prochain saut>`. Le **prochain saut** (next hop) est l'adresse du routeur voisin, sur un réseau directement connecté.", "ip route 172.16.0.0 255.255.0.0 10.0.0.2", "", { z: { table: ["C 192.168.1.0/24", "C 10.0.0.0/30", "S 172.16.0.0/16 via 10.0.0.2"] }, title: "Créer la route" }),
    S("La route apparaît avec le code `S`. Le chiffre `[1/0]` est `[distance administrative/métrique]`.", "do show ip route static", "S     172.16.0.0/16 [1/0] via 10.0.0.2", { alt: ["show ip route static"], title: "Vérifier" }),
    S("Test de bout en bout : un ping vers une adresse du réseau lointain.", "ping 172.16.0.10", L("Type escape sequence to abort.", "Sending 5, 100-byte ICMP Echos to 172.16.0.10, timeout is 2 seconds:", "!!!!!", "Success rate is 100 percent (5/5), round-trip min/avg/max = 1/2/4 ms"), { title: "Tester" }),
    S("On peut aussi désigner l'**interface de sortie** plutôt que le voisin (utile sur une liaison série point à point).", "ip route 172.17.0.0 255.255.0.0 serial0/0/0", "", { title: "Interface de sortie" }),
    S("Pour **supprimer** une route, on répète la commande précédée de `no`.", "no ip route 172.17.0.0 255.255.0.0 serial0/0/0", "", { title: "Supprimer" }),
    T("**Piège** : la route **aller** ne suffit pas : R2 doit aussi savoir revenir vers 192.168.1.0/24, sinon les paquets partent mais **aucune réponse** ne revient (le ping affiche `.....`). Et une route statique ne s'adapte pas aux pannes.")
  ],
  recap: ["`ip route <réseau> <masque> <next hop | interface>`.", "Code `S`, distance administrative 1.", "Penser à la route retour ; `no ip route` supprime."],
  quiz: [["Que désigne le prochain saut ?", ["L'adresse du routeur voisin à traverser", "L'adresse de destination", "Le masque", "Le VLAN"], "Il doit être joignable en direct."], ["Un ping échoue alors que la route aller existe : que vérifier ?", ["La route retour sur le routeur distant", "Le nom d'hôte", "Le banner", "Le DNS"], "Sans retour, pas de réponse."]]
},
{
  t: "Route par défaut", goal: "Envoyer tout le trafic inconnu vers une seule passerelle.",
  init: { equip: ["R1 : un seul voisin vers Internet : 203.0.113.2"], liens: [], table: ["C 192.168.1.0/24", "C 203.0.113.0/30"] },
  steps: [
    T("Lister des milliers de réseaux Internet est impossible. Une **route par défaut** (`0.0.0.0/0`) dit : « pour toute destination absente de la table, envoie à ce routeur ». C'est la sortie des réseaux d'entreprise vers Internet."),
    S("On l'écrit avec un réseau et un masque à zéro.", "ip route 0.0.0.0 0.0.0.0 203.0.113.2", "", { z: { table: ["C 192.168.1.0/24", "C 203.0.113.0/30", "S* 0.0.0.0/0 via 203.0.113.2"] }, title: "Créer" }),
    S("La table affiche `S*` : l'étoile signale la route **candidate par défaut**, et la « Gateway of last resort » est renseignée.", "do show ip route", L("Gateway of last resort is 203.0.113.2 to network 0.0.0.0", "", "S*    0.0.0.0/0 [1/0] via 203.0.113.2", "      192.168.1.0/24 is variably subnetted, 2 subnets, 2 masks", "C        192.168.1.0/24 is directly connected, GigabitEthernet0/0", "L        192.168.1.1/32 is directly connected, GigabitEthernet0/0", "      203.0.113.0/24 is variably subnetted, 2 subnets, 2 masks", "C        203.0.113.0/30 is directly connected, GigabitEthernet0/1", "L        203.0.113.1/32 is directly connected, GigabitEthernet0/1"), { alt: ["show ip route"], title: "Vérifier" }),
    S("Le routeur applique toujours la route **la plus précise** (plus long préfixe) : la route par défaut ne sert qu'en dernier recours. Une adresse sans route précise répond donc `% Network not in table` : le paquet partira quand même, par la passerelle de dernier recours.", "show ip route 8.8.8.8", "% Network not in table", { title: "Quelle route pour 8.8.8.8 ?" }),
    S("Les machines du LAN utilisent R1 comme **passerelle par défaut**, et R1 utilise la sienne vers l'extérieur : deux niveaux.", "ping 8.8.8.8", L("Type escape sequence to abort.", "Sending 5, 100-byte ICMP Echos to 8.8.8.8, timeout is 2 seconds:", "!!!!!", "Success rate is 100 percent (5/5), round-trip min/avg/max = 8/9/12 ms"), { title: "Tester" }),
    T("**Piège** : la route par défaut a besoin d'un **NAT** si le LAN utilise des adresses privées (leçon 21), sinon les réponses ne reviennent pas. Évite deux routes par défaut contradictoires.")
  ],
  recap: ["`ip route 0.0.0.0 0.0.0.0 <next hop>` : route par défaut (`S*`).", "Appliquée seulement si aucune route plus précise ne correspond.", "Besoin d'un NAT avec des adresses privées."],
  quiz: [["Quel réseau désigne la route par défaut ?", ["0.0.0.0/0", "255.255.255.255/32", "127.0.0.0/8", "10.0.0.0/8"], "Il correspond à toute adresse."], ["Quand est-elle utilisée ?", ["En dernier recours, si rien de plus précis ne correspond", "Toujours en premier", "Seulement pour le DNS", "Jamais avec un NAT"], "Le plus long préfixe l'emporte."]]
},
{
  t: "Distance administrative et choix de route", goal: "Comprendre comment le routeur choisit entre plusieurs sources de routes.",
  init: { equip: ["R1 : route vers 172.16.0.0/16 connue par plusieurs sources"], liens: [], table: [] },
  steps: [
    T("Un même réseau peut être annoncé par plusieurs sources (statique, OSPF, RIP…). Le routeur choisit selon trois critères, **dans cet ordre** : 1) le **préfixe le plus long** (le plus précis) ; 2) la **distance administrative** (AD, la confiance accordée à la source, plus petite = meilleure) ; 3) la **métrique** (le coût du chemin au sein d'un même protocole)."),
    T("Distances par défaut : connecté **0**, statique **1**, EIGRP **90**, OSPF **110**, RIP **120**. Une route statique l'emporte donc sur OSPF, et OSPF sur RIP."),
    S("Les routes OSPF et statique vers le même réseau : celle de plus petite AD s'installe.", "show ip route 172.16.0.0", L("Routing entry for 172.16.0.0/16", "  Known via \"static\", distance 1, metric 0", "  Routing Descriptor Blocks:", "  * 10.0.0.2", "      Route metric is 0, traffic share count is 1"), { title: "La route retenue" }),
    S("Une **route statique flottante** est une route de secours : on lui donne une AD **supérieure** (ici 200) pour qu'elle ne s'installe que si la route principale disparaît.", "ip route 172.16.0.0 255.255.0.0 10.1.0.2 200", "", { title: "Route flottante" }),
    S("Elle reste absente de la table tant que la principale existe.", "show ip route static", L("S     172.16.0.0/16 [1/0] via 10.0.0.2"), { title: "Une seule route active" }),
    S("Si le lien principal tombe, la route flottante s'active (AD 200).", "show ip route static", L("S     172.16.0.0/16 [200/0] via 10.1.0.2"), { title: "Après la panne" }),
    T("**Piège** : ne confonds pas **distance administrative** (confiance entre **sources**) et **métrique** (qualité d'un chemin au sein d'**un protocole**). Elles ne se comparent jamais entre protocoles différents.")
  ],
  recap: ["Ordre de choix : préfixe le plus long, puis distance administrative, puis métrique.", "AD : connecté 0, statique 1, EIGRP 90, OSPF 110, RIP 120.", "Route flottante = secours avec une AD plus haute."],
  quiz: [["Quelle source gagne : statique ou OSPF ?", ["Statique (AD 1)", "OSPF (AD 110)", "Égalité", "Le plus récent"], "La plus petite AD est préférée."], ["À quoi sert une route statique flottante ?", ["De secours si la principale tombe", "À doubler le débit", "À chiffrer", "À éviter le NAT"], "Son AD est plus élevée."]]
},
{
  t: "RIP v2 : un premier protocole de routage dynamique", goal: "Laisser les routeurs échanger leurs routes automatiquement.",
  init: { equip: ["R1 ⇄ R2 ⇄ R3 (RIP v2)"], liens: [], table: ["C 192.168.1.0/24"] },
  steps: [
    T("Écrire des routes statiques sur chaque routeur ne passe pas à l'échelle ni ne s'adapte aux pannes. Un **protocole de routage dynamique** fait échanger leurs routes aux routeurs. **RIP** est le plus simple : métrique = **nombre de sauts** (max 15 ; 16 = injoignable), mises à jour périodiques toutes les 30 s."),
    S("On active RIP en mode de configuration du protocole.", "router rip", "", { title: "Activer" }),
    S("La **version 2** gère les masques (CIDR). Toujours l'utiliser.", "version 2", "", { title: "Version 2" }),
    S("`network` indique **quels réseaux connectés** annoncer (et sur quelles interfaces écouter), pas des routes lointaines.", "network 192.168.1.0", "", { title: "Réseaux annoncés" }),
    S("`no auto-summary` empêche le résumé automatique à la limite de classe, source d'erreurs.", "no auto-summary", "", { title: "Sans résumé automatique" }),
    S("Après quelques secondes, R1 apprend les réseaux des autres routeurs : code `R`, `[120/1]` = distance 120, 1 saut.", "do show ip route rip", L("      10.0.0.0/30 is subnetted, 1 subnets", "R        10.0.0.0 [120/1] via 192.168.1.2, 00:00:12, GigabitEthernet0/0", "R     172.16.0.0/16 [120/2] via 192.168.1.2, 00:00:12, GigabitEthernet0/0"), { alt: ["show ip route rip"], z: { table: ["C 192.168.1.0/24", "R 10.0.0.0/30 via 192.168.1.2", "R 172.16.0.0/16 via 192.168.1.2"] }, title: "Routes apprises" }),
    S("`show ip protocols` résume la configuration et les voisins qui renseignent.", "do show ip protocols", L("Routing Protocol is \"rip\"", "  Sending updates every 30 seconds, next due in 12 seconds", "  Default version control: send version 2, receive version 2", "  Automatic network summarization is not in effect", "  Routing for Networks:", "    192.168.1.0", "  Routing Information Sources:", "    Gateway         Distance      Last Update", "    192.168.1.2          120      00:00:12"), { alt: ["show ip protocols"], title: "Résumé" }),
    T("**Piège** : RIP converge lentement et plafonne à 15 sauts : il convient aux petits réseaux ou à l'apprentissage. En entreprise, on préfère **OSPF** (leçon suivante).")
  ],
  recap: ["`router rip`, `version 2`, `network`, `no auto-summary`.", "Métrique = sauts (max 15), AD 120, mise à jour toutes les 30 s.", "`show ip route rip`, `show ip protocols`."],
  quiz: [["Quelle est la métrique de RIP ?", ["Le nombre de sauts", "La bande passante", "Le délai", "La charge"], "16 sauts = inaccessible."], ["Que déclare la commande `network` ?", ["Les réseaux connectés à annoncer", "Les routes lointaines", "Le VLAN", "Le DNS"], "RIP annonce ce que le routeur touche directement."]]
},
{
  t: "OSPF : configuration d'une aire", goal: "Mettre en place OSPF dans une aire unique.",
  init: { equip: ["R1, R2, R3 : aire 0"], liens: [], table: ["C 192.168.1.0/24"] },
  steps: [
    T("**OSPF** est le protocole de routage interne le plus répandu en entreprise. Chaque routeur décrit ses liens, tous échangent ces descriptions et chacun calcule le **plus court chemin** vers chaque réseau (algorithme de Dijkstra). Métrique = **coût**, basé sur la bande passante ; AD 110 ; convergence rapide."),
    T("On regroupe les routeurs en **aires** ; la **aire 0** (backbone) est obligatoire. Chaque routeur a un **identifiant** (router-ID) unique, sous forme d'adresse IPv4."),
    S("On active OSPF avec un numéro de processus (local au routeur, **sans** lien avec les voisins).", "router ospf 1", "", { title: "Activer" }),
    S("On fixe le router-ID à la main pour éviter qu'il change au gré des interfaces.", "router-id 1.1.1.1", "", { title: "Router-ID" }),
    S("`network <réseau> <masque inverse> area N` active OSPF sur les interfaces **dont l'adresse est dans** ce réseau. Le **masque inverse** (*wildcard*) est le complément du masque : /24 → `0.0.0.255`.", "network 192.168.1.0 0.0.0.255 area 0", "", { title: "Réseaux" }),
    S("Autre réseau de R1 (liaison vers R2).", "network 10.0.0.0 0.0.0.3 area 0", "", { title: "La liaison" }),
    S("`passive-interface` empêche OSPF de chercher des voisins sur le LAN des utilisateurs, tout en annonçant ce réseau.", "passive-interface gigabitethernet0/0", "", { alt: ["passive-interface g0/0"], title: "Interface passive" }),
    S("`show ip route ospf` : code `O`, `[110/2]` = AD 110 et coût 2.", "do show ip route ospf", L("      10.0.0.0/8 is variably subnetted, 3 subnets, 2 masks", "O        10.1.0.0/30 [110/2] via 10.0.0.2, 00:01:05, GigabitEthernet0/1", "O     172.16.0.0/16 [110/2] via 10.0.0.2, 00:01:05, GigabitEthernet0/1"), { alt: ["show ip route ospf"], z: { table: ["C 192.168.1.0/24", "O 172.16.0.0/16 via 10.0.0.2", "O 10.1.0.0/30 via 10.0.0.2"] }, title: "Routes OSPF" }),
    T("**Piège** : le **masque inverse** déroute : `255.255.255.0` donne `0.0.0.255`. Et oublier `passive-interface` sur les LAN d'utilisateurs expose OSPF à des routeurs non voulus.")
  ],
  recap: ["`router ospf N`, `router-id`, `network <réseau> <wildcard> area 0`, `passive-interface`.", "Aire 0 = backbone ; coût basé sur la bande passante ; AD 110.", "Masque inverse = complément du masque."],
  quiz: [["Quel est le masque inverse d'un /24 ?", ["0.0.0.255", "255.255.255.0", "0.0.0.0", "255.0.0.0"], "C'est le complément bit à bit."], ["Quelle aire est obligatoire ?", ["L'aire 0 (backbone)", "L'aire 1", "Aucune", "L'aire 255"], "Les autres aires s'y rattachent."]]
},
{
  t: "OSPF : voisins et diagnostic", goal: "Vérifier qu'OSPF fonctionne et comprendre l'état des voisins.",
  init: { equip: ["R1 ⇄ R2 : OSPF aire 0"], liens: [], table: [] },
  steps: [
    T("Avant d'échanger leurs routes, deux routeurs OSPF doivent devenir **voisins** : ils s'envoient des messages **Hello** périodiques (toutes les 10 s sur Ethernet) et vérifient que leurs paramètres concordent. L'état final d'une relation saine est **FULL**."),
    S("`show ip ospf neighbor` liste les voisins et leur état.", "show ip ospf neighbor", L("Neighbor ID     Pri   State           Dead Time   Address         Interface", "2.2.2.2           1   FULL/DR         00:00:33    10.0.0.2        GigabitEthernet0/1"), { title: "Les voisins" }),
    S("`show ip ospf interface brief` montre l'aire, le coût et le nombre de voisins par interface.", "show ip ospf interface brief", L("Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C", "Gi0/1        1     0               10.0.0.1/30        1     BDR   1/1", "Gi0/0        1     0               192.168.1.1/24     1     DR    0/0"), { title: "Les interfaces" }),
    S("`show ip protocols` rappelle le router-ID et les réseaux annoncés.", "show ip protocols | section ospf", L("Routing Protocol is \"ospf 1\"", "  Router ID 1.1.1.1", "  Routing for Networks:", "    192.168.1.0 0.0.0.255 area 0", "    10.0.0.0 0.0.0.3 area 0", "  Passive Interface(s):", "    GigabitEthernet0/0"), { title: "Résumé" }),
    T("**Pas de voisin ?** Causes fréquentes : les deux routeurs n'ont pas la **même aire**, les **minuteries Hello/Dead** diffèrent, les masques ne correspondent pas, une **ACL** bloque OSPF (protocole IP 89), ou l'interface est passive. Un voisin bloqué en `EXSTART` indique souvent une **MTU** différente."),
    S("`debug ip ospf adj` affiche en direct la négociation (à utiliser avec précaution, puis `undebug all`).", "debug ip ospf adj", L("OSPF-1 ADJ   Gi0/1: 2-Way Nbr 2.2.2.2 address 10.0.0.2 DR: 10.0.0.2", "OSPF-1 ADJ   Gi0/1: Nbr 2.2.2.2 is up (FULL)"), { title: "Observer" }),
    T("**Piège** : `debug` génère énormément de messages et peut saturer un routeur en production : active-le brièvement et désactive-le (`undebug all`).")
  ],
  recap: ["Voisins OSPF : Hello, paramètres concordants, état FULL.", "`show ip ospf neighbor`, `show ip ospf interface brief`, `show ip protocols`.", "Pas de voisin : aire, minuteries, masque, ACL, MTU, interface passive."],
  quiz: [["Quel état indique une relation OSPF saine ?", ["FULL", "INIT", "DOWN", "2-WAY seul"], "Les bases de données sont synchronisées."], ["Quelle commande liste les voisins OSPF ?", ["show ip ospf neighbor", "show ip route ospf", "show ospf peers", "show neighbors"], "Elle indique l'état de chaque voisin."]]
},
{
  t: "DHCP sur un routeur Cisco", goal: "Configurer un routeur pour distribuer des adresses aux postes.",
  init: { equip: ["R1 : serveur DHCP du LAN 192.168.1.0/24"], liens: [], table: [] },
  steps: [
    T("Un routeur Cisco peut jouer le rôle de **serveur DHCP** : il distribue adresse, masque, passerelle et DNS aux postes du réseau."),
    S("On **exclut** d'abord les adresses réservées (passerelle, serveurs, imprimantes) pour qu'elles ne soient pas distribuées.", "ip dhcp excluded-address 192.168.1.1 192.168.1.20", "", { title: "Exclure" }),
    S("On crée un **pool** (nom au choix).", "ip dhcp pool LAN-UTILISATEURS", "", { z: { equip: ["R1 : pool LAN-UTILISATEURS"] }, title: "Le pool" }),
    S("Le réseau à distribuer.", "network 192.168.1.0 255.255.255.0", "", { title: "Réseau" }),
    S("La passerelle par défaut remise aux clients.", "default-router 192.168.1.1", "", { title: "Passerelle" }),
    S("Le serveur DNS remis aux clients.", "dns-server 8.8.8.8", "", { title: "DNS" }),
    S("`lease` fixe la durée du bail (jours heures minutes).", "lease 1", "", { title: "Bail" }),
    S("`show ip dhcp binding` : les baux attribués (adresse ↔ MAC).", "do show ip dhcp binding", L("Bindings from all pools not associated with VRF:", "IP address          Client-ID/              Lease expiration        Type", "                    Hardware address/", "                    User name", "192.168.1.21        0100.5079.6668.00       Dec 11 2026 12:04 PM    Automatic", "192.168.1.22        0100.5079.6668.01       Dec 11 2026 12:06 PM    Automatic"), { alt: ["show ip dhcp binding"], title: "Les baux" }),
    T("**Piège** : si le serveur DHCP est **sur un autre réseau** que les clients, le broadcast DISCOVER n'est pas routé : on ajoute `ip helper-address <serveur>` sur l'interface du LAN (relais DHCP). Et pense à exclure les adresses statiques *avant* d'activer le pool.")
  ],
  recap: ["`ip dhcp excluded-address`, `ip dhcp pool`, `network`, `default-router`, `dns-server`, `lease`.", "`show ip dhcp binding` liste les baux.", "`ip helper-address` relaie vers un serveur distant."],
  quiz: [["À quoi sert `ip dhcp excluded-address` ?", ["Réserver des adresses non distribuables", "Bloquer un client", "Changer le DNS", "Créer un VLAN"], "Pour les équipements en adresse fixe."], ["Que fait `ip helper-address` ?", ["Relaie les requêtes DHCP vers un serveur distant", "Ajoute une route", "Chiffre", "Active le NAT"], "Les diffusions ne traversent pas les routeurs."]]
},
{
  t: "NAT et PAT", goal: "Traduire des adresses privées en adresse publique pour sortir sur Internet.",
  init: { equip: ["R1 : inside g0/0 (192.168.1.0/24), outside g0/1 (203.0.113.1)"], liens: [], table: [] },
  steps: [
    T("Les adresses privées ne sont pas routables sur Internet. Le **NAT** (Network Address Translation) traduit l'adresse source d'un paquet sortant. Le **PAT** (aussi *NAT overload*) fait entrer **plusieurs machines derrière une seule adresse publique**, en distinguant les connexions par le **port source**. C'est ce que fait votre box."),
    S("D'abord, on désigne l'interface **intérieure** (réseau privé).", "interface gigabitethernet0/0", "", { alt: ["interface g0/0", "int g0/0"], title: "Intérieur" }),
    S("`ip nat inside` : le côté LAN.", "ip nat inside", "", { title: "inside" }),
    S("Puis l'interface **extérieure**.", "interface gigabitethernet0/1", "", { alt: ["interface g0/1", "int g0/1"], title: "Extérieur" }),
    S("`ip nat outside` : le côté Internet.", "ip nat outside", "", { title: "outside" }),
    S("On définit **quelles adresses traduire** avec une ACL.", "access-list 1 permit 192.168.1.0 0.0.0.255", "", { title: "Qui traduire" }),
    S("`overload` active le PAT : tout le LAN sort avec l'adresse de l'interface extérieure.", "ip nat inside source list 1 interface gigabitethernet0/1 overload", "", { alt: ["ip nat inside source list 1 interface g0/1 overload"], title: "Activer le PAT" }),
    S("`show ip nat translations` : la table des traductions en cours (adresse interne ↔ adresse externe, avec les ports).", "do show ip nat translations", L("Pro Inside global      Inside local       Outside local      Outside global", "tcp 203.0.113.1:50234  192.168.1.21:50234  93.184.216.34:80   93.184.216.34:80", "tcp 203.0.113.1:50235  192.168.1.22:50235  93.184.216.34:443  93.184.216.34:443"), { alt: ["show ip nat translations"], title: "Les traductions" }),
    T("**Vocabulaire** : *inside local* = adresse privée du poste ; *inside global* = adresse publique qui la représente. **Piège** : inverser `inside`/`outside` est l'erreur n°1 ; et une ACL de NAT trop large traduit aussi du trafic interne qu'on ne voulait pas traduire.")
  ],
  recap: ["`ip nat inside` / `ip nat outside` sur les interfaces ; ACL pour désigner le trafic.", "`ip nat inside source list N interface X overload` = PAT.", "`show ip nat translations` ; inside local = privée, inside global = publique."],
  quiz: [["Que permet `overload` ?", ["Faire sortir plusieurs hôtes derrière une même adresse (PAT)", "Doubler le débit", "Chiffrer", "Créer un VLAN"], "Les connexions se distinguent par les ports."], ["Que désigne « inside local » ?", ["L'adresse privée du poste", "L'adresse publique", "L'adresse du serveur distant", "L'adresse MAC"], "Avant la traduction."]]
},
{
  t: "ACL standard", goal: "Filtrer le trafic selon l'adresse source.",
  init: { equip: ["R1 : g0/1 vers le serveur"], liens: [], table: [] },
  steps: [
    T("Une **ACL** (liste de contrôle d'accès) est une liste de règles `permit`/`deny` lues **de haut en bas** : la **première règle qui correspond** s'applique. À la fin, un **`deny any` implicite** refuse tout ce qui n'est pas autorisé. Une ACL **standard** (numéros 1-99) ne regarde que l'**adresse source**."),
    S("On autorise un poste et on refuse un réseau entier (l'ordre compte).", "access-list 10 permit host 192.168.1.50", "", { title: "Autoriser un poste" }),
    S("Refuser le reste du réseau 192.168.1.0/24 (wildcard `0.0.0.255`).", "access-list 10 deny 192.168.1.0 0.0.0.255", "", { title: "Refuser le réseau" }),
    S("Autoriser tout le reste : sinon le `deny any` implicite bloquerait tout autre trafic.", "access-list 10 permit any", "", { title: "Autoriser le reste" }),
    S("On applique l'ACL à une interface, avec une **direction** : `out` (trafic qui sort) ; une ACL standard se place **au plus près de la destination**.", "interface gigabitethernet0/1", "", { alt: ["interface g0/1", "int g0/1"], title: "Interface" }),
    S("`ip access-group <n> out`.", "ip access-group 10 out", "", { title: "Appliquer" }),
    S("`show access-lists` affiche les règles avec des **compteurs de correspondances**.", "do show access-lists", L("Standard IP access list 10", "    10 permit 192.168.1.50 (12 matches)", "    20 deny   192.168.1.0, wildcard bits 0.0.0.255 (4 matches)", "    30 permit any (30 matches)"), { alt: ["show access-lists"], title: "Vérifier" }),
    T("**Piège** : l'**ordre** est décisif ; un `permit any` placé en tête annule tout. Une ACL appliquée à l'envers (`in` au lieu de `out`) ne filtre pas ce qu'on croit. Préfère les ACL **nommées** (`ip access-list standard NOM`) : on peut éditer une ligne précise.")
  ],
  recap: ["ACL lue de haut en bas, `deny any` implicite final.", "Standard (1-99) : adresse source ; placée près de la destination.", "`ip access-group N in|out`, `show access-lists`."],
  quiz: [["Que contient une ACL à la fin, sans qu'on l'écrive ?", ["Un deny any implicite", "Un permit any implicite", "Rien", "Un log"], "Tout ce qui n'est pas autorisé est refusé."], ["Que filtre une ACL standard ?", ["L'adresse source", "Les ports", "Les protocoles", "Les MAC"], "Pour plus de précision, ACL étendue."]]
},
{
  t: "ACL étendue", goal: "Filtrer selon la source, la destination, le protocole et le port.",
  init: { equip: ["R1 : serveur web 10.0.0.10, LAN 192.168.1.0/24"], liens: [], table: [] },
  steps: [
    T("Une ACL **étendue** (100-199) filtre sur **source, destination, protocole et ports** : on peut autoriser le web mais pas SSH, par exemple. Elle se place **au plus près de la source** pour jeter tôt le trafic indésirable."),
    S("On autorise le LAN à joindre le serveur web (TCP 80).", "access-list 110 permit tcp 192.168.1.0 0.0.0.255 host 10.0.0.10 eq 80", "", { title: "HTTP" }),
    S("Et HTTPS (443).", "access-list 110 permit tcp 192.168.1.0 0.0.0.255 host 10.0.0.10 eq 443", "", { title: "HTTPS" }),
    S("On refuse explicitement le reste vers ce serveur, en le **journalisant** (`log`) pour repérer les tentatives.", "access-list 110 deny ip any host 10.0.0.10 log", "", { title: "Refuser le reste" }),
    S("On autorise tout autre trafic (sinon `deny any` implicite).", "access-list 110 permit ip any any", "", { title: "Le reste passe" }),
    S("Appliquée **en entrée** de l'interface LAN, au plus près de la source.", "interface gigabitethernet0/0", "", { alt: ["interface g0/0", "int g0/0"], title: "Interface LAN" }),
    S("`in` : le trafic qui entre par cette interface.", "ip access-group 110 in", "", { title: "Appliquer" }),
    S("Les compteurs montrent ce qui passe ou est refusé.", "do show access-lists 110", L("Extended IP access list 110", "    10 permit tcp 192.168.1.0 0.0.0.255 host 10.0.0.10 eq www (58 matches)", "    20 permit tcp 192.168.1.0 0.0.0.255 host 10.0.0.10 eq 443 (31 matches)", "    30 deny ip any host 10.0.0.10 log (3 matches)", "    40 permit ip any any (204 matches)"), { alt: ["show access-lists 110"], title: "Vérifier" }),
    T("**Piège** : une ACL **bloque aussi les réponses** si elle est mal placée, et un `deny` oublié ou trop large coupe des services critiques. Teste d'abord sur un laboratoire, garde un accès de secours, et ne filtre jamais sans avoir compris le sens `in`/`out`.")
  ],
  recap: ["ACL étendue (100-199) : source, destination, protocole, ports ; placée près de la source.", "`permit|deny tcp <src> <dst> eq <port>`, `log`.", "`ip access-group N in|out` ; vérifier les compteurs."],
  quiz: [["Où place-t-on une ACL étendue ?", ["Au plus près de la source", "Au plus près de la destination", "Sur le switch", "N'importe où"], "Pour jeter le trafic indésirable tôt."], ["Que fait `eq 80` ?", ["Cible le port 80", "Égale au VLAN 80", "Limite à 80 paquets", "Active HTTP"], "eq = equal."]]
},
{
  t: "SSH sur un équipement Cisco", goal: "Administrer un équipement à distance de façon chiffrée.",
  init: { equip: ["R1 : SSH désactivé, Telnet par défaut"], liens: [], table: [] },
  steps: [
    T("**Telnet** envoie tout (dont le mot de passe) **en clair** : à bannir. **SSH** chiffre la session. Pour l'activer sur un équipement Cisco, il faut un **nom de domaine**, un **utilisateur local** et des **clés RSA**."),
    S("Un nom de domaine (nécessaire à la génération de clés).", "ip domain-name entreprise.local", "", { title: "Domaine" }),
    S("On crée un utilisateur local avec un mot de passe haché.", "username admin secret Mdp-Admin-2026", "", { title: "Utilisateur" }),
    S("On génère des clés RSA de 2048 bits.", "crypto key generate rsa modulus 2048", L("The name for the keys will be: R1.entreprise.local", "% The key modulus size is 2048 bits", "% Generating 2048 bit RSA keys, keys will be non-exportable...", "[OK] (elapsed time was 2 seconds)"), { title: "Les clés" }),
    S("`ip ssh version 2` impose la version 2, bien plus sûre.", "ip ssh version 2", "", { title: "Version 2" }),
    S("Sur les lignes d'accès distant, on exige **SSH uniquement** et l'authentification locale.", "line vty 0 4", "", { title: "Lignes VTY" }),
    S("`transport input ssh` refuse Telnet.", "transport input ssh", "", { title: "SSH seulement" }),
    S("`login local` utilise les utilisateurs créés plus haut.", "login local", "", { title: "Authentification" }),
    S("`show ip ssh` confirme que SSH est actif.", "do show ip ssh", L("SSH Enabled - version 2.0", "Authentication timeout: 120 secs; Authentication retries: 3"), { alt: ["show ip ssh"], title: "Vérifier" }),
    T("**Piège** : sans `transport input ssh`, Telnet reste ouvert ; sans domaine, les clés ne se génèrent pas. Limite aussi l'accès VTY à tes réseaux d'administration avec une ACL (`access-class`).")
  ],
  recap: ["Prérequis : hostname, domaine, utilisateur local, clés RSA.", "`ip ssh version 2`, `line vty 0 4`, `transport input ssh`, `login local`.", "Telnet est en clair : à désactiver."],
  quiz: [["Pourquoi préférer SSH à Telnet ?", ["SSH chiffre la session", "SSH est plus rapide", "Telnet est interdit par IOS", "SSH n'a pas de mot de passe"], "Telnet expose les mots de passe."], ["Quelle commande interdit Telnet ?", ["transport input ssh", "no telnet", "ssh only", "login ssh"], "Elle se place sous `line vty`."]]
},
{
  t: "Sécurité des ports (port security)", goal: "Limiter les machines autorisées sur un port de commutateur.",
  init: { equip: ["SW1 : Fa0/1 vers un PC"], liens: [], table: [] },
  steps: [
    T("Sans protection, n'importe qui peut brancher un appareil sur une prise réseau libre. La **sécurité de port** limite les adresses MAC autorisées sur un port d'accès et définit la **réaction** en cas de violation. Elle protège aussi contre le *MAC flooding*."),
    S("On sélectionne le port et on le passe en mode accès (obligatoire).", "interface fastethernet0/1", "", { alt: ["interface f0/1", "int fa0/1"], title: "Le port" }),
    S("Mode accès, requis pour la sécurité de port.", "switchport mode access", "", { title: "Mode accès" }),
    S("On active la fonction.", "switchport port-security", "", { title: "Activer" }),
    S("On autorise **une seule MAC**.", "switchport port-security maximum 1", "", { title: "Maximum" }),
    S("`mac-address sticky` apprend la MAC du premier appareil connecté et l'inscrit dans la configuration.", "switchport port-security mac-address sticky", "", { title: "Sticky" }),
    S("La **violation** : `shutdown` (par défaut) coupe le port ; `restrict` jette les trames et journalise ; `protect` jette en silence.", "switchport port-security violation shutdown", "", { title: "Réaction" }),
    S("`show port-security interface` indique l'état et le compteur de violations.", "do show port-security interface fastethernet0/1", L("Port Security              : Enabled", "Port Status                : Secure-up", "Violation Mode             : Shutdown", "Aging Time                 : 0 mins", "Aging Type                 : Absolute", "SecureStatic Address Aging : Disabled", "Maximum MAC Addresses      : 1", "Total MAC Addresses        : 1", "Configured MAC Addresses   : 0", "Sticky MAC Addresses       : 1", "Last Source Address:Vlan   : 0050.7966.6800:1", "Security Violation Count   : 0"), { title: "Vérifier" }),
    T("**Piège** : un port en `err-disabled` après une violation se rétablit par `shutdown` puis `no shutdown`, **après avoir retiré l'appareil non autorisé**. Pense à `errdisable recovery` pour un retour automatique.")
  ],
  recap: ["`switchport port-security`, `maximum N`, `mac-address sticky`, `violation shutdown|restrict|protect`.", "Port en mode accès obligatoire.", "`show port-security interface` ; err-disabled se réinitialise par shut/no shut."],
  quiz: [["Que fait `violation shutdown` ?", ["Coupe le port (err-disabled)", "Ignore la trame", "Envoie un mail", "Redémarre le switch"], "C'est la réaction par défaut."], ["Que fait `mac-address sticky` ?", ["Mémorise la MAC apprise dans la configuration", "Interdit toute MAC", "Change la MAC", "Désactive STP"], "Le port reste lié à cet appareil."]]
},
{
  t: "Dépanner : méthode, CDP et tests", goal: "Appliquer une méthode de diagnostic et découvrir ses voisins avec CDP.",
  init: { equip: ["R1 ⇄ SW1 ⇄ PC"], liens: [], table: [] },
  steps: [
    T("Pour dépanner, on suit une **méthode** plutôt que de tout essayer au hasard. De bas en haut : **physique** (câble, voyants), **liaison** (VLAN, trunk, MAC), **réseau** (adresse, route), **transport/application** (ACL, ports). À chaque étape, un `show` ou un test précis."),
    S("`ping` teste la joignabilité IP : `!` réponse reçue, `.` pas de réponse, `U` destination inaccessible.", "ping 192.168.1.50", L("Type escape sequence to abort.", "Sending 5, 100-byte ICMP Echos to 192.168.1.50, timeout is 2 seconds:", "!!!!!", "Success rate is 100 percent (5/5), round-trip min/avg/max = 1/1/2 ms"), { title: "Ping" }),
    S("`traceroute` montre le chemin saut par saut : la panne se situe après le dernier saut qui répond.", "traceroute 172.16.0.10", L("Type escape sequence to abort.", "Tracing the route to 172.16.0.10", "VRF info: (vrf in name/id, vrf out name/id)", "  1 192.168.1.2 4 msec 1 msec 1 msec", "  2 10.0.0.2 4 msec 4 msec 3 msec", "  3 172.16.0.10 8 msec 7 msec 8 msec"), { alt: ["tracert 172.16.0.10"], title: "Traceroute" }),
    S("**CDP** (Cisco Discovery Protocol) découvre les équipements Cisco **voisins directement reliés** : nom, modèle, port local et port distant.", "show cdp neighbors", L("Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge", "                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone", "", "Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID", "SW1              Gig 0/0           148              S I   WS-C2960  Fas 0/24", "R2               Gig 0/1           162            R S I   CISCO2911 Gig 0/1"), { alt: ["show cdp neighbor"], title: "CDP" }),
    S("`show cdp neighbors detail` ajoute l'adresse IP de gestion du voisin.", "show cdp neighbors detail", L("-------------------------", "Device ID: R2", "Entry address(es):", "  IP address: 10.0.0.2", "Platform: Cisco CISCO2911/K9,  Capabilities: Router Switch IGMP", "Interface: GigabitEthernet0/1,  Port ID (outgoing port): GigabitEthernet0/1", "Holdtime : 162 sec", "", "Version :", "Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.7(3)M, RELEASE SOFTWARE (fc2)"), { title: "Détail" }),
    S("L'équivalent normalisé, non propriétaire, est **LLDP**.", "show lldp neighbors", L("Capability codes:", "    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device", "    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other", "", "Device ID           Local Intf     Hold-time  Capability      Port ID", "SW1                 Gi0/0          120        B               Fa0/24", "", "Total entries displayed: 1"), { title: "LLDP" }),
    T("**Piège** : CDP et LLDP révèlent à un attaquant le plan du réseau (modèles, versions) : **désactive-les** sur les ports vers l'extérieur (`no cdp enable`). Et note chaque changement effectué pendant un dépannage pour pouvoir l'annuler.")
  ],
  recap: ["Méthode de bas en haut ; `ping` (! . U), `traceroute`.", "CDP (Cisco) et LLDP (standard) découvrent les voisins directs.", "Désactiver CDP/LLDP sur les ports exposés."],
  quiz: [["Que signifie `.` dans un ping Cisco ?", ["Pas de réponse (timeout)", "Succès", "Destination inaccessible", "Réponse lente"], "`!` = succès, `U` = inaccessible."], ["Que montre CDP ?", ["Les équipements Cisco voisins directs", "Toute la topologie", "Les routes", "Les VLAN"], "Seulement les voisins immédiats."]]
}
];
