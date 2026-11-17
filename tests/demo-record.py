"""Plays the /demo autopilot end to end, checks every step succeeds, and records a 1080p backup video.
python -X utf8 tests/demo-record.py [ar|fr|en]  →  tests/shots/demo-<lang>.webm"""
import os, sys, shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:3211")
lang = sys.argv[1] if len(sys.argv) > 1 else "ar"
out = Path(__file__).parent / "shots"; vid = out / "video-tmp"
shutil.rmtree(vid, ignore_errors=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True)
    ctx = b.new_context(viewport={"width": 1920, "height": 1080}, record_video_dir=str(vid), record_video_size={"width": 1920, "height": 1080})
    ctx.request.post(BASE + "/api/auth/demo-wall", data={})
    p = ctx.new_page(); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(f"{BASE}/demo?lang={lang}"); p.wait_for_timeout(5000)
    p.keyboard.press("r"); p.wait_for_timeout(4000)          # clean data on every device
    p.keyboard.press("Space")                               # play
    alerts = []
    for k in range(6):
        p.wait_for_timeout(6200)
        a = p.locator("section [role=alert]")
        if a.count(): alerts.append((k + 1, a.first.inner_text()))
        print("step", k + 1, "→", p.locator("section h1").first.inner_text())
    p.wait_for_timeout(3000)
    p.screenshot(path=str(out / f"demo-end-{lang}.png"))
    print("step errors:", alerts, "| page errors:", errs[:3])
    ctx.close(); b.close()
    webm = next(vid.glob("*.webm")); target = out / f"demo-{lang}.webm"; shutil.move(str(webm), target); print("video:", target)
