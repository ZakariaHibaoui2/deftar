"""Test the simulated SMS and bank-code flows through the Arabic UI.
Creates one test user; run on a disposable demo data copy.
"""
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3210"
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    context = browser.new_context(viewport={"width": 390, "height": 844})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(BASE + "/login?role=customer&lang=ar")
    page.get_by_placeholder("6 12 34 56 78").fill("0600000016")
    with page.expect_response("**/api/auth/start") as response:
        page.get_by_role("button", name="صيفط ليا الكود").click()
    result = response.value.json()
    assert result["ok"] and result["preview"]["channel"] == "sms"
    page.get_by_label("كود فيه 6 أرقام", exact=True).fill(result["preview"]["code"])
    page.get_by_placeholder("السمية الكاملة").fill("Dafter UI Test")
    for digit in "5678":
        page.get_by_role("button", name=digit, exact=True).click()
    page.get_by_role("button", name="نحلّ الحساب ديالي", exact=True).click()
    page.wait_for_url("**/c")
    page.get_by_role("button", name="الحساب والبطاقات والخروج", exact=True).click()
    page.get_by_role("button", name="زيد بطاقة", exact=True).click()
    page.get_by_placeholder("نمرة البطاقة").fill("4242424242424242")
    page.get_by_placeholder("MM/YY").fill("1230")
    page.get_by_placeholder("CVC").fill("123")
    page.get_by_placeholder("السمية فالبطاقة").fill("Dafter UI Test")
    with page.expect_response("**/api/cards/start") as response:
        page.get_by_role("button", name="نتأكد مع البنك", exact=True).click()
    result = response.value.json()
    assert result["ok"] and result["preview"]["channel"] == "sms"
    page.get_by_label("كود فيه 6 أرقام", exact=True).fill(result["preview"]["code"])
    page.get_by_role("button", name="حيّد البطاقة اللي كتسالي بـ 4242", exact=True).wait_for()
    page.screenshot(path="tests/shots/signup-card-ar.png", full_page=True)
    print("PASS Arabic: simulated SMS signup, PIN creation, simulated bank verification and saved card")
    browser.close()
    assert not errors, errors
