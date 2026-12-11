// Kubernetes, leçons 14 à 26.
const waitPod = (n) => `kubectl wait --for=condition=Ready pod/${n} --timeout=120s >/dev/null 2>&1`;
const waitDep = (n) => `kubectl rollout status deployment/${n} --timeout=120s >/dev/null 2>&1`;
module.exports = [
{
  t: "Secrets : les valeurs sensibles", goal: "Stocker un mot de passe dans un Secret et comprendre que base64 n'est pas du chiffrement.",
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
      env:
        - name: DB_PASSWORD
          valueFrom:
            secretKeyRef:
              name: db
              key: password
EOF`,
  init: { manifest: ["pod.yaml"], cluster: [], reseau: [] },
  steps: [
    { say: "Un **Secret** ressemble à un ConfigMap, mais destiné aux données sensibles (mots de passe, jetons, certificats) : Kubernetes limite son affichage, peut le chiffrer au repos et ne le monte qu'en mémoire dans les pods.", z: {} },
    { say: "On crée un Secret avec un mot de passe.", cmd: "kubectl create secret generic db --from-literal=password=S3cr3t-tr3s-l0ng", z: { cluster: ["secret/db (password)"] }, title: "Créer" },
    { say: "`kubectl get secret -o yaml` n'affiche pas la valeur en clair, mais **en base64**.", cmd: "kubectl get secret db -o yaml", max: 12, title: "Lire" },
    { say: "Attention : le base64 n'est **qu'un encodage**, pas du chiffrement. N'importe qui ayant le droit de lire le Secret le décode en une commande.", cmd: "kubectl get secret db -o jsonpath='{.data.password}' | base64 -d", m: "^kubectl get secret db -o jsonpath=.{\\.data\\.password}. \\| base64 -d$", title: "Décoder" },
    { say: "Le pod lit le Secret comme une variable d'environnement (`secretKeyRef`).", cmd: "kubectl apply -f pod.yaml", after: waitPod('appli'), z: { cluster: ["secret/db", "pod/appli"] }, title: "Utiliser" },
    { say: "Le conteneur voit la valeur déchiffrée.", cmd: "kubectl exec appli -- sh -c 'echo $DB_PASSWORD'", m: "^kubectl exec appli -- sh -c .+$", title: "Dans le conteneur" },
    { say: "**Piège** : un manifeste de Secret ne se commite jamais tel quel (base64 = clair). On utilise un coffre (Vault, gestionnaire du cloud) ou des outils comme Sealed Secrets / SOPS, et on active le chiffrement des Secrets au repos dans etcd." }
  ],
  recap: ["Secret = données sensibles ; valeur affichée en base64.", "Base64 est un encodage, pas un chiffrement.", "Ne pas commiter les secrets ; chiffrer au repos et utiliser un coffre."],
  quiz: [["Le base64 d'un Secret est-il chiffré ?", ["Non, simplement encodé", "Oui, en AES", "Oui, selon le cluster", "Oui avec RBAC"], "base64 -d suffit à le lire."], ["Comment un pod lit-il un Secret ?", ["secretKeyRef ou un volume", "Directement dans etcd", "Via le nom du pod", "Par DNS"], "Variable d'environnement ou fichier monté."]]
},
{
  t: "Volumes et PersistentVolumeClaim", goal: "Conserver des données au-delà de la vie d'un pod.",
  setup: `cat > pvc.yaml <<'EOF'
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: donnees
spec:
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: 1Gi
EOF
cat > pod.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: ecrivain
spec:
  containers:
    - name: c
      image: busybox:1.36
      command: ["sh", "-c", "echo 'archive importante' > /data/note.txt; sleep 3600"]
      volumeMounts:
        - name: stockage
          mountPath: /data
  volumes:
    - name: stockage
      persistentVolumeClaim:
        claimName: donnees
EOF`,
  init: { manifest: ["pvc.yaml", "pod.yaml"], cluster: [], reseau: [] },
  steps: [
    { say: "Le système de fichiers d'un conteneur disparaît avec lui. Pour garder des données, on utilise un **volume**. Un **PersistentVolumeClaim** (PVC) est une **demande de stockage** : « je veux 1 Gio » ; le cluster fournit un **PersistentVolume** qui y répond.", cmd: "cat pvc.yaml", title: "La demande" },
    { say: "On crée la demande. Le statut `Pending` est normal ici : avec la classe de stockage locale, le volume n'est créé qu'**au moment où un pod l'utilise** (`WaitForFirstConsumer`).", cmd: "kubectl apply -f pvc.yaml", z: { cluster: ["pvc/donnees (Pending)"] }, title: "Créer le PVC" },
    { say: "`kubectl get pvc` : en attente d'un pod consommateur.", cmd: "kubectl get pvc", title: "L'état" },
    { say: "On lance un pod qui monte ce PVC et y écrit un fichier.", cmd: "kubectl apply -f pod.yaml", after: waitPod('ecrivain'), z: { cluster: ["pvc/donnees (Bound)", "pod/ecrivain"] }, title: "Un pod l'utilise" },
    { say: "Le PVC est maintenant `Bound` : un volume lui est attribué.", cmd: "kubectl get pvc", title: "Lié" },
    { say: "On supprime le pod, puis on en lance un autre qui monte le même PVC : **les données sont toujours là**.", cmd: "kubectl delete pod ecrivain --wait=true && kubectl run lecteur --image=busybox:1.36 --restart=Never --overrides='{\"spec\":{\"containers\":[{\"name\":\"lecteur\",\"image\":\"busybox:1.36\",\"command\":[\"cat\",\"/data/note.txt\"],\"volumeMounts\":[{\"name\":\"s\",\"mountPath\":\"/data\"}]}],\"volumes\":[{\"name\":\"s\",\"persistentVolumeClaim\":{\"claimName\":\"donnees\"}}]}}'", m: "^kubectl delete pod ecrivain .+$", after: "kubectl wait --for=jsonpath='{.status.phase}'=Succeeded pod/lecteur --timeout=120s >/dev/null 2>&1", title: "Supprimer, relire" },
    { say: "Le journal du pod lecteur affiche le fichier écrit par l'ancien pod.", cmd: "kubectl logs lecteur", title: "Les données ont survécu" },
    { say: "**Piège** : supprimer un PVC peut supprimer les données (selon la `reclaimPolicy` du volume). Sauvegarde ce qui compte, et pour une base de données utilise un **StatefulSet** plutôt qu'un Deployment avec un PVC partagé." }
  ],
  recap: ["PVC = demande de stockage ; le cluster fournit un PersistentVolume.", "`WaitForFirstConsumer` : le volume n'est créé qu'à l'arrivée du pod.", "Les données survivent à la suppression du pod, pas forcément à celle du PVC."],
  quiz: [["Que demande un PVC ?", ["Une quantité de stockage", "Un nouveau nœud", "Un port réseau", "Un secret"], "Le cluster y répond avec un volume."], ["Que devient le contenu d'un volume quand le pod est supprimé ?", ["Il est conservé tant que le PVC existe", "Il est supprimé immédiatement", "Il est copié dans un ConfigMap", "Il passe en lecture seule"], "Le cycle de vie du PVC est indépendant du pod."]]
},
{
  t: "Sondes de santé : readiness et liveness", goal: "Faire savoir à Kubernetes quand un conteneur est prêt et quand il est bloqué.",
  setup: `cat > pod.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: sain
spec:
  containers:
    - name: nginx
      image: nginx:1.27
      readinessProbe:
        httpGet: { path: /, port: 80 }
        periodSeconds: 2
      livenessProbe:
        httpGet: { path: /, port: 80 }
        periodSeconds: 5
EOF
cat > casse.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: casse
spec:
  containers:
    - name: nginx
      image: nginx:1.27
      readinessProbe:
        httpGet: { path: /absent, port: 80 }
        periodSeconds: 2
EOF`,
  init: { manifest: ["pod.yaml", "casse.yaml"], cluster: [], reseau: [] },
  steps: [
    { say: "Un conteneur qui **tourne** n'est pas forcément **prêt** ni **sain**. Deux sondes : **readiness** (« puis-je recevoir du trafic ? » — sinon le pod est retiré des Services) et **liveness** (« suis-je encore vivant ? » — sinon il est redémarré).", cmd: "cat pod.yaml", title: "Lire" },
    { say: "Le pod sain devient `Ready` dès que la sonde répond.", cmd: "kubectl apply -f pod.yaml", after: waitPod('sain'), z: { cluster: ["pod/sain (Ready)"] }, title: "Un pod sain" },
    { say: "`READY 1/1` : prêt à recevoir du trafic.", cmd: "kubectl get pod sain", title: "Vérifier" },
    { say: "Un second pod déclare une sonde sur une page qui n'existe pas : le serveur répond 404, la sonde échoue.", cmd: "kubectl apply -f casse.yaml", after: "sleep 12", z: { cluster: ["pod/sain (Ready)", "pod/casse (Running, non prêt)"] }, title: "Un pod non prêt" },
    { say: "`Running` mais `READY 0/1` : le conteneur tourne, Kubernetes ne lui enverra **aucun trafic**.", cmd: "kubectl get pods", title: "Constater" },
    { say: "Les **événements** expliquent pourquoi.", cmd: "kubectl describe pod casse | grep -i readiness", m: "^kubectl describe pod casse( \\| grep .+)?$", max: 6, title: "Pourquoi ?" },
    { say: "**Piège** : une sonde liveness trop sévère (délai trop court, dépendance externe testée) provoque des redémarrages en cascade. Pour les applications lentes à démarrer, utilise une `startupProbe`. La readiness peut tester les dépendances, la liveness doit rester simple." }
  ],
  recap: ["Readiness : prêt à recevoir du trafic ; liveness : à redémarrer si bloqué.", "`READY 0/1` en `Running` = sonde de readiness en échec.", "`startupProbe` pour les démarrages lents ; liveness simple et indulgente."],
  quiz: [["Que fait Kubernetes d'un pod dont la readiness échoue ?", ["Le retire des Services (aucun trafic)", "Le redémarre", "Le supprime", "Le déplace"], "Il reste en vie mais ne reçoit plus de requêtes."], ["Quand redémarre-t-il un conteneur ?", ["Quand la liveness échoue", "Quand la readiness échoue", "Quand un service change", "Jamais"], "La liveness détecte les blocages."]]
},
{
  t: "Requests et limits : réserver et plafonner", goal: "Dimensionner CPU et mémoire d'un conteneur et comprendre les pods en attente.",
  setup: `cat > pod.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: dimensionne
spec:
  containers:
    - name: c
      image: nginx:1.27
      resources:
        requests: { cpu: 100m, memory: 64Mi }
        limits: { cpu: 500m, memory: 128Mi }
EOF
cat > gourmand.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: gourmand
spec:
  containers:
    - name: c
      image: nginx:1.27
      resources:
        requests: { cpu: "1000", memory: 1Gi }
EOF`,
  init: { manifest: ["pod.yaml", "gourmand.yaml"], cluster: [], reseau: [] },
  steps: [
    { say: "Deux notions par conteneur. Les **requests** sont la quantité **réservée** : le planificateur ne place un pod que sur un nœud qui peut l'honorer. Les **limits** sont le **plafond** : au-delà, le CPU est bridé, et la mémoire provoque l'arrêt du conteneur (`OOMKilled`). `100m` = 0,1 CPU ; `64Mi` = 64 Mio.", cmd: "cat pod.yaml", title: "Lire" },
    { say: "On applique le pod.", cmd: "kubectl apply -f pod.yaml", after: waitPod('dimensionne'), z: { cluster: ["pod/dimensionne (Burstable)"] }, title: "Appliquer" },
    { say: "Kubernetes classe chaque pod selon ses réservations : ici **Burstable** (requests inférieures aux limits). Les pods **Guaranteed** (requests = limits) sont les derniers sacrifiés en cas de manque de ressources ; les **BestEffort** (rien de déclaré) les premiers.", cmd: "kubectl get pod dimensionne -o jsonpath='{.status.qosClass}'", m: "^kubectl get pod dimensionne -o jsonpath=.{\\.status\\.qosClass}.$", title: "La classe de qualité" },
    { say: "Un pod qui réserve **1000 CPU et 1 Gio** ne peut être placé nulle part.", cmd: "kubectl apply -f gourmand.yaml", after: "sleep 4", z: { cluster: ["pod/dimensionne (Burstable)", "pod/gourmand (Pending)"] }, title: "Une demande irréaliste" },
    { say: "Il reste en `Pending`.", cmd: "kubectl get pods", title: "En attente" },
    { say: "Les événements disent pourquoi : `Insufficient cpu`.", cmd: "kubectl describe pod gourmand | grep -A3 Events", m: "^kubectl describe pod gourmand( \\| grep .+)?$", max: 6, title: "La raison" },
    { say: "**Piège** : sans requests, le planificateur ne sait pas où placer correctement ; sans limits mémoire, un pod peut affamer ses voisins. Des requests trop larges gaspillent le cluster, des limits CPU trop serrées ralentissent l'application sans erreur visible." }
  ],
  recap: ["requests = réservé (placement) ; limits = plafond (CPU bridé, mémoire → OOMKilled).", "QoS : Guaranteed, Burstable, BestEffort.", "`Pending` + `Insufficient cpu` = demande trop grande."],
  quiz: [["Que provoque un dépassement de la limite mémoire ?", ["Le conteneur est arrêté (OOMKilled)", "Il est bridé", "Rien", "Un nouveau nœud"], "La mémoire ne se bride pas, elle se coupe."], ["À quoi servent les requests ?", ["Au placement du pod sur un nœud", "À limiter le réseau", "À chiffrer", "À nommer le pod"], "Le planificateur les additionne par nœud."]]
},
{
  t: "Journaux et exécution dans un pod", goal: "Lire les logs d'un conteneur et exécuter des commandes à l'intérieur.",
  setup: `kubectl run web --image=nginx:1.27 >/dev/null
kubectl wait --for=condition=Ready pod/web --timeout=120s >/dev/null 2>&1`,
  init: { manifest: [], cluster: ["pod/web (nginx:1.27)"], reseau: [] },
  steps: [
    { say: "Le premier réflexe en cas de souci : lire les **journaux**. `kubectl logs` affiche ce que le conteneur a écrit sur sa sortie standard.", cmd: "kubectl logs web --tail=4", title: "Les logs" },
    { say: "`-f` suit en direct (Ctrl+C pour quitter), `--since=10m` borne dans le temps, et `-c nom` choisit un conteneur dans un pod qui en a plusieurs. `--previous` affiche les journaux du conteneur **précédent** après un redémarrage.", z: {} },
    { say: "`kubectl exec` lance une commande **dans** le conteneur. Après `--`, tout ce qui suit est la commande.", cmd: "kubectl exec web -- ls /usr/share/nginx/html", title: "Exécuter" },
    { say: "Pour un shell interactif : `kubectl exec -it web -- sh` (`-i` garde l'entrée ouverte, `-t` alloue un terminal). Sans terminal, on enchaîne les commandes avec `sh -c`.", cmd: "kubectl exec web -- sh -c 'hostname; cat /etc/os-release | head -n 2'", m: "^kubectl exec web -- sh -c .+$", title: "Plusieurs commandes" },
    { say: "`kubectl cp` copie un fichier entre le pod et ta machine (il s'appuie sur `tar` dans l'image).", cmd: "kubectl cp web:/etc/hostname ./hostname.txt && cat hostname.txt", m: "^kubectl cp web:/etc/hostname \\./hostname\\.txt( && cat hostname\\.txt)?$", title: "Copier" },
    { say: "**Piège** : modifier un conteneur « à chaud » avec `exec` ne persiste pas : à la recréation du pod, tout est perdu. Il sert au diagnostic, pas à la configuration. Les images minimales (distroless) n'ont même pas de shell : utilise `kubectl debug` pour y attacher un conteneur d'outils." }
  ],
  recap: ["`kubectl logs [-f] [--previous] [-c conteneur]`.", "`kubectl exec pod -- commande` ; `-it` pour un shell.", "`kubectl cp` copie des fichiers ; `kubectl debug` attache un conteneur d'outils."],
  quiz: [["Quelle option affiche les logs du conteneur précédent ?", ["--previous", "--old", "-p seulement", "--history"], "Utile après un CrashLoopBackOff."], ["À quoi sert `--` dans `kubectl exec pod -- cmd` ?", ["Séparer kubectl de la commande à lancer", "Annuler la commande", "Choisir le pod", "Activer un terminal"], "Tout ce qui suit est exécuté dans le conteneur."]]
},
{
  t: "Diagnostiquer : ImagePullBackOff et CrashLoopBackOff", goal: "Reconnaître les pannes classiques et trouver leur cause.",
  setup: `kubectl run mauvaise-image --image=nginx:version-inconnue >/dev/null
kubectl run plante --image=busybox:1.36 -- sh -c 'echo "démarrage"; echo "erreur : base injoignable" >&2; exit 1' >/dev/null
sleep 45`,
  init: { manifest: [], cluster: ["pod/mauvaise-image", "pod/plante"], reseau: [] },
  steps: [
    { say: "Deux pannes très fréquentes. On a lancé deux pods : l'un avec une image qui n'existe pas, l'autre avec un programme qui échoue au démarrage. Regardons leur état.", cmd: "kubectl get pods", title: "Le constat" },
    { say: "`ImagePullBackOff` / `ErrImagePull` : Kubernetes n'arrive pas à télécharger l'image (mauvais nom ou tag, registre privé sans identifiants). `CrashLoopBackOff` : le conteneur démarre, s'arrête, est relancé, avec des pauses de plus en plus longues.", z: {} },
    { say: "Pour la première panne, `describe` et ses **événements** indiquent la cause exacte.", cmd: "kubectl describe pod mauvaise-image | tail -n 6", m: "^kubectl describe pod mauvaise-image( \\| tail -n \\d+)?$", title: "Événements" },
    { say: "Pour la seconde, ce sont les **journaux** du conteneur qui expliquent : ils contiennent le dernier message avant l'arrêt. Après plusieurs redémarrages, `kubectl logs --previous` donne ceux du conteneur **précédent**.", cmd: "kubectl logs plante", title: "Les logs" },
    { say: "`kubectl get events` donne la chronologie de tout le namespace, triée par date.", cmd: "kubectl get events --sort-by=.lastTimestamp | tail -n 5", m: "^kubectl get events --sort-by=\\.lastTimestamp( \\| tail -n \\d+)?$", title: "La chronologie" },
    { say: "**Piège** : la méthode est toujours la même : `get` pour voir l'état, `describe` pour les événements, `logs` pour ce que dit l'application. Et un pod `Pending` n'est pas un échec de démarrage : c'est qu'il n'a pas pu être **placé** (ressources, taints, volume)." }
  ],
  recap: ["ImagePullBackOff : image introuvable ou inaccessible ; CrashLoopBackOff : le programme plante.", "Méthode : `get`, `describe` (événements), `logs [--previous]`.", "`get events --sort-by=.lastTimestamp` pour la chronologie."],
  quiz: [["Que signifie CrashLoopBackOff ?", ["Le conteneur plante et est relancé de plus en plus lentement", "L'image est introuvable", "Le pod est en attente", "Le nœud est plein"], "Il démarre puis s'arrête en boucle."], ["Où trouver la cause d'une image introuvable ?", ["Dans les événements de kubectl describe", "Dans les logs du conteneur", "Dans le Service", "Dans le ConfigMap"], "Le conteneur n'a jamais démarré : pas de logs."]]
},
{
  t: "Formater la sortie et générer du YAML", goal: "Extraire des champs précis et générer des manifestes plutôt que les écrire à la main.",
  setup: `kubectl create deployment web --image=nginx:1.27 --replicas=2 >/dev/null
kubectl rollout status deployment/web --timeout=120s >/dev/null`,
  init: { manifest: [], cluster: ["deployment/web (2 réplicas)"], reseau: [] },
  steps: [
    { say: "`kubectl explain` documente chaque champ d'un manifeste directement dans le terminal : l'aide-mémoire indispensable quand on écrit du YAML.", cmd: "kubectl explain deployment.spec.replicas", max: 10, title: "Documenter un champ" },
    { say: "`-o jsonpath` extrait un champ précis d'un objet : pratique dans un script.", cmd: "kubectl get deployment web -o jsonpath='{.spec.replicas}'", m: "^kubectl get deployment web -o jsonpath=.{\\.spec\\.replicas}.$", title: "Un champ" },
    { say: "`-o custom-columns` construit sa propre table.", cmd: "kubectl get pods -o custom-columns=NOM:.metadata.name,NOEUD:.spec.nodeName,IP:.status.podIP", m: "^kubectl get pods -o custom-columns=.+$", title: "Colonnes sur mesure" },
    { say: "Le meilleur raccourci : `--dry-run=client -o yaml` **génère** le manifeste d'une commande sans rien créer. On obtient un squelette valide à compléter.", cmd: "kubectl create deployment api --image=nginx:1.27 --replicas=3 --dry-run=client -o yaml", max: 24, title: "Générer un manifeste" },
    { say: "On enregistre le résultat dans un fichier, prêt à être versionné et appliqué.", cmd: "kubectl create deployment api --image=nginx:1.27 --dry-run=client -o yaml > api.yaml && head -n 8 api.yaml", m: "^kubectl create deployment api .+ > api\\.yaml( && head -n \\d+ api\\.yaml)?$", z: { manifest: ["api.yaml"] }, title: "Enregistrer" },
    { say: "**Piège** : `kubectl get -o yaml` d'un objet existant contient des champs gérés par le cluster (`status`, `resourceVersion`, `uid`…) qu'il faut retirer avant de réutiliser le manifeste. Pour partir d'un squelette propre, utilise `--dry-run=client`." }
  ],
  recap: ["`kubectl explain chemin.du.champ` documente les manifestes.", "`-o jsonpath` et `-o custom-columns` extraient des données.", "`--dry-run=client -o yaml` génère un manifeste sans rien créer."],
  quiz: [["Comment générer un manifeste sans créer l'objet ?", ["--dry-run=client -o yaml", "--no-create", "--print", "--template"], "Le résultat se redirige dans un fichier."], ["À quoi sert `kubectl explain` ?", ["Documenter les champs d'un objet", "Expliquer une erreur", "Lister les pods", "Traduire un manifeste"], "Il lit le schéma de l'API."]]
},
{
  t: "RBAC : qui a le droit de faire quoi", goal: "Donner des droits limités à un compte de service et les vérifier.",
  setup: `kubectl create serviceaccount lecteur >/dev/null
kubectl run web --image=nginx:1.27 >/dev/null`,
  init: { manifest: [], cluster: ["serviceaccount/lecteur"], reseau: [] },
  steps: [
    { say: "**RBAC** (Role-Based Access Control) décide qui peut faire quoi. Trois notions : un **Role** (une liste de permissions dans un namespace), un **sujet** (utilisateur, groupe ou ServiceAccount) et un **RoleBinding** qui relie les deux. Par défaut, un compte sans binding **ne peut rien faire**.", cmd: "kubectl auth can-i list pods --as=system:serviceaccount:demo:lecteur", title: "Avant" },
    { say: "On crée un Role qui n'autorise que la **lecture** des pods (`get`, `list`, `watch`).", cmd: "kubectl create role lecteur-pods --verb=get,list,watch --resource=pods", z: { cluster: ["serviceaccount/lecteur", "role/lecteur-pods (get, list, watch pods)"] }, title: "Créer le Role" },
    { say: "Le RoleBinding associe ce Role au ServiceAccount.", cmd: "kubectl create rolebinding lecteur-lit-les-pods --role=lecteur-pods --serviceaccount=demo:lecteur", z: { cluster: ["serviceaccount/lecteur", "role/lecteur-pods", "rolebinding → lecteur"] }, title: "Relier" },
    { say: "`kubectl auth can-i` teste une permission en se faisant passer pour un sujet (`--as`).", cmd: "kubectl auth can-i list pods --as=system:serviceaccount:demo:lecteur", title: "Peut-il lire ?" },
    { say: "Mais il ne peut pas supprimer : le **principe du moindre privilège**.", cmd: "kubectl auth can-i delete pods --as=system:serviceaccount:demo:lecteur", title: "Peut-il supprimer ?" },
    { say: "**Piège** : `ClusterRole` et `ClusterRoleBinding` valent pour **tout le cluster** : à utiliser avec grande prudence (et jamais `cluster-admin` pour une application). Vérifie les droits effectifs avec `kubectl auth can-i --list --as=...`." }
  ],
  recap: ["Role (permissions) + sujet + RoleBinding (lien).", "`kubectl auth can-i verbe ressource --as=...` teste un droit.", "Moindre privilège ; attention aux ClusterRole."],
  quiz: [["Que fait un RoleBinding ?", ["Relie un Role à un sujet", "Crée un utilisateur", "Chiffre un Secret", "Ouvre un port"], "Sans binding, le Role ne sert à rien."], ["Droits d'un nouveau ServiceAccount ?", ["Aucun (hors droits de base)", "Lecture seule", "Administrateur du namespace", "Tous"], "Il faut les lui accorder explicitement."]]
},
{
  t: "Où placer les pods : cordon, taints et drain", goal: "Contrôler le placement des pods et préparer la maintenance d'un nœud.",
  setup: `kubectl create deployment web --image=nginx:1.27 --replicas=1 >/dev/null
kubectl rollout status deployment/web --timeout=120s >/dev/null`,
  post: `kubectl uncordon noeud1 >/dev/null 2>&1; kubectl taint nodes noeud1 dedie- >/dev/null 2>&1`,
  init: { manifest: [], cluster: ["nœud noeud1 (planifiable)", "deployment/web (1 réplica)"], reseau: [] },
  steps: [
    { say: "Le **planificateur** (scheduler) choisit le nœud de chaque pod. On peut influencer son choix. D'abord pour la **maintenance** : `kubectl cordon` marque un nœud **non planifiable** (les pods existants restent, aucun nouveau n'arrive).", cmd: "kubectl cordon noeud1", z: { cluster: ["nœud noeud1 (SchedulingDisabled)", "deployment/web (1 réplica)"] }, title: "Cordon" },
    { say: "Le nœud affiche `SchedulingDisabled`.", cmd: "kubectl get nodes", title: "Constater" },
    { say: "Un nouveau pod ne trouve **aucun nœud** : il reste `Pending`. (Notre cluster n'en a qu'un, ce qui rend l'effet visible.)", cmd: "kubectl scale deployment web --replicas=2 && sleep 3 && kubectl get pods", m: "^kubectl scale deployment web --replicas=2 && .+$", z: { cluster: ["nœud noeud1 (SchedulingDisabled)", "pod/web-… Running", "pod/web-… Pending"] }, title: "Un pod en attente" },
    { say: "`kubectl uncordon` réactive le nœud : le pod en attente est placé.", cmd: "kubectl uncordon noeud1", after: waitDep('web'), z: { cluster: ["nœud noeud1 (planifiable)", "pod/web-… ×2 Running"] }, title: "Uncordon" },
    { say: "Une **taint** (souillure) repousse les pods qui ne la **tolèrent** pas : on réserve ainsi un nœud à des usages précis (GPU, base de données). Les pods qui la tolèrent (`tolerations`) peuvent y aller. En maintenance réelle, `kubectl drain noeud` évacue d'abord les pods avant l'arrêt.", cmd: "kubectl taint nodes noeud1 dedie=gpu:NoSchedule", z: { cluster: ["nœud noeud1 (taint dedie=gpu:NoSchedule)", "pod/web-… ×2 Running"] }, title: "Une taint" },
    { say: "On la retire avec le même nom suivi d'un tiret.", cmd: "kubectl taint nodes noeud1 dedie-", z: { cluster: ["nœud noeud1 (planifiable)", "pod/web-… ×2 Running"] }, title: "Retirer" },
    { say: "**Piège** : `drain` expulse les pods : sans `PodDisruptionBudget`, une maintenance peut couper trop de réplicas d'un coup. Et les DaemonSets ne s'évacuent pas (`--ignore-daemonsets`)." }
  ],
  recap: ["`cordon` / `uncordon` : interdire ou permettre de nouveaux pods sur un nœud.", "Taint (repousse) + toleration (accepte) réservent des nœuds.", "`drain` évacue avant maintenance ; protéger avec un PodDisruptionBudget."],
  quiz: [["Que fait `kubectl cordon` ?", ["Interdit de nouveaux pods sur le nœud", "Supprime les pods du nœud", "Redémarre le nœud", "Chiffre le nœud"], "Les pods existants continuent."], ["Comment un pod peut-il aller sur un nœud avec taint ?", ["Avec une toleration correspondante", "En changeant de nom", "En changeant de namespace", "Impossible"], "La toleration annule l'effet de la taint."]]
},
{
  t: "NetworkPolicy : filtrer le trafic entre pods", goal: "Restreindre qui peut parler à qui à l'intérieur du cluster.",
  setup: `kubectl run serveur --image=nginx:1.27 --labels=app=serveur >/dev/null
kubectl expose pod serveur --port=80 >/dev/null
kubectl wait --for=condition=Ready pod/serveur --timeout=120s >/dev/null 2>&1
cat > deny.yaml <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: tout-refuser
spec:
  podSelector: {}
  policyTypes: [Ingress]
EOF
cat > allow.yaml <<'EOF'
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: autoriser-clients
spec:
  podSelector:
    matchLabels: { app: serveur }
  ingress:
    - from:
        - podSelector:
            matchLabels: { role: client }
EOF`,
  init: { manifest: ["deny.yaml", "allow.yaml"], cluster: ["pod/serveur (app=serveur)"], reseau: ["service/serveur", "règles : tout est autorisé"] },
  steps: [
    { say: "Par défaut, **tous les pods peuvent parler à tous les autres**. Une **NetworkPolicy** restreint le trafic : dès qu'un pod est visé par une politique, tout ce qu'elle n'autorise pas est refusé. (Le cluster doit avoir un plugin réseau qui l'applique : c'est le cas ici.)", z: {} },
    { say: "Premier test : un pod client joint le serveur sans restriction.", cmd: "kubectl run client --image=busybox:1.36 --restart=Never --labels=role=client -- wget -qO- -T 3 http://serveur", after: "kubectl wait --for=jsonpath='{.status.phase}'=Succeeded pod/client --timeout=60s >/dev/null 2>&1", z: { reseau: ["service/serveur", "client → serveur : OK"] }, title: "Sans politique" },
    { say: "La réponse de nginx s'affiche.", cmd: "kubectl logs client | head -n 3", m: "^kubectl logs client( \\| head -n 3)?$", title: "OK" },
    { say: "On applique une politique qui **refuse tout trafic entrant** (`podSelector: {}` = tous les pods du namespace).", cmd: "kubectl apply -f deny.yaml", after: "kubectl delete pod client --wait=true >/dev/null 2>&1; sleep 3", z: { reseau: ["service/serveur", "politique : tout refuser (entrée)"] }, title: "Tout refuser" },
    { say: "Un nouveau client ne peut plus joindre le serveur : la connexion est refusée ou expire (selon le plugin réseau), au bout de 3 secondes au plus.", cmd: "kubectl run client --image=busybox:1.36 --restart=Never --labels=role=client -- wget -qO- -T 3 http://serveur", after: "kubectl wait --for=jsonpath='{.status.phase}'=Failed pod/client --timeout=60s >/dev/null 2>&1", title: "Refusé" },
    { say: "Le journal indique l'échec de connexion.", cmd: "kubectl logs client", title: "Le résultat" },
    { say: "On ajoute une politique qui **autorise** les pods portant le label `role=client` vers le serveur.", cmd: "kubectl apply -f allow.yaml", after: "kubectl delete pod client --wait=true >/dev/null 2>&1; sleep 3; kubectl run client --image=busybox:1.36 --restart=Never --labels=role=client -- wget -qO- -T 3 http://serveur >/dev/null; kubectl wait --for=jsonpath='{.status.phase}'=Succeeded pod/client --timeout=60s >/dev/null 2>&1", z: { reseau: ["service/serveur", "politique : tout refuser", "politique : autoriser role=client", "client → serveur : OK"] }, title: "Autoriser les clients" },
    { say: "Le client labellisé passe de nouveau.", cmd: "kubectl get pod client", title: "Vérifier" },
    { say: "**Piège** : une NetworkPolicy ne fait rien si le plugin réseau ne la gère pas, et elle ne contrôle pas le trafic sortant sans `policyTypes: [Egress]`. Commence par une règle « tout refuser » par namespace, puis ouvre les flux nécessaires." }
  ],
  recap: ["Sans politique, tout le trafic entre pods est autorisé.", "Une politique refuse tout ce qu'elle n'autorise pas pour les pods qu'elle vise.", "`tout refuser` puis ouvrir les flux nécessaires ; vérifier que le plugin réseau l'applique."],
  quiz: [["Que fait `podSelector: {}` ?", ["Vise tous les pods du namespace", "Ne vise aucun pod", "Vise le nœud", "Vise un service"], "Un sélecteur vide correspond à tout."], ["Comment autoriser un flux ?", ["Une NetworkPolicy avec ingress.from", "Un Service de type NodePort", "Un label sur le nœud", "Un Secret"], "La règle énumère qui a le droit d'entrer."]]
},
{
  t: "StatefulSet : des pods avec une identité", goal: "Déployer une application avec état dont chaque pod a un nom et un stockage stables.",
  setup: `cat > sts.yaml <<'EOF'
apiVersion: v1
kind: Service
metadata:
  name: bdd
spec:
  clusterIP: None
  selector:
    app: bdd
  ports:
    - port: 80
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: bdd
spec:
  serviceName: bdd
  replicas: 2
  selector:
    matchLabels: { app: bdd }
  template:
    metadata:
      labels: { app: bdd }
    spec:
      containers:
        - name: c
          image: nginx:1.27
          volumeMounts:
            - name: donnees
              mountPath: /data
  volumeClaimTemplates:
    - metadata:
        name: donnees
      spec:
        accessModes: [ReadWriteOnce]
        resources:
          requests:
            storage: 100Mi
EOF`,
  init: { manifest: ["sts.yaml"], cluster: [], reseau: [] },
  steps: [
    { say: "Un Deployment crée des pods **interchangeables**. Un **StatefulSet** crée des pods **numérotés et stables** (`bdd-0`, `bdd-1`), démarrés **dans l'ordre**, chacun avec **son propre volume** conservé s'il est recréé. C'est le choix pour une base de données ou un cluster (Kafka, etcd…).", cmd: "cat sts.yaml", max: 40, title: "Lire" },
    { say: "Un **Service sans IP** (`clusterIP: None`, dit *headless*) donne à chaque pod son propre nom DNS.", z: {} },
    { say: "On applique le tout et on attend que les deux pods soient prêts.", cmd: "kubectl apply -f sts.yaml", drop: /^Warning: spec\.SessionAffinity/, after: "kubectl rollout status statefulset/bdd --timeout=180s >/dev/null 2>&1", z: { cluster: ["statefulset/bdd", "pod/bdd-0", "pod/bdd-1", "pvc/donnees-bdd-0", "pvc/donnees-bdd-1"] }, title: "Appliquer" },
    { say: "Les pods ont des noms **prévisibles**, pas de suffixe aléatoire.", cmd: "kubectl get pods", title: "Des noms stables" },
    { say: "Chaque pod a **son** PVC, créé à partir du modèle `volumeClaimTemplates`.", cmd: "kubectl get pvc", title: "Un volume par pod" },
    { say: "Chaque pod est joignable par un nom DNS stable : `bdd-0.bdd`.", cmd: "kubectl exec bdd-0 -- getent hosts bdd-1.bdd", title: "Un nom DNS par pod" },
    { say: "**Piège** : supprimer un StatefulSet ne supprime **pas** ses PVC (volontairement, pour protéger les données). Et un StatefulSet seul ne gère pas la réplication de la base : c'est l'application (ou un opérateur) qui s'en charge." }
  ],
  recap: ["StatefulSet : pods numérotés, démarrage ordonné, volume dédié.", "`volumeClaimTemplates` crée un PVC par pod ; Service headless pour le DNS.", "Supprimer le StatefulSet garde les PVC."],
  quiz: [["Quel avantage du StatefulSet ?", ["Identité et stockage stables par pod", "Plus de CPU", "Pas besoin de Service", "Démarrage plus rapide"], "Les pods gardent leur nom et leur volume."], ["Que signifie `clusterIP: None` ?", ["Service headless : DNS direct vers les pods", "Service désactivé", "Accès extérieur", "Pas de port"], "Chaque pod a son enregistrement DNS."]]
},
{
  t: "DaemonSet : un pod par nœud", goal: "Exécuter un agent sur chaque nœud du cluster.",
  setup: `cat > ds.yaml <<'EOF'
apiVersion: apps/v1
kind: DaemonSet
metadata:
  name: agent
spec:
  selector:
    matchLabels: { app: agent }
  template:
    metadata:
      labels: { app: agent }
    spec:
      containers:
        - name: c
          image: busybox:1.36
          command: ["sh", "-c", "while true; do echo \\"agent sur $(hostname)\\"; sleep 30; done"]
EOF`,
  init: { manifest: ["ds.yaml"], cluster: ["nœud noeud1"], reseau: [] },
  steps: [
    { say: "Un **DaemonSet** garantit qu'**un pod** tourne sur **chaque nœud** (ou sur ceux qui correspondent à un sélecteur). Quand un nœud rejoint le cluster, son pod est créé ; quand il part, il disparaît. C'est le choix pour des agents : collecte de logs, supervision, plugin réseau, antivirus.", cmd: "cat ds.yaml", max: 24, title: "Lire" },
    { say: "On applique.", cmd: "kubectl apply -f ds.yaml", after: "kubectl rollout status daemonset/agent --timeout=120s >/dev/null 2>&1", z: { cluster: ["nœud noeud1", "daemonset/agent → pod/agent-… sur noeud1"] }, title: "Appliquer" },
    { say: "`DESIRED`, `CURRENT`, `READY` valent le **nombre de nœuds** (ici 1).", cmd: "kubectl get daemonset", title: "Le DaemonSet" },
    { say: "Le pod est placé sur le nœud : `-o wide` montre la colonne `NODE`.", cmd: "kubectl get pods -o wide", title: "Son pod" },
    { say: "Le pod de l'agent écrit son nom de nœud : il s'exécute bien sur `noeud1`.", cmd: "kubectl logs daemonset/agent", title: "Son journal" },
    { say: "**Piège** : sans `tolerations`, un DaemonSet ne s'exécute pas sur les nœuds avec taint (par exemple le plan de contrôle). Et un agent par nœud consomme des ressources partout : dimensionne-le avec soin (`resources`)." }
  ],
  recap: ["DaemonSet = un pod par nœud, créé et supprimé avec les nœuds.", "Usages : logs, supervision, réseau, sécurité.", "Penser aux tolerations et aux ressources."],
  quiz: [["Combien de pods un DaemonSet crée-t-il sur un cluster de 5 nœuds ?", ["Un par nœud, donc 5", "Un seul", "Autant que de réplicas demandés", "Aucun"], "Un par nœud correspondant."], ["Usage typique ?", ["Un agent de collecte de logs", "Une base de données", "Un job planifié", "Un site web"], "Il faut l'avoir partout."]]
},
{
  t: "Kustomize : un même manifeste pour plusieurs environnements", goal: "Adapter des manifestes à chaque environnement sans les dupliquer.",
  setup: `mkdir -p base overlays/prod
cat > base/deployment.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 1
  selector:
    matchLabels: { app: web }
  template:
    metadata:
      labels: { app: web }
    spec:
      containers:
        - name: nginx
          image: nginx:1.27
EOF
cat > base/kustomization.yaml <<'EOF'
resources:
  - deployment.yaml
EOF
cat > overlays/prod/kustomization.yaml <<'EOF'
resources:
  - ../../base
namePrefix: prod-
replicas:
  - name: web
    count: 3
labels:
  - pairs:
      env: prod
    includeSelectors: true
EOF`,
  init: { manifest: ["base/deployment.yaml", "base/kustomization.yaml", "overlays/prod/kustomization.yaml"], cluster: [], reseau: [] },
  steps: [
    { say: "Entre test et production, les manifestes se ressemblent à 90 % : seuls changent le nombre de réplicas, un préfixe, une étiquette… **Kustomize** (intégré à `kubectl`) part d'une **base** commune et applique des **surcouches** (*overlays*) par environnement, sans dupliquer de YAML ni utiliser de modèle.", cmd: "cat base/deployment.yaml", max: 24, title: "La base" },
    { say: "La surcouche `prod` référence la base et déclare ses différences : un préfixe de nom, 3 réplicas, une étiquette.", cmd: "cat overlays/prod/kustomization.yaml", title: "La surcouche" },
    { say: "`kubectl kustomize` **affiche** le résultat fusionné, sans rien appliquer : on relit avant d'agir.", cmd: "kubectl kustomize overlays/prod", max: 32, title: "Prévisualiser" },
    { say: "`kubectl apply -k` applique directement la surcouche.", cmd: "kubectl apply -k overlays/prod", after: "kubectl rollout status deployment/prod-web --timeout=120s >/dev/null 2>&1", z: { cluster: ["deployment/prod-web (3 réplicas)"] }, title: "Appliquer" },
    { say: "Le Deployment de production porte le préfixe et trois réplicas.", cmd: "kubectl get deployments", title: "Vérifier" },
    { say: "**Piège** : Kustomize modifie des manifestes existants ; **Helm**, l'autre outil courant, génère les manifestes à partir de modèles et d'un fichier de valeurs, et gère des « releases » installables et annulables. Les deux se combinent souvent avec un outil GitOps (Argo CD, Flux)." }
  ],
  recap: ["Base + overlays : un manifeste, plusieurs environnements.", "`kubectl kustomize dossier` prévisualise ; `kubectl apply -k dossier` applique.", "Kustomize patche du YAML ; Helm génère à partir de modèles."],
  quiz: [["Que contient une surcouche Kustomize ?", ["Les différences avec la base", "Une copie complète des manifestes", "Les images", "Les secrets"], "Elle référence la base et la modifie."], ["Quelle commande prévisualise sans appliquer ?", ["kubectl kustomize", "kubectl apply -k", "kubectl diff -f", "kubectl get -k"], "Elle affiche le YAML final."]]
}
];
