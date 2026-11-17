"""Screenshots the rendered emails like Gmail shows them: desktop 680px, phone 375px, light, dark, Android-style forced inversion."""
import glob, os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for f in sorted(glob.glob("tests/shots/email/*.html")):
        name = Path(f).stem
        for tag, w, scheme, inv in [("desktop", 680, "light", False), ("mobile", 375, "light", False), ("mobile-dark", 375, "dark", False), ("mobile-gmail-invert", 375, "light", True)]:
            ctx = b.new_context(viewport={"width": w, "height": 900}, color_scheme=scheme)
            p = ctx.new_page(); p.goto(Path(f).resolve().as_uri())
            if inv: p.add_style_tag(content="html{filter:invert(1) hue-rotate(180deg)} img{filter:invert(1) hue-rotate(180deg)}")
            p.wait_for_timeout(500)
            over = p.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            if over > 0: print(f"  ! {name} {tag}: {over}px horizontal overflow")
            p.screenshot(path=f"tests/shots/email/{name}-{tag}.png", full_page=True); ctx.close()
        print("  ✔", name)
    b.close()
