// États de scène du module Supabase. On part des fichiers et des tables créés par `setup`, puis on joue les commandes
// avec le petit Supabase de la page (public/js/scene-supa-sim.js : psql, API REST, Auth, Storage, CLI).
// Usage : node tools/course-states.js supabase
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const box = vm.createContext({ console, TextEncoder, TextDecoder, Intl });
['sql', 'db', 'psql', 'sim'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, `../../public/js/scene-supa-${f}.js`), 'utf8'), box));
const Sim = vm.runInContext('SupaSim', box);
const LESSONS = ['a', 'b', 'c', 'd'].flatMap(x => require(`./supabase-${x}.js`));

const TACHES = 'psql -qc "create table taches (id serial primary key, titre text not null, faite boolean not null default false)" -c "insert into taches (titre, faite) values (\'Écrire le cours\', false), (\'Relire\', true)"';
// Ce que la leçon suppose déjà en place sans l'écrire
const START = {
  2: TACHES,
  7: 'psql -qc "create table evenements (id serial primary key, utilisateur int not null, type text not null)"',
  11: TACHES,
  12: TACHES + `
psql -qc "alter table taches add column cree_le timestamptz not null default now()" -c "update taches set cree_le = timestamptz '2026-12-01 09:00:00+00' + (id || ' hours')::interval"`,
  13: TACHES,
  15: `psql -qc "create table notes (id serial primary key, proprietaire uuid not null default auth.uid(), texte text not null)" -c "insert into notes (proprietaire, texte) values ('${Sim.ALICE}', 'note privée d''Alice'), ('${Sim.BOB}', 'note privée de Bob')" -c "alter table notes enable row level security" -c "create policy lire_ses_notes on notes for select to authenticated using (proprietaire = (select auth.uid()))"`
};
const DONE = ['Préparer la démo', 'Corriger le menu', 'Appeler le client', 'Ranger les photos', 'Tester la connexion'];
// Ce qui change sans que l'apprenant ne tape rien, juste avant une étape
const PATCH = {
  12.5: S => run(S, `psql -qc "insert into taches (titre, faite, cree_le) values ${Array.from({ length: 83 }, (x, i) => `('${DONE[i % 5]} ${Math.floor(i / 5) + 1}', ${i % 3 === 0}, timestamptz '2026-12-03 09:00:00+00' + interval '${i} hours')`).join(', ')}"`, '12.5'),
  15.3: S => { S.svc.users[0].ok = true; return S; },
  25.4: S => { S.files['supabase/migrations/20261210100000_creer_taches.sql'] = /<<'EOF'\n([\s\S]*?\n)EOF/.exec(LESSONS[24].setup)[1]; return S; }
};
const FILES = {
  21: { 'contrat.pdf': '(fichier PDF, 84 ko)\n' },
  23: { 'ecoute.js': `import { createClient } from '@supabase/supabase-js'

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY)

supabase
  .channel('messages')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' },
    c => console.log('Changement reçu :', c.eventType, c.new))
  .subscribe(() => console.log('Abonné au canal « messages ».'))
` },
  32: { 'requete.sql': 'select pg_sleep(0.05);\n', 'pooler.ini': '[databases]\ntp = host=127.0.0.1 port=5432 dbname=tp\n[pgbouncer]\nlisten_addr = 127.0.0.1\nlisten_port = 6543\npool_mode = transaction\ndefault_pool_size = 5\nmax_client_conn = 1000\n' }
};

function run(S, cmd, n) {
  const r = Sim.run(cmd, S);
  if (!r.sure) throw new Error(`supabase-${n} : « ${cmd.slice(0, 200)} » n'est pas simulée (${r.why})`);
  if (r.acts.some(a => a.a && a.a.err) && !/:/.test(String(n))) throw new Error(`supabase-${n} : ${r.out.join('\n')}`);
  return r.state;
}
function start(n) {
  let S = Sim.empty(), text = [7, 25, 32].includes(n) ? '' : LESSONS[n - 1].setup || '';
  S.vars.DATABASE_URL = undefined; if (n === 32) { S.vars.DATABASE_URL = 'postgresql://postgres.abcdefghijklmnop:[MOT-DE-PASSE]@aws-0-eu-west-3.pooler.supabase.com:6543/postgres'; S.pool = { size: 5, max: 1000 }; }
  if (n === 23) S.pkgs = ['@supabase/supabase-js']; if (n === 21) S.svc.users = [{ id: Sim.ALICE, email: 'alice@example.org', ok: true }];
  text = text.replace(/^cat > (\S+) <<'(\w+)'\n([\s\S]*?\n)\2$/gm, (m, p, q, c) => { S.files[p] = c; return ''; }).trim();
  [text, START[n]].filter(Boolean).forEach(t => { S = run(S, t, n); });
  // 50 000 lignes : la table porte leur nombre, la scène les recalcule toujours à l'identique
  if (n === 7) Object.assign(S.db.t['public.evenements'], { big: 50000, an: true, n: 50001 });
  Object.assign(S.files, FILES[n]); return JSON.parse(JSON.stringify(S));
}

module.exports = (id, steps) => {
  const n = Number(id.split('-')[1]); let S = start(n);
  return steps.map((s, i) => {
    const was = S, p = PATCH[`${n}.${i + 1}`]; if (p) S = p(JSON.parse(JSON.stringify(S)));
    const from = S; if (s.cmd) S = run(S, s.cmd, `${n}:${i + 1}`);
    return !i || from !== was ? { ...S, was: from } : S;
  });
};
module.exports.Sim = Sim;
