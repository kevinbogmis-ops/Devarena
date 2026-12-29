const { lessonErrors } = require('./courses');
const fs = require('fs');
const path = require('path');

console.log('=== [DEVARENA AUDIT & VALIDATION PRE-DEPLOY] ===\n');

let errors = [];
let warnings = [];

// 1. Validation de questions.json
console.log('1. Vérification de questions.json...');
try {
  const questionsRaw = fs.readFileSync(path.join(__dirname, 'questions.json'), 'utf8');
  const questions = JSON.parse(questionsRaw);

  if (!Array.isArray(questions)) {
    errors.push('questions.json ne contient pas un tableau JSON valide.');
  } else {
    console.log(`   ✓ Nombre total de questions : ${questions.length}`);
    if (questions.length < 30) {
      warnings.push(`Banque de questions réduite : ${questions.length} questions (minimum conseillé : 30)`);
    }

    // Vérification de l'équilibre des positions de bonne réponse (anti "toujours A")
    const answerDist = [0, 0, 0, 0];
    questions.forEach(q => {
      if (typeof q.correctIndex === 'number') answerDist[q.correctIndex]++;
    });
    const maxShare = Math.max(...answerDist) / questions.length;
    console.log(`   ✓ Répartition des bonnes réponses A/B/C/D : ${answerDist.join(' / ')}`);
    if (maxShare > 0.5) {
      warnings.push(`Déséquilibre des bonnes réponses : une position concentre ${Math.round(maxShare * 100)}% des réponses.`);
    }

    // Vérification des niveaux de difficulté autorisés
    const validLevels = ['Débutant', 'Intermédiaire', 'Avancé', 'Expert'];
    questions.forEach((q, idx) => {
      if (q.difficulty && !validLevels.includes(q.difficulty)) {
        warnings.push(`Question #${idx + 1} : difficulté "${q.difficulty}" hors échelle (${validLevels.join(', ')}).`);
      }
    });

    const categories = {};
    questions.forEach((q, idx) => {
      const qNum = idx + 1;
      if (!q.question || typeof q.question !== 'string') {
        errors.push(`Question #${qNum} : 'question' manquante ou invalide.`);
      }
      if (!Array.isArray(q.options) || q.options.length !== 4) {
        errors.push(`Question #${qNum} : 'options' doit comporter exactement 4 éléments (actuel: ${q.options?.length}).`);
      }
      if (typeof q.correctIndex !== 'number' || q.correctIndex < 0 || q.correctIndex > 3) {
        errors.push(`Question #${qNum} : 'correctIndex' (${q.correctIndex}) invalide (doit être entre 0 et 3).`);
      }
      if (typeof q.timeLimit !== 'number' || q.timeLimit <= 0) {
        errors.push(`Question #${qNum} : 'timeLimit' (${q.timeLimit}) invalide.`);
      }
      // Temps de réponse imposé par le niveau (même règle que l'éditeur admin)
      const expectedTime = { 'Débutant': 20, 'Intermédiaire': 25, 'Avancé': 30, 'Expert': 35 }[q.difficulty];
      if (expectedTime && q.timeLimit !== expectedTime) {
        errors.push(`Question #${q.id ?? qNum} : timeLimit ${q.timeLimit}s au lieu de ${expectedTime}s pour le niveau ${q.difficulty}.`);
      }
      if (!q.category) {
        warnings.push(`Question #${qNum} : 'category' absente.`);
      } else {
        categories[q.category] = (categories[q.category] || 0) + 1;
      }
    });

    console.log('   ✓ Répartition par catégorie :', categories);
  }
} catch (e) {
  errors.push(`Erreur de lecture/parsing de questions.json : ${e.message}`);
}

