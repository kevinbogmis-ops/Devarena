const PRE = `kubectl delete namespace demo autre --ignore-not-found >/dev/null 2>&1
kubectl create namespace demo >/dev/null
kubectl config set-context --current --namespace=demo >/dev/null 2>&1
rm -rf /tmp/tp; mkdir -p /tmp/tp; cd /tmp/tp`;

module.exports = {
  module: {
    category: 'Kubernetes',
    title: 'Kubernetes : orchestrer des conteneurs',
    intro: "Pods, Deployments, Services, configuration, stockage, diagnostic, RBAC et réseau. Les sorties sont de vraies sorties de kubectl, rejouées sur un mini-cluster k3s (Kubernetes 1.34) démarré dans Docker, dans un namespace jetable. Chaque leçon dure moins de 5 minutes.",
    more: { label: 'Kubernetes chez Stéphane Robert', url: 'https://www.stephane-robert.info/docs/' },
    zones: [
      { id: 'manifest', title: 'Manifestes', hint: 'les fichiers YAML', wide: true },
      { id: 'cluster', title: 'Cluster', hint: 'nœuds, pods et objets', wide: true },
      { id: 'reseau', title: 'Réseau', hint: 'services et règles', wide: true }
    ],
    sections: [['Découvrir', 5], ['Déployer une application', 8], ['Configuration et stockage', 4], ['Exploiter et diagnostiquer', 5], ['Réseau et aller plus loin', 4], ['Approfondir', 7]]
  },
  sandbox: { exec: 'devarena-k3s', shell: 'sh', pre: PRE, post: 'kubectl delete namespace demo autre --ignore-not-found --wait=false >/dev/null 2>&1' },
  max: 40,
  ignoreStepMax: false,
  sub: [[/^sh: line \d+: /, 'sh: ']],
  lessons: [...require('./kubernetes-a.js'), ...require('./kubernetes-b.js'), ...require('./kubernetes-c.js')]
};
