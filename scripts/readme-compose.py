"""Composes the README banner and showcase images from docs/readme/raw (see scripts/readme-shots.py).
   python -X utf8 scripts/readme-compose.py"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "docs" / "readme" / "raw"
OUT = ROOT / "docs" / "readme"
u = lambda p: Path(p).resolve().as_uri()

FONT = "<link rel='preconnect' href='https://fonts.googleapis.com'><link href='https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600;700;800&family=IBM+Plex+Sans+Arabic:wght@600&display=swap' rel='stylesheet'>"
BASE_CSS = """*{box-sizing:border-box;margin:0}body{font-family:'Inter Tight',system-ui,sans-serif;color:#f6f1e6;background:#070820;-webkit-font-smoothing:antialiased}
.ar{font-family:'IBM Plex Sans Arabic',sans-serif}"""

def phone(src, w=300, tilt=0, lift=0):
    return f"""<div style="width:{w}px;transform:translateY({lift}px) rotate({tilt}deg);border-radius:{w*0.14}px;padding:{w*0.03}px;background:linear-gradient(160deg,#2b2d55,#0c0d22);
      box-shadow:0 40px 80px -30px rgba(0,0,0,.85),0 0 0 1px rgba(255,255,255,.08) inset">
      <img src="{u(src)}" style="display:block;width:100%;border-radius:{w*0.115}px"></div>"""

BANNER = f"""<!doctype html><html><head><meta charset=utf-8>{FONT}<style>{BASE_CSS}
.wrap{{width:1280px;height:640px;position:relative;overflow:hidden;
  background:radial-gradient(900px 500px at 85% 20%,rgba(122,106,255,.55),transparent 60%),radial-gradient(700px 500px at 0% 100%,rgba(25,211,162,.18),transparent 60%),#070820}}
.photo{{position:absolute;inset:0;background:url('{u(ROOT/"public/img/hero-hanout.webp")}') center/cover;opacity:.18;filter:saturate(.8)}}
.zel{{position:absolute;inset:0;opacity:.07;background-image:radial-gradient(circle at 1px 1px,#fff 1px,transparent 1.5px);background-size:22px 22px}}
.left{{position:absolute;left:72px;top:92px;width:590px}}
.mark{{display:flex;align-items:center;gap:16px}}
.mark img{{width:64px;height:64px;border-radius:18px}}
.mark b{{font-size:44px;font-weight:800;letter-spacing:-.03em}} .mark .ar{{font-size:34px;color:#ffd28a;margin-inline-start:6px}}
h1{{margin-top:34px;font-size:60px;line-height:1.02;font-weight:700;letter-spacing:-.045em}}
h1 span{{background:linear-gradient(90deg,#b8aaff,#ffd28a);-webkit-background-clip:text;color:transparent}}
p.sub{{margin-top:18px;font-size:21px;line-height:1.45;color:rgba(246,241,230,.78)}}
.chips{{margin-top:28px;display:flex;flex-wrap:wrap;gap:10px}}
.chips span{{padding:9px 16px;border-radius:999px;font-size:16px;font-weight:600;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12)}}
.crew{{position:absolute;right:18px;bottom:-6px;display:flex;align-items:flex-end;gap:0}}
.crew img{{filter:drop-shadow(0 30px 40px rgba(0,0,0,.6))}}
</style></head><body><div class=wrap><div class=photo></div><div class=zel></div>
<div class=left><div class=mark><img src="{u(ROOT/"public/email/mark.png")}"><b>Dafter</b><span class=ar>دفتر</span></div>
<h1>The hanout credit notebook, <span>signed by both sides.</span></h1>
<p class=sub>Moroccan neighbourhood shops record credit, customers co-sign every line on their phone, and pay back by QR, wallet or cash.</p>
<div class=chips><span>Co-signed karné</span><span>Many shops, one app</span><span>QR & wallet</span><span>Fingerprint sign-in</span><span class=ar style="font-family:'Inter Tight'">Darija · FR · EN</span></div></div>
<div class=crew><img src="{u(ROOT/"public/img/hf/web/flous.webp")}" style="width:200px;margin-right:-60px;margin-bottom:24px"><img src="{u(ROOT/"public/img/hf/web/dafti.webp")}" style="width:350px;position:relative;z-index:2"><img src="{u(ROOT/"public/img/hf/web/aman.webp")}" style="width:200px;margin-left:-60px;margin-bottom:24px"></div>
</div></body></html>"""

def showcase(title, items, width=1600, height=980):
    phones = "".join(phone(RAW / f, w, t, l) for f, w, t, l in items)
    return f"""<!doctype html><html><head><meta charset=utf-8>{FONT}<style>{BASE_CSS}
.wrap{{width:{width}px;height:{height}px;position:relative;overflow:hidden;
  background:radial-gradient(1000px 600px at 50% 0%,rgba(122,106,255,.35),transparent 65%),radial-gradient(800px 500px at 100% 100%,rgba(255,176,32,.12),transparent 60%),#070820}}
.row{{position:absolute;left:0;right:0;top:120px;display:flex;justify-content:center;align-items:flex-start;gap:36px}}
h2{{position:absolute;top:40px;left:0;right:0;text-align:center;font-size:34px;font-weight:700;letter-spacing:-.03em;color:rgba(246,241,230,.92)}}
</style></head><body><div class=wrap><h2>{title}</h2><div class=row>{phones}</div></div></body></html>"""

CUSTOMER = showcase("Customer app", [("login.png", 330, -3, 30), ("customer-home.png", 360, 0, 0), ("customer-sign.png", 360, 0, 0), ("receipt.png", 330, 3, 30)])
SHOP = f"""<!doctype html><html><head><meta charset=utf-8>{FONT}<style>{BASE_CSS}
.wrap{{width:1600px;height:900px;position:relative;overflow:hidden;background:radial-gradient(1000px 600px at 30% 0%,rgba(255,176,32,.18),transparent 60%),radial-gradient(900px 600px at 100% 100%,rgba(122,106,255,.35),transparent 60%),#070820}}
h2{{position:absolute;top:40px;left:0;right:0;text-align:center;font-size:34px;font-weight:700;letter-spacing:-.03em}}
.desk{{position:absolute;left:70px;top:130px;width:1120px;border-radius:22px;overflow:hidden;box-shadow:0 50px 100px -40px rgba(0,0,0,.9),0 0 0 1px rgba(255,255,255,.08)}}
.desk img{{display:block;width:100%}}
.ph{{position:absolute;right:70px;top:150px}}
</style></head><body><div class=wrap><h2>Shop app · phone & desktop</h2><div class=desk><img src="{u(RAW/"shop-desktop.png")}"></div>
<div class=ph>{phone(RAW/"shop-today.png", 330)}</div></div></body></html>"""
MULTI = showcase("Many shops · Darija first", [("customer-shops.png", 360, 0, 0), ("customer-home-ar.png", 360, 0, 0), ("shop-karne.png", 360, 0, 0)], width=1400, height=980)

with sync_playwright() as pw:
    b = pw.chromium.launch()
    for name, html, w, h in [("banner", BANNER, 1280, 640), ("customer-app", CUSTOMER, 1600, 980), ("shop-app", SHOP, 1600, 900), ("multi-shop", MULTI, 1400, 980)]:
        f = OUT / f"_{name}.html"; f.write_text(html, encoding="utf-8")
        pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=1)
        pg.goto(f.as_uri()); pg.wait_for_timeout(1500)
        png = OUT / f"{name}.png"
        pg.screenshot(path=str(png))
        f.unlink()
        # README images ship as WebP (about 100 KB each)
        from PIL import Image
        Image.open(png).convert("RGB").save(OUT / f"{name}.webp", "WEBP", quality=88, method=6)
        png.unlink()
    b.close()
print("composed", [p.name for p in OUT.glob("*.webp")])
