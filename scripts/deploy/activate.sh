#!/usr/bin/env bash
# Runs on the Azure VM as the "deploy" user (called by .github/workflows/ci-cd.yml) with the new release's commit id.
# Data never lives in a release: it is in /var/lib/dafter (DAFTER_DATA_DIR in /etc/dafter/dafter.env).
set -euo pipefail
REV="$1"
ROOT=/srv/dafter
NEW="$ROOT/releases/$REV"

# Before the one-time cut-over (scripts/deploy/server-setup.sh) the old install still serves: just stage the release.
if [ ! -f "$ROOT/.cutover-done" ]; then
  echo "Release $REV staged in $NEW (cut-over not done yet; the current site keeps running)"
  exit 0
fi

# 1. consistent backup of the data before switching (root-owned helper, keeps the last 10)
sudo /usr/local/bin/dafter-backup

# Keep the previous releases' static files too: a phone that still has an older page open can then load its
# lazy chunks (receipt PDF, sheets…) instead of failing after a deploy. Never overwrites this release's files.
for old in $(ls -1dt "$ROOT"/releases/*/ | head -4); do
  old=${old%/}; [ "$old" = "$NEW" ] || [ ! -d "$old/.next/static" ] || cp -rn "$old/.next/static/." "$NEW/.next/static/" 2>/dev/null || true
done

# Next.js cache (resized images etc.) goes to a writable folder outside the read-only release
mkdir -p "$NEW/.next" && rm -rf "$NEW/.next/cache" && ln -sfn /var/cache/dafter "$NEW/.next/cache"

# 2. remember the current release (for rollback), then switch the symlink atomically and restart
[ -L "$ROOT/current" ] && readlink -f "$ROOT/current" > "$ROOT/previous"
ln -sfn "$NEW" "$ROOT/current.tmp" && mv -Tf "$ROOT/current.tmp" "$ROOT/current"
sudo /usr/bin/systemctl restart dafter

# 3. keep the last 5 releases (never the current or previous one)
keep_cur=$(readlink -f "$ROOT/current"); keep_prev=$(cat "$ROOT/previous" 2>/dev/null || true)
ls -1dt "$ROOT"/releases/*/ | tail -n +6 | while read -r d; do
  d=${d%/}; [ "$d" = "$keep_cur" ] || [ "$d" = "$keep_prev" ] || rm -rf "$d"
done
echo "Activated $REV"
