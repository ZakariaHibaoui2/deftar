"""Admin console for shop owners only: each owner sets their own console code in the shop app, opens the console
with it, and sees only their own shop. Customers, owners without a code and the server-wide code (on a production
-like server) are refused."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, add_customer, ADMIN_CODE
from playwright.sync_api import sync_playwright

n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server(port=3229) as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    errs = []
    ac = b.new_context(viewport={"width": 1280, "height": 860}); a = ac.new_page(); a.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(a, B, "shop", "6 61 00 00 61", "Atlas Owner")
    a.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Atlas"); a.get_by_role("button", name="Open my shop").click(); a.wait_for_timeout(3000)

    bc = b.new_context(); bp = bc.new_page()
    sign_up(bp, B, "shop", "6 61 00 00 62", "Other Owner")
    bp.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Other"); bp.get_by_role("button", name="Open my shop").click(); bp.wait_for_timeout(3000)
    cc = b.new_context(); cp = cc.new_page()
    sign_up(cp, B, "customer", "6 61 00 00 63", "Some Customer")
    add_customer(bp, B, "0661000063")
    store_b = json.loads(bc.request.get(B + "/api/auth/me").text())["ownStore"]

    print("Owner sets their console code in the shop app")
    a.get_by_role("button", name=re.compile("^(Grow|Growth)")).first.click(); a.wait_for_timeout(1500)
    card = a.locator("section", has_text="Admin console").last
    card.scroll_into_view_if_needed()
    ok(card.get_by_text("Only you, the shop owner").count() == 1, "Growth tab has the Admin console card")
    card.get_by_label("Choose a console code").fill("atlas-2026"); card.get_by_label("Repeat the code").fill("atlas-2027")
    card.get_by_role("button", name="Save my code").click(); a.wait_for_timeout(600)
    ok(card.get_by_text("The two codes don't match").count() == 1, "mismatched codes are caught")
    card.get_by_label("Repeat the code").fill("atlas-2026"); card.get_by_role("button", name="Save my code").click(); a.wait_for_timeout(1500)
    ok(card.get_by_text("Code set").count() == 1 and card.get_by_role("link", name="Open the admin console").count() == 1, "code saved; 'Open the admin console' appears")
    a.screenshot(path="tests/shots/multi/15-console-card.png")

    print("Opening the console")
    card.get_by_role("link", name="Open the admin console").click(); a.wait_for_timeout(2500)
    a.get_by_placeholder("Admin code").fill("wrong-code1"); a.get_by_role("button", name="Sign in").click(); a.wait_for_timeout(1200)
    ok(a.get_by_role("alert").count() >= 1, "a wrong console code is refused")
    a.get_by_placeholder("Admin code").fill("atlas-2026"); a.get_by_role("button", name="Sign in").click(); a.wait_for_timeout(3500)
    ok("/admin" in a.url, "the right code opens the console")
    ok("Hanout Atlas" in a.content() and "Hanout Other" not in a.content(), "the console shows this owner's shop only")
    a.screenshot(path="tests/shots/multi/16-console-open.png")
    st = json.loads(ac.request.get(B + f"/api/live/state?store={store_b}").text())
    ok(st["state"]["merchant"]["name"] == "Hanout Atlas", "asking for another shop's data still returns your own shop")
    log = json.loads(ac.request.get(B + "/api/notify/log").text())
    ok(all(m.get("customerId") != json.loads(cc.request.get(B + "/api/auth/me").text())["customerId"] for m in log.get("items", [])), "messages log holds no other shop's customers")

    print("Refused")
    r = cc.request.post(B + "/api/auth/admin", data={"code": "atlas-2026"}, headers={"Origin": B})
    ok(r.status == 403, "a customer can't open the console")
    r = bc.request.post(B + "/api/auth/admin", data={"code": "anything12"}, headers={"Origin": B})
    ok(r.status == 403 and "Set your console code" in r.json().get("error", ""), "an owner without a code is told to set one first")
    r = bc.request.post(B + "/api/auth/admin", data={"code": "atlas-2026"}, headers={"Origin": B})
    ok(r.status == 403, "one owner's code doesn't open the console for another owner")
    ok(not errs, f"no page errors {errs[:2]}")
    b.close()

# production-like server: the server-wide code no longer opens anything
with Server(port=3230, env={"DAFTER_ALLOW_SCREEN_CODES": "0"}) as prod, sync_playwright() as pw:
    b = pw.chromium.launch(headless=True); ctx = b.new_context()
    r = ctx.request.post(prod.base + "/api/auth/admin", data={"code": ADMIN_CODE}, headers={"Origin": prod.base})
    ok(r.status == 403, "on the live server, the server-wide code alone doesn't open the console")
    b.close()
print(f"RESULT: {n} checks passed")
