// ==========================================================================
// DEVARENA - SCÈNE VIVANTE SUPABASE : LE DÉCOR
// À gauche ton poste. Au centre le poste qui répond : PostgreSQL, ou l'API (REST, Auth, Storage, Edge Functions). Ses voyants disent
// sous quel rôle la demande est jouée et pour qui. Au fond, une armoire par table : chaque tiroir est une vraie ligne, et la vitre
// devant est la RLS. Vues, fonctions, utilisateurs, buckets, publications et pooler ont aussi leur armoire. Devant, le tableau.
// Dépend de scene-kit.js, scene-supa-sql.js, scene-supa-db.js et scene-supa-sim.js.
// ==========================================================================

const SupaWorld = (() => {
  const Db = SupaDb, Q = SupaSql, { cut } = SceneKit, bare = Db.bare;
  // Leçons où l'on construit les colonnes, où l'on regarde les liens, où la RLS est le sujet, où le contenu des vues compte
  const SCHEMA = [3, 25, 31], LINKS = [5, 6, 30, 31], CAP = 6;
  const WHO = { [SupaSim.ALICE]: 'Alice', [SupaSim.BOB]: 'Bob' };
  const TY = { 'timestamp with time zone': 'timestamptz', 'double precision': 'float8', 'character varying': 'varchar' };
  const flat = t => String(t).replace(/\s+/g, ' ').trim();
  // Une valeur, telle qu'elle tient sur un tiroir
  function value(v, ty) {
    if (v === null || v === undefined) return 'NULL'; if (WHO[v]) return WHO[v];
    const t = flat(Q.show(v, ty)).replace(/^([0-9a-f-]{36})\//, (z, u) => `${WHO[u] || u.slice(0, 8) + '…'}/`); if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(t)) return t.slice(0, 8) + '…'; if (/^timestamp/.test(ty)) return t.slice(0, 16); return ty === 'boolean' ? (t === 't' ? 'oui' : 'non') : t;
  }
  const HIDE = { 12: ['cree_le'], 22: ['owner', 'owner_id'] };
  function rowFace(t, r, L) {
    const C = t.cols.map((c, i) => ({ c, v: value(r[i + 1], c.ty) })).filter(x => !(HIDE[L.n] || []).includes(x.c.n)), id = C[0].c.n === 'id' ? C.shift() : null, main = C.findIndex(x => /^(titre|nom|texte|name|client|vendeur|joueur|type)$/.test(x.c.n)), m = C.splice(Math.max(0, main), 1)[0];
    const part = x => (x.c.ty === 'boolean' ? `${x.c.n} : ${x.v}` : /^(uuid|text)$/.test(x.c.ty) ? x.v : `${x.c.n} ${x.v}`);
    return { a: `${id ? id.v + '  ' : ''}${m ? m.v : ''}`, b: C.map(part).join(' · ') };
  }
  const PRIV = [['r', 'lire'], ['a', 'ajouter'], ['w', 'modifier'], ['d', 'supprimer']];
  const rights = acl => { const no = PRIV.filter(p => !(acl || '').includes(p[0])).map(p => p[1]); return no.length === 4 ? 'aucun' : no.length ? 'tout, sauf ' + no.join(' et ') : 'tout'; };
  const CMD = { SELECT: 'lire', INSERT: 'ajouter', UPDATE: 'modifier', DELETE: 'supprimer', ALL: 'tout' };
  // Une condition sans les parenthèses que PostgreSQL ajoute autour
  const bare1 = t => { let n = 0; if (t[0] !== '(') return t; for (let i = 0; i < t.length; i++) { n += t[i] === '(' ? 1 : t[i] === ')' ? -1 : 0; if (!n) return i === t.length - 1 ? bare1(t.slice(1, -1).trim()) : t; } return t; };
  const cond = s => bare1(flat(s || '').replace(/\(\s*select auth\.uid\(\)( as uid)?\s*\)/gi, 'auth.uid()').replace(/\(auth\.uid\(\)\)/g, 'auth.uid()'));
  // Le socle de chaque armoire
  function sideOf(k) {
    const t = k.slice(3, 5), s = k.slice(6).split('.')[0];
    return t === 'us' || t === 'bk' || t === 'ed' ? 'services de Supabase' : t === 'rm' ? 'projet en ligne' : t === 'pl' || t === 'pg' ? 'serveur' : t === 'ex' || t === 'ro' ? 'la base PostgreSQL' : t === 'pb' ? 'Realtime' : s === 'public' ? 'schéma public' : 'schéma ' + s;
  }

  // Tout ce qu'on voit, à partir de l'état : clé → détail
  function facts(S, L) {
    const m = new Map(), used = L.used || (L.used = new Set([...L.lesson.steps.map(s => s.cmd || '').join('\n').matchAll(/\$\{?([A-Z_]{3,})/g)].map(x => x[1])));
    Object.entries(S.files).forEach(([p, t]) => m.set('fi:' + p, { p, t })); if ((S.pkgs || []).length) m.set('fi:node_modules', { p: 'node_modules', t: S.pkgs.join('\n') });
    Object.entries(S.vars).forEach(([n, v]) => { if (used.has(n) && v !== undefined) m.set('va:' + n, { n, v }); });
    const cab = (id, n, sub, lamp, rows) => { m.set('rs:' + id, { n, sub, lamp, side: sideOf('rs:' + id) }); rows.forEach(([k, a, b, tone], at) => m.set(`rw:${id}|${k}`, { a: String(a), b: b ? String(b) : '', tone, at })); };
    if (L.n === 1) {
      cab('ex:e', 'extensions', 'ce que la base sait faire', null, [['plpgsql', 'plpgsql', 'écrire des fonctions', 'set']]);
      cab('ro:r', 'rôles de l\'API', 'sous quel nom on agit', null, [['anon', 'anon', 'un visiteur', 'who'], ['authenticated', 'authenticated', 'un utilisateur connecté', 'who'], ['service_role', 'service_role', 'le serveur : passe outre la RLS', 'bad']]);
    }
    if (S.pool) {
      cab('pl:p', 'pooler', 'port 6543', null, [['m', 'clients acceptés', S.pool.max, 'set'], ['s', 'connexions gardées', S.pool.size, 'key']]);
      cab('pg:s', 'PostgreSQL', 'port 5432', null, [['m', 'max_connections', 100, 'set'], ['o', 'ouvertes par le pooler', S.conn || 0, S.conn ? 'obj' : 'log']]);
    }
    Object.entries(S.db.y).forEach(([k, y]) => cab('ty:' + k, bare(k), 'type énuméré', null, y.l.map((v, i) => [v, v, `valeur n° ${i + 1}`, 'set'])));
    Object.entries(S.db.t).forEach(([k, t]) => {
      const id = 'tb:' + k, rows = [], all = Db.rowsOf(t), cols = SCHEMA.includes(L.n), set = [];
      t.idx.filter(x => !x.pk && !x.cons).forEach(x => set.push(['i' + x.n, `index ${x.m === 'btree' ? '' : x.m + ' '}sur ${x.show.map(cond).join(', ')}`, x.n, 'key']));
      if (LINKS.includes(L.n)) t.cons.forEach(x => { if (x.k === 'fk') set.push(['c' + x.n, `${x.cols[0]} → ${bare(x.ref.t)}`, x.ref.del === 'CASCADE' ? 'si le parent part, elle part' : x.ref.del === 'SET NULL' ? 'si le parent part : NULL' : 'le parent doit exister', 'who']); if (x.k === 'ck' && !cols) set.push(['c' + x.n, cond(x.src), 'contrainte', 'who']); });
      t.pol.forEach(p => set.push(['p' + p.n, `${CMD[p.cmd]} : ${p.to.join(', ') || 'tous'}`, `${p.rest ? 'et ' : ''}si ${cond(p.using || p.check)}`, 'set']));
      t.trg.forEach(g => set.push(['t' + g.n, `${g.when === 'BEFORE' ? 'avant' : 'après'} ${g.ev.map(e => CMD[e] || e).join(', ')}`, `appelle ${bare(g.f)}`, 'log']));
      if (t.ident === 'f') set.push(['y', 'replica identity full', 'l\'ancienne ligne part aussi', 'log']);
      ['anon', 'authenticated'].forEach(r => { const x = rights(t.acl[r]); if (x !== 'tout') set.push(['x' + r, `droits de ${r}`, x, 'bad']); });
      if (cols) t.cols.forEach(c => rows.push(['c' + c.n, `${c.n}  ${bare(TY[c.ty] || c.ty)}`, [t.cons.some(x => x.k === 'pk' && x.cols.includes(c.n)) && 'clé primaire', c.gen && 'calculée', c.nn && !t.cons.some(x => x.k === 'pk' && x.cols.includes(c.n)) && 'obligatoire', t.cons.some(x => x.k === 'uq' && x.cols.includes(c.n)) && 'unique', t.cons.some(x => x.k === 'ck' && new RegExp(`\\b${c.n}\\b`).test(x.src)) && 'vérifiée', c.def && !c.serial && 'par défaut'].filter(Boolean).join(', '), 'msg']));
      const room = Math.max(2, (cols ? 9 : CAP + 2) - rows.length - set.length), face = r => { const f = rowFace(t, r, L); return ['r' + r[0], f.a, f.b, 'obj']; }, gap = (n, x) => [x, `… ${n.toLocaleString('fr-FR')} autres lignes`, '', 'hid'];
      if (all.length <= room) all.forEach(r => rows.push(face(r)));
      else if (L.n === 12) { rows.push(face(all[0]), gap(all.length - 7, 'g')); all.slice(-10, -5).forEach(r => rows.push(face(r))); rows.push(face(all[all.length - 1])); }
      else { const h = Math.max(1, room - 2); all.slice(0, h).forEach(r => rows.push(face(r))); rows.push(gap(all.length - h - 1, 'g'), face(all[all.length - 1])); }
      const empty = !cols && !all.length ? [['v', 'aucune ligne', '', 'hid']] : [];
      cab(id, bare(k), cols && !all.length ? 'table vide' : `table · ${all.length.toLocaleString('fr-FR')} ligne${all.length > 1 ? 's' : ''}`, t.rls ? 'RLS/ok' : L.n >= 17 && L.n <= 20 || L.n === 22 ? 'ouverte/warm' : null, [...rows, ...empty, ...set]);
      if (t.rls) { const n = t.pol.length; m.set('gl:' + id, { a: n ? `RLS : ${n} politique${n > 1 ? 's' : ''}` : 'RLS : aucune politique' }); }
    });
    Object.entries(S.db.v).forEach(([k, v]) => { const from = [...new Set([...v.src.matchAll(/\b(?:from|join)\s+([\w.]+)/gi)].map(x => x[1]))]; cab('vw:' + k, bare(k), v.mat ? 'vue matérialisée' : 'vue', v.mat ? 'copie/off' : L.n === 20 ? v.inv ? 'appelant/ok' : 'créateur/bad' : 'en direct/ok', v.mat ? v.rows.slice(0, 8).map((r, i) => ['m' + i, value(r[1], v.cols[0].ty), v.cols.slice(1).map((c, j) => `${c.n} ${value(r[j + 2], c.ty)}`).join(' · '), 'log']) : [['q', 'une requête rangée', 'aucune donnée à elle', 'set'], ['f', `lit ${from.join(', ')}`, v.cols.map(c => c.n).join(', '), 'msg'], ...(L.n === 20 ? [['w', 'droits utilisés', v.inv ? 'ceux de l\'appelant' : 'ceux du créateur', v.inv ? 'obj' : 'bad']] : [])]); });
    Object.entries(S.db.f).forEach(([k, f]) => cab('fn:' + k, bare(k), 'fonction', f.def ? 'definer/warm' : null, [['a', f.a.length ? `reçoit ${f.a.map(x => x.n || x.ty).join(', ')}` : 'ne reçoit rien', f.a.map(x => TY[x.ty] || x.ty).join(', '), 'msg'], ['b', 'fait', flat(f.body).replace(/^begin | end$/g, ''), 'set'], ['r', `rend ${f.ret === 'trigger' ? 'la ligne' : TY[f.ret] || f.ret}`, f.lang, 'msg'], ...(L.n === 14 ? [['x', 'qui peut l\'appeler', f.acl[''] !== undefined || f.acl.anon ? 'tout le monde' : Object.keys(f.acl).filter(r => r !== 'service_role').join(', '), f.acl[''] !== undefined || f.acl.anon ? 'bad' : 'obj']] : [])]));
    Object.entries(S.db.p).forEach(([n, l]) => cab('pb:' + n, n, 'publication', null, l.map(t => [t, bare(t), 'diffusée en direct', 'obj'])));
    const s = S.svc || {};
    if (L.n === 15 || (s.users || []).length) cab('us:u', 'auth.users', 'comptes gérés par Auth', null, (s.users || []).map(u => [u.id, u.email, u.ok ? 'adresse confirmée' : 'adresse à confirmer', u.ok ? 'who' : 'key']));
    Object.entries(s.buckets || {}).forEach(([n, b]) => cab('bk:' + n, n, 'bucket', b.public ? 'public/bad' : 'privé/ok', b.objs.flatMap(o => [['o' + o.n, o.n, `à ${WHO[o.owner] || 'personne'}`, 'obj'], ...(o.sign ? [['s' + o.n, 'lien signé', `valable ${o.sign} s`, 'key']] : [])])));
    if (L.n === 24) cab('ed:f', 'Edge Functions', 'du code, près de l\'utilisateur', null, [...(s.serve ? [['l', 'bonjour, en local', '127.0.0.1:54321', 'log']] : []), ...Object.keys(s.fns || {}).map(n => ['p' + n, `${n}, en ligne`, 'jeton exigé', 'obj'])]);
    if (L.n === 25) cab('rm:p', 'projet distant', 'sa liste de migrations', null, (s.pushed || []).map(x => [x, x.replace(/^\d+_|\.sql$/g, ''), x.slice(0, 14), 'obj']));
    return m;
  }

  // Le tiroir d'une ligne : elle-même, ou le tiroir « autres lignes »
  const rowKey = (S, k, id) => { const a = `rw:tb:${k}|r${id}`; return S.keys.has(a) ? a : S.keys.has(`rw:tb:${k}|g`) ? `rw:tb:${k}|g` : null; };
  return { facts, sideOf, rowKey, value, rowFace, rights, cond, flat, WHO, CMD, TY, bare, cut, ORDER: ['ro', 'ex', 'ty', 'pl', 'pg', 'us', 'bk', 'ed', 'tb', 'vw', 'fn', 'pb', 'rm'] };
})();
