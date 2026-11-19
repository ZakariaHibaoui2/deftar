"""Customer turns on WhatsApp in the app (DRY_RUN): code on screen, consent, toggles; shop sees the messages log.
python -X utf8 tests/notify-ui.py   (disposable server and simulated delivery)"""
import os, re
from playwright.sync_api import sync_playwright

n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

import sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, add_customer, first_credit

with Server() as srv, sync_playwright() as pw:
    BASE = srv.base
    b = pw.chromium.launch(headless=True)
    admin = b.new_context(); op = admin.new_page()
    sign_up(op, BASE, "shop", "6 61 00 00 61", "Hassan Owner")
    op.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Al Baraka"); op.get_by_role("button", name="Open my shop").click(); op.wait_for_timeout(3000)
    act = lambda a: admin.request.post(BASE + "/api/live/action", data={"action": a}).json()

    ctx = b.new_context(viewport={"width": 390, "height": 844})
    p = ctx.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(p, BASE, "customer", "6 61 23 45 59", "Khadija Real")
    add_customer(op, BASE, "0661234559"); first_credit(op, p, BASE)
    CID = ctx.request.get(BASE + "/api/auth/me").json()["customerId"]
    p.goto(BASE + "/c?lang=ar"); p.wait_for_timeout(2500)
    p.get_by_text("البطاقة", exact=True).last.click(); p.wait_for_timeout(1500)
    sec = p.locator("section", has_text="رسائل من الحانوت")
    sec.scroll_into_view_if_needed(); p.wait_for_timeout(600)
    ok(sec.count() == 1, "settings card 'رسائل من الحانوت' on the Pass screen")
    p.screenshot(path="tests/shots/look/notify-1-off.png")

    sec.get_by_role("switch", name="SMS").click(); p.wait_for_timeout(800)
    ok(sec.get_by_role("switch", name="WhatsApp").count() == 0, "no WhatsApp option (SMS and email only)")
    ok(sec.get_by_text("أكّد النمرة ديالك لSMS").count() == 1, "switching SMS on opens the number check")
    sec.get_by_label("نمرة التيليفون").fill("06 61 23 45 59")
    sec.get_by_role("button", name="صيفط الكود").click(); p.wait_for_timeout(1500)
    msg = sec.get_by_text(re.compile(r"دفتر: الكود ديالك \d{6}")).inner_text()
    code = re.search(r"\d{6}", msg).group(0)
    ok(bool(code), f"DRY_RUN shows the code on screen: {msg}")
    sec.locator("input[autocomplete=one-time-code]").fill(code)
    confirm = sec.get_by_role("button", name="أكّد وشعّل")
    ok(confirm.is_disabled(), "can't confirm before accepting to receive messages")
    sec.get_by_role("checkbox").check()
    p.screenshot(path="tests/shots/look/notify-2-code.png")
    confirm.click(); p.wait_for_timeout(1500)
    ok(sec.get_by_role("switch", name="SMS").get_attribute("aria-checked") == "true", "SMS is on")
    ok(sec.get_by_text("+212661234559").count() >= 1, "number stored in E.164 (+212661234559)")
    ok(sec.get_by_role("switch", name="سطر جديد فالكارني ديالي").count() == 1, "per-type switches shown")
    sec.get_by_role("button", name="صيفط ليا رسالة تجربة").click(); p.wait_for_timeout(1200)
    sec.scroll_into_view_if_needed(); p.screenshot(path="tests/shots/look/notify-3-on.png")

    # shop adds a line → credit_added is queued for Khadija
    act({"type": "addCredit", "id": "e-ui1", "customerId": CID, "amount": 18, "source": "manual"})
    p.wait_for_timeout(2500)

    sp = admin.new_page(); sp.set_viewport_size({"width": 1280, "height": 900})
    sp.on("pageerror", lambda e: errs.append(str(e)))
    sp.goto(BASE + "/transactions?lang=ar"); sp.wait_for_timeout(4500)
    log = sp.locator("section", has_text="SMS والإيميل")
    log.scroll_into_view_if_needed(); sp.wait_for_timeout(600)
    txt = log.inner_text()
    ok("credit_added" in txt and "payment_reminder" in txt and "otp" in txt, "messages log lists otp, the test reminder and credit_added")
    ok("DRY RUN" in txt and "sent (dry)" in txt, "each one marked sent (dry)")
    log.get_by_text("credit_added").first.click(); sp.wait_for_timeout(400)
    ok("زاد 18 درهم فالكارني" in log.inner_text(), "SMS body in Darija with the amount")
    log.screenshot(path="tests/shots/look/notify-4-log.png")
    print(f"\nRESULT: {n} UI checks passed | page errors: {errs[:2]}")
    b.close()
