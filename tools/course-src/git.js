// Leçons Git générées par tools/course-build-git.js : commandes exécutées dans un conteneur, scène lue dans le dépôt.
// Sources lues avant rédaction : Pro Git (1.6, 2.x, 3.x, 7.2, 7.4, 7.6, 7.7, 7.10, 8.1, 8.3, 10.2, 10.3, 10.7), git-scm.com/docs, GitHub Docs.
// Dans `setup` et `before`, `c "message"` commite tout ce qui a changé.
const { gitB } = require('./git-b');

const URL_SUB = [
  [/\/srv\/git\/projet\.git/g, 'https://github.com/equipe/projet.git'],
  [/\/srv\/git\/projet/g, 'https://github.com/equipe/projet']
];
// Dépôt distant simulé : les commandes parlent à https://github.com/equipe/…, Git est redirigé vers un dépôt local du bac à sable
const REMOTE = `git init -q --bare /srv/git/projet.git
git config --global url./srv/git/.insteadOf https://github.com/equipe/
`;
const REMOTE_ENV = { REMOTE_DIR: '/srv/git/projet.git' };

const THREE = `git init -q
printf 'titre = "App"\\n' > app.py; c "Premier commit"
printf 'print("Bonjour")\\n' >> app.py; c "Ajoute un message"
printf 'print("Test")\\n' >> app.py; c "Ajoute un test"
`;

