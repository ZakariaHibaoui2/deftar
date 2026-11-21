// Close Elder accounts: account types, the 4-digit SMS codes, the counter flow on the ledger, SMS texts.
// Pure modules only (in-memory fixtures, nothing written anywhere). The browser journey is tests/elder-account.py.
import assert from "node:assert/strict";
import test from "node:test";
import { applyAction, balanceOf, chainable, elderPendingOf, pendingOf, seedState } from "../src/lib/live/model.ts";
import { canResendElderOtp, checkElderOtp, createElderOtp, ELDER_OTP_MAX_ATTEMPTS, ELDER_OTP_RESEND_MS, ELDER_OTP_TTL_MS, generateElderCode, hashElderCode } from "../src/lib/elder/otp.ts";
import { ELDER_SMS, itemsSummary, renderCaregiverSms, renderElderCounterSms, renderElderVerifySms, SMS_MAX } from "../src/lib/notify/messages.ts";

const now = Date.UTC(2026, 10, 21, 10);
const pub = (id, name, price) => ({ id, name, price, description: "", stock: null, status: "published", createdAt: now, updatedAt: now, publishedAt: now });
/** A shop with published items, one personal customer and one Close Elder karné (added the way joinStore does). */
function shop() {
  let s = { ...seedState(now), merchant: { ...seedState(now).merchant, name: "Hanout Test", ownerUid: "u-owner" }, items: [pub("i-milk", "Milk 1L", 7), pub("i-bread", "Bread", 1.5), pub("i-oil", "Olive oil 1L", 72.5)] };
  s = applyAction(s, { type: "addCustomer", id: "c-personal", name: "Personal Customer", phone: "—", limit: 1000, pin: "1234" }, now).state;
  s = applyAction(s, { type: "addCustomer", id: "c-elder", name: "Hajj Ahmed", phone: "—", limit: 300, pin: "1234", accountType: "CLOSE_ELDER" }, now).state;
  return s;
}
const basket = [{ name: "Milk 1L", qty: 2, price: 7 }, { name: "Bread", qty: 4, price: 1.5 }];
const ring = (s, customerId, id = "e-1", extra = {}) => applyAction(s, { type: "addCredit", id, customerId, amount: 0, lines: basket, source: "manual", ...extra }, now + 1000);

/* 1. Personal vs Close Elder ---------------------------------------- */

test("personal and Close Elder karnés: only the elder's is flagged, and the flag can't be anything else", () => {
  const s = shop();
  assert.equal(s.customers.find((c) => c.id === "c-personal").accountType, undefined);
  assert.equal(s.customers.find((c) => c.id === "c-elder").accountType, "CLOSE_ELDER");
  const odd = applyAction(s, { type: "addCustomer", id: "c-x", name: "Someone", phone: "—", limit: 100, pin: "1234", accountType: "ADMIN" }, now).state;
  assert.equal(odd.customers.find((c) => c.id === "c-x").accountType, undefined);
});

test("a personal karné keeps the usual co-sign flow (pending, then the customer signs)", () => {
  const r = ring(shop(), "c-personal");
  assert.equal(r.error, undefined);
  assert.equal(r.state.entries[0].status, "pending");
  assert.equal(pendingOf(r.state, "c-personal").length, 1);
  const signed = applyAction(r.state, { type: "sign", entryId: "e-1", method: "pin", pin: "1234" }, now + 2000);
  assert.equal(balanceOf(signed.state, "c-personal"), 20);
});

/* 2. Dual verification: the 4-digit codes ---------------------------- */

test("codes are 4 random digits, stored only as a salted SHA-256 hash, valid 5 minutes", () => {
  const seen = new Set();
  for (let i = 0; i < 300; i++) { const c = generateElderCode(); assert.match(c, /^\d{4}$/); seen.add(c); }
  assert.ok(seen.size > 250, "codes must not repeat much");
  const rec = createElderOtp("0427", now);
  assert.equal(rec.expiresAt - now, ELDER_OTP_TTL_MS);
  assert.equal(ELDER_OTP_TTL_MS, 5 * 60_000);
  assert.ok(!JSON.stringify(rec).includes("0427"), "the code itself is never stored");
  assert.equal(rec.hash, hashElderCode("0427", rec.salt));
  assert.notEqual(createElderOtp("0427", now).hash, rec.hash, "a new salt each time");
});

