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

// Contrôle d'une leçon : liste d'erreurs lisibles (vide si tout va bien). Partagé par l'éditeur et les tests.
function lessonErrors(l, m, labIds) {
  const errors = [];
  const text = v => typeof v === 'string' && v.trim() !== '';
  if (!l || typeof l !== 'object') return ['leçon vide.'];
  if (!text(l.title) || !text(l.goal) || !Array.isArray(l.steps) || l.steps.length === 0) errors.push('titre, objectif et au moins une étape sont requis.');
  if (!Number.isInteger(l.minutes) || l.minutes < 1 || l.minutes > 5) errors.push('durée entre 1 et 5 minutes.');
  (Array.isArray(l.steps) ? l.steps : []).forEach((st, i) => {
    const at = `étape ${i + 1}`;
    if (!st || !text(st.say)) return errors.push(`${at} : texte manquant.`);
    const s = st.state;
    const scene = s && typeof s === 'object' && (m.scene === 'zones'
      ? s.zones && typeof s.zones === 'object' && Object.keys(s.zones).every(z => (m.zones || []).some(d => d.id === z))
      : m.scene === 'k8s' ? !s.zones && ['pods', 'objects', 'files', 'spaces', 'addons'].every(k => s[k] === undefined || Array.isArray(s[k]))
      : m.scene === 'linux' ? !s.zones && typeof s.cwd === 'string' && Array.isArray(s.fs) && s.fs.every(f => f && typeof f.p === 'string')
      : m.scene === 'net' ? !s.zones && typeof s.topo === 'string' && Array.isArray(s.hosts) && s.hosts.every(h => h && typeof h.id === 'string' && Array.isArray(h.ifs))
      : m.scene === 'tf' ? !s.zones && ['files', 'real', 'tf', 'got'].every(k => s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) && !!s.tf[s.ws]
      : m.scene === 'ans' ? !s.zones && ['files', 'm', 'vault', 'coll'].every(k => s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) && !!s.m.localhost
      : m.scene === 'aws' ? !s.zones && ['files', 'vars', 'r'].every(k => s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) && typeof s.t === 'number'
      : m.scene === 'cisco' ? !s.zones && !!s.devs && !!s.con && !!s.devs[s.con.d] && typeof s.con.m === 'string' && Array.isArray(s.wires) && s.wires.every(w => s.devs[w[0]] && s.devs[w[2]])
      : m.scene === 'supa' ? !s.zones && ['files', 'vars', 'db', 'svc'].every(k => s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) && ['t', 'v', 'f', 'y', 'p'].every(k => s.db[k] && typeof s.db[k] === 'object')
      : m.scene === 'mon' ? !s.zones && ['files', 'vars', 'am'].every(k => s[k] && typeof s[k] === 'object' && !Array.isArray(s[k])) && Array.isArray(s.log) && typeof s.at === 'number'
      : m.scene === 'docker' ? Array.isArray(s.images) && Array.isArray(s.containers) : Array.isArray(s.work) && Array.isArray(s.commits));
    if (!scene) errors.push(`${at} : scène invalide.`);
    if (st.out !== undefined && (!Array.isArray(st.out) || st.out.some(x => typeof x !== 'string'))) errors.push(`${at} : la sortie doit être une liste de lignes.`);
    if (st.alt !== undefined && (!Array.isArray(st.alt) || st.alt.some(x => !text(x)))) errors.push(`${at} : variantes invalides.`);
    if ((st.match || st.alt) && !text(st.cmd)) errors.push(`${at} : variantes sans commande.`);
    if (st.match) {
      try {
        if (!st.match.startsWith('^') || !st.match.endsWith('$')) errors.push(`${at} : motif non ancré (^ au début, $ à la fin).`);
        else if (!new RegExp(st.match).test(st.cmd)) errors.push(`${at} : le motif refuse la commande attendue.`);
      } catch (e) { errors.push(`${at} : motif invalide.`); }
    }
  });
  if (!Array.isArray(l.recap) || !l.recap.length || l.recap.some(r => !text(r))) errors.push('« à retenir » vide.');
  if (!Array.isArray(l.quiz) || !l.quiz.length) errors.push('quiz vide.');
  (Array.isArray(l.quiz) ? l.quiz : []).forEach((q, i) => {
    if (!q || !text(q.q) || !Array.isArray(q.options) || q.options.length !== 4 || q.options.some(o => !text(o)) || !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3 || !text(q.why)) errors.push(`question ${i + 1} du quiz : énoncé, 4 réponses et explication requis.`);
  });
  (l.labs || []).forEach(id => { if (!labIds.has(id)) errors.push(`le lab ${id} n'existe pas.`); });
  return errors;
}

// Remplace une leçon dans courses.json. Écriture directe : le fichier est monté tel quel dans le conteneur.
function saveLesson(moduleId, lesson) {
  const courses = JSON.parse(fs.readFileSync(COURSES_FILE, 'utf8'));
  const { lessons } = courses.modules.find(m => m.id === moduleId);
  lessons[lessons.findIndex(l => l.id === lesson.id)] = lesson;
  fs.writeFileSync(COURSES_FILE, JSON.stringify(courses, null, 2) + '\n', 'utf8');
}

module.exports = { COURSES_FILE, loadCourses, lessonFor, lessonErrors, saveLesson };
