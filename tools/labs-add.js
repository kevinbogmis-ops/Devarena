// Ajoute des labs « tape la commande » à commands.json (ids à la suite) et les rattache aux leçons de courses.json.
// Usage : node tools/labs-add.js   (idempotent : ne rajoute pas un lab dont la solution existe déjà dans la même catégorie)
const fs = require('fs');
const path = require('path');
const { compileLab, isAccepted } = require('../command-labs');
const ROOT = path.join(__dirname, '..');
const labsFile = path.join(ROOT, 'commands.json');
const coursesFile = path.join(ROOT, 'courses.json');
const labs = JSON.parse(fs.readFileSync(labsFile, 'utf8'));
const courses = JSON.parse(fs.readFileSync(coursesFile, 'utf8'));

const D = 'Débutant', I = 'Intermédiaire', A = 'Avancé';
// [catégorie, niveau, leçon, mission, solution, motifs, indice, explication, options]
const N = [
  // Linux
  ['Linux', D, 'linux-4', "Crée d'un coup le dossier projets/app/src, parents compris.", 'mkdir -p projets/app/src', ['^mkdir (-p|--parents) projets/app/src$'], "Une option crée aussi les dossiers intermédiaires.", "`mkdir -p` crée toute l'arborescence et ne se plaint pas si elle existe déjà."],
  ['Linux', D, 'linux-5', 'Copie le dossier site (avec tout son contenu) vers site.bak.', 'cp -r site site.bak', ['^cp (-r|-R|-a|--recursive) site site\\.bak$'], "Un dossier se copie avec une option « récursive ».", "`cp` refuse un dossier sans `-r` : l'option copie aussi tout ce qu'il contient."],
  ['Linux', I, 'linux-10', 'Compte le nombre d\'entrées de /etc en enchaînant ls et wc.', 'ls /etc | wc -l', ['^ls /etc ?\\| ?wc -l$'], "Le tube `|` envoie la sortie de la première commande à la seconde.", "`wc -l` compte les lignes ; chaque entrée de `ls` occupe une ligne quand la sortie va dans un tube."],
  ['Linux', I, 'linux-13', 'Donne à secret.txt les droits 640 (lecture/écriture pour le propriétaire, lecture pour le groupe, rien pour les autres).', 'chmod 640 secret.txt', ['^chmod 640 secret\\.txt$', '^chmod u=rw,g=r,o= secret\\.txt$'], "Trois chiffres : propriétaire, groupe, autres ; lecture = 4, écriture = 2, exécution = 1.", "6 = 4+2 (lecture + écriture), 4 = lecture, 0 = rien : `640`."],
  ['Linux', I, 'linux-14', 'Donne la propriété de rapport.txt à l\'utilisateur alice et au groupe devs.', 'chown alice:devs rapport.txt', ['^chown alice:devs rapport\\.txt$', '^chown alice\\.devs rapport\\.txt$'], "Le format est utilisateur:groupe.", "`chown utilisateur:groupe fichier` change les deux d'un coup (il faut les droits root)."],
  ['Linux', I, 'linux-24', 'Crée l\'archive compressée sauvegarde.tar.gz du dossier docs.', 'tar -czf sauvegarde.tar.gz docs', ['^tar -?(czf|zcf|cvzf|czvf|zcvf) sauvegarde\\.tar\\.gz docs$'], "c = créer, z = gzip, f = nom du fichier.", "Après `-f` vient le nom de l'archive, puis ce qu'on y met."],
  ['Linux', A, 'linux-18', 'Demande poliment au processus 1234 de s\'arrêter (signal TERM).', 'kill 1234', ['^kill( -15| -TERM| -SIGTERM| -s TERM)? 1234$'], "C'est le signal par défaut de `kill`.", "`kill` envoie TERM par défaut : le programme peut se terminer proprement, contrairement à `kill -9`."],
  ['Linux', D, 'linux-23', 'Affiche l\'espace disque de chaque système de fichiers en unités lisibles (Go, Mo).', 'df -h', ['^df (-h|-H|--human-readable)$'], "`h` comme « human readable ».", "`df -h` affiche tailles et utilisation avec des unités lisibles."],
  // Terraform
  ['Terraform', D, 'terraform-3', 'Vérifie que la configuration du dossier est syntaxiquement correcte, sans rien créer.', 'terraform validate', ['^terraform validate$'], "Un verbe qui contrôle sans appliquer.", "`validate` détecte les erreurs de syntaxe et de références, sans toucher à l'infrastructure."],
  ['Terraform', D, 'terraform-9', "Affiche la valeur de la sortie nommée endpoint.", 'terraform output endpoint', ['^terraform output endpoint$'], "La sous-commande se nomme comme les blocs `output`.", "`terraform output nom` lit une sortie dans l'état ; `-raw` enlève les guillemets pour un script."],
  ['Terraform', I, 'terraform-7', 'Applique la configuration en donnant la variable env = prod sur la ligne de commande.', 'terraform apply -var env=prod', ['^terraform apply -var[ =]env=prod$'], "L'option `-var` prend `nom=valeur`.", "`-var` a priorité sur `terraform.tfvars` et les variables d'environnement `TF_VAR_`."],
  ['Terraform', I, 'terraform-19', 'Crée un workspace nommé staging.', 'terraform workspace new staging', ['^terraform workspace new staging$'], "Le sous-groupe de commandes s'appelle `workspace`.", "`workspace new` crée un nouvel état séparé et s'y place immédiatement."],
  ['Terraform', I, 'terraform-4', 'Détruis toute l\'infrastructure gérée sans confirmation interactive.', 'terraform destroy -auto-approve', ['^terraform destroy -auto-approve$'], "La même option que pour `apply`.", "`destroy` supprime tout ce que l'état connaît ; `-auto-approve` supprime la question : à réserver aux environnements jetables."],
  ['Terraform', A, 'terraform-23', 'Enregistre le plan dans un fichier nommé plan.tfplan.', 'terraform plan -out=plan.tfplan', ['^terraform plan -out[ =]plan\\.tfplan$'], "Une option `-out` désigne le fichier.", "Un plan enregistré s'applique ensuite tel quel (`terraform apply plan.tfplan`), sans surprise entre relecture et exécution."],
  ['Terraform', A, 'terraform-6', 'Mets à jour les providers vers les dernières versions autorisées par les contraintes.', 'terraform init -upgrade', ['^terraform init -upgrade$'], "L'option se nomme comme l'action voulue.", "`init -upgrade` choisit les versions les plus récentes permises et met à jour `.terraform.lock.hcl`."],
  // Ansible
  ['Ansible', D, 'ansible-3', 'Teste la connexion à toutes les machines du groupe web avec le module ping.', 'ansible web -m ping', ['^ansible web -m ping$'], "Le module s'appelle `ping` et s'indique avec `-m`.", "Le module `ping` d'Ansible vérifie la connexion et Python, pas le réseau comme `ping`."],
  ['Ansible', D, 'ansible-4', 'Exécute le playbook site.yml.', 'ansible-playbook site.yml', ['^ansible-playbook site\\.yml$'], "La commande des playbooks n'est pas `ansible`.", "`ansible-playbook` joue les tâches d'un playbook sur les machines de l'inventaire."],
  ['Ansible', I, 'ansible-5', 'Simule le playbook site.yml en affichant aussi les différences de fichiers.', 'ansible-playbook site.yml --check --diff', ['^ansible-playbook site\\.yml (--check --diff|--diff --check|-C -D|-D -C)$', '^ansible-playbook (--check --diff|--diff --check) site\\.yml$'], "Deux options se combinent : simuler et comparer.", "`--check` simule, `--diff` montre le contenu avant/après : le duo de sécurité avant un déploiement."],
  ['Ansible', I, 'ansible-6', 'Affiche la documentation du module ansible.builtin.copy.', 'ansible-doc ansible.builtin.copy', ['^ansible-doc (ansible\\.builtin\\.)?copy$'], "Un outil dédié à la documentation des modules.", "`ansible-doc` lit la documentation installée avec les modules, hors ligne."],
  ['Ansible', I, 'ansible-15', 'Crée le squelette d\'un rôle nommé nginx.', 'ansible-galaxy role init nginx', ['^ansible-galaxy (role )?init nginx$'], "L'outil de partage de rôles s'appelle Galaxy.", "`init` crée l'arborescence standard (`tasks`, `defaults`, `handlers`, `templates`…)."],
  ['Ansible', I, 'ansible-17', 'Affiche en clair le contenu du fichier chiffré secrets.yml.', 'ansible-vault view secrets.yml', ['^ansible-vault view secrets\\.yml$'], "Un verbe de lecture, pas d'édition.", "`view` déchiffre pour lire sans écrire ; `edit` ouvre l'éditeur ; `rekey` change la clé."],
  ['Ansible', A, 'ansible-22', 'Installe la collection community.docker depuis Ansible Galaxy.', 'ansible-galaxy collection install community.docker', ['^ansible-galaxy collection install community\\.docker$'], "Les collections ont leur propre sous-groupe.", "Hors `ansible.builtin`, les modules viennent de collections à installer et à versionner."],
  // Kubernetes
  ['Kubernetes', D, 'kubernetes-1', 'Liste les nœuds du cluster.', 'kubectl get nodes', ['^kubectl get (nodes|node|no)$'], "Le verbe `get` suivi de la ressource.", "`kubectl get nodes` montre les machines du cluster et leur état."],
  ['Kubernetes', D, 'kubernetes-2', 'Lance un pod nommé web avec l\'image nginx:1.27.', 'kubectl run web --image=nginx:1.27', ['^kubectl run web --image[= ]nginx(:[0-9][0-9.]*)?$'], "`run` prend un nom et l'option `--image`.", "`kubectl run` crée un pod seul ; en production, on passe par un Deployment."],
  ['Kubernetes', D, 'kubernetes-4', 'Crée un namespace nommé dev.', 'kubectl create namespace dev', ['^kubectl create (namespace|ns) dev$'], "Un verbe de création suivi du type d'objet.", "Les namespaces séparent les ressources et les droits au sein d'un cluster."],
  ['Kubernetes', I, 'kubernetes-5', 'Liste seulement les pods portant l\'étiquette app=web.', 'kubectl get pods -l app=web', ['^kubectl get pods? (-l|--selector)[ =]app=web$'], "Un sélecteur d'étiquettes se donne avec `-l`.", "Les sélecteurs d'étiquettes relient Deployments, Services et pods."],
  ['Kubernetes', I, 'kubernetes-9', 'Expose le déploiement web par un Service sur le port 80.', 'kubectl expose deployment web --port=80', ['^kubectl expose (deployment|deploy)[ /]web --port[= ]80$'], "Le verbe `expose` est suivi du type et du nom.", "Un Service donne une adresse stable (et un nom DNS) à un ensemble de pods."],
  ['Kubernetes', I, 'kubernetes-13', 'Crée un ConfigMap reglages contenant NIVEAU_LOG=debug.', 'kubectl create configmap reglages --from-literal=NIVEAU_LOG=debug', ['^kubectl create (configmap|cm) reglages --from-literal[= ]NIVEAU_LOG=debug$'], "Une option accepte directement `CLE=valeur`.", "`--from-literal` crée une entrée clé/valeur ; `--from-file` en crée une à partir d'un fichier."],
  ['Kubernetes', A, 'kubernetes-7', 'Suis l\'avancement de la mise à jour du déploiement web.', 'kubectl rollout status deployment/web', ['^kubectl rollout status (deployment|deploy)[ /]web$'], "`rollout` a un sous-verbe pour le statut.", "`rollout status` attend la fin du déploiement et renvoie un code d'erreur s'il échoue : pratique en CI."],
  ['Kubernetes', A, 'kubernetes-21', 'Demande si le ServiceAccount lecteur du namespace demo peut supprimer des pods.', 'kubectl auth can-i delete pods --as=system:serviceaccount:demo:lecteur', ['^kubectl auth can-i delete pods? --as[= ]system:serviceaccount:demo:lecteur$'], "Un sous-groupe `auth` et l'option `--as` pour jouer un autre sujet.", "`can-i` teste une permission sans l'exercer ; la réponse est `yes` ou `no`."],
  // Réseau
  ['Réseau', D, 'reseau-1', 'Affiche les adresses des interfaces en une ligne chacune.', 'ip -br address', ['^ip (-br|-brief) (a|addr|address)$'], "L'option `-br` donne une vue brève.", "`ip -br address` résume nom, état et adresses de chaque interface."],
  ['Réseau', I, 'reseau-12', 'Liste les ports TCP à l\'écoute (sans résoudre les noms).', 'ss -tln', ['^ss -(tln|tnl|ltn|lnt|ntl|nlt)$'], "t = TCP, l = listening, n = numérique.", "`ss` remplace `netstat` ; ajoute `p` pour voir le processus propriétaire."],
  ['Réseau', I, 'reseau-14', 'Obtiens uniquement l\'adresse IP de example.com avec dig.', 'dig +short example.com', ['^dig \\+short example\\.com( A)?$', '^dig example\\.com( A)? \\+short$'], "Une option demande la réponse seule, sans le décor.", "`dig +short` affiche juste la valeur : idéal pour les scripts."],
  ['Réseau', I, 'reseau-17', "Affiche seulement les en-têtes HTTP de https://example.com avec curl.", 'curl -I https://example.com', ['^curl (-I|--head) https://example\\.com/?$'], "Une majuscule : demander l'en-tête seulement.", "`-I` envoie une requête HEAD : en-têtes sans corps."],
  ['Réseau', A, 'reseau-19', 'Génère une paire de clés SSH de type ed25519.', 'ssh-keygen -t ed25519', ['^ssh-keygen -t ed25519( -C .+)?$'], "Le type se choisit avec `-t`.", "ed25519 est l'algorithme recommandé : clés courtes, signatures rapides."],
  ['Réseau', A, 'reseau-9', 'Affiche la table de voisinage ARP (les machines vues sur le réseau local).', 'ip neigh', ['^ip (neigh|neighbor|neighbour)( show)?$'], "Les « voisins » se disent `neigh`.", "`ip neigh` remplace `arp -a` et montre les couples IP/MAC connus."],
  ['Réseau', A, 'reseau-22', 'Capture sur eth0, sans résolution de noms, uniquement le trafic ICMP.', 'tcpdump -i eth0 -n icmp', ['^tcpdump (-i eth0 -n|-n -i eth0|-ni eth0) icmp$'], "Interface avec `-i`, filtre en dernier.", "Le filtre (`icmp`, `tcp port 80`…) se place à la fin ; `-n` évite les lenteurs de la résolution DNS."],
  // Cisco
  ['Cisco', D, 'cisco-1', 'Passe en mode de configuration globale depuis le mode privilégié (forme abrégée acceptée).', 'configure terminal', ['^(configure terminal|conf t|config t)$'], "Deux mots, abréviable en `conf t`.", "`configure terminal` donne l'invite `R1(config)#`."],
  ['Cisco', D, 'cisco-3', 'Nomme l\'équipement R1.', 'hostname R1', ['^hostname R1$'], "Une commande de configuration globale du même nom que ce qu'on règle.", "Le nom apparaît dans l'invite et dans les voisinages CDP/OSPF."],
  ['Cisco', I, 'cisco-8', 'Crée le VLAN 10.', 'vlan 10', ['^vlan 10$'], "Le numéro suit le mot-clé.", "On entre ensuite dans le mode VLAN, où `name` donne un nom lisible."],
  ['Cisco', I, 'cisco-8', 'Sur une interface, affecte le port au VLAN 10 (mode accès déjà actif).', 'switchport access vlan 10', ['^switchport access vlan 10$'], "Le mode « accès » d'un port se règle avec `switchport`.", "Un port d'accès appartient à un seul VLAN."],
  ['Cisco', I, 'cisco-9', 'Passe le port en mode trunk 802.1Q.', 'switchport mode trunk', ['^switchport mode trunk$'], "Même commande que pour le mode accès, autre mode.", "Un trunk transporte plusieurs VLAN, chacun marqué par une étiquette 802.1Q."],
  ['Cisco', I, 'cisco-7', 'Affiche la table des adresses MAC apprises par le commutateur.', 'show mac address-table', ['^show mac address-table$'], "Trois mots après `show`.", "La table associe chaque adresse MAC au port et au VLAN où elle a été vue."],
  ['Cisco', I, 'cisco-14', 'Ajoute la route statique vers 172.16.0.0/16 via le routeur voisin 10.0.0.2.', 'ip route 172.16.0.0 255.255.0.0 10.0.0.2', ['^ip route 172\\.16\\.0\\.0 255\\.255\\.0\\.0 10\\.0\\.0\\.2$'], "Réseau, masque décimal, puis prochain saut.", "La route apparaît dans la table avec le code `S`."],
  ['Cisco', A, 'cisco-18', 'Active le processus OSPF numéro 1.', 'router ospf 1', ['^router ospf 1$'], "Le numéro de processus est local au routeur.", "Il ne doit pas être confondu avec le numéro d'aire."],
  ['Cisco', A, 'cisco-18', 'Dans OSPF, annonce le réseau 10.0.0.0 (masque inverse 0.0.0.255) dans l\'aire 0.', 'network 10.0.0.0 0.0.0.255 area 0', ['^network 10\\.0\\.0\\.0 0\\.0\\.0\\.255 area 0$'], "OSPF utilise un masque inverse (wildcard).", "Les interfaces dont l'adresse est dans ce réseau rejoignent l'aire."],
  ['Cisco', A, 'cisco-19', 'Affiche les voisins OSPF du routeur.', 'show ip ospf neighbor', ['^show ip ospf neighbor$'], "`show ip ospf` puis ce qu'on cherche.", "Un voisin `FULL` est en état adjacent ; bloqué en `INIT` ou `2WAY`, cherche une incohérence de paramètres."],
  ['Cisco', A, 'cisco-22', 'Crée l\'ACL standard 10 qui autorise le réseau 192.168.1.0/24 (masque inverse).', 'access-list 10 permit 192.168.1.0 0.0.0.255', ['^access-list 10 permit 192\\.168\\.1\\.0 0\\.0\\.0\\.255$'], "Numéro, action, réseau, masque inverse.", "Une ACL se termine par un `deny` implicite : tout ce qui n'est pas autorisé est refusé."],
  // AWS
  ['AWS', D, 'aws-6', 'Crée le bucket S3 nommé mon-bucket.', 'aws s3 mb s3://mon-bucket', ['^aws s3 mb s3://mon-bucket$'], "`mb` signifie « make bucket ».", "Le nom d'un bucket est unique dans le monde entier."],
  ['AWS', D, 'aws-2', 'Crée l\'utilisateur IAM alice.', 'aws iam create-user --user-name alice', ['^aws iam create-user --user-name alice$'], "Service iam, opération create-user.", "Un nouvel utilisateur n'a aucun droit : tout est refusé tant qu'on n'attache pas de politique."],
  ['AWS', I, 'aws-8', 'Active le versionnement du bucket mon-bucket.', 'aws s3api put-bucket-versioning --bucket mon-bucket --versioning-configuration Status=Enabled', ['^aws s3api put-bucket-versioning --bucket mon-bucket --versioning-configuration Status=Enabled$', '^aws s3api put-bucket-versioning --versioning-configuration Status=Enabled --bucket mon-bucket$'], "Cette opération est dans `s3api`, pas `s3`.", "Une fois activé, le versionnement ne peut plus être que suspendu."],
  ['AWS', I, 'aws-10', 'Génère un lien pré-signé valable 5 minutes pour s3://mon-bucket/rapport.pdf.', 'aws s3 presign s3://mon-bucket/rapport.pdf --expires-in 300', ['^aws s3 presign s3://mon-bucket/rapport\\.pdf --expires-in 300$', '^aws s3 presign --expires-in 300 s3://mon-bucket/rapport\\.pdf$'], "La durée se donne en secondes.", "Le lien hérite des droits de celui qui l'a créé et expire à la date prévue."],
  ['AWS', I, 'aws-18', 'Envoie le message « bonjour » dans la file dont l\'URL est dans $QUEUE_URL.', 'aws sqs send-message --queue-url $QUEUE_URL --message-body bonjour', ['^aws sqs send-message --queue-url \\$QUEUE_URL --message-body bonjour$', '^aws sqs send-message --message-body bonjour --queue-url \\$QUEUE_URL$'], "Deux options : l'URL de la file et le corps du message.", "Côté consommateur, le message doit ensuite être supprimé avec son *receipt handle*."],
  ['AWS', A, 'aws-21', 'Enregistre dans Parameter Store le paramètre /app/prod/db-host avec la valeur db.interne.', 'aws ssm put-parameter --name /app/prod/db-host --value db.interne --type String', ['^aws ssm put-parameter --name /app/prod/db-host --value db\\.interne --type String$'], "Nom, valeur et type (`String` ou `SecureString`).", "La hiérarchie des noms permet de limiter les droits IAM à `/app/prod/*`."],
  // Supabase
  ['Supabase', D, 'supabase-4', 'Dans psql, lis toutes les colonnes de toutes les lignes de la table taches.', 'select * from taches', ['^select \\* from taches$'], "Le point-virgule final est facultatif ici.", "L'API REST `GET /rest/v1/taches` fait la même chose."],
  ['Supabase', D, 'supabase-4', 'Supprime les tâches terminées (colonne booléenne faite).', 'delete from taches where faite', ['^delete from taches where faite( = true| is true)?$'], "Un `where` indispensable, sinon tout disparaît.", "Sans `where`, `delete` vide la table."],
  ['Supabase', I, 'supabase-17', 'Active la sécurité par lignes (RLS) sur la table notes.', 'alter table notes enable row level security', ['^alter table (public\\.)?notes enable row level security$'], "`alter table` puis le mot-clé de la fonctionnalité.", "Sans politique, la RLS refuse tout : c'est le comportement voulu."],
  ['Supabase', I, 'supabase-7', 'Crée un index sur la colonne utilisateur de la table evenements.', 'create index on evenements (utilisateur)', ['^create index( \\w+)? on (public\\.)?evenements ?\\(utilisateur\\)$'], "Le nom de l'index est facultatif.", "Indexe les colonnes filtrées, jointes ou utilisées par les politiques RLS."],
  ['Supabase', A, 'supabase-24', 'Déploie l\'Edge Function bonjour sur le projet lié.', 'supabase functions deploy bonjour', ['^supabase functions deploy bonjour$'], "Un sous-groupe `functions` et un verbe de mise en ligne.", "Le jeton JWT de l'appelant est vérifié par défaut (`verify_jwt`)."],
  ['Supabase', A, 'supabase-25', 'Lance la suite de tests SQL (pgTAP) du projet.', 'supabase test db', ['^supabase test db$'], "`test` suivi de la cible.", "Écris un test par table protégée : autorisé et refusé pour `anon` et `authenticated`."]
];
for (const row of N) {
  const [category, difficulty, lesson, mission, solution, patterns, hint, explanation] = row;
  if (labs.some(l => l.category === category && l.solution === solution)) continue;
  const lab = { id: Math.max(...labs.map(l => l.id)) + 1, category, difficulty, mission, solution, patterns, ...(category === 'Cisco' ? { ignoreCase: true } : {}), hint, explanation };
  const c = compileLab(lab);
  if (!isAccepted(c, solution)) throw new Error('solution refusée par ses propres motifs : ' + solution);
  labs.push(lab);
  const m = courses.modules.find(x => x.lessons.some(l => l.id === lesson));
  const l = m.lessons.find(x => x.id === lesson);
  l.labs = [...(l.labs || []), lab.id];
}
// Rattachement des labs existants (catégories sans lien jusque-là)
const LINKS = {
  'kubernetes-4': [8], 'kubernetes-2': [9], 'kubernetes-3': [10], 'kubernetes-6': [11], 'kubernetes-18': [12], 'kubernetes-11': [13], 'kubernetes-7': [14], 'kubernetes-22': [47],
  'linux-2': [21], 'linux-12': [22], 'linux-8': [23], 'linux-7': [24], 'linux-21': [25, 49], 'linux-22': [26], 'linux-9': [27], 'linux-23': [28],
  'terraform-2': [29, 30, 31], 'terraform-3': [32], 'terraform-5': [33], 'terraform-21': [34], 'terraform-22': [50],
  'ansible-3': [35], 'ansible-5': [36], 'ansible-19': [37], 'ansible-17': [60], 'ansible-16': [61], 'ansible-20': [62],
  'reseau-7': [38], 'reseau-1': [39], 'reseau-11': [40], 'reseau-15': [41], 'reseau-8': [51],
  'cisco-6': [42], 'cisco-4': [43], 'cisco-1': [52], 'cisco-5': [53, 54], 'cisco-15': [55],
  'aws-1': [44], 'aws-6': [45, 56], 'aws-14': [57], 'aws-7': [58], 'aws-4': [59],
  'supabase-25': [63, 64, 65]
};
for (const [lesson, ids] of Object.entries(LINKS)) {
  const m = courses.modules.find(x => x.lessons.some(l => l.id === lesson));
  const l = m.lessons.find(x => x.id === lesson);
  l.labs = [...new Set([...(l.labs || []), ...ids])];
}
fs.writeFileSync(labsFile, JSON.stringify(labs, null, 2) + '\n');
fs.writeFileSync(coursesFile, JSON.stringify(courses, null, 2) + '\n');
const withLabs = courses.modules.map(m => m.id + ':' + m.lessons.filter(l => l.labs && l.labs.length).length + '/' + m.lessons.length);
console.log('labs :', labs.length, '|', withLabs.join(' '));
