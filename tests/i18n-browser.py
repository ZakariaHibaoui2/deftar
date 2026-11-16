"""Run against the local production server: python -X utf8 tests/i18n-browser.py."""
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3210"
OUT = Path(__file__).parent / "shots"
OUT.mkdir(exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    errors = []
    for lang in ("ar", "fr", "en"):
        for width, height in ((390, 844), (1440, 1000)):
            context = browser.new_context(viewport={"width": width, "height": height})
            assert context.request.post(BASE + "/api/auth/demo-wall", data={}).ok
            page = context.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            for route in ("login", "m", "c", "ops", "live"):
                page.goto(f"{BASE}/{route}?lang={lang}", wait_until="domcontentloaded")
                page.wait_for_timeout(900)
                expected_dir = "rtl" if lang == "ar" else "ltr"
                assert page.locator("html").get_attribute("dir") == expected_dir
                overflow = page.evaluate("document.documentElement.scrollWidth - innerWidth")
                assert overflow <= 1, f"{route}/{lang}/{width}: overflow {overflow}px"
                page.screenshot(path=str(OUT / f"{route}-{lang}-{width}.png"), full_page=True)
                (OUT / f"{route}-{lang}-{width}.txt").write_text(page.locator("body").inner_text(), encoding="utf8")
            print(f"PASS {lang} at {width}px: login, shop, customer, console, hub", flush=True)
            context.close()
    browser.close()
    browser = pw.chromium.launch(headless=True, args=["--disable-webgl", "--disable-3d-apis", "--disable-gpu"])
    context = browser.new_context(viewport={"width": 1440, "height": 1000}, reduced_motion="reduce")
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/login?lang=ar")
    page.locator('[data-fx-fallback="notebook"]').wait_for()
    page.screenshot(path=str(OUT / "login-no-webgl.png"), full_page=True)
    assert page.get_by_role("button", name="أنا زبون").count() == 1
    print("PASS no WebGL and reduced motion: fallback and login controls", flush=True)
    browser.close()
    assert not errors, errors
