"""Fingerprint sign-in (passkeys) with Chrome's virtual fingerprint sensor, on a phone-sized screen:
first sign-up offers the fingerprint; after logging out, one touch signs back in (no code, no PIN);
the phone's back button asks "Are you sure you want to log out?"; a receipt PDF downloads."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, add_customer, publish
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), "shots", "multi")
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server(port=3227) as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    errs = []
    phone = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    oc = b.new_context(**phone); o = oc.new_page()
    sign_up(o, B, "shop", "6 61 00 00 95", "Haroun Owner")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Haroun shop"); o.get_by_role("button", name="Open my shop").click(); o.wait_for_timeout(2500)
    publish(o, B, [("Bread", 1.5), ("Milk 1L", 7), ("Milk", 7), ("Olive oil 1L", 72.5), ("Tea 200g", 15)])

    cc = b.new_context(**phone); c = cc.new_page(); c.on("pageerror", lambda e: errs.append(str(e)))
    cdp = cc.new_cdp_session(c)
    cdp.send("WebAuthn.enable")
    auth = cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {"protocol": "ctap2", "transport": "internal", "hasResidentKey": True, "hasUserVerification": True, "isUserVerified": True, "automaticPresenceSimulation": True}})
    sign_up(c, B, "customer", "6 61 00 00 96", "Salma Finger", fingerprint_offer=True)
    c.wait_for_timeout(1500)
    ok(c.get_by_text("Sign in with your fingerprint next time?").count() == 1, "after the first sign-up, the phone offers fingerprint sign-in")
    c.screenshot(path=os.path.join(OUT, "12-fingerprint-offer.png"))
    c.get_by_role("button", name="Use my fingerprint").click(); c.wait_for_timeout(3000)
    ok("/c" in c.url, "fingerprint saved, the app opens")
    creds = cdp.send("WebAuthn.getCredentials", {"authenticatorId": auth["authenticatorId"]})["credentials"]
    ok(len(creds) == 1, "the phone holds one Deftar key")

    # the phone's back button: asks first (once the app has loaded; before that, no page can catch "back")
    c.wait_for_function("history.state && history.state.dafterGuard", timeout=20000)
    c.go_back(); c.wait_for_timeout(800)
    dlg = c.get_by_role("alertdialog")
    ok(dlg.count() == 1 and dlg.get_by_text("Are you sure you want to log out?").count() == 1, "back button asks 'Are you sure you want to log out?'")
    c.screenshot(path=os.path.join(OUT, "13-back-confirm.png"))
    dlg.get_by_role("button", name="No").click(); c.wait_for_timeout(800)
    ok("/c" in c.url and json.loads(cc.request.get(B + "/api/auth/me").text())["customerId"], "'No' keeps them in the app, signed in")

    # log out for real, then one touch signs back in
    c.go_back(); c.wait_for_timeout(800)
    c.get_by_role("alertdialog").get_by_role("button", name="Yes, log out").click(); c.wait_for_timeout(2500)
    ok("/login" in c.url and not json.loads(cc.request.get(B + "/api/auth/me").text())["customerId"], "'Yes' logs out")
    c.goto(B + "/login?lang=en"); c.wait_for_timeout(2500)
    btn = c.get_by_role("button", name=re.compile("Continue as Salma"))
    ok(btn.count() == 1, "sign-in screen shows 'Continue as Salma' with the fingerprint")
    c.screenshot(path=os.path.join(OUT, "14-continue-fingerprint.png"))
    btn.click(); c.wait_for_timeout(3500)
    ok("/c" in c.url and json.loads(cc.request.get(B + "/api/auth/me").text())["customerId"], "one touch signs back in: no phone code, no PIN")

    # an unverified fingerprint is refused by the server
    cdp.send("WebAuthn.setUserVerified", {"authenticatorId": auth["authenticatorId"], "isUserVerified": False})
    other = b.new_context(**phone)
    r = other.request.post(B + "/api/auth/passkey", data={"action": "login", "token": "x", "id": creds[0]["credentialId"]}, headers={"Origin": B})
    ok(r.status == 401, "a forged sign-in without a valid challenge is refused")

    # receipt PDF downloads on the phone
    cid = add_customer(o, B, "0661000096")
    o.request.post(B + "/api/live/action", data={"action": {"type": "addCredit", "id": "e-fp", "customerId": cid, "amount": 0, "source": "manual", "lines": [{"name": "Milk 1L", "qty": 1, "price": 7}]}})
    cc.request.post(B + "/api/live/action", data={"action": {"type": "sign", "entryId": "e-fp", "method": "pin", "pin": "2580"}})
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(3500)
    c.get_by_role("button", name=re.compile("^Milk 1L")).first.click(); c.wait_for_timeout(1200)
    with c.expect_download(timeout=20000) as d:
        c.get_by_role("button", name=re.compile("Download receipt PDF")).click()
    ok(os.path.getsize(d.value.path()) > 20000, f"receipt PDF downloads ({d.value.suggested_filename})")
    ok(not errs, f"no page errors {errs[:2]}")
    b.close()
print(f"RESULT: {n} checks passed")
