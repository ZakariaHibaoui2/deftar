#!/usr/bin/env bash
# Decrypt an off-server Deftar backup (downloaded from the Azure "backups" container) on any machine.
#   bash restore-backup.sh deftar-20261120T033000Z.tar.gz.enc ~/.ssh/deftar-backup.key [out-dir]
# Produces dafter-<ts>.sqlite and auth-<ts>.json. To put them back on a server: stop the app, copy them to
# /var/lib/dafter/dafter.sqlite and /var/lib/dafter/auth.json (owner dafter, mode 600), start the app.
set -euo pipefail
IN=${1:?backup file}; KEY=${2:?key file}; OUT=${3:-./restored}
mkdir -p "$OUT"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass file:"$KEY" -in "$IN" | tar -C "$OUT" -xzf -
ls -la "$OUT"
