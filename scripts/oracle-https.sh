#!/usr/bin/env bash
# HTTPS for Dafter on the Oracle Always Free VM, after scripts/oracle-cloud-init.sh.
# Free address without buying a domain: <public-ip-with-dashes>.sslip.io resolves to the VM, and Caddy gets a
# Let's Encrypt certificate for it automatically (and renews it). Replaces the plain-HTTP nginx site.
#   sudo APP_DIR=/opt/dafter bash scripts/oracle-https.sh            # uses <ip>.sslip.io
#   sudo DOMAIN=dafter.example.com bash scripts/oracle-https.sh      # or your own domain
set -euo pipefail
APP_DIR="${APP_DIR:-/opt/dafter}"
APP_PORT="${APP_PORT:-3000}"
IP="$(curl -fsS https://api.ipify.org)"
DOMAIN="${DOMAIN:-${IP//./-}.sslip.io}"
# optional extra names served by the same certificate setup, e.g. EXTRA_DOMAINS="dafter.example.cloudapp.azure.com"
SITES="$DOMAIN${EXTRA_DOMAINS:+, $EXTRA_DOMAINS}"

# Oracle's Ubuntu images reject everything except SSH in iptables: open 80/443 and keep it after reboots (harmless elsewhere)
sudo iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 1 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT 1 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y iptables-persistent >/dev/null
sudo netfilter-persistent save >/dev/null

# Caddy (official apt repository) takes over ports 80/443 from nginx
sudo systemctl disable --now nginx 2>/dev/null || true
sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg >/dev/null
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
sudo apt-get update >/dev/null && sudo apt-get install -y caddy >/dev/null

sudo tee /etc/caddy/Caddyfile >/dev/null <<CADDY
$SITES {
	encode zstd gzip
	request_body {
		max_size 9MB
	}
	reverse_proxy 127.0.0.1:$APP_PORT {
		# live updates (server-sent events) must not be buffered
		flush_interval -1
	}
}
CADDY
sudo systemctl enable --now caddy
sudo systemctl reload caddy

# the app must know its public address (email buttons, secure cookies, provider callbacks)
ENV="$APP_DIR/.env.local"
touch "$ENV"
if grep -q '^PUBLIC_BASE_URL=' "$ENV"; then sudo sed -i "s#^PUBLIC_BASE_URL=.*#PUBLIC_BASE_URL=https://$DOMAIN#" "$ENV"; else echo "PUBLIC_BASE_URL=https://$DOMAIN" | sudo tee -a "$ENV" >/dev/null; fi
sudo systemctl restart dafter
echo "Dafter is live at https://$DOMAIN"
