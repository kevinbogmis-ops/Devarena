// Supabase, leçons 14 à 26. SQL réel (PostgreSQL 16) ; API, Auth, Storage, Realtime, Edge Functions et CLI : sorties d'exemple (titre « (exemple) »).
const U1 = '11111111-1111-1111-1111-111111111111';
const U2 = '22222222-2222-2222-2222-222222222222';
// Se faire passer pour un utilisateur connecté, comme le fait PostgREST pour chaque requête.
const AS = (uid, sql) => `psql -c "begin; set local role authenticated; set local request.jwt.claims = '{\\"sub\\":\\"${uid}\\",\\"role\\":\\"authenticated\\"}'; ${sql}; commit"`;
const NOTES = `psql -qc "create table notes (id serial primary key, proprietaire uuid not null default auth.uid(), texte text not null, public boolean not null default false)"
psql -qc "insert into notes (proprietaire, texte, public) values ('${U1}', 'note privée d''Alice', false), ('${U1}', 'note publique d''Alice', true), ('${U2}', 'note privée de Bob', false)"`;
module.exports = [
{
  t: "Appeler une fonction par l'API (RPC)", goal: "Exposer de la logique SQL à l'application via /rpc.",
  setup: `psql -qc "create table scores (joueur text, points int)"
psql -qc "insert into scores values ('alice', 120), ('bob', 90), ('alice', 30)"
psql -qc "create function total_joueur(nom text) returns int language sql stable as \\$\\$ select coalesce(sum(points), 0)::int from scores where joueur = nom \\$\\$"`,
  init: { projet: [], donnees: ["table scores", "fonction total_joueur(nom)"], services: ["API REST (PostgREST)"] },
  steps: [
    { say: "Parfois un simple CRUD ne suffit pas : calcul côté base, plusieurs écritures atomiques, règle métier sensible. On écrit une **fonction SQL** et PostgREST l'expose automatiquement comme **endpoint `/rpc/<nom>`** (RPC : *Remote Procedure Call*). Voici la fonction, déjà créée." },
    { say: "On vérifie d'abord son résultat directement dans la base.", cmd: "psql -c \"select total_joueur('alice')\"", title: "Dans la base" },
    { say: "Depuis l'API, un `POST` sur `/rpc/total_joueur` avec les arguments en JSON. (Sortie d'exemple : le projet est fictif.)", cmd: "curl -s -X POST \"$SUPABASE_URL/rest/v1/rpc/total_joueur\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\" -H \"Content-Type: application/json\" -d '{\"nom\":\"alice\"}'", noRun: true, out: "150", m: "^curl -s -X POST .+/rpc/total_joueur.+$", title: "Par l'API (exemple)" },
    { say: "Avec **supabase-js**, c'est `supabase.rpc('total_joueur', { nom: 'alice' })` : même résultat, sans écrire d'URL.", z: {} },
    { say: "On contrôle **qui** peut exécuter la fonction avec les droits SQL. Par défaut, tout le monde le peut (`public`), et Supabase l'accorde en plus **nommément** à `anon` : on retire les deux, puis on accorde aux seuls utilisateurs connectés.", cmd: "psql -c \"revoke execute on function total_joueur(text) from public, anon\" -c \"grant execute on function total_joueur(text) to authenticated\"", title: "Limiter l'exécution" },
    { say: "**Piège** : une fonction exposée par RPC est une **porte d'entrée** : valide les arguments, n'utilise `security definer` que si nécessaire (elle contourne la RLS), et pense qu'un `stable`/`immutable` bien déclaré permet à PostgreSQL d'optimiser. Les fonctions du schéma `public` sont appelables par n'importe qui tant qu'on n'a pas révoqué leurs droits." }
  ],
  recap: ["Une fonction du schéma `public` devient `POST /rpc/<nom>`.", "supabase-js : `supabase.rpc(nom, args)`.", "Limiter par `revoke/grant execute` ; attention à `security definer`."],
  quiz: [["Quel endpoint expose la fonction `total_joueur` ?", ["/rest/v1/rpc/total_joueur", "/functions/v1/total_joueur", "/auth/v1/total_joueur", "/storage/v1/total_joueur"], "RPC passe par PostgREST."], ["Qui peut exécuter une nouvelle fonction par défaut ?", ["Tout le monde (public)", "Personne", "Le propriétaire seul", "Les administrateurs"], "Pense à révoquer."]]
},
{
  t: "Authentification : inscription et connexion", goal: "Comprendre le rôle de Supabase Auth et le parcours d'un utilisateur.",
  init: { projet: [], donnees: ["schéma auth (géré par Supabase)"], services: ["Auth"] },
  steps: [
    { say: "**Supabase Auth** gère les utilisateurs pour vous : inscription, connexion, mots de passe hachés, e-mails de confirmation, réinitialisation, **liens magiques**, **fournisseurs OAuth** (Google, GitHub…), double authentification. Les comptes vivent dans le schéma **`auth`** de votre base (table `auth.users`) : vous ne la modifiez pas directement. Les sorties de cette leçon sont des **exemples**.", z: {} },
    { say: "Inscription par e-mail et mot de passe : un `POST` sur `/auth/v1/signup`. Selon la configuration, un e-mail de confirmation est envoyé avant la première connexion.", cmd: "curl -s -X POST \"$SUPABASE_URL/auth/v1/signup\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\" -H \"Content-Type: application/json\" -d '{\"email\":\"alice@example.org\",\"password\":\"un-mot-de-passe-long-et-unique\"}'", noRun: true, out: "{\"id\":\"11111111-1111-1111-1111-111111111111\",\"email\":\"alice@example.org\",\"confirmation_sent_at\":\"2026-12-10T10:00:00Z\"}", m: "^curl -s -X POST .+/auth/v1/signup.+$", z: { donnees: ["schéma auth (géré par Supabase)", "auth.users : alice@example.org"] }, title: "S'inscrire (exemple)" },
    { say: "Connexion : on échange e-mail et mot de passe contre un **jeton d'accès** (JWT, durée courte : 1 heure par défaut) et un **jeton de rafraîchissement** pour en obtenir un nouveau sans redemander le mot de passe.", cmd: "curl -s -X POST \"$SUPABASE_URL/auth/v1/token?grant_type=password\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\" -H \"Content-Type: application/json\" -d '{\"email\":\"alice@example.org\",\"password\":\"un-mot-de-passe-long-et-unique\"}'", noRun: true, out: "{\"access_token\":\"eyJhbGciOiJIUzI1NiJ9…\",\"token_type\":\"bearer\",\"expires_in\":3600,\"refresh_token\":\"x7k2…\",\"user\":{\"id\":\"1111…\",\"email\":\"alice@example.org\"}}", m: "^curl -s -X POST .+grant_type=password.+$", title: "Se connecter (exemple)" },
    { say: "Avec **supabase-js**, tout tient en deux appels : `supabase.auth.signUp({ email, password })` et `supabase.auth.signInWithPassword({ email, password })`. Le client conserve la session et ajoute le jeton à chaque requête suivante.", z: {} },
    { say: "Les requêtes suivantes portent le jeton dans l'en-tête `Authorization: Bearer <jeton>` : la base sait alors **qui parle** (leçon suivante), et la RLS peut s'appliquer par utilisateur.", cmd: "curl -s \"$SUPABASE_URL/rest/v1/notes?select=id,texte\" -H \"apikey: $SUPABASE_PUBLISHABLE_KEY\" -H \"Authorization: Bearer $ACCESS_TOKEN\"", noRun: true, out: "[{\"id\":1,\"texte\":\"note privée d'Alice\"}]", title: "Une requête authentifiée (exemple)" },
    { say: "**Piège** : n'implémente **jamais** ta propre gestion de mots de passe quand Auth le fait pour toi. Exige un mot de passe long, active la **confirmation par e-mail**, limite les inscriptions (captcha) et configure les **URL de redirection autorisées** : une redirection ouverte facilite l'hameçonnage." }
  ],
  recap: ["Auth : inscription, connexion, OAuth, liens magiques, 2FA ; comptes dans `auth.users`.", "Connexion → jeton d'accès (JWT court) + jeton de rafraîchissement.", "Ne pas réimplémenter les mots de passe ; confirmer l'e-mail, limiter les redirections."],
  quiz: [["Où sont stockés les utilisateurs ?", ["Dans le schéma auth (auth.users)", "Dans public.users", "Dans le navigateur", "Dans Storage"], "On n'y touche pas directement."], ["À quoi sert le jeton de rafraîchissement ?", ["Obtenir un nouveau jeton sans mot de passe", "Chiffrer la base", "Réinitialiser le mot de passe", "Confirmer l'e-mail"], "Le jeton d'accès expire vite."]]
},
{
  t: "JWT : savoir qui fait la requête", goal: "Comprendre comment la base apprend l'identité de l'utilisateur.",
  setup: `psql -qc "create table notes (id serial primary key, proprietaire uuid not null default auth.uid(), texte text not null)"`,
  init: { projet: [], donnees: ["fonction auth.uid()"], services: ["Auth"] },
  steps: [
    { say: "Quand l'API reçoit une requête avec un jeton, PostgREST **vérifie sa signature**, puis pour la durée de la requête : 1) **prend le rôle** indiqué (`anon` ou `authenticated`), 2) **range le contenu du jeton** dans un paramètre de session `request.jwt.claims`. Des fonctions d'aide, comme `auth.uid()`, lisent ce paramètre. C'est exactement ce que nous reproduisons ici pour comprendre." },
    { say: "Sans jeton, `auth.uid()` ne connaît personne : il renvoie `NULL`.", cmd: "psql -c \"select auth.uid() as qui\"", title: "Anonyme" },
    { say: "On simule la requête d'Alice : on prend le rôle `authenticated` et on pose ses « claims » (son identifiant `sub`). Les deux réglages sont **locaux à la transaction**.", cmd: AS(U1, 'select auth.uid() as qui, auth.role() as role'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Alice" },
    { say: "Pour Bob, seul l'identifiant change.", cmd: AS(U2, 'select auth.uid() as qui'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Bob" },
    { say: "Grâce à `default auth.uid()`, une ligne insérée par un utilisateur connecté **reçoit automatiquement son identifiant** comme propriétaire.", cmd: AS(U1, "insert into notes (texte) values ('écrite par Alice') returning proprietaire, texte"), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Propriétaire automatique" },
    { say: "**Piège** : le **contenu du jeton** (`sub`, `role`, `email`) vient d'un JWT **signé** : il n'est pas modifiable par le client. Mais les **métadonnées modifiables par l'utilisateur** (`user_metadata`) ne doivent **jamais** servir à décider des droits : utilise `app_metadata`, que seul le serveur peut écrire." }
  ],
  recap: ["PostgREST vérifie le JWT, prend le rôle, range les claims dans `request.jwt.claims`.", "`auth.uid()` renvoie l'identifiant de l'utilisateur ; NULL si anonyme.", "Droits sur `app_metadata`, jamais sur `user_metadata`."],
  quiz: [["Que renvoie auth.uid() pour un visiteur anonyme ?", ["NULL", "Son adresse IP", "Un identifiant aléatoire", "0"], "Aucun jeton, aucune identité."], ["Quelles métadonnées utiliser pour décider des droits ?", ["app_metadata", "user_metadata", "Le pseudo", "L'e-mail saisi"], "Seul le serveur peut les écrire."]]
},
{
  t: "RLS : verrouiller une table", goal: "Activer la sécurité au niveau des lignes et constater qu'elle refuse tout par défaut.",
  setup: NOTES,
  init: { projet: [], donnees: ["table notes (3 lignes)", "RLS : désactivée"], services: [] },
  steps: [
    { say: "**RLS** (*Row Level Security*) est la fonction PostgreSQL qui décide, **ligne par ligne**, ce que chaque rôle peut lire ou écrire. Dans Supabase, c'est **la** barrière de sécurité : sans elle, la clé `anon` (publique) donne accès à tout. Voyons ce qui se passe avant de l'activer : Alice, connectée, voit **les notes de tout le monde**." },
    { say: "Sans RLS, tout utilisateur connecté lit toute la table.", cmd: AS(U1, 'select texte from notes order by id'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Avant la RLS" },
    { say: "On active la RLS sur la table.", cmd: "psql -c \"alter table notes enable row level security\"", z: { donnees: ["table notes (3 lignes)", "RLS : activée, aucune politique"] }, title: "Activer" },
    { say: "Sans **politique**, la RLS applique la règle « **tout est refusé** » : Alice ne voit plus rien (et ne reçoit **aucune erreur**, juste un résultat vide).", cmd: AS(U1, 'select texte from notes order by id'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Sans politique" },
    { say: "Tentative d'insertion : refusée, avec une erreur explicite.", cmd: AS(U1, "insert into notes (texte) values ('essai')"), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Insérer sans politique" },
    { say: "Le propriétaire de la table et les rôles à **`bypassrls`** (comme `service_role`) ne sont **pas** soumis à la RLS : c'est pourquoi l'éditeur SQL du tableau de bord (rôle `postgres`) voit tout.", cmd: "psql -c \"select count(*) as lignes_visibles_par_le_proprietaire from notes\"", title: "Le propriétaire contourne" },
    { say: "La RLS n'est que la **deuxième barrière**. La première, ce sont les **droits SQL** (`grant`) : ils décident si un rôle peut seulement toucher à la table. Sur un projet Supabase, les nouvelles tables de `public` reçoivent par défaut **tous** les droits pour `anon` et `authenticated`. Sans droit, l'erreur est franche (`permission denied`, code 42501) ; avec le droit mais sans politique, le résultat est simplement vide. Quand une requête échoue alors que ta politique est bonne, **regarde d'abord les droits**.", cmd: "psql -c \"revoke select on notes from authenticated\" && " + AS(U1, 'select texte from notes').slice(0), m: "^psql -c \"revoke select on notes from authenticated\" && psql -c \"begin; set local role authenticated; .+$", title: "Sans droit : permission denied" },
    { say: "**Piège n°1 de Supabase** : **créer une table sans activer la RLS** l'expose entièrement via l'API. Active la RLS sur **chaque** table du schéma `public`, dans la même migration que sa création, **retire les droits inutiles** (`revoke all … from anon, authenticated`, puis `grant` seulement ce qu'il faut), puis écris les politiques (leçons suivantes)." }
  ],
  recap: ["RLS = règles ligne par ligne ; activée par `alter table … enable row level security`.", "Sans politique : tout est refusé, résultat vide sans erreur.", "Propriétaire et `service_role` contournent la RLS ; l'activer sur toutes les tables."],
  quiz: [["Que voit un utilisateur d'une table avec RLS mais sans politique ?", ["Rien", "Tout", "Ses lignes", "Une erreur"], "Refus par défaut."], ["Quelle erreur courante expose une table ?", ["Oublier d'activer la RLS", "Créer un index", "Ajouter une colonne", "Utiliser uuid"], "L'API l'expose à tout porteur de la clé anon."]]
},
{
  t: "RLS : chacun ses données", goal: "Écrire des politiques pour que chaque utilisateur ne voie et ne modifie que ses lignes.",
  setup: `${NOTES}
psql -qc "alter table notes enable row level security"`,
  init: { projet: [], donnees: ["table notes (3 lignes)", "RLS : activée, aucune politique"], services: [] },
  steps: [
    { say: "Une **politique** (`create policy`) autorise une opération pour un rôle quand une **condition** est vraie. `using` filtre les lignes **existantes** (lecture, modification, suppression) ; `with check` valide les lignes **écrites** (insertion, modification). La condition la plus courante : « la ligne m'appartient ». On écrit `(select auth.uid())` plutôt que `auth.uid()` seul : le `select` permet à PostgreSQL de calculer l'identifiant **une seule fois par requête** au lieu d'une fois par ligne (la doc de Supabase le recommande pour les performances).", z: {} },
    { say: "Lecture : un utilisateur connecté ne voit que **ses** notes (`proprietaire = auth.uid()`).", cmd: "psql -c \"create policy lire_ses_notes on notes for select to authenticated using (proprietaire = (select auth.uid()))\"", z: { donnees: ["table notes (3 lignes)", "RLS : lecture de ses notes"] }, title: "Politique de lecture" },
    { say: "Alice ne voit que ses deux notes.", cmd: AS(U1, 'select texte from notes order by id'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Alice lit" },
    { say: "Bob ne voit que la sienne.", cmd: AS(U2, 'select texte from notes order by id'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Bob lit" },
    { say: "Écriture : on autorise l'insertion seulement si la note est à **son** nom (`with check`).", cmd: "psql -c \"create policy ecrire_ses_notes on notes for insert to authenticated with check (proprietaire = (select auth.uid()))\"", z: { donnees: ["table notes (3 lignes)", "RLS : lecture + écriture de ses notes"] }, title: "Politique d'écriture" },
    { say: "Bob tente d'écrire une note **au nom d'Alice** : refusé par `with check`.", cmd: AS(U2, `insert into notes (proprietaire, texte) values ('${U1}', 'usurpation')`), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Usurpation refusée" },
    { say: "**Piège** : dans une politique `update`, `using` choisit les lignes modifiables et `with check` contrôle la ligne **après** modification. Sans `with check`, PostgreSQL réutilise la condition de `using` : écris les deux pour que l'intention soit claire (sinon une condition `using` trop large laisserait « donner » une ligne à quelqu'un d'autre), et une politique `select` est nécessaire pour qu'un `update` ou `delete` retrouve ses lignes. Teste **toujours** les politiques en se faisant passer pour chaque rôle, y compris `anon`. N'ajoute jamais une branche `or auth.uid() is null` « pour laisser passer » les visiteurs : elle rend **toute la table** lisible par n'importe qui sans identité. Précise toujours le rôle avec `to authenticated`." }
  ],
  recap: ["`create policy nom on table for op to role using (…) with check (…)`.", "`using` filtre l'existant, `with check` valide l'écrit.", "Condition type : `proprietaire = auth.uid()` ; tester chaque rôle."],
  quiz: [["Que contrôle `with check` ?", ["Les valeurs écrites par insert/update", "Les lignes lues", "Les index", "Les rôles"], "Il empêche d'écrire une ligne qu'on ne pourrait pas posséder."], ["Quelle condition limite aux lignes de l'utilisateur ?", ["proprietaire = auth.uid()", "true", "auth.role() = 'anon'", "id > 0"], "auth.uid() identifie l'appelant."]]
},
{
  t: "RLS : lecture publique et rôles", goal: "Combiner politiques pour un contenu en partie public.",
  setup: `${NOTES}
psql -qc "alter table notes enable row level security"
psql -qc "create policy lire_ses_notes on notes for select to authenticated using (proprietaire = (select auth.uid()))"`,
  init: { projet: [], donnees: ["table notes (3 lignes)", "RLS : lecture de ses notes"], services: [] },
  steps: [
    { say: "Plusieurs politiques sur une même opération se **combinent par OU** (*permissive*) : une ligne est visible si **au moins une** politique l'autorise. On ajoute donc une règle supplémentaire : les notes marquées `public` sont lisibles par **tout le monde**, y compris les visiteurs `anon`.", z: {} },
    { say: "Pour l'instant, un visiteur anonyme ne voit rien.", cmd: "psql -c \"begin; set local role anon; select texte from notes; commit\"", title: "Anonyme : rien" },
    { say: "On ajoute la politique de lecture publique, pour `anon` et `authenticated`.", cmd: "psql -c \"create policy lire_notes_publiques on notes for select to anon, authenticated using (public)\"", z: { donnees: ["table notes (3 lignes)", "RLS : ses notes + notes publiques"] }, title: "Lecture publique" },
    { say: "Le visiteur voit maintenant uniquement la note publique d'Alice.", cmd: "psql -c \"begin; set local role anon; select texte from notes; commit\"", title: "Anonyme : le public" },
    { say: "Bob voit sa note privée **et** la note publique d'Alice (deux politiques combinées par OU).", cmd: AS(U2, 'select texte from notes order by id'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Bob : sa note + le public" },
    { say: "La vue `pg_policies` liste les politiques de la table : un bon réflexe d'audit (`\\dp notes`, dans `psql`, les montre avec les droits).", cmd: "psql -c \"select policyname, cmd, roles from pg_policies where tablename = 'notes' order by policyname\"", title: "Auditer" },
    { say: "**Piège** : les politiques **permissives** s'additionnent (OU) : une politique trop large annule toutes les autres. Pour **imposer** une règle à tous (par exemple l'appartenance à une organisation), on utilise une politique **restrictive** (`as restrictive`), combinée par ET. Et garde la logique des politiques **simple et indexée** : elle s'exécute pour chaque ligne." }
  ],
  recap: ["Politiques permissives = OU ; restrictives = ET.", "`to anon, authenticated` cible les rôles ; `using (public)` filtre sur une colonne.", "Auditer avec `pg_policies` ; politiques simples et indexées."],
  quiz: [["Comment se combinent deux politiques permissives ?", ["Par OU", "Par ET", "La première gagne", "La dernière gagne"], "Une seule suffit à autoriser."], ["Quel mot-clé crée une règle imposée à tous ?", ["as restrictive", "as permissive", "for all", "with admin"], "Combinée par ET aux autres."]]
},
{
  t: "service_role et pièges de la RLS", goal: "Savoir quand la RLS ne s'applique pas et éviter les erreurs fréquentes.",
  setup: `${NOTES}
psql -qc "alter table notes enable row level security"
psql -qc "create policy lire_ses_notes on notes for select to authenticated using (proprietaire = (select auth.uid()))"
psql -qc "create view notes_vue as select * from notes"
psql -qc "grant select on notes_vue to authenticated"`,
  init: { projet: [], donnees: ["table notes (RLS : ses notes)", "vue notes_vue"], services: [] },
  steps: [
    { say: "Le rôle **`service_role`** (la clé **secrète**) a l'attribut `bypassrls` : **la RLS ne s'applique pas** à lui. Nuance de la doc : cela ne vaut que si la requête **ne porte pas de jeton d'utilisateur** ; avec un jeton, elle suit les politiques de cet utilisateur. C'est voulu pour les tâches d'administration côté serveur (migrations, jobs, webhooks), mais c'est aussi pourquoi cette clé ne doit jamais quitter le serveur.", cmd: "psql -c \"begin; set local role service_role; select count(*) as lignes_vues_par_service_role from notes; commit\"", title: "service_role voit tout" },
    { say: "Un utilisateur ordinaire, lui, reste filtré.", cmd: AS(U2, 'select count(*) as lignes_vues_par_bob from notes'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Bob reste filtré" },
    { say: "**Piège n°2 : les vues.** Une vue créée par défaut s'exécute avec les droits de son **créateur**, qui contourne la RLS : elle **fuit** les lignes des autres. Ici, Bob lit la vue et voit les trois notes.", cmd: AS(U2, 'select count(*) as lignes_vues_par_la_vue from notes_vue'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "La vue qui fuit" },
    { say: "La correction (PostgreSQL 15+) : la vue doit s'exécuter avec les droits de **l'appelant**.", cmd: "psql -c \"alter view notes_vue set (security_invoker = true)\"", title: "security_invoker" },
    { say: "Bob ne voit de nouveau que sa ligne.", cmd: AS(U2, 'select count(*) as lignes_vues_par_la_vue from notes_vue'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Corrigé" },
    { say: "**Autres pièges** : une fonction `security definer` contourne aussi la RLS (écris-la avec `set search_path = ''`, dans un schéma **non exposé** comme `private`) ; deux tables dont les politiques se lisent mutuellement provoquent l'erreur `infinite recursion detected in policy` (on casse le cycle avec une fonction `security definer`) ; les politiques qui s'appuient sur `user_metadata` sont **falsifiables** ; et activer la RLS sans index sur les colonnes utilisées (`proprietaire`) ralentit toute la table. Active la **liste de contrôle de sécurité** du tableau de bord (Security Advisor) : elle repère les tables sans RLS et les vues risquées." }
  ],
  recap: ["`service_role` (bypassrls) ignore la RLS : clé jamais côté client.", "Une vue sans `security_invoker` fuit les lignes ; une fonction `security definer` aussi.", "Pas de décision de droits sur `user_metadata` ; indexer les colonnes de politique ; Security Advisor."],
  quiz: [["Pourquoi une vue peut-elle fuir des données ?", ["Elle s'exécute avec les droits de son créateur", "Elle est trop lente", "Elle n'a pas d'index", "Elle est matérialisée"], "Sans security_invoker, la RLS est contournée."], ["Que fait le rôle service_role ?", ["Ignore la RLS", "Lit seulement", "Ne voit rien", "Est anonyme"], "À réserver au serveur."]]
},
{
  t: "Storage : stocker des fichiers", goal: "Comprendre buckets, objets et URL publiques dans Supabase Storage.",
  init: { projet: [], donnees: [], services: ["Storage"] },
  steps: [
    { say: "**Supabase Storage** stocke des **fichiers** (images, PDF, vidéos) dans des **buckets** (conteneurs), avec une API HTTP et une intégration à Auth. Les métadonnées des fichiers sont dans votre base PostgreSQL (schéma `storage`) : on peut donc protéger l'accès avec des **politiques RLS** comme pour les tables. Les sorties de cette leçon sont des **exemples**.", z: {} },
    { say: "Un bucket est **public** (les fichiers sont lisibles par URL, sans authentification : pour des images de site) ou **privé** (accès par jeton ou lien signé). On crée un bucket privé pour des documents.", cmd: "curl -s -X POST \"$SUPABASE_URL/storage/v1/bucket\" -H \"apikey: $SUPABASE_SECRET_KEY\" -H \"Content-Type: application/json\" -d '{\"name\":\"documents\",\"public\":false}'", noRun: true, out: "{\"name\":\"documents\"}", m: "^curl -s -X POST .+/storage/v1/bucket.+$", z: { services: ["Storage", "bucket documents (privé)"] }, title: "Créer un bucket (exemple)" },
    { say: "On envoie un fichier avec un `POST` sur `/storage/v1/object/<bucket>/<chemin>`. Le chemin sert d'organisation (dossiers virtuels). Un bon usage : `<id-utilisateur>/fichier.pdf`.", cmd: "curl -s -X POST \"$SUPABASE_URL/storage/v1/object/documents/alice/contrat.pdf\" -H \"Authorization: Bearer $ACCESS_TOKEN\" -F file=@contrat.pdf", noRun: true, out: "{\"Key\":\"documents/alice/contrat.pdf\"}", m: "^curl -s -X POST .+/storage/v1/object/.+$", z: { services: ["Storage", "bucket documents (privé)", "alice/contrat.pdf"] }, title: "Envoyer (exemple)" },
    { say: "Pour un fichier privé, on génère une **URL signée** valable un temps limité (ici 5 minutes).", cmd: "curl -s -X POST \"$SUPABASE_URL/storage/v1/object/sign/documents/alice/contrat.pdf\" -H \"Authorization: Bearer $ACCESS_TOKEN\" -H \"Content-Type: application/json\" -d '{\"expiresIn\":300}'", noRun: true, out: "{\"signedURL\":\"/object/sign/documents/alice/contrat.pdf?token=eyJ…\"}", m: "^curl -s -X POST .+/object/sign/.+$", title: "URL signée (exemple)" },
    { say: "Avec **supabase-js** : `supabase.storage.from('documents').upload('alice/contrat.pdf', fichier)` et `createSignedUrl('alice/contrat.pdf', 300)`.", z: {} },
    { say: "**Piège** : un bucket **public** expose **tous** ses fichiers à quiconque connaît ou devine l'URL : n'y mets jamais de données sensibles. Limite la **taille** et les **types MIME** acceptés (au niveau du bucket) pour éviter qu'on n'y dépose n'importe quoi." }
  ],
  recap: ["Storage : buckets publics (URL directe) ou privés (jeton, URL signée).", "Métadonnées dans la base : protégeables par RLS.", "Limiter taille et types ; rien de sensible en public."],
  quiz: [["Comment partager temporairement un fichier privé ?", ["Une URL signée", "Rendre le bucket public", "Envoyer la clé service_role", "Le renommer"], "Elle expire après la durée choisie."], ["Qu'expose un bucket public ?", ["Tous ses fichiers à qui connaît l'URL", "Rien", "Seulement les images", "Seulement aux connectés"], "Pas pour des données sensibles."]]
},
{
  t: "Storage : politiques d'accès", goal: "Restreindre chaque utilisateur à son propre dossier de fichiers.",
  setup: `psql -qc "create schema storage"
psql -qc "create table storage.objects (id serial primary key, bucket_id text not null, name text not null, owner uuid)"
psql -qc "grant usage on schema storage to authenticated, anon"
psql -qc "grant all on storage.objects to authenticated, anon"
psql -qc "insert into storage.objects (bucket_id, name) values ('documents', '${U1}/contrat.pdf'), ('documents', '${U1}/facture.pdf'), ('documents', '${U2}/cv.pdf')"
psql -qc "alter table storage.objects enable row level security"`,
  init: { projet: [], donnees: ["storage.objects (3 fichiers)", "RLS : activée"], services: ["Storage"] },
  steps: [
    { say: "Les fichiers de Storage sont décrits dans la table `storage.objects` (colonnes `bucket_id`, `name`, `owner`…). **Les politiques RLS de cette table décident qui peut lire, déposer ou supprimer.** La convention : ranger les fichiers sous `<id-utilisateur>/…` et autoriser un utilisateur à n'agir que dans son dossier. (Le laboratoire reproduit cette table.)", cmd: "psql -c \"select bucket_id, name from storage.objects order by id\"", sub: [[/^\s*documents \| /gm, " documents | "]], title: "Les objets" },
    { say: "La fonction `storage.foldername(name)` découpe un chemin en dossiers ; on la reproduit ici. Le premier dossier est l'identifiant de l'utilisateur.", cmd: "psql -c \"create function storage.foldername(name text) returns text[] language sql immutable as \\$\\$ select string_to_array(name, '/') \\$\\$\"", title: "storage.foldername" },
    { say: "La politique de lecture : dans le bucket `documents`, seulement **son** dossier.", cmd: "psql -c \"create policy lire_son_dossier on storage.objects for select to authenticated using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text)\"", z: { donnees: ["storage.objects (3 fichiers)", "RLS : lecture de son dossier"] }, title: "La politique" },
    { say: "Alice voit ses deux fichiers, mais pas le CV de Bob.", cmd: AS(U1, 'select name from storage.objects order by id'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Alice" },
    { say: "Bob ne voit que le sien.", cmd: AS(U2, 'select name from storage.objects order by id'), m: "^psql -c \"begin; set local role authenticated; .+$", title: "Bob" },
    { say: "On ajoute de la même manière une politique `for insert … with check (…)` pour **restreindre le dépôt** à son dossier. Sans cela, aucun fichier ne peut être envoyé : le comportement par défaut de la RLS reste « refusé ».", z: {} },
    { say: "**Piège** : Storage **refuse tout** tant qu'aucune politique ne l'autorise. Une politique d'envoi (`insert`) ne permet **pas** de relire le fichier : il faut aussi une politique `select` (qui sert aussi à lister). Dans un bucket **public**, le téléchargement par l'URL publique n'est **jamais** soumis aux politiques : n'y mets que des fichiers publics. Et une politique `using (bucket_id = 'documents')` laisse **tout le monde lister tous les fichiers** du bucket : restreins par dossier ou propriétaire." }
  ],
  recap: ["`storage.objects` + RLS : `storage.foldername(name)` identifie le dossier.", "Convention `<id-utilisateur>/fichier` et politique `= auth.uid()::text`.", "Une politique par opération ; bucket public = lecture libre."],
  quiz: [["Où définit-on qui peut lire un fichier privé ?", ["Dans les politiques RLS de storage.objects", "Dans le navigateur", "Dans le nom du fichier", "Dans le fichier lui-même"], "C'est une table comme une autre."], ["Que renvoie foldername('a/b/c.pdf') ?", ["Le tableau des dossiers {a,b}", "Le nom du fichier", "Le bucket", "La taille"], "Le premier élément sert à identifier l'utilisateur."]]
},
{
  t: "Realtime : diffuser les changements", goal: "Faire arriver les modifications de la base aux clients en direct.",
  setup: `psql -qc "create table messages (id serial primary key, salon text not null, texte text not null)"`,
  init: { projet: [], donnees: ["table messages"], services: ["Realtime"] },
  steps: [
    { say: "**Realtime** pousse les changements de la base vers les clients connectés (WebSocket) : un chat, un tableau de bord qui se met à jour seul, un jeu coopératif. Sous le capot, il écoute la **réplication logique** de PostgreSQL : seules les tables ajoutées à la **publication** `supabase_realtime` sont diffusées. Pour qu'un client reçoive les changements d'une table, il faut **trois conditions** : la table est dans la publication ; le rôle du client a le **droit `select`** et, avec la RLS, une **politique `select`** (sans politique, rien n'arrive et aucune erreur n'apparaît) ; et, pour recevoir l'ancienne valeur d'un `update` ou filtrer les suppressions, la table est en `replica identity full`." },
    { say: "On crée la publication (Supabase la fournit déjà ; ici on la reproduit) puis on y ajoute la table.", cmd: "psql -c \"create publication supabase_realtime\" -c \"alter publication supabase_realtime add table messages\"", drop: /WARNING:  wal_level|HINT:  Set wal_level/, z: { donnees: ["table messages", "publication : messages"] }, title: "Publier la table" },
    { say: "Pour recevoir l'**ancienne valeur** d'une ligne modifiée (et filtrer les suppressions sur une autre colonne que la clé primaire), on passe la table en `replica identity full`.", cmd: "psql -c \"alter table messages replica identity full\"", title: "Replica identity" },
    { say: "On vérifie ce qui est publié.", cmd: "psql -c \"select pubname, tablename from pg_publication_tables\"", title: "Les tables publiées" },
    { say: "Côté client, on s'abonne aux changements avec supabase-js (sortie d'exemple : un message est inséré pendant que le client écoute).", cmd: "node ecoute.js", noRun: true, out: "Abonné au canal « messages ».\nChangement reçu : INSERT { id: 1, salon: 'general', texte: 'Bonjour !' }", z: { services: ["Realtime", "client abonné → INSERT reçu"] }, title: "S'abonner (exemple)" },
    { say: "Le code de `ecoute.js` tient en quelques lignes : `supabase.channel('messages').on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, c => console.log(c.eventType, c.new)).subscribe()`.", z: {} },
    { say: "**Piège** : Realtime **respecte la RLS** (le client ne reçoit que les lignes qu'il a le droit de lire) : si rien n'arrive, vérifie d'abord les politiques `select`. Publie **seulement** les tables utiles : chaque table diffusée consomme des ressources. Pour des messages éphémères (curseurs, présence), préfère **Broadcast**/**Presence**, qui n'écrivent pas dans la base." }
  ],
  recap: ["Realtime diffuse les changements par WebSocket via la réplication logique.", "`alter publication supabase_realtime add table …`.", "Respecte la RLS ; Broadcast/Presence pour l'éphémère."],
  quiz: [["Quelle table est diffusée par Realtime ?", ["Celles ajoutées à la publication supabase_realtime", "Toutes", "Aucune", "Celles du schéma auth"], "Il faut les publier explicitement."], ["Pourquoi un client ne reçoit-il rien ?", ["La RLS ne l'autorise pas à lire les lignes", "Le WebSocket est lent", "La table est trop grosse", "L'index manque"], "Realtime applique les politiques select."]]
},
{
  t: "Edge Functions : du code serveur", goal: "Écrire une fonction serverless pour la logique qui ne peut pas rester côté client.",
  setup: `mkdir -p supabase/functions/bonjour
cat > supabase/functions/bonjour/index.ts <<'EOF'
Deno.serve(async (req) => {
  const { nom } = await req.json()
  return new Response(
    JSON.stringify({ message: \`Bonjour \${nom}\` }),
    { headers: { 'Content-Type': 'application/json' } },
  )
})
EOF`,
  init: { projet: ["supabase/functions/bonjour/index.ts"], donnees: [], services: ["Edge Functions"] },
  steps: [
    { say: "Certaines tâches ne peuvent **pas** s'exécuter dans le navigateur : appeler une API tierce avec une clé secrète (paiement, e-mail), traiter un **webhook**, faire un calcul sensible. Les **Edge Functions** sont de petites fonctions **TypeScript** exécutées sur le serveur (runtime **Deno**), déployées près des utilisateurs, appelables en HTTP. Les sorties de cette leçon sont des **exemples**.", cmd: "cat supabase/functions/bonjour/index.ts", title: "Une fonction" },
    { say: "`Deno.serve` reçoit une requête HTTP et renvoie une réponse. Ici, elle lit un nom dans le corps JSON et le salue.", z: {} },
    { say: "On la teste **en local** avec le CLI Supabase (`supabase functions serve`), qui l'expose sur le port 54321.", cmd: "supabase functions serve", noRun: true, out: "Serving functions on http://127.0.0.1:54321/functions/v1/<function-name>\n - http://127.0.0.1:54321/functions/v1/bonjour", z: { services: ["Edge Functions", "bonjour (local)"] }, title: "Lancer en local (exemple)" },
    { say: "On l'appelle avec le jeton d'Alice : une fonction vérifie par défaut qu'on lui présente un **JWT**. La clé publiable n'en est pas un, elle ne suffit pas.", cmd: "curl -s -X POST http://127.0.0.1:54321/functions/v1/bonjour -H \"Authorization: Bearer $ACCESS_TOKEN\" -H \"Content-Type: application/json\" -d '{\"nom\":\"Alice\"}'", noRun: true, out: "{\"message\":\"Bonjour Alice\"}", m: "^curl -s -X POST http://127\\.0\\.0\\.1:54321/functions/v1/bonjour .+$", title: "L'appeler (exemple)" },
    { say: "Déploiement : une commande envoie la fonction sur le projet hébergé.", cmd: "supabase functions deploy bonjour", noRun: true, out: "Deploying Function: bonjour (script size: 1.2kB)\nDeployed Functions on project abcdefghijklmnop: bonjour", z: { services: ["Edge Functions", "bonjour (déployée)"] }, title: "Déployer (exemple)" },
    { say: "Les **secrets** (clés d'API tierces) se déclarent avec `supabase secrets set NOM=valeur` : la fonction les lit par `Deno.env.get('NOM')`, sans qu'ils figurent dans le code.", z: {} },
    { say: "**Piège** : par défaut, la plateforme **vérifie le jeton JWT** de l'appelant avant d'exécuter la fonction (`verify_jwt = true`) ; la désactiver, dans `supabase/config.toml` (`[functions.bonjour]` puis `verify_jwt = false`), la rend appelable sans jeton : ne le fais que pour des webhooks ou des appels serveur à serveur (clé secrète), et vérifie alors toi-même la signature de l'expéditeur. Dans une fonction, utilise le client lié à l'appelant pour que **sa** RLS s'applique, et réserve le client « admin » aux tâches qui doivent la contourner. Surveille aussi les **durées d'exécution** (limitées) et les **démarrages à froid**." }
  ],
  recap: ["Edge Function : TypeScript sur Deno, appelée en HTTP, pour la logique sensible.", "`supabase functions serve | deploy`, `supabase secrets set`.", "JWT vérifié par défaut ; webhooks : vérifier la signature."],
  quiz: [["Pourquoi une Edge Function plutôt que du code client ?", ["Pour garder des clés secrètes côté serveur", "Pour afficher plus vite", "Pour éviter la base", "Pour se passer d'Auth"], "Le navigateur ne peut rien cacher."], ["Où ranger une clé d'API tierce ?", ["Dans les secrets du projet", "Dans le code de la fonction", "Dans l'URL", "Dans une table publique"], "Lue par Deno.env.get."]]
},
{
  t: "Le CLI Supabase et les migrations", goal: "Versionner la structure de la base comme du code.",
  setup: `mkdir -p supabase/migrations
cat > supabase/migrations/20261210100000_creer_taches.sql <<'EOF'
create table public.taches (
  id uuid primary key default gen_random_uuid(),
  proprietaire uuid not null default auth.uid(),
  titre text not null,
  faite boolean not null default false
);

alter table public.taches enable row level security;

create policy "ses taches" on public.taches
  for all to authenticated
  using (proprietaire = (select auth.uid()))
  with check (proprietaire = (select auth.uid()));
EOF`,
  init: { projet: ["supabase/migrations/…creer_taches.sql"], donnees: [], services: [] },
  steps: [
    { say: "Modifier la base à la main dans le tableau de bord est pratique pour explorer, mais **impossible à reproduire ou relire**. Le **CLI Supabase** permet de décrire la structure sous forme de **migrations SQL versionnées dans Git**, appliquées dans l'ordre sur chaque environnement (local, préproduction, production). Le CLI lance aussi **toute la plateforme en local** dans Docker. Les commandes `supabase …` de cette leçon sont des **exemples**." },
    { say: "`supabase init` crée le dossier `supabase/` avec le fichier de configuration (`config.jsonc`, ou `config.toml` selon la version) ; `supabase start` lance ensuite toute la plateforme dans Docker et affiche l'URL locale et les clés. Si le CLI est installé comme dépendance du projet (`npm install supabase --save-dev`), on l'appelle par `npx supabase …`.", cmd: "supabase init", noRun: true, out: "Generate VS Code settings for Deno? [y/N] n\nFinished supabase init.", z: { projet: ["supabase/config.toml", "supabase/migrations/"] }, title: "Initialiser (exemple)" },
    { say: "`supabase migration new` crée un fichier SQL horodaté, à remplir.", cmd: "supabase migration new creer_taches", noRun: true, out: "Created new migration at supabase/migrations/20261210100000_creer_taches.sql", title: "Une migration (exemple)" },
    { say: "Voici la migration : table, **RLS activée dans le même fichier**, politique. Le SQL est celui des leçons précédentes.", cmd: "cat supabase/migrations/20261210100000_creer_taches.sql", z: { projet: ["supabase/config.toml", "supabase/migrations/…creer_taches.sql"] }, title: "Le contenu" },
    { say: "On vérifie le fichier sur une vraie base PostgreSQL du laboratoire : il s'applique sans erreur.", cmd: "psql -v ON_ERROR_STOP=1 -f supabase/migrations/20261210100000_creer_taches.sql", z: { donnees: ["table taches", "RLS + politique"] }, title: "Appliquer sur PostgreSQL" },
    { say: "En local, `supabase start` démarre la plateforme complète et `supabase db reset` la reconstruit **depuis les migrations** ; `supabase db push` applique les migrations sur le projet distant (sortie d'exemple).", cmd: "supabase db push", noRun: true, out: "Applying migration 20261210100000_creer_taches.sql...\nFinished supabase db push.", title: "Pousser (exemple)" },
    { say: "**Piège** : ne modifie **jamais** une migration déjà appliquée sur un autre environnement : crée-en une **nouvelle**. Et si tu changes la structure dans le tableau de bord, fais `supabase db diff` pour **générer la migration** correspondante, sinon local et production divergent. Pour tester tes politiques RLS, écris des tests SQL (pgTAP) dans `supabase/tests/` et lance `supabase test db` : tant qu'ils ne passent pas, tu ne sais pas si la sécurité fait ce que tu crois." }
  ],
  recap: ["Migrations SQL horodatées dans Git ; `supabase init | migration new | db reset | db push`.", "RLS activée dans la migration de création de la table.", "Jamais éditer une migration appliquée ; `db diff` pour rattraper les changements manuels."],
  quiz: [["Pourquoi des migrations plutôt que le tableau de bord ?", ["Reproductibles et relisibles dans Git", "Plus rapides à taper", "Elles remplacent la RLS", "Elles sont facultatives"], "Chaque environnement les applique dans l'ordre."], ["Que faire pour un changement de structure ?", ["Créer une nouvelle migration", "Modifier l'ancienne", "Supprimer la base", "Recréer le projet"], "Les anciennes sont figées."]]
},
{
  t: "Sauvegardes, environnements et mise en production", goal: "Sauvegarder la base avec pg_dump et préparer un passage en production sûr.",
  setup: `psql -qc "create table clients (id serial primary key, nom text not null)"
psql -qc "insert into clients (nom) values ('Alice'), ('Bob')"`,
  init: { projet: [], donnees: ["table clients (2 lignes)"], services: [] },
  steps: [
    { say: "Une base de production se **sauvegarde** et se **restaure**. Supabase fait des sauvegardes quotidiennes (selon l'offre) et propose la restauration à un instant donné (PITR) sur les offres supérieures ; mais tu peux toujours exporter toi-même avec l'outil standard de PostgreSQL, **`pg_dump`**. Le laboratoire utilise une vraie base." },
    { say: "`pg_dump` écrit le contenu de la base sous forme de commandes SQL. On ne garde ici que les lignes utiles (structure et données de la table).", cmd: "pg_dump --no-owner --table=clients | grep -vE '^(--|SET|SELECT pg_catalog|\\\\restrict|$)' | head -n 13", m: "^pg_dump .+$", drop: /^\\(un)?restrict /, title: "Sauvegarder" },
    { say: "On enregistre la sauvegarde dans un fichier.", cmd: "pg_dump --no-owner --table=clients > sauvegarde.sql && wc -l < sauvegarde.sql", m: "^pg_dump --no-owner --table=clients > sauvegarde\\.sql( && wc -l < sauvegarde\\.sql)?$", title: "Dans un fichier" },
    { say: "On simule un accident : la table disparaît.", cmd: "psql -c \"drop table clients\"", z: { donnees: [] }, title: "L'accident" },
    { say: "On restaure en rejouant le fichier.", cmd: "psql -q -f sauvegarde.sql && psql -c \"select * from clients order by id\"", m: "^psql -q -f sauvegarde\\.sql( && psql -c .+)?$", z: { donnees: ["table clients (2 lignes)"] }, title: "Restaurer" },
    { say: "Pour la **mise en production**, une bonne pratique : **trois environnements** (local, préproduction, production), **un projet Supabase par environnement**, les migrations appliquées de l'un à l'autre, les **secrets** propres à chacun. Aucune clé de production dans le code ni sur le poste d'un développeur.", z: {} },
    { say: "**Piège** : **une sauvegarde jamais testée n'est pas une sauvegarde**. Répète la restauration régulièrement sur un projet de test, vérifie aussi que **Storage** (les fichiers) est sauvegardé séparément de la base, et active la **protection** (double authentification, accès restreint) sur le compte qui administre le projet." }
  ],
  recap: ["`pg_dump` exporte, `psql -f` restaure.", "Trois environnements, un projet Supabase chacun, migrations et secrets séparés.", "Tester la restauration ; Storage se sauvegarde à part."],
  quiz: [["Quel outil exporte une base PostgreSQL ?", ["pg_dump", "psql -c", "pg_ctl", "pgbench"], "psql -f rejoue ensuite le fichier."], ["Quand une sauvegarde est-elle fiable ?", ["Quand sa restauration a été testée", "Quand elle est volumineuse", "Quand elle est récente", "Quand elle est chiffrée"], "Sans test, c'est une hypothèse."]]
}
];
