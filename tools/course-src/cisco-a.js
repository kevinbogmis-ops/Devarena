// Cisco IOS, leçons 1 à 13. AUCUN équipement Cisco n'est disponible : toutes les sorties sont des SORTIES D'EXEMPLE écrites à la main
// au format IOS (hôte « SW1 »/« R1 »), signalées comme telles dans l'introduction du module.
const S = (say, cmd, out, x = {}) => ({ say, cmd, out, ...x });
const T = (say) => ({ say });
const L = (...a) => a.join('\n');
module.exports = [
{
  t: "Le CLI IOS et ses modes", goal: "Naviguer entre les modes utilisateur, privilégié et de configuration.",
  init: { equip: ["R1 : mode utilisateur (R1>)"], liens: [], table: [] },
  steps: [
    T("Un routeur ou un commutateur Cisco se pilote en ligne de commande (**CLI**, système **IOS**). La commande disponible dépend du **mode** dans lequel on se trouve, et l'**invite** (le texte avant le curseur) l'indique."),
    S("**Mode utilisateur** (`R1>`) : consultation limitée. `enable` passe en **mode privilégié** (`R1#`) : tous les `show`, et la porte d'entrée de la configuration.", "enable", "", { z: { equip: ["R1 : mode privilégié (R1#)"] }, title: "enable" }),
    S("**Mode de configuration globale** (`R1(config)#`) : on y modifie la configuration de l'équipement. `configure terminal` s'abrège `conf t`.", "configure terminal", "Enter configuration commands, one per line.  End with CNTL/Z.", { alt: ["conf t"], z: { equip: ["R1 : configuration globale (R1(config)#)"] }, title: "configure terminal" }),
    S("De là, on entre dans un **sous-mode** : ici, celui d'une interface (`R1(config-if)#`).", "interface gigabitethernet0/0", "", { alt: ["interface g0/0", "int g0/0", "interface gi0/0"], z: { equip: ["R1 : sous-mode interface (R1(config-if)#)"] }, title: "Sous-mode" }),
    S("`exit` remonte d'un niveau ; `end` (ou Ctrl+Z) revient directement au mode privilégié.", "end", "", { z: { equip: ["R1 : mode privilégié (R1#)"] }, title: "end" }),
    S("`disable` quitte le mode privilégié, `exit` ferme la session.", "disable", "", { z: { equip: ["R1 : mode utilisateur (R1>)"] }, title: "disable" }),
    T("**Piège** : une commande tapée dans le mauvais mode donne `% Invalid input detected`. Regarde toujours l'invite : `>` utilisateur, `#` privilégié, `(config)#` configuration.")
  ],
  recap: ["`>` utilisateur, `#` privilégié, `(config)#` configuration, `(config-if)#` interface.", "`enable`, `configure terminal`, `exit`, `end`, `disable`.", "L'invite dit où on est."],
  quiz: [["Quelle invite indique le mode privilégié ?", ["R1#", "R1>", "R1(config)#", "R1(config-if)#"], "Le # signale le mode privilégié."], ["Quelle commande revient directement au mode privilégié ?", ["end", "exit", "disable", "back"], "exit ne remonte que d'un niveau."]]
},
{
  t: "L'aide contextuelle et les raccourcis", goal: "Utiliser ? et la touche Tab pour trouver une commande sans la connaître.",
  init: { equip: ["R1#"], liens: [], table: [] },
  steps: [
    T("Pas besoin de tout mémoriser : l'IOS vous guide. Le point d'interrogation `?` liste les commandes possibles à l'endroit où vous êtes, sans appuyer sur Entrée."),
    S("Seul, `?` liste toutes les commandes du mode (ici un extrait).", "?", L("Exec commands:", "  clear       Reset functions", "  configure   Enter configuration mode", "  copy        Copy from one file to another", "  ping        Send echo messages", "  show        Show running system information", "  traceroute  Trace route to destination"), { title: "Toutes les commandes" }),
    S("`show ?` liste les sous-commandes de `show` : on avance mot par mot.", "show ?", L("  arp        ARP table", "  clock      Display the system clock", "  interfaces Interface status and configuration", "  ip         IP information", "  running-config Current operating configuration", "  version    System hardware and software status"), { title: "Sous-commandes" }),
    S("Collé à un début de mot, `?` liste les commandes qui commencent par ces lettres.", "sh?", "show  shutdown", { title: "Compléter" }),
    T("**Abréviations** : l'IOS accepte toute abréviation **non ambiguë** : `sh run` = `show running-config`, `conf t`, `int g0/0`. **Tab** complète le mot."),
    S("Une commande incomplète ou ambiguë est signalée.", "show ip", "% Incomplete command.", { title: "Incomplète" }),
    S("Une commande inconnue pointe l'erreur avec `^`.", "shw ip route", L("shw ip route", " ^", "% Invalid input detected at '^' marker."), { title: "Invalide" }),
    T("**Piège** : abréger à l'excès est ambigu (`s` ne suffit pas : `show`, `ssh`…). Retiens aussi `Ctrl+A` (début de ligne), `Ctrl+E` (fin), `↑` (commande précédente).")
  ],
  recap: ["`?` aide à chaque endroit ; Tab complète.", "Abréviations non ambiguës acceptées.", "Messages : Incomplete command, Invalid input, Ambiguous command."],
  quiz: [["Quel symbole liste les commandes possibles ?", ["?", "!", "#", "Tab seul"], "Il s'utilise sans valider."], ["`% Incomplete command` signifie…", ["Il manque des arguments", "La commande n'existe pas", "Mode incorrect", "Droit refusé"], "Complète avec `?`."]]
},
{
  t: "Configuration de base d'un équipement", goal: "Nommer l'équipement, protéger l'accès privilégié et afficher une bannière.",
  init: { equip: ["Router (nom par défaut)"], liens: [], table: [] },
  steps: [
    T("Premier réflexe sur un équipement neuf : lui donner un **nom** et **verrouiller l'accès**. On est en mode de configuration globale (`conf t`)."),
    S("`hostname` change le nom (visible dans l'invite).", "hostname R1", "", { z: { equip: ["R1"] }, title: "Nommer" }),
    S("`enable secret` protège le mode privilégié par un mot de passe **haché** (MD5/scrypt) : jamais lisible dans la configuration.", "enable secret Pass-Fort-2026", "", { z: { equip: ["R1", "enable secret : défini (haché)"] }, title: "Le secret" }),
    S("Sur la console, on exige aussi un mot de passe.", "line console 0", "", { z: { equip: ["R1", "enable secret : défini (haché)", "console : mot de passe"] }, title: "La console" }),
    S("Puis `password` et `login` activent la demande.", "password Console-2026", "", { title: "Mot de passe console" }),
    S("`login` exige l'authentification sur cette ligne.", "login", "", { title: "Activer" }),
    S("`banner motd` affiche un message d'avertissement légal à la connexion.", "banner motd #Acces reserve aux personnes autorisees#", "", { title: "Bannière" }),
    T("**Piège** : `enable password` (sans `secret`) est **en clair** dans la configuration ; préfère toujours `enable secret`. Et `service password-encryption` n'applique qu'un chiffrement faible (type 7), réversible.")
  ],
  recap: ["`hostname`, `enable secret`, `line console 0` + `password` + `login`, `banner motd`.", "`enable secret` est haché ; `enable password` est en clair.", "Le chiffrement type 7 est réversible."],
  quiz: [["Quelle commande protège le mode privilégié ?", ["enable secret", "enable password", "line secret", "login enable"], "secret est haché."], ["Que fait `login` sur une ligne ?", ["Exige l'authentification", "Ferme la session", "Efface le mot de passe", "Active SSH"], "Sans lui, `password` n'est pas demandé."]]
},
{
  t: "Sauvegarder et lire la configuration", goal: "Distinguer running-config et startup-config et sauvegarder son travail.",
  init: { equip: ["running-config : modifiée", "startup-config : ancienne"], liens: [], table: [] },
  steps: [
    T("L'équipement garde **deux** configurations : la **running-config** (en mémoire vive, active maintenant, perdue au redémarrage) et la **startup-config** (en mémoire non volatile, chargée au démarrage). Une modification ne persiste que si on la **copie**."),
    S("`show running-config` affiche la configuration active (extrait).", "show running-config", L("Building configuration...", "", "Current configuration : 612 bytes", "!", "hostname R1", "!", "enable secret 9 $9$x7eJ…", "!", "interface GigabitEthernet0/0", " no ip address", " shutdown", "!", "line con 0", " password Console-2026", " login", "!", "end"), { alt: ["show run", "sh run"], title: "Configuration active" }),
    S("`copy running-config startup-config` sauvegarde (abrégé `wr` aussi).", "copy running-config startup-config", L("Destination filename [startup-config]?", "Building configuration...", "[OK]"), { alt: ["copy run start", "write memory", "wr"], z: { equip: ["running-config : sauvegardée", "startup-config : à jour"] }, title: "Sauvegarder" }),
    S("`show startup-config` relit celle qui sera chargée au prochain démarrage.", "show startup-config", L("Using 612 out of 262144 bytes", "!", "hostname R1", "!", "end"), { alt: ["show start"], title: "La configuration de démarrage" }),
    S("`show running-config | include` filtre la sortie : indispensable sur de grosses configurations.", "show running-config | include hostname", "hostname R1", { alt: ["show run | include hostname", "show run | i hostname"], title: "Filtrer" }),
    S("`show version | include uptime` indique depuis quand l'équipement tourne : utile pour repérer un redémarrage inattendu. (`erase startup-config` puis `reload` le remet à zéro : destructif, à ne jamais lancer par réflexe.)", "show version | include uptime", "R1 uptime is 3 hours, 12 minutes", { title: "Informations système" }),
    T("**Piège** : oublier de sauvegarder est l'erreur classique : après une coupure de courant, la configuration revient à l'ancienne. Sauvegarde dès que ça fonctionne, et conserve une copie hors équipement (TFTP, SCP).")
  ],
  recap: ["running-config (active) vs startup-config (au démarrage).", "`copy running-config startup-config` (ou `wr`).", "`| include`, `| section`, `| begin` pour filtrer."],
  quiz: [["Où est stockée la configuration qui survit au redémarrage ?", ["startup-config", "running-config", "la RAM", "le cache"], "La running-config est perdue au reboot."], ["Quelle commande sauvegarde ?", ["copy running-config startup-config", "save config", "write terminal", "backup running"], "Abrégée `wr` ou `copy run start`."]]
},
{
  t: "Configurer une interface", goal: "Attribuer une adresse IP à une interface et l'activer.",
  init: { equip: ["R1 : g0/0 shutdown, sans adresse"], liens: [], table: [] },
  steps: [
    T("Sur un routeur, une interface est **éteinte** (`shutdown`) par défaut et n'a pas d'adresse. Il faut l'adresser et l'allumer. On entre en mode d'interface."),
    S("On choisit l'interface.", "interface gigabitethernet0/0", "", { alt: ["interface g0/0", "int g0/0"], title: "Sélectionner" }),
    S("`ip address` donne l'adresse et le **masque** (notation décimale chez Cisco).", "ip address 192.168.1.1 255.255.255.0", "", { z: { equip: ["R1 : g0/0 192.168.1.1/24, shutdown"] }, title: "Adresser" }),
    S("`description` documente le lien : précieux six mois plus tard.", "description LAN-Utilisateurs", "", { title: "Décrire" }),
    S("`no shutdown` active l'interface : l'IOS affiche les changements d'état.", "no shutdown", L("%LINK-3-UPDOWN: Interface GigabitEthernet0/0, changed state to up", "%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/0, changed state to up"), { alt: ["no shut"], z: { equip: ["R1 : g0/0 192.168.1.1/24, up/up"] }, title: "Activer" }),
    S("Retour en mode privilégié, on vérifie l'état.", "do show ip interface brief", L("Interface              IP-Address      OK? Method Status                Protocol", "GigabitEthernet0/0     192.168.1.1     YES manual up                    up", "GigabitEthernet0/1     unassigned      YES unset  administratively down down"), { title: "Vérifier" }),
    T("**Piège** : `no` devant une commande l'**annule** (`no shutdown` allume, `no ip address` retire l'adresse). `administratively down` = éteinte volontairement ; `down/down` = le câble est absent ou l'autre bout éteint.")
  ],
  recap: ["`interface`, `ip address <ip> <masque>`, `description`, `no shutdown`.", "`no` annule une commande.", "`administratively down` = shutdown ; `down/down` = pas de lien."],
  quiz: [["Que fait `no shutdown` ?", ["Active l'interface", "Supprime l'adresse", "Efface la configuration", "Redémarre"], "Elle est éteinte par défaut sur un routeur."], ["`administratively down` signifie…", ["Éteinte par l'administrateur", "Câble débranché", "Panne matérielle", "Mauvaise adresse"], "C'est un `shutdown`."]]
},
{
  t: "Vérifier avec show : les commandes essentielles", goal: "Lire show ip interface brief, show interfaces et show version.",
  init: { equip: ["R1 : g0/0 up/up, g0/1 down/down"], liens: [], table: [] },
  steps: [
    T("Les commandes `show` sont tes yeux. Quatre à connaître par cœur."),
    S("**`show ip interface brief`** : une ligne par interface, adresse, état. Le premier réflexe de diagnostic.", "show ip interface brief", L("Interface              IP-Address      OK? Method Status                Protocol", "GigabitEthernet0/0     192.168.1.1     YES manual up                    up", "GigabitEthernet0/1     10.0.0.1        YES manual down                  down", "Serial0/0/0            unassigned      YES unset  administratively down down"), { alt: ["show ip int brief", "sh ip int br"], title: "Vue d'ensemble" }),
    S("**`show interfaces`** : le détail d'une interface (MAC, MTU, bande passante, compteurs d'erreurs).", "show interfaces gigabitethernet0/0", L("GigabitEthernet0/0 is up, line protocol is up", "  Hardware is iGbE, address is 0011.2233.4401 (bia 0011.2233.4401)", "  Internet address is 192.168.1.1/24", "  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec,", "     reliability 255/255, txload 1/255, rxload 1/255", "  Encapsulation ARPA, loopback not set", "  Keepalive set (10 sec)", "  5 minute input rate 1000 bits/sec, 2 packets/sec", "     324 packets input, 48614 bytes, 0 no buffer", "     0 runts, 0 giants, 0 throttles", "     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored", "     703 packets output, 62737 bytes, 0 underruns", "     0 output errors, 0 collisions, 2 interface resets"), { alt: ["show interface g0/0", "sh int g0/0"], title: "Détail" }),
    S("**`show version`** : modèle, version d'IOS, durée de fonctionnement, mémoire, registre de configuration.", "show version", L("Cisco IOS Software, C2900 Software (C2900-UNIVERSALK9-M), Version 15.7(3)M, RELEASE SOFTWARE (fc2)", "Technical Support: http://www.cisco.com/techsupport", "", "R1 uptime is 3 hours, 12 minutes", "System returned to ROM by power-on", "System image file is \"flash0:c2900-universalk9-mz.SPA.157-3.M.bin\"", "", "Cisco CISCO2911/K9 (revision 1.0) with 491520K/32768K bytes of memory.", "3 Gigabit Ethernet interfaces", "Configuration register is 0x2102"), { title: "Version" }),
    S("**`show clock`** : l'heure ; vérifie qu'elle est juste avant de lire des journaux.", "show clock", "*12:04:31.512 UTC Thu Dec 10 2026", { title: "L'heure" }),
    T("**Piège** : dans `show interfaces`, des **erreurs CRC** ou des **collisions** qui augmentent indiquent un problème physique (câble, duplex incompatible), pas de configuration IP.")
  ],
  recap: ["`show ip interface brief` : état d'ensemble.", "`show interfaces` : détail et compteurs ; `show version` : matériel et IOS.", "CRC/collisions = problème physique."],
  quiz: [["Quelle commande résume l'état des interfaces ?", ["show ip interface brief", "show running-config", "show clock", "show flash"], "Une ligne par interface."], ["Des erreurs CRC croissantes évoquent…", ["Un problème de câble ou de duplex", "Une mauvaise route", "Un DNS faux", "Une ACL"], "C'est de la couche 1-2."]]
},
{
  t: "Le commutateur et la table d'adresses MAC", goal: "Comprendre comment un switch apprend et utilise les adresses MAC.",
  init: { equip: ["SW1 : table MAC vide"], liens: ["PC1 → SW1 Fa0/1", "PC2 → SW1 Fa0/2"], table: [] },
  steps: [
    T("Un **commutateur** (switch) relie des machines dans un réseau local et transmet chaque trame **uniquement** vers la bonne machine, contrairement à un répéteur. Il apprend à qui appartient chaque port en lisant l'adresse MAC **source** des trames reçues."),
    T("Trois comportements : **apprendre** (associer MAC source ↔ port), **transférer** (si la MAC destination est connue, envoyer sur ce seul port), **inonder** (si elle est inconnue ou si c'est une diffusion, envoyer sur tous les autres ports)."),
    S("`show mac address-table` affiche ce que le switch a appris : une MAC, son VLAN et son port.", "show mac address-table", L("          Mac Address Table", "-------------------------------------------", "", "Vlan    Mac Address       Type        Ports", "----    -----------       --------    -----", "   1    0050.7966.6800    DYNAMIC     Fa0/1", "   1    0050.7966.6801    DYNAMIC     Fa0/2", "Total Mac Addresses for this criterion: 2"), { z: { table: ["0050.7966.6800 → Fa0/1", "0050.7966.6801 → Fa0/2"] }, title: "La table" }),
    S("Les entrées **dynamiques** expirent après 300 s d'inactivité par défaut ; `clear mac address-table dynamic` les efface.", "clear mac address-table dynamic", "", { z: { table: [] }, title: "Effacer" }),
    S("Après un nouvel échange, le switch réapprend.", "show mac address-table count", L("Mac Entries for Vlan 1:", "---------------------------", "Dynamic Address Count  : 2", "Static  Address Count  : 0", "Total Mac Address Space Available: 8000"), { title: "Compter" }),
    T("**Piège** : une MAC qui **change de port** à répétition indique une boucle ou une usurpation. Et un switch dont la table est saturée (attaque *MAC flooding*) se met à inonder tous les ports : d'où la sécurité de port (leçon 25).")
  ],
  recap: ["Le switch apprend les MAC sources, transfère aux MAC connues et inonde sinon.", "`show mac address-table`, `clear mac address-table dynamic`.", "Entrées dynamiques : 300 s par défaut."],
  quiz: [["Que fait un switch d'une MAC destination inconnue ?", ["Il inonde tous les autres ports", "Il rejette la trame", "Il la renvoie à l'émetteur", "Il demande au routeur"], "Il découvre ainsi où se trouve la machine."], ["Comment apprend-il ?", ["Par les MAC sources des trames reçues", "Par DHCP", "Par DNS", "Par saisie manuelle uniquement"], "Chaque trame le renseigne."]]
},
{
  t: "VLAN : créer et affecter des ports", goal: "Créer des VLAN et y placer des ports d'accès.",
  init: { equip: ["SW1 : VLAN 1 seul"], liens: [], table: [] },
  steps: [
    T("Un **VLAN** découpe un switch en réseaux logiques étanches (comptabilité, serveurs, invités). Un port d'**accès** appartient à **un** VLAN. Par défaut, tous les ports sont dans le VLAN 1."),
    S("On crée le VLAN 10 et on le nomme.", "vlan 10", "", { z: { equip: ["SW1 : VLAN 1, VLAN 10"] }, title: "Créer" }),
    S("Le nom documente l'usage.", "name COMPTA", "", { title: "Nommer" }),
    S("On revient en configuration globale pour créer un second VLAN.", "vlan 20", "", { title: "Un second" }),
    S("Nom du VLAN 20.", "name SERVEURS", "", { z: { equip: ["SW1 : VLAN 1, 10 COMPTA, 20 SERVEURS"] }, title: "Nommer" }),
    S("On place le port Fa0/1 en mode **accès** dans le VLAN 10.", "interface fastethernet0/1", "", { alt: ["interface f0/1", "int fa0/1"], title: "Un port" }),
    S("`switchport mode access` fixe le rôle, `switchport access vlan` l'affectation.", "switchport mode access", "", { title: "Mode accès" }),
    S("Affectation au VLAN 10.", "switchport access vlan 10", "", { z: { equip: ["SW1 : Fa0/1 → VLAN 10"] }, title: "Affecter" }),
    S("`show vlan brief` vérifie : chaque VLAN et ses ports.", "do show vlan brief", L("VLAN Name                             Status    Ports", "---- -------------------------------- --------- -------------------------------", "1    default                          active    Fa0/2, Fa0/3, Fa0/4, Gi0/1", "10   COMPTA                           active    Fa0/1", "20   SERVEURS                         active", "1002 fddi-default                     act/unsup", "1003 token-ring-default               act/unsup", "1004 fddinet-default                  act/unsup", "1005 trnet-default                    act/unsup"), { title: "Vérifier" }),
    T("**Piège** : un port affecté à un VLAN **qui n'existe pas** est inactif. Et deux machines de VLAN différents ne communiquent **pas** sans routeur (leçon 10).")
  ],
  recap: ["`vlan N` + `name`, puis `switchport mode access` + `switchport access vlan N`.", "`show vlan brief` pour vérifier.", "Un VLAN = un réseau IP distinct ; inter-VLAN = routeur."],
  quiz: [["Quelle commande affecte un port à un VLAN ?", ["switchport access vlan 10", "vlan 10 port Fa0/1", "set vlan 10", "access-vlan 10"], "En mode d'interface."], ["VLAN par défaut de tous les ports ?", ["VLAN 1", "VLAN 0", "VLAN 10", "Aucun"], "D'où l'intérêt de les déplacer."]]
},
{
  t: "Trunk 802.1Q : plusieurs VLAN sur un lien", goal: "Faire circuler plusieurs VLAN entre deux commutateurs.",
  init: { equip: ["SW1 ⇄ SW2 : lien Gi0/1"], liens: ["VLAN 10 et 20 à transporter"], table: [] },
  steps: [
    T("Deux switchs qui hébergent les mêmes VLAN doivent les échanger. Plutôt qu'un câble par VLAN, un seul lien **trunk** transporte tous les VLAN, chacun **étiqueté** dans la trame (standard **802.1Q**)."),
    S("Sur chaque switch, on configure le port inter-switchs.", "interface gigabitethernet0/1", "", { alt: ["interface g0/1", "int gi0/1"], title: "Le port" }),
    S("`switchport mode trunk` passe le port en trunk (sur certains modèles anciens, il faut d'abord `switchport trunk encapsulation dot1q`).", "switchport mode trunk", "", { z: { liens: ["Gi0/1 : trunk"] }, title: "Trunk" }),
    S("On limite aux VLAN utiles : bonne pratique de sécurité et de performance.", "switchport trunk allowed vlan 10,20", "", { title: "Limiter" }),
    S("Le **VLAN natif** est le seul à passer **sans étiquette** (1 par défaut) ; on le change et on l'accorde des deux côtés.", "switchport trunk native vlan 99", "", { title: "VLAN natif" }),
    S("`show interfaces trunk` vérifie : mode, encapsulation, VLAN autorisés et actifs.", "do show interfaces trunk", L("Port        Mode         Encapsulation  Status        Native vlan", "Gi0/1       on           802.1q         trunking      99", "", "Port        Vlans allowed on trunk", "Gi0/1       10,20", "", "Port        Vlans allowed and active in management domain", "Gi0/1       10,20", "", "Port        Vlans in spanning tree forwarding state and not pruned", "Gi0/1       10,20"), { title: "Vérifier" }),
    T("**Piège** : un **VLAN natif différent** aux deux extrémités provoque des erreurs et peut ouvrir une faille de sécurité (VLAN hopping). Et un VLAN absent de la liste autorisée **ne traverse pas** le trunk.")
  ],
  recap: ["Trunk 802.1Q : un lien, plusieurs VLAN étiquetés.", "`switchport mode trunk`, `trunk allowed vlan`, `trunk native vlan`.", "VLAN natif identique des deux côtés ; `show interfaces trunk`."],
  quiz: [["Que transporte un trunk ?", ["Plusieurs VLAN étiquetés 802.1Q", "Un seul VLAN", "Du trafic non IP", "Uniquement du STP"], "Chaque trame porte son étiquette."], ["Que faire pour limiter les VLAN d'un trunk ?", ["switchport trunk allowed vlan", "vlan limit", "trunk filter", "no vlan"], "Seuls les VLAN listés passent."]]
},
{
  t: "Routage inter-VLAN (router-on-a-stick)", goal: "Permettre à deux VLAN de communiquer via un seul lien de routeur.",
  init: { equip: ["SW1 ⇄ R1 (trunk)", "VLAN 10 : 192.168.10.0/24", "VLAN 20 : 192.168.20.0/24"], liens: [], table: [] },
  steps: [
    T("Deux VLAN sont deux réseaux IP distincts : pour qu'ils communiquent, il faut un **routeur**. Avec un seul câble (en **trunk**) entre routeur et switch, on crée sur le routeur une **sous-interface** par VLAN : c'est le **router-on-a-stick**."),
    S("D'abord, la sous-interface du VLAN 10. Son numéro est libre (on le fait coïncider avec le VLAN).", "interface gigabitethernet0/0.10", "", { alt: ["interface g0/0.10", "int g0/0.10"], title: "Sous-interface 10" }),
    S("`encapsulation dot1q` associe la sous-interface au VLAN 10 (étiquette 802.1Q).", "encapsulation dot1q 10", "", { title: "Encapsulation" }),
    S("Son adresse est la **passerelle** des machines du VLAN 10.", "ip address 192.168.10.1 255.255.255.0", "", { z: { equip: ["R1 g0/0.10 : 192.168.10.1/24 (VLAN 10)"] }, title: "Passerelle VLAN 10" }),
    S("Même chose pour le VLAN 20.", "interface gigabitethernet0/0.20", "", { alt: ["interface g0/0.20", "int g0/0.20"], title: "Sous-interface 20" }),
    S("Encapsulation du VLAN 20.", "encapsulation dot1q 20", "", { title: "Encapsulation" }),
    S("Passerelle du VLAN 20.", "ip address 192.168.20.1 255.255.255.0", "", { z: { equip: ["R1 g0/0.10 : 192.168.10.1/24 (VLAN 10)", "R1 g0/0.20 : 192.168.20.1/24 (VLAN 20)"] }, title: "Passerelle VLAN 20" }),
    S("L'interface physique doit être **allumée** (sans adresse). On contrôle les routes connectées.", "do show ip route connected", L("      192.168.10.0/24 is variably subnetted, 2 subnets, 2 masks", "C        192.168.10.0/24 is directly connected, GigabitEthernet0/0.10", "L        192.168.10.1/32 is directly connected, GigabitEthernet0/0.10", "      192.168.20.0/24 is variably subnetted, 2 subnets, 2 masks", "C        192.168.20.0/24 is directly connected, GigabitEthernet0/0.20", "L        192.168.20.1/32 is directly connected, GigabitEthernet0/0.20"), { alt: ["show ip route connected"], title: "Vérifier" }),
    T("**Piège** : le port du switch vers le routeur doit être en **trunk**, et chaque PC doit avoir **la sous-interface de son VLAN comme passerelle**. Un trunk unique est un goulot d'étranglement : les gros réseaux utilisent un switch de niveau 3.")
  ],
  recap: ["Une sous-interface par VLAN : `encapsulation dot1q N` + adresse (la passerelle).", "Lien routeur-switch en trunk.", "Switch L3 pour les gros volumes."],
  quiz: [["Que configure `encapsulation dot1q 20` ?", ["La sous-interface pour le VLAN 20", "Un trunk entre switchs", "Une ACL", "Le DHCP"], "Elle étiquette le trafic du VLAN 20."], ["Quelle est la passerelle des PC du VLAN 10 ?", ["L'adresse de la sous-interface .10", "L'adresse du switch", "Celle du VLAN 20", "Aucune"], "C'est l'adresse du routeur dans ce VLAN."]]
},
{
  t: "Spanning Tree : éviter les boucles", goal: "Comprendre pourquoi STP bloque certains ports et lire son état.",
  init: { equip: ["SW1, SW2, SW3 reliés en triangle"], liens: [], table: [] },
  steps: [
    T("Relier des switchs en boucle (pour la redondance) est dangereux : une diffusion **tourne indéfiniment** et paralyse le réseau (*tempête de diffusion*). Le protocole **STP** (Spanning Tree) conserve les liens redondants mais **bloque** ce qu'il faut pour obtenir une topologie **sans boucle**, et les débloque en cas de panne."),
    T("Fonctionnement : les switchs **élisent un pont racine** (*root bridge*) au plus petit identifiant (priorité puis MAC). Chaque autre switch retient son meilleur chemin vers la racine ; les autres ports passent en **blocage**."),
    S("`show spanning-tree` montre la racine (`Root ID`), ce switch (`Bridge ID`) et le rôle/l'état de chaque port. Ici, `Gi0/3` mène à la racine et `Gi1/0` est en **blocage** (`Altn BLK`).", "show spanning-tree vlan 1", L("VLAN0001", "  Spanning tree enabled protocol ieee", "  Root ID    Priority    32769", "             Address     fa16.3e57.336f", "             Cost        8", "             Port        4 (GigabitEthernet0/3)", "             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec", "", "  Bridge ID  Priority    32769  (priority 32768 sys-id-ext 1)", "             Address     fa16.3e77.b50c", "", "Interface           Role Sts Cost      Prio.Nbr Type", "------------------- ---- --- --------- -------- --------------------------------", "Gi0/2               Desg FWD 4         128.3    Shr", "Gi0/3               Root FWD 4         128.4    Shr", "Gi1/0               Altn BLK 4         128.5    Shr"), { title: "Lire STP" }),
    S("Le résumé compte les ports par état, et rappelle le mode : `pvst`, l'ancienne version lente.", "show spanning-tree summary", L("Switch is in pvst mode", "Root bridge for: none", "", "Name                   Blocking Listening Learning Forwarding STP Active", "---------------------- -------- --------- -------- ---------- ----------", "VLAN0001                     1         0        0          2          3"), { title: "Résumé" }),
    S("On choisit **le switch qui doit être la racine** (le plus central) en lui donnant la priorité la plus basse.", "spanning-tree vlan 1 root primary", "", { alt: ["spanning-tree vlan 1 priority 4096"], title: "Choisir la racine" }),
    S("`spanning-tree mode rapid-pvst` active la version rapide (RSTP) : convergence en secondes plutôt qu'en 30-50 s.", "spanning-tree mode rapid-pvst", "", { title: "Mode rapide" }),
    T("**Piège** : laisser l'élection au hasard peut désigner un vieux switch périphérique comme racine, et tout le trafic passe par un chemin absurde. Fixe la racine volontairement, et active **PortFast** + **BPDU guard** sur les ports vers les PC.")
  ],
  recap: ["STP bloque des liens pour éviter les boucles et les débloque en cas de panne.", "Un pont racine est élu (plus petite priorité).", "`show spanning-tree`, `spanning-tree vlan N root primary`, mode rapid-pvst."],
  quiz: [["À quoi sert STP ?", ["Empêcher les boucles de couche 2", "Chiffrer les trames", "Distribuer des IP", "Router les VLAN"], "Il garde la redondance sans boucle."], ["Comment est élu le pont racine ?", ["Plus petit identifiant (priorité, puis MAC)", "Le plus récent", "Le plus rapide", "Au hasard"], "On peut forcer le résultat par la priorité."]]
},
{
  t: "EtherChannel : agréger des liens", goal: "Regrouper plusieurs câbles en un seul lien logique plus rapide et redondant.",
  init: { equip: ["SW1 ⇄ SW2 : Gi0/1 et Gi0/2"], liens: [], table: [] },
  steps: [
    T("Deux câbles entre deux switchs devraient doubler la bande passante, mais STP en bloque un. Un **EtherChannel** regroupe plusieurs liens physiques en **un seul lien logique** (`Port-channel`) : débit additionné, et si un câble tombe, le lien reste actif."),
    S("On sélectionne les deux ports en une fois avec `range`.", "interface range gigabitethernet0/1 - 2", "", { alt: ["interface range g0/1 - 2", "int range gi0/1 - 2"], title: "Les deux ports" }),
    S("`channel-group` crée le groupe 1. Le mode `active` négocie avec **LACP** (standard IEEE) ; `desirable` utilise PAgP (propriétaire Cisco) ; `on` force sans négociation.", "channel-group 1 mode active", "Creating a port-channel interface Port-channel 1", { z: { equip: ["Po1 = Gi0/1 + Gi0/2 (LACP)"] }, title: "Créer le groupe" }),
    S("Les paramètres du lien (trunk, VLAN) se règlent ensuite sur l'interface **Port-channel**, pas sur les ports membres.", "interface port-channel 1", "", { alt: ["int po1"], title: "Interface logique" }),
    S("Le trunk s'applique au lien logique.", "switchport mode trunk", "", { title: "Trunk" }),
    S("`show etherchannel summary` : `SU` = couche 2 et en service ; `P` = port dans le groupe.", "do show etherchannel summary", L("Flags:  D - down        P - bundled in port-channel", "        I - stand-alone s - suspended", "        R - Layer3      S - Layer2", "        U - in use      N - not in use, no aggregation", "", "Number of channel-groups in use: 1", "Number of aggregators:           1", "", "Group  Port-channel  Protocol    Ports", "------+-------------+-----------+-----------------------------------------------", "1      Po1(SU)         LACP      Gi0/1(P)       Gi0/2(P)"), { title: "Vérifier" }),
    T("**Piège** : les deux extrémités doivent avoir des **paramètres identiques** (vitesse, duplex, VLAN, mode de négociation compatible : `active`/`passive` oui, `on` avec `active` non). Un port membre mal configuré passe en `I` (isolé) ou `s` (suspendu).")
  ],
  recap: ["EtherChannel : plusieurs liens en un seul logique (Port-channel).", "`channel-group N mode active` (LACP) ; configurer l'interface Port-channel.", "Paramètres identiques des deux côtés ; `show etherchannel summary`."],
  quiz: [["Quel protocole standard négocie un EtherChannel ?", ["LACP", "PAgP", "STP", "CDP"], "PAgP est propriétaire Cisco."], ["Où configure-t-on le trunk d'un EtherChannel ?", ["Sur l'interface Port-channel", "Sur chaque port membre séparément", "Sur le routeur", "Nulle part"], "Elle représente le lien logique."]]
},
{
  t: "La table de routage d'un routeur", goal: "Lire show ip route et comprendre la signification de chaque ligne.",
  init: { equip: ["R1 : g0/0 192.168.1.1/24, g0/1 10.0.0.1/30"], liens: [], table: ["C 192.168.1.0/24", "C 10.0.0.0/30"] },
  steps: [
    T("Un **routeur** relie des réseaux IP différents. Pour chaque paquet, il consulte sa **table de routage** : « pour aller vers tel réseau, je sors par telle interface ou j'envoie à tel routeur voisin (*next hop*) »."),
    S("`show ip route` affiche la table. Le code à gauche indique **l'origine** de la route.", "show ip route", L("Codes: L - local, C - connected, S - static, R - RIP, O - OSPF, D - EIGRP", "       * - candidate default", "", "Gateway of last resort is not set", "", "      10.0.0.0/8 is variably subnetted, 2 subnets, 2 masks", "C        10.0.0.0/30 is directly connected, GigabitEthernet0/1", "L        10.0.0.1/32 is directly connected, GigabitEthernet0/1", "      192.168.1.0/24 is variably subnetted, 2 subnets, 2 masks", "C        192.168.1.0/24 is directly connected, GigabitEthernet0/0", "L        192.168.1.1/32 is directly connected, GigabitEthernet0/0"), { alt: ["show ip route", "sh ip ro"], title: "La table" }),
    T("**`C`** : réseau **directement connecté** (adresse d'une interface). **`L`** : adresse **locale** du routeur lui-même (/32). **`S`** : route **statique**, **`O`** : apprise par **OSPF**, **`R`** : par **RIP**, **`D`** : par EIGRP."),
    T("`Gateway of last resort is not set` : aucune **route par défaut** : le routeur ignore tout réseau non listé et **jette** le paquet."),
    S("`show ip route 192.168.1.0` détaille une destination précise.", "show ip route 192.168.1.0", L("Routing entry for 192.168.1.0/24", "  Known via \"connected\", distance 0, metric 0 (connected)", "  Routing Descriptor Blocks:", "  * directly connected, via GigabitEthernet0/0", "      Route metric is 0, traffic share count is 1"), { title: "Une route précise" }),
    S("`show ip route connected` ne garde que les routes de ce type.", "show ip route connected", L("      10.0.0.0/8 is variably subnetted, 2 subnets, 2 masks", "C        10.0.0.0/30 is directly connected, GigabitEthernet0/1", "L        10.0.0.1/32 is directly connected, GigabitEthernet0/1", "      192.168.1.0/24 is variably subnetted, 2 subnets, 2 masks", "C        192.168.1.0/24 is directly connected, GigabitEthernet0/0", "L        192.168.1.1/32 is directly connected, GigabitEthernet0/0"), { title: "Filtrer" }),
    T("**Piège** : une route `C` n'apparaît que si l'interface est **up/up** **et** adressée. Une interface éteinte fait disparaître son réseau de la table, donc de la connectivité.")
  ],
  recap: ["`show ip route` : C connecté, L local, S statique, O OSPF, R RIP, D EIGRP.", "« Gateway of last resort not set » = pas de route par défaut.", "Une interface down retire sa route C."],
  quiz: [["Que signifie le code `S` ?", ["Route statique", "Route connectée", "Route OSPF", "Route locale"], "Définie par l'administrateur."], ["Quand une route `C` apparaît-elle ?", ["Quand l'interface est up/up et adressée", "Toujours", "Quand OSPF tourne", "Quand une ACL existe"], "Il faut un lien actif."]]
}
];
