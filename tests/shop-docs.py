"""Optional legal documents at shop sign-in ("Make your store recognized!").
python -X utf8 tests/shop-docs.py   (needs `npm run build`; runs its own isolated server)

1. Owner A adds CIN + RC + tax certificate before signing in → they upload once the shop exists, stored encrypted.
2. Owner B presses "Skip for now" → normal sign-in, shop opens, no documents.
3. Owner C adds a PDF with JavaScript → refused after sign-in, error on the documents step, "Skip for now" still works.
4. A customer cannot list or upload shop documents; A's next sign-in on the same device skips the step."""
import io, os, re, sys, tempfile
from playwright.sync_api import sync_playwright
from PIL import Image
from harness import Server, ROOT

SHOTS = os.path.join(ROOT, "tests", "shots", "real"); os.makedirs(SHOTS, exist_ok=True)
tmp = tempfile.mkdtemp(prefix="deftar-docs-")

def jpeg(name, color):
    p = os.path.join(tmp, name)
    img = Image.new("RGB", (1200, 800), color)
    exif = Image.Exif(); exif[0x010F] = "SecretCamera"  # Make tag: must not survive re-encoding
    img.save(p, "JPEG", exif=exif); return p

def pdf(name, extra=b""):
    p = os.path.join(tmp, name)
    body = b"%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R " + extra + b">> endobj\n2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n"
    open(p, "wb").write(body); return p

cin, rc, tp = jpeg("cin.jpg", (200, 180, 160)), jpeg("rc.jpg", (220, 220, 230)), pdf("tp.pdf")
evil = pdf("evil.pdf", b"/OpenAction << /S /JavaScript /JS (app.alert(1)) >> ")

results = []
def check(name, ok, info=""):
    results.append(ok); print(("PASS" if ok else "FAIL"), name, info)

def to_code_and_profile(p, phone, name, pin="2580"):
    p.get_by_role("button", name=re.compile("^Phone")).click(); p.wait_for_timeout(300)
    p.locator("input[inputmode=tel]").fill(phone)
    p.get_by_role("button", name=re.compile("Send me a code")).click(); p.wait_for_timeout(1500)
    code = re.search(r"\d{6}", p.get_by_text(re.compile(r"(your code is|Deftar code is) \d{6}")).first.inner_text(timeout=8000)).group(0)
    p.locator("[aria-label='Verification code'] input").first.click(); p.keyboard.type(code); p.wait_for_timeout(1800)
    p.get_by_placeholder("Your full name").fill(name)
    for d in pin: p.get_by_role("button", name=d, exact=True).first.click()
    p.get_by_role("button", name=re.compile("Create my account")).click(); p.wait_for_timeout(2500)

def open_shop(p, shop):
    p.get_by_placeholder(re.compile("Hanout Al Baraka")).fill(shop)
    p.get_by_role("button", name=re.compile("Open my shop")).click()

def page(ctx):
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.add_init_script("try { localStorage.setItem('dafter-fp-declined', '*'); sessionStorage.setItem('dafter-launched', '1') } catch (e) {}")
    return p, errs

def start_shop(p, base):
    p.goto(f"{base}/login?lang=en"); p.wait_for_timeout(2200)
    p.get_by_role("button", name=re.compile("I run a shop")).click(); p.wait_for_timeout(600)

