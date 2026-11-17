"""Screenshots for a quick visual review: python -X utf8 tests/look.py <name> <route> [width] [height] [lang]"""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:3401")
name, route = sys.argv[1], sys.argv[2]
w = int(sys.argv[3]) if len(sys.argv) > 3 else 1440
h = int(sys.argv[4]) if len(sys.argv) > 4 else 900
lang = sys.argv[5] if len(sys.argv) > 5 else "ar"
out = Path(__file__).parent / "shots" / "look"
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
    ctx.request.post(BASE + "/api/auth/demo-wall", data={})
    p = ctx.new_page()
    p.goto(f"{BASE}/{route}{'&' if '?' in route else '?'}lang={lang}", wait_until="domcontentloaded")
    p.wait_for_timeout(3500)
    p.screenshot(path=str(out / f"{name}.png"), full_page=True)
    b.close()
print(out / f"{name}.png")
