"""Clicks through every tab / main sheet in Arabic and lists leftover English. python -X utf8 tests/ar-audit-deep.py"""
import os, re, importlib.util
spec = importlib.util.spec_from_file_location("a", os.path.join(os.path.dirname(__file__), "ar-audit.py"))
src = open(spec.origin, encoding="utf8").read()
JS = src.split('JS = r"""')[1].split('"""')[0]
ALLOW = re.compile(re.search(r'ALLOW = re\.compile\(r"(.*)"\)', src).group(1))
from playwright.sync_api import sync_playwright
BASE = os.environ.get("BASE", "http://localhost:3211")
seen = {}
def scan(p, where):
    for i in p.evaluate(JS):
        if i["kind"] == "aria-label" and "Langue" in i["text"]: continue
        if i["kind"] == "title" and i["text"] in ("Français", "English"): continue
        if all(ALLOW.match(w) for w in re.findall(r"[A-Za-z][\w'’.-]*", i["text"])): continue
        seen.setdefault(i["text"][:120], where)
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True)
    for w, h in ((1440, 950), (390, 844)):
        ctx = b.new_context(viewport={"width": w, "height": h})
        ctx.request.post(BASE + "/api/auth/demo-wall", data={})
        p = ctx.new_page()
        for route in ("m", "c", "admin"):
            p.goto(f"{BASE}/{route}?lang=ar"); p.wait_for_timeout(2200); scan(p, route)
            navs = p.locator("nav button, nav a[role=tab], [role=tablist] button")
            for k in range(min(navs.count(), 8)):
                try:
                    navs.nth(k).click(timeout=2000); p.wait_for_timeout(900); scan(p, f"{route}#tab{k}")
                except Exception: pass
        # shop sheets
        p.goto(f"{BASE}/m?lang=ar"); p.wait_for_timeout(2000)
        for label in ("زيد فالكارني", "QR فوري"):
            try:
                p.get_by_role("button", name=label).first.click(timeout=3000); p.wait_for_timeout(900); scan(p, f"m:{label}")
                p.keyboard.press("Escape"); p.wait_for_timeout(500)
            except Exception as e: print("skip", label, str(e)[:80])
        ctx.close()
    b.close()
for t, where in seen.items(): print(f"[{where}] {t}")
print(len(seen), "with English")
