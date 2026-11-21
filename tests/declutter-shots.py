"""Screens after the declutter: shop Today / Transactions (laptop), customer Account / Messages / Profile (phone)."""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server, sign_up, add_customer, first_credit
from playwright.sync_api import sync_playwright
OUT = os.path.join(os.path.dirname(__file__), "shots", "declutter")
n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)
with Server(port=3231) as srv, sync_playwright() as pw:
    B = srv.base; b = pw.chromium.launch(headless=True); errs = []
    oc = b.new_context(viewport={"width": 1440, "height": 900}); o = oc.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(o, B, "shop", "6 61 00 00 71", "Lina Owner")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Lina"); o.get_by_role("button", name=re.compile("Ouvrir ma boutique|Open my shop")).click(); o.wait_for_timeout(3000)
    cc = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); c = cc.new_page(); c.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(c, B, "customer", "6 61 00 00 72", "Lina Zaroual"); c.wait_for_timeout(1200)
    add_customer(o, B, "0661000072"); first_credit(o, c, B)
    o.goto(B + "/m?lang=fr"); o.wait_for_timeout(3000)
    ok(o.get_by_role("navigation", name=re.compile("Quick actions|Actions rapides")).count() == 0, "Today has no shortcut buttons to other tabs")
    ok(o.get_by_text(re.compile("Tout rechercher|Search everything")).count() == 0, "no second 'search everything' palette")
    o.screenshot(path=os.path.join(OUT, "1-shop-today.png"))
    o.get_by_role("button", name=re.compile("^Transactions")).first.click(); o.wait_for_timeout(2500)
    ok(o.get_by_text(re.compile("Chaîne d'audit|Audit chain")).count() == 0, "no audit chain card on Transactions")
    ok(o.get_by_text("SMS et e-mail").count() >= 1, "messages log still there")
    o.screenshot(path=os.path.join(OUT, "2-shop-transactions.png"), full_page=True)
    o.get_by_role("button", name=re.compile("^Développer")).first.click(); o.wait_for_timeout(1500)
    ok(o.get_by_role("main").get_by_role("button", name=re.compile("Se déconnecter")).count() == 0, "Growth has no second log out")
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(2500)
    ok(c.get_by_text("My cards").count() == 0, "Account screen no longer repeats My cards")
    c.screenshot(path=os.path.join(OUT, "3-customer-account.png"), full_page=True)
    c.get_by_role("button", name=re.compile("^Messages")).first.click(); c.wait_for_timeout(1500)
    ok(c.get_by_role("button", name="Log out").count() == 1, "only one Log out (header) on Messages")
    ok(c.get_by_text("Profile & security").count() == 0, "no second Profile button on Messages")
    c.get_by_role("button", name=re.compile("^Account")).first.click(); c.wait_for_timeout(1200)
    c.get_by_role("button", name="Profile and cards").first.click(); c.wait_for_timeout(1200)
    dlg = c.get_by_role("dialog")
    ok(dlg.get_by_text("My cards").count() >= 1, "cards live in Profile")
    ok(dlg.get_by_role("button", name="Log out").count() == 0, "Profile has no second Log out")
    c.screenshot(path=os.path.join(OUT, "4-customer-profile.png"))
    ok(not errs, f"no page errors {errs[:2]}")
    b.close()
print(f"RESULT: {n} checks passed")
