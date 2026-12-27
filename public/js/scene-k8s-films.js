// ==========================================================================
// DEVARENA - SCÈNE VIVANTE : LES FILMS KUBERNETES
// Presque tout suit le même chemin : la demande arrive à l'API, une fiche est rangée,
// les contrôleurs voient l'écart, le planificateur choisit un nœud, le kubelet lance.
// Chaque film lit la commande tapée, l'état avant/après et la vraie sortie de la leçon.
// Dépend de scene3d.js et scene-k8s.js.
// ==========================================================================

const K8sFilms = (() => {
  const K = K8sWorld;
  const short = (s, n = 34) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const plural = (n, one, many) => `${n} ${n > 1 ? many || one + 's' : one}`;
  const KIND_OF = {
    pod: 'Pod', po: 'Pod', node: 'Node', no: 'Node', namespace: 'Namespace', ns: 'Namespace', deployment: 'Deployment', deploy: 'Deployment', replicaset: 'ReplicaSet', service: 'Service', svc: 'Service', endpoint: 'Endpoints',
    configmap: 'ConfigMap', secret: 'Secret', pvc: 'PersistentVolumeClaim', job: 'Job', cronjob: 'CronJob', hpa: 'HorizontalPodAutoscaler', ingressclass: 'IngressClass', ingress: 'Ingress', daemonset: 'DaemonSet', event: 'Events', quota: 'ResourceQuota'
  };
  const kindOf = w => { w = String(w || '').toLowerCase().split('/')[0]; return KIND_OF[w] || KIND_OF[w.replace(/s$/, '')] || ''; };

  // Ce que chaque fiche veut dire, au moment où elle est rangée
  const STORED = {
    Deployment: o => `Un Deployment n'est pas un programme. C'est une fiche qui dit : « je veux ${plural(o.replicas, 'copie')} de \`${short(o.image, 26)}\` ».`,
    StatefulSet: o => `La fiche demande ${plural(o.replicas, 'pod')} numérotés, chacun avec son disque et son nom fixe.`,
    DaemonSet: () => 'La fiche ne donne pas de nombre : elle demande un pod sur chaque nœud.',
    Job: () => 'La fiche demande un travail à finir une fois, pas un programme qui tourne sans arrêt.',
    CronJob: o => `La fiche garde un horaire, \`${o.schedule}\`, et le modèle du Job à créer à chaque fois. Rien ne démarre maintenant.`,
    Service: o => `La fiche donne un nom fixe et une règle : envoyer vers les pods qui portent \`${o.sel}\`.`,
    Ingress: o => `La fiche dit : ce qui demande \`${o.host}\` va au service \`${o.to}\`. C'est Traefik qui la lira.`,
    ConfigMap: o => `Des réglages, en clair : ${o.keys.map(k => '`' + k + '`').join(', ')}. Aucun pod ne les utilise encore.`,
    Secret: o => `La valeur \`${o.keys[0]}\` est rangée à part, encodée en base64. Encodée ne veut pas dire chiffrée.`,
    PersistentVolumeClaim: o => `Une demande : « il me faut ${o.size || 'un disque'} ». Ce n'est pas encore un disque.`,
    NetworkPolicy: o => o.deny ? 'La règle vise tous les pods du namespace et ne laisse entrer personne.' : `La règle laisse passer ceux qui portent \`${o.allow}\` vers les pods \`${o.sel}\`.`,
    Role: o => `Une liste de droits : ${o.verbs.map(v => '`' + v + '`').join(', ')} sur les pods. Personne ne la possède encore.`,
    RoleBinding: o => `Le lien : le compte \`${o.to}\` reçoit les droits de \`${o.role}\`.`,
    HorizontalPodAutoscaler: o => `La règle : viser ${o.target} % du processeur demandé, entre ${o.min} et ${o.max} pods.`,
    ResourceQuota: o => `Un plafond pour tout le namespace : ${plural(o.hard, 'pod')} au plus.`,
    LimitRange: () => 'Des valeurs par défaut, posées sur chaque conteneur qui n\'en donne pas.',
    Namespace: () => 'Le namespace porte maintenant une règle : seuls les pods assez protégés seront acceptés.',
    ServiceAccount: () => 'Une identité pour un programme.'
  };

  // --- Le monde du film : tout ce qui existe avant et après ---
  function world(ctx, L) {
    (ctx.after.objects || []).forEach(o => { if (!L.obj.has(K.key(o))) L.obj.set(K.key(o), L.obj.size); });
    const { before: b, after: a } = ctx, list = (s, k) => s[k] || [], find = (s, k, f) => list(s, k).find(f);
    const objects = [...list(b, 'objects'), ...list(a, 'objects').filter(o => !find(b, 'objects', x => K.key(x) === K.key(o)))].map(o => {
      const now = find(a, 'objects', x => K.key(x) === K.key(o)), was = find(b, 'objects', x => K.key(x) === K.key(o)), n = count(a);
      const more = { base: now ? 1 : 0, was: now && was ? { ...was, used: count(b) } : null };
      return { ...(now || was), ...more, used: n };
    });
    const pods = [...list(b, 'pods'), ...list(a, 'pods').filter(p => !find(b, 'pods', x => x.name === p.name))].map(p => {
      const now = find(a, 'pods', x => x.name === p.name), q = now || p;
      return { ...q, base: now ? 1 : 0, placed: q.status === 'Pending' ? 0 : 1, isReady: K.isReady(q), slot: L.zones && p.name === 'web' && !p.ns ? 2 : L.slot.get(p.name) ?? 0, was: find(b, 'pods', x => x.name === p.name) || null, now };
    });
    // Un pod né pendant un essai libre prend une place libre
    pods.filter(p => !L.slot.has(p.name)).forEach(p => {
      const same = pods.filter(x => x !== p && (x.node || 0) === (p.node || 0) && (L.slot.has(x.name) || x.seated)), used = new Set(same.filter(x => x.now).map(x => x.slot)), all = new Set(same.map(x => x.slot));
      let i = 0;
      while (all.has(i)) i++;
      if (i >= L.room) { i = 0; while (used.has(i)) i++; }
      p.slot = i % Math.max(L.room, 1);
      p.seated = true;
    });
    let w = 0;
    pods.filter(p => p.status === 'Pending' || !p.was || p.was.status === 'Pending').forEach(p => { p.waitSlot = w++; });
    const nodes = Math.max(a.nodes || 1, b.nodes || 1), nb = b.node || {}, na = a.node || {};
    return { objects, pods, nodes, node: { ...na, labels: na.labels || nb.labels || [], wasTaint: nb.taint }, spaces: a.spaces || [], addons: a.addons || [] };
  }
  const count = s => (s.pods || []).length;

  // --- Le tournage ---
  function film(ctx, L, G) {
    const F = new Scene3d.Film(), S = world(ctx, L), out = ctx.out || [];
    Object.assign(F, { plan: L, geo: G, world: S, i: ctx.i });
    const X = { F, S, L, G, out, ctx, used: new Set(), quick: ctx.free || ctx.i > L.first && L.first >= 0 };
    X.pod = n => S.pods.find(p => p.name === n);
    X.obj = (kind, n) => S.objects.find(o => o.kind === kind && (!n || o.name === n));
    X.ri = o => S.objects.filter(x => x.kind === 'Service').indexOf(o);
    // Un chapitre où un organe du cluster travaille
    X.work = (who, ...a) => { const c = F.chapter(...a); c.busy = who; return c; };
    // Ce qui change et qu'aucun chapitre n'a encore montré
    X.fresh = (list, f = () => true) => { const r = list.filter(o => !X.used.has(o) && f(o)); r.forEach(o => X.used.add(o)); return r; };
    X.born = f => X.fresh(S.pods, p => p.now && !p.was && (!f || f(p)));
    X.gone = f => X.fresh(S.pods, p => p.was && !p.now && (!f || f(p)));
    X.moved = f => X.fresh(S.pods, p => p.was && p.now && ((p.was.status || '') !== (p.now.status || '')) && (!f || f(p)));
    F.home = ['node', 560];
    if (!ctx.cmd) lecture(X);
    else {
      const parts = K.chain(ctx.cmd);
      parts.forEach((c, i) => {
        X.p = K.parse(c);
        X.last = i === parts.length - 1;
        X.first = i === 0;
        F.done = null; // la phrase de fin est celle de la dernière commande
        X.lines = X.last ? out.length : X.p.verb === 'get' ? 2 : 1;
        (PICK[X.p.tool === 'kubectl' ? X.p.verb : X.p.tool] || local)(X);
      });
      settle(X);
    }
    if (!F.done) { const c = F.chapters[F.chapters.length - 1]; F.done = [c.title, c.text]; }
    return F;
  }

  // Le début et la fin de presque toutes les commandes
  function ask(X, what, title, text) {
    if (!X.first) return X.F.chapter(1.1, 'Puis la suite', 'La première commande a réussi : `kubectl` envoie la deuxième.', ['left', 520]).send(X.G.toApi, what, 0.05, 0.8);
    // L'explication complète dans les premières leçons, puis une phrase courte
    const full = /-[1-3]$/.test(X.L.id), read = /^(get|describe|logs|top|explain|api-resources|rollout status|rollout history|auth can-i)$/.test(X.p.verb), inside = /^(exec|cp)$/.test(X.p.verb);
    return X.F.chapter(full || title ? 1.6 : 1.2, title || (full ? 'La demande part vers l\'API' : read ? 'Une question à l\'API' : inside ? 'L\'API sert d\'intermédiaire' : 'Un changement demandé à l\'API'),
      text || (full ? '`kubectl` ne fait rien lui-même : il transmet ta demande à l\'API, la seule porte du cluster.' : read ? 'Lire ne change rien dans le cluster.' : inside ? 'Ta machine ne parle jamais directement au nœud.' : 'Elle vérifie d\'abord que tu en as le droit et que la demande est valide.'), ['left', 520]).send(X.G.toApi, what, 0.1, 0.8);
  }
  function answer(X, what, title, text, tone = 'warm') {
    const c = X.F.chapter(1.6, title, text, ['left', 520]).send([...X.G.toApi].reverse(), what, 0.05, 0.7, tone);
    c.print(X.lines, 0.65, 0.98);
    return c;
  }
  // kubectl lit d'abord un fichier de ton dossier
  function sendFile(X, names, what) {
    names = names.filter(n => X.L.files.has(n));
    const c = X.F.chapter(2, 'Ton fichier part vers l\'API', '`kubectl` lit le YAML sur ta machine et envoie son contenu à l\'API. Le fichier, lui, reste chez toi.', [[-1.6, 7.4, 0.4], 560]);
    names.forEach((n, i) => c.glow('f:' + n, 0.1 * i, 0.5 + 0.1 * i));
    return c.send(X.G.fromFolder, what || short(names[0] || 'YAML', 26), 0.15, 0.85, 'warm');
  }

  // Des fiches sont rangées dans la mémoire
  function store(X, list, text) {
    if (!list.length) return null;
    const { G, L } = X, o = list[0], one = list.length === 1;
    const c = X.work('api', 1.7 + 0.35 * (list.length - 1), one ? 'L\'API vérifie, puis range la fiche' : `L'API range ${list.length} fiches`, text || (one ? STORED[o.kind](o) : 'Une fiche par objet décrit. Rien ne tourne encore : c\'est ce que tu veux, pas ce qui existe.'), [[3.4, 2.6, 0.6], 520]);
    list.forEach((x, i) => {
      const a = i * 0.5 / list.length, id = 'o:' + K.key(x);
      c.send(G.toMemory(L.obj.get(K.key(x)) || 0), i ? '' : short(`${K.SHORT[x.kind] || x.kind} ${x.name}`, 30), a, a + 0.4).set(id, 0, 1, a + 0.25, a + 0.5).cue('land', a + 0.5, i);
      if (x.kind === 'Service' || x.kind === 'NetworkPolicy') { /* la suite se voit sur le nœud, dans le même mouvement */ }
    });
    return c;
  }
  const newObjects = (X, f) => X.fresh(X.S.objects, o => o.base && !o.was && (!f || f(o)));
  // Le contenu d'une fiche, sans ce que la scène y a ajouté
  const content = o => JSON.stringify(Object.keys(o).filter(k => !/^(base|was|used)$/.test(k)).sort().map(k => [k, o[k]]));
  const changed = (X, f) => X.fresh(X.S.objects, o => o.base && o.was && content(o) !== content(o.was) && (!f || f(o)));
  function rewrite(X, o, title, text, what) {
    const id = 'o:' + K.key(o);
    return X.work('api', 1.7, title || 'L\'API corrige la fiche', text, [[3.4, 2.6, 0.6], 520]).send(X.G.toMemory(X.L.obj.get(K.key(o)) || 0), what || 'modifie', 0, 0.45).set('rev:' + K.key(o), 0, 1, 0.45, 0.5).glow(id, 0.4, 1).cue('land', 0.5, 2);
  }

  // --- Naissance des pods ---
  const WHY = {
    cpu: p => `\`${p.name}\` réserve ${p.need}. Aucun nœud n'a cette place, alors il attend. Il attendra tant que rien ne change.`,
    cordon: () => 'Le nœud est fermé aux nouveaux pods, et il n\'y en a pas d\'autre. Le pod reste en attente, ceux déjà en place continuent.',
    taint: () => 'Le nœud repousse les pods qui ne tolèrent pas sa taint, et il n\'y en a pas d\'autre. Le pod attend.',
    selector: () => 'Le pod exige un nœud étiqueté `disktype=ssd`. Aucun ne porte cette étiquette, alors il attend.'
  };
  function birth(X, pods, { have = null, want = null } = {}) {
    if (!pods.length) return;
    const { F, G, S } = X, n = pods.length, stuck = pods.filter(p => p.status === 'Pending'), go = pods.filter(p => p.status !== 'Pending'), owner = pods[0].owner, k = p => 'p:' + p.name;
    const step = i => i * 0.45 / Math.max(1, n), kind = owner && owner.split('/')[0], who = n > 1 ? `${n} pods` : 'un pod';
    pods.forEach(p => { F.chapters.length && F.chapters[0].set(k(p) + ':vis', 0, 0, 0, 0.001); });
    if (X.quick && go.length) {
      const c = X.work(owner ? 'ctl' : 'sch', 2.6 + 0.3 * n, owner ? `Le contrôleur crée ${who}` : 'Le pod trouve sa place', owner && have !== null ? `${plural(want, 'copie')} sur la fiche, ${have} en vie : il manque ${who}. Le planificateur les place, le kubelet les lance.`.replace('les place, le kubelet les lance', n > 1 ? 'les place, le kubelet les lance' : 'le place, le kubelet le lance') : 'L\'API l\'enregistre, le planificateur lui choisit un nœud, le kubelet le lance. Le même chemin que tout à l\'heure, en accéléré.', [[8.5, 5.4, 0.5], 760]);
      if (owner) c.send(G.toCtl, '', 0, 0.2);
      pods.forEach((p, i) => { const a = 0.1 + step(i); c.set(k(p) + ':vis', 0, 1, a, a + 0.12).set(k(p) + ':at', 0, p.placed, a + 0.14, a + 0.34).cue('plug', a + 0.34, i); if (p.placed) begin(c, p, a + 0.36, a + 0.5); });
      if (stuck.length) refuse(X, stuck);
      after(X, go);
      return;
    }
    const c = X.work(owner ? 'ctl' : 'api', 2, owner ? 'Un contrôleur voit l\'écart' : 'L\'API enregistre le pod', owner
      ? (kind === 'DaemonSet' ? 'Un nœud, aucun pod : il en crée un pour ce nœud. Un deuxième nœud en aurait un aussi.' : kind === 'StatefulSet' ? `Il en crée ${n}, numérotés, l'un après l'autre : \`${pods[0].name}\` d'abord. Avec chacun, une demande de disque à son nom.` : kind === 'Job' ? 'Le travail n\'est pas fait et aucun pod ne s\'en occupe : il en crée un.' : `La fiche en demande ${want ?? n}, il y en a ${have ?? 0}. Il crée ${who}, sans nœud pour l'instant.`)
      : 'Le pod existe déjà sur le papier, mais il n\'a pas de nœud. Il attend.', [[4.9, 5.6, 0.5], 540]);
    if (owner) c.send(G.toCtl, kind === 'DaemonSet' || kind === 'Job' ? 'nouvelle fiche' : `écart : ${(want ?? n) - (have ?? 0)}`, 0, 0.35).send(G.ctlToWait(pods[0].waitSlot || 0), '', 0.35, 0.6);
    if (kind === 'StatefulSet') pods.map(p => X.obj('PersistentVolumeClaim', p.pvc)).filter(o => o && !o.was).forEach((o, i) => { F.chapters[0].set('o:' + K.key(o), 0, 0, 0, 0.001); c.set('o:' + K.key(o), 0, 1, 0.5 + 0.2 * i, 0.75 + 0.2 * i); });
    pods.forEach((p, i) => { const a = (owner ? 0.5 : 0.2) + step(i); c.set(k(p) + ':vis', 0, 1, a, Math.min(1, a + 0.3)).set(k(p) + ':at', 0, 0, a, a + 0.01).cue('land', Math.min(1, a + 0.3), i); });
    if (go.length) {
      const s = X.work('sch', 1.9, 'Le planificateur choisit un nœud', S.nodes > 1 ? 'Il regarde ce que chaque pod réserve et la place libre sur chaque nœud, puis écrit son choix dans la fiche du pod.' : 'Il regarde ce que le pod réserve et la place libre. Notre cluster n\'a qu\'un nœud : le choix est vite fait.', [[8, 5.8, 0.5], 660]).send(G.toSch, 'quel nœud ?', 0, 0.3);
      go.forEach((p, i) => { const a = 0.3 + step(i); s.set(k(p) + ':at', 0, 1, a, Math.min(1, a + 0.4)).cue('plug', Math.min(1, a + 0.38), i); });
    }
    if (stuck.length) refuse(X, stuck);
    if (go.length) launch(X, go);
    after(X, go);
  }
  function refuse(X, pods) {
    const p = pods[0];
    const c = X.work('sch', 2, 'Aucun nœud ne convient', (WHY[p.why] || WHY.cpu)(p), [[6.6, 5.6, 0.5], 560]).send(X.G.toSch, 'quel nœud ?', 0, 0.35).cue('deny', 0.55);
    pods.forEach(q => c.set('p:' + q.name + ':vis', q.was ? 1 : 0, 1, 0, 0.2).set('p:' + q.name + ':at', 0, 0, 0, 0.01).glow('p:' + q.name, 0.4, 1));
    X.F.home = ['wait', 480];
  }
  // Le kubelet lance les conteneurs. begin() pose les valeurs, launch() raconte.
  function begin(c, p, a, b) {
    const k = 'p:' + p.name + ':', st = p.status;
    c.set(k + 'run', 0, 0, 0, 0.001).set(k + 'rd', 0, 0, 0, 0.001).set(k + 'bad', 0, 0, 0, 0.001).set(k + 'done', 0, 0, 0, 0.001).set(k + 'ini', 0, 0, 0, 0.001);
    (p.env || []).length && c.set(k + 'env', 0, 1, Math.max(0, a - 0.1), a);
    if (p.pvc) c.set(k + 'pvc', 0, 1, Math.max(0, a - 0.1), b);
    if (st === 'ContainerCreating') return;
    if (/ImagePull/.test(st)) { c.set(k + 'bad', 0, 1, b, b + 0.02).cue('deny', b); return; }
    if (p.init) { c.set(k + 'ini', 0, 1, a, a + 0.1).cue('start', a); if (st === 'Init') return; c.set(k + 'ini', 1, 0, b - 0.05, b); }
    c.set(k + 'run', 0, 1, a, b).cue('start', a);
    if (st === 'CrashLoopBackOff') return;
    if (p.ready !== false) c.set(k + 'rd', 0, 1, b, Math.min(1, b + 0.06));
  }
  function launch(X, pods) {
    const { G } = X, p = pods[0], pull = /ImagePull/.test(p.status), n = pods.length, slow = p.status === 'ContainerCreating';
    const o = p.pvc && X.obj('PersistentVolumeClaim', p.pvc);
    (p.env || []).forEach(e => {
      const [kind, name] = e.split('/');
      X.work('kubelet', 2, kind === 'Secret' ? 'Le Secret est remis au pod' : 'Les réglages sont remis au pod', `Le kubelet demande \`${name}\` à l'API et le pose dans le pod avant de lancer le programme. L'image, elle, ne change pas.`, [[9, 5, 0.5], 700])
        .send([...G.toMemory(X.L.obj.get(e) || 0)].reverse(), short(name, 24), 0, 0.35, 'warm').send([...G.toKubelet(), ...G.toPod(p.slot)], short(name, 24), 0.35, 0.85, 'warm').set(`p:${p.name}:env`, 0, 1, 0.8, 1).cue('land', 0.98, 3).glow('o:' + e, 0, 0.4);
    });
    if (o && X.fresh([o], () => !o.was || o.was.status !== 'Bound').length) {
      const c = X.work('kubelet', 2.2, pods.length > 1 ? 'Un disque pour chacun' : 'Le disque est créé et branché', pods.length > 1 ? 'Chaque demande reçoit son propre disque, monté dans le pod du même numéro. Ils ne partagent rien.' : 'Un pod en a enfin besoin : le disque est créé sur ce nœud, puis monté dans le pod. La demande passe à `Bound`.', ['v:' + o.name, 480]);
      pods.filter(q => q.pvc).forEach((q, i) => c.set('v:' + q.pvc, 0, 1, 0.1 * i, 0.4 + 0.1 * i).set(`v:${q.pvc}:file`, 0, 0, 0, 0.01).set(`p:${q.name}:pvc`, 0, 1, 0.5, 0.85).cue('land', 0.4 + 0.1 * i, i).cue('plug', 0.85));
      c.set('rev:' + K.key(o), 0, 1, 0.4, 0.42);
      pods.filter(q => q.pvc).forEach(q => X.used.add(X.obj('PersistentVolumeClaim', q.pvc)));
    }
    const c = X.work('kubelet', 1.9 + 0.2 * n, pull ? 'Le kubelet ne trouve pas l\'image' : 'Le kubelet lance le conteneur',
      pull ? `Aucun registre ne connaît \`${short(p.image, 30)}\`. Le pod a un nœud, mais rien à y lancer. Le kubelet réessaiera, de moins en moins souvent.`
        : slow ? 'L\'agent du nœud voit arriver le pod. Il prépare le réseau et l\'image, puis lancera le programme.' : 'C\'est l\'agent du nœud. Il voit le pod qui lui est confié, prépare son réseau et son image, puis lance le programme.', ['node', 600]).send(G.toKubelet(p.node), n > 1 ? `${n} pods à lancer` : 'un pod à lancer', 0, 0.3);
    pods.forEach((q, i) => { const a = 0.35 + i * 0.4 / n; c.send(G.toPod(q.slot, q.node), '', a - 0.1, a + 0.1); begin(c, q, a + 0.1, Math.min(0.94, a + 0.35)); });
  }

  // Ce qui se passe une fois le programme lancé : sonde, travail à faire, panne
  function after(X, pods) {
    const { G } = X;
    pods.forEach(p => {
      const k = 'p:' + p.name + ':', f = ['p:' + p.name, 440];
      if (p.secure && !X.quick) X.work('kubelet', 1.8, 'Un pod verrouillé', 'Utilisateur 1000 au lieu de root, disque en lecture seule, aucun pouvoir spécial. Un intrus n\'y ferait pas grand-chose.', f).glow('p:' + p.name, 0, 1).cue('wall', 0.2, 1);
      if (p.ready === false) X.work('kubelet', 2.4, 'La sonde échoue', 'Le programme tourne, mais la page testée répond 404. Le kubelet laisse le pod hors service : aucun trafic ne lui sera envoyé.', f).send(G.toPod(p.slot), 'GET /absent', 0, 0.45).send([...G.toPod(p.slot)].reverse(), '404', 0.5, 0.95, 'bad');
      else if (p.why === undefined && X.probe && K.isReady(p)) X.work('kubelet', 2, 'La sonde répond', 'Le kubelet frappe à la porte toutes les 2 secondes. La page arrive : le pod est déclaré prêt et peut recevoir du trafic.', f).send(G.toPod(p.slot), 'GET /', 0, 0.45).send([...G.toPod(p.slot)].reverse(), '200', 0.5, 0.95, 'warm').cue('ready', 0.95);
      if (p.owner === 'Job/calcul' && p.status === 'Running') return;
      if (p.status === 'Completed' || p.status === 'Error') errand(X, p);
      if (p.status === 'CrashLoopBackOff' && X.p.prog.length) {
        const c = X.work('kubelet', 3, 'Il finit, et on le relance', 'Un pod ordinaire doit tourner sans arrêt. Le programme se termine, le kubelet croit à une panne et le relance, encore et encore.', f);
        [0, 1].forEach(i => c.set(k + 'run', i ? 0 : 1, 1, 0.5 * i, 0.12 + 0.5 * i).set(k + 'run', 1, 0, 0.2 + 0.5 * i, 0.4 + 0.5 * i).cue('start', 0.5 * i).cue('stop', 0.2 + 0.5 * i));
        c.set(k + 'bad', 0, 1, 0.9, 0.92);
      }
      if (p.status === 'Init') X.work('kubelet', 1.9, 'D\'abord la préparation', 'L\'init container travaille seul. Le conteneur principal attend qu\'il ait fini pour démarrer.', f).glow(k + 'init', 0, 1).cue('spin', 0.2);
      if ((p.containers || []).length > 1) X.work('kubelet', 1.9, 'Deux conteneurs dans le même pod', 'Ils partagent la même adresse et les mêmes volumes. Celui de droite lit les lignes que l\'autre écrit.', f).glow(k + 'c1', 0.1, 0.9).cue('read', 0.3, 1);
      if (p.pvc && /ecrivain/.test(p.name)) X.work('kubelet', 1.8, 'Le pod écrit dans son disque', 'Le fichier ne va pas dans le conteneur : il va dans le disque, qui vit en dehors.', ['v:' + p.pvc, 460]).glow('p:' + p.name, 0, 0.6).set(`v:${p.pvc}:file`, 0, 1, 0.4, 0.8).cue('land', 0.8, 3);
      else if (p.pvc && !/lecteur/.test(p.name)) X.F.chapters[X.F.chapters.length - 1].set(`v:${p.pvc}:file`, 0, 1, 0.8, 0.99);
    });
  }

  // Le pod à usage unique : il fait sa course, puis s'arrête
  function errand(X, p) {
    const k = 'p:' + p.name + ':', prog = X.p.prog.join(' '), ok = p.status === 'Completed', f = ['p:' + p.name, 460];
    if (/^wget/.test(prog)) call(X, p, prog);
    else if (/^nslookup/.test(prog)) lookup(X, p, 'web');
    else if (p.pvc) X.F.chapter(2, 'Le même disque, un autre pod', 'Le fichier écrit par `ecrivain` est toujours là. Le nouveau pod le lit et l\'affiche.', ['v:' + p.pvc, 460]).glow('v:' + p.pvc, 0, 0.7).cue('read', 0.3, 2);
    X.F.chapter(1.5, ok ? 'Il a fini, il s\'arrête' : 'Il s\'arrête en erreur', ok ? 'Le pod passe à `Completed`. Il ne tourne plus, mais il reste dans la liste pour qu\'on puisse lire ses journaux.' : 'Le programme rend une erreur, le pod passe à `Error`. Ses journaux restent lisibles.', f)
      .set(k + 'run', 1, 0, 0.1, 0.5).set(k + 'rd', 1, 0, 0.1, 0.12).set(k + (ok ? 'done' : 'bad'), 0, 1, 0.45, 0.55).cue(ok ? 'stop' : 'deny', 0.1);
  }
  function lookup(X, p, host) {
    const { G, S } = X, s = X.obj('Service', host);
    if (!S.addons.includes('dns')) return;
    X.F.chapter(2.2, 'D\'abord l\'annuaire', `Le pod ne connaît que le nom \`${host}\`. Il demande à CoreDNS, qui répond avec l'adresse fixe du service${s ? '' : ' s\'il existe'}.`, [[10.6, 3.8, 0.5], 560]).glow('addon', 0.3, 0.7).send(G.toAddon(p.slot), host + ' ?', 0, 0.45).send(G.addonToPod(p.slot), s ? '10.43.…' : 'inconnu', 0.5, 0.95, s ? 'warm' : 'bad');
  }
  const allowed = (X, client, target) => {
    const rules = X.S.objects.filter(o => o.kind === 'NetworkPolicy' && o.base);
    return !rules.some(o => o.deny) || rules.some(o => o.allow && (client.labels || []).includes(o.allow) && K.matches(o.sel, target));
  };
  function call(X, p, prog) {
    const { G, S } = X, url = (prog.match(/http:\/\/(\S+)/) || [])[1] || '', host = url.split(/[:/]/)[0], head = (prog.match(/Host: ?([\w.-]+)/) || [])[1];
    if (/traefik/.test(host)) {
      const rule = S.objects.find(o => o.kind === 'Ingress' && o.host === head), t = S.pods.find(q => q.isReady && q.owner);
      X.F.chapter(2.2, 'La demande arrive chez Traefik', `Il ne regarde pas seulement l'adresse : il lit le nom demandé, \`${head}\`, et cherche une fiche Ingress qui en parle.`, [[10.6, 3.6, 0.5], 560]).send(G.toAddon(p.slot), 'Host: ' + head, 0, 0.6).glow('addon', 0.5, 1).cue('read', 0.8, 2);
      if (rule && t) X.F.chapter(2.8, 'La règle existe, il transmet', `\`${rule.host}\` mène au service \`${rule.to}\`. Traefik passe la demande à un pod derrière ce service, puis renvoie la réponse.`, ['node', 600]).glow('o:Ingress/' + rule.name, 0, 0.3).send(G.addonToPod(t.slot), 'GET /', 0, 0.45).send([...G.addonToPod(t.slot)].reverse(), 'page nginx', 0.45, 0.72, 'warm').send(G.addonToPod(p.slot), 'page nginx', 0.72, 0.98, 'warm');
      else X.F.chapter(2, 'Aucune règle pour ce nom', 'Traefik répond lui-même : 404. Le service et ses pods n\'ont jamais vu passer la demande.', [[10.6, 3.6, 0.5], 560]).send(G.addonToPod(p.slot), '404', 0.1, 0.7, 'bad');
      return;
    }
    const s = S.objects.find(o => o.kind === 'Service' && o.base && (o.name === host || o.nodePort && /:\d{5}/.test(url)));
    if (!s) { lookup(X, p, host); return; }
    lookup(X, p, host);
    const targets = S.pods.filter(q => q !== p && q.isReady && q.base && K.matches(s.sel, q)), t = targets[targets.length - 1], np = s.nodePort && s.name !== host;
    if (!t) { X.F.chapter(2, 'Personne derrière le service', 'Aucun pod prêt ne porte la bonne étiquette : la demande n\'a nulle part où aller.', ['s:' + s.name, 520]).send(G.overService(p.slot, X.ri(s), p.slot).slice(0, 4), 'GET /', 0, 0.7, 'bad'); return; }
    const path = G.overService(np ? null : p.slot, X.ri(s), t.slot);
    if (!allowed(X, p, t)) {
      X.F.chapter(2.4, 'La règle réseau l\'arrête', `Le service existe et le pod répond bien, mais la règle ne laisse pas entrer \`${(p.labels || [])[0] || p.name}\`. La demande s'arrête devant l'écran rouge.`, ['node', 560]).send(path.slice(0, -1), 'GET /', 0.05, 0.75, 'bad');
      return;
    }
    X.F.chapter(2.6, np ? 'La demande entre par le port du nœud' : targets.length > 1 ? 'Le service choisit un pod' : 'Le service mène au pod', np ? `Ce qui frappe au port ${s.nodePort} du nœud arrive au service, qui choisit un pod.` : targets.length > 1 ? 'Le service n\'est pas un programme : ce sont des règles réseau sur le nœud. Elles envoient la demande vers l\'un des pods prêts.' : 'L\'adresse du service est virtuelle : des règles réseau sur le nœud envoient la demande au pod qui porte la bonne étiquette.', ['node', 580])
      .send(path, 'GET /', 0, 0.5).send([...path].reverse(), 'page nginx', 0.52, 0.98, 'warm').glow('s:' + s.name, 0.1, 0.6);
  }

  // --- Disparition ---
  function vanish(X, pods, title, text) {
    if (!pods.length) return null;
    const { G } = X, p = pods[0], ended = !K.RUNS(p), n = pods.length;
    const c = X.work('kubelet', 1.7 + 0.2 * n, title || (n > 1 ? `${n} pods s'arrêtent` : ended ? 'L\'ancien pod est retiré' : 'Le pod s\'arrête'), text || (ended ? `\`${p.name}\` avait fini son travail. On le supprime pour pouvoir recommencer le test.` : 'L\'API prévient le kubelet, qui demande au programme de se terminer. Le conteneur et ses fichiers disparaissent.'), ['node', 580]);
    if (!ended) c.send(G.toKubelet(), 'à arrêter', 0, 0.35);
    pods.forEach((q, i) => {
      const k = 'p:' + q.name + ':', a = 0.35 + i * 0.35 / n;
      if (K.RUNS(q)) c.set(k + 'rd', q.ready === false ? 0 : 1, 0, a - 0.02, a).set(k + 'run', 1, 0, a, a + 0.2).cue('stop', a);
      c.set(k + 'vis', 1, 0, a + 0.15, a + 0.3).cue('drop', a + 0.18);
    });
    return c;
  }

  // Un pod change d'état sans changer de nom
  function progress(X, pods) {
    pods.forEach(p => {
      const k = 'p:' + p.name + ':', was = p.was.status, f = ['p:' + p.name, 460];
      if (was === 'Pending') {
        X.work('sch', 1.9, 'Le planificateur réessaie', 'Le nœud convient maintenant. Personne n\'a relancé le pod : il attendait, et le planificateur l\'a repris tout seul.', [[8, 5.8, 0.5], 660]).set(k + 'at', 0, 1, 0.3, 0.8).cue('plug', 0.78).set(k + 'run', 0, 0, 0, 0.01).set(k + 'rd', 0, 0, 0, 0.01);
        launch(X, [p]);
      } else if (was === 'Init') X.work('kubelet', 2.2, 'La préparation est finie', 'L\'init container s\'est terminé sans erreur. Le conteneur principal démarre et trouve le fichier préparé.', f).set(k + 'ini', 1, 0, 0.1, 0.35).set(k + 'run', 0, 1, 0.4, 0.75).set(k + 'rd', 0, 1, 0.85, 0.9).cue('stop', 0.1).cue('start', 0.4);
      else if (was === 'ContainerCreating') X.work('kubelet', 1.6, 'Le nouveau pod est prêt', 'Son conteneur a démarré. Le compte est bon.', f).set(k + 'run', 0, 1, 0.1, 0.6).set(k + 'rd', 0, 1, 0.8, 0.9).cue('start', 0.1);
      else if (p.status === 'Completed') X.work('kubelet', 1.8, 'Le travail est fini', 'Le programme a rendu son résultat et s\'est arrêté sans erreur. Le Job est rempli, il ne relancera rien.', f).set(k + 'run', 1, 0, 0.1, 0.5).set(k + 'rd', 1, 0, 0.1, 0.12).set(k + 'done', 0, 1, 0.45, 0.55).cue('stop', 0.1);
      else X.F.chapter(0.6, 'Le pod change d\'état', 'Le kubelet prévient l\'API.', f);
    });
  }

  // Mise à jour progressive : un nouveau prêt, puis un ancien en moins
  function roll(X, fresh, old) {
    const pairs = Math.max(fresh.length, old.length);
    for (let i = 0; i < pairs; i++) {
      const p = fresh[i], q = old[i], a = 'p:' + (p || {}).name + ':', b = 'p:' + (q || {}).name + ':', half = !q;
      const c = X.work(i % 2 ? 'ctl' : 'kubelet', half ? 2.4 : i ? 2.3 : 3, i === 0 ? 'Un nouveau d\'abord' : p && q ? `Puis le ${i + 1}e` : 'Le compte est ajusté',
        i === 0 ? half ? 'Un pod démarre avec la nouvelle version, à côté des anciens. Tant qu\'il n\'est pas prêt, personne n\'est arrêté.' : 'Un pod démarre avec la nouvelle version. Un ancien ne s\'arrête que lorsque le nouveau est prêt : il y a toujours du monde pour répondre.' : 'Même échange, un par un. À aucun moment l\'application n\'est coupée.', ['node', 600]);
      if (p && !p.was) {
        X.F.chapters[0].set(a + 'vis', 0, 0, 0, 0.001);
        c.set(a + 'vis', 0, 1, 0, 0.12).set(a + 'at', 0, p.placed, 0.1, 0.35).cue('plug', 0.33);
        begin(c, p, 0.38, 0.55);
      } else if (p) c.set(a + 'run', 0, 1, 0.1, 0.4).set(a + 'rd', 0, 1, 0.45, 0.5).cue('start', 0.1);
      if (q) c.set(b + 'rd', 1, 0, 0.6, 0.62).set(b + 'run', 1, 0, 0.62, 0.8).set(b + 'vis', 1, 0, 0.8, 0.98).cue('stop', 0.62).cue('drop', 0.8);
    }
  }

  // Le cœur de Kubernetes : ramener la réalité vers les fiches
  function reconcile(X) {
    const { S, ctx } = X;
    S.objects.filter(o => /^(Deployment|StatefulSet|DaemonSet|Job)$/.test(o.kind)).forEach(o => {
      const mine = p => p.owner === K.key(o), born = X.born(mine), gone = X.gone(mine), moved = X.moved(mine), have = (ctx.before.pods || []).filter(mine).length;
      const images = new Set([...born, ...moved, ...gone].map(p => p.image)), bad = born.some(p => /ImagePull/.test(p.status));
      if ((born.length || moved.length) && gone.length && (images.size > 1 || born.length === gone.length)) { roll(X, [...moved, ...born], gone); return; }
      if (born.length && have && images.size === 1 && (ctx.before.pods || []).some(p => mine(p) && p.image !== born[0].image)) {
        if (!bad) { roll(X, born, []); return; }
        birth({ ...X, quick: true }, born);
        X.F.chapter(1.8, 'La nouvelle version ne démarre pas', `\`${short(born[0].image, 30)}\` n'existe pas. La mise à jour s'arrête là : les anciens pods ne sont pas touchés et continuent de répondre.`, ['node', 600]).glow('p:' + born[0].name, 0, 1).cue('deny', 0.1);
        return;
      }
      if (gone.length) vanish(X, gone, !o.base ? 'Ses pods partent avec elle' : bad ? null : gone.length > 1 ? `${gone.length} pods en trop` : 'Un pod en trop', !o.base ? 'Plus de fiche, plus de raison de les garder : le ménage est automatique.' : images.size && gone.some(p => /ImagePull/.test(p.status)) ? 'Le pod bloqué est retiré. Les anciens n\'ont jamais cessé de répondre.' : `La fiche en demande ${o.replicas} : le contrôleur fait arrêter le surplus.`);
      birth(X, born, { have: have - gone.length, want: o.replicas });
      progress(X, moved);
    });
  }

  // Ce qui n'a pas encore été montré l'est ici : la scène finit toujours sur l'état de la leçon
  function settle(X) {
    const { S, F, ctx } = X, end = o => F.val('o:' + K.key(o), F.total, o.base);
    store(X, newObjects(X));
    X.fresh(S.objects, o => !o.base && o.was === null && end(o) !== 0 && !(ctx.after.objects || []).some(x => K.key(x) === K.key(o)));
    reconcile(X);
    vanish(X, X.gone());
    birth(X, X.born());
    progress(X, X.moved());
    changed(X).forEach(o => rewrite(X, o, null, 'La fiche suit ce qui vient de se passer.', 'état'));
  }

  // --- Une étape sans commande ---
  function lecture(X) {
    const { ctx, L } = X;
    if (ctx.waiting) { X.F.chapter(0.01, 'À toi', 'Tape la commande pour voir ce qu\'elle fait ici. En attendant, touche un objet pour savoir ce que c\'est.', null); return; }
    const tour = TOURS[`${L.id}:${ctx.i}`];
    if (tour) tour(X);
    X.p = K.parse('');
    settle(X);
    if (!X.F.chapters.length) X.F.chapter(0.01, 'Observe', 'Touche un objet pour savoir ce que c\'est.', null);
  }
  const TOURS = {
    'kubernetes-1:0'(X) {
      const { F, G } = X;
      F.chapter(3, 'Une seule porte : l\'API', 'Tu ne parles jamais aux machines. `kubectl` parle à l\'API, et tout le reste du cluster aussi.', ['left', 560]).send(G.toApi, 'une demande', 0.1, 0.7).glow('api', 0.5, 1);
      F.chapter(2.8, 'La mémoire garde ce que tu veux', 'Chaque objet est une fiche. Le cluster se souvient de ce que tu as demandé, même si tout redémarre.', ['etcd', 520]).send(G.toMemory(0), 'fiche', 0, 0.5).glow('etcd', 0.4, 1);
      F.chapter(3, 'Deux cerveaux surveillent', 'Les contrôleurs comparent sans arrêt les fiches à la réalité. Le planificateur choisit où placer ce qui manque.', ['ctl', 520]).send(G.toCtl, '', 0, 0.4).send(G.toSch, '', 0.4, 0.8).glow('ctl', 0.2, 0.6).glow('sch', 0.6, 1);
      F.chapter(3, 'Le nœud exécute', 'Sur chaque machine, le kubelet reçoit les pods qui lui sont confiés et les lance. C\'est ici que tournent tes programmes.', ['node', 560]).send(G.toKubelet(), 'du travail', 0, 0.5).glow('kubelet', 0.4, 1);
      F.done = ['Voilà le cluster', 'Dans ce labo, une seule machine joue les deux rôles. En production, le plan de contrôle et les nœuds sont séparés. Touche un élément pour en savoir plus.'];
    },
    'kubernetes-19:1'(X) {
      const { G } = X, a = X.pod('mauvaise-image'), b = X.pod('plante'), k = 'p:' + b.name + ':';
      X.work('kubelet', 2.4, 'Panne n° 1 : rien à lancer', 'Le kubelet demande l\'image, le registre ne la connaît pas. Il attend, puis redemande, de moins en moins souvent.', ['node', 560]).send(G.toPod(a.slot), 'image ?', 0, 0.4).glow('p:' + a.name, 0.3, 1).cue('deny', 0.45);
      const c = X.work('kubelet', 3.2, 'Panne n° 2 : il démarre, puis tombe', 'L\'image est bonne, mais le programme s\'arrête aussitôt. Le kubelet le relance, il retombe, et l\'attente s\'allonge à chaque fois.', ['node', 560]);
      [0, 1].forEach(i => c.set(k + 'run', 0, 1, 0.05 + i * 0.5, 0.2 + i * 0.5).set(k + 'run', 1, 0, 0.25 + i * 0.5, 0.4 + i * 0.5).cue('start', 0.05 + i * 0.5).cue('deny', 0.3 + i * 0.5));
      X.F.done = ['Deux pannes, deux enquêtes', 'Image introuvable : `describe` et ses événements. Redémarrages en boucle : `logs`.'];
    },
    'kubernetes-23:0'(X) {
      X.F.chapter(2, 'Aucune barrière au départ', 'Dans un cluster neuf, n\'importe quel pod peut appeler n\'importe quel autre, même d\'un autre namespace.', ['node', 560]).glow('p:serveur', 0, 1).cue('read', 0.2, 1);
    },
    'kubernetes-28:2'(X) {
      const { G } = X;
      X.fresh([X.obj('HorizontalPodAutoscaler')]);
      X.F.chapter(2.6, 'Les mesures remontent', 'Le kubelet mesure chaque pod, le serveur de métriques rassemble, et le contrôleur de l\'HPA vient lire. Il faut environ une minute.', [[8.4, 4.6, 0.5], 720]).glow('addon', 0.2, 0.6).send([...G.toKubelet()].reverse(), 'CPU', 0.1, 0.5, 'warm').send(G.toCtl, 'CPU', 0.55, 0.95, 'warm');
    }
  };

  // ------------------------------------------------------------------
  // Un film par famille de commandes
  // ------------------------------------------------------------------
  const PICK = {
    version(X) {
      ask(X, 'quelle version ?', 'Le client connaît déjà la sienne', '`kubectl` affiche sa version sans aide. Pour celle du serveur, il doit demander à l\'API.');
      answer(X, 'v1.34', 'L\'API répond', 'Le client et le serveur ont chacun leur version. Un écart d\'une version mineure entre les deux est accepté.');
    },
    'api-resources'(X) {
      ask(X, 'quels types ?');
      X.work('api', 1.6, 'L\'API connaît son catalogue', 'Chaque type d\'objet y est déclaré : son nom, son abréviation, et s\'il vit dans un namespace ou dans tout le cluster.', ['api', 460]).glow('api', 0, 1).cue('read', 0.3, 1).cue('read', 0.6, 3);
      answer(X, 'le catalogue', 'La liste revient', 'La colonne `SHORTNAMES` fait gagner du temps : `po`, `svc`, `cm`, `deploy`.');
    },
    explain(X) {
      ask(X, 'que veut dire replicas ?');
      X.work('api', 1.5, 'L\'API lit son propre mode d\'emploi', 'La documentation de chaque champ est dans l\'API elle-même : elle correspond toujours à la version de ton cluster.', ['api', 460]).glow('api', 0, 1).cue('read', 0.4, 2);
      answer(X, 'mode d\'emploi', 'L\'explication revient', 'Type du champ, rôle, valeur par défaut. Utile pour écrire un YAML sans chercher ailleurs.');
    },
    get: getFilm, describe: describeFilm, logs: logsFilm, exec: execFilm, cp: cpFilm, run: runFilm, delete: deleteFilm, apply: applyFilm, scale: scaleFilm, expose: exposeFilm, patch: patchFilm,
    label: labelFilm, cordon: nodeFilm, uncordon: nodeFilm, taint: nodeFilm, autoscale: createFilm, annotate: annotateFilm, diff: diffFilm, top: topFilm, kustomize: kustomizeFilm,
    'set image': imageFilm, 'rollout status': watchFilm, 'rollout history': historyFilm, 'rollout undo': undoFilm, 'rollout restart': restartFilm, 'config get-contexts': contextFilm, 'auth can-i': canFilm,
    'create deployment': createFilm, 'create job': createFilm, 'create cronjob': createFilm, 'create configmap': createFilm, 'create secret': createFilm, 'create role': createFilm, 'create rolebinding': createFilm, 'create ingress': createFilm, 'create namespace': namespaceFilm,
    echo(X) { X.F.chapter(1.5, 'La seconde commande s\'exécute chez toi', '`&&` ne la lance que si la première a réussi : ce mot affiché prouve que l\'écriture a marché.', ['cli', 460]).glow('cli', 0, 1).print(X.lines, 0.2, 0.7); },
    sed: sedFilm, curl: curlFilm, k3s: joinFilm
  };

  // Un nœud de plus (essai libre du DaemonSet)
  function joinFilm(X) {
    const { F, G } = X;
    F.chapters.length || F.chapter(2.2, 'Une deuxième machine rejoint le cluster', 'La commande se lance sur la nouvelle machine. Elle installe un kubelet, qui se présente à l\'API.', [[12, 5, 0.5], 900]).set('node:1', 0, 1, 0.1, 0.7).cue('wall', 0.1, 2).send([...G.toKubelet(1)].reverse(), 'me voilà', 0.7, 0.99);
    X.quick = false;
    birth(X, X.born());
    F.done = ['Un nœud, un pod', 'Personne n\'a relancé quoi que ce soit : le contrôleur a vu un nœud sans agent et en a créé un.'];
  }
  // Un pod qui travaille trop : l'HPA ajoute des copies (essai libre)
  function loadFilm(X, q) {
    const { F, G } = X, h = X.obj('HorizontalPodAutoscaler'), o = X.obj('Deployment', h.to);
    ask(X, 'une boucle sans fin');
    intoPod(X, q, 'while true', 'Le processeur chauffe', 'La boucle ne fait rien d\'utile, mais elle occupe le processeur sans pause. Le pod monte à sa limite : le double de ce qu\'il réserve.');
    const c = X.work('ctl', 2.4, 'L\'HPA lit la mesure : 200 %', `La cible est ${h.target} %. Il calcule : 1 pod × 200 / ${h.target} = 4 pods. C'est aussi le maximum autorisé.`, [[7.6, 4.6, 0.5], 760]).glow('addon', 0, 0.4).send([...G.toKubelet()].reverse(), 'CPU 200 %', 0, 0.4, 'warm').send(G.toCtl, '×4', 0.45, 0.8);
    c.cue('read', 0.42, 3);
    X.used.add(h); X.used.add(o);
    rewrite(X, o, 'Il change la fiche du Deployment', 'L\'HPA ne crée pas de pod lui-même : il corrige le nombre de copies, et le contrôleur habituel fait le reste.', '×' + o.replicas);
    F.chapters[F.chapters.length - 1].set('rev:' + K.key(h), 0, 1, 0, 0.1);
    X.quick = true;
    reconcile(X);
    F.home = ['node', 580];
    F.done = ['Quatre pods au lieu d\'un', 'En vrai, il faut une à deux minutes. Et quand la charge retombe, l\'HPA attend cinq minutes avant de réduire, pour ne pas faire le yoyo.'];
  }

  function getFilm(X) {
    const { F, S, p, ctx, out } = X, target = p.args[0] || '', kind = kindOf(target), name = target.includes('/') ? target.split('/')[1] : p.args[1], sel = p.get('-l'), all = p.get('-A'), ns = p.get('-n');
    // La réalité avance pendant qu'on regarde : on montre d'abord ce qui a changé
    if (X.first) {
      const redo = X.born(q => q.name === name);
      if (redo.length) { X.p = K.parse('kubectl run client -- wget -qO- http://serveur'); birth({ ...X, quick: true }, redo); X.p = p; }
      reconcile(X);
      progress(X, X.moved());
    }
    ask(X, short(`${target}${name && !target.includes('/') ? ' ' + name : ''} ?`, 30));
    const glow = (c, ids) => ids.forEach((id, i) => c.glow(id, i / ids.length, (i + 1) / ids.length).cue('read', i / ids.length, i));
    if (kind === 'Pod') {
      const seen = S.pods.filter(q => q.base && (!name || q.name === name) && (!sel || K.matches(sel, q)) && (all || !S.spaces.length || (q.ns || 'demo') === (ns || 'demo')));
      const c = X.work('api', 1.3 + 0.3 * Math.min(seen.length, 5), sel ? 'L\'API trie par étiquette' : 'L\'API lit ce qu\'elle sait déjà', sel ? `Elle ne garde que les pods qui portent \`${sel}\`. Les autres existent toujours, ils ne sont pas dans la réponse.`
        : name ? 'La fiche du pod contient ce que tu as demandé et ce que le kubelet a constaté.' : 'Elle ne dérange pas les machines : chaque kubelet lui envoie régulièrement l\'état de ses pods.', ['node', 640]);
      glow(c, seen.map(q => 'p:' + q.name));
      const bad = seen.find(q => K.BAD[q.status]), wait = seen.find(q => q.status === 'Pending'), half = seen.find(q => q.ready === false), done = seen.find(q => q.status === 'Completed'), ini = seen.find(q => q.status === 'Init');
      const text = ini ? '`Init:0/1` : la préparation n\'est pas finie, l\'application n\'a pas encore démarré.' : wait ? `\`${K.label(wait.name)}\` est en \`Pending\` : il attend un nœud qui convienne.` : bad ? 'La colonne `STATUS` dit quel genre de panne. Pour la cause, il faut chercher plus loin.' : half ? '`Running` ne suffit pas : `READY 0/1` veut dire que la sonde échoue.' : done && seen.length === 1 ? '`Completed` : le pod a fini son travail sans erreur.'
        : p.get('--show-labels') || p.get('-L') ? 'Les étiquettes apparaissent en colonne.' : p.get('-o') === 'yaml' ? 'La fiche entière : ce que tu as écrit, plus ce que le cluster a complété.' : /jsonpath/.test(p.get('-o')) ? 'Un seul champ, sans tableau autour : pratique dans un script.' : /custom/.test(p.get('-o')) ? 'Seulement les colonnes choisies.' : p.get('-o') === 'wide' ? 'Avec l\'adresse de chaque pod et le nœud qui l\'héberge.' : sel || all ? 'Seulement ce qui correspond.' : '`READY` compte les conteneurs prêts, `STATUS` dit où en est le pod, `RESTARTS` combien de fois il a été relancé.';
      const n = seen.length;
      answer(X, n ? (n > 1 ? n + ' pods' : K.label(seen[0].name)) : 'aucun pod', n ? 'La réponse revient' : 'Rien ici', n ? text : 'Aucun pod dans le namespace courant. Il est peut-être ailleurs : `-n` choisit un namespace, `-A` les montre tous.');
      if (seen.length === 1) F.home = ['p:' + seen[0].name, 480];
      return;
    }
    const table = {
      Node: ['node', 'L\'API consulte la fiche du nœud', 'Le kubelet donne des nouvelles de sa machine toutes les quelques secondes. S\'il se tait trop longtemps, le nœud passe à `NotReady`.', 'un nœud', S.node.cordon ? '`SchedulingDisabled` : le nœud marche, mais le planificateur n\'y mettra plus rien.' : '`Ready` : il peut recevoir des pods.'],
      Namespace: ['api', 'L\'API liste ses espaces de noms', 'Un namespace range les objets, il ne sépare pas les machines. `kube-system` contient les composants du cluster.', 'les namespaces', '`demo` est à nous. Les autres existent dans tous les clusters.'],
      Events: ['etcd', 'L\'API ressort le journal du namespace', 'Chaque composant y note ce qu\'il fait : le planificateur, le kubelet, les contrôleurs. Les événements ne sont gardés qu\'une heure environ.', 'les événements', 'Trié par date, le plus récent en bas. C\'est souvent là que se trouve la cause.'],
      IngressClass: ['addon', 'Qui lit les fiches Ingress ?', 'Une fiche Ingress ne fait rien seule : il faut un programme qui la lise. Ici, c\'est Traefik, livré avec k3s.', 'traefik', 'Une seule classe disponible : `traefik`.'],
      ReplicaSet: ['ctl', 'Entre le Deployment et les pods', 'Le Deployment ne crée pas les pods lui-même : il délègue à un ReplicaSet, qui ne fait que compter. Une version de l\'image, un ReplicaSet.', 'voulu 3, réel 3', '`DESIRED` et `CURRENT` sont égaux : rien à corriger.']
    }[kind];
    if (table) {
      X.work('api', 1.8, table[1], table[2], [table[0], 500][0] === 'node' ? ['node', 600] : [table[0], 520]).glow(table[0], 0.1, 0.9).cue('read', 0.3, 2);
      answer(X, table[3], 'La réponse revient', table[4]);
      return;
    }
    if (kind === 'Endpoints') {
      const s = X.obj('Service', name), list = S.pods.filter(q => q.base && q.isReady && K.matches(s.sel, q));
      const c = X.work('api', 1.6 + 0.2 * list.length, 'Qui répond derrière le service ?', `Tous les pods prêts qui portent \`${s.sel}\`. La liste se met à jour toute seule quand un pod arrive ou part.`, ['node', 600]).glow('s:' + name, 0, 1);
      glow(c, list.map(q => 'p:' + q.name));
      answer(X, plural(list.length, 'adresse'), 'Leurs adresses reviennent', 'Une adresse par pod prêt. Une liste vide voudrait dire : mauvais sélecteur, ou pods pas prêts.');
      return;
    }
    const list = S.objects.filter(o => o.base && o.kind === kind && (!name || o.name === name)), o = list[0];
    const c = X.work('api', 1.6, 'L\'API ressort la fiche', o && o.kind === 'PersistentVolumeClaim' && o.status !== 'Bound' ? 'La demande est rangée, mais aucun disque ne lui est attribué. Ici, il ne sera créé que lorsqu\'un pod en aura besoin.' : /^(ConfigMap|Secret)$/.test(kind) ? 'Ici, pas de programme à surveiller : la fiche ne contient que des clés et des valeurs (`data`).' : 'Une fiche a deux parties : ce que tu as demandé (`spec`) et ce qui est constaté (`status`).', [[3.4, 2.4, 0.6], 520]);
    glow(c, list.map(q => 'o:' + K.key(q)));
    const text = {
      Deployment: '`READY` compare les pods prêts aux pods voulus.', Service: '`CLUSTER-IP` ne change pas tant que le service existe.' + (o && o.nodePort ? ` Et le port ${o.was ? o.was.nodePort : o.nodePort} est ouvert sur le nœud.` : ''), ConfigMap: 'Tout est lisible en clair : ce n\'est pas l\'endroit pour un mot de passe.', Secret: /jsonpath/.test(p.get('-o')) ? 'Une commande suffit pour retrouver la valeur : le base64 ne protège de rien.' : 'La valeur est en base64. Ce n\'est pas du chiffrement.',
      PersistentVolumeClaim: o && o.status === 'Bound' ? '`Bound` : un disque est attribué.' : '`Pending` : la demande attend un pod.', Job: '`COMPLETIONS 1/1` : le travail est fait.', CronJob: 'Il attend son heure. À chaque échéance, il créera un Job.', HorizontalPodAutoscaler: o && o.cpu >= o.target ? 'Au-dessus de la cible : il faut plus de pods.' : 'La mesure à gauche, la cible à droite. Très en dessous : un seul pod suffit.', DaemonSet: '`DESIRED` n\'est pas un nombre que tu as choisi : c\'est le nombre de nœuds.'
    }[kind] || 'La réponse vient de la mémoire du cluster.';
    const field = kind !== 'Secret' && /jsonpath/.test(p.get('-o')) ? 'Un seul champ, sans tableau autour : pratique dans un script.' : text;
    answer(X, short(o ? `${K.SHORT[o.kind] || o.kind} ${o.name}` : 'rien', 30), 'La réponse revient', field);
    if (o) F.home = ['o:' + K.key(o), 480];
    if (!out.length && !ctx.free) X.F.chapters[X.F.chapters.length - 1].cue('read', 0.9);
  }

  function describeFilm(X) {
    const { p, S, out } = X, kind = kindOf(p.args[0]), name = p.args[1], q = kind === 'Pod' && X.pod(name), id = q ? 'p:' + name : 'o:' + kind + '/' + name;
    ask(X, 'tout sur ' + short(name, 22));
    X.work('api', 1.8, q ? 'La fiche, et l\'histoire du pod' : 'La fiche complète', q ? 'L\'API réunit la fiche du pod et ses événements : ce que le planificateur et le kubelet ont noté à son sujet.' : 'L\'API réunit la fiche et ce que le cluster a constaté.', q ? [id, 480] : [[3.4, 2.4, 0.6], 520]).glow(id, 0, 1).cue('read', 0.2, 1).cue('read', 0.5, 3);
    const all = out.join(' '), text = /Insufficient cpu/.test(all) ? '`Insufficient cpu` : aucun nœud n\'a la place demandée.' : /affinity\/selector/.test(all) ? 'Le nœud ne porte pas l\'étiquette exigée par le pod. Voilà la cause.' : /404/.test(all) ? 'La sonde demande une page qui n\'existe pas : 404. Voilà la cause.' : /Failed to pull/.test(all) ? '`Failed to pull image` : le nom ou le tag de l\'image est faux.'
      : kind === 'ResourceQuota' ? 'Utilisé et plafond, ligne par ligne. Les pods sont au maximum.' : kind === 'Ingress' ? 'Le nom, le chemin, le service, et entre parenthèses les adresses des pods derrière lui.' : 'Les événements sont tout en bas : image présente, conteneur créé, conteneur démarré.';
    answer(X, 'fiche + événements', q ? 'La réponse est dans les événements' : 'La fiche revient', text);
    if (S.pods.length) X.F.home = [id, 480];
  }

  // Lire ou agir dans un conteneur : l'API passe par le kubelet du nœud
  function intoPod(X, q, what, title, text) {
    const { G } = X, path = [...G.toKubelet(q.node), ...G.toPod(q.slot, q.node)];
    X.work('kubelet', 2, title, text, ['p:' + q.name, 560]).send(path, short(what, 26), 0, 0.75).glow('p:' + q.name, 0.6, 1);
    return path;
  }
  function podOf(X, ref) {
    const [kind, name] = String(ref || '').includes('/') ? ref.split('/') : ['', ref];
    return kind ? X.S.pods.find(p => p.base && p.owner && p.owner.toLowerCase() === `${kind}/${name}`.toLowerCase()) : X.pod(ref);
  }
  function logsFilm(X) {
    const { p, out } = X, q = podOf(X, p.args[0]), all = out.join(' ');
    ask(X, 'journaux de ' + short(p.args[0], 18));
    const path = intoPod(X, q, 'journaux ?', 'L\'API demande au kubelet', 'Les journaux ne sont pas dans la mémoire du cluster : ils sont sur le nœud, avec le conteneur. Le kubelet va les lire.');
    X.F.chapter(1.4, 'Le texte remonte', 'C\'est ce que le programme a écrit sur sa sortie standard, même s\'il est arrêté depuis.', [[8, 5.6, 0.5], 700]).send([...path].reverse(), short(out.length > 1 ? out.length + ' lignes' : out[0] || 'journal', 30), 0, 0.9, 'warm');
    const text = /base injoignable/.test(all) ? 'Le programme dit lui-même pourquoi il s\'arrête : sa base ne répond pas.' : /refused|bad address/.test(all) ? 'La demande n\'est pas arrivée au serveur.' : /404/.test(all) ? 'Traefik a répondu, mais aucune règle ne connaît ce nom.' : /DOCTYPE/.test(all) ? 'La page de nginx : la demande a fait tout le trajet.' : /svc\.cluster\.local/.test(all) ? 'Le nom complet, puis l\'adresse du service. C\'est elle qui ne change pas.' : /6x7/.test(all) ? 'Le résultat du calcul, gardé dans les journaux du pod terminé.' : /archive/.test(all) ? 'Le fichier écrit par l\'ancien pod : le disque a survécu.' : q.init ? 'Le conteneur principal lit ce que l\'init container lui a laissé.' : /ligne/.test(all) ? 'Les lignes écrites par l\'application, lues par le conteneur voisin.' : 'Avec `-f`, la lecture continue en direct.';
    answer(X, 'journal', 'Tu lis les journaux', text);
    X.F.home = ['p:' + q.name, 480];
  }
  function execFilm(X) {
    const { p, out } = X, q = podOf(X, p.args[0]), cmd = p.prog.join(' '), all = out.join(' ');
    if (/while true/.test(cmd)) { loadFilm(X, q); return; }
    const bad = /Read-only|error|exit code/.test(all);
    ask(X, 'lance ' + short(p.prog[0], 18));
    const path = intoPod(X, q, cmd, 'Un programme de plus dans le conteneur', `Le kubelet lance \`${short(cmd, 40)}\` à l'intérieur : mêmes fichiers, même réseau, même identité que le programme principal.`);
    if (/getent/.test(cmd)) X.F.chapter(1.8, 'Un nom par pod', 'Le service sans adresse donne à chaque pod son propre nom. `bdd-1.bdd` désignera toujours ce pod, même s\'il est recréé.', ['node', 560]).send(X.G.podToPod(q.slot, X.pod('bdd-1').slot), 'bdd-1.bdd', 0.05, 0.8).glow('p:bdd-1', 0.6, 1);
    if (/^curl http|^curl -s http/.test(cmd)) call(X, q, cmd);
    const env = /env|DB_PASSWORD|REGION/.test(cmd) && (q.env || [])[0];
    X.F.chapter(1.5, bad ? 'Refusé' : 'La réponse remonte', bad ? 'Le disque du conteneur est en lecture seule : personne n\'écrit là, pas même un intrus.' : env ? 'La valeur vient de la fiche, pas de l\'image.' : 'Le programme invité finit, le conteneur continue comme si de rien n\'était.', [[8, 5.6, 0.5], 700]).send([...path].reverse(), short(out[0] || 'fait', 30), 0, 0.9, bad ? 'bad' : 'warm');
    answer(X, bad ? 'erreur' : 'résultat', bad ? 'L\'écriture a échoué' : 'Le résultat s\'affiche chez toi', bad ? '`Read-only file system` : c\'est exactement ce qu\'on voulait.' : /\/tmp/.test(cmd) ? '`/tmp` est un volume à part : le seul endroit où ce pod peut écrire.' : /uid=/.test(all) ? 'Utilisateur 1000, pas root.' : env ? 'Le programme lit ce réglage comme n\'importe quelle variable ou n\'importe quel fichier.' : 'Tout s\'est passé dans le conteneur, seul le texte est revenu.', bad ? 'bad' : 'warm');
    X.F.home = ['p:' + q.name, 480];
  }
  function cpFilm(X) {
    const { p, G } = X, q = X.pod(p.args[0].split(':')[0]), file = p.args[1].replace('./', '');
    ask(X, 'copie un fichier');
    const path = intoPod(X, q, 'tar', 'Le fichier est emballé', '`kubectl cp` lance `tar` dans le conteneur, puis déballe chez toi. Sans `tar` dans l\'image, la copie échoue.');
    X.F.chapter(1.8, 'Le fichier arrive dans ton dossier', 'C\'est une copie. Modifier l\'une ne change pas l\'autre.', [[1, 7, 0.4], 700]).send([...path].reverse(), file, 0, 0.5, 'warm').send([...G.fromFolder].reverse(), file, 0.5, 0.9, 'warm').set('f:' + file, 0, 1, 0.85, 1).cue('land', 0.98, 2).print(X.lines, 0.7, 1);
  }

  function runFilm(X) {
    const { p, S, F, out, ctx } = X, name = p.args[0], q = X.pod(name), refused = (ctx.after.pods || []).every(x => x.name !== name);
    ask(X, `crée le pod ${short(name, 16)}`);
    if (refused) {
      const quota = /quota/.test(out.join());
      const o = quota ? X.obj('ResourceQuota') : X.obj('Namespace');
      X.work('api', 2.2, 'L\'API refuse', quota ? `La fiche \`${o.name}\` dit : ${o.hard} pods au plus. Ils y sont déjà. La demande est rejetée avant même d'exister.` : 'Le namespace exige des pods protégés. Celui-ci tournerait en root avec tous ses pouvoirs : il est rejeté avant même d\'exister.', [[3.4, 2.6, 0.6], 520]).send(X.G.toMemory(X.L.obj.get(K.key(o)) || 0), 'autorisé ?', 0, 0.45).glow('o:' + K.key(o), 0.35, 1).cue('deny', 0.6);
      answer(X, 'Forbidden', 'Refusé, avec la raison', quota ? 'Le message dit tout : demandé, utilisé, plafond. Supprime un pod et la place se libère.' : 'Le message liste ce qui manque : pas de root, pas d\'escalade, un profil seccomp.', 'bad');
      F.home = ['etcd', 520];
      return;
    }
    if (X.used.has(q)) return;
    X.used.add(q);
    const lr = X.obj('LimitRange');
    if (lr) X.work('api', 1.8, 'L\'API complète ta demande', 'Tu n\'as rien dit sur les ressources. Le LimitRange pose les valeurs par défaut : 0,1 CPU réservé, 0,2 au maximum.', [[3.4, 2.6, 0.6], 520]).send(X.G.toMemory(X.L.obj.get(K.key(lr)) || 0), 'valeurs par défaut ?', 0, 0.5).glow('o:LimitRange/' + lr.name, 0.4, 1).cue('read', 0.5, 2);
    if (X.lines) F.chapters[F.chapters.length - 1].print(X.lines, 0.8, 1);
    birth(X, [q]);
    F.home = ['p:' + name, 520];
    F.done = q.status === 'Pending' ? ['Le pod attend un nœud', WHY[q.why] ? WHY[q.why](q) : 'Aucun nœud ne convient pour l\'instant.'] : q.status === 'Completed' ? ['Le pod a fait sa course', 'La réponse est dans ses journaux : `kubectl logs ' + name + '`.'] : q.status === 'Error' ? ['Le pod a échoué', 'Ses journaux disent pourquoi : `kubectl logs ' + name + '`.']
      : S.spaces.length ? [`\`${name}\` vit dans \`${q.ns || 'demo'}\``.replace(/`/g, ''), 'Un pod du même nom pourrait exister dans un autre namespace, sans se gêner.'] : [`${name} tourne`, 'Personne ne le surveille : si tu le supprimes, il ne reviendra pas.'];
  }

  function deleteFilm(X) {
    const { p, F, S, ctx } = X, gone = X.gone(q => q.owner ? true : p.args.includes(q.name)), dead = X.fresh(S.objects, o => !o.base), was = gone[0], owner = was && was.owner;
    ask(X, 'supprime ' + short(was ? K.label(was.name) : p.args[1] || '', 20));
    if (dead.length) {
      X.work('api', 1.6, 'La fiche est retirée', 'Le cluster ne veut plus de cet objet. Ce qui en dépend va suivre.', [[3.4, 2.6, 0.6], 520]).send(X.G.toMemory(X.L.obj.get(K.key(dead[0])) || 0), 'supprime', 0, 0.45).set('o:' + K.key(dead[0]), 1, 0, 0.5, 0.9).cue('drop', 0.5);
    }
    const again = S.pods.find(q => q.was && q.now && q.was.gen !== q.now.gen);
    if (again) {
      const k = 'p:' + again.name + ':';
      X.work('kubelet', 1.9, 'Le pod s\'arrête', 'Le conteneur disparaît. Le disque, lui, reste branché à son nom.', ['node', 560]).send(X.G.toKubelet(), 'à arrêter', 0, 0.35).set(k + 'rd', 1, 0, 0.35, 0.37).set(k + 'run', 1, 0, 0.37, 0.6).set(k + 'vis', 1, 0, 0.6, 0.9).cue('stop', 0.37).cue('drop', 0.65).print(X.lines, 0.5, 0.95);
      X.work('ctl', 2.6, 'Le même revient', `Un Deployment aurait inventé un nom. Le StatefulSet recrée exactement \`${again.name}\`, et le rebranche sur le même disque.`, ['node', 560]).send(X.G.toCtl, 'écart : 1', 0, 0.25).set(k + 'vis', 0, 1, 0.3, 0.5).set(k + 'run', 0, 1, 0.6, 0.85).set(k + 'rd', 0, 1, 0.9, 0.95).cue('plug', 0.5).cue('start', 0.6).glow('v:' + again.pvc, 0.4, 0.9);
      F.done = ['Même nom, même disque', 'C\'est ce qui sépare un StatefulSet d\'un Deployment.'];
      return;
    }
    vanish(X, gone).print(X.lines, 0.5, 0.95);
    if (dead.length) { F.done = ['Tout est parti', 'Pour garder l\'application sans la faire tourner, on descend plutôt à zéro copie.']; return; }
    if (!owner) { F.done = [`${was.name} n'existe plus`, 'C\'était un pod seul : aucune fiche ne demande de le recréer.']; X.quick = true; return; }
    X.quick = false;
    const born = X.born(q => q.owner === owner), o = S.objects.find(x => K.key(x) === owner), have = (ctx.before.pods || []).filter(q => q.owner === owner).length - 1;
    birth(X, born, { have, want: o.replicas });
    F.done = ['Il a été remplacé tout seul', 'Tu as supprimé un pod, pas la fiche. Le contrôleur a vu l\'écart et l\'a comblé, avec un pod neuf qui porte un autre nom.'];
  }

  function applyFilm(X) {
    const { p, F, out, L } = X, dir = p.get('-k'), names = p.opts.filter(o => o.k === '-f').map(o => o.v), same = /unchanged/.test(out.join());
    X.probe = /periodSeconds|sain|casse/.test(names.join() + (X.pod('sain') ? 'sain' : ''));
    if (dir) {
      F.chapter(2, 'kubectl assemble les morceaux', 'La base, plus les différences de `prod` : un préfixe, 3 copies, une étiquette. Le tout est fait sur ta machine.', ['folder', 460]).glow('folder', 0, 1).cue('land', 0.3, 1).cue('land', 0.6, 3);
      F.chapter(1.5, 'Le résultat part vers l\'API', 'Elle reçoit un manifeste ordinaire. Elle ne sait pas que Kustomize est passé par là.', ['left', 540]).send(X.G.fromFolder, 'prod-web', 0.05, 0.9, 'warm');
    } else sendFile(X, names.length ? names : [...L.files.keys()]);
    if (same) {
      X.work('api', 1.8, 'L\'API compare', 'Le fichier demande exactement ce qui existe déjà. Il n\'y a rien à faire, et rien n\'est fait.', [[3.4, 3, 0.6], 560]).glow('p:web', 0.2, 1).cue('read', 0.4, 2);
      answer(X, 'unchanged', 'Rien à changer', 'Tu peux rejouer cette commande autant de fois que tu veux : le résultat est le même.');
      return;
    }
    const n = F.chapters.length;
    const sts = X.S.objects.some(o => o.kind === 'StatefulSet' && !o.was);
    store(X, newObjects(X, o => !sts || o.kind !== 'PersistentVolumeClaim'));
    const quick = X.quick && !X.S.pods.some(q => q.ready === false || q.why || q.secure);
    X.quick = quick;
    reconcile(X);
    birth(X, X.born());
    if (F.chapters.length === n) F.chapter(1, 'C\'est enregistré', 'L\'API a pris le fichier en compte.', ['api', 480]);
    F.chapters[n].print(X.lines, 0.6, 1);
    const pol = X.S.objects.find(o => o.kind === 'NetworkPolicy' && o.base && !o.was);
    if (pol) F.chapter(1.9, pol.deny ? 'Un écran devant chaque pod' : 'Une ouverture dans l\'écran', pol.deny ? 'Le plugin réseau du nœud lit la règle et l\'applique : plus rien n\'entre, même depuis le même namespace.' : 'Les règles s\'additionnent : celle-ci ajoute une exception, sans annuler la première.', ['node', 560]).glow('o:' + K.key(pol), 0, 1).cue('wall', 0.1, 2);
    const last = X.S.pods.find(q => q.base && !q.was);
    if (last && !last.owner) F.home = last.status === 'Pending' ? ['wait', 480] : ['p:' + last.name, 500];
    const kinds = X.S.objects.filter(o => o.base && !o.was).map(o => o.kind), end = kinds.includes('StatefulSet') ? ['Deux pods, deux disques', 'Chacun a son numéro, son nom et son disque. Si `bdd-0` disparaît, il revient sous le même nom et retrouve ses données.']
      : kinds.includes('DaemonSet') ? ['Un agent sur chaque nœud', 'Ici, un seul nœud, donc un seul pod. Ajoute une machine : elle aura le sien sans rien demander.'] : dir ? ['La production est en place', 'Trois copies, à partir de la même base. Un autre environnement serait un autre petit fichier de différences.']
        : last && last.name === 'web' ? ['web tourne', 'Le même pod qu\'avec `kubectl run`, mais décrit dans un fichier : relisible, versionnable, rejouable.'] : kinds.includes('ResourceQuota') ? ['Les règles sont posées', 'Elles s\'appliqueront au prochain pod créé, pas à ceux qui tournent déjà.'] : last && last.env && /^Secret/.test(last.env[0]) ? [`${last.name} connaît le mot de passe`, 'Il ne figure ni dans l\'image, ni dans le fichier du pod : seulement une référence au Secret.'] : last && last.env ? [`${last.name} tourne avec ses réglages`, 'Pour changer un réglage, on change la fiche, puis on relance le pod. L\'image reste la même.'] : last && last.need && K.isReady(last) ? ['Le pod a sa place réservée', 'Le nœud retient 0,1 CPU et 64 Mio pour lui, même s\'il ne les utilise pas.'] : null;
    if (end) F.done = end;
  }

  function createFilm(X) {
    const { p, F, S, out } = X, dry = p.get('--dry-run');
    if (dry) {
      const file = (p.rest.match(/^> (\S+)/) || (X.ctx.cmd.match(/> (\S+)/) || []))[1];
      F.chapter(2, 'kubectl écrit la fiche, sans l\'envoyer', '`--dry-run=client` : tout se passe sur ta machine. Le cluster n\'est pas modifié.', ['cli', 460]).glow('cli', 0, 1).cue('key', 0.2).cue('key', 0.45).cue('key', 0.7).print(file ? 0 : out.length, 0.3, 1);
      const c = F.chapter(1.7, file ? 'Le YAML va dans un fichier' : 'Le YAML s\'affiche', file ? 'Prêt à être relu, complété, puis appliqué avec `kubectl apply -f`.' : 'Un squelette valide, à compléter. Plus sûr que de partir d\'une page blanche.', file ? ['folder', 460] : ['cli', 460]);
      if (file) c.set('f:' + file, 0, 1, 0.2, 0.7).cue('land', 0.7, 2).glow('f:' + file, 0.5, 1).print(out.length, 0.8, 1); else c.glow('cli', 0, 1);
      return;
    }
    if (X.used.size && !X.first) return;
    const fresh = newObjects(X), o = fresh[0];
    ask(X, short(`crée ${K.SHORT[o.kind] || o.kind} ${o.name}`, 32));
    store(X, fresh).print(X.lines, 0.7, 1);
    reconcile(X);
    const tail = {
      CronJob: ['ctl', 'Un contrôleur surveille l\'heure', 'Toutes les cinq minutes, il créera un Job, qui créera un pod, qui fera le travail.'],
      Ingress: ['addon', 'Traefik lit la nouvelle règle', 'Il surveille l\'API : la fiche est à peine rangée qu\'il la connaît. Aucun redémarrage.'],
      HorizontalPodAutoscaler: ['ctl', 'Un contrôleur va mesurer', 'Toutes les 15 secondes environ, il comparera la mesure à la cible et changera le nombre de copies au besoin.'],
      Role: ['o:ServiceAccount/lecteur', 'Le compte n\'a encore rien', 'Un Role seul ne donne aucun droit : il faut l\'attribuer à quelqu\'un.'],
      RoleBinding: ['o:Role/lecteur-pods', 'Le compte reçoit ses droits', 'Qui, quoi, où : le compte, la liste des droits, le namespace. Les trois sont réunis.'],
      ConfigMap: ['etcd', 'Elle attend qu\'un pod la demande', 'Changer un réglage ne demandera plus de refaire l\'image.'],
      Secret: ['etcd', 'Elle attend qu\'un pod la demande', 'On peut donner le droit de lire les pods sans donner celui de lire les Secrets : c\'est tout l\'intérêt de les séparer.']
    }[o.kind];
    if (tail) { const c = X.work(tail[0] === 'ctl' ? 'ctl' : 'api', 1.9, tail[1], tail[2], tail[0] === 'addon' ? [[7.6, 3, 0.5], 700] : [[3.6, 2.8, 0.6], 540]).glow(tail[0], 0.1, 1).cue('read', 0.3, 3); if (tail[0] === 'ctl') c.send(X.G.toCtl, '', 0, 0.4); }
    if (S.pods.some(q => q.owner && q.base)) F.home = ['node', 560];
    else F.home = ['o:' + K.key(o), 480];
    if (o.kind === 'Deployment') F.done = [`${plural(o.replicas, 'copie')} en marche`, 'Tu as écrit ce que tu voulais, le cluster a fait le reste. Et il continue de surveiller.'];
  }
  function namespaceFilm(X) {
    const n = X.p.args[0];
    ask(X, 'crée le namespace ' + n);
    X.work('api', 1.8, 'Un nouvel espace de noms', 'Une étiquette de rangement, rien de plus : aucune machine, aucun programme. Les bandes au sol la représentent ici.', ['node', 620]).set('ns:' + n, 0, 1, 0.2, 0.8).cue('wall', 0.2, 1).print(X.lines, 0.7, 1);
  }

  function scaleFilm(X) {
    const { p, F } = X, [o] = changed(X, x => x.replicas !== undefined), n = p.get('--replicas');
    ask(X, `${n} copies`);
    if (o) rewrite(X, o, 'Un seul chiffre change', `La fiche passe de ${o.was.replicas} à ${o.replicas}. Tu n'as créé aucun pod toi-même.`, `×${o.replicas}`).print(X.lines, 0.6, 1);
    reconcile(X);
    if (o) F.done = [X.S.pods.some(q => q.base && q.status === 'Pending') ? 'Voulu, mais pas encore réel' : `${plural(o.replicas, 'copie')}, comme demandé`, X.S.pods.some(q => q.base && q.status === 'Pending') ? 'Le contrôleur a créé le pod, mais aucun nœud ne l\'accepte.' : 'Le contrôleur a comblé l\'écart entre la fiche et la réalité.'];
  }

  function exposeFilm(X) {
    const { F, S } = X, [o] = newObjects(X, x => x.kind === 'Service'), list = S.pods.filter(q => q.base && q.isReady && K.matches(o.sel, q));
    ask(X, `expose ${o.name}`);
    store(X, [o]).print(X.lines, 0.7, 1);
    const c = F.chapter(2, 'Le service se branche sur les pods', `Une adresse fixe, posée sous forme de règles réseau sur chaque nœud. Elle mène à ${list.length > 1 ? `${list.length} pods` : 'un pod'}, choisis par leur étiquette \`${o.sel}\`.`, ['node', 580]).glow('s:' + o.name, 0.1, 1);
    list.forEach((q, i) => c.glow('p:' + q.name, 0.3 + 0.15 * i, 0.8 + 0.1 * i).cue('plug', 0.3 + 0.15 * i));
    if (o.type === 'NodePort') { F.chapters[0].set('gate', 0, 0, 0, 0.01); F.chapter(1.8, 'Un port s\'ouvre sur le nœud', `Ce qui frappe au port ${o.nodePort} de la machine arrive au service. Le cluster l'a choisi entre 30000 et 32767.`, ['gate', 500]).set('gate', 0, 1, 0.1, 0.7).cue('plug', 0.65); }
    F.home = ['node', 560];
    F.done = o.type === 'NodePort' ? ['Ouvert vers l\'extérieur', 'Toute machine qui peut joindre le nœud peut joindre l\'application.'] : ['Une adresse qui ne bouge plus', 'Les pods peuvent changer, le nom `' + o.name + '` et son adresse restent. Joignable seulement depuis le cluster.'];
  }

  function patchFilm(X) {
    const { F } = X, [o] = changed(X);
    ask(X, 'un petit morceau de JSON');
    if (o.kind === 'Service') {
      rewrite(X, o, 'Seul ce champ change', `Le port du nœud passe de ${o.was.nodePort} à ${o.nodePort}. Le reste de la fiche n'est pas touché.`, String(o.nodePort)).print(X.lines, 0.6, 1);
      F.chapter(1.6, 'Le port est remplacé', 'Les règles réseau du nœud suivent la fiche. Un numéro fixe, plus facile à retenir.', ['gate', 500]).set('gate', 1, 0, 0, 0.35).set('gate', 0, 1, 0.45, 0.9).cue('drop', 0.1).cue('plug', 0.85);
      return;
    }
    rewrite(X, o, 'Seul ce champ change', `De ${o.was.replicas} à ${plural(o.replicas, 'copie')}. Le reste de la fiche n'est pas touché.`, `×${o.replicas}`).print(X.lines, 0.6, 1);
    reconcile(X);
  }
  function annotateFilm(X) {
    const [o] = changed(X);
    ask(X, 'une note');
    rewrite(X, o, 'Une note sur la fiche', '`contact=equipe-infra` est ajouté dans les métadonnées. Aucun pod ne redémarre : le modèle des pods n\'a pas changé.', 'note').print(X.lines, 0.6, 1);
  }
  function labelFilm(X) {
    const { p, S, F } = X, kind = kindOf(p.args[0]), name = p.args[1], text = p.args[2];
    ask(X, short(text, 30));
    if (kind === 'Node') {
      X.work('api', 1.8, 'Le nœud porte une étiquette', `\`${text}\` : à toi de garantir que c'est vrai. Kubernetes ne vérifie pas le type de disque.`, ['node', 620]).set('nodelabel', 0, 1, 0.3, 0.8).cue('land', 0.8, 3).print(X.lines, 0.6, 1);
      progress(X, X.moved());
      F.done = ['Étiqueter a suffi', 'Le pod attendait cette étiquette. Il a démarré sans que tu le relances.'];
      return;
    }
    if (kind === 'Namespace') { store(X, newObjects(X)).print(X.lines, 0.6, 1); F.chapter(1.4, 'Les pods déjà là ne bougent pas', 'La règle s\'applique à l\'entrée : seuls les prochains pods seront contrôlés.', ['node', 560]).glow('p:' + S.pods[0].name, 0, 1); return; }
    X.work('api', 1.9, 'Une étiquette de plus', `\`${text}\` est ajoutée sur la fiche du pod. Le programme ne redémarre pas et n'en sait rien.`, ['p:' + name, 460]).glow('p:' + name, 0.1, 1).cue('land', 0.5, 3).print(X.lines, 0.6, 1);
    F.home = ['p:' + name, 460];
  }

  // « Les 3 anciens pods répondent »
  function stay(X, old) {
    const n = X.S.pods.filter(q => q.now && q.isReady).length;
    return n > 1 ? `Les ${n} ${old && old + 's '}pods répondent` : `${old ? 'L\'ancien ' : 'Le '}pod répond`;
  }
  function imageFilm(X) {
    const { F, p } = X, [o] = changed(X), img = p.args[1].split('=')[1];
    ask(X, short(img, 28));
    if (o) rewrite(X, o, 'La fiche change de version', `Elle demande maintenant \`${short(img, 30)}\`. Les pods en place n'ont pas la bonne image : il faut les remplacer, pas les modifier.`, short(img, 22)).print(X.lines, 0.6, 1);
    const left = X.ctx.after.pods.some(q => q.status === 'ContainerCreating'), bad = X.ctx.after.pods.some(q => /ImagePull/.test(q.status));
    reconcile(X);
    F.done = bad ? ['L\'application tient bon', `${stay(X, 'ancien')} toujours. Une mauvaise version ne coupe pas le service.`] : left ? ['La mise à jour est lancée', 'Ta commande a rendu la main tout de suite. Le remplacement continue sans toi.'] : ['La nouvelle version est en place', 'L\'ancien pod n\'a été arrêté qu\'une fois le nouveau prêt.'];
  }
  function watchFilm(X) {
    ask(X, 'où en es-tu ?', 'kubectl reste à l\'écoute', 'La commande ne lance rien : elle suit la mise à jour en cours et ne rend la main qu\'à la fin.');
    const n = X.F.chapters.length;
    reconcile(X);
    const list = X.F.chapters.slice(n);
    list.forEach((c, i) => c.print(Math.floor(X.lines * (i + 1) / (list.length + 1)) - Math.floor(X.lines * i / (list.length + 1)), 0.1, 0.9));
    X.F.chapter(1.5, 'Terminé', 'Trois pods, tous à la nouvelle version. Dans un script, un échec ici arrêterait la suite.', ['node', 600]).print(X.lines, 0.2, 0.6).cue('ready', 0.5);
  }
  function historyFilm(X) {
    ask(X, 'quelles versions ?');
    X.work('ctl', 1.9, 'Chaque version a laissé sa trace', 'L\'ancien ReplicaSet est toujours là, réduit à zéro pod. C\'est lui qui permettra de revenir en arrière.', ['ctl', 520]).send(X.G.toCtl, '', 0, 0.4).glow('ctl', 0.2, 1).cue('read', 0.4, 1).cue('read', 0.7, 2);
    answer(X, '2 révisions', 'L\'historique revient', '`CHANGE-CAUSE` est vide : on peut le remplir avec une annotation, pour savoir pourquoi on a changé.');
  }
  function undoFilm(X) {
    const [o] = changed(X), { F } = X;
    ask(X, 'reviens en arrière');
    rewrite(X, o, 'La fiche reprend la version d\'avant', `Retour à \`${short(o.image, 26)}\`. Pour le cluster, ce n'est qu'un changement de plus.`, short(o.image, 22)).print(X.lines, 0.6, 1);
    reconcile(X);
    F.done = ['Retour à la version qui marche', `${stay(X, '')} comme avant. Seul le pod bloqué a disparu.`];
  }
  function restartFilm(X) {
    ask(X, 'relance les pods');
    X.work('api', 1.6, 'Une date dans le modèle', 'L\'API note l\'heure de la relance dans le modèle des pods. Le modèle a changé, donc les pods doivent être remplacés.', [[3.4, 2.6, 0.6], 520]).glow('o:Deployment/web', 0.2, 1).cue('land', 0.5, 2).print(X.lines, 0.6, 1);
    reconcile(X);
    X.F.done = ['Tous neufs, sans coupure', 'Même image, mêmes réglages, mais des programmes qui viennent de démarrer.'];
  }

  function nodeFilm(X) {
    const { p, F, G } = X, off = p.verb === 'uncordon' || /-$/.test(p.args[p.args.length - 1]), taint = p.verb === 'taint';
    ask(X, taint ? short(p.args[2], 28) : `${off ? 'rouvre' : 'ferme'} noeud1`);
    const c = X.work('api', 2, off ? 'La barrière se lève' : taint ? 'Le nœud repousse' : 'Le nœud est fermé aux nouveaux', off ? 'Le planificateur peut de nouveau utiliser ce nœud.' : taint ? 'Seuls les pods qui déclarent tolérer `dedie=gpu` pourront s\'y installer. Ceux déjà présents restent, à cause de `NoSchedule`.' : 'Une simple marque sur sa fiche. Les pods en place continuent de tourner, mais le planificateur n\'enverra plus personne.', [[8.4, 5.6, 0.5], 700]).print(X.lines, 0.6, 1);
    c.send(G.toSch, off ? 'ouvert' : 'fermé', 0, 0.35, off ? 'ok' : 'bad').set('barrier', off ? 1 : 0, off ? 0 : 1, 0.35, 0.85).cue(off ? 'drop' : 'wall', 0.35, 2);
    progress(X, X.moved());
    if (!off) F.home = ['barrier', 560];
    F.done = off ? [X.S.pods.length > 1 && !taint ? 'Le nœud est rouvert' : 'Le nœud est libre', 'Les pods en attente sont placés dès que possible, sans rien relancer.'] : taint ? ['Le nœud est réservé', 'Une taint repousse, une étiquette attire. Les deux ensemble réservent vraiment une machine.'] : ['Prêt pour la maintenance', 'Pour vider aussi le nœud, il faut `kubectl drain`.'];
  }

  function topFilm(X) {
    const { G, S } = X;
    ask(X, 'qui consomme ?');
    X.work('kubelet', 2.2, 'Les mesures viennent du nœud', 'Le kubelet mesure chaque conteneur. Le serveur de métriques rassemble tout, et l\'API lui transmet ta question.', [[9.4, 4.4, 0.5], 700]).glow('addon', 0.2, 0.8).send([...G.toPod(S.pods[0].slot)].reverse(), 'CPU, mémoire', 0, 0.45, 'warm').send([...G.toKubelet()].reverse(), 'CPU, mémoire', 0.5, 0.95, 'warm');
    answer(X, 'mesures', 'La consommation du moment', '`0m` : moins d\'un millième de processeur. nginx attend, il ne fait presque rien.');
  }
  function diffFilm(X) {
    sendFile(X, [X.p.get('-f')]);
    X.work('api', 2, 'L\'API fait comme si', 'Elle calcule ce que donnerait ce fichier, sans rien enregistrer, et le compare à la fiche actuelle.', [[3.4, 2.6, 0.6], 520]).glow('o:Deployment/web', 0.1, 1).cue('read', 0.2, 1).cue('read', 0.5, 3);
    answer(X, 'les écarts', 'La différence revient', 'En moins, ce qui existe. En plus, ce que mettrait ton fichier. Appliquer le fichier annulerait donc tes derniers changements.');
  }
  function kustomizeFilm(X) {
    const { F } = X;
    F.chapter(2, 'La base et ses différences', '`kubectl` lit la surcouche `prod`, qui renvoie vers la base. Tout se passe dans ton dossier.', ['folder', 460]).glow('f:base/deployment.yaml', 0, 0.6).glow('f:overlays/prod/kustomization.yaml', 0.4, 1).cue('read', 0.2, 1).cue('read', 0.6, 3);
    F.chapter(1.8, 'Le résultat s\'affiche', 'Un manifeste complet : `prod-web`, 3 copies, l\'étiquette `env: prod`. Le cluster n\'a rien reçu.', ['cli', 480]).glow('cli', 0, 1).cue('land', 0.3, 2).print(X.lines, 0.1, 0.9);
  }
  function contextFilm(X) {
    X.F.chapter(1.8, 'kubectl lit son carnet d\'adresses', 'Le fichier `kubeconfig` est sur ta machine. Il dit à quel cluster parler, avec quelle identité et dans quel namespace.', ['cli', 460]).glow('cli', 0, 1).cue('read', 0.3, 2);
    X.F.chapter(1.6, 'L\'étoile montre où tu es', 'Toutes tes commandes partent là. À vérifier avant de supprimer quoi que ce soit.', ['cli', 460]).glow('cli', 0, 1).print(X.lines, 0.1, 0.7);
  }
  function canFilm(X) {
    const { p, G, L, out } = X, yes = out[0] === 'yes', [verb, what] = p.args, role = X.obj('Role'), bind = X.obj('RoleBinding');
    ask(X, `lecteur : ${verb} ${what} ?`, 'Tu te fais passer pour lecteur', '`--as` pose la question à la place d\'un autre compte. Rien n\'est lu ni supprimé, on demande seulement si ce serait permis.');
    const c = X.work('api', 2.4, bind ? 'L\'API suit le lien, puis lit les droits' : 'L\'API cherche un lien', bind ? `Le RoleBinding mène de \`lecteur\` à \`${role.name}\`. ${yes ? `Le verbe \`${verb}\` y est.` : `Pas de \`${verb} ${what}\` dans la liste.`}` : 'Aucun RoleBinding ne parle de ce compte. Sans lien, pas de droit : tout ce qui n\'est pas permis est refusé.', [[3.4, 2.4, 0.6], 520]);
    S3(c, ['o:ServiceAccount/lecteur', bind && 'o:' + K.key(bind), role && bind && 'o:' + K.key(role)].filter(Boolean));
    c.send(G.toMemory(L.obj.get(bind ? K.key(bind) : 'ServiceAccount/lecteur') || 0), 'a le droit ?', 0, 0.4).cue(yes ? 'ready' : 'deny', 0.95);
    answer(X, out[0], yes ? 'Oui' : 'Non', yes ? 'Le compte peut lire les pods, et seulement dans ce namespace.' : bind ? 'Il peut regarder, pas toucher. C\'est le moindre privilège : seulement ce qui est nécessaire.' : 'Un compte neuf ne peut rien faire dans le cluster, et c\'est voulu.', yes ? 'warm' : 'bad');
    X.F.home = ['etcd', 520];
  }
  const S3 = (c, ids) => ids.forEach((id, i) => c.glow(id, 0.1 + i * 0.28, 0.45 + i * 0.28).cue('read', 0.15 + i * 0.28, i * 2));

  function sedFilm(X) {
    X.F.chapter(1.8, 'Une copie du fichier, avec un autre nom', '`sed` remplace le nom à la volée et passe le résultat à `kubectl`. Le fichier d\'origine ne change pas.', ['folder', 480]).glow('f:sur.yaml', 0, 1).cue('key', 0.3);
    X.F.chapter(1.5, 'Le texte part vers l\'API', '`-f -` veut dire : lis ce qui arrive par le tuyau, pas un fichier.', ['left', 540]).send(X.G.fromFolder, 'sur2', 0.05, 0.9, 'warm');
    X.work('api', 1.7, 'Celui-ci respecte la règle', 'Pas de root, pas de pouvoirs spéciaux, un profil seccomp : le namespace `restricted` l\'accepte.', [[3.4, 2.6, 0.6], 520]).glow('o:Namespace/demo', 0.1, 1).cue('ready', 0.6).print(X.lines, 0.6, 1);
    X.quick = true;
    birth(X, X.born());
  }
  // Une visite depuis ta machine, par le port du nœud (essai libre)
  function curlFilm(X) {
    const { G, S, F, out } = X, s = S.objects.find(o => o.kind === 'Service' && o.nodePort), t = S.pods.filter(q => q.isReady && K.matches(s.sel, q)).pop();
    const way = [[-3.2, 7.6, 0.1], [-3.2, G.YM + 1.6, 0.1], [G.gate, G.YM + 1.6, 0.1], [G.gate, G.YM, 0.4]];
    F.chapter(2.4, 'Directement au port du nœud', '`curl` ne passe pas par l\'API : il frappe au port ouvert sur la machine.', [[5, 8, 0.4], 900]).send(way, 'GET /', 0, 0.9);
    if (t) F.chapter(2.4, 'Le service choisit un pod', 'Le port mène au service, le service mène à un pod prêt, et la réponse revient par le même chemin.', ['node', 600]).send(G.overService(null, X.ri(s), t.slot), 'GET /', 0, 0.5).send(G.overService(null, X.ri(s), t.slot).reverse(), 'page nginx', 0.5, 1, 'warm').print(out.length, 0.8, 1);
    else F.chapter(1.8, 'Personne derrière', 'Le port est ouvert, mais aucun pod n\'est prêt à répondre.', ['node', 600]).cue('deny', 0.2).print(out.length, 0.5, 1);
  }

  // cat, head : la lecture d'un manifeste, sur ta machine
  const READS = {
    Pod: ['Ce que dit ce fichier', '`kind: Pod`, un nom, et la liste des conteneurs à lancer.'], Deployment: ['Ce que dit ce fichier', 'Un nombre de copies, un sélecteur pour les reconnaître, et le modèle du pod à répéter.'], StatefulSet: ['Deux objets dans un fichier', 'Séparés par `---` : un service sans adresse, puis le StatefulSet avec un modèle de disque par pod.'],
    PersistentVolumeClaim: ['Une demande, pas un disque', 'Une taille et un mode d\'accès. Le cluster se charge de trouver ou de créer le disque.'], DaemonSet: ['Ce que dit ce fichier', 'Presque un Deployment, sans nombre de copies : il y en aura une par nœud.'], ResourceQuota: ['Un plafond et des valeurs par défaut', 'Le premier limite tout le namespace. Le second complète chaque conteneur qui ne dit rien.']
  };
  function local(X) {
    const { p, F, L, out } = X, names = p.args.filter(n => L.files.has(n)), text = out.join('\n'), kind = Object.keys(READS).reverse().find(k => text.includes('kind: ' + k));
    if (!X.first) { F.chapter(1.3, 'On relit le fichier', 'Il est sur ta machine, le cluster n\'est pas concerné.', ['folder', 460]).glow('folder', 0, 1).cue('read', 0.3, 2).print(X.lines, 0.3, 0.9); return; }
    const c = F.chapter(1.6, 'Tu ouvres le fichier', 'Il est sur ta machine. Le cluster ne sait pas encore qu\'il existe.', ['folder', 460]).cue('read', 0.2, 1).print(out.length, 0.4, 1);
    names.forEach((n, i) => c.glow('f:' + n, 0.1 * i, 1));
    const extra = /readinessProbe/.test(text) ? ['Deux sondes dans ce fichier', '`readinessProbe` : peut-il recevoir du trafic ? `livenessProbe` : faut-il le relancer ? Toutes deux demandent la page d\'accueil.'] : /resources:\n\s+requests: \{ cpu/.test(text) ? ['Réservé et plafonné', '`requests` : ce qu\'on lui garde. `limits` : ce qu\'il ne dépassera pas.'] : /configMapRef/.test(text) ? ['Le même ConfigMap, deux fois', 'Une fois en variables d\'environnement, une fois en fichiers dans `/etc/appli`.']
      : /initContainers/.test(text) ? ['Deux conteneurs, l\'un après l\'autre', '`initContainers` prépare un fichier dans un volume partagé, `containers` le lit ensuite.'] : /nodeSelector/.test(text) ? ['Une exigence', '`nodeSelector` : ce pod ne veut que d\'un nœud étiqueté `disktype: ssd`.'] : /runAsNonRoot/.test(text) ? ['Tout ce qu\'on retire', 'Pas de root, pas d\'escalade, disque en lecture seule, aucune capacité Linux. Seul `/tmp` reste inscriptible.'] : /namePrefix/.test(text) ? ['Seulement les différences', 'La base est citée, pas recopiée. On ajoute un préfixe, un nombre de copies et une étiquette.'] : READS[kind] || ['C\'est du texte', 'Rien ne change tant que tu ne l\'envoies pas à l\'API.'];
    F.chapter(1.8, extra[0], extra[1], ['folder', 460]).glow('folder', 0, 1);
    F.home = ['folder', 460];
  }

  return { film, short, kindOf };
})();
