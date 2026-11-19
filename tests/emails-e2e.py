"""Item 2: every account event queues an email through the one notification service (isolated server, EMAIL_DRY_RUN).
python -X utf8 tests/emails-e2e.py"""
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
    own = b.new_context(); p = own.new_page()
    sign_up(p, B, "shop", "6 61 00 00 11", "Hassan Owner", email="owner@example.test")
    p.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Al Baraka"); p.get_by_role("button", name="Open my shop").click(); p.wait_for_timeout(3000)
    publish(p, B, [("Bread", 1.5), ("Milk 1L", 7), ("Milk", 7), ("Olive oil 1L", 72.5), ("Tea 200g", 15)])
    cu = b.new_context(); q = cu.new_page()
    sign_up(q, B, "customer", "", "Salma Real", email="salma@example.test")
    add_customer(p, B, "salma@example.test")  # the shop adds its registered customer
    me = json.loads(cu.request.get(B + "/api/auth/me").text()); cid = me["customerId"]
    act = lambda ctx, a: json.loads(ctx.request.post(B + "/api/live/action", data={"action": a}).text())
    ok(act(own, {"type": "addCredit", "id": "e-1", "customerId": cid, "amount": 0, "source": "manual", "lines": [{"name": "Milk 1L", "qty": 2, "price": 7}]})["ok"], "owner adds a line")
    ok(act(cu, {"type": "sign", "entryId": "e-1", "method": "pin", "pin": "2580"})["ok"], "customer signs it")
    ok(act(own, {"type": "pay", "id": "p-1", "customerId": cid, "amount": 10, "method": "cash"})["ok"], "owner records a cash payment")
    ok(act(own, {"type": "createCheckout", "id": "ck-1", "customerId": cid, "lines": [{"name": "Bread", "qty": 4, "price": 1.5}]})["ok"], "owner makes an instant-QR basket")
    ok(act(cu, {"type": "topUp", "id": "t-1", "customerId": cid, "amount": 50})["ok"], "customer tops up the wallet")
    ok(act(cu, {"type": "payCheckout", "checkoutId": "ck-1", "customerId": cid, "method": "wallet"})["ok"], "customer pays the basket")
    ok(act(cu, {"type": "grantConsent", "id": "g-1", "customerId": cid, "lender": "Al Barid Bank", "scope": "score", "hours": 24})["ok"], "customer shares the Pass")
    again = b.new_context()
    r = json.loads(again.request.post(B + "/api/auth/pin", data={"target": "salma@example.test", "pin": "2580"}).text())
    ok(r["ok"], "customer signs in again with email + PIN")
    time.sleep(3)
    log = json.loads(own.request.get(B + "/api/notify/log").text())["items"]
    mails = [m for m in log if m["channel"] == "email"]
    kinds = sorted({m["event"] for m in mails})
    print("    emails:", [(m["event"], m["to"], m["status"], m["body"]) for m in mails])
    for k in ["welcome", "shop_opened", "credit_added", "line_signed", "payment_received", "purchase", "topup", "security"]:
        ok(k in kinds, f"{k} email queued")
    ok(all(m["status"] == "sent" and m["dryRun"] for m in mails), "all sent through the queue (dry run: logged, not delivered)")
    welcome = next(m for m in mails if m["event"] == "welcome" and m["to"].startswith("sa"))
    ok(welcome["body"] == "Welcome to Deftar, Salma Real", f"welcome in the customer's language: {welcome['body']}")
    ok(len([m for m in mails if m["event"] == "credit_added"]) == 1, "one email per event (idempotent)")
    ok(not any(re.search(r"[؀-ۿ]", m["body"]) for m in mails), "every email in the language chosen at sign-up (English here)")
    print(f"\nRESULT: {n} checks passed")
    b.close()
