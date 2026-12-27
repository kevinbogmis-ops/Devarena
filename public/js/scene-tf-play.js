// ==========================================================================
// DEVARENA - SCÈNE VIVANTE TERRAFORM : CE QUE L'APPRENANT PEUT TOUCHER
// Fiches des objets, explication des morceaux de la commande, essais libres.
// Les essais sont joués par le petit Terraform de la page (scene-tf-sim.js) sur une copie de l'état :
// la leçon ne bouge pas, et rien ne sort du navigateur. Un essai qu'il ne sait pas calculer n'est jamais proposé.
// Dépend de scene3d.js, scene-tf-hcl.js, scene-tf-sim.js, scene-tf.js et scene-tf-films.js.
// ==========================================================================

function createTfScene(root, lesson, hooks = {}) {
  const Sim = TfSim, L = TfWorld.plan(lesson);
  const beforeOf = i => (i > 0 ? lesson.steps[i - 1].state : lesson.steps[0].state.was || lesson.steps[0].state);
  const change = (a, b) => { const k = s => JSON.stringify([s.files, s.real, s.tf, s.ws, s.got, s.where, s.plan]); return k(a) !== k(b); };

  // --- Essais libres ---
  function simulate(cmd, state) {
    const r = Sim.run(cmd, state);
    return { after: r.state, out: Sim.trim(r.out), sure: r.sure, code: r.code };
  }
  const calc = e => `echo '${e}' | terraform console`, PLAN = 'terraform plan', APPLY = 'terraform apply -auto-approve', KILL = 'terraform destroy -auto-approve', INIT = 'terraform init';
  // Par leçon : [libellé, commande]
  const TRIES = {
    1: [['Un plan sans init', PLAN], ['Installer le provider', INIT], ['Le code est-il valide ?', 'terraform validate'], ['Quels providers ?', 'terraform providers']],
    2: [['Changer le contenu', 'sed -i \'s/Bonjour/Salut/\' main.tf'], ['Supprimer le fichier à la main', 'rm bonjour.txt'], ['Le plan', PLAN], ['Appliquer', APPLY], ['Tout détruire', KILL]],
    3: [['Une faute de frappe', 'sed -i \'s/pet.nom.id/pet.nme.id/\' main.tf'], ['Le code est-il valide ?', 'terraform validate'], ['Le plan', PLAN], ['Appliquer', APPLY], ['Un autre nom au hasard', APPLY + ' -replace=random_pet.nom']],
    4: [['Changer le nom du fichier', 'sed -i \'s/bonjour.txt/salut.txt/\' main.tf'], ['Le plan', PLAN], ['Appliquer', APPLY], ['Que connaît l\'état ?', 'terraform state list'], ['Tout détruire', KILL]],
    5: [['Oublier la ressource', 'terraform state rm local_file.bonjour'], ['Le plan', PLAN], ['Combien de lignes ?', 'wc -l terraform.tfstate'], ['Sauvegarder l\'état', 'terraform state pull > sauvegarde.json']],
    6: [['Une version impossible', 'sed -i \'s/~> 2.5/~> 3.0/\' main.tf'], ['Installer', INIT], ['Monter de version', INIT + ' -upgrade'], ['Appliquer', APPLY], ['Le plan', PLAN]],
    7: [['Avec staging', PLAN + ' -var="environnement=staging"'], ['Appliquer', APPLY], ['Changer le défaut', 'sed -i \'s/"dev"/"local"/\' main.tf'], ['Le plan', PLAN]],
    8: [['Une taille de 0', PLAN + ' -var="taille=0"'], ['Une taille de 5', PLAN + ' -var="taille=5"'], ['Le texte "4"', PLAN + ' -var="taille=4"'], ['Trois régions', PLAN + ' -var=\'regions=["a", "b", "c"]\'']],
    9: [['La sortie sensible en JSON', 'terraform output -json mot_de_passe'], ['Un autre nom', APPLY + ' -replace=random_pet.serveur'], ['Que connaît l\'état ?', 'terraform state list'], ['Le nom, sans guillemets', 'terraform output -raw nom_serveur']],
    10: [['En majuscules', calc('upper(local.prefixe)')], ['Compter les étiquettes', calc('length(local.tags)')], ['Passer en dev', 'sed -i \'s/default = "prod"/default = "dev"/\' main.tf'], ['Combien de copies ?', calc('local.replicas')], ['Une addition', calc('local.replicas + 2')]],
    11: [['Ajouter david', 'sed -i \'s/"carol"/"carol", "david"/\' main.tf'], ['Un seul numéro', 'sed -i \'s/count    = 2/count    = 1/\' main.tf'], ['Le plan', PLAN], ['Appliquer', APPLY], ['Que connaît l\'état ?', 'terraform state list']],
    12: [['Le fichier externe disparaît', 'rm externe.txt'], ['Le fichier externe change', 'sed -i \'s/équipe/personne/\' externe.txt'], ['Le plan', PLAN], ['Appliquer', APPLY]],
    13: [['Changer base', 'sed -i \'s/base.txt/socle.txt/\' main.tf'], ['Le plan', PLAN], ['Tout appliquer', APPLY], ['Le graphe', 'terraform graph | grep -- \'->\'']],
    14: [['Nouvelle version, sans -replace', APPLY + ' -var="version_appli=3.0"'], ['Le journal', 'cat deploiement.log'], ['Supprimer le journal', 'rm deploiement.log'], ['Le plan', PLAN]],
    15: [['Changer une entrée', 'sed -i \'s/Bienvenue/Lisez-moi/\' main.tf'], ['Le plan', PLAN], ['Appliquer', APPLY], ['Les sorties', 'terraform output'], ['Tout détruire', KILL]],
    16: [['Installer', INIT], ['Oublier une variable', 'rm variables.tf'], ['Le code est-il valide ?', 'terraform validate'], ['Le plan', PLAN], ['Appliquer', APPLY]],
    17: [['Les noms en longueurs', calc('[for n in local.noms : length(n)]')], ['Les serveurs privés', calc('[for nom, s in local.serveurs : nom if !s.public]')], ['Tous les ports', calc('[for s in local.serveurs : s.port]')], ['Coller les noms', calc('join(", ", local.noms)')]],
    18: [['Déménager sans le dire', INIT], ['Déménager l\'état', INIT + ' -migrate-state -force-copy'], ['Le plan', PLAN], ['Que connaît l\'état ?', 'terraform state list']],
    19: [['Un workspace test', 'terraform workspace new test'], ['Aller dans prod', 'terraform workspace select prod'], ['Le plan ici', PLAN], ['Appliquer ici', APPLY], ['Que connaît cet état ?', 'terraform state list'], ['La liste', 'terraform workspace list']],
    20: [['Renommer dans l\'état', 'terraform state mv local_file.ancien local_file.nouveau'], ['Le plan', PLAN], ['Appliquer', APPLY], ['Que connaît l\'état ?', 'terraform state list']],
    21: [['Appliquer sans importer', APPLY], ['Importer', 'terraform import random_id.existant p-9hUg'], ['Le plan', PLAN], ['5 octets au lieu de 4', 'sed -i \'s/byte_length = 4/byte_length = 5/\' main.tf']],
    22: [['Modifier à la main', 'sed -i \'s/8080/9090/\' config.txt'], ['Supprimer à la main', 'rm config.txt'], ['Le plan', PLAN], ['Seulement constater', PLAN + ' -refresh-only'], ['Appliquer', APPLY]],
    23: [['Un plan de destruction', PLAN + ' -destroy -out=tfplan'], ['Appliquer le plan', 'terraform apply tfplan'], ['Changer le code', 'sed -i \'s/mensuel/annuel/\' main.tf'], ['Un nouveau plan', PLAN + ' -out=tfplan'], ['Appliquer sans plan', APPLY]],
    24: [['Une taille de 0', PLAN + ' -var="taille=0"'], ['Passer à 7', 'sed -i \'s/default = [0-9]/default = 7/\' main.tf'], ['Revenir à 3', 'sed -i \'s/default = [0-9]/default = 3/\' main.tf'], ['Les tests', 'terraform test'], ['Appliquer', APPLY]],
    25: [['Oublier le mot de passe', PLAN + ' -input=false'], ['Un autre secret', 'TF_VAR_mot_de_passe=soleil42 ' + APPLY], ['Le chercher dans l\'état', 'grep -c soleil42 terraform.tfstate'], ['Relire l\'état', 'terraform state show terraform_data.trace']],
    26: [['Mal aligner le code', 'sed -i \'s/content  =/content =/\' main.tf'], ['Vérifier la mise en forme', 'terraform fmt -check; echo "code : $?"'], ['La corriger', 'terraform fmt'], ['Changer la version', 'sed -i \'s/v1/v2/\' main.tf'], ['Y a-t-il des changements ?', PLAN + ' -detailed-exitcode > /dev/null; echo "code : $?"']],
    27: [['Remplacer le fichier protégé', APPLY + ' -replace=local_file.important'], ['Retirer la protection', 'sed -i \'s/prevent_destroy = true/prevent_destroy = false/\' main.tf'], ['Tout détruire', KILL], ['Le plan avec v3', PLAN + ' -var message=v3'], ['Appliquer', APPLY]],
    28: [['Appliquer en dev', APPLY], ['Appliquer en prod', APPLY + ' -var environnement=prod'], ['Un autre nom', PLAN + ' -var environnement=test'], ['La taille retenue', calc('local.taille')], ['Une clé qui existe', calc('try(local.config.env, "aucune")')]],
    29: [['Dans l\'autre sens', calc('merge(local.extra, local.base)')], ['Une clé connue', calc('lookup(local.ports, "web", 5432)')], ['Trier', calc('sort(local.noms)')], ['Compter', calc('length(local.noms)')], ['Les clés', calc('keys(local.ports)')]],
    30: [['Ajouter web3', 'sed -i \'s/"web2"/"web2", "web3"/\' main.tf'], ['Passer en prod', 'sed -i \'s/"dev"/"prod"/g\' main.tf'], ['Le plan', PLAN], ['Appliquer', APPLY], ['Sur cinq chiffres', calc('format("%s-%05d", "web", 7)')]],
    31: [['Le plan complet', PLAN], ['Oublier a', 'terraform state rm local_file.a'], ['Tout appliquer', APPLY], ['Sauvegarder l\'état', 'terraform state pull > sauvegarde.json'], ['Ouvrir le tiroir b', 'terraform state show local_file.b']],
    32: [['Appliquer avec 2', APPLY + ' -var taille=2'], ['Avec 3', PLAN + ' -var taille=3'], ['Tolérer 10', 'sed -i \'s/<= 3/<= 10/\' main.tf'], ['Le plan', PLAN], ['La sortie seule', 'terraform output -raw chemin']]
  };
  // Un essai est proposé s'il sait le calculer, et s'il montre quelque chose
  function worth(cmd, state) {
    const r = Sim.run(cmd, state);
    if (!r.sure || !r.acts.length) return false;
    const a = r.acts[r.acts.length - 1];
    if (r.acts.some(x => x.bad && x.k !== 'ws' && x.k !== 'fmt') || a.k === 'edit' && a.same) return false;
    if (/^terraform state (rm|mv|show)|^terraform workspace new/.test(cmd) && r.code) return false;
    if (/^terraform workspace select/.test(cmd) && !r.code && !change(r.state, state)) return false;
    if (a.k === 'init' && !r.code && !a.got.length && !a.move && !(a.mods || []).length) return false;
    if (/^terraform destroy/.test(cmd) && a.k === 'apply' && !a.done.length) return false;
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
  const SUB = {
    version: 'Donne la version installée.', init: 'Prépare le dossier : télécharge les providers et les modules, règle l\'emplacement de l\'état.', plan: 'Montre ce qui changerait, sans rien toucher.', apply: 'Calcule le plan, puis l\'exécute.', destroy: 'Détruit tout ce que l\'état connaît.', validate: 'Vérifie que le code est cohérent, sans regarder la réalité.', fmt: 'Remet les fichiers au format officiel.', show: 'Affiche l\'état, ou un plan enregistré.', output: 'Affiche les sorties gardées dans l\'état.', console: 'Calcule une expression, sans rien créer.', graph: 'Écrit les dépendances entre ressources.', providers: 'Liste les providers demandés par le code.', test: 'Joue les scénarios des fichiers `.tftest.hcl`.', import: 'Rattache un objet existant à une ressource du code.',
    'state list': 'Liste les ressources connues de l\'état.', 'state show': 'Ouvre un tiroir de l\'état.', 'state rm': 'Oublie une ressource, sans détruire l\'objet.', 'state mv': 'Change l\'adresse d\'une ressource dans l\'état.', 'state pull': 'Écrit l\'état entier sur la sortie.', 'workspace list': 'Liste les états de ce code. `*` marque celui en service.', 'workspace new': 'Crée un état vide et s\'y place.', 'workspace select': 'Passe à un autre état.', 'workspace show': 'Dit quel état est en service.'
  };
  const CMDS = { terraform: 'Compare ton code, l\'état et la réalité.', cat: 'Affiche le contenu d\'un fichier.', ls: 'Liste les fichiers du dossier.', tree: 'Dessine les dossiers et leurs fichiers.', echo: 'Écrit un texte.', head: 'Garde le début.', tail: 'Garde la fin.', wc: 'Compte.', grep: 'Garde les lignes qui correspondent au motif.', jq: 'Filtre du JSON.', rm: 'Supprime un fichier, sans passer par Terraform.', sed: 'Remplace du texte dans un fichier.' };
  const SIGNS = { '|': 'Envoie la sortie à la commande suivante, au lieu de l\'afficher.', '&&': 'Lance la suite seulement si la première a réussi.', ';': 'Puis lance la suite, dans tous les cas.', '>': 'Écrit la sortie dans ce fichier.', '>>': 'Ajoute la sortie à la fin de ce fichier.', '2>&1': 'Joint les messages d\'erreur à la sortie normale.' };
  const OPTS = {
    terraform: { '-auto-approve': 'Applique sans demander `yes`. Pratique pour s\'entraîner, à éviter en production.', '-refresh-only': 'Met seulement l\'état d\'accord avec la réalité, sans rien créer ni détruire.', '-destroy': 'Prépare un plan de destruction.', '-raw': 'La valeur nue, sans guillemets.', '-json': 'En JSON, pour un autre programme.', '-check': 'Vérifie sans réécrire. Le code de retour dit si tout est au format.', '-recursive': 'Descend aussi dans les sous-dossiers.', '-migrate-state': 'Autorise le déplacement de l\'état vers le nouvel emplacement.', '-force-copy': 'Répond oui d\'avance à la copie de l\'état.', '-upgrade': 'Cherche les versions les plus récentes permises, et réécrit le verrou.', '-input=false': 'Ne pose aucune question : si une valeur manque, c\'est une erreur.', '-detailed-exitcode': 'Le code de retour distingue « rien à faire » (0), « erreur » (1) et « des changements » (2).' },
    head: { '-n': 'Le nombre de lignes à garder : {v}.' }, tail: { '-n': 'Le nombre de lignes à garder : {v}.' }, wc: { '-c': 'Compte les octets.', '-l': 'Compte les lignes.' }, ls: { '-a': 'Montre aussi les fichiers dont le nom commence par un point.' },
    grep: { '-c': 'Affiche seulement le nombre de lignes trouvées.', '-E': 'Le motif est une expression étendue : `|` y signifie « ou ».', '--': 'Fin des options : la suite est le motif, même s\'il commence par un tiret.' }, jq: { '-c': 'Écrit chaque résultat sur une seule ligne.', '-r': 'Écrit les textes sans guillemets.' }, sed: { '-i': 'Modifie le fichier sur place.' }
  };
  const strip = w => w.replace(/^(['"])([\s\S]*)\1$/, '$2').replace(/^(-var=)(['"])([\s\S]*)\2$/, '$1$3');
  // Découpe la commande sans perdre un caractère ; un point-virgule collé reste collé
  function split(cmd) { const out = []; let cur = '', quote = ''; for (const c of cmd) { if (quote) { cur += c; if (c === quote) quote = ''; } else if (c === '"' || c === '\'') { quote = c; cur += c; } else if (c === ' ') { if (cur) out.push(cur); cur = ''; } else cur += c; } if (cur) out.push(cur); return out; }
  function dropFor(text, ctx) {
    if (!ctx.cmd || /^-(auto-approve|raw|json|i|E|c|r|n|-)/.test(text)) return undefined;
    const cmd = ctx.cmd.replace(' ' + text, '').replace(/\s+/g, ' ').trim();
    if (cmd === ctx.cmd || !worth(cmd, ctx.before)) return undefined;
    const r = simulate(cmd, ctx.before);
    return r.out.join() !== ctx.out.join() ? { cmd, before: ctx.before, after: r.after, out: r.out } : undefined;
  }
  function plain(w, name, sub) {
    const v = strip(w);
    if (name === 'grep') return 'Le motif cherché.';
    if (name === 'jq') return 'Le filtre : ce qu\'on veut garder du JSON.';
    if (name === 'sed') return 'Le remplacement : `s/ancien/nouveau/`.';
    if (name === 'echo') return v.includes('$?') ? 'Le texte à écrire. `$?` est le code de retour de la commande précédente.' : 'Le texte à écrire.';
    if (sub === 'apply') return `Le plan enregistré à exécuter, \`${v}\`.`;
    if (sub === 'show') return `Le plan enregistré à relire, \`${v}\`.`;
    if (sub === 'output') return `Le nom de la sortie, \`${v}\`.`;
    if (/^workspace/.test(sub)) return `Le nom du workspace, \`${v}\`.`;
    if (sub === 'import' && !/\w\.\w/.test(v)) return 'L\'identifiant de l\'objet réel.';
    if (/\w\.\w+$/.test(v) && (/^state/.test(sub) || sub === 'import')) return 'L\'adresse de la ressource : son type, puis son nom.';
    return /\.|^[a-z]+$/.test(v) ? 'Le fichier ou le dossier concerné.' : '';
  }
  function words(cmd, ctx) {
    const raw = split(cmd), out = [];
    let name = '', sub = '';
    for (let i = 0; i < raw.length; i++) {
      const w = raw[i], end = w.endsWith(';') && w.length > 1, b = end ? w.slice(0, -1) : w, tail = end ? ' Le `;` enchaîne sur la suite.' : '', reset = () => { name = ''; sub = ''; };
      if (b === '>' || b === '>>') { const t = raw[++i] || '', z = t.replace(/;$/, ''); out.push({ text: `${w} ${t}`, short: b, help: z === '/dev/null' ? 'Jette la sortie : `/dev/null` est un puits sans fond.' : SIGNS[b].replace('ce fichier', `\`${z}\``) }); if (t.endsWith(';')) reset(); continue; }
      if (SIGNS[b]) { out.push({ text: w, help: SIGNS[b] + tail }); if (b !== '2>&1') reset(); continue; }
      if (!name) {
        const e = /^TF_VAR_(\w+)=/.exec(b);
        if (e) { out.push({ text: w, short: 'TF_VAR_…', help: `Une variable d'environnement : Terraform s'en sert pour \`var.${e[1]}\`. Elle ne vaut que pour cette commande.` }); continue; }
        name = b;
        if (b === 'terraform' && raw[i + 1]) {
          const two = /^(state|workspace)$/.test(raw[i + 1]), t = raw.slice(i, i + (two ? 3 : 2)), z = t.slice(1).join(' ').replace(/;$/, ''); i += t.length - 1; sub = z;
          out.push({ text: t.join(' '), short: t.join(' ').replace(/;$/, ''), help: (SUB[z] || CMDS.terraform) + (t[t.length - 1].endsWith(';') ? ' Le `;` enchaîne sur la suite.' : '') });
          if (t[t.length - 1].endsWith(';')) reset();
          continue;
        }
        out.push({ text: w, help: (CMDS[b] || 'Une commande.') + tail }); if (end) reset();
        continue;
      }
      const O = OPTS[name] || {}, v = strip(b);
      let text = w, help = O[b] || '', short;
      if (name === 'terraform' && b === '-var') { text = `${w} ${raw[++i]}`; const [n, ...x] = strip(raw[i]).split('='); short = '-var'; help = `Donne à \`var.${n}\` la valeur \`${x.join('=')}\`, plus forte que toutes les autres.`; } else if (/^-var=/.test(v)) { const [n, ...x] = v.slice(5).split('='); short = '-var'; help = `Donne à \`var.${n}\` la valeur \`${x.join('=')}\`, plus forte que toutes les autres.`; } else if (/^-replace=/.test(v)) { short = '-replace'; help = `Détruit puis recrée \`${v.slice(9)}\`, même si rien n'a changé.`; } else if (/^-target=/.test(v)) { short = '-target'; help = `Se limite à \`${v.slice(8)}\` et à ce dont elle a besoin.`; } else if (/^-out=/.test(v)) { short = '-out'; help = `Enregistre le plan dans \`${v.slice(5)}\`, pour appliquer exactement celui-ci.`; } else if (/^-A\d/.test(v)) { help = `Garde aussi les ${v.slice(2)} lignes qui suivent chaque ligne trouvée.`; } else if (b === '-n' && raw[i + 1]) { text = `${w} ${raw[++i]}`; short = '-n'; help = help.replace('{v}', raw[i]); }
      const hint = help || plain(b, name, sub);
      out.push({ text, short, help: (hint + (hint ? tail : tail.trim())).trim(), drop: help ? dropFor(text, ctx) : undefined });
      if (end) reset();
    }
    return out.map(w => { ['help', 'drop', 'short'].forEach(k => { if (!w[k]) delete w[k]; }); return w; });
  }

  // --- Les fiches ---
  const KIND = { local_file: 'Un fichier sur ta machine, géré par le provider `local`.', local_sensitive_file: 'Un fichier au contenu secret : jamais affiché, et lisible par toi seulement.', random_pet: 'Un nom tiré au sort. Il ne vit que dans l\'état.', random_id: 'Quelques octets tirés au sort, pour rendre un nom unique.', random_password: 'Un mot de passe tiré au sort, gardé en clair dans l\'état.', terraform_data: 'Une valeur gardée dans l\'état, sans objet à l\'extérieur.' };
  const FILES = [[/^main\.tf$/, 'Le fichier principal. Son nom est une habitude, pas une obligation.'], [/^modules\//, 'Le code d\'un module : il se réutilise en l\'appelant depuis un autre fichier.'], [/^variables\.tf$/, 'Les entrées du projet.'], [/^outputs\.tf$/, 'Ce que le projet rend.'], [/^versions\.tf$/, 'Les versions attendues de Terraform et des providers.'], [/^backend\.tf$/, 'L\'endroit où ranger l\'état.'], [/tfvars$/, 'Les valeurs données aux variables. Terraform le lit tout seul.'], [/lock/, 'Le verrou des versions, écrit par `init`. Il se commite.'], [/tftest/, 'Des scénarios de test, joués par `terraform test`.'], [/tftpl$/, 'Un modèle de texte, rempli par `templatefile`.'], [/gitignore/, 'Ce que Git doit laisser de côté.']];
  function info(id, film, end) {
    const S = film.world, A = end ? S.after : S.before, [k] = id.split(':'), n = id.slice(k.length + 1), acts = [];
    const add = (label, cmd) => { if (end && acts.length < 2 && worth(cmd, A)) acts.push({ label, cmd }); };
    if (k === 'fi') {
      const d = S.data.get(id).now;
      if (d.bin) { add('L\'appliquer', `terraform apply ${n}`); add('Le relire', `terraform show ${n}`); return { title: n, text: 'Un plan enregistré : la liste exacte des changements relus. Il devient périmé dès que l\'état change.', code: `terraform show ${n}`, tries: acts }; }
      if (/^[^/]+\.tf$/.test(n)) { add('Voir l\'effet', PLAN); add('Vérifier ce code', 'terraform validate'); }
      return { title: n, text: (FILES.find(f => f[0].test(n)) || [0, 'Un fichier du projet.'])[1], code: 'cat ' + n, tries: acts };
    }
    if (k === 're') {
      const d = S.data.get(id).now;
      if (!A.real[n] && !d.p.startsWith('p-')) return { title: n, text: 'Un fichier réel, qui n\'existe pas à cet instant.', code: 'ls' };
      if (A.real[n]) { add('Le supprimer à la main', 'rm ' + n); if (/^[\w=-]/.test(A.real[n].c)) add('Le modifier à la main', `sed -i 's/^/# /' ${n}`); }
      return { title: n, text: d.p === 'p-9hUg' ? 'Un identifiant créé avant Terraform. Pour être géré, il doit être importé.' : d.by === 'tf' ? 'Un vrai fichier, créé par Terraform. Son empreinte est notée dans l\'état : la moindre retouche se verra au prochain plan.' : d.by === 'cmd' ? 'Écrit par une commande `local-exec`. Terraform ne le suit pas : il ne saura pas s\'il disparaît.' : 'Un fichier que Terraform ne gère pas : il ne le modifiera ni ne le supprimera.', code: d.p === 'p-9hUg' ? 'terraform import random_id.existant p-9hUg' : 'cat ' + n, tries: acts };
    }
    if (k === 'st') {
      const a = n.slice(n.indexOf('/') + 1), r = S.data.get(id).now.r, sh = /[["]/.test(a) ? `'${a}'` : a;
      if (n.startsWith(A.ws + '/')) { add('Ouvrir le tiroir', `terraform state show ${sh}`); add('L\'oublier', `terraform state rm ${sh}`); }
      return { title: a, text: `${KIND[r.type]} Ce tiroir relie le code à l'objet réel.`, code: `terraform state show ${sh}`, tries: acts };
    }
    if (k === 'ou') { const [w, o] = n.split('/'), d = S.data.get(id).now.o; if (w === A.ws) add('La lire', `terraform output -json ${o}`); return { title: 'Sortie ' + o, text: d.hot ? 'Une sortie sensible : masquée à l\'écran, mais en clair dans l\'état.' : 'Une valeur rendue par le projet, calculée au dernier `apply`.', code: 'terraform output ' + o, tries: acts }; }
    if (k === 'ws') { if (n !== A.ws) add('Y aller', 'terraform workspace select ' + n); add('Que contient-il ?', 'terraform state list'); const c = (A.tf[n] || { res: [] }).res.length; return { title: G(n), text: `Le fichier où Terraform note ce qu'il a créé. ${c ? `Il connaît ${c} ressource${c > 1 ? 's' : ''}.` : 'Il est vide.'}${n === A.ws ? '' : ' Un autre workspace est en service.'}`, code: 'terraform state list', tries: acts }; }
    if (k === 'pv') return { title: 'Le provider ' + n, text: n === 'local' ? 'Il sait créer, relire et supprimer des fichiers sur ta machine. D\'autres providers font de même avec AWS, Azure ou Kubernetes.' : 'Il tire des valeurs au sort : noms, identifiants, mots de passe. Rien n\'est créé dehors.', code: 'terraform providers' };
    return {
      cli: { title: 'Ton terminal', text: 'Tu y tapes les commandes. Terraform s\'exécute sur ta machine : aucun serveur n\'est nécessaire.', code: 'terraform version' },
      core: { title: 'Terraform', text: 'Il lit le code, relit l\'état et la réalité, puis calcule la différence. Pour agir, il passe toujours par un provider.', code: 'terraform version' },
      code: { title: 'Ton code', text: 'Ce que tu veux obtenir. Terraform lit tous les fichiers `.tf` du dossier, comme s\'ils n\'en faisaient qu\'un.', code: 'terraform validate' },
      panel: { title: film.panels[0].title, text: 'Le contenu du fichier ouvert. S\'il est long, seules les lignes utiles sont montrées.', code: 'cat ' + film.panels[0].title },
      state: { title: 'L\'état', text: 'La mémoire de Terraform : un tiroir par ressource. Sans elle, il ne saurait pas ce qui lui appartient.', code: 'terraform state list' },
      real: { title: 'La réalité', text: 'Ce qui existe vraiment. Ici, des fichiers ; ailleurs, des serveurs, des réseaux ou des bases de données.', code: 'ls' },
      reg: { title: 'Le registre', text: 'Le catalogue public des providers et des modules. `init` y télécharge ce que le code demande.', code: 'terraform init' },
      board: { title: film.boards.length ? film.boards[film.boards.length - 1].title : 'Le tableau', text: 'Terraform y écrit son raisonnement : `+` créer, `-` détruire, `~` modifier sur place, `±` détruire puis recréer.', code: 'terraform plan' }
    }[id] || null;
  }
  const G = w => (w === 'default' ? 'L\'état' : `L'état du workspace ${w}`);

  // La place des objets dépend de la commande : chaque film a son propre plan
  let geo = null;
  const decor = { film: ctx => { const f = TfFilms.film(ctx, L); geo = f.geo; return f; }, draw: TfWorld.draw, view: TfWorld.view, spot: id => geo.spot(id), info, words, tries, simulate };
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
