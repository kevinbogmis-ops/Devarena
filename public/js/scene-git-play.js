// ==========================================================================
// DEVARENA - SCÈNE VIVANTE GIT : CE QUE L'APPRENANT PEUT TOUCHER
// Fiches des objets, explication des morceaux de la commande, essais libres
// (la commande est jouée sur une copie de l'état : la leçon ne bouge pas).
// Les réponses des essais libres sont simulées, au format de Git.
// Dépend de scene3d.js, scene-git.js et scene-git-films.js.
// ==========================================================================

function createGitScene(root, lesson, hooks = {}) {
  const W = GitWorld, copy = o => JSON.parse(JSON.stringify(o));
  const L = W.plan(lesson), G = W.geometry(L);
  let world = null, last = null;

  // --- État avant la première étape : la leçon ne donne que l'état d'après ---
  function beforeOf(i) {
    if (i > 0) return lesson.steps[i - 1].state;
    const b = copy(lesson.steps[0].state), p = W.parse(lesson.steps[0].cmd), name = p.get('-c');
    if (p.verb === 'switch' && name) { delete b.refs[name]; b.head = 'main'; }
    return b;
  }

  // --- Un petit Git, pour les essais libres ---
  const byId = (s, id) => [...s.commits, ...(s.more || [])].find(c => c.id === id);
  const short = id => {
    // Fin de l'identifiant court : celle des vraies sorties de la leçon quand on la connaît
    const real = lesson.steps.flatMap(s => s.out || []).join(' ').match(new RegExp(`\\b${id}[0-9a-f]{3}`));
    return real ? real[0] : id + [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 4096, 7).toString(16).padStart(3, '0');
  };
  function freshId(s, seed) {
    let n = [...seed].reduce((h, c) => (h * 33 + c.charCodeAt(0)) % 65536, 5381 + s.commits.length * 977), id;
    do { id = n.toString(16).padStart(4, '0'); n = (n * 31 + 7) % 65536; } while (L.meta.has(id) || byId(s, id) || (s.lost || []).includes(id) || /^\d+$/.test(id));
    return id;
  }
  const clean = s => s.work.every(f => f.s === 'ok' || f.s === 'ignored' || f.s === 'new') && !s.index.length && !(s.del || []).length;
  const ahead = (s, a, b) => { const h = W.history(s, b); return [...W.history(s, a)].filter(id => !h.has(id)); }; // commits de a absents de b
  // Place HEAD sur un commit et réécrit les fichiers suivis
  function land(s, id) {
    const files = (byId(s, id) || {}).files || [], keep = s.work.filter(f => (f.s === 'new' || f.s === 'ignored') && !files.includes(f.name));
    s.work = [...files.map(name => ({ name, s: 'ok' })), ...keep];
    s.index = [];
    delete s.del;
  }
  // Les commits qu'aucune étiquette n'atteint passent à l'arrière-plan, et reviennent si besoin
  function sweep(s) {
    const seen = new Set(Object.values(s.refs).concat(W.headId(s) || []).flatMap(id => [...W.history({ commits: [...s.commits, ...(s.lost || []).map(q => L.meta.get(q) || kept.get(q))] }, id)]));
    const all = [...s.commits, ...(s.lost || []).map(q => L.meta.get(q) || kept.get(q))];
    s.commits = all.filter(c => seen.has(c.id));
    const lost = all.filter(c => !seen.has(c.id)).map(c => { kept.set(c.id, c); return c.id; });
    if (lost.length) s.lost = lost; else delete s.lost;
  }
  const kept = new Map(); // commits d'essai mis de côté : leur contenu n'est pas dans la leçon

  const nothing = s => ['On branch ' + s.head, 'nothing to commit, working tree clean'];
  function simulate(cmd, before) {
    const p = W.parse(cmd), s = copy(before), at = W.headId(s), a = p.args[0], done = (...out) => ({ after: s, out });
    const move = id => { if (s.head) s.refs[s.head] = id; else s.at = id; };
    const add = (msg, parents, files, lane = s.head === 'main' ? 0 : L.lanes - 1) => { const c = { id: freshId(s, msg), msg, lane, parents, files }; s.commits.push(c); kept.set(c.id, c); move(c.id); return c; };
    const tracked = () => s.work.filter(f => f.s === 'ok' || f.s === 'mod').map(f => f.name);
    const stat = n => ` ${n} file${n > 1 ? 's' : ''} changed, ${n} insertion${n > 1 ? 's' : ''}(+)`;
    if (p.verb === 'add') { s.index = [...new Set([...s.index, a])]; return done(); }
    if (p.verb === 'restore') {
      if (p.get('--staged')) s.index = s.index.filter(n => n !== a); else s.work.find(f => f.name === a).s = 'ok';
      return done();
    }
    if (p.verb === 'commit') {
      const empty = p.get('--allow-empty'), n = s.index.length + (s.del || []).length, msg = p.get('-m');
      if (!n && !empty) return done(...(s.work.some(f => f.s === 'mod') ? ['On branch ' + s.head, 'Changes not staged for commit:', '\tmodified:   ' + s.work.find(f => f.s === 'mod').name, 'no changes added to commit (use "git add" and/or "git commit -a")'] : s.work.some(f => f.s === 'new') ? ['On branch ' + s.head, ...(at ? [] : ['Initial commit']), 'Untracked files:', '\t' + s.work.find(f => f.s === 'new').name, 'nothing added to commit but untracked files present (use "git add" to track)'] : nothing(s)));
      s.work.forEach(f => { if (s.index.includes(f.name)) f.s = 'ok'; });
      s.index = [];
      delete s.del;
      const c = add(msg, at ? [at] : [], tracked());
      return done(`[${s.head}${at ? '' : ' (root-commit)'} ${short(c.id)}] ${msg}`, ...(empty ? [] : [stat(n)]));
    }
    if (p.verb === 'switch') {
      const fresh = p.get('-c'), to = fresh || a;
      if (fresh) { s.refs[to] = at; s.head = to; return done(`Switched to a new branch '${to}'`); }
      if (!s.refs[to]) return done(`fatal: invalid reference: ${to}`);
      s.head = to;
      delete s.at;
      if (s.refs[to] !== at) land(s, s.refs[to]);
      return done(`Switched to branch '${to}'`);
    }
    if (p.verb === 'branch') {
      const id = s.refs[a], force = p.get('-D');
      if (!force && !W.history(s, at).has(id)) return done(`error: the branch '${a}' is not fully merged`, `hint: If you are sure you want to delete it, run 'git branch -D ${a}'`);
      delete s.refs[a];
      sweep(s);
      return done(`Deleted branch ${a} (was ${short(id)}).`);
    }
    if (p.verb === 'merge') {
      if (p.get('--abort')) { land(s, at); return done(); }
      const tip = s.refs[a], mine = byId(s, at).files || [], theirs = byId(s, tip).files || [];
      if (W.history(s, at).has(tip)) return done('Already up to date.');
      if (W.history(s, tip).has(at)) { move(tip); land(s, tip); return done(`Updating ${short(at)}..${short(tip)}`, 'Fast-forward'); }
      const c = add(`Merge branch '${a}'`, [at, tip], [...new Set([...mine, ...theirs])]);
      land(s, c.id);
      return done('Merge made by the \'ort\' strategy.');
    }
    if (p.verb === 'reset') {
      const back = /@\{1\}/.test(a), to = back ? s.undo : byId(s, at).parents[0];
      s.undo = at;
      move(to);
      sweep(s);
      if (!p.get('--hard')) { s.index = []; s.work.forEach(f => { if (f.s === 'ok') f.s = 'mod'; }); return done('Unstaged changes after reset:', ...s.work.filter(f => f.s === 'mod').map(f => 'M\t' + f.name)); }
      land(s, to);
      return done(`HEAD is now at ${short(to)} ${byId(s, to).msg}`);
    }
    if (p.verb === 'stash') { s.stash = s.work.filter(f => f.s === 'mod').map(f => f.name); s.work.forEach(f => { if (f.s === 'mod') f.s = 'ok'; }); s.index = []; return done(`Saved working directory and index state WIP on ${s.head}: ${short(at)} ${byId(s, at).msg}`); }
    if (p.verb === 'stash pop') { s.stash.forEach(n => { s.work.find(f => f.name === n).s = 'mod'; }); const n = s.stash; delete s.stash; return done('On branch ' + s.head, 'Changes not staged for commit:', ...n.map(f => '\tmodified:   ' + f), 'Dropped refs/stash@{0}'); }
    if (p.verb === 'fetch' || p.verb === 'pull') {
      const tip = s.gh.refs.main, old = s.refs['origin/main'], url = 'https://github.com/' + s.gh.name, out = tip === old ? [] : ['From ' + url, `   ${short(old)}..${short(tip)}  main       -> origin/main`];
      s.commits.push(...(s.more || []));
      delete s.more;
      s.refs['origin/main'] = tip;
      if (p.verb === 'fetch') return done(...out);
      if (W.history(s, at).has(tip)) return done(...out, 'Already up to date.');
      move(tip);
      land(s, tip);
      return done(...out, `Updating ${short(at)}..${short(tip)}`, 'Fast-forward');
    }
    if (p.verb === 'push') {
      const url = 'To https://github.com/' + s.gh.name + '.git', old = s.gh.refs[s.head];
      if (old && !W.history(s, at).has(old)) return done(url, ` ! [rejected]        ${s.head} -> ${s.head} (fetch first)`, `error: failed to push some refs to '${url.slice(3)}'`);
      s.remote = [...new Set([...s.remote, ...W.history(s, at)])];
      s.gh.refs[s.head] = at;
      s.refs['origin/' + s.head] = at;
      return done(url, old ? `   ${short(old)}..${short(at)}  ${s.head} -> ${s.head}` : ` * [new branch]      ${s.head} -> ${s.head}`);
    }
    return done();
  }

  // --- Les essais proposés. « on » : l'objet dont la fiche les propose aussi ---
  const QUIET = /-(9|12|13|25|27|28|29|30|31|36|18)$/; // leçons où un commit d'essai brouillerait le sujet
  function choices(s, ctx) {
    if (!s.repo || ctx.idle && ctx.waiting || QUIET.test(lesson.id)) return [];
    const list = [], put = (label, cmd, on) => list.push({ label, cmd, on }), at = W.headId(s), dirty = s.work.filter(f => f.s === 'mod' || f.s === 'new' && s.commits.length < 2).filter(f => !f.name.endsWith('/') && f.name !== '.env' && f.name !== 'debug.log');
    if (s.work.some(f => f.s === 'conflict')) { put('Abandonner la fusion', 'git merge --abort'); return list; }
    if (lesson.id === 'git-16' && (!clean(s) || s.commits.length < 4)) return list; // fusion en cours : on ne sort pas du sujet
    const room = !at || L.cols > Math.max(...[...W.history(s, at)].map(id => L.col.get(id) ?? -1)) + 1 && !ctx.free;
    if (s.stash && clean(s)) put('Reprendre le travail mis de côté', 'git stash pop', 'stash');
    if (s.index.length && room) put('Commiter ce qui est préparé', 'git commit -m "Essai"', 'x:' + s.index[0]);
    if (s.index.length && at) put(`Sortir ${s.index[0]} de l'index`, `git restore --staged ${s.index[0]}`, 'x:' + s.index[0]);
    const free = dirty.filter(f => !s.index.includes(f.name));
    if (free.length) {
      put(`Préparer ${free[0].name}`, `git add ${free[0].name}`, 'w:' + free[0].name);
      if (!s.index.length) put('Commiter sans rien préparer', 'git commit -m "Essai"');
      if (free[0].s === 'mod') { if (L.stash) put('Mettre de côté', 'git stash', 'w:' + free[0].name); put(`Jeter les changements de ${free[0].name}`, `git restore ${free[0].name}`, 'w:' + free[0].name); }
    }
    if (!at || !s.head || !clean(s)) return list;
    const locals = Object.keys(s.refs).filter(n => !W.isTag(n) && !W.isTrack(n)), others = locals.filter(n => n !== s.head), gh = s.gh, origin = s.refs['origin/main'];
    if (gh && gh.link && origin && s.head === 'main') {
      if (gh.refs.main !== origin && (s.more || []).some(c => c.id === gh.refs.main)) { put('Demander les nouveautés', 'git fetch', 'gh'); if (!ahead(s, at, gh.refs.main).length) put('Récupérer et fusionner', 'git pull', 'gh'); }
      if (ahead(s, at, gh.refs.main).length && !/-24$/.test(lesson.id)) put('Envoyer en ligne', 'git push', 'gh');
      if (gh.refs.main === origin && ahead(s, origin, at).length && !ahead(s, at, origin).length) put('Rattraper origin/main', 'git merge origin/main', 'r:origin/main');
    }
    others.forEach(n => {
      put(`Passer sur ${n}`, `git switch ${n}`, 'r:' + n);
      const more = ahead(s, s.refs[n], at).length, split = ahead(s, at, s.refs[n]).length;
      if (more && (!split || room) && lesson.id !== 'git-16' && lesson.id !== 'git-35') put(`Fusionner ${n}`, `git merge ${n}`, 'r:' + n);
      if (n !== 'main') put(`Supprimer ${n}`, `git branch -d ${n}`, 'r:' + n);
    });
    if (s.undo && (s.lost || []).includes(s.undo)) put('Revenir en arrière', 'git reset --hard HEAD@{1}', 'c:' + s.undo);
    if (others.length < 2 && !s.refs.essai) put('Créer une branche', 'git switch -c essai', 'r:' + s.head);
    if (room) put('Faire un commit vide', 'git commit --allow-empty -m "Essai"');
    if (L.lost && !s.undo && byId(s, at).parents.length === 1 && !s.lost && !(gh && lesson.id === 'git-8')) put('Reculer d\'un commit', 'git reset --hard HEAD~1', 'c:' + at);
    return list;
  }
  const tries = (state, ctx) => choices(state, ctx).slice(0, 4).map(({ label, cmd }) => ({ label, cmd }));

  // --- La commande, morceau par morceau ---
  const VERBS = {
    init: 'Transforme le dossier courant en dépôt Git.', status: 'Compare ton dossier, l\'index et le dernier commit.', add: 'Copie le contenu actuel d\'un fichier dans l\'index.', commit: 'Enregistre ce qui est dans l\'index.', diff: 'Montre les différences, ligne par ligne.', rm: 'Supprime un fichier et prépare cette suppression.', mv: 'Renomme ou déplace un fichier, et le prépare.',
    restore: 'Remet un fichier dans une version connue.', log: 'Remonte l\'historique, de parent en parent.', show: 'Affiche un objet : commit ou étiquette.', tag: 'Liste ou pose des étiquettes de version.', reflog: 'Affiche les positions successives de `HEAD`, sur ta machine.', blame: 'Donne, pour chaque ligne, le dernier commit qui l\'a touchée.', switch: 'Te place sur une autre branche.', branch: 'Liste, crée ou supprime des branches.',
    merge: 'Amène dans ta branche ce qu\'une autre a de plus.', rebase: 'Rejoue tes commits sur une autre base.', 'cherry-pick': 'Copie un commit précis sur ta branche.', revert: 'Crée un commit qui fait l\'inverse d\'un autre.', reset: 'Déplace ta branche sur un autre commit.', stash: 'Range les changements en cours à part.', 'stash list': 'Liste ce qui est de côté.', 'stash pop': 'Remet le dernier rangement et le retire de la réserve.',
    remote: 'Liste les dépôts distants connus.', 'remote add': 'Donne un nom à l\'adresse d\'un dépôt distant.', 'remote set-url': 'Change l\'adresse d\'un dépôt distant.', clone: 'Copie un dépôt distant entier sur ta machine.', push: 'Envoie tes commits vers un dépôt distant.', fetch: 'Récupère les nouveautés sans toucher à ton travail.', pull: 'Récupère les nouveautés, puis les intègre à ta branche.',
    'bisect start': 'Commence la recherche d\'un commit fautif.', 'bisect good': 'Le commit testé marche.', 'bisect bad': 'Le commit testé est cassé.', 'bisect reset': 'Termine la recherche et te ramène sur ta branche.', 'cat-file': 'Affiche un objet brut du dépôt.', config: 'Lit ou écrit un réglage.', '--version': 'Affiche la version installée.'
  };
  function optionHelp(o, p) {
    const v = String(o.v), verb = p.verb;
    const own = {
      'add -p': 'Morceau par morceau (`patch`) : tu choisis ce qui est préparé.', 'cat-file -p': 'Affiche le contenu sous une forme lisible (`pretty`).', 'add -h': 'Un résumé des options, dans le terminal.',
      'tag -a': 'Étiquette annotée : elle a un auteur, une date et un message.', 'tag -m': 'Le message de l\'étiquette.', 'branch -v': 'Ajoute l\'identifiant et le message du dernier commit.', 'remote -v': 'Ajoute les adresses.',
      'restore --staged': 'Agit sur l\'index, pas sur ton fichier.', 'diff --staged': 'Compare l\'index avec le dernier commit, au lieu de ton dossier avec l\'index.', 'log --all': 'Part de toutes les étiquettes, pas seulement de ta branche.', 'log -S': `Seulement les commits qui ont ajouté ou retiré \`${v}\`.`, 'commit -S': 'Signe le commit avec ta clé.',
      'merge --abort': 'Annule la fusion en cours et remet tout comme avant.', 'push --delete': 'Supprime la branche en ligne.'
    }[`${verb} ${o.k}`];
    return own || {
      '-m': 'Le message du commit : ce que le changement apporte, en une phrase.', '-am': '`-a` prépare tous les fichiers déjà suivis, `-m` donne le message.', '--amend': 'Remplace le dernier commit au lieu d\'en ajouter un.', '--no-edit': 'Garde le message tel quel.', '--allow-empty': 'Accepte un commit sans aucun changement.',
      '-s': 'Affichage court : un fichier par ligne.', '--cached': 'Seulement dans l\'index : le fichier reste sur ton disque.', '--oneline': 'Un commit par ligne.', '-1': 'Un seul commit, le dernier.', '--graph': 'Dessine les branches avec des caractères.', '--stat': 'Les fichiers touchés, sans le détail des lignes.',
      '-c': `Crée la branche \`${v}\` avant de s'y placer.`, '--merged': 'Seulement les branches déjà contenues dans la tienne.', '-d': 'Supprime la branche, si elle est fusionnée.', '-D': 'Supprime la branche, même si elle n\'est pas fusionnée.', '-u': 'Retient la destination : ensuite, `git push` suffira.', '--prune': 'Retire les repères des branches supprimées en ligne.',
      '--force-with-lease': 'Remplace la branche en ligne, sauf si quelqu\'un y a poussé depuis ta dernière synchronisation.', '-i': 'Interactif : tu décides du sort de chaque commit.', '--soft': 'Déplace la branche seulement. L\'index et le dossier restent.', '--hard': 'Déplace la branche, et remet l\'index et le dossier comme dans ce commit.',
      '--global': 'Pour tous tes projets sur cette machine.', '--list': 'Affiche tous les réglages.', '--show-origin': 'Ajoute le fichier d\'où vient chaque réglage.'
    }[o.k];
  }
  function argHelp(t, p, n) {
    if (/^https:|^git@/.test(t)) return t.startsWith('git@') ? 'L\'adresse du dépôt, en SSH.' : 'L\'adresse du dépôt, en HTTPS.';
    if (/\.\./.test(t)) return 'Une plage : ce qui est accessible depuis la fin, mais pas depuis le début.';
    if (t === 'HEAD') return 'Le commit où tu te trouves.';
    if (/^HEAD~(\d)/.test(t)) return `${t.slice(5)} commit${t.slice(5) > 1 ? 's' : ''} avant celui où tu te trouves.`;
    if (/^HEAD@/.test(t)) return `La position de \`HEAD\` il y a ${t.match(/\d+/)[0]} mouvement${t.match(/\d+/)[0] > 1 ? 's' : ''}, d'après le journal.`;
    if (/^HEAD\^\{tree\}/.test(t)) return 'Le dossier rangé dans le commit courant.';
    if (/^HEAD:/.test(t)) return 'Le fichier, tel qu\'il est dans le commit courant.';
    if (t === '.') return 'Le dossier courant et tout ce qu\'il contient.';
    if (t === 'origin') return 'Le nom habituel du dépôt distant.';
    if (t === 'upstream') return 'Le nom habituel de l\'original, quand on travaille depuis un fork.';
    if (W.isTag(t)) return 'Le nom de la version.';
    if (W.isTrack(t)) return 'Ton repère local : la position de cette branche lors de la dernière synchronisation.';
    if (/^(switch|merge|branch|rebase|cherry-pick|push)$/.test(p.verb)) return 'Le nom de la branche.';
    if (p.verb === 'config') return n ? 'La valeur.' : 'Le nom du réglage.';
    if (/^(add|restore|rm|mv|blame|diff)$/.test(p.verb)) return p.verb === 'mv' && n ? 'Le nouveau nom.' : 'Le fichier visé.';
    return undefined;
  }
  // « Rejouer sans » : la même commande, privée d'une option dont l'absence se voit
  function dropFor(o, p, ctx) {
    if (ctx.free) return null;
    const cmd = ctx.cmd.replace(' ' + o.raw.join(' '), ''), before = ctx.before, after = copy(ctx.after);
    if (p.verb === 'switch' && o.k === '-c') return { cmd: `git switch ${o.v}`, before, after: copy(before), out: [`fatal: invalid reference: ${o.v}`] };
    if (p.verb === 'reset' && o.k === '--soft') { after.index = []; return { cmd, before, after, out: ['Unstaged changes after reset:', ...after.work.filter(f => f.s === 'mod').map(f => 'M\t' + f.name)] }; }
    if (p.verb === 'fetch' && o.k === '--prune') return { cmd, before, after: copy(before), out: [] };
    if (p.verb === 'rm' && o.k === '--cached') { after.work = after.work.filter(f => f.name !== p.args[0]); return { cmd, before, after, out: ctx.out }; }
    return null;
  }
  const TOOLS = { // les quelques commandes qui ne sont pas git
    'ssh-keygen': 'Fabrique une paire de clés.', '-t ecdsa': 'Le type de clé.', '-b 384': 'Sa taille, en bits.', '-C "ada@example.com"': 'Un commentaire, pour la reconnaître plus tard.', 'ssh-add': 'Confie une clé privée à l\'agent.', 'ssh': 'Ouvre une connexion SSH.', '-T': 'Sans terminal : on veut seulement tester l\'identité.', 'git@github.com': 'L\'utilisateur `git` sur GitHub. C\'est ta clé qui dit qui tu es.',
    'cat': 'Affiche le contenu d\'un fichier.', 'cd': 'Change de dossier.', 'chmod': 'Change les droits d\'un fichier.', '+x': 'Ajoute le droit de l\'exécuter.', 'python3': 'Lance un programme Python.', 'gh auth login': 'GitHub CLI : ouvre la connexion à ton compte.'
  };
  function words(cmd, ctx) {
    const p = W.parse(cmd);
    if (p.tool !== 'git') {
      if (p.tool === 'eval') return [];
      const cut = cmd.match(/gh auth login|-t ecdsa|-b 384|-C "[^"]*"|\S+/g) || [];
      return cut.map(text => ({ text, help: TOOLS[text] }));
    }
    let n = 0;
    return p.words.map(w => {
      const text = w.raw.join(' ');
      if (w.verb) return { text, help: VERBS[p.verb] };
      if (w.k) return { text, short: w.k, help: optionHelp(w, p), drop: dropFor(w, p, ctx) };
      return { text, help: argHelp(text.replace(/^["']|["']$/g, ''), p, n++) };
    });
  }

  // --- Les fiches ---
  const FILE = {
    new: ['Git le voit, mais ne le suit pas encore.', n => `git add ${n}`], mod: ['Il a changé depuis la dernière version que Git connaît.', n => `git diff ${n}`], ok: ['Identique à la version du dernier commit.', n => `git log --oneline -- ${n}`],
    conflict: ['Deux versions s\'y trouvent, séparées par des marqueurs. À toi de choisir, puis `git add`.', () => 'git status'], ignored: ['Écarté par le `.gitignore`. Il reste sur ton disque, et n\'ira dans aucun commit.', n => `git check-ignore -v ${n}`]
  };
  function info(id, film, end) {
    world = film.world;
    const S = world, now = film.after || (last || {}).after, i = id.indexOf(':'), k = i < 0 ? id : id.slice(0, i), n = id.slice(i + 1);
    const acts = end && now ? choices(now, last || {}).filter(t => t.on === id || k === 'mr' && t.on === 'gh').slice(0, 3).map(({ label, cmd }) => ({ label, cmd })) : [];
    const card = (title, text, code) => ({ title, text, code, tries: acts });
    const list = a => a.length ? a.map(f => `\`${f}\``).join(', ') : 'aucun fichier';
    if (k === 'w') {
      const f = S.files.find(x => x.name === n), s = (end ? f.now || f.was : f.was || f.now), [text, code] = FILE[s];
      return card(n, S.repo ? text + (s === 'mod' && S.index.some(x => x.name === n && x.now) ? ' Une copie est déjà dans l\'index.' : '') : 'Un fichier sur ton disque, que rien ne surveille pour l\'instant.', S.repo ? code(n) : 'ls');
    }
    if (k === 'x') { const x = S.index.find(q => q.name === n); return x.del ? card(`Suppression de ${n}`, 'Préparée dans l\'index. Au prochain commit, le fichier ne fera plus partie du projet.', 'git status -s') : card(`${n}, dans l'index`, 'Une copie prise au moment du `git add`. Si tu modifies le fichier ensuite, cette copie ne change pas.', 'git diff --staged'); }
    if (k === 'c' || k === 'm') {
      const cid = k === 'c' ? n : n.split(':')[1], c = S.all.get(cid) || L.meta.get(cid), ps = c.parents || [], lost = (S.commits.find(q => q.id === cid) || {}).lost;
      return card(`Commit ${cid}`, `« ${c.msg} ». Il contient ${list(c.files || [])}. ` + (ps.length > 1 ? `Deux parents, ${ps.map(q => `\`${q}\``).join(' et ')} : c'est une fusion.` : ps.length ? `Son parent est \`${ps[0]}\`.` : 'C\'est le premier : il n\'a pas de parent.') + (k === 'm' ? ' Cet exemplaire est sur GitHub.' : lost ? ' Plus aucune étiquette n\'y mène, mais le journal s\'en souvient.' : c.signed ? ' Il est signé.' : ''), k === 'm' ? 'git fetch' : `git show ${short(cid)}`);
    }
    if (k === 'r') {
      const r = S.refs.find(q => q.name === n), at = r.now || r.was;
      if (W.isTag(n)) return card('Version ' + n, `Posée sur \`${at}\`. Contrairement à une branche, elle ne bouge plus.`, `git show ${n}`);
      if (W.isTrack(n)) return card(n, `Un souvenir : la position de \`${n.replace(/^\w+\//, '')}\` ${n.startsWith('upstream') ? 'dans l\'original' : 'sur GitHub'} lors de ta dernière synchronisation. Seul un échange avec le dépôt en ligne la déplace.`, 'git fetch');
      return card('Branche ' + n, `Un nom posé sur le commit \`${at}\`. ${S.head.now === n ? 'Tu es dessus (`HEAD`) : elle avancera à ton prochain commit.' : 'Tu n\'es pas dessus : tes commits ne la déplacent pas.'}`, 'git branch -v');
    }
    if (k === 'mr') { const [key, ...rest] = n.split(':'), b = rest.join(':'); return W.isTag(b) ? card(`${b}, en ligne`, 'La version, visible par tout le monde sur la page du dépôt.', 'git ls-remote --tags origin') : card(`${b}, en ligne`, `La vraie branche, celle de ${(S.sites.find(s => s.key === key) || {}).name}. Ton dépôt n'en a qu'une copie, \`${key === 'up' ? 'upstream' : 'origin'}/${b}\`, mise à jour à chaque synchronisation.`, `git ls-remote ${key === 'up' ? 'upstream' : 'origin'}`); }
    if (k === 'link') { const s = S.sites.find(q => q.key === n), name = n === 'up' ? 'upstream' : 'origin'; return card(name, `Un raccourci vers ${s.name || 'le dépôt en ligne'}${s.link === 'ssh' ? ', par SSH : ta clé prouve ton identité' : ''}. Rien n'y circule tant que tu ne lances pas \`fetch\`, \`pull\` ou \`push\`.`, 'git remote -v'); }
    if (k === 'k') return {
      token: card('Le jeton', 'Il remplace le mot de passe. Rangé dans le coffre de ton système, il a une date de fin et des droits limités.', 'gh auth status'), priv: card('La clé privée', 'Elle ne quitte jamais ta machine. Si quelqu\'un la copie, retire tout de suite la clé publique de ton compte.', 'ls ~/.ssh'), pub: card('La clé publique', 'Tu peux la donner à tout le monde : elle sert à vérifier, pas à se connecter.', 'cat ~/.ssh/id_ecdsa.pub'),
      agent: card('L\'agent SSH', 'Un petit programme qui garde ta clé ouverte en mémoire et signe à ta place.', 'ssh-add -l'), hub: card('Ta clé publique, chez GitHub', 'Elle permet à GitHub de vérifier que tu possèdes la clé privée.', 'ssh -T git@github.com')
    }[n];
    if (k === 'obj') { if (n === 'tree') return card('Le tree ' + S.open.treeId, 'Un dossier, vu par Git : une liste de noms et, pour chacun, la clé de son contenu.', 'git cat-file -p HEAD^{tree}'); const b = S.open.blobs[Number(n.slice(-1))]; return card(`Le blob ${b[0]}`, `Le contenu de \`${b[1]}\`, sans son nom. Deux fichiers identiques partagent le même blob.`, `git cat-file -p HEAD:${b[1]}`); }
    return {
      cli: card('Ton terminal', 'Git est un programme installé sur ta machine. Presque tout ce qu\'il fait se passe ici, sans connexion.', 'git status'),
      work: card('Ton dossier', 'Tes vrais fichiers, ceux que ton éditeur ouvre. Git y remet la version du commit où tu te places.', 'git status'),
      index: card('L\'index', 'La zone de préparation. Ce qui s\'y trouve partira dans le prochain commit, et rien d\'autre.', 'git diff --staged'),
      repo: card('Le dépôt local', 'Tout l\'historique, dans le dossier caché `.git`. Tu l\'as en entier, même hors connexion.', 'git log --oneline --graph --all'),
      gh: card('GitHub', 'Un dépôt en ligne, partagé. Il ne change que lorsque quelqu\'un pousse ou clique sur le site.', 'git remote -v'), up: card('Le dépôt d\'origine', 'Celui de l\'équipe. Tu peux le lire ; pour y proposer un changement, il faut une Pull Request.', 'git fetch upstream'),
      head: card('HEAD', 'L\'endroit où tu te trouves. Détaché : posé directement sur un commit, sans branche. Un commit fait ici n\'aurait pas d\'étiquette.', 'git switch main'),
      config: card('~/.gitconfig', S.config.length ? `Tes réglages, pour tous tes projets : ${S.config.map(c => `\`${c}\``).join(', ')}.` : 'Encore vide. Git y notera ton nom, ton e-mail et tes préférences.', 'git config --global --list'),
      stash: card('La réserve', 'Des changements mis de côté avec `git stash`. Ils n\'appartiennent à aucune branche.', 'git stash list'),
      hook: card('Le hook pre-commit', 'Un script que Git lance avant chaque commit. S\'il se termine en erreur, le commit est refusé. Il n\'est pas partagé par `git push`.', 'cat .git/hooks/pre-commit'),
      pr: card('La Pull Request', 'Une demande : « voici mes commits, relisez-les avant de les fusionner dans main ». Elle vit sur GitHub, pas dans Git.', 'gh pr view'),
      issue: card('L\'issue', 'Un problème ou une idée à suivre, avec un numéro. `Closes #12` dans une Pull Request la ferme à la fusion.', 'gh issue view 12')
    }[id] || null;
  }

  const decor = {
    film(ctx) { last = ctx; const f = GitFilms.film(ctx, L, G); f.after = ctx.after; world = f.world; return f; },
    draw: W.draw, view: W.view, spot: id => G.spot(id, world), info, words, tries, simulate
  };
  const player = root && Scene3d.createPlayer(root, decor, hooks);

  // Le contexte d'une étape. waiting : la commande n'est pas encore tapée
  function context(i, waiting) {
    const s = lesson.steps[i], before = beforeOf(i);
    if (waiting) return { i, cmd: null, out: [], before, after: before, idle: true, waiting: true };
    const idle = !s.cmd && JSON.stringify(before) === JSON.stringify(s.state);
    return { i, cmd: s.cmd || null, out: s.out || [], before, after: s.state, idle };
  }

  return {
    live: true, decor, context, player,
    // mode : 'wait' (commande à taper), 'play' (joue le film), 'end' (étape déjà vue)
    step(i, mode, typed) { player.show({ ...context(i, mode === 'wait'), shown: typed }, mode === 'play' && !sceneMotionOff() ? 'play' : 'end'); },
    stop() { if (player) player.stop(); }
  };
}
