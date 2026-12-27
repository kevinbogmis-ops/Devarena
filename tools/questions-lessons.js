// Relie chaque question du quiz à la leçon qui traite son sujet (champ `lesson` de questions.json).
// Correspondance établie à la main, puis vérifiée par mots-clés dans le contenu des leçons.
// Une question absente d'ici renvoie simplement vers le module de sa catégorie. Usage : node tools/questions-lessons.js
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'questions.json');
const { loadCourses } = require('../courses');

const MAP = {
  cisco: { 1: 1, 2: 4, 5: 6, 6: 8, 10: 5, 11: 9, 12: 15, 13: 12, 15: 11, 16: 10, 17: 22, 18: 21, 19: 25, 23: 28, 28: 3, 30: 11, 103: 30, 104: 19, 105: 15, 217: 25, 14: 16, 20: 22, 8: 33, 24: 34, 25: 35, 21: 36, 29: 37 },
  reseau: { 3: 4, 4: 12, 7: 16, 9: 34, 26: 5, 27: 26, 106: 12, 107: 7, 108: 1, 109: 16, 110: 14, 111: 13, 112: 9, 113: 20, 114: 29, 115: 5, 116: 14, 218: 4, 22: 35 },
  docker: { 31: 3, 32: 10, 33: 2, 34: 10, 35: 4, 36: 8, 37: 14, 38: 17, 39: 11, 40: 22, 41: 12, 42: 1, 117: 7, 118: 3, 119: 2, 120: 5, 121: 1, 122: 10, 123: 7, 124: 14, 125: 2, 126: 9, 127: 11, 128: 12 },
  terraform: { 43: 2, 44: 2, 45: 3, 46: 2, 47: 5, 48: 4, 49: 18, 50: 7, 51: 21, 52: 11, 53: 22, 54: 18, 129: 3, 130: 2, 131: 9, 132: 6, 133: 15, 134: 5, 135: 22, 136: 27 },
  ansible: { 55: 4, 56: 2, 57: 1, 58: 1, 59: 4, 60: 5, 61: 29, 62: 11, 63: 17, 64: 15, 65: 7, 66: 21, 137: 3, 138: 4, 139: 24, 140: 8, 141: 12, 142: 9, 144: 21, 143: 33 },
  aws: { 67: 14, 68: 6, 69: 2, 70: 25, 71: 13, 72: 11, 74: 17, 75: 4, 76: 10, 77: 3, 78: 12, 145: 30, 146: 1, 147: 1, 149: 31, 150: 16, 151: 8, 152: 24, 155: 27, 73: 32, 156: 32, 148: 33, 154: 33, 153: 34 },
  supabase: { 79: 1, 80: 1, 81: 4, 82: 2, 83: 17, 84: 23, 85: 15, 86: 21, 87: 20, 88: 24, 89: 17, 90: 11, 157: 1, 158: 13, 159: 16, 160: 13, 161: 10, 162: 25, 163: 18, 164: 32 },
  linux: { 91: 2, 92: 2, 93: 7, 94: 12, 95: 13, 96: 23, 97: 18, 98: 21, 99: 14, 100: 21, 101: 16, 165: 4, 166: 5, 167: 5, 168: 8, 169: 10, 170: 10, 171: 20, 172: 19, 173: 9, 102: 34, 174: 34, 175: 35, 176: 35 },
  git: { 177: 11, 178: 2, 179: 2, 180: 7, 181: 5, 182: 14, 183: 10, 184: 1, 185: 24, 186: 21, 187: 35, 188: 26, 201: 4, 202: 3, 203: 14, 204: 20, 205: 26, 206: 27, 207: 24, 208: 28 },
  kubernetes: { 189: 2, 190: 1, 191: 6, 192: 9, 193: 4, 194: 2, 195: 14, 196: 16, 197: 27, 198: 28, 199: 8, 200: 17, 209: 3, 210: 2, 211: 18, 212: 15, 213: 11, 214: 25, 215: 24, 216: 23 },
  monitoring: { 219: 1, 220: 5, 221: 6, 222: 22, 223: 3, 224: 2, 225: 8, 226: 10, 227: 19, 228: 20, 229: 15, 230: 3, 231: 12, 232: 16, 233: 17, 234: 10, 235: 14, 236: 20, 237: 9, 238: 16, 239: 17, 240: 11, 241: 21, 242: 20 }
};

const { lessons } = loadCourses();
const byQuestion = new Map();
Object.entries(MAP).forEach(([mod, pairs]) => Object.entries(pairs).forEach(([q, n]) => {
  const id = `${mod}-${n}`;
  if (!lessons.has(id)) throw new Error(`question ${q} : leçon ${id} inconnue`);
  if (byQuestion.has(Number(q))) throw new Error(`question ${q} citée deux fois`);
  byQuestion.set(Number(q), id);
}));
const questions = JSON.parse(fs.readFileSync(FILE, 'utf8'));
questions.forEach(q => { const id = byQuestion.get(q.id); if (id) q.lesson = id; else delete q.lesson; });
fs.writeFileSync(FILE, JSON.stringify(questions, null, 2) + '\n');
const without = questions.filter(q => !q.lesson);
console.log(`${questions.length - without.length} questions reliées ; vers le module seulement : ${without.map(q => `${q.id} ${q.category}`).join(', ')}`);
