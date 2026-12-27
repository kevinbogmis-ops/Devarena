const START = `(moto_server -H 127.0.0.1 -p 5000 >/dev/null 2>&1 &)
for i in $(seq 1 60); do curl -s http://127.0.0.1:5000/ >/dev/null && break; sleep 0.5; done
aws() { command aws --endpoint-url http://127.0.0.1:5000 "$@"; }
cd /root; mkdir -p tp; cd tp`;
module.exports = {
  module: {
    category: 'AWS',
    title: 'AWS : les services essentiels',
    intro: "Compte et CLI, IAM, S3, réseau VPC, EC2, EBS, DynamoDB, SQS, SNS, journaux, paramètres, secrets, KMS, CloudFormation, Route 53 et tags. Les commandes sont de vraies commandes de l'AWS CLI, rejouées contre l'émulateur « moto » : les sorties ont le format réel, mais le compte (123456789012), les identifiants et les dates sont fictifs, et quelques comportements d'AWS (délais, droits, quotas) ne sont pas reproduits. Chaque leçon dure moins de 5 minutes.",
    more: { label: 'AWS chez Stéphane Robert', url: 'https://www.stephane-robert.info/docs/' },
    zones: [
      { id: 'compte', title: 'Compte', hint: 'identités et droits', wide: true },
      { id: 'ressources', title: 'Ressources', hint: 'stockage, calcul, services', wide: true },
      { id: 'reseau', title: 'Réseau', hint: 'VPC, sous-réseaux, pare-feu', wide: true }
    ],
    sections: [['Les fondamentaux', 5], ['Stockage S3', 5], ['Réseau et calcul', 6], ['Services managés', 7], ['Automatiser et organiser', 3], ['Approfondir', 5], ['Calcul sans serveur et conteneurs', 3]]
  },
  sandbox: { image: 'devarena-sb-aws', shell: 'bash', args: ['--hostname', 'poste'], pre: START },
  max: 24,
  drop: /^$/,
  sub: [[/^bash: line \d+: /, 'bash: '], [/Completed [\d.]+ \S+\/[\d.]+ \S+ \([^)]*\) with \d+ file\(s\) remaining/g, '']],
  lessons: [...require('./aws-a.js'), ...require('./aws-b.js'), ...require('./aws-c.js'), ...require('./aws-d.js')]
};
