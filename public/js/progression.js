// Page « Ma progression » : bilan, export dans un fichier, import avec aperçu (voir backup.js)
(function () {
  const $ = id => document.getElementById(id);
  const ROWS = [['lessons', 'Leçons terminées'], ['labs', 'Labs réussis'], ['seen', 'Questions vues'], ['mastered', 'Questions maîtrisées']];
  let pending = null; // sauvegarde lue, en attente de confirmation

  function message(text, kind) {
    $('backup-message').textContent = text;
    $('backup-message').className = `backup-message${kind ? ' is-' + kind : ''}`;
  }

  function lastBackup() {
    try { return localStorage.getItem(LAST_BACKUP_KEY); } catch (e) { return null; }
  }

  function render() {
    const counts = progressCounts(readLocalProgress());
    ROWS.forEach(([key]) => { $('stat-' + key).textContent = counts[key]; });
    const empty = counts.lessons + counts.labs + counts.seen === 0;
    $('backup-export').disabled = empty;
    const last = formatGameDate(lastBackup());
    $('backup-last').textContent = empty ? 'Rien à sauvegarder pour le moment.' : last ? `Dernière sauvegarde : ${last}.` : 'Tu n\'as encore jamais sauvegardé.';
  }

  function closePreview() {
    pending = null;
    $('backup-preview').style.display = 'none';
    $('backup-file').value = '';
  }

  function exportFile() {
    const now = new Date();
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    const url = URL.createObjectURL(new Blob([JSON.stringify(buildBackup(now.getTime()))], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `devarena-progression-${day}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    try { localStorage.setItem(LAST_BACKUP_KEY, now.toISOString()); } catch (e) { /* rappel non mémorisé */ }
    render();
    message(`Fichier ${link.download} créé dans tes téléchargements.`, 'ok');
  }

  async function readFile(file) {
    closePreview();
    if (!file) return;
    try {
      if (file.size > BACKUP_MAX_BYTES) throw new Error('Ce fichier est trop gros pour être une sauvegarde DevArena.');
      pending = parseBackup(await file.text());
    } catch (e) {
      message(e.message, 'ko');
      return;
    }
    message('');
    const local = readLocalProgress();
    const columns = [local, pending, mergeProgress(local, pending)].map(progressCounts);
    $('backup-rows').innerHTML = ROWS.map(([key, label]) => `<tr><th scope="row">${label}</th>${columns.map(c => `<td>${c[key]}</td>`).join('')}</tr>`).join('');
    const date = formatGameDate(pending.exportedAt);
    $('backup-preview-title').textContent = date ? `Sauvegarde du ${date}` : 'Sauvegarde sans date';
    $('backup-preview').style.display = '';
    $('backup-confirm').focus();
  }

  function confirmImport() {
    if (!pending) return;
    try {
      writeProgress(mergeProgress(readLocalProgress(), pending));
    } catch (e) {
      message(e.message, 'ko');
      return;
    }
    closePreview();
    render();
    message('Progression importée.', 'ok');
    if (window.soundManager) window.soundManager.playCorrect();
  }

  $('backup-export').addEventListener('click', exportFile);
  $('backup-pick').addEventListener('click', () => $('backup-file').click());
  $('backup-file').addEventListener('change', e => readFile(e.target.files[0]));
  $('backup-confirm').addEventListener('click', confirmImport);
  $('backup-cancel').addEventListener('click', () => { closePreview(); message('Import annulé, rien n\'a changé.'); });
  onProgressChanged(null, render);
  render();
})();
