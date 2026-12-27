// ==========================================================================
// DEVARENA - SCÈNE VIVANTE DOCKER : CE QUE L'APPRENANT PEUT TOUCHER
// Fiches des objets, explication des morceaux de la commande, essais libres
// (la commande est jouée sur une copie de l'état : la leçon ne bouge pas).
// Dépend de scene3d.js, scene-docker.js et scene-docker-films.js.
// ==========================================================================

function createDockerScene(root, lesson, hooks = {}) {
  const D = DockerWorld, copy = o => JSON.parse(JSON.stringify(o));
  const L = D.plan(lesson), G = D.geometry(L);
  let world = null;

  // --- État avant la première étape : la leçon ne donne que l'état d'après ---
  function beforeOf(i) {
    if (i > 0) return lesson.steps[i - 1].state;
    const s = lesson.steps[0], b = copy(s.state), p = D.parse(s.cmd);
    if (p.verb === 'run' && p.get('-d')) {
      const c = b.containers.find(x => x.name === p.get('--name'));
      b.containers = b.containers.filter(x => x !== c);
      if (c) b.volumes = b.volumes && b.volumes.filter(v => !(c.mounts || []).some(m => m.startsWith(v + ':')));
    }
    if (p.verb === 'build') b.images = b.images.filter(n => n !== D.withTag(p.get('-t')));
    if (p.verb === 'network create') b.networks = (b.networks || []).filter(n => D.netName(n) !== p.args[p.args.length - 1]);
    return b;
  }

  // --- Essais libres ---
  // La page servie par un conteneur à cette étape de la leçon
  function pageOf(c, i) {
    if ((c.mounts || []).some(m => m.startsWith('.'))) {
      const last = lesson.steps.slice(0, i + 1).filter(s => /^echo .*index\.html$/.test(s.cmd || '')).pop();
      return last ? [last.cmd.match(/"(.*)"/)[1]] : [''];
    }
    return ['<!DOCTYPE html>', '<html>', '<head>', '<title>Welcome to nginx!</title>', '...'];
  }
  const serves = c => /^(nginx|web-health)/.test(c.image);

  function simulate(cmd, before, ctx) {
    const p = D.parse(cmd), after = copy(before), c = after.containers.find(x => x.name === p.args[0]);
    if (p.verb === 'stop' || p.verb === 'start') { c.status = p.verb === 'stop' ? 'exited' : 'running'; return { after, out: [c.name] }; }
    if (p.verb === 'rm') { after.containers = after.containers.filter(x => x !== c); return { after, out: [c.name] }; }
    if (p.tool === 'curl') {
      const port = cmd.match(/:(\d+)/)[1], t = after.containers.find(x => x.status !== 'exited' && (x.ports || []).some(q => q.startsWith(port + ':')));
      return { after, out: t ? pageOf(t, ctx.i) : [`curl: (7) Failed to connect to localhost port ${port} after 0 ms: Couldn't connect to server`] };
    }
    if (p.verb === 'exec') {   // docker exec a ping -c 1 b
      const host = p.args[p.args.length - 1], o = after.containers.find(x => x.name === host);
      const ok = o && o.status !== 'exited' && (c.nets || []).some(n => D.netName(n) !== 'bridge' && (o.nets || []).includes(n));
      return { after, out: ok ? [`--- ${host} ping statistics ---`, '1 packets transmitted, 1 packets received, 0% packet loss'] : [`ping: bad address '${host}'`] };
    }
    return { after, out: [] };
  }

  function containerTries(c) {
    const list = [], run = c.status !== 'exited', port = (c.ports || [])[0];
    if (port && serves(c)) list.push({ label: `Ouvrir localhost:${port.split(':')[0]}`, cmd: `curl http://localhost:${port.split(':')[0]}` });
    list.push(run ? { label: `Arrêter ${c.name}`, cmd: `docker stop ${c.name}` } : { label: `Redémarrer ${c.name}`, cmd: `docker start ${c.name}` });
    list.push({ label: `Supprimer ${c.name}`, cmd: `docker rm ${run ? '-f ' : ''}${c.name}` });
    return list;
  }
  function tries(state, ctx) {
    if (ctx.idle && ctx.waiting) return [];
    const list = [], cs = state.containers || [];
    cs.filter(c => (c.ports || []).length && serves(c)).slice(0, 2).forEach(c => list.push(containerTries(c)[0]));
    const talk = cs.filter(c => c.status !== 'exited' && c.image.startsWith('alpine') && (c.nets || []).length);
    if (talk.length > 1) list.push({ label: `${talk[0].name} appelle ${talk[1].name}`, cmd: `docker exec ${talk[0].name} ping -c 1 ${talk[1].name}` });
    if (cs.length) list.push(...containerTries(cs[0]).filter(t => !/Ouvrir/.test(t.label)).slice(0, 1));
    // Pendant un essai libre, un port de la leçon peut avoir disparu : on propose quand même d'ouvrir la page, pour voir le refus
    if (ctx.free) {
      const open = c => (c.ports || []).map(p => p.split(':')[0]), now = cs.filter(c => c.status !== 'exited').flatMap(open);
      lesson.steps[ctx.i].state.containers.filter(serves).flatMap(open).filter(h => !now.includes(h) && !list.some(t => t.cmd.endsWith(':' + h)))
        .slice(0, 1).forEach(h => list.unshift({ label: `Ouvrir localhost:${h}`, cmd: `curl http://localhost:${h}` }));
    }
    return list;
  }

  // --- La commande, morceau par morceau ---
  const VERBS = {
    run: 'Crée un conteneur à partir d\'une image et le démarre.', pull: 'Télécharge une image, sans rien lancer.', push: 'Envoie une image vers un registre.', build: 'Construit une image à partir d\'un Dockerfile.',
    ps: 'Liste les conteneurs.', logs: 'Relit ce que le programme du conteneur a affiché.', exec: 'Lance un programme de plus dans un conteneur qui tourne déjà.', stop: 'Demande au programme de se terminer, puis l\'arrête.',
    start: 'Relance un conteneur arrêté, avec ses fichiers.', kill: 'Coupe le programme net.', rm: 'Supprime un conteneur.', tag: 'Donne un nom de plus à une image.', inspect: 'Affiche la fiche complète d\'un conteneur.',
    top: 'Liste les processus d\'un conteneur.', stats: 'Mesure ce que consomment les conteneurs.', port: 'Affiche les ports publiés d\'un conteneur.', cp: 'Copie un fichier entre un conteneur et ta machine.', history: 'Montre les couches d\'une image et la commande qui les a créées.',
    version: 'Affiche la version du client et celle du moteur.', 'image ls': 'Liste les images présentes sur ta machine.', 'image history': 'Montre les couches d\'une image et la commande qui les a créées.', 'image inspect': 'Affiche la fiche complète d\'une image.',
    'container prune': 'Supprime tous les conteneurs arrêtés.', 'volume ls': 'Liste les volumes.', 'volume inspect': 'Affiche la fiche d\'un volume.', 'volume rm': 'Supprime un volume et ses données.',
    'network ls': 'Liste les réseaux.', 'network create': 'Crée un réseau.', 'network connect': 'Branche un conteneur existant sur un réseau.', 'buildx build': 'Construit une image, au besoin pour plusieurs processeurs.', 'buildx imagetools': 'Lit la fiche d\'une image directement dans le registre.',
    'compose up': 'Crée et démarre tout ce que décrit compose.yaml.', 'compose down': 'Arrête et supprime les conteneurs et le réseau du projet.', 'compose ps': 'Liste les conteneurs du projet.', 'compose logs': 'Relit ce qu\'ont affiché les services.',
    'compose config': 'Affiche le modèle final, sans rien démarrer.', 'compose run': 'Lance une commande ponctuelle dans un service.', 'compose version': 'Affiche la version de Compose.'
  };
  function helpFor(o, p) {
    const v = o.v, parts = String(v).split(':');
    if (o.k === '-d' && p.verb === 'network create') return 'Le type de réseau à créer.';
    if (o.k === '-t') return p.verb === 'build' || p.verb.startsWith('buildx') ? `Le nom de l'image construite : \`${v}\`.` : 'Ajoute la date et l\'heure de chaque ligne.';
    if (o.k === '-f') return { rm: 'Force : arrête le conteneur s\'il tourne, puis le supprime.', 'container prune': 'Ne demande pas de confirmation.', build: 'Le fichier à utiliser à la place de `Dockerfile`.', inspect: 'Ne garde que le champ demandé.' }[p.verb] || 'Le format de la réponse.';
    if (o.k === '-q') return p.verb === 'ps' ? 'N\'affiche que les identifiants, pratique dans un script.' : 'Discret : n\'affiche que l\'identifiant de l\'image.';
    if (o.k === '-v') return parts[0].startsWith('$') || parts[0].startsWith('.') ? `Branche un dossier de ta machine sur \`${parts[1]}\`${parts[2] === 'ro' ? ', en lecture seule (`ro`)' : ''}.` : `Branche le volume \`${parts[0]}\` sur \`${parts[1]}\`, dans le conteneur.`;
    return {
      '-d': 'En arrière-plan : le conteneur tourne et tu récupères ton terminal.', '--rm': 'Supprime le conteneur dès que son programme se termine.', '--name': `Le nom du conteneur : \`${v}\`. Sans lui, Docker en invente un.`,
      '-p': `Relie le port ${parts[0]} de ta machine au port ${parts[1]} du conteneur.`, '-e': `Pose la variable \`${v}\` dans le conteneur.`, '-it': '`-i` garde le clavier branché, `-t` donne un vrai terminal : il faut les deux pour discuter avec un shell.',
      '-a': 'Tous, y compris les conteneurs arrêtés.', '--network': { none: 'Aucun réseau : le conteneur est isolé.', host: 'Pas de cloison réseau : il utilise directement celui de ta machine.' }[v] || `Branche le conteneur sur le réseau \`${v}\`.`,
      '--memory': 'La mémoire maximale.', '--cpus': 'La part de processeur maximale : `0.5` vaut la moitié d\'un cœur.', '--restart': { 'unless-stopped': 'Relance le conteneur s\'il s\'arrête, sauf si c\'est toi qui l\'as arrêté.' }[v] || 'Relance le conteneur quand il finit en erreur, 3 fois au plus.',
      '--volumes-from': `Reprend les volumes déjà branchés sur \`${v}\`.`, '--read-only': 'Verrouille tout le système de fichiers du conteneur.', '--tmpfs': `Un petit espace en mémoire sur \`${v}\`, effacé à l'arrêt.`, '--cap-drop': 'Retire tous les pouvoirs spéciaux de root.',
      '--user': 'L\'utilisateur qui lance le programme.', '--security-opt': 'Interdit au programme de gagner de nouveaux droits en cours de route.', '--platform': 'Le ou les processeurs visés.', '--push': 'Envoie le résultat au registre dès la fin du build.',
      '--build-arg': `Donne une valeur à \`ARG\`, seulement pendant le build : \`${v}\`.`, '--target': `S'arrête à l'étape nommée \`${v}\`.`, '--secret': 'Prête un fichier secret au build, sans le garder dans l\'image.', '--internal': 'Un réseau sans sortie vers l\'extérieur.',
      '--subnet': 'La plage d\'adresses du réseau.', '--gateway': 'L\'adresse de la passerelle.', '-o': 'Un réglage propre à ce type de réseau : ici, la carte réseau de ta machine.', '--tail': `Seulement les ${v} dernières lignes.`,
      '--filter': 'Ne garde que ce qui correspond.', '--format': 'Choisit les colonnes à afficher.', '--no-stream': 'Une seule mesure, au lieu d\'un affichage continu.', '--no-trunc': 'N\'abrège pas les lignes.', '--services': 'Seulement le nom des services.'
    }[o.k];
  }

  // « Rejouer sans » : la même commande, privée d'une option dont l'absence se voit
  function dropFor(o, p, ctx) {
    if (ctx.free || p.verb !== 'run') return null;
    const cmd = ctx.cmd.replace(' ' + o.raw.join(' '), ''), before = ctx.before, after = copy(ctx.after), c = after.containers.find(x => x.name === p.get('--name')), out = ctx.out;
    if (o.k === '-p' && c && serves(c)) { c.ports = []; return { cmd, before, after, out }; }
    if (o.k === '-v' && c && c.mounts && serves(c)) { c.mounts = []; return { cmd, before, after, out }; }
    if (o.k === '-v' && /notes-data/.test(o.v)) {
      after.volumes = (before.volumes || []).slice();
      return { cmd, before, after, out: [/cat /.test(ctx.cmd) ? 'cat: can\'t open \'/data/note.txt\': No such file or directory' : 'sh: can\'t create /data/note.txt: nonexistent directory'] };
    }
    if (o.k === '--network' && /http:\/\/web/.test(ctx.cmd)) return { cmd, before, after, out: ['wget: bad address \'web\''] };
    if (o.k === '--rm' && !/volumes-from|http|ping|platform/.test(ctx.cmd)) {
      after.containers.push({ name: 'nom-inventé', image: D.withTag(p.args[0]), status: 'exited' });
      return { cmd, before, after, out };
    }
    return null;
  }

  function words(cmd, ctx) {
    const p = D.parse(cmd);
    if (p.tool !== 'docker') return [];
    return p.words.map((w, i) => {
      if (Array.isArray(w)) {
        const text = w.join(' ');
        if (i === 0) return { text, help: VERBS[p.verb] };
        if (w[0] === '&&' || w[0] === '|') return { text, help: w[0] === '|' ? 'Le résultat est filtré par `grep`, sur ta machine.' : 'Puis, si la première commande réussit, la seconde.' };
        if (/^(run|exec|compose run)$/.test(p.verb)) {
          const first = p.words.findIndex(x => Array.isArray(x) && x !== p.words[0]) === i;
          if (first) return { text, help: p.verb === 'run' ? 'L\'image qui sert de modèle. Ce qui suit son nom est la commande à lancer.' : p.verb === 'exec' ? 'Le conteneur où entrer.' : 'Le service, tel qu\'il est nommé dans compose.yaml.' };
          return { text, help: p.verb === 'run' ? 'La commande lancée dans le conteneur, à la place de celle prévue par l\'image.' : 'Le programme à lancer à l\'intérieur.' };
        }
        if (text === '.') return { text, help: 'Le dossier envoyé au moteur pour le build : ici, le dossier courant.' };
        return { text };
      }
      const drop = dropFor(w, p, ctx);
      return { text: w.raw.join(' '), short: w.k, help: helpFor(w, p), drop };
    });
  }

  // --- Les fiches ---
  function info(id, film, end) {
    const S = film.world, c = S.containers.find(x => id === 'c:' + x.name || id.startsWith('c:' + x.name + ':'));
    if (c) {
      const part = id.slice(('c:' + c.name).length + 1), n = c.temp ? '<conteneur>' : c.name, run = c.run;
      const now = film.after.containers.find(x => x.name === c.name), acts = end && now && !c.temp ? containerTries(now) : [];
      const port = (c.ports || [])[0];
      const cards = {
        '': { title: c.temp ? 'Un conteneur éphémère' : 'Conteneur ' + c.name, text: `Lancé depuis l'image \`${c.image}\`, ${run ? 'en marche' : 'arrêté'}.` + (port ? ` Le port ${port.split(':')[0]} de ta machine mène à son port ${port.split(':')[1]}.` : '') + (c.nets.length ? ` Réseau : ${c.nets.join(', ')}.` : ''), code: `docker inspect ${n}`, tries: acts },
        base: { title: 'Le socle : l\'image', text: `Les couches de \`${c.image}\`, en lecture seule. Dix conteneurs de la même image partagent les mêmes couches sur le disque.`, code: `docker image history ${c.image}` },
        write: c.readonly ? { title: 'Couche verrouillée', text: 'Avec `--read-only`, le conteneur ne peut rien écrire ici. Un intrus ne pourrait pas y laisser de programme.', code: `docker inspect -f '{{.HostConfig.ReadonlyRootfs}}' ${n}` }
          : { title: 'La couche du conteneur', text: 'Tout ce qu\'il écrit va ici. Elle survit à un arrêt, mais `docker rm` la supprime : d\'où les volumes.', code: `docker diff ${n}` },
        pid: { title: 'Cloison : processus', text: 'Le conteneur ne voit que ses propres programmes. Dans Linux, ça s\'appelle un espace de noms (namespace) PID.', code: `docker top ${n}` },
        mnt: { title: 'Cloison : fichiers', text: 'Il voit ses propres fichiers, ceux de l\'image, et pas ceux de ta machine.', code: `docker exec ${n} ls /` },
        net: { title: 'Cloison : réseau', text: 'Il a sa propre carte réseau et sa propre adresse. Son port 80 n\'est pas celui de ta machine.', code: `docker inspect ${n}` },
        cap: { title: 'Le plafond', text: `Limite fixée au lancement : ${c.limits}. C'est le noyau qui la fait respecter (cgroups).`, code: `docker stats --no-stream ${n}` },
        port: { title: 'Le port publié', text: port ? `${port.split(':')[0]} est côté machine, ${port.split(':')[1]} côté conteneur. Sans \`-p\`, ce passage n'existe pas.` : '', code: `docker port ${n}`, tries: acts.filter(t => /Ouvrir/.test(t.label)) },
        proc: { title: DockerFilms.programOf(c), text: run ? 'C\'est lui, le conteneur. S\'il s\'arrête, le conteneur s\'arrête : aucun système ne tourne derrière.' : 'Le programme est éteint. Il ne consomme plus rien, mais le conteneur existe toujours.', code: `docker logs ${n}`, tries: acts.filter(t => /Arrêter|Redémarrer/.test(t.label)) },
        ex: { title: 'Le programme invité', text: 'Lancé par `docker exec`, il partage les cloisons du programme principal. Quand il finit, le conteneur continue.', code: `docker top ${n}` },
        env: { title: 'Variables d\'environnement', text: `\`${(c.env || []).join('`, `')}\` : des réglages lus par le programme au démarrage. Attention, \`docker inspect\` les affiche en clair.`, code: `docker exec ${n} printenv` },
        health: { title: 'Contrôle de santé', text: 'Un petit test lancé régulièrement dans le conteneur. Jaune : pas encore connu. Vert : tout va bien. Rouge : le programme tourne mais ne répond plus.', code: `docker inspect -f '{{.State.Health.Status}}' ${n}` },
        store: { title: 'Images rangées dans le registre', text: S.stored.map(s => s.name).join(', ') + '. Elles sont dans ce registre, en plus de celles de ta machine.', code: 'curl http://localhost:5000/v2/_catalog' }
      };
      return cards[part] || cards[''];
    }
    const n = id.slice(id.indexOf(':') + 1), im = S.images.find(x => 'i:' + x.name === id);
    if (im) return { title: im.ghost ? 'Étape de compilation' : im.name, text: im.alias ? 'Un autre nom pour la même image. Rien n\'est copié.' : im.ghost ? 'Elle contient le compilateur. Elle sert à fabriquer le programme, puis elle est laissée de côté.' : (im.known ? `${im.count} couche${im.count > 1 ? 's' : ''} en lecture seule. ` : 'Des couches en lecture seule. ') + (im.own ? 'En violet, celles ajoutées par ton Dockerfile. ' : '') + 'Ces couches ne sont présentes qu\'une fois sur le disque, même avec dix conteneurs.', code: im.ghost ? null : `docker image history ${im.name}` };
    if (id.startsWith('v:')) return { title: 'Volume ' + n, text: 'Un dossier géré par Docker, en dehors des conteneurs. Il survit quand on les supprime.', code: `docker volume inspect ${n}` };
    if (id.startsWith('n:')) {
      const on = film.after.containers.filter(x => (x.nets || []).map(D.netName).includes(n)).map(x => x.name);
      return { title: 'Réseau ' + n, text: { host: 'Pas un vrai câble : avec lui, le conteneur utilise directement la carte réseau de ta machine.', none: 'Aucune connexion : le conteneur ne parle qu\'à lui-même.' }[n] || (on.length ? `Branchés dessus : ${on.join(', ')}.` : 'Personne n\'y est branché pour l\'instant.') + (n === 'bridge' ? ' C\'est le réseau par défaut : les noms n\'y sont pas traduits.' : ' Les conteneurs s\'y trouvent par leur nom.'), code: `docker network inspect ${n}` };
    }
    return {
      cli: { title: 'Ton terminal', text: 'La commande `docker` est un messager : elle transforme ce que tu tapes en demande, l\'envoie au moteur et affiche sa réponse.', code: 'docker version' },
      engine: { title: 'Le moteur Docker', text: '`dockerd` est un service qui tourne en arrière-plan. Ferme ton terminal : il continue, et tes conteneurs aussi.', code: 'docker info' },
      hub: { title: 'Docker Hub', text: 'Un entrepôt public d\'images. Sans adresse précisée, `nginx:1.27` veut dire `docker.io/library/nginx:1.27`.', code: 'docker pull nginx:1.27' },
      folder: { title: 'Ton dossier', text: 'Tes fichiers à toi, sur ta machine' + (L.files.size ? ' : ' + [...L.files.keys()].join(', ') : '') + '. Un conteneur ne les voit que si tu les lui branches.', code: 'ls' }
    }[id] || null;
  }

  const decor = {
    film(ctx) { const f = DockerFilms.film(ctx, L, G); world = f.world; return f; },
    draw: D.draw, view: D.view, spot: id => G.spot(id, world), info, words, tries, simulate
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
