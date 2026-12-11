FROM hashicorp/terraform:latest
RUN apk add --no-cache bash jq tree curl && adduser -D -s /bin/bash student
USER student
WORKDIR /home/student
