"""Item 4: owners publish items; customers see them immediately; only the owner manages them. Isolated server.
python -X utf8 tests/store-items.py"""
import json, os, re, sys, tempfile, time
sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
from harness import Server, sign_up, add_customer, first_credit

n = 0
def ok(c, what):
    global n
    assert c, what
    n += 1; print("  ✔", what)

photo = os.path.join(tempfile.gettempdir(), "dafter-test-argan.jpg")
im = Image.new("RGB", (1600, 1200), (238, 226, 205)); d = ImageDraw.Draw(im)
d.rounded_rectangle((620, 250, 980, 1000), 60, fill=(196, 140, 42)); d.rectangle((700, 160, 900, 260), fill=(60, 40, 20)); im.save(photo, quality=92)

with Server() as srv, sync_playwright() as pw:
    B = srv.base
    b = pw.chromium.launch(headless=True)
    errs = []
    own = b.new_context(viewport={"width": 1280, "height": 860}); p = own.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(p, B, "shop", "6 61 00 00 31", "Hassan Owner")
    p.get_by_placeholder(re.compile("Hanout Al Baraka")).fill("Hanout Al Baraka"); p.get_by_role("button", name="Open my shop").click(); p.wait_for_timeout(3000)
    cu = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); q = cu.new_page(); q.on("pageerror", lambda e: errs.append(str(e)))
    sign_up(q, B, "customer", "", "Salma Real", email="salma@example.test")
    p.get_by_role("button", name=re.compile("^My items")).first.click(); p.wait_for_timeout(1200)
    ok(p.get_by_text("No items yet").count() == 1, "empty state for a new shop")
    add_customer(p, B, "salma@example.test"); first_credit(p, q, B)  # the shop shows in her app after a first purchase
    p.reload(); p.wait_for_timeout(2500)
    p.get_by_role("button", name=re.compile("^My items")).first.click(); p.wait_for_timeout(1200)

    print("Owner adds and publishes (desktop)")
    p.get_by_role("button", name=re.compile("^Add item")).first.click(); p.wait_for_timeout(800)
    sh = p.get_by_role("dialog")
    sh.locator("input[type=file]").set_input_files(photo); p.wait_for_timeout(2500)
    sh.get_by_placeholder(re.compile("Argan oil")).fill("Argan oil 250ml")
    sh.get_by_placeholder("0.00").fill("95")
    sh.get_by_placeholder(re.compile("worth buying")).fill("Cold-pressed, from Essaouira.")
    sh.get_by_role("checkbox").check(); sh.get_by_placeholder("Units in stock").fill("5")
    p.screenshot(path="tests/shots/real/item-form-desktop.png")
    sh.get_by_role("button", name=re.compile("^Publish")).click(); p.wait_for_timeout(1800)
    st = json.loads(own.request.get(B + "/api/live/state").text())["state"]
    it = st["items"][0]
    ok(it["name"] == "Argan oil 250ml" and it["price"] == 95 and it["stock"] == 5 and it["status"] == "published" and it["description"].startswith("Cold"), "item saved with name, price, description, stock, published")
    img = own.request.get(B + it["image"])
    ok(img.status == 200 and img.headers["content-type"] == "image/webp" and len(img.body()) < 120_000, f"photo stored as WebP ({len(img.body())//1024} KB, from a {os.path.getsize(photo)//1024} KB JPEG)")
    p.screenshot(path="tests/shots/real/owner-items-desktop.png")

    print("Customer sees it immediately (phone)")
    q.wait_for_timeout(2500)
    shelf = q.locator("section", has_text="At Hanout Al Baraka")
    shelf.scroll_into_view_if_needed(); q.wait_for_timeout(500)
    ok(shelf.get_by_text("Argan oil 250ml").count() == 1 and shelf.get_by_text("New").count() >= 1, "published item on the customer's shelf, marked New")
    ok(shelf.get_by_text("Bread").count() == 0 and shelf.get_by_text("Sugar 2kg").count() == 0, "the shelf only shows what the shop published (no built-in list)")
    q.screenshot(path="tests/shots/real/customer-shelf-mobile.png", full_page=False)
    log = json.loads(own.request.get(B + "/api/notify/log").text())["items"]
    ok(any(m["event"] == "item_published" and m["channel"] == "email" for m in log), "customers with an email were told about the new item")

    print("Owner sells it from the picker")
    p.get_by_role("button", name=re.compile("^Karné")).first.click(); p.wait_for_timeout(900)
    p.get_by_role("button", name=re.compile("^(Add credit|Add to the karné)$")).locator("visible=true").first.click(); p.wait_for_timeout(1000)
    dlg = p.get_by_role("dialog")
    ok(dlg.get_by_role("button", name=re.compile("^Argan oil 250ml")).count() == 1, "the published item is in the charge picker")
    ok(dlg.get_by_role("button", name=re.compile("^(Bread|Sugar 2kg|Milk 1L),")).count() == 0, "the picker has no unpublished / built-in items")
    ok(dlg.get_by_placeholder("Other item").count() == 0, "no free-text item: only published items can be charged")
    p.screenshot(path="tests/shots/real/owner-picker-published-only.png")
    p.keyboard.press("Escape"); p.wait_for_timeout(500)

    print("Only the owner manages items")
    r = cu.request.post(B + "/api/live/action", data={"action": {"type": "saveItem", "id": it["id"], "name": "Hacked", "price": 1, "description": "", "stock": None, "status": "published"}})
    ok(r.status == 403, "a customer can't edit the item")
    ok(cu.request.post(B + "/api/live/action", data={"action": {"type": "deleteItem", "id": it["id"]}}).status == 403, "a customer can't delete it")
    ok(cu.request.post(B + f"/api/items/{it['id']}/image", multipart={"file": {"name": "x.jpg", "mimeType": "image/jpeg", "buffer": open(photo, "rb").read()}}).status == 403, "a customer can't replace the photo")
    anon = b.new_context()
    ok(anon.request.post(B + "/api/live/action", data={"action": {"type": "deleteItem", "id": it["id"]}}).status == 401, "signed-out visitors can't either")

    print("Edit, unpublish, delete (phone width)")
    m = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, storage_state=own.storage_state()); mp = m.new_page(); mp.on("pageerror", lambda e: errs.append(str(e)))
    mp.goto(B + "/m?lang=en"); mp.wait_for_timeout(2500)
    mp.get_by_role("navigation", name="Sections").last.get_by_role("button", name=re.compile("^Items")).click(); mp.wait_for_timeout(1000)
    mp.get_by_role("button", name="Edit Argan oil 250ml").click(); mp.wait_for_timeout(800)
    d = mp.get_by_role("dialog"); d.get_by_placeholder("0.00").fill("89")
    d.get_by_role("button", name=re.compile("^Save$")).click(); mp.wait_for_timeout(1500)
    ok(json.loads(m.request.get(B + "/api/live/state").text())["state"]["items"][0]["price"] == 89, "owner edits the price")
    mp.get_by_role("button", name="Edit Argan oil 250ml").click(); mp.wait_for_timeout(800)
    mp.screenshot(path="tests/shots/real/item-edit-mobile.png")
    mp.get_by_role("dialog").get_by_role("button", name=re.compile("Unpublish")).click(); mp.wait_for_timeout(2500)
    q.wait_for_timeout(1500)
    ok(q.locator("section", has_text="At Hanout Al Baraka").get_by_text("Argan oil 250ml").count() == 0, "unpublished: gone from the customer's shelf")
    mp.get_by_role("button", name="Edit Argan oil 250ml").click(); mp.wait_for_timeout(800)
    d = mp.get_by_role("dialog"); d.get_by_role("button", name="Delete item").click(); d.get_by_role("button", name=re.compile("^Delete$")).click(); mp.wait_for_timeout(2000)
    st = json.loads(m.request.get(B + "/api/live/state").text())["state"]
    ok(not any(i["name"] == "Argan oil 250ml" for i in st["items"]), "owner deletes the item")
    time.sleep(0.5)
    ok(m.request.get(B + it["image"]).status == 404, "its photo is deleted too")
    mp.screenshot(path="tests/shots/real/owner-items-mobile.png")
    print(f"\nRESULT: {n} checks passed | page errors: {errs[:3]}")
    b.close()
