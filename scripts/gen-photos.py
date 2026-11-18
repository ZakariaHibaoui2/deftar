"""Generate Dafter's photos locally with ComfyUI (SDXL / Juggernaut XL) and save web-ready WebP files.

Usage:  python -X utf8 scripts/gen-photos.py [name ...] [--force]   (ComfyUI must be running on :8000)
        SEED_OFFSET=7 … --force   re-rolls a photo with another seed
Output: public/img/<name>.webp
"""
import json, os, sys, time, urllib.request, urllib.parse, subprocess
from pathlib import Path

API = "http://127.0.0.1:8000"
OUT = Path(__file__).resolve().parent.parent / "public" / "img"
CKPT = "juggernautXL_v9.safetensors"
NEG = "text, letters, watermark, logo, brand name, label text, blurry, low quality, deformed, cartoon, illustration, 3d render, oversaturated, extra objects, hands, people"
PRODUCT = ", single product centered on a dark charcoal slate surface, soft warm rim light from the left, deep violet-black studio background, shallow depth of field, commercial food photography, 85mm, ultra detailed, photorealistic"

JOBS = {
    # name: (prompt, width, height, negative override)
    "hero-hanout": ("photograph of a small traditional Moroccan neighbourhood grocery shop (hanout) at dusk in the medina of Fes, warm tungsten light spilling from the open shopfront, wooden shelves packed with groceries, hanging goods, a worn wooden counter with an old paper notebook and a pen, zellige tiles, blue painted shutters, cinematic, moody, shallow depth of field, 35mm, photorealistic, ultra detailed", 1344, 768, "text, letters, watermark, logo, blurry, low quality, deformed, cartoon, illustration, 3d render, people, faces"),
    "counter-notebook": ("close-up photograph of an open cream paper ledger notebook on a worn wooden counter in a Moroccan grocery shop, a black ballpoint pen lying flat on the wooden table in front of the notebook, a small clear glass filled with transparent golden amber mint tea on a separate saucer, fresh green mint leaves beside the saucer, warm low light, dark moody shelves out of focus, cinematic, 50mm, photorealistic, ultra detailed", 1216, 832, "printed text, watermark, logo, blurry, low quality, deformed, cartoon, illustration, 3d render, people, hands, blue drink, ink bottle, pen in glass, blue water"),
    "p-bread": ("traditional Moroccan khobz, one broad flat circular bread with an even light golden crust dusted with fine semolina, small fork holes in the flat top, authentic Moroccan bakery bread" + PRODUCT, 1024, 1024, NEG + ", black crust, burned bread, charred, sourdough boule, scored bread"),
    "p-milk": ("a plain white one litre milk carton with no print, next to a glass of fresh milk" + PRODUCT, 1024, 1024, None),
    "p-eggs": ("six brown eggs in an open plain cardboard egg carton" + PRODUCT, 1024, 1024, None),
    "p-sugar": ("a small glass bowl filled with white granulated sugar and a stack of white sugar cubes beside it, a silver spoon" + PRODUCT, 1024, 1024, None),
    "p-olive-oil": ("a clear glass bottle of golden green olive oil with a cork, a few olives and an olive branch" + PRODUCT, 1024, 1024, None),
    "p-tea": ("a pile of dried green gunpowder tea leaves with fresh mint sprigs and a small Moroccan tea glass" + PRODUCT, 1024, 1024, None),
    "p-flour": ("a plain kraft paper sack of wheat flour, flour spilled in front with a wooden scoop" + PRODUCT, 1024, 1024, None),
    "p-rice": ("a burlap sack of white rice with a wooden scoop full of rice grains" + PRODUCT, 1024, 1024, None),
    "p-tomatoes": ("fresh ripe red tomatoes on the vine with water droplets" + PRODUCT, 1024, 1024, None),
    "p-gas": ("a small round blue metal butane gas canister for a camping stove, short and wide steel cylinder with a brass valve on top, industrial, plain with no markings" + PRODUCT, 1024, 1024, None),
    "p-soap": ("a bar of natural olive green Moroccan soap with soft foam bubbles" + PRODUCT, 1024, 1024, None),
    "p-water": ("a clear plastic 1.5 litre bottle of mineral water with no label, condensation droplets" + PRODUCT, 1024, 1024, None),
    "p-coffee": ("an unbranded kraft pouch of ground coffee, roasted coffee beans beside it" + PRODUCT, 1024, 1024, None),
    "p-yogurt": ("four small plain white yogurt pots, one open showing creamy white yogurt" + PRODUCT, 1024, 1024, None),
    "p-butter": ("a rectangular block of pale golden butter partly wrapped in plain parchment" + PRODUCT, 1024, 1024, None),
    "p-cheese": ("triangular portions of soft cheese in an open plain round cardboard box" + PRODUCT, 1024, 1024, None),
    "p-sardines": ("an open rectangular tin of sardines in olive oil, a plain metal lid beside it" + PRODUCT, 1024, 1024, None),
    "p-tomato-paste": ("a small round ceramic bowl filled with thick glossy red tomato paste, a wooden spoon and one fresh ripe tomato beside it, no can, no packaging" + PRODUCT, 1024, 1024, None),
    "p-pasta": ("a ceramic bowl filled with dry uncooked penne pasta, a few penne pieces scattered beside it, no bag, no packaging" + PRODUCT, 1024, 1024, None),
    "p-couscous": ("a traditional terracotta bowl heaped with fine golden dry couscous grains, a small wooden scoop beside it, no bag, no packaging" + PRODUCT, 1024, 1024, None),
    "p-lentils": ("a small burlap bag filled with dry brown lentils, a handful beside it" + PRODUCT, 1024, 1024, None),
    "p-chickpeas": ("a small burlap bag filled with dry golden chickpeas, a handful beside it" + PRODUCT, 1024, 1024, None),
    "p-mint": ("a fresh bunch of Moroccan green mint tied with natural twine" + PRODUCT, 1024, 1024, None),
    "p-olives": ("a small ceramic bowl filled with green Moroccan olives" + PRODUCT, 1024, 1024, None),
    "p-dates": ("a small ceramic bowl filled with glossy brown Medjool dates" + PRODUCT, 1024, 1024, None),
    "p-biscuits": ("a small stack of golden plain tea biscuits beside an unbranded paper wrapper" + PRODUCT, 1024, 1024, None),
    "p-soda": ("an unbranded clear one litre bottle of amber fizzy soda, condensation on the bottle" + PRODUCT, 1024, 1024, None),
    "p-detergent": ("an unbranded plain white bag of laundry powder beside a small blue measuring scoop" + PRODUCT, 1024, 1024, None),
    "p-bleach": ("a closed plain white household bleach bottle with a blue childproof cap" + PRODUCT, 1024, 1024, None),
    "p-toilet-paper": ("four white toilet paper rolls in a neat square arrangement" + PRODUCT, 1024, 1024, None),
    "p-candles": ("a neat bundle of plain unlit white household taper candles" + PRODUCT, 1024, 1024, None),
    "p-topup": ("a single blank violet prepaid mobile recharge card, no text, no numbers" + PRODUCT, 1024, 1024, None),
    "p-placeholder": ("a plain kraft grocery bag with folded top, no print or logo" + PRODUCT, 1024, 1024, None),
}


