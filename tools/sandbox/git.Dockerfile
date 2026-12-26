# Bac à sable des leçons Git (tools/course-build-git.js). Version de Git identique à celle des leçons déjà écrites (2.45).
FROM alpine:3.20
RUN apk add --no-cache git git-daemon openssh-client python3 \
    && adduser -D ada && mkdir -p /srv/git /projet && chown ada:ada /srv/git /projet
USER ada
RUN git config --global user.name "Ada Lovelace" && git config --global user.email ada@example.com \
    && git config --global init.defaultBranch main
WORKDIR /projet
