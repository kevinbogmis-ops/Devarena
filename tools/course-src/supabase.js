const PRE = `export PGUSER=postgres PGPASSWORD=x PGDATABASE=tp PAGER=cat PSQL_PAGER=cat
psql -d postgres -qc "drop database if exists tp with (force)" >/dev/null 2>&1
psql -d postgres -qc "create database tp" >/dev/null 2>&1
psql -q -f /tmp/base.sql >/dev/null 2>&1
export SUPABASE_URL=https://abcdefghijklmnop.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_exemple SUPABASE_SECRET_KEY=sb_secret_exemple ACCESS_TOKEN=eyJhbGciOi…alice
rm -rf /tmp/tp_s; mkdir -p /tmp/tp_s; cd /tmp/tp_s`;
module.exports = {
  module: {
    category: 'Supabase',
    title: 'Supabase : PostgreSQL, API, Auth et sécurité RLS',
    intro: "Tables et SQL, API REST générée, clés et JWT, authentification, sécurité par RLS, stockage de fichiers, temps réel, Edge Functions, migrations et sauvegardes. Les commandes SQL sont rejouées sur un vrai PostgreSQL 16 (le moteur de Supabase), avec les rôles anon, authenticated et service_role et la fonction auth.uid() reproduits. Les réponses de l'API REST, d'Auth, de Storage, des Edge Functions et du CLI Supabase sont des EXEMPLES, calculés d'après la documentation : le projet y est fictif. Chaque leçon dure moins de 5 minutes.",
    more: { label: 'Supabase chez Stéphane Robert', url: 'https://www.stephane-robert.info/docs/' },
    scene: 'supa',
    sections: [['Comprendre Supabase', 4], ['PostgreSQL au quotidien', 6], ['L\'API et les clients', 4], ['Authentification et sécurité (RLS)', 6], ['Fichiers, temps réel et fonctions', 4], ['Outillage et production', 2], ['SQL avancé', 5], ['Aller en production', 1]]
  },
  sandbox: { exec: 'devarena-pg', shell: 'bash', pre: PRE },
  states: require('./supabase-states.js'),
  max: 22,
  sub: [[/^bash: line \d+: /, 'bash: ']],
  lessons: [...require('./supabase-a.js'), ...require('./supabase-b.js'), ...require('./supabase-c.js'), ...require('./supabase-d.js')]
};
