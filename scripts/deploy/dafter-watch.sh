#!/usr/bin/env bash
# Deftar watch: every 5 minutes (cron), checks what matters and emails the owner when something goes wrong,
# then once more when it is back to normal (and a reminder every 6 hours while it stays wrong).
#   site      the app answers locally and through HTTPS
#   sms       the Android phone that sends the SMS checked in with textbee in the last 30 minutes
#   backup    the last backup worked and is less than 26 hours old (off-site copy included)
#   attacks   fail2ban banned 5+ new addresses in the last hour (a wave of password guessing)
#   disk      the disk is less than 85% full
# Mail goes to ALERT_EMAIL (or SMTP_USER) through the same Gmail account the app uses. Installed as
# /usr/local/bin/dafter-watch; settings come from /etc/dafter/dafter.env (read literally, never sourced).
set -uo pipefail
ENV=/etc/dafter/dafter.env; STATE=/var/lib/dafter-watch; LOG=/var/log/dafter-watch.log
mkdir -p "$STATE"; chmod 700 "$STATE"
val() { grep -m1 "^$1=" "$ENV" 2>/dev/null | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
SMTP_HOST=$(val SMTP_HOST); SMTP_PORT=$(val SMTP_PORT); SMTP_USER=$(val SMTP_USER); SMTP_PASS=$(val SMTP_PASS)
TO=$(val ALERT_EMAIL); TO=${TO:-$SMTP_USER}; BASE=$(val PUBLIC_BASE_URL); TB_KEY=$(val TEXTBEE_API_KEY)
NOW=$(date +%s)
log() { echo "$(date -u +%FT%TZ) $*" >> "$LOG"; }

mail_owner() { # subject, body
  [ -n "$SMTP_USER" ] && [ -n "$SMTP_PASS" ] && [ -n "$TO" ] || { log "no SMTP settings: $1"; return; }
  local f; f=$(mktemp); chmod 600 "$f"
  printf 'From: Deftar watch <%s>\r\nTo: %s\r\nSubject: %s\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n%s\r\n\r\n-- deftar-watch on %s, %s UTC\r\n' \
    "$SMTP_USER" "$TO" "$1" "$2" "$(hostname)" "$(date -u '+%F %H:%M')" > "$f"
  local port=${SMTP_PORT:-465} url
  if [ "$port" = "465" ]; then url="smtps://${SMTP_HOST:-smtp.gmail.com}:465"; else url="smtp://${SMTP_HOST:-smtp.gmail.com}:$port"; fi
  # the password goes through a netrc file (never on the command line, where other users could see it)
  local n; n=$(mktemp); chmod 600 "$n"
  printf 'machine %s login %s password %s\n' "${SMTP_HOST:-smtp.gmail.com}" "$SMTP_USER" "$SMTP_PASS" > "$n"
  if curl -sS --max-time 30 --ssl-reqd --url "$url" --netrc-file "$n" --mail-from "$SMTP_USER" --mail-rcpt "$TO" --upload-file "$f" >/dev/null 2>>"$LOG"; then log "mailed: $1"; else log "MAIL FAILED: $1"; fi
  rm -f "$f" "$n"
}

# dafter-watch --test : one confirmation email, to check the mail path
if [ "${1:-}" = "--test" ]; then
  mail_owner "Deftar watch is on" "You will get an email here if the site stops answering, the SMS phone goes offline, a backup fails, a wave of attackers is banned, or the disk fills up, and another one when it is fixed."
  tail -1 "$LOG"; exit 0
fi

# report CHECK OK|BAD "message": mail on change, and every 6 h while bad
report() {
  local name=$1 status=$2 msg=$3 prev last=0
  prev=$(cat "$STATE/$name" 2>/dev/null | cut -d' ' -f1); last=$(cat "$STATE/$name" 2>/dev/null | cut -d' ' -f2); last=${last:-0}
  if [ "$status" = BAD ]; then
    if [ "$prev" != BAD ] || [ $((NOW - last)) -ge 21600 ]; then mail_owner "Deftar alert: $msg" "$msg"; echo "BAD $NOW" > "$STATE/$name"; fi
  else
    [ "$prev" = BAD ] && mail_owner "Deftar OK again: $name" "Back to normal: $msg"
    echo "OK $NOW" > "$STATE/$name"
  fi
}

# dafter-watch --drill : restore drill (monthly). Decrypts the last archive that was uploaded off-site, opens the
# database and the accounts file, and checks them. A failure is reported like any alert.
if [ "${1:-}" = "--drill" ]; then
  ARC=/var/backups/dafter/last-offsite.tar.gz.enc; TMP=$(mktemp -d); chmod 700 "$TMP"; why=""
  if [ ! -f "$ARC" ]; then why="no uploaded archive to test yet"
  elif ! openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass file:/etc/dafter/backup.key -in "$ARC" 2>/dev/null | tar -C "$TMP" -xzf - 2>/dev/null; then why="the archive could not be decrypted or unpacked"
  else
    DB=$(ls "$TMP"/dafter-*.sqlite 2>/dev/null | head -1); AU=$(ls "$TMP"/auth-*.json 2>/dev/null | head -1)
    if [ -z "$DB" ]; then why="the archive has no database"
    elif [ "$(sqlite3 "$DB" 'PRAGMA integrity_check;' 2>/dev/null)" != "ok" ]; then why="the database failed its integrity check"
    elif [ -n "$AU" ] && ! python3 -c "import json,sys; d=json.load(open(sys.argv[1])); assert isinstance(d.get('users'), list)" "$AU" 2>/dev/null; then why="the accounts file is unreadable"
    else
      rows=$(sqlite3 "$DB" 'SELECT count(*) FROM transactions;'); tables=$(sqlite3 "$DB" "SELECT count(*) FROM sqlite_master WHERE type='table';")
      users=$( [ -n "$AU" ] && python3 -c "import json,sys; print(len(json.load(open(sys.argv[1]))['users']))" "$AU" || echo "?")
    fi
  fi
  rm -rf "$TMP"
  if [ -n "$why" ]; then report drill BAD "restore drill failed: $why"; log "drill FAILED: $why"
  else report drill OK "restore drill passed"; log "drill ok: $(basename "$ARC") decrypted, $tables tables, $rows transactions, $users accounts"; fi
  tail -1 "$LOG"; exit 0
fi

# site: the app itself, then the public HTTPS address (Caddy + DNS + certificate)
code_local=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 http://127.0.0.1:3000/login || echo 000)
code_public=000; [ -n "$BASE" ] && code_public=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$BASE/login" || echo 000)
if [ "$code_local" = 200 ] && { [ -z "$BASE" ] || [ "$code_public" = 200 ]; }; then report site OK "the site answers (local $code_local, public $code_public)"
else report site BAD "the site is not answering (app: HTTP $code_local, public HTTPS: HTTP $code_public)"; fi

# sms: the phone gateway's last heartbeat
if [ -n "$TB_KEY" ]; then
  hb=$(curl -s --max-time 15 -H "x-api-key: $TB_KEY" https://api.textbee.dev/api/v1/gateway/devices | grep -o '"lastHeartbeat":"[^"]*"' | head -1 | cut -d'"' -f4)
  if [ -n "$hb" ]; then
    age=$(( NOW - $(date -d "$hb" +%s 2>/dev/null || echo 0) ))
    if [ "$age" -lt 1800 ]; then report sms OK "the SMS phone is online"; else report sms BAD "the SMS phone has been offline for $((age / 60)) minutes: SMS wait in the queue (check the phone is on, charged and online)"; fi
  fi
fi

# backup: last local backup age, and the off-site upload of the last run
last_ok=$(grep -E 'local backup .* done' /var/log/dafter-backup.log 2>/dev/null | tail -1 | cut -d' ' -f1)
last_line=$(tail -1 /var/log/dafter-backup.log 2>/dev/null)
age=$(( NOW - $(date -d "${last_ok:-1970-01-01}" +%s) ))
if echo "$last_line" | grep -q 'FAILED'; then report backup BAD "the last off-site backup upload failed: $last_line"
elif [ "$age" -gt 93600 ]; then report backup BAD "no backup for $((age / 3600)) hours"
else report backup OK "backups are up to date"; fi

# attacks: new fail2ban bans in the last hour
total=$(fail2ban-client status sshd 2>/dev/null | grep 'Total banned' | grep -o '[0-9]*$'); total=${total:-0}
echo "$NOW $total" >> "$STATE/bans"; tail -n 24 "$STATE/bans" > "$STATE/bans.tmp" && mv "$STATE/bans.tmp" "$STATE/bans"
hour_ago=$(awk -v t=$((NOW - 3600)) '$1 >= t {print $2; exit}' "$STATE/bans"); hour_ago=${hour_ago:-$total}
new=$(( total - hour_ago ))
if [ "$new" -ge 5 ]; then report attacks BAD "$new addresses were banned in the last hour for guessing SSH logins (they are blocked; nothing to do unless it keeps growing)"
else report attacks OK "no wave of login attempts"; fi

# disk
used=$(df --output=pcent / | tail -1 | tr -dc '0-9')
if [ "${used:-0}" -ge 85 ]; then report disk BAD "the disk is ${used}% full"; else report disk OK "disk ${used}% used"; fi
exit 0
