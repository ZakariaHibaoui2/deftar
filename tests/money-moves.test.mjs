// Money in and out: co-signed cash repayments, paying more than the tab, and the shop owner's withdrawals.
// node --test tests/money-moves.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {
  applyAction, balanceOf, heldBalance, HOLD_MS, payoutStatus, seedState, toConfirmOf, validRib, walletBalance, withdrawable,
} from "../src/lib/live/model.ts";
import { buildDemo, clearDemo } from "../src/lib/live/demo.ts";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { fileURLToPath } from "node:url";

// the i18n files import without extensions (Next resolves them); load them the way tests/i18n.test.mjs does
const cache = new Map();
function load(filename) {
  if (cache.has(filename)) return cache.get(filename);
  const loaded = { exports: {} };
  const require = createRequire(filename);
  const local = (name) => (name.startsWith(".") ? load(path.resolve(path.dirname(filename), name + ".ts")) : require(name));
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  new Function("require", "module", "exports", outputText)(local, loaded, loaded.exports);
  cache.set(filename, loaded.exports);
  return loaded.exports;
}
const { translate } = load(fileURLToPath(new URL("../src/lib/i18n/translate.ts", import.meta.url)));

const now = Date.UTC(2026, 10, 21, 14);
const DAY = 86_400_000;
const RIB = "007780000123456789012396"; // key 96: the whole number is divisible by 97

/** A shop with one customer who owes 214 DH (signed) and has 54 DH in their wallet; `paid` DH already came in by QR. */
function shop(paid = 0) {
  const s = seedState(now);
  return {
    ...s,
    merchant: { ...s.merchant, name: "Hanout Test", owner: "Test Owner", first: "Test", ownerUid: "u-owner" },
    customers: [
      { id: "c-1", name: "First Customer", phone: "—", hue: 1, limit: 2000, since: "2026", pin: "1234", wallet: 54, family: ["c-2"] },
      { id: "c-2", name: "Second Customer", phone: "—", hue: 2, limit: 500, since: "2026", pin: "4321", wallet: 0 },
    ],
    entries: [
      { id: "s-1", customerId: "c-1", kind: "credit", amount: 214, source: "manual", status: "signed", createdAt: now - DAY },
      ...(paid ? [{ id: "q-0", customerId: "c-2", kind: "payment", amount: paid, source: "qr", status: "settled", createdAt: now - 2 * DAY }] : []),
    ],
  };
}
const run = (s, a, t = now) => applyAction(s, a, t);
const ok = (r) => { assert.equal(r.error, undefined); return r.state; };

/* ------------------------- co-signed cash ------------------------- */

test("a cash repayment lowers the tab at once and waits for the customer's confirmation", () => {
  const s = ok(run(shop(), { type: "pay", id: "p-1", customerId: "c-1", amount: 100, method: "cash" }));
  const e = s.entries.find((x) => x.id === "p-1");
  assert.equal(e.confirm, "waiting");
  assert.equal(balanceOf(s, "c-1"), 114);
  assert.equal(s.merchant.cashToday, 100);
  assert.deepEqual(toConfirmOf(s, "c-1").map((x) => x.id), ["p-1"]);

  assert.equal(run(s, { type: "sign", entryId: "p-1", method: "pin", pin: "0000" }).error, "Wrong PIN");
  const signed = ok(run(s, { type: "sign", entryId: "p-1", method: "pin", pin: "1234" }, now + 1000));
  const c = signed.entries.find((x) => x.id === "p-1");
  assert.equal(c.confirm, "confirmed");
  assert.equal(c.signedWith, "pin");
  assert.equal(c.status, "settled");
  assert.equal(balanceOf(signed, "c-1"), 114);
  assert.equal(toConfirmOf(signed, "c-1").length, 0);
  // confirming twice is harmless; disputing after confirming is refused
  assert.equal(run(signed, { type: "sign", entryId: "p-1", method: "fingerprint" }).error, undefined);
  assert.equal(run(signed, { type: "reject", entryId: "p-1" }).error, "This payment is already confirmed");
});