test("a right code passes once; 3 wrong codes end it; an expired code ends it", () => {
  assert.deepEqual(checkElderOtp(createElderOtp("1234", now), "1234", now + 1000), { ok: true });
  const rec = createElderOtp("1234", now);
  const a = checkElderOtp(rec, "0000", now);
  assert.equal(a.ok, false); assert.equal(a.spent, false); assert.equal(a.left, 2);
  assert.equal(checkElderOtp(rec, "12a4", now).left, 1);
  const c = checkElderOtp(rec, "9999", now);
  assert.equal(c.spent, true); assert.equal(c.reason, "attempts");
  assert.equal(checkElderOtp(rec, "1234", now).ok, false, "the right code is refused after 3 wrong tries");
  assert.equal(ELDER_OTP_MAX_ATTEMPTS, 3);
  const old = checkElderOtp(createElderOtp("1234", now), "1234", now + ELDER_OTP_TTL_MS);
  assert.equal(old.ok, false); assert.equal(old.reason, "expired"); assert.equal(old.spent, true);
  assert.equal(checkElderOtp(undefined, "1234", now).reason, "missing");
});

test("Resend SMS: only after 60 s, at most 3 sends, never after expiry", () => {
  const rec = createElderOtp("1234", now);
  const early = canResendElderOtp(rec, now + 10_000);
  assert.equal(early.ok, false); assert.equal(early.retryAfter, 50);
  assert.equal(canResendElderOtp(rec, now + ELDER_OTP_RESEND_MS).ok, true);
  assert.equal(canResendElderOtp({ ...rec, sends: 3 }, now + ELDER_OTP_RESEND_MS).ok, false);
  assert.equal(canResendElderOtp(rec, now + ELDER_OTP_TTL_MS).ok, false);
  assert.equal(canResendElderOtp(undefined, now).ok, false);
});

/* 3. Counter flow on the ledger -------------------------------------- */

test("a purchase on an elder's karné waits for the SMS code: off the balance, out of the audit chain", () => {
  const r = ring(shop(), "c-elder");
  assert.equal(r.error, undefined);
  const e = r.state.entries[0];
  assert.equal(e.status, "pending_elder_otp");
  assert.equal(e.amount, 20);
  assert.deepEqual(e.lines, basket);
  assert.equal(balanceOf(r.state, "c-elder"), 0);
  assert.equal(pendingOf(r.state, "c-elder").length, 0, "the caregiver isn't asked to sign it in the app");
  assert.equal(elderPendingOf(r.state, "c-elder").length, 1);
  assert.equal(chainable(e), false, "not sealed into the SHA-256 chain yet");
});

test("only published items at their published prices can be rung up for the elder", () => {
  const r = applyAction(shop(), { type: "addCredit", id: "e-1", customerId: "c-elder", amount: 0, lines: [{ name: "Milk 1L", qty: 1, price: 0.01 }], source: "manual" }, now);
  assert.equal(r.state.entries[0].amount, 7);
  assert.match(applyAction(shop(), { type: "addCredit", id: "e-2", customerId: "c-elder", amount: 0, lines: [{ name: "Caviar", qty: 1, price: 1 }], source: "manual" }, now).error, /published/);
});

test("the right code seals it: signed by the elder's SMS code, on the balance, chainable", () => {
  const r = ring(shop(), "c-elder");
  const done = applyAction(r.state, { type: "confirmElderOtp", entryId: "e-1" }, now + 60_000);
  assert.equal(done.error, undefined);
  const e = done.state.entries[0];
  assert.equal(e.status, "signed");
  assert.equal(e.confirmedBy, "ELDER_SMS_OTP");
  assert.equal(e.signedAt, now + 60_000);
  assert.equal(balanceOf(done.state, "c-elder"), 20);
  assert.equal(chainable(e), true);
  // a retried confirmation changes nothing
  assert.equal(applyAction(done.state, { type: "confirmElderOtp", entryId: "e-1" }, now + 70_000).state.entries[0].signedAt, now + 60_000);
  // the caregiver pays it like any karné
  const paid = applyAction(done.state, { type: "pay", id: "p-1", customerId: "c-elder", amount: 20, method: "qr" }, now + 80_000);
  assert.equal(balanceOf(paid.state, "c-elder"), 0);
});

