// États de la scène Kubernetes (public/js/scene-k8s*.js) : un état complet par étape.
// Les noms de pods sont relus dans les vraies sorties de la leçon : ils suivent une reconstruction du module.
// Un pod dont la leçon ne montre jamais le nom s'appelle « web~1 » (affiché « web, copie 1 »).
// Utilisé par course-build.js et par course-states.js.
const NGINX = 'nginx:1.27', BUSY = 'busybox:1.36';
const pod = (name, image = NGINX, more = {}) => ({ name, image, ...more });
const job1 = (name, more = {}) => pod(name, BUSY, { status: 'Completed', labels: [`run=${name}`], ...more });
const obj = (kind, name, more = {}) => ({ kind, name, ...more });
const dep = (name, replicas, image = NGINX) => obj('Deployment', name, { replicas, image });
const svc = (name, more = {}) => obj('Service', name, { type: 'ClusterIP', port: 80, sel: `app=${name}`, ...more });
const owned = (owner, names, image = NGINX, more = {}) => names.map(n => pod(n, image, { owner, labels: [`app=${owner.split('/')[1]}`], ...more }));
const synth = (name, n, from = 1) => Array.from({ length: n }, (_, i) => `${name}~${from + i}`);

// Lignes d'un « kubectl get pods » : [{ name, status, age }]
const rows = step => (step.out || []).map(l => l.match(/^(?:\S+ +)?([\w.-]+-[\w-]+) +\d+\/\d+ +(\S+).* (\d+)s(?: |$)/)).filter(Boolean).map(m => ({ name: m[1], status: m[2], age: +m[3] }));
const names = step => rows(step).map(r => r.name);
const WEB = 'Deployment/web';

