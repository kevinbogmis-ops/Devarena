// Éléments communs des leçons Monitoring (scripts de préparation du bac à sable).
const CONF = (extra = '', scrape = '5s') => `cat > prometheus.yml <<'EOF'
global:
  scrape_interval: ${scrape}
  evaluation_interval: ${scrape}
scrape_configs:
  - job_name: node
    static_configs:
      - targets: ["localhost:9100"]
${extra}EOF`;
const UP = 'start_ne; start_prom; sleep 8';
module.exports = { CONF, UP };
