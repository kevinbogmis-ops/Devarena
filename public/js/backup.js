// ==========================================================================
// DEVARENA - SAUVEGARDE DE LA PROGRESSION (cours, labs, révision)
// La progression n'existe que dans le navigateur : cette page l'exporte dans un
// fichier et la fusionne avec celle d'un autre appareil. Un fichier importé
// n'est pas fiable : seuls les champs connus, du bon type, sont gardés.
// ==========================================================================

const BACKUP_VERSION = 1;
const BACKUP_MAX_BYTES = 2 * 1024 * 1024;
const LAST_BACKUP_KEY = 'devarena_last_backup';
const BACKUP_KEYS = {
  courses: 'devarena_courses_progress',
  labs: LABS_PROGRESS_KEY,
  revision: REVISION_PROGRESS_KEY
};

const isCount = n => Number.isInteger(n) && n >= 0 && n <= 1e6;

// Calendrier de révision, commun aux questions et aux labs
function cleanSchedule(e, now) {
  if (!Number.isInteger(e.box) || e.box < 0 || e.box >= REVISION_INTERVALS.length) return null;
  if (!Number.isFinite(e.lastSeen) || !Number.isFinite(e.due)) return null;
  return {
    // Horloge d'un autre appareil en avance : on ne planifie rien au-delà du plus long palier
    lastSeen: Math.min(e.lastSeen, now),
    box: e.box,
    due: Math.min(e.due, revisionDueDate(now, REVISION_INTERVALS[REVISION_INTERVALS.length - 1]))
  };
}

// Un contrôle par type d'entrée : renvoie une copie propre, ou null si elle est inutilisable
const BACKUP_CLEANERS = {
  courses: {
    id: /^[a-z0-9]+-\d{1,4}$/,
    entry: e => (e.done === true && isCount(e.score) && isCount(e.total) && e.score <= e.total
      ? { done: true, score: e.score, total: e.total } : null)
  },
  labs: {
    id: /^\d{1,6}$/,
    entry: (e, now) => {
      const solved = e.solved === true;
      return {
        solved, attempts: isCount(e.attempts) ? e.attempts : 0, hinted: e.hinted === true, revealed: !solved && e.revealed === true,
        // Sauvegarde d'avant la répétition espacée : à revoir maintenant
        ...(cleanSchedule(e, now) || { lastSeen: 0, box: solved ? 1 : 0, due: 0 })
      };
    }
  },
  revision: {
    id: /^\d{1,6}$/,
    entry: (e, now) => {
      if (![e.attempts, e.correct, e.streak].every(isCount) || !['ok', 'ko'].includes(e.lastResult)) return null;
      const schedule = cleanSchedule(e, now);
      return schedule && { attempts: e.attempts, correct: e.correct, streak: e.streak, lastResult: e.lastResult, ...schedule };
    }
  }
};

// Deux versions d'une même entrée : on garde le meilleur des deux appareils
const BACKUP_MERGERS = {
  courses: (a, b) => (b.score * (a.total || 1) > a.score * (b.total || 1) ? b : a),
  labs: (a, b) => {
    const solved = a.solved || b.solved;
    const { lastSeen, box, due } = b.lastSeen > a.lastSeen ? b : a; // calendrier du dernier passage
    return { solved, attempts: Math.max(a.attempts, b.attempts), hinted: a.hinted || b.hinted, revealed: !solved && (a.revealed || b.revealed), lastSeen, box, due };
  },
  revision: (a, b) => (b.lastSeen > a.lastSeen ? b : a) // la réponse la plus récente fait foi
};

function cleanProgress(kind, raw, now) {
  const { id, entry } = BACKUP_CLEANERS[kind];
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  Object.entries(raw).forEach(([key, value]) => {
    if (!id.test(key) || !value || typeof value !== 'object') return;
    const clean = entry(value, now);
    if (clean) out[key] = clean;
  });
  return out;
}

function readLocalProgress(now = Date.now()) {
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
  return {
    courses: cleanProgress('courses', read(BACKUP_KEYS.courses), now),
    labs: cleanProgress('labs', loadLabsProgress(), now),
    revision: cleanProgress('revision', loadRevisionProgress(), now)
  };
}

function buildBackup(now = Date.now()) {
  return { app: 'devarena', version: BACKUP_VERSION, exportedAt: new Date(now).toISOString(), ...readLocalProgress(now) };
}

// Lit le texte d'un fichier ; lève une erreur dont le message est destiné à l'utilisateur
function parseBackup(text, now = Date.now()) {
  let data;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  if (!data || data.app !== 'devarena') throw new Error('Ce fichier n\'est pas une sauvegarde DevArena.');
  if (!Number.isInteger(data.version) || data.version < 1) throw new Error('Cette sauvegarde est abîmée.');
  if (data.version > BACKUP_VERSION) throw new Error('Cette sauvegarde vient d\'une version plus récente de DevArena. Mets l\'application à jour, puis réessaie.');
  const date = new Date(data.exportedAt);
  const backup = { exportedAt: Number.isNaN(date.getTime()) ? null : date.toISOString() };
  Object.keys(BACKUP_KEYS).forEach(kind => { backup[kind] = cleanProgress(kind, data[kind], now); });
  if (Object.keys(BACKUP_KEYS).every(kind => Object.keys(backup[kind]).length === 0)) throw new Error('Cette sauvegarde ne contient aucune progression.');
  return backup;
}

function mergeProgress(local, backup) {
  const merged = {};
  Object.keys(BACKUP_KEYS).forEach(kind => {
    merged[kind] = { ...local[kind] };
    Object.entries(backup[kind]).forEach(([id, entry]) => {
      merged[kind][id] = merged[kind][id] ? BACKUP_MERGERS[kind](merged[kind][id], entry) : entry;
    });
  });
  return merged;
}

// Tout ou rien : si le navigateur refuse une écriture, l'état d'avant est remis
function writeProgress(progress) {
  const before = Object.values(BACKUP_KEYS).map(key => [key, localStorage.getItem(key)]);
  try {
    Object.entries(BACKUP_KEYS).forEach(([kind, key]) => localStorage.setItem(key, JSON.stringify(progress[kind])));
  } catch (e) {
    before.forEach(([key, value]) => { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); });
    throw new Error('Ton navigateur a refusé l\'enregistrement. Ta progression n\'a pas changé.', { cause: e });
  }
}

function progressCounts(p) {
  const revision = Object.values(p.revision);
  return {
    lessons: Object.keys(p.courses).length,
    labs: Object.values(p.labs).filter(e => e.solved).length,
    seen: revision.length,
    mastered: revision.filter(e => e.lastResult === 'ok' && e.box >= REVISION_MASTERY_BOX).length
  };
}
