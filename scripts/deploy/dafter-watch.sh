#!/usr/bin/env bash
# Deftar watch: every 5 minutes (cron), checks what matters and emails the owner when something goes wrong,
# then once more when it is back to normal (and a reminder every 6 hours while it stays wrong).
#   site      the app answers locally and through HTTPS
#   sms       the Android phone that sends the SMS checked in with textbee in the last 75 minutes (it reports
#             every 30 min, so one late heartbeat is no alarm), and no SMS is stuck in textbee's queue
#   smsbudget the free textbee plan (50/day, 300/month) is not nearly used up (past it every SMS fails)
#   email     Gmail still accepts the app's SMTP login (hourly; alerts by SMS to ALERT_PHONE, as mail is down)
# dafter-watch --sms-test sends a real SMS to SMS_TEST_PHONE (the gateway phone's own number) and waits for delivery.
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
ALERT_PHONE=$(val ALERT_PHONE); SMS_TEST_PHONE=$(val SMS_TEST_PHONE)
DAY_LIMIT=$(val SMS_DAILY_LIMIT); DAY_LIMIT=${DAY_LIMIT:-50}; MONTH_LIMIT=$(val SMS_MONTHLY_LIMIT); MONTH_LIMIT=${MONTH_LIMIT:-300}
DB=$(val DAFTER_DATA_DIR); DB=${DB:-/var/lib/dafter}/dafter.sqlite
TB=https://api.textbee.dev/api/v1/gateway
NOW=$(date +%s)
log() { echo "$(date -u +%FT%TZ) $*" >> "$LOG"; }

# textbee helpers (python3 parses the JSON)
tb_get() { curl -s --max-time 15 -H "x-api-key: $TB_KEY" "$TB/$1"; }
tb_send() { # phone, text → prints the batch id
  local body; body=$(python3 -c 'import json,sys; print(json.dumps({"recipients":[sys.argv[1]],"message":sys.argv[2]}))' "$1" "$2")
  curl -s --max-time 20 -H "x-api-key: $TB_KEY" -H 'Content-Type: application/json' -d "$body" "$TB/send-sms" | python3 -c 'import json,sys; print(json.load(sys.stdin)["data"]["smsBatchId"])' 2>/dev/null
}
tb_device() { tb_get devices | python3 -c 'import json,sys; print(json.load(sys.stdin)["data"][0]["_id"])' 2>/dev/null; }
tb_batch() { # device, batch → delivered | failed | sent | queued
  tb_get "devices/$1/sms-batch/$2" | python3 -c 'import json,sys; b=json.load(sys.stdin)["data"]["batch"]; print("delivered" if b.get("deliveredCount") else "failed" if b.get("failureCount") else "sent" if b.get("sentCount") else "queued")' 2>/dev/null
}
sms_owner() { # only used when email itself is broken
  [ -n "$TB_KEY" ] && [ -n "$ALERT_PHONE" ] || { log "no ALERT_PHONE to text: $1"; return; }
  if [ -n "$(tb_send "$ALERT_PHONE" "$1")" ]; then log "texted: $1"; else log "TEXT FAILED: $1"; fi
}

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

# dafter-watch --sms-test : a real SMS to SMS_TEST_PHONE (the gateway phone texts itself), then up to 60 s for the
# network's delivery report. Proves the whole chain: textbee, the phone, its SIM and the network.
if [ "${1:-}" = "--sms-test" ]; then
  [ -n "$TB_KEY" ] && [ -n "$SMS_TEST_PHONE" ] || { echo "set TEXTBEE_API_KEY and SMS_TEST_PHONE"; exit 1; }
  dev=$(tb_device); t0=$(date +%s)
  batch=$(tb_send "$SMS_TEST_PHONE" "Deftar test: the SMS line works.")
  [ -n "$batch" ] || { echo "SMS test FAILED: textbee refused the message"; log "sms test FAILED: refused"; exit 1; }
  st=queued
  for _ in $(seq 1 30); do sleep 2; st=$(tb_batch "$dev" "$batch"); [ "$st" = delivered ] || [ "$st" = failed ] && break; done
  echo "SMS test: $st after $(( $(date +%s) - t0 ))s"; log "sms test: $st after $(( $(date +%s) - t0 ))s"
  [ "$st" = delivered ]; exit $?
