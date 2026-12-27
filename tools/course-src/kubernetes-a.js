// Kubernetes, leçons 1 à 13. Cluster réel : k3s (nœud « noeud1 »), namespace jetable « demo » recréé pour chaque leçon.
const Z = { manifest: [], cluster: [], reseau: [] };
const waitPod = (n) => `kubectl wait --for=condition=Ready pod/${n} --timeout=120s >/dev/null 2>&1`;
const waitDep = (n) => `kubectl rollout status deployment/${n} --timeout=120s >/dev/null 2>&1`;
module.exports = [
{
  t: "Le cluster et kubectl", goal: "Comprendre ce qu'est un cluster Kubernetes et le interroger avec kubectl.",
  init: { manifest: [], cluster: [], reseau: [] },
  steps: [
    { say: "**Kubernetes** pilote des conteneurs répartis sur plusieurs machines. Un **cluster** comprend un **plan de contrôle** (qui décide) et des **nœuds** (machines qui exécutent les conteneurs). On lui dit **ce qu'on veut** (3 copies de cette application) et il fait en sorte que ce soit vrai, en permanence." },
    { say: "`kubectl` est le client en ligne de commande. `kubectl version` affiche sa version et celle du serveur.", cmd: "kubectl version", z: { cluster: ["nœud : noeud1"] }, title: "Les versions" },
    { say: "`kubectl get nodes` liste les nœuds du cluster et leur état. `Ready` signifie qu'ils peuvent accueillir des conteneurs. Notre cluster d'entraînement n'a qu'un nœud, qui joue aussi le rôle du plan de contrôle.", cmd: "kubectl get nodes", title: "Les nœuds" },
    { say: "`-o wide` ajoute des colonnes : adresse IP, système, version du runtime de conteneurs.", cmd: "kubectl get nodes -o wide", title: "Plus de détails" },
    { say: "`kubectl api-resources` liste **tous les types d'objets** que le cluster connaît (Pod, Service, Deployment…), avec leur abréviation.", cmd: "kubectl api-resources", max: 8, title: "Les types d'objets" },
    { say: "**Piège** : `kubectl` agit sur le cluster désigné par votre **contexte** (fichier `kubeconfig`). Avant une commande destructive, vérifiez toujours où vous êtes avec `kubectl config current-context` : confondre test et production est l'erreur classique." }
  ],
  recap: ["Cluster = plan de contrôle + nœuds ; on déclare l'état voulu, Kubernetes le maintient.", "`kubectl get nodes`, `kubectl version`, `kubectl api-resources`.", "Vérifier le contexte avant d'agir."],
  quiz: [["Que fait Kubernetes en continu ?", ["Rapproche l'état réel de l'état déclaré", "Exécute chaque commande une fois", "Sauvegarde les disques", "Surveille uniquement le réseau"], "C'est une boucle de réconciliation."], ["Quelle commande liste les nœuds ?", ["kubectl get nodes", "kubectl list nodes", "kubectl show cluster", "kubectl nodes"], "get est le verbe de lecture."]]
},
{
  t: "Le pod : l'unité de base", goal: "Lancer un pod, l'examiner et le supprimer.",
  init: { manifest: [], cluster: [], reseau: [] },
  steps: [
    { say: "Un **pod** est la plus petite unité déployable : un ou plusieurs conteneurs qui partagent le même réseau et le même stockage, toujours placés ensemble sur un nœud. Dans 90 % des cas, un pod = un conteneur." },
    { say: "`kubectl run` crée un pod à partir d'une image. Les noms d'images suivent la convention de Docker.", cmd: "kubectl run web --image=nginx:1.27", after: waitPod('web'), z: { cluster: ["pod/web (nginx:1.27)"] }, title: "Créer un pod" },
    { say: "`kubectl get pods` liste les pods du namespace courant : `READY 1/1` (conteneurs prêts), `STATUS Running`, `RESTARTS` (redémarrages), `AGE`.", cmd: "kubectl get pods", title: "Lister" },
    { say: "`kubectl describe pod` donne le détail : nœud, IP, conteneurs, et surtout les **événements** en bas (image tirée, conteneur démarré). C'est le premier outil de diagnostic.", cmd: "kubectl describe pod web", max: 30, title: "Décrire" },
    { say: "On supprime le pod. Un pod créé seul n'est **pas recréé** : personne ne le surveille (les Deployments, plus tard, s'en chargeront).", cmd: "kubectl delete pod web", z: { cluster: [] }, title: "Supprimer" },
    { say: "**Piège** : un pod n'est pas fait pour durer. Son adresse IP change à chaque recréation, et il disparaît définitivement s'il est supprimé. On ne crée donc presque jamais de pod à la main en production." }
  ],
  recap: ["Pod = un ou plusieurs conteneurs qui partagent réseau et stockage.", "`run`, `get pods`, `describe pod`, `delete pod`.", "Un pod seul n'est pas recréé s'il disparaît."],
  quiz: [["Que partagent les conteneurs d'un même pod ?", ["Le réseau et le stockage", "Le système d'exploitation hôte uniquement", "Rien", "Les mots de passe"], "Ils vivent et meurent ensemble."], ["Où lire les événements d'un pod ?", ["kubectl describe pod", "kubectl get pod", "kubectl top pod", "kubectl api-resources"], "Les événements sont en bas de la sortie."]]
},
{
  t: "Les manifestes YAML et kubectl apply", goal: "Décrire un objet dans un fichier YAML et l'appliquer de façon déclarative.",
  setup: `cat > pod.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: web
  labels:
    app: web
spec:
  containers:
    - name: nginx
      image: nginx:1.27
      ports:
        - containerPort: 80
EOF`,
  init: { manifest: ["pod.yaml"], cluster: [], reseau: [] },
  steps: [
    { say: "Un **manifeste** est un fichier YAML qui décrit un objet. Quatre champs obligatoires : `apiVersion`, `kind` (le type), `metadata` (nom, étiquettes) et `spec` (l'état voulu).", cmd: "cat pod.yaml", title: "Lire" },
    { say: "`kubectl apply -f` crée l'objet s'il n'existe pas, le met à jour s'il existe. C'est la commande **déclarative** de référence : le fichier est la vérité, on le versionne dans Git.", cmd: "kubectl apply -f pod.yaml", after: waitPod('web'), z: { cluster: ["pod/web"] }, title: "Appliquer" },
    { say: "Rejouée à l'identique, la commande ne change rien : `unchanged`. Idempotence, comme avec Terraform ou Ansible.", cmd: "kubectl apply -f pod.yaml", title: "Rejouer" },
    { say: "`-o wide` ajoute l'IP du pod et le nœud qui l'héberge.", cmd: "kubectl get pod web -o wide", title: "Où tourne-t-il ?" },
    { say: "`-o yaml` montre l'objet **tel que le cluster le voit** : votre `spec` plus un gros bloc `status` rempli par Kubernetes. Voici ses premières lignes.", cmd: "kubectl get pod web -o yaml | head -n 14", m: "^kubectl get pod web -o yaml( \\| head -n 14)?$", title: "Voir l'objet réel" },
    { say: "**Piège** : l'indentation du YAML fait partie de la syntaxe (deux espaces, jamais de tabulations). Pour vérifier un fichier avant de l'appliquer : `kubectl apply -f pod.yaml --dry-run=server`." }
  ],
  recap: ["Manifeste : `apiVersion`, `kind`, `metadata`, `spec`.", "`kubectl apply -f fichier` crée ou met à jour, de façon idempotente.", "`-o yaml` montre l'état réel, `--dry-run=server` valide sans créer."],
  quiz: [["Quels champs sont obligatoires dans un manifeste ?", ["apiVersion, kind, metadata, spec", "name, image, port", "kind seulement", "version, type, data"], "Chaque objet a ces quatre blocs (sauf quelques exceptions comme ConfigMap)."], ["Que renvoie `apply` si rien n'a changé ?", ["unchanged", "created", "error", "deleted"], "L'opération est idempotente."]]
},
{
  t: "Namespaces et contextes", goal: "Cloisonner les ressources avec les namespaces et savoir dans lequel on travaille.",
  init: { manifest: [], cluster: ["namespace : demo"], reseau: [] },
  steps: [
    { say: "Un **namespace** est un espace de noms : il cloisonne les objets d'un même cluster (une équipe, un environnement, une application). Deux pods peuvent porter le même nom dans deux namespaces différents.", cmd: "kubectl get namespaces", title: "Les namespaces" },
    { say: "Le cluster en possède déjà : `default`, et `kube-system` qui héberge ses propres composants. `-n` choisit le namespace d'une commande ; `-A` regarde **tous** les namespaces.", cmd: "kubectl get pods -n kube-system", title: "kube-system" },
    { say: "On crée un namespace puis un pod dedans.", cmd: "kubectl create namespace autre", z: { cluster: ["namespace : demo", "namespace : autre"] }, title: "Créer" },
    { say: "Le pod est créé dans `autre`, et invisible dans notre namespace courant `demo`.", cmd: "kubectl run web --image=nginx:1.27 -n autre", after: "kubectl wait --for=condition=Ready pod/web -n autre --timeout=120s >/dev/null 2>&1", z: { cluster: ["namespace : demo", "namespace : autre → pod/web"] }, title: "Un pod ailleurs" },
    { say: "`kubectl get pods` (sans `-n`) ne voit rien dans `demo`, mais `-A` le trouve.", cmd: "kubectl get pods -A | grep -E \"NAMESPACE|web\"", m: "^kubectl get pods (-A|--all-namespaces)( \\| grep .+)?$", title: "Tout voir" },
    { say: "Un **contexte** associe un cluster, un utilisateur et un namespace par défaut. `kubectl config get-contexts` les liste ; `kubectl config set-context --current --namespace=autre` change le namespace par défaut pour ne plus taper `-n`.", cmd: "kubectl config get-contexts", title: "Contextes" },
    { say: "**Piège** : un namespace n'est pas une barrière de sécurité à lui seul. Pour isoler vraiment (réseau, droits, quotas), on ajoute des NetworkPolicies, du RBAC et des ResourceQuotas." }
  ],
  recap: ["Namespace = espace de noms qui cloisonne les objets.", "`-n nom` cible un namespace, `-A` les regarde tous.", "Un contexte = cluster + utilisateur + namespace par défaut."],
  quiz: [["Quelle option cherche dans tous les namespaces ?", ["-A", "-n", "-w", "-o"], "-A signifie --all-namespaces."], ["Un namespace suffit-il à isoler le réseau ?", ["Non, il faut des NetworkPolicies", "Oui", "Oui avec RBAC", "Seulement avec Docker"], "Par défaut, les pods de tous les namespaces se joignent."]]
},
{
  t: "Labels et sélecteurs", goal: "Étiqueter les objets et les retrouver par leurs étiquettes.",
  setup: `cat > pods.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: web-1
  labels: { app: web, env: prod }
spec:
  containers: [{ name: c, image: "busybox:1.36", command: ["sleep", "3600"] }]
---
apiVersion: v1
kind: Pod
metadata:
  name: web-2
  labels: { app: web, env: test }
spec:
  containers: [{ name: c, image: "busybox:1.36", command: ["sleep", "3600"] }]
---
apiVersion: v1
kind: Pod
metadata:
  name: api-1
  labels: { app: api, env: prod }
spec:
  containers: [{ name: c, image: "busybox:1.36", command: ["sleep", "3600"] }]
EOF
kubectl apply -f pods.yaml >/dev/null
kubectl wait --for=condition=Ready pod --all --timeout=120s >/dev/null 2>&1`,
  init: { manifest: ["pods.yaml"], cluster: ["pod/web-1 (app=web, env=prod)", "pod/web-2 (app=web, env=test)", "pod/api-1 (app=api, env=prod)"], reseau: [] },
  steps: [
    { say: "Les **labels** sont des paires clé/valeur attachées à un objet. Ils ne changent pas son comportement : ils servent à **le retrouver et à le relier** à d'autres objets. Tout le fonctionnement de Kubernetes repose dessus.", cmd: "kubectl get pods --show-labels", title: "Voir les labels" },
    { say: "`-l` (selector) filtre par label : seuls les pods de l'application `web`.", cmd: "kubectl get pods -l app=web", title: "Filtrer" },
    { say: "Les sélecteurs se combinent : égalité, `!=`, et ensembles avec `in`. Une virgule signifie « ET ».", cmd: "kubectl get pods -l 'app=web,env=prod'", m: "^kubectl get pods -l ['\"]?app=web,env=prod['\"]?$", title: "Combiner" },
    { say: "On ajoute un label à un pod existant avec `kubectl label`, puis `-L` affiche une colonne par label demandé.", cmd: "kubectl label pod api-1 tier=backend", z: { cluster: ["pod/web-1 (app=web, env=prod)", "pod/web-2 (app=web, env=test)", "pod/api-1 (app=api, env=prod, tier=backend)"] }, title: "Ajouter un label" },
    { say: "Colonnes personnalisées par label :", cmd: "kubectl get pods -L app,env,tier", title: "Colonnes" },
    { say: "**Piège** : un Service ou un Deployment retrouve ses pods par label. Une faute de frappe (`app=wep`) et il n'en trouve aucun, sans erreur affichée : quand « ça ne marche pas », compare toujours les labels du pod et le sélecteur." }
  ],
  recap: ["Labels = clés/valeurs pour retrouver et relier les objets.", "`-l clé=valeur` filtre ; `--show-labels` et `-L` les affichent.", "Un sélecteur qui ne correspond à aucun label ne signale aucune erreur."],
  quiz: [["À quoi servent surtout les labels ?", ["Retrouver et relier des objets", "Chiffrer les pods", "Donner des droits", "Limiter la mémoire"], "Les Services et Deployments s'appuient dessus."], ["Quelle option sélectionne par label ?", ["-l", "-L", "-n", "-f"], "-l filtre ; -L ajoute des colonnes."]]
},
{
  t: "Deployments : plusieurs copies et mise à l'échelle", goal: "Déployer une application en plusieurs réplicas et changer leur nombre.",
  init: { manifest: [], cluster: [], reseau: [] },
  steps: [
    { say: "Un **Deployment** déclare « je veux N copies identiques de ce pod ». Kubernetes crée les pods, les remplace s'ils tombent, et gère les mises à jour. C'est l'objet qu'on utilise pour les applications sans état.", z: {} },
    { say: "`kubectl create deployment` génère un Deployment. Ici, deux réplicas d'un serveur nginx.", cmd: "kubectl create deployment web --image=nginx:1.27 --replicas=2", after: waitDep('web'), z: { cluster: ["deployment/web (2 réplicas)", "pod/web-… ×2"] }, title: "Créer" },
    { say: "`READY 2/2` : deux pods prêts sur deux voulus.", cmd: "kubectl get deployments", title: "Le déploiement" },
    { say: "Les pods portent le nom du Deployment suivi d'un suffixe aléatoire : un **ReplicaSet** les gère en coulisses.", cmd: "kubectl get pods", title: "Ses pods" },
    { say: "`kubectl scale` change le nombre de réplicas. Kubernetes crée immédiatement les pods manquants.", cmd: "kubectl scale deployment web --replicas=4", after: waitDep('web'), z: { cluster: ["deployment/web (4 réplicas)", "pod/web-… ×4"] }, title: "Passer à 4" },
    { say: "Quatre pods tournent.", cmd: "kubectl get pods", title: "Vérifier" },
    { say: "**Piège** : `kubectl scale` change l'objet en direct mais pas votre fichier YAML : si le fichier dit 2 et qu'on réapplique, on revient à 2. En production, on modifie le manifeste versionné et on l'applique." }
  ],
  recap: ["Deployment = N copies d'un pod, remplacées si besoin.", "`create deployment`, `get deployments`, `scale --replicas=N`.", "Un Deployment crée un ReplicaSet qui crée les pods."],
  quiz: [["Que gère un Deployment ?", ["Plusieurs copies d'un pod et leurs mises à jour", "Un seul conteneur", "Le réseau du cluster", "Les volumes"], "Il garantit le nombre de réplicas."], ["Comment passer à 5 copies ?", ["kubectl scale deployment web --replicas=5", "kubectl run web 5", "kubectl add pod web 5", "kubectl set copies 5"], "scale modifie le nombre voulu."]]
},
{
  t: "Mises à jour progressives et retour arrière", goal: "Changer la version d'une application sans coupure et revenir en arrière.",
  setup: `kubectl create deployment web --image=nginx:1.27 --replicas=3 >/dev/null
kubectl rollout status deployment/web --timeout=120s >/dev/null`,
  init: { manifest: [], cluster: ["deployment/web (nginx:1.27, 3 réplicas)"], reseau: [] },
  steps: [
    { say: "Quand l'image change, un Deployment remplace les pods **progressivement** (stratégie `RollingUpdate`) : de nouveaux pods démarrent avant que les anciens s'arrêtent, donc l'application reste disponible.", z: {} },
    { say: "`kubectl set image` met à jour l'image d'un conteneur (le conteneur s'appelle `nginx`, nom choisi automatiquement par `create deployment`).", cmd: "kubectl set image deployment/web nginx=nginx:1.28", z: { cluster: ["deployment/web (nginx:1.28, mise à jour…)"] }, title: "Nouvelle version" },
    { say: "`kubectl rollout status` suit la progression jusqu'à la fin.", cmd: "kubectl rollout status deployment/web", max: 8, z: { cluster: ["deployment/web (nginx:1.28, 3 réplicas)"] }, title: "Suivre" },
    { say: "Chaque changement crée une **révision** : l'historique permet de revenir en arrière.", cmd: "kubectl rollout history deployment/web", title: "L'historique" },
    { say: "On pousse volontairement une image qui n'existe pas : les nouveaux pods ne démarrent pas, mais **les anciens restent en service**.", cmd: "kubectl set image deployment/web nginx=nginx:9.99-absente", after: "sleep 15", z: { cluster: ["deployment/web (nginx:1.28 en service, nginx:9.99 en échec)"] }, title: "Une mauvaise version" },
    { say: "Le nouveau pod est bloqué en `ErrImagePull`/`ImagePullBackOff` (l'image n'existe pas), mais les trois anciens tournent toujours : le déploiement n'enlève un ancien pod que lorsqu'un nouveau est prêt (réglages par défaut `maxSurge` et `maxUnavailable` à 25 %, arrondis : avec 3 réplicas, on ne retire aucun ancien pod avant qu'un nouveau soit prêt).", cmd: "kubectl get pods", title: "Constater" },
    { say: "`kubectl rollout undo` revient à la révision précédente.", cmd: "kubectl rollout undo deployment/web", after: waitDep('web'), z: { cluster: ["deployment/web (nginx:1.28, 3 réplicas)"] }, title: "Revenir en arrière" },
    { say: "**Piège** : n'utilise jamais le tag `latest` en production : deux déploiements successifs peuvent ne pas exécuter la même image. Fige une version précise (ou un condensat)." }
  ],
  recap: ["`set image` déclenche une mise à jour progressive sans coupure.", "`rollout status | history | undo` suivent et annulent.", "Figer les versions d'image, pas de `latest`."],
  quiz: [["Que se passe-t-il si la nouvelle image est introuvable ?", ["Les anciens pods restent en service", "Tout s'arrête", "Le cluster redémarre", "Le Deployment est supprimé"], "RollingUpdate ne coupe les anciens pods que lorsque les nouveaux sont prêts."], ["Quelle commande annule la dernière mise à jour ?", ["kubectl rollout undo", "kubectl delete rollout", "kubectl revert", "kubectl scale 0"], "undo revient à la révision précédente."]]
},
{
  t: "Auto-guérison : le ReplicaSet", goal: "Voir Kubernetes recréer un pod supprimé pour respecter l'état voulu.",
  setup: `kubectl create deployment web --image=nginx:1.27 --replicas=3 >/dev/null
kubectl rollout status deployment/web --timeout=120s >/dev/null`,
  init: { manifest: [], cluster: ["deployment/web (3 réplicas)", "pod/web-… ×3"], reseau: [] },
  steps: [
    { say: "Le Deployment maintient **trois pods en vie**. Voyons ce qui arrive si l'un disparaît.", cmd: "kubectl get pods", title: "État initial" },
    { say: "On supprime le premier pod de la liste (comme le ferait une panne de nœud ou une erreur humaine).", cmd: "kubectl delete $(kubectl get pods -o name | head -n 1)", m: "^kubectl delete \\$\\(kubectl get pods -o name \\| head -n 1\\)$", z: { cluster: ["deployment/web (3 réplicas)", "pod/web-… ×2 (+1 en création)"] }, title: "Supprimer un pod" },
    { say: "Trois pods sont de nouveau là : un nouveau, `AGE` récent, a pris la place. **Le ReplicaSet compare l'état voulu (3) à l'état réel (2) et corrige.**", cmd: "kubectl get pods", title: "Recréé" },
    { say: "`kubectl get replicaset` montre `DESIRED`, `CURRENT` et `READY` : la boucle de réconciliation en chiffres.", cmd: "kubectl get replicaset", z: { cluster: ["deployment/web (3 réplicas)", "pod/web-… ×3"] }, title: "Le ReplicaSet" },
    { say: "**Piège** : supprimer un pod géré par un Deployment ne le fait **pas** disparaître, il est recréé. Pour arrêter l'application : `kubectl scale deployment web --replicas=0` ou supprimer le Deployment." }
  ],
  recap: ["Le ReplicaSet recrée les pods manquants pour atteindre le nombre voulu.", "`kubectl get replicaset` : DESIRED / CURRENT / READY.", "Supprimer le Deployment (ou le mettre à 0) pour arrêter vraiment."],
  quiz: [["Que se passe-t-il quand on supprime un pod d'un Deployment ?", ["Il est recréé", "L'application s'arrête", "Le Deployment est supprimé", "Rien du tout"], "L'état voulu doit être respecté."], ["Comment arrêter proprement l'application ?", ["scale à 0 ou supprimer le Deployment", "Supprimer les pods un par un", "Redémarrer le nœud", "Supprimer le namespace default"], "Sinon les pods sont recréés."]]
},
{
  t: "Services : une adresse stable", goal: "Exposer des pods derrière une adresse stable avec un Service.",
  setup: `kubectl create deployment web --image=nginx:1.27 --replicas=2 >/dev/null
kubectl rollout status deployment/web --timeout=120s >/dev/null`,
  init: { manifest: [], cluster: ["deployment/web (2 réplicas)"], reseau: [] },
  steps: [
    { say: "Les pods sont **éphémères** : leur IP change à chaque recréation. Un **Service** fournit une adresse et un nom DNS **stables** qui répartissent le trafic entre les pods retrouvés par **label**.", cmd: "kubectl get pods -o wide", title: "Des IP qui changent" },
    { say: "`kubectl expose` crée un Service pour un Deployment. Le type par défaut, `ClusterIP`, n'est joignable que **depuis l'intérieur** du cluster.", cmd: "kubectl expose deployment web --port=80", z: { reseau: ["service/web (ClusterIP, port 80)"] }, title: "Exposer" },
    { say: "`kubectl get service` donne l'IP virtuelle du service (`CLUSTER-IP`) et son port.", cmd: "kubectl get service web", title: "Le service" },
    { say: "`kubectl get endpoints` montre **les pods réellement derrière** le service : ce sont leurs IP et leur port. (Un avertissement signale que l'objet `Endpoints` est en cours de remplacement par `EndpointSlice` : la commande reste valable.)", cmd: "kubectl get endpoints web", z: { reseau: ["service/web (ClusterIP, port 80)", "→ pod 1 : 10.42.x.x:80", "→ pod 2 : 10.42.x.x:80"] }, title: "Les endpoints" },
    { say: "Si on ajoute un réplica, le service le découvre tout seul (même label) : le nombre d'endpoints augmente.", cmd: "kubectl scale deployment web --replicas=3 && kubectl rollout status deployment/web >/dev/null && kubectl get endpoints web", m: "^kubectl scale deployment web --replicas=3 && .+$", title: "Un 3e pod" },
    { say: "**Piège** : un Service sans endpoints (liste vide) indique presque toujours un **sélecteur qui ne correspond à aucun pod**, ou des pods pas encore `Ready`. Vérifie `kubectl get endpoints` avant tout autre diagnostic. (Cette ressource est dépréciée depuis Kubernetes 1.33 : sa remplaçante s'affiche avec `kubectl get endpointslices`.)" }
  ],
  recap: ["Service = adresse et nom DNS stables, trafic réparti par label.", "`ClusterIP` : interne au cluster.", "`get endpoints` montre les pods réellement derrière le service."],
  quiz: [["Comment un Service retrouve-t-il ses pods ?", ["Par un sélecteur de labels", "Par leur nom", "Par leur IP fixe", "Par leur namespace"], "Le selector du service est comparé aux labels des pods."], ["Endpoints vides, que soupçonner ?", ["Un sélecteur incorrect ou des pods non prêts", "Un disque plein", "Un DNS en panne", "Un nœud arrêté"], "Aucun pod ne correspond."]]
},
{
  t: "DNS interne : joindre un service par son nom", goal: "Utiliser le nom DNS d'un service depuis un autre pod.",
  setup: `kubectl create deployment web --image=nginx:1.27 --replicas=2 >/dev/null
kubectl expose deployment web --port=80 >/dev/null
kubectl rollout status deployment/web --timeout=120s >/dev/null`,
  init: { manifest: [], cluster: ["deployment/web (2 réplicas)"], reseau: ["service/web (ClusterIP, port 80)"] },
  steps: [
    { say: "Kubernetes fournit un **DNS interne**. Un service `web` du namespace `demo` s'appelle `web.demo.svc.cluster.local` ; dans le même namespace, `web` suffit. On teste depuis un pod client jetable (image `busybox`).", z: {} },
    { say: "On lance un pod qui interroge le service par son nom. `--restart=Never` en fait un pod à usage unique.", cmd: "kubectl run client --image=busybox:1.36 --restart=Never -- wget -qO- http://web", after: "kubectl wait --for=jsonpath='{.status.phase}'=Succeeded pod/client --timeout=120s >/dev/null 2>&1", z: { cluster: ["deployment/web (2 réplicas)", "pod/client (terminé)"] }, title: "Un client" },
    { say: "Les journaux du client contiennent la page d'accueil de nginx : la requête a été résolue par le nom, puis envoyée à l'un des pods.", cmd: "kubectl logs client", max: 6, title: "La réponse" },
    { say: "Un second pod demande la résolution DNS du nom.", cmd: "kubectl run dns --image=busybox:1.36 --restart=Never -- nslookup web", after: "kubectl wait --for=jsonpath='{.status.phase}'=Succeeded pod/dns --timeout=120s >/dev/null 2>&1", title: "Résolution DNS" },
    { say: "Le nom `web` est résolu en l'**IP virtuelle du service** (cluster IP).", cmd: "kubectl logs dns", drop: /server can't find|^$/, title: "Résultat" },
    { say: "**Piège** : le nom court (`web`) ne marche que dans le **même namespace**. Pour joindre un service d'un autre namespace, utilise `web.autre` ou le nom complet `web.autre.svc.cluster.local`." }
  ],
  recap: ["Nom DNS d'un service : `service.namespace.svc.cluster.local`.", "Dans le même namespace, le nom court suffit.", "Un pod jetable avec `busybox` est un bon outil de test."],
  quiz: [["Comment joindre `web` du namespace `autre` ?", ["web.autre", "web", "autre/web", "web@autre"], "Le nom est suffixé par le namespace."], ["À quoi sert `--restart=Never` ?", ["Créer un pod à usage unique", "Désactiver le DNS", "Empêcher les mises à jour", "Forcer le redémarrage"], "Le pod ne redémarre pas après sa fin."]]
},
{
  t: "NodePort : ouvrir un service vers l'extérieur", goal: "Rendre un service joignable depuis l'extérieur du cluster via un port du nœud.",
  setup: `kubectl create deployment web --image=nginx:1.27 --replicas=2 >/dev/null
kubectl rollout status deployment/web --timeout=120s >/dev/null`,
  init: { manifest: [], cluster: ["deployment/web (2 réplicas)"], reseau: [] },
  steps: [
    { say: "Un `ClusterIP` reste interne. Pour joindre une application de l'extérieur, plusieurs types de Service : **NodePort** (ouvre un port sur chaque nœud, entre 30000 et 32767), **LoadBalancer** (demande un répartiteur au fournisseur cloud) et, côté HTTP, les **Ingress**.", z: {} },
    { say: "On expose le Deployment avec le type NodePort.", cmd: "kubectl expose deployment web --type=NodePort --port=80 --name=web-np", z: { reseau: ["service/web-np (NodePort)"] }, title: "Créer" },
    { say: "Kubernetes a choisi un port élevé (colonne `PORT(S)` : `80:3xxxx/TCP`).", cmd: "kubectl get service web-np", title: "Le port attribué" },
    { say: "On fixe un port prévisible avec `kubectl patch`.", cmd: "kubectl patch service web-np -p '{\"spec\":{\"ports\":[{\"port\":80,\"nodePort\":30080}]}}'", m: "^kubectl patch service web-np -p .+$", z: { reseau: ["service/web-np (NodePort 30080)"] }, title: "Fixer le port" },
    { say: "Le port répond sur l'**adresse du nœud** : depuis toute machine qui joint ce nœud. Ici, on teste depuis un petit pod (le laboratoire n'ouvre pas le nœud à l'extérieur), en visant l'adresse du nœud et le port 30080.", cmd: "kubectl run test --image=busybox:1.36 --restart=Never -- wget -qO- -T 5 http://$(kubectl get node -o jsonpath='{.items[0].status.addresses[0].address}'):30080", m: "^kubectl run test --image=busybox:1\\.36 --restart=Never -- wget .+:30080$", title: "Tester" },
    { say: "Le résultat est dans les journaux du pod.", cmd: "kubectl logs test | head -n 4", title: "Lire la réponse", pre: "sleep 6" },
    { say: "**Piège** : NodePort ouvre un port sur **tous** les nœuds, ce qui élargit la surface d'attaque, et les ports ne sont pas pratiques pour les utilisateurs. En production, on place un Ingress ou un LoadBalancer devant." }
  ],
  recap: ["Types de Service : ClusterIP, NodePort, LoadBalancer ; l'Ingress route le HTTP.", "NodePort ouvre un port 30000-32767 sur chaque nœud.", "Préférer Ingress ou LoadBalancer en production."],
  quiz: [["Quelle plage utilise NodePort par défaut ?", ["30000-32767", "1-1024", "8000-8999", "49152-65535"], "Plage réservée aux NodePorts."], ["Quel type de Service demande un répartiteur au cloud ?", ["LoadBalancer", "ClusterIP", "NodePort", "ExternalName"], "Il s'appuie sur le fournisseur."]]
},
{
  t: "Jobs et CronJobs", goal: "Exécuter une tâche ponctuelle ou planifiée.",
  init: { manifest: [], cluster: [], reseau: [] },
  steps: [
    { say: "Un Deployment fait tourner un programme **en continu**. Un **Job** exécute une tâche **jusqu'à son terme** (migration, calcul, import) et garantit qu'elle réussit, en la relançant si besoin. Un **CronJob** crée des Jobs selon un calendrier.", z: {} },
    { say: "On crée un Job qui calcule 6 × 7.", cmd: "kubectl create job calcul --image=busybox:1.36 -- sh -c 'echo 6x7=$((6*7))'", m: "^kubectl create job calcul --image=busybox:1\\.36 -- .+$", after: "kubectl wait --for=condition=complete job/calcul --timeout=120s >/dev/null 2>&1", z: { cluster: ["job/calcul"] }, title: "Un Job" },
    { say: "`COMPLETIONS 1/1` : le Job a réussi.", cmd: "kubectl get jobs", title: "Son état" },
    { say: "Les journaux du pod du Job donnent le résultat.", cmd: "kubectl logs job/calcul", title: "Le résultat" },
    { say: "Un **CronJob** utilise la même syntaxe que cron : `minute heure jour mois jour-semaine`. Ici, toutes les cinq minutes.", cmd: "kubectl create cronjob sauvegarde --image=busybox:1.36 --schedule=\"*/5 * * * *\" -- echo sauvegarde", m: "^kubectl create cronjob sauvegarde .+$", z: { cluster: ["job/calcul", "cronjob/sauvegarde (*/5 * * * *)"] }, title: "Un CronJob" },
    { say: "`SUSPEND False` : il est actif ; `LAST SCHEDULE` sera renseigné après la première exécution.", cmd: "kubectl get cronjob", title: "Le calendrier" },
    { say: "**Piège** : pense à `concurrencyPolicy` (que faire si l'exécution précédente tourne encore ?) et à l'historique : un CronJob garde par défaut 3 Jobs réussis et 1 échoué (`successfulJobsHistoryLimit`, `failedJobsHistoryLimit`). Un Job créé à la main, lui, reste jusqu'à ce qu'on le supprime, sauf avec `ttlSecondsAfterFinished`." }
  ],
  recap: ["Job = tâche exécutée jusqu'au succès ; CronJob = Jobs planifiés (syntaxe cron).", "`create job`, `get jobs`, `logs job/nom`.", "Limiter l'historique et gérer la concurrence des CronJobs."],
  quiz: [["Quelle différence entre Deployment et Job ?", ["Le Job va jusqu'à la fin de la tâche", "Aucune", "Le Job est plus lent", "Le Deployment est planifié"], "Un Deployment relance un pod qui s'arrête ; un Job s'arrête une fois réussi."], ["Quelle syntaxe planifie un CronJob ?", ["Celle de cron", "Du YAML libre", "Du JSON", "Des secondes uniquement"], "minute heure jour mois jour-semaine."]]
},
{
  t: "ConfigMap : externaliser la configuration", goal: "Séparer la configuration de l'image et l'injecter dans un pod.",
  setup: `cat > pod.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: appli
spec:
  containers:
    - name: c
      image: busybox:1.36
      command: ["sleep", "3600"]
      envFrom:
        - configMapRef:
            name: reglages
      volumeMounts:
        - name: cfg
          mountPath: /etc/appli
  volumes:
    - name: cfg
      configMap:
        name: reglages
EOF`,
  init: { manifest: ["pod.yaml"], cluster: [], reseau: [] },
  steps: [
    { say: "Une image doit être **identique** partout (test, production). La configuration qui change d'un environnement à l'autre vit dans un **ConfigMap**, un objet de paires clé/valeur qu'on injecte dans les pods.", z: {} },
    { say: "`kubectl create configmap --from-literal` crée un ConfigMap à partir de valeurs.", cmd: "kubectl create configmap reglages --from-literal=NIVEAU_LOG=debug --from-literal=REGION=eu-west-3", z: { cluster: ["configmap/reglages (NIVEAU_LOG, REGION)"] }, title: "Créer" },
    { say: "`kubectl get configmap -o yaml` montre son contenu : c'est du **texte lisible**, pas secret.", cmd: "kubectl get configmap reglages -o yaml", max: 14, title: "Lire" },
    { say: "Le pod injecte le ConfigMap de deux façons : en **variables d'environnement** (`envFrom`) et en **fichiers** montés (`volumes`). Voici le manifeste.", cmd: "cat pod.yaml", max: 22, title: "Le pod" },
    { say: "On applique et on regarde les variables vues par le conteneur.", cmd: "kubectl apply -f pod.yaml", after: waitPod('appli'), z: { cluster: ["configmap/reglages", "pod/appli"] }, title: "Appliquer" },
    { say: "Les clés sont devenues des variables d'environnement…", cmd: "kubectl exec appli -- env | grep -E \"NIVEAU_LOG|REGION\"", m: "^kubectl exec appli -- env( \\| grep .+)?$", title: "Variables" },
    { say: "… et aussi des fichiers : un par clé, dans `/etc/appli`.", cmd: "kubectl exec appli -- cat /etc/appli/REGION", title: "Fichiers" },
    { say: "**Piège** : les variables d'environnement sont lues **au démarrage** du conteneur : modifier le ConfigMap ne les change pas dans un pod existant. Les fichiers montés, eux, se mettent à jour (avec un délai). Pour appliquer un changement d'environnement, redémarre les pods (`kubectl rollout restart`)." }
  ],
  recap: ["ConfigMap = configuration en clair, séparée de l'image.", "Injection : variables d'environnement (`envFrom`) ou fichiers (`volumes`).", "Les variables ne se rafraîchissent pas sans redémarrage du pod."],
  quiz: [["Où range-t-on une valeur qui change entre test et production ?", ["Dans un ConfigMap", "Dans l'image", "Dans le nom du pod", "Dans le DNS"], "L'image reste la même partout."], ["Le ConfigMap contient-il des secrets ?", ["Non : il est en clair", "Oui, chiffré", "Oui, en base64", "Oui, haché"], "Pour les secrets, on utilise un Secret."]]
}
];
