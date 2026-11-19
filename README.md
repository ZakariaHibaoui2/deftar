<p align="center">
  <a href="https://deftar-aui.duckdns.org"><img src="docs/readme/banner.webp" alt="Deftar: the hanout credit notebook, signed by both sides" width="100%"></a>
</p>

<p align="center">
  <a href="https://github.com/ZakariaHibaoui2/deftar/actions/workflows/ci-cd.yml"><img src="https://github.com/ZakariaHibaoui2/deftar/actions/workflows/ci-cd.yml/badge.svg?branch=main" alt="CI/CD"></a>
  <a href="https://deftar-aui.duckdns.org"><img src="https://img.shields.io/badge/live-deftar--aui.duckdns.org-5cf0c8?style=flat&logo=googlechrome&logoColor=white" alt="Live app"></a>
  <img src="https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs&logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Node-24-5fa04e?logo=nodedotjs&logoColor=white" alt="Node 24">
  <img src="https://img.shields.io/badge/Darija%20·%20FR%20·%20EN-RTL%20first-7a6aff" alt="Darija, French, English">
</p>

<p align="center">
  <b><a href="https://deftar-aui.duckdns.org">Open the live app</a></b> ·
  <a href="#-features">Features</a> ·
  <a href="#-how-it-works">How it works</a> ·
  <a href="#-run-it-locally">Run locally</a> ·
  <a href="#-deploy--cicd">Deploy</a> ·
  <a href="#-tests">Tests</a>
</p>

---

**Deftar (دفتر)** digitises the paper credit notebook every Moroccan *hanout* keeps. The shop records what a neighbour takes on credit,
the customer **co-signs every line on their own phone**, and both sides hold the exact same receipt. Customers pay back by QR, wallet or cash,
see their balance in **every shop they buy from**, and receive codes and receipts by **SMS and email**. Darija comes first, with French and English.

> Built for the **HPS ImpactPay Africa Hackathon 2026** · Al Akhawayn University in Ifrane

## ✨ Features

<img src="docs/readme/customer-app.webp" alt="Customer app: sign-in, home, signing a line, receipt" width="100%">

| For customers | For shop owners |
| --- | --- |
| 🖊️ **Co-sign every credit line** with fingerprint, PIN or a basic-phone SMS; refuse what isn't yours | 📒 **Digital karné**: record credit by tapping items, see who owes what and since when |
| 🏪 **Many shops, one app**: an exact balance and limit per shop, plus the total owed | ➕ **Add customers** by the phone or email of their Deftar account |
| 🧾 **Itemised receipts**, a PDF download, and receipts by email | 📲 **Instant QR checkout** and remote payment requests that pop up on the customer's phone |
| 👆 **Fingerprint sign-in** (passkeys) after the first sign-up; a 60-day session | 🛒 **Your shelf**: publish items with photos, prices and stock |
| 💳 **Wallet & cards**, pay by QR from anywhere | 📈 **Deftar Score** and growth tips; reminders by SMS |
| 🔔 **SMS + email** notifications, in Darija, French or English | 🛡️ **Admin console** for owners only (their own code), with transactions, messages and audit |

<img src="docs/readme/shop-app.webp" alt="Shop app on desktop and phone" width="100%">

<img src="docs/readme/multi-shop.webp" alt="My shops sheet, Darija home screen, shop karné" width="100%">

**Also inside**
- **Real accounts only**: sign-up needs a code really delivered by Gmail or SMS (never shown on screen).
- **Tamper-evident ledger**: an SHA-256 audit chain; editing any stored line is detected.
- **Installable**: a PWA with a `/download` page (QR + Android/iPhone steps) and an offline page.
- **Accessible, RTL-first UI**: reduced motion, focus states, left-to-right numbers inside Arabic.

## 🔄 How it works

```mermaid
sequenceDiagram
    autonumber
    actor Shop as Shop owner
    participant D as Deftar
    actor C as Customer
    Shop->>D: Add customer (their Deftar phone/email)
    D-->>C: "Hanout X added you" (app + SMS/email)
    Shop->>D: Record credit: Milk ×2, Bread ×4…
    D-->>C: New line to sign (app + SMS/email)
    C->>D: Co-sign with fingerprint / PIN
    D-->>Shop: Signed ✓ (counts in the karné)
    C->>D: Pay by QR / wallet (or cash at the shop)
    D-->>Shop: Payment received, receipt on both sides
```

```mermaid
flowchart LR
    phone["📱 PWA<br/>customer & shop apps"] -- HTTPS --> caddy["Caddy<br/>Let's Encrypt"]
    caddy --> next["Next.js 16<br/>standalone server"]
    next --> ledger[("SQLite ledger<br/>one per shop<br/>+ audit chain")]
    next --> auth[("Accounts<br/>PIN hash · passkeys")]
    next --> gmail["Gmail SMTP<br/>codes · receipts"]
    next --> sms["textbee<br/>SMS from an Android phone"]
    gh["GitHub Actions"] -- "test · build · deploy" --> next
```

## 🧱 Tech stack

| Layer | Choice |
| --- | --- |
| App | Next.js 16 (App Router, Turbopack, standalone output), React 19, TypeScript |
| UI & motion | Tailwind CSS v4, Motion, custom WebGL backdrop, Lucide icons |
| Data | `node:sqlite` (WAL): a ledger per shop, a transactions table, a hash-chained audit log |
| Auth | Email/SMS one-time codes, scrypt PIN hashes, WebAuthn passkeys verified with Node crypto, signed session cookies |
| Messaging | Gmail SMTP via Nodemailer (designed HTML emails with animated mascots), textbee Android SMS gateway |
| Hosting | Azure for Students VM (Spain Central), Caddy HTTPS, systemd, DuckDNS |
| CI/CD | GitHub Actions: type-check, unit tests and build on every push; automatic deploy of `main` with health check and auto-rollback |

