"""Money in and out, in two real phones (built app, `npx next build` first):  python tests/money-ui.py
The shop records cash and the customer confirms it on their phone; the customer pays more than the tab by card
and the rest goes to their wallet; the owner withdraws as cash at an agent (one-time code) and adds a bank account
(24 h wait). Screenshots in tests/shots/money."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, add_customer, first_credit
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), "shots", "money")
os.makedirs(OUT, exist_ok=True)
RIB = "007780000123456789012396"
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

def pin_if_asked(page, pin="2580"):
    """Money-moving actions may ask to confirm the PIN once (step-up)."""
    page.wait_for_timeout(700)
    box = page.locator("input.df-pin")
    if box.count():
        box.fill(pin); page.locator("button[data-k=ok]").click(); page.wait_for_timeout(1500)

with Server(port=3233) as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    errs = []
    phone = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    oc = b.new_context(**phone); o = oc.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(o, B, "shop", "6 61 00 00 71", "Money Owner")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Money"); o.get_by_role("button", name=re.compile("Ouvrir ma boutique|Open my shop")).click(); o.wait_for_timeout(3000)
    cc = b.new_context(**phone); c = cc.new_page(); c.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(c, B, "customer", "6 61 00 00 72", "Money Customer")
    add_customer(o, B, "0661000072", limit=1000)
    first_credit(o, c, B, amount=200)

    # 1. the shop records 50 DH cash
    o.goto(B + "/m?lang=en"); o.wait_for_timeout(2500)
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(3000)
    o.get_by_role("button", name=re.compile("^Karné")).first.click(); o.wait_for_timeout(800)
    o.get_by_text("Money Customer").first.click(); o.wait_for_timeout(1200)
    o.get_by_placeholder("Cash received (DH)").fill("50")
    o.get_by_role("button", name="Record").click(); o.wait_for_timeout(1200)
    ok(o.get_by_text(re.compile("confirms it on their phone")).count() >= 1, "the shop is told the customer confirms the cash on their phone")
    ok(o.get_by_text("Waiting for the customer to confirm").count() >= 1, "the shop's history shows the payment waiting for the customer")
    o.screenshot(path=os.path.join(OUT, "1-shop-cash-waiting.png"))
    o.keyboard.press("Escape"); o.wait_for_timeout(600)

    # 2. the customer's open app asks them to confirm it (by itself), they confirm with the PIN
    seen = False
    for _ in range(10):
        c.wait_for_timeout(1000)
        if c.get_by_text(re.compile("recorded a cash payment")).count(): seen = True; break
    ok(seen, "the customer's app opens 'Hanout Money recorded a cash payment' without reloading")
    ok(c.get_by_text("Only confirm if you gave this cash to the shop.").count() == 1, "the sheet explains what confirming means")
    c.screenshot(path=os.path.join(OUT, "2-customer-confirm-cash.png"))
    c.get_by_role("tab", name=re.compile("PIN")).click(); c.wait_for_timeout(300)
    for d in "2580": c.get_by_role("button", name=d, exact=True).first.click()
    c.wait_for_timeout(1500)
    ok(c.get_by_text("Confirmed", exact=True).count() >= 1, "confirmed with the PIN")
    c.screenshot(path=os.path.join(OUT, "3-customer-confirmed.png"))
    o.wait_for_timeout(1500)
    ok(o.get_by_text(re.compile("confirmed the cash payment")).count() >= 1, "the shop's app announces the confirmation")

    # 3. the customer pays 200 DH by card on a 150 DH tab
    c.wait_for_timeout(1500)
    c.get_by_role("button", name=re.compile("^Pay$")).first.click(); c.wait_for_timeout(1000)
    c.get_by_label("Amount in dirhams").fill("200"); c.wait_for_timeout(400)
    ok(c.get_by_text(re.compile("goes to your wallet")).count() == 1, "the Pay tab says the extra 50 DH goes to the wallet")
    c.screenshot(path=os.path.join(OUT, "4-customer-overpay-hint.png"))
    c.get_by_role("button", name=re.compile("^Pay 200")).click(); c.wait_for_timeout(3500)
    ok(c.get_by_text(re.compile("added to your wallet")).count() >= 1, "the receipt steps show the wallet top-up")
    c.screenshot(path=os.path.join(OUT, "5-customer-overpaid.png"))

    # 4. the owner withdraws 50 DH as cash at an agent
    o.get_by_role("button", name=re.compile("^Today")).first.click(); o.wait_for_timeout(1000)
    o.get_by_role("button", name=re.compile("Tap to withdraw")).click(); o.wait_for_timeout(900)
    ok(o.get_by_text("Ready to withdraw").count() == 1, "the withdrawal sheet opens from the Deftar wallet card")
    o.get_by_role("radio", name=re.compile("Cash at an agent")).click(); o.wait_for_timeout(300)
    o.get_by_label("Amount (DH)").fill("50"); o.wait_for_timeout(300)
    ok(o.get_by_text(re.compile("Fee 2")).count() == 1, "the 2 DH fee is shown before confirming")
    o.screenshot(path=os.path.join(OUT, "6-owner-withdraw-agent.png"))
    o.get_by_role("button", name=re.compile("^Withdraw 50")).click(); pin_if_asked(o); o.wait_for_timeout(1500)
    code = o.get_by_text(re.compile(r"^\d{4} \d{4}$")).first
    ok(code.count() == 1, "a one-time pickup code is shown once")
    o.screenshot(path=os.path.join(OUT, "7-owner-pickup-code.png"))
    o.get_by_role("button", name="Done").click(); o.wait_for_timeout(600)
    ok(o.get_by_text("Cash pickup").count() >= 1 and o.get_by_text("Paid", exact=True).count() >= 1, "the withdrawal is listed as paid")

    # 5. adding a bank account: valid RIB only, then a 24 h wait
    o.get_by_role("radio", name=re.compile("Bank account")).click(); o.wait_for_timeout(300)
    o.get_by_label("RIB, 24 digits").fill(RIB[:-1] + "7"); o.wait_for_timeout(300)
    ok(o.get_by_text("This RIB isn't valid. Check the 24 digits.").count() == 1, "a wrong RIB is caught while typing")
    o.get_by_label("RIB, 24 digits").fill(RIB)
    o.get_by_role("button", name="Save bank account").click(); pin_if_asked(o); o.wait_for_timeout(1500)
    ok(o.get_by_text(re.compile("•••• 2396")).count() >= 1, "only the last 4 digits are shown")
    ok(o.get_by_text(re.compile("New account: it can receive money from")).count() == 1, "the 24 h wait is explained")
    o.screenshot(path=os.path.join(OUT, "8-owner-bank-wait.png"))

    # 6. the same sheet in Darija (right to left)
    o.goto(B + "/m?lang=ar"); o.wait_for_timeout(2500)
    o.get_by_role("button", name=re.compile("ضغط باش تجبد الفلوس")).click(); o.wait_for_timeout(900)
    ok(o.get_by_text("واجد باش يتجبد").count() == 1, "the withdrawal sheet is translated to Darija")
    o.screenshot(path=os.path.join(OUT, "9-owner-withdraw-ar.png"))
    width = o.evaluate("document.documentElement.scrollWidth")
    ok(width <= 390, f"no sideways scroll at phone width ({width}px)")

    ok(not errs, f"no page errors {errs[:2]}")
    b.close()
print(f"RESULT: {n} checks passed")
