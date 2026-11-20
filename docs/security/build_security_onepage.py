"""One-page security & architecture brief (A4). python docs/security/build_security_onepage.py
The detailed version (Deftar-Security-Architecture-detailed.pdf) holds the full explanations behind each line."""
import os
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import BaseDocTemplate, Frame, PageTemplate, Paragraph, Table, TableStyle, FrameBreak, Spacer

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "Deftar-Security-OnePage.pdf")
F = r"C:\Windows\Fonts"
for name, file in [("UI", "segoeui.ttf"), ("UI-B", "segoeuib.ttf"), ("UI-SB", "seguisb.ttf"), ("UI-I", "segoeuii.ttf")]:
    pdfmetrics.registerFont(TTFont(name, os.path.join(F, file)))
pdfmetrics.registerFontFamily("UI", normal="UI", bold="UI-B", italic="UI-I", boldItalic="UI-B")

NAVY = colors.HexColor("#141638"); INK = colors.HexColor("#1d1f3a"); MUTED = colors.HexColor("#5b5e7a")
MAJ = colors.HexColor("#5B4BFF"); MINT = colors.HexColor("#0F9D7A"); LINE = colors.HexColor("#E3E3EE"); ZEBRA = colors.HexColor("#F6F6FB")
W, H = A4
M = 10 * mm
GAP = 5 * mm
HEAD_H = 21 * mm
MAP_H = 60 * mm

st = {
    "h": ParagraphStyle("h", fontName="UI-B", fontSize=9.8, leading=12, textColor=MAJ, spaceBefore=6.5, spaceAfter=1.8),
    "p": ParagraphStyle("p", fontName="UI", fontSize=7.85, leading=10.1, textColor=INK, spaceAfter=0.8),
    "b": ParagraphStyle("b", fontName="UI", fontSize=7.85, leading=10.1, textColor=INK, leftIndent=7, bulletIndent=0, spaceAfter=1.3),
    "cell": ParagraphStyle("cell", fontName="UI", fontSize=7.1, leading=8.9, textColor=INK),
    "cellb": ParagraphStyle("cellb", fontName="UI-SB", fontSize=7.2, leading=8.9, textColor=NAVY),
    "head": ParagraphStyle("head", fontName="UI-SB", fontSize=7.4, leading=9, textColor=colors.white),
}
def h(t): return Paragraph(t, st["h"])
def b(*items): return [Paragraph(t, st["b"], bulletText="•") for t in items]

col_w = (W - 2 * M - 2 * GAP) / 3
top = H - M - HEAD_H
body_h = top - (M + MAP_H + 3 * mm)
frames = [Frame(M + i * (col_w + GAP), M + MAP_H + 3 * mm, col_w, body_h, id=f"c{i}", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0) for i in range(3)]
frames.append(Frame(M, M, W - 2 * M, MAP_H, id="map", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0))

def page(c, doc):
    c.saveState()
    c.setFillColor(NAVY); c.roundRect(M, H - M - HEAD_H + 2 * mm, W - 2 * M, HEAD_H - 2 * mm, 7, fill=1, stroke=0)
    c.setFillColor(colors.white); c.setFont("UI-I", 19); c.drawString(M + 6 * mm, H - M - 10.5 * mm, "deftar")
    c.setFont("UI-B", 12.5); c.drawString(M + 33 * mm, H - M - 10 * mm, "Security & Architecture on one page")
    c.setFont("UI", 7.3); c.setFillColor(colors.HexColor("#C9C7FF"))
    c.drawString(M + 33 * mm, H - M - 15.2 * mm, "Credit counts only when both sides sign. Every money rule runs on the server, is tamper-evident, and is tested before each release.")
    c.setFillColor(colors.HexColor("#5CF0C8")); c.setFont("UI-SB", 6.8)
    c.drawRightString(W - M - 5 * mm, H - M - 6.6 * mm, "deftar-aui.duckdns.org  ·  20 Nov 2026")
    c.setFont("UI", 6.2); c.setFillColor(MUTED)
    c.drawString(M, 5.5 * mm, "Team Four · HPS ImpactPay Africa Hackathon 2026 · Confidential, for the team. Full explanations: docs/security/Deftar-Security-Architecture-detailed.pdf")
    c.restoreState()

doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=M, rightMargin=M, topMargin=M, bottomMargin=M, title="Deftar - Security & Architecture (one page)", author="Team Four")
doc.addPageTemplates([PageTemplate(id="one", frames=frames, onPage=page)])
S = []

# ---------------- column 1
S += [h("Architecture"),
      Paragraph("Installable web app (phones and laptops) → <b>Caddy HTTPS</b> → <b>Next.js server</b> (Node 24, listens on localhost only) → "
                "<b>SQLite ledger</b> + audit chain, accounts file → queue → SMS (Android gateway) / email (Gmail). Azure VM, Ubuntu 24.04, EU (Spain Central).", st["p"]),
      h("Sign-in and sessions"),
      *b("<b>No passwords.</b> Codes by email/SMS: 6 digits, secure random, 5 min, 5 tries, 30 s resend, 6/hour; stored only as salted hashes; never shown on screen.",
         "<b>PIN</b>: scrypt hash (N=16384) + unique salt; 5 wrong tries lock 10 min; same answer for unknown accounts.",
         "<b>Fingerprint / Face ID</b> (WebAuthn passkeys): the biometric never leaves the phone; server stores the public key and verifies challenge, site, origin and counter. One passkey per account, even on a shared phone.",
         "<b>Session</b>: HMAC-SHA256 signed cookie, HttpOnly, Secure, SameSite; checked every request. Customers 60 days, <b>shop owners 7 days</b>.",
         "<b>Devices</b>: each sign-in listed; sign out one or all other devices instantly; email alert on every new sign-in.",
         "<b>PIN re-check</b> (10 min) after fingerprint/code sign-in for: wallet top-up and payments, credit limits, financing, cards, new email/phone, console code."),
      h("Money and ledger integrity"),
      *b("Server enforces every rule; phones are only views.",
         "<b>Two signatures</b>: unsigned or refused lines never count.",
         "<b>Only published items, at server prices</b>; stock and credit limits checked.",
         "<b>Tamper-evident chain</b>: SHA-256 link per line; any later change or deletion is detected.",
         "Shop isolation (owners act only on their shop); customers can't self-join; offline payments capped at 500 DH.",
         "Fraud scoring on the server (gradient-boosted model) freezes wallet transfers on attack.",
         "Card numbers and CVC <b>never stored</b> (brand, last 4, expiry only)."),
      FrameBreak()]

# ---------------- column 2
S += [h("Web and API"),
      *b("<b>Content-Security-Policy</b>: only this site's code and data; no framing; no plug-ins. <b>HSTS</b> 1 year, nosniff, strict referrer, permissions off, COOP, no X-Powered-By.",
         "<b>Subresource Integrity</b>: SHA-256 fingerprint on every script file.",
         "Same-origin check on every state-changing request (CSRF).",
         "<b>Rate limits</b> per address (e.g. 30/min on sign-in) and <b>per account</b> per hour: 30 customers, 60 items, 40 payment requests, 200 credit lines, 40 reminders, 10 receipt emails.",
         "Input validation on every action; photos re-encoded to WebP server-side; webhooks need valid signatures; PINs stripped from all live updates."),
      h("Data and privacy"),
      *b("Minimal data: phone or email, name, PIN. Secrets only as hashes; contacts masked in logs.",
         "No third-party trackers or analytics.",
         "Consent for messages, STOP opt-out; consent manager for credit-pass sharing (Law 09-08 principles).",
         "Deletion when nothing is owed: personal data erased, settled records kept anonymised."),
      h("Messaging"),
      *b("Queue first (SQLite, idempotency keys), worker every 2 s, retries 5 s → 15 min, max 5.",
         "Email: pooled, timeouts, one reconnect retry. SMS: gateway-online check; sign-in code falls back to verified email."),
      h("Server hardening"),
      *b("Only ports 22 / 80 / 443 open; app on 127.0.0.1 as an unprivileged user (systemd).",
         "SSH keys only, root off, 3 tries; <b>fail2ban</b> bans after 4 fails (1 h → 1 week).",
         "Automatic security updates; secrets root-only, never in Git."),
      FrameBreak()]

