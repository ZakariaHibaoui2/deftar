import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// Load the actual TSX store without adding a test framework or a browser runtime.
const filename = fileURLToPath(new URL("../src/lib/dafter/store.tsx", import.meta.url));
const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2020,
  },
});
const storeModule = { exports: {} };
new Function("require", "module", "exports", outputText)(
  createRequire(filename), storeModule, storeModule.exports,
);
const { initialState, reducer, FATIMA } = storeModule.exports;
const act = (s, type, extra = {}) => reducer(s, { type, at: 1, ...extra });
const balance = (s, id = FATIMA) => s.customers.find((c) => c.id === id).balance;

test("the complete journey reconciles customer, merchant, and network totals", () => {
  const seed = initialState();
  let s = seed;
  for (const type of ["voiceRecord", "sign", "pay", "goOffline", "tapOffline", "goOnline"]) {
    s = act(s, type);
  }
  assert.equal(balance(s), 198.5);
  assert.equal(balance(s, "c-khadija"), 41);
  assert.equal(s.wallet, 481);
  assert.equal(s.takingsDigital, 481);
  assert.equal(s.network.volume - seed.network.volume, 245);
  assert.equal(s.network.ledger - seed.network.ledger, 86.5);
  assert.equal(s.entries.filter((e) => e.status === "queued").length, 0);
});

test("signing requires an existing pending entry", () => {
  const s = initialState();
  assert.equal(act(s, "sign"), s);
});

test("replayed voice and signature callbacks cannot duplicate credit", () => {
  let s = act(initialState(), "voiceRecord");
  assert.equal(act(s, "voiceRecord"), s);
  s = act(s, "sign");
  assert.equal(act(s, "sign"), s);
  assert.equal(balance(s), 398.5);
});

for (const amount of [0, -50, NaN, Infinity, -Infinity, 10_000, 0.001]) {
  test(`payment rejects invalid or excessive amount ${amount}`, () => {
    const s = initialState();
    assert.equal(act(s, "pay", { amount }), s);
  });
}

test("full repayment settles only the actual outstanding balance", () => {
  let s = act(act(initialState(), "voiceRecord"), "sign");
  s = act(s, "pay", { amount: balance(s) });
  assert.equal(balance(s), 0);
  assert.equal(s.wallet, 634.5);
  assert.equal(s.entries.find((e) => e.id === "e-pay").amount, 398.5);
  assert.equal(act(s, "pay"), s);
});

test("payments round consistently to cents in every total", () => {
  const s = act(initialState(), "pay", { amount: 25.126 });
  assert.equal(s.entries.find((e) => e.id === "e-pay").amount, 25.13);
  assert.equal(balance(s), 286.87);
  assert.equal(s.wallet, 261.13);
});

test("reconnect without queued payments cannot invent a transaction", () => {
  const s = initialState();
  const online = act(s, "goOnline");
  assert.equal(online.feed, s.feed);
  assert.equal(online.wallet, s.wallet);
  assert.equal(online.network.volume, s.network.volume);
});

test("offline capture requires an outage and settles once on reconnect", () => {
  const seed = initialState();
  assert.equal(act(seed, "tapOffline"), seed);
  let s = act(act(seed, "goOffline"), "tapOffline");
  assert.equal(s.wallet, seed.wallet);
  assert.equal(s.network.volume, seed.network.volume);
  assert.equal(act(s, "tapOffline"), s);
  s = act(s, "goOnline");
  const again = act(s, "goOnline");
  assert.equal(s.wallet, seed.wallet + 45);
  assert.equal(s.network.volume, seed.network.volume + 45);
  assert.equal(again.wallet, s.wallet);
  assert.equal(again.network.volume, s.network.volume);
  assert.equal(again.feed.filter((t) => t.id === "o-tap").length, 1);
});

test("financing needs an offer and preserves its accepted status on replay", () => {
  const seed = initialState();
  assert.equal(act(seed, "acceptOffer"), seed);
  const accepted = act(act(seed, "scoreUp"), "acceptOffer");
  assert.equal(act(accepted, "acceptOffer"), accepted);
  assert.equal(act(accepted, "scoreUp").offer.status, "accepted");
  assert.equal(accepted.feed.filter((t) => t.id === "o-loan").length, 1);
});

test("fraud replay never moves money or increments blocks twice", () => {
  const seed = initialState();
  const blocked = act(seed, "fraud");
  assert.equal(blocked.wallet, seed.wallet);
  assert.equal(balance(blocked), balance(seed));
  assert.equal(blocked.network.blocked, seed.network.blocked + 1);
  assert.equal(act(blocked, "fraud"), blocked);
});

test("rapid Next finishes prerequisites even when scene timers were cancelled", () => {
  let s = initialState();
  s = act(s, "prepareStep", { step: 2 });
  assert.equal(s.entries.find((e) => e.id === "e-voice").status, "pending");
  s = act(s, "prepareStep", { step: 3 });
  assert.equal(balance(s), 398.5);
  s = act(s, "prepareStep", { step: 4 });
  assert.equal(balance(s), 198.5);
  s = act(s, "prepareStep", { step: 5 });
  assert.equal(s.online, true);
  assert.equal(s.entries.find((e) => e.id === "e-tap").status, "settled");
  assert.equal(s.wallet, 481);
  s = act(s, "prepareStep", { step: 6 });
  assert.equal(s.fraud.resolution, "blocked");
  s = act(s, "prepareStep", { step: 7 });
  assert.equal(s.score, 712);
  assert.equal(s.merchantOverlay.kind, "none");
  assert.equal(s.customerOverlay.kind, "none");
});

test("scene prerequisites preserve the customer's selected payment", () => {
  let s = act(act(initialState(), "voiceRecord"), "sign");
  s = act(s, "pay", { amount: 100 });
  s = act(s, "prepareStep", { step: 5 });
  assert.equal(balance(s), 298.5);
  assert.equal(s.wallet, 381);
  assert.equal(s.entries.find((e) => e.id === "e-pay").amount, 100);
});

test("reset restores seed state after every scenario mutation", () => {
  let s = act(initialState(), "prepareStep", { step: 7 });
  s = act(s, "acceptOffer");
  assert.deepEqual(act(s, "reset"), initialState());
});
