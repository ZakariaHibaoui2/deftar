"""Receipt download through the real app, on a disposable database and port.
Uses the explicit test-only screen-code switch; never sends SMS or writes .data.
"""
from pathlib import Path
import re
import tempfile

import pymupdf
from playwright.sync_api import sync_playwright, expect
from harness import Server

OUT = Path(tempfile.mkdtemp(prefix="dafter-receipt-journey-"))

def post(ctx, base, route, data):
    response = ctx.request.post(base + route, data=data)
    body = response.json()
    assert response.ok and body.get("ok"), (route, response.status, body)
    return body

def signup(ctx, base, phone, name, role):
    start = post(ctx, base, "/api/auth/start", {"channel": "phone", "target": phone})
    verified = post(ctx, base, "/api/auth/verify", {"channel": "phone", "target": phone, "code": start["preview"]["code"]})
    return post(ctx, base, "/api/auth/signup", {"signupToken": verified["signupToken"], "name": name, "role": role, "pin": "2580"})

with Server(port=3221) as server, sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True)
    owner = browser.new_context()
    customer = browser.new_context(viewport={"width": 390, "height": 844}, accept_downloads=True)
    signup(owner, server.base, "+212600001001", "Isolated owner", "shop")
    post(owner, server.base, "/api/live/action", {"action": {"type": "openShop", "name": "Isolated receipt shop", "city": "Fès", "owner": "Isolated owner", "ownerUid": ""}})
    user = signup(customer, server.base, "+212600001002", "Isolated customer", "customer")["user"]
    # the shop adds its registered customer (how customers reach a shop)
    post(owner, server.base, "/api/stores/customers", {"contact": "+212600001002", "limit": 500})
    post(owner, server.base, "/api/live/action", {"action": {"type": "saveItem", "id": "it-olive", "name": "Olive oil", "price": 7, "description": "", "stock": None, "status": "published"}})
    post(owner, server.base, "/api/live/action", {"action": {"type": "addCredit", "id": "receipt-journey-only", "customerId": user["customerId"], "amount": 14, "lines": [{"name": "Olive oil", "qty": 2, "price": 7}], "source": "manual"}})
    post(customer, server.base, "/api/live/action", {"action": {"type": "sign", "entryId": "receipt-journey-only", "method": "pin", "pin": "2580"}})
    page = customer.new_page()
    page.goto(server.base + "/c?lang=en", wait_until="networkidle")
    # Discover the history control from the rendered page rather than bypassing UI.
    names = page.get_by_role("button").all_text_contents()
    target = page.get_by_role("button").filter(has_text=re.compile("Olive oil", re.I))
    if target.count(): target.first.click()
    else:
        page.screenshot(path=str(OUT / "history-inspect.png"))
        raise AssertionError(f"Receipt row not found; visible buttons: {names}")
    download = page.get_by_role("button").filter(has_text="Download receipt PDF")
    expect(download).to_be_visible()
    with page.expect_download() as pending: download.click()
    path = OUT / "app-receipt.pdf"
    pending.value.save_as(path)
    assert pending.value.suggested_filename.startswith("deftar-receipt-")
    assert len(pymupdf.open(path)) == 1
    expect(page.get_by_role("link", name="Save or open PDF")).to_be_visible()
    page.screenshot(path=str(OUT / "app-receipt-mobile.png"))
    print("PASS real app: verified test login -> store -> credit -> customer signature -> receipt PDF download")
    print("All data was isolated in", server.data)
    browser.close()
print("Artifacts:", OUT)