const lessons = [
  {
    id: 'git-9', title: "Installer et configurer Git", minutes: 5, cwd: '/home/ada',
    goal: "Vérifier que Git est installé et lui dire qui tu es, une fois pour toutes, avant ton premier commit.",
    setup: 'rm -f /home/ada/.gitconfig',
    steps: [
      { say: "Git est un programme qui tourne sur **ta machine** : il range l'historique de ton projet dans un dossier local, sous forme d'instantanés. Presque tout (historique, comparaisons, commits) marche sans connexion. **GitHub** est autre chose : un site qui héberge une copie en ligne, on y vient plus tard. Avant de commencer : vérifier que Git est là, et lui dire qui tu es.", state: () => ({ work: [] }) },
      { title: 'Vérifier', say: "`git --version` affiche la version installée (ton numéro sera peut-être différent). Si la commande est introuvable, installe Git depuis git-scm.com. Sous Windows, « Git for Windows » ajoute aussi un gestionnaire d'identifiants qui servira pour GitHub.", cmd: 'git --version', state: () => ({ work: [] }) },
      { title: 'Ton nom', say: "Chaque commit porte un **nom** et un **email** : c'est la signature de l'auteur. `--global` veut dire « pour tous mes projets sur cette machine » : on le fait une seule fois. Ce nom n'a pas besoin d'être ton nom d'utilisateur GitHub. Sans identité, Git peut refuser ton premier commit avec le message « Author identity unknown ».", cmd: 'git config --global user.name "Ada Lovelace"', m: '^git config --global user\\.name .+$', state: () => ({ work: [] }) },
      { title: 'Ton email', say: "L'email sert à rattacher tes commits à ton compte GitHub : prends celui de ton compte (GitHub propose aussi une adresse privée de type no-reply). Le changement ne s'applique qu'aux commits à venir, pas aux anciens.", cmd: 'git config --global user.email ada@example.com', m: '^git config --global user\\.email \\S+$', state: () => ({ work: [] }) },
      { title: 'La branche de départ', say: "Selon ta version, Git nomme encore la première branche `master`, alors que GitHub utilise `main`. Ce réglage aligne les deux pour tous tes futurs dépôts. Les leçons suivantes supposent qu'il est fait.", cmd: 'git config --global init.defaultBranch main', m: '^git config --global init\\.default[Bb]ranch main$', state: () => ({ work: [] }) },
      { title: 'Relire', say: "Pour relire tes réglages : `git config --list`. L'option `--show-origin` ajoute le fichier d'où vient chaque valeur. Il y a trois niveaux : **système**, **global** (`~/.gitconfig`, écrit par `--global`) et **local** (`.git/config`, sans `--global`, valable pour ce seul dépôt). Le plus local l'emporte.", cmd: 'git config --list --show-origin', state: () => ({ work: [] }) },
      { title: "Demander de l'aide", say: "Tu n'as pas à tout retenir. `git <commande> -h` donne un rappel court des options. `git help <commande>` (ou `git <commande> --help`) ouvre le manuel complet, même sans connexion.", cmd: 'git add -h', max: 5, cut: true, state: () => ({ work: [] }) }
    ],
    recap: [
      "Git tourne sur ta machine ; GitHub est un service séparé qui héberge une copie en ligne.",
      "`git config --global user.name` et `user.email` se règlent une seule fois : ils signent tous tes commits.",
      "`git config --global init.defaultBranch main` : la première branche s'appellera `main`, comme sur GitHub.",
      "`git config --list --show-origin` montre tes réglages et leur fichier d'origine ; sans `--global`, un réglage ne vaut que pour le dépôt courant.",
      "`git <commande> -h` pour un rappel rapide, `git help <commande>` pour le manuel."
    ],
    quiz: [
      ["Tu règles `user.name` avec `--global`. Où ce réglage s'applique-t-il ?", ["À tous tes dépôts sur cette machine", "Au seul dépôt courant", "À ton compte GitHub", "À tous les utilisateurs de la machine"], "`--global` écrit dans `~/.gitconfig`, lu pour tous tes projets. Sans lui, le réglage reste dans le dépôt courant."],
      ["Quelle différence entre Git et GitHub ?", ["Git est l'outil sur ta machine, GitHub un site qui héberge des dépôts", "Aucune, ce sont deux noms du même outil", "GitHub est la version payante de Git", "Git a besoin de GitHub pour fonctionner"], "Git marche seul et sans connexion. GitHub ajoute l'hébergement et le travail en équipe."],
      ["À quoi sert `init.defaultBranch` ?", ["À choisir le nom de la première branche des nouveaux dépôts", "À supprimer la branche master", "À changer la branche par défaut sur GitHub", "À créer une branche dans le dépôt courant"], "Le réglage n'agit que sur les dépôts créés ensuite par `git init`."]
    ]
  },
  {
    id: 'git-1', title: "Créer un dépôt", minutes: 3,
    goal: "Transformer un simple dossier en dépôt Git, pour que Git surveille tes fichiers.",
    setup: `printf 'titre = "App"\\n' > app.py`,
    steps: [
      { say: "Tu as un dossier de projet avec un fichier `app.py`. Pour l'instant Git ne sait rien de lui : c'est un dossier ordinaire." },
      { title: 'Initialiser', say: "`git init` crée un dossier caché `.git`. C'est la mémoire de Git : tout l'historique y sera rangé. Ton dossier devient un **dépôt**. Les messages de Git sont en anglais sur la plupart des machines : on les garde tels quels, pour que tu les reconnaisses.", cmd: 'git init' },
      { title: "Regarder l'état", say: "`git status` est ta boussole. Ici il dit trois choses : tu es sur la branche `main`, il n'y a **aucun commit** (« No commits yet »), et `app.py` n'est **pas suivi** (« Untracked »). Il te souffle même la suite : `git add`.", cmd: 'git status' }
    ],
    recap: [
      "Un **dépôt** est un dossier surveillé par Git (il contient un dossier caché `.git`).",
      "`git init` crée le dépôt, une seule fois par projet.",
      "`git status` dit toujours où tu en es, et souvent quoi faire ensuite : relis-le."
    ],
    quiz: [
      ["Que crée la commande `git init` ?", ["Un dossier caché `.git` qui contiendra l'historique", "Un fichier README", "Une copie du projet sur Internet", "Un premier commit"], "`git init` ne crée que le dossier `.git`. Pas de commit, pas de copie en ligne : tu feras ça après."],
      ["Quelle commande te montre l'état actuel de ton dépôt ?", ["git status", "git state", "git info", "git show"], "`git status` liste les fichiers modifiés, préparés ou non suivis. `git show` existe aussi, mais il affiche un commit."],
      ["« Untracked files: app.py » : que dit Git ?", ["Le fichier existe, mais Git ne le suit pas encore", "Le fichier est supprimé", "Le fichier est ignoré", "Le fichier est déjà enregistré"], "Git a vu le fichier dans le dossier, mais il ne fera partie d'aucune version tant que tu ne l'ajoutes pas."]
    ]
  },
  {
    id: 'git-2', title: "Ton premier commit", minutes: 4,
    goal: "Enregistrer une version de ton projet : la préparer avec `git add`, puis la figer avec `git commit`.",
    setup: `git init -q; printf 'titre = "App"\\n' > app.py`,
    steps: [
      { say: "Git travaille en trois zones : ton **dossier de travail** (tes fichiers), l'**index** (la zone de préparation) et le **dépôt** (l'historique). Au départ `app.py` n'est que dans le dossier de travail." },
      { title: 'Préparer', say: "`git add app.py` copie le fichier dans l'**index**. Tu dis à Git : « ce contenu fera partie de la prochaine version ». Rien n'est encore enregistré dans l'historique. La commande ne répond rien : chez Git, le silence veut dire que tout va bien.", cmd: 'git add app.py', alt: ['git add .', 'git add -A'] },
      { title: 'Enregistrer', say: "`git commit -m \"Premier commit\"` fige ce qui est dans l'index : Git crée un **commit**, une photo de ton projet avec un message. Entre crochets : la branche, « root-commit » (le tout premier) et le début de l'**identifiant** du commit.", cmd: 'git commit -m "Premier commit"', m: '^git commit -m .+$' }
    ],
    recap: [
      "`git add` **prépare** (index), `git commit` **enregistre** (dépôt).",
      "`git add` copie le contenu du moment : si tu modifies le fichier ensuite, refais `git add`.",
      "Un commit = une version du projet + un message qui dit ce que tu as fait.",
      "Écris des messages courts et clairs : « Ajoute la page de connexion »."
    ],
    quiz: [
      ["Dans quel ordre faut-il utiliser ces commandes ?", ["git add puis git commit", "git commit puis git add", "git init puis git commit puis git add", "Peu importe"], "On prépare d'abord avec `git add`, puis on enregistre avec `git commit`."],
      ["À quoi sert l'index (staging area) ?", ["À choisir précisément ce qui ira dans le prochain commit", "À sauvegarder sur Internet", "À supprimer des fichiers", "À lister les branches"], "L'index te laisse choisir ce qui part dans le commit, au lieu de tout enregistrer d'un bloc."],
      ["Tu fais `git add app.py`, puis tu modifies encore `app.py`, puis `git commit`. Que contient le commit ?", ["La version de app.py au moment du git add", "La toute dernière version de app.py", "Les deux versions", "Rien : Git refuse"], "L'index garde une copie prise au moment du `git add`. Pour inclure la suite, il faut refaire `git add`."]
    ]
  },
  {
    id: 'git-3', title: "Modifier, comparer, recommiter", minutes: 5,
    goal: "Voir ce qui a changé avant d'enregistrer, et enchaîner un deuxième commit.",
    setup: `git init -q; printf 'titre = "App"\\n' > app.py; c "Premier commit"`,
    steps: [
      { before: `printf 'print("Bonjour")\\n' >> app.py`, say: "Tu as ajouté une ligne à `app.py`. Git le remarque tout seul : le fichier est marqué **modifié** dans le dossier de travail." },
      { title: 'Comparer', say: "`git diff` compare ton dossier de travail à l'**index**. Les lignes qui commencent par `+` sont ajoutées, par `-` retirées ; `@@` indique l'endroit du fichier. Prends l'habitude de le lancer avant chaque `git add`.", cmd: 'git diff' },
      { title: 'Préparer', say: "`git add app.py` prépare la modification dans l'index.", cmd: 'git add app.py', alt: ['git add .', 'git add -A'] },
      { title: 'Relire ce qui va partir', say: "Relance `git diff` : il n'affiche plus rien, puisque le dossier et l'index sont identiques. Ton changement n'est pas perdu, il a changé de zone. `git diff --staged` compare l'index au **dernier commit** : c'est exactement ce que tu vas enregistrer.", cmd: 'git diff --staged', alt: ['git diff --cached'] },
      { title: 'Recommiter', say: "`git commit` crée un deuxième commit. Il pointe vers le premier : l'historique forme une chaîne.", cmd: 'git commit -m "Ajoute un message"', m: '^git commit -m .+$' }
    ],
    recap: [
      "Le cycle de base : **modifier → diff → add → commit**.",
      "`git diff` : ce qui n'est **pas encore préparé** (dossier de travail contre index).",
      "`git diff --staged` : ce qui **va partir** dans le commit (index contre dernier commit).",
      "Chaque commit pointe vers le précédent : c'est une chaîne."
    ],
    quiz: [
      ["Que montre `git diff`, sans option ?", ["Les lignes modifiées qui ne sont pas encore préparées", "La liste des commits", "Les branches", "Ce qui partira dans le prochain commit"], "`git diff` compare le dossier de travail à l'index. Ce qui partira dans le commit s'affiche avec `--staged`."],
      ["Juste après `git add`, `git diff` n'affiche plus rien. Pourquoi ?", ["Le changement est maintenant dans l'index : il faut --staged pour le voir", "Le changement est perdu", "Le changement est déjà commité", "Git a un problème"], "Dossier de travail et index sont identiques. `git diff --staged` montre la différence entre l'index et le dernier commit."],
      ["Vers quoi pointe un commit ?", ["Vers le commit précédent, son parent", "Vers le commit suivant", "Vers le dépôt distant", "Vers rien"], "Chaque commit connaît son parent : c'est ainsi que Git remonte l'historique."]
    ]
  },
  {
    id: 'git-4', title: "Lire l'historique", minutes: 3,
    goal: "Retrouver ce qui a été fait, par qui, et quand.",
    setup: THREE,
    steps: [
      { say: "Ton dépôt a maintenant trois commits. Chacun a un **identifiant** et un message. L'identifiant complet fait 40 caractères ; les premiers suffisent pour le désigner." },
      { title: 'Lire', say: "`git log --oneline` liste les commits du plus récent au plus ancien, un par ligne. Entre parenthèses : où tu te trouves (`HEAD`) et quelle branche pointe là.", cmd: 'git log --oneline', alt: ['git log --oneline --all'] },
      { title: 'Qui et quand', say: "Sans `--oneline`, `git log` donne aussi l'**auteur** et la **date**. `-1` limite la liste au dernier commit. Si la liste est longue, elle s'ouvre dans un lecteur : flèches pour défiler, `q` pour quitter.", cmd: 'git log -1', alt: ['git log -n 1', 'git log -n1'] },
      { title: 'Voir les branches', say: "Avec `--graph --all`, tu vois aussi toutes les branches, dessinées à gauche. Ici il n'y en a qu'une ; tu t'en serviras dès que tu travailleras à plusieurs.", cmd: 'git log --oneline --graph --all', m: '^git log(?=.* --oneline)(?=.* --graph)(?=.* --all)( --oneline| --graph| --all)+$' }
    ],
    recap: [
      "`git log` raconte l'histoire du projet, du plus récent au plus ancien : identifiant, auteur, date, message.",
      "`--oneline` = un commit par ligne ; `-1` (ou `-5`) = seulement les derniers.",
      "`--graph --all` = toutes les branches dessinées.",
      "Bloqué dans la liste ? Tape `q`."
    ],
    quiz: [
      ["Quelle commande affiche l'historique en une ligne par commit ?", ["git log --oneline", "git history", "git list", "git status -l"], "`git log --oneline` est la version compacte de l'historique."],
      ["Où vois-tu l'auteur et la date d'un commit ?", ["Dans git log, sans --oneline", "Dans git status", "Dans git diff", "Dans git branch"], "La forme complète de `git log` affiche l'auteur, la date et le message entier."],
      ["`git log` occupe tout le terminal et ne rend pas la main. Que faire ?", ["Taper q", "Fermer le terminal", "Taper git stop", "Attendre la fin"], "Git ouvre un lecteur de texte (souvent `less`) : `q` le quitte."]
    ]
  },
  {
    id: 'git-8', title: "Annuler sans paniquer", minutes: 5, env: REMOTE_ENV, sub: URL_SUB,
    goal: "Défaire une erreur proprement, selon qu'elle est locale ou déjà partagée.",
    setup: REMOTE + THREE + `printf 'debug: false\\n' > config.yml; c "Ajoute la configuration"
git remote add origin https://github.com/equipe/projet.git; git push -q -u origin main`,
    steps: [
      { before: `printf 'oups\\n' >> app.py`, say: "**Cas 1** : tu as modifié `app.py` par erreur et rien n'est encore préparé ni enregistré." },
      { title: 'Annuler une modification', say: "`git restore app.py` remet le fichier tel qu'il est dans l'**index**. Comme tu n'as rien préparé, c'est la version du dernier commit. **Attention** : la modification effacée n'a jamais été enregistrée, Git ne pourra pas te la rendre.", cmd: 'git restore app.py', alt: ['git restore .', 'git checkout -- app.py'] },
      { before: `printf 'debug: true\\n' > config.yml; git add config.yml`, say: "**Cas 2** : tu as préparé `config.yml` avec `git add`, mais il ne devait pas partir dans ce commit." },
      { title: "Retirer de l'index", say: "`git restore --staged config.yml` le retire de l'index. Son contenu reste dans ton dossier : tu n'annules que le `git add`. C'est la commande que `git status` te propose lui-même.", cmd: 'git restore --staged config.yml', alt: ['git reset config.yml', 'git reset HEAD config.yml'] },
      { before: 'git restore config.yml', say: "**Cas 3** : le dernier commit, « Ajoute la configuration », est une erreur, et il est **déjà poussé** : `origin/main` le contient. Tes collègues l'ont peut-être récupéré. On ne le retire pas de l'historique : on l'annule par un nouveau commit." },
      { title: 'Annuler un commit partagé', say: "`git revert HEAD` crée un commit qui fait **l'inverse** du dernier : ici, `config.yml` est supprimé. L'ancien commit reste visible, l'histoire n'est pas réécrite. Git ouvre ton éditeur avec un message tout prêt : enregistre et ferme (ou ajoute `--no-edit`). Il reste à faire `git push`.", cmd: 'git revert HEAD', m: '^git revert (--no-edit )?(HEAD|@)( --no-edit)?$' }
    ],
    recap: [
      "Pas encore préparé : `git restore fichier` (la modification est **perdue**).",
      "Préparé par erreur : `git restore --staged fichier` (la modification est **gardée**).",
      "Déjà partagé : `git revert <commit>`, qui annule en **ajoutant** un commit.",
      "Commit local, pas encore poussé : `git commit --amend` ou `git reset` (leçons suivantes)."
    ],
    quiz: [
      ["Un commit erroné est déjà poussé et partagé. Quelle est la bonne façon de l'annuler ?", ["git revert", "Supprimer le dossier .git", "git reset --hard puis git push --force", "git restore --staged"], "`git revert` ajoute un commit d'annulation et ne réécrit pas l'historique des autres."],
      ["Quelle commande retire un fichier de l'index sans perdre ses modifications ?", ["git restore --staged fichier", "git restore fichier", "git rm fichier", "git reset --hard"], "`git restore --staged` défait seulement le `git add`. Sans `--staged`, c'est la modification elle-même qui disparaît."],
      ["Tu lances `git restore app.py` sur un fichier modifié mais jamais préparé. Peux-tu récupérer ta modification avec Git ?", ["Non : elle n'a jamais été enregistrée", "Oui, avec git revert", "Oui, avec git log", "Oui, avec git pull"], "Git ne peut rendre que ce qu'il a vu passer par `git add` ou `git commit`."]
    ]
  },
  {
    id: 'git-5', title: "Les branches", minutes: 5,
    goal: "Travailler sur une nouveauté sans toucher à la version stable.",
    setup: THREE,
    steps: [
      { say: "Une **branche** est une ligne de commits indépendante. `main` porte la version stable. Pour une nouveauté, on crée une branche à part. Techniquement, une branche n'est qu'un **pointeur léger et déplaçable** vers un commit : en créer une est quasi instantané, et chaque nouveau commit fait avancer le pointeur de la branche courante." },
      { title: 'Créer la branche', say: "`git switch -c feature/login` crée la branche `feature/login` et t'y place. `HEAD` indique où tu te trouves : c'est un pointeur spécial vers la branche courante. (`git branch feature/login` crée aussi une branche, mais **sans** t'y placer.)", cmd: 'git switch -c feature/login', alt: ['git checkout -b feature/login'] },
      { before: `printf 'def login(): pass\\n' > login.py; git add login.py`, title: 'Préparer', say: "Tu écris `login.py` et tu le prépares avec `git add`, comme d'habitude. Regarde l'index : le fichier attend." },
      { title: 'Travailler', say: "Tu commites sur la branche : seule `feature/login` avance. `main` ne bouge pas, la version stable est protégée.", cmd: 'git commit -m "Ajoute le login"', m: '^git commit -m .+$' },
      { title: 'Revenir', say: "Retourne sur `main` : `login.py` **disparaît de ton dossier**. Pas de panique, il est rangé dans le commit de `feature/login`. Changer de branche remet tes fichiers dans l'état de cette branche.", cmd: 'git switch main', alt: ['git checkout main', 'git switch -', 'git checkout -'] }
    ],
    recap: [
      "Une branche = une ligne de commits parallèle, un simple pointeur vers un commit.",
      "`git switch -c nom` crée une branche et bascule dessus ; `git switch nom` y retourne.",
      "`HEAD` = la branche sur laquelle tu es.",
      "Changer de branche change les fichiers de ton dossier : ceux des autres branches ne sont pas perdus."
    ],
    quiz: [
      ["Pourquoi créer une branche ?", ["Pour développer sans modifier la version stable", "Pour ralentir Git", "Pour supprimer l'historique", "Pour envoyer en ligne"], "La branche isole ton travail jusqu'à ce qu'il soit prêt."],
      ["Quelle commande crée une branche et bascule dessus ?", ["git switch -c x", "git branch x", "git merge x", "git switch x"], "`git switch -c x` fait les deux en une fois. `git branch x` la crée sans t'y placer."],
      ["Tu reviens sur `main` et ton nouveau fichier a disparu du dossier. Où est-il ?", ["Dans le commit de l'autre branche", "Dans la corbeille", "Il est définitivement perdu", "Sur GitHub"], "Tes fichiers suivent la branche courante. Un `git switch` vers l'autre branche le fait réapparaître."]
    ]
  },
  {
    id: 'git-6', title: "Fusionner", minutes: 5,
    goal: "Ramener le travail d'une branche dans `main`, et reconnaître les deux sortes de fusion.",
    setup: `git init -q
printf 'titre = "Ap"\\n' > app.py; c "Premier commit"
git switch -q -c fix/typo; printf 'titre = "App"\\n' > app.py; c "Corrige le titre"
git switch -q main`,
    steps: [
      { say: "Premier cas, le plus simple : `fix/typo` a un commit d'avance, et `main` n'a **pas bougé** depuis. Tu es sur `main` : c'est toujours la branche qui **reçoit** la fusion." },
      { title: 'Avance rapide', say: "Aucun travail à combiner : Git se contente de faire **avancer** l'étiquette `main` jusqu'au commit de `fix/typo`. C'est l'**avance rapide** (« Fast-forward »). Aucun nouveau commit n'est créé.", cmd: 'git merge fix/typo' },
      { before: `git branch -d fix/typo >/dev/null
git switch -q -c feature/login; printf 'def login(): pass\\n' > login.py; c "Ajoute le login"
git switch -q main; printf '# App\\n' > README.md; c "Ajoute la doc"`, title: 'Les deux ont avancé', say: "Deuxième cas : `main` a avancé (« Ajoute la doc ») et `feature/login` aussi. Les deux lignes ont **divergé** : déplacer une étiquette ne suffit plus, il faut réunir les deux." },
      { title: 'Fusionner', say: "La même commande crée cette fois un **commit de fusion**, qui a **deux parents**. Git ouvre ton éditeur avec un message tout prêt : enregistre et ferme (ou ajoute `--no-edit`). « ort » est le nom de la méthode utilisée.", cmd: 'git merge feature/login', m: '^git merge (--no-edit )?feature/login( --no-edit)?$' },
      { title: 'Vérifier', say: "Le graphe montre les deux chemins qui se rejoignent. La branche `feature/login` existe toujours : la fusion ne la supprime pas.", cmd: 'git log --oneline --graph', alt: ['git log --graph --oneline', 'git log --oneline --graph --all'] }
    ],
    recap: [
      "On se place sur la branche qui **reçoit**, puis `git merge autre-branche`.",
      "`main` n'a pas bougé : **avance rapide**, l'étiquette avance, aucun commit créé.",
      "Les deux ont avancé : **commit de fusion** à deux parents.",
      "Si les deux ont modifié les mêmes lignes, Git s'arrête : c'est un conflit (leçon suivante)."
    ],
    quiz: [
      ["Sur quelle branche faut-il être pour fusionner `feature/login` dans `main` ?", ["main", "feature/login", "Peu importe", "Aucune"], "On se place sur la branche qui reçoit : `main`."],
      ["Git affiche « Fast-forward ». Que s'est-il passé ?", ["L'étiquette de la branche a avancé, sans nouveau commit", "Un commit de fusion a été créé", "La fusion a échoué", "Le travail a été envoyé en ligne"], "La branche qui reçoit n'avait pas bougé : il suffisait de la déplacer jusqu'au dernier commit de l'autre."],
      ["Qu'est-ce qu'un commit de fusion ?", ["Un commit qui a deux parents", "Un commit supprimé", "Un commit sans message", "Un commit distant"], "Il rattache les deux lignes d'histoire en un seul point."]
    ]
  },
  {
    id: 'git-7', title: "Le dépôt distant", minutes: 5, env: REMOTE_ENV, sub: URL_SUB,
    goal: "Partager ton travail avec les autres via GitHub ou GitLab.",
    setup: REMOTE + THREE,
    steps: [
      { say: "Jusqu'ici tout reste sur ta machine. Un **dépôt distant** (GitHub, GitLab…) est une copie en ligne que toute l'équipe peut lire et alimenter. On suppose ici qu'il existe déjà, **vide**, et que tu as le droit d'y écrire." },
      { title: 'Relier', say: "`git remote add origin <url>` donne un nom (`origin`) à l'adresse du dépôt en ligne. C'est un simple raccourci : rien n'est encore envoyé, et Git ne vérifie même pas l'adresse.", cmd: 'git remote add origin https://github.com/equipe/projet.git', m: '^git remote add origin \\S+$' },
      { title: 'Envoyer', say: "`git push -u origin main` envoie tes commits vers `origin`. `-u` retient la destination : ensuite, `git push` tout court suffira. L'étiquette `origin/main` apparaît : c'est la dernière position connue de `main` **en ligne**. (Avec GitHub, tu verras en plus quelques lignes de progression.)", cmd: 'git push -u origin main', alt: ['git push --set-upstream origin main'] },
      { before: `git clone -q /srv/git/projet.git /tmp/bob; cd /tmp/bob; git config user.name Bob; printf '# App\\n' > README.md; c "Ajoute le README"; git push -q`, title: 'Pendant ce temps', say: "Un collègue pousse un commit, « Ajoute le README ». Il est en ligne, mais **pas chez toi** : ton dépôt ne se met pas à jour tout seul." },
      { title: 'Récupérer', say: "`git pull` fait deux choses : il **récupère** les nouveautés (`fetch`), puis les **intègre** à ta branche. Tu n'avais rien de nouveau de ton côté : c'est une avance rapide.", cmd: 'git pull' }
    ],
    recap: [
      "`origin` est le nom habituel du dépôt distant, un raccourci vers son adresse.",
      "`git push` envoie tes commits, `git pull` récupère ceux des autres et les intègre.",
      "`origin/main` = la dernière position connue de `main` en ligne, mise à jour par `push`, `fetch` et `pull`.",
      "Fais un `git pull` avant de commencer à travailler : tu évites bien des conflits."
    ],
    quiz: [
      ["Quelle commande envoie tes commits vers le dépôt distant ?", ["git push", "git pull", "git clone", "git fetch"], "`git push` pousse tes commits ; `git pull` fait le chemin inverse."],
      ["Que désigne `origin` ?", ["Le nom habituel du dépôt distant", "Ton premier commit", "Une branche", "Un fichier caché"], "C'est juste un surnom pour l'adresse du dépôt en ligne."],
      ["Un collègue vient de pousser. Que se passe-t-il dans ton dépôt local ?", ["Rien, tant que tu ne fais pas git fetch ou git pull", "Ses commits arrivent tout seuls", "Ta branche est supprimée", "Tes fichiers sont remplacés"], "Git ne se synchronise jamais dans ton dos : c'est toi qui décides quand récupérer."]
    ]
  }
];

module.exports = {
  module: { id: 'git', scene: 'git' },
  states: require('./git-states.js'),
  sub: URL_SUB,
  lessons: [...lessons, ...gitB({ REMOTE, REMOTE_ENV, THREE })],
  sections: [
    ['Premiers pas', ['git-9', 'git-1', 'git-2', 'git-3', 'git-10', 'git-32']],
    ['Lire, corriger, annuler', ['git-4', 'git-23', 'git-20', 'git-34', 'git-8']],
    ['Branches et fusion', ['git-5', 'git-6', 'git-16', 'git-22', 'git-21']],
    ['Travailler avec GitHub', ['git-12', 'git-7', 'git-13', 'git-31', 'git-11', 'git-14', 'git-15', 'git-18', 'git-17', 'git-33', 'git-19']],
    ["Réécrire et réparer l'historique", ['git-24', 'git-25', 'git-35', 'git-26', 'git-27']],
    ['Sous le capot', ['git-28', 'git-29', 'git-36', 'git-30']]
  ]
};