// 1bis. Validation de commands.json (labs « tape la commande »)
console.log('\n1bis. Vérification de commands.json...');
try {
  const labs = JSON.parse(fs.readFileSync(path.join(__dirname, 'commands.json'), 'utf8'));
  const css = fs.readFileSync(path.join(__dirname, 'public/css/style.css'), 'utf8');
  const validLevels = ['Débutant', 'Intermédiaire', 'Avancé', 'Expert'];
  const seenIds = new Set();
  const labCategories = {};

  if (!Array.isArray(labs)) {
    errors.push('commands.json ne contient pas un tableau JSON valide.');
  } else {
    labs.forEach((lab, idx) => {
      const ref = `Lab #${lab.id ?? idx + 1}`;
      if (!Number.isInteger(lab.id)) errors.push(`${ref} : 'id' entier manquant.`);
      if (seenIds.has(lab.id)) errors.push(`${ref} : 'id' en double.`);
      seenIds.add(lab.id);
      ['category', 'mission', 'solution', 'hint', 'explanation'].forEach(field => {
        if (typeof lab[field] !== 'string' || !lab[field].trim()) {
          errors.push(`${ref} : '${field}' manquant ou vide.`);
        }
      });
      if (!validLevels.includes(lab.difficulty)) {
        errors.push(`${ref} : difficulté "${lab.difficulty}" hors échelle (${validLevels.join(', ')}).`);
      }
      if (lab.ignoreCase !== undefined && typeof lab.ignoreCase !== 'boolean') {
        errors.push(`${ref} : 'ignoreCase' doit être un booléen.`);
      }
      if (lab.accepted !== undefined && (!Array.isArray(lab.accepted) || lab.accepted.some(a => typeof a !== 'string' || !a.trim()))) {
        errors.push(`${ref} : 'accepted' doit être un tableau de commandes non vides.`);
      }
      (lab.patterns || []).forEach(p => {
        if (typeof p !== 'string' || !p.startsWith('^') || !p.endsWith('$')) {
          errors.push(`${ref} : motif non ancré (doit commencer par ^ et finir par $) : ${p}`);
        }
        try { new RegExp(p); } catch (e) { errors.push(`${ref} : motif invalide (${e.message}).`); }
      });
      if (lab.category && !css.includes(`.badge-${lab.category.toLowerCase()}`)) {
        warnings.push(`${ref} : pas de style .badge-${lab.category.toLowerCase()} dans style.css.`);
      }
      labCategories[lab.category] = (labCategories[lab.category] || 0) + 1;
    });
    console.log(`   ✓ ${labs.length} labs de commandes :`, labCategories);
  }
} catch (e) {
  errors.push(`Erreur de lecture/parsing de commands.json : ${e.message}`);
}

// 1ter. Validation de courses.json (cours illustrés)
console.log('\n1ter. Vérification de courses.json...');
try {
  const courses = JSON.parse(fs.readFileSync(path.join(__dirname, 'courses.json'), 'utf8'));
  // Champ `lesson` d'une question : une leçon qui existe (lien « Revoir la leçon » après une erreur)
  const knownLessons = new Set((courses.modules || []).flatMap(m => (m.lessons || []).map(l => l.id)));
  JSON.parse(fs.readFileSync(path.join(__dirname, 'questions.json'), 'utf8')).forEach(q => {
    if (q.lesson !== undefined && !knownLessons.has(q.lesson)) errors.push(`Question #${q.id} : leçon « ${q.lesson} » introuvable dans courses.json.`);
  });
  const labIds = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'commands.json'), 'utf8')).map(l => l.id));
  const lessonIds = new Set();
  let nLessons = 0;
  // Sections d'un module : elles doivent reprendre, dans l'ordre, toutes les leçons du module
  (courses.modules || []).filter(m => m.sections).forEach(m => {
    const flat = m.sections.flatMap(s => { if (!s.title || !Array.isArray(s.lessons) || !s.lessons.length) errors.push('courses.json : section invalide dans ' + m.id + '.'); return s.lessons || []; });
    if (JSON.stringify(flat) !== JSON.stringify((m.lessons || []).map(l => l.id))) errors.push('courses.json : les sections de ' + m.id + ' ne reprennent pas toutes les leçons, dans l\'ordre.');
  });
  (courses.modules || []).forEach(m => {
    if (!m.id || !m.title || !Array.isArray(m.lessons) || m.lessons.length === 0) errors.push(`courses.json : module invalide (${m.id}).`);
    (m.lessons || []).forEach(l => {
      nLessons++;
      if (lessonIds.has(l.id)) errors.push(`courses.json : id de leçon en double (${l.id}).`);
      lessonIds.add(l.id);
      lessonErrors(l, m, labIds).forEach(e => errors.push(`courses.json : ${l.id}, ${e}`));
    });
  });
  console.log(`   ✓ ${nLessons} leçons validées`);
} catch (e) {
  errors.push(`Erreur de lecture/parsing de courses.json : ${e.message}`);
}

