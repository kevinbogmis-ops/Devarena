const PRE = `export LANG=C.UTF-8 ANSIBLE_NOCOLOR=1 PYTHONWARNINGS=ignore ANSIBLE_DEPRECATION_WARNINGS=0 ANSIBLE_LOCALHOST_WARNING=0 ANSIBLE_INVENTORY_UNPARSED_WARNING=0 ANSIBLE_NOCOWS=1 PAGER=cat
cd ~; mkdir -p projet; cd projet
cat > ansible.cfg <<'EOF'
[defaults]
inventory = inventaire.ini
interpreter_python = /usr/local/bin/python3.12
host_key_checking = False
retry_files_enabled = False
EOF
cat > inventaire.ini <<'EOF'
[web]
web1 ansible_connection=local
web2 ansible_connection=local

[db]
db1 ansible_connection=local
EOF`;

module.exports = {
  module: {
    category: 'Ansible',
    title: "Ansible : automatiser la configuration",
    intro: "De l'inventaire aux playbooks, rôles, templates, Vault et CI. Les sorties sont de vraies sorties d'ansible-core, rejouées dans un conteneur ; les « machines » web1, web2 et db1 sont des alias qui pointent sur ce conteneur (connexion locale), ce qui évite d'avoir un parc de serveurs. Chaque leçon dure moins de 5 minutes.",
    more: { label: 'Ansible chez Stéphane Robert', url: 'https://www.stephane-robert.info/docs/' },
    zones: [
      { id: 'inv', title: 'Inventaire', hint: 'les machines connues' },
      { id: 'play', title: 'Playbook', hint: 'ce qu\'on veut obtenir', wide: true },
      { id: 'hosts', title: 'Machines gérées', hint: 'ce qui a été appliqué', wide: true }
    ],
    sections: [['Premiers pas', 6], ['Écrire des playbooks', 7], ['Organiser son code', 6], ['Exploiter et fiabiliser', 7], ['Aller plus loin', 7]]
  },
  sandbox: { image: 'devarena-sb-ansible', shell: 'bash', args: ['--hostname', 'poste'], pre: PRE },
  max: 40,
  ignoreStepMax: true,
  drop: /^\[WARNING\]/,
  sub: [[/^bash: line \d+: /, 'bash: '], [/ansible-tmp-[0-9.-]+/g, 'ansible-tmp-1'], [/ansible-local-\w+\/\w+\//g, ''], [/— \d+ CPU/, '— 4 CPU'], [/^[|\/\\-]+(?=[A-Za-z])/, ''], [/^[|\/\\-]{4,}$/, ''], [/(Downloading https:\/\/\S+\.tar\.gz) to .*/, '$1 to ...'], [/"(delta|end|start)": "[^"]*"/g, '"$1": "..."']],
  lessons: [...require('./ansible-a.js'), ...require('./ansible-b.js'), ...require('./ansible-c.js'), ...require('./ansible-d.js')]
};
