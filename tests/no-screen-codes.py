"""Sign-in codes are never shown on screen: when email can't be sent, the person gets an error, not a code.
Isolated server with email switched off and no dev switch. python -X utf8 tests/no-screen-codes.py"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from playwright.sync_api import sync_playwright
from harness import Server

n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server(port=3216, env={"DAFTER_ALLOW_SCREEN_CODES": "0", "EMAIL_DRY_RUN": "1", "SMTP_USER": "", "SMTP_PASS": ""}) as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    for w, h, tag in [(1280, 860, "desktop"), (390, 844, "phone")]:
        p = b.new_context(viewport={"width": w, "height": h}).new_page()
        p.goto(B + "/login?lang=en"); p.wait_for_timeout(2000)
        p.get_by_role("button", name=re.compile("I'm a customer")).click(); p.wait_for_timeout(600); p.get_by_role("button", name=re.compile("Personal Account")).click(); p.wait_for_timeout(400)
        ok(p.locator("input[inputmode=email]").count() == 1, f"[{tag}] email is the default way to sign in")
        p.locator("input[inputmode=email]").fill("someone@example.test")
        p.get_by_role("button", name=re.compile("Send me a code")).click(); p.wait_for_timeout(1500)
        txt = p.content()
        ok(not re.search(r"code is \d{6}", txt) and "PREVIEW" not in txt.upper().replace("PREVIEWS", ""), f"[{tag}] no code shown on screen")
        ok(p.get_by_text("We couldn't send the email").count() >= 1, f"[{tag}] clear error instead")
        p.screenshot(path=f"tests/shots/real/no-screen-code-{tag}.png")
    r = json.loads(b.new_context().request.post(B + "/api/auth/start", data={"channel": "email", "target": "x@example.test"}).text())
    ok(r.get("ok") is False and "preview" not in r and "code" not in json.dumps(r).lower().replace("codes", ""), f"API never returns the code: {r}")
    print(f"\nRESULT: {n} checks passed")
    b.close()
