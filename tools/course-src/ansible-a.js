// Ansible, leçons 1 à 13. Les « machines » web1, web2, db1 sont des alias qui pointent sur le conteneur (connexion locale).
const ZERO = { inv: ["web1", "web2", "db1"], play: [], hosts: [] };
module.exports = [
{
  t: "Ansible : automatiser sans agent", goal: "Comprendre ce que fait Ansible et vérifier qu'il joint les machines.",
  init: ZERO,
  steps: [
    { say: "**Ansible** automatise la configuration de machines : installer un paquet, copier un fichier, démarrer un service. Il est **sans agent** : rien à installer sur les machines gérées, il suffit d'un accès (SSH) et de Python. Le poste qui lance Ansible s'appelle le **nœud de contrôle**." },
    { say: "`ansible --version` confirme l'installation et donne la configuration utilisée.", cmd: "ansible --version", max: 10, title: "L'outil" },
    { say: "`ansible all -m ping` appelle le module **ping** sur toutes les machines de l'inventaire. Ce n'est pas un ping réseau : il vérifie qu'Ansible peut se connecter **et** exécuter du Python. (Ici, les trois « machines » sont des alias de ton conteneur.)", cmd: "ansible all -m ping", max: 18, z: { hosts: ["web1 : joignable", "web2 : joignable", "db1 : joignable"] }, title: "Joindre les machines" },
    { say: "La réponse `SUCCESS` avec `\"changed\": false` signale qu'Ansible n'a rien modifié : un ping ne change rien." },
    { say: "**Piège** : Ansible est **déclaratif et idempotent** quand on utilise les bons modules : on décrit l'état voulu (« ce paquet est présent »), et Ansible ne fait que ce qui manque. Éviter les commandes brutes (`shell`) quand un module existe, c'est garder cette propriété." }
  ],
  recap: ["Ansible agit à distance sans agent : SSH + Python.", "Le nœud de contrôle lance les opérations sur les machines de l'inventaire.", "`ansible all -m ping` vérifie la connexion et Python."],
  quiz: [["Que signifie « sans agent » ?", ["Rien à installer sur les machines gérées", "Aucun serveur n'est nécessaire du tout", "Pas besoin de Python nulle part", "Ansible n'utilise pas de réseau"], "Il utilise SSH et le Python déjà présent."], ["`ansible -m ping` teste…", ["La connexion et l'exécution de Python", "Seulement l'ICMP", "La bande passante", "Les paquets installés"], "Ce n'est pas un ping réseau."]]
},
{
  t: "L'inventaire : machines et groupes", goal: "Décrire les machines à gérer et les regrouper.",
  setup: `cat > inventaire.ini <<'EOF'
[web]
web1
web2

[db]
db1

[production:children]
web
db

[web:vars]
http_port=8080
EOF
sed -i 's/^web1$/web1 ansible_connection=local/;s/^web2$/web2 ansible_connection=local/;s/^db1$/db1 ansible_connection=local/' inventaire.ini`,
  init: ZERO,
  steps: [
    { say: "L'**inventaire** liste les machines et les range en **groupes**. Le format INI est le plus simple : un `[groupe]` suivi des machines. `[groupe:children]` crée un groupe de groupes, `[groupe:vars]` des variables communes.", cmd: "cat inventaire.ini", title: "Lire l'inventaire" },
    { say: "`ansible-inventory --graph` dessine l'arbre des groupes : indispensable pour vérifier qu'une machine est bien où l'on croit.", cmd: "ansible-inventory --graph", title: "Voir les groupes" },
    { say: "On vise un groupe par son nom : seules les machines `web` répondent.", cmd: "ansible web -m ping", max: 10, z: { hosts: ["web1 : joignable", "web2 : joignable"] }, title: "Cibler un groupe" },
    { say: "`--list` donne l'inventaire complet avec les variables de chaque machine, au format JSON : c'est ce que voit Ansible une fois tout fusionné.", cmd: "ansible-inventory --host web1", max: 8, title: "Les variables d'une machine" },
    { say: "Les motifs de sélection se combinent : `web:db` (union), `web:&production` (intersection), `all:!db` (exclusion). `--list-hosts` montre la sélection sans rien exécuter.", cmd: "ansible 'all:!db' --list-hosts", m: "^ansible ['\"]?all:!db['\"]? --list-hosts$", title: "Combiner" },
    { say: "**Piège** : le nom d'une machine dans l'inventaire n'est pas forcément son adresse : `web1 ansible_host=10.0.0.11` associe un nom lisible à une IP. Un nom mal écrit est traité comme un nom DNS, d'où des erreurs de connexion trompeuses." }
  ],
  recap: ["Inventaire INI : `[groupe]`, `[groupe:children]`, `[groupe:vars]`.", "`ansible-inventory --graph` et `--host` pour vérifier.", "Motifs : `a:b` union, `a:&b` intersection, `a:!b` exclusion."],
  quiz: [["Que fait `[production:children]` ?", ["Crée un groupe composé d'autres groupes", "Déclare des variables", "Supprime un groupe", "Ajoute une machine"], "Les enfants sont d'autres groupes."], ["Quel motif exclut le groupe db ?", ["all:!db", "all:&db", "all:db", "!all:db"], "Le ! exclut."]]
},
{
  t: "Commandes ad hoc", goal: "Lancer une action ponctuelle sur plusieurs machines sans écrire de playbook.",
  init: ZERO,
  steps: [
    { say: "Une commande **ad hoc** exécute un module une seule fois : `ansible <cible> -m <module> -a \"<arguments>\"`. Idéale pour un dépannage rapide ; pour du durable, on écrit un playbook.", z: {} },
    { say: "Le module `command` lance une commande sur chaque machine et affiche la sortie.", cmd: "ansible web -m command -a \"hostname\"", max: 8, title: "Exécuter une commande" },
    { say: "`copy` envoie un fichier ou du texte vers les machines. `content` écrit directement une chaîne ; `dest` est la destination.", cmd: "ansible web -m copy -a \"content='Bonjour\\n' dest=/tmp/bonjour.txt\"", m: "^ansible web -m copy -a \"content='Bonjour\\\\n' dest=/tmp/bonjour\\.txt\"$", max: 22, z: { hosts: ["web1 : /tmp/bonjour.txt", "web2 : /tmp/bonjour.txt"] }, title: "Copier" },
    { say: "Relançons exactement la même commande : cette fois `changed` est `false`. Le module a constaté que le fichier était déjà dans l'état voulu. C'est l'**idempotence**.", cmd: "ansible web -m copy -a \"content='Bonjour\\n' dest=/tmp/bonjour.txt\"", m: "^ansible web -m copy -a \"content='Bonjour\\\\n' dest=/tmp/bonjour\\.txt\"$", max: 22, title: "Idempotence" },
    { say: "`file` gère fichiers et dossiers : ici on supprime le fichier avec `state=absent`.", cmd: "ansible web -m file -a \"path=/tmp/bonjour.txt state=absent\"", max: 14, z: { hosts: [] }, title: "Supprimer" },
    { say: "**Piège** : `command` et `shell` s'exécutent **toujours** et signalent `changed` à chaque fois ; ils ne sont pas idempotents. `shell` interprète les pipes et redirections, `command` non (et est plus sûr). Préfère un module dédié quand il existe." }
  ],
  recap: ["`ansible cible -m module -a \"arguments\"`.", "`command`, `copy`, `file` : les modules du quotidien.", "`changed: false` sur une 2e exécution = idempotence."],
  quiz: [["`changed: false` à la deuxième exécution signifie…", ["L'état voulu était déjà atteint", "La commande a échoué", "La machine est éteinte", "Le module est obsolète"], "Rien à modifier."], ["Quelle différence entre command et shell ?", ["shell interprète pipes et redirections", "command est plus lent", "Aucune", "shell exige un agent"], "command est plus sûr, shell plus souple."]]
},
{
  t: "Un premier playbook", goal: "Écrire et exécuter un playbook YAML : plays, tâches et récapitulatif.",
  setup: `cat > site.yml <<'EOF'
---
- name: Préparer les serveurs web
  hosts: web
  tasks:
    - name: Créer le dossier du site
      ansible.builtin.file:
        path: /tmp/site
        state: directory
        mode: "0755"

    - name: Déposer la page d'accueil
      ansible.builtin.copy:
        content: "<h1>Bienvenue</h1>\\n"
        dest: /tmp/site/index.html
EOF`,
  init: ZERO,
  steps: [
    { say: "Un **playbook** est un fichier YAML qui décrit l'état voulu. Il contient des **plays** : chacun dit sur quelles machines (`hosts`) appliquer une liste de **tâches** (`tasks`). Chaque tâche appelle un module avec ses arguments.", cmd: "cat site.yml", z: { play: ["Play : Préparer les serveurs web (hosts: web)", "Tâche 1 : dossier /tmp/site", "Tâche 2 : page index.html"] }, title: "Lire" },
    { say: "`ansible-playbook` l'exécute. On voit un `PLAY`, puis un `TASK` par tâche avec l'état sur chaque machine, puis un `PLAY RECAP`.", cmd: "ansible-playbook site.yml", max: 24, z: { hosts: ["web1 : /tmp/site/index.html", "web2 : /tmp/site/index.html"] }, title: "Exécuter" },
    { say: "Le **récapitulatif** résume le résultat par machine : `ok` (déjà bon ou fait), `changed` (modifié), `failed`, `unreachable`. Zéro `failed` = succès.", z: {} },
    { say: "On vérifie le résultat sur la machine.", cmd: "cat /tmp/site/index.html", title: "Vérifier" },
    { say: "Le YAML est sensible à l'**indentation** (2 espaces, jamais de tabulations). Une liste commence par `- `, une table est une suite de `clé: valeur`.", z: {} },
    { say: "**Piège** : toujours nommer les tâches (`name:`) : le nom apparaît à l'exécution et dans les journaux. Utilise les noms complets de modules (`ansible.builtin.copy`) : ils évitent toute ambiguïté avec des collections tierces." }
  ],
  recap: ["Playbook = liste de plays ; play = `hosts` + `tasks`.", "`ansible-playbook fichier.yml` exécute ; le `PLAY RECAP` résume.", "YAML : indentation par espaces, `-` pour les listes."],
  quiz: [["Que contient un play ?", ["hosts et une liste de tâches", "Un inventaire", "Un mot de passe", "Un rôle obligatoire"], "Il relie des machines à des tâches."], ["Que signifie `changed=2` dans le récapitulatif ?", ["Deux tâches ont modifié la machine", "Deux machines sont arrêtées", "Deux erreurs", "Deux tâches ignorées"], "changed compte les modifications réelles."]]
},
{
  t: "Idempotence, --check et --diff", goal: "Rejouer un playbook sans rien casser et prévisualiser les changements.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: web
  tasks:
    - name: Déposer la configuration
      ansible.builtin.copy:
        content: "port=8080\\nmode=prod\\n"
        dest: /tmp/app.conf
EOF`,
  init: ZERO,
  steps: [
    { say: "Premier passage : la configuration n'existe pas, la tâche est `changed`.", cmd: "ansible-playbook site.yml", max: 14, z: { hosts: ["web1 : /tmp/app.conf", "web2 : /tmp/app.conf"] }, title: "Première exécution" },
    { say: "Second passage : tout est déjà conforme, donc `ok` partout et `changed=0`. **On peut rejouer un playbook sans risque** : c'est ce qui permet de l'utiliser pour corriger les dérives.", cmd: "ansible-playbook site.yml", max: 14, title: "Rejouer" },
    { say: "Un changement dans le playbook (port 9090).", hidden: "sed -i 's/port=8080/port=9090/' site.yml", z: {} },
    { say: "`--check` simule : Ansible dit ce qu'il **ferait**, sans rien modifier (« dry run »). `--diff` montre le contenu avant/après. Les deux se combinent.", cmd: "ansible-playbook site.yml --check --diff", max: 24, title: "Prévisualiser" },
    { say: "Le fichier n'a pas bougé : on vient de le vérifier.", cmd: "cat /tmp/app.conf", title: "Rien n'a changé" },
    { say: "**Piège** : `--check` ne peut pas tout prédire. Certaines tâches (celles qui dépendent du résultat d'une commande) sont ignorées ou approximées. C'est un filet de sécurité, pas une garantie." }
  ],
  recap: ["Un playbook bien écrit est idempotent : le rejouer ne change rien s'il n'y a rien à faire.", "`--check` simule, `--diff` montre les différences.", "`--check` est un filet de sécurité, pas une garantie."],
  quiz: [["Que fait `--check` ?", ["Simule sans modifier les machines", "Vérifie la syntaxe seulement", "Supprime les fichiers", "Active le débogage"], "C'est un essai à blanc."], ["Rejouer un playbook idempotent donne…", ["changed=0 s'il n'y a rien à faire", "Une erreur", "Les mêmes modifications", "Un nouveau fichier"], "L'état voulu est déjà atteint."]]
},
{
  t: "Les modules du quotidien et ansible-doc", goal: "Retrouver un module et lire sa documentation sans quitter le terminal.",
  setup: `printf 'port=80\\nmode=dev\\n' > /tmp/app.conf`,
  init: ZERO,
  steps: [
    { say: "Ansible fournit des milliers de modules. Les plus courants : `copy`, `file`, `lineinfile`, `template`, `stat`, `command`, `package`, `user`, `service`, `debug`. `ansible-core` embarque une soixantaine de modules de base (`ansible.builtin`) ; les collections en ajoutent des milliers. `ansible-doc -l` liste ceux qui sont installés.", cmd: "ansible-doc -l | wc -l", title: "Combien de modules de base ?" },
    { say: "`ansible-doc nom` affiche la documentation complète d'un module : paramètres, valeurs possibles et **exemples**. C'est la référence à consulter avant d'écrire une tâche.", cmd: "ansible-doc ansible.builtin.lineinfile | head -n 12", m: "^ansible-doc (ansible\\.builtin\\.)?lineinfile( \\| head -n 12)?$", title: "Lire la doc" },
    { say: "`lineinfile` garantit qu'**une ligne** est présente (ou absente) dans un fichier : parfait pour un réglage précis dans un fichier de configuration.", cmd: "ansible localhost -m lineinfile -a \"path=/tmp/app.conf regexp='^mode=' line='mode=prod'\"", m: "^ansible localhost -m lineinfile -a .+$", max: 14, title: "Modifier une ligne" },
    { say: "Le fichier a été modifié sur place, seulement sur la ligne visée.", cmd: "cat /tmp/app.conf", title: "Vérifier" },
    { say: "`stat` lit les informations d'un fichier (existe-t-il ? taille ? droits ?). On l'utilise pour décider avant d'agir.", cmd: "ansible localhost -m stat -a \"path=/tmp/app.conf\" | head -n 8", m: "^ansible localhost -m stat -a .+$", title: "Inspecter" },
    { say: "**Piège** : les modules d'une même famille se ressemblent (`copy`, `template`, `lineinfile`, `blockinfile`). Choisis le plus précis : `lineinfile` pour une ligne, `template` pour un fichier entier généré." }
  ],
  recap: ["`ansible-doc -l` liste, `ansible-doc module` documente.", "`lineinfile` gère une ligne, `copy`/`template` un fichier entier, `stat` inspecte.", "Lire la doc avant d'écrire la tâche."],
  quiz: [["Quelle commande affiche la doc d'un module ?", ["ansible-doc module", "ansible --help module", "ansible-galaxy module", "ansible-config module"], "ansible-doc inclut les exemples."], ["Quel module modifie une seule ligne d'un fichier ?", ["lineinfile", "copy", "stat", "debug"], "Il garantit la présence ou l'absence d'une ligne."]]
},
{
  t: "Variables et priorités", goal: "Paramétrer un playbook et comprendre d'où vient la valeur retenue.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  vars:
    app_name: "boutique"
    app_port: 8080
  tasks:
    - name: Afficher la configuration
      ansible.builtin.debug:
        msg: "{{ app_name }} écoute sur le port {{ app_port }}"
EOF`,
  init: ZERO,
  steps: [
    { say: "Une **variable** s'écrit entre doubles accolades `{{ nom }}` (syntaxe **Jinja2**). On les déclare dans `vars:`, dans des fichiers, dans l'inventaire ou en ligne de commande. Le module `debug` affiche un message : parfait pour comprendre.", cmd: "cat site.yml", title: "Lire" },
    { say: "Avec les valeurs du playbook :", cmd: "ansible-playbook site.yml", max: 14, title: "Exécuter" },
    { say: "`-e` (`--extra-vars`) **écrase** tout le reste : c'est la priorité la plus haute.", cmd: "ansible-playbook site.yml -e app_port=9090", max: 14, title: "-e" },
    { say: "Pour les valeurs à plusieurs champs, on passe du YAML ou du JSON entre guillemets, ou un fichier : `-e @valeurs.yml`.", cmd: "ansible-playbook site.yml -e 'app_name=blog app_port=3000'", m: "^ansible-playbook site\\.yml -e ['\"]app_name=\\w+ app_port=\\d+['\"]$", max: 14, title: "Plusieurs valeurs" },
    { say: "L'ordre de priorité (du plus faible au plus fort) : valeurs par défaut du rôle, variables de groupe de l'inventaire et `group_vars`, variables d'hôte et `host_vars`, faits de la machine, `vars` du play, `vars_files`, `vars` du rôle, variables de bloc puis de tâche, `include_vars`, variables enregistrées (`register`, `set_fact`), paramètres de rôle et d'`include`, enfin `-e`. Retiens : **le plus précis et le plus explicite l'emporte**.", z: {} },
    { say: "**Piège** : une variable non définie provoque une erreur (« is undefined »). On donne un défaut avec le filtre `{{ nom | default('valeur') }}`, et on met les noms entre guillemets dans le YAML (`\"{{ var }}\"`), faute de quoi `{` est lu comme une table." }
  ],
  recap: ["`{{ variable }}` insère une valeur ; `debug` l'affiche.", "`-e` écrase tout ; inventaire et `group_vars` donnent des valeurs de base.", "Toujours mettre `\"{{ var }}\"` entre guillemets en début de valeur ; `default()` évite les erreurs."],
  quiz: [["Quelle source gagne toujours ?", ["-e (extra vars)", "Les variables de l'inventaire", "Les valeurs du playbook", "Les faits"], "Elle est la plus prioritaire."], ["Pourquoi mettre `\"{{ var }}\"` entre guillemets ?", ["Pour que YAML ne lise pas { comme une table", "Pour chiffrer", "Pour accélérer", "Par habitude"], "Sans guillemets, c'est une erreur de syntaxe."]]
},
{
  t: "Les facts : ce qu'Ansible sait de la machine", goal: "Utiliser les informations découvertes automatiquement sur chaque machine.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  tasks:
    - name: Afficher quelques faits
      ansible.builtin.debug:
        msg: "{{ ansible_facts['distribution'] }} {{ ansible_facts['distribution_version'] }} — {{ ansible_facts['processor_vcpus'] }} CPU"
EOF`,
  init: ZERO,
  steps: [
    { say: "Au début de chaque play, Ansible collecte des **facts** : système, version, CPU, mémoire, réseau, etc. On les lit dans `ansible_facts`. Ils permettent d'adapter les actions à la machine (paquet différent selon la distribution, par exemple).", z: {} },
    { say: "Le module `setup` affiche tous les faits. Avec `filter`, on cible ceux qui commencent par un motif.", cmd: "ansible localhost -m setup -a \"filter=ansible_distribution*\"", m: "^ansible localhost -m setup -a ['\"]?filter=ansible_distribution\\*['\"]?$", max: 14, title: "Voir les faits" },
    { say: "On les utilise comme des variables dans un playbook.", cmd: "cat site.yml", title: "Les utiliser" },
    { say: "Voici le résultat :", cmd: "ansible-playbook site.yml", max: 14, title: "Exécuter" },
    { say: "`gather_facts: false` désactive la collecte quand on n'en a pas besoin : un playbook est plus rapide sur des centaines de machines.", z: {} },
    { say: "**Piège** : les faits décrivent la machine **au moment où le play démarre** : si une tâche installe un paquet, les faits ne le savent pas avant un nouveau `setup`. Et un fait cité dans un `when` sur une machine sans collecte provoque une erreur." }
  ],
  recap: ["Les facts décrivent la machine : `ansible_facts[...]`.", "`ansible machine -m setup` les affiche.", "`gather_facts: false` accélère les plays qui n'en ont pas besoin."],
  quiz: [["Que sont les facts ?", ["Des informations collectées sur chaque machine", "Des mots de passe", "Des rôles", "Des journaux"], "Système, matériel, réseau…"], ["Comment les désactiver ?", ["gather_facts: false", "facts: off", "no_facts: true", "setup: skip"], "Au niveau du play."]]
},
{
  t: "Conditions avec when", goal: "N'exécuter une tâche que si une condition est vraie.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  vars:
    environnement: "prod"
  tasks:
    - name: Mode production
      ansible.builtin.debug:
        msg: "Sécurité renforcée"
      when: environnement == "prod"

    - name: Mode développement
      ansible.builtin.debug:
        msg: "Débogage activé"
      when: environnement == "dev"

    - name: Famille Debian
      ansible.builtin.debug:
        msg: "Système de la famille Debian"
      when: ansible_facts['os_family'] == "Debian"
EOF`,
  init: ZERO,
  steps: [
    { say: "`when` conditionne une tâche : elle ne s'exécute que si l'expression est vraie. On y utilise des variables (sans accolades) et des opérateurs : `==`, `!=`, `in`, `and`, `or`, `not`, `is defined`.", cmd: "cat site.yml", max: 24, title: "Lire" },
    { say: "À l'exécution, la tâche non retenue est marquée `skipping`.", cmd: "ansible-playbook site.yml", max: 24, title: "Exécuter" },
    { say: "Changeons l'environnement avec `-e` : l'autre branche s'exécute.", cmd: "ansible-playbook site.yml -e environnement=dev", max: 24, title: "Changer de branche" },
    { say: "On combine plusieurs conditions avec une liste (toutes doivent être vraies : `et` implicite) ou avec `and`/`or`. Un test courant : `ma_variable is defined`.", z: {} },
    { say: "**Piège** : dans `when`, on écrit la variable **sans** `{{ }}` (c'est déjà du Jinja2). Et une condition sur un fait absent plante : protège-la avec `is defined`." }
  ],
  recap: ["`when: expression` exécute la tâche si l'expression est vraie.", "Tâche non retenue = `skipping`.", "Dans `when`, pas d'accolades autour de la variable."],
  quiz: [["Comment écrire une condition sur la variable env ?", ["when: env == \"prod\"", "when: {{ env }} == \"prod\"", "if: env == prod", "condition: env"], "Pas d'accolades dans when."], ["Que signifie `skipping` ?", ["La condition est fausse, la tâche est ignorée", "Erreur", "Machine injoignable", "Tâche déjà faite"], "Ce n'est pas un échec."]]
},
{
  t: "Boucles avec loop", goal: "Répéter une tâche sur une liste d'éléments.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  vars:
    dossiers:
      - /tmp/projet/src
      - /tmp/projet/docs
      - /tmp/projet/tests
    utilisateurs:
      - { nom: "alice", role: "admin" }
      - { nom: "bob", role: "lecteur" }
  tasks:
    - name: Créer les dossiers
      ansible.builtin.file:
        path: "{{ item }}"
        state: directory
      loop: "{{ dossiers }}"

    - name: Afficher les utilisateurs
      ansible.builtin.debug:
        msg: "{{ item.nom }} a le rôle {{ item.role }}"
      loop: "{{ utilisateurs }}"
EOF`,
  init: ZERO,
  steps: [
    { say: "`loop` répète une tâche pour chaque élément d'une liste. Dans la tâche, `item` désigne l'élément courant. Les éléments peuvent être de simples valeurs ou des tables (`item.nom`).", cmd: "cat site.yml", max: 30, title: "Lire" },
    { say: "Une seule tâche écrite, trois dossiers créés : chaque élément apparaît avec son résultat.", cmd: "ansible-playbook site.yml", max: 30, z: { hosts: ["/tmp/projet/src", "/tmp/projet/docs", "/tmp/projet/tests"] }, title: "Exécuter" },
    { say: "Rejouons : plus rien à créer, tout est `ok`. Les boucles restent idempotentes.", cmd: "ansible-playbook site.yml", max: 30, title: "Idempotent" },
    { say: "Pour limiter le bruit d'une boucle sur des objets complexes, `loop_control: { label: \"{{ item.nom }}\" }` n'affiche que le nom. Pour ne pas se tromper de syntaxe, retiens : **`loop` + `item`**, jamais `with_items` dans du code neuf.", z: {} },
    { say: "**Piège** : une boucle sur un grand nombre d'éléments avec des modules lents (paquets, services) ralentit tout. Certains modules acceptent directement une liste (`name: [git, curl]` pour `package`) : c'est bien plus rapide qu'une boucle." }
  ],
  recap: ["`loop: \"{{ liste }}\"` répète une tâche ; `item` est l'élément courant.", "Les éléments peuvent être des tables : `item.nom`.", "Préférer les modules qui acceptent une liste quand ils existent."],
  quiz: [["Comment désigne-t-on l'élément courant ?", ["item", "each", "element", "loop.value"], "item est le nom par défaut."], ["Pourquoi préférer `name: [git, curl]` à une boucle ?", ["Une seule opération au lieu de plusieurs", "C'est obligatoire", "Les boucles sont interdites", "Pour les faits"], "Un seul appel au gestionnaire de paquets."]]
},
{
  t: "Handlers : réagir aux changements", goal: "Déclencher une action (redémarrage, rechargement) seulement si quelque chose a changé.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  tasks:
    - name: Déposer la configuration
      ansible.builtin.copy:
        content: "port=8080\\n"
        dest: /tmp/service.conf
      notify: Recharger le service

  handlers:
    - name: Recharger le service
      ansible.builtin.debug:
        msg: "Le service est rechargé avec la nouvelle configuration"
EOF`,
  init: ZERO,
  steps: [
    { say: "Un **handler** est une tâche spéciale, exécutée **seulement quand une autre tâche le notifie** et qu'elle a changé quelque chose. Typiquement : recharger un service après modification de sa configuration.", cmd: "cat site.yml", title: "Lire" },
    { say: "Premier passage : le fichier change, le handler `Recharger le service` est exécuté **à la fin du play**.", cmd: "ansible-playbook site.yml", max: 20, title: "Avec changement" },
    { say: "Second passage : le fichier est déjà bon, donc **pas de notification, pas de rechargement**. C'est le bon comportement : on ne redémarre pas un service pour rien.", cmd: "ansible-playbook site.yml", max: 20, title: "Sans changement" },
    { say: "Plusieurs tâches peuvent notifier le même handler : il ne s'exécute **qu'une fois**, en fin de play. `meta: flush_handlers` force son exécution plus tôt si la suite en dépend.", z: {} },
    { say: "**Piège** : si une tâche échoue après avoir changé un fichier, les handlers notifiés ne s'exécutent pas par défaut (sauf `--force-handlers`). Au rejeu, le fichier est déjà bon, donc rien n'est notifié : le service reste sur l'ancienne configuration." }
  ],
  recap: ["`notify: nom` sur une tâche, `handlers:` dans le play.", "Un handler ne s'exécute que si la tâche a `changed`, et une seule fois, en fin de play.", "`meta: flush_handlers` force l'exécution immédiate."],
  quiz: [["Quand un handler s'exécute-t-il ?", ["Quand une tâche notifiante a changé quelque chose", "À chaque exécution", "Au début du play", "Jamais"], "Il réagit aux changements."], ["Un handler notifié 3 fois s'exécute…", ["Une fois", "Trois fois", "Deux fois", "Aucune fois"], "Les notifications sont dédoublonnées."]]
},
{
  t: "Templates Jinja2", goal: "Générer des fichiers de configuration différents pour chaque machine.",
  setup: `mkdir -p templates
cat > templates/app.conf.j2 <<'EOF'
# Fichier géré par Ansible — ne pas modifier à la main
nom = {{ app_name }}
port = {{ app_port | default(80) }}
{% if environnement == "prod" %}
debug = false
{% else %}
debug = true
{% endif %}
{% for h in hotes %}
serveur = {{ h }}
{% endfor %}
EOF
cat > site.yml <<'EOF'
---
- hosts: localhost
  vars:
    app_name: "boutique"
    environnement: "prod"
    hotes: ["web1", "web2"]
  tasks:
    - name: Générer la configuration
      ansible.builtin.template:
        src: app.conf.j2
        dest: /tmp/app.conf
EOF`,
  init: ZERO,
  steps: [
    { say: "Un **template Jinja2** est un fichier de configuration avec des trous : `{{ variable }}`, des conditions `{% if %}` et des boucles `{% for %}`. Le module `template` le remplit avec les variables de la machine. Un seul modèle, autant de configurations que de machines.", cmd: "cat templates/app.conf.j2", title: "Le modèle" },
    { say: "Le playbook déclare les variables et appelle `template`.", cmd: "cat site.yml", title: "Le playbook" },
    { say: "On exécute avec `--diff` pour voir le fichier produit.", cmd: "ansible-playbook site.yml --diff", max: 24, title: "Générer" },
    { say: "Le fichier généré est un fichier normal, **sans trace de Jinja2**.", cmd: "cat /tmp/app.conf", title: "Le résultat" },
    { say: "En changeant `environnement` à `dev`, la branche `else` s'applique. Les **filtres** (`| default(80)`, `| upper`, `| join(\",\")`) transforment les valeurs.", cmd: "ansible-playbook site.yml -e environnement=dev && grep debug /tmp/app.conf", m: "^ansible-playbook site\\.yml -e environnement=dev( && grep debug /tmp/app\\.conf)?$", max: 16, title: "Autre environnement" },
    { say: "**Piège** : les blocs `{% %}` laissent des lignes vides ; l'option `trim_blocks` (par défaut vraie) limite le problème. Ajoute toujours un commentaire « géré par Ansible » : il évite qu'on édite à la main un fichier qui sera réécrasé." }
  ],
  recap: ["`template` remplit un modèle `.j2` avec des variables.", "Jinja2 : `{{ }}`, `{% if %}`, `{% for %}`, filtres `| default`.", "Signaler en tête que le fichier est généré."],
  quiz: [["Quel module remplit un fichier .j2 ?", ["template", "copy", "lineinfile", "fetch"], "template évalue Jinja2 avant de déposer le fichier."], ["Que fait `{{ port | default(80) }}` ?", ["Utilise 80 si port n'est pas défini", "Force 80", "Supprime port", "Convertit en texte"], "default fournit une valeur de repli."]]
},
{
  t: "register, failed_when et block/rescue", goal: "Récupérer le résultat d'une tâche et gérer proprement les erreurs.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  tasks:
    - name: Lire une valeur
      ansible.builtin.command: echo "42"
      register: reponse
      changed_when: false

    - name: Afficher le résultat
      ansible.builtin.debug:
        msg: "Sortie : {{ reponse.stdout }} (code {{ reponse.rc }})"

    - name: Une commande qui échoue sans arrêter le play
      ansible.builtin.command: ls /dossier-inexistant
      register: test
      failed_when: false
      changed_when: false

    - name: Réagir à l'échec
      ansible.builtin.debug:
        msg: "Le dossier est absent (code {{ test.rc }}), on continue"
      when: test.rc != 0

    - block:
        - name: Étape risquée
          ansible.builtin.command: /bin/false
      rescue:
        - name: Plan B
          ansible.builtin.debug:
            msg: "L'étape a échoué, on applique le plan B"
EOF`,
  init: ZERO,
  steps: [
    { say: "`register` enregistre le **résultat** d'une tâche dans une variable : `stdout` (sortie), `rc` (code de retour), `changed`, `failed`… On s'en sert pour décider ensuite.", cmd: "cat site.yml", max: 36, title: "Lire" },
    { say: "Exécutons : les valeurs enregistrées sont réutilisées dans les tâches suivantes.", cmd: "ansible-playbook site.yml", max: 36, title: "Exécuter" },
    { say: "Par défaut, une tâche en échec **arrête** le play sur cette machine. `failed_when` redéfinit ce qui compte comme échec ; `ignore_errors: true` continue malgré l'échec ; `changed_when: false` empêche une commande de lecture de se déclarer « changée ».", z: {} },
    { say: "`block` / `rescue` / `always` est le `try / catch / finally` d'Ansible : si une tâche du `block` échoue, les tâches du `rescue` s'exécutent, et `always` passe dans tous les cas. Ici, le `rescue` a pris le relais.", z: {} },
    { say: "**Piège** : un `ignore_errors` partout masque de vrais problèmes. Préfère un `failed_when` précis (quel code ou quelle sortie est acceptable) et un `rescue` qui fait quelque chose d'utile (annuler, notifier)." }
  ],
  recap: ["`register` stocke stdout, rc, changed, failed d'une tâche.", "`failed_when`, `changed_when`, `ignore_errors` ajustent le diagnostic.", "`block` / `rescue` / `always` : gérer les erreurs proprement."],
  quiz: [["Que fait `register` ?", ["Enregistre le résultat de la tâche dans une variable", "Enregistre le playbook", "Crée un compte", "Ajoute un fichier d'inventaire"], "On lit ensuite stdout, rc…"], ["À quoi sert `rescue` ?", ["Exécuter des tâches de secours après un échec du block", "Redémarrer la machine", "Ignorer les tâches", "Annuler le play"], "Équivalent d'un catch."]]
}
];
