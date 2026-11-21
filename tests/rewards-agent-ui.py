"""Flous, the rewards agent, end to end: a customer pays the tab by card/QR, earns Baraka points, and the moment they
reach the agent's goal the points turn into wallet cash on their own. English, then Arabic (RTL), phone width."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, add_customer, publish
from playwright.sync_api import sync_playwright

SHOTS = os.path.join(os.path.dirname(__file__), "shots"); os.makedirs(SHOTS, exist_ok=True)
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server(port=3237) as srv, sync_playwright() as pw:
    B = srv.base; H = {"Origin": B}
    b = pw.chromium.launch(headless=True); errs = []
    phone = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    octx = b.new_context(**phone); o = octx.new_page()
    sign_up(o, B, "shop", "6 61 00 00 72", "Ahmed Berrada")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Si Ahmed"); o.get_by_role("button", name="Open my shop").click(); o.wait_for_timeout(2500)
    cctx = b.new_context(**phone); c = cctx.new_page(); c.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(c, B, "customer", "6 28 00 00 72", "Fatima Zahra")
    cid = add_customer(o, B, "0628000072", limit=1000)
    publish(o, B, [("Weekly basket", 150), ("Butane gas", 170)])
    act = lambda page, a: page.request.post(B + "/api/live/action", data={"action": a}, headers=H).json()
    for eid, item in (("e-rw-1", "Weekly basket"), ("e-rw-2", "Butane gas")):
        r = act(o, {"type": "addCredit", "id": eid, "customerId": cid, "amount": 0, "source": "manual", "lines": [{"name": item, "qty": 1, "price": 0}]}); assert r.get("ok"), r
        r = act(c, {"type": "sign", "entryId": eid, "method": "pin", "pin": "2580"}); assert r.get("ok"), r

    state = lambda: json.loads(c.request.get(B + "/api/live/state").text())["state"]
    me = lambda s: next(x for x in s["customers"] if x["id"] == cid)

    # 1) pay 100 DH by card/QR → 100 points, goal 300, nothing cashed yet
    r = act(c, {"type": "pay", "id": "p-rw-1", "customerId": cid, "amount": 100, "method": "qr"}); ok(r.get("ok"), "customer pays 100 DH by card/QR")
    s = state()
    ok(sum(x["points"] for x in s.get("rewards", []) if x["customerId"] == cid and x["kind"] == "earn") == 100, "100 Baraka points earned")
    ok(me(s)["wallet"] == 0, "nothing cashed before the goal")
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(3000)
    card = c.get_by_label("Flous · rewards agent")
    ok(card.count() == 1, "rewards card on the customer's home")
    txt = card.inner_text(); print("   ", txt.replace("\n", " | ")[:300])
    ok("100" in txt and "300" in txt, "card shows 100 / 300 points")
    ok("200 points to go" in txt, "card shows what's left")
    card.scroll_into_view_if_needed(); c.screenshot(path=os.path.join(SHOTS, "rewards-card.png"))

    # 2) a cash payment earns nothing
    r = act(o, {"type": "pay", "id": "p-rw-cash", "customerId": cid, "amount": 20, "method": "cash"}); ok(r.get("ok"), "shop records 20 DH cash")
    ok(sum(x["points"] for x in state().get("rewards", []) if x["kind"] == "earn") == 100, "cash earns no points")

    # 3) pay the rest (200 DH) by card → 300 points = goal → 3 DH lands in the wallet on its own
    shop_before = None
    r = act(c, {"type": "pay", "id": "p-rw-2", "customerId": cid, "amount": 200, "method": "qr"}); ok(r.get("ok"), "customer pays 200 DH by card/QR")
    c.wait_for_timeout(2500)
    s = state()
    cash = [x for x in s.get("rewards", []) if x["customerId"] == cid and x["kind"] == "cash"]
    ok(len(cash) == 1 and cash[0]["amount"] == 3 and cash[0]["points"] == 300, f"goal reached → 300 points became 3.00 DH ({cash})")
    ok(me(s)["wallet"] == 3, f"wallet is now {me(s)['wallet']} DH")
    txt = card.inner_text()
    ok("added to your wallet" in txt, "card shows the cash added")
    card.scroll_into_view_if_needed(); c.screenshot(path=os.path.join(SHOTS, "rewards-cashed.png"))

    # Arabic, right to left
    c.goto(B + "/c?lang=ar"); c.wait_for_timeout(3000)
    ar = c.get_by_label("فلوس · مساعد المكافآت")
    ok(ar.count() == 1, "Arabic card shown")
    ar.scroll_into_view_if_needed(); c.screenshot(path=os.path.join(SHOTS, "rewards-card-ar.png"))
    ok(c.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "no sideways scroll at phone width")
    c.goto(B + "/c?lang=fr"); c.wait_for_timeout(2500)
    ok(c.get_by_label("Flous · agent de récompenses").count() == 1, "French card shown")
    ok(not errs, f"no page errors {errs}")
    print(f"\n{n} checks passed")
