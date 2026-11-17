"""End-to-end check of: audit chain + tamper detection, fraud model verdict, family payment, consent grant/revoke,
statement page, ISO 8583 viewer, score coach. python -X utf8 tests/features-v4.py  (BASE env, default :3211)"""
import os, re
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE", "http://localhost:3211")
ok = lambda c, m: print(("PASS " if c else "FAIL ") + m)
with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True)
    admin = b.new_context(); admin.request.post(BASE + "/api/auth/demo-wall", data={})
    act = lambda ctx, a: ctx.request.post(BASE + "/api/live/action", data={"action": a}).json()
    act(admin, {"type": "reset"})
    # a payment so the chain has links
    r = act(admin, {"type": "addCredit", "id": "e-t1", "customerId": "c-fatima", "amount": 0, "source": "manual", "lines": [{"name": "Bread", "qty": 2, "price": 1.5}]})
    ok(r.get("ok"), "credit recorded")

    # 1) audit chain: intact → tamper → detected → repair → intact
    v = admin.request.get(BASE + "/api/audit").json()["report"]; ok(v["ok"] and v["links"] > 0, f"chain intact ({v['links']} links)")
    t = admin.request.post(BASE + "/api/audit", data={"action": "tamper"}).json(); ok(not t["report"]["ok"] and t["report"]["broken"]["kind"] == "record", f"tampering detected on {t['tampered']}")
    rp = admin.request.post(BASE + "/api/audit", data={"action": "repair"}).json(); ok(rp["report"]["ok"], "repaired from the ledger, chain intact again")

    # 2) fraud model verdict on the live attack
    r = act(admin, {"type": "simulateFraud", "id": "fa-t1", "customerId": "c-fatima", "amount": 2400})
    al = r["state"]["alerts"][0]; ok(al.get("model") and al["score"] >= 0.9, f"model verdict {al['score']} · AUC {al.get('model', {}).get('auc')} · top reason {al['factors'][0]['label']}")

    # 3) family payment: Hamza pays on Fatima's tab; a stranger cannot
    ham = b.new_context(); ham.request.post(BASE + "/api/auth/demo", data={"role": "customer", "customerId": "c-hamza", "pin": "1234"})
    r = act(ham, {"type": "pay", "id": "p-fam1", "customerId": "c-fatima", "amount": 10, "method": "qr", "payer": "c-hamza"}); ok(r.get("ok"), "Hamza paid 10 DH on Fatima's family tab")
    r = act(ham, {"type": "pay", "id": "p-fam2", "customerId": "c-omar", "amount": 10, "method": "qr", "payer": "c-hamza"}); ok(not r.get("ok"), f"stranger tab refused: {r.get('error')}")
    r = act(ham, {"type": "pay", "id": "p-fam3", "customerId": "c-fatima", "amount": 10, "method": "qr", "payer": "c-fatima"}); ok(not r.get("ok"), "cannot impersonate another payer")

    # 4) consent: grant then revoke (as Fatima)
    fat = b.new_context(); fat.request.post(BASE + "/api/auth/demo", data={"role": "customer", "customerId": "c-fatima", "pin": "1234"})
    r = act(fat, {"type": "grantConsent", "id": "g-t1", "customerId": "c-fatima", "lender": "Al Barid Bank", "scope": "score+totals", "hours": 24})
    g = next(c for c in r["state"]["customers"] if c["id"] == "c-fatima")["grants"][0]; ok(g["lender"] == "Al Barid Bank" and not g.get("revokedAt"), "consent granted for 24 h")
    r = act(fat, {"type": "revokeConsent", "customerId": "c-fatima", "grantId": "g-t1"})
    g = next(c for c in r["state"]["customers"] if c["id"] == "c-fatima")["grants"][0]; ok(bool(g.get("revokedAt")), "consent revoked")
    r = act(ham, {"type": "grantConsent", "id": "g-t2", "customerId": "c-fatima", "lender": "X", "scope": "score", "hours": 24}); ok(not r.get("ok"), "nobody else can share Fatima's Pass")

    # 5) pages render in Darija
    p = fat.new_page(); errs = []; p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "/statement?c=c-fatima&lang=ar"); p.wait_for_timeout(3000)
    ok(p.get_by_text("الكشف ديال الشهر").count() > 0 and p.locator("tbody tr").count() >= 1, "statement page renders in Darija"); p.screenshot(path="tests/shots/look/statement.png", full_page=True)
    p = admin.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(BASE + "/transactions?lang=ar"); p.wait_for_timeout(3500)
    ok(p.get_by_text("سلسلة التدقيق سليمة").count() > 0, "integrity panel shows intact chain")
    p.locator("tbody tr").filter(has_text=re.compile("QR|خلاص")).first.click(); p.wait_for_timeout(1200)
    p.get_by_role("button", name="0110").click(); p.wait_for_timeout(400); ok(p.get_by_text("DE39").count() > 0 and p.get_by_text("BITMAP").count() > 0, "ISO 8583 0100/0110 viewer in the payment details"); p.screenshot(path="tests/shots/look/iso.png")
    p.goto(BASE + "/m?lang=ar"); p.wait_for_timeout(2500)
    p.get_by_role("button", name="نمّي الحانوت").first.click(); p.wait_for_timeout(2000)
    ok(p.get_by_text("كيفاش تطلّع النقطة ديالك").count() > 0 and p.get_by_text("شنو خاصك تعاود تشري").count() > 0, "score coach + restock in the Grow tab"); p.screenshot(path="tests/shots/look/grow.png", full_page=True)
    ok(not errs, f"no page errors {errs[:2]}")
    act(admin, {"type": "reset"})
    b.close()