# ---------------- column 3
S += [h("CI/CD pipeline"),
      Paragraph("<b>Push to main</b> → GitHub Actions: install, type-check, 42 unit tests, build → package → deploy over a <b>pinned SSH host key</b> as a limited "
                "<b>deploy</b> user → activate (backup, atomic switch, restart) → <b>health check → automatic rollback</b> if it fails. "
                "One-click manual rollback. <b>Dependabot</b> + GitHub alerts; 0 known production vulnerabilities.", st["p"]),
      h("Backups and monitoring"),
      *b("Daily (03:30) and before every deploy; last 10 kept locally (root-only).",
         "<b>AES-256</b> encrypted (PBKDF2, 200k iterations) → private <b>Azure Blob</b>, 30-day retention.",
         "Upload key is <b>write-only</b>: cannot list, read or delete (tested).",
         "<b>Monthly restore drill</b> decrypts and checks the uploaded archive (passed).",
         "Watcher every 5 min emails: site down, SMS phone offline, backup failure, attack wave, disk. Outside uptime check on GitHub every 15 min."),
      h("Testing"),
      *b("42 unit tests + 24 end-to-end browser test files (real Chrome / Safari engine, phone and laptop): sign-in locks, devices and sign-out, PIN re-check, "
         "published-only prices, shop isolation, deletion rules, security headers, no blocked resources."),
      h("Honest limits → next step"),
      *b("Inline scripts allowed (Next.js page data) → nonce-based policy.",
         "SSH reachable (keys + fail2ban) → private deploy path.",
         "One VM + SQLite → managed DB, two instances.",
         "SMS via one Android phone → commercial provider (supported).",
         "Payments simulated; fraud model on synthetic data; no external pen-test yet."),
      FrameBreak()]

# ---------------- file map (full width)
rows = [
    ["", "Front-end (browser)", "Back-end (server only)", "Shared / infrastructure"],
    ["Screens & APIs", "src/app/*/page.tsx: / , /login, /c (customer), /m (shop), /admin, /ops, /pay/[id], /statement, /transactions, /download",
     "src/app/api/auth/* (codes, PIN, passkeys, step-up, devices, logout), live/* (action gate, state, stream), account, cards/*, stores/*, shop/*, checkouts/*, receipts, transactions, audit, items, notify/*, webhooks/*",
     "src/lib/live/model.ts (ledger rules: authoritative on the server, preview offline on phones), events.ts, iso8583.ts"],
    ["Logic", "src/components/live/: customer, merchant, login, items, checkout, receipt*, statement, profile, security-card, pin-check, delete-account, auth-client, passkey-client",
     "src/lib/auth/ (core crypto, session, flows, store, passkey, devices, http), src/lib/live/ (server-store, database + audit chain, store-context, fraud-model, demo)",
     "src/lib/i18n/, money.ts, utils.ts, launch-script.ts; next.config.ts (headers, CSP, SRI)"],
    ["Support", "kit.tsx (design system, motion, haptics), fx/ fx2/ (3D), charts/, ui/, lib/live/client.ts (live + offline queue), contact-check.ts, receipt-pdf.ts, public/ (service worker)",
     "src/lib/notify/ (queue, worker, Gmail + SMS providers, templates), lib/items/storage.ts (photo re-encoding), lib/rate-limit.ts. Files marked server-only can't reach a browser.",
     ".github/workflows/ci-cd.yml, uptime.yml, dependabot.yml; scripts/deploy/ (server-setup, activate, dafter-backup, restore-backup, dafter-watch); tests/ (unit + e2e)"],
]
data = [[Paragraph(c, st["head"] if i == 0 else (st["cellb"] if j == 0 else st["cell"])) for j, c in enumerate(r)] for i, r in enumerate(rows)]
cw = W - 2 * M
t = Table(data, colWidths=[16 * mm, (cw - 16 * mm) * 0.33, (cw - 16 * mm) * 0.37, (cw - 16 * mm) * 0.30])
t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), NAVY), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                       ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3), ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                       ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE), ("BACKGROUND", (0, 2), (-1, 2), ZEBRA)]))
S += [Paragraph("File map", ParagraphStyle("mh", parent=st["h"], spaceBefore=0)), t]

doc.build(S)
from pypdf import PdfReader
n = len(PdfReader(OUT).pages)
print("saved", OUT, "pages:", n)
assert n == 1, "content overflowed onto a second page"
