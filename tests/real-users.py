"""Item 1: real users only. Isolated server (tests/harness.py), real sign-in flow, desktop + phone widths.
python -X utf8 tests/real-users.py"""
import json, re, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from harness import Server, sign_up, ADMIN_CODE, add_customer

n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server() as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    errs = []
    st = json.loads(b.new_context().request.get(B + "/api/live/state").text())["state"]
    ok(not st["customers"] and not st["entries"] and not st["merchant"]["name"], "fresh install: no customers, no lines, no shop")

    print("Shop owner (desktop)")
    own = b.new_context(viewport={"width": 1280, "height": 860}); p = own.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
    code = sign_up(p, B, "shop", "6 61 00 00 01", "Hassan Owner")
    ok(bool(code), f"OTP arrived (DRY_RUN shows it on screen): {code}")
    ok(p.get_by_role("heading", name="Open your shop").count() == 1, "new owner is asked to open the shop")
    p.screenshot(path="tests/shots/real/owner-open-shop-desktop.png")
    p.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Al Baraka")
    p.get_by_placeholder(re.compile("Bab Ftouh")).fill("Fès")
    p.get_by_role("button", name="Open my shop").click(); p.wait_for_timeout(3500)
    ok("/m" in p.url, "owner lands in the shop app")
    p.screenshot(path="tests/shots/real/owner-shop-desktop.png")
    me = json.loads(own.request.get(B + "/api/auth/me").text())
    ok(me["shop"] and me["storeOpen"] and not me["customerId"], "owner session: shop role, no karné of their own")

    print("Customer (phone width)")
    cu = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); q = cu.new_page(); q.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(q, B, "customer", "6 61 00 00 02", "Salma Real")
    add_customer(p, B, "0661000002")  # shops add registered customers by phone or email
    ok("/c" in q.url, "customer lands in the customer app")
    q.screenshot(path="tests/shots/real/customer-mobile.png")
    st = json.loads(cu.request.get(B + "/api/live/state").text())["state"]
    ok([c["name"] for c in st["customers"]] == ["Salma Real"] and st["merchant"]["name"] == "Hanout Al Baraka", "the only customer is the real sign-up, shop named by its owner")
    r = cu.request.post(B + "/api/live/action", data={"action": {"type": "openShop", "name": "Stolen", "city": "", "owner": "x", "ownerUid": "u-hack"}})
    st2 = json.loads(cu.request.get(B + "/api/live/state").text())["state"]
    ok(r.status in (403, 422) and st2["merchant"]["name"] == "Hanout Al Baraka", f"a customer account can't open or take over a shop ({r.status}: {json.loads(r.text()).get('error')})")
    r = cu.request.post(B + "/api/live/action", data={"action": {"type": "saveItem", "id": "i-x", "name": "Hack", "price": 1, "description": "", "stock": None, "status": "published"}})
    ok(r.status == 403, "a customer can't publish items")

    print("Second owner attempt (phone width)")
    o2 = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); w = o2.new_page()
    sign_up(w, B, "shop", "6 61 00 00 03", "Someone Else")
    # several shops: a second shop account opens its own shop (it never takes over the first one)
    ok(w.get_by_role("button", name="Open my shop").count() >= 1, "a second shop account is asked to open its own shop")
    st3 = json.loads(cu.request.get(B + "/api/live/state").text())["state"]
    ok(st3["merchant"]["name"] == "Hanout Al Baraka", "the first shop still belongs to its owner")
    w.screenshot(path="tests/shots/real/second-owner-mobile.png")

    print("Admin + removed routes")
    ad = b.new_context(); a = ad.new_page()
    a.goto(B + "/login?role=admin&lang=en"); a.wait_for_timeout(2000)
    a.get_by_placeholder("Admin code").fill("wrong-code"); a.get_by_role("button", name="Sign in").click(); a.wait_for_timeout(1200)
    ok(a.get_by_role("alert").count() >= 1, "wrong admin code refused")
    a.get_by_placeholder("Admin code").fill(ADMIN_CODE); a.get_by_role("button", name="Sign in").click(); a.wait_for_timeout(3000)
    ok("/admin" in a.url, "admin console opens with the code from .env")
    for path in ["/api/auth/demo", "/api/auth/demo-wall"]:
        ok(ad.request.post(B + path, data={}).status == 404, f"{path} is gone")
    ok(ad.request.get(B + "/demo").status == 404, "/demo page is gone")
    ok(ad.request.post(B + "/api/live/action", data={"action": {"type": "reset"}}).status == 400, "the 'reset to demo data' action is gone")

    print("Real verification")
    with Server(port=3213, env={"DAFTER_ALLOW_SCREEN_CODES": "0"}) as strict:
        sc = b.new_context(); x = sc.new_page()
        try:
            sign_up(x, strict.base, "customer", "6 61 00 00 04", "No Proof")
            created = True
        except Exception:
            created = False
        users = json.loads(sc.request.get(strict.base + "/api/live/state").text())["state"]["customers"]
        ok(not users and x.get_by_text(re.compile("SMS codes aren't available yet|couldn't deliver a real code|couldn't send")).count() >= 1 and not re.search(r"code is \d{6}", x.content()),
           "without a real SMS/email provider: no code on screen, no account created")
        x.screenshot(path="tests/shots/real/strict-no-signup.png")

    print(f"\nRESULT: {n} checks passed | page errors: {errs[:3]}")
    b.close()
