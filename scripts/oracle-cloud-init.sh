#!/usr/bin/env bash
set -euo pipefail

# Run on a fresh Ubuntu 24.04 OCI Always Free VM as an admin user.
# Clone the private/public repo to /opt/dafter, then run this script from that checkout.
APP_DIR="${APP_DIR:-/opt/dafter}"
APP_USER="${APP_USER:-ubuntu}"
APP_PORT="${APP_PORT:-3000}"

if [[ ! -d "$APP_DIR/.git" ]]; then
  echo "Clone the Dafter repository into $APP_DIR before running this script." >&2
  exit 1
fi

sudo apt-get update
sudo apt-get install -y ca-certificates curl nginx sqlite3
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs

cd "$APP_DIR"
npm ci
npm run build
sudo mkdir -p "$APP_DIR/.data"
sudo chown -R "$APP_USER":"$APP_USER" "$APP_DIR"

sudo tee /etc/systemd/system/dafter.service >/dev/null <<UNIT
[Unit]
Description=Dafter web application
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$APP_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=PORT=$APP_PORT
Environment=HOSTNAME=127.0.0.1
EnvironmentFile=$APP_DIR/.env.local
ExecStart=/usr/bin/npm start -- -p $APP_PORT -H 127.0.0.1
Restart=always
RestartSec=5
UMask=0027
ProtectSystem=strict
ReadWritePaths=$APP_DIR/.data $APP_DIR/public/img $APP_DIR/.env.local
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT

sudo tee /etc/nginx/sites-available/dafter >/dev/null <<'NGINX'
server {
  listen 80 default_server;
  server_name _;
  client_max_body_size 8m;
  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 120s;
  }
}
NGINX
sudo ln -sf /etc/nginx/sites-available/dafter /etc/nginx/sites-enabled/dafter
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl daemon-reload
sudo systemctl enable --now dafter nginx
sudo ufw allow 22/tcp || true
sudo ufw allow 80/tcp || true
sudo ufw allow 443/tcp || true

echo "Dafter is serving HTTP on port 80. Add a domain and TLS certificate before enabling live provider webhooks."
