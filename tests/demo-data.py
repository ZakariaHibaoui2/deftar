"""One click fills a shop with a month of demo life for the judges, and one click removes it (real data untouched).
Also captures the screens used in the pitch deck (docs/pitch/shots)."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, add_customer, first_credit
from playwright.sync_api import sync_playwright

SHOTS = os.path.join(os.path.dirname(__file__), "..", "docs", "pitch", "shots")
os.makedirs(SHOTS, exist_ok=True)
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server(port=3233) as srv, sync_playwright() as pw:
    B = srv.base; H = {"Origin": B}
    b = pw.chromium.launch(headless=True); errs = []
    oc = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2); o = oc.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    csp = []
    watch = lambda pg: pg.on("console", lambda m: csp.append(m.text) if ("Content Security Policy" in m.text or "Refused to" in m.text) else None)
    watch(o)
    sign_up(o, B, "shop", "6 61 00 00 61", "Zakaria Hibaoui")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Al Baraka"); o.get_by_role("button", name="Open my shop").click(); o.wait_for_timeout(2500)
    cc = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True); c = cc.new_page(); c.on("pageerror", lambda e: errs.append(str(e))); watch(c)
    sign_up(c, B, "customer", "6 61 00 00 62", "Lina Zaroual"); c.wait_for_timeout(1000)
    add_customer(o, B, "0661000062"); real_cid = first_credit(o, c, B)
    before = json.loads(oc.request.get(B + "/api/live/state").text())["state"]

    # one click, in the Growth tab
    o.goto(B + "/m?lang=en"); o.wait_for_timeout(2500)
    o.get_by_role("button", name=re.compile("^(Grow|Growth)")).first.click(); o.wait_for_timeout(1200)
    o.get_by_role("button", name="Fill with demo data").click(); o.wait_for_timeout(3500)
    ok(o.get_by_text(re.compile("Demo ready: 8 neighbours")).count() >= 1, "one click: 'Demo ready: 8 neighbours, … over 30 days'")
    st = json.loads(oc.request.get(B + "/api/live/state").text())["state"]
    ok(len(st["customers"]) == len(before["customers"]) + 8 and len(st["items"]) >= len(before["items"]) + 12, "8 neighbours and the shelf are added")
    ok(len([e for e in st["entries"] if e["id"].startswith("demo-")]) >= 60, "a month of lines and payments")
    ok(any(e["id"] == f"e-first-{real_cid[-6:]}" for e in st["entries"]), "the real line is still there")
    r = oc.request.post(B + "/api/shop/demo", data={"action": "fill"}, headers=H)
    ok(r.status == 409, "filling twice is refused (no duplicates)")
    r = cc.request.post(B + "/api/shop/demo", data={"action": "fill"}, headers=H)
    ok(r.status == 403, "customers can't do it")

    # every screen now has something to show (and these are the pitch deck's screenshots)
    o.get_by_role("button", name=re.compile("^Today")).first.click(); o.wait_for_timeout(2500)
    ok(o.get_by_text(re.compile("Over 30 days")).count() >= 1, "Today shows the aging bar")
    o.screenshot(path=os.path.join(SHOTS, "shop-today.png"))
    o.get_by_role("button", name=re.compile("^Karné")).first.click(); o.wait_for_timeout(1800)
    ok(o.get_by_text("Omar El Idrissi").count() >= 1 and o.get_by_text(re.compile("to sign")).count() >= 1, "Karné lists the neighbours, with lines to sign")
    o.screenshot(path=os.path.join(SHOTS, "shop-karne.png"))
    o.get_by_role("button", name=re.compile("^(My items|Items)")).first.click(); o.wait_for_timeout(1800)
    o.screenshot(path=os.path.join(SHOTS, "shop-items.png"))
    o.get_by_role("button", name=re.compile("^(Grow|Growth)")).first.click(); o.wait_for_timeout(2500)
    o.screenshot(path=os.path.join(SHOTS, "shop-growth.png"))
    o.get_by_role("button", name=re.compile("^(Transactions|History)")).first.click(); o.wait_for_timeout(3000)
    ok(o.get_by_text("Fatima Zahra Alaoui").count() >= 1, "Transactions show the month")
    o.screenshot(path=os.path.join(SHOTS, "shop-transactions.png"))
    # the monthly statement of a demo neighbour with a full month of lines (desktop width, for the deck)
    o.goto(B + "/statement?c=demo-c-1&lang=en"); o.wait_for_timeout(2500)
    ok(o.locator("article").get_by_text("Total").count() >= 3, "statement lists items with totals")
    o.locator("article").screenshot(path=os.path.join(SHOTS, "statement.png"))
    o.goto(B + "/m?lang=en"); o.wait_for_timeout(2500)
    o.get_by_role("button", name=re.compile("^Karné")).first.click(); o.wait_for_timeout(1500)
    o.get_by_role("button", name=re.compile("^(Add credit|Add to the karné)$")).locator("visible=true").first.click(); o.wait_for_timeout(1200)
    o.get_by_role("dialog").get_by_role("button", name=re.compile(r"^LZ Lina")).first.click()
    for item in ["Bread", "Milk 1L", "Tea 200g"]:
        o.get_by_role("dialog").get_by_role("button", name=re.compile("^" + re.escape(item) + ",")).first.click(); o.wait_for_timeout(150)
    o.wait_for_timeout(600); o.screenshot(path=os.path.join(SHOTS, "shop-add-credit.png"))
    o.keyboard.press("Escape"); o.wait_for_timeout(400)

    # the customer's side (phone), and the statement with item prices
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(3000)
    c.screenshot(path=os.path.join(SHOTS, "customer-home.png"))
    shelf = c.locator("section", has_text="At Hanout Al Baraka")
    ok(shelf.count() == 1 and shelf.get_by_text(re.compile(r"See all \d+")).count() == 1, "customer's shelf shows the shop's published items")
    c.goto(B + f"/statement?c={real_cid}&lang=en"); c.wait_for_timeout(2500)
    c.screenshot(path=os.path.join(SHOTS, "statement-phone.png"), full_page=True)

    # one click removes it, real data untouched
    o.get_by_role("button", name=re.compile("^(Grow|Growth)")).first.click(); o.wait_for_timeout(1500)
    o.get_by_role("button", name="Remove demo data").click(); o.wait_for_timeout(600)
    o.get_by_role("alertdialog").get_by_role("button", name="Yes, remove it").click(); o.wait_for_timeout(2500)
    after = json.loads(oc.request.get(B + "/api/live/state").text())["state"]
    ok(not any(x["id"].startswith("demo-") for x in after["customers"] + after["entries"] + after["items"]), "demo removed everywhere")
    ok(len(after["customers"]) == len(before["customers"]) and len(after["entries"]) == len(before["entries"]), "real customers and lines untouched")
    tx = json.loads(oc.request.get(B + "/api/transactions").text())
    ok(not any(t["id"].startswith("demo-") for t in tx.get("transactions", [])), "the transaction history has no demo rows left")
    ok(not errs, f"no page errors {errs[:2]}")
    ok(not csp, f"the security policy blocked nothing the app needs {csp[:2]}")
    hdr = oc.request.get(B + "/login").headers
    ok("frame-ancestors 'none'" in hdr.get("content-security-policy", "") and hdr.get("x-content-type-options") == "nosniff" and "x-powered-by" not in hdr, "security headers sent, no X-Powered-By")
    b.close()
print(f"RESULT: {n} checks passed")
