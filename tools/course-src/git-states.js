// États de scène du module Git : complète ce que le générateur lit dans le dépôt (fichiers, index, commits, étiquettes,
// distant) avec ce qu'il ne peut pas voir : le côté GitHub, les fichiers de chaque commit, les commits abandonnés, etc.
// Rejouable sans risque : relancer la commande sur des états déjà complétés donne le même résultat.
// Usage : node tools/course-states.js git   (et automatiquement à la fin de course-build-git.js)
//
// Champs ajoutés :
//   gh / up   { name, refs: { branche: commit }, link: 'https' | 'ssh' | absent }   dépôt en ligne « origin » / « upstream »
//   more      [{ id, msg, parents, lane }]   commits qui n'existent qu'en ligne
//   commits[].files, .signed ; del [fichiers dont la suppression est préparée] ; lost [commits sans étiquette]
//   stash [fichiers] ; config [réglages] ; keys { priv, pub, agent, loaded, hub, token } ; hook 'off' | 'on'
//   marks { commit: 'good' | 'bad' } ; pr { n, from, to, state } ; issues [{ n, open }]

const PROJET = 'equipe/projet', ADA = 'ada/projet';
const SHOP = 'app.py index.html';

// Fichiers contenus dans un commit. Sans mention : ceux du dossier quand le commit est courant, sinon ceux de son parent.
const FILES = {
  'git-12': { '7a3d': 'README.md' }, 'git-16': { a1b2: 'app.py', e5f6: 'app.py' }, 'git-25': { c83c: 'app.py' }, 'git-29': { '47a7': 'app.py' }, 'git-36': { '47a7': 'app.py' },
  'git-3': { '47a7': 'app.py' }, 'git-4': { '47a7': 'app.py' },
  'git-23': { a2e6: 'app.py', '5314': 'app.py', d1c1: SHOP, d6ed: SHOP }, 'git-34': { a2e6: 'app.py', '5314': 'app.py', d1c1: SHOP, d6ed: SHOP },
  'git-22': { a2e6: 'app.py', '5314': 'app.py', d1c1: SHOP, d6ed: SHOP, ba31: SHOP }, 'git-21': { a2e6: 'app.py', '5314': 'app.py', d1c1: SHOP, d6ed: SHOP },
  'git-20': { a2e6: 'app.py', '834c': 'app.py config.py' }, 'git-8': { '47a7': 'app.py', '0b4b': 'app.py config.yml', d602: 'app.py' },
  'git-5': { '47a7': 'app.py' }, 'git-6': { '4ca3': 'app.py', b3bd: 'app.py', '028c': 'app.py login.py', '7e33': 'README.md app.py' },
  'git-7': { '47a7': 'app.py', a5e5: 'README.md app.py' }, 'git-15': { '0587': 'app.py', '13cf': 'app.py', '10f7': 'app.py', '4663': 'app.py note.txt' },
  'git-24': { '47a7': 'app.py', e813: 'app.py login.py', '94cc': 'app.py login.py test_login.py', fb06: 'README.md app.py', '81bd': 'README.md app.py login.py' },
  'git-35': { '47a7': 'app.py', '3d07': 'app.py paiement.py', ccb5: 'app.py login.py paiement.py' },
  'git-27': { '1f46': 'app.py test.py', '72a6': 'README.md app.py test.py' }, 'git-28': { e939: 'README.md app.py' }
};
// La page d'accueil existe depuis le troisième commit : le dossier la contient
const WITH_HOME = ['git-23', 'git-34', 'git-22', 'git-21'];

const ID = ['user.name=Ada Lovelace', 'user.email=ada@example.com', 'init.defaultBranch=main'];
const PRM = { id: 'ab42', msg: 'Merge pull request #1 from ada/feature/login', parents: ['07f4', '42dd'], lane: 0 };
const V2 = { id: '13cf', msg: 'Ajoute la v2', parents: ['0587'], lane: 0 };
const first = (id, msg = 'Premier commit') => ({ id, msg, parents: [], lane: 0 });

