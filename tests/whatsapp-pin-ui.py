"""WhatsApp photo receipt + 4-digit PIN, in the browser (two phones), on an isolated `next start` with WhatsApp in
mock mode (nothing leaves the server; the exact photo + "Deftar PIN" are shown in the demo viewer).
  1. a personal customer picks "WhatsApp photo receipt + 4-digit PIN" at sign-up and checks the number with a test PIN
  2. the Messages tab shows the choice and the number
  3. the shop rings up items: the counter screen says it went to WhatsApp, the preview drawer shows the photo receipt,
     the shop types the PIN, the purchase is confirmed and the customer's balance updates
  4. a Close Elder account picks WhatsApp for the elder at sign-up
python -X utf8 tests/whatsapp-pin-ui.py   (run `npx next build` first)"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, add_customer, publish
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), "shots", "whatsapp")
os.makedirs(OUT, exist_ok=True)
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

def skip_intro(ctx):
    ctx.add_init_script("try { localStorage.setItem('dafter-fp-declined', '*'); sessionStorage.setItem('dafter-launched', '1') } catch (e) {}")

def screen_code(page, digits):
    """The code shown in the test-only on-screen preview (wording-independent)."""
    box = page.get_by_text(re.compile(r"· (simulated|preview)", re.I)).first.locator("xpath=..")
    m = re.search(r"(?<!\d)(\d{%d})(?!\d)" % digits, box.inner_text(timeout=8000))
    assert m, box.inner_text()
    return m.group(1)

def sign_up(page, base, role, phone, name, kind="personal", whatsapp=False):
    page.goto(f"{base}/login?lang=en"); page.wait_for_timeout(2000)
    page.get_by_role("button", name=re.compile("I'm a customer" if role == "customer" else "I run a shop")).click(); page.wait_for_timeout(500)
    if role == "shop":
        page.get_by_role("button", name=re.compile("Skip for now")).click(); page.wait_for_timeout(400)
    else:
        page.get_by_role("button", name=re.compile("^Personal Account")).click(); page.wait_for_timeout(500)
    page.get_by_role("button", name=re.compile("^Phone")).click(); page.wait_for_timeout(300)
    page.locator("input[inputmode=tel]").fill(phone)
    page.get_by_role("button", name=re.compile("Send me a code")).click(); page.wait_for_timeout(1500)
    code = screen_code(page, 6)
    page.locator("[aria-label='Verification code'] input").first.click()
    page.keyboard.type(code); page.wait_for_timeout(1800)
    page.get_by_placeholder("Your full name").fill(name)
    if whatsapp:
        page.locator("[data-choice=whatsapp]").click()
    for d in "2580": page.get_by_role("button", name=d, exact=True).first.click()
    page.get_by_role("button", name=re.compile("Create my account")).click(); page.wait_for_timeout(2500)

with Server(port=3236, env={"WHATSAPP_MODE": "mock"}) as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    errs = []
    phone = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)

    oc = b.new_context(**phone); skip_intro(oc); o = oc.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(o, B, "shop", "6 61 00 00 51", "Owner Visual")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Visual"); o.get_by_role("button", name="Open my shop").click(); o.wait_for_timeout(2500)
    publish(o, B, [("Milk 1L", 7), ("Bread", 1.5), ("Tea 200g", 15), ("Sugar 2kg", 14)])

    # 1. a personal customer picks WhatsApp at sign-up
    cc = b.new_context(**phone); skip_intro(cc); c = cc.new_page(); c.on("pageerror", lambda e: errs.append(str(e)))
    c.goto(B + "/login?lang=en"); c.wait_for_timeout(1500)
    sign_up(c, B, "customer", "6 61 00 00 52", "Amina Visual", whatsapp=True)
    ok(c.get_by_text("Your WhatsApp for purchases").count() == 1, "after sign-up: the WhatsApp step")
    ok(c.locator("[data-testid=wa-setup] input[inputmode=tel]").input_value().replace(" ", "").endswith("661000052"), "the number is prefilled with the sign-up phone")
    c.get_by_role("button", name=re.compile("Send a test PIN on WhatsApp")).click(); c.wait_for_timeout(2000)
    prev = c.locator("[data-testid=wa-preview]")
    ok(prev.count() == 1, "mock mode: the WhatsApp message is shown (simulated)")
    img = prev.locator("img")
    c.wait_for_function("(el) => el.complete && el.naturalWidth === 1200 && el.naturalHeight >= 628", arg=img.element_handle(), timeout=8000)
    ok(True, "the test card image loads (1200 wide)")
    msg = prev.inner_text()
    pin = re.search(r"Deftar PIN: (\d{4})", msg).group(1)
    c.screenshot(path=os.path.join(OUT, "1-signup-whatsapp-test.png"))
    c.locator("[data-testid=wa-setup] input[inputmode=numeric]").fill(pin); c.wait_for_timeout(3500)
    ok("/c" in c.url, "right test PIN → the customer app opens")
    me = json.loads(cc.request.get(B + "/api/auth/me").text())
    ok(me["user"]["verificationChannel"] == "WHATSAPP_VISUAL_PIN", "the account now confirms purchases by WhatsApp")
    cid = me["customerId"]

    # 2. the Messages tab shows it (once a shop has added the customer, the app has its tabs)
    add_customer(o, B, "0661000052")
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(2500)
    c.get_by_role("button", name=re.compile("^Messages")).first.click(); c.wait_for_timeout(1500)
    card = c.locator("[data-testid=counter-settings]")
    card.scroll_into_view_if_needed(); c.wait_for_timeout(400)
    ok(card.get_by_role("radio", name=re.compile("WhatsApp photo receipt")).get_attribute("aria-checked") == "true", "Messages tab: WhatsApp photo receipt is selected")
    ok(card.get_by_text(re.compile(r"\+212 6")).count() >= 1, "with the (masked) WhatsApp number")
    c.screenshot(path=os.path.join(OUT, "2-settings.png"))

    # 3. the shop rings up a purchase
    o.goto(B + "/m?lang=en"); o.wait_for_timeout(2500)
    o.get_by_role("button", name=re.compile("^Karné")).first.click(); o.wait_for_timeout(1000)
    o.get_by_role("button", name=re.compile("Amina Visual")).first.click(); o.wait_for_timeout(1000)
    o.get_by_role("button", name=re.compile("Add credit")).click(); o.wait_for_timeout(1200)
    for it in ["^Milk 1L", "^Milk 1L", "^Bread", "^Tea 200g"]:
        o.get_by_role("button", name=re.compile(it)).filter(visible=True).first.click(); o.wait_for_timeout(250)
    send = o.get_by_role("button", name=re.compile(r"Send Amina the WhatsApp PIN for 30\.50"))
    ok(send.count() == 1, "the button says it goes to WhatsApp (30.50 DH)")
    o.screenshot(path=os.path.join(OUT, "3-basket.png"))
    send.click(); o.wait_for_timeout(2500)
    panel = o.locator("[data-channel=whatsapp]")
    ok(panel.count() == 1, "the counter screen is in WhatsApp mode")
    ok(o.get_by_text(re.compile("Ask Amina Visual for the WhatsApp PIN")).count() == 1, "it asks for the WhatsApp PIN")
    ok(o.get_by_text(re.compile("read the 4 digits under the product photo")).count() == 1, "and tells the shop where the digits are")
    ok(o.get_by_role("button", name=re.compile("Resend WhatsApp in")).is_disabled(), "Resend WhatsApp waits 60 s")
    ok(o.get_by_role("button", name=re.compile("Send the code by SMS instead")).count() == 1, "SMS fallback offered")
    ok(o.locator("[data-testid=wa-preview] img").count() == 0, "the preview drawer starts closed")
    o.get_by_role("button", name=re.compile("Preview WhatsApp message")).click(); o.wait_for_timeout(800)
    pimg = o.locator("[data-testid=wa-preview] img")
    o.wait_for_function("(el) => el.complete && el.naturalWidth === 1200", arg=pimg.element_handle(), timeout=8000)
    ok(True, "the receipt photo loads in the drawer")
    st = json.loads(oc.request.get(B + "/api/live/state").text())["state"]
    e = [x for x in st["entries"] if x["customerId"] == cid][0]
    ok(e["status"] == "pending_elder_otp" and e["counterChannel"] == "whatsapp" and e["amount"] == 30.5, "the line waits for the PIN (30.50 DH)")
    pin = re.search(r"Deftar PIN: (\d{4})", o.locator("[data-testid=wa-preview]").inner_text()).group(1)
    o.screenshot(path=os.path.join(OUT, "4-counter-whatsapp.png"), full_page=True)
    wrong = "0000" if pin != "0000" else "1111"
    o.locator("[data-channel=whatsapp] input[inputmode=numeric]").fill(wrong); o.wait_for_timeout(1500)
    ok(o.get_by_text(re.compile("Wrong code. 2 tries left")).count() >= 1, "a wrong PIN: 2 tries left")
    o.locator("[data-channel=whatsapp] input[inputmode=numeric]").fill(pin); o.wait_for_timeout(1800)
    ok(o.get_by_text(re.compile("Confirmed by Amina Visual")).count() >= 1, "the right PIN: confirmed")
    o.screenshot(path=os.path.join(OUT, "5-confirmed.png"))
    st = json.loads(oc.request.get(B + "/api/live/state").text())["state"]
    e = [x for x in st["entries"] if x["id"] == e["id"]][0]
    ok(e["status"] == "signed" and e["confirmedBy"] == "WHATSAPP_VISUAL_PIN", "sealed as WHATSAPP_VISUAL_PIN")
    ok(json.loads(cc.request.get(B + "/api/auth/me").text())["stores"][0]["balance"] == 30.5, "the customer owes 30.50 DH")

    # 4. Close Elder with WhatsApp
    gc = b.new_context(**phone); skip_intro(gc); g = gc.new_page(); g.on("pageerror", lambda e: errs.append(str(e)))
    g.goto(B + "/login?lang=en"); g.wait_for_timeout(2000)
    g.get_by_role("button", name=re.compile("I'm a customer")).click(); g.wait_for_timeout(500)
    g.get_by_role("button", name=re.compile("^Close Elder Account")).click(); g.wait_for_timeout(600)
    g.get_by_placeholder("e.g. Hajj Ahmed").fill("Hajja Zahra")
    g.locator("input[inputmode=tel]").fill("0661000053")
    g.locator("[data-choice=whatsapp]").click(); g.wait_for_timeout(300)
    g.screenshot(path=os.path.join(OUT, "6-elder-choice.png"))
    g.get_by_role("button", name=re.compile("Send the WhatsApp PIN to the elder")).click(); g.wait_for_timeout(2000)
    ok(g.get_by_text(re.compile("Sent on WhatsApp to")).count() == 1, "elder sign-up: the code went on WhatsApp")
    epin = re.search(r"Deftar PIN: (\d{4})", g.locator("[data-testid=wa-preview]").inner_text()).group(1)
    g.locator("input[inputmode=numeric]").fill(epin); g.wait_for_timeout(2200)
    ok(g.get_by_text(re.compile("Hajja Zahra's phone is verified")).count() == 1, "the elder's WhatsApp is verified")
    g.get_by_role("button", name=re.compile("^Email")).click(); g.wait_for_timeout(300)
    g.locator("input[inputmode=email]").fill("relative.visual@example.com")
    g.get_by_role("button", name=re.compile("Send me a code")).click(); g.wait_for_timeout(1500)
    code = screen_code(g, 6)
    g.locator("[aria-label='Verification code'] input").first.click(); g.keyboard.type(code); g.wait_for_timeout(1800)
    g.get_by_placeholder("Your full name").fill("Omar Visual")
    for d in "2580": g.get_by_role("button", name=d, exact=True).first.click()
    g.get_by_role("button", name=re.compile("Create my account")).click(); g.wait_for_timeout(3500)
    gme = json.loads(gc.request.get(B + "/api/auth/me").text())
    ok(gme["user"]["accountType"] == "CLOSE_ELDER" and gme["user"]["verificationChannel"] == "WHATSAPP_VISUAL_PIN", "Close Elder account confirmed by WhatsApp")
    add_customer(o, B, "0661000053")
    g.goto(B + "/c?lang=en"); g.wait_for_timeout(2500)
    g.get_by_role("button", name=re.compile("^Messages")).first.click(); g.wait_for_timeout(1500)
    gcard = g.locator("[data-testid=counter-settings]")
    ok(gcard.get_by_role("radio", name=re.compile("In the app")).count() == 0, "an elder has no 'in the app' option")
    ok(gcard.get_by_role("radio", name=re.compile("WhatsApp photo receipt")).get_attribute("aria-checked") == "true", "the elder's karné uses WhatsApp")

    # the Arabic and French screens have no untranslated keys on the counter screen
    for lang, tab, needle in (("ar", "الرسائل", "واتساب"), ("fr", "Messages", "WhatsApp")):
        c.goto(f"{B}/c?lang={lang}"); c.wait_for_timeout(2000)
        c.get_by_role("button", name=re.compile(f"^{tab}")).first.click(); c.wait_for_timeout(1200)
        c.locator("[data-testid=counter-settings]").scroll_into_view_if_needed(); c.wait_for_timeout(300)
        ok(c.locator("[data-testid=counter-settings]").get_by_text(re.compile(needle)).count() >= 1, f"settings card in {lang}")
        c.screenshot(path=os.path.join(OUT, f"7-settings-{lang}.png"))
    ok(not errs, f"no page errors {errs[:2]}")
    b.close()
print(f"RESULT: {n} checks passed")
