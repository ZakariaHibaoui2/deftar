// Close Elder accounts end to end, through the real API of a built app (run `npx next build` first):
//   node --test tests/elder-flow.mjs
// Starts its own `next start` on port 3231 with a throwaway data folder (never .data), SMS/email in dry run and
// on-screen codes allowed (test-only switch), then plays: personal vs Close Elder sign-up (elder SMS code +
// caregiver email code), the shop ringing up a purchase for the elder, the counter code (wrong, then right),
// the SHA-256 audit chain, the caregiver's email, and the refused / cancelled cases.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { DatabaseSync } from "node:sqlite";

const PORT = 3231;
const BASE = `http://localhost:${PORT}`;
const DATA = mkdtempSync(path.join(tmpdir(), "dafter-elder-"));
let server;

before(async () => {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    cwd: path.resolve(import.meta.dirname, ".."), stdio: "ignore",
    env: { ...process.env, DAFTER_DATA_DIR: DATA, NOTIFY_DRY_RUN: "1", EMAIL_DRY_RUN: "1", DAFTER_ALLOW_SCREEN_CODES: "1", RESEND_API_KEY: "", SMTP_USER: "", PORT: String(PORT) },
  });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${BASE}/api/live/state`)).ok) return; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("test server did not start");
});
after(() => { server?.kill(); setTimeout(() => rmSync(DATA, { recursive: true, force: true }), 1500); });

/** One person's device: keeps its own cookies. */
function device() {
  const jar = new Map();
  const call = async (method, url, body) => {
    const res = await fetch(BASE + url, {
      method, headers: { "Content-Type": "application/json", Origin: BASE, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    return { status: res.status, ...(await res.json().catch(() => ({}))) };
  };
  return { post: (u, b) => call("POST", u, b ?? {}), get: (u) => call("GET", u), act: (action) => call("POST", "/api/live/action", { action }) };
}

/** The normal sign-up: 6-digit code (shown on screen in this test-only mode), then name + PIN. */
async function signUp(d, channel, target, name, extra = {}) {
  const s = await d.post("/api/auth/start", { channel, target, lang: "en" });
  assert.ok(s.ok, JSON.stringify(s));
  const v = await d.post("/api/auth/verify", { channel, target, code: s.preview.code });
  assert.ok(v.ok && v.isNew, JSON.stringify(v));
  return d.post("/api/auth/signup", { signupToken: v.signupToken, name, pin: "2580", lang: "en", ...extra });
}

const db = () => new DatabaseSync(path.join(DATA, "dafter.sqlite"), { readOnly: true });
const chained = (entryId) => { const d = db(); try { return d.prepare("SELECT COUNT(*) AS n FROM audit_chain WHERE entry_id=?").get(entryId).n; } finally { d.close(); } };
const entryOf = (state, id) => state.entries.find((e) => e.id === id);
const basket = [{ name: "Milk 1L", qty: 2, price: 7 }, { name: "Bread", qty: 4, price: 1.5 }];

const owner = device(), caregiver = device(), personal = device();
let elderCustomerId;

test("the shop opens and publishes its items", async () => {
  assert.ok((await signUp(owner, "phone", "0661000091", "Owner Test", { role: "shop" })).ok);
  assert.ok((await owner.act({ type: "openShop", name: "Hanout Test", city: "Fes", owner: "Owner Test", ownerUid: "" })).ok);
  for (const [id, name, price] of [["it-milk", "Milk 1L", 7], ["it-bread", "Bread", 1.5]])
    assert.ok((await owner.act({ type: "saveItem", id, name, price, description: "", stock: null, status: "published" })).ok);
});

test("1. Personal account: the usual sign-up, no elder fields", async () => {
  const r = await signUp(personal, "phone", "0661000094", "Personal Test");
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.user.accountType, undefined);
  assert.equal((await owner.post("/api/stores/customers", { contact: "0661000094", limit: 500 })).name, "Personal Test");
});

test("2. Close Elder account: the elder's phone answers a 4-digit SMS code, then the caregiver verifies their Gmail", async () => {
  const start = await caregiver.post("/api/auth/elder/start", { phone: "06 61 00 00 93", name: "Hajj Ahmed", lang: "en" });
  assert.ok(start.ok, JSON.stringify(start));
  assert.match(start.preview.code, /^\d{4}$/);
  assert.match(start.preview.message, /^Deftar: Hajj Ahmed, \d{4} is your karné number\./);
  assert.ok([...start.preview.message].length <= 160);
  // a second SMS right away is refused (60 s between codes)
  assert.equal((await caregiver.post("/api/auth/elder/start", { phone: "0661000093", name: "Hajj Ahmed", lang: "en" })).status, 429);
  const wrong = await caregiver.post("/api/auth/elder/verify", { phone: "0661000093", name: "Hajj Ahmed", code: start.preview.code === "0000" ? "1111" : "0000" });
  assert.equal(wrong.ok, false); assert.match(wrong.error, /2 tries left/);
  const ok = await caregiver.post("/api/auth/elder/verify", { phone: "0661000093", name: "Hajj Ahmed", code: start.preview.code });
  assert.ok(ok.ok && ok.elderToken, JSON.stringify(ok));
  // a forged elder token is refused
  assert.equal((await signUp(device(), "email", "forger@example.com", "Forger", { elderToken: ok.elderToken.slice(0, -2) + "xx" })).status, 401);
  const r = await signUp(caregiver, "email", "caregiver.test@gmail.com", "Youssef Test", { elderToken: ok.elderToken, relationship: "son" });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.user.accountType, "CLOSE_ELDER");
  assert.equal(r.user.elderName, "Hajj Ahmed");
  assert.equal(r.user.email, "caregiver.test@gmail.com");
  elderCustomerId = r.user.customerId;
});

test("the shop adds the elder's karné by the elder's own phone; it carries the elder's name", async () => {
  const r = await owner.post("/api/stores/customers", { contact: "0661000093", limit: 500 });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.customerId, elderCustomerId);
  assert.equal(r.name, "Hajj Ahmed");
  const me = await caregiver.get("/api/auth/me");
  assert.equal(me.user.accountType, "CLOSE_ELDER");
  assert.equal(me.stores.length, 1, "the caregiver sees the elder's karné in their space");
});

test("3. pending entry → elder SMS → wrong then right code → sealed into the SHA-256 chain → caregiver notified", async () => {
  const add = await owner.act({ type: "addCredit", id: "e-elder-1", customerId: elderCustomerId, amount: 0, lines: basket, source: "manual" });
  assert.ok(add.ok, JSON.stringify(add));
  assert.equal(entryOf(add.state, "e-elder-1").status, "pending_elder_otp");
  assert.equal(add.elderOtp.status, "pending_elder_otp");
  assert.equal(add.elderOtp.preview.message, `Deftar - Hanout Test: Milk 1L x2, Bread x4. Total: 20 DH. Number: ${add.elderOtp.preview.code}. Give it ONLY if you agree.`);
  assert.ok(add.elderOtp.expiresAt - Date.now() > 4 * 60_000 && add.elderOtp.expiresAt - Date.now() <= 5 * 60_000);
  assert.equal(chained("e-elder-1"), 0, "not in the audit chain while it waits");
  assert.equal((await caregiver.get("/api/auth/me")).stores[0].balance, 0, "not on the balance while it waits");

  // nobody but the shop can use the code screen, and the caregiver's PIN can't replace the elder's code
  assert.equal((await caregiver.post("/api/elder/otp", { op: "verify", entryId: "e-elder-1", code: add.elderOtp.preview.code })).status, 403);
  assert.equal((await caregiver.act({ type: "sign", entryId: "e-elder-1", method: "pin", pin: "2580" })).ok, false);
  assert.equal((await caregiver.act({ type: "confirmElderOtp", entryId: "e-elder-1" })).status, 400, "server-only action");

  const early = await owner.post("/api/elder/otp", { op: "resend", entryId: "e-elder-1" });
  assert.equal(early.ok, false); assert.match(early.error, /Wait \d+ s/);
  const wrong = await owner.post("/api/elder/otp", { op: "verify", entryId: "e-elder-1", code: add.elderOtp.preview.code === "0000" ? "1111" : "0000" });
  assert.equal(wrong.ok, false); assert.equal(wrong.attemptsLeft, 2);
  const right = await owner.post("/api/elder/otp", { op: "verify", entryId: "e-elder-1", code: add.elderOtp.preview.code });
  assert.ok(right.ok, JSON.stringify(right));
  assert.equal(right.status, "signed");

  const st = await owner.get("/api/live/state");
  const e = entryOf(st.state, "e-elder-1");
  assert.equal(e.status, "signed"); assert.equal(e.confirmedBy, "ELDER_SMS_OTP"); assert.ok(e.signedAt);
  assert.equal(chained("e-elder-1"), 1, "sealed into the chain once confirmed");
  assert.equal((await owner.get("/api/audit")).report.ok, true, "the chain verifies");
  assert.equal((await caregiver.get("/api/auth/me")).stores[0].balance, 20);
  // the caregiver's itemised receipt email (dry run) with a link to the receipt
  await new Promise((r) => setTimeout(r, 1500));
  const d = db();
  try {
    const mail = d.prepare("SELECT channel, to_phone, vars FROM notifications WHERE idem_key=?").get("email:elder_purchase:e-elder-1");
    assert.ok(mail, "caregiver email queued");
    assert.equal(mail.to_phone, "caregiver.test@gmail.com");
    const v = JSON.parse(mail.vars);
    assert.equal(v.data.name, "Hajj Ahmed"); assert.equal(v.data.balance, 20); assert.deepEqual(v.data.lines, basket);
    assert.equal(v.data.link, "/c?receipt=e-elder-1");
    assert.equal(d.prepare("SELECT COUNT(*) AS n FROM notifications WHERE idem_key LIKE 'email:credit_added:e-elder-1%'").get().n, 0, "no 'sign it in the app' email for an elder purchase");
  } finally { d.close(); }
});

test("3 wrong codes → rejected; Cancel → rejected; neither touches the balance", async () => {
  const add = await owner.act({ type: "addCredit", id: "e-elder-2", customerId: elderCustomerId, amount: 0, lines: [{ name: "Milk 1L", qty: 1, price: 7 }], source: "manual" });
  const bad = add.elderOtp.preview.code === "0000" ? "1111" : "0000";
  await owner.post("/api/elder/otp", { op: "verify", entryId: "e-elder-2", code: bad });
  await owner.post("/api/elder/otp", { op: "verify", entryId: "e-elder-2", code: bad });
  const third = await owner.post("/api/elder/otp", { op: "verify", entryId: "e-elder-2", code: bad });
  assert.equal(third.ok, false); assert.equal(third.status, "rejected");
  assert.equal((await owner.post("/api/elder/otp", { op: "verify", entryId: "e-elder-2", code: add.elderOtp.preview.code })).ok, false, "the right code is too late");

  await owner.act({ type: "addCredit", id: "e-elder-3", customerId: elderCustomerId, amount: 0, lines: [{ name: "Bread", qty: 1, price: 1.5 }], source: "manual" });
  assert.equal((await owner.post("/api/elder/otp", { op: "cancel", entryId: "e-elder-3" })).status, "rejected");

  const st = await owner.get("/api/live/state");
  assert.equal(entryOf(st.state, "e-elder-2").status, "rejected");
  assert.equal(entryOf(st.state, "e-elder-3").status, "rejected");
  assert.equal(chained("e-elder-2"), 1, "the refusal is sealed as a record");
  assert.equal((await caregiver.get("/api/auth/me")).stores[0].balance, 20);
  assert.equal((await owner.get("/api/audit")).report.ok, true);
});

test("a personal customer's purchase still waits for their own signature in the app", async () => {
  const me = await personal.get("/api/auth/me");
  const add = await owner.act({ type: "addCredit", id: "e-personal-1", customerId: me.customerId, amount: 0, lines: [{ name: "Bread", qty: 2, price: 1.5 }], source: "manual" });
  assert.ok(add.ok); assert.equal(add.elderOtp, undefined);
  assert.equal(entryOf(add.state, "e-personal-1").status, "pending");
});
