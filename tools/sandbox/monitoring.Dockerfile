FROM prom/prometheus AS prom
FROM prom/node-exporter AS nodeexp
FROM prom/alertmanager AS am
FROM grafana/grafana:latest-ubuntu
USER root
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    curl jq python3 procps ca-certificates less psmisc bc \
    && rm -rf /var/lib/apt/lists/*
COPY --from=prom /bin/prometheus /bin/promtool /usr/local/bin/
COPY --from=nodeexp /bin/node_exporter /usr/local/bin/
COPY --from=am /bin/alertmanager /bin/amtool /usr/local/bin/
WORKDIR /root
