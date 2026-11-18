# Dafter continuation — 18 November 2026

The current working branch is `hackathon-final`. Changes remain local; nothing was
pushed to GitHub during this continuation. Collaborators need a reviewed commit
and push before they can obtain this working copy's changes.

## Eight-part task

1. Real accounts: the previous cleanup backup exists at
   `.data/backups/pre-cleanup-2026-11-17T22-06-54`. Fresh installations have no seeded
   customers or shop. Signup rejects preview-code ownership verification unless
   the explicit test-only switch is enabled. This continuation did not delete
   existing accounts or write test records to the real database.
2. Email: Resend-backed account emails use the shared queue and branded templates.
   Welcome, shop opening, credit, signature, purchase, payment, top-up and security
   events passed the isolated dry-run browser check. Real inbox arrival has not
   been established.
3. Listen: removal verified in shop and customer sheets at desktop and phone widths;
   removed voice endpoints return 404.
4. Store items: publishing, immediate customer visibility, photo optimisation,
   owner-only permissions, editing, unpublishing and deletion verified.
5. Product photos: 12 catalog photos already exist. Generation prompts now cover
   all 32 catalog products plus the default placeholder. The remaining 21 images
   have not been generated: ComfyUI on port 8000 was offline. No Higgsfield credits
   were spent. Once ComfyUI and the configured SDXL checkpoint are ready,
   `python -X utf8 scripts/gen-photos.py` skips existing files and generates the
   missing assets as 512px WebP using the existing common studio style.
6. QR: desktop and phone checks confirm the essential QR/label remains without
   local address or extra instructions.
7. Purchase history: consolidated history has filters/search and stacked mobile
   rows. The browser check also covers Arabic RTL layout.
8. PDF receipts: integrated browser-only download includes store, customer, date,
   item quantities/prices, total, payment/status/signature and transaction ID.
   A real app journey through isolated signup, credit and signature downloaded
   a valid PDF. Save/open fallback remains available. PDFs are rasterised to
   preserve Arabic shaping; use the HTML receipt for selectable/accessible text.

## Changes made while resuming

- Finished integration verification for `src/components/live/receipt.tsx`,
  `receipt-download.tsx` and `src/lib/receipt-pdf.ts`, with checks under
  `tests/receipt-pdf-*.py`.
- Localised PDF error text and invalid-item errors in `dict-v6.ts`; translated
  the card expiry placeholder in `dict-cards.ts`. The translation audit reports
  no missing dictionary keys, and duplicate-key/Darija tests pass.
- Updated `tests/store-items.py` to use the current mobile Items tab label.
  Notification checks use disposable accounts and data rather than removed demo
  endpoints. The React PDF control check can start its own disposable server.
- Updated `README.md` to remove obsolete demo credentials/routes and document
  real signup, providers, storage, checks and branch-based collaboration.
- Added the missing product prompts to `scripts/gen-photos.py`.
- Patched `next` and matching `eslint-config-next` from 16.4.2 to 16.4.6 in
  `package.json` and `package-lock.json`. The production build passes. This fixes
  the cache-disclosure advisories reported by the build:
  [GHSA-mfr8-8qww-v76h](https://github.com/vercel/next.js/security/advisories/GHSA-mfr8-8qww-v76h)
  and [GHSA-vc7v-qv4w-wrv8](https://github.com/vercel/next.js/security/advisories/GHSA-vc7v-qv4w-wrv8).
  Other dependency audit findings remain; no broad forced dependency rewrite was made.

## Configuration still needed for actual delivery

Use `.env.example` and `docs/NOTIFICATIONS.md`. Email requires `RESEND_API_KEY`
and a valid `DAFTER_EMAIL_FROM`; optionally set `DAFTER_EMAIL_REPLY_TO`.
SMS requires `SMS_PROVIDER` and its Twilio/Infobip credentials, with
`NOTIFY_DRY_RUN=0`. WhatsApp requires its token, phone number ID, webhook secrets
and approved templates. `PUBLIC_BASE_URL` must match the externally reachable
HTTPS callback address. `DAFTER_ADMIN_CODE` enables admin login. Keep
`DAFTER_ALLOW_SCREEN_CODES` unset on the real app.

Provider simulations validate application behaviour, retry/fallback logic and
signed webhooks. They do not prove real SMS, WhatsApp or email delivery. No paid
provider requests or outward-facing tunnel were started during this continuation.

## Verification results

- Production build and TypeScript: passed with Next.js 16.4.6.
- Unit tests: 39 passed; targeted ESLint for receipt and translation files passed.
- Real-account browser checks: 17 passed, including rejection of preview-only signup.
- Account-email dry-run checks: 20 passed.
- Listen-removal browser checks: 10 passed.
- Store-item browser checks: 15 passed, including mobile edit/unpublish/delete.
- QR-screen checks: 4 passed at desktop and phone widths.
- History checks: 15 passed, including search/filter/details and Arabic mobile layout.
- Notification UI checks: 10 passed in Darija.
- Local WhatsApp/Twilio provider integration: 32 passed, including signed callbacks,
  retries, fallback, idempotency and STOP opt-outs.
- Real app PDF journey: passed with disposable accounts and ledger.
- Actual PDF download control: all 6 cases passed (Chrome/WebKit, EN/FR/AR).
- Long-receipt pagination: passed in Chrome and WebKit; normal and 30-item receipts
  generate valid PDFs. English and Arabic PDF renders were inspected visually.
  Arabic PDF currency now reads `درهم`; French PDF amounts use French formatting.
- Translation audit: no missing dictionary keys; Darija/duplicate-key tests passed.

Browser-engine/device emulation does not replace testing on physical iPhones and
Android devices. The app preview is served on port 3211. Evidence is under
`tests/shots/real/`, `tests/shots/look/` and temporary `dafter-receipt-*` folders.
