// Affiche commandes et sorties d'un module pour relecture : node tools/course-dump.js <module> [from] [to]
const c = require('../courses.json');
const m = c.modules.find(x => x.id === process.argv[2]);
const from = Number(process.argv[3] || 1), to = Number(process.argv[4] || 999);
m.lessons.slice(from - 1, to).forEach((l, i) => {
  console.log(`\n## ${from + i} ${l.title}`);
  l.steps.forEach(s => { if (s.cmd) console.log(`$ ${s.cmd}\n${(s.out || []).map(x => '  ' + x).join('\n')}`); });
});
