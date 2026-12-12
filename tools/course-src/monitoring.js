const PRE = `export TERM=dumb
mkdir -p /root/tp; cd /root/tp
export GF_PATHS_DATA=/tmp/gf/data GF_PATHS_LOGS=/tmp/gf/logs GF_PATHS_PLUGINS=/tmp/gf/plugins GF_PATHS_PROVISIONING=/root/tp/provisioning GF_SECURITY_ADMIN_PASSWORD=admin GF_SERVER_HTTP_ADDR=127.0.0.1 GF_LOG_LEVEL=error GF_ANALYTICS_REPORTING_ENABLED=false GF_ANALYTICS_CHECK_FOR_UPDATES=false
mkdir -p /tmp/gf/data /tmp/gf/logs /tmp/gf/plugins
wait_http() { for i in $(seq 1 80); do curl -sf "$1" >/dev/null 2>&1 && return 0; sleep 0.5; done; return 1; }
start_ne() { (node_exporter "$@" >/tmp/ne.log 2>&1 &); wait_http localhost:\${NEPORT:-9100}/metrics; }
start_prom() { (prometheus --config.file=prometheus.yml --web.enable-lifecycle --web.enable-admin-api >/tmp/prometheus.log 2>&1 &); wait_http localhost:9090/-/ready; }
start_gf() { (grafana server --homepath=/usr/share/grafana >/tmp/grafana.log 2>&1 &); wait_http localhost:3000/api/health; }`;
module.exports = {
  module: {
    category: 'Monitoring',
    title: 'Monitoring : Prometheus, node_exporter et Grafana',
    intro: "Métriques, PromQL, node_exporter, ses propres métriques, règles et alertes, Alertmanager, Grafana et exploitation. Toutes les sorties sont de vraies sorties : Prometheus 3.17, node_exporter 1.13, Alertmanager 0.35 et Grafana 13 ont été lancés dans un laboratoire jetable, et chaque commande y a été rejouée. Les valeurs (charge, mémoire, horodatages) changent d'une machine à l'autre ; seule la forme compte. Les captures de l'interface graphique ne peuvent pas être reproduites : on pilote Grafana par son API.",
    more: { label: 'Prometheus : documentation officielle', url: 'https://prometheus.io/docs/introduction/overview/' },
    zones: [
      { id: 'cibles', title: 'Cibles', hint: 'exporters et applications', wide: true },
      { id: 'prom', title: 'Prometheus', hint: 'configuration, séries, règles', wide: true },
      { id: 'sorties', title: 'Sorties', hint: 'alertes et tableaux de bord', wide: true }
    ],
    sections: [['Les bases', 6], ['Interroger avec PromQL', 7], ['Exposer ses métriques', 4], ['Alertes', 4], ['Grafana', 4], ['Exploitation', 1]]
  },
  sandbox: { image: 'devarena-sb-monitoring', shell: 'bash', args: ['--hostname', 'poste'], pre: PRE },
  max: 18,
  sub: [[/^bash: line \d+: /, 'bash: '], [/@\[[\d.]+\]/g, '@[1797000000.000]'], [/time=\S+ /g, 'time=… ']],
  lessons: [...require('./monitoring-a.js'), ...require('./monitoring-b.js'), ...require('./monitoring-c.js'), ...require('./monitoring-c2.js'), ...require('./monitoring-d.js'), ...require('./monitoring-e.js')]
};