test("an expired or refused code never touches the balance, and can't be revived", () => {
  for (const status of ["expired", "rejected"]) {
    const r = ring(shop(), "c-elder");
    const closed = applyAction(r.state, { type: "closeElderOtp", entryId: "e-1", status }, now + ELDER_OTP_TTL_MS);
    assert.equal(closed.error, undefined);
    assert.equal(closed.state.entries[0].status, status);
    assert.equal(balanceOf(closed.state, "c-elder"), 0);
    assert.equal(chainable(closed.state.entries[0]), true, "the refusal is sealed as a record");
    assert.ok(applyAction(closed.state, { type: "confirmElderOtp", entryId: "e-1" }, now + ELDER_OTP_TTL_MS + 1).error);
  }
});

test("the elder's karné can't be signed in the app or confirmed on a personal karné", () => {
  const r = ring(shop(), "c-elder");
  assert.ok(applyAction(r.state, { type: "sign", entryId: "e-1", method: "pin", pin: "1234" }, now).error, "the caregiver's PIN can't replace the elder's code");
  const p = ring(shop(), "c-personal", "e-p");
  assert.ok(applyAction(p.state, { type: "confirmElderOtp", entryId: "e-p" }, now).error);
});

test("waiting purchases count toward the elder's limit; offline credit is refused", () => {
  let s = shop();
  for (let i = 0; i < 15; i++) s = ring(s, "c-elder", `e-${i}`).state; // 15 × 20 = 300 = the limit
  assert.match(ring(s, "c-elder", "e-over").error, /limit/);
  assert.match(ring(shop(), "c-elder", "e-off", { offline: true }).error, /connection/);
});

/* SMS texts ---------------------------------------------------------- */

const WORST = { shop: "Épicerie Grande Avenue Hassan II", amount: "12345.50", code: "0427" };
const longItems = itemsSummary(Array.from({ length: 12 }, (_, i) => ({ name: `Olive oil extra virgin ${i}`, qty: 3 })));

test("the counter SMS fits 160 characters in Darija, French and English, and never loses the code or the amount", () => {
  for (const lang of ["ar", "fr", "en"]) {
    for (const items of ["Milk 1L x2, Bread x4", longItems]) {
      const t = renderElderCounterSms(lang, { ...WORST, items });
      assert.ok([...t].length <= SMS_MAX, `${lang}: ${[...t].length} chars: ${t}`);
      assert.ok(t.includes("0427"), `${lang} lost the code: ${t}`);
      assert.ok(t.includes("12345.50"), `${lang} lost the amount: ${t}`);
      assert.ok(!/\{\w+\}/.test(t), `${lang} left a placeholder: ${t}`);
    }
  }
  assert.equal(renderElderCounterSms("en", { shop: "Hanout Si Ahmed", items: "Milk 1L x2, Bread x4", amount: "20", code: "0427" }),
    "Deftar - Hanout Si Ahmed: Milk 1L x2, Bread x4. Total: 20 DH. Number: 0427. Give it ONLY if you agree.");
  assert.equal(itemsSummary([{ name: "Milk 1L", qty: 2 }, { name: "Bread", qty: 1 }]), "Milk 1L x2, Bread");
});

test("sign-up and caregiver SMS fit 160 characters and say Deftar", () => {
  for (const lang of ["ar", "fr", "en"]) {
    const v = renderElderVerifySms(lang, { name: "Hajj Ahmed Ben Abdellah El Fassi Al Idrissi", code: "0427" });
    assert.ok([...v].length <= SMS_MAX && v.includes("0427"), `${lang}: ${v}`);
    const c = renderCaregiverSms(lang, { name: "Hajj Ahmed Ben Abdellah", amount: "12345.50", shop: WORST.shop, balance: "99999.99", link: "https://deftar-aui.duckdns.org/c" });
    assert.ok([...c].length <= SMS_MAX && c.includes("12345.50"), `${lang}: ${c}`);
    for (const k of Object.keys(ELDER_SMS)) assert.match(ELDER_SMS[k][lang], lang === "ar" ? /Deftar|دفتر/ : /Deftar/); // code SMS start with Latin "Deftar:" (networks deliver it)
  }
});
