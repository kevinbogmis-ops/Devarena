// Kubernetes, leçons 27 à 33 (approfondissement).
const waitPod = (n) => `kubectl wait --for=condition=Ready pod/${n} --timeout=120s >/dev/null 2>&1`;
const waitDep = (n) => `kubectl rollout status deployment/${n} --timeout=120s >/dev/null 2>&1`;
const waitDone = (n) => `kubectl wait --for=jsonpath='{.status.phase}'=Succeeded pod/${n} --timeout=90s >/dev/null 2>&1`;
module.exports = [
{
  t: "Ingress : exposer des sites en HTTP par nom et par chemin", goal: "Router le trafic HTTP vers plusieurs services avec un seul point d'entrée.",
  setup: `kubectl create deployment web --image=nginx:1.27 >/dev/null
kubectl expose deployment web --port=80 >/dev/null
${waitDep('web')}`,
  init: { manifest: [], cluster: ["deployment/web", "service/web (ClusterIP)"], reseau: [] },
  steps: [
    { say: "Un Service `ClusterIP` n'est visible que dans le cluster, et un `NodePort` est peu pratique. Un **Ingress** décrit des règles HTTP (`demo.local` + chemin `/` vers tel service) ; un **contrôleur d'Ingress** (ici Traefik, livré avec k3s) les applique. Sans contrôleur, un Ingress ne fait rien. On liste les classes disponibles.", cmd: "kubectl get ingressclass", title: "Le contrôleur" },
    { say: "`kubectl create ingress` écrit la règle : le nom d'hôte `demo.local`, tous les chemins (`/*`), et le service cible `web` sur le port 80.", cmd: "kubectl create ingress web --class=traefik --rule=\"demo.local/*=web:80\"", m: "^kubectl create ingress web --class[= ]traefik --rule[= ].?demo\\.local/\\*=web:80.?$", z: { reseau: ["ingress/web : demo.local/* → service/web:80"] }, title: "Créer la règle" },
    { say: "`describe` montre les règles lues par le contrôleur : l'hôte, le chemin et, entre parenthèses, les IP des pods derrière le service.", cmd: "kubectl describe ingress web | head -n 16", m: "^kubectl describe ingress web( \\| head -n ?\\d+)?$", title: "Vérifier la règle" },
    { say: "Pour tester sans configurer de DNS, un pod appelle le contrôleur (service `traefik`, namespace `kube-system`) **en précisant l'en-tête `Host`**. C'est le nom d'hôte qui décide du routage.", cmd: "kubectl run test --image=busybox:1.36 --restart=Never -- wget -qO- -T 5 --header \"Host: demo.local\" http://traefik.kube-system", m: "^kubectl run test --image[= ]busybox(:1\\.36)? --restart[= ]Never -- wget .+$", title: "Appeler avec le bon nom" },
    { say: "Résultat : la page d'accueil de nginx, servie par le pod `web` à travers Traefik.", hidden: waitDone('test'), z: {} },
    { say: "On lit la réponse.", cmd: "kubectl logs test | head -n 4", m: "^kubectl logs test( \\| head -n ?\\d+)?$", title: "La réponse" },
    { say: "Avec un autre nom d'hôte, aucune règle ne correspond : Traefik répond **404**. Même adresse, autre nom, autre résultat.", cmd: "kubectl run test2 --image=busybox:1.36 --restart=Never -- wget -qO- -T 5 --header \"Host: inconnu.local\" http://traefik.kube-system", m: "^kubectl run test2 --image[= ]busybox(:1\\.36)? --restart[= ]Never -- wget .+$", title: "Un autre nom d'hôte" },
    { say: "On lit l'erreur renvoyée.", hidden: "kubectl wait --for=jsonpath='{.status.phase}'=Failed pod/test2 --timeout=60s >/dev/null 2>&1", z: {} },
    { say: "Voici le refus du contrôleur : `404 Not Found`.", cmd: "kubectl logs test2", title: "404" },
    { say: "**Piège** : l'Ingress n'expose que du **HTTP(S)**, et les annotations propres à chaque contrôleur ne sont pas portables. Le projet recommande désormais la **Gateway API** pour les nouveaux besoins, mais l'Ingress reste très répandu." }
  ],
  recap: ["Un Ingress décrit des règles HTTP (hôte, chemin → service) ; un contrôleur (Traefik, NGINX…) les applique.", "`kubectl create ingress nom --rule=\"hôte/chemin=service:port\"`.", "Le routage se fait sur l'en-tête `Host` : même IP, noms différents, services différents."],
  quiz: [["Que faut-il pour qu'un Ingress fonctionne ?", ["Un contrôleur d'Ingress", "Un NodePort", "Un volume", "Un secret TLS obligatoire"], "L'Ingress n'est qu'une description : le contrôleur fait le travail."], ["Comment un Ingress choisit-il le service ?", ["Selon l'hôte et le chemin de la requête", "Selon l'IP du client", "Au hasard", "Selon le namespace"], "Les règles associent hôte et chemin à un service."], ["Que renvoie le contrôleur quand aucune règle ne correspond ?", ["404", "200 avec la page par défaut du service", "Un redémarrage", "Une redirection HTTPS"], "Sans règle, la requête n'a pas de destination."]]
},
{
  t: "Mise à l'échelle automatique : HorizontalPodAutoscaler", goal: "Faire varier le nombre de pods selon la charge CPU.",
  setup: `cat > dep.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 1
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: nginx
          image: nginx:1.27
          resources:
            requests:
              cpu: 100m
            limits:
              cpu: 200m
EOF
kubectl apply -f dep.yaml >/dev/null
${waitDep('web')}`,
  init: { manifest: ["dep.yaml"], cluster: ["deployment/web (1 réplica)"], reseau: [] },
  steps: [
    { say: "Le **HorizontalPodAutoscaler** (HPA) ajoute ou retire des pods selon une mesure, le plus souvent le **CPU**. Il compare l'usage mesuré à la **demande** (`requests`) du pod : sans `requests.cpu`, il ne peut rien calculer. Voici un Deployment qui en déclare une.", cmd: "cat dep.yaml", max: 30, title: "Un Deployment avec requests" },
    { say: "`kubectl autoscale` crée le HPA : viser **50 % du CPU demandé**, entre 1 et 4 pods.", cmd: "kubectl autoscale deployment web --cpu=50% --min=1 --max=4", m: "^kubectl autoscale deployment web (--cpu[= ]|--cpu-percent[= ])50%? --min[= ]1 --max[= ]4$", z: { cluster: ["deployment/web (1 réplica)", "hpa/web : 50 % CPU, 1 à 4 pods"] }, title: "Créer l'autoscaler" },
    { say: "Le serveur de métriques met environ une minute à fournir les premières mesures. On attend qu'elles arrivent.", hidden: "for i in $(seq 1 40); do kubectl get hpa web -o jsonpath='{.status.currentMetrics[0].resource.current.averageUtilization}' 2>/dev/null | grep -q . && break; sleep 3; done", z: {} },
    { say: "`kubectl get hpa` affiche la mesure actuelle et la cible : `0%/50%` signifie que les pods n'utilisent presque rien, donc l'HPA reste au minimum (1 pod).", cmd: "kubectl get hpa web", title: "L'état de l'autoscaler" },
    { say: "`kubectl top` (alimenté par le serveur de métriques) montre la consommation réelle des pods : c'est la valeur que l'HPA compare à la demande de 100m.", cmd: "kubectl top pods", title: "La consommation mesurée" },
    { say: "La règle de calcul : `pods voulus = ceil(pods actuels × mesure ÷ cible)`. Si 1 pod utilisait 100 % de sa demande pour une cible de 50 %, il en faudrait 2. Pour descendre, l'HPA attend 5 minutes de calme (stabilisation), afin d'éviter les oscillations.", cmd: "kubectl get hpa web -o jsonpath='{.spec.minReplicas}-{.spec.maxReplicas}{\"\\n\"}'", m: "^kubectl get hpa web -o jsonpath=.+$", title: "Les bornes" },
    { say: "**Piège** : un HPA sur un Deployment dont les pods n'ont pas de `requests.cpu` affiche `<unknown>/50%` indéfiniment. Et si tu pilotes aussi `replicas` à la main ou dans ton YAML appliqué en continu, tu te bats contre l'autoscaler : retire `replicas` du manifeste quand un HPA gère le Deployment." }
  ],
  recap: ["Le HPA règle le nombre de pods d'après une mesure (CPU, mémoire, métriques personnalisées).", "Le pourcentage est relatif aux `requests` du pod : elles sont obligatoires.", "`kubectl autoscale deployment web --cpu=50% --min=1 --max=4` ; `kubectl get hpa` suit l'état."],
  quiz: [["Que compare le HPA pour le CPU ?", ["L'usage mesuré aux requests du pod", "L'usage aux limits", "Le nombre de pods au nombre de nœuds", "Le CPU du nœud à 100 %"], "Le pourcentage cible est calculé par rapport à la demande (requests)."], ["Pourquoi `<unknown>/50%` ?", ["Pas de requests.cpu ou métriques pas encore disponibles", "Le cluster est plein", "Le service est arrêté", "L'HPA est désactivé"], "Sans demande ou sans mesure, le calcul est impossible."], ["Pourquoi l'HPA attend-il avant de réduire ?", ["Pour éviter les oscillations", "Pour économiser le CPU", "Par défaut de métriques", "Pour sauvegarder les pods"], "Une fenêtre de stabilisation évite de monter/descendre sans cesse."]]
},
{
  t: "ResourceQuota et LimitRange : cadrer un namespace", goal: "Limiter ce qu'une équipe peut consommer et donner des valeurs par défaut aux pods.",
  setup: `cat > quota.yaml <<'EOF'
apiVersion: v1
kind: ResourceQuota
metadata:
  name: plafond
spec:
  hard:
    pods: "2"
    requests.cpu: "500m"
EOF
cat > limites.yaml <<'EOF'
apiVersion: v1
kind: LimitRange
metadata:
  name: defauts
spec:
  limits:
    - type: Container
      defaultRequest:
        cpu: 100m
      default:
        cpu: 200m
EOF`,
  init: { manifest: ["quota.yaml", "limites.yaml"], cluster: [], reseau: [] },
  steps: [
    { say: "Un **ResourceQuota** plafonne ce qu'un **namespace** entier peut consommer (nombre de pods, CPU et mémoire demandés, volumes…). Un **LimitRange** fixe des valeurs **par défaut** et des bornes pour chaque conteneur. Ici : 2 pods maximum et 500m de CPU demandé au total ; chaque conteneur reçoit 100m par défaut.", cmd: "cat quota.yaml limites.yaml", max: 30, title: "Les deux objets" },
    { say: "On les applique tous les deux.", cmd: "kubectl apply -f quota.yaml -f limites.yaml", m: "^kubectl apply -f quota\\.yaml -f limites\\.yaml$", z: { cluster: ["resourcequota/plafond", "limitrange/defauts"] }, title: "Appliquer" },
    { say: "Un pod créé **sans** ressources reçoit les valeurs du LimitRange : `kubectl run` ne précise rien, mais le pod a bien une demande de 100m et une limite de 200m.", cmd: "kubectl run a --image=nginx:1.27 && kubectl get pod a -o jsonpath='{.spec.containers[0].resources}{\"\\n\"}'", m: "^kubectl run a --image[= ]nginx(:1\\.27)? && kubectl get pod a -o jsonpath=.+$", z: { cluster: ["resourcequota/plafond", "limitrange/defauts", "pod/a"] }, title: "Valeurs par défaut injectées" },
    { say: "Un deuxième pod passe encore.", cmd: "kubectl run b --image=nginx:1.27", z: { cluster: ["resourcequota/plafond", "limitrange/defauts", "pod/a", "pod/b"] }, title: "Le deuxième pod" },
    { say: "Le troisième est **refusé** à la création : le quota de 2 pods est atteint. L'erreur précise la limite, ce qui est déjà utilisé et ce qui était demandé.", cmd: "kubectl run c --image=nginx:1.27", title: "Le quota bloque" },
    { say: "`describe quota` donne l'état de la consommation : ressource, utilisé, plafond.", cmd: "kubectl describe quota plafond", title: "La consommation du namespace" },
    { say: "**Piège** : avec un quota sur le CPU ou la mémoire, tout pod **sans** `requests`/`limits` est refusé... sauf si un LimitRange fournit des valeurs par défaut. C'est pourquoi les deux vont presque toujours ensemble." }
  ],
  recap: ["`ResourceQuota` : plafond de consommation d'un namespace (pods, CPU, mémoire…).", "`LimitRange` : valeurs par défaut et bornes par conteneur.", "Un quota sur CPU/mémoire impose des requests/limits : le LimitRange les fournit."],
  quiz: [["Que limite un ResourceQuota ?", ["La consommation totale d'un namespace", "Un seul pod", "Le débit réseau", "La taille d'une image"], "Il s'applique à l'ensemble du namespace."], ["À quoi sert un LimitRange ?", ["À donner des valeurs par défaut et des bornes aux conteneurs", "À limiter le nombre de namespaces", "À répartir les nœuds", "À chiffrer les secrets"], "Il remplit requests/limits quand elles manquent."], ["Que se passe-t-il quand le quota est atteint ?", ["La création est refusée", "Le pod démarre en Pending", "Un ancien pod est supprimé", "Le quota augmente"], "L'API refuse de créer l'objet qui dépasserait le plafond."]]
},
{
  t: "Init containers et sidecars", goal: "Préparer l'environnement avant l'application, et lui adjoindre un conteneur compagnon.",
  setup: `cat > init.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: appli
spec:
  initContainers:
    - name: preparer
      image: busybox:1.36
      command: ["sh", "-c", "echo 'configuration prête' > /donnees/config.txt; sleep 8"]
      volumeMounts:
        - name: partage
          mountPath: /donnees
  containers:
    - name: principal
      image: busybox:1.36
      command: ["sh", "-c", "cat /donnees/config.txt; sleep 3600"]
      volumeMounts:
        - name: partage
          mountPath: /donnees
  volumes:
    - name: partage
      emptyDir: {}
EOF
cat > sidecar.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: cote
spec:
  initContainers:
    - name: suivi
      image: busybox:1.36
      restartPolicy: Always
      command: ["sh", "-c", "touch /logs/app.log; tail -F /logs/app.log"]
      volumeMounts:
        - name: logs
          mountPath: /logs
  containers:
    - name: principal
      image: busybox:1.36
      command: ["sh", "-c", "i=0; while true; do echo \\"ligne $i\\" >> /logs/app.log; i=$((i+1)); sleep 1; done"]
      volumeMounts:
        - name: logs
          mountPath: /logs
  volumes:
    - name: logs
      emptyDir: {}
EOF`,
  init: { manifest: ["init.yaml", "sidecar.yaml"], cluster: [], reseau: [] },
  steps: [
    { say: "Un **init container** s'exécute **avant** les conteneurs applicatifs, jusqu'à son terme, dans l'ordre. Il sert à préparer le terrain : attendre une base de données, générer une configuration, ajuster des droits. Ici, il écrit un fichier dans un volume partagé, puis le conteneur principal le lit.", cmd: "cat init.yaml", max: 30, title: "Le pod avec init container" },
    { say: "On crée le pod et on regarde son état, **pendant** que l'init container travaille : `Init:0/1` signifie « 0 init container terminé sur 1 ».", cmd: "kubectl apply -f init.yaml && sleep 3 && kubectl get pod appli", m: "^kubectl apply -f init\\.yaml( && sleep \\d+ && kubectl get pod appli)?$", z: { cluster: ["pod/appli (Init:0/1)"] }, title: "Pendant l'initialisation" },
    { say: "On attend que le pod soit prêt, puis on relit son état : l'init container est terminé, le conteneur principal tourne.", hidden: waitPod('appli'), z: { cluster: ["pod/appli (Running)"] } },
    { say: "Le conteneur principal a bien lu le fichier préparé par l'init container, via le volume partagé.", cmd: "kubectl logs appli", title: "Le résultat" },
    { say: "Depuis Kubernetes 1.29, un **sidecar** est un init container avec `restartPolicy: Always` : il démarre **avant** l'application, reste actif **pendant** toute sa vie, et s'arrête **après**. Ici, un conteneur `suivi` lit en continu le fichier de journal écrit par l'application.", cmd: "kubectl apply -f sidecar.yaml", z: { cluster: ["pod/appli (Running)", "pod/cote (principal + sidecar suivi)"] }, title: "Un sidecar" },
    { say: "Le pod a deux conteneurs prêts : le sidecar compte parmi eux (`2/2`).", hidden: waitPod('cote') + "; sleep 3", z: {} },
    { say: "`kubectl get pod` affiche 2/2 ; les journaux du sidecar montrent les lignes écrites par l'application via le volume partagé.", cmd: "kubectl get pod cote && kubectl logs cote -c suivi --tail=3", m: "^kubectl get pod cote && kubectl logs cote -c suivi --tail[= ]3$", title: "Le sidecar à l'œuvre" },
    { say: "**Piège** : si un init container échoue, le pod reste bloqué en `Init:Error` ou `Init:CrashLoopBackOff` et l'application ne démarre jamais : regarde `kubectl logs pod -c nom-de-l-init`. Un init container ne sert qu'à la préparation ; pour une tâche permanente, c'est un sidecar." }
  ],
  recap: ["Les init containers s'exécutent avant l'application, un par un, jusqu'au succès.", "Un sidecar est un init container avec `restartPolicy: Always` : actif toute la vie du pod.", "Ils partagent des volumes (`emptyDir`) ; `kubectl logs pod -c conteneur` cible l'un d'eux."],
  quiz: [["Quand s'exécute un init container ?", ["Avant les conteneurs applicatifs, jusqu'à sa fin", "En parallèle de l'application", "Après l'application", "Seulement à la suppression"], "Les init containers s'exécutent séquentiellement avant le démarrage de l'application."], ["Comment déclare-t-on un sidecar natif ?", ["Un init container avec restartPolicy: Always", "Un second pod", "Un DaemonSet", "Un Job"], "Il démarre avant l'application et vit autant qu'elle."], ["Que signifie `Init:0/1` ?", ["0 init container terminé sur 1", "Un pod sur 1 est prêt", "Une erreur d'initialisation", "Un volume manquant"], "Le pod attend la fin de ses init containers."]]
},
{
  t: "Durcir un pod : securityContext et Pod Security", goal: "Retirer les privilèges inutiles d'un conteneur et faire refuser les pods trop permissifs.",
  setup: `cat > sur.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: sur
spec:
  securityContext:
    runAsNonRoot: true
    runAsUser: 1000
    runAsGroup: 1000
    seccompProfile:
      type: RuntimeDefault
  containers:
    - name: app
      image: busybox:1.36
      command: ["sleep", "3600"]
      securityContext:
        allowPrivilegeEscalation: false
        readOnlyRootFilesystem: true
        capabilities:
          drop: ["ALL"]
      volumeMounts:
        - name: tmp
          mountPath: /tmp
  volumes:
    - name: tmp
      emptyDir: {}
EOF`,
  init: { manifest: ["sur.yaml"], cluster: [], reseau: [] },
  steps: [
    { say: "Par défaut, un conteneur est trop permissif : il tourne souvent en **root**, peut écrire partout et garde des privilèges Linux. Le `securityContext` les retire : utilisateur non root, système de fichiers en **lecture seule**, **aucun** privilège (`capabilities: drop: [ALL]`), pas d'escalade.", cmd: "cat sur.yaml", max: 32, title: "Le pod durci" },
    { say: "On crée le pod et on attend qu'il soit prêt.", cmd: "kubectl apply -f sur.yaml", z: { cluster: ["pod/sur (non root, lecture seule)"] }, title: "Créer" },
    { say: "Le processus tourne bien avec l'identité 1000, et non root.", hidden: waitPod('sur'), z: {} },
    { say: "`id` confirme l'utilisateur du conteneur.", cmd: "kubectl exec sur -- id", title: "Qui suis-je ?" },
    { say: "Le système de fichiers racine est en **lecture seule** : écrire à la racine échoue, ce qui bloque la plupart des attaques qui déposent un fichier.", cmd: "kubectl exec sur -- touch /essai", title: "Écriture refusée" },
    { say: "Seuls les volumes montés explicitement sont inscriptibles : ici `/tmp`, un `emptyDir`.", cmd: "kubectl exec sur -- touch /tmp/ok && echo écrit", m: "^kubectl exec sur -- touch /tmp/ok( && echo écrit)?$", title: "Écriture autorisée dans /tmp" },
    { say: "Le namespace peut aussi **imposer** ces règles : le label `pod-security.kubernetes.io/enforce=restricted` active la norme « Restricted » du **Pod Security Admission** (intégrée à Kubernetes). Les pods qui ne la respectent pas sont refusés.", cmd: "kubectl label namespace demo pod-security.kubernetes.io/enforce=restricted", title: "Imposer la norme" },
    { say: "Un pod ordinaire (nginx en root, avec des privilèges) est maintenant **refusé** à la création, avec la liste de ce qui ne va pas.", cmd: "kubectl run root --image=nginx:1.27", title: "Un pod permissif est refusé" },
    { say: "Notre pod durci, lui, est accepté : on en crée un second sous un autre nom.", cmd: "sed 's/name: sur$/name: sur2/' sur.yaml | kubectl apply -f -", m: "^sed .+ sur\\.yaml \\| kubectl apply -f -$", title: "Un pod conforme passe" },
    { say: "**Piège** : `runAsNonRoot` échoue si l'image est construite pour root et ne définit pas d'utilisateur (`CreateContainerConfigError`). Prépare l'image avec une instruction `USER`. Et `readOnlyRootFilesystem` casse les applications qui écrivent dans `/var` ou `/tmp` : monte un `emptyDir` aux bons endroits." }
  ],
  recap: ["`securityContext` : `runAsNonRoot`, `readOnlyRootFilesystem`, `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`.", "Pod Security Admission : le label `pod-security.kubernetes.io/enforce=<niveau>` sur le namespace.", "Niveaux : `privileged`, `baseline`, `restricted`."],
  quiz: [["Que fait `readOnlyRootFilesystem: true` ?", ["Interdit l'écriture à la racine du conteneur", "Chiffre le disque", "Supprime les volumes", "Interdit le réseau"], "Seuls les volumes montés restent inscriptibles."], ["Comment faire refuser les pods trop permissifs dans un namespace ?", ["Label pod-security.kubernetes.io/enforce=restricted", "Un ResourceQuota", "Une NetworkPolicy", "Un LimitRange"], "Le Pod Security Admission applique le niveau choisi."], ["Pourquoi `capabilities: drop: [ALL]` ?", ["Retirer tous les privilèges Linux inutiles", "Supprimer les capacités réseau du cluster", "Désactiver le noyau", "Limiter la mémoire"], "On ne rajoute ensuite que celles qui sont nécessaires."]]
},
{
  t: "Placer un pod : nodeSelector et labels de nœud", goal: "Imposer qu'un pod tourne sur certains nœuds, et comprendre un pod bloqué en Pending.",
  setup: `cat > rapide.yaml <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: rapide
spec:
  nodeSelector:
    disktype: ssd
  containers:
    - name: app
      image: nginx:1.27
EOF`,
  post: "kubectl label node noeud1 disktype- >/dev/null 2>&1",
  init: { manifest: ["rapide.yaml"], cluster: ["node/noeud1"], reseau: [] },
  steps: [
    { say: "Le planificateur place les pods sur un nœud libre. Pour **imposer** un type de nœud (disque SSD, GPU, zone), on utilise les **labels** : le pod demande un label avec `nodeSelector`, et seuls les nœuds qui le portent sont éligibles. Ce pod exige `disktype=ssd`.", cmd: "cat rapide.yaml", title: "Le pod exigeant" },
    { say: "On le crée. Aucun nœud ne porte ce label pour l'instant.", cmd: "kubectl apply -f rapide.yaml", z: { cluster: ["node/noeud1", "pod/rapide (Pending)"] }, title: "Créer" },
    { say: "Le pod reste en `Pending` : le planificateur n'a trouvé aucun nœud éligible.", cmd: "kubectl get pod rapide", title: "Bloqué en Pending" },
    { say: "`describe` explique pourquoi, dans les **événements** : `FailedScheduling`, avec le nombre de nœuds écartés et la raison.", cmd: "kubectl describe pod rapide | tail -n 4", m: "^kubectl describe pod rapide( \\| tail -n ?\\d+)?$", title: "Lire la raison" },
    { say: "On pose le label sur le nœud : il devient éligible et le pod est planifié aussitôt.", cmd: "kubectl label node noeud1 disktype=ssd", z: { cluster: ["node/noeud1 (disktype=ssd)", "pod/rapide (Running)"] }, title: "Étiqueter le nœud" },
    { say: "Le pod démarre sur `noeud1`.", hidden: waitPod('rapide'), z: {} },
    { say: "`-o wide` ajoute la colonne du nœud d'exécution.", cmd: "kubectl get pod rapide -o wide", title: "Où tourne-t-il ?" },
    { say: "**Piège** : `nodeSelector` est strict (tout ou rien). Pour exprimer une **préférence** (« plutôt SSD »), utilise `nodeAffinity` avec `preferredDuringSchedulingIgnoredDuringExecution`. Et un pod déjà planifié n'est pas déplacé si on retire le label : la règle ne s'applique qu'au moment du placement." }
  ],
  recap: ["`nodeSelector` impose des labels de nœud ; sans nœud éligible, le pod reste `Pending`.", "`describe pod` (événements `FailedScheduling`) donne la raison.", "`kubectl label node nom clé=valeur` ; `nodeAffinity` exprime des préférences."],
  quiz: [["Pourquoi un pod reste-t-il Pending avec un nodeSelector ?", ["Aucun nœud ne porte le label demandé", "L'image est introuvable", "Le service est absent", "Le namespace est plein"], "Les événements FailedScheduling l'indiquent."], ["Où lire la raison d'un Pending ?", ["Les événements de kubectl describe pod", "kubectl logs du pod", "kubectl top", "kubectl get nodes"], "Le planificateur y consigne son refus."], ["Comment exprimer « de préférence SSD » ?", ["nodeAffinity en mode preferred", "nodeSelector", "Un taint", "Un quota"], "L'affinité préférée n'est pas bloquante."]]
},
{
  t: "Modifier sans réécrire : set image, patch, annotate, diff", goal: "Changer un objet existant à la volée, et prévisualiser une modification avant de l'appliquer.",
  setup: `cat > dep.yaml <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
spec:
  replicas: 1
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
        - name: nginx
          image: nginx:1.27
EOF
kubectl apply -f dep.yaml >/dev/null
${waitDep('web')}`,
  init: { manifest: ["dep.yaml"], cluster: ["deployment/web (nginx:1.27, 1 réplica)"], reseau: [] },
  steps: [
    { say: "Pour un changement ponctuel, inutile de rééditer le fichier. `kubectl set image` change l'image d'un conteneur : cela déclenche une mise à jour progressive.", cmd: "kubectl set image deployment/web nginx=nginx:1.28", m: "^kubectl set image deployment/web nginx=nginx:1\\.28$", z: { cluster: ["deployment/web (nginx:1.28, 1 réplica)"] }, title: "Changer l'image" },
    { say: "`kubectl patch` applique une modification partielle, exprimée en JSON : ici, passer à 2 réplicas.", cmd: "kubectl patch deployment web -p '{\"spec\":{\"replicas\":2}}'", m: "^kubectl patch deployment web -p .\\{\"spec\":\\{\"replicas\":2\\}\\}.$", z: { cluster: ["deployment/web (nginx:1.28, 2 réplicas)"] }, title: "Patcher" },
    { say: "`annotate` (et `label`) ajoutent des métadonnées sans toucher au reste : une annotation sert à documenter ou à configurer un outil.", cmd: "kubectl annotate deployment web contact=equipe-infra", title: "Annoter" },
    { say: "On attend la fin du déploiement, puis on **compare le fichier au cluster**.", hidden: waitDep('web'), z: {} },
    { say: "`kubectl diff -f fichier` montre ce qui **changerait** si on appliquait le fichier : ici, le cluster a dérivé (image 1.28, 2 réplicas) par rapport à `dep.yaml`. Rien n'est modifié.", cmd: "kubectl diff -f dep.yaml | grep -E '^[+-] '", drop: /generation:/, m: "^kubectl diff -f dep\\.yaml( \\| grep .+)?$", title: "Prévisualiser l'écart" },
    { say: "`kubectl rollout restart` relance les pods sans changer le modèle : pratique pour recharger une configuration lue au démarrage.", cmd: "kubectl rollout restart deployment/web", title: "Redémarrer" },
    { say: "**Piège** : ces modifications **dérivent** du fichier versionné. Au prochain `kubectl apply -f dep.yaml`, l'image repasse à 1.27 et les réplicas à 1. Pour que le changement survive, reporte-le dans le fichier (c'est le principe du GitOps). Et `kubectl edit` ouvre un éditeur : à éviter dans un script." }
  ],
  recap: ["`kubectl set image`, `patch`, `annotate`, `label`, `scale` modifient un objet existant.", "`kubectl diff -f fichier` prévisualise l'écart sans rien changer.", "`kubectl rollout restart` relance les pods d'un Deployment."],
  quiz: [["Que montre `kubectl diff -f dep.yaml` ?", ["Ce qui changerait si on appliquait le fichier", "L'historique des révisions", "Les journaux du pod", "L'état des nœuds"], "Il compare le fichier à l'état courant, sans modifier le cluster."], ["Quel risque présente une modification à la volée ?", ["Elle dérive du fichier versionné", "Elle supprime le Deployment", "Elle bloque le réseau", "Elle chiffre l'image"], "Le prochain apply du fichier l'annule."], ["Comment recharger les pods sans changer le modèle ?", ["kubectl rollout restart", "kubectl scale 0", "kubectl delete namespace", "kubectl patch image"], "Le redémarrage progressif recrée les pods."]]
}
];
