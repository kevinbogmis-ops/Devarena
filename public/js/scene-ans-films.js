// ==========================================================================
// DEVARENA - SCÈNE VIVANTE ANSIBLE : UN FILM PAR COMMANDE
// La commande est rejouée par le petit Ansible de la page (scene-ans-sim.js). Son récit (qui est visé, quelle tâche,
// quel module, ce qu'il trouve sur chaque machine, ce qu'il change) devient les chapitres du film : rien n'est inventé ici.
// PLAY : un récit par commande. SAY : les textes propres à une étape. TOURS : visites guidées des fichiers et étapes sans commande.
// Dépend de scene3d.js, scene-ans-text.js, scene-ans-sim.js et scene-ans.js.
// ==========================================================================

const AnsFilms = (() => {
  const Sim = AnsSim, W = AnsWorld, POSTE = Sim.POSTE;
  const q = s => '`' + s + '`';
  const cut = W.cut, clampN = (v, a, b) => Math.max(a, Math.min(b, v)), up = s => s.charAt(0).toUpperCase() + s.slice(1), dot = s => (/[.?»]$/.test(s) ? s : s + '.');
  const nb = (n, one, many = one + 's') => `${n} ${n > 1 ? many : one}`;
  const list = (a, n = 4) => (a.length > n ? `${a.slice(0, n - 1).map(q).join(', ')} et ${a.length - n + 1} autres` : a.map(q).join(', ').replace(/, ([^,]*)$/, ' et $1'));
  const name = h => (h === POSTE ? 'ton poste' : q(h)), hs = a => (a.length === 1 ? name(a[0]) : list(a.map(h => h)));
  const show = v => cut((typeof v === 'string' ? v : Sim.X.text(v)).replace(/\n$/, '').replace(/\n/g, ' ').replace(/`/g, '\''), 44);
  const time = t => clampN(1.2 + t.length / 60, 1.8, 4.6);

  // --- Outils de récit ---
  const AT = { code: ['code', 440], board: ['board', 470], core: ['core', 430], cli: ['cli', 360], reg: ['reg', 460], left: ['left', 520], mid: ['mid', 620] };
  const wide = X => ['all', [470, 620, 780, 900][X.G.hosts.length - 1] || 900];
  const say = (X, title, text, where) => X.F.chapter(time(text), title, text, where === 'board' && X.bf ? X.bf : where === 'all' ? wide(X) : where === 'one' ? ['vm:' + X.G.hosts[0], 470] : typeof where === 'string' && where.startsWith('vm:') ? [where, 470] : AT[where] || where || null);
  const print = (X, c, n, a = 0.3, b = 0.95) => { if (X.act && (X.act.piped || X.act.quiet) || !X.left) return c; const k = Math.max(0, Math.min(X.left, Math.round(n))); X.left -= k; if (k) c.print(k, a, b); return c; };
  const all = (X, c, a, b) => print(X, c, X.left, a, b);
  const typed = c => c.set('typed', 0, 1, 0, 0.22).cue('key', 0.04);
  const go = (X, c, from, to, label, a, b, tone) => { const p = X.G.spot(from), r = X.G.spot(to), z = Math.max(p[2], r[2]) + 1.1; return c.send([p, [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2, z], r], label, a, b, tone); };

  // --- Le panneau : un fichier ouvert, qui défile jusqu'aux lignes utiles ---
  function panel(X, file, text, far) {
    let n = X.F.panels.findIndex(p => p.file === file && p.text === text);
    if (n < 0) { X.F.panels.push({ key: 'fi:' + file, file, title: far || file, far: !!far, text, rows: W.codeRows(text), fresh: null, sc: 0 }); n = X.F.panels.length - 1; }
    return n;
  }
  function open(X, c, file, text = X.files[file], a = 0, b = 0.2, far = '') {
    const n = panel(X, file, text, far);
    if (n !== X.pn) { c.set('pnl:' + X.pn, 1, 0, a, b).set('pnl:' + n, 0, 1, a, b).cue('read', a); X.pn = n; }
    return X.F.panels[n];
  }
  function scroll(X, c, rows, a) {
    const p = X.F.panels[X.pn], at = rows.map(i => p.rows.findIndex(r => r.i === i)).filter(i => i >= 0), win = Math.min(W.MAXR, p.rows.length);
    if (!at.length) return;
    const lo = Math.min(...at), hi = Math.max(...at), to = lo >= p.sc && hi < p.sc + win ? p.sc : clampN(hi - lo + 1 >= win ? lo : lo - 2, 0, p.rows.length - win);
    if (to !== p.sc) { c.set('sc:' + X.pn, p.sc, to, a, Math.min(1, a + 0.14)); p.sc = to; }
  }
  // Un fichier vient de changer : son panneau montre les lignes neuves
  function edit(X, c, file, text, a = 0.1, b = 0.4) {
    const old = (X.files[file] || '').split('\n'), p = open(X, c, file, text, a, b), now = text.split('\n');
    p.fresh = now.map((l, i) => (l.trim() && !old.includes(l) ? i : -1)).filter(i => i >= 0);
    scroll(X, c, p.fresh, b);
    X.files[file] = text;
    return c.cue('pick', b);
  }
  function mark(X, c, what, a = 0.1, b = 0.98) {
    const p = X.F.panels[X.pn], L = p.text.split('\n'), rows = Array.isArray(what) ? what : L.map((l, i) => (what.test(l) ? i : -1)).filter(i => i >= 0);
    rows.slice(0, 14).forEach((i, k) => { const s = a + Math.min(0.2, k * 0.03); c.set(`cl:${X.pn}/${i}`, 0, 1, s, s + 0.07).set(`cl:${X.pn}/${i}`, 1, 0, b - 0.05, b); });
    if (rows.length) { scroll(X, c, rows.slice(0, 14), Math.max(0, a - 0.1)); c.cue('line', a); }
    return c;
  }
  // Les lignes d'une tâche, de son tiret jusqu'à la suivante
  function block(text, line) {
    const L = text.split('\n'), out = [line - 1], ind = l => l.length - l.trimStart().length, k = ind(L[line - 1] || '');
    for (let i = line; i < L.length && (!L[i].trim() || ind(L[i]) > k); i++) if (L[i].trim()) out.push(i);
    return out;
  }

  // --- Le tableau ---
  function board(X, c, title, rows, a = 0, b = 0.9, cols = null) {
    const F = X.F, n = F.boards.length, max = 12;
    const R = rows.length > max ? [...rows.slice(0, max - 1), { t: `… et ${rows.length - max + 1} de plus`, tone: 'dim' }] : rows;
    F.boards.push({ title: cut(title, 46), cols, rows: R.map(r => ({ ...r, t: cut(r.t, cols ? 30 : 48) })) });
    if (n && X.bn !== undefined) c.set('bd:' + X.bn, 1, 0, a, a + 0.08);
    c.set('bd:' + n, 0, 1, a, a + 0.12);
    R.forEach((r, i) => {
      const s = a + 0.12 + (b - a - 0.2) * i / Math.max(1, R.length);
      c.set(`br:${n}:${i}`, 0, 1, s, s + 0.07);
      (r.cells || []).forEach((st, k) => { if (st) c.set(`gc:${n}:${i}:${k}`, 0, 1, s + 0.05 + k * 0.02, s + 0.12 + k * 0.02); });
      if (i < 8) c.cue('line', s, i);
    });
    X.bn = n; X.bf = W.boardFocus(F.boards[n]);
    if (c.focus === AT.board || c.focus && Array.isArray(c.focus[0]) && c.focus[0][1] === W.YB) c.focus = X.bf;
    return n;
  }
  const point = (X, c, i, a = 0.1, b = 0.95) => c.set(`bh:${X.bn}:${i}`, 0, 1, a, a + 0.1).set(`bh:${X.bn}:${i}`, 1, 0, b - 0.05, b);

  // --- Les changements d'état : chaque objet apparaît, s'efface ou change dans ce chapitre ---
  function settle(X, c, state, a = 0.2, b = 0.7, only = null) {
    const next = W.facts(state), diff = [];
    new Set([...X.cur.keys(), ...next.keys()]).forEach(k => { if (only && !only(k)) return; const x = X.cur.has(k), y = next.has(k); if (x !== y) diff.push([k, y ? 1 : 0]); else if (x && W.altered(X.cur.get(k), next.get(k))) diff.push([k, 2]); });
    diff.forEach(([k, on], i) => {
      const s = a + (b - a) * 0.4 * i / Math.max(1, diff.length), e = s + (b - a) * 0.6;
      if (on === 2) { c.set('rev:' + k, 0, 1, s, e); X.cur.set(k, next.get(k)); return; }
      // Un objet supprimé puis recréé autrement montre tout de suite sa nouvelle version
      if (on && X.S.had(k)) c.set('rev:' + k, 0, 1, s, s + 0.001);
      c.set(k, 1 - on, on, s, e);
      if (on) X.cur.set(k, next.get(k)); else X.cur.delete(k);
    });
    if (diff.length) c.cue(diff.some(l => l[1]) ? 'land' : 'drop', b);
    return diff.length;
  }

  // --- Les voyants et les modules en visite ---
  const LED = ['ok', 'changed', 'skipped', 'failed', 'unreachable'];
  function dark(X, c) { X.led.forEach(k => c.set(k, 1, 0, 0, 0.06)); X.led = []; }
  function lamp(X, c, h, st, at) { if (!LED.includes(st) || !X.G.hosts.includes(h)) return; const k = `led:${h}:${st}`; if (X.led.includes(k)) return; c.set(k, 0, 1, at, at + 0.07); X.led.push(k); c.cue(st === 'failed' || st === 'unreachable' ? 'deny' : st === 'skipped' ? 'pick' : 'ready', at); }
  function visit(X, c, h, m, a, b) { X.F.jobs.push({ h, m, t0: c.s + a * c.d, t1: c.s + b * c.d }); c.set('busy:' + h, 0, 1, a + (b - a) * 0.3, a + (b - a) * 0.4).set('busy:' + h, 1, 0, b - 0.05, b).cue('send', a).cue('plug', a + (b - a) * 0.34); }
  const lost = (X, c, h, a) => { go(X, c, 'core', 'vm:' + h, 'SSH', 0.1, a, 'bad'); c.set('cut:' + h, 0, 1, a, a + 0.08); X.cuts.push(h); };

  // ------------------------------------------------------------------------
  // Raconter une tâche
  // ------------------------------------------------------------------------
  const AWAY = m => !/^(debug|assert|set_fact|include_tasks|import_tasks)$/.test(m);   // ces modules restent sur ton poste
  const why = c => (c.includes('ansible_check_mode') ? 'la tâche demande de ne pas la jouer en simulation' : `la condition ${q(cut(c, 60))} est fausse`);
  function deed(X, T, r, h, check) {
    const a = r.args || {}, d = r.data || {}, p = a.path || a.dest || '', at = r.at || h, had = p && Sim.get(X.state, at, p), ch = r.st === 'changed', V = (y, n) => (check ? n : y);
    if (r.undef) return /undefined/.test(r.undef) ? `${q((/'(\w+)' is undefined/.exec(r.undef) || [])[1])} n'a de valeur nulle part. La tâche échoue avant même de partir` : /no attribute '(\w+)'/.test(r.undef) ? `le fait ${q(/no attribute '(\w+)'/.exec(r.undef)[1])} n'existe pas ici : sans collecte, \`ansible_facts\` est vide` : /File not found/.test(r.undef) ? 'le lookup ne trouve pas son fichier. La tâche échoue avant de partir' : 'une valeur ne peut pas être calculée';
    if (r.st === 'unreachable') return 'aucune machine ne répond à ce nom. Ansible la laisse de côté pour toute la suite';
    if (r.dry && ch) return `${q(a.creates || a.removes)} ${a.creates ? 'n\'existe pas' : 'existe'} : la commande serait lancée. Ansible l'annonce, sans le faire`;
    if (r.dry) return 'avec `--check`, Ansible ne lance pas la commande : il ne peut pas deviner son effet';
    if (r.st === 'skipped') return why(String(r.cond));
    switch (T.mod) {
      case 'ping': return 'connexion ouverte, Python présent. Le module répond `pong`, sans rien modifier';
      case 'copy': case 'template':
        if (r.st === 'failed') return /not writable/.test(r.msg || d.$fail) ? `ton compte n'a pas le droit d'écrire dans ${q(p.replace(/\/[^/]*$/, ''))}` : /Could not find/.test(r.msg || d.$fail) ? `le modèle ${q(a.src)} est introuvable dans le projet` : `le dossier de ${q(p)} n'existe pas`;
        return !ch ? `${q(p)} est déjà comme demandé, il n'y touche pas` : !had ? `${q(p)} n'existe pas, il ${V('l\'écrit', 'l\'écrirait')}` : had.c !== undefined && Sim.get({ ...X.state, m: X.next || X.state.m }, at, p) && !check && Sim.get({ ...X.state, m: X.next }, at, p).c === had.c ? `le contenu de ${q(p)} est bon, seuls les droits changent` : `${q(p)} n'a pas le contenu voulu, il ${V('le remplace', 'le remplacerait')}`;
      case 'file':
        if (a.state === 'absent') return ch ? `${q(p)} existe, il ${V('le supprime', 'le supprimerait')}` : `${q(p)} est déjà absent, rien à faire`;
        return !ch ? `le dossier ${q(p)} est déjà là` : had ? `le dossier ${q(p)} existe, il corrige ses droits` : `il ${V('crée', 'créerait')} le dossier ${q(p)}`;
      case 'lineinfile':
        if (r.st === 'failed') return `${q(p)} n'existe pas, et \`create\` n'est pas demandé`;
        if (a.state === 'absent') return ch ? `les lignes qui correspondent à ${q(a.regexp || a.line)} sont retirées` : 'aucune ligne à retirer';
        return { replace: `une ligne correspond à ${q(a.regexp)}, elle ${V('devient', 'deviendrait')} ${q(a.line)}`, same: `la ligne ${q(a.line)} est déjà là`, none: `aucune ligne ne correspond à ${q(a.regexp)}, il ${V('ajoute', 'ajouterait')} ${q(a.line)}`, blind: `sans \`regexp\`, il cherche exactement ${q(a.line)}. Elle n'y est pas, donc il l'ajoute à la fin` }[r.why] || 'le fichier est relu';
      case 'blockinfile': return !ch ? 'le bloc entre les deux marqueurs est déjà le bon' : had && /BEGIN ANSIBLE/.test(had.c || '') ? 'il retrouve ses marqueurs, et remet le bloc entre les deux' : 'il écrit le bloc, entouré de deux marqueurs';
      case 'command': case 'shell': {
        const out = d.stdout;
        if (r.why === 'creates') return `${q(a.creates)} existe déjà : grâce à \`creates\`, la commande n'est pas relancée`;
        if (r.tries) return r.good ? `${r.tries - 1} essais ratés, puis le ${r.tries}e réussit : la réponse est enfin ${q(out)}` : `la réponse vaut ${q(out)}, pas ce qu'on attend, et il n'y a plus de réessai`;
        if (d.started) return 'la commande est lancée en arrière-plan. Avec `poll: 0`, Ansible n\'attend pas sa fin';
        if (r.st === 'failed') return `la commande rend le code ${d.rc}. ${d.stderr ? `Elle dit : « ${cut(d.stderr, 60)} »` : 'Un code différent de 0 est un échec'}`;
        if (d.rc) return `la commande rend le code ${d.rc}, mais \`failed_when: false\` dit que ce n'est pas un échec`;
        return `${out ? `la commande répond ${q(show(out))}` : r.secs ? `la commande dure ${nb(r.secs, 'seconde')}` : 'la commande est exécutée'}${ch && !/^(id|hostname)/.test(d.cmd && d.cmd[0] || '') && !out ? '. Ansible ignore ce qu\'elle a modifié, il répond donc `changed`' : ''}`;
      }
      case 'debug': return a.var ? `${q(a.var)} vaut ${q(show(a.$val))}` : `le message est ${q(show(a.msg))}`;
      case 'stat': return d.stat && d.stat.exists ? `${q(p)} existe, et c'est un ${d.stat.isdir ? 'dossier' : 'fichier'}` : `${q(p)} n'existe pas`;
      case 'assert': return r.st === 'failed' ? `${q(d.assertion)} est faux. Message : « ${r.msg} »` : 'toutes les affirmations sont vraies';
      case 'apt': return ch ? `${list(r.pk)} ${check ? 'serait installé' : a.state === 'absent' ? 'est retiré' : 'est installé'}. ${a.state === 'absent' ? '' : 'Ce qui était déjà là ne bouge pas'}`.trim() : 'tous les paquets demandés sont déjà installés';
      case 'group': return ch ? `le groupe ${q(a.name)} ${V('est créé', 'serait créé')}` : `le groupe ${q(a.name)} existe déjà`;
      case 'user': return a.state === 'absent' ? ch ? `le compte ${q(a.name)} est supprimé` : `le compte ${q(a.name)} n'existe pas, rien à faire` : ch ? !(X.state.m[at] || { us: [] }).us.some(u => u.n === a.name) ? `le compte ${q(a.name)} ${V('est créé', 'serait créé')}${a.groups ? `, membre de ${q(a.groups)}` : ''}` : `le compte ${q(a.name)} est corrigé` : `le compte ${q(a.name)} existe déjà, comme demandé`;
      case 'wait_for': return r.st === 'failed' ? r.wait.port ? `personne n'écoute sur le port ${r.wait.port}. Après ${nb(r.wait.s, 'seconde')}, il abandonne` : `${q(p)} n'est jamais apparu. Après ${nb(r.wait.s, 'seconde')}, il abandonne` : r.wait && r.wait.slow ? `${q(p)} n'existe pas encore. Il attend, et repart dès qu'il apparaît` : `${q(p)} est déjà là, il n'attend pas`;
      case 'setup': return 'système, version, processeurs : tout est rangé dans `ansible_facts`';
      default: return 'le module répond';
    }
  }
  function loopDeed(X, T, r, h, check) {
    const n = r.items.length, c = r.items.filter(i => i.st === 'changed'), what = r.items.map(i => (typeof i.item === 'string' ? i.item : i.item && i.item.nom || Sim.X.text(i.item)));
    if (T.mod === 'debug') return `${nb(n, 'tour')} de boucle, pour ${list(what.map(w => cut(w, 24)), 3)}`;
    return `${nb(n, 'tour')} de boucle. ${!c.length ? 'Tout est déjà là : rien à créer' : c.length === n ? `${check ? 'Il créerait' : 'Il crée'} ${list(what, 3)}` : `Seul${c.length > 1 ? 's manquaient' : ' manquait'} ${list(c.map(i => (typeof i.item === 'string' ? i.item : i.item.nom)), 3)}`}`;
  }
  // Ce qui s'est passé, en regroupant les machines qui ont vécu la même chose
  function tell(X, T, check) {
    const M = new Map();
    T.res.forEach(r => { const i = r.items[0], s = !i ? 'la tâche passe' : r.items.length > 1 || i.item !== undefined ? loopDeed(X, T, r, r.h, check) : deed(X, T, i, r.h, check); M.set(s, [...(M.get(s) || []), r.h]); });
    const away = AWAY(T.mod) && T.res.some(r => r.st !== 'skipped');
    const G = [...M];
    if (G.length === 1) return T.res.length === 1 && T.res[0].h === POSTE || !away && T.mod !== 'debug' ? up(G[0][0]) : `Sur ${hs(G[0][1])} : ${G[0][0]}`;
    return G.slice(0, 3).map(([s, H]) => `${up(name(H[0]))}${H.slice(1).map(h => ', ' + name(h)).join('')} : ${s}`).join('. ');
  }

  const rowsOf = (A, hosts) => A.tasks.filter(T => !(T.facts && T.res.every(r => r.st === 'ok'))).map(T => ({ t: (T.handler ? 'handler : ' : '') + T.name, cells: hosts.map(h => (T.res.find(r => r.h === h) || {}).st || '') }));
  function grid(X, c, act, a, b) {
    const hosts = [...new Set(act.plays.flatMap(p => p.all.length ? p.all : p.hosts))], rows = [];
    act.plays.forEach(p => rowsOf(p, hosts).forEach(r => { const o = rows.find(x => x.t === r.t && r.cells.every((s, i) => !s || !x.cells[i])); if (o && act.plays.length > 1) r.cells.forEach((s, i) => { if (s) o.cells[i] = s; }); else rows.push(r); }));
    if (!rows.length) return false;
    board(X, c, `${act.file}${act.check ? ' (simulation)' : ''}`, rows, a, b, hosts);
    return true;
  }

  // D'où vient une variable : toutes les sources, la plus forte en tête
  const FORCE = f => (f === '-e' ? 'l\'option `-e`' : /^(les|une|la|l')/.test(f) ? f : q(f));
  function origins(X, uses, h) {
    const u = uses.find(x => x.all.length > 1) || (X.L.n === 7 || X.L.n === 14 ? uses.find(x => !x.reg && x.all.length) : null);
    if (!u || u.reg || X.seenVar.includes(u.n + u.from)) return;
    X.seenVar.push(u.n + u.from);
    const c = say(X, `D'où vient ${q(u.n)} ?`, u.all.length > 1 ? `${nb(u.all.length, 'source')} la ${u.all.length > 1 ? 'donnent' : 'donne'}${h && h !== POSTE ? ` pour ${q(h)}` : ''}. La plus forte gagne : ici, ${FORCE(u.from)}.` : `Une seule source : ${FORCE(u.from)}. Sa valeur est ${q(show(u.v))}.`, 'board');
    board(X, c, `${u.n}${h && h !== POSTE ? ` pour ${h}` : ''} : la plus forte d'abord`, u.all.map((s, i) => ({ t: `${s.from.replace(/`/g, '')} : ${show(s.v)}`, tone: i ? 'dim' : 'key', off: !!i })));
    if (u.all.length > 1) point(X, c, 0, 0.5);
  }

  // Un chapitre pour une tâche
  function task(X, act, A, T, more = []) {
    X.next = T.after;
    if (T.mod === 'debug' || T.mod === 'command' && X.L.n === 33) origins(X, T.res.flatMap(r => r.items.flatMap(i => i.uses || [])), T.res.length > 1 ? (T.res.find(r => r.items.some(i => (i.uses || []).some(u => u.all.length > 1))) || T.res[0]).h : T.res[0] && T.res[0].h);
    const tpl = T.mod === 'template' && T.res[0].items[0].tpl;
    if (tpl) { const c = say(X, 'Le modèle est rempli', `Ansible lit ${q(tpl.src)} et remplace chaque trou par sa valeur. Tout se passe sur ton poste, avant l'envoi.`, 'board'); open(X, c, tpl.src); mark(X, c, /\{[{%]/); board(X, c, 'le texte obtenu', Sim.lines(tpl.out).map(t => ({ t })), 0.15, 0.95); dark(X, c); }
    const said = X.said('t:' + T.name), t = said || [cut(`${T.handler ? 'Handler : ' : ''}${T.name}`, 60), tell(X, T, act.check)];
    let text = dot(t[1]);
    const res = T.res.concat(...more.map(m => m.res)), fail = T.res.some(r => r.st === 'failed' && !r.ignored);
    if (!said) {
      const add = s => { if ((text + ' ' + s).length < 235) text += ' ' + s; };
      if (more.length) text = dot(`${up(tell(X, T, act.check))}. Puis ${more.length > 1 ? 'viennent' : 'vient'} ${list(more.map(m => cut(m.name, 40)), 3)}`.replace('..', '.'));
      if (T.handler) add('Il ne passe qu\'une fois, à la fin du play.');
      if (T.delegate) add('La tâche est déléguée : elle s\'exécute sur ton poste.');
      if (T.once) add('`run_once` : une seule machine s\'en charge, pour tout le groupe.');
      if (T.become && AWAY(T.mod) && !X.root++) add('`become` : le module travaille avec les droits de `root`.');
      if (T.notify.length && !act.missing) add(T.rang ? `Quelque chose a changé : le handler ${q(T.notify[0])} est prévenu.` : 'Rien n\'a changé, donc aucun handler n\'est prévenu.');
      if (T.res.some(r => r.ignored)) add('`ignore_errors` : l\'échec est noté, et le play continue.');
      else if (fail) add(T.block ? 'Le bloc a un `rescue` : il va prendre le relais.' : T.res.length > 1 && T.res.some(r => r.st !== 'failed') ? 'Cette machine s\'arrête là, les autres continuent.' : 'Le play s\'arrête ici.');
      if (T.register && X.L.n === 13 && !fail) add(`Le résultat est gardé dans ${q(T.register)}.`);
      if (T.res.length > 1 && T.res.some(r => r.secs) && !A.free) add('La plus lente retient les autres : la tâche suivante attend que tout le monde ait fini.');
    }
    const far = T.res.filter(r => r.st !== 'skipped' && !(r.items[0] || {}).undef && AWAY(T.mod)), c = say(X, t[0], text, far.length ? far.length === 1 && X.G.many ? 'vm:' + (far[0].items[0] && far[0].items[0].at || far[0].h) : 'all' : T.mod === 'debug' || T.res.every(r => r.st === 'skipped') || fail ? 'left' : 'mid');
    dark(X, c);
    c.set('work', 0, 1, 0, 0.3);
    if (T.file && X.files[T.file] !== undefined && T.line) { open(X, c, T.file); mark(X, c, block(X.files[T.file], T.line), 0.06); }
    const max = Math.max(1, ...T.res.map(r => r.secs));
    far.forEach((r, i) => {
      const h = r.items[0] && r.items[0].at || r.h, end = r.secs ? 0.88 : max > 1 && T.res.length > 1 ? 0.5 : 0.74;
      if (r.st === 'unreachable') { lost(X, c, r.h, 0.45); lamp(X, c, r.h, r.st, 0.5); return; }
      visit(X, c, h, T.mod, 0.08 + (act.opts && act.opts.forks === 1 ? i * 0.25 : i * 0.04), end + 0.12);
      lamp(X, c, h, r.st, end);
      r.touch.forEach(p => c.glow(`on:${h}:${p}`, 0.5, 0.98));
      const w = r.items[0] && r.items[0].args; if (T.mod === 'stat' && w) c.set(`look:on:${h}:${w.path}`, 0, 1, 0.4, 0.5).set(`look:on:${h}:${w.path}`, 1, 0, 0.9, 1);
    });
    if (!far.length) {
      T.res.forEach(r => lamp(X, c, r.h, r.st, 0.6));
      const i = T.res[0] && T.res[0].items[0];
      if (T.mod === 'debug' && i && i.args && !i.undef) go(X, c, 'core', 'cli', show(i.args.var ? i.args.$val : i.args.msg), 0.35, 0.8);
      if (fail) c.cue('deny', 0.6);
    }
    more.forEach(m => m.res.forEach(r => lamp(X, c, r.h, r.st, 0.8)));
    const last = more.length ? more[more.length - 1] : T;
    settle(X, c, { ...X.state, m: last.after }, 0.42, 0.78);
    X.state = { ...X.state, m: last.after };
    print(X, c, [T, ...more].reduce((n, m) => n + (m.n || 0), 0), 0.55, 0.95);
    // Le détail d'une différence, quand on l'a demandé
    const dif = act.diff && res.map(r => r.items.find(i => i.diff && i.diff.length)).find(Boolean);
    if (dif && T.mod !== 'file' && X.F.boards.filter(b => b.dif).length < 1) {
      const d = say(X, 'La différence', `${act.check ? 'Ce qui changerait' : 'Ce qui change'} : \`-\` retire une ligne, \`+\` en ajoute une. Les autres ne bougent pas.`, 'board');
      board(X, d, cut((dif.args || {}).dest || (dif.args || {}).path || 'le fichier', 40), dif.diff.filter(l => l && !/^(---|\+\+\+|@@|\\)/.test(l)).map(l => ({ t: l, tone: /^[+-]/.test(l) ? l[0] : 'dim' })));
      X.F.boards[X.bn].dif = true;
    }
    return c;
  }
  // Les tâches qu'on raconte ensemble quand il y en a trop
  function pack(L, max) {
    const G = L.map(T => [T]);
    const dull = T => (T.mod === 'debug' ? 0 : T.res.every(r => r.st === 'ok' || r.st === 'skipped') ? 1 : 2), cost = (a, b) => [...a, ...b].reduce((n, T) => n + dull(T), 0) + (a[0].mod === b[0].mod ? 0 : 1) + (a.length + b.length) * 0.4 + ([...a, ...b].some(T => T.res.some(r => r.st === 'failed') || T.handler || T.mod === 'include_tasks') ? 50 : 0);
    while (G.length > max) { let k = 0; for (let i = 1; i < G.length - 1; i++) if (cost(G[i], G[i + 1]) < cost(G[k], G[k + 1])) k = i; if (cost(G[k], G[k + 1]) > 40) break; G.splice(k, 2, [...G[k], ...G[k + 1]]); }
    return G;
  }

  const PLAY = {};
  const headLines = (X, f, line, more) => { const L = X.files[f].split('\n'), out = []; for (let i = line - 1; i < L.length; i++) { if (i > line - 1 && /^- /.test(L[i])) break; if (more.test(L[i]) || i === line - 1) out.push(i); } return out; };
  function reading(X, act, A, k) {
    const facts = A.tasks.find(T => T.facts), t = X.said(k ? 'r' + k : 'r'), H = A.all.length ? A.all : A.hosts, m = act.map.find(p => p.line === A.line) || act.map[0];
    const who = H.length === 1 && H[0] === POSTE ? 'Ce play vise `localhost` : ton poste, sans SSH.' : m.hosts.length && act.opts.limit ? `Le play vise ${q(m.pattern)}, et \`--limit\` ne garde que ${hs(H)}.` : `Le play vise ${q(m.pattern)}. L'inventaire répond : ${hs(H)}.`;
    const lots = A.lots > 1 ? ` \`serial\` les prend ${A.hosts.length > 1 ? `par ${A.hosts.length}` : 'une par une'} : ${nb(A.lots, 'vague')}.` : '', fx = facts ? facts.res.every(r => r.st === 'ok') ? ' Il commence par collecter leurs faits.'.replace('leurs', H.length > 1 ? 'leurs' : 'ses') : '' : '', roles = A.roles.length ? ` Ses tâches viennent ${A.roles.length > 1 ? 'des rôles' : 'du rôle'} ${list([...new Set(A.roles)])}.` : '';
    const text = t ? t[1] : `${act.check && !k ? 'Avec `--check`, c\'est une simulation. ' : ''}${who}${lots}${roles}${(who + lots + roles).length < 170 ? fx : ''}`, c = say(X, t ? t[0] : k ? 'Le play suivant' : act.opened ? 'Le coffre s\'ouvre' : 'Ansible lit le playbook', text, 'left');
    if (!k) typed(c); else dark(X, c);
    open(X, c, act.file); mark(X, c, headLines(X, act.file, A.line, /^\s{2}(- )?(hosts|gather_facts|serial|strategy|roles|vars_files|become):|role:/));
    go(X, c, 'code', 'core', act.file, 0.3, 0.65, 'warm');
    H.forEach(h => { if (X.state.m[h]) c.glow('vm:' + h, 0.55, 1); });
    if (act.opened) c.glow('lk:' + act.opened, 0.2, 0.9).glow('fi:' + act.opened, 0.2, 0.9);
    print(X, c, facts ? facts.res.length + 4 : 1, 0.6, 0.95);
    const gone = facts && facts.res.filter(r => r.st === 'unreachable');
    if (gone && gone.length) { const d = say(X, 'Une machine ne répond pas', `${list(gone.map(r => r.h))} est dans l'inventaire, mais aucune machine ne porte ce nom sur le réseau. Ansible la laisse de côté et continue avec les autres.`, 'all'); gone.forEach(r => { lost(X, d, r.h, 0.45); lamp(X, d, r.h, r.st, 0.5); }); print(X, d, 3); }
    return facts;
  }
  const sum = act => Object.values(act.recap).reduce((o, c) => { Object.keys(c).forEach(k => { o[k] = (o[k] || 0) + c[k]; }); return o; }, {});
  const STATE = /^(file|copy|template|lineinfile|blockinfile|apt|user|group)$/;
  function ending(X, act) {
    const s = sum(act), n = Object.keys(act.recap).length, t = X.said('e'), done = act.plays.flatMap(p => p.tasks).filter(T => !T.facts), moved = done.filter(T => T.res.some(r => r.st === 'changed')), raw = moved.length && moved.every(T => /^(command|shell)$/.test(T.mod)), blind = done.some(T => T.res.some(r => r.items.some(i => i.dry && i.st === 'skipped'))), reads = !moved.length && !done.some(T => STATE.test(T.mod)), saved = s.rescued ? ' Un échec a été rattrapé par le `rescue`.' : s.ignored ? ' Un échec a été ignoré, à ta demande.' : '';
    const text = t ? t[1] : s.unreachable ? `${nb(s.unreachable, 'machine')} injoignable${s.unreachable > 1 ? 's' : ''}. Le code de retour n'est pas 0 : ce n'est pas un succès complet.` : s.failed ? `Une tâche a échoué : la machine s'arrête à cet endroit. Ansible rend le code 2, ce qui stoppe un script ou une CI.` : !s.ok && !s.changed && !s.skipped ? 'Aucune tâche ne correspondait.' : act.check ? `Rien n'a été touché. ${s.changed ? `Pour de vrai, il y aurait ${nb(s.changed, 'changement')}.` : blind ? 'Aucun changement annoncé, mais les commandes sautées restent une inconnue.' : 'Pour de vrai, rien ne changerait non plus.'}` : raw ? `${nb(s.changed, 'changement')}, compté${s.changed > 1 ? 's pour des commandes' : ' pour une commande'}. Ansible ne sait pas ce qu'${s.changed > 1 ? 'elles ont' : 'elle a'} fait : dans le doute, il répond \`changed\`.${saved}` : s.changed ? `${nb(s.changed, 'changement')}${n > 1 ? `, sur ${n} machines` : ''}. \`changed\` veut dire « il fallait agir ».${saved}` : reads ? `\`changed=0\` : ces tâches n'ont fait que lire ou attendre, aucune machine n'a été modifiée.${saved}` : `\`changed=0\` : tout était déjà en place${s.skipped ? ', ou ne concernait pas ces machines' : ''}. Rejouer un playbook conforme ne modifie rien.`;
    const only = act.plays.flatMap(p => p.tasks).filter(T => !T.facts).every(T => T.mod === 'debug' || T.res.every(r => r.st === 'skipped')) && !s.failed && !t;
    const c = say(X, t ? t[0] : s.failed || s.unreachable ? 'Terminé, avec un échec' : 'Le bilan', only ? `Ces tâches n'ont fait qu'afficher des messages : aucune machine n'a été modifiée.${s.skipped ? ` ${nb(s.skipped, 'tâche sautée', 'tâches sautées')}.` : ''}` : text, 'board');
    dark(X, c);
    if (!grid(X, c, act, 0, 0.75)) c.focus = AT.core;
    X.cuts.splice(0).forEach(h => c.set('cut:' + h, 1, 0, 0.8, 1));
    all(X, c, 0.4, 0.95);
    X.done(t ? t[0] : s.failed ? 'Une tâche a échoué' : s.unreachable ? 'Une machine injoignable' : act.check ? 'Simulation terminée' : only ? 'Messages affichés' : s.changed ? nb(s.changed, 'changement') : reads ? 'Rien de modifié' : 'Rien à changer', only ? 'Le module `debug` travaille sur ton poste : il ne se connecte à aucune machine.' : c.text);
  }
  const BAD = {
    absent: a => ['Ce playbook n\'existe pas', `Aucun fichier ${q(a.file)} dans le projet.`],
    yaml: a => ['Le YAML est illisible', /quotes/.test(a.msg) ? 'Une valeur commence par `{{` sans guillemets. Le YAML croit lire une table, et s\'arrête là.' : 'Un retrait ou un deux-points est mal placé. Le YAML ne sait plus quoi appartient à quoi.'],
    attribut: a => ['Un mot inconnu', `Un play n'a pas de clé ${q((/'(\w+)'/.exec(a.msg) || [])[1])}. Souvent, c'est une faute de frappe.`],
    module: a => ['Ce module n\'existe pas', `${q((/'([\w.]+)'/.exec(a.msg) || [])[1])} : aucun module installé ne porte ce nom.`],
    role: a => ['Un rôle est introuvable', `${q((/role '(\w+)'/.exec(a.msg) || [])[1])} n'est pas dans \`roles/\`. Ansible refuse de commencer sans lui.`],
    fichier: () => ['Un fichier de tâches manque', 'Le playbook l\'importe, mais il n\'est plus là. Un `import_tasks` est lu dès le chargement.'],
    limite: () => ['Plus aucune machine', '`--limit` ne laisse personne. Ansible préfère s\'arrêter.'],
    coffre: () => ['Le coffre reste fermé', '`secrets.yml` est chiffré, et aucun mot de passe n\'est donné. Ansible ne peut pas lire les variables.'],
    clef: () => ['Mauvais mot de passe', 'La clé donnée n\'ouvre pas `secrets.yml`. Le contenu reste illisible, et le playbook ne démarre pas.']
  };
  PLAY.play = (X, act) => {
    if (act.bad && BAD[act.bad]) {
      const f = act.at && X.files[act.at.file] !== undefined ? act.at.file : act.file, c = typed(say(X, 'Ansible lit le playbook', 'Avant de contacter une machine, il charge tous les fichiers : playbook, rôles et variables.', 'left'));
      if (X.files[act.file] !== undefined) { open(X, c, act.file); mark(X, c, /hosts:/); } go(X, c, 'code', 'core', act.file, 0.3, 0.8, 'warm');
      const [a, b] = BAD[act.bad](act), d = say(X, a, b, /coffre|clef|absent|limite/.test(act.bad) ? 'left' : 'code');
      if (X.files[f] !== undefined) open(X, d, f);
      if (act.at && act.at.line) mark(X, d, [act.at.line - 1]);
      if (/coffre|clef/.test(act.bad)) d.glow('fi:secrets.yml', 0.1, 0.95);
      d.cue('deny', 0.35); all(X, d);
      const e = say(X, 'Aucune machine n\'a été contactée', act.at && act.at.line ? 'Le message donne le fichier, la ligne et la colonne. L\'erreur est à cet endroit, ou juste avant.' : 'L\'erreur arrive avant la première connexion : rien n\'a bougé.', 'all');
      e.glow('core', 0.1, 0.9);
      return X.done(a, b);
    }
    if (act.mode) return listing(X, act);
    const plays = act.plays, first = plays[0];
    if (!first) { const c = typed(say(X, 'Personne n\'est visé', 'L\'inventaire ne donne aucune machine pour ce play.', 'left')); all(X, c); say(X, 'Rien à faire', 'Ansible passe au play suivant, ou s\'arrête.', 'core'); return X.done('Rien à faire', 'Aucune machine ne correspond.'); }
    const total = plays.reduce((n, p) => n + p.tasks.filter(T => !T.facts).length, 0);
    let room = total > 7 ? 5 : 6;
    plays.forEach((A, k) => {
      const again = A.lot > 0, T = A.tasks.filter(t => !t.facts);
      if (again) { // une vague de plus : on la raconte d'un seul tenant
        const c = say(X, `Vague ${A.lot + 1} : ${A.hosts.join(', ')}`, X.said('v') ? X.said('v')[1] : `La première vague est finie, sans échec. Les mêmes tâches passent maintenant sur ${hs(A.hosts)}.`, A.hosts.length === 1 ? 'vm:' + A.hosts[0] : 'all');
        dark(X, c); open(X, c, act.file); mark(X, c, headLines(X, act.file, A.line, /serial:/));
        T.forEach((t, i) => { const a = 0.1 + 0.8 * i / T.length, b = a + 0.8 / T.length; t.res.forEach(r => { if (AWAY(t.mod)) visit(X, c, r.h, t.mod, a, b); }); });
        A.hosts.forEach(h => lamp(X, c, h, T.some(t => t.res.some(r => r.h === h && r.st === 'changed')) ? 'changed' : 'ok', 0.85));
        if (T.length) { settle(X, c, { ...X.state, m: T[T.length - 1].after }); X.state = { ...X.state, m: T[T.length - 1].after }; }
        print(X, c, 2 + T.reduce((n, t) => n + (t.n || 3), 0));
        return;
      }
      reading(X, act, A, k);
      if (!T.length) {
        const off = (act.map.find(p => p.line === A.line) || { tasks: [] }).tasks.filter(t => !t.on), c = say(X, 'Aucune tâche retenue', act.opts.tags ? `Aucune tâche ne porte l'étiquette ${list(act.opts.tags)}. Ansible ne le signale pas comme une erreur.` : 'Toutes les tâches ont été laissées de côté.', 'code'); mark(X, c, off.map(t => t.line - 1)); return;
      }
      const left = (act.map.find(p => p.line === A.line) || { tasks: [] }).tasks.filter(t => !t.on);
      if (left.length && (act.opts.tags || act.opts.skip)) { const c = say(X, 'Le tri par étiquettes', `${act.opts.tags ? `\`--tags\` ne garde que ${list(act.opts.tags)}` : `\`--skip-tags\` écarte ${list(act.opts.skip)}`} : ${nb(left.length, 'tâche écartée', 'tâches écartées')}, ${nb(T.length, 'tâche jouée', 'tâches jouées')}.`, 'code'); mark(X, c, X.files[act.file].split('\n').map((l, i) => (/^\s+tags:/.test(l) ? i : -1)).filter(i => i >= 0)); }
      if (A.free) return freely(X, act, A);
      const G = pack(T, Math.max(2, room - (plays.length > 2 ? 2 : 0)));
      G.forEach(([t, ...more]) => {
        if (t.mod === 'include_tasks') {
          const s = X.said('t:' + t.name), c = say(X, s ? s[0] : cut(t.name, 60), s ? s[1] : `Le fichier de tâches est lu maintenant, une fois par élément : ${list(t.inc.filter(Boolean), 5)}. Chaque passage a sa propre valeur.`, 'left'); dark(X, c); open(X, c, act.file); mark(X, c, block(X.files[act.file], t.line)); print(X, c, 2 + t.inc.length); return;
        }
        task(X, act, A, t, more);
      });
      room = 4;
    });
    if (act.bad === 'handler') {
      const c = say(X, 'Un handler qui n\'existe pas', `La tâche prévient ${q(act.missing)}, mais aucun handler ne porte ce nom. Il doit être écrit à l'identique.`, 'code');
      dark(X, c); mark(X, c, /notify:|handlers:|^ {4}- name: Rech/); c.cue('deny', 0.3); all(X, c);
      return X.done('Handler introuvable', 'La tâche avait déjà modifié le fichier. Au prochain passage elle sera `ok`, et le rechargement n\'aura jamais lieu.');
    }
    ending(X, act);
  };
  // Stratégie free : chaque machine déroule sa liste sans attendre les autres
  function freely(X, act, A) {
    const slow = A.tasks.find(T => T.res[0].secs), H = A.hosts, last = slow ? slow.res[0].h : H[H.length - 1], quick = H.filter(h => h !== last), of = h => A.tasks.filter(T => T.res[0].h === h);
    const c = say(X, 'Personne n\'attend personne', slow ? `${hs(quick)} enchaîne ses ${of(quick[0] || last).length} tâches, pendant que ${name(last)} en est encore à la première.` : 'Chaque machine déroule la liste à sa vitesse.', 'all');
    dark(X, c); open(X, c, act.file); mark(X, c, /strategy:/);
    quick.forEach(h => { visit(X, c, h, of(h)[0].mod, 0.05, 0.42); lamp(X, c, h, of(h)[of(h).length - 1].res[0].st, 0.6); });
    if (slow) visit(X, c, last, slow.mod, 0.05, 1);
    print(X, c, quick.length * 6);
    const d = say(X, `${last} finit à son tour`, 'Pas de point de rendez-vous entre les tâches. L\'ensemble va plus vite, mais l\'affichage se mélange.', 'vm:' + last);
    lamp(X, d, last, of(last)[of(last).length - 1].res[0].st, 0.3); d.glow('vm:' + last, 0.1, 0.9);
    const m = A.tasks[A.tasks.length - 1].after; settle(X, d, { ...X.state, m }); X.state = { ...X.state, m };
  }
  function listing(X, act) {
    const M = act.map, T = M.flatMap(p => p.tasks), t = X.said('p');
    const c = typed(say(X, 'Ansible lit le playbook', act.mode === 'syntax' ? 'Il charge le YAML, les clés et les modules cités. Aucune machine n\'est contactée.' : 'Il charge tout, comme pour l\'exécuter, mais ne contacte aucune machine.', 'code'));
    open(X, c, act.file); mark(X, c, act.mode === 'tags' ? /tags:/ : act.mode === 'hosts' ? /hosts:/ : /^\s*- (name|hosts|ansible|import|include|role)/); go(X, c, 'code', 'core', act.file, 0.4, 0.85, 'warm');
    if (act.mode === 'syntax') { const d = say(X, t ? t[0] : 'La structure est bonne', t ? t[1] : 'Seul le nom du playbook s\'affiche : c\'est la réponse quand il n\'y a pas d\'erreur. Une variable oubliée, elle, passerait inaperçue.', 'core'); d.cue('ready', 0.4); all(X, d); return X.done('Syntaxe valide', 'Cela ne dit pas que le résultat sera le bon : seule une exécution le montre.'); }
    const on = T.filter(x => x.on), rows = act.mode === 'hosts' ? M.flatMap(p => [{ t: `play « ${p.name} »`, tone: 'key' }, ...p.hosts.map(h => ({ t: '  ' + h }))]) : act.mode === 'tags' ? T.map(x => ({ t: `${x.tags.join(', ') || 'sans étiquette'} : ${x.name}` })) : on.map((x, i) => ({ t: `${i + 1}. ${x.name}` }));
    const inc = on.find(x => x.mod === 'include_tasks'), d = say(X, t ? t[0] : act.mode === 'hosts' ? 'Qui serait visé' : act.mode === 'tags' ? 'Les étiquettes disponibles' : 'Ce qui serait joué', t ? t[1] : act.mode === 'hosts' ? `${nb(M.reduce((n, p) => n + p.hosts.length, 0), 'machine')}, d'après l'inventaire et \`--limit\`.` : act.mode === 'tags' ? 'Chaque tâche peut en porter plusieurs. `--tags` et `--skip-tags` s\'en servent pour trier.' : inc ? `Les tâches importées sont déjà là. ${q(cut(inc.name, 46))} reste une seule ligne : son contenu ne sera connu qu'à l'exécution.` : `${nb(on.length, 'tâche')}, dans l'ordre. Le nom du rôle précède celui de la tâche.`.replace(on.some(x => / : /.test(x.name)) ? '' : / Le nom.*/, ''), 'board');
    board(X, d, act.mode === 'hosts' ? 'les machines' : act.mode === 'tags' ? 'étiquettes : tâches' : 'les tâches, dans l\'ordre', rows); all(X, d);
    if (act.mode === 'hosts') M.forEach(p => p.hosts.forEach(h => d.glow('vm:' + h, 0.3, 0.95)));
    X.done(act.mode === 'hosts' ? nb([...new Set(M.flatMap(p => p.hosts))].length, 'machine') : act.mode === 'tags' ? nb([...new Set(T.flatMap(x => x.tags))].length, 'étiquette') : nb(on.length, 'tâche'), 'Une simple lecture : rien n\'a été exécuté.');
  }

  // --- Une commande ad hoc : un module, une fois ---
  const invFile = X => (X.files['hotes.yml'] && !/inventaire/.test(Sim.config(X.state).inventory || '') ? 'hotes.yml' : X.files['inventaire.ini'] ? 'inventaire.ini' : null);
  function lookup(X, c, act, file) { // l'inventaire ouvert, sur les lignes qui répondent au motif
    if (!file || X.files[file] === undefined) return;
    open(X, c, file);
    const w = act.pat.split(/[:,&!*]+/).filter(Boolean), L = X.files[file].split('\n'), rows = L.map((l, i) => { const t = l.trim(); return w.some(x => t === `[${x}]` || t === `[${x}:children]` || t === x + ':') || act.hosts.some(h => t === h || t.startsWith(h + ' ') || t === h + ':') ? i : -1; }).filter(i => i >= 0);
    if (rows.length) mark(X, c, rows); else mark(X, c, /^\[|^\s*\w+:$/);
  }
  PLAY.adhoc = (X, act) => {
    const H = act.hosts, local = H.length === 1 && H[0] === POSTE, inv = /-i hotes\.yml/.test(X.ctx.cmd) ? 'hotes.yml' : invFile(X), calc = act.mod === 'debug', a0 = act.res[0] || {}, t = X.said('a');
    const op = /[:&!*]/.test(act.pat), c = typed(say(X, t ? t[0] : !act.none && !H.length ? 'Un inventaire vide' : act.none ? 'Un nom inconnu' : local ? 'Sur ton poste' : 'Qui est visé ?', t ? t[1] : !act.none && !H.length ? `Ansible ne sait pas quel inventaire lire : ${q(act.pat)} ne désigne personne.` : act.none ? `${q(act.pat)} n'est ni une machine, ni un groupe de l'inventaire. Ansible prévient, et ne contacte personne.` : local ? '`localhost` désigne ton poste. Ansible y travaille directement, sans SSH.' : op ? `${q(act.pat)} : ${/&/.test(act.pat) ? '`&` ne garde que les machines présentes des deux côtés' : /!/.test(act.pat) ? '`!` retire un groupe de la sélection' : /\*/.test(act.pat) ? '`*` remplace n\'importe quelle suite de lettres' : 'plusieurs noms réunis'}. Il reste ${H.length ? hs(H) : 'personne'}.` : `${q(act.pat)} ${act.I.groups[act.pat] ? act.pat === 'all' ? 'désigne tout l\'inventaire' : 'est un groupe de l\'inventaire' : 'est une machine de l\'inventaire'} : ${hs(H)}.`, 'left'));
    lookup(X, c, act, inv); H.forEach(h => { if (X.state.m[h]) c.glow('vm:' + h, 0.4, 1); });
    if (act.none) { c.cue('deny', 0.5); all(X, c); const d = say(X, 'Personne à contacter', `Pour gérer cette machine, il faut d'abord l'écrire dans ${q(inv || 'l\'inventaire')}.`, 'left'); d.glow('fi:' + inv, 0.1, 0.9); return X.done('Aucune machine', 'Ansible ne parle qu\'aux machines de son inventaire.'); }
    if (act.list) { go(X, c, 'code', 'core', 'l\'inventaire', 0.3, 0.7, 'warm'); const d = say(X, H.length ? `${nb(H.length, 'machine')} retenue${H.length > 1 ? 's' : ''}` : 'Personne', H.length ? '`--list-hosts` montre la sélection sans rien exécuter. À faire avant une commande risquée.' : 'Les trois machines existent toujours, mais Ansible ne les connaît plus. `-i inventaire.ini` suffirait.', 'all'); H.forEach((h, i) => d.glow('vm:' + h, 0.1 + i * 0.08, 0.95)); all(X, d); return X.done(H.length ? nb(H.length, 'machine') : 'Aucune machine', 'Une simple lecture de l\'inventaire : personne n\'a été contacté.'); }
    if (calc) return debug(X, act);
    const T = { mod: act.mod, name: act.mod, res: act.res.map(r => ({ h: r.h, st: r.st, items: [{ ...r, at: r.h, args: r.args || {}, data: r.data }], touch: r.touch || [], secs: 0 })) }, u = X.said('p');
    const V = { ping: 'pong', command: 'une commande', shell: 'une commande', copy: 'un fichier', file: 'un état', lineinfile: 'une ligne', stat: 'une question', setup: 'les faits', wait_for: 'une attente', user: 'un compte', apt: 'un paquet' };
    X.next = act.S.m;
    if (act.bad === 'module') { const d = say(X, 'Ce module n\'existe pas', `Aucun module ne s'appelle ${q(act.mod)}. \`ansible-doc -l\` donne la liste de ceux qui sont installés.`, 'core'); d.cue('deny', 0.4); H.forEach(h => lamp(X, d, h, 'failed', 0.6)); all(X, d); return X.done('Module inconnu', 'Rien n\'est parti vers les machines.'); }
    let text = dot(up(tell(X, T, act.check))), pipe = /^(command)$/.test(act.mod) && /\|/.test(act.args);
    if (pipe) text = '`command` n\'ouvre pas de shell : le `|` et la suite sont passés à `echo` comme de simples mots, et il les répète.';
    if (act.become && !pipe) text += ' `become` lui donne les droits de `root`.';
    const d = say(X, u ? u[0] : local ? `Le module ${q(act.mod)}` : `Un module part vers ${H.length > 1 ? 'chaque machine' : q(H[0])}`, u ? u[1] : text, H.length === 1 ? 'vm:' + H[0] : 'all');
    act.res.forEach((r, i) => {
      if (r.st === 'unreachable') { lost(X, d, r.h, 0.45); lamp(X, d, r.h, r.st, 0.5); return; }
      visit(X, d, r.h, act.mod, 0.06 + i * 0.05, 0.88); lamp(X, d, r.h, r.st, 0.72); (r.touch || []).forEach(p => d.glow(`on:${r.h}:${p}`, 0.5, 1));
      const p = r.args && r.args.path; if (act.mod === 'stat' && p) d.set(`look:on:${r.h}:${p}`, 0, 1, 0.4, 0.5).set(`look:on:${r.h}:${p}`, 1, 0, 0.9, 1);
    });
    settle(X, d, act.S, 0.42, 0.75);
    const last = X.said('n') || (act.res.some(r => r.st === 'unreachable') ? ['Injoignable n\'est pas en échec', 'La connexion n\'a pas abouti : le module n\'a jamais été lancé. Vérifie le nom, l\'adresse et l\'accès SSH.'] : act.code ? ['Un échec', `Le code de retour vaut ${act.code}. Le message vient du module, qui a bien tourné sur la machine.`] : act.res.some(r => r.st === 'changed') ? RAW.test(act.mod) ? ['Toujours `changed`', 'Ansible ne sait pas ce que fait une commande. Dans le doute, il répond `changed`, même si rien n\'a bougé.'] : ['Modifié, puis oublié', 'Le module a agi, puis il s\'est effacé : aucun agent ne reste sur la machine.'] : act.res[0] && act.res[0].data && act.res[0].data.$why ? ['Déjà fait', 'La condition est remplie : la commande n\'est pas relancée.'] : ['Rien n\'a été modifié', act.mod === 'ping' || act.mod === 'stat' || act.mod === 'setup' ? 'Ce module lit, il n\'écrit pas. La réponse est `"changed": false`.' : 'La machine était déjà dans l\'état demandé : `"changed": false`.']);
    const e = say(X, last[0], last[1], 'mid');
    H.slice(0, 3).forEach((h, i) => { if (X.state.m[h]) go(X, e, 'vm:' + h, 'core', { ok: 'ok', changed: 'changed', failed: 'échec' }[(act.res[i] || a0).st] || V[act.mod] || 'réponse', 0.05 + i * 0.08, 0.5 + i * 0.08, (act.res[i] || a0).st === 'failed' ? 'bad' : (act.res[i] || a0).st === 'changed' ? 'warm' : 'ok'); });
    all(X, e, 0.35, 0.95); X.cuts.splice(0).forEach(h => e.set('cut:' + h, 1, 0, 0.8, 1));
    X.done(last[0], last[1]);
  };
  const RAW = /^(command|shell)$/;
  // Un calcul : debug n'a pas besoin de la machine
  function debug(X, act) {
    const e = (/^msg=(.*)$/s.exec(act.args) || [])[1], v = act.res.map(r => r.data && (r.data.msg !== undefined ? r.data.msg : Object.values(r.data)[0])), bad = act.res.find(r => r.undef), k = act.looks && act.looks[0], t = X.said('p');
    const kind = z => (Array.isArray(z) ? 'une liste' : typeof z === 'number' ? 'un nombre' : z === '' ? 'un texte vide' : 'un texte');
    const c = say(X, t ? t[0] : bad ? 'Une valeur manque' : 'Le calcul', t ? t[1] : bad ? dot(up(deed(X, { mod: 'debug' }, bad, bad.h))) : k ? k.p === 'env' ? `Le lookup lit la variable d'environnement ${q(k.arg)} de ton poste${v[0] === '' ? '. Elle n\'existe pas : il rend un texte vide' : ''}.` : `Le lookup lance ${q(k.arg)} sur ton poste, et garde la réponse.` : e ? `Jinja2 évalue ce qui est entre \`{{ }}\`. Le résultat est ${kind(v[0])}.` : `${up(q(act.args.replace(/^var=/, '')))} a une valeur pour chaque machine : l'inventaire et ses dossiers la donnent.`, 'board');
    board(X, c, 'debug', bad ? [{ t: cut(e || act.args, 46) }, { t: bad.undef, tone: 'bad' }] : e ? [{ t: e }, { t: '→ ' + show(v[0]), tone: 'key' }] : act.res.map((r, i) => ({ t: `${r.h} : ${show(v[i])}`, tone: 'key' })));
    if (bad) c.cue('deny', 0.5);
    const d = say(X, 'La réponse', '`debug` ne se connecte à aucune machine : le calcul se fait sur ton poste.', 'cli'); go(X, d, 'core', 'cli', bad ? 'erreur' : show(v[0]) || 'vide', 0.05, 0.55, bad ? 'bad' : 'ok'); all(X, d);
    X.done(bad ? 'Une valeur manque' : v.length > 1 ? 'Une valeur par machine' : cut(show(v[0]) || 'Un texte vide', 40), t ? t[1] : c.text);
  }

  PLAY.inv = (X, act) => {
    const f = act.I.file, I = act.I, G = Object.keys(I.groups).filter(g => g !== 'all' && g !== 'ungrouped'), t = X.said('p');
    if (act.host) {
      const c = typed(say(X, 'Que sait-il de cette machine ?', `Ansible rassemble tout ce qui concerne ${q(act.host)} : ses groupes, puis ses propres réglages.`, 'left')); open(X, c, f); mark(X, c, new RegExp(`^\\s*${act.host}\\b|vars|=`)); c.glow('vm:' + act.host, 0.3, 1); act.layers.forEach(l => { if (l.file && l.file !== f) c.glow('fi:' + l.file, 0.3, 0.95); });
      const K = Object.keys(act.v), d = say(X, t ? t[0] : K.length ? 'Tout est fusionné' : 'Aucune variable', t ? t[1] : K.length ? `${nb(K.length, 'variable')}. Quand deux sources donnent le même nom, la plus précise l'emporte : la machine bat le groupe.` : 'Ni son groupe, ni elle-même n\'ont de réglage.', 'board');
      board(X, d, `les variables de ${act.host}`, K.length ? K.flatMap(k => act.layers.filter(l => k in l.vars).reverse().map((l, i) => ({ t: `${k} = ${show(l.vars[k])}  (${l.from})`, tone: i ? 'dim' : 'key', off: !!i }))) : [{ t: 'rien', tone: 'dim' }]); all(X, d);
      return X.done(K.length ? nb(K.length, 'variable') : 'Aucune variable', 'C\'est exactement ce que verra un playbook sur cette machine.');
    }
    const c = typed(say(X, 'Ansible lit l\'inventaire', `${nb(Object.keys(I.hosts).length, 'machine')}, ${nb(G.length, 'groupe')} : ${list(G)}. Le groupe \`all\` existe toujours, et contient tout.`, 'left')); open(X, c, f); mark(X, c, I.yaml ? /^\s*(all|web|db|production|children|hosts):/ : /^\[/); go(X, c, 'code', 'core', f, 0.35, 0.8, 'warm');
    const kid = G.find(g => I.groups[g].kids.length), d = say(X, t ? t[0] : 'Un arbre de groupes', t ? t[1] : act.vars ? 'Avec `--vars`, chaque machine montre aussi ses variables, une fois fusionnées.' : kid ? `${q(kid)} contient d'autres groupes : viser ${q(kid)}, c'est viser ${list(I.groups[kid].kids)}.` : 'Chaque machine est rangée sous son groupe.', 'all'); Object.keys(I.hosts).forEach((h, i) => { if (X.state.m[h]) d.glow('vm:' + h, 0.1 + i * 0.08, 0.95); }); all(X, d);
    X.done('L\'inventaire, vu par Ansible', 'Personne n\'a été contacté : il a seulement lu le fichier.');
  };

  PLAY.vault = (X, act) => {
    const c = typed(say(X, 'Le mot de passe', `Ansible lit la clé dans ${q(act.key)}. Ce fichier ne se commite jamais.`, 'left')); c.glow('fi:' + act.key, 0.1, 0.9); go(X, c, 'fi:' + act.key, 'core', 'la clé', 0.3, 0.8, 'warm');
    const B = { clef: ['La clé n\'ouvre pas', `${q(act.f)} a été chiffré avec un autre mot de passe. Sans lui, personne ne peut le relire.`], clair: ['Rien à déchiffrer', `${q(act.f)} est déjà en clair.`], deja: ['Déjà chiffré', `${q(act.f)} commence par \`$ANSIBLE_VAULT\` : Ansible refuse de chiffrer deux fois.`] }[act.bad];
    if (B) { const d = say(X, B[0], B[1], 'left'); open(X, d, act.f); d.cue('deny', 0.4).glow('fi:' + act.f, 0.1, 0.9); all(X, d); return X.done(B[0], 'Le fichier n\'a pas été modifié.'); }
    if (act.verb === 'view') { const d = say(X, 'Ouvert pour lecture', 'Le texte en clair s\'affiche, mais n\'est jamais écrit sur le disque : le fichier reste chiffré.', 'board'); board(X, d, `${act.f}, déchiffré`, Sim.lines(act.clear).filter(l => l !== '---').map(t => ({ t }))); d.glow('fi:' + act.f, 0.1, 0.9); all(X, d); return X.done('Relu, toujours chiffré', 'Le fichier du projet n\'a pas changé.'); }
    const on = act.verb === 'encrypt', d = say(X, on ? 'Le fichier est chiffré sur place' : 'Le fichier redevient lisible', on ? 'AES-256 transforme le texte en chiffres. Le même fichier, au même endroit, mais illisible sans la clé.' : 'Le texte en clair remplace les chiffres sur le disque. C\'est le moment où un secret peut finir dans Git.', 'code');
    open(X, d, act.f, X.files[act.f], 0, 0.1); edit(X, d, act.f, act.S.files[act.f], 0.35, 0.6); settle(X, d, act.S, 0.35, 0.6); d.cue(on ? 'plug' : 'wall', 0.6); all(X, d);
    X.done(on ? 'Le secret est à l\'abri' : 'Le secret est en clair', on ? 'Ce fichier peut aller dans Git. La clé, jamais.' : 'À rechiffrer avant tout commit.');
  };
  PLAY.config = (X, act) => {
    const c = typed(say(X, 'D\'où viennent les réglages ?', act.on ? 'Ansible trouve `ansible.cfg` dans le dossier courant. Il le lit, puis regarde les variables d\'environnement.' : 'Pas d\'`ansible.cfg` ici. Il ne reste que les valeurs par défaut et les variables d\'environnement.', 'left')); if (act.on) { open(X, c, 'ansible.cfg'); mark(X, c, /=/); go(X, c, 'code', 'core', 'ansible.cfg', 0.4, 0.85, 'warm'); }
    const L = act.L.filter(l => l.from === 'fichier' || l.n === 'DEFAULT_FORKS'), f = act.L.find(l => l.n === 'DEFAULT_FORKS'), t = X.said('p'), d = say(X, t ? t[0] : 'Seulement ce qui diffère', t ? t[1] : f && f.from === 'env' ? '`ANSIBLE_FORKS` est plus forte que le fichier. Elle ne vaut que pour cette commande.' : act.on ? '`--only-changed` tait les valeurs par défaut. Entre parenthèses, la source de chaque réglage.' : 'Sans le fichier, plus d\'inventaire par défaut : il faudrait le donner avec `-i`.', 'board');
    board(X, d, 'les réglages modifiés', L.length ? L.map(l => ({ t: `${l.n} = ${cut(l.v.replace(Sim.DIR + '/', ''), 26)}${l.from === 'env' ? '  (env)' : ''}`, tone: l.from === 'env' ? 'key' : '' })) : [{ t: 'aucun, hors environnement', tone: 'dim' }]); all(X, d);
    X.done(f ? `forks = ${f.v}` : 'La configuration', act.on ? 'Le fichier du projet voyage avec le code : toute l\'équipe a les mêmes réglages.' : 'Ansible ne sait plus quel inventaire lire.');
  };
  PLAY.galaxy = (X, act) => {
    if (act.verb === 'list') { const c = typed(say(X, 'Le dossier des collections', 'Ansible regarde ce qui est installé pour ton compte, dans `~/.ansible/collections`.', 'core')); act.N.forEach(n => c.glow('co:' + n, 0.2, 0.95)); const d = say(X, nb(act.N.length, 'collection'), `${list(act.N)}, avec sa version. \`ansible.builtin\` n'apparaît pas : il est livré avec Ansible.`, 'core'); act.N.forEach(n => d.glow('co:' + n, 0.1, 0.95)); all(X, d); return X.done('Ce qui est installé', 'Une version figée dans `requirements.yml` évite les surprises.'); }
    const c = typed(say(X, 'De quoi a-t-on besoin ?', `${q('requirements.yml')} demande ${list(act.N)}.`, 'left')); open(X, c, 'requirements.yml'); mark(X, c, /name:/); go(X, c, 'code', 'core', act.N[0], 0.35, 0.8, 'warm');
    const d = say(X, 'Téléchargée depuis Galaxy', 'Galaxy est le catalogue public. La collection est vérifiée, puis rangée sur ton poste.', [[17, 2.4, 0.5], 640]); act.N.forEach(n => { d.set('co:' + n, 0, 1, 0.1, 0.2).set('get:co:' + n, 0, 1, 0.25, 0.85); X.cur.set('co:' + n, W.facts(act.S).get('co:' + n)); }); d.cue('send', 0.25).cue('plug', 0.85).glow('reg', 0, 0.4); print(X, d, X.left - 2);
    const e = say(X, 'De nouveaux modules', 'Ils s\'appellent `ansible.posix.…`. Les machines gérées, elles, n\'ont rien reçu.', 'core'); act.N.forEach(n => e.glow('co:' + n, 0.1, 0.95)); settle(X, e, act.S); all(X, e); X.done('Collection installée', 'Sur ton poste seulement : c\'est lui qui envoie les modules.');
  };
  PLAY.doc = (X, act) => {
    const c = typed(say(X, act.list ? 'Quels modules sont là ?' : 'La documentation, sans Internet', act.list ? 'Ansible parcourt les modules installés sur ton poste, un par ligne.' : `La page de ${q(act.what)} est livrée avec le module. Elle décrit chaque paramètre et donne des exemples.`, 'core')); go(X, c, 'cli', 'core', act.list ? 'la liste' : cut(act.what, 34), 0.05, 0.5, 'warm'); c.glow('core', 0.4, 1);
    const d = say(X, act.list ? 'Une ligne par module' : 'Description, options, exemples', act.list ? 'Son nom, puis une phrase. La liste s\'allonge avec chaque collection installée.' : 'Les options obligatoires sont marquées `=`, les autres `-`. Les exemples sont tout en bas.', 'cli'); go(X, d, 'core', 'cli', 'texte', 0.05, 0.6); all(X, d); X.done(act.list ? 'La liste des modules' : 'La fiche du module', 'Aucune machine n\'a été contactée.');
  };
  PLAY.version = X => {
    const c = typed(say(X, 'Quelle version, quelle configuration ?', 'Ansible répond lui-même. Il dit aussi quel `ansible.cfg` il utilise et quel Python le fait tourner.', 'core')); go(X, c, 'cli', 'core', 'version', 0.05, 0.45, 'warm'); c.glow('core', 0.4, 1);
    const d = say(X, 'Installé à un seul endroit', 'Ansible n\'est que sur ton poste. Les machines gérées n\'ont besoin que de SSH et de Python.', 'all'); d.glow('core', 0.1, 0.9); all(X, d); X.done('Ansible est prêt', 'Un seul programme à installer, et sur un seul poste.');
  };

  // --- Les commandes ordinaires ---
  PLAY.ssh = (X, act) => {
    const c = typed(say(X, act.bad ? 'Une adresse inconnue' : `Directement sur ${act.to}`, act.bad ? `${q(act.to)} n'existe pas sur le réseau.` : `Ici, pas d'Ansible : tu ouvres une session SSH sur ${q(act.to)} et tu y lances ${q(cut(act.cmd, 44))}.`, act.bad ? 'cli' : 'all')); if (!act.bad) go(X, c, 'cli', 'vm:' + act.to, 'ssh', 0.15, 0.7, 'warm'); else c.cue('deny', 0.5);
    if (act.bad) { const d = say(X, 'Connexion impossible', 'Le nom ne correspond à aucune adresse.', 'cli'); all(X, d); return X.done('Connexion impossible', 'Le nom ne correspond à aucune adresse.'); }
    const cat = act.tool === 'cat', rm = /^rm/.test(act.tool), t = X.said('p'), d = say(X, t ? t[0] : act.code ? 'La commande échoue là-bas' : cat ? 'Le fichier est bien là-bas' : rm ? 'Supprimé dans le dos d\'Ansible' : 'La réponse', t ? t[1] : act.code ? 'La connexion marche, mais ce fichier n\'existe pas sur cette machine.' : cat ? `${q(act.p)} est sur ${q(act.to)}, pas dans ton projet.` : rm ? `${q(act.p)} disparaît de ${q(act.to)}. Ansible ne surveille rien : il ne le verra qu'au prochain passage.` : 'La machine a répondu.', 'vm:' + act.to);
    settle(X, d, act.S); if (cat) { d.set(`look:on:${act.to}:${act.p}`, 0, 1, 0.1, 0.25).set(`look:on:${act.to}:${act.p}`, 1, 0, 0.9, 1); go(X, d, 'vm:' + act.to, 'cli', cut(act.out.split('\n')[0] || '…', 34), 0.35, 0.9, act.code ? 'bad' : 'ok'); } if (act.code) d.cue('deny', 0.4); all(X, d);
    X.done(d.title, cat && !act.code ? t ? t[1] : 'Lu directement sur la machine, sans passer par Ansible.' : rm && !act.code ? 'Un écart à corriger : rejoue le playbook.' : d.text);
  };
  PLAY.cat = (X, act) => {
    const far = act.p[0] === '/', T = TOURS[X.key];
    if (act.bad) { const c = typed(say(X, 'Ce fichier n\'existe pas', `${q(act.p)} n'est plus là.`, far ? 'all' : 'left')); c.cue('deny', 0.4); all(X, c); say(X, 'Rien à lire', 'Rejoue le playbook pour le retrouver, si c\'est lui qui l\'écrit.', 'cli'); return X.done('Fichier absent', `${q(act.p)} n'existe pas.`); }
    if (T && !X.ctx.free) return tour(X, T, act);
    const c = typed(say(X, `Le contenu de ${act.p.split('/').pop()}`, far ? `${q(act.p)}, tel qu'il est sur ${name(act.h)}.` : `${q(act.p)}, dans ton projet.`, far ? 'vm:' + act.h : 'code'));
    if (far) c.glow(`on:${act.h}:${act.p}`, 0.1, 0.95).set(`look:on:${act.h}:${act.p}`, 0, 1, 0.1, 0.25).set(`look:on:${act.h}:${act.p}`, 1, 0, 0.9, 1); else open(X, c, act.p);
    const t = X.said('p'), d = say(X, t ? t[0] : 'Affiché', t ? t[1] : far ? 'Un fichier ordinaire : rien n\'indique qu\'Ansible est passé, sauf un éventuel commentaire.' : 'Un simple texte, lu tel quel.', 'cli'); go(X, d, far ? `on:${act.h}:${act.p}` : 'code', 'cli', cut(act.c.split('\n').find(l => l.trim() && l !== '---') || 'vide', 30), 0.05, 0.6); all(X, d); X.done(t ? t[0] : act.p, t ? t[1] : 'Lire un fichier ne change rien.');
  };
  PLAY.edit = (X, act) => {
    const far = act.p[0] === '/';
    if (act.bad) { const c = typed(say(X, 'Ce fichier n\'existe pas', `${q(act.p)} est introuvable.`, 'left')); all(X, c); say(X, 'Rien n\'est modifié', '`sed -i` ne crée pas de fichier.', 'cli'); return X.done('Fichier absent', 'Rien n\'a été modifié.'); }
    const role = /inventaire|hotes/.test(act.p) ? 'L\'inventaire change. Ansible le relit à chaque commande : pas de service à redémarrer.' : /defaults/.test(act.p) ? 'La valeur par défaut du rôle change. Elle ne sert que si personne d\'autre ne la donne.' : /j2$/.test(act.p) ? 'Le modèle change.' : 'Le code du projet change. Les machines, elles, ne bougent pas : il faut rejouer le playbook.';
    const c = typed(say(X, act.same ? 'Rien à remplacer' : `${act.p.split('/').pop()} est modifié`, act.same ? 'Le motif ne correspond à aucune ligne.' : far ? `Quelqu'un retouche ${q(act.p)} à la main, sans passer par Ansible.` : role, far ? 'vm:' + act.h : 'code'));
    if (far) c.glow(`on:${act.h}:${act.p}`, 0.1, 0.95); else { open(X, c, act.p, X.files[act.p], 0, 0.1); edit(X, c, act.p, act.now, 0.35, 0.6); }
    settle(X, c, act.S, 0.35, 0.65);
    const d = say(X, far ? 'Un écart s\'est créé' : 'Et maintenant ?', far ? 'La machine ne correspond plus au playbook. Personne ne le sait encore.' : 'Rejoue pour voir l\'effet, ou commence par `--check`.', far ? 'mid' : 'left'); d.glow(far ? `on:${act.h}:${act.p}` : 'fi:' + act.p, 0.1, 0.9); all(X, d); X.done(far ? 'Modifié à la main' : 'Le projet a changé', far ? 'Le prochain passage du playbook remettra les choses en ordre.' : 'Les machines ne le savent pas encore.');
  };
  PLAY.write = (X, act) => {
    const loc = act.p[0] !== '/', c = typed(say(X, act.add ? `Une ligne de plus dans ${act.p}` : `${act.p} est réécrit`, /pass/.test(act.p) ? 'Le mot de passe du fichier n\'est plus celui qui a servi à chiffrer.' : 'Le fichier du projet change. Ansible le relira à la prochaine commande.', loc ? 'left' : 'all')); if (loc && act.S.files[act.p] !== undefined) { if (X.files[act.p] !== undefined) open(X, c, act.p, X.files[act.p], 0, 0.1); edit(X, c, act.p, act.S.files[act.p], 0.35, 0.6); } settle(X, c, act.S);
    const d = say(X, 'Rien d\'autre ne bouge', 'Les machines n\'ont pas été contactées.', 'mid'); d.glow('core', 0.1, 0.8); all(X, d); X.done('Fichier modifié', c.text);
  };
  PLAY.rm = (X, act) => {
    const far = act.p[0] === '/', id = far ? `on:${act.h}:${act.p}` : 'fi:' + act.p;
    if (act.bad) { const c = typed(say(X, 'Déjà absent', `${q(act.p)} n'existe pas.`, 'left')); all(X, c); say(X, 'Rien n\'est supprimé', '`rm` le signale par une erreur.', 'cli'); return X.done('Déjà absent', 'Rien n\'a été supprimé.'); }
    const what = /host_vars/.test(act.p) ? 'L\'exception de cette machine s\'en va : il lui reste les réglages de son groupe.' : /group_vars/.test(act.p) ? 'Les réglages du groupe s\'en vont. Plus rien ne donne leurs valeurs.' : /cfg/.test(act.p) ? 'Ansible perd les réglages du projet, dont le chemin de l\'inventaire.' : /meta/.test(act.p) ? 'Le rôle `web` ne dépend plus de personne.' : /roles/.test(act.p) ? 'Un rôle entier quitte le projet.' : far ? 'Quelqu\'un le supprime à la main, sans passer par Ansible.' : 'Le playbook en a pourtant besoin.';
    const c = typed(say(X, `${act.p.split('/').slice(-2).join('/')} disparaît`, what, far ? 'vm:' + act.h : 'left')); if (!far && X.F.panels[X.pn].file === act.p || !far && act.dir && X.F.panels[X.pn].file.startsWith(act.p)) open(X, c, X.files['site.yml'] ? 'site.yml' : Object.keys(act.S.files)[0]); c.glow(id, 0.05, 0.5); settle(X, c, act.S, 0.4, 0.8);
    const d = say(X, 'Ansible n\'est pas prévenu', far ? 'Il ne surveille pas les machines en continu. Il constatera l\'absence au prochain passage.' : 'Il ne lira les fichiers qu\'à la prochaine commande.', 'mid'); d.glow('core', 0.1, 0.8); all(X, d); X.done('Supprimé', what);
  };
  PLAY.touch = (X, act) => { const c = typed(say(X, 'Un fichier vide', `${q(act.p)} est créé.`, 'all')); settle(X, c, act.S); say(X, 'C\'est tout', 'Rien d\'autre ne change.', 'cli'); X.done('Fichier créé', `${q(act.p)} est vide.`); };
  PLAY.tree = (X, act) => {
    const T = TOURS[X.key]; if (T && !X.ctx.free) return tour(X, T, act);
    const c = typed(say(X, 'L\'arborescence', 'Ansible s\'appuie sur les noms des dossiers : chacun a un rôle précis.', 'left')); X.G.fi.forEach((k, i) => c.glow(k, 0.1 + i * 0.05, 0.95)); all(X, c); say(X, 'Des noms convenus', 'Bien rangé, un fichier est trouvé sans qu\'on donne son chemin.', 'left'); X.done('Le projet', 'Les noms des dossiers comptent.');
  };
  PLAY.diff = (X, act) => {
    const c = typed(say(X, 'Deux fichiers côte à côte', `${q(act.a)} et ${q(act.b)} sont comparés ligne à ligne.`, 'left')); c.glow('fi:' + act.a, 0.1, 0.9).glow('fi:' + act.b, 0.2, 0.95); open(X, c, act.b);
    const n = act.d.filter(l => /^[<>]/.test(l)), t = X.said('p'), d = say(X, t ? t[0] : n.length === 1 ? 'Une seule ligne' : nb(n.length, 'ligne'), t ? t[1] : 'Tout le reste est identique.', 'board'); mark(X, d, /strategy|serial/); board(X, d, 'ce qui diffère', n.map(l => ({ t: (l[0] === '>' ? '+' : '-') + l.slice(1), tone: l[0] === '>' ? '+' : '-' }))); all(X, d); X.done(d.title, d.text);
  };
  PLAY.id = (X, act) => {
    const c = typed(say(X, 'Le système répond', `${q('id')} interroge les comptes de ${name(act.h)}, sans passer par Ansible.`, 'vm:' + act.h)); if (act.found) c.glow(`on:${act.h}:us/${act.n}`, 0.3, 1);
    const d = say(X, act.found ? `${act.n} existe` : `${act.n} n'existe pas`, act.found ? 'Son numéro, son groupe principal, puis les groupes dont elle est membre.' : 'Le playbook ne demande pas ce compte : personne ne l\'a créé.', 'cli'); go(X, d, 'vm:' + act.h, 'cli', act.found ? act.n : 'inconnu', 0.05, 0.55, act.found ? 'ok' : 'bad'); all(X, d); X.done(d.title, d.text);
  };
  PLAY.ls = (X, act) => { const c = typed(say(X, 'Ce qu\'il y a là', `Le contenu de ${q(act.p || 'ton projet')}.`, act.p ? 'all' : 'left')); all(X, c); say(X, 'Une simple liste', 'Rien n\'est modifié.', 'cli'); X.done('La liste', 'Rien n\'est modifié.'); };

  // Filtrer une sortie : grep, head, tail, wc
  const filter = (title, text) => (X, act) => { const t = X.said('f'), c = say(X, t ? t[0] : title(act), t ? t[1] : text(act), 'cli'); if (X.F.chapters.length === 1) typed(c); if (act.file && act.file[0] === '/') c.glow(`on:${POSTE}:${act.file}`, 0.1, 0.95); go(X, c, 'core', 'cli', nb((act.kept || [1]).length, 'ligne'), 0.05, 0.5); all(X, c); if (X.F.chapters.length === 1) say(X, 'La réponse', 'Seules ces lignes sont affichées.', 'cli'); if (!X.F.done || t) X.done(c.title, c.text); };
  PLAY.grep = filter(a => (a.kept.length ? 'Les lignes utiles' : 'Aucune ligne'), a => (a.file ? `\`grep\` cherche ${q(cut(a.re, 30))} dans ${q(a.file)}.` : `Sur ${a.from} lignes, \`grep\` en garde ${a.kept.length}.`));
  PLAY.head = filter(() => 'Seulement le début', a => (a.file ? `\`head\` s'arrête après ${nb(a.n, 'ligne')} sur ${a.from}.` : `\`head\` garde les ${a.n} premières lignes.`));
  PLAY.tail = filter(() => 'Seulement la fin', a => `\`tail\` garde les ${a.n} dernières lignes : ici, le bilan.`);
  PLAY.wc = filter(() => 'Compter', () => '`wc -l` compte les lignes reçues, sans les afficher.');
  PLAY.echo = (X, act) => { const c = say(X, 'La réponse', 'Elle s\'affiche dans le terminal.', 'cli'); if (X.F.chapters.length === 1) typed(c); all(X, c); if (act.quiet) X.done(c.title, c.text); };

  // --- Visites guidées : [titre, texte, où, lignes du fichier ouvert ou ce qui s'allume] ---
  const B = (title, ...rows) => (c, X) => board(X, c, title, rows.map(r => (Array.isArray(r) ? { t: r[0], tone: r[1], off: r[2] } : { t: r })));
  const T = (title, cols, ...rows) => (c, X) => board(X, c, title, rows.map(([t, ...cells]) => ({ t, cells })), 0, 0.9, cols);
  const G = (...ids) => c => ids.forEach((id, i) => c.glow(id, 0.05 + i * 0.1, 0.95));
  const M = (h, m, st = 'ok') => (c, X) => { visit(X, c, h, m, 0.05, 0.85); lamp(X, c, h, st, 0.7); };
  const swap = f => (c, X) => edit(X, c, f, X.ctx.after.files[f]);
  const see = (f, re) => (c, X) => { if (X.files[f] === undefined) return; open(X, c, f); mark(X, c, re); };
  const text = title => (c, X) => board(X, c, title, Sim.lines(X.act.c).map(t => ({ t })));
  const P = 'localhost';
  const TOURS = {
    '1:1': [['Un seul poste commande', 'Ansible n\'est installé qu\'ici, sur ton poste. On l\'appelle le nœud de contrôle.', 'core', G('core')], ['Des machines ordinaires', 'En face, trois machines. Il leur faut un accès SSH et Python. Rien d\'autre : pas d\'agent, pas de service en plus.', 'all', G('vm:web1', 'vm:web2', 'vm:db1')], ['La liste des machines', 'Ansible les connaît par un fichier texte, l\'inventaire. Les groupes `web` et `db` permettent de viser plusieurs machines d\'un mot.', 'code', /^\[|^web|^db/]],
    '1:4': [['`SUCCESS`, et rien de changé', 'La connexion marche, Python répond, et `"changed": false` dit que la machine n\'a pas bougé.', 'board', T('ping', ['web1', 'web2', 'db1'], ['ping', 'ok', 'ok', 'ok'])], ['Rien ne reste sur place', 'Le petit programme envoyé a répondu `pong`, puis il a été effacé. Regarde les étagères : elles sont vides.', 'all', G('vm:web1', 'vm:web2', 'vm:db1')]],
    '1:5': [['Dire l\'arrivée, pas le chemin', '« Ce dossier existe » plutôt que « crée ce dossier ». Le module regarde d\'abord, et n\'agit que s\'il manque quelque chose.', 'all', M('web1', 'file')], ['Une commande brute ne regarde pas', '`shell` et `command` s\'exécutent à chaque fois. Un module dédié garde l\'idempotence : à préférer dès qu\'il existe.', 'board', B('rejouer dix fois', ['file : une création, neuf fois rien', 'ok'], ['shell mkdir : neuf erreurs', 'bad'])]],
    '2:1': [['Des groupes entre crochets', '`[web]` ouvre un groupe. Les lignes qui suivent sont ses machines.', 'code', /^\[web\]|^\[db\]|^web\d|^db1/], ['Un groupe de groupes', '`[production:children]` contient `web` et `db`. Le viser, c\'est viser leurs trois machines.', 'code', /production|^web$|^db$/], ['Une valeur pour tout le groupe', '`[web:vars]` donne `http_port` à `web1` et à `web2`, pas à `db1`.', 'code', /vars|http_port/]],
    '2:6': [['Un nom n\'est pas une adresse', '`web1` est une étiquette. Avec `ansible_host`, elle peut désigner n\'importe quelle adresse.', 'board', B('web1 ansible_host=10.0.0.11', ['web1 : le nom que tu écris', 'key'], '10.0.0.11 : l\'adresse jointe en SSH')], ['Une faute de frappe voyage loin', 'Un nom inconnu est cherché sur le réseau comme un nom de machine. L\'erreur parle alors de connexion, pas d\'orthographe.', 'left', /^web\d|^db1/]],
    '3:1': [['Une cible, un module, des arguments', '`ansible web -m copy -a "…"` : à qui, quoi, comment. Une seule action, tout de suite.', 'board', B('ansible <cible> -m <module> -a <arguments>', ['web : le groupe visé', 'key'], ['copy : le module', 'key'], ['content=… dest=… : ses arguments', 'key'])], ['Pour dépanner, pas pour durer', 'Une commande ad hoc ne laisse aucune trace dans ton projet. Ce qui doit être rejoué s\'écrit dans un playbook.', 'all', G('vm:web1', 'vm:web2')]],
    '3:6': [['Toujours `changed`', '`command` et `shell` lancent la commande à chaque fois, et ne savent pas si elle a modifié quelque chose.', 'board', T('rejouer deux fois', ['1er', '2e'], ['command', 'changed', 'changed'], ['copy', 'changed', 'ok'])], ['Avec ou sans shell', '`shell` comprend `|` et `>`. `command` les prend pour de simples mots : moins souple, mais plus sûr.', 'board', B('echo a | wc -w', ['shell : 1', 'ok'], ['command : a | wc -w', 'dim'])]],
    '4:1': [['Un play', 'Un nom, puis `hosts` : sur quelles machines travailler. Ici, le groupe `web`.', 'code', /^- name|^\s+hosts/], ['Des tâches', '`tasks` est une liste jouée dans l\'ordre. Chacune porte un nom et appelle un seul module.', 'code', /tasks:|- name: (Créer|Déposer)|builtin/], ['L\'état voulu', '`state: directory` : ce dossier doit exister. `content` : ce fichier doit contenir exactement ce texte.', 'code', /path|state|mode|content|dest/]],
    '4:3': [['Une colonne par machine', 'Chaque ligne du bilan compte les tâches d\'une machine. `ok` inclut celles qui ont changé quelque chose.', 'board', T('site.yml', ['web1', 'web2'], ['Créer le dossier du site', 'changed', 'changed'], ['Déposer la page d\'accueil', 'changed', 'changed'])], ['Ce qu\'il faut regarder', '`failed=0` et `unreachable=0` : tout est passé. Sinon, Ansible rend un code d\'erreur.', 'board', B('PLAY RECAP', ['ok : la tâche est bonne', 'ok'], ['changed : il a fallu agir', 'changed'], ['failed : la machine s\'est arrêtée là', 'bad'], ['unreachable : jamais jointe', 'bad'])]],
    '4:5': [['Les espaces comptent', 'Deux espaces par niveau. `path` est plus à droite que `file` : il lui appartient. Jamais de tabulation.', 'code', /builtin.file|path|state|mode/], ['Une liste, des tables', '`- ` commence un élément de liste. `clé: valeur` remplit une table. Un playbook n\'est rien d\'autre.', 'code', /^\s*- /]],
    '4:6': [['Des tâches nommées', 'Ce nom s\'affiche à l\'exécution. Sans lui, un échec parle d\'un module, pas de ton intention.', 'code', /- name/], ['Des modules sans ambiguïté', '`ansible.builtin.copy` et non `copy` : une collection tierce peut avoir un module du même nom.', 'code', /builtin/]],
    '5:3': [['Le port change dans le playbook', '`port=8080` devient `port=9090`. C\'est le nouvel état voulu.', 'code', swap('site.yml')], ['Les machines ne le savent pas', '`/tmp/app.conf` contient toujours l\'ancien port. Rien ne se passe tant qu\'on ne rejoue pas.', 'all', G('on:web1:/tmp/app.conf', 'on:web2:/tmp/app.conf')]],
    '5:6': [['Une simulation a ses limites', 'Une tâche qui dépend du résultat d\'une commande ne peut pas être devinée : `--check` la saute.', 'board', B('--check devant…', ['copy, file : il compare, sans écrire', 'ok'], ['command : il saute', 'skipped'], ['la suite, qui en dépend : fausse ou sautée', 'bad'])], ['Un filet, pas une garantie', 'Bon réflexe avant d\'agir, mais seul un essai sur une machine jetable prouve que le playbook fonctionne.', 'all', G('vm:web1', 'vm:web2')]],
    '6:6': [['Du plus large au plus fin', '`copy` et `template` remplacent un fichier entier. `blockinfile` tient un paragraphe. `lineinfile` tient une ligne.', 'board', B('quel module ?', 'un fichier fixe : copy', 'un fichier avec des variables : template', 'un bloc dans un fichier partagé : blockinfile', 'une seule ligne : lineinfile')], ['Le plus précis gagne', 'Changer `mode=` avec `copy` aurait écrasé le `port` réglé par quelqu\'un d\'autre.', 'one', G('on:localhost:/tmp/app.conf')]],
    '7:1': [['Deux variables', '`vars` donne un nom à des valeurs. Elles valent pour tout ce play.', 'code', /vars:|app_name:|app_port:/], ['Des trous dans un texte', '`{{ app_name }}` est remplacé par sa valeur au moment de jouer la tâche. C\'est la syntaxe de Jinja2.', 'code', /msg/]],
    '7:5': [['Une échelle de priorité', 'Quand la même variable est donnée à plusieurs endroits, Ansible garde la plus forte.', 'board', B('du plus fort au plus faible', ['-e, en ligne de commande', 'key'], 'tâche, bloc', 'vars du rôle, vars_files', 'vars du play', 'host_vars : la machine', 'group_vars : le groupe', ['defaults du rôle', 'dim'])], ['La règle à retenir', 'Le plus précis et le plus explicite l\'emporte. Une machine bat son groupe, et `-e` bat tout le monde.', 'code', /app_port/]],
    '7:6': [['Une variable oubliée arrête tout', 'Sans valeur, la tâche échoue. Le filtre `default` donne une valeur de secours.', 'board', B('app_port n\'est donné nulle part', ['{{ app_port }} : erreur', 'bad'], ['{{ app_port | default(80) }} : 80', 'ok'])], ['Des guillemets autour', 'Une valeur qui commence par `{{` doit être entre guillemets. Sinon, le YAML croit lire une table.', 'code', /msg/]],
    '8:1': [['D\'abord, faire connaissance', 'Avant la première tâche, Ansible envoie le module `setup`. Il relève le système, les processeurs, la mémoire, le réseau.', 'one', M(P, 'setup')], ['Tout est rangé dans `ansible_facts`', 'Ces valeurs s\'utilisent comme des variables. Le même playbook s\'adapte ainsi à chaque machine.', 'board', B('ansible_facts', 'distribution : Debian', 'os_family : Debian', 'hostname : poste', ['… et plusieurs centaines d\'autres', 'dim'])]],
    '8:3': [['Une tâche, trois faits', 'Le nom de la distribution, sa version, puis le nombre de processeurs.', 'code', /msg/], ['Aucune valeur écrite ici', 'Rien dans ce fichier ne dit « Debian ». La réponse viendra de la machine, au moment de l\'exécution.', 'code', /hosts/]],
    '8:5': [['La collecte prend du temps', 'Quelques secondes par machine, à chaque play. Sur des centaines de serveurs, cela compte.', 'one', M(P, 'setup')], ['On peut s\'en passer', '`gather_facts: false`, si aucune tâche n\'utilise de fait. Sinon `ansible_facts` est vide, et la tâche échoue.', 'code', /hosts/]],
    '8:6': [['Une photo, pas un direct', 'Les faits datent du début du play. Une tâche qui change la machine ne les met pas à jour.', 'board', B('au fil du play', ['1. setup : la photo est prise', 'key'], '2. une tâche ajoute un disque', ['3. les faits montrent l\'ancien état', 'bad'])], ['Reprendre une photo', 'Une tâche `ansible.builtin.setup` au milieu du play relit tout.', 'one', M(P, 'setup')]],
    '9:1': [['Trois tâches, trois conditions', '`when` pose une question avant chaque tâche. Si la réponse est non, elle est sautée.', 'code', /when/], ['Une variable du play', 'Les deux premières regardent `environnement`. Ici elle vaut `prod`.', 'code', /environnement/], ['Un fait de la machine', 'La troisième dépend du système trouvé sur place.', 'code', /os_family/]],
    '9:4': [['Plusieurs conditions', 'Une liste sous `when` veut dire « toutes à la fois ». `or` s\'écrit sur une seule ligne.', 'board', B('when', ['- environnement == "prod"', 'key'], ['- ansible_facts[\'os_family\'] == "Debian"', 'key'], 'les deux doivent être vraies')], ['Vérifier qu\'elle existe', '`ma_variable is defined` évite l\'erreur quand la variable peut manquer.', 'code', /when/]],
    '9:5': [['Pas d\'accolades ici', '`when` attend déjà une expression : on écrit `environnement`, jamais `{{ environnement }}`.', 'code', /when/], ['Un nom absent fait échouer', 'Une condition sur une variable inconnue n\'est pas « fausse » : c\'est une erreur, et le play s\'arrête.', 'board', B('when: envi == "dev"', ['la variable envi n\'existe pas : erreur', 'bad'])]],
    '10:1': [['Deux listes', '`dossiers` contient de simples textes. `utilisateurs` contient des tables, avec un nom et un rôle.', 'code', /dossiers:|- \/tmp|utilisateurs:|- \{/], ['`loop` répète la tâche', 'À chaque tour, `item` prend la valeur suivante. `item.nom` lit un champ d\'une table.', 'code', /loop|item/]],
    '10:4': [['Un affichage plus court', '`loop_control` avec un `label` n\'affiche que le nom, au lieu de la table entière.', 'board', B('à l\'écran', ['ok: [localhost] => (item={\'nom\': \'alice\', …})', 'dim'], ['ok: [localhost] => (item=alice)', 'key'])], ['`loop`, avec `item`', 'Tu croiseras `with_items` dans de vieux exemples. Dans du code neuf, écris `loop`.', 'code', /loop/]],
    '10:5': [['Un aller-retour par tour', 'Dix paquets en boucle, c\'est dix lancements du module.', 'board', B('installer 10 paquets', ['loop : 10 opérations', 'bad'], ['name: [git, curl, …] : 1 opération', 'ok'])], ['Donner la liste entière', '`apt`, `dnf` et `package` acceptent une liste dans `name`. C\'est bien plus rapide.', 'code', /loop/]],
    '11:1': [['Une tâche qui prévient', '`notify` donne le nom d\'un handler. Il n\'est prévenu que si la tâche répond `changed`.', 'code', /notify/], ['Un handler qui attend', 'Il est écrit à part, sous `handlers`. Son nom doit être exactement le même.', 'code', /handlers:|- name: Recharger/]],
    '11:4': [['Prévenu dix fois, exécuté une fois', 'Dix tâches peuvent notifier le même handler. Il ne passe qu\'à la fin du play, une seule fois.', 'board', B('pendant le play', 'tâche 1 : changed, notifie', 'tâche 2 : changed, notifie', 'tâche 3 : ok, ne dit rien', ['fin du play : un seul rechargement', 'key'])], ['Et s\'il faut le faire tout de suite ?', '`meta: flush_handlers` joue les handlers en attente à cet endroit précis.', 'code', /notify|handlers:/]],
    '11:5': [['Un échec, et le handler se perd', 'Le fichier a changé, puis une autre tâche échoue. Le play s\'arrête avant les handlers.', 'board', B('premier passage', ['1. la configuration change', 'changed'], ['2. une tâche échoue', 'bad'], ['3. le handler ne passe pas', 'dim', true])], ['Le second passage n\'y peut rien', 'Le fichier est déjà bon : aucune notification. Le service garde l\'ancienne configuration. `--force-handlers` évite ce piège.', 'one', G('on:localhost:/tmp/service.conf')]],
    '12:1': [['Un texte ordinaire, avec des trous', '`{{ app_name }}` sera remplacé par une valeur. Tout le reste est recopié tel quel.', 'code', /\{\{ app/], ['Une condition', '`{% if %}` choisit entre deux lignes, selon l\'environnement.', 'code', /% (if|else|endif)|debug/], ['Une boucle', '`{% for %}` écrit une ligne `serveur` par élément de `hotes`.', 'code', /% (for|endfor)|serveur/]],
    '12:2': [['Les valeurs', 'Un nom, un environnement et deux serveurs : de quoi remplir les trous. `app_port` n\'y est pas.', 'code', /app_name|environnement|hotes/], ['Le module `template`', '`src` est cherché dans le dossier `templates` du projet. `dest` est le chemin sur la machine.', 'code', /template|src|dest/]],
    '12:4': [['Le résultat', 'Plus d\'accolades, plus de conditions : un fichier de configuration comme un autre.', 'board', text('/tmp/app.conf')], ['Le port par défaut', '`app_port` n\'était donné nulle part. Le filtre `default(80)` a fourni la valeur.', 'board', c => c.cue('pick', 0.3)]],
    '12:6': [['Prévenir le suivant', 'La première ligne dit que le fichier est géré. Une retouche à la main serait écrasée au prochain passage.', 'board', B('/tmp/app.conf', ['# Fichier géré par Ansible', 'key'], 'nom = boutique')], ['Les lignes de logique disparaissent', 'Une ligne qui ne contient que `{% … %}` ne laisse pas de ligne vide : c\'est `trim_blocks`, actif par défaut.', 'code', see('templates/app.conf.j2', /%/)]],
    '13:1': [['Garder le résultat', '`register: reponse` range la sortie et le code de retour dans une variable.', 'code', /register|reponse/], ['Redéfinir l\'échec', '`failed_when: false` : quoi qu\'il arrive, ce n\'est pas un échec. La tâche suivante lit le code et décide.', 'code', /failed_when|test\.rc/], ['Prévoir un plan B', 'Si une tâche du `block` échoue, celles du `rescue` prennent le relais.', 'code', /block:|rescue:|risquée|Plan B/]],
    '13:3': [['Un échec arrête la machine', 'Par défaut, un code de retour différent de 0 suffit. Les tâches suivantes ne sont pas jouées sur elle.', 'board', B('ls /dossier-inexistant', ['code 2 : échec', 'bad'], ['les tâches suivantes', 'dim', true])], ['Trois réglages', 'Ils changent la façon dont Ansible juge une tâche, pas ce qu\'elle fait.', 'board', B('juger autrement', ['failed_when : ce qui est un échec', 'key'], ['changed_when : ce qui est un changement', 'key'], ['ignore_errors : échouer, puis continuer', 'key'])]],
    '13:4': [['Essayer, rattraper, finir', '`block` essaie. `rescue` rattrape un échec. `always` passe dans tous les cas.', 'code', /block:|rescue:/], ['Ce qui vient de se passer', 'L\'étape risquée a échoué, le plan B a pris le relais. Le bilan compte `rescued=1`, et `failed=0`.', 'board', T('le bloc', [P], ['Étape risquée', 'failed'], ['Plan B', 'ok'])]],
    '13:5': [['Tout ignorer cache les pannes', 'Avec `ignore_errors` partout, un vrai problème passe inaperçu : le playbook finit, mais le travail n\'est pas fait.', 'board', B('ignore_errors: true', ['le disque est plein : ignoré', 'bad'], ['le paquet manque : ignoré', 'bad'])], ['Être précis', '`failed_when: test.rc not in [0, 2]` accepte un cas connu, et garde l\'alarme pour les autres.', 'code', /failed_when/]],
    '14:1': [['Deux dossiers aux noms convenus', 'Ansible lit `group_vars` et `host_vars` tout seul. Personne ne les cite dans le playbook.', 'left', G('fi:group_vars/web.yml', 'fi:host_vars/web2.yml')], ['Le nom du fichier compte', '`group_vars/web.yml` vaut pour le groupe `web`. `host_vars/web2.yml` ne vaut que pour `web2`.', 'all', G('vm:web1', 'vm:web2')]],
    '14:2': [['Pour tout le groupe', '`http_port` et `env` sont donnés à toutes les machines de `web`.', 'code', /http_port|env/], ['Deux machines servies', '`web1` et `web2` reçoivent ces deux valeurs. `db1`, dans un autre groupe, n\'en sait rien.', 'all', G('vm:web1', 'vm:web2')]],
    '14:3': [['Une exception', 'Ce fichier ne parle que de `web2`. Il redonne `http_port`, avec une autre valeur.', 'code', /http_port/], ['Le plus précis gagne', 'Pour `web2`, 9090 remplace 8080. `env` n\'est pas redonné : elle garde celui du groupe.', 'board', B('http_port pour web2', ['host_vars/web2.yml : 9090', 'key'], ['group_vars/web.yml : 8080', 'dim', true])]],
    '14:6': [['Pas de secret en clair', '`group_vars` part dans Git avec le reste. Un mot de passe s\'y chiffre avec Ansible Vault.', 'left', G('fi:group_vars/web.yml')], ['Le groupe `all`', '`group_vars/all.yml` vaut pour toutes les machines. À garder pour les valeurs vraiment communes.', 'all', G('vm:web1', 'vm:web2')]],
    '15:1': [['Un dossier par métier', 'Un rôle range ses fichiers toujours de la même façon. Ansible sait où chercher.', 'left', G('fi:roles/web/tasks/main.yml', 'fi:roles/web/defaults/main.yml', 'fi:roles/web/meta/main.yml')], ['Les deux qui servent ici', '`tasks/main.yml` dit quoi faire. `defaults/main.yml` donne les valeurs de départ. Les autres sont vides pour l\'instant.', 'board', B('roles/web', ['tasks/ : les tâches', 'key'], ['defaults/ : les valeurs par défaut', 'key'], 'templates/, files/ : ce qu\'on dépose', 'handlers/ : les réactions', 'meta/ : les dépendances')]],
    '15:2': [['Pas de `hosts` ici', 'Un rôle ne sait pas sur quelles machines il sera joué. Il ne contient que des tâches.', 'code', /^- name/], ['Des valeurs à fournir', '`site_dir` et `site_titre` ne sont pas donnés dans ce fichier : le rôle reste réutilisable.', 'code', /\{\{/]],
    '15:3': [['Des valeurs de départ', 'Le rôle fonctionne tout seul, avec un dossier et un titre par défaut.', 'code', /site_/], ['Les plus faibles de toutes', 'N\'importe quelle autre source les remplace. C\'est voulu : `defaults` est la liste des réglages du rôle.', 'board', B('site_titre', ['le playbook', 'key'], ['defaults du rôle', 'dim'])]],
    '15:4': [['Quelques lignes suffisent', '`roles` cite le rôle à jouer. Toutes les tâches sont ailleurs.', 'code', /roles|role:/], ['Un seul réglage changé', 'Le titre devient « Ma boutique ». Le dossier garde sa valeur par défaut.', 'code', /site_titre/]],
    '15:6': [['Un rôle ne connaît pas son playbook', 'S\'il lit une variable jamais annoncée dans `defaults`, il casse dès qu\'on l\'emploie ailleurs.', 'left', G('fi:roles/web/defaults/main.yml')], ['Des noms préfixés', '`web_port` plutôt que `port` : toutes les variables se mélangent, un nom trop court finit par en écraser un autre.', 'board', B('deux rôles, une même variable', ['port : lequel ?', 'bad'], ['web_port, db_port', 'ok'])]],
    '16:6': [['Une tâche sans étiquette', 'Avec `--tags app`, elle est écartée. Avec `--skip-tags app`, elle est jouée.', 'board', B('une tâche sans étiquette', ['--tags app : sautée', 'dim'], ['--skip-tags app : jouée', 'ok'])], ['Deux étiquettes spéciales', '`always` passe quoi qu\'il arrive. `never` ne passe que si on la demande.', 'code', /tags/]],
    '17:1': [['Deux secrets, en clair', 'N\'importe qui peut lire ce fichier. S\'il part dans Git, il y reste, même après suppression.', 'code', /password|token/], ['La clé, elle, est à part', '`.vault_pass` contient le mot de passe du coffre. Lui ne doit jamais quitter ton poste.', 'left', G('fi:.vault_pass')]],
    '17:6': [['Ce qui se commite, et ce qui reste', 'Le fichier chiffré part dans Git. La clé va dans `.gitignore`.', 'board', B('git add', ['secrets.yml, chiffré : oui', 'ok'], ['.vault_pass : jamais', 'bad'])], ['Un secret peut encore fuir', 'Déchiffré pendant l\'exécution, il peut s\'afficher dans une sortie. `no_log: true` masque le résultat de la tâche.', 'code', see('site.yml', /msg|name:/)]],
    '18:1': [['`become` pour tout le play', 'Installer un paquet et créer un compte demandent les droits de `root`.', 'code', /become/], ['Une liste de paquets', '`apt` les installe en une seule opération. `present` veut dire « installé », sans exiger la dernière version.', 'code', /apt|cowsay|tree|state: present/], ['Un groupe, puis un compte', 'Dans cet ordre : `alice` doit pouvoir rejoindre `equipe`, qui existe déjà.', 'code', /group|user|alice|equipe/]],
    '18:5': [['Retirer un compte', '`state: absent` supprime le compte. `remove: true` supprime aussi son dossier personnel.', 'one', G('on:localhost:us/alice')], ['Ajouter, sans retirer', 'Sans `append: true`, la liste `groups` remplace tous les groupes existants du compte.', 'board', B('groups: docker', ['sans append : quitte equipe', 'bad'], ['append: true : garde equipe', 'ok'])]],
    '18:6': [['Une commande ne sait pas comparer', '`apt-get install` lancé par `command` est `changed` à chaque passage. Le module `apt` regarde d\'abord ce qui est installé.', 'board', T('rejouer deux fois', ['1er', '2e'], ['command: apt-get', 'changed', 'changed'], ['apt', 'changed', 'ok'])], ['Un rôle ne cite personne', '`alice` n\'a rien à faire dans un rôle partagé. Son nom se donne en variable.', 'code', /alice/]],
    '19:5': [['Relire à ta place', '`ansible-lint` connaît les bonnes pratiques : noms manquants, modules mal nommés, commandes remplaçables.', 'code', /name:|builtin/], ['À chaque proposition de code', 'Placé dans la CI, il refuse un playbook douteux avant qu\'une machine soit touchée.', 'board', B('avant de jouer', ['1. ansible-lint', 'key'], ['2. --syntax-check', 'key'], ['3. --check', 'key'], '4. une machine jetable')]],
    '19:6': [['Ce que la syntaxe ne voit pas', 'Une variable oubliée ou un chemin faux ont une écriture parfaite.', 'board', B('--syntax-check', ['retrait faux : vu', 'ok'], ['module inconnu : vu', 'ok'], ['variable absente : pas vue', 'bad'], ['mauvais chemin : pas vu', 'bad'])], ['Seule l\'exécution tranche', 'Une machine jetable, un vrai passage, puis des `assert` pour vérifier le résultat.', 'all', G('vm:web1', 'vm:web2')]],
    '20:1': [['Tout part de `all`', '`children` ouvre des sous-groupes. Ici : `web`, `db` et `production`.', 'code', /^all|children|^ {4}\w+:/], ['Des machines et leur adresse', '`hosts` les liste. `ansible_host` donne l\'adresse à joindre.', 'code', /hosts|web\d:|db1:|ansible_host/], ['Des variables à deux niveaux', '`http_port` vaut pour tout le groupe `web`. `db_engine` ne vaut que pour `db1`.', 'code', /vars:|http_port|db_engine/]],
    '20:5': [['Des machines qui vont et viennent', 'Dans le cloud, une liste écrite à la main est fausse dès le lendemain.', 'all', G('vm:web1', 'vm:web2', 'vm:db1')], ['Demander au fournisseur', 'Un plugin d\'inventaire interroge AWS, Azure ou Docker à chaque lancement, et construit la liste.', 'board', B('inventaire dynamique', '1. interroger l\'API', '2. recevoir les machines du moment', ['3. les ranger par étiquette ou région', 'key'])]],
    '20:6': [['Deux inventaires à la fois', '`-i a -i b` les additionne. Une machine présente dans les deux voit ses variables fusionnées.', 'board', B('http_port', ['b.yml : 9090', 'key'], ['a.yml : 8080', 'dim', true])], ['Vérifier avant d\'agir', '`ansible-inventory --host web1` montre la valeur finale, celle que verra le playbook.', 'all', G('vm:web1')]],
    '21:1': [['Une machine à la fois', '`serial: 1` : le play entier passe sur `web1`, puis recommence sur `web2`.', 'code', /serial/], ['Un détour par ton poste', '`delegate_to: localhost` : la tâche concerne `web1`, mais elle s\'exécute chez toi.', 'code', /delegate_to/], ['Une seule fois pour tous', 'Dans le second play, `run_once` ne joue la tâche que sur une machine du groupe.', 'code', /run_once/]],
    '21:3': [['Qui agit, et pour qui', 'La tâche tourne sur ton poste, mais garde les variables de `web1`, dont son nom.', 'board', B('delegate_to: localhost', ['inventory_hostname : web1', 'key'], 'exécutée sur : ton poste')], ['Un usage courant', 'Demander au répartiteur de charge de ne plus envoyer de visiteurs à `web1`, le temps de la mettre à jour.', 'all', G('vm:web1')]],
    '21:4': [['Une fois, pas deux', 'Prévenir l\'équipe, migrer une base : le faire sur chaque machine serait une erreur.', 'code', /run_once|Notifier/], ['La première s\'en charge', 'Ansible choisit la première machine du groupe. Le résultat vaut ensuite pour toutes.', 'all', G('vm:web1')]],
    '21:5': [['`run_once`, mais par vague', 'Dans un play découpé par `serial`, `run_once` se joue une fois par vague. C\'est pourquoi la notification est dans un second play.', 'code', /serial|run_once/], ['Tolérer quelques échecs', '`max_fail_percentage: 20` continue tant qu\'une machine sur cinq au plus échoue. Au-delà, tout s\'arrête.', 'board', B('10 machines, 20 % toléré', ['1 échec : la suite continue', 'ok'], ['3 échecs : arrêt', 'bad'])]],
    '22:1': [['Un lot de base', '`ansible-core` apporte `ansible.builtin` : fichiers, paquets, comptes, commandes.', 'core', G('core')], ['Le reste se télécharge', 'Docker, AWS, équipements réseau : ces modules vivent dans des collections, publiées sur Galaxy.', 'reg', G('reg')], ['Un nom en trois parties', 'L\'espace, la collection, le module. Deux modules de même nom ne se confondent plus.', 'board', B('ansible.posix.firewalld', ['ansible : l\'espace', 'key'], ['posix : la collection', 'key'], ['firewalld : le module', 'key'])]],
    '22:2': [['Une liste de courses', 'Le projet dit de quelles collections il a besoin. Ici, une seule.', 'code', /name/], ['Commitée avec le code', 'Un collègue, ou la CI, installe les mêmes avec une seule commande.', 'left', G('fi:requirements.yml')]],
    '22:6': [['Figer les versions', 'Sans contrainte, la prochaine installation prendra la plus récente, et le playbook peut se comporter autrement.', 'board', B('requirements.yml', ['- name: ansible.posix', 'dim'], ['  version: ">=1.5.0,<2.0.0"', 'key'])], ['Du code venu d\'ailleurs', 'Une collection s\'exécute avec tes droits, sur toutes tes machines. Choisis-la comme n\'importe quelle dépendance.', 'reg', G('reg')]],
    '23:1': [['Les réglages du projet', '`inventory` évite de taper `-i` à chaque commande. Les autres lignes adaptent Ansible à ces machines.', 'code', /=/], ['Le premier trouvé gagne', 'Ansible s\'arrête au premier fichier qui existe. Il ne les additionne pas.', 'board', B('où Ansible cherche', ['1. $ANSIBLE_CONFIG', 'key'], ['2. ./ansible.cfg', 'key'], '3. ~/.ansible.cfg', '4. /etc/ansible/ansible.cfg')]],
    '23:4': [['Les plus utiles', 'Une dizaine de réglages suffit à presque tous les projets.', 'board', B('ansible.cfg', ['inventory : le chemin par défaut', 'key'], ['forks : combien à la fois, 5 par défaut', 'key'], 'remote_user : le compte SSH', 'roles_path : où sont les rôles', 'timeout : la patience, en secondes')], ['Les tiens', 'Quatre lignes ici. Le reste garde sa valeur par défaut.', 'code', see('ansible.cfg', /=/)]],
    '23:5': [['Une protection en moins', 'SSH vérifie que la machine est bien celle d\'hier. Avec `host_key_checking = False`, plus personne ne vérifie.', 'code', see('ansible.cfg', /host_key/)], ['Aller plus vite a un prix', 'Chaque machine servie en même temps occupe un processus sur ton poste. Monte `forks` par paliers.', 'core', G('core')]],
    '24:1': [['La même commande, deux fois', '`id -un` affiche le nom du compte qui l\'exécute.', 'code', /id -un/], ['Une seule différence', 'La seconde tâche porte `become: true` : elle passe par `sudo`, puis rend ses droits.', 'code', /become/]],
    '24:3': [['Pas seulement `root`', '`become_user: postgres` prend l\'identité de la base de données, pour une seule tâche.', 'board', B('become: true', ['sans rien : root', 'key'], ['become_user: postgres : postgres', 'key'], 'become_method : sudo, su, doas')], ['Et le mot de passe ?', 'Si `sudo` en demande un, `-K` le réclame au clavier avant de commencer.', 'cli', G('cli')]],
    '24:5': [['Des fichiers qui ne sont plus à toi', 'Un play entier en `become` crée tout au nom de `root`. Le passage suivant, sans `become`, ne peut plus écrire.', 'board', B('~/projet/app.conf', ['propriétaire : root', 'bad'], ['écrire sans become : refusé', 'bad'])], ['Tâche par tâche', 'Mets `become` sur celles qui en ont besoin, et seulement elles.', 'code', /become/]],
    '25:1': [['`import_tasks` : au chargement', 'Le fichier est lu avant de commencer, comme si ses tâches étaient écrites ici.', 'code', /import_tasks|statique|commun/], ['`include_tasks` : pendant l\'exécution', 'Le fichier est lu quand son tour arrive. C\'est pour cela qu\'on peut le mettre dans une boucle.', 'code', /include_tasks|dynamique|loop/], ['Le fichier partagé', 'Deux tâches, avec un trou : `appli`. Chaque appel lui donne sa valeur.', 'code', see('taches/base.yml', /appli/)]],
    '25:4': [['Fixe ou variable ?', 'Si le contenu ne dépend de rien, importe. S\'il dépend d\'une boucle ou d\'un résultat, inclus.', 'board', B('lequel choisir ?', ['import_tasks : contenu fixe', 'key'], ['include_tasks : boucle, condition', 'key'])], ['Une étiquette ne se pose pas pareil', 'Sur un `import`, elle est recopiée sur chaque tâche. Sur un `include`, elle ne vaut que pour l\'inclusion.', 'code', /import_tasks|include_tasks/]],
    '25:5': [['Invisible avant l\'heure', '`--tags` trie les tâches connues au départ. Celles d\'un `include_tasks` n\'existent pas encore.', 'board', B('--list-tasks', 'commun : Dossier de travail', 'commun : Fichier de version', ['include_tasks : contenu inconnu', 'dim'])], ['Si les étiquettes comptent', 'Choisis `import_tasks` : toutes ses tâches sont visibles et triables.', 'code', /import_tasks/]],
    '26:4': [['Des playbooks qu\'on peut relire', 'Des noms clairs, des modules au nom complet, des rôles avec leurs réglages dans `defaults`.', 'code', see('site.yml', /name|builtin/)], ['Des machines qu\'on peut jeter', 'Tester sur une copie, puis la détruire. Les secrets restent chiffrés, les versions figées.', 'board', B('à chaque proposition de code', ['1. ansible-lint', 'key'], ['2. --syntax-check', 'key'], ['3. jouer sur une machine jetable', 'key'], ['4. rejouer : changed=0', 'key'])]],
    '26:5': [['Simuler n\'est pas déployer', '`--check` ne voit ni un service qui refuse de démarrer, ni un port déjà pris.', 'all', G('vm:web1', 'vm:web2')], ['Un inventaire par environnement', 'Test et production dans deux fichiers séparés : une faute de frappe ne peut plus viser la mauvaise.', 'board', B('deux inventaires', ['inventaires/test.ini : à chaque commit', 'ok'], ['inventaires/prod.ini : après accord humain', 'key'])]],
    '27:1': [['D\'abord le dossier', 'Il doit exister avant d\'y écrire un fichier.', 'code', /directory|appconf$|Créer/], ['Une ligne', '`regexp` retrouve la ligne à remplacer, `line` donne sa nouvelle valeur. `create` autorise à créer le fichier.', 'code', /regexp|line:|create/], ['Un bloc', '`blockinfile` tient plusieurs lignes d\'un coup, entre deux marqueurs.', 'code', /blockinfile|block:|timeout|retries/]],
    '27:3': [['Une ligne et un bloc', '`mode=prod` vient de `lineinfile`. Le reste vient de `blockinfile`.', 'board', text('/tmp/appconf/app.conf')], ['Des marqueurs pour s\'y retrouver', '`BEGIN` et `END` délimitent la partie gérée. Tout ce qui est en dehors ne sera jamais touché.', 'board', c => c.cue('pick', 0.3)]],
    '27:5': [['Une retouche à la main', 'Quelqu\'un a remplacé `mode=prod` par `mode=test`, directement sur la machine.', 'one', (c, X) => { settle(X, c, X.ctx.after, 0.3, 0.7); c.glow('on:localhost:/tmp/appconf/app.conf', 0.1, 0.95); }], ['Le playbook n\'a pas changé', 'Il demande toujours `mode=prod`. L\'écart sera corrigé au prochain passage.', 'code', /line:|regexp/]],
    '27:7': [['Sans `regexp`, il ajoute', 'Ansible cherche la ligne exacte. Elle a changé ? Il ne la reconnaît pas, et en écrit une de plus.', 'board', B('deux passages sans regexp', 'mode=prod', ['mode=test', 'bad'])], ['Décrire l\'ancienne ligne', '`^mode=` reconnaît la ligne quelle que soit sa valeur : elle est remplacée, jamais doublée.', 'code', /regexp/]],
    '28:1': [['Une barre, un filtre', 'La valeur entre à gauche, le résultat sort à droite. On peut en enchaîner plusieurs.', 'code', /\|/], ['Assembler, compléter', '`join` colle une liste. `default` remplace une variable absente.', 'code', /join\(', '\)|default/], ['Convertir, trier', '`int` transforme un texte en nombre. `map` et `select` travaillent sur chaque élément.', 'code', /int|map|select/]],
    '28:6': [['Le type compte', 'Un filtre ne se plaint pas toujours. `\'abc\' | int` vaut 0, sans aucune erreur.', 'board', B('des surprises', ['\'abc\' | int : 0', 'bad'], ['\'abc\' | join(\'-\') : a-b-c', 'bad'])], ['Une étape à la fois', 'Donne un nom au résultat intermédiaire, dans `vars` ou avec `set_fact`. L\'expression redevient lisible.', 'code', /vars:|utilisateurs:|prix:/]],
    '29:1': [['`shell`, pour un tube', 'Le `|` a besoin d\'un shell. `changed_when: false` précise que compter ne modifie rien.', 'code', /shell|changed_when/], ['`command`, protégé', '`creates` : si ce fichier existe, la commande a déjà été faite.', 'code', /cmd:|creates/], ['`command`, sans protection', 'Rien ne dit à Ansible si elle a changé quelque chose. Il répondra toujours `changed`.', 'code', /protection|echo bonjour/]],
    '29:6': [['Un texte qui devient une commande', '`shell` exécute tout ce qu\'on lui donne. Une variable remplie par quelqu\'un d\'autre peut contenir une commande de plus.', 'board', B('shell: cat {{ fichier }}', ['fichier = notes.txt : lit les notes', 'ok'], ['fichier = "x; rm -r /data" : efface tout', 'bad'])], ['Dans cet ordre', 'Un module dédié d\'abord. Sinon `command`. `shell` en dernier, s\'il faut un tube ou une redirection.', 'code', /shell|command/]],
    '30:1': [['Lancer sans attendre', '`async: 10` autorise dix secondes. `poll: 0` passe tout de suite à la suite.', 'code', /async|poll/], ['Attendre un signe', '`wait_for` bloque jusqu\'à ce que le fichier apparaisse, dix secondes au plus.', 'code', /wait_for|pret$|timeout/], ['Réessayer', '`until` pose la condition de réussite. `retries` limite les essais, `delay` les espace.', 'code', /until|retries|delay/]],
    '30:3': [['Trois essais', 'Le compteur vaut 3 : la tâche a été lancée trois fois avant de réussir.', 'board', B('essai.stdout == "3"', ['essai 1 : 1', 'bad'], ['essai 2 : 2', 'bad'], ['essai 3 : 3', 'ok'])], ['Un échec passager est absorbé', 'Entre deux essais, une seconde de pause. Le bilan ne compte aucun échec.', 'one', G('on:localhost:/tmp/essai')]],
    '30:5': [['Un délai trop court', 'Trois essais d\'une seconde ne suffisent pas à un service qui met dix secondes à démarrer.', 'board', B('le service démarre en 10 s', ['retries: 3, delay: 1 : échec à tort', 'bad'], ['retries: 10, delay: 2 : il passe', 'ok'])], ['Lancé, puis oublié', 'Avec `poll: 0`, personne ne regarde si l\'opération a réussi. `async_status` permet de le demander plus tard.', 'code', /async|poll/]],
    '31:1': [['Aller chercher dehors', '`lookup` prend deux choses : le type de source, puis ce qu\'on y cherche.', 'code', /lookup/], ['Quatre sources', 'Un fichier, l\'environnement, un réglage dans un `.ini`, la réponse d\'une commande.', 'board', B('lookup', ['file : message.txt', 'key'], ['env : HOME', 'key'], ['ini : port, dans app.ini', 'key'], ['pipe : echo …', 'key'])]],
    '31:3': [['Un fichier de ton projet', 'Le lookup l\'a lu ici, à côté du playbook.', 'code', /./], ['Pas sur la machine visée', 'Même avec `hosts: web`, il aurait lu ce fichier-ci. Pour un fichier distant, le module `slurp` convient.', 'core', G('core')]],
    '31:5': [['Un secret dans les journaux', 'Le résultat d\'un lookup s\'affiche comme n\'importe quelle valeur. `no_log: true` le masque.', 'board', B('msg', ['sans no_log : le mot de passe, en clair', 'bad'], ['no_log: true : censored', 'ok'])], ['`pipe` lance une commande chez toi', 'Ne lui passe jamais un texte venu d\'un utilisateur : il serait exécuté sur ton poste.', 'code', /pipe/]],
    '32:1': [['Deux rôles', '`commun` prépare la machine. `web` installe le serveur.', 'left', G('fi:roles/commun/tasks/main.yml', 'fi:roles/web/tasks/main.yml')], ['Le lien entre les deux', 'Il est écrit dans `roles/web/meta/main.yml` : `web` a besoin de `commun`.', 'code', see('roles/web/meta/main.yml', /dep|role/)]],
    '32:2': [['Une dépendance', 'Avant de jouer `web`, Ansible jouera `commun`. Dans cet ordre, sans qu\'on le demande.', 'code', /dependencies|role/], ['Le playbook n\'en dit rien', 'Il cite seulement `web`. La dépendance voyage avec le rôle.', 'code', see('site.yml', /role/)]],
    '32:6': [['Ce qui peut changer, ce qui ne doit pas', '`defaults` est fait pour être remplacé. `vars` résiste à presque tout.', 'board', B('dans un rôle', ['defaults/ : les réglages offerts', 'key'], ['vars/ : les constantes internes', 'key'])], ['Une chaîne courte', 'Un rôle qui en appelle un autre, qui en appelle un autre : l\'ordre devient difficile à suivre.', 'left', G('fi:roles/web/meta/main.yml')]],
    '33:1': [['Une tâche lente sur `web1`', 'Trois secondes d\'attente sur `web1`, aucune sur `web2`.', 'code', /Préparer|sleep/], ['Puis une tâche rapide', 'Un simple message. La question : quand `web2` pourra-t-elle l\'afficher ?', 'code', /Terminer|msg/]],
    '33:7': [['En liberté, l\'ordre se perd', 'Avec `free`, rien ne garantit que la base est prête quand les serveurs web avancent.', 'board', B('strategy: free', ['db1 : migration en cours…', 'changed'], ['web1 : déjà relancée', 'bad'])], ['Par lots, l\'échec s\'arrête', 'Si toutes les machines d\'une vague échouent, Ansible ne touche pas aux suivantes.', 'all', G('vm:web1', 'vm:web2')]]
  };
  // Une visite guidée : la première étape joue la lecture du fichier
  function tour(X, T, cat) {
    T.forEach(([title, words, where, what], i) => {
      const c = say(X, title, words, where), far = cat && cat.p && cat.p[0] === '/';
      if (cat && !i) {
        typed(c);
        if (far) { c.glow(`on:${cat.h}:${cat.p}`, 0.1, 0.95).set(`look:on:${cat.h}:${cat.p}`, 0, 1, 0.1, 0.25).set(`look:on:${cat.h}:${cat.p}`, 1, 0, 0.9, 1); go(X, c, `on:${cat.h}:${cat.p}`, 'cli', cat.p.split('/').pop(), 0.45, 0.95); } else { if (cat.p && X.files[cat.p] !== undefined) open(X, c, cat.p); go(X, c, 'code', 'cli', cut(cat.p && X.files[cat.p] !== undefined ? cat.p : 'la liste', 34), 0.45, 0.95); }
      }
      if (what instanceof RegExp) mark(X, c, what); else if (what) what(c, X);
      if (cat) print(X, c, X.left / (T.length - i));
    });
    const l = T[T.length - 1];
    X.done(l[0], l[1]);
  }

  // Textes propres à une étape : r = lecture du playbook, t:<tâche>, v = vague suivante, e = bilan, a = cible, p = moment principal, n = pour finir, b = second passage, f = filtre
  const SAY = {
    '1:3': { p: ['Un ping qui va loin', 'Pas un ping réseau : Ansible ouvre une session SSH, lance un petit programme Python, et attend `pong`. Tout le chemin est vérifié.'], n: ['Trois réponses', 'Chaque machine répond à son rythme. Rien n\'a été modifié, et le module s\'est déjà effacé.'] },
    '2:3': { p: ['Seulement le groupe `web`', '`web1` et `web2` répondent. `db1` n\'a même pas été contactée.'] },
    '2:5': { a: ['Tout, sauf `db`', '`all` prend les trois machines, `!db` retire celles du groupe `db`. Il reste `web1` et `web2`.'] },
    '3:2': { p: ['Chacune répond son nom', '`hostname` tourne sur `web1`, puis sur `web2`. Deux machines, deux réponses.'] },
    '3:4': { p: ['Le même ordre, une seconde fois', 'Le module compare d\'abord : `/tmp/bonjour.txt` contient déjà ce texte. Il n\'écrit rien.'], n: ['C\'est l\'idempotence', '`changed: false`. Rejouer ne casse rien, et ne refait pas le travail.'] },
    '4:4': { p: ['La page est bien là-bas', 'Le fichier est sur `web1`, pas dans ton projet. Le playbook a agi à distance.'] },
    '5:2': { e: ['Second passage, rien à faire', '`changed=0` partout. On peut rejouer ce playbook chaque nuit : il ne corrigera que les écarts.'] },
    '5:4': { e: ['Une simulation', 'Ansible annonce deux changements, mais n\'a rien écrit : les deux fichiers ont toujours l\'ancien port.'] },
    '5:5': { p: ['Toujours 8080', 'Le fichier de `web1` n\'a pas bougé. `--check` n\'a fait que prévenir.'] },
    '6:1': { f: ['Combien de modules ?', '`wc -l` compte les lignes, donc les modules installés. Une collection en ajouterait d\'autres.'] },
    '6:2': { f: ['Le début suffit', 'Le nom du module, puis sa description. La suite liste les options, et finit par des exemples.'] },
    '6:4': { p: ['Une seule ligne changée', '`port=80` est intact. Seule la ligne qui commence par `mode=` a été remplacée.'] },
    '8:2': { p: ['Le module `setup`', 'Il relève des centaines de valeurs. `filter` ne garde que celles qui commencent par `ansible_distribution`.'] },
    '8:4': { 't:Afficher quelques faits': ['Les trous sont remplis', 'La distribution, sa version et le nombre de processeurs viennent des faits collectés à l\'instant.'] },
    '10:3': { e: ['Une boucle reste idempotente', 'Chaque élément est vérifié séparément. Les trois dossiers existent : `changed=0`.'] },
    '11:3': { e: ['Pas de changement, pas de rechargement', 'Le handler n\'a pas été appelé. Un service en marche n\'est pas redémarré pour rien.'] },
    '12:5': { f: ['L\'autre branche du modèle', '`debug = true` : avec `environnement=dev`, c\'est le `{% else %}` qui a été retenu.'] },
    '13:2': { 't:Lire une valeur': ['Une réponse gardée', 'La commande répond `42`. `register` range sa sortie et son code de retour dans `reponse`.'], 't:Une commande qui échoue sans arrêter le play': ['Un échec qui n\'en est pas un', '`ls` rend le code 2, car le dossier n\'existe pas. `failed_when: false` dit de ne pas s\'arrêter pour ça.'], 't:Réagir à l\'échec': ['Décider avec le code', '`test.rc` vaut 2, donc la condition est vraie : le message s\'affiche.'], 't:Étape risquée': ['Cette fois, l\'échec compte', '`/bin/false` rend le code 1. La tâche échoue, mais elle est dans un `block` qui a un `rescue`.'], 't:Plan B': ['Le plan B prend le relais', 'Le `rescue` ne se joue que si le bloc échoue. Le play continue ensuite normalement.'] },
    '14:4': { e: ['Un playbook, deux résultats', '8080 sur `web1`, 9090 sur `web2`. La différence n\'est pas dans le playbook, mais dans les dossiers de variables.'] },
    '17:3': { f: ['Illisible sans la clé', 'Un en-tête, puis des chiffres hexadécimaux. Voilà ce que verrait quelqu\'un qui ouvre ton dépôt Git.'] },
    '17:5': { r: ['Le coffre s\'ouvre, en mémoire', '`vars_files` réclame `secrets.yml`. Ansible le déchiffre avec la clé, sans jamais écrire le texte clair sur le disque.'] },
    '18:3': { e: ['Déjà conforme', 'Paquets, groupe et compte : tout existe. Ce playbook peut tourner chaque nuit sans rien déranger.'] },
    '19:2': { p: ['Trois tâches, dans l\'ordre', 'Créer, vérifier, puis contrôler. Rien n\'a été exécuté.'] },
    '21:2': { v: ['Puis `web2`', '`web1` est revenue dans le pool. Les mêmes tâches recommencent sur `web2` : à aucun moment les deux n\'ont été retirées ensemble.'], 't:Notifier l\'équipe une seule fois': ['Une seule notification', '`run_once` : `web1` s\'en charge pour tout le groupe. Le message compte bien deux machines.'] },
    '23:3': { f: ['L\'environnement l\'emporte', '`ANSIBLE_FORKS` vaut 20 pour cette commande, et pour elle seule. Le fichier n\'a pas changé.'] },
    '24:4': { p: ['`root`, le temps d\'une commande', 'Avec `--become`, le module passe par `sudo`. La réponse est `root`.'] },
    '26:3': { b: ['Le test d\'idempotence', 'Second passage : `changed=0` sur les deux machines. Une CI peut refuser un playbook qui n\'y arrive pas.'] },
    '27:4': { e: ['Conforme, jusqu\'au contenu', 'Le dossier, la ligne et le bloc sont déjà bons. Ansible a tout relu, et n\'a rien réécrit.'] },
    '27:6': { 't:Fixer le mode': ['La ligne est reconnue', '`^mode=` retrouve `mode=test`, écrite à la main. Elle redevient `mode=prod`.'] },
    '28:5': { p: ['Un texte, répété deux fois', '`\'20\'` est un texte. Multiplié par 2, il est écrit deux fois : `2020`. Avec `| int`, on aurait eu 40.'] },
    '28:2': { 't:Joindre une liste': ['`join` assemble', 'Trois noms, une virgule entre chaque : `alice, bob, claire`.'], 't:Valeur par défaut': ['`default` comble le vide', '`app_port` n\'est donné nulle part. Le filtre fournit 8080, et la tâche passe.'], 't:Majuscules': ['`map` passe sur chacun', '`upper` est appliqué à chaque nom, puis `join` les réunit : `ALICE BOB CLAIRE`.'], 't:Convertir et calculer': ['`int`, puis le calcul', '`prix` est le texte `20`. Converti en nombre, puis doublé, il donne 40.'], 't:Sélectionner': ['`select` trie', 'Ne restent que les noms qui commencent par `a` ou `b`. `claire` est écartée.'] },
    '28:3': { 't:Valeur par défaut': ['`default` ne sert plus', 'Cette fois, `-e` donne `app_port`. Le filtre laisse passer cette valeur : `Port : 9090`.'] },
    '29:3': { e: ['Deux `changed`, un seul vrai', 'Le marqueur a été créé. `echo`, lui, n\'a rien modifié, mais Ansible ne peut pas le deviner.'] },
    '29:4': { e: ['Un `changed` de trop', 'Le marqueur n\'est pas refait. La dernière commande, sans protection, reste `changed` à chaque passage.'] },
    '29:5': { e: ['Jamais à zéro', 'Tant que la dernière tâche n\'a pas `changed_when: false`, ce playbook annoncera toujours un changement.'] },
    '30:4': { p: ['Aucune attente', '`/tmp/pret` existe déjà : la réponse est immédiate. Le délai n\'est qu\'une limite.'] },
    '31:4': { p: ['`query` rend une liste', 'Même pour une seule valeur. C\'est la forme qu\'attend `loop`.'] },
    '32:3': { p: ['`commun` passe en premier', 'Le playbook ne cite que `web`. La dépendance écrite dans `meta` ajoute `commun`, avant lui.'] },
    '33:2': { 't:Préparer': ['`web2` attend `web1`', '`web2` a fini tout de suite, mais la tâche suivante ne démarre que lorsque `web1` a terminé ses trois secondes.'], 't:Terminer': ['Puis tout le monde avance', 'Avec la stratégie `linear`, chaque tâche est un point de rendez-vous.'] },
    '33:3': { p: ['Une ligne de plus', '`strategy: free`, au niveau du play. Les tâches sont exactement les mêmes.'] },
    '33:6': { r: ['Jusqu\'à 20 à la fois', '`-f 20` autorise vingt machines en même temps. Avec deux machines, rien ne change. Sur un grand parc, le gain est net.'] },
    '33:5': { r: ['Le play est découpé', '`serial: 1` : deux machines, deux vagues. Le play entier passe d\'abord sur `web1`.'], v: ['Seconde vague', '`web2` n\'est touchée qu\'une fois `web1` terminée. Si `web1` avait échoué, elle serait restée intacte.'] }
  };

  // ------------------------------------------------------------------------
  // Le film d'une commande
  // ------------------------------------------------------------------------
  function film(ctx, L) {
    const F = new Scene3d.Film(), before = ctx.before, r = ctx.cmd ? Sim.run(ctx.cmd, before) : null, acts = r ? r.acts : [], snaps = [];
    acts.forEach(a => { if (a.k === 'play') a.plays.forEach(p => p.tasks.forEach(t => { if (t.after) snaps.push({ ...(a.S || before), m: t.after }); })); if (a.S) snaps.push(a.S); });
    const S = W.world(L, before, snaps, ctx.after), G = W.geometry(L, S, acts), key = `${L.n}:${ctx.i + 1}`;
    Object.assign(F, { panels: [], boards: [], jobs: [], world: S, geo: G });
    const X = { F, ctx, L, S, G, key, before, state: before, files: { ...before.files }, cur: W.facts(before), left: ctx.out.length, pn: 0, act: null, led: [], cuts: [], seenVar: [], root: 0 };
    X.said = k => (!ctx.free && SAY[key] || {})[k];
    X.done = (a, b) => { F.done = [a, b]; };
    // Le fichier ouvert au départ : celui qu'on lit, ou le playbook
    const cat = acts.find(a => a.k === 'cat' && a.p in before.files), play = acts.find(a => a.k === 'play'), first = [cat && cat.p, play && play.file, 'site.yml', 'ordre.yml', 'requirements.yml', 'hotes.yml', 'inventaire.ini'].find(f => f && before.files[f] !== undefined) || Object.keys(before.files)[0];
    panel(X, first, before.files[first] || '');
    if (ctx.waiting) F.chapter(0.01, 'À toi', 'Tape la commande pour voir ce qu\'elle fait ici. En attendant, touche un objet pour savoir ce que c\'est.', null); else if (!ctx.cmd) {
      if (TOURS[key]) tour(X, TOURS[key]); else F.chapter(1, 'À retenir', 'La scène suit ce qui vient de se passer.', null);
    } else if (!acts.length) { typed(say(X, 'Commande lancée', 'Voici sa réponse.', 'cli')); all(X, say(X, 'La réponse', 'Elle est affichée dans le terminal.', 'cli')); } else {
      const seen = [];
      acts.forEach(act => {
        X.act = act;
        const n = F.chapters.length;
        if (act.k === 'play' && seen.includes('play') && !act.bad) {
          const again = X.said('b'), c = say(X, again ? again[0] : 'Le même playbook, une seconde fois', again ? again[1] : sum(act).changed ? 'Il reste des changements : ce playbook n\'est pas idempotent.' : 'Plus rien à faire : `changed=0` partout. C\'est le signe d\'un playbook idempotent.', 'board');
          dark(X, c); grid(X, c, act, 0, 0.8); all(X, c);
          X.done(sum(act).changed ? 'Encore des changements' : 'Idempotent', c.text);
        } else (PLAY[act.k] || PLAY.echo)(X, act);
        seen.push(act.k);
        if (act.S) { if (F.chapters.length > n) settle(X, F.chapters[F.chapters.length - 1], act.S, 0.1, 0.6); X.state = act.S; Object.assign(X.files, act.S.files); }
      });
    }
    // Le code de retour, quand la commande l'affiche
    if (r && r.sure && /\$\?/.test(ctx.cmd)) {
      const n = (/(\d+)\s*$/.exec(ctx.out[ctx.out.length - 1] || '') || [0, '0'])[1], c = say(X, `Code de retour : ${n}`, n === '0' ? '`0` veut dire succès. Un script ou une CI peut passer à la suite.' : `\`${n}\`, donc différent de 0 : c'est un échec. Un script ou une CI s'arrête ici.`, 'cli');
      X.act = null; all(X, c); X.done(c.title, c.text);
    }
    // Ce qui reste à montrer
    const end = F.chapters[F.chapters.length - 1], n = ctx.waiting ? 0 : settle(X, end, ctx.after, 0.1, 0.6);
    if (n && ctx.cmd) F.untold = `${n} objet${n > 1 ? 's' : ''}`;
    X.act = null;
    if (X.left && ctx.cmd) end.print(X.left, 0.3, 0.95);
    if (!F.done) F.done = [end.title, end.text];
    F.home = [G.hosts.length > 1 ? [9.5, 4.6, 0.8] : [9.5, 5, 0.8], 720];
    return F;
  }

  return { film, SAY, TOURS };
})();