fi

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
site_codes() {
  code_local=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 http://127.0.0.1:3000/login); code_local=${code_local:-000}
  code_public=000; [ -n "$BASE" ] && { code_public=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$BASE/login"); code_public=${code_public:-000}; }
}
site_codes
# a deploy restarts the app for a few seconds: look again before calling it down
if [ "$code_local" != 200 ] || { [ -n "$BASE" ] && [ "$code_public" != 200 ]; }; then sleep 45; site_codes; fi
if [ "$code_local" = 200 ] && { [ -z "$BASE" ] || [ "$code_public" = 200 ]; }; then report site OK "the site answers (local $code_local, public $code_public)"
else report site BAD "the site is not answering (app: HTTP $code_local, public HTTPS: HTTP $code_public)"; fi

# sms: the phone gateway's last heartbeat
if [ -n "$TB_KEY" ]; then
  hb=$(tb_get devices | grep -o '"lastHeartbeat":"[^"]*"' | head -1 | cut -d'"' -f4)
  dev=$(tb_device)
  # SMS the phone hasn't picked up 10+ minutes after we asked (the real symptom, unlike a late heartbeat)
  stuck=$( [ -n "$dev" ] && tb_get "devices/$dev/messages?type=sent&limit=30" | python3 -c '
import json,sys,datetime
now=datetime.datetime.now(datetime.timezone.utc); n=0
for m in json.load(sys.stdin).get("data",[]):
  age=(now-datetime.datetime.fromisoformat(m["createdAt"].replace("Z","+00:00"))).total_seconds()
  if 600 < age < 6*3600 and m.get("status") not in ("sent","delivered","failed","received"): n+=1
print(n)' 2>/dev/null)
  if [ -n "$hb" ]; then
    age=$(( NOW - $(date -d "$hb" +%s 2>/dev/null || echo 0) ))
    if [ "${stuck:-0}" -gt 0 ]; then report sms BAD "$stuck SMS have waited 10+ minutes in the queue: the phone is not sending (open textbee on it: on, charged, online, battery Unrestricted)"
    elif [ "$age" -ge 4500 ]; then report sms BAD "the SMS phone has not checked in for $((age / 60)) minutes (check it is on, charged, online, and textbee's battery use is Unrestricted)"
    else report sms OK "the SMS phone is online"; fi
  fi
fi

# smsbudget: SMS counted by the app (sms_usage table) against the free plan's limits
if [ -f "$DB" ]; then
  today=$(sqlite3 "$DB" "SELECT COALESCE(SUM(n),0) FROM sms_usage WHERE day=date('now');" 2>/dev/null); today=${today:-0}
  month=$(sqlite3 "$DB" "SELECT COALESCE(SUM(n),0) FROM sms_usage WHERE day>=date('now','-29 days');" 2>/dev/null); month=${month:-0}
  if [ "$today" -ge $((DAY_LIMIT - 10)) ] || [ "$month" -ge $((MONTH_LIMIT - 30)) ]; then
    report smsbudget BAD "SMS budget almost used: $today/$DAY_LIMIT today, $month/$MONTH_LIMIT in 30 days. Receipt SMS are paused to keep sign-in codes working; upgrade textbee or add a second phone"
  else report smsbudget OK "SMS budget fine ($today/$DAY_LIMIT today, $month/$MONTH_LIMIT in 30 days)"; fi
fi

# email: once an hour, log in to Gmail SMTP (a revoked app password would silently stop every email)
if [ -n "$SMTP_USER" ] && [ -n "$SMTP_PASS" ] && { [ "$(date +%M)" -lt 5 ] || [ "${1:-}" = "--email-check" ]; }; then
  n=$(mktemp); chmod 600 "$n"; printf 'machine %s login %s password %s\n' "${SMTP_HOST:-smtp.gmail.com}" "$SMTP_USER" "$SMTP_PASS" > "$n"
  port=${SMTP_PORT:-465}; if [ "$port" = 465 ]; then url="smtps://${SMTP_HOST:-smtp.gmail.com}:465"; else url="smtp://${SMTP_HOST:-smtp.gmail.com}:$port"; fi
  smtp_ok() { curl -s --max-time 30 --ssl-reqd --url "$url" --netrc-file "$n" -X NOOP >/dev/null 2>&1; }
  prev=$(cut -d' ' -f1 "$STATE/email" 2>/dev/null); last=$(cut -d' ' -f2 "$STATE/email" 2>/dev/null); last=${last:-0}
  if smtp_ok || { sleep 20; smtp_ok; }; then
    [ "$prev" = BAD ] && sms_owner "Deftar OK again: email sending works."
    echo "OK $NOW" > "$STATE/email"; log "email check ok"
  else
    log "email check FAILED"
    if [ "$prev" != BAD ] || [ $((NOW - last)) -ge 21600 ]; then sms_owner "Deftar alert: Gmail refuses the app's login, so no email (codes, receipts) goes out. Check the Gmail app password."; echo "BAD $NOW" > "$STATE/email"; fi
  fi
  rm -f "$n"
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
