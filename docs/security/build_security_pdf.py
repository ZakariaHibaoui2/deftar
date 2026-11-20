"""Builds docs/security/Deftar-Security-Architecture.pdf (python docs/security/build_security_pdf.py).
Facts in this document come from the code and the server as of the date on the cover; update both together."""
import os
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, Frame, KeepTogether, NextPageTemplate, PageBreak, PageTemplate, Paragraph,
                                Spacer, Table, TableStyle, Flowable)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "Deftar-Security-Architecture-detailed.pdf")
F = r"C:\Windows\Fonts"
pdfmetrics.registerFont(TTFont("UI", os.path.join(F, "segoeui.ttf")))
pdfmetrics.registerFont(TTFont("UI-B", os.path.join(F, "segoeuib.ttf")))
pdfmetrics.registerFont(TTFont("UI-SB", os.path.join(F, "seguisb.ttf")))
pdfmetrics.registerFont(TTFont("UI-I", os.path.join(F, "segoeuii.ttf")))
pdfmetrics.registerFont(TTFont("Mono", os.path.join(F, "consola.ttf")))
pdfmetrics.registerFontFamily("UI", normal="UI", bold="UI-B", italic="UI-I", boldItalic="UI-B")

NAVY = colors.HexColor("#141638"); INK = colors.HexColor("#1d1f3a"); MUTED = colors.HexColor("#5b5e7a")
MAJ = colors.HexColor("#5B4BFF"); MAJ_SOFT = colors.HexColor("#EEECFF"); MINT = colors.HexColor("#0F9D7A"); MINT_SOFT = colors.HexColor("#E3F7F1")
AMBER = colors.HexColor("#B7791F"); AMBER_SOFT = colors.HexColor("#FFF4DE"); RED = colors.HexColor("#C2410C"); RED_SOFT = colors.HexColor("#FDECE4")
LINE = colors.HexColor("#E3E3EE"); ZEBRA = colors.HexColor("#F7F7FB")

W, H = A4
M = 18 * mm

ss = {
    "h1": ParagraphStyle("h1", fontName="UI-B", fontSize=21, leading=26, textColor=NAVY, spaceBefore=2, spaceAfter=6),
    "h2": ParagraphStyle("h2", fontName="UI-SB", fontSize=13.5, leading=18, textColor=MAJ, spaceBefore=11, spaceAfter=4),
    "h3": ParagraphStyle("h3", fontName="UI-SB", fontSize=11, leading=15, textColor=NAVY, spaceBefore=7, spaceAfter=2),
    "p": ParagraphStyle("p", fontName="UI", fontSize=9.6, leading=14, textColor=INK, spaceAfter=5),
    "lead": ParagraphStyle("lead", fontName="UI", fontSize=11, leading=16, textColor=MUTED, spaceAfter=8),
    "b": ParagraphStyle("b", fontName="UI", fontSize=9.6, leading=13.6, textColor=INK, leftIndent=11, bulletIndent=1, spaceAfter=2.2),
    "cell": ParagraphStyle("cell", fontName="UI", fontSize=8.6, leading=11.6, textColor=INK),
    "cellb": ParagraphStyle("cellb", fontName="UI-SB", fontSize=8.6, leading=11.6, textColor=NAVY),
    "head": ParagraphStyle("head", fontName="UI-SB", fontSize=8.6, leading=11.6, textColor=colors.white),
    "q": ParagraphStyle("q", fontName="UI-SB", fontSize=9.8, leading=13.5, textColor=NAVY, spaceBefore=6, spaceAfter=1.5),
    "a": ParagraphStyle("a", fontName="UI", fontSize=9.4, leading=13.4, textColor=INK, leftIndent=9, spaceAfter=3),
    "small": ParagraphStyle("small", fontName="UI", fontSize=8, leading=11, textColor=MUTED),
    "code": ParagraphStyle("code", fontName="Mono", fontSize=8.2, leading=11, textColor=INK),
}

def P(t, s="p"): return Paragraph(t, ss[s])
def B(items): return [Paragraph(t, ss["b"], bulletText="•") for t in items]
def code(t): return f'<font name="Mono" size="8.3" color="#3b2fd0">{t}</font>'

def table(rows, widths, head=True, zebra=True, styles=None):
    data = []
    for i, r in enumerate(rows):
        st = "head" if (head and i == 0) else "cell"
        data.append([c if isinstance(c, Flowable) else Paragraph(str(c), ss["cellb"] if (st == "cell" and j == 0) else ss[st]) for j, c in enumerate(r)])
    t = Table(data, colWidths=widths, repeatRows=1 if head else 0)
    cmds = [("VALIGN", (0, 0), (-1, -1), "TOP"), ("TOPPADDING", (0, 0), (-1, -1), 4.2), ("BOTTOMPADDING", (0, 0), (-1, -1), 4.2),
            ("LEFTPADDING", (0, 0), (-1, -1), 5.5), ("RIGHTPADDING", (0, 0), (-1, -1), 5.5), ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE)]
    if head: cmds += [("BACKGROUND", (0, 0), (-1, 0), NAVY)]
    if zebra:
        for i in range(1 if head else 0, len(data)):
            if i % 2 == 0: cmds.append(("BACKGROUND", (0, i), (-1, i), ZEBRA))
    t.setStyle(TableStyle(cmds + (styles or [])))
    return t

class Callout(Flowable):
    """Tinted box with a title and text (key takeaway / honest note)."""
    def __init__(self, title, text, tone="maj", width=W - 2 * M):
        super().__init__()
        self.title, self.text, self.width = title, text, width
        self.bg, self.fg = {"maj": (MAJ_SOFT, MAJ), "mint": (MINT_SOFT, MINT), "amber": (AMBER_SOFT, AMBER), "red": (RED_SOFT, RED)}[tone]
        self.p = Paragraph(f'<font name="UI-SB" color="{self.fg.hexval()}">{title}</font>  {text}', ss["p"])
    def wrap(self, aw, ah):
        self.width = aw
        _, h = self.p.wrap(aw - 22, ah)
        self.h = h + 14
        return aw, self.h
    def draw(self):
        c = self.canv
        c.setFillColor(self.bg); c.setStrokeColor(self.bg)
        c.roundRect(0, 0, self.width, self.h, 6, fill=1, stroke=0)
        c.setFillColor(self.fg); c.rect(0, 0, 3.2, self.h, fill=1, stroke=0)
        self.p.drawOn(c, 13, 6)

