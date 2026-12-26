// Leçons Git avancées (git-24 à git-31, git-35, git-36). Voir git.js.
exports.gitB = ({ REMOTE, REMOTE_ENV, THREE }) => [
  {
    id: 'git-24', title: "Rebaser une branche (git rebase)", minutes: 5, env: REMOTE_ENV,
    goal: "Rejouer ta branche au bout de `main` pour garder un historique droit, et la repousser sans danger.",
    setup: REMOTE + `git init -q
printf 'titre = "App"\\n' > app.py; c "Premier commit"
git switch -q -c feature/login; printf 'def login(): pass\\n' > login.py; c "Ajoute le login"
printf 'def test(): pass\\n' > test_login.py; c "Teste le login"
git remote add origin https://github.com/equipe/projet.git; git push -q -u origin feature/login
git switch -q main; printf '# App\\n' > README.md; c "Ajoute la doc"
git switch -q feature/login`,
    steps: [
      { say: "Ta branche `feature/login` a deux commits, déjà poussés. Pendant ce temps, `main` a avancé. Tu pourrais fusionner `main` dans ta branche. Autre possibilité : **rebaser**, c'est-à-dire rejouer tes deux commits au bout de `main`, comme si tu venais de commencer." },
      { title: 'Rebaser', say: "`git rebase main` reprend les changements de chacun de tes commits et les **rejoue** un par un sur le dernier commit de `main`. Regarde bien : ce sont de **nouveaux commits**, avec de nouveaux identifiants. L'historique est droit, sans commit de fusion. Les anciens ne sont plus désignés que par `origin/feature/login`.", cmd: 'git rebase main' },
      { title: 'Repousser ?', say: "Un `git push` simple est refusé : en ligne se trouvent encore tes **anciens** commits, et les nouveaux ne les prolongent pas. Le conseil affiché (`git pull`) serait ici une erreur : il ramènerait les anciens commits à côté des nouveaux.", cmd: 'git push', max: 12 },
      { title: 'Forcer, avec un garde-fou', say: "Il faut donc remplacer la branche en ligne. `--force` écrase tout, même le commit qu'un collègue aurait ajouté entre-temps. `--force-with-lease` vérifie d'abord que la branche en ligne est **toujours là où tu l'as vue** (ton `origin/feature/login`) et refuse sinon.", cmd: 'git push --force-with-lease', alt: ['git push --force-with-lease origin feature/login', 'git push origin feature/login --force-with-lease'] }
    ],
    recap: [
      "`git rebase main` rejoue les commits de ta branche au bout de `main` : historique droit, mais **nouveaux identifiants**.",
      "**Règle** : ne rebase jamais des commits sur lesquels d'autres ont pu s'appuyer. Ta branche personnelle, oui ; `main`, non.",
      "En cas de conflit : corrige, `git add`, puis `git rebase --continue` ; pour tout abandonner, `git rebase --abort`.",
      "Après un rebase d'une branche déjà poussée : `git push --force-with-lease`, jamais `--force`.",
      "La protection repose sur ton `origin/…` : si un outil fait des `git fetch` en arrière-plan, elle ne voit plus le travail des autres."
    ],
    quiz: [
      ["Que fait `git rebase main`, lancé depuis ta branche ?", ["Il rejoue tes commits au bout de main, avec de nouveaux identifiants", "Il ajoute un commit de fusion à deux parents", "Il supprime main", "Il envoie ta branche en ligne"], "Rebaser recrée tes commits sur une nouvelle base. Le commit de fusion à deux parents, c'est `git merge`."],
      ["Quels commits ne faut-il pas rebaser ?", ["Ceux que d'autres ont récupérés et sur lesquels ils ont travaillé", "Ceux qui n'ont jamais quitté ta machine", "Ceux d'une branche personnelle", "Ceux du jour"], "Les autres garderaient les anciens commits, et tout reviendrait en double à la prochaine fusion."],
      ["Pourquoi préférer `--force-with-lease` à `--force` ?", ["Il refuse si quelqu'un a poussé entre-temps", "Il est plus rapide", "Il évite de réécrire l'historique", "Il fonctionne sans droits d'écriture"], "Il compare la branche en ligne à ton `origin/…`. S'ils diffèrent, il s'arrête au lieu d'écraser le travail d'un collègue."]
    ]
  },
  {
    id: 'git-25', title: "Des commits propres : add -p et rebase -i", minutes: 5,
    goal: "Séparer deux changements mêlés dans un fichier, puis regrouper des commits brouillons avant de les partager.",
    setup: `git init -q
printf 'def login():\\n    return True\\n\\n\\n\\n\\n\\n\\n\\ndef logout():\\n    pass\\n' > app.py; c "Premier commit"
printf 'def login():\\n    return check()\\n\\n\\n\\n\\n\\n\\n\\ndef logout():\\n    pass\\n' > app.py; c "Ajoute le login"
`,
    steps: [
      { before: `printf 'def login():\\n    return check(user)\\n\\n\\n\\n\\n\\n\\n\\ndef logout():\\n    session.clear()\\n' > app.py`, say: "Dans `app.py`, tu as fait **deux choses** : corrigé `login()` et écrit `logout()`. Un bon commit ne raconte qu'une histoire : il est plus facile à relire, et à annuler seul." },
      { title: 'Choisir les morceaux', say: "`git add -p` découpe tes changements en **morceaux** (« hunks ») et te demande pour chacun : `y` pour le préparer, `n` pour le laisser, `s` pour le couper plus finement, `?` pour l'aide. Ici : `y` pour le premier (login), `n` pour le second (logout).", cmd: 'git add -p', alt: ['git add --patch', 'git add -p app.py', 'git add --patch app.py'], run: `printf 'y\\nn\\n' | git add -p`, max: 26, fix: t => t.replace(/\?\]\? (?=@@)/, '?]? y\n').replace(/\?\]\? ?$/, '?]? n') },
      { title: 'Commiter le premier', say: "Le fichier est **à la fois** dans l'index (login) et modifié dans ton dossier (logout) : c'est normal. On enregistre la correction, avec un message de brouillon.", cmd: 'git commit -m "oups login"', m: '^git commit -m .+$' },
      { title: 'Puis le second', say: "Le reste du fichier part dans son propre commit. `-a` prépare tous les fichiers déjà suivis, sans passer par `git add`.", cmd: 'git commit -am "Ajoute le logout"', m: '^git commit (-am|-a -m) .+$' },
      { title: 'Regrouper', say: "« oups login » n'intéresse personne : il devrait être fondu dans « Ajoute le login ». `git rebase -i HEAD~3` ouvre dans ton éditeur la liste des 3 derniers commits, **du plus ancien au plus récent**. Remplacer le mot `pick` par `fixup` fait absorber un commit par celui de la ligne **au-dessus**. On le fait sur « oups login », on enregistre et on ferme. Voici la liste corrigée, puis la réponse de Git.", cmd: 'git rebase -i HEAD~3', alt: ['git rebase --interactive HEAD~3', 'git rebase -i HEAD^^^'], run: `GIT_SEQUENCE_EDITOR='f() { sed -i "2s/^pick/fixup/" "$1"; grep -v "^#" "$1" | grep .; }; f' git rebase -i HEAD~3` }
    ],
    recap: [
      "`git add -p` prépare un fichier **par morceaux** : `y` oui, `n` non, `s` couper, `q` arrêter.",
      "`git rebase -i HEAD~3` rouvre les 3 derniers commits, le plus ancien en haut.",
      "Les mots utiles : `pick` garder, `reword` changer le message, `squash` fondre en gardant les messages, `fixup` fondre sans le message, `drop` supprimer.",
      "Les commits réécrits changent d'identifiant : seulement sur des commits **pas encore partagés**.",
      "Un doute en route ? `git rebase --abort` remet tout comme avant."
    ],
    quiz: [
      ["Un fichier contient deux corrections sans rapport. Comment n'en préparer qu'une ?", ["git add -p", "git add -A", "git commit --amend", "git stash"], "`git add -p` montre chaque morceau et te laisse répondre oui ou non."],
      ["Dans la liste de `git rebase -i`, que fait `fixup` ?", ["Il fond le commit dans celui de la ligne au-dessus, sans garder son message", "Il supprime le commit et ses changements", "Il corrige les conflits tout seul", "Il change seulement le message"], "Les changements sont gardés, le message est abandonné. Pour supprimer le commit entier, c'est `drop`."],
      ["Quand peut-on nettoyer ses commits sans gêner personne ?", ["Tant qu'ils ne sont pas partagés", "Uniquement après la fusion dans main", "À tout moment, même sur main", "Jamais"], "Réécrire des commits que d'autres ont récupérés crée des historiques divergents."]
    ]
  },
  {
    id: 'git-35', title: "Copier un seul commit (cherry-pick)", minutes: 3,
    goal: "Reporter une correction précise d'une branche vers une autre, sans fusionner tout le reste.",
    setup: `git init -q
printf 'titre = "App"\\n' > app.py; c "Premier commit"
git branch version-1
printf 'def paiement(): pass\\n' > paiement.py; c "Ajoute le paiement"
printf 'def login(): return check()\\n' > login.py; c "Corrige la faille du login"`,
    steps: [
      { say: "`version-1` est la version en production. Sur `main`, tu viens de corriger une faille, juste après avoir commencé le paiement, qui n'est **pas prêt**. Il faut la correction en production, mais pas le paiement : une fusion amènerait les deux." },
      { title: 'Aller sur la destination', say: "Comme pour une fusion, on se place d'abord sur la branche qui **reçoit**.", cmd: 'git switch version-1', alt: ['git checkout version-1'] },
      { title: 'Copier le commit', say: "`git cherry-pick <commit>` applique les changements de **ce seul commit** et en crée un nouveau ici. Tu peux donner l'identifiant affiché dans la scène, ou `main`, qui désigne son dernier commit. Avec `-x`, Git note l'origine dans le message, pratique entre deux branches publiques.", cmd: 'git cherry-pick main', m: '^git cherry-pick (-x )?(main|[0-9a-f]{4,40})$' },
      { title: 'Vérifier', say: "La correction est là, le paiement non. Les deux commits ont le même message mais **pas le même identifiant** : c'est une copie, pas un déplacement. `main` n'a pas changé.", cmd: 'git log --oneline --graph --all', m: '^git log(?=.* --oneline)(?=.* --graph)(?=.* --all)( --oneline| --graph| --all)+$' }
    ],
    recap: [
      "`git cherry-pick <commit>` copie **un** commit sur la branche courante.",
      "C'est une copie : nouvel identifiant, l'original reste où il est.",
      "Usage typique : reporter une correction urgente vers une version déjà livrée.",
      "Ton dossier doit être propre avant. En cas de conflit : corrige, `git add`, `git cherry-pick --continue` (ou `--abort`)."
    ],
    quiz: [
      ["Que fait `git cherry-pick abc123` ?", ["Il applique ce commit, et lui seul, sur la branche courante", "Il fusionne toute la branche qui contient abc123", "Il déplace le commit d'une branche à l'autre", "Il supprime le commit abc123"], "Le commit d'origine reste en place ; une copie est créée sur ta branche."],
      ["Quand cherry-pick est-il préférable à une fusion ?", ["Quand on ne veut qu'une correction, pas le reste de la branche", "Quand on veut tout le travail d'une branche", "Quand on n'a pas de connexion", "Quand on veut supprimer une branche"], "La fusion amène tous les commits de l'autre branche ; cherry-pick en choisit un."],
      ["Le commit copié a-t-il le même identifiant que l'original ?", ["Non : son parent est différent, donc son identifiant aussi", "Oui, c'est le même commit", "Oui, sauf avec -x", "Il n'a pas d'identifiant"], "L'identifiant dépend du contenu, du message, de la date et du parent."]
    ]
  },
  {
    id: 'git-26', title: "Reculer (reset) et retrouver (reflog)", minutes: 5,
    goal: "Défaire des commits locaux en choisissant ce que tu gardes, et récupérer un commit qui semble perdu.",
    setup: THREE,
    steps: [
      { say: "Trois commits, **rien n'est poussé**. `git reset` fait **reculer la branche** vers un commit plus ancien. La question est : que deviennent les changements ? Trois réponses possibles : `--soft`, `--mixed` (par défaut), `--hard`. `HEAD~1` veut dire « un commit avant »." },
      { title: 'Garder dans l’index', say: "`--soft` ne fait que déplacer `main`. Les changements du commit défait restent **dans l'index**, prêts à être recommités : idéal pour refaire un commit autrement, ou en réunir plusieurs.", cmd: 'git reset --soft HEAD~1', alt: ['git reset --soft HEAD~', 'git reset --soft HEAD^'] },
      { title: 'Garder dans le dossier', say: "Sans option (c'est `--mixed`), Git recule la branche **et vide l'index**. Avec `HEAD` seul, la branche ne bouge pas : on ne fait que défaire le `git add`. Tes changements sont toujours dans ton dossier.", cmd: 'git reset HEAD', alt: ['git reset', 'git reset --mixed HEAD', 'git reset --mixed'] },
      { title: 'Tout effacer', say: "`--hard` recule la branche, vide l'index **et remet les fichiers** comme avant. **Danger** : la modification qui était dans ton dossier est détruite, sans confirmation. Ici on recule encore d'un commit : « Ajoute un message » disparaît aussi.", cmd: 'git reset --hard HEAD~1', alt: ['git reset --hard HEAD~', 'git reset --hard HEAD^'] },
      { title: 'Retrouver la trace', say: "Perdu ? Non. Git note chaque déplacement de `HEAD` dans un journal local : `git reflog`. Le plus récent est en haut. `HEAD@{3}` se lit « où j'étais il y a 3 déplacements » : c'est « Ajoute un test », avant les trois `reset` qu'on vient de faire.", cmd: 'git reflog' },
      { title: 'Revenir', say: "On remet `main` sur ce commit : les trois commits et le fichier complet sont de retour. Un commit abandonné reste récupérable plusieurs semaines (Git garde ce journal 30 à 90 jours par défaut).", cmd: 'git reset --hard HEAD@{3}', alt: ["git reset --hard 'HEAD@{3}'", 'git reset --hard {{hash7:Ajoute un test}}', 'git reset --hard {{hash:Ajoute un test}}'] }
    ],
    recap: [
      "`git reset --soft` : changements gardés dans l'index. `--mixed` (défaut) : gardés dans le dossier. `--hard` : **effacés**.",
      "Seulement sur des commits **pas encore partagés** ; sinon `git revert`.",
      "`git reflog` liste où est passé `HEAD` : `git reset --hard HEAD@{n}` (ou `git branch secours <id>`) récupère un commit perdu.",
      "Ce filet ne marche que pour ce qui a été **commité**, et seulement sur ta machine.",
      "Sous PowerShell, écris `'HEAD@{3}'` entre apostrophes : les accolades y ont un autre sens."
    ],
    quiz: [
      ["Tu veux défaire ton dernier commit (non poussé) en gardant tout prêt à recommiter. Quelle commande ?", ["git reset --soft HEAD~1", "git reset --hard HEAD~1", "git revert HEAD", "git reflog"], "`--soft` déplace seulement la branche : l'index et tes fichiers restent tels quels."],
      ["Que détruit `git reset --hard` sans retour possible ?", ["Les modifications jamais commitées", "Tous les commits du dépôt", "Le dépôt distant", "Le reflog"], "Les commits abandonnés se retrouvent par le reflog. Ce qui n'a jamais été enregistré, non."],
      ["Un `git reset --hard` a fait disparaître deux commits. Par où commencer ?", ["git reflog", "git log", "git status", "git clone"], "`git log` ne montre que ce qui est encore atteignable. Le reflog garde la trace des anciennes positions de `HEAD`."]
    ]
  },
  {
    id: 'git-27', title: "Trouver le commit fautif (blame, bisect)", minutes: 5, env: { PYTHONDONTWRITEBYTECODE: '1' },
    goal: "Savoir qui a écrit une ligne et pourquoi, puis retrouver par dichotomie le commit qui a introduit un bug.",
    setup: `git init -q
printf 'def total(prix, qte):\\n    return prix * qte\\n' > app.py
printf 'from app import total\\nassert total(5, 3) == 15, "total faux"\\nprint("OK")\\n' > test.py; c "Calcule le total"
git tag v1.0
printf '# Boutique\\n' > README.md; c "Ajoute la doc"
printf 'devise = "EUR"\\n' > config.py; c "Ajoute la devise"
printf 'def total(prix, qte):\\n    return prix + qte\\n' > app.py; c "Simplifie le calcul"
printf 'logo\\n' > logo.txt; c "Ajoute le logo"`,
    steps: [
      { say: "La boutique calcule des totaux faux. À la version `v1.0`, tout allait bien. Entre les deux, quatre commits. Lequel a cassé le calcul ?" },
      { title: 'Qui a écrit cette ligne ?', say: "Si tu connais déjà la ligne suspecte, `git blame app.py` donne pour **chaque ligne** le dernier commit qui l'a modifiée, son auteur et sa date. Le `^` marque une ligne présente depuis le tout premier commit. Un `git show` sur l'identifiant raconte ensuite le contexte. Malgré son nom, la commande sert à comprendre, pas à accuser.", cmd: 'git blame app.py' },
      { title: 'Chercher par moitiés', say: "Et si tu ne sais pas **où** chercher ? `git bisect` coupe l'historique en deux à chaque essai. On lui donne une version mauvaise (ici, `HEAD`) et une bonne (`v1.0`). Il place ton dossier sur le commit **du milieu** : `HEAD` se détache, c'est normal.", cmd: 'git bisect start HEAD v1.0' },
      { title: 'Tester', say: "À toi de tester ce commit : lancer le programme, ou un test comme ici. Il répond OK : le bug n'est pas encore là.", cmd: 'python3 test.py', alt: ['python test.py', 'py test.py'] },
      { title: 'Répondre', say: "Tu réponds `good`. Git élimine d'un coup toute la moitié la plus ancienne et te place sur le commit suivant à tester.", cmd: 'git bisect good' },
      { before: 'python3 test.py >/dev/null 2>&1 && exit 1 || true', title: 'Conclure', say: "Cette fois le test échoue (« total faux ») : tu réponds `bad`. Il ne reste qu'un candidat, et Git le nomme avec son auteur et ses fichiers. Deux essais ont suffi ; sur 1 000 commits, il en faudrait environ dix.", cmd: 'git bisect bad' },
      { title: 'Sortir', say: "N'oublie pas `git bisect reset` : il te ramène sur ta branche. Il reste à corriger, ou à annuler le fautif avec `git revert`.", cmd: 'git bisect reset' }
    ],
    recap: [
      "`git blame fichier` : dernier commit, auteur et date de chaque ligne (`-L 10,20` pour quelques lignes).",
      "`git bisect start <mauvais> <bon>`, puis `git bisect good` ou `bad` après chaque test, et `git bisect reset` pour finir.",
      "La recherche par moitiés est très rapide : environ 10 essais pour 1 000 commits.",
      "Avec un test qui sort en erreur quand c'est cassé, tout s'automatise : `git bisect run python3 test.py`.",
      "Des commits petits et qui fonctionnent rendent `bisect` bien plus précis."
    ],
    quiz: [
      ["Le bug est apparu quelque part dans les 200 derniers commits. Quel outil pour trouver le commit fautif ?", ["git bisect", "git blame", "git stash", "git fetch"], "`bisect` divise la zone de recherche par deux à chaque test : 8 essais environ suffisent pour 200 commits."],
      ["Que donne `git blame app.py` ?", ["Pour chaque ligne, le dernier commit qui l'a modifiée", "La liste des bugs du fichier", "Les fichiers les plus modifiés", "Le nombre de lignes par auteur"], "C'est le point de départ pour comprendre pourquoi une ligne est là : on lit ensuite le commit."],
      ["Tu as fini ta recherche. Que ne faut-il pas oublier ?", ["git bisect reset", "git bisect good", "git push --force", "git init"], "Sans lui, tu restes sur un ancien commit, `HEAD` détaché."]
    ]
  },
  {
    id: 'git-28', title: "Ce que contient vraiment un dépôt", minutes: 5,
    goal: "Ouvrir le dossier `.git` pour voir qu'un commit, un dossier et un fichier sont de simples objets reliés entre eux.",
    setup: `git init -q
printf 'titre = "App"\\n' > app.py; printf '# App\\n' > README.md; c "Premier commit"
printf 'print("Bonjour")\\n' >> app.py; c "Ajoute un message"`,
    steps: [
      { say: "Git n'a rien de magique : c'est un magasin d'**objets**, chacun rangé sous une clé calculée à partir de son contenu. Trois types suffisent : **blob** (le contenu d'un fichier), **tree** (un dossier : des noms et des clés) et **commit**. `git cat-file -p` les affiche." },
      { title: 'Un commit', say: "Un commit tient en quelques lignes : la clé d'un **tree** (l'état complet du projet), celle de son **parent**, l'auteur, la date (en secondes) et le message. Il ne contient pas de « différences » : c'est une photo entière.", cmd: 'git cat-file -p HEAD' },
      { title: 'Un dossier', say: "`HEAD^{tree}` désigne le tree de ce commit. Chaque ligne donne les droits, le type, la clé et le **nom**. C'est donc ici que vivent les noms de fichiers, pas dans les blobs.", cmd: 'git cat-file -p HEAD^{tree}', run: "git cat-file -p 'HEAD^{tree}'", alt: ["git cat-file -p 'HEAD^{tree}'"] },
      { title: 'Un fichier', say: "`HEAD:app.py` désigne le blob de `app.py` dans ce commit : son contenu, rien d'autre. Deux fichiers identiques partagent **le même blob**. `README.md` n'a pas changé entre les deux commits : il n'est stocké qu'une fois.", cmd: 'git cat-file -p HEAD:app.py' },
      { title: 'HEAD', say: "Et les branches ? `.git/HEAD` est un petit fichier texte qui dit sur quelle branche tu es.", cmd: 'cat .git/HEAD' },
      { title: 'Une branche', say: "La branche `main` est elle aussi un fichier, qui contient **une seule clé** : celle de son dernier commit. Voilà pourquoi créer une branche est instantané.", cmd: 'cat .git/refs/heads/main', alt: ['git rev-parse main'] }
    ],
    recap: [
      "**blob** = contenu d'un fichier, **tree** = un dossier (noms + clés), **commit** = un tree + son parent + auteur, date et message.",
      "Chaque clé est calculée à partir du contenu : modifier un commit donne forcément un autre commit.",
      "Un commit est une **photo complète** ; ce qui n'a pas changé est réutilisé, pas recopié.",
      "Une branche est un fichier qui contient l'identifiant d'un commit ; `HEAD` contient le nom de la branche courante.",
      "On regarde dans `.git`, on n'y modifie rien à la main."
    ],
    quiz: [
      ["Que contient un commit Git ?", ["Une référence vers l'état complet du projet, son parent, l'auteur et le message", "Uniquement les lignes modifiées", "Une archive zip du projet", "Le nom de la branche"], "Le commit pointe vers un tree, qui décrit tout le projet. Les différences sont calculées à la demande."],
      ["Où est rangé le nom d'un fichier ?", ["Dans le tree, à côté de la clé du blob", "Dans le blob", "Dans HEAD", "Dans le message du commit"], "Le blob ne contient que le contenu : deux fichiers identiques aux noms différents partagent le même blob."],
      ["Qu'est-ce qu'une branche, concrètement ?", ["Un petit fichier qui contient l'identifiant d'un commit", "Une copie complète du projet", "Un dossier avec tous ses commits", "Une archive"], "Créer une branche, c'est écrire une ligne dans un fichier."]
    ]
  },
  {
    id: 'git-29', title: "Automatiser un contrôle : les hooks", minutes: 4,
    goal: "Faire lancer une vérification par Git avant chaque commit, et connaître les limites de cette protection.",
    setup: `git init -q; printf 'titre = "App"\\n' > app.py; c "Premier commit"
mkdir -p .git/hooks
printf '#!/bin/sh\\nif git diff --cached | grep -q "^+.*TODO"; then\\n  echo "Commit refusé : il reste un TODO."\\n  exit 1\\nfi\\n' > .git/hooks/pre-commit
printf 'def login(): pass  # TODO\\n' > login.py; git add login.py`,
    steps: [
      { say: "Un **hook** est un script que Git lance tout seul à un moment précis. Ils vivent dans `.git/hooks`, et leur **nom** dit quand ils partent : `pre-commit` s'exécute avant chaque commit. On vient d'en écrire un, et `login.py`, déjà préparé, contient un `TODO`." },
      { title: 'Lire le script', say: "Le script cherche un `TODO` dans ce qui va être commité. La règle est simple : s'il se termine par autre chose que **0**, Git **annule** le commit. N'importe quel langage convient ; on y met souvent un contrôle de style ou des tests rapides.", cmd: 'cat .git/hooks/pre-commit' },
      { title: 'Le rendre exécutable', say: "Sous Linux et macOS, le fichier doit être **exécutable**, sinon Git l'ignore. Il ne doit pas avoir d'extension : `pre-commit.sh` ne serait jamais lancé.", cmd: 'chmod +x .git/hooks/pre-commit', m: '^chmod (\\+x|u\\+x|755|0755|a\\+x) \\.git/hooks/pre-commit$' },
      { title: 'Essayer', say: "Le hook se déclenche : message affiché, aucun commit créé. Ton travail est intact, toujours dans l'index.", cmd: 'git commit -m "Ajoute le login"', m: '^git commit -m .+$' },
      { before: `printf 'def login(): return True\\n' > login.py; git add login.py`, title: 'Corriger', say: "Tu termines le travail, tu refais `git add`, et cette fois le commit passe : un hook satisfait ne dit rien.", cmd: 'git commit -m "Ajoute le login"', m: '^git commit -m .+$' }
    ],
    recap: [
      "Un hook est un script exécutable dans `.git/hooks`, dont le nom dit quand il part (`pre-commit`, `commit-msg`, `pre-push`…).",
      "Code de sortie différent de 0 = l'opération est annulée.",
      "Les hooks ne sont **pas copiés** par `git clone` : chacun doit les installer. Pour les partager : un dossier versionné et `git config core.hooksPath .githooks`.",
      "`git commit --no-verify` les contourne : pour une règle vraiment obligatoire, contrôle aussi sur le serveur (CI)."
    ],
    quiz: [
      ["Comment un hook `pre-commit` empêche-t-il un commit ?", ["En se terminant avec un code différent de 0", "En affichant le mot « erreur »", "En supprimant le fichier", "En modifiant .gitignore"], "Git ne lit pas le texte affiché : seul le code de sortie compte."],
      ["Un collègue clone le dépôt. A-t-il tes hooks ?", ["Non, .git/hooks n'est pas copié", "Oui, automatiquement", "Oui, si tu as fait git push", "Seulement sous Linux"], "Les hooks restent locaux. On partage un dossier versionné et chacun règle `core.hooksPath`."],
      ["Pourquoi une règle importante doit-elle aussi être vérifiée par la CI ?", ["Parce que --no-verify permet de sauter le hook", "Parce que les hooks sont lents", "Parce que les hooks ne marchent qu'une fois", "Parce que Git les supprime"], "Un hook local est une aide, pas une barrière : il peut être absent ou contourné."]
    ]
  },
  {
    id: 'git-36', title: "Signer ses commits", minutes: 4,
    goal: "Prouver que tes commits viennent bien de toi, avec la clé SSH que tu utilises déjà.",
    setup: `git init -q; printf 'titre = "App"\\n' > app.py; c "Premier commit"
mkdir -p ~/.ssh; ssh-keygen -q -t ecdsa -b 384 -N "" -C ada@example.com -f ~/.ssh/id_ecdsa
printf 'def login(): pass\\n' > login.py; git add login.py`,
    steps: [
      { say: "N'importe qui peut écrire `git config user.name \"Ada Lovelace\"` et commiter sous ce nom : l'auteur affiché n'est qu'un texte **déclaratif**. Une **signature** ajoute une preuve, vérifiable avec ta clé publique. On réutilise ici ta clé SSH (leçon « Se connecter en SSH »)." },
      { title: 'Choisir SSH', say: "Par défaut, Git signe avec GPG. On lui demande d'utiliser SSH, plus simple à mettre en place (Git 2.34 ou plus).", cmd: 'git config --global gpg.format ssh' },
      { title: 'Indiquer la clé', say: "On donne le chemin de la clé **publique** (`.pub`) : Git s'en sert pour trouver la clé privée correspondante, qui ne quitte pas ta machine.", cmd: 'git config --global user.signingkey ~/.ssh/id_ecdsa.pub', m: '^git config --global user\\.signing[kK]ey \\S+\\.pub$' },
      { title: 'Signer', say: "`-S` (majuscule) signe ce commit. Pour les signer tous sans y penser : `git config --global commit.gpgsign true`.", cmd: 'git commit -S -m "Ajoute le login"', m: '^git commit -S -m .+$' },
      { title: 'Voir la signature', say: "La signature fait partie du commit : on la voit avec la commande de la leçon précédente. Changer un seul caractère du commit la rendrait fausse.", cmd: 'git cat-file -p HEAD', max: 9 },
      { title: 'Sur GitHub', say: "Pour obtenir le badge **Verified**, GitHub doit connaître ta clé publique : **Settings**, **SSH and GPG keys**, **New SSH key**, et type de clé **Signing Key**. Si la même clé sert déjà à te connecter, il faut l'ajouter **une seconde fois** avec ce type." }
    ],
    recap: [
      "Le nom d'auteur d'un commit est déclaratif ; la **signature** prouve qui l'a fait.",
      "`git config --global gpg.format ssh` puis `user.signingkey ~/.ssh/….pub`.",
      "`git commit -S` signe un commit ; `commit.gpgsign true` les signe tous.",
      "Sur GitHub, ajoute la clé publique en type **Signing Key** pour obtenir « Verified »."
    ],
    quiz: [
      ["Le nom d'auteur affiché sur un commit prouve-t-il qui l'a écrit ?", ["Non, il vient d'un simple réglage que chacun peut changer", "Oui, Git vérifie l'identité", "Oui, si le commit est sur GitHub", "Oui, à cause de l'email"], "`user.name` et `user.email` sont libres. Seule une signature cryptographique apporte une preuve."],
      ["Quelle clé donne-t-on à GitHub pour vérifier les signatures ?", ["La clé publique (.pub)", "La clé privée", "Le mot de passe du compte", "Les deux clés"], "La clé privée signe et ne quitte jamais ta machine ; la publique permet de vérifier."],
      ["Ta clé SSH sert déjà à te connecter à GitHub. Que faut-il pour qu'elle valide aussi tes signatures ?", ["L'ajouter une seconde fois, en type Signing Key", "Rien, c'est automatique", "Créer un second compte", "La convertir en mot de passe"], "GitHub distingue les deux usages : authentification et signature."]
    ]
  },
  {
    id: 'git-30', title: "Bien régler Git : éditeur, fins de ligne", minutes: 4,
    goal: "Choisir ton éditeur et éviter les fichiers « entièrement modifiés » entre Windows et Linux.",
    setup: `git init -q; printf 'titre = "App"\\n' > app.py; c "Premier commit"`,
    steps: [
      { say: "Deux surprises attendent presque tout le monde. La première : on oublie `-m`, et Git ouvre un éditeur inconnu (souvent **Vim**, dont on sort en tapant `Échap` puis `:q!`). La seconde : un fichier où toutes les lignes semblent modifiées alors que rien n'a changé." },
      { title: "L'éditeur", say: "`core.editor` choisit l'éditeur qui s'ouvre pour les messages. Pour VS Code : `code --wait`. L'option `--wait` est nécessaire : sans elle, Git croit que tu as déjà fini.", cmd: 'git config --global core.editor "code --wait"', m: '^git config --global core\\.editor .+$' },
      { before: `printf 'ligne 1\\r\\nligne 2\\r\\n' > notes.txt`, title: 'Les fins de ligne', say: "Windows termine chaque ligne par deux caractères invisibles (**CRLF**), Linux et macOS par un seul (**LF**). `notes.txt` vient d'un poste Windows. Ce réglage demande à Git de toujours enregistrer en LF. C'est `input` sous Linux et macOS, et `true` sous Windows (où il remet aussi CRLF dans ton dossier).", cmd: 'git config --global core.autocrlf input', alt: ['git config --global core.autocrlf true'] },
      { title: 'Voir la conversion', say: "Au moment du `git add`, Git te prévient : ce fichier en CRLF sera enregistré en LF. Ce message n'est **pas une erreur**, c'est la conversion qui fait son travail.", cmd: 'git add notes.txt', alt: ['git add .', 'git add -A'] },
      { before: `printf '* text=auto\\n*.sh text eol=lf\\n*.png binary\\n' > .gitattributes`, title: 'Pour toute l’équipe', say: "Un réglage personnel ne protège que toi. Un fichier `.gitattributes`, commité à la racine, s'impose à tout le monde et **l'emporte** sur `core.autocrlf` : Git devine les fichiers texte, les scripts `.sh` restent en LF même sous Windows, les images ne sont jamais converties.", cmd: 'cat .gitattributes' }
    ],
    recap: [
      "`git config --global core.editor \"code --wait\"` : choisis l'éditeur des messages. Coincé dans Vim ? `Échap` puis `:q!`.",
      "Windows écrit CRLF, Linux et macOS LF : `core.autocrlf true` sous Windows, `input` ailleurs.",
      "« CRLF will be replaced by LF » est une information, pas une erreur.",
      "En équipe, un `.gitattributes` avec `* text=auto` règle la question pour tous."
    ],
    quiz: [
      ["Un script `.sh` écrit sous Windows échoue sous Linux avec « bad interpreter ». Cause probable ?", ["Des fins de ligne CRLF", "Un mauvais nom de branche", "Un commit non signé", "Un fichier trop long"], "Linux lit le caractère invisible en trop comme une partie du nom de l'interpréteur. `*.sh text eol=lf` dans `.gitattributes` l'évite."],
      ["Quel est l'avantage de `.gitattributes` sur `core.autocrlf` ?", ["Il est versionné et s'applique à toute l'équipe", "Il est plus rapide", "Il évite de commiter", "Il fonctionne sans Git"], "Le réglage voyage avec le dépôt au lieu de dépendre de chaque machine."],
      ["« warning: … CRLF will be replaced by LF » s'affiche au `git add`. Que faire ?", ["Rien : Git annonce la conversion prévue", "Annuler tout de suite", "Réinstaller Git", "Supprimer le fichier"], "C'est exactement ce que demande le réglage : enregistrer en LF."]
    ]
  },
  {
    id: 'git-31', title: "Se connecter à GitHub en SSH", minutes: 5,
    goal: "Créer une paire de clés, donner la clé publique à GitHub et pousser sans jeton ni mot de passe.",
    setup: `git init -q; printf 'titre = "App"\\n' > app.py; c "Premier commit"
git remote add origin https://github.com/ada/projet.git; rm -rf ~/.ssh`,
    steps: [
      { say: "L'autre façon de prouver ton identité : une **paire de clés**. La clé **privée** reste sur ta machine, la clé **publique** va sur GitHub. GitHub vérifie que tu possèdes la privée, sans jamais la voir. Plus de jeton à renouveler." },
      { title: 'Créer la paire', say: "C'est la commande que recommande GitHub. Appuie sur Entrée pour l'emplacement proposé, puis choisis une **phrase secrète** : elle protège la clé si on te vole ta machine. Si un fichier `id_ecdsa` existe déjà, **ne l'écrase pas** : tu as déjà une clé.", cmd: 'ssh-keygen -t ecdsa -b 384 -C "ada@example.com"', m: '^ssh-keygen -t (ecdsa -b 384|ed25519|rsa -b 4096) -C \\S+$', run: 'ssh-keygen -t ecdsa -b 384 -N "" -f ~/.ssh/id_ecdsa -C "ada@example.com"', keep: /^(Generating|Your|SHA256)/, sub: [[/^SHA256:\S+ /, 'SHA256:… ']] },
      { title: "Lancer l'agent", say: "Pour ne pas retaper la phrase secrète à chaque fois, un petit programme la retient : l'**agent SSH**. On le démarre pour ce terminal. (Sous Windows, on active plutôt le service `ssh-agent` dans PowerShell, en administrateur.)", cmd: 'eval "$(ssh-agent -s)"', sub: [[/\d+/, '1042']] },
      { title: 'Lui confier la clé', say: "`ssh-add` ajoute la clé **privée** à l'agent (il demande la phrase secrète une seule fois).", cmd: 'ssh-add ~/.ssh/id_ecdsa', run: 'eval "$(ssh-agent -s)" >/dev/null; ssh-add ~/.ssh/id_ecdsa', m: '^ssh-add \\S+$' },
      { title: 'Copier la clé publique', say: "Affiche la clé **publique**, celle qui finit par `.pub`, et copie toute la ligne. Sur GitHub : photo de profil, **Settings**, **SSH and GPG keys**, **New SSH key**, type **Authentication Key**, colle, puis **Add SSH key**.", cmd: 'cat ~/.ssh/id_ecdsa.pub', m: '^cat \\S+\\.pub$', sub: [[/^(ecdsa-sha2-nistp384 .{24})\S+/, '$1…']] },
      { title: 'Tester', say: "À la première connexion, SSH affiche l'**empreinte** du serveur et demande confirmation : compare-la à celle que publie GitHub avant de répondre `yes`. « does not provide shell access » est normal : c'est la réponse de réussite. (Exemple tiré de la documentation : il faut un vrai compte pour l'obtenir.)", cmd: 'ssh -T git@github.com', out: ["Hi ada! You've successfully authenticated, but GitHub does not provide shell access."] },
      { title: 'Basculer le dépôt', say: "Dernier piège : `origin` est encore en **https**, donc Git n'utiliserait pas ta clé. On remplace l'adresse par la forme SSH, `git@github.com:compte/depot.git`. Vérifie avec `git remote -v`.", cmd: 'git remote set-url origin git@github.com:ada/projet.git', m: '^git remote set-url origin git@github\\.com:\\S+\\.git$' }
    ],
    recap: [
      "Clé **privée** : reste sur ta machine, ne se partage jamais. Clé **publique** (`.pub`) : va sur GitHub.",
      "`ssh-keygen` crée la paire, `ssh-add` la confie à l'agent, `ssh -T git@github.com` teste.",
      "« Permission denied (publickey) » : GitHub ne reconnaît pas ta clé (pas ajoutée, ou pas chargée dans l'agent).",
      "Une adresse `https://` n'utilise jamais ta clé SSH : `git remote set-url origin git@github.com:…`.",
      "Sous Windows, si la phrase est redemandée à chaque fois, Git utilise un autre SSH que l'agent : règle `core.sshCommand` sur `C:/Windows/System32/OpenSSH/ssh.exe`."
    ],
    quiz: [
      ["Quel fichier colles-tu dans les réglages de GitHub ?", ["id_ecdsa.pub", "id_ecdsa", "~/.gitconfig", "known_hosts"], "Seule la clé publique (`.pub`) se partage. La privée ne quitte jamais ta machine."],
      ["`ssh -T git@github.com` répond « Hi ada! … does not provide shell access ». Que faut-il en conclure ?", ["Tout fonctionne : tu es authentifié", "La clé est refusée", "Il faut installer un shell", "GitHub est en panne"], "GitHub te reconnaît par ton nom. Il ne donne simplement pas de terminal, ce qui est normal."],
      ["Ta clé marche, mais `git push` demande encore un identifiant. Pourquoi ?", ["origin est resté en https://", "La clé est trop longue", "Il faut refaire git init", "Il manque un commit"], "SSH ne sert que si l'adresse du dépôt est en `git@github.com:…`."]
    ]
  }
];
