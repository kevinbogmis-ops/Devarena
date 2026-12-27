module.exports = {
  module: {
    category: 'Cisco',
    title: 'Cisco IOS : configurer routeurs et commutateurs',
    intro: "Modes du CLI, interfaces, VLAN, trunk, STP, EtherChannel, routage statique, RIP, OSPF, DHCP, NAT, ACL, SSH et dépannage. Aucun équipement Cisco n'était disponible pour rejouer ces commandes : les sorties sont des exemples, avec des adresses fictives. La mise en forme des principales a été alignée sur de vrais relevés d'équipements (projet public ntc-templates) ; l'affichage exact varie selon le modèle et la version d'IOS. Chaque leçon dure moins de 5 minutes.",
    more: { label: 'Cisco chez Stéphane Robert', url: 'https://www.stephane-robert.info/docs/' },
    zones: [
      { id: 'equip', title: 'Équipements', hint: 'configuration en cours', wide: true },
      { id: 'liens', title: 'Liens', hint: 'câbles, VLAN, trunks', wide: true },
      { id: 'table', title: 'Tables', hint: 'MAC et routes', wide: true }
    ],
    sections: [['Premiers pas avec l\'IOS', 6], ['Commutation et VLAN', 6], ['Routage', 7], ['Services réseau', 5], ['Sécurité et dépannage', 2], ['Approfondir', 6], ["Pièges d'exploitation", 5]]
  },
  lessons: [...require('./cisco-a.js'), ...require('./cisco-b.js'), ...require('./cisco-c.js'), ...require('./cisco-d.js')]
};
