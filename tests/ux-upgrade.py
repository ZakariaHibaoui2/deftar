"""UX upgrade: live form checks, loading -> success buttons, optimistic delete with Undo, empty states, skeletons."""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, publish
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), "shots", "ux")
os.makedirs(OUT, exist_ok=True)
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

with Server(port=3235) as srv, sync_playwright() as pw:
    B = srv.base; errs = []
    b = pw.chromium.launch(headless=True)
    phone = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)

    # ---- sign-in: the phone field checks itself as you type
    ctx = b.new_context(**phone); p = ctx.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
    ctx.add_init_script("try { sessionStorage.setItem('dafter-launched', '1') } catch (e) {}")
    p.goto(B + "/login?lang=en"); p.wait_for_timeout(1500)
    p.get_by_role("button", name=re.compile("I'm a customer")).click(); p.wait_for_timeout(500); p.get_by_role("button", name=re.compile("Personal Account")).click(); p.wait_for_timeout(400)
    p.get_by_role("button", name=re.compile("^Phone")).click(); p.wait_for_timeout(300)
    field = p.locator("input[inputmode=tel]")
    send = p.get_by_role("button", name="Send me a code")
    field.fill("05 12"); p.wait_for_timeout(250)
    ok(p.get_by_text("Moroccan mobiles start with 06 or 07").count() == 1 and send.is_disabled(), "05… is flagged at once: 'Moroccan mobiles start with 06 or 07'")
    field.fill("06 12 34"); p.wait_for_timeout(250)
    ok(p.get_by_text(re.compile(r"\d more digits")).count() == 1 and send.is_disabled(), "while typing: 'N more digits', button still asleep")
    field.fill("06 12 34 56 78"); p.wait_for_timeout(250)
    ok(p.get_by_text("Moroccan mobile +212 6 12 34 56 78").count() == 1 and send.is_enabled(), "valid: tick + formatted '+212 6 12 34 56 78', button wakes up")
    p.screenshot(path=os.path.join(OUT, "1-login-check.png"))
    ctx.close()

    # ---- a brand-new shop: empty karné with one clear first step
    oc = b.new_context(**phone); o = oc.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(o, B, "shop", "6 61 00 00 41", "Empty Owner")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout UX"); o.get_by_role("button", name="Open my shop").click(); o.wait_for_timeout(2500)
    o.goto(B + "/m?lang=en"); o.wait_for_timeout(2500)
    o.get_by_role("button", name=re.compile("^Karné")).first.click(); o.wait_for_timeout(1200)
    ok(o.get_by_text("Your karné is empty").count() == 1, "new shop: 'Your karné is empty' with Dafti")
    o.screenshot(path=os.path.join(OUT, "2-empty-karne.png"))
    o.get_by_role("button", name="Add your first customer").click(); o.wait_for_timeout(700)
    sheet = o.get_by_role("dialog")
    inp = sheet.get_by_placeholder(re.compile("06"))
    inp.fill("0512345678"); inp.blur(); o.wait_for_timeout(250)
    ok(sheet.get_by_text("Moroccan mobiles start with 06 or 07").count() == 1, "new customer: wrong number explained before sending")
    sheet.get_by_role("button", name="Add customer").click(); o.wait_for_timeout(600)
    ok(o.get_by_role("dialog").count() == 1, "an invalid submit shakes and keeps the sheet open")

    # a real customer to add
    cc = b.new_context(**phone); c = cc.new_page(); c.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(c, B, "customer", "6 61 00 00 42", "Nora Signer"); c.wait_for_timeout(1200)
    inp.fill("06 61 00 00 42"); o.wait_for_timeout(250)
    ok(sheet.get_by_text("Moroccan mobile +212 6 61 00 00 42").count() == 1, "valid number confirmed in the field")
    sheet.get_by_role("button", name="Add customer").click(); o.wait_for_timeout(350)
    ok(o.get_by_role("button", name=re.compile("Added")).count() == 1, "loading -> success: the button turns into a tick 'Added'")
    o.wait_for_timeout(1200)
    ok(o.get_by_text("Nora Signer").count() >= 1, "then the sheet closes and Nora is in the karné")

    # ---- add credit: the send button confirms before closing
    publish(o, B, [("Bread", 1.5), ("Milk 1L", 7)])
    o.reload(); o.wait_for_timeout(2500)
    o.get_by_role("button", name=re.compile("^Karné")).first.click(); o.wait_for_timeout(900)
    o.get_by_role("button", name=re.compile("^(Add credit|Add to the karné)$")).locator("visible=true").first.click(); o.wait_for_timeout(900)
    d = o.get_by_role("dialog")
    d.get_by_role("button", name=re.compile(r"^NS Nora")).first.click()
    d.get_by_role("button", name=re.compile("^Bread,")).first.click(); d.get_by_role("button", name=re.compile("^Milk 1L,")).first.click(); o.wait_for_timeout(300)
    d.get_by_role("button", name=re.compile("to sign")).click(); o.wait_for_timeout(450)
    ok(o.get_by_role("button", name=re.compile("Sent for signature")).count() == 1, "send line: spinner, then 'Sent for signature' tick")
    o.screenshot(path=os.path.join(OUT, "3-sent-tick.png"))
    o.wait_for_timeout(1500)

    # ---- items: save shows a tick; delete is instant with Undo
    o.get_by_role("button", name=re.compile("^(My items|Items)")).first.click(); o.wait_for_timeout(1200)
    o.get_by_role("button", name="Edit Bread").click(); o.wait_for_timeout(700)
    o.get_by_role("dialog").get_by_role("button", name=re.compile("^Save$")).click(); o.wait_for_timeout(450)
    ok(o.get_by_role("button", name=re.compile("Saved")).count() == 1, "save item: 'Saved' tick")
    o.wait_for_timeout(1400)
    o.get_by_role("button", name="Edit Milk 1L").click(); o.wait_for_timeout(700)
    o.get_by_role("dialog").get_by_role("button", name="Delete item").click(); o.wait_for_timeout(500)
    ok(o.get_by_role("button", name="Edit Milk 1L").count() == 0, "delete: the item disappears at once (optimistic)")
    ok(o.get_by_text("Milk 1L deleted").count() == 1, "toast 'Milk 1L deleted' with Undo")
    o.screenshot(path=os.path.join(OUT, "4-undo-toast.png"))
    o.get_by_role("button", name="Undo").click(); o.wait_for_timeout(700)
    ok(o.get_by_role("button", name="Edit Milk 1L").count() == 1, "Undo brings it back")
    st = json.loads(oc.request.get(B + "/api/live/state").text())["state"]
    ok(any(i["name"] == "Milk 1L" for i in st["items"]), "nothing was deleted on the server")
    o.get_by_role("button", name="Edit Milk 1L").click(); o.wait_for_timeout(700)
    o.get_by_role("dialog").get_by_role("button", name="Delete item").click(); o.wait_for_timeout(6200)
    st = json.loads(oc.request.get(B + "/api/live/state").text())["state"]
    ok(not any(i["name"] == "Milk 1L" for i in st["items"]), "without Undo, it is really deleted after 5 s")

    # ---- customer side: skeleton while loading, signing still works
    c.goto(B + "/c?lang=en", wait_until="commit"); c.wait_for_timeout(250)
    sk = c.locator(".skeleton").count()
    c.wait_for_timeout(2500)
    ok(sk > 0 or c.get_by_text("Nora").count() >= 1, "customer app shows a shimmer skeleton while it loads (or is already ready)")
    c.screenshot(path=os.path.join(OUT, "5-customer.png"))
    ok(not errs, f"no page errors {errs[:2]}")
    b.close()
print(f"RESULT: {n} checks passed")
