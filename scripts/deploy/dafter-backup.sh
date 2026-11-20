#!/usr/bin/env bash
# Deftar backup: a consistent copy of the database and accounts, kept on the server (last 10) and, when configured,
# encrypted and uploaded off the server to Azure Blob Storage (survives the VM being lost).
#   /etc/dafter/backup.key  : encryption passphrase (root only; a copy lives on the owner's PC)
#   /etc/dafter/backup.env  : BLOB_CONTAINER_URL=https://<account>.blob.core.windows.net/backups
#                             BLOB_SAS=<write-only SAS token, without the leading "?">
# Installed as /usr/local/bin/dafter-backup. Runs daily (cron) and before every deploy.
set -euo pipefail
umask 077
TS=$(date -u +%Y%m%dT%H%M%SZ); B=/var/backups/dafter; LOG=/var/log/dafter-backup.log
mkdir -p "$B"; chmod 700 "$B"
log() { echo "$(date -u +%FT%TZ) $*" | tee -a "$LOG"; }

[ -f /var/lib/dafter/dafter.sqlite ] && sudo -u dafter sqlite3 /var/lib/dafter/dafter.sqlite ".backup '/tmp/dafter-$TS.sqlite'" && mv "/tmp/dafter-$TS.sqlite" "$B/dafter-$TS.sqlite"
[ -f /var/lib/dafter/auth.json ] && cp /var/lib/dafter/auth.json "$B/auth-$TS.json"
chmod 600 "$B"/* 2>/dev/null || true
ls -1t "$B"/dafter-*.sqlite 2>/dev/null | tail -n +11 | xargs -r rm
ls -1t "$B"/auth-*.json 2>/dev/null | tail -n +11 | xargs -r rm
log "local backup $TS done"

# off-server copy (skipped, not failed, until it is configured)
if [ -f /etc/dafter/backup.env ] && [ -f /etc/dafter/backup.key ]; then
  # read the values literally (the SAS token contains "&", so the file must never be sourced by the shell)
  BLOB_CONTAINER_URL=$(grep -m1 '^BLOB_CONTAINER_URL=' /etc/dafter/backup.env | cut -d= -f2-)
  BLOB_SAS=$(grep -m1 '^BLOB_SAS=' /etc/dafter/backup.env | cut -d= -f2-)
  ARCHIVE="/tmp/deftar-$TS.tar.gz.enc"
  FILES=(); for f in "$B/dafter-$TS.sqlite" "$B/auth-$TS.json"; do [ -f "$f" ] && FILES+=("$(basename "$f")"); done
  tar -C "$B" -czf - "${FILES[@]}" | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass file:/etc/dafter/backup.key -out "$ARCHIVE"
  CODE=$(curl -sS -o /dev/null -w '%{http_code}' --max-time 120 --retry 3 -X PUT \
    -H "x-ms-blob-type: BlockBlob" -H "x-ms-version: 2021-08-06" -H "Content-Type: application/octet-stream" \
    --data-binary @"$ARCHIVE" "$BLOB_CONTAINER_URL/deftar-$TS.tar.gz.enc?$BLOB_SAS" || echo 000)
  if [ "$CODE" = "201" ]; then
    # keep the exact bytes that were uploaded: the monthly restore drill decrypts this copy
    SUM=$(sha256sum "$ARCHIVE" | cut -c1-16)
    mv -f "$ARCHIVE" "$B/last-offsite.tar.gz.enc"; chmod 600 "$B/last-offsite.tar.gz.enc"
    log "off-server copy deftar-$TS.tar.gz.enc uploaded (sha256 $SUM)"
  else rm -f "$ARCHIVE"; log "OFF-SERVER UPLOAD FAILED (HTTP $CODE)"; fi  # never blocks a deploy; the log shows it
fi
echo "Backup $TS done"
