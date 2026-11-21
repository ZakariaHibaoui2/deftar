// WhatsApp photo receipt + 4-digit PIN, end to end through the real API of a built app (run `npx next build` first):
//   node --test tests/whatsapp-pin-flow.mjs
// Starts its own `next start` on port 3232 with a throwaway data folder (never .data), WhatsApp in mock mode
// (nothing leaves the server: the exact receipt photo + "Deftar PIN" are exposed to the shop's demo viewer), SMS and
// email in dry run, on-screen codes allowed (test-only). Then restarts the same data with WhatsApp unavailable to
// check the automatic SMS fallback.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { DatabaseSync } from "node:sqlite";

const PORT = 3232;
const BASE = `http://localhost:${PORT}`;
const DATA = mkdtempSync(path.join(tmpdir(), "dafter-wa-"));
let server;

async function start(env) {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    cwd: path.resolve(import.meta.dirname, ".."), stdio: "ignore",
    env: { ...process.env, DAFTER_DATA_DIR: DATA, NOTIFY_DRY_RUN: "1", EMAIL_DRY_RUN: "1", DAFTER_ALLOW_SCREEN_CODES: "1", RESEND_API_KEY: "", SMTP_USER: "", WHATSAPP_MODE: "", WHATSAPP_ACCESS_TOKEN: "", WHATSAPP_TOKEN: "", PORT: String(PORT), ...env },
  });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${BASE}/api/live/state`)).ok) return; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("test server did not start");
}
async function stop() {
  if (!server) return;
  const s = server; server = undefined;
  await new Promise((r) => { s.once("exit", r); s.kill(); setTimeout(r, 4000); });
}
before(() => start({ WHATSAPP_MODE: "mock" }));
after(async () => { await stop(); setTimeout(() => rmSync(DATA, { recursive: true, force: true }), 1500); });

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

async function signUp(d, channel, target, name, extra = {}) {
  const s = await d.post("/api/auth/start", { channel, target, lang: "en" });
  assert.ok(s.ok, JSON.stringify(s));
  const v = await d.post("/api/auth/verify", { channel, target, code: s.preview.code });
  assert.ok(v.ok && v.isNew, JSON.stringify(v));
  return d.post("/api/auth/signup", { signupToken: v.signupToken, name, pin: "2580", lang: "en", ...extra });
}

const db = () => new DatabaseSync(path.join(DATA, "dafter.sqlite"), { readOnly: true });
const q = (sql, ...a) => { const d = db(); try { return d.prepare(sql).get(...a); } finally { d.close(); } };
const chained = (entryId) => q("SELECT COUNT(*) AS n FROM audit_chain WHERE entry_id=?", entryId).n;
const entryOf = (state, id) => state.entries.find((e) => e.id === id);
const custOf = (state, id) => state.customers.find((c) => c.id === id);
const wrong = (code) => (code === "0000" ? "1111" : "0000");

/** Fetches a preview image URL and checks it is the receipt card PNG (1200 wide, at least 628 tall). */
async function pngAt(url) {
  const r = await fetch(BASE + url);
  assert.equal(r.status, 200, url);
  assert.equal(r.headers.get("content-type"), "image/png");
  const b = Buffer.from(await r.arrayBuffer());
  assert.deepEqual([...b.subarray(1, 4)].map((c) => String.fromCharCode(c)).join(""), "PNG");
  assert.equal(b.readUInt32BE(16), 1200); assert.ok(b.readUInt32BE(20) >= 628);
  assert.ok(b.length < 5 * 1024 * 1024);
  return b;
}

const owner = device(), wa = device(), caregiver = device();
let waCustomerId, elderCustomerId;
const basket = [{ name: "Milk 1L", qty: 2, price: 7 }, { name: "Bread", qty: 4, price: 1.5 }, { name: "Tea 200g", qty: 1, price: 15 }];

test("the shop opens and publishes its items; WhatsApp is offered", async () => {
  assert.ok((await signUp(owner, "phone", "0661000071", "Owner WA", { role: "shop" })).ok);
  assert.ok((await owner.act({ type: "openShop", name: "Hanout WhatsApp", city: "Fes", owner: "Owner WA", ownerUid: "" })).ok);
  for (const [id, name, price] of [["it-milk", "Milk 1L", 7], ["it-bread", "Bread", 1.5], ["it-tea", "Tea 200g", 15]])
    assert.ok((await owner.act({ type: "saveItem", id, name, price, description: "", stock: null, status: "published" })).ok);
  assert.equal((await (await fetch(`${BASE}/api/counter/whatsapp`)).json()).available, true);
});

test("1. a personal account picks the WhatsApp photo receipt: its number answers a test PIN", async () => {
  const r = await signUp(wa, "phone", "0661000072", "Amina WhatsApp");
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.user.verificationChannel, "IN_APP_PIN", "the default for a personal account");
  waCustomerId = r.user.customerId;
  // nobody but the account itself can change it
  assert.equal((await device().post("/api/account/counter", { op: "whatsapp_start", phone: "0661000072" })).status, 401);
  const start = await wa.post("/api/account/counter", { op: "whatsapp_start", phone: "06 61 00 00 72" });
  assert.ok(start.ok, JSON.stringify(start));
  assert.equal(start.preview.channel, "whatsapp");
  assert.match(start.preview.message, /^Deftar PIN: \d{4}$/);
  assert.equal(start.preview.message, `Deftar PIN: ${start.preview.code}`);
  await pngAt(start.preview.imageUrl);
  const bad = await wa.post("/api/account/counter", { op: "whatsapp_verify", code: wrong(start.preview.code) });
  assert.equal(bad.ok, false); assert.match(bad.error, /2 tries left/);
  const ok = await wa.post("/api/account/counter", { op: "whatsapp_verify", code: start.preview.code });
  assert.ok(ok.ok, JSON.stringify(ok));
  assert.equal(ok.channel, "WHATSAPP_VISUAL_PIN");
  assert.match(ok.whatsappPhone, /^\+212 6/);
  assert.equal((await wa.get("/api/auth/me")).user.verificationChannel, "WHATSAPP_VISUAL_PIN");
});

test("the shop adds the customer: the karné is flagged WhatsApp by the server (an app can't set it)", async () => {
  const r = await owner.post("/api/stores/customers", { contact: "0661000072", limit: 500 });
  assert.ok(r.ok, JSON.stringify(r));
  const st = await owner.get("/api/live/state");
  assert.equal(custOf(st.state, waCustomerId).counter, "whatsapp");
  // the shop can't flag a karné itself, nor run the server-only action
  const sneaky = await owner.act({ type: "addCustomer", id: "c-sneaky", name: "Sneaky", phone: "—", limit: 100, pin: "1234", counter: "whatsapp" });
  assert.ok(sneaky.ok);
  assert.equal(custOf(sneaky.state, "c-sneaky").counter, undefined);
  const set = await owner.act({ type: "setCounter", customerId: waCustomerId, counter: null });
  assert.equal(set.ok, false); assert.ok([400, 403].includes(set.status), String(set.status));
});

test("2. purchase → pending (off balance, off chain) → WhatsApp photo + PIN → wrong then right PIN → sealed", async () => {
  const add = await owner.act({ type: "addCredit", id: "e-wa-1", customerId: waCustomerId, amount: 0, lines: basket, source: "manual" });
  assert.ok(add.ok, JSON.stringify(add));
  const e = entryOf(add.state, "e-wa-1");
  assert.equal(e.status, "pending_elder_otp"); assert.equal(e.counterChannel, "whatsapp"); assert.equal(e.amount, 35);
  assert.equal(add.elderOtp.channel, "whatsapp");
  assert.equal(add.elderOtp.preview.channel, "whatsapp");
  assert.equal(add.elderOtp.preview.message, `Deftar PIN: ${add.elderOtp.preview.code}`);
  assert.ok(add.elderOtp.expiresAt - Date.now() > 4 * 60_000 && add.elderOtp.expiresAt - Date.now() <= 5 * 60_000, "5 minutes");
  await pngAt(add.elderOtp.preview.imageUrl);
  assert.equal(chained("e-wa-1"), 0, "not in the audit chain while it waits");
  assert.equal((await wa.get("/api/auth/me")).stores[0].balance, 0, "not on the balance while it waits");

  // the preview link is signed: a changed key or token shows nothing
  const u = new URL(BASE + add.elderOtp.preview.imageUrl);
  assert.equal((await fetch(`${BASE}/api/counter/preview?k=${encodeURIComponent(u.searchParams.get("k") + "x")}&t=${encodeURIComponent(u.searchParams.get("t"))}`)).status, 404);
  assert.equal((await fetch(`${BASE}/api/counter/preview?k=${encodeURIComponent(u.searchParams.get("k"))}&t=${encodeURIComponent(u.searchParams.get("t").slice(0, -3) + "AAA")}`)).status, 404);

  // only the shop types the PIN; the customer's app can't sign it, and the code isn't stored in clear
  assert.equal((await wa.post("/api/elder/otp", { op: "verify", entryId: "e-wa-1", code: add.elderOtp.preview.code })).status, 403);
  assert.equal((await wa.act({ type: "sign", entryId: "e-wa-1", method: "pin", pin: "2580" })).ok, false);
  const stored = q("SELECT record FROM elder_otps WHERE entry_id=?", "e-wa-1").record;
  assert.ok(!stored.includes(`"${add.elderOtp.preview.code}"`) && JSON.parse(stored).hash.length === 64, "only a salted hash");

  const early = await owner.post("/api/elder/otp", { op: "resend", entryId: "e-wa-1" });
  assert.equal(early.ok, false); assert.match(early.error, /Wait \d+ s/);
  const no = await owner.post("/api/elder/otp", { op: "verify", entryId: "e-wa-1", code: wrong(add.elderOtp.preview.code) });
  assert.equal(no.ok, false); assert.equal(no.attemptsLeft, 2);
  const yes = await owner.post("/api/elder/otp", { op: "verify", entryId: "e-wa-1", code: add.elderOtp.preview.code });
  assert.ok(yes.ok, JSON.stringify(yes)); assert.equal(yes.status, "signed");

  const st = await owner.get("/api/live/state");
  const done = entryOf(st.state, "e-wa-1");
  assert.equal(done.status, "signed"); assert.equal(done.confirmedBy, "WHATSAPP_VISUAL_PIN"); assert.ok(done.signedAt);
  assert.equal(chained("e-wa-1"), 1, "sealed into the SHA-256 chain once confirmed");
  assert.equal((await owner.get("/api/audit")).report.ok, true, "the chain verifies");
  assert.equal((await wa.get("/api/auth/me")).stores[0].balance, 35);
});

test("3 wrong PINs → rejected; Cancel → rejected; neither touches the balance", async () => {
  const add = await owner.act({ type: "addCredit", id: "e-wa-2", customerId: waCustomerId, amount: 0, lines: [{ name: "Bread", qty: 1, price: 1.5 }], source: "manual" });
  const bad = wrong(add.elderOtp.preview.code);
  await owner.post("/api/elder/otp", { op: "verify", entryId: "e-wa-2", code: bad });
  await owner.post("/api/elder/otp", { op: "verify", entryId: "e-wa-2", code: bad });
  const third = await owner.post("/api/elder/otp", { op: "verify", entryId: "e-wa-2", code: bad });
  assert.equal(third.ok, false); assert.equal(third.status, "rejected");
  assert.equal((await owner.post("/api/elder/otp", { op: "verify", entryId: "e-wa-2", code: add.elderOtp.preview.code })).ok, false, "the right PIN is too late");
  await owner.act({ type: "addCredit", id: "e-wa-3", customerId: waCustomerId, amount: 0, lines: [{ name: "Milk 1L", qty: 1, price: 7 }], source: "manual" });
  assert.equal((await owner.post("/api/elder/otp", { op: "cancel", entryId: "e-wa-3" })).status, "rejected");
  const st = await owner.get("/api/live/state");
  assert.equal(entryOf(st.state, "e-wa-2").status, "rejected"); assert.equal(entryOf(st.state, "e-wa-3").status, "rejected");
  assert.equal((await wa.get("/api/auth/me")).stores[0].balance, 35);
  assert.equal((await owner.get("/api/audit")).report.ok, true);
});

test("\"Send the code by SMS instead\": a new code by SMS, no 60 s wait; confirmed as SMS_OTP", async () => {
  const add = await owner.act({ type: "addCredit", id: "e-wa-4", customerId: waCustomerId, amount: 0, lines: [{ name: "Tea 200g", qty: 2, price: 15 }], source: "manual" });
  const sms = await owner.post("/api/elder/otp", { op: "sms", entryId: "e-wa-4" });
  assert.ok(sms.ok, JSON.stringify(sms));
  assert.equal(sms.channel, "sms"); assert.equal(sms.preview.channel, "sms");
  assert.ok(sms.preview.message.includes(sms.preview.code), "the SMS carries the new code");
  assert.notEqual(sms.preview.code, undefined);
  assert.equal((await owner.post("/api/elder/otp", { op: "verify", entryId: "e-wa-4", code: add.elderOtp.preview.code === sms.preview.code ? wrong(sms.preview.code) : add.elderOtp.preview.code })).ok, false, "the old WhatsApp PIN no longer works");
  const yes = await owner.post("/api/elder/otp", { op: "verify", entryId: "e-wa-4", code: sms.preview.code });
  assert.ok(yes.ok, JSON.stringify(yes));
  assert.equal(entryOf((await owner.get("/api/live/state")).state, "e-wa-4").confirmedBy, "SMS_OTP");
});

test("offline: a WhatsApp karné's purchase can't be queued", async () => {
  const r = await owner.act({ type: "addCredit", id: "e-wa-off", customerId: waCustomerId, amount: 0, lines: [{ name: "Bread", qty: 1, price: 1.5 }], source: "manual", offline: true });
  assert.equal(r.ok, false); assert.match(r.error, /WhatsApp PIN/);
});

test("4. Close Elder + WhatsApp: the elder's number answers a WhatsApp test, then the caregiver signs up", async () => {
  const start = await caregiver.post("/api/auth/elder/start", { phone: "06 61 00 00 73", name: "Hajja Fatna", lang: "en", channel: "whatsapp" });
  assert.ok(start.ok, JSON.stringify(start));
  assert.equal(start.channel, "whatsapp"); assert.equal(start.preview.channel, "whatsapp");
  assert.equal(start.preview.message, `Deftar PIN: ${start.preview.code}`);
  await pngAt(start.preview.imageUrl);
  const ok = await caregiver.post("/api/auth/elder/verify", { phone: "0661000073", name: "Hajja Fatna", code: start.preview.code });
  assert.ok(ok.ok && ok.elderToken, JSON.stringify(ok));
  const r = await signUp(caregiver, "email", "youssef.wa@example.com", "Youssef WA", { elderToken: ok.elderToken, relationship: "son" });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.user.accountType, "CLOSE_ELDER"); assert.equal(r.user.verificationChannel, "WHATSAPP_VISUAL_PIN");
  elderCustomerId = r.user.customerId;
  const add = await owner.post("/api/stores/customers", { contact: "0661000073", limit: 500 });
  assert.ok(add.ok, JSON.stringify(add)); assert.equal(add.name, "Hajja Fatna");
  assert.equal(custOf((await owner.get("/api/live/state")).state, elderCustomerId).counter, "whatsapp");
});

test("an elder's WhatsApp purchase: caregiver told it's waiting, the elder's PIN seals it, the caregiver gets the receipt", async () => {
  const add = await owner.act({ type: "addCredit", id: "e-elder-wa", customerId: elderCustomerId, amount: 0, lines: basket, source: "manual" });
  assert.ok(add.ok, JSON.stringify(add));
  assert.equal(add.elderOtp.channel, "whatsapp");
  assert.equal(add.elderOtp.canUseSms, true, "the elder's phone can also get the code by SMS");
  await new Promise((r) => setTimeout(r, 1200));
  const pending = q("SELECT to_phone, vars FROM notifications WHERE idem_key=?", "email:elder_pending:e-elder-wa");
  assert.ok(pending, "caregiver email: a purchase is waiting for the elder's PIN");
  assert.equal(pending.to_phone, "youssef.wa@example.com");
  assert.equal(JSON.parse(pending.vars).data.name, "Hajja Fatna");
  assert.equal((await owner.post("/api/elder/otp", { op: "verify", entryId: "e-elder-wa", code: add.elderOtp.preview.code })).ok, true);
  const e = entryOf((await owner.get("/api/live/state")).state, "e-elder-wa");
  assert.equal(e.confirmedBy, "WHATSAPP_VISUAL_PIN"); assert.equal(chained("e-elder-wa"), 1);
  await new Promise((r) => setTimeout(r, 1200));
  assert.ok(q("SELECT 1 AS x FROM notifications WHERE idem_key=?", "email:elder_purchase:e-elder-wa"), "caregiver receipt email");
  assert.equal((await caregiver.get("/api/auth/me")).stores[0].balance, 35);
  assert.equal((await owner.get("/api/audit")).report.ok, true);
});

test("settings: back to signing in the app; every shop follows", async () => {
  const r = await wa.post("/api/account/counter", { op: "set", channel: "IN_APP_PIN" });
  assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.channel, "IN_APP_PIN");
  assert.equal(custOf((await owner.get("/api/live/state")).state, waCustomerId).counter, undefined);
  const add = await owner.act({ type: "addCredit", id: "e-app-1", customerId: waCustomerId, amount: 0, lines: [{ name: "Bread", qty: 2, price: 1.5 }], source: "manual" });
  assert.equal(entryOf(add.state, "e-app-1").status, "pending"); assert.equal(add.elderOtp, undefined);
  // an elder's purchases can't move into an app the elder doesn't have
  const no = await caregiver.post("/api/account/counter", { op: "set", channel: "IN_APP_PIN" });
  assert.equal(no.ok, false);
  // and back to WhatsApp for the fallback test
  const s2 = await wa.post("/api/account/counter", { op: "whatsapp_start", phone: "0661000072" });
  assert.ok((await wa.post("/api/account/counter", { op: "whatsapp_verify", code: s2.preview.code })).ok);
});

test("5. WhatsApp unavailable (no credentials): purchases still work, the code goes by SMS", async () => {
  await stop();
  await start({});
  assert.equal((await (await fetch(`${BASE}/api/counter/whatsapp`)).json()).available, false);
  const add = await owner.act({ type: "addCredit", id: "e-fallback", customerId: waCustomerId, amount: 0, lines: [{ name: "Milk 1L", qty: 1, price: 7 }], source: "manual" });
  assert.ok(add.ok, JSON.stringify(add));
  assert.equal(add.elderOtp.channel, "sms"); assert.equal(add.elderOtp.fellBack, true);
  assert.equal(add.elderOtp.preview.channel, "sms");
  assert.equal((await owner.post("/api/elder/otp", { op: "verify", entryId: "e-fallback", code: add.elderOtp.preview.code })).ok, true);
  // a new WhatsApp number can't be added while WhatsApp is unavailable
  const nope = await wa.post("/api/account/counter", { op: "whatsapp_start", phone: "0661000072" });
  assert.equal(nope.status, 503);
  assert.equal((await caregiver.post("/api/auth/elder/start", { phone: "0661000079", name: "Hajj Omar", lang: "en", channel: "whatsapp" })).status, 503);
});