test("the customer can say a cash payment isn't right: the shop sees it, the amount stays", () => {
  const s = ok(run(shop(), { type: "pay", id: "p-1", customerId: "c-1", amount: 100, method: "cash" }));
  const d = ok(run(s, { type: "reject", entryId: "p-1" }));
  assert.equal(d.entries.find((x) => x.id === "p-1").confirm, "disputed");
  assert.equal(balanceOf(d, "c-1"), 114);
  assert.equal(toConfirmOf(d, "c-1").length, 0);
});

test("card, tap and wallet repayments need no confirmation; credit signing still works", () => {
  for (const method of ["qr", "tap", "wallet"]) {
    const s = ok(run(shop(), { type: "pay", id: `p-${method}`, customerId: "c-1", amount: 20, method }));
    assert.equal(s.entries.find((x) => x.id === `p-${method}`).confirm, undefined);
    assert.equal(run(s, { type: "sign", entryId: `p-${method}`, method: "pin", pin: "1234" }).error, "Entry not found");
  }
  const s = ok(run(shop(), { type: "addCredit", id: "e-1", customerId: "c-1", amount: 30, source: "manual" }));
  const signed = ok(run(s, { type: "sign", entryId: "e-1", method: "pin", pin: "1234" }));
  assert.equal(signed.entries.find((x) => x.id === "e-1").status, "signed");
  assert.equal(balanceOf(signed, "c-1"), 244);
});

/* ------------------------- paying more than the tab ------------------------- */

test("paying more than the tab by card: the tab is cleared and the rest lands in the customer's wallet", () => {
  const before = shop();
  const s = ok(run(before, { type: "pay", id: "p-1", customerId: "c-1", amount: 300, method: "qr" }));
  assert.equal(balanceOf(s, "c-1"), 0);
  assert.equal(s.customers[0].wallet, 140);
  assert.equal(s.entries.find((x) => x.id === "p-1").amount, 214);
  const top = s.entries.find((x) => x.id === "p-1-wallet");
  assert.equal(top.kind, "topup");
  assert.equal(top.amount, 86);
  // the shop only receives what was owed; the extra belongs to the customer
  assert.equal(walletBalance(s) - walletBalance(before), 214);
  // a retried request changes nothing
  const again = run(s, { type: "pay", id: "p-1", customerId: "c-1", amount: 300, method: "qr" });
  assert.equal(again.state.customers[0].wallet, 140);
  assert.equal(again.state.entries.length, s.entries.length);
});

test("tap overpayment also tops up; cash, wallet, offline and family overpayments are refused", () => {
  const tap = ok(run(shop(), { type: "pay", id: "p-t", customerId: "c-1", amount: 250, method: "tap" }));
  assert.equal(tap.customers[0].wallet, 90);
  const refused = "The tab is only 214.00 DH";
  assert.equal(run(shop(), { type: "pay", id: "p", customerId: "c-1", amount: 250, method: "cash" }).error, refused);
  assert.equal(run(shop(), { type: "pay", id: "p", customerId: "c-1", amount: 250, method: "wallet" }).error, refused);
  assert.equal(run(shop(), { type: "pay", id: "p", customerId: "c-1", amount: 250, method: "qr", offline: true }).error, refused);
  assert.equal(run(shop(), { type: "pay", id: "p", customerId: "c-1", amount: 250, method: "qr", payer: "c-2" }).error, refused);
  // a family member can still pay the exact tab
  assert.equal(balanceOf(ok(run(shop(), { type: "pay", id: "p", customerId: "c-1", amount: 214, method: "qr", payer: "c-2" })), "c-1"), 0);
  // nothing owed: use Top up instead
  const settled = ok(run(shop(), { type: "pay", id: "p", customerId: "c-1", amount: 214, method: "qr" }));
  assert.equal(run(settled, { type: "pay", id: "p2", customerId: "c-1", amount: 10, method: "qr" }).error, "Nothing to pay: the tab is settled");
});

