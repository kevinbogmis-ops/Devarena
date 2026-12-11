FROM debian:bookworm-slim
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    sudo procps iproute2 curl less tree file findutils grep sed gawk tar gzip bzip2 zip unzip lsof psmisc bc \
    openssh-client util-linux passwd cron ca-certificates man-db manpages coreutils diffutils nano vim-tiny \
    && rm -rf /var/lib/apt/lists/* \
    && useradd -m -s /bin/bash student && echo 'student ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/student \
    && echo "PS1='\\u@poste:\\w\\$ '" >> /home/student/.bashrc
USER student
WORKDIR /home/student
