"""Two people, one phone: the shop owner and a friend (customer) each set up their own fingerprint (passkey).
The sign-in screen then shows one 'Continue as …' button per account, and each opens the right account."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), "shots", "multi")
os.makedirs(OUT, exist_ok=True)
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

def log_out(p):
    p.get_by_role("button", name="Log out").first.click(); p.wait_for_timeout(500)
    p.get_by_role("alertdialog").get_by_role("button", name="Yes, log out").click(); p.wait_for_timeout(2500)

with Server(port=3232) as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    errs = []
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    p = ctx.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
    cdp = ctx.new_cdp_session(p)
    cdp.send("WebAuthn.enable")
    auth = cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {"protocol": "ctap2", "transport": "internal", "hasResidentKey": True, "hasUserVerification": True, "isUserVerified": True, "automaticPresenceSimulation": True}})
    creds = lambda: cdp.send("WebAuthn.getCredentials", {"authenticatorId": auth["authenticatorId"]})["credentials"]

    # 1. the owner opens their shop and turns the fingerprint on
    sign_up(p, B, "shop", "6 61 00 00 51", "Zakaria Owner", fingerprint_offer=True)
    p.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Zakaria"); p.get_by_role("button", name="Open my shop").click(); p.wait_for_timeout(2500)
    ok(p.get_by_text("Sign in with your fingerprint next time?").count() == 1, "owner is offered fingerprint sign-in")
    p.get_by_role("button", name="Use my fingerprint").click(); p.wait_for_timeout(3000)
    ok("/m" in p.url and len(creds()) == 1, "owner's passkey saved, shop app opens")
    log_out(p)

    # 2. the friend signs up on the same phone: asked for THEIR fingerprint (a second, separate passkey)
    sign_up(p, B, "customer", "6 61 00 00 52", "Friend Customer", fingerprint_offer=True)
    p.wait_for_timeout(1500)
    ok(p.get_by_text("Sign in with your fingerprint next time?").count() == 1, "the friend is asked for their own fingerprint")
    p.get_by_role("button", name="Use my fingerprint").click(); p.wait_for_timeout(3000)
    ok("/c" in p.url and len(creds()) == 2, "a second passkey on the phone, one per account")
    log_out(p)

    # 3. one button per account
    p.goto(B + "/login?lang=en"); p.wait_for_timeout(2500)
    owner_btn = p.get_by_role("button", name=re.compile("Continue as Zakaria"))
    friend_btn = p.get_by_role("button", name=re.compile("Continue as Friend"))
    ok(owner_btn.count() == 1 and friend_btn.count() == 1, "sign-in shows 'Continue as Zakaria' and 'Continue as Friend'")
    p.screenshot(path=os.path.join(OUT, "15-two-fingerprints.png"))

    friend_btn.click(); p.wait_for_timeout(3500)
    me = json.loads(ctx.request.get(B + "/api/auth/me").text())
    ok("/c" in p.url and me.get("customerId") and me["user"]["name"] == "Friend Customer", "the friend's button opens the friend's customer app")
    log_out(p)
    p.goto(B + "/login?lang=en"); p.wait_for_timeout(2500)
    p.get_by_role("button", name=re.compile("Continue as Zakaria")).click(); p.wait_for_timeout(3500)
    me = json.loads(ctx.request.get(B + "/api/auth/me").text())
    ok("/m" in p.url and me["user"]["name"] == "Zakaria Owner", "the owner's button opens the owner's shop app")

    ok(not errs, f"no page errors {errs[:2]}")
    b.close()
print(f"RESULT: {n} checks passed")
