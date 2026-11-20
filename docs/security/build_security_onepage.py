"""Security & architecture brief (A4): page 1 plain-language overview, page 2 technical controls reference
(each control with its benefit and the threats it defends against). python docs/security/build_security_onepage.py
The detailed version (Deftar-Security-Architecture-detailed.pdf) holds the full explanations behind each line."""
import os
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import BaseDocTemplate, Frame, PageTemplate, Paragraph, Table, TableStyle, FrameBreak, Spacer, NextPageTemplate, PageBreak

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "Deftar-Security-OnePage.pdf")
F = r"C:\Windows\Fonts"
for name, file in [("UI", "segoeui.ttf"), ("UI-B", "segoeuib.ttf"), ("UI-SB", "seguisb.ttf"), ("UI-I", "segoeuii.ttf")]:
    pdfmetrics.registerFont(TTFont(name, os.path.join(F, file)))
pdfmetrics.registerFontFamily("UI", normal="UI", bold="UI-B", italic="UI-I", boldItalic="UI-B")

NAVY = colors.HexColor("#141638"); INK = colors.HexColor("#1d1f3a"); MUTED = colors.HexColor("#5b5e7a")
MAJ = colors.HexColor("#5B4BFF"); MINT = colors.HexColor("#0F9D7A"); RED = colors.HexColor("#D2384B"); LINE = colors.HexColor("#E3E3EE"); ZEBRA = colors.HexColor("#F6F6FB")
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
    c.setFont("UI-B", 12.5); c.drawString(M + 33 * mm, H - M - 10 * mm, "Security & Architecture, simply explained")
    c.setFont("UI", 7.3); c.setFillColor(colors.HexColor("#C9C7FF"))
    c.drawString(M + 33 * mm, H - M - 15.2 * mm, "A debt counts only when both sides sign. The server checks every rule, nothing can be changed in secret, and everything is tested.")
    c.setFillColor(colors.HexColor("#5CF0C8")); c.setFont("UI-SB", 6.8)
    c.drawRightString(W - M - 5 * mm, H - M - 6.6 * mm, "deftar-aui.duckdns.org  ·  20 Nov 2026")
    c.setFont("UI", 6.2); c.setFillColor(MUTED)
    c.drawString(M, 5.5 * mm, "Team Four · HPS ImpactPay Africa Hackathon 2026 · Confidential, for the team. Full explanations: docs/security/Deftar-Security-Architecture-detailed.pdf")
    c.restoreState()

TECH_HEAD_H = 19 * mm
LEG_H = 38 * mm
tcol_w = (W - 2 * M - GAP) / 2
ttop = H - M - TECH_HEAD_H
tech_frames = [Frame(M + i * (tcol_w + GAP), M + LEG_H + 3 * mm, tcol_w, ttop - M - LEG_H - 4 * mm, id=f"t{i}", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0) for i in range(2)]
tech_frames.append(Frame(M, M, W - 2 * M, LEG_H, id="gloss", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0))

def tech_page(c, doc):
    c.saveState()
    c.setFillColor(NAVY); c.roundRect(M, H - M - TECH_HEAD_H + 2 * mm, W - 2 * M, TECH_HEAD_H - 2 * mm, 7, fill=1, stroke=0)
    c.setFillColor(colors.white); c.setFont("UI-I", 19); c.drawString(M + 6 * mm, H - M - 10 * mm, "deftar")
    c.setFont("UI-B", 12.5); c.drawString(M + 33 * mm, H - M - 9.5 * mm, "Security controls: technical reference")
    c.setFont("UI", 7.1); c.setFillColor(colors.HexColor("#C9C7FF"))
    c.drawString(M + 33 * mm, H - M - 14.4 * mm, "Every control in production today.")
    x = M + 33 * mm + c.stringWidth("Every control in production today.", "UI", 7.1) + 6
    for label, col, txt in [("GAIN", MINT, "what it gives us"), ("STOPS", RED, "the attack or failure it defends against")]:
        c.setFillColor(col); c.roundRect(x, H - M - 15.2 * mm, c.stringWidth(label, "UI-B", 5.6) + 5, 3.2 * mm, 2, fill=1, stroke=0)
        c.setFillColor(colors.white); c.setFont("UI-B", 5.6); c.drawString(x + 2.5, H - M - 14.4 * mm, label)
        x += c.stringWidth(label, "UI-B", 5.6) + 8
        c.setFillColor(colors.HexColor("#C9C7FF")); c.setFont("UI", 7.1); c.drawString(x, H - M - 14.4 * mm, txt)
        x += c.stringWidth(txt, "UI", 7.1) + 8
    c.setFillColor(colors.HexColor("#5CF0C8")); c.setFont("UI-SB", 6.8)
    c.drawRightString(W - M - 5 * mm, H - M - 6.6 * mm, "page 2  ·  OWASP ASVS / Top 10 aligned")
    c.setFont("UI", 6.2); c.setFillColor(MUTED)
    c.drawString(M, 5.5 * mm, "Team Four · HPS ImpactPay Africa Hackathon 2026 · Confidential, for the team. Values match the code and servers on 20 Nov 2026; details in the detailed briefing.")
    c.restoreState()

doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=M, rightMargin=M, topMargin=M, bottomMargin=M, title="Deftar - Security & Architecture (overview + technical controls)", author="Team Four")
doc.addPageTemplates([PageTemplate(id="one", frames=frames, onPage=page), PageTemplate(id="tech", frames=tech_frames, onPage=tech_page)])
S = []

# ---------------- column 1
S += [h("How it works"),
      Paragraph("The app runs on the phone (or laptop). It talks to <b>one server</b> over a secure HTTPS connection. "
                "The server checks every rule and keeps the notebook (the <b>ledger</b>) in a database. It sends SMS through an Android phone "
                "and emails through Gmail. The server is on Microsoft Azure, in Europe.", st["p"]),
      h("Signing in"),
      *b("<b>No passwords to steal.</b> You sign in with a code sent by SMS or email, a 4-digit PIN, or your fingerprint / face.",
         "<b>Codes</b>: 6 random digits, valid 5 minutes, 5 tries max. Never shown on screen, only sent.",
         "<b>PIN</b>: we never store the PIN itself, only a scrambled version (a hash). 5 wrong tries lock the account for 10 minutes.",
         "<b>Fingerprint / face</b> (passkeys): your fingerprint never leaves your phone. Each person on a shared phone has their own.",
         "<b>Staying signed in</b>: customers 60 days, shop owners 7 days (they handle money).",
         "<b>Your devices</b>: you see every phone signed in to your account and can sign them out in one tap. You get an email at every new sign-in.",
         "<b>Extra PIN check</b> before moving money or changing the account, if you signed in with a fingerprint or a code."),
      h("Protecting the money"),
      *b("<b>Two signatures</b>: a debt counts only after the customer approves it on their own phone.",
         "<b>Real items, real prices</b>: the shop can only charge items it published, at the published price. The server sets the price, not the phone.",
         "<b>No secret changes</b>: every line is locked with a digital seal (SHA-256). If anyone changes or deletes an old line, we see it.",
         "Each shop sees only its own customers. Customers can not add themselves to a shop.",
         "Suspicious transfers are blocked by a fraud check on the server.",
         "<b>We never store card numbers or CVC</b>, only the last 4 digits."),
      FrameBreak()]

# ---------------- column 2
S += [h("Protecting the website"),
      *b("The browser is told to load code <b>only from our own site</b> and never show our pages inside other sites.",
         "Every script file has a fingerprint: if someone changes it on the way, the browser refuses it.",
         "Always HTTPS (encrypted). Requests coming from other websites are refused.",
         "<b>Limits</b> stop abuse: for example max 30 sign-in attempts per minute, and per shop per hour 30 new customers, 60 items, 40 payment requests.",
         "Uploaded photos are rebuilt by the server, so no harmful file is kept."),
      h("Protecting personal data"),
      *b("We ask only for a phone or email, a name and a PIN.",
         "No ads and no tracking tools.",
         "People choose which messages they get; replying STOP turns SMS off.",
         "Anyone can delete their account when they owe nothing. Their name and contact are erased; the shop keeps its paid records, without the name."),
      h("SMS and emails"),
      *b("Messages wait in a queue, so nothing is lost if a service is down. They are retried up to 5 times.",
         "If an SMS can not be sent, the sign-in code goes to the person's email instead."),
      h("Protecting the server"),
      *b("Only 3 doors are open: the website (HTTP and HTTPS) and a locked admin door (SSH).",
         "The admin door opens only with a digital key, never a password. Anyone who keeps guessing is banned automatically.",
         "Security updates install by themselves. Secret keys are readable only by the server admin, never put in the code."),
      FrameBreak()]

