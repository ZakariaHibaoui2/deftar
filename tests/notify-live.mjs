/**
 * End-to-end test of WhatsApp / SMS notifications with DRY_RUN OFF.
 * Starts a fake Meta Graph API + fake Twilio (real HTTP, real signed webhooks back to the app),
 * then starts the built app (`next start`) on its own port and data folder, pointed at the fakes.
 *
 *   npm run build   (once)
 *   node tests/notify-live.mjs
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHmac, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const FAKE = 4599;
const PORT = Number(process.env.PORT || 3212);
const APP = `http://localhost:${PORT}`;
const SECRET = { app: "meta-app-secret-" + randomBytes(4).toString("hex"), verify: "verify-" + randomBytes(4).toString("hex"), twilio: "twilio-token-" + randomBytes(4).toString("hex") };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const ok = (cond, what) => { assert.ok(cond, what); pass++; console.log("  ✔", what); };

/* ---------------- fake providers ---------------- */
const sent = { wa: [], sms: [] };
const waTries = new Map();
const metaSig = (raw) => "sha256=" + createHmac("sha256", SECRET.app).update(raw).digest("hex");
async function waWebhook(payload) {
  const raw = JSON.stringify(payload);
  return fetch(`${APP}/api/webhooks/whatsapp`, { method: "POST", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": metaSig(raw) }, body: raw });
}
const waStatus = (id, status, errors) => waWebhook({ object: "whatsapp_business_account", entry: [{ id: "WABA", changes: [{ field: "messages", value: { messaging_product: "whatsapp", statuses: [{ id, status, timestamp: String(Math.floor(Date.now() / 1000)), recipient_id: "x", ...(errors ? { errors } : {}) }] } }] }] });
const waInbound = (from, text) => waWebhook({ object: "whatsapp_business_account", entry: [{ id: "WABA", changes: [{ field: "messages", value: { messaging_product: "whatsapp", messages: [{ from, id: "wamid.in" + Date.now(), timestamp: "1", type: "text", text: { body: text } }] } }] }] });
function twilioSign(url, params) { return createHmac("sha1", SECRET.twilio).update(url + Object.keys(params).sort().map((k) => k + params[k]).join("")).digest("base64"); }
async function twilioPost(params) {
  const url = `${APP}/api/webhooks/sms`;
  return fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Twilio-Signature": twilioSign(url, params) }, body: new URLSearchParams(params).toString() });
}

const fake = http.createServer(async (req, res) => {
  let raw = "";
  for await (const c of req) raw += c;
  const reply = (status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.url.match(/^\/v[\d.]+\/PNID\/messages$/)) {
    assert.equal(req.headers.authorization, "Bearer wa-token");
    const b = JSON.parse(raw);
    sent.wa.push(b);
    const to = b.to, tpl = b.template.name;
    if (tpl !== "dafter_otp" && to.endsWith("99")) return reply(400, { error: { message: "(#131026) Message undeliverable", type: "OAuthException", code: 131026, error_data: { messaging_product: "whatsapp", details: "Message undeliverable" } } });
    if (tpl !== "dafter_otp" && to.endsWith("98")) {
      const n = (waTries.get(to) ?? 0) + 1; waTries.set(to, n);
      if (n <= 2) return reply(500, { error: { message: "Something went wrong", code: 131000 } });
    }
    const id = "wamid." + randomBytes(8).toString("hex");
    reply(200, { messaging_product: "whatsapp", contacts: [{ input: to, wa_id: to }], messages: [{ id }] });
    if (tpl !== "dafter_otp") setTimeout(async () => { await waStatus(id, "delivered"); await sleep(150); await waStatus(id, "read"); }, 250);
    return;
  }
  if (req.url === "/2010-04-01/Accounts/ACtest/Messages.json") {
    assert.equal(req.headers.authorization, "Basic " + Buffer.from(`ACtest:${SECRET.twilio}`).toString("base64"));
    const p = Object.fromEntries(new URLSearchParams(raw));
    sent.sms.push(p);
    const sid = "SM" + randomBytes(16).toString("hex");
    reply(201, { sid, status: "queued", to: p.To, body: p.Body });
    if (p.StatusCallback) setTimeout(() => twilioPost({ MessageSid: sid, MessageStatus: "delivered", To: p.To, AccountSid: "ACtest" }), 250);
    return;
  }
  reply(404, { error: "not found " + req.url });
});
await new Promise((r) => fake.listen(FAKE, "127.0.0.1", r));

/* ---------------- the app, live mode ---------------- */
const dataDir = mkdtempSync(path.join(os.tmpdir(), "dafter-notify-"));
const env = {
  ...process.env, PORT: String(PORT), DAFTER_DATA_DIR: dataDir, NOTIFY_DRY_RUN: "0", PUBLIC_BASE_URL: APP, NOTIFY_RETRY_BASE_MS: "300",
  WHATSAPP_TOKEN: "wa-token", WHATSAPP_PHONE_NUMBER_ID: "PNID", WHATSAPP_APP_SECRET: SECRET.app, WHATSAPP_VERIFY_TOKEN: SECRET.verify, WHATSAPP_API_BASE: `http://127.0.0.1:${FAKE}`,
  SMS_PROVIDER: "twilio", TWILIO_ACCOUNT_SID: "ACtest", TWILIO_AUTH_TOKEN: SECRET.twilio, TWILIO_FROM: "+15005550006", TWILIO_API_BASE: `http://127.0.0.1:${FAKE}`,
};
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], { env, stdio: ["ignore", "pipe", "pipe"] });
let appLog = "";
app.stdout.on("data", (d) => (appLog += d));
app.stderr.on("data", (d) => (appLog += d));
const stop = () => { try { app.kill(); } catch {} fake.close(); try { rmSync(dataDir, { recursive: true, force: true }); } catch {} };
for (let i = 0; ; i++) { try { if ((await fetch(APP + "/api/live/state")).ok) break; } catch {} if (i > 60) { console.log(appLog); stop(); throw new Error("app did not start"); } await sleep(500); }

