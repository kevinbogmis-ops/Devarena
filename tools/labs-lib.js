// Ajout idempotent de labs « tape la commande » : utilisé par tools/labs-add5.js et suivants.
// Ligne : [catégorie, niveau, leçon, mission, solution, motifs, indice, explication, options { context, accepted, ignoreCase, refuse }]
const fs = require('fs');
const path = require('path');
const { compileLab, isAccepted } = require('../command-labs');
const labsFile = path.join(__dirname, '..', 'commands.json');
const coursesFile = path.join(__dirname, '..', 'courses.json');

exports.addLabs = rows => {
  const labs = JSON.parse(fs.readFileSync(labsFile, 'utf8'));
  const courses = JSON.parse(fs.readFileSync(coursesFile, 'utf8'));
  let created = 0;
  for (const [category, difficulty, lesson, mission, solution, patterns, hint, explanation, opt = {}] of rows) {
    let lab = labs.find(l => l.category === category && l.solution === solution);
    if (!lab) {
      lab = { id: Math.max(...labs.map(l => l.id)) + 1, category, difficulty, mission };
      if (opt.context) lab.context = opt.context;
      lab.solution = solution;
      if (opt.accepted) lab.accepted = opt.accepted;
      if (patterns.length) lab.patterns = patterns;
      if (opt.ignoreCase) lab.ignoreCase = true;
      Object.assign(lab, { hint, explanation });
      const c = compileLab(lab);
      if (!isAccepted(c, solution)) throw new Error('solution refusée par ses propres motifs : ' + solution);
      // La solution doit aussi passer par les motifs seuls, et les mauvaises réponses citées être refusées
      (opt.refuse || []).forEach(bad => { if (isAccepted(c, bad)) throw new Error(`« ${bad} » ne devrait pas être accepté (${solution})`); });
      labs.push(lab);
      created++;
    }
    const target = courses.modules.flatMap(m => m.lessons).find(l => l.id === lesson);
    if (!target) throw new Error('leçon introuvable : ' + lesson);
    target.labs = [...new Set([...(target.labs || []), lab.id])];
  }
  fs.writeFileSync(labsFile, JSON.stringify(labs, null, 2) + '\n');
  fs.writeFileSync(coursesFile, JSON.stringify(courses, null, 2) + '\n');
  console.log(`${created} lab(s) ajouté(s), ${labs.length} au total`);
};
