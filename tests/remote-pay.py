"""Remote payment: a QR the shop addresses to a customer pops up on that customer's dashboard and is paid there.
Also: no fingerprint on the login page; payment-request + welcome emails. Isolated server. python -X utf8 tests/remote-pay.py"""
import json, os, re, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from harness import Server, sign_up, add_customer, publish

n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server() as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    errs = []
    lp = b.new_context().new_page(); lp.goto(B + "/login?lang=en"); lp.wait_for_timeout(2000)
    ok("fingerprint" not in lp.content().lower(), "login page: no fingerprint feature mentioned")

    own = b.new_context(viewport={"width": 1280, "height": 860}); p = own.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(p, B, "shop", "6 61 00 00 71", "Hassan Owner")
    p.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Al Baraka"); p.get_by_role("button", name="Open my shop").click(); p.wait_for_timeout(3000)
    publish(p, B, [("Bread", 1.5), ("Milk 1L", 7), ("Milk", 7), ("Olive oil 1L", 72.5), ("Tea 200g", 15)])

    cu = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); q = cu.new_page(); q.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(q, B, "customer", "", "Salma Real", email="salma@example.test")
    other = b.new_context(); op = other.new_page(); sign_up(op, B, "customer", "6 61 00 00 72", "Other Person")
    add_customer(p, B, "salma@example.test"); add_customer(p, B, "0661000072")
    cid = json.loads(cu.request.get(B + "/api/auth/me").text())["customerId"]
    assert json.loads(cu.request.post(B + "/api/live/action", data={"action": {"type": "topUp", "id": "t-1", "customerId": cid, "amount": 50}}).text())["ok"]
    q.goto(B + "/c?lang=en"); q.wait_for_timeout(2500)

    print("Owner makes a QR for Salma (desktop)")
    p.get_by_role("button", name=re.compile("^Collect")).first.click(); p.wait_for_timeout(900)
    p.get_by_role("button", name=re.compile("Instant QR")).first.click(); p.wait_for_timeout(1200)
    d = p.get_by_role("dialog")
    d.get_by_role("button", name=re.compile("Salma")).first.click()
    d.get_by_role("button", name=re.compile(r"^Bread")).first.click(); d.get_by_role("button", name=re.compile(r"^Milk 1L")).first.click()
    d.get_by_role("button", name=re.compile("Generate payment QR")).click(); p.wait_for_timeout(2500)
    ok(p.get_by_text("Also sent to the customer's app").count() == 1, "QR screen says it was sent to the customer's app")
    p.screenshot(path="tests/shots/real/remote-qr-owner.png")

    print("Salma sees it on her dashboard, far from the shop (phone)")
    card = q.get_by_role("link", name=re.compile("Hanout Al Baraka asks you to pay"))
    t0 = time.time()
    while card.count() == 0 and time.time() - t0 < 25: q.wait_for_timeout(500)
    ok(card.count() == 1, f"payment request popped up on her dashboard ({time.time()-t0:.1f}s, no scan)")
    ok("8.50" in card.inner_text() and "Bread" in card.inner_text(), "card shows the amount and the basket")
    q.screenshot(path="tests/shots/real/remote-request-mobile.png")
    mine_other = json.loads(other.request.get(B + "/api/checkouts/mine").text())
    ok(mine_other["ok"] and mine_other["requests"] == [], "another customer does not receive it")
    ok(json.loads(b.new_context().request.get(B + "/api/checkouts/mine").text())["ok"] is False, "signed-out visitors get nothing")

    card.click(); q.wait_for_timeout(2500)
    ok("/pay/" in q.url and q.get_by_text("Hanout Al Baraka").count() >= 1, "Pay opens the payment page with the real shop name")
    q.get_by_role("button", name=re.compile("My Deftar wallet")).click(); q.wait_for_timeout(400)
    q.get_by_role("button", name="Confirm payment").click(); q.wait_for_timeout(2500)
    ok(q.get_by_role("heading", name="Payment received").count() == 1, "she pays remotely from her wallet")
    q.screenshot(path="tests/shots/real/remote-paid-mobile.png")
    p.wait_for_timeout(2500)
    ok(p.get_by_text("Payment received").count() >= 1, "the shop's QR screen turns to 'Payment received'")
    q.goto(B + "/c?lang=en"); q.wait_for_timeout(2500)
    ok(q.get_by_role("link", name=re.compile("asks you to pay")).count() == 0, "the request disappears once paid")

    log = json.loads(own.request.get(B + "/api/notify/log").text())["items"]
    pr = [m for m in log if m["event"] == "payment_request"]
    ok(len(pr) == 1 and "8.50" in pr[0]["body"], f"payment request email queued: {pr[0]['body'] if pr else '-'}")
    ok(any(m["event"] == "welcome" and m["to"].startswith("sa") for m in log), "welcome email queued for the new customer")
    print(f"\nRESULT: {n} checks passed | page errors: {errs[:3]}")
    b.close()
