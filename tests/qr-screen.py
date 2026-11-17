"""Item 6: the QR screens show only the QR and its essential label/actions (no instructions, no local address).
python -X utf8 tests/qr-screen.py"""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from harness import Server, sign_up

n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server() as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    own = b.new_context(viewport={"width": 1280, "height": 860}); p = own.new_page()
    sign_up(p, B, "shop", "6 61 00 00 41", "Hassan Owner")
    p.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Al Baraka"); p.get_by_role("button", name="Open my shop").click(); p.wait_for_timeout(3000)
    state = own.storage_state()
    for w, h, tag in [(1280, 860, "desktop"), (390, 844, "mobile")]:
        ctx = b.new_context(viewport={"width": w, "height": h}, storage_state=state, **({"is_mobile": True, "has_touch": True} if w < 500 else {}))
        q = ctx.new_page(); q.goto(B + "/m?lang=en"); q.wait_for_timeout(2500)
        q.get_by_role("button", name=re.compile("^Collect")).first.click(); q.wait_for_timeout(1500)
        sec = q.locator("section", has_text="Scan to pay").first
        txt = sec.inner_text()
        ok("Point any phone" not in txt and not re.search(r"https?://|\d+\.\d+\.\d+\.\d+|localhost", txt) and "same Wi-Fi" not in txt, f"[{tag}] Collect QR: no instructions, no address")
        ok(sec.locator("svg, canvas, img").count() >= 1 and "scan to pay" in txt.lower() and "Hanout Al Baraka" in txt, f"[{tag}] QR, its label and the shop name remain")
        sec.scroll_into_view_if_needed(); sec.screenshot(path=f"tests/shots/real/qr-collect-{tag}.png")
        ctx.close()
    print(f"\nRESULT: {n} checks passed")
    b.close()
