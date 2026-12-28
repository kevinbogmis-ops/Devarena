// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LE DÉCOR AWS
// À gauche, ton poste : le terminal, tes fichiers, les variables du shell. Au centre, la porte de l'API : toute commande y passe,
// AWS y vérifie qui tu es, puis ce que tu as le droit de faire. Au fond, les ressources, rangées par région ;
// IAM et Route 53 n'appartiennent à aucune région. Une ressource est une armoire dont les tiroirs montrent le vrai contenu.
// Les leçons de réseau remplacent les armoires par un plan : VPC, sous-réseaux, passerelle, instances.
// Devant, le tableau : la réponse d'AWS, champ par champ, et ce que --query en garde.
// L'état d'une étape est décrit en tête de scene-aws-sim.js. Les films sont dans scene-aws-films.js.
// Dépend de scene3d.js, scene-aws-text.js et scene-aws-sim.js.
// ==========================================================================

const AwsWorld = (() => {
  const { iso, mix, clamp, slab, wall, quad, laptop } = Scene3d;
  const Sim = AwsSim, REGION = Sim.REGION, PLACES = { 'eu-west-3': 'Paris', 'us-east-1': 'Virginie', 'eu-west-1': 'Irlande' };
  const RH = 0.36, CH = 0.187, MAXC = 46, MAXR = 13, YP = 7.2, YB = 13.5, XB = 7.2;
  const near = (x, y) => x + y;
  const TONE = { ok: '#76d275', warm: '#f3d08a', bad: '#ea8f8f', dim: '#8c94a8', key: '#8fe6da', '': '#dfe3ec' };
  const ROW = { obj: '#2f6f68', set: '#54457a', msg: '#35618a', hid: '#333a4a', key: '#86692f', bad: '#7d4448', log: '#3f4b66', who: '#7a4a68' };
  const LAMP = { ok: ['#2f6b4a', '#76d275'], warm: ['#8a6d33', '#f3d08a'], off: ['#3a4152', '#8c94a8'], bad: ['#7d4448', '#ea8f8f'] };
  const cut = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  const short = id => id.replace(/^((?:vpc|subnet|igw|rtb|sg|i|vol|snap|lt)-\w{6})\w+$/, '$1…').replace(/^(\w{8})-\w{4}-.*$/, '$1…');
  const NET = [11, 12, 13, 14, 15, 31, 33], WEB = [10, 12, 13, 14, 15, 31], GLOBAL = /^(us|gr|po|ro|zo):/;
  const s = n => (n > 1 ? 's' : '');
  const tagOf = (r, k) => ((r.tags || []).find(t => t[0] === k) || [])[1];

  // --- Une armoire : son titre, son voyant, ses tiroirs [clé, ligne du haut, ligne du bas, couleur] ---
  const who = p => [].concat(p.Principal && (p.Principal.Service || p.Principal.AWS) || p.Principal || '?').join(', ');
  const rule = p => { const l = [].concat(p.Statement)[0], tls = l.Condition && l.Condition.Bool && 'aws:SecureTransport' in l.Condition.Bool; return tls ? `${l.Effect} si pas HTTPS` : `${l.Effect} ${[].concat(l.Action).join(', ')}`; };
  const val = v => (v ? v.S !== undefined ? v.S : v.N !== undefined ? v.N : '…' : '');
  const body = m => { try { const j = JSON.parse(m.b); return j.Message || m.b; } catch (e) { return m.b; } };
  const KIND = {
    us: (n, r) => ({ sub: 'utilisateur IAM', rows: [...r.keys.map(k => ['k/' + k.id, k.id, `clé d'accès : ${k.s === 'Active' ? 'active' : 'désactivée'}`, k.s === 'Active' ? 'key' : 'hid']), ...r.pol.map(p => ['p/' + p, p, 'politique attachée', 'set'])] }),
    gr: (n, r) => ({ sub: 'groupe IAM', rows: [...r.pol.map(p => ['p/' + p, p, 'politique attachée', 'set']), ...r.users.map(u => ['u/' + u, u, 'membre du groupe', 'who'])] }),
    po: (n, r) => ({ sub: 'politique IAM', rows: [].concat(r.doc.Statement).flatMap((l, i) => [].concat(l.Action || []).map(a => [`s/${i}${a}`, `${l.Effect} ${a}`, 'sur ' + [].concat(l.Resource || '*').map(x => x.split(':').pop()).join(', '), l.Effect === 'Deny' ? 'bad' : 'obj'])) }),
    ro: (n, r) => ({ sub: 'rôle IAM', rows: [['t', 'confiance', 'pour ' + [].concat((r.trust || {}).Statement || []).map(who).join(', '), 'who'], ...Object.keys(r.inl || {}).map(p => ['i/' + p, p, 'droits du rôle', 'set']), ...(r.pol || []).map(p => ['p/' + p, p, 'politique attachée', 'set']), ...(r.ses ? [['e', 'session ' + r.ses.n, `clés valables ${r.ses.d / 60} min`, 'key']] : [])] }),
    bk: (n, r) => ({ sub: r.stack ? 'bucket S3, de la pile' : 'bucket S3', rows: [
      ...Object.keys(r.objs).sort().flatMap(k => r.objs[k].map((v, i, a) => ['o/' + k + (r.ver ? '#' + v.v : ''), k, v.d ? 'marqueur de suppression' : r.ver ? `version ${a.filter(x => !x.d).length - a.slice(0, i).filter(x => !x.d).length}${i ? '' : ', courante'}` : `${v.n} octets${v.e ? ', chiffré' : ''}`, v.d ? 'bad' : i ? 'hid' : 'obj'])),
      ...(r.ver ? [['ver', 'versionnement', r.ver === 'Enabled' ? 'activé' : 'suspendu', 'set']] : []), ...(r.enc ? [['enc', 'chiffrement', `${r.enc.alg}, par défaut`, 'set']] : []), ...(r.pab ? [['pab', 'accès public', Object.values(r.pab).every(Boolean) ? 'bloqué' : 'bloqué en partie', 'set']] : []), ...(r.policy ? [['pol', 'politique', rule(r.policy), 'set']] : []), ...(r.life ? [['life', 'cycle de vie', r.life.map(l => `${(l.Filter || {}).Prefix || 'tout'} : ${l.Expiration.Days} jours`).join(', '), 'set']] : []), ...tagRow(r)
    ] }),
    tb: (n, r) => ({ sub: 'table DynamoDB', rows: r.items.map(i => [`i/${r.keys.map(k => val(i[k[0]])).join('/')}`, r.keys.map(k => (k[1] === 'RANGE' ? 'n° ' : '') + val(i[k[0]])).join(', '), Object.keys(i).filter(k => !r.keys.some(x => x[0] === k)).map(k => `${k} : ${val(i[k])}`).join(', ') || 'la clé seule', 'obj']) }),
    qu: (n, r, S) => ({ sub: r.stack ? 'file SQS, de la pile' : 'file SQS', rows: [
      ...r.msg.map(m => { const h = (m.until || 0) - S.t; return ['m/' + m.id, body(m), h > 0 ? `${m.late ? 'retardé' : 'invisible'}, encore ${h} s` : m.n ? `visible, déjà reçu ${m.n} fois` : 'visible, jamais reçu', h > 0 ? 'hid' : 'msg']; }),
      ['vis', 'délai de visibilité', `${r.vis} seconde${s(r.vis)}`, 'set'], ...(r.dlq ? [['dlq', 'redirection', `après ${r.max} réceptions : ${r.dlq}`, 'set']] : []), ...tagRow(r)
    ] }),
    to: (n, r) => ({ sub: 'sujet SNS', rows: r.subs.map(x => ['a/' + x.id, x.p === 'sqs' ? 'file ' + x.to.split(':').pop() : x.to, `abonné ${x.p}`, 'who']) }),
    lg: (n, r) => ({ sub: 'groupe de journaux', rows: [...r.ev.map((e, i) => ['e/' + i, e.line ? 'REPORT ' + ((/RequestId: (\S+)/.exec(e.m) || [])[1] || '') : e.m, e.line ? (/Init Duration/.test(e.m) ? 'facturé 98 ms, avec démarrage' : 'facturé 2 ms') : 'flux ' + e.s, / 5\d\d$/.test(e.m) ? 'bad' : 'log']), ...r.st.filter(x => !r.ev.some(e => e.s === x)).map(x => ['f/' + x, 'flux ' + x, 'encore vide', 'log']), ['keep', 'rétention', r.keep ? `${r.keep} jours` : 'illimitée', 'set']] }),
    me: (n, r) => ({ title: n.split('/').pop(), sub: 'métrique, ' + n.split('/')[0], rows: r.pts.map((p, i) => ['p/' + i, String(p), `mesure ${i + 1}`, 'log']) }),
    al: (n, r) => ({ sub: 'alarme CloudWatch', lamp: { OK: ['OK', 'ok'], ALARM: ['ALARM', 'bad'] }[r.s] || ['sans données', 'off'], rows: [['t', `${{ Sum: 'somme', Average: 'moyenne', Maximum: 'maximum', Minimum: 'minimum' }[r.stat] || r.stat} ${{ GreaterThanThreshold: '>', GreaterThanOrEqualToThreshold: '≥', LessThanThreshold: '<', LessThanOrEqualToThreshold: '≤' }[r.op] || ''} ${r.th}`, `${r.me.split('/').pop()}, sur ${r.per} s`, 'set']] }),
    se: (n, r) => ({ sub: 'secret', lamp: r.del ? ['condamné', 'bad'] : null, rows: [...r.v.map((v, i) => ['v/' + v.id, `version ${i + 1}`, (Sim.stage(r, i) || ['sans étiquette']).join(', '), i === r.v.length - 1 ? 'key' : 'hid']).reverse(), ...(r.del ? [['del', 'suppression', `dans ${r.del} jours`, 'bad']] : [])] }),
    ky: (n, r) => ({ title: r.alias[0] || 'clé ' + short(n), sub: 'clé KMS', lamp: r.s === 'Enabled' ? ['active', 'ok'] : r.s === 'Disabled' ? ['désactivée', 'off'] : ['condamnée', 'bad'], rows: [['mat', 'la clé elle-même', 'ne sort jamais d\'ici', 'key'], ...r.alias.map(a => ['a/' + a, a, 'alias', 'set']), ...(r.rot ? [['rot', 'rotation', 'tous les 365 jours', 'set']] : []), ...(r.d ? [['del', 'suppression', `dans ${r.d} jours`, 'bad']] : [])] }),
    st: (n, r) => ({ sub: 'pile CloudFormation', lamp: [r.s.replace('_COMPLETE', '').toLowerCase() === 'update' ? 'à jour' : 'créée', 'ok'], rows: r.res.map(x => ['r/' + x.id, x.id, x.type.replace('AWS::', ''), 'obj']) }),
    zo: (n, r) => ({ title: r.n, sub: 'zone Route 53', rows: [['ns', 'NS et SOA', 'créés avec la zone', 'set'], ...r.rec.map(x => [`r/${x.n}${x.t}`, x.n, `${x.t} ${x.v.join(', ')}, ${x.ttl} s`, 'obj'])] }),
    vo: (n, r) => ({ title: short(n), sub: 'volume EBS', rows: [['z', `${r.size} Gio`, `${r.type}, ${REGION}${r.az}`, 'obj'], ['u', 'available', 'rattaché à aucune instance', 'hid'], ...(r.snap ? [['s', 'restauré depuis', short(r.snap), 'log']] : [])] }),
    sp: (n, r) => ({ title: short(n), sub: 'instantané EBS', rows: [['z', `${r.size} Gio`, r.desc || 'sans description', 'key']] }),
    lt: (n, r) => ({ sub: 'modèle de lancement', rows: [['t', r.type, r.ami, 'obj']] }),
    as: (n, r) => ({ sub: 'groupe Auto Scaling', rows: [['w', `souhaité : ${r.want}`, `entre ${r.min} et ${r.max}`, 'obj'], ...(r.goal ? [['g', `cible : ${r.goal} %`, 'de processeur, en moyenne', 'set']] : [])] }),
    tg: (n, r) => ({ sub: 'groupe cible', rows: [['h', `${r.proto} ${r.port}`, `santé testée sur ${r.path}`, 'set'], ...r.to.map(i => ['i/' + i, short(i), 'cible', 'who'])] }),
    fn: (n, r) => ({ sub: 'fonction Lambda', rows: [['c', r.h, r.rt, 'obj'], ['m', `${r.mem} Mo`, `${r.to} secondes au plus`, 'set'], ...(r.cc !== undefined ? [['cc', 'concurrence', `${r.cc} copie${s(r.cc)} au plus`, r.cc ? 'set' : 'bad']] : []), ...(r.warm ? [['w', 'une copie prête', 'encore chaude', 'key']] : [])] }),
    cl: (n, r, S) => ({ sub: 'cluster ECS', rows: Object.entries(r.sv).flatMap(([v, x]) => [['s/' + v, 'service ' + v, `${x.want} tâche${s(x.want)} voulue${s(x.want)}`, 'set'], ...Array.from({ length: Math.min(5, x.run) }, (q, i) => [`t/${v}${i}`, `tâche ${i + 1}`, `${(S.r['td:' + x.td.split(':')[0]] || {}).img || ''}, ${x.type === 'FARGATE' ? 'Fargate' : x.type}`, 'obj'])]) }),
    td: (n, r) => ({ sub: 'définition de tâche', rows: [['i', r.img, `port ${r.ports.join(', ')}`, 'obj'], ['c', `${r.cpu / 1024} vCPU`.replace('.', ','), `${r.mem} Mo`, 'set']] }),
    ek: () => ({ sub: 'cluster EKS', rows: [['k', 'Kubernetes', 'plan de contrôle géré', 'log']] }),
    ps: (n, r) => ({ title: 'Parameter Store', sub: 'paramètres SSM', rows: r.list.map(([p, x]) => ['p/' + p, p, x.type === 'SecureString' ? 'chiffré' : x.v[x.v.length - 1], x.type === 'SecureString' ? 'key' : 'obj']) }),
    rt: (n, r) => ({ title: 'table de routage', sub: short(n), rows: r.routes.map(([d, g]) => ['r/' + d, d, g === 'local' ? 'reste dans le VPC' : 'vers la passerelle', g === 'local' ? 'log' : 'obj']) }),
    sg: (n, r) => ({ title: r.n, sub: 'groupe de sécurité', rows: [...r.in.map(x => [`i/${x.port}${x.cidr}`, `entrée : ${x.port}/${x.proto}`, x.cidr === '0.0.0.0/0' ? 'depuis partout' : 'depuis ' + x.cidr, x.cidr === '0.0.0.0/0' && [22, 3389].includes(x.port) ? 'bad' : 'obj']), ['no', 'tout le reste', 'refusé en entrée', 'hid']] })
  };
  function tagRow(r) { return r.tags && r.tags.length ? [['tags', 'tags', r.tags.map(t => t.join('=')).join(', '), 'log']] : []; }

  // --- Tout ce qui peut apparaître ou disparaître : clé → détail. rs = une ressource, rw = un de ses tiroirs ---
  function facts(S, L) {
    const F = new Map();
    Object.entries(S.files).forEach(([p, t]) => F.set('fi:' + p, { p, t }));
    Object.entries(S.vars).filter(([n]) => n !== 'i' && n !== 'b' && n !== 'v').forEach(([n, v]) => F.set('va:' + n, { n, v }));
    const add = (k, r) => {
      const d = KIND[k.slice(0, 2)](k.slice(3), r, S);
      F.set('rs:' + k, { k, kind: k.slice(0, 2), n: d.title || k.slice(3), sub: d.sub, lamp: d.lamp ? d.lamp.join('/') : '', rg: r.rg || REGION, r });
      d.rows.forEach(([q, a, b, tone]) => F.set(`rw:${k}|${q}`, { a, b, tone, k }));
    };
    const params = Object.entries(S.r).filter(([k]) => k.startsWith('pa:')).map(([k, r]) => [k.slice(3), r]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
    if (params.length || L.n === 21) add('ps:ssm', { list: params });
    if (L.n === 34) add('ek:k8s', {});
    Object.entries(S.r).forEach(([k, r]) => {
      const kind = k.slice(0, 2);
      if (kind === 'pa') return;
      if (/^(vp|sn|ig|in|lb)$/.test(kind)) { // le plan du réseau
        if (!L.net || !(kind === 'vp' ? shown(L, r) : kind === 'sn' ? shown(L, S.r['vp:' + r.vpc] || {}) && (!r.def || L.n > 30) : true)) return;
        F.set('rs:' + k, { k, kind, n: tagOf(r, 'Name') || (kind === 'lb' ? k.slice(3) : ''), c: r.cidr || '', s: r.s || (kind === 'ig' ? r.vpc || '' : kind === 'lb' ? r.on.map(o => o.port).join() : kind === 'sn' ? String(Sim.isPublic(S, k.slice(3))) : ''), rg: r.rg || REGION, r });
        return;
      }
      if (/^(rt|sg)$/.test(kind) && !L.net) return;
      add(k, r);
    });
    return F;
  }
  const shown = (L, v) => (v.def ? L.n === 11 || L.n > 30 : true);
  const resOf = k => k.slice(3).split('|')[0];
  const ORDER = ['us', 'gr', 'po', 'ro', 'zo', 'st', 'to', 'bk', 'tb', 'qu', 'fn', 'lg', 'me', 'al', 'se', 'ky', 'ps', 'vo', 'sp', 'cl', 'td', 'ek', 'rt', 'sg', 'lt', 'as', 'tg'];

  // --- Le plan de la leçon : les places sont fixées une fois pour toutes ---
  function plan(lesson) {
    const n = Number(lesson.id.split('-')[1]), L = { id: lesson.id, n, lesson, net: NET.includes(n), web: WEB.includes(n) };
    const all = lesson.steps.flatMap((x, i) => [x.state.was || (i ? lesson.steps[i - 1] : x).state, x.state]);
    L.keys = [...new Set(all.flatMap(S => [...facts(S, L).keys()]))];
    L.left = L.keys.some(k => /^(fi|va):/.test(k));
    return L;
  }

  // --- La géométrie d'un film ---
  function geometry(L, S, acts) {
    const G = { L, cli: [1.4, 10.9] }, keys = [...new Set([...L.keys, ...S.keys])], of = re => keys.filter(k => re.test(k));
    const flat = /^rs:(vp|sn|ig|in|lb):/;
    G.cabs = of(/^rs:/).filter(k => !flat.test(k));
    const rank = k => { const d = S.data.get(k); return (GLOBAL.test(k.slice(3)) ? 0 : d && d.now.rg !== REGION ? 200 : 100) + ORDER.indexOf(k.slice(3, 5)); };
    G.cabs.sort((a, b) => rank(a) - rank(b));
    G.regions = [...new Set([REGION, ...(L.n === 1 ? ['us-east-1'] : []), ...acts.map(a => a.region).filter(Boolean), ...G.cabs.map(k => (S.data.get(k) || { now: {} }).now.rg).filter(Boolean)])];
    const n = Math.max(1, G.cabs.length);
    G.rw = L.net ? 4.7 : n === 1 ? 7 : n === 2 ? 5.9 : n === 3 ? 5.3 : n === 4 ? 4.8 : 4.4;
    G.fit = Math.floor((G.rw - 0.55) / CH);
    G.x0 = L.net ? 3.4 : n === 1 ? 8 : n === 2 ? 6 : n < 5 ? 3.8 : 2;
    G.rowsOf = id => [...S.keys].filter(k => k.startsWith(`rw:${id}|`)).sort((a, b) => place(S, a) - place(S, b));
    G.rows = Math.min(8, Math.max(L.net ? 2 : 3, ...G.cabs.map(k => G.rowsOf(k.slice(3)).length)));
    G.tall = G.rows <= 5; G.dh = G.tall ? 0.88 : 0.52;
    G.top = 0.24 + G.rows * G.dh + 0.62;
    G.deep = L.net ? 0.6 : 1.4;
    if (L.net) network(L, S, G, of);
    G.cab = id => { const i = Math.max(0, G.cabs.indexOf('rs:' + id)); return [G.x0 + i * (G.rw + (L.net ? 0.5 : 0.7)), L.net ? -7.3 : -1.2]; };
    G.row = k => { const id = resOf(k), [x, y] = G.cab(id), i = Math.max(0, G.rowsOf(id).indexOf(k)); return [x, y, 0.2 + (G.rows - 1 - Math.min(i, G.rows - 1)) * G.dh]; };
    G.end = L.net ? G.vx + G.vw : G.x0 + Math.max(G.cabs.length, G.regions.length > 1 ? 2 : 1) * (G.rw + 0.7);
    G.web = L.web ? [G.end + 1.8, L.net ? -4.2 : -1.6] : null;
    G.code = [0, 6, 9.4, 4.2];
    G.core = [L.left ? 11.2 : 7.4, 6.2, 3.4, 2.4];
    G.fi = of(/^fi:/).sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
    G.va = of(/^va:/);
    G.gap = G.va.length ? Math.min(1.5, (9 - Math.min(4, G.va.length) * 2.3) / Math.max(1, G.fi.length)) : Math.min(1.5, 8.6 / Math.max(1, G.fi.length));
    G.file = k => [0.5 + Math.max(0, G.fi.indexOf(k)) * G.gap, 8.9, 0];
    G.vgap = G.va.length ? Math.min(2.5, (9.1 - 0.4 - G.fi.length * G.gap) / G.va.length) : 2;
    G.vari = k => [0.5 + G.fi.length * G.gap + Math.max(0, G.va.indexOf(k)) * G.vgap, 8.9, 0];
    G.spot = id => spot(G, id);
    return G;
  }
  // L'ordre des tiroirs : les données d'abord (la version la plus récente en haut), puis les réglages
  function place(S, k) { const d = S.data.get(k).now, q = k.split('|')[1], i = [...S.keys].indexOf(k), top = S.rank.get(k); return (d.tone === 'set' || q === 'tags' || q === 'no' ? 1000 : 0) + (top !== undefined ? top : 500 + i); }

  // Le plan d'un réseau : le VPC, ses sous-réseaux côte à côte, les panneaux (routes, règles) au fond
  function network(L, S, G, of) {
    const info = k => (S.data.get(k) || {}).now || {};
    G.vpcs = of(/^rs:vp:/).filter(k => S.data.has(k)); G.subs = of(/^rs:sn:/).filter(k => S.data.has(k)).sort((a, b) => (info(a).r.az < info(b).r.az ? -1 : 1));
    G.main = G.vpcs.find(k => !info(k).r.def) || G.vpcs[0];
    const mine = G.subs.filter(k => 'rs:vp:' + info(k).r.vpc === G.main);
    G.mine = mine; G.gws = of(/^rs:ig:/).filter(k => S.data.has(k)); G.ins = of(/^rs:in:/).filter(k => S.data.has(k)); G.lbs = of(/^rs:lb:/).filter(k => S.data.has(k));
    G.vx = 3; G.vw = Math.max(9.6, mine.length * 4.5 + 0.9, G.cabs.length * (G.rw + 0.5) + 0.6);
    G.sw = mine.length > 1 ? (G.vw - 0.9) / mine.length - 0.4 : 5.4;
    G.sub = k => [G.vx + 0.5 + Math.max(0, mine.indexOf(k)) * (G.sw + 0.4), -4.9, G.sw, 4.6];
    G.inst = k => { const sn = 'rs:sn:' + info(k).r.sub, peers = G.ins.filter(q => info(q).r.sub === info(k).r.sub), i = peers.indexOf(k), [x, y, w] = G.sub(sn), gap = Math.min(2.2, (w - 0.5) / Math.max(1, Math.min(peers.length, 3))); return [x + 0.5 + (i % 3) * gap, y + 1 + Math.floor(i / 3) * 1.8, 0.24]; };
    G.other = k => [G.vx, 2.6 + Math.max(0, G.vpcs.filter(q => q !== G.main).indexOf(k)) * 1.9, G.vw * 0.62, 1.5];
    G.gate = [G.vx + G.vw - 0.3, -3.6];
  }
  function spot(G, id) {
    const k = id.slice(0, 2), top = G.top;
    if (k === 'fi') { const q = G.file(id); return [q[0] + 0.5, q[1], 0.7]; }
    if (k === 'va') { const q = G.vari(id); return [q[0] + 1, q[1], 0.7]; }
    if (k === 'rw') { const q = G.row(id); return [q[0] + G.rw / 2, q[1] + G.deep + 0.1, q[2] + 0.3]; }
    if (k === 'rs') {
      const t = id.slice(3, 5);
      if (G.L.net && t === 'vp') { if (id === G.main || !G.vpcs.includes(id)) return [G.vx + G.vw / 2, -2.4, 0.3]; const o = G.other(id); return [o[0] + o[2] / 2, o[1] + 0.6, 0.3]; }
      if (G.L.net && t === 'sn') { const q = G.sub(id); return [q[0] + q[2] / 2, q[1] + 2.6, 0.4]; }
      if (G.L.net && t === 'ig') return [G.gate[0], G.gate[1] + 0.6, 1.4];
      if (G.L.net && t === 'in' && G.ins.includes(id)) { const q = G.inst(id); return [q[0] + 0.7, q[1] + 0.7, 1.4]; }
      if (G.L.net && t === 'lb') return [G.vx + G.vw / 2, 0.2, 1];
      const [x, y] = G.cab(id.slice(3)); return [x + G.rw / 2, y + G.deep, top * 0.55];
    }
    const [cx, cy, cw, cl] = G.core, all = [(G.x0 + G.end) / 2, G.L.net ? -3 : 0.3, G.L.net ? 0.6 : top * 0.45];
    return { cli: [2.6, 12.4, 1], core: [cx + cw / 2, cy + cl / 2, 1.2], door: [cx + cw / 2, cy + cl + 0.4, 1], code: [4.4, YP, 2.4], board: [11, YB, 2.2], all, web: G.web ? [G.web[0] + 1.3, G.web[1] + 1.2, 1] : all, mid: [mix(cx + 1, all[0], 0.5), 3.2, 1], left: [G.L.left ? 8.4 : 5.6, 8.8, 1.3] }[id] || [11, 6, 0.6];
  }

  // --- Le monde d'un film ---
  function world(L, before, snaps, after) {
    const all = [before, ...snaps, after], S = { L, before, after, keys: new Set(), data: new Map(), rank: new Map() }, F = all.map(x => facts(x, L)), end = F[F.length - 1];
    F.forEach(f => { let i = 0; f.forEach((d, k) => { S.keys.add(k); if (!S.data.has(k)) S.data.set(k, { was: d, now: d }); S.data.get(k).now = d; if (k.startsWith('rw:') && !S.rank.has(k)) S.rank.set(k, k.includes('#') ? -S.rank.size : i); i++; }); });
    end.forEach((d, k) => { S.data.get(k).now = d; });
    F[0].forEach((d, k) => { S.data.get(k).was = d; });
    S.has = k => end.has(k);
    S.had = k => F[0].has(k);
    return S;
  }
  // Un objet présent avant et après a-t-il changé ?
  const altered = (a, b) => ['t', 'v', 'a', 'b', 'tone', 'n', 'c', 's', 'lamp', 'sub'].some(x => a[x] !== b[x]);

  // --- Dessin ---
  const fade = (g, depth, pts, fill, o, edge, w = 1.3, attr = '') => g.raw(depth, `<g ${attr} opacity="${o.toFixed(2)}">${g.poly(pts, fill, 0.96, `stroke="${edge}" stroke-width="${w}" stroke-linejoin="round"`)}</g>`);
  const panelSize = p => ({ w: Math.max(5.6, Math.max(p.title.length, ...p.rows.map(r => r.t.length)) * CH + 0.5), n: Math.min(MAXR, p.rows.length) });
  const hex = (a, b, t) => { const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(mix(v, y[i], t)).toString(16).padStart(2, '0')).join(''); };

  // Une étiquette qui tomberait sur le tableau affiché est masquée
  function veiled(film, v, at) {
    const [px, py] = iso(...at);
    return film.boards.some((b, n) => {
      if (v('bd:' + n, 0) < 0.3) return false;
      const { w, h } = boardSize(b), a = iso(XB, YB, 0), c = iso(XB + w, YB, 0), t = (px - a[0]) / (c[0] - a[0]), low = mix(a[1], c[1], clamp(t, 0, 1));
      return t > -0.25 && t < 1.15 && py > low - (a[1] - iso(XB, YB, h + 0.35)[1]) - 70 && py < low + 14;
    });
  }

  // Ton poste : les fichiers, les variables du shell, et le fichier ouvert
  function files(g, G, film, v) {
    const S = film.world;
    if (!G.L.left && !G.fi.length && !G.va.length) return;
    slab(g, -200, ...G.code, 'ton poste', '#171c29', 'code');
    G.fi.forEach((k, i) => {
      if (!S.keys.has(k)) return;
      const o = v(k, S.has(k) ? 1 : 0), [x, y] = G.file(k), d = S.data.get(k).now, on = film.panels.some((p, n) => p.key === k && v('pnl:' + n, n ? 0 : 1) > 0.5), rev = v('rev:' + k, 1);
      if (o <= 0.01) return;
      g.box(near(x, y) + 2, x, y, (1 - o) * 1.2, Math.min(1, G.gap - 0.25), 0.16, 1.05, rev < 1 && rev > 0 ? '#e3b765' : on ? '#2f6f68' : '#3a4a6b', { o, id: k });
      [0.72, 0.5, 0.28].forEach((z, n) => g.line(near(x, y) + 2.1, [[x + 0.14, y + 0.17, z + (1 - o) * 1.2], [x + [0.62, 0.42, 0.55][n] * Math.min(1, G.gap - 0.3), y + 0.17, z + (1 - o) * 1.2]], '#c9cfdd', 1.4, 0.6 * o));
      const at = [x + 0.5, y + 0.5, i % 2 ? -0.5 : -0.05];
      if (o > 0.3) g.tag(k, at, d.p.split('/').slice(-2).join('/'), '', veiled(film, v, at) ? 99 : on ? 1.8 : 2.4 + i * 0.05);
    });
    G.va.forEach((k, i) => {
      if (!S.keys.has(k)) return;
      const o = v(k, S.has(k) ? 1 : 0), [x, y] = G.vari(k), q = S.data.get(k), d = v('rev:' + k, 1) >= 0.5 ? q.now : q.was, w = G.vgap - 0.25, D = near(x, y) + 2, fit = Math.floor((w - 0.2) / CH);
      if (o <= 0.01) return;
      g.box(D, x, y, (1 - o) * 1.2, w, 0.4, 0.95, '#86692f', { o, id: k });
      wall(g, D + 0.1, x + 0.12, y + 0.41, 0.55 + (1 - o) * 1.2, cut('$' + d.n, fit), '#ffffff', o, null, 11);
      wall(g, D + 0.1, x + 0.12, y + 0.41, 0.2 + (1 - o) * 1.2, cut(d.v.replace(/\s+/g, ' ').replace(/^(\w+-\w+)$/, m => short(m)), fit), '#f3d08a', o, null, 10);
      g.tag(k, [x + w / 2, y + 0.4, 1.4], '$' + d.n, '', 99);
    });
    film.panels.forEach((p, n) => {
      const o = v('pnl:' + n, n ? 0 : 1);
      if (o <= 0.01) return;
      const { w, n: rows } = panelSize(p), h = rows * RH + 0.72, x = 0.4, D = near(x, YP), lit = g.lit('panel'), sc = v('sc:' + n, 0);
      fade(g, D, quad(x, YP, 0.12, w, h), '#0f131c', o, lit > 0.05 ? '#5ad1c0' : '#4d5872', lit > 0.05 ? 2 : 1.3, g.attr('panel'));
      fade(g, D + 0.01, quad(x, YP, 0.12 + h - 0.42, w, 0.42), '#1d2536', o, '#1d2536');
      wall(g, D + 0.02, x + 0.16, YP, 0.12 + h - 0.31, p.title, '#c9cfdd', o, null, 10);
      p.rows.forEach((r, i) => {
        const at = i - sc, edge = Math.min(1, at + 1, rows - at);
        if (edge <= 0.02) return;
        const z = 0.12 + h - 0.72 - at * RH, hl = v(`cl:${n}/${r.i}`, 0), a = o * edge;
        if (hl > 0.02) g.raw(D + 0.03, g.poly(quad(x + 0.06, YP, z - 0.09, w - 0.12, RH), '#5ad1c0', 0.22 * hl * a));
        if (p.fresh && p.fresh.includes(r.i)) g.raw(D + 0.03, g.poly(quad(x + 0.06, YP, z - 0.09, w - 0.12, RH), '#e3b765', 0.2 * a));
        wall(g, D + 0.04 + i * 0.001, x + 0.18, YP, z, r.t, hl > 0.4 ? '#ffffff' : /^\s*"?[\w:]+"?:/.test(r.t) ? '#8fe6da' : '#dfe3ec', a);
      });
      if (p.rows.length > rows) { // la barre de défilement
        const H = rows * RH, a = rows / p.rows.length, z = 0.24 + H * (1 - a) * (1 - sc / (p.rows.length - rows));
        g.raw(D + 0.05, g.poly(quad(x + w - 0.16, YP, z, 0.07, H * a), '#5b6478', 0.9 * o));
      }
    });
  }

  // Les socles : une région, ou les services sans région
  const regionName = r => `région ${r}${PLACES[r] ? ' (' + PLACES[r] + ')' : ''}`;
  function mats(g, G, S) {
    const X = i => G.x0 + i * (G.rw + 0.7) - 0.3, side = k => (GLOBAL.test(k.slice(3)) ? 'global' : (S.data.get(k) || { now: {} }).now.rg || REGION);
    const seen = [];
    G.cabs.forEach((k, i) => { const w = side(k), l = seen[seen.length - 1]; if (l && l.w === w) l.n++; else seen.push({ w, i, n: 1 }); });
    // Une région sans rien, à côté : elle existe, mais ne montre rien
    G.regions.forEach(r => { if (!seen.some(x => x.w === r) && (r !== REGION || !seen.length)) { const l = seen[seen.length - 1]; seen.push({ w: r, i: l ? l.i + l.n : 0, n: 1, empty: true }); } });
    seen.forEach(x => {
      slab(g, -324 + x.i, X(x.i), -2, x.n * (G.rw + 0.7) - 0.1, 3.4, x.w === 'global' ? 'services globaux, hors région' : regionName(x.w), '#1a2233', 'rg:' + x.w);
      if (x.empty) wall(g, -300, X(x.i) + 1, 0.3, 0.6, 'aucune ressource ici', '#8c94a8', 0.9, null, 12);
      g.tag('rg:' + x.w, [X(x.i) + 1.6, 1.3, -0.4], x.w === 'global' ? 'Hors région' : x.w, '', 99);
    });
  }

  function cabinet(g, G, film, v, k, n) {
    const S = film.world;
    if (!S.keys.has(k)) return;
    const o = v(k, S.has(k) ? 1 : 0), id = k.slice(3), [x, y] = G.cab(id), D = -262 + n * 6, q = S.data.get(k), d = v('rev:' + k, 1) >= 0.5 ? q.now : q.was, f = y + G.deep, up = (1 - o) * 1.6, z0 = L0(G) + up;
    if (o <= 0.02) return;
    g.box(D, x, y, z0, G.rw, G.deep, G.top, '#2a3347', { id: k, o });
    wall(g, D + 0.4, x + 0.24, f + 0.01, z0 + G.top - 0.4, cut(d.n, d.lamp ? Math.floor(G.fit * 0.56) : Math.floor(G.fit * 0.82)), '#ffffff', o, null, 13, true);
    if (d.lamp) {
      const [t, tone] = d.lamp.split('/'), w = t.length * CH * 1.05 + 0.3;
      fade(g, D + 0.5, quad(x + G.rw - w - 0.2, f + 0.01, z0 + G.top - 0.52, w, 0.4), LAMP[tone][0], o, LAMP[tone][1], 1.2);
      wall(g, D + 0.51, x + G.rw - w - 0.05, f + 0.02, z0 + G.top - 0.39, t, '#ffffff', o);
    }
    for (let i = 0; i < G.rows; i++) fade(g, D + 0.5, quad(x + 0.14, f, z0 + 0.2 + i * G.dh, G.rw - 0.28, G.dh - 0.1), '#10151f', 0.9 * o, '#28324a', 0.8, g.attr(k));
    const L = G.rowsOf(id);
    L.slice(0, G.rows).forEach((r, i) => {
      const a = v(r, S.has(r) ? 1 : 0) * o, p = S.data.get(r), rev = v('rev:' + r, 1), t = rev >= 0.5 ? p.now : p.was, z = z0 + G.row(r)[2], pull = (1 - v(r, S.has(r) ? 1 : 0)) * 1.8;
      if (a <= 0.02) return;
      const c = v('look:' + r, 0), col = rev > 0 && rev < 1 ? '#8a6d33' : hex(ROW[t.tone] || ROW.obj, '#4a86a8', c), wd = D + 1.004 + i * 0.01 + (pull > 0.05 ? 3 : 0), fy = f + 0.11 + pull;
      g.box(D + 1 + i * 0.01 + (pull > 0.05 ? 3 : 0), x + 0.14, f + pull - 0.1, z, G.rw - 0.28, 0.2, G.dh - 0.1, col, { o: Math.min(1, a * 1.6), id: r });
      const faint = t.tone === 'hid' ? 0.62 : 1;
      wall(g, wd, x + 0.28, fy, z + (G.tall ? 0.48 : 0.13), G.tall ? cut(t.a, G.fit) : cut(`${t.a} : ${t.b}`, G.fit), '#ffffff', a * faint, null, 11);
      if (G.tall) wall(g, wd, x + 0.28, fy, z + 0.12, cut(t.b, G.fit), '#dfe3ec', a * 0.8 * faint, null, 10);
      g.tag(r, [x + G.rw / 2, f + 0.2 + pull, z + 0.25], cut(t.a, 26), '', 99);
    });
    if (o > 0.3) g.tag(k, [x + G.rw / 2, y, z0 + G.top + 0.5], cut(d.n, 28), d.sub, 1.3 + n * 0.01);
  }
  const L0 = G => (G.L.net ? 0.12 : 0);

  // --- Le plan du réseau ---
  const STATE = { running: ['en service', '#2f6f68', 'ok'], stopped: ['arrêtée', '#3a4152', 'off'], terminated: ['résiliée', '#4a3238', 'bad'] };
  function ground(g, G, film, v) {
    const S = film.world, at = k => { const q = S.data.get(k); return v('rev:' + k, 1) >= 0.5 ? q.now : q.was; };
    slab(g, -330, G.vx - 0.7, -8.2, G.vw + 1.4, 9.6 + (G.vpcs.length > 1 ? 0.8 + 1.9 * (G.vpcs.length - 1) : 0), regionName(REGION), '#171c29', 'rg:' + REGION);
    g.tag('rg:' + REGION, [G.vx, 1.2, 0], REGION, '', 99);
    G.vpcs.forEach((k, n) => {
      const o = v(k, S.has(k) ? 1 : 0), d = at(k), main = k === G.main, [x, y, w, h] = main ? [G.vx, -7.7, G.vw, 8.5] : G.other(k);
      if (o <= 0.02) return;
      g.box(-322 + n, x, y, (1 - o) * 1.4, w, h, 0.12, d.r.def ? '#202a3f' : '#22314a', { o, id: k, line: 1.7 });
      const t = `${d.r.def ? 'VPC par défaut' : 'VPC' + (d.n ? ' ' + d.n : '')} : ${d.c}`;
      g.floor(-318 + n, x + 0.25, y + h - 0.2, 0.14 + (1 - o) * 1.4, t, 12, '#c9cfdd', o);
      g.tag(k, main ? [x + 2.2, y + h, 0.3] : [x + w / 2, y + h * 0.4, 0.4], d.n || (d.r.def ? 'VPC par défaut' : 'VPC'), d.c, 1.6 + n * 0.02);
    });
    G.mine.forEach((k, n) => {
      const o = v(k, S.has(k) ? 1 : 0), d = at(k), [x, y, w, h] = G.sub(k), pub = d.s === 'true';
      if (o <= 0.02) return;
      g.box(-314 + n, x, y, 0.12 + (1 - o) * 1.4, w, h, 0.12, pub ? '#28544f' : '#333f5c', { o, id: k, line: 1.6 });
      g.floor(-310 + n, x + 0.2, y + h - 0.18, 0.26 + (1 - o) * 1.4, cut(`${d.c}, zone ${d.r.az}`, Math.floor(w / 0.2)), 11, '#dfe3ec', o);
      g.floor(-310 + n, x + 0.2, y + h - 0.72, 0.26 + (1 - o) * 1.4, pub ? 'public' : 'privé', 11, pub ? '#8fe6da' : '#8c94a8', o);
      g.tag(k, [x + w / 2, y + 1.6, 0.4], 'Sous-réseau ' + d.r.az, pub ? 'public' : 'privé', 2.5 + n * 0.02);
    });
    // La passerelle, au bord du VPC, et Internet au-delà
    G.gws.forEach((k, n) => {
      const o = v(k, S.has(k) ? 1 : 0), d = at(k), on = !!d.s, [x, y] = on ? G.gate : [G.gate[0] + 0.9, G.gate[1] + 3.4], c = on ? '#2f6f68' : '#3a4152', D = -240 + n;
      if (o <= 0.02) return;
      [0, 1.3].forEach(q => g.box(D + q * 0.1, x, y + q, 0.12 + (1 - o) * 1.4, 0.5, 0.35, 1.5, c, { o, id: k }));
      g.box(D + 1, x, y, 1.62 + (1 - o) * 1.4, 0.5, 1.65, 0.35, c, { o, id: k });
      g.tag(k, [x + 0.2, y + 0.8, 2.5], 'Passerelle Internet', on ? '' : 'non rattachée', 1.7);
      if (on && G.web) g.cable(-245, [[x + 0.4, y + 0.85, 0.14], [G.web[0], G.web[1] + 0.25, 0.14]], '#5ad1c0', 4, o);
    });
    const open = G.mine.filter(k => at(k).s === 'true');
    if (G.gws.length) open.forEach(k => { const [x, y, w] = G.sub(k); g.cable(-246, [[x + w, y + 2.2, 0.28], [G.gate[0], G.gate[1] + 0.85, 0.28]], '#5ad1c0', 3, 1, 0.9); });
    G.ins.forEach((k, n) => {
      if (!S.keys.has(k)) return;
      const o = v(k, S.has(k) ? 1 : 0), d = at(k), [x, y, z] = G.inst(k), st = STATE[d.s] || STATE.running, D = -230 + (x + y) * 0.5, dead = d.s === 'terminated', a = o * (dead ? 0.45 : 1), rev = v('rev:' + k, 1);
      if (o <= 0.02) return;
      const zz = z + (1 - o) * 1.6;
      g.box(D, x, y, zz, 1.5, 1.4, dead ? 0.5 : 1.35, rev > 0 && rev < 1 ? '#8a6d33' : st[1], { o: a, id: k });
      if (!dead) [0.95, 0.65, 0.35].forEach((h, i) => g.line(D + 0.1, [[x + 0.16, y + 1.41, zz + h], [x + 1, y + 1.41, zz + h]], i || d.s !== 'running' ? '#6b7488' : '#5ad1c0', 2, a));
      const peers = G.ins.filter(q => S.data.get(q).now.r.sub === d.r.sub);
      g.tag(k, [x + 0.75, y + 0.7, zz + (dead ? 0.9 : 1.9)], d.n || short(k.slice(6)), st[0], dead ? 4 : 1.1 + n * 0.01 + (peers.length > 2 ? 1 : 0));
      // Le groupe de sécurité entoure l'instance d'une vitre
      const sg = d.r.sg && S.data.get('rs:sg:' + d.r.sg);
      if (sg && !dead) { const e = [[x - 0.3, y + 1.75, 0.24], [x + 1.85, y + 1.75, 0.24], [x + 1.85, y + 1.75, 1.9], [x - 0.3, y + 1.75, 1.9]], r = [[x + 1.85, y - 0.3, 0.24], [x + 1.85, y + 1.75, 0.24], [x + 1.85, y + 1.75, 1.9], [x + 1.85, y - 0.3, 1.9]]; g.glass(D + 0.3, e, '#e3b765', 'rs:sg:' + d.r.sg, o); g.glass(D + 0.29, r, '#e3b765', 'rs:sg:' + d.r.sg, o); }
    });
    G.lbs.forEach((k, n) => {
      const o = v(k, S.has(k) ? 1 : 0), d = at(k), L = d.r.subs.map(q => G.sub('rs:sn:' + q)), x = Math.min(...L.map(q => q[0])) + 0.6, w = Math.max(...L.map(q => q[0] + q[2])) - x - 0.6;
      if (o <= 0.02) return;
      const z = 0.26 + (1 - o) * 1.6, y = -1.9 - n * 1.2;
      g.box(-226 + n, x, y, z, w, 0.8, 0.95, '#4b4580', { o, id: k });
      wall(g, -225.9 + n, x + 0.25, y + 0.81, z + 0.55, k.slice(6), '#ffffff', o, null, 12.5, true);
      wall(g, -225.9 + n, x + 0.25, y + 0.81, z + 0.18, d.s ? `écoute sur le port ${d.s.replace(/,/g, ', ')}` : 'aucun écouteur', '#c9c3ee', o, null, 10.5);
      g.tag(k, [x + w / 2, y, z + 1.6], d.n, 'répartiteur', 1.2);
    });
  }

  function internet(g, G, v) {
    if (!G.web) return;
    const [x, y] = G.web, D = -238;
    slab(g, -325, x, y, 2.9, 2.7, 'Internet', '#1a2233', 'web');
    const c = iso(x + 1.4, y + 1.2, 0.95), lit = g.lit('web') > 0.05, e = lit ? '#5ad1c0' : '#6b7894';
    g.raw(D, `<g data-id="web" class="fs-hit"><circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="32" fill="#243049" stroke="${e}" stroke-width="1.6"/>${[12, 24].map(r => `<ellipse cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" rx="${r}" ry="32" fill="none" stroke="${e}" stroke-width="1.1"/>`).join('')}${[-15, 0, 15].map(h => { const w = Math.sqrt(1024 - h * h); return `<line x1="${(c[0] - w).toFixed(1)}" y1="${(c[1] + h).toFixed(1)}" x2="${(c[0] + w).toFixed(1)}" y2="${(c[1] + h).toFixed(1)}" stroke="${e}" stroke-width="1.1"/>`; }).join('')}</g>`);
    g.tag('web', [x + 1.4, y + 0.6, 2.4], 'Internet', '', 3);
  }

  // La porte de l'API : deux contrôles, dans l'ordre
  function door(g, G, film, v) {
    const [x, y, w, l] = G.core, D = near(x, y) + 2, f = y + l + 0.01;
    g.box(D, x, y, 0, w, l, 2.05, '#4b4580', { id: 'core' });
    wall(g, D + 0.01, x + 0.26, f, 1.6, 'API AWS', '#ffffff', 1, null, 13.5, true);
    [['id', 'qui es-tu ?', 1.02], ['ok', 'as-tu le droit ?', 0.5]].forEach(([k, t, z]) => {
      const yes = v('chk:' + k, 0), no = v('bad:' + k, 0), c = no > 0.4 ? '#ea6b6f' : yes > 0.4 ? '#5ad1c0' : '#6b659c', p = iso(x + 0.42, f, z + 0.1);
      g.raw(D + 0.02, `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4.6" fill="${c}"/>`);
      wall(g, D + 0.02, x + 0.66, f, z, t, yes > 0.4 || no > 0.4 ? '#ffffff' : '#b7b1dd', 1, null, 10.5);
    });
    g.tag('core', [x + w / 2, y, 2.6], 'Porte de l\'API', '', 2.2);
  }

  // Le tableau : sa taille, et le cadrage qui le montre en entier
  function boardSize(b) { return { w: Math.max(6.4, Math.max(b.title.length + 2, ...b.rows.map(r => r.t.length)) * CH * 1.09 + 0.6), h: Math.max(3, b.rows.length) * 0.42 + 0.78 }; }
  function boardFocus(b) {
    const { w, h } = boardSize(b), a = iso(XB, YB, h + 0.35), c = iso(XB + w, YB, 0);
    return [[XB + w / 2, YB, h / 2 + 0.2], Math.max(400, c[0] - a[0] + 70, (c[1] - a[1] + 46) / 0.62)];
  }
  function board(g, G, film, v) {
    film.boards.forEach((b, n) => {
      const o = v('bd:' + n, 0);
      if (o <= 0.01) return;
      const { w, h } = boardSize(b), x = XB, z = 0.35 + (1 - o) * 0.5, D = near(x, YB) + 30, lit = g.lit('board');
      [x + 0.5, x + w - 0.7].forEach(a => g.box(D - 1, a, YB - 0.12, 0, 0.18, 0.12, 0.4, '#3a4152', { o }));
      fade(g, D, quad(x, YB, z, w, h), '#0f131c', o, lit > 0.05 ? '#5ad1c0' : '#6b659c', lit > 0.05 ? 2 : 1.5, g.attr('board'));
      fade(g, D + 0.01, quad(x, YB, z + h - 0.46, w, 0.46), '#2b2750', o, '#2b2750');
      wall(g, D + 0.02, x + 0.2, YB, z + h - 0.33, b.title, '#eef0f5', o, null, 11, true);
      b.rows.forEach((r, i) => {
        const q = z + h - 0.82 - i * 0.42, k = v(`br:${n}:${i}`, 1), out = r.off ? v(`bo:${n}`, 0) : 0, a = k * o, hl = v(`bh:${n}:${i}`, 0);
        if (a <= 0.02) return;
        if (hl > 0.02) g.raw(D + 0.03, g.poly(quad(x + 0.08, YB, q - 0.11, w - 0.16, 0.41), '#5ad1c0', 0.2 * hl));
        wall(g, D + 0.04 + i * 0.001, x + 0.22 + (1 - k) * 0.6, YB, q, r.t, TONE[r.tone] || TONE[''], a * (1 - 0.66 * out), null, 11.4);
      });
      g.tag('board', [x + w / 2, YB, z + h + 0.35], b.title, '', 99);
    });
  }

  function draw(g, film, T) {
    const G = film.geo, v = (k, d) => film.val(k, T, d);
    if (G.L.net) ground(g, G, film, v); else mats(g, G, film.world);
    internet(g, G, v);
    G.cabs.forEach((k, n) => cabinet(g, G, film, v, k, n));
    files(g, G, film, v);
    laptop(g, ...G.cli, v);
    const [cx, cy, cw] = G.core;
    g.cable(-120, G.L.left ? [[9.4, cy + 1.4, 0.05], [cx, cy + 1.4, 0.05]] : [[3.6, 12.2, 0.05], [cx + 1, 12.2, 0.05], [cx + 1, cy + 2.4, 0.05]], '#4a5a7d', 4, 1);
    const mx = clamp(cx + cw / 2, G.x0 + 1, G.end - 1), back = G.L.net ? 0.9 : 1.4;
    g.cable(-121, [[cx + cw / 2, cy, 0.05], [cx + cw / 2, 3.8, 0.05], [mx, 3.8, 0.05], [mx, back, 0.05]], '#4a5a7d', 4, 1);
    door(g, G, film, v);
    board(g, G, film, v);
  }

  function view(film) {
    const G = film.geo, end = G.end, pts = [iso(G.cli[0] - 0.4, G.cli[1] + 3, 0), iso(0, 6, 3.4), iso(XB + 7, YB, 0.2), iso(XB, YB, 0), iso(G.core[0] + 3.4, 6.2, 1.9)];
    if (G.L.net) pts.push(iso(G.vx - 0.7, -7.7, G.top * 0.4), iso(G.x0, -7.3, G.top + 0.9), iso(end + 0.7, -7.7, 0.4), iso(end, 0.8, -0.4)); else pts.push(iso(G.x0 - 0.5, -2.2, 0), iso(G.x0, 0.2, G.top + 0.8), iso(end, -2.2, G.top + 0.2), iso(end, 2, -0.5));
    if (G.web) pts.push(iso(G.web[0] + 2.9, G.web[1], 2), iso(G.web[0] + 2.9, G.web[1] + 2.7, -0.5));
    film.panels.forEach(p => pts.push(iso(0.4, YP, Math.min(MAXR, p.rows.length) * RH + 1)));
    film.boards.forEach(b => { const { w, h } = boardSize(b); pts.push(iso(XB + w, YB, 0), iso(XB, YB, h + 0.35)); });
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    return { min: [Math.min(...xs) - 24, Math.min(...ys) - 18], max: [Math.max(...xs) + 24, Math.max(...ys) + 14] };
  }

  const codeRows = text => text.split('\n').map((t, i) => ({ i, t: cut(t, MAXC) })).filter(r => r.t.trim());
  return { plan, facts, world, geometry, altered, codeRows, draw, view, boardFocus, cut, short, resOf, KIND, MAXR, YP, YB };
})();
