module.exports = {
  module: {
    category: 'Terraform',
    title: "Terraform : l'infrastructure comme code",
    intro: "Du premier init/plan/apply aux modules, à l'état, aux tests et à la CI. On s'entraîne avec des providers sans compte cloud (fichiers locaux, valeurs aléatoires) : les sorties sont de vraies sorties de Terraform, rejouées dans un conteneur. Chaque leçon dure moins de 5 minutes.",
    more: { label: 'Terraform chez Stéphane Robert', url: 'https://www.stephane-robert.info/docs/' },
    zones: [
      { id: 'files', title: 'Code', hint: 'les fichiers .tf du dossier', wide: true },
      { id: 'state', title: 'État', hint: 'ce que Terraform sait avoir créé' },
      { id: 'real', title: 'Infrastructure réelle', hint: 'ce qui existe vraiment' }
    ],
    sections: [['Premiers pas', 6], ['Variables et données', 6], ['Organiser et réutiliser', 5], ["L'état et son cycle de vie", 6], ['Qualité et exploitation', 3], ['Aller plus loin', 6]]
  },
  sandbox: { image: 'devarena-sb-terraform', shell: 'bash', pre: 'export LANG=C.UTF-8; cd ~; mkdir -p tf; cd tf' },
  max: 24,
  drop: /^\s*[+~-] (content_(base64sha(256|512)|md5|sha(1|256|512))|directory_permission|file_permission)\s/,
  sub: [[/^bash: line \d+: /, 'bash: ']],
  lessons: [...require('./terraform-a.js'), ...require('./terraform-b.js'), ...require('./terraform-c.js')]
};
