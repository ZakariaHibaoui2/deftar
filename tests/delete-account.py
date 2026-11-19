"""Account deletion and the itemised statement:
- the statement lists each item with qty x price and a total;
- a customer who owes money (or an owner whose customers owe) is refused and told why;
- a wrong PIN is refused; once everything is settled, both can delete, and the account is really gone."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, add_customer, publish
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), "shots", "delete")
os.makedirs(OUT, exist_ok=True)
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server(port=3227) as srv, sync_playwright() as pw:
    B = srv.base
    H = {"Origin": B}
    b = pw.chromium.launch(headless=True)
    errs = []
    phone = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    oc = b.new_context(**phone); o = oc.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(o, B, "shop", "6 61 00 00 91", "Delete Owner")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Test"); o.get_by_role("button", name=re.compile("Ouvrir ma boutique|Open my shop")).click(); o.wait_for_timeout(3000)
    publish(o, B, [("Bread", 1.5), ("Milk 1L", 7), ("Milk", 7), ("Olive oil 1L", 72.5), ("Tea 200g", 15)])
    cc = b.new_context(**phone); c = cc.new_page(); c.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(c, B, "customer", "7 61 00 00 92", "Delete Customer")
    c.wait_for_timeout(1500)
    add_customer(o, B, "0761000092")
    cid = json.loads(cc.request.get(B + "/api/auth/me").text())["customerId"]

    # a two-item credit line, signed
    r = oc.request.post(B + "/api/live/action", data={"action": {"type": "addCredit", "id": "e-del-1", "customerId": cid, "amount": 0, "source": "manual",
        "lines": [{"name": "Bread", "qty": 2, "price": 1.5}, {"name": "Milk", "qty": 1, "price": 7}]}}, headers=H)
    ok(r.json().get("ok"), "shop records a 2-item credit")
    r = cc.request.post(B + "/api/live/action", data={"action": {"type": "sign", "entryId": "e-del-1", "method": "pin", "pin": "2580"}}, headers=H)
    ok(r.json().get("ok"), "customer co-signs it")

    # the statement shows every item with its price, then the total
    c.goto(B + f"/statement?c={cid}&lang=en"); c.wait_for_timeout(2500)
    art = c.locator("article")
    ok(art.get_by_text("Bread").count() >= 1 and art.get_by_text("Milk").count() >= 1, "statement lists each item")
    t = art.inner_text()
    ok(re.search(r"2\s*×\s*1[.,]50", t) and re.search(r"1\s*×\s*7[.,]00", t), "statement shows qty × unit price")
    ok(re.search(r"Total[\s\S]{0,40}10[.,]00", t), "statement shows the line's total (10.00)")
    c.screenshot(path=os.path.join(OUT, "1-statement-items.png"), full_page=True)

    # holds: the customer owes, the owner is owed
    h = json.loads(cc.request.get(B + "/api/account").text())
    ok(not h["canDelete"] and any("owe" in x["text"] for x in h["holds"]), f"customer can't delete while owing: {h['holds']}")
    h = json.loads(oc.request.get(B + "/api/account").text())
    ok(not h["canDelete"] and any("owe your shop" in x["text"] for x in h["holds"]), "owner can't delete while customers owe")
    r = cc.request.post(B + "/api/account", data={"action": "delete", "pin": "2580"}, headers=H)
    ok(r.status == 409 and r.json().get("holds"), "deleting with a hold is refused (409) with the reasons")

    # the hold is listed in the customer's profile, translated
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(2500)
    c.get_by_role("button", name="Profile and cards").first.click(); c.wait_for_timeout(900)
    c.get_by_role("button", name="Delete my account").first.click(); c.wait_for_timeout(1500)
    ok(c.get_by_text(re.compile("You still owe 10 DH at Hanout Test")).count() == 1, "profile lists 'You still owe 10 DH at Hanout Test'")
    c.screenshot(path=os.path.join(OUT, "2-customer-hold.png"))

    # settle in cash: now both are free
    r = oc.request.post(B + "/api/live/action", data={"action": {"type": "pay", "id": "p-del-1", "customerId": cid, "amount": 10, "method": "cash"}}, headers=H)
    ok(r.json().get("ok"), "the debt is paid in cash")
    ok(json.loads(cc.request.get(B + "/api/account").text())["canDelete"], "customer can now delete")
    ok(json.loads(oc.request.get(B + "/api/account").text())["canDelete"], "owner can now delete")
    r = cc.request.post(B + "/api/account", data={"action": "delete", "pin": "0000"}, headers=H)
    ok(r.status == 401, "a wrong PIN is refused")

    # customer deletes through the UI: PIN, then Yes
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(2500)
    c.get_by_role("button", name="Profile and cards").first.click(); c.wait_for_timeout(900)
    c.get_by_role("button", name="Delete my account").first.click(); c.wait_for_timeout(1500)
    c.get_by_label("Your 4-digit PIN").fill("2580")
    c.screenshot(path=os.path.join(OUT, "3-customer-pin.png"))
    c.get_by_role("button", name="Delete my account for good").click(); c.wait_for_timeout(600)
    ok(c.get_by_role("alertdialog").count() == 1, "a final 'can't be undone' confirmation appears")
    c.get_by_role("alertdialog").get_by_role("button", name="Yes, delete it").click(); c.wait_for_timeout(3000)
    c.screenshot(path=os.path.join(OUT, "4-after-delete.png"))
    ok("/login" in c.url and c.get_by_text("Your account was deleted.").count() == 1, "back on sign-in with 'Your account was deleted.'")
    me = json.loads(cc.request.get(B + "/api/auth/me").text())
    ok(not me.get("user") and not me.get("customerId"), "the session is gone")

    # the shop keeps the settled record, without the person's name
    o.goto(B + "/m?lang=en"); o.wait_for_timeout(2500)
    st = json.loads(oc.request.get(B + "/api/live/state").text())
    st = st.get("state", st)
    row = next(x for x in st["customers"] if x["id"] == cid)
    ok(row["name"] == "Deleted account" and row["phone"] == "—", "the shop's karné row is anonymised")
    ok(any(e["id"] == "e-del-1" for e in st["entries"]), "the settled records stay for the audit trail")

    # the same phone can sign up again from scratch
    c2 = b.new_context(**phone).new_page()
    sign_up(c2, B, "customer", "7 61 00 00 92", "Back Again")
    c2.wait_for_timeout(1500)
    ok(json.loads(c2.request.get(B + "/api/auth/me").text()).get("customerId") not in (None, cid), "the number is free to register again (new account)")

    # owner deletes from the Growth tab
    o.get_by_role("button", name=re.compile("^(Grow|Growth)")).first.click(); o.wait_for_timeout(1200)
    o.get_by_role("button", name="Delete my account").first.click(); o.wait_for_timeout(1500)
    ok(o.get_by_text(re.compile("Your shop closes")).count() == 1, "owner is told the shop closes")
    o.get_by_label("Your 4-digit PIN").fill("2580")
    o.get_by_role("button", name="Delete my account for good").click(); o.wait_for_timeout(600)
    o.get_by_role("alertdialog").get_by_role("button", name="Yes, delete it").click(); o.wait_for_timeout(3000)
    ok("/login" in o.url, "owner lands on sign-in")
    ok(not json.loads(oc.request.get(B + "/api/auth/me").text()).get("user"), "owner session is gone")
    ok(not errs, f"no page errors {errs[:2]}")
    b.close()
print(f"RESULT: {n} checks passed")
