// Scènes vivantes des cours : chaque étape a un film complet, exact et dessinable à tout instant.
// Les scripts du navigateur sont chargés dans un bac à sable, sans page.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const box = vm.createContext({ console, TextEncoder, TextDecoder, window: {}, localStorage: { getItem: () => null, setItem() {} } });
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, 'public/js', f), 'utf8'), box, { filename: f });
vm.runInContext('const escapeHtmlCommon = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");', box);
['scene.js', 'scene3d.js', 'scene-docker.js', 'scene-docker-films.js', 'scene-docker-play.js', 'scene-k8s.js', 'scene-k8s-films.js', 'scene-k8s-play.js', 'scene-git.js', 'scene-git-films.js', 'scene-git-play.js', 'scene-linux-sim.js', 'scene-linux.js', 'scene-linux-films.js', 'scene-linux-play.js', 'scene-net-sim.js', 'scene-net.js', 'scene-net-films.js', 'scene-net-play.js', 'scene-tf-hcl.js', 'scene-tf-sim.js', 'scene-tf.js', 'scene-tf-films.js', 'scene-tf-play.js', 'scene-ans-text.js', 'scene-ans-sim.js', 'scene-ans.js', 'scene-ans-films.js', 'scene-ans-play.js', 'scene-aws-text.js', 'scene-aws-sim.js', 'scene-aws.js', 'scene-aws-films.js', 'scene-aws-play.js', 'scene-cisco-net.js', 'scene-cisco-sim.js', 'scene-cisco-show.js', 'scene-cisco.js', 'scene-cisco-films.js', 'scene-cisco-tours.js', 'scene-cisco-play.js', 'scene-kit.js', 'scene-supa-sql.js', 'scene-supa-db.js', 'scene-supa-psql.js', 'scene-supa-sim.js', 'scene-supa.js', 'scene-supa-texts.js', 'scene-supa-films.js', 'scene-supa-play.js', 'scene-mon-data.js', 'scene-mon-promql.js', 'scene-mon-jq.js', 'scene-mon-tsdb.js', 'scene-mon-sim.js', 'scene-mon.js', 'scene-mon-texts.js', 'scene-mon-films.js', 'scene-mon-play.js'].forEach(load);
const get = n => vm.runInContext(n, box);
const Scene3d = get('Scene3d');
const MODULES = [
  { id: 'docker', create: get('createDockerScene'), tool: 'docker', short: /compose version|^ls$|^echo/, ending: dockerEnding },
  { id: 'kubernetes', create: get('createK8sScene'), tool: 'kubectl', short: /^$/, ending: k8sEnding },
  { id: 'git', create: get('createGitScene'), tool: 'git', short: /^$/, ending: gitEnding },
  { id: 'linux', create: get('createLinuxScene'), tool: '', short: /^$/, ending: linuxEnding },
  { id: 'reseau', create: get('createNetScene'), tool: '', short: /^$/, ending: netEnding },
  { id: 'terraform', create: get('createTfScene'), tool: '', short: /^$/, ending: tfEnding },
  { id: 'ansible', create: get('createAnsScene'), tool: '', short: /^$/, ending: ansEnding },
  { id: 'aws', create: get('createAwsScene'), tool: '', short: /^$/, ending: awsEnding },
  { id: 'cisco', create: get('createCiscoScene'), tool: '', short: /^$/, ending: ciscoEnding },
  { id: 'supabase', create: get('createSupaScene'), tool: '', short: /^$/, ending: supaEnding },
  { id: 'monitoring', create: get('createMonScene'), tool: '', short: /^$/, ending: monEnding }
].filter(m => !process.argv[2] || m.id === process.argv[2]); // node test_scenes.js cisco : un seul module

const all = JSON.parse(fs.readFileSync(path.join(__dirname, 'courses.json'), 'utf8')).modules;
const soundNames = new Set([...fs.readFileSync(path.join(__dirname, 'public/js/sound.js'), 'utf8').split('playScene(')[1].split('// --- Sons de jokers')[0].matchAll(/case '(\w+)'/g)].map(m => m[1]));
const errors = [];
let films = 0, commands = 0, tries = 0, longest = 0, ending = null, cards = [];

