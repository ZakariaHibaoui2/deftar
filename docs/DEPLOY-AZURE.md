# Deploy on Azure for Students (free, no credit card)

Live: https://deftar-aui.duckdns.org (also https://deftar-aui.spaincentral.cloudapp.azure.com)

The short name is a free DuckDNS subdomain pointing at the VM's public IP (158.158.72.231).

- Subscription: Azure for Students (school email, $100 credit / 12 months, no card).
- Allowed regions for the student subscription: spaincentral, italynorth, germanywestcentral, belgiumcentral, austriaeast.
- Server: Standard_B2ats_v2 (free-services size), Ubuntu 24.04, 64 GB P6 SSD, Spain Central.

## 1. Create the server (Azure Cloud Shell, Bash)
    bash scripts/azure-create-vm.sh
Prints the public IP and DNS name, opens ports 22/80/443.

## 2. Install Dafter (from your PC)
    git bundle create dafter.bundle hackathon-final
    scp dafter.bundle server.env scripts/azure-setup.sh azureuser@<ip>:~/
    ssh azureuser@<ip> "DOMAIN=deftar-aui.duckdns.org bash azure-setup.sh"
    # HTTPS for both names:
    ssh azureuser@<ip> "sudo APP_DIR=/opt/dafter DOMAIN=deftar-aui.duckdns.org EXTRA_DOMAINS=deftar-aui.spaincentral.cloudapp.azure.com bash /opt/dafter/scripts/oracle-https.sh"
`server.env` is private (never committed): SMTP_*, DAFTER_EMAIL_FROM, SMS_PROVIDER=textbee + TEXTBEE_API_KEY,
DAFTER_SECRET, DAFTER_ADMIN_CODE, EMAIL_DRY_RUN=0, NOTIFY_DRY_RUN=0. Never set DAFTER_ALLOW_SCREEN_CODES on the server.

The setup adds 4 GB swap, installs Node 24, builds, runs Dafter under systemd and serves HTTPS with Caddy
(Let's Encrypt certificate, renewed automatically).

## Update after new commits
Re-run step 2 (the script pulls the new bundle, rebuilds and restarts).
