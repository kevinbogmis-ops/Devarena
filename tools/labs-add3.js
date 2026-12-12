// Un lab par nouvelle leçon (ids 27 et suivants) des 8 modules à générateur.
// Usage : node tools/labs-add3.js   (idempotent : si la solution existe déjà dans la catégorie, le lab existant est rattaché)
const fs = require('fs');
const path = require('path');
const { compileLab, isAccepted } = require('../command-labs');
const ROOT = path.join(__dirname, '..');
const labsFile = path.join(ROOT, 'commands.json');
const coursesFile = path.join(ROOT, 'courses.json');
const labs = JSON.parse(fs.readFileSync(labsFile, 'utf8'));
const courses = JSON.parse(fs.readFileSync(coursesFile, 'utf8'));
const r = String.raw;
const D = 'Débutant', I = 'Intermédiaire', A = 'Avancé';

// [catégorie, niveau, leçon, mission, solution, motifs, indice, explication]
const N = [
  ['Linux', D, 'linux-27', "Remplace « test » par « prod » dans serveur.conf et affiche le résultat, sans modifier le fichier.", "sed 's/test/prod/' serveur.conf", [r`^sed s/test/prod/ serveur\.conf$`], "Un seul `s///` et le nom du fichier.", "`sed s/ancien/nouveau/` substitue sur le flux ; sans `-i`, le fichier n'est pas modifié."],
  ['Linux', D, 'linux-28', "Affiche uniquement la première colonne du fichier equipe.txt avec awk.", "awk '{print $1}' equipe.txt", [r`^awk \{print \$1\} equipe\.txt$`], "Le champ 1 s'écrit `$1`.", "awk découpe chaque ligne en champs séparés par des espaces."],
  ['Linux', D, 'linux-29', "Liste tous les fichiers dont le nom se termine par .txt grâce à un joker.", 'ls *.txt', [r`^ls \*\.txt$`], "L'étoile remplace n'importe quelle suite de caractères.", "Le shell développe `*.txt` avant de lancer `ls`."],
  ['Linux', I, 'linux-30', "Crée un lien symbolique raccourci.txt qui pointe vers original.txt.", 'ln -s original.txt raccourci.txt', [r`^ln -s original\.txt raccourci\.txt$`], "L'option `-s` signifie symbolique ; la cible vient en premier.", "Un lien symbolique est un fichier qui contient un chemin ; il casse si la cible est supprimée."],
  ['Linux', I, 'linux-31', "Cherche les fichiers .tmp et supprime-les avec xargs et rm -v (affichage de chaque suppression).", "find . -name '*.tmp' | xargs rm -v", [r`^find \. -name \*\.tmp \| xargs rm -v$`], "Un tube relie `find` à `xargs`.", "`xargs` transforme les lignes reçues en arguments de la commande."],
  ['Linux', A, 'linux-32', "Exécute le script sauvegarde.sh en mode trace pour voir chaque commande avant son exécution.", 'bash -x sauvegarde.sh', [r`^bash -x sauvegarde\.sh( docs)?$`], "L'option de trace de bash est `-x`.", "`bash -x` affiche chaque commande développée, précédée de `+`."],
  ['Linux', I, 'linux-33', "Compte le nombre de requêtes par code de statut HTTP (colonne 9 de access.log), du plus fréquent au moins fréquent.", "awk '{print $9}' access.log | sort | uniq -c | sort -rn", [r`^awk \{print \$9\} access\.log \| sort \| uniq -c \| sort -rn$`], "awk, sort, uniq -c puis un tri numérique inversé.", "`uniq -c` ne compte que les lignes voisines : il faut trier avant."],

  ['Terraform', I, 'terraform-27', "Applique la configuration en forçant le remplacement de la ressource local_file.config.", 'terraform apply -auto-approve -replace=local_file.config', [r`^terraform apply( -auto-approve)? -replace[ =]local_file\.config( -auto-approve)?( -var \S+)?$`], "L'option s'appelle `-replace` et prend l'adresse de la ressource.", "`-replace` détruit puis recrée une ressource précise, sans toucher aux autres."],
  ['Terraform', I, 'terraform-28', "Évalue dans la console Terraform l'expression coalesce(\"\", \"defaut\") en la passant par un tube.", 'echo \'coalesce("", "defaut")\' | terraform console', [r`^echo coalesce\(, defaut\) \| terraform console$`, r`^echo coalesce\(\s*,\s*defaut\s*\) \| terraform console$`], "On envoie l'expression par `echo` dans `terraform console`.", "`coalesce` renvoie le premier argument non vide."],
  ['Terraform', I, 'terraform-29', "Évalue merge(local.base, local.extra) dans la console Terraform.", "echo 'merge(local.base, local.extra)' | terraform console", [r`^echo merge\(local\.base, ?local\.extra\) \| terraform console$`], "La fonction qui fusionne des maps s'appelle `merge`.", "En cas de clé commune, la dernière map l'emporte."],
  ['Terraform', I, 'terraform-30', "Évalue format(\"%s-%03d\", \"web\", 7) dans la console Terraform.", 'echo \'format("%s-%03d", "web", 7)\' | terraform console', [r`^echo format\(%s-%03d, ?web, ?7\) \| terraform console$`], "`%03d` complète un nombre avec des zéros sur 3 chiffres.", "Le résultat est web-007."],
  ['Terraform', A, 'terraform-31', "Affiche les attributs enregistrés dans l'état pour la ressource local_file.a.", 'terraform state show local_file.a', [r`^terraform state show local_file\.a$`], "Sous-commande `state`, puis `show`.", "`state show` lit l'état sans interroger le monde réel."],
  ['Terraform', I, 'terraform-32', "Affiche les sorties du projet au format JSON.", 'terraform output -json', [r`^terraform output -json$`], "Une option `-json` sur `output`.", "Attention : `-json` affiche aussi les valeurs sensibles en clair."],

  ['Ansible', D, 'ansible-27', "Exécute le playbook site.yml.", 'ansible-playbook site.yml', [r`^ansible-playbook site\.yml$`], "Le nom de la commande commence par ansible-playbook.", "Rejouer un playbook idempotent n'apporte aucun changement."],
  ['Ansible', I, 'ansible-28', "Exécute site.yml en surchargeant la variable app_port avec la valeur 9090.", 'ansible-playbook site.yml -e app_port=9090', [r`^ansible-playbook site\.yml (-e|--extra-vars)[ =]app_port=9090$`, r`^ansible-playbook (-e|--extra-vars)[ =]app_port=9090 site\.yml$`], "Une variable en ligne de commande se donne avec `-e`.", "`-e` a la priorité la plus haute de toutes les sources de variables."],
  ['Ansible', I, 'ansible-29', "Exécute la commande « echo a | wc -w » avec le module command sur localhost.", "ansible localhost -m command -a 'echo a | wc -w'", [r`^ansible localhost -m command -a echo a \| wc -w$`], "Le module s'appelle `command` et se passe avec `-m`.", "`command` n'interprète pas le tube ; il faudrait `shell` pour cela."],
  ['Ansible', I, 'ansible-30', "Attends jusqu'à 2 secondes que le fichier /tmp/pret existe, avec le module wait_for sur localhost.", "ansible localhost -m wait_for -a 'path=/tmp/pret timeout=2'", [r`^ansible localhost -m wait_for -a path=/tmp/pret timeout=2$`], "Module `wait_for` avec les arguments path et timeout.", "wait_for attend un fichier, un port ou une chaîne."],
  ['Ansible', A, 'ansible-31', "Lis la variable d'environnement HOME avec le lookup env dans un message de debug sur localhost.", 'ansible localhost -m debug -a "msg={{ query(\'ansible.builtin.env\', \'HOME\') }}"', [r`^ansible localhost -m debug -a msg=\{\{ ?(query|lookup)\(ansible\.builtin\.env, ?HOME\) ?\}\}$`], "La fonction s'appelle `query` (ou `lookup`) et le plugin `ansible.builtin.env`.", "Les lookups s'exécutent sur le contrôleur, pas sur les machines gérées."],
  ['Ansible', A, 'ansible-32', "Liste les tâches du playbook site.yml (y compris celles des rôles) sans rien exécuter.", 'ansible-playbook site.yml --list-tasks', [r`^ansible-playbook site\.yml --list-tasks$`], "Une option `--list-…` de ansible-playbook.", "Les dépendances de rôles apparaissent avant les tâches du rôle."],

  ['Kubernetes', I, 'kubernetes-27', "Crée un Ingress nommé web de classe traefik qui envoie demo.local/* vers le service web sur le port 80.", 'kubectl create ingress web --class=traefik --rule="demo.local/*=web:80"', [r`^kubectl create ingress web --class[ =]traefik --rule[ =]demo\.local/\*=web:80$`, r`^kubectl create ingress web --rule[ =]demo\.local/\*=web:80 --class[ =]traefik$`], "Sous-commande `create ingress` avec `--class` et `--rule`.", "La règle s'écrit hôte/chemin=service:port."],
  ['Kubernetes', I, 'kubernetes-28', "Crée un autoscaler pour le déploiement web : cible 50 % de CPU, entre 1 et 4 pods.", 'kubectl autoscale deployment web --cpu=50% --min=1 --max=4', [r`^kubectl autoscale (deployment|deploy)[ /]web --(cpu|cpu-percent)[ =]50%? --min[ =]1 --max[ =]4$`, r`^kubectl autoscale (deployment|deploy)[ /]web --min[ =]1 --max[ =]4 --(cpu|cpu-percent)[ =]50%?$`], "La sous-commande s'appelle `autoscale`.", "L'HPA a besoin de `requests.cpu` et d'un serveur de métriques."],
  ['Kubernetes', I, 'kubernetes-29', "Affiche la consommation du quota nommé plafond dans le namespace courant.", 'kubectl describe quota plafond', [r`^kubectl describe (quota|resourcequota) plafond$`], "Utilise `describe` sur la ressource quota.", "La colonne Used compare la consommation au plafond Hard."],
  ['Kubernetes', I, 'kubernetes-30', "Affiche les 3 dernières lignes du conteneur suivi du pod cote.", 'kubectl logs cote -c suivi --tail=3', [r`^kubectl logs cote (-c|--container)[ =]suivi --tail[ =]3$`, r`^kubectl logs cote --tail[ =]3 (-c|--container)[ =]suivi$`], "`-c` choisit le conteneur ; `--tail` limite les lignes.", "Un pod à plusieurs conteneurs exige d'en nommer un."],
  ['Kubernetes', A, 'kubernetes-31', "Impose le profil Pod Security « restricted » au namespace demo (label enforce).", 'kubectl label namespace demo pod-security.kubernetes.io/enforce=restricted', [r`^kubectl label (namespace|ns) demo pod-security\.kubernetes\.io/enforce=restricted$`], "Le niveau se pose par un label du namespace.", "Les pods qui ne respectent pas le profil sont refusés à la création."],
  ['Kubernetes', I, 'kubernetes-32', "Ajoute le label disktype=ssd au nœud noeud1.", 'kubectl label node noeud1 disktype=ssd', [r`^kubectl label (node|nodes|no) noeud1 disktype=ssd$`], "On étiquette la ressource `node`.", "Un nodeSelector n'ordonnance que sur les nœuds portant ce label."],
  ['Kubernetes', D, 'kubernetes-33', "Change l'image du conteneur nginx du déploiement web en nginx:1.28.", 'kubectl set image deployment/web nginx=nginx:1.28', [r`^kubectl set image (deployment|deploy)[ /]web nginx=nginx:1\.28$`], "Sous-commande `set image`, au format conteneur=image.", "Cela déclenche un rolling update."],

  ['Réseau', I, 'reseau-27', "Affiche la route que le noyau utiliserait pour joindre 10.0.2.2 depuis l'espace de noms a.", 'ip -n a route get 10.0.2.2', [r`^ip (-n|-netns) a route get 10\.0\.2\.2$`], "`route get` suivi de l'adresse.", "Le noyau choisit la route la plus spécifique."],
  ['Réseau', D, 'reseau-28', "Résous le nom appli.test comme le ferait le système (fichier hosts compris).", 'getent hosts appli.test', [r`^getent hosts appli\.test$`], "Une commande qui interroge nsswitch.", "`getent` suit l'ordre défini dans /etc/nsswitch.conf, contrairement à `dig`."],
  ['Réseau', I, 'reseau-29', "Envoie un ping de 1400 octets de données vers 10.9.0.2 avec interdiction de fragmenter.", 'ping -c 1 -s 1400 -M do 10.9.0.2', [r`^ping (-c ?1 )?-s ?1400 -M do (-c ?1 )?10\.9\.0\.2$`], "`-s` fixe la taille ; `-M do` pose le drapeau DF.", "Taille + 28 octets d'en-têtes = MTU nécessaire."],
  ['Réseau', I, 'reseau-30', "Suis les redirections avec curl (silencieux) pour récupérer http://127.0.0.1:8080/ancien.", 'curl -sL http://127.0.0.1:8080/ancien', [r`^curl (-sL|-Ls|-s -L|-L -s) http://127\.0\.0\.1:8080/ancien$`], "L'option `-L` suit les redirections.", "Sans `-L`, curl s'arrête sur la réponse 301."],
  ['Réseau', D, 'reseau-31', "Teste l'état des ports 22, 80, 8080 et 9000 de 127.0.0.1 avec nmap.", 'nmap -p 22,80,8080,9000 127.0.0.1', [r`^nmap -p ?22,80,8080,9000 127\.0\.0\.1$`], "`-p` suivi de la liste de ports séparés par des virgules.", "États : open, closed, filtered."],
  ['Réseau', A, 'reseau-32', "Ajoute une règle nftables qui compte puis rejette (drop) les paquets TCP à destination du port 8080 dans la chaîne entree de la table inet filtre.", 'nft add rule inet filtre entree tcp dport 8080 counter drop', [r`^nft add rule inet filtre entree tcp dport 8080 counter drop$`], "nft add rule, puis table, chaîne et les critères.", "Le compteur permet de vérifier que la règle est atteinte."],
  ['Réseau', A, 'reseau-33', "Ajoute 100 ms de latence sur l'interface lo avec tc netem.", 'tc qdisc add dev lo root netem delay 100ms', [r`^tc qdisc add dev lo root netem delay 100ms$`], "tc qdisc add … root netem delay …", "netem agit sur le trafic sortant."],
  ['Réseau', A, 'reseau-34', "Crée un pont (bridge) nommé br0.", 'ip link add br0 type bridge', [r`^ip link add br0 type bridge$`], "Le type de l'interface est `bridge`.", "Un bridge Linux joue le rôle d'un switch."],

  ['AWS', I, 'aws-27', "Active le chiffrement par défaut AES256 sur le bucket donnees-securisees.", 'aws s3api put-bucket-encryption --bucket donnees-securisees --server-side-encryption-configuration \'{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}\'', [r`^aws s3api put-bucket-encryption --bucket donnees-securisees --server-side-encryption-configuration \S.*AES256.*$`], "Sous-commande `put-bucket-encryption` de s3api.", "SSE-S3 chiffre chaque nouvel objet sans action côté application."],
  ['AWS', I, 'aws-28', "Mets à jour l'attribut statut (valeur « expediee ») de la commande 1 d'alice dans la table commandes avec update-item.", 'aws dynamodb update-item --table-name commandes --key \'{"client":{"S":"alice"},"commande":{"N":"1"}}\' --update-expression \'SET statut = :s\' --expression-attribute-values \'{":s":{"S":"expediee"}}\'', [r`^aws dynamodb update-item --table-name commandes --key \S.*alice.* --update-expression SET statut = :s --expression-attribute-values \S.*expediee.*$`], "update-item avec --update-expression.", "update-item modifie un attribut sans réécrire l'élément."],
  ['AWS', I, 'aws-29', "Crée la file SQS nommée commandes-dlq (la future file de lettres mortes).", 'aws sqs create-queue --queue-name commandes-dlq', [r`^aws sqs create-queue --queue-name commandes-dlq( --query \S+)?( --output text)?$`], "create-queue avec --queue-name.", "La DLQ est une file comme les autres, désignée par la RedrivePolicy."],
  ['AWS', I, 'aws-30', "Publie la valeur 120 (unité Count) dans la métrique Requetes de l'espace de noms MonApp.", 'aws cloudwatch put-metric-data --namespace MonApp --metric-name Requetes --value 120 --unit Count', [r`^aws cloudwatch put-metric-data --namespace MonApp --metric-name Requetes --value 120( --unit Count)?$`], "put-metric-data avec namespace, metric-name et value.", "Les métriques personnalisées vivent dans l'espace de noms de ton choix."],
  ['AWS', A, 'aws-31', "Crée un groupe cible HTTP web sur le port 80 pour le VPC $VPC avec elbv2.", 'aws elbv2 create-target-group --name web --protocol HTTP --port 80 --vpc-id $VPC', [r`^aws elbv2 create-target-group --name web --protocol HTTP --port 80 --vpc-id \S+( --health-check-path /)?( --query \S+)?( --output text)?$`], "create-target-group de elbv2.", "Le groupe cible porte aussi la vérification de santé."],

  ['Cisco', I, 'cisco-27', "Applique l'ACL WEB-ONLY sur l'interface en entrée.", 'ip access-group WEB-ONLY in', [r`^ip access-group WEB-ONLY in$`], "ip access-group nom sens.", "Le sens (in/out) change complètement le filtrage."],
  ['Cisco', I, 'cisco-28', "Déclare l'adresse HSRP virtuelle 192.168.10.1 pour le groupe 1.", 'standby 1 ip 192.168.10.1', [r`^standby 1 ip 192\.168\.10\.1$`], "La commande commence par standby.", "Les postes utilisent l'adresse virtuelle comme passerelle."],
  ['Cisco', I, 'cisco-29', "Fais relayer les requêtes DHCP des clients vers le serveur 10.0.0.10.", 'ip helper-address 10.0.0.10', [r`^ip helper-address 10\.0\.0\.10$`], "Un helper sur l'interface côté clients.", "Le routeur convertit la diffusion en unicast vers le serveur."],
  ['Cisco', D, 'cisco-30', "Active BPDU Guard sur le port d'accès.", 'spanning-tree bpduguard enable', [r`^spanning-tree bpduguard enable$`], "La commande commence par spanning-tree.", "Un BPDU reçu met le port en err-disabled."],
  ['Cisco', D, 'cisco-31', "Désigne 10.0.0.5 comme serveur de temps NTP.", 'ntp server 10.0.0.5', [r`^ntp server 10\.0\.0\.5$`], "ntp server adresse.", "Sans heure commune, les journaux ne se recoupent pas."],
  ['Cisco', I, 'cisco-32', "Active le routage IPv6 sur le routeur.", 'ipv6 unicast-routing', [r`^ipv6 unicast-routing$`], "Une commande globale commençant par ipv6.", "Désactivé par défaut : sans lui, le routeur ne route pas l'IPv6."],

  ['Supabase', I, 'supabase-27', "Sélectionne les profils dont les préférences contiennent {\"theme\":\"sombre\"} avec l'opérateur @>.", 'psql -c "select nom from profils where preferences @> \'{\\"theme\\":\\"sombre\\"}\'"', [r`^psql -c select nom from profils where preferences @> \S+theme\S+sombre\S+( order by id)?$`], "L'opérateur de contenance s'écrit `@>`.", "Un index GIN accélère `@>`."],
  ['Supabase', I, 'supabase-28', "Crée un index GIN plein texte (langue french) sur la colonne corps de la table articles.", 'psql -c "create index articles_fts_idx on articles using gin (to_tsvector(\'french\', corps))"', [r`^psql -c create index \S+ on articles using gin \(to_tsvector\(french, ?corps\)\)$`], "create index … using gin (to_tsvector(...)).", "La langue doit être identique à la recherche."],
  ['Supabase', A, 'supabase-29', "Numérote les ventes de chaque vendeur par mois avec row_number() over (partition by vendeur order by mois).", 'psql -c "select vendeur, mois, row_number() over (partition by vendeur order by mois) as rang from ventes"', [r`^psql -c select \S.* row_number\(\) over \(partition by vendeur order by mois\).* from ventes.*$`], "row_number() over (partition by … order by …).", "Une fonction de fenêtre calcule sans regrouper les lignes."],
  ['Supabase', I, 'supabase-30', "Ouvre une transaction, retire 30 du solde d'alice puis valide, en un seul appel psql -c.", 'psql -c "begin; update comptes set solde = solde - 30 where nom = \'alice\'; commit;"', [r`^psql -c begin; update comptes set solde = solde - 30 where nom = \S*alice\S*; commit;?$`], "begin; … commit; dans une même chaîne.", "Une transaction est atomique : tout ou rien."],
  ['Supabase', I, 'supabase-31', "Crée un type énuméré statut avec les valeurs brouillon, publie, archive.", 'psql -c "create type statut as enum (\'brouillon\', \'publie\', \'archive\')"', [r`^psql -c create type statut as enum \(\S*brouillon\S*, ?\S*publie\S*, ?\S*archive\S*\)$`], "create type … as enum (…).", "Une valeur hors liste est refusée par la base."],
];