// À la fin du film, on doit voir exactement l'état de la leçon
function dockerEnding(film, ctx, bad) {
  film.world.containers.forEach(c => {
    const now = ctx.after.containers.find(x => x.name === c.name), v = (k, d) => film.val(`c:${c.name}:${k}`, film.total, d);
    const seen = v('vis', c.base) > 0.5;
    if (seen !== !!now) bad(`le conteneur ${c.name} ${now ? 'manque' : 'reste'} à la fin`);
    if (now && (v('on', c.run ? 1 : 0) > 0.5) !== (now.status !== 'exited')) bad(`le conteneur ${c.name} a le mauvais état à la fin`);
  });
  ctx.after.images.forEach(n => { if (film.val('i:' + n, film.total, 1) < 1) bad(`l'image ${n} manque à la fin`); });
  (ctx.after.volumes || []).forEach(n => { if (film.val('v:' + n, film.total, 1) < 1) bad(`le volume ${n} manque à la fin`); });
}
function k8sEnding(film, ctx, bad) {
  const K = get('K8sWorld'), end = (k, d) => film.val(k, film.total, d), now = k => ctx.after[k] || [];
  film.world.pods.forEach(p => {
    const q = now('pods').find(x => x.name === p.name), v = (k, d) => end(`p:${p.name}:${k}`, d) > 0.5;
    if (v('vis', p.base) !== !!q) bad(`le pod ${p.name} ${q ? 'manque' : 'reste'} à la fin`);
    if (!q) return;
    if (v('at', p.placed) !== (q.status !== 'Pending')) bad(`le pod ${p.name} est au mauvais endroit à la fin`);
    if (v('run', K.RUNS(p) ? 1 : 0) !== K.RUNS(q)) bad(`le pod ${p.name} (${q.status || 'Running'}) a le mauvais état à la fin`);
    if (v('rd', p.isReady ? 1 : 0) !== K.isReady(q)) bad(`le voyant du pod ${p.name} est faux à la fin`);
    if (v('done', q.status === 'Completed' ? 1 : 0) !== (q.status === 'Completed')) bad(`le pod ${p.name} n'est pas terminé comme il faut`);
    if (v('bad', K.BAD[q.status] ? 1 : 0) !== !!K.BAD[q.status]) bad(`la panne du pod ${p.name} est mal montrée à la fin`);
    const same = now('pods').filter(x => x.name !== q.name && film.world.pods.find(y => y.name === x.name).slot === p.slot && (x.node || 0) === (q.node || 0));
    if (same.length) bad(`les pods ${q.name} et ${same[0].name} sont à la même place`);
  });
  film.world.objects.forEach(o => {
    const id = K.key(o), q = now('objects').find(x => K.key(x) === id);
    if ((end('o:' + id, o.base) > 0.5) !== !!q) bad(`la fiche ${id} ${q ? 'manque' : 'reste'} à la fin`);
    if (q && end('rev:' + id, 1) < 1) bad(`la fiche ${id} montre son ancienne version à la fin`);
    if (q && q.kind === 'PersistentVolumeClaim' && (end('v:' + q.name, q.status === 'Bound' ? 1 : 0) > 0.5) !== (q.status === 'Bound')) bad(`le disque ${q.name} est faux à la fin`);
  });
  now('files').forEach(f => { if (end('f:' + f, 1) < 1) bad(`le fichier ${f} manque à la fin`); });
  const n = ctx.after.node || {};
  if ((end('barrier', n.cordon || n.taint ? 1 : 0) > 0.5) !== !!(n.cordon || n.taint)) bad('la barrière du nœud est fausse à la fin');
}