def workflow(prompt, w, h, neg, seed):
    return {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": CKPT}},
        "2": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["1", 1]}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"text": neg, "clip": ["1", 1]}},
        "4": {"class_type": "EmptyLatentImage", "inputs": {"width": w, "height": h, "batch_size": 1}},
        "5": {"class_type": "KSampler", "inputs": {"seed": seed, "steps": 28, "cfg": 5.0, "sampler_name": "dpmpp_2m_sde", "scheduler": "karras", "denoise": 1.0,
                                                    "model": ["1", 0], "positive": ["2", 0], "negative": ["3", 0], "latent_image": ["4", 0]}},
        "6": {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
        "7": {"class_type": "SaveImage", "inputs": {"images": ["6", 0], "filename_prefix": "dafter"}},
    }


def post(path, data):
    req = urllib.request.Request(API + path, data=json.dumps(data).encode(), headers={"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req, timeout=60))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    force = "--force" in sys.argv
    names = [arg for arg in sys.argv[1:] if arg != "--force"] or list(JOBS)
    for i, name in enumerate(names):
        if (OUT / f"{name}.webp").exists() and not force:
            print(f"{name}: already generated", flush=True)
            continue
        prompt, w, h, neg = JOBS[name]
        pid = post("/prompt", {"prompt": workflow(prompt, w, h, neg or NEG, 20261116 + list(JOBS).index(name) + int(os.environ.get("SEED_OFFSET", "0")))})["prompt_id"]
        t0 = time.time()
        while True:
            hist = json.load(urllib.request.urlopen(f"{API}/history/{pid}", timeout=60))
            if pid in hist and hist[pid].get("outputs"):
                break
            if pid in hist and hist[pid].get("status", {}).get("status_str") == "error":
                raise RuntimeError(f"{name}: {hist[pid]['status']}")
            if time.time() - t0 > 900:
                raise TimeoutError(f"{name}: generation exceeded 900 s")
            time.sleep(2)
        else:
            continue
        outs = hist.get(pid, {}).get("outputs", {})
        if not outs:
            continue
        img = next(iter(outs.values()))["images"][0]
        q = urllib.parse.urlencode({"filename": img["filename"], "subfolder": img.get("subfolder", ""), "type": img["type"]})
        png = OUT / f"{name}.png"
        png.write_bytes(urllib.request.urlopen(f"{API}/view?{q}", timeout=120).read())
        webp = OUT / f"{name}.webp"
        # Product tiles display at ~100 px; 512 px keeps them crisp on retina phones.
        # Full-resolution originals remain in ComfyUI/output.
        resize = ["-vf", "scale=512:512"] if name.startswith("p-") else []
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(png), *resize, "-c:v", "libwebp", "-quality", "82", str(webp)], check=True)
        png.unlink()
        print(f"{name}: {webp.stat().st_size // 1024} KB in {time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main()
