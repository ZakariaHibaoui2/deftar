# Deploy Dafter on Oracle Cloud Always Free

This is the lowest ongoing-cost option shown in the project decision: an Always
Free OCI VM runs Next.js, SQLite, uploaded product photos and the notification
worker in one persistent service. Oracle documents Always Free compute quotas;
regional capacity can be unavailable. The account requires identity verification.

## 1. Create the VM

Create an Ubuntu 24.04 ARM VM in the tenancy's home region using an Always Free
eligible shape (up to 2 OCPUs / 12 GB RAM under the current A1 allowance). Add an
SSH key. In the VCN security list and host firewall allow TCP 22, 80 and 443.
Reserve/assign a public IP. Do not enable paid resources or upgrade the account.

## 2. Clone and configure

SSH to the VM, clone the Dafter repository into `/opt/dafter`, and copy
`.env.example` to `.env.local`. Set a long random `DAFTER_SECRET`, a private
`DAFTER_ADMIN_CODE`, and the real public URL. Keep secrets out of Git and shell
history. Set `DAFTER_DATA_DIR=/opt/dafter/.data` if desired.

Configure email with either a Resend key and sender/domain approved by Resend, or
Gmail SMTP (`SMTP_USER` plus a Google app password with 2-Step Verification).
For live delivery set `EMAIL_DRY_RUN=0` only after sending a test to an address
you control. Gmail and Resend apply their own quotas and anti-abuse rules.

Configure SMS by installing SMS Gateway for Android on an always-connected
Android phone with a Moroccan SIM. Create gateway credentials in the app, then
set `SMS_PROVIDER=android`, `SMSGATE_USERNAME`, `SMSGATE_PASSWORD`, and a webhook
signing key. Delivery charges use the mobile plan/SIM. Enable SMS only after an
OTP test to a number you control. Leave `NOTIFY_DRY_RUN=1` until both providers
are tested; then set it to `0` for live notifications.

## 3. Start the service

From the repo checkout run:

```bash
sudo APP_DIR=/opt/dafter APP_USER=ubuntu bash scripts/oracle-cloud-init.sh
```

The script installs Node 24, builds the app, and configures systemd plus Nginx.
Check `sudo systemctl status dafter` and `sudo journalctl -u dafter -f`.

## 4. DNS and HTTPS

**Free, no domain needed:** run `sudo APP_DIR=/opt/dafter bash scripts/oracle-https.sh`. It serves Dafter at
`https://<public-ip-with-dashes>.sslip.io` with an automatic Let's Encrypt certificate (Caddy), opens ports 80/443
in the Ubuntu image's iptables, sets `PUBLIC_BASE_URL` and restarts the app. Use `DOMAIN=your.domain` instead
once you own a domain. The manual Nginx + Certbot route below also works.


Point a domain you control at the VM public IP. The app needs a stable public
HTTPS URL for secure cookies and provider webhooks. Issue a Let's Encrypt
certificate using Certbot after DNS resolves, configure Nginx for TLS, then set
`PUBLIC_BASE_URL=https://your-domain` and restart the service. Do not expose the
app or enable live OTP delivery over plain HTTP. Configure OCI's network security
list as well as UFW; both layers must allow HTTPS.

## 5. Validate

Use an isolated test account and customer data. Verify: signup by email, SMS OTP,
email receipt, notification preferences/consent, STOP opt-out and webhook
delivery reports. The app's default is safe dry-run; actual delivery requires
provider credentials, HTTPS callbacks, and a reachable Android gateway.

## Limits

Free VM availability, email quotas, phone coverage, SIM plan and gateway uptime
are external dependencies. This setup makes delivery available from anywhere;
it cannot promise uninterrupted SMS if the Android phone, carrier or internet is
offline. Oracle Free Tier terms and quotas may change.
