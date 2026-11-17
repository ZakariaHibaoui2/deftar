"""Browser acceptance checks. Run against a server with a disposable DAFTER_DATA_DIR.

DAFTER_TEST_BASE defaults to http://127.0.0.1:3405. Requires Python Playwright.
"""
import os
import re
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get("DAFTER_TEST_BASE", "http://127.0.0.1:3405")
SHOTS = Path(__file__).parent / "shots"
SHOTS.mkdir(exist_ok=True)


def post(context, path, data):
    response = context.request.post(BASE + path, data=data)
    result = response.json()
    assert response.ok and result.get("ok"), (path, result)
    return result


with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, channel="chrome")
    errors = []
    staff = browser.new_context(viewport={"width": 1440, "height": 900})
    staff.set_default_timeout(12000)
    post(staff, "/api/auth/demo", {"role": "admin", "pin": "2026"})
    post(staff, "/api/live/action", {"action": {"type": "reset"}})

    def watch(page):
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    customer = browser.new_context(viewport={"width": 390, "height": 844})
    customer.add_init_script("localStorage.setItem('dafter-lang', 'en')")
    page = customer.new_page()
    page.set_default_timeout(12000)
    watch(page)
    page.goto(BASE + "/login?role=customer&lang=en")
    phone = "06" + str(int(time.time()) % 100000000).zfill(8)
    page.get_by_placeholder("6 12 34 56 78").fill(phone)
    with page.expect_response("**/api/auth/start") as response:
        page.get_by_role("button", name="Send me a code", exact=True).click()
    code = response.value.json()["preview"]["code"]
    page.get_by_label("6-digit code", exact=True).fill(code)
    page.get_by_placeholder("Your full name").fill("Dafter Browser Test")
    for digit in "5678":
        page.get_by_role("button", name=digit, exact=True).click()
    page.get_by_role("button", name="Create my account", exact=True).click()
    page.wait_for_url("**/c")
    print("Created browser test account", flush=True)
    expect(page.get_by_role("button", name="Profile, cards and log out")).to_be_visible()
    page.get_by_role("button", name="Profile, cards and log out").click()
    page.get_by_role("dialog").get_by_role("button", name=re.compile(r"^Add card")).click()
    print("Opened card form", flush=True)
    page.get_by_label("Card number").fill("4242424242424242")
    page.get_by_placeholder("MM/YY").fill("1230")
    page.get_by_label("Security code (CVC)", exact=True).fill("123")
    with page.expect_response("**/api/cards/start") as response:
        page.get_by_role("button", name="Verify with my bank", exact=True).click()
    result = response.value.json()
    assert result["ok"], result
    page.get_by_label("6-digit code", exact=True).fill(result["preview"]["code"])
    expect(page.get_by_role("dialog")).to_have_count(0, timeout=15000)
    expect(page.locator("#my-cards")).to_be_visible()
    me = customer.request.get(BASE + "/api/auth/me").json()
    assert len(me["user"]["cards"]) == 1
    assert me["user"]["cards"][0]["last4"] == "4242"
    assert "number" not in me["user"]["cards"][0] and "cvc" not in me["user"]["cards"][0]
    page.screenshot(path=str(SHOTS / "ready-card-wallet-en.png"))
    page.reload()
    expect(page.locator("#my-cards")).to_be_visible()
    print("PASS phone signup, bank-code verification, card fly-in and persistence", flush=True)

    # Admin-only permissions must work without acquiring the shop role.
    post(staff, "/api/live/action", {"action": {"type": "setLimit", "customerId": "c-fatima", "limit": 1100}})
    post(staff, "/api/live/action", {"action": {"type": "sync"}})
    post(staff, "/api/auth/demo", {"role": "shop", "pin": "0000"})
    shop = staff.new_page()
    watch(shop)
    shop.goto(BASE + "/m?lang=en")
    shop.get_by_role("button", name="Add to the karné", exact=True).first.click()
    dialog = shop.get_by_role("dialog")
    dialog.get_by_role("button", name="FZ Fatima", exact=True).click()
    dialog.get_by_role("button", name="Olive oil 1L, 72.5 DH", exact=True).click()
    dialog.get_by_role("button", name="Sugar 2kg, 14 DH", exact=True).click()
    dialog.get_by_role("button", name=re.compile(r"Send 86\.50 DH to Fatima to sign")).click()

    fatima = browser.new_context(viewport={"width": 390, "height": 844})
    fatima.set_default_timeout(12000)
    post(fatima, "/api/auth/demo", {"role": "customer", "customerId": "c-fatima", "pin": "1234"})
    phone_page = fatima.new_page()
    watch(phone_page)
    phone_page.goto(BASE + "/c?lang=en")
    phone_page.get_by_role("button", name=re.compile("Check & sign")).first.click()
    dialog = phone_page.get_by_role("dialog")
    dialog.get_by_role("tab", name="PIN", exact=True).click()
    for digit in "1234":
        dialog.get_by_role("button", name=digit, exact=True).click()
    expect(dialog).to_have_count(0, timeout=10000)
    phone_page.get_by_role("button", name="Pay my tab", exact=True).click()
    phone_page.get_by_label("Amount in dirhams").fill("100")
    phone_page.get_by_role("button", name="Pay 100.00 DH", exact=True).click()
    expect(phone_page.get_by_text("Paid 100.00 DH", exact=True)).to_be_visible(timeout=15000)
    print("PASS merchant receipt, customer PIN co-signature and repayment", flush=True)

    admin = staff.new_page()
    watch(admin)
    admin.goto(BASE + "/admin?lang=en")
    admin.get_by_label("Target customer", exact=True).select_option("c-fatima")
    admin.get_by_label("Amount", exact=True).select_option("2400")
    admin.get_by_role("button", name="Simulate fraud attempt", exact=True).click()
    expect(phone_page.get_by_text("We stopped a 2,400.00 DH transfer", exact=True)).to_be_visible(timeout=10000)
    admin.get_by_role("button", name="Confirm fraud", exact=True).first.click()
    expect(admin.get_by_text("Confirmed fraud", exact=True).first).to_be_visible()
    admin.get_by_role("row").nth(1).click()
    expect(admin.get_by_role("dialog")).to_be_visible()
    admin.keyboard.press("Escape")
    expect(admin.get_by_role("dialog")).to_have_count(0)
    print("PASS admin permissions, live fraud alert, resolution and transaction drawer", flush=True)

    for width, height in [(390, 844), (1440, 900)]:
        for lang in ["en", "ar"]:
            for route in ["/login", "/c?as=c-fatima", "/m?demo=1", "/admin?demo=1"]:
                ctx = browser.new_context(viewport={"width": width, "height": height})
                pg = ctx.new_page()
                watch(pg)
                sep = "&" if "?" in route else "?"
                pg.goto(BASE + route + sep + "lang=" + lang)
                expect(pg.locator("html")).to_have_attribute("dir", "rtl" if lang == "ar" else "ltr")
                pg.wait_for_timeout(1200)
                assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (route, width, lang)
                pg.screenshot(path=str(SHOTS / f"ready-{route.split('?')[0][1:]}-{lang}-{width}.png"))
                ctx.close()
    print("PASS Arabic/English mobile and desktop layouts", flush=True)
    assert not errors, errors
    browser.close()
