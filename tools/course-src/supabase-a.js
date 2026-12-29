// Supabase, leçons 1 à 13. Les commandes SQL tournent sur un vrai PostgreSQL 16 (le moteur de Supabase) avec les rôles anon / authenticated /
// service_role et la fonction auth.uid() reproduits. Les appels à l'API REST, Auth, Storage, Edge Functions et au CLI sont des SORTIES D'EXEMPLE
// écrites à la main (titre suffixé « (exemple) »).
const U1 = '11111111-1111-1111-1111-111111111111';
const U2 = '22222222-2222-2222-2222-222222222222';
module.exports = [
{
  t: "Supabase : une base PostgreSQL et ses services", goal: "Comprendre ce que Supabase fournit autour de PostgreSQL.",
  init: { projet: [], donnees: [], services: [] },
  steps: [
    { say: "**Supabase** est une plateforme « backend prêt à l'emploi » construite autour d'une **vraie base PostgreSQL**. Elle ajoute : une **API REST** générée automatiquement à partir de vos tables, l'**authentification** (e-mail, OAuth, liens magiques), le **stockage de fichiers**, le **temps réel** (changements diffusés aux clients), les **fonctions serverless** (Edge Functions) et un **tableau de bord** web. Le cœur reste du SQL standard : vos données ne sont pas enfermées dans un format propriétaire.", z: { services: ["API REST (PostgREST)", "Auth", "Storage", "Realtime", "Edge Functions"], donnees: ["PostgreSQL"] } },
    { say: "Le moteur est un PostgreSQL ordinaire : tout le SQL appris ici fonctionne partout. On interroge sa version. (Dans ce cours, les commandes SQL tournent sur un vrai PostgreSQL 16 ; `psql` est le client en ligne de commande.)", cmd: "psql -c \"select version()\"", sub: [[/\(Debian[^)]*\)/, "(Debian)"], [/, compiled by.+?bit/, ", 64-bit"]], title: "La version" },
    { say: "Supabase active des **extensions** PostgreSQL (`pgcrypto`, `pg_trgm`, `pgvector` pour l'IA…). On liste celles déjà installées dans ce laboratoire.", cmd: "psql -c \"select extname from pg_extension\"", title: "Les extensions" },
    { say: "Les rôles `anon` (visiteur non connecté), `authenticated` (utilisateur connecté) et `service_role` (clé serveur, contourne les règles) sont la base de la sécurité de Supabase : chaque requête de l'API s'exécute **avec l'un de ces rôles**. Ils existent dans notre laboratoire.", cmd: "psql -c \"select rolname from pg_roles where rolname in ('anon','authenticated','service_role') order by 1\"", title: "Les rôles" },
    { say: "**Piège** : « Supabase n'est pas de la magie » : si une table est mal protégée, l'API générée l'expose au monde entier. La sécurité repose sur les règles **RLS** (leçons 17 à 20) : à comprendre **avant** de mettre un projet en production." }
  ],
  recap: ["Supabase = PostgreSQL + API REST + Auth + Storage + Realtime + Edge Functions.", "Du SQL standard : pas d'enfermement propriétaire.", "Rôles anon / authenticated / service_role ; sécurité par RLS."],
  quiz: [["Quelle base de données est au cœur de Supabase ?", ["PostgreSQL", "MongoDB", "MySQL", "Redis"], "C'est une vraie base relationnelle."], ["Quels rôles représentent un visiteur et un utilisateur connecté ?", ["anon et authenticated", "admin et user", "guest et root", "public et private"], "service_role est la clé serveur."]]
},
{
  t: "Projet, URL et clés d'API", goal: "Comprendre les identifiants d'un projet et la différence entre clé publiable et clé secrète.",
  setup: `cat > cles.env <<'EOF2'
SUPABASE_URL=https://abcdefghijklmnop.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_AbCdEfGhIjKlMnOp_exemple
SUPABASE_SECRET_KEY=sb_secret_ExEmPlE_ne_jamais_publier
# anciennes clés (JWT), encore valables tant qu'elles ne sont pas désactivées
SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIn0.signature-anon
EOF2`,
  init: { projet: ["cles.env"], donnees: [], services: [] },
  steps: [
    { say: "Chaque projet Supabase possède une **URL** (`https://<ref>.supabase.co`) et des **clés d'API**. Une clé n'identifie **pas un utilisateur** mais **une application** (une page web, une appli mobile, un serveur) : l'utilisateur, lui, s'identifie séparément avec Supabase Auth. Deux clés à connaître : la clé **publiable** (`sb_publishable_…`, faite pour le navigateur et les applis mobiles) et la clé **secrète** (`sb_secret_…`, réservée au serveur). Elles se copient depuis le tableau de bord (*Connect*). Voici un fichier de configuration fictif.", cmd: "cat cles.env | cut -c1-70", m: "^cat cles\\.env( \\| cut -c1-70)?$", title: "Le fichier de configuration" },
    { say: "Chaque clé correspond à un rôle PostgreSQL, celui sur lequel portent vos politiques de sécurité : **publiable** → `anon` (visiteur) ou `authenticated` (si un utilisateur est connecté) ; **secrète** → `service_role`, qui **contourne toute la sécurité par lignes (RLS)**. Les anciennes clés `anon` et `service_role` sont des **JWT** longs (commençant par `eyJ`) ; Supabase prévoit de les retirer début 2027, donc on migre vers les nouvelles clés. On décode le contenu d'une ancienne clé pour voir qu'elle annonce simplement un rôle.", cmd: "source cles.env && echo $SUPABASE_ANON_KEY | cut -d. -f2 | base64 -d 2>/dev/null; echo", m: "^source cles\\.env && echo .+$", z: { projet: ["cles.env", "publiable → rôle anon / authenticated", "secrète → rôle service_role"] }, title: "Décoder une ancienne clé" },
    { say: "Pour appeler l'API, on envoie la clé publiable dans l'en-tête `apikey`. (Sortie d'exemple : le projet est fictif.)", cmd: "curl -s \"$SUPABASE_URL/rest/v1/\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\"", noRun: true, out: "{\"swagger\":\"2.0\",\"info\":{\"title\":\"standard public schema\",\"version\":\"12.2.3\"}}", title: "Appeler l'API (exemple)" },
    { say: "Les clés se rangent dans un fichier `.env` **hors de Git** (ajouté au `.gitignore`), jamais dans le code. Un conseil de sécurité : la plateforme **refuse une clé secrète utilisée depuis un navigateur** (réponse 401), mais ne compte pas là-dessus.", cmd: "echo \".env\" >> .gitignore && cat .gitignore", z: { projet: ["cles.env", ".gitignore"] }, title: "Hors de Git" },
    { say: "**Piège n°1** : la clé **secrète ne doit JAMAIS apparaître côté navigateur, dans une application mobile ni dans un dépôt Git** : elle ignore toutes les règles de sécurité et donne accès à **toutes** les données. La clé publiable peut, elle, être publique **parce que** la RLS protège les données. Si une clé secrète a fuité, **fais-la tourner** (en créer une nouvelle et supprimer l'ancienne) immédiatement dans le tableau de bord." }
  ],
  recap: ["Une clé identifie une application, pas un utilisateur ; Auth identifie l'utilisateur.", "Publiable (`sb_publishable_…`) = publique ; secrète (`sb_secret_…`) = serveur seulement, contourne la RLS. `anon`/`service_role` JWT = anciennes clés.", "Clés dans `.env` hors de Git ; fuite = rotation immédiate."],
  quiz: [["Quelle clé peut être embarquée dans une page web ?", ["La clé publiable", "La clé secrète", "Les deux", "Aucune"], "La RLS limite ce que la clé publiable peut faire."], ["Que fait la clé secrète vis-à-vis de la RLS ?", ["Elle la contourne (rôle service_role)", "Elle la respecte", "Elle l'active", "Elle la supprime"], "D'où l'interdiction de la mettre côté client."]]
},
{
  t: "Créer une table", goal: "Définir une table avec ses colonnes, types et contraintes.",
  init: { projet: [], donnees: [], services: [] },
  steps: [
    { say: "Dans Supabase, on crée les tables dans l'**éditeur SQL** du tableau de bord ou avec une **migration** (leçon 25). Une table a des **colonnes** typées et des **contraintes** (clé primaire, non nul, unique, valeur par défaut). Voici une table de tâches." },
    { say: "`uuid` est un identifiant unique universel (préféré à un entier car non devinable) ; `gen_random_uuid()` en génère un ; `timestamptz` stocke date et heure **avec fuseau**.", cmd: "psql -c \"create table taches (id uuid primary key default gen_random_uuid(), titre text not null, faite boolean not null default false, cree_le timestamptz not null default now())\"", z: { donnees: ["table taches (id, titre, faite, cree_le)"] }, title: "Créer la table" },
    { say: "`\\d` (« describe ») liste la structure d'une table : colonnes, types, contraintes.", cmd: "psql -c \"\\d taches\"", title: "La structure" },
    { say: "On ajoute une colonne ensuite avec `alter table` (ici une échéance, facultative).", cmd: "psql -c \"alter table taches add column echeance date\"", z: { donnees: ["table taches (id, titre, faite, cree_le, echeance)"] }, title: "Ajouter une colonne" },
    { say: "`\\dt` liste les tables du schéma `public`, celui que l'API expose par défaut.", cmd: "psql -c \"\\dt\"", title: "Les tables" },
    { say: "**Piège** : choisis les types avec soin dès le départ (`text` plutôt que `varchar(n)` en PostgreSQL, `timestamptz` plutôt que `timestamp`, `numeric` pour l'argent) : changer un type sur une grosse table est coûteux. Et active la **RLS** sur toute table du schéma `public` (leçon 17)." }
  ],
  recap: ["`create table` : colonnes typées + contraintes (primary key, not null, default).", "`uuid` + `gen_random_uuid()`, `timestamptz`, `text`.", "`\\d` décrit une table, `\\dt` les liste."],
  quiz: [["Quel type vaut mieux pour une date avec fuseau ?", ["timestamptz", "timestamp", "varchar", "date"], "timestamptz évite les ambiguïtés d'heure."], ["À quoi sert `default gen_random_uuid()` ?", ["Générer un identifiant automatiquement", "Chiffrer", "Supprimer la ligne", "Limiter la taille"], "On n'a pas à fournir l'id à l'insertion."]]
},
{
  t: "Insérer, lire, modifier, supprimer", goal: "Manipuler des lignes avec les quatre opérations de base.",
  setup: `psql -qc "create table taches (id serial primary key, titre text not null, faite boolean not null default false)"`,
  init: { projet: [], donnees: ["table taches (vide)"], services: [] },
  steps: [
    { say: "Quatre opérations, résumées par **CRUD** : *Create* (`insert`), *Read* (`select`), *Update* (`update`), *Delete* (`delete`). L'API REST de Supabase en est le reflet exact : `POST`, `GET`, `PATCH`, `DELETE`." },
    { say: "`insert` ajoute des lignes ; les colonnes non précisées prennent leur valeur par défaut.", cmd: "psql -c \"insert into taches (titre) values ('Écrire le cours'), ('Relire'), ('Publier')\"", z: { donnees: ["table taches (3 lignes)"] }, title: "Insérer" },
    { say: "`select` lit. L'étoile `*` prend toutes les colonnes.", cmd: "psql -c \"select * from taches order by id\"", title: "Lire" },
    { say: "`update ... where` modifie. **Sans `where`, toutes les lignes changent.**", cmd: "psql -c \"update taches set faite = true where titre = 'Relire'\"", title: "Modifier" },
    { say: "`returning` renvoie les lignes touchées : pratique pour vérifier ce qu'on vient de faire.", cmd: "psql -c \"delete from taches where faite returning id, titre\"", title: "Supprimer" },
    { say: "`where` filtre, `order by` trie, `limit` borne : le trio de toute requête de lecture.", cmd: "psql -c \"select titre from taches where not faite order by titre limit 1\"", title: "Filtrer et trier" },
    { say: "**Piège** : un `update` ou un `delete` **sans `where`** s'applique à toute la table, et sans transaction il est irréversible. Teste d'abord avec un `select` utilisant la même condition, ou lance-le dans `begin; … rollback;`." }
  ],
  recap: ["`insert into`, `select … where … order by … limit`, `update … where`, `delete … where`.", "`returning` renvoie les lignes modifiées.", "Toujours un `where` ; tester par `select` ou dans une transaction."],
  quiz: [["Que fait `update taches set faite = true` sans where ?", ["Modifie toutes les lignes", "Rien", "Erreur de syntaxe", "Modifie la première ligne"], "D'où la règle : toujours un where."], ["À quoi sert returning ?", ["Afficher les lignes affectées", "Annuler la requête", "Trier", "Verrouiller"], "Utile pour contrôler le résultat."]]
},
{
  t: "Relations et clés étrangères", goal: "Relier des tables entre elles et garantir la cohérence.",
  setup: `psql -qc "create table auteurs (id serial primary key, nom text not null unique)"
psql -qc "create table articles (id serial primary key, titre text not null, auteur_id int not null references auteurs(id) on delete cascade)"
psql -qc "insert into auteurs (nom) values ('Alice'), ('Bob')"`,
  init: { projet: [], donnees: ["auteurs (Alice, Bob)", "articles (vide)"], services: [] },
  steps: [
    { say: "Une base relationnelle sépare les données en **tables liées** : chaque article référence son auteur par un identifiant, plutôt que de recopier son nom. La **clé étrangère** (`references`) garantit que la valeur existe réellement dans l'autre table." },
    { say: "On regarde la table des articles : la colonne `auteur_id` porte une contrainte de clé étrangère.", cmd: "psql -c \"\\d articles\"", title: "La clé étrangère" },
    { say: "On insère un article lié à l'auteur 1.", cmd: "psql -c \"insert into articles (titre, auteur_id) values ('Premiers pas', 1)\"", z: { donnees: ["auteurs (Alice, Bob)", "articles (1 : Premiers pas → Alice)"] }, title: "Un article valide" },
    { say: "Référencer un auteur qui n'existe pas est **refusé** par la base : la cohérence est garantie sans code applicatif.", cmd: "psql -c \"insert into articles (titre, auteur_id) values ('Fantôme', 99)\"", title: "Un auteur inexistant" },
    { say: "`on delete cascade` supprime automatiquement les articles quand leur auteur disparaît (sinon la suppression de l'auteur serait refusée tant qu'il a des articles).", cmd: "psql -c \"delete from auteurs where id = 1\" -c \"select count(*) as articles_restants from articles\"", title: "La cascade" },
    { say: "**Piège** : pense aux options `on delete` (`cascade`, `restrict`, `set null`) **avant** de créer la table : supprimer un parent peut effacer beaucoup de données en cascade. Et une clé étrangère n'est **pas indexée automatiquement** : crée l'index sur `auteur_id` (leçon 7)." }
  ],
  recap: ["Clé étrangère : `references table(colonne)`.", "La base refuse une référence inexistante.", "`on delete cascade | restrict | set null` ; indexer les clés étrangères."],
  quiz: [["Que garantit une clé étrangère ?", ["La valeur existe dans la table référencée", "Que la colonne est unique", "Que la table est chiffrée", "Que la colonne est indexée"], "C'est de l'intégrité référentielle."], ["Que fait on delete cascade ?", ["Supprime les lignes liées", "Refuse la suppression", "Met NULL", "Copie les lignes"], "À manier avec prudence."]]
},
{
  t: "Jointures et agrégats", goal: "Combiner des tables et calculer des totaux.",
  setup: `psql -qc "create table auteurs (id serial primary key, nom text not null)"
psql -qc "create table articles (id serial primary key, titre text not null, auteur_id int references auteurs(id), vues int not null default 0)"
psql -qc "insert into auteurs (nom) values ('Alice'), ('Bob'), ('Chloé')"
psql -qc "insert into articles (titre, auteur_id, vues) values ('SQL', 1, 120), ('RLS', 1, 340), ('Auth', 2, 80)"`,
  init: { projet: [], donnees: ["auteurs (3)", "articles (3)"], services: [] },
  steps: [
    { say: "Une **jointure** associe les lignes de deux tables selon une condition. `join … on` ne garde que les correspondances.", cmd: "psql -c \"select a.nom, r.titre from auteurs a join articles r on r.auteur_id = a.id order by r.titre\"", title: "join" },
    { say: "Chloé n'apparaît pas : elle n'a aucun article. `left join` garde **toutes** les lignes de gauche, avec `NULL` quand rien ne correspond.", cmd: "psql -c \"select a.nom, r.titre from auteurs a left join articles r on r.auteur_id = a.id order by a.nom, r.titre\"", title: "left join" },
    { say: "Les **agrégats** (`count`, `sum`, `avg`, `max`) calculent sur un groupe de lignes. `group by` forme les groupes.", cmd: "psql -c \"select a.nom, count(r.id) as articles, coalesce(sum(r.vues), 0) as vues from auteurs a left join articles r on r.auteur_id = a.id group by a.nom order by vues desc\"", title: "group by" },
    { say: "`having` filtre **après** l'agrégation (`where` filtre avant).", cmd: "psql -c \"select a.nom, sum(r.vues) as vues from auteurs a join articles r on r.auteur_id = a.id group by a.nom having sum(r.vues) > 100\"", title: "having" },
    { say: "**Piège** : un `join` mal écrit (condition oubliée) produit un **produit cartésien** : chaque ligne × chaque ligne, des millions de lignes. Vérifie toujours la condition `on`. Et `count(*)` compte les lignes, `count(colonne)` ignore les `NULL`." }
  ],
  recap: ["`join` (correspondances), `left join` (garde la gauche).", "`count/sum/avg/max` + `group by` ; `having` après agrégation.", "Condition `on` obligatoire ; attention aux NULL."],
  quiz: [["Que garde un left join ?", ["Toutes les lignes de la table de gauche", "Seulement les correspondances", "Toutes les lignes des deux tables", "Les doublons"], "Avec NULL pour l'absence de correspondance."], ["Différence entre where et having ?", ["having filtre après l'agrégation", "Aucune", "where filtre après le group by", "having est plus rapide"], "On ne peut pas utiliser un agrégat dans where."]]
},
{
  t: "Index et plans d'exécution", goal: "Accélérer les requêtes avec un index et lire un plan avec EXPLAIN.",
  setup: `psql -qc "create table evenements (id serial primary key, utilisateur int not null, type text not null)"
psql -qc "insert into evenements (utilisateur, type) select (random()*1000)::int, 'clic' from generate_series(1, 50000)"
psql -qc "analyze evenements"`,
  init: { projet: [], donnees: ["evenements (50 000 lignes)"], services: [] },
  steps: [
    { say: "Sans index, chercher une valeur oblige PostgreSQL à **lire toute la table** (*Seq Scan*). Un **index** est une structure triée qui permet d'aller droit à la ligne, comme l'index d'un livre. `explain` montre la stratégie choisie sans exécuter la requête.", cmd: "psql -c \"explain select * from evenements where utilisateur = 42\"", title: "Sans index" },
    { say: "On crée un index sur la colonne filtrée.", cmd: "psql -c \"create index evenements_utilisateur_idx on evenements (utilisateur)\"", z: { donnees: ["evenements (50 000 lignes, index sur utilisateur)"] }, title: "Créer l'index" },
    { say: "Le plan change : *Index Scan* ou *Bitmap Index Scan*, bien moins coûteux.", cmd: "psql -c \"explain select * from evenements where utilisateur = 42\"", title: "Avec index" },
    { say: "`explain analyze` **exécute** la requête et mesure le temps réel : plus fiable (mais à éviter sur un `delete` en production).", cmd: "psql -c \"explain analyze select count(*) from evenements where utilisateur = 42\" | grep -E 'Planning|Execution'", m: "^psql -c \"explain analyze .+\"( \\| grep .+)?$", title: "Mesurer" },
    { say: "**Piège** : un index **ralentit les écritures** et occupe de l'espace : indexe ce que tu **filtres, joins et tries** réellement (surtout les clés étrangères et les colonnes des politiques RLS), pas tout. Et `where lower(col) = …` n'utilise pas un index sur `col` : il faut un index sur l'expression." }
  ],
  recap: ["Seq Scan lit toute la table ; un index permet l'accès direct.", "`create index`, `explain`, `explain analyze`.", "Indexer filtres, jointures, clés étrangères et colonnes de RLS ; coût en écriture."],
  quiz: [["Que montre `explain` ?", ["Le plan d'exécution choisi", "Le résultat de la requête", "La taille de la table", "Les erreurs"], "`explain analyze` exécute en plus."], ["Quel est le coût d'un index ?", ["Écritures plus lentes et espace disque", "Aucun", "Il bloque la table", "Il supprime les doublons"], "Il faut en créer avec discernement."]]
},
{
  t: "Vues : enregistrer une requête", goal: "Encapsuler une requête complexe sous forme de vue.",
  setup: `psql -qc "create table commandes (id serial primary key, client text not null, montant numeric(10,2) not null, payee boolean not null default false)"
psql -qc "insert into commandes (client, montant, payee) values ('Alice', 120.50, true), ('Alice', 30, false), ('Bob', 80, true)"`,
  init: { projet: [], donnees: ["commandes (3 lignes)"], services: [] },
  steps: [
    { say: "Une **vue** est une requête enregistrée sous un nom : on l'interroge comme une table, sans dupliquer les données. Utile pour simplifier une requête compliquée, **masquer des colonnes** ou exposer une version « publique » d'une table à l'API.", cmd: "psql -c \"select client, sum(montant) as total from commandes where payee group by client\"", title: "La requête" },
    { say: "On la range dans une vue.", cmd: "psql -c \"create view ventes_par_client as select client, sum(montant) as total from commandes where payee group by client\"", z: { donnees: ["commandes (3 lignes)", "vue ventes_par_client"] }, title: "Créer la vue" },
    { say: "On l'interroge comme une table.", cmd: "psql -c \"select * from ventes_par_client order by total desc\"", title: "L'utiliser" },
    { say: "Une vue est **recalculée à chaque lecture** : elle reflète toujours les données actuelles.", cmd: "psql -c \"insert into commandes (client, montant, payee) values ('Bob', 20, true)\" -c \"select * from ventes_par_client order by client\"", title: "Toujours à jour" },
    { say: "Une **vue matérialisée** stocke le résultat (rapide à lire, à rafraîchir : `refresh materialized view`), utile pour les calculs lourds.", cmd: "psql -c \"create materialized view ventes_mat as select client, sum(montant) as total from commandes where payee group by client\"", title: "Vue matérialisée" },
    { say: "**Piège** : par défaut, une vue s'exécute avec **les droits de son créateur** (souvent un super-utilisateur) et **contourne donc la RLS** des tables sous-jacentes. Depuis PostgreSQL 15, on crée la vue avec `security_invoker = true` pour qu'elle respecte les droits de l'appelant : indispensable sous Supabase." }
  ],
  recap: ["Vue = requête nommée, recalculée à chaque lecture ; matérialisée = résultat stocké.", "`create view`, `create materialized view`, `refresh materialized view`.", "`security_invoker = true` pour respecter la RLS."],
  quiz: [["Qu'est-ce qu'une vue matérialisée ?", ["Un résultat stocké à rafraîchir", "Une vue plus lente", "Une copie de la base", "Un index"], "Rapide à lire mais pas toujours à jour."], ["Pourquoi security_invoker sous Supabase ?", ["Pour que la vue respecte la RLS de l'appelant", "Pour accélérer", "Pour chiffrer", "Pour trier"], "Sinon la vue peut contourner la RLS."]]
},
{
  t: "Fonctions SQL et procédures stockées", goal: "Écrire une fonction réutilisable dans la base.",
  setup: `psql -qc "create table produits (id serial primary key, nom text not null, prix numeric(10,2) not null)"
psql -qc "insert into produits (nom, prix) values ('Clavier', 49.90), ('Souris', 19.90), ('Écran', 199)"`,
  init: { projet: [], donnees: ["produits (3 lignes)"], services: [] },
  steps: [
    { say: "Une **fonction** encapsule de la logique dans la base : on l'appelle depuis SQL, depuis un déclencheur, ou depuis l'API par **RPC** (leçon 14). Pratique pour des règles métier sûres (calculs, vérifications) exécutées au plus près des données. Langage le plus courant : SQL ou **PL/pgSQL**." },
    { say: "Une fonction SQL simple : le prix TTC d'un prix HT.", cmd: "psql -c \"create function prix_ttc(ht numeric) returns numeric language sql immutable as \\$\\$ select round(ht * 1.20, 2) \\$\\$\"", z: { donnees: ["produits (3 lignes)", "fonction prix_ttc(ht)"] }, title: "Créer" },
    { say: "On l'utilise comme une fonction native.", cmd: "psql -c \"select nom, prix, prix_ttc(prix) as ttc from produits order by id\"", title: "L'appeler" },
    { say: "Une fonction PL/pgSQL peut contenir des variables et des conditions. Celle-ci compte les produits sous un seuil.", cmd: "psql -c \"create function nb_sous(seuil numeric) returns int language plpgsql as \\$\\$ declare n int; begin select count(*) into n from produits where prix < seuil; return n; end \\$\\$\"", title: "PL/pgSQL" },
    { say: "Appel de la seconde fonction.", cmd: "psql -c \"select nb_sous(50) as moins_de_50\"", title: "L'appeler" },
    { say: "`\\df` liste les fonctions définies.", cmd: "psql -c \"\\df prix_ttc\"", sub: [[/\s+$/, ""]], title: "Lister" },
    { say: "**Piège** : une fonction `security definer` s'exécute avec les droits de son **créateur** : elle contourne la RLS. N'en écris que si c'est nécessaire, fixe son `search_path` (`set search_path = ''`) pour éviter un détournement, et limite qui peut l'exécuter (`revoke execute … from public`). Ne la place jamais dans un schéma **exposé** par l'API (mets-la dans un schéma `private`) : elle serait appelable avec les droits de son créateur." }
  ],
  recap: ["`create function … returns … language sql|plpgsql as $$ … $$`.", "Appelable en SQL, par déclencheur ou par RPC.", "`security definer` contourne la RLS : à utiliser avec précaution."],
  quiz: [["Que fait une fonction `security definer` ?", ["S'exécute avec les droits de son créateur", "S'exécute avec les droits de l'appelant", "Chiffre ses arguments", "Ne peut pas lire de table"], "D'où le risque pour la sécurité."], ["Comment appeler une fonction depuis l'API ?", ["Par RPC", "Par un déclencheur", "Par un index", "Impossible"], "Endpoint /rpc/nom_de_fonction."]]
},
{
  t: "Déclencheurs : réagir aux modifications", goal: "Exécuter automatiquement du code lors d'un insert ou d'un update.",
  setup: `psql -qc "create table notes (id serial primary key, texte text not null, modifie_le timestamptz not null default now())"
psql -qc "insert into notes (texte, modifie_le) values ('première version', '2020-01-01')"`,
  init: { projet: [], donnees: ["notes (1 ligne)"], services: [] },
  steps: [
    { say: "Un **déclencheur** (*trigger*) exécute une fonction **automatiquement** avant ou après un `insert`, `update` ou `delete`. Cas classiques : tenir à jour une colonne `modifie_le`, créer le profil d'un utilisateur à son inscription, journaliser les changements." },
    { say: "D'abord la fonction : elle met à jour la date de modification de la ligne (`new` est la ligne en cours d'écriture).", cmd: "psql -c \"create function maj_date() returns trigger language plpgsql as \\$\\$ begin new.modifie_le = now(); return new; end \\$\\$\"", z: { donnees: ["notes (1 ligne)", "fonction maj_date()"] }, title: "La fonction" },
    { say: "Puis le déclencheur qui l'appelle **avant chaque modification** de la table.", cmd: "psql -c \"create trigger notes_maj before update on notes for each row execute function maj_date()\"", z: { donnees: ["notes (1 ligne)", "fonction maj_date()", "trigger notes_maj (before update)"] }, title: "Le déclencheur" },
    { say: "Au départ, la note date de 2020. On la modifie **sans toucher à la colonne de date** : le déclencheur la met à jour tout seul.", cmd: "psql -c \"update notes set texte = 'deuxième version' returning texte, modifie_le::date = current_date as date_mise_a_jour_automatiquement\"", title: "Observer" },
    { say: "`\\d notes` liste les déclencheurs de la table.", cmd: "psql -c \"\\d notes\"", title: "Les triggers de la table" },
    { say: "**Piège** : les déclencheurs sont **invisibles** pour qui lit le code applicatif : un comportement « magique » peut surprendre l'équipe. Documente-les, garde-les courts, et évite qu'un déclencheur en appelle d'autres en cascade." }
  ],
  recap: ["Trigger = fonction exécutée avant/après insert, update, delete.", "`create function … returns trigger`, `create trigger … execute function …`.", "Usages : horodatage, profils, audit ; garder simple et documenté."],
  quiz: [["Que désigne `new` dans une fonction de déclencheur ?", ["La ligne en cours d'écriture", "L'ancienne ligne", "La table", "L'utilisateur"], "`old` désigne l'ancienne valeur."], ["Quand s'exécute un trigger BEFORE UPDATE ?", ["Juste avant la modification de la ligne", "Après le commit", "À la connexion", "Chaque minute"], "Il peut modifier la ligne avant écriture."]]
},
{
  t: "L'API REST générée automatiquement", goal: "Comprendre comment Supabase transforme vos tables en API HTTP.",
  init: { projet: [], donnees: ["table taches"], services: ["API REST (PostgREST)"] },
  steps: [
    { say: "Supabase embarque **PostgREST** : il lit le schéma de la base et expose automatiquement **chaque table du schéma `public`** sous `https://<projet>.supabase.co/rest/v1/<table>`. Pas de code serveur à écrire : créer la table suffit. Les verbes HTTP correspondent au CRUD : `GET` (lire), `POST` (insérer), `PATCH` (modifier), `DELETE` (supprimer).", z: {} },
    { say: "Lire toutes les tâches : un `GET` avec la clé dans les en-têtes. (Les sorties de ce chapitre sont des **exemples** : le projet est fictif.)", cmd: "curl -s \"$SUPABASE_URL/rest/v1/taches?select=*\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\"", noRun: true, out: "[{\"id\":1,\"titre\":\"Écrire le cours\",\"faite\":false},\n {\"id\":2,\"titre\":\"Relire\",\"faite\":true}]", title: "GET (exemple)" },
    { say: "Insérer une tâche : un `POST` avec le corps JSON. L'en-tête `Prefer: return=representation` demande de renvoyer la ligne créée.", cmd: "curl -s -X POST \"$SUPABASE_URL/rest/v1/taches\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\" -H \"Content-Type: application/json\" -H \"Prefer: return=representation\" -d '{\"titre\":\"Publier\"}'", noRun: true, out: "[{\"id\":3,\"titre\":\"Publier\",\"faite\":false}]", m: "^curl -s -X POST .+$", title: "POST (exemple)" },
    { say: "Modifier : un `PATCH` **filtré** (`id=eq.3`). Sans filtre, il viserait toutes les lignes que la RLS autorise : Supabase refuse d'ailleurs un `PATCH` ou un `DELETE` sans filtre.", cmd: "curl -s -X PATCH \"$SUPABASE_URL/rest/v1/taches?id=eq.3\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\" -H \"Content-Type: application/json\" -d '{\"faite\":true}'", noRun: true, out: "", m: "^curl -s -X PATCH .+$", title: "PATCH (exemple)" },
    { say: "Supprimer : `DELETE` filtré.", cmd: "curl -s -X DELETE \"$SUPABASE_URL/rest/v1/taches?id=eq.3\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\"", noRun: true, out: "", m: "^curl -s -X DELETE .+$", title: "DELETE (exemple)" },
    { say: "**Piège** : tout ce qui est dans le schéma `public` est **exposé par l'API** : une table sans RLS est lisible et modifiable par n'importe qui possédant la clé anon (donc tout visiteur). Ne mets jamais de tables internes dans `public` ; garde-les dans un autre schéma non exposé." }
  ],
  recap: ["PostgREST : chaque table de `public` devient un endpoint REST.", "GET/POST/PATCH/DELETE ↔ select/insert/update/delete.", "Pas de RLS = table ouverte à tous : toujours protéger."],
  quiz: [["Quel verbe HTTP correspond à `insert` ?", ["POST", "GET", "PATCH", "DELETE"], "PATCH modifie, GET lit."], ["Quelles tables sont exposées par défaut ?", ["Celles du schéma public", "Toutes les tables", "Aucune", "Celles du schéma auth"], "D'où l'importance de la RLS."]]
},
{
  t: "Filtrer, trier et paginer via l'API", goal: "Écrire les paramètres d'URL de PostgREST pour affiner les résultats.",
  init: { projet: [], donnees: ["table taches"], services: ["API REST (PostgREST)"] },
  steps: [
    { say: "PostgREST traduit les paramètres d'URL en SQL. La règle : `colonne=opérateur.valeur`. Les opérateurs usuels : `eq` (=), `neq` (≠), `gt`/`gte` (>, ≥), `lt`/`lte` (<, ≤), `like`/`ilike` (motif, `ilike` ignore la casse), `in` (liste), `is` (null/true/false).", z: {} },
    { say: "`select` choisit les colonnes (comme la liste d'un `select` SQL) : on évite de transférer des colonnes inutiles.", cmd: "curl -s \"$SUPABASE_URL/rest/v1/taches?select=id,titre\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\"", noRun: true, out: "[{\"id\":1,\"titre\":\"Écrire le cours\"},\n {\"id\":2,\"titre\":\"Relire\"}]", title: "Colonnes (exemple)" },
    { say: "Un filtre d'égalité : seulement les tâches faites. Équivalent SQL : `where faite = true`.", cmd: "curl -s \"$SUPABASE_URL/rest/v1/taches?faite=eq.true&select=titre\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\"", noRun: true, out: "[{\"titre\":\"Relire\"}]", title: "Égalité (exemple)" },
    { say: "Recherche textuelle insensible à la casse : `ilike.*cours*` (l'étoile remplace `%`).", cmd: "curl -s \"$SUPABASE_URL/rest/v1/taches?titre=ilike.*cours*&select=id,titre\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\"", noRun: true, out: "[{\"id\":1,\"titre\":\"Écrire le cours\"}]", title: "Recherche (exemple)" },
    { say: "Tri et pagination : `order`, `limit`, `offset`. La table compte maintenant 85 tâches : voici la deuxième page de 5 résultats, du plus récent au plus ancien.", cmd: "curl -s \"$SUPABASE_URL/rest/v1/taches?select=id,titre&order=cree_le.desc&limit=5&offset=5\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\"", noRun: true, out: "[{\"id\":80,\"titre\":\"Appeler le client 16\"},\n {\"id\":79,\"titre\":\"Corriger le menu 16\"},\n {\"id\":78,\"titre\":\"Préparer la démo 16\"},\n {\"id\":77,\"titre\":\"Tester la connexion 15\"},\n {\"id\":76,\"titre\":\"Ranger les photos 15\"}]", title: "Pagination (exemple)" },
    { say: "L'en-tête `Prefer: count=exact` renvoie le **total** dans l'en-tête de réponse `Content-Range`, utile pour afficher « 21-30 sur 85 ».", cmd: "curl -sI \"$SUPABASE_URL/rest/v1/taches?limit=10\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\" -H \"Prefer: count=exact\" | grep -i content-range", noRun: true, out: "content-range: 0-9/85", m: "^curl -sI .+$", title: "Le total (exemple)" },
    { say: "**Piège** : sans `limit`, une requête renvoie jusqu'au plafond configuré du projet (1000 lignes par défaut) : pagine toujours. Les caractères spéciaux d'une valeur doivent être **encodés dans l'URL** (espace → `%20`), sinon le filtre est faux." }
  ],
  recap: ["`colonne=op.valeur` : eq, gt, lt, like/ilike, in, is.", "`select`, `order`, `limit`, `offset` ; `Prefer: count=exact` pour le total.", "Toujours paginer ; encoder les valeurs d'URL."],
  quiz: [["Comment filtrer `faite = true` ?", ["?faite=eq.true", "?faite==true", "?where=faite", "?faite:true"], "colonne=op.valeur."], ["Quel paramètre limite le nombre de lignes ?", ["limit", "top", "max", "count"], "Associé à offset pour paginer."]]
},
{
  t: "Le client JavaScript supabase-js", goal: "Interroger Supabase depuis une application avec la bibliothèque officielle.",
  setup: `cat > app.js <<'EOF'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY)

// Lire
const { data, error } = await supabase
  .from('taches')
  .select('id, titre')
  .eq('faite', false)
  .order('id')
  .limit(10)
if (error) throw error
console.log(data)

// Insérer
await supabase.from('taches').insert({ titre: 'Publier' })
EOF`,
  init: { projet: ["app.js"], donnees: ["table taches"], services: ["API REST (PostgREST)"] },
  steps: [
    { say: "Plutôt que d'écrire des URL à la main, on utilise **supabase-js** : un client qui **construit les requêtes REST pour vous** avec une syntaxe fluide. Il gère aussi l'authentification (jeton ajouté automatiquement), le temps réel et le stockage. Il existe des clients équivalents pour Python, Dart (Flutter), Swift, Kotlin…" },
    { say: "Installation : un seul paquet.", cmd: "npm install @supabase/supabase-js", noRun: true, out: "added 14 packages in 3s", title: "Installer (exemple)" },
    { say: "Voici un programme court. `createClient` reçoit l'URL et la clé **publiable** (publique). `from('taches').select().eq().order().limit()` correspond exactement aux paramètres de la leçon précédente.", cmd: "cat app.js", title: "Le programme" },
    { say: "Chaque appel renvoie **toujours** `{ data, error }` : on teste `error` plutôt que d'attraper une exception. C'est une source d'erreurs classique : ignorer `error` revient à ignorer un refus de la RLS.", z: {} },
    { say: "On l'exécute (`node app.js`). La sortie est un exemple : le projet est fictif.", cmd: "node app.js", noRun: true, out: "[ { id: 1, titre: 'Écrire le cours' } ]", title: "Exécuter (exemple)" },
    { say: "**Piège** : un `select` qui renvoie un tableau **vide** sans erreur signifie souvent que la **RLS a filtré toutes les lignes** (l'utilisateur n'est pas connecté ou n'a pas le droit). Ce n'est pas un bogue du client : vérifie l'authentification et les politiques. Et ne mets jamais la clé `service_role` dans un code exécuté dans le navigateur." }
  ],
  recap: ["supabase-js construit les requêtes REST : `from().select().eq().order().limit()`.", "Retour `{ data, error }` : toujours tester `error`.", "Résultat vide sans erreur = RLS qui filtre ; clé anon côté client uniquement."],
  quiz: [["Que renvoie chaque appel de supabase-js ?", ["{ data, error }", "Une exception", "Un booléen", "Un flux"], "On teste error."], ["Un tableau vide sans erreur signifie souvent…", ["Que la RLS a filtré les lignes", "Que la table n'existe pas", "Une panne réseau", "Un mauvais type"], "Vérifie l'auth et les politiques."]]
}
];
