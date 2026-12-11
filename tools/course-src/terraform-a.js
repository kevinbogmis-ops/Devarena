// Terraform, leçons 1 à 13. Les blocs HCL sont écrits par `setup` ; l'apprenant ne tape que des commandes.
const h = s => s.replace(/§\{/g, '${');
const files = (...x) => ({ files: x });
const MAIN_HELLO = `cat > main.tf <<'EOF'
terraform {
  required_providers {
    local = {
      source = "hashicorp/local"
    }
  }
}

resource "local_file" "bonjour" {
  content  = "Bonjour depuis Terraform\\n"
  filename = "bonjour.txt"
}
EOF`;
module.exports = [
{
  t: "L'infrastructure comme code et Terraform", goal: "Comprendre ce que Terraform fait et lire un premier fichier .tf.",
  setup: MAIN_HELLO,
  init: { files: [], state: [], real: [] },
  steps: [
    { say: "Au lieu de cliquer dans une console, on **décrit** l'infrastructure voulue dans des fichiers texte. **Terraform** compare cette description à la réalité et ne fait que la différence. On parle d'infrastructure as code : relisible, versionnée dans Git, rejouable." },
    { say: "`terraform version` confirme que l'outil est installé et donne sa version. Les fichiers de configuration portent l'extension `.tf` et s'écrivent en **HCL**.", cmd: "terraform version", max: 3, title: "L'outil" },
    { say: "Un dossier avec un fichier `main.tf` est un **projet Terraform**. On le liste.", cmd: "ls", z: { files: ["main.tf"] }, title: "Le projet" },
    { say: "Voici le fichier. Un bloc `resource` décrit **une chose à créer** : son type (`local_file`), son nom local (`bonjour`) et ses arguments. Ici, un fichier texte : Terraform sait gérer n'importe quoi qui a une API, et on s'entraîne sans compte cloud.", cmd: "cat main.tf", title: "Lire la configuration" },
    { say: "**Piège** : un fichier `.tf` est **déclaratif**. Il dit ce qu'on veut, pas comment l'obtenir. L'ordre des blocs n'a pas d'importance : Terraform déduit lui-même l'ordre de création." }
  ],
  recap: ["Terraform décrit l'infrastructure dans des fichiers `.tf` (langage HCL).", "Un bloc `resource \"type\" \"nom\"` déclare une ressource à gérer.", "L'approche est déclarative : on décrit le résultat, pas les étapes."],
  quiz: [["Que décrit un fichier .tf ?", ["L'état voulu de l'infrastructure", "La liste des étapes à exécuter dans l'ordre", "Les mots de passe", "Les journaux"], "Terraform calcule lui-même les actions pour atteindre cet état."], ["Quel est l'intérêt de décrire l'infrastructure en fichiers ?", ["La versionner et la rejouer", "La rendre plus lente", "Ne plus avoir besoin de cloud", "Éviter de la tester"], "Le code se relit, se versionne et se rejoue à l'identique."]]
},
{
  t: "Le cycle init, plan, apply", goal: "Créer une ressource avec le cycle de base de Terraform.",
  setup: MAIN_HELLO,
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Trois commandes forment le cœur du travail. D'abord `terraform init` : il télécharge les **providers** (les greffons qui savent parler à chaque service) dont la configuration a besoin.", cmd: "terraform init", z: { files: ["main.tf", ".terraform/ (providers)", ".terraform.lock.hcl"] }, max: 12, title: "init" },
    { say: "`terraform plan` compare le code à la réalité et affiche ce qui **serait** fait, sans rien modifier. `+` veut dire créer. C'est l'étape de relecture.", cmd: "terraform plan", max: 22, title: "plan" },
    { say: "`terraform apply` refait le plan puis demande confirmation. Avec `-auto-approve` on saute la question (à réserver aux essais et à la CI).", cmd: "terraform apply -auto-approve", z: { files: ["main.tf", ".terraform.lock.hcl"], state: ["terraform.tfstate"], real: ["bonjour.txt"] }, max: 18, title: "apply" },
    { say: "La ressource existe : le fichier a été créé comme décrit.", cmd: "cat bonjour.txt", title: "Vérifier" },
    { say: "Relançons `plan` : la réalité correspond au code, Terraform ne propose **rien**. C'est la propriété d'**idempotence** : appliquer deux fois donne le même résultat.", cmd: "terraform plan", max: 6, title: "Rien à faire" },
    { say: "**Piège** : `plan` peut afficher un résultat et la situation changer avant `apply`. Pour garantir que ce qui est appliqué est exactement ce qui a été relu, on enregistre le plan avec `-out` (leçon 23)." }
  ],
  recap: ["`init` télécharge les providers ; `plan` montre ; `apply` exécute.", "`+` créer, `~` modifier, `-` supprimer dans un plan.", "Un second `apply` sans changement ne fait rien : idempotence."],
  quiz: [["Quelle commande télécharge les providers ?", ["terraform init", "terraform plan", "terraform apply", "terraform fmt"], "init prépare le dossier de travail."], ["Que fait `terraform plan` ?", ["Affiche les changements prévus sans rien modifier", "Crée les ressources", "Supprime l'état", "Formate le code"], "C'est un aperçu : rien n'est modifié."]]
},
{
  t: "Syntaxe HCL : blocs, arguments, références", goal: "Lire et écrire du HCL : blocs, arguments, commentaires et références entre ressources.",
  setup: `cat > main.tf <<'EOF'
# Une clé aléatoire, puis un fichier qui s'en sert
resource "random_pet" "nom" {
  length = 2
}

resource "local_file" "carte" {
  content  = "Serveur : §{random_pet.nom.id}\\n"
  filename = "carte.txt"
}
EOF
terraform init -no-color > /dev/null`.replace(/§\{/g, '${'),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Un fichier HCL est fait de **blocs** : un type, des étiquettes entre guillemets, puis des **arguments** `nom = valeur` entre accolades. `#` ouvre un commentaire. Ici, deux ressources.", cmd: "cat main.tf", title: "Lire" },
    { say: "`random_pet.nom.id` est une **référence** : « l'identifiant de la ressource `random_pet` appelée `nom` ». `\"...${...}...\"` insère une valeur dans un texte. Terraform en déduit que la carte dépend du nom : il crée le nom d'abord." },
    { say: "`terraform validate` vérifie la syntaxe et la cohérence des références, sans toucher à rien.", cmd: "terraform validate", title: "Valider" },
    { say: "`terraform fmt` remet le code au **format standard** (indentation, alignement des `=`). On l'exécute avant chaque commit : il liste les fichiers modifiés, et rien s'il n'y avait rien à faire.", cmd: "terraform fmt", title: "Formater" },
    { say: "On applique : les valeurs inconnues avant création sont marquées « known after apply ».", cmd: "terraform apply -auto-approve", max: 24, z: { state: ["terraform.tfstate"], real: ["carte.txt"] }, title: "Appliquer" },
    { say: "**Piège** : l'indentation ne compte pas en HCL (contrairement à YAML), mais les **guillemets** et les accolades oui. Une erreur de frappe sur un nom référencé est détectée par `validate`, pas par `fmt`." }
  ],
  recap: ["Un bloc : `type \"étiquette\" \"nom\" { argument = valeur }`.", "`type.nom.attribut` référence une autre ressource.", "`validate` contrôle la syntaxe, `fmt` le format."],
  quiz: [["Que désigne `random_pet.nom.id` ?", ["L'attribut id de la ressource random_pet nommée nom", "Un fichier nommé id", "Une variable d'entrée", "Un commentaire"], "type.nom.attribut."], ["Quelle commande reformate le code ?", ["terraform fmt", "terraform validate", "terraform init", "terraform plan"], "fmt applique le style canonique."]]
},
{
  t: "Modifier, remplacer, détruire", goal: "Lire les symboles du plan et voir la différence entre mise à jour et remplacement.",
  setup: MAIN_HELLO + `
terraform init -no-color > /dev/null && terraform apply -auto-approve -no-color > /dev/null`,
  init: { files: ["main.tf"], state: ["terraform.tfstate"], real: ["bonjour.txt"] },
  steps: [
    { say: "On modifie la configuration : le contenu devient « Bonjour le monde ». Voici le changement dans `main.tf`.", hidden: "sed -i 's/Bonjour depuis Terraform/Bonjour le monde/' main.tf", z: {} },
    { say: "Le plan montre `-/+` : cette ressource **ne peut pas être modifiée en place**, elle est détruite puis recréée (`# forces replacement`). Les symboles : `+` créer, `-` supprimer, `~` modifier en place, `-/+` remplacer.", cmd: "terraform plan", max: 24, title: "Un remplacement" },
    { say: "On applique : l'ancien fichier est détruit, le nouveau créé.", cmd: "terraform apply -auto-approve", max: 16, title: "Appliquer" },
    { say: "Le contenu a changé.", cmd: "cat bonjour.txt", title: "Vérifier" },
    { say: "`terraform destroy` supprime **tout ce que le projet gère** (et seulement lui). Le fichier disparaît, la configuration reste.", cmd: "terraform destroy -auto-approve", max: 16, z: { state: ["terraform.tfstate (vide)"], real: [] }, title: "Détruire" },
    { say: "**Piège** : lis toujours la ligne finale « Plan: x to add, y to change, z to destroy ». Un `to destroy` inattendu sur une base de données est le moment de s'arrêter, pas de continuer." }
  ],
  recap: ["`~` modifie en place, `-/+` détruit puis recrée, `+` crée, `-` supprime.", "`# forces replacement` désigne l'argument qui impose le remplacement.", "`destroy` supprime tout ce que le projet gère."],
  quiz: [["Que signifie `-/+` dans un plan ?", ["Remplacement : destruction puis recréation", "Modification en place", "Création", "Ressource ignorée"], "Certains arguments ne peuvent pas être changés sans recréer."], ["Que fait `terraform destroy` ?", ["Supprime les ressources gérées par le projet", "Efface le dossier", "Désinstalle Terraform", "Supprime les providers"], "Il agit sur ce que l'état connaît."]]
},
{
  t: "L'état : terraform.tfstate", goal: "Comprendre le fichier d'état et l'inspecter avec les commandes dédiées.",
  setup: MAIN_HELLO + `
terraform init -no-color > /dev/null && terraform apply -auto-approve -no-color > /dev/null`,
  init: { files: ["main.tf"], state: ["terraform.tfstate"], real: ["bonjour.txt"] },
  steps: [
    { say: "Terraform doit savoir **ce qu'il a déjà créé**. Il le consigne dans l'**état** : le fichier `terraform.tfstate`, un JSON. Sans lui, il ne saurait pas que `bonjour.txt` lui appartient et voudrait le recréer." },
    { say: "`terraform state list` énumère les ressources connues.", cmd: "terraform state list", title: "Lister" },
    { say: "`terraform state show` détaille une ressource : tous ses attributs réels, y compris ceux calculés (l'identifiant, les empreintes).", cmd: "terraform state show local_file.bonjour", max: 14, title: "Détailler" },
    { say: "`terraform show` affiche tout l'état de façon lisible. Le fichier brut est du JSON, à ne **jamais modifier à la main**.", cmd: "terraform show", max: 12, title: "Tout voir" },
    { say: "Le fichier d'état est un JSON versionné. Regardons son début.", cmd: "head -n 6 terraform.tfstate", title: "Le fichier brut" },
    { say: "**Piège** : l'état peut contenir des **secrets** en clair (mots de passe générés, clés). Ne le commite jamais dans Git ; en équipe, on le stocke dans un backend distant et protégé (leçon 19)." }
  ],
  recap: ["L'état (`terraform.tfstate`) relie le code aux objets réels.", "`state list`, `state show`, `show` pour l'inspecter.", "Ne jamais l'éditer à la main ni le commiter."],
  quiz: [["Pourquoi Terraform garde-t-il un état ?", ["Pour savoir ce qu'il gère déjà", "Pour accélérer l'affichage", "Pour stocker le code", "Pour chiffrer le disque"], "Sans état, il ne saurait pas que les ressources existent."], ["Peut-on commiter terraform.tfstate dans Git ?", ["Non : il peut contenir des secrets", "Oui, c'est recommandé", "Oui, mais seulement sur main", "Seulement en lecture seule"], "On utilise un backend distant et on ignore le fichier."]]
},
{
  t: "Providers et verrouillage des versions", goal: "Déclarer les providers, contraindre leurs versions et comprendre le fichier de verrou.",
  setup: `cat > main.tf <<'EOF'
terraform {
  required_version = ">= 1.5"
  required_providers {
    local = {
      source  = "hashicorp/local"
      version = "~> 2.5"
    }
    random = {
      source  = "hashicorp/random"
      version = ">= 3.5, < 4.0"
    }
  }
}

resource "random_id" "suffixe" {
  byte_length = 2
}
EOF`,
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Un **provider** est un greffon qui traduit tes ressources en appels d'API (AWS, Docker, GitHub…). Le bloc `required_providers` dit lesquels utiliser, d'où ils viennent (`source`) et quelles versions sont acceptables.", cmd: "cat main.tf", title: "Déclarer" },
    { say: "`~> 2.5` signifie « 2.5 ou plus, sans changer de version majeure » (2.x). `>= 3.5, < 4.0` borne explicitement. Contrainte trop large = mises à jour surprises, trop serrée = blocage.", z: {} },
    { say: "`terraform init` télécharge les versions choisies et note ce choix dans un fichier de **verrou**.", cmd: "terraform init", max: 14, z: { files: ["main.tf", ".terraform.lock.hcl"] }, title: "Télécharger" },
    { say: "`.terraform.lock.hcl` fige les versions exactes (et leurs empreintes). **Il se commite** : toute l'équipe et la CI utiliseront les mêmes versions.", cmd: "cat .terraform.lock.hcl", max: 12, title: "Le verrou" },
    { say: "`terraform providers` résume les providers requis par le projet.", cmd: "terraform providers", title: "Récapituler" },
    { say: "**Piège** : le dossier `.terraform/` (les binaires téléchargés) ne se commite **pas**, mais `.terraform.lock.hcl` si. Pour monter de version volontairement : `terraform init -upgrade`." }
  ],
  recap: ["`required_providers` : source et contrainte de version.", "`init` télécharge et écrit `.terraform.lock.hcl`.", "Commiter le verrou, ignorer `.terraform/`."],
  quiz: [["Que fait `version = \"~> 2.5\"` ?", ["Accepte 2.5 et les 2.x suivantes", "Accepte toutes les versions", "Impose 2.5 exactement", "Accepte 3.0"], "L'opérateur ~> autorise le dernier chiffre à monter."], ["Quel fichier commiter pour figer les versions ?", [".terraform.lock.hcl", "terraform.tfstate", ".terraform/", "plan.out"], "Le verrou garantit les mêmes providers partout."]]
},
{
  t: "Variables d'entrée", goal: "Paramétrer une configuration avec des variables, leurs valeurs par défaut et leurs sources.",
  setup: `cat > main.tf <<'EOF'
variable "environnement" {
  type        = string
  description = "Nom de l'environnement"
  default     = "dev"
}

resource "local_file" "info" {
  content  = "Environnement : §{var.environnement}\\n"
  filename = "info-§{var.environnement}.txt"
}
EOF
terraform init -no-color > /dev/null`.replace(/§\{/g, '${'),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Une **variable d'entrée** rend la configuration réutilisable : même code, valeurs différentes (dev, test, prod). On la déclare avec `variable` et on la lit avec `var.nom`.", cmd: "cat main.tf", title: "Déclarer" },
    { say: "Sans rien préciser, la valeur par défaut s'applique : `dev`.", cmd: "terraform plan", max: 14, title: "Par défaut" },
    { say: "`-var` change la valeur pour cette commande. C'est la priorité la plus haute en ligne de commande.", cmd: "terraform plan -var=\"environnement=prod\"", m: "^terraform plan -var[= ]\"?environnement=prod\"?$", max: 14, title: "-var" },
    { say: "Pour ne pas retaper, on met les valeurs dans un fichier `terraform.tfvars`, lu automatiquement.", cmd: "echo 'environnement = \"test\"' > terraform.tfvars && terraform apply -auto-approve", max: 12, z: { files: ["main.tf", "terraform.tfvars"], real: ["info-test.txt"], state: ["terraform.tfstate"] }, m: "^echo .+ > terraform\\.tfvars && terraform apply -auto-approve$", title: "terraform.tfvars" },
    { say: "Une variable d'environnement `TF_VAR_nom` fonctionne aussi et évite d'écrire les valeurs dans des fichiers (pratique en CI). Mais sa priorité est **plus faible** que `terraform.tfvars` : ici elle est ignorée, la valeur reste `test` et le plan ne propose aucun changement.", cmd: "TF_VAR_environnement=ci terraform plan", max: 10, title: "TF_VAR_" },
    { say: "**Piège** : l'ordre de priorité va du plus faible au plus fort : valeur par défaut, variables d'environnement `TF_VAR_`, `terraform.tfvars`, `*.auto.tfvars`, puis `-var` et `-var-file`. En cas de doute, `terraform plan` montre la valeur retenue." }
  ],
  recap: ["`variable \"nom\" { type, default, description }` puis `var.nom`.", "Sources : défaut, `terraform.tfvars`, `-var`, `-var-file`, `TF_VAR_nom`.", "Un `default` rend la variable facultative."],
  quiz: [["Comment lit-on la variable `region` ?", ["var.region", "variable.region", "$region", "local.region"], "Le préfixe var."], ["Quel fichier est lu automatiquement pour les valeurs ?", ["terraform.tfvars", "variables.tf", "values.txt", "env.hcl"], "terraform.tfvars et *.auto.tfvars sont chargés sans option."]]
},
{
  t: "Types et validation des variables", goal: "Typer les variables et refuser les valeurs incorrectes avant d'agir.",
  setup: `cat > main.tf <<'EOF'
variable "taille" {
  type        = number
  description = "Nombre d'instances (1 à 5)"
  default     = 2

  validation {
    condition     = var.taille >= 1 && var.taille <= 5
    error_message = "La taille doit être comprise entre 1 et 5."
  }
}

variable "etiquettes" {
  type    = map(string)
  default = { equipe = "infra", projet = "demo" }
}

variable "regions" {
  type    = list(string)
  default = ["eu-west-3", "eu-west-1"]
}

output "resume" {
  value = "§{var.taille} instances, régions : §{join(", ", var.regions)}"
}
EOF
terraform init -no-color > /dev/null`.replace(/§\{/g, '${'),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Les types évitent les erreurs bêtes. Les principaux : `string`, `number`, `bool`, et les collections `list(...)`, `map(...)`, `set(...)`, `object({...})`. Voici trois variables typées.", cmd: "cat main.tf", max: 30, title: "Lire" },
    { say: "Le bloc `validation` pose une règle métier. Une valeur hors limites est refusée **avant** tout appel d'API.", cmd: "terraform plan -var=\"taille=9\"", m: "^terraform plan -var[= ]\"?taille=9\"?$", max: 14, title: "Valeur refusée" },
    { say: "Un mauvais **type** est refusé aussi : un texte à la place d'un nombre.", cmd: "terraform plan -var=\"taille=beaucoup\"", m: "^terraform plan -var[= ]\"?taille=\\w+\"?$", max: 12, title: "Mauvais type" },
    { say: "Avec une valeur correcte, le plan passe et on lit la sortie.", cmd: "terraform plan -var=\"taille=3\"", m: "^terraform plan -var[= ]\"?taille=[1-5]\"?$", max: 12, title: "Valeur valide" },
    { say: "Pour une liste ou une table, on passe du HCL entre apostrophes.", cmd: "terraform plan -var='regions=[\"eu-west-3\"]'", m: "^terraform plan -var[= ]'regions=.+'$", max: 12, title: "Une liste" },
    { say: "**Piège** : sans `type`, Terraform devine, et `\"3\"` (texte) et `3` (nombre) se confondent parfois. Type toujours tes variables et décris-les : ce sont la documentation de ton module." }
  ],
  recap: ["Types : `string`, `number`, `bool`, `list`, `map`, `set`, `object`.", "`validation { condition, error_message }` refuse les valeurs invalides.", "Toujours typer et décrire les variables."],
  quiz: [["À quoi sert un bloc validation ?", ["Refuser une valeur incorrecte avant d'agir", "Chiffrer la variable", "Formater le code", "Créer la ressource"], "L'erreur arrive tôt, avec un message clair."], ["Quel type représente une table clé/valeur de textes ?", ["map(string)", "list(string)", "set(string)", "bool"], "map = clés nommées."]]
},
{
  t: "Sorties : output", goal: "Exposer des valeurs calculées et les récupérer en ligne de commande.",
  setup: `cat > main.tf <<'EOF'
resource "random_pet" "serveur" {
  length = 2
}

resource "random_password" "base" {
  length  = 16
  special = false
}

output "nom_serveur" {
  value       = random_pet.serveur.id
  description = "Nom généré pour le serveur"
}

output "mot_de_passe" {
  value     = random_password.base.result
  sensitive = true
}
EOF
terraform init -no-color > /dev/null && terraform apply -auto-approve -no-color > /dev/null`,
  init: { files: ["main.tf"], state: ["terraform.tfstate"], real: ["random_pet", "random_password"] },
  steps: [
    { say: "Un bloc `output` **publie** une valeur à la fin d'un `apply` : une adresse IP, un nom, un identifiant. Il sert à l'humain, à un script ou à un autre module.", cmd: "cat main.tf", max: 22, title: "Déclarer" },
    { say: "`terraform output` affiche toutes les sorties. Celle marquée `sensitive` est masquée.", cmd: "terraform output", title: "Lire" },
    { say: "`-raw` donne la valeur brute, sans guillemets : idéale pour la passer à une autre commande.", cmd: "terraform output -raw nom_serveur", title: "Valeur brute" },
    { say: "`-json` rend tout en JSON, que `jq` peut analyser dans un script.", cmd: "terraform output -json nom_serveur", title: "En JSON" },
    { say: "Pour afficher une valeur sensible volontairement, on la demande par son nom.", cmd: "terraform output -raw mot_de_passe | wc -c", title: "Une valeur sensible" },
    { say: "**Piège** : `sensitive = true` masque l'affichage, mais la valeur reste **en clair dans l'état**. Ce n'est pas du chiffrement : protège l'état lui-même (leçon 25)." }
  ],
  recap: ["`output \"nom\" { value = ... }` publie une valeur.", "`terraform output [-raw|-json] nom` la lit.", "`sensitive` masque l'affichage mais pas l'état."],
  quiz: [["Que fait `terraform output -raw nom` ?", ["Affiche la valeur brute, sans guillemets", "Supprime la sortie", "Chiffre la sortie", "Met à jour l'état"], "Pratique dans un script."], ["`sensitive = true` protège la valeur dans l'état ?", ["Non : seul l'affichage est masqué", "Oui, elle est chiffrée", "Oui, elle est supprimée", "Seulement avec -raw"], "L'état contient toujours la valeur en clair."]]
},
{
  t: "Locals, expressions et fonctions", goal: "Factoriser avec des locals et calculer avec des fonctions et des conditions.",
  setup: `cat > main.tf <<'EOF'
variable "env" {
  type    = string
  default = "prod"
}

locals {
  prefixe  = "app-§{var.env}"
  replicas = var.env == "prod" ? 3 : 1
  tags     = merge({ projet = "demo" }, { env = var.env })
}
EOF
terraform init -no-color > /dev/null`.replace(/§\{/g, '${'),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "`locals` définit des valeurs calculées, réutilisables avec `local.nom`. C'est la façon d'éviter de répéter une expression. Ici : un préfixe, un nombre de réplicas qui dépend de l'environnement, et des étiquettes.", cmd: "cat main.tf", title: "Lire" },
    { say: "`terraform console` ouvre un terminal pour **évaluer des expressions** sans rien créer : idéal pour comprendre une fonction. On lui envoie une expression par l'entrée standard.", cmd: "echo 'local.replicas' | terraform console", title: "Conditions" },
    { say: "L'opérateur `condition ? si_vrai : si_faux` est le seul « if » de HCL. Ici `prod` donne 3.", cmd: "echo 'local.prefixe' | terraform console", title: "Interpolation" },
    { say: "Terraform fournit des dizaines de **fonctions** : `upper`, `lower`, `join`, `split`, `length`, `format`, `merge`, `lookup`, `contains`…", cmd: "echo 'upper(join(\"-\", [\"a\", \"b\", \"c\"]))' | terraform console", m: "^echo .+ \\| terraform console$", title: "Fonctions" },
    { say: "`merge` fusionne des tables : utile pour des étiquettes communes plus des spécifiques.", cmd: "echo 'local.tags' | terraform console", title: "Fusionner" },
    { say: "**Piège** : HCL n'a pas de fonctions définies par l'utilisateur, ni de boucles `for` d'instructions. On calcule avec des expressions ; pour répéter des ressources, on utilise `count` et `for_each` (leçon suivante)." }
  ],
  recap: ["`locals { nom = expression }` puis `local.nom`.", "`condition ? a : b` : la condition HCL.", "`terraform console` évalue des expressions sans rien créer."],
  quiz: [["Comment lit-on un local nommé `prefixe` ?", ["local.prefixe", "locals.prefixe", "var.prefixe", "prefixe"], "Au singulier : local."], ["Comment tester une fonction rapidement ?", ["terraform console", "terraform plan", "terraform fmt", "terraform graph"], "La console évalue sans créer."]]
},
{
  t: "Répéter : count et for_each", goal: "Créer plusieurs ressources similaires sans copier-coller.",
  setup: `cat > main.tf <<'EOF'
variable "noms" {
  type    = set(string)
  default = ["alice", "bob", "carol"]
}

resource "local_file" "salut" {
  for_each = var.noms
  content  = "Bonjour §{each.key}\\n"
  filename = "salut-§{each.key}.txt"
}

resource "local_file" "numero" {
  count    = 2
  content  = "Fichier n°§{count.index}\\n"
  filename = "numero-§{count.index}.txt"
}
EOF
terraform init -no-color > /dev/null`.replace(/§\{/g, '${'),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "`count = N` crée N copies, indexées 0, 1, 2… `for_each` crée une instance **par élément** d'une collection, repérée par sa clé. Voici les deux dans le même fichier.", cmd: "cat main.tf", max: 20, title: "Lire" },
    { say: "Le plan prévoit 5 ressources : 3 par `for_each` et 2 par `count`.", cmd: "terraform plan", max: 8, drop: /^\s*[+~-].*(= |\{|\})/, title: "Planifier" },
    { say: "On applique, puis on liste l'état : chaque instance est identifiée par sa clé (`[\"alice\"]`) ou son index (`[0]`).", cmd: "terraform apply -auto-approve > /dev/null && terraform state list", m: "^terraform apply -auto-approve > /dev/null && terraform state list$", z: { state: ["terraform.tfstate"], real: ["salut-alice.txt", "salut-bob.txt", "salut-carol.txt", "numero-0.txt", "numero-1.txt"] }, title: "Appliquer" },
    { say: "On retire `bob` de la liste : seul `salut-bob.txt` est supprimé, les autres ne bougent pas. C'est tout l'intérêt de `for_each`.", hidden: "sed -i 's/\"alice\", \"bob\", \"carol\"/\"alice\", \"carol\"/' main.tf", z: { real: ["salut-alice.txt", "salut-carol.txt", "numero-0.txt", "numero-1.txt"] } },
    { say: "Avec `count`, retirer un élément du **milieu** d'une liste décale les index : Terraform proposerait de recréer les suivants. C'est la raison pour laquelle on préfère `for_each` quand les éléments ont un nom.", cmd: "terraform plan", max: 40, drop: /Refreshing state/, title: "Seul bob est retiré" },
    { say: "**Piège** : les clés d'un `for_each` doivent être connues **avant** le plan (pas dérivées d'un attribut « known after apply »), sinon Terraform refuse. Elles ne peuvent pas non plus être des valeurs **sensibles** (variable `sensitive`) : extrais d'abord des clés non sensibles." }
  ],
  recap: ["`count` : N copies indexées ; `for_each` : une instance par clé.", "`each.key`, `each.value`, `count.index` dans le bloc.", "`for_each` supporte mieux les ajouts et retraits au milieu."],
  quiz: [["Quand préférer for_each à count ?", ["Quand les éléments ont des noms qui peuvent changer", "Quand on veut exactement 3 copies", "Jamais", "Pour les variables"], "Les index de count se décalent quand on retire un élément."], ["Comment lire la clé courante dans for_each ?", ["each.key", "count.index", "var.key", "self.key"], "each.key et each.value."]]
},
{
  t: "Sources de données (data)", goal: "Lire des informations existantes sans les gérer.",
  setup: `echo "contenu géré par une autre équipe" > externe.txt
cat > main.tf <<'EOF'
data "local_file" "externe" {
  filename = "externe.txt"
}

resource "local_file" "copie" {
  content  = upper(data.local_file.externe.content)
  filename = "copie.txt"
}

output "taille" {
  value = length(data.local_file.externe.content)
}
EOF
terraform init -no-color > /dev/null`,
  init: { files: ["main.tf", "externe.txt"], state: [], real: ["externe.txt (hors Terraform)"] },
  steps: [
    { say: "Un bloc `resource` **crée et gère**. Un bloc `data` ne fait que **lire** quelque chose qui existe déjà : une image machine, un réseau créé ailleurs, un secret. Ici, on lit un fichier créé par quelqu'un d'autre.", cmd: "cat main.tf", title: "Lire" },
    { say: "On le référence avec le préfixe `data.` : `data.local_file.externe.content`. Terraform lit la source pendant le plan.", cmd: "terraform plan", max: 20, title: "Planifier" },
    { say: "Après l'`apply`, seule la **copie** est dans l'état comme ressource gérée ; la source est lue, jamais modifiée.", cmd: "terraform apply -auto-approve", max: 12, z: { state: ["terraform.tfstate", "data.local_file.externe", "local_file.copie"], real: ["externe.txt (hors Terraform)", "copie.txt"] }, title: "Appliquer" },
    { say: "Le résultat est calculé à partir des données lues.", cmd: "cat copie.txt", title: "Vérifier" },
    { say: "**Piège** : un `data` qui lit quelque chose qui n'existe pas fait échouer le plan, et un `data` dépend de la réalité : il peut changer de valeur d'un plan à l'autre. Il sert à *consulter*, jamais à *créer*." }
  ],
  recap: ["`data \"type\" \"nom\" {}` lit, `resource` crée.", "Référence : `data.type.nom.attribut`.", "Une source de données ne modifie rien."],
  quiz: [["Quelle différence entre data et resource ?", ["data lit un objet existant, resource le crée et le gère", "data est plus rapide", "resource ne sert qu'aux tests", "Aucune"], "Le data ne gère pas l'objet."], ["Comment référence-t-on une source de données ?", ["data.type.nom.attribut", "resource.type.nom", "type.nom.attribut", "source.nom"], "Le préfixe data."]]
}
];
