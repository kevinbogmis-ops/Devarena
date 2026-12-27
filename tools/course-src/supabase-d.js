// Supabase, leçon 32. Source lue : supabase.com/docs, « Connect to your database ». Le conteneur devarena-pg doit contenir pgbouncer
// (apt-get install pgbouncer) : l'effet du pooler y est mesuré en vrai, la chaîne de connexion Supabase est un exemple.
module.exports = [
{
  t: "Le pooler : partager les connexions", goal: "Savoir pourquoi et quand passer par le pooler plutôt que par la base directement.",
  setup: `export PGHOST=127.0.0.1
printf 'select pg_sleep(0.05);\\n' > requete.sql
cat > pgbouncer.ini <<'FIN'
[databases]
tp = host=127.0.0.1 port=5432 dbname=tp
[pgbouncer]
listen_addr = 127.0.0.1
listen_port = 6543
pool_mode = transaction
default_pool_size = 5
max_client_conn = 1000
auth_type = any
logfile = /tmp/tp_s/pgb.log
pidfile = /tmp/tp_s/pgb.pid
FIN
sed -i 's/^tp = .*/& user=postgres password=x/' pgbouncer.ini
grep -vE '^(auth_type|logfile|pidfile)' pgbouncer.ini | sed 's/ user=postgres password=x//' > affiche.ini
pkill pgbouncer 2>/dev/null; chown -R postgres /tmp/tp_s; su postgres -c "pgbouncer -d -q /tmp/tp_s/pgbouncer.ini" ; mv affiche.ini pooler.ini; sleep 1`,
  init: { projet: ["pooler.ini"], donnees: ["PostgreSQL (port 5432)"], services: ["pooler (port 6543)"] },
  steps: [
    { say: "PostgreSQL consacre un **processus** à chaque connexion : robuste, mais coûteux en mémoire. Le nombre de connexions simultanées est donc plafonné.", cmd: "psql -c \"show max_connections\"", title: "Le plafond" },
    { say: "Un site classique garde quelques connexions ouvertes. Une fonction **serverless**, elle, se multiplie : 120 visiteurs, 120 copies de la fonction, 120 connexions. Simulons-le avec `pgbench`, l'outil de charge de PostgreSQL : 120 clients en direct sur le port 5432.", cmd: "pgbench -n -f requete.sql -c 120 -t 2 -p 5432 tp 2>&1 | tail -n 2", m: "^pgbench -n -f requete\\.sql -c 120 -t 2 -p 5432 tp( 2>&1)?( \\| tail .+)?$", z: { donnees: ["PostgreSQL (port 5432) : saturé à 100 connexions"] }, title: "120 clients en direct" },
    { say: "Refusé : trop de clients. La solution est un **pooler**, un intermédiaire qui garde un petit nombre de vraies connexions et les **prête** à tour de rôle. Ici, PgBouncer accepte 1000 clients mais n'ouvre que **5** connexions vers la base.", cmd: "cat pooler.ini", z: { donnees: ["PostgreSQL (port 5432)"] }, title: "La configuration du pooler" },
    { say: "Même charge, mais par le port **6543**, celui du pooler : tout passe. Chaque client attend son tour quelques instants au lieu d'être refusé.", cmd: "pgbench -n -f requete.sql -c 120 -t 2 -p 6543 tp 2>&1 | grep -E 'clients|processed|failed'", m: "^pgbench -n -f requete\\.sql -c 120 -t 2 -p 6543 tp( 2>&1)?( \\| grep .+)?$", z: { services: ["pooler (port 6543) : 120 clients servis"], donnees: ["PostgreSQL (port 5432) : 5 connexions suffisent"] }, title: "120 clients par le pooler" },
    { say: "Vérifions côté base : combien de vraies connexions le pooler a-t-il ouvertes pour servir ces 120 clients ?", cmd: "psql -p 5432 -c \"select count(*) as connexions from pg_stat_activity where datname = 'tp' and pid <> pg_backend_pid()\"", title: "Côté base" },
    { say: "Supabase fournit ce pooler (**Supavisor**, partagé) pour chaque projet. Le bouton **Connect** du tableau de bord donne les chaînes : port **5432** pour la connexion directe ou le mode *session*, port **6543** pour le mode *transaction*, prévu pour le serverless.", cmd: "echo $DATABASE_URL", out: "postgresql://postgres.abcdefghijklmnop:[MOT-DE-PASSE]@aws-0-eu-west-3.pooler.supabase.com:6543/postgres", title: "La chaîne de connexion (exemple)" },
    { say: "**Piège** : en mode transaction, la connexion est rendue après **chaque transaction**. Ce qui dépend de la session ne tient donc pas : `SET`, verrous de session, `LISTEN`, et les **requêtes préparées** avec le pooler partagé (à désactiver dans ta bibliothèque). Pour les migrations et `pg_dump`, utilise la connexion **directe**. Et depuis un navigateur, on ne se connecte jamais à PostgreSQL : on passe par l'API, protégée par la RLS." }
  ],
  recap: ["Une connexion PostgreSQL = un processus : leur nombre est limité (`max_connections`).", "Le pooler prête quelques vraies connexions à de nombreux clients ; indispensable en serverless.", "Port 6543 = mode transaction (serverless) ; connexion directe pour les migrations et sauvegardes."],
  quiz: [["Pourquoi le serverless épuise-t-il vite les connexions ?", ["Chaque copie de la fonction ouvre la sienne", "Les fonctions sont trop lentes", "La base refuse IPv4", "Les requêtes ne sont pas chiffrées"], "Cent copies de la fonction, cent connexions, alors que la base en limite le nombre."], ["Que fait un pooler ?", ["Il prête un petit nombre de connexions à beaucoup de clients", "Il met les résultats en cache", "Il réplique la base", "Il chiffre les tables"], "Les clients attendent leur tour au lieu d'être refusés."], ["Quelle connexion choisir pour un `pg_dump` ?", ["La connexion directe", "Le pooler en mode transaction", "L'API REST", "Peu importe"], "Un export est une longue session, incompatible avec le mode transaction."]]
}
];
