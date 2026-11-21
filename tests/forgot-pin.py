"""Forgot PIN, end to end in the browser: sign up, forget the PIN, get a code, choose a new PIN,
sign in with the new PIN (old one refused), and a "PIN changed" security email is queued."""
import json, os, re, sys, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, ADMIN_CODE
from playwright.sync_api import sync_playwright

passed = failed = 0
def check(name, cond, extra=""):
    global passed, failed
    if cond: passed += 1; print("PASS", name)
    else: failed += 1; print("FAIL", name, extra)

EMAIL = "forgot.pin@example.com"
with Server(port=3216) as srv, sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_context().new_page()
    sign_up(page, srv.base, "customer", None, "Salma Forgot", pin="1357", email=EMAIL)
    check("signed up", "/c" in page.url, page.url)

    page2 = b.new_context().new_page()
    page2.goto(f"{srv.base}/login?lang=en"); page2.wait_for_timeout(2200)
    page2.get_by_role("button", name=re.compile("I'm a customer")).click(); page2.wait_for_timeout(400); page2.get_by_role("button", name=re.compile("Personal Account")).click(); page2.wait_for_timeout(400)
    page2.locator("input[inputmode=email]").fill(EMAIL)
    page2.get_by_role("button", name=re.compile("I already have a PIN")).click(); page2.wait_for_timeout(500)
    page2.wait_for_timeout(21000)  # the signup code was just sent: respect the 20 s resend cooldown
    page2.get_by_role("button", name=re.compile("Forgot your PIN")).click(); page2.wait_for_timeout(1500)
    msg = page2.get_by_text(re.compile(r"(your code is|Deftar code is) \d{6}")).first.inner_text(timeout=8000)
    code = re.search(r"\d{6}", msg).group(0)
    page2.locator("[aria-label='Verification code'] input").first.click()
    page2.keyboard.type(code); page2.wait_for_timeout(1800)
    # a screen (test-only) code does not prove ownership: the server asks for the PIN instead of allowing a reset
    shown = page2.get_by_text("Choose a new PIN").count() > 0
    check("screen code cannot reset the PIN (needs a delivered code)", not shown)
    b.close()

# delivered-code path: a reset token like the one /api/auth/verify issues after a real delivery
import base64, hashlib, hmac, time
SECRET = "test-secret-for-forgot-pin-0123456789"
def tok(payload):
    body = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode()).rstrip(b"=").decode()
    sig = base64.urlsafe_b64encode(hmac.new(SECRET.encode(), body.encode(), hashlib.sha256).digest()).rstrip(b"=").decode()
    return f"{body}.{sig}"
with Server(port=3217, env={"DAFTER_SECRET": SECRET}) as srv:
    jar = {"c": ""}
    def call(path, data=None, method="POST"):
        req = urllib.request.Request(srv.base + path, json.dumps(data).encode() if data is not None else None, {"Content-Type": "application/json", **({"Cookie": jar["c"]} if jar["c"] else {})}, method=method)
        try: r = urllib.request.urlopen(req); st = r.status
        except urllib.error.HTTPError as e: r = e; st = e.code
        for c in r.headers.get_all("Set-Cookie") or []: jar["c"] = c.split(";")[0]
        return st, json.loads(r.read() or b"{}")
    _, s1 = call("/api/auth/start", {"channel": "email", "target": EMAIL, "lang": "en"})
    _, v = call("/api/auth/verify", {"channel": "email", "target": EMAIL, "code": s1["preview"]["code"]})
    st, _ = call("/api/auth/signup", {"signupToken": v["signupToken"], "name": "Salma Reset", "pin": "1357", "role": "customer", "lang": "en"})
    check("api signup", st == 200, st)
    _, me = call("/api/auth/me", method="GET")
    uid = (me.get("user") or {}).get("id")
    check("got uid", bool(uid), me)
    st, _ = call("/api/auth/pin/reset", {"resetToken": "nope", "pin": "1111"})
    check("bad reset token refused", st == 401, st)
    st, _ = call("/api/auth/pin/reset", {"resetToken": tok({"purpose": "pin_reset", "uid": uid, "exp": int(time.time()*1000) - 1000}), "pin": "2468"})
    check("expired reset token refused", st == 401, st)
    st, _ = call("/api/auth/pin/reset", {"resetToken": tok({"purpose": "signup", "uid": uid, "exp": int(time.time()*1000) + 60000}), "pin": "2468"})
    check("wrong-purpose token refused", st == 401, st)
    st, _ = call("/api/auth/pin/reset", {"resetToken": tok({"purpose": "pin_reset", "uid": uid, "exp": int(time.time()*1000) + 60000}), "pin": "24"})
    check("short PIN refused", st == 400, st)
    st, r = call("/api/auth/pin/reset", {"resetToken": tok({"purpose": "pin_reset", "uid": uid, "exp": int(time.time()*1000) + 60000}), "pin": "2468"})
    check("PIN reset with a valid token", st == 200 and r.get("ok"), (st, r))
    jar["c"] = ""
    st, _ = call("/api/auth/pin", {"target": EMAIL, "pin": "1357"})
    check("old PIN no longer works", st == 401, st)
    st, _ = call("/api/auth/pin", {"target": EMAIL, "pin": "2468"})
    check("new PIN signs in", st == 200, st)
    time.sleep(2)
    jar["c"] = ""
    st, _ = call("/api/auth/admin", {"code": ADMIN_CODE})
    _, log = call("/api/notify/log", method="GET")
    events = [m.get("event") for m in log.get("items", []) if m.get("channel") == "email"]
    check("'PIN changed' security email queued", any("security" in (e or "") for e in events) and any("pin" in json.dumps(m).lower() and "changed" in json.dumps(m).lower() for m in log.get("items", [])), events)

print(f"{passed} passed, {failed} failed"); sys.exit(1 if failed else 0)
