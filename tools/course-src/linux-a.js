// Linux, leçons 1 à 13.
const ctx = (...x) => ({ ctx: x });
module.exports = [
{
  t: "Ouvrir un terminal et parler au shell", goal: "Comprendre ce qu'est un terminal, un shell, et lancer tes premières commandes.",
  init: { ctx: [], fs: [] },
  steps: [
    { say: "Un **terminal** est une fenêtre où tu tapes du texte. Le **shell** (ici `bash`) lit ce que tu tapes, lance le programme demandé et affiche le résultat. Presque tout sous Linux se pilote ainsi, sur ton poste comme sur un serveur à distance.", z: ctx("shell : bash") },
    { say: "`whoami` affiche le nom de l'utilisateur connecté. C'est la première question à se poser sur un serveur : qui suis-je ?", cmd: "whoami", z: ctx("shell : bash", "utilisateur : student"), title: "Qui suis-je ?" },
    { say: "`hostname` affiche le nom de la machine. Utile quand on enchaîne plusieurs serveurs en SSH.", cmd: "hostname", z: ctx("shell : bash", "utilisateur : student", "machine : poste"), title: "Quelle machine ?" },
    { say: "`echo` affiche le texte qu'on lui donne. Les guillemets servent à garder les espaces ensemble.", cmd: "echo \"Bonjour Linux\"", m: "^echo .+$", title: "Afficher du texte" },
    { say: "`uname -s` donne le nom du noyau. Le **noyau** (kernel) est le cœur du système ; « Linux » ne désigne à l'origine que lui.", cmd: "uname -s", title: "Le noyau" },
    { say: "**Piège** : Linux distingue les majuscules des minuscules. `Whoami` n'existe pas. Et une commande réussie qui n'affiche rien, ce n'est pas une erreur : « pas de nouvelle, bonne nouvelle »." }
  ],
  recap: ["Le terminal affiche, le shell interprète : `bash` est le shell le plus courant.", "`whoami` = qui je suis ; `hostname` = sur quelle machine.", "`echo texte` affiche du texte.", "Linux est sensible à la casse."],
  quiz: [["Quel programme lit et exécute les commandes que tu tapes ?", ["Le shell (bash)", "Le noyau seul", "Le navigateur", "Le BIOS"], "Le shell interprète la ligne puis lance le programme demandé."], ["`Whoami` (avec un W majuscule) donne…", ["Une erreur : commande introuvable", "Le même résultat que whoami", "Le nom de la machine", "Rien, sans erreur"], "Linux est sensible à la casse : `Whoami` et `whoami` sont deux noms différents."]]
},
{
  t: "Se déplacer : pwd, ls, cd", goal: "Savoir où tu es, voir ce qu'il y a autour et changer de dossier.",
  setup: "mkdir -p ~/projets/site ~/projets/api ~/documents; touch ~/projets/notes.txt ~/documents/cv.pdf",
  init: { ctx: ["dossier : /home/student"], fs: ["documents/", "projets/"] },
  steps: [
    { say: "Le système de fichiers est un **arbre** de dossiers. Tu es toujours « quelque part » : le **dossier courant**. `pwd` (print working directory) l'affiche en chemin complet.", cmd: "pwd", title: "Où suis-je ?" },
    { say: "`ls` liste le contenu du dossier courant. Ici, deux dossiers dans ton dossier personnel.", cmd: "ls", title: "Regarder autour" },
    { say: "`cd` (change directory) entre dans un dossier. Le dossier courant change : la zone de gauche suit.", cmd: "cd projets", z: { ctx: ["dossier : /home/student/projets"], fs: ["api/", "site/", "notes.txt"] }, title: "Entrer dans un dossier" },
    { say: "`ls -l` affiche une ligne par élément avec le type, les droits, le propriétaire, la taille et la date. Les dossiers commencent par `d`.", cmd: "ls -l", title: "Le détail" },
    { say: "`cd ..` remonte d'un niveau, et `cd` seul te ramène chez toi. `~` est un raccourci vers ton dossier personnel.", cmd: "cd ..", z: { ctx: ["dossier : /home/student"], fs: ["documents/", "projets/"] }, title: "Remonter" },
    { say: "**Piège** : un chemin qui commence par `/` est **absolu** (depuis la racine), sinon il est **relatif** au dossier courant. `cd projets` ne marche que depuis le bon endroit ; `cd /home/student/projets` marche de partout." }
  ],
  recap: ["`pwd` : où je suis. `ls` : ce qu'il y a ici. `cd dossier` : y aller.", "`cd ..` remonte, `cd` seul et `~` ramènent au dossier personnel.", "Chemin absolu = commence par `/` ; relatif = depuis le dossier courant."],
  quiz: [["Que fait `cd ..` ?", ["Remonte au dossier parent", "Retourne à la racine /", "Crée un dossier", "Liste les dossiers cachés"], "`..` désigne le dossier parent."], ["Lequel est un chemin absolu ?", ["/home/student/projets", "projets/api", "../documents", "~projets"], "Un chemin absolu commence par `/` : il part de la racine."]]
},
{
  t: "L'arborescence : où se range quoi", goal: "Reconnaître les dossiers standards de Linux et savoir où chercher.",
  init: { ctx: ["dossier : /home/student"], fs: [] },
  steps: [
    { say: "Tout part de la **racine** `/`. Il n'y a pas de lecteurs `C:` ou `D:` : les disques sont rattachés quelque part dans le même arbre. Regardons-la.", cmd: "ls /", z: { fs: ["/bin /usr : programmes", "/etc : configuration", "/home : dossiers personnels", "/var : données qui changent", "/tmp : fichiers temporaires"] }, title: "La racine" },
    { say: "`/etc` contient la **configuration** du système, en fichiers texte. `/etc/os-release` dit quelle distribution tourne.", cmd: "cat /etc/os-release", max: 5, title: "Configuration" },
    { say: "`/home` abrite un dossier par utilisateur ; `/root` est celui de l'administrateur. Tes fichiers sont chez toi, tu n'as pas à toucher au reste.", cmd: "ls /home", title: "Les utilisateurs" },
    { say: "`/var` contient ce qui grossit : journaux (`/var/log`), bases de données, files d'attente. Quand un disque se remplit, c'est souvent là qu'il faut regarder.", cmd: "ls /var", title: "Ce qui change" },
    { say: "`/tmp` est vidé régulièrement : n'y laisse rien d'important. `/usr/bin` contient les commandes installées, et `which` dit d'où vient une commande.", cmd: "which ls", title: "Où est une commande ?" },
    { say: "**Piège** : sur les distributions récentes, `/bin` est un simple lien vers `/usr/bin` : c'est normal, ne cherche pas deux copies." }
  ],
  recap: ["`/` est la racine unique de l'arbre.", "`/etc` = configuration, `/home` = utilisateurs, `/var` = données qui bougent, `/tmp` = temporaire.", "`which commande` indique le fichier exécuté."],
  quiz: [["Où trouve-t-on la configuration du système ?", ["/etc", "/tmp", "/home", "/var/log"], "`/etc` regroupe les fichiers de configuration."], ["Les journaux (logs) sont rangés…", ["Dans /var/log", "Dans /bin", "Dans /etc/log", "Dans /home"], "`/var` contient les données qui évoluent, dont `/var/log`."]]
},
{
  t: "Créer des fichiers et des dossiers", goal: "Créer l'arborescence d'un petit projet en ligne de commande.",
  init: { ctx: ["dossier : /home/student"], fs: [] },
  steps: [
    { say: "`mkdir` crée un dossier. L'option `-p` crée aussi les dossiers parents manquants et ne se plaint pas si le dossier existe déjà : pratique dans les scripts.", cmd: "mkdir -p appli/src", z: { fs: [{ k: "appli", t: "appli/" }, "appli/src/"] }, title: "Créer un dossier" },
    { say: "`touch` crée un fichier vide (ou met à jour la date d'un fichier existant).", cmd: "touch appli/README.md", z: { fs: ["appli/", "appli/src/", "appli/README.md"] }, title: "Créer un fichier" },
    { say: "`echo` avec `>` écrit dans un fichier : il est **créé ou écrasé**. C'est la façon la plus rapide de remplir un petit fichier.", cmd: "echo \"Mon appli\" > appli/README.md", m: "^echo .+ > appli/README\\.md$", title: "Écrire dedans" },
    { say: "`>>` **ajoute** à la fin au lieu d'écraser. Retiens la différence : `>` remplace, `>>` complète.", cmd: "echo \"Version 1\" >> appli/README.md", m: "^echo .+ >> appli/README\\.md$", title: "Ajouter" },
    { say: "`cat` affiche le contenu d'un fichier. Les deux lignes sont là, dans l'ordre.", cmd: "cat appli/README.md", title: "Relire" },
    { say: "**Piège** : un seul `>` sur un fichier important l'écrase sans demander. Avant de rediriger, demande-toi : écraser ou ajouter ?" }
  ],
  recap: ["`mkdir -p` crée un dossier et ses parents.", "`touch` crée un fichier vide.", "`>` écrase, `>>` ajoute.", "`cat` affiche un fichier."],
  quiz: [["`echo a > f.txt` puis `echo b > f.txt` : que contient f.txt ?", ["b seulement", "a puis b", "a seulement", "Rien"], "`>` écrase à chaque fois : seul le dernier contenu reste."], ["Que fait `mkdir -p a/b/c` si `a` n'existe pas ?", ["Crée a, a/b et a/b/c", "Échoue", "Crée seulement c", "Crée un fichier"], "`-p` crée les parents manquants."]]
},
{
  t: "Copier, déplacer, renommer, supprimer", goal: "Manipuler des fichiers sans rien perdre par accident.",
  setup: "mkdir -p ~/work && cd ~/work && echo rapport > a.txt && echo notes > b.txt",
  init: { ctx: ["dossier : /home/student/work"], fs: ["a.txt", "b.txt"] },
  steps: [
    { say: "`cp source destination` copie. Le fichier d'origine reste en place.", cmd: "cp a.txt copie.txt", z: { fs: ["a.txt", "b.txt", "copie.txt"] }, title: "Copier" },
    { say: "`mv` déplace **ou renomme** : renommer, c'est déplacer vers un autre nom.", cmd: "mv copie.txt archive.txt", z: { fs: ["a.txt", "b.txt", { k: "copie.txt", t: "archive.txt" }] }, title: "Renommer" },
    { say: "Pour ranger, on crée un dossier puis on y déplace le fichier. Un nom de dossier en destination signifie « mets-le dedans ».", cmd: "mkdir sauvegardes && mv archive.txt sauvegardes/", z: { fs: ["a.txt", "b.txt", "sauvegardes/", "sauvegardes/archive.txt"] }, title: "Ranger" },
    { say: "`rm` supprime **définitivement** : il n'y a pas de corbeille en ligne de commande. `-i` demande confirmation avant chaque suppression.", cmd: "rm b.txt", z: { fs: ["a.txt", "sauvegardes/", "sauvegardes/archive.txt"] }, title: "Supprimer" },
    { say: "Pour supprimer un dossier et son contenu, `rm -r`. À manier avec précaution : vérifie avec `ls` ce que tu vas perdre.", cmd: "rm -r sauvegardes", z: { fs: ["a.txt"] }, title: "Supprimer un dossier" },
    { say: "**Piège** : `rm -rf` ne pose aucune question et ne pardonne pas. Une faute de frappe dans le chemin (ou un espace de trop) peut effacer bien plus que prévu." }
  ],
  recap: ["`cp` copie, `mv` déplace ou renomme.", "`rm` supprime sans corbeille ; `rm -r` pour un dossier.", "`ls` avant `rm` : vérifie ce que tu vises."],
  quiz: [["Comment renomme-t-on un fichier ?", ["mv ancien nouveau", "rename ancien nouveau", "cp ancien nouveau", "touch nouveau"], "Renommer revient à déplacer vers un autre nom."], ["Où va un fichier supprimé avec `rm` ?", ["Nulle part : il est supprimé définitivement", "Dans la corbeille", "Dans /tmp", "Dans /var/trash"], "Il n'y a pas de corbeille : la suppression est définitive."]]
},
{
  t: "Obtenir de l'aide : --help, man, type", goal: "Trouver seul comment utiliser une commande.",
  init: { ctx: ["dossier : /home/student"], fs: [] },
  steps: [
    { say: "Personne ne connaît toutes les options. Le premier réflexe : `--help`, un résumé court donné par presque toutes les commandes.", cmd: "ls --help", max: 8, title: "Le résumé" },
    { say: "`man` ouvre le **manuel** complet (on quitte avec `q`). Ici, les premières lignes de la page de `ls`, sans l'afficheur interactif.", cmd: "man ls | head -n 12", noRun: true, out: "LS(1)                            User Commands                           LS(1)\n\nNAME\n       ls - list directory contents\n\nSYNOPSIS\n       ls [OPTION]... [FILE]...\n\nDESCRIPTION\n       List information about the FILEs (the current directory by default).", m: "^man ls( \\| head -n 12)?$", title: "Le manuel" },
    { say: "`type` dit ce qu'est un mot : un programme, un alias, une fonction ou une commande interne du shell.", cmd: "type cd", title: "Quelle sorte de commande ?" },
    { say: "`which` montre le chemin du programme qui sera exécuté. `type -a` donne toutes les correspondances.", cmd: "which grep", title: "Où est-elle ?" },
    { say: "Quand tu ne connais pas le nom de la commande, cherche dans les descriptions du manuel avec `man -k` (ou `apropos`).", cmd: "man -k \"copy files\"", noRun: true, out: "cp (1)  - copy files and directories\ninstall (1)  - copy files and set attributes\nrsync (1)  - a fast, versatile, remote (and local) file-copying tool", m: "^man -k .+$", title: "Chercher par sujet" },
    { say: "**Piège** : `cd` n'a pas de page `man` propre : c'est une commande interne du shell, son aide est dans `help cd`." }
  ],
  recap: ["`commande --help` : résumé rapide.", "`man commande` : manuel complet (`q` pour quitter).", "`type` et `which` : d'où vient la commande.", "`man -k mot` : chercher par sujet."],
  quiz: [["Comment quitter la page `man` ?", ["En tapant q", "Avec Ctrl+S", "Avec exit", "Avec Échap deux fois"], "`q` ferme l'afficheur du manuel."], ["`cd` est…", ["Une commande interne du shell", "Un fichier dans /usr/bin", "Un alias de ls", "Un service"], "`type cd` le confirme : elle est interne au shell."]]
},
{
  t: "Lire un fichier : cat, head, tail, wc", goal: "Parcourir un fichier texte sans l'ouvrir dans un éditeur.",
  setup: "seq 1 40 | sed 's/^/ligne /' > ~/journal.log",
  init: { ctx: ["dossier : /home/student"], fs: ["journal.log (40 lignes)"] },
  steps: [
    { say: "`cat` affiche tout le fichier : parfait pour un petit fichier, pénible pour un long. Voyons plutôt les bouts utiles.", z: {} },
    { say: "`head` affiche le début : 10 lignes par défaut, `-n` choisit le nombre.", cmd: "head -n 3 journal.log", m: "^head -n ?\\d+ journal\\.log$", title: "Le début" },
    { say: "`tail` affiche la fin : c'est ce qu'on regarde dans un journal, car les événements récents sont en bas.", cmd: "tail -n 3 journal.log", m: "^tail -n ?\\d+ journal\\.log$", title: "La fin" },
    { say: "`tail -f` suit le fichier **en direct** : chaque nouvelle ligne s'affiche. On quitte avec Ctrl+C. Incontournable pour surveiller un service.", cmd: "tail -f journal.log", noRun: true, out: "ligne 31\nligne 32\n...\nligne 40\n(les nouvelles lignes apparaissent ici ; Ctrl+C pour quitter)", title: "Suivre en direct" },
    { say: "`wc -l` compte les lignes (`wc` = word count).", cmd: "wc -l journal.log", title: "Compter" },
    { say: "**Piège** : `cat` sur un énorme fichier inonde le terminal. Préfère `head`, `tail` ou `less` (flèches pour naviguer, `/mot` pour chercher, `q` pour quitter)." }
  ],
  recap: ["`head` = début, `tail` = fin, `-n` fixe le nombre de lignes.", "`tail -f` suit un fichier en direct.", "`wc -l` compte les lignes."],
  quiz: [["Quelle commande suit un journal en temps réel ?", ["tail -f", "head -f", "cat -f", "wc -f"], "`tail -f` affiche les lignes au fur et à mesure qu'elles arrivent."], ["`wc -l fichier` affiche…", ["Le nombre de lignes", "Le nombre de mots", "La taille en octets uniquement", "Les droits"], "`-l` compte les lignes."]]
},
{
  t: "Chercher dans le texte avec grep", goal: "Filtrer les lignes qui t'intéressent dans un fichier ou une sortie.",
  setup: "printf 'INFO demarrage\\nERROR disque plein\\nINFO connexion alice\\nWARN lenteur\\nerror reseau coupe\\nINFO connexion bob\\n' > ~/app.log",
  init: { ctx: ["dossier : /home/student"], fs: ["app.log (6 lignes)"] },
  steps: [
    { say: "`grep motif fichier` affiche les lignes qui **contiennent** le motif. C'est l'outil le plus utilisé pour fouiller des journaux.", cmd: "grep ERROR app.log", title: "Chercher" },
    { say: "`-i` ignore la casse : on trouve maintenant `ERROR` et `error`.", cmd: "grep -i error app.log", title: "Sans tenir compte de la casse" },
    { say: "`-v` **inverse** : toutes les lignes qui ne contiennent pas le motif. Ici, tout sauf les informations.", cmd: "grep -v INFO app.log", title: "Exclure" },
    { say: "`-c` compte les lignes trouvées au lieu de les afficher, et `-n` ajoute leur numéro.", cmd: "grep -c INFO app.log", title: "Compter" },
    { say: "`grep -n` montre où se trouve chaque ligne : pratique pour ouvrir le fichier au bon endroit.", cmd: "grep -n connexion app.log", title: "Numéroter" },
    { say: "**Piège** : le motif est une **expression régulière** : `.` veut dire « n'importe quel caractère ». Pour chercher un point littéral, utilise `grep -F` ou échappe-le (`\\.`)." }
  ],
  recap: ["`grep motif fichier` : lignes qui contiennent le motif.", "`-i` ignore la casse, `-v` inverse, `-c` compte, `-n` numérote.", "Le motif est une expression régulière."],
  quiz: [["Comment voir les lignes SANS le mot INFO ?", ["grep -v INFO", "grep -i INFO", "grep -c INFO", "grep -n INFO"], "`-v` inverse la sélection."], ["`grep -c` affiche…", ["Le nombre de lignes qui correspondent", "Les lignes en couleur", "Les lignes sans correspondance", "Le contexte"], "`-c` donne un compte au lieu des lignes."]]
},
{
  t: "Trouver des fichiers avec find", goal: "Retrouver un fichier par son nom, son type ou sa taille.",
  setup: "mkdir -p ~/projet/src ~/projet/docs; echo x > ~/projet/src/main.py; echo x > ~/projet/src/util.py; echo x > ~/projet/docs/guide.md; head -c 5000 /dev/zero > ~/projet/docs/image.bin",
  init: { ctx: ["dossier : /home/student"], fs: ["projet/", "projet/src/main.py", "projet/src/util.py", "projet/docs/guide.md", "projet/docs/image.bin (5 Ko)"] },
  steps: [
    { say: "`find dossier critères` parcourt tout l'arbre à partir du dossier donné. Sans critère, il liste tout.", cmd: "find projet", title: "Tout lister" },
    { say: "`-name` filtre par nom, avec des jokers entre guillemets pour que ce soit `find` (et pas le shell) qui les interprète.", cmd: "find projet -name \"*.py\"", title: "Par nom" },
    { say: "`-type f` ne garde que les fichiers, `-type d` que les dossiers.", cmd: "find projet -type d", title: "Par type" },
    { say: "`-size +1k` garde ce qui dépasse 1 Ko : pratique pour traquer ce qui remplit un disque.", cmd: "find projet -size +1k", title: "Par taille" },
    { say: "`-exec` lance une commande sur chaque résultat. `{}` est remplacé par le fichier, `\\;` termine la commande.", cmd: "find projet -name \"*.py\" -exec wc -l {} \\;", m: "^find projet -name \"\\*\\.py\" -exec .+ \\{\\} \\\\;$", title: "Agir sur les résultats" },
    { say: "**Piège** : sans guillemets, `*.py` est développé par le shell dans le dossier courant avant que `find` ne le voie. Mets toujours le motif entre guillemets." }
  ],
  recap: ["`find dossier -name \"*.ext\"` cherche par nom.", "`-type f|d`, `-size +1k` filtrent par type et par taille.", "`-exec commande {} \;` agit sur chaque résultat."],
  quiz: [["Pourquoi mettre `\"*.py\"` entre guillemets ?", ["Pour que find reçoive le motif tel quel", "Pour accélérer find", "Pour ignorer la casse", "C'est facultatif et sans effet"], "Sans guillemets, le shell développerait le joker avant find."], ["Quelle option ne garde que les dossiers ?", ["-type d", "-dir", "-folder", "-name d"], "`-type d` filtre sur les dossiers."]]
},
{
  t: "Redirections et tubes", goal: "Enchaîner des commandes et diriger leur sortie vers un fichier.",
  setup: "printf 'bob\\nalice\\ncharlie\\nalice\\nbob\\nalice\\n' > ~/visites.txt",
  init: { ctx: ["dossier : /home/student"], fs: ["visites.txt"] },
  steps: [
    { say: "Chaque commande a une **entrée** (stdin), une **sortie** (stdout) et une sortie d'**erreurs** (stderr). Le shell permet de les brancher ailleurs.", z: {} },
    { say: "Le **tube** `|` envoie la sortie d'une commande vers l'entrée de la suivante. Ici, on trie les noms.", cmd: "sort visites.txt | head -n 3", m: "^sort visites\\.txt \\| head -n 3$", title: "Le tube" },
    { say: "On peut chaîner autant de commandes qu'on veut : trier, supprimer les doublons, compter.", cmd: "sort visites.txt | uniq -c", title: "Chaîner" },
    { say: "`>` envoie la sortie dans un fichier. Rien ne s'affiche : c'est dans le fichier.", cmd: "sort visites.txt | uniq > uniques.txt", z: { fs: ["visites.txt", "uniques.txt"] }, title: "Vers un fichier" },
    { say: "Les **erreurs** ont leur propre canal : `2>` les redirige. Ici, on cache le message d'erreur dans `/dev/null`, le « trou noir » du système.", cmd: "ls /dossier-inexistant 2> /dev/null", title: "Faire taire les erreurs" },
    { say: "**Piège** : `commande > fichier` ne capture pas les erreurs, qui s'affichent quand même. Pour tout capturer : `commande > fichier 2>&1`." }
  ],
  recap: ["`|` branche la sortie d'une commande sur l'entrée de la suivante.", "`>` écrase un fichier, `>>` ajoute, `2>` redirige les erreurs.", "`/dev/null` avale tout ce qu'on lui envoie."],
  quiz: [["Que fait `|` ?", ["Envoie la sortie de gauche vers l'entrée de droite", "Écrit dans un fichier", "Lance deux commandes en parallèle sans lien", "Redirige les erreurs"], "Le tube relie deux commandes."], ["Comment rediriger les erreurs vers un fichier ?", ["commande 2> erreurs.txt", "commande > erreurs.txt", "commande | erreurs.txt", "commande 1> erreurs.txt"], "Le canal 2 est celui des erreurs."]]
},
{
  t: "Trier, dédoublonner, découper", goal: "Transformer un fichier en tableau de résultats avec sort, uniq, cut et tr.",
  setup: "printf 'alice;paris;31\\nbob;lyon;25\\ncharlie;paris;42\\ndiane;nice;25\\n' > ~/gens.csv",
  init: { ctx: ["dossier : /home/student"], fs: ["gens.csv (4 lignes)"] },
  steps: [
    { say: "`cut` extrait des colonnes : `-d` fixe le séparateur, `-f` choisit le champ. Ici, la ville (2e champ).", cmd: "cut -d \";\" -f 2 gens.csv", m: "^cut -d ?[\";']; ?[\";']? -f ?\\d gens\\.csv$", title: "Extraire une colonne" },
    { say: "`sort` trie par ordre alphabétique ; `-n` trie numériquement, `-r` inverse, `-k` choisit la colonne et `-t` le séparateur.", cmd: "sort -t \";\" -k 3 -n gens.csv", m: "^sort -t ?\"?;\"? -k ?3 -n gens\\.csv$", title: "Trier par âge" },
    { say: "`uniq` supprime les doublons **consécutifs** : il faut donc trier avant. `-c` compte les occurrences.", cmd: "cut -d \";\" -f 2 gens.csv | sort | uniq -c", m: "^cut -d ?\";\" -f ?2 gens\\.csv \\| sort \\| uniq -c$", title: "Compter par ville" },
    { say: "`tr` remplace ou supprime des caractères. Ici, on met les noms en majuscules.", cmd: "cut -d \";\" -f 1 gens.csv | tr a-z A-Z", m: "^cut -d ?\";\" -f ?1 gens\\.csv \\| tr a-z A-Z$", title: "Transformer" },
    { say: "`sort | uniq -c | sort -rn` est un grand classique : le palmarès des valeurs les plus fréquentes.", cmd: "cut -d \";\" -f 2 gens.csv | sort | uniq -c | sort -rn", m: "^cut -d ?\";\" -f ?2 gens\\.csv \\| sort \\| uniq -c \\| sort -rn$", title: "Le palmarès" },
    { say: "**Piège** : `uniq` sans `sort` laisse passer les doublons non adjacents. Et `sort` classe `10` avant `2` sans `-n` : l'ordre alphabétique n'est pas l'ordre numérique." }
  ],
  recap: ["`cut -d sep -f n` extrait une colonne.", "`sort` (avec `-n`, `-r`, `-k`) trie ; `uniq -c` compte les doublons consécutifs.", "`sort | uniq -c | sort -rn` donne le palmarès."],
  quiz: [["Pourquoi trier avant `uniq` ?", ["uniq ne supprime que les doublons consécutifs", "uniq ne lit que les fichiers triés par date", "sort accélère uniq", "uniq refuse sinon de s'exécuter"], "Sans tri, deux lignes identiques éloignées ne sont pas fusionnées."], ["`sort -n` sert à…", ["Trier numériquement", "Trier à l'envers", "Supprimer les doublons", "Numéroter les lignes"], "Sans -n, 10 passe avant 2."]]
},
{
  t: "Les droits : lire, écrire, exécuter", goal: "Lire la colonne des droits de ls -l et comprendre qui peut faire quoi.",
  setup: "mkdir -p ~/droits && cd ~/droits && echo 'echo salut' > script.sh && echo secret > prive.txt && chmod 600 prive.txt",
  init: { ctx: ["dossier : /home/student/droits"], fs: ["script.sh", "prive.txt"] },
  steps: [
    { say: "Chaque fichier a trois jeux de droits : pour le **propriétaire** (u), son **groupe** (g) et **les autres** (o). Chaque jeu combine `r` (lire), `w` (écrire) et `x` (exécuter).", cmd: "ls -l", title: "Lire les droits" },
    { say: "Décryptage de `-rw-r--r--` : le premier signe est le type (`-` fichier, `d` dossier), puis `rw-` pour le propriétaire, `r--` pour le groupe, `r--` pour les autres. `prive.txt` n'est lisible que par son propriétaire.", z: {} },
    { say: "Essayons d'exécuter `script.sh` : il n'a pas le droit `x`, le système refuse.", cmd: "./script.sh", title: "Pas exécutable" },
    { say: "`chmod +x` ajoute le droit d'exécution. Les lettres `u+x`, `g-w`, `o-r` permettent de cibler un jeu précis.", cmd: "chmod +x script.sh", title: "Donner le droit x" },
    { say: "Le `x` est apparu dans `ls -l`, et le script s'exécute.", cmd: "./script.sh", title: "Exécuter" },
    { say: "**Piège** : sur un **dossier**, `x` veut dire « avoir le droit d'entrer dedans » et `r` « lister son contenu ». Un dossier sans `x` est inaccessible même si tu peux le lire." }
  ],
  recap: ["Trois jeux : propriétaire, groupe, autres ; chacun en `r`, `w`, `x`.", "`ls -l` affiche les droits ; `chmod +x` rend un fichier exécutable.", "Sur un dossier, `x` = pouvoir y entrer."],
  quiz: [["Que signifie `-rwxr-xr--` ?", ["Fichier ; propriétaire rwx, groupe r-x, autres r--", "Dossier ; tout le monde rwx", "Fichier ; propriétaire r--, groupe r-x, autres rwx", "Lien symbolique"], "Le premier caractère est le type, puis trois fois trois droits."], ["Pourquoi `./script.sh` échoue sans chmod ?", ["Le fichier n'a pas le droit x", "Le fichier est vide", "Bash est absent", "Le dossier est protégé"], "Pour exécuter un fichier, le droit x est nécessaire."]]
},
{
  t: "chmod en octal et umask", goal: "Lire et écrire les droits sous forme de chiffres comme 644 ou 755.",
  setup: "mkdir -p ~/octal && cd ~/octal && touch a.txt b.txt c.sh",
  init: { ctx: ["dossier : /home/student/octal"], fs: ["a.txt", "b.txt", "c.sh"] },
  steps: [
    { say: "Chaque droit vaut un chiffre : **r = 4**, **w = 2**, **x = 1**. On les additionne pour chaque jeu. `rw-` = 4+2 = **6** ; `r-x` = 4+1 = **5** ; `rwx` = **7**. Trois chiffres : propriétaire, groupe, autres.", z: {} },
    { say: "`chmod 644` donne `rw-r--r--` : le propriétaire lit et écrit, les autres lisent. C'est la valeur classique d'un fichier ordinaire.", cmd: "chmod 644 a.txt && ls -l a.txt", m: "^chmod 644 a\\.txt && ls -l a\\.txt$", title: "644" },
    { say: "`chmod 755` donne `rwxr-xr-x` : typique d'un script ou d'un dossier que tout le monde doit pouvoir parcourir.", cmd: "chmod 755 c.sh && ls -l c.sh", m: "^chmod 755 c\\.sh && ls -l c\\.sh$", title: "755" },
    { say: "`chmod 600` ne laisse que le propriétaire lire et écrire : le bon choix pour une clé privée ou un mot de passe.", cmd: "chmod 600 b.txt && ls -l b.txt", m: "^chmod 600 b\\.txt && ls -l b\\.txt$", title: "600" },
    { say: "Les droits des **nouveaux** fichiers viennent de `umask`, qui retire des droits au maximum possible (666 pour un fichier, 777 pour un dossier). Avec `0022`, un fichier naît en 644.", cmd: "umask", title: "Le masque" },
    { say: "**Piège** : `chmod 777` « pour que ça marche » donne l'écriture à tout le monde : c'est presque toujours un mauvais réflexe. Cherche plutôt le bon propriétaire ou le bon groupe." }
  ],
  recap: ["r=4, w=2, x=1 : on additionne par jeu (propriétaire, groupe, autres).", "644 = fichier ordinaire, 755 = script ou dossier, 600 = secret.", "`umask` retire des droits aux nouveaux fichiers."],
  quiz: [["Que vaut `rwxr-xr-x` en octal ?", ["755", "644", "775", "557"], "rwx = 7, r-x = 5, r-x = 5."], ["Quel mode convient à une clé privée SSH ?", ["600", "777", "644", "666"], "Seul le propriétaire doit pouvoir la lire."]]
}
];
