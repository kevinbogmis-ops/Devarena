// Terraform, leçons 27 à 32 (approfondissement).
const D = s => s.replace(/§\{/g, '${');
module.exports = [
{
  t: "lifecycle : protéger et contrôler les changements", goal: "Empêcher la destruction d'une ressource critique et ignorer des modifications faites ailleurs.",
  setup: D(`cat > main.tf <<'EOF'
variable "message" {
  type    = string
  default = "v1"
}

resource "local_file" "important" {
  content  = "donnée critique\\n"
  filename = "important.txt"

  lifecycle {
    prevent_destroy = true
  }
}

resource "local_file" "config" {
  content  = "message=§{var.message}\\n"
  filename = "config.txt"

  lifecycle {
    ignore_changes = [content]
  }
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Le bloc `lifecycle` change la manière dont Terraform traite une ressource. Ici deux protections : `prevent_destroy` sur un fichier critique, et `ignore_changes` sur le contenu d'un fichier de configuration.", cmd: "cat main.tf", max: 24, title: "Lire" },
    { say: "On crée les deux fichiers.", cmd: "terraform apply -auto-approve | tail -n 2", m: "^terraform apply -auto-approve( \\| tail -n ?\\d+)?$", z: { state: ["terraform.tfstate"], real: ["important.txt", "config.txt"] }, title: "Créer" },
    { say: "Essayons de tout détruire. Terraform **refuse** : tant que `prevent_destroy = true` est dans le code, toute destruction de cette ressource fait échouer le plan. Pour détruire vraiment, il faut d'abord retirer la ligne (une décision visible en revue de code).", cmd: "terraform destroy -auto-approve 2>&1 | grep -A4 Error", m: "^terraform destroy -auto-approve( 2>&1 \\| grep -A ?\\d+ Error)?$", max: 8, title: "Destruction refusée" },
    { say: "`ignore_changes = [content]` dit à Terraform d'ignorer les écarts sur cet attribut. On change la variable en `v2` : le plan ne propose **rien**, le fichier garde `v1`.", cmd: "terraform apply -auto-approve -var message=v2 | tail -n 4", m: "^terraform apply -auto-approve -var[ =]message=v2( \\| tail -n ?\\d+)?$", title: "Changement ignoré" },
    { say: "Le fichier contient bien l'ancienne valeur : Terraform a volontairement laissé le contenu tel quel. Utile pour un attribut que quelqu'un d'autre (un autre outil, un humain) modifie légitimement.", cmd: "cat config.txt", title: "Vérifier" },
    { say: "Pour forcer malgré tout, `-replace` recrée la ressource : le nouveau contenu `v2` est alors écrit.", cmd: "terraform apply -auto-approve -replace=local_file.config -var message=v2 | tail -n 2", m: "^terraform apply -auto-approve -replace[ =]local_file\\.config -var[ =]message=v2( \\| tail -n ?\\d+)?$", title: "Forcer le remplacement" },
    { say: "**Piège** : `ignore_changes` masque aussi de vraies dérives ; ne l'utilise pas pour « faire taire » un plan gênant. Et `create_before_destroy = true` (créer le remplaçant **avant** de supprimer l'ancien) ne convient que si les deux peuvent coexister, par exemple deux ressources de noms différents." }
  ],
  recap: ["`prevent_destroy = true` fait échouer tout plan qui détruirait la ressource.", "`ignore_changes = [attribut]` ignore les modifications extérieures de cet attribut.", "`create_before_destroy` inverse l'ordre de remplacement ; `-replace=adresse` force un remplacement."],
  quiz: [["Que provoque `prevent_destroy = true` lors d'un `terraform destroy` ?", ["Une erreur : la ressource ne sera pas détruite", "La ressource est détruite quand même", "Un avertissement seulement", "Une sauvegarde automatique"], "Tant que la ligne est dans le code, le plan est refusé."], ["À quoi sert `ignore_changes` ?", ["À ignorer les changements d'un attribut modifié ailleurs", "À cacher les erreurs du plan", "À ne pas lire l'état", "À supprimer un attribut"], "Terraform ne cherche plus à corriger l'écart sur l'attribut."], ["Comment forcer la recréation d'une ressource ?", ["terraform apply -replace=adresse", "terraform destroy -only", "terraform taint -all", "terraform init -replace"], "`-replace` planifie sa destruction puis sa création."]]
},
{
  t: "Conditions : ternaire, count à 0 ou 1 et try", goal: "Créer une ressource seulement dans certains cas et gérer des valeurs absentes.",
  setup: D(`cat > main.tf <<'EOF'
variable "environnement" {
  type    = string
  default = "dev"
}

locals {
  prod   = var.environnement == "prod"
  taille = local.prod ? 3 : 1
  config = { env = var.environnement }
}

resource "local_file" "serveur" {
  count    = local.taille
  content  = "serveur §{count.index}\\n"
  filename = "serveur-§{count.index}.txt"
}

resource "local_file" "sauvegarde" {
  count    = local.prod ? 1 : 0
  content  = "sauvegarde active\\n"
  filename = "sauvegarde.txt"
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Terraform n'a pas de `if`, mais une **expression conditionnelle** : `condition ? valeur_si_vrai : valeur_si_faux`. Elle sert à choisir une valeur, par exemple le nombre de serveurs selon l'environnement. On l'appelle aussi opérateur ternaire.", cmd: "cat main.tf", max: 26, title: "Lire" },
    { say: "Pour créer une ressource **seulement dans certains cas**, on combine la condition et `count` : `count = condition ? 1 : 0`. En `dev`, la sauvegarde n'est pas créée : le plan annonce 1 seul serveur.", cmd: "terraform plan | grep 'Plan:'", m: "^terraform plan \\| grep .Plan:.$", title: "Plan en dev" },
    { say: "Avec `prod`, la même configuration produit 3 serveurs et la sauvegarde : 4 ressources.", cmd: "terraform plan -var environnement=prod | grep 'Plan:'", m: "^terraform plan -var[ =]environnement=prod \\| grep .Plan:.$", title: "Plan en prod" },
    { say: "La console permet de tester une expression sans rien appliquer. Ici, le ternaire avec une variable.", cmd: "echo 'var.environnement == \"prod\" ? \"mode prod\" : \"mode dev\"' | terraform console", m: "^echo .var\\.environnement == .prod. \\? .mode prod. : .mode dev.. \\| terraform console$", title: "Tester un ternaire" },
    { say: "`try(a, b)` renvoie la première expression qui ne provoque **pas d'erreur**. Ici, `local.config.alerte` n'existe pas : on obtient la valeur de repli au lieu d'un échec.", cmd: "echo 'try(local.config.alerte, \"aucune\")' | terraform console", m: "^echo .try\\(local\\.config\\.alerte, .aucune.\\). \\| terraform console$", title: "try : valeur de repli" },
    { say: "`coalesce` renvoie le premier argument **non vide**. Pratique pour une variable facultative.", cmd: "echo 'coalesce(\"\", \"defaut\")' | terraform console", m: "^echo .coalesce\\(.., .defaut.\\). \\| terraform console$", title: "coalesce : premier non vide" },
    { say: "**Piège** : les deux branches d'un ternaire doivent avoir le **même type**. Et ne multiplie pas les conditions imbriquées : au-delà de deux niveaux, une variable `map` (`lookup(var.tailles, var.environnement, 1)`) est bien plus lisible." }
  ],
  recap: ["`condition ? a : b` choisit une valeur.", "`count = condition ? 1 : 0` rend une ressource facultative.", "`try(expr, repli)` et `coalesce(a, b)` gèrent les valeurs absentes ou vides."],
  quiz: [["Comment créer une ressource seulement en production ?", ["count = var.env == \"prod\" ? 1 : 0", "if var.env == prod", "when = prod", "only = \"prod\""], "Un count à 0 ne crée aucune instance."], ["Que renvoie `try(local.x.absent, \"non\")` si l'attribut n'existe pas ?", ["\"non\"", "Une erreur", "null", "Une chaîne vide"], "`try` rattrape l'erreur et renvoie la valeur de repli."], ["Que doivent partager les deux branches d'un ternaire ?", ["Le même type", "Le même nom", "La même longueur", "Rien"], "Terraform doit pouvoir déterminer un type unique pour l'expression."]]
},
{
  t: "Fonctions sur les listes et les maps", goal: "Assembler, chercher et transformer des collections avec les fonctions intégrées.",
  setup: D(`cat > main.tf <<'EOF'
locals {
  base  = { env = "dev", equipe = "infra" }
  extra = { env = "prod", region = "eu-west-3" }
  noms  = ["web", "api", "web", "db"]
  ports = { web = 80, api = 8080 }
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Terraform fournit de nombreuses **fonctions intégrées** (pas de fonction personnalisée possible). Tout se teste dans `terraform console`. Voici les données : deux maps, une liste avec un doublon.", cmd: "cat main.tf", max: 12, title: "Les données" },
    { say: "`merge` fusionne des maps ; en cas de clé commune, **la dernière gagne**. Ici `env` vaut `prod`.", cmd: "echo 'merge(local.base, local.extra)' | terraform console", m: "^echo .merge\\(local\\.base, local\\.extra\\). \\| terraform console$", title: "merge" },
    { say: "`lookup(map, clé, défaut)` lit une clé, avec une valeur de repli si elle est absente.", cmd: "echo 'lookup(local.ports, \"db\", 5432)' | terraform console", m: "^echo .lookup\\(local\\.ports, .db., \\d+\\). \\| terraform console$", title: "lookup" },
    { say: "`distinct` retire les doublons d'une liste, `contains` teste la présence d'un élément, `length` compte.", cmd: "echo 'distinct(local.noms)' | terraform console", m: "^echo .distinct\\(local\\.noms\\). \\| terraform console$", title: "distinct" },
    { say: "`contains` répond par un booléen : pratique dans une condition ou une validation.", cmd: "echo 'contains(local.noms, \"api\")' | terraform console", m: "^echo .contains\\(local\\.noms, .api.\\). \\| terraform console$", title: "contains" },
    { say: "`zipmap(clés, valeurs)` fabrique une map à partir de deux listes ; `keys` et `values` font l'inverse.", cmd: "echo 'zipmap([\"a\", \"b\"], [1, 2])' | terraform console", m: "^echo .zipmap\\(\\[.a., .b.\\], \\[1, 2\\]\\). \\| terraform console$", title: "zipmap" },
    { say: "`flatten` aplatit des listes imbriquées en une seule : très utile pour assembler les résultats de plusieurs `for`.", cmd: "echo 'flatten([[\"a\", \"b\"], [\"c\"]])' | terraform console", m: "^echo .flatten\\(\\[\\[.a., .b.\\], \\[.c.\\]\\]\\). \\| terraform console$", title: "flatten" },
    { say: "**Piège** : `toset` supprime l'ordre et les doublons, et un `set` ne s'indexe pas (`[0]` échoue) : convertis avec `tolist` ou `sort` si l'ordre compte. Et `merge` sur des objets de types différents donne un objet, pas une map." }
  ],
  recap: ["`merge` fusionne des maps (la dernière valeur gagne) ; `lookup(map, clé, défaut)` lit avec repli.", "`distinct`, `contains`, `length`, `flatten` travaillent sur les listes.", "`zipmap`, `keys`, `values` convertissent entre listes et maps."],
  quiz: [["Que fait `merge({a=1}, {a=2})` ?", ["Donne {a = 2}", "Donne {a = 1}", "Provoque une erreur", "Donne {a = 3}"], "En cas de clé commune, la dernière map l'emporte."], ["Comment retirer les doublons d'une liste ?", ["distinct(liste)", "unique(liste)", "dedup(liste)", "flatten(liste)"], "`distinct` conserve la première occurrence de chaque valeur."], ["Où tester une fonction sans rien appliquer ?", ["terraform console", "terraform plan -test", "terraform fmt", "terraform graph"], "La console évalue des expressions avec les variables et locals du dossier."]]
},
{
  t: "templatefile, jsonencode et format", goal: "Générer un fichier de configuration à partir d'un modèle et de données.",
  setup: D(`cat > inventaire.tftpl <<'EOF'
# environnement : §{env}
[web]
%{ for h in hotes ~}
§{h} ansible_host=10.0.0.§{index(hotes, h) + 1}
%{ endfor ~}
EOF
cat > main.tf <<'EOF'
locals {
  hotes = ["web1", "web2"]
}

resource "local_file" "inventaire" {
  content  = templatefile("§{path.module}/inventaire.tftpl", { hotes = local.hotes, env = "dev" })
  filename = "inventaire.ini"
}

resource "local_file" "json" {
  content  = jsonencode({ env = "dev", hotes = local.hotes })
  filename = "config.json"
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf", "inventaire.tftpl"], state: [], real: [] },
  steps: [
    { say: "`templatefile(chemin, variables)` lit un **modèle** et remplace les `${…}`. Le modèle accepte aussi des directives : `%{ for … }` répète un bloc. Voici le modèle d'un inventaire.", cmd: "cat inventaire.tftpl", title: "Le modèle" },
    { say: "Le code donne au modèle la liste des hôtes et un nom d'environnement. `jsonencode` convertit une valeur Terraform en JSON : plus sûr que d'assembler du JSON à la main.", cmd: "cat main.tf", max: 20, title: "Le code" },
    { say: "On applique : les deux fichiers sont générés.", cmd: "terraform apply -auto-approve | tail -n 2", m: "^terraform apply -auto-approve( \\| tail -n ?\\d+)?$", z: { state: ["terraform.tfstate"], real: ["inventaire.ini", "config.json"] }, title: "Appliquer" },
    { say: "Le modèle a produit un vrai fichier d'inventaire : une ligne par hôte, avec une adresse calculée à partir de sa position.", cmd: "cat inventaire.ini", title: "Le résultat du modèle" },
    { say: "Et le JSON, correctement formé, sans guillemets oubliés.", cmd: "cat config.json", title: "Le résultat de jsonencode" },
    { say: "`format` fabrique un texte à la manière de `printf` : `%s` pour un texte, `%03d` pour un entier sur 3 chiffres. La console permet de l'essayer.", cmd: "echo 'format(\"%s-%03d\", \"web\", 7)' | terraform console", m: "^echo .format\\(.%s-%03d., .web., 7\\). \\| terraform console$", title: "format" },
    { say: "**Piège** : un chemin relatif dans `templatefile` dépend du dossier où tu lances Terraform ; préfère `${path.module}/fichier`, qui reste correct quand le code est utilisé comme **module**. Garde aussi les modèles simples : au-delà de quelques boucles, la logique mérite d'être calculée dans un `local`." }
  ],
  recap: ["`templatefile(chemin, variables)` génère du texte à partir d'un modèle.", "Dans un modèle : `${var}` remplace une valeur, `%{ for … }` répète un bloc.", "`jsonencode`/`yamlencode` produisent du JSON/YAML fiable ; `format` met en forme un texte."],
  quiz: [["Quelle fonction génère un fichier à partir d'un modèle ?", ["templatefile", "file", "filebase64", "template"], "`templatefile` lit un modèle et lui injecte des variables."], ["Pourquoi utiliser `${path.module}` dans le chemin du modèle ?", ["Le chemin reste correct si le code est un module", "C'est plus rapide", "Terraform l'exige toujours", "Pour chiffrer le fichier"], "`path.module` est le dossier du code qui contient l'appel."], ["Que produit `jsonencode({a = 1})` ?", ["Du JSON : {\"a\":1}", "Un fichier a.json", "Une erreur", "Du YAML"], "Il convertit une valeur Terraform en chaîne JSON."]]
},
{
  t: "Inspecter et réparer l'état : state show, state rm, -target", goal: "Lire une ressource de l'état, la retirer sans la détruire, et limiter un apply.",
  setup: D(`cat > main.tf <<'EOF'
resource "local_file" "a" {
  content  = "fichier a\\n"
  filename = "a.txt"
}

resource "local_file" "b" {
  content  = "fichier b\\n"
  filename = "b.txt"
}
EOF
terraform init -no-color > /dev/null
terraform apply -auto-approve -no-color > /dev/null`),
  init: { files: ["main.tf"], state: ["terraform.tfstate", "local_file.a", "local_file.b"], real: ["a.txt", "b.txt"] },
  steps: [
    { say: "Deux ressources sont déjà créées. `terraform state show adresse` affiche **tous** les attributs d'une ressource telle que l'état la connaît : utile pour lire un identifiant ou un attribut calculé.", cmd: "terraform state show local_file.a", max: 14, title: "Lire une ressource de l'état" },
    { say: "`terraform state rm` retire une ressource de l'**état** sans toucher à l'infrastructure réelle. Terraform l'oublie : il ne la gérera plus. C'est ce qu'on fait pour confier une ressource à un autre état ou pour cesser de la gérer.", cmd: "terraform state rm local_file.b", z: { state: ["terraform.tfstate", "local_file.a"], real: ["a.txt", "b.txt (existe, non suivi)"] }, title: "Oublier une ressource" },
    { say: "Le fichier `b.txt` existe toujours sur le disque, mais Terraform ne le connaît plus : il propose de le **créer** à nouveau (ce qui l'écraserait).", cmd: "terraform plan | grep -E 'will be|Plan:'", m: "^terraform plan \\| grep -E .will be\\|Plan:.$", title: "Conséquence" },
    { say: "`-target=adresse` limite un plan ou un apply à une ressource (et ses dépendances). Un avertissement rappelle que c'est une **exception**, pas une habitude.", cmd: "terraform apply -auto-approve -target=local_file.a | grep -E 'Warning|Apply complete'", m: "^terraform apply -auto-approve -target[ =]local_file\\.a( \\| grep -E .Warning\\|Apply complete.)?$", title: "Cibler une ressource" },
    { say: "`terraform state list` confirme que `b` n'est pas revenue dans l'état : le ciblage n'a touché que `a`.", cmd: "terraform state list", title: "Vérifier" },
    { say: "**Piège** : modifier l'état à la main est risqué. Les commandes `terraform state` sont les seules façons sûres, et seulement après une sauvegarde (`terraform state pull > sauvegarde.tfstate`). Quant à `-target`, un plan ciblé peut masquer des dépendances manquantes : relance toujours un plan complet ensuite." }
  ],
  recap: ["`terraform state show adresse` détaille une ressource ; `terraform state list` les liste.", "`terraform state rm adresse` oublie la ressource sans la détruire.", "`-target=adresse` limite un plan/apply ; exception, pas habitude."],
  quiz: [["Que fait `terraform state rm local_file.b` ?", ["Retire la ressource de l'état, sans la détruire", "Détruit le fichier b.txt", "Renomme la ressource", "Supprime le code de b"], "Seul l'état change ; l'infrastructure réelle est intacte."], ["Quand utiliser `-target` ?", ["Exceptionnellement, pour limiter un apply", "À chaque apply", "Pour accélérer tous les plans", "Pour chiffrer l'état"], "Il peut masquer des dépendances : à réserver aux situations de réparation."], ["Comment sauvegarder l'état avant une manipulation ?", ["terraform state pull > fichier", "terraform backup", "terraform state copy", "cp .terraform fichier"], "`state pull` écrit l'état courant sur la sortie standard."]]
},
{
  t: "check, validation d'objectifs et sorties JSON", goal: "Surveiller une hypothèse sans bloquer, puis exploiter l'état et les sorties en JSON.",
  setup: D(`cat > main.tf <<'EOF'
variable "taille" {
  type    = number
  default = 5
}

resource "local_file" "serveurs" {
  content  = "taille=§{var.taille}\\n"
  filename = "serveurs.txt"
}

check "taille_raisonnable" {
  assert {
    condition     = var.taille <= 3
    error_message = "Plus de 3 serveurs : vérifier le budget."
  }
}

output "chemin" {
  value = local_file.serveurs.filename
}
EOF
terraform init -no-color > /dev/null`),
  init: { files: ["main.tf"], state: [], real: [] },
  steps: [
    { say: "Un bloc `check` contient des **assertions** évaluées à la fin d'un plan ou d'un apply. Contrairement à une `precondition`, une assertion qui échoue ne bloque **rien** : elle émet un avertissement. Idéal pour surveiller une hypothèse (un budget, un site qui répond). La condition doit citer au moins une variable ou une ressource.", cmd: "cat main.tf", max: 26, title: "Lire" },
    { say: "Avec la valeur par défaut `taille = 5`, l'assertion échoue : le plan affiche un **avertissement**, mais il se termine normalement.", cmd: "terraform plan | grep -A3 'Warning'", m: "^terraform plan( \\| grep -A ?3 .Warning.)?$", title: "Un avertissement, pas une erreur" },
    { say: "Et l'apply se déroule jusqu'au bout : la ressource est créée malgré l'alerte. C'est toute la différence avec une `precondition`.", cmd: "terraform apply -auto-approve | grep -E 'Warning|Apply complete'", m: "^terraform apply -auto-approve( \\| grep -E .Warning\\|Apply complete.)?$", z: { state: ["terraform.tfstate"], real: ["serveurs.txt"] }, title: "Appliquer malgré l'alerte" },
    { say: "Avec une valeur raisonnable, l'assertion passe et l'avertissement disparaît.", cmd: "terraform plan -var taille=2 | grep -c Warning", m: "^terraform plan -var[ =]taille=2 \\| grep -c Warning$", title: "Plus d'avertissement" },
    { say: "`terraform output -json` donne les sorties au format JSON, exploitable par un script ou par `jq`.", cmd: "terraform output -json", title: "Sorties en JSON" },
    { say: "`terraform show -json` renvoie **tout** l'état en JSON. Avec `jq`, on extrait par exemple les adresses des ressources gérées.", cmd: "terraform show -json | jq -r '.values.root_module.resources[].address'", m: "^terraform show -json \\| jq .+$", title: "L'état en JSON" },
    { say: "**Piège** : un `check` n'empêche rien. Pour **bloquer**, utilise une `precondition`/`postcondition` dans une ressource, ou un bloc `validation` sur une variable. Et `output -json` affiche les valeurs sensibles en clair : ne le colle pas dans un journal de CI." }
  ],
  recap: ["`check { assert { condition, error_message } }` surveille sans bloquer.", "`precondition`, `postcondition` et `validation` bloquent ; `check` avertit seulement.", "`terraform output -json` et `terraform show -json` alimentent des scripts (`jq`)."],
  quiz: [["Quelle est la différence entre `check` et `precondition` ?", ["check avertit, precondition bloque", "check bloque, precondition avertit", "Aucune", "check ne s'applique qu'aux variables"], "Un `check` produit un avertissement et laisse le plan se terminer."], ["Comment obtenir les sorties au format JSON ?", ["terraform output -json", "terraform output --format=json", "terraform json", "terraform show -output"], "`-json` est disponible sur `output` et `show`."], ["Pourquoi se méfier de `output -json` dans une CI ?", ["Il affiche les valeurs sensibles en clair", "Il est très lent", "Il modifie l'état", "Il supprime les sorties"], "Le masquage `sensitive` ne protège pas la sortie JSON."]]
}
];
