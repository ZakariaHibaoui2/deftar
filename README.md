# Dafter - hackathon app

Dafter digitises the Moroccan hanout credit notebook with customer co-signatures,
itemised receipts, a wallet, saved cards and a combined admin/transaction console.
Arabic (Darija) is the default; French and English are available in every app.

## Run

```powershell
npm ci
npm run build
npm start -- -p 3210 -H 0.0.0.0
```

Open http://localhost:3210. The root opens the app sign-in screen.
For development: `npm run dev -- -p 3210`.

| Screen | Route | Access |
| --- | --- | --- |
| Customer | `/c` | Verified customer account |
| Shop | `/m` | Verified store owner |
| Admin console | `/admin` or `/ops` | Shop owners only: signed in to their shop + the console code they set in the shop app (Growth tab); shows their own shop |
| Transactions | `/transactions` | Authorised account; role permissions apply |

There are no seeded customers or demo sign-in shortcuts. Choose customer or shop
at `/login`, verify your own phone/email, then create your name and PIN. An account
is not created from an on-screen preview code on a normally configured server.
The first eligible verified shop account claims the store; another account cannot
take it over. `DAFTER_SHOP_OWNERS` can restrict eligible accounts.

Store owners can add photos, descriptions, prices, stock and drafts, and publish,
edit, unpublish or delete their items. Uploaded photos are optimised to WebP.
Published items appear on the customer shelf and in the store's item picker.

Expanded receipts provide a PDF download and a Save/open link. PDFs preserve
Arabic shaping by rasterising pages; the original HTML receipt remains accessible
and selectable. The purchase history has search, filters and stacked phone rows.

## Notifications and configuration

Copy `.env.example` to `.env.local` and configure the providers before real signup.
Keep credentials in the environment file. See [notification setup](docs/NOTIFICATIONS.md).

