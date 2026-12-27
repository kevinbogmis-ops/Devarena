// Ansible, leçons 14 à 26.
const ZERO = { inv: ["web1", "web2", "db1"], play: [], hosts: [] };
module.exports = [
{
  t: "group_vars et host_vars", goal: "Ranger les variables par groupe et par machine plutôt que dans les playbooks.",
  setup: `mkdir -p group_vars host_vars
printf 'http_port: 8080\\nenv: "production"\\n' > group_vars/web.yml
printf 'http_port: 9090\\n' > host_vars/web2.yml
cat > site.yml <<'EOF'
---
- hosts: web
  gather_facts: false
  tasks:
    - name: Afficher la configuration de la machine
      ansible.builtin.debug:
        msg: "{{ inventory_hostname }} : port {{ http_port }}, env {{ env }}"
EOF`,
  init: ZERO,
  steps: [
    { say: "Mettre toutes les valeurs dans le playbook ne tient pas dès qu'on a plusieurs groupes. Ansible lit automatiquement deux dossiers à côté de l'inventaire : `group_vars/<groupe>.yml` (valeurs d'un groupe) et `host_vars/<machine>.yml` (valeurs d'une machine).", cmd: "tree", title: "La structure" },
    { say: "Le groupe `web` fixe le port 8080 pour toutes ses machines.", cmd: "cat group_vars/web.yml", title: "Valeurs du groupe" },
    { say: "`web2` a une exception : son fichier de machine fixe le port 9090. **La machine l'emporte sur le groupe** (le plus précis gagne).", cmd: "cat host_vars/web2.yml", title: "Exception de machine" },
    { say: "Le même playbook donne des résultats différents selon la machine.", cmd: "ansible-playbook site.yml", max: 16, title: "Résultat" },
    { say: "`ansible-inventory --host web2` montre toutes les variables fusionnées pour une machine : l'outil de référence pour comprendre d'où vient une valeur.", cmd: "ansible-inventory --host web2", title: "Variables fusionnées" },
    { say: "**Piège** : un secret ne se range pas dans `group_vars` en clair. On le chiffre avec Ansible Vault (leçon 17). Et le groupe spécial `all` (`group_vars/all.yml`) s'applique partout : à utiliser pour les valeurs réellement communes." }
  ],
  recap: ["`group_vars/<groupe>.yml` et `host_vars/<machine>.yml` sont chargés automatiquement.", "La machine l'emporte sur le groupe.", "`ansible-inventory --host` montre les variables fusionnées."],
  quiz: [["Qui l'emporte entre host_vars et group_vars ?", ["host_vars (le plus précis)", "group_vars", "Aucun, c'est aléatoire", "Le premier fichier lu"], "Le plus précis gagne."], ["Où ranger un mot de passe ?", ["Chiffré avec Vault", "En clair dans group_vars/all.yml", "Dans le playbook", "Dans le nom du groupe"], "Un secret en clair finit dans Git."]]
},
{
  t: "Les rôles", goal: "Empaqueter des tâches réutilisables dans un rôle et l'appeler depuis un playbook.",
  setup: `ansible-galaxy role init roles/web > /dev/null 2>&1
cat > roles/web/tasks/main.yml <<'EOF'
---
- name: Créer le dossier du site
  ansible.builtin.file:
    path: "{{ site_dir }}"
    state: directory
    mode: "0755"

- name: Déposer la page d'accueil
  ansible.builtin.copy:
    content: "<h1>{{ site_titre }}</h1>\\n"
    dest: "{{ site_dir }}/index.html"
EOF
cat > roles/web/defaults/main.yml <<'EOF'
---
site_dir: /tmp/site
site_titre: "Site par défaut"
EOF
cat > site.yml <<'EOF'
---
- hosts: web
  roles:
    - role: web
      vars:
        site_titre: "Ma boutique"
EOF`,
  init: ZERO,
  steps: [
    { say: "Un **rôle** regroupe tâches, valeurs par défaut, modèles et handlers dans une structure **standard**. On le réutilise dans plusieurs playbooks, voire on le partage (Ansible Galaxy). `ansible-galaxy role init` crée le squelette. Voici ce qu'il contient.", cmd: "tree roles", max: 22, title: "La structure" },
    { say: "`tasks/main.yml` est le point d'entrée du rôle : une liste de tâches, sans en-tête de play.", cmd: "cat roles/web/tasks/main.yml", title: "Les tâches" },
    { say: "`defaults/main.yml` donne les valeurs par défaut, **les plus faciles à surcharger** : c'est l'interface du rôle.", cmd: "cat roles/web/defaults/main.yml", title: "Les valeurs par défaut" },
    { say: "Le playbook devient minuscule : il appelle le rôle et ne surcharge que ce qui change.", cmd: "cat site.yml", title: "Appeler le rôle" },
    { say: "On l'exécute : chaque tâche du rôle est préfixée de son nom.", cmd: "ansible-playbook site.yml", max: 18, z: { hosts: ["web1 : /tmp/site/index.html", "web2 : /tmp/site/index.html"] }, title: "Exécuter" },
    { say: "**Piège** : un rôle ne doit pas dépendre d'un playbook précis. Mets les réglages dans `defaults/` (documentés), garde `vars/` pour les constantes internes, et préfixe les variables du rôle par son nom pour éviter les collisions." }
  ],
  recap: ["Un rôle = structure standard : `tasks/`, `defaults/`, `templates/`, `handlers/`, `files/`.", "`ansible-galaxy role init` crée le squelette.", "`defaults/main.yml` est l'interface de réglages du rôle."],
  quiz: [["Où mettre les valeurs surchargeables d'un rôle ?", ["defaults/main.yml", "vars/main.yml", "tasks/main.yml", "meta/main.yml"], "defaults a la priorité la plus faible : facile à surcharger."], ["Que contient tasks/main.yml ?", ["Les tâches du rôle", "L'inventaire", "Les mots de passe", "Les fichiers statiques"], "C'est son point d'entrée."]]
},
{
  t: "Tags et limitation de l'exécution", goal: "Ne rejouer qu'une partie d'un playbook ou qu'une partie des machines.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: all
  gather_facts: false
  tasks:
    - name: Préparer le système
      ansible.builtin.debug:
        msg: "préparation"
      tags: [base]

    - name: Déployer l'application
      ansible.builtin.debug:
        msg: "déploiement"
      tags: [deploiement, app]

    - name: Vérifier le service
      ansible.builtin.debug:
        msg: "vérification"
      tags: [verification]
EOF`,
  init: ZERO,
  steps: [
    { say: "Un playbook long se rejoue rarement en entier. Les **tags** étiquettent des tâches, et on choisit à l'exécution lesquelles lancer. `--list-tags` montre les étiquettes disponibles.", cmd: "ansible-playbook site.yml --list-tags", title: "Lister" },
    { say: "`--tags` n'exécute que les tâches qui portent l'étiquette.", cmd: "ansible-playbook site.yml --tags deploiement --limit web1", max: 14, title: "--tags" },
    { say: "`--skip-tags` fait l'inverse : tout **sauf** certaines étiquettes.", cmd: "ansible-playbook site.yml --skip-tags base --limit web1", max: 16, title: "--skip-tags" },
    { say: "`--limit` restreint les **machines** : très utile pour tester un changement sur une seule machine avant de généraliser.", cmd: "ansible-playbook site.yml --limit db1 --tags verification", max: 14, title: "--limit" },
    { say: "`--list-tasks` et `--list-hosts` montrent ce qui serait exécuté, sans rien lancer.", cmd: "ansible-playbook site.yml --list-tasks --limit web1", max: 12, title: "Prévisualiser" },
    { say: "**Piège** : une tâche sans étiquette n'est pas exécutée avec `--tags x` (seules les étiquetées le sont), mais elle l'est avec `--skip-tags x`. Les étiquettes spéciales `always` et `never` changent ce comportement." }
  ],
  recap: ["`tags: [nom]` étiquette ; `--tags`, `--skip-tags`, `--list-tags` filtrent.", "`--limit machine_ou_groupe` restreint les machines.", "`--list-tasks` montre sans exécuter."],
  quiz: [["Quelle option restreint aux machines web1 ?", ["--limit web1", "--tags web1", "--only web1", "--host web1"], "--limit agit sur les machines, --tags sur les tâches."], ["Que fait --skip-tags base ?", ["Exécute tout sauf les tâches étiquetées base", "N'exécute que base", "Supprime base", "Liste base"], "C'est l'exclusion."]]
},
{
  t: "Ansible Vault : chiffrer les secrets", goal: "Chiffrer un fichier de secrets et l'utiliser dans un playbook.",
  setup: `echo "motdepasse-du-coffre" > .vault_pass
chmod 600 .vault_pass
cat > secrets.yml <<'EOF'
---
db_password: "S3cr3t-tr3s-l0ng"
api_token: "abc123xyz"
EOF
cat > site.yml <<'EOF'
---
- hosts: localhost
  vars_files:
    - secrets.yml
  tasks:
    - name: Utiliser le secret sans l'afficher
      ansible.builtin.debug:
        msg: "Mot de passe de {{ db_password | length }} caractères"
EOF`,
  init: ZERO,
  steps: [
    { say: "Un fichier de secrets en clair finit tôt ou tard dans Git. **Ansible Vault** le chiffre (AES-256) : le fichier chiffré se commite, la clé non. Voici d'abord le fichier en clair.", cmd: "cat secrets.yml", title: "En clair" },
    { say: "`ansible-vault encrypt` chiffre le fichier **en place**. La clé vient ici d'un fichier de mot de passe (jamais commité) ; sans l'option, Ansible demande le mot de passe au clavier.", cmd: "ansible-vault encrypt secrets.yml --vault-password-file .vault_pass", max: 4, title: "Chiffrer" },
    { say: "Le contenu n'est plus lisible : un en-tête `$ANSIBLE_VAULT` puis des chiffres hexadécimaux.", cmd: "head -n 3 secrets.yml", title: "Chiffré" },
    { say: "`ansible-vault view` déchiffre pour lecture, `edit` ouvre l'éditeur sur la version déchiffrée, `rekey` change la clé.", cmd: "ansible-vault view secrets.yml --vault-password-file .vault_pass", title: "Lire" },
    { say: "Pour exécuter un playbook qui utilise le fichier, on donne la clé avec `--vault-password-file` (ou `--ask-vault-pass`). Le playbook ne montre jamais le secret.", cmd: "ansible-playbook site.yml --vault-password-file .vault_pass", max: 12, title: "Utiliser" },
    { say: "**Piège** : `.vault_pass` ne se commite jamais (`.gitignore`). Et masque les valeurs avec `no_log: true` sur les tâches qui les manipulent, sinon elles apparaissent dans les journaux d'exécution." }
  ],
  recap: ["`ansible-vault encrypt|view|edit|rekey` gèrent les fichiers chiffrés.", "Fournir la clé : `--vault-password-file` ou `--ask-vault-pass`.", "`no_log: true` évite de fuiter les secrets dans les journaux."],
  quiz: [["Que commite-t-on dans Git ?", ["Le fichier chiffré, pas la clé", "La clé seulement", "Les deux", "Aucun des deux"], "La clé doit rester en dehors du dépôt."], ["Quelle option masque une tâche dans les journaux ?", ["no_log: true", "quiet: true", "hide: true", "vault: true"], "Évite l'affichage des valeurs sensibles."]]
},
{
  t: "Paquets, utilisateurs et fichiers", goal: "Gérer paquets et comptes avec les modules adaptés, avec élévation de droits.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  become: true
  tasks:
    - name: Installer des outils
      ansible.builtin.apt:
        name:
          - cowsay
          - tree
        state: present
        update_cache: true
        cache_valid_time: 3600

    - name: Créer le groupe equipe
      ansible.builtin.group:
        name: equipe
        state: present

    - name: Créer l'utilisateur alice
      ansible.builtin.user:
        name: alice
        groups: equipe
        shell: /bin/bash
        state: present
EOF`,
  init: ZERO,
  steps: [
    { say: "`ansible.builtin.apt` gère les paquets Debian/Ubuntu (`dnf`, `package` pour d'autres systèmes). `state: present` = installé, `absent` = retiré, `latest` = à jour. Une liste dans `name` installe plusieurs paquets en une opération. `become: true` élève les droits (sudo).", cmd: "cat site.yml", max: 30, title: "Lire" },
    { say: "Premier passage : les paquets sont installés, le groupe et l'utilisateur créés.", cmd: "ansible-playbook site.yml", max: 28, z: { hosts: ["paquets : cowsay, tree", "groupe : equipe", "utilisateur : alice"] }, title: "Appliquer" },
    { say: "Second passage : rien à faire, tout est `ok`. C'est ce qui rend un playbook de configuration fiable.", cmd: "ansible-playbook site.yml", max: 28, title: "Rejouer" },
    { say: "On vérifie le compte créé.", cmd: "id alice", title: "Vérifier" },
    { say: "Le module `user` accepte aussi `state: absent` (et `remove: true` pour supprimer le dossier personnel). On ajoute un utilisateur aux groupes avec `groups` et `append: true` pour ne pas retirer ses autres groupes.", z: {} },
    { say: "**Piège** : `command: apt-get install ...` marche, mais il n'est pas idempotent et ne dit pas ce qu'il a changé. Les modules `apt`, `user`, `group` le sont : utilise-les. Et ne laisse pas un compte nominatif dans un rôle générique." }
  ],
  recap: ["`apt`, `package`, `user`, `group` sont idempotents et lisibles.", "`become: true` élève les droits.", "`name:` accepte une liste de paquets."],
  quiz: [["Pourquoi préférer apt à command: apt-get ?", ["Idempotent et informatif", "Plus rapide à écrire", "Obligatoire", "Il chiffre les paquets"], "Le module sait ce qui a réellement changé."], ["Que fait become: true ?", ["Élève les droits (sudo)", "Chiffre", "Crée un utilisateur", "Change le shell"], "Les tâches s'exécutent en administrateur."]]
},
{
  t: "Vérifier un playbook avant de l'exécuter", goal: "Contrôler la syntaxe, lister les tâches et poser des assertions.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: web
  gather_facts: false
  tasks:
    - name: Créer le répertoire
      ansible.builtin.file:
        path: /tmp/verif
        state: directory

    - name: Vérifier que le répertoire existe
      ansible.builtin.stat:
        path: /tmp/verif
      register: dossier

    - name: Contrôler l'état attendu
      ansible.builtin.assert:
        that:
          - dossier.stat.exists
          - dossier.stat.isdir
        success_msg: "Le répertoire est bien là"
        fail_msg: "Le répertoire est manquant"
      when: not ansible_check_mode
EOF`,
  init: ZERO,
  steps: [
    { say: "Avant d'exécuter, trois filets de sécurité. D'abord `--syntax-check` : le YAML et la structure sont-ils valides ?", cmd: "ansible-playbook site.yml --syntax-check", title: "Syntaxe" },
    { say: "Ensuite `--list-tasks` : quelles tâches s'exécuteraient, sur quelles machines ?", cmd: "ansible-playbook site.yml --list-tasks", title: "Lister" },
    { say: "Puis `--check` : une simulation, rien n'est modifié. Les tâches qui testent un état que la simulation n'a pas créé (notre `assert`) sont protégées par `when: not ansible_check_mode`, sinon elles échoueraient à tort.", cmd: "ansible-playbook site.yml --check", max: 22, title: "Simuler" },
    { say: "Le module `assert` pose des **vérifications explicites** dans le playbook lui-même : l'exécution s'arrête avec ton message si une condition est fausse. C'est un test d'état.", cmd: "ansible-playbook site.yml --limit web1", max: 22, title: "Exécuter avec assertions" },
    { say: "Pour du contrôle de qualité plus poussé (bonnes pratiques, erreurs courantes), l'outil `ansible-lint` analyse les playbooks et les rôles : il s'installe à part et s'intègre à la CI.", z: {} },
    { say: "**Piège** : `--syntax-check` ne détecte pas une variable non définie ou un module mal paramétré. Seule une exécution (ou un test avec Molecule) le révèle : teste sur une machine jetable avant la production." }
  ],
  recap: ["`--syntax-check`, `--list-tasks`, `--check` : trois filets avant exécution.", "`assert` vérifie l'état attendu pendant l'exécution.", "`ansible-lint` pour la qualité ; tester sur machine jetable."],
  quiz: [["Que contrôle --syntax-check ?", ["La validité du YAML et de la structure", "Les droits sur les machines", "Les variables non définies", "La connexion SSH"], "Il n'exécute rien."], ["À quoi sert le module assert ?", ["Vérifier des conditions et arrêter si fausses", "Afficher du texte", "Installer des paquets", "Créer un rôle"], "Un test intégré au playbook."]]
},
{
  t: "Inventaire YAML et vérification de l'inventaire", goal: "Écrire un inventaire au format YAML et l'inspecter.",
  setup: `cat > hotes.yml <<'EOF'
all:
  children:
    web:
      hosts:
        web1:
          ansible_host: 10.0.0.11
        web2:
          ansible_host: 10.0.0.12
      vars:
        http_port: 8080
    db:
      hosts:
        db1:
          ansible_host: 10.0.0.21
          db_engine: postgres
    production:
      children:
        web:
        db:
EOF`,
  init: ZERO,
  steps: [
    { say: "L'inventaire peut s'écrire en **YAML** : plus verbeux que l'INI, mais plus clair pour des structures profondes et des variables complexes. Tout part d'un groupe `all` ; `children` imbrique des groupes, `hosts` liste les machines, `vars` fixe des variables de groupe.", cmd: "cat hotes.yml", max: 24, title: "Lire" },
    { say: "`-i` choisit l'inventaire à utiliser. `--graph` montre l'arbre des groupes.", cmd: "ansible-inventory -i hotes.yml --graph", title: "L'arbre" },
    { say: "`--graph --vars` ajoute les variables sous chaque nœud.", cmd: "ansible-inventory -i hotes.yml --graph --vars", max: 20, title: "Avec les variables" },
    { say: "On cible un groupe défini dans l'inventaire YAML comme n'importe quel autre.", cmd: "ansible -i hotes.yml production --list-hosts", title: "Cibler un groupe" },
    { say: "Pour un parc qui change (cloud, conteneurs), l'inventaire n'est pas écrit à la main : des **plugins d'inventaire dynamiques** interrogent l'API du fournisseur (AWS, Azure, Docker…) et fabriquent la liste à chaque exécution.", z: {} },
    { say: "**Piège** : plusieurs inventaires peuvent se cumuler (`-i a -i b` ou un dossier). Une machine déclarée deux fois fusionne ses variables : vérifie le résultat avec `ansible-inventory --host`." }
  ],
  recap: ["Inventaire YAML : `all` → `children` → `hosts` / `vars`.", "`-i` choisit l'inventaire ; `--graph [--vars]` l'inspecte.", "Les plugins dynamiques génèrent l'inventaire depuis une API."],
  quiz: [["Quelle option choisit l'inventaire ?", ["-i", "-e", "-m", "-l"], "-i pour inventory."], ["Quand préférer un inventaire dynamique ?", ["Quand le parc change souvent (cloud)", "Quand il y a 3 machines fixes", "Jamais", "Pour les secrets"], "Il se génère depuis l'API."]]
},
{
  t: "Déploiements progressifs : serial, run_once, delegate_to", goal: "Mettre à jour les machines par vagues et exécuter une action en un seul endroit.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: web
  serial: 1
  gather_facts: false
  tasks:
    - name: Retirer la machine du répartiteur
      ansible.builtin.debug:
        msg: "{{ inventory_hostname }} retirée du pool"
      delegate_to: localhost

    - name: Mettre à jour l'application
      ansible.builtin.debug:
        msg: "mise à jour de {{ inventory_hostname }}"

    - name: Remettre dans le pool
      ansible.builtin.debug:
        msg: "{{ inventory_hostname }} de retour"
      delegate_to: localhost

- hosts: web
  gather_facts: false
  tasks:
    - name: Notifier l'équipe une seule fois
      ansible.builtin.debug:
        msg: "Déploiement terminé sur {{ ansible_play_hosts | length }} machines"
      run_once: true
EOF`,
  init: ZERO,
  steps: [
    { say: "Mettre à jour toutes les machines **en même temps** coupe le service. `serial: 1` traite les machines **une par une** (ou par lots : `serial: 2`, `serial: \"30%\"`). Si une vague échoue, les suivantes ne démarrent pas.", cmd: "cat site.yml", max: 36, title: "Lire" },
    { say: "À l'exécution, le play est répété pour chaque vague : web1 passe entièrement avant web2.", cmd: "ansible-playbook site.yml", max: 36, title: "Par vagues" },
    { say: "`delegate_to: localhost` exécute la tâche **depuis le nœud de contrôle** (ou un autre hôte) tout en gardant le contexte de la machine ciblée : typique pour interroger un répartiteur de charge.", z: {} },
    { say: "`run_once: true` n'exécute la tâche qu'**une fois** pour tout le groupe : idéal pour une notification ou une migration de base de données.", z: {} },
    { say: "**Piège** : `serial` ne combine pas bien avec des tâches qui ont besoin de voir toutes les machines à la fois. Pour tolérer des échecs partiels, ajoute `max_fail_percentage`, et teste toujours le déroulé sur un petit lot avant la production." }
  ],
  recap: ["`serial` : par vagues ; une vague en échec arrête la suite.", "`delegate_to` exécute la tâche ailleurs.", "`run_once` : une seule fois pour tout le groupe."],
  quiz: [["Que fait `serial: 1` ?", ["Traite les machines une par une", "Exécute les tâches en série sur une machine", "Limite à une tâche", "Désactive les facts"], "Chaque vague contient une machine."], ["À quoi sert run_once ?", ["Exécuter la tâche une seule fois pour tout le groupe", "Exécuter le play une fois par jour", "Supprimer la tâche", "Rejouer en cas d'échec"], "Utile pour les notifications."]]
},
{
  t: "Collections et Ansible Galaxy", goal: "Installer des modules supplémentaires sous forme de collections.",
  setup: `cat > requirements.yml <<'EOF'
---
collections:
  - name: ansible.posix
EOF`,
  sub: [[/^[|\/\\-]+(?=[A-Za-z])/, ''], [/^[|\/\\-]{4,}$/, '']],
  init: ZERO,
  steps: [
    { say: "Depuis Ansible 2.10, les modules sont distribués en **collections** : `ansible.builtin` est inclus dans `ansible-core`, le reste (Docker, AWS, réseau…) s'installe à part depuis **Ansible Galaxy**. Le nom complet d'un module (**FQCN**) est `espace.collection.module`.", z: {} },
    { say: "Un fichier `requirements.yml` liste les collections dont le projet a besoin : on le commite, ce qui rend l'environnement reproductible.", cmd: "cat requirements.yml", title: "Déclarer" },
    { say: "`ansible-galaxy collection install` télécharge et installe. On peut aussi donner un nom directement : `ansible-galaxy collection install ansible.posix`.", cmd: "ansible-galaxy collection install -r requirements.yml", max: 10, title: "Installer" },
    { say: "`ansible-galaxy collection list` montre ce qui est disponible.", cmd: "ansible-galaxy collection list", max: 8, title: "Lister" },
    { say: "On lit la documentation d'un module de la collection, comme pour un module intégré.", cmd: "ansible-doc ansible.posix.firewalld | head -n 6", m: "^ansible-doc ansible\\.posix\\.firewalld( \\| head -n 6)?$", title: "Documentation" },
    { say: "**Piège** : fige les **versions** des collections dans `requirements.yml` (`version: \">=1.5.0,<2.0.0\"`), sinon une mise à jour peut changer le comportement d'un playbook. Et n'installe que des collections de sources de confiance." }
  ],
  recap: ["Collections = modules distribués à part ; nom complet `espace.collection.module`.", "`requirements.yml` + `ansible-galaxy collection install -r`.", "Figer les versions pour rester reproductible."],
  quiz: [["Que contient ansible.builtin ?", ["Les modules de base inclus dans ansible-core", "Les modules AWS", "Les rôles Galaxy", "Les inventaires"], "copy, file, command, debug…"], ["Pourquoi figer les versions ?", ["Pour qu'une mise à jour ne change pas le comportement", "Pour accélérer l'installation", "Pour réduire la taille", "C'est obligatoire"], "La reproductibilité."]]
},
{
  t: "ansible.cfg et configuration", goal: "Régler le comportement d'Ansible et savoir d'où vient chaque réglage.",
  init: ZERO,
  steps: [
    { say: "Ansible lit sa configuration dans cet ordre : variable d'environnement `ANSIBLE_CONFIG`, puis `./ansible.cfg` (le dossier du projet), puis `~/.ansible.cfg`, puis `/etc/ansible/ansible.cfg`. **Le fichier du projet** est le plus pratique : on le commite avec le code.", cmd: "cat ansible.cfg", title: "Le fichier du projet" },
    { say: "`ansible-config dump --only-changed` liste uniquement les réglages qui diffèrent des valeurs par défaut, et **d'où ils viennent**.", cmd: "ansible-config dump --only-changed", max: 8, title: "Ce qui est changé" },
    { say: "Chaque réglage a aussi une variable d'environnement (`ANSIBLE_FORKS`, `ANSIBLE_HOST_KEY_CHECKING`…). Elle l'emporte sur le fichier : pratique pour un essai ponctuel.", cmd: "ANSIBLE_FORKS=20 ansible-config dump --only-changed | grep FORKS", m: "^ANSIBLE_FORKS=\\d+ ansible-config dump --only-changed( \\| grep FORKS)?$", title: "Variable d'environnement" },
    { say: "Réglages courants : `inventory` (chemin par défaut), `forks` (machines en parallèle, 5 par défaut), `remote_user`, `host_key_checking`, `roles_path`, `stdout_callback` (format de sortie), `timeout`.", z: {} },
    { say: "**Piège** : désactiver `host_key_checking` simplifie les essais mais supprime une protection contre l'usurpation de machine : ne le fais que pour des environnements jetables. Et augmenter `forks` accélère, mais charge le nœud de contrôle." }
  ],
  recap: ["Priorité : `ANSIBLE_CONFIG`, `./ansible.cfg`, `~/.ansible.cfg`, `/etc/ansible/ansible.cfg`.", "`ansible-config dump --only-changed` montre les réglages modifiés.", "Une variable d'environnement `ANSIBLE_*` l'emporte sur le fichier."],
  quiz: [["Quel ansible.cfg est le plus pratique ?", ["Celui du dossier du projet", "Celui de /etc", "Celui du home", "Aucun"], "Il se versionne avec le code."], ["Que contrôle `forks` ?", ["Le nombre de machines traitées en parallèle", "Le nombre de playbooks", "Le nombre de rôles", "La taille des logs"], "5 par défaut."]]
},
{
  t: "become : exécuter avec d'autres droits", goal: "Élever les privilèges de façon ciblée.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: localhost
  gather_facts: false
  tasks:
    - name: Qui suis-je par défaut ?
      ansible.builtin.command: id -un
      register: normal
      changed_when: false

    - name: Qui suis-je avec become ?
      ansible.builtin.command: id -un
      become: true
      register: eleve
      changed_when: false

    - name: Comparer
      ansible.builtin.debug:
        msg: "Sans become : {{ normal.stdout }} — avec become : {{ eleve.stdout }}"
EOF`,
  init: ZERO,
  steps: [
    { say: "Ansible se connecte avec un compte ordinaire. Pour installer un paquet ou modifier `/etc`, il faut les droits d'administrateur : `become` (sudo par défaut) élève les privilèges **le temps d'une tâche, d'un play, ou d'un playbook**.", cmd: "cat site.yml", max: 24, title: "Lire" },
    { say: "Deux commandes identiques, deux utilisateurs différents selon `become`.", cmd: "ansible-playbook site.yml", max: 18, title: "Comparer" },
    { say: "On peut choisir un autre utilisateur cible avec `become_user: postgres`, une autre méthode avec `become_method` (`sudo`, `su`, `doas`), et demander le mot de passe sudo avec `--ask-become-pass` (`-K`).", z: {} },
    { say: "En ligne de commande, `--become` (`-b`) active l'élévation pour tout le playbook.", cmd: "ansible localhost -m command -a \"id -un\" --become", m: "^ansible localhost -m command -a ['\"]id -un['\"] (--become|-b)$", max: 6, title: "Ad hoc avec become" },
    { say: "**Piège** : n'élève que ce qui en a besoin. Un play entier en `become: true` fait créer des fichiers appartenant à root dans le dossier de ton utilisateur, ce qui provoque des erreurs de droits aux exécutions suivantes." }
  ],
  recap: ["`become: true` élève les droits (sudo) pour une tâche, un play ou un playbook.", "`become_user`, `become_method`, `-K` précisent comment.", "Élever uniquement ce qui en a besoin."],
  quiz: [["Que fait `become_user: postgres` ?", ["Exécute la tâche en tant que postgres", "Crée l'utilisateur postgres", "Connecte en SSH comme postgres", "Supprime postgres"], "Il choisit le compte cible de l'élévation."], ["Pourquoi limiter become ?", ["Éviter des fichiers appartenant à root partout", "C'est plus lent", "C'est obsolète", "Il coûte des licences"], "Les droits mal répartis causent des erreurs."]]
},
{
  t: "import_tasks et include_tasks", goal: "Découper un playbook en fichiers de tâches réutilisables.",
  setup: `mkdir -p taches
cat > taches/base.yml <<'EOF'
---
- name: Dossier de travail
  ansible.builtin.file:
    path: /tmp/{{ appli }}
    state: directory

- name: Fichier de version
  ansible.builtin.copy:
    content: "{{ appli }} 1.0\\n"
    dest: /tmp/{{ appli }}/VERSION
EOF
cat > site.yml <<'EOF'
---
- hosts: localhost
  gather_facts: false
  vars:
    applis: [alpha, beta]
  tasks:
    - name: Préparation commune (statique)
      ansible.builtin.import_tasks: taches/base.yml
      vars:
        appli: commun

    - name: Une préparation par application (dynamique)
      ansible.builtin.include_tasks: taches/base.yml
      vars:
        appli: "{{ item }}"
      loop: "{{ applis }}"
EOF`,
  init: ZERO,
  steps: [
    { say: "Un fichier de tâches ne contient qu'une liste de tâches. On l'inclut depuis un playbook de deux façons : `import_tasks` (**statique**, résolu au chargement) et `include_tasks` (**dynamique**, résolu pendant l'exécution, donc utilisable dans une boucle).", cmd: "cat site.yml", max: 24, title: "Lire" },
    { say: "`--list-tasks` montre la différence : les tâches importées sont **visibles** dès le départ ; les incluses sont seulement un nom, leur contenu n'est connu qu'à l'exécution.", cmd: "ansible-playbook site.yml --list-tasks", max: 14, title: "Statique et dynamique" },
    { say: "À l'exécution, le fichier est rejoué pour chaque élément de la boucle, avec sa propre valeur de `appli`.", cmd: "ansible-playbook site.yml", max: 26, title: "Exécuter" },
    { say: "Règle pratique : `import_*` quand le contenu est **fixe**, `include_*` quand il dépend d'une **variable ou d'une boucle**. Les tags et conditions se comportent différemment entre les deux : retiens que `import` les applique à chaque tâche importée, `include` seulement à l'inclusion.", z: {} },
    { say: "**Piège** : on ne peut pas `--tags` sur le contenu d'un `include_tasks` (il n'existe pas avant l'exécution). Si tu dépends des tags, utilise `import_tasks`." }
  ],
  recap: ["`import_tasks` = statique ; `include_tasks` = dynamique (boucles, variables).", "`--list-tasks` n'affiche pas le contenu d'un include.", "Les tags s'appliquent aux tâches importées, pas à celles d'un include."],
  quiz: [["Quel mot-clé permet de boucler sur un fichier de tâches ?", ["include_tasks", "import_tasks", "load_tasks", "run_tasks"], "Seul le dynamique accepte loop."], ["Quand préférer import_tasks ?", ["Quand le contenu est fixe et que les tags comptent", "Quand il y a une boucle", "Toujours", "Jamais"], "Il est résolu au chargement."]]
},
{
  t: "Ansible en CI et bonnes pratiques", goal: "Automatiser les contrôles et lire les codes de retour.",
  setup: `cat > site.yml <<'EOF'
---
- hosts: web
  gather_facts: false
  tasks:
    - name: Déposer la version
      ansible.builtin.copy:
        content: "1.0\\n"
        dest: /tmp/version.txt
EOF
cat > casse.yml <<'EOF'
---
- hosts: localhost
  gather_facts: false
  tasks:
    - name: Une tâche qui échoue
      ansible.builtin.command: /bin/false
EOF`,
  init: ZERO,
  steps: [
    { say: "Une chaîne CI enchaîne des commandes non interactives et lit leurs **codes de retour**. Première barrière : la syntaxe.", cmd: "ansible-playbook site.yml --syntax-check; echo \"code : $?\"", m: "^ansible-playbook site\\.yml --syntax-check; echo \"code : \\$\\?\"$", max: 4, title: "Syntaxe" },
    { say: "Un playbook en échec renvoie un code **différent de zéro** (2 quand une tâche échoue) : le pipeline s'arrête.", cmd: "ansible-playbook casse.yml > /dev/null; echo \"code : $?\"", m: "^ansible-playbook casse\\.yml > /dev/null; echo \"code : \\$\\?\"$", title: "Échec" },
    { say: "Pour contrôler l'**idempotence**, on exécute deux fois et on exige `changed=0` à la seconde. C'est un test classique de qualité d'un playbook.", cmd: "ansible-playbook site.yml > /dev/null; ansible-playbook site.yml | grep -E \"changed=\"", m: "^ansible-playbook site\\.yml > /dev/null; ansible-playbook site\\.yml \\| grep -E \"changed=\"$", max: 6, title: "Idempotence" },
    { say: "Bonnes pratiques à retenir : noms de tâches explicites, FQCN, un module plutôt qu'un `command`, rôles réutilisables avec des `defaults/` documentés, secrets dans Vault, versions de collections figées, `ansible-lint` en CI, tests sur machines jetables.", z: {} },
    { say: "**Piège** : `--check` en CI rassure mais ne remplace pas un vrai déploiement de test. Sépare les environnements (inventaires distincts) et ne lance la production qu'après validation, avec des approbations humaines si le risque le justifie." }
  ],
  recap: ["Codes de retour : 0 succès, 2 tâche en échec : la CI s'arrête.", "Test d'idempotence : deuxième exécution avec `changed=0`.", "FQCN, modules plutôt que command, Vault, versions figées, `ansible-lint`."],
  quiz: [["Que doit afficher la 2e exécution d'un playbook idempotent ?", ["changed=0", "failed=1", "unreachable=1", "skipped=0"], "Plus rien à modifier."], ["Quel code signale une tâche en échec ?", ["2", "0", "200", "-1"], "Un code non nul arrête le pipeline."]]
}
];
