// Réseau, leçons 35 et 36, rejouées avec FRR (routeur logiciel). Sources lues : docs.frrouting.org (BGP, ordre de choix), RFC 4291 (EUI-64), RFC 8981 (adresses temporaires).
const BGP = `mk(){ ip netns add $1; ip -n $1 link set lo up; }
lien(){ ip link add $1-$3 netns $1 type veth peer name $3-$1 netns $3; ip -n $1 addr add $2 dev $1-$3; ip -n $3 addr add $4 dev $3-$1; ip -n $1 link set $1-$3 up; ip -n $3 link set $3-$1 up; }
mk r1; mk r2; mk r3
lien r1 192.0.2.1/30 r2 192.0.2.2/30; lien r1 192.0.2.5/30 r3 192.0.2.6/30
conf(){ mkdir -p /etc/frr/$1 /var/run/frr/$1; printf 'hostname %s\\nlog file /tmp/%s.log\\n' $1 $1 > /etc/frr/$1/zebra.conf; printf 'hostname %s\\n%s\\n' $1 "$2" > /etc/frr/$1/bgpd.conf; touch /etc/frr/$1/vtysh.conf; chown -R frr:frr /etc/frr /var/run/frr/$1; ip netns exec $1 /usr/lib/frr/zebra -d -N $1 -f /etc/frr/$1/zebra.conf >/dev/null 2>&1; ip netns exec $1 /usr/lib/frr/bgpd -d -N $1 -f /etc/frr/$1/bgpd.conf 2>&1 | head -5; }
conf r1 "router bgp 65001
 bgp router-id 1.1.1.1
 no bgp ebgp-requires-policy
 timers bgp 1 3
 neighbor 192.0.2.2 remote-as 65002
 neighbor 192.0.2.6 remote-as 65003"
conf r2 "router bgp 65002
 bgp router-id 2.2.2.2
 no bgp ebgp-requires-policy
 no bgp network import-check
 timers bgp 1 3
 neighbor 192.0.2.1 remote-as 65001
 address-family ipv4 unicast
  network 203.0.113.0/24"
conf r3 "router bgp 65003
 bgp router-id 3.3.3.3
 no bgp ebgp-requires-policy
 no bgp network import-check
 timers bgp 1 3
 neighbor 192.0.2.5 remote-as 65001
 neighbor 192.0.2.5 route-map LONG out
 address-family ipv4 unicast
  network 203.0.113.0/24
route-map LONG permit 10
 set as-path prepend 65003 65003"
for i in $(seq 30); do [ "$(command vtysh -N r1 -c 'show ip bgp 203.0.113.0/24' 2>/dev/null | grep -c 'from 192')" = 2 ] && break; sleep 1; done
vtysh(){ command vtysh -N r1 "$@"; }`;
const RA = `ip netns add routeur; ip netns add poste
ip link add lan netns routeur type veth peer name eth0 netns poste
ip -n poste link set eth0 address 00:11:22:33:44:55
ip netns exec poste sysctl -qw net.ipv6.conf.all.use_tempaddr=0 net.ipv6.conf.eth0.use_tempaddr=0
ip -n routeur addr add 2001:db8:10::1/64 dev lan nodad; ip -n routeur link set lan up
ip netns exec routeur sysctl -qw net.ipv6.conf.all.forwarding=1
mkdir -p /etc/frr/routeur /var/run/frr/routeur
printf 'interface lan\\n no ipv6 nd suppress-ra\\n ipv6 nd ra-interval 3\\n ipv6 nd prefix 2001:db8:10::/64\\n' > /etc/frr/routeur/zebra.conf; chown -R frr:frr /etc/frr /var/run/frr/routeur
ip netns exec routeur /usr/lib/frr/zebra -d -N routeur -f /etc/frr/routeur/zebra.conf >/dev/null 2>&1
ip -n poste link set eth0 up
for i in $(seq 25); do ip -n poste -6 addr show scope global | grep -q 'inet6 2001.*dynamic' && break; sleep 1; done; sleep 2
ip() { command ip -n poste "$@"; }
sysctl() { command ip netns exec poste sysctl "$@"; }`;
const LEGENDE = /^(Default local pref|Status codes|  +i internal|Nexthop codes|Origin codes|RPKI)/;
module.exports = [
{
  t: "BGP : choisir entre deux routes", goal: "Lire une table BGP et savoir quel critère départage deux chemins.",
  setup: BGP,
  init: { machine: ["r1 (AS 65001)", "r2 (AS 65002)", "r3 (AS 65003)"], reseau: ["203.0.113.0/24 annoncé par r2 et r3"], flux: [] },
  steps: [
    { say: "Internet est un assemblage de réseaux indépendants, les **systèmes autonomes** (AS), chacun avec son numéro : un opérateur, un hébergeur, une grande entreprise. **BGP** est le protocole par lequel ils s'annoncent leurs adresses. Ici, r1 (AS 65001) a deux voisins, r2 et r3 : c'est le cas d'une entreprise reliée à deux opérateurs." },
    { say: "`show ip bgp summary` liste les voisins. Dans la colonne `State/PfxRcd`, un **nombre** veut dire que la session est établie, et combien de réseaux ont été reçus ; un mot (`Active`, `Connect`) signale une session en panne.", cmd: "vtysh -c 'show ip bgp summary'", z: { flux: ["sessions BGP établies avec r2 et r3"] }, title: "Les voisins", drop: /^(RIB entries|Peers |IPv4 Unicast)/ },
    { say: "Les deux voisins annoncent le même réseau, `203.0.113.0/24`. BGP garde les deux chemins et en choisit **un seul**, marqué `>`. La colonne `Path` liste les AS traversés : par r2, un seul ; par r3, trois. À critères égaux, le chemin d'AS **le plus court** gagne.", cmd: "vtysh -c 'show ip bgp'", z: { flux: ["203.0.113.0/24 : meilleur chemin par r2 (AS_PATH plus court)"] }, title: "Deux chemins, un gagnant", drop: LEGENDE },
    { say: "Mais la longueur du chemin n'est pas le premier critère. L'ordre commence ainsi : **poids** (*weight*, le plus grand gagne), puis **local preference** (la plus grande), puis les routes créées **localement**, puis le chemin d'AS **le plus court**, puis l'origine et le MED. Le poids est une valeur **locale au routeur**, jamais transmise aux voisins ; c'est une invention de Cisco, reprise par FRR." },
    { say: "Imposons donc r3, plus fiable à nos yeux, en donnant un poids de 200 à tout ce qui vient de lui.", cmd: "vtysh -c 'configure terminal' -c 'router bgp 65001' -c 'neighbor 192.0.2.6 weight 200'", after: "vtysh -c 'clear ip bgp 192.0.2.6 soft in' >/dev/null; sleep 2", m: "^vtysh -c .conf(igure)? t(erminal)?. -c .router bgp 65001. -c .neighbor 192\\.0\\.2\\.6 weight 200.$", title: "Donner du poids à r3" },
    { say: "Après avoir redemandé les routes au voisin (`clear ip bgp 192.0.2.6 soft in`), le `>` a changé de ligne : le chemin par r3 gagne **alors qu'il est plus long**, parce que le poids est examiné en premier.", cmd: "vtysh -c 'show ip bgp'", z: { flux: ["203.0.113.0/24 : meilleur chemin par r3 (poids 200)"] }, title: "Le gagnant a changé", drop: LEGENDE },
    { say: "Le détail d'un réseau donne la **raison** du choix, entre parenthèses après `best` : une aide précieuse pour comprendre une route surprenante.", cmd: "vtysh -c 'show ip bgp 203.0.113.0/24'", title: "Pourquoi celui-là ?", drop: /Last update/ },
    { say: "**Piège** : poids et *local preference* n'influencent que le trafic **sortant**. Pour orienter le trafic **entrant**, on agit sur ce que les autres voient, par exemple en rallongeant artificiellement son chemin d'AS (*prepend*), comme r3 le fait ici. Et n'annonce jamais un réseau qui n'est pas à toi : une fuite de routes peut couper des services dans le monde entier." }
  ],
  recap: ["BGP relie les systèmes autonomes (AS) ; `>` marque le meilleur chemin.", "Ordre de choix : poids, local preference, route locale, chemin d'AS le plus court, origine, MED.", "Le poids est propre au routeur et examiné en premier ; `show ip bgp <réseau>` donne la raison du choix."],
  quiz: [["Quel critère BGP est examiné en premier sur un routeur Cisco ?", ["Le poids (weight)", "La longueur du chemin d'AS", "Le MED", "La local preference"], "Attribut local au routeur : la plus grande valeur gagne."], ["À poids et local preference égaux, sans route locale, quel chemin gagne ?", ["Celui qui traverse le moins d'AS", "Le plus ancien", "Celui du voisin au plus petit numéro d'AS", "Celui qui a le plus grand MED"], "Le chemin d'AS le plus court est le critère suivant."], ["Un voisin affiche `Active` dans `State/PfxRcd`. Que comprendre ?", ["La session n'est pas établie", "Tout fonctionne", "Il envoie beaucoup de routes", "Il est le routeur principal"], "Seul un nombre indique une session établie."]]
},
{
  t: "IPv6 : l'adresse que la machine se fabrique", goal: "Comprendre SLAAC, le format EUI-64 et les adresses temporaires.",
  setup: RA,
  init: { machine: ["poste : carte 00:11:22:33:44:55"], reseau: ["2001:db8:10::/64"], flux: ["le routeur annonce son préfixe"] },
  steps: [
    { say: "En IPv6, une machine peut obtenir une adresse **sans serveur DHCP** : le routeur annonce régulièrement le préfixe du réseau, et la machine fabrique elle-même la seconde moitié. C'est **SLAAC**. Partons de l'adresse matérielle (MAC) de la carte.", cmd: "ip link show eth0", title: "L'adresse MAC", sub: [[/eth0@if\d+/, 'eth0'], [/ link-netns \S+/, ''], [/^\d+: /, '2: ']] },
    { say: "Dès que la carte est active, une adresse **de lien local** (`fe80::`) apparaît, valable uniquement sur ce câble ou ce Wi-Fi. Compare sa fin avec la MAC : on reconnaît `11`, `22`, `33`, `44` et `55`.", cmd: "ip -6 addr show dev eth0 scope link", z: { machine: ["poste : carte 00:11:22:33:44:55", "fe80::211:22ff:fe33:4455 (lien local)"] }, title: "Le lien local", sub: [[/eth0@if\d+/, 'eth0'], [/ link-netns \S+/, ''], [/^\d+: /, '2: ']] },
    { say: "La recette s'appelle **EUI-64** : 1) couper la MAC en deux, `00:11:22` et `33:44:55` ; 2) glisser **`ff:fe`** au milieu ; 3) **inverser le septième bit** du premier octet : `00` devient `02`. On obtient `0211:22ff:fe33:4455`, soit `211:22ff:fe33:4455` sans le zéro de tête." },
    { say: "Le routeur annonce le préfixe `2001:db8:10::/64`. La machine colle la même fin derrière : voilà son adresse **globale**, marquée `dynamic` car elle vient d'une annonce et expire si celles-ci cessent.", cmd: "ip -6 addr show dev eth0 scope global", z: { machine: ["poste : carte 00:11:22:33:44:55", "fe80::211:22ff:fe33:4455 (lien local)", "2001:db8:10:0:211:22ff:fe33:4455 (globale)"] }, title: "L'adresse globale", sub: [[/eth0@if\d+/, 'eth0'], [/ link-netns \S+/, ''], [/^\d+: /, '2: ']] },
    { say: "L'annonce fournit aussi la **passerelle par défaut** : c'est l'adresse de lien local du routeur, apprise par `proto ra` (*router advertisement*).", cmd: "ip -6 route show default", title: "La passerelle" },
    { say: "Inconvénient : la fin de l'adresse est la même partout, donc on peut **suivre une machine** d'un réseau à l'autre. Les systèmes récents ajoutent des adresses **temporaires**, tirées au hasard et renouvelées, pour les connexions sortantes.", cmd: "sysctl -w net.ipv6.conf.eth0.use_tempaddr=2", after: "ip link set eth0 down; ip link set eth0 up; for i in $(seq 25); do ip -6 addr show temporary | grep -q 2001 && break; sleep 1; done; sleep 2", title: "Activer les adresses temporaires" },
    { say: "Après reconnexion, la carte a **deux** adresses globales : la temporaire, imprévisible, et celle dérivée de la MAC.", cmd: "ip -6 addr show dev eth0 scope global", z: { machine: ["poste : carte 00:11:22:33:44:55", "fe80::211:22ff:fe33:4455 (lien local)", "adresse temporaire (aléatoire)", "2001:db8:10:0:211:22ff:fe33:4455 (globale)"] }, title: "Deux adresses globales", sub: [[/eth0@if\d+/, 'eth0'], [/ link-netns \S+/, ''], [/^\d+: /, '2: ']] },
    { say: "**Piège** : avec des adresses qui changent, une règle de pare-feu ou un enregistrement DNS qui vise l'adresse d'un poste finit par ne plus correspondre. Donne une adresse **fixe** aux serveurs. Et ne cherche pas toujours `ff:fe` : Windows, macOS et beaucoup de distributions Linux génèrent désormais une fin aléatoire mais stable, sans la MAC." }
  ],
  recap: ["SLAAC : le routeur annonce le préfixe /64, la machine fabrique la fin de son adresse.", "EUI-64 : MAC coupée en deux, `ff:fe` au milieu, septième bit inversé.", "Les adresses temporaires évitent d'être suivi ; les serveurs gardent une adresse fixe."],
  quiz: [["Quelle fin d'adresse EUI-64 donne la MAC 00:11:22:33:44:55 ?", ["211:22ff:fe33:4455", "11:22ff:fe33:4455", "0011:2233:4455", "211:2233:4455:ffff"], "`ff:fe` au milieu, et `00` devient `02` par inversion du septième bit."], ["Que faut-il pour que SLAAC fonctionne ?", ["Un routeur qui annonce le préfixe", "Un serveur DHCP", "Un serveur DNS", "Une adresse IPv4"], "Les annonces de routeur (RA) suffisent."], ["À quoi servent les adresses temporaires ?", ["À éviter de suivre une machine d'un réseau à l'autre", "À accélérer IPv6", "À remplacer la passerelle", "À économiser des adresses"], "La fin de l'adresse change au lieu de révéler toujours la même MAC."]]
}
];
