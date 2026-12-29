const { states, outputs } = require('./cisco-states.js');
const raw = [...require('./cisco-a.js'), ...require('./cisco-b.js'), ...require('./cisco-c.js'), ...require('./cisco-d.js')];

module.exports = {
  module: {
    category: 'Cisco',
    title: 'Cisco IOS : configurer routeurs et commutateurs',
    intro: "Modes du CLI, interfaces, VLAN, trunk, STP, EtherChannel, routage statique, RIP, OSPF, DHCP, NAT, ACL, SSH et dépannage. Aucun équipement Cisco n'était disponible pour rejouer ces commandes : les sorties viennent d'un petit IOS simulé, écrit pour ce cours, avec des adresses fictives. Leur mise en forme a été alignée sur de vrais relevés d'équipements (projet public ntc-templates), légendes raccourcies ; l'affichage exact varie selon le modèle et la version d'IOS. Chaque leçon dure moins de 5 minutes.",
    more: { label: 'Cisco chez Stéphane Robert', url: 'https://www.stephane-robert.info/docs/' },
    scene: 'cisco',
    sections: [['Premiers pas avec l\'IOS', 6], ['Commutation et VLAN', 6], ['Routage', 7], ['Services réseau', 5], ['Sécurité et dépannage', 2], ['Approfondir', 6], ["Pièges d'exploitation", 5]]
  },
  states,
  lessons: raw.map((l, n) => { const out = outputs(`cisco-${n + 1}`, l.steps); return { ...l, steps: l.steps.map((s, i) => (s.cmd ? { ...s, out: out[i] } : s)) }; })
};
