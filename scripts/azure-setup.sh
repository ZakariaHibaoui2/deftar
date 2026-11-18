#!/bin/bash
# Runs on the Azure VM as azureuser. Expects ~/dafter.bundle and ~/server.env (copied by scp). DOMAIN passed in env.
set -euo pipefail
# 1 GB RAM: add 4 GB swap so `next build` doesn't run out of memory
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi
sudo mkdir -p /opt/dafter && sudo chown azureuser:azureuser /opt/dafter
if [ ! -d /opt/dafter/.git ]; then git clone -q -b hackathon-final ~/dafter.bundle /opt/dafter; else (cd /opt/dafter && git pull -q ~/dafter.bundle hackathon-final); fi
cp ~/server.env /opt/dafter/.env.local && chmod 600 /opt/dafter/.env.local
echo "PUBLIC_BASE_URL=https://$DOMAIN" >> /opt/dafter/.env.local
cd /opt/dafter
# 1 GB RAM + swap: let next build's type check use the swap
sudo NODE_OPTIONS=--max-old-space-size=3072 APP_DIR=/opt/dafter APP_USER=azureuser bash scripts/oracle-cloud-init.sh
sudo APP_DIR=/opt/dafter DOMAIN="$DOMAIN" bash scripts/oracle-https.sh
