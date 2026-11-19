"""Item 7: one purchase history (no second list), filters + search, stacked cards on phones. Isolated server.
python -X utf8 tests/history.py"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from harness import Server, sign_up, add_customer, publish

n = 0
def settle(loc, want, ms=4000):
    """rows animate out: wait until the list has settled on the expected count"""
    import time
    t0 = time.time()
    while time.time() - t0 < ms / 1000:
        if loc.count() == want: return True
        time.sleep(0.15)
    return loc.count() == want

def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server() as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    errs = []
    own = b.new_context(viewport={"width": 1366, "height": 900}); p = own.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(p, B, "shop", "6 61 00 00 51", "Hassan Owner")
    p.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Al Baraka"); p.get_by_role("button", name="Open my shop").click(); p.wait_for_timeout(3000)
    publish(p, B, [("Bread", 1.5), ("Milk 1L", 7), ("Milk", 7), ("Olive oil 1L", 72.5), ("Tea 200g", 15)])
    ids = {}
    for name, ph in [("Salma Real", "6 61 00 00 52"), ("Youssef Real", "6 61 00 00 53")]:
        c = b.new_context(); q = c.new_page(); sign_up(q, B, "customer", ph, name)
        add_customer(p, B, "0" + ph.replace(" ", ""))
        ids[name] = (c, json.loads(c.request.get(B + "/api/auth/me").text())["customerId"])
    act = lambda ctx, a: json.loads(ctx.request.post(B + "/api/live/action", data={"action": a}).text())
    sc, s_id = ids["Salma Real"]; yc, y_id = ids["Youssef Real"]
    assert act(own, {"type": "addCredit", "id": "e-1", "customerId": s_id, "amount": 0, "source": "manual", "lines": [{"name": "Milk 1L", "qty": 2, "price": 7}, {"name": "Bread", "qty": 4, "price": 1.5}]})["ok"]
    assert act(sc, {"type": "sign", "entryId": "e-1", "method": "pin", "pin": "2580"})["ok"]
    assert act(own, {"type": "addCredit", "id": "e-2", "customerId": y_id, "amount": 0, "source": "manual", "lines": [{"name": "Olive oil 1L", "qty": 1, "price": 72.5}]})["ok"]
    assert act(yc, {"type": "reject", "entryId": "e-2"})["ok"]
    assert act(own, {"type": "pay", "id": "p-1", "customerId": s_id, "amount": 10, "method": "cash"})["ok"]
    assert act(sc, {"type": "topUp", "id": "t-1", "customerId": s_id, "amount": 40})["ok"]
    assert act(own, {"type": "createCheckout", "id": "ck-1", "customerId": y_id, "lines": [{"name": "Tea 200g", "qty": 1, "price": 15}]})["ok"]
    assert act(yc, {"type": "topUp", "id": "t-2", "customerId": y_id, "amount": 20})["ok"]
    assert act(yc, {"type": "payCheckout", "checkoutId": "ck-1", "customerId": y_id, "method": "wallet"})["ok"]

    print("Desktop")
    p.goto(B + "/m?lang=en"); p.wait_for_timeout(2500)
    p.get_by_role("button", name=re.compile("^Transactions")).first.click(); p.wait_for_timeout(3000)
    hist = p.locator("section", has=p.get_by_role("heading", name="Purchase history"))
    ok(hist.count() == 1, "one 'Purchase history' section")
    ok(p.get_by_role("heading", name="Activity").count() == 0 and p.get_by_role("heading", name="Recorded activity").count() == 0, "no second list beside or below it")
    ok(p.locator("table").count() == 0, "no wide table")
    rows = hist.locator("li")
    ok(rows.count() == 6, f"every transaction once ({rows.count()} rows)")
    ok(hist.get_by_role("heading", name="Today").count() == 1, "grouped by day ('Today')")
    ok("Milk 1L ×2" in hist.inner_text(), "rows show what was bought")
    p.screenshot(path="tests/shots/real/history-desktop.png", full_page=True)
    hist.get_by_role("button", name="On credit", exact=True).click(); p.wait_for_timeout(600)
    ok(settle(rows, 2), "filter: on credit")
    hist.get_by_role("combobox", name="Status").select_option("refused"); p.wait_for_timeout(500)
    ok(settle(rows, 1) and "Youssef" in rows.first.inner_text(), "filter: refused")
    hist.get_by_role("button", name="Clear filters").click(); p.wait_for_timeout(500)
    hist.get_by_role("combobox", name="Customer").select_option(label="Salma Real"); p.wait_for_timeout(500)
    ok(settle(rows, 3), "filter: one customer")
    hist.get_by_role("button", name="Clear filters").click(); p.wait_for_timeout(500)
    hist.get_by_role("textbox", name="Search transactions").fill("tea"); p.wait_for_timeout(500)
    ok(settle(rows, 1) and "Instant purchase" in rows.first.inner_text(), "search by item name")
    hist.get_by_role("textbox", name="Search transactions").fill(""); p.wait_for_timeout(400)
    rows.first.locator("button").click(); p.wait_for_timeout(1200)
    ok(p.get_by_role("dialog").count() == 1, "a row opens the transaction details")
    p.keyboard.press("Escape")

    print("Phone")
    m = b.new_context(viewport={"width": 375, "height": 812}, is_mobile=True, has_touch=True, storage_state=own.storage_state()); mp = m.new_page(); mp.on("pageerror", lambda e: errs.append(str(e)))
    mp.goto(B + "/m?lang=en"); mp.wait_for_timeout(2500)
    nav = mp.get_by_role("navigation", name="Sections").last
    labels = [x.strip() for x in nav.inner_text().split("\n") if x.strip()]
    ok(labels == ["Today", "Karné", "Items", "Collect", "Growth", "History"], f"phone tab bar fits: {labels}")
    nav.get_by_role("button", name=re.compile("History")).click(); mp.wait_for_timeout(3000)
    over = mp.evaluate("document.documentElement.scrollWidth - window.innerWidth")
    ok(over <= 0, f"no horizontal scroll ({over}px)")
    first = mp.locator("section", has=mp.get_by_role("heading", name="Purchase history")).locator("li").first
    box = first.bounding_box()
    ok(box and box["width"] <= 375 and box["height"] >= 60, "stacked card rows on the phone")
    mp.screenshot(path="tests/shots/real/history-mobile.png", full_page=True)
    mp.goto(B + "/m?lang=ar"); mp.wait_for_timeout(2500)
    mp.get_by_role("navigation").last.get_by_role("button").last.click(); mp.wait_for_timeout(3000)
    ok(mp.get_by_role("heading", name="تاريخ الشريات").count() == 1 and mp.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0, "Arabic (RTL) phone layout")
    mp.screenshot(path="tests/shots/real/history-mobile-ar.png", full_page=True)
    print(f"\nRESULT: {n} checks passed | page errors: {errs[:3]}")
    b.close()
