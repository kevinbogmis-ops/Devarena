// ==========================================================================
// DEVARENA - SCÈNES DES COURS : le réglage « Animations », commun à tous les modules.
// Actives par défaut (déplacements courts) ; l'apprenant les coupe avec le bouton de la leçon.
// ==========================================================================

const SCENE_MOTION_KEY = 'devarena_courses_motion';
function sceneMotionOff() {
  try { return localStorage.getItem(SCENE_MOTION_KEY) === 'off'; } catch (e) { return false; }
}
function sceneSetMotion(on) {
  try { localStorage.setItem(SCENE_MOTION_KEY, on ? 'on' : 'off'); } catch (e) { /* stockage refusé */ }
}