// 1quater. Programmes de cours (curriculum/*.json) : couverture contre courses.json, questions et labs
console.log('\n1quater. Vérification des programmes de cours...');
try {
  const cur = require('./curriculum-check').checkCurricula(__dirname);
  cur.errors.forEach(e => errors.push(e));
  cur.warnings.forEach(w => warnings.push(w));
  cur.reports.forEach(r => console.log(`   ✓ ${r.title} : ${r.count.covered} sujets couverts, ${r.count.planned} planifiés, ${r.count.backlog} à étudier, ${r.count.out_of_scope} hors périmètre`));
} catch (e) {
  errors.push(`Erreur dans la vérification des programmes de cours : ${e.message}`);
}

// 2. Validation des fichiers statiques & HTML
console.log('\n2. Vérification des fichiers du Frontend...');
const requiredFiles = [
  'public/index.html',
  'public/host.html',
  'public/player.html',
  'public/admin.html',
  'public/labs.html',
  'public/revision.html',
  'public/progression.html',
  'public/css/style.css',
  'public/js/sound.js',
  'public/js/fx.js',
  'public/js/client.js',
  'public/js/qrcode.js',
  'public/js/host.js',
  'public/js/player.js',
  'public/js/admin.js',
  'public/js/labs.js',
  'public/js/revision.js',
  'command-labs.js',
  'commands.json',
  'courses.json',
  'public/cours.html',
  'public/js/cours.js',
  'public/js/scene.js',
  'public/js/scene3d.js',
  'public/js/scene-docker.js',
  'public/js/scene-docker-films.js',
  'public/js/scene-docker-play.js',
  'public/js/scene-k8s.js',
  'public/js/scene-k8s-films.js',
  'public/js/scene-k8s-play.js',
  'public/js/scene-git.js',
  'public/js/scene-git-films.js',
  'public/js/scene-git-play.js',
  'public/js/scene-linux-sim.js',
  'public/js/scene-linux.js',
  'public/js/scene-linux-films.js',
  'public/js/scene-linux-play.js',
  'public/js/scene-net-sim.js',
  'public/js/scene-net.js',
  'public/js/scene-net-films.js',
  'public/js/scene-net-play.js',
  'public/js/scene-tf-hcl.js',
  'public/js/scene-tf-sim.js',
  'public/js/scene-tf.js',
  'public/js/scene-tf-films.js',
  'public/js/scene-tf-play.js',
  'public/js/scene-ans-text.js',
  'public/js/scene-ans-sim.js',
  'public/js/scene-ans.js',
  'public/js/scene-ans-films.js',
  'public/js/scene-ans-play.js',
  'public/js/scene-aws-text.js',
  'public/js/scene-aws-sim.js',
  'public/js/scene-aws.js',
  'public/js/scene-aws-films.js',
  'public/js/scene-aws-play.js',
  'public/js/scene-cisco-net.js',
  'public/js/scene-cisco-sim.js',
  'public/js/scene-cisco-show.js',
  'public/js/scene-cisco.js',
  'public/js/scene-cisco-films.js',
  'public/js/scene-cisco-tours.js',
  'public/js/scene-cisco-play.js',
  'public/js/scene-kit.js',
  'public/js/scene-supa-sql.js',
  'public/js/scene-supa-db.js',
  'public/js/scene-supa-psql.js',
  'public/js/scene-supa-sim.js',
  'public/js/scene-supa.js',
  'public/js/scene-supa-texts.js',
  'public/js/scene-supa-films.js',
  'public/js/scene-supa-play.js',
  'public/js/scene-mon-data.js',
  'public/js/scene-mon-promql.js',
  'public/js/scene-mon-jq.js',
  'public/js/scene-mon-tsdb.js',
  'public/js/scene-mon-sim.js',
  'public/js/scene-mon.js',
  'public/js/scene-mon-texts.js',
  'public/js/scene-mon-films.js',
  'public/js/scene-mon-play.js',
  'Dockerfile',
  '.dockerignore',
  'package.json',
  'server.js'
];

