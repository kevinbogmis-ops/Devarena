module.exports = {
  module: {
    category: 'Linux',
    title: 'Linux en ligne de commande',
    intro: "Du premier terminal au script : se déplacer, lire, chercher, gérer droits, processus, réseau et paquets. Les sorties affichées sont de vraies sorties, rejouées dans un conteneur Debian (sauf la leçon sur systemd, qui montre des exemples). Chaque leçon dure moins de 5 minutes.",
    more: { label: 'Linux chez Stéphane Robert', url: 'https://www.stephane-robert.info/docs/' },
    zones: [
      { id: 'ctx', title: 'Session', hint: 'qui, où, quel contexte' },
      { id: 'fs', title: 'Fichiers', hint: 'ce que contient ton dossier de travail', wide: true },
      { id: 'sys', title: 'Système', hint: 'processus, variables, tâches', wide: true }
    ],
    sections: [["S'orienter", 6], ['Lire, chercher, filtrer', 5], ['Droits et utilisateurs', 5], ['Processus et services', 5], ['Réseau, disque et scripts', 5], ['Aller plus loin', 9]]
  },
  sandbox: { image: 'devarena-sb-linux', shell: 'bash', args: ['--hostname', 'poste'], pre: 'export LANG=C.UTF-8 LC_ALL=C.UTF-8 TERM=dumb; cd ~' },
  sub: [[/^bash: line \d+: /, 'bash: ']],
  lessons: [...require('./linux-a.js'), ...require('./linux-b.js'), ...require('./linux-c.js'), ...require('./linux-d.js')]
};
