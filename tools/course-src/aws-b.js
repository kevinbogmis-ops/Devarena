// AWS, leçons 14 à 26 (AWS CLI contre l'émulateur moto).
const NET = `VPC_ID=$(aws ec2 create-vpc --cidr-block 10.0.0.0/16 --query 'Vpc.VpcId' --output text)
SUBNET_ID=$(aws ec2 create-subnet --vpc-id $VPC_ID --cidr-block 10.0.1.0/24 --query 'Subnet.SubnetId' --output text)
SG_ID=$(aws ec2 create-security-group --group-name web --description Web --vpc-id $VPC_ID --query 'GroupId' --output text)
AMI=$(aws ec2 describe-images --query 'Images[0].ImageId' --output text)`;
module.exports = [
{
  t: "EC2 : lancer une instance", goal: "Créer un serveur virtuel et le retrouver.",
  setup: NET,
  init: { compte: [], ressources: [], reseau: ["vpc 10.0.0.0/16", "subnet 10.0.1.0/24", "sg/web"] },
  steps: [
    { say: "**EC2** (Elastic Compute Cloud) loue des **serveurs virtuels** appelés **instances**. Une instance est créée à partir d'une **AMI** (image : système + logiciels), d'un **type** (taille : CPU et mémoire, par exemple `t3.micro`), d'un **sous-réseau** et d'un ou plusieurs **groupes de sécurité**. Tu paies à la seconde tant qu'elle tourne." },
    { say: "On repère une AMI disponible. Dans un vrai compte, on choisit l'AMI officielle d'un système précis (Amazon Linux, Ubuntu…).", cmd: "echo $AMI", title: "L'image" },
    { say: "`run-instances` lance l'instance. On renseigne l'image, le type, le sous-réseau, le groupe de sécurité et un nom (tag).", cmd: "INSTANCE_ID=$(aws ec2 run-instances --image-id $AMI --instance-type t3.micro --subnet-id $SUBNET_ID --security-group-ids $SG_ID --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=web-1}]' --query 'Instances[0].InstanceId' --output text)", z: { ressources: ["ec2 web-1 (t3.micro)"] }, title: "Lancer" },
    { say: "L'identifiant (`i-…`) désigne l'instance.", cmd: "echo $INSTANCE_ID", title: "Son identifiant" },
    { say: "`describe-instances` lit l'état. On extrait quelques champs utiles : identifiant, type, état, adresse privée.", cmd: "aws ec2 describe-instances --instance-ids $INSTANCE_ID --query 'Reservations[].Instances[].[InstanceType,State.Name,PrivateIpAddress]' --output text", title: "L'état" },
    { say: "L'adresse privée est tirée de la plage du sous-réseau (`10.0.1.x`).", z: {} },
    { say: "**Piège** : une instance qui tourne **coûte** ; on oublie facilement des instances de test. Ajoute toujours des **tags** (`Name`, `Owner`, `Env`) pour les retrouver, et pose un budget d'alerte. Une instance **arrêtée** ne coûte plus le calcul, mais ses volumes restent facturés." }
  ],
  recap: ["Instance = AMI + type + sous-réseau + groupe de sécurité.", "`run-instances`, `describe-instances` avec `--query`.", "Tags et budget pour ne rien oublier."],
  quiz: [["Que définit une AMI ?", ["L'image système de départ", "La taille de l'instance", "Le réseau", "Le prix"], "Le type définit CPU et mémoire."], ["Une instance arrêtée coûte-t-elle encore ?", ["Ses volumes oui, le calcul non", "Plus rien", "Tout", "Seulement le réseau"], "Le stockage reste facturé."]]
},
{
  t: "EC2 : démarrer, arrêter, résilier", goal: "Gérer le cycle de vie d'une instance et comprendre les états.",
  setup: `${NET}
INSTANCE_ID=$(aws ec2 run-instances --image-id $AMI --instance-type t3.micro --subnet-id $SUBNET_ID --security-group-ids $SG_ID --query 'Instances[0].InstanceId' --output text)`,
  init: { compte: [], ressources: ["ec2 web-1 (running)"], reseau: [] },
  steps: [
    { say: "Une instance passe par des **états** : `pending` (démarrage), `running` (en service, facturée), `stopping` puis `stopped` (arrêtée : plus de facturation du calcul), `shutting-down` puis `terminated` (supprimée, irréversible)." },
    { say: "On arrête l'instance : les disques sont conservés, l'adresse IP publique (si elle n'est pas fixe) est perdue.", cmd: "aws ec2 stop-instances --instance-ids $INSTANCE_ID --query 'StoppingInstances[].CurrentState.Name' --output text", z: { ressources: ["ec2 web-1 (stopped)"] }, title: "Arrêter" },
    { say: "On redémarre : retour à `pending` puis `running`.", cmd: "aws ec2 start-instances --instance-ids $INSTANCE_ID --query 'StartingInstances[].CurrentState.Name' --output text", z: { ressources: ["ec2 web-1 (running)"] }, title: "Redémarrer" },
    { say: "`describe-instance-status` ne signale que les instances en service (`--include-all-instances` pour toutes).", cmd: "aws ec2 describe-instances --instance-ids $INSTANCE_ID --query 'Reservations[].Instances[].State.Name' --output text", title: "L'état actuel" },
    { say: "`terminate-instances` **supprime** l'instance définitivement (et ses volumes marqués « supprimer à la résiliation »).", cmd: "aws ec2 terminate-instances --instance-ids $INSTANCE_ID --query 'TerminatingInstances[].CurrentState.Name' --output text", z: { ressources: ["ec2 web-1 (terminated)"] }, title: "Résilier" },
    { say: "**Piège** : **stopper** n'est pas **résilier** : la résiliation est irréversible. Active la **protection contre la résiliation** (`--disable-api-termination`) sur les instances importantes, et sauvegarde avant d'agir." }
  ],
  recap: ["États : pending, running, stopped, terminated.", "`stop-instances`, `start-instances`, `terminate-instances`.", "Stopper ≠ résilier ; protection contre la résiliation."],
  quiz: [["Quelle opération est irréversible ?", ["terminate", "stop", "start", "reboot"], "Les données du volume racine disparaissent par défaut."], ["Une instance stoppée…", ["Ne facture plus le calcul", "Ne coûte rien du tout", "Est supprimée", "Garde son IP publique"], "Les disques restent facturés."]]
},
{
  t: "EBS : volumes et instantanés", goal: "Gérer le stockage bloc d'une instance et le sauvegarder.",
  setup: `aws ec2 create-vpc --cidr-block 10.0.0.0/16 >/dev/null`,
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "**EBS** (Elastic Block Store) fournit des **disques** réseau pour les instances EC2 : ils survivent à l'arrêt de l'instance. On les **détache** d'une instance pour les rattacher à une autre. Un **instantané** (*snapshot*) est une sauvegarde d'un volume à un instant donné, stockée de façon incrémentale dans S3." },
    { say: "On crée un volume de 20 Gio dans une zone de disponibilité (il ne peut être rattaché qu'à une instance de **la même zone**).", cmd: "VOL_ID=$(aws ec2 create-volume --availability-zone eu-west-3a --size 20 --volume-type gp3 --query 'VolumeId' --output text)", z: { ressources: ["volume 20 Gio gp3 (eu-west-3a)"] }, title: "Créer un volume" },
    { say: "`describe-volumes` donne sa taille, son type, son état (`available` = non rattaché).", cmd: "aws ec2 describe-volumes --volume-ids $VOL_ID --query 'Volumes[].[Size,VolumeType,State,AvailabilityZone]' --output text", title: "Le volume" },
    { say: "On prend un instantané : sauvegarde incrémentale, rapide à créer.", cmd: "SNAP_ID=$(aws ec2 create-snapshot --volume-id $VOL_ID --description \"avant mise à jour\" --query 'SnapshotId' --output text)", z: { ressources: ["volume 20 Gio gp3 (eu-west-3a)", "snapshot « avant mise à jour »"] }, title: "Sauvegarder" },
    { say: "On le retrouve.", cmd: "aws ec2 describe-snapshots --snapshot-ids $SNAP_ID --query 'Snapshots[].[VolumeSize,State,Description]' --output text", title: "Le snapshot" },
    { say: "Pour restaurer, on crée un **nouveau volume à partir de l'instantané** (jamais « on remet l'ancien »).", cmd: "aws ec2 create-volume --availability-zone eu-west-3a --snapshot-id $SNAP_ID --query 'Size' --output text", z: { ressources: ["volume 20 Gio gp3 (eu-west-3a)", "snapshot « avant mise à jour »", "volume restauré 20 Gio"] }, title: "Restaurer" },
    { say: "**Piège** : un volume **non rattaché** (`available`) continue d'être facturé : repère-les (`--filters Name=status,Values=available`) et supprime-les. Un instantané n'est pas un archivage à vie : prévois une rétention (AWS Backup, Data Lifecycle Manager)." }
  ],
  recap: ["Volume EBS : disque réseau, lié à une zone.", "`create-volume`, `create-snapshot`, restaurer = nouveau volume depuis le snapshot.", "Volumes orphelins facturés : les chasser."],
  quiz: [["Où un volume EBS peut-il être attaché ?", ["À une instance de la même zone", "À n'importe quelle région", "À plusieurs régions", "À un bucket"], "Il est lié à sa zone."], ["Comment restaurer un snapshot ?", ["Créer un volume depuis le snapshot", "Le rattacher directement", "Le copier dans S3", "Redémarrer l'instance"], "Le snapshot lui-même reste inchangé."]]
},
{
  t: "DynamoDB : une base clé-valeur managée", goal: "Créer une table, écrire et lire des éléments.",
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "**DynamoDB** est une base **NoSQL** managée : pas de serveur à administrer, latence de quelques millisecondes, montée en charge automatique. On y stocke des **éléments** (*items*) identifiés par une **clé primaire** dans des **tables**. Pas de jointures : on pense ses accès avant de concevoir la table." },
    { say: "On crée une table de joueurs, clé primaire `joueur` (chaîne). `PAY_PER_REQUEST` facture à l'usage, sans dimensionner la capacité.", cmd: "aws dynamodb create-table --table-name scores --attribute-definitions AttributeName=joueur,AttributeType=S --key-schema AttributeName=joueur,KeyType=HASH --billing-mode PAY_PER_REQUEST --query 'TableDescription.[TableName,TableStatus]' --output text", z: { ressources: ["dynamodb scores (clé : joueur)"] }, title: "Créer la table" },
    { say: "`put-item` écrit un élément. Chaque valeur porte son **type** : `S` (chaîne), `N` (nombre, écrit entre guillemets).", cmd: "aws dynamodb put-item --table-name scores --item '{\"joueur\": {\"S\": \"alice\"}, \"score\": {\"N\": \"4200\"}}'", m: "^aws dynamodb put-item --table-name scores --item .+$", z: { ressources: ["dynamodb scores (clé : joueur)", "item alice : 4200"] }, title: "Écrire" },
    { say: "`get-item` lit un élément **par sa clé** : l'accès le plus rapide.", cmd: "aws dynamodb get-item --table-name scores --key '{\"joueur\": {\"S\": \"alice\"}}'", m: "^aws dynamodb get-item --table-name scores --key .+$", title: "Lire par clé" },
    { say: "On ajoute un second joueur, puis `scan` parcourt **toute** la table (coûteux sur de gros volumes).", cmd: "aws dynamodb put-item --table-name scores --item '{\"joueur\": {\"S\": \"bob\"}, \"score\": {\"N\": \"3100\"}}' && aws dynamodb scan --table-name scores --query 'Items[].[joueur.S,score.N]' --output text", m: "^aws dynamodb put-item --table-name scores --item .+$", title: "Parcourir" },
    { say: "**Piège** : `scan` lit **chaque élément** et se facture en conséquence : préfère `query` sur la clé, et conçois la clé pour tes requêtes. Une table sans clé de partition bien répartie crée des **partitions chaudes** qui limitent le débit." }
  ],
  recap: ["DynamoDB : NoSQL clé-valeur managé, facturation à l'usage possible.", "`create-table`, `put-item`, `get-item`, `scan`/`query`.", "Concevoir la clé pour les accès ; éviter les scans."],
  quiz: [["Quel accès est le plus efficace ?", ["get-item par clé primaire", "scan", "Un filtre sans clé", "Un export"], "Le scan lit tout."], ["Peut-on faire des jointures ?", ["Non, il faut modéliser pour les accès", "Oui comme en SQL", "Oui avec scan", "Oui via IAM"], "Les données se dénormalisent."]]
},
{
  t: "SQS : une file de messages", goal: "Découpler deux applications avec une file d'attente.",
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "**SQS** (Simple Queue Service) est une **file d'attente** managée. Un **producteur** dépose des messages, un **consommateur** les lit quand il peut : si le consommateur est en panne ou surchargé, les messages **attendent** au lieu d'être perdus. C'est la brique du **découplage** entre composants." },
    { say: "On crée la file.", cmd: "QUEUE_URL=$(aws sqs create-queue --queue-name commandes --query 'QueueUrl' --output text)", z: { ressources: ["sqs commandes (vide)"] }, title: "Créer la file" },
    { say: "Chaque file a une URL qui sert à toutes les opérations.", cmd: "echo $QUEUE_URL", title: "L'URL" },
    { say: "Le producteur envoie un message.", cmd: "aws sqs send-message --queue-url $QUEUE_URL --message-body \"commande 1042 : 3 articles\" --query 'MessageId' --output text >/dev/null && echo envoyé", m: "^aws sqs send-message .+$", z: { ressources: ["sqs commandes (1 message)"] }, title: "Envoyer" },
    { say: "Le consommateur lit. Le message devient **invisible** pour les autres consommateurs le temps de son traitement (le **délai de visibilité** vaut 30 secondes par défaut, 12 heures au maximum : s'il expire avant la suppression, le message réapparaît).", cmd: "MSG=$(aws sqs receive-message --queue-url $QUEUE_URL --output json); echo $MSG | jq -r '.Messages[0].Body'", m: "^MSG=\\$\\(aws sqs receive-message .+$", title: "Recevoir" },
    { say: "Après traitement réussi, il **supprime** le message grâce à son *receipt handle* : sinon il réapparaît et sera retraité.", cmd: "aws sqs delete-message --queue-url $QUEUE_URL --receipt-handle $(echo $MSG | jq -r '.Messages[0].ReceiptHandle') && echo supprimé", m: "^aws sqs delete-message .+$", z: { ressources: ["sqs commandes (vide)"] }, title: "Supprimer" },
    { say: "**Piège** : SQS garantit une livraison **au moins une fois** : un message peut arriver **deux fois**, donc le traitement doit être **idempotent**. Configure une **file de lettres mortes** (DLQ) pour les messages qui échouent sans cesse, et choisis `FIFO` si l'ordre compte." }
  ],
  recap: ["SQS : file managée qui découple producteur et consommateur.", "`send-message`, `receive-message`, `delete-message`.", "Au moins une fois : traitement idempotent, DLQ, FIFO si besoin d'ordre."],
  quiz: [["Que se passe-t-il si le consommateur ne supprime pas le message ?", ["Il réapparaît après le délai de visibilité", "Il est perdu", "Il est dupliqué dans S3", "Il bloque la file"], "C'est le mécanisme de reprise."], ["Garantie de livraison standard ?", ["Au moins une fois", "Exactement une fois", "Au plus une fois", "Aucune"], "Il faut donc être idempotent."]]
},
{
  t: "SNS : publier et s'abonner", goal: "Diffuser un événement vers plusieurs destinataires.",
  setup: `QUEUE_URL=$(aws sqs create-queue --queue-name notif --query 'QueueUrl' --output text)`,
  init: { compte: [], ressources: ["sqs notif"], reseau: [] },
  steps: [
    { say: "**SNS** (Simple Notification Service) est un service de **publication/abonnement** : un message publié sur un **sujet** (*topic*) est **diffusé à tous les abonnés** (file SQS, fonction Lambda, e-mail, SMS, HTTP). Contrairement à SQS (un consommateur par message), SNS fait de la **diffusion**." },
    { say: "On crée le sujet.", cmd: "TOPIC_ARN=$(aws sns create-topic --name alertes --query 'TopicArn' --output text)", z: { ressources: ["sqs notif", "sns alertes"] }, title: "Créer le sujet" },
    { say: "L'ARN du sujet.", cmd: "echo $TOPIC_ARN", title: "Son ARN" },
    { say: "On abonne la file SQS au sujet (il faut l'ARN de la file).", cmd: "aws sns subscribe --topic-arn $TOPIC_ARN --protocol sqs --notification-endpoint arn:aws:sqs:eu-west-3:123456789012:notif --query 'SubscriptionArn' --output text >/dev/null && echo abonné", m: "^aws sns subscribe .+$", z: { ressources: ["sns alertes → sqs notif"] }, title: "S'abonner" },
    { say: "On publie un message : il est livré à chaque abonné.", cmd: "aws sns publish --topic-arn $TOPIC_ARN --message \"disque presque plein sur web-1\" --query 'MessageId' --output text >/dev/null && echo publié", m: "^aws sns publish .+$", title: "Publier" },
    { say: "Le message est arrivé dans la file abonnée.", cmd: "aws sqs receive-message --queue-url $QUEUE_URL --query 'Messages[0].Body' --output text | jq -r '.Message'", m: "^aws sqs receive-message .+$", title: "Reçu dans SQS" },
    { say: "**Piège** : le motif **SNS → SQS** (diffusion vers plusieurs files) est un classique : chaque équipe traite à son rythme, sans perte. Pense à la **politique d'accès** de la file, qui doit autoriser le sujet à y écrire." }
  ],
  recap: ["SNS : publication/abonnement (diffusion à tous les abonnés).", "`create-topic`, `subscribe`, `publish`.", "SNS → SQS : diffusion + découplage."],
  quiz: [["Différence entre SNS et SQS ?", ["SNS diffuse à tous les abonnés, SQS met en file", "Aucune", "SNS stocke des fichiers", "SQS diffuse"], "Chacun a son usage ; on les combine."], ["Que faut-il pour qu'un sujet écrive dans une file ?", ["Une politique d'accès sur la file", "Un VPC", "Un snapshot", "Rien"], "La file doit autoriser le sujet."]]
},
{
  t: "CloudWatch Logs : centraliser les journaux", goal: "Envoyer et interroger des journaux d'application.",
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "**CloudWatch Logs** centralise les journaux de vos applications et services. L'organisation : un **groupe de journaux** (par application), des **flux** (par instance ou conteneur) et des **événements** (les lignes). On y définit une **rétention** pour ne pas payer indéfiniment." },
    { say: "On crée un groupe pour l'application.", cmd: "aws logs create-log-group --log-group-name /app/web", z: { ressources: ["logs /app/web"] }, title: "Le groupe" },
    { say: "Un flux par source (ici, une instance).", cmd: "aws logs create-log-stream --log-group-name /app/web --log-stream-name web-1", z: { ressources: ["logs /app/web", "flux web-1"] }, title: "Un flux" },
    { say: "On envoie deux événements horodatés (millisecondes depuis 1970).", cmd: "aws logs put-log-events --log-group-name /app/web --log-stream-name web-1 --log-events timestamp=$(date +%s000),message=\"GET /accueil 200\" timestamp=$(date +%s000),message=\"GET /api 500\" --query 'rejectedLogEventsInfo' --output text", m: "^aws logs put-log-events .+$", z: { ressources: ["logs /app/web", "flux web-1 : 2 événements"] }, title: "Envoyer" },
    { say: "`filter-log-events` cherche dans le groupe avec un motif (ici : les erreurs 500).", cmd: "aws logs filter-log-events --log-group-name /app/web --filter-pattern '\"500\"' --query 'events[].message' --output text", title: "Chercher" },
    { say: "On fixe une **rétention** : au-delà de 14 jours, les journaux sont supprimés.", cmd: "aws logs put-retention-policy --log-group-name /app/web --retention-in-days 14", title: "Rétention" },
    { say: "**Piège** : sans rétention, les journaux sont conservés **éternellement** et la facture grimpe. Évite d'y écrire des données personnelles ou des secrets. Pour des alertes, crée des **filtres de métriques** et des **alarmes** (CloudWatch Alarms)." }
  ],
  recap: ["Groupe, flux, événements ; rétention à définir.", "`create-log-group`, `put-log-events`, `filter-log-events`, `put-retention-policy`.", "Pas de secrets dans les journaux ; alarmes pour alerter."],
  quiz: [["Pourquoi définir une rétention ?", ["Maîtriser la facture de stockage", "Chiffrer", "Accélérer la recherche", "Changer de région"], "Sans elle, tout est gardé indéfiniment."], ["Que contient un flux de journaux ?", ["Les événements d'une même source", "Les politiques IAM", "Les clés", "Les volumes"], "Typiquement une instance ou un conteneur."]]
},
{
  t: "SSM Parameter Store : la configuration centralisée", goal: "Stocker de la configuration et des valeurs sensibles hors du code.",
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "**Systems Manager Parameter Store** range la **configuration** d'une application (URL, options, mots de passe) dans une hiérarchie de **paramètres** (`/app/prod/db-host`) : l'application les lit à l'exécution, rien n'est écrit dans le code ni dans l'image. Un type `SecureString` les chiffre avec KMS." },
    { say: "On crée un paramètre texte.", cmd: "aws ssm put-parameter --name /app/prod/db-host --value db.interne.example --type String --query 'Version' --output text", z: { ressources: ["ssm /app/prod/db-host"] }, title: "Un paramètre" },
    { say: "Un paramètre sensible en **SecureString** (chiffré).", cmd: "aws ssm put-parameter --name /app/prod/db-password --value 'S3cr3t-Tr3s-Long' --type SecureString --query 'Version' --output text", z: { ressources: ["ssm /app/prod/db-host", "ssm /app/prod/db-password (chiffré)"] }, title: "Un secret" },
    { say: "`get-parameter` lit un paramètre texte.", cmd: "aws ssm get-parameter --name /app/prod/db-host --query 'Parameter.Value' --output text", title: "Lire" },
    { say: "Un SecureString est **illisible** sans `--with-decryption` (et sans le droit de déchiffrement).", cmd: "aws ssm get-parameter --name /app/prod/db-password --query 'Parameter.Value' --output text | cut -c1-12", m: "^aws ssm get-parameter --name /app/prod/db-password .+$", sub: [[/^.+$/, "AQICAHhK3pL9"]], title: "Sans déchiffrement" },
    { say: "`get-parameters-by-path` lit tout un « dossier » : pratique pour charger la configuration d'un environnement.", cmd: "aws ssm get-parameters-by-path --path /app/prod --query 'Parameters[].Name' --output text", title: "Par chemin" },
    { say: "**Piège** : la hiérarchie des noms **structure aussi les droits** : une politique IAM peut limiter un service à `/app/prod/*`. Les secrets à rotation (mots de passe de base) relèvent plutôt de **Secrets Manager** (leçon suivante)." }
  ],
  recap: ["Parameter Store : configuration hiérarchique hors du code.", "`put-parameter` (String ou SecureString), `get-parameter`, `get-parameters-by-path`.", "Droits par chemin ; secrets rotatifs → Secrets Manager."],
  quiz: [["À quoi sert SecureString ?", ["Chiffrer la valeur avec KMS", "Compresser", "Dupliquer", "Planifier"], "La lecture exige aussi le droit de déchiffrer."], ["Comment limiter un service à un environnement ?", ["Une politique IAM sur un chemin /app/prod/*", "Un VPC", "Un tag", "Un snapshot"], "La hiérarchie sert aux permissions."]]
},
{
  t: "Secrets Manager : stocker et faire tourner les secrets", goal: "Gérer des identifiants de façon sûre et centralisée.",
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "**Secrets Manager** stocke des secrets (identifiants de base de données, clés d'API) **chiffrés**, avec un **journal d'accès** et la possibilité de **rotation automatique**. Contrairement à Parameter Store, il est conçu pour des secrets qui changent régulièrement." },
    { say: "On crée un secret JSON (identifiant et mot de passe de base).", cmd: "aws secretsmanager create-secret --name prod/base --secret-string '{\"user\":\"app\",\"password\":\"Tr3s-Long-Et-Al3atoire\"}' --query 'Name' --output text", m: "^aws secretsmanager create-secret .+$", z: { ressources: ["secret prod/base"] }, title: "Créer" },
    { say: "On lit sa valeur (opération journalisée dans CloudTrail).", cmd: "aws secretsmanager get-secret-value --secret-id prod/base --query 'SecretString' --output text | jq -r '.user'", m: "^aws secretsmanager get-secret-value .+$", title: "Lire" },
    { say: "On met à jour le secret : une **nouvelle version** est créée, l'ancienne reste récupérable un temps.", cmd: "aws secretsmanager put-secret-value --secret-id prod/base --secret-string '{\"user\":\"app\",\"password\":\"Nouveau-Mdp-2026-Long\"}' --query 'Name' --output text", m: "^aws secretsmanager put-secret-value .+$", z: { ressources: ["secret prod/base (v2)"] }, title: "Nouvelle valeur" },
    { say: "On voit les versions et leurs étiquettes : `AWSCURRENT` (courante) et `AWSPREVIOUS`.", cmd: "aws secretsmanager list-secret-version-ids --secret-id prod/base --query 'Versions[].VersionStages[]' --output text", title: "Les versions" },
    { say: "La suppression laisse un **délai de récupération** (7 à 30 jours) pour se rattraper.", cmd: "aws secretsmanager delete-secret --secret-id prod/base --recovery-window-in-days 7 --query 'Name' --output text", z: { ressources: ["secret prod/base (suppression planifiée)"] }, title: "Supprimer" },
    { say: "**Piège** : ne lis pas le secret **au démarrage pour l'écrire sur disque** : garde-le en mémoire. Chaque lecture se facture légèrement : met-le en cache côté application. Et limite par IAM qui peut appeler `GetSecretValue`." }
  ],
  recap: ["Secrets Manager : secrets chiffrés, versionnés, journalisés, rotation possible.", "`create-secret`, `get-secret-value`, `put-secret-value`, `delete-secret` avec délai de récupération.", "Ne pas écrire le secret sur disque ; le mettre en cache."],
  quiz: [["Quel intérêt par rapport à un fichier de configuration ?", ["Chiffrement, versions, journal d'accès, rotation", "Aucun", "Plus rapide", "Gratuit"], "Un fichier dans Git fuit facilement."], ["Que permet le délai de récupération ?", ["Annuler une suppression par erreur", "Accélérer la suppression", "Dupliquer", "Chiffrer"], "7 à 30 jours."]]
},
{
  t: "KMS : gérer ses clés de chiffrement", goal: "Créer une clé gérée et chiffrer/déchiffrer des données.",
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "**KMS** (Key Management Service) crée et protège des **clés de chiffrement** : la clé elle-même **ne quitte jamais** le service, qui chiffre et déchiffre à la demande, avec un **journal** de chaque usage. S3, EBS, RDS et Secrets Manager l'utilisent pour chiffrer au repos." },
    { say: "On crée une clé et on mémorise son identifiant.", cmd: "KEY_ID=$(aws kms create-key --description \"Clé de l'application\" --query 'KeyMetadata.KeyId' --output text)", z: { ressources: ["kms clé « Clé de l'application »"] }, title: "Créer une clé" },
    { say: "Un **alias** lisible vaut mieux qu'un identifiant opaque.", cmd: "aws kms create-alias --alias-name alias/app --target-key-id $KEY_ID", z: { ressources: ["kms alias/app"] }, title: "Un alias" },
    { say: "On chiffre un petit texte (4 Ko maximum par appel direct) ; la réponse est un blob binaire encodé en base64.", cmd: "aws kms encrypt --key-id alias/app --plaintext fileb://<(echo -n 'numero-de-carte') --query 'CiphertextBlob' --output text | cut -c1-40", m: "^aws kms encrypt .+$", sub: [[/^.+$/, "AQIDAHhK3pL9…(texte chiffré)"]], title: "Chiffrer" },
    { say: "Le déchiffrement redonne le clair : seuls ceux qui ont le droit `kms:Decrypt` sur la clé y parviennent.", cmd: "aws kms decrypt --ciphertext-blob fileb://<(aws kms encrypt --key-id alias/app --plaintext fileb://<(echo -n 'numero-de-carte') --query 'CiphertextBlob' --output text | base64 -d) --query 'Plaintext' --output text | base64 -d; echo", m: "^aws kms decrypt .+$", title: "Déchiffrer" },
    { say: "**Chiffrement par enveloppe** : pour de gros volumes, KMS génère une **clé de données** (`generate-data-key`) que l'application utilise localement puis jette ; on ne stocke que sa version **chiffrée** par KMS. **Piège** : supprimer une clé rend **définitivement illisible** tout ce qu'elle chiffrait : KMS impose un délai d'attente de 7 à 30 jours (désactiver la clé d'abord est plus prudent). À activer : la **rotation automatique** de la clé, qui renouvelle son matériau cryptographique (tous les 365 jours par défaut) sans casser le déchiffrement des anciennes données." }
  ],
  recap: ["KMS : clés qui ne quittent jamais le service ; chiffrer/déchiffrer par API, tout est journalisé.", "`create-key`, `create-alias`, `encrypt`, `decrypt`.", "Enveloppe pour les gros volumes ; supprimer une clé est destructif."],
  quiz: [["Où sont stockées les clés KMS ?", ["Dans KMS, elles n'en sortent jamais", "Dans S3", "Dans l'instance", "Dans le VPC"], "On envoie les données à KMS."], ["Que se passe-t-il à la suppression d'une clé ?", ["Les données qu'elle chiffrait deviennent illisibles", "Rien", "Elles sont rechiffrées", "Elles sont copiées"], "Délai de sécurité de 7 à 30 jours."]]
},
{
  t: "CloudFormation : l'infrastructure décrite en fichier", goal: "Décrire des ressources dans un modèle et les créer comme un tout.",
  setup: `cat > pile.yaml <<'EOF'
AWSTemplateFormatVersion: "2010-09-09"
Description: Un bucket et une file
Resources:
  Bucket:
    Type: AWS::S3::Bucket
    Properties:
      BucketName: pile-demo-bucket
  File:
    Type: AWS::SQS::Queue
    Properties:
      QueueName: pile-demo-file
EOF`,
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "Cliquer ou lancer des commandes une à une n'est ni reproductible ni relisible. **CloudFormation** décrit l'infrastructure dans un **modèle** (YAML ou JSON) : AWS crée les ressources **dans le bon ordre** et les gère comme un **groupe** appelé **pile** (*stack*). Mettre à jour le modèle met à jour la pile ; la supprimer supprime tout. C'est l'infrastructure sous forme de code, version native d'AWS (Terraform en est l'alternative multi-cloud).", cmd: "cat pile.yaml", title: "Le modèle" },
    { say: "On valide la syntaxe avant de déployer.", cmd: "aws cloudformation validate-template --template-body file://pile.yaml --query 'Description' --output text", title: "Valider" },
    { say: "`create-stack` déclenche la création.", cmd: "aws cloudformation create-stack --stack-name demo --template-body file://pile.yaml --query 'StackId' --output text | sed -E 's#stack/demo/.+#stack/demo/…#'", m: "^aws cloudformation create-stack .+$", z: { ressources: ["stack demo : bucket + file"] }, title: "Créer la pile" },
    { say: "`describe-stacks` donne l'état (`CREATE_COMPLETE` quand tout est prêt).", cmd: "aws cloudformation describe-stacks --stack-name demo --query 'Stacks[].StackStatus' --output text", title: "L'état" },
    { say: "`list-stack-resources` énumère ce que la pile a créé.", cmd: "aws cloudformation list-stack-resources --stack-name demo --query 'StackResourceSummaries[].[LogicalResourceId,ResourceType,ResourceStatus]' --output text", title: "Les ressources" },
    { say: "La suppression de la pile supprime **toutes** ses ressources d'un coup.", cmd: "aws cloudformation delete-stack --stack-name demo", z: { ressources: [] }, title: "Supprimer" },
    { say: "**Piège** : modifie les ressources **par le modèle**, pas à la main : sinon la pile **dérive** (état réel ≠ modèle). Utilise les **change sets** pour prévisualiser une mise à jour, et marque les ressources à conserver (`DeletionPolicy: Retain`) avant de supprimer une pile." }
  ],
  recap: ["Modèle YAML/JSON → pile ; ressources créées dans l'ordre et gérées ensemble.", "`validate-template`, `create-stack`, `describe-stacks`, `delete-stack`.", "Pas de modification manuelle (dérive) ; change sets ; DeletionPolicy."],
  quiz: [["Que supprime `delete-stack` ?", ["Toutes les ressources de la pile", "Seulement le modèle", "Rien", "Le compte"], "D'où l'importance de DeletionPolicy."], ["Qu'est-ce que la dérive ?", ["Un écart entre l'état réel et le modèle", "Une panne", "Un changement de région", "Une facture élevée"], "Elle vient des modifications manuelles."]]
},
{
  t: "Route 53 : le DNS d'AWS", goal: "Créer une zone DNS et des enregistrements.",
  setup: `cat > enregistrement.json <<'EOF'
{ "Changes": [ { "Action": "UPSERT", "ResourceRecordSet": { "Name": "www.exemple.org", "Type": "A", "TTL": 300, "ResourceRecords": [ { "Value": "203.0.113.25" } ] } } ] }
EOF`,
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "**Route 53** est le service **DNS** d'AWS : il traduit un nom (`www.exemple.org`) en adresse IP. Une **zone hébergée** contient les **enregistrements** d'un domaine : `A` (IPv4), `AAAA` (IPv6), `CNAME` (alias), `MX` (mail), `TXT`. Il propose aussi des **contrôles de santé** et du routage intelligent (pondéré, par latence, par basculement)." },
    { say: "On crée une zone pour un domaine (ici un domaine fictif).", cmd: "ZONE_ID=$(aws route53 create-hosted-zone --name exemple.org --caller-reference ref-$(date +%s) --query 'HostedZone.Id' --output text | sed 's#/hostedzone/##')", z: { ressources: ["zone exemple.org"] }, title: "Créer la zone" },
    { say: "On prépare un lot de modifications (**changeset**) qui crée un enregistrement `A` avec un TTL de 300 s.", cmd: "cat enregistrement.json", title: "Le changement" },
    { say: "`UPSERT` crée l'enregistrement s'il n'existe pas, le met à jour sinon. La réponse est d'abord `PENDING` : le changement se propage aux serveurs DNS d'AWS, en général en moins d'une minute, puis passe à `INSYNC`.", cmd: "aws route53 change-resource-record-sets --hosted-zone-id $ZONE_ID --change-batch file://enregistrement.json --query 'ChangeInfo.Status' --output text", out: "PENDING", z: { ressources: ["zone exemple.org", "A www → 203.0.113.25"] }, title: "Appliquer" },
    { say: "On liste les enregistrements de la zone.", cmd: "aws route53 list-resource-record-sets --hosted-zone-id $ZONE_ID --query \"ResourceRecordSets[?Type=='A'].[Name,TTL,ResourceRecords[0].Value]\" --output text", m: "^aws route53 list-resource-record-sets .+$", title: "Lister" },
    { say: "**Piège** : après avoir créé une zone, il faut **déclarer ses serveurs de noms** (les 4 `NS`) chez le **registraire** du domaine, sinon rien ne résout. Baisse le **TTL** avant une migration, et utilise des **alias** Route 53 (vers un équilibreur ou un CloudFront) plutôt que des IP fixes." }
  ],
  recap: ["Zone hébergée = enregistrements d'un domaine (A, AAAA, CNAME, MX, TXT).", "`create-hosted-zone`, `change-resource-record-sets` (UPSERT), `list-resource-record-sets`.", "Déclarer les NS chez le registraire ; TTL bas avant migration."],
  quiz: [["Que fait UPSERT ?", ["Crée ou met à jour l'enregistrement", "Supprime", "Ne fait que lister", "Crée la zone"], "Pratique pour l'automatisation."], ["Qu'est-ce qui rend une zone effective ?", ["Déclarer ses NS chez le registraire", "Créer un VPC", "Activer S3", "Créer un rôle"], "Sans cela, le domaine ne pointe pas vers la zone."]]
},
{
  t: "Tags : retrouver, répartir les coûts et nettoyer", goal: "Utiliser les étiquettes pour organiser les ressources et éviter les dépenses oubliées.",
  setup: `aws s3 mb s3://tag-demo-a >/dev/null; aws s3 mb s3://tag-demo-b >/dev/null
aws s3api put-bucket-tagging --bucket tag-demo-a --tagging 'TagSet=[{Key=Projet,Value=refonte},{Key=Env,Value=test}]'
aws s3api put-bucket-tagging --bucket tag-demo-b --tagging 'TagSet=[{Key=Projet,Value=refonte},{Key=Env,Value=prod}]'
aws sqs create-queue --queue-name tag-file --tags Projet=refonte,Env=test >/dev/null`,
  init: { compte: [], ressources: ["tag-demo-a (refonte, test)", "tag-demo-b (refonte, prod)", "file tag-file (refonte, test)"], reseau: [] },
  steps: [
    { say: "Un compte AWS devient vite un fouillis. Les **tags** (paires clé/valeur sur les ressources) permettent de les **retrouver**, de **répartir les coûts** par projet ou équipe (rapports de facturation), de **contrôler les accès** et de **nettoyer** ce qui est oublié. Convention minimale : `Projet`, `Env`, `Owner`." },
    { say: "On lit les tags d'un bucket.", cmd: "aws s3api get-bucket-tagging --bucket tag-demo-a --query 'TagSet[].[Key,Value]' --output text", title: "Lire les tags" },
    { say: "L'API de **groupes de ressources et tags** cherche **tous les services d'un coup** : ici toutes les ressources du projet « refonte ».", cmd: "aws resourcegroupstaggingapi get-resources --tag-filters Key=Projet,Values=refonte --query 'ResourceTagMappingList[].ResourceARN' --output text | tr '\\t' '\\n' | sort", m: "^aws resourcegroupstaggingapi get-resources .+$", title: "Chercher par tag" },
    { say: "On affine : seulement l'environnement de **test**.", cmd: "aws resourcegroupstaggingapi get-resources --tag-filters Key=Projet,Values=refonte Key=Env,Values=test --query 'ResourceTagMappingList[].ResourceARN' --output text | tr '\\t' '\\n' | sort", m: "^aws resourcegroupstaggingapi get-resources .+$", title: "Combiner" },
    { say: "On supprime les ressources de test pour ne plus les payer.", cmd: "aws s3 rb s3://tag-demo-a && aws sqs delete-queue --queue-url $(aws sqs get-queue-url --queue-name tag-file --query 'QueueUrl' --output text) && echo supprimé", m: "^aws s3 rb s3://tag-demo-a && .+$", z: { ressources: ["tag-demo-b (refonte, prod)"] }, title: "Nettoyer" },
    { say: "**Piège** : les tags **ne se mettent pas tout seuls** : sans règle, la moitié des ressources n'en a pas. Impose-les (modèles CloudFormation/Terraform, politiques de service, AWS Config), **active-les comme tags de répartition des coûts** dans la facturation, et surveille les ressources sans tag." }
  ],
  recap: ["Tags : retrouver, répartir les coûts, contrôler les accès, nettoyer.", "`aws resourcegroupstaggingapi get-resources --tag-filters …` cherche tous services confondus.", "Imposer les tags et les activer pour la facturation."],
  quiz: [["À quoi servent les tags de répartition des coûts ?", ["Attribuer la facture à un projet ou une équipe", "Chiffrer", "Réduire la latence", "Sauvegarder"], "Il faut les activer dans la facturation."], ["Que cherche resourcegroupstaggingapi ?", ["Des ressources par tag, tous services confondus", "Des instances uniquement", "Des clés", "Des journaux"], "Pratique pour auditer et nettoyer."]]
}
];