# ---------------- column 3
S += [h("How updates go live"),
      Paragraph("When we save code to <b>GitHub</b>, it is automatically checked (42 tests), built and sent to the server. A backup is taken first. "
                "The server then checks the site works; <b>if not, it goes back to the previous version by itself</b>. "
                "GitHub also warns us when a library we use has a security problem (today: 0 in the live app).", st["p"]),
      h("Backups and alerts"),
      *b("A backup every night and before every update.",
         "Backups are <b>encrypted</b> and copied to a separate place (Azure storage), kept 30 days.",
         "The server can add backups but <b>can not read or delete them</b>, so a hacker could not erase them either.",
         "Once a month, a backup is opened automatically to prove it really works.",
         "We get an <b>email</b> if the site goes down, the SMS phone is off, a backup fails, attackers are blocked, or the disk is full. "
         "GitHub also checks the site every 15 minutes from the outside."),
      h("Testing"),
      *b("Before release: 42 small tests and 24 full tests that use the app like a real person, on phone and laptop. "
         "They check sign-in locks, device sign-out, the extra PIN check, prices, shop privacy, account deletion and the security settings."),
      h("Not perfect yet (and the next step)"),
      *b("Payments are simulated for the hackathon: next, connect to the real HPS system.",
         "The fraud check learned from made-up data: next, retrain it on real data.",
         "One server and one simple database: next, two servers and a bigger database.",
         "SMS go through one Android phone: next, a paid SMS service.",
         "No outside security audit yet: next, hire one before launch."),
      FrameBreak()]

# ---------------- file map (full width)
rows = [
    ["", "Front-end: runs on the phone", "Back-end: runs only on the server", "Shared and tools"],
    ["Pages and server doors", "Pages in src/app/: sign-in (/login), customer app (/c), shop app (/m), admin, payment link (/pay), statement, history, download",
     "Server doors in src/app/api/: sign-in, PIN and fingerprint, devices, the ledger gate (live/action), accounts, cards, shops, payments, receipts, messages",
     "src/lib/live/model.ts: the notebook rules (the server copy is the one that counts)"],
    ["Main code", "src/components/live/: customer and shop screens, sign-in, items, payments, receipts, profile, devices, PIN check",
     "src/lib/auth/: sign-in, sessions, devices, locks. src/lib/live/: database, digital seals, shop privacy, fraud check",
     "Translations (Arabic, French, English), money format; next.config.ts: website security settings"],
    ["Helpers", "Design, animations and 3D (kit.tsx, fx/), live updates and offline mode (client.ts), receipt PDF",
     "src/lib/notify/: SMS and email queue. Photo cleaner, usage limits. Marked server-only: can never be sent to a phone.",
     "GitHub automation (.github/), server scripts for setup, backups and alerts (scripts/deploy/), tests (tests/)"],
]
data = [[Paragraph(c, st["head"] if i == 0 else (st["cellb"] if j == 0 else st["cell"])) for j, c in enumerate(r)] for i, r in enumerate(rows)]
cw = W - 2 * M
t = Table(data, colWidths=[20 * mm, (cw - 20 * mm) * 0.34, (cw - 20 * mm) * 0.37, (cw - 20 * mm) * 0.29])
t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), NAVY), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                       ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3), ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                       ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE), ("BACKGROUND", (0, 2), (-1, 2), ZEBRA)]))
S += [Paragraph("Where the code lives", ParagraphStyle("mh", parent=st["h"], spaceBefore=0)), t]

# ================= page 2: technical controls reference
st["th"] = ParagraphStyle("th", fontName="UI-B", fontSize=9.2, leading=11, textColor=MAJ, spaceBefore=5, spaceAfter=1.2)
st["tb"] = ParagraphStyle("tb", fontName="UI", fontSize=6.7, leading=8.25, textColor=INK, leftIndent=6.5, bulletIndent=0, spaceAfter=1.9)
TAG = '<font name="UI-B" size="5.4" color="{c}">{t}</font>'
GAIN, STOPS = TAG.format(c=MINT.hexval().replace("0x", "#"), t="GAIN"), TAG.format(c=RED.hexval().replace("0x", "#"), t="STOPS")