const LINKS = {};

let created = 0;
for (const row of N) {
  const [category, difficulty, lesson, mission, solution, patterns, hint, explanation] = row;
  let lab = labs.find(l => l.category === category && l.solution === solution);
  if (!lab) {
    lab = { id: Math.max(...labs.map(l => l.id)) + 1, category, difficulty, mission, solution, patterns, ...(category === 'Cisco' ? { ignoreCase: true } : {}), hint, explanation };
    const c = compileLab(lab);
    if (!isAccepted(c, solution)) throw new Error('solution refusée par ses propres motifs : ' + solution);
    labs.push(lab);
    created++;
  }
  const m = courses.modules.find(x => x.lessons.some(l => l.id === lesson));
  if (!m) throw new Error('leçon introuvable : ' + lesson);
  const l = m.lessons.find(x => x.id === lesson);
  l.labs = [...new Set([...(l.labs || []), lab.id])];
}
for (const [lesson, ids] of Object.entries(LINKS)) {
  const m = courses.modules.find(x => x.lessons.some(l => l.id === lesson));
  const l = m.lessons.find(x => x.id === lesson);
  l.labs = [...new Set([...(l.labs || []), ...ids])];
}
fs.writeFileSync(labsFile, JSON.stringify(labs, null, 2) + '\n');
fs.writeFileSync(coursesFile, JSON.stringify(courses, null, 2) + '\n');
const missing = courses.modules.flatMap(m => m.lessons.filter(l => !(l.labs || []).length).map(l => l.id));
console.log('labs :', labs.length, '| créés :', created, '| leçons sans lab :', missing.length, missing.join(' '));
