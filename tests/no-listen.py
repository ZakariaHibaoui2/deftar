"""Item 3: the Listen / voice feature is gone; picking items still records a line. Isolated server, desktop + phone.
python -X utf8 tests/no-listen.py"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from harness import Server, sign_up, add_customer, publish

n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server() as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    errs = []
    cu = b.new_context(); q = cu.new_page(); sign_up(q, B, "customer", "6 61 00 00 21", "Salma Real")
    for w, h, tag in [(1280, 860, "desktop"), (390, 844, "mobile")]:
        own = b.new_context(viewport={"width": w, "height": h}, **({"is_mobile": True, "has_touch": True} if w < 500 else {}))
        p = own.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
        sign_up(p, B, "shop", "6 61 00 00 22", "Hassan Owner") if tag == "desktop" else None
        if tag == "desktop":
            p.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Al Baraka"); p.get_by_role("button", name="Open my shop").click(); p.wait_for_timeout(3000)
            publish(p, B, [("Bread", 1.5), ("Milk 1L", 7), ("Milk", 7), ("Olive oil 1L", 72.5), ("Tea 200g", 15)])
            add_customer(p, B, "0661000021"); p.reload(); p.wait_for_timeout(2500)
            owner_state = own.storage_state()
        else:
            own.close(); own = b.new_context(viewport={"width": w, "height": h}, is_mobile=True, has_touch=True, storage_state=owner_state)
            p = own.new_page(); p.on("pageerror", lambda e: errs.append(str(e))); p.goto(B + "/m?lang=en"); p.wait_for_timeout(3000)
        html = p.content()
        ok(not re.search(r"Listen|Écouter|Speak|Microphone", html), f"[{tag}] shop app has no Listen/voice control")
        p.get_by_role("button", name=re.compile("^Karné")).first.click(); p.wait_for_timeout(900)
        p.get_by_role("button", name=re.compile("^(Add credit|Add to the karné)$")).locator("visible=true").first.click(); p.wait_for_timeout(1200)
        sheet = p.get_by_role("dialog")
        ok(sheet.get_by_role("button", name=re.compile("^Speak$")).count() == 0 and sheet.get_by_text("Pick items").count() == 0, f"[{tag}] add-credit sheet: no voice mode switch")
        sheet.get_by_role("button", name=re.compile("Salma")).first.click()
        sheet.get_by_role("button", name=re.compile(r"^Milk 1L")).first.click(); sheet.get_by_role("button", name=re.compile(r"^Bread")).first.click()
        p.screenshot(path=f"tests/shots/real/add-credit-{tag}.png")
        sheet.get_by_role("button", name=re.compile(r"^Send .* to sign")).last.click(); p.wait_for_timeout(1500)
        st = json.loads(own.request.get(B + "/api/live/state").text())["state"]
        mine = [e for e in st["entries"] if e["kind"] == "credit"]
        ok(mine and mine[0]["source"] == "manual" and [l["name"] for l in mine[0]["lines"]] == ["Milk 1L", "Bread"], f"[{tag}] picked items recorded as a line ({mine[0]['amount'] if mine else '-'} DH)")
        p.keyboard.press("Escape"); p.wait_for_timeout(500)
        p.get_by_role("button", name=re.compile("Karné")).first.click(); p.wait_for_timeout(900)
        p.get_by_text("Salma Real").first.click(); p.wait_for_timeout(1200)
        d = p.get_by_role("dialog")
        ok(d.get_by_role("button", name=re.compile("Listen|Écouter|Stop")).count() == 0, f"[{tag}] customer sheet: no Listen button")
        p.screenshot(path=f"tests/shots/real/customer-sheet-{tag}.png")
        p.keyboard.press("Escape")
    for path in ["/api/voice", "/api/speech"]:
        ok(cu.request.get(B + path).status == 404, f"{path} does not exist")
    print(f"\nRESULT: {n} checks passed | page errors: {errs[:3]}")
    b.close()
