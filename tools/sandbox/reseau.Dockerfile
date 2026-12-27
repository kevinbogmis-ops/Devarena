FROM debian:bookworm-slim
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    iproute2 iputils-ping iputils-arping dnsutils netcat-openbsd curl traceroute tcpdump nmap ipcalc sipcalc \
    iptables nftables openssl python3 openssh-client ca-certificates procps net-tools less bridge-utils \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /root
# FRR : routeur logiciel (BGP, annonces IPv6) pour les leçons 35 et 36
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends frr frr-pythontools && rm -rf /var/lib/apt/lists/*