requiredFiles.forEach(file => {
  const fullPath = path.join(__dirname, file);
  if (fs.existsSync(fullPath)) {
    const stat = fs.statSync(fullPath);
    console.log(`   ✓ ${file} présent (${stat.size} octets)`);
  } else {
    errors.push(`Fichier manquant : ${file}`);
  }
});

// 3. Vérification des balises script et liens CSS dans les HTML
console.log('\n3. Cohérence des imports dans les fichiers HTML...');
const httpOnlyPages = ['public/admin.html', 'public/labs.html', 'public/revision.html', 'public/cours.html', 'public/progression.html'];
['public/index.html', 'public/host.html', 'public/player.html', ...httpOnlyPages].forEach(htmlFile => {
  const content = fs.readFileSync(path.join(__dirname, htmlFile), 'utf8');
  if (!content.includes('css/style.css')) {
    warnings.push(`${htmlFile} ne semble pas lier css/style.css`);
  }
  // Les pages admin et labs sont purement HTTP (API REST), pas de temps réel
  if (!httpOnlyPages.includes(htmlFile) && !content.includes('/socket.io/socket.io.js')) {
    warnings.push(`${htmlFile} ne charge pas le client Socket.io`);
  }

  // Équilibre des balises structurantes (une section non fermée avale les éléments
  // suivants dans un conteneur potentiellement masqué -> bugs d'affichage invisibles)
  ['section', 'div'].forEach(tag => {
    const opened = (content.match(new RegExp(`<${tag}[\\s>]`, 'g')) || []).length;
    const closed = (content.match(new RegExp(`</${tag}>`, 'g')) || []).length;
    if (opened !== closed) {
      errors.push(`${htmlFile} : balises <${tag}> déséquilibrées (${opened} ouvertes / ${closed} fermées).`);
    }
  });
});

// 4. Synthèse
// --- Modules locaux : chacun doit être copié dans l'image Docker (sinon le
// conteneur plante au démarrage, alors que les tests passent en local) ---
try {
  const dockerfile = fs.readFileSync(path.join(__dirname, 'Dockerfile'), 'utf8');
  const copied = new Set(
    dockerfile.split('\n')
      .filter(l => /^COPY\s+(?!--from)/.test(l) && l.includes('server.js'))
      .flatMap(l => l.trim().split(/\s+/).slice(1, -1))
  );
  const seen = new Set();
  const queue = ['server.js'];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = fs.readFileSync(path.join(__dirname, file), 'utf8');
    for (const m of source.matchAll(/require\('\.\/([\w-]+)(\.js)?'\)/g)) queue.push(`${m[1]}.js`);
  }
  const missing = [...seen].filter(f => !copied.has(f));
  if (missing.length > 0) {
    errors.push(`Dockerfile : module(s) requis par server.js mais non copiés dans l'image : ${missing.join(', ')}.`);
  } else {
    console.log(`   ✓ Dockerfile : les ${seen.size} modules du serveur (${[...seen].join(', ')}) sont copiés dans l'image`);
  }
} catch (e) {
  errors.push(`Vérification du Dockerfile impossible : ${e.message}`);
}

console.log('\n=============================================');
if (errors.length === 0) {
  console.log('✅ TOUS LES TESTS SONT AU VERT ! PRÊT POUR LE DÉPLOIEMENT.');
} else {
  console.log(`❌ ${errors.length} ERREUR(S) DÉTECTÉE(S) :`);
  errors.forEach(err => console.log(`   - ${err}`));
}

if (warnings.length > 0) {
  console.log(`⚠️ ${warnings.length} Avertissement(s) :`);
  warnings.forEach(w => console.log(`   - ${w}`));
}
console.log('=============================================\n');

if (errors.length > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
