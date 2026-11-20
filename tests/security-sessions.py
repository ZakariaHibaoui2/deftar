"""Sessions and sensitive actions: device list + sign out other devices, PIN confirmation before money-moving actions
after a code/fingerprint sign-in, 7-day shop sessions, per-account limits on actions that reach other people."""
import json, os, re, sys, time
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, add_customer
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), "shots", "security")
os.makedirs(OUT, exist_ok=True)
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server(port=3237) as srv, sync_playwright() as pw:
    B = srv.base; H = {"Origin": B}; errs = []
    b = pw.chromium.launch(headless=True)
    phone = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    oc = b.new_context(**phone); o = oc.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(o, B, "shop", "6 61 00 00 30", "Sec Owner")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Sec"); o.get_by_role("button", name="Open my shop").click(); o.wait_for_timeout(2500)
    # device 2: signs up, turns fingerprint on, logs out, then comes back with the fingerprint only (no PIN)
    c2x = b.new_context(**phone); c2 = c2x.new_page(); c2.on("pageerror", lambda e: errs.append(str(e)))
    cdp = c2x.new_cdp_session(c2); cdp.send("WebAuthn.enable")
    cdp.send("WebAuthn.addVirtualAuthenticator", {"options": {"protocol": "ctap2", "transport": "internal", "hasResidentKey": True, "hasUserVerification": True, "isUserVerified": True, "automaticPresenceSimulation": True}})
    sign_up(c2, B, "customer", "6 61 00 00 31", "Sara Secure", fingerprint_offer=True); c2.wait_for_timeout(1500)
    c2.get_by_role("button", name="Use my fingerprint").click(); c2.wait_for_timeout(3000)
    add_customer(o, B, "0661000031")

    # 7-day shop session
    ck = next(c for c in oc.cookies() if c["name"] == "dafter_s")
    ok(ck["expires"] - time.time() <= 7 * 86400 + 60, f"shop owner's session lasts 7 days ({(ck['expires'] - time.time()) / 86400:.1f} d)")
    cc = next(c for c in c2x.cookies() if c["name"] == "dafter_s")
    ok(cc["expires"] - time.time() > 50 * 86400, "a customer keeps the long session")
    dv = json.loads(c2x.request.get(B + "/api/auth/devices").text())
    ok(len(dv["devices"]) == 1 and dv["devices"][0]["current"] and dv["devices"][0]["method"] == "signup", "one device listed: this one, account created")

    c2.goto(B + "/c?lang=en"); c2.wait_for_timeout(2500)
    c2.get_by_role("button", name="Log out").first.click(); c2.wait_for_timeout(500)
    c2.get_by_role("alertdialog").get_by_role("button", name="Yes, log out").click(); c2.wait_for_timeout(2500)
    c2.goto(B + "/login?lang=en"); c2.wait_for_timeout(2500)
    c2.get_by_role("button", name=re.compile("Continue as Sara")).click(); c2.wait_for_timeout(3500)
    ok("/c" in c2.url, "back in with the fingerprint only")

    # device 1: signs in with the PIN
    c1x = b.new_context(**phone); c1 = c1x.new_page(); c1.on("pageerror", lambda e: errs.append(str(e)))
    c1x.add_init_script("try { sessionStorage.setItem('dafter-launched', '1') } catch (e) {}")
    r = c1x.request.post(B + "/api/auth/pin", data={"target": "+212661000031", "pin": "2580"}, headers=H)
    ok(r.ok, "another device signs in with the PIN")
    dv = json.loads(c1x.request.get(B + "/api/auth/devices").text())
    ok(len(dv["devices"]) == 2 and any(d["method"] == "passkey" for d in dv["devices"]), "the account lists both devices (one 'with fingerprint')")

    # money-moving after a fingerprint sign-in needs the PIN
    cid = json.loads(c2x.request.get(B + "/api/auth/me").text())["customerId"]
    r = c2x.request.post(B + "/api/live/action", data={"action": {"type": "topUp", "id": "t-sec-1", "customerId": cid, "amount": 50}}, headers=H)
    ok(r.status == 403 and r.json().get("needPin"), "wallet top-up after a fingerprint sign-in: server asks for the PIN")
    c2.reload(); c2.wait_for_timeout(3000)
    c2.get_by_role("button", name=re.compile("Top up")).first.click(); c2.wait_for_timeout(800)
    c2.get_by_role("dialog").get_by_role("button", name=re.compile(r"^Add")).click(); c2.wait_for_timeout(1000)
    pin = c2.get_by_role("dialog", name="Confirm with your PIN")
    ok(pin.count() == 1, "the app shows 'Confirm with your PIN'")
    c2.screenshot(path=os.path.join(OUT, "1-pin-check.png"))
    pin.locator("input").fill("1111"); pin.get_by_role("button", name="Confirm").click(); c2.wait_for_timeout(1200)
    ok(pin.get_by_text("Wrong PIN").count() == 1, "a wrong PIN is refused")
    pin.locator("input").fill("2580"); pin.get_by_role("button", name="Confirm").click(); c2.wait_for_timeout(2500)
    ok(c2.get_by_role("dialog", name="Confirm with your PIN").count() == 0, "right PIN: the box closes")
    st = json.loads(c2x.request.get(B + "/api/live/state").text())["state"]
    ok(next(c for c in st["customers"] if c["id"] == cid)["wallet"] >= 50, "and the top-up went through by itself")
    r = c2x.request.post(B + "/api/live/action", data={"action": {"type": "topUp", "id": "t-sec-2", "customerId": cid, "amount": 20}}, headers=H)
    ok(r.ok, "for the next 10 minutes no second PIN is asked")

    # sign out every other device, from the customer's profile
    c1.goto(B + "/c?lang=en"); c1.wait_for_timeout(3000)
    c1.get_by_role("button", name="Profile and cards").first.click(); c1.wait_for_timeout(1200)
    d = c1.get_by_role("dialog")
    ok(d.get_by_text("Your devices").count() == 1 and d.get_by_text("This device").count() == 1, "Profile shows 'Your devices' with 'This device'")
    d.get_by_text("Your devices").scroll_into_view_if_needed(); c1.screenshot(path=os.path.join(OUT, "2-devices.png"))
    d.get_by_role("button", name="Sign out every other device").click(); c1.wait_for_timeout(1500)
    me2 = json.loads(c2x.request.get(B + "/api/auth/me").text())
    ok(not me2.get("customerId") and not (me2.get("user") or {}).get("id"), "the other device is signed out at once")
    me1 = json.loads(c1x.request.get(B + "/api/auth/me").text())
    ok(me1.get("customerId") == cid, "this device stays signed in")

    # per-account limit on item saves (60 an hour)
    codes = []
    for i in range(61):
        if i and i % 35 == 0: time.sleep(10.5)  # stay under the per-address burst limit
        r = oc.request.post(B + "/api/live/action", data={"action": {"type": "saveItem", "id": f"it-l{i}", "name": f"Item {i:02d}", "price": 5, "description": "", "stock": None, "status": "draft"}}, headers=H)
        codes.append(r.status)
    ok(codes[:60].count(200) == 60 and codes[60] == 429, "60 item saves an hour, the 61st is refused (429)")
    ok(not errs, f"no page errors {errs[:2]}")
    b.close()
print(f"RESULT: {n} checks passed")
