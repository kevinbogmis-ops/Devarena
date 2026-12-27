// ==========================================================================
// DEVARENA - SCÈNE VIVANTE TERRAFORM : UN FILM PAR COMMANDE
// La commande est rejouée par le petit Terraform de la page (scene-tf-sim.js). Son récit (ce qu'il lit,
// ce qu'il relit, ce qu'il compare, ce qu'il crée) devient les chapitres du film : rien n'est inventé ici.
// PLAY : un récit par commande. SAY : les textes propres à une étape. TOURS : visites guidées du code et étapes sans commande.
// Dépend de scene3d.js, scene-tf-hcl.js, scene-tf-sim.js et scene-tf.js.
// ==========================================================================

const TfFilms = (() => {
  const Sim = TfSim, W = TfWorld, H = TfHcl;
  const q = s => '`' + s + '`';
  const cut = W.cut, clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const nb = (n, one, many = one + 's') => `${n} ${n > 1 ? many : one}`;
  const list = (a, n = 3) => (a.length > n ? `${a.slice(0, n - 1).map(q).join(', ')} et ${a.length - n + 1} autres` : a.map(q).join(', ').replace(/, ([^,]*)$/, ' et $1'));
  const time = t => clampN(1.3 + t.length / 58, 1.9, 4.6);

  // --- Outils de récit ---
  const ch = (X, d, title, text, focus) => X.F.chapter(d, title, text, focus === undefined ? null : focus);
  const AT = { code: ['code', 440], board: ['board', 470], state: ['state', 480], real: ['real', 480], core: ['core', 430], cli: ['cli', 360], reg: ['reg', 460], left: ['left', 520], mid: ['mid', 560] };
  const say = (X, title, text, where) => ch(X, time(text), title, text, where === 'board' && X.bf ? X.bf : where === 'state' && X.G.cabs.length > 1 ? ['ws:' + X.state.ws, 520] : AT[where] || where);
  const print = (X, c, n, a = 0.3, b = 0.95) => { if (X.act && (X.act.piped || X.act.mute || X.act.to) || !X.left) return c; const k = Math.max(0, Math.min(X.left, Math.round(n))); X.left -= k; if (k) c.print(k, a, b); return c; };
  const all = (X, c, a, b) => print(X, c, X.left, a, b);
  const typed = c => c.set('typed', 0, 1, 0, 0.22).cue('key', 0.04);
  const go = (X, c, from, to, label, a, b, tone) => { const p = X.G.spot(from), r = X.G.spot(to), z = Math.max(p[2], r[2]) + 1.1; return c.send([p, [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2, z], r], label, a, b, tone); };

  // --- Le panneau de code ---
  function panel(X, file, text) {
    let n = X.F.panels.findIndex(p => p.file === file && p.text === text);
    if (n < 0) { X.F.panels.push({ key: 'fi:' + file, file, title: file, text, keep: new Set(), rows: [], fresh: null }); n = X.F.panels.length - 1; }
    return n;
  }
  function open(X, c, file, text = X.files[file], a = 0, b = 0.25) {
    const n = panel(X, file, text);
    if (n !== X.pn) { c.set('pnl:' + X.pn, 1, 0, a, b).set('pnl:' + n, 0, 1, a, b).cue('read', a); X.pn = n; }
    return X.F.panels[n];
  }
  // Un fichier vient de changer : son panneau montre les lignes neuves
  function edit(X, c, file, text, a = 0.1, b = 0.5) {
    const old = (X.files[file] || '').split('\n'), p = open(X, c, file, text, a, b), now = text.split('\n');
    p.fresh = now.map((l, i) => (l.trim() && !old.includes(l) ? i : -1)).filter(i => i >= 0);
    p.fresh.forEach(i => p.keep.add(i));
    X.files[file] = text;
    return c.cue('pick', b);
  }
  function mark(X, c, what, a = 0.1, b = 0.98) {
    const p = X.F.panels[X.pn], L = p.text.split('\n'), rows = Array.isArray(what) ? what : L.map((l, i) => (what.test(l) ? i : -1)).filter(i => i >= 0);
    rows.slice(0, 9).forEach((i, k) => { p.keep.add(i); const s = a + Math.min(0.3, k * 0.05); c.set(`cl:${X.pn}/${i}`, 0, 1, s, s + 0.08).set(`cl:${X.pn}/${i}`, 1, 0, b - 0.06, b); });
    if (rows.length) c.cue('line', a);
    return c;
  }
  // Où une ressource est-elle écrite ?
  function source(X, a) {
    const m = /^(?:module\.(\w+)\.)?(?:(data)\.)?(\w+)\.(\w+)/.exec(a), rx = m[1] ? new RegExp(`^module\\s+"${m[1]}"`) : new RegExp(`^${m[2] || 'resource'}\\s+"${m[3]}"\\s+"${m[4]}"`);
    const f = Object.keys(X.files).filter(x => /^[^/]+\.tf$/.test(x)).find(x => X.files[x].split('\n').some(l => rx.test(l)));
    return f ? { f, rx } : null;
  }

  // --- Le tableau ---
  function board(X, c, title, rows, a = 0, b = 0.9) {
    const F = X.F, n = F.boards.length, max = 11;
    const R = rows.length > max ? [...rows.slice(0, max - 2), { t: `… et ${rows.length - max + 1} autres lignes`, tone: 'dim' }, rows[rows.length - 1]] : rows;
    F.boards.push({ title, rows: R.map(r => ({ ...r, t: cut(r.t, 46) })) });
    if (n && X.bn !== undefined) c.set('bd:' + X.bn, 1, 0, a, a + 0.08);
    c.set('bd:' + n, 0, 1, a, a + 0.12);
    R.forEach((r, i) => { const s = a + 0.12 + (b - a - 0.2) * i / Math.max(1, R.length); c.set(`br:${n}:${i}`, 0, 1, s, s + 0.07); if (i < 8) c.cue('line', s, i); });
    X.bn = n; X.bf = TfWorld.boardFocus(F.boards[n]);
    if (c.focus === AT.board || c.focus && Array.isArray(c.focus[0]) && c.focus[0][1] === TfWorld.YB) c.focus = X.bf;
    return n;
  }
  const point = (X, c, i, a = 0.1, b = 0.95) => c.set(`bh:${X.bn}:${i}`, 0, 1, a, a + 0.1).set(`bh:${X.bn}:${i}`, 1, 0, b - 0.05, b);

  // --- Les changements d'état : chaque objet apparaît, s'efface ou change dans ce chapitre ---
  function settle(X, c, state, a = 0.2, b = 0.7, only = null) {
    const next = W.facts(state, X.L), diff = [];
    new Set([...X.cur.keys(), ...next.keys()]).forEach(k => { if (only && !only(k)) return; const x = X.cur.has(k), y = next.has(k); if (x !== y) diff.push([k, y ? 1 : 0]); else if (x && /^(re|fi):/.test(k)) { const o = X.cur.get(k), n = next.get(k); if (o.c !== n.c || o.t !== n.t || o.by !== n.by) diff.push([k, 2]); } });
    diff.forEach(([k, on], i) => {
      const s = a + (b - a) * 0.4 * i / Math.max(1, diff.length), e = s + (b - a) * 0.6, d = X.S.data.get(k);
      if (on === 2) { c.set('rev:' + k, 0, 1, s, e); X.cur.set(k, next.get(k)); return; }
      if (on && d && /^re:/.test(k) && d.was.c !== d.now.c && next.get(k).c === d.now.c && X.before.real[k.slice(3)]) c.set('rev:' + k, 0, 1, s, s + 0.001);
      if (/^wh:/.test(k) && on) c.set('moved', 0, 1, s, e);
      c.set(k, 1 - on, on, s, e);
      if (on) X.cur.set(k, next.get(k)); else X.cur.delete(k);
    });
    if (diff.length) c.cue(diff.some(l => l[1]) ? 'land' : 'drop', b);
    return diff.length;
  }

  // ------------------------------------------------------------------------
  // Les moments communs à plan, apply et destroy
  // ------------------------------------------------------------------------
  const SIGN = { create: '+', delete: '-', update: '~', replace: '±', noop: '~', import: '+' };
  const total = p => `${p.sum.add} à créer, ${p.sum.change} à modifier, ${p.sum.kill} à détruire`;
  function rowsOf(p) {
    const out = [];
    p.changes.forEach(c => {
      out.push({ t: `${SIGN[c.act]} ${c.from ? `${c.from} → ` : ''}${c.a}`, tone: SIGN[c.act], a: c.a });
      if (p.changes.length < 5) c.vals.slice(0, 2).forEach(v => out.push({ t: `    ${v.n} : ${cut(v.was, 17)} → ${cut(v.now, 17)}`, tone: 'dim' }));
      if (c.act === 'create' && c.file && p.changes.length < 5) out.push({ t: `    écrit ${c.file}`, tone: 'dim' });
    });
    p.outdiff.forEach(o => out.push({ t: `${o.act === '~' ? '~' : o.act} sortie ${o.n}${o.act === '-' ? '' : ' = ' + cut(o.now, 22)}`, tone: o.act }));
    out.push({ t: p.empty ? 'aucun changement' : p.changes.length ? total(p) : 'aucune ressource touchée', tone: 'key' });
    return out;
  }
  // Pourquoi ces changements ? On explique le plus parlant.
  function why(X, p) {
    const by = k => p.changes.filter(c => c.act === k), r = by('replace'), k = by('delete'), n = by('create'), m = p.moves[0];
    if (p.destroy) return k.length ? `Tout ce que l'état connaît sera détruit : ${list(k.map(x => x.a))}.` : 'L\'état est vide : il n\'y a rien à détruire.';
    if (m) return `${q(m.from)} et ${q(m.to)} sont le même objet : le bloc \`moved\` le dit. Seule l'étiquette de l'état change, le fichier n'est pas touché.`;
    if (p.empty) return 'Le code, l\'état et la réalité disent la même chose. Terraform n\'a rien à faire.';
    if (r.length && r[0].asked) return r[0].diff.length ? `${q(r[0].diff[0])} aurait pu changer sur place. C'est \`-replace\` qui impose de détruire puis recréer ${q(r[0].a)}.` : `Aucun changement ne l'imposait : c'est \`-replace\` qui demande de détruire puis recréer ${q(r[0].a)}.`;
    if (r.length) return `${cut(r[0].diff.map(q).join(' et '), 60) || 'Un argument'} change. Ce provider ne sait pas retoucher un fichier : il faut détruire puis recréer ${q(r[0].a)}.`;
    if (p.lost.length) return `${list(p.lost)} : le code en veut toujours, la réalité ne l'a plus. Terraform propose de recréer.`;
    if (k.length && n.length) return `Dans le code, pas dans l'état : à créer. Dans l'état, plus dans le code : à détruire (${list(k.map(x => x.a), 2)}).`;
    if (k.length) return `${list(k.map(x => x.a))} : dans l'état, mais plus dans le code. Terraform détruit ce que tu ne décris plus.`;
    if (by('import').length) return `${q(by('import')[0].a)} existe déjà : Terraform va l'adopter, sans rien créer.`;
    if (n.length) return `${list(n.map(x => x.a))} : dans le code, pas dans l'état. C'est donc à créer.`;
    if (by('update').length) return `${list(by('update').map(x => x.a))} : cette valeur peut changer sur place, sans détruire.`;
    return p.outdiff.length ? 'Aucune ressource ne bouge : seules les sorties changent.' : 'Rien à faire.';
  }
  function reading(X, act, p) {
    const c0 = [...new Set([...p.changes.map(c => c.a), ...p.refresh.map(r => r.a)])].map(a => source(X, a)).filter(Boolean), f = c0.length ? c0[0].f : Object.keys(X.files).find(x => /^[^/]+\.tf$/.test(x));
    const V = Object.entries(p.used).filter(([, u]) => u.from !== 'default' && u.from !== 'module'), t = X.said('a');
    const from = { '-var': 'l\'option `-var`', 'terraform.tfvars': '`terraform.tfvars`' };
    const text = p.destroy ? 'Pour détruire, Terraform part de l\'état. Il lit quand même le code, pour y trouver les protections.' : V.length ? `${V.map(([n, u]) => (u.hot ? `${q('var.' + n)} vient de ${from[u.from] || 'la variable d\'environnement ' + q(u.from)}, et reste masqué` : `${q('var.' + n)} vaut ${q(cut(typeof u.v === 'string' ? u.v : Sim.flat(u.v), 26))}, donné par ${from[u.from] || 'la variable d\'environnement ' + q(u.from)}`)).join(' ; ')}. Le reste vient du code.` : p.wants.length > 1 ? `Le code demande ${p.wants.length} ressources : ${list(p.wants.map(w => w.file || w.a))}. L'ordre des blocs ne compte pas.` : p.wants.length ? `${p.wants[0].file ? `Le code demande un fichier ${q(p.wants[0].file)}` : `Le code demande ${q(p.wants[0].a)}`}. ${X.L.n < 6 ? 'Il dit ce qui doit exister, pas les étapes pour y arriver.' : 'C\'est le but à atteindre.'}` : 'Ce code ne décrit aucune ressource, seulement des valeurs et des sorties.';
    const c = say(X, t ? t[0] : 'Terraform lit ton code', t ? t[1] : text, 'left');
    typed(c);
    if (f) { open(X, c, f); mark(X, c, new RegExp([...c0.map(x => x.rx.source), ...V.map(([n]) => `^variable\\s+"${n}"`), '^\0'].join('|'))); }
    go(X, c, 'code', 'core', 'le code', 0.4, 0.8, 'warm');
    if (V.some(([, u]) => u.from === 'terraform.tfvars')) c.glow('fi:terraform.tfvars', 0.1, 0.8);
    return c.set('work', 0, 1, 0.8, 1);
  }
  function compare(X, act, p, short) {
    const S = X.state, t = X.said('r'), R = p.refresh, D = p.datas;
    if (R.length || D.length) {
      const bad = R.filter(r => !r.ok), text = t ? t[1] : bad.length ? `L'état annonce ${list(bad.map(r => r.file || r.a))}, mais ${bad[0].gone ? 'ce n\'est plus là' : 'le contenu n\'est plus le même'}. C'est de la dérive : l'objet a changé sans passer par Terraform.` : D.length && !R.length ? `Le bloc \`data\` lit ${q(D[0].file)}, que Terraform ne gère pas. Il s'en sert, sans jamais le modifier.` : `Pour chaque tiroir de l'état, il va voir si l'objet existe encore. ${R.length > 1 ? `Les ${R.length} sont là.` : 'Il est bien là.'}`, calm = X.L.n > 5 && !t && !bad.length && R.length && R.every(r => r.file) ? `${list(R.map(r => r.file))} : ${R.length > 1 ? 'toujours là, avec leur contenu d\'origine' : 'toujours là, avec le même contenu'}.` : text;
      const c = say(X, t ? t[0] : bad.length ? 'La réalité a bougé' : D.length && !R.length ? 'Il consulte la réalité' : 'Il relit l\'état, puis la réalité', calm, 'mid');
      if (R.length) go(X, c, 'state', 'core', 'l\'état', 0.02, 0.3);
      go(X, c, 'core', X.L.real ? 'real' : 'core', R.length ? 'toujours là ?' : 'à lire', 0.32, 0.6, 'warm');
      R.slice(0, 6).forEach((r, i) => { const s = 0.05 + i * 0.05; c.glow(`st:${S.ws}/${r.a}`, s, s + 0.35); if (r.file && !r.gone) c.glow('re:' + r.file, 0.5 + i * 0.03, 0.95); if (!r.ok) { c.set(`miss:st:${S.ws}/${r.a}`, 0, 1, 0.62, 0.75); if (!r.gone) c.set('miss:re:' + r.file, 0, 1, 0.62, 0.75); } });
      D.forEach(d => c.glow('re:' + d.file, 0.4, 0.95));
      if (bad.length) c.cue('deny', 0.65);
      print(X, c, R.length + 2 * D.length, 0.5, 0.9);
    } else if (!short) {
      const c = say(X, t ? t[0] : 'Il regarde l\'état', t ? t[1] : p.destroy ? 'Aucun tiroir : Terraform n\'a rien créé ici.' : X.L.n < 6 ? 'Aucun tiroir : Terraform n\'a encore rien créé ici. Tout ce que le code décrit manque.' : p.wants.length ? 'Il est vide : rien n\'a encore été créé ici.' : 'Il est vide : aucune sortie n\'y est encore rangée.', 'state');
      go(X, c, 'state', 'core', 'l\'état : vide', 0.2, 0.7);
    }
    const u = X.said('p'), c = say(X, u ? u[0] : p.empty ? 'Aucune différence' : 'Il écrit la différence', u ? u[1] : why(X, p), 'board');
    board(X, c, p.destroy ? 'le plan de destruction' : 'le plan', rowsOf(p));
    c.set('work', 0, 1, 0, 0.5);
    p.changes.slice(0, 5).forEach(x => { if (x.act !== 'create') c.glow(`st:${S.ws}/${x.from || x.a}`, 0.2, 0.9); });
    return c;
  }
  const warned = (X, p) => {
    if (!p.warns.length) return;
    const k = p.checks.find(x => !x.ok), t = X.said('w'), c = say(X, t ? t[0] : 'Un avertissement, pas un refus', t ? t[1] : k ? `Le bloc \`check\` ${q(k.name)} n'est pas respecté : « ${k.msg} » Terraform prévient, puis continue.` : 'Avec `-target`, une partie du code est laissée de côté. Terraform le rappelle : ce plan n\'est pas complet.', k ? 'code' : 'core');
    if (k) mark(X, c, new RegExp(`^check\\s+"${k.name}"|condition`));
    c.cue('deny', 0.3);
  };

  const PLAY = {};
  PLAY.plan = (X, act) => {
    const p = act.plan, o = act.opt;
    reading(X, act, p);
    if (p.refreshOnly) {
      const S = X.state;
      const c = say(X, p.lost.length ? 'La réalité a bougé' : 'Rien n\'a bougé', p.lost.length ? `Avec \`-refresh-only\`, une seule question : l'état dit-il encore vrai ? ${list(p.lost)} n'existe plus.` : 'Avec `-refresh-only`, une seule question : l\'état dit-il encore vrai ? Oui, partout.', 'mid');
      go(X, c, 'state', 'core', 'l\'état', 0.02, 0.35); go(X, c, 'core', 'real', 'toujours là ?', 0.4, 0.7, 'warm');
      p.lost.forEach(a => c.set(`miss:st:${S.ws}/${a}`, 0, 1, 0.7, 0.85));
      p.refresh.filter(r => r.ok && r.file).forEach(r => c.glow('re:' + r.file, 0.6, 0.98));
      const d = say(X, 'Il constate, sans réparer', p.lost.length ? 'Ce plan ne propose qu\'une chose : corriger l\'état pour qu\'il dise la vérité. Il ne recrée rien.' : 'Il n\'y a rien à corriger dans l\'état.', 'board');
      board(X, d, 'ce qui a changé dehors', p.lost.length ? p.lost.map(a => ({ t: `- ${a} a disparu`, tone: '-' })) : [{ t: 'aucun écart', tone: 'ok' }]);
      all(X, d);
      return X.done('Un constat', 'Rien n\'est modifié : ni la réalité, ni l\'état.');
    }
    const c = compare(X, act, p);
    all(X, c, 0.2, 0.95);
    warned(X, p);
    if (o.out) {
      const d = say(X, 'Le plan est enregistré', `${q(o.out)} garde exactement ce plan. Plus tard, \`terraform apply ${o.out}\` fera cela et rien d'autre.`, 'left');
      settle(X, d, act.S); go(X, d, 'board', 'fi:' + o.out, 'le plan', 0.05, 0.4); d.glow('fi:' + o.out, 0.5, 1);
    }
    const n = X.said('n');
    if (n) say(X, n[0], n[1], 'board');
    X.done(p.empty ? 'Rien à faire' : p.changes.length ? 'Plan : ' + total(p) : 'Seules les sorties changent', p.empty ? 'Le code et la réalité sont d\'accord.' : `Un plan ne change rien : ni les fichiers, ni l'état. ${o.out ? 'Il attend ton feu vert.' : 'C\'est `apply` qui agit.'}`);
  };

  const pvOf = type => (/^local/.test(type) ? 'local' : /^random/.test(type) ? 'random' : null);
  function making(X, d) {
    const pv = pvOf(d.type), r = d.res || {}, v = r.v || {}, who = pv ? `Le provider ${q(pv)}` : 'Terraform', S = X.state, key = `st:${S.ws}/${d.a}`;
    if (d.k === 'move') { const c = say(X, 'Le tiroir change de nom', `${q(d.from)} devient ${q(d.to)}. ${q(d.file)} n'est ni détruit ni recréé.`, 'state'); c.glow('re:' + d.file, 0.5, 1); settle(X, c, d.S, 0.2, 0.75); return c; }
    if (d.k === 'import') { const c = say(X, 'Un objet adopté', `${q(d.a)} a maintenant son tiroir. L'objet n'a pas bougé.`, 'state'); settle(X, c, d.S, 0.2, 0.75); return c; }
    if (d.k === 'kill') {
      const c = say(X, d.why === 'replace' ? `L'ancien d'abord : ${d.a}` : `Destruction : ${d.a}`, d.file ? `${who} supprime ${q(d.file)}, puis Terraform retire le tiroir.` : 'Rien à supprimer dehors : Terraform retire le tiroir, et la valeur avec.', d.file ? 'mid' : 'state');
      go(X, c, 'core', d.file ? 're:' + d.file : key, 'supprimer', 0.05, 0.4, 'bad'); settle(X, c, d.S, 0.4, 0.85);
      return c;
    }
    if (d.k === 'edit') { const c = say(X, `Modification : ${d.a}`, `La valeur passe à ${q(cut(String(v.input), 24))} sur place. L'identifiant ne change pas, et \`local-exec\` ne se relance pas : il ne s'exécute qu'à la création.`, 'state'); c.glow(key, 0.2, 0.95).cue('pick', 0.4); settle(X, c, d.S, 0.3, 0.8); return c; }
    const T = { local_file: `${who} écrit ${q(d.file)}. L'identifiant du fichier va aussitôt dans l'état.`, local_sensitive_file: `${who} écrit ${q(d.file)}, lisible par toi seulement. Le contenu n'est jamais affiché.`, random_pet: `${who} tire un nom au sort : ${q(v.id)}. Il n'existe nulle part ailleurs que dans l'état.`, random_id: `${who} tire ${nb(v.byte_length, 'octet')} au sort : ${q(v.hex)}. Cette valeur ne vit que dans l'état.`, random_password: `${who} tire ${v.length} caractères au sort. Le mot de passe est gardé dans l'état, en clair.`, terraform_data: 'Rien à créer dehors : Terraform retient juste cette valeur, dans un tiroir.' }[d.type];
    const c = say(X, `Création : ${d.a}`, T, d.file ? 'mid' : 'state');
    go(X, c, 'core', d.file ? 're:' + d.file : key, 'créer', 0.05, 0.4);
    if (pv) c.glow('pv:' + pv, 0, 0.4);
    const ran = d.ran && d.ran[0], only = ran ? k => k !== 're:' + ran.file : null;
    settle(X, c, d.S, 0.35, 0.85, only);
    if (ran) { const e = say(X, 'Puis une commande est lancée', `\`local-exec\` exécute un \`echo\` sur ta machine : il écrit ${q(ran.file)}. Terraform ne suit pas ce fichier : aucun tiroir pour lui.`, 'mid'); go(X, e, 'core', 're:' + ran.file, 'echo …', 0.05, 0.45, 'warm'); settle(X, e, d.S, 0.4, 0.85); print(X, e, 2); }
    return c;
  }
  PLAY.apply = (X, act) => {
    const p = act.plan, D = act.done, saved = act.opt.saved;
    let seen;
    if (saved) {
      const c = typed(say(X, 'Le plan enregistré', `Terraform ouvre ${q(saved)}. Il ne refait pas la comparaison : il exécute ce qui a été relu.`, 'left'));
      c.glow('fi:' + saved, 0.1, 0.9); go(X, c, 'fi:' + saved, 'core', 'le plan', 0.3, 0.8);
      const e = seen = say(X, 'Ce qui va être fait', why(X, p), 'board'); board(X, e, 'le plan relu', rowsOf(p));
    } else {
      reading(X, act, p);
      const c = seen = compare(X, act, p, D.length > 2);
      print(X, c, X.left - D.length * 2 - 3);
    }
    if (p.refreshOnly) { const c = say(X, 'L\'état est corrigé', 'Le tiroir de l\'objet disparu est retiré. Rien n\'est recréé.', 'state'); settle(X, c, act.S); return X.done('État à jour', 'L\'état dit de nouveau la vérité.'); }
    // Le tiroir d'un objet disparu est vidé avant que l'objet soit recréé
    p.lost.forEach(a => { const k = `st:${X.state.ws}/${a}`; seen.set(k, 1, 0, 0.85, 1); X.cur.delete(k); });
    const shown = D.length > 5 ? D.slice(0, 4) : D, rest = D.slice(shown.length);
    shown.forEach(d => {
      const c = making(X, d);
      print(X, c, 2);
      X.state = d.S;
    });
    if (rest.length) { const c = say(X, `Et ${rest.length} de plus`, 'Terraform avance sur plusieurs ressources à la fois quand aucune n\'attend l\'autre.', X.L.real ? 'mid' : 'state'); settle(X, c, act.S, 0.05, 0.85); print(X, c, rest.length * 2); }
    X.state = act.S;
    warned(X, p);
    const out = Object.keys(act.outs), t = X.said('o');
    if (p.empty && !D.length) { const c = say(X, 'Il n\'applique rien', 'Rejouer `apply` ne coûte rien et ne casse rien : sans différence, Terraform ne touche à rien.', 'core'); settle(X, c, act.S); all(X, c); return X.done('Rien à faire', 'Rejouer `apply` ne coûte rien : sans différence, il ne touche à rien.'); }
    const c = say(X, t ? t[0] : act.destroy ? 'Plus rien' : out.length ? 'Les sorties sont rangées' : 'Tout est noté dans l\'état', t ? t[1] : act.destroy ? 'Les objets et leurs tiroirs ont disparu. Le code, lui, est intact : un `apply` recréerait tout.' : out.length ? `${list(out)} : ${out.length > 1 ? 'ces valeurs vont' : 'cette valeur va'} dans l'état. \`terraform output\` saura les relire.`.replace('les relire', out.length > 1 ? 'les relire' : 'la relire') : X.L.n < 6 ? 'C\'est grâce à ces tiroirs que le prochain plan saura ce qui existe déjà.' : `${nb(Sim.cell(Sim.clone(act.S)).res.length, 'tiroir')} dans l'état : le prochain plan partira de là.`, 'state');
    settle(X, c, act.S, 0.05, 0.5); out.forEach(n => c.glow(`ou:${act.S.ws}/${n}`, 0.45, 1));
    all(X, c);
    X.done(act.destroy ? 'Tout est détruit' : 'C\'est appliqué', `${nb(p.sum.add, 'ressource créée', 'ressources créées')}, ${p.sum.change} modifiée${p.sum.change > 1 ? 's' : ''}, ${p.sum.kill} détruite${p.sum.kill > 1 ? 's' : ''}. L'état a été mis à jour en même temps.`);
  };

  PLAY.init = (X, act) => {
    const bs = Object.keys(X.files).filter(f => /^[^/]+\.tf$/.test(f)), prov = bs.find(f => /required_providers/.test(X.files[f])) || (act.move && bs.find(f => /backend "/.test(X.files[f]))) || bs[0];
    const c = typed(say(X, 'De quoi a-t-il besoin ?', act.move ? 'Le code demande maintenant de ranger l\'état ailleurs. Terraform compare avec l\'endroit actuel.' : act.mods && act.mods.length ? 'Le code appelle des modules, et ces modules utilisent un provider. Il faut les deux avant de travailler.' : 'Terraform seul ne sait créer aucune ressource : il cherche dans le code quels providers il lui faut.', 'left'));
    open(X, c, prov); mark(X, c, act.move ? /backend|path\s*=/ : act.mods && act.mods.length ? /^module|source\s*=/ : /source|version|^resource/); go(X, c, 'code', 'core', 'besoins', 0.35, 0.8, 'warm');
    if (act.move) {
      const d = say(X, 'L\'état déménage', `Il passe de ${q(act.move.from)} à ${q(act.move.to)}. Les tiroirs sont les mêmes : seule leur adresse change.`, 'state');
      settle(X, d, act.S, 0.3, 0.7); d.glow('ws:' + act.S.ws, 0.1, 0.95).cue('drop', 0.3); all(X, d);
      return X.done('Le nouvel emplacement est actif', 'L\'ancien fichier n\'est plus utilisé : le prochain plan lira le nouveau.');
    }
    if (act.mods && act.mods.length) { const d = say(X, 'Les modules', `${list(act.mods.map(m => m.n))} : le même dossier, appelé ${act.mods.length > 1 ? act.mods.length + ' fois' : 'une fois'}. Terraform note où les trouver.`, 'code'); act.mods.forEach(m => d.glow('fi:' + m.src.replace(/^\.\//, '') + '/main.tf', 0.1, 0.95)); mark(X, d, /^module/); print(X, d, 4); }
    if (!act.got.length) { const d = say(X, 'Rien à télécharger', 'Les providers sont déjà là, dans la version notée par le fichier de verrou.', 'core'); X.G.pvs.forEach(p => d.glow('pv:' + p, 0.1, 0.95)); settle(X, d, act.S); all(X, d); return X.done('Prêt', 'Relancer `init` ne casse rien : on peut le faire à tout moment.'); }
    act.got.forEach(g => {
      const d = say(X, `Le provider ${g.p}`, `${g.c ? `La contrainte est ${q(g.c.replace(/\s+/g, ' '))}. La version la plus récente qui convient est ${q(g.v)}` : `Aucune version imposée : il prend la dernière, ${q(g.v)}`}. Terraform vérifie sa signature, puis l'installe.`, 'reg');
      d.set('pv:' + g.p, 0, 1, 0.1, 0.2).set('get:' + g.p, 0, 1, 0.25, 0.8).cue('send', 0.25).cue('plug', 0.8); X.cur.set('pv:' + g.p, {}); d.glow('reg', 0, 0.4); print(X, d, 4);
    });
    const d = say(X, 'Les versions sont verrouillées', '`.terraform.lock.hcl` retient la version exacte et ses empreintes. Commité dans Git, il donne les mêmes providers à toute l\'équipe.', 'left');
    settle(X, d, act.S, 0.15, 0.6); d.glow('fi:.terraform.lock.hcl', 0.3, 1); all(X, d);
    X.done('Le dossier est prêt', 'Aucune ressource n\'a été créée : `init` installe seulement les outils.');
  };

  PLAY.error = (X, act) => {
    const c = typed(say(X, 'Terraform lit ton code', act.variable && act.value !== undefined ? `${q('var.' + act.variable)} reçoit ${q(H.show(act.value))}.` : act.cmd === 'destroy' ? 'Il part de l\'état pour tout détruire, et relit le code pour y trouver les protections.' : 'Avant d\'agir, il vérifie que tout se tient.', 'left'));
    if (act.file && X.files[act.file]) { open(X, c, act.file); mark(X, c, [act.row]); }
    go(X, c, 'code', 'core', 'le code', 0.35, 0.8, 'warm');
    if ((act.refresh || []).length) { const r = say(X, 'Il relit l\'état', `${nb(act.refresh.length, 'tiroir')} : ${list(act.refresh.map(x => x.a))}.`, 'state'); act.refresh.forEach(x => r.glow(`st:${X.state.ws}/${x.a}`, 0.1, 0.9)); go(X, r, 'state', 'core', 'l\'état', 0.3, 0.8); }
    const B = {
      validation: ['La règle dit non', `Le bloc \`validation\` teste la valeur avant tout le reste. Réponse : « ${act.msg} »`, 'code', /condition|error_message|^\s+validation/],
      type: ['Ce n\'est pas le bon type', `La variable attend un ${(/type\s*=\s*(\w+)/.exec(((X.files[act.file] || '').split(`variable "${act.variable}"`)[1]) || '') || [])[1] === 'number' ? 'nombre' : 'autre type'}, et ${q(H.show(act.value))} ne peut pas en devenir un.`, 'code', /^\s+type\s*=/],
      absente: ['Il manque une valeur', `${q('var.' + act.variable)} n'a ni valeur par défaut, ni valeur donnée. ${act.ask ? 'Terraform la demande au clavier ; sans réponse, il s\'arrête.' : 'Avec `-input=false`, Terraform ne pose pas la question : il s\'arrête.'}`, 'code', /^variable/],
      precondition: ['La condition n\'est pas remplie', `La \`precondition\` de ${q(act.a)} est fausse : « ${act.msg} » La ressource ne sera pas créée.`, 'code', /condition|error_message/],
      prevent: ['La protection bloque tout', `${q(act.a)} porte \`prevent_destroy = true\`. Terraform refuse le plan entier : même les autres ressources sont épargnées.`, 'code', /prevent_destroy/],
      init: ['Il manque un provider', `Le code a besoin de ${list(act.miss || [])}, qui n'est pas installé. \`terraform init\` d'abord.`, 'core', null],
      module: ['Le module n\'est pas installé', 'Un nouveau bloc `module` demande un `terraform init`.', 'code', /^module/],
      backend: ['L\'emplacement de l\'état a changé', 'Le code indique un autre endroit que celui utilisé jusqu\'ici. `terraform init` doit d\'abord faire le déménagement.', 'state', null],
      stale: ['Ce plan est périmé', 'L\'état a changé depuis l\'enregistrement du plan. Terraform refuse d\'appliquer un plan qui ne correspond plus.', 'state', null],
      verrou: ['Le verrou tient bon', `Le fichier de verrou garde ${q(act.provider)} en ${q(act.held)}, et la contrainte ${q(act.constraint)} n'en veut pas. Il faudrait \`terraform init -upgrade\`.`, 'core', /version\s*=/],
      version: ['Aucune version ne convient', `La contrainte sur ${q(act.provider)} ne correspond à aucune version disponible.`, 'reg', null],
      import: ['Déjà géré', `${q(act.a)} a déjà un tiroir : un objet ne s'importe qu'une fois.`, 'state', null]
    }[act.why] || (act.missing ? ['Ce nom n\'existe pas', `Le code utilise ${q(act.missing)}, qui n'est défini nulle part. Souvent, c'est une faute de frappe.`, 'code', [act.row]] : act.data ? ['Rien à lire', `Le bloc \`data\` cherche ${q(act.lost)}, qui n'existe pas. Une source de données ne crée jamais rien.`, 'mid', null] : ['Terraform refuse', 'Le code contient une erreur. Le message donne le fichier et la ligne.', 'code', [act.row]]);
    const d = say(X, B[0], B[1], B[2]);
    if (B[3] && act.file && X.files[act.file]) mark(X, d, B[3]);
    d.cue('deny', 0.3); if (act.why === 'prevent') d.glow(`st:${X.state.ws}/${act.a}`, 0.2, 0.95);
    all(X, d);
    const e = say(X, 'Rien n\'a été touché', 'L\'erreur arrive avant la première action : l\'état et la réalité sont restés tels quels.', 'mid'); e.glow('core', 0.1, 0.9);
    X.done(B[0], `${B[1].split(/(?<=[.?](?: »)?) (?!»)/)[0]} Rien n'a été modifié.`);
  };

  // --- Les commandes qui consultent ---
  PLAY.version = (X, act) => {
    const c = typed(say(X, 'Quelle version ?', `Terraform ${q(Sim.VERSION)} répond lui-même, sans lire ton code. Un même projet peut exiger une version minimale.`, 'core')); go(X, c, 'cli', 'core', 'version', 0.05, 0.45, 'warm'); c.glow('core', 0.4, 1);
    const d = say(X, 'Un seul programme', act.S.got && Object.keys(act.S.got).length ? 'Il liste aussi les providers installés pour ce projet.' : 'Terraform est un unique exécutable. Le savoir-faire (fichiers, AWS, DNS…) vient des providers, installés plus tard par `init`.', 'core'); all(X, d); X.done('Terraform est installé', 'C\'est le moteur. Les providers viendront avec `init`.');
  };
  PLAY.validate = X => {
    const F = Object.keys(X.files).filter(f => /^[^/]+\.tf$/.test(f)), m = F.find(f => /\$\{|=\s*(var|local|data)\.|\w+\.\w+\.\w+/.test(X.files[f])) || F[0];
    const c = typed(say(X, 'Le code se tient-il ?', 'Terraform vérifie les blocs, les noms d\'arguments et chaque référence. Il ne regarde ni l\'état ni la réalité.', 'code')); open(X, c, m); mark(X, c, /\$\{[a-z]|=\s*(var|local|data)\.|=\s*local_file\./); go(X, c, 'code', 'core', 'à vérifier', 0.4, 0.85, 'warm');
    const d = say(X, 'Tout ce qui est cité existe', F.length > 1 ? `Les ${F.length} fichiers \`.tf\` du dossier sont lus comme un seul : une variable de \`variables.tf\` sert dans \`main.tf\`.` : 'Une faute de frappe dans un nom serait signalée ici, avec sa ligne.', 'core'); F.forEach(f => d.glow('fi:' + f, 0.1, 0.9)); d.cue('ready', 0.5); all(X, d);
    X.done('Configuration valide', 'Valide ne veut pas dire correct : seul un plan montre l\'effet réel.');
  };
  PLAY.fmt = (X, act) => {
    const c = typed(say(X, act.check ? 'La mise en forme est-elle respectée ?' : 'Une seule façon d\'écrire', act.check ? `Avec \`-check\`, Terraform regarde ${nb(act.list.length, 'fichier')} sans rien réécrire.` : 'Terraform réécrit les fichiers du dossier avec des espaces et des alignements toujours identiques.', 'code')); act.list.forEach(f => c.glow('fi:' + f, 0.1, 0.9)); go(X, c, 'code', 'core', 'mise en forme', 0.3, 0.8, 'warm');
    if (act.bad.length && !act.check) { const d = say(X, 'Réaligné', `${list(act.bad)} : seuls les espaces changent, jamais le sens.`, 'code'); edit(X, d, act.bad[0], act.S.files[act.bad[0]]); settle(X, d, act.S); all(X, d); return X.done('Code remis en forme', 'Terraform affiche le nom des fichiers qu\'il a réécrits.'); }
    const d = say(X, act.bad.length ? 'Un fichier n\'est pas au format' : 'Déjà propre', act.bad.length ? `${list(act.bad)} serait réécrit. Le code de retour n'est pas 0 : dans une CI, l'étape échoue.` : act.check ? 'Rien à redire : le code de retour vaut `0`. Dans une CI, l\'étape passe.' : 'Aucun fichier à réécrire, donc aucun nom affiché : pas de nouvelle, bonne nouvelle.', 'core'); d.cue(act.bad.length ? 'deny' : 'ready', 0.4); all(X, d);
    X.done(act.bad.length ? 'À remettre en forme' : 'Rien à changer', act.bad.length ? 'Lance `terraform fmt` sans `-check` pour corriger.' : 'Le code suit déjà le style officiel.');
  };
  PLAY.providers = (X, act) => {
    const c = typed(say(X, 'Qui a besoin de quoi ?', 'Terraform relit le code et liste les providers demandés, avec leurs contraintes de version.', 'code')); mark(X, c, /source|version/); go(X, c, 'code', 'core', 'besoins', 0.4, 0.85, 'warm');
    const d = say(X, nb(act.list.length, 'provider'), `${list(act.list)}. Pratique quand un module en réclame un que tu n'avais pas prévu.`, 'core'); act.list.forEach((p, i) => d.glow('pv:' + p, 0.1 + i * 0.1, 0.95)); all(X, d); X.done('La liste des providers', 'Elle vient du code, pas de ce qui est installé.');
  };
  PLAY.state = (X, act) => {
    const S = X.state, T = Sim.cell(Sim.clone(S)), a = act.a[0], key = `st:${S.ws}/${a}`;
    if (act.sub === 'list') {
      const c = typed(say(X, 'Que connaît l\'état ?', T.res.length ? `${nb(T.res.length, 'tiroir')} : ${nb(T.res.length, 'ressource gérée', 'ressources gérées')} par Terraform. Il ne relit ici ni le code, ni la réalité.` : 'Aucun tiroir : Terraform ne gère rien pour l\'instant.', 'state')); T.res.slice(0, 8).forEach((r, i) => c.glow(`st:${S.ws}/${r.a}`, 0.15 + i * 0.07, 0.95));
      const each = T.res.find(r => typeof r.key === 'string'), num = T.res.find(r => typeof r.key === 'number'), mod = T.res.find(r => r.mod), t = X.said('p');
      const d = say(X, t ? t[0] : 'Des adresses', t ? t[1] : mod ? `${q(mod.a)} : le nom du module fait partie de l'adresse. Deux appels du même module donnent deux tiroirs distincts.` : each ? `${q(each.a)}${num ? ` a une clé, ${q(num.a)} un numéro` : ''}. Chaque exemplaire a son propre tiroir.` : 'Chaque ligne est l\'adresse d\'une ressource : son type, puis le nom que tu lui as donné.', 'cli'); go(X, d, 'state', 'cli', 'les adresses', 0.05, 0.5); all(X, d);
      return X.done(T.res.length ? nb(T.res.length, 'ressource suivie', 'ressources suivies') : 'État vide', 'Ce qui n\'est pas dans cette liste, Terraform ne le touchera jamais.');
    }
    if (act.bad) { const c = typed(say(X, 'Aucun tiroir à ce nom', `${q(a)} n'est pas dans l'état.`, 'state')); c.cue('deny', 0.4); const d = say(X, 'Vérifie l\'adresse', '`terraform state list` donne les adresses exactes.', 'cli'); all(X, d); return X.done('Adresse inconnue', '`terraform state list` donne les adresses exactes.'); }
    if (act.sub === 'show') {
      const r = T.res.find(x => x.a === a), c = typed(say(X, 'Terraform ouvre ce tiroir', `Il contient tout ce qui est connu de ${q(a)} : ce que tu as écrit, et ce qui a été calculé.`, 'state')); c.glow(key, 0.1, 0.95).set('pull:' + key, 0, 1, 0.3, 0.7).cue('pick', 0.4);
      const d = say(X, r.hot && r.hot.includes('input') ? 'Une fuite discrète' : 'Son identifiant', r.v.filename ? 'Pour un fichier local, l\'`id` est l\'empreinte de son contenu. C\'est elle que Terraform compare au prochain passage.' : r.hot && r.hot.includes('input') ? '`input` est masqué, mais `output` en garde une copie lisible. Masquer une valeur à l\'écran ne la protège pas.' : 'L\'`id` est ce qui relie ce tiroir à l\'objet réel.', 'board'); d.set('pull:' + key, 1, 1, 0, 1); board(X, d, a, Object.entries(r.v).filter(([, v]) => v !== null).map(([k, v]) => ({ t: `${k} = ${(Sim.TYPES[r.type].hide || []).concat(r.hot || []).includes(k) ? '(masqué)' : cut(H.show(typeof v === 'string' ? v.replace(/\n$/, '') : v), 30)}`, tone: k === 'id' ? 'key' : '' }))); all(X, d);
      return X.done('Un tiroir ouvert', 'L\'objet réel n\'a pas été relu : c\'est ce que l\'état croit savoir.');
    }
    if (act.sub === 'rm') {
      const f = (T.res.find(x => x.a === a) || { v: {} }).v.filename, c = typed(say(X, 'Un tiroir à oublier', `Terraform cherche ${q(a)} dans l'état.`, 'state')); c.glow(key, 0.2, 0.95);
      const d = say(X, 'Le tiroir part, l\'objet reste', `${f ? q(f) + ' existe toujours' : 'L\'objet existe toujours'}, mais Terraform ne sait plus qu'il lui appartient.`, 'mid'); settle(X, d, act.S, 0.1, 0.5); if (f) d.glow('re:' + f, 0.45, 1); all(X, d); X.state = act.S;
      return X.done('Oublié, pas détruit', 'Comme le code le décrit encore, le prochain plan voudra le créer de nouveau.');
    }
    if (act.sub === 'mv') { const c = typed(say(X, 'Le tiroir change d\'étiquette', `${q(a)} devient ${q(act.a[1])} dans l'état, tout de suite et sans plan.`, 'state')); settle(X, c, act.S, 0.3, 0.8); const d = say(X, 'Sans trace dans le code', 'Personne ne verra ce renommage en relisant le dépôt. Un bloc `moved` ferait la même chose, au grand jour.', 'code'); all(X, d); return X.done('Renommé dans l\'état', 'L\'objet réel n\'a pas bougé.'); }
    const c = typed(say(X, 'L\'état entier', 'Terraform envoie tout le contenu de l\'armoire sur la sortie, en JSON. Redirigé vers un fichier, cela fait une sauvegarde.', 'state')); go(X, c, 'state', 'cli', 'JSON', 0.3, 0.9); const d = say(X, 'Attention au contenu', 'Les valeurs sensibles y sont en clair.', 'cli'); all(X, d); X.done('L\'état, en JSON', 'À garder à l\'abri : les secrets y sont lisibles.');
  };
  PLAY.show = (X, act) => {
    if (act.file) {
      const c = typed(say(X, 'Il rouvre le plan', `${q(act.file)} est un fichier binaire : seul Terraform sait le lire.${act.json ? ' Avec `-json`, il le rend exploitable par un autre programme.' : ''}`, 'left')); c.glow('fi:' + act.file, 0.1, 0.95); go(X, c, 'fi:' + act.file, 'core', 'le plan', 0.3, 0.85);
      const d = say(X, 'Le même plan, mot pour mot', act.json ? 'Chaque changement devient un objet, avec son adresse et ses actions.' : 'C\'est ce texte qu\'on relit, ou qu\'on affiche dans une demande de fusion, avant de l\'appliquer.', 'board'); board(X, d, act.json ? 'le plan, en JSON' : 'le plan relu', rowsOf(act.plan)); all(X, d);
      return X.done('Rien n\'a changé', 'Relire un plan ne l\'applique pas.');
    }
    const T = Sim.cell(Sim.clone(X.state)), c = typed(say(X, 'Tous les tiroirs', T.res.length ? `Terraform ouvre ${T.res.length > 1 ? `les ${T.res.length} tiroirs` : 'le seul tiroir'} de l'état${act.json ? ' et écrit tout en JSON' : ', en texte lisible'}.` : 'L\'armoire est vide.', 'state')); T.res.slice(0, 6).forEach((r, i) => c.glow(`st:${X.state.ws}/${r.a}`, 0.1 + i * 0.08, 0.95));
    const d = say(X, act.json ? 'Pour un programme' : 'Pour toi', act.json ? 'Ce JSON est fait pour être filtré, par exemple avec `jq`. Les secrets y sont en clair.' : 'C\'est l\'état mis en forme. Les valeurs sensibles y sont masquées, mais le fichier, lui, les contient.', 'cli'); go(X, d, 'state', 'cli', act.json ? 'JSON' : 'texte', 0.05, 0.5); all(X, d); X.done('L\'état, relu', 'Aucune ressource n\'a été touchée.');
  };
  PLAY.output = (X, act) => {
    const n = act.n, S = X.state, keys = n ? [n] : Object.keys(act.outs), c = typed(say(X, 'Les sorties sont dans l\'état', n ? `Terraform ouvre le tiroir de la sortie ${q(n)}. Il ne relit ni le code, ni la réalité.` : `${list(keys)} : calculées par le dernier \`apply\`, elles attendent dans l'état.`, 'state')); keys.forEach((k, i) => c.glow(`ou:${S.ws}/${k}`, 0.15 + i * 0.1, 0.95));
    const o = n && act.outs[n], hot = n ? o.hot : keys.some(k => act.outs[k].hot), t = X.said('p');
    const d = say(X, t ? t[0] : act.raw ? 'La valeur nue' : act.json ? 'En JSON' : 'Affichées', t ? t[1] : act.raw ? `Sans guillemets ni retour à la ligne : prête pour un script.${hot ? ' Demandée ainsi, même une valeur sensible sort en clair.' : ''}` : act.json ? `Les guillemets et les types sont gardés : c'est fait pour un programme.${hot ? ' Les valeurs sensibles sont en clair.' : ''}` : hot ? '`sensitive = true` masque la valeur à l\'écran. Dans l\'état, elle reste lisible.' : 'La valeur est écrite comme dans le code.', 'cli');
    go(X, d, `ou:${S.ws}/${keys[0]}`, 'cli', hot && !act.raw && !act.json ? '<sensitive>' : 'valeur', 0.05, 0.5, hot ? 'warm' : 'ok'); all(X, d);
    X.done(n ? `Sortie ${n}` : 'Les sorties du projet', act.raw ? 'Une valeur brute se glisse directement dans une autre commande.' : 'C\'est ainsi qu\'un projet transmet ses résultats à un autre outil.');
  };
  PLAY.graph = (X, act) => {
    const c = typed(say(X, 'Qui a besoin de qui ?', 'Chaque référence dans le code est un lien. Terraform les suit tous pour en faire un graphe.', 'code')); mark(X, c, /\$\{|depends_on/); go(X, c, 'code', 'core', 'les liens', 0.35, 0.85, 'warm');
    const file = a => (Sim.cell(Sim.clone(X.state)).res.find(r => r.a === a) || { v: {} }).v.filename; X.F.links = act.links.map(([a, b]) => [file(a), file(b)]).filter(p => p[0] && p[1]);
    const d = say(X, 'Le graphe', act.links.length ? 'La flèche se lit « a besoin de ». Ce qui est pointé est créé en premier, et détruit en dernier.' : 'Aucun lien : tout peut être créé en même temps.', 'mid'); board(X, d, 'a besoin de', act.links.length ? act.links.map(([a, b]) => ({ t: `${a} → ${b}` })) : [{ t: 'aucune dépendance', tone: 'dim' }]); d.set('links', 0, 1, 0.3, 0.6); all(X, d);
    const e = say(X, 'L\'ordre en découle', 'Ce n\'est pas l\'ordre du fichier qui compte. Deux ressources sans lien sont traitées en parallèle.', 'mid'); e.set('links', 1, 1, 0, 1);
    X.done('Les dépendances', 'Terraform les déduit des références : tu n\'as pas à écrire l\'ordre.');
  };
  PLAY.ws = (X, act) => {
    const S = X.state;
    if (act.bad) { const c = typed(say(X, act.sub === 'new' ? 'Ce workspace existe déjà' : 'Ce workspace n\'existe pas', `${q(act.to)} : ${act.sub === 'new' ? 'il a déjà son armoire. Pour y aller, `terraform workspace select`.' : 'aucune armoire à ce nom. Pour la créer, `terraform workspace new`.'}`, 'state')); c.cue('deny', 0.4); const d = say(X, 'Rien ne change', `Tu restes dans ${q(S.ws)}.`, 'state'); d.glow('ws:' + S.ws, 0.1, 0.95); all(X, d); return X.done('Refusé', `Tu restes dans ${q(S.ws)}.`); }
    if (act.sub === 'list' || act.sub === 'show') { const L = Object.keys(S.tf), c = typed(say(X, act.sub === 'show' ? 'Où suis-je ?' : 'Quels états pour ce code ?', act.sub === 'show' ? `Terraform travaille dans ${q(S.ws)} : c'est cette armoire que \`plan\` et \`apply\` utilisent.` : L.length > 1 ? `${L.length} armoires, un seul code : ${list(L, 4)}. L'étoile marque celle en service.` : 'Une seule armoire pour l\'instant : `default`. Elle existe toujours, sans rien demander.', 'state')); L.forEach((w, i) => { if (act.sub === 'list' || w === S.ws) c.glow('ws:' + w, 0.15 + i * 0.1, 0.95); }); if (X.F.chapters.length < 2) { const d = say(X, act.sub === 'show' ? 'Un réflexe utile' : 'Un état par workspace', act.sub === 'show' ? 'Le vérifier avant un `apply` évite de modifier le mauvais environnement.' : 'Chaque workspace a son armoire. Ce que l\'une connaît, les autres l\'ignorent.', 'cli'); go(X, d, 'state', 'cli', act.sub === 'show' ? S.ws : 'les noms', 0.05, 0.5); all(X, d); } else all(X, c); return X.done(act.sub === 'show' ? `Tu es dans ${S.ws}` : nb(L.length, 'workspace'), 'Un workspace, c\'est un état de plus pour le même code.'); }
    if (act.sub === 'delete') { const c = typed(say(X, 'L\'armoire est retirée', `${q(act.to)} était vide : Terraform accepte de la supprimer.`, 'state')); settle(X, c, act.S); const d = say(X, 'Rien d\'autre ne bouge', 'Avec des ressources dedans, il aurait refusé.', 'state'); all(X, d); X.state = act.S; return X.done('Workspace supprimé', 'Les autres états sont intacts.'); }
    const c = typed(say(X, act.sub === 'new' ? 'Une armoire de plus' : 'On change d\'armoire', act.sub === 'new' ? `${q(act.to)} a son propre état, vide. Le code, lui, reste le même.` : `Les prochaines commandes liront ${q(act.to)}. Rien n'est créé ni détruit.`, 'state')); settle(X, c, act.S, 0.25, 0.75); c.glow('ws:' + act.to, 0.6, 1); X.state = act.S;
    const d = say(X, `Tu es dans ${act.to}`, act.sub === 'new' ? 'Ce que Terraform a créé ailleurs n\'existe pas pour lui ici : un plan proposerait de tout créer.' : '`terraform.workspace` prend cette valeur dans le code : les noms de fichiers en dépendent.', 'left'); open(X, d, 'main.tf'); mark(X, d, /terraform\.workspace/); if (act.piped === false) print(X, d, 5);
    X.done(`Workspace ${act.to}`, act.sub === 'new' ? 'Un nouvel état, vide, pour le même code.' : 'Le même code, avec un autre état.');
  };
  PLAY.import = (X, act) => {
    const c = typed(say(X, 'Un objet créé sans Terraform', `${q(act.id)} existe déjà, mais aucun tiroir n'en parle.`, 'real')); c.glow('re:' + act.id, 0.15, 0.95);
    const d = say(X, 'À quel bloc le rattacher ?', `Tu donnes l'adresse, ${q(act.a)}, et l'identifiant réel. Le bloc doit déjà être écrit dans le code.`, 'code'); const s = source(X, act.a); if (s) { open(X, d, s.f); mark(X, d, s.rx); } go(X, d, 'code', 'core', act.a, 0.3, 0.8, 'warm');
    const e = say(X, 'Terraform l\'adopte', 'Il lit l\'objet, puis range ce qu\'il a appris dans un nouveau tiroir. L\'objet n\'a pas été touché.', 'mid'); go(X, e, 're:' + act.id, 'core', act.id, 0.02, 0.35); go(X, e, 'core', `st:${act.S.ws}/${act.a}`, 'nouveau tiroir', 0.38, 0.65); settle(X, e, act.S, 0.6, 0.9); all(X, e); X.state = act.S;
    X.done('Importé', 'L\'objet est géré désormais. Lance un plan : il doit annoncer « aucun changement ».');
  };
  PLAY.console = (X, act) => {
    // Les lignes du code que l'expression utilise, de proche en proche
    const rows = new Set(), text = X.files['main.tf'] || '', L = text.split('\n'), seen = new Set(), follow = src => { [...src.matchAll(/\b(local|var)\.(\w+)/g)].forEach(([m, k, n]) => { if (seen.has(m)) return; seen.add(m); L.forEach((l, i) => { if (k === 'local' ? new RegExp(`^  ${n}\\s*=`).test(l) : new RegExp(`^variable\\s+"${n}"`).test(l)) { rows.add(i); if (k === 'local') { follow(l); if (/\{\s*$/.test(l)) for (let j = i + 1; L[j] && L[j][2] === ' '; j++) rows.add(j); } else { const d = L.findIndex((x, j) => j > i && /default/.test(x)); if (d > 0) rows.add(d); } } }); }); };
    follow(act.src);
    const c = typed(say(X, rows.size ? 'Il va chercher les valeurs' : 'Un calcul, rien d\'autre', rows.size ? `L'expression a besoin de ${list([...seen].slice(0, 3))}. \`terraform console\` lit ton code pour les connaître.` : 'Cette expression n\'utilise que des valeurs écrites sur place. La console sert de brouillon : elle ne crée rien.', 'left')); open(X, c, 'main.tf'); if (rows.size) mark(X, c, [...rows]); go(X, c, rows.size ? 'code' : 'cli', 'core', rows.size ? 'valeurs' : 'expression', 0.4, 0.85, 'warm');
    const val = Sim.flat(act.value), short = v => cut(Sim.flat(v), 30), R = [{ t: '> ' + act.src, tone: 'key' }];
    act.trace.forEach(t => {
      if (t.k === 'for') t.rows.forEach(r => R.push({ t: `  ${short(r.from)}  ${r.keep ? '→  ' + (Array.isArray(r.to) ? r.to.map(short).join(' => ') : short(r.to)) : 'écarté'}`, tone: r.keep ? '' : 'dim' }));
      else if (t.k === 'op') R.push({ t: `  ${short(t.a)} ${t.n} ${short(t.b)}  →  ${short(t.r)}` });
      else if (t.k === 'if') R.push({ t: `  condition ${t.c ? 'vraie : la 1re valeur' : 'fausse : la 2e valeur'}` });
      else if (t.n === 'try') t.args.forEach((x, i) => R.push({ t: `  essai ${i + 1} : ${x === 'ok' ? 'réussi' : x === 'erreur' ? 'erreur, au suivant' : 'inutile'}`, tone: x === 'ok' ? 'ok' : 'dim' }));
      else { t.args.forEach(x => R.push({ t: `  ${short(x)}`, tone: 'dim' })); R.push({ t: `  ${t.n}(…)  →  ${cut(t.shown, 32)}` }); }
    });
    R.push({ t: `= ${cut(val, 44)}`, tone: 'ok' });
    const last = act.trace[act.trace.length - 1], u = X.said('p');
    const name = last ? last.k === 'call' ? last.n : last.k : 'ref';
    const FNS = { join: 'colle les éléments d\'une liste avec un séparateur', upper: 'met le texte en majuscules', merge: 'réunit des maps ; pour une clé en double, la dernière map gagne', length: 'compte les éléments', lookup: 'cherche une clé, avec une valeur de secours', distinct: 'retire les doublons en gardant l\'ordre', contains: 'répond par vrai ou faux', zipmap: 'associe une liste de clés à une liste de valeurs', flatten: 'aplatit des listes imbriquées', format: 'remplit un modèle : `%s` pour un texte, `%03d` pour un nombre sur trois chiffres', try: 'essaie chaque expression et garde la première qui réussit', coalesce: 'rend la première valeur qui n\'est pas vide', sort: 'trie', toset: 'retire l\'ordre et les doublons', keys: 'liste les clés', values: 'liste les valeurs', lower: 'met le texte en minuscules', split: 'coupe un texte en liste', max: 'garde le plus grand nombre', min: 'garde le plus petit nombre' };
    const d = say(X, u ? u[0] : 'Le calcul, pas à pas', u ? u[1] : FNS[name] ? `${q(name)} ${FNS[name]}.${act.trace.length > 1 ? ' Terraform calcule d\'abord ce qui est à l\'intérieur.' : ''}` : name === 'for' ? `L'expression \`for\` prend les éléments un par un${last.rows.some(r => !r.keep) ? ' et ne garde que ceux qui passent le `if`' : ' et construit une nouvelle collection'}. Le code d'origine ne change pas.` : name === 'if' ? 'Une question, deux valeurs possibles : Terraform calcule la condition, puis garde un seul côté.' : name === 'op' ? 'Terraform calcule les deux côtés, puis l\'opération.' : 'Terraform remplace chaque référence par sa valeur, et rend le résultat.', 'board');
    board(X, d, 'terraform console', R); go(X, d, 'core', 'board', 'calcul', 0, 0.12); const e = say(X, 'Le résultat', `${q(cut(val, 60))}. Rien n'a été créé : tu peux essayer autant d'expressions que tu veux.`, 'board'); point(X, e, X.F.boards[X.bn].rows.length - 1); all(X, e);
    X.done('Calculé, sans rien créer', '`terraform console` est le bon endroit pour essayer une expression avant de l\'écrire dans le code.');
  };
  PLAY.test = (X, act) => {
    const F = act.files[0], f = Object.keys(X.files).find(x => /tftest/.test(x)), c = typed(say(X, 'Terraform lit les tests', `${q(f)} contient ${nb(F.runs.length, 'scénario')}. Chacun part d'un état vide, sans toucher au tien.`, 'left')); open(X, c, f); mark(X, c, /^run/); go(X, c, 'code', 'core', 'les tests', 0.4, 0.85, 'warm');
    const R = F.runs.flatMap(r => [{ t: `${r.ok ? 'réussi' : 'échoué'}  ${r.n}`, tone: r.ok ? 'ok' : 'bad' }, ...(r.got !== undefined && !r.ok ? [{ t: `    obtenu ${JSON.stringify(r.got)}, attendu ${JSON.stringify(r.exp)}`, tone: 'dim' }] : [])]);
    R.push({ t: `${act.pass} réussi${act.pass > 1 ? 's' : ''}, ${act.fail} échoué${act.fail > 1 ? 's' : ''}`, tone: 'key' });
    F.runs.forEach((r, i) => {
      const d = say(X, q(r.n), r.want ? r.ok ? `Avec \`taille = ${Object.values(r.vars)[0]}\`, la \`precondition\` doit refuser. Elle refuse : le test est réussi, car il attendait cet échec.` : 'Un refus était attendu, et tout est passé : le test échoue.' : r.ok ? 'Un plan est calculé, puis l\'`assert` compare la sortie à la valeur attendue. Elles sont égales.' : `« ${r.msg} » La sortie vaut ${q(JSON.stringify(r.got))}, le test attendait ${q(JSON.stringify(r.exp))}.`, 'board');
      if (!i) board(X, d, 'terraform test', R); const k = R.findIndex(x => x.t.endsWith('  ' + r.n)); point(X, d, k, i ? 0.1 : 0.5); d.cue(r.ok ? 'ready' : 'deny', 0.6); print(X, d, r.ok ? 1 : 12);
    });
    const e = say(X, act.fail ? 'Un test a échoué' : 'Tout passe', act.fail ? 'La commande rend un code d\'erreur : dans une CI, la demande de fusion serait bloquée avant tout `apply`.' : 'Avec `command = plan`, aucun fichier n\'a été créé : les tests n\'ont fait que calculer.', 'core'); all(X, e);
    X.done(act.fail ? 'La régression est repérée' : nb(act.pass, 'test réussi', 'tests réussis'), act.fail ? 'Soit la valeur par défaut est fausse, soit le test est à mettre à jour.' : 'Ces scénarios se rejouent à chaque modification du code.');
  };

  // --- Les commandes du système ---
  const isCode = (X, f) => f in X.files;
  PLAY.cat = (X, act) => {
    const f = act.f;
    if (act.bad) { const c = typed(say(X, 'Aucun fichier à ce nom', `${q(act.bad)} n'existe pas ici.`, 'real')); c.cue('deny', 0.4); const d = say(X, 'Rien à lire', '`ls` montre ce qui existe.', 'cli'); all(X, d); return X.done('Fichier absent', `${q(act.bad)} n'existe pas ici.`); }
    if (isCode(X, f)) {
      const T = !X.ctx.free && TOURS[X.key];
      if (T) { tour(X, T, true); return; }
      const c = typed(say(X, `${f} s'ouvre`, /lock/.test(f) ? 'Un fichier écrit par `init`, à ne pas modifier à la main.' : 'Le code du projet, tel que Terraform le lira.', 'code')); open(X, c, f); mark(X, c, /^\S.*\{$/); go(X, c, 'code', 'cli', f, 0.4, 0.9);
      const d = say(X, 'Du texte, rien de plus', 'Le lire ne crée rien : c\'est `apply` qui agit.', 'code'); all(X, d); return X.done(f, 'Le lire ne change rien.');
    }
    const r = X.state.real[f], t = X.said('p'), c = typed(say(X, 'Un vrai fichier', r ? `${q(f)} existe pour de bon, hors de Terraform : \`cat\` le lit directement.` : 'C\'est le fichier de l\'état, du JSON.', r ? 'real' : 'state')); if (r) c.glow('re:' + f, 0.15, 0.95); go(X, c, r ? 're:' + f : 'state', 'cli', 'contenu', 0.35, 0.9);
    const d = say(X, t ? t[0] : r ? { tf: 'Ce que le code demandait', cmd: 'Un effet de bord' }[r.by] || 'Un fichier ordinaire' : 'L\'état, à nu', t ? t[1] : r ? r.by === 'tf' ? 'Le contenu est exactement celui décrit dans le code, références remplacées par leur valeur.' : 'Terraform ne gère pas ce fichier : il ne le supprimera pas non plus.' : 'Tout y est lisible, secrets compris.', r ? ['re:' + f, 420] : 'state'); if (r) d.glow('re:' + f, 0.1, 0.9); all(X, d);
    X.done(f, 'Lire un fichier ne change rien à l\'état.');
  };
  PLAY.ls = (X, act) => {
    if (act.bad) return PLAY.cat(X, act);
    const code = Object.keys(X.files).filter(f => act.list.includes(f.split('/')[0]) && !act.dir), real = Object.keys(X.state.real).filter(f => act.list.includes(f) && !act.dir), st = act.dir || act.list.some(f => /tfstate/.test(f));
    const c = typed(say(X, 'Que contient le dossier ?', act.dir ? `Dans ${q(act.dir)} : ${list(act.list)}. C'est le fichier de l'état.` : code.length > 1 ? `${nb(code.length, 'fichier')} de code. Terraform lit tous les \`.tf\` du dossier, quel que soit leur nom.` : `${code.length ? `Ton code tient dans ${q(code[0])}.` : 'Aucun code.'}${real.length ? ` ${list(real)} : créé par Terraform.` : ''}`, 'left')); code.forEach((f, i) => c.glow('fi:' + f, 0.1 + i * 0.06, 0.95)); real.forEach(f => c.glow('re:' + f, 0.2, 0.95)); if (st) c.glow('ws:' + X.state.ws, 0.3, 0.95);
    const t = X.said('p'), d = say(X, t ? t[0] : st ? 'L\'état est là aussi' : 'Rien d\'autre', t ? t[1] : st ? `${q(Sim.statePath(X.state))} est écrit à côté du code quand rien d'autre n'est demandé.` : 'Pas encore d\'état, pas encore de ressource : Terraform n\'a rien fait ici.', st ? 'state' : 'cli'); if (st) d.glow('ws:' + X.state.ws, 0.1, 0.95); all(X, d); X.done('Le contenu du dossier', 'Code, état et objets réels : trois choses différentes.');
  };
  PLAY.tree = X => {
    const c = typed(say(X, 'Un projet et son module', 'À la racine, `main.tf`. Dans `modules/fichier`, le même genre de code, prêt à être appelé plusieurs fois.', 'left')); G4(X).forEach((k, i) => c.glow(k, 0.15 + i * 0.15, 0.95));
    const d = say(X, 'Le module est un dossier', 'Rien ne le distingue d\'un projet ordinaire : des variables en entrée, des ressources, des sorties.', 'code'); const f = Object.keys(X.files).find(x => /^modules\//.test(x)); if (f) { open(X, d, f); mark(X, d, /^(variable|resource|output)/); } all(X, d); X.done('Deux dossiers, un seul projet', 'Le dossier de la racine appelle celui du module.');
  };
  const G4 = X => X.G.fi.filter(k => !/lock/.test(k));
  PLAY.echo = (X, act) => {
    if (!act.to) { if (act.piped) return; const v = /code : (\d+)/.exec(act.t), t = X.said('e'), c = say(X, v ? `Code de retour : ${v[1]}` : 'Un simple texte', t ? t[1] : v ? { 0: '`0` veut dire que tout va bien. Un pipeline continue.', 2: '`2` avec `-detailed-exitcode` : le plan a réussi, et il y a des changements à appliquer.', 1: '`1` : une erreur. Un pipeline s\'arrête ici.', 3: 'Différent de `0` : un pipeline s\'arrête ici.' }[v[1]] : '`echo` affiche ce qu\'on lui donne.', 'cli'); if (X.F.chapters.length < 2) typed(c); c.glow('cli', 0.1, 0.9).cue('ready', 0.3); all(X, c); return X.done(c.title, c.text); }
    const c = typed(say(X, `${act.to} est écrit`, act.wrote ? /tfvars$/.test(act.to) ? 'Ce fichier donne leur valeur aux variables. Terraform le lit tout seul, sans option.' : 'Une ligne de plus dans ton code.' : 'Un fichier de plus dans le dossier, écrit par toi et non par Terraform.', act.wrote ? 'code' : 'real')); if (act.wrote) { settle(X, c, act.S, 0.1, 0.5); edit(X, c, act.to, act.S.files[act.to], 0.35, 0.6); } else settle(X, c, act.S, 0.2, 0.7); X.state = act.S;
    if (X.last) { const d = say(X, 'Terraform ne le sait pas encore', act.wrote ? 'Écrire du code ne change rien dehors. Il faudra un plan.' : 'Il ne s\'en apercevra qu\'au prochain plan.', 'core'); all(X, d); } X.done(`${act.to} est écrit`, 'Il faudra un plan pour voir ce que cela change.');
  };
  PLAY.edit = (X, act) => {
    const c = typed(say(X, act.same ? 'Rien à remplacer' : act.src ? 'Tu modifies le code' : 'Quelqu\'un modifie l\'objet', act.same ? `\`sed\` n'a rien trouvé à changer dans ${q(act.f)}.` : act.src ? `\`sed\` réécrit ${q(act.f)}. Le résultat voulu change, la réalité pas encore.` : `${q(act.f)} change sans passer par Terraform. L'état ne le sait pas.`, act.src ? 'code' : 'real'));
    if (act.src) edit(X, c, act.f, act.S.files[act.f]); settle(X, c, act.S, 0.2, 0.7); X.state = act.S;
    if (X.last) { const d = say(X, act.src ? 'Le code et la réalité divergent' : 'Voilà de la dérive', act.src ? 'C\'est normal : `terraform plan` va montrer la différence, puis `apply` la comblera.' : 'Le prochain plan comparera l\'empreinte du fichier à celle de l\'état, et verra l\'écart.', 'mid'); all(X, d); } X.done(act.src ? 'Le code a changé' : 'L\'objet a changé', 'Lance `terraform plan` pour voir la différence.');
  };
  PLAY.rm = (X, act) => {
    if (act.bad) return PLAY.cat(X, act);
    const code = act.list.every(f => isCode(X, f)), c = typed(say(X, code ? 'Tu retires du code' : 'Supprimé à la main', code ? `${list(act.list)} n'existe plus : Terraform ne le lira plus.` : `${list(act.list)} disparaît sans passer par Terraform.`, code ? 'code' : 'real'));
    if (code && act.list.includes(X.F.panels[X.pn].file)) { const f = Object.keys(act.S.files)[0]; if (f) open(X, c, f); } settle(X, c, act.S, 0.25, 0.75); act.list.forEach(f => delete X.files[f]); X.state = act.S;
    const d = say(X, code ? 'Rien ne bouge encore' : 'L\'état n\'est pas au courant', code ? 'Il faudra un plan pour voir ce que cela entraîne.' : 'Son tiroir est toujours là : l\'état croit que l\'objet existe.', 'state'); X.state.tf[X.state.ws].res.filter(r => act.list.includes(r.v.filename)).forEach(r => d.glow(`st:${X.state.ws}/${r.a}`, 0.1, 0.95)); all(X, d); X.done(code ? 'Code retiré' : 'De la dérive', code ? 'Un plan dira ce qui en découle.' : 'Le prochain plan proposera de recréer l\'objet.');
  };
  // Un filtre au bout d'un tube, ou sur un fichier
  function filter(X, act, title, text, end) {
    const alone = !X.F.chapters.length, t = X.said('f');
    if (alone) { const f = act.f || act.file, inState = f && /tfstate/.test(f); const c = typed(say(X, inState ? 'Le fichier de l\'état' : 'Un fichier à lire', inState ? `${q(f)} est un simple JSON : n'importe quel programme peut le lire.` : `${q(act.argv[0])} ouvre ${q(f || 'le fichier')}.`, inState ? 'state' : 'left')); go(X, c, inState ? 'state' : 'code', 'cli', 'texte', 0.3, 0.9); if (inState) c.glow('ws:' + X.state.ws, 0.1, 0.95); }
    const d = say(X, t ? t[0] : title, t ? t[1] : text, 'cli'); d.glow('cli', 0.1, 0.9).cue('line', 0.4); all(X, d); if (end || alone) X.done(d.title, d.text);
  }
  PLAY.grep = (X, act) => { if (act.count) return filter(X, act, `${act.n} ligne${act.n > 1 ? 's' : ''} trouvée${act.n > 1 ? 's' : ''}`, act.n ? `\`grep -c\` compte les lignes qui contiennent ${q(act.pat)}.` : `Aucune ligne ne contient ${q(act.pat)}. Le compte est 0, et c'est ici la bonne nouvelle.`); filter(X, act, 'Tri de la sortie', act.n ? `${q('grep')} ne laisse passer que ${act.n > 1 ? `les ${act.n} lignes utiles` : 'la ligne utile'}${act.argv.some(a => /^-A/.test(a)) ? ', et celles qui la suivent' : ''}. Terraform a fait exactement le même travail.` : `Aucune ligne ne contient ${q(act.pat)} : rien ne s'affiche.`); };
  PLAY.head = (X, act) => filter(X, act, 'Seulement le début', `Les ${act.n} premières lignes suffisent, sur ${act.all}.`);
  PLAY.tail = (X, act) => filter(X, act, 'Seulement la fin', `Les ${act.n} dernières lignes suffisent : le bilan est toujours à la fin.`);
  PLAY.wc = (X, act) => filter(X, act, act.bytes ? 'On compte les caractères' : 'On compte les lignes', act.bytes ? 'La valeur passe dans le tube sans s\'afficher : seul son nombre de caractères est montré.' : '`wc -l` rend le nombre de lignes reçues.');
  PLAY.jq = (X, act) => filter(X, act, '`jq` trie le JSON', `Le filtre ne garde que ${/address/.test(act.q) ? /actions/.test(act.q) ? 'l\'adresse et l\'action de chaque changement' : 'l\'adresse de chaque ressource' : 'les actions'}. Un script peut décider à partir de là.`.replace('jq', 'jq'));

  // ------------------------------------------------------------------------
  // Les visites guidées : [titre, texte, où, ce qu'on montre]
  // « montre » : un motif de lignes à surligner, ou une fonction (c, X)
  // ------------------------------------------------------------------------
  const B = (title, ...rows) => (c, X) => board(X, c, title, rows.map(r => (Array.isArray(r) ? { t: r[0], tone: r[1] } : { t: r })));
  const both = (...f) => (c, X) => f.forEach(g => (g instanceof RegExp ? mark(X, c, g) : g(c, X)));
  const glow = (...k) => c => k.forEach((x, i) => c.glow(x, 0.1 + i * 0.12, 0.95));
  const pulse = (a, b, t, tone) => (c, X) => go(X, c, a, b, t, 0.25, 0.8, tone);
  const swap = (f, more) => (c, X) => { edit(X, c, f, X.ctx.after.files[f]); settle(X, c, X.ctx.after); if (more) mark(X, c, more, 0.5); };
  const TOURS = {
    '1:1': [['Ce que tu veux', 'À gauche, un fichier texte : « il doit exister un fichier `bonjour.txt` ». C\'est une description, pas une liste d\'étapes.', 'code', /^resource|content|filename/], ['Ce qui existe', 'À droite, la réalité. Pour l\'instant, elle est vide.', 'real', glow('real')], ['Terraform fait la différence', 'Il compare les deux et ne crée que ce qui manque. Rejoué, il ne refait rien.', 'mid', both(pulse('code', 'core', 'voulu', 'warm'), glow('core'))], ['Il note tout', 'L\'armoire du fond garde la trace de ce qu\'il a créé : c\'est l\'état. On y reviendra à la leçon 5.', 'state', glow('ws:default')]],
    '1:4': [['Un bloc `terraform`', 'Il dit de quel provider ce code a besoin. `local` sait gérer des fichiers sur ta machine.', 'code', /^terraform|required|local =|source/], ['Un bloc `resource`', 'Un type, `local_file`, puis un nom choisi par toi, `bonjour`. Les deux forment son adresse.', 'code', /^resource/], ['Ses arguments', 'Le contenu voulu et le nom du fichier. Rien ne dit comment le créer.', 'code', /content|filename/]],
    '1:5': [['Déclaratif', 'Le fichier décrit une arrivée. À Terraform de trouver le chemin, selon ce qui existe déjà.', 'left', /^resource/], ['L\'ordre des blocs ne compte pas', 'Mets la ressource avant le bloc `terraform` : le résultat est le même. L\'ordre de création vient des références entre blocs.', 'code', /^(terraform|resource)/]],
    '2:6': [['Entre plan et apply, le temps passe', 'Un collègue peut modifier la réalité ou l\'état entre les deux. L\'`apply` recalcule alors un plan, peut-être différent.', 'mid', glow('real', 'ws:default')], ['La parade', 'Enregistrer le plan avec `-out`, puis appliquer ce fichier précis. C\'est la leçon 23.', 'board', B('deux façons', 'terraform plan', ['  puis apply : plan recalculé', 'dim'], 'terraform plan -out=tfplan', ['  puis apply tfplan : le même plan', 'ok'])]],
    '3:1': [['Un commentaire', 'Tout ce qui suit `#` est pour les humains. Terraform l\'ignore.', 'code', /^#/], ['Deux blocs', 'Le premier tire un nom au sort. Le second écrit un fichier. Chaque bloc a un type, un nom et des accolades.', 'code', /^resource/], ['Une référence', '`random_pet.nom.id` : la valeur `id` de la ressource `random_pet` appelée `nom`. Elle est insérée dans le texte par `${...}`.', 'code', /\$\{/]],
    '3:2': [['La carte cite le nom', 'Pour écrire ce fichier, il faut connaître le nom tiré au sort. Terraform le voit en lisant la référence.', 'code', /\$\{/], ['L\'ordre s\'en déduit', 'Le nom d\'abord, la carte ensuite. Tu n\'as rien eu à préciser.', 'board', B('ordre de création', '1. random_pet.nom', ['2. local_file.carte', ''], ['   elle attend random_pet.nom.id', 'dim'])]],
    '3:6': [['Les espaces ne comptent pas', '`fmt` les remet au propre, mais un fichier mal aligné fonctionne quand même.', 'code', /=/], ['Les noms, si', 'Écrire `random_pet.nme.id` passerait `fmt` sans bruit. C\'est `validate` qui signalerait que ce nom n\'existe pas.', 'board', B('qui repère quoi', ['fmt : espaces, alignement', ''], ['validate : noms, arguments, types', 'ok'], ['plan : l\'effet réel', 'key'])]],
    '4:1': [['Tu changes le code', 'Le contenu voulu devient « Bonjour le monde ».', 'code', swap('main.tf')], ['La réalité n\'a pas bougé', '`bonjour.txt` contient toujours l\'ancien texte. Seul un `apply` peut le changer.', 'real', glow('re:bonjour.txt')]],
    '4:6': [['La ligne à lire', 'Trois nombres résument le plan. Lis-les avant de répondre `yes`.', 'board', B('le bilan d\'un plan', ['x à créer', '+'], ['y à modifier', '~'], ['z à détruire', '-'])], ['Un « détruire » inattendu ?', 'Sur un fichier, ce n\'est rien. Sur une base de données, les données partent avec. On s\'arrête et on relit.', 'board', (c, X) => point(X, c, 2)]],
    '5:1': [['La réalité seule ne suffit pas', '`bonjour.txt` existe. Mais qui l\'a créé ? Rien dans le fichier ne le dit.', 'real', glow('re:bonjour.txt')], ['L\'état fait le lien', 'Un tiroir relie `local_file.bonjour`, dans le code, au fichier réel. Sans lui, Terraform voudrait tout recréer.', 'state', both(glow('st:default/local_file.bonjour'), pulse('st:default/local_file.bonjour', 're:bonjour.txt', 'c\'est lui'))]],
    '5:6': [['Lisible par tous', 'L\'état est un JSON sans protection. Un mot de passe généré par Terraform s\'y trouve en toutes lettres.', 'state', glow('ws:default')], ['Où le mettre', 'Jamais dans Git. En équipe, dans un stockage distant, chiffré, avec un accès limité et un verrou.', 'board', B('terraform.tfstate', ['dans Git : non', 'bad'], ['sur un partage ouvert : non', 'bad'], ['backend distant chiffré : oui', 'ok'])]],
    '6:1': [['La version de Terraform', '`required_version` refuse un Terraform trop ancien.', 'code', /required_version/], ['Deux providers', 'Chacun a une `source`, son adresse dans le registre, et une contrainte de `version`.', 'code', /source/], ['Les contraintes', '`~> 2.5` d\'un côté, `>= 3.5, < 4.0` de l\'autre : deux façons de dire « pas de changement de version majeure ».', 'code', /\sversion\s/]],
    '6:2': [['`~> 2.5`', 'Le dernier chiffre écrit peut monter, pas celui d\'avant : `2.6` convient, `3.0` non.', 'board', B('~> 2.5', ['2.4.9  trop ancienne', 'bad'], ['2.5.0  acceptée', 'ok'], ['2.9.1  acceptée', 'ok'], ['3.0.0  refusée', 'bad'])], ['Ni trop large, ni trop serré', 'Sans contrainte, une nouvelle version majeure peut casser le projet un matin. Trop précise, elle prive des correctifs.', 'code', /\sversion\s/]],
    '6:4': [['Écrit par `init`', 'Ce fichier de verrou se génère tout seul. On ne le modifie pas à la main.', 'code', /^#/], ['La version exacte', '`constraints` rappelle ta demande, `version` donne le choix fait. Demain, `init` reprendra la même.', 'code', /version|constraints/], ['Les empreintes', '`hashes` permet de refuser un provider modifié en route.', 'code', /hashes/]],
    '6:6': [['À commiter, ou pas', 'Le dossier `.terraform/` contient les programmes téléchargés : lourd, et propre à ta machine. Le fichier de verrou, lui, se partage.', 'board', B('dans Git ?', ['.terraform.lock.hcl : oui', 'ok'], ['.terraform/ : non', 'bad'])], ['Monter de version', '`terraform init -upgrade` cherche de nouveau la version la plus récente permise, puis réécrit le verrou.', 'reg', glow('reg', 'fi:.terraform.lock.hcl')]],
    '7:1': [['Une entrée', 'Le bloc `variable` déclare `environnement` : un texte, qui vaut `dev` si personne ne dit rien.', 'code', /^variable|default/], ['Utilisée deux fois', '`var.environnement` apparaît dans le contenu et dans le nom du fichier. Une seule valeur change les deux.', 'code', /\$\{var/]],
    '7:6': [['Du plus faible au plus fort', 'Quand plusieurs sources donnent une valeur, la dernière de cette liste gagne.', 'board', B('qui gagne ?', ['default', 'dim'], ['TF_VAR_environnement', 'dim'], 'terraform.tfvars', '*.auto.tfvars', ['-var et -var-file', 'ok'])], ['Vérifie dans le plan', 'Le plan affiche les valeurs retenues. C\'est là qu\'on voit laquelle a gagné.', 'board', (c, X) => point(X, c, 4)]],
    '8:1': [['Un nombre, surveillé', '`taille` doit être un nombre, et le bloc `validation` limite ses valeurs.', 'code', /^variable "taille"|validation|condition|error_message/], ['Une map et une liste', '`etiquettes` associe des clés à des textes. `regions` est une suite de textes, dans l\'ordre.', 'code', /^variable "(et|re)|default = [{[]/], ['La sortie les assemble', '`join` colle les régions en une seule phrase.', 'code', /^output|value/]],
    '8:6': [['Sans type, Terraform devine', '`"3"` est un texte, `3` un nombre. Ils se ressemblent, jusqu\'au jour où un calcul échoue.', 'board', B('avec type = number', ['"3"  devient 3', 'ok'], ['"beaucoup"  refusé', 'bad'])], ['Une documentation', 'Le type, la description et la valeur par défaut disent à tes collègues comment se servir du module.', 'code', /type|description|default/]],
    '9:1': [['Deux valeurs tirées au sort', 'Un nom de serveur et un mot de passe de 16 caractères.', 'code', /^resource|length/], ['Une sortie', '`output` expose une valeur à la fin d\'un `apply`, ou à un autre programme.', 'code', /^output "nom|random_pet\.serveur/], ['Une sortie sensible', '`sensitive = true` : Terraform remplace la valeur par `<sensitive>` à l\'écran.', 'code', /^output "mot|sensitive|\.result/]],
    '9:6': [['Masqué à l\'écran', '`sensitive` évite qu\'un mot de passe traîne dans un journal ou une capture d\'écran.', 'code', /sensitive/], ['En clair dans l\'état', 'Le tiroir, lui, contient la vraie valeur. Qui lit l\'état lit le mot de passe.', 'state', glow('ou:default/mot_de_passe', 'st:default/random_password.base')]],
    '10:1': [['Une entrée', '`env` vaut `prod` par défaut.', 'code', /^variable|default/], ['Des valeurs intermédiaires', '`locals` nomme des calculs pour ne pas les répéter. On les relit avec `local.prefixe`, au singulier.', 'code', /^locals|prefixe/], ['Un choix, une fusion', '`replicas` dépend de l\'environnement ; `tags` réunit deux maps en une.', 'code', /replicas|tags/]],
    '10:6': [['Des expressions, pas un programme', 'Pas de boucle d\'instructions, pas de variable qu\'on modifie : chaque nom a une valeur, calculée une fois.', 'code', /=/], ['Répéter autrement', 'Pour créer plusieurs ressources, on utilise `count` ou `for_each`. C\'est la leçon suivante.', 'board', B('pour répéter', 'une valeur : [for x in … : …]', 'une ressource : count, for_each')]],
    '11:1': [['Trois noms', 'Une variable de type `set` : des textes sans ordre ni doublon.', 'code', /^variable|default/], ['Un par nom', '`for_each` crée une ressource par élément. `each.key` donne le nom en cours.', 'code', /for_each|each\.key/], ['Un par numéro', '`count = 2` crée deux exemplaires, numérotés à partir de 0 par `count.index`.', 'code', /count/]],
    '11:4': [['`bob` quitte la liste', 'Une seule ligne change dans le code.', 'code', swap('main.tf')], ['Une clé, un tiroir', 'Avec `for_each`, chaque fichier est rangé sous son nom. Retirer `bob` ne concerne que son tiroir.', 'state', glow('st:default/local_file.salut["bob"]', 'st:default/local_file.salut["alice"]', 'st:default/local_file.salut["carol"]')]],
    '11:6': [['Des clés connues d\'avance', 'Terraform doit nommer les tiroirs dès le plan. Une clé qui n\'existera qu\'après l\'`apply` est refusée.', 'state', glow('ws:default')], ['Jamais de clé sensible', 'Les clés s\'affichent dans chaque plan : une valeur `sensitive` ne peut pas en servir.', 'board', B('une clé de for_each', ['un nom écrit dans le code', 'ok'], ['une variable', 'ok'], ['un id créé plus tard', 'bad'], ['une valeur sensible', 'bad'])]],
    '12:1': [['Consulter', 'Un bloc `data` lit `externe.txt`, écrit par une autre équipe. Il ne le crée pas.', 'code', /^data|"externe\.txt"/], ['S\'en servir', 'La copie utilise son contenu, mis en majuscules. L\'adresse commence par `data.`', 'code', /upper|^resource/], ['Et en mesurer la taille', 'La sortie `taille` compte ses caractères.', 'code', /^output|length/]],
    '12:5': [['Il doit exister', 'Si `externe.txt` disparaît, le plan échoue : il n\'y a rien à lire.', 'real', glow('re:externe.txt')], ['Il peut changer', 'L\'autre équipe modifie son fichier quand elle veut. Ton prochain plan verra la nouvelle valeur.', 'mid', pulse('re:externe.txt', 'core', 'nouvelle valeur ?', 'warm')]],
    '13:1': [['`base` ne dépend de rien', 'Il peut être créé tout de suite.', 'code', /"base"|"base\\n"|"base\.txt"/], ['`derive` cite `base`', 'La référence suffit : Terraform créera `base` avant.', 'code', /"derive"|\$\{/], ['`dernier` attend sans rien citer', '`depends_on` déclare la dépendance à la main.', 'code', /"dernier"|depends_on/]],
    '13:2': [['Une attente sans valeur', '`dernier` n\'utilise aucune donnée de `derive`. Sans aide, Terraform les croirait indépendants.', 'code', /"dernier"|content {4}=/], ['On la déclare', '`depends_on` impose l\'ordre, exactement comme une référence.', 'board', B('ordre de création', '1. local_file.base', '2. local_file.derive', ['3. local_file.dernier', 'key'])]],
    '13:6': [['Le prix de `depends_on`', 'Terraform ne sait pas ce qui compte dans la dépendance. Dans le doute, il recalcule davantage.', 'code', /depends_on/], ['Préfère une référence', 'Elle donne l\'ordre, et dit en plus quelle valeur est utilisée.', 'code', /\$\{local_file/]],
    '14:1': [['Une ressource sans objet', '`terraform_data` ne crée rien dehors : elle garde une valeur dans l\'état, ici la version.', 'code', /^resource|input = /], ['Une commande attachée', '`local-exec` lance une commande sur ta machine, au moment de la création seulement.', 'code', /provisioner|command/]],
    '14:6': [['Terraform ne voit pas l\'effet', 'Il lance la commande, puis oublie. Si `deploiement.log` disparaît, aucun plan ne le dira.', 'real', glow('re:deploiement.log')], ['Le dernier recours', 'Un provider dédié sait créer, relire et détruire. Une commande ne sait que s\'exécuter.', 'board', B('par ordre de préférence', ['1. un provider', 'ok'], ['2. cloud-init, Ansible', ''], ['3. un provisioner', 'dim'])]],
    '15:2': [['Un appel', '`source` indique le dossier du module. Les autres lignes sont ses entrées.', 'code', /^module "readme"|source|nom|contenu/], ['Un second appel', 'Le même dossier, avec un autre nom. `contenu` n\'est pas donné : le module prendra sa valeur par défaut.', 'code', /^module "licence"|"licence"/], ['Lire ses sorties', '`module.readme.chemin` : la sortie `chemin` de cet appel. Rien d\'autre n\'est visible de l\'extérieur.', 'code', /^output|module\.\w+\.chemin/]],
    '15:6': [['Une frontière', 'Le module ne voit pas tes variables. Il reçoit ce que tu lui donnes, et rend ce qu\'il expose.', 'left', (c, X) => { open(X, c, 'modules/fichier/main.tf'); mark(X, c, /^(variable|output)/); }], ['Les modules publics', 'Même écriture, avec une adresse du registre et une `version` à la place du dossier.', 'board', B('source', '"./modules/fichier"', ['  un dossier du projet', 'dim'], '"namespace/nom/provider"', ['  un module du registre, avec version', 'dim'])]],
    '16:2': [['Ce que Git doit ignorer', '`.terraform/` contient des programmes téléchargés : chacun les récupère avec `init`.', 'code', /terraform/], ['L\'état et les valeurs', '`*.tfstate` peut contenir des secrets, `*.tfvars` aussi. Ni l\'un ni l\'autre n\'a sa place dans le dépôt.', 'code', /tfstate|tfvars/]],
    '16:5': [['Un fichier par rôle', '`variables.tf` regroupe les entrées. Le nom est une habitude : Terraform lit tous les `.tf` du dossier.', 'left', both(/^variable/, glow('fi:variables.tf', 'fi:main.tf', 'fi:outputs.tf', 'fi:versions.tf'))], ['On s\'y retrouve', 'Pour savoir ce que le projet attend, on ouvre ce fichier. Pour ce qu\'il rend, `outputs.tf`.', 'code', /type|default/]],
    '16:6': [['Un piège classique', 'Un `terraform.tfvars` commité une fois reste dans l\'historique, même supprimé ensuite.', 'code', /tfvars|message/], ['Un exemple à la place', 'Commite `terraform.tfvars.example`, avec les noms des variables et de fausses valeurs.', 'board', B('dans Git ?', ['terraform.tfvars : non', 'bad'], ['terraform.tfvars.example : oui', 'ok'])]],
    '17:1': [['Une map d\'objets', 'Trois serveurs. Chacun a un nom, un port, et dit s\'il est public.', 'code', /serveurs|port/], ['Une liste', '`noms` : trois textes, dans l\'ordre.', 'code', /noms/]],
    '17:6': [['Répéter un sous-bloc', 'Un bloc `dynamic` écrit plusieurs sous-blocs à partir d\'une collection.', 'board', B('dynamic "regle"', 'for_each = local.serveurs', 'content { port = regle.value.port }', ['un sous-bloc par serveur', 'dim'])], ['Avec retenue', 'Le code devient vite difficile à lire. Deux blocs écrits à la main valent souvent mieux.', 'code', /port/]],
    '18:2': [['Un nouveau fichier', '`backend.tf` dit où ranger l\'état : ici, `etats/dev.tfstate`.', 'code', swap('backend.tf', /backend|path/)], ['Rien n\'a encore bougé', 'L\'état est toujours à son ancienne adresse. Il faut un `terraform init` pour le déplacer.', 'state', glow('ws:default')], ['En production', 'Ce serait un stockage distant, partagé par l\'équipe, avec un verrou.', 'board', B('des backends', ['local : pour s\'entraîner', 'dim'], 's3, azurerm, gcs', 'HCP Terraform')]],
    '18:6': [['Trois exigences', 'Un verrou contre deux `apply` simultanés, des versions pour revenir en arrière, un chiffrement pour les secrets.', 'board', B('un bon backend', ['verrouillage', 'ok'], ['versionnement', 'ok'], ['chiffrement', 'ok'])], ['Pas de variable ici', 'Le backend est lu avant tout le reste. Ses valeurs sont écrites en dur, ou données par `-backend-config`.', 'code', (c, X) => { open(X, c, 'backend.tf'); mark(X, c, /backend|path/); }]],
    '19:6': [['Un seul code pour tous', 'Les armoires sont séparées, mais le code et les identifiants sont les mêmes.', 'state', glow('ws:default', 'ws:dev', 'ws:prod')], ['Une erreur facile', 'Un `apply` dans `prod` en croyant être dans `dev`, et le mal est fait. Pour isoler vraiment : des dossiers et des comptes distincts.', 'board', B('isoler dev et prod', ['workspaces : même compte', 'dim'], ['dossiers séparés : mieux', ''], ['comptes séparés : le plus sûr', 'ok'])]],
    '20:1': [['Le bloc change de nom', '`ancien` devient `nouveau`. Le fichier voulu est exactement le même.', 'code', swap('main.tf')], ['Le tiroir, lui, n\'a pas suivi', 'L\'état connaît toujours `local_file.ancien`. Pour Terraform, ce sont deux ressources différentes.', 'state', glow('st:default/local_file.ancien')]],
    '20:3': [['Le bloc `moved`', '`from` et `to` : « c\'est la même ressource, sous un nouveau nom ».', 'code', swap('main.tf', /moved|from|to /)], ['Pour toute l\'équipe', 'Écrit dans le code, le renommage se fera aussi dans l\'état des autres, sans rien détruire.', 'state', glow('st:default/local_file.ancien')]],
    '20:6': [['`state mv`, sans trace', 'La commande change l\'étiquette tout de suite. Personne ne le verra en relisant le code.', 'state', glow('st:default/local_file.nouveau')], ['Le bon choix', '`moved` d\'abord. `state mv` seulement quand il ne suffit pas, et après une sauvegarde.', 'board', B('renommer', ['moved : relu dans le plan', 'ok'], ['state mv : immédiat, invisible', 'dim'])]],
    '21:1': [['Le bloc existe déjà', 'Il décrit un `random_id` de 4 octets. On l\'écrit avant d\'importer.', 'code', /^resource|byte_length/], ['L\'objet aussi', '`p-9hUg` a été créé ailleurs. Sans import, Terraform en créerait un second.', 'real', glow('re:p-9hUg')]],
    '21:5': [['Un import qui se relit', 'Le bloc `import` écrit la même demande dans le code. Elle passe par un plan, puis par un `apply`.', 'board', B('import { … }', 'to = random_id.existant', 'id = "p-9hUg"')], ['Mieux en équipe', 'La demande est relue avant d\'agir, et la CI peut l\'exécuter. La commande, elle, agit tout de suite.', 'code', /^resource/]],
    '21:6': [['L\'import ne remplit que l\'état', 'Le tiroir est là, mais le code reste à écrire par toi.', 'state', glow('st:default/random_id.existant')], ['Le vrai test', 'Un plan sans changement prouve que le code décrit bien l\'objet. Sinon, `apply` le modifierait, ou le recréerait.', 'left', /byte_length/]],
    '22:1': [['Supprimé à la main', '`config.txt` disparaît, sans passer par Terraform.', 'real', (c, X) => { settle(X, c, X.ctx.after, 0.2, 0.7); }], ['L\'état croit qu\'il existe', 'Son tiroir est toujours là. Cet écart entre l\'état et la réalité s\'appelle la dérive.', 'state', glow('st:default/local_file.config')]],
    '22:6': [['Il faut relire pour voir', 'Tant qu\'aucun plan ne tourne, personne ne remarque la dérive.', 'mid', pulse('core', 'real', 'toujours là ?', 'warm')], ['Un plan chaque nuit', 'Lancé par la CI, il alerte dès qu\'un écart apparaît. L\'autre parade : limiter qui peut modifier à la main.', 'board', B('contre la dérive', ['un plan programmé', 'ok'], ['moins d\'accès manuels', 'ok'])]],
    '23:5': [['Un plan et son état', 'Le plan garde le numéro de l\'état sur lequel il a été calculé.', 'left', glow('fi:tfplan', 'ws:default')], ['Si l\'état a bougé', 'Terraform refuse : « Saved plan is stale ». Il faut refaire un plan, et le relire.', 'board', B('terraform apply tfplan', ['état inchangé : appliqué', 'ok'], ['état modifié : refusé', 'bad'])]],
    '23:6': [['Il contient des valeurs', 'Un plan binaire n\'est pas chiffré : les secrets utilisés y sont.', 'left', glow('fi:tfplan')], ['Entre deux étapes', 'Un pipeline le transmet de « plan » à « apply » comme un fichier protégé, puis l\'efface.', 'board', B('dans un pipeline', '1. plan -out=tfplan', ['   relecture par un humain', 'dim'], '2. apply tfplan')]],
    '24:1': [['Une liste d\'éléments', 'Le fichier contient autant de lignes que `taille`.', 'code', /^variable|default|join/], ['Une condition avant de créer', 'La `precondition` refuse une taille nulle ou négative.', 'code', /lifecycle|precondition|condition|error_message/], ['Une sortie à tester', '`lignes` rend la taille : les tests s\'appuieront dessus.', 'code', /^output|value/]],
    '24:2': [['Premier scénario', 'Un plan avec les valeurs par défaut, puis une affirmation : la sortie doit valoir 3.', 'code', /^run "taille|assert|condition|error_message/], ['Second scénario', 'Avec `taille = 0`, on veut un refus. `expect_failures` nomme la ressource qui doit protester.', 'code', /^run "refuse|taille = 0|expect_failures/]],
    '24:4': [['On casse la règle', 'La valeur par défaut passe de 3 à 4. Le test, lui, attend toujours 3.', 'code', swap('main.tf')], ['Que dira le test ?', 'Le code reste valide, et le plan passerait. Seul le test sait que 3 était voulu.', 'code', /default/]],
    '24:6': [['`plan` ou `apply`', 'Avec `command = apply`, le test crée de vraies ressources, puis les détruit. Sur un cloud, cela prend du temps et coûte.', 'board', B('command =', ['plan : calcule seulement', 'ok'], ['apply : crée, puis détruit', '~'])], ['Sans rien créer', '`mock_provider` imite un provider : les tests tournent sans compte cloud.', 'core', glow('pv:local')]],
    '25:4': [['Le mot de passe est dans l\'état', 'Dans deux tiroirs, en toutes lettres. L\'écran le masque, pas le fichier.', 'state', glow('st:default/local_sensitive_file.secret', 'st:default/terraform_data.trace')], ['Protéger l\'état', 'Un backend chiffré, peu d\'accès, jamais dans Git.', 'board', B('un secret', ['dans l\'état : lisible', 'bad'], ['dans un coffre : contrôlé', 'ok'], ['à courte durée : encore mieux', 'ok'])]],
    '25:5': [['Des valeurs éphémères', 'Une valeur `ephemeral` sert pendant l\'exécution, puis disparaît.', 'board', B('où finit le secret ?', ['sensitive : dans l\'état', 'bad'], ['ephemeral : nulle part', 'ok'], ['write-only : chez le provider', 'ok'])], ['Quand le provider suit', 'Il doit prévoir des arguments `write-only` : ils sont envoyés à l\'objet, sans jamais être relus ni gardés.', 'mid', pulse('core', 'real', 'secret', 'warm')]],
    '25:6': [['`-var` laisse des traces', 'La commande entière reste dans l\'historique du shell, et s\'affiche dans la liste des processus.', 'cli', glow('cli')], ['Et jamais de `default`', 'Un secret écrit comme valeur par défaut part dans Git avec le code.', 'code', /^variable|sensitive/]],
    '26:5': [['Deux temps', '`plan` tourne sur chaque demande de fusion : tout le monde voit l\'effet. `apply` ne tourne qu\'après validation.', 'board', B('le pipeline', '1. fmt, validate', '2. plan -out=tfplan', ['   relecture', 'dim'], ['3. apply tfplan', 'key'])], ['Des accès temporaires', 'Les identifiants viennent du pipeline, ou d\'une fédération d\'identité. Jamais du dépôt.', 'core', glow('core')]],
    '26:6': [['Un seul à la fois', 'Pendant un `apply`, l\'état est verrouillé. `-lock-timeout=60s` attend son tour au lieu d\'échouer aussitôt.', 'state', glow('ws:default')], ['`-auto-approve`, sous garde', 'Sans question, sans relecture : à réserver au pipeline protégé. Sur ta machine, relis toujours le plan.', 'cli', glow('cli')]],
    '27:1': [['Interdit de détruire', '`prevent_destroy` protège `important` : tout plan qui le détruirait sera refusé.', 'code', /"important"|prevent_destroy/], ['Changements ignorés', '`ignore_changes` dit de ne plus surveiller `content` après la création de `config`.', 'code', /"config"|ignore_changes/]],
    '27:7': [['`ignore_changes` rend aveugle', 'Une vraie dérive sur cet argument ne sera plus signalée. Ce n\'est pas un moyen de faire taire un plan.', 'code', /ignore_changes/], ['Créer avant de détruire', '`create_before_destroy` évite une coupure, si les deux objets peuvent exister en même temps. Un même nom de fichier ne le permet pas.', 'board', B('remplacer', ['par défaut : détruire, créer', '±'], ['create_before_destroy : créer, détruire', 'ok'])]],
    '28:1': [['Une question', '`local.prod` vaut vrai ou faux, selon l\'environnement.', 'code', /prod {3}=/], ['Un choix', '`condition ? a : b` : trois serveurs en production, un seul sinon.', 'code', /taille =|local\.taille/], ['Présent ou absent', '`count = local.prod ? 1 : 0` : la sauvegarde n\'existe qu\'en production.', 'code', /"sauvegarde"|\? 1 : 0/]],
    '28:7': [['Même type des deux côtés', 'Un ternaire doit rendre la même sorte de valeur, quelle que soit la réponse.', 'code', /\?/], ['Une map plutôt que trois questions', 'Au-delà de deux cas, une table se lit d\'un coup d\'œil.', 'board', B('lookup(var.tailles, var.env, 1)', 'dev = 1', 'preprod = 2', 'prod = 3', ['sinon 1', 'dim'])]],
    '29:1': [['Deux maps qui se chevauchent', '`base` et `extra` ont toutes deux une clé `env`, avec des valeurs différentes.', 'code', /base|extra/], ['Une liste avec un doublon', '`web` apparaît deux fois dans `noms`.', 'code', /noms/], ['Des ports', '`ports` connaît `web` et `api`, mais pas `db`.', 'code', /ports/]],
    '29:8': [['Un `set` n\'a pas d\'ordre', '`toset` retire les doublons, mais aussi les positions : `[0]` échoue.', 'board', B('["web", "api", "web"]', 'toset : { api, web }', ['  [0] impossible', 'bad'], 'tolist(toset(…))', ['  [0] possible', 'ok'])], ['`merge` et les types', 'Avec des valeurs de types différents, le résultat est un objet et non une map. Certaines fonctions font la différence.', 'code', /base|extra/]],
    '30:1': [['Un modèle', 'Du texte ordinaire, avec des trous : `${env}` sera remplacé par une valeur.', 'code', /\$\{env\}|\[web\]/], ['Une boucle dans le texte', '`%{ for ... }` répète les lignes jusqu\'à `%{ endfor }`. Le `~` évite des lignes vides.', 'code', /%\{|\$\{h\}/]],
    '30:2': [['Remplir le modèle', '`templatefile` reçoit le chemin du modèle et les valeurs à y mettre.', 'code', /templatefile|^\s+hotes/], ['Écrire du JSON sans l\'écrire', '`jsonencode` transforme une valeur en JSON correct : pas de guillemet ni de virgule à surveiller.', 'code', /jsonencode/]],
    '30:7': [['Relatif à quoi ?', '`"inventaire.tftpl"` seul dépend du dossier où tu lances la commande. `${path.module}` désigne toujours le dossier du code.', 'code', /path\.module/], ['Des modèles simples', 'Quand le modèle se remplit de conditions, calcule d\'abord dans un `local`, puis affiche.', 'code', (c, X) => { open(X, c, 'inventaire.tftpl'); mark(X, c, /%\{/); }]],
    '31:6': [['Sauvegarde d\'abord', '`terraform state pull > sauvegarde.tfstate` copie l\'armoire entière. En cas d\'erreur, on peut revenir.', 'state', glow('ws:default')], ['`-target` cache le reste', 'Une ressource oubliée ne se signale pas. Termine toujours par un plan complet.', 'board', B('après une réparation', '1. terraform plan', ['   sans -target', 'dim'], ['2. aucun changement ? fini', 'ok'])]],
    '32:1': [['Une taille de 5', 'C\'est la valeur par défaut, et elle va dans le fichier.', 'code', /^variable|default|content/], ['Un `check`', 'Il affirme que `taille` devrait rester à 3 ou moins. S\'il a tort, Terraform prévient sans s\'arrêter.', 'code', /^check|condition|error_message/], ['Une sortie', '`chemin` rend le nom du fichier créé.', 'code', /^output|value/]],
    '32:7': [['Prévenir ou bloquer', 'Le `check` prévient. Pour empêcher, il faut une `validation` ou une `precondition`.', 'board', B('si la règle est fausse', ['check : avertit', '~'], ['validation : bloque', 'bad'], ['precondition : bloque', 'bad'])], ['`output -json` dit tout', 'Les valeurs sensibles y sortent en clair. Ne l\'affiche pas dans un journal de CI.', 'state', glow('ou:default/chemin')]]
  };
  function tour(X, T, cat) {
    T.forEach(([title, text, where, what], i) => {
      const c = say(X, title, text, where);
      if (cat && !i) { typed(c); if (X.act.f) open(X, c, X.act.f); go(X, c, 'code', 'cli', X.act.f || 'texte', 0.45, 0.95); }
      if (what instanceof RegExp) mark(X, c, what); else if (what) what(c, X);
      if (cat) print(X, c, X.left / (T.length - i));
    });
    const l = T[T.length - 1];
    X.done(l[0], l[1]);
  }

  // Textes propres à une étape : a = lecture du code, r = relecture, p = moment principal, o = fin d'apply, n = pour finir, f = filtre, e = code de retour
  const SAY = {
    '1:3': { p: ['Un seul fichier', 'Terraform n\'a encore rien fait : ni état, ni ressource. Tout part de ce fichier.'] },
    '2:5': { p: ['Aucune différence', 'Le fichier existe, avec le bon contenu. Rejouer un plan ou un `apply` ne refait rien : c\'est l\'idempotence.'] },
    '3:5': { o: ['Dans le bon ordre', 'Le nom était nécessaire pour écrire la carte : il a été créé en premier, sans que tu le demandes.'] },
    '4:2': { n: ['`-/+` : détruire, puis créer', 'Le symbole le plus important à repérer. Pour un fichier, c\'est sans conséquence. Pour une base de données, les données partiraient.'] },
    '4:4': { p: ['Le nouveau contenu', 'Même nom, mais ce n\'est plus le même fichier : l\'ancien a été détruit, celui-ci l\'a remplacé.'] },
    '7:5': { a: ['`tfvars` l\'emporte', '`TF_VAR_environnement` propose `ci`, mais `terraform.tfvars` dit `test`, et il est plus fort. C\'est `test` qui est retenu.'] },
    '8:4': { n: ['3 est accepté', 'La règle demande un nombre de 1 à 5. Le plan continue, et la sortie utilise cette valeur.'] },
    '9:5': { f: ['16 caractères', 'Le mot de passe est passé dans le tube, en clair, sans s\'afficher. `wc -c` ne montre que sa longueur.'] },
    '10:2': { p: ['Trois, parce que c\'est la production', '`var.env` vaut `prod` : la condition est vraie, et la première valeur est gardée.'] },
    '10:3': { p: ['Un texte à trous', '`"app-${var.env}"` : `${...}` est remplacé par la valeur de la variable.'] },
    '11:5': { p: ['Un seul fichier part', '`salut["bob"]` est dans l\'état, plus dans le code. Les autres gardent leur clé : ils ne bougent pas.'] },
    '12:4': { p: ['En majuscules', 'Le texte vient d\'`externe.txt`, transformé par `upper`. L\'original, lui, est intact.'] },
    '14:4': { p: ['Rien à refaire', 'La version n\'a pas changé. La commande `local-exec` n\'est donc pas relancée.'] },
    '18:5': { p: ['Le même état, ailleurs', 'Terraform lit `etats/dev.tfstate`, y retrouve son tiroir, et constate que tout est en place.'] },
    '18:4': { p: ['L\'état est arrivé', '`dev.tfstate` est maintenant dans le dossier demandé par le backend.'] },
    '20:2': { p: ['Détruire, puis créer', '`ancien` n\'est plus dans le code, `nouveau` n\'est pas dans l\'état. Terraform ne peut pas deviner que c\'est le même objet.'] },
    '21:4': { p: ['Le code décrit bien l\'objet', 'Aucun changement : c\'est le signe d\'un import réussi. L\'objet est maintenant géré comme les autres.'] },
    '22:2': { n: ['Pas d\'alarme, une proposition', 'Terraform ne dit pas qui a supprimé le fichier. Il propose simplement de revenir à ce que le code décrit.'] },
    '25:3': { f: ['Le mot de passe est là', '`grep -c` trouve des lignes qui contiennent `azerty123`. L\'écran le masquait, l\'état ne le cache pas.'] },
    '26:3': { e: ['', '`2` : le plan a réussi, et il y a des changements. Un pipeline peut s\'en servir pour demander une validation.'] },
    '26:4': { e: ['', '`0` : après l\'`apply`, le plan ne trouve plus rien à changer. Le code et la réalité sont d\'accord.'] },
    '27:4': { p: ['`v2` est ignoré', 'Le contenu voulu a changé, mais `ignore_changes` demande de ne pas regarder `content`. Terraform ne voit donc rien à faire.'] },
    '27:5': { p: ['Toujours `v1`', 'Le fichier date de sa création. La variable `v2` n\'y a rien changé.'] },
    '31:3': { f: ['Une ressource à recréer', '`b.txt` existe déjà, mais Terraform l\'a oublié : il propose de le créer. Avec un vrai serveur, tu en aurais deux.'] },
    '32:4': { f: ['Aucun avertissement', 'Avec `taille = 2`, le `check` est respecté : `grep -c` compte 0 ligne « Warning ».'] }
  };

  // ------------------------------------------------------------------------
  function film(ctx, L) {
    const F = new Scene3d.Film(), before = ctx.before, r = ctx.cmd ? Sim.run(ctx.cmd, before) : null, acts = r ? r.acts : [];
    const snaps = acts.flatMap(a => [...(a.done || []).map(d => d.S), a.S]).filter(Boolean);
    const S = W.world(L, before, snaps, ctx.after), G = W.geometry(L, S), key = `${L.n}:${ctx.i + 1}`;
    Object.assign(F, { panels: [], boards: [], links: [], world: S, geo: G });
    const X = { F, ctx, L, S, G, key, before, state: before, files: { ...before.files }, cur: W.facts(before, L), left: ctx.out.length, pn: 0, act: null, last: true };
    X.said = k => (!ctx.free && SAY[key] || {})[k];
    X.done = (a, b) => { F.done = [a, b]; };
    // Le fichier ouvert au départ : celui qu'on lit, ou le fichier principal
    const cat = acts.find(a => a.k === 'cat' && a.f in before.files), first = cat ? cat.f : before.files['main.tf'] ? 'main.tf' : Object.keys(before.files)[0];
    panel(X, first, before.files[first] || '');
    if (ctx.waiting) ch(X, 0.01, 'À toi', 'Tape la commande pour voir ce qu\'elle fait ici. En attendant, touche un objet pour savoir ce que c\'est.'); else if (!ctx.cmd) {
      if (TOURS[key]) tour(X, TOURS[key]); else ch(X, 1, 'À retenir', 'La scène suit ce qui vient de se passer.');
    } else if (!acts.length) { typed(say(X, 'Commande lancée', 'Voici sa réponse.', 'cli')); all(X, say(X, 'La réponse', 'Elle est affichée dans le terminal.', 'cli')); } else {
      const seen = [];
      acts.forEach((act, i) => {
        // Le même travail, une seconde fois dans la même ligne : on le raconte plus court
        X.act = act; X.last = i === acts.length - 1;
        const n = F.chapters.length;
        if (act.k === 'plan' && seen.includes('apply')) { const c = say(X, 'Un second plan, pour vérifier', act.plan.empty ? 'Tout est en place : il ne trouve plus aucune différence.' : why(X, act.plan), 'board'); board(X, c, 'le plan', rowsOf(act.plan)); all(X, c); } else (PLAY[act.k] || PLAY.echo)(X, act);
        seen.push(act.k);
        if (act.S) { if (F.chapters.length > n) settle(X, F.chapters[F.chapters.length - 1], act.S, 0.1, 0.6); X.state = act.S; Object.assign(X.files, act.S.files); }
      });
    }
    // Ce qui reste à montrer
    const end = F.chapters[F.chapters.length - 1], out = [...X.cur.keys()], n = ctx.waiting ? 0 : settle(X, end, ctx.after, 0.1, 0.6);
    if (n && ctx.cmd) F.untold = [...X.cur.keys()].filter(k => !out.includes(k)).join(', ') || 'un retrait';
    X.act = null;
    if (X.left && ctx.cmd) end.print(X.left, 0.3, 0.95);
    if (!F.done) F.done = [end.title, end.text];
    F.panels.forEach(p => { p.rows = W.codeRows(p.text, [...p.keep]); });
    F.home = [L.calc ? [6.5, 9, 0.8] : [9, 4.6, 0.6], L.calc ? 560 : 700];
    return F;
  }

  return { film, SAY, TOURS };
})();
