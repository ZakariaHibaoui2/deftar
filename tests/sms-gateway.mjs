/**
 * SMS through an Android phone gateway (SMS Gateway for Android), DRY_RUN off, against a fake gateway:
 * real HTTP with Basic auth, real HMAC-signed webhooks back to the app. Disposable data folder.
 *   npm run build   (once)
 *   node tests/sms-gateway.mjs
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const FAKE = 4598, PORT = 3215, APP = `http://localhost:${PORT}`;
const USER = "gw-user", PASS = "gw-pass-" + randomBytes(4).toString("hex"), KEY = "sign-" + randomBytes(6).toString("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const ok = (c, what) => { assert.ok(c, what); pass++; console.log("  ✔", what); };

/* ---------- fake phone gateway ---------- */
const sent = [];
const signed = (body) => { const ts = String(Math.floor(Date.now() / 1000)); return { ts, sig: createHmac("sha256", KEY).update(body + ts).digest("hex") }; };
async function webhook(event, payload, { forge = false } = {}) {
  const body = JSON.stringify({ deviceId: "phone-1", event, id: randomBytes(6).toString("hex"), payload, webhookId: "wh-1" });
  const { ts, sig } = signed(body);
  return fetch(`${APP}/api/webhooks/sms`, { method: "POST", headers: { "Content-Type": "application/json", "X-Timestamp": ts, "X-Signature": forge ? "00".repeat(32) : sig }, body });
}
const fake = http.createServer(async (req, res) => {
  let raw = ""; for await (const c of req) raw += c;
  if (req.method === "POST" && req.url === "/3rdparty/v1/message") {
    if (req.headers.authorization !== "Basic " + Buffer.from(`${USER}:${PASS}`).toString("base64")) { res.writeHead(401); return res.end(); }
    const b = JSON.parse(raw);
    const id = "msg_" + randomBytes(5).toString("hex");
    sent.push({ id, to: b.phoneNumbers[0], text: b.textMessage.text, report: b.withDeliveryReport });
    res.writeHead(202, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ id, state: "Pending", recipients: [{ phoneNumber: b.phoneNumbers[0], state: "Pending" }] }));
    // the phone sends it, then the operator confirms delivery
    setTimeout(async () => { await webhook("sms:sent", { messageId: id, recipient: b.phoneNumbers[0] }); await sleep(120); await webhook("sms:delivered", { messageId: id, recipient: b.phoneNumbers[0] }); }, 200);
    return;
  }
  res.writeHead(404); res.end();
});
await new Promise((r) => fake.listen(FAKE, "127.0.0.1", r));

/* ---------- the app ---------- */
const data = mkdtempSync(path.join(os.tmpdir(), "dafter-smsgw-"));
const env = { ...process.env, PORT: String(PORT), DAFTER_DATA_DIR: data, NOTIFY_DRY_RUN: "0", EMAIL_DRY_RUN: "1", NOTIFY_RETRY_BASE_MS: "300",
  SMS_PROVIDER: "android", SMSGATE_URL: `http://127.0.0.1:${FAKE}/3rdparty/v1`, SMSGATE_USERNAME: USER, SMSGATE_PASSWORD: PASS, SMSGATE_SIGNING_KEY: KEY };
delete env.RESEND_API_KEY; delete env.SMTP_USER;
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: "ignore" });
const stop = () => { try { app.kill(); } catch {} fake.close(); try { rmSync(data, { recursive: true, force: true }); } catch {} };
for (let i = 0; ; i++) { try { if ((await fetch(APP + "/api/live/state")).ok) break; } catch {} if (i > 60) { stop(); throw new Error("app did not start"); } await sleep(500); }