// Chaque leçon : (steps) => tableau d'états, dans l'ordre des étapes. fill(n, état) répète un état.
const fill = (n, s) => Array.from({ length: n }, () => s);
const LESSONS = {
  1: () => fill(6, {}),
  2: () => [{}, ...fill(3, { pods: [pod('web', NGINX, { labels: ['run=web'] })] }), {}, {}],
  3: () => { const files = ['pod.yaml']; return [{ files }, ...fill(5, { files, pods: [pod('web', NGINX, { labels: ['app=web'] })] })]; },
  4: s => {
    const sys = (s[1].out || []).slice(1).map(l => pod(l.split(' ')[0], /coredns/.test(l) ? 'coredns' : 'local-path', { ns: 'kube-system' }));
    const a = { spaces: ['kube-system', 'demo'], pods: sys }, b = { spaces: ['kube-system', 'demo', 'autre'], pods: sys };
    return [a, a, b, ...fill(4, { ...b, pods: [...sys, pod('web', NGINX, { ns: 'autre', labels: ['run=web'] })] })];
  },
  5: () => {
    const st = more => ({ files: ['pods.yaml'], pods: [pod('web-1', NGINX, { labels: ['app=web', 'env=prod'] }), pod('web-2', NGINX, { labels: ['app=web', 'env=test'] }), pod('api-1', NGINX, { labels: ['app=api', 'env=prod', ...more] })] });
    return [...fill(3, st([])), ...fill(3, st(['tier=backend']))];
  },
  6: s => [{}, ...fill(3, { objects: [dep('web', 2)], pods: owned(WEB, names(s[3])) }), ...fill(3, { objects: [dep('web', 4)], pods: owned(WEB, names(s[5])) })],
  7: s => {
    const live = rows(s[5]).filter(r => r.status === 'Running').sort((a, b) => b.age - a.age).map(r => r.name), bad = rows(s[5]).filter(r => r.status !== 'Running').map(r => r.name);
    const old = owned(WEB, synth('web', 3)), now = owned(WEB, live, 'nginx:1.28');
    const done = { objects: [dep('web', 3, 'nginx:1.28')], pods: now };
    const stuck = { objects: [dep('web', 3, 'nginx:9.99-absente')], pods: [...now, ...owned(WEB, bad, 'nginx:9.99-absente', { status: 'ErrImagePull' })] };
    return [{ objects: [dep('web', 3)], pods: old }, { objects: [dep('web', 3, 'nginx:1.28')], pods: [...old, { ...now[0], status: 'ContainerCreating' }] }, done, done, stuck, stuck, done, done];
  },
  8: s => {
    const a = names(s[0]), b = names(s[2]), fresh = b.filter(n => !a.includes(n)), kept = a.filter(n => b.includes(n)), objects = [dep('web', 3)];
    const healed = { objects, pods: [...owned(WEB, kept), ...owned(WEB, fresh)] };
    return [{ objects, pods: owned(WEB, a) }, { objects, pods: [...owned(WEB, kept), ...owned(WEB, fresh, NGINX, { status: 'ContainerCreating' })] }, ...fill(3, healed)];
  },
  9: s => {
    const pods = owned(WEB, names(s[0])), on = { objects: [dep('web', 2), svc('web')], pods };
    const more = { objects: [dep('web', 3), svc('web')], pods: [...pods, ...owned(WEB, ['web~3'])] };
    return [{ objects: [dep('web', 2)], pods }, on, on, on, more, more];
  },
  10: () => {
    const objects = [dep('web', 2), svc('web')], pods = owned(WEB, synth('web', 2)), addons = ['dns'], c = job1('client'), d = job1('dns');
    return [{ objects, pods, addons }, ...fill(2, { objects, pods: [...pods, c], addons }), ...fill(3, { objects, pods: [...pods, c, d], addons })];
  },
  11: s => {
    const pods = owned(WEB, synth('web', 2)), first = +((s[2].out || []).join().match(/80:(\d+)/) || [])[1];
    const st = (nodePort, more = []) => ({ objects: [dep('web', 2), svc('web-np', { type: 'NodePort', nodePort, sel: 'app=web' })], pods: [...pods, ...more] });
    return [{ objects: [dep('web', 2)], pods }, st(first), st(first), st(30080), ...fill(3, st(30080, [job1('test')]))];
  },
  12: () => {
    const calcul = obj('Job', 'calcul', { image: BUSY }), cron = obj('CronJob', 'sauvegarde', { image: BUSY, schedule: '*/5 * * * *' }), p = status => [pod('calcul~1', BUSY, { owner: 'Job/calcul', status })];
    const done = { objects: [calcul], pods: p('Completed') };
    return [{}, { objects: [calcul], pods: p('Running') }, done, done, ...fill(3, { objects: [calcul, cron], pods: p('Completed') })];
  },
  13: () => {
    const files = ['pod.yaml'], objects = [obj('ConfigMap', 'reglages', { keys: ['NIVEAU_LOG', 'REGION'] })];
    return [{ files }, ...fill(3, { files, objects }), ...fill(4, { files, objects, pods: [pod('appli', BUSY, { env: ['ConfigMap/reglages'] })] })];
  },
  14: () => {
    const files = ['pod.yaml'], objects = [obj('Secret', 'db', { keys: ['password'] })];
    return [{ files }, ...fill(3, { files, objects }), ...fill(3, { files, objects, pods: [pod('appli', BUSY, { env: ['Secret/db'] })] })];
  },
  15: () => {
    const files = ['pvc.yaml', 'pod.yaml'], pvc = status => [obj('PersistentVolumeClaim', 'donnees', { status, size: '1Gi' })];
    return [{ files }, ...fill(2, { files, objects: pvc('Pending') }), ...fill(2, { files, objects: pvc('Bound'), pods: [pod('ecrivain', BUSY, { pvc: 'donnees' })] }),
      ...fill(3, { files, objects: pvc('Bound'), pods: [job1('lecteur', { pvc: 'donnees' })] })];
  },
  16: () => {
    const files = ['pod.yaml', 'casse.yaml'], sain = pod('sain');
    return [{ files }, ...fill(2, { files, pods: [sain] }), ...fill(4, { files, pods: [sain, pod('casse', NGINX, { ready: false, why: 'sonde' })] })];
  },
  17: () => {
    const files = ['pod.yaml', 'gourmand.yaml'], d = pod('dimensionne', NGINX, { need: '0,1 CPU, 64 Mio' });
    return [{ files }, ...fill(2, { files, pods: [d] }), ...fill(4, { files, pods: [d, pod('gourmand', NGINX, { status: 'Pending', why: 'cpu', need: '1000 CPU, 1 Gio' })] })];
  },
  18: () => { const pods = [pod('web')]; return [...fill(4, { pods }), ...fill(2, { pods, files: ['hostname.txt'] })]; },
  19: () => fill(6, { pods: [pod('mauvaise-image', 'nginx:version-inconnue', { status: 'ImagePullBackOff' }), pod('plante', BUSY, { status: 'CrashLoopBackOff' })] }),
  20: s => {
    const list = (s[2].out || []).slice(1).map(l => l.split(' ')[0]), st = { objects: [dep('web', 2)], pods: owned(WEB, list) };
    return [...fill(4, st), ...fill(2, { ...st, files: ['api.yaml'] })];
  },
  21: () => {
    const sa = obj('ServiceAccount', 'lecteur'), role = obj('Role', 'lecteur-pods', { verbs: ['get', 'list', 'watch'], on: 'pods' }), bind = obj('RoleBinding', 'lecteur-lit-les-pods', { role: 'lecteur-pods', to: 'lecteur' });
    return [{ objects: [sa] }, { objects: [sa, role] }, ...fill(4, { objects: [sa, role, bind] })];
  },
  22: s => {
    const r = rows(s[2]), on = r.find(x => x.status === 'Running').name, late = r.find(x => x.status === 'Pending').name;
    const one = { objects: [dep('web', 1)], pods: owned(WEB, [on]) }, two = { objects: [dep('web', 2)], pods: owned(WEB, [on, late]) };
    return [{ ...one, node: { cordon: true } }, { ...one, node: { cordon: true } }, { ...two, pods: [two.pods[0], { ...two.pods[1], status: 'Pending', why: 'cordon' }], node: { cordon: true } }, two, { ...two, node: { taint: 'dedie=gpu' } }, two, two];
  },
  23: () => {
    const files = ['deny.yaml', 'allow.yaml'], base = [svc('serveur')], srv = pod('serveur', NGINX, { labels: ['app=serveur'] });
    const deny = obj('NetworkPolicy', 'tout-refuser', { deny: true }), allow = obj('NetworkPolicy', 'autoriser-clients', { allow: 'role=client', sel: 'app=serveur' });
    const c = status => job1('client', { labels: ['role=client'], status }), ok = { files, objects: base, pods: [srv, c('Completed')] }, no = { files, objects: [...base, deny], pods: [srv, c('Error')] };
    const last = { files, objects: [...base, deny, allow], pods: [srv, c('Completed')] };
    return [{ files, objects: base, pods: [srv] }, ok, ok, { files, objects: [...base, deny], pods: [srv] }, no, no, { ...last, pods: [srv] }, last, last];
  },
  24: () => {
    const files = ['sts.yaml'], pvc = i => obj('PersistentVolumeClaim', `donnees-bdd-${i}`, { status: 'Bound', size: '100Mi' });
    const st = { files, objects: [svc('bdd', { type: 'Headless' }), obj('StatefulSet', 'bdd', { replicas: 2, image: NGINX }), pvc(0), pvc(1)], pods: [0, 1].map(i => pod(`bdd-${i}`, NGINX, { owner: 'StatefulSet/bdd', labels: ['app=bdd'], pvc: `donnees-bdd-${i}` })) };
    return [{ files }, { files }, ...fill(5, st)];
  },
  25: s => { const files = ['ds.yaml']; return [{ files }, ...fill(5, { files, objects: [obj('DaemonSet', 'agent', { image: BUSY })], pods: owned('DaemonSet/agent', names(s[3]), BUSY) })]; },
  26: () => { const files = ['base/deployment.yaml', 'overlays/prod/kustomization.yaml']; return [...fill(3, { files }), ...fill(3, { files, objects: [dep('prod-web', 3)], pods: owned('Deployment/prod-web', synth('prod-web', 3)) })]; },
  27: () => {
    const base = [dep('web', 1), svc('web')], pods = owned(WEB, synth('web', 1)), addons = ['traefik'], objects = [...base, obj('Ingress', 'web', { host: 'demo.local', to: 'web' })];
    const t = job1('test'), t2 = job1('test2', { status: 'Error' });
    return [{ objects: base, pods, addons }, ...fill(2, { objects, pods, addons }), ...fill(3, { objects, pods: [...pods, t], addons }), ...fill(4, { objects, pods: [...pods, t, t2], addons })];
  },
  28: s => {
    const files = ['dep.yaml'], addons = ['metrics'], pods = owned(WEB, [(s[4].out || [])[1].split(' ')[0]]), hpa = cpu => obj('HorizontalPodAutoscaler', 'web', { min: 1, max: 4, target: 50, to: 'web', cpu });
    const st = cpu => ({ files, addons, objects: [dep('web', 1), hpa(cpu)], pods });
    return [{ files, addons, objects: [dep('web', 1)], pods }, st(null), ...fill(5, st(0))];
  },
  29: () => {
    const files = ['quota.yaml', 'limites.yaml'], st = l => ({ files, objects: [obj('ResourceQuota', 'plafond', { hard: 2 }), obj('LimitRange', 'defauts')], pods: l.map(n => pod(n, NGINX, { need: '0,1 CPU' })) });
    return [{ files }, st([]), st(['a']), ...fill(4, st(['a', 'b']))];
  },
  30: () => {
    const files = ['init.yaml', 'sidecar.yaml'], a = more => pod('appli', BUSY, { init: 'preparer', containers: ['principal'], ...more }), cote = pod('cote', BUSY, { containers: ['principal', 'suivi'] });
    return [{ files }, { files, pods: [a({ status: 'Init' })] }, ...fill(2, { files, pods: [a()] }), ...fill(4, { files, pods: [a(), cote] })];
  },
  31: () => {
    const files = ['sur.yaml'], sur = n => pod(n, BUSY, { secure: true }), rule = [obj('Namespace', 'demo', { enforce: 'restricted' })];
    return [{ files }, ...fill(5, { files, pods: [sur('sur')] }), ...fill(2, { files, objects: rule, pods: [sur('sur')] }), ...fill(2, { files, objects: rule, pods: [sur('sur'), sur('sur2')] })];
  },
  32: () => {
    const files = ['rapide.yaml'], ssd = { labels: ['disktype=ssd'] };
    return [{ files }, ...fill(3, { files, pods: [pod('rapide', NGINX, { status: 'Pending', why: 'selector' })] }), ...fill(4, { files, node: ssd, pods: [pod('rapide')] })];
  },
  33: () => {
    const files = ['dep.yaml'], st = (n, list) => ({ files, objects: [dep('web', n, 'nginx:1.28')], pods: owned(WEB, list, 'nginx:1.28') });
    const noted = l => { const s = st(2, l); s.objects[0].note = 'contact=equipe-infra'; return s; };
    return [st(1, ['web~2']), st(2, ['web~2', 'web~3']), ...fill(3, noted(['web~2', 'web~3'])), ...fill(2, noted(['web~4', 'web~5']))];
  }
};

module.exports = (lessonId, steps) => {
  const list = LESSONS[lessonId.split('-').pop()](steps);
  if (list.length !== steps.length) throw new Error(`${lessonId} : ${list.length} états pour ${steps.length} étapes`);
  return JSON.parse(JSON.stringify(list));
};
