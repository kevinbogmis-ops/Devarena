// ==========================================================================
// DEVARENA - SCÈNE VIVANTE KUBERNETES : CE QUE L'APPRENANT PEUT TOUCHER
// Fiches des objets, explication des morceaux de la commande, essais libres
// (la commande est jouée sur une copie de l'état : la leçon ne bouge pas).
// Les réponses des essais libres sont simulées, au format de kubectl.
// Dépend de scene3d.js, scene-k8s.js et scene-k8s-films.js.
// ==========================================================================

function createK8sScene(root, lesson, hooks = {}) {
  const K = K8sWorld, copy = o => JSON.parse(JSON.stringify(o));
  const L = K.plan(lesson), G = K.geometry(L);
  const pods = s => s.pods || [], objs = s => s.objects || [], find = (s, kind, name) => objs(s).find(o => o.kind === kind && (!name || o.name === name));
  let world = null;

  // --- État avant la première étape : la leçon ne donne que l'état d'après ---
  function beforeOf(i) {
    if (i > 0) return lesson.steps[i - 1].state;
    const b = copy(lesson.steps[0].state), p = K.parse(lesson.steps[0].cmd);
    if (p.verb === 'cordon') delete b.node;
    if (p.verb === 'set image') { b.objects[0].image = 'nginx:1.27'; b.pods = [{ ...b.pods[0], name: 'web~1', image: 'nginx:1.27' }]; }
    return b;
  }

  // --- Essais libres : ce que ferait le cluster ---
  const ENDS = ['k7x2m', 'p9dvq', 'w4hzn', 'c6tbl', 'r8gfs', 'n5jqx', 'z2mkd', 'h9vwp'];
  function freshName(after, owner, model, gone) {
    const name = owner.split('/')[1], used = pods(after).map(p => p.name).concat([...L.slot.keys()], gone || []);
    if (/~/.test(model)) { let n = 1; while (used.includes(`${name}~${n}`)) n++; return `${name}~${n}`; }
    const stem = model.replace(/-[^-]+$/, '');
    return ENDS.map(e => `${stem}-${e}`).find(n => !used.includes(n)) || `${stem}-q3xtr`;
  }
  // Le contrôleur : ajuste les pods au nombre demandé
  function settle(after, o, gone) {
    const id = K.key(o), mine = () => pods(after).filter(p => p.owner === id), closed = after.node && (after.node.cordon || after.node.taint);
    while (mine().length > o.replicas) { const last = mine().sort((a, b) => (b.status === 'Pending') - (a.status === 'Pending') || pods(after).indexOf(b) - pods(after).indexOf(a))[0]; after.pods = pods(after).filter(p => p !== last); }
    while (mine().length < o.replicas) {
      const p = { name: freshName(after, id, (mine()[0] || { name: gone || pods(lesson.steps[0].state).map(x => x.name)[0] || o.name + '~1' }).name, gone), image: o.image, owner: id, labels: [`app=${o.name}`] };
      if (closed) Object.assign(p, { status: 'Pending', why: after.node.cordon ? 'cordon' : 'taint' });
      after.pods = [...pods(after), p];
    }
  }
  const PAGE = ['<!DOCTYPE html>', '<html>', '<head>', '<title>Welcome to nginx!</title>', '...'];

  function simulate(cmd, before) {
    const p = K.parse(cmd), after = copy(before), [kind, name] = String(p.args[0]).includes('/') ? p.args[0].split('/') : p.args;
    if (p.tool === 'curl') {
      const s = objs(after).find(o => o.nodePort), t = pods(after).some(q => K.isReady(q) && K.matches(s.sel, q));
      return { after, out: t ? PAGE : ['curl: (7) Failed to connect: Connection refused'] };
    }
    if (p.tool === 'k3s') {
      after.nodes = 2;
      const o = find(after, 'DaemonSet');
      after.pods.push({ ...after.pods[0], name: freshName(after, K.key(o), after.pods[0].name), node: 1 });
      return { after, out: [] };
    }
    if (p.verb === 'delete' && /^deploy/.test(kind)) {
      after.objects = objs(after).filter(o => !(o.kind === 'Deployment' && o.name === name));
      after.pods = pods(after).filter(q => q.owner !== 'Deployment/' + name);
      return { after, out: [`deployment.apps "${name}" deleted from demo namespace`] };
    }
    if (p.verb === 'delete') {
      const q = p.args[1] ? pods(after).find(x => x.name === p.args[1]) : pods(after).find(x => /~/.test(x.name)), o = q.owner && find(after, ...q.owner.split('/'));
      const out = [/~/.test(q.name) ? 'pod deleted from demo namespace' : `pod "${q.name}" deleted from demo namespace`];
      if (o && o.kind === 'StatefulSet') { q.gen = (q.gen || 0) + 1; return { after, out }; }
      after.pods = pods(after).filter(x => x !== q);
      if (o && o.replicas) settle(after, o, q.name);
      if (o && o.kind === 'DaemonSet') after.pods.push({ ...q, name: freshName(after, q.owner, q.name, q.name) });
      return { after, out };
    }
    if (p.verb === 'scale') {
      const o = find(after, 'Deployment', name);
      o.replicas = Number(p.get('--replicas'));
      settle(after, o);
      return { after, out: [`deployment.apps/${name} scaled`] };
    }
    if (p.verb === 'set image') {
      const o = find(after, 'Deployment', name), image = p.args[1].split('=')[1], first = pods(after).find(q => q.owner === K.key(o)).name;
      o.old = o.image;
      o.image = image;
      after.pods.push({ name: freshName(after, K.key(o), first), image, owner: K.key(o), labels: [`app=${name}`], status: 'ErrImagePull' });
      return { after, out: [`deployment.apps/${name} image updated`] };
    }
    if (p.verb === 'rollout undo') {
      const o = find(after, 'Deployment', name);
      after.pods = pods(after).filter(q => q.image !== o.image);
      o.image = o.old;
      delete o.old;
      return { after, out: [`deployment.apps/${name} rolled back`] };
    }
    if (p.verb === 'cordon' || p.verb === 'uncordon' || p.verb === 'taint') {
      const off = p.verb === 'uncordon' || /-$/.test(p.args[2] || '');
      if (off) { delete after.node; pods(after).filter(q => /cordon|taint/.test(q.why)).forEach(q => { delete q.status; delete q.why; }); } else after.node = p.verb === 'taint' ? { taint: 'dedie=gpu' } : { cordon: true };
      return { after, out: [`node/noeud1 ${p.verb === 'taint' ? (off ? 'untainted' : 'tainted') : p.verb + 'ed'}`] };
    }
    if (p.verb === 'run') {
      const n = p.args[0], quota = find(after, 'ResourceQuota'), ns = find(after, 'Namespace');
      if (quota && pods(after).length >= quota.hard) return { after, out: [`Error from server (Forbidden): pods "${n}" is forbidden: exceeded quota: ${quota.name}, requested: pods=1, used: pods=${pods(after).length}, limited: pods=${quota.hard}`] };
      if (ns) return { after, out: [`Error from server (Forbidden): pods "${n}" is forbidden: violates PodSecurity "restricted:latest"`] };
      const label = p.get('--labels') || `run=${n}`, q = { name: n, image: p.get('--image'), labels: [label] };
      if (p.prog.length) {
        const pol = objs(after).filter(o => o.kind === 'NetworkPolicy'), ok = !pol.some(o => o.deny) || pol.some(o => o.allow === label);
        q.status = ok ? 'Completed' : 'Error';
      }
      if (quota) q.need = '0,1 CPU';
      after.pods = [...pods(after), q];
      return { after, out: [`pod/${n} created`] };
    }
    if (p.verb === 'exec' && /while/.test(p.prog.join(' '))) {
      const h = find(after, 'HorizontalPodAutoscaler'), o = find(after, 'Deployment', h.to);
      h.cpu = 200;
      o.replicas = h.max;
      settle(after, o);
      return { after, out: [] };
    }
    return { after, out: PAGE };   // kubectl exec <pod> -- curl http://<service>
  }

  // --- Les essais proposés ---
  const removal = q => ({ label: /~/.test(q.name) ? 'Supprimer un pod' : `Supprimer ${K.label(q.name)}`, cmd: /~/.test(q.name) ? 'kubectl delete $(kubectl get pods -o name | head -n 1)' : `kubectl delete pod ${q.name}` });
  function tries(state, ctx) {
    if (ctx.idle && ctx.waiting) return [];
    const list = [], live = pods(state).filter(q => q.ns !== 'kube-system'), d = find(state, 'Deployment'), h = find(state, 'HorizontalPodAutoscaler'), np = objs(state).find(o => o.nodePort), s = objs(state).find(o => o.kind === 'Service' && !o.nodePort && o.type !== 'Headless');
    const mine = d ? live.filter(q => q.owner === K.key(d)) : [], bad = mine.some(q => K.BAD[q.status] || q.status === 'ContainerCreating'), node = state.node || {}, ready = mine.filter(K.isReady), named = q => q && !/~/.test(q.name);
    if (bad && d.old) list.push({ label: 'Revenir à la version d\'avant', cmd: `kubectl rollout undo deployment/${d.name}` });
    if (h && ready.length === 1 && !(h.cpu > h.target)) list.push({ label: 'Faire chauffer le processeur', cmd: `kubectl exec ${ready[0].name} -- sh -c 'while true; do :; done'` });
    if (np) list.push({ label: `Ouvrir le port ${np.nodePort}`, cmd: `curl http://noeud1:${np.nodePort}` });
    if (find(state, 'NetworkPolicy') || s && s.name === 'serveur') {
      if (!live.some(q => q.name === 'intrus')) list.push({ label: 'Un pod sans étiquette appelle serveur', cmd: 'kubectl run intrus --image=busybox:1.36 --restart=Never -- wget -qO- -T 3 http://serveur' });
      return list;
    }
    if (s && ready.length > 1 && named(ready[0])) list.push({ label: `Un pod appelle ${s.name}`, cmd: `kubectl exec ${ready[0].name} -- curl -s http://${s.name}` });
    if (find(state, 'DaemonSet') && (state.nodes || 1) === 1) list.push({ label: 'Ajouter un deuxième nœud', cmd: 'k3s agent --server https://noeud1:6443' });
    const target = live.find(q => q.owner && !q.owner.startsWith('Job/') && K.RUNS(q)) || live.filter(q => !q.owner).pop();
    if (target && !bad && !(target.owner && live.some(q => q.owner && q.ns)) && !L.zones) list.push(removal(target));
    if (d && !h && !bad) {
      if (mine.length < Math.min(L.room - live.length + mine.length, 5)) list.push({ label: `Passer à ${mine.length + 1} copies`, cmd: `kubectl scale deployment ${d.name} --replicas=${mine.length + 1}` });
      if (mine.length > 1 && ctx.free) list.push({ label: `Passer à ${mine.length - 1} copie${mine.length > 2 ? 's' : ''}`, cmd: `kubectl scale deployment ${d.name} --replicas=${mine.length - 1}` });
      if (!node.cordon && !node.taint && lesson.id === 'kubernetes-22') list.push({ label: 'Fermer le nœud', cmd: 'kubectl cordon noeud1' });
      if (node.cordon) list.push({ label: 'Rouvrir le nœud', cmd: 'kubectl uncordon noeud1' });
      if (node.taint) list.push({ label: 'Retirer la taint', cmd: 'kubectl taint nodes noeud1 dedie-' });
      // À partir de 4 copies, Kubernetes arrête aussi un ancien pod (25 %) : l'essai se limite à 3
      if (/-(6|7|9|33)$/.test(lesson.id) && ready.length && mine.length < 4 && live.length < L.room) list.push({ label: 'Essayer une image qui n\'existe pas', cmd: `kubectl set image deployment/${d.name} nginx=nginx:0.0-absente` });
      if (/-(6|8)$/.test(lesson.id)) list.push({ label: 'Supprimer le Deployment', cmd: `kubectl delete deployment ${d.name}` });
    }
    const q = find(state, 'ResourceQuota');
    if (q && !live.some(x => x.name === 'c')) list.push({ label: 'Lancer un pod de plus', cmd: 'kubectl run c --image=nginx:1.27' });
    if (find(state, 'Namespace')) list.unshift({ label: 'Lancer un pod sans protection', cmd: 'kubectl run root --image=nginx:1.27' });
    return list.slice(0, 4);
  }

  // --- La commande, morceau par morceau ---
  const VERBS = {
    version: 'Affiche la version du client et celle du serveur.', 'api-resources': 'Liste tous les types d\'objets que ce cluster connaît.', explain: 'Affiche le mode d\'emploi d\'un champ.', get: 'Liste des objets, ou en affiche un.', describe: 'Affiche un objet en détail, avec ses événements.',
    logs: 'Affiche ce que le programme a écrit.', exec: 'Lance un programme de plus dans un conteneur déjà en marche.', cp: 'Copie un fichier entre un pod et ta machine.', run: 'Crée un pod seul, sans rien pour le surveiller.', delete: 'Supprime un objet.', apply: 'Demande au cluster de ressembler à ce que décrit le fichier.',
    scale: 'Change le nombre de copies voulues.', expose: 'Crée un Service devant des pods.', patch: 'Change quelques champs d\'un objet, sans toucher au reste.', label: 'Pose, change ou retire une étiquette.', cordon: 'Ferme un nœud aux nouveaux pods.', uncordon: 'Rouvre un nœud.', taint: 'Marque un nœud pour qu\'il repousse des pods.',
    autoscale: 'Crée une règle qui ajuste le nombre de copies à la charge.', annotate: 'Ajoute une note libre sur un objet.', diff: 'Montre ce que changerait un fichier, sans rien appliquer.', top: 'Affiche la consommation du moment.', kustomize: 'Assemble une base et ses différences, et affiche le résultat.',
    'set image': 'Change l\'image d\'un conteneur.', 'rollout status': 'Suit une mise à jour jusqu\'à la fin.', 'rollout history': 'Liste les versions successives.', 'rollout undo': 'Revient à la version précédente.', 'rollout restart': 'Remplace tous les pods, un par un.',
    'config get-contexts': 'Liste les clusters que ta machine connaît.', 'auth can-i': 'Demande si une action est permise.',
    'create deployment': 'Crée un Deployment.', 'create job': 'Crée un travail à faire une fois.', 'create cronjob': 'Crée un travail à refaire à heure fixe.', 'create configmap': 'Range des réglages dans le cluster.', 'create secret': 'Range une valeur sensible. `generic` : un contenu libre.', 'create role': 'Crée une liste de droits.', 'create rolebinding': 'Donne une liste de droits à un compte.', 'create ingress': 'Crée une règle d\'entrée HTTP.', 'create namespace': 'Crée un espace de noms.'
  };
  function helpFor(o, p) {
    const v = String(o.v);
    if (o.k === '-f') return p.verb === 'logs' ? 'Suit les nouvelles lignes en direct.' : `Le fichier à lire : \`${v}\`.`;
    if (o.k === '-o') return /^jsonpath/.test(v) ? 'N\'affiche qu\'un champ précis, sans tableau : pratique dans un script.' : /^custom/.test(v) ? 'Choisit les colonnes, et où lire chaque valeur.' : { wide: 'Ajoute des colonnes : adresse, nœud.', yaml: 'La fiche complète, en YAML.', name: 'Seulement le nom.' }[v];
    if (o.k === '-p') return 'Le morceau de JSON à fusionner dans la fiche.';
    if (o.k === '-c') return `Le conteneur voulu, quand le pod en a plusieurs : \`${v}\`.`;
    return {
      '-n': `Le namespace visé : \`${v}\`. Sans lui, c'est celui de ton contexte.`, '-A': 'Dans tous les namespaces.', '-l': `Seulement les objets qui portent \`${v}\`.`, '-L': 'Affiche ces étiquettes en colonnes.', '--show-labels': 'Ajoute une colonne avec toutes les étiquettes.', '-k': 'Un dossier Kustomize, assemblé avant l\'envoi.',
      '--image': `L'image du conteneur : \`${v}\`.`, '--replicas': `Le nombre de copies voulues : ${v}.`, '--port': 'Le port du service, et celui du conteneur s\'il est le même.', '--type': '`NodePort` ouvre en plus un port sur chaque nœud.', '--name': `Le nom de l'objet : \`${v}\`.`,
      '--restart': 'Ne relance pas le programme quand il se termine. Sans cette option, il repartirait en boucle.', '--labels': `L'étiquette posée sur le pod : \`${v}\`.`, '--from-literal': 'Une clé et sa valeur, tapées directement. Elles restent dans l\'historique de ton terminal.', '--wait': 'Attend que l\'objet ait vraiment disparu avant de rendre la main.',
      '--overrides': 'Du JSON fusionné dans le pod : ici, la commande à lancer et le disque à brancher.', '--tail': `Seulement les ${v} dernières lignes.`, '--sort-by': 'Trie par ce champ, ici la date.', '--dry-run': '`client` : prépare la fiche sans rien envoyer au cluster.', '--as': `Pose la question à la place de ce compte.`,
      '--verb': 'Les actions permises.', '--resource': 'Sur quels objets.', '--role': 'La liste de droits à donner.', '--serviceaccount': 'Le compte qui la reçoit, sous la forme `namespace:nom`.', '--class': 'Le contrôleur d\'entrée qui lira cette règle.', '--rule': 'Le nom demandé, le chemin, puis le service et son port.',
      '--cpu': 'La consommation visée, en pourcentage de ce que chaque pod réserve.', '--min': 'Jamais moins de copies que ça.', '--max': 'Jamais plus de copies que ça.', '--schedule': 'L\'horaire, au format cron : minute, heure, jour, mois, jour de la semaine. Ici, toutes les 5 minutes.'
    }[o.k];
  }

  // « Rejouer sans » : la même commande, privée d'une option dont l'absence se voit
  function dropFor(o, p, ctx) {
    if (ctx.free || /&&/.test(ctx.cmd)) return null;
    const cmd = ctx.cmd.replace(' ' + o.raw.join(' '), ''), before = ctx.before, after = copy(ctx.after), out = ctx.out, q = pods(after).find(x => x.name === p.args[0]);
    if (p.verb === 'run' && o.k === '--restart' && q) { q.status = 'CrashLoopBackOff'; return { cmd, before, after, out }; }
    if (p.verb === 'run' && o.k === '-n' && q) { delete q.ns; return { cmd, before, after, out }; }
    if (p.verb === 'get' && o.k === '-n') return { cmd, before, after, out: ['No resources found in demo namespace.'] };
    if (p.verb === 'create deployment' && o.k === '--replicas' && !p.get('--dry-run')) { const d = find(after, 'Deployment', p.args[0]); d.replicas = 1; after.pods = after.pods.slice(0, 1); return { cmd, before, after, out }; }
    if (p.verb === 'create deployment' && o.k === '--dry-run' && !p.rest) {
      const d = { kind: 'Deployment', name: p.args[0], replicas: Number(p.get('--replicas') || 1), image: p.get('--image') };
      after.objects = [...objs(after), d];
      settle(after, d);
      pods(after).filter(x => x.owner === K.key(d)).forEach((x, i) => { x.name = `${d.name}~${i + 1}`; });
      return { cmd: cmd.replace(' -o yaml', ''), before, after, out: [`deployment.apps/${d.name} created`] };
    }
    if (p.verb === 'expose' && o.k === '--type') { const s = find(after, 'Service', p.get('--name')); s.type = 'ClusterIP'; delete s.nodePort; return { cmd, before, after, out }; }
    return null;
  }

  const KINDS = { Pod: 'un pod', Node: 'un nœud', Namespace: 'un namespace', Deployment: 'un Deployment', ReplicaSet: 'un ReplicaSet', Service: 'un Service', Endpoints: 'les adresses derrière un Service', ConfigMap: 'un ConfigMap', Secret: 'un Secret', PersistentVolumeClaim: 'une demande de stockage', Job: 'un Job', CronJob: 'un CronJob', HorizontalPodAutoscaler: 'une règle de mise à l\'échelle', IngressClass: 'un type de contrôleur d\'entrée', Ingress: 'une règle d\'entrée', DaemonSet: 'un DaemonSet', Events: 'les événements', ResourceQuota: 'un quota' };
  function words(cmd, ctx) {
    const p = K.parse(cmd);
    if (p.tool !== 'kubectl') return [];
    let n = 0;
    return p.words.map(w => {
      const text = w.raw.join(' ');
      if (w.verb) return { text, help: VERBS[p.verb] };
      if (w.rest) return { text, help: w.rest === '|' ? 'La réponse est filtrée sur ta machine, après coup.' : w.rest === '>' ? 'Le texte va dans un fichier au lieu de l\'écran.' : 'Puis, si la première commande réussit, la suite.' };
      if (w.prog) return { text, help: 'Tout ce qui suit `--` est la commande à lancer dans le conteneur.' };
      if (w.k) return { text, short: w.k, help: helpFor(w, p), drop: dropFor(w, p, ctx) };
      const first = n++ === 0, kind = KINDS[K8sFilms.kindOf(text)];
      if (text.startsWith('$(')) return { text, help: 'Le résultat d\'une autre commande : ici, le nom du premier pod.' };
      if (first && kind && /^(get|describe|delete|scale|expose|patch|label|taint|annotate|autoscale|rollout|set|logs|top)/.test(p.verb)) return { text, help: text.includes('/') ? `Le type et le nom : ${kind}, \`${text.split('/')[1]}\`.` : `Le type d'objet visé : ${kind}.` };
      if (p.verb === 'set image' && !first) return { text, help: 'Le nom du conteneur dans le pod, puis sa nouvelle image.' };
      if (p.verb === 'taint' && n === 3) return { text, help: /-$/.test(text) ? 'Le `-` final retire la taint.' : 'Clé, valeur et effet. `NoSchedule` : aucun nouveau pod sans tolérance.' };
      return { text };
    });
  }

  // --- Les fiches ---
  const OBJECTS = {
    Deployment: o => [`Demande ${o.replicas} copie${o.replicas > 1 ? 's' : ''} de \`${o.image}\`. Un contrôleur veille à ce que ce soit vrai, à toute heure.`, `kubectl describe deployment ${o.name}`],
    StatefulSet: o => ['Des pods numérotés, démarrés dans l\'ordre. Chacun garde son nom et son disque, même recréé. Fait pour les bases de données.', `kubectl describe statefulset ${o.name}`],
    DaemonSet: o => ['Un pod sur chaque nœud, ni plus ni moins. Fait pour les agents : journaux, mesures, réseau.', `kubectl describe daemonset ${o.name}`],
    Job: o => ['Un travail à terminer une fois. Si le pod échoue, un autre est créé.', `kubectl describe job ${o.name}`],
    CronJob: o => [`Crée un Job selon l'horaire \`${o.schedule}\`.`, `kubectl describe cronjob ${o.name}`],
    Service: o => [`Un nom et une adresse qui ne bougent pas, devant les pods \`${o.sel}\`.`, `kubectl describe service ${o.name}`],
    Ingress: o => [`Ce qui demande \`${o.host}\` va au service \`${o.to}\`. Un contrôleur d'entrée doit être là pour la lire.`, `kubectl describe ingress ${o.name}`],
    ConfigMap: o => [`Des réglages en clair : ${o.keys.join(', ')}. La même image sert partout, seuls les réglages changent.`, `kubectl get configmap ${o.name} -o yaml`],
    Secret: o => [`Une valeur sensible, encodée en base64 et non chiffrée. Qui peut lire la fiche peut lire la valeur (${o.keys.join(', ')}).`, `kubectl describe secret ${o.name}`],
    PersistentVolumeClaim: o => [`Une demande de ${o.size}. ${o.status === 'Bound' ? 'Un disque lui est attribué.' : 'Aucun disque pour l\'instant : il sera créé quand un pod en aura besoin.'}`, `kubectl describe pvc ${o.name}`],
    NetworkPolicy: o => [o.deny ? 'Plus aucun trafic entrant vers les pods du namespace, sauf ce qu\'une autre règle autorise.' : `Autorise \`${o.allow}\` à joindre \`${o.sel}\`. Les règles s'additionnent.`, `kubectl describe networkpolicy ${o.name}`],
    ServiceAccount: o => ['L\'identité d\'un programme qui parle à l\'API. Neuve, elle n\'a aucun droit particulier.', `kubectl get serviceaccount ${o.name}`],
    Role: o => [`Permet ${o.verbs.join(', ')} sur les pods de ce namespace. Il n'existe pas de règle « interdire » : ce qui n'est pas permis est refusé.`, `kubectl describe role ${o.name}`],
    RoleBinding: o => [`Relie le compte \`${o.to}\` à la liste de droits \`${o.role}\`.`, `kubectl describe rolebinding ${o.name}`],
    HorizontalPodAutoscaler: o => [`Garde la consommation autour de ${o.target} %, avec ${o.min} à ${o.max} pods.` + (o.cpu === undefined || o.cpu === null ? ' Aucune mesure pour l\'instant.' : ` Mesure actuelle : ${o.cpu} %.`), `kubectl describe hpa ${o.name}`],
    ResourceQuota: o => [`Pas plus de ${o.hard} pods dans ce namespace. L'API refuse le suivant.`, `kubectl describe quota ${o.name}`],
    LimitRange: o => ['Complète les conteneurs qui ne disent rien de leurs ressources, au moment de leur création.', `kubectl describe limitrange ${o.name}`],
    Namespace: o => ['L\'étiquette `enforce=restricted` fait refuser tout pod trop permissif.', `kubectl describe namespace ${o.name}`]
  };
  const WHY = { cpu: 'il réserve plus que ce que le nœud possède', cordon: 'le nœud est fermé', taint: 'le nœud le repousse', selector: 'aucun nœud ne porte l\'étiquette exigée' };
  function podInfo(p, part, end) {
    const real = /~/.test(p.name) ? '<pod>' : p.name, now = end && world.after && pods(world.after).find(x => x.name === p.name), acts = now && p.ns !== 'kube-system' && !L.zones && !find(world.after, 'NetworkPolicy') ? [removal(now)] : [];
    if (part === 'init') return { title: 'L\'init container', text: 'Il passe avant les autres et doit finir sans erreur. Ici, il prépare un fichier pour le conteneur principal.', code: `kubectl logs ${real} -c ${p.init}` };
    if (part === 'env') return { title: 'Ce que le cluster lui remet', text: p.env.map(e => `\`${e}\``).join(', ') + ' : posé dans le pod au démarrage. Une variable d\'environnement ne change plus ensuite.', code: `kubectl exec ${real} -- env` };
    if (part === 'c1') return { title: 'Le conteneur « suivi »', text: 'Un compagnon (sidecar). Il partage le réseau et les volumes du conteneur principal, et vit aussi longtemps que lui.', code: `kubectl logs ${real} -c suivi` };
    if (part === 'c0') return { title: 'Le conteneur', text: `Lancé depuis \`${p.image}\`. Le pod est l'enveloppe autour : une adresse, des volumes, un ou plusieurs conteneurs.` + (p.secure ? ' Celui-ci tourne sans root, sur un disque verrouillé.' : ''), code: `kubectl logs ${real}` };
    const state = p.status === 'Pending' ? `Il attend : ${WHY[p.why] || 'aucun nœud ne convient'}.` : K.BAD[p.status] ? `Il est ${/ImagePull/.test(p.status) ? 'bloqué : image introuvable' : p.status === 'Error' ? 'terminé, en erreur' : 'relancé en boucle'}.` : p.status === 'Completed' ? 'Il a fini son travail.' : p.status === 'Init' ? 'Il se prépare.' : p.ready === false ? 'Il tourne, mais sa sonde échoue : il ne reçoit pas de trafic.' : 'Il tourne et il est prêt.';
    return { title: 'Pod ' + K.label(p.name), text: `${state} ` + (p.owner ? `Il appartient à \`${p.owner}\` : supprimé, il est remplacé.` : 'Il est seul : supprimé, il ne revient pas.') + (p.labels ? ` Étiquettes : \`${p.labels.join('`, `')}\`.` : ''), code: `kubectl describe pod ${real}`, tries: acts };
  }
  function info(id, film, end) {
    world = film.world;
    world.after = film.after;
    const p = world.pods.find(x => id === 'p:' + x.name || id.startsWith('p:' + x.name + ':'));
    if (p) return podInfo(p, id.slice(p.name.length + 3), end);
    const n = id.slice(id.indexOf(':') + 1), o = id.startsWith('o:') ? world.objects.find(x => K.key(x) === n) : id.startsWith('s:') ? world.objects.find(x => x.kind === 'Service' && x.name === n) : null;
    if (o) {
      const [text, code] = o.type === 'Headless' ? ['Un service sans adresse : il donne seulement un nom à chaque pod, comme `bdd-1.bdd`.', `kubectl describe service ${o.name}`] : OBJECTS[o.kind](o);
      return { title: `${o.kind} ${o.name}`, text: text + (o.note ? ` Note : \`${o.note}\`.` : ''), code };
    }
    if (id.startsWith('v:')) return { title: 'Le disque de ' + n, text: 'Il vit en dehors des pods. Le pod part, le disque reste, et le suivant le retrouve tel quel.', code: `kubectl get pvc ${n}` };
    const np = world.objects.find(x => x.nodePort), a = L.addons[0];
    return {
      cli: { title: 'Ton terminal', text: '`kubectl` transforme ce que tu tapes en demande pour l\'API et affiche sa réponse. Il ne parle jamais directement aux nœuds.', code: 'kubectl version' },
      folder: { title: 'Tes fichiers', text: 'Sur ta machine : ' + [...L.files.keys()].join(', ') + '. Le cluster n\'en sait rien tant que tu ne les appliques pas.', code: 'ls' },
      api: { title: 'L\'API', text: 'La seule porte du cluster. Elle vérifie qui parle, ce qui est permis et ce qui est valide, puis range la fiche.', code: 'kubectl api-resources' },
      etcd: { title: 'La mémoire du cluster', text: 'Une base nommée etcd, où chaque objet est une fiche. La perdre, c\'est perdre le cluster : elle se sauvegarde. (k3s, utilisé ici, la remplace par une base plus légère.)', code: 'kubectl get all' },
      ctl: { title: 'Les contrôleurs', text: 'Des boucles qui comparent sans arrêt ce qui est demandé et ce qui existe, et qui corrigent l\'écart. Une par type d\'objet.', code: 'kubectl get events' },
      sch: { title: 'Le planificateur', text: 'Il choisit un nœud pour chaque pod qui n\'en a pas : place libre, étiquettes, taints. Il ne lance rien lui-même.', code: 'kubectl get pods -o wide' },
      kubelet: { title: 'Le kubelet', text: 'L\'agent installé sur chaque nœud. Il lance les conteneurs des pods qu\'on lui confie, les surveille et rend compte à l\'API.', code: 'kubectl describe node noeud1' },
      node: { title: 'Le nœud noeud1', text: 'Une machine qui fait tourner les pods. Dans ce labo, elle porte aussi le plan de contrôle.', code: 'kubectl get nodes -o wide' },
      barrier: { title: 'La barrière du nœud', text: 'Les nouveaux pods ne peuvent pas s\'installer ici. Ceux qui y sont déjà continuent de tourner.', code: 'kubectl describe node noeud1' },
      gate: { title: 'Le port du nœud', text: np ? `Le port ${np.nodePort}, ouvert sur chaque nœud, mène au service \`${np.name}\`.` : 'Un port ouvert sur chaque nœud.', code: np ? `kubectl get service ${np.name}` : 'kubectl get services', tries: end && np && film.after.objects.some(x => x.nodePort) ? [{ label: `Ouvrir le port ${np.nodePort}`, cmd: `curl http://noeud1:${np.nodePort}` }] : [] },
      addon: { dns: { title: 'CoreDNS', text: 'L\'annuaire du cluster : il traduit le nom d\'un service en adresse. C\'est lui-même un pod.', code: 'kubectl get pods -n kube-system' }, traefik: { title: 'Traefik', text: 'Le contrôleur d\'entrée livré avec k3s. Il lit les fiches Ingress et aiguille les demandes HTTP selon le nom.', code: 'kubectl get ingressclass' }, metrics: { title: 'Metrics Server', text: 'Il rassemble la consommation mesurée par chaque kubelet. Sans lui, ni `kubectl top` ni mise à l\'échelle automatique.', code: 'kubectl top pods' } }[a]
    }[id] || null;
  }

  const decor = {
    film(ctx) { const f = K8sFilms.film(ctx, L, G); world = f.world; return f; },
    draw: K.draw, view: K.view, spot: id => G.spot(id, world), info, words, tries, simulate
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
