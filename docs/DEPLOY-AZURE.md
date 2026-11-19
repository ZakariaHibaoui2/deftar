# Deploy on Azure for Students (free, no credit card)

Live: https://deftar-aui.duckdns.org (also https://deftar-aui.spaincentral.cloudapp.azure.com)

The short name is a free DuckDNS subdomain pointing at the VM's public IP (158.158.72.231).

- Subscription: Azure for Students (school email, $100 credit / 12 months, no card).
- Allowed regions for the student subscription: spaincentral, italynorth, germanywestcentral, belgiumcentral, austriaeast.
- Server: Standard_B2ats_v2 (free-services size), Ubuntu 24.04, 64 GB P6 SSD, Spain Central.

## 1. Create the server (Azure Cloud Shell, Bash)
    bash scripts/azure-create-vm.sh
Prints the public IP and DNS name, opens ports 22/80/443.

## 2. Install Deftar (from your PC)
    git bundle create dafter.bundle hackathon-final
    scp dafter.bundle server.env scripts/azure-setup.sh azureuser@<ip>:~/
    ssh azureuser@<ip> "DOMAIN=deftar-aui.duckdns.org bash azure-setup.sh"
    # HTTPS for both names:
    ssh azureuser@<ip> "sudo APP_DIR=/opt/dafter DOMAIN=deftar-aui.duckdns.org EXTRA_DOMAINS=deftar-aui.spaincentral.cloudapp.azure.com bash /opt/dafter/scripts/oracle-https.sh"
`server.env` is private (never committed): SMTP_*, DAFTER_EMAIL_FROM, SMS_PROVIDER=textbee + TEXTBEE_API_KEY,
DAFTER_SECRET, DAFTER_ADMIN_CODE, EMAIL_DRY_RUN=0, NOTIFY_DRY_RUN=0. Never set DAFTER_ALLOW_SCREEN_CODES on the server.

The setup adds 4 GB swap, installs Node 24, builds, runs Deftar under systemd and serves HTTPS with Caddy
(Let's Encrypt certificate, renewed automatically).

## Update after new commits
Re-run step 2 (the script pulls the new bundle, rebuilds and restarts).

## CI/CD (GitHub Actions) — automatic deploys
`.github/workflows/ci-cd.yml`:
- **CI** on every pull request and push: `npm ci`, `npx tsc --noEmit`, `node --test tests/*.test.mjs`, `npm run build`
  (lint reports new problems on changed files only, never blocks).
- **CD** on every push to `main`, after CI passes: the CI build (`output: "standalone"`, ~40 MB) is copied to the VM
  as `/srv/dafter/releases/<commit>`, the data is backed up, `/srv/dafter/current` switches to it and Deftar restarts.
  Health check (`/` and `/api/live/state` must answer 200); if it fails, the previous release comes back automatically.
- Deploys never overlap (a second push waits). Manual rollback: Actions → CI/CD → Run workflow → tick "rollback".

On the VM:
| What | Where | Touched by a deploy? |
| --- | --- | --- |
| Data (accounts, ledger DB, uploads, secret) | `/var/lib/dafter` (`DAFTER_DATA_DIR`) | Never |
| Production settings (SMTP, textbee, admin code…) | `/etc/dafter/dafter.env` (root:dafter 640) | Never |
| Backups (before each deploy + daily 03:30 UTC, last 10) | `/var/backups/dafter` | Only adds |
| Releases (last 5) | `/srv/dafter/releases`, live = `/srv/dafter/current` | Yes |

GitHub secrets: `DEPLOY_SSH_KEY` (deploy-only key), `DEPLOY_HOST`, `DEPLOY_KNOWN_HOSTS` (pinned host key).
The `deploy` user can only upload releases, restart Deftar and run the backup helper; the app runs as `dafter`.
One-time server setup: `scripts/deploy/server-setup.sh prepare '<deploy public key>'`, then `cutover`.
Never set `DAFTER_ALLOW_SCREEN_CODES` in `/etc/dafter/dafter.env`.
