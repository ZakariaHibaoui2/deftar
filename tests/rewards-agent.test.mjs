import assert from "node:assert/strict";
import test from "node:test";
import { seedState, walletBalance } from "../src/lib/live/model.ts";
import { applyWithRewards, pointsOf, rewardPlan, GOAL_NEW } from "../src/lib/live/rewards-agent.ts";

const DAY = 86400e3;
const T0 = Date.UTC(2026, 10, 1, 9);

function shop() {
  let s = seedState(T0);
  const run = (a, at) => { const r = applyWithRewards(s, a, at); assert.equal(r.error, undefined, `${a.type}: ${r.error}`); s = r.state; return s; };
  run({ type: "openShop", name: "Hanout Si Ahmed", city: "Fès", owner: "Ahmed Berrada", ownerUid: "u1" }, T0);
  run({ type: "addCustomer", id: "c1", name: "Fatima Zahra", phone: "06", limit: 5000, pin: "1234" }, T0);
  let n = 0;
  /** a signed credit, then (an hour later) a payment of it */
  const tab = (amount, at, method = "qr", extra = {}) => {
    const id = `e${n++}`;
    run({ type: "addCredit", id, customerId: "c1", amount, source: "manual" }, at);
    run({ type: "sign", entryId: id, method: "pin", pin: "1234" }, at + 1000);
    return run({ type: "pay", id: `p${n++}`, customerId: "c1", amount, method, ...extra }, at + 3600e3);
  };
  return { get s() { return s; }, run, tab, try: (a, at) => applyWithRewards(s, a, at) };
}

const wallet = (s) => s.customers.find((c) => c.id === "c1").wallet;

test("a card/QR payment earns 1 point per DH; cash earns nothing", () => {
  const h = shop();
  h.tab(120, T0);
  assert.equal(pointsOf(h.s, "c1"), 120);
  h.tab(80, T0 + DAY, "cash");
  assert.equal(pointsOf(h.s, "c1"), 120);
  h.tab(40, T0 + 2 * DAY, "tap");
  assert.equal(pointsOf(h.s, "c1"), 160);
});

test("reaching the goal converts points into wallet cash on its own", () => {
  const h = shop();
  assert.equal(rewardPlan(h.s, "c1", T0).goal, GOAL_NEW);
  h.tab(300, T0); // 300 points = the first goal (300) → 3 DH, no tap needed
  assert.equal(pointsOf(h.s, "c1"), 0);
  assert.equal(wallet(h.s), 3);
  const cash = h.s.rewards.filter((r) => r.kind === "cash");
  assert.equal(cash.length, 1);
  assert.deepEqual([cash[0].points, cash[0].amount, cash[0].goal], [300, 3, 300]);
});

test("the conversion is paid by Deftar: the shop's balance is untouched", () => {
  const h = shop();
  h.tab(300, T0);
  assert.equal(walletBalance(h.s), 300); // the shop got exactly what was paid
});

test("a credit paid back within minutes (round trip) earns nothing", () => {
  const h = shop();
  h.run({ type: "addCredit", id: "rt", customerId: "c1", amount: 200, source: "manual" }, T0);
  h.run({ type: "sign", entryId: "rt", method: "pin", pin: "1234" }, T0 + 1000);
  h.run({ type: "pay", id: "rtp", customerId: "c1", amount: 200, method: "qr" }, T0 + 60_000);
  assert.equal(pointsOf(h.s, "c1"), 0);
  assert.equal(h.s.rewards[0].note, "round_trip");
});

test("at most 300 points a day", () => {
  const h = shop();
  h.tab(250, T0);
  h.tab(250, T0 + 2 * 3600e3);
  const earned = h.s.rewards.filter((r) => r.kind === "earn").reduce((a, r) => a + r.points, 0);
  assert.equal(earned, 300);
  assert.equal(h.s.rewards.find((r) => r.kind === "earn" && r.points === 50).note, "capped");
});

test("only the tab part of an overpayment earns; the wallet top-up part doesn't", () => {
  const h = shop();
  h.tab(100, T0, "qr", { amount: 150 });
  assert.equal(pointsOf(h.s, "c1"), 100);
  assert.equal(wallet(h.s), 50);
});

test("paying with the Deftar wallet earns nothing", () => {
  const h = shop();
  h.run({ type: "topUp", id: "t1", customerId: "c1", amount: 200 }, T0);
  h.tab(100, T0 + DAY, "wallet");
  assert.equal(pointsOf(h.s, "c1"), 0);
});

test("the same payment sent twice earns once", () => {
  const h = shop();
  h.tab(90, T0);
  const pay = h.s.entries.find((e) => e.kind === "payment");
  h.run({ type: "pay", id: pay.id, customerId: "c1", amount: 90, method: "qr" }, T0 + 2 * 3600e3);
  assert.equal(h.s.rewards.filter((r) => r.kind === "earn").length, 1);
});

test("an offline tap earns once it settles", () => {
  const h = shop();
  h.tab(70, T0, "tap", { offline: true });
  assert.equal(pointsOf(h.s, "c1"), 0);
  h.run({ type: "sync" }, T0 + 2 * 3600e3);
  assert.equal(pointsOf(h.s, "c1"), 70);
});

test("the goal follows the customer's own monthly bank spending", () => {
  const h = shop();
  // ~200 DH a week by card for 6 weeks ≈ 860 DH/month → the goal sits at the 1,000 cap or just under
  for (let w = 0; w < 6; w++) h.tab(200, T0 + w * 7 * DAY);
  const now = T0 + 6 * 7 * DAY;
  const plan = rewardPlan(h.s, "c1", now);
  assert.ok(plan.monthly > 600 && plan.monthly < 1000, `monthly ${plan.monthly}`);
  assert.ok(plan.goal >= 600 && plan.goal <= 1000, `goal ${plan.goal}`);
  // after a conversion, the next goal is set from the spending so far, and it holds still until reached
  assert.ok(h.s.rewards.some((r) => r.kind === "cash"));
  h.tab(150, now + DAY);
  assert.equal(rewardPlan(h.s, "c1", now + DAY).goal, plan.goal);
  // a light spender: a first goal of 300 that doesn't move while they pay
  const l = shop();
  l.tab(30, T0); l.tab(30, T0 + 10 * DAY);
  assert.equal(rewardPlan(l.s, "c1", T0 + 20 * DAY).goal, 300);
  assert.equal(pointsOf(l.s, "c1"), 60);
});

test("a blocked fraud attempt pauses earning and cashing; clearing it resumes", () => {
  const h = shop();
  h.tab(250, T0);
  h.run({ type: "simulateFraud", id: "f1", customerId: "c1", amount: 900, verdict: { score: 0.95, factors: [] } }, T0 + DAY);
  h.tab(100, T0 + 2 * DAY);
  assert.equal(pointsOf(h.s, "c1"), 250); // the second payment earned nothing
  assert.equal(rewardPlan(h.s, "c1", T0 + 2 * DAY).paused, true);
  const before = wallet(h.s);
  h.run({ type: "resolveFraud", alertId: "f1", status: "cleared" }, T0 + 3 * DAY);
  h.tab(100, T0 + 4 * DAY); // 350 points ≥ goal → cashed
  assert.ok(wallet(h.s) > before);
});