/* ---------------- sessions ---------------- */
function client() {
  let cookie = "";
  const call = async (method, p, body) => {
    const r = await fetch(APP + p, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = r.headers.getSetCookie?.() ?? [];
    for (const c of set) { const kv = c.split(";")[0]; const [k] = kv.split("="); cookie = [...cookie.split("; ").filter((x) => x && !x.startsWith(k + "=")), kv].join("; "); }
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  };
  return { post: (p, b) => call("POST", p, b ?? {}), get: (p) => call("GET", p) };
}
const lastSmsCode = (to) => /\d{6}/.exec([...sent.sms].reverse().find((m) => m.To === to)?.Body ?? "")?.[0];
/** Real sign-up: phone → 6-digit code delivered by (fake) Twilio → name + PIN. No demo accounts exist any more. */
async function signUp(role, phone, name) {
  const c = client();
  const e164 = "+212" + phone.replace(/\D/g, "").replace(/^0/, "");
  const st = await c.post("/api/auth/start", { channel: "phone", target: phone });
  assert.equal(st.ok, true, JSON.stringify(st));
  assert.equal(st.preview, undefined, "the login code was really sent by SMS, not shown on screen");
  const v = await c.post("/api/auth/verify", { channel: "phone", target: phone, code: lastSmsCode(e164) });
  assert.equal(v.isNew, true, JSON.stringify(v));
  const su = await c.post("/api/auth/signup", { signupToken: v.signupToken, name, pin: "1234", role, lang: "fr" });
  assert.equal(su.ok, true, JSON.stringify(su));
  c.id = (await c.get("/api/auth/me")).customerId;
  // customers reach a shop when the shop adds them by phone (shop is signed up first)
  if (role === "customer") assert.equal((await shop.post("/api/stores/customers", { contact: phone })).ok, true);
  return c;
}
const shop = await signUp("shop", "0661000099", "Hassan Owner");
const act = (a) => shop.post("/api/live/action", { action: a });
assert.equal((await act({ type: "openShop", name: "Hanout Al Baraka", city: "Fès", owner: "Hassan Owner", ownerUid: "" })).ok, true);
const log = async () => (await shop.get("/api/notify/log")).items;
async function waitFor(what, fn, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const items = await log(); const hit = fn(items); if (hit) return hit; await sleep(300); }
  throw new Error("timed out waiting for: " + what + "\n" + JSON.stringify((await log()).slice(0, 6), null, 1));
}
const lastCode = (to) => [...sent.wa].reverse().find((m) => m.to === to && m.template.name === "dafter_otp")?.template.components[0].parameters[0].text;

async function customer(name, phone, channel = "whatsapp") {
  const c = await signUp("customer", phone, name);
  const on = await c.post("/api/notify/prefs", { [channel]: true });
  assert.equal(on.status, 409); assert.equal(on.needsOtp, channel);
  const s = await c.post("/api/notify/otp/start", { channel, phone, lang: "fr" });
  assert.equal(s.ok, true, JSON.stringify(s));
  assert.equal(s.preview, undefined, "live mode never returns the code");
  const e164 = "212" + phone.slice(1);
  const code = channel === "whatsapp" ? lastCode(e164) : lastSmsCode("+" + e164);
  const v = await c.post("/api/notify/otp/verify", { channel, phone, code, consent: true, lang: "fr" });
  assert.equal(v.ok, true, JSON.stringify(v));
  return c;
}

