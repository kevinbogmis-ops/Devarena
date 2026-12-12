// Réseau : leçon « MTU » (remplace la version de reseau-b, qui dépendait d'un routeur de la maquette).
module.exports = [
{
  t: "MTU : la taille maximale d'un paquet", goal: "Lire la MTU d'une interface et trouver la taille maximale qui passe sans fragmentation.",
  setup: `ip link add va type veth peer name vb && ip netns add b && ip link set vb netns b
ip address add 10.9.0.1/24 dev va && ip -n b address add 10.9.0.2/24 dev vb
ip link set va up && ip -n b link set vb up && ip -n b link set lo up`,
  post: "ip netns del b 2>/dev/null; ip link del va 2>/dev/null",
  init: { machine: ["va : 10.9.0.1", "b : 10.9.0.2"], reseau: [], flux: [] },
  steps: [
    { say: "La **MTU** (Maximum Transmission Unit) est la taille maximale d'un paquet IP sur un lien : **1500 octets** sur Ethernet. Un paquet plus gros doit être **fragmenté** en morceaux, ou rejeté si le drapeau « ne pas fragmenter » (DF) est posé. La MTU se lit sur chaque interface.", cmd: "ip link show va | grep -o 'mtu [0-9]*'", m: "^ip link show va( \\| grep .+)?$", title: "La MTU de l'interface" },
    { say: "`ping -s` fixe la taille des **données** ; `-M do` pose le drapeau DF (interdit de fragmenter). Avec 1400 octets de données (soit 1428 avec les en-têtes ICMP et IP), tout passe : c'est moins que 1500.", cmd: "ping -c 1 -s 1400 -M do 10.9.0.2 | head -n 2", m: "^ping -c ?1 -s ?1400 -M do 10\\.9\\.0\\.2( \\| head -n ?\\d+)?$", sub: [[/time=[\d.]+ ms/, "time=0.05 ms"]], title: "Un paquet qui passe" },
    { say: "On réduit la MTU de l'interface à 1000, comme sur un lien par tunnel ou VPN.", cmd: "ip link set va mtu 1000 && ip link show va | grep -o 'mtu [0-9]*'", m: "^ip link set va mtu 1000( && ip link show va \\| grep .+)?$", title: "Réduire la MTU" },
    { say: "Le même paquet (1428 octets) ne passe plus : avec DF, il ne peut être ni envoyé ni fragmenté, et le système le dit clairement.", cmd: "ping -c 1 -s 1400 -M do 10.9.0.2", m: "^ping -c ?1 -s ?1400 -M do 10\\.9\\.0\\.2( \\| head -n ?\\d+)?$", title: "Message trop long" },
    { say: "La limite se trouve par essais. MTU 1000 = 20 octets d'en-tête IP + 8 d'en-tête ICMP + 972 de données. Donc 972 passe...", cmd: "ping -c 1 -s 972 -M do 10.9.0.2 | head -n 2", m: "^ping -c ?1 -s ?972 -M do 10\\.9\\.0\\.2( \\| head -n ?\\d+)?$", sub: [[/time=[\d.]+ ms/, "time=0.05 ms"]], title: "Juste à la limite" },
    { say: "... et 973 échoue. C'est la méthode classique pour mesurer la MTU d'un chemin : augmenter la taille jusqu'à l'échec.", cmd: "ping -c 1 -s 973 -M do 10.9.0.2", m: "^ping -c ?1 -s ?973 -M do 10\\.9\\.0\\.2( \\| head -n ?\\d+)?$", title: "Un octet de trop" },
    { say: "**Piège** : sur un vrai chemin, un routeur intermédiaire renvoie normalement un message ICMP « fragmentation needed ». Si un pare-feu **bloque l'ICMP**, l'émetteur ne l'apprend jamais : les petites requêtes passent mais les gros transferts se figent, symptôme classique avec les VPN et tunnels. On ajuste alors la MTU ou le MSS TCP." }
  ],
  recap: ["MTU Ethernet : 1500 octets ; au-delà, fragmentation ou rejet (si DF).", "`ping -s taille -M do` mesure la plus grande taille sans fragmentation (taille + 28 = MTU).", "Bloquer l'ICMP casse la découverte de la MTU du chemin."],
  quiz: [["Quelle est la MTU standard d'Ethernet ?", ["1500 octets", "576 octets", "9000 octets", "65535 octets"], "9000 correspond aux jumbo frames, réservées aux réseaux qui les prévoient."], ["Que signifie `-M do` pour ping ?", ["Interdire la fragmentation (DF)", "Doubler la taille", "Ne pas résoudre les noms", "Désactiver ICMP"], "Le paquet est rejeté s'il dépasse la MTU."], ["Symptôme typique d'un problème de MTU ?", ["Petites requêtes OK, gros transferts bloqués", "Plus rien ne répond", "Seul le DNS échoue", "Ping très lent"], "Seuls les gros paquets sont perdus."]]
}
];
