// ==========================================================================
// DEVARENA - SCÈNE VIVANTE CISCO : LES ÉTAPES SANS COMMANDE
// Une visite guidée par étape : TOURS['leçon-étape']. SNAPS : les états montrés en passant (un câble qu'on débranche, puis qu'on remet),
// calculés par le petit IOS de la page. À la fin, la scène revient toujours à l'état de la leçon.
// Complète scene-cisco-films.js.
// ==========================================================================

(() => {
  const { TOURS, SNAPS, T } = CiscoFilms, { ch, D, B, I, hold, settle, glowAll, rowsOf, board, frame, trip, lease, move } = T;
  const N = CiscoNet, C = CiscoSim;
  const run = (s, ...l) => l.reduce((x, c) => { const r = C.run(c, x); if (!r.sure) throw new Error(c); return r.state; }, s);
  const R = (t, tone) => ({ t, tone });
  // Une visite : [titre, texte, cadrage, objets éclairés, animation facultative, durée]
  const tour = (key, list, end) => { TOURS[key] = X => { list.forEach(([t, x, f, g, fn, d]) => { const c = ch(X, d || 2.7, t, x, typeof f === 'function' ? f(X) : f === undefined ? X.F.home : f); glowAll(c, (typeof g === 'function' ? g(X) : g) || []); if (fn) fn(X, c); else c.cue('read', 0.12); }); if (end) X.F.done = end; }; };
  const talk = (X, from, pkt, s) => N.talk(N.copy(s || X.state), from, { proto: 'icmp', ...pkt });
  const quiet = { quiet: 1 };
  const conf = d => X => rowsOf(X, d, 'conf'), rt = d => X => rowsOf(X, d, 'routes');

  // --- 1 à 4 : l'IOS ---
  tour('1-1', [
    ['Un routeur sans écran ni clavier', 'Tu le pilotes depuis ton ordinateur, par le câble console bleu clair. Tu tapes, il répond.', D({}, 'R1', 460), ['d:R1'], (X, c) => { c.send([[X.G.cli[0] + 1.6, X.L.front, 0.2], X.G.core('R1')], 'une ligne de texte', 0.1, 0.6, 'warm'); }],
    ['Un escalier de modes', 'Chaque marche autorise plus de choses que la précédente. Tu es sur la première : `R1>`.', ['stairs', 520], ['st:0', 'st:1', 'st:2']],
    ['L\'invite dit où tu es', 'Le texte écrit sur la marche s\'affiche avant ton curseur. Lis-le avant chaque commande.', ['st:0', 380], ['st:0']]
  ]);
  tour('1-7', [
    ['La bonne commande, au mauvais étage', '`hostname`, tapée ici, serait refusée : elle n\'existe que sur la marche `(config)#`.', ['stairs', 520], ['st:2'], (X, c) => { c.send([[X.G.cli[0] + 1.6, X.L.front, 0.2], X.G.core('R1')], 'hostname R2', 0.05, 0.45, 'bad'); hold(X, c, X.G.core('R1'), 'inconnue ici', 0.45, 0.95, 'bad'); }],
    ['Trois signes à reconnaître', '`>` : lecture limitée. `#` : tout voir. `(config)#` : tout changer.', ['stairs', 520], ['st:0', 'st:1', 'st:2']]
  ]);
  tour('2-1', [
    ['Des centaines de commandes', 'Personne ne les connaît toutes. Le routeur, si : il suffit de lui demander.', D({}, 'R1', 460), ['d:R1']],
    ['La réponse dépend de la marche', 'Le même `?` donne une autre liste dans chaque mode. Tu es en mode privilégié.', ['stairs', 520], ['st:1', 'stairs']]
  ]);
  tour('2-5', [
    ['Quelques lettres suffisent', 'L\'IOS lit tes lettres une à une, jusqu\'à ce qu\'une seule commande reste possible.', undefined, [], (X, c) => { board(X, c, 'mêmes commandes', [R('sh run     show running-config'), R('conf t     configure terminal'), R('int g0/0   interface GigabitEthernet0/0'), R('wr         write memory')], 0.05, 1); }, 3.6],
    ['Tab écrit la suite', 'Pratique pour vérifier : si rien ne se complète, l\'abréviation est ambiguë ou fausse.', ['cli', 420], []]
  ]);
  tour('2-8', [
    ['Trop court', '`s` pourrait être `show` ou `ssh` : l\'IOS ne choisit pas à ta place.', undefined, [], (X, c) => { board(X, c, 's ?', [R('show'), R('ssh'), R('% Ambiguous command:  "s"', 'bad')], 0.05, 1); }, 3.2],
    ['Corriger sans retaper', 'La flèche du haut rappelle la dernière ligne. `Ctrl+A` va au début, `Ctrl+E` à la fin.', ['cli', 420], []]
  ]);
  tour('3-1', [
    ['Un équipement sorti du carton', 'Il s\'appelle `Router`, comme tous les autres, et n\'importe qui peut entrer.', D({}, 'R1', 460), ['d:R1']],
    ['Deux portes à fermer', 'La prise console, à l\'entrée, et le passage vers le mode privilégié.', ['stairs', 520], ['st:0', 'st:1']],
    ['Tu es déjà en configuration', 'Chaque ligne validée va s\'inscrire sur le tableau du fond.', X => B(X, 'R1', 'conf'), ['pn:R1/conf']]
  ]);
  tour('3-8', [
    ['Deux façons d\'écrire un mot de passe', 'Dans une configuration envoyée par courriel ou sauvegardée sur un partage, la différence compte.', undefined, [], (X, c) => { board(X, c, 'ce qu\'on lit dans la configuration', [R('enable password Ete2026', 'bad'), R('  lisible par tous', 'dim'), R('enable secret 9 $9$x7eJ…', 'ok'), R('  une empreinte, à sens unique', 'dim')], 0.05, 1); }, 3.8],
    ['Et le type 7 ?', '`service password-encryption` brouille les mots de passe restants. Un site web les retrouve en une seconde.', X => B(X, 'R1', 'conf'), X => rowsOf(X, 'R1', 'conf', r => /password/.test(r.t))]
  ]);
  tour('4-1', [
    ['À gauche, celle qui agit', 'La `running-config` est en mémoire vive. Chaque commande la modifie aussitôt.', X => B(X, 'R1', 'run'), ['pn:R1/run']],
    ['À droite, celle qui reste', 'La `startup-config` est en mémoire flash. L\'équipement la relit à chaque démarrage.', X => B(X, 'R1', 'start'), ['pn:R1/start']],
    ['Elles sont différentes', 'Ici, les mots de passe ne sont que dans la première : une coupure les effacerait.', undefined, X => rowsOf(X, 'R1', 'run', r => !X.cur.has(r.k.replace('run:', 'start:')))]
  ]);
  SNAPS['4-7'] = s => { const x = N.copy(s); x.devs.R1.n = 'R1-OUBLI'; return [x]; };
  tour('4-7', [
    ['Un changement jamais copié', 'Imagine : tu renommes le routeur, tout marche, tu passes à autre chose.', X => B(X, 'R1', 'run'), [], (X, c) => { settle(X, c, X.snaps[0], 0.15, 0.7); c.cue('key', 0.1); }],
    ['Trois mois plus tard, une coupure', 'Au réveil, il relit la copie de droite. Ton changement n\'y a jamais été.', undefined, ['pn:R1/start'], (X, c) => { settle(X, c, X.ctx.after, 0.2, 0.8); c.cue('stop', 0.1).cue('start', 0.4); }],
    ['Le réflexe', '`copy running-config startup-config`, dès que ça fonctionne. Et une copie ailleurs, sur un serveur.', undefined, ['pn:R1/run', 'pn:R1/start']]
  ]);

  // --- 5 à 12 : les interfaces et les commutateurs ---
  tour('5-1', [
    ['R1 est au milieu', 'À gauche, les postes de `192.168.1.0/24`. À droite, R2, et le serveur derrière lui.', undefined, ['d:PC1', 'd:R1', 'd:SRV']],
    ['Ses deux ports sont éteints', 'Sur un routeur, `shutdown` est le réglage d\'origine. Le câble est branché, mais rien ne passe.', D({}, 'R1', 520), ['if:R1/Gi0/0', 'if:R1/Gi0/1']],
    ['Ce que nous allons faire', 'Choisir l\'interface, lui donner une adresse, puis l\'allumer.', I('R1', 'Gi0/0', 460), ['if:R1/Gi0/0', 'stairs']]
  ]);
  tour('5-7', [
    ['`no` défait ce qu\'une ligne a fait', '`no shutdown` allume. `no ip address` retire l\'adresse. Le principe vaut pour toute la configuration.', X => B(X, 'R1', 'conf'), conf('R1')],
    ['Deux pannes, deux messages', 'Gi0/0 marche. Gi0/1 est `administratively down` : personne ne l\'a allumée. Ce n\'est pas le câble.', D({}, 'R1', 520), ['if:R1/Gi0/0', 'if:R1/Gi0/1']]
  ]);
  tour('6-1', [
    ['Tout est dans l\'équipement', 'Adresses, compteurs, voisins, erreurs : il sait tout, mais ne dit rien sans qu\'on le demande.', D({}, 'R1', 520), ['d:R1', 'pn:R1/brief']],
    ['Un `show` ne casse rien', 'Il lit, c\'est tout. Tu peux en taper autant que tu veux, même en production.', ['cli', 420], []]
  ]);
  tour('6-6', [
    ['Un câble abîmé laisse des traces', 'Des trames arrivent déformées. Leur somme de contrôle est fausse : le compteur `CRC` monte.', ['mid:SW1/R1', 460], ['if:R1/Gi0/0'], (X, c) => { frame(X, c, ['SW1', 'R1'], 'trame', 0.05, 0.45); frame(X, c, ['SW1', 'R1'], 'CRC faux', 0.5, 0.9, 'bad'); }],
    ['Inutile de toucher aux adresses', 'Change le câble, puis le port, puis vérifie que les deux bouts ont la même vitesse et le même duplex.', undefined, ['if:R1/Gi0/0', 'if:SW1/Fa0/24']]
  ]);
  const flood = (X, c, from, a, b, label) => { const p = X.S.wires.filter(w => (w[0] === 'SW1' || w[2] === 'SW1') && X.cur.has('wi:' + CiscoWorld.wireKey(w))).map(w => (w[0] === 'SW1' ? w[2] : w[0])).filter(x => x !== from); frame(X, c, [from, 'SW1'], label, a, a + (b - a) * 0.45); p.forEach(x => frame(X, c, ['SW1', x], '', a + (b - a) * 0.5, b, 'warm', quiet)); };
  tour('7-1', [
    ['Trois postes, un commutateur', 'Chacun est branché sur son port. Le commutateur ne lit que les adresses MAC, jamais les adresses IP.', undefined, ['d:PC1', 'd:PC2', 'd:PC3']],
    ['PC1 parle, le commutateur note', 'L\'adresse de départ de la trame est celle de PC1, arrivée par `Fa0/1` : une ligne dans la table.', X => B(X, 'SW1', 'mac', 560), X => rowsOf(X, 'SW1', 'mac', r => r.m.p === 'Fa0/1'), (X, c) => { frame(X, c, ['PC1', 'SW1'], 'de 0050.7966.6800', 0, 0.5); }],
    ['La suite va droit au but', 'Une trame pour PC1 ne sortira plus que par `Fa0/1`.', undefined, ['if:SW1/Fa0/1'], (X, c) => { frame(X, c, ['PC2', 'SW1', 'PC1'], 'pour PC1', 0.05, 0.9); }]
  ]);
  tour('7-2', [
    ['Transférer', 'PC1 écrit à PC2. La table connaît PC2 : la trame ne sort que par `Fa0/2`.', undefined, X => rowsOf(X, 'SW1', 'mac', r => r.m.p === 'Fa0/2'), (X, c) => frame(X, c, ['PC1', 'SW1', 'PC2'], 'pour PC2', 0.05, 0.9)],
    ['Inonder', 'PC1 écrit à PC3, encore inconnu. Le commutateur envoie une copie partout, sauf d\'où elle vient.', undefined, [], (X, c) => flood(X, c, 'PC1', 0, 0.95, 'pour PC3')],
    ['Apprendre', 'PC3 répondra, et sa ligne entrera dans la table. PC2, lui, ignore la copie : elle n\'est pas pour lui.', undefined, ['d:PC3', 'pn:SW1/mac']]
  ]);
  tour('7-6', [
    ['Trop d\'adresses à la fois', 'Un poste malveillant envoie des milliers de trames, chacune avec une adresse de départ inventée.', undefined, ['pn:SW1/mac'], (X, c) => { [0, 1, 2, 3, 4].forEach(i => frame(X, c, ['PC3', 'SW1'], ['de 0a11…', 'de 0a12…', 'de 0a13…', 'de 0a14…', 'de 0a15…'][i], i * 0.18, i * 0.18 + 0.25, 'bad', quiet)); c.cue('deny', 0.8); }],
    ['La table est pleine', 'Les vraies adresses n\'y entrent plus. Le commutateur inonde tout : l\'intrus reçoit une copie de chaque trame.', undefined, [], (X, c) => flood(X, c, 'PC1', 0.05, 0.95, 'pour PC2')],
    ['La parade', 'Limiter le nombre d\'adresses par port : c\'est la leçon 25.', D({}, 'SW1', 520), ['if:SW1/Fa0/3']]
  ]);
  tour('8-1', [
    ['Tout le monde s\'entend', 'Pour l\'instant, les trois ports sont dans le VLAN 1. Une diffusion atteint chaque poste.', undefined, ['pn:SW1/vlan'], (X, c) => flood(X, c, 'PC1', 0, 0.95, 'diffusion')],
    ['Deux commutateurs en un', 'Avec un VLAN par service, ce boîtier se comporte comme plusieurs, sans lien entre eux.', D({}, 'SW1', 520), ['if:SW1/Fa0/1', 'if:SW1/Fa0/2', 'if:SW1/Fa0/3']]
  ]);
  tour('8-10', [
    ['PC1 est maintenant seul', 'Il est dans le VLAN 10, les autres dans le VLAN 1. Son message pour PC2 s\'arrête au commutateur.', undefined, ['if:SW1/Fa0/1'], (X, c) => { frame(X, c, ['PC1', 'SW1'], 'pour PC2', 0, 0.45); hold(X, c, X.G.core('SW1'), 'autre VLAN', 0.45, 0.95, 'bad'); c.cue('deny', 0.47); }],
    ['Une faute de frappe crée un VLAN', '`switchport access vlan 100` au lieu de `10` : le VLAN 100 naît aussitôt, et le poste s\'y retrouve seul.', X => B(X, 'SW1', 'vlan'), X => rowsOf(X, 'SW1', 'vlan')],
    ['Un VLAN supprimé rend ses ports muets', 'Ils gardent leur réglage, mais n\'apparaissent plus nulle part. Pour relier deux VLAN, il faut un routeur.', X => B(X, 'SW1', 'vlan'), ['pn:SW1/vlan']]
  ]);
  tour('9-1', [
    ['La compta est des deux côtés', 'PC1 et PC3 sont dans le VLAN 10, PC2 et PC4 dans le 20. Un seul câble relie les commutateurs.', undefined, ['d:PC1', 'd:PC3']],
    ['Ce port ne porte qu\'un VLAN', 'Côté SW1, `Gi0/1` est un port d\'accès ordinaire. Les trames des VLAN 10 et 20 ne passent pas.', I('SW1', 'Gi0/1', 520), ['if:SW1/Gi0/1'], (X, c) => { frame(X, c, ['PC1', 'SW1'], 'pour PC3', 0, 0.4, 'ok', { v: 10 }); hold(X, c, X.G.core('SW1'), 'pas de passage', 0.4, 0.95, 'bad'); c.cue('deny', 0.42); }],
    ['L\'étiquette 802.1Q', 'Sur un trunk, chaque trame porte quatre octets de plus, avec le numéro de son VLAN. L\'autre commutateur les retire.', ['mid:SW1/SW2', 460], ['if:SW2/Gi0/1']]
  ]);
  tour('9-7', [
    ['Le VLAN 10 traverse', 'Le point de couleur est l\'étiquette : elle n\'existe que sur le trunk.', undefined, [], (X, c) => { frame(X, c, ['PC1', 'SW1', 'SW2', 'PC3'], 'pour PC3', 0.05, 0.95, 'ok', { v: 10 }); }],
    ['Le VLAN 30 reste à quai', 'Il existe des deux côtés, mais n\'est pas dans la liste autorisée. Rien ne le signale.', ['mid:SW1/SW2', 520], ['if:SW1/Gi0/1'], (X, c) => { hold(X, c, X.G.core('SW1'), 'VLAN 30 : absent de la liste', 0.1, 0.95, 'bad', { v: 30 }); c.cue('deny', 0.2); }],
    ['Le même natif aux deux bouts', 'Ici, 99 partout. S\'il différait, une trame sans étiquette changerait de VLAN en traversant.', ['mid:SW1/SW2', 460], ['if:SW1/Gi0/1', 'if:SW2/Gi0/1']]
  ]);
  tour('10-1', [
    ['Deux réseaux qui ne se parlent pas', 'PC1 est dans `192.168.10.0/24`, PC2 dans `192.168.20.0/24`. Le commutateur ne les reliera jamais.', undefined, ['d:PC1', 'd:PC2']],
    ['Un seul câble vers le routeur', 'Il en faudrait un par VLAN. Ou un trunk, et un routeur qui sait lire les étiquettes.', ['mid:SW1/R1', 520], ['if:SW1/Gi0/1', 'if:R1/Gi0/0']],
    ['Deux interfaces dans une', '`Gi0/0.10` et `Gi0/0.20` : deux sous-interfaces, chacune avec son VLAN et son adresse.', D({}, 'R1', 460), ['if:R1/Gi0/0']]
  ]);
  TOURS['10-9'] = X => { trip(X, talk(X, 'PC1', { dst: '192.168.20.21' }), { say: { 1: ['R1 change l\'étiquette', 'Le paquet entre par `Gi0/0.10` et ressort par `Gi0/0.20`, sur le même câble. L\'étiquette passe de 10 à 20.'] } }); const c = ch(X, 2.4, 'Deux fois le même câble', 'Tout ce qui passe d\'un VLAN à l\'autre fait l\'aller et le retour sur ce lien : c\'est lui qui sature en premier.', ['mid:SW1/R1', 520]); c.glow('if:R1/Gi0/0', 0.1, 0.9); };

  tour('11-1', [
    ['Quatre commutateurs en boucle', 'Si un câble casse, l\'autre côté prend le relais. Mais une boucle a un défaut.', undefined, ['d:SW1', 'd:SW2', 'd:SW4', 'd:SW3']],
    ['Sans protection, une diffusion tourne', 'Imagine le port bloqué ouvert. Chaque commutateur renvoie la trame au suivant, sans fin, et les copies se multiplient.', undefined, [], (X, c) => { const k = X.S.list('bk:')[0]; c.set(k, 1, 0, 0, 0.12); frame(X, c, ['SW1', 'SW2', 'SW4', 'SW3', 'SW1'], 'diffusion', 0.1, 0.5, 'bad', quiet); frame(X, c, ['SW1', 'SW2', 'SW4', 'SW3', 'SW1'], 'encore', 0.5, 0.95, 'bad', quiet); frame(X, c, ['SW1', 'SW3', 'SW4', 'SW2', 'SW1'], '', 0.3, 0.75, 'bad', quiet); c.cue('deny', 0.6); }, 4],
    ['Spanning Tree ferme un port', 'Un seul port bloqué suffit : il ne reste qu\'un chemin entre deux points. Le câble, lui, reste branché, en réserve.', undefined, [], (X, c) => { const k = X.S.list('bk:')[0]; c.set(k, 0, 1, 0.1, 0.5).cue('wall', 0.4).glow('if:' + k.slice(3), 0.2, 0.95); }]
  ]);
  tour('11-2', [
    ['L\'élection', 'Chacun annonce son identifiant : une priorité, puis son adresse MAC. Tous ont la même priorité, donc la plus petite MAC gagne.', undefined, ['d:SW1', 'd:SW2', 'd:SW3', 'd:SW4'], (X, c) => { board(X, c, 'identifiants', [R('SW1  32769  00aa.bb01…'), R('SW2  32769  00aa.bb02…'), R('SW3  32769  00aa.bb03…'), R('SW4  32769  00aa.bb00…', 'ok')], 0.05, 1); }, 4],
    ['SW4 est la racine', 'Tous ses ports transmettent. Les autres cherchent leur chemin le moins cher vers lui.', D({}, 'SW4', 520), ['d:SW4']],
    ['SW1 a deux chemins égaux', 'Il garde celui dont le voisin a le plus petit identifiant, SW2, et bloque l\'autre.', D({}, 'SW1', 560), X => X.S.list('bk:').map(k => 'if:' + k.slice(3))]
  ]);
  SNAPS['11-8'] = s => [run(s, '(geste) débrancher SW1 Gi0/3')];
  tour('11-8', [
    ['La racine est maintenant choisie', 'SW1, au centre du réseau, là où passe le trafic. Le hasard des adresses MAC avait désigné SW4.', D({}, 'SW1', 520), ['d:SW1']],
    ['Un câble tombe', 'SW2 perd son chemin direct vers la racine. Le port en réserve s\'ouvre, et tout passe par SW3.', undefined, [], (X, c) => { settle(X, c, X.snaps[0], 0.1, 0.7); c.cue('stop', 0.1); }, 3.2],
    ['Le câble revient', 'Spanning Tree remet le port en réserve. Personne n\'a rien eu à taper.', undefined, [], (X, c) => settle(X, c, X.ctx.after, 0.1, 0.7)]
  ]);
  tour('12-1', [
    ['Deux câbles, un seul qui sert', 'Deux liens parallèles forment une boucle. Spanning Tree en bloque un : la moitié du débit dort.', ['mid:SW1/SW2', 520], ['if:SW1/Gi0/1', 'if:SW1/Gi0/2'], (X, c) => { frame(X, c, ['SW1', 'SW2'], 'trafic', 0.1, 0.8); }],
    ['L\'idée', 'Présenter les deux câbles comme un seul lien. Plus de boucle, donc plus rien à bloquer.', undefined, ['if:SW2/Po1']]
  ]);
  SNAPS['12-7'] = s => [run(s, '(geste) débrancher SW1 Gi0/1')];
  tour('12-7', [
    ['Un lien, deux câbles', 'Le trafic se répartit entre eux, conversation par conversation.', ['mid:SW1/SW2', 520], X => X.S.list('po:'), (X, c) => { const w = X.S.wires.filter(z => z[0] === 'SW1' && z[2] === 'SW2'); w.forEach((z, i) => move(X, c, X.G.path(z), i ? 'PC2' : 'PC1', 0.1 + i * 0.1, 0.8, 'ok', quiet)); }],
    ['Un câble tombe', 'Le groupe continue sur l\'autre, sans coupure visible et sans nouveau calcul de Spanning Tree.', ['mid:SW1/SW2', 520], [], (X, c) => { settle(X, c, X.snaps[0], 0.1, 0.6); c.cue('stop', 0.1); }],
    ['Les mêmes réglages partout', 'Vitesse, duplex, VLAN, mode : un port différent des autres reste dehors.', ['mid:SW1/SW2', 520], [], (X, c) => settle(X, c, X.ctx.after, 0.1, 0.6)]
  ]);

  // --- 13 à 19 : le routage ---
  tour('13-1', [
    ['Un routeur, plusieurs réseaux', 'R1 a une interface dans chacun. Son travail : faire passer les paquets de l\'un à l\'autre.', D({}, 'R1', 560), ['if:R1/Gi0/0', 'if:R1/Gi0/1']],
    ['Sa mémoire est ce tableau', 'Un paquet arrive, il lit l\'adresse de destination, et cherche la ligne qui la contient.', X => B(X, 'R1', 'routes', 520), rt('R1'), (X, c) => frame(X, c, ['PC1', 'SW1', 'R1'], 'pour 10.0.0.2', 0, 0.5)]
  ]);
  tour('13-3', [
    ['`C` : branché', 'Le réseau entier de l\'interface. Le routeur peut y livrer directement.', X => B(X, 'R1', 'routes', 520), X => rowsOf(X, 'R1', 'routes', r => r.r.c === 'C')],
    ['`L` : lui-même', 'Sa propre adresse, en `/32` : un paquet pour elle est pour lui.', X => B(X, 'R1', 'routes', 520), X => rowsOf(X, 'R1', 'routes', r => r.r.c === 'L')],
    ['Les autres lettres', 'Elles disent qui a apporté la route.', undefined, [], (X, c) => { board(X, c, 'origine d\'une route', [R('S   statique, écrite à la main'), R('O   OSPF'), R('R   RIP'), R('D   EIGRP'), R('*   route par défaut')], 0.05, 1); }, 3.6]
  ]);
  TOURS['13-4'] = X => { trip(X, talk(X, 'PC1', { dst: '172.16.0.10' }), { say: { 1: ['R1 cherche, et ne trouve pas', 'Aucune ligne ne couvre `172.16.0.10`, et il n\'y a pas de route par défaut. Le paquet est jeté.'] } }); const c = ch(X, 2.4, 'R1 ne devine pas', 'R2, juste à côté, connaît ce réseau. Mais personne ne l\'a dit à R1.', D(X, 'R2', 560)); c.glow('d:R2', 0.1, 0.9); };
  SNAPS['13-7'] = s => [run(s, '(geste) débrancher R1 Gi0/1')];
  tour('13-7', [
    ['Le câble vers R2 est débranché', 'L\'interface tombe. Ses deux lignes quittent la table dans la seconde.', undefined, [], (X, c) => { settle(X, c, X.snaps[0], 0.1, 0.7); c.cue('stop', 0.1); }, 3],
    ['On le remet', 'Les lignes reviennent d\'elles-mêmes. Une route manquante cache souvent une interface éteinte.', undefined, [], (X, c) => settle(X, c, X.ctx.after, 0.1, 0.7)]
  ]);
  tour('14-1', [
    ['Le serveur est derrière R2', 'R1 connaît `192.168.1.0/24` et `10.0.0.0/30`. Pas `172.16.0.0/16`.', undefined, X => [...rowsOf(X, 'R1', 'routes'), 'd:SRV']],
    ['Une ligne à écrire', '« Pour `172.16.0.0/16`, donne à `10.0.0.2`. » R2 saura faire la suite.', ['mid:R1/R2', 560], ['if:R1/Gi0/1', 'if:R2/Gi0/1']]
  ]);
  SNAPS['14-7'] = s => { const x = N.copy(s); x.devs.R2.rt = []; return [x]; };
  TOURS['14-7'] = X => {
    const c = ch(X, 1.8, 'Imagine que R2 ne connaisse pas le retour', 'On lui retire sa route vers `192.168.1.0/24`. Rien d\'autre ne change.', D(X, 'R2', 460)); c.glow('d:R2', 0.1, 0.9); settle(X, c, X.snaps[0]);
    trip(X, N.talk(N.copy(X.snaps[0]), 'PC1', { proto: 'icmp', dst: '172.16.0.10' })); const z = ch(X, 2.6, 'La panne la plus trompeuse', 'Le message arrive, mais tu ne vois que `.....`. Vérifie toujours les deux sens. Ici, R2 a bien sa route.', X.F.home); settle(X, z, X.ctx.after); z.glow('d:R2', 0.2, 0.9);
  };
  tour('15-1', [
    ['Internet : près d\'un million de réseaux', 'R1 n\'a pas besoin de les connaître. Il n\'a qu\'une sortie : son opérateur.', undefined, ['d:NET', 'if:R1/Gi0/1']],
    ['`0.0.0.0/0` contient tout', 'Un masque de zéro bit : n\'importe quelle adresse correspond. Comme c\'est la ligne la moins précise, elle passe en dernier.', X => B(X, 'R1', 'routes', 520), rt('R1')]
  ]);
  SNAPS['15-6'] = s => { const x = N.copy(s); delete x.devs.R1.pat; return [x]; };
  TOURS['15-6'] = X => { const c0 = ch(X, 1.6, 'Et sans traduction d\'adresse ?', 'Ce routeur a déjà un NAT. Imagine qu\'on l\'oublie.', D(X, 'R1', 460)); settle(X, c0, X.snaps[0]); trip(X, N.talk(N.copy(X.snaps[0]), 'PC1', { proto: 'icmp', dst: '8.8.8.8' })); const c = ch(X, 2.4, 'La route seule ne suffit pas', 'Le paquet part bien, avec une adresse que personne ne sait joindre. La leçon 21 règle cela.', X.F.home); settle(X, c, X.ctx.after); c.glow('d:R1', 0.1, 0.9); };
  tour('16-1', [
    ['Deux chemins pour le même réseau', 'Vers `172.16.0.0/16` : tout droit par R2, ou par R3.', undefined, ['d:R2', 'd:R3']],
    ['Trois questions, dans cet ordre', 'La première qui départage arrête le choix.', undefined, [], (X, c) => { board(X, c, 'comment R1 choisit', [R('1. le réseau le plus précis'), R('2. la source la plus fiable (distance)'), R('3. le chemin le moins cher (métrique)')], 0.05, 1); }, 3.8]
  ]);
  tour('16-2', [
    ['Une note de confiance par source', 'Plus elle est petite, plus R1 y croit.', undefined, [], (X, c) => { board(X, c, 'distance administrative', [R('connectée     0', 'ok'), R('statique      1'), R('EIGRP        90'), R('OSPF        110'), R('RIP         120')], 0.05, 1); }, 3.8],
    ['Ici, la statique gagne', 'R1 apprend aussi ce réseau par OSPF. Mais 1 est plus petit que 110 : la ligne `S` occupe la table.', X => B(X, 'R1', 'routes', 520), X => rowsOf(X, 'R1', 'routes', r => r.r.net === '172.16.0.0')]
  ]);
  tour('16-8', [
    ['La distance compare des sources', 'La route de secours n\'est entrée que parce que l\'autre a disparu : 200 perdait contre 1.', X => B(X, 'R1', 'routes', 520), X => rowsOf(X, 'R1', 'routes', r => /^S/.test(r.r.c))],
    ['La métrique compare des chemins', 'Un nombre de sauts chez RIP, un coût chez OSPF. Comparer les deux n\'a pas de sens : c\'est la distance qui tranche.', undefined, [], (X, c) => { board(X, c, '[110/2]', [R('110  distance : confiance dans OSPF'), R('  2  métrique : coût du chemin')], 0.05, 1); }, 3.6]
  ]);
  tour('17-1', [
    ['Trois routeurs à la suite', 'R2 et R3 échangent déjà leurs routes. R1 ne connaît que son réseau.', undefined, ['d:R1', 'd:R2', 'd:R3']],
    ['Chacun répète ce qu\'il sait', 'Toutes les 30 secondes, un routeur RIP envoie sa table à ses voisins, avec un saut de plus.', ['mid:R2/R3', 560], [], (X, c) => { frame(X, c, ['R3', 'R2'], '172.16.0.0, 1 saut', 0.05, 0.45); frame(X, c, ['R2', 'R1'], '172.16.0.0, 2 sauts', 0.5, 0.95, 'warm'); }, 3.2]
  ]);
  tour('17-8', [
    ['Une panne met du temps à se savoir', 'Il faut jusqu\'à 180 secondes pour déclarer une route morte, puis prévenir de proche en proche.', undefined, [], (X, c) => { frame(X, c, ['R3', 'R2'], 'mise à jour', 0.05, 0.4); frame(X, c, ['R2', 'R1'], 'mise à jour', 0.5, 0.9); }],
    ['Quinze sauts, pas un de plus', 'À 16, le réseau est déclaré injoignable. C\'est ce qui arrête les boucles, et ce qui limite la taille.', X => B(X, 'R1', 'routes', 520), X => rowsOf(X, 'R1', 'routes', r => r.r.c === 'R')]
  ]);
  tour('18-1', [
    ['Chacun décrit ses liens', 'R2 annonce ses réseaux et leur coût. Tous les routeurs reçoivent la même description.', undefined, ['if:R2/Gi0/0', 'if:R2/Gi0/1', 'if:R2/Lo0']],
    ['Puis chacun calcule', 'Avec la carte complète, chaque routeur trouve seul le chemin le moins cher vers chaque réseau.', D({}, 'R2', 560), ['d:R1', 'd:R2']]
  ]);
  tour('18-2', [
    ['Une seule aire pour commencer', 'L\'aire 0 est obligatoire. Tout ce réseau tient dedans.', undefined, ['d:R1', 'd:R2']],
    ['Un nom unique par routeur', 'R2 s\'appelle `2.2.2.2`. Sans réglage, l\'IOS prend une adresse d\'interface, qui peut changer.', D({}, 'R2', 460), ['d:R2']]
  ]);
  tour('18-9', [
    ['Le masque, à l\'envers', 'Soustrais chaque nombre de 255.', undefined, [], (X, c) => { board(X, c, 'masque et masque inverse', [R('255.255.255.0     0.0.0.255    /24'), R('255.255.255.252   0.0.0.3      /30'), R('255.255.0.0       0.0.255.255  /16')], 0.05, 1); }, 3.6],
    ['Le côté des postes se tait', 'Sans `passive-interface`, un poste pourrait se faire passer pour un routeur et détourner le trafic.', I('R1', 'Gi0/0', 560), ['if:R1/Gi0/0'], (X, c) => { frame(X, c, ['PC2', 'SW1', 'R1'], 'Hello', 0.05, 0.5, 'warm'); hold(X, c, X.G.core('R1'), 'ignoré', 0.5, 0.95, 'bad'); }]
  ]);
  tour('19-1', [
    ['Bonjour, toutes les dix secondes', 'Chacun envoie un Hello et écoute l\'autre. Quatre Hello manqués, et le voisin est déclaré perdu.', ['mid:R1/R2', 560], [], (X, c) => { frame(X, c, ['R1', 'R2'], 'Hello, aire 0', 0.05, 0.45); frame(X, c, ['R2', 'R1'], 'Hello, aire 0', 0.5, 0.9); }, 3],
    ['Puis ils comparent leurs cartes', 'Quand les deux sont identiques, l\'état devient `FULL`.', ['mid:R1/R2', 560], X => [...rowsOf(X, 'R1', 'nbr'), 'd:R1', 'd:R2']]
  ]);
  tour('19-5', [
    ['Aucun voisin : quoi vérifier ?', 'Deux routeurs ne deviennent voisins que si tout ceci concorde.', undefined, [], (X, c) => { board(X, c, 'des deux côtés du câble', [R('même aire'), R('mêmes minuteries Hello et Dead'), R('même réseau, même masque'), R('interface non passive'), R('pas d\'ACL sur le protocole 89'), R('même MTU (sinon EXSTART)')], 0.05, 1); }, 4.2],
    ['Compare les deux bouts', '`show ip ospf interface`, sur chaque routeur : l\'erreur saute aux yeux quand on les lit côte à côte.', ['mid:R1/R2', 520], ['if:R1/Gi0/1', 'if:R2/Gi0/1']]
  ]);
  tour('19-7', [
    ['Le routeur écrit au lieu de router', 'Chaque message occupe le processeur et la console. Sur un réseau chargé, le terminal ne suit plus.', D({}, 'R1', 520), ['d:R1'], (X, c) => { [0, 1, 2, 3].forEach(i => c.send([X.G.core('R1'), [X.G.cli[0] + 1.6, X.L.front, 0.2]], i ? '' : 'OSPF-1 ADJ', i * 0.2, i * 0.2 + 0.3, 'warm')); }],
    ['`undebug all`, à garder sous la main', 'Tape-le avant même de lancer la mise au point : la flèche du haut le rappellera, même si l\'écran défile.', ['cli', 420], []]
  ]);

  // --- 20 à 27 : les services et les filtres ---
  const fake = X => { const s = N.copy(X.state), r = C.run('PC1> ipconfig /renew', s); return r.act.r; };
  tour('20-1', [
    ['Deux postes sans adresse', 'Ils viennent de démarrer. Sans adresse, ni site, ni imprimante, ni partage.', undefined, ['d:PC1', 'd:PC2']],
    ['Ils demandent à la cantonade', '« Quelqu\'un peut me donner une adresse ? » Pour l\'instant, R1 entend, mais n\'a rien à proposer.', undefined, [], (X, c) => { frame(X, c, ['PC1', 'SW1', 'R1'], 'une adresse ?', 0.05, 0.6, 'warm'); hold(X, c, X.G.core('R1'), 'rien à prêter', 0.6, 0.95, 'bad'); }]
  ]);
  tour('20-9', [
    ['Une diffusion ne passe pas un routeur', 'Si le serveur était derrière R1, sur un autre réseau, la demande du poste s\'arrêterait ici.', D({}, 'R1', 520), [], (X, c) => { frame(X, c, ['PC1', 'SW1', 'R1'], 'une adresse ?', 0.05, 0.55, 'warm'); hold(X, c, X.G.core('R1'), 'pas transmise', 0.55, 0.95, 'bad'); c.cue('deny', 0.57); }],
    ['Le relais', '`ip helper-address` : le routeur pose la question à la place du poste. C\'est la leçon 29.', I('R1', 'Gi0/0', 460), ['if:R1/Gi0/0']],
    ['Exclure avant de distribuer', 'Une adresse déjà prêtée ne se reprend pas : deux machines auraient la même.', X => B(X, 'R1', 'conf'), X => rowsOf(X, 'R1', 'conf', r => /excluded/.test(r.t))]
  ]);
  TOURS['21-1'] = X => { trip(X, talk(X, 'PC1', { dst: '93.184.216.34', proto: 'tcp', port: 80 }), { name: 'web' }); const c = ch(X, 2.6, 'Il faut une adresse connue de tous', 'R1 en a une, côté Internet : `203.0.113.1`. Il va la prêter à tous les postes.', I('R1', 'Gi0/1', 460)); c.glow('if:R1/Gi0/1', 0.1, 0.9); };
  TOURS['21-9'] = X => {
    const t = talk(X, 'PC1', { dst: '93.184.216.34', proto: 'tcp', port: 80 }); trip(X, t, { name: 'web' });
    const c = ch(X, 3.4, 'Deux noms pour le même poste', 'Vu de l\'intérieur, et vu d\'Internet.', X.F.home); board(X, c, 'vocabulaire', [R('inside local    192.168.1.21, le poste'), R('inside global   203.0.113.1, vu d\'Internet')], 0.05, 1);
    const z = ch(X, 2.4, 'Ne pas inverser les côtés', '`inside` vers les postes, `outside` vers l\'opérateur. À l\'envers, rien n\'est traduit et aucun message ne le dit.', D(X, 'R1', 520)); z.glow('if:R1/Gi0/0', 0.1, 0.5).glow('if:R1/Gi0/1', 0.5, 0.95);
  };
  tour('22-1', [
    ['Un videur avec une liste', 'Il lit de haut en bas et s\'arrête à la première ligne qui parle du paquet.', undefined, [], (X, c) => { board(X, c, 'une liste', [R('oui  192.168.1.50'), R('non  192.168.1.0/24', 'bad'), R('oui  tous'), R('non  tout le reste (invisible)', 'dim')], 0.05, 1); }, 3.8],
    ['Une ACL standard ne voit que l\'expéditeur', 'Ni la destination, ni le port. Place-la donc près de la destination, sinon elle bloque trop.', D({}, 'R1', 560), ['if:R1/Gi0/1']]
  ]);
  TOURS['22-8'] = X => { trip(X, talk(X, 'PC1', { dst: '172.16.0.10' })); trip(X, talk(X, 'PC2', { dst: '172.16.0.10' }), { noback: 1 }); const c = ch(X, 2.6, 'L\'ordre fait tout', 'Avec `permit any` en premier, plus rien ne serait refusé : les autres lignes ne seraient jamais lues.', B(X, 'R1', 'acl')); glowAll(c, rowsOf(X, 'R1', 'acl')); };
  tour('23-1', [
    ['Le web, et rien d\'autre', 'Les postes doivent joindre le serveur web, `10.0.0.10`, mais pas sa porte SSH.', undefined, ['d:WEB', 'd:PC1']],
    ['Quatre critères par règle', 'Source, destination, protocole, port. Une ACL étendue peut viser très précisément.', D({}, 'R1', 520), ['d:R1']],
    ['Au plus près de la source', 'À l\'entrée de `Gi0/0` : un paquet interdit est jeté tout de suite, sans traverser le réseau.', I('R1', 'Gi0/0', 460), ['if:R1/Gi0/0']]
  ]);
  TOURS['23-9'] = X => { trip(X, talk(X, 'PC1', { dst: '10.0.0.10', proto: 'tcp', port: 80 }), { noback: 1 }); trip(X, talk(X, 'PC1', { dst: '10.0.0.10', proto: 'tcp', port: 22 })); const c = ch(X, 2.6, 'Teste ce qui doit passer, et ce qui doit être refusé', 'Les deux. Et garde un accès par la console : une ACL mal écrite peut te couper l\'herbe sous le pied.', X.F.home); c.glow('fence:R1/Gi0/0/in', 0.1, 0.9); };
  tour('24-1', [
    ['Telnet : tout se lit', 'Le nom, le mot de passe, les commandes. Quiconque écoute le câble les voit passer.', undefined, [], (X, c) => { frame(X, c, ['PC1', 'SW1', 'R1'], 'password: Vty-2026', 0.05, 0.9, 'bad'); }],
    ['SSH : une enveloppe fermée', 'Le même échange, chiffré. Il lui faut une paire de clés, donc un nom complet pour l\'équipement.', undefined, ['d:R1'], (X, c) => { frame(X, c, ['PC1', 'SW1', 'R1'], 'x8#Kq…', 0.05, 0.9); }]
  ]);
  TOURS['24-10'] = X => { trip(X, talk(X, 'PC1', { dst: '192.168.1.1', proto: 'tcp', port: 23 }), { noback: 1, name: 'Telnet', say: { 1: ['La porte Telnet est fermée', 'La demande arrive, mais `transport input ssh` la fait refuser.'] } }); trip(X, talk(X, 'PC2', { dst: '192.168.1.1', proto: 'tcp', port: 22 }), { noback: 1, name: 'SSH', say: { 1: ['SSH est accepté', 'Le compte `admin` et son mot de passe sont demandés, dans une session chiffrée.'] } }); const c = ch(X, 2.4, 'Qui a le droit de frapper ?', 'Une ACL sur les lignes `vty`, avec `access-class`, réserve l\'accès au réseau d\'administration.', D(X, 'R1', 460)); c.glow('d:R1', 0.1, 0.9); };
  tour('25-1', [
    ['Une prise libre dans un couloir', 'N\'importe qui peut y brancher un ordinateur, et il est aussitôt dans le réseau.', undefined, ['d:PIRATE', 'if:SW1/Fa0/3']],
    ['Un port, une machine', 'Le commutateur peut retenir l\'adresse MAC attendue, et réagir si une autre se présente.', I('SW1', 'Fa0/1', 460), ['if:SW1/Fa0/1', 'd:PC1']]
  ]);
  SNAPS['25-9'] = s => { const x = N.copy(s); x.wires = x.wires.filter(w => w[0] !== 'PC1'); x.wires.push(['PIRATE', 'e', 'SW1', 'Fa0/1']); return [C.settle(x)]; };
  tour('25-9', [
    ['L\'intrus prend la place de PC1', 'Son adresse MAC n\'est pas celle qui est retenue : le commutateur coupe le port.', undefined, [], (X, c) => { settle(X, c, X.snaps[0], 0.05, 0.6); c.cue('deny', 0.6); }, 3.4],
    ['Retirer d\'abord la cause', 'On remet PC1. Sans cela, le port se couperait de nouveau dès son réveil.', undefined, [], (X, c) => settle(X, c, X.ctx.after, 0.1, 0.7), 3],
    ['Puis réveiller le port', '`shutdown`, puis `no shutdown`. Ou une remise en service automatique, avec `errdisable recovery`.', I('SW1', 'Fa0/1', 460), ['if:SW1/Fa0/1']]
  ]);
  tour('26-1', [
    ['De bas en haut', 'Vérifie chaque étage avant de monter : inutile de chercher une route si le câble est débranché.', undefined, [], (X, c) => { board(X, c, 'une question par étage', [R('1. câble    show interfaces'), R('2. VLAN     show vlan brief'), R('3. route    show ip route'), R('4. filtre   show access-lists')], 0.05, 1); }, 4],
    ['Un équipement à la fois', 'Pars du poste, avance vers le serveur. Le premier qui ne répond pas désigne l\'endroit de la panne.', undefined, ['d:PC1', 'd:SW1', 'd:R1', 'd:R2', 'd:SRV']]
  ]);
  tour('26-7', [
    ['CDP parle à tout le monde', 'Modèle, version, adresse : ces annonces partent aussi vers les ports où il ne faudrait pas.', D({}, 'R1', 560), [], (X, c) => { frame(X, c, ['R1', 'SW1'], 'je suis R1, IOS 15.7', 0.05, 0.9, 'warm'); }],
    ['Coupe-le vers l\'extérieur', '`no cdp enable`, sur le port de l\'opérateur ou du public. Garde-le entre tes équipements.', I('R1', 'Gi0/1', 460), ['if:R1/Gi0/1']]
  ]);
  tour('27-1', [
    ['Une liste avec un nom', '`WEB-ONLY` dit à quoi elle sert. `110` ne dit rien.', D({}, 'R1', 520), ['d:R1']],
    ['Et des lignes numérotées', 'On peut en retirer une, ou en glisser une entre deux autres, sans tout réécrire.', undefined, [], (X, c) => { board(X, c, 'WEB-ONLY', [R('10  permit tcp ... eq 443'), R('15  (une place libre)', 'dim'), R('20  permit tcp ... eq 80')], 0.05, 1); }, 3.6]
  ]);
  TOURS['27-9'] = X => { trip(X, talk(X, 'PC1', { dst: '10.0.0.10' })); const c = ch(X, 2.8, 'Le ping aussi est refusé', 'Personne ne l\'avait interdit exprès : la dernière règle l\'attrape. Liste d\'abord tout ce dont le réseau a besoin.', B(X, 'R1', 'acl')); glowAll(c, rowsOf(X, 'R1', 'acl')); };

  // --- 28 à 37 ---
  tour('28-1', [
    ['Une seule porte de sortie', 'PC1 n\'a qu\'une passerelle. Si ce routeur tombe, il est coupé du monde, même avec un second routeur à côté.', undefined, ['d:PC1', 'd:R1', 'd:R2']],
    ['Une adresse sans propriétaire', '`192.168.10.1` flotte entre les deux. R2 la porte pour l\'instant.', ['vip', 520], ['vip', 'd:R2']]
  ]);
  SNAPS['28-7'] = s => [run(s, '(geste) débrancher R1 Gi0/1')];
  tour('28-7', [
    ['R1 tombe', 'R2 n\'entend plus ses messages. Au bout de dix secondes, il prend l\'adresse virtuelle.', undefined, [], (X, c) => { settle(X, c, X.snaps[0], 0.1, 0.8); c.cue('stop', 0.1); }, 3.4],
    ['Le poste n\'a rien vu', 'Même passerelle, même adresse MAC virtuelle : ses paquets passent simplement par R2.', undefined, ['vip', 'd:PC1'], (X, c) => { frame(X, c, ['PC1', 'SW1', 'R2', 'SW2', 'SRV'], 'pour SRV', 0.05, 0.9); }],
    ['R1 revient', 'Avec `preempt` et une priorité plus haute, il reprend sa place.', undefined, ['vip'], (X, c) => settle(X, c, X.ctx.after, 0.1, 0.8)]
  ]);
  TOURS['29-1'] = X => { lease(X, fake(X), X.state); const c = ch(X, 2.4, 'La diffusion s\'arrête au routeur', 'Le serveur est de l\'autre côté de R1 : il n\'a jamais entendu la question.', D(X, 'DHCP', 560)); c.glow('d:DHCP', 0.1, 0.5).glow('if:R1/Gi0/1', 0.4, 0.95); };
  SNAPS['29-9'] = s => [run(s, 'PC1> ipconfig /renew')];
  TOURS['29-9'] = X => { lease(X, fake(X), X.snaps[0]); const c = ch(X, 2.6, 'Le port fiable fait toute la différence', 'Sans lui, la proposition du vrai serveur serait jetée comme celle de l\'intrus : plus personne n\'aurait d\'adresse.', I('SW1', 'Gi0/24', 520)); settle(X, c, X.ctx.after); c.glow('if:SW1/Gi0/24', 0.1, 0.9); };
  tour('30-1', [
    ['Trente secondes d\'attente', 'Au branchement, le commutateur écoute d\'abord : et s\'il y avait une boucle derrière ce port ?', I('SW1', 'Fa0/5', 460), ['if:SW1/Fa0/5'], (X, c) => { board(X, c, 'STP classique', [R('écoute          15 s'), R('apprentissage   15 s'), R('transmission', 'ok')], 0.05, 1); }, 3.8],
    ['Trop long pour un poste', 'Il demande son adresse dès le démarrage, n\'obtient rien, et croit que le réseau est en panne.', D({}, 'PC5', 520), ['d:PC5'], (X, c) => { frame(X, c, ['PC5', 'SW1'], 'une adresse ?', 0.05, 0.55, 'warm'); hold(X, c, X.G.core('SW1'), 'pas encore', 0.55, 0.95, 'bad'); }]
  ]);
  SNAPS['30-9'] = s => { const x = N.copy(s); x.wires = x.wires.filter(w => w[0] !== 'PC5'); x.wires.push(['PETIT', 'Fa0/1', 'SW1', 'Fa0/5']); return [C.settle(x)]; };
  tour('30-9', [
    ['Quelqu\'un branche un petit switch', 'Il envoie un BPDU, comme tout commutateur. La garde coupe le port avant qu\'une boucle se forme.', undefined, [], (X, c) => { settle(X, c, X.snaps[0], 0.05, 0.5); c.cue('deny', 0.55); }, 3.4],
    ['Le poste revient', 'On remet PC5. PortFast pour la vitesse, BPDU Guard pour la sûreté : toujours les deux.', undefined, [], (X, c) => settle(X, c, X.ctx.after, 0.1, 0.7), 3]
  ]);
  tour('31-1', [
    ['Trois serveurs au service du réseau', 'L\'heure, les journaux, la supervision.', undefined, ['d:NTP', 'd:LOGS', 'd:SUP']],
    ['Sans heure commune, pas d\'enquête', 'R1 dit 12:04, SW1 dit 03:17 : impossible de savoir quel événement a causé l\'autre.', undefined, ['d:R1', 'd:SW1'], (X, c) => { board(X, c, 'la même panne, deux journaux', [R('R1    12:04:31  lien coupé'), R('SW1   03:17:08  lien coupé', 'bad')], 0.05, 1); }, 3.6]
  ]);
  tour('31-9', [
    ['La clé voyage en clair', 'SNMP v2c l\'envoie dans chaque demande. Une écoute suffit pour la voler.', undefined, ['d:SUP'], (X, c) => { frame(X, c, ['SUP', 'SW1', 'R1'], 'Sup3r-Cle-2026', 0.05, 0.9, 'bad'); }],
    ['La version 3', 'Des utilisateurs, une vérification, un chiffrement. C\'est elle qu\'il faut utiliser quand l\'outil la connaît.', D({}, 'R1', 460), ['d:R1']]
  ]);
  tour('32-1', [
    ['PC1 attend une annonce', 'En IPv6, le routeur se présente et donne le préfixe du réseau. Le poste en déduit son adresse.', undefined, ['d:PC1', 'if:R1/Gi0/1']],
    ['R1 ne route pas encore l\'IPv6', 'Une adresse sur `Gi0/0`, vers R2, mais aucun paquet ne passerait d\'une interface à l\'autre.', D({}, 'R1', 520), ['if:R1/Gi0/0']]
  ]);
  tour('32-9', [
    ['Deux réseaux côte à côte', 'IPv4 et IPv6 ont chacun leur table, leurs voisins et leurs filtres.', X => B(X, 'R1', 'routes6', 520), X => rowsOf(X, 'R1', 'routes6')],
    ['Une ACL IPv4 ne voit pas l\'IPv6', 'Tu fermes la porte d\'un côté, l\'autre reste ouverte. Il faut une `ipv6 access-list`.', I('R1', 'Gi0/0', 520), ['if:R1/Gi0/0'], (X, c) => { frame(X, c, ['R2', 'R1'], 'IPv6, non filtré', 0.05, 0.9, 'warm'); }]
  ]);
  tour('33-1', [
    ['Il travaille sans adresse', 'PC1 et Admin se parlent à travers lui. Un commutateur n\'a besoin d\'aucune adresse IP pour cela.', undefined, ['d:SW1']],
    ['Mais comment s\'y connecter ?', 'Admin ne peut pas ouvrir de session : il n\'y a pas d\'adresse à viser. Il faut se déplacer avec un câble console.', D({}, 'ADMIN', 560), ['d:ADMIN'], (X, c) => { frame(X, c, ['ADMIN', 'SW1'], 'SSH vers… ?', 0.05, 0.6, 'warm'); hold(X, c, X.G.core('SW1'), 'pas d\'adresse', 0.6, 0.95, 'bad'); }],
    ['Une interface sans câble', 'La `SVI` : une adresse posée dans un VLAN, à l\'intérieur du commutateur.', D({}, 'SW1', 460), ['d:SW1']]
  ]);
  SNAPS['33-8'] = s => [run(s, 'no ip default-gateway')];
  TOURS['33-8'] = X => {
    const c = ch(X, 1.8, 'Imagine l\'oubli de la passerelle', 'On retire la ligne `ip default-gateway`, puis PC1 essaie, depuis un autre réseau.', X.F.home); settle(X, c, X.snaps[0]);
    trip(X, N.talk(N.copy(X.snaps[0]), 'PC1', { proto: 'icmp', dst: '192.168.99.2' })); const z = ch(X, 2.6, 'De près oui, de loin non', 'Admin, dans le même VLAN, y arrive toujours. Ce symptôme désigne presque toujours la passerelle. On la remet.', X.F.home); settle(X, z, X.ctx.after); z.glow('d:ADMIN', 0.1, 0.9);
  };
  tour('34-1', [
    ['Trois VLAN sur SW1', 'Il est serveur VTP du domaine `PROD`. Sa liste en est à la révision 38 : 38 changements.', X => B(X, 'SW1', 'vtp'), X => rowsOf(X, 'SW1', 'vtp')],
    ['Un switch d\'occasion attend', 'Il n\'est pas encore branché. Il porte le même nom de domaine, et une autre liste.', X => B(X, 'SW2', 'vtp'), X => rowsOf(X, 'SW2', 'vtp')]
  ]);
  SNAPS['34-3'] = s => [run(s, '(geste) rebrancher SW1 Gi0/1')];
  tour('34-3', [
    ['Révision 52 contre 38', 'Compare les deux chiffres avant de toucher au câble.', undefined, X => [...rowsOf(X, 'SW1', 'vtp', r => r.s === 'r'), ...rowsOf(X, 'SW2', 'vtp', r => r.s === 'r')]],
    ['Imagine qu\'on le branche', 'SW1 recopie la liste la plus « récente ». Les VLAN 10, 20 et 30 disparaissent.', undefined, [], (X, c) => { settle(X, c, X.snaps[0], 0.05, 0.7); c.cue('deny', 0.7); }, 3.6],
    ['PC1 et PC2 sont coupés', 'Leurs ports sont restés dans les VLAN 10 et 20, qui n\'existent plus.', undefined, ['d:PC1', 'd:PC2'], (X, c) => { frame(X, c, ['PC1', 'SW1'], 'quelqu\'un ?', 0.05, 0.5, 'warm'); hold(X, c, X.G.core('SW1'), 'VLAN inconnu', 0.5, 0.95, 'bad'); }],
    ['On n\'a rien branché', 'Retour à la situation de départ. On va d\'abord neutraliser ce commutateur.', undefined, ['d:SW2'], (X, c) => settle(X, c, X.ctx.after, 0.05, 0.6)]
  ], ['Vérifie la révision avant de brancher', 'Un simple câble peut effacer les VLAN de tout un site.']);
  tour('34-7', [
    ['Chacun sa liste', 'En mode transparent, SW2 ne suit personne et n\'impose rien.', X => B(X, 'SW2', 'vtp'), X => rowsOf(X, 'SW2', 'vtp', r => r.s === 'm' || r.s === 'r')],
    ['Un script à la place de VTP', 'Un outil comme Ansible écrit les mêmes VLAN partout, montre le changement avant, et sait revenir en arrière.', undefined, ['d:SW1', 'd:SW2']]
  ]);
  tour('34-8', [
    ['Effacer la configuration ne suffit pas', 'Les VLAN et la révision ne sont pas dedans : ils sont dans `vlan.dat`, un fichier à part de la mémoire flash.', D({}, 'SW2', 520), ['d:SW2'], (X, c) => { board(X, c, 'mémoire flash de SW-OCCASION', [R('config.text    write erase l\'efface'), R('vlan.dat       toujours là', 'bad')], 0.05, 1); }, 3.8],
    ['Les bons gestes', '`delete flash:vlan.dat`, puis redémarrer. Ou le mode transparent, comme ici.', X => B(X, 'SW2', 'vtp'), X => rowsOf(X, 'SW2', 'vtp', r => r.s === 'r')]
  ]);
  tour('35-1', [
    ['PC5 cherche la passerelle', '« Qui a `192.168.10.1` ? » La question part à tout le monde.', undefined, [], (X, c) => flood(X, c, 'PC5', 0, 0.95, 'qui a .1 ?')],
    ['PC7 ment', '« C\'est moi. » PC5 le croit, sans rien vérifier.', undefined, [], (X, c) => { frame(X, c, ['PC7', 'SW1', 'PC5'], '.1, c\'est moi', 0.05, 0.9, 'bad'); }],
    ['Tout passe désormais par PC7', 'Il lit le trafic de PC5, puis le transmet au vrai routeur. Personne ne s\'en aperçoit.', undefined, ['d:PC7'], (X, c) => { frame(X, c, ['PC5', 'SW1', 'PC7', 'SW1', 'R1'], 'mot de passe…', 0.05, 0.95, 'bad'); }, 3.2]
  ]);
  tour('35-8', [
    ['L\'usurpation échoue', 'PC7 annonce `192.168.10.1`. La table dit que son adresse est `192.168.10.37` : message jeté.', undefined, X => rowsOf(X, 'SW1', 'bind', r => /\.37 /.test(r.t)), (X, c) => { frame(X, c, ['PC7', 'SW1'], '.1, c\'est moi', 0.05, 0.45, 'warm'); hold(X, c, X.G.core('SW1'), 'faux', 0.45, 0.95, 'bad'); c.cue('deny', 0.47); }],
    ['L\'imprimante aussi', 'Son adresse est fixe : elle n\'a rien demandé au DHCP, donc elle n\'est pas dans la table. Il faut l\'y ajouter à la main.', X => B(X, 'SW1', 'bind', 520), ['pn:SW1/bind']]
  ]);
  tour('36-1', [
    ['Deux aires, un routeur entre elles', 'À gauche de R2, l\'aire 0. À droite, l\'aire 1. R2 a une interface dans chacune : c\'est l\'`ABR`.', D({}, 'R2', 600), ['d:R2']],
    ['Chaque aire garde sa carte', 'Une panne dans l\'aire 1 ne fait recalculer que l\'aire 1.', undefined, ['if:R2/Gi0/0', 'if:R2/Gi0/2']]
  ]);
  tour('36-3', [
    ['Type 1 : je me décris', 'Un par routeur, dans chaque aire où il a une interface.', X => B(X, 'R1', 'lsa', 520), X => rowsOf(X, 'R1', 'lsa', r => /type 1/.test(r.t)), (X, c) => { frame(X, c, ['R2', 'R1'], 'type 1 : mes liens', 0.1, 0.9); }],
    ['Type 2 : je décris le segment', 'Sur le câble entre R1 et R2, un seul des deux parle pour tous : le routeur désigné.', X => B(X, 'R1', 'lsa', 520), X => rowsOf(X, 'R1', 'lsa', r => /type 2/.test(r.t))]
  ]);
  tour('36-4', [
    ['Type 3 : un résumé', 'R2 dit à R1 : « ces réseaux, passe par moi ». Pas un mot sur ce qu\'il y a derrière.', X => B(X, 'R1', 'lsa', 520), X => rowsOf(X, 'R1', 'lsa', r => r.sum), (X, c) => { frame(X, c, ['R2', 'R1'], 'type 3 : 172.16.0.0/24', 0.05, 0.9); }],
    ['R1 n\'a pas la carte de l\'aire 1', 'Moins de lignes à garder, moins de calculs. Dans sa table, ces routes portent `IA`, pour inter-aires.', X => B(X, 'R1', 'routes', 520), X => rowsOf(X, 'R1', 'routes', r => /IA/.test(r.r.c))]
  ]);
  tour('36-7', [
    ['Une route venue d\'ailleurs', 'Une sortie vers Internet, un autre protocole : le routeur qui l\'injecte dans OSPF est un ASBR.', D({}, 'R2', 560), ['d:R2'], (X, c) => { board(X, c, 'les types à connaître', [R('1  un routeur se décrit'), R('2  un segment, par son DR'), R('3  un réseau d\'une autre aire'), R('4  où trouver l\'ASBR'), R('5  une route venue d\'ailleurs')], 0.05, 1); }, 4.2],
    ['Il traverse toutes les aires', 'Le type 5 est transmis partout, sauf dans les aires configurées pour le refuser.', undefined, ['d:R1', 'd:R2']]
  ]);
  tour('36-8', [
    ['L\'aire 0 est le carrefour', 'Une aire 2 branchée derrière l\'aire 1 n\'échangerait rien avec le reste, même avec des voisins `FULL`.', undefined, ['if:R1/Gi0/1', 'if:R2/Gi0/1']],
    ['Un résumé trop large', '`172.16.0.0/16` couvre 256 réseaux, et deux seulement existent. Le trafic pour les autres vient jusqu\'à R2, pour rien.', X => B(X, 'R1', 'routes', 520), X => rowsOf(X, 'R1', 'routes', r => /IA/.test(r.r.c))]
  ]);
  const outer = { outer: true };
  tour('37-1', [
    ['Un câble imaginaire', 'R1 et R2 se croient voisins. En réalité, leurs paquets traversent Internet dans une autre enveloppe.', ['tun', 620], ['tun'], (X, c) => { const a = X.G.core('R1'), b = X.G.core('R2'); move(X, c, [a, [a[0], a[1], 3.2], [b[0], b[1], 3.2], b], '192.168.1.21 → 172.16.0.10', 0.05, 0.95, 'ok', outer); }, 3],
    ['L\'enveloppe prend de la place', 'Le lien accepte 1500 octets. Enveloppe déduite, il en reste 1476 pour GRE, et 1400 sur ce chemin.', ['path', 460], ['arch', 'path']]
  ]);
  tour('37-2', [
    ['Les petits passent', 'Un ping, une ouverture de session : quelques dizaines d\'octets.', ['tun', 620], [], (X, c) => { const a = X.G.core('R1'), b = X.G.core('R2'); move(X, c, [a, [a[0], a[1], 3.2], [b[0], b[1], 3.2], b], '84 octets', 0.05, 0.9, 'ok', { size: 1300 }); }],
    ['Les gros se perdent', 'Une page web arrive en paquets pleins : ils sont trop grands pour le passage. Le navigateur attend, sans message.', ['path', 520], ['path'], (X, c) => { const a = X.G.core('R1'), b = X.G.core('R2'), s = [b[0] - 3.8, b[1], 3.2]; move(X, c, [a, [a[0], a[1], 3.2], s], '1476 octets', 0.05, 0.6, 'ok', { size: 1476, quiet: 1 }); hold(X, c, s, 'trop gros', 0.6, 1, 'bad', { size: 1476 }); c.cue('deny', 0.62); }]
  ]);
  tour('37-9', [
    ['TCP est réglé', 'Les deux machines s\'entendent sur des segments de 1360 octets : leurs paquets passent sous l\'arche.', ['tun', 620], ['arch'], (X, c) => { const a = X.G.core('R1'), b = X.G.core('R2'); move(X, c, [a, [a[0], a[1], 3.2], [b[0], b[1], 3.2], b], '1400 octets', 0.05, 0.9, 'ok', { size: 1400 }); }],
    ['Le reste compte sur l\'ICMP', '« Trop gros, réduis » : ce message vient des routeurs du chemin. Si tes ACL le jettent, l\'expéditeur ne saura jamais.', ['path', 520], ['path'], (X, c) => { const a = X.G.core('R1'), b = X.G.core('R2'), s = [b[0] - 3.8, b[1], 3.2]; move(X, c, [s, [a[0], a[1], 3.2], a], 'trop gros, réduis', 0.1, 0.9, 'warm'); }]
  ]);
})();