/* ------------------------- withdrawals ------------------------- */

test("RIB check: 24 digits whose number is divisible by 97", () => {
  assert.equal(validRib(RIB), true);
  assert.equal(validRib(RIB.slice(0, 23) + "7"), false);
  assert.equal(validRib(RIB.slice(0, 23)), false);
  assert.equal(validRib("00778000012345678901239a"), false);
});

test("cash at an agent: instant, 2 DH fee, taken from the balance", () => {
  const s = ok(run(shop(500), { type: "withdraw", id: "w-1", amount: 100, to: "agent", speed: "nextday" }));
  const p = s.payouts[0];
  assert.equal(p.fee, 2);
  assert.equal(p.speed, "instant"); // an agent pickup is always instant
  assert.equal(payoutStatus(p, now), "paid");
  assert.equal(walletBalance(s), 398);
  // retried: no second withdrawal
  assert.equal(run(s, { type: "withdraw", id: "w-1", amount: 100, to: "agent", speed: "instant" }).state.payouts.length, 1);
});

test("bank withdrawals need a valid RIB, and a new RIB waits 24 hours", () => {
  const base = shop(500);
  assert.equal(run(base, { type: "withdraw", id: "w", amount: 50, to: "bank", speed: "instant" }).error, "Add your bank account (RIB) first");
  assert.equal(run(base, { type: "setPayoutAccount", rib: "123" }).error, "This RIB isn't valid. Check the 24 digits.");
  const s = ok(run(base, { type: "setPayoutAccount", rib: "0077 8000 0123 4567 8901 2396" }));
  assert.deepEqual({ ...s.payoutAccount }, { holder: "Test Owner", bank: "007", last4: "2396", addedAt: now });
  assert.equal(JSON.stringify(s).includes(RIB), false, "the full RIB is never kept in the shared ledger");
  assert.equal(run(s, { type: "withdraw", id: "w", amount: 50, to: "bank", speed: "instant" }, now + HOLD_MS - 1).error, "A new bank account can receive money 24 hours after it was added");
  const paid = ok(run(s, { type: "withdraw", id: "w", amount: 50, to: "bank", speed: "instant" }, now + HOLD_MS));
  assert.equal(payoutStatus(paid.payouts[0], now + HOLD_MS), "paid");
  // saving the same account again doesn't restart the 24 h wait; a different one does
  assert.equal(run(s, { type: "setPayoutAccount", rib: RIB }, now + 5000).state.payoutAccount.addedAt, now);
});

test("next-day transfer is free, arrives at 09:00 Morocco time, and a returned one gives the money back", () => {
  let s = ok(run(shop(500), { type: "setPayoutAccount", rib: RIB }, now - 2 * DAY));
  s = ok(run(s, { type: "withdraw", id: "w-n", amount: 200, to: "bank", speed: "nextday" }));
  const p = s.payouts[0];
  assert.equal(p.fee, 0);
  assert.equal(p.eta, Date.UTC(2026, 10, 22, 8));
  assert.equal(payoutStatus(p, now), "processing");
  assert.equal(payoutStatus(p, p.eta), "paid");
  assert.equal(walletBalance(s), 300);
  const back = ok(run(s, { type: "failPayout", id: "w-n" }, now + 1000));
  assert.equal(payoutStatus(back.payouts[0], now + 1000), "failed");
  assert.equal(back.payouts[0].reason, "Returned by the bank");
  assert.equal(walletBalance(back), 500);
  // an instant (already paid) transfer can't be returned
  const inst = ok(run(back, { type: "withdraw", id: "w-i", amount: 20, to: "bank", speed: "instant" }));
  assert.equal(run(inst, { type: "failPayout", id: "w-i" }).error, "This withdrawal was already paid");
});