with Server(port=3215) as srv, sync_playwright() as pw:
    b = pw.chromium.launch(headless=True)
    base = srv.base

    # 1 ── owner A uploads all three (phone size)
    ctxA = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    p, errs = page(ctxA)
    start_shop(p, base)
    check("documents step shows the title", p.get_by_role("heading", name="Make your store recognized!").count() == 1)
    check("Continue disabled with no file", p.get_by_role("button", name=re.compile("^Continue")).is_disabled())
    p.screenshot(path=os.path.join(SHOTS, "shop-docs-empty.png"), full_page=True)
    for k, f in (("cin", cin), ("rc", rc), ("tp", tp)):
        p.locator(f"[data-doc='{k}'] input[type=file]").set_input_files(f)
    p.wait_for_timeout(400)
    p.screenshot(path=os.path.join(SHOTS, "shop-docs-picked.png"), full_page=True)
    p.get_by_role("button", name=re.compile("^Continue")).click(); p.wait_for_timeout(500)
    check("Continue goes to the normal sign-in", p.get_by_role("button", name=re.compile("Send me a code")).count() == 1)
    to_code_and_profile(p, "0661112233", "Amina Owner")
    open_shop(p, "Hanout Amina"); p.wait_for_url(re.compile(r"/m"), timeout=15000)
    check("owner A lands in the shop app", "/m" in p.url, p.url)
    r = p.evaluate("fetch('/api/shop/documents').then(r => r.json())")
    kinds = sorted(d["kind"] for d in r.get("docs", []))
    check("server lists the 3 documents", kinds == ["cin", "rc", "tp"], str(r))
    types = {d["kind"]: d["type"] for d in r.get("docs", [])}
    check("photos re-encoded to JPEG, PDF kept as PDF", types == {"cin": "image/jpeg", "rc": "image/jpeg", "tp": "application/pdf"}, str(types))
    ddir = os.path.join(srv.data, "uploads", "shop-docs")
    owner_dirs = os.listdir(ddir) if os.path.isdir(ddir) else []
    blobs = [open(os.path.join(ddir, owner_dirs[0], f"{k}.bin"), "rb").read() for k in ("cin", "rc", "tp")] if owner_dirs else []
    check("files on disk are encrypted", len(blobs) == 3 and not any(x[:3] == b"\xff\xd8\xff" or x[:5] == b"%PDF-" or b"SecretCamera" in x for x in blobs))
    check("no page errors (A)", not errs, str(errs[:3]))

    # A signs out and back in on the same device → step skipped
    p.evaluate("fetch('/api/auth/logout', {method: 'POST'})"); p.wait_for_timeout(500)
    start_shop(p, base)
    check("same device: step not shown again after all 3 were sent", p.get_by_role("button", name=re.compile("Send me a code")).count() == 1)

    # 2 ── owner B skips
    ctxB = b.new_context(viewport={"width": 1280, "height": 900})
    p, errs = page(ctxB)
    start_shop(p, base)
    p.get_by_role("button", name=re.compile("Skip for now")).click(); p.wait_for_timeout(500)
    to_code_and_profile(p, "0662223344", "Badr Owner")
    open_shop(p, "Hanout Badr"); p.wait_for_url(re.compile(r"/m"), timeout=15000)
    check("owner B (skipped) lands in the shop app", "/m" in p.url, p.url)
    r = p.evaluate("fetch('/api/shop/documents').then(r => r.json())")
    check("owner B has no documents", r.get("ok") and r.get("docs") == [], str(r))
    check("no page errors (B)", not errs, str(errs[:3]))

    # 3 ── owner C sends a PDF with JavaScript
    ctxC = b.new_context(viewport={"width": 390, "height": 844})
    p, errs = page(ctxC)
    start_shop(p, base)
    p.locator("[data-doc='tp'] input[type=file]").set_input_files(evil)
    p.get_by_role("button", name=re.compile("^Continue")).click(); p.wait_for_timeout(500)
    to_code_and_profile(p, "0663334455", "Chama Owner")
    open_shop(p, "Hanout Chama"); p.wait_for_timeout(3000)
    alert = p.get_by_role("alert").all_inner_texts()
    check("active PDF refused with a clear error", any("active content" in a for a in alert), str(alert))
    check("back button hidden once signed in", p.get_by_role("button", name=re.compile("^Back")).count() == 0)
    p.screenshot(path=os.path.join(SHOTS, "shop-docs-error.png"), full_page=True)
    p.get_by_role("button", name=re.compile("Skip for now")).click(); p.wait_for_url(re.compile(r"/m"), timeout=15000)
    check("Skip for now still opens the shop", "/m" in p.url, p.url)

    # 4 ── customers are refused
    ctxD = b.new_context(viewport={"width": 390, "height": 844})
    p, errs = page(ctxD)
    p.goto(f"{base}/login?lang=en"); p.wait_for_timeout(2200)
    p.get_by_role("button", name=re.compile("I'm a customer")).click(); p.wait_for_timeout(500); p.get_by_role("button", name=re.compile("Personal Account")).click(); p.wait_for_timeout(400)
    check("customers never see the documents step", p.get_by_role("button", name=re.compile("Send me a code")).count() == 1)
    to_code_and_profile(p, "0664445566", "Driss Client"); p.wait_for_timeout(1500)
    st = p.evaluate("fetch('/api/shop/documents').then(r => r.status)")
    up = p.evaluate("""() => { const f = new FormData(); f.append('kind', 'cin'); f.append('file', new Blob(['x'])); return fetch('/api/shop/documents', {method: 'POST', body: f}).then(r => r.status) }""")
    check("customer cannot list or upload shop documents", st == 403 and up == 403, f"{st} {up}")

    # Arabic + French render of the step
    for lang in ("ar", "fr"):
        ctxL = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        p, _ = page(ctxL)
        p.goto(f"{base}/login?lang={lang}&role=shop"); p.wait_for_timeout(2200)
        p.screenshot(path=os.path.join(SHOTS, f"shop-docs-{lang}.png"), full_page=True)
    b.close()

print(f"\n{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)