| Purpose | Variables |
| --- | --- |
| Email (Gmail SMTP or Resend) | `SMTP_USER` + `SMTP_PASS`, or `RESEND_API_KEY`; `DAFTER_EMAIL_FROM`, optional `DAFTER_EMAIL_REPLY_TO` |
| Email simulation | `EMAIL_DRY_RUN=1` logs queued account emails instead of sending |
| SMS | `SMS_PROVIDER=android` (default; SMS Gateway for Android credentials), or Twilio/Infobip credentials from `.env.example` |
| WhatsApp | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` |
| SMS/WhatsApp simulation | `NOTIFY_DRY_RUN=1` (default); set `0` with configured providers for real delivery |
| Public links/callbacks | `PUBLIC_BASE_URL` |
| Admin | `DAFTER_ADMIN_CODE` (at least 6 characters) |
| Optional owner allowlist | `DAFTER_SHOP_OWNERS` (verified emails/E.164 phones, comma-separated) |

Without configured providers, real phone/email ownership verification cannot
complete. Leave `DAFTER_ALLOW_SCREEN_CODES` unset on the real app; disposable test
servers explicitly enable it. `EMAIL_DRY_RUN` controls queued account emails;
login email codes use the configured SMTP or Resend provider. Provider acceptance
and simulated delivery checks do not prove arrival on a real phone or in an inbox.

**Live:** https://deftar-aui.duckdns.org (Azure for Students VM, always on). Every push to `main` is tested and
deployed automatically by GitHub Actions; data and production settings live outside the releases.
See [Azure deploy and CI/CD](docs/DEPLOY-AZURE.md). (Older option: [Oracle Cloud setup](docs/DEPLOY-ORACLE.md).)

## Run it on your computer (teammates)

Requires Node.js 24 or newer and Git.

```bash
git clone https://github.com/ZakariaHibaoui2/dafter.git   # first time only
cd dafter
git checkout main && git pull           # always start from the latest main
git checkout -b your-feature            # your own branch for your changes
npm install                             # run again after every pull that changes package.json
cp .env.example .env.local              # Windows PowerShell: Copy-Item .env.example .env.local
```

For local development, edit `.env.local` and set:

```bash
DAFTER_ADMIN_CODE=choose-6-or-more-characters
DAFTER_ALLOW_SCREEN_CODES=1   # your computer only: sign up with the code shown on screen
```

Then start the app and open http://localhost:3000:

```bash
npm run dev
```

**Your screen will not look like a teammate's at first, and that is expected:**

- **No shared data.** The shop, accounts, customers, items and transactions live in `.data/`
  on each computer and are never in Git. A fresh clone starts empty. Sign in as
  **"I run a shop"**, open the shop, then sign up a customer in another browser
  (or a private window) to see the full app.
- **No shared settings.** `.env.local` is personal. Without the two lines above you
  cannot sign up locally, because no SMS/email provider is configured.
- **Old code or packages.** If the screens still differ, run `git pull` on `main`,
  `npm install`, delete the `.next` folder, restart `npm run dev`, and hard-refresh
  the browser (Ctrl+Shift+R). Make sure your branch started from the latest `main`
  (`git rebase origin/main` updates an older branch).

Never commit `.data/` or `.env.local`; both are ignored by Git on purpose.

## Working together

Each collaborator uses their own clone and feature branch. Push your branch and
open a pull request against the team's agreed integration branch. Assign separate
tasks before editing the same files. Git shares committed code; local databases,
environment files and uncommitted changes are not shared. Each developer needs
their own local configuration. Do not commit `.data` or environment secrets.

## Prototype boundaries

The shared ledger, sessions, permissions and card metadata persist locally. Bank/HPS
processing and bank SMS are simulated; derived switch references and risk scores are
stable demo values. The CMI card presentation uses a demo prefix convention (6/9),
not an issuer lookup. Full card numbers and CVC values are not persisted.
Email delivery depends on configured providers. Displayed preview codes do not prove ownership.

`DAFTER_ADMIN_CODE` enables the operations console; `DAFTER_SECRET` overrides the locally generated signing secret.
Requires Node.js 24 or newer. Data defaults to `.data`; `DAFTER_DATA_DIR` selects an independent store.
The ledger, checkout sessions, transaction records and activity log are committed to
`.data/dafter.sqlite`. Existing `live.json` data is migrated automatically on first start;
the original file is retained. Authentication metadata remains in `auth.json`.
Bank/HPS card processing and bank-card SMS verification remain simulated prototype flows.

## Checks

```powershell
node --test tests/*.test.mjs
npx tsc --noEmit
npm run build
```

Browser checks use Python Playwright and a production build. Run them sequentially
because their harnesses share test ports. Each starts a server with disposable data
and simulated delivery, then removes its data; the real ledger is not reset.

```powershell
python -X utf8 tests/real-users.py
python -X utf8 tests/emails-e2e.py
python -X utf8 tests/no-listen.py
python -X utf8 tests/store-items.py
python -X utf8 tests/qr-screen.py
python -X utf8 tests/history.py
python -X utf8 tests/receipt-pdf-journey.py
python -X utf8 tests/notify-ui.py
node tests/notify-live.mjs
```

`notify-live.mjs` uses local provider simulators for HTTP calls and signed webhooks.
Screenshots are in `tests/shots/` (git-ignored). Existing lint violations elsewhere
in the codebase are separate from these acceptance checks.

## Instant basket checkout and transaction records

In the shop, tap **Instant checkout**, select products and quantities, and generate a QR.
The customer scans it, checks the exact basket and confirms payment. Each QR expires
after 10 minutes and can be paid only once. Purchases do not change an existing credit tab.
The shop sees confirmation automatically. Card processing remains a demo; wallet
payments debit the persisted Dafter wallet.

The shop's **Transactions** tab and the admin's **Transaction database** link show stored
records, itemised receipts and the activity log. Direct route: `/transactions`.
Run the checkout unit tests and the browser checks above for QR, history and receipt flows.
Run `node scripts/audit-i18n.cjs` to list missing Arabic translations in active app
labels and server errors. Brand names and currency/network abbreviations stay intact.