def th(t): return Paragraph(t, st["th"])
def ctl(name, detail, gain, stops):
    return Paragraph(f"<b>{name}</b> {detail} {GAIN} {gain} {STOPS} {stops}", st["tb"], bulletText="•")

S += [NextPageTemplate("tech"), PageBreak()]

# ---- left column
S += [th("1 · Identity, authentication &amp; sessions (IAM)"),
      ctl("Passwordless OTP sign-in.", "One-time password: 6 digits from a CSPRNG, TTL 5 min, 5-attempt cap, stored only as a salted hash; 30 s resend cooldown, max 6 sends/h per address.",
          "nothing reusable to leak; a DB dump reveals no live code.", "credential stuffing, password reuse, OTP brute force, SMS/email bombing."),
      ctl("scrypt PIN hashing.", "Memory-hard KDF (N=16384, r=8, p=1) with a unique random salt per account; PINs are never stored, logged or sent to clients.",
          "cracking a stolen hash costs real RAM and time.", "offline GPU/ASIC brute force, rainbow tables after a breach."),
      ctl("Lockout + anti-enumeration.", "5 wrong PINs → 10-min account lock; identical responses for known and unknown accounts.",
          "online guessing becomes impractical.", "online brute force, user enumeration."),
      ctl("FIDO2 / WebAuthn passkeys.", "Private key in the phone's secure enclave/TEE, server keeps the public key; random challenge, ES256/RS256 signature, origin + RP-ID hash, UV flag and sign-counter verified.",
          "phishing-resistant MFA; biometrics never leave the device.", "phishing, replay, credential theft, cloned authenticators."),
      ctl("Signed session tokens.", "HMAC-SHA256 with a 32-byte secret, in an HttpOnly, Secure, SameSite=Lax cookie; TTL 60 days for customers, 7 days for merchants.",
          "tokens cannot be forged or read by JS.", "token forgery, session theft via XSS, sniffing on the wire."),
      ctl("Per-request re-validation.", "Each call re-checks account, verification and device list; the merchant role is looked up live, never trusted from the cookie.",
          "revocation is instant.", "privilege escalation, stale or revoked sessions."),
      ctl("Device registry + sign-in alerts.", "Every session is a named device, revocable one-by-one or all-but-this; email alert on each new sign-in.",
          "owner sees and kills unknown sessions.", "persistent account takeover (ATO), lost/stolen phones."),
      ctl("Step-up authentication.", "PIN re-check (10-min window) before wallet top-up/pay, cards, credit limits, financing, lender sharing, contact changes.",
          "a second factor guards every money move.", "misuse of an unlocked phone or shared biometrics, hijacked sessions."),
      ctl("Verified-contact enrolment.", "An account is created only after an OTP really reaches that phone/email.",
          "every account is tied to a real owner.", "registering someone else's number, identity spoofing."),

      th("2 · Ledger &amp; payment integrity"),
      ctl("Dual authorisation (maker-checker).", "A credit line is pending until the customer co-signs with PIN or passkey; pending/refused lines never touch balances.",
          "no debt exists without consent.", "fabricated debts, unilateral merchant fraud, disputes."),
      ctl("Server-authoritative rules.", "Prices come from the published catalogue, stock and credit limits are checked server-side; client values are ignored.",
          "a modified app cannot change money.", "parameter tampering, price manipulation, forged API calls."),
      ctl("Tamper-evident hash chain.", "Append-only audit table: link = SHA-256(prev link + id + time + SHA-256(line)); verifier pinpoints the first broken link.",
          "non-repudiation and provable history.", "silent edits or deletions by insiders or a DB intruder."),
      ctl("ACID transactions.", "Each ledger write and its chain link commit atomically in SQLite.",
          "the ledger is never half-written.", "race conditions, partial writes, inconsistent balances."),
      ctl("Tenant isolation (RBAC + object-level checks).", "Every action is authorised per role and object; merchants are pinned to their own shop; customers cannot self-join a shop.",
          "each shop's book is private.", "IDOR/BOLA (OWASP API #1), cross-tenant data access."),
      ctl("ML fraud scoring.", "Server-side gradient-boosted stumps on SIM-swap, new device, geo distance, amount anomaly, night-time; a hit freezes wallet transfers.",
          "risky transfers blocked in real time.", "SIM-swap account takeover, authorised-push-payment fraud."),
      ctl("PCI-DSS scope reduction.", "No PAN or CVV stored, only brand, last 4, expiry, holder; card linking confirmed by OTP. Offline payments capped at 500 DH until sync.",
          "nothing worth stealing; bounded offline risk.", "card-data breaches, offline double-spend."),
      FrameBreak()]

