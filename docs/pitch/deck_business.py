# Business half of the Deftar pitch. Executed by build_deck.py in its namespace (uses SL, Slide, tokens, helpers).
# Covers the jury's must-haves the product slides don't: market, benchmark, business model + go-to-market,
# integration plan (cost / time / resources), regulatory feasibility, measurable impact, and the team.
import random

TEAM_DIR = os.path.abspath(os.path.join(ROOT, "..", "OneDrive - Al Akhawayn University in Ifrane", "Desktop", "HACKATON"))

# ---------------------------------------------------------------- "Edit Points" blob: 8 smooth nodes, same structure on every slide
def closed_curve(pts):
    """Catmull-Rom through closed points -> one moveTo + N cubic segments (identical command count => Morph interpolates nodes)."""
    n = len(pts); cmds = [("M", [pts[0]])]
    for i in range(n):
        p0, p1, p2, p3 = pts[(i - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        cmds.append(("C", [c1, c2, p2]))
    cmds.append(("Z", []))
    return cmds

def blob_pts(cx, cy, r, seed, sx=1.0, sy=1.0):
    rnd = random.Random(seed)
    return [(cx + math.cos(math.radians(i * 45 - 90)) * r * sx * rnd.uniform(0.78, 1.18),
             cy + math.sin(math.radians(i * 45 - 90)) * r * sy * rnd.uniform(0.78, 1.18)) for i in range(8)]

def shield_pts(cx, cy, r):
    rel = [(0, -1.05), (0.8, -0.86), (0.86, -0.1), (0.52, 0.58), (0, 1.08), (-0.52, 0.58), (-0.86, -0.1), (-0.8, -0.86)]
    return [(cx + x * r * 0.86, cy + y * r) for x, y in rel]

def blob(s, pts, tone=MAJ, alpha=26):
    fill = Slide.grad([(0, tone, alpha), (100, MINT, alpha * 0.45)], ang=45)
    return s.custom("!!blob", 0, 0, SW, SH, path_xml(closed_curve(pts), 0, 0, SW, SH), fill,
                    descr="Decorative shape that changes form from slide to slide")

# ---------------------------------------------------------------- small helpers
def src_note(s, text, y=6.62):
    return s.text("sources", 0.62, y, 9.6, 0.3, [{"runs": [(text, {"size": 9, "color": DIM})]}])

def head(s, key, kicker, title, size=36, w=8.8):
    s.background()
    s.kicker(0.62, 0.95, kicker)
    s.title(0.62, 1.32, w, 1.2, title, size=size)
    s.footer(num(key), TOTAL)

# ================================================================= Market (after the problem): progressive disclosure, one click per number
s = SL["market"]
head(s, "market", "The market", "Credit already runs Morocco’s corner shops", size=36)
blob(s, blob_pts(10.6, 3.7, 2.3, 1))
s.picture("!!phone", S["customer-home"], 9.0, 8.2, 2.7, 5.84, focus=(0.5, 0), geom="roundRect", radius=9000)  # staged below: glides up on the next slide
stats = [("~80%", "of Moroccan retail still goes through traditional shops", "le360, 2026", MINT),
         ("58%", "of adults have a bank account, only 46% of women", "Bank Al-Maghrib, 2024", LANTERN),
         ("0.1%", "of transactions are mobile payments", "Bank Al-Maghrib, 2024", MAJ2)]
prev = []
for k, (v, l, src, col) in enumerate(stats):
    y = 2.7 + k * 1.22
    a = s.text(f"m-v{k}", 0.62, y, 2.4, 1.0, [{"runs": [(v, {"size": 48, "color": col, "font": HEAD, "spc": -100})]}])
    b = s.text(f"m-l{k}", 3.05, y + 0.2, 5.2, 0.9, [{"runs": [(l, {"size": 17, "color": INK, "font": HEAD})], "space_after": 2},
                                                   {"runs": [(src, {"size": 10.5, "color": DIM})]}])
    if k: s.click()
    for p_ in prev: s.dim(p_, 0)
    s.rise(a, 0, 800); s.fade_in(b, 150, 500)
    prev = [a, b]
s.click()
for p_ in prev: s.dim(p_, 0, 0.55)
c = s.text("m-close", 0.62, 6.25, 9.5, 0.4, [{"runs": [("The karné is already a credit product. ", {"size": 16, "color": INK, "font": HEAD}),
                                                       ("It just has no rails.", {"size": 16, "color": MINT, "font": HEAD})]}])
s.fade_in(c, 0, 600)
s.transition("morph", 1500)
s.s.notes_slide.notes_text_frame.text = ("Click once per number. Most of Moroccan retail still goes through neighbourhood shops. Barely more than half of adults are banked, "
    "fewer than half of women, and mobile payments are a rounding error. Yet credit already flows every day, in the karné. It just has no rails.")

# ================================================================= Benchmark (after the demo)
s = SL["compete"]
head(s, "compete", "Benchmark", "The only karné both sides sign", size=36)
blob(s, blob_pts(11.2, 1.6, 1.6, 2, 1.4, 0.8), alpha=18)
cols = ["Paper karné", "Shop-side notebook apps", "Bank credit / BNPL", "Deftar"]
rows = [("Fits the hanout habit", "✓", "✓", "✕", "✓"),
        ("Customer approves every line", "✕", "✕", "✓", "✓"),
        ("Proof when there is a dispute", "✕", "–", "✓", "✓"),
        ("Tab paid by card or QR", "✕", "–", "✓", "✓"),
        ("Works for unbanked customers", "✓", "✓", "✕", "✓"),
        ("Builds a credit history", "✕", "–", "✓", "✓")]
X0, CW, Y0, RH = 4.35, 2.05, 2.55, 0.56
hl = s.shape("deftar-col", X0 + 3 * CW + 0.05, Y0 - 0.12, CW - 0.1, RH * (len(rows) + 1) + 0.22, Slide.solid(MAJ, 26), geom="roundRect",
             adj={"adj": 9000}, line=(MINT, 1.4, 80), effects=Slide.shadow(6, 60, 24, 50, MAJ))
for j, c_ in enumerate(cols):
    s.text(f"col{j}", X0 + j * CW + 0.1, Y0, CW - 0.2, RH, [{"runs": [(c_, {"size": 12.5, "color": MINT if j == 3 else MUTED, "font": HEAD})], "align": "ctr", "line": 95}], anchor="ctr")
for i, r_ in enumerate(rows):
    y = Y0 + (i + 1) * RH
    s.shape(f"rule{i}", 0.62, y, X0 + 4 * CW - 0.62, 0.012, Slide.solid(DIM, 35))
    t = s.text(f"row{i}", 0.62, y, 3.6, RH, [{"runs": [(r_[0], {"size": 14, "color": INK})]}], anchor="ctr")
    cells = []
    for j in range(4):
        v = r_[j + 1]
        col = (MINT if j == 3 else INK) if v == "✓" else (STAMP if v == "✕" else DIM)
        cells.append(s.text(f"cell{i}-{j}", X0 + j * CW, y, CW, RH, [{"runs": [(v, {"size": 17, "color": col, "font": HEAD})], "align": "ctr"}], anchor="ctr"))
    s.fade_in(t, 200 + i * 120, 400)
    for c_ in cells: s.fade_in(c_, 260 + i * 120, 400)
src_note(s, "– depends on the app. The habit is going digital: Karni, a shop credit app bought by Chari, served ~40,000 Moroccan retailers.", 6.55)
s.transition("morph", 1300)
s.s.notes_slide.notes_text_frame.text = ("Paper fits the habit but proves nothing. Shop-side notebook apps digitise the merchant's side only; one of them reached about 40,000 shops, "
    "so the habit is ready to go digital. Bank credit and BNPL need a banked customer. Deftar is the only option where both sides sign each line, "
    "the tab can be paid by card or QR, and repayment builds a credit history, including for the unbanked.")

# ================================================================= Business model + go-to-market
s = SL["model"]
head(s, "model", "Business model & go-to-market", "Free for neighbours, paid by the flows", size=34)
blob(s, blob_pts(11.6, 6.2, 1.9, 3, 1.5, 0.7), alpha=22)
streams = [("Shop plan", "Free up to 30 customers. Pro at 49 DH a month: SMS reminders, statements, several tills.", MINT),
           ("Payment share", "A share of the merchant fee on every card or QR repayment of a tab.", LANTERN),
           ("Financing fee", "A referral fee from lenders and wholesalers on stock credit unlocked by the Deftar Score.", MAJ2)]
for k, (h_, t, col) in enumerate(streams):
    x = 0.62 + k * 4.12
    b0 = s.shape(f"st-bg{k}", x, 2.55, 3.88, 1.75, Slide.solid(BG2, 90), geom="roundRect", adj={"adj": 8000}, line=(col, 1.1, 70), effects=Slide.shadow(6, 60, 20, 50))
    t0 = s.text(f"st{k}", x + 0.28, 2.78, 3.35, 1.5, [{"runs": [(h_, {"size": 18, "color": col, "font": HEAD})], "space_after": 5}, {"runs": [(t, {"size": 13, "color": MUTED})], "line": 110}])
    s.rise(b0, 150 + k * 180, 850); s.fade_in(t0, 300 + k * 180, 500)
s.text("gtm-k", 0.62, 4.72, 6, 0.3, [{"runs": [("GO-TO-MARKET", {"size": 11, "color": DIM, "font": HEAD, "spc": 300})]}])
gtm = [("1", "Pilot", "30 hanouts in Ifrane and Fès, onboarded by student field agents."),
       ("2", "Wholesalers", "Distributors bring their shop networks: they want shops that pay on time."),
       ("3", "Banks & HPS clients", "White-label for issuers and acquirers already on PowerCARD.")]
s.click()
for k, (n_, h_, t) in enumerate(gtm):
    x = 0.62 + k * 4.12
    dot = s.shape(f"g-dot{k}", x, 5.15, 0.44, 0.44, Slide.solid(MAJ, 85), geom="ellipse")
    nn_ = s.text(f"g-n{k}", x, 5.25, 0.44, 0.3, [{"runs": [(n_, {"size": 12, "color": INK, "font": HEAD})], "align": "ctr"}])
    tx = s.text(f"g{k}", x + 0.6, 5.08, 3.3, 1.2, [{"runs": [(h_, {"size": 15, "color": INK, "font": HEAD})], "space_after": 2}, {"runs": [(t, {"size": 12, "color": MUTED})], "line": 108}])
    if k < 2:
        ar = s.shape(f"g-ar{k}", x + 3.85, 5.27, 0.22, 0.2, Slide.solid(DIM), geom="rightArrow")
        s.fade_in(ar, 150 + k * 250, 300, text=False)
    for sp in (dot, nn_, tx): s.fade_in(sp, k * 250, 450)
src_note(s, "Proposed pricing, to be tested during the pilot. Customers never pay to use Deftar.")
s.transition("morph", 1400)
s.s.notes_slide.notes_text_frame.text = ("Customers never pay. Shops get a free plan; Pro is 49 dirhams a month. Deftar also earns a share of the merchant fee on card and QR repayments, "
    "and a referral fee on stock financing. Click: we start with 30 shops in Ifrane and Fes, then scale through wholesalers, then white-label for banks on PowerCARD.")

# ================================================================= Integration plan: cost, time, resources (timeline with morphing marker)
s = SL["plan"]
head(s, "plan", "Integration plan", "Cost, time and resources", size=36)
blob(s, blob_pts(2.0, 6.6, 1.5, 4, 1.8, 0.6), alpha=18)
phases = [("Months 0–3", "Pilot", "30 shops · Ifrane & Fès",
           ["Today’s stack: 1 cloud server, SMS gateway, email", "CNDP declaration before the first real customer", "Team: the 4 founders + student field agents"], "≈ 2,000 DH / month", MINT),
          ("Months 3–9", "City", "500 shops",
           ["Card and QR repayment through a licensed payment partner", "Server in Morocco, 24/7 monitoring", "+2 hires: field sales, support"], "≈ 40,000 DH / month", LANTERN),
          ("Months 9–18", "National", "5,000 shops",
           ["Connection to the HPS switch and PowerCARD", "Deftar Score shared with a lending partner", "+4 hires: engineering, risk, partnerships"], "≈ 150,000 DH / month", MAJ2)]
s.shape("line", 0.62, 2.72, 12.1, 0.03, Slide.grad([(0, MINT, 90), (50, LANTERN, 90), (100, MAJ2, 90)], ang=0))
for k, (when, name, scale, items, cost, col) in enumerate(phases):
    x = 0.62 + k * 4.12
    dot = s.shape(f"ph-dot{k}", x, 2.58, 0.3, 0.3, Slide.solid(col), geom="ellipse", effects=Slide.shadow(3, 60, 10, 50, col))
    if k: s.click()
    tt = s.text(f"ph{k}", x, 3.05, 3.85, 3.2, [{"runs": [(when.upper(), {"size": 10.5, "color": col, "font": HEAD, "spc": 200})], "space_after": 4},
                                              {"runs": [(name, {"size": 22, "color": INK, "font": HEAD}), ("   " + scale, {"size": 13, "color": MUTED})], "space_after": 8}]
                  + [{"runs": [("•  " + it, {"size": 12.5, "color": MUTED})], "space_after": 5, "line": 108} for it in items]
                  + [{"runs": [(cost, {"size": 15, "color": col, "font": HEAD})]}])
    s.rise(dot, 0, 700); s.fade_in(tt, 120, 550)
src_note(s, "Team estimates for planning (infrastructure, SMS, salaries), to be validated with HPS and the payment partner.")
s.transition("morph", 1400)
s.s.notes_slide.notes_text_frame.text = ("Click per phase. The pilot runs on what we already built: one server, an SMS gateway, about 2,000 dirhams a month. "
    "The city phase adds a licensed payment partner and two hires. The national phase connects to the HPS switch and PowerCARD.")

# ================================================================= Regulatory feasibility: the blob morphs into a shield
s = SL["rules"]
head(s, "rules", "Security & regulation", "Designed to be licensed, not to dodge it", size=30, w=9.0)
blob(s, shield_pts(10.75, 3.95, 2.35), tone=MINT, alpha=24)
s.text("shield-mark", 9.75, 3.35, 2.0, 1.2, [{"runs": [("✓", {"size": 60, "color": MINT, "font": HEAD})], "align": "ctr"}])
rules = [("Personal data · Law 09-08", "Minimal data, consent at sign-up, CNDP declaration before the pilot."),
         ("Payments · Law 103-12", "Deftar never holds the money: repayments go through a Bank Al-Maghrib licensed partner."),
         ("Card data · PCI DSS", "Card numbers stay with the acquirer and HPS. Deftar never sees them."),
         ("Proof · Law 43-20", "Each approval is signed, time-stamped and hash-chained: usable as evidence."),
         ("Credit", "The score is shared only with the customer’s consent; loans come from licensed lenders.")]
for k, (h_, t) in enumerate(rules):
    y = 2.55 + k * 0.82
    d = s.shape(f"r-dot{k}", 0.62, y + 0.08, 0.14, 0.14, Slide.solid(MINT), geom="ellipse")
    b = s.text(f"r{k}", 0.98, y, 7.3, 0.8, [{"runs": [(h_, {"size": 15, "color": INK, "font": HEAD})], "space_after": 1}, {"runs": [(t, {"size": 12.5, "color": MUTED})], "line": 106}])
    s.fade_in(d, 300 + k * 160, 400, text=False); s.fade_in(b, 300 + k * 160, 450)
s.transition("morph", 1700)
s.s.notes_slide.notes_text_frame.text = ("We designed Deftar to fit Moroccan rules: personal data under law 09-08 with the CNDP; we never hold funds, a licensed partner does, under law 103-12; "
    "card data stays with HPS and the acquirer; and each signed line is time-stamped and chained, which fits the trust-services law 43-20.")

# ================================================================= Measurable impact: people, businesses, society
s = SL["impact"]
head(s, "impact", "Measurable impact", "What we will measure in the pilot", size=36)
blob(s, blob_pts(6.7, 4.6, 3.0, 5, 1.9, 0.75), alpha=14)
cols3 = [("People", MINT, [("300", "customers with a first credit record"), ("50%", "of them women")]),
         ("Businesses", LANTERN, [("−50%", "disputes over the tab"), ("30", "shops offered stock financing")]),
         ("Society", MAJ2, [("100%", "of credit lines signed by both sides"), ("1 in 3", "repayments by card or QR, not cash")])]
for k, (h_, col, kpis) in enumerate(cols3):
    x = 0.62 + k * 4.12
    if k: s.click()
    hd = s.text(f"i-h{k}", x, 2.55, 3.8, 0.4, [{"runs": [(h_.upper(), {"size": 12, "color": col, "font": HEAD, "spc": 300})]}])
    s.fade_in(hd, 0, 400)
    for j, (v, l) in enumerate(kpis):
        y = 3.05 + j * 1.55
        a = s.text(f"i-v{k}{j}", x, y, 3.8, 0.85, [{"runs": [(v, {"size": 44, "color": INK, "font": HEAD, "spc": -80})]}])
        b = s.text(f"i-l{k}{j}", x, y + 0.85, 3.6, 0.6, [{"runs": [(l, {"size": 13.5, "color": MUTED})], "line": 108}])
        s.rise(a, 120 + j * 220, 900, 0.06); s.fade_in(b, 260 + j * 220, 500)
src_note(s, "Targets for a 6-month pilot with 30 shops, measured from the Deftar ledger.")
s.transition("morph", 1400)
s.s.notes_slide.notes_text_frame.text = ("Click per column. For people: 300 customers get a first credit record, half of them women. For shops: half the disputes and access to stock financing. "
    "For society: every credit line signed by both sides, and a third of repayments moving from cash to card or QR. All measured straight from the ledger.")

# ================================================================= Team: one story, four voices
s = SL["team"]
head(s, "team", "The team", "One story, four voices", size=38)
blob(s, blob_pts(6.7, 4.4, 2.6, 6, 2.2, 0.6), alpha=16)
team = [("Kenza Eit Brahim", "Kenza Eit Brahim.jpeg", (0.5, 0.4)), ("Lina Zaeouan", "lina zaeouan.jpeg", (0.5, 0.3)),
        ("Manal Monecif", "Manal Monecif.jpeg", (0.5, 0.4)), ("Zakaria Hibaoui", "Zakaria Hibaoui.jpeg", (0.5, 0.3))]
for k, (name, f, focus) in enumerate(team):
    x = 0.95 + k * 3.1
    path = os.path.join(TEAM_DIR, f)
    if os.path.exists(path):
        img = asset("team-" + f.split()[0].lower() + ".jpg", path, max_w=700, fmt="JPEG")
        ph = s.picture(f"team{k}", img, x, 2.55, 2.3, 2.3, focus=focus, geom="ellipse", effects=Slide.shadow(6, 60, 24, 55), descr=name)
    else:
        ph = s.shape(f"team{k}", x, 2.55, 2.3, 2.3, Slide.solid(BG2), geom="ellipse")
    s.shape(f"ring{k}", x - 0.08, 2.47, 2.46, 2.46, "<a:noFill/>", geom="ellipse", line=([MINT, LANTERN, MAJ2, STAMP][k], 1.5, 85))
    nm = s.text(f"name{k}", x - 0.4, 5.05, 3.1, 0.45, [{"runs": [(name, {"size": 17, "color": INK, "font": HEAD})], "align": "ctr"}])
    rl = s.text(f"role{k}", x - 0.4, 5.5, 3.1, 0.4, [{"runs": [("Role", {"size": 12.5, "color": MUTED})], "align": "ctr"}])
    s.rise(ph, 150 + k * 140, 850); s.fade_in(nm, 300 + k * 140, 450); s.fade_in(rl, 360 + k * 140, 450)
s.text("team-line", 0.62, 6.2, 12, 0.4, [{"runs": [("Al Akhawayn University  ·  Team Four", {"size": 13, "color": DIM})], "align": "ctr"}])
s.transition("morph", 1400)
s.s.notes_slide.notes_text_frame.text = "Each of us owns one part of this story. Replace 'Role' under each name with that person's role before the pitch."

# ---------------------------------------------------------------- Morph progress tracker on every slide (width grows with position)
for i, key in enumerate(PLAN):
    sl = SL[key]
    frac = (i + 1) / TOTAL
    sl.shape("!!progress-track", 0, 0, SW, 0.05, Slide.solid(INK, 8))
    sl.shape("!!progress", 0, 0, max(SW * frac, 0.05), 0.05, Slide.grad([(0, MAJ, 100), (100, MINT, 100)], ang=0), descr="Progress through the deck")
