"""The opening animation plays when the app opens on a phone, whatever page it opens on (sign-in, customer app,
shop app, home), once per launch: moving between pages doesn't replay it, a new launch plays it again."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), "shots", "splash")
os.makedirs(OUT, exist_ok=True)
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

def splash(p): return p.locator(".launch-splash").count() > 0 and p.locator(".launch-splash").first.is_visible()

with Server(port=3234) as srv, sync_playwright() as pw:
    B = srv.base; errs = []
    b = pw.chromium.launch(headless=True)
    for dev_name in ["iPhone 13", "Pixel 7"]:
        for path in ["/login", "/c", "/m", "/"]:
            ctx = b.new_context(**pw.devices[dev_name]); p = ctx.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
            p.goto(B + path, wait_until="commit"); p.wait_for_timeout(450)
            seen = splash(p)
            if path == "/login" and dev_name == "iPhone 13": p.screenshot(path=os.path.join(OUT, "phone-login-splash.png"))
            ok(seen, f"{dev_name}: opening on {path} plays the animation")
            # gone within ~2.5 s (a little more when a signed-out page first redirects to sign-in)
            gone = False
            for _ in range(20):
                p.wait_for_timeout(250)
                if not splash(p): gone = True; break
            ok(gone, f"{dev_name}: {path} animation finishes and gets out of the way")
            ctx.close()
    # once per launch: moving to another page in the same launch doesn't replay it
    ctx = b.new_context(**pw.devices["iPhone 13"]); p = ctx.new_page()
    p.goto(B + "/login?lang=en"); p.wait_for_timeout(2800)
    p.goto(B + "/download"); p.wait_for_timeout(300); p.goto(B + "/login?lang=en", wait_until="commit"); p.wait_for_timeout(450)
    ok(not splash(p), "same launch: going back to sign-in doesn't replay it")
    ctx.close()
    ctx = b.new_context(**pw.devices["iPhone 13"]); p = ctx.new_page()
    p.goto(B + "/login?lang=en", wait_until="commit"); p.wait_for_timeout(450)
    ok(splash(p), "a new launch plays it again")
    p.wait_for_timeout(2600)
    p.get_by_role("button", name=re.compile("I'm a customer")).click(); p.wait_for_timeout(500); p.get_by_role("button", name=re.compile("Personal Account")).click(); p.wait_for_timeout(400)
    ok(p.get_by_text(re.compile("phone|Phone")).count() >= 1, "after the animation, sign-in works normally")
    ok(not errs, f"no page errors {errs[:2]}")
    b.close()
print(f"RESULT: {n} checks passed")