test("withdrawals can't exceed what is available (fee included) or the daily limit", () => {
  const s = shop(100);
  assert.equal(run(s, { type: "withdraw", id: "w", amount: 99, to: "agent", speed: "instant" }).error, "You can withdraw up to 98.00 DH");
  assert.equal(run(s, { type: "withdraw", id: "w", amount: 5, to: "agent", speed: "instant" }).error, "Withdraw at least 10 DH");
  ok(run(s, { type: "withdraw", id: "w", amount: 98, to: "agent", speed: "instant" }));

  const rich = shop(9000);
  const first = ok(run(rich, { type: "withdraw", id: "w1", amount: 2000, to: "agent", speed: "instant" }));
  assert.equal(run(first, { type: "withdraw", id: "w2", amount: 10, to: "agent", speed: "instant" }).error, "Daily limit reached: 0.00 DH left today");
  // a new day, a new limit
  assert.equal(run(first, { type: "withdraw", id: "w2", amount: 10, to: "agent", speed: "instant" }, now + DAY).error, undefined);
});

test("payments from a customer with a blocked fraud attempt are held for 24 h or until the case is reviewed", () => {
  let s = ok(run(shop(), { type: "pay", id: "p-1", customerId: "c-1", amount: 200, method: "qr" }));
  s = ok(run(s, { type: "simulateFraud", id: "f-1", customerId: "c-1", amount: 900, verdict: { score: 0.9, factors: [] } }));
  assert.equal(heldBalance(s, now), 200);
  assert.equal(withdrawable(s, now), 0);
  assert.equal(run(s, { type: "withdraw", id: "w", amount: 50, to: "agent", speed: "instant" }).error, "You can withdraw up to 0.00 DH");
  assert.equal(heldBalance(s, now + HOLD_MS), 0);
  const cleared = ok(run(s, { type: "resolveFraud", alertId: "f-1", status: "cleared" }));
  assert.equal(withdrawable(cleared, now), 200);
});

/* ------------------------- demo data and translations ------------------------- */

test("demo data adds a ready bank account and confirms most cash payments; removing the demo takes it away", () => {
  const { state } = buildDemo(shop(), now);
  assert.equal(state.payoutAccount.demo, true);
  assert.ok(state.payoutAccount.addedAt + HOLD_MS <= now);
  const cash = state.entries.filter((e) => e.kind === "payment" && e.source === "cash");
  assert.ok(cash.length > 0);
  assert.ok(cash.every((e) => e.confirm));
  assert.ok(cash.filter((e) => e.confirm === "confirmed").length >= cash.length / 2);
  const cleared = clearDemo(state).state;
  assert.equal(cleared.payoutAccount, undefined);
  // the owner's own account is never replaced by the demo
  const own = ok(run(shop(), { type: "setPayoutAccount", rib: RIB }));
  assert.equal(buildDemo(own, now).state.payoutAccount.demo, undefined);
});

test("new server messages translate to French and Darija, amounts kept", () => {
  assert.equal(translate("fr", "You can withdraw up to 98.00 DH"), "Vous pouvez retirer jusqu'à 98.00 DH");
  assert.equal(translate("ar", "Withdraw at least 10 DH"), "جبد على الأقل 10 درهم");
  assert.equal(translate("fr", "Daily limit reached: 0.00 DH left today"), "Plafond du jour atteint : il reste 0,00 DH aujourd'hui");
  assert.equal(translate("fr", "Deftar: your cash pickup code is {code}. Show it with your ID at any cash agent to collect {amount} DH. Never share it.", { code: "12345678", amount: "100" }),
    "Deftar : votre code de retrait est 12345678. Présentez-le avec votre pièce d'identité chez un agent pour retirer 100 DH. Ne le partagez jamais.");
  assert.notEqual(translate("ar", "Withdrawal of 50.00 DH to the bank, arriving tomorrow"), "Withdrawal of 50.00 DH to the bank, arriving tomorrow");
});
