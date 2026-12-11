'use strict';
// Contrôle des programmes de cours (curriculum/*.json) contre courses.json,
// questions.json et commands.json. Outil de développement : n'est pas chargé par
// le serveur (donc absent du Dockerfile). Usage : `node curriculum-check.js`
// affiche la matrice de couverture ; test_validation.js appelle checkCurricula().

const fs = require('fs');
const path = require('path');

const LEVELS = ['Débutant', 'Intermédiaire', 'Avancé', 'Expert'];
const STATUSES = ['covered', 'planned', 'backlog', 'out_of_scope'];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function checkCurricula(root) {
  const errors = [];
  const warnings = [];
  const reports = [];
  const dir = path.join(root, 'curriculum');
  if (!fs.existsSync(dir)) return { errors, warnings, reports };

  const courses = readJson(path.join(root, 'courses.json'));
  const questions = readJson(path.join(root, 'questions.json'));
  const labs = readJson(path.join(root, 'commands.json'));
  const questionById = new Map(questions.map(q => [q.id, q]));
  const labIds = new Set(labs.map(l => l.id));

  fs.readdirSync(dir).filter(f => f.endsWith('.json')).forEach(file => {
    const ref = `curriculum/${file}`;
    let cur;
    try { cur = readJson(path.join(dir, file)); } catch (e) { errors.push(`${ref} : JSON invalide (${e.message}).`); return; }

    for (const k of ['techno', 'title', 'module', 'category', 'checked']) {
      if (!cur[k] || typeof cur[k] !== 'string') errors.push(`${ref} : champ '${k}' manquant.`);
    }
    let mod = (courses.modules || []).find(m => m.id === cur.module);
    if (!mod && cur.module_pending) { mod = { lessons: [] }; }
    if (!mod) { errors.push(`${ref} : le module '${cur.module}' n'existe pas dans courses.json.`); return; }
    const lessons = new Map(mod.lessons.map(l => [l.id, l]));

    // Sources : URL https, indicateur de lecture.
    const sources = cur.sources || {};
    Object.entries(sources).forEach(([id, s]) => {
      if (!s.title || !/^https:\/\//.test(s.url || '')) errors.push(`${ref} : source ${id} invalide (titre ou URL https).`);
      if (typeof s.read !== 'boolean') errors.push(`${ref} : source ${id} : 'read' doit être un booléen.`);
    });

    const ids = new Set();
    const coveredLessons = new Set();
    const planned = new Map(); // id de leçon prévue -> sujets
    const count = { covered: 0, planned: 0, backlog: 0, out_of_scope: 0 };
    const byLevel = {};

    (cur.topics || []).forEach(t => {
      const tref = `${ref} sujet '${t.id}'`;
      if (!t.id || ids.has(t.id)) errors.push(`${tref} : id manquant ou en double.`);
      ids.add(t.id);
      if (!t.title) errors.push(`${tref} : titre manquant.`);
      if (!LEVELS.includes(t.level)) errors.push(`${tref} : niveau invalide (${t.level}).`);
      if (!STATUSES.includes(t.status)) { errors.push(`${tref} : statut invalide (${t.status}).`); return; }
      if (!Array.isArray(t.commands) || !Array.isArray(t.pitfalls) || !Array.isArray(t.refs)) {
        errors.push(`${tref} : 'commands', 'pitfalls' et 'refs' doivent être des tableaux.`); return;
      }
      count[t.status]++;
      byLevel[t.level] = byLevel[t.level] || { covered: 0, planned: 0, backlog: 0, out_of_scope: 0 };
      byLevel[t.level][t.status]++;

      t.refs.forEach(r => { if (!sources[r]) errors.push(`${tref} : source inconnue '${r}'.`); });
      if (t.status !== 'out_of_scope' && t.refs.length === 0) errors.push(`${tref} : aucune source de la doc officielle.`);

      (t.labs || []).forEach(id => { if (!labIds.has(id)) errors.push(`${tref} : le lab ${id} n'existe pas.`); });
      (t.questions || []).forEach(id => {
        const q = questionById.get(id);
        if (!q) errors.push(`${tref} : la question ${id} n'existe pas.`);
        else if (q.category !== cur.category) errors.push(`${tref} : la question ${id} est de la catégorie ${q.category}, pas ${cur.category}.`);
      });

      if (t.status === 'out_of_scope' || t.status === 'backlog') {
        if (!t.reason) errors.push(`${tref} : 'reason' obligatoire pour le statut ${t.status}.`);
        if (t.lesson) errors.push(`${tref} : un sujet ${t.status} ne peut pas avoir de leçon.`);
        return;
      }

      if (!t.lesson || !new RegExp(`^${cur.module}-\\d+$`).test(t.lesson)) {
        errors.push(`${tref} : 'lesson' doit être de la forme ${cur.module}-N.`); return;
      }
      const lesson = lessons.get(t.lesson);

      if (t.status === 'covered') {
        if (!lesson) { errors.push(`${tref} : couvert par ${t.lesson}, qui n'existe pas.`); return; }
        coveredLessons.add(t.lesson);
        const cmds = (lesson.steps || []).map(s => s.cmd).filter(Boolean);
        t.commands.forEach(c => {
          if (!cmds.some(sc => sc === c || sc.startsWith(c + ' ') || sc.startsWith(c))) {
            errors.push(`${tref} : la commande « ${c} » n'apparaît dans aucune étape de ${t.lesson}.`);
          }
        });
        if (t.refs.some(r => sources[r] && !sources[r].read)) warnings.push(`${tref} : leçon écrite avant lecture de la source (${t.refs.filter(r => !sources[r].read).join(', ')}), à relire.`);
      } else { // planned
        if (lesson && !t.todo) errors.push(`${tref} : ${t.lesson} existe déjà, indiquer dans 'todo' ce qu'il faut y ajouter.`);
        if (!lesson) {
          if (!planned.has(t.lesson)) planned.set(t.lesson, []);
          planned.get(t.lesson).push(t.id);
        }
      }
    });

    // Toute leçon existante doit être rattachée à au moins un sujet couvert.
    mod.lessons.forEach(l => {
      if (!coveredLessons.has(l.id)) errors.push(`${ref} : la leçon ${l.id} n'est rattachée à aucun sujet du programme.`);
    });

    // Sujets planifiés : à lire avant rédaction.
    const toRead = new Set();
    (cur.topics || []).filter(t => t.status === 'planned' || t.status === 'backlog').forEach(t => (t.refs || []).forEach(r => { if (sources[r] && !sources[r].read) toRead.add(r); }));

    reports.push({ techno: cur.techno, title: cur.title, count, byLevel, planned: [...planned.entries()], toRead: [...toRead], file: ref });
  });

  return { errors, warnings, reports };
}

module.exports = { checkCurricula };

if (require.main === module) {
  const { errors, warnings, reports } = checkCurricula(__dirname);
  reports.forEach(r => {
    console.log(`\n${r.title} (${r.file})`);
    console.log(`  sujets : ${r.count.covered} couverts, ${r.count.planned} planifiés, ${r.count.backlog} à étudier, ${r.count.out_of_scope} hors périmètre`);
    LEVELS.forEach(l => {
      const c = r.byLevel[l];
      if (c) console.log(`  ${l.padEnd(14)} couverts ${c.covered} · planifiés ${c.planned} · à étudier ${c.backlog} · hors périmètre ${c.out_of_scope}`);
    });
    console.log('  leçons à écrire :');
    r.planned.sort((a, b) => parseInt(a[0].split("-")[1], 10) - parseInt(b[0].split("-")[1], 10)).forEach(([id, topics]) => console.log(`    ${id} : ${topics.join(', ')}`));
    console.log(`  pages à lire avant rédaction : ${r.toRead.length}`);
  });
  warnings.forEach(w => console.log('AVERTISSEMENT ' + w));
  errors.forEach(e => console.log('ERREUR ' + e));
  process.exit(errors.length ? 1 : 0);
}
