// Scènes vivantes des cours : chaque étape a un film complet, exact et dessinable à tout instant.
// Les scripts du navigateur sont chargés dans un bac à sable, sans page.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const box = vm.createContext({ console, window: {}, localStorage: { getItem: () => null, setItem() {} } });
const load = f => vm.runInContext(fs.readFileSync(path.join(__dirname, 'public/js', f), 'utf8'), box, { filename: f });
vm.runInContext('const escapeHtmlCommon = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");', box);
['scene.js', 'scene3d.js', 'scene-docker.js', 'scene-docker-films.js', 'scene-docker-play.js'].forEach(load);
const get = n => vm.runInContext(n, box);
const Scene3d = get('Scene3d'), createDockerScene = get('createDockerScene');

const docker = JSON.parse(fs.readFileSync(path.join(__dirname, 'courses.json'), 'utf8')).modules.find(m => m.id === 'docker');
const soundNames = new Set([...fs.readFileSync(path.join(__dirname, 'public/js/sound.js'), 'utf8').split('playScene(')[1].split('// --- Sons de jokers')[0].matchAll(/case '(\w+)'/g)].map(m => m[1]));
const errors = [];
let films = 0, commands = 0, tries = 0, longest = 0;

// Dessine le film à plusieurs instants et vérifie qu'aucune valeur n'est absurde
function check(where, scene, ctx) {
  let film;
  try { film = scene.decor.film(ctx); } catch (e) { errors.push(`${where} : ${e.stack.split('\n').slice(0, 2).join(' ')}`); return; }
  film.after = ctx.after;
  films++;
  longest = Math.max(longest, film.total);
  const bad = m => errors.push(`${where} : ${m}`);
  if (!film.chapters.length) bad('aucun chapitre');
  if (film.total > 36) bad(`film trop long (${film.total.toFixed(1)} s)`);
  film.chapters.concat({ title: film.done[0], text: film.done[1] }).forEach(c => {
    if (!c.title || !c.text || /undefined|NaN|\bnull\b/.test(c.title + c.text)) bad(`texte incomplet « ${c.title} / ${c.text} »`);
    if (c.text && c.text.length > 260) bad(`texte trop long (${c.text.length}) « ${c.title} »`);
    if ((c.title + c.text).includes('!')) bad(`point d'exclamation « ${c.title} »`);
    if (c.focus && typeof c.focus[0] === 'string' && scene.decor.spot(c.focus[0]).some(v => !Number.isFinite(v))) bad(`cadrage inconnu ${c.focus[0]}`);
  });
  film.pulses.forEach(p => { if (/undefined|null/.test(p.label) || p.path.flat().some(v => !Number.isFinite(v))) bad(`trajet invalide « ${p.label} »`); });
  film.cues.forEach(c => { if (!soundNames.has(c.name)) bad(`bruitage inconnu ${c.name}`); });
  if (film.lines(film.total, ctx.out.length) !== ctx.out.length) bad('la sortie n\'est pas affichée en entier');
  for (let i = 0; i <= 12; i++) {
    const T = film.total * i / 12, g = Scene3d.pencil(null, () => 0);
    scene.decor.draw(g, film, T, null);
    film.pulses.forEach(p => g.pulse(p, T));
    const svg = g.items.map(x => x[2]).join('');
    if (/NaN|undefined|Infinity/.test(svg)) { bad(`dessin invalide à ${T.toFixed(1)} s`); break; }
    if (i === 12) g.tags.forEach(t => { const info = scene.decor.info(t.id, film, true); if (!info || !info.title || !info.text || /undefined/.test(info.title + info.text + info.code)) bad(`fiche incomplète pour ${t.id}`); });
  }
  // À la fin du film, on doit voir exactement l'état de la leçon
  film.world.containers.forEach(c => {
    const now = ctx.after.containers.find(x => x.name === c.name), v = (k, d) => film.val(`c:${c.name}:${k}`, film.total, d);
    const seen = v('vis', c.base) > 0.5;
    if (seen !== !!now) bad(`le conteneur ${c.name} ${now ? 'manque' : 'reste'} à la fin`);
    if (now && (v('on', c.run ? 1 : 0) > 0.5) !== (now.status !== 'exited')) bad(`le conteneur ${c.name} a le mauvais état à la fin`);
  });
  ctx.after.images.forEach(n => { if (film.val('i:' + n, film.total, 1) < 1) bad(`l'image ${n} manque à la fin`); });
  (ctx.after.volumes || []).forEach(n => { if (film.val('v:' + n, film.total, 1) < 1) bad(`le volume ${n} manque à la fin`); });
  return film;
}

docker.lessons.forEach(l => {
  const scene = createDockerScene(null, l);
  l.steps.forEach((s, i) => {
    const where = `${l.id} étape ${i + 1}`, ctx = scene.context(i, false);
    if (s.cmd) check(where + ' (avant)', scene, scene.context(i, true));
    const film = check(where, scene, ctx);
    if (!film || !s.cmd) return;
    commands++;
    if (film.chapters.length < 2 && !/compose version|^ls$|^echo/.test(s.cmd)) errors.push(`${where} : un seul chapitre pour « ${s.cmd} »`);
    // Chaque option a une explication, et les essais libres se jouent
    const words = scene.decor.words(s.cmd, ctx);
    if (s.cmd.startsWith('docker') && words.map(w => w.text).join(' ') !== s.cmd) errors.push(`${where} : commande mal découpée « ${words.map(w => w.text).join(' ')} »`);
    words.filter(w => /^-/.test(w.text) && (!w.help || /undefined/.test(w.help))).forEach(w => errors.push(`${where} : ${w.text} sans explication`));
    const list = scene.decor.tries(ctx.after, ctx).map(t => ({ ...t, ...scene.decor.simulate(t.cmd, ctx.after, ctx), before: ctx.after })).concat(words.filter(w => w.drop).map(w => w.drop));
    list.forEach(t => {
      tries++;
      const free = { i, cmd: t.cmd, out: t.out, before: t.before, after: t.after, free: true };
      check(`${where}, essai « ${t.cmd} »`, scene, free);
      scene.decor.tries(t.after, free).forEach(u => { tries++; check(`${where}, essai « ${t.cmd} » puis « ${u.cmd} »`, scene, { i, cmd: u.cmd, ...scene.decor.simulate(u.cmd, t.after, free), before: t.after, free: true }); });
    });
  });
});

// Le lecteur : une valeur suit ses pistes dans l'ordre, en avant comme en arrière
const f = new Scene3d.Film();
f.chapter(1, 'a', 'a').set('x', 0, 1, 0, 0.5);
f.chapter(1, 'b', 'b').set('x', 1, 0, 0.5, 1);
assert.strictEqual(f.val('x', 0), 0);
assert.strictEqual(f.val('x', 1.2), 1);
assert.strictEqual(f.val('x', 2), 0);
assert.strictEqual(f.val('y', 1, 7), 7);

console.log(`Scènes vivantes (Docker) : ${docker.lessons.length} leçons, ${commands} commandes, ${films} films, ${tries} essais libres, film le plus long ${longest.toFixed(1)} s`);
if (errors.length) { console.error(`${errors.length} problème(s) :\n - ` + [...new Set(errors)].slice(0, 60).join('\n - ')); process.exit(1); }
console.log('✓ Tous les films sont complets, finissent sur le bon état et se dessinent à tout instant');
