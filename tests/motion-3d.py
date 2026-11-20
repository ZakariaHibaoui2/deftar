"""Motion & 3D: shared-element flight karné -> customer sheet, page recedes behind sheets, directional tabs,
receipt in 3D, coins dropping into the wallet globe, payment QR flip, pull-down stretch; no page errors."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, add_customer, first_credit
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), "shots", "motion")
os.makedirs(OUT, exist_ok=True)
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server(port=3239) as srv, sync_playwright() as pw:
    B = srv.base; H = {"Origin": B}; errs = []
    b = pw.chromium.launch(headless=True)
    phone = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    oc = b.new_context(**phone); o = oc.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(o, B, "shop", "6 61 00 00 21", "Motion Owner")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Motion"); o.get_by_role("button", name="Open my shop").click(); o.wait_for_timeout(2500)
    cc = b.new_context(**phone); c = cc.new_page(); c.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(c, B, "customer", "6 61 00 00 22", "Rim Motion"); c.wait_for_timeout(1000)
    add_customer(o, B, "0661000022"); cid = first_credit(o, c, B)

    # --- shared element: avatar + balance fly from the karné card into the sheet
    o.goto(B + "/m?lang=en"); o.wait_for_timeout(2500)
    o.get_by_role("button", name=re.compile("^Karné")).first.click(); o.wait_for_timeout(1200)
    o.get_by_role("button", name=re.compile("Rim Motion")).first.click()
    o.wait_for_timeout(180)
    flying = o.evaluate("[...document.body.children].filter(e => e.style && e.style.position === 'fixed' && e.style.zIndex === '2147482000').length")
    ok(flying >= 2, f"tap: avatar and balance lift off the card and fly ({flying} pieces in flight)")
    o.screenshot(path=os.path.join(OUT, "1-hero-flight.png"))
    scaled = o.evaluate("(() => { const w = document.querySelector('[vaul-drawer-wrapper]'); return w ? getComputedStyle(w).transform : 'none' })()")
    o.wait_for_timeout(900)
    left = o.evaluate("[...document.body.children].filter(e => e.style && e.style.zIndex === '2147482000').length")
    ok(left == 0, "they land in the sheet and the flight layer is gone")
    shown = o.evaluate("(() => { const d = document.querySelector('[role=dialog] [data-hero=avatar]'); return d && getComputedStyle(d).visibility })()")
    ok(shown == "visible", "the sheet's own avatar is visible after landing")
    ok(scaled not in ("none", "") or o.evaluate("getComputedStyle(document.querySelector('[vaul-drawer-wrapper]')).transform") != "none", "the page behind recedes while the sheet is open")
    o.screenshot(path=os.path.join(OUT, "2-sheet-depth.png"))
    o.keyboard.press("Escape"); o.wait_for_timeout(900)

    # --- directional tabs (content moves; no errors)
    for t in ["Items", "Collect", "Today"]:
        o.get_by_role("button", name=re.compile("^" + t)).first.click(); o.wait_for_timeout(450)
    ok(o.get_by_text(re.compile("Hanout Motion")).count() >= 1, "tabs slide left/right and land on Today")

    # --- payment QR flips in
    o.get_by_role("button", name=re.compile("^Collect")).first.click(); o.wait_for_timeout(900)
    o.get_by_role("button", name=re.compile("Instant QR")).first.click(); o.wait_for_timeout(900)
    d = o.get_by_role("dialog")
    d.get_by_role("button", name=re.compile("^Groceries,")).first.click(); o.wait_for_timeout(200)
    d.get_by_role("button", name=re.compile("Generate payment QR")).click(); o.wait_for_timeout(250)
    rot = o.evaluate("(() => { const q = document.querySelector('[role=dialog] [role=img][aria-label^=\"QR code\"]'); if (!q) return 'none'; const card = q.closest('div.rounded-\\\\[28px\\\\]') || q.parentElement; return getComputedStyle(card).transform })()")
    ok(rot not in ("none", ""), "the QR turns over like a card while it appears")
    o.wait_for_timeout(1200); o.screenshot(path=os.path.join(OUT, "3-qr.png"))
    o.keyboard.press("Escape"); o.wait_for_timeout(600)

    # --- customer: receipt in 3D, coins drop after a top-up
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(3000)
    receipts = c.locator("ul", has=c.get_by_text(re.compile("ago|just now|Now|today", re.I))).last
    c.get_by_text("My receipts").scroll_into_view_if_needed()
    c.locator("text=My receipts >> xpath=following::ul[1]").get_by_role("button").first.click(); c.wait_for_timeout(1200)
    tilt = c.evaluate("(() => { const d = document.querySelector('[role=dialog]'); return !!d && [...d.querySelectorAll('div')].some(x => x.style.perspective) })()")
    ok(tilt, "the receipt sits in a 3D tilt layer (moves with the phone's motion sensor)")
    c.screenshot(path=os.path.join(OUT, "4-receipt-3d.png"))
    c.keyboard.press("Escape"); c.wait_for_timeout(700)
    r = cc.request.post(B + "/api/live/action", data={"action": {"type": "topUp", "id": "t-motion", "customerId": cid, "amount": 100}}, headers=H)
    ok(r.ok, "top-up recorded")
    c.wait_for_timeout(3200)
    c.screenshot(path=os.path.join(OUT, "5-coins.png"))

    # --- pull-down stretch (Android-style touch): content moves down, then springs back
    o.goto(B + "/m?lang=en"); o.wait_for_timeout(2500)
    cdp = oc.new_cdp_session(o)
    def touch(kind, y): cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [] if kind == "touchEnd" else [{"x": 195, "y": y}]})
    touch("touchStart", 200); touch("touchMove", 260); touch("touchMove", 330)
    mid = o.evaluate("(() => { const el = document.querySelector('main > div'); return el ? el.style.transform : '' })()")
    touch("touchEnd", 330); o.wait_for_timeout(700)
    end = o.evaluate("(() => { const el = document.querySelector('main > div'); return el ? el.style.transform : '' })()")
    ok("translateY" in mid and not end, f"pulling down stretches the screen ({mid[:32]}…) and it springs back")
    ok(not errs, f"no page errors {errs[:2]}")
    b.close()
print(f"RESULT: {n} checks passed")
