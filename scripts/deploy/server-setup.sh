#!/usr/bin/env bash
# ONE-TIME setup of the Azure VM for CI/CD (run once by an admin over SSH). Two phases:
#   sudo bash server-setup.sh prepare "<deploy public key>"   # current site keeps running
#   sudo bash server-setup.sh cutover                          # ~10 s: data moves out, the staged release takes over
# After this, data lives in /var/lib/dafter and secrets in /etc/dafter/dafter.env: deployments never touch them.
set -euo pipefail
PHASE="${1:-}"

if [ "$PHASE" = prepare ]; then
  KEY="${2:?deploy public key}"
  apt-get install -y sqlite3 >/dev/null
  id dafter >/dev/null 2>&1 || useradd --system --home /var/lib/dafter --shell /usr/sbin/nologin dafter
  id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
  install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
  echo "$KEY" > /home/deploy/.ssh/authorized_keys && chown deploy:deploy /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys
  install -d -m 755 -o deploy -g deploy /srv/dafter /srv/dafter/releases /srv/dafter/incoming
  install -d -m 700 -o dafter -g dafter /var/lib/dafter
  install -d -m 750 -o dafter -g dafter /var/backups/dafter
  install -d -m 750 -o dafter -g dafter /var/cache/dafter
  install -d -m 755 /etc/dafter

  # production settings: outside the repo and every release; the dev-only screen codes are never allowed
  [ -f /etc/dafter/dafter.env ] || cp /opt/dafter/.env.local /etc/dafter/dafter.env
  sed -i 's#^DAFTER_DATA_DIR=.*#DAFTER_DATA_DIR=/var/lib/dafter#' /etc/dafter/dafter.env
  grep -q '^DAFTER_DATA_DIR=' /etc/dafter/dafter.env || echo 'DAFTER_DATA_DIR=/var/lib/dafter' >> /etc/dafter/dafter.env
  sed -i '/^DAFTER_ALLOW_SCREEN_CODES=/d' /etc/dafter/dafter.env
  chown root:dafter /etc/dafter/dafter.env && chmod 640 /etc/dafter/dafter.env

  # backup helper (online-safe SQLite backup + accounts file), last 10 kept
  cat > /usr/local/bin/dafter-backup <<'SH'
#!/usr/bin/env bash
set -euo pipefail
TS=$(date -u +%Y%m%dT%H%M%SZ); B=/var/backups/dafter
[ -f /var/lib/dafter/dafter.sqlite ] && sudo -u dafter sqlite3 /var/lib/dafter/dafter.sqlite ".backup '$B/dafter-$TS.sqlite'"
[ -f /var/lib/dafter/auth.json ] && cp /var/lib/dafter/auth.json "$B/auth-$TS.json" && chown dafter:dafter "$B/auth-$TS.json" && chmod 600 "$B/auth-$TS.json"
ls -1t $B/dafter-*.sqlite 2>/dev/null | tail -n +11 | xargs -r rm
ls -1t $B/auth-*.json 2>/dev/null | tail -n +11 | xargs -r rm
echo "Backup $TS done"
SH
  chmod 755 /usr/local/bin/dafter-backup

  # rollback helper: back to the release that was live before the last deploy
  cat > /srv/dafter/rollback.sh <<'SH'
#!/usr/bin/env bash
set -euo pipefail
PREV=$(cat /srv/dafter/previous)
ln -sfn "$PREV" /srv/dafter/current.tmp && mv -Tf /srv/dafter/current.tmp /srv/dafter/current
sudo /usr/bin/systemctl restart dafter
echo "Rolled back to $PREV"
SH
  chown deploy:deploy /srv/dafter/rollback.sh && chmod 755 /srv/dafter/rollback.sh

  # the deploy user may only restart Dafter and run the backup helper
  printf 'deploy ALL=(root) NOPASSWD: /usr/bin/systemctl restart dafter, /usr/local/bin/dafter-backup\n' > /etc/sudoers.d/dafter-deploy
  chmod 440 /etc/sudoers.d/dafter-deploy && visudo -cf /etc/sudoers.d/dafter-deploy >/dev/null

  # daily backup too (03:30 UTC), independent of deployments
  echo '30 3 * * * root /usr/local/bin/dafter-backup >/dev/null 2>&1' > /etc/cron.d/dafter-backup

  # the new service definition, installed at cut-over
  cat > /srv/dafter/dafter.service <<'UNIT'
[Unit]
Description=Dafter web application
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0

[Service]
Type=simple
User=dafter
WorkingDirectory=/srv/dafter/current
EnvironmentFile=/etc/dafter/dafter.env
Environment=NODE_ENV=production PORT=3000 HOSTNAME=127.0.0.1 NEXT_TELEMETRY_DISABLED=1
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=3
ProtectSystem=strict
ReadWritePaths=/var/lib/dafter /var/cache/dafter
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
UNIT
  echo "Prepared. Push to main so the pipeline stages a release, then run: sudo bash server-setup.sh cutover"
  exit 0
fi

if [ "$PHASE" = cutover ]; then
  REL=$(ls -1dt /srv/dafter/releases/*/ | head -1); REL=${REL%/}
  [ -f "$REL/server.js" ] || { echo "No staged release yet: push to main first"; exit 1; }
  cp /etc/systemd/system/dafter.service /srv/dafter/dafter.service.legacy
  systemctl stop dafter
  # data: copy (the old folder stays as a fallback), then hand it to the dafter user
  cp -a /opt/dafter/.data/. /var/lib/dafter/
  chown -R dafter:dafter /var/lib/dafter && chmod 700 /var/lib/dafter
  rm -rf "$REL/.next/cache" && ln -sfn /var/cache/dafter "$REL/.next/cache"
  ln -sfn "$REL" /srv/dafter/current
  cp /srv/dafter/dafter.service /etc/systemd/system/dafter.service
  systemctl daemon-reload && systemctl start dafter
  for i in $(seq 1 30); do
    [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/live/state)" = 200 ] && { touch /srv/dafter/.cutover-done; chown deploy:deploy /srv/dafter/.cutover-done; echo "Cut-over done: $REL is live"; exit 0; }
    sleep 1
  done
  echo "New release did not answer: restoring the old service"
  systemctl stop dafter; cp /srv/dafter/dafter.service.legacy /etc/systemd/system/dafter.service
  systemctl daemon-reload && systemctl start dafter
  exit 1
fi

echo "usage: server-setup.sh prepare '<deploy public key>' | cutover"; exit 2
