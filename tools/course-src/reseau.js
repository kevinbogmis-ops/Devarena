const all = [...require('./reseau-a.js'), ...require('./reseau-b.js')];
const drop = ["Le fichier hosts et l'ordre de résolution", 'MTU et fragmentation', 'Tables de routage et routes statiques'];
const restore = ["Le fichier hosts et l'ordre de résolution", 'Tables de routage et routes statiques'];
module.exports = {
  module: {
    category: 'Réseau',
    title: 'Réseau : comprendre et dépanner',
    intro: "Adressage IP, sous-réseaux, routage, DNS, DHCP, HTTP, TLS, SSH, NAT, pare-feu, capture de paquets, VLAN, VPN et IPv6. Les sorties sont de vraies sorties d'outils Linux (ip, ping, dig, curl, tcpdump, iptables), rejouées dans un laboratoire jetable où des machines virtuelles sont reliées par un routeur. Chaque leçon dure moins de 5 minutes.",
    more: { label: 'Réseau chez Stéphane Robert', url: 'https://www.stephane-robert.info/docs/' },
    zones: [
      { id: 'machine', title: 'Machines', hint: 'interfaces et services', wide: true },
      { id: 'reseau', title: 'Réseaux', hint: 'plages, routes, règles', wide: true },
      { id: 'flux', title: 'Échanges', hint: 'paquets et conversations', wide: true }
    ],
    sections: [['Les adresses IP', 6], ['Tester, relier, router', 7], ['Les services du quotidien', 6], ['Filtrer et diagnostiquer', 4], ['Aller plus loin', 3], ['Approfondir', 10]]
  },
  sandbox: { image: 'devarena-sb-reseau', shell: 'bash', args: ['--privileged', '--hostname', 'poste', '--sysctl', 'net.ipv6.conf.all.disable_ipv6=0'], pre: 'cd /root; export TERM=dumb' },
  max: 24,
  sub: [[/^bash: line \d+: /, 'bash: '], [/^(\S+): line \d+: /, '$1: ']],
  lessons: [...all.filter(l => !drop.includes(l.t)), ...all.filter(l => restore.includes(l.t)), ...require('./reseau-mtu.js'), ...require('./reseau-c.js'), ...require('./reseau-d.js')]
};