try {
  console.log(`\nApp ${APP} (DRY_RUN off) → fake Meta + Twilio on :${FAKE}\n`);

  console.log("1. Webhook security");
  const vt = await fetch(`${APP}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${SECRET.verify}&hub.challenge=12345`);
  ok(vt.status === 200 && (await vt.text()) === "12345", "Meta verification handshake echoes hub.challenge");
  ok((await fetch(`${APP}/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1`)).status === 403, "wrong verify token → 403");
  ok((await fetch(`${APP}/api/webhooks/whatsapp`, { method: "POST", body: "{}", headers: { "Content-Type": "application/json" } })).status === 401, "unsigned WhatsApp webhook → 401");
  ok((await fetch(`${APP}/api/webhooks/whatsapp`, { method: "POST", body: "{}", headers: { "Content-Type": "application/json", "X-Hub-Signature-256": "sha256=" + "0".repeat(64) } })).status === 401, "forged WhatsApp signature → 401");
  ok((await fetch(`${APP}/api/webhooks/sms`, { method: "POST", body: "From=%2B212600000000&Body=STOP", headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Twilio-Signature": "bad" } })).status === 401, "forged Twilio signature → 401");

  console.log("2. Opt-in with a 6-digit code (Fatima, WhatsApp)");
  const fat = await signUp("customer", "0612345601", "Fatima Real");
  const FAT = fat.id;
  const r0 = await fat.post("/api/notify/prefs", { whatsapp: true });
  ok(r0.status === 409 && r0.needsOtp === "whatsapp", "switching WhatsApp on asks for a code first");
  ok((await fat.post("/api/notify/otp/start", { channel: "whatsapp", phone: "05 22 12 34 56" })).status === 400, "landline refused");
  const s1 = await fat.post("/api/notify/otp/start", { channel: "whatsapp", phone: "06 12 34 56 01", lang: "fr" });
  ok(s1.ok && !s1.preview && s1.sentTo === "+212 6•• •• 01", "code sent through WhatsApp (AUTHENTICATION template), not shown on screen");
  const otpMsg = sent.wa.at(-1);
  ok(otpMsg.to === "212612345601" && otpMsg.template.name === "dafter_otp" && otpMsg.template.language.code === "fr", "Graph API got dafter_otp, to=212612345601 (E.164 without +), lang fr");
  const again = await fat.post("/api/notify/otp/start", { channel: "whatsapp", phone: "+212612345601" });
  ok(again.status === 429, "second code within 30 s → 429 (" + again.error + ")");
  const code = lastCode("212612345601");
  const wrong = await fat.post("/api/notify/otp/verify", { channel: "whatsapp", phone: "0612345601", code: code === "000000" ? "111111" : "000000", consent: true });
  ok(wrong.status === 400 && /Wrong code/.test(wrong.error), "wrong code refused: " + wrong.error);
  const noConsent = await fat.post("/api/notify/otp/verify", { channel: "whatsapp", phone: "0612345601", code });
  ok(noConsent.status === 400, "no consent → refused");
  const v1 = await fat.post("/api/notify/otp/verify", { channel: "whatsapp", phone: "٠٦١٢٣٤٥٦٠١", code, consent: true, lang: "fr" });
  ok(v1.ok && v1.prefs.whatsapp && v1.prefs.phone === "+212612345601" && v1.prefs.consentAt && /WhatsApp/.test(v1.prefs.consentText), "verified (Arabic-keyboard digits → E.164), consent stored with its text");

  console.log("3. Event → WhatsApp UTILITY template → delivered → read");
  await act({ type: "addCredit", id: "e-n1", customerId: FAT, amount: 42.5, source: "manual" });
  const n1 = await waitFor("credit_added read", (it) => it.find((m) => m.key === "credit_added:e-n1" && m.status === "read"));
  const waMsg = sent.wa.find((m) => m.template.name === "dafter_credit_added");
  ok(!!n1, "credit_added went out and is now 'read'");
  ok(waMsg.template.language.code === "fr" && waMsg.template.components[0].parameters.map((p) => p.text)[1] === "42.50", "template dafter_credit_added, params [shop, 42.50, balance] in French");
  ok(n1.history.map((h) => h.status).join(">") === "queued>sent>delivered>read", "status history: " + n1.history.map((h) => h.status).join(" > "));

  console.log("4. Idempotency");
  await act({ type: "addCredit", id: "e-n1", customerId: FAT, amount: 42.5, source: "manual" });
  await sleep(800);
  ok((await log()).filter((m) => m.key === "credit_added:e-n1").length === 1, "same ledger line twice → one message");
  const rem1 = await shop.post("/api/notify/remind", { customerId: FAT });
  const rem2 = await shop.post("/api/notify/remind", { customerId: FAT });
  ok(rem1.ok && rem2.status === 409, "shop reminder: first sent, second the same day refused (" + rem2.error + ")");

  console.log("5. Payment → payment_received");
  assert.equal((await fat.post("/api/live/action", { action: { type: "sign", entryId: "e-n1", method: "pin", pin: "1234" } })).ok, true, "Fatima signs her line");
  await act({ type: "pay", id: "e-n2", customerId: FAT, amount: 20, method: "cash" });
  ok(!!(await waitFor("payment_received", (it) => it.find((m) => m.key === "payment_received:e-n2" && m.status === "read"))), "payment_received delivered and read");

  console.log("6. Retries with backoff (WhatsApp 500, 500, then OK)");
  const ben = await customer("Benali Real", "0612345698");
  await act({ type: "addCredit", id: "e-n3", customerId: ben.id, amount: 15, source: "manual" });
  const n3 = await waitFor("retried message", (it) => it.find((m) => m.key === "credit_added:e-n3" && ["delivered", "read"].includes(m.status)));
  ok(n3.attempts === 3 && n3.history.filter((h) => h.status === "retrying").length === 2, `sent on attempt ${n3.attempts} after 2 retries`);

  console.log("7. Not on WhatsApp → falls back to SMS (Twilio)");
  const you = await customer("Youssef Real", "0612345699");
  await act({ type: "addCredit", id: "e-n4", customerId: you.id, amount: 30, source: "manual" });
  const wa4 = await waitFor("WhatsApp failure", (it) => it.find((m) => m.key === "credit_added:e-n4" && m.status === "failed"));
  ok(/131026/.test(wa4.error), "WhatsApp failed: " + wa4.error);
  const sms4 = await waitFor("SMS fallback delivered", (it) => it.find((m) => m.key === "credit_added:e-n4:sms" && m.status === "delivered"));
  // (the "shop added you" text sent earlier is not the fallback being checked here)
  const tw = sent.sms.find((m) => m.To === "+212612345699" && !/code is \d{6}/.test(m.Body) && !/ajouté comme client|added you as a customer/.test(m.Body));
  ok(sms4.fallbackOf === wa4.id && sms4.channel === "sms", "SMS job linked to the failed WhatsApp job");
  ok(tw && [...tw.Body].length <= 160 && /STOP/.test(tw.Body) && tw.StatusCallback === `${APP}/api/webhooks/sms`, `Twilio got ${[...tw.Body].length} chars: "${tw.Body}"`);
  ok(sms4.history.some((h) => h.status === "delivered"), "Twilio's signed status callback marked it delivered");

  console.log("8. STOP replies");
  const st = await (await waInbound("212612345601", "STOP")).json();
  ok(st.stops === 1, "WhatsApp 'STOP' from Fatima received");
  const prefs = await fat.get("/api/notify/prefs");
  ok(prefs.prefs.optedOut.whatsapp === true, "Fatima opted out of WhatsApp");
  await act({ type: "addCredit", id: "e-n5", customerId: FAT, amount: 5, source: "manual" });
  await sleep(800);
  ok(!(await log()).some((m) => m.key === "credit_added:e-n5"), "no message after STOP");
  const smsStop = await twilioPost({ From: "+212612345699", To: "+15005550006", Body: "ARRET", MessageSid: "SMin1", SmsStatus: "received", AccountSid: "ACtest" });
  ok(smsStop.status === 200 && (await smsStop.text()).includes("<Response>"), "SMS 'ARRET' (French STOP) acknowledged with TwiML");
  ok((await you.get("/api/notify/prefs")).prefs.optedOut.sms === true, "Youssef opted out of SMS");
  const back = await fat.post("/api/notify/prefs", { whatsapp: true });
  ok(back.ok && back.prefs.optedOut.whatsapp === false, "switching WhatsApp back on in the app is a fresh opt-in");

  console.log("9. Per-type preferences");
  await fat.post("/api/notify/prefs", { types: { credit_added: false } });
  await act({ type: "addCredit", id: "e-n6", customerId: FAT, amount: 5, source: "manual" });
  await sleep(800);
  ok(!(await log()).some((m) => m.key === "credit_added:e-n6"), "credit_added switched off → nothing sent");

  console.log("10. OTP endpoint rate limit");
  const burst = [];
  for (let i = 0; i < 6; i++) burst.push((await fat.post("/api/notify/otp/start", { channel: "sms", phone: `06123456${10 + i}` })).status);
  ok(burst.includes(429), "6 code requests in a minute from one IP → 429 (" + burst.join(",") + ")");

  console.log(`\nALL ${pass} CHECKS PASSED · WhatsApp calls: ${sent.wa.length}, Twilio calls: ${sent.sms.length}`);
} catch (e) {
  console.error("\nFAILED:", e.message);
  console.error(appLog.split("\n").filter((l) => /notify|error/i.test(l)).slice(-15).join("\n"));
  process.exitCode = 1;
} finally {
  stop();
}
