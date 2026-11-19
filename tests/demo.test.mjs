import test from "node:test";
import assert from "node:assert/strict";
import { balanceOf, pendingOf, seedState, scoreOf } from "../src/lib/live/model.ts";
import { buildDemo, clearDemo, hasDemo } from "../src/lib/live/demo.ts";

const now = Date.UTC(2026, 10, 20, 15);

test("demo: a believable month that follows the ledger rules, removable in one go", () => {
  const empty = seedState(now);
  const { state, counts } = buildDemo(empty, now);
  assert.ok(hasDemo(state));
  assert.ok(counts.items >= 12 && counts.customers === 8 && counts.lines >= 40, JSON.stringify(counts));
  const owing = state.customers.filter((c) => balanceOf(state, c.id) > 0);
  assert.ok(owing.length >= 3, "several neighbours owe money");
  for (const c of state.customers) assert.ok(balanceOf(state, c.id) <= c.limit + 0.01, `${c.name} within limit`);
  assert.ok(state.customers.some((c) => pendingOf(state, c.id).length), "some lines wait for a signature");
  assert.ok(state.entries.some((e) => e.status === "rejected"), "one refused line");
  assert.ok(state.entries.some((e) => e.kind === "payment" && e.checkoutId), "QR purchases");
  assert.ok(state.entries.some((e) => e.kind === "topup"), "wallet top-ups");
  const oldest = Math.min(...state.entries.map((e) => e.createdAt));
  assert.ok(now - oldest > 25 * 86400000, "history spans the month");
  assert.ok(state.entries.every((e) => !e.lines || e.lines.every((l) => state.items.some((i) => i.name === l.name && i.price === l.price))), "only published items, at their price");
  assert.ok(scoreOf(state).score > 0);
  const again = buildDemo(empty, now);
  assert.equal(JSON.stringify(again.state.entries), JSON.stringify(state.entries), "same demo every time");
  const cleared = clearDemo(state);
  assert.ok(!hasDemo(cleared.state) && cleared.state.entries.length === empty.entries.length && cleared.state.customers.length === empty.customers.length);
});

test("demo: one tab is more than 30 days old (the overdue case)", async () => {
  const { oldestOpenDays } = await import("../src/lib/live/model.ts");
  const { state } = buildDemo(seedState(now), now);
  assert.ok(state.customers.some((c) => oldestOpenDays(state, c.id, now) > 30));
});
