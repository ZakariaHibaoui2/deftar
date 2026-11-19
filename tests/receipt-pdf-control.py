"""Runs the real React PDF button in an isolated browser fixture using app fonts.
No application routes are added and no test accounts or ledger records are made.
"""
import json
import os
from contextlib import ExitStack
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import urlparse

import pymupdf
from playwright.sync_api import sync_playwright, expect
from harness import Server

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(tempfile.mkdtemp(prefix="dafter-receipt-control-"))
entry = OUT / "entry.tsx"
entry.write_text("""
import React from 'react';
import { createRoot } from 'react-dom/client';
import { ReceiptDownload } from '""" + (ROOT / "src/components/live/receipt-download").as_posix() + """';
import { LangProvider } from '""" + (ROOT / "src/lib/i18n/index").as_posix() + """';
const host=document.createElement('section');
host.id='codex-receipt-fixture';
host.style.cssText='position:fixed;inset:0;z-index:2147483647;background:var(--color-paper,#faf8f4);padding:24px;overflow:auto';
document.body.append(host);
const s={merchant:{name:'Receipt browser fixture',city:'Fès'},customers:[{id:'memory-only',name:'Browser fixture'}]};
const e={id:'memory-only-transaction',customerId:'memory-only',kind:'payment',source:'wallet',status:'settled',createdAt:1794949200000,amount:14,lines:[{name:'Olive oil',qty:2,price:7}]};
createRoot(host).render(<LangProvider><div style={{maxWidth:420,margin:'auto'}}><h1 style={{fontSize:24}}>Receipt</h1><ReceiptDownload s={s} e={e} code="TEST123" /></div></LangProvider>);
""", encoding="utf-8")
loader = OUT / "typescript-loader.cjs"
loader.write_text("const ts=require(" + json.dumps(str(ROOT / "node_modules/typescript")) + ");module.exports=function(source){return ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText};", encoding="utf-8")
config = {
    "mode": "development", "target": "web", "entry": str(entry), "devtool": False,
    "output": {"path": str(OUT / "bundle"), "filename": "entry.js", "publicPath": "/codex-receipt-fixture/"},
    "resolve": {"extensions": [".tsx", ".ts", ".js"], "modules": [str(ROOT / "node_modules")], "alias": {"@": str(ROOT / "src")}},
}
build = "const w=require('next/dist/compiled/webpack/webpack').webpack;const c=" + json.dumps(config) + ";c.module={rules:[{test:/\\.tsx?$/,exclude:/node_modules/,use:" + json.dumps(str(loader)) + "}]};w(c,(err,stats)=>{if(err||stats.hasErrors()){console.error(err||stats.toString({all:false,errors:true}));process.exitCode=1;}});"
subprocess.run(["node", "-e", build], cwd=ROOT, check=True, capture_output=True, encoding="utf-8")

with ExitStack() as stack, sync_playwright() as pw:
    base = os.environ.get("RECEIPT_TEST_URL")
    if not base:
        base = stack.enter_context(Server(port=3222)).base
    for engine in ["chromium", "webkit"]:
        browser = pw.webkit.launch(headless=True) if engine == "webkit" else pw.chromium.launch(channel="chrome", headless=True)
        for lang, width, name, save in [
            ("en", 1280, "Download receipt PDF", "Save or open PDF"),
            ("fr", 390, "Télécharger le reçu PDF", "Enregistrer ou ouvrir le PDF"),
            ("ar", 390, "حمّل الوصل PDF", "سجّل ولا حلّ PDF"),
        ]:
            device = pw.devices["iPhone 13"] if engine == "webkit" and width == 390 else {}
            page = browser.new_page(**{**device, "viewport": {"width": width, "height": 844}, "accept_downloads": True, "service_workers": "block"})
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            def fixture_route(route):
                name = Path(urlparse(route.request.url).path).name
                route.fulfill(path=str(OUT / "bundle" / name), content_type="application/javascript")
            page.route("**/codex-receipt-fixture/*", fixture_route)
            page.goto(base + f"/login?lang={lang}", wait_until="networkidle")
            page.add_script_tag(url="/codex-receipt-fixture/entry.js")
            button = page.get_by_role("button", name=name, exact=True)
            expect(button).to_be_visible()
            with page.expect_download() as pending:
                button.click()
            path = OUT / f"{engine}-{lang}.pdf"
            pending.value.save_as(path)
            expect(page.get_by_role("link", name=save, exact=True)).to_be_visible()
            expect(button).to_be_enabled()
            assert pending.value.suggested_filename == "deftar-receipt-TEST123.pdf"
            doc = pymupdf.open(path)
            assert len(doc) == 1, len(doc)
            assert not errors, errors
            fixture = page.locator("#codex-receipt-fixture")
            assert fixture.evaluate("e=>e.scrollWidth<=e.clientWidth"), "Horizontal overflow"
            page.screenshot(path=str(OUT / f"{engine}-{lang}.png"))
            print(f"PASS actual React control: {engine}, {lang}, {width}px; PDF downloaded and fallback link available")
            page.close()
        browser.close()
print("Artifacts:", OUT)