function gitEnding(film, ctx, bad) {
  const W = get('GitWorld'), S = film.world, a = ctx.after, end = (k, d) => film.val(k, film.total, d), on = (k, d) => end(k, d) > 0.5;
  const same = (label, seen, now) => { if (seen !== !!now) bad(`${label} ${now ? 'manque' : 'reste'} à la fin`); };
  same('le dépôt', on('repo', S.repo ? 1 : 0), a.repo);
  S.files.forEach(f => { const q = a.work.find(x => x.name === f.name); same('le fichier ' + f.name, on(`w:${f.name}:vis`, f.base), q); if (q && f.was && !on(`w:${f.name}:rev`, 1)) bad(`${f.name} montre son ancien état à la fin`); });
  S.index.forEach(x => same(`${x.name} dans l'index`, on(`x:${x.name}:vis`, x.base), [...a.index, ...(a.del || [])].includes(x.name)));
  S.commits.forEach(c => {
    const now = a.commits.some(q => q.id === c.id), lost = !now && (a.lost || []).includes(c.id);
    same('le commit ' + c.id, on(`c:${c.id}:vis`, c.base), now || lost);
    if (now || lost) { if (on(`c:${c.id}:lost`, c.lost ? 1 : 0) !== lost) bad(`le commit ${c.id} est mal rangé à la fin`); ['land', 'link', 'lane'].forEach(k => { if (end(`c:${c.id}:${k}`, 1) < 1) bad(`le commit ${c.id} (${k}) n'est pas arrivé à la fin`); }); }
  });
  const spots = S.commits.filter(c => c.now).map(c => (c.lost ? `fond ${c.lostCol}` : `${c.lane} ${S.col(c.id)}`));
  if (new Set(spots).size < spots.length) bad('deux commits sont à la même place');
  if (S.commits.some(c => c.now && !c.lost && S.col(c.id) >= film.plan.cols)) bad('un commit déborde du dépôt');
  S.refs.forEach(r => { same('l\'étiquette ' + r.name, on(`r:${r.name}:vis`, r.base), a.refs[r.name]); if (r.now && r.was && end(`r:${r.name}:at`, 1) < 1) bad(`l'étiquette ${r.name} n'est pas arrivée à la fin`); });
  if (W.headId(a) && end('head', 1) < 1) bad('HEAD n\'est pas arrivé à la fin');
  S.sites.forEach(s => {
    const ids = s.key === 'gh' ? a.remote || [] : (a.up || {}).commits || [], src = a[s.key] || { refs: {} };
    s.commits.forEach(c => same(`le commit ${c.id} en ligne`, on(`m:${s.key}:${c.id}`, c.base), ids.includes(c.id)));
    s.refs.forEach(r => same(`${r.name} en ligne`, on(`mr:${s.key}:${r.name}:vis`, r.base), src.refs[r.name]));
    if (on('link:' + s.key, s.link ? 1 : 0) !== !!src.link) bad(`le câble vers ${s.name} est faux à la fin`);
  });
  if (film.plan.stash) same('la réserve', on('stash', S.stash.length ? 1 : 0), (a.stash || []).length);
  // Tout commit cité par une étiquette ou un parent existe
  [...Object.values(a.refs), ...a.commits.flatMap(c => c.parents)].forEach(id => { if (!a.commits.some(c => c.id === id)) bad(`le commit ${id} est cité mais n'existe pas`); });
}

function linuxEnding(film, ctx, bad) {
  const Sim = get('LinuxSim'), S = film.world, a = ctx.after, end = (k, d) => film.val(k, film.total, d), on = (k, d) => end(k, d) > 0.5;
  const same = (label, seen, now) => { if (seen !== !!now) bad(`${label} ${now ? 'manque' : 'reste'} à la fin`); };
  S.files.forEach(f => {
    const q = a.fs.find(x => x.p === f.p);
    same(f.p, on(`f:${f.p}:vis`, f.base), q);
    if (q && end(`f:${f.p}:fly`, 1) < 1) bad(`${f.p} n'est pas arrivé à la fin`);
    if (q && ['rev', 'mode', 'own'].some(k => !on(k === 'rev' ? `f:${f.p}:rev` : `${k}:${f.p}`, 1))) bad(`${f.p} montre son ancienne fiche à la fin`);
    if (q && !film.geo.pos.has(f.p) && film.plan.n !== 34) bad(`${f.p} n'a pas de place sur le disque`);
  });
  if (end('pin', 1) < 1) bad('le repère du dossier courant n\'est pas arrivé');
  S.procs.forEach(p => same('le processus ' + p.cmd, on('pid:' + p.pid, p.base), p.base));
  S.vars.forEach(v => { same('la variable ' + v.n, on('var:' + v.n, v.base), v.base); same('l\'export de ' + v.n, on('exp:' + v.n, v.env ? 1 : 0), v.env); });
  S.users.forEach(u => same('le compte ' + u.n, on('user:' + u.n, u.base), u.base));
  S.groups.forEach(g => { same('le groupe ' + g.n, on('group:' + g.n, g.base), g.base); if (g.base) same('le membre de ' + g.n, on('member:' + g.n, g.members.length ? 1 : 0), g.members.length); });
  same('la crontab', on('cron', S.cron.length ? 1 : 0), S.cron.length);
  same('le démarrage de nginx', on('boot', S.boot ? 1 : 0), S.boot);
  same('la liste des paquets', on('lists', S.lists ? 1 : 0), S.lists);
  if (end('gate:bad', 0) > 0 || end('gate:ok', 0) > 0) bad('le noyau reste allumé à la fin');
  S.pipes.forEach((p, i) => { if (on('pl:' + i, 1)) p.stages.forEach((s, k) => { if (end(`run:m:${i}:${k}`, 1) < 1) bad(`${s.name} n'a pas fini son travail`); }); });
  // La commande de la leçon, rejouée par le petit shell de la page, rend la vraie sortie
  if (ctx.cmd && !ctx.free) { const r = Sim.run(ctx.cmd, ctx.before); if (r.exact && r.out.join('\n') !== ctx.out.join('\n')) bad('le shell simulé ne rend pas la vraie sortie'); }
}

