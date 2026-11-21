// Money in and out, end to end through the real API of a built app (run `npx next build` first):
//   node --test tests/money-flow.mjs
// Starts its own `next start` on port 3232 with a throwaway data folder (never .data), SMS/email in dry run and
// on-screen codes allowed (test-only switch), then plays: a cash repayment the customer confirms on their phone,
// paying more than the tab by card (the rest goes to the wallet), and the owner withdrawing as cash at an agent
// and to a new bank account (24 h wait). Also checks who may do what.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";

const PORT = 3232;
const BASE = `http://localhost:${PORT}`;
const DATA = mkdtempSync(path.join(tmpdir(), "dafter-money-"));
const ADMIN_CODE = "93746150";
const RIB = "007780000123456789012396";
let server;

before(async () => {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    cwd: path.resolve(import.meta.dirname, ".."), stdio: "ignore",
    env: { ...process.env, DAFTER_DATA_DIR: DATA, NOTIFY_DRY_RUN: "1", EMAIL_DRY_RUN: "1", DAFTER_ALLOW_SCREEN_CODES: "1", DAFTER_ADMIN_CODE: ADMIN_CODE, RESEND_API_KEY: "", SMTP_USER: "", PORT: String(PORT) },
  });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${BASE}/api/live/state`)).ok) return; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("test server did not start");
});
after(() => { server?.kill(); setTimeout(() => rmSync(DATA, { recursive: true, force: true }), 1500); });

/** One person's device: keeps its own cookies. Money-moving actions confirm the PIN once when asked, like the app. */
function device(pin = "2580") {
  const jar = new Map();
  const call = async (method, url, body) => {
    const res = await fetch(BASE + url, {
      method, headers: { "Content-Type": "application/json", Origin: BASE, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    return { status: res.status, ...(await res.json().catch(() => ({}))) };
  };
  const act = async (action) => {
    let r = await call("POST", "/api/live/action", { action });
    if (r.needPin) { assert.ok((await call("POST", "/api/auth/step-up", { pin })).ok, "PIN step-up"); r = await call("POST", "/api/live/action", { action }); }
    return r;
  };
  return { post: (u, b) => call("POST", u, b ?? {}), get: (u) => call("GET", u), act };
}

async function signUp(d, target, name, extra = {}) {
  const s = await d.post("/api/auth/start", { channel: "phone", target, lang: "en" });
  assert.ok(s.ok, JSON.stringify(s));
  const v = await d.post("/api/auth/verify", { channel: "phone", target, code: s.preview.code });
  assert.ok(v.ok && v.isNew, JSON.stringify(v));
  const r = await d.post("/api/auth/signup", { signupToken: v.signupToken, name, pin: "2580", lang: "en", ...extra });
  assert.ok(r.ok, JSON.stringify(r));
  return r;
}

const owner = device(), customer = device();
const entryOf = (state, id) => state.entries.find((e) => e.id === id);
let cid;

test("a shop with one customer who signed a 200 DH line", async () => {
  await signUp(owner, "0661000081", "Owner Money", { role: "shop" });
  assert.ok((await owner.act({ type: "openShop", name: "Hanout Money", city: "Fes", owner: "Owner Money", ownerUid: "" })).ok);
  cid = (await signUp(customer, "0661000082", "Customer Money")).user.customerId;
  assert.ok((await owner.post("/api/stores/customers", { contact: "0661000082", limit: 1000 })).ok);
  assert.ok((await owner.act({ type: "addCredit", id: "e-1", customerId: cid, amount: 200, source: "manual" })).ok);
  const signed = await customer.act({ type: "sign", entryId: "e-1", method: "pin", pin: "2580" });
  assert.ok(signed.ok, JSON.stringify(signed));
});

test("cash at the counter: the shop records it, only the customer can confirm it", async () => {
  const r = await owner.act({ type: "pay", id: "p-cash", customerId: cid, amount: 50, method: "cash" });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(entryOf(r.state, "p-cash").confirm, "waiting");
  assert.equal((await owner.act({ type: "sign", entryId: "p-cash", method: "pin", pin: "2580" })).status, 403, "the shop can't confirm for the customer");
  assert.equal((await customer.act({ type: "sign", entryId: "p-cash", method: "pin", pin: "0000" })).ok, false);
  const c = await customer.act({ type: "sign", entryId: "p-cash", method: "pin", pin: "2580" });
  assert.ok(c.ok, JSON.stringify(c));
  assert.equal(entryOf(c.state, "p-cash").confirm, "confirmed");
  assert.equal((await customer.get("/api/auth/me")).stores[0].balance, 150);
});

test("paying 200 DH by card on a 150 DH tab: tab cleared, 50 DH to the customer's wallet", async () => {
  const r = await customer.act({ type: "pay", id: "p-card", customerId: cid, amount: 200, method: "qr" });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(entryOf(r.state, "p-card").amount, 150);
  assert.equal(entryOf(r.state, "p-card-wallet").amount, 50);
  const me = (await customer.get("/api/auth/me")).stores[0];
  assert.equal(me.balance, 0);
  assert.equal(me.wallet, 50);
});

test("the owner withdraws as cash at an agent: a one-time code that never enters the shared ledger", async () => {
  assert.equal((await customer.act({ type: "withdraw", id: "w-x", amount: 20, to: "agent", speed: "instant" })).status, 403, "customers can't move the shop's money");
  const over = await owner.act({ type: "withdraw", id: "w-0", amount: 149, to: "agent", speed: "instant" });
  assert.equal(over.error, "You can withdraw up to 148.00 DH");
  const r = await owner.act({ type: "withdraw", id: "w-1", amount: 100, to: "agent", speed: "instant" });
  assert.ok(r.ok, JSON.stringify(r));
  assert.match(r.pickupCode, /^\d{8}$/);
  assert.equal(r.state.payouts[0].fee, 2);
  const seen = JSON.stringify(await customer.get("/api/live/state"));
  assert.equal(seen.includes(r.pickupCode), false, "the code is not in what other devices receive");
  assert.equal(JSON.stringify(r.state).includes(r.pickupCode), false);
});

test("a new bank account waits 24 h; only the last 4 digits are shared", async () => {
  assert.equal((await owner.act({ type: "setPayoutAccount", rib: "123456789012345678901235" })).error, "This RIB isn't valid. Check the 24 digits.");
  const r = await owner.act({ type: "setPayoutAccount", rib: RIB });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.state.payoutAccount.last4, "2396");
  assert.equal(JSON.stringify(await customer.get("/api/live/state")).includes(RIB), false);
  const w = await owner.act({ type: "withdraw", id: "w-2", amount: 20, to: "bank", speed: "nextday" });
  assert.equal(w.error, "A new bank account can receive money 24 hours after it was added");
});

test("only the admin console can mark a withdrawal returned, and only one still on its way", async () => {
  assert.equal((await owner.act({ type: "failPayout", id: "w-1" })).status, 403);
  const admin = device();
  assert.ok((await admin.post("/api/auth/admin", { code: ADMIN_CODE })).ok);
  const r = await admin.act({ type: "failPayout", id: "w-1" });
  assert.equal(r.error, "This withdrawal was already paid");
});
