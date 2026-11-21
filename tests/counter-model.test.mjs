// Ledger rules for counter-confirmed karnés (WhatsApp photo receipt + PIN, SMS code): node --test tests/counter-model.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { applyAction, balanceOf, chainable, elderPendingOf, pendingOf, seedState } from "../src/lib/live/model.ts";

const now = Date.UTC(2026, 10, 21, 12);
const pub = (id, name, price) => ({ id, name, price, description: "", stock: null, status: "published", createdAt: now, updatedAt: now, publishedAt: now });
function shop() {
  let s = { ...seedState(now), merchant: { ...seedState(now).merchant, name: "Hanout Test", ownerUid: "u-owner" }, items: [pub("i-milk", "Milk 1L", 7), pub("i-bread", "Bread", 1.5)] };
  const add = (a) => { s = applyAction(s, { type: "addCustomer", phone: "—", limit: 500, pin: "1234", ...a }, now).state; };
  add({ id: "c-app", name: "In App" });
  add({ id: "c-wa", name: "WhatsApp Customer", counter: "whatsapp" });
  add({ id: "c-elder-wa", name: "Hajja Fatna", accountType: "CLOSE_ELDER", counter: "whatsapp" });
  add({ id: "c-elder-sms", name: "Hajj Ahmed", accountType: "CLOSE_ELDER" });
  return s;
}
const basket = [{ name: "Milk 1L", qty: 2, price: 7 }, { name: "Bread", qty: 4, price: 1.5 }];
const ring = (s, customerId, id = "e-1", extra = {}) => applyAction(s, { type: "addCredit", id, customerId, amount: 0, lines: basket, source: "manual", ...extra }, now + 1000);
const cust = (s, id) => s.customers.find((c) => c.id === id);

test("the counter channel is stored only as sms / whatsapp", () => {
  const s = shop();
  assert.equal(cust(s, "c-app").counter, undefined);
  assert.equal(cust(s, "c-wa").counter, "whatsapp");
  const odd = applyAction(s, { type: "addCustomer", id: "c-x", name: "Someone", phone: "—", limit: 100, pin: "1234", counter: "telepathy" }, now).state;
  assert.equal(cust(odd, "c-x").counter, undefined);
});

test("a WhatsApp karné: the purchase waits for the PIN, off the balance and out of the audit chain", () => {
  for (const id of ["c-wa", "c-elder-wa"]) {
    const r = ring(shop(), id);
    assert.equal(r.error, undefined);
    const e = r.state.entries[0];
    assert.equal(e.status, "pending_elder_otp"); assert.equal(e.counterChannel, "whatsapp");
    assert.equal(chainable(e), false);
    assert.equal(balanceOf(r.state, id), 0);
    assert.equal(pendingOf(r.state, id).length, 0, "not something the customer signs in the app");
    assert.equal(elderPendingOf(r.state, id).length, 1);
    // the app can't sign it with a PIN either
    assert.ok(applyAction(r.state, { type: "sign", entryId: "e-1", method: "pin", pin: "1234" }, now + 2000).error);
  }
});

test("a Close Elder karné without a channel stays on the SMS code", () => {
  const e = ring(shop(), "c-elder-sms").state.entries[0];
  assert.equal(e.status, "pending_elder_otp"); assert.equal(e.counterChannel, "sms");
});

test("the right PIN seals it as WHATSAPP_VISUAL_PIN; confirming twice is harmless", () => {
  const s = ring(shop(), "c-wa").state;
  const ok = applyAction(s, { type: "confirmElderOtp", entryId: "e-1", by: "WHATSAPP_VISUAL_PIN" }, now + 5000);
  assert.equal(ok.error, undefined);
  const e = ok.state.entries[0];
  assert.equal(e.status, "signed"); assert.equal(e.confirmedBy, "WHATSAPP_VISUAL_PIN"); assert.equal(e.signedAt, now + 5000);
  assert.equal(chainable(e), true);
  assert.equal(balanceOf(ok.state, "c-wa"), 20);
  const again = applyAction(ok.state, { type: "confirmElderOtp", entryId: "e-1", by: "WHATSAPP_VISUAL_PIN" }, now + 6000);
  assert.equal(again.error, undefined); assert.equal(again.state.entries[0].signedAt, now + 5000);
  // an unknown "by" never invents a method
  const odd = applyAction(s, { type: "confirmElderOtp", entryId: "e-1", by: "MAGIC" }, now + 5000);
  assert.equal(odd.state.entries[0].confirmedBy, "ELDER_SMS_OTP");
});

test("expired or refused: never on the balance", () => {
  const s = ring(shop(), "c-wa").state;
  for (const status of ["expired", "rejected"]) {
    const r = applyAction(s, { type: "closeElderOtp", entryId: "e-1", status }, now + 400_000);
    assert.equal(r.state.entries[0].status, status); assert.equal(balanceOf(r.state, "c-wa"), 0);
    assert.ok(applyAction(r.state, { type: "confirmElderOtp", entryId: "e-1", by: "WHATSAPP_VISUAL_PIN" }, now + 400_001).error, "too late to confirm");
  }
});

test("offline: a WhatsApp purchase is refused (the PIN needs a connection)", () => {
  const r = ring(shop(), "c-wa", "e-off", { offline: true });
  assert.match(r.error, /WhatsApp PIN/);
});

test("waiting purchases count toward the limit", () => {
  let s = shop();
  for (let i = 0; i < 25; i++) s = ring(s, "c-wa", `e-${i}`).state; // 25 × 20 DH = 500 DH waiting: the limit is reached
  assert.match(ring(s, "c-wa", "e-over").error ?? "", /limit/);
});

test("setCounter switches a karné in either direction (and only for a customer of this shop)", () => {
  let s = shop();
  s = applyAction(s, { type: "setCounter", customerId: "c-app", counter: "whatsapp" }, now).state;
  assert.equal(cust(s, "c-app").counter, "whatsapp");
  assert.equal(ring(s, "c-app").state.entries[0].status, "pending_elder_otp");
  s = applyAction(s, { type: "setCounter", customerId: "c-app", counter: null }, now).state;
  assert.equal("counter" in cust(s, "c-app"), false);
  assert.equal(ring(s, "c-app").state.entries[0].status, "pending", "back to signing in the app");
  assert.ok(applyAction(s, { type: "setCounter", customerId: "c-nobody", counter: "sms" }, now).error);
  assert.ok(applyAction(s, { type: "setCounter", customerId: "c-app", counter: "fax" }, now).error);
});
