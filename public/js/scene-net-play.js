// ==========================================================================
// DEVARENA - SCÈNE VIVANTE RÉSEAU : CE QUE L'APPRENANT PEUT TOUCHER
// Fiches des objets, explication des morceaux de la commande, essais libres.
// Les essais sont joués par le petit réseau de la page (scene-net-sim.js) sur une copie de l'état :
// la leçon ne bouge pas, et rien ne sort du navigateur. Un essai qu'il ne sait pas calculer n'est jamais proposé.
// Dépend de scene3d.js, scene-net-sim.js, scene-net.js et scene-net-films.js.
// ==========================================================================

function createNetScene(root, lesson, hooks = {}) {
  const Sim = NetSim, L = NetWorld.plan(lesson);
  const beforeOf = i => (i > 0 ? lesson.steps[i - 1].state : lesson.steps[0].state.was || lesson.steps[0].state);

  // --- Essais libres ---
  function simulate(cmd, state) {
    const r = Sim.run(cmd, state);
    return { after: r.state, out: r.out, sure: r.sure, code: r.code };
  }
  const IN = h => `ip netns exec ${h} `, WEB = 'curl -s -m 3 -o /dev/null -w "%{http_code}\\n" http://10.0.2.2:8080/', LOC = 'curl -s -o /dev/null -w "%{http_code}\\n" -m 2 http://127.0.0.1:8080/';
  const PRIV = (...a) => `python3 -c "import ipaddress as i; [print(a, i.ip_address(a).is_private) for a in [${a.map(x => `'${x}'`).join(',')}]]"`;
  const HEX = a => `python3 -c "import ipaddress as i; a=i.ip_address('${a}'); print(a.compressed); print(a.exploded)"`;
  // Par leçon : [libellé, commande]
  const TRIES = {
    1: [['Joindre la passerelle', 'ping -c 1 172.17.0.1'], ['Joindre Internet', 'ping -c 1 1.1.1.1'], ['Un voisin absent', 'ping -c 1 172.17.0.9'], ['Quel chemin vers 1.1.1.1 ?', 'ip route get 1.1.1.1'], ['Les cartes', 'ip -br link']],
    2: [['La table de routage', 'ip route'], ['Joindre la passerelle', 'ping -c 1 172.17.0.1'], ['Seulement eth0', 'ip -br address show eth0'], ['Quel chemin ?', 'ip route get 104.20.23.154']],
    3: [['Une autre adresse', 'ipcalc 10.0.0.1'], ['255 en binaire', 'python3 -c "print(format(255, \'08b\'))"'], ['10 en binaire', 'python3 -c "print(format(10, \'08b\'))"'], ['Lire 00001010', 'python3 -c "print(int(\'00001010\', 2))"'], ['Tous les bits levés', 'ipcalc 255.255.255.255']],
    4: [['Un /28', 'ipcalc 192.168.1.10/28'], ['Un /8', 'ipcalc 10.20.30.40/8'], ['Un /20', 'ipcalc 172.16.5.4/20'], ['.10 avec un /25', 'ipcalc 192.168.1.10/25'], ['Un /26', 'ipcalc 192.168.1.200/26']],
    5: [['Couper en deux', 'sipcalc 192.168.10.0/24 -s 25'], ['Couper en huit', 'sipcalc 192.168.10.0/24 -s 27'], ['Où est .200 ?', 'ipcalc 192.168.10.200/26'], ['.130 avec un /27', 'ipcalc 192.168.10.130/27'], ['Couper en seize', 'sipcalc 192.168.10.0/24 -s 28']],
    6: [['172.31 et 172.32', PRIV('172.31.0.1', '172.32.0.1')], ['L\'adresse d\'une box', PRIV('192.168.1.1')], ['Deux adresses connues', PRIV('1.1.1.1', '10.0.0.1')]],
    7: [['La passerelle', 'ping -c 2 172.17.0.1'], ['Par son nom', 'ping -c 1 localhost'], ['Un voisin absent', 'ping -c 1 -W 1 172.17.0.9'], ['Cinq essais', 'ping -c 5 1.1.1.1']],
    8: [['Tracer vers la passerelle', 'traceroute -n 172.17.0.1'], ['S\'arrêter à 2 sauts', 'traceroute -n -m 2 1.1.1.1'], ['Vers 8.8.8.8 ?', 'ip route get 8.8.8.8'], ['Vers moi-même ?', 'ip route get 127.0.0.1']],
    9: [['Ping du routeur', IN('a') + 'ping -c 1 10.0.1.1'], ['Ping de b', IN('a') + 'ping -c 1 10.0.2.2'], ['Et le routeur, qui connaît-il ?', 'ip -n r neigh'], ['Relire la table', 'ip -n a neigh']],
    10: [['Éteindre la carte', 'ip link set dum0 down'], ['La rallumer', 'ip link set dum0 up'], ['Une seconde adresse', 'ip address add 10.99.0.2/24 dev dum0'], ['Se joindre soi-même', 'ping -c 1 10.99.0.1'], ['Une carte qui n\'existe pas', 'ip link set dum1 up'], ['Toutes les cartes', 'ip -br address']],
    11: [['De a vers b', IN('a') + 'ping -c 1 10.0.2.2'], ['De b vers a', IN('b') + 'ping -c 1 10.0.1.2'], ['Couper le transfert', IN('r') + 'sysctl -w net.ipv4.ip_forward=0'], ['Retirer la route de b', 'ip -n b route del default'], ['La table de a', 'ip -n a route']],
    12: [['Frapper au 9000', 'nc -z -v 127.0.0.1 9000'], ['Frapper au 22', 'nc -z -v 127.0.0.1 22'], ['Revoir la liste', 'ss -tln'], ['Frapper au 8000', 'nc -z -v 127.0.0.1 8000']],
    13: [['TCP vers un port fermé', 'echo "allo" | nc -N 127.0.0.1 9999'], ['Un autre message en UDP', 'echo "encore" | nc -u -w 1 127.0.0.1 9001'], ['Un autre message en TCP', 'echo "encore" | nc -N 127.0.0.1 9000'], ['Relire udp.txt', 'cat /tmp/udp.txt']],
    14: [['Son adresse IPv6', 'dig +short example.com AAAA'], ['Le courrier de gmail.com', 'dig +short gmail.com MX'], ['Un nom inventé', 'dig +short appli.test'], ['Internet répond-il ?', 'ping -c 1 1.1.1.1']],
    15: [['L\'adresse IPv4', 'dig +short example.com A'], ['Demander à 1.1.1.1', 'dig @1.1.1.1 +short gmail.com MX'], ['Avec la durée de vie', 'dig example.com NS +noall +answer'], ['Un nom inventé', 'dig +short appli.test']],
    16: [['Mon adresse', 'ip -br address show eth0'], ['Les cartes', 'ip -br link'], ['Les deux ports', 'grep -E "^bootp" /etc/services']],
    17: [['Le code de l\'accueil', LOC], ['Un port sans serveur', 'curl -s http://127.0.0.1:8081/'], ['Le port est-il ouvert ?', 'nc -z -v 127.0.0.1 8080'], ['Une page absente', 'curl -s -o /dev/null -w "%{http_code}\\n" http://127.0.0.1:8080/rien']],
    18: [['Le port 443 est-il ouvert ?', 'nc -z -v 104.20.23.154 443'], ['Quel chemin ?', 'ip route get 104.20.23.154']],
    19: [['Le port 22 est-il ouvert ?', 'nc -z -v 127.0.0.1 22'], ['Quels ports écoutent ?', 'ss -tln'], ['Les fichiers', 'ls /tmp/id_demo*']],
    20: [['Un ping de a', IN('a') + 'ping -c 1 10.0.2.2'], ['Activer le NAT', IN('r') + 'iptables -t nat -A POSTROUTING -o rb -j MASQUERADE'], ['Retirer le NAT', IN('r') + 'iptables -t nat -D POSTROUTING -o rb -j MASQUERADE'], ['Un ping de b vers a', IN('b') + 'ping -c 1 10.0.1.2']],
    21: [['Un ping passe-t-il ?', IN('a') + 'ping -c 1 10.0.2.2'], ['Bloquer le 8080', IN('r') + 'iptables -A FORWARD -p tcp --dport 8080 -j DROP'], ['Bloquer le 22', IN('r') + 'iptables -A FORWARD -p tcp --dport 22 -j DROP'], ['Demander la page', IN('a') + WEB], ['Débloquer le 8080', IN('r') + 'iptables -D FORWARD -p tcp --dport 8080 -j DROP'], ['Depuis b lui-même', IN('b') + WEB]],
    22: [['Un ping sans capture', IN('a') + 'ping -c 1 10.0.2.2'], ['Écouter côté a', IN('a') + 'timeout 4 tcpdump -ni va -c 2 icmp & sleep 1; ' + IN('a') + 'ping -c 1 10.0.2.2 >/dev/null; wait'], ['Demander la page', IN('a') + WEB], ['Capturer pour rien', IN('b') + 'timeout 4 tcpdump -ni vb -c 2 icmp & sleep 1; ' + IN('a') + 'ping -c 1 10.0.1.1 >/dev/null; wait']],
    23: [['Le routeur répond-il ?', IN('a') + 'ping -c 1 10.0.1.1'], ['Et le serveur ?', IN('a') + 'ping -c 1 10.0.2.2'], ['Ajouter la passerelle', 'ip -n a route add default via 10.0.1.1'], ['Une mauvaise passerelle', 'ip -n a route add default via 10.0.2.1'], ['Demander la page', IN('a') + WEB]],
    24: [['Se joindre soi-même', 'ping -c 1 192.168.10.1'], ['Éteindre le VLAN', 'ip link set base0.10 down'], ['Un VLAN 20', 'ip link add link base0 name base0.20 type vlan id 20'], ['Toutes les cartes', 'ip -br address']],
    25: [['Par le tunnel', IN('a') + 'ping -c 1 172.31.0.2'], ['Sans le tunnel', IN('a') + 'ping -c 1 10.0.2.2'], ['Quel chemin ?', 'ip -n a route get 172.31.0.2'], ['Couper le tunnel', 'ip -n a link set tun0 down'], ['Depuis b', IN('b') + 'ping -c 1 172.31.0.1']],
    26: [['Raccourcir une autre', HEX('fe80:0000:0000:0000:0211:22ff:fe33:4455')], ['Deux suites de zéros', HEX('2001:0db8:0000:0001:0000:0000:0000:0001')], ['Un /48', 'python3 -c "import ipaddress as i; n=i.ip_network(\'2001:db8:abcd::/48\'); print(n.num_addresses)"'], ['Se joindre en IPv6', 'ping -6 -c 2 ::1']],
    27: [['Quel chemin vers 8.8.8.8 ?', 'ip -n a route get 8.8.8.8'], ['Remettre la passerelle', 'ip -n a route add default via 10.0.1.1'], ['Retirer la route de b', 'ip -n a route del 10.0.2.0/24'], ['Joindre b', IN('a') + 'ping -c 1 10.0.2.2'], ['Une passerelle trop loin', 'ip -n a route add 10.0.3.0/24 via 10.0.2.2']],
    28: [['Un nom inconnu', 'getent hosts inconnu.test'], ['Ajouter un autre nom', 'echo "10.0.0.9 base.test" >> /etc/hosts'], ['Le chercher', 'getent hosts base.test'], ['Un vrai nom, par le DNS', 'dig +short example.com A'], ['Relire le fichier', 'cat /etc/hosts']],
    29: [['1472 octets', 'ping -c 1 -s 1472 -M do 10.9.0.2'], ['1473 octets', 'ping -c 1 -s 1473 -M do 10.9.0.2'], ['100 octets', 'ping -c 1 -s 100 -M do 10.9.0.2'], ['MTU à 1500', 'ip link set va mtu 1500'], ['MTU à 1200', 'ip link set va mtu 1200']],
    30: [['Une autre adresse', 'curl -s http://127.0.0.1:8080/nouveau'], ['Un formulaire', 'curl -s -X POST -d "nom=bob" http://127.0.0.1:8080/api'], ['Attendre 5 secondes', 'curl -s -m 5 http://127.0.0.1:8080/lent'], ['Un mauvais jeton', 'curl -s -o /dev/null -w "%{http_code}\\n" -H "Authorization: Bearer faux" http://127.0.0.1:8080/prive'], ['Le corps du refus', 'curl -s http://127.0.0.1:8080/prive']],
    31: [['Un seul port', 'nmap -p 9000 127.0.0.1'], ['Deux ports fermés', 'nmap -p 21,25 127.0.0.1'], ['Avec nc', 'nc -z -v 127.0.0.1 8080'], ['Revoir la liste', 'ss -tln']],
    32: [['Demander la page', LOC], ['Frapper au 8080', 'nc -z -v 127.0.0.1 8080'], ['Bloquer le 8080', 'nft add rule inet filtre entree tcp dport 8080 counter drop'], ['Tout effacer', 'nft flush ruleset'], ['Relire les règles', 'nft list ruleset']],
    33: [['Un ping', 'ping -c 3 127.0.0.1'], ['300 ms de retard', 'tc qdisc add dev lo root netem delay 300ms'], ['Passer à 50 ms', 'tc qdisc change dev lo root netem delay 50ms'], ['Tout perdre', 'tc qdisc change dev lo root netem loss 100%'], ['Retirer la règle', 'tc qdisc del dev lo root']],
    34: [['De h2 vers h1', IN('h2') + 'ping -c 1 10.1.0.1'], ['Une adresse libre', IN('h1') + 'ping -c 1 10.1.0.9'], ['Débrancher h2', 'ip link set v2 down'], ['Rebrancher h2', 'ip link set v2 up'], ['De h1 vers h2', IN('h1') + 'ping -c 1 10.1.0.2']],
    35: [['Un poids pour r2', 'vtysh -c \'configure terminal\' -c \'router bgp 65001\' -c \'neighbor 192.0.2.2 weight 300\''], ['Remettre r3 à 0', 'vtysh -c \'configure terminal\' -c \'router bgp 65001\' -c \'neighbor 192.0.2.6 weight 0\''], ['Un poids pour r3', 'vtysh -c \'configure terminal\' -c \'router bgp 65001\' -c \'neighbor 192.0.2.6 weight 200\''], ['Relire la table', 'vtysh -c \'show ip bgp\'']],
    36: [['En bref', 'ip -6 -br address show eth0'], ['La carte en bref', 'ip -br link show eth0'], ['Demander des adresses temporaires', 'sysctl -w net.ipv6.conf.eth0.use_tempaddr=2']]
  };
  const change = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  // Un essai vaut d'être proposé s'il se calcule et s'il montre quelque chose
  function worth(cmd, state) {
    let r;
    try { r = Sim.run(cmd, state); } catch (e) { return false; }
    if (!r.sure || r.acts.some(a => /Cannot open network namespace/.test(a.err || ''))) return false;
    if (/h2|v2|10\.1\.0\.2/.test(cmd) && L.n === 34 && !Sim.host(state, 'h2') || /weight 0/.test(cmd) && !state.bgp.paths.some(p => p.weight) || / change | del dev lo/.test(cmd) && !(Sim.host(state, 'poste') || {}).q) return false;
    if (/File exists|No such process|Exclusivity|Bad rule|No such file/.test(r.out.join())) return false;
    if (/down$/.test(cmd) && !change({ ...r.state }, state)) return false;
    return r.out.length > 0 || change(r.state, state) || /getent|dig|curl/.test(cmd);
  }
  function tries(state, ctx) {
    if (ctx.idle && ctx.waiting) return [];
    const list = (TRIES[L.n] || []).filter(([, cmd]) => cmd !== ctx.cmd && worth(cmd, state) && (/ping|curl|nc |get|dig|nmap|trace|calc|python|show|list|-br|route$|neigh$|ss |cat|ls |grep/.test(cmd) || change(simulate(cmd, state).after, state) || Sim.run(cmd, state).acts.some(a => a.err))).map(([label, cmd]) => ({ label, cmd }));
    // On fait tourner la liste d'une étape à l'autre, pour ne pas proposer toujours les mêmes
    const k = list.length > 4 && !ctx.free ? ctx.i % list.length : 0;
    return [...list.slice(k), ...list.slice(0, k)].slice(0, 4);
  }

  // --- La commande, morceau par morceau ---
  const CMDS = {
    ip: 'Lit et règle le réseau de Linux : cartes, adresses, routes, voisins.', ping: 'Envoie un petit message et attend sa réponse.', traceroute: 'Révèle les routeurs sur le chemin.', curl: 'Envoie une requête HTTP et affiche la réponse.', nc: 'Netcat : ouvre une connexion brute vers un port.', ss: 'Liste les sockets : les ports en écoute et les connexions.', nmap: 'Teste quels ports d\'une machine sont ouverts.',
    dig: 'Interroge un serveur DNS.', getent: 'Demande au système, avec les mêmes règles que les programmes.', sysctl: 'Lit ou change un réglage du noyau.', iptables: 'Règle le pare-feu et la traduction d\'adresses du noyau.', nft: 'Règle le pare-feu moderne de Linux.', tc: 'Traffic control : règle la file d\'attente de chaque carte.', bridge: 'Interroge les ponts de Linux.', cat: 'Affiche le contenu d\'un fichier.', grep: 'Garde les lignes qui contiennent le motif.', ls: 'Liste des fichiers.',
    ipcalc: 'Calcule réseau, masque et plage d\'une adresse.', sipcalc: 'Comme `ipcalc`, et sait découper en sous-réseaux.', python3: 'Lance l\'interpréteur Python.', tcpdump: 'Affiche les paquets qui passent sur une carte.', vtysh: 'La console des routeurs FRR, proche de celle de Cisco.', sleep: 'Attend. Ici, le temps que `tcpdump` soit prêt.', wait: 'Attend la fin des commandes lancées avec `&`.', echo: 'Écrit son texte.', 'ssh-keygen': 'Fabrique et inspecte des clés SSH.', ssh: 'Ouvre une session sur une autre machine.', openssl: 'La boîte à outils des certificats et du chiffrement.',
    timeout: 'Arrête la commande qui suit au bout du nombre de secondes donné.', head: 'Garde le début.', tail: 'Garde la fin.', wc: 'Compte.'
  };
  // Options, par commande. « : » à la fin : l'option prend une valeur ({v} dans le texte)
  const OPTS = {
    ip: { '-br': '`-br` (brief) : une ligne par carte.', '-n:': 'Agit dans l\'espace réseau {v}, comme si on tapait la commande sur cette machine.', '-6': 'Seulement IPv6.', '-4': 'Seulement IPv4.', '-d': 'Ajoute les détails, dont le numéro de VLAN.' },
    ping: { '-c:': 'S\'arrête après {v} envoi(s). Sans lui, il continue jusqu\'à Ctrl+C.', '-W:': 'N\'attend pas plus de {v} seconde(s) par réponse.', '-s:': '{v} octets de données. Les en-têtes en ajoutent 28.', '-M:': 'Interdit de découper le paquet en route.', '-6': 'Utilise IPv6.' },
    traceroute: { '-n': 'Affiche les adresses sans chercher leurs noms : plus rapide.', '-m:': 'S\'arrête après {v} sauts.' },
    curl: { '-s': 'Silencieux : pas de barre de progression.', '-si': '`-s` : silencieux. `-i` : ajoute les en-têtes de la réponse.', '-sI': '`-s` : silencieux. `-I` : seulement les en-têtes, pas la page.', '-sv': '`-s` : silencieux. `-v` : montre tout l\'échange, demande comprise.', '-sL': '`-s` : silencieux. `-L` : suit les redirections.', '-o:': 'Envoie le corps de la réponse dans {v}. `/dev/null` le jette.', '-w:': 'Affiche ce texte à la fin : ici, le code HTTP.', '-m:': 'Abandonne après {v} seconde(s).', '-X:': 'La méthode : {v}.', '-H:': 'Ajoute cet en-tête à la demande : {v}.', '-d:': 'Le corps de la demande : {v}.' },
    nc: { '-z': 'Teste le port sans rien envoyer.', '-v': 'Dit ce qui se passe.', '-N': 'Ferme la connexion à la fin du texte.', '-u': 'En UDP au lieu de TCP.', '-w:': 'Abandonne après {v} seconde(s).', '-zvu': '`-z` : sans rien envoyer. `-v` : bavard. `-u` : en UDP.' },
    ss: { '-tuln': '`-t` : TCP. `-u` : UDP. `-l` : les ports qui écoutent. `-n` : des numéros plutôt que des noms.', '-tln': '`-t` : TCP. `-l` : les ports qui écoutent. `-n` : des numéros plutôt que des noms.', '-tlnp': '`-t` : TCP. `-l` : en écoute. `-n` : en numéros. `-p` : le programme propriétaire.' },
    nmap: { '-p:': 'Les ports à tester : {v}.', '-F': 'Rapide : les 100 ports les plus courants.', '-sV': 'Interroge les ports ouverts pour deviner le programme et sa version.', '-oG': 'Une ligne par machine, facile à filtrer.', '-': 'Écrit sur la sortie standard au lieu d\'un fichier.' },
    dig: { '-x:': 'Question inverse : le nom derrière l\'adresse {v}.', '+short': 'Seulement la réponse.', '+noall': 'Cache toutes les parties de la sortie...', '+answer': '... sauf la réponse.' },
    sysctl: { '-w': 'Écrit la valeur, au lieu de la lire.' },
    iptables: { '-t:': 'La table {v} : la traduction d\'adresses.', '-A:': 'Ajoute la règle à la fin de la chaîne {v}.', '-D:': 'Retire cette règle de la chaîne {v}.', '-L:': 'Liste la chaîne {v}.', '-o:': 'Seulement ce qui sort par la carte {v}.', '-p:': 'Seulement le protocole {v}.', '--dport:': 'Seulement le port de destination {v}.', '-j:': 'Ce qu\'on fait du paquet : {v}.', '-n': 'Des numéros plutôt que des noms.', '-v': 'Ajoute les compteurs.', '--line-numbers': 'Numérote les règles.' },
    grep: { '-E': 'Expressions régulières étendues : `|` et les parenthèses s\'écrivent sans barre oblique.', '-v': 'Inverse : garde les lignes qui ne contiennent pas le motif.', '-o': 'N\'affiche que le morceau trouvé, pas la ligne entière.' },
    head: { '-n:': 'Garde {v} ligne(s).' }, tail: { '-n:': 'Garde {v} ligne(s).' }, wc: { '-l': 'Compte les lignes.' },
    sipcalc: { '-s:': 'Découpe en sous-réseaux de taille /{v}.' }, python3: { '-c:': 'Joue le programme donné entre guillemets.' },
    tcpdump: { '-ni:': '`-n` : des adresses plutôt que des noms. `-i` : la carte à écouter, {v}.', '-c:': 'S\'arrête après {v} paquets.' }, vtysh: { '-c:': 'Tape {v} dans la console du routeur.' },
    'ssh-keygen': { '-t:': 'Le type de clé : {v}, court et solide.', '-f:': 'Le fichier de la clé : {v}.', '-N:': 'La phrase secrète. Vide ici, pour la démonstration.', '-C:': 'Un commentaire, pour reconnaître la clé.', '-q': 'Sans rien afficher.', '-lf:': '`-l` : affiche l\'empreinte. `-f` : de ce fichier, {v}.' },
    ssh: { '-o:': 'Un réglage pour cette connexion : {v}.' },
    openssl: { '-connect:': 'La machine et le port : {v}.', '-servername:': 'Le nom demandé : un même serveur peut avoir plusieurs certificats.', '-noout': 'N\'affiche pas le certificat brut.', '-subject': 'À qui il appartient.', '-issuer': 'Qui l\'a signé.', '-dates': 'Début et fin de validité.', '-x509': 'Produit un certificat, et non une demande à faire signer.', '-newkey:': 'Fabrique aussi une clé {v}.', '-nodes': 'Ne protège pas la clé par un mot de passe.', '-keyout:': 'Où écrire la clé privée.', '-out:': 'Où écrire le certificat.', '-subj:': 'Le nom inscrit dessus : {v}.', '-days:': 'Valable {v} jours.', '-in:': 'Le certificat à lire.' }
  };
  const SIGNS = {
    '|': 'Le tube : la sortie de gauche devient l\'entrée de droite.', '&&': 'Lance la suite seulement si la commande d\'avant a réussi.', '&': 'Lance en tâche de fond : le terminal rend la main tout de suite.',
    '>': 'Envoie la sortie dans ce fichier.', '>>': 'Ajoute la sortie à la fin de ce fichier.', '2>&1': 'Envoie les erreurs au même endroit que la sortie.', '2>/dev/null': 'Jette les messages d\'erreur.', '>/dev/null': 'Jette la sortie : seule la capture nous intéresse.'
  };
  const WORDS = {
    address: 'Les adresses des cartes.', addr: 'Les adresses des cartes.', link: 'Les cartes elles-mêmes, et leur état.', route: 'La table de routage.', neigh: 'Les voisins connus : la table ARP.', netns: 'Un espace réseau : une machine à part, avec ses propres cartes.', tunnel: 'Un tunnel entre deux machines.', add: 'Ajoute.', del: 'Retire.', set: 'Modifie.', show: 'Affiche.', get: 'Demande quelle route serait choisie, sans rien envoyer.', up: 'Allume la carte.', down: 'Éteint la carte.', default: 'Tout ce qui n\'a pas de ligne plus précise.', via: 'En passant par ce routeur.', dev: 'La carte concernée.', type: 'Le genre d\'interface à créer.', dummy: 'Une carte factice, sans câble.', veth: 'Un câble virtuel, à deux bouts.', bridge: 'Un pont : un commutateur virtuel.', vlan: 'Une interface qui étiquette ses trames.', master: 'Branche la carte sur ce pont.', peer: 'L\'autre bout du câble.', mtu: 'La taille maximale d\'un paquet, en octets.', gre: 'Un tunnel simple, sans chiffrement.', local: 'L\'adresse de ce côté.', remote: 'L\'adresse de l\'autre côté.', ttl: 'La durée de vie de l\'enveloppe extérieure.', scope: 'La portée de l\'adresse.', global: 'Valable partout.',
    MASQUERADE: 'Remplace l\'adresse de l\'expéditeur par celle de la carte de sortie.', DROP: 'Jette le paquet sans répondre.', FORWARD: 'La chaîne de ce qui traverse la machine.', POSTROUTING: 'Le dernier moment avant la sortie.', icmp: 'Le filtre : seulement les pings.', root: 'La file principale de la carte.', netem: 'Le simulateur de mauvais réseau.', delay: 'Retient chaque paquet.', loss: 'Jette une part des paquets.', qdisc: 'La file d\'attente d\'une carte.', hosts: 'La base des noms de machines.', ruleset: 'Toutes les règles en place.', flush: 'Efface tout, sans confirmation.', table: 'Un groupe de chaînes.', chain: 'Une liste de règles, accrochée à un point de passage.', rule: 'Une règle.', inet: 'IPv4 et IPv6 à la fois.', counter: 'Compte les paquets.', drop: 'Jette le paquet sans répondre.', dport: 'Le port de destination.', fdb: 'La table des adresses MAC apprises.', A: 'Une adresse IPv4.', AAAA: 'Une adresse IPv6.', MX: 'Les serveurs de courrier.', NS: 'Les serveurs qui font autorité.', TXT: 'Du texte libre.', s_client: 'Ouvre une connexion TLS.', x509: 'Lit un certificat.', req: 'Fabrique une demande, ou un certificat.', dum0: 'Le nom choisi pour la carte.', exec: 'Lance la suite dans cet espace réseau.', true: 'Une commande qui ne fait rien, et réussit.', do: 'Interdit de découper.'
  };
  const HOSTS = { a: 'la machine `a`', b: 'la machine `b`', r: 'le routeur `r`', h1: 'la machine `h1`', h2: 'la machine `h2`' };
  // Découpe sans casser ce qui est entre guillemets
  function split(cmd) {
    const out = [];
    let cur = '', quote = '';
    for (const c of cmd) {
      if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === '\'') quote = c;
      if (c === ' ' && !quote) { out.push(cur); cur = ''; } else cur += c;
    }
    return out.concat(cur);
  }
  function plain(w, name) {
    const z = w.replace(/^["']|["';]+$/g, '');
    if (WORDS[w]) return WORDS[w];
    if (/^https?:/.test(z)) { const [, p, h, port, path] = /^(https?):\/\/([^/:]+)(?::(\d+))?(.*)$/.exec(z); return `Le protocole (\`${p}\`), la machine (\`${h}\`)${port ? `, le port (\`${port}\`)` : ''} et la page (\`${path || '/'}\`).`; }
    if (/^@/.test(z)) return `Interroge le serveur \`${z.slice(1)}\` au lieu de celui de la machine.`;
    if (Sim.v4(z)) return z.includes('/') ? `L'adresse, puis la taille du réseau : \`/${z.split('/')[1]}\`.` : /^127\./.test(z) ? 'Cette machine elle-même.' : 'L\'adresse visée.';
    if (/=/.test(z) && name === 'sysctl') return 'Le réglage, puis sa valeur. 1 : oui, 0 : non.';
    if (name === 'ping' && /^[a-z.]+$/.test(z)) return 'Le nom de la machine à joindre.';
    if (/^%/.test(z)) return 'Remplacé par le code HTTP.';
    if (name === 'grep') return /^\//.test(z) ? 'Le fichier à lire.' : 'Le motif à chercher.';
    if (/^\d+$/.test(z) && name === 'nc') return `Le port ${z}.`;
    if (/^\/(etc|tmp)/.test(z)) return 'Le fichier concerné.';
    if (/^code|\$\?/.test(z)) return '`$?` : le code de retour de la commande précédente. 0 veut dire réussi.';
    if (name === 'echo') return 'Le texte.';
    if (name === 'nft' && /^'/.test(w)) return 'Filtre les paquets à leur arrivée sur la machine. Par défaut, ils passent.';
    if (/@/.test(z)) return 'Le compte, puis la machine.';
    return '';
  }
  // Retirer une option : ce qu'on y perd, joué sur l'état d'avant
  const DROP = { curl: ['-L', '-H'], ping: [], nmap: [], iptables: [] };
  function dropFor(text, name, k, ctx) {
    if (ctx.free || !(DROP[name] || []).includes(k)) return undefined;
    const cmd = ctx.cmd.replace(' ' + text, '');
    if (cmd === ctx.cmd) return undefined;
    const r = Sim.run(cmd, ctx.before);
    return r.sure && r.out.join() !== ctx.out.join() ? { cmd, before: ctx.before, after: r.state, out: r.out } : undefined;
  }
  function words(cmd, ctx) {
    const raw = split(cmd), out = [];
    let name = '';
    for (let i = 0; i < raw.length; i++) {
      const w = raw[i], end = w.endsWith(';') && !/['"]$/.test(w), b = end ? w.slice(0, -1) : w, tail = end ? ' Le `;` enchaîne sur la suite.' : '';
      if (b === '>>' || b === '>') { const t = raw[++i] || ''; out.push({ text: `${w} ${t}`, short: b, help: SIGNS[b].replace('ce fichier', `\`${t}\``) }); continue; }
      if (SIGNS[b]) { out.push({ text: w, help: SIGNS[b] + tail }); if (/^(\||&&?)$/.test(b) || end) name = ''; continue; }
      if (!name || name === 'timeout' && /^\d+$/.test(raw[i - 1])) {
        name = b;
        if (b === 'ip' && raw[i + 1] === 'netns' && raw[i + 2] === 'exec') { const h = raw[i + 3]; out.push({ text: raw.slice(i, i + 4).join(' '), help: `Lance la suite sur ${HOSTS[h] || `la machine \`${h}\``}, et non sur la tienne.` }); i += 3; name = ''; continue; }
        out.push({ text: w, help: (CMDS[b] || 'Une commande.') + tail });
        if (end) name = '';
        continue;
      }
      const O = OPTS[name] || {}, take = O[b + ':'];
      if (take && raw[i + 1] !== undefined) {
        const v = raw[++i], vend = v.endsWith(';') && !/['"]$/.test(v), text = `${w} ${v}`, z = (vend ? v.slice(0, -1) : v).replace(/^["']|["']$/g, '');
        out.push({ text, short: w, help: take.replace('{v}', name === 'sipcalc' || /^(ping|head|tail|nc|curl|traceroute|tcpdump)$/.test(name) && /^\d+$/.test(z) ? z : '`' + z + '`').replace('/`', '`/').replace(/\(s\)/g, z === '1' ? '' : 's') + (vend ? ' Le `;` enchaîne sur la suite.' : ''), drop: dropFor(text, name, b, ctx) });
        if (vend) name = '';
        continue;
      }
      out.push({ text: w, help: ((O[b] || plain(b, name)) + tail).trim(), drop: O[b] ? dropFor(w, name, b, ctx) : undefined });
      if (end) name = '';
    }
    return out.map(w => { if (!w.help) delete w.help; if (!w.drop) delete w.drop; return w; });
  }

  // --- Les fiches ---
  const ROLE = {
    poste: 'La machine où tu tapes tes commandes.', gw: 'La passerelle : elle relie ce réseau au reste du monde, et prête son adresse publique à ceux qui sortent.', a: 'Une machine du réseau `10.0.1.0/24`.', b: 'Une machine du réseau `10.0.2.0/24`.', r: 'Un routeur : une carte dans chaque réseau.', web: 'Les autres réseaux, reliés entre eux.', dhcp: 'Il distribue les adresses, le masque, la passerelle et le DNS.', br0: 'Un pont : il transmet chaque trame au bon port, d\'après l\'adresse MAC.', h1: 'Une machine virtuelle branchée sur le pont.', h2: 'Une machine virtuelle branchée sur le pont.', routeur: 'Il annonce le préfixe du réseau : les machines en déduisent leur adresse.'
  };
  const on = h => (h === 'poste' ? '' : IN(h));
  function info(id, film, end) {
    const S = film.world, A = film.after, [k, ...r] = id.split(':'), n = r.join(':'), acts = [];
    const add = (label, cmd) => { if (end && acts.length < 2 && worth(cmd, A)) acts.push({ label, cmd }); };
    if (k === 'h') {
      const h = Sim.host(A, n) || S.hosts.find(x => x.id === n), at = (h.ifs || []).find(i => i.kind !== 'lo' && (i.ip || []).some(Sim.v4));
      if (n === 'r' && end) { add(h.fwd ? 'Couper le transfert' : 'Activer le transfert', `${IN('r')}sysctl -w net.ipv4.ip_forward=${h.fwd ? 0 : 1}`); }
      if (at && n !== 'poste' && n !== 'gw' && h.kind !== 'web') { const from = { a: 'b', b: 'a', r: 'a', h1: 'h2', h2: 'h1' }[n]; if (from) add('La joindre depuis ' + from, `${IN(from)}ping -c 1 ${Sim.bare(at.ip.find(Sim.v4))}`); }
      if (n === 'gw') add('Joindre la passerelle', 'ping -c 1 172.17.0.1');
      return { title: h.kind === 'web' ? 'Internet' : (/^(a|b|h1|h2)$/.test(h.name) ? 'Machine ' + h.name : h.name[0].toUpperCase() + h.name.slice(1)), text: (ROLE[n] || 'Une machine du laboratoire.') + (n === 'r' ? h.fwd ? ' Il transmet les paquets d\'une carte à l\'autre.' : ' Pour l\'instant, il ne transmet rien : `ip_forward` vaut 0.' : ''), code: n === 'gw' || h.kind === 'web' ? '' : `${on(n)}ip -br address`, tries: acts };
    }
    if (k === 'if') {
      const [h, c] = n.split('/'), i = Sim.iface(Sim.host(A, h), c) || S.cards(h).find(x => x.n === c), ip = (i.ip || []).join(', ');
      const what = i.kind === 'lo' ? 'La boucle locale : ce qu\'on y envoie revient à la machine elle-même.' : i.kind === 'dummy' ? 'Une carte factice, sans câble au bout.' : i.kind === 'vlan' ? `Tout ce qui en sort porte l'étiquette ${i.vid}.` : i.kind === 'port' ? 'Un port du pont : l\'autre bout du câble est dans une machine.' : 'Une carte réseau, avec un câble au bout.';
      if (i.kind !== 'lo' && h === 'poste') add(i.up ? 'L\'éteindre' : 'L\'allumer', `ip link set ${c} ${i.up ? 'down' : 'up'}`);
      return { title: c, text: `${what} ${i.up ? 'Allumée' : 'Éteinte'}${ip ? `, adresse ${ip}` : ', sans adresse'}.${i.mac ? ` MAC ${i.mac}.` : ''}`, code: `ip ${h === 'poste' || h === 'br0' ? '' : `-n ${h} `}address show ${c}`.replace('-n gw ', '').replace('-n dhcp ', '').replace('-n routeur ', ''), tries: acts };
    }
    if (k === 'pn') {
      const kind = L.panels[n], T = {
        routes: ['Pour chaque paquet, le noyau cherche la ligne la plus précise qui contient la destination.', `ip ${n === 'poste' ? '' : `-n ${n} `}route`], neigh: ['Les adresses MAC des voisins, apprises en posant la question. Elles sont oubliées si elles ne servent plus.', `ip -n ${n} neigh`], fw: ['Les règles, lues de haut en bas. La première qui correspond décide.', `${IN('r')}iptables -L FORWARD -n -v`], nft: ['Les règles en place dans le noyau, avec leurs compteurs.', 'nft list ruleset'],
        nat: ['Qui a demandé quoi. Sans cette mémoire, le routeur ne saurait pas à qui remettre les réponses.', 'conntrack -L'], names: ['Des noms choisis à la main, connus de cette machine seulement.', 'cat /etc/hosts'], fdb: ['Quelle machine est derrière quel port. Le pont l\'apprend en regardant passer les trames.', 'bridge fdb show br br0'], files: ['Les fichiers qui comptent dans cette leçon.', L.n === 13 ? 'cat /tmp/tcp.txt' : L.n === 14 ? 'cat /etc/resolv.conf' : 'ls -l /tmp'], addrs: ['Une adresse de lien local, valable sur ce câble, et des adresses globales, valables partout.', 'ip -6 addr show dev eth0'], bgp: ['Les chemins appris des voisins. Le signe `>` marque celui qui est utilisé.', 'vtysh -c \'show ip bgp\'']
      }[kind];
      return { title: NetWorld.TITLES[kind], text: T[0], code: T[1] };
    }
    if (k === 'sv') {
      const [h, port, proto] = r, d = S.hosts.find(x => x.id === h).doors.find(x => String(x.port) === port && (x.proto || 'tcp') === proto);
      if (proto === 'tcp') add('Frapper à la porte', `${on(h === 'b' ? 'a' : h)}nc -z -v ${h === 'poste' ? '127.0.0.1' : '10.0.2.2'} ${port}`);
      return { title: `Port ${port}, ${proto.toUpperCase()}`, text: `${{ nc: 'Un écouteur `nc`, qui note ce qu\'il reçoit', python3: 'Un petit serveur web en Python', dhcpd: 'Le serveur DHCP : il attend les demandes d\'adresse' }[d.name] || d.name}. ${d.addr === '127.0.0.1' ? 'Il n\'écoute que sur `127.0.0.1` : personne d\'autre ne peut le joindre.' : 'Il accepte les connexions venues de l\'extérieur.'}${end && !d.base ? ' Il a reçu son message et s\'est arrêté.' : ''}`, code: 'ss -tlnp', tries: acts };
    }
    if (k === 'pr') { const p = S.peers.find(x => x.id === n); if (n === 'one') add('Le joindre', 'ping -c 1 1.1.1.1'); return { title: p.name, text: { dns: 'Le résolveur DNS de la machine : il traduit les noms en adresses.', one: 'Un résolveur DNS public, celui de Cloudflare. Pratique pour tester, car il répond aux pings.', web: 'Un site web, servi en HTTPS sur le port 443.' }[n] + ` Son adresse : ${p.ip}.`, code: n === 'web' ? 'curl -I https://example.com' : 'dig @' + p.ip + ' example.com', tries: acts }; }
    if (k === 'tile') { const t = NetWorld.TILES.find(x => x[0] === n), pub = n === 'publique'; return { title: pub ? 'Les adresses publiques' : n, text: pub ? 'Uniques dans le monde, et attribuées à un opérateur ou à une entreprise.' : { privée: 'Plage privée : chacun peut l\'utiliser chez soi. Aucun routeur d\'Internet ne la transporte.', bouclage: 'La machine elle-même. Rien ne sort sur le réseau.', 'lien local': 'Une adresse que la machine se donne quand aucun serveur DHCP n\'a répondu.', multicast: 'Une adresse de groupe : un envoi, plusieurs destinataires.' }[t[1]] + ` ${Sim.size(Sim.plen(n)).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} adresses.`, code: pub ? '' : 'ipcalc ' + n }; }
    if (k === 'pin') { const z = Sim.zone(n); return { title: n, text: z[1] === 'publique' ? 'Hors de toutes les plages réservées : une adresse publique.' : `Dans la plage ${z[0]} : ${z[1]}.`, code: 'ipcalc ' + n }; }
    if (k === 'br') { const T = { r1: ['r1, ton routeur', 'AS 65001. Il reçoit les annonces des deux voisins et choisit le chemin de sortie.'], r2: ['r2, premier opérateur', 'AS 65002. Il annonce un chemin court : un seul AS.'], r3: ['r3, second opérateur', 'AS 65003. Il répète son numéro trois fois pour paraître plus loin : cela détourne le trafic des autres.'], net: ['203.0.113.0/24', 'Le réseau que tout le monde cherche à joindre. Une plage réservée aux exemples.'] }[n]; return { title: T[0], text: T[1], code: n === 'net' ? 'vtysh -c \'show ip bgp 203.0.113.0/24\'' : 'vtysh -c \'show ip bgp summary\'' }; }
    if (k === 'as') { const via = n === 'r2' ? '192.0.2.2' : '192.0.2.6', p = A.bgp.paths.find(x => x.via === via); return { title: 'Le chemin par ' + n, text: `AS à traverser : ${p.as.join(', ')}. Poids : ${p.weight}. ${A.bgp.best === via ? 'C\'est lui qui est utilisé.' : 'Gardé en réserve, au cas où l\'autre disparaîtrait.'}`, code: 'vtysh -c \'show ip bgp\'' }; }
    if (k === 'pc') { const v = NetWorld.VL.find(x => x[0] + x[1] === n)[2]; return { title: v === 10 ? 'Un poste de la compta' : 'Un poste des invités', text: `Branché sur un port du VLAN ${v}. Il ne sait pas que les VLAN existent : c'est le commutateur qui range ses trames.`, code: '' }; }
    const c = S.calc && S.calc.a && Sim.calcOf(S.calc.a);
    return {
      cli: { title: 'Ton terminal', text: 'Il affiche du texte et transmet ce que tu tapes. Le travail est fait par le noyau, et par les programmes que tu lances.', code: 'tty' },
      fence: { title: 'Le pare-feu', text: 'Chaque paquet est comparé aux règles. S\'il correspond, il est jeté sans que l\'expéditeur le sache.', code: L.n === 32 ? 'nft list ruleset' : `${IN('r')}iptables -L FORWARD -n -v` },
      tun: { title: 'Le tunnel tun0', text: 'Un câble imaginaire entre `a` et `b`. En réalité, ses paquets passent par le routeur, dans une autre enveloppe. Sans chiffrement.', code: 'ip -n a tunnel show' },
      gauge: { title: 'La MTU', text: 'Le plus gros paquet accepté par cette carte. Au-delà, il faut découper, ou renoncer.', code: 'ip link show va' },
      spy: { title: 'tcpdump', text: 'Il reçoit une copie de chaque paquet qui passe sur la carte et correspond au filtre. Il ne ralentit ni ne bloque rien.', code: 'tcpdump -ni any -c 5' },
      bits: { title: 'Les bits de l\'adresse', text: S.calc && S.calc.octet !== undefined ? 'Un octet : huit bits, qui valent 128, 64, 32, 16, 8, 4, 2 et 1.' : 'La vraie forme de l\'adresse. Les nombres à points n\'existent que pour nous.', code: c ? 'ipcalc ' + c.ip : '' },
      net: { title: 'La partie réseau', text: `Les ${c ? c.p : 24} premiers bits. Deux machines qui ont les mêmes sont voisines.`, code: c ? `ipcalc ${c.ip}/${c.p}` : '' },
      hostpart: { title: 'La partie machine', text: c ? `Les ${32 - c.p} derniers bits : ${c.hosts.toLocaleString('fr-FR').replace(/\u202f/g, ' ')} machines possibles.` : 'Les bits qui restent pour numéroter les machines.', code: c ? `ipcalc ${c.ip}/${c.p}` : '' },
      mask: { title: 'Le masque', text: `La frontière entre réseau et machine. Vers la droite : plus de réseaux, plus petits. Vers la gauche : un seul, plus grand.`, code: c ? `ipcalc ${c.ip}/${c.p}` : '' },
      me: { title: c ? c.ip : 'L\'adresse', text: c ? `Dans le réseau ${Sim.str(c.net)}/${c.p}, entre ${Sim.str(c.net)} et ${Sim.str(c.last)}.` : 'L\'adresse étudiée.', code: c ? `ipcalc ${c.ip}/${c.p}` : '' },
      bar: { title: 'La plage d\'adresses', text: 'Toutes les adresses, de la première à la dernière. Les petites plaques, aux deux bouts, sont prises : le nom du réseau et la diffusion.', code: c ? `ipcalc ${c.ip}/${c.p}` : '' },
      hex: { title: 'Une adresse IPv6', text: '128 bits, en huit groupes de quatre chiffres hexadécimaux. Les groupes nuls peuvent être cachés derrière `::`, une seule fois.', code: 'ip -6 address' },
      s1: { title: 'Un commutateur', text: 'Il livre chaque trame au bon port d\'après l\'adresse MAC, sans jamais mélanger deux VLAN.', code: '' }, s2: { title: 'Un commutateur', text: 'Il livre chaque trame au bon port d\'après l\'adresse MAC, sans jamais mélanger deux VLAN.', code: '' },
      trunk: { title: 'Le trunk', text: 'Un seul câble pour tous les VLAN. Chaque trame y porte son numéro, le temps de la traversée.', code: '' },
      all: { title: 'Les plages d\'adresses', text: 'Quatre milliards d\'adresses, dont quelques plages réservées à un usage précis.', code: '' }
    }[id] || null;
  }

  // La place des objets dépend de la commande : chaque film a son propre plan
  let geo = null;
  const decor = { film: ctx => { const f = NetFilms.film(ctx, L); geo = f.geo; return f; }, draw: NetWorld.draw, view: NetWorld.view, spot: id => geo.spot(id), info, words, tries, simulate };
  const player = root && Scene3d.createPlayer(root, decor, hooks);

  // Le contexte d'une étape. waiting : la commande n'est pas encore tapée
  function context(i, waiting) {
    const s = lesson.steps[i], before = beforeOf(i);
    if (waiting) return { i, cmd: null, out: [], before, after: before, idle: true, waiting: true };
    return { i, cmd: s.cmd || null, out: s.out || [], before, after: s.state, idle: !s.cmd };
  }

  return {
    live: true, decor, context, player,
    // mode : 'wait' (commande à taper), 'play' (joue le film), 'end' (étape déjà vue)
    step(i, mode, typed) { player.show({ ...context(i, mode === 'wait'), shown: typed }, mode === 'play' && !sceneMotionOff() ? 'play' : 'end'); },
    stop() { if (player) player.stop(); }
  };
}