# ---- right column
S += [th("3 · Web &amp; API layer (OWASP Top 10)"),
      ctl("Content-Security-Policy (CSP).", "default-src 'self', frame-ancestors 'none', object-src 'none', form-action 'self', upgrade-insecure-requests.",
          "code and data stay on our origin.", "XSS exfiltration, script injection, clickjacking, plug-in exploits."),
      ctl("TLS 1.2+/1.3 + HSTS.", "Caddy auto-issues/renews ACME certificates; HSTS max-age 1 year, includeSubDomains.",
          "always-encrypted transport.", "MITM, eavesdropping, SSL-stripping downgrades."),
      ctl("Subresource Integrity (SRI).", "SHA-256 hash on every JS bundle, generated at build.",
          "browser refuses altered scripts.", "tampered or injected scripts in transit."),
      ctl("Hardening headers.", "X-Frame-Options DENY, nosniff, strict Referrer-Policy, Permissions-Policy (camera, mic, geo, payment, USB off), COOP same-origin, X-Powered-By removed.",
          "smaller browser attack surface.", "MIME sniffing, referrer leaks, XS-Leaks/tabnabbing, fingerprinting."),
      ctl("CSRF defence.", "Origin check on every state-changing request, on top of SameSite cookies.",
          "only our pages can act for a user.", "cross-site request forgery."),
      ctl("Rate limiting.", "Sliding windows per IP (30/min on auth, 40 actions/10 s) + per-account hourly quotas (30 customers, 60 items, 40 payment requests, 200 lines).",
          "abuse is capped and cheap to absorb.", "brute force, scraping, spam, application-layer DoS."),
      ctl("Input validation + upload sanitising.", "Type/length/amount checks, E.164 phone normalisation (+212); images decoded and re-encoded to WebP 800×640 from an allow-list.",
          "only clean data and files are stored.", "injection, malformed input, polyglot/malicious files."),
      ctl("Signed webhooks + server-only modules.", "SMS callbacks need a valid HMAC/Twilio signature; secret-holding code is marked server-only.",
          "no spoofed events; no secrets in JS bundles.", "forged callbacks, client-side secret leakage."),

      th("4 · Privacy &amp; messaging"),
      ctl("Data minimisation + masking.", "Only phone/email, name, PIN hash; PII masked in logs; PINs stripped from SSE live updates; no third-party trackers (Law 09-08 aligned).",
          "little to leak, nothing to sell.", "mass PII exposure, tracking, profiling."),
      ctl("Right to erasure + consent.", "Deletion when nothing is owed, with pseudonymised settled records; per-channel opt-in, SMS STOP, time-boxed credit-pass sharing.",
          "users control their data.", "unlawful retention, unwanted sharing or messaging."),
      ctl("Durable outbox queue.", "SQLite queue, idempotency keys, exponential backoff with jitter (5 s → 15 min, 5 tries), gateway heartbeat, SMS→email OTP fallback.",
          "no lost or duplicated messages.", "provider outages, duplicate sends, OTP delivery failure."),

      th("5 · Infrastructure, DevSecOps &amp; recovery"),
      ctl("Minimal attack surface.", "Only ports 22/80/443 open (NSG); app bound to 127.0.0.1:3000 behind a reverse proxy; systemd unit as an unprivileged user; secrets root-only, never in Git.",
          "least privilege end to end.", "port scanning, lateral movement, secret leakage."),
      ctl("SSH hardening + fail2ban.", "Key-only auth, no root login, MaxAuthTries 3, 30 s grace; bans after 4 fails/10 min, escalating to 1 week; unattended-upgrades.",
          "admin door shut to guessers, patched daily.", "SSH brute force, known CVEs."),
      ctl("Secure CI/CD pipeline.", "Type-check + 42 unit tests gate every deploy; 24 Playwright E2E suites; dedicated deploy key, pinned host key, restricted deploy user.",
          "only tested code ships, via a trusted path.", "regressions, pipeline MITM, over-privileged deploys."),
      ctl("Atomic release + auto-rollback.", "Pre-deploy backup, symlink switch, post-deploy health check, automatic rollback.",
          "near-zero downtime releases.", "broken releases, failed migrations."),
      ctl("Software composition analysis (SCA).", "Dependabot weekly PRs + GitHub vulnerability alerts; npm audit: 0 production vulns.",
          "known-bad libraries flagged fast.", "vulnerable/compromised dependencies (supply chain)."),
      ctl("Encrypted, write-only off-site backups.", "Nightly + pre-deploy; AES-256 (PBKDF2, 200k iterations); Azure Blob via write-only SAS (no list/read/delete), 30-day lifecycle.",
          "recoverable even if the server is owned.", "ransomware, backup wiping, data loss."),
      ctl("Restore drills + monitoring.", "Monthly automated decrypt + integrity_check; 5-min health/backup/disk/ban checks with email alerts; external uptime probe every 15 min.",
          "low MTTD, proven RPO/RTO.", "silent backup corruption, unnoticed outages or attacks."),
      FrameBreak()]

