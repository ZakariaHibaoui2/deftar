# Dafter - hackathon app

Dafter digitises the Moroccan hanout credit notebook with customer co-signatures,
itemised receipts, a wallet, saved cards and a combined admin/transaction console.
Arabic (Darija) is the default; French and English are available in every app.

## Run

```powershell
npm install
npm run build
npm start -- -p 3210 -H 0.0.0.0
```

Open http://localhost:3210. The root opens the app sign-in screen.
For development: `npm run dev -- -p 3210`.

| Screen | Route | Demo access |
| --- | --- | --- |
| Customer | `/c` | Sign in with phone/email, or choose Fatima and PIN `1234` |
| Shop | `/m` | Shop PIN `0000` |
| Admin + transactions | `/admin` | Admin code `2026` |
| Presentation stage | `/stage` | Optional presenter view |

`/admin?demo=1`, `/m?demo=1` and `/c?as=c-fatima` are presentation shortcuts.
They create a demo session with all roles. Use the normal login to test role isolation.
`/ops` is an alias for the admin console; `/live` opens the app.
To demonstrate a saved card, create a phone account, open Profile, then Add card.
Use test number `4242 4242 4242 4242`, a future expiry and any three-digit CVC.
Enter the simulated SMS code displayed by the app; the saved card flies into the wallet.

## Prototype boundaries

The shared ledger, sessions, permissions and card metadata persist locally. Bank/HPS
processing and bank SMS are simulated; derived switch references and risk scores are
stable demo values. The CMI card presentation uses a demo prefix convention (6/9),
not an issuer lookup. Full card numbers and CVC values are not persisted.
Email delivery depends on configuration; otherwise the app shows a preview.

`DAFTER_SHOP_PIN`, `DAFTER_ADMIN_CODE` and `DAFTER_SECRET` override demo defaults.
Requires Node.js 24 or newer. Data defaults to `.data`; `DAFTER_DATA_DIR` selects an independent store.
The ledger, checkout sessions, transaction records and activity log are committed to
`.data/dafter.sqlite`. Existing `live.json` data is migrated automatically on first start;
the original file is retained. Authentication metadata remains in `auth.json`.
Keep presentation/demo shortcuts on a trusted demo environment.

## Checks

```powershell
node --test tests/*.test.mjs
npx tsc --noEmit
npm run build
```

Browser acceptance checks use Python Playwright and Chrome. Start a separate server
with a disposable data directory, because the test resets its ledger:

```powershell
$env:DAFTER_DATA_DIR = Join-Path $env:TEMP 'dafter-browser-test'
npm start -- -p 3405 -H 127.0.0.1
# In another terminal:
python tests/app-integration.py
```

The browser check covers phone signup, bank-code verification, saved-card persistence,
merchant credit, customer PIN signature/payment, admin permissions/fraud/drawer, and
Arabic/English phone/desktop layouts. Screenshots are in `tests/shots/` (git-ignored).
`npm run lint` currently reports violations across the existing codebase.

## Instant basket checkout and transaction records

In the shop, tap **Instant checkout**, select products and quantities, and generate a QR.
The customer scans it, checks the exact basket and confirms payment. Each QR expires
after 10 minutes and can be paid only once. Purchases do not change an existing credit tab.
The shop sees confirmation automatically. Card processing remains a demo; wallet
payments debit the persisted Dafter wallet.

The shop's **Transactions** tab and the admin's **Transaction database** link show stored
records, itemised receipts and the activity log. Direct route: `/transactions`.
Run `python tests/checkout-browser.py` on the disposable server to check the customer
picker, QR checkout, wallet debit, duplicate protection, database access and helpers.
Run `node scripts/audit-i18n.cjs` to list missing Arabic translations in active app
labels and server errors. Brand names and currency/network abbreviations stay intact.
