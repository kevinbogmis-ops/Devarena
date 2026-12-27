// États de scène du module Linux. On décrit la machine au début de chaque leçon ; la suite est calculée
// en jouant les commandes avec le petit shell de la page (public/js/scene-linux-sim.js).
// Usage : node tools/course-states.js linux
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const box = vm.createContext({ TextEncoder });
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../public/js/scene-linux-sim.js'), 'utf8'), box);
const Sim = vm.runInContext('LinuxSim', box);

const H = '/home/student';
const dir = (p, more) => ({ p, d: 1, ...more }), file = (p, t, more) => ({ p, t, ...more }), root = { o: 'root' };
const text = (...l) => l.join('\n') + '\n';
const PASSWD = text('root:x:0:0:root:/root:/bin/bash', 'daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin', 'bin:x:2:2:bin:/bin:/usr/sbin/nologin', 'sys:x:3:3:sys:/dev:/usr/sbin/nologin', 'student:x:1000:1000::/home/student:/bin/bash');
const bash = { pid: 1, cmd: 'bash' };
const bin = (...names) => [dir('/usr/bin', root), ...names.map(n => ({ p: '/usr/bin/' + n, z: 100000, m: '755', o: 'root' }))];

// La machine au début de la leçon
const START = {
  1: { fs: [dir(H)] },
  2: { when: 'Dec 11 16:39', fs: [dir(H), dir(H + '/documents'), file(H + '/documents/cv.pdf', ''), dir(H + '/projets'), dir(H + '/projets/api'), dir(H + '/projets/site'), file(H + '/projets/notes.txt', '')] },
  3: { fs: [dir('/', { ...root, more: 1 }), dir('/etc', root), file('/etc/os-release', text('PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"', '...', 'HOME_URL="https://www.debian.org/"', 'SUPPORT_URL="https://www.debian.org/support"', 'BUG_REPORT_URL="https://bugs.debian.org/"'), root), dir('/home', root), dir(H), dir('/tmp', { ...root, m: '1777' }), dir('/usr', root), ...bin('ls'), dir('/var', { ...root, more: 1 }), dir('/var/log', root)] },
  4: { fs: [dir(H)] },
  5: { cwd: H + '/work', fs: [dir(H), dir(H + '/work'), file(H + '/work/a.txt', 'rapport\n'), file(H + '/work/b.txt', 'notes\n')] },
  6: { fs: [dir('/usr/local/bin', root), ...bin('grep', 'ls', 'man'), dir(H)] },
  7: { fs: [dir(H), file(H + '/journal.log', text(...Array.from({ length: 40 }, (_, i) => 'ligne ' + (i + 1))))] },
  8: { fs: [dir(H), file(H + '/app.log', text('INFO demarrage', 'ERROR disque plein', 'INFO connexion alice', 'WARN lenteur', 'error reseau coupe', 'INFO connexion bob'))] },
  9: { fs: [dir(H), dir(H + '/projet'), dir(H + '/projet/docs'), file(H + '/projet/docs/guide.md', 'x\n'), { p: H + '/projet/docs/image.bin', z: 5000 }, dir(H + '/projet/src'), file(H + '/projet/src/util.py', 'x\n'), file(H + '/projet/src/main.py', 'x\n')] },
  10: { fs: [dir(H), file(H + '/visites.txt', text('bob', 'alice', 'charlie', 'alice', 'bob', 'alice'))] },
  11: { fs: [dir(H), file(H + '/gens.csv', text('alice;paris;31', 'bob;lyon;25', 'charlie;paris;42', 'diane;nice;25'))] },
  12: { cwd: H + '/droits', fs: [dir(H), dir(H + '/droits'), file(H + '/droits/script.sh', 'echo salut\n'), file(H + '/droits/prive.txt', 'secret\n', { m: '600' })] },
  13: { cwd: H + '/octal', fs: [dir(H), dir(H + '/octal'), file(H + '/octal/a.txt', ''), file(H + '/octal/b.txt', ''), file(H + '/octal/c.sh', '')] },
  14: { cwd: H + '/partage', fs: [dir(H), dir(H + '/partage'), file(H + '/partage/rapport.txt', 'data\n')] },
  15: { fs: [dir('/etc', root), file('/etc/shadow', text('root:***:20780:0:99999:7:::', 'daemon:***:20780:0:99999:7:::', 'bin:***:20780:0:99999:7:::', 'student:***:20780:0:99999:7:::'), { ...root, g: 'shadow', m: '640' }), dir(H)] },
  16: { users: [{ n: 'root', id: 0 }, { n: 'student', id: 1000 }], groups: {}, gids: {}, fs: [dir('/etc', root), file('/etc/passwd', PASSWD, root), dir('/home', root), dir(H)] },
  17: { fs: [dir(H)], procs: [bash, { pid: 7, cmd: 'sleep 300' }, { pid: 8, cmd: 'sleep 301' }] },
  18: { fs: [dir(H)], procs: [bash] },
  19: { fs: [dir('/usr/local/bin', root), ...bin('ls', 'env'), dir(H), dir(H + '/bin')] },
  20: { fs: [dir(H), dir('/tmp', { ...root, m: '1777' })], cron: [], procs: [bash, { pid: 12, cmd: 'cron' }] },
  21: { host: 'serveur', fs: [dir(H)], svc: 0, boot: 0, procs: [{ pid: 1, cmd: 'systemd' }] },
  22: { fs: [dir(H)], net: 1 },
  23: { fs: [dir(H), dir(H + '/gros'), { p: H + '/gros/a.bin', z: 3000000 }, { p: H + '/gros/b.bin', z: 1000000 }] },
  24: { fs: [dir(H), dir(H + '/site'), file(H + '/site/index.html', '<h1>Accueil</h1>\n'), dir(H + '/site/css'), file(H + '/site/css/app.css', 'body{}\n')] },
  25: { fs: [dir(H), dir('/tmp', { ...root, m: '1777' })] },
  26: { fs: [dir('/usr/games', root), dir(H)], pkgs: [], lists: 0 },
  27: { fs: [dir(H), file(H + '/serveur.conf', text('port=8080', 'mode=test', 'debug=true', 'langue=fr'))] },
  28: { fs: [dir('/etc', root), file('/etc/passwd', PASSWD, root), dir(H), file(H + '/equipe.txt', text('alice 32 paris', 'bob 27 lyon', 'claire 41 paris', 'david 19 nantes'))] },
  29: { fs: [dir(H), ...['a.txt', 'b.txt', 'c.txt', 'notes.md', 'journal.log'].map(n => file(H + '/' + n, ''))] },
  30: { fs: [dir(H), file(H + '/original.txt', 'contenu\n', { i: 248842 })] },
  31: { cwd: H + '/zone', fs: [dir(H), dir(H + '/zone'), ...['a.tmp', 'b.tmp', 'c.tmp', 'garde.txt'].map(n => file(H + '/zone/' + n, ''))] },
  32: { fs: [dir(H)] },
  33: { fs: [dir(H)] },
  34: {
    when: 'Dec 27 02:43', users: [{ n: 'root', id: 0 }, { n: 'student', id: 1000 }, { n: 'bob', id: 1001 }],
    fs: [dir('/etc', root), { p: '/etc/shadow', o: 'root', g: 'shadow', m: '640', z: 528 }, dir('/usr/bin', root), ...['passwd', 'chfn', 'gpasswd', 'umount', 'chsh', 'newgrp', 'su', 'mount', 'sudo'].map(n => ({ p: '/usr/bin/' + n, o: 'root', m: '4755', z: 68248, dt: 'Dec 14  2025' })), dir('/tmp', { ...root, m: '1777', n: 1 }), file('/tmp/notes-bob.txt', '', { o: 'bob' }), dir(H), dir(H + '/partage'), dir(H + '/equipe')]
  },
  35: {
    limit: 1024, procs: [bash],
    fs: [dir('/proc', root), dir('/proc/self', root), file('/proc/self/limits', text('Limit                     Soft Limit           Hard Limit           Units', 'Max open files            1024                 1048576              files'), { ...root, z: 0 }), file('/proc/meminfo', text('MemTotal:       16257080 kB', 'MemFree:        13688880 kB', 'MemAvailable:   15063776 kB'), { ...root, z: 0 }), dir('/proc/1'), file('/proc/1/status', text('Name:\tbash', 'State:\tS (sleeping)', 'Pid:\t1', 'VmRSS:\t    3312 kB'), { z: 0 }), dir('/proc/1/fd'), ...['0', '1', '2', '10', '11'].map(n => ({ p: '/proc/1/fd/' + n, z: 0 })), dir(H)]
  }
};
// Deux fichiers longs, repris de la préparation de la leçon
const setup = n => { const m = /'([\s\S]*?)' >|<<'EOF'\n([\s\S]*?)\nEOF/.exec(require('./linux-c.js').find(l => l.setup && l.setup.includes(n)).setup); return m[2] ? m[2] + '\n' : m[1].replace(/\\n/g, '\n').replace(/%%/g, '%'); };

module.exports = (id, steps) => {
  const n = Number(id.split('-')[1]), start = { user: 'student', host: 'poste', cwd: H, when: 'Dec 11 16:40', fs: [], ...Sim.copy(START[n]) };
  if (n === 32) start.fs.push(file(H + '/sauvegarde.sh', setup('sauvegarde.sh')));
  if (n === 33) start.fs.push(file(H + '/access.log', setup('access.log')));
  let s = start;
  return steps.map((st, i) => {
    if (st.cmd) s = Sim.run(st.cmd, s, { real: st.out || [] }).state;
    const out = JSON.parse(JSON.stringify(s));
    if (!i && st.cmd && JSON.stringify(s) !== JSON.stringify(start)) out.was = start;
    return out;
  });
};
module.exports.Sim = Sim;
