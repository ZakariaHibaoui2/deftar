"""Shop: Instant QR card → pick milk + bread → generate the one-time QR. python -X utf8 tests/instant-qr-flow.py"""
import os
from playwright.sync_api import sync_playwright
BASE = os.environ.get("BASE", "http://localhost:3211")
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    ctx.request.post(BASE + "/api/auth/demo-wall", data={})
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "/m?lang=ar"); p.wait_for_timeout(2500)
    p.get_by_role("button", name="QR فوري").first.click(); p.wait_for_timeout(900)
    p.screenshot(path="tests/shots/look/qr-1-basket.png")
    for name in ("حليب", "خبز"):
        p.locator("[role=dialog] button[aria-label*='%s']" % name).first.click()
    p.wait_for_timeout(400)
    p.get_by_role("button", name="صاوب كود الخلاص").click()
    p.wait_for_timeout(2500)
    p.screenshot(path="tests/shots/look/qr-2-code.png")
    has_qr = p.locator("[role=dialog] svg, [role=dialog] canvas, [role=dialog] img").count()
    print("dialog media elements:", has_qr, "errors:", errs)
    b.close()
