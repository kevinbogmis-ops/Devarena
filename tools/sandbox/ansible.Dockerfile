# Sert à la fois de poste de contrôle et de machine gérée (sshd). La clé SSH est jetable : elle ne vaut que dans ce bac à sable.
FROM python:3.12-slim-bookworm
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends sudo tree git openssh-client openssh-server curl ca-certificates \
    && rm -rf /var/lib/apt/lists/* && mkdir -p /run/sshd \
    && pip install --no-cache-dir ansible-core==2.21.7 \
    && useradd -m -s /bin/bash student && echo 'student ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/student
USER student
WORKDIR /home/student
RUN mkdir -m 700 .ssh && ssh-keygen -q -t ed25519 -N '' -f .ssh/id_ed25519 && cp .ssh/id_ed25519.pub .ssh/authorized_keys \
    && printf 'Host *\n  StrictHostKeyChecking no\n  UserKnownHostsFile /dev/null\n  LogLevel ERROR\n' > .ssh/config && chmod 600 .ssh/config