# ---- abbreviations key (full width)
ABBR = [("ACID", "Atomicity, Consistency, Isolation, Durability"), ("ACME", "Automatic Certificate Management Env."), ("AES", "Advanced Encryption Standard"),
        ("ATO", "Account TakeOver"), ("BOLA / IDOR", "Broken Object-Level Auth. / Insecure Direct Obj. Ref."), ("COOP", "Cross-Origin-Opener-Policy"),
        ("CSPRNG", "Crypto-Secure Random Number Generator"), ("CSRF", "Cross-Site Request Forgery"), ("CVE", "Common Vulnerabilities &amp; Exposures"),
        ("DoS", "Denial of Service"), ("E2E", "End-to-End (tests)"), ("ES256 / RS256", "ECDSA P-256 / RSA SHA-256 signatures"),
        ("HMAC", "Hash-based Message Authentication Code"), ("HSTS", "HTTP Strict Transport Security"), ("KDF", "Key Derivation Function"),
        ("MFA", "Multi-Factor Authentication"), ("MITM", "Man-In-The-Middle"), ("MTTD", "Mean Time To Detect"),
        ("NSG", "Azure Network Security Group"), ("PAN / CVV", "card number / card security code"), ("PBKDF2", "Password-Based KDF 2"),
        ("PCI-DSS", "Payment Card Industry Data Security Std."), ("PII", "Personally Identifiable Information"), ("RBAC", "Role-Based Access Control"),
        ("RP-ID", "Relying-Party identifier (our domain)"), ("RPO / RTO", "Recovery Point / Time Objective"), ("SAS", "Shared Access Signature (Azure)"),
        ("SSE", "Server-Sent Events"), ("TEE", "Trusted Execution Environment"), ("TLS", "Transport Layer Security"),
        ("TTL", "Time To Live (validity)"), ("UV", "User Verification flag"), ("XSS", "Cross-Site Scripting")]
gs = ParagraphStyle("g", fontName="UI", fontSize=6.1, leading=7.2, textColor=INK)
per = 11
cols = [ABBR[i * per:(i + 1) * per] for i in range(3)]
gdata = [[Paragraph("".join(f"<b>{a}</b> {d}<br/>" for a, d in col), gs) for col in cols]]
gt = Table(gdata, colWidths=[(W - 2 * M) / 3] * 3)
gt.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), ZEBRA), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3), ("LEFTPADDING", (0, 0), (-1, -1), 5)]))
S += [Paragraph("Abbreviations", ParagraphStyle("gh", parent=st["th"], spaceBefore=0)), gt]

doc.build(S)
from pypdf import PdfReader
n = len(PdfReader(OUT).pages)
print("saved", OUT, "pages:", n)
assert n == 2, f"expected 2 pages (overview + technical controls), got {n}"
