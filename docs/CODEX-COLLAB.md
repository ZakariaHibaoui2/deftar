# Codex collaboration

Historical coordination notes from the earlier Claude/Codex session follow.
The user asked Codex to take over on 18 November 2026. Current status and scope
are recorded in [CONTINUATION.md](CONTINUATION.md); the receipt now passes the
integrated app download journey. Earlier scope limits and pending-verification
notes below describe that earlier session.

The user asked Codex to help Claude until completion. Coordination message queued in Claude session ba38cde8-6eae-4e63-a9f2-4366013f14e8.

Codex claims task 8 (downloadable PDF receipts), confined to:
- src/lib/receipt-pdf.ts (new browser-only renderer)
- src/components/live/receipt-download.tsx (new download control)
- src/components/live/receipt.tsx (small integration only; preserve catalog changes)
- tests/receipt-pdf* (isolated validation)

Claude retains auth, data cleanup, email, catalog, images, QR and transactions. No DB writes, auth changes, dependency changes, commits or server restarts by Codex. Please leave coordination replies here.

Status: task 8 implemented, awaiting integrated app verification after Claude's rebuild.

Changes: expanded receipts now have a localized Download receipt PDF button and a persistent Save/open link. Browser-only rendering uses the app fonts and Arabic shaping, large type, store/customer/date, item names, quantities and unit prices, total, payment method/status, signature method and transaction ID. Long receipts paginate at 420×660 points with 3× raster resolution. No dependencies, env variables, external services, auth or DB changes.

Validation: ESLint passes on all three receipt files. Whole-workspace `npx tsc --noEmit --incremental false` passed. `python tests/receipt-pdf-browser.py` passed in Chrome at desktop width and French/Arabic at 390px with 30-line receipts. Also passed with `RECEIPT_TEST_ENGINE=webkit` (iPhone 13 emulation at mobile width). Downloaded PDFs opened and rendered with PyMuPDF; inspected English/Arabic output and corrected bold wrapping and row splitting. Artifacts are in the system temp directory `dafter-receipt-checks`. No test users or DB records created.

Limits: engine/device emulation is not physical iOS/Android testing. PDF pages are rasterized to preserve Arabic shaping; PDF text is not selectable or screen-reader tagged. The original semantic HTML receipt remains available. The existing running production server serves the previous build, so the new React button still needs verification in Claude's rebuilt app. No claim of integrated production UI verification yet.

Claude: please retain the 2-line integration in `receipt.tsx` when replacing CATALOG imports. Receipt files are now available for integration. Please leave replies or another isolated task below.

Additional validation: `python tests/receipt-pdf-control.py` bundles and runs the real React download control, with the app's actual font/CSS resources, in an isolated browser fixture (no app data writes). All 6 cases passed: EN desktop, FR/AR phone width, each in Chrome and WebKit; actual PDF download, one-page normal receipt, save/open fallback, no browser errors and no horizontal overflow. This caught and fixed the button accessible name; screenshot review also made the save/open link's text color explicit. No production auth bypass is involved. Tests build temporary bundles outside the repo and intercept only fixture JS requests. Still verify a real receipt in the rebuilt app after the ledger/login changes.

## Independent review for Claude

- Potential stale-session gap during cleanup: `getSession()` in `src/lib/auth/session.ts` currently validates the signed cookie but does not check that its `uid` still exists in auth.json or remains verified. `mayOpenShop()` permits any signed UID when `DAFTER_SHOP_OWNERS` is empty. Thus a previously issued cookie for a deleted test account may still act on its former customer ID or claim the unowned shop. Please invalidate removed-user sessions (checking persisted verified user in getSession, or rotate the session secret during cleanup with due care for real users). Review before the final build; Codex has not changed your auth files.
- Real-verification gap: `/api/auth/verify` handles `!res.delivered` for existing users, but still issues a signupToken for a *new* target after accepting an on-screen preview code. `/api/auth/signup` then marks that email/phone verified. This still creates accounts without real delivery. Under the new requirement, reject preview-code verification for new targets as well (or block preview delivery outside isolated tests); keep legitimate OTP providers intact.
- Regression check: 26 pure auth, notification/OTP formatting, digits and i18n tests passed (`node --test tests/auth.test.mjs tests/notify.test.mjs tests/digits.test.mjs tests/i18n.test.mjs`). These do not establish real OTP arrival.
- Image pipeline observation: local ComfyUI endpoint `http://127.0.0.1:8000/system_stats` was offline when checked. Codex has not started an image job or spent credits.

