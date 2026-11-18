"""Animated mascot GIFs for the emails (Gmail plays GIFs; CSS animation does not run in email).
Each of Dafti (notebook), Flous (coin) and Aman (shield) hops, tilts and sparkles on the email's stage colour.
python -X utf8 scripts/gen-email-mascots.py  →  public/email/{dafti,flous,aman}.gif, *-still.png (first frame), *-mini.png (footer)
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public" / "img" / "hf"
OUT = ROOT / "public" / "email"
STAGE = (241, 239, 255)          # #f1efff, the stage panel behind the character in the email
W, H, FRAMES = 240, 208, 16      # displayed at 140×121 (sharp on phones), kept under ~250 KB
SPARK = {"dafti": [(255, 176, 32), (92, 240, 200)], "flous": [(255, 176, 32), (255, 214, 120)], "aman": [(92, 240, 200), (122, 106, 255)]}


def star(d, cx, cy, r, color):
    pts = []
    for i in range(8):
        a = math.pi / 4 * i
        rr = r if i % 2 == 0 else r * 0.32
        pts.append((cx + rr * math.cos(a - math.pi / 2), cy + rr * math.sin(a - math.pi / 2)))
    d.polygon(pts, fill=color)


def make(name):
    src = Image.open(SRC / f"{name}.png").convert("RGBA")
    bbox = src.getbbox()
    src = src.crop(bbox)
    scale = 190 / max(src.size)
    base = src.resize((int(src.width * scale * 0.8), int(src.height * scale * 0.8)), Image.LANCZOS)
    frames = []
    for f in range(FRAMES):
        t = f / FRAMES
        hop = abs(math.sin(math.pi * t * 2))                      # two hops per loop
        y_off = -int(18 * hop)
        squash = 1 - 0.07 * (1 - hop) ** 6                         # squash right at landing
        tilt = 5 * math.sin(2 * math.pi * t)
        m = base.resize((int(base.width * (2 - squash)), int(base.height * squash)), Image.LANCZOS).rotate(tilt, resample=Image.BICUBIC, expand=True)
        frame = Image.new("RGBA", (W, H), STAGE + (255,))
        # soft shadow that shrinks while it's in the air
        sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        sw = int(110 * (1 - 0.35 * hop))
        ImageDraw.Draw(sh).ellipse(((W - sw) // 2, H - 34, (W + sw) // 2, H - 18), fill=(58, 47, 194, 60))
        frame.alpha_composite(sh.filter(ImageFilter.GaussianBlur(4)))
        x = (W - m.width) // 2
        y = H - 26 - m.height + y_off
        frame.alpha_composite(m, (x, y))
        # twinkling sparkles around the character
        d = ImageDraw.Draw(frame)
        for i, (sx, sy, ph) in enumerate([(30, 56, 0.0), (W - 36, 46, 0.33), (W - 24, 120, 0.66), (24, 134, 0.5)]):
            k = (math.sin(2 * math.pi * (t + ph)) + 1) / 2
            if k > 0.25:
                star(d, sx, sy, 5 + 9 * k, SPARK[name][i % 2])
        frames.append(frame.convert("RGB"))
    pal = frames[0].quantize(colors=96, method=Image.Quantize.MEDIANCUT)
    q = [fr.quantize(palette=pal, dither=Image.Dither.NONE) for fr in frames]
    q[0].save(OUT / f"{name}.gif", save_all=True, append_images=q[1:], duration=75, loop=0, optimize=True, disposal=1)
    frames[0].save(OUT / f"{name}-still.png", optimize=True)
    # small transparent character for the email footer ("your karné crew"), 2× for sharp phones
    mini = src.copy(); mini.thumbnail((96, 96), Image.LANCZOS)
    canvas = Image.new("RGBA", (96, 96), (0, 0, 0, 0)); canvas.alpha_composite(mini, ((96 - mini.width) // 2, 96 - mini.height))
    canvas.save(OUT / f"{name}-mini.png", optimize=True)
    print(name, (OUT / f"{name}.gif").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for n in ("dafti", "flous", "aman"):
        make(n)
