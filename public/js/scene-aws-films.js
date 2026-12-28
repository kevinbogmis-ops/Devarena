// ==========================================================================
// DEVARENA - SCÈNE VIVANTE AWS : UN FILM PAR COMMANDE
// La commande est rejouée par le petit AWS de la page (scene-aws-sim.js). Son récit (quelle opération, sur quelle ressource,
// ce qu'elle change, ce qu'elle répond) devient les chapitres du film : rien n'est inventé ici.
// OPS : un récit par opération d'AWS. ERR : les refus. SAY : les textes propres à une étape.
// TOURS : visites guidées des fichiers et des étapes sans commande.
// Dépend de scene3d.js, scene-aws-text.js, scene-aws-sim.js et scene-aws.js.
// ==========================================================================

const AwsFilms = (() => {
  const Sim = AwsSim, W = AwsWorld, REGION = Sim.REGION;
  const q = s => '`' + String(s).replace(/`/g, '\'') + '`', cut = W.cut, id = x => q(W.short(x));
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const nb = (n, one, many = one + 's') => `${n} ${n > 1 ? many : one}`;
  const list = (a, n = 4) => (a.length > n ? `${a.slice(0, n - 1).map(x => q(x)).join(', ')} et ${a.length - n + 1} autres` : a.map(x => q(x)).join(', ').replace(/`, `([^`]*)`$/, '` et `$1`'));
  const time = t => clampN(1.2 + t.length / 60, 1.8, 4.6);
  const SVC = { sts: 'STS', iam: 'IAM', s3: 'S3', s3api: 'S3', ec2: 'EC2', dynamodb: 'DynamoDB', sqs: 'SQS', sns: 'SNS', logs: 'CloudWatch Logs', cloudwatch: 'CloudWatch', ssm: 'Systems Manager', secretsmanager: 'Secrets Manager', kms: 'KMS', cloudformation: 'CloudFormation', route53: 'Route 53', resourcegroupstaggingapi: 'Resource Groups Tagging', elbv2: 'Elastic Load Balancing', lambda: 'Lambda', autoscaling: 'Auto Scaling', ecs: 'ECS', eks: 'EKS' };

  // --- Outils de récit ---
  const AT = { code: ['code', 440], board: ['board', 470], core: ['core', 430], door: ['door', 400], cli: ['cli', 360], left: ['left', 540], mid: ['mid', 640], web: ['web', 520] };
  const wide = X => ['all', X.L.net ? 820 : [470, 620, 780, 900, 1000][X.G.cabs.length - 1] || (X.G.cabs.length ? 1000 : 620)];
  const say = (X, title, text, where) => X.F.chapter(time(text), title, text, where === 'board' && X.bf ? X.bf : where === 'all' ? wide(X) : typeof where === 'string' && /^r[sw]:/.test(where) ? [where, X.L.net ? 560 : 470] : AT[where] || where || null);
  const print = (X, c, n, a = 0.3, b = 0.95) => { if (!X.left) return c; const k = Math.max(0, Math.min(X.left, Math.round(n))); X.left -= k; if (k) c.print(k, a, b); return c; };
  const typed = c => c.set('typed', 0, 1, 0, 0.22).cue('key', 0.04);
  const go = (X, c, from, to, label, a, b, tone) => { const p = X.G.spot(from), r = X.G.spot(to), z = Math.max(p[2], r[2]) + 1.1; return c.send([p, [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2, z], r], cut(label, 34), a, b, tone); };
  const lit = (c, ks, a = 0.4, b = 0.95) => { ks.forEach(k => c.glow(k, a, b)); return c; };
  const look = (c, k, a, b) => c.set('look:' + k, 0, 1, a, a + (b - a) * 0.3).set('look:' + k, 1, 0, b - (b - a) * 0.3, b);

  // --- Le panneau : un fichier ouvert, qui défile jusqu'aux lignes utiles ---
  function panel(X, file, text) {
    let n = X.F.panels.findIndex(p => p.file === file && p.text === text);
    if (n < 0) { X.F.panels.push({ key: 'fi:' + file, file, title: file, text, rows: W.codeRows(text), fresh: null, sc: 0 }); n = X.F.panels.length - 1; }
    return n;
  }
  function open(X, c, file, text = X.files[file], a = 0, b = 0.2) {
    const n = panel(X, file, text);
    if (n !== X.pn) { if (X.pn >= 0) c.set('pnl:' + X.pn, 1, 0, a, b); c.set('pnl:' + n, 0, 1, a, b).cue('read', a); X.pn = n; }
    return X.F.panels[n];
  }
  function scroll(X, c, rows, a) {
    const p = X.F.panels[X.pn], at = rows.map(i => p.rows.findIndex(r => r.i === i)).filter(i => i >= 0), win = Math.min(W.MAXR, p.rows.length);
    if (!at.length) return;
    const lo = Math.min(...at), hi = Math.max(...at), to = lo >= p.sc && hi < p.sc + win ? p.sc : clampN(hi - lo + 1 >= win ? lo : lo - 2, 0, p.rows.length - win);
    if (to !== p.sc) { c.set('sc:' + X.pn, p.sc, to, a, Math.min(1, a + 0.14)); p.sc = to; }
  }
  function edit(X, c, file, text, a = 0.1, b = 0.4) {
    const old = (X.files[file] || '').split('\n'), p = open(X, c, file, text, a, b), now = text.split('\n');
    if (X.files[file] !== undefined) p.fresh = now.map((l, i) => (l.trim() && !old.includes(l) ? i : -1)).filter(i => i >= 0);
    X.files[file] = text;
    return c.cue('pick', b);
  }
  function mark(X, c, what, a = 0.1, b = 0.98) {
    const p = X.F.panels[X.pn];
    if (!p) return c;
    const rows = p.text.split('\n').map((l, i) => (what.test(l) ? i : -1)).filter(i => i >= 0);
    rows.slice(0, 14).forEach((i, k) => { const s = a + Math.min(0.2, k * 0.03); c.set(`cl:${X.pn}/${i}`, 0, 1, s, s + 0.07).set(`cl:${X.pn}/${i}`, 1, 0, b - 0.05, b); });
    if (rows.length) { scroll(X, c, rows.slice(0, 14), Math.max(0, a - 0.1)); c.cue('line', a); }
    return c;
  }

  // --- Le tableau ---
  function board(X, c, title, rows, a = 0, b = 0.9) {
    const F = X.F, n = F.boards.length, max = 12, R = rows.length > max ? [...rows.slice(0, max - 1), { t: `… et ${rows.length - max + 1} de plus`, tone: 'dim' }] : rows;
    F.boards.push({ title: cut(title, 46), rows: R.map(r => ({ ...r, t: cut(r.t, 48) })) });
    if (X.bn !== undefined) c.set('bd:' + X.bn, 1, 0, a, a + 0.08);
    c.set('bd:' + n, 0, 1, a, a + 0.12);
    R.forEach((r, i) => { const s = a + 0.12 + (b - a - 0.2) * i / Math.max(1, R.length); c.set(`br:${n}:${i}`, 0, 1, s, s + 0.07); if (i < 8) c.cue('line', s, i); });
    X.bn = n; X.bf = W.boardFocus(F.boards[n]);
    if (c.focus === AT.board || c.focus && Array.isArray(c.focus[0]) && c.focus[0][1] === W.YB) c.focus = X.bf;
    return n;
  }
  // La réponse, champ par champ. Ce que --query laisse de côté s'estompe
  function leaves(v, path = '') {
    if (Array.isArray(v)) return v.length ? v.flatMap((x, i) => leaves(x, `${path}[${i}]`)) : [[path, '[]']];
    if (v && typeof v === 'object' && !(v instanceof AwsText.Real)) return Object.entries(v).flatMap(([k, x]) => leaves(x, path ? path + '.' + k : k));
    return [[path, v === null || v === undefined ? 'None' : v instanceof AwsText.Real ? AwsText.show(v, 'text', '').trim() : String(v)]];
  }
  function answer(X, c, a, from = 0) {
    const all = leaves(a.val === null && a.res && a.query in a.res ? a.res : AwsText.strip(a.res)).filter(l => l[0]), kept = a.query === undefined ? null : new Set(leaves(a.val).map(l => l[1])), key = l => l[0].replace(/\[\d+\]/g, '').split('.').pop();
    const said = new Set((a.query || '').match(/[A-Za-z_]\w*/g) || []), end = (/(\w+)$/.exec(a.query || '') || [])[1], parts = l => l[0].replace(/\[\d+\]/g, '').split('.');
    const mine = l => { if (!kept) return true; if (!kept.has(l[1])) return false; const p = parts(l), i = p.indexOf(end); return p.every(x => said.has(x)) || i >= 0 && p.slice(0, i + 1).every(x => said.has(x)) || /\[\]$|\*/.test(a.query); };
    let L = all.map(l => ({ l, on: mine(l) }));
    if (kept && !L.some(x => x.on)) L = L.map(x => ({ ...x, on: a.query.includes(key(x.l)) }));
    const on = L.filter(x => x.on).slice(0, 9), room = Math.max(2, 11 - on.length), off = L.filter(x => !x.on), show = new Set([...on, ...off.slice(0, room)]), rest = L.length - show.size;
    const name = p => { const s = p.split('.'); return p.length > 34 && s.length > 1 ? '…' + s.pop() : s.length > 2 && p.length > 26 ? '…' + s.slice(-2).join('.') : p; };
    const rows = L.filter(x => show.has(x)).map(x => ({ t: `${name(x.l[0])} : ${W.short(x.l[1])}`, tone: x.on ? kept ? 'key' : '' : 'dim', off: !x.on }));
    if (rest) rows.push({ t: `… ${nb(rest, 'autre champ', 'autres champs')}`, tone: 'dim', off: !!kept });
    if (kept && /^(length|sum|max|min|join|sort)\(/.test(a.query)) rows.push({ t: `${/^\w+/.exec(a.query)[0]} : ${AwsText.show(a.val, 'text', '')}`.trim(), tone: 'ok' });
    if (!rows.length) return false;
    const n = board(X, c, `réponse de ${a.op}`, rows, from, 0.8);
    if (kept) c.set('bo:' + n, 0, 1, 0.55, 0.7);
    return true;
  }

  // --- Les changements d'état : chaque objet apparaît, s'efface ou change dans ce chapitre ---
  function settle(X, c, state, a = 0.35, b = 0.8, only = null) {
    const next = W.facts(state, X.L), diff = [];
    new Set([...X.cur.keys(), ...next.keys()]).forEach(k => { if (only && !only(k)) return; const x = X.cur.has(k), y = next.has(k); if (x !== y) diff.push([k, y ? 1 : 0]); else if (x && W.altered(X.cur.get(k), next.get(k))) diff.push([k, 2]); });
    diff.forEach(([k, on], i) => {
      const s = a + (b - a) * 0.4 * i / Math.max(1, diff.length), e = s + (b - a) * 0.6;
      if (on === 2) { c.set('rev:' + k, 0, 1, s, e); X.cur.set(k, next.get(k)); return; }
      if (on && X.S.had(k)) c.set('rev:' + k, 0, 1, s, s + 0.001);
      c.set(k, 1 - on, on, s, e);
      if (on) X.cur.set(k, next.get(k)); else X.cur.delete(k);
    });
    if (diff.length) c.cue(diff.some(l => l[1]) ? 'land' : 'drop', b);
    return diff.length;
  }
  const calm = (X, c) => { X.lamps.forEach(k => c.set(k, 1, 0, 0, 0.1)); X.lamps = []; };
  const lamp = (X, c, k, a) => { if (X.lamps.includes(k)) return; c.set(k, 0, 1, a, a + 0.08); X.lamps.push(k); c.cue(k.startsWith('bad') ? 'deny' : 'ready', a); };

  // ------------------------------------------------------------------------
  // Ce que fait chaque opération : [ce qu'on demande, titre, récit]
  // p : une option de la commande ; a : l'action ; X : le film. X.state est l'état d'avant, a.S celui d'après
  // ------------------------------------------------------------------------
  const last = v => String(v || '').split(/[:/]/).pop(), src = v => (/^fileb?:\/\//.test(v || '') ? q(v.replace(/^fileb?:\/\//, '').replace(/^\/dev\/fd.*/, 'le texte donné')) : 'le document donné');
  const bkt = (X, a, p) => a.S.r['bk:' + p('bucket')] || X.state.r['bk:' + p('bucket')] || { objs: {} };
  const inst = (X, x) => (X.state.r['in:' + x] || {}), nm = r => ((r.tags || []).find(t => t[0] === 'Name') || [])[1];
  const calls = (n, x) => (nm(inst(n, x)) ? q(nm(inst(n, x))) : id(x));
  const itemOf = (X, a, p) => { const t = a.S.r['tb:' + p('table-name')]; return (a.hit || []).map(i => t.items[i]).map(i => t.keys.map(k => i[k[0]].S || i[k[0]].N).join(', ')); };
  const pk = (X, p, f = 'key') => { const t = X.state.r['tb:' + p('table-name')], k = JSON.parse(p(f)); return t.keys.map(x => (k[x[0]] || {}).S || (k[x[0]] || {}).N).join(', '); };
  const DAYS = n => nb(Number(n), 'jour');
  const OPS = {
    'sts get-caller-identity': () => ['Elle ne demande qu\'une chose : qui suis-je ?', 'STS répond sans rien chercher', 'La signature de la demande suffit : AWS en déduit le compte et l\'identité. Aucune ressource n\'est touchée.'],
    'sts assume-role': (p, a) => [`Elle demande à endosser le rôle ${q(last(p('role-arn')))}, sous le nom de session ${q(p('role-session-name'))}.`, 'La confiance d\'abord', `AWS relit la politique de confiance du rôle, puis fabrique des clés neuves, valables ${a.S.r['ro:' + last(p('role-arn'))].ses.d / 60} minutes.`],
    'iam create-user': p => [`Elle porte un nom : ${q(p('user-name'))}.`, 'Un utilisateur, sans aucun droit', `${q(p('user-name'))} existe. Tant qu'aucune politique ne lui est donnée, tout lui est refusé.`],
    'iam list-users': (p, a) => ['Elle demande tous les utilisateurs du compte.', 'IAM fait l\'appel', a.res.Users.length ? `${nb(a.res.Users.length, 'utilisateur')} dans ce compte : ${list(a.res.Users.map(u => u.UserName))}.` : 'Il n\'y a aucun utilisateur dans ce compte.'],
    'iam get-user': p => [`Elle demande la fiche de ${q(p('user-name'))}.`, 'La fiche est lue', 'Nom, identifiant, ARN et date de création. Rien n\'est modifié.'],
    'iam delete-user': p => [`Elle demande de supprimer ${q(p('user-name'))}.`, 'L\'utilisateur disparaît', `${q(p('user-name'))} n'avait plus ni clé, ni groupe, ni politique : IAM accepte de le supprimer.`],
    'iam create-access-key': p => [`Elle demande une clé pour ${q(p('user-name'))}.`, 'Une paire de clés', 'IAM fabrique un identifiant, public, et un secret. Le secret n\'est montré que maintenant : AWS ne le redonnera jamais.'],
    'iam list-access-keys': p => [`Elle demande les clés de ${q(p('user-name'))}.`, 'Les clés, sans les secrets', 'IAM donne l\'identifiant et l\'état de chaque clé. Le secret, lui, n\'est jamais relu.'],
    'iam update-access-key': p => [`Elle demande de passer une clé à ${q(p('status'))}.`, p('status') === 'Inactive' ? 'La clé est désactivée' : 'La clé est réactivée', p('status') === 'Inactive' ? 'Toute demande signée avec elle sera refusée. On peut encore la réactiver : c\'est prudent avant de la supprimer.' : 'Elle peut de nouveau signer des demandes.'],
    'iam delete-access-key': () => ['Elle demande de supprimer une clé.', 'La clé est détruite', 'Plus aucune demande signée avec elle ne passera. C\'est immédiat, et définitif.'],
    'iam create-policy': p => [`Elle envoie ${src(p('policy-document'))}, sous le nom ${q(p('policy-name'))}.`, 'La politique devient un objet', 'Elle a maintenant un ARN, donc on peut la donner à plusieurs groupes ou rôles. Pour l\'instant, elle ne donne de droits à personne.'],
    'iam create-group': p => [`Elle demande un groupe nommé ${q(p('group-name'))}.`, 'Un groupe vide', 'Ni membre, ni droit. Un groupe sert à donner les mêmes politiques à plusieurs personnes.'],
    'iam attach-group-policy': p => [`Elle rattache ${q(last(p('policy-arn')))} à ${q(p('group-name'))}.`, 'Le groupe reçoit ses droits', 'Tous ses membres, présents et futurs, hériteront de cette politique.'],
    'iam detach-group-policy': p => [`Elle détache ${q(last(p('policy-arn')))} de ${q(p('group-name'))}.`, 'Le groupe perd ses droits', 'La politique existe toujours, mais les membres du groupe ne l\'ont plus. L\'effet est quasi immédiat.'],
    'iam list-attached-group-policies': p => [`Elle demande ce que reçoit le groupe ${q(p('group-name'))}.`, 'Les politiques du groupe', 'IAM lit la liste des politiques rattachées. Les membres reçoivent exactement celles-là.'],
    'iam add-user-to-group': p => [`Elle place ${q(p('user-name'))} dans ${q(p('group-name'))}.`, 'Un membre de plus', `${q(p('user-name'))} entre dans le groupe et hérite de ses droits, sans qu'on ait rien rattaché à son nom.`],
    'iam remove-user-from-group': p => [`Elle retire ${q(p('user-name'))} de ${q(p('group-name'))}.`, 'Un membre de moins', `${q(p('user-name'))} sort du groupe et perd ses droits. Le compte, lui, existe toujours.`],
    'iam get-group': (p, a) => [`Elle demande qui est dans ${q(p('group-name'))}.`, 'Les membres du groupe', `IAM lit la liste : ${a.res.Users.length ? list(a.res.Users.map(u => u.UserName)) : 'personne'}.`],
    'iam create-role': p => [`Elle envoie ${src(p('assume-role-policy-document'))} et le nom ${q(p('role-name'))}.`, 'Un rôle, sans mot de passe', 'Il porte sa politique de confiance : qui a le droit de l\'endosser. Il n\'a encore aucun droit sur les ressources.'],
    'iam get-role': p => [`Elle demande la fiche de ${q(p('role-name'))}.`, 'La fiche du rôle', 'IAM renvoie sa confiance et la durée maximale d\'une session.'],
    'iam put-role-policy': p => [`Elle écrit la politique ${q(p('policy-name'))} dans le rôle ${q(p('role-name'))}.`, 'Le rôle reçoit ses droits', 'La politique est en ligne : elle vit dans le rôle, et disparaîtra avec lui.'],
    'iam list-role-policies': p => [`Elle demande les politiques en ligne de ${q(p('role-name'))}.`, 'Les droits du rôle', 'IAM lit les noms des politiques écrites dans ce rôle. Pas celles qui lui sont rattachées de l\'extérieur.'],
    'iam delete-role': p => [`Elle demande de supprimer ${q(p('role-name'))}.`, 'Le rôle disparaît', 'Plus personne ne pourra l\'endosser.'],
    'iam simulate-custom-policy': (p, a) => ['Elle donne une politique et des actions à tester.', 'Un essai à blanc', `IAM évalue la politique sans rien exécuter : ${a.verdicts.map(v => `${q(v.a)} est ${v.d === 'allowed' ? 'autorisé' : v.d === 'explicitDeny' ? 'interdit par un Deny' : 'refusé, faute d\'Allow'}`).join(', ')}.`],

    's3api list-buckets': (p, a) => ['Elle demande tous les buckets du compte.', 'S3 fait la liste', `${nb(a.res.Buckets.length, 'bucket')} dans le compte. Le serveur envoie toujours la liste entière.`],
    's3api put-bucket-versioning': p => [`Elle change un réglage du bucket ${q(p('bucket'))}.`, 'Le bucket garde désormais tout', 'À partir de maintenant, écrire ou supprimer ajoute une version. Les anciennes restent dessous.'],
    's3api get-bucket-versioning': p => [`Elle demande le réglage de ${q(p('bucket'))}.`, 'Le réglage est lu', 'S3 dit si le versionnement est activé.'],
    's3api list-object-versions': (p, a) => { const v = (a.res.Versions || []).length, d = (a.res.DeleteMarkers || []).length; return [`Elle demande toutes les versions gardées dans ${q(p('bucket'))}.`, 'Tout ce que le bucket garde', v + d ? `${nb(v, 'version')}${d ? ` et ${nb(d, 'marqueur')} de suppression` : ''}. Une liste ordinaire ne les montrerait pas.` : 'Aucune version : rien n\'a encore été déposé.']; },
    's3api list-objects-v2': (p, a) => [`Elle demande les objets de ${q(p('bucket'))}.`, 'Les objets du bucket', a.res.Contents ? `${nb(a.res.Contents.length, 'objet')}, avec la taille et la date.` : 'Le bucket est vide.'],
    's3api head-object': p => [`Elle demande la fiche de ${q(p('key'))}.`, 'La fiche, sans le contenu', 'S3 renvoie la taille, le type et la date. L\'objet n\'est pas téléchargé.'],
    's3api delete-object': (p, a) => (a.gone && a.gone.d ? [`Elle vise une version précise de ${q(p('key'))} : le marqueur.`, 'On supprime le marqueur', 'Le marqueur de suppression est retiré. La version juste en dessous redevient la version courante.'] : p('version-id') ? [`Elle vise une version précise de ${q(p('key'))}.`, 'Une version est effacée', 'Avec un identifiant de version, la suppression est réelle et définitive.'] : [`Elle demande de supprimer ${q(p('key'))}.`, 'L\'objet est supprimé', 'S3 retire l\'objet, ou pose un marqueur si le bucket est versionné.']),
    's3api put-public-access-block': p => [`Elle pose quatre protections sur ${q(p('bucket'))}.`, 'Un verrou au-dessus de tout', 'Même si une politique ouvre le bucket par erreur, ce réglage l\'emporte : rien ne devient public.'],
    's3api get-public-access-block': p => [`Elle relit le blocage de ${q(p('bucket'))}.`, 'Les quatre protections', 'Deux visent les ACL, deux visent les politiques de bucket. Les quatre sont à `true`.'],
    's3api delete-public-access-block': p => [`Elle retire le blocage de ${q(p('bucket'))}.`, 'Le verrou est levé', 'Rien n\'est encore public. Mais une politique trop large pourrait désormais l\'ouvrir.'],
    's3api put-bucket-policy': (p, a) => { const l = [].concat(bkt(null, a, p).policy.Statement)[0]; return [`Elle envoie ${src(p('policy'))} au bucket ${q(p('bucket'))}.`, l.Effect === 'Deny' ? 'Une règle de refus' : 'Le bucket s\'ouvre', l.Effect === 'Deny' ? 'La politique vit maintenant dans le bucket. Toute demande qui n\'arrive pas en HTTPS est refusée, même si une autre règle l\'autorise.' : `\`"Principal": "*"\` avec \`Allow\` : n'importe qui sur Internet peut maintenant lire ces objets.`]; },
    's3api get-bucket-policy': p => [`Elle relit la politique de ${q(p('bucket'))}.`, 'La politique, telle quelle', 'S3 la renvoie comme un texte, à l\'intérieur du JSON. D\'où le second outil pour la lire.'],
    's3api delete-bucket-policy': p => [`Elle retire la politique de ${q(p('bucket'))}.`, 'La politique est retirée', 'Le bucket revient à la règle de base : seul ton compte y a accès, en HTTP comme en HTTPS.'],
    's3api put-bucket-lifecycle-configuration': p => [`Elle envoie ${src(p('lifecycle-configuration'))} au bucket ${q(p('bucket'))}.`, 'S3 fera le ménage seul', 'La règle est enregistrée. Chaque jour, S3 cherche les objets trop vieux du préfixe `logs/` et les supprime.'],
    's3api get-bucket-lifecycle-configuration': p => [`Elle relit les règles de ${q(p('bucket'))}.`, 'La règle en place', 'S3 renvoie son nom, son état et son délai.'],
    's3api delete-bucket-lifecycle': p => [`Elle retire les règles de ${q(p('bucket'))}.`, 'Plus de ménage automatique', 'Les journaux s\'accumuleront, et la facture avec.'],
    's3api put-bucket-encryption': p => [`Elle change un réglage du bucket ${q(p('bucket'))}.`, 'Tout sera chiffré à l\'arrivée', 'Chaque nouvel objet est chiffré avant d\'être écrit sur disque, et déchiffré à la lecture pour qui en a le droit.'],
    's3api get-bucket-encryption': p => [`Elle relit le chiffrement de ${q(p('bucket'))}.`, 'Le réglage est lu', '`AES256` : les clés sont gérées par S3, sans rien à faire de ton côté.'],
    's3api delete-bucket-encryption': p => [`Elle retire le réglage de chiffrement de ${q(p('bucket'))}.`, 'Le réglage est retiré', 'Sur le vrai AWS, S3 revient alors à son propre chiffrement par défaut : depuis 2023, tout nouvel objet est chiffré.'],
    's3api get-bucket-tagging': p => [`Elle demande les étiquettes de ${q(p('bucket'))}.`, 'Les étiquettes du bucket', 'De simples paires clé et valeur. Elles ne changent rien au fonctionnement du bucket.'],
    's3api put-bucket-tagging': p => [`Elle remplace les étiquettes de ${q(p('bucket'))}.`, 'Nouvelles étiquettes', 'La liste entière est remplacée : les anciennes étiquettes absentes de la commande sont perdues.'],

    'ec2 create-vpc': (p, a) => [`Elle réserve la plage ${q(p('cidr-block'))}.`, 'Un réseau à toi', `Le VPC ${id(a.res.Vpc.VpcId)} est créé. Vide et fermé : aucun sous-réseau, aucune sortie vers Internet.`],
    'ec2 describe-vpcs': (p, a) => ['Elle demande une description.', 'Les VPC visés', `${nb(a.res.Vpcs.length, 'VPC', 'VPC')} dans la réponse, avec la plage, l'état et les étiquettes.`],
    'ec2 delete-vpc': p => [`Elle demande de supprimer ${id(p('vpc-id'))}.`, 'Le VPC disparaît', 'Il était vide : ni sous-réseau, ni groupe de sécurité, ni passerelle. AWS accepte.'],
    'ec2 create-tags': (p, a) => [`Elle pose ${nb(a.P.tags.length, 'étiquette')} sur ${id(p('resources'))}.`, 'Un nom lisible', `L'étiquette \`Name\` s'affiche dans la console à la place de l'identifiant. Pour AWS, c'est une étiquette comme les autres.`],
    'ec2 create-subnet': p => [`Elle découpe ${q(p('cidr-block'))} dans la plage du VPC.`, 'Une tranche du VPC', `Ce sous-réseau vit dans une seule zone, ${q(p('availability-zone') || REGION + 'a')}. Sans route vers Internet, il est privé.`],
    'ec2 describe-subnets': (p, a) => ['Elle demande une description.', 'Les sous-réseaux', `${nb(a.res.Subnets.length, 'sous-réseau', 'sous-réseaux')} : chacun a sa plage et sa zone.`],
    'ec2 delete-subnet': p => [`Elle demande de supprimer ${id(p('subnet-id'))}.`, 'Le sous-réseau disparaît', 'Aucune instance n\'y tournait. Sa plage d\'adresses est de nouveau libre.'],
    'ec2 create-internet-gateway': () => ['Aucun paramètre : une passerelle est toujours la même.', 'Une passerelle, à côté', 'Elle existe, mais n\'est rattachée à aucun VPC. Elle ne sert encore à rien.'],
    'ec2 attach-internet-gateway': () => ['Elle désigne la passerelle et le VPC.', 'La passerelle se fixe au VPC', 'Le VPC a maintenant une porte vers Internet. Il manque encore le panneau qui y mène : la route.'],
    'ec2 detach-internet-gateway': () => ['Elle désigne la passerelle et le VPC.', 'La passerelle se détache', 'Le VPC n\'a plus de porte vers Internet.'],
    'ec2 create-route-table': p => [`Elle vise le VPC ${id(p('vpc-id'))}.`, 'Une table de routage', 'Elle naît avec une seule route : la plage du VPC reste dans le VPC. Impossible de la retirer.'],
    'ec2 create-route': p => [`Elle ajoute une ligne : ${q(p('destination-cidr-block'))}.`, 'La sortie vers Internet', '`0.0.0.0/0` veut dire « tout le reste ». Ce trafic partira vers la passerelle.'],
    'ec2 delete-route': p => [`Elle retire la ligne ${q(p('destination-cidr-block'))}.`, 'La sortie est coupée', 'Le sous-réseau associé redevient privé : la passerelle est toujours là, mais plus rien n\'y mène.'],
    'ec2 associate-route-table': () => ['Elle relie la table au sous-réseau.', 'Le sous-réseau devient public', 'Il suit maintenant cette table, donc il a un chemin vers Internet. C\'est cela, et rien d\'autre, qui le rend public.'],
    'ec2 describe-route-tables': () => ['Elle demande une table précise.', 'Deux lignes, lues de la plus précise à la plus large', 'Une adresse en `10.0.x.x` reste sur place. Toutes les autres partent vers la passerelle.'],
    'ec2 create-security-group': p => [`Elle demande un groupe nommé ${q(p('group-name'))}.`, 'Un pare-feu qui refuse tout', 'Aucune règle d\'entrée : rien ne passe. En sortie, tout est permis.'],
    'ec2 authorize-security-group-ingress': p => [`Elle ouvre le port ${p('port')} à ${q(p('cidr'))}.`, `Le port ${p('port')} s'ouvre`, p('cidr') === '0.0.0.0/0' ? 'La règle laisse entrer n\'importe quelle adresse sur ce port. Les autres ports restent fermés.' : `Seules les adresses de ${q(p('cidr'))} pourront entrer sur ce port.`],
    'ec2 revoke-security-group-ingress': p => [`Elle retire la règle du port ${p('port')}.`, `Le port ${p('port')} se referme`, 'L\'effet est immédiat. Sans règle qui l\'autorise, l\'entrée est de nouveau refusée.'],
    'ec2 describe-security-groups': (p, a) => ['Elle demande les règles du groupe.', 'Les règles d\'entrée', `${nb(a.res.SecurityGroups[0] ? a.res.SecurityGroups[0].IpPermissions.length : 0, 'port ouvert', 'ports ouverts').replace(/^0/, 'Aucun')}. Il n'y a jamais de règle « refuser » : ce qui n'est pas écrit est refusé.`],
    'ec2 run-instances': (p, a) => [`Elle demande ${nb(Number(p('count') || 1), 'instance')} de type ${q(p('instance-type') || 'm1.small')}.`, a.res.Instances.length > 1 ? 'Les instances démarrent' : 'L\'instance démarre', `AWS choisit une machine physique dans la zone, y copie l'image, et prend ${a.res.Instances.length > 1 ? 'pour chacune ' : ''}une adresse libre du sous-réseau : ${list(a.res.Instances.map(i => i.PrivateIpAddress))}.`],
    'ec2 describe-instances': (p, a) => { const L = a.res.Reservations.flatMap(r => r.Instances); return ['Elle demande une description.', 'L\'état, à cet instant', L.length ? `${nb(L.length, 'instance')} : ${[...new Set(L.map(i => q(i.State.Name)))].join(', ')}. Lire l'état ne change rien.` : 'Aucune instance ne correspond.']; },
    'ec2 describe-instance-status': (p, a) => ['Elle demande l\'état de santé.', 'La santé des instances', `${nb(a.res.InstanceStatuses.length, 'instance')} en service. Celles qui sont arrêtées ne sont pas listées.`],
    'ec2 stop-instances': (p, a, X) => [`Elle vise ${calls(X, p('instance-ids'))}.`, 'L\'instance s\'arrête', 'Le système s\'éteint, le disque reste. Plus de facture de calcul, mais le disque est toujours facturé.'],
    'ec2 start-instances': (p, a, X) => [`Elle vise ${calls(X, p('instance-ids'))}.`, 'L\'instance redémarre', 'AWS la relance, souvent sur une autre machine physique. L\'adresse privée est la même, l\'adresse publique change.'],
    'ec2 terminate-instances': (p, a, X) => [`Elle vise ${calls(X, p('instance-ids'))}.`, 'L\'instance est détruite', a.asg ? `Elle appartenait au groupe Auto Scaling ${q(a.asg)}. Le groupe voit qu'il en manque une, et en lance une autre.` : 'Son disque système part avec elle. Elle reste visible un moment, à l\'état `terminated`, puis disparaît.'],
    'ec2 modify-instance-attribute': (p, a, X) => [`Elle change un réglage de ${calls(X, p('instance-id'))}.`, a.P['disable-api-termination'] ? 'L\'instance est protégée' : 'La protection est levée', a.P['disable-api-termination'] ? 'Tant que ce réglage est actif, AWS refusera de la résilier.' : 'Elle peut de nouveau être résiliée.'],
    'ec2 create-volume': (p, a) => (p('snapshot-id') ? [`Elle part de l'instantané ${id(p('snapshot-id'))}.`, 'Un nouveau volume, déjà rempli', `Il naît avec les données de l'instantané : ${a.res.Size} Gio. L'ancien volume n'est pas touché.`] : [`Elle demande ${p('size')} Gio, de type ${q(p('volume-type') || 'gp2')}.`, 'Un disque, dans une zone', `Il est créé dans ${q(p('availability-zone'))}. Seule une instance de cette zone pourra s'en servir.`]),
    'ec2 describe-volumes': (p, a) => ['Elle demande une description.', 'Le volume, vu par AWS', a.res.Volumes.length ? '`available` : il n\'est rattaché à aucune instance. Il est facturé quand même.' : 'Aucun volume ne correspond.'],
    'ec2 delete-volume': p => [`Elle demande de supprimer ${id(p('volume-id'))}.`, 'Le volume est effacé', 'Les données sont perdues. L\'instantané, s\'il existe, n\'est pas touché : il vit à part.'],
    'ec2 modify-volume': (p, a, X) => [`Elle demande ${p('size')} Gio.`, 'Le volume grandit', `De ${X.state.r['vo:' + p('volume-id')].size} à ${p('size')} Gio, sans l'arrêter. Il faut encore agrandir le système de fichiers, depuis l'instance.`],
    'ec2 create-snapshot': p => [`Elle photographie ${id(p('volume-id'))}.`, 'Une photo du disque', 'Le contenu est copié à cet instant, et rangé hors de la zone. Le prochain instantané ne copiera que les différences.'],
    'ec2 describe-snapshots': () => ['Elle demande un instantané précis.', 'L\'instantané est prêt', '`completed` : la copie est terminée. On peut s\'en servir pour créer un volume, dans n\'importe quelle zone de la région.'],
    'ec2 delete-snapshot': p => [`Elle demande de supprimer ${id(p('snapshot-id'))}.`, 'L\'instantané est effacé', 'Les volumes créés à partir de lui continuent de vivre.'],
    'ec2 create-launch-template': p => [`Elle enregistre un moule nommé ${q(p('launch-template-name'))}.`, 'Le moule est prêt', 'Il dit quelle image et quel type utiliser. Aucune instance n\'est lancée : le groupe s\'en servira.'],

    'dynamodb create-table': (p, a) => [`Elle demande une table ${q(p('table-name'))}.`, 'Une table, et sa clé', a.S.r['tb:' + p('table-name')].keys.length > 1 ? `${q(a.S.r['tb:' + p('table-name')].keys[0][0])} regroupe, ${q(a.S.r['tb:' + p('table-name')].keys[1][0])} classe. À eux deux, ils désignent un seul élément.` : `Seule la clé ${q(a.S.r['tb:' + p('table-name')].keys[0][0])} est déclarée. Les autres champs sont libres, élément par élément.`],
    'dynamodb put-item': (p, a, X) => [`Elle envoie un élément pour ${q(p('table-name'))}.`, a.over ? 'L\'élément est remplacé' : 'L\'élément est rangé', a.over ? `La clé ${q(pk(X, p, 'item'))} existait déjà. \`put-item\` remplace l'élément entier, sans prévenir.` : `Sa clé, ${q(pk(X, p, 'item'))}, décide de l'endroit où DynamoDB le range.`],
    'dynamodb get-item': (p, a, X) => [`Elle donne la clé complète : ${q(pk(X, p))}.`, a.hit.length ? 'Droit au but' : 'Rien sous cette clé', a.hit.length ? 'Avec la clé, DynamoDB va directement au bon endroit. Un seul élément est lu, quelle que soit la taille de la table.' : 'La clé n\'existe pas. DynamoDB ne renvoie pas d\'erreur : la réponse est simplement vide.'],
    'dynamodb delete-item': (p, a, X) => [`Elle donne la clé ${q(pk(X, p))}.`, 'L\'élément est retiré', 'S\'il n\'existait pas, DynamoDB aurait répondu exactement pareil.'],
    'dynamodb update-item': (p, a, X) => [`Elle vise ${q(pk(X, p))} et décrit le changement.`, 'Un seul champ change', `${q(p('update-expression'))} : DynamoDB modifie ce champ sur place, sans que tu aies à relire l'élément.`],
    'dynamodb scan': (p, a) => ['Elle ne donne aucune clé.', 'Toute la table est lue', !a.scanned ? 'La table est vide : il n\'y a rien à lire.' : `DynamoDB lit ${a.scanned > 1 ? `les ${a.scanned} éléments, un par un` : 'le seul élément présent'}.${p('filter-expression') ? ` Le filtre n'en garde que ${a.hit.length}, mais les ${a.scanned} lectures sont facturées.` : ' Sur une grande table, c\'est lent et cher.'}`],
    'dynamodb query': (p, a, X) => ['Elle donne la clé de partition.', 'Une seule partition est lue', a.hit.length ? `DynamoDB lit ${list(itemOf(X, a, p))}, et ignore le reste de la table.` : 'Aucun élément ne correspond à cette clé.'],
    'dynamodb describe-table': p => [`Elle demande la fiche de ${q(p('table-name'))}.`, 'La fiche de la table', 'Son état, sa clé, et un nombre approximatif d\'éléments.'],
    'dynamodb delete-table': p => [`Elle demande de supprimer ${q(p('table-name'))}.`, 'La table disparaît', 'Avec tous ses éléments, et sans demander confirmation.'],

    'sqs create-queue': (p, a) => { const f = a.S.r['qu:' + p('queue-name')]; return [`Elle demande une file nommée ${q(p('queue-name'))}.`, f.dlq ? 'Une file, avec une issue de secours' : 'Une file vide', f.dlq ? `Un message reçu ${f.max} fois sans être supprimé partira dans ${q(f.dlq)}.` : `Elle attend des messages. Un message lu y restera caché ${nb(f.vis, 'seconde')}.`]; },
    'sqs list-queues': (p, a) => ['Elle demande les files de cette région.', a.res.QueueUrls ? 'Les files de la région' : 'Aucune file ici', a.res.QueueUrls ? `${nb(a.res.QueueUrls.length, 'file')} : ${list(a.res.QueueUrls.map(last))}. Les files d'une autre région n'apparaissent pas.` : `Dans ${q(a.region)}, il n'y a rien. Une file créée ailleurs y est invisible : ce n'est pas une erreur, juste une réponse vide.`],
    'sqs get-queue-url': p => [`Elle donne le nom ${q(p('queue-name'))}.`, 'Du nom à l\'adresse', 'Toutes les opérations SQS demandent l\'URL de la file, pas son nom. La voici.'],
    'sqs get-queue-attributes': (p, a) => ['Elle demande des informations sur la file.', 'La file se décrit', a.res.Attributes && a.res.Attributes.ApproximateNumberOfMessages !== undefined ? `${nb(Number(a.res.Attributes.ApproximateNumberOfMessages), 'message visible', 'messages visibles')}${a.res.Attributes.ApproximateNumberOfMessagesNotVisible !== undefined ? `, ${a.res.Attributes.ApproximateNumberOfMessagesNotVisible} en cours de traitement` : ''}. AWS dit « approximatif » : la file est répartie sur plusieurs serveurs.` : 'L\'ARN de la file sert à la désigner dans une politique ou une redirection.'],
    'sqs send-message': p => [`Elle porte un message : « ${cut(p('message-body'), 40)} ».`, 'Le message attend', 'Il est rangé dans la file. Personne n\'a besoin d\'être là pour le recevoir : il attendra, 4 jours par défaut.'],
    'sqs receive-message': (p, a) => ['Elle demande un message disponible.', a.got.length ? 'Lu, mais pas supprimé' : 'Aucun message visible', a.dead ? `Le message avait déjà atteint sa limite de réceptions. SQS le déplace dans ${q(a.dead)}, et la file ne rend rien.` : a.got.length ? `SQS donne le message, puis le cache aux autres pendant ${nb(a.S.r['qu:' + a.q].vis, 'seconde')}. S'il n'est pas supprimé d'ici là, il réapparaîtra.` : a.hidden ? 'Il y a bien un message, mais il est encore caché : quelqu\'un est censé le traiter. SQS répond comme si la file était vide.' : 'La file est vide. SQS répond aussitôt, sans rien.'],
    'sqs delete-message': () => ['Elle donne le reçu de la dernière lecture.', 'Le travail est terminé', 'Le message est retiré pour de bon. C\'est le consommateur qui le demande, une fois son travail réussi.'],
    'sqs purge-queue': () => ['Elle vise la file entière.', 'La file est vidée', 'Tous les messages sont effacés, lus ou non.'],
    'sqs delete-queue': (p, a) => [`Elle vise la file ${q(a.q)}.`, 'La file disparaît', 'Avec les messages qu\'elle contenait encore.'],
    'sns create-topic': p => [`Elle demande un sujet nommé ${q(p('name'))}.`, 'Un sujet, sans abonné', 'Un message publié maintenant ne serait reçu par personne, et serait perdu : un sujet ne garde rien.'],
    'sns subscribe': p => [`Elle abonne ${q(last(p('notification-endpoint')))} au sujet.`, 'La file est abonnée', 'Tout message publié sur le sujet sera désormais copié dans cette file.'],
    'sns publish': (p, a) => [`Elle publie « ${cut(p('message'), 40)} ».`, a.fan.length ? 'Une copie pour chaque abonné' : 'Personne n\'écoute', a.fan.length ? `SNS pousse le message vers ${list(a.fan)}. Lui-même n'en garde aucune copie.` : 'Le sujet n\'a aucun abonné. Le message est accepté, puis perdu.'],
    'sns list-subscriptions-by-topic': (p, a) => ['Elle demande les abonnés du sujet.', 'Les abonnés', `${nb(a.res.Subscriptions.length, 'abonné')} à ce sujet.`],

    'logs create-log-group': p => [`Elle demande un groupe ${q(p('log-group-name'))}.`, 'Un groupe de journaux', 'Un par application. C\'est lui qui porte la rétention et les droits.'],
    'logs create-log-stream': p => [`Elle ajoute un flux ${q(p('log-stream-name'))}.`, 'Un flux par source', 'Les lignes de cette instance iront dans ce flux, dans l\'ordre.'],
    'logs put-log-events': (p, a) => [`Elle envoie ${nb(a.P['log-events'].length, 'événement')}.`, 'Les lignes arrivent', 'Chaque ligne porte son heure, en millisecondes. Même si l\'instance disparaît, elles restent ici.'],
    'logs filter-log-events': (p, a) => [p('filter-pattern') ? `Elle cherche ${q(p('filter-pattern'))} dans tout le groupe.` : 'Elle demande toutes les lignes du groupe.', 'La recherche se fait chez AWS', a.hit.length ? `${nb(a.hit.length, 'ligne')} sur ${a.S.r['lg:' + p('log-group-name')].ev.length}. Les autres ne sont même pas téléchargées.` : 'Aucune ligne ne contient ce motif.'],
    'logs put-retention-policy': p => [`Elle fixe ${DAYS(p('retention-in-days'))}.`, 'Une date de péremption', `Passé ${DAYS(p('retention-in-days'))}, CloudWatch efface les lignes tout seul. Avant, elles étaient gardées pour toujours.`],
    'logs delete-log-group': p => [`Elle vise ${q(p('log-group-name'))}.`, 'Le groupe disparaît', 'Avec ses flux et toutes ses lignes.'],
    'logs tail': () => ['Elle demande les dernières lignes.', 'Le journal est lu', 'Lambda écrit seule dans ce groupe. Chaque appel y laisse une ligne `REPORT` : durée, mémoire, facturation.'],
    'cloudwatch put-metric-data': p => [`Elle envoie une mesure : ${p('value')}.`, 'Un point de plus', `CloudWatch le range sous ${q(p('namespace') + ' / ' + p('metric-name'))}. La métrique naît avec sa première mesure.`],
    'cloudwatch list-metrics': (p, a) => ['Elle demande les métriques connues.', 'Les métriques existantes', `${nb(a.res.Metrics.length, 'métrique')}. CloudWatch donne les noms, pas les valeurs.`],
    'cloudwatch put-metric-alarm': (p, a, X) => [`Elle décrit une alarme : seuil ${p('threshold')}.`, X.state.r['al:' + p('alarm-name')] ? 'L\'alarme est réglée autrement' : 'Une alarme surveille la métrique', X.state.r['al:' + p('alarm-name')] ? 'Même nom, donc même alarme : ses réglages sont remplacés.' : `Toutes les ${p('period')} secondes, CloudWatch calcule la valeur et la compare au seuil. Il n'a encore rien évalué.`],
    'cloudwatch describe-alarms': (p, a) => ['Elle demande une description.', 'L\'alarme, telle qu\'elle est réglée', a.res.MetricAlarms.length ? `Son seuil, son calcul et son état du moment : ${q(a.res.MetricAlarms[0].StateValue)}.` : 'Aucune alarme ne correspond.'],
    'cloudwatch set-alarm-state': p => [`Elle force l'état ${q(p('state-value'))}.`, p('state-value') === 'ALARM' ? 'L\'alarme sonne, pour de faux' : 'L\'état est forcé', 'Pratique pour tester la suite : le message, l\'astreinte. À la prochaine évaluation, CloudWatch remettra l\'état réel.'],
    'cloudwatch delete-alarms': () => ['Elle vise une alarme.', 'L\'alarme disparaît', 'La métrique, elle, continue de recevoir des mesures.'],

    'ssm put-parameter': (p, a, X) => { const old = X.state.r['pa:' + p('name')], S = a.S.r['pa:' + p('name')].type === 'SecureString'; return [`Elle range une valeur sous ${q(p('name'))}.`, old ? 'Une nouvelle version' : S ? 'La valeur est chiffrée' : 'Le paramètre est rangé', old ? `La valeur est remplacée, et le numéro de version passe à ${a.res.Version}. Les anciennes restent consultables.` : S ? '`SecureString` : KMS chiffre la valeur avant de la ranger. Sur le disque d\'AWS, elle est illisible.' : 'Un nom en forme de chemin, une valeur en clair. N\'importe quelle application autorisée peut la lire.']; },
    'ssm get-parameter': (p, a, X) => { const S = X.state.r['pa:' + p('name')].type === 'SecureString', w = !!a.P['with-decryption']; return [`Elle demande ${q(p('name'))}${w ? ', déchiffré' : ''}.`, S ? w ? 'KMS déchiffre' : 'Elle reste illisible' : 'La valeur est lue', S ? w ? '`--with-decryption` : AWS vérifie aussi ton droit sur la clé KMS, puis déchiffre la valeur.' : 'Sans `--with-decryption`, AWS rend la valeur telle qu\'elle est rangée : chiffrée.' : 'Rien n\'est chiffré : la valeur arrive en clair.']; },
    'ssm get-parameters-by-path': (p, a) => [`Elle demande tout ce qui est sous ${q(p('path'))}.`, 'Tout un dossier d\'un coup', `${nb(a.res.Parameters.length, 'paramètre')}. Une application charge ainsi sa configuration en un seul appel.`],
    'ssm get-parameter-history': (p, a) => [`Elle demande le passé de ${q(p('name'))}.`, 'Toutes les versions', `${nb(a.res.Parameters.length, 'version')} : chaque écriture est gardée.`],
    'ssm delete-parameter': p => [`Elle vise ${q(p('name'))}.`, 'Le paramètre disparaît', 'Sans délai, contrairement à Secrets Manager.'],
    'secretsmanager create-secret': p => [`Elle confie un secret nommé ${q(p('name'))}.`, 'Le secret est mis au coffre', 'Il est chiffré avec KMS et reçoit une première version, étiquetée `AWSCURRENT`.'],
    'secretsmanager put-secret-value': p => [`Elle envoie une nouvelle valeur pour ${q(p('secret-id'))}.`, 'Les étiquettes glissent', 'La nouvelle version devient `AWSCURRENT`. L\'ancienne passe à `AWSPREVIOUS` : elle dépanne si tout n\'a pas encore basculé.'],
    'secretsmanager get-secret-value': (p) => [`Elle demande ${p('version-stage') ? `la version ${q(p('version-stage'))} de ` : ''}${q(p('secret-id'))}.`, 'Le coffre s\'ouvre un instant', 'AWS vérifie ton droit, déchiffre, et note la lecture dans CloudTrail : qui, quand, quel secret.'],
    'secretsmanager list-secret-version-ids': p => [`Elle demande les versions de ${q(p('secret-id'))}.`, 'Les versions et leurs étiquettes', 'Une application demande toujours `AWSCURRENT` : elle n\'a pas à connaître les numéros de version.'],
    'secretsmanager delete-secret': (p, a) => (a.P['force-delete-without-recovery'] ? [`Elle vise ${q(p('secret-id'))}, sans délai.`, 'Effacé tout de suite', 'Aucun retour possible. À réserver aux essais.'] : [`Elle vise ${q(p('secret-id'))}.`, 'Condamné, pas encore effacé', `Le secret ne peut plus être lu, mais il reste récupérable pendant ${DAYS(p('recovery-window-in-days') || 30)}.`]),
    'secretsmanager restore-secret': p => [`Elle demande de sauver ${q(p('secret-id'))}.`, 'La suppression est annulée', 'Le délai n\'était pas écoulé : le secret redevient lisible, avec toutes ses versions.'],
    'kms create-key': () => ['Elle demande une nouvelle clé.', 'Une clé qui ne sortira jamais', 'KMS la fabrique dans son matériel protégé. Tu reçois son identifiant, pas la clé elle-même.'],
    'kms describe-key': () => ['Elle demande la fiche de la clé.', 'La fiche de la clé', 'Son état et son usage. Jamais son contenu.'],
    'kms create-alias': p => [`Elle donne un nom : ${q(p('alias-name'))}.`, 'Un nom pour la clé', 'L\'alias pointe vers la clé. On pourra le faire pointer vers une autre, sans changer les applications.'],
    'kms encrypt': p => [`Elle envoie un texte à chiffrer avec ${q(cut(p('key-id'), 24))}.`, 'Le texte entre, le chiffré ressort', 'La clé ne bouge pas : c\'est le texte qui va jusqu\'à elle. Le résultat contient aussi l\'identifiant de la clé.'],
    'kms decrypt': () => ['Elle envoie le texte chiffré, sans dire quelle clé.', 'KMS retrouve la clé', 'Son identifiant est écrit dans le texte chiffré. KMS vérifie ton droit `kms:Decrypt`, puis rend le texte clair.'],
    'kms disable-key': () => ['Elle vise la clé.', 'La clé est désactivée', 'Plus aucun chiffrement ni déchiffrement avec elle. C\'est réversible : le bon test avant une suppression.'],
    'kms enable-key': () => ['Elle vise la clé.', 'La clé est réactivée', 'Elle sert à nouveau, comme avant.'],
    'kms schedule-key-deletion': p => ['Elle vise la clé.', 'Un compte à rebours', `La clé sera détruite dans ${DAYS(p('pending-window-in-days') || 30)}. D'ici là, elle ne sert plus, mais on peut encore annuler.`],
    'kms cancel-key-deletion': () => ['Elle vise la clé.', 'La clé est sauvée', 'Le compte à rebours s\'arrête. Elle revient désactivée : il faut encore la réactiver.'],
    'kms enable-key-rotation': () => ['Elle vise la clé.', 'La clé se renouvellera seule', 'Une fois par an, KMS change son contenu et garde les anciens pour pouvoir déchiffrer. L\'identifiant ne change pas.'],
    'kms get-key-rotation-status': () => ['Elle demande si la rotation est active.', 'Le réglage est lu', 'KMS répond par oui ou par non.'],

    'cloudformation validate-template': p => [`Elle envoie ${src(p('template-body'))}.`, 'Le modèle est relu', 'CloudFormation vérifie que le texte est bien formé. Il ne crée rien, et ne garantit pas que la création réussira.'],
    'cloudformation create-stack': (p, a) => { const R = a.S.r['st:' + p('stack-name')].res; return [`Elle envoie ${src(p('template-body'))}, pour une pile ${q(p('stack-name'))}.`, 'La pile crée tout le reste', `CloudFormation lit le modèle et crée ${list(R.map(r => r.n))} à ta place. Si l'une échoue, il défait les autres.`]; },
    'cloudformation update-stack': () => ['Elle envoie un modèle.', 'La pile s\'ajuste', 'CloudFormation compare l\'ancien et le nouveau modèle, et ne touche qu\'aux différences.'],
    'cloudformation describe-stacks': (p, a) => ['Elle demande où en est la pile.', 'L\'état de la pile', `${q(a.res.Stacks[0].StackStatus)} : toutes les ressources sont prêtes.`],
    'cloudformation list-stack-resources': (p, a) => ['Elle demande ce que la pile contient.', 'Ce que la pile possède', `${nb(a.res.StackResourceSummaries.length, 'ressource')}. Le nom du modèle est relié au nom réel.`],
    'cloudformation delete-stack': (p, a, X) => { const s = X.state.r['st:' + p('stack-name')]; return [`Elle vise la pile ${q(p('stack-name'))}.`, s ? 'Tout part ensemble' : 'Rien à supprimer', s ? `La pile sait ce qu'elle a créé : ${list(s.res.map(r => r.n))} disparaissent avec elle. Rien n'est oublié.` : 'Aucune pile ne porte ce nom. CloudFormation ne le signale pas comme une erreur.']; },
    'route53 create-hosted-zone': p => [`Elle demande une zone pour ${q(p('name'))}.`, 'Une zone, et ses serveurs', 'Route 53 crée la zone et lui attribue quatre serveurs de noms. Tant que le registraire ne les connaît pas, personne ne la consulte.'],
    'route53 change-resource-record-sets': (p, a) => { const [, z] = Object.entries(a.S.r).find(([k]) => k === 'zo:' + p('hosted-zone-id').split('/').pop()), r = z.rec[z.rec.length - 1]; return ['Elle envoie un lot de changements.', 'L\'enregistrement est écrit', r ? `${q(r.n)} mène maintenant à ${q(r.v.join(', '))}. La réponse \`PENDING\` veut dire : accepté, en cours de diffusion.` : 'Le lot est appliqué d\'un seul tenant : tout, ou rien.']; },
    'route53 list-resource-record-sets': (p, a) => ['Elle demande tout le contenu de la zone.', 'Le contenu de la zone', `${nb(a.res.ResourceRecordSets.length, 'enregistrement')}, dont \`NS\` et \`SOA\`, créés avec la zone.`],
    'route53 list-hosted-zones': (p, a) => ['Elle demande les zones du compte.', 'Les zones du compte', `${nb(a.res.HostedZones.length, 'zone')}.`],
    'route53 delete-hosted-zone': () => ['Elle vise la zone.', 'La zone disparaît', 'Il ne restait que `NS` et `SOA` : Route 53 accepte.'],
    'resourcegroupstaggingapi get-resources': (p, a) => [`Elle cherche une étiquette : ${list(a.P['tag-filters'].map(f => f.replace(/^Key=/, '').replace(',Values=', '=')))}.`, 'La recherche traverse les services', `${a.res.ResourceTagMappingList.length ? `${nb(a.res.ResourceTagMappingList.length, 'ressource')} ${a.res.ResourceTagMappingList.length > 1 ? 'portent' : 'porte'} ${a.P['tag-filters'].length > 1 ? 'ces étiquettes' : 'cette étiquette'}` : 'Aucune ressource ne porte cette étiquette'}. ${a.res.ResourceTagMappingList.length ? 'Peu importe que ce soit un bucket ou une file.' : 'Les majuscules comptent, dans la clé comme dans la valeur.'}`],
    'elbv2 create-target-group': p => [`Elle décrit des cibles : ${p('protocol')}, port ${p('port')}.`, 'Un groupe de serveurs, encore vide', `Il sait comment les tester : demander ${q(p('health-check-path') || '/')} et attendre une bonne réponse. Personne n'y est inscrit.`],
    'elbv2 describe-target-groups': () => ['Elle demande une description.', 'Les groupes cibles', 'Le port, le protocole et la page testée.'],
    'elbv2 create-load-balancer': (p, a) => [`Elle demande un répartiteur dans ${a.P.subnets.length} sous-réseaux.`, 'À cheval sur deux zones', 'AWS place le répartiteur dans chaque zone. Si l\'une tombe, l\'autre continue de répondre sous le même nom.'],
    'elbv2 describe-load-balancers': () => ['Elle demande une description.', 'Le répartiteur, vu par AWS', '`application` : il lit le HTTP. `internet-facing` : il est joignable depuis Internet.'],
    'elbv2 create-listener': p => [`Elle lui fait écouter le port ${p('port')}.`, 'Le répartiteur écoute', `Une demande qui arrive sur le port ${p('port')} est transmise au groupe cible. Sans écouteur, il ignorait tout.`],
    'elbv2 describe-target-health': (p, a) => ['Elle demande la santé des cibles.', 'Personne à qui transmettre', a.res.TargetHealthDescriptions.length ? `${nb(a.res.TargetHealthDescriptions.length, 'cible')} inscrite.` : 'Aucun serveur n\'est inscrit. Un visiteur recevrait une erreur 503.'],
    'lambda create-function': p => [`Elle envoie ${src(p('zip-file'))} et ses réglages.`, 'Du code rangé, rien qui tourne', `AWS garde l'archive et attend un événement. ${p('memory-size') ? '' : 'Sans précision, la fonction a 128 Mo et 3 secondes. '}Au repos, elle ne coûte rien.`],
    'lambda get-function-configuration': () => ['Elle demande les réglages.', 'Les réglages', 'Langage, mémoire, durée maximale et rôle.'],
    'lambda invoke': (p, a) => [`Elle porte un événement : ${q(cut(p('payload') || '{}', 40))}.`, a.cold ? 'Démarrage à froid' : 'Une copie est déjà prête', a.cold ? 'Aucune copie n\'attend. AWS prépare un environnement, y charge le code, puis lance la fonction avec l\'événement.' : 'L\'environnement du dernier appel est encore chaud. La fonction démarre tout de suite.'],
    'lambda update-function-configuration': (p, a) => ['Elle change les réglages.', 'Plus de mémoire, plus de processeur', `${a.res.MemorySize} Mo et ${a.res.Timeout} secondes au plus. Les copies en place sont remplacées : le prochain appel sera un démarrage à froid.`],
    'lambda put-function-concurrency': p => [`Elle réserve ${nb(Number(p('reserved-concurrent-executions')), 'copie')}.`, Number(p('reserved-concurrent-executions')) ? 'Un plafond' : 'La fonction est coupée', Number(p('reserved-concurrent-executions')) ? `Jamais plus de ${p('reserved-concurrent-executions')} copies en même temps. Au-delà, les appels sont refusés. Ces copies sont aussi retirées aux autres fonctions.` : 'À 0, aucun appel ne passe. C\'est l\'interrupteur d\'urgence d\'une fonction qui s\'emballe.'],
    'lambda delete-function-concurrency': () => ['Elle retire la limite.', 'Plus de plafond', 'La fonction partage de nouveau la capacité du compte.'],
    'autoscaling create-auto-scaling-group': (p, a) => [`Elle demande entre ${p('min-size')} et ${p('max-size')} instances.`, 'Le groupe lance ses instances', `Il en veut ${a.S.r['as:' + p('auto-scaling-group-name')].want} et n'en a aucune : il les lance lui-même, une par zone.`],
    'autoscaling describe-auto-scaling-groups': (p, a) => ['Elle demande une description.', 'Le groupe et ses instances', a.res.AutoScalingGroups.length ? `${nb(a.res.AutoScalingGroups[0].Instances.length, 'instance')} \`InService\` : autant que souhaité.` : 'Aucun groupe.'],
    'autoscaling set-desired-capacity': (p, a, X) => { const w = X.state.r['as:' + p('auto-scaling-group-name')].want, n = Number(p('desired-capacity')); return [`Elle demande ${nb(n, 'instance')}.`, n > w ? 'Le groupe s\'agrandit' : n < w ? 'Le groupe se réduit' : 'Rien à faire', n > w ? `Il en manque ${n - w} : le groupe les lance à partir du modèle, en équilibrant les zones.` : n < w ? `Il y en a ${w - n} de trop : le groupe les résilie.` : 'Le groupe a déjà ce nombre d\'instances.']; },
    'autoscaling update-auto-scaling-group': () => ['Elle change les bornes du groupe.', 'De nouvelles bornes', 'Le groupe ajuste aussitôt son nombre d\'instances s\'il sort des limites.'],
    'autoscaling put-scaling-policy': (p, a) => ['Elle fixe un objectif, pas un nombre.', 'Un thermostat', `Le groupe vise ${a.S.r['as:' + p('auto-scaling-group-name')].goal} % de processeur en moyenne. Deux alarmes CloudWatch sont créées pour lui : une pour monter, une pour descendre.`],
    'ecs create-cluster': p => [`Elle demande un cluster ${q(p('cluster-name') || 'default')}.`, 'Un cluster vide', 'Juste un nom pour regrouper des services. Aucune machine n\'est lancée, donc rien n\'est facturé.'],
    'ecs register-task-definition': (p, a) => [`Elle décrit une tâche ${q(p('family'))}.`, 'La recette du conteneur', `Révision ${a.res.taskDefinition.revision}. Une définition ne se modifie pas : on en enregistre une nouvelle, numérotée.`],
    'ecs create-service': (p, a) => [`Elle demande ${nb(Number(p('desired-count')), 'copie')} de la tâche.`, 'Le service lance ses tâches', `Il en veut ${p('desired-count')}, il en a 0. ${p('launch-type') === 'FARGATE' ? 'Fargate trouve la place sans que tu voies de machine. ' : ''}La réponse part avant qu'elles soient prêtes : \`runningCount\` vaut 0.`],
    'ecs update-service': (p, a, X) => { const w = ((X.state.r['cl:' + p('cluster')] || { sv: {} }).sv[p('service')] || {}).want, n = Number(p('desired-count')); return [`Elle demande ${nb(n, 'copie')} au lieu de ${w}.`, n > w ? 'Le service grandit' : n < w ? 'Le service se réduit' : 'Rien ne change', n > w ? `Il lance ${nb(n - w, 'tâche')} de plus, à partir de la même définition.` : n < w ? `Il arrête ${nb(w - n, 'tâche')}. ${n ? '' : 'À zéro, le service existe encore, mais ne coûte plus rien.'}`.trim() : 'Le nombre voulu est le même.']; },
    'ecs describe-services': () => ['Elle demande où en est le service.', 'Voulu et réel', 'Le service compare en permanence `desiredCount` et `runningCount`, et corrige l\'écart.'],
    'ecs delete-service': () => ['Elle vise le service.', 'Le service disparaît', 'Ses tâches sont arrêtées avec lui.'],
    'ecs delete-cluster': () => ['Elle vise le cluster.', 'Le cluster disparaît', 'Il ne contenait plus aucun service.'],
    'eks update-kubeconfig': (p) => [`Elle demande l'adresse du cluster ${q(p('name'))}.`, 'Une adresse, écrite chez toi', '`kubectl` lit ce fichier. Il saura désormais joindre ce cluster, avec ton identité AWS.']
  };
  // aws s3 : les commandes de haut niveau
  const S3 = {
    mb: a => [`Elle demande un bucket nommé ${q(a.free[0].slice(5))}.`, 'Le bucket est créé', 'Le nom est désormais pris, pour tous les comptes AWS du monde. Le contenu, lui, reste dans la région choisie.'],
    ls: (a, X) => (a.op === 'ListBuckets' ? ['Elle demande tous les buckets du compte.', 'S3 fait la liste', a.out ? `${nb(a.out.trim().split('\n').length, 'bucket')} dans le compte.` : 'Aucun bucket dans ce compte. La réponse est vide, et ce n\'est pas une erreur.'] : [`Elle demande ce que contient ${q(a.free[0].slice(5))}.`, a.out ? 'Les objets du bucket' : 'Le bucket paraît vide', a.out ? 'S3 renvoie les clés, les tailles et les dates. Le `/` n\'est qu\'un caractère du nom.' : Object.keys((a.S.r[a.keys[0]] || { objs: {} }).objs).length ? 'Rien n\'est listé : un marqueur cache l\'objet. Ses versions sont pourtant toujours là.' : 'Aucun objet n\'est listé.']),
    cp: a => { const m = a.moves[0]; return m.kind === 'upload' ? [`Elle envoie ${m.from === 'clavier' ? 'un texte' : q(m.from.replace('./', ''))} vers S3.`, 'L\'objet est rangé', `Son nom complet est ${q(m.to.replace(/^s3:\/\/[^/]+\//, ''))}. S3 en garde plusieurs copies, dans des bâtiments différents.`] : [`Elle demande ${q(m.from.replace(/^s3:\/\/[^/]+\//, ''))}.`, 'L\'objet revient', m.to === 'écran' ? 'S3 envoie le contenu, et le terminal l\'affiche au lieu de l\'écrire dans un fichier.' : `Le contenu est écrit dans ${q(m.to.replace('./', ''))}. L'original reste dans le bucket.`]; },
    rm: (a, X) => { const b = X.state.r[a.keys[0]] || {}; return b.ver ? ['Elle demande de supprimer un objet.', 'Caché, pas effacé', 'Le bucket est versionné : S3 pose un marqueur de suppression par-dessus. Les versions restent dessous, intactes.'] : [`Elle demande de supprimer ${nb(a.moves.length || 1, 'objet')}.`, 'L\'objet est effacé', 'Sans versionnement, c\'est définitif : S3 n\'a pas de corbeille.']; },
    rb: a => ['Elle demande de supprimer le bucket.', 'Le bucket disparaît', a.P.force ? '`--force` a d\'abord effacé tous les objets, un par un. Puis le bucket vide a pu être supprimé.' : 'Il était vide : S3 accepte. Son nom redevient libre pour tout le monde.'],
    sync: a => ['Elle demande d\'abord la liste des objets du bucket.', 'Comparer, puis copier', '']
  };
  function meaning(X, a) {
    const p = n => (a.P[n] || [])[0];
    if (a.svc === 's3') return a.name === 'presign' ? ['', '', ''] : S3[a.name](a, X);
    return (OPS[`${a.svc} ${a.name}`] || (() => ['Elle suit le même chemin que les autres.', 'AWS exécute l\'opération', 'L\'état des ressources est à jour dans la scène.']))(p, a, X);
  }

  // --- Les refus ---
  const ERR = {
    AccessDenied: (a, X) => (a.svc === 'sts' ? ['Le rôle ne s\'ouvre pas', 'Aucun rôle de ce nom ne te fait confiance. AWS ne dit pas s\'il existe : ce serait déjà un renseignement.'] : ['Le verrou l\'emporte', 'Cette politique rendrait le bucket public. Le blocage de l\'accès public la refuse, même si tu en as le droit.']),
    EntityAlreadyExists: () => ['Ce nom est déjà pris', 'Dans un compte, deux utilisateurs, groupes, rôles ou politiques ne peuvent pas porter le même nom.'],
    NoSuchEntity: () => ['Introuvable', 'IAM ne connaît rien sous ce nom dans ce compte. Vérifie l\'orthographe, et le numéro de compte dans l\'ARN.'],
    DeleteConflict: a => ['Encore attaché', a.name === 'delete-role' ? 'Le rôle porte encore des politiques. Il faut les retirer d\'abord : IAM ne les efface pas à ta place.' : 'L\'utilisateur a encore une clé, un groupe ou une politique. Il faut les retirer d\'abord, un par un.'],
    LimitExceeded: () => ['Deux clés au plus', 'Un utilisateur ne peut pas avoir plus de deux clés : de quoi en remplacer une sans coupure, pas davantage.'],
    ValidationError: (a) => (a.svc === 'sts' ? ['Trop long', 'Le rôle limite ses sessions à une heure. On ne peut pas demander plus que ce maximum.'] : a.svc === 'autoscaling' ? /max value/.test(a.err.msg) ? ['Au-delà du maximum', 'Le maximum protège ta facture : le groupe refuse d\'aller plus haut, même si on le lui demande.'] : /min value/.test(a.err.msg) ? ['Sous le minimum', 'Le minimum garantit le service : le groupe refuse de descendre plus bas.'] : ['Groupe introuvable', 'Aucun groupe ne porte ce nom dans cette région.'] : a.svc === 'elbv2' ? /Availability/.test(a.err.msg) ? ['Une seule zone ne suffit pas', 'Un répartiteur de ce type exige deux sous-réseaux, dans deux zones différentes. C\'est ce qui le rend résistant.'] : ['Il manque un certificat', 'Pour écouter en HTTPS, le répartiteur doit présenter un certificat. Sans lui, AWS refuse l\'écouteur.'] : /No updates/.test(a.err.msg) ? ['Rien à mettre à jour', 'Le modèle est identique à celui de la pile. CloudFormation le signale comme une erreur : un script doit s\'y attendre.'] : /does not exist/.test(a.err.msg) ? ['Pile introuvable', 'Aucune pile ne porte ce nom dans cette région.'] : ['Demande invalide', 'AWS a lu la demande, mais une valeur n\'est pas acceptable.']),
    NoSuchBucket: () => ['Ce bucket n\'existe pas', 'Aucun bucket ne porte ce nom. Une lettre de différence suffit.'],
    InvalidBucketName: () => ['Un nom interdit', 'Un nom de bucket est aussi une adresse web : minuscules, chiffres, points et tirets, de 3 à 63 caractères.'],
    BucketAlreadyOwnedByYou: () => ['Il est déjà à toi', 'Ce bucket existe déjà dans ton compte. S\'il appartenait à quelqu\'un d\'autre, AWS répondrait `BucketAlreadyExists`.'],
    BucketNotEmpty: () => ['Le bucket n\'est pas vide', 'S3 refuse de supprimer un bucket qui contient encore des objets, ou d\'anciennes versions.'],
    404: () => ['Aucun objet sous ce nom', 'La clé demandée n\'existe pas dans ce bucket. Majuscules et `/` comptent.'],
    NoSuchPublicAccessBlockConfiguration: () => ['Aucun blocage', 'Ce bucket n\'a pas de réglage de blocage. AWS répond par une erreur, pas par une liste vide.'],
    NoSuchBucketPolicy: () => ['Aucune politique', 'Ce bucket n\'a pas de politique. AWS répond par une erreur, pas par un document vide.'],
    'InvalidVpc.Range': () => ['Une plage hors limites', 'Un VPC va de `/28`, 16 adresses, à `/16`, 65 536 adresses. Au-delà, AWS refuse.'],
    DependencyViolation: () => ['Encore habité', 'Il contient d\'autres ressources. AWS ne supprime jamais en cascade : il faut partir de l\'intérieur.'],
    'InvalidSubnet.Range': () => ['Hors du VPC', 'Un sous-réseau est une tranche du VPC : sa plage doit être contenue dans celle du VPC.'],
    'InvalidSubnet.Conflict': () => ['Les plages se chevauchent', 'Une partie de ces adresses appartient déjà à un autre sous-réseau. Une adresse ne peut pas être à deux endroits.'],
    'InvalidPermission.Duplicate': () => ['Cette règle existe déjà', 'Même port, même origine. AWS le signale au lieu de l\'ignorer : un script doit s\'y attendre.'],
    IncorrectInstanceState: () => ['Impossible depuis cet état', 'Une instance résiliée est perdue : elle ne redémarre pas. Il faut en lancer une nouvelle.'],
    OperationNotPermitted: () => ['Protégée contre la résiliation', 'Le réglage tient bon, même avec tous les droits. Il faut le retirer d\'abord : c\'est le but.'],
    InvalidParameterValue: () => ['Valeur refusée', 'Un volume EBS peut grandir, jamais rétrécir. Pour plus petit, il faut en créer un autre et copier.'],
    ConditionalCheckFailedException: () => ['La condition n\'est pas remplie', 'DynamoDB vérifie et écrit d\'un seul geste : personne ne peut se glisser entre les deux. L\'élément n\'a pas bougé.'],
    ValidationException: a => (a.svc === 'kms' ? ['Délai refusé', 'KMS impose entre 7 et 30 jours d\'attente.'] : ['La clé manque', 'Chaque élément doit porter la clé de la table. Sans elle, DynamoDB ne saurait pas où le ranger.']),
    ParameterAlreadyExists: () => ['Déjà pris', 'Par prudence, AWS n\'écrase pas un paramètre existant. Pour le remplacer, il faut le dire : `--overwrite`.'],
    ParameterNotFound: () => ['Paramètre introuvable', 'Le nom complet compte, avec tous ses `/`.'],
    ResourceExistsException: () => ['Déjà au coffre', 'Un secret porte déjà ce nom. Pour changer sa valeur, on utilise `put-secret-value`.'],
    InvalidRequestException: () => ['Condamné', 'Le secret attend sa suppression : il ne peut plus être lu. `restore-secret` peut encore le sauver.'],
    DisabledException: () => ['La clé est désactivée', 'KMS refuse de s\'en servir. Tout ce qu\'elle protège est illisible tant qu\'elle n\'est pas réactivée.'],
    KMSInvalidStateException: () => ['La clé est condamnée', 'Elle attend sa destruction, et ne sert plus à rien. On peut encore annuler avec `cancel-key-deletion`.'],
    AlreadyExistsException: a => (a.svc === 'kms' ? ['Alias déjà pris', 'Un alias ne pointe que vers une seule clé.'] : ['Cette pile existe déjà', '`create-stack` ne sert qu\'une fois. Pour la suite, il y a `update-stack`.']),
    HostedZoneNotEmpty: () => ['La zone n\'est pas vide', 'Il reste des enregistrements en plus de `NS` et `SOA`. Il faut les supprimer d\'abord.'],
    InvalidChangeBatch: () => ['Tout le lot est refusé', 'Le nom n\'appartient pas à cette zone, ou l\'enregistrement n\'est pas celui qu\'elle contient. Rien n\'a été appliqué.'],
    DuplicateListener: () => ['Le port est déjà pris', 'Un répartiteur n\'a qu\'un écouteur par port. Pour trier les demandes, on y ajoute des règles.'],
    TooManyRequestsException: () => ['La fonction est coupée', 'Avec une concurrence réservée à 0, tout appel est refusé avant même de lancer le code.'],
    ResourceConflictException: () => ['Cette fonction existe déjà', 'Pour changer son code, on utilise `update-function-code`.'],
    ClusterContainsServicesException: () => ['Le cluster n\'est pas vide', 'Il contient encore un service. Il faut le supprimer d\'abord.'],
    ResourceNotFound: a => ['Introuvable ici', `${SVC[a.svc]} ne connaît pas ce nom dans ${q(a.region)}. Erreur de frappe, ou mauvaise région.`],
    ResourceNotFoundException: a => ['Introuvable ici', `${SVC[a.svc]} ne connaît pas ce nom dans ${q(a.region)}. Erreur de frappe, ou mauvaise région.`],
    'InvalidAMIID.NotFound': () => ['Image introuvable', 'Une AMI n\'existe que dans sa région. La même image a un autre identifiant ailleurs.']
  };
  const refusal = (a, X) => (ERR[a.err.code] || (() => ['AWS refuse', `Le code ${q(a.err.code)} dit pourquoi. C'est lui qu'il faut chercher dans la documentation.`]))(a, X);

  // ------------------------------------------------------------------------
  // Raconter une commande aws
  // ------------------------------------------------------------------------
  const target = (X, a) => { const k = (a.keys || []).map(x => (x.startsWith('pa:') ? 'ps:ssm' : x)).map(x => 'rs:' + x).filter(x => X.S.keys.has(x)); return k.length ? k : []; };
  const rowsHit = (X, a) => { // les tiroirs que l'opération a lus
    if (!a.hit) return [];
    const k = target(X, a)[0], r = k && a.S.r[k.slice(3)];
    if (!r) return [];
    if (r.items) return a.hit.map(i => r.items[i]).filter(Boolean).map(i => `rw:${k.slice(3)}|i/${r.keys.map(x => (i[x[0]] || {}).S || (i[x[0]] || {}).N).join('/')}`);
    if (r.ev) return a.hit.map(i => `rw:${k.slice(3)}|e/${i}`);
    return r.v ? a.hit.map(i => `rw:${k.slice(3)}|v/${r.v[i].id}`) : [];
  };
  const place = (X, a) => { const t = target(X, a); return t.length === 1 ? t[0] : 'all'; };
  const count = a => a.out.replace(/\n+$/, '').split('\n').filter(l => l.trim()).length;
  const toScreen = a => a.sink && a.sink.k === 'screen';

  function ask(X, a, text, title) {
    const said = X.said('a'), where = a.svc === 'iam' || a.svc === 'route53' ? '' : a.region !== REGION ? ` Direction ${q(a.region)}, pas Paris.` : '';
    const c = say(X, said ? said[0] : title || `La demande : ${q(a.op)}`, said ? said[1] : `${X.first ? `Le terminal signe la demande et l'envoie à ${SVC[a.svc]}.` : `Une nouvelle demande part vers ${SVC[a.svc]}.`} ${text}${where}`, 'left');
    typed(c); go(X, c, 'cli', 'door', a.op || a.name, 0.25, 0.62);
    lamp(X, c, 'chk:id', 0.68); if (!(a.err && a.err.code === 'AccessDenied')) lamp(X, c, 'chk:ok', 0.8);
    const f = Object.values(a.P).flat().map(v => /^fileb?:\/\/([^/].*)$/.exec(v)).find(Boolean);
    if (f && X.files[f[1]] !== undefined) { open(X, c, f[1]); c.glow('fi:' + f[1], 0.15, 0.7); }
    X.first = false;
    return c;
  }
  // L'effet : la demande passe la porte, atteint la ressource, et l'état change
  function effect(X, a, t, more = {}) {
    const to = place(X, a), c = say(X, t[0], t[1], to === 'all' ? 'all' : to), ks = target(X, a), hit = rowsHit(X, a);
    calm(X, c);
    if (more.travel) go(X, c, 'cli', 'core', a.op, 0.02, 0.24);
    const s = more.travel ? 0.26 : 0.06;
    (ks.length ? ks.slice(0, 3) : ['all']).forEach((k, i) => go(X, c, 'core', k, i ? '' : a.svc === 's3' ? a.op : a.name, s + i * 0.05, s + 0.24 + i * 0.05));
    settle(X, c, a.S, s + 0.26, 0.88);
    if (a.scanned && !/query/.test(a.name)) { const r = X.G.rowsOf(ks[0].slice(3)).filter(k => X.cur.has(k)); r.forEach((k, i) => look(c, k, 0.3 + 0.55 * i / r.length, 0.3 + 0.55 * (i + 1.4) / r.length)); } else if (hit.length) hit.forEach((k, i) => { look(c, k, 0.4 + i * 0.06, 0.96); c.cue('read', 0.4 + i * 0.06); }); else lit(c, ks, s + 0.24, 0.96);
    X.state = a.S; Object.assign(X.files, a.S.files);
    return c;
  }
  const WAYS = { text: '`--output text` retire les guillemets et les accolades.', table: '`--output table` les met en tableau, pour l\'œil.', json: '' };
  // La réponse : ce que le serveur envoie, ce que --query garde, où ça va
  // Les champs gardés, quand la question les nomme simplement : `.Vpc.VpcId`, `[].[Name,Size]`
  const fields = a => { const m = /(?:^|\.)(?:\[([\w., ]+)\]|(\w+))$/.exec(a.query || ''), l = m ? (m[1] || m[2]).split(',').map(x => x.trim().replace(/(\w)\.[SN]$/, '$1')) : []; return l.length && l.length < 4 && !/\.[SN]$/.test(a.query) ? `ne garde que ${list(l)}` : ''; };
  function reply(X, a) {
    const v = X.said('r'), sink = a.sink || { k: 'screen' }, n = leaves(AwsText.strip(a.res)).length, kept = a.query === undefined ? 0 : leaves(a.val).length;
    const goes = sink.k === 'var' ? ` Rien ne s'affiche : la valeur part dans \`${sink.n}\`.` : sink.k === 'pipe' ? ` Elle passe à ${q(cut(sink.to || 'la suite', 24))} avant d'être affichée.` : '';
    const text = v ? v[1] : a.query === undefined ? `Le serveur répond en JSON : ${nb(n, 'champ')}.${goes}` : a.val === null || a.val === undefined || Array.isArray(a.val) && !a.val.length ? `\`--query\` ne trouve rien à garder dans cette réponse${sink.k === 'screen' ? ' : ' + (a.val === null || a.val === undefined ? 'le terminal affiche `None`.' : 'le terminal n\'affiche rien.') : '.'}` : `${n > kept ? `Le serveur envoie ${nb(n, 'champ')}. \`--query\` ${fields(a) || (kept === 1 ? 'n\'en garde qu\'un' : 'n\'en garde que ' + kept)}, ici, sur ton poste.` : '`--query` choisit et range les champs, ici, sur ton poste.'} ${WAYS[a.format] || ''}${goes}`.trim();
    const c = say(X, v ? v[0] : sink.k === 'var' ? `La réponse va dans \`$${sink.n}\`` : a.query === undefined ? 'La réponse' : 'La réponse, réduite à l\'utile', text, 'board');
    calm(X, c);
    if (!answer(X, c, a)) { c.focus = AT.cli; go(X, c, 'core', 'cli', 'réponse', 0.05, 0.4); }
    if (sink.k === 'screen') print(X, c, count(a), 0.7, 0.97);
    return c;
  }
  // Les deux choses à raconter tout de suite : le contenu d'un sync, d'un lien signé
  function moves(X, c, a) { (a.moves || []).slice(0, 5).forEach((m, i, l) => { const s = 0.3 + 0.4 * i / l.length, k = target(X, a)[0] || 'all', n = last(m.from === 'clavier' ? 'texte' : m.from); if (m.kind === 'delete') return; if (m.kind === 'upload') go(X, c, X.L.left ? 'code' : 'cli', k, n, s, s + 0.25, 'warm'); else go(X, c, k, m.to === 'écran' || !X.L.left ? 'cli' : 'code', n, s, s + 0.25, 'warm'); }); }
  function sync(X, a) {
    const dry = !!a.P.dryrun, ups = a.moves.filter(m => m.kind !== 'delete'), del = a.moves.filter(m => m.kind === 'delete'), root = a.free.find(x => !/^s3:/.test(x)), far = m => (/^s3:/.test(m.kind === 'delete' ? m.from : m.to) ? 's3' : 'ici');
    ask(X, a, 'Elle demande d\'abord la liste de ce que contient le bucket.');
    const t = X.said('d') || ['Comparer avant de copier', !a.moves.length && !a.same.length ? 'La source est vide : il n\'y a rien à comparer.' : `${a.same.length ? `${nb(a.same.length, 'fichier')} déjà à jour : la taille et la date suffisent à le savoir, sans rien télécharger.` : 'Aucun fichier n\'est encore de l\'autre côté : tout est à copier.'}${a.P.exclude ? ` Les fichiers ${q(String(a.P.exclude[0]))} sont ignorés.` : ''}`];
    const c = say(X, t[0], t[1], 'board'), rows = [...a.same.map(k => ({ t: `${k} : identique`, tone: 'dim' })), ...ups.map(m => ({ t: `${m.from.replace(/^.*?site\//, '').replace(/^s3:\/\/[^/]+\//, '')} : à ${m.kind === 'upload' ? 'envoyer' : 'télécharger'}`, tone: 'key' })), ...del.map(m => ({ t: `${m.from.replace(/^s3:\/\/[^/]+\//, '')} : en trop, à supprimer`, tone: 'bad' }))];
    calm(X, c); go(X, c, 'core', target(X, a)[0] || 'all', 'ListObjectsV2', 0.02, 0.2);
    if (rows.length) board(X, c, `${root} et le bucket`, rows, 0.2, 0.95); else c.focus = AT.mid;
    const e = X.said('r') || (dry ? ['Une répétition, sans rien toucher', `\`--dryrun\` écrit ce qui serait fait : ${[ups.length ? nb(ups.length, 'envoi') : '', del.length ? nb(del.length, 'suppression') : ''].filter(Boolean).join(' et ') || 'rien'}. Le bucket n'a pas bougé.`] : a.moves.length ? [ups.length && del.length ? 'Copier et supprimer' : del.length ? 'La destination est nettoyée' : 'Seulement ce qui diffère', `${ups.length ? `${nb(ups.length, 'fichier')} ${ups.length > 1 ? 'voyagent' : 'voyage'}${far(ups[0]) === 's3' ? ' vers S3' : ' vers ton poste'}.` : ''}${del.length ? ` \`--delete\` retire ${nb(del.length, 'fichier')} qui ${del.length > 1 ? 'n\'existent' : 'n\'existe'} plus à la source.` : ''}`.trim()] : ['Rien à transférer', 'La commande n\'affiche rien, et n\'a rien envoyé. On peut la relancer aussi souvent qu\'on veut.']);
    const d = say(X, e[0], e[1], a.moves.length ? 'all' : place(X, a));
    if (!dry) moves(X, d, a); else lit(d, target(X, a), 0.2, 0.9);
    settle(X, d, a.S, 0.4, 0.88); X.state = a.S; Object.assign(X.files, a.S.files);
    print(X, d, count(a), 0.4, 0.95);
    X.done(e[0], e[1]);
  }
  function presign(X, a) {
    const s = Number((a.P['expires-in'] || [3600])[0]), t = X.said('d') || ['Une signature, calculée ici', 'Aucune demande ne part vers AWS. L\'AWS CLI signe l\'adresse avec ta clé secrète, sur ton poste.'];
    const c = typed(say(X, t[0], t[1], 'left')); c.glow('cli', 0.2, 0.9);
    const m = s % 3600 === 0 ? nb(s / 3600, 'heure') : s % 60 === 0 ? nb(s / 60, 'minute') : nb(s, 'seconde'), r = X.said('r') || ['Une adresse qui se suffit', `Elle dit quel objet, jusqu'à quand, et porte la preuve que tu l'autorises. Dans ${m}, elle ne vaudra plus rien.`];
    const d = say(X, r[0], r[1], 'board');
    board(X, d, 'le lien, morceau par morceau', [{ t: a.free[0].slice(5) + ' : l\'objet', tone: 'key' }, { t: 'X-Amz-Credential : ta clé (pas le secret)' }, { t: 'X-Amz-Date : l\'heure de la signature' }, { t: `X-Amz-Expires=${s} : ${m}`, tone: 'key' }, { t: 'X-Amz-Signature : infalsifiable', tone: 'ok' }]);
    if (toScreen(a)) print(X, d, count(a), 0.6, 0.95);
    X.done(r[0], r[1]);
  }

  const PLAY = {};
  PLAY.aws = (X, a, next) => {
    if (X.said('a') || X.said('d') || X.said('r')) X.first = X.first !== false;
    if (a.svc === 's3' && a.name === 'presign' && !a.err) return presign(X, a);
    if (a.offline) { // rien n'a quitté le poste
      typed(say(X, 'L\'AWS CLI relit la commande', 'Avant d\'appeler AWS, l\'outil vérifie les options et lit les fichiers cités.', 'left'));
      const t = a.miss ? ['Il manque une option', `${list(a.miss.map(m => '--' + m))} ${a.miss.length > 1 ? 'sont obligatoires' : 'est obligatoire'} pour cette opération.`] : /fichier/.test(a.err.code) ? ['Fichier introuvable', 'Le fichier cité n\'existe pas sur ton poste.'] : ['Option incomplète', 'Une option attend une valeur, et ne la trouve pas.'];
      const d = say(X, t[0], `${t[1]} Rien n'a été envoyé à AWS : l'erreur vient de ton poste.`, 'cli'); d.cue('deny', 0.2); X.state = a.S; print(X, d, X.left); return X.done(t[0], t[1]);
    }
    if (a.svc === 's3' && a.name === 'sync' && !a.err) return sync(X, a);
    if (a.err) {
      const inner = a.sink.k === 'arg' || a.sink.k === 'loop';
      if (X.n === 0 || X.first !== false) ask(X, a, (() => { try { return meaning(X, a)[0]; } catch (e) { return 'Voyons si AWS l\'accepte.'; } })());
      const t = X.said('d') || refusal(a, X), door = a.err.code === 'AccessDenied', c = say(X, t[0], t[1], door ? 'door' : place(X, a));
      if (door) lamp(X, c, 'bad:ok', 0.2); else { calm(X, c); go(X, c, 'core', target(X, a)[0] || 'all', a.op, 0.05, 0.35, 'bad'); }
      settle(X, c, a.S, 0.4, 0.8); X.state = a.S;
      const e = say(X, `Le code d'erreur : ${q(a.err.code)}`, inner ? 'La commande entre parenthèses a échoué : la suite reçoit une valeur vide.' : X.said('r') ? X.said('r')[1] : 'L\'AWS CLI l\'affiche avec le nom de l\'opération, et rend un code de retour différent de 0. Un script peut s\'arrêter là.', 'cli');
      go(X, e, door ? 'core' : target(X, a)[0] || 'all', 'cli', cut(a.err.code, 26), 0.05, 0.45, 'bad'); calm(X, e);
      if (toScreen(a)) print(X, e, X.left ? Math.max(1, count(a)) : 0, 0.45, 0.95);
      return X.done(t[0], t[1]);
    }
    const [what, title, text] = meaning(X, a), said = X.said('d'), t = said || [title, text];
    if (a.sink.k === 'arg' || a.sink.k === 'loop' && !a.turn) { // la commande entre parenthèses passe d'abord
      const v = cut(a.out.trim().replace(/\s+/g, ' ') || 'rien', 40), i = X.said('i') || ['D\'abord, ce qui est entre parenthèses', `Le shell joue \`$(…)\` en premier : ${q(`${a.svc} ${a.name}`)} répond ${q(W.short(v))}. ${a.sink.k === 'loop' ? 'La boucle fera un tour par mot.' : 'Cette valeur prend sa place dans la commande.'}`], c = effect(X, a, i, { travel: true });
      typed(c); return X.done(i[0], i[1]);
    }
    const out = a.out.trim() && a.sink.k !== 'null' && a.sink.k !== 'file', fresh = X.first !== false;
    if (fresh) ask(X, a, what);
    const c = effect(X, a, t, { travel: !fresh });
    if (a.svc === 's3') moves(X, c, a);
    extras(X, a, c);
    if (out && a.res && !(a.svc === 's3')) {
      const r = reply(X, a), nx = next && next.k === 'var' && a.sink.k === 'var' && next.n === a.sink.n;
      if (nx) { go(X, r, 'board', 'va:' + next.n, W.short(cut(next.v.replace(/\s+/g, ' '), 30)), 0.72, 0.95, 'warm'); settle(X, r, next.S, 0.8, 0.98); X.state = next.S; X.skip = next; }
      if (!said || X.said('r')) X.done(r.title, r.text); else X.done(t[0], t[1]);
    } else {
      if (toScreen(a)) print(X, c, count(a), 0.6, 0.95);
      if (!a.out.trim() && toScreen(a) && !next && !X.said('n') && X.L.n < 12 && !/^(ls|list|describe|get)/.test(a.name)) { const e = say(X, 'Pas de réponse : c\'est un succès', 'Quand il n\'y a rien à dire, l\'AWS CLI n\'affiche rien. Une erreur, elle, aurait été écrite.', place(X, a)); lit(e, target(X, a), 0.1, 0.9); }
      X.done(t[0], t[1]);
    }
    const n = X.said('n');
    if (n) { const e = say(X, n[0], n[1], n[2] || place(X, a)); lit(e, target(X, a), 0.1, 0.9); if (n[3]) n[3](e, X); X.done(n[0], n[1]); }
  };
  // Ce que certaines opérations montrent en plus
  function extras(X, a, c) {
    const p = n => (a.P[n] || [])[0];
    if (/security-group-ingress$/.test(a.name) && !a.err) { // on essaie la porte avec de vrais paquets
      const g = 'rs:sg:' + p('group-id'), sg = a.S.r['sg:' + p('group-id')], tryIt = (port, from) => [port, from, !!Sim.opens(sg, port, from)];
      const T = Number(p('port')) === 22 ? [tryIt(22, '203.0.113.9'), tryIt(22, '198.51.100.7')] : [tryIt(Number(p('port')), '198.51.100.7'), tryIt(Number(p('port')) === 22 ? 443 : 22, '198.51.100.7')];
      const d = say(X, 'Des paquets se présentent', T.map(([port, from, ok]) => `${q(from)} sur le port ${port} : ${ok ? 'il entre' : 'refusé'}`).join('. ') + '. Le groupe cherche une règle qui autorise ; sans elle, le paquet est jeté sans réponse.', g);
      T.forEach(([port, from, ok], i) => go(X, d, 'web', g, `${from} → ${port}`, 0.05 + i * 0.42, 0.42 + i * 0.42, ok ? 'ok' : 'bad'));
    }
    if (a.name === 'associate-route-table') { const d = say(X, 'Un paquet sort', 'Depuis le sous-réseau, il lit la table, passe la passerelle et arrive sur Internet. Il faudra encore une adresse publique et un groupe de sécurité pour une instance.', 'all'), s = 'rs:sn:' + p('subnet-id'), gw = X.G.gws[0]; go(X, d, s, 'rs:rt:' + p('route-table-id'), 'où va 8.8.8.8 ?', 0.02, 0.34); if (gw) { go(X, d, s, gw, '0.0.0.0/0', 0.38, 0.64); go(X, d, gw, 'web', '8.8.8.8', 0.66, 0.92); } }
    if (a.fan && a.fan.length) a.fan.forEach((f, i) => go(X, c, target(X, a)[0], 'rs:qu:' + f, 'copie', 0.4 + i * 0.06, 0.7 + i * 0.06, 'warm'));
    if (a.dead) go(X, c, 'rs:qu:' + a.q, 'rs:qu:' + a.dead, 'trop de réceptions', 0.4, 0.75, 'bad');
    if (a.name === 'create-stack') a.S.r['st:' + p('stack-name')].res.forEach((r, i) => go(X, c, 'rs:st:' + p('stack-name'), `rs:${/S3/.test(r.type) ? 'bk' : /SQS/.test(r.type) ? 'qu' : 'to'}:${r.n}`, r.id, 0.34 + i * 0.12, 0.6 + i * 0.12, 'warm'));
    if (a.name === 'create-listener') { const g = X.G.cabs.find(k => k.startsWith('rs:tg:')), d = say(X, 'Le chemin d\'une demande', 'Un visiteur appelle le répartiteur, qui choisit un serveur en bonne santé dans le groupe cible. Pour l\'instant, il n\'y en a aucun.', 'all'); go(X, d, 'web', target(X, a).find(k => k.startsWith('rs:lb')) || 'all', `port ${p('port')}`, 0.04, 0.45); if (g) go(X, d, target(X, a).find(k => k.startsWith('rs:lb')) || 'all', g, 'forward', 0.5, 0.9); }
  }

  PLAY.local = (X, a) => {
    const v = a.what === 'version', t = X.said('d') || (v ? ['L\'outil répond seul', 'Il donne sa version et celle de Python. Aucune demande n\'est partie vers AWS.'] : ['D\'où vient chaque réglage ?', 'L\'AWS CLI cherche dans la commande, puis dans l\'environnement, puis dans `~/.aws`. Le premier trouvé gagne.']);
    const c = typed(say(X, v ? 'Une commande sans voyage' : 'L\'AWS CLI relit sa configuration', v ? 'L\'AWS CLI est un programme installé sur ton poste. Elle sait donner sa version sans personne.' : 'Tout se passe sur ton poste : rien n\'est envoyé.', 'cli')); c.glow('cli', 0.2, 0.9);
    const d = say(X, t[0], t[1], 'board');
    if (v) d.focus = AT.cli; else board(X, d, 'aws configure list', [{ t: 'profile : aucun', tone: 'dim' }, { t: 'access_key : ****************MPLE', tone: 'key' }, { t: 'secret_key : ****************MPLE', tone: 'key' }, { t: 'region : eu-west-3', tone: 'key' }, { t: 'source : variables d\'environnement', tone: 'ok' }]);
    print(X, d, X.left); X.done(t[0], t[1]);
  };
  PLAY.var = (X, a) => {
    const c = typed(say(X, `\`$${a.n}\` retient la valeur`, X.said('v') ? X.said('v')[1] : `Le shell garde ${q(W.short(cut(a.v.replace(/\s+/g, ' '), 36)))} sous ce nom. AWS n'en sait rien : la variable disparaît quand tu fermes le terminal.`, 'left'));
    go(X, c, X.bn !== undefined ? 'board' : 'cli', 'va:' + a.n, W.short(cut(a.v.replace(/\s+/g, ' '), 28)), 0.1, 0.5, 'warm'); settle(X, c, a.S, 0.3, 0.8); X.state = a.S; X.done(c.title, c.text);
  };
  PLAY.write = (X, a) => {
    const t = X.said('w') || ['Un fichier, sur ton poste', `${q(a.p)} ${X.files[a.p] === undefined ? 'est créé' : 'est réécrit'}. AWS ne le sait pas encore.`], c = typed(say(X, t[0], t[1], 'left'));
    edit(X, c, a.p, a.S.files[a.p]); settle(X, c, a.S, 0.15, 0.5); X.state = a.S;
    if (X.seenW !== a.p && /politique|\.json$/.test(a.p)) { const d = say(X, 'Refuser, sauf en HTTPS', '`Deny` sur toutes les actions, pour tout le monde, quand `aws:SecureTransport` vaut `false`. En HTTPS, la règle ne s\'applique pas.', 'code'); mark(X, d, /Effect|Principal|Condition|Transport/); X.done(d.title, d.text); } else if (!X.said('w')) { const d = say(X, 'Rien n\'a bougé chez AWS', 'Le changement n\'existe que sur ton disque, tant qu\'aucune commande `aws` ne l\'envoie.', 'left'); mark(X, d, /\S/); X.done(t[0], t[1]); } else X.done(t[0], t[1]);
    X.seenW = a.p;
  };
  PLAY.rm = (X, a) => { const t = X.said('w') || ['Supprimé, mais ici seulement', `${q(a.p)} n'est plus sur ton poste. La copie dans S3 n'a pas bougé.`], c = typed(say(X, t[0], t[1], 'left')); if (X.F.panels[X.pn] && X.F.panels[X.pn].file === a.p) { const f = Object.keys(a.S.files)[0]; if (f) open(X, c, f, a.S.files[f], 0.3, 0.5); } settle(X, c, a.S, 0.2, 0.7); X.state = a.S; X.files = { ...a.S.files }; X.done(t[0], t[1]); };
  PLAY.look = (X, a) => {
    const T = X.n === 0 && !X.ctx.free && TOURS[X.key];
    if (T) return tour(X, T, a);
    const c = X.F.chapters.length ? say(X, 'Le fichier est affiché', `${q(a.p)} est sur ton poste : \`cat\` le lit, sans passer par AWS.`, 'code') : typed(say(X, 'Lire un fichier', `${q(a.p)} est sur ton poste : \`cat\` l'affiche, sans passer par AWS.`, 'left'));
    if (a.S.files[a.p] !== undefined) open(X, c, a.p, a.S.files[a.p]);
    const end = X.F.chapters.length === 1 ? say(X, 'Son contenu', 'Un simple texte. AWS n\'en connaît que ce que tu lui envoies.', 'code') : c;
    print(X, end, X.left); X.done(c.title, c.text);
  };
  const TOOLS = {
    jq: a => `\`jq\` lit le JSON et applique ${q(cut(a.args.filter(x => !/^-/.test(x))[0] || '.', 40))}.${a.args.some(x => /^-\w*r/.test(x)) ? ' `-r` retire les guillemets.' : ''}`, sed: () => '`sed` remplace un morceau du texte, pour le raccourcir à l\'écran ou n\'en garder que l\'utile.', cut: () => '`cut` ne garde que les premiers caractères de la ligne.', tr: () => '`tr` remplace chaque tabulation par un retour à la ligne.', sort: () => '`sort` range les lignes par ordre alphabétique.', wc: () => '`wc` compte.', grep: a => `\`grep\` ne garde que les lignes qui contiennent ${q(a.args.filter(x => !/^-/.test(x))[0] || '')}.`, tail: () => '`tail` ne garde que la fin.', head: () => '`head` ne garde que le début.', base64: a => (a.args.length ? '`base64 -d` décode le texte.' : '`base64` encode le texte en lettres et chiffres.'), uniq: () => '`uniq` retire les lignes en double.'
  };
  function filters(X, L) {
    const a = L[L.length - 1], out = a.out.trim().split('\n').filter(l => l.trim()), t = X.said('f') || [L.length > 1 ? 'Deux outils, à la chaîne' : `\`${a.name}\` finit le travail`, L.map(x => TOOLS[x.name](x)).join(' ') + ' AWS n\'y est pour rien : cela se passe sur ton poste.'];
    const c = say(X, t[0], t[1], 'board'); calm(X, c);
    board(X, c, L.map(x => x.name).join(' | '), out.length ? out.map(l => ({ t: l.replace(/\t/g, '   '), tone: 'key' })) : [{ t: 'rien', tone: 'dim' }]);
    if (a.sink.k === 'screen') print(X, c, out.length, 0.5, 0.95);
    X.state = a.S; X.done(t[0], t[1]);
  }
  PLAY.echo = (X, a) => {
    const m = /\$\{?(\w+)/.exec(a.src || ''), v = m && X.cur.has('va:' + m[1]) ? 'va:' + m[1] : null, dull = /null/.test(X.ctx.cmd) && !v;
    const t = X.said('e') || (v ? [`Le shell remplace \`$${m[1]}\``, `Avant même de lancer \`echo\`, il met la valeur à la place du nom : ${q(W.short(cut(a.out.trim(), 48)))}.`] : dull ? ['Une réponse jetée, un mot affiché', '`>/dev/null` jette la réponse d\'AWS, qui n\'intéresse personne ici. `&&` n\'affiche ce mot que si tout a réussi.'] : ['Tout s\'est bien passé', '`&&` n\'enchaîne que si la commande d\'avant a réussi. Ce mot est donc une preuve.']), c = say(X, t[0], t[1], v ? 'left' : 'cli');
    if (X.F.chapters.length === 1) typed(c);
    calm(X, c); if (v) go(X, c, v, 'cli', W.short(cut(a.out.trim(), 30)), 0.2, 0.7, 'warm'); print(X, c, count(a), 0.6, 0.95); X.state = a.S;
    if (X.F.chapters.length === 1) { const d = say(X, X.said('n') ? X.said('n')[0] : 'Un identifiant, pas un nom', X.said('n') ? X.said('n')[1] : 'C\'est lui qu\'il faut donner à toutes les commandes suivantes. Le garder dans une variable évite de le recopier.', 'left'); d.glow(v || 'cli', 0.1, 0.9); X.done(d.title, d.text); } else X.done(t[0], t[1]);
  };
  PLAY.sleep = (X, a) => { const t = X.said('s') || [`${nb(a.n, 'seconde')} plus tard`, 'Personne n\'a supprimé le message. Le délai de visibilité expire : il redevient disponible.'], c = say(X, t[0], t[1], 'all'); calm(X, c); settle(X, c, a.S, 0.3, 0.8); X.state = a.S; X.done(t[0], t[1]); };
  PLAY.meta = (X, a) => { const c = typed(say(X, 'Une adresse qui n\'existe que là-bas', '`169.254.169.254` est le service de métadonnées. Chaque instance y lit des informations sur elle-même, sans passer par Internet.', 'all')), i = X.G.ins.find(k => X.cur.has(k)) || 'all'; go(X, c, i, 'core', 'qui suis-je ?', 0.3, 0.8); const t = X.said('d') || ['Le préavis est arrivé', 'AWS reprendra cette instance à l\'heure indiquée. Deux minutes pour finir le travail en cours et se retirer du répartiteur.'], d = say(X, t[0], t[1], 'board'); board(X, d, 'spot/instance-action', [{ t: 'action : terminate', tone: 'bad' }, { t: 'time : 2026-12-27T14:02:00Z', tone: 'key' }]); print(X, d, X.left); X.state = a.S; X.done(t[0], t[1]); };
  PLAY.curl = (X, a) => {
    const k = 'rs:bk:' + a.b, c = typed(say(X, a.ok ? 'Un visiteur utilise le lien' : 'Un visiteur sans signature', a.ok ? 'Il n\'a ni compte AWS, ni clé. Seulement l\'adresse, avec sa signature.' : 'La même adresse, mais sans signature. Pour S3, la demande est anonyme.', 'all'));
    go(X, c, 'web', k, a.key, 0.2, 0.8, a.ok ? 'ok' : 'bad');
    const t = a.ok ? ['S3 vérifie la signature', 'Elle est valable et n\'a pas expiré : l\'objet est envoyé, comme si tu l\'avais demandé toi-même.'] : ['403 : accès refusé', 'Le bucket est privé. Sans signature, S3 ne donne rien, pas même la taille de l\'objet.'], d = say(X, t[0], t[1], k);
    if (a.ok) go(X, d, k, 'web', a.key, 0.2, 0.7, 'warm'); else d.cue('deny', 0.2); print(X, d, X.left); X.state = a.S; X.done(t[0], t[1]);
  };
  // Une boucle : tous les tours dans un même chapitre
  function loop(X, L) {
    const T = [...new Set(L.map(a => a.turn.i))], A = L.filter(a => a.k === 'aws'), t = X.said('l') || [`${T.length} tours de boucle`, `À chaque tour, \`$${L[0].turn.n}\` prend une nouvelle valeur : ${list([...new Set(L.map(a => a.turn.v))])}. La même commande est rejouée, ${T.length} fois.`], c = say(X, t[0], t[1], 'all');
    if (X.F.chapters.length === 1) typed(c);
    c.d = Math.max(c.d, 4.4); X.F.total = c.s + c.d;
    A.forEach((a, i) => { const s = 0.06 + 0.8 * i / A.length, e = s + 0.7 / A.length; go(X, c, 'core', target(X, a)[0] || 'all', String(a.turn.v), s, e); settle(X, c, a.S, s + 0.3 / A.length, Math.min(0.97, e + 0.1)); });
    X.state = L[L.length - 1].S;
    print(X, c, L.filter(a => a.k === 'echo').length, 0.2, 0.95); X.done(t[0], t[1]); X.first = false;
  }

  // ------------------------------------------------------------------------
  // Les visites guidées
  // ------------------------------------------------------------------------
  const B = (title, ...rows) => (c, X) => board(X, c, title, rows.map(r => (Array.isArray(r) ? { t: r[0], tone: r[1] } : { t: r })));
  const G = (...ks) => (c, X) => lit(c, ks.map(k => (/^(rs|rw)$/.test(k) ? '' : k)).flatMap(k => (/\*$/.test(k) ? [...X.cur.keys()].filter(x => x.startsWith(k.slice(0, -1))) : [k])), 0.1, 0.95);
  const P = (...L) => (c, X) => L.forEach(([a, b, t, tone], i) => { const f = k => (/\*$/.test(k) ? [...X.cur.keys()].find(x => x.startsWith(k.slice(0, -1))) || 'all' : k); go(X, c, f(a), f(b), t, 0.05 + 0.85 * i / L.length, 0.05 + 0.85 * (i + 0.9) / L.length, tone); });
  const Z = (...f) => (c, X) => f.forEach(x => x(c, X));
  // 'leçon:étape' : [[titre, texte, cadrage, ce qui se passe ou lignes du fichier à éclairer]]
  const TOURS = {
    '1:1': [['Ton poste et la porte d\'AWS', 'À gauche, ton terminal. Au centre, l\'API : la seule porte d\'entrée. La console web, l\'AWS CLI et les programmes passent tous par elle.', 'left', P(['cli', 'core', 'une demande signée'], ['core', 'cli', 'une réponse'])], ['Le compte et la région', 'Le compte, 12 chiffres, porte la facture et les droits. La région dit où vivent les ressources. Ici, Paris et la Virginie : deux mondes séparés.', 'all', G('rg:eu-west-3', 'rg:us-east-1')], ['Une commande, toujours la même forme', 'Le service, puis l\'opération, puis les options. Une fois cette forme comprise, les centaines de services se lisent pareil.', 'board', B('aws <service> <opération>', ['aws s3 ls : lister les buckets', 'key'], ['aws ec2 run-instances : lancer un serveur', 'key'], ['aws iam create-user : créer un compte', 'key'], ['--region eu-west-3 : où', ''], ['--output text : sous quelle forme', ''])]],
    '1:6': [['Deux régions qui s\'ignorent', 'Une ressource créée à Paris n\'apparaît pas quand on interroge la Virginie. Elle n\'est pas perdue : on regarde au mauvais endroit.', 'all', G('rg:eu-west-3', 'rg:us-east-1')], ['Avant de paniquer', 'Trois vérifications règlent presque tous les « ma ressource a disparu ». Et une clé ne se met jamais dans un dépôt Git : des robots les cherchent en permanence.', 'board', B('ma ressource a disparu', ['aws configure list : quelle région ?', 'key'], ['--region us-east-1 : et ailleurs ?', 'key'], ['aws sts get-caller-identity : bon compte ?', 'key'])]],
    '2:1': [['Deux voyants à la porte', 'À chaque demande, AWS se pose deux questions. Qui es-tu ? La signature répond. As-tu le droit ? Les politiques IAM répondent.', 'door', Z(P(['cli', 'door', 'une demande']), G('door'))], ['Qui peut porter une identité ?', 'Pour une personne ou un programme, on préfère des identifiants temporaires. L\'utilisateur avec une clé longue est le dernier recours.', 'board', B('quelle identité ?', ['personne : IAM Identity Center', 'ok'], ['application : un rôle', 'ok'], ['utilisateur IAM + clé : dernier recours', 'warm'], ['racine du compte : jamais au quotidien', 'bad'])], ['Sans région', 'IAM vaut pour tout le compte. Un utilisateur créé ici existe à Paris comme en Virginie.', 'all', G('rg:global')]],
    '2:7': [['L\'utilisateur racine', 'Il peut tout, et aucune politique IAM du compte ne l\'arrête. On lui met une double authentification, puis on le range.', 'door', G('door')], ['Une clé qui traîne', 'Une clé longue marche jusqu\'à ce que quelqu\'un pense à la supprimer. Un rôle, lui, donne des clés qui meurent seules.', 'board', B('durée de vie d\'un accès', ['clé d\'utilisateur : sans fin', 'bad'], ['clé de rôle : une heure, par défaut', 'ok'], ['clé publiée sur Git : à supprimer d\'abord', 'warm'])]],
    '3:1': [['Un fichier, pas encore une politique', '`lecture-s3.json` est un simple texte sur ton poste. Tant qu\'il n\'est pas envoyé à IAM, il ne donne aucun droit.', 'left'], ['L\'effet et les actions', '`Allow` autorise. Les actions portent le nom du service, puis de l\'opération : ici lire un objet, et lister le bucket.', 'code', /Effect|Action/], ['Les cibles', 'Deux lignes, et il faut les deux. `rapports` désigne le bucket, pour la liste. `rapports/*` désigne les objets, pour la lecture.', 'code', /Resource/]],
    '3:7': [['Le chemin d\'un droit', 'La politique est donnée au groupe, bob est dans le groupe : il a donc le droit de lire. Rien n\'est écrit à son nom.', 'all', P(['rs:po:LectureRapports', 'rs:gr:analystes', 'droits'], ['rs:gr:analystes', 'rs:us:bob', 'hérités'])], ['Comment AWS tranche', 'Toutes les politiques qui s\'appliquent sont lues ensemble. Un seul `Deny` suffit à tout arrêter, quel que soit le nombre d\'`Allow`.', 'board', B('bob demande…', ['s3:GetObject sur rapports : Allow, oui', 'ok'], ['s3:DeleteObject : rien d\'écrit, non', 'bad'], ['un Deny quelque part : non, toujours', 'bad'], ['Action "*" sur Resource "*" : à éviter', 'warm'])]],
    '4:1': [['Un costume, pas une personne', 'Un rôle n\'a ni mot de passe, ni clé. Une instance, une fonction ou une personne l\'enfile pour un temps, puis le rend.', 'door', G('door')], ['Deux documents pour un rôle', 'Le premier dit qui peut l\'endosser. Le second dit ce qu\'on peut faire une fois dedans. Ils sont prêts sur ton poste.', 'left', G('fi:confiance.json', 'fi:droits.json')]],
    '4:2': [['Qui peut enfiler le costume ?', 'Ce fichier ne parle pas de droits sur S3 ou EC2. Il ne répond qu\'à une question : à qui ce rôle fait-il confiance ?', 'left'], ['Le bénéficiaire', '`Principal` désigne le service EC2 : une instance pourra prendre ce rôle, sans qu\'aucune clé soit posée dessus.', 'code', /Principal/], ['L\'action autorisée', '`sts:AssumeRole` : le droit d\'endosser. C\'est la seule action d\'une politique de confiance ordinaire.', 'code', /Action/]],
    '4:6': [['Deux serrures', 'La confiance ouvre le rôle, les droits ouvrent les ressources. Oublie la première : impossible d\'endosser. Oublie la seconde : endossé, mais impuissant.', 'rs:ro:app-web', G('rw:ro:app-web*')], ['Où chercher un AccessDenied', 'Le message nomme l\'action refusée : elle indique la serrure en cause.', 'board', B('AccessDenied sur…', ['sts:AssumeRole : la confiance', 'key'], ['s3:GetObject : les droits du rôle', 'key'], ['Principal "*" : n\'importe qui entre', 'bad'])]],
    '5:7': [['Tout voyage, puis on trie', 'Le serveur envoie la réponse entière. `--query` coupe ensuite, sur ton poste : ni la facture, ni le volume transféré ne baissent.', 'left', P(['core', 'cli', 'la réponse entière'])], ['Trier avant ou après ?', 'Quand il y a des milliers de lignes, on demande d\'abord au serveur d\'en envoyer moins.', 'board', B('où se fait le tri ?', ['--filters, --prefix : chez AWS', 'ok'], ['--query : sur ton poste', 'warm'], ['| jq, | grep : sur ton poste', 'warm'])]],
    '6:1': [['Un bucket et des objets', 'Un objet, c\'est un contenu et des informations sur lui. Un bucket est le conteneur, avec un nom unique dans le monde entier.', 'all', G('rg:eu-west-3')], ['Il n\'y a pas de dossiers', '`2026/rapport.txt` est un nom entier, barre comprise. Les outils dessinent des dossiers pour ton confort.', 'board', B('des noms, pas des dossiers', ['2026/rapport.txt', 'key'], ['2026/budget.txt', 'key'], ['--prefix 2026/ : les deux', 'ok'])], ['Ton fichier attend', '`rapport.txt` n\'est que sur ton poste. Il faut un bucket avant de pouvoir l\'envoyer.', 'left', G('fi:rapport.txt')]],
    '6:8': [['Privé, sauf erreur', 'Un bucket neuf n\'est lisible que par ton compte. Les grandes fuites viennent d\'un réglage ajouté ensuite, trop large.', 'door', G('door')], ['Supprimer est définitif', 'S3 n\'a pas de corbeille. `rm --recursive` efface tout ce qui correspond, tout de suite. Seul le versionnement permet de revenir en arrière.', 'board', B('peut-on revenir en arrière ?', ['aws s3 rm, sans versionnement : non', 'bad'], ['aws s3 rm, avec versionnement : oui', 'ok'], ['aws s3 rb --force : non', 'bad'])]],
    '7:1': [['Le dossier à publier', 'Deux fichiers sur ton poste, un bucket vide en face. Aucune commande `aws` n\'est nécessaire pour les regarder.', 'left', G('fi:site/index.html', 'fi:site/css/style.css')], ['Ce que `sync` va comparer', 'Pour chaque fichier : existe-t-il là-bas ? La taille est-elle la même ? La copie d\'en face est-elle plus ancienne ?', 'board', B('site et s3://site-demo', ['index.html : absent là-bas', 'key'], ['css/style.css : absent là-bas', 'key'])]],
    '7:6': [['Le bucket a gardé le fichier', '`--dryrun` n\'a rien supprimé : `css/style.css` est toujours là-bas. Sans cette option, il aurait disparu.', 'rs:bk:site-demo', G('rw:bk:site-demo*')], ['La source fait foi', 'Avec `--delete`, un dossier source vide viderait le bucket. Se tromper de sens a le même effet, dans l\'autre direction.', 'board', B('aws s3 sync A B --delete', ['A : la source, jamais modifiée', 'ok'], ['B : devient la copie exacte de A', 'warm'], ['A vide : B est vidé', 'bad'])]],
    '8:1': [['Une seule place par nom', 'Par défaut, écrire `notes.txt` une seconde fois écrase la première. S3 ne pose aucune question.', 'rs:bk:versions-demo', G('rs:bk:versions-demo')], ['Empiler au lieu d\'écraser', 'Avec le versionnement, chaque écriture s\'ajoute au-dessus des autres. Celle du haut est la version courante.', 'board', B('notes.txt, avec versionnement', ['version 3 : courante', 'ok'], ['version 2 : gardée dessous', 'dim'], ['version 1 : gardée dessous', 'dim'])]],
    '8:7': [['Trois versions, trois fois la place', 'Les anciennes versions sont invisibles dans une liste ordinaire, mais elles sont facturées comme la version courante.', 'rs:bk:versions-demo', G('rw:bk:versions-demo*')], ['Prévoir le ménage', 'Une règle de cycle de vie peut supprimer les anciennes versions après quelques jours. Le versionnement, lui, ne se désactive plus : il se suspend.', 'board', B('après le versionnement', ['versions anciennes : à expirer', 'key'], ['suspendre : possible', 'ok'], ['revenir à « jamais activé » : impossible', 'bad'])]],
    '9:1': [['Privé à la naissance', 'Ce bucket n\'a aucune règle : seul ton compte y accède. Le risque vient de la politique qu\'on ajoutera un jour, un peu trop vite.', 'rs:bk:donnees-sensibles', G('rs:bk:donnees-sensibles')], ['Un verrou au-dessus des règles', 'Block Public Access ne remplace pas les politiques. Il les coiffe : une règle publique est refusée, ou ignorée.', 'board', B('Block Public Access', ['BlockPublicAcls : ACL publiques refusées', ''], ['IgnorePublicAcls : celles en place, ignorées', ''], ['BlockPublicPolicy : politiques refusées', ''], ['RestrictPublicBuckets : accès anonyme coupé', ''])]],
    '9:4': [['Une règle prête à partir', 'Le fichier est sur ton poste. Il sera attaché au bucket à l\'étape suivante.', 'left'], ['Refuser, à tout le monde', '`Deny` et `Principal: "*"` : la règle s\'applique à chaque demande, même aux tiennes. Un `Deny` ne se contourne pas.', 'code', /Effect|Principal/], ['Sauf en HTTPS', 'La condition ne vise que les demandes où `aws:SecureTransport` vaut `false`. En HTTPS, la règle ne dit rien, et les autres droits décident.', 'code', /Condition|Transport/]],
    '9:7': [['Deux protections empilées', 'Le blocage empêche une ouverture par erreur. La politique refuse le HTTP. L\'une ne remplace pas l\'autre.', 'rs:bk:donnees-sensibles', G('rw:bk:donnees-sensibles*')], ['Le même mot, deux effets', '`"Principal": "*"` veut dire « tout le monde ». Avec `Deny`, c\'est une protection. Avec `Allow`, c\'est une fuite.', 'board', B('"Principal": "*"', ['Deny : tout le monde est bloqué', 'ok'], ['Allow : tout Internet peut entrer', 'bad'], ['IAM Access Analyzer : repère ces règles', 'key'])]],
    '10:1': [['Une règle de ménage', 'Le fichier décrit ce que S3 devra faire seul, chaque jour, sans que tu lances quoi que ce soit.', 'left'], ['Quels objets ?', 'Seulement ceux dont le nom commence par `logs/`. Un contrat posé à la racine n\'est pas concerné.', 'code', /Filter|Prefix/], ['Au bout de combien de temps ?', '30 jours après l\'arrivée de l\'objet, S3 le supprime. On pourrait aussi le déplacer vers un stockage moins cher.', 'code', /Expiration|Days/]],
    '10:6': [['Tout est dans l\'adresse', 'Le visiteur n\'a ni compte, ni clé. L\'adresse dit quel objet, qui l\'autorise, et jusqu\'à quand.', 'all', P(['web', 'rs:bk:archives-demo', 'GET contrat.txt + signature'], ['rs:bk:archives-demo', 'web', 'contrat.txt', 'warm'])], ['Changer une lettre casse tout', 'La signature est calculée sur l\'adresse entière avec ta clé secrète. S3 refait le calcul : si une lettre a changé, les deux résultats diffèrent.', 'board', B('et si on modifie…', ['le nom de l\'objet : signature fausse', 'bad'], ['X-Amz-Expires=9999 : signature fausse', 'bad'], ['rien : le contrat est envoyé', 'ok'])]],
    '10:7': [['Celui qui a le lien a le droit', 'S3 ne sait pas qui clique. Un lien transféré, copié dans un message ou un journal marche pour tout le monde.', 'all', P(['web', 'rs:bk:archives-demo', 'le même lien'], ['web', 'rs:bk:archives-demo', 'encore le même'])], ['Jusqu\'à quand ?', 'Il meurt à la date prévue, ou plus tôt si les identifiants qui l\'ont signé disparaissent. Aucun bouton ne l\'annule seul.', 'board', B('le lien cesse de marcher quand…', ['sa durée est écoulée', 'ok'], ['la clé qui l\'a signé est supprimée', 'key'], ['la session du rôle se termine', 'key'], ['7 jours : le maximum possible', 'dim'])]],

    '11:1': [['Un terrain clôturé', 'Un VPC est un réseau qui n\'appartient qu\'à toi, dans une région. Celui-ci existe déjà : AWS en fournit un par région.', 'all', G('rs:vp:*')], ['Une plage d\'adresses', 'On choisit la taille du terrain en notation CIDR. Plus le nombre après la barre est petit, plus il y a de place.', 'board', B('combien d\'adresses ?', ['10.0.0.0/16 : 65 536', 'key'], ['10.0.1.0/24 : 256', ''], ['10.0.1.0/28 : 16, le minimum', ''], ['10.0.0.0/8 : refusé, trop grand', 'bad'])]],
    '11:6': [['Deux VPC, aucun lien', 'Ils sont dans la même région et le même compte, mais ne se voient pas. On peut les relier, à une condition.', 'all', G('rs:vp:*')], ['Pas de chevauchement', 'Si deux réseaux utilisent les mêmes adresses, un routeur ne sait plus lequel viser. AWS refuse alors de les relier.', 'board', B('peut-on les relier à 10.0.0.0/16 ?', ['172.31.0.0/16 : oui', 'ok'], ['10.1.0.0/16 : oui', 'ok'], ['10.0.128.0/17 : non, il est dedans', 'bad'])]],
    '12:1': [['Découper le terrain', 'Le VPC est là, mais vide. Une instance ne se pose pas dans un VPC : elle se pose dans un sous-réseau.', 'all', G('rs:vp:*')], ['Public ou privé ?', 'Rien dans un sous-réseau ne dit « public ». C\'est la table de routage qui en décide, selon qu\'elle mène ou non à une passerelle.', 'board', B('où ranger quoi ?', ['public : le répartiteur, le serveur web', 'ok'], ['privé : la base de données', 'key'], ['privé : les serveurs d\'application', 'key'], ['deux zones : pour survivre à une panne', ''])]],
    '12:7': [['Le chemin complet', 'Le sous-réseau suit la table, la table montre la passerelle, la passerelle ouvre sur Internet. Un maillon manque, et plus rien ne sort.', 'all', P(['rs:sn:*', 'rs:rt:*', 'où aller ?'], ['rs:sn:*', 'rs:ig:*', '0.0.0.0/0'], ['rs:ig:*', 'web', 'dehors'])], ['« Mon instance n\'a pas Internet »', 'Trois vérifications, toujours dans cet ordre. La première qui manque explique la panne.', 'board', B('à vérifier, dans l\'ordre', ['1. la route 0.0.0.0/0 vers l\'igw', 'key'], ['2. une adresse IP publique', 'key'], ['3. le groupe de sécurité', 'key'])]],
    '13:1': [['Rien n\'entre sans règle', 'Un groupe de sécurité entoure une ressource. Au départ, il n\'a aucune règle d\'entrée : tout ce qui arrive de l\'extérieur est jeté.', 'all', P(['web', 'rs:vp:*', '443 ?', 'bad'], ['web', 'rs:vp:*', '22 ?', 'bad'])], ['À état : la réponse repasse', 'Si une demande a pu entrer, sa réponse sort sans règle. Et si la machine appelle dehors, la réponse peut rentrer.', 'board', B('un groupe tout neuf', ['entrée : tout est refusé', 'bad'], ['sortie : tout est permis', 'ok'], ['réponse à une demande admise : permise', 'ok'])]],
    '13:7': [['Ce que voit Internet', 'Il ne reste que le 443. Un robot qui essaie le 22 n\'obtient même pas de refus : le paquet disparaît.', 'all', P(['web', 'rs:sg:*', '443 : entre', 'ok'], ['web', 'rs:sg:*', '22 : jeté', 'bad'])], ['Administrer sans ouvrir', 'Un port d\'administration ouvert au monde est essayé en quelques minutes. Session Manager fait passer la session par AWS, sans aucun port ouvert.', 'board', B('ouvrir le port 22 ?', ['à 0.0.0.0/0 : jamais', 'bad'], ['à une adresse précise : acceptable', 'warm'], ['Session Manager : aucun port', 'ok'])]],
    '14:1': [['La place est prête', 'Un sous-réseau et un groupe de sécurité attendent. Il manque la machine.', 'all', G('rs:sn:*', 'rs:sg:*')], ['Quatre choix pour un serveur', 'L\'image dit ce qu\'il y a dedans, le type dit sa taille, le sous-réseau dit où, le groupe de sécurité dit qui peut entrer.', 'board', B('lancer une instance', ['--image-id : le système', 'key'], ['--instance-type : CPU et mémoire', 'key'], ['--subnet-id : la place', 'key'], ['--security-group-ids : le pare-feu', 'key'])]],
    '14:6': [['Une adresse prise dans la plage', 'Le sous-réseau est `10.0.1.0/24`. AWS y garde les quatre premières adresses et la dernière. L\'instance reçoit la première libre : `10.0.1.4`.', 'rs:sn:*', G('rs:in:*', 'rs:sn:*')], ['Qui utilise quoi ?', 'Dans chaque sous-réseau, cinq adresses ne sont jamais disponibles.', 'board', B('10.0.1.0/24', ['10.0.1.0 : le réseau', 'dim'], ['10.0.1.1 : le routeur du VPC', 'dim'], ['10.0.1.2 : le DNS', 'dim'], ['10.0.1.3 : réservée', 'dim'], ['10.0.1.4 : web-1', 'ok'], ['10.0.1.255 : réservée', 'dim'])]],
    '14:7': [['Elle tourne, donc elle coûte', 'Que quelqu\'un s\'en serve ou non, elle est facturée à la seconde. Rien ne l\'arrêtera à ta place.', 'rs:in:*', G('rs:in:*')], ['Ce qui est facturé', 'Arrêter supprime le coût du calcul, pas celui du disque. Un nom, un propriétaire et un budget d\'alerte évitent les mauvaises surprises.', 'board', B('facture d\'une instance', ['en marche : calcul + disque', 'warm'], ['arrêtée : disque seulement', 'key'], ['résiliée : plus rien', 'ok'])]],
    '15:1': [['Une instance en service', '`web-1` est à l\'état `running`. Chaque commande de cette leçon va la faire changer d\'état.', 'rs:in:*', G('rs:in:*')], ['Les états, dans l\'ordre', 'Les états en « -ing » sont des passages. On ne revient jamais de `terminated`.', 'board', B('la vie d\'une instance', ['pending : elle démarre', 'dim'], ['running : elle tourne, facturée', 'ok'], ['stopping, puis stopped : en pause', 'warm'], ['shutting-down, puis terminated : perdue', 'bad'])]],
    '15:6': [['Il n\'en reste rien', 'L\'instance est encore affichée un moment, mais son disque système est effacé. `start-instances` serait refusé.', 'rs:in:*', G('rs:in:*')], ['Un garde-fou', 'La protection contre la résiliation ajoute une étape volontaire : il faut la retirer avant de détruire.', 'board', B('avant de résilier', ['protéger : --disable-api-termination', 'ok'], ['sauvegarder : create-snapshot', 'ok'], ['hésiter : stop-instances d\'abord', 'key'])]],
    '16:1': [['Un disque à part', 'Un volume EBS n\'est pas dans la machine : il y est relié par le réseau d\'AWS. L\'instance peut s\'arrêter, le disque reste.', 'all', G('rg:eu-west-3')], ['Volume et instantané', 'Le volume sert tous les jours, dans une seule zone. L\'instantané est une photo, valable dans toute la région.', 'board', B('deux objets, deux usages', ['volume : un disque, dans une zone', 'key'], ['instantané : une photo, dans la région', 'key'], ['restaurer : photo vers nouveau volume', 'ok'])]],
    '16:7': [['Deux volumes qui ne servent à rien', '`available` ne veut pas dire « prêt », mais « rattaché à rien ». Les deux sont facturés, chaque mois.', 'all', G('rs:vo:*')], ['Le ménage régulier', 'Un filtre retrouve les volumes oubliés. Les instantanés s\'accumulent aussi : on leur fixe une durée de vie.', 'board', B('à chercher chaque mois', ['--filters Name=status,Values=available', 'key'], ['instantanés trop vieux', 'key'], ['Data Lifecycle Manager : le fait seul', 'ok'])]],
    '17:1': [['Aucun serveur à voir', 'Il n\'y a rien à installer ni à dimensionner. On crée une table, on y range des éléments, AWS s\'occupe des machines.', 'all', G('rg:eu-west-3')], ['Une clé, et le reste libre', 'La clé dit où ranger l\'élément, et comment le retrouver. Les autres champs peuvent varier d\'un élément à l\'autre. Il n\'y a pas de jointure.', 'board', B('la table scores', ['joueur : alice (la clé)', 'key'], ['score : 4200', ''], ['équipe : bleue, ou rien', 'dim'])]],
    '17:6': [['Lire tout, ou viser juste', '`scan` ouvre chaque tiroir. Avec deux joueurs, cela ne se voit pas. Avec dix millions, c\'est dix millions de lectures facturées.', 'rs:tb:scores', G('rw:tb:scores*')], ['La clé se choisit d\'après les questions', 'On écrit d\'abord ce que l\'application demandera, puis on choisit la clé qui y répond sans tout lire.', 'board', B('combien d\'éléments lus ?', ['get-item : 1', 'ok'], ['query : ceux de la partition', 'ok'], ['scan : tous', 'bad'], ['une clé trop populaire : débit limité', 'warm'])]],
    '18:1': [['Déposer sans attendre', 'Sans file, si celui qui traite est en panne, la commande est perdue. Avec une file, elle attend son retour.', 'all', G('rg:eu-west-3')], ['Trois gestes', 'Le producteur envoie. Le consommateur reçoit, travaille, puis supprime. La suppression est à sa charge : c\'est sa façon de dire « c\'est fait ».', 'board', B('la vie d\'un message', ['1. send-message : il attend', 'key'], ['2. receive-message : il est caché 30 s', 'warm'], ['3. delete-message : terminé', 'ok'], ['pas supprimé : il réapparaît', 'bad'])]],
    '18:7': [['La file est vide, mais attention', 'SQS promet que chaque message sera livré, pas qu\'il ne le sera qu\'une fois. Un même message peut arriver en double.', 'rs:qu:commandes', G('rs:qu:commandes')], ['Un travail qu\'on peut refaire', 'Traiter deux fois la commande 1042 ne doit pas la facturer deux fois. On note ce qui est déjà fait, et on ignore le doublon.', 'board', B('prévoir les accidents', ['doublon : reconnaître la commande', 'key'], ['échec répété : file de lettres mortes', 'key'], ['ordre important : file FIFO', 'key'])]],
    '19:1': [['Une file attend déjà', 'La file `notif` existe. Elle ne recevra rien tant qu\'elle ne sera pas abonnée à un sujet.', 'rs:qu:notif', G('rs:qu:notif')], ['Une file partage, un sujet répète', 'Dans une file, un message est traité par un seul consommateur. Un sujet, lui, donne une copie à chaque abonné.', 'board', B('SQS ou SNS ?', ['SQS : un message, un seul lecteur', 'key'], ['SNS : un message, tous les abonnés', 'key'], ['SQS garde, SNS ne garde rien', 'warm'])]],
    '19:7': [['Le sujet pousse, la file garde', 'SNS livre et oublie. La file, derrière, garde le message jusqu\'à ce que l\'équipe soit prête.', 'all', P(['rs:to:alertes', 'rs:qu:notif', 'une copie'])], ['La file doit dire oui', 'Sur le vrai AWS, la file refuse le sujet tant que sa politique ne l\'autorise pas. L\'abonnement réussit, mais rien n\'arrive.', 'board', B('abonnement sans message ?', ['politique de la file : sqs:SendMessage', 'key'], ['pour le service sns.amazonaws.com', 'key'], ['l\'émulateur de ce cours ne vérifie pas', 'dim'])]],
    '20:1': [['Des journaux dispersés', 'Dix instances, dix fichiers à lire. Et quand une instance disparaît, ses journaux partent avec elle. On les envoie donc ailleurs.', 'all', G('rg:eu-west-3')], ['Trois niveaux', 'Un groupe par application, un flux par machine, puis les lignes. Les réglages se posent sur le groupe.', 'board', B('CloudWatch Logs', ['groupe : /app/web', 'key'], ['flux : web-1', ''], ['événement : GET /accueil 200', 'dim'], ['rétention : sur le groupe', 'warm'])]],
    '20:7': [['Une date de péremption', 'Avec 14 jours, le groupe ne grossit plus sans fin. Sans ce réglage, tout était gardé pour toujours, et facturé.', 'rs:lg:/app/web', G('rw:lg:/app/web|keep')], ['Chercher, ou être prévenu', 'Une recherche répond quand on la lance. Un filtre de métrique compte les erreurs en continu, et une alarme prévient.', 'board', B('des journaux à l\'alerte', ['filtre de métrique : compte les 500', 'key'], ['alarme : au-delà de 10 par minute', 'key'], ['jamais de mot de passe dans une ligne', 'bad'])]],
    '21:1': [['Un tableau de réglages', 'L\'application ne contient aucune adresse, aucun mot de passe. Elle vient les lire ici au démarrage.', 'rs:ps:ssm', G('rs:ps:ssm')], ['Des noms en forme de chemins', 'Même application, deux environnements : seul le chemin change. Le même code marche partout.', 'board', B('/application/environnement/nom', ['/app/prod/db-host', 'key'], ['/app/test/db-host', 'key'], ['String : en clair', ''], ['SecureString : chiffré avec KMS', 'ok'])]],
    '21:7': [['Le chemin porte aussi les droits', 'Une politique qui autorise `/app/prod/*` ouvre ces deux paramètres, et aucun autre. Bien nommer, c\'est déjà protéger.', 'rs:ps:ssm', G('rw:ps:ssm*')], ['Parameter Store ou Secrets Manager ?', 'Le premier est simple et gratuit pour l\'usage courant. Le second sait changer un mot de passe tout seul, à dates fixes.', 'board', B('où ranger quoi ?', ['adresse, option : Parameter Store', 'key'], ['secret stable : SecureString', 'key'], ['mot de passe à renouveler : Secrets Manager', 'ok'])]],
    '22:1': [['Un coffre, pas un tableau', 'Il chiffre, il note qui a ouvert, et il sait changer la combinaison. Il est encore vide.', 'all', G('rg:eu-west-3')], ['Pourquoi changer un secret ?', 'Un mot de passe volé ne sert plus après la rotation. Faite à la main, on l\'oublie. Faite par AWS, elle a lieu.', 'board', B('Secrets Manager', ['chiffré avec KMS', 'ok'], ['chaque lecture notée dans CloudTrail', 'ok'], ['rotation automatique, à dates fixes', 'ok'], ['facturé par secret, chaque mois', 'warm'])]],
    '22:7': [['Encore là, mais fermé', 'Le secret est condamné. On ne peut plus le lire, mais on peut encore le sauver avec `restore-secret`.', 'rs:se:prod/base', G('rs:se:prod/base')], ['Bien lire un secret', 'Chaque lecture est facturée et passe par le réseau. On le garde en mémoire quelques minutes, jamais dans un fichier.', 'board', B('dans l\'application', ['en mémoire, quelques minutes', 'ok'], ['écrit sur le disque', 'bad'], ['relu à chaque requête', 'warm'], ['GetSecretValue : à limiter par IAM', 'key'])]],
    '23:1': [['Une clé qu\'on ne voit jamais', 'KMS ne te donne pas la clé. C\'est toi qui lui envoies le texte, et il rend le résultat.', 'all', G('rg:eu-west-3')], ['Deux droits à vérifier', 'Pour lire un objet chiffré, il faut le droit sur l\'objet et le droit de déchiffrer. Retirer le second ferme tout, d\'un seul geste.', 'board', B('lire un objet S3 chiffré par KMS', ['s3:GetObject sur l\'objet', 'key'], ['kms:Decrypt sur la clé', 'key'], ['chaque usage est noté dans CloudTrail', 'ok'])]],
    '23:6': [['Une clé pour emballer des clés', 'Un appel direct chiffre 4 Ko au plus. Pour un gros fichier, KMS fournit une clé de données : elle chiffre sur place, puis on ne garde que sa version chiffrée.', 'board', B('chiffrement par enveloppe', ['1. KMS donne une clé de données', 'key'], ['2. elle chiffre le gros fichier', ''], ['3. on jette la clé en clair', 'warm'], ['4. on garde la clé chiffrée, à côté', 'ok'])], ['Supprimer la clé, c\'est tout perdre', 'Tout ce qu\'elle protège devient illisible, sauvegardes comprises. D\'où le délai imposé, et l\'idée de la désactiver d\'abord.', 'rs:ky:*', G('rs:ky:*')]],
    '24:1': [['Un texte qui décrit deux ressources', 'Rien n\'existe encore chez AWS. Ce fichier dit ce que l\'on veut, pas comment le faire.', 'left'], ['Le premier objet', '`Bucket` est un nom interne au modèle. `Type` dit quoi créer, `Properties` donne ses réglages.', 'code', /Bucket/], ['Le second', 'Une file SQS. Si l\'une avait besoin de l\'autre, CloudFormation trouverait seul le bon ordre.', 'code', /File|SQS|Queue/]],
    '24:7': [['Tout est parti, sauf le fichier', 'Le bucket et la file ont disparu avec la pile. Le modèle, lui, est toujours là : une commande suffit pour tout recréer.', 'left', G('fi:pile.yaml')], ['Ne pas toucher à la main', 'Si tu changes la file depuis la console, le modèle ne le sait pas. La pile dérive, et la prochaine mise à jour peut surprendre.', 'board', B('travailler avec une pile', ['changer : par le modèle', 'ok'], ['prévoir : change set', 'ok'], ['garder : DeletionPolicy: Retain', 'key'], ['modifier à la main : dérive', 'bad'])]],
    '25:1': [['Un nom vers une adresse', 'Un navigateur ne sait pas où est `www.exemple.org`. Il demande à la zone du domaine, qui répond par une adresse.', 'all', G('rg:global')], ['Ce que contient une zone', 'Chaque ligne associe un nom, un type et une valeur, avec une durée pendant laquelle la réponse peut être gardée en mémoire.', 'board', B('les types courants', ['A : une adresse IPv4', 'key'], ['AAAA : une adresse IPv6', 'key'], ['CNAME : un autre nom', 'key'], ['MX : le serveur de courrier', ''], ['TXT : un texte, souvent une preuve', ''])]],
    '25:3': [['Un lot de changements', 'Route 53 ne reçoit pas des lignes une par une, mais un lot. Il est appliqué en entier, ou pas du tout.', 'left'], ['Créer ou remplacer', '`UPSERT` crée l\'enregistrement s\'il manque, le remplace sinon. On peut donc relancer la commande sans erreur.', 'code', /UPSERT/], ['La ligne à écrire', '`www.exemple.org` mène à `203.0.113.25`. Avec un TTL de 300, les réponses peuvent être gardées 5 minutes.', 'code', /Name|TTL|Value/]],
    '25:6': [['La zone est prête, mais seule', 'Elle connaît la réponse, mais personne ne lui pose la question tant que le registraire du domaine désigne d\'autres serveurs.', 'rs:zo:*', G('rs:zo:*')], ['Avant de déménager un site', 'Un TTL long fait durer l\'ancienne adresse chez les visiteurs. On le baisse la veille, on migre, puis on le remonte.', 'board', B('mise en service', ['1. donner les 4 NS au registraire', 'key'], ['2. baisser le TTL avant de migrer', 'key'], ['3. alias vers un répartiteur, pas une IP', 'ok'])]],
    '26:1': [['Des étiquettes sur chaque objet', 'Deux buckets et une file, de services différents. Leurs tags disent à quel projet ils appartiennent.', 'all', G('rw:bk:tag-demo-a|tags', 'rw:bk:tag-demo-b|tags', 'rw:qu:tag-file|tags')], ['Trois tags pour commencer', 'Le projet répartit la facture. L\'environnement dit ce qu\'on peut effacer. Le propriétaire dit à qui demander.', 'board', B('convention minimale', ['Projet = refonte', 'key'], ['Env = test', 'key'], ['Owner = equipe-web', 'key'], ['projet = Refonte : un autre tag', 'bad'])]],
    '26:6': [['Il reste la production', '`tag-demo-b` n\'était pas étiqueté `test` : le ménage l\'a épargné. Sans tag, il aurait fallu deviner.', 'rs:bk:tag-demo-b', G('rs:bk:tag-demo-b')], ['Un tag oublié ne prévient pas', 'Une ressource sans tag n\'apparaît dans aucune recherche, et sa dépense n\'est attribuée à personne. On impose donc les tags à la création.', 'board', B('faire respecter les tags', ['modèles : tags par défaut', 'ok'], ['AWS Config : signale les absents', 'ok'], ['facturation : activer chaque tag', 'key'])]],
    '27:8': [['Trois protections, trois rôles', 'Le chiffrement protège les disques. La politique impose HTTPS. Le blocage empêche toute ouverture au public.', 'rs:bk:donnees-securisees', G('rw:bk:donnees-securisees*')], ['Un Deny vise aussi son auteur', 'Écrit sans condition, il t\'enferme dehors avec tout le monde. Seul l\'utilisateur racine peut alors retirer la politique.', 'board', B('avant d\'appliquer un Deny', ['Condition présente ?', 'key'], ['testé sur un bucket d\'essai ?', 'key'], ['Deny s3:* sans condition : enfermé', 'bad'])]],
    '28:7': [['Une clé qui trie', 'Les commandes d\'alice sont rangées ensemble, par numéro. `query` ouvre ce groupe et ignore bob.', 'rs:tb:commandes', G('rw:tb:commandes|i/alice/1', 'rw:tb:commandes|i/alice/2')], ['La partition brûlante', 'Si une seule clé reçoit presque tout le trafic, une seule partition travaille. Le débit plafonne, même si la table est presque inactive.', 'board', B('choisir la clé de partition', ['client : beaucoup de valeurs', 'ok'], ['date du jour : une seule valeur', 'bad'], ['pays : quelques valeurs', 'warm'])]],
    '29:8': [['Le message fautif est à l\'écart', 'La file principale est libre : les autres commandes passent. Le message défectueux attend qu\'on l\'examine.', 'all', G('rs:qu:commandes-dlq', 'rs:qu:commandes')], ['Un cimetière qu\'on surveille', 'Personne ne lit une file de lettres mortes par plaisir. Une alarme doit sonner dès qu\'un message y arrive.', 'board', B('quand un message y tombe', ['1. l\'alarme prévient', 'key'], ['2. on lit le message, on corrige la cause', 'key'], ['3. redrive : retour dans la file', 'ok'], ['rejouer sans corriger : il revient', 'bad'])]],
    '30:6': [['Elle crie dans le vide', 'L\'alarme est bien en état `ALARM`, mais aucune action n\'est branchée. L\'état a changé, et personne n\'en sait rien.', 'rs:al:trop-de-requetes', G('rs:al:trop-de-requetes')], ['Brancher la suite', '`--alarm-actions` reçoit l\'ARN d\'un sujet SNS. Le sujet prévient ensuite tous ses abonnés.', 'board', B('de la mesure au téléphone', ['métrique : 120 requêtes', ''], ['alarme : au-dessus de 100', 'warm'], ['sujet SNS : alertes', 'key'], ['abonnés : courriel, SMS, file', 'ok'])]],
    '30:7': [['Une moyenne cache un pic', 'Dix secondes à 1 000 requêtes, noyées dans cinq minutes calmes, donnent une moyenne rassurante. La statistique compte autant que le seuil.', 'board', B('un pic de 10 s à 1 000, puis rien', ['moyenne sur 5 min : environ 33', 'dim'], ['maximum sur 1 min : 1 000', 'bad'], ['seuil 100 : l\'un sonne, l\'autre non', 'key'])], ['Le silence est aussi un signal', 'Une application plantée n\'envoie plus rien. Par défaut, l\'alarme passe à `INSUFFICIENT_DATA`. `--treat-missing-data breaching` la fait sonner.', 'rs:al:trop-de-requetes', G('rs:al:trop-de-requetes')]],
    '31:6': [['Le répartiteur lit la demande', 'Un ALB comprend HTTP : il peut choisir selon l\'adresse demandée. Un NLB ne voit que des connexions TCP, mais il est plus rapide.', 'all', P(['web', 'rs:lb:frontal', 'GET /'], ['rs:lb:frontal', 'rs:tg:web', 'forward'])], ['Que teste-t-on vraiment ?', 'Le répartiteur croit la page de santé. Si elle répond 200 alors que la base est en panne, il continue d\'envoyer des visiteurs.', 'board', B('une bonne page de santé', ['/ : répond même si tout est cassé', 'bad'], ['/sante : teste la base et le cache', 'ok'], ['réponse 200 : on envoie du trafic', 'key'], ['autre réponse : on écarte la cible', 'key'])]],
    '32:1': [['Un fichier de deux lignes', 'Pas de serveur, pas de port, pas de boucle qui attend. Seulement une fonction, prête sur ton poste avec son archive.', 'left'], ['Ce qu\'AWS appellera', '`handler` reçoit l\'événement et le contexte. Quand un événement arrive, AWS appelle cette fonction, et rien d\'autre.', 'code', /def handler/], ['Ce qu\'elle rend', 'Elle lit `nom` dans l\'événement et renvoie un objet. AWS le transforme en JSON.', 'code', /return/]],
    '32:5': [['Deux appels, deux durées', 'La première ligne facture 98 ms, la seconde 2 ms. Le code est le même : seul le démarrage fait la différence.', 'rs:lg:/aws/lambda/bonjour', G('rw:lg:/aws/lambda/bonjour|e/0', 'rw:lg:/aws/lambda/bonjour|e/1')], ['Où passe le temps ?', 'À froid, il faut préparer l\'environnement et charger le code. Ensuite, la copie reste prête quelques minutes.', 'board', B('durée facturée', ['1er appel : 95,71 ms de démarrage', 'warm'], ['          + 1,64 ms de travail', 'key'], ['2e appel : 1,12 ms de travail', 'key'], ['facturé : 98 ms, puis 2 ms', 'ok'])]],
    '32:8': [['Deux réglages au nom voisin', 'La concurrence réservée est un plafond, sans coût. La concurrence provisionnée garde des copies allumées, et se paie.', 'board', B('réservée ou provisionnée ?', ['réservée : au plus 50 copies', 'key'], ['provisionnée : 5 copies toujours prêtes', 'key'], ['réservée : gratuite', 'ok'], ['provisionnée : payée même au repos', 'warm'])], ['Une copie n\'a pas de mémoire', 'La copie chaude a disparu avec le changement de réglages. Ce qu\'elle avait gardé en mémoire ou dans `/tmp` est perdu.', 'rs:fn:bonjour', G('rs:fn:bonjour')]],
    '33:8': [['Des machines interchangeables', 'Le groupe peut en remplacer une à tout instant. Celle d\'hier et celle d\'aujourd\'hui doivent se valoir.', 'all', G('rs:in:*')], ['Rien d\'important sur place', 'Tout ce qui doit survivre va ailleurs. Une base de données sur une seule instance Spot peut disparaître en deux minutes.', 'board', B('où garder…', ['les sessions : base ou cache', 'key'], ['les fichiers : S3', 'key'], ['les journaux : CloudWatch', 'key'], ['la base : jamais sur une Spot unique', 'bad'])]],
    '34:6': [['Deux chefs d\'orchestre', 'À gauche ou à droite, le travail est le même : garder le bon nombre de conteneurs en marche. Seules les commandes et l\'écosystème changent.', 'all', G('rs:cl:prod', 'rs:ek:k8s')], ['Le choix, en quatre lignes', 'Aucun des deux n\'est meilleur en soi. L\'équipe et le reste du projet décident.', 'board', B('ECS ou EKS ?', ['tout sur AWS, petite équipe : ECS', 'key'], ['déjà Kubernetes : EKS', 'key'], ['plusieurs fournisseurs : EKS', 'key'], ['sans machine à gérer : Fargate', 'ok'])]],
    '34:7': [['Vide, mais facturé', 'Le plan de contrôle d\'EKS tourne en permanence : il est payé à l\'heure, même sans un seul conteneur. Un cluster ECS vide ne coûte rien.', 'rs:ek:k8s', G('rs:ek:k8s')], ['Fargate n\'est pas un troisième choix', 'C\'est une façon de fournir les machines, pour ECS comme pour EKS.', 'board', B('qui fait quoi ?', ['orchestrer : ECS ou EKS', 'key'], ['fournir les machines : EC2 ou Fargate', 'key'], ['cluster EKS d\'essai : à supprimer', 'warm'])]]
  };
  function tour(X, T, cat) {
    T.forEach(([title, words, where, what], i) => {
      const at = /\*$/.test(where || '') ? [...X.cur.keys()].find(x => x.startsWith(where.slice(0, -1))) || 'all' : where, c = say(X, title, words, at);
      if (cat && !i) { typed(c); if (cat.p && X.files[cat.p] !== undefined) open(X, c, cat.p); go(X, c, 'code', 'cli', cat.p, 0.45, 0.95, 'warm'); }
      if (what instanceof RegExp) mark(X, c, what); else if (what) what(c, X);
      if (cat) print(X, c, X.left / (T.length - i));
    });
    const l = T[T.length - 1];
    X.done(l[0], l[1]);
  }
  // Les textes propres à une étape. a : la demande, d : l'effet, r : la réponse, v : la variable, f : les filtres, e : echo, w : un fichier écrit,
  // l : la boucle, i : la commande entre parenthèses, s : l'attente, n : un chapitre de plus. Un nombre vise la énième commande aws
  const SAY = {
    '1:3': { r: ['Trois réponses en une', 'Le compte sur 12 chiffres, un identifiant, et l\'ARN : l\'adresse complète de cette identité. En cas de panne, c\'est la première chose à vérifier.'] },
    '1:5': { d: ['S3 regarde dans tout le compte', 'Aucun bucket. S3 répond par une liste vide, et le terminal n\'affiche rien : ce n\'est pas une erreur.'] },
    '2:2': { r: ['La fiche d\'alice', 'Son nom, un identifiant interne et son ARN. L\'ARN contient deux `:` à la suite : la place de la région est vide, car IAM n\'en a pas.'] },
    '2:4': { r: ['Le secret était là, une fois', 'La réponse contenait aussi `SecretAccessKey`. `--query` l\'a laissé de côté : il est perdu. Dans la vraie vie, on le range aussitôt dans un coffre.'] },
    '2:6': { d2: ['La clé d\'abord', 'Tant qu\'alice a une clé, IAM refuse de la supprimer. La clé part donc en premier.'], d3: ['Puis l\'utilisatrice', 'Plus de clé, plus de groupe, plus de politique : IAM accepte. Tout accès au nom d\'alice s\'arrête.'] },
    '3:4': { n: ['Rien à afficher, tout est en place', 'Pas de réponse, donc pas d\'erreur. Les futurs membres du groupe auront ces droits dès leur arrivée.'] },
    '3:5': { d1: ['Bob arrive, les mains vides', 'Un nouvel utilisateur, sans aucun droit. `>/dev/null` jette sa fiche, qui n\'intéresse personne ici.'], d2: ['Bob rejoint le groupe', 'Aucune politique n\'est écrite à son nom. Il lit le bucket `rapports` parce que le groupe `analystes` en a le droit.'] },
    '4:4': { n: ['Les deux serrures sont posées', 'La confiance dit qui peut endosser. Les droits disent quoi faire ensuite. Le rôle est prêt à servir.'] },
    '4:5': { r: ['Des clés qui expirent', 'L\'identifiant commence par `ASIA` : c\'est la marque d\'une clé temporaire. Dans une heure, elle ne vaudra plus rien, même volée.'], n: ['Et la confiance ?', 'Cette politique ne fait confiance qu\'à EC2. Le vrai AWS te refuserait donc le rôle, avec `AccessDenied`. L\'émulateur de ce cours ne vérifie pas ce point.'] },
    '5:1': { r: ['Le JSON, sans tri', 'Trois buckets, avec leur date de création, puis le propriétaire du compte. C\'est complet, mais long à lire.'] },
    '5:2': { r: ['Seulement les noms, en tableau', '`Buckets[].Name` prend le champ `Name` de chaque bucket. `--output table` les met dans un cadre, pour l\'œil humain.'] },
    '5:3': { r: ['Une ligne, prête pour un script', 'Mêmes noms, mais séparés par des tabulations, sans cadre ni guillemets. Une boucle `for` sait lire cela directement.'] },
    '5:4': { r: ['Un seul passe le filtre', 'Entre crochets, la question : le nom contient-il `beta` ? Le serveur a pourtant envoyé les trois buckets.'] },
    '5:5': { i: ['D\'abord, la liste', 'Le shell joue la commande entre parenthèses et remplace `$(…)` par les trois noms. La boucle fera un tour par nom.'], l: ['Trois tours, trois demandes', 'À chaque tour, `$b` vaut un nom de bucket. `aws s3 ls` le liste, `wc -l` compte les lignes : zéro, les buckets sont vides.'] },
    '5:6': { r: ['La réponse passe à jq', 'Sans `--query`, tout le JSON sort de l\'AWS CLI. Le tube l\'envoie à `jq` au lieu de l\'écran.'], f: ['jq fait le tri', '`.Buckets[].Name` : la même idée, une autre écriture. `-r` retire les guillemets. `jq` marche avec n\'importe quel JSON, pas seulement celui d\'AWS.'] },
    '7:3': { r: ['Rien à transférer', 'La commande n\'affiche rien, et n\'a rien envoyé. C\'est ce qui permet de la relancer après chaque modification.'] },
    '7:4': { w: ['Tu modifies la page', '`site/index.html` change sur ton poste. Le bucket garde l\'ancienne version pour l\'instant.'] },
    '7:5': { w: ['Tu supprimes la feuille de style', 'Elle n\'est plus sur ton poste. Dans le bucket, elle est toujours là : `sync` seul ne supprime jamais rien.'] },
    '8:3': { l: ['Trois dépôts, le même nom', 'À chaque tour, `echo` écrit un texte et `aws s3 cp -` l\'envoie sans passer par un fichier. Rien n\'est écrasé : chaque dépôt se pose au-dessus.'], r: ['Une seule est la courante', 'Trois lignes au même nom. `True` désigne la plus récente : c\'est elle qu\'une lecture ordinaire renvoie.'] },
    '8:4': { d2: ['Le bucket paraît vide', 'La liste ne montre rien : le marqueur est au-dessus de la pile. Les trois versions sont pourtant toujours là, dessous.'] },
    '8:5': { r: ['Le marqueur est une version comme une autre', 'Il est le plus récent, `True`, et porte son propre identifiant. Il suffira de le retirer pour que tout revienne.'] },
    '8:6': { i: ['D\'abord, trouver le marqueur', 'La commande entre parenthèses lit l\'identifiant de version du marqueur. Il prend la place de `$(…)`.'], d3: ['notes.txt est revenu', 'La lecture ordinaire trouve de nouveau la version 3. Le tiret, à la fin, demande d\'afficher le contenu au lieu de l\'enregistrer.'] },
    '9:2': { n: ['Quatre protections d\'un coup', 'Pas de réponse : c\'est réglé. Une future politique trop large sera refusée avant même d\'exister.'] },
    '9:5': { n: ['La règle est en vigueur', 'Une demande en HTTP serait refusée dès maintenant. En HTTPS, rien ne change pour toi.'] },
    '9:6': { f: ['Un JSON dans un JSON', 'La politique arrive comme un long texte. `jq -c` le relit et ne garde que l\'identifiant et l\'effet de chaque règle.'] },
    '10:2': { n: ['Une règle, puis on oublie', 'Rien ne se passe aujourd\'hui : aucun objet dans `logs/`. S3 appliquera la règle seul, une fois par jour.'] },
    '10:5': { f: ['On masque ce qui est secret', 'Le tube passe l\'adresse à `sed`, qui remplace la signature par « … ». Sans elle, le lien ne marche plus : c\'est voulu, il est affiché dans un cours.'] },
    '11:2': { v: ['', 'Le terminal n\'affiche rien. L\'identifiant est rangé dans `$VPC_ID` : toutes les commandes suivantes en auront besoin.'] },
    '11:3': { n: ['Un identifiant, pas un nom', '`vpc-` dit la famille, le reste est tiré au sort par AWS. C\'est cet identifiant que toutes les commandes demandent.'] },
    '12:3': { d2: ['La passerelle se fixe au VPC', 'Le VPC a maintenant une porte vers Internet. Le sous-réseau reste privé : aucune route n\'y mène encore.'] },
    '12:4': { d2: ['La sortie vers Internet', '`0.0.0.0/0` veut dire « tout le reste ». Ces paquets partiront vers la passerelle. Mais aucun sous-réseau ne suit encore cette table.'] },
    '12:6': { f: ['Raccourcir pour l\'écran', '`sed` remplace l\'identifiant de la passerelle par « igw-… ». Les deux routes, elles, sont bien celles d\'AWS.'] },
    '14:2': { e: ['La variable `$AMI` est déjà prête', 'Le shell met sa valeur à la place du nom, puis `echo` l\'affiche. AWS n\'est pas appelé.'], n: ['Une image, dans une région', 'Une AMI contient un système prêt à démarrer. Son identifiant ne vaut que dans sa région : la même image en a un autre ailleurs.'] },
    '14:4': { n: ['L\'instance a un identifiant', '`i-` pour instance. Le nom `web-1` n\'est qu\'un tag : deux instances peuvent porter le même, jamais le même identifiant.'] },
    '15:2': { r: ['`stopping`, pas encore `stopped`', 'AWS répond tout de suite, sans attendre la fin. L\'état se lit ensuite avec `describe-instances`.'] },
    '15:3': { r: ['`pending`, le temps de démarrer', 'La demande est acceptée. Quelques secondes plus tard, l\'instance sera `running`.'] },
    '15:4': { r: ['`running` : elle est repartie', 'Le démarrage est terminé. L\'état ne se devine pas : il se lit.'] },
    '15:5': { r: ['`shutting-down`, sans retour', 'Aucune confirmation n\'a été demandée. Dans un instant, elle sera `terminated`, et rien ne la fera revenir.'] },
    '16:3': { r: ['20 Gio, rattachés à rien', '`available` : le volume est prêt, mais aucune instance ne l\'utilise. La facture, elle, a déjà commencé.'] },
    '17:3': { n: ['Un élément, avec ses types', '`{"N": "4200"}` : un nombre, écrit entre guillemets. DynamoDB veut le type de chaque valeur, sans jamais le deviner.'] },
    '18:3': { n: ['Une file, une adresse', 'Le numéro du compte et le nom de la file sont dans l\'adresse. Les commandes SQS demandent cette URL, pas le nom.'] },
    '18:5': { r: ['La réponse est gardée', 'Le message et son reçu vont dans `$MSG`. Le reçu servira à supprimer le message : il change à chaque lecture.'], f: ['Lire le texte du message', '`echo` redonne la réponse gardée, et `jq` en sort le corps. Le consommateur connaît maintenant son travail.'] },
    '18:6': { a: ['Le travail est fait, on le dit', 'Le shell sort d\'abord le reçu de `$MSG`, puis l\'envoie à SQS. Sans ce reçu, SQS ne saurait pas quelle lecture valider.'] },
    '19:6': { r: ['Le message est arrivé', 'SNS a emballé le texte dans un JSON, avec le sujet et la date. La réponse passe à `jq` avant de s\'afficher.'], f: ['Sortir le texte de son emballage', '`.Message` garde le texte publié. Le reste de l\'enveloppe dit d\'où il vient et quand il est parti.'] },
    '20:4': { r: ['Aucune ligne rejetée', '`None` est une bonne nouvelle : `rejectedLogEventsInfo` est vide. Une ligne trop ancienne ou mal datée y serait signalée.'] },
    '21:5': { d: ['Elle reste illisible', 'Sans `--with-decryption`, AWS rend la valeur telle qu\'elle est rangée. On ne demande pas à KMS d\'ouvrir.'], f: ['Le début du texte chiffré', '`cut` ne garde que 12 caractères. Ce n\'est pas le mot de passe : c\'est ce que verrait quelqu\'un sans le droit de déchiffrer.'] },
    '22:3': { f: ['Un secret peut être un JSON', 'Utilisateur et mot de passe sont rangés ensemble. `jq` ne sort que l\'utilisateur : le mot de passe ne s\'affiche pas à l\'écran.'] },
    '23:4': { f: ['Du texte devenu bruit', '`cut` montre les 40 premiers caractères. La même phrase, chiffrée deux fois, donnerait deux résultats différents.'] },
    '23:5': { i: ['D\'abord, chiffrer', 'La commande la plus à l\'intérieur part en premier. Le texte est chiffré, puis `base64 -d` le remet en octets pour la suite.'] },
    '24:3': { f: ['L\'identifiant de la pile', '`sed` raccourcit la fin de l\'ARN pour l\'écran. La réponse est partie avant la fin de la création : l\'état se lit à part.'] },
    '25:2': { v: ['La valeur, nettoyée', 'AWS répond `/hostedzone/Z6E…`. `sed` retire le début, et le reste va dans `$ZONE_ID`.'] },
    '26:4': { r: ['Deux étiquettes, il faut les deux', 'Chaque filtre ajouté réduit la liste. `tag-demo-b` est du bon projet, mais pas de l\'environnement de test.'] },
    '26:5': { d1: ['Un premier objet de moins', 'Le bucket de test était vide : S3 accepte de le supprimer.'], i: ['D\'abord, l\'adresse de la file', '`delete-queue` veut une URL. La commande entre parenthèses la retrouve à partir du nom.'] },
    '27:2': { n: ['Sans changer l\'application', 'Elle envoie ses fichiers comme avant. S3 les chiffre à l\'arrivée et les déchiffre à la lecture, pour qui en a le droit.'] },
    '28:2': { l: ['Deux commandes pour alice', 'À chaque tour, `$i` donne le numéro. Même client, numéro différent : ce sont bien deux éléments distincts.'], d3: ['Une commande pour bob', 'Même numéro qu\'une commande d\'alice, mais un autre client. La clé complète est différente : rien n\'est écrasé.'] },
    '28:4': { n: ['Le reste n\'a pas bougé', 'Pas de réponse, sauf si on la demande avec `--return-values`. Seul `statut` a changé.'] },
    '29:1': { r2: ['Il faut aussi son ARN', 'L\'URL sert à parler à la file. L\'ARN sert à la désigner depuis une autre file. Il va dans `$DLQ_ARN`.'] },
    '29:4': { r: ['Le consommateur a le message', 'Il devrait le traiter, puis le supprimer. Ici, il plante : personne ne dira à SQS que le travail est fait.'], s: ['Deux secondes plus tard', 'Le délai de visibilité, d\'une seconde, a expiré. Personne n\'a supprimé le message : il redevient visible, avec une réception au compteur.'] },
    '29:5': { d: ['Le même message, encore', 'Il est revenu tout seul. C\'est sa seconde réception : la limite est atteinte.'], s: ['Deux secondes plus tard', 'Toujours pas supprimé. Le message réapparaît, mais il a déjà été reçu 2 fois : la prochaine demande le fera partir.'] },
    '29:6': { r: ['La file ne rend rien', '`None` : aucun message. Il n\'est pas perdu, il a changé de file.'] },
    '29:7': { r: ['Il est là, intact', 'Le texte n\'a pas changé. On peut chercher la cause sans bloquer les autres commandes.'] },
    '30:5': { d1: ['L\'alarme sonne, pour de faux', 'On force l\'état `ALARM` à la main. Pratique pour vérifier que le message arrive bien jusqu\'à l\'astreinte.'], r: ['`ALARM`, mais pas pour longtemps', 'À la prochaine évaluation, CloudWatch remettra l\'état réel. Le test ne dérègle rien.'] },
    '31:1': { v1: ['', 'Le réseau par défaut suffit pour cet essai. Son identifiant va dans `$VPC`.'] },
    '32:3': { a: ['Un événement part vers Lambda', 'Le JSON est l\'événement. En production, il viendrait d\'une requête HTTP ou d\'un fichier déposé dans S3 ; ici, c\'est toi qui l\'envoies.'], r: ['Deux réponses', 'À l\'écran, le compte rendu de l\'appel : 200, tout s\'est bien passé. Le résultat de la fonction, lui, est écrit dans `reponse.json`.'] },
    '32:4': { f: ['Ne garder que la facture', '`grep REPORT` ne garde qu\'une ligne par appel. La première compte un démarrage à froid, la seconde non.'] },
    '33:3': { r: ['Deux instances, sans `run-instances`', 'Personne ne les a lancées à la main. `InService` : elles comptent dans le groupe. `Healthy` : elles répondent.'] },
    '33:5': { r: ['La remplaçante est là', 'Une ancienne, une nouvelle. Le groupe n\'a pas réparé l\'instance perdue : il en a lancé une autre, à partir du même modèle.'] },
    '34:4': { r: ['4 voulues', 'La réponse part tout de suite. Le service lance les deux tâches manquantes en arrière-plan.'] }
  };

  // ------------------------------------------------------------------------
  // Le film d'une commande
  // ------------------------------------------------------------------------
  function film(ctx, L) {
    const F = new Scene3d.Film(), before = ctx.before, r = ctx.cmd ? Sim.run(ctx.cmd, before) : null, acts = r ? r.acts : [];
    const S = W.world(L, before, acts.map(a => a.S).filter(Boolean), ctx.after), Q = W.geometry(L, S, acts), key = `${L.n}:${ctx.i + 1}`;
    Object.assign(F, { panels: [], boards: [], world: S, geo: Q });
    const X = { F, ctx, L, S, G: Q, key, state: before, files: { ...before.files }, cur: W.facts(before, L), left: ctx.out.length, pn: -1, n: 0, nth: 0, lamps: [], skip: null, first: true };
    // Les textes propres à une étape. Une clé suivie d'un nombre vise la énième commande aws
    X.said = k => { const s = !ctx.free && SAY[key] || {}; return s[k + X.nth] || (X.nth > 1 && /^[adri]$/.test(k) ? undefined : s[k]); };
    X.done = (a, b) => { F.done = [a, b]; };
    // Le fichier ouvert au départ : celui que la commande cite
    const cited = Object.keys(before.files).filter(f => !/\.zip$/.test(f)), first = cited.find(f => ctx.cmd && ctx.cmd.includes(f)) || cited[0];
    if (first) X.pn = panel(X, first, before.files[first]);
    if (ctx.waiting) F.chapter(0.01, 'À toi', 'Tape la commande pour voir ce qu\'elle fait ici. En attendant, touche un objet pour savoir ce que c\'est.', null); else if (!ctx.cmd) {
      if (TOURS[key]) tour(X, TOURS[key]); else F.chapter(1, 'À retenir', 'La scène suit ce qui vient de se passer.', null);
    } else if (!acts.length) { typed(say(X, 'Commande lancée', 'Voici sa réponse.', 'cli')); print(X, say(X, 'La réponse', 'Elle est affichée dans le terminal.', 'cli'), X.left); } else {
      for (let i = 0; i < acts.length; i++) {
        const a = acts[i], at = F.chapters.length;
        if (a.k === 'aws') X.nth++;
        if (a === X.skip) continue;
        if (a.turn) { const L1 = []; while (acts[i] && acts[i].turn && (!L1.length || acts[i].turn.i >= L1[L1.length - 1].turn.i)) L1.push(acts[i++]); i--; X.nth += L1.filter(x => x.k === 'aws').length - 1; loop(X, L1); X.n++; continue; }
        if (a.k === 'filter') { const L1 = [a]; while (acts[i + 1] && acts[i + 1].k === 'filter' && L1[L1.length - 1].sink.k === 'pipe') L1.push(acts[++i]); if (/^(arg)$/.test(L1[L1.length - 1].sink.k) || /^fileb?/.test(L1[L1.length - 1].sink.of || '')) { X.state = L1[L1.length - 1].S; continue; } filters(X, L1); X.n++; continue; }
        (PLAY[a.k] || PLAY.echo)(X, a, acts[i + 1]);
        if (a.S && X.state !== a.S && a !== X.skip && !X.skip) { if (F.chapters.length > at) settle(X, F.chapters[F.chapters.length - 1], a.S, 0.4, 0.9); X.state = a.S; }
        if (a.S) X.files = { ...a.S.files };
        X.n++;
      }
    }
    // Ce qui reste à montrer
    const end = F.chapters[F.chapters.length - 1], n = ctx.waiting ? 0 : settle(X, end, ctx.after, 0.1, 0.6);
    if (n && ctx.cmd) F.untold = `${n} objet${n > 1 ? 's' : ''}`;
    if (X.left && ctx.cmd) end.print(X.left, 0.3, 0.95);
    X.lamps.forEach(k => end.set(k, 1, 0, 0.96, 1));
    if (!F.done) F.done = [end.title, end.text];
    F.home = [[9.5, 4.6, 0.8], 760];
    return F;
  }

  return { film, SAY, TOURS, OPS };
})();
