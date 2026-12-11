// Terraform, leçons 14 à 26.
const D = s => s.replace(/§\{/g, '${');
module.exports = [
{
  t: "Dépendances et ordre de création", goal: "Comprendre comment Terraform ordonne les ressources et quand forcer un ordre.",
  setup: D(`cat > main.tf <<'EOF'
resource "local_file" "base" {
  content  = "base\\n"
  filename = "base.txt"
}

resource "local_file" "derive" {
  content  = "Dérivé de §{local_file.base.filename}\\n"
  filename = "derive.txt"
}

resource "local_file" "dernier" {
  content    = "Après tout le monde\\n"
  filename   = "dernier.txt"
  depends_on = [local_file.derive]
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Terraform construit un **graphe de dépendances**. Quand `derive` utilise `local_file.base.filename`, la **dépendance est implicite** : `base` est créé en premier, sans que tu aies à le dire.", cmd: "cat main.tf", max: 20, title: "Lire" },
    { say: "Parfois la dépendance existe sans qu'aucune valeur ne circule (une règle réseau avant un serveur, par exemple). On la déclare à la main avec `depends_on`. Ici `dernier` attend `derive`.", z: {} },
    { say: "À l'`apply`, l'ordre des lignes « Creating... » le montre : base, puis derive, puis dernier. Les ressources indépendantes sont, elles, créées **en parallèle**.", cmd: "terraform apply -auto-approve | grep Creat", m: "^terraform apply -auto-approve( \\| grep Creat\\w*)?$", z: { state: ["terraform.tfstate"], real: ["base.txt", "derive.txt", "dernier.txt"] }, title: "Appliquer" },
    { say: "`terraform graph` produit le graphe au format DOT (que `dot` de Graphviz dessine). Les flèches vont de la ressource vers ce dont elle dépend.", cmd: "terraform graph | grep -- '->'", max: 8, m: "^terraform graph( \\| grep -- '->')?$", title: "Le graphe" },
    { say: "À la destruction, l'ordre est **inversé** : dernier, derive, puis base.", cmd: "terraform destroy -auto-approve | grep Destroying", m: "^terraform destroy -auto-approve( \\| grep Destroying)?$", z: { state: ["terraform.tfstate (vide)"], real: [] }, title: "Détruire dans l'autre sens" },
    { say: "**Piège** : n'abuse pas de `depends_on`. Il rend le plan plus conservateur (tout est recalculé quand la dépendance change). Préfère une référence réelle quand elle existe." }
  ],
  recap: ["Une référence crée une dépendance implicite.", "`depends_on` déclare une dépendance sans valeur échangée.", "Création dans l'ordre des dépendances, destruction en sens inverse ; le reste en parallèle."],
  quiz: [["Quand utiliser depends_on ?", ["Quand la dépendance n'apparaît dans aucune référence", "Toujours", "Jamais", "Pour les variables"], "Les références suffisent dans la plupart des cas."], ["Dans quel ordre détruit-on ?", ["Inverse de la création", "Le même ordre", "Aléatoire", "Alphabétique"], "Ce qui dépend des autres part en premier."]]
},
{
  t: "terraform_data et local-exec", goal: "Lancer une commande locale depuis Terraform, et savoir pourquoi c'est un dernier recours.",
  setup: D(`cat > main.tf <<'EOF'
variable "version_appli" {
  type    = string
  default = "1.0"
}

resource "terraform_data" "notification" {
  input = var.version_appli

  provisioner "local-exec" {
    command = "echo 'Déploiement de la version §{self.input}' > deploiement.log"
  }
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "`terraform_data` est une ressource **intégrée** (aucun provider à télécharger) qui sert de point d'attache : on y accroche des valeurs et des actions. Un **provisioner** `local-exec` lance une commande sur la machine qui exécute Terraform.", cmd: "cat main.tf", title: "Lire" },
    { say: "À la création, la commande s'exécute.", cmd: "terraform apply -auto-approve", max: 12, z: { state: ["terraform.tfstate"], real: ["deploiement.log"] }, title: "Appliquer" },
    { say: "La commande a laissé sa trace.", cmd: "cat deploiement.log", title: "Vérifier" },
    { say: "Un provisioner ne se relance **que lorsque la ressource est créée ou recréée**. Sans changement, rien ne se passe de nouveau.", cmd: "terraform apply -auto-approve", max: 4, title: "Rien de nouveau" },
    { say: "Pour relancer volontairement, on force le remplacement avec `-replace`. (On passe aussi la version en `-var` pour voir la valeur changer.)", cmd: "terraform apply -auto-approve -replace=terraform_data.notification -var=\"version_appli=2.0\"", m: "^terraform apply -auto-approve -replace=terraform_data\\.notification( -var[= ]\"?version_appli=2\\.0\"?)?$", max: 12, title: "Relancer" },
    { say: "**Piège** : HashiCorp présente les provisioners comme un **dernier recours** : ils sortent du modèle déclaratif (pas de plan fiable, pas d'idempotence, échec difficile à réparer). Préfère un provider dédié, ou une image/une configuration préparée par un outil adapté (Ansible, cloud-init)." }
  ],
  recap: ["`terraform_data` : ressource intégrée, sans provider.", "`provisioner \"local-exec\"` lance une commande locale à la création.", "Dernier recours : préférer les ressources déclaratives."],
  quiz: [["Quand un provisioner s'exécute-t-il ?", ["À la création ou recréation de la ressource", "À chaque plan", "À chaque apply", "À chaque init"], "Pas sur un simple apply sans changement."], ["Pourquoi éviter les provisioners ?", ["Ils sortent du modèle déclaratif", "Ils sont interdits", "Ils sont lents au démarrage", "Ils chiffrent l'état"], "On perd l'idempotence et la prévisibilité."]]
},
{
  t: "Modules : réutiliser du code", goal: "Découper une configuration en module local avec ses entrées et ses sorties.",
  setup: D(`mkdir -p modules/fichier
cat > modules/fichier/main.tf <<'EOF'
variable "nom" {
  type = string
}

variable "contenu" {
  type    = string
  default = "vide"
}

resource "local_file" "this" {
  content  = var.contenu
  filename = "§{var.nom}.txt"
}

output "chemin" {
  value = local_file.this.filename
}
EOF
cat > main.tf <<'EOF'
module "readme" {
  source  = "./modules/fichier"
  nom     = "readme"
  contenu = "Bienvenue\\n"
}

module "licence" {
  source = "./modules/fichier"
  nom    = "licence"
}

output "fichiers" {
  value = [module.readme.chemin, module.licence.chemin]
}
EOF`),
  init: { files: ["main.tf", "modules/fichier/main.tf"], state: [], real: [] },
  steps: [
    { say: "Un **module** est un dossier de configuration réutilisable avec des **entrées** (`variable`), des **sorties** (`output`) et des ressources. Tout dossier Terraform est déjà un module : le projet principal est le **module racine**.", cmd: "tree", z: {}, title: "La structure" },
    { say: "Le module racine **appelle** le module avec un bloc `module` : `source` donne son emplacement, les autres arguments sont ses variables d'entrée. Deux appels, deux ensembles de ressources.", cmd: "cat main.tf", title: "Appeler" },
    { say: "`terraform init` « installe » les modules (ici, une simple référence au dossier local).", cmd: "terraform init", max: 8, z: { files: ["main.tf", "modules/fichier/main.tf", ".terraform/modules"] }, title: "init" },
    { say: "On applique : les ressources des modules portent le préfixe `module.nom`.", cmd: "terraform apply -auto-approve", max: 20, drop: /^$/, z: { state: ["terraform.tfstate", "module.readme", "module.licence"], real: ["readme.txt", "licence.txt"] }, title: "Appliquer" },
    { say: "On lit les sorties : celle du racine reprend celles des modules avec `module.nom.sortie`.", cmd: "terraform state list", title: "Dans l'état" },
    { say: "**Piège** : un module ne voit pas les variables du parent : tout passe par ses entrées et ses sorties. C'est ce qui le rend réutilisable. Les modules publics du Terraform Registry s'appellent de la même façon, avec `source = \"namespace/nom/provider\"` et une `version`." }
  ],
  recap: ["Un module = un dossier avec variables, ressources, sorties.", "Appel : `module \"nom\" { source = \"...\" entrées }`.", "Lire une sortie : `module.nom.sortie`."],
  quiz: [["Comment un module reçoit-il des valeurs ?", ["Par ses variables d'entrée", "Par les variables du parent automatiquement", "Par le fichier d'état", "Par les outputs du parent"], "Les modules sont isolés."], ["Qu'est-ce que le module racine ?", ["Le dossier où l'on lance terraform", "Le premier module du registre", "Un module obligatoire de HashiCorp", "Le fichier d'état"], "Le dossier de travail courant."]]
},
{
  t: "Organiser un projet", goal: "Ranger la configuration en fichiers standard et préparer le dépôt Git.",
  setup: D(`cat > main.tf <<'EOF'
resource "local_file" "info" {
  content  = var.message
  filename = "info.txt"
}
EOF
cat > variables.tf <<'EOF'
variable "message" {
  type    = string
  default = "Bonjour"
}
EOF
cat > outputs.tf <<'EOF'
output "fichier" {
  value = local_file.info.filename
}
EOF
cat > versions.tf <<'EOF'
terraform {
  required_providers {
    local = {
      source  = "hashicorp/local"
      version = "~> 2.5"
    }
  }
}
EOF
cat > .gitignore <<'EOF'
.terraform/
*.tfstate
*.tfstate.*
*.tfvars
crash.log
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf", "variables.tf", "outputs.tf", "versions.tf", ".gitignore"], state: [], real: [] },
  steps: [
    { say: "Terraform lit **tous les fichiers `.tf`** d'un dossier comme un seul ensemble. Leur découpage n'a donc aucun effet technique : il sert la lisibilité. Une convention répandue : `main.tf`, `variables.tf`, `outputs.tf`, `versions.tf`.", cmd: "ls -a", max: 14, title: "Les fichiers standards" },
    { say: "Le `.gitignore` exclut les **dossiers de travail** (`.terraform/`), les **états** (secrets !) et les **fichiers de valeurs** (`*.tfvars`, souvent des secrets). On **commite**, en revanche, `.terraform.lock.hcl`.", cmd: "cat .gitignore", title: "Ce qu'on ne commite pas" },
    { say: "`terraform fmt -check -recursive` vérifie le format dans tous les sous-dossiers **sans rien modifier** : code retour 0 si tout est conforme. Idéal avant un commit ou en CI.", cmd: "terraform fmt -check -recursive; echo \"code : $?\"", m: "^terraform fmt -check -recursive; echo \"code : \\$\\?\"$", title: "Vérifier le format" },
    { say: "`terraform validate` contrôle la cohérence interne de l'ensemble des fichiers.", cmd: "terraform validate", title: "Valider" },
    { say: "Un dernier réflexe : décrire les variables et sorties (`description`), car ce sont l'interface du projet. Un `README` explique comment l'utiliser.", cmd: "cat variables.tf", title: "Documenter" },
    { say: "**Piège** : un fichier `*.tfvars` contient souvent des identifiants. Le `.gitignore` ci-dessus l'exclut ; si tu as besoin d'un exemple, commite `terraform.tfvars.example` sans secret." }
  ],
  recap: ["Tous les `.tf` d'un dossier forment un tout : découpage libre, convention `main`/`variables`/`outputs`/`versions`.", "Ignorer `.terraform/`, `*.tfstate*`, `*.tfvars` ; commiter `.terraform.lock.hcl`.", "`fmt -check` et `validate` avant de commiter."],
  quiz: [["Pourquoi ignorer les fichiers .tfstate ?", ["Ils peuvent contenir des secrets", "Ils sont trop petits", "Git ne les accepte pas", "Terraform les recrée toujours"], "L'état contient des valeurs sensibles en clair."], ["Terraform lit-il variables.tf avant main.tf ?", ["Il lit tous les .tf ensemble, sans ordre", "Oui, toujours", "Non, jamais variables.tf", "Seulement si on le demande"], "Les fichiers ne forment qu'un seul ensemble."]]
},
{
  t: "Expressions for et splat", goal: "Transformer des listes et des tables avec des expressions for.",
  setup: D(`cat > main.tf <<'EOF'
locals {
  serveurs = {
    web = { port = 80, public = true }
    api = { port = 8080, public = false }
    db  = { port = 5432, public = false }
  }
  noms = ["alpha", "beta", "gamma"]
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Une **expression `for`** construit une nouvelle liste ou table à partir d'une autre : l'équivalent d'un `map` en programmation. On s'entraîne dans la console avec les locals du fichier.", cmd: "cat main.tf", title: "Les données" },
    { say: "Entre crochets, on obtient une **liste**. On met chaque nom en majuscules.", cmd: "echo '[for n in local.noms : upper(n)]' | terraform console", title: "Liste" },
    { say: "Un `if` en fin d'expression **filtre**. On ne garde que les serveurs publics.", cmd: "echo '[for nom, s in local.serveurs : nom if s.public]' | terraform console", title: "Filtrer" },
    { say: "Avec des accolades et `=>`, on obtient une **table** : ici nom → port.", cmd: "echo '{for nom, s in local.serveurs : nom => s.port}' | terraform console", title: "Table" },
    { say: "La syntaxe **splat** `[*]` est un raccourci pour extraire un attribut de chaque élément d'une liste : `liste[*].attribut` équivaut à `[for x in liste : x.attribut]`.", cmd: "echo 'length(local.noms[*])' | terraform console", title: "Splat" },
    { say: "**Piège** : pour répéter un **sous-bloc** imbriqué dans une ressource (des règles de pare-feu, par exemple), on utilise un bloc `dynamic` qui s'appuie sur une expression for ; il est puissant mais illisible dès qu'on en abuse." }
  ],
  recap: ["`[for x in liste : expr]` → liste ; `{for k, v in table : k => expr}` → table.", "`if` en fin d'expression filtre.", "`liste[*].attribut` extrait un attribut de chaque élément."],
  quiz: [["Quel résultat donne `[for n in [\"a\",\"b\"] : upper(n)]` ?", ["[\"A\", \"B\"]", "{A, B}", "\"AB\"", "Une erreur"], "Entre crochets : une liste."], ["Que fait le `if` dans une expression for ?", ["Filtre les éléments", "Inverse la liste", "Crée une ressource", "Ajoute un élément"], "Seuls les éléments vrais sont gardés."]]
},
{
  t: "Où ranger l'état : les backends", goal: "Déplacer l'état vers un backend et comprendre pourquoi les équipes utilisent un backend distant.",
  setup: D(`cat > main.tf <<'EOF'
resource "local_file" "info" {
  content  = "Projet partagé\\n"
  filename = "info.txt"
}
EOF
terraform init -no-color > /dev/null && terraform apply -auto-approve -no-color > /dev/null`),
  init: { files: ["main.tf"], state: ["terraform.tfstate (local)"], real: ["info.txt"] },
  steps: [
    { say: "Par défaut, l'état est un fichier **local** à côté du code. C'est parfait seul, impossible en équipe : chacun aurait sa version de la réalité. Un **backend** décide où l'état est stocké.", cmd: "ls", title: "L'état local" },
    { say: "Un backend déclaré dans le bloc `terraform { backend ... }` change cet emplacement. Pour s'entraîner, on utilise le backend `local` avec un chemin différent. En production, ce serait un stockage distant (S3, Azure, GCS, HCP Terraform). Avec S3, le verrou s'active par `use_lockfile = true` ; l'ancien verrou par table DynamoDB (`dynamodb_table`) est déprécié.", hidden: "printf 'terraform {\\n  backend \"local\" {\\n    path = \"etats/dev.tfstate\"\\n  }\\n}\\n' > backend.tf", z: { files: ["main.tf", "backend.tf"] } },
    { say: "Changer de backend demande de relancer `init`. Avec `-migrate-state`, Terraform **copie** l'état existant vers le nouvel emplacement (`-force-copy` répond « oui » à sa place).", cmd: "terraform init -migrate-state -force-copy", max: 14, z: { files: ["main.tf", "backend.tf"], state: ["etats/dev.tfstate"] }, title: "Migrer l'état" },
    { say: "L'état est maintenant dans le sous-dossier choisi.", cmd: "ls etats", title: "Le nouvel emplacement" },
    { say: "Terraform n'a rien à changer : l'état migré correspond à la réalité.", cmd: "terraform plan", max: 6, title: "Aucun changement" },
    { say: "**Piège** : un backend distant doit offrir le **verrouillage** (`lock`) pour que deux `apply` simultanés ne s'écrasent pas, le **versionnement** et le **chiffrement**. Et le backend ne peut pas utiliser de variables : ses valeurs s'écrivent en dur ou par `-backend-config`." }
  ],
  recap: ["Un backend définit où vit l'état (local par défaut).", "`terraform init -migrate-state` copie l'état vers le nouveau backend.", "En équipe : backend distant avec verrou, versionnement et chiffrement."],
  quiz: [["Pourquoi un backend distant en équipe ?", ["Partager un état unique avec verrouillage", "Accélérer le plan", "Éviter les providers", "Réduire la taille du code"], "Tout le monde voit la même réalité, sans conflits."], ["Quelle option copie l'état vers un nouveau backend ?", ["-migrate-state", "-reconfigure", "-upgrade", "-lock=false"], "-reconfigure ignore l'ancien état au lieu de le copier."]]
},
{
  t: "Workspaces : plusieurs états, un même code", goal: "Isoler plusieurs environnements avec le même code grâce aux workspaces.",
  setup: D(`cat > main.tf <<'EOF'
resource "local_file" "env" {
  content  = "Environnement : §{terraform.workspace}\\n"
  filename = "env-§{terraform.workspace}.txt"
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: ["default"], real: [] },
  steps: [
    { say: "Un **workspace** est un état séparé pour le même code. Un dossier Terraform en a toujours au moins un, `default`. `terraform workspace list` les énumère ; l'étoile marque le workspace courant.", cmd: "terraform workspace list", title: "Lister" },
    { say: "`terraform workspace new` crée un workspace et s'y place. Le code peut lire son nom avec `terraform.workspace`, ce qui permet de varier noms et tailles.", cmd: "terraform workspace new dev", z: { state: ["default", "dev"] }, title: "Créer" },
    { say: "On applique dans `dev` : le fichier porte le nom du workspace.", cmd: "terraform apply -auto-approve", max: 10, z: { real: ["env-dev.txt"] }, title: "Appliquer dans dev" },
    { say: "On crée `prod` et on applique : un **second état**, un second fichier, sans toucher à `dev`.", cmd: "terraform workspace new prod && terraform apply -auto-approve", m: "^terraform workspace new prod && terraform apply -auto-approve$", max: 12, z: { state: ["default", "dev", "prod"], real: ["env-dev.txt", "env-prod.txt"] }, title: "Un autre environnement" },
    { say: "`terraform workspace select` change de workspace, `show` affiche le courant.", cmd: "terraform workspace select dev && terraform workspace show", m: "^terraform workspace select dev && terraform workspace show$", title: "Basculer" },
    { say: "**Piège** : les workspaces **partagent le même code et les mêmes identifiants**. Une erreur de workspace (appliquer dans `prod` en croyant être dans `dev`) est facile. Pour des environnements vraiment isolés (comptes distincts, droits différents), on préfère des dossiers ou des dépôts séparés." }
  ],
  recap: ["`workspace new`, `select`, `list`, `show` gèrent plusieurs états pour un même code.", "`terraform.workspace` donne le nom du workspace courant.", "Pratique pour de petits écarts ; pas pour séparer prod et dev en sécurité."],
  quiz: [["Que contient chaque workspace ?", ["Son propre état", "Son propre code", "Ses propres providers", "Son propre verrou de version"], "Le code est partagé, l'état est séparé."], ["Pourquoi se méfier des workspaces pour la production ?", ["Ils partagent code et identifiants : erreur facile", "Ils sont obsolètes", "Ils ne gèrent pas les variables", "Ils sont plus lents"], "Un mauvais workspace suffit à toucher la prod."]]
},
{
  t: "Renommer sans détruire : moved et state mv", goal: "Refactoriser le code sans recréer les ressources.",
  setup: D(`cat > main.tf <<'EOF'
resource "local_file" "ancien" {
  content  = "Données importantes\\n"
  filename = "donnees.txt"
}
EOF
terraform init -no-color > /dev/null && terraform apply -auto-approve -no-color > /dev/null`),
  init: { files: ["main.tf"], state: ["local_file.ancien"], real: ["donnees.txt"] },
  steps: [
    { say: "On veut renommer la ressource `ancien` en `nouveau` dans le code. Mais pour Terraform, un nom différent veut dire une **autre** ressource : il détruirait l'ancienne et créerait la nouvelle.", hidden: "sed -i 's/\"ancien\"/\"nouveau\"/' main.tf", z: { files: ["main.tf (ancien → nouveau)"] } },
    { say: "Le plan le confirme : suppression de `ancien`, création de `nouveau`. Sur une base de données, ce serait un désastre.", cmd: "terraform plan", max: 22, drop: /^\s+[+-] (content|directory|file|id|content_)/, title: "Le piège" },
    { say: "Le bloc **`moved`** dit à Terraform « cette ressource a changé de nom » : il met à jour l'état sans toucher à la réalité. Il se commite avec le code, pour que toute l'équipe en profite.", hidden: "printf '\\nmoved {\\n  from = local_file.ancien\\n  to   = local_file.nouveau\\n}\\n' >> main.tf", z: { files: ["main.tf (avec moved)"] } },
    { say: "Le plan indique désormais le déplacement, et **aucune destruction**.", cmd: "terraform plan", max: 12, title: "Le plan corrigé" },
    { say: "On applique : l'état est mis à jour, le fichier n'a pas été recréé.", cmd: "terraform apply -auto-approve", max: 10, z: { state: ["local_file.nouveau"] }, title: "Appliquer" },
    { say: "**Piège** : l'ancienne méthode, `terraform state mv local_file.ancien local_file.nouveau`, modifie l'état directement, sans trace dans le code : à réserver aux cas qu'un bloc `moved` ne couvre pas, et toujours après une sauvegarde de l'état." }
  ],
  recap: ["Renommer une ressource sans `moved` = destruction + recréation.", "`moved { from = ... to = ... }` rattache l'ancien nom au nouveau.", "`terraform state mv` fait de même sans trace dans le code."],
  quiz: [["Que se passe-t-il si on renomme une ressource sans moved ?", ["Terraform la détruit et la recrée", "Rien", "Le nom est mis à jour dans l'état", "Une erreur de syntaxe"], "Le nom fait partie de l'identité."], ["Où écrit-on le bloc moved ?", ["Dans le code, à commiter", "Dans l'état", "Dans le .gitignore", "En ligne de commande uniquement"], "Il documente le refactoring pour toute l'équipe."]]
},
{
  t: "Importer une ressource existante", goal: "Rattacher à Terraform un objet qui existe déjà.",
  setup: D(`cat > main.tf <<'EOF'
terraform {
  required_providers {
    random = {
      source = "hashicorp/random"
    }
  }
}

resource "random_id" "existant" {
  byte_length = 4
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: [], real: ["objet existant : p-9hUg"] },
  steps: [
    { say: "Quand de l'infrastructure existe déjà (créée à la main, par un autre outil), on peut l'**importer** : on écrit la ressource dans le code, puis on indique à Terraform « celle-ci correspond à cet objet réel ». Ici, un identifiant `p-9hUg` existe.", cmd: "cat main.tf", title: "Le code" },
    { say: "L'ancienne méthode est la commande `terraform import adresse identifiant`. L'objet entre dans l'état.", cmd: "terraform import random_id.existant p-9hUg", max: 8, z: { state: ["random_id.existant"] }, title: "terraform import" },
    { say: "L'état connaît maintenant la ressource.", cmd: "terraform state list", title: "Vérifier" },
    { say: "Le plan ne propose **aucune** création : le code décrit bien ce qui existe. Si le code ne correspondait pas, le plan afficherait les écarts à corriger.", cmd: "terraform plan", max: 6, title: "Contrôler" },
    { say: "La méthode moderne est le bloc `import`, qui se **relit dans un plan** et s'exécute avec un `apply`, donc dans la CI. Exemple : `import { to = random_id.existant  id = \"p-9hUg\" }`." },
    { say: "**Piège** : importer ne **génère pas le code** (sauf avec `-generate-config-out`, à relire soigneusement). Un import incomplet, c'est un plan qui veut modifier ou recréer l'objet : lis-le attentivement avant d'appliquer." }
  ],
  recap: ["`terraform import adresse id` rattache un objet réel à une ressource du code.", "Le bloc `import { to, id }` fait la même chose dans un plan relisible.", "Après import, `plan` doit montrer zéro changement."],
  quiz: [["À quoi sert import ?", ["Rattacher un objet existant à Terraform", "Copier du code d'un autre dépôt", "Charger des variables", "Télécharger un provider"], "L'objet entre dans l'état."], ["Que doit afficher le plan après un import réussi ?", ["Aucun changement", "Une création", "Une destruction", "Une erreur"], "Le code doit décrire l'objet tel qu'il existe."]]
},
{
  t: "Dérive et remplacement forcé", goal: "Détecter ce qui a changé en dehors de Terraform et le corriger.",
  setup: D(`cat > main.tf <<'EOF'
resource "local_file" "config" {
  content  = "port=8080\\n"
  filename = "config.txt"
}
EOF
terraform init -no-color > /dev/null && terraform apply -auto-approve -no-color > /dev/null`),
  init: { files: ["main.tf"], state: ["local_file.config"], real: ["config.txt"] },
  steps: [
    { say: "Quelqu'un supprime `config.txt` à la main, sans passer par Terraform. C'est de la **dérive** : la réalité ne correspond plus à l'état.", hidden: "rm config.txt", z: { real: [] } },
    { say: "`terraform plan` relit d'abord la réalité : le fichier est introuvable, donc l'objet est à créer (`+`). Avec une vraie API cloud, on verrait aussi « has been deleted outside of Terraform ».", cmd: "terraform plan", max: 22, drop: /^\s+[+] (content_|directory|file_|id )/, title: "Détecter" },
    { say: "`-refresh-only` ne propose que de mettre l'**état** à jour, sans toucher à l'infrastructure : il **nomme l'écart** (« has been deleted ») et accepte la réalité comme nouvelle référence. Utile quand un changement manuel est volontaire.", cmd: "terraform plan -refresh-only", max: 12, title: "Constater seulement" },
    { say: "Ici, on veut au contraire que le code l'emporte : `apply` recrée le fichier.", cmd: "terraform apply -auto-approve", max: 10, z: { real: ["config.txt"] }, title: "Corriger" },
    { say: "Si un objet existe mais fonctionne mal, `-replace=adresse` force sa destruction et sa recréation au prochain `apply`. (Ancienne commande équivalente : `terraform taint`.)", cmd: "terraform apply -auto-approve -replace=local_file.config", max: 12, title: "Forcer le remplacement" },
    { say: "**Piège** : la dérive n'est détectée que si Terraform **relit** la réalité : un `plan` programmé régulièrement en CI sert de détecteur d'écarts. Et mieux vaut empêcher les modifications manuelles que les corriger après coup." }
  ],
  recap: ["Dérive = la réalité ne correspond plus à l'état.", "`plan` la détecte ; `plan -refresh-only` met l'état à jour sans agir.", "`apply -replace=adresse` force la recréation d'un objet."],
  quiz: [["Que fait plan -refresh-only ?", ["Met à jour l'état sans modifier l'infrastructure", "Recrée tout", "Détruit l'état", "Applique le code"], "Il synchronise l'état avec la réalité."], ["Quelle option force la recréation d'une ressource ?", ["-replace=adresse", "-refresh=false", "-target", "-lock=false"], "Elle remplace taint."]]
},
{
  t: "Plans enregistrés", goal: "Enregistrer un plan, le relire, puis l'appliquer exactement tel quel.",
  setup: D(`cat > main.tf <<'EOF'
resource "local_file" "rapport" {
  content  = "Rapport mensuel\\n"
  filename = "rapport.txt"
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "`terraform plan -out=fichier` enregistre le plan dans un fichier **binaire**. L'`apply` suivant n'ajoute pas de calcul : il exécute **exactement** ce plan, sans refaire de plan ni demander confirmation.", cmd: "terraform plan -out=tfplan", max: 12, z: { files: ["main.tf", "tfplan"] }, title: "Enregistrer" },
    { say: "`terraform show tfplan` relit le plan enregistré, en texte.", cmd: "terraform show tfplan", max: 12, title: "Relire" },
    { say: "Avec `-json`, on obtient un format analysable : par exemple, lister les actions prévues pour une revue automatique en CI (blocage si une destruction apparaît).", cmd: "terraform show -json tfplan | jq -c '.resource_changes[] | {adresse: .address, actions: .change.actions}'", m: "^terraform show -json tfplan \\| jq .+$", title: "Analyser" },
    { say: "On applique ce plan précis.", cmd: "terraform apply tfplan", max: 10, z: { files: ["main.tf"], state: ["terraform.tfstate"], real: ["rapport.txt"] }, title: "Appliquer" },
    { say: "Un plan est **lié à un état** : si l'état change entre le plan et l'apply, Terraform refuse le plan périmé (« Saved plan is stale »). On évite ainsi d'appliquer quelque chose que personne n'a relu.", z: {} },
    { say: "**Piège** : un fichier de plan peut contenir des **valeurs sensibles** : ne le commite pas et ne le publie pas comme artefact public. Dans un pipeline, il se transmet entre l'étape « plan » et l'étape « apply » de façon protégée." }
  ],
  recap: ["`plan -out=f` enregistre ; `apply f` exécute exactement ce plan.", "`show f` et `show -json f` permettent de relire et d'analyser.", "Un plan périmé est refusé ; il peut contenir des secrets."],
  quiz: [["Quel avantage d'appliquer un plan enregistré ?", ["Appliquer exactement ce qui a été relu", "Aller plus vite uniquement", "Éviter l'état", "Changer de provider"], "Aucune surprise entre revue et exécution."], ["Peut-on publier un fichier de plan ?", ["Non, il peut contenir des secrets", "Oui sans risque", "Seulement en JSON", "Oui s'il est petit"], "Il peut inclure des valeurs sensibles."]]
},
{
  t: "Tester : preconditions et terraform test", goal: "Poser des garde-fous dans le code et écrire un test automatique.",
  setup: D(`mkdir -p tests
cat > main.tf <<'EOF'
variable "taille" {
  type    = number
  default = 3
}

resource "local_file" "liste" {
  content  = join("\\n", [for i in range(var.taille) : "élément §{i}"])
  filename = "liste.txt"

  lifecycle {
    precondition {
      condition     = var.taille > 0
      error_message = "La taille doit être positive."
    }
  }
}

output "lignes" {
  value = var.taille
}
EOF
cat > tests/liste.tftest.hcl <<'EOF'
run "taille_par_defaut" {
  command = plan

  assert {
    condition     = output.lignes == 3
    error_message = "La taille par défaut devrait être 3."
  }
}

run "refuse_une_taille_nulle" {
  command = plan

  variables {
    taille = 0
  }

  expect_failures = [local_file.liste]
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf", "tests/liste.tftest.hcl"], state: [], real: [] },
  steps: [
    { say: "Un bloc `precondition` (ou `postcondition`) dans `lifecycle` vérifie une hypothèse **pendant** le plan ou l'apply. Si elle est fausse, Terraform s'arrête avec ton message : c'est un garde-fou intégré au code.", cmd: "cat main.tf", max: 24, title: "Garde-fous" },
    { say: "`terraform test` exécute les fichiers `*.tftest.hcl`. Chaque `run` lance un plan (ou un apply) et vérifie des `assert`. Voici notre fichier de test.", cmd: "cat tests/liste.tftest.hcl", max: 24, title: "Un test" },
    { say: "On lance la batterie de tests. Le second `run` vérifie qu'une taille nulle est **bien refusée** (`expect_failures`).", cmd: "terraform test", max: 10, title: "Exécuter" },
    { say: "Cassons volontairement la règle : si on change la valeur par défaut, le test d'assertion échoue et le dit clairement.", hidden: "sed -i 's/default = 3/default = 4/' main.tf", z: { files: ["main.tf (taille = 4)", "tests/liste.tftest.hcl"] } },
    { say: "Le test détecte le changement.", cmd: "terraform test", max: 14, title: "Un test qui échoue" },
    { say: "**Piège** : un test en `command = apply` crée de **vraies** ressources puis les détruit. Pour des modules cloud, utilise `command = plan`, des providers simulés (`mock_provider`) ou un compte de test dédié." }
  ],
  recap: ["`precondition` / `postcondition` posent des garde-fous dans `lifecycle`.", "`terraform test` lance les `*.tftest.hcl` : `run`, `assert`, `expect_failures`.", "`command = plan` teste sans créer de ressources."],
  quiz: [["Que fait `terraform test` ?", ["Exécute les fichiers .tftest.hcl", "Teste la connexion réseau", "Valide les variables", "Formate le code"], "Il lance des plans ou des applies de test."], ["Quel mode évite de créer de vraies ressources ?", ["command = plan", "command = apply", "command = destroy", "command = import"], "Un plan ne crée rien."]]
},
{
  t: "Secrets et valeurs sensibles", goal: "Ne pas fuiter de secrets par l'affichage, l'état ou le dépôt.",
  setup: D(`cat > main.tf <<'EOF'
variable "mot_de_passe" {
  type      = string
  sensitive = true
}

resource "local_sensitive_file" "secret" {
  content  = var.mot_de_passe
  filename = "secret.txt"
}

resource "terraform_data" "trace" {
  input = var.mot_de_passe
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Une variable `sensitive = true` est **masquée** dans l'affichage (`(sensitive value)`). On la fournit par `TF_VAR_` pour ne pas l'écrire dans un fichier ni dans l'historique de commandes.", cmd: "TF_VAR_mot_de_passe=azerty123 terraform plan", max: 22, drop: /^\s+[+] (content_|directory|file_|id |input|output)/, title: "Plan masqué" },
    { say: "On applique (la valeur reste masquée à l'écran).", cmd: "TF_VAR_mot_de_passe=azerty123 terraform apply -auto-approve", max: 12, z: { state: ["terraform.tfstate"], real: ["secret.txt (droits 0700)"] }, title: "Appliquer" },
    { say: "Mais regardons l'**état** : la valeur y est stockée **en clair** (comme dans les fichiers de plan, et `terraform output -json` ou `-raw` l'affiche aussi en clair). `sensitive` est un masque d'affichage, pas un chiffrement.", cmd: "grep -c azerty123 terraform.tfstate", title: "Dans l'état" },
    { say: "C'est pourquoi on protège l'état : backend distant **chiffré**, accès restreint, jamais dans Git. Et on évite de faire passer les secrets par Terraform quand c'est possible : les lire à l'exécution depuis un coffre (Vault, AWS Secrets Manager) ou utiliser des identifiants à courte durée.", z: {} },
    { say: "Terraform récent propose aussi des valeurs **éphémères** (`ephemeral`, `write-only` arguments) qui ne sont **jamais écrites dans l'état ni dans le plan** : à privilégier quand le provider les gère.", z: {} },
    { say: "**Piège** : un secret passé par `-var` reste dans l'historique du shell et la liste des processus. Utilise `TF_VAR_`, un fichier non versionné ou, mieux, un coffre. Et ne mets jamais un secret dans un `default`." }
  ],
  recap: ["`sensitive = true` masque l'affichage, pas l'état.", "Fournir les secrets par `TF_VAR_`, un coffre ou des valeurs éphémères.", "Protéger l'état : backend chiffré, accès limité, hors de Git."],
  quiz: [["`sensitive = true` chiffre-t-il la valeur dans l'état ?", ["Non, il masque seulement l'affichage", "Oui", "Oui, mais seulement en JSON", "Il la supprime"], "L'état contient toujours la valeur."], ["Où ne jamais mettre un secret ?", ["Dans un default ou dans Git", "Dans TF_VAR_", "Dans un coffre", "Dans un backend chiffré"], "Un secret versionné est un secret compromis."]]
},
{
  t: "Terraform dans la CI", goal: "Automatiser les contrôles et lire les codes de retour d'un pipeline.",
  setup: D(`cat > main.tf <<'EOF'
resource "local_file" "release" {
  content  = "v1\\n"
  filename = "release.txt"
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Un pipeline CI enchaîne des commandes non interactives. Première porte : le **format**. `fmt -check` renvoie 0 si le code est conforme, un code d'erreur sinon : le pipeline échoue.", cmd: "terraform fmt -check; echo \"code : $?\"", m: "^terraform fmt -check; echo \"code : \\$\\?\"$", title: "Format" },
    { say: "Deuxième porte : la **validité**.", cmd: "terraform validate", title: "Valider" },
    { say: "Troisième : le plan, avec `-input=false` (ne jamais attendre une réponse humaine) et `-detailed-exitcode` : **0** = rien à changer, **1** = erreur, **2** = des changements sont prévus. Ici, le fichier n'existe pas encore, donc 2.", cmd: "terraform plan -input=false -detailed-exitcode > /dev/null; echo \"code : $?\"", m: "^terraform plan -input=false -detailed-exitcode > /dev/null; echo \"code : \\$\\?\"$", title: "Plan et code de retour" },
    { say: "Après l'apply, le même plan renvoie 0 : c'est la base d'un **contrôle de dérive** planifié (alerte si le code retourne 2).", cmd: "terraform apply -input=false -auto-approve > /dev/null; terraform plan -input=false -detailed-exitcode > /dev/null; echo \"code : $?\"", m: "^terraform apply -input=false -auto-approve > /dev/null; terraform plan -input=false -detailed-exitcode > /dev/null; echo \"code : \\$\\?\"$", z: { state: ["terraform.tfstate"], real: ["release.txt"] }, title: "Après apply" },
    { say: "Un pipeline sérieux sépare **plan** (sur chaque demande de fusion, résultat commenté) et **apply** (après validation, depuis la branche principale, avec un plan enregistré). Les identifiants cloud viennent de variables du pipeline ou d'une fédération d'identité, jamais du dépôt." },
    { say: "**Piège** : `-lock-timeout=60s` évite l'échec immédiat quand un autre job verrouille l'état, et `-auto-approve` ne doit exister que dans un pipeline protégé : en local, relis toujours le plan." }
  ],
  recap: ["`fmt -check`, `validate`, `plan -input=false -detailed-exitcode`.", "Codes du plan : 0 rien, 1 erreur, 2 changements.", "Plan sur chaque demande de fusion, apply après validation, secrets hors du dépôt."],
  quiz: [["Que signifie le code 2 de plan -detailed-exitcode ?", ["Des changements sont prévus", "Erreur", "Aucun changement", "État verrouillé"], "0 rien, 1 erreur, 2 changements."], ["Pourquoi -input=false en CI ?", ["Éviter d'attendre une saisie humaine", "Accélérer le plan", "Masquer les secrets", "Ignorer les erreurs"], "Un pipeline ne peut pas répondre à une question."]]
}
];
