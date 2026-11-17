"""Use a disposable DAFTER_DATA_DIR server on port 3405. Creates test customers and purchases."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:3405"
SHOTS = Path(__file__).parent / "shots"
SHOTS.mkdir(exist_ok=True)

def post(ctx, url, data):
    r = ctx.request.post(BASE + url, data=data)
    j = r.json()
    assert r.ok and j.get("ok"), (url, r.status, j)
    return j

with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True, channel="chrome")
    admin = b.new_context()
    post(admin, "/api/auth/demo", {"role": "admin", "pin": "2026"})
    post(admin, "/api/live/action", {"action": {"type": "reset"}})
    admin.close()
    shop = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    shop.set_default_timeout(15000)
    post(shop, "/api/auth/demo", {"role": "shop", "pin": "0000"})
    for i in range(12):
        post(shop, "/api/live/action", {"action": {"type": "addCustomer", "id": f"scroll-test-{i}", "name": f"Customer {i:02d}", "phone": "", "limit": 500, "pin": "1234"}})
    errors = []
    page = shop.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/m?lang=en")
    page.get_by_role("button", name="Add to the karné", exact=True).click()
    picker = page.locator(".customer-picker")
    expect(picker).to_be_visible()
    assert picker.evaluate("e=>e.scrollHeight > e.clientHeight")
    picker.hover()
    page.mouse.wheel(0, 650)
    page.wait_for_timeout(350)
    assert picker.evaluate("e=>e.scrollTop") > 0
    page.get_by_label("Find a customer", exact=True).fill("Customer 11")
    expect(picker.get_by_role("button")).to_have_count(1)
    picker.get_by_role("button").click()
    page.screenshot(path=str(SHOTS / "improved-customer-picker.png"))
    page.get_by_role("button", name="Close", exact=True).click()
    page.get_by_role("button", name="Instant checkout", exact=False).first.click()
    dialog = page.get_by_role("dialog")
    dialog.get_by_role("button", name="Milk 1L, 7 DH", exact=True).click(click_count=2)
    dialog.get_by_role("button", name="Bread, 1.5 DH", exact=True).click()
    with page.expect_response("**/api/checkouts") as response:
        dialog.get_by_role("button", name="Generate payment QR", exact=True).click()
    checkout = response.value.json()["checkout"]
    assert checkout["amount"] == 15.5, checkout
    expect(dialog.get_by_role("img", name=f"QR code for", exact=False)).to_be_visible()
    page.screenshot(path=str(SHOTS / "improved-instant-qr-en.png"))

    customer = b.new_context(viewport={"width": 390, "height": 844})
    customer.set_default_timeout(15000)
    post(customer, "/api/auth/demo", {"role": "customer", "customerId": "c-fatima", "pin": "1234"})
    before = customer.request.get(BASE + "/api/live/state").json()["state"]
    phone = customer.new_page()
    phone.on("pageerror", lambda e: errors.append(str(e)))
    phone.goto(BASE + "/pay/" + checkout["id"] + "?lang=ar")
    expect(phone.get_by_role("heading", name="خلّص السلعة ديالك", exact=True)).to_be_visible()
    phone.get_by_role("button", name="المحفظة ديالي فدفتر", exact=True).click()
    phone.screenshot(path=str(SHOTS / "improved-payment-ar.png"))
    with phone.expect_response("**/api/live/action") as response:
        phone.get_by_role("button", name="نأكّد الخلاص", exact=True).click()
    assert response.value.json()["ok"]
    expect(page.get_by_text("Payment received", exact=True).first).to_be_visible(timeout=10000)
    action = {"type": "payCheckout", "checkoutId": checkout["id"], "customerId": "c-fatima", "method": "wallet"}
    post(customer, "/api/live/action", {"action": action})
    after = customer.request.get(BASE + "/api/live/state").json()["state"]
    assert "checkouts" not in after
    assert len([e for e in after["entries"] if e.get("checkoutId") == checkout["id"]]) == 1
    assert before["customers"][0]["wallet"] - after["customers"][0]["wallet"] == 15.5
    assert customer.request.get(BASE + "/api/transactions").status == 401
    result = shop.request.get(BASE + "/api/transactions").json()
    assert any(t["entry"].get("checkoutId") == checkout["id"] for t in result["transactions"])
    assert any(e["action"] == "payCheckout" for e in result["events"])
    page.get_by_role("button", name="Close", exact=True).click()
    page.get_by_role("button", name="Transactions", exact=True).last.click()
    page.get_by_label("Search transactions", exact=True).fill("15.5")
    page.get_by_role("button", name="Fatima Zahra B.", exact=False).first.click()
    expect(page.get_by_role("dialog", name="Transaction details")).to_be_visible()
    page.screenshot(path=str(SHOTS / "improved-transaction-details.png"))
    page.get_by_role("button", name="Close", exact=True).click()
    page.get_by_role("button", name="Choose your helper", exact=True).click()
    page.get_by_role("button", name="Flous · your wallet", exact=True).click()
    expect(page.get_by_text("I watch your wallet. Generate a QR to get paid instantly.", exact=True)).to_be_visible()
    page.screenshot(path=str(SHOTS / "improved-companion.png"))
    assert not errors, errors
    (SHOTS / "checkout-result.json").write_text(json.dumps({"id": checkout["id"]}))
    print("PASS customer picker scroll/search, basket QR, Darija payment, one-time wallet charge, live shop confirmation, persistent database, access control and helper selection", flush=True)
    b.close()
