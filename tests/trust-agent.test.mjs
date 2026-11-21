import assert from "node:assert/strict";
import test from "node:test";
import { customerTrust } from "../src/lib/live/trust-agent.ts";

const DAY = 86400e3;
const NOW = Date.UTC(2026, 10, 21);
const cust = (limit = 500) => ({ id: "c1", name: "Fatima Zahra", phone: "06", hue: 1, limit, since: "2025", pin: "1234", wallet: 0 });
let n = 0;
const credit = (daysAgo, amount, status = "signed") => ({ id: `e${n++}`, customerId: "c1", kind: "credit", amount, source: "manual", status, createdAt: NOW - daysAgo * DAY });
const pay = (daysAgo, amount, extra = {}) => ({ id: `p${n++}`, customerId: "c1", kind: "payment", amount, source: "cash", status: "settled", createdAt: NOW - daysAgo * DAY, ...extra });
const state = (entries, limit) => ({ customers: [cust(limit)], entries });

test("a new customer is graded 'new', with no suggestion", () => {
  const v = customerTrust(state([credit(2, 40)], 500), "c1", NOW);
  assert.equal(v.level, "new");
  assert.equal(v.stars, 3);
  assert.equal(v.suggestion, undefined);
});

test("a good payer gets 4-5 stars and a raise to approve", () => {
  const e = [credit(120, 100), pay(100, 100), credit(90, 150), pay(75, 150), credit(60, 120), pay(40, 120), credit(30, 80), pay(10, 80)];
  const v = customerTrust(state(e, 200), "c1", NOW);
  assert.equal(v.level, "good");
  assert.ok(v.stars >= 4);
  assert.equal(v.stats.onTime, 4);
  assert.deepEqual(v.suggestion, { kind: "raise", from: 200, to: 300 });
  assert.equal(v.warn, undefined);
});

test("no raise for a good payer who never gets near the limit (no endless raises)", () => {
  const e = [credit(120, 100), pay(100, 100), credit(90, 150), pay(75, 150), credit(60, 120), pay(40, 120), credit(30, 80), pay(10, 80)];
  const v = customerTrust(state(e, 1200), "c1", NOW);
  assert.equal(v.level, "good");
  assert.equal(v.suggestion, undefined);
});

test("a late payer with an old open tab is risky, gets a lower limit and a warning", () => {
  const e = [credit(200, 200), pay(140, 200), credit(130, 200), pay(80, 200), credit(75, 300), credit(70, 150)];
  const v = customerTrust(state(e, 600), "c1", NOW);
  assert.equal(v.level, "risky");
  assert.ok(v.stars <= 2);
  assert.equal(v.stats.late, 2);
  assert.deepEqual(v.suggestion, { kind: "lower", from: 600, to: 450 });
  assert.ok(v.warn);
});

test("round trips (credit paid back within minutes) do not build trust", () => {
  const e = [];
  for (let i = 0; i < 5; i++) { const c = credit(10 + i, 100); e.push(c, { ...pay(0, 100), createdAt: c.createdAt + 60_000 }); }
  const v = customerTrust(state(e, 500), "c1", NOW);
  assert.equal(v.stats.ignored, 5);
  assert.equal(v.stats.onTime, 0);
  assert.equal(v.level, "new");
});

test("unsigned or rejected credits and disputed cash do not count as history", () => {
  const e = [credit(5, 50, "pending"), credit(4, 50, "rejected"), pay(3, 20, { confirm: "disputed" })];
  const v = customerTrust(state(e, 500), "c1", NOW);
  assert.equal(v.stats.confirmed, 0);
  assert.equal(v.stats.disputes, 2);
});