// n : numéro de l'étape, à partir de 1. Renvoie ce qui s'ajoute à l'état.
const EXTRA = {
  'git-9': n => ({ config: ID.slice(0, Math.max(0, Math.min(3, n - 2))) }),
  'git-32': n => ({ del: n === 2 ? ['secrets.txt'] : n === 6 ? ['main.py'] : undefined }),
  'git-20': n => ({ gh: { name: PROJET, refs: { main: 'a2e6' }, link: 'https' }, lost: n >= 4 ? ['fc2c', '4185'] : n >= 2 ? ['fc2c'] : undefined }),
  'git-34': n => ({ gh: { name: PROJET, refs: n >= 5 ? { main: 'd6ed', 'v1.0': 'd6ed' } : { main: 'd6ed' }, link: 'https' } }),
  'git-8': () => ({ gh: { name: PROJET, refs: { main: '0b4b' }, link: 'https' } }),
  'git-22': n => ({ gh: { name: PROJET, refs: n >= 6 ? { main: 'd6ed' } : { main: 'd6ed', old: 'd6ed' }, link: 'https' } }),
  'git-21': n => ({ gh: { name: PROJET, refs: { main: 'd6ed' }, link: 'https' }, stash: n === 2 || n === 3 ? ['app.py'] : undefined }),
  'git-12': n => ({ gh: n < 2 ? undefined : { name: 'ada/projet', refs: { main: n >= 4 ? 'b1e4' : '7a3d' } }, more: n < 2 ? undefined : [first('7a3d', 'Initial commit'), { id: 'b1e4', msg: 'Update README.md', parents: ['7a3d'], lane: 0 }].slice(0, n >= 4 ? 2 : 1) }),
  'git-7': n => ({ gh: { name: PROJET, refs: n < 3 ? {} : { main: n >= 4 ? 'a5e5' : '081a' }, link: n >= 2 ? 'https' : undefined }, more: n === 4 ? [{ id: 'a5e5', msg: 'Ajoute le README', parents: ['081a'], lane: 0 }] : undefined }),
  'git-13': (n, s) => ({ gh: { name: ADA, refs: n >= 5 ? { main: 'a1b2' } : {}, link: 'https' }, keys: n >= 4 ? { token: true } : undefined, refs: n >= 5 ? { ...s.refs, 'origin/main': 'a1b2' } : s.refs }),
  'git-31': n => ({ gh: { name: ADA, refs: {}, link: n >= 7 ? 'ssh' : 'https' }, keys: n >= 2 ? { priv: true, pub: true, agent: n >= 3, loaded: n >= 4, hub: n >= 5 } : undefined }),
  'git-11': n => ({ gh: { name: PROJET, refs: { main: '0587' }, link: n >= 2 ? 'https' : undefined }, more: n < 2 ? [first('0587')] : undefined }),
  'git-14': n => ({ gh: { name: PROJET, refs: { main: '13cf' }, link: 'https' }, more: n < 3 ? [V2] : undefined }),
  'git-15': n => ({ gh: { name: PROJET, refs: { main: n >= 5 ? '4204' : '10f7' }, link: 'https' }, more: n < 3 ? [{ id: '10f7', msg: 'Change côté équipe', parents: ['13cf'], lane: 1 }] : undefined }),
  'git-18': (n, s) => ({ remote: ['7a3d'], gh: { name: PROJET, refs: { main: '7a3d' }, link: 'https' }, refs: { ...s.refs, 'origin/main': '7a3d' }, issues: n >= 3 ? [{ n: 12, open: n < 4 }] : undefined }),
  'git-17': n => ({ gh: { name: PROJET, refs: n >= 6 ? { main: 'ab42' } : n >= 3 ? { main: '07f4', 'feature/login': '42dd' } : { main: '07f4' }, link: 'https' }, more: n >= 6 ? [PRM] : undefined, pr: n >= 4 ? { n: 1, from: 'feature/login', to: 'main', state: ['open', 'approved', 'merged'][n - 4] } : undefined }),
  'git-33': n => ({ gh: { name: PROJET, refs: { main: 'ab42' }, link: 'https' }, more: n < 3 ? [PRM] : undefined }),
  'git-19': n => ({
    gh: { name: ADA, refs: { main: '189d' }, link: n >= 2 ? 'https' : undefined },
    up: { name: PROJET, refs: { main: n >= 5 ? '8c94' : '189d' }, commits: n >= 5 ? ['189d', '8c94'] : ['189d'], link: n >= 3 ? 'https' : undefined },
    more: n < 2 ? [first('189d')] : undefined
  }),
  'git-24': n => ({ gh: { name: PROJET, refs: { 'feature/login': n >= 4 ? '2d5d' : '94cc' }, link: 'https' }, lost: n >= 4 ? ['e813', '94cc'] : undefined }),
  'git-25': n => ({ lost: n >= 5 ? ['bc76', '7807', '7394'] : undefined }),
  'git-26': n => ({ lost: { 2: ['081a'], 3: ['081a'], 4: ['148f', '081a'], 5: ['148f', '081a'] }[n] }),
  'git-27': n => ({ marks: { 3: { '6648': 'bad', '1f46': 'good' }, 4: { '6648': 'bad', '1f46': 'good' }, 5: { '6648': 'bad', '1f46': 'good', ca2a: 'good' }, 6: { '6648': 'bad', '1f46': 'good', ca2a: 'good', '1c23': 'bad' } }[n] }),
  'git-29': n => ({ hook: n >= 3 ? 'on' : 'off' }),
  'git-36': n => ({ config: [...ID, 'gpg.format=ssh', 'user.signingkey=~/.ssh/id_ecdsa.pub'].slice(0, Math.min(5, n + 2)), keys: { priv: true, pub: true, hub: n >= 6 }, gh: n >= 6 ? { name: '', refs: {} } : undefined }),
  'git-30': n => ({ config: [...ID, 'core.editor=code --wait', 'core.autocrlf=input'].slice(0, Math.min(5, n + 2)) })
};

