/**
 * Free phone-based SMS providers (textbee.dev, httpSMS) against local fakes, DRY_RUN off:
 * a phone sign-in code goes out through each provider with the right URL, API key and body,
 * and the code is not shown on screen. Disposable data folders.
 *   npm run build   (once)
 *   node tests/sms-free-providers.mjs
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const FAKE = 4601, PORT = 3220, APP = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const ok = (c, what) => { assert.ok(c, what); pass++; console.log("  ✔", what); };

const seen = [];
const fake = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    seen.push({ url: req.url, key: req.headers["x-api-key"], body: JSON.parse(raw || "{}") });
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/api/v1/gateway/send-sms") return res.end(JSON.stringify({ data: { success: true, smsBatchId: "batch_1", recipientCount: 1 } }));
    if (req.url === "/v1/messages/send") return res.end(JSON.stringify({ status: "success", data: { id: "msg_1" } }));
    res.statusCode = 404; res.end("{}");
  });
});
await new Promise((r) => fake.listen(FAKE, r));

async function run(name, env, check) {
  console.log(name);
  const data = mkdtempSync(path.join(os.tmpdir(), "dafter-smsfree-"));
  const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: { ...process.env, DAFTER_DATA_DIR: data, NOTIFY_DRY_RUN: "0", EMAIL_DRY_RUN: "1", DAFTER_ALLOW_SCREEN_CODES: "0", SMTP_USER: "", SMTP_PASS: "", RESEND_API_KEY: "", ...env },
    stdio: "ignore",
  });
  try {
    for (let i = 0; i < 80; i++) { try { await fetch(`${APP}/api/live/state`); break; } catch { await sleep(500); } }
    seen.length = 0;
    const r = await fetch(`${APP}/api/auth/start`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ channel: "phone", target: "0628579014", lang: "en" }) });
    const j = await r.json();
    ok(r.status === 200 && j.ok, "code accepted by the provider (200)");
    ok(!j.preview, "code not shown on screen");
    ok(seen.length === 1, "one request reached the provider");
    check(seen[0]);
  } finally {
    app.kill();
    await sleep(800);
    rmSync(data, { recursive: true, force: true });
  }
}

await run("textbee", { SMS_PROVIDER: "textbee", TEXTBEE_API_BASE: `http://127.0.0.1:${FAKE}`, TEXTBEE_API_KEY: "tb-key" }, (s) => {
  ok(s.url === "/api/v1/gateway/send-sms", "textbee send-sms endpoint");
  ok(s.key === "tb-key", "textbee x-api-key header");
  ok(JSON.stringify(s.body.recipients) === JSON.stringify(["+212628579014"]), "recipient in international format");
  ok(/\b\d{6}\b/.test(s.body.message), "message carries the 6-digit code");
});

await run("httpSMS", { SMS_PROVIDER: "httpsms", HTTPSMS_API_BASE: `http://127.0.0.1:${FAKE}`, HTTPSMS_API_KEY: "hs-key", HTTPSMS_FROM: "+212628579014" }, (s) => {
  ok(s.url === "/v1/messages/send", "httpSMS send endpoint");
  ok(s.key === "hs-key", "httpSMS x-api-key header");
  ok(s.body.from === "+212628579014" && s.body.to === "+212628579014", "from/to numbers");
  ok(/\b\d{6}\b/.test(s.body.content), "content carries the 6-digit code");
});

fake.close();
console.log(`\nRESULT: ${pass} checks passed`);
