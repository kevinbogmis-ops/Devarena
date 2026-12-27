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
web1
web2

[db]
db1
EOF`;

module.exports = {
  module: {
    category: 'Ansible',
    title: "Ansible : automatiser la configuration",
    intro: "De l'inventaire aux playbooks, rôles, templates, Vault et CI. Les sorties sont de vraies sorties d'ansible-core, rejouées depuis un poste de contrôle vers trois machines jetables (web1, web2 et db1), jointes en SSH. Chaque leçon dure moins de 5 minutes.",
    more: { label: 'Ansible chez Stéphane Robert', url: 'https://www.stephane-robert.info/docs/' },
    scene: 'ans',
    sections: [['Premiers pas', 6], ['Écrire des playbooks', 7], ['Organiser son code', 6], ['Exploiter et fiabiliser', 7], ['Aller plus loin', 7]]
  },
  sandbox: { image: 'devarena-sb-ansible', shell: 'bash', args: ['--hostname', 'poste', '--network', 'devarena-ansible'], net: 'devarena-ansible', subnet: '10.0.0.0/24', machines: { web1: '10.0.0.11', web2: '10.0.0.12', db1: '10.0.0.21' }, pre: PRE },
  max: 60,
  ignoreStepMax: true,
  drop: /^\[WARNING\]/,
  sub: [[/^bash: line \d+: /, 'bash: '], [/ansible-tmp-[0-9.-]+/g, 'ansible-tmp-1'], [/ansible-local-\w+\/\w+\//g, ''], [/— \d+ CPU/, '— 4 CPU'], [/(Downloading https:\/\/\S+\.tar\.gz) to .*/, '$1 to ...'], [/"(delta|end|start)": "[^"]*"/g, '"$1": "..."']],
  states: require('./ansible-states.js')(PRE),
  lessons: [...require('./ansible-a.js'), ...require('./ansible-b.js'), ...require('./ansible-c.js'), ...require('./ansible-d.js')]
};
