"""Checks the 'Who is buying?' customer list scrolls by mouse wheel and by touch.
python -X utf8 tests/picker-scroll.py   (dev server, BASE env or :3401)"""
import os
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:3401")
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True)
    for label, opts in (("desktop", {"viewport": {"width": 1440, "height": 900}}),
                        ("phone", {"viewport": {"width": 390, "height": 844}, "has_touch": True, "is_mobile": True})):
        ctx = b.new_context(**opts)
        ctx.request.post(BASE + "/api/auth/demo-wall", data={})
        p = ctx.new_page()
        p.goto(BASE + "/m?lang=en", wait_until="domcontentloaded")
        p.wait_for_timeout(2500)
        p.get_by_role("button", name="Add to the karné").first.click()
        picker = p.locator(".customer-picker")
        picker.wait_for()
        p.wait_for_timeout(800)
        m = picker.evaluate("e => ({n: e.querySelectorAll('button').length, sh: e.scrollHeight, ch: e.clientHeight, top: e.scrollTop})")
        box = picker.bounding_box()
        cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        if label == "desktop":
            p.mouse.move(cx, cy)
            p.mouse.wheel(0, 400)
        else:
            cdp = ctx.new_cdp_session(p)
            # real touch events (synthesizeScrollGesture is ignored by headless Chrome)
            y0 = box["y"] + box["height"] - 20
            cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": cx, "y": y0}]})
            for y in range(int(y0), int(box["y"] + 20), -15):
                cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": cx, "y": y}]})
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        p.wait_for_timeout(700)
        after = picker.evaluate("e => e.scrollTop")
        sheet = p.locator("[data-vaul-drawer]").first.evaluate("e => e.getBoundingClientRect().top")
        print(f"{label}: {m['n']} buttons, scrollHeight {m['sh']} clientHeight {m['ch']}, scrollTop {m['top']} -> {after}, sheet top {sheet:.0f}")
        p.screenshot(path=f"tests/shots/look/picker-{label}.png")
        ctx.close()
    b.close()