// Les valeurs qui changent d'une exécution à l'autre (durées, identifiants, adresses de lien local)
const loose = l => l.replace(/fe80\S+/g, '').replace(/time[= ]\S+( ?ms)?/g, '').replace(/^rtt.*/, 'rtt').replace(/\bid \d+/g, 'id').replace(/link-netns.*/, '').replace(/0\.\d+ ?s(econds)?/, '').replace(/xx:\S+/g, '').replace(/\s+/g, ' ').trim();
function netEnding(film, ctx, bad) {
  const Sim = get('NetSim'), S = film.world;
  S.keys.forEach(k => { const now = S.has(k), end = film.val(k, film.total, now ? 1 : 0); if ((end > 0.5) !== now) bad(`${k} ${now ? 'manque' : 'reste'} à la fin`); if (S.had(k) !== now && !film.tracks.has(k)) bad(`${k} change sans être raconté`); });
  if (film.untold) bad(`un changement n'est pas raconté (${film.untold})`);
  ctx.after.hosts.forEach(h => h.ifs.forEach(i => { const v = film.val(`mtu:${h.id}/${i.n}`, film.total, i.mtu || 1500); if (v !== (i.mtu || 1500)) bad(`la MTU de ${i.n} est fausse à la fin`); }));
  if (film.val('spy', film.total, 0) > 0 || film.val('fence:hit', film.total, 0) > 0) bad('la loupe ou le pare-feu reste allumé à la fin');
  film.pk.forEach(p => { if (/undefined|null|NaN/.test(p.label) || !(p.t1 > p.t0) || p.path.flat().some(v => !Number.isFinite(v))) bad(`paquet invalide « ${p.label} »`); });
  // La commande de la leçon, rejouée par le petit réseau de la page, rend la vraie sortie
  if (ctx.cmd && !ctx.free) {
    const r = Sim.run(ctx.cmd, ctx.before), a = r.out.map(loose).filter(Boolean), b = ctx.out.map(loose).filter(Boolean);
    if (r.exact ? a.join('\n') !== b.join('\n') : r.part && a.some(l => !b.includes(l))) bad('le réseau simulé ne rend pas la vraie sortie');
  }
}

