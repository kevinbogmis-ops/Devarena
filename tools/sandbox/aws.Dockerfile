FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends jq curl less tree && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir "moto[server]" "awscli==1.29.85"
ENV AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY AWS_DEFAULT_REGION=eu-west-3 AWS_PAGER="" AWS_ENDPOINT_URL=http://127.0.0.1:5000
WORKDIR /root
