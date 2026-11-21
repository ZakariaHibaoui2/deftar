"""New customer signs up by email or phone and must land in the customer app (not a spinner).
python -X utf8 tests/signup-flow.py [email|phone]   (BASE env, default :3211)"""
import os, re, sys, time
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:3211")
how = sys.argv[1] if len(sys.argv) > 1 else "email"
stamp = str(int(time.time()))[-6:]
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 1280, "height": 900})
    p = ctx.new_page(); errs, reqs = [], []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.on("console", lambda m: errs.append(m.text[:160]) if m.type == "error" else None)
    p.on("framenavigated", lambda f: reqs.append(f.url) if f == p.main_frame else None)
    p.goto(BASE + "/login?lang=en"); p.wait_for_timeout(2500)
    p.get_by_role("button", name=re.compile("I'm a customer")).click(); p.wait_for_timeout(600); p.get_by_role("button", name=re.compile("Personal Account")).click(); p.wait_for_timeout(400)
    if how == "email":
        p.get_by_role("button", name=re.compile("^Email")).click()
        p.get_by_placeholder(re.compile("example|email", re.I)).first.fill(f"test{stamp}@example.com")
    else:
        p.locator("input[type=tel], input[inputmode=tel]").first.fill(f"06{stamp}12"[:10])
    p.get_by_role("button", name=re.compile("Send me a code")).click(); p.wait_for_timeout(1500)
    body = p.locator("body").inner_text()
    code = re.search(r"\b(\d{6})\b", body)
    print("code on screen:", bool(code))
    p.keyboard.type(code.group(1)); p.wait_for_timeout(2000)
    p.get_by_placeholder(re.compile("name", re.I)).first.fill("Salma Test")
    for d in "4321": p.get_by_role("button", name=d, exact=True).first.click()
    p.get_by_role("button", name=re.compile("Create my account")).click()
    p.wait_for_timeout(9000)
    spinner = p.locator("[role=status]").count()
    print("url now:", p.url, "| navigations:", len(reqs), "| last urls:", reqs[-6:])
    print("customer app visible:", p.get_by_text(re.compile("Salma|My receipts|My wallet")).count() > 0, "| spinners:", spinner)
    print("errors:", errs[:6])
    p.screenshot(path="tests/shots/look/signup.png")
    b.close()
