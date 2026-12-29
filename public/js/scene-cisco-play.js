// ==========================================================================
// DEVARENA - SCÈNE VIVANTE CISCO : CE QUE L'APPRENANT PEUT TOUCHER
// Fiches des objets, explication des morceaux de la commande, essais libres.
// Les essais sont joués par le petit IOS de la page (scene-cisco-sim.js) sur une copie de l'état :
// la leçon ne bouge pas. Un essai qu'il ne sait pas calculer n'est jamais proposé.
// `PC1> ping ...` est tapé sur un poste, `R2# show ...` sur un autre équipement, `(geste) ...` est une main sur un câble.
// Dépend de scene3d.js et de tous les autres fichiers scene-cisco-*.js.
// ==========================================================================

function createCiscoScene(root, lesson, hooks = {}) {
  const N = CiscoNet, Sim = CiscoSim, W = CiscoWorld, L = W.plan(lesson);
  const beforeOf = i => lesson.steps[i].state.was || (i > 0 ? lesson.steps[i - 1].state : lesson.steps[0].state);
  const lines = s => (s ? s.split('\n') : []);
  const ELSE = /^(PC\d+|ADMIN|\w+)> |^\w+# |^\(geste\) /, isElse = c => ELSE.test(c);

  // --- Essais libres ---
  function simulate(cmd, state) { const r = Sim.run(cmd, state); return { after: r.state, out: lines(r.out), sure: r.sure }; }
  const low = s => s.con.m === 'user' || s.con.m === 'exec';
  // Une lecture se tape telle quelle en mode privilégié, et avec `do` depuis la configuration
  const adapt = (cmd, state) => (/^(show|ping|traceroute|debug|undebug|clear|copy|reload|write)\b/.test(cmd) && !low(state) ? 'do ' + cmd : cmd);
  const TRIES = {
    1: [['Changer le nom, trop tôt', 'hostname PARIS', 'err'], ['Voir la configuration', 'show running-config', 'err'], ['Monter d\'une marche', 'enable'], ['Entrer en configuration', 'configure terminal'], ['Changer le nom', 'hostname PARIS'], ['Lire l\'heure', 'do show clock'], ['Reculer d\'une marche', 'exit'], ['Tout quitter d\'un coup', 'end'], ['Redescendre', 'disable'], ['Allumer l\'interface', 'no shutdown']],
    2: [['La suite de show ip', 'show ip ?'], ['Ce qui commence par re', 're?'], ['Une abréviation', 'sh ip int br'], ['Trop court', 's', 'err'], ['Une faute au milieu', 'show ip rout3', 'err'], ['La suite de clear', 'clear ?'], ['L\'heure, en abrégé', 'sh clo']],
    3: [['Un nom d\'usine', 'no hostname'], ['Un autre nom', 'hostname LYON-1'], ['Le mauvais mot de passe', 'enable password Ete2026'], ['Relire la configuration', 'show running-config'], ['Retirer la bannière', 'no banner motd'], ['Ouvrir les accès distants', 'line vty 0 4'], ['Ne plus rien demander', 'no login'], ['Quitter ce mode', 'exit'], ['Rater le mode', 'password Oups', 'err']],
    4: [['Changer sans sauvegarder', 'configure terminal'], ['Sauvegarder, l\'ancienne façon', 'write memory'], ['Redémarrer', 'reload'], ['Effacer la sauvegarde', 'erase startup-config'], ['Chercher les interfaces', 'show running-config | include interface'], ['Une seule section', 'show running-config | section interface'], ['Un autre nom', 'hostname R1-TEST'], ['Revenir en privilégié', 'end']],
    5: [['Éteindre l\'interface', 'shutdown'], ['L\'allumer', 'no shutdown'], ['Une autre adresse', 'ip address 10.0.0.1 255.255.255.0'], ['Retirer l\'adresse', 'no ip address'], ['Passer à l\'autre port', 'interface g0/1'], ['L\'adresser aussi', 'ip address 10.0.0.1 255.255.255.252', s => s.con.x.if === 'Gi0/1'], ['Un masque impossible', 'ip address 192.168.1.1 255.0.255.0'], ['Le ping d\'un poste', 'PC1> ping 192.168.1.1'], ['La table de routage', 'show ip route']],
    6: [['Débrancher le poste', '(geste) débrancher SW1 Fa0/24'], ['La table de routage', 'show ip route'], ['Depuis combien de temps', 'show version | include uptime'], ['L\'autre interface', 'show interfaces g0/1'], ['Le voisin', 'show cdp neighbors'], ['Sur le commutateur', 'SW1# show mac address-table'], ['Rebrancher', '(geste) rebrancher SW1 Fa0/24', s => s.wires.some(w => w[4] && w[1] === 'Fa0/24')]],
    7: [['PC1 parle à PC3', 'PC1> ping 192.168.1.23'], ['PC2 parle à PC1', 'PC2> ping 192.168.1.21'], ['Vider la table', 'clear mac address-table dynamic'], ['Relire la table', 'show mac address-table'], ['Débrancher PC2', '(geste) débrancher SW1 Fa0/2'], ['L\'état des ports', 'show interfaces status']],
    8: [['PC1 vers PC2', 'PC1> ping 192.168.1.22'], ['PC2 vers PC3', 'PC2> ping 192.168.1.23'], ['Un VLAN de plus', 'vlan 30'], ['Une faute de frappe', 'switchport access vlan 100'], ['Remettre dans le VLAN 1', 'no switchport access vlan'], ['Supprimer le VLAN 10', 'no vlan 10'], ['Relire les VLAN', 'show vlan brief'], ['Le port de PC2', 'interface f0/2'], ['Le mettre dans le VLAN 10', 'switchport access vlan 10', s => s.con.x.if === 'Fa0/2']],
    9: [['PC1 vers PC3', 'PC1> ping 192.168.10.12'], ['PC2 vers PC4', 'PC2> ping 192.168.20.12'], ['N\'autoriser que le 10', 'switchport trunk allowed vlan 10'], ['Ajouter le 30', 'switchport trunk allowed vlan add 30'], ['Oublier un côté du natif', 'switchport trunk native vlan 1'], ['Redevenir un port d\'accès', 'switchport mode access'], ['Vue de l\'autre côté', 'SW2# show interfaces trunk'], ['Débrancher le trunk', '(geste) débrancher SW1 Gi0/1']],
    10: [['PC1 vers PC2', 'PC1> ping 192.168.20.21'], ['PC1 vers sa passerelle', 'PC1> ping 192.168.10.1'], ['Se tromper d\'étiquette', 'encapsulation dot1q 30'], ['Éteindre le vrai port', 'interface g0/0'], ['Et l\'éteindre', 'shutdown'], ['Les interfaces', 'show ip interface brief'], ['Le trunk, côté SW1', 'SW1# show interfaces trunk'], ['Supprimer une tranche', 'no interface g0/0.20']],
    11: [['Débrancher un câble', '(geste) débrancher SW1 Gi0/3'], ['Le rebrancher', '(geste) rebrancher SW1 Gi0/3', s => s.wires.some(w => w[4] && w[1] === 'Gi0/3')], ['Le voir depuis SW4', 'SW4# show spanning-tree vlan 1'], ['Le voir depuis SW1', 'show spanning-tree vlan 1'], ['Une priorité très haute', 'spanning-tree vlan 1 priority 61440'], ['Une priorité à la main', 'spanning-tree vlan 1 priority 4096'], ['Une valeur refusée', 'spanning-tree vlan 1 priority 1000']],
    12: [['Débrancher un des câbles', '(geste) débrancher SW1 Gi0/1'], ['Le rebrancher', '(geste) rebrancher SW1 Gi0/1', s => s.wires.some(w => w[4] && w[1] === 'Gi0/1')], ['PC1 vers PC2', 'PC1> ping 192.168.1.22'], ['Attendre une proposition', 'channel-group 1 mode passive'], ['Forcer sans négocier', 'channel-group 1 mode on'], ['Quitter le groupe', 'no channel-group'], ['L\'état du groupe', 'show etherchannel summary'], ['Vu par Spanning Tree', 'show spanning-tree']],
    13: [['PC1 vers R2', 'PC1> ping 10.0.0.2'], ['PC1 vers le serveur', 'PC1> ping 172.16.0.10'], ['La route du serveur', 'show ip route 172.16.0.10'], ['Les routes statiques', 'show ip route static'], ['Débrancher R2', '(geste) débrancher R1 Gi0/1'], ['La table de R2', 'R2# show ip route'], ['Rebrancher R2', '(geste) rebrancher R1 Gi0/1', s => s.wires.some(w => w[4] && w[1] === 'Gi0/1')]],
    14: [['PC1 vers le serveur', 'PC1> ping 172.16.0.10'], ['Effacer la route', 'no ip route 172.16.0.0 255.255.0.0'], ['Le chemin, pas à pas', 'traceroute 172.16.0.10'], ['Un voisin qui n\'existe pas', 'ip route 172.18.0.0 255.255.0.0 10.9.9.9'], ['Une machine absente', 'ping 172.16.0.99'], ['La table de R2', 'R2# show ip route'], ['Débrancher R2', '(geste) débrancher R1 Gi0/1']],
    15: [['PC1 vers Internet', 'PC1> ping 8.8.8.8'], ['Effacer la route par défaut', 'no ip route 0.0.0.0 0.0.0.0'], ['Une route pour 8.8.8.8', 'ip route 8.8.8.0 255.255.255.0 203.0.113.2'], ['Une adresse privée ailleurs', 'ping 10.50.0.1'], ['Débrancher Internet', '(geste) débrancher R1 Gi0/1'], ['Vers une adresse locale', 'show ip route 192.168.1.50']],
    16: [['Débrancher le lien principal', '(geste) débrancher R1 Gi0/1'], ['Le rebrancher', '(geste) rebrancher R1 Gi0/1', s => s.wires.some(w => w[4] && w[1] === 'Gi0/1')], ['Le chemin vers le serveur', 'traceroute 172.16.0.10'], ['PC1 vers le serveur', 'PC1> ping 172.16.0.10'], ['Une route plus précise', 'ip route 172.16.0.0 255.255.255.0 10.1.0.2'], ['Effacer la route principale', 'no ip route 172.16.0.0 255.255.0.0 10.0.0.2'], ['Toute la table', 'show ip route']],
    17: [['Vers le serveur', 'ping 172.16.0.10'], ['Le chemin, pas à pas', 'traceroute 172.16.0.10'], ['Ne plus annoncer ce réseau', 'no network 192.168.1.0'], ['Annoncer un réseau absent', 'network 10.0.0.0'], ['La table de R3', 'R3# show ip route rip'], ['Tout supprimer', 'no router rip'], ['Débrancher R3', '(geste) débrancher R2 Gi0/1']],
    18: [['Se tromper d\'aire', 'network 10.0.0.0 0.0.0.3 area 1'], ['Rendre le lien passif', 'passive-interface g0/1'], ['Les voisins', 'show ip ospf neighbor'], ['PC1 vers le serveur', 'PC1> ping 172.16.0.10'], ['Un masque normal', 'network 10.0.0.0 255.255.255.252 area 0'], ['Supprimer OSPF', 'no router ospf 1'], ['La table de R2', 'R2# show ip route ospf'], ['Débrancher R2', '(geste) débrancher R1 Gi0/1']],
    19: [['Débrancher R2', '(geste) débrancher R1 Gi0/1'], ['Le rebrancher', '(geste) rebrancher R1 Gi0/1', s => s.wires.some(w => w[4] && w[1] === 'Gi0/1')], ['Tout arrêter', 'undebug all', s => s.devs.R1.dbg], ['Vu depuis R2', 'R2# show ip ospf neighbor'], ['Les voisins', 'show ip ospf neighbor'], ['Les routes apprises', 'show ip route ospf'], ['La base de cartes', 'show ip ospf database']],
    20: [['PC1 demande une adresse', 'PC1> ipconfig /renew'], ['PC2 demande une adresse', 'PC2> ipconfig /renew'], ['Qui a reçu quoi ?', 'show ip dhcp binding'], ['PC1 vers sa passerelle', 'PC1> ping 192.168.1.1'], ['Un prêt d\'une semaine', 'lease 7'], ['Se tromper de réseau', 'network 192.168.2.0 255.255.255.0'], ['Supprimer la réserve', 'no ip dhcp pool LAN-UTILISATEURS']],
    21: [['PC1 ouvre une page', 'PC1> curl http://93.184.216.34'], ['PC2 vers 8.8.8.8', 'PC2> ping 8.8.8.8'], ['Les traductions', 'show ip nat translations'], ['Vider les traductions', 'clear ip nat translation *'], ['Oublier un côté', 'no ip nat outside'], ['Une ACL trop étroite', 'access-list 1 deny 192.168.1.50'], ['La route de sortie', 'show ip route'], ['La règle, relue', 'show running-config | include nat']],
    22: [['PC1 vers le serveur', 'PC1> ping 172.16.0.10'], ['PC2 vers le serveur', 'PC2> ping 172.16.0.10'], ['Retirer le filtre', 'no ip access-group 10 out'], ['Le poser à l\'entrée', 'ip access-group 10 in'], ['Une liste qui n\'existe pas', 'ip access-group 50 out'], ['Supprimer la liste', 'no access-list 10'], ['Les compteurs', 'show access-lists'], ['Compteurs à zéro', 'clear access-list counters'], ['PC1 vers R1', 'PC1> ping 192.168.1.1']],
    23: [['PC1 ouvre la page', 'PC1> curl http://10.0.0.10'], ['PC1 tente SSH', 'PC1> ssh admin@10.0.0.10'], ['PC1 vers le serveur, en ping', 'PC1> ping 10.0.0.10'], ['PC1 vers le DNS', 'PC1> ping 10.0.0.20'], ['Retirer le filtre', 'no ip access-group 110 in'], ['Le mettre du mauvais côté', 'ip access-group 110 out'], ['Les compteurs', 'show access-lists 110'], ['Supprimer la liste', 'no access-list 110']],
    24: [['PC1 en SSH', 'PC1> ssh admin@192.168.1.1'], ['PC1 en Telnet', 'PC1> telnet 192.168.1.1'], ['Accepter aussi Telnet', 'transport input all'], ['Tout refuser', 'transport input none'], ['Une clé trop courte', 'crypto key generate rsa modulus 512'], ['Supprimer le compte', 'no username admin'], ['Sans nom de domaine', 'crypto key generate rsa modulus 2048', s => !s.devs.R1.dom], ['L\'état de SSH', 'show ip ssh']],
    25: [['Débrancher PC1', '(geste) débrancher SW1 Fa0/1'], ['L\'intrus se branche', '(geste) brancher PIRATE sur SW1 Fa0/1'], ['Permettre deux machines', 'switchport port-security maximum 2'], ['Jeter sans couper', 'switchport port-security violation restrict'], ['Retirer le verrou', 'no switchport port-security'], ['PC1 vers PC2', 'PC1> ping 192.168.1.22'], ['L\'état du port', 'show interfaces fastethernet0/1 status'], ['Le verrou, relu', 'show port-security interface fastethernet0/1']],
    26: [['Débrancher le serveur', '(geste) débrancher R2 Gi0/0'], ['Débrancher R2', '(geste) débrancher R1 Gi0/1'], ['PC1 vers le serveur', 'PC1> ping 172.16.0.10'], ['Une machine absente', 'ping 192.168.1.99'], ['La table de routage', 'show ip route'], ['Les interfaces', 'show ip interface brief'], ['Le chemin, pas à pas', 'traceroute 172.16.0.10'], ['Les voisins de R2', 'R2# show cdp neighbors']],
    27: [['PC1 en web chiffré', 'PC1> curl https://10.0.0.10'], ['PC1 en ping', 'PC1> ping 10.0.0.10'], ['PC1 en SSH', 'PC1> ssh admin@10.0.0.10'], ['Rouvrir la liste', 'ip access-list extended WEB-ONLY'], ['Glisser une règle', '25 permit icmp any any', s => s.con.m === 'ext' && s.devs.R1.acl['WEB-ONLY'].r.length > 2], ['Retirer une règle', 'no 20', s => s.con.m === 'ext' && s.devs.R1.acl['WEB-ONLY'].r.length > 1], ['Retirer le filtre', 'no ip access-group WEB-ONLY in'], ['Un nom mal écrit', 'ip access-group WEB-ONLI in'], ['Les compteurs', 'show access-lists WEB-ONLY']],
    28: [['Couper R1', '(geste) débrancher R1 Gi0/1'], ['Le rebrancher', '(geste) rebrancher R1 Gi0/1', s => s.wires.some(w => w[4] && /Gi0\/1/.test(w[1] + w[3]))], ['PC1 vers le serveur', 'PC1> ping 10.0.0.10'], ['Ne plus reprendre la place', 'no standby 1 preempt'], ['Une priorité plus basse', 'standby 1 priority 90'], ['Vu depuis R2', 'R2# show standby brief'], ['L\'état du groupe', 'show standby brief']],
    29: [['PC1 demande une adresse', 'PC1> ipconfig /renew'], ['Brancher l\'intrus', '(geste) brancher FAUX sur SW1 Fa0/2'], ['Ne plus faire confiance', 'no ip dhcp snooping trust'], ['Arrêter la surveillance', 'no ip dhcp snooping'], ['Qui a reçu quoi ?', 'show ip dhcp snooping binding'], ['Retirer le relais', 'no ip helper-address'], ['L\'état du contrôle', 'show ip dhcp snooping']],
    30: [['Débrancher le poste', '(geste) débrancher SW1 Fa0/5'], ['Brancher le petit switch', '(geste) brancher PETIT sur SW1 Fa0/5'], ['Lever la garde', 'no spanning-tree bpduguard'], ['L\'état du port', 'show interfaces fastethernet0/5 status'], ['Le journal', 'show logging'], ['Rallumer le port', 'no shutdown'], ['L\'éteindre', 'shutdown'], ['La garde partout', 'spanning-tree portfast bpduguard default'], ['PC5 vers le routeur', 'PC5> ping 192.168.10.1']],
    31: [['Débrancher le serveur d\'heure', '(geste) débrancher SW1 Fa0/1'], ['L\'état de l\'horloge', 'show ntp status'], ['L\'heure', 'show clock'], ['Tout envoyer', 'logging trap informational'], ['Seulement le pire', 'logging trap critical'], ['Une clé qui peut écrire', 'snmp-server community Autre-Cle-2026 rw'], ['Oublier la source', 'no ntp server 10.0.0.5'], ['Joindre le serveur de journaux', 'ping 10.0.0.6']],
    32: [['Une seconde adresse', 'ipv6 address 2001:db8:20::1/64'], ['Retirer l\'adresse', 'no ipv6 address 2001:db8:10::1/64'], ['Ne plus router', 'no ipv6 unicast-routing'], ['Éteindre l\'interface', 'shutdown'], ['La table IPv6', 'show ipv6 route'], ['La table IPv4, à part', 'show ip route'], ['Effacer la route', 'no ipv6 route ::/0 2001:db8:ff::2']],
    33: [['Admin en SSH', 'ADMIN> ssh admin@192.168.99.2'], ['Admin en ping', 'ADMIN> ping 192.168.99.2'], ['PC1, depuis un autre réseau', 'PC1> ping 192.168.99.2'], ['Oublier la passerelle', 'no ip default-gateway'], ['Supprimer le VLAN 99', 'no vlan 99'], ['Éteindre l\'interface', 'shutdown'], ['Les VLAN', 'show vlan brief'], ['Débrancher le routeur', '(geste) débrancher SW1 Gi0/1']],
    34: [['Le brancher tout de suite', '(geste) rebrancher SW1 Gi0/1'], ['Le lire sans le brancher', 'SW2# show vtp status'], ['Les VLAN du réseau', 'SW1# show vlan brief'], ['Changer de domaine', 'vtp domain LABO'], ['Un simple client', 'vtp mode client'], ['Les VLAN, ici', 'show vlan brief']],
    35: [['PC7 se fait passer pour R1', '(geste) PC7 prétend être 192.168.10.1'], ['PC5 vers la passerelle', 'PC5> ping 192.168.10.1'], ['Oublier le port du routeur', 'no ip arp inspection trust'], ['Arrêter l\'inspection', 'no ip arp inspection vlan 10'], ['Les compteurs', 'show ip arp inspection'], ['Qui a reçu quoi ?', 'show ip dhcp snooping binding'], ['Le journal', 'show logging']],
    36: [['PC1 vers le serveur', 'PC1> ping 172.16.0.10'], ['PC1 vers un réseau absent', 'PC1> ping 172.16.99.1'], ['Débrancher le serveur', '(geste) débrancher R2 Gi0/0'], ['Les voisins', 'show ip ospf neighbor'], ['La base de R2', 'R2# show ip ospf database'], ['Retirer le résumé', 'no area 1 range 172.16.0.0 255.255.0.0'], ['La table de R1', 'R1# show ip route ospf']],
    37: [['Un petit ping', 'ping 172.16.0.10'], ['Un paquet plein', 'ping 172.16.0.10 size 1500 df-bit'], ['Juste sous l\'arche', 'ping 172.16.0.10 size 1400 df-bit'], ['Un octet de trop', 'ping 172.16.0.10 size 1401 df-bit'], ['PC1 ouvre la page', 'PC1> curl http://172.16.0.10'], ['Une MTU trop grande', 'ip mtu 1476'], ['Encore plus petite', 'ip mtu 1300'], ['Le chemin, pas à pas', 'traceroute 172.16.0.10'], ['L\'interface du tunnel', 'show interfaces tunnel0']]
  };
  const change = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  function outcome(cmd, state) { try { return Sim.run(cmd, state); } catch { return { sure: false }; } }
  // Retirer une ligne qui n'est pas là ne montre rien
  const same = (a, b) => { const x = a.devs[a.con.d], y = b.devs[b.con.d]; return N.runText(x) === N.runText(y) && !change(x.vl, y.vl); };
  // Un essai vaut d'être proposé s'il se calcule et s'il montre quelque chose
  function worth(cmd, state, err) {
    const r = outcome(cmd, state);
    if (!r.sure || !r.act.k || r.act.k === 'unsure') return null;
    if ((r.act.k === 'err') !== !!err) return null;
    if (/^no /.test(cmd) && !r.out && !r.act.bad && same(r.state, state)) return null;
    return r.out || r.act.k === 'spoof' || change(r.state, state) ? r : null;
  }
  function tries(state, ctx) {
    if (ctx.idle && ctx.waiting) return [];
    const seen = new Set([ctx.cmd]), list = [];
    (TRIES[L.n] || []).forEach(([label, raw, cond]) => {
      const cmd = raw.startsWith('do ') && low(state) ? raw.slice(3) : cond === 'err' ? raw : adapt(raw, state);
      if (seen.has(cmd) || typeof cond === 'function' && !cond(state)) return;
      const r = worth(cmd, state, cond === 'err');
      if (r && (/show|ping|trace|curl|ssh|telnet|\?$|prétend/.test(cmd) || cond === 'err' || change(r.state, state) || r.act.bad)) { seen.add(cmd); list.push({ label, cmd }); }
    });
    const k = list.length > 4 && !ctx.free ? ctx.i % list.length : 0;
    return [...list.slice(k), ...list.slice(0, k)].slice(0, 4);
  }

  // --- La commande, morceau par morceau ---
  const H = {
    enable: 'Passe en mode privilégié. Suivi d\'un mot, il active.', disable: 'Revient au mode utilisateur.', configure: 'Entre en configuration.', terminal: 'Depuis ce terminal, plutôt que depuis un fichier.', end: 'Quitte la configuration d\'un seul coup.', exit: 'Redescend d\'une marche.', do: 'Lance une commande du mode privilégié sans quitter la configuration.', no: 'Annule la ligne qui suit.',
    show: 'Lit sans rien modifier.', hostname: 'Le nom de l\'équipement.', interface: 'Choisit l\'interface à régler.', shutdown: 'Éteint l\'interface.', description: 'Un commentaire, pour les humains.', copy: 'Copie d\'un endroit à l\'autre.', 'running-config': 'La configuration en service, en mémoire vive.', 'startup-config': 'Celle qui sera relue au démarrage.', write: 'L\'ancienne forme de la sauvegarde.', memory: 'La mémoire qui survit à une coupure.', erase: 'Efface.', reload: 'Redémarre l\'équipement.',
    ip: 'Tout ce qui touche à IPv4.', ipv6: 'Tout ce qui touche à IPv6.', address: 'Une adresse pour cette interface.', brief: 'En version courte : une ligne par interface.', interfaces: 'L\'état détaillé des interfaces.', version: 'La version.', clock: 'L\'horloge interne.', mac: 'Les adresses des cartes réseau.', 'address-table': 'La table qui associe adresse MAC et port.', dynamic: 'Seulement les adresses apprises, pas celles écrites à la main.', count: 'Le total, sans le détail.', clear: 'Vide un compteur ou une table.', status: 'L\'état, en une ligne.',
    vlan: 'Un réseau virtuel, désigné par son numéro.', name: 'Un nom, pour s\'y retrouver.', switchport: 'Règle le port comme un port de commutateur.', mode: 'Le mode de fonctionnement.', access: 'Un seul VLAN, sans étiquette.', trunk: 'Plusieurs VLAN, avec étiquettes.', allowed: 'Les VLAN qui ont le droit de passer.', native: 'Le VLAN qui voyage sans étiquette.', add: 'Ajoute à la liste au lieu de la remplacer.', encapsulation: 'La façon de marquer les trames.', dot1q: 'La norme 802.1Q : quatre octets ajoutés à la trame.',
    'spanning-tree': 'Le protocole qui évite les boucles.', root: 'Le commutateur de référence.', primary: 'Calcule une priorité assez basse pour gagner.', priority: 'La valeur qui départage. Pour Spanning Tree, la plus petite gagne ; pour HSRP, la plus grande.', 'rapid-pvst': 'La version rapide, avec un calcul par VLAN.', summary: 'En résumé.', portfast: 'Transmet dès le branchement, sans attendre.', bpduguard: 'Coupe le port s\'il reçoit un message de Spanning Tree.', default: 'Sur tous les ports concernés d\'un coup.',
    'channel-group': 'Range ces ports dans un groupe.', active: 'Propose le groupe à l\'autre côté, avec LACP.', passive: 'Attend que l\'autre côté propose.', on: 'Force le groupe, sans négocier.', etherchannel: 'Les groupes de liens.', range: 'Plusieurs à la fois.',
    route: 'Les routes : comment atteindre un réseau.', static: 'Écrites à la main.', connected: 'Branchées sur ce routeur.', ospf: 'Le protocole OSPF.', rip: 'Le protocole RIP.', router: 'Ouvre la configuration d\'un protocole de routage.', network: 'Le réseau concerné.', 'auto-summary': 'L\'arrondi automatique des réseaux.', protocols: 'Les protocoles de routage en service.', 'router-id': 'Le nom du routeur dans OSPF.', area: 'L\'aire OSPF.', 'passive-interface': 'Annonce le réseau, mais n\'y parle pas OSPF.', neighbor: 'Les routeurs voisins.', neighbors: 'Les équipements voisins.', database: 'La base des annonces reçues.', debug: 'Affiche les événements en direct. À couper vite.', undebug: 'Coupe les messages de mise au point.', all: 'Tous.', adj: 'Les étapes de la relation entre voisins.', detail: 'Avec toutes les informations.',
    ping: 'Envoie cinq messages et attend les réponses.', traceroute: 'Révèle chaque routeur du chemin.', size: 'La taille du paquet, en-tête compris.', 'df-bit': 'Interdit de découper le paquet.', source: 'L\'adresse de départ.',
    dhcp: 'La distribution automatique des adresses.', 'excluded-address': 'Des adresses à ne jamais prêter.', pool: 'Une réserve d\'adresses.', 'default-router': 'La passerelle à donner aux postes.', 'dns-server': 'Le serveur de noms à donner aux postes.', lease: 'La durée du prêt, en jours.', binding: 'Qui a reçu quoi.', 'helper-address': 'Le serveur à qui transmettre les demandes.', snooping: 'La surveillance des messages DHCP.', trust: 'Fait confiance à ce port.',
    nat: 'La traduction d\'adresses.', inside: 'Le côté des adresses privées.', outside: 'Le côté d\'Internet.', list: 'L\'ACL qui dit quoi traduire.', overload: 'Une seule adresse pour tous, avec des ports différents.', translations: 'Les correspondances en cours.', translation: 'Les correspondances en cours.',
    'access-list': 'Une règle de filtrage, dans la liste de ce numéro.', 'access-lists': 'Les listes de filtrage et leurs compteurs.', 'access-group': 'Pose une ACL sur l\'interface.', extended: 'Étendue : source, destination, protocole et port.', permit: 'Laisse passer.', deny: 'Refuse.', host: 'Une seule machine.', any: 'N\'importe quelle adresse.', tcp: 'Seulement TCP.', udp: 'Seulement UDP.', icmp: 'Seulement les pings et messages de contrôle.', log: 'Note chaque correspondance dans le journal.', in: 'Ce qui entre dans l\'équipement.', out: 'Ce qui en sort.', counters: 'Les compteurs.',
    line: 'Une porte d\'entrée dans l\'équipement.', console: 'La prise série, à l\'arrière.', vty: 'Les accès à distance.', password: 'Un mot de passe, écrit en clair.', secret: 'Un mot de passe, gardé sous forme d\'empreinte.', login: 'Demande le mot de passe à la connexion.', local: 'Avec les comptes créés sur l\'équipement.', banner: 'Un message affiché aux visiteurs.', motd: 'Avant la connexion.', username: 'Crée un compte.', transport: 'Les protocoles acceptés.', input: 'Pour entrer.', ssh: 'L\'accès distant chiffré.', none: 'Aucun.', 'domain-name': 'Le domaine, qui complète le nom.', crypto: 'Le chiffrement.', key: 'Une clé.', generate: 'La fabrique.', rsa: 'De type RSA.', modulus: 'La taille de la clé, en bits.',
    'port-security': 'Limite les machines admises sur ce port.', maximum: 'Combien d\'adresses MAC au plus.', 'mac-address': 'Les adresses admises.', sticky: 'Retient celle qui est branchée.', violation: 'Que faire d\'une machine inconnue.', restrict: 'Jette ses trames et le note.', cdp: 'Le protocole de découverte de Cisco.', lldp: 'Le même, en version standard.',
    standby: 'Le groupe HSRP : une passerelle pour deux routeurs.', preempt: 'Le droit de reprendre la place.', ntp: 'Le protocole de l\'heure.', server: 'Le serveur à interroger.', logging: 'Le journal.', trap: 'Le niveau à partir duquel envoyer.', warnings: 'Niveau 4 et plus grave.', informational: 'Niveau 6 et plus grave.', critical: 'Niveau 2 et plus grave.', service: 'Un réglage général.', timestamps: 'La date sur chaque message.', datetime: 'Avec la date et l\'heure.', msec: 'À la milliseconde.', 'snmp-server': 'La supervision par SNMP.', community: 'La clé à présenter.', ro: 'Lecture seule.', rw: 'Lecture et écriture.', 'unicast-routing': 'Le routage IPv6, éteint au départ.',
    'default-gateway': 'La sortie du commutateur, pour lui-même.', vtp: 'Le partage des VLAN entre commutateurs.', transparent: 'Ne suit personne et n\'impose rien.', client: 'Suit la liste des autres.', domain: 'Le nom du domaine.', arp: 'Les messages qui relient adresse IP et adresse MAC.', inspection: 'Le contrôle de ces messages.', mtu: 'Le plus gros paquet accepté, en octets.', 'adjust-mss': 'Réduit la taille annoncée à l\'ouverture d\'une connexion TCP.', include: 'Garde les lignes qui contiennent ce texte.', section: 'Garde les sections qui contiennent ce texte.', '?': 'Demande de l\'aide.', mask: ''
  };
  const PAIR = { tcp: '`tcp` : la suite règle TCP.' };
  const PORTS = { 80: 'le web', 443: 'le web chiffré', 22: 'SSH', 23: 'Telnet', 53: 'le DNS' };
  function valueOf(w, prev, all, i) {
    const cmd = all.join(' ');
    if (/^\d+\.\d+\.\d+\.\d+$/.test(w)) {
      if (w === '0.0.0.0') return prev === '0.0.0.0' ? 'Un masque vide : n\'importe quelle adresse convient.' : 'N\'importe quel réseau.';
      if (/^255\./.test(w)) return `Le masque : /${N.lenOf(w) || w}. Les 255 désignent la partie réseau.`.replace(/\/255.*?\./, 'il doit être continu.');
      if (/^0\.0/.test(w)) return 'Le masque inverse : 0, le nombre doit être le même ; 255, il est libre.';
      if (prev === 'host') return 'L\'adresse de cette machine.';
      if (prev === 'network' || /^(route|range)$/.test(prev) || /0$/.test(w)) return 'Le réseau.';
      if (/\bip route\b/.test(cmd) && i > 2) return 'Le prochain routeur, celui à qui donner le paquet.';
      return 'L\'adresse.';
    }
    if (N.isSix(w) || /::/.test(w)) return w === '::/0' ? 'Toutes les adresses IPv6 : la route par défaut.' : w.includes('/') ? 'L\'adresse IPv6, puis la taille du préfixe.' : 'Le prochain routeur.';
    if (/^\d+$/.test(w)) {
      const T = { vlan: `Le VLAN ${w}.`, area: w === '0' ? 'L\'aire centrale.' : `L'aire ${w}.`, dot1q: `Le numéro de VLAN à écrire sur les trames : ${w}.`, eq: `Le port ${w}${PORTS[w] ? ' : ' + PORTS[w] : ''}.`, priority: 'La valeur choisie.', modulus: `${w} bits.`, 'access-list': Number(w) < 100 ? 'De 1 à 99 : une liste standard.' : 'De 100 à 199 : une liste étendue.', 'access-group': 'Le numéro de l\'ACL.', 'channel-group': 'Le numéro du groupe.', standby: 'Le numéro du groupe.', ospf: 'Le numéro du processus, propre à ce routeur.', list: 'L\'ACL numéro ' + w + '.', maximum: 'Le nombre d\'adresses.', mtu: 'En octets.', size: 'En octets.', 'adjust-mss': 'En octets de données.', lease: 'En jours.', version: `La version ${w}.`, vty: 'La première ligne.', console: 'La seule prise console.', '0': 'La dernière ligne.' };
      if (T[prev]) return T[prev];
      if (/ip route/.test(cmd)) return 'La distance administrative : plus elle est grande, moins la route est prioritaire.';
      return prev === 'no' || i === 0 ? 'Le numéro de la règle.' : 'La valeur.';
    }
    if (/^\d+(,\d+)+$/.test(w)) return 'Les VLAN concernés.';
    if (/^\d+\/|^[a-z-]*\d+\/\d|^(tunnel|port-channel|loopback|vlan)\d/i.test(w) || N.readIf(w)) { const n = N.readIf(w); return n && n.includes('.') ? 'Une sous-interface : la partie après le point est au choix, souvent le numéro du VLAN.' : 'L\'interface : son type, puis son emplacement.'; }
    return { hostname: 'Le nouveau nom.', secret: 'Le mot de passe.', password: 'Le mot de passe.', name: 'Le nom choisi.', description: 'Le texte.', username: 'Le nom du compte.', pool: 'Le nom de la réserve.', extended: 'Le nom de la liste.', 'access-group': 'Le nom de l\'ACL.', community: 'La clé, à garder secrète.', 'domain-name': 'Le nom de domaine.', domain: 'Le nom du domaine.', list: 'Le nom de l\'ACL.', include: 'Le texte cherché, majuscules comprises.', section: 'Le texte cherché.', 'access-lists': 'Seulement cette liste.' }[prev] || '';
  }
  const full = w => { const c = Object.keys(H).filter(k => k.startsWith(w.toLowerCase())); return H[w] ? w : c.length === 1 ? c[0] : w; };
  // Retirer un morceau : ce qu'on y perd, joué sur l'état d'avant
  function dropFor(cmd, text, ctx) {
    if (ctx.free) return undefined;
    const less = cmd.replace(text === cmd.split(' ')[0] ? text + ' ' : ' ' + text, '');
    if (less === cmd) return undefined;
    const r = outcome(less, ctx.before);
    return r.sure && r.act.k && r.act.k !== 'unsure' && (change(r.state, ctx.after) || r.out !== ctx.out.join('\n')) ? { cmd: less, before: ctx.before, after: r.state, out: lines(r.out) } : undefined;
  }
  function words(cmd, ctx) {
    const out = [], push = (text, help, drop, short) => { const w = { text }; if (help) w.help = help; if (short) w.short = short; const d = drop && dropFor(cmd, text, ctx); if (d) w.drop = d; out.push(w); };
    let raw = cmd.split(' ');
    if (raw[0] === '(geste)') { push(raw[0], 'Pas une commande : ta main sur un câble.'); if (raw[2] === 'prétend') { push(raw.slice(1).join(' '), 'Cette machine annonce à ses voisins une adresse qui n\'est pas la sienne.'); return out; } raw.slice(1).forEach((w, i) => push(w, i === 0 ? { débrancher: 'Retire le câble.', rebrancher: 'Remet le câble.', brancher: 'Branche une machine.' }[w] : i === 1 ? 'L\'équipement concerné.' : '')); return out; }
    const at = /^(\w+)([>#])$/.exec(raw[0]);
    if (at) {
      const pc = at[2] === '>'; push(raw[0], pc ? `Tapé sur le poste ${at[1]}, et non sur l'équipement.` : `Tapé sur ${at[1]}, dans une autre session.`); raw = raw.slice(1);
      if (pc) { raw.forEach((w, i) => push(w, { ping: 'Envoie de petits messages et attend les réponses.', ssh: 'Ouvre une session chiffrée, sur le port 22.', telnet: 'Ouvre une session en clair, sur le port 23.', curl: 'Demande une page web.', ipconfig: 'La configuration réseau du poste.', '/renew': 'Demande une nouvelle adresse au serveur DHCP.', }[w] || (i ? /^https/.test(w) ? 'La page demandée, en chiffré : port 443.' : /^http/.test(w) ? 'La page demandée, en clair : port 80.' : /@/.test(w) ? 'Le compte, puis la machine.' : 'L\'adresse visée.' : ''))); return out; }
    }
    if (raw[0] === 'banner') { push('banner motd', H.banner); push(raw.slice(2).join(' '), 'Le message, entre deux caractères identiques choisis par toi. Ici, `#`.'); return out; }
    if (raw[0] === 'description') { push('description', H.description); push(raw.slice(1).join(' '), 'Le texte.'); return out; }
    for (let i = 0; i < raw.length; i++) {
      const w = raw[i], k = full(w), prev = i ? full(raw[i - 1]) : '';
      if (w === '|') { const f = full(raw[i + 1]) === 'i' || /^i/.test(raw[i + 1]) ? 'include' : full(raw[i + 1]); push(raw.slice(i).join(' '), `${H[f] || 'Filtre la sortie.'} Texte cherché : \`${raw.slice(i + 2).join(' ')}\`.${/\|/.test(raw[i + 2] || '') ? ' La barre veut dire « ou ».' : ''}`, true, '| ' + f); break; }
      if (raw[i + 1] === '-' && raw[i + 2]) { push(`${w} - ${raw[i + 2]}`, 'Du premier au dernier port, espaces compris autour du tiret.'); i += 2; continue; }
      if (w === 'eq' && raw[i + 1]) { const p = raw[++i]; push('eq ' + p, `Seulement le port de destination ${p}${PORTS[p] ? ' : ' + PORTS[p] : ''}.`, true); continue; }
      if (/^(host)$/.test(w) && raw[i + 1]) { push('host ' + raw[++i], 'Une seule machine : la même chose que le masque inverse `0.0.0.0`.'); continue; }
      if (w === '?' ) { push(w, 'L\'aide : les suites possibles à cet endroit.'); continue; }
      if (/\?$/.test(w)) { push(w, 'Collé au mot, `?` liste les commandes qui commencent ainsi.'); continue; }
      const known = Object.hasOwn(H, k) && H[k] && !/^(hostname|secret|password|name|username|pool|community|domain|domain-name|extended)$/.test(prev) ? H[k] : '';
      push(w, known && k !== 'ip' && prev === 'encapsulation' ? H.dot1q : prev === 'violation' && w === 'shutdown' ? 'Coupe le port.' : prev === 'include' ? valueOf(w, prev, raw, i) : prev === 'transport' ? H.input : known || PAIR[w] || valueOf(w, prev, raw, i), /^(do|log|df-bit|overload|sticky|no|local|brief)$/.test(w) || /^\d+$/.test(w) && /ip route .* \d+$/.test(cmd) && i === raw.length - 1);
    }
    return out;
  }

  // --- Les fiches ---
  const JOB = { router: 'Il relie des réseaux différents : une interface dans chacun.', switch: 'Il relie les machines d\'un même réseau, en lisant les adresses MAC.', pc: 'Un poste de travail.', srv: 'Un serveur.', net: 'Tout ce qui est au-delà de ton opérateur.' };
  const EXTRA = { PIRATE: 'Une machine que personne n\'attend. Elle n\'est pas branchée au départ.', FAUX: 'Il répond aux demandes d\'adresse à la place du vrai serveur.', PETIT: 'Un petit commutateur apporté de la maison. Personne ne l\'a déclaré.', ADMIN: 'Le poste de la personne qui administre le réseau.', NTP: 'Il donne l\'heure exacte.', LOGS: 'Il garde les journaux de tout le réseau.', SUP: 'Il interroge les équipements et trace des courbes.', DHCP: 'Il distribue les adresses.', WEB: 'Il sert un site web.', DNS: 'Il traduit les noms en adresses.' };
  const PN = {
    mode: ['Ce qui est possible sur cette marche', 'Quelques exemples de commandes acceptées dans le mode où tu es.', '?'], conf: ['La configuration en service', 'Les lignes qui comptent dans cette leçon. Celles qui ne changent jamais ne sont pas répétées ici.', 'show running-config'], run: ['running-config', 'La configuration appliquée en ce moment, en mémoire vive. Une coupure l\'efface.', 'show running-config'], start: ['startup-config', 'La copie gardée en mémoire flash, relue à chaque démarrage.', 'show startup-config'],
    brief: ['Les interfaces', 'Leur adresse, et si elles fonctionnent.', 'show ip interface brief'], mac: ['La table des adresses MAC', 'Apprise en écoutant : l\'adresse de départ de chaque trame, et le port d\'arrivée. Une ligne muette pendant 5 minutes s\'efface.', 'show mac address-table'], vlan: ['Les VLAN du commutateur', 'Leur numéro, leur nom, et les ports d\'accès qui en font partie.', 'show vlan brief'], stp: ['Spanning Tree, vu d\'ici', 'Le rôle de chaque port pour aller vers la racine.', 'show spanning-tree'],
    routes: ['La table de routage', 'Une ligne par réseau connu. La lettre dit d\'où vient l\'information, et la plus précise l\'emporte.', 'show ip route'], routes6: ['Les routes IPv6', 'Une table à part, avec les mêmes règles.', 'show ipv6 route'], nbr: ['Les voisins OSPF', 'Les routeurs avec qui celui-ci partage sa carte du réseau.', 'show ip ospf neighbor'], leases: ['Les adresses prêtées', 'Qui a reçu quelle adresse, et pour combien de temps.', 'show ip dhcp binding'],
    nat: ['Les traductions', 'La mémoire du routeur : sans elle, il ne saurait pas à qui rendre les réponses.', 'show ip nat translations'], acl: ['Les règles de filtrage', 'Lues de haut en bas. La première qui correspond décide, et tout le reste est refusé.', 'show access-lists'], secure: ['Le verrou du port', 'Les adresses MAC admises, et ce qui s\'est passé.', 'show port-security interface fastethernet0/1'], cdp: ['Les voisins', 'Les équipements directement reliés, avec le port de chaque bout.', 'show cdp neighbors'],
    hsrp: ['Le groupe HSRP', 'Les deux routeurs, leur priorité, et celui qui porte l\'adresse virtuelle.', 'show standby brief'], log: ['Le journal', 'Les derniers messages de l\'équipement.', 'show logging'], vtp: ['VTP', 'Le domaine, le rôle, la révision, et la liste des VLAN.', 'show vtp status'], bind: ['La table du snooping', 'Ce que le commutateur a noté en lisant les échanges DHCP.', 'show ip dhcp snooping binding'], lsa: ['La base OSPF', 'Les annonces reçues, par aire et par type.', 'show ip ospf database']
  };
  const PLACE = CiscoFilms.PLACE, STEPS = { user: 'Un accès limité : quelques lectures, et le ping. Rien ne peut être modifié.', exec: 'Toutes les lectures, les sauvegardes, les redémarrages.', conf: 'La configuration générale de l\'équipement. Chaque ligne validée s\'applique aussitôt.' };
  function info(id, film, end) {
    const S = film.world, A = film.after || S.after, [k, ...r] = id.replace(/#$/, '').split(':'), n = r.join(':'), acts = [], me = A.con.d;
    const add = (label, cmd) => { if (!end || acts.length > 1) return; const c = adapt(cmd, A); if (worth(c, A)) acts.push({ label, cmd: c }); };
    const at = (d, cmd) => (d === me ? cmd : '');
    if (k === 'd') {
      const D = A.devs[n], ip = D.ip ? N.bare(D.ip) : '', wire = A.wires.find(w => w[0] === n || w[2] === n);
      if ((D.k === 'pc' || D.k === 'srv') && D.k === 'pc') { const T = { srv: Object.values(A.devs).find(x => x.k === 'srv' && x.ip) }; if (T.srv && ip) add(`Joindre ${T.srv.n}`, `${n}> ping ${N.bare(T.srv.ip)}`); if (D.gw && ip) add('Joindre sa passerelle', `${n}> ping ${D.gw}`); if (!ip && wire) add('Demander une adresse', `${n}> ipconfig /renew`); }
      if (D.k === 'srv' && ip && !/switch/.test(A.devs[me].k)) add('Le joindre d\'ici', `ping ${ip}`);
      if (D.k === 'router' && n !== me) add('Lire sa table', `${n}# show ip route`);
      if (D.k === 'switch' && n !== me) add('Lire sa table MAC', `${n}# show mac address-table`);
      const text = `${EXTRA[n] || JOB[D.k]}${ip ? ` Adresse ${ip}${D.gw ? `, passerelle ${D.gw}` : ''}.` : D.k === 'pc' && !D.v6 ? ' Il n\'a pas d\'adresse.' : ''}${n === me ? ' Ton terminal est branché ici.' : ''}${!wire && Object.keys(A.devs).length > 1 ? ' Aucun câble pour l\'instant.' : ''}`;
      return { title: D.n, text, code: { router: 'show ip interface brief', switch: 'show interfaces status', pc: 'ipconfig' }[D.k] || '', tries: acts };
    }
    if (k === 'if') {
      const [d, ...m] = n.split('/'), p = m.join('/'), i = A.devs[d].ifs[p];
      if (!i) return { title: p, text: 'Cette interface n\'existe plus.', code: 'show ip interface brief' };
      const far = N.farOf(A, d, p), st = N.statusOf(A, d, p), blocked = S.has(`bk:${d}/${p}`), w = A.wires.find(z => z[0] === d && z[1] === p || z[2] === d && z[3] === p);
      if (w && W.physical(p) && A.devs[d].k !== 'net') add(w[4] ? 'Rebrancher le câble' : 'Débrancher le câble', `(geste) ${w[4] ? 'rebrancher' : 'débrancher'} ${d} ${p}`);
      if (d === me) add('Lire son état', `show interfaces ${N.long(p)}`);
      const kind = /^Vl/.test(p) ? 'Une interface virtuelle, posée dans un VLAN.' : /^Po/.test(p) ? 'Plusieurs câbles vus comme un seul lien.' : /^Lo/.test(p) ? 'Une interface logicielle, toujours allumée.' : /^Tu/.test(p) ? 'L\'entrée du tunnel.' : p.includes('.') ? `Une tranche de \`${p.split('.')[0]}\`, pour le VLAN ${i.vid || 'à choisir'}.` : far ? `Reliée à ${A.devs[far.d].n}.` : w && w[4] ? 'Son câble est débranché.' : 'Aucun câble.';
      const state = i.err ? 'Coupée par une protection.' : blocked ? 'En réserve : Spanning Tree la bloque pour éviter une boucle.' : st === 'up' ? 'Elle fonctionne.' : st === 'down' ? 'Allumée, mais sans lien.' : 'Éteinte par la configuration.';
      const sw = A.devs[d].k === 'switch' && !/^Vl/.test(p) ? N.isTrunk(A, d, p) ? ' Port trunk.' : ` VLAN ${N.accessOf(N.conf(A.devs[d], p))}.` : '';
      return { title: `${A.devs[d].n}, ${N.long(p)}`, text: `${kind} ${state}${i.ip ? ` Adresse ${i.ip}.` : ''}${sw}`, code: `show interfaces ${N.long(p)}`, tries: acts };
    }
    if (k === 'pn') { const [d, kind] = n.split('/'), T = PN[kind]; add('Lire en entier', kind === 'mode' ? 'show ?' : (d === me ? '' : d + '# ') + T[2]); return { title: `${A.devs[d].n} : ${T[0]}`, text: T[1], code: T[2], tries: acts }; }
    if (k === 'st') { const s = W.stepsOf(A), i = Number(n), m = i < 3 ? ['user', 'exec', 'conf'][i] : (s[3] || S.steps3.map(x => [x.m])[0] || ['if'])[0]; if (i === 2 && A.con.m === 'exec') add('Y monter', 'configure terminal'); if (i === 1 && !low(A)) add('Y revenir', 'end'); return { title: PLACE[m][0].toUpperCase() + PLACE[m].slice(1), text: STEPS[m] || 'Un sous-mode : les commandes ne règlent que l\'objet choisi. `exit` pour en sortir.', code: { user: 'enable', exec: 'configure terminal', conf: 'exit' }[m] || 'exit', tries: acts }; }
    if (k === 'fence') { const [d, ...m] = n.split('/'), w = m.pop(), p = m.join('/'), a = (A.devs[d].ifs[p] || {})[w]; if (a && d === me) add('Voir les compteurs', 'show access-lists'); return { title: a ? `ACL ${a}` : 'Un filtre retiré', text: `Une vitre sur \`${p}\`, pour ce qui ${w === 'in' ? 'entre' : 'sort'}. Chaque paquet y est comparé aux règles.`, code: 'show access-lists', tries: acts }; }
    if (k === 'po') return { title: n.split('/').slice(1).join('/'), text: 'Les câbles du groupe forment un seul lien. Chaque conversation suit toujours le même câble : les paquets restent dans l\'ordre.', code: 'show etherchannel summary' };
    return {
      cli: { title: 'Ton ordinateur', text: 'Il est branché au port console. Il n\'affiche que du texte : les commandes sont lues et exécutées par l\'équipement.', code: at(me, A.con.m === 'user' ? 'enable' : 'show version') },
      stairs: { title: 'Toi, dans l\'IOS', text: `Tu es dans le ${PLACE[A.con.m]}. L'invite le dit : \`${Sim.prompt(A)}\`.`, code: low(A) ? 'configure terminal' : 'end' },
      vip: { title: 'La passerelle virtuelle', text: 'Une adresse IP et une adresse MAC que les deux routeurs se partagent. Un seul y répond à la fois.', code: 'show standby brief' },
      adj: { title: 'Une relation OSPF', text: 'Les deux routeurs se saluent toutes les 10 secondes, et gardent la même carte du réseau.', code: 'show ip ospf neighbor' },
      tun: { title: 'Le tunnel', text: 'R1 et R2 se voient comme voisins directs. Chaque paquet voyage dans une enveloppe, à travers Internet. Sans chiffrement.', code: 'show interfaces tunnel0' },
      arch: { title: 'La MTU annoncée', text: 'Ce que R1 croit pouvoir envoyer dans le tunnel. Si elle dépasse ce que le chemin accepte, les gros paquets se perdent.', code: 'show interfaces tunnel0' },
      path: { title: 'Ce qui passe vraiment', text: `Un lien au milieu du chemin n'accepte que ${S.path} octets, une fois l'enveloppe déduite. Personne ne l'annonce.`, code: 'ping 172.16.0.10 size 1400 df-bit' },
      dbg: { title: 'La mise au point', text: 'Chaque événement OSPF est écrit à l\'écran. À couper avec `undebug all`.', code: 'undebug all' },
      bd: { title: 'Un rappel', text: 'Ce tableau résume ce qui vient d\'être dit. Il n\'est pas dans l\'équipement.', code: '' }
    }[id] || null;
  }

  // La place des objets dépend de la commande : chaque film a son propre plan
  let geo = null;
  const decor = {
    film: ctx => { const f = CiscoFilms.film(ctx, L); geo = f.geo; return f; }, draw: W.draw, view: W.view, spot: id => geo.spot(id), info, words, tries, simulate,
    prompt: ctx => (ctx.cmd && isElse(ctx.cmd) ? '' : Sim.prompt(ctx.before))
  };
  const player = root && Scene3d.createPlayer(root, decor, hooks);

  // Le contexte d'une étape. waiting : la commande n'est pas encore tapée
  function context(i, waiting) {
    const s = lesson.steps[i], before = beforeOf(i);
    if (waiting) return { i, cmd: null, out: [], before, after: before, idle: true, waiting: true };
    return { i, cmd: s.cmd || null, out: s.out || [], before, after: s.state, idle: !s.cmd };
  }

  return {
    live: true, decor, context, player,
    prompt: i => Sim.prompt(beforeOf(i)),
    // L'IOS accepte toute abréviation qui ne désigne qu'une commande : la page aussi
    accepts(i, typed) { const S = beforeOf(i), a = Sim.canon(S, typed), b = Sim.canon(S, lesson.steps[i].cmd); return !!a && a === b; },
    // Une commande refusée par l'IOS : son vrai message
    refusal(i, typed) { const r = outcome(typed, beforeOf(i)); return r.sure && r.act.k === 'err' ? lines(r.out).filter(l => /^%/.test(l)).pop() || '' : ''; },
    // mode : 'wait' (commande à taper), 'play' (joue le film), 'end' (étape déjà vue)
    step(i, mode, typed) { player.show({ ...context(i, mode === 'wait'), shown: typed }, mode === 'play' && !sceneMotionOff() ? 'play' : 'end'); },
    stop() { if (player) player.stop(); }
  };
}
