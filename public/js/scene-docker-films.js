// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LES FILMS DOCKER
// Un film par famille de commandes (run, build, ps, exec, compose...). Chaque film
// lit la commande tapée, l'état avant/après et la vraie sortie de la leçon.
// Dépend de scene3d.js et scene-docker.js.
// ==========================================================================

const DockerFilms = (() => {
  const D = DockerWorld;
  const short = (s, n = 34) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const programOf = c => {
    if (c.args && c.args.length) return c.args[0];
    return { nginx: 'nginx', redis: 'redis-server', postgres: 'postgres', registry: 'registry', 'hello-world': 'hello', 'web-health': 'nginx' }[D.repo(c.image)] || 'le programme';
  };

  // --- Le monde du film : tous les objets d'avant et d'après, chacun à sa place ---
  function world(ctx, L, G) {
    const { before, after } = ctx, inAfter = (list, n) => (list || []).includes(n);
    const union = (a, b) => [...new Set([...(a || []), ...(b || [])])];
    const names = union(before.containers.map(c => c.name), after.containers.map(c => c.name));
    const containers = names.map(n => {
      const a = after.containers.find(c => c.name === n), c = a || before.containers.find(x => x.name === n);
      return dress({ ...c, slot: L.slot.get(n) ?? L.temp[ctx.i] ?? 0, base: a ? 1 : 0 });
    });
    const aliases = [...L.alias.keys()];
    const images = union(before.images, after.images).map(n => image(n, G, inAfter(after.images, n) ? 1 : 0, L));
    const stored = union((before.registry || []).filter(D.isLocal), (after.registry || []).filter(D.isLocal)).map(name => ({ name, base: inAfter(after.registry, name) ? 1 : 0 }));
    return {
      containers, images, stored, aliases,
      volumes: union(before.volumes, after.volumes).map(name => ({ name, slot: L.volume.get(name) || 0, base: inAfter(after.volumes, name) ? 1 : 0, full: true })),
      networks: union(before.networks, after.networks).map(n => ({ name: D.netName(n), note: n.split(' ').slice(1).join(' '), base: inAfter(after.networks, n) ? 1 : 0 }))
    };
  }
  function dress(c) {
    const data = c.data || '';
    return {
      ...c, run: c.status !== 'exited', nets: (c.nets || []).map(D.netName),
      limits: c.limits || (/^limite (.*)/.exec(data) || [])[1] || '', health: (/(?:santé|healthcheck) : ([\wéè]+)/.exec(data) || [])[1] || '',
      readonly: c.readonly || (c.opts || []).includes('lecture seule')
    };
  }
  function image(name, G, base, L) {
    const alias = L.alias.has(name), info = D.layersOf(L.alias.get(name) || name);
    return { name, slot: G.shelf(name), base, alias, count: info.colors.length, colors: info.colors, known: info.known, own: info.own || 0 };
  }

  // --- Le tournage ---
  function film(ctx, L, G) {
    const F = new Scene3d.Film(), S = world(ctx, L, G), p = D.parse(ctx.cmd), out = ctx.out || [];
    Object.assign(F, { plan: L, geo: G, world: S, src: {}, i: ctx.i, parsed: p });
    const box = n => S.containers.find(c => c.name === n);
    const X = { F, S, L, G, p, out, ctx, box };
    // Un chapitre où le moteur travaille
    X.work = (...a) => { const c = F.chapter(...a); c.engine = true; return c; };
    if (!ctx.cmd) lecture(X);
    else pick(X);
    if (!F.chapters.length) F.chapter(1, 'La commande est exécutée', 'Lis sa sortie dans le terminal, sous le dessin.', null);
    if (!F.done) F.done = [F.chapters[F.chapters.length - 1].title, F.chapters[F.chapters.length - 1].text];
    return F;
  }

  function pick(X) {
    const { p } = X;
    const table = {
      run: runFilm, 'compose run': composeRun, start: startFilm, stop: stopFilm, kill: stopFilm, rm: rmFilm, 'container prune': pruneFilm,
      ps: psFilm, 'compose ps': psFilm, logs: logsFilm, 'compose logs': logsFilm, top: topFilm, stats: statsFilm, port: portFilm, inspect: inspectFilm,
      exec: execFilm, pull: pullFilm, push: pushFilm, tag: tagFilm, 'image ls': imagesFilm, 'image history': historyFilm, history: historyFilm, 'image inspect': historyFilm,
      build: buildFilm, 'buildx build': buildxFilm, 'buildx imagetools': imagetoolsFilm,
      'volume ls': volumesFilm, 'volume inspect': volumesFilm, 'volume rm': volumeRm, 'network ls': networksFilm, 'network create': networkCreate, 'network connect': networkConnect,
      'compose up': composeUp, 'compose down': composeDown, 'compose config': composeConfig, 'compose version': versionFilm, version: versionFilm, cp: cpFilm
    };
    if (p.tool === 'docker') return (table[p.verb] || genericFilm)(X);
    if (p.tool === 'curl') return curlFilm(X);
    if (p.tool === 'sudo') return installFilm(X);
    return fileFilm(X);
  }

  // Le début et la fin de presque toutes les commandes
  function ask({ F, G }, what, title, text) {
    return F.chapter(1.7, title || 'La demande part vers le moteur', text || 'La commande `docker` ne fait rien elle-même : elle transmet ta demande au moteur.', ['left', 520])
      .send(G.toEngine, what, 0.1, 0.8);
  }
  function answer({ F, G, out }, label, title, text, focus = ['left', 520]) {
    return F.chapter(1.7, title, text, focus).send([...G.toEngine].reverse(), label, 0.05, 0.7, 'warm').print(out.length, 0.65, 0.98);
  }

  // --- Une lecture sans commande : on joue la différence entre les deux états ---
  function lecture(X) {
    const { F, S, ctx } = X, b = ctx.before, a = ctx.after;
    if (ctx.idle) { F.chapter(0.01, ctx.waiting ? 'À toi' : 'Observe', ctx.waiting ? 'Tape la commande pour voir ce qu\'elle fait ici. En attendant, touche un objet pour savoir ce que c\'est.' : 'Touche un objet pour savoir ce que c\'est.', null); return; }
    S.images.filter(i => !b.images.includes(i.name) && a.images.includes(i.name)).forEach(i => { F.hub = F.hub || (a.registry || []).length > 0; land(X, i, F.hub); });
    a.containers.forEach(c => { const o = b.containers.find(x => x.name === c.name), w = X.box(c.name); if (!o) birth(X, w, { quick: true }); else if (o.status !== c.status) (c.status === 'exited' ? sleep : wakeUp)(X, w); });
    b.containers.filter(c => !a.containers.some(x => x.name === c.name)).forEach(c => vanish(X, X.box(c.name)));
    if (!F.chapters.length) F.chapter(0.01, 'Observe', 'Touche un objet pour savoir ce que c\'est.', null);
  }

  // --- Images ---
  // Les couches arrivent une à une (depuis Docker Hub, ou depuis un registre local)
  function land(X, im, fromHub, lines = 0) {
    const { F, G, S } = X, n = im.colors.length, reg = S.containers.find(c => c.image.startsWith('registry'));
    const local = D.isLocal(im.name) && reg;
    if (!local) F.hub = F.hub || fromHub;
    F.src[im.name] = local ? G.registry(reg.slot) : fromHub ? [G.hub[0] + 0.6, G.hub[1] + 1, 2.6] : null;
    const c = X.work(2 + Math.min(n, 7) * 0.4, n > 1 && im.known ? `L'image arrive en ${n} couches` : 'L\'image arrive',
      n > 1 ? 'Une image n\'est pas un gros fichier : ce sont des couches empilées, téléchargées séparément. Une couche déjà présente n\'est pas téléchargée deux fois.' : 'L\'image se range sur le disque, en lecture seule. Elle ne fait encore rien : c\'est un modèle.',
      local ? ['c:' + reg.name, 640] : [[(G.ix(im.slot) + G.hub[0]) / 2 + 0.6, -1.2, 0.8], 760]);
    c.send(local ? G.toContainer(reg.slot) : G.toHub, short(im.name), 0, 0.22);
    if (im.alias) { c.set('i:' + im.name, 0, 1, 0.6, 0.9).send([G.registry(reg.slot), [G.ix(im.slot) + 1.1, 2, 1]], 'couches', 0.25, 0.75, 'warm'); } else {
      im.colors.forEach((_, k) => { const a = 0.2 + 0.55 * k / n, b = a + 0.25; c.set(`l:${im.name}:${k}`, 0, 1, a, b).cue('land', b, k); });
      if (!X.ctx.before.images.includes(im.name)) c.set('i:' + im.name, 0, 1, 0.1, 0.2);
    }
    if (lines) c.print(lines, 0.3, 0.97);
    return c;
  }

  function pullFilm(X) {
    const { F, S, p, out } = X, im = S.images.find(i => D.sameImage(i.name, p.args[0]));
    ask(X, 'pull ' + short(p.args[0]));
    const again = X.ctx.before.images.includes(im.name);
    land(X, im, !D.isLocal(im.name), out.length);
    F.done = again ? ['L\'image est de retour', 'N\'importe quelle machine qui joint ce registre peut la récupérer de la même façon.']
      : ['L\'image est sur ta machine', 'Aucun conteneur ne tourne pour autant : télécharger une image ne lance rien. Touche les couches pour en savoir plus.'];
    F.home = ['i:' + im.name, 520];
  }

  function pushFilm(X) {
    const { F, G, S, p, out } = X, reg = S.containers.find(c => c.image.startsWith('registry')), im = S.images.find(i => i.name === p.args[0]);
    ask(X, 'push ' + short(p.args[0]));
    const to = reg ? G.registry(reg.slot) : [G.hub[0], G.hub[1], 2];
    X.work(3, 'Les couches partent vers le registre', 'Le moteur lit l\'adresse au début du nom, `localhost:5000`, et envoie à ce registre les couches qu\'il n\'a pas encore.', ['c:' + (reg || {}).name, 640])
      .glow('i:' + p.args[0], 0, 0.5).send([[G.ix(im.slot) + 1.1, 1.5, 0.8], [G.ix(im.slot) + 1.1, 3, 1.6], to], 'couche', 0.1, 0.65).set('r:' + p.args[0], 0, 1, 0.6, 0.9).cue('land', 0.85, 3).print(out.length, 0.6, 1);
    F.done = ['L\'image est partagée', 'Le registre la garde. Toute machine qui peut le joindre fera `docker pull` avec ce même nom.'];
  }

  function tagFilm(X) {
    const { F, p } = X;
    ask(X, 'tag');
    X.work(2.2, 'Un deuxième nom, pas une deuxième image', 'Le moteur colle une étiquette de plus sur la même pile de couches. Rien n\'est copié, le disque ne se remplit pas.', ['i:' + p.args[0], 460])
      .set('i:' + p.args[1], 0, 1, 0.25, 0.75).cue('land', 0.7, 5).glow('i:' + p.args[0], 0.5, 1);
    F.home = ['i:' + p.args[0], 460];
  }

  function imagesFilm(X) {
    const { F, S } = X, list = S.images.filter(i => i.base);
    ask(X, 'quelles images ?');
    const c = X.work(1 + 0.5 * list.length, 'Le moteur lit son étagère', 'Il parcourt les images rangées sur le disque. Aucune n\'est lancée, elles sont juste là, prêtes à servir.', [[5, 2, 0.6], 560]);
    list.forEach((im, k) => c.glow('i:' + im.name, k / list.length, (k + 1) / list.length).cue('read', k / list.length, k));
    answer(X, list.length + (list.length > 1 ? ' images' : ' image'), 'La liste revient', 'Une ligne par image : son nom, son identifiant et sa taille.');
    F.done = ['Voilà ce qui est rangé sur ta machine', X.p.args[0] ? 'Compare les tailles : l\'image finale ne contient que le nécessaire.' : 'Le nom et le tag se lisent dans la première colonne.'];
  }

  function historyFilm(X) {
    const { F, S, p, out } = X, im = S.images.find(i => D.sameImage(i.name, p.args[0])) || S.images[0], n = im.count;
    const secret = /JETON|jeton/.test(p.raw), leak = secret && /JETON/.test(out.join()), inspect = p.verb === 'image inspect';
    ask(X, short(inspect ? 'détails de ' + im.name : 'historique de ' + im.name));
    const c = X.work(1.4 + n * 0.45, inspect ? 'Le moteur lit la fiche de l\'image' : 'Couche par couche, du haut vers le bas', inspect ? 'À côté des couches, une image garde sa configuration : le programme à lancer, ses arguments par défaut, les variables, l\'utilisateur.' : 'Chaque instruction du Dockerfile a laissé sa trace : la commande exécutée et la taille ajoutée.', ['i:' + im.name, 420]);
    for (let k = 0; k < n; k++) c.cue('read', (k + 0.5) / n, n - k);
    c.glow('i:' + im.name, 0, 1);
    if (leak) c.cue('deny', 0.9);
    answer(X, leak ? 'JETON en clair' : inspect ? 'configuration' : 'historique', leak ? 'Le secret est dedans' : 'La réponse revient', leak ? 'Le jeton fait partie de l\'historique : il voyage avec l\'image, et tous ceux qui la téléchargent peuvent le lire.' : secret ? 'Le compte est à zéro : le jeton n\'apparaît nulle part dans l\'image.' : inspect ? '`ENTRYPOINT` d\'abord, `CMD` ensuite : le programme fixe, puis son argument par défaut. Le conteneur lance les deux bout à bout.' : 'La ligne du haut est la dernière instruction, celle du bas l\'image de départ.');
    F.home = ['i:' + im.name, 420];
  }

  function buildSteps(X) {
    const steps = [], seen = new Set();
    X.out.forEach((l, i) => {
      const m = l.match(/^#\d+ \[(?:([\w/-]+) )?(\d+)\/(\d+)\] (.+)$/);
      if (!m) return;
      const key = (m[1] || '') + m[2];
      if (seen.has(key)) return;
      seen.add(key);
      steps.push({ stage: m[1] || '', k: +m[2], n: +m[3], text: m[4], cached: /CACHED/.test(X.out[i + 1] || ''), line: i });
    });
    return steps;
  }

  function buildFilm(X) {
    const { F, S, G, L, p, out, ctx } = X, name = D.withTag(p.get('-t')), im = S.images.find(i => i.name === name);
    let steps = buildSteps(X);
    const multi = steps.some(s => s.stage === 'build') && !p.get('--target');
    // Pas de détail dans la sortie : on déroule les instructions connues
    if (!steps.length) {
      const known = { 'fuite:1.0': ['FROM alpine:3.20', 'RUN echo "connexion avec $JETON"'], 'propre:1.0': ['FROM alpine:3.20', 'RUN --mount=type=secret'], 'whoami-app:latest': ['FROM alpine:3.20', 'RUN adduser -D appuser'],
        'web-health:latest': ['FROM nginx:1.27'], 'hello:2.0': ['FROM alpine:3.20'] }[name] || ['FROM alpine:3.20'];
      steps = known.map((text, k) => ({ stage: '', k: k + 1, n: known.length, text, cached: false }));
    } else if (steps[0].k > 1) steps.unshift({ stage: '', k: 1, n: steps[0].n, text: 'FROM alpine:3.20', cached: false });
    F.chapter(1.9, 'Le dossier part au moteur', 'Le point à la fin de la commande désigne ce dossier. Le moteur reçoit le Dockerfile et les fichiers dont il a besoin.', [[0.8, 7, 0.4], 520])
      .glow('folder', 0, 0.8).send(G.toFolder, 'build', 0, 0.4).send(G.folderToEngine, 'Dockerfile + fichiers', 0.45, 0.95, 'warm');
    const secret = p.get('--secret'), arg = p.get('--build-arg');
    let target = im, layer = 0;
    if (multi) {
      target = { ...image('build', G, 0, L), name: 'build', slot: im.slot + 1, colors: ['#6d9bc3', '#9d8df1', '#9d8df1', '#9d8df1'], count: 4, known: true, ghost: true, alias: false };
      S.images.push(target);
    }
    if (!ctx.before.images.includes(name)) F.chapters[0].set('i:' + name, 0, 0, 0, 0.01);
    steps.forEach(s => {
      const final = multi && s.stage !== 'build', t = final ? im : target, from = /^FROM/.test(s.text), run = /^RUN/.test(s.text);
      if (final) layer = 0;
      const focus = ['i:' + t.name, 440];
      const title = s.cached ? 'Déjà fait : couche réutilisée' : from ? 'On part d\'une image existante' : run ? 'RUN : une commande dans un conteneur de travail' : /--from=/.test(s.text) ? 'On ne garde que le résultat' : /^COPY/.test(s.text) ? 'COPY : tes fichiers entrent dans l\'image' : 'Une couche de plus';
      const text = s.cached ? 'Rien n\'a changé jusqu\'ici, le moteur reprend la couche du build précédent.'
        : from ? '`' + short(s.text, 60) + '` : ces couches existent déjà, elles sont partagées et non recopiées.'
          : run ? '`' + short(s.text, 70) + '` : le moteur lance la commande, puis garde ce qu\'elle a changé dans une nouvelle couche.'
            : /--from=/.test(s.text) ? 'Le programme compilé passe dans l\'image finale. Le compilateur, lui, reste dans l\'étape précédente.'
              : /^COPY/.test(s.text) ? '`' + short(s.text, 60) + '` : le fichier est copié depuis ton dossier. Cette couche ne contient que lui.'
                : '`' + short(s.text, 60) + '` : le dossier où se placeront les instructions suivantes.';
      const c = X.work(s.cached ? 0.9 : run ? 2.4 : from ? 1.5 : 1.6, title, text, focus);
      const show = 'i:' + t.name;
      if (from || final && s.k === 1) c.set(show, !final && ctx.before.images.includes(t.name) ? 1 : 0, 1, 0, 0.2);
      if (from) {
        const m = D.layersOf(s.text.split(' ')[1] ? s.text.split(' ')[1].replace('docker.io/library/', '') : '').colors.length;
        for (let k = 0; k < Math.min(m, t.colors.length); k++) c.set(`l:${t.name}:${k}`, 0, 1, 0.1 + 0.05 * k, 0.55 + 0.05 * k);
        layer = Math.min(m, t.colors.length);
        c.cue('land', 0.6, 0);
        if (arg) c.send(G.toImage(t.slot), 'ARG ' + arg, 0.4, 0.95, 'warm');
      } else {
        const k = layer++;
        if (run && !s.cached) c.set('lab:' + t.name, 0, 1, 0, 0.15).set('lab:' + t.name, 1, 0, 0.6, 0.75).cue('spin', 0.1);
        if (run && secret) c.send(G.toImage(t.slot), 'jeton, prêté un instant', 0, 0.35, 'warm');
        if (/^COPY/.test(s.text) && !s.cached) {
          if (final) c.send([[G.ix(target.slot) + 1.1, 1.5, 1.4], [G.ix(im.slot) + 1.1, 1.5, 1]], '/hello', 0, 0.45, 'warm');
          else c.send(G.toImage(t.slot), short(s.text.split(' ')[1], 24), 0, 0.45, 'warm');
        }
        if (k < t.colors.length) c.set(`l:${t.name}:${k}`, 0, 1, s.cached ? 0.1 : run ? 0.65 : 0.4, s.cached ? 0.4 : 0.92).cue(s.cached ? 'read' : 'land', s.cached ? 0.35 : 0.9, k);
      }
      if (s.line !== undefined) c.print(s.cached ? 2 : 1, 0.3, 0.6);
    });
    const end = X.work(1.5, 'L\'image reçoit son nom', '`-t ' + short(p.get('-t'), 30) + '` colle l\'étiquette. L\'image est rangée avec les autres, prête à être lancée.', ['i:' + name, 440]).glow('i:' + name, 0.1, 0.9).cue('ready', 0.4).print(out.length, 0.2, 0.7);
    if (multi) end.set('i:build', 1, 0, 0.1, 0.6).cue('drop', 0.3);
    F.home = ['i:' + name, 460];
    F.done = secret ? ['Construite sans garder le secret', 'Le jeton a été prêté à une seule commande. Aucune couche ne le contient.']
      : arg && /JETON/.test(arg) ? ['L\'image est construite', 'Mais où est passé le jeton ? Regarde dans l\'historique, à l\'étape suivante.']
        : steps.some(s => s.cached) ? ['Seule la fin a été refaite', 'Le cache tient jusqu\'à la première couche modifiée. Tout ce qui vient après est reconstruit.']
          : multi ? ['Une image minuscule', 'L\'étape de compilation ne fait pas partie de l\'image finale.'] : ['L\'image est prête', im.own ? 'En violet, les couches que tu viens d\'ajouter. En dessous, celles de l\'image de départ.' : 'Ce Dockerfile ne change que la configuration : aucune couche de fichiers ajoutée.'];
  }

  function buildxFilm(X) {
    const { F, S, G, L, out } = X, reg = S.containers.find(c => c.image.startsWith('registry')), store = S.stored[0];
    F.chapter(1.9, 'Le dossier part au moteur', 'Un seul Dockerfile, mais deux processeurs visés : `linux/amd64` (PC et serveurs) et `linux/arm64` (Raspberry Pi, Mac récents).', [[0.8, 7, 0.4], 520]).glow('folder', 0, 0.8).send(G.toFolder, 'build', 0, 0.4).send(G.folderToEngine, 'Dockerfile', 0.45, 0.95, 'warm');
    const make = (n, slot) => { const im = { ...image('alpine:3.20', G, 0, L), name: n, slot, colors: ['#6d9bc3', '#9d8df1'], count: 2, known: true }; S.images.push(im); return im; };
    const two = [make('amd64', 0), make('arm64', 1)];
    F.src.amd64 = F.src.arm64 = [G.hub[0] + 0.6, G.hub[1] + 1, 2.6];
    F.hub = true;
    const c = X.work(3, 'Deux images de départ', 'Le constructeur prend la version d\'alpine faite pour chaque processeur.', [[(G.ix(0) + G.hub[0]) / 2 + 1, -1, 0.6], 740]).send(G.toHub, 'alpine, 2 versions', 0, 0.25);
    two.forEach((im, k) => c.set('i:' + im.name, 0, 1, 0.1, 0.2).set(`l:${im.name}:0`, 0, 1, 0.3 + k * 0.2, 0.65 + k * 0.2).cue('land', 0.65 + k * 0.2, k));
    const r = X.work(3, 'RUN, une fois par processeur', '`RUN uname -m > /arch` s\'exécute deux fois. Pour l\'autre processeur que le tien, un émulateur traduit les instructions.', [[5.4, 1.6, 0.8], 560]);
    two.forEach((im, k) => { const a = k * 0.4; r.set('lab:' + im.name, 0, 1, a, a + 0.1).set('lab:' + im.name, 1, 0, a + 0.35, a + 0.45).set(`l:${im.name}:1`, 0, 1, a + 0.35, a + 0.55).cue('spin', a).cue('land', a + 0.55, 2 + k); });
    r.print(Math.max(1, out.length - 4), 0, 1);
    X.work(2.6, 'Un nom, deux contenus', 'Les deux versions partent au registre sous le même nom, avec une liste qui dit laquelle convient à quel processeur.', ['c:' + reg.name, 640])
      .send([[G.ix(0) + 1.1, 1.5, 0.8], [G.ix(0) + 1.1, 3.4, 1.4], G.registry(reg.slot)], 'amd64', 0.05, 0.5).send([[G.ix(1) + 1.1, 1.5, 0.8], [G.ix(1) + 1.1, 3.4, 1.4], G.registry(reg.slot)], 'arm64', 0.2, 0.7)
      .set('r:' + store.name, 0, 1, 0.6, 0.9).set('i:amd64', 1, 0, 0.5, 0.9).set('i:arm64', 1, 0, 0.6, 1).print(out.length, 0.3, 0.9);
    F.done = ['Deux versions dans le registre', '`--push` les envoie directement : elles ne restent pas sur ta machine.'];
  }

  function imagetoolsFilm(X) {
    const { F, G, S } = X, reg = S.containers.find(c => c.image.startsWith('registry'));
    F.chapter(2.4, 'La question va au registre', 'On lit la fiche de l\'image là où elle est rangée, sans rien télécharger.', ['c:' + reg.name, 640]).send(G.visit(reg.slot), 'quelles versions ?', 0, 0.8).glow('c:' + reg.name + ':store', 0.7, 1);
    F.chapter(2, 'Deux processeurs, un seul nom', 'Au moment du `pull`, chaque machine reçoit automatiquement la version faite pour elle.', ['c:' + reg.name, 640]).send([...G.visit(reg.slot)].reverse(), 'amd64 et arm64', 0, 0.8, 'warm').print(X.out.length, 0.5, 1);
  }

  // --- Naissance d'un conteneur ---
  function birth(X, c, { quick = false } = {}) {
    const { F, G, S } = X, k = 'c:' + c.name, im = S.images.find(i => D.sameImage(i.name, c.image)), f = [k, 430], q = quick ? 0.7 : 1;
    F.home = [k, 470];
    X.work(1.8 * q, 'Une fine couche à écrire', 'Les couches de l\'image restent où elles sont, partagées en lecture seule. Le conteneur ajoute la sienne' + (c.readonly ? ', ici verrouillée par `--read-only`.' : ', la seule où il peut écrire.'), [k, 520])
      .send(G.toContainer(c.slot), quick ? '' : 'crée ' + (c.temp ? 'un conteneur' : short(c.name, 22)), 0, 0.45).set(k + ':ly', 0, 1, 0.3, 0.6).set(k + ':wr', 0, 1, 0.45, 0.95).cue('land', 0.92, 6).glow(im ? 'i:' + im.name : '', 0, 0.6);
    const w = X.work(2.6 * q, c.shared ? 'Deux cloisons au lieu de trois' : 'Le noyau pose les cloisons',
      c.shared ? 'Avec `--network host`, la cloison du réseau n\'est pas montée : le conteneur utilise directement la carte réseau de ta machine.' : c.alone ? 'Processus, fichiers, réseau. Avec `--network none`, la cloison réseau est montée mais aucun câble ne la traverse.' : 'Un conteneur n\'est pas une machine : c\'est un programme entouré de cloisons. Ses processus, ses fichiers et son réseau sont séparés du reste.', f);
    [0, 1, 2].forEach(i => { if (i === 2 && c.shared) w.set(`${k}:w2`, 0, 0); else w.set(`${k}:w${i}`, 0, 1, 0.05 + i * 0.28, 0.33 + i * 0.28).cue('wall', 0.05 + i * 0.28, i); });
    if (!quick) w.set(k + ':names', 0, 1, 0.2, 0.3).set(k + ':names', 1, 0, 0.98, 1);
    else w.set(k + ':names', 0, 0);
    if (c.limits) X.work(1.9, 'Un plafond', `Le noyau comptera ce que le conteneur consomme : ${c.limits}, pas plus. Au-delà de la mémoire permise, le programme est tué.`, f).set(k + ':cap', 0, 1, 0.1, 0.6).cue('wall', 0.1, 3);
    (c.mounts || []).forEach((m, i) => mount(X, c, m, i));
    if ((c.env || []).length) X.work(1.6, 'La variable est posée à l\'intérieur', '`' + c.env.join('`, `') + '` : le programme la trouvera dans son environnement en démarrant.', f).send(G.toContainer(c.slot), short(c.env[0]), 0, 0.55, 'warm').set(k + ':env', 0, 1, 0.45, 0.9).cue('land', 0.9, 4);
    (c.nets || []).filter(n => X.L.net.has(n)).forEach(n => plug(X, c, n));
    if ((c.ports || []).length) {
      const [h, i] = c.ports[0].split(':');
      X.work(1.9, 'Le port est relié', `\`-p ${c.ports[0]}\` ouvre un passage : ce qui frappe au port ${h} de ta machine arrive au port ${i} du conteneur.`, [[G.cx(c.slot) + 1.4, 8.2, 0.4], 480]).set(k + ':po', 0, 1, 0.1, 0.7).cue('plug', 0.65);
    }
    const s = X.work(1.8 * q, `${programOf(c) === 'le programme' ? 'Le programme' : programOf(c)} démarre`, !c.temp ? 'Le programme se lance entre les cloisons. Pour lui, il est le processus numéro 1. Le conteneur vit tant que ce programme tourne.' : 'Le programme se lance entre les cloisons. Quand il aura fini, le conteneur aura fini aussi.', f)
      .set(k + ':pr', 0, 1, 0, 0.15).set(k + ':on', 0, 1, 0.2, 0.7).cue('start', 0.35);
    return s;
  }

  function mount(X, c, m, i, title) {
    const { L } = X, k = 'c:' + c.name, [src, dst] = m.split(':'), bind = src.startsWith('.') || src.startsWith('/');
    const fresh = !bind && L.volume.has(src) && !(X.ctx.before.volumes || []).includes(src);
    const s = X.work(fresh ? 2.4 : 1.8, title || (bind ? 'Ton dossier est branché' : 'Le volume est branché'),
      bind ? `Le conteneur voit ton dossier \`${src}\` à la place de \`${dst}\`. Aucune copie : ce sont les mêmes fichiers${/:ro$/.test(m) ? ', en lecture seule' : ''}.` : `${fresh ? 'Le volume n\'existait pas, le moteur le crée. ' : ''}Ce que le conteneur écrit dans \`${dst}\` va dans \`${src}\`, en dehors de lui.`,
      bind ? [[4, 8.4, 0.4], 620] : [k, 480]);
    if (fresh) s.set('v:' + src, 0, 1, 0, 0.4).set('v:' + src + ':file', 0, 0).cue('land', 0.4, 1);
    return s.set(`${k}:m${i}`, 0, 1, fresh ? 0.45 : 0.1, 0.9).cue('plug', 0.88);
  }

  function plug(X, c, n) {
    return X.work(1.6, 'Le câble réseau est branché', `Le conteneur rejoint le réseau \`${n}\` : il pourra parler à ceux qui y sont, et à eux seulement.`, [[X.G.cx(c.slot) + 1, 8.2, 0.4], 480]).set(`c:${c.name}:n:${n}`, 0, 1, 0.1, 0.75).glow('n:' + n, 0.4, 1).cue('plug', 0.7);
  }

  // Le programme se termine et le conteneur disparaît (--rm)
  function finish(X, c) {
    const k = 'c:' + c.name;
    const s = X.F.chapter(1.8, 'Le programme a fini, tout disparaît', '`--rm` supprime le conteneur dès qu\'il s\'arrête : cloisons, couche d\'écriture, rien ne traîne.' + ((c.mounts || []).length ? ' Ce qui est dans le volume ou dans ton dossier reste.' : ''), [k, 520]);
    s.set(k + ':on', 1, 0, 0, 0.25).cue('stop', 0.05);
    [0, 1, 2].forEach(i => { if (!(i === 2 && c.shared)) s.set(`${k}:w${i}`, 1, 0, 0.2, 0.55); });
    (c.mounts || []).forEach((_, i) => s.set(`${k}:m${i}`, 1, 0, 0.2, 0.55));
    c.nets.forEach(n => s.set(`${k}:n:${n}`, 1, 0, 0.2, 0.55));
    s.set(k + ':vis', 1, 0, 0.6, 1).cue('drop', 0.6);
    return s;
  }

  function runFilm(X) {
    const { F, S, G, L, p, out, ctx } = X, spec = D.fromRun(p), detached = p.get('-d');
    let c = X.box(spec.name);
    if (c) Object.assign(c, { args: spec.args, readonly: c.readonly || spec.readonly, limits: c.limits || spec.limits, nets: c.nets.length ? c.nets : spec.nets });
    else { const kept = ctx.after.containers.find(o => !ctx.before.containers.some(b => b.name === o.name)); c = kept ? Object.assign(X.box(kept.name), { args: spec.args }) : dress({ ...spec, slot: L.temp[ctx.i] || 0, base: 1 }); if (!kept) S.containers.push(c); }
    // Volumes repris d'un autre conteneur
    const from = p.get('--volumes-from');
    if (from) c.mounts = [...((X.box(from) || {}).mounts || []), ...(c.mounts || [])];
    const wants = D.withTag(p.args[0]), had = ctx.before.images.some(n => D.sameImage(n, wants));
    ask(X, short('crée un conteneur ' + p.args[0], 40));
    let im = S.images.find(i => D.sameImage(i.name, wants));
    const pulled = out.findIndex(l => /^Status: Downloaded/.test(l));
    // La leçon ne montre pas toujours le téléchargement : on ne le joue que s'il a eu lieu
    if (had || !im || (pulled < 0 && !D.isLocal(wants))) {
      if (im) X.work(1.3, 'L\'image est là', 'Le moteur la trouve sur le disque : rien à télécharger.', ['i:' + im.name, 480]).send(G.toImage(im.slot), short(p.args[0], 26) + ' ?', 0, 0.6).glow('i:' + im.name, 0.5, 1);
    } else {
      X.work(1.4, 'L\'image n\'est pas là', 'Le moteur la cherche sur le disque et ne trouve rien. Il va la télécharger.', [[4.5, 2, 0.4], 520]).send(G.toImage(im.slot), 'introuvable', 0, 0.8, 'bad').print(pulled > 0 ? 1 : 0, 0.8, 0.9);
      land(X, im, true, pulled > 0 ? pulled : 0);
    }
    birth(X, c, { quick: ctx.i > L.firstRun }); // déjà vu dans cette leçon : on va plus vite
    const said = out.slice(pulled + 1), k = 'c:' + c.name;
    if (detached) {
      if (spec.args.join(' ').match(/echo .* > (\S+)/) && c.mounts.length) writes(X, c, spec.args.join(' '));
      answer(X, 'son identifiant', 'Le moteur te rend la main', '`-d` laisse tourner le conteneur en arrière-plan. Le moteur affiche seulement son identifiant.', [k, 640]);
      if (c.health) F.chapters[F.chapters.length - 1].set(k + ':health', 0, 0);
      if (p.get('--restart') && c.status === 'exited') restarts(X, c);
      const port = (c.ports || [])[0];
      F.done = c.status === 'exited' ? ['Trois essais, puis il abandonne', '`on-failure:3` relance le programme quand il finit en erreur, trois fois au maximum.']
        : port ? [`${c.name} tourne et répond`, 'Touche le conteneur pour l\'essayer, ou une cloison pour savoir à quoi elle sert.'] : [`${c.name} tourne`, 'Touche un objet pour savoir ce que c\'est, ou essaie les boutons sous le dessin.'];
      return;
    }
    act(X, c, spec.args.join(' '), said, false);
    if (p.get('--rm')) { finish(X, c); F.done = resultLine(X, said, true); } else {
      sleep(X, c, 'Le programme a fini, le conteneur s\'arrête', 'Sans `--rm`, il reste sur le disque, arrêté. `docker ps -a` le montre encore.');
      F.done = ['Le conteneur est arrêté, pas supprimé', 'Son programme a fini son travail. `docker rm` le supprimerait.'];
    }
  }

  function resultLine(X, said) {
    const first = said.find(l => l.trim()), bad = X.failed;
    if (!bad && /<!DOCTYPE/.test(first)) return ['La page est arrivée', 'Le nom du conteneur a suffi : pas d\'adresse à retenir, pas de port à publier.'];
    if (bad) return ['Refusé, et c\'est normal', bad];
    return [first ? 'Résultat : ' + short(first, 48) : 'Terminé, sans rien afficher', X.note || 'Le conteneur n\'a vécu que le temps de la commande.'];
  }

  function restarts(X, c) {
    const k = 'c:' + c.name, s = X.work(3.6, 'Il s\'arrête en erreur, le moteur le relance', 'Le programme rend le code 1. La règle `on-failure:3` demande au moteur de réessayer, trois fois au plus.', [k, 460]);
    [0, 1, 2].forEach(i => { const a = i * 0.24; s.set(k + ':on', 1, 0, a, a + 0.08).set(k + ':on', 0, 1, a + 0.14, a + 0.22).cue('deny', a + 0.05).cue('start', a + 0.18); });
    s.set(k + ':on', 1, 0, 0.8, 0.9).cue('stop', 0.85);
    [0, 1, 2].forEach(i => s.set(`${k}:w${i}`, 1, 0, 0.85, 1));
  }

  // --- Ce que fait un programme une fois lancé (docker run ou docker exec) ---
  // via : clé du processus supplémentaire (exec) ; sinon c'est le programme principal
  function act(X, c, args, said, exec) {
    const { F, G, L } = X, k = 'c:' + c.name, f = [k, 440], text = said.join('\n'), first = said.find(l => l.trim()) || '';
    const inside = [[G.cx(c.slot) + 1.4, 6.6, 1.2], [G.cx(c.slot) + 1.9, 7.2, 0.5]];
    const home = [G.toContainer(c.slot).slice().reverse(), G.toEngine.slice().reverse()];
    const back = (label, title, txt, tone = 'warm') => F.chapter(1.8, title, txt, [[2.4 + c.slot * 1.6, 5.8, 0.4], 720 + c.slot * 90]).send([...home[0], ...home[1]], short(label), 0, 0.75, tone).print(said.length, 0.6, 0.98);
    let m;
    if ((m = args.match(/(?:wget .*http:\/\/|ping -c 1 (?:-W 2 )?)([\w.-]+)/))) {
      talk(X, c, m[1], said);
      return back(X.failed ? short(first.replace(/^\w+: /, ''), 30) : /wget/.test(args) ? 'la page' : 'réponse reçue', X.failed ? 'Échec' : 'La réponse revient', X.failed || 'Le résultat s\'affiche dans ton terminal.', X.failed ? 'bad' : 'warm');
    }
    if (/Read-only file system/.test(text)) {
      X.failed = c.readonly ? 'Tout le système de fichiers du conteneur est en lecture seule : un intrus ne peut rien y déposer.' : 'Le dossier est monté en lecture seule (`:ro`) : le conteneur peut lire tes fichiers, pas les modifier.';
      F.chapter(2, 'Il essaie d\'écrire', 'Le noyau vérifie : cet endroit est en lecture seule. L\'écriture est refusée.', f).send(c.readonly ? inside : [inside[0], [G.cx(c.slot) + 2.05, 8, 0.3], [5, 8.25, 0.2], [2.8, 8.25, 0.2]].slice(0, 2), 'refusé', 0.05, 0.7, 'bad');
      return back('Read-only file system', 'Échec', X.failed, 'bad');
    }
    if (/Operation not permitted/.test(text)) {
      X.failed = 'Même root dans le conteneur, sans la capacité correspondante, ne peut plus changer le propriétaire d\'un fichier.';
      F.chapter(2.2, 'root, mais sans pouvoirs', 'Linux découpe les pouvoirs de root en « capacités ». `--cap-drop ALL` les a toutes retirées : `chown` est refusé.', f).send(inside, 'chown refusé', 0.1, 0.75, 'bad');
      return back('Operation not permitted', 'Échec', X.failed, 'bad');
    }
    if (/tar cvf/.test(args)) {
      const v = c.mounts[0].split(':')[0];
      F.chapter(2.6, 'Du volume vers ton dossier', 'Le conteneur lit le volume, range tout dans une archive et la dépose dans `/backup`, c\'est-à-dire dans ton dossier.', [[4.6, 7, 0.4], 640])
        .send(G.volumeCable(L.volume.get(v), c.slot), 'a.txt', 0, 0.4, 'warm').send([...G.bindCable(c.slot)].reverse(), 'backup.tar', 0.45, 0.9, 'warm').set('f:backup.tar', 0, 1, 0.85, 1).cue('land', 0.98, 2);
      X.note = 'Le volume est sauvegardé dans un fichier ordinaire, que tu peux copier où tu veux.';
      return back('dbdata/a.txt', 'La liste des fichiers archivés', 'Elle s\'affiche dans ton terminal.');
    }
    if (/tar xvf/.test(args)) {
      const v = c.mounts[0].split(':')[0];
      F.chapter(2.6, 'De ton dossier vers le nouveau volume', 'Le trajet inverse : l\'archive est lue dans ton dossier, puis ouverte dans le volume.', [[6, 6.8, 0.4], 680])
        .glow('folder', 0, 0.4).send(G.bindCable(c.slot), 'backup.tar', 0, 0.45, 'warm').send([...G.volumeCable(L.volume.get(v), c.slot)].reverse(), 'a.txt', 0.5, 0.9, 'warm').set('v:' + v + ':file', 0, 1, 0.9, 1).cue('land', 0.98, 2);
      X.note = 'Le second volume contient maintenant les mêmes fichiers que le premier.';
      return back('dbdata/a.txt', 'Les fichiers restaurés', 'La liste s\'affiche dans ton terminal.');
    }
    if (/echo .* > \/(data|dbdata|tmp)/.test(args)) writes(X, c, args);
    else if (/\brm \/usr/.test(args)) {
      F.chapter(2, 'La page disparaît', 'Le fichier vient de l\'image, qui reste intacte : le conteneur note seulement dans sa couche que ce fichier est effacé.', f).send(inside, 'index.html effacé', 0.05, 0.6, 'bad').cue('drop', 0.6);
      if (c.health) {
        const h = F.chapter(3, 'Le contrôle de santé échoue', 'Toutes les 2 secondes, le moteur lance le test. nginx ne sert plus la page : deux échecs de suite, le conteneur est déclaré défaillant.', f);
        [0, 1].forEach(i => h.send(G.toContainer(c.slot), 'curl : erreur', i * 0.42, i * 0.42 + 0.36, 'bad'));
        h.set(k + ':health', 1, 2, 0.85, 0.95);
        F.done = ['Il tourne, mais ne sert plus à rien', 'Le programme n\'est pas arrêté : seul le contrôle de santé voit le problème.'];
      }
      return null;
    } else if (/^cat \/(data|dbdata)/.test(args) && (c.mounts || []).length) {
      const v = c.mounts[0].split(':')[0];
      F.chapter(1.9, 'Il lit dans le volume', 'Le fichier n\'est pas dans ce conteneur : il est dans le volume, écrit par un autre avant lui.', [k, 480]).glow('v:' + v, 0, 0.6).send(G.volumeCable(L.volume.get(v), c.slot), short(args.split('/').pop()), 0.1, 0.8, 'warm');
      X.note = 'Un autre conteneur avait écrit ce fichier. Le volume l\'a gardé.';
    } else if (/No such file|nonexistent/.test(text)) {
      X.failed = 'Sans volume, ce conteneur part d\'une feuille blanche : le dossier `/data` n\'existe même pas.';
      F.chapter(1.8, 'Il cherche, et ne trouve rien', 'Aucun volume n\'est branché. Ce conteneur n\'a que les fichiers de l\'image.', f).send(inside, 'introuvable', 0.1, 0.8, 'bad');
      return back('No such file', 'Échec', X.failed, 'bad');
    }
    const quiet = !first;
    const why = said.length && WHY.find(([re]) => re.test(args + '\n' + text));
    if (why) X.note = why[1];
    return back(quiet ? 'terminé' : first, quiet ? 'C\'est fait' : 'Sa réponse revient', why ? why[1] : quiet ? 'La commande n\'affiche rien : c\'est bon signe.' : exec ? 'Ce que le programme affiche traverse le moteur jusqu\'à ton terminal.' : 'Ce que le programme affiche traverse le moteur jusqu\'à ton terminal.');
  }

  // Ce que la réponse prouve (motif sur la commande et sa sortie)
  const WHY = [
    [/^id\b[\s\S]*uid=0/, 'Par défaut, le programme tourne en root dans son conteneur. S\'il est piraté, l\'intrus l\'est aussi.'],
    [/uid=0\(root\)/, 'L\'option `--user root` passe avant le `USER` de l\'image.'],
    [/uid=10001/, 'Grâce à `USER`, le programme n\'est plus root.'],
    [/hostname\nposte/, 'Le conteneur répond avec le nom de ta machine : il n\'a plus son propre réseau.'],
    [/^hostname/, 'Ce n\'est pas le nom de ta machine : le conteneur porte le sien, le début de son identifiant.'],
    [/os-release/, 'Une Debian, quelle que soit ta machine : ce sont les fichiers de l\'image. Le noyau, lui, est le tien.'],
    [/ip addr/, 'Une seule interface, `lo`, qui ne parle qu\'à elle-même. Aucun câble ne sort de ce conteneur.'],
    [/CapEff[\s\S]*a80425fb/, 'Le nombre après CapEff liste les pouvoirs gardés par root : par défaut, il en reste.'],
    [/x86_64/, 'Le moteur a choisi la version faite pour ce processeur.'],
    [/aarch64/, 'La même image, version ARM : un émulateur a traduit les instructions.'],
    [/printenv APP_ENV/, 'La variable posée au lancement est bien là.'],
    [/\/tmp\/essai/, '`--tmpfs /tmp` ouvre un petit espace en mémoire où il peut écrire. Il disparaît avec le conteneur.'],
    [/Bonjour Docker/, '« Docker » remplace seulement l\'argument prévu par `CMD`. `ENTRYPOINT` reste.'],
    [/Bonjour monde/, '`ENTRYPOINT` donne le programme, `CMD` son argument par défaut.'],
    [/^echo salut/, 'Ce que tu écris après le nom de l\'image remplace la commande prévue par `CMD`.'],
    [/run\/secrets|jeton-4f9a/, 'Le secret arrive sous forme de fichier dans `/run/secrets`, sans passer par l\'image.']
  ];

  function writes(X, c, args) {
    const { F, G, L } = X, k = 'c:' + c.name, tmp = /> \/tmp/.test(args), v = !tmp && (c.mounts || [])[0] && c.mounts[0].split(':')[0], name = (args.match(/> \/\w+\/([\w.]+)/) || [])[1] || 'fichier';
    const fail = /nonexistent/.test(X.out.join());
    if (v && L.volume.has(v)) return F.chapter(2, 'Il écrit dans le volume', 'Le fichier traverse la cloison et se range dans le volume, pas dans la couche jaune du conteneur.', [k, 480]).send([...G.volumeCable(L.volume.get(v), c.slot)].reverse(), name, 0.05, 0.7, 'warm').set('v:' + v + ':file', 0, 1, 0.7, 0.95).cue('land', 0.9, 2);
    if (fail) { X.failed = 'Sans volume, le dossier `/data` n\'existe pas dans cette image : l\'écriture échoue.'; return F.chapter(1.8, 'Il essaie d\'écrire', 'Aucun volume n\'est branché sur `/data` : ce dossier n\'existe pas dans l\'image.', [k, 440]).send([[G.cx(c.slot) + 1.4, 6.6, 1.2], [G.cx(c.slot) + 1.9, 7.2, 0.5]], 'refusé', 0.1, 0.7, 'bad'); }
    return F.chapter(1.8, tmp ? 'Il écrit dans /tmp' : 'Il écrit', tmp ? '`--tmpfs /tmp` lui prête un espace en mémoire. Le reste du disque est verrouillé.' : 'Le fichier va dans la couche du conteneur.', [k, 440]).set(k + ':file', 0, 1, 0.3, 0.8).cue('land', 0.75, 2);
  }

  // Un conteneur en appelle un autre, par son nom
  function talk(X, c, host, said) {
    const { F, G, L, S } = X, text = said.join('\n'), k = 'c:' + c.name, to = S.containers.find(o => o.name === host && o.run), n = to && c.nets.find(x => to.nets.includes(x));
    if (/^\d/.test(host)) {   // une adresse d'Internet
      const net = c.nets[0], y = L.net.has(net) ? G.ny(L.net.get(net)) + 0.17 : 8.6, blocked = /unreachable/i.test(text);
      const path = [[G.cx(c.slot) + 1.3, 6.8, 0.6], [G.cx(c.slot) + 0.4, 7.8, 0.3], [G.cx(c.slot) + 0.4, y, 0.3], [L.XM - 1, y, 0.3]];
      if (!blocked) path.push([L.XM + 1.2, y, 0.2]);
      else X.failed = 'Le réseau `' + net + '` est interne : il ne mène nulle part en dehors de lui-même.';
      return F.chapter(2.6, blocked ? 'Le réseau s\'arrête là' : 'Il sort vers Internet', blocked ? 'La demande suit le câble, arrive au bout du réseau interne et se heurte au mur. Aucune route vers Internet.' : 'La demande sort par le réseau.', [[(G.cx(c.slot) + L.XM) / 2, 8, 0.3], 620]).send(path, blocked ? 'aucune route' : host, 0.05, 0.85, blocked ? 'bad' : 'ok').glow('n:' + net, 0.3, 1);
    }
    if (!n || /bad address/.test(text)) {
      X.failed = c.nets.length ? `« ${c.name} » et « ${host} » ne partagent aucun réseau : le nom est inconnu.` : `Sur le réseau par défaut, Docker ne traduit pas les noms. « ${host} » ne veut rien dire ici.`;
      return F.chapter(2.4, `Qui est « ${host} » ?`, 'Le conteneur demande à traduire ce nom en adresse. Personne, sur ses réseaux, ne le porte.', [k, 560])
        .send(c.nets.length && L.net.has(c.nets[0]) ? G.netCable(L.net.get(c.nets[0]), c.slot) : [[G.cx(c.slot) + 1.3, 6.8, 0.8], [G.cx(c.slot) + 1.3, 8.4, 0.4]], host + ' : inconnu', 0.1, 0.8, 'bad');
    }
    const i = L.net.get(n), ka = c.nets.indexOf(n), kb = to.nets.indexOf(n), mid = [(G.cx(c.slot) + G.cx(to.slot)) / 2 + 1.2, 7.4, 0.4], wide = 480 + Math.abs(c.slot - to.slot) * 130;
    F.chapter(1.6, `Qui est « ${host} » ?`, `Sur un réseau que tu as créé, Docker tient un annuaire des noms : il donne l'adresse de \`${host}\`.`, [mid, wide]).glow('n:' + n, 0.1, 1).send(G.netCable(i, c.slot, ka), host + ' ?', 0, 0.5).send([...G.netCable(i, c.slot, ka)].reverse(), 'son adresse', 0.5, 0.95, 'warm');
    return F.chapter(2.8, 'Ils se parlent directement', `La demande passe par \`${n}\`, d'un câble à l'autre. Elle ne sort pas de ta machine et n'a besoin d'aucun port publié.`, [mid, wide]).send(G.overNet(c.slot, i, to.slot, ka, kb), 'demande', 0, 0.45).glow('c:' + to.name, 0.4, 0.7).send(G.overNet(c.slot, i, to.slot, ka, kb).reverse(), 'réponse', 0.52, 0.97, 'warm');
  }

  function execFilm(X) {
    const { F, G, p, out } = X, c = X.box(p.args[0]), k = 'c:' + c.name, args = p.args.slice(1).join(' '), shell = /^(bash|sh)$/.test(args);
    ask(X, short('exec ' + args, 36));
    X.work(2.1, 'Un deuxième programme entre dans le conteneur', `\`${short(p.args[1], 20)}\` démarre derrière les mêmes cloisons que \`${programOf(c)}\` : mêmes fichiers, même réseau. Aucun nouveau conteneur n'est créé.`, [k, 440])
      .send(G.toContainer(c.slot), short(args, 26), 0, 0.5).set(k + ':ex', 0, 1, 0.45, 0.85).cue('start', 0.6);
    if (shell) {
      F.chapter(2.4, 'Ton clavier est relié à l\'intérieur', '`-it` branche ton terminal sur ce programme. Ce que tu tapes maintenant s\'exécute dans le conteneur, pas sur ta machine.', [[3, 5.8, 0.4], 720 + c.slot * 80]).send([...G.toEngine, ...G.toContainer(c.slot)], 'tes frappes', 0, 0.45).send([...G.toEngine, ...G.toContainer(c.slot)].reverse(), 'root@7ead…', 0.5, 0.95, 'warm').print(out.length, 0.7, 1);
      F.done = ['Tu es à l\'intérieur', 'Pour sortir, tape `exit`. nginx, lui, continue : il n\'a pas été touché.'];
      F.home = [k, 460];
      return;
    }
    act(X, c, p.args.slice(1).join(' '), out, true);
    F.chapter(1.1, 'Le programme invité repart', `Sa commande est finie, il disparaît. \`${programOf(c)}\` n'a jamais cessé de tourner.`, [k, 460]).set(k + ':ex', 1, 0, 0.1, 0.7).cue('stop', 0.3);
    F.home = [k, 460];
    if (!F.done) F.done = resultLine(X, out).map((t, i) => i && !X.failed && !X.note ? 'Le conteneur, lui, continue comme avant.' : t);
  }

  // --- Vie d'un conteneur ---
  function sleep(X, c, title, text, kill) {
    const k = 'c:' + c.name, s = X.work(2.4, title || 'Le programme s\'éteint', text || 'Plus de programme, donc plus de cloisons ni de port. Mais sa couche jaune reste : le conteneur est arrêté, pas supprimé.', [k, 460]);
    s.set(k + ':on', 1, 0, 0, kill ? 0.12 : 0.4).cue('stop', 0.1);
    [0, 1, 2].forEach(i => s.set(`${k}:w${i}`, 1, 0, 0.4 + i * 0.08, 0.7 + i * 0.08));
    s.set(k + ':po', 1, 0, 0.45, 0.8).set(k + ':cap', 1, 0, 0.4, 0.7);
    c.nets.forEach(n => s.set(`${k}:n:${n}`, 1, 0, 0.45, 0.8));
    (c.mounts || []).forEach((_, i) => s.set(`${k}:m${i}`, 1, 0.35, 0.5, 0.8));
    X.F.home = [k, 460];
    return s;
  }
  function wakeUp(X, c) {
    const k = 'c:' + c.name, s = X.work(2.6, 'Il repart avec ses fichiers', 'La couche jaune était toujours là. Le noyau remonte des cloisons neuves et le programme redémarre.', [k, 460]);
    [0, 1, 2].forEach(i => s.set(`${k}:w${i}`, 0, 1, i * 0.16, 0.25 + i * 0.16).cue('wall', i * 0.16, i));
    s.set(k + ':on', 0, 1, 0.6, 0.9).cue('start', 0.7).set(k + ':po', 0, 1, 0.5, 0.8);
    c.nets.forEach(n => s.set(`${k}:n:${n}`, 0, 1, 0.5, 0.8));
    X.F.home = [k, 460];
    return s;
  }
  function vanish(X, c, forced) {
    const k = 'c:' + c.name, s = X.work(2.2, forced ? 'Arrêté puis supprimé, d\'un coup' : 'Sa couche d\'écriture est effacée', 'Tout ce que le conteneur avait écrit chez lui disparaît. L\'image, elle, n\'a pas bougé' + ((c.mounts || []).some(m => !m.startsWith('.')) ? ', et le volume non plus.' : '.'), [k, 520]);
    if (c.run) { s.set(k + ':on', 1, 0, 0, 0.25).cue('stop', 0.05); [0, 1, 2].forEach(i => s.set(`${k}:w${i}`, 1, 0, 0.15, 0.45)); s.set(k + ':po', 1, 0, 0.2, 0.5); c.nets.forEach(n => s.set(`${k}:n:${n}`, 1, 0, 0.2, 0.5)); }
    s.set(k + ':vis', 1, 0, 0.55, 0.95).cue('drop', 0.6);
    return s;
  }

  function startFilm(X) {
    const c = X.box(X.p.args[0]);
    ask(X, 'start ' + c.name);
    wakeUp(X, c);
    answer(X, c.name, 'Le moteur confirme', 'Il répète le nom du conteneur : c\'est fait.', ['c:' + c.name, 640]);
    X.F.done = [`${c.name} tourne à nouveau`, 'Mêmes fichiers, nouveau processus.'];
  }
  function stopFilm(X) {
    const { F, G, p } = X, c = X.box(p.args[0]), kill = p.verb === 'kill';
    ask(X, p.verb + ' ' + c.name);
    X.work(1.7, kill ? 'Pas de préavis' : 'Le moteur demande poliment', kill ? 'Le moteur envoie le signal SIGKILL : le noyau coupe le programme net, sans lui laisser le temps de ranger.' : 'Il envoie le signal SIGTERM : « termine ce que tu fais ». Le programme a 10 secondes, ensuite il est coupé de force.', ['c:' + c.name, 480]).send(G.toContainer(c.slot), kill ? 'SIGKILL' : 'SIGTERM', 0.05, 0.75, kill ? 'bad' : 'ok');
    sleep(X, c, null, null, kill);
    answer(X, c.name, 'Le moteur confirme', 'Il répète le nom du conteneur : c\'est fait.', ['c:' + c.name, 640]);
    F.done = ['Le conteneur est arrêté', 'Ses fichiers, en jaune, sont toujours là. `docker start` le relancerait.'];
  }
  function rmFilm(X) {
    const { F, G, p, out } = X, c = X.box(p.args[0]), refused = /cannot remove/.test(out.join());
    ask(X, 'rm ' + c.name);
    if (refused) {
      X.work(2, 'Refusé : il tourne encore', 'Le moteur protège un conteneur en marche. Il faut l\'arrêter d\'abord, ou insister avec `-f`.', ['c:' + c.name, 480]).send(G.toContainer(c.slot), 'en marche', 0.05, 0.7, 'bad').glow('c:' + c.name + ':proc', 0.5, 1);
      F.chapter(1.6, 'L\'erreur revient', 'Rien n\'a été touché.', ['left', 520]).send([...G.toEngine].reverse(), 'erreur', 0.05, 0.7, 'bad').print(out.length, 0.6, 1);
      F.done = ['Refusé, et c\'est voulu', 'Le conteneur n\'a pas bougé. Lis l\'erreur : elle dit quoi faire.'];
      return;
    }
    vanish(X, c, p.get('-f') && c.run);
    answer(X, c.name, 'Le moteur confirme', 'Il répète le nom : le conteneur n\'existe plus.');
    F.done = [`${c.name} n'existe plus`, 'L\'image est toujours là : tu peux en relancer un quand tu veux.'];
  }
  function pruneFilm(X) {
    const { F, S } = X;
    ask(X, 'supprime les arrêtés');
    S.containers.filter(c => !c.run).forEach(c => vanish(X, c));
    answer(X, 'liste supprimée', 'Le bilan revient', 'Le moteur liste ce qu\'il a supprimé et la place récupérée.');
    F.done = ['Le ménage est fait', 'Seuls les conteneurs arrêtés sont partis. Ceux qui tournent ne sont jamais concernés.'];
  }

  // --- Commandes qui ne font que lire ---
  function psFilm(X) {
    const { F, S, p } = X, all = p.get('-a'), list = S.containers.filter(c => c.base), filter = p.get('--filter') || p.get('-q');
    ask(X, all ? 'tous les conteneurs ?' : 'qui tourne ?');
    const c = X.work(1.2 + 0.6 * list.length, all ? 'Il passe tout le monde en revue' : 'Il regarde ceux qui tournent', all ? 'Avec `-a`, les conteneurs arrêtés comptent aussi : ils existent toujours sur le disque.' : 'Le moteur tient la liste de ses conteneurs. Sans `-a`, il ne montre que ceux dont le programme est en marche.', list.length > 1 ? [[X.G.cx(0) + 1.9 * list.length, 6, 0.6], 420 + 130 * list.length] : list.length ? ['c:' + list[0].name, 480] : [[5, 5, 0], 560]);
    list.forEach((o, i) => { const a = i / list.length; if (o.run || all) c.glow('c:' + o.name, a, a + 1 / list.length).glow('c:' + o.name + ':proc', a, a + 1 / list.length).cue('read', a, i); });
    if (list.some(o => o.health)) list.filter(o => o.health && !p.verb.startsWith('compose')).forEach(o => c.set(`c:${o.name}:health`, 0, 1, 0.3, 0.6).cue('ready', 0.6));
    const n = list.filter(o => o.run || all).length;
    answer(X, n + (n > 1 ? ' conteneurs' : ' conteneur'), 'La liste revient', filter ? 'Le filtre a fait le tri, le format a choisi les colonnes.' : 'Une ligne par conteneur : son image, son état, ses ports, son nom.');
    F.done = ['Rien n\'a changé, tu as juste regardé', all ? '« Exited » : arrêté, mais toujours là.' : list.some(o => o.health) ? 'L\'état affiche aussi le résultat du contrôle de santé.' : 'La colonne STATUS dit depuis quand chacun tourne.'];
  }
  function logsFilm(X) {
    const { F, G, S, p, out } = X, compose = p.verb.startsWith('compose'), c = compose ? S.containers.find(o => o.name.includes('-' + p.args[0] + '-')) : X.box(p.args[0]), k = 'c:' + c.name;
    ask(X, 'logs de ' + short(p.args[0], 20));
    X.work(2.4, 'Le moteur a tout noté', 'Tout ce que le programme affiche est enregistré par le moteur, ligne après ligne. `docker logs` relit ce carnet, le programme ne s\'aperçoit de rien.', [[3.4 + c.slot * 1.8, 5.8, 0.6], 620 + c.slot * 90])
      .glow(k + ':proc', 0, 0.5).send([...G.toContainer(c.slot)].reverse(), 'ce qu\'il affiche', 0.05, 0.8, 'warm').cue('read', 0.6, 2);
    answer(X, short(out[0], 26), 'Le carnet s\'affiche chez toi', p.get('--tail') ? '`--tail` ne garde que les dernières lignes' + (p.get('-t') ? ', `-t` ajoute l\'heure de chacune.' : '.') : 'C\'est le premier réflexe quand un conteneur se comporte mal.');
    F.done = ['Le programme n\'a pas été dérangé', 'Les journaux restent lisibles même après l\'arrêt du conteneur, tant qu\'il n\'est pas supprimé.'];
    F.home = [k, 480];
  }
  function topFilm(X) {
    const { F, G } = X, c = X.box(X.p.args[0]), k = 'c:' + c.name;
    ask(X, 'top ' + c.name);
    X.work(2.4, 'Vu de ta machine, ce sont des processus ordinaires', 'Le moteur demande au noyau la liste des programmes derrière ces cloisons. Leurs numéros sont ceux de ta machine, pas ceux vus de l\'intérieur.', [k, 440]).send(G.toContainer(c.slot), 'quels programmes ?', 0, 0.45).glow(k + ':pid', 0.4, 1).glow(k + ':proc', 0.45, 1);
    answer(X, '2 processus', 'La liste revient', '`sh` exécute le script, `sleep` attend une seconde entre deux lignes.');
    F.home = [k, 460];
  }
  function statsFilm(X) {
    const { F, G } = X, c = X.box(X.p.args[X.p.args.length - 1]), k = 'c:' + c.name;
    ask(X, 'combien consomme-t-il ?');
    X.work(2.4, 'Le moteur lit les compteurs du noyau', 'Le noyau compte la mémoire et le processeur de chaque conteneur. C\'est avec ces compteurs qu\'il fait respecter le plafond.', [k, 440]).glow(k + ':cap', 0.1, 1).glow(k + ':proc', 0.4, 1).send([...G.toContainer(c.slot)].reverse(), '22 Mo sur 128', 0.3, 0.95, 'warm');
    answer(X, 'mesures', 'Les mesures reviennent', 'À gauche ce qu\'il utilise, à droite la limite que tu as fixée.');
    F.home = [k, 460];
  }
  function portFilm(X) {
    const { F, G } = X, c = X.box(X.p.args[0]), k = 'c:' + c.name;
    ask(X, 'ses ports ?');
    X.work(2, 'Le passage vers l\'extérieur', 'Le moteur sait quel port de ta machine mène à quel port du conteneur : c\'est lui qui a posé ce passage.', [[G.cx(c.slot) + 1.4, 8.4, 0.4], 480]).glow(k + ':port', 0, 1).send([...G.portPipe(c.slot)].reverse(), '80 vers 8080', 0.15, 0.85);
    answer(X, '8080', 'La réponse revient', 'Le port 80 du conteneur répond sur le port 8080 de ta machine.');
    F.home = [k, 480];
  }
  function inspectFilm(X) {
    const { F, S, p, out } = X, c = X.box(p.args[p.args.length - 1]) || S.containers[0], k = 'c:' + c.name, what = /Health/.test(p.raw) ? ':health' : /Restart/.test(p.raw) ? ':cap' : /Networks/.test(p.raw) ? ':net' : /readonly/.test(p.raw) ? ':write' : ':proc';
    ask(X, 'détails de ' + c.name);
    X.work(1.9, 'Le moteur ouvre la fiche du conteneur', 'Il garde tout : réglages, état, réseaux, points de montage. Le `-f` ne sort que la ligne qui t\'intéresse.', [k, 460]).glow(k + what, 0.1, 1).cue('read', 0.3, 1).cue('read', 0.6, 3);
    answer(X, short(out[0], 30), 'La réponse revient', 'Une seule valeur, facile à lire ou à reprendre dans un script.');
    F.home = [k, 460];
    F.done = ['Réponse : ' + short(out[0], 44), 'Sans `-f`, la fiche complète fait plusieurs centaines de lignes.'];
  }

  function cpFilm(X) {
    const { F, G, p } = X, c = X.box(p.args[0].split(':')[0]), k = 'c:' + c.name;
    ask(X, 'copie os-release');
    X.work(2.6, 'Le fichier traverse la cloison', 'Le moteur lit le fichier dans le conteneur et en dépose une copie dans ton dossier. Ça marche aussi dans l\'autre sens, et même sur un conteneur arrêté.', [[4, 7, 0.4], 640])
      .glow(k + ':mnt', 0, 0.4).send([[G.cx(c.slot) + 1.2, 6.8, 0.6], [G.cx(c.slot) + 1.2, 8.3, 0.4], [2.2, 8.5, 0.4]], 'os-release', 0.1, 0.8, 'warm').set('f:os-release', 0, 1, 0.75, 0.95).cue('land', 0.92, 2);
    F.done = ['Le fichier est dans ton dossier', 'C\'est une copie : modifier l\'une ne change pas l\'autre.'];
  }

  // --- Volumes ---
  function volumesFilm(X) {
    const { S, p } = X, one = p.verb === 'volume inspect';
    ask(X, one ? 'détails de ' + p.args[0] : 'quels volumes ?');
    const c = X.work(1.9, one ? 'Le volume a une adresse sur le disque' : 'Le moteur lit la liste des volumes', one ? '« Mountpoint » : le vrai dossier où sont tes données. C\'est Docker qui le gère, n\'y touche pas à la main.' : 'Les volumes vivent à part des conteneurs. Celui-ci existe toujours, alors que le conteneur qui l\'a rempli a disparu.', S.volumes.length ? ['v:' + S.volumes[0].name, 480] : null);
    S.volumes.forEach((v, i) => c.glow('v:' + v.name, 0.1, 1).cue('read', 0.2, i));
    answer(X, short(p.args[0] || S.volumes.length + ' volume', 24), 'La réponse revient', 'Regarde le nom : c\'est lui que tu mets devant les deux-points de `-v`.');
  }
  function volumeRm(X) {
    const { F, p } = X;
    ask(X, 'supprime ' + p.args[0]);
    X.work(2, 'Le volume est effacé, avec ses données', 'Cette fois, le fichier est perdu pour de bon. Docker refuse si un conteneur utilise encore le volume.', ['v:' + p.args[0], 480]).set('v:' + p.args[0], 1, 0, 0.3, 0.9).cue('drop', 0.35);
    answer(X, p.args[0], 'Le moteur confirme', 'Il répète le nom du volume supprimé.');
    F.done = ['Le volume n\'existe plus', 'Supprimer un conteneur ne supprime jamais un volume nommé : il faut le demander.'];
  }

  // --- Réseaux ---
  function networksFilm(X) {
    const { S } = X;
    ask(X, 'quels réseaux ?');
    const c = X.work(2.4, 'Trois réseaux d\'origine', '`bridge`, celui par défaut ; `host`, qui supprime la cloison ; `none`, qui ne relie à rien.', [[6, 9, 0.2], 560]);
    S.networks.filter(n => n.base).forEach((n, i, l) => c.glow('n:' + n.name, i / l.length, (i + 1) / l.length).cue('read', i / l.length, i));
    answer(X, S.networks.length + ' réseaux', 'La liste revient', 'La colonne DRIVER donne le type de chaque réseau.');
  }
  function networkCreate(X) {
    const { F, S, G, L, p } = X, name = p.args[p.args.length - 1], n = S.networks.find(x => x.name === name), i = L.net.get(name), internal = p.get('--internal'), mac = p.get('-d') === 'macvlan';
    ask(X, 'crée ' + name);
    X.work(2.4, mac ? 'Une prise sur ton vrai réseau' : 'Un câble commun est tendu', mac ? 'Les conteneurs branchés ici auront leur propre adresse sur ton réseau local, comme une machine de plus.' : internal ? 'Les conteneurs branchés dessus se verront entre eux. Le mur rouge au bout : aucune sortie vers Internet.' : 'C\'est un petit commutateur virtuel, dans ta machine. Pour l\'instant personne n\'y est branché.', [[6, G.ny(i), 0.2], 560])
      .send(G.toNet(i), name, 0, 0.35).set('n:' + n.name, 0, 1, 0.3, 0.85).cue('wall', 0.35, i);
    answer(X, 'son identifiant', 'Le moteur confirme', 'Il affiche l\'identifiant du réseau.');
    F.done = [`Le réseau ${name} existe`, 'Il attend des conteneurs : `--network` au lancement, ou `docker network connect` après coup.'];
  }
  function networkConnect(X) {
    const { F, G, L, p, out } = X, [name, who] = p.args, c = X.box(who), k = 'c:' + who;
    ask(X, `branche ${who} sur ${name}`);
    X.work(2.4, 'Un câble de plus', 'Le moteur branche une nouvelle carte réseau sur le conteneur, sans l\'arrêter. Il garde ses autres réseaux.', [[G.cx(c.slot) + 1, 8, 0.4], 500]).send(G.toNet(L.net.get(name)), name, 0, 0.3).set(`${k}:n:${name}`, 0, 1, 0.3, 0.8).cue('plug', 0.75).glow('n:' + name, 0.5, 1);
    if (out.length) answer(X, out[0], 'Deux réseaux à la fois', 'La fiche du conteneur le confirme : il est sur les deux.');
    F.done = [c.nets.length > 1 ? `${who} est sur ${c.nets.length} réseaux` : `${who} est sur ${name}`, 'Il peut parler à tous les conteneurs de ses réseaux. Eux ne se voient pas pour autant entre eux.'];
    F.home = [k, 520];
  }

  // --- Compose ---
  function readCompose(X, what) {
    return X.F.chapter(1.9, 'Compose lit ton fichier', what || 'Il compare ce que `compose.yaml` décrit avec ce qui existe déjà, puis il demande au moteur ce qui manque.', [[0.6, 7.4, 0.4], 520]).send(X.G.toFolder, 'compose.yaml', 0, 0.45).glow('folder', 0.2, 1).set('hl:f:compose.yaml', 0, 1, 0.3, 0.5).send(X.G.folderToEngine, 'le plan', 0.5, 0.95, 'warm');
  }
  function composeUp(X) {
    const { F, S, out, L, G } = X;
    readCompose(X);
    const wait = out.some(l => /Healthy/.test(l));
    S.networks.forEach(n => X.work(1.7, 'D\'abord le réseau', 'Compose crée un réseau rien que pour ce projet. Les services s\'y trouveront par leur nom : `web`, `cache`.', [[6, G.ny(L.net.get(n.name)), 0.3], 560]).set('n:' + n.name, 0, 1, 0.1, 0.8).cue('wall', 0.1, 0).print(1, 0.5, 0.6));
    S.volumes.forEach(v => X.work(1.5, 'Le volume', 'Il gardera les données de `cache`, même si le conteneur est supprimé.', ['v:' + v.name, 500]).set('v:' + v.name, 0, 1, 0.1, 0.7).set(`v:${v.name}:file`, 0, 0).cue('land', 0.65, 1).print(1, 0.5, 0.6));
    const order = wait ? [...S.containers].sort((a, b) => Number(!!b.health) - Number(!!a.health)) : S.containers;
    order.forEach((c, i) => {
      const k = 'c:' + c.name, s = X.work(2.8, `${short(c.name, 26)} démarre`, i ? (wait ? 'Maintenant seulement : la dépendance est prête.' : 'Même recette pour le deuxième service.') : 'Couche, cloisons, câble réseau, programme : exactement ce que ferait `docker run`.', [k, 470]);
      s.set(k + ':ly', 0, 1, 0, 0.15).set(k + ':wr', 0, 1, 0.1, 0.3).cue('land', 0.28, 6);
      [0, 1, 2].forEach(j => s.set(`${k}:w${j}`, 0, 1, 0.25 + j * 0.1, 0.45 + j * 0.1).cue('wall', 0.25 + j * 0.1, j));
      c.nets.forEach(n => s.set(`${k}:n:${n}`, 0, 1, 0.5, 0.75).cue('plug', 0.75));
      (c.mounts || []).forEach((_, j) => s.set(`${k}:m${j}`, 0, 1, 0.5, 0.75));
      s.set(k + ':po', 0, 1, 0.55, 0.8).set(k + ':pr', 0, 1, 0.5, 0.6).set(k + ':on', 0, 1, 0.7, 0.95).cue('start', 0.8).print(wait && i ? 2 : 1, 0.8, 0.95);
      if (c.health && wait) {
        const h = X.work(2.8, 'Compose attend le feu vert', 'Il ne suffit pas que `cache` soit lancé : il doit répondre. Le moteur l\'interroge jusqu\'à obtenir une bonne réponse.', [k, 460]);
        h.set(k + ':health', 0, 0, 0, 0.1).send(G.toContainer(c.slot), 'tu réponds ?', 0.05, 0.4).send([...G.toContainer(c.slot)].reverse(), 'PONG', 0.5, 0.85, 'warm').set(k + ':health', 0, 1, 0.85, 0.95).cue('ready', 0.9).print(2, 0.1, 0.9);
      }
    });
    F.done = wait ? ['Dans le bon ordre', 'L\'application n\'a démarré qu\'une fois `cache` en bonne santé.'] : ['Toute l\'application tourne', 'Un fichier, une commande : réseau, volume et conteneurs sont là.'];
  }
  function composeDown(X) {
    const { F, S } = X;
    readCompose(X, 'Il y retrouve ce qui appartient à ce projet, et seulement ça.');
    S.containers.forEach(c => vanish(X, c, true).print(1, 0.7, 0.8));
    S.networks.filter(n => !n.base).forEach(n => X.work(1.4, 'Le réseau du projet est retiré', 'Plus personne n\'y est branché.', [[6, 8.8, 0.2], 560]).set('n:' + n.name, 1, 0, 0.1, 0.8).cue('drop', 0.2).print(1, 0.5, 0.7));
    if (S.volumes.length) X.work(1.6, 'Le volume, lui, reste', 'Tes données sont gardées. Il faut ajouter `--volumes` pour les supprimer aussi.', ['v:' + S.volumes[0].name, 500]).glow('v:' + S.volumes[0].name, 0, 1).cue('ready', 0.3);
    F.done = ['Tout est rangé, sauf les données', 'Au prochain `docker compose up`, le cache retrouvera son volume.'];
  }
  function composeConfig(X) {
    const { F, G, out } = X;
    F.chapter(2.2, 'Compose lit et assemble', 'Il ouvre `compose.yaml`, voit `include`, ouvre `infra.yaml`, et fusionne les deux.', [[0, 8, 0.4], 440]).send(G.toFolder, 'lis tout', 0, 0.4).glow('folder', 0.3, 1).set('hl:f:compose.yaml', 0, 1, 0.35, 0.5).set('hl:f:infra.yaml', 0, 1, 0.55, 0.7).cue('read', 0.45, 1).cue('read', 0.65, 3);
    F.chapter(1.7, 'Le résultat s\'affiche', 'Le moteur n\'est même pas appelé : cette commande vérifie, elle ne lance rien.', [[-1.5, 7.4, 0.4], 440]).send([...G.toFolder].reverse(), out.length > 3 ? 'le modèle complet' : 'cache, web', 0, 0.7, 'warm').print(out.length, 0.5, 1);
    F.done = ['Rien n\'a démarré', 'Tu sais maintenant exactement ce que Compose ferait.'];
  }
  function composeRun(X) {
    const { F, S, L, ctx, p, out } = X, c = dress({ name: 'api-run', image: 'alpine:3.20', status: 'running', temp: true, args: ['cat', '/run/secrets/jeton'], slot: L.temp[ctx.i] || 0, base: 1, mounts: ['./jeton.txt:/run/secrets/jeton:ro'] });
    S.containers.push(c);
    readCompose(X, 'Il trouve le service `' + p.args[0] + '` et le secret déclaré à la fin du fichier.');
    birth(X, c, { quick: true });
    act(X, c, 'cat /run/secrets/jeton', out, false);
    finish(X, c);
    F.done = ['Le secret est arrivé, sans laisser de trace', 'Il était dans un fichier prêté au conteneur, pas dans l\'image.'];
  }

  // --- Le reste ---
  function curlFilm(X) {
    const { F, G, S, p, out } = X, url = p.args.find(a => /^http/.test(a)) || '', port = (url.match(/:(\d+)/) || [])[1], c = S.containers.find(o => o.run && (o.ports || []).some(x => x.startsWith(port + ':'))), closed = !c;
    const t = c || S.containers[0] || { slot: 0, name: '' }, inner = c && c.ports[0].split(':')[1], first = short(out.find(l => /<h1>|<title>|\{/.test(l)) || out[0], 30);
    F.chapter(2.6, closed ? 'La demande arrive au port ' + port : 'La demande passe par le port ' + port, closed ? 'Personne n\'écoute ici : aucun conteneur n\'est relié à ce port.' : `\`curl\` ne parle pas au moteur : il frappe au port ${port} de ta machine, et le passage mène au port ${inner} du conteneur.`, [[1.8 + t.slot * 2, 8, 0.4], 760 + t.slot * 80])
      .send(G.visit(t.slot, !closed), 'GET ' + url.replace(/^http:\/\/[^/]+/, '').padEnd(1, '/'), 0, 0.85, closed ? 'bad' : 'ok');
    if (closed) {
      F.chapter(1.8, 'Connexion refusée', 'La demande revient aussitôt.', [[0, 8, 0.4], 640]).send([...G.visit(t.slot, false)].reverse(), 'refusé', 0, 0.8, 'bad').print(out.length, 0.7, 1);
      F.done = ['Connexion refusée', (S.containers.some(o => o.run) ? 'Le conteneur tourne, mais sans `-p` rien ne relie ta machine à lui. C\'est l\'oubli le plus courant.' : 'Plus de programme, plus de passage : personne ne répond.')];
      return;
    }
    if (c.mounts && c.mounts.some(m => m.startsWith('.'))) F.chapter(1.8, 'nginx va chercher la page dans ton dossier', 'Le fichier n\'est pas dans l\'image : il est lu en direct chez toi, à chaque visite.', [[4.4, 8, 0.4], 600]).glow('folder', 0, 0.7).send(G.bindCable(c.slot), 'index.html', 0.05, 0.85, 'warm');
    F.chapter(2.4, 'La réponse prend le même chemin', c.image.startsWith('registry') ? 'Le registre répond avec la liste de ses dépôts, au format JSON.' : `\`${programOf(c)}\` renvoie la page. Elle ressort par le port, jusqu'à ton terminal.`, [[1.8 + t.slot * 2, 8, 0.4], 760 + t.slot * 80]).glow('c:' + c.name + ':proc', 0, 0.3).send([...G.visit(t.slot)].reverse(), first || '200 OK', 0.05, 0.85, 'warm').print(out.length, 0.75, 1);
    F.done = ['La page est arrivée', 'Un navigateur ferait exactement le même trajet.'];
  }

  function installFilm(X) {
    const { F } = X;
    F.hub = false;
    const c = F.chapter(3.4, 'Les paquets arrivent du dépôt de Docker', '`apt` télécharge le moteur, la commande `docker`, `containerd` et les modules, puis les installe.', [[2, 5, 0.4], 640]);
    ['docker-ce', 'docker-ce-cli', 'containerd.io', 'buildx, compose'].forEach((t, i) => c.send([[8.4, -2.5, 1], [2.1, -1, 1], [2.1, 5.8, 1]], t, i * 0.18, 0.4 + i * 0.18, 'warm'));
    c.set('engine', 0, 0.3, 0.4, 0.9);
    F.chapter(1.8, 'Le moteur démarre', 'C\'est un service : il tourne en arrière-plan et redémarrera avec la machine.', ['engine', 440]).set('engine', 0.3, 1, 0.1, 0.6).cue('start', 0.4).cue('key', 0.6);
    F.done = ['Docker est installé', 'La commande et le moteur sont deux programmes différents. Vérifions qu\'ils se parlent.'];
  }
  function versionFilm(X) {
    const { F, p, out } = X;
    if (p.verb === 'compose version') {
      F.chapter(1.6, 'Le module répond tout seul', 'Compose est un module de la commande `docker`. Pour donner sa version, il n\'a pas besoin du moteur.', ['cli', 420]).glow('cli', 0, 1).cue('read', 0.3, 2).print(out.length, 0.5, 0.8);
      return;
    }
    F.chapter(1.2, 'Le client connaît sa version', 'La première moitié de la réponse vient de la commande elle-même.', ['cli', 420]).glow('cli', 0, 1).cue('read', 0.4, 1);
    ask(X, 'et toi ?', 'Il demande la sienne au moteur', 'Si le moteur est arrêté, c\'est ici que tu verras une erreur.');
    answer(X, out[0].split('/ ')[1], 'Les deux se parlent', 'Client et serveur répondent : l\'installation est bonne.');
  }
  function fileFilm(X) {
    const { F, G, S, p, ctx, out } = X, f = D.fileOf(ctx.cmd), focus = [[-0.8, 8.2, 0.4], 460];
    if (p.tool === 'ls') { F.chapter(2, 'Le contenu de ton dossier', 'L\'archive est un fichier ordinaire, sur ta machine.', focus).send(G.toFolder, 'ls', 0, 0.4).glow('folder', 0.3, 0.8).send([...G.toFolder].reverse(), out[0], 0.5, 0.95, 'warm').print(out.length, 0.85, 1); return; }
    if (/^echo/.test(ctx.cmd)) {
      const c = F.chapter(2, f.made ? 'Le fichier est écrit' : 'Une ligne de plus dans le fichier', `\`${f.path}\` change sur ta machine. Docker n'est pas concerné.`, focus).send(G.toFolder, f.name, 0, 0.5, 'warm').glow('folder', 0.4, 1).cue('land', 0.55, 2);
      if (f.made && !ctx.before.containers.length) c.set('f:' + f.name, 0, 1, 0.5, 0.8);
      const live = S.containers.find(o => (o.mounts || []).some(m => m.startsWith('.')));
      if (live) { F.chapter(1.9, 'Le conteneur voit déjà le changement', 'C\'est le même fichier, vu des deux côtés : ni copie, ni redémarrage.', [[4.4, 8, 0.4], 600]).send(G.bindCable(live.slot), 'index.html', 0, 0.7, 'warm').glow('c:' + live.name, 0.5, 1); F.done = ['Modifié en direct', 'Recharge la page : elle a changé, sans toucher au conteneur.']; }
      return;
    }
    const recipe = /Dockerfile/.test(f.name), compose = /yaml$/.test(f.name);
    F.chapter(1.4, 'Le terminal ouvre ton fichier', `\`${p.tool}\` lit \`${f.path}\` dans ton dossier et l'affiche. Docker n'est pas concerné.`, focus).send(G.toFolder, f.name, 0, 0.7).set('hl:f:' + f.name, 0, 1, 0.6, 0.8);
    F.chapter(2, recipe ? 'La recette de l\'image' : compose ? 'La description de l\'application' : 'Le contenu du fichier', recipe ? 'Une instruction par ligne. Pour l\'instant c\'est un simple texte : rien n\'est construit tant que tu ne lances pas `docker build`.' : compose ? 'Tu décris le résultat voulu : les services, leurs ports, leurs volumes. Compose fera le nécessaire.' : 'Il est bien arrivé sur ta machine.', focus)
      .cue('read', 0, 2).send([...G.toFolder].reverse(), 'le texte', 0.05, 0.6, 'warm').print(out.length, 0.5, 1);
  }
  function genericFilm(X) {
    ask(X, short(X.p.raw.replace('docker ', ''), 30));
    answer(X, 'réponse', 'La réponse revient', 'Lis-la dans le terminal, sous le dessin.');
  }

  return { film, short, programOf };
})();
