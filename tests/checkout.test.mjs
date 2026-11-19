import test from "node:test";
import assert from "node:assert/strict";
import { applyAction, balanceOf, seedState as emptyStore } from "../src/lib/live/model.ts";
// in-memory fixture only (never written anywhere): an empty store with one customer who owes a signed line
const seedState = (t) => {
  const s = emptyStore(t);
  const pub = (id, name, price) => ({ id, name, price, description: "", stock: null, status: "published", createdAt: t, updatedAt: t, publishedAt: t });
  return { ...s, items: [pub("i-milk", "Milk 1L", 7), pub("i-bread", "Bread", 1.5), pub("i-milk2", "Milk", 7)], customers: [{ id: "c-fatima", name: "Test customer", phone: "—", hue: 1, limit: 1000, since: "2026", pin: "1234", wallet: 54 },
    { id: "c-omar", name: "Second customer", phone: "—", hue: 2, limit: 500, since: "2026", pin: "1234", wallet: 0 },
    { id: "c-youssef", name: "Third customer", phone: "—", hue: 3, limit: 500, since: "2026", pin: "1234", wallet: 0 }],
    entries: [{ id: "s-1", customerId: "c-fatima", kind: "credit", amount: 214, source: "manual", status: "signed", createdAt: t - 1000 }] };
};
const now = Date.UTC(2026, 10, 16, 14);
const basket = [{ name: "Milk 1L", qty: 2, price: 7 }, { name: "Bread", qty: 1, price: 1.5 }];
const create = (state, extra = {}) => applyAction(state, { type: "createCheckout", id: "test-order", lines: basket, ...extra }, now);

test("checkout uses the basket total, persists receipt, and does not repay old credit", () => {
  const initial = seedState(now), owed = balanceOf(initial, "c-fatima");
  const created = create(initial);
  assert.equal(created.error, undefined);
  assert.equal(created.state.checkouts[0].amount, 15.5);
  const result = applyAction(created.state, { type: "payCheckout", checkoutId: "test-order", customerId: "c-fatima", method: "wallet" }, now + 1000);
  assert.equal(result.error, undefined);
  assert.equal(balanceOf(result.state, "c-fatima"), owed);
  assert.equal(result.state.customers[0].wallet, 38.5);
  assert.equal(result.state.entries[0].checkoutId, "test-order");
  assert.deepEqual(result.state.entries[0].lines, basket);
  assert.equal(result.state.checkouts[0].status, "paid");
  const replay = applyAction(result.state, { type: "payCheckout", checkoutId: "test-order", customerId: "c-fatima", method: "wallet" }, now + 2000);
  assert.equal(replay.state, result.state);
  assert.equal(replay.state.customers[0].wallet, 38.5);
});
test("checkout expires, prevents wrong-customer payment, and cannot be paid twice by another account", () => {
  const state = create(seedState(now), { customerId: "c-fatima" }).state;
  const action = { type: "payCheckout", checkoutId: "test-order", customerId: "c-fatima", method: "qr" };
  // addressed to one customer: payable remotely for 24 h, then expired
  assert.equal(applyAction(state, action, now + 600000).error, undefined);
  assert.match(applyAction(state, action, now + 24 * 3600_000 + 1).error, /expired/);
  // an anonymous counter QR still expires after 10 minutes
  const counter = create(seedState(now)).state;
  assert.match(applyAction(counter, { ...action, customerId: "c-fatima" }, now + 600000 + 1).error, /expired/);
  assert.match(applyAction(state, { ...action, customerId: "c-omar" }, now).error, /another customer/);
  const paid = applyAction(state, action, now).state;
  assert.match(applyAction(paid, { ...action, customerId: "c-omar" }, now).error, /another customer/);
});
test("checkout rejects malformed baskets and insufficient wallet funds", () => {
  for (const lines of [[], [{ name: "Milk", qty: -1, price: 7 }], [{ name: "Milk", qty: 1.5, price: 7 }], [{ name: "Not published", qty: 1, price: 5 }]]) assert.ok(create(seedState(now), { lines }).error);
  const state = create(seedState(now)).state;
  const failed = applyAction(state, { type: "payCheckout", checkoutId: "test-order", customerId: "c-youssef", method: "wallet" }, now);
  assert.ok(failed.error);
  assert.equal(failed.state, state);
});

test("a shop can only charge its published items, at the published price", () => {
  const s = seedState(now);
  const r = applyAction(s, { type: "addCredit", id: "e-x", customerId: "c-omar", amount: 0, source: "manual", lines: [{ name: "Caviar", qty: 1, price: 3 }] }, now);
  assert.match(r.error ?? "", /published/);
  const ok = applyAction(s, { type: "addCredit", id: "e-y", customerId: "c-omar", amount: 0, source: "manual", lines: [{ name: "bread", qty: 2, price: 0.01 }] }, now);
  assert.equal(ok.error, undefined);
  assert.deepEqual(ok.state.entries[0].lines, [{ name: "Bread", qty: 2, price: 1.5 }]);
  const draft = { ...s, items: s.items.map((i) => (i.name === "Bread" ? { ...i, status: "draft" } : i)) };
  assert.ok(applyAction(draft, { type: "createCheckout", id: "ck-d", lines: [{ name: "Bread", qty: 1, price: 1.5 }] }, now).error, "drafts can't be charged");
  const low = { ...s, items: s.items.map((i) => (i.name === "Bread" ? { ...i, stock: 1 } : i)) };
  assert.match(applyAction(low, { type: "createCheckout", id: "ck-s", lines: [{ name: "Bread", qty: 2, price: 1.5 }] }, now).error ?? "", /stock/);
});