## 🚀 Run it locally

Requires **Node.js 24+** and Git.

```bash
git clone https://github.com/ZakariaHibaoui2/deftar.git
cd deftar
npm install
cp .env.example .env.local          # Windows PowerShell: Copy-Item .env.example .env.local
```

For local development, add to `.env.local`:

```bash
DAFTER_ADMIN_CODE=choose-6-or-more-characters
DAFTER_ALLOW_SCREEN_CODES=1   # your computer only: sign up with the code shown on screen
```

```bash
npm run dev                         # http://localhost:3000
```

| Screen | Route | Who |
| --- | --- | --- |
| Start / sign-in | `/` · `/login` | Everyone (customer or shop) |
| Customer app | `/c` | Verified customer |
| Shop app | `/m` | Verified shop owner (each owner runs their own shop) |
| Admin console | `/admin` · `/ops` | Shop owners only, with the console code they set in the shop app (Growth tab) |
| Transactions | `/transactions` | Shop owner |
| Get the app | `/download` | Everyone |

<details>
<summary><b>Why my local app looks empty / different from a teammate's</b></summary>

- **No shared data.** Accounts, shops, customers and transactions live in `.data/` on each computer and are never in Git.
  Sign in as **"I run a shop"**, open your shop, then sign up a customer in another browser and add them from the shop's
  **Karné → New customer**.
- **No shared settings.** `.env.local` is personal. Without the lines above you can't sign up locally (no SMS/email provider).
- **Old code.** `git pull`, `npm install`, delete `.next`, restart `npm run dev`, hard-refresh (Ctrl+Shift+R).

Never commit `.data/` or `.env.local`; both are ignored on purpose.
</details>

<details>
<summary><b>Configuration (.env.local)</b></summary>

| Purpose | Variables |
| --- | --- |
| Email (Gmail SMTP or Resend) | `SMTP_USER` + `SMTP_PASS` (app password), or `RESEND_API_KEY`; `DAFTER_EMAIL_FROM` |
| Email simulation | `EMAIL_DRY_RUN=1` logs account emails instead of sending |
| SMS | `SMS_PROVIDER=textbee` + `TEXTBEE_API_KEY` (free, from your own Android phone); also `android` (SMS Gateway), `httpsms`, Twilio, Infobip |
| SMS simulation | `NOTIFY_DRY_RUN=1` (default); set `0` with a configured provider |
| Public links | `PUBLIC_BASE_URL` |
| Data folder | `DAFTER_DATA_DIR` (default `.data`) |
| Signing secret | `DAFTER_SECRET` (else generated once in the data folder) |
| Dev only | `DAFTER_ALLOW_SCREEN_CODES=1`, `DAFTER_ADMIN_CODE` (opens the console on test machines only) |

See [notification setup](docs/NOTIFICATIONS.md).
</details>

## ☁️ Deploy & CI/CD

**Live:** https://deftar-aui.duckdns.org, always on.

Every push to `main` is tested, built once and deployed by GitHub Actions to the Azure VM ([`ci-cd.yml`](.github/workflows/ci-cd.yml)):
1. The data is backed up first.
2. The new release is switched in atomically.
3. A health check runs; if it fails, the previous release comes back automatically.

Data (`/var/lib/dafter`) and production settings (`/etc/dafter/dafter.env`) live outside every release, so a deploy never touches them.
Full guide: [docs/DEPLOY-AZURE.md](docs/DEPLOY-AZURE.md).

## ✅ Tests

```bash
node --test tests/*.test.mjs     # unit tests (ledger, checkout, auth, Darija house rules, message lengths)
npx tsc --noEmit
npm run build
```

Browser journeys (Python Playwright, isolated servers with disposable data; run one at a time):

| Test | Covers |
| --- | --- |
| `tests/real-users.py` | Real sign-up only, a shop per owner, no screen codes |
| `tests/multi-store.py` | Several shops, a balance per shop, owners isolated |
| `tests/shop-adds-customer.py` | The shop adds a customer, whose app updates live; log-out confirmation |
| `tests/fingerprint-login.py` | Passkey sign-in (virtual sensor), back-button guard, receipt PDF |
| `tests/admin-console.py` | Owner-only console with their own code |
| `tests/emails-e2e.py` · `tests/notify-ui.py` · `node tests/notify-live.mjs` | Emails, SMS settings, signed webhooks |
| `tests/store-items.py` · `tests/remote-pay.py` · `tests/history.py` · `tests/receipt-pdf-journey.py` | Shelf, remote QR payments, history, PDF |

## 📁 Project structure

```
src/
  app/                 routes: / · /login · /c · /m · /admin · /transactions · /download · /api/*
  components/live/     customer, shop, sign-in, receipts, shops switcher, notifications
  lib/live/            ledger model (pure reducer), server store (one ledger per shop), SQLite + audit chain
  lib/auth/            codes, sessions, PINs, passkeys
  lib/notify/          email templates, SMS/email providers, queue
scripts/deploy/        VM release activation and one-time setup
tests/                 unit tests + Playwright journeys
docs/                  deploy, notifications, README images
```

## 🧪 Prototype boundaries

Bank/HPS card processing and bank-card SMS verification are simulated; risk scores and switch references are stable demo values.
Full card numbers and CVCs are never stored. Real money does not move: the wallet and QR payments are recorded in Deftar's ledger.

---

<p align="center"><sub>Made in Morocco 🇲🇦 for the hanouts that keep neighbourhoods running.</sub></p>
