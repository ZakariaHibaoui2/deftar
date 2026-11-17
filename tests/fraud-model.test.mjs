import assert from "node:assert/strict";
import test from "node:test";
import { fraudModel, scoreTransfer } from "../src/lib/live/fraud-model.ts";

test("fraud model trains to a realistic held-out AUC (not a perfect, overfit 1.0)", () => {
  const m = fraudModel();
  assert.ok(m.auc > 0.85 && m.auc < 0.99, `AUC ${m.auc}`);
  assert.equal(m.trees, 60);
});

test("a SIM-swap takeover scores high and is explained by its signals", () => {
  const r = scoreTransfer({ simSwapHours: 3, newDevice: 1, distanceKm: 300, amountRatio: 11, beneficiaryDays: 2, nightHour: 0 });
  assert.ok(r.score >= 0.9, `score ${r.score}`);
  const labels = r.factors.map((f) => f.label);
  assert.ok(labels.includes("SIM re-issued recently") && labels.includes("Impossible travel"));
  assert.ok(Math.abs(r.factors.reduce((a, f) => a + f.weight, 0) - 1) < 0.05);
});

test("an ordinary purchase scores low", () => {
  const r = scoreTransfer({ simSwapHours: 999, newDevice: 0, distanceKm: 3, amountRatio: 1, beneficiaryDays: 300, nightHour: 0 });
  assert.ok(r.score < 0.2, `score ${r.score}`);
});
