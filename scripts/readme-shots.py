"""Regenerates the README screenshots (docs/readme/*.png) from the real app on an isolated test server.
   npm run build && python -X utf8 scripts/readme-shots.py"""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tests"))
from harness import Server, sign_up, add_customer
from playwright.sync_api import sync_playwright

OUT = os.path.join(ROOT, "docs", "readme", "raw")
os.makedirs(OUT, exist_ok=True)
PHONE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)

with Server(port=3240) as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    oc = b.new_context(**PHONE); o = oc.new_page()
    sign_up(o, B, "shop", "6 61 10 20 30", "Hassan Benali")
    o.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Al Baraka")
    o.get_by_placeholder(re.compile("Fès")).fill("Fès · Batha")
    o.get_by_role("button", name="Open my shop").click(); o.wait_for_timeout(3000)
    act = lambda ctx, a: json.loads(ctx.request.post(B + "/api/live/action", data={"action": a}, headers={"Origin": B}).text())
    for i, (name, price, img) in enumerate([("Mint tea 200g", 15, "/img/p-tea.webp"), ("Olive oil 1L", 72.5, "/img/p-olive-oil.webp"), ("Fresh milk 1L", 7, "/img/p-milk.webp"), ("Eggs ×6", 9, "/img/p-eggs.webp")]):
        act(oc, {"type": "saveItem", "id": f"i-{i}", "name": name, "price": price, "description": "", "image": img, "stock": 20, "status": "published"})

    cc = b.new_context(**PHONE); c = cc.new_page()
    sign_up(c, B, "customer", "6 61 40 50 60", "Salma Idrissi")
    cid = add_customer(o, B, "0661405060", limit=800)
    yc = b.new_context(**PHONE); y = yc.new_page()
    sign_up(y, B, "customer", "6 61 70 80 90", "Youssef Amrani")
    yid = add_customer(o, B, "0661708090", limit=500)
    lines1 = [{"name": "Milk 1L", "qty": 2, "price": 7}, {"name": "Eggs x6", "qty": 1, "price": 9}, {"name": "Sugar 2kg", "qty": 1, "price": 14}, {"name": "Olive oil 1L", "qty": 1, "price": 72.5}, {"name": "Tea 200g", "qty": 1, "price": 15}]
    act(oc, {"type": "addCredit", "id": "e-1", "customerId": cid, "amount": 0, "source": "manual", "lines": lines1})
    act(cc, {"type": "sign", "entryId": "e-1", "method": "pin", "pin": "2580"})
    act(oc, {"type": "addCredit", "id": "e-2", "customerId": yid, "amount": 0, "source": "manual", "lines": [{"name": "Bread", "qty": 6, "price": 1.5}, {"name": "Milk 1L", "qty": 1, "price": 7}]})
    act(yc, {"type": "sign", "entryId": "e-2", "method": "pin", "pin": "2580"})
    act(oc, {"type": "pay", "id": "p-1", "customerId": cid, "amount": 40, "method": "cash"})
    act(oc, {"type": "addCredit", "id": "e-3", "customerId": cid, "amount": 0, "source": "manual", "lines": [{"name": "Bread", "qty": 4, "price": 1.5}, {"name": "Butter", "qty": 1, "price": 12}]})

    # a second shop, so the customer sees two karnés
    o2c = b.new_context(**PHONE); o2 = o2c.new_page()
    sign_up(o2, B, "shop", "6 61 11 22 33", "Karim Tazi")
    o2.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Épicerie Atlas"); o2.get_by_role("button", name="Open my shop").click(); o2.wait_for_timeout(2500)
    add_customer(o2, B, "0661405060", limit=600)
    act(o2c, {"type": "addCredit", "id": "e-4", "customerId": cid, "amount": 0, "source": "manual", "lines": [{"name": "Couscous 1kg", "qty": 2, "price": 16}, {"name": "Lentils 1kg", "qty": 1, "price": 18}]})
    store2 = json.loads(o2c.request.get(B + "/api/auth/me").text())["ownStore"]
    cc.request.post(B + f"/api/live/action?store={store2}", data={"action": {"type": "sign", "entryId": "e-4", "method": "pin", "pin": "2580"}}, headers={"Origin": B})

    def shot(page, name, wait=2500):
        page.wait_for_timeout(wait); page.screenshot(path=os.path.join(OUT, name + ".png"))

    lc = b.new_context(**PHONE); l = lc.new_page(); l.goto(B + "/login?lang=en"); shot(l, "login", 3500)
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(3500)
    # open Hanout Al Baraka
    c.get_by_role("button", name="My shops").click(); c.wait_for_timeout(1200)
    c.get_by_role("button", name=re.compile("Hanout Al Baraka")).last.click(); c.wait_for_timeout(2500)
    shot(c, "customer-home")
    c.get_by_role("button", name="My shops").click(); shot(c, "customer-shops", 1500)
    c.keyboard.press("Escape"); c.wait_for_timeout(600)
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(3500)
    sign_btn = c.get_by_role("button", name=re.compile("Bread"))
    if sign_btn.count(): sign_btn.first.click(); shot(c, "customer-sign", 1500); c.keyboard.press("Escape")
    c.goto(B + "/c?lang=en"); c.wait_for_timeout(3500)
    r = c.get_by_role("button", name=re.compile("^Milk 1L"))
    if r.count(): r.first.click(); shot(c, "receipt", 1500)
    c.goto(B + "/c?lang=ar"); shot(c, "customer-home-ar", 3500)

    o.goto(B + "/m?lang=en"); shot(o, "shop-today", 3500)
    o.get_by_role("button", name=re.compile("^Karné")).first.click(); shot(o, "shop-karne", 1500)
    o.get_by_role("button", name=re.compile("^(My items|Items)")).first.click(); shot(o, "shop-items", 1800)

    dc = b.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
    d = dc.new_page(); d.context.add_cookies(oc.cookies())
    d.goto(B + "/m?lang=en"); shot(d, "shop-desktop", 4000)
    d.goto(B + "/download?lang=en"); shot(d, "download", 2500)
    b.close()
print("screenshots in", OUT)
