// ==========================================================================
// DEVARENA - SCÈNE VIVANTE LINUX : CE QUE L'APPRENANT PEUT TOUCHER
// Fiches des objets, explication des morceaux de la commande, essais libres.
// Les essais sont joués par le petit shell de la page (scene-linux-sim.js) sur une copie de la machine :
// la leçon ne bouge pas. Un essai qu'il ne sait pas calculer n'est jamais proposé.
// Dépend de scene3d.js, scene-linux-sim.js, scene-linux.js et scene-linux-films.js.
// ==========================================================================

function createLinuxScene(root, lesson, hooks = {}) {
  const Sim = LinuxSim, L = LinuxWorld.plan(lesson), { base } = Sim;
  const beforeOf = i => (i > 0 ? lesson.steps[i - 1].state : lesson.steps[0].state.was || lesson.steps[0].state);

  // --- Essais libres ---
  function simulate(cmd, state) {
    const r = Sim.run(cmd, state);
    return { after: r.state, out: r.out, exact: r.exact, code: r.code };
  }
  // Par leçon : [libellé, commande, 1 si l'erreur est voulue]
  const TRIES = {
    1: [['Et avec sudo ?', 'sudo whoami'], ['Avec une majuscule', 'Whoami', 1], ['Dans quel dossier suis-je ?', 'pwd'], ['Lire une variable', 'echo $HOME']],
    2: [['Remonter d\'un cran', 'cd ..'], ['Entrer dans projets', 'cd projets'], ['Entrer dans documents', 'cd documents'], ['Rentrer chez moi', 'cd'], ['Regarder autour de moi', 'ls'], ['Un dossier qui n\'existe pas', 'cd photos', 1]],
    3: [['Aller à la racine', 'cd /'], ['Aller dans /etc', 'cd /etc'], ['Ce que contient /etc', 'ls /etc'], ['Écrire dans /etc', 'touch /etc/essai', 1], ['Rentrer chez moi', 'cd']],
    4: [['Sans -p, dossier déjà là', 'mkdir appli', 1], ['Écraser le fichier', 'echo "Tout neuf" > appli/README.md'], ['Ajouter une ligne', 'echo "Version 2" >> appli/README.md'], ['Un fichier dans src', 'touch appli/src/main.py'], ['Regarder dedans', 'ls appli']],
    5: [['Copier vers un autre nom', 'cp a.txt b2.txt'], ['Renommer a.txt', 'mv a.txt rapport.txt'], ['Supprimer un dossier sans -r', 'rm sauvegardes', 1], ['Lire a.txt', 'cat a.txt'], ['Supprimer a.txt', 'rm a.txt'], ['Créer un dossier', 'mkdir vieux']],
    6: [['type sur un programme', 'type grep'], ['Où est man ?', 'which man'], ['type sur echo', 'type echo']],
    7: [['Une seule ligne', 'head -n 1 journal.log'], ['La toute dernière', 'tail -n 1 journal.log'], ['Une ligne au milieu', 'head -n 20 journal.log | tail -n 1'], ['Compter ce qui sort', 'tail -n 5 journal.log | wc -l']],
    8: [['Chercher bob', 'grep bob app.log'], ['Un mot absent', 'grep panne app.log', 1], ['Compter les erreurs, casse ignorée', 'grep -ic error app.log'], ['Deux filtres à la suite', 'grep INFO app.log | grep alice']],
    9: [['Les fichiers .md', 'find projet -name "*.md"'], ['Seulement les fichiers', 'find projet -type f'], ['Combien d\'éléments ?', 'find projet | wc -l'], ['Seulement dans src', 'find projet/src']],
    10: [['uniq sans trier avant', 'uniq -c visites.txt'], ['Compter les lignes', 'wc -l visites.txt'], ['Qui vient le plus ?', 'sort visites.txt | uniq -c | sort -rn'], ['Laisser voir l\'erreur', 'ls /dossier-inexistant', 1], ['Ajouter un visiteur', 'echo diane >> visites.txt']],
    11: [['Les prénoms seulement', 'cut -d ";" -f 1 gens.csv'], ['uniq sans trier avant', 'cut -d ";" -f 2 gens.csv | uniq -c'], ['Les villes, sans doublon', 'cut -d ";" -f 2 gens.csv | sort -u'], ['Le plus âgé en premier', 'sort -t ";" -k 3 -rn gens.csv']],
    12: [['Retirer le droit de lire', 'chmod u-r prive.txt'], ['Lire prive.txt', 'cat prive.txt', 1], ['Retirer x', 'chmod -x script.sh'], ['Lancer script.sh', './script.sh', 1], ['Le lancer avec bash', 'bash script.sh']],
    13: [['Tout retirer', 'chmod 000 a.txt'], ['Lire a.txt', 'cat a.txt', 1], ['Tout permettre', 'chmod 777 a.txt'], ['Lecture seule', 'chmod 444 b.txt'], ['Écrire dans b.txt', 'echo note > b.txt', 1]],
    14: [['Donner le fichier sans sudo', 'chown root rapport.txt', 1], ['Lire rapport.txt', 'cat rapport.txt'], ['Le reprendre', 'sudo chown student:student rapport.txt'], ['Changer ses droits', 'chmod 600 rapport.txt', 1], ['Écrire dedans', 'echo ajout >> rapport.txt', 1]],
    15: [['Écrire dans /etc', 'touch /etc/essai', 1], ['Y écrire avec sudo', 'sudo touch /etc/essai'], ['Et sans sudo, qui suis-je ?', 'whoami'], ['Lister /etc', 'ls -l /etc']],
    16: [['Créer bob', 'sudo useradd -m -s /bin/bash bob'], ['Sans sudo', 'useradd bob', 1], ['Et moi ?', 'id'], ['Un compte inconnu', 'id carole', 1]],
    17: [['Arrêter un sleep', 'kill 7'], ['L\'arrêter de force', 'kill -9 8'], ['Combien de sleep ?', 'pgrep sleep | wc -l'], ['En lancer un autre', 'sleep 900 &']],
    18: [['En lancer deux', 'sleep 60 & sleep 90 &'], ['Voir les tâches', 'jobs'], ['Trouver leurs PID', 'pgrep -a sleep'], ['Tout arrêter', 'pkill sleep'], ['En lancer un', 'sleep 300 &']],
    19: [['Entre apostrophes', 'echo \'$HOME\''], ['Une variable qui n\'existe pas', 'echo "[$INCONNUE]"'], ['Sans export', 'ville=paris; env | grep ville', 1], ['Avec export', 'export ville=paris; env | grep ville'], ['Où est ls ?', 'which ls']],
    20: [['Tous les jours à 3 h', 'echo "0 3 * * * date" | crontab -'], ['Relire la crontab', 'crontab -l', 1], ['Tout effacer', 'crontab -r']],
    21: [['Démarrer nginx', 'sudo systemctl start nginx'], ['Arrêter nginx', 'sudo systemctl stop nginx'], ['Tourne-t-il ?', 'systemctl is-active nginx', 1], ['Sera-t-il lancé au démarrage ?', 'systemctl is-enabled nginx', 1]],
    22: [['Le nom de la machine', 'hostname'], ['Mon compte', 'whoami']],
    23: [['Sans -h', 'du -s gros'], ['Du plus petit au plus grand', 'du -ah gros | sort -h'], ['Supprimer le plus gros', 'rm gros/a.bin'], ['Peser à nouveau', 'du -sh gros']],
    24: [['Un seul dossier', 'tar -czf css.tar.gz site/css'], ['Sans compresser', 'tar -cf site.tar site'], ['Combien de fichiers dedans ?', 'tar -tzf site.tar.gz | wc -l'], ['Supprimer l\'original', 'rm -r site'], ['Extraire l\'archive', 'tar -xzf site.tar.gz']],
    25: [['Un autre prénom', './salut.sh Kevin'], ['Sans le droit d\'exécuter', 'chmod -x salut.sh && ./salut.sh', 1], ['Le confier à bash', 'bash salut.sh Linux'], ['Un code d\'échec', 'ls /absent; echo "code : $?"', 1]],
    26: [['Où suis-je ?', 'pwd'], ['Ce que contient /usr/games', 'ls /usr/games']],
    27: [['Changer le port', 'sed \'s/8080/9090/\' serveur.conf'], ['La première ligne', 'sed -n \'1p\' serveur.conf'], ['Un motif absent', 'sed \'s/absent/x/\' serveur.conf'], ['Revenir à l\'original', 'cp serveur.conf.bak serveur.conf'], ['Supprimer la ligne langue', 'sed \'/langue/d\' serveur.conf']],
    28: [['Les villes', 'awk \'{print $3}\' equipe.txt'], ['Les villes, comptées', 'awk \'{print $3}\' equipe.txt | sort | uniq -c'], ['Les moins de 30 ans', 'awk \'$2 < 30\' equipe.txt'], ['Ville puis prénom', 'awk \'{print $3, $1}\' equipe.txt']],
    29: [['Le joker « ? »', 'ls ?.txt'], ['Sans correspondance', 'ls *.pdf', 1], ['Voir ce que bash fabrique', 'echo *.txt'], ['Entre guillemets', 'echo "*.txt"'], ['Deux lots d\'accolades', 'echo {a,b}{1,2}']],
    30: [['Écrire à travers le raccourci', 'echo suite >> raccourci.txt', 1], ['Lire par l\'autre nom', 'cat dur.txt'], ['Supprimer le raccourci', 'rm raccourci.txt'], ['Un autre nom', 'ln dur.txt encore.txt'], ['Lister', 'ls -l']],
    31: [['Tout d\'un coup', 'echo "un deux trois" | xargs'], ['tee sans -a', 'echo "tout neuf" | tee liste.txt'], ['Compter les fichiers', 'ls | wc -l'], ['Créer un fichier temporaire', 'touch d.tmp']],
    32: [['Un dossier vide', 'mkdir vide && bash sauvegarde.sh vide; echo "code : $?"'], ['Sans argument', 'bash sauvegarde.sh', 1], ['Voir le résultat', 'ls']],
    33: [['Combien de lignes ?', 'wc -l access.log'], ['Seulement les erreurs 500', 'grep " 500 " access.log'], ['Les pages les plus vues', 'awk \'{print $7}\' access.log | sort | uniq -c | sort -rn | head -n 3'], ['Combien de 404 ?', 'awk \'$9 == 404 {n++} END {print n}\' access.log']],
    34: [['Créer mon fichier dans /tmp', 'touch /tmp/le-mien.txt'], ['Supprimer le mien', 'rm /tmp/le-mien.txt'], ['Supprimer celui de bob', 'rm -f /tmp/notes-bob.txt', 1], ['Retirer le droit spécial', 'chmod 755 partage'], ['Lire /etc/shadow', 'cat /etc/shadow', 1]],
    35: [['Le premier champ de meminfo', 'head -n 1 /proc/meminfo'], ['Baisser la limite', 'ulimit -n 256'], ['La relire', 'ulimit -n'], ['Combien de descripteurs ?', 'ls /proc/$$/fd | wc -l']]
  };
  const change = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  // Un essai vaut d'être proposé s'il se calcule et s'il montre quelque chose
  function worth(cmd, state, wanted) {
    let r;
    try { r = Sim.run(cmd, state); } catch (e) { return false; }
    // Une commande inconnue de ce petit shell n'est montrée que si l'erreur est voulue
    const sure = r.exact || wanted && !r.pipes.some(p => p.stages.some(s => s.opaque || s.live));
    if (!sure || !wanted && r.pipes.some(p => p.err.length)) return false;
    return r.out.length > 0 || change(r.state, state) || /^kill|^sleep/.test(cmd);
  }
  function tries(state, ctx) {
    if (ctx.idle && ctx.waiting) return [];
    const list = (TRIES[L.n] || []).filter(([, cmd, err]) => cmd !== ctx.cmd && worth(cmd, state, err)).map(([label, cmd]) => ({ label, cmd }));
    // On fait tourner la liste d'une étape à l'autre, pour ne pas proposer toujours les mêmes
    const k = list.length > 4 && !ctx.free ? ctx.i % list.length : 0;
    return [...list.slice(k), ...list.slice(0, k)].slice(0, 4);
  }

  // --- La commande, morceau par morceau ---
  const CMDS = {
    whoami: 'Affiche le nom de ton compte.', hostname: 'Affiche le nom de la machine.', echo: 'Écrit ses arguments à l\'écran.', uname: 'Demande au noyau de se présenter.', pwd: 'Affiche le dossier où tu es (print working directory).', ls: 'Liste le contenu d\'un dossier.', cd: 'Change de dossier (change directory).',
    cat: 'Affiche le contenu entier d\'un fichier.', which: 'Dit quel programme sera lancé pour ce nom.', mkdir: 'Crée un dossier (make directory).', touch: 'Crée un fichier vide, ou met sa date à jour s\'il existe.', cp: 'Copie un fichier.', mv: 'Déplace ou renomme.', rm: 'Supprime, sans corbeille.', man: 'Ouvre le manuel d\'une commande.',
    head: 'Garde le début : 10 lignes par défaut.', tail: 'Garde la fin : 10 lignes par défaut.', type: 'Dit ce qu\'est un nom pour bash : programme, commande interne, alias.', wc: 'Compte les lignes, les mots et les octets.', grep: 'Garde les lignes qui contiennent un motif.', find: 'Parcourt une arborescence et cherche des fichiers.',
    sort: 'Trie les lignes.', uniq: 'Réunit les lignes voisines identiques.', cut: 'Découpe chaque ligne et garde une colonne.', tr: 'Remplace des caractères par d\'autres.', chmod: 'Change les droits d\'un fichier.', umask: 'Affiche les droits retirés aux nouveaux fichiers.', id: 'Affiche ton numéro de compte et tes groupes.', groups: 'Affiche les groupes du compte.',
    sudo: 'Lance la commande qui suit au nom de root.', chown: 'Change le propriétaire, et le groupe après le `:`.', useradd: 'Crée un compte.', groupadd: 'Crée un groupe.', usermod: 'Modifie un compte.', getent: 'Cherche dans les bases du système : comptes, groupes, noms de machines.', userdel: 'Supprime un compte.',
    ps: 'Affiche les processus à l\'instant présent.', pgrep: 'Trouve des processus par leur nom.', pkill: 'Envoie un signal aux processus de ce nom.', top: 'Affiche les processus en direct. `q` pour quitter.', sleep: 'Attend le nombre de secondes donné. Ici, un programme qui dure, pour s\'exercer.', jobs: 'Liste les tâches de fond de ce terminal.', kill: 'Envoie un signal à un processus.',
    export: 'Transmet la variable aux programmes lancés ensuite.', env: 'Liste les variables d\'environnement.', crontab: 'Lit ou remplace ta liste de tâches planifiées.', systemctl: 'Pilote les services gérés par systemd.', journalctl: 'Lit le journal de systemd.', ip: 'Montre la configuration réseau.', ss: 'Liste les connexions et les ports ouverts.', curl: 'Envoie une demande à une adresse web.',
    df: 'Montre la place sur les disques.', du: 'Mesure la place prise par un dossier.', free: 'Montre la mémoire vive.', uptime: 'Dit depuis quand la machine tourne, et sa charge.', tar: 'Crée ou ouvre une archive.', zip: 'Crée une archive zip.', unzip: 'Ouvre une archive zip.', printf: 'Écrit un texte mis en forme.', bash: 'Lance un second bash.',
    'apt-get': 'Installe, met à jour et retire des paquets.', 'apt-cache': 'Consulte la liste des paquets.', '/usr/games/cowsay': 'Le chemin complet du programme installé.', dpkg: 'Le gestionnaire de paquets sur lequel apt s\'appuie.', sed: 'Modifie un texte, ligne par ligne.', awk: 'Travaille colonne par colonne.', stat: 'Affiche la fiche d\'un fichier.', ln: 'Crée un second nom, ou un raccourci.',
    readlink: 'Affiche le chemin contenu dans un lien.', xargs: 'Transforme ce qu\'il reçoit en arguments pour une commande.', tee: 'Écrit dans un fichier et laisse passer le texte.', ulimit: 'Lit ou change les limites de ce shell.'
  };
  // Options, par commande. « : » à la fin : l'option prend une valeur ({v} dans le texte)
  const OPTS = {
    ls: { '-l': 'Une ligne par élément : droits, propriétaire, taille, date.', '-ld': '`-l` pour les détails, `-d` pour la fiche du dossier lui-même et non son contenu.', '--help': 'Affiche le mode d\'emploi et s\'arrête.' },
    uname: { '-s': 'Seulement le nom du noyau.' }, mkdir: { '-p': 'Crée aussi les dossiers parents manquants, et ne dit rien si tout existe déjà.' },
    head: { '-n:': 'Garde {v} ligne(s) au lieu de 10.' }, tail: { '-n:': 'Garde {v} ligne(s) au lieu de 10.', '-f': 'Reste ouvert et affiche les nouvelles lignes dès qu\'elles arrivent. Ctrl+C pour arrêter.' },
    man: { '-k:': 'Cherche {v} dans les résumés de toutes les pages.' }, wc: { '-l': 'Compte seulement les lignes.' },
    rm: { '-r': 'Descend dans le dossier et supprime tout ce qu\'il contient.', '-v': 'Annonce chaque suppression.', '-f': 'Ne pose aucune question et ne se plaint pas si le fichier manque.' },
    grep: { '-i': 'Ignore la différence entre majuscules et minuscules.', '-v': 'Inverse : garde les lignes qui ne contiennent pas le motif.', '-c': 'Affiche seulement le nombre de lignes trouvées.', '-n': 'Ajoute le numéro de chaque ligne.', '-E': 'Expressions régulières étendues : `|`, `+` et les parenthèses s\'écrivent sans barre oblique.' },
    find: { '-name:': 'Le nom doit correspondre à {v}. Les guillemets empêchent bash de remplacer l\'étoile.', '-type:': '`d` : seulement les dossiers. `f` : seulement les fichiers.', '-size:': 'La taille : `+1k` veut dire plus d\'un kilo-octet.', '-perm:': '`-4000` : les fichiers qui portent le SUID.', '-print0': 'Sépare les noms par un caractère nul au lieu d\'un retour à la ligne.', '-exec': 'Lance la commande qui suit pour chaque fichier trouvé.', '{}': 'Remplacé par le chemin du fichier trouvé.', '\\;': 'Marque la fin de la commande donnée à `-exec`. La barre oblique le protège de bash.' },
    sort: { '-t:': 'Le caractère qui sépare les colonnes : {v}. Entre guillemets, car `;` a un sens pour bash.', '-k:': 'Trie sur la colonne {v}.', '-n': 'Compare des nombres, pas des lettres.', '-rn': '`-r` : du plus grand au plus petit. `-n` : ce sont des nombres.', '-rh': '`-r` : du plus grand au plus petit. `-h` : comprend 3,9M ou 980K.', '-u': 'Ne garde qu\'un exemplaire de chaque ligne.' },
    uniq: { '-c': 'Écrit devant chaque ligne combien de fois elle se répétait.' }, cut: { '-d:': 'Le caractère qui sépare les colonnes : {v}. Entre guillemets, car `;` a un sens pour bash.', '-f:': 'La colonne à garder : la {v}.' },
    sudo: { '-l': 'Liste ce que sudo te permet.' }, useradd: { '-m': 'Crée aussi son dossier personnel.', '-s:': 'Le shell qui s\'ouvrira à sa connexion : {v}.' }, usermod: { '-aG:': '`-G` donne les groupes supplémentaires, `-a` les ajoute sans retirer les autres.' }, userdel: { '-r': 'Supprime aussi son dossier personnel.' },
    ps: { aux: '`a` : tous les comptes. `u` : avec propriétaire et consommation. `x` : même sans terminal. Sans tiret, c\'est une vieille habitude Unix.', '-ef': '`-e` : tous les processus. `-f` : format complet, avec le parent (PPID).' }, pgrep: { '-a': 'Affiche la commande complète, pas seulement le PID.' }, kill: { '-9': 'SIGKILL : arrêt immédiat, sans prévenir le programme.' },
    crontab: { '-l': 'Affiche ta crontab.', '-r': 'Supprime toute ta crontab, sans confirmation.', '-': 'Lit la nouvelle crontab depuis le tube. Elle remplace l\'ancienne en entier.' }, systemctl: { '--now': 'Agit aussi tout de suite : avec `enable`, démarre le service en plus.' },
    journalctl: { '-u:': 'Seulement le service {v}.', '-n:': 'Les {v} dernières lignes.' }, ip: { '-brief': 'Une ligne par interface.' }, ss: { '-tln': '`-t` : TCP. `-l` : les ports qui écoutent. `-n` : des numéros plutôt que des noms.' }, curl: { '-sI': '`-s` : sans barre de progression. `-I` : seulement les en-têtes, pas la page.' },
    df: { '-h': 'Des tailles lisibles : K, M, G.' }, du: { '-sh': '`-s` : seulement le total. `-h` : des tailles lisibles.', '-ah': '`-a` : chaque fichier, pas seulement les dossiers. `-h` : des tailles lisibles.', '-s': 'Seulement le total.' }, free: { '-h': 'Des tailles lisibles : Mi, Gi.' },
    tar: { '-czvf': '`c` crée, `z` compresse, `v` nomme chaque fichier, `f` annonce le nom de l\'archive.', '-tzf': '`t` liste, `z` décompresse, `f` annonce le nom de l\'archive.', '-xzf': '`x` extrait, `z` décompresse, `f` annonce le nom de l\'archive.', '-C:': 'Va dans {v} avant d\'extraire. Le dossier doit exister.' }, zip: { '-rq': '`-r` : avec les sous-dossiers. `-q` : sans rien afficher.' }, unzip: { '-l': 'Liste le contenu sans l\'extraire.' },
    'apt-get': { '-y': 'Répond oui d\'avance à la question de confirmation.', '-qq': 'Affiche le minimum.' }, dpkg: { '-L:': 'Liste les fichiers posés par le paquet {v}.' },
    sed: { '-i.bak': 'Écrit dans le fichier, après en avoir gardé une copie en `.bak`.', '-n': 'N\'affiche que ce qu\'on demande avec `p`.', '-E': 'Expressions régulières étendues : les parenthèses capturent directement.' }, awk: { '-F:': 'Le séparateur de colonnes est `:` au lieu des espaces.' }, stat: { '-c:': 'Le format voulu. `%i` inode, `%h` nombre de noms, `%n` nom, `%N` nom et cible, `%a` droits en chiffres, `%A` en lettres, `%s` taille.' },
    ln: { '-s': 'Lien symbolique : un raccourci qui contient un chemin. Sans `-s`, c\'est un second nom.' }, xargs: { '-n:': 'Au plus {v} argument par lancement.', '-0': 'Les noms reçus sont séparés par un caractère nul : l\'autre moitié de `-print0`.' }, tee: { '-a': 'Ajoute à la fin au lieu d\'écraser.' },
    bash: { '-x': 'Annonce chaque commande avant de la lancer.', '-c:': 'Joue la ligne donnée entre apostrophes, puis se termine.' }, ulimit: { '-n': 'Le nombre maximal de fichiers ouverts.' }
  };
  const SIGNS = {
    '|': 'Le tube : la sortie de gauche devient l\'entrée de droite.', '&&': 'Lance la suite seulement si la commande d\'avant a réussi.', ';': 'Puis la commande suivante, quoi qu\'il soit arrivé avant.', '&': 'Lance en tâche de fond : le terminal rend la main tout de suite.',
    '>': 'Envoie la sortie dans ce fichier. Son ancien contenu est effacé.', '>>': 'Envoie la sortie à la fin de ce fichier.', '2>': 'Envoie seulement les erreurs vers ce fichier. `/dev/null` les fait disparaître.', '2>&1': 'Envoie les erreurs au même endroit que la sortie.'
  };
  const WORDS = {
    '$!': 'Le PID de la dernière tâche de fond.', '%1': 'La tâche de fond numéro 1, celle que `jobs` affiche.', '/proc/$$/fd': '`$$` est le PID de ce bash. Ce dossier liste ses fichiers ouverts.', '/proc/$$/status': '`$$` est le PID de ce bash. Ce fichier résume son état.', '..': 'Le dossier parent.', '.': 'Le dossier courant.', '+x': 'Ajoute le droit d\'exécuter.',
    'root:root': 'Le propriétaire, puis le groupe.', start: 'Démarre le service maintenant.', enable: 'Le lancera à chaque démarrage de la machine.', status: 'Affiche son état et ses derniers messages.', install: 'Télécharge et installe le paquet.', remove: 'Retire le paquet, garde sa configuration.', update: 'Rafraîchit la liste des paquets, sans rien installer.', policy: 'Montre la version installée et celle disponible.',
    address: 'Les adresses de chaque interface.', route: 'Les chemins de sortie du réseau.', group: 'La base des groupes.', 'a-z': 'Les lettres à remplacer.', 'A-Z': 'Les lettres qui les remplacent, dans le même ordre.', '"code': '', '1777': '1 : le sticky bit. 777 : tout le monde peut lire, écrire et entrer.', '2775': '2 : le SGID. 775 : le groupe peut écrire, les autres seulement lire et entrer.'
  };
  // Découpe sans casser ce qui est entre guillemets ou entre parenthèses
  function split(cmd) {
    const out = [];
    let cur = '', quote = '', depth = 0;
    for (let i = 0; i < cmd.length; i++) {
      const c = cmd[i];
      if (c === '\\' && quote !== '\'') { cur += c + (cmd[++i] || ''); continue; }
      if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === '\'') quote = c; else if (c === '(') depth++; else if (c === ')') depth--;
      if (c === ' ' && !quote && !depth) { out.push(cur); cur = ''; } else cur += c;
    }
    return out.concat(cur);
  }
  function plain(w, name) {
    if (WORDS[w]) return WORDS[w];
    if (/^\d{3}$/.test(w) && name === 'chmod') return `Un chiffre pour toi (${w[0]}), un pour le groupe (${w[1]}), un pour les autres (${w[2]}). r = 4, w = 2, x = 1.`;
    if (/^'.*'$/s.test(w)) return name === 'sed' ? sedHelp(w) : name === 'awk' ? 'Le programme awk. Entre apostrophes, pour que bash ne touche pas aux `$`.' : 'Entre apostrophes : bash transmet le texte tel quel, sans rien remplacer.';
    if (/\$\(/.test(w)) return 'Bash joue d\'abord la commande entre parenthèses et met sa sortie à la place.';
    if (/^\w+=/.test(w)) return 'Un nom, un `=`, une valeur, sans espace. Bash retient la variable.';
    if (/\$/.test(w)) return 'Bash remplace chaque `$NOM` par sa valeur avant de lancer la commande.';
    if (/^".*"$/.test(w)) return name === 'echo' ? 'Les guillemets gardent le texte en un seul morceau, espaces comprises.' : 'Entre guillemets, le texte arrive en un seul morceau.';
    if (/\{.*,.*\}|\{\d+\.\.\d+\}/.test(w)) return 'Bash fabrique un mot par valeur, sans regarder si les fichiers existent.';
    if (/[*?]|\[.+\]/.test(w)) return 'Un joker : bash le remplace par les noms qui correspondent dans le dossier.';
    return '';
  }
  function sedHelp(w) {
    if (/^'s/.test(w)) return /\\1/.test(w) ? '`s` remplace. Chaque parenthèse retient un morceau, `\\1` et `\\2` le redonnent.' : '`s/ancien/nouveau/` : remplace le premier trouvé sur chaque ligne. Ajoute `g` à la fin pour les remplacer tous.';
    return /d'$/.test(w) ? 'Supprime les lignes qui contiennent le motif entre les deux `/`.' : 'Imprime (`p`) de la ligne 2 à la ligne 3.';
  }
  const DROP = { grep: ['-i', '-v', '-c', '-n'], sort: ['-n', '-rn', '-rh', '-k', '-u'], uniq: ['-c'], mkdir: ['-p'], rm: ['-r', '-v'], head: ['-n'], tail: ['-n'], tee: ['-a'], xargs: ['-n', '-0'], ls: ['-l', '-ld'], ln: ['-s'], sed: ['-n'], find: ['-name', '-type', '-size'], useradd: ['-m'], userdel: ['-r'], pgrep: ['-a'], '2>': ['2>'] };
  function dropFor(text, name, k, ctx) {
    if (ctx.free || !(DROP[name] || []).includes(k)) return undefined;
    const cmd = ctx.cmd.replace(' ' + text, ''), before = ctx.before;
    if (cmd === ctx.cmd) return undefined;
    let r;
    try { r = Sim.run(cmd, before); } catch (e) { return undefined; }
    if (!r.exact || r.out.join('\n') === ctx.out.join('\n') && !change(r.state, ctx.after)) return undefined;
    return { cmd, before, after: r.state, out: r.out };
  }
  function words(cmd, ctx) {
    const raw = split(cmd), out = [];
    let name = '';
    for (let i = 0; i < raw.length; i++) {
      let w = raw[i];
      if (SIGNS[w]) {
        if (/>/.test(w) && w !== '2>&1') { const t = raw[++i] || '', cut = t.endsWith(';'), text = `${w} ${t}`; out.push({ text, short: w, help: SIGNS[w].replace('ce fichier', `\`${t.replace(/;$/, '')}\``) + (cut ? ' Le `;` enchaîne sur la suite.' : ''), drop: cut ? undefined : dropFor(text, w, w, ctx) }); if (cut) name = ''; } else { out.push({ text: w, help: SIGNS[w] }); if (w !== '2>&1') name = ''; }
        continue;
      }
      const end = w.endsWith(';') && w !== '\\;', bare = end ? w.slice(0, -1) : w, tail = end ? ' Le `;` enchaîne sur la suite.' : '';
      if (!name) {
        const set = /^\w+=/.test(bare);
        if (!set) name = bare;
        const file = /^\.?\//.test(bare) && !CMDS[bare];
        out.push({ text: w, help: (set ? plain(bare, '') : CMDS[bare] || (file ? '`./` : le fichier de ce dossier. Bash ne cherche jamais un programme dans le dossier courant de lui-même.' : 'Une commande.')) + tail });
        if (end) name = '';
        continue;
      }
      // sudo, xargs et find -exec : la commande qui suit a ses propres options
      if (/^(sudo|xargs)$/.test(name) && CMDS[bare] || name === 'find' && out.length && /-exec$/.test(out[out.length - 1].text)) { name = name === 'find' ? 'find' : bare; out.push({ text: w, help: CMDS[bare] + tail }); if (end) name = ''; continue; }
      const T = OPTS[name] || {}, take = T[bare + ':'];
      if (take && raw[i + 1] !== undefined && bare !== '-F') {
        const v = raw[++i], text = `${w} ${v}`;
        out.push({ text, short: w, help: take.replace('{v}', '`' + v.replace(/^["']|["';]$/g, '') + '`'), drop: dropFor(text, name, bare, ctx) });
        if (v.endsWith(';')) name = '';
        continue;
      }
      const inner = name === 'find' && /^-l$/.test(bare) ? 'Compte seulement les lignes.' : '';
      out.push({ text: w, help: (T[bare] || inner || plain(bare, name)) + (T[bare] || inner || plain(bare, name) ? tail : end ? tail.trim() : ''), drop: T[bare] ? dropFor(w, name, bare, ctx) : undefined });
      if (end) name = '';
    }
    return out.map(w => { if (!w.help) delete w.help; if (!w.drop) delete w.drop; return w; });
  }

  // --- Les fiches ---
  const WHAT = {
    '/': 'La racine. Tout part d\'ici : il n\'y a pas de lettres de lecteur comme sous Windows.', '/etc': 'Les fichiers de configuration du système.', '/home': 'Un dossier par compte.', '/home/student': 'Ton dossier personnel, que `~` désigne aussi. Tu y fais ce que tu veux.', '/tmp': 'Les fichiers temporaires. Tout le monde peut y écrire ; il est souvent vidé au redémarrage.', '/usr': 'Les programmes installés et ce qui les accompagne.',
    '/usr/bin': 'La plupart des commandes : `ls`, `grep`, `cat`...', '/usr/local/bin': 'Les programmes ajoutés à la main par l\'administrateur.', '/usr/games': 'Les jeux et les programmes pour rire.', '/var': 'Ce qui grossit en vivant : journaux, caches, bases de données.', '/var/log': 'Les journaux du système.', '/proc': 'Un faux dossier : le noyau y montre son état en direct. Rien n\'est sur le disque.', '/proc/self': 'Raccourci vers le processus qui le lit.',
    '/etc/passwd': 'Un compte par ligne : nom, numéro, dossier personnel, shell. Lisible par tous, et sans mot de passe malgré son nom.', '/etc/shadow': 'Les empreintes des mots de passe. Seuls root et le groupe `shadow` peuvent le lire.', '/etc/os-release': 'La fiche d\'identité de la distribution.', '/usr/bin/passwd': 'Il doit écrire dans `/etc/shadow` pour changer ton mot de passe : d\'où le SUID, qui le fait tourner en root.'
  };
  const rwx = d => ['lire', 'écrire', 'exécuter'].filter((_, n) => d & [4, 2, 1][n]).join(', ') || 'rien';
  function path(p, s) { const c = s.cwd === '/' ? '/' : s.cwd + '/'; return p === s.cwd ? '.' : p.startsWith(c) ? p.slice(c.length) : p.startsWith('/home/student/') ? '~' + p.slice(13) : p; }
  function fileInfo(f, film, end) {
    const s = film.after, now = s.fs.find(x => x.p === f.p), p = path(f.p, s), m = f.mode, d = m.slice(-3), acts = [];
    const add = (label, cmd, wanted) => { if (end && now && !/\s/.test(p) && acts.length < 2 && worth(cmd, s, wanted)) acts.push({ label, cmd }); };
    if (f.d) {
      if (s.cwd !== f.p) add('Y aller', `cd ${p}`, L.rights);
      add('Lister', `ls ${p}`, L.rights);
      const k = film.world.files.filter(x => x.p !== f.p && Sim.parent(x.p) === f.p && x.base).length;
      return { title: f.p, text: (WHAT[f.p] || (k ? `Un dossier : une liste de ${k} nom${k > 1 ? 's' : ''}.` : 'Un dossier. Rien dedans pour l\'instant.')) + (L.rights ? ` Droits ${m}, à \`${f.own.split(':')[0]}\`.` + (m.length > 3 ? m[0] === '1' ? ' Le 1 est le sticky bit : chacun ne supprime que ses fichiers.' : ' Le 2 est le SGID : les fichiers créés ici prennent son groupe.' : '') : ''), code: `ls -ld ${p}`, tries: acts };
    }
    add('Le lire', `cat ${p}`, L.rights || f.l);
    if (/\.sh$/.test(f.p)) add('Le lancer', `./${p}`, true); else if (/^\/home\/student/.test(f.p) && !L.rights) add('Le supprimer', `rm ${p}`);
    const gone = !f.base ? 'Il n\'existe plus à la fin de cette étape. ' : '';
    const kind = f.l ? `Un lien symbolique : il contient seulement le chemin \`${f.l}\`.` : WHAT[f.p] || (LinuxWorld.KIND(f) === 'pack' ? 'Une archive : plusieurs fichiers réunis en un seul, compressés.' : /\/proc/.test(f.p) ? 'Le noyau écrit son contenu au moment où on le lit. Taille annoncée : 0.' : /bin\//.test(f.p) || /games/.test(f.p) ? 'Un programme : un fichier que le noyau sait charger et exécuter.' : f.t ? (n => `${n} ligne${n > 1 ? 's' : ''} de texte.`)(Sim.lines(f.t).length) : f.z ? 'Des données que seul un programme sait lire.' : 'Vide : zéro octet.');
    return { title: base(f.p), text: `${gone}${kind}` + (L.rights || L.n === 15 ? ` À \`${f.own.split(':')[0]}\` : ${rwx(+d[0])}. Groupe \`${f.own.split(':')[1]}\` : ${rwx(+d[1])}. Les autres : ${rwx(+d[2])}.` : '') + (f.i ? ` Inode ${f.i}.` : ''), code: `ls -l ${p}`, tries: acts };
  }
  function info(id, film, end) {
    const S = film.world, [k, ...r] = id.split(':'), n = r.join(':'), after = film.after;
    if (k === 'f') { const f = S.files.find(x => x.p === n); return f && fileInfo(f, film, end); }
    if (k === 'm' || k === 'pn') {
      const P = S.pipes[r[0]], s = P.stages[r[1] === 'in' ? 0 : r[1]];
      if (k === 'm') { const c = base(s.name); return { title: s.label, text: `${CMDS[s.name] || CMDS[c] || (s.script ? 'Un script : bash le lit et joue ses lignes.' : 'Ce nom ne correspond à aucun programme.')} ${s.code ? `Il s'est terminé avec le code ${s.code} : quelque chose n'a pas marché, ou rien n'a été trouvé.` : 'Il s\'est terminé avec le code 0 : tout va bien.'}${s.inside ? ' Il tourne dans bash même.' : ''}`, code: s.inside ? `help ${c}` : /^[\w-]+$/.test(c) && CMDS[c] ? `man ${c}` : `type ${s.name}` }; }
      if (r[1] === 'in') return { title: P.feed.title, text: P.feed.tone === 'args' ? 'La liste des mots que le programme reçoit, une fois que bash a remplacé les variables et les jokers. Un mot par ligne.' : 'Ce que le programme lit. Les lignes claires servent au résultat, les lignes pâles sont laissées de côté.', code: '' };
      const all = s.out.length;
      return { title: s.panel.title, text: (s.saved ? `Le texte est parti dans \`${s.path}\` et non à l'écran. ` : P.stages[Number(r[1]) + 1] ? 'Le texte qui passe dans le tube, vers le programme suivant. Tu ne le vois jamais à l\'écran. ' : 'Ce que tu vois dans ton terminal. ') + `${all} ligne${all > 1 ? 's' : ''}${all > LinuxWorld.MAX ? ', dont une partie seulement est dessinée ici' : ''}.`, code: '' };
    }
    if (k === 'pid') {
      const p = S.procs.find(x => String(x.pid) === n), on = end && (after.procs || []).some(x => x.pid === p.pid), sleep = /^sleep/.test(p.cmd);
      if (p.cmd === 'bash') return { title: 'bash', text: `Ton shell : il lit chaque ligne, la prépare, lance les programmes et attend. Il tourne au nom de \`${S.user}\`, dans \`${after.cwd}\`.`, code: 'echo $$' };
      return { title: p.cmd, text: p.cmd === 'systemd' ? 'Le premier processus. Il lance les services, les surveille et les relance au besoin.' : p.cmd === 'cron' ? 'Un service qui attend. Il se réveille chaque minute pour relire les crontabs.' : p.cmd === 'nginx' ? 'Un serveur web, lancé et surveillé par systemd.' : `Un programme en cours, PID ${p.pid}.${p.base ? ' Il attend, sans consommer de processeur.' : ' Il est arrêté.'}`, code: p.cmd === 'nginx' ? 'systemctl status nginx' : `ps -p ${/^\d+$/.test(n) ? n : 1}`, tries: on && sleep ? [{ label: 'L\'arrêter', cmd: `kill ${p.pid}` }, { label: 'De force', cmd: `kill -9 ${p.pid}` }] : [] };
    }
    if (k === 'var') { const v = S.vars.find(x => x.n === n); return { title: n, text: `Vaut \`${v.v}\`. ${n === 'PATH' ? 'La liste des dossiers où bash cherche les programmes, séparés par `:`, dans l\'ordre.' : v.env ? 'Exportée : chaque programme lancé en reçoit une copie.' : 'Connue de bash seulement. Les programmes qu\'il lance ne la voient pas.'}`, code: `echo $${n}` }; }
    if (k === 'user') { const u = S.users.find(x => x.n === n); return { title: 'Le compte ' + n, text: u.id === 0 ? 'Le numéro 0 : le noyau ne lui refuse presque rien.' : `Numéro ${u.id}. Pour le noyau, seul ce numéro compte. Les comptes humains commencent à 1000 sur Debian.`, code: `id ${n}` }; }
    if (k === 'group') { const g = S.groups.find(x => x.n === n); return { title: 'Le groupe ' + n, text: g.members.length ? `Membre : ${g.members.map(x => '`' + x + '`').join(', ')}. Les droits « groupe » d'un fichier lui reviennent.` : 'Aucun membre pour l\'instant.', code: `getent group ${n}` }; }
    if (k === 'fd') { const f = S.fds[Number(n)]; return { title: 'Descripteur ' + f.n, text: f.bad ? `Refusé : la limite est atteinte. \`${f.name}\` n'a pas pu s'ouvrir.` : f.more ? (f.name === 'autre' ? 'Un fichier que bash garde ouvert pour lui.' : `Le fichier \`${f.name}\`, ouvert par le programme.`) : ['L\'entrée : ce que le programme lit, le clavier par défaut.', 'La sortie : ce que le programme écrit, l\'écran par défaut.', 'Les erreurs : un second canal, affiché à l\'écran lui aussi.'][f.n], code: 'ls /proc/$$/fd' }; }
    if (k === 'i') return { title: 'Inode ' + n, text: 'Les données et la fiche du fichier (droits, taille, dates). Elles n\'ont pas de nom : le nom est dans le dossier, et il peut y en avoir plusieurs. Au dernier nom effacé, la place est rendue.', code: 'stat -c \'%i %h %n\' *' };
    const line = (S.cron.length ? S.cron : S.wasCron)[0];
    return {
      cli: { title: 'Ton terminal', text: 'Une fenêtre qui affiche du texte et transmet ce que tu tapes. Le travail est fait par bash et par les programmes qu\'il lance.', code: 'tty' },
      disk: L.inodes ? { title: 'Les noms et les données', text: 'À gauche, le dossier : une liste de noms. À droite, les données. Chaque nom porte le numéro de son inode.', code: 'ls -i' } : { title: 'Le disque', text: 'Un seul arbre de dossiers. Seuls ceux qui servent à la leçon sont dessinés.', code: 'ls -l' },
      bench: { title: 'La mémoire', text: 'Les programmes en cours vivent ici. Ce qui n\'est pas enregistré sur le disque disparaît avec eux.', code: 'free -h' },
      gate: { title: 'Le noyau', text: 'Linux au sens strict. Fichiers, processus, mémoire, réseau : tout passe par lui, et c\'est lui qui applique les droits.', code: 'uname -r' },
      pin: { title: 'Le dossier courant', text: `Bash est dans \`${after.cwd}\`. Un chemin qui ne commence pas par \`/\` part de là.`, code: 'pwd' },
      annex: { users: { title: 'Les comptes', text: 'La liste est dans `/etc/passwd`, les groupes dans `/etc/group`.', code: 'getent passwd' }, cron: { title: 'cron', text: 'Il lance des commandes à heure fixe.', code: 'crontab -l' }, boot: { title: 'Les services', text: 'Des programmes qui tournent en permanence, sans fenêtre.', code: 'systemctl list-units --type=service' }, net: { title: 'Le réseau', text: 'Ce qui se trouve en dehors de la machine.', code: 'ip route' }, repo: { title: 'Les dépôts', text: 'Les serveurs où apt va chercher les paquets.', code: 'cat /etc/apt/sources.list' }, fds: { title: 'Les descripteurs', text: 'Un numéro par fichier, connexion ou tube ouvert par le programme.', code: 'ls /proc/$$/fd' } }[L.annex],
      clock: { title: 'L\'horloge de cron', text: 'À chaque minute, il compare l\'heure aux cinq champs de chaque ligne.', code: 'date' },
      cron: { title: 'Ta crontab', text: line ? `\`${line}\` : minute, heure, jour du mois, mois, jour de la semaine, puis la commande.` : 'Aucune tâche planifiée. Une ligne par tâche : cinq champs pour l\'horaire, puis la commande.', code: 'crontab -l' },
      boot: { title: 'Au démarrage', text: S.boot ? 'nginx sera lancé à chaque démarrage de la machine.' : 'nginx ne sera pas lancé tout seul au prochain démarrage.', code: 'systemctl is-enabled nginx' },
      gw: { title: 'La passerelle', text: 'La machine qui relie ce réseau au reste du monde. Tout ce qui n\'est pas local passe par elle.', code: 'ip route' },
      web: { title: 'Internet', text: 'Les autres machines. On les joint par leur nom, traduit en adresse par le DNS.', code: 'curl -I https://example.com' },
      eth0: { title: 'L\'interface eth0', text: 'La carte réseau, avec l\'adresse 172.17.0.2. Tout ce qui sort passe par elle.', code: 'ip address show eth0' },
      lo: { title: 'L\'interface lo', text: 'La boucle locale, 127.0.0.1. Ce qu\'on y envoie revient sur la même machine.', code: 'ip address show lo' },
      repo: { title: 'Les paquets Debian', text: 'Des logiciels déjà compilés et signés, prêts à installer.', code: 'apt search cowsay' },
      lists: { title: 'La liste des paquets', text: 'Une copie locale du catalogue, gardée dans `/var/lib/apt/lists`. `apt update` la rafraîchit.', code: 'apt-cache policy cowsay' }
    }[id] || null;
  }

  const decor = {
    film: ctx => LinuxFilms.film(ctx, L), draw: LinuxWorld.draw, view: LinuxWorld.view, spot: null, info, words, tries, simulate
  };
  // La place des objets dépend de la commande : chaque film a son propre plan
  let geo = null;
  const make = decor.film;
  decor.film = ctx => { const f = make(ctx); geo = f.geo; return f; };
  decor.spot = id => geo.spot(id);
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
