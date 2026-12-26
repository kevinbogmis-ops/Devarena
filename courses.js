// Cours (courses.json) : lecture, catalogue allégé et correspondance question ou lab → leçon.
// Le fichier est gardé en mémoire et relu dès qu'il change sur le disque : pas de redémarrage après une modification.
const fs = require('fs');
const path = require('path');

const COURSES_FILE = process.env.COURSES_FILE || path.join(__dirname, 'courses.json');

let cache = { stamp: null };

function loadCourses() {
  const { mtimeMs, size } = fs.statSync(COURSES_FILE);
  const stamp = `${mtimeMs}-${size}`;
  if (cache.stamp !== stamp) {
    const { modules, ...rest } = JSON.parse(fs.readFileSync(COURSES_FILE, 'utf8'));
    // Catalogue : modules et leçons, sans le contenu des leçons
    const catalog = {
      ...rest,
      modules: modules.map(m => ({
        ...m,
        lessons: m.lessons.map(({ id, title, goal, minutes, labs }) => ({ id, title, goal, minutes, labs }))
      }))
    };
    const lessons = new Map(), lessonOfLab = new Map();
    modules.forEach(m => m.lessons.forEach(l => {
      lessons.set(l.id, l);
      (l.labs || []).forEach(id => { if (!lessonOfLab.has(id)) lessonOfLab.set(id, l); });
    }));
    cache = { stamp, catalog, modules: new Map(modules.map(m => [m.id, m])), lessons, lessonOfLab };
  }
  return cache;
}

// Où réviser ce sujet ? La leçon choisie pour la question (champ `lesson`), celle qui contient le lab,
// sinon le module de la catégorie. Renvoie { id, title, link } ou null : jamais d'erreur en pleine partie.
function lessonFor({ lesson, labId, category }) {
  try {
    const { lessons, lessonOfLab, modules } = loadCourses();
    const found = lessons.get(lesson) || lessonOfLab.get(labId);
    if (found) return { id: found.id, title: found.title, link: found.id };
    const mod = [...modules.values()].find(m => m.category === category);
    return mod ? { id: null, title: mod.title, link: `m/${mod.id}` } : null;
  } catch (err) {
    console.error('[Courses] Leçon introuvable :', err.message);
    return null;
  }
}

module.exports = { COURSES_FILE, loadCourses, lessonFor };
