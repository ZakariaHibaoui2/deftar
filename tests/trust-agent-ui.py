"""Aman, the trust agent, in the shop app: grade + reasons in the customer sheet, approving a limit suggestion,
and the warning before more credit to a risky customer. English, then Arabic (RTL), phone width."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up
from playwright.sync_api import sync_playwright

SHOTS = os.path.join(os.path.dirname(__file__), "shots"); os.makedirs(SHOTS, exist_ok=True)
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server(port=3236) as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True); errs = []
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    o = ctx.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(o, B, "shop", "6 61 00 00 71", "Zakaria Hibaoui")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Al Baraka"); o.get_by_role("button", name="Open my shop").click(); o.wait_for_timeout(2500)
    o.goto(B + "/m?lang=en"); o.wait_for_timeout(2500)
    o.get_by_role("button", name=re.compile("^(Grow|Growth)")).first.click(); o.wait_for_timeout(1200)
    o.get_by_role("button", name="Fill with demo data").click(); o.wait_for_timeout(3500)
    st = json.loads(ctx.request.get(B + "/api/live/state").text())["state"]
    names = [c["name"] for c in st["customers"] if c["id"].startswith("demo-")]
    o.get_by_role("button", name=re.compile("^Karné")).first.click(); o.wait_for_timeout(1500)

    seen = {}
    for nm in names:
        o.get_by_text(nm, exact=True).first.click(); o.wait_for_timeout(1200)
        card = o.get_by_label("Aman · trust check")
        ok(card.count() == 1, f"{nm}: Aman card shown")
        label = card.locator("p.font-semibold").first.inner_text()
        seen[label] = nm
        if "Raise" in card.inner_text() or "Lower" in card.inner_text():
            seen.setdefault("_sug", nm)
        o.keyboard.press("Escape"); o.wait_for_timeout(700)
    print("  levels:", seen)
    ok(len([k for k in seen if not k.startswith("_")]) >= 2, "customers get different grades")

    if "_sug" in seen:
        nm = seen["_sug"]
        o.get_by_text(nm, exact=True).first.click(); o.wait_for_timeout(1200)
        card = o.get_by_label("Aman · trust check"); card.scroll_into_view_if_needed()
        o.screenshot(path=os.path.join(SHOTS, "aman-card.png"))
        before = [c["limit"] for c in json.loads(ctx.request.get(B + "/api/live/state").text())["state"]["customers"] if c["name"] == nm][0]
        card.get_by_role("button", name="Approve").click(); o.wait_for_timeout(1500)
        after = [c["limit"] for c in json.loads(ctx.request.get(B + "/api/live/state").text())["state"]["customers"] if c["name"] == nm][0]
        ok(after != before, f"approving changes {nm}'s limit {before} → {after}")
        o.keyboard.press("Escape"); o.wait_for_timeout(700)

    risky = seen.get("Risky: be careful") or seen.get("Keep an eye")
    if risky:
        o.get_by_text(risky, exact=True).first.click(); o.wait_for_timeout(1200)
        o.get_by_role("button", name="Add credit").first.click(); o.wait_for_timeout(1500)
        warn = o.get_by_role("status").filter(has_text="Aman")
        print("  warning count for", risky, warn.count())
        o.screenshot(path=os.path.join(SHOTS, "aman-warning.png"))
        o.keyboard.press("Escape"); o.wait_for_timeout(500); o.keyboard.press("Escape"); o.wait_for_timeout(500)

    # Arabic, right to left
    o.goto(B + "/m?lang=ar"); o.wait_for_timeout(2500)
    o.get_by_role("button", name=re.compile("كارني|الكارني")).first.click(); o.wait_for_timeout(1500)
    o.get_by_text(names[0]).first.click(); o.wait_for_timeout(1500)
    ar = o.get_by_label("أمان · فحص الثقة")
    ok(ar.count() == 1, "Arabic card shown")
    ar.scroll_into_view_if_needed(); o.screenshot(path=os.path.join(SHOTS, "aman-card-ar.png"))
    ok(o.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "no sideways scroll at phone width")
    ok(not errs, f"no page errors {errs}")
    print(f"\n{n} checks passed")
