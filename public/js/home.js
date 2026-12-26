// ==========================================================================
// DEVARENA - ACCUEIL : le clavier de démonstration
// Une vraie question se joue sur les touches A à D (clic, ou clavier physique).
// ==========================================================================

// Rappel : questions et labs à revoir aujourd'hui (répétition espacée, client.js)
(function () {
  const show = (id, due) => { if (due > 0) document.getElementById(id).textContent = `${due} à revoir`; };
  show('home-due', Object.values(loadRevisionProgress()).filter(e => isRevisionDue(e)).length);
  show('home-due-labs', Object.values(loadLabsProgress()).filter(e => isLabDue(e)).length);
})();

(function () {
  const DEMO = {
    correct: 'b',
    messages: {
      a: "Non : <code>docker images</code> liste les images, pas les conteneurs",
      b: "Bonne réponse. Ajoute <code>-a</code> pour voir aussi les conteneurs arrêtés",
      c: "Non : <code>docker run</code> crée et démarre un nouveau conteneur",
      d: "Non : <code>docker build</code> construit une image depuis un Dockerfile"
    }
  };

  const feedback = document.getElementById('kb-feedback');
  const keys = [...document.querySelectorAll('.kb-answer')];
  if (!feedback || keys.length === 0) return;

  function answer(letter) {
    const ok = letter === DEMO.correct;
    feedback.innerHTML = DEMO.messages[letter];
    feedback.classList.toggle('is-ok', ok);
    keys.forEach(k => k.classList.toggle('is-down', k.dataset.key === letter));
    if (window.soundManager) {
      if (ok) window.soundManager.playCorrect(); else window.soundManager.playWrong();
    }
  }

  keys.forEach(k => k.addEventListener('click', () => answer(k.dataset.key)));
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const letter = e.key.toLowerCase();
    if (keys.some(k => k.dataset.key === letter)) answer(letter);
  });
})();
