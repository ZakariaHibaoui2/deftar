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
    c.setFont("UI-B", 12.5); c.drawString(M + 33 * mm, H - M - 10 * mm, "Security & Architecture, simply explained")
    c.setFont("UI", 7.3); c.setFillColor(colors.HexColor("#C9C7FF"))
    c.drawString(M + 33 * mm, H - M - 15.2 * mm, "A debt counts only when both sides sign. The server checks every rule, nothing can be changed in secret, and everything is tested.")
    c.setFillColor(colors.HexColor("#5CF0C8")); c.setFont("UI-SB", 6.8)
    c.drawRightString(W - M - 5 * mm, H - M - 6.6 * mm, "deftar-aui.duckdns.org  ·  20 Nov 2026")
    c.setFont("UI", 6.2); c.setFillColor(MUTED)
    c.drawString(M, 5.5 * mm, "Team Four · HPS ImpactPay Africa Hackathon 2026 · Confidential, for the team. Full explanations: docs/security/Deftar-Security-Architecture-detailed.pdf")
    c.restoreState()

doc = BaseDocTemplate(OUT, pagesize=A4, leftMargin=M, rightMargin=M, topMargin=M, bottomMargin=M, title="Deftar - Security & Architecture (one page)", author="Team Four")
doc.addPageTemplates([PageTemplate(id="one", frames=frames, onPage=page)])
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

doc.build(S)
from pypdf import PdfReader
n = len(PdfReader(OUT).pages)
print("saved", OUT, "pages:", n)
assert n == 1, "content overflowed onto a second page"
