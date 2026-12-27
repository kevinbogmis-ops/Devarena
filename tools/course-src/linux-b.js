// Linux, leçons 14 à 26.
const ctx = (...x) => ({ ctx: x });
module.exports = [
{
  t: "Propriétaires et groupes : chown, chgrp", goal: "Savoir à qui appartient un fichier et le changer.",
  setup: "mkdir -p ~/partage && cd ~/partage && echo data > rapport.txt",
  init: { ctx: ["dossier : /home/student/partage"], fs: ["rapport.txt"] },
  steps: [
    { say: "Tout fichier a un **propriétaire** et un **groupe**. `ls -l` les affiche dans les colonnes 3 et 4. Ici, c'est `student` pour les deux.", cmd: "ls -l rapport.txt", title: "Voir le propriétaire" },
    { say: "`id` résume ton identité : ton numéro d'utilisateur (uid), ton groupe principal et tous tes groupes. Les droits « groupe » s'appliquent à ces groupes.", cmd: "id", title: "Mon identité" },
    { say: "`groups` ne montre que les groupes. Appartenir à un groupe, c'est hériter des droits donnés à ce groupe : c'est ainsi qu'on partage entre collègues.", cmd: "groups", title: "Mes groupes" },
    { say: "`chown` change le propriétaire (et `chown utilisateur:groupe` les deux). Changer le propriétaire exige les droits d'administrateur : on passe par `sudo`.", cmd: "sudo chown root:root rapport.txt && ls -l rapport.txt", m: "^sudo chown root:root rapport\\.txt && ls -l rapport\\.txt$", title: "Changer le propriétaire" },
    { say: "Le fichier appartient maintenant à `root` et reste lisible (644) : `student` peut le lire mais plus le modifier.", cmd: "echo ajout >> rapport.txt", title: "Tester l'écriture" },
    { say: "**Piège** : `chown -R` agit sur tout un dossier récursivement. Une faute sur le chemin, par exemple `/`, peut casser tout un système : relis la commande avant de valider." }
  ],
  recap: ["Un fichier a un propriétaire et un groupe (`ls -l`).", "`id` et `groups` donnent ton identité.", "`sudo chown utilisateur:groupe fichier` les change."],
  quiz: [["Qui peut changer le propriétaire d'un fichier ?", ["root (via sudo)", "N'importe quel utilisateur", "Seulement le groupe", "Personne"], "Donner un fichier à quelqu'un d'autre est réservé à l'administrateur."], ["Dans `ls -l`, la 4e colonne est…", ["Le groupe", "La taille", "Le propriétaire", "La date"], "Colonne 3 : propriétaire, colonne 4 : groupe."]]
},
{
  t: "sudo et l'utilisateur root", goal: "Comprendre root, quand utiliser sudo et pourquoi avec parcimonie.",
  init: { ctx: ["utilisateur : student"], fs: [] },
  steps: [
    { say: "`root` est l'administrateur : il peut tout faire, y compris casser le système. On ne s'y connecte pas pour travailler ; on emprunte ses droits ponctuellement avec **sudo**." },
    { say: "Sans sudo, une action réservée est refusée. Ici, lire un fichier protégé : `/etc/shadow` contient les empreintes de mots de passe.", cmd: "cat /etc/shadow", title: "Accès refusé" },
    { say: "Avec `sudo`, la même commande passe, car elle s'exécute en tant que root. Seuls les comptes autorisés (groupe `sudo`) peuvent s'en servir. On masque ici les empreintes.", cmd: "sudo head -n 2 /etc/shadow", sub: [[/^(\w+:)[^:]*(:.*)$/, "$1***$2"]], title: "Avec sudo" },
    { say: "`sudo whoami` montre la bascule : la commande tourne bien en `root`.", cmd: "sudo whoami", z: ctx("utilisateur : student (commande en root)"), title: "Qui exécute ?" },
    { say: "`sudo -l` liste ce que tu as le droit de faire. Sur un vrai serveur, l'administrateur restreint souvent à quelques commandes.", cmd: "sudo -l", max: 6, title: "Mes droits sudo" },
    { say: "**Piège** : `sudo` n'est pas un remède magique. Si une commande échoue « permission denied », comprends d'abord pourquoi ; lancer en root peut créer des fichiers que ton compte ne pourra plus modifier." }
  ],
  recap: ["`root` peut tout : on ne l'utilise que ponctuellement.", "`sudo commande` exécute une commande en administrateur.", "`sudo -l` montre ce qui est autorisé."],
  quiz: [["Pourquoi éviter de travailler en root ?", ["Une erreur peut casser le système", "root est plus lent", "root n'a pas accès au réseau", "root ne peut pas écrire"], "Aucune protection ne retient une faute de frappe de root."], ["`sudo whoami` affiche…", ["root", "student", "sudo", "admin"], "La commande est exécutée avec les droits de root."]]
},
{
  t: "Comptes utilisateurs et groupes", goal: "Créer un utilisateur, lui donner un groupe et retrouver ses informations.",
  init: { ctx: ["utilisateur : student"], fs: [] },
  steps: [
    { say: "Les comptes sont des lignes dans `/etc/passwd`, lisible par tous (les mots de passe, eux, sont dans `/etc/shadow`). Sept champs séparés par `:` : nom, x, uid, gid, commentaire, dossier personnel, shell.", cmd: "grep student /etc/passwd", title: "Un compte" },
    { say: "`useradd -m` crée un compte avec son dossier personnel. Ici, une collègue nommée `alice`. Les actions d'administration passent par `sudo`.", cmd: "sudo useradd -m -s /bin/bash alice", z: ctx("utilisateur : student", "compte créé : alice"), title: "Créer" },
    { say: "`id alice` confirme : son uid, son groupe principal (créé avec elle) et son appartenance.", cmd: "id alice", title: "Vérifier" },
    { say: "`groupadd` crée un groupe et `usermod -aG` y ajoute un utilisateur. **Le `-a` est vital** : sans lui, les autres groupes de l'utilisateur seraient remplacés.", cmd: "sudo groupadd equipe && sudo usermod -aG equipe alice", m: "^sudo groupadd equipe && sudo usermod -aG equipe alice$", z: ctx("utilisateur : student", "compte créé : alice", "groupe : equipe (alice)"), title: "Un groupe" },
    { say: "`getent group equipe` interroge la base des groupes : alice y apparaît.", cmd: "getent group equipe", title: "Contrôler" },
    { say: "`sudo userdel -r alice` supprime le compte et son dossier personnel. Retire toujours les comptes devenus inutiles : un compte oublié est une porte ouverte.", cmd: "sudo userdel -r alice", drop: /mail spool/, z: ctx("utilisateur : student", "groupe : equipe (vide)"), title: "Supprimer" }
  ],
  recap: ["`/etc/passwd` liste les comptes, `/etc/group` les groupes.", "`useradd -m`, `groupadd`, `usermod -aG`, `userdel -r`.", "`-aG` ajoute à un groupe sans retirer les autres."],
  quiz: [["Pourquoi `-a` dans `usermod -aG` ?", ["Pour ajouter sans retirer les autres groupes", "Pour créer le groupe", "Pour tout supprimer", "Pour autoriser sudo"], "Sans -a, la liste de groupes est remplacée."], ["Où est la liste des comptes ?", ["/etc/passwd", "/var/users", "/home/list", "/usr/accounts"], "Une ligne par compte."]]
},
{
  t: "Voir les processus : ps, top, pgrep", goal: "Savoir ce qui tourne sur la machine et combien de ressources cela consomme.",
  setup: "sleep 300 & sleep 301 &",
  init: { ctx: ["utilisateur : student"], sys: [] },
  steps: [
    { say: "Un **processus** est un programme en cours d'exécution, identifié par un numéro, le **PID**. Les services, ton shell et chaque commande en ont un." },
    { say: "`ps aux` affiche **tous** les processus de tous les utilisateurs : propriétaire, PID, CPU, mémoire, commande. (Seule la tête de liste est montrée.)", cmd: "ps aux", max: 8, sub: [[/bash -c .*/, "bash"]], z: { sys: ["bash", "sleep 300", "sleep 301"] }, title: "Tous les processus" },
    { say: "`ps -ef` est l'autre notation courante : elle montre aussi le **PPID**, le processus parent. Tous les processus descendent d'un premier (PID 1).", cmd: "ps -ef", max: 7, sub: [[/bash -c .*/, "bash"]], title: "Parents et enfants" },
    { say: "`pgrep -a` donne les PID des processus dont le nom correspond, avec leur ligne de commande. Pratique pour viser un processus précis sans lire toute la liste.", cmd: "pgrep -a sleep", title: "Retrouver par le nom" },
    { say: "`top` est l'équivalent d'un gestionnaire des tâches : il se rafraîchit en continu (on quitte avec `q`). Avec `-b -n 1` on obtient une seule capture, utile dans un script.", cmd: "top", run: "top -b -n 1 | head -n 12", max: 10, title: "Le tableau de bord" },
    { say: "**Piège** : un CPU à 100 % n'est pas forcément un problème (calcul normal) ; c'est la **charge** qui reste élevée sans raison, ou la mémoire qui s'épuise, qu'il faut investiguer." }
  ],
  recap: ["Chaque processus a un PID ; PID 1 est l'ancêtre de tous.", "`ps aux` ou `ps -ef` listent tout ; `pgrep nom` retrouve des PID.", "`top` surveille en continu (`q` pour quitter)."],
  quiz: [["Qu'est-ce qu'un PID ?", ["Le numéro d'identification d'un processus", "Un type de fichier", "Un groupe d'utilisateurs", "Un port réseau"], "Chaque processus en cours a un PID unique."], ["Comment trouver le PID d'un programme par son nom ?", ["pgrep nom", "pid nom", "ls nom", "which -p nom"], "pgrep affiche les PID correspondants."]]
},
{
  t: "Signaux et kill, tâches de fond", goal: "Arrêter proprement un processus et gérer ce qui tourne en arrière-plan.",
  init: { ctx: ["utilisateur : student"], sys: [] },
  steps: [
    { say: "Pour lancer un programme **sans bloquer** le terminal, on ajoute `&` à la fin de la commande. Le shell affiche le numéro de tâche et le PID.", cmd: "sleep 600 &", z: { sys: ["sleep 600 (en arrière-plan)"] }, title: "Lancer en arrière-plan" },
    { say: "`jobs` liste les tâches de ce terminal. `fg` ramène une tâche au premier plan, `Ctrl+Z` la met en pause, `bg` la relance en fond.", cmd: "jobs", title: "Lister les tâches" },
    { say: "`kill` envoie un **signal** au processus. Par défaut `SIGTERM` (15) : une demande polie d'arrêt, que le programme peut intercepter pour fermer proprement. `%1` désigne la tâche n°1.", cmd: "kill %1", z: { sys: [] }, title: "Demander l'arrêt" },
    { say: "Si un processus ignore la demande, `kill -9` envoie `SIGKILL` : le noyau le supprime tout de suite, sans lui laisser le temps de nettoyer. C'est le dernier recours. `$!` est le PID de la dernière tâche de fond.", cmd: "sleep 700 & kill -9 $!", sub: [[/^bash:\s+\d+ Killed\s+/, "[2]+  Killed                  "]], m: "^sleep 700 & kill -9 \\$!$", title: "Forcer" },
    { say: "`pkill nom` vise les processus par leur nom plutôt que par leur PID. Vérifie bien le nom : il agit sur **tous** les processus qui le portent.", cmd: "pkill sleep; echo fini", m: "^pkill sleep; echo fini$", title: "Par le nom" },
    { say: "**Piège** : commence toujours par `kill` (SIGTERM). `kill -9` empêche l'application d'enregistrer son état : fichiers temporaires, verrous, données à moitié écrites." }
  ],
  recap: ["`commande &` lance en arrière-plan ; `jobs`, `fg`, `bg` gèrent les tâches.", "`kill PID` = SIGTERM (poli) ; `kill -9` = SIGKILL (brutal).", "`pkill nom` agit sur les processus portant ce nom."],
  quiz: [["Quel signal `kill` envoie-t-il par défaut ?", ["SIGTERM (15)", "SIGKILL (9)", "SIGSTOP", "SIGHUP"], "SIGTERM demande l'arrêt et laisse le programme se fermer proprement."], ["Pourquoi éviter `kill -9` en premier ?", ["Le programme ne peut pas nettoyer avant de s'arrêter", "Il est plus lent", "Il demande sudo", "Il ne marche que sur les tâches de fond"], "SIGKILL ne peut être ni intercepté ni retardé."]]
},
{
  t: "Variables d'environnement et PATH", goal: "Comprendre comment le shell retrouve les commandes et passe des réglages aux programmes.",
  init: { ctx: ["utilisateur : student"], sys: [] },
  steps: [
    { say: "Une **variable** stocke une valeur sous un nom. On l'affecte sans espace autour du `=` et on la lit avec `$`.", cmd: "projet=\"devarena\"; echo \"Projet : $projet\"", m: "^projet=\"devarena\"; echo \"Projet : \\$projet\"$", z: { sys: ["projet=devarena (variable du shell)"] }, title: "Créer et lire" },
    { say: "Une variable simple reste dans le shell. Pour la transmettre aux programmes lancés ensuite, on l'**exporte** : elle devient une variable d'**environnement**.", cmd: "export ENVIRONNEMENT=test; env | grep ENVIRONNEMENT", m: "^export ENVIRONNEMENT=test; env \\| grep ENVIRONNEMENT$", z: { sys: ["projet=devarena (variable du shell)", "ENVIRONNEMENT=test (exportée)"] }, title: "Exporter" },
    { say: "`$HOME`, `$USER`, `$SHELL` sont définies par le système. `echo $HOME` te rappelle où tu habites.", cmd: "echo $HOME $USER", out: "/home/student student", title: "Variables du système" },
    { say: "`$PATH` est la liste des dossiers où le shell cherche les commandes, séparés par `:`. Quand tu tapes `ls`, il parcourt ces dossiers dans l'ordre.", cmd: "echo $PATH", title: "Le PATH" },
    { say: "Pour utiliser un programme rangé ailleurs, on ajoute son dossier au PATH. Le changement ne dure que pour la session ; pour le rendre permanent, on l'écrit dans `~/.bashrc`.", cmd: "export PATH=\"$PATH:$HOME/bin\"; echo $PATH", m: "^export PATH=\"\\$PATH:\\$HOME/bin\"; echo \\$PATH$", title: "Étendre le PATH" },
    { say: "**Piège** : `export PATH=$HOME/bin` (sans `$PATH:` devant) **remplace** tout le PATH, et plus aucune commande ne se trouve. Toujours ajouter, jamais remplacer." }
  ],
  recap: ["`nom=valeur` crée une variable ; `$nom` la lit.", "`export` la transmet aux programmes lancés ensuite.", "`$PATH` liste les dossiers où le shell cherche les commandes.", "On rend un réglage permanent dans `~/.bashrc`."],
  quiz: [["Quelle ligne ajoute un dossier au PATH sans le remplacer ?", ["export PATH=\"$PATH:/opt/bin\"", "export PATH=/opt/bin", "PATH=/opt/bin", "export PATH-=/opt/bin"], "Il faut reprendre l'ancienne valeur avec $PATH."], ["Pourquoi `export` ?", ["Pour que les programmes lancés héritent de la variable", "Pour l'écrire sur disque", "Pour la rendre secrète", "Pour la supprimer"], "Une variable non exportée reste propre au shell."]]
},
{
  t: "Planifier une tâche avec cron", goal: "Lancer automatiquement une commande à heure fixe.",
  init: { ctx: ["utilisateur : student"], sys: [] },
  steps: [
    { say: "**cron** exécute des commandes à intervalles réguliers. Chaque utilisateur a sa **crontab**, un fichier d'une ligne par tâche. Voyons d'abord qu'elle est vide.", cmd: "crontab -l", title: "Ma crontab" },
    { say: "Une ligne a cinq champs de temps puis la commande : `minute heure jour-du-mois mois jour-de-semaine commande`. `*` veut dire « tous ». Lisons `30 2 * * 1-5` : à 2 h 30, du lundi au vendredi." },
    { say: "On installe une tâche sans éditeur interactif en passant le contenu à `crontab -`. Celle-ci écrit la date dans un fichier chaque minute.", cmd: "echo \"* * * * * date >> /tmp/cron.log\" | crontab -", z: { sys: ["* * * * * date >> /tmp/cron.log"] }, title: "Installer" },
    { say: "`crontab -l` relit ce qui est enregistré.", cmd: "crontab -l", title: "Relire" },
    { say: "Quelques horaires courants : `*/5 * * * *` toutes les 5 minutes, `0 3 * * *` chaque nuit à 3 h, `0 0 1 * *` le premier du mois à minuit, `@reboot` au démarrage." },
    { say: "`crontab -r` supprime **toute** la crontab sans confirmation. **Piège** : cron a un environnement minimal (PATH réduit) : utilise des chemins absolus dans les commandes, et redirige la sortie vers un fichier pour pouvoir diagnostiquer.", cmd: "crontab -r", z: { sys: [] }, title: "Tout supprimer" }
  ],
  recap: ["`minute heure jour mois jour-semaine commande`, `*` = tous.", "`crontab -l` liste, `crontab -e` édite, `crontab -r` supprime tout.", "Chemins absolus et sortie redirigée dans les tâches cron."],
  quiz: [["Que signifie `0 3 * * *` ?", ["Chaque jour à 3 h", "Toutes les 3 minutes", "Le 3 de chaque mois", "À 0 h le 3e jour"], "Minute 0, heure 3, tous les jours."], ["Pourquoi des chemins absolus dans cron ?", ["Son PATH est réduit", "cron ne lit pas les chemins relatifs du tout", "C'est plus rapide", "Pour éviter sudo"], "L'environnement de cron est minimal."]]
},
{
  t: "Les services avec systemd", goal: "Démarrer, arrêter et lire l'état d'un service avec systemctl et journalctl.",
  init: { ctx: ["machine : serveur"], sys: ["nginx : arrêté"] },
  steps: [
    { say: "Sur un serveur moderne, **systemd** démarre et surveille les **services** (nginx, sshd, base de données…). On le pilote avec `systemctl`. (Les sorties de cette leçon sont des exemples réalistes : le conteneur d'entraînement n'a pas systemd.)" },
    { say: "`systemctl status nginx` donne l'état : actif ou non, depuis quand, le PID, et les dernières lignes du journal.", cmd: "systemctl status nginx", out: "○ nginx.service - A high performance web server and a reverse proxy server\n     Loaded: loaded (/lib/systemd/system/nginx.service; disabled; preset: enabled)\n     Active: inactive (dead)", title: "L'état" },
    { say: "`start` le démarre, mais sans effet au prochain redémarrage de la machine. Il faut sudo : on agit sur le système.", cmd: "sudo systemctl start nginx", out: "", z: { sys: ["nginx : actif"] }, title: "Démarrer" },
    { say: "`enable` le démarre **automatiquement au boot**. `enable --now` fait les deux d'un coup. `restart` l'arrête et le relance, `reload` relit la configuration sans couper les connexions.", cmd: "sudo systemctl enable --now nginx", out: "Synchronizing state of nginx.service with SysV service script with /lib/systemd/systemd-sysv-install.\nExecuting: /lib/systemd/systemd-sysv-install enable nginx", title: "Activer au démarrage" },
    { say: "`journalctl -u nginx` affiche le journal de ce service ; `-f` le suit en direct, `-n 20` limite aux 20 dernières lignes, `--since \"1 hour ago\"` borne dans le temps.", cmd: "journalctl -u nginx -n 3", out: "déc. 11 09:12:01 serveur systemd[1]: Starting nginx.service - A high performance web server...\ndéc. 11 09:12:01 serveur systemd[1]: Started nginx.service - A high performance web server.", title: "Lire les logs" },
    { say: "**Piège** : `start` ≠ `enable`. Un service démarré mais pas activé disparaît au prochain redémarrage ; un service activé mais pas démarré ne tourne pas maintenant. Vérifie les deux avec `systemctl is-active` et `systemctl is-enabled`." }
  ],
  recap: ["`systemctl status|start|stop|restart|reload nom`.", "`enable` = au démarrage ; `start` = maintenant ; `enable --now` = les deux.", "`journalctl -u nom -f` lit et suit les logs du service."],
  quiz: [["Quelle commande démarre un service maintenant ET au prochain boot ?", ["systemctl enable --now", "systemctl start", "systemctl reload", "systemctl status"], "`enable --now` active et démarre."], ["`reload` diffère de `restart` car il…", ["Relit la configuration sans couper le service", "Éteint la machine", "Supprime le service", "Change le port"], "Le service continue de tourner."]]
},
{
  t: "Réseau : ip, ss, curl", goal: "Voir l'adresse de la machine, les ports ouverts et tester un service web.",
  init: { ctx: ["machine : poste"], sys: [] },
  steps: [
    { say: "Toute machine a au moins une **interface réseau** et une **adresse IP**. `ip -brief address` donne le résumé : une ligne par interface, avec son état et son adresse.", cmd: "ip -brief address", title: "Mes adresses" },
    { say: "`lo` est l'interface de **bouclage** (127.0.0.1) : une machine qui parle à elle-même. L'autre est celle qui sort vers le réseau." },
    { say: "`ip route` montre la **route par défaut** : par quelle passerelle part tout le trafic qui ne reste pas dans le réseau local.", cmd: "ip route", title: "La passerelle" },
    { say: "`ss -tln` liste les **ports TCP en écoute** (`-t` TCP, `-l` en écoute, `-n` numérique). Aucun service n'écoute ici, d'où la liste vide.", cmd: "ss -tln", title: "Ports en écoute" },
    { say: "`curl` fait une requête HTTP depuis le terminal : essentiel pour tester une API ou un site. `-I` n'affiche que les en-têtes de réponse.", cmd: "curl -sI https://example.com", m: "^curl -sI https://example\\.com/?$", max: 5, title: "Tester un site" },
    { say: "**Piège** : « le port est ouvert » ne dit pas « le service répond ». `ss` te dit si un programme écoute ; `curl` te dit si la réponse est correcte. Vérifie les deux, de l'intérieur comme de l'extérieur de la machine." }
  ],
  recap: ["`ip -brief address` : mes IP ; `ip route` : ma passerelle.", "`ss -tln` : les ports TCP en écoute.", "`curl -I url` : tester la réponse HTTP."],
  quiz: [["Que fait `ss -tln` ?", ["Liste les ports TCP en écoute", "Affiche la table de routage", "Teste un site", "Liste les interfaces"], "-t TCP, -l listening, -n numérique."], ["127.0.0.1 désigne…", ["La machine elle-même", "La passerelle", "Un serveur DNS public", "Le routeur du FAI"], "C'est l'adresse de bouclage (localhost)."]]
},
{
  t: "Disque et mémoire : df, du, free", goal: "Savoir si un disque est plein, ce qui le remplit et si la mémoire suffit.",
  setup: "mkdir -p ~/gros && head -c 3000000 /dev/zero > ~/gros/a.bin && head -c 1000000 /dev/zero > ~/gros/b.bin",
  init: { ctx: ["machine : poste"], fs: ["gros/a.bin (3 Mo)", "gros/b.bin (1 Mo)"] },
  steps: [
    { say: "`df -h` montre l'**espace libre** de chaque système de fichiers. `-h` écrit les tailles de façon lisible (Ko, Mo, Go). Surveille la colonne `Use%`.", cmd: "df -h /", title: "Espace libre" },
    { say: "`du` mesure l'espace **occupé par un dossier**. `-sh` donne un total lisible pour un dossier.", cmd: "du -sh gros", title: "Taille d'un dossier" },
    { say: "Pour trouver ce qui pèse le plus : `du -ah` détaille fichier par fichier, et `sort -rh` classe du plus gros au plus petit.", cmd: "du -ah gros | sort -rh", title: "Les plus gros" },
    { say: "`free -h` montre la **mémoire** : totale, utilisée, libre, et surtout **disponible** (ce qui peut être utilisé sans swap).", cmd: "free -h", max: 3, title: "La mémoire" },
    { say: "`uptime` donne depuis quand la machine tourne et la **charge moyenne** sur 1, 5 et 15 minutes.", cmd: "uptime", out: "12:00:00 up 12 days,  3:40,  2 users,  load average: 0.15, 0.20, 0.18", title: "La charge" },
    { say: "**Piège** : un disque peut être « plein » alors que `df` indique de la place, si les **inodes** (nombre maximal de fichiers) sont épuisés : `df -i` le montre. Et dans `free`, c'est « disponible » qui compte, pas « libre »." }
  ],
  recap: ["`df -h` : espace libre par disque ; `du -sh dossier` : taille d'un dossier.", "`du -ah | sort -rh` classe les plus gros.", "`free -h` : mémoire ; `uptime` : charge."],
  quiz: [["Quelle commande donne la taille d'un dossier ?", ["du -sh dossier", "df -h dossier", "free dossier", "ls -s"], "`du` mesure l'occupation ; `df` l'espace du disque."], ["Que regarder en priorité dans `free -h` ?", ["La colonne disponible", "La colonne libre uniquement", "Le swap total", "La colonne shared"], "Le cache sert de mémoire quand les programmes en ont besoin."]]
},
{
  t: "Archiver et compresser : tar, gzip, zip", goal: "Regrouper des fichiers en une archive et la compresser.",
  setup: "mkdir -p ~/site/css && echo '<h1>Accueil</h1>' > ~/site/index.html && echo 'body{}' > ~/site/css/app.css && cd ~",
  init: { ctx: ["dossier : /home/student"], fs: ["site/", "site/index.html", "site/css/app.css"] },
  steps: [
    { say: "Une **archive** regroupe plusieurs fichiers en un seul. `tar` en crée : `-c` crée, `-v` détaille, `-f` donne le nom du fichier. Ajoute `-z` pour compresser en gzip.", cmd: "tar -czvf site.tar.gz site", z: { fs: ["site/", "site/index.html", "site/css/app.css", "site.tar.gz"] }, title: "Créer" },
    { say: "`tar -tzf` **liste** le contenu sans l'extraire : vérifie avant de supprimer l'original.", cmd: "tar -tzf site.tar.gz", title: "Lister" },
    { say: "Pour restaurer ailleurs : on crée un dossier de destination et `-C` indique où extraire. `-x` extrait.", cmd: "mkdir restaure && tar -xzf site.tar.gz -C restaure", z: { fs: ["site/", "site.tar.gz", "restaure/site/…"] }, title: "Extraire" },
    { say: "`ls restaure/site` montre les fichiers restaurés, avec la même arborescence.", cmd: "ls restaure/site", title: "Vérifier" },
    { say: "`zip` et `unzip` produisent des archives lisibles partout, y compris sous Windows. `-r` inclut les sous-dossiers.", cmd: "zip -rq site.zip site && unzip -l site.zip", max: 8, title: "Format zip" },
    { say: "**Piège** : crée l'archive **hors** du dossier à archiver, sinon elle peut s'inclure elle-même. Et retiens les lettres : `c` créer, `t` lister, `x` extraire, `z` compresser, `f` nom du fichier." }
  ],
  recap: ["`tar -czvf archive.tar.gz dossier` crée ; `-tzf` liste ; `-xzf` extrait (`-C` choisit la destination).", "`zip -r` / `unzip` pour les archives universelles.", "Lister avant de supprimer l'original."],
  quiz: [["Quelle option de tar extrait ?", ["-x", "-c", "-t", "-z"], "-c crée, -t liste, -x extrait, -z compresse."], ["Comment lister le contenu d'une archive sans l'extraire ?", ["tar -tzf archive.tar.gz", "tar -xzf archive.tar.gz", "tar -czf archive.tar.gz", "ls archive.tar.gz"], "-t pour list."]]
},
{
  t: "Premier script bash", goal: "Écrire un petit script avec variable, condition et boucle, puis l'exécuter.",
  setup: "cd ~",
  init: { ctx: ["dossier : /home/student"], fs: [] },
  steps: [
    { say: "Un **script** est un fichier de commandes. La première ligne, le **shebang** `#!/bin/bash`, dit quel interpréteur l'exécute. On crée le fichier avec un `printf` pour garder la commande sur une ligne.", cmd: "printf '#!/bin/bash\\nnom=\"${1:-monde}\"\\necho \"Bonjour $nom\"\\n' > salut.sh", m: "^printf .+ > salut\\.sh$", z: { fs: ["salut.sh"] }, title: "Écrire le script" },
    { say: "On le rend exécutable puis on le lance. `./` signifie « dans le dossier courant » : sans lui, le shell ne cherche que dans le PATH.", cmd: "chmod +x salut.sh && ./salut.sh", m: "^chmod \\+x salut\\.sh && \\./salut\\.sh$", title: "Exécuter" },
    { say: "`$1` est le **premier argument** passé au script, `${1:-monde}` donne « monde » s'il est absent.", cmd: "./salut.sh Alice", title: "Un argument" },
    { say: "Une **condition** avec `if` et `[ ... ]`, et une **boucle** avec `for`. Voici un script qui teste l'existence d'un dossier et compte jusqu'à 3.", cmd: "printf '#!/bin/bash\\nif [ -d /tmp ]; then echo \"/tmp existe\"; fi\\nfor i in 1 2 3; do echo \"tour $i\"; done\\n' > test.sh && bash test.sh", m: "^printf .+ > test\\.sh && bash test\\.sh$", z: { fs: ["salut.sh", "test.sh"] }, title: "if et for" },
    { say: "`$?` contient le **code de retour** de la dernière commande : 0 = succès, autre = erreur. C'est ce que les scripts et les pipelines CI testent.", cmd: "ls /tmp > /dev/null; echo \"code : $?\"", m: "^ls /tmp > /dev/null; echo \"code : \\$\\?\"$", title: "Le code de retour" },
    { say: "**Piège** : les espaces comptent. `[ -d /tmp ]` exige des espaces autour des crochets, et `nom = valeur` (avec espaces) n'est pas une affectation. Commence les scripts par `set -euo pipefail` pour les arrêter à la première erreur." }
  ],
  recap: ["Shebang `#!/bin/bash`, `chmod +x`, puis `./script`.", "`$1` : premier argument ; `$?` : code de retour (0 = succès).", "`if [ ... ]; then ... fi` et `for x in ...; do ... done`."],
  quiz: [["À quoi sert la première ligne `#!/bin/bash` ?", ["Indiquer l'interpréteur du script", "Commenter le script", "Donner le nom du script", "Activer le débogage"], "Le shebang dit au système quel programme lance le fichier."], ["Quel code de retour signifie succès ?", ["0", "1", "-1", "255"], "0 = succès, toute autre valeur = échec."]]
},
{
  t: "Installer des logiciels avec apt", goal: "Rechercher, installer et retirer un paquet sur Debian ou Ubuntu.",
  init: { ctx: ["distribution : Debian"], sys: [] },
  steps: [
    { say: "Sur Debian et Ubuntu, les logiciels s'installent par **paquets** depuis des dépôts officiels. `apt` récupère le paquet et ses dépendances. Il faut d'abord rafraîchir la liste des paquets disponibles.", cmd: "sudo apt-get update", run: "sudo apt-get update | cat", max: 6, title: "Rafraîchir la liste" },
    { say: "`apt-cache policy` indique quelle version serait installée et d'où elle vient.", cmd: "apt-cache policy cowsay", max: 6, title: "Voir le candidat" },
    { say: "`apt-get install -y` installe sans poser de question. L'option `-qq` réduit la verbosité (utile dans les scripts).", cmd: "sudo apt-get install -y -qq cowsay", run: "sudo apt-get install -y -qq cowsay 2>&1 | cat", drop: /Reading database|debconf:|Selecting previously|Preparing to unpack|Unpacking (?!cowsay)|Setting up (?!cowsay)/, max: 6, z: { sys: ["cowsay (installé)"] }, title: "Installer" },
    { say: "On vérifie que le programme est là, puis on l'utilise.", cmd: "/usr/games/cowsay Linux", title: "Utiliser" },
    { say: "`dpkg -l` liste ce qui est installé, `dpkg -L cowsay` les fichiers qu'un paquet a posés.", cmd: "dpkg -L cowsay | head -n 4", m: "^dpkg -L cowsay( \\| head -n 4)?$", title: "Ce qui a été posé" },
    { say: "`apt-get remove` retire le programme, `purge` retire aussi sa configuration. **Piège** : n'installe que depuis des dépôts de confiance, et lis la liste des paquets supplémentaires avant de valider.", cmd: "sudo apt-get remove -y -qq cowsay", run: "sudo apt-get remove -y -qq cowsay 2>&1 | cat", drop: /Reading database/, max: 4, z: { sys: [] }, title: "Retirer" }
  ],
  recap: ["`apt update` rafraîchit la liste ; `apt install` installe ; `apt remove` / `purge` retire.", "`apt-cache policy`, `dpkg -l`, `dpkg -L` pour enquêter.", "Les dépôts officiels sont la source de confiance."],
  quiz: [["Pourquoi faire `apt update` avant d'installer ?", ["Pour connaître les paquets et versions disponibles", "Pour mettre à jour le noyau", "Pour supprimer le cache", "Pour changer de dépôt"], "update rafraîchit l'index ; upgrade installe les mises à jour."], ["Quelle différence entre remove et purge ?", ["purge supprime aussi la configuration", "remove supprime aussi les dépendances", "purge garde les fichiers", "Aucune"], "purge retire les fichiers de configuration."]]
}
];
