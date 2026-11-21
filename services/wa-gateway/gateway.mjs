/**
 * Deftar WhatsApp gateway: sends the counter photo receipt + "Deftar PIN: 1234" from a normal WhatsApp number,
 * linked once like WhatsApp Web (Baileys). Free: no Meta business account, no templates.
 *
 * Listens on 127.0.0.1 only (the Deftar app on the same server is the only client).
 *   GET  /qr               pairing page (QR that refreshes by itself; "Connected" once linked). Reach it with an SSH tunnel.
 *   GET  /status           { connected, me }
 *   POST /pair  {phone}    8-character pairing code (WhatsApp → Linked devices → Link with phone number)   [token]
 *   POST /send  {to, caption, imageBase64}  → { ok, id }   |  404 { notOnWhatsApp: true }                   [token]
 *
 * Env: WA_GATEWAY_TOKEN (required, 24+ chars), WA_GATEWAY_PORT (3101), WA_GATEWAY_AUTH_DIR (./auth: the linked
 * session; keep it private), WA_GATEWAY_MAX_PER_MIN (20: stay well under WhatsApp's spam limits).
 */
import makeWASocket, { Browsers, DisconnectReason, fetchLatestBaileysVersion, useMultiFileAuthState } from "@whiskeysockets/baileys";
import { createServer } from "node:http";
import { rmSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import pino from "pino";
import QRCode from "qrcode";

const PORT = Number(process.env.WA_GATEWAY_PORT || 3101);
const TOKEN = process.env.WA_GATEWAY_TOKEN || "";
const AUTH = process.env.WA_GATEWAY_AUTH_DIR || "./auth";
const MAX_PER_MIN = Number(process.env.WA_GATEWAY_MAX_PER_MIN || 20);
if (TOKEN.length < 24) { console.error("WA_GATEWAY_TOKEN (24+ characters) is required"); process.exit(1); }

const log = pino({ level: process.env.WA_GATEWAY_LOG || "warn" });
let sock = null, qr = null, connected = false, me = null, lastError = null, connecting = false;
const sent = [];

async function connect() {
  if (connecting) return;
  connecting = true;
  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
    sock = makeWASocket({ auth: state, version, logger: log, browser: Browsers.ubuntu("Deftar"), markOnlineOnConnect: false, syncFullHistory: false, printQRInTerminal: false });
    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("connection.update", (u) => {
      if (u.qr) qr = u.qr;
      if (u.connection === "open") {
        connected = true; qr = null; lastError = null;
        me = (sock.user?.id || "").split(":")[0].split("@")[0];
        console.log(`[wa] connected as +${me}`);
      }
      if (u.connection === "close") {
        connected = false;
        const code = u.lastDisconnect?.error?.output?.statusCode;
        lastError = `${u.lastDisconnect?.error?.message || "closed"} (${code ?? "?"})`;
        if (code === DisconnectReason.loggedOut) {
          // unlinked from the phone: forget the session, show a new QR
          console.log("[wa] logged out from the phone: pair again at /qr");
          rmSync(AUTH, { recursive: true, force: true }); me = null;
        } else console.log(`[wa] connection closed: ${lastError}, reconnecting`);
        connecting = false;
        setTimeout(connect, code === DisconnectReason.loggedOut ? 1000 : 4000);
      }
    });
  } catch (e) {
    lastError = String(e?.message || e);
    console.error("[wa] connect failed:", lastError);
    setTimeout(connect, 10_000);
  } finally {
    connecting = false;
  }
}

const authed = (req) => {
  const h = String(req.headers.authorization || "");
  const a = Buffer.from(h.startsWith("Bearer ") ? h.slice(7) : "");
  const b = Buffer.from(TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
};
const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); };
const readBody = (req, max = 6 * 1024 * 1024) => new Promise((resolve, reject) => {
  const chunks = []; let n = 0;
  req.on("data", (c) => { n += c.length; if (n > max) { reject(new Error("too large")); req.destroy(); } else chunks.push(c); });
  req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || "{}")); } catch { reject(new Error("bad json")); } });
  req.on("error", reject);
});
const digits = (v) => String(v || "").replace(/\D/g, "");

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "GET" && url.pathname === "/status") return json(res, 200, { connected, me: me ? `+${me}` : null, pairing: !!qr, lastError });
    if (req.method === "GET" && url.pathname === "/qr") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      const page = (inner, refresh) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${refresh ? `<meta http-equiv="refresh" content="${refresh}">` : ""}<title>Deftar WhatsApp</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0b141a;color:#e9edef;font:18px system-ui,sans-serif;text-align:center"><div>${inner}</div></body>`;
      if (connected) return res.end(page(`<div style="font-size:64px">✅</div><h1>Connected</h1><p>Deftar sends WhatsApp receipts from <b>+${me}</b>.</p><p style="opacity:.7">You can close this page.</p>`, 0));
      if (qr) {
        const img = await QRCode.toDataURL(qr, { width: 380, margin: 2 });
        return res.end(page(`<h1 style="margin:0 0 6px">Link Deftar to WhatsApp</h1><p style="opacity:.8;margin:0 0 18px">WhatsApp → <b>Linked devices</b> → <b>Link a device</b>, then scan:</p><img src="${img}" width="380" height="380" style="border-radius:16px;background:#fff"><p style="opacity:.6">The code refreshes by itself.</p>`, 6));
      }
      return res.end(page(`<h1>Starting…</h1><p style="opacity:.7">${lastError ? `Last error: ${lastError}` : "Preparing the QR code"}</p>`, 2));
    }
    if (req.method === "POST" && (url.pathname === "/send" || url.pathname === "/pair")) {
      if (!authed(req)) return json(res, 401, { ok: false, error: "unauthorized" });
      const b = await readBody(req);
      if (url.pathname === "/pair") {
        if (connected) return json(res, 409, { ok: false, error: "already connected" });
        if (!sock) return json(res, 503, { ok: false, error: "starting" });
        const code = await sock.requestPairingCode(digits(b.phone));
        return json(res, 200, { ok: true, code });
      }
      if (!connected || !sock) return json(res, 503, { ok: false, error: "WhatsApp is not linked", retryable: true });
      const to = digits(b.to);
      if (to.length < 8 || to.length > 15) return json(res, 400, { ok: false, error: "invalid number" });
      if (typeof b.imageBase64 !== "string" || !b.imageBase64) return json(res, 400, { ok: false, error: "missing image" });
      const now = Date.now();
      while (sent.length && now - sent[0] > 60_000) sent.shift();
      if (sent.length >= MAX_PER_MIN) return json(res, 429, { ok: false, error: "too many messages, slow down", retryable: true });
      const [hit] = await sock.onWhatsApp(`${to}@s.whatsapp.net`);
      if (!hit?.exists) return json(res, 404, { ok: false, error: "not on WhatsApp", notOnWhatsApp: true });
      const msg = await sock.sendMessage(hit.jid, { image: Buffer.from(b.imageBase64, "base64"), mimetype: "image/png", caption: String(b.caption || "").slice(0, 1000) });
      sent.push(now);
      return json(res, 200, { ok: true, id: msg?.key?.id || "" });
    }
    return json(res, 404, { ok: false, error: "not found" });
  } catch (e) {
    console.error("[wa] request failed:", e?.message || e);
    return json(res, 500, { ok: false, error: String(e?.message || e).slice(0, 200), retryable: true });
  }
});

server.listen(PORT, "127.0.0.1", () => console.log(`[wa] gateway on http://127.0.0.1:${PORT}`));
connect();
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { server.close(); try { sock?.end?.(undefined); } catch { /* closing */ } process.exit(0); });
