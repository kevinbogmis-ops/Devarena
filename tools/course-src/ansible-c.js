// Ansible, leçons 27 à 32 (approfondissement).
const ZERO = { inv: ["web1", "web2", "db1"], play: [], hosts: [] };
module.exports = [
{
  t: "Gérer le contenu d'un fichier : lineinfile et blockinfile", goal: "Modifier une ligne ou un bloc d'un fichier existant, sans le réécrire entièrement.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  gather_facts: false
  tasks:
    - name: Créer le dossier
      ansible.builtin.file:
        path: /tmp/appconf
        state: directory
        mode: "0755"

    - name: Fixer le mode
      ansible.builtin.lineinfile:
        path: /tmp/appconf/app.conf
        regexp: "^mode="
        line: "mode=prod"
        create: true

    - name: Gérer un bloc de réglages
      ansible.builtin.blockinfile:
        path: /tmp/appconf/app.conf
        block: |
          timeout=30
          retries=3
EOF
rm -rf /tmp/appconf`,
  init: ZERO,
  steps: [
    { say: "`copy` écrase un fichier entier ; mais souvent il suffit de changer **une ligne** ou **un bloc** dans un fichier géré par d'autres. `lineinfile` s'assure qu'une ligne est présente (en remplaçant celle qui correspond au `regexp`), `blockinfile` gère un bloc délimité par des marqueurs.", cmd: "cat site.yml", title: "Lire" },
    { say: "Premier passage : le dossier, la ligne et le bloc sont créés. Trois tâches, trois `changed`.", cmd: "ansible-playbook site.yml | grep -E 'TASK|changed|ok:'", m: "^ansible-playbook site\\.yml( \\| grep .+)?$", z: { play: ["site.yml"], hosts: ["/tmp/appconf/app.conf"] }, title: "Appliquer" },
    { say: "Voici le fichier. `blockinfile` entoure son bloc de **marqueurs** `BEGIN/END ANSIBLE MANAGED BLOCK` : ce sont eux qui lui permettent de retrouver et de mettre à jour son bloc au passage suivant.", cmd: "cat /tmp/appconf/app.conf", title: "Le résultat" },
    { say: "Second passage : rien n'a changé, donc tout est `ok`. C'est l'**idempotence**, y compris sur le contenu d'un fichier.", cmd: "ansible-playbook site.yml | grep -A1 RECAP", m: "^ansible-playbook site\\.yml( \\| grep -A ?1 RECAP)?$", title: "Rejouer" },
    { say: "Quelqu'un modifie la ligne à la main (simulé ici). Le prochain passage détecte l'écart grâce au `regexp` et **remet** la ligne conforme.", hidden: "sed -i 's/mode=prod/mode=test/' /tmp/appconf/app.conf", z: { hosts: ["/tmp/appconf/app.conf (mode=test, modifié à la main)"] } },
    { say: "`lineinfile` a retrouvé la ligne `mode=` et l'a corrigée : une seule tâche `changed`.", cmd: "ansible-playbook site.yml | grep -E 'changed:|ok:'", m: "^ansible-playbook site\\.yml( \\| grep .+)?$", title: "Convergence" },
    { say: "**Piège** : sans `regexp`, `lineinfile` ajoute la ligne si elle n'est pas **exactement** présente, et peut empiler des doublons quand la valeur change. Donne toujours un `regexp` qui reconnaît l'ancienne version de la ligne." }
  ],
  recap: ["`lineinfile` garantit une ligne (le `regexp` repère celle à remplacer) ; `blockinfile` garantit un bloc entre marqueurs.", "Les deux sont idempotents : un second passage ne change rien.", "Sans `regexp`, une ligne modifiée est ajoutée en doublon."],
  quiz: [["À quoi sert le `regexp` de `lineinfile` ?", ["À retrouver la ligne à remplacer", "À filtrer les hôtes", "À chiffrer la ligne", "À trier le fichier"], "Sans lui, Ansible ne sait pas quelle ligne remplacer et en ajoute une."], ["Que sont les marqueurs de `blockinfile` ?", ["Des commentaires qui délimitent le bloc géré", "Des étiquettes de tâches", "Des variables d'environnement", "Des sauvegardes"], "Ils permettent de retrouver et mettre à jour le bloc."], ["Quel module pour réécrire entièrement un fichier ?", ["copy ou template", "lineinfile", "blockinfile", "stat"], "`lineinfile` et `blockinfile` ne modifient qu'une partie."]]
},
{
  t: "Filtres Jinja2 : transformer les données", goal: "Joindre, filtrer et convertir des valeurs avec les filtres de Jinja2.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  gather_facts: false
  vars:
    utilisateurs: [alice, bob, claire]
    prix: "20"
  tasks:
    - name: Joindre une liste
      ansible.builtin.debug:
        msg: "{{ utilisateurs | join(', ') }}"

    - name: Valeur par défaut
      ansible.builtin.debug:
        msg: "Port : {{ app_port | default(8080) }}"

    - name: Majuscules
      ansible.builtin.debug:
        msg: "{{ utilisateurs | map('upper') | join(' ') }}"

    - name: Convertir et calculer
      ansible.builtin.debug:
        msg: "{{ prix | int * 2 }}"

    - name: Sélectionner
      ansible.builtin.debug:
        msg: "{{ utilisateurs | select('match', '^[ab]') | join(' ') }}"
EOF`,
  init: ZERO,
  steps: [
    { say: "Un **filtre** transforme une valeur : on l'applique avec `|` dans une expression `{{ … }}`, et on peut en enchaîner plusieurs. Ansible ajoute ses filtres à ceux de Jinja2. Voici cinq usages courants.", cmd: "cat site.yml", max: 40, title: "Lire" },
    { say: "On exécute le playbook et on ne garde que les lignes `msg` : une ligne par filtre.", cmd: "ansible-playbook site.yml | grep msg", m: "^ansible-playbook site\\.yml( \\| grep .+)?$", title: "Voir les résultats" },
    { say: "`join(', ')` assemble une liste en texte. `default(8080)` fournit une valeur **quand la variable n'est pas définie** : sans lui, une variable absente fait échouer la tâche.", cmd: "ansible-playbook site.yml -e app_port=9090 | grep msg", m: "^ansible-playbook site\\.yml -e app_port=9090( \\| grep .+)?$", title: "default avec une variable fournie" },
    { say: "`map('upper')` applique un filtre à **chaque élément** ; `list` convertit le résultat en liste. `select('match', motif)` ne garde que les éléments qui correspondent à l'expression régulière.", cmd: "ansible localhost -m debug -a \"msg={{ ['a', 'b', 'c'] | map('upper') | list }}\"", m: "^ansible localhost -m debug -a .msg=\\{\\{ .+ \\}\\}.$", title: "map en ligne de commande" },
    { say: "Une variable lue depuis la ligne de commande ou un fichier est souvent un **texte** : `int` la convertit avant tout calcul. Sans cela, `\"20\" * 2` donnerait `\"2020\"` (le texte répété deux fois).", cmd: "ansible localhost -m debug -a \"msg={{ '20' * 2 }}\"", m: "^ansible localhost -m debug -a .msg=\\{\\{ .+ \\}\\}.$", title: "Le piège du texte" },
    { say: "**Piège** : un filtre qui reçoit le mauvais type (`join` sur un texte, `int` sur « abc ») échoue ou renvoie 0. Quand une expression se complique, calcule-la dans une variable intermédiaire avec `set_fact` ou `vars` pour la rendre lisible." }
  ],
  recap: ["`{{ valeur | filtre }}` transforme ; les filtres s'enchaînent.", "`default(x)` couvre une variable non définie ; `int`, `string`, `list` convertissent.", "`join`, `map`, `select` travaillent sur les listes."],
  quiz: [["Quel filtre donne une valeur de repli ?", ["default", "fallback", "else", "or"], "`{{ app_port | default(8080) }}` évite l'échec d'une variable non définie."], ["Pourquoi `int` avant un calcul sur « 20 » ?", ["Une variable est souvent un texte", "Pour accélérer le calcul", "Pour chiffrer la valeur", "Ansible l'exige toujours"], "Sans conversion, `\"20\" * 2` répète le texte."], ["Que fait `map('upper') | list` sur une liste ?", ["Met chaque élément en majuscules", "Trie la liste", "Joint les éléments", "Supprime les doublons"], "`map` applique le filtre à chaque élément."]]
},
{
  t: "command, shell et script : exécuter des commandes proprement", goal: "Choisir entre command, shell et script, et rendre une commande idempotente.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  gather_facts: false
  tasks:
    - name: Compter des mots avec un tube
      ansible.builtin.shell: "echo un deux trois | wc -w"
      register: nb
      changed_when: false

    - name: Afficher le résultat
      ansible.builtin.debug:
        msg: "{{ nb.stdout }} mots"

    - name: Créer un marqueur une seule fois
      ansible.builtin.command:
        cmd: touch /tmp/marqueur
        creates: /tmp/marqueur

    - name: Commande sans protection
      ansible.builtin.command: echo bonjour
EOF
rm -f /tmp/marqueur`,
  init: ZERO,
  steps: [
    { say: "Quand aucun module ne convient, trois modules lancent une commande. `command` l'exécute **directement** (sûr, mais sans tube ni redirection). `shell` passe par un shell (tubes, `&&`, variables). `script` envoie un script local et l'exécute sur la machine.", cmd: "cat site.yml", max: 30, title: "Lire" },
    { say: "Preuve de la différence : `command` ne comprend pas le tube, il passe `|` et `wc` comme de simples arguments à `echo`.", cmd: "ansible localhost -m command -a 'echo a | wc -w'", m: "^ansible localhost -m command -a .echo a \\| wc -w.$", title: "command ignore le tube" },
    { say: "Premier passage du playbook : le marqueur est créé, la tâche `shell` est `ok` (grâce à `changed_when: false`), mais la dernière tâche sans protection est signalée `changed`.", cmd: "ansible-playbook site.yml | grep -E 'TASK|changed:|ok:|skipping'", m: "^ansible-playbook site\\.yml( \\| grep .+)?$", title: "Premier passage" },
    { say: "Second passage : `creates:` dit « si ce fichier existe, ne rien faire ». La commande n'est pas relancée et la tâche répond `ok` : elle est devenue idempotente. La dernière tâche reste `changed` à chaque fois, car Ansible ne peut pas deviner si `echo` a modifié quelque chose.", cmd: "ansible-playbook site.yml | grep -E 'TASK|changed:|ok:|skipping'", m: "^ansible-playbook site\\.yml( \\| grep .+)?$", title: "Second passage" },
    { say: "Pour une commande **de lecture**, ajoute `changed_when: false` (rien n'est modifié) ; pour juger autrement, `changed_when: \"'créé' in resultat.stdout\"` ou `failed_when:` sur le code de retour ou la sortie.", cmd: "ansible-playbook site.yml | grep -A1 RECAP", m: "^ansible-playbook site\\.yml( \\| grep .+)?$", title: "Le bilan" },
    { say: "**Piège** : `shell` avec des variables non contrôlées expose à l'injection de commandes. Préfère toujours un **module dédié** (`file`, `user`, `package`…), puis `command`, et n'utilise `shell` que si tu as besoin d'un tube ou d'une redirection." }
  ],
  recap: ["`command` : direct, sans shell ; `shell` : avec tubes et redirections ; `script` : un script local.", "`creates:` / `removes:` rendent une commande idempotente.", "`changed_when: false` pour une lecture ; `failed_when` pour juger de l'échec."],
  quiz: [["Quel module accepte un tube `|` ?", ["shell", "command", "copy", "file"], "`command` ne passe pas par un shell."], ["À quoi sert `creates:` ?", ["Sauter la commande si le fichier existe déjà", "Créer un fichier vide", "Créer un utilisateur", "Chiffrer la sortie"], "Elle rend la commande idempotente."], ["Pourquoi éviter `shell` quand un module existe ?", ["Un module est idempotent et plus sûr", "shell est plus lent à écrire", "shell n'existe plus", "shell ne marche qu'en root"], "Un module sait détecter l'état courant ; une commande brute non."]]
},
{
  t: "Attendre et réessayer : until, retries, wait_for, async", goal: "Gérer une opération lente ou instable sans échouer au premier essai.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  gather_facts: false
  tasks:
    - name: Lancer une opération lente en arrière-plan
      ansible.builtin.command: sh -c "sleep 2; touch /tmp/pret"
      async: 10
      poll: 0

    - name: Attendre que le fichier apparaisse
      ansible.builtin.wait_for:
        path: /tmp/pret
        timeout: 10

    - name: Réessayer jusqu'au troisième essai
      ansible.builtin.shell: "n=$(cat /tmp/essai 2>/dev/null || echo 0); n=$((n+1)); echo $n > /tmp/essai; echo $n"
      register: essai
      until: essai.stdout == "3"
      retries: 5
      delay: 1
      changed_when: false
EOF
rm -f /tmp/pret /tmp/essai`,
  init: ZERO,
  steps: [
    { say: "Dans la vraie vie, un service met du temps à démarrer ou un réseau flanche. Trois outils : `async`/`poll` (lancer sans bloquer), `wait_for` (attendre une condition) et `until`/`retries` (réessayer une tâche).", cmd: "cat site.yml", max: 30, title: "Lire" },
    { say: "`async: 10` autorise l'opération à durer 10 s ; `poll: 0` signifie « lance-la et passe à la suite sans attendre ». La tâche suivante, `wait_for`, bloque jusqu'à l'apparition du fichier (ou jusqu'au `timeout`).", cmd: "ansible-playbook site.yml | grep -E 'TASK|changed:|ok:|FAILED'", m: "^ansible-playbook site\\.yml( \\| grep .+)?$", z: { play: ["site.yml"], hosts: ["/tmp/pret", "/tmp/essai"] }, title: "Exécuter" },
    { say: "Observe les lignes `FAILED - RETRYING` : la tâche `until` a échoué aux deux premiers essais (le compteur valait 1, puis 2), attendu 1 seconde entre chacun (`delay`), puis réussi au troisième. Un échec temporaire est absorbé.", cmd: "cat /tmp/essai", title: "Le compteur" },
    { say: "Ici, le fichier existe déjà : la réponse est immédiate. `wait_for` sait aussi attendre un **port** (`port: 8080`) ou une chaîne dans un fichier (`search_regex`). C'est la bonne façon d'attendre qu'un service soit prêt, plutôt que `pause: seconds: 30` à l'aveugle.", cmd: "ansible localhost -m wait_for -a 'path=/tmp/pret timeout=2'", m: "^ansible localhost -m wait_for -a .(path=/tmp/pret|port=\\d+) timeout=\\d+.$", title: "Attendre un port" },
    { say: "**Piège** : un `until` sans `retries` raisonnable boucle 3 fois par défaut ; un délai trop court sur un service lent fait échouer à tort. Et `async` + `poll: 0` ne vérifie **jamais** que l'opération a réussi : suis-la avec `async_status` si le résultat compte." }
  ],
  recap: ["`until` + `retries` + `delay` réessayent une tâche ; la condition porte sur le résultat enregistré.", "`wait_for` attend un fichier, un port ou un texte (avec `timeout`).", "`async` + `poll: 0` lance sans attendre ; `async_status` vérifie plus tard."],
  quiz: [["Comment attendre qu'un port soit ouvert ?", ["wait_for avec port", "pause", "sleep dans shell", "stat"], "`wait_for` surveille un port, un fichier ou une chaîne."], ["Que signifie `poll: 0` ?", ["Lancer en arrière-plan sans attendre", "Vérifier toutes les secondes", "Ne rien exécuter", "Répéter 0 fois"], "La tâche démarre et le playbook continue immédiatement."], ["Que fait `retries: 5` avec `until` ?", ["Jusqu'à 5 essais supplémentaires", "5 hôtes en parallèle", "5 secondes d'attente", "5 niveaux de log"], "Après chaque échec de la condition, la tâche est rejouée."]]
},
{
  t: "Les lookups : lire des données sur la machine de contrôle", goal: "Récupérer le contenu d'un fichier, d'une variable d'environnement ou d'un .ini au moment de l'exécution.",
  setup: `printf 'Bonjour depuis le fichier\\n' > message.txt
printf '[web]\\nport = 8443\\n' > app.ini
cat > site.yml <<'EOF'
---
- hosts: localhost
  gather_facts: false
  vars:
    contenu: "{{ lookup('ansible.builtin.file', 'message.txt') }}"
  tasks:
    - name: Lire un fichier
      ansible.builtin.debug:
        msg: "{{ contenu }}"

    - name: Lire une variable d'environnement
      ansible.builtin.debug:
        msg: "HOME = {{ lookup('ansible.builtin.env', 'HOME') }}"

    - name: Lire un réglage dans un .ini
      ansible.builtin.debug:
        msg: "port = {{ lookup('ansible.builtin.ini', 'port section=web file=app.ini') }}"

    - name: Exécuter une commande locale
      ansible.builtin.debug:
        msg: "{{ lookup('ansible.builtin.pipe', 'echo calculé localement') }}"
EOF`,
  init: ZERO,
  steps: [
    { say: "Un **lookup** va chercher une donnée **au moment de l'évaluation**, à l'extérieur du playbook : un fichier, une variable d'environnement, un secret, une commande. On l'écrit `lookup('plugin', 'argument')`.", cmd: "cat site.yml", max: 30, title: "Lire" },
    { say: "On exécute et on garde les lignes `msg`.", cmd: "ansible-playbook site.yml | grep msg", m: "^ansible-playbook site\\.yml( \\| grep .+)?$", title: "Résultats" },
    { say: "Point essentiel : **un lookup s'exécute sur la machine de contrôle**, pas sur les machines gérées. Pour lire un fichier d'un serveur distant, on utilise plutôt `slurp` ou `command`. Pour `file`, le chemin est relatif au dossier du playbook.", cmd: "cat message.txt", title: "Le fichier lu par le lookup" },
    { say: "Les lookups sont disponibles aussi en ligne de commande, pratique pour tester. `query` (ou `lookup(..., wantlist=True)`) renvoie toujours une **liste**, utile avec `loop`.", cmd: "ansible localhost -m debug -a \"msg={{ query('ansible.builtin.env', 'HOME') }}\"", m: "^ansible localhost -m debug -a .msg=\\{\\{ query\\(.+\\) \\}\\}.$", title: "query renvoie une liste" },
    { say: "**Piège** : un lookup qui renvoie une donnée secrète (fichier de mot de passe, coffre) la place dans les journaux si la tâche n'a pas `no_log: true`. Et `pipe` exécute une commande sur le contrôleur : ne lui passe jamais de texte venant d'un utilisateur." }
  ],
  recap: ["`lookup('plugin', 'arg')` lit une donnée externe ; `query` renvoie une liste.", "Plugins courants : `file`, `env`, `ini`, `pipe`, `password`, `url`.", "Un lookup s'exécute sur la **machine de contrôle**."],
  quiz: [["Où s'exécute un lookup ?", ["Sur la machine de contrôle", "Sur chaque machine gérée", "Sur le serveur de fichiers", "Dans le conteneur cible"], "Il est évalué par Ansible lui-même, avant d'envoyer des tâches."], ["Quelle différence entre `lookup` et `query` ?", ["query renvoie toujours une liste", "query est plus rapide", "lookup renvoie une liste", "Aucune"], "Avec `loop`, une liste est plus simple à traiter."], ["Comment éviter qu'un secret lu apparaisse dans les journaux ?", ["no_log: true sur la tâche", "Utiliser debug", "Utiliser pipe", "Le mettre en majuscules"], "`no_log` masque les arguments et résultats de la tâche."]]
},
{
  t: "Rôles : dépendances, paramètres et priorité", goal: "Faire dépendre un rôle d'un autre et le paramétrer depuis le playbook.",
  setup: `mkdir -p roles/commun/tasks roles/web/tasks roles/web/defaults roles/web/meta
cat > roles/commun/tasks/main.yml <<'EOF'
---
- name: Préparation commune
  ansible.builtin.debug:
    msg: "Paquets de base et utilisateur de service prêts"
EOF
cat > roles/web/meta/main.yml <<'EOF'
---
dependencies:
  - role: commun
EOF
cat > roles/web/defaults/main.yml <<'EOF'
---
app_port: 80
EOF
cat > roles/web/tasks/main.yml <<'EOF'
---
- name: Configurer le serveur web
  ansible.builtin.debug:
    msg: "Le serveur web écoute sur le port {{ app_port }}"
EOF
cat > site.yml <<'EOF'
---
- hosts: localhost
  gather_facts: false
  roles:
    - role: web
      vars:
        app_port: 9000
EOF`,
  init: ZERO,
  steps: [
    { say: "Un rôle peut **dépendre** d'autres rôles, déclarés dans `meta/main.yml`. Ici, `web` dépend de `commun` : quand on appelle `web`, Ansible exécute **d'abord** `commun`. Voici l'arborescence.", cmd: "tree roles", title: "La structure" },
    { say: "Le fichier `meta/main.yml` liste les dépendances. C'est ainsi qu'un rôle « serveur web » réclame automatiquement la préparation commune sans que le playbook ait à y penser.", cmd: "cat roles/web/meta/main.yml", title: "La dépendance" },
    { say: "Le playbook n'appelle que `web` et lui donne `app_port: 9000`. On liste les tâches **sans les exécuter** : celles de `commun` arrivent en premier, préfixées du nom de leur rôle.", cmd: "ansible-playbook site.yml --list-tasks", m: "^ansible-playbook site\\.yml --list-tasks$", title: "Voir l'ordre" },
    { say: "À l'exécution, le message du rôle `web` utilise `9000` : la valeur fournie par le playbook l'emporte sur le `defaults/main.yml` du rôle (qui vaut 80).", cmd: "ansible-playbook site.yml | grep -E 'TASK|msg'", m: "^ansible-playbook site\\.yml( \\| grep .+)?$", title: "Exécuter" },
    { say: "Les `defaults` sont la **priorité la plus basse** : tout les écrase, y compris `-e` en ligne de commande, qui est la plus haute de toutes. Essayons.", cmd: "ansible-playbook site.yml -e app_port=7000 | grep -E 'msg'", m: "^ansible-playbook site\\.yml -e app_port=7000( \\| grep .+)?$", title: "-e l'emporte" },
    { say: "**Piège** : mets dans `defaults/` les valeurs qu'on **veut** pouvoir surcharger, et dans `vars/` (priorité haute) ce qui ne doit pas bouger. Et garde les dépendances peu nombreuses : une chaîne de rôles dépendants devient vite difficile à raisonner." }
  ],
  recap: ["`meta/main.yml` déclare les dépendances : elles s'exécutent avant le rôle.", "Les variables passées dans `roles:` (ou `-e`) surchargent les `defaults` du rôle.", "`defaults/` = valeurs surchargeables ; `vars/` = valeurs imposées."],
  quiz: [["Où déclarer qu'un rôle dépend d'un autre ?", ["meta/main.yml", "tasks/main.yml", "defaults/main.yml", "ansible.cfg"], "La clé `dependencies` de `meta/main.yml` liste les rôles requis."], ["Quelle source de variables a la priorité la plus basse ?", ["Les defaults du rôle", "-e en ligne de commande", "Les vars du play", "Les facts"], "C'est la raison d'être de `defaults/` : être surchargé."], ["Dans quel ordre s'exécutent un rôle et sa dépendance ?", ["La dépendance, puis le rôle", "Le rôle, puis la dépendance", "En parallèle", "Au hasard"], "Les dépendances sont jouées avant le rôle qui les réclame."]]
}
];
