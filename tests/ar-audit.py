"""Finds English left on screen in Arabic. Run with the dev server on :3210:
python -X utf8 tests/ar-audit.py [route ...]
Prints every visible text, placeholder, aria-label and title that still contains Latin words."""
import re
import sys
from playwright.sync_api import sync_playwright

import os
BASE = os.environ.get("BASE", "http://localhost:3401")
ROUTES = sys.argv[1:] or ["", "login", "m", "c", "ops", "admin", "transactions", "live", "pay", "stage"]
# Brand names, units and codes that stay Latin on purpose.
ALLOW = re.compile(r"^(Dafter|DH|HPS|QR|PIN|CVC|CVV|VISA|Visa|Mastercard|MasterCard|CMI|SMS|OK|ID|AI|API|IBAN|RIB|EN|FR|N°|x|×|ع|Dafti|Flous|Aman|Geist|Wi-?Fi|LAN|SSE|URL|NFC|OTP|PDF|CSV|GPS|ms|km|kg|g|L|ml|pcs|MAD|VIP|DEMO|LIVE|ON|OFF|·|[A-Z]{1,3}\d*|\d.*)$")

JS = r"""
() => {
  const out = [];
  const latin = /[A-Za-z]{2,}/;
  const seen = new Set();
  const push = (kind, text, el) => {
    text = text.replace(/\s+/g, ' ').trim();
    if (!text || !latin.test(text) || seen.has(kind + text)) return;
    seen.add(kind + text);
    const r = el.getBoundingClientRect ? el.getBoundingClientRect() : {width: 1};
    out.push({kind, text, tag: el.tagName, hidden: r.width === 0});
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode, p = n.parentElement;
    if (!p || ['SCRIPT','STYLE','NOSCRIPT'].includes(p.tagName)) continue;
    const cs = getComputedStyle(p);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    push('text', n.textContent, p);
  }
  for (const el of document.querySelectorAll('[placeholder],[aria-label],[title],img[alt]')) {
    for (const a of ['placeholder','aria-label','title','alt']) if (el.getAttribute(a)) push(a, el.getAttribute(a), el);
  }
  return out;
}
"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": 1440, "height": 1000})
    ctx.request.post(BASE + "/api/auth/demo-wall", data={})
    page = ctx.new_page()
    total = 0
    for route in ROUTES:
        page.goto(f"{BASE}/{route}?lang=ar", wait_until="domcontentloaded")
        page.wait_for_timeout(2500)
        items = page.evaluate(JS)
        bad = [i for i in items if not all(ALLOW.match(w) for w in re.findall(r"[A-Za-z][\w'’.-]*", i["text"]))]
        total += len(bad)
        print(f"\n### /{route}  ({len(bad)} with English)")
        for i in bad:
            print(f"  [{i['kind']}{' hidden' if i['hidden'] else ''}] {i['text'][:140]}")
    print(f"\nTOTAL {total}")
    browser.close()
