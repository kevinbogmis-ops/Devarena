// AWS, leçons 1 à 13. Les sorties viennent de l'AWS CLI exécuté contre l'émulateur « moto » (compte fictif 123456789012).
module.exports = [
{
  t: "Compte, région et AWS CLI", goal: "Comprendre comptes, régions et identité, et interroger AWS en ligne de commande.",
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "**AWS** (Amazon Web Services) loue de l'infrastructure à la demande. Trois notions de départ : le **compte** (identifié par 12 chiffres, il porte la facture et les droits), la **région** (zone géographique : `eu-west-3` = Paris ; chaque région est indépendante) et les **services** (S3, EC2, IAM…). On pilote tout avec l'API, et l'**AWS CLI** en est le client en ligne de commande." },
    { say: "`aws --version` confirme l'outil installé.", cmd: "aws --version", sub: [[/ Linux.+$/, ""]], title: "La version" },
    { say: "`aws sts get-caller-identity` répond à la question « qui suis-je ? » : le compte, l'identifiant de l'utilisateur et son ARN (*Amazon Resource Name*, l'adresse unique de toute ressource). C'est la première commande à lancer quand quelque chose échoue.", cmd: "aws sts get-caller-identity", z: { compte: ["compte 123456789012", "identité : user/moto"] }, title: "Qui suis-je ?" },
    { say: "La région et les identifiants viennent de la configuration (`aws configure`) ou de variables d'environnement. `aws configure list` montre d'où chaque valeur provient, sans afficher le secret en entier.", cmd: "aws configure list", sub: [[/\*{16}\S+/g, "****************MPLE"]], title: "La configuration" },
    { say: "Une commande suit toujours le schéma `aws <service> <opération>`. `aws s3 ls` liste les buckets du compte (aucun pour l'instant).", cmd: "aws s3 ls", title: "Un premier appel" },
    { say: "**Piège** : une ressource créée dans `eu-west-3` est **invisible** depuis `us-east-1` : oublier la région est la cause n°1 du « ma ressource a disparu ». Vérifie `--region` ou `AWS_DEFAULT_REGION`. Et ne mets **jamais** de clés d'accès dans un dépôt Git." }
  ],
  recap: ["Compte (12 chiffres), région (indépendante), services.", "`aws <service> <opération>` ; `aws sts get-caller-identity` pour savoir qui on est.", "Région = piège n°1 ; clés jamais dans Git."],
  quiz: [["Quelle commande indique l'identité courante ?", ["aws sts get-caller-identity", "aws iam whoami", "aws account show", "aws configure get"], "STS renvoie compte, ID et ARN."], ["Une ressource créée en eu-west-3 est visible depuis…", ["eu-west-3 uniquement", "Toutes les régions", "us-east-1 uniquement", "Le monde entier"], "Chaque région est indépendante (sauf services globaux comme IAM)."]]
},
{
  t: "IAM : utilisateurs et clés d'accès", goal: "Créer un utilisateur IAM et comprendre le rôle de ses identifiants.",
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "**IAM** (Identity and Access Management) gère **qui** peut faire **quoi** dans le compte. Un **utilisateur** IAM s'authentifie par un mot de passe (console web) ou par une **clé d'accès** (CLI, API). Attention : pour les **personnes**, AWS recommande aujourd'hui de passer par un fournisseur d'identité et **IAM Identity Center** (identifiants temporaires), et pour les **applications** par des **rôles** ; les utilisateurs IAM avec clés longues sont le dernier recours. IAM est un service **global**, indépendant des régions." },
    { say: "`create-user` crée l'utilisateur. Il n'a **aucun droit** à sa création : tout est refusé par défaut.", cmd: "aws iam create-user --user-name alice", z: { compte: ["user/alice (aucun droit)"] }, sub: [[/"CreateDate": "[^"]+"/, '"CreateDate": "2026-12-10T10:00:00+00:00"']], title: "Créer" },
    { say: "`list-users` énumère les utilisateurs du compte. `--query` (JMESPath) extrait seulement les noms, `--output text` supprime la mise en forme JSON.", cmd: "aws iam list-users --query 'Users[].UserName' --output text", title: "Lister" },
    { say: "`create-access-key` génère une paire : un **identifiant** public (`AKIA…`) et une **clé secrète**, montrée **une seule fois**. Ici, des valeurs de l'émulateur.", cmd: "aws iam create-access-key --user-name alice --query 'AccessKey.[AccessKeyId,Status]' --output text", sub: [[/^\S+\t/, "AKIAEXEMPLE0000ALICE\t"]], title: "Une clé d'accès" },
    { say: "On vérifie les clés d'un utilisateur : leur identifiant et leur état (`Active`/`Inactive`), jamais le secret.", cmd: "aws iam list-access-keys --user-name alice --query 'AccessKeyMetadata[].Status' --output text", title: "Les clés existantes" },
    { say: "On supprime l'utilisateur de test. Il faut d'abord retirer ses clés (IAM refuse de supprimer un utilisateur encore rattaché à des objets).", cmd: "aws iam delete-access-key --user-name alice --access-key-id $(aws iam list-access-keys --user-name alice --query 'AccessKeyMetadata[0].AccessKeyId' --output text) && aws iam delete-user --user-name alice && aws iam list-users --query 'Users[].UserName' --output text", m: "^aws iam delete-access-key .+$", z: { compte: [] }, title: "Nettoyer" },
    { say: "**Piège** : n'utilise jamais l'utilisateur **racine** (le compte lui-même) au quotidien : active-lui une double authentification et range-le. Les **clés d'accès à longue durée de vie** sont une des causes de fuite les plus courantes : préfère les **rôles** (leçon suivante) qui fournissent des identifiants temporaires." }
  ],
  recap: ["Utilisateur IAM : aucun droit à la création.", "`create-user`, `list-users`, `create-access-key` (secret affiché une fois).", "Éviter le compte racine et les clés longue durée ; préférer les rôles."],
  quiz: [["Quels droits a un nouvel utilisateur IAM ?", ["Aucun", "Lecture seule", "Administrateur", "Ceux du compte racine"], "Tout est refusé tant qu'on n'accorde rien."], ["Quand le secret d'une clé d'accès est-il visible ?", ["À la création seulement", "Toujours", "Jamais", "Dans la console à tout moment"], "Il faut le stocker aussitôt."]]
},
{
  t: "IAM : politiques et groupes", goal: "Accorder des droits précis avec une politique JSON, via un groupe.",
  setup: `cat > lecture-s3.json <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:ListBucket"],
      "Resource": ["arn:aws:s3:::rapports", "arn:aws:s3:::rapports/*"]
    }
  ]
}
EOF`,
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "Une **politique** est un document JSON qui liste des **autorisations** : un `Effect` (`Allow` ou `Deny`), des `Action` (opérations autorisées) et des `Resource` (les cibles, identifiées par leur ARN). Voici une politique qui autorise seulement la **lecture** d'un bucket nommé `rapports`.", cmd: "cat lecture-s3.json", title: "Une politique" },
    { say: "On crée la politique dans le compte : elle devient un objet réutilisable avec son ARN.", cmd: "aws iam create-policy --policy-name LectureRapports --policy-document file://lecture-s3.json --query 'Policy.Arn' --output text", z: { compte: ["policy/LectureRapports (lecture du bucket rapports)"] }, title: "Créer la politique" },
    { say: "Plutôt que de rattacher les politiques à chaque personne, on les donne à un **groupe**, et on y place les utilisateurs.", cmd: "aws iam create-group --group-name analystes --query 'Group.GroupName' --output text", z: { compte: ["policy/LectureRapports", "group/analystes"] }, title: "Un groupe" },
    { say: "On rattache la politique au groupe.", cmd: "aws iam attach-group-policy --group-name analystes --policy-arn arn:aws:iam::123456789012:policy/LectureRapports", z: { compte: ["policy/LectureRapports", "group/analystes ← LectureRapports"] }, title: "Rattacher" },
    { say: "On crée un utilisateur et on l'ajoute au groupe : il hérite de ses droits.", cmd: "aws iam create-user --user-name bob >/dev/null && aws iam add-user-to-group --group-name analystes --user-name bob && aws iam get-group --group-name analystes --query 'Users[].UserName' --output text", m: "^aws iam create-user --user-name bob .+$", z: { compte: ["policy/LectureRapports", "group/analystes ← LectureRapports", "user/bob ∈ analystes"] }, title: "Ajouter bob" },
    { say: "`list-attached-group-policies` confirme ce que reçoivent les membres.", cmd: "aws iam list-attached-group-policies --group-name analystes --query 'AttachedPolicies[].PolicyName' --output text", title: "Vérifier" },
    { say: "**Piège** : l'évaluation obéit à des règles précises : **tout est refusé par défaut**, un `Allow` explicite autorise, et un `Deny` explicite **l'emporte toujours**. Applique le **moindre privilège** : jamais `\"Action\": \"*\"` sur `\"Resource\": \"*\"` hors besoin réel." }
  ],
  recap: ["Politique : Effect, Action, Resource (ARN).", "Groupe + politique rattachée : les membres en héritent.", "Refus par défaut, Deny prioritaire, moindre privilège."],
  quiz: [["Quel effet l'emporte toujours ?", ["Deny explicite", "Allow explicite", "Le plus récent", "Celui du groupe"], "Un Deny explicite annule tout Allow."], ["Pourquoi passer par un groupe ?", ["Pour gérer les droits d'un ensemble d'utilisateurs en un point", "Pour chiffrer", "Pour changer de région", "Pour réduire la facture"], "On évite de rattacher une politique à chaque personne."]]
},
{
  t: "IAM : les rôles et les identifiants temporaires", goal: "Utiliser un rôle plutôt que des clés permanentes.",
  setup: `cat > confiance.json <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "ec2.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF
cat > droits.json <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [{ "Effect": "Allow", "Action": ["s3:GetObject", "s3:ListBucket"], "Resource": "*" }]
}
EOF`,
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "Un **rôle** est une identité **sans mot de passe ni clé permanente** que quelqu'un (une personne, un service AWS, une autre application) **endosse** temporairement. C'est la bonne manière de donner des droits à une instance EC2, une fonction Lambda ou un pipeline : les identifiants fournis expirent et se renouvellent seuls." },
    { say: "Un rôle porte une **politique de confiance** : qui a le droit de l'endosser. Ici, le service EC2.", cmd: "cat confiance.json", title: "La confiance" },
    { say: "On crée le rôle avec cette politique de confiance.", cmd: "aws iam create-role --role-name app-web --assume-role-policy-document file://confiance.json --query 'Role.[RoleName,Arn]' --output text", z: { compte: ["role/app-web (endossable par EC2)"] }, title: "Créer le rôle" },
    { say: "On lui donne ses **droits** (distincts de la confiance) : ici une politique **en ligne** (*inline*) qui autorise la lecture de S3. On peut aussi rattacher une politique existante, par exemple une politique gérée par AWS.", cmd: "aws iam put-role-policy --role-name app-web --policy-name lecture-s3 --policy-document file://droits.json", z: { compte: ["role/app-web (endossable par EC2)", "droits : S3 en lecture seule"] }, title: "Les droits" },
    { say: "`assume-role` demande des identifiants **temporaires** : un identifiant, un secret et un **jeton de session** qui expire (ici dans 1 h).", cmd: "aws sts assume-role --role-arn arn:aws:iam::123456789012:role/app-web --role-session-name demo --query 'Credentials.[AccessKeyId,Expiration]' --output text", sub: [[/^\S+\t/, "ASIAEXEMPLE0000DEMO\t"], [/\t\S+$/, "\t2026-12-10T11:00:00+00:00"]], title: "Endosser le rôle" },
    { say: "**Piège** : deux politiques jouent des rôles différents : celle de **confiance** (qui peut endosser) et celles de **droits** (ce qu'on peut faire une fois endossé). Oublier l'une des deux donne `AccessDenied`. Et une confiance trop large (`\"Principal\": \"*\"`) laisse n'importe qui prendre le rôle." }
  ],
  recap: ["Rôle = identité endossable, identifiants temporaires.", "Politique de confiance (qui) + politiques de droits (quoi).", "`aws iam create-role`, `attach-role-policy`, `aws sts assume-role`."],
  quiz: [["Quel avantage d'un rôle sur une clé d'accès ?", ["Identifiants temporaires qui se renouvellent", "Plus rapide", "Gratuit", "Sans politique"], "Moins de risque en cas de fuite."], ["Que définit la politique de confiance ?", ["Qui peut endosser le rôle", "Ce que le rôle peut faire", "La région", "Le coût"], "Les droits sont dans d'autres politiques."]]
},
{
  t: "Filtrer et formater avec --query et --output", goal: "Extraire exactement ce qu'on cherche des réponses de l'AWS CLI.",
  setup: `for n in alpha beta gamma; do aws s3 mb s3://donnees-$n >/dev/null; done
aws iam create-user --user-name carol >/dev/null`,
  init: { compte: [], ressources: ["3 buckets donnees-*"], reseau: [] },
  steps: [
    { say: "Les réponses de l'API sont en **JSON**, parfois volumineuses. Trois outils pour les dompter : `--output` (format), `--query` (filtre JMESPath côté client) et `jq`. Voici la sortie brute de `list-buckets`.", cmd: "aws s3api list-buckets", sub: [[/"CreationDate": "[^"]+"/g, '"CreationDate": "2026-12-10T10:00:00+00:00"']], title: "La sortie brute" },
    { say: "`--output table` produit un tableau lisible pour un humain.", cmd: "aws s3api list-buckets --query 'Buckets[].Name' --output table", title: "En tableau" },
    { say: "`--output text` renvoie des valeurs séparées par des tabulations : idéal pour un script ou une boucle shell.", cmd: "aws s3api list-buckets --query 'Buckets[].Name' --output text", title: "En texte" },
    { say: "JMESPath filtre : ici, uniquement les buckets dont le nom contient `beta`.", cmd: "aws s3api list-buckets --query \"Buckets[?contains(Name, 'beta')].Name\" --output text", m: "^aws s3api list-buckets --query .+$", title: "Un filtre" },
    { say: "On boucle sur le résultat pour agir sur chaque élément : ici, compter les objets de chaque bucket.", cmd: "for b in $(aws s3api list-buckets --query 'Buckets[].Name' --output text); do echo \"$b : $(aws s3 ls s3://$b | wc -l) objet(s)\"; done", m: "^for b in .+$", title: "Une boucle" },
    { say: "`jq` fait la même chose pour qui préfère sa syntaxe.", cmd: "aws s3api list-buckets | jq -r '.Buckets[].Name'", m: "^aws s3api list-buckets \\| jq .+$", title: "Avec jq" },
    { say: "**Piège** : `--query` filtre **après** que le serveur a répondu (il ne réduit ni la facture ni le volume transféré). Pour limiter côté serveur, utilise les options de filtre de l'API (`--filters`, `--prefix`). Et avec `--output text`, l'ordre des champs suit l'ordre de la requête : sois explicite." }
  ],
  recap: ["`--output json|table|text`.", "`--query` (JMESPath) filtre côté client ; `jq` en alternative.", "Filtrer côté serveur avec `--filters`/`--prefix` pour limiter le volume."],
  quiz: [["Quelle option donne un tableau lisible ?", ["--output table", "--format table", "--pretty", "--human"], "Le format `text` donne des tabulations."], ["Où s'exécute `--query` ?", ["Côté client, après la réponse", "Côté serveur AWS", "Dans la console", "Dans IAM"], "Il ne réduit pas le volume transféré."]]
},
{
  t: "S3 : buckets et objets", goal: "Créer un bucket, y déposer, lister et récupérer des fichiers.",
  setup: `echo "chiffre d'affaires : 42" > rapport.txt`,
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "**S3** (Simple Storage Service) stocke des **objets** (fichiers + métadonnées) dans des **buckets** (conteneurs). Le nom d'un bucket est **unique dans le monde entier**. Il n'y a pas de vrais dossiers : un « dossier » n'est qu'un **préfixe** dans le nom de l'objet (`2026/rapport.txt`). S3 est conçu pour une durabilité de 99,999999999 %." },
    { say: "`aws s3 mb` (make bucket) crée le bucket.", cmd: "aws s3 mb s3://rapports-demo-2026", z: { ressources: ["s3://rapports-demo-2026 (vide)"] }, title: "Créer le bucket" },
    { say: "`aws s3 cp` copie un fichier local vers le bucket.", cmd: "aws s3 cp rapport.txt s3://rapports-demo-2026/2026/rapport.txt", z: { ressources: ["s3://rapports-demo-2026", "2026/rapport.txt"] }, title: "Déposer" },
    { say: "`aws s3 ls` liste le contenu ; sans argument il liste les buckets. Avec `--recursive`, tout le contenu.", cmd: "aws s3 ls s3://rapports-demo-2026 --recursive", sub: [[/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/, "2026-12-10 10:00:00"]], title: "Lister" },
    { say: "On récupère l'objet vers un fichier local.", cmd: "aws s3 cp s3://rapports-demo-2026/2026/rapport.txt copie.txt && cat copie.txt", m: "^aws s3 cp s3://rapports-demo-2026/2026/rapport\\.txt copie\\.txt( && cat copie\\.txt)?$", title: "Récupérer" },
    { say: "`aws s3 rm` supprime un objet ; un bucket doit être **vide** avant de pouvoir être supprimé (`rb`), ou on ajoute `--force` pour vider puis supprimer.", cmd: "aws s3 rm s3://rapports-demo-2026/2026/rapport.txt", z: { ressources: ["s3://rapports-demo-2026 (vide)"] }, title: "Supprimer l'objet" },
    { say: "Suppression du bucket.", cmd: "aws s3 rb s3://rapports-demo-2026", z: { ressources: [] }, title: "Supprimer le bucket" },
    { say: "**Piège** : par défaut, un bucket est **privé**. Les grandes fuites de données S3 viennent presque toutes de buckets **rendus publics par erreur**. Active toujours le blocage de l'accès public (leçon 9), et rappelle-toi que `s3 rm --recursive` est **irréversible** sans versionnement." }
  ],
  recap: ["Bucket (nom unique mondial) + objets ; les dossiers sont des préfixes.", "`aws s3 mb | cp | ls | rm | rb`.", "Privé par défaut ; ne pas le rendre public ; suppression irréversible sans versionnement."],
  quiz: [["Un « dossier » dans S3 est…", ["Un préfixe dans le nom de l'objet", "Un vrai répertoire", "Un bucket", "Un volume"], "S3 n'a pas de hiérarchie réelle."], ["Quelle condition pour supprimer un bucket ?", ["Qu'il soit vide", "Qu'il soit public", "Qu'il ait un rôle", "Aucune"], "Sinon `--force` ou vidage préalable."]]
},
{
  t: "S3 : synchroniser un dossier", goal: "Copier efficacement un répertoire entier vers S3 et inversement.",
  setup: `mkdir -p site/css && echo "<h1>Accueil</h1>" > site/index.html && echo "body{margin:0}" > site/css/style.css
aws s3 mb s3://site-demo >/dev/null`,
  init: { compte: [], ressources: ["s3://site-demo (vide)"], reseau: [] },
  steps: [
    { say: "`aws s3 sync` compare deux emplacements (dossier local ↔ bucket) et ne copie que ce qui **diffère**. C'est l'outil de déploiement d'un site statique ou de sauvegarde.", cmd: "tree site", title: "Le dossier local" },
    { say: "Première synchronisation : tout est envoyé.", cmd: "aws s3 sync site s3://site-demo", z: { ressources: ["s3://site-demo : index.html, css/style.css"] }, sub: [[/\r/g, ""]], title: "Envoyer" },
    { say: "On rejoue : rien n'a changé, donc **rien n'est transféré** et la commande n'affiche rien. (L'émulateur utilisé pour ce cours ne reproduit pas fidèlement la comparaison des dates : sur le vrai S3, la commande reste silencieuse.)", cmd: "aws s3 sync site s3://site-demo", hidden: "aws s3 sync site s3://site-demo >/dev/null", out: "", title: "Rien à faire" },
    { say: "On modifie un fichier et on relance : seul celui-là repart.", cmd: "echo \"<h1>Accueil v2</h1>\" > site/index.html && aws s3 sync site s3://site-demo", m: "^echo .+ > site/index\\.html && aws s3 sync site s3://site-demo$", title: "Un changement" },
    { say: "`--delete` supprime dans la destination ce qui n'existe plus en source (miroir exact). On simule d'abord avec `--dryrun`.", cmd: "rm site/css/style.css && aws s3 sync site s3://site-demo --delete --dryrun", m: "^rm site/css/style\\.css && aws s3 sync site s3://site-demo --delete --dryrun$", title: "Miroir (simulation)" },
    { say: "**Piège** : `--delete` est **destructif** : toujours passer par `--dryrun` avant. Et `sync` ne copie que dans un sens à la fois : pour un vrai échange bidirectionnel, il faut un outil dédié." }
  ],
  recap: ["`aws s3 sync source destination` ne copie que les différences.", "`--delete` rend la destination identique à la source ; `--dryrun` simule.", "Un seul sens par commande."],
  quiz: [["Que fait `--dryrun` ?", ["Affiche ce qui serait fait sans l'exécuter", "Accélère le transfert", "Chiffre", "Compresse"], "À utiliser avant `--delete`."], ["Que copie `sync` au deuxième appel sans changement ?", ["Rien", "Tout", "Les métadonnées", "Seulement les dossiers"], "Il compare avant de transférer."]]
},
{
  t: "S3 : versionnement et corbeille", goal: "Conserver les versions d'un objet et récupérer un fichier écrasé ou supprimé.",
  setup: `aws s3 mb s3://versions-demo >/dev/null`,
  init: { compte: [], ressources: ["s3://versions-demo (versionnement désactivé)"], reseau: [] },
  steps: [
    { say: "Par défaut, écrire un objet de même nom **remplace** l'ancien : l'erreur est irréversible. Le **versionnement** conserve chaque version : on peut revenir en arrière, même après suppression.", z: {} },
    { say: "On active le versionnement sur le bucket.", cmd: "aws s3api put-bucket-versioning --bucket versions-demo --versioning-configuration Status=Enabled", z: { ressources: ["s3://versions-demo (versionnement actif)"] }, title: "Activer" },
    { say: "On dépose trois fois le même fichier avec des contenus différents.", cmd: "for v in 1 2 3; do echo \"version $v\" | aws s3 cp - s3://versions-demo/notes.txt >/dev/null; done; aws s3api list-object-versions --bucket versions-demo --query 'Versions[].[Key,IsLatest]' --output text", m: "^for v in 1 2 3; do .+$", z: { ressources: ["s3://versions-demo (versionnement actif)", "notes.txt : 3 versions"] }, title: "Trois versions" },
    { say: "On supprime l'objet : S3 ne l'efface pas mais pose un **marqueur de suppression** (`DeleteMarker`) ; la lecture normale renvoie « introuvable ».", cmd: "aws s3 rm s3://versions-demo/notes.txt && aws s3 ls s3://versions-demo", m: "^aws s3 rm s3://versions-demo/notes\\.txt( && aws s3 ls s3://versions-demo)?$", z: { ressources: ["s3://versions-demo (versionnement actif)", "notes.txt : 3 versions + marqueur de suppression"] }, title: "Supprimer" },
    { say: "Les versions sont toujours là : on identifie la plus récente (hors marqueur) par son `VersionId`.", cmd: "aws s3api list-object-versions --bucket versions-demo --query 'DeleteMarkers[].[Key,IsLatest]' --output text", title: "Le marqueur" },
    { say: "On supprime le marqueur de suppression pour **ressusciter** l'objet.", cmd: "aws s3api delete-object --bucket versions-demo --key notes.txt --version-id $(aws s3api list-object-versions --bucket versions-demo --query 'DeleteMarkers[0].VersionId' --output text) >/dev/null && aws s3 cp s3://versions-demo/notes.txt - ", m: "^aws s3api delete-object .+$", z: { ressources: ["s3://versions-demo (versionnement actif)", "notes.txt : 3 versions (restauré)"] }, title: "Restaurer" },
    { say: "**Piège** : le versionnement **augmente la facture** (chaque version est facturée) : combine-le avec une règle de **cycle de vie** qui expire les anciennes versions. Une fois activé, il ne peut plus être que **suspendu**, jamais désactivé." }
  ],
  recap: ["Versionnement : chaque écriture crée une version ; une suppression pose un marqueur.", "`put-bucket-versioning`, `list-object-versions`, supprimer le marqueur pour restaurer.", "Coût à maîtriser avec le cycle de vie."],
  quiz: [["Que se passe-t-il à la suppression d'un objet versionné ?", ["Un marqueur de suppression est ajouté", "Toutes les versions disparaissent", "Rien", "Le bucket est vidé"], "Les versions restent récupérables."], ["Peut-on désactiver le versionnement ?", ["Seulement le suspendre", "Oui, complètement", "Non, jamais suspendre", "Seulement en console"], "Les versions existantes subsistent."]]
},
{
  t: "S3 : empêcher l'accès public", goal: "Verrouiller un bucket et comprendre les politiques de bucket.",
  setup: `aws s3 mb s3://donnees-sensibles >/dev/null
cat > politique.json <<'EOF'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ExigerTLS",
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": ["arn:aws:s3:::donnees-sensibles", "arn:aws:s3:::donnees-sensibles/*"],
      "Condition": { "Bool": { "aws:SecureTransport": "false" } }
    }
  ]
}
EOF`,
  init: { compte: [], ressources: ["s3://donnees-sensibles"], reseau: [] },
  steps: [
    { say: "Un bucket est privé à la création (et, depuis 2023, les ACL sont désactivées par défaut : seule la politique compte), mais une mauvaise politique peut l'ouvrir au monde. AWS propose un **verrou global** : *Block Public Access*, qui prime sur les règles du bucket. On l'active toujours, sauf pour un site volontairement public.", z: {} },
    { say: "On active les quatre protections sur le bucket.", cmd: "aws s3api put-public-access-block --bucket donnees-sensibles --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true", z: { ressources: ["s3://donnees-sensibles (accès public bloqué)"] }, title: "Bloquer l'accès public" },
    { say: "On relit la configuration appliquée.", cmd: "aws s3api get-public-access-block --bucket donnees-sensibles --query 'PublicAccessBlockConfiguration' --output json", title: "Vérifier" },
    { say: "Une **politique de bucket** ajoute des règles au niveau du bucket. Celle-ci **refuse** tout accès qui n'est pas en HTTPS (`aws:SecureTransport` faux).", cmd: "cat politique.json", title: "Une politique de bucket" },
    { say: "On l'applique.", cmd: "aws s3api put-bucket-policy --bucket donnees-sensibles --policy file://politique.json", z: { ressources: ["s3://donnees-sensibles (accès public bloqué)", "politique : HTTPS obligatoire"] }, title: "Appliquer" },
    { say: "On vérifie qu'elle est en place.", cmd: "aws s3api get-bucket-policy --bucket donnees-sensibles --query 'Policy' --output text | jq -c '.Statement[] | {Sid, Effect}'", m: "^aws s3api get-bucket-policy .+$", title: "La lire" },
    { say: "**Piège** : un `\"Principal\": \"*\"` avec `Allow` rend l'objet lisible par **tout Internet**. Active aussi le **chiffrement par défaut** et la **journalisation d'accès** ; fais auditer les buckets par un outil dédié (IAM Access Analyzer, Config)." }
  ],
  recap: ["Block Public Access : verrou global au-dessus des règles du bucket.", "Politique de bucket : règles JSON (par exemple exiger HTTPS).", "`Principal: \"*\"` + `Allow` = public ; à proscrire sauf besoin voulu."],
  quiz: [["À quoi sert Block Public Access ?", ["Empêcher toute ouverture publique du bucket", "Chiffrer les objets", "Réduire le coût", "Activer le versionnement"], "Il prime sur les politiques."], ["Que signifie `Principal: \"*\"` ?", ["N'importe qui", "Le propriétaire", "Un rôle", "Un service AWS"], "Dangereux avec Allow."]]
},
{
  t: "S3 : cycle de vie et lien pré-signé", goal: "Automatiser l'expiration des objets et partager temporairement un fichier privé.",
  setup: `aws s3 mb s3://archives-demo >/dev/null
echo "contrat confidentiel" > contrat.txt
cat > cycle.json <<'EOF'
{
  "Rules": [
    {
      "ID": "expirer-les-logs",
      "Status": "Enabled",
      "Filter": { "Prefix": "logs/" },
      "Expiration": { "Days": 30 }
    }
  ]
}
EOF`,
  init: { compte: [], ressources: ["s3://archives-demo"], reseau: [] },
  steps: [
    { say: "Deux fonctions qui économisent du temps et de l'argent. Le **cycle de vie** applique des règles automatiques (déplacer vers un stockage moins cher, **expirer** après N jours). Le **lien pré-signé** donne un accès **temporaire** à un objet privé sans créer d'utilisateur.", cmd: "cat cycle.json", title: "Une règle de cycle de vie" },
    { say: "On applique la règle : tout objet du préfixe `logs/` est supprimé au bout de 30 jours.", cmd: "aws s3api put-bucket-lifecycle-configuration --bucket archives-demo --lifecycle-configuration file://cycle.json", z: { ressources: ["s3://archives-demo", "règle : logs/ expirent à 30 jours"] }, title: "Appliquer" },
    { say: "On relit la règle appliquée.", cmd: "aws s3api get-bucket-lifecycle-configuration --bucket archives-demo --query 'Rules[].[ID,Status,Expiration.Days]' --output text", title: "Vérifier" },
    { say: "On dépose un fichier privé.", cmd: "aws s3 cp contrat.txt s3://archives-demo/contrat.txt", title: "Un fichier privé" },
    { say: "`aws s3 presign` fabrique une **URL signée**, valable le temps demandé (ici 5 minutes ; 7 jours au maximum avec des clés d'utilisateur IAM) : quiconque la possède peut télécharger l'objet, puis elle expire.", cmd: "aws s3 presign s3://archives-demo/contrat.txt --expires-in 300 | sed -E 's/(Signature|AWSAccessKeyId)=[^&]+/\\1=…/g'", m: "^aws s3 presign .+$", sub: [[/Expires=\d+/, "Expires=1796900000"]], title: "Lien pré-signé" },
    { say: "L'URL contient l'identifiant, la date d'expiration et une **signature** calculée avec la clé secrète : modifier un caractère l'invalide.", z: {} },
    { say: "**Piège** : le lien pré-signé hérite des **droits de celui qui l'a créé** (vérifiés à chaque utilisation) et reste valable **jusqu'à son expiration, ou plus tôt si les identifiants qui l'ont créé sont révoqués, supprimés ou temporaires** (créé avec un rôle, il expire avec la session du rôle, même si tu demandes plus long). Il n'existe pas de bouton pour l'annuler seul : garde la durée **courte**, et ne le publie pas sur un canal public." }
  ],
  recap: ["Cycle de vie : transition et expiration automatiques par préfixe.", "`aws s3 presign` : URL temporaire vers un objet privé.", "Durée courte, droits hérités du créateur."],
  quiz: [["À quoi sert une règle d'expiration ?", ["Supprimer automatiquement les anciens objets", "Chiffrer", "Copier vers une autre région", "Bloquer l'accès"], "Pratique pour les journaux."], ["Qu'est-ce qu'un lien pré-signé ?", ["Une URL temporaire d'accès à un objet privé", "Un lien public permanent", "Un VPN", "Un certificat"], "Il expire à la date donnée."]]
},
{
  t: "VPC : votre réseau privé dans AWS", goal: "Créer un VPC et comprendre sa plage d'adresses.",
  init: { compte: [], ressources: [], reseau: [] },
  steps: [
    { say: "Un **VPC** (Virtual Private Cloud) est **votre réseau isolé** dans une région : vous choisissez la plage d'adresses IP (en notation CIDR), puis vous y découpez des **sous-réseaux**. Rien n'y entre ni n'en sort tant que vous ne l'autorisez pas. Un compte reçoit un VPC par défaut par région ; on crée les siens pour maîtriser l'architecture." },
    { say: "On crée un VPC avec la plage privée `10.0.0.0/16` (65 536 adresses) et on garde son identifiant dans une variable.", cmd: "VPC_ID=$(aws ec2 create-vpc --cidr-block 10.0.0.0/16 --query 'Vpc.VpcId' --output text)", z: { reseau: ["vpc 10.0.0.0/16"] }, title: "Créer le VPC" },
    { say: "L'identifiant ressemble à `vpc-0abc…` : il identifie le VPC dans toutes les commandes suivantes.", cmd: "echo $VPC_ID", title: "Son identifiant" },
    { say: "On lui donne un **nom** avec une étiquette (*tag*) `Name`. Les tags servent à retrouver, trier et facturer les ressources.", cmd: "aws ec2 create-tags --resources $VPC_ID --tags Key=Name,Value=reseau-prod", title: "Un nom" },
    { say: "On relit le VPC avec ses informations principales.", cmd: "aws ec2 describe-vpcs --vpc-ids $VPC_ID --query 'Vpcs[].[CidrBlock,State,Tags[0].Value]' --output text", title: "Vérifier" },
    { say: "**Piège** : choisis une plage qui **ne chevauche pas** celle de ton réseau d'entreprise ni d'autres VPC (impossible de les relier plus tard). Un `/16` laisse de la place pour de nombreux sous-réseaux ; la plage d'un VPC ne se redimensionne que par ajout de plages." }
  ],
  recap: ["VPC = réseau privé isolé, défini par un bloc CIDR.", "`create-vpc`, `create-tags`, `describe-vpcs`.", "Éviter les chevauchements d'adresses."],
  quiz: [["Quel est le rôle d'un VPC ?", ["Un réseau privé isolé dans une région", "Un serveur de fichiers", "Un VPN", "Un DNS"], "On y place sous-réseaux et ressources."], ["Pourquoi éviter les chevauchements de plages ?", ["On ne pourra pas relier les réseaux", "Le VPC sera plus lent", "Il coûte plus cher", "AWS le refuse toujours"], "Le routage entre réseaux deviendrait impossible."]]
},
{
  t: "Sous-réseaux, passerelle Internet et routes", goal: "Rendre un sous-réseau public en le reliant à Internet.",
  setup: `VPC_ID=$(aws ec2 create-vpc --cidr-block 10.0.0.0/16 --query 'Vpc.VpcId' --output text)`,
  init: { compte: [], ressources: [], reseau: ["vpc 10.0.0.0/16"] },
  steps: [
    { say: "Un VPC se découpe en **sous-réseaux**, chacun dans **une zone de disponibilité** (un ou plusieurs centres de données proches). Un sous-réseau est **public** s'il possède une route vers une **passerelle Internet** ; sinon il est **privé**. On place les serveurs web en public, les bases de données en privé." },
    { say: "On crée un sous-réseau `10.0.1.0/24` dans la zone `eu-west-3a`.", cmd: "SUBNET_ID=$(aws ec2 create-subnet --vpc-id $VPC_ID --cidr-block 10.0.1.0/24 --availability-zone eu-west-3a --query 'Subnet.SubnetId' --output text)", z: { reseau: ["vpc 10.0.0.0/16", "subnet 10.0.1.0/24 (eu-west-3a)"] }, title: "Un sous-réseau" },
    { say: "On crée une **passerelle Internet** et on la rattache au VPC.", cmd: "IGW_ID=$(aws ec2 create-internet-gateway --query 'InternetGateway.InternetGatewayId' --output text) && aws ec2 attach-internet-gateway --internet-gateway-id $IGW_ID --vpc-id $VPC_ID", m: "^IGW_ID=\\$\\(aws ec2 create-internet-gateway .+$", z: { reseau: ["vpc 10.0.0.0/16", "subnet 10.0.1.0/24 (eu-west-3a)", "internet gateway rattachée"] }, title: "La passerelle" },
    { say: "Une **table de routage** dit où envoyer le trafic. On en crée une et on ajoute la route `0.0.0.0/0` (tout le reste) vers la passerelle Internet.", cmd: "RT_ID=$(aws ec2 create-route-table --vpc-id $VPC_ID --query 'RouteTable.RouteTableId' --output text) && aws ec2 create-route --route-table-id $RT_ID --destination-cidr-block 0.0.0.0/0 --gateway-id $IGW_ID --query 'Return' --output text", m: "^RT_ID=\\$\\(aws ec2 create-route-table .+$", z: { reseau: ["vpc 10.0.0.0/16", "subnet 10.0.1.0/24 (eu-west-3a)", "internet gateway rattachée", "table de routage : 0.0.0.0/0 → igw"] }, title: "La route" },
    { say: "On **associe** la table au sous-réseau : il devient **public**.", cmd: "aws ec2 associate-route-table --route-table-id $RT_ID --subnet-id $SUBNET_ID --query 'AssociationId' --output text >/dev/null && echo associée", m: "^aws ec2 associate-route-table .+$", z: { reseau: ["vpc 10.0.0.0/16", "subnet 10.0.1.0/24 PUBLIC", "internet gateway rattachée", "table de routage : 0.0.0.0/0 → igw"] }, title: "Associer" },
    { say: "On relit les routes : le réseau local (`local`) et la sortie vers Internet.", cmd: "aws ec2 describe-route-tables --route-table-ids $RT_ID --query 'RouteTables[].Routes[].[DestinationCidrBlock,GatewayId]' --output text | sed -E 's/igw-[0-9a-f]+/igw-…/'", m: "^aws ec2 describe-route-tables .+$", title: "Vérifier" },
    { say: "**Piège** : une passerelle Internet seule ne suffit pas : il faut la **route** **et** que l'instance ait une **adresse IP publique** **et** que le **groupe de sécurité** laisse passer. Si une instance « n'a pas Internet », vérifie ces trois points dans l'ordre." }
  ],
  recap: ["Sous-réseau = plage dans une zone ; public = route vers une passerelle Internet.", "`create-subnet`, `create-internet-gateway`, `create-route`, `associate-route-table`.", "Pour sortir : route, IP publique et groupe de sécurité."],
  quiz: [["Qu'est-ce qui rend un sous-réseau public ?", ["Une route vers une passerelle Internet", "Son nom", "Sa taille", "Son DNS"], "Sans cette route, il est privé."], ["Que couvre la route 0.0.0.0/0 ?", ["Toute destination non listée", "Le réseau local", "Un seul hôte", "Le DNS"], "C'est la route par défaut."]]
},
{
  t: "Groupes de sécurité : le pare-feu des ressources", goal: "Autoriser précisément le trafic entrant vers une ressource.",
  setup: `VPC_ID=$(aws ec2 create-vpc --cidr-block 10.0.0.0/16 --query 'Vpc.VpcId' --output text)`,
  init: { compte: [], ressources: [], reseau: ["vpc 10.0.0.0/16"] },
  steps: [
    { say: "Un **groupe de sécurité** (*security group*) est un **pare-feu virtuel** attaché à une ressource (instance, base). Ses règles autorisent des flux : par défaut, **tout le trafic entrant est refusé** et tout le sortant autorisé. Il est **à état** : la réponse à une connexion autorisée passe automatiquement." },
    { say: "On crée un groupe dans le VPC.", cmd: "SG_ID=$(aws ec2 create-security-group --group-name web --description \"Serveurs web\" --vpc-id $VPC_ID --query 'GroupId' --output text)", z: { reseau: ["vpc 10.0.0.0/16", "sg/web : entrant fermé"] }, title: "Créer" },
    { say: "On autorise le **HTTPS** (TCP 443) depuis n'importe où.", cmd: "aws ec2 authorize-security-group-ingress --group-id $SG_ID --protocol tcp --port 443 --cidr 0.0.0.0/0 --query 'Return' --output text", z: { reseau: ["vpc 10.0.0.0/16", "sg/web : 443 depuis 0.0.0.0/0"] }, title: "Ouvrir 443" },
    { say: "On autorise **SSH** (TCP 22) uniquement depuis le réseau d'administration, jamais depuis tout Internet.", cmd: "aws ec2 authorize-security-group-ingress --group-id $SG_ID --protocol tcp --port 22 --cidr 203.0.113.0/24 --query 'Return' --output text", z: { reseau: ["vpc 10.0.0.0/16", "sg/web : 443 depuis 0.0.0.0/0", "sg/web : 22 depuis 203.0.113.0/24"] }, title: "Ouvrir 22 (restreint)" },
    { say: "On relit les règles d'entrée du groupe.", cmd: "aws ec2 describe-security-groups --group-ids $SG_ID --query 'SecurityGroups[].IpPermissions[].[FromPort,IpProtocol,IpRanges[0].CidrIp]' --output text", title: "Les règles" },
    { say: "On retire la règle SSH (révocation).", cmd: "aws ec2 revoke-security-group-ingress --group-id $SG_ID --protocol tcp --port 22 --cidr 203.0.113.0/24", z: { reseau: ["vpc 10.0.0.0/16", "sg/web : 443 depuis 0.0.0.0/0"] }, title: "Révoquer" },
    { say: "**Piège** : `0.0.0.0/0` sur le port 22 ou 3389 expose ta machine aux scans du monde entier en quelques minutes. Restreins les ports d'administration à une adresse précise, ou passe par **Session Manager** (SSM) qui n'ouvre aucun port. Les groupes de sécurité n'ont **que des règles d'autorisation** (pas de refus explicite)." }
  ],
  recap: ["Security group : pare-feu à état ; entrant fermé par défaut.", "`authorize-security-group-ingress` / `revoke-security-group-ingress`.", "Jamais 22 ou 3389 ouverts à tout le monde."],
  quiz: [["Trafic entrant par défaut dans un nouveau groupe ?", ["Tout refusé", "Tout autorisé", "Seulement HTTP", "Seulement SSH"], "Il faut autoriser explicitement."], ["Un groupe de sécurité peut-il contenir une règle de refus ?", ["Non, seulement des autorisations", "Oui", "Seulement en sortie", "Seulement pour SSH"], "Pour refuser explicitement, on utilise les ACL réseau."]]
}
];