module.exports = (lessonId, steps) => {
  const files = {};
  Object.entries(FILES[lessonId] || {}).forEach(([id, list]) => { files[id] = list.split(' '); });
  // Le commit courant contient les fichiers suivis du dossier
  steps.forEach(({ state: s }) => {
    const at = s.head ? s.refs[s.head] : s.refs.HEAD || s.at;
    if (at && !files[at] && !s.work.some(w => w.s === 'conflict') && !s.index.length) files[at] = s.work.filter(w => w.s === 'ok' || w.s === 'mod').map(w => w.name);
  });
  return steps.map(({ state: old }, i) => {
    const s = JSON.parse(JSON.stringify(old)), n = i + 1;
    if (WITH_HOME.includes(lessonId) && !s.work.some(w => w.name === 'index.html')) s.work.push({ name: 'index.html', s: 'ok' });
    if (s.refs.v1) { s.refs['v1.0'] = s.refs.v1; delete s.refs.v1; }
    if (s.refs.HEAD) { s.at = s.refs.HEAD; delete s.refs.HEAD; } // HEAD détaché : ce n'est pas une branche
    const extra = EXTRA[lessonId] ? EXTRA[lessonId](n, s) : {};
    Object.entries(extra).forEach(([k, v]) => { if (v === undefined) delete s[k]; else s[k] = v; });
    [...s.commits, ...(s.more || [])].forEach(c => {
      c.lane = c.lane || 0;
      c.files = files[c.id] || (files[c.id] = files[(c.parents || [])[0]] || []);
      if (lessonId === 'git-36' && c.parents.length) c.signed = true;
    });
    return s;
  });
};