// Le provider « local » note une dizaine d'empreintes par fichier : le petit Terraform n'en montre qu'une
const bare = l => (/content_(base64|md5|sha256)|"(h1|zh):/.test(l) ? '' : l.replace(/\s+/g, ' ').trim());
function tfEnding(film, ctx, bad) {
  const Sim = get('TfSim'), S = film.world;
  S.keys.forEach(k => { const now = S.has(k), end = film.val(k, film.total, now ? 1 : 0); if ((end > 0.5) !== now) bad(`${k} ${now ? 'manque' : 'reste'} à la fin`); if (S.had(k) !== now && !film.tracks.has(k)) bad(`${k} change sans être raconté`); if (now && film.val('rev:' + k, film.total, 1) < 1) bad(`${k} montre son ancien contenu à la fin`); });
  if (film.untold) bad(`un changement n'est pas raconté (${film.untold})`);
  // Le fichier ouvert à la fin est à jour, et un seul tableau reste affiché
  const open = film.panels.filter((p, i) => film.val('pnl:' + i, film.total, i ? 0 : 1) > 0.5), t = open.length === 1 && ctx.after.files[open[0].file];
  if (open.length !== 1) bad(`${open.length} fichiers ouverts à la fin`); else if (t !== undefined && t !== open[0].text) bad(`${open[0].file} montre son ancien texte à la fin`);
  if (film.boards.filter((b, i) => film.val('bd:' + i, film.total, 0) > 0.5).length > 1) bad('deux tableaux à la fois');
  film.boards.concat(film.panels).forEach(b => { if (!b.rows.length || b.rows.some(r => !r.t || /undefined|NaN|\[object/.test(r.t))) bad(`tableau incomplet « ${b.title} »`); });
  // La commande de la leçon, rejouée par le petit Terraform de la page, rend la vraie sortie
  if (ctx.cmd && !ctx.free) {
    const r = Sim.run(ctx.cmd, ctx.before), a = r.out.map(bare);
    if (!r.sure) return bad('commande que le petit Terraform ne sait pas jouer');
    let at = 0;
    ctx.out.map(bare).filter(l => l && l !== '...').forEach(l => { const k = a.indexOf(l, at); if (k < 0) bad(`ligne absente de la sortie simulée « ${l.slice(0, 60)} »`); else at = k + 1; });
  }
}

function ansEnding(film, ctx, bad) {
  const Sim = get('AnsSim'), S = film.world;
  S.keys.forEach(k => { const now = S.has(k), end = film.val(k, film.total, now ? 1 : 0); if ((end > 0.5) !== now) bad(`${k} ${now ? 'manque' : 'reste'} à la fin`); if (S.had(k) !== now && !film.tracks.has(k)) bad(`${k} change sans être raconté`); if (now && film.val('rev:' + k, film.total, 1) < 1) bad(`${k} montre son ancien contenu à la fin`); });
  if (film.untold) bad(`un changement n'est pas raconté (${film.untold})`);
  const open = film.panels.filter((p, i) => film.val('pnl:' + i, film.total, i ? 0 : 1) > 0.5), t = open.length === 1 && ctx.after.files[open[0].file];
  if (open.length !== 1) bad(`${open.length} fichiers ouverts à la fin`); else if (t !== undefined && t !== open[0].text) bad(`${open[0].file} montre son ancien texte à la fin`);
  if (film.boards.filter((b, i) => film.val('bd:' + i, film.total, 0) > 0.5).length > 1) bad('deux tableaux à la fois');
  film.boards.concat(film.panels).forEach(b => { if (!b.rows.length || b.rows.some(r => !r.t || /undefined|NaN|\[object/.test(r.t))) bad(`tableau incomplet « ${b.title} »`); });
  // La commande de la leçon, rejouée par le petit Ansible de la page, rend la vraie sortie (à l'ordre des machines près)
  if (ctx.cmd && !ctx.free) {
    const r = Sim.run(ctx.cmd, ctx.before), a = r.out.map(bare);
    if (!r.sure) return bad('commande que le petit Ansible ne sait pas jouer');
    if (r.exact) ctx.out.map(bare).filter(l => l && l !== '...').forEach(l => { const k = a.indexOf(l); if (k < 0) bad(`ligne absente de la sortie simulée « ${l.slice(0, 60)} »`); else a.splice(k, 1); });
  }
}

function awsEnding(film, ctx, bad) {
  const Sim = get('AwsSim'), S = film.world, val = (k, d) => film.val(k, film.total, d);
  S.keys.forEach(k => { const now = S.has(k), end = val(k, now ? 1 : 0); if ((end > 0.5) !== now) bad(`${k} ${now ? 'manque' : 'reste'} à la fin`); if (S.had(k) !== now && !film.tracks.has(k)) bad(`${k} change sans être raconté`); if (now && val('rev:' + k, 1) < 1) bad(`${k} montre son ancien contenu à la fin`); });
  if (film.untold) bad(`un changement n'est pas raconté (${film.untold})`);
  const open = film.panels.filter((p, i) => val('pnl:' + i, i ? 0 : 1) > 0.5), t = open.length === 1 && ctx.after.files[open[0].file];
  if (open.length !== Math.min(1, film.panels.length)) bad(`${open.length} fichiers ouverts à la fin`); else if (t !== undefined && open.length && t !== open[0].text) bad(`${open[0].file} montre son ancien texte à la fin`);
  if (film.boards.filter((b, i) => val('bd:' + i, 0) > 0.5).length > 1) bad('deux tableaux à la fois');
  film.boards.concat(film.panels).forEach(b => { if (!b.rows.length || b.rows.some(r => (!r.t && !film.panels.includes(b)) || /undefined|NaN|\[object/.test(r.t))) bad(`tableau incomplet « ${b.title} »`); });
  // La commande de la leçon, rejouée par le petit AWS de la page, rend la vraie sortie
  if (ctx.cmd && !ctx.free) {
    const r = Sim.run(ctx.cmd, ctx.before);
    if (!r.sure) return bad(`commande que le petit AWS ne sait pas jouer : ${r.why}`);
    const trim = l => l.map(x => x.replace(/20\d\d-?\d\d-?\d\d[T ][\d:.+Z]+/g, 'DATE').replace(/^AQI[\w+/]+.*$/, 'CHIFFRÉ').trimEnd()).filter(Boolean).join('\n');
    if (r.exact && trim(r.out) !== trim(ctx.out)) bad(`sortie simulée différente « ${trim(r.out).slice(0, 80)} »`);
  }
}

function ciscoEnding(film, ctx, bad) {
  const Sim = get('CiscoSim'), W = get('CiscoWorld'), S = film.world, val = (k, d) => film.val(k, film.total, d);
  S.keys.forEach(k => { const now = S.has(k), end = val(k, now ? 1 : 0); if ((end > 0.5) !== now) bad(`${k} ${now ? 'manque' : 'reste'} à la fin`); if (S.had(k) !== now && !film.tracks.has(k)) bad(`${k} change sans être raconté`); });
  if (film.untold) bad(`un changement n'est pas raconté (${film.untold})`);
  if (val('tok', S.stepAt) !== S.stepAt) bad('la mauvaise marche à la fin');
  if (val('mtu', S.mtu) !== S.mtu) bad('la MTU du tunnel est fausse à la fin');
  Object.entries(S.counts(ctx.after)).forEach(([k, n]) => { if (val('pk:' + k, n) !== n) bad(`le compteur de ${k} est faux à la fin`); });
  film.boards.forEach(b => { if (!b.rows.length || b.rows.some(r => !r.t || /undefined|NaN|\[object/.test(r.t))) bad(`tableau incomplet « ${b.title} »`); });
  if (film.boards.length > 1 && film.boards.filter((b, i) => val('bd:' + i, 0) > 0.5).length > 1) bad('deux tableaux à la fois');
  film.pk.forEach(p => { if (/undefined|null|NaN/.test(p.label) || !(p.t1 > p.t0) || p.path.flat().some(v => !Number.isFinite(v))) bad(`paquet invalide « ${p.label} »`); });
  S.rows.flat().forEach(r => { if (/undefined|NaN|\[object/.test(r.t)) bad(`ligne incomplète « ${r.t} »`); });
  S.rows.forEach(l => { const by = {}; l.filter(r => S.has(r.k)).forEach(r => { if (by[r.s]) bad(`deux lignes au même endroit : « ${by[r.s]} » et « ${r.t} »`); by[r.s] = r.t; }); });
  if (W.rows && !S.names(ctx.after.con.d).length) bad('équipement sans nom');
  // La commande de la leçon, rejouée par le petit IOS de la page, rend la sortie de la leçon
  if (ctx.cmd && !ctx.free) {
    const r = Sim.run(ctx.cmd, ctx.before);
    if (!r.sure) return bad(`commande que le petit IOS ne sait pas jouer : ${r.act.why}`);
    if (r.out !== ctx.out.join('\n')) bad(`sortie simulée différente « ${r.out.slice(0, 80)} »`);
  }
}

// Un vrai message d'Alertmanager contient le mot « undefined » : il n'est pas le signe d'une erreur de la page
const real = (t, ctx) => (ctx.out.some(l => l.includes('undefined receiver')) ? t.replace(/undefined/g, '') : t);

// Ce que partagent les scènes écrites avec scene-kit.js
function kitEnding(film, ctx, bad) {
  const S = film.world, val = (k, d) => film.val(k, film.total, d), open = film.panels.filter((p, i) => val('pnl:' + i, i ? 0 : 1) > 0.5), t = open.length === 1 && ctx.after.files[open[0].file];
  S.keys.forEach(k => { const now = S.has(k), end = val(k, now ? 1 : 0); if ((end > 0.5) !== now) bad(`${k} ${now ? 'manque' : 'reste'} à la fin`); if (S.had(k) !== now && !film.tracks.has(k)) bad(`${k} change sans être raconté`); if (now && val('rev:' + k, 1) < 1) bad(`${k} montre son ancien contenu à la fin`); ['hid:', 'out:', 'look:', 'hot:'].forEach(x => { if (val(x + k, 0) > 0.01) bad(`${x}${k} reste allumé à la fin`); }); });
  if (film.untold) bad(`un changement n'est pas raconté (${film.untold})`);
  if (open.length !== Math.min(1, film.panels.length)) bad(`${open.length} fichiers ouverts à la fin`); else if (t !== undefined && open.length && t !== open[0].text) bad(`${open[0].file} montre son ancien texte à la fin`);
  if (film.boards.filter((b, i) => val('bd:' + i, 0) > 0.5).length > 1) bad('deux tableaux à la fois');
  if (film.gates.filter((b, i) => val('gt:' + i, i ? 0 : 1) > 0.5).length !== 1) bad('le poste central montre deux textes, ou aucun');
  film.boards.concat(film.panels).forEach(b => { if (!b.rows.length || b.rows.some(r => (!r.t && !film.panels.includes(b)) || /undefined|NaN|\[object/.test(real(r.t, ctx)))) bad(`tableau incomplet « ${b.title} »`); });
}
function supaEnding(film, ctx, bad) {
  kitEnding(film, ctx, bad);
  // La commande de la leçon, rejouée par le petit Supabase de la page, rend la vraie sortie (aux durées près)
  if (ctx.cmd && !ctx.free) {
    const r = get('SupaSim').run(ctx.cmd, ctx.before), trim = l => l.join('\n').replace(/\d+\.\d+ ms/g, 'N ms').replace(/[ \t]+$/gm, '').trimEnd();
    if (!r.sure) return bad(`commande que le petit Supabase ne sait pas jouer : ${r.why}`);
    if (r.exact && trim(r.out) !== trim(ctx.out)) bad(`sortie simulée différente « ${r.out.join(' ').slice(0, 80)} »`);
  }
}

function monEnding(film, ctx, bad) {
  kitEnding(film, ctx, bad);
  // La commande de la leçon, rejouée par le petit laboratoire de la page, rend la vraie sortie
  if (ctx.cmd && !ctx.free) {
    const r = get('MonSim').run(ctx.cmd, ctx.before);
    if (!r.sure) { if (!/^du /.test(ctx.cmd)) bad(`commande que le petit laboratoire ne sait pas jouer : ${r.why}`); return; }
    if (r.exact && r.out.join('\n') !== ctx.out.join('\n')) bad(`sortie simulée différente « ${r.out.join(' ').slice(0, 80)} »`);
  }
}

// Dessine le film à plusieurs instants et vérifie qu'aucune valeur n'est absurde
function check(where, scene, ctx) {
  let film;
  cards = [];
  try { film = scene.decor.film(ctx); } catch (e) { errors.push(`${where} : ${e.stack.split('\n').slice(0, 2).join(' ')}`); return; }
  film.after = ctx.after;
  films++;
  longest = Math.max(longest, film.total);
  const bad = m => errors.push(`${where} : ${m}`);
  if (!film.chapters.length) bad('aucun chapitre');
  if (film.total > 36) bad(`film trop long (${film.total.toFixed(1)} s)`);
  film.chapters.concat({ title: film.done[0], text: film.done[1] }).forEach(c => {
    if (!c.title || !c.text || /undefined|NaN|(?<!dev\/|set |not |is )\bnull\b/.test(c.title + c.text)) bad(`texte incomplet « ${c.title} / ${c.text} »`);
    if (c.text && c.text.length > 260) bad(`texte trop long (${c.text.length}) « ${c.title} »`);
    if ((c.title + c.text).replace(/`[^`]*`/g, '').includes('!')) bad(`point d'exclamation « ${c.title} »`);
    if (c.focus && !Number.isFinite(c.focus[1])) bad(`cadrage sans largeur « ${c.focus} »`);
    if (c.focus && typeof c.focus[0] === 'string' && scene.decor.spot(c.focus[0]).some(v => !Number.isFinite(v))) bad(`cadrage inconnu ${c.focus[0]}`);
  });
  film.pulses.forEach(p => { if (/undefined|null/.test(p.label) || p.path.flat().some(v => !Number.isFinite(v))) bad(`trajet invalide « ${p.label} »`); });
  film.cues.forEach(c => { if (!soundNames.has(c.name)) bad(`bruitage inconnu ${c.name}`); });
  if (film.lines(film.total, ctx.out.length) !== ctx.out.length) bad('la sortie n\'est pas affichée en entier');
  for (let i = 0; i <= 12; i++) {
    const T = film.total * i / 12, g = Scene3d.pencil(null, () => 0);
    scene.decor.draw(g, film, T, null);
    film.pulses.forEach(p => g.pulse(p, T));
    const svg = g.items.map(x => x[2]).join('');
    if (/NaN|undefined|Infinity/.test(real(svg, ctx))) { bad(`dessin invalide à ${T.toFixed(1)} s`); break; }
    if (i === 12) g.tags.forEach(t => { const info = scene.decor.info(t.id, film, true); if (!info || !info.title || !info.text || /undefined/.test(info.title + info.text + info.code)) bad(`fiche incomplète pour ${t.id}`); if (info && info.tries && !ctx.free) cards.push(...info.tries); });
  }
  ending(film, ctx, bad);
  return film;
}

MODULES.forEach(({ id, create, tool, short, ending: check1 }) => all.find(m => m.id === id).lessons.forEach(l => {
  const scene = create(null, l);
  ending = check1;
  // Le même essai, joué sur le même état, n'est vérifié qu'une fois par leçon
  const played = new Set(), once = (cmd, state) => { const k = cmd + JSON.stringify(state); return !played.has(k) && !!played.add(k); };
  l.steps.forEach((s, i) => {
    const where = `${l.id} étape ${i + 1}`, ctx = scene.context(i, false);
    if (s.cmd) check(where + ' (avant)', scene, scene.context(i, true));
    const film = check(where, scene, ctx);
    if (!film || !s.cmd) return;
    commands++;
    if (film.chapters.some(c => /^La (fiche|scène) suit ce qui vient de se passer\.$/.test(c.text))) errors.push(`${where} : un changement n'est pas raconté`);
    if (film.chapters.length < 2 && !short.test(s.cmd)) errors.push(`${where} : un seul chapitre pour « ${s.cmd} »`);
    // Chaque option a une explication, et les essais libres se jouent
    const words = scene.decor.words(s.cmd, ctx);
    if (s.cmd.startsWith(tool) && words.map(w => w.text).join(' ') !== s.cmd) errors.push(`${where} : commande mal découpée « ${words.map(w => w.text).join(' ')} »`);
    words.filter(w => /^-/.test(w.text) && (!w.help || /undefined/.test(w.help))).forEach(w => errors.push(`${where} : ${w.text} sans explication`));
    // Essais proposés dans les fiches des objets
    const offered = cards.map(t => ({ ...t, ...scene.decor.simulate(t.cmd, ctx.after, ctx), before: ctx.after }));
    const list = scene.decor.tries(ctx.after, ctx).map(t => ({ ...t, ...scene.decor.simulate(t.cmd, ctx.after, ctx), before: ctx.after })).concat(words.filter(w => w.drop).map(w => w.drop), offered);
    list.filter(t => once(t.cmd, t.before)).forEach(t => {
      tries++;
      const free = { i, cmd: t.cmd, out: t.out, before: t.before, after: t.after, free: true };
      check(`${where}, essai « ${t.cmd} »`, scene, free);
      scene.decor.tries(t.after, free).filter(u => once(u.cmd, t.after)).forEach(u => { tries++; check(`${where}, essai « ${t.cmd} » puis « ${u.cmd} »`, scene, { i, cmd: u.cmd, ...scene.decor.simulate(u.cmd, t.after, free), before: t.after, free: true }); });
    });
  });
}));

// Le lecteur : une valeur suit ses pistes dans l'ordre, en avant comme en arrière
const f = new Scene3d.Film();
f.chapter(1, 'a', 'a').set('x', 0, 1, 0, 0.5);
f.chapter(1, 'b', 'b').set('x', 1, 0, 0.5, 1);
assert.strictEqual(f.val('x', 0), 0);
assert.strictEqual(f.val('x', 1.2), 1);
assert.strictEqual(f.val('x', 2), 0);
assert.strictEqual(f.val('y', 1, 7), 7);

console.log(`Scènes vivantes (${MODULES.map(m => m.id).join(', ')}) : ${MODULES.reduce((n, m) => n + all.find(x => x.id === m.id).lessons.length, 0)} leçons, ${commands} commandes, ${films} films, ${tries} essais libres, film le plus long ${longest.toFixed(1)} s`);
if (errors.length) { console.error(`${errors.length} problème(s) :\n - ` + [...new Set(errors)].slice(0, 60).join('\n - ')); process.exit(1); }
console.log('✓ Tous les films sont complets, finissent sur le bon état et se dessinent à tout instant');
