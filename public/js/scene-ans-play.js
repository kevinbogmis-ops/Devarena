// ==========================================================================
// DEVARENA - SCÈNE VIVANTE ANSIBLE : CE QUE L'APPRENANT PEUT TOUCHER
// Fiches des objets, explication des morceaux de la commande, essais libres.
// Les essais sont joués par le petit Ansible de la page (scene-ans-sim.js) sur une copie de l'état :
// la leçon ne bouge pas, et rien ne sort du navigateur. Un essai qu'il ne sait pas calculer n'est jamais proposé.
// Dépend de scene3d.js, scene-ans-text.js, scene-ans-sim.js, scene-ans.js et scene-ans-films.js.
// ==========================================================================

function createAnsScene(root, lesson, hooks = {}) {
  const Sim = AnsSim, L = AnsWorld.plan(lesson), POSTE = Sim.POSTE;
  const beforeOf = i => (i > 0 ? lesson.steps[i - 1].state : lesson.steps[0].state.was || lesson.steps[0].state);
  const same = (a, b) => { const k = s => JSON.stringify([s.files, s.m, s.vault, s.coll]); return k(a) === k(b); };

  // --- Essais libres ---
  function simulate(cmd, state) {
    const r = Sim.run(cmd, state);
    return { after: r.state, out: r.out, sure: r.sure, code: r.code };
  }
  const PB = 'ansible-playbook site.yml', LOCAL = 'ansible localhost', KEY = ' --vault-password-file .vault_pass', BONJOUR = t => `ansible web -m copy -a "content='${t}\\n' dest=/tmp/bonjour.txt"`, LINE = 'ansible localhost -m lineinfile -a "path=/tmp/app.conf regexp=\'^mode=\' ';
  const calc = e => `${LOCAL} -m debug -a "msg={{ ${e} }}"`;
  // Par leçon : [libellé, commande]
  const TRIES = {
    1: [['Une machine inconnue', 'ansible web3 -m ping'], ['Seulement les bases', 'ansible db -m ping'], ['Qui est visé ?', 'ansible all --list-hosts'], ['Un module mal écrit', 'ansible all -m pong'], ['Leur vrai nom', 'ansible all -a hostname']],
    2: [['Ajouter web3', 'sed -i \'s/^web2$/web2\\nweb3/\' inventaire.ini'], ['Joindre tout le monde', 'ansible all -m ping'], ['L\'arbre des groupes', 'ansible-inventory --graph'], ['Web et production', 'ansible \'web:&production\' --list-hosts'], ['Les variables de db1', 'ansible-inventory --host db1']],
    3: [['Un tube avec command', 'ansible web -m command -a "echo a | wc -w"'], ['Un tube avec shell', 'ansible web -m shell -a "echo a | wc -w"'], ['Déposer le fichier', BONJOUR('Bonjour')], ['Un autre texte', BONJOUR('Salut')], ['Supprimer sur web1', 'ssh web1 rm /tmp/bonjour.txt'], ['Un dossier interdit', 'ansible web -m copy -a "content=x dest=/etc/bonjour.txt"']],
    4: [['Supprimer la page de web2', 'ssh web2 rm /tmp/site/index.html'], ['Rejouer', PB], ['Changer le titre', 'sed -i \'s/Bienvenue/Bonjour/\' site.yml'], ['Seulement web1', PB + ' --limit web1'], ['Simuler', PB + ' --check --diff'], ['Une faute de frappe', 'sed -i \'s/tasks:/taches:/\' site.yml']],
    5: [['Appliquer pour de vrai', PB], ['Supprimer sur web1', 'ssh web1 rm /tmp/app.conf'], ['Appliquer et comparer', PB + ' --diff'], ['Passer en dev', 'sed -i \'s/mode=prod/mode=dev/\' site.yml'], ['Simuler', PB + ' --check --diff']],
    6: [['Revenir en dev', LINE + 'line=\'mode=dev\'"'], ['Retirer la ligne', LINE + 'state=absent"'], ['Supprimer le fichier', LOCAL + ' -m file -a "path=/tmp/app.conf state=absent"'], ['Relire le fichier', 'cat /tmp/app.conf']],
    7: [['Rejouer', PB], ['Oublier une variable', 'sed -i \'/app_port:/d\' site.yml'], ['La donner en JSON', PB + ' -e \'{"app_port": 7000}\''], ['Oublier les guillemets', 'sed -i \'s/"//g\' site.yml'], ['Un calcul', calc('8080 + 1')]],
    8: [['Sans collecte', 'sed -i \'s/hosts: localhost/hosts: localhost\\n  gather_facts: false/\' site.yml'], ['Rejouer', PB], ['Le nom de chaque machine', 'ansible all -m setup -a "filter=ansible_hostname"'], ['La famille du système', LOCAL + ' -m setup -a "filter=ansible_os_family"']],
    9: [['Un environnement de test', PB + ' -e environnement=test'], ['Viser RedHat', 'sed -i \'s/"Debian"$/"RedHat"/\' site.yml'], ['Une variable inconnue', 'sed -i \'s/environnement == "dev"/envi == "dev"/\' site.yml'], ['Rejouer', PB]],
    10: [['Supprimer un dossier', 'rmdir /tmp/projet/docs'], ['Un dossier de plus', 'sed -i \'s#- /tmp/projet/tests#- /tmp/projet/tests\\n      - /tmp/projet/logs#\' site.yml'], ['Rejouer', PB], ['Simuler', PB + ' --check'], ['Ajouter claire', 'sed -i \'s/"bob", role: "lecteur" }/"bob", role: "lecteur" }\\n      - { nom: "claire", role: "invitée" }/\' site.yml']],
    11: [['Changer le port', 'sed -i \'s/8080/9090/\' site.yml'], ['Rejouer', PB], ['Effacer le fichier', 'rm /tmp/service.conf'], ['Un nom de handler faux', 'sed -i \'s/notify: Recharger le service/notify: Relancer/\' site.yml'], ['Simuler', PB + ' --check --diff']],
    12: [['Donner un port', PB + ' -e app_port=8443 --diff'], ['Ajouter web3', 'sed -i \'s/"web2"/"web2", "web3"/\' site.yml'], ['Générer', PB + ' --diff'], ['Relire le fichier', 'cat /tmp/app.conf'], ['Perdre le modèle', 'rm templates/app.conf.j2']],
    13: [['L\'étape risquée réussit', 'sed -i \'s#/bin/false#/bin/true#\' site.yml'], ['Ne plus tolérer l\'échec', 'sed -i \'/failed_when/d\' site.yml'], ['Ignorer l\'échec', 'sed -i \'s/failed_when: false/ignore_errors: true/\' site.yml'], ['Rejouer', PB]],
    14: [['Effacer l\'exception', 'rm host_vars/web2.yml'], ['Rejouer', PB], ['Imposer un port', PB + ' -e http_port=1234'], ['Effacer le groupe', 'rm group_vars/web.yml'], ['Le port de chacune', 'ansible web -m debug -a var=http_port']],
    15: [['Changer le titre', 'sed -i \'s/Ma boutique/Mon blog/\' site.yml'], ['Rejouer', PB], ['Changer le défaut', 'sed -i \'s/Site par défaut/Accueil/\' roles/web/defaults/main.yml'], ['Un autre dossier', PB + ' -e site_dir=/tmp/blog'], ['Lister les tâches', PB + ' --list-tasks']],
    16: [['Deux étiquettes', PB + ' --tags app,base --limit web'], ['Une étiquette inconnue', PB + ' --tags inconnue'], ['Quelles machines ?', PB + ' --list-hosts'], ['Tout jouer', PB]],
    17: [['Sans mot de passe', PB], ['Avec le mot de passe', PB + KEY], ['Se tromper de clé', 'echo faux > .vault_pass'], ['Chiffrer', 'ansible-vault encrypt secrets.yml' + KEY], ['Tout déchiffrer', 'ansible-vault decrypt secrets.yml' + KEY], ['Relire le secret', 'ansible-vault view secrets.yml' + KEY]],
    18: [['Supprimer alice', LOCAL + ' -b -m user -a "name=alice state=absent"'], ['Rejouer', PB], ['Et bob ?', 'id bob'], ['Alice existe-t-elle ?', 'id alice'], ['Simuler', PB + ' --check']],
    19: [['Exiger un fichier', 'sed -i \'s/stat.isdir/stat.isreg/\' site.yml'], ['Rejouer sur web1', PB + ' --limit web1'], ['Un module mal écrit', 'sed -i \'s/builtin.stat:/builtin.stats:/\' site.yml'], ['Vérifier la syntaxe', PB + ' --syntax-check'], ['Supprimer sur web1', 'ssh web1 rmdir /tmp/verif'], ['Jouer partout', PB]],
    20: [['Production sans web', 'ansible -i hotes.yml \'production:!web\' --list-hosts'], ['Les variables de db1', 'ansible-inventory -i hotes.yml --host db1'], ['Les joindre', 'ansible -i hotes.yml all -m ping'], ['Tout ce qui commence par web', 'ansible -i hotes.yml \'web*\' --list-hosts']],
    21: [['Deux à la fois', 'sed -i \'s/serial: 1/serial: 2/\' site.yml'], ['Sans vagues', 'sed -i \'/serial/d\' site.yml'], ['Rejouer', PB], ['Seulement web2', PB + ' --limit web2']],
    22: [['Que faut-il installer ?', 'cat requirements.yml'], ['Qu\'est-ce qui est installé ?', 'ansible-galaxy collection list']],
    23: [['10 machines à la fois', 'echo \'forks = 10\' >> ansible.cfg'], ['Relire la configuration', 'ansible-config dump --only-changed'], ['L\'environnement l\'emporte', 'ANSIBLE_FORKS=50 ansible-config dump --only-changed | grep FORKS'], ['Sans ansible.cfg', 'rm ansible.cfg'], ['Qui est visé ?', 'ansible all --list-hosts']],
    24: [['Tout en become', PB + ' --become'], ['Sur les serveurs', 'ansible web -a "id -un"'], ['Les mêmes, avec -b', 'ansible web -a "id -un" -b'], ['Lire /etc/shadow', LOCAL + ' -a "cat /etc/shadow"']],
    25: [['Ajouter gamma', 'sed -i \'s/beta/beta, gamma/\' site.yml'], ['Une version 2.0', 'sed -i \'s/1.0/2.0/\' taches/base.yml'], ['Rejouer', PB], ['Simuler', PB + ' --check'], ['Perdre le fichier', 'rm taches/base.yml']],
    26: [['Une version 2.0', 'sed -i \'s/1.0/2.0/\' site.yml'], ['Simuler', PB + ' --check'], ['Appliquer', PB], ['Le playbook cassé', 'ansible-playbook casse.yml'], ['Le code de retour', PB + ' > /dev/null; echo "code : $?"']],
    27: [['Retirer le regexp', 'sed -i \'/regexp/d\' site.yml'], ['Passer en test', 'sed -i \'s/mode=prod/mode=test/\' site.yml'], ['Retoucher à la main', 'sed -i \'s/retries=3/retries=99/\' /tmp/appconf/app.conf'], ['Appliquer', PB + ' --diff'], ['Relire le fichier', 'cat /tmp/appconf/app.conf']],
    28: [['Trier', calc('[\'c\', \'a\', \'b\'] | sort | join(\'-\')')], ['Convertir « abc »', calc('\'abc\' | int')], ['Compter', calc('[1, 2, 3] | length')], ['Le plus grand', calc('[4, 9, 2] | max')], ['Un défaut inutile', calc('80 | default(8080)')]],
    29: [['Supprimer le marqueur', 'rm /tmp/marqueur'], ['Rejouer', PB], ['Le même avec shell', LOCAL + ' -m shell -a \'echo a | wc -w\''], ['Simuler', PB + ' --check'], ['Une seule fois', LOCAL + ' -a \'touch /tmp/marqueur creates=/tmp/marqueur\'']],
    30: [['Repartir de zéro', 'rm /tmp/essai'], ['Un seul réessai', 'sed -i \'s/retries: 5/retries: 1/\' site.yml'], ['Rejouer', PB], ['Attendre pour rien', LOCAL + ' -m wait_for -a \'path=/tmp/absent timeout=1\''], ['Attendre un port', LOCAL + ' -m wait_for -a \'port=8080 timeout=1\'']],
    31: [['Changer le message', 'sed -i \'s/Bonjour/Salut/\' message.txt'], ['Perdre le fichier', 'rm message.txt'], ['Rejouer', PB], ['Le nom du poste', calc('lookup(\'ansible.builtin.pipe\', \'hostname\')')], ['Une variable absente', calc('lookup(\'ansible.builtin.env\', \'NOPE\')')]],
    32: [['Retirer la dépendance', 'rm roles/web/meta/main.yml'], ['Perdre le rôle commun', 'rm -r roles/commun'], ['Ne plus fixer le port', 'sed -i \'s/app_port: 9000/autre: 1/\' site.yml'], ['Changer le défaut', 'sed -i \'s/80/8080/\' roles/web/defaults/main.yml'], ['Rejouer', PB]],
    33: [['Une machine à la fois', 'ansible-playbook ordre.yml -f 1'], ['En liberté', 'ansible-playbook libre.yml'], ['Des lots de 2', 'sed -i \'s/serial: 1/serial: 2/\' vagues.yml'], ['Par vagues', 'ansible-playbook vagues.yml'], ['Seulement web2', 'ansible-playbook ordre.yml --limit web2']]
  };
  // Un essai est proposé s'il sait le calculer, et s'il montre quelque chose
  function worth(cmd, state) {
    const r = Sim.run(cmd, state);
    if (!r.sure || !r.acts.length) return false;
    const a = r.acts[r.acts.length - 1];
    if (/^(edit|rm|cat|ssh|write|diff)$/.test(a.k) && (a.bad || a.same || a.k === 'ssh' && a.code)) return false;
    if (/^(sed|rm|rmdir|echo '|echo faux)/.test(cmd) && same(r.state, state)) return false;
    if (a.k === 'vault' && a.bad && a.bad !== 'clef') return false;
    return true;
  }
  function tries(state, ctx) {
    if (ctx.idle && ctx.waiting) return [];
    const list = (TRIES[L.n] || []).filter(([, cmd]) => cmd !== ctx.cmd && worth(cmd, state)).map(([label, cmd]) => ({ label, cmd }));
    // On fait tourner la liste d'une étape à l'autre, pour ne pas proposer toujours les mêmes
    const k = list.length > 4 && !ctx.free ? ctx.i % list.length : 0;
    return [...list.slice(k), ...list.slice(0, k)].slice(0, 4);
  }

  // --- La commande, morceau par morceau ---
  const CMDS = {
    ansible: 'Lance un seul module, une fois, sans écrire de playbook.', 'ansible-playbook': 'Joue un playbook : une suite de tâches, sur des machines choisies.', 'ansible-inventory': 'Montre l\'inventaire tel qu\'Ansible le comprend.', 'ansible-doc': 'Affiche la documentation des modules, sans Internet.', 'ansible-vault': 'Chiffre et déchiffre des fichiers.', 'ansible-galaxy': 'Installe des rôles et des collections.', 'ansible-config': 'Montre la configuration en vigueur.',
    ssh: 'Ouvre une session sur une machine et y lance la commande qui suit.', cat: 'Affiche le contenu d\'un fichier.', ls: 'Liste les fichiers.', tree: 'Dessine les dossiers et leurs fichiers.', echo: 'Écrit un texte.', head: 'Garde le début.', tail: 'Garde la fin.', wc: 'Compte.', grep: 'Garde les lignes qui correspondent au motif.', rm: 'Supprime un fichier, sans passer par Ansible.', rmdir: 'Supprime un dossier vide.', sed: 'Remplace du texte dans un fichier.', diff: 'Compare deux fichiers.', id: 'Affiche l\'identité d\'un compte.', touch: 'Crée un fichier vide.', hostname: 'Donne le nom de la machine.'
  };
  const SIGNS = { '|': 'Envoie la sortie à la commande suivante, au lieu de l\'afficher.', '&&': 'Lance la suite seulement si la première a réussi.', ';': 'Puis lance la suite, dans tous les cas.', '>': 'Écrit la sortie dans ce fichier.', '>>': 'Ajoute la sortie à la fin de ce fichier.', '2>&1': 'Joint les messages d\'erreur à la sortie normale.' };
  const ANS = {
    '-m': 'Le module à lancer : `{v}`.', '-a': 'Les arguments du module.', '-i': 'L\'inventaire à lire : `{v}`.', '-e': 'Donne une variable, plus forte que toutes les autres.', '-l': 'Se limite à ces machines : `{v}`.', '--limit': 'Se limite à ces machines : `{v}`.', '--tags': 'Ne joue que les tâches qui portent ces étiquettes : `{v}`.', '--skip-tags': 'Saute les tâches qui portent ces étiquettes : `{v}`.', '-f': 'Le nombre de machines servies en même temps : {v}.', '--forks': 'Le nombre de machines servies en même temps : {v}.', '--vault-password-file': 'Le fichier qui contient le mot de passe du coffre : `{v}`.', '--host': 'Les variables de cette machine : `{v}`.', '--become-user': 'Le compte à prendre : `{v}`.',
    '-b': 'Prend les droits de `root` avec `sudo`.', '--become': 'Prend les droits de `root` avec `sudo`.', '--check': 'Simule : dit ce qui changerait, sans rien modifier.', '--diff': 'Montre les lignes ajoutées et retirées.', '--syntax-check': 'Vérifie l\'écriture du playbook, sans contacter de machine.', '--list-hosts': 'Montre qui serait visé, sans rien exécuter.', '--list-tasks': 'Montre les tâches, sans rien exécuter.', '--list-tags': 'Montre les étiquettes, sans rien exécuter.', '--graph': 'Dessine les groupes et leurs machines.', '--vars': 'Montre aussi les variables.', '--version': 'Donne la version installée.', '--only-changed': 'Tait les réglages laissés à leur valeur par défaut.', '--list': 'Donne tout l\'inventaire, en JSON.', '-r': 'Le fichier qui liste les collections voulues : `{v}`.', '-v': 'En dit plus : la réponse complète de chaque module.', '-o': 'Une seule ligne par machine.'
  };
  const OPTS = {
    'ansible-doc': { '-l': 'Liste les modules au lieu d\'en décrire un.', '-t': 'Le type de greffon : `{v}`.', '-s': 'Montre un court exemple à recopier.' },
    head: { '-n': 'Le nombre de lignes à garder : {v}.' }, tail: { '-n': 'Le nombre de lignes à garder : {v}.' }, wc: { '-l': 'Compte les lignes.', '-w': 'Compte les mots.', '-c': 'Compte les octets.' }, ls: { '-l': 'Donne les détails : droits, propriétaire, taille.', '-a': 'Montre aussi les fichiers cachés.', '-R': 'Descend dans les sous-dossiers.' },
    grep: { '-c': 'Affiche seulement le nombre de lignes trouvées.', '-E': 'Le motif est une expression étendue : `|` y signifie « ou ».', '-i': 'Ne distingue pas majuscules et minuscules.', '-v': 'Garde les lignes qui ne correspondent pas.' }, sed: { '-i': 'Modifie le fichier sur place.' }, rm: { '-r': 'Supprime le dossier et tout son contenu.', '-f': 'Ne se plaint pas si le fichier n\'existe pas.', '-rf': 'Supprime le dossier et tout son contenu, sans question.' }
  };
  const TAKES = /^(-m|-a|-i|-e|-l|--limit|--tags|--skip-tags|-f|--forks|--vault-password-file|--host|-r|-t|--become-user)$/;
  const MODS = { ping: 'Vérifie la connexion et Python. Ne modifie rien.', copy: 'Dépose un fichier ou un texte.', file: 'Gère un fichier ou un dossier : présence, droits.', command: 'Lance une commande, sans shell.', shell: 'Lance une commande dans un shell : tubes et redirections marchent.', lineinfile: 'Garantit la présence d\'une ligne dans un fichier.', stat: 'Regarde si un chemin existe, et ce que c\'est.', setup: 'Collecte les faits de la machine.', debug: 'Affiche un message ou une variable.', wait_for: 'Attend un fichier ou un port.', user: 'Gère un compte.', apt: 'Gère les paquets Debian et Ubuntu.' };
  const strip = w => w.replace(/^(['"])([\s\S]*)\1$/, '$2');
  // Découpe la commande sans perdre un caractère ; un point-virgule collé reste collé
  function split(cmd) { const out = []; let cur = '', quote = ''; for (const c of cmd) { if (quote) { cur += c; if (c === quote) quote = ''; } else if (c === '"' || c === '\'') { quote = c; cur += c; } else if (c === ' ') { if (cur) out.push(cur); cur = ''; } else cur += c; } if (cur) out.push(cur); return out; }
  function dropFor(text, ctx) {
    if (!ctx.cmd || !/^(--check|--diff|--limit|--tags|--skip-tags|-e|-b|--become|--vault-password-file|-f|--vars|-i|--only-changed)/.test(text)) return undefined;
    const cmd = ctx.cmd.replace(' ' + text, '').replace(/\s+/g, ' ').trim();
    if (cmd === ctx.cmd || !worth(cmd, ctx.before)) return undefined;
    const r = simulate(cmd, ctx.before);
    return r.out.join() !== ctx.out.join() ? { cmd, before: ctx.before, after: r.after, out: r.out } : undefined;
  }
  const PATTERN = v => (v === 'all' ? 'Toutes les machines de l\'inventaire.' : v === 'localhost' ? 'Ton propre poste.' : /:&/.test(v) ? '`:&` : les machines présentes dans les deux groupes.' : /:!/.test(v) ? '`:!` : le premier groupe, sans les machines du second.' : /\*/.test(v) ? '`*` remplace n\'importe quelle suite de lettres.' : /[:,]/.test(v) ? 'Plusieurs noms réunis.' : `La machine ou le groupe visé : \`${v}\`.`);
  function plain(w, name, n) {
    const v = strip(w);
    if (name === 'ansible') return PATTERN(v);
    if (name === 'ansible-playbook') return 'Le playbook à jouer.';
    if (name === 'ansible-doc') return 'Le module à décrire.';
    if (name === 'ansible-vault') return { view: 'Déchiffre à l\'écran, sans toucher au fichier.', encrypt: 'Chiffre le fichier sur place.', decrypt: 'Remet le fichier en clair.', create: 'Crée un fichier chiffré.', rekey: 'Change le mot de passe.' }[v] || `Le fichier concerné, \`${v}\`.`;
    if (name === 'ansible-galaxy') return { collection: 'On parle de collections : des lots de modules.', role: 'On parle de rôles.', install: 'Télécharge et range sur ton poste.', list: 'Montre ce qui est installé.', init: 'Crée le squelette.' }[v] || `Le nom concerné, \`${v}\`.`;
    if (name === 'ansible-config') return { dump: 'Écrit tous les réglages et leur origine.' }[v] || '';
    if (name === 'ssh') return n ? 'La commande lancée là-bas.' : 'La machine où aller.';
    if (name === 'grep') return n ? 'Le fichier où chercher.' : 'Le motif cherché.';
    if (name === 'sed') return n ? 'Le fichier à modifier.' : /\/d$/.test(v) ? 'Efface les lignes qui correspondent.' : 'Le remplacement : `s/ancien/nouveau/`.';
    if (name === 'echo') return v.includes('$?') ? 'Le texte à écrire. `$?` est le code de retour de la commande précédente.' : 'Le texte à écrire.';
    if (name === 'id') return 'Le compte cherché.';
    return /[./]/.test(v) || /^(cat|rm|rmdir|tree|ls|diff|touch)$/.test(name) ? 'Le fichier ou le dossier concerné.' : '';
  }
  function words(cmd, ctx) {
    const raw = split(cmd), out = [];
    let name = '', n = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = raw[i], end = w.endsWith(';') && w.length > 1, b = end ? w.slice(0, -1) : w, tail = end ? ' Le `;` enchaîne sur la suite.' : '', reset = () => { name = ''; n = 0; };
      if (b === '>' || b === '>>') { const t = raw[++i] || '', z = t.replace(/;$/, ''); out.push({ text: `${w} ${t}`, short: b, help: z === '/dev/null' ? 'Jette la sortie : `/dev/null` est un puits sans fond.' : SIGNS[b].replace('ce fichier', `\`${z}\``) }); if (t.endsWith(';')) reset(); continue; }
      if (SIGNS[b]) { out.push({ text: w, help: SIGNS[b] + tail }); if (b !== '2>&1') reset(); continue; }
      if (!name) {
        const e = /^([A-Z_]+)=(.*)/.exec(b);
        if (e) { out.push({ text: w, short: e[1], help: `Une variable d'environnement, plus forte que \`ansible.cfg\`. Elle ne vaut que pour cette commande.` }); continue; }
        name = b; out.push({ text: w, help: (CMDS[b] || 'Une commande.') + tail }); if (end) reset();
        continue;
      }
      if (name === 'ssh' && n) { const rest = raw.slice(i); out.push({ text: rest.join(' '), help: 'La commande lancée là-bas.' }); break; }
      const O = { ...(/^ansible/.test(name) ? ANS : {}), ...(OPTS[name] || {}) }, eq = /^(--[\w-]+)=(.+)$/.exec(b), key = eq ? eq[1] : b;
      let text = w, help = O[key] || '', short, v = eq ? strip(eq[2]) : '';
      if (!eq && O[key] && (TAKES.test(b) && /^ansible/.test(name) || /\{v\}/.test(O[key])) && raw[i + 1]) { text = `${w} ${raw[++i]}`; v = strip(raw[i]); short = b; } else if (/^-(n)?\d+$/.test(b) && /^(head|tail)$/.test(name)) { help = `Garde ${b.replace(/\D/g, '')} lignes.`; } else if (/^-[A-Z]\d+$/.test(b) && name === 'grep') help = `Garde aussi ${b.slice(2)} lignes ${b[1] === 'A' ? 'après' : b[1] === 'B' ? 'avant' : 'autour de'} chaque ligne trouvée.`;
      if (key === '-m' && MODS[v.replace(/^ansible\.\w+\./, '')]) help = `Le module \`${v}\`. ${MODS[v.replace(/^ansible\.\w+\./, '')]}`;
      if (key === '-a' && !raw.some(x => x === '-m')) help = 'Sans `-m`, Ansible prend le module `command` : voici la commande à lancer là-bas.';
      if (key === '-e' && !/[={]/.test(v)) help = 'Donne des variables, plus fortes que toutes les autres.';
      help = help.replace('{v}', v);
      const hint = help || plain(b, name, n);
      if (!help) n++;
      out.push({ text, short, help: (hint + (hint ? tail : tail.trim())).trim(), drop: help ? dropFor(text, ctx) : undefined });
      if (end) reset();
    }
    return out.map(w => { ['help', 'drop', 'short'].forEach(k => { if (!w[k]) delete w[k]; }); return w; });
  }

  // --- Les fiches ---
  const FILES = [[/^inventaire|^hotes/, 'L\'inventaire : la liste des machines, rangées par groupes.'], [/^ansible\.cfg$/, 'Les réglages d\'Ansible pour ce projet. Il est lu si tu es dans ce dossier.'], [/^group_vars\//, 'Les variables d\'un groupe. Le nom du fichier est celui du groupe.'], [/^host_vars\//, 'Les variables d\'une seule machine : elles l\'emportent sur celles du groupe.'], [/tasks\/main/, 'Les tâches du rôle, jouées dans l\'ordre.'], [/defaults\/main/, 'Les valeurs par défaut du rôle : les plus faibles de toutes.'], [/meta\/main/, 'La fiche du rôle : ses dépendances.'], [/\.j2$/, 'Un modèle Jinja2 : un texte avec des trous, remplis au moment de l\'envoi.'], [/^requirements/, 'Les collections dont le projet a besoin.'], [/pass/, 'Le mot de passe du coffre. Ce fichier ne se commite jamais.'], [/^taches\//, 'Des tâches rangées à part, appelées depuis le playbook.'], [/^secrets/, 'Des variables confidentielles.'], [/\.yml$/, 'Un playbook : qui viser, et quelles tâches jouer.']];
  const KINDS = { fichier: 'Un vrai fichier sur cette machine.', dossier: 'Un dossier sur cette machine.', paquet: 'Un paquet installé par `apt`.', compte: 'Un compte du système.', groupe: 'Un groupe d\'utilisateurs.' };
  function info(id, film, end) {
    const S = film.world, A = end ? S.after : S.before, [k, h] = id.split(':'), n = id.slice(k.length + 1), acts = [];
    const add = (label, cmd) => { if (end && acts.length < 2 && worth(cmd, A)) acts.push({ label, cmd }); };
    if (k === 'fi' || k === 'lk') {
      const locked = (A.vault || {})[n];
      if (/^(site|ordre|libre|vagues)\.yml$/.test(n)) { add('Le jouer', 'ansible-playbook ' + n); add('Vérifier la syntaxe', `ansible-playbook ${n} --syntax-check`); }
      if (/inventaire/.test(n)) add('Le voir en arbre', 'ansible-inventory --graph');
      if (/host_vars|group_vars/.test(n)) add('Le supprimer', 'rm ' + n);
      return { title: n, text: (FILES.find(f => f[0].test(n)) || [0, 'Un fichier du projet.'])[1] + (locked ? ' Il est chiffré : illisible sans la clé.' : ''), code: 'cat ' + n, tries: acts };
    }
    if (k === 'vm') {
      const M = A.m[h];
      if (!M) return { title: h, text: 'Elle est écrite dans l\'inventaire, mais aucune machine ne répond à ce nom. Ansible la dira `UNREACHABLE`.', code: `ansible ${h} -m ping` };
      add('La joindre', `ansible ${h} -m ping`); if (h !== POSTE) add('Son nom', `ansible ${h} -a hostname`);
      return { title: h === POSTE ? 'Ton poste' : h, text: h === POSTE ? 'La machine où Ansible est installé. Sous le nom `localhost`, elle se gère comme les autres, sans SSH.' : 'Une machine gérée. Il lui faut SSH et Python, rien d\'autre : aucun agent Ansible n\'y tourne.', code: `ansible ${h} -m ping`, tries: acts };
    }
    if (k === 'on') {
      const d = S.data.get(id).now, p = d.n, M = A.m[h], here = M && (d.kind === 'fichier' || d.kind === 'dossier' ? M.fs[p] : true), see = h === POSTE ? 'cat ' + p : `ssh ${h} cat ${p}`;
      if (here && d.kind === 'fichier') { add('Le lire', see); add('Le supprimer à la main', h === POSTE ? 'rm ' + p : `ssh ${h} rm ${p}`); }
      return { title: p, text: `${KINDS[d.kind]}${d.mode ? ` Droits \`${d.mode}\`, propriétaire \`${d.own}\`.` : d.g ? ` Membre de \`${d.g}\`.` : ''}${here ? '' : ' Il n\'existe pas à cet instant.'}`, code: d.kind === 'fichier' ? see : d.kind === 'dossier' ? (h === POSTE ? '' : `ssh ${h} `) + 'ls ' + p : d.kind === 'compte' ? 'id ' + p : `ansible ${h} -m setup`, tries: acts };
    }
    if (k === 'co') return { title: 'La collection ' + n, text: 'Un lot de modules, installé sur ton poste. Ses modules s\'appellent avec leur nom complet.', code: 'ansible-galaxy collection list' };
    if (k === 'gp') { const g = n === 'ungrouped' ? 'ungrouped' : n; add('Qui en fait partie ?', `ansible ${g} --list-hosts`); add('Joindre le groupe', `ansible ${g} -m ping`); return { title: n === 'ungrouped' ? 'Sans groupe' : 'Le groupe ' + n, text: n === 'ungrouped' ? 'Des machines de l\'inventaire qui ne sont dans aucun groupe.' : 'Un groupe de l\'inventaire. Le nommer, c\'est viser toutes ses machines d\'un coup.', code: `ansible ${g} --list-hosts`, tries: acts }; }
    const p = film.panels[0], b = film.boards[film.boards.length - 1];
    return {
      cli: { title: 'Ton terminal', text: 'Tu y tapes les commandes. Ansible s\'exécute ici, sur ton poste.', code: 'ansible --version' },
      core: { title: 'Ansible', text: 'Il lit ton projet, prépare un petit programme par tâche, l\'envoie aux machines par SSH, lit la réponse, puis efface tout.', code: 'ansible --version' },
      code: { title: 'Ton projet', text: 'De simples fichiers texte : l\'inventaire dit où agir, le playbook dit quoi obtenir.', code: 'ls' },
      panel: { title: p.title, text: 'Le contenu du fichier ouvert. S\'il est long, seules les lignes utiles sont montrées.', code: 'cat ' + p.title },
      reg: { title: 'Ansible Galaxy', text: 'Le catalogue public des rôles et des collections. On y télécharge des modules en plus.', code: 'ansible-galaxy collection install' },
      board: { title: b ? b.title : 'Le tableau', text: b && b.cols ? 'Une ligne par tâche, une colonne par machine. `ok` : déjà bon. `changed` : modifié. `skip` : sautée.' : 'Le détail du raisonnement d\'Ansible à cette étape.', code: 'ansible-playbook site.yml' }
    }[id] || null;
  }

  // La place des objets dépend de la commande : chaque film a son propre plan
  let geo = null;
  const decor = { film: ctx => { const f = AnsFilms.film(ctx, L); geo = f.geo; return f; }, draw: AnsWorld.draw, view: AnsWorld.view, spot: id => geo.spot(id), info, words, tries, simulate };
  const player = root && Scene3d.createPlayer(root, decor, hooks);

  // Le contexte d'une étape. waiting : la commande n'est pas encore tapée
  function context(i, waiting) {
    const s = lesson.steps[i], before = beforeOf(i);
    if (waiting) return { i, cmd: null, out: [], before, after: before, idle: true, waiting: true };
    return { i, cmd: s.cmd || null, out: s.out || [], before, after: s.state, idle: !s.cmd };
  }

  return {
    live: true, decor, context, player,
    // mode : 'wait' (commande à taper), 'play' (joue le film), 'end' (étape déjà vue)
    step(i, mode, typed) { player.show({ ...context(i, mode === 'wait'), shown: typed }, mode === 'play' && !sceneMotionOff() ? 'play' : 'end'); },
    stop() { if (player) player.stop(); }
  };
}