class Diagram(Flowable):
    """Boxes and arrows: nodes = [(id, x, y, w, h, title, sub, tone)], edges = [(a, b, label)] in mm, origin bottom-left."""
    def __init__(self, nodes, edges, height_mm, width=W - 2 * M):
        super().__init__(); self.nodes, self.edges, self.hh, self.width = nodes, edges, height_mm * mm, width
    def wrap(self, aw, ah): return aw, self.hh
    def draw(self):
        c = self.canv
        tones = {"maj": (MAJ_SOFT, MAJ), "mint": (MINT_SOFT, MINT), "amber": (AMBER_SOFT, AMBER), "navy": (colors.HexColor("#E8E9F5"), NAVY), "red": (RED_SOFT, RED)}
        box = {}
        for (i, x, y, w, h, t, sub, tone) in self.nodes:
            bg, fg = tones[tone]
            X, Y, Wd, Hd = x * mm, y * mm, w * mm, h * mm
            box[i] = (X, Y, Wd, Hd)
            c.setFillColor(bg); c.setStrokeColor(fg); c.setLineWidth(0.8)
            c.roundRect(X, Y, Wd, Hd, 5, fill=1, stroke=1)
            c.setFillColor(fg); c.setFont("UI-SB", 8.6)
            c.drawCentredString(X + Wd / 2, Y + Hd - 11.5, t)
            c.setFillColor(INK); c.setFont("UI", 7.2)
            for k, line in enumerate(sub.split("\n")):
                c.drawCentredString(X + Wd / 2, Y + Hd - 22 - k * 9, line)
        c.setStrokeColor(MUTED); c.setFillColor(MUTED); c.setLineWidth(0.9)
        for (a, b, label) in self.edges:
            ax, ay, aw_, ah_ = box[a]; bx, by, bw, bh = box[b]
            side_by_side = ax + aw_ <= bx or bx + bw <= ax
            if side_by_side:   # boxes apart horizontally: edge centre to edge centre (straight or diagonal)
                y1, y2 = ay + ah_ / 2, by + bh / 2
                x1, x2 = (ax + aw_, bx) if ax < bx else (ax, bx + bw)
                c.line(x1, y1, x2, y2); self._head(c, x1, y1, x2, y2)
                if label:
                    c.setFont("UI", 6.6); c.setFillColor(MUTED)
                    c.drawCentredString((x1 + x2) / 2, (y1 + y2) / 2 + 3, label)
            else:                                          # vertical arrow between centres
                x = (max(ax, bx) + min(ax + aw_, bx + bw)) / 2
                y1, y2 = (ay, by + bh) if ay > by else (ay + ah_, by)
                c.line(x, y1, x, y2); self._head(c, x, y1, x, y2)
                if label: c.setFont("UI", 6.6); c.drawString(x + 3, (y1 + y2) / 2 - 2, label)
    def _head(self, c, x1, y1, x2, y2):
        import math
        a = math.atan2(y2 - y1, x2 - x1); s = 4.2
        p = c.beginPath(); p.moveTo(x2, y2)
        p.lineTo(x2 - s * math.cos(a - 0.45), y2 - s * math.sin(a - 0.45)); p.lineTo(x2 - s * math.cos(a + 0.45), y2 - s * math.sin(a + 0.45)); p.close()
        c.drawPath(p, fill=1, stroke=0)

def on_page(c, doc):
    c.saveState()
    c.setFont("UI", 7.6); c.setFillColor(MUTED)
    c.drawString(M, 10 * mm, "Deftar · Security & Architecture Briefing · Confidential, for the team")
    c.drawRightString(W - M, 10 * mm, f"{doc.page}")
    c.setStrokeColor(LINE); c.setLineWidth(0.5); c.line(M, 13.5 * mm, W - M, 13.5 * mm)
    c.restoreState()

def on_cover(c, doc):
    c.saveState()
    c.setFillColor(NAVY); c.rect(0, 0, W, H, fill=1, stroke=0)
    c.setFillColor(MAJ); c.circle(W - 30 * mm, H - 40 * mm, 70 * mm, fill=1, stroke=0)
    c.setFillColor(colors.HexColor("#2a2b6e")); c.circle(W + 8 * mm, H - 175 * mm, 42 * mm, fill=1, stroke=0)
    c.setFillColor(colors.white); c.setFont("UI-I", 46); c.drawString(M, H - 70 * mm, "deftar")
    c.setFont("UI-B", 26); c.drawString(M, H - 100 * mm, "Security & Architecture")
    c.drawString(M, H - 112 * mm, "Briefing")
    c.setFont("UI", 12.5); c.setFillColor(colors.HexColor("#C9C7FF"))
    c.drawString(M, H - 128 * mm, "Everything the team needs to answer an investor's technical questions:")
    c.drawString(M, H - 135 * mm, "how Deftar protects people, money and data, and how it is built, shipped and run.")
    c.setFillColor(colors.HexColor("#5CF0C8")); c.setFont("UI-SB", 10.5)
    c.drawString(M, 42 * mm, "HPS ImpactPay Africa Hackathon 2026  ·  Team Four  ·  Al Akhawayn University")
    c.setFillColor(colors.HexColor("#A9ABD8")); c.setFont("UI", 9.5)
    c.drawString(M, 34 * mm, "Version 1.0 · 20 November 2026 · Live at https://deftar-aui.duckdns.org")
    c.drawString(M, 28 * mm, "Confidential: internal preparation document. Facts reflect the code and servers on this date.")
    c.restoreState()

doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=M, rightMargin=M, topMargin=16 * mm, bottomMargin=19 * mm,
                      title="Deftar - Security & Architecture Briefing", author="Team Four", subject="Security, architecture, pipelines, file map")
