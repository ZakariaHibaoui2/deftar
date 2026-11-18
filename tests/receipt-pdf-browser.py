"""Isolated PDF checks. Uses synthetic receipts in memory; never writes app data.
Run: python tests/receipt-pdf-browser.py
Requires existing app at RECEIPT_TEST_URL (default http://localhost:3211).
"""
import base64
import json
import os
from pathlib import Path
import subprocess
import tempfile

import pymupdf
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(tempfile.gettempdir()) / "dafter-receipt-checks"
OUT.mkdir(exist_ok=True)
compiled = subprocess.run(
    ["node", "-e", "const ts=require('typescript'),fs=require('fs');process.stdout.write(ts.transpileModule(fs.readFileSync('src/lib/receipt-pdf.ts','utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText.replace(/export /g,''));"],
    cwd=ROOT, capture_output=True, text=True, check=True, encoding="utf-8",
).stdout
translation_source = "\n".join(p.read_text(encoding="utf-8") for p in sorted((ROOT / "src/lib/i18n").glob("dict-*.ts")))
translation_source += "\n" + (ROOT / "src/lib/i18n/translate.ts").read_text(encoding="utf-8")
translation = subprocess.run(
    ["node", "-e", "const ts=require('typescript'),fs=require('fs');const s=fs.readFileSync(0,'utf8').replace(/^import .*$/gm,'');process.stdout.write(ts.transpileModule(s,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext}}).outputText.replace(/export /g,''));"],
    input=translation_source, cwd=ROOT, capture_output=True, text=True, check=True, encoding="utf-8",
).stdout

with sync_playwright() as pw:
    engine = os.environ.get("RECEIPT_TEST_ENGINE", "chromium")
    browser = pw.webkit.launch(headless=True) if engine == "webkit" else pw.chromium.launch(channel="chrome", headless=True)
    for locale, width, count in [("en-GB", 1280, 3), ("fr-MA", 390, 30), ("ar-MA", 390, 30)]:
        device = pw.devices["iPhone 13"] if engine == "webkit" and width == 390 else {}
        page = browser.new_page(**{**device, "viewport": {"width": width, "height": 844}, "accept_downloads": True})
        page.goto(os.environ.get("RECEIPT_TEST_URL", "http://localhost:3211") + "/login", wait_until="networkidle")
        page.add_script_tag(content=compiled + "\nwindow.makeReceiptPdf = createReceiptPdf;")
        page.add_script_tag(content=translation + "\nwindow.receiptTranslate = translate;")
        result = page.evaluate("""async ({locale, count}) => {
          const ar = locale.startsWith('ar');
          const s = {merchant:{name:ar?'حانوت الحومة':'Neighbourhood shop',city:ar?'فاس':'Fès'},customers:[{id:'pdf-only',name:ar?'زبون للتجربة فالمتصفح فقط':'Browser-only customer'}]};
          const e = {id:'pdf-memory-only-transaction-1234567890',customerId:'pdf-only',createdAt:1794949200000,kind:'payment',source:'wallet',status:'settled',amount:count*14,lines:Array.from({length:count},(_,i)=>({name:ar?'زيت الزيتون من الحانوت ديال الحومة - قنينة كبيرة':'Olive oil with a very long item description '+('x'.repeat(i===0?100:0)),qty:2,price:7}))};
          const blob=await makeReceiptPdf(s,e,{locale,rtl:ar,code:'TEST123',t:(s,vars)=>receiptTranslate(locale.slice(0,2),s,vars)});
          const url=URL.createObjectURL(blob);
          document.body.innerHTML='<main style="padding:24px;font:16px sans-serif"><h1>Receipt PDF validation</h1><a id="save">Save receipt PDF</a></main>';
          const link=document.querySelector('#save');link.href=url;link.download='receipt.pdf';
          return {type:blob.type,size:blob.size};
        }""", {"locale": locale, "count": count})
        assert result["type"] == "application/pdf"
        with page.expect_download() as download:
            page.get_by_role("link", name="Save receipt PDF").click()
        target = OUT / f"receipt-{engine}-{locale}.pdf"
        download.value.save_as(target)
        doc = pymupdf.open(target)
        assert len(doc) >= (3 if count == 30 else 1), len(doc)
        for p in doc:
            assert tuple(p.rect) == (0, 0, 420, 660)
            assert len(p.get_images()) == 1
        doc[0].get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5)).save(str(OUT / f"receipt-{engine}-{locale}.png"))
        print(json.dumps({"engine":engine,"locale":locale,"viewport":width,"pages":len(doc),**result}))
        page.close()
    browser.close()
print("PDF artifacts:", OUT)
