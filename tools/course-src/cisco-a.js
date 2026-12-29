// Cisco IOS, leçons 1 à 13. Les sorties ne sont pas écrites ici : elles viennent du simulateur (voir cisco-states.js), car aucun équipement
// Cisco n'était disponible. Leur mise en forme suit de vrais relevés (projet public ntc-templates).
const S = (say, cmd, x = {}) => ({ say, cmd, ...x });
const T = (say) => ({ say });
module.exports = [
{
  t: "Le CLI IOS et ses modes", goal: "Naviguer entre les modes utilisateur, privilégié et de configuration.",  steps: [
    T("Un routeur ou un commutateur Cisco se pilote en ligne de commande (**CLI**, système **IOS**). La commande disponible dépend du **mode** dans lequel on se trouve, et l'**invite** (le texte avant le curseur) l'indique."),
    S("**Mode utilisateur** (`R1>`) : consultation limitée. `enable` passe en **mode privilégié** (`R1#`) : tous les `show`, et la porte d'entrée de la configuration.", "enable", { title: "enable" }),
    S("**Mode de configuration globale** (`R1(config)#`) : on y modifie la configuration de l'équipement. `configure terminal` s'abrège `conf t`.", "configure terminal", { alt: ["conf t"], title: "configure terminal" }),
    S("De là, on entre dans un **sous-mode** : ici, celui d'une interface (`R1(config-if)#`).", "interface gigabitethernet0/0", { alt: ["interface g0/0", "int g0/0", "interface gi0/0"], title: "Sous-mode" }),
    S("`exit` redescend d'une marche ; `end` (ou Ctrl+Z) revient directement au mode privilégié.", "end", { title: "end" }),
    S("`disable` quitte le mode privilégié, `exit` ferme la session.", "disable", { title: "disable" }),
    T("**Piège** : une commande tapée dans le mauvais mode donne `% Invalid input detected`. Regarde toujours l'invite : `>` utilisateur, `#` privilégié, `(config)#` configuration.")
  ],
  recap: ["`>` utilisateur, `#` privilégié, `(config)#` configuration, `(config-if)#` interface.", "`enable`, `configure terminal`, `exit`, `end`, `disable`.", "L'invite dit où on est."],
  quiz: [["Quelle invite indique le mode privilégié ?", ["R1#", "R1>", "R1(config)#", "R1(config-if)#"], "Le # signale le mode privilégié."], ["Quelle commande revient directement au mode privilégié ?", ["end", "exit", "disable", "back"], "exit ne remonte que d'un niveau."]]
},
{
  t: "L'aide contextuelle et les raccourcis", goal: "Utiliser ? et la touche Tab pour trouver une commande sans la connaître.",  steps: [
    T("Pas besoin de tout mémoriser : l'IOS vous guide. Le point d'interrogation `?` liste les commandes possibles à l'endroit où vous êtes, sans appuyer sur Entrée."),
    S("Seul, `?` liste toutes les commandes du mode (ici un extrait).", "?", { title: "Toutes les commandes" }),
    S("`show ?` liste les sous-commandes de `show` : on avance mot par mot.", "show ?", { title: "Sous-commandes" }),
    S("Collé à un début de mot, `?` liste les commandes qui commencent par ces lettres (ici encore, un extrait).", "co?", { title: "Compléter" }),
    T("**Abréviations** : l'IOS accepte toute abréviation **non ambiguë** : `sh run` = `show running-config`, `conf t`, `int g0/0`. **Tab** complète le mot."),
    S("Une commande incomplète ou ambiguë est signalée.", "show ip", { title: "Incomplète" }),
    S("Une commande inconnue pointe l'erreur avec `^`.", "shw ip route", { title: "Invalide" }),
    T("**Piège** : abréger à l'excès est ambigu (`s` ne suffit pas : `show`, `ssh`…). Retiens aussi `Ctrl+A` (début de ligne), `Ctrl+E` (fin), `↑` (commande précédente).")
  ],
  recap: ["`?` aide à chaque endroit ; Tab complète.", "Abréviations non ambiguës acceptées.", "Messages : Incomplete command, Invalid input, Ambiguous command."],
  quiz: [["Quel symbole liste les commandes possibles ?", ["?", "!", "#", "Tab seul"], "Il s'utilise sans valider."], ["`% Incomplete command` signifie…", ["Il manque des arguments", "La commande n'existe pas", "Mode incorrect", "Droit refusé"], "Complète avec `?`."]]
},
{
  t: "Configuration de base d'un équipement", goal: "Nommer l'équipement, protéger l'accès privilégié et afficher une bannière.",  steps: [
    T("Premier réflexe sur un équipement neuf : lui donner un **nom** et **verrouiller l'accès**. On est en mode de configuration globale (`conf t`)."),
    S("`hostname` change le nom (visible dans l'invite).", "hostname R1", { title: "Nommer" }),
    S("`enable secret` protège le mode privilégié par un mot de passe **haché** (MD5/scrypt) : jamais lisible dans la configuration.", "enable secret Pass-Fort-2026", { title: "Le secret" }),
    S("Sur la console, on exige aussi un mot de passe.", "line console 0", { title: "La console" }),
    S("Puis `password` et `login` activent la demande.", "password Console-2026", { title: "Mot de passe console" }),
    S("`login` exige l'authentification sur cette ligne.", "login", { title: "Activer" }),
    S("`banner motd` affiche un message d'avertissement légal à la connexion.", "banner motd #Acces reserve aux personnes autorisees#", { title: "Bannière" }),
    T("**Piège** : `enable password` (sans `secret`) est **en clair** dans la configuration ; préfère toujours `enable secret`. Et `service password-encryption` n'applique qu'un chiffrement faible (type 7), réversible.")
  ],
  recap: ["`hostname`, `enable secret`, `line console 0` + `password` + `login`, `banner motd`.", "`enable secret` est haché ; `enable password` est en clair.", "Le chiffrement type 7 est réversible."],
  quiz: [["Quelle commande protège le mode privilégié ?", ["enable secret", "enable password", "line secret", "login enable"], "secret est haché."], ["Que fait `login` sur une ligne ?", ["Exige l'authentification", "Ferme la session", "Efface le mot de passe", "Active SSH"], "Sans lui, `password` n'est pas demandé."]]
},
{
  t: "Sauvegarder et lire la configuration", goal: "Distinguer running-config et startup-config et sauvegarder son travail.",  steps: [
    T("L'équipement garde **deux** configurations : la **running-config** (en mémoire vive, active maintenant, perdue au redémarrage) et la **startup-config** (en mémoire non volatile, chargée au démarrage). Une modification ne persiste que si on la **copie**."),
    S("`show running-config` affiche la configuration active (extrait).", "show running-config", { alt: ["show run", "sh run"], title: "Configuration active" }),
    S("`copy running-config startup-config` sauvegarde (abrégé `wr` aussi).", "copy running-config startup-config", { alt: ["copy run start", "write memory", "wr"], title: "Sauvegarder" }),
    S("`show startup-config` relit celle qui sera chargée au prochain démarrage.", "show startup-config", { alt: ["show start"], title: "La configuration de démarrage" }),
    S("`show running-config | include` filtre la sortie : indispensable sur de grosses configurations.", "show running-config | include hostname", { alt: ["show run | include hostname", "show run | i hostname"], title: "Filtrer" }),
    S("`show version | include uptime` indique depuis quand l'équipement tourne : utile pour repérer un redémarrage inattendu. (`erase startup-config` puis `reload` le remet à zéro : destructif, à ne jamais lancer par réflexe.)", "show version | include uptime", { title: "Informations système" }),
    T("**Piège** : oublier de sauvegarder est l'erreur classique : après une coupure de courant, la configuration revient à l'ancienne. Sauvegarde dès que ça fonctionne, et conserve une copie hors équipement (TFTP, SCP).")
  ],
  recap: ["running-config (active) vs startup-config (au démarrage).", "`copy running-config startup-config` (ou `wr`).", "`| include`, `| section`, `| begin` pour filtrer."],
  quiz: [["Où est stockée la configuration qui survit au redémarrage ?", ["startup-config", "running-config", "la RAM", "le cache"], "La running-config est perdue au reboot."], ["Quelle commande sauvegarde ?", ["copy running-config startup-config", "save config", "write terminal", "backup running"], "Abrégée `wr` ou `copy run start`."]]
},
{
  t: "Configurer une interface", goal: "Attribuer une adresse IP à une interface et l'activer.",  steps: [
    T("Sur un routeur, une interface est **éteinte** (`shutdown`) par défaut et n'a pas d'adresse. Il faut l'adresser et l'allumer. On entre en mode d'interface."),
    S("On choisit l'interface.", "interface gigabitethernet0/0", { alt: ["interface g0/0", "int g0/0"], title: "Sélectionner" }),
    S("`ip address` donne l'adresse et le **masque** (notation décimale chez Cisco).", "ip address 192.168.1.1 255.255.255.0", { title: "Adresser" }),
    S("`description` documente le lien : précieux six mois plus tard.", "description LAN-Utilisateurs", { title: "Décrire" }),
    S("`no shutdown` active l'interface : l'IOS affiche les changements d'état.", "no shutdown", { alt: ["no shut"], title: "Activer" }),
    S("Retour en mode privilégié, on vérifie l'état.", "do show ip interface brief", { title: "Vérifier" }),
    T("**Piège** : `no` devant une commande l'**annule** (`no shutdown` allume, `no ip address` retire l'adresse). `administratively down` = éteinte volontairement ; `down/down` = le câble est absent ou l'autre bout éteint.")
  ],
  recap: ["`interface`, `ip address <ip> <masque>`, `description`, `no shutdown`.", "`no` annule une commande.", "`administratively down` = shutdown ; `down/down` = pas de lien."],
  quiz: [["Que fait `no shutdown` ?", ["Active l'interface", "Supprime l'adresse", "Efface la configuration", "Redémarre"], "Elle est éteinte par défaut sur un routeur."], ["`administratively down` signifie…", ["Éteinte par l'administrateur", "Câble débranché", "Panne matérielle", "Mauvaise adresse"], "C'est un `shutdown`."]]
},
{
  t: "Vérifier avec show : les commandes essentielles", goal: "Lire show ip interface brief, show interfaces et show version.",  steps: [
    T("Les commandes `show` sont tes yeux. Quatre à connaître par cœur."),
    S("**`show ip interface brief`** : une ligne par interface, adresse, état. Le premier réflexe de diagnostic.", "show ip interface brief", { alt: ["show ip int brief", "sh ip int br"], title: "Vue d'ensemble" }),
    S("**`show interfaces`** : le détail d'une interface (MAC, MTU, bande passante, compteurs d'erreurs).", "show interfaces gigabitethernet0/0", { alt: ["show interface g0/0", "sh int g0/0"], title: "Détail" }),
    S("**`show version`** : modèle, version d'IOS, durée de fonctionnement, mémoire, registre de configuration.", "show version", { title: "Version" }),
    S("**`show clock`** : l'heure ; vérifie qu'elle est juste avant de lire des journaux.", "show clock", { title: "L'heure" }),
    T("**Piège** : dans `show interfaces`, des **erreurs CRC** ou des **collisions** qui augmentent indiquent un problème physique (câble, duplex incompatible), pas de configuration IP.")
  ],
  recap: ["`show ip interface brief` : état d'ensemble.", "`show interfaces` : détail et compteurs ; `show version` : matériel et IOS.", "CRC/collisions = problème physique."],
  quiz: [["Quelle commande résume l'état des interfaces ?", ["show ip interface brief", "show running-config", "show clock", "show flash"], "Une ligne par interface."], ["Des erreurs CRC croissantes évoquent…", ["Un problème de câble ou de duplex", "Une mauvaise route", "Un DNS faux", "Une ACL"], "C'est de la couche 1-2."]]
},
{
  t: "Le commutateur et la table d'adresses MAC", goal: "Comprendre comment un switch apprend et utilise les adresses MAC.",  steps: [
    T("Un **commutateur** (switch) relie des machines dans un réseau local et transmet chaque trame **uniquement** vers la bonne machine, contrairement à un répéteur. Il apprend à qui appartient chaque port en lisant l'adresse MAC **source** des trames reçues."),
    T("Trois comportements : **apprendre** (associer MAC source ↔ port), **transférer** (si la MAC destination est connue, envoyer sur ce seul port), **inonder** (si elle est inconnue ou si c'est une diffusion, envoyer sur tous les autres ports)."),
    S("`show mac address-table` affiche ce que le switch a appris : une MAC, son VLAN et son port.", "show mac address-table", { title: "La table" }),
    S("Les entrées **dynamiques** expirent après 300 s d'inactivité par défaut ; `clear mac address-table dynamic` les efface.", "clear mac address-table dynamic", { title: "Effacer" }),
    S("Après un nouvel échange, le switch réapprend.", "show mac address-table count", { title: "Compter" }),
    T("**Piège** : une MAC qui **change de port** à répétition indique une boucle ou une usurpation. Et un switch dont la table est saturée (attaque *MAC flooding*) se met à inonder tous les ports : d'où la sécurité de port (leçon 25).")
  ],
  recap: ["Le switch apprend les MAC sources, transfère aux MAC connues et inonde sinon.", "`show mac address-table`, `clear mac address-table dynamic`.", "Entrées dynamiques : 300 s par défaut."],
  quiz: [["Que fait un switch d'une MAC destination inconnue ?", ["Il inonde tous les autres ports", "Il rejette la trame", "Il la renvoie à l'émetteur", "Il demande au routeur"], "Il découvre ainsi où se trouve la machine."], ["Comment apprend-il ?", ["Par les MAC sources des trames reçues", "Par DHCP", "Par DNS", "Par saisie manuelle uniquement"], "Chaque trame le renseigne."]]
},
{
  t: "VLAN : créer et affecter des ports", goal: "Créer des VLAN et y placer des ports d'accès.",  steps: [
    T("Un **VLAN** découpe un switch en réseaux logiques étanches (comptabilité, serveurs, invités). Un port d'**accès** appartient à **un** VLAN. Par défaut, tous les ports sont dans le VLAN 1."),
    S("On crée le VLAN 10 et on le nomme.", "vlan 10", { title: "Créer" }),
    S("Le nom documente l'usage.", "name COMPTA", { title: "Nommer" }),
    S("On revient en configuration globale pour créer un second VLAN.", "vlan 20", { title: "Un second" }),
    S("Nom du VLAN 20.", "name SERVEURS", { title: "Nommer" }),
    S("On place le port Fa0/1 en mode **accès** dans le VLAN 10.", "interface fastethernet0/1", { alt: ["interface f0/1", "int fa0/1"], title: "Un port" }),
    S("`switchport mode access` fixe le rôle, `switchport access vlan` l'affectation.", "switchport mode access", { title: "Mode accès" }),
    S("Affectation au VLAN 10.", "switchport access vlan 10", { title: "Affecter" }),
    S("`show vlan brief` vérifie : chaque VLAN et ses ports.", "do show vlan brief", { title: "Vérifier" }),
    T("**Piège** : affecter un port à un VLAN qui n'existe pas le **crée** aussitôt, faute de frappe comprise ; à l'inverse, supprimer un VLAN (`no vlan 10`) laisse ses ports **inactifs**, et ils disparaissent de `show vlan brief`. Et deux machines de VLAN différents ne communiquent **pas** sans routeur (leçon 10).")
  ],
  recap: ["`vlan N` + `name`, puis `switchport mode access` + `switchport access vlan N`.", "`show vlan brief` pour vérifier.", "Un VLAN = un réseau IP distinct ; inter-VLAN = routeur."],
  quiz: [["Quelle commande affecte un port à un VLAN ?", ["switchport access vlan 10", "vlan 10 port Fa0/1", "set vlan 10", "access-vlan 10"], "En mode d'interface."], ["VLAN par défaut de tous les ports ?", ["VLAN 1", "VLAN 0", "VLAN 10", "Aucun"], "D'où l'intérêt de les déplacer."]]
},
{
  t: "Trunk 802.1Q : plusieurs VLAN sur un lien", goal: "Faire circuler plusieurs VLAN entre deux commutateurs.",  steps: [
    T("Deux switchs qui hébergent les mêmes VLAN doivent les échanger. Plutôt qu'un câble par VLAN, un seul lien **trunk** transporte tous les VLAN, chacun **étiqueté** dans la trame (standard **802.1Q**)."),
    S("Sur chaque switch, on configure le port inter-switchs.", "interface gigabitethernet0/1", { alt: ["interface g0/1", "int gi0/1"], title: "Le port" }),
    S("`switchport mode trunk` passe le port en trunk (sur certains modèles anciens, il faut d'abord `switchport trunk encapsulation dot1q`).", "switchport mode trunk", { title: "Trunk" }),
    S("On limite aux VLAN utiles : bonne pratique de sécurité et de performance.", "switchport trunk allowed vlan 10,20", { title: "Limiter" }),
    S("Le **VLAN natif** est le seul à passer **sans étiquette** (1 par défaut) ; on le change et on l'accorde des deux côtés.", "switchport trunk native vlan 99", { title: "VLAN natif" }),
    S("`show interfaces trunk` vérifie : mode, encapsulation, VLAN autorisés et actifs.", "do show interfaces trunk", { title: "Vérifier" }),
    T("**Piège** : un **VLAN natif différent** aux deux extrémités provoque des erreurs et peut ouvrir une faille de sécurité (VLAN hopping). Et un VLAN absent de la liste autorisée **ne traverse pas** le trunk.")
  ],
  recap: ["Trunk 802.1Q : un lien, plusieurs VLAN étiquetés.", "`switchport mode trunk`, `trunk allowed vlan`, `trunk native vlan`.", "VLAN natif identique des deux côtés ; `show interfaces trunk`."],
  quiz: [["Que transporte un trunk ?", ["Plusieurs VLAN étiquetés 802.1Q", "Un seul VLAN", "Du trafic non IP", "Uniquement du STP"], "Chaque trame porte son étiquette."], ["Que faire pour limiter les VLAN d'un trunk ?", ["switchport trunk allowed vlan", "vlan limit", "trunk filter", "no vlan"], "Seuls les VLAN listés passent."]]
},
{
  t: "Routage inter-VLAN (router-on-a-stick)", goal: "Permettre à deux VLAN de communiquer via un seul lien de routeur.",  steps: [
    T("Deux VLAN sont deux réseaux IP distincts : pour qu'ils communiquent, il faut un **routeur**. Avec un seul câble (en **trunk**) entre routeur et switch, on crée sur le routeur une **sous-interface** par VLAN : c'est le **router-on-a-stick**."),
    S("D'abord, la sous-interface du VLAN 10. Son numéro est libre (on le fait coïncider avec le VLAN).", "interface gigabitethernet0/0.10", { alt: ["interface g0/0.10", "int g0/0.10"], title: "Sous-interface 10" }),
    S("`encapsulation dot1q` associe la sous-interface au VLAN 10 (étiquette 802.1Q).", "encapsulation dot1q 10", { title: "Encapsulation" }),
    S("Son adresse est la **passerelle** des machines du VLAN 10.", "ip address 192.168.10.1 255.255.255.0", { title: "Passerelle VLAN 10" }),
    S("Même chose pour le VLAN 20.", "interface gigabitethernet0/0.20", { alt: ["interface g0/0.20", "int g0/0.20"], title: "Sous-interface 20" }),
    S("Encapsulation du VLAN 20.", "encapsulation dot1q 20", { title: "Encapsulation" }),
    S("Passerelle du VLAN 20.", "ip address 192.168.20.1 255.255.255.0", { title: "Passerelle VLAN 20" }),
    S("L'interface physique doit être **allumée** (sans adresse). On contrôle les routes connectées.", "do show ip route connected", { title: "Vérifier" }),
    T("**Piège** : le port du switch vers le routeur doit être en **trunk**, et chaque PC doit avoir **la sous-interface de son VLAN comme passerelle**. Un trunk unique est un goulot d'étranglement : les gros réseaux utilisent un switch de niveau 3.")
  ],
  recap: ["Une sous-interface par VLAN : `encapsulation dot1q N` + adresse (la passerelle).", "Lien routeur-switch en trunk.", "Switch L3 pour les gros volumes."],
  quiz: [["Que configure `encapsulation dot1q 20` ?", ["La sous-interface pour le VLAN 20", "Un trunk entre switchs", "Une ACL", "Le DHCP"], "Elle étiquette le trafic du VLAN 20."], ["Quelle est la passerelle des PC du VLAN 10 ?", ["L'adresse de la sous-interface .10", "L'adresse du switch", "Celle du VLAN 20", "Aucune"], "C'est l'adresse du routeur dans ce VLAN."]]
},
{
  t: "Spanning Tree : éviter les boucles", goal: "Comprendre pourquoi STP bloque certains ports et lire son état.",  steps: [
    T("Relier des switchs en boucle (pour la redondance) est dangereux : une diffusion **tourne indéfiniment** et paralyse le réseau (*tempête de diffusion*). Le protocole **STP** (Spanning Tree) conserve les liens redondants mais **bloque** ce qu'il faut pour obtenir une topologie **sans boucle**, et les débloque en cas de panne."),
    T("Fonctionnement : les switchs **élisent un pont racine** (*root bridge*) au plus petit identifiant (priorité puis MAC). Chaque autre switch retient son meilleur chemin vers la racine ; les autres ports passent en **blocage**."),
    S("`show spanning-tree` montre la racine (`Root ID`), ce switch (`Bridge ID`) et le rôle/l'état de chaque port. Ici, `Gi0/3` mène à la racine et `Gi1/0` est en **blocage** (`Altn BLK`).", "show spanning-tree vlan 1", { title: "Lire STP" }),
    S("Le résumé compte les ports par état, et rappelle le mode : `pvst`, l'ancienne version lente.", "show spanning-tree summary", { title: "Résumé" }),
    S("La suite modifie l'équipement : on passe en configuration.", "configure terminal", { alt: ["conf t"], title: "Passer en configuration" }),
    S("On choisit **le switch qui doit être la racine** (le plus central) en lui donnant la priorité la plus basse. `root primary` la calcule : 24576 si la racine actuelle a la priorité par défaut.", "spanning-tree vlan 1 root primary", { title: "Choisir la racine" }),
    S("`spanning-tree mode rapid-pvst` active la version rapide (RSTP) : convergence en secondes plutôt qu'en 30-50 s.", "spanning-tree mode rapid-pvst", { title: "Mode rapide" }),
    T("**Piège** : laisser l'élection au hasard peut désigner un vieux switch périphérique comme racine, et tout le trafic passe par un chemin absurde. Fixe la racine volontairement, et active **PortFast** + **BPDU guard** sur les ports vers les PC.")
  ],
  recap: ["STP bloque des liens pour éviter les boucles et les débloque en cas de panne.", "Un pont racine est élu (plus petite priorité).", "`show spanning-tree`, `spanning-tree vlan N root primary`, mode rapid-pvst."],
  quiz: [["À quoi sert STP ?", ["Empêcher les boucles de couche 2", "Chiffrer les trames", "Distribuer des IP", "Router les VLAN"], "Il garde la redondance sans boucle."], ["Comment est élu le pont racine ?", ["Plus petit identifiant (priorité, puis MAC)", "Le plus récent", "Le plus rapide", "Au hasard"], "On peut forcer le résultat par la priorité."]]
},
{
  t: "EtherChannel : agréger des liens", goal: "Regrouper plusieurs câbles en un seul lien logique plus rapide et redondant.",  steps: [
    T("Deux câbles entre deux switchs devraient doubler la bande passante, mais STP en bloque un. Un **EtherChannel** regroupe plusieurs liens physiques en **un seul lien logique** (`Port-channel`) : débit additionné, et si un câble tombe, le lien reste actif."),
    S("On sélectionne les deux ports en une fois avec `range`.", "interface range gigabitethernet0/1 - 2", { alt: ["interface range g0/1 - 2", "int range gi0/1 - 2"], title: "Les deux ports" }),
    S("`channel-group` crée le groupe 1. Le mode `active` négocie avec **LACP** (standard IEEE) ; `desirable` utilise PAgP (propriétaire Cisco) ; `on` force sans négociation.", "channel-group 1 mode active", { title: "Créer le groupe" }),
    S("Les paramètres du lien (trunk, VLAN) se règlent ensuite sur l'interface **Port-channel**, pas sur les ports membres.", "interface port-channel 1", { alt: ["int po1"], title: "Interface logique" }),
    S("Le trunk s'applique au lien logique.", "switchport mode trunk", { title: "Trunk" }),
    S("`show etherchannel summary` : `SU` = couche 2 et en service ; `P` = port dans le groupe.", "do show etherchannel summary", { title: "Vérifier" }),
    T("**Piège** : les deux extrémités doivent avoir des **paramètres identiques** (vitesse, duplex, VLAN, mode de négociation compatible : `active`/`passive` oui, `on` avec `active` non). Un port membre mal configuré passe en `I` (isolé) ou `s` (suspendu).")
  ],
  recap: ["EtherChannel : plusieurs liens en un seul logique (Port-channel).", "`channel-group N mode active` (LACP) ; configurer l'interface Port-channel.", "Paramètres identiques des deux côtés ; `show etherchannel summary`."],
  quiz: [["Quel protocole standard négocie un EtherChannel ?", ["LACP", "PAgP", "STP", "CDP"], "PAgP est propriétaire Cisco."], ["Où configure-t-on le trunk d'un EtherChannel ?", ["Sur l'interface Port-channel", "Sur chaque port membre séparément", "Sur le routeur", "Nulle part"], "Elle représente le lien logique."]]
},
{
  t: "La table de routage d'un routeur", goal: "Lire show ip route et comprendre la signification de chaque ligne.",  steps: [
    T("Un **routeur** relie des réseaux IP différents. Pour chaque paquet, il consulte sa **table de routage** : « pour aller vers tel réseau, je sors par telle interface ou j'envoie à tel routeur voisin (*next hop*) »."),
    S("`show ip route` affiche la table. Le code à gauche indique **l'origine** de la route.", "show ip route", { alt: ["show ip route", "sh ip ro"], title: "La table" }),
    T("**`C`** : réseau **directement connecté** (adresse d'une interface). **`L`** : adresse **locale** du routeur lui-même (/32). **`S`** : route **statique**, **`O`** : apprise par **OSPF**, **`R`** : par **RIP**, **`D`** : par EIGRP."),
    T("`Gateway of last resort is not set` : aucune **route par défaut** : le routeur ignore tout réseau non listé et **jette** le paquet."),
    S("`show ip route 192.168.1.0` détaille une destination précise.", "show ip route 192.168.1.0", { title: "Une route précise" }),
    S("`show ip route connected` ne garde que les routes de ce type.", "show ip route connected", { title: "Filtrer" }),
    T("**Piège** : une route `C` n'apparaît que si l'interface est **up/up** **et** adressée. Une interface éteinte fait disparaître son réseau de la table, donc de la connectivité.")
  ],
  recap: ["`show ip route` : C connecté, L local, S statique, O OSPF, R RIP, D EIGRP.", "« Gateway of last resort not set » = pas de route par défaut.", "Une interface down retire sa route C."],
  quiz: [["Que signifie le code `S` ?", ["Route statique", "Route connectée", "Route OSPF", "Route locale"], "Définie par l'administrateur."], ["Quand une route `C` apparaît-elle ?", ["Quand l'interface est up/up et adressée", "Toujours", "Quand OSPF tourne", "Quand une ACL existe"], "Il faut un lien actif."]]
}
];