frame = Frame(M, 19 * mm, W - 2 * M, H - 35 * mm, id="f", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
doc.addPageTemplates([PageTemplate(id="cover", frames=[frame], onPage=on_cover), PageTemplate(id="body", frames=[frame], onPage=on_page)])
CW = W - 2 * M
S = []
S += [NextPageTemplate("body"), PageBreak()]

# ---------------------------------------------------------------- how to use + contents
S += [P("How to use this document", "h1"),
      P("Read sections 1 to 4 once to understand the shape of Deftar. Sections 5 to 13 go deep, one topic each, with the exact numbers an "
        "investor may ask for. Section 14 lists the honest limits (investors respect a team that knows them). Section 15 is a bank of "
        "ready answers to the questions we expect. Appendix A maps every file to front-end, back-end or infrastructure.", "lead"),
      table([["#", "Section", "In one line"],
             ["1", "Deftar in one page", "What it does and why security is the product"],
             ["2", "Architecture", "Phone apps, one server, one ledger, how a request flows"],
             ["3", "Technology stack", "Front-end, back-end, data, infrastructure"],
             ["4", "Security at a glance", "The layers, from the phone to the backups"],
             ["5", "Identity and sign-in", "Codes, PIN, fingerprint (passkeys), sessions, devices"],
             ["6", "Money and ledger integrity", "Co-signature, server rules, audit chain, fraud model"],
             ["7", "Web and API protections", "Browser policies, integrity, rate limits, validation"],
             ["8", "Data protection and privacy", "What is stored, how, and how it is deleted"],
             ["9", "Messaging pipeline (SMS and email)", "Queue, retries, fallbacks, consent"],
             ["10", "Infrastructure and server hardening", "Azure VM, HTTPS, firewall, SSH, secrets"],
             ["11", "Delivery pipeline (CI/CD)", "From a push on GitHub to production, with rollback"],
             ["12", "Backups, monitoring and recovery", "Encrypted off-site backups, alerts, restore drill"],
             ["13", "Testing and quality", "What is tested automatically before every release"],
             ["14", "Known limits and roadmap", "What we would harden next, and why it is fine today"],
             ["15", "Investor Q&A bank", "Short answers to likely questions"],
             ["A", "File map", "Front-end, back-end, shared, infrastructure, tests"],
             ["B", "Glossary", "Plain-language definitions of the technical terms"]],
            [10 * mm, 62 * mm, CW - 72 * mm]),
      PageBreak()]

# ---------------------------------------------------------------- 1
S += [P("1. Deftar in one page", "h1"),
      P("Every Moroccan neighbourhood shop (hanout) keeps a paper credit notebook, the karné. Deftar keeps that habit and makes it "
        "trustworthy: <b>a line of credit only counts once both sides have signed it</b>, the shop on its phone and the customer on theirs. "
        "Customers pay by QR, tap or a Deftar wallet; every signed line builds a credit history that can unlock stock financing for the shop.", "lead"),
      table([["Who", "What they do in Deftar"],
             ["Shop owner", "Publishes items, records credit, collects payments, sees who owes what, grows a credit score, receives financing offers."],
             ["Customer", "Approves (signs) each line with a PIN or fingerprint, pays from anywhere, sees one balance per shop, downloads receipts and statements."],
             ["Admin console", "Each shop owner's private console (own code) for transactions, messages and audit."]], [34 * mm, CW - 34 * mm]),
      Spacer(1, 8),
      Callout("Why security is the product.", "Deftar replaces a paper notebook that works on trust. If anyone could add, change or delete a line, "
              "the app would be worse than paper. So the core promise (two signatures, nothing changes after signing, only real items at real prices) "
              "is enforced on the server, recorded in a tamper-evident chain, and tested automatically before every release.", "maj"),
      Spacer(1, 8),
      P("Key facts", "h2"),
      table([["Item", "Value"],
             ["Live address", "https://deftar-aui.duckdns.org (installable phone app, Arabic / French / English)"],
             ["Server", "Microsoft Azure virtual machine, Spain Central region, Ubuntu 24.04, HTTPS by Caddy"],
             ["Code", "Private GitHub repository; every push to main is tested, built and deployed automatically"],
             ["Automated tests", "42 unit tests and 24 end-to-end browser test files (real browsers, phone and laptop sizes)"],
             ["Production dependencies", "0 known vulnerabilities (npm audit, production only, 20 Nov 2026)"],
             ["Backups", "Daily and before every deploy; AES-256 encrypted; copied off the server; tested monthly"]], [42 * mm, CW - 42 * mm]),
      PageBreak()]

# ---------------------------------------------------------------- 2
S += [P("2. Architecture", "h1"),
      P("Deftar is deliberately simple: one installable web app for phones and laptops, one server that owns every rule, and one ledger. "
        "Simple systems have fewer places to break and fewer places to attack.", "lead"),
      Diagram(
          [("phone", 2, 58, 46, 26, "Customer phone", "Installable web app\nPIN / fingerprint", "maj"),
           ("shop", 2, 24, 46, 26, "Shop phone or laptop", "Installable web app\nworks offline (queue)", "maj"),
           ("caddy", 62, 41, 34, 26, "Caddy (HTTPS)", "TLS certificates\nports 80 / 443 only", "navy"),
           ("app", 110, 41, 34, 26, "Deftar server", "Next.js, Node 24\nevery rule enforced", "mint"),
           ("db", 156, 58, 18, 26, "Ledger", "SQLite\n+ chain", "amber"),
           ("auth", 156, 24, 18, 26, "Accounts", "hashed\nsecrets", "amber"),
           ("sms", 110, 2, 34, 18, "SMS / email", "Android gateway\nGmail SMTP", "navy")],
          [("phone", "caddy", "HTTPS"), ("shop", "caddy", "HTTPS"), ("caddy", "app", "localhost"), ("app", "db", ""), ("app", "auth", ""), ("app", "sms", "queue")],
          88),
      Spacer(1, 6),
      P("How one request flows (example: the shop adds a credit line)", "h2"),
      table([["Step", "What happens", "Security check at this step"],
             ["1", "The shop picks a customer and published items and taps Send.", "The button only offers published items; the phone shows a live total."],
             ["2", "The app sends the action over HTTPS to /api/live/action.", "TLS encryption; the session cookie is HttpOnly, Secure and SameSite."],
             ["3", "The server identifies the account and its shop.", "Signed session cookie, device still listed, shop owner locked to their own shop."],
             ["4", "The server applies the ledger rules.", "Items must be published, prices come from the server, stock and the customer's credit limit are checked."],
             ["5", "The line is saved as pending and sealed into the audit chain.", "Written in one database transaction; SHA-256 link added to the chain."],
             ["6", "The customer's phone is updated live and a message is queued.", "Live updates over Server-Sent Events; customer PINs are removed from anything sent to phones."],
             ["7", "The customer signs with PIN or fingerprint.", "PIN checked against the hashed PIN (5 tries, then 10-minute lock), or a passkey signature verified."],
             ["8", "Only now the line counts in the balance.", "A refused or unsigned line never affects money."]], [11 * mm, 72 * mm, CW - 83 * mm]),
      PageBreak()]

# ---------------------------------------------------------------- 3
S += [P("3. Technology stack", "h1"),
      table([["Layer", "Technology", "Why it was chosen"],
             ["Front-end", "Next.js 16 (React 19), TypeScript, Tailwind CSS v4, Motion, Three.js (3D globe), installable web app (service worker)",
              "One code base for phones and laptops, installable without an app store, works offline for recording."],
             ["Back-end", "Next.js server routes on Node.js 24 (standalone build), TypeScript",
              "Rules live next to the screens that use them; one language end to end; small, fast server."],
             ["Data", "SQLite (node:sqlite) for the ledger, transactions, audit chain and message queue; a JSON file for accounts",
              "Zero-maintenance, single-file, transactional; easy to back up and encrypt as a whole."],
             ["Security primitives", "Node crypto: scrypt, HMAC-SHA256, SHA-256, WebAuthn (passkeys) verification, secure random",
              "Standard, audited building blocks; no home-made cryptography."],
             ["Messaging", "Gmail SMTP (nodemailer 10.6) for email; textbee Android SMS gateway for SMS",
              "Free and working in Morocco today; swappable for a commercial SMS provider (the code already supports Twilio)."],
             ["Hosting", "Azure VM (Standard_B2ats_v2), Ubuntu 24.04, Caddy, systemd, DuckDNS domain",
              "Free on the student plan, full control over hardening, automatic HTTPS."],
             ["Delivery", "GitHub, GitHub Actions (CI/CD, uptime check), Dependabot", "Every change tested and deployed the same way, with rollback."],
             ["Tests", "node:test (unit), Python Playwright (end-to-end in real Chrome and Safari engines)", "Tests act like real people on phone and laptop screens."]],
            [27 * mm, 72 * mm, CW - 99 * mm]),
      Spacer(1, 10),
      P("4. Security at a glance", "h1"),
      P("Defence in depth: each layer assumes the one before it could fail.", "lead"),
      table([["Layer", "Main protections", "Section"],
             ["Person", "PIN (hashed with scrypt), fingerprint / Face ID passkeys, one-time codes, PIN re-check for money-moving actions", "5"],
             ["Session", "Signed HttpOnly cookie, per-device id, remote sign-out, 7-day shop sessions, new-sign-in email alerts", "5"],
             ["Money rules", "Two signatures, published items at server prices, credit limits, stock, audit chain, fraud scoring", "6"],
             ["Web / API", "Content Security Policy, HSTS, no framing, Subresource Integrity, same-origin checks, rate limits per address and per account", "7"],
             ["Data", "Secrets only as hashes, card numbers never stored, masked contacts in logs, anonymised deletion", "8"],
             ["Server", "Only ports 22/80/443, SSH keys only, root login off, fail2ban, automatic security updates, secrets root-only", "10"],
             ["Delivery", "Tested build, pinned host key, limited deploy user, health check and automatic rollback, Dependabot", "11"],
             ["Recovery", "Encrypted off-site backups, write-only upload key, monthly restore drill, alerts by email, outside uptime check", "12"]],
            [22 * mm, CW - 37 * mm, 15 * mm]),
      PageBreak()]

# ---------------------------------------------------------------- 5
S += [P("5. Identity and sign-in", "h1"),
      P("Deftar has no passwords to steal. People prove who they are with something they have (their phone or email, through a one-time code), "
        "something they know (a 4-digit PIN), or their fingerprint or face (a passkey).", "lead"),
      P("5.1 One-time codes (email or SMS)", "h2"),
      table([["Rule", "Value", "Why"],
             ["Code", "6 digits from a cryptographically secure random generator", "Unguessable."],
             ["Lifetime", "5 minutes", "A leaked code is useless soon after."],
             ["Wrong tries", "5, then the code is spent", "Brute force on a code is impossible."],
             ["Resend", "Not before 30 s; at most 6 sends per hour per address", "Stops SMS/email flooding."],
             ["Storage", "Only a salted hash of the code is stored", "Even a database leak reveals no live code."],
             ["Display", "Codes are sent, never shown on screen in production", "A shoulder-surfer or a shared screen sees nothing."],
             ["Account creation", "Needs a code that really reached the phone or email", "Nobody can register someone else's number."]],
            [28 * mm, 66 * mm, CW - 94 * mm]),
      P("5.2 PIN", "h2"),
      *B(["4 digits, chosen by the person; stored only as a <b>scrypt</b> hash (cost N=16384, r=8, p=1) with a unique random salt. scrypt is "
          "deliberately slow and memory-hard, so guessing offline is expensive.",
          "<b>5 wrong PINs lock the account for 10 minutes</b> (the same answer is given whether or not the account exists, so the lock cannot be used to discover accounts).",
          "Forgot PIN: a fresh code to the verified phone or email allows choosing a new PIN for 10 minutes; a security email is sent."]),
      P("5.3 Fingerprint and Face ID (passkeys, WebAuthn)", "h2"),
      *B(["The fingerprint <b>never leaves the phone</b>. The phone's secure chip creates a key pair; Deftar stores only the public key.",
          "At sign-in the server sends a fresh random challenge; the phone signs it after the fingerprint check. The server verifies the signature "
          "(ES256 or RS256), that the request comes from deftar-aui.duckdns.org (origin and site hash), that user verification happened, and the signature counter.",
          "<b>One passkey per account</b>, even when two people share a phone: the sign-in screen shows one button per account.",
          "Because anyone enrolled in a phone's biometrics can unlock any passkey on it, money-moving actions still ask for the PIN (5.5)."]),
      P("5.4 Sessions and devices", "h2"),
      table([["Property", "Detail"],
             ["Format", "A token signed with HMAC-SHA256 using a 32-byte server secret, in a cookie that JavaScript cannot read (HttpOnly), sent only over HTTPS (Secure), not sent by other sites (SameSite=Lax)."],
             ["Lifetime", "Customers 60 days; <b>shop owners 7 days</b> (they handle money). A fingerprint opens a new session in one touch."],
             ["Checked every request", "The account must still exist and be verified; the device must still be listed; the shop role is looked up live (never trusted from the cookie)."],
             ["Devices", "Each sign-in is a listed device (\"iPhone · Safari, with fingerprint, 20 Nov\"). Anyone can sign out one device or every other device; it takes effect immediately."],
             ["Alerts", "Every new sign-in sends a security email to the account's verified address."]], [33 * mm, CW - 33 * mm]),
      P("5.5 PIN re-check for sensitive actions (step-up)", "h2"),
      P("If the session was opened with a fingerprint or a code, these actions ask for the PIN first, then continue automatically; "
        "the confirmation is valid for 10 minutes on that device: wallet top-up, paying from the wallet, sharing access with a lender, changing a "
        "customer's credit limit, accepting financing, adding or removing a card, adding an email or phone, setting the console code."),
      PageBreak()]

# ---------------------------------------------------------------- 6
S += [P("6. Money and ledger integrity", "h1"),
      P("The phone screens are only a view. <b>Every rule about money runs on the server</b>, so a modified app or a forged request cannot bypass it.", "lead"),
      table([["Rule", "How it is enforced"],
             ["Two signatures", "A credit line is pending until the customer signs it with their PIN or fingerprint. Pending and refused lines never count in the balance."],
             ["Real items, real prices", "A shop can only charge items it published. The server ignores any price sent by a phone and uses the published price; stock is checked."],
             ["Credit limits", "A new line is refused if balance plus pending lines would exceed the customer's limit at that shop."],
             ["Shop isolation", "Each shop has its own ledger. A shop owner's actions always land in their own shop, whatever the request says. Customers only see their own karné."],
             ["Who may do what", "Every action type is checked: customers act on their own karné, owners on their own shop, the console on its shop only."],
             ["Customers cannot self-join", "Only a shop can add a registered customer (by phone or email); the customer is notified."],
             ["Offline payments", "Payments recorded offline are queued and capped at 500 DH each until they sync."],
             ["Deleting an account", "Only possible with nothing open: no money owed, no line to sign, no wallet balance, no unsynced payment. PIN plus a final confirmation."],
             ["Undo, not silent loss", "Deleting an item can be undone for 5 seconds before anything is deleted on the server."]], [36 * mm, CW - 36 * mm]),
      P("6.1 Tamper-evident audit chain", "h2"),
      P("Every ledger line is hashed (SHA-256) and linked to the previous link, like a blockchain without the network: "
        f"{code('link = SHA-256(previous link + line id + time + SHA-256(line))')}. Changing any past line, or deleting one, breaks every link after "
        "it; the verification recomputes the whole chain and points to the first broken link. The chain table is append-only."),
      P("6.2 Fraud scoring", "h2"),
      P("Wallet transfers are scored on the server by a small machine-learning model (gradient-boosted decision stumps) using signals such as a "
        "recent SIM swap, a new device, an unusual distance or amount, and night-time activity. A blocked attack freezes wallet transfers for that "
        "customer while shop tabs keep working. The score is computed on the server and never trusted from a phone. "
        "<i>Honest note: the model is trained on synthetic data for the prototype; real data would retrain it.</i>"),
      P("6.3 Payments and cards", "h2"),
      *B(["Card numbers and CVC are <b>never stored</b>: only brand, last 4 digits, expiry and holder name, after a bank-style one-time code to the customer's phone.",
          "QR and tap payments follow the HPS switch flow (ISO 8583 messages are modelled and shown in the console). For the hackathon the payment rail itself is simulated; no real money moves."]),
      PageBreak()]

# ---------------------------------------------------------------- 7
S += [P("7. Web and API protections", "h1"),
      P("7.1 Browser security headers (on every page)", "h2"),
      table([["Header", "Value", "What it prevents"],
             ["Content-Security-Policy", "default-src 'self'; scripts, styles, images, fonts, media and connections from this site only; frame-ancestors 'none'; object-src 'none'; form-action 'self'; upgrade-insecure-requests",
              "Loading code or sending data to another site; clickjacking; old plug-ins."],
             ["Strict-Transport-Security", "1 year, includeSubDomains", "Downgrade to unencrypted HTTP."],
             ["X-Frame-Options", "DENY", "Being shown inside another site (clickjacking)."],
             ["X-Content-Type-Options", "nosniff", "Files treated as a different type."],
             ["Referrer-Policy", "strict-origin-when-cross-origin", "Leaking page addresses to other sites."],
             ["Permissions-Policy", "camera, microphone, location, payment, USB off", "Silent use of device features."],
             ["Cross-Origin-Opener-Policy", "same-origin", "Other windows reaching into the app."],
             ["X-Powered-By", "removed", "Advertising the server software."]], [37 * mm, 70 * mm, CW - 107 * mm]),
      P("7.2 Script integrity", "h2"),
      P("Every JavaScript file carries a SHA-256 <b>Subresource Integrity</b> fingerprint generated at build time; the browser refuses a file "
        "that was altered on the way. Inline scripts remain allowed because Next.js streams each page's data inline (see section 14)."),
      P("7.3 Requests", "h2"),
      table([["Protection", "Detail"],
             ["Same-origin check", "State-changing requests must come from the app's own origin (on top of SameSite cookies): blocks cross-site request forgery."],
             ["Rate limit per address", "Sliding windows per IP and endpoint group (for example 30 requests per minute for sign-in endpoints, 40 actions per 10 s)."],
             ["Rate limit per account", "Per hour: 30 customers added, 60 items saved, 40 payment requests, 200 credit lines, 40 reminders, 10 receipt emails."],
             ["Input validation", "Every action is validated (types, lengths, amounts, quantities) before it reaches the ledger; phone numbers are normalised to +212 6/7."],
             ["Uploads", "Item photos are decoded and re-encoded server-side to an 800x640 WebP (JPG, PNG, WebP, GIF, AVIF, HEIF, TIFF accepted); anything else is refused, so no file is stored as uploaded."],
             ["Webhooks", "Incoming SMS status callbacks are accepted only with a valid signature (Twilio signature or HMAC from the SMS gateway)."],
             ["Errors", "Same answers for existing and unknown accounts, so attackers cannot discover who uses Deftar."]], [36 * mm, CW - 36 * mm]),
      PageBreak()]

# ---------------------------------------------------------------- 8
S += [P("8. Data protection and privacy", "h1"),
      table([["Data", "Where", "How it is protected"],
             ["Name, phone, email", "Accounts file on the server", "Readable only by the app's system user; phone and email masked in logs and in the shop's message log."],
             ["PIN, console code", "Accounts file", "Only scrypt hashes with unique salts; never readable, never sent to phones."],
             ["One-time codes", "Accounts file / queue", "Only salted hashes; expire in 5 minutes."],
             ["Passkeys", "Accounts file", "Public keys only; the private key stays in the phone's secure chip."],
             ["Cards", "Accounts file", "Brand, last 4, expiry, holder only. No card number, no CVC."],
             ["Ledger, transactions", "SQLite on the server", "Per-shop, audit-chained, PINs stripped from every live update sent to phones."],
             ["Messages", "SQLite queue", "Kept for delivery status; deleted with the account if still waiting."],
             ["Backups", "Server (root-only) and Azure Blob Storage", "AES-256 encrypted before leaving the server; key held by the server and the owner only."]],
            [30 * mm, 40 * mm, CW - 70 * mm]),
      P("Privacy choices", "h2"),
      *B(["<b>Minimal data</b>: Deftar only asks for a phone or email, a name and a PIN.",
          "<b>Consent</b>: SMS and email notifications follow the person's settings; \"STOP\" opts out of SMS. A consent manager controls who can see a customer's credit pass and for how long (designed around Moroccan data-protection principles, Law 09-08).",
          "<b>Deletion</b>: a person can delete their account when nothing financial is open. Their name, phone and PIN are erased from every shop's karné; settled financial records stay, anonymised, because shops must keep their books.",
          "<b>No third-party tracking</b>: no analytics or advertising scripts; the policy blocks loading anything from other sites."]),
      Spacer(1, 4),
      P("9. Messaging pipeline (SMS and email)", "h1"),
      Diagram(
          [("ev", 2, 4, 36, 24, "Ledger event", "line added, signed,\npayment, reminder", "maj"),
           ("q", 46, 4, 36, 24, "Queue (SQLite)", "idempotency key\nper message", "amber"),
           ("w", 90, 4, 36, 24, "Worker (every 2 s)", "retries with backoff\nmax 5 attempts", "mint"),
           ("out", 134, 4, 40, 24, "Providers", "Gmail SMTP (email)\nAndroid gateway (SMS)", "navy")],
          [("ev", "q", ""), ("q", "w", ""), ("w", "out", "")], 30),
      *B(["Messages are written to a queue first, so a provider outage never blocks or loses a ledger action. Each message has an idempotency key: no duplicates.",
          "Retries back off from 5 seconds up to 15 minutes (with jitter), up to 5 attempts.",
          "Email: pooled connections with connect/greeting/socket timeouts; a dropped connection is reopened and the send retried once.",
          "SMS: before sending, the server checks the Android gateway phone checked in within 15 minutes; if not, the SMS waits in the queue. If a phone sign-in code cannot be sent by SMS, it goes to the account's verified email instead.",
          "The owner is alerted by email if the SMS phone is offline for more than 30 minutes (section 12)."]),
      PageBreak()]

# ---------------------------------------------------------------- 10
S += [P("10. Infrastructure and server hardening", "h1"),
      table([["Area", "Configuration"],
             ["Machine", "Azure VM Standard_B2ats_v2, Ubuntu 24.04, Spain Central region (EU), static IP, DuckDNS domain."],
             ["Network", "Only SSH (22), HTTP (80, redirects to HTTPS) and HTTPS (443) listen on the internet. The app itself listens only on 127.0.0.1:3000, behind Caddy."],
             ["HTTPS", "Caddy obtains and renews TLS certificates automatically and forwards to the app."],
             ["App process", "systemd service running as its own unprivileged user (dafter); restarted automatically if it stops."],
             ["SSH", "Keys only (passwords off), root login off, 3 attempts per connection, 30-second login window, no X11 or agent forwarding."],
             ["Intrusion bans", "fail2ban bans addresses after 4 failed SSH logins in 10 minutes, for 1 hour, growing up to 1 week for repeat offenders."],
             ["Updates", "Automatic security updates (unattended-upgrades)."],
             ["Secrets", "/etc/dafter/dafter.env and the backup key are readable only by root; never in the code repository or its history."],
             ["Data", "/var/lib/dafter, owned by the app user, mode 700. Backups in /var/backups/dafter, root-only."]], [28 * mm, CW - 28 * mm]),
      Spacer(1, 6),
      P("11. Delivery pipeline (CI/CD)", "h1"),
      Diagram(
          [("push", 2, 30, 26, 22, "Push to main", "GitHub", "maj"),
           ("test", 34, 30, 34, 22, "Test and build", "install, type-check,\nunit tests, build", "mint"),
           ("pkg", 74, 30, 26, 22, "Package", "release archive", "navy"),
           ("dep", 106, 30, 34, 22, "Deploy", "pinned SSH key,\nlimited deploy user", "navy"),
           ("act", 146, 30, 28, 22, "Activate", "backup, switch,\nrestart", "amber"),
           ("hc", 140, 2, 34, 20, "Health check", "live site answers?", "mint"),
           ("rb", 96, 2, 34, 20, "Automatic rollback", "if the check fails", "red")],
          [("push", "test", ""), ("test", "pkg", ""), ("pkg", "dep", ""), ("dep", "act", ""), ("act", "hc", ""), ("hc", "rb", "fails")], 54),
      *B(["Every push to any branch runs the tests and build; only <b>main</b> deploys. Type errors or failing unit tests stop the release.",
          "The deploy connects with a dedicated key stored in GitHub secrets, to a <b>pinned host key</b> (no man-in-the-middle), as a <b>deploy</b> user whose only extra right is restarting the app and running the backup.",
          "Activation: an encrypted backup first, then the new release is unpacked next to the old ones, previous static files are kept (phones with the old version keep working), the live link switches atomically, the app restarts.",
          "The pipeline then checks the live site; if it fails, it <b>rolls back automatically</b>. A one-click manual rollback exists too.",
          "<b>Dependabot</b> checks dependencies weekly and opens security fixes as pull requests; GitHub vulnerability alerts are on.",
          "An <b>outside uptime check</b> on GitHub tests the live site every 15 minutes, so even a dead server is noticed."]),
      PageBreak()]

# ---------------------------------------------------------------- 12
S += [P("12. Backups, monitoring and recovery", "h1"),
      P("12.1 Backups", "h2"),
      table([["Property", "Detail"],
             ["When", "Every night at 03:30 UTC and before every deploy."],
             ["What", "A consistent copy of the ledger database (SQLite online backup) and the accounts file."],
             ["Local copies", "Last 10, on the server, root-only."],
             ["Encryption", "AES-256 (OpenSSL, PBKDF2 with 200,000 iterations) before leaving the server."],
             ["Off-site", "Uploaded to a private Azure Blob Storage container in a separate storage account; deleted automatically after 30 days."],
             ["Upload key", "<b>Write-only</b>: the server can add backups but cannot list, read or delete them (tested: all three refused). A compromised server cannot erase the history."],
             ["Decryption key", "Held on the server and by the owner, never in the repository or in Azure."],
             ["Restore drill", "On the 1st of every month the server decrypts the exact archive it uploaded, runs a database integrity check and counts records; a failure is emailed. First drill: 10 tables, 26 transactions, 7 accounts, passed."]],
            [30 * mm, CW - 30 * mm]),
      P("12.2 Monitoring and alerts", "h2"),
      table([["Check (every 5 minutes)", "Alert when"],
             ["Site", "The app or the public HTTPS address stops answering."],
             ["SMS phone", "The Android gateway has not checked in for 30 minutes."],
             ["Backups", "The last upload failed or no backup for 26 hours."],
             ["Attacks", "5 or more addresses banned for SSH guessing within an hour."],
             ["Disk", "More than 85% used."]], [52 * mm, CW - 52 * mm]),
      Spacer(1, 6),
      P("Alerts are emailed to the owner when a problem starts, every 6 hours while it lasts, and once more when it is fixed. "
        "The outside GitHub check covers the case where the whole server is down."),
      P("12.3 Recovery", "h2"),
      *B(["Bad release: automatic rollback, or one click on GitHub (seconds).",
          "Lost data on the server: restore the latest local backup (minutes).",
          "Lost server: create a new VM, run the setup script from the repository, restore the latest off-site backup with the owner's key, redeploy from GitHub."]),
      PageBreak()]

# ---------------------------------------------------------------- 13
S += [P("13. Testing and quality", "h1"),
      P("Before every release the pipeline runs the type checker and 42 unit tests; the team runs 24 end-to-end browser test files that drive real "
        "Chrome (and the Safari engine for receipts) on phone and laptop screens, like real people.", "lead"),
      table([["Area", "Examples of what is checked automatically"],
             ["Sign-in", "Codes expire and lock after 5 tries; PIN lock; codes never shown on screen in production; Moroccan 06/07 numbers; fingerprint sign-in; two people on one phone."],
             ["Sessions", "Device list; sign out other devices cuts them off at once; PIN re-check before a wallet top-up (wrong PIN refused); 7-day shop sessions; per-account limits."],
             ["Money rules", "Only published items at server prices; drafts and stock; credit limits; co-signature; refusing a line; multi-shop isolation (an owner cannot write into another shop)."],
             ["Accounts", "Deletion refused while money is owed; anonymisation keeps settled records; the number can register again."],
             ["Web", "Security headers present; the content policy blocks nothing the app needs; no page errors."],
             ["Messages", "Email and SMS delivery paths, notification settings, statements and receipt PDFs."],
             ["Experience", "Opening animation on phones, form checks, undo, motion and 3D effects, Arabic text quality."]], [27 * mm, CW - 27 * mm]),
      Spacer(1, 6),
      P("14. Known limits and roadmap", "h1"),
      P("These are the honest answers to \"what is not perfect yet\". None of them is a known open vulnerability; each is a trade-off made for a hackathon prototype.", "lead"),
      table([["Limit", "Why it is acceptable today", "Next step"],
             ["Inline scripts allowed by the content policy", "Next.js streams page data inline; a strict policy needs per-request nonces, which disables Partial Prerendering. Script files have integrity fingerprints and nothing loads from other sites.", "Move to nonce-based policy with dynamic rendering."],
             ["SSH reachable from the internet", "Needed by the automatic deploy; keys only, root off, fail2ban.", "Deploy through a private runner or Azure Bastion; close port 22."],
             ["One server, SQLite", "Simple, transactional and backed up; ample for pilot volumes.", "Managed PostgreSQL and two app instances behind a load balancer."],
             ["SMS through one Android phone", "Free and works in Morocco; queue plus email fallback; offline alert.", "Commercial SMS provider (already supported in code)."],
             ["Payment rail simulated", "Hackathon scope; the HPS message flow is modelled.", "Connect to the HPS switch sandbox, then certification."],
             ["Fraud model on synthetic data", "Shows the mechanism end to end.", "Retrain on real pilot data; monitor drift."],
             ["No external audit yet", "Automated security tests run on every change.", "Independent penetration test before launch."],
             ["Shared-phone biometrics", "Anyone enrolled on a phone can use its passkeys; mitigated by the PIN re-check.", "Optional PIN for every signature."]],
            [38 * mm, 74 * mm, CW - 112 * mm]),
      PageBreak()]

# ---------------------------------------------------------------- 15 Q&A
QA = [
    ("What stops a shop from adding fake debt to a customer?", "Nothing counts until the customer signs it on their own phone with their PIN or fingerprint. Unsigned or refused lines never affect the balance."),
    ("Can a shop change a line after it was signed?", "No. Signed lines are sealed in a SHA-256 audit chain; any change or deletion breaks the chain and is detected by verification."),
    ("Can a shop charge more than the real price?", "No. The server only accepts items the shop published and always uses the published price, ignoring any price sent by a phone."),
    ("Where are passwords stored?", "There are no passwords. PINs and console codes are stored only as salted scrypt hashes; one-time codes as salted hashes that expire in 5 minutes."),
    ("What if someone steals a phone?", "The app still needs the PIN or the owner's fingerprint. The owner can sign the stolen phone out remotely from another device; money-moving actions ask for the PIN."),
    ("What if two people share one phone?", "Each account has its own passkey and its own button; sensitive actions ask for the PIN because the phone's biometrics may be shared."),
    ("Do you store card numbers?", "No. Only brand, last 4 digits, expiry and holder name. No card number, no CVC."),
    ("How do you stop brute force?", "Codes lock after 5 tries; PINs lock for 10 minutes after 5 wrong tries; requests are rate-limited per address and per account; SSH guessers are banned by fail2ban."),
    ("Is traffic encrypted?", "Yes, HTTPS everywhere with automatic certificates (Caddy) and HSTS for one year; the app itself only listens on localhost."),
    ("How are sessions protected?", "HMAC-signed cookies that JavaScript cannot read, HTTPS-only, SameSite; each sign-in is a listed device that can be revoked; shop sessions last 7 days."),
    ("What about XSS and clickjacking?", "React escapes output, the content policy only allows this site's code and blocks framing, script files carry integrity fingerprints, and uploads are re-encoded."),
    ("What about CSRF?", "Every state-changing request must come from the app's own origin, on top of SameSite cookies."),
    ("How do you deploy, and what if a release is bad?", "GitHub Actions tests and builds every push; main deploys over a pinned SSH key as a limited user, then a health check rolls back automatically if needed."),
    ("How do you know about vulnerable libraries?", "Dependabot and GitHub alerts are on; production dependencies currently have 0 known vulnerabilities."),
    ("What if the server dies?", "An outside check on GitHub notices within 15 minutes. Encrypted backups are off-site in Azure; a new server is built from the setup script and restored."),
    ("Could an attacker on the server delete the backups?", "No. The server's storage key is write-only: listing, reading and deleting were all tested and refused."),
    ("Do you know the backups actually work?", "Yes. A monthly drill decrypts the uploaded archive and checks the database; the first drill passed."),
    ("How would you know something is wrong?", "A watcher emails the owner about site outages, the SMS phone, backup failures, attack waves and disk space, and again when fixed."),
    ("Where is the data hosted?", "On an Azure server in Spain Central (EU); backups in Azure Blob Storage."),
    ("How do you handle privacy and consent?", "Minimal data, notification consent and STOP opt-out, a consent manager for credit-pass sharing designed around Law 09-08, and account deletion with anonymisation."),
    ("Is the fraud detection real?", "The pipeline is real (server-side scoring that freezes wallet transfers on a blocked attack); the model is trained on synthetic data for the prototype."),
    ("Are payments real?", "Not yet: the HPS switch flow is modelled; for the hackathon the payment rail is simulated and no real money moves."),
    ("Does it work offline?", "Recording works offline; payments made offline are queued, capped at 500 DH each, and synced when the connection returns."),
    ("How do SMS work without paying a provider?", "Through an Android gateway phone (textbee); messages queue if it is offline and sign-in codes fall back to email. A commercial provider is supported in code."),
    ("How is the code tested?", "42 unit tests and 24 end-to-end browser test files that act like real users on phones and laptops, including dedicated security tests."),
    ("Has it been audited externally?", "Not yet. That is planned before launch; meanwhile automated security tests run on every change."),
    ("What would you harden first with funding?", "Nonce-based content policy, closing SSH behind a private deploy path, managed database with replicas, commercial SMS, external penetration test."),
    ("Who can see a customer's data?", "The customer, and each shop only for its own karné with that customer. The admin console of a shop only sees that shop."),
    ("Can a customer add themselves to a shop?", "No. Only the shop can add a registered customer, by phone or email; the customer is notified."),
    ("What happens when someone deletes their account?", "Only allowed when nothing is owed or pending. Sign-in, fingerprint and message settings are erased; shops keep settled records without the person's name."),
]
S += [P("15. Investor Q&A bank", "h1"), P("Short, accurate answers. Each points back to a section above for depth.", "lead")]
for q, a in QA:
    S.append(KeepTogether([P(q, "q"), P(a, "a")]))
S.append(PageBreak())

# ---------------------------------------------------------------- Appendix A: file map
S += [P("Appendix A. File map: front-end, back-end, shared, infrastructure", "h1"),
      P("<b>Front-end</b> runs in the browser (screens). <b>Back-end</b> runs only on the server (rules, data, secrets); files marked "
        f"{code('server-only')} cannot be bundled into a browser by mistake. <b>Shared</b> code runs in both. Paths are relative to the repository root.", "lead"),
      P("A.1 Front-end (browser)", "h2"),
      table([["Path", "Role"],
             ["src/app/layout.tsx, src/app/*/page.tsx", "Pages: / (opening), /login, /c (customer app), /m (shop app), /admin, /ops, /live, /pay/[id], /statement, /transactions, /download, /fx-lab"],
             ["src/components/live/customer.tsx", "Customer app: account, pay, pass, signing, receipts, wallet"],
             ["src/components/live/merchant.tsx", "Shop app: today, karné, collect, growth, add credit, customer sheet"],
             ["src/components/live/login.tsx, launch-splash.tsx", "Sign-in, sign-up, fingerprint offer, opening animation"],
             ["src/components/live/items.tsx, checkout.tsx, receipt*.tsx, statement.tsx", "Items, QR checkout, receipts and PDF download, monthly statement"],
             ["src/components/live/profile.tsx, security-card.tsx, delete-account.tsx", "Profile, cards, devices and activity, account deletion"],
             ["src/components/live/pin-check.ts, confirm-logout.ts", "PIN re-check dialog, confirmation dialogs"],
             ["src/components/live/auth-client.ts, passkey-client.ts", "Browser side of sign-in and fingerprint (WebAuthn calls)"],
             ["src/components/live/kit.tsx, hero-flight.ts, fx/, fx2/", "Design system, motion, 3D globe, mascot, haptics"],
             ["src/components/live/admin/, ops.tsx, transactions.tsx, network.tsx", "Admin console and transaction views"],
             ["src/components/charts/, ui/, dafter/, providers/", "Charts, base UI components, brand components, providers"],
             ["src/lib/live/client.ts", "Live updates (Server-Sent Events) and the offline action queue"],
             ["src/lib/contact-check.ts, digits.ts, receipt-pdf.ts, motion/", "Live form checks, Arabic digits, receipt PDF generation, motion helpers"],
             ["public/ (service worker, icons, images)", "Installable app, offline page, product photos"]], [72 * mm, CW - 72 * mm]),
      P("A.2 Back-end (server only)", "h2"),
      table([["Path", "Role"],
             ["src/app/api/auth/* (start, verify, signup, pin, pin/reset, passkey, step-up, devices, link/*, logout, me, admin)", "Sign-in, codes, PIN, passkeys, PIN re-check, devices, sessions, console sign-in"],
             ["src/app/api/live/* (action, state, stream, lan)", "All ledger actions (the rule gate), state snapshots, live stream"],
             ["src/app/api/account, cards/*, stores, stores/customers, shop/*", "Account deletion, cards, shops and customers, console code, demo data"],
             ["src/app/api/checkouts/*, receipts/email, transactions, audit, items/[id]/image", "Payment QRs, receipt emails, transaction history, audit chain, item photos"],
             ["src/app/api/notify/*, webhooks/*", "Notification settings, reminders, message log, signed delivery callbacks"],
             ["src/lib/auth/ (core, session, flows, store, passkey, devices, delivery, http)", "Cryptography, sessions, devices, locks, accounts, WebAuthn verification, rate limits"],
             ["src/lib/live/ (server-store, database, store-context, fraud-model, demo)", "Shop hub, SQLite and audit chain, shop isolation, fraud scoring, demo data"],
             ["src/lib/notify/ (service, providers, hooks, messages, email-templates, phone)", "Message queue and worker, Gmail and SMS providers, templates"],
             ["src/lib/items/storage.ts, src/lib/rate-limit.ts", "Photo re-encoding, per-account limits"]], [72 * mm, CW - 72 * mm]),
      P("A.3 Shared (browser and server)", "h2"),
      table([["Path", "Role"],
             ["src/lib/live/model.ts", "The ledger rules (authoritative on the server; also used by phones to show offline actions)"],
             ["src/lib/live/events.ts, iso8583.ts", "Event summaries; ISO 8583 payment message model"],
             ["src/lib/i18n/, money.ts, utils.ts, launch-script.ts", "Arabic/French/English text, money formatting, helpers, opening-animation script"],
             ["next.config.ts", "Security headers, content policy, Subresource Integrity, build settings"]], [72 * mm, CW - 72 * mm]),
      P("A.4 Infrastructure and operations", "h2"),
      table([["Path", "Role"],
             [".github/workflows/ci-cd.yml", "Test, build, deploy, health check, automatic and manual rollback"],
             [".github/workflows/uptime.yml, .github/dependabot.yml", "Outside uptime check every 15 minutes; weekly dependency updates"],
             ["scripts/deploy/server-setup.sh, activate.sh", "Server preparation; release activation (backup, switch, restart)"],
             ["scripts/deploy/dafter-backup.sh, restore-backup.sh, azure-backup-storage.sh", "Encrypted backups and off-site upload; restore; Azure storage setup"],
             ["scripts/deploy/dafter-watch.sh", "Monitoring, email alerts, monthly restore drill"]], [72 * mm, CW - 72 * mm]),
      P("A.5 Tests", "h2"),
      table([["Path", "Role"],
             ["tests/*.test.mjs", "Unit tests: auth, checkout, demo data, fraud model, email, notifications, digits, translations"],
             ["tests/*.py (harness.py)", "End-to-end browser tests: security-sessions, delete-account, multi-store, fingerprint, shared phone, store items, receipts, motion and more"]], [72 * mm, CW - 72 * mm]),
      PageBreak()]

# ---------------------------------------------------------------- Appendix B: glossary
G = [("AES-256", "A standard encryption algorithm used by banks and governments; our backups are encrypted with it."),
     ("Audit chain", "A list where each entry contains a fingerprint of the previous one, so any change to the past is detectable."),
     ("CI/CD", "Continuous integration and delivery: every code change is automatically tested, built and deployed."),
     ("Content Security Policy (CSP)", "A browser rule telling it which sources of code and data a page may use."),
     ("CSRF", "Cross-site request forgery: another site trying to act as a signed-in user; blocked by origin checks and SameSite cookies."),
     ("fail2ban", "A service that temporarily bans internet addresses that keep failing to log in."),
     ("HMAC-SHA256", "A keyed fingerprint proving a message (our session token) was issued by our server and not changed."),
     ("HSTS", "A header telling browsers to always use HTTPS for the site."),
     ("Idempotency key", "A unique key so the same message or action is never processed twice."),
     ("Passkey / WebAuthn", "Sign-in with the phone's fingerprint or face; the secret key never leaves the phone."),
     ("Rate limiting", "Capping how many requests or actions can happen in a time window."),
     ("SAS token (write-only)", "An Azure access key limited to adding files; it cannot read, list or delete."),
     ("scrypt", "A deliberately slow, memory-hard way to hash secrets so stolen hashes are expensive to crack."),
     ("Server-Sent Events", "A live connection the server uses to push updates to phones."),
     ("SHA-256", "A cryptographic fingerprint function: any change to the input changes the output completely."),
     ("Step-up (PIN re-check)", "Asking for the PIN again before a sensitive action, even if already signed in."),
     ("Subresource Integrity (SRI)", "A fingerprint on each script file so the browser refuses an altered file."),
     ("XSS", "Cross-site scripting: injecting malicious code into a page; blocked by escaping and the content policy.")]
S += [P("Appendix B. Glossary", "h1"), table([["Term", "Plain meaning"]] + [[a, b] for a, b in G], [46 * mm, CW - 46 * mm])]

doc.build(S)
print("saved", OUT)
