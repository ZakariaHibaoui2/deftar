// The WhatsApp bot answers with the ledger's real data, end to end through the API of a built app (`npx next build` first):
//   node --test tests/whatsapp-bot-flow.mjs
// Own `next start` on port 3233, throwaway data folder, nothing sent anywhere. Two shops, one customer with a known
// history; every bot answer is checked against what the app itself shows the customer (/api/auth/me, /api/live/state).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { after, before } from "node:test";
import { DatabaseSync } from "node:sqlite";

const PORT = 3233;
const BASE = `http://localhost:${PORT}`;
const DATA = mkdtempSync(path.join(tmpdir(), "dafter-wabot-"));
const TOKEN = "t".repeat(40);
let server;

before(async () => {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    cwd: path.resolve(import.meta.dirname, ".."), stdio: "ignore",
    env: { ...process.env, DAFTER_DATA_DIR: DATA, NOTIFY_DRY_RUN: "1", EMAIL_DRY_RUN: "1", DAFTER_ALLOW_SCREEN_CODES: "1", RESEND_API_KEY: "", SMTP_USER: "", WHATSAPP_MODE: "mock", WHATSAPP_GATEWAY_TOKEN: TOKEN, PORT: String(PORT) },
  });
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${BASE}/api/live/state`)).ok) return; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("test server did not start");
});
after(async () => {
  const s = server; server = undefined;
  if (s) await new Promise((r) => { s.once("exit", r); s.kill(); setTimeout(r, 4000); });
  setTimeout(() => rmSync(DATA, { recursive: true, force: true }), 1500);
});

function device() {
  const jar = new Map();
  const call = async (method, url, body) => {
    const res = await fetch(BASE + url, { method, headers: { "Content-Type": "application/json", Origin: BASE, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") }, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    return { status: res.status, ...(await res.json().catch(() => ({}))) };
  };
  return { post: (u, b) => call("POST", u, b ?? {}), get: (u) => call("GET", u), act: (action, store) => call("POST", `/api/live/action${store ? `?store=${store}` : ""}`, { action }) };
}
async function signUp(d, target, name, extra = {}) {
  const s = await d.post("/api/auth/start", { channel: "phone", target, lang: "en" });
  const v = await d.post("/api/auth/verify", { channel: "phone", target, code: s.preview.code });
  const r = await d.post("/api/auth/signup", { signupToken: v.signupToken, name, pin: "2580", lang: "en", ...extra });
  assert.ok(r.ok, JSON.stringify(r));
  return r;
}
const ask = async (from, text, token = TOKEN) => {
  const res = await fetch(`${BASE}/api/whatsapp/inbound`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ from, text }) });
  return { status: res.status, ...(await res.json()) };
};
const ok = (r, what) => { assert.ok(r.ok, `${what}: ${r.error ?? JSON.stringify(r).slice(0, 200)}`); return r; };

const FATIMA = "+212661000301";
let ctx;

test("setup: two shops, Fatima's real history (signed credits, payments, a credit waiting, a cash payment to confirm)", async () => {
  const a = device(), b = device(), f = device();
  await signUp(a, "0661000201", "Ahmed", { role: "shop" });
  const sa = ok(await a.act({ type: "openShop", name: "Hanout Si Ahmed", city: "Fès", owner: "Ahmed", ownerUid: "" }), "shop A");
  await signUp(b, "0661000202", "Karim", { role: "shop" });
  const sb = ok(await b.act({ type: "openShop", name: "Epicerie Karim", city: "Ifrane", owner: "Karim", ownerUid: "" }), "shop B");
  const fu = await signUp(f, "0661000301", "Fatima Zahra");
  const cid = fu.user.customerId;
  ok(await a.post("/api/stores/customers", { contact: "0661000301", limit: 1000 }), "A adds Fatima");
  ok(await b.post("/api/stores/customers", { contact: "0661000301", limit: 300 }), "B adds Fatima");
  // a shop can only charge what it published in "My items"
  const items = { a: [["Milk 1L", 7], ["Bread", 1.5], ["Tea 200g", 15], ["Olive oil 1L", 72.5], ["Couscous 1kg", 24], ["Eggs ×6", 9], ["Water 1.5L", 6]], b: [["Sugar 2kg", 40]] };
  for (const [shop, list] of [[a, items.a], [b, items.b]])
    for (const [name, price] of list) ok(await shop.act({ type: "saveItem", id: `it-${name.replace(/\W+/g, "-")}`, name, price, description: "", stock: null, status: "published" }), `item ${name}`);
  const credit = async (shop, id, lines) => ok(await shop.act({ type: "addCredit", id, customerId: cid, amount: 0, lines, source: "manual" }), id);
  const sign = async (id, store) => ok(await f.act({ type: "sign", entryId: id, method: "pin", pin: "2580" }, store), `sign ${id}`);
  // shop A: 35 and 120.50 signed; Fatima pays 50 by QR; A records 20 cash (she must confirm it)
  await credit(a, "e-a1", [{ name: "Milk 1L", qty: 2, price: 7 }, { name: "Bread", qty: 4, price: 1.5 }, { name: "Tea 200g", qty: 1, price: 15 }]);
  await sign("e-a1", sa.storeId);
  await credit(a, "e-a2", [{ name: "Olive oil 1L", qty: 1, price: 72.5 }, { name: "Couscous 1kg", qty: 2, price: 24 }]);
  await sign("e-a2", sa.storeId);
  ok(await f.act({ type: "pay", id: "p-a1", customerId: cid, amount: 50, method: "qr" }, sa.storeId), "Fatima pays 50");
  ok(await a.act({ type: "pay", id: "p-a2", customerId: cid, amount: 20, method: "cash" }), "A records 20 cash");
  // shop B: 40 signed then paid in full → all clear
  await credit(b, "e-b1", [{ name: "Sugar 2kg", qty: 1, price: 40 }]);
  await sign("e-b1", sb.storeId);
  ok(await f.act({ type: "pay", id: "p-b1", customerId: cid, amount: 40, method: "qr" }, sb.storeId), "Fatima pays B");
  // the last purchase: A, 3 items, waiting for her signature
  await new Promise((r) => setTimeout(r, 20));
  await credit(a, "e-a3", [{ name: "Eggs ×6", qty: 1, price: 9 }, { name: "Water 1.5L", qty: 2, price: 6 }]);
  ctx = { a, f, cid, sa: sa.storeId, sb: sb.storeId };
});

test("forged calls and strangers get nothing", async () => {
  assert.equal((await ask(FATIMA, "4", "x".repeat(40))).status, 401);
  assert.equal((await ask("+212661999999", "4")).reply, null, "a number on no account, never written to");
});

test("4: what she owes in each shop = what the app shows her", async () => {
  const me = await ctx.f.get("/api/auth/me");
  const A = me.stores.find((s) => s.id === ctx.sa), B = me.stores.find((s) => s.id === ctx.sb);
  assert.equal(A.balance, 85.5, "app: A = 35 + 120.50 − 50 − 20");
  assert.equal(B.balance, 0, "app: B");
  const r = (await ask(FATIMA, "4")).reply;
  assert.ok(r.startsWith("📒 Your credit · Fatima"), r);
  assert.ok(r.includes(`🏪 Hanout Si Ahmed: you owe 85.50 DH (limit 1,000 DH)`), r);
  assert.ok(r.includes("🏪 Epicerie Karim: all clear ✅ nothing to pay"), r);
  assert.ok(r.includes("Total: 85.50 DH"), r);
  assert.ok(r.includes("⏳ 2 item(s) waiting: send 6"), r);
  // the same in French and Darija, asked with words
  assert.ok((await ask(FATIMA, "2")).reply.startsWith("Parfait ✅"));
  const fr = (await ask(FATIMA, "mon solde")).reply;
  assert.ok(fr.includes("🏪 Hanout Si Ahmed : vous devez 85.50 DH (plafond 1,000 DH)") && fr.includes("Total : 85.50 DH"), fr);
  await ask(FATIMA, "1");
  const ar = (await ask(FATIMA, "شحال عليا")).reply;
  assert.ok(ar.includes("🏪 Hanout Si Ahmed: عليك 85.50 درهم") && ar.includes("خالص ✅") && !/DH/.test(ar), ar);
  await ask(FATIMA, "3");
});

test("6: exactly what's waiting on her (the unsigned credit, the cash payment to confirm)", async () => {
  const r = (await ask(FATIMA, "6")).reply;
  assert.equal(r.split("\n")[0], "⏳ Waiting");
  assert.equal(r.split("\n").filter((l) => l.startsWith("• ")).length, 2, r);
  assert.ok(r.includes("Hanout Si Ahmed · 21 DH") && r.includes("credit waiting for your signature in the app"), r);
  assert.ok(r.includes("Hanout Si Ahmed · 20 DH") && r.includes("cash payment to confirm in the app"), r);
  // she signs: one thing left; her balance grows by 21
  ok(await ctx.f.act({ type: "sign", entryId: "e-a3", method: "pin", pin: "2580" }, ctx.sa), "sign e-a3");
  const left = (await ask(FATIMA, "pending")).reply;
  assert.equal(left.split("\n").filter((l) => l.startsWith("• ")).length, 1, left);
  assert.ok(!left.includes("signature") && left.includes("cash payment"), left);
  assert.ok((await ask(FATIMA, "4")).reply.includes("you owe 106.50 DH"), "85.50 + 21");
  assert.equal((await ctx.f.get("/api/auth/me")).stores.find((s) => s.id === ctx.sa).balance, 106.5);
});

test("5: the last receipt, as its photo, with the right shop, amount, items and status", async () => {
  const r = await ask(FATIMA, "5");
  assert.equal(r.reply.split("\n")[0], "🧾 Your last receipt");
  assert.ok(r.reply.includes("🏪 Hanout Si Ahmed · "), r.reply);
  assert.ok(r.reply.includes("21 DH · 3 items"), r.reply);
  assert.ok(r.reply.endsWith("confirmed ✅"), r.reply);
  const png = Buffer.from(r.imageBase64, "base64");
  assert.deepEqual([...png.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47], "a PNG");
  assert.equal(png.readUInt32BE(16), 1200, "the receipt card");
});

test("menu, a code sent by mistake; a number Deftar only wrote to (no account) can't read anything", async () => {
  const m = (await ask(FATIMA, "salam")).reply;
  assert.ok(m.startsWith("Hi Fatima 👋") && m.includes("4️⃣") && m.includes("6️⃣"), m);
  assert.ok((await ask(FATIMA, "4829")).reply.startsWith("Don't send the code here"));
  const db = new DatabaseSync(path.join(DATA, "dafter.sqlite"));
  db.prepare("INSERT INTO wa_prefs (phone, lang, prompted_at, updated_at) VALUES (?,?,?,?)").run("+212661000999", null, null, Date.now());
  db.close();
  assert.ok((await ask("+212661000999", "4")).reply.includes("isn't linked"));
  assert.ok((await ask("+212661000999", "2")).reply.startsWith("Parfait"));
  assert.ok((await ask("+212661000999", "4")).reply.startsWith("Ce numéro n'est lié"));
});