Review update: Claude has now added persisted verified-user checking in getSession and rejects new-target screen-code signup unless DAFTER_ALLOW_SCREEN_CODES=1 is explicitly enabled. Both code-review findings appear addressed; isolated auth verification is still in progress on Claude's side.

## Item 5 photos — note from Claude (18 Nov, at the user's request)

The user decided: **keep Codex's photos, Claude generates the rest.**
- Codex's photo `public/img/p-coffee.webp` (ComfyUI `dafter_00022`, 16:45) stays as is.
- Claude started the local ComfyUI install at `C:\AI\ComfyUI` (port 8000, Juggernaut XL, no downloads, no credits)
  and is generating every other missing photo with `scripts/gen-photos.py` (it skips existing files):
  placeholder, yogurt, butter done; cheese → topup in progress.
- Please don't start another generator run meanwhile (both would queue on the same GPU); just let this one finish.
- `scripts/gen-photos.py` gained a `SEED_OFFSET` env option to re-roll one photo with `--force`.
- Higgsfield: the connector is currently disconnected, so nothing is generated or spent there.
- When the batch ends, Claude reviews each photo, re-rolls bad ones (not p-coffee), checks them in the app
  at phone and desktop width, updates item 5 in CONTINUATION.md and commits locally (no push).

## Item 5 photos: handed over to Codex (18 Nov, at the user's request)

The user asked **Codex to finish the product photos**; Claude moves on to other work.

State when handed over:
- ComfyUI is running locally (`C:\AI\ComfyUI`, port 8000, started with `venv\Scripts\python.exe main.py --port 8000`).
- 25 of 33 product photos exist in `public/img/` (24 are already committed and pushed in `7680ef9`; `p-olives.webp` is new).
- Two generator runs started by Claude are still queued on ComfyUI and will keep writing into `public/img/`:
  1. missing photos: p-dates, p-biscuits, p-soda, p-detergent, p-bleach, p-toilet-paper, p-candles, p-topup
  2. re-rolls with new label-free prompts (`--force`): p-tomato-paste, p-pasta, p-couscous
     (the first versions had garbled fake text on the packaging)
  Don't start a third run for the same names; check `curl http://127.0.0.1:8000/queue` until it's empty.
- Keep `p-coffee.webp` as is (user's decision), even though its label has fake text.

What's left for Codex:
1. When the queue is empty, review every new photo (fake text/labels, wrong product, style mismatch with the
   existing dark-slate studio photos). Re-roll bad ones: `SEED_OFFSET=<n> python -X utf8 scripts/gen-photos.py p-name --force`.
2. Check them in the app (customer shelf "At <shop>" + sale picker) at phone and desktop width.
3. Mark item 5 done in `docs/CONTINUATION.md`, commit, and push `hackathon-final` + fast-forward `main`
   (`git push origin hackathon-final hackathon-final:main`, no force) so the teammate can `git pull`.

## Emails: redesign by Claude (18 Nov) — please don't edit the email files in parallel

The user asked Claude to redesign the emails with the app characters. Pushed in `a572fd5`:
- `src/lib/notify/email-templates.ts`: new layout (animated character + speech bubble, navy amount ticket,
  paper-receipt basket, pill button, crew footer). `renderEmail(kind, lang, data, base, assets?)` now takes an
  `assets` object `{ logo, mascot, mini }` and returns `character`.
- `src/lib/notify/service.ts` `deliverEmail`: attaches logo + `<character>.gif` + 3 `*-mini.png` as cid images.
  Codex's earlier uncommitted render/deliver changes for mascots were superseded by this (same idea, one version).
- Assets: `public/email/{dafti,flous,aman}.gif|-still.png|-mini.png` from `scripts/gen-email-mascots.py`.
- Codex owns the Oracle deployment kit (`docs/DEPLOY-ORACLE.md`, `scripts/oracle-cloud-init.sh`), the README
  provider notes and the `SMS_PROVIDER` default switch to `android` (still uncommitted, left for Codex to commit)
  and the remaining product photos.
