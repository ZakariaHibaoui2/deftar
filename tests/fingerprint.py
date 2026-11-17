"""Fingerprint co-signing (WebAuthn platform authenticator) with Chrome's virtual authenticator.
python -X utf8 tests/fingerprint.py   (BASE env, default http://localhost:3211)"""
import os, re
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:3211")
LAN = os.environ.get("LAN", "http://10.126.156.67:3211")
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True)
    admin = b.new_context(); admin.request.post(BASE + "/api/auth/demo-wall", data={})
    act = lambda ctx, a: ctx.request.post(BASE + "/api/live/action", data={"action": a}).json()
    act(admin, {"type": "reset"})
    for k in (1, 2):  # first signature registers the fingerprint, the second one verifies it
        r = act(admin, {"type": "addCredit", "id": f"e-fp{k}", "customerId": "c-fatima", "amount": 0, "source": "manual", "lines": [{"name": "Bread", "qty": k, "price": 1.5}]})
        assert r.get("ok"), r

    ctx = b.new_context(viewport={"width": 390, "height": 844})
    ctx.request.post(BASE + "/api/auth/demo", data={"role": "customer", "customerId": "c-fatima", "pin": "1234"})
    p = ctx.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
    cdp = ctx.new_cdp_session(p)
    cdp.send("WebAuthn.enable")
    auth = cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {"protocol": "ctap2", "transport": "internal", "hasResidentKey": True, "hasUserVerification": True, "isUserVerified": True, "automaticPresenceSimulation": True}})["authenticatorId"]
    p.goto(BASE + "/c?lang=en"); p.wait_for_timeout(3000)
    print("secure context on localhost:", p.evaluate("isSecureContext"), "| platform authenticator:", p.evaluate("PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()"))
    for k in (1, 2):
        p.get_by_role("button", name=re.compile("Check & sign|Review")).first.click(); p.wait_for_timeout(1200)
        fp = p.get_by_role("button", name=re.compile("^Fingerprint$"))
        if fp.count(): fp.first.click(); p.wait_for_timeout(400)
        p.get_by_role("button", name=re.compile("Sign with fingerprint")).click(); p.wait_for_timeout(3500)
        if k == 1: p.screenshot(path="tests/shots/look/fingerprint-signed.png")
        p.keyboard.press("Escape"); p.wait_for_timeout(800)
    creds = cdp.send("WebAuthn.getCredentials", {"authenticatorId": auth})["credentials"]
    st = admin.request.get(BASE + "/api/live/state").json() if False else act(admin, {"type": "sync"})["state"]
    signed = {e["id"]: (e["status"], e.get("signedWith")) for e in st["entries"] if e["id"] in ("e-fp1", "e-fp2")}
    print("passkeys stored on the device:", len(creds), "| sign count:", [c.get("signCount") for c in creds])
    print("entries:", signed)
    ok = all(v == ("signed", "fingerprint") for v in signed.values()) and len(creds) == 1
    print("RESULT:", "PASS fingerprint registered once, then used to sign both lines" if ok else "FAIL", "| page errors:", errs[:2])

    # over the Wi-Fi address (plain http) the browser disables WebAuthn
    lan = b.new_context(); lp = lan.new_page()
    try:
        lp.goto(LAN + "/login", timeout=15000)
        print("secure context on the Wi-Fi address:", lp.evaluate("isSecureContext"))
    except Exception as e:
        print("Wi-Fi address check skipped:", str(e)[:80])
    act(admin, {"type": "reset"})
    b.close()
