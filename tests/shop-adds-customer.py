"""The reported scenario, end to end in two phones: a customer with no shop sees the real dashboard; the shop adds
them by phone; the customer's open app shows the shop by itself (no reload) with a message; log out asks first."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), "shots", "multi")
os.makedirs(OUT, exist_ok=True)
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server(port=3225) as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    errs = []
    phone = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    oc = b.new_context(**phone); o = oc.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(o, B, "shop", "6 61 00 00 81", "Zakaria Owner")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Zakaria"); o.get_by_role("button", name=re.compile("Ouvrir ma boutique|Open my shop")).click(); o.wait_for_timeout(3000)

    cc = b.new_context(**phone); c = cc.new_page(); c.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(c, B, "customer", "6 61 00 00 82", "Friend Customer")
    c.wait_for_timeout(2500)
    ok(c.get_by_role("button", name="Account").count() >= 1 or c.locator("nav").count() >= 1, "customer without a shop gets the app shell (tabs/header)")
    ok(c.get_by_text("No shop yet").count() >= 1 and c.get_by_text("Salam,").count() >= 1, "dashboard greets them and shows how to get started")
    c.screenshot(path=os.path.join(OUT, "9-no-shop-dashboard.png"))

    # the owner adds the friend by phone, in the shop app
    o.goto(B + "/m?lang=en"); o.wait_for_timeout(2500)
    o.get_by_role("button", name=re.compile("^Karné")).first.click(); o.wait_for_timeout(800)
    o.get_by_role("button", name=re.compile("New customer|Add your first customer")).first.click(); o.wait_for_timeout(600)
    o.get_by_placeholder(re.compile("06")).fill("0661000082")
    o.get_by_role("button", name=re.compile("Add customer")).click(); o.wait_for_timeout(1500)
    ok(o.get_by_text(re.compile("Friend Customer")).count() >= 1, "the owner sees the friend in the karné")

    # the friend's app, still open, picks it up by itself
    seen = False
    for _ in range(12):
        c.wait_for_timeout(1000)
        if c.get_by_text(re.compile("added you as a customer")).count(): seen = True; break
    ok(seen, "the customer's open app announces 'Hanout Zakaria added you as a customer' without reloading")
    c.wait_for_timeout(2500)
    ok(c.get_by_text("Hanout Zakaria").count() >= 1 and c.get_by_text(re.compile("You owe")).count() >= 1, "the customer's dashboard now shows the shop's karné")
    c.screenshot(path=os.path.join(OUT, "10-added-dashboard.png"))
    mine = json.loads(cc.request.get(B + "/api/stores").text())["mine"]
    ok(len(mine) == 1 and mine[0]["fresh"] is True and mine[0]["balance"] == 0, "listed as a new shop with a zero balance")

    # log out asks first; "Stay" keeps the session
    c.get_by_role("button", name="Log out").first.click(); c.wait_for_timeout(600)
    dlg = c.get_by_role("alertdialog")
    ok(dlg.count() == 1, "tapping log out opens a confirmation")
    c.screenshot(path=os.path.join(OUT, "11-logout-confirm.png"))
    dlg.get_by_role("button", name="No").click(); c.wait_for_timeout(800)
    ok("/c" in c.url and json.loads(cc.request.get(B + "/api/auth/me").text())["customerId"], "'No' keeps them signed in")
    c.get_by_role("button", name="Log out").first.click(); c.wait_for_timeout(500)
    c.get_by_role("alertdialog").get_by_role("button", name="Yes, log out").click(); c.wait_for_timeout(2500)
    ok("/login" in c.url, "confirming logs out")
    ok(not errs, f"no page errors {errs[:2]}")
    b.close()
print(f"RESULT: {n} checks passed")
