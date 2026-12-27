// Ansible, leçon 33. Source lue : docs.ansible.com, « Controlling playbook execution: strategies and more ».
module.exports = [
{
  t: "Stratégies d'exécution : linear, free, serial", goal: "Choisir comment un playbook avance quand il vise plusieurs machines.",
  setup: `cat > ordre.yml <<'FIN'
---
- hosts: web
  gather_facts: false
  tasks:
    - name: Préparer
      ansible.builtin.command: "sleep {{ 3 if inventory_hostname == 'web1' else 0 }}"
      changed_when: false
    - name: Terminer
      ansible.builtin.debug:
        msg: "{{ inventory_hostname }} a fini"
FIN
sed 's/^  gather_facts: false/  gather_facts: false\\n  strategy: free/' ordre.yml > libre.yml
sed 's/^  gather_facts: false/  gather_facts: false\\n  serial: 1/' ordre.yml > vagues.yml`,
  init: { inv: ["web1 (lente)", "web2 (rapide)", "db1"], play: ["ordre.yml", "libre.yml", "vagues.yml"], hosts: [] },
  steps: [
    { say: "Quand un playbook vise dix machines, dans quel ordre avancent-elles ? C'est la **stratégie** qui en décide. Voici un playbook de deux tâches ; la première prend 3 secondes sur web1 et rien sur web2, pour rendre la différence visible.", cmd: "cat ordre.yml", title: "Le playbook" },
    { say: "Par défaut, la stratégie est **`linear`** : Ansible exécute une tâche sur **toutes** les machines, attend la plus lente, puis passe à la suivante. web2 a donc attendu web1 avant de terminer.", cmd: "ansible-playbook ordre.yml | grep -E 'TASK|ok:|msg'", m: "^ansible-playbook ordre\\.yml( \\| grep .+)?$", z: { hosts: ["web1 et web2 avancent ensemble, tâche par tâche"] }, title: "linear : on s'attend" },
    { say: "Une seule ligne change dans `libre.yml` : `strategy: free`, au niveau du play.", cmd: "diff ordre.yml libre.yml", title: "Demander free" },
    { say: "Avec **`free`**, chaque machine avance à son rythme : web2 termine ses deux tâches alors que web1 en est encore à la première. L'ensemble va plus vite, mais l'affichage est mélangé.", cmd: "ansible-playbook libre.yml | grep -E 'TASK|ok:|msg'", m: "^ansible-playbook libre\\.yml( \\| grep .+)?$", z: { hosts: ["web2 : terminé", "web1 : finit à son rythme"] }, title: "free : chacun son rythme" },
    { say: "Autre besoin : une mise à jour **sans coupure**. `serial: 1` ne change pas de stratégie, il découpe les machines en **lots** : le play entier se joue sur web1, puis sur web2. On peut aussi donner un pourcentage (`\"30%\"`) ou une liste croissante (`[1, 5, 10]`).", cmd: "ansible-playbook vagues.yml | grep -E 'PLAY |TASK|ok:'", m: "^ansible-playbook vagues\\.yml( \\| grep .+)?$", z: { hosts: ["lot 1 : web1", "lot 2 : web2"] }, title: "serial : par lots" },
    { say: "Le nombre de machines traitées **en même temps** est un troisième réglage : les **forks**, 5 par défaut. Avec 50 serveurs, `-f 20` accélère nettement, si ta machine de contrôle suit.", cmd: "ansible-playbook ordre.yml -f 20 | tail -n 3", m: "^ansible-playbook (ordre\\.yml (-f|--forks) ?=?20|(-f|--forks) ?=?20 ordre\\.yml)( \\| tail .+)?$", title: "Plus de parallélisme" },
    { say: "**Piège** : `free` est à éviter quand une tâche dépend d'une autre **machine** (« la base doit être migrée avant de relancer les web ») : plus rien ne garantit l'ordre entre elles. Et avec `serial`, les échecs se comptent **par lot** : si toutes les machines d'un lot échouent, Ansible s'arrête avant de toucher aux suivantes, ce qui est justement le but." }
  ],
  recap: ["`linear` (défaut) : toutes les machines finissent une tâche avant la suivante.", "`strategy: free` : chaque machine avance à son rythme.", "`serial` découpe en lots (mise à jour progressive) ; `forks` (5 par défaut) règle le parallélisme."],
  quiz: [["Quelle est la stratégie par défaut ?", ["linear", "free", "serial", "debug"], "Toutes les machines terminent la tâche N avant la tâche N+1."], ["Comment mettre à jour 10 serveurs web deux par deux ?", ["serial: 2", "strategy: free", "forks: 2 et strategy: free", "throttle: 10"], "`serial` joue le play complet sur un lot avant de passer au suivant."], ["Quand éviter `strategy: free` ?", ["Quand l'ordre entre machines compte", "Quand il y a plus de 5 machines", "Quand on utilise des rôles", "Quand on utilise Vault"], "Avec free, une machine peut avoir fini avant qu'une autre ait commencé."]]
}
];
