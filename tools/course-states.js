// Réécrit les états de scène d'un module dans courses.json, sans rejouer ses commandes (outil de développement).
// Usage : node tools/course-states.js <module>   (le module doit fournir `states` dans tools/course-src/<module>.js)
const fs = require('fs');
const path = require('path');

const id = process.argv[2], file = path.join(__dirname, '..', 'courses.json');
const spec = require(path.join(__dirname, 'course-src', `${id}.js`)), all = JSON.parse(fs.readFileSync(file, 'utf8')), mod = all.modules.find(m => m.id === id);
if (!spec.states || !mod) { console.error('Module inconnu ou sans états'); process.exit(1); }
mod.scene = spec.module.scene;
delete mod.zones;
mod.lessons.forEach(l => spec.states(l.id, l.steps).forEach((state, i) => { l.steps[i].state = state; }));
fs.writeFileSync(file, JSON.stringify(all, null, 2) + '\n');
console.log(`${id} : états de ${mod.lessons.length} leçons réécrits`);
