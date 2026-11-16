"""Exercise real receipt signing and card-payment UI in Arabic and French.
Uses demo accounts and adds demo ledger entries. No SMS/email service is called.
"""
import re
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3210"
WORDS = {
    "ar": {"add": "زيد فالكارني", "oil": "زيت العود 1L، 72.5 DH", "sugar": "سكر 2kg، 14 DH", "send": "صيفط 86.50 DH لـ Fatima باش يوقّع", "signed": "موقّع", "paytab": "نخلّص الكارني", "amount": "المبلغ بالدرهم", "pay": "خلّص 50.00 DH", "paid": "تخلّص 50.00 DH"},
    "fr": {"add": "Ajouter au carnet", "oil": "Huile d'olive 1L, 72.5 DH", "sugar": "Sucre 2kg, 14 DH", "send": "Envoyer 86.50 DH à Fatima pour signature", "signed": "Signé", "paytab": "Régler mon carnet", "amount": "Montant en dirhams", "pay": "Payer 50.00 DH", "paid": "50.00 DH payés"},
}

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    errors = []
    for lang, word in WORDS.items():
        shopctx = browser.new_context(viewport={"width": 1440, "height": 1000})
        phonectx = browser.new_context(viewport={"width": 390, "height": 844})
        assert shopctx.request.post(BASE + "/api/auth/demo", data={"role": "shop", "pin": "0000"}).ok
        assert phonectx.request.post(BASE + "/api/auth/demo", data={"role": "customer", "customerId": "c-fatima", "pin": "1234"}).ok
        shop, phone = shopctx.new_page(), phonectx.new_page()
        for page in (shop, phone):
            page.on("pageerror", lambda error: errors.append(str(error)))
        shop.goto(f"{BASE}/m?lang={lang}")
        phone.goto(f"{BASE}/c?lang={lang}")
        phone.get_by_role("button", name=word["paytab"]).wait_for()
        shop.get_by_role("button", name=word["add"], exact=True).click()
        sheet = shop.get_by_role("dialog", name=word["add"], exact=True)
        sheet.get_by_role("button", name="FZ Fatima", exact=True).click()
        sheet.get_by_role("button", name=word["oil"], exact=True).click()
        sheet.get_by_role("button", name=word["sugar"], exact=True).click()
        sheet.get_by_role("button", name=word["send"], exact=True).click()
        dialog = phone.get_by_role("dialog")
        dialog.wait_for()
        dialog.get_by_role("tab", name="PIN", exact=True).click()
        for digit in "1234":
            dialog.get_by_role("button", name=digit, exact=True).click()
        phone.get_by_text(word["signed"], exact=True).wait_for()
        dialog.wait_for(state="hidden")
        phone.get_by_role("button", name=word["paytab"], exact=True).click()
        phone.get_by_label(word["amount"], exact=True).fill("50")
        phone.get_by_role("button", name=word["pay"], exact=True).click()
        phone.get_by_text(word["paid"], exact=True).wait_for()
        phone.screenshot(path=f"tests/shots/payment-success-{lang}.png", full_page=True)
        print(f"PASS {lang}: receipt delivered live, PIN signed, 50 DH paid", flush=True)
        shopctx.close()
        phonectx.close()
    browser.close()
    assert not errors, errors