function client() {
  let cookie = "";
  const call = async (method, p, body) => {
    const r = await fetch(APP + p, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    for (const c of r.headers.getSetCookie?.() ?? []) { const kv = c.split(";")[0]; const [k] = kv.split("="); cookie = [...cookie.split("; ").filter((x) => x && !x.startsWith(k + "=")), kv].join("; "); }
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  };
  return { post: (p, b) => call("POST", p, b ?? {}), get: (p) => call("GET", p) };
}
const codeTo = (e164) => /\d{6}/.exec([...sent].reverse().find((m) => m.to === e164)?.text ?? "")?.[0];
async function signUp(role, phone, name) {
  const c = client();
  const e164 = "+212" + phone.slice(1);
  const st = await c.post("/api/auth/start", { channel: "phone", target: phone });
  assert.equal(st.preview, undefined, "code must be really sent, not shown");
  const v = await c.post("/api/auth/verify", { channel: "phone", target: phone, code: codeTo(e164) });
  assert.equal(v.isNew, true, JSON.stringify(v));
  assert.equal((await c.post("/api/auth/signup", { signupToken: v.signupToken, name, pin: "1234", role, lang: "ar" })).ok, true);
  c.id = (await c.get("/api/auth/me")).customerId;
  return c;
}

try {
  console.log(`\nApp ${APP}, SMS through a (fake) Android phone gateway on :${FAKE}\n`);
  const shop = await signUp("shop", "0661000201", "Owner");
  ok(sent.length === 1 && sent[0].to === "+212661000201" && /code is \d{6}/.test(sent[0].text), "owner's sign-up code was sent by SMS through the phone (not shown on screen)");
  assert.equal((await shop.post("/api/live/action", { action: { type: "openShop", name: "Hanout Al Baraka", city: "", owner: "Owner", ownerUid: "" } })).ok, true);

  const cu = await signUp("customer", "0612345611", "Salma");
  ok(sent.some((m) => m.to === "+212612345611"), "a new customer gets the sign-up code by SMS too");

  const s1 = await cu.post("/api/notify/otp/start", { channel: "sms", phone: "0612345611", lang: "ar" });
  ok(s1.ok && !s1.preview, "turning SMS notifications on: code sent by SMS");
  const v1 = await cu.post("/api/notify/otp/verify", { channel: "sms", phone: "0612345611", code: codeTo("+212612345611"), consent: true, lang: "ar" });
  ok(v1.ok && v1.prefs.sms, "SMS notifications switched on");

  await shop.post("/api/live/action", { action: { type: "saveItem", id: "it-bread", name: "Bread", price: 1.5, description: "", stock: null, status: "published" } });
  await shop.post("/api/live/action", { action: { type: "addCredit", id: "e-1", customerId: cu.id, amount: 0, source: "manual", lines: [{ name: "Bread", qty: 2, price: 1.5 }] } });
  let n;
  for (let i = 0; i < 40; i++) { n = (await shop.get("/api/notify/log")).items.find((m) => m.key === "credit_added:e-1"); if (n?.status === "delivered") break; await sleep(250); }
  const sms = sent.find((m) => m.text.includes("دفتر:") && m.to === "+212612345611" && !/\d{6}/.test(m.text.split(" ").slice(-1)[0]));
  ok(n?.status === "delivered" && n.provider === "android", "karné line → SMS sent by the phone → 'delivered' from the signed delivery report");
  ok(sms && sms.report === true && [...sms.text].length <= 160, `the SMS asked for a delivery report and is ${sms ? [...sms.text].length : "?"} chars`);

  ok((await webhook("sms:received", { messageId: "in-1", message: "STOP", sender: "+212699999999" }, { forge: true })).status === 401, "forged gateway webhook refused (bad HMAC)");
  ok((await webhook("sms:received", { messageId: "in-2", message: "وقف", sender: "0612345611" })).status === 200, "Darija STOP reply received from the phone (local number format)");
  ok((await cu.get("/api/notify/prefs")).prefs.optedOut.sms === true, "customer opted out of SMS");

  console.log(`\nALL ${pass} CHECKS PASSED · SMS sent through the phone: ${sent.length}`);
} catch (e) {
  console.error("\nFAILED:", e.message);
  process.exitCode = 1;
} finally {
  stop();
}
