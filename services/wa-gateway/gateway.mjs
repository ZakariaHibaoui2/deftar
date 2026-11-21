/**
 * Deftar WhatsApp gateway: sends the counter photo receipt + "Deftar PIN: 1234" from a normal WhatsApp number,
 * linked once like WhatsApp Web (Baileys). Free: no Meta business account, no templates.
 *
 * Listens on 127.0.0.1 only (the Deftar app on the same server is the only client).
 *   GET  /qr               pairing page (QR that refreshes by itself; "Connected" once linked). Reach it with an SSH tunnel.
 *   GET  /status           { connected, me }
 *   POST /pair  {phone}    8-character pairing code (WhatsApp → Linked devices → Link with phone number)   [token]
 *   POST /send  {to, caption, imageBase64}  → { ok, id }   |  404 { notOnWhatsApp: true }                   [token]
 *   POST /text  {to, text}                  → { ok, id }   (the language question, the bot's answers)        [token]
 *
 * Replies: a text someone sends to the linked number is forwarded to Deftar (POST DEFTAR_INBOUND_URL {from, text},
 * same token); Deftar answers only numbers it already wrote to or verified on an account (language, credit, last
 * receipt, what's waiting), and the gateway sends that answer back (a photo with its caption for the receipt).
 *
 * Env: WA_GATEWAY_TOKEN (required, 24+ chars), WA_GATEWAY_PORT (3101), WA_GATEWAY_AUTH_DIR (./auth: the linked
 * session; keep it private), WA_GATEWAY_MAX_PER_MIN (20: stay well under WhatsApp's spam limits),
 * DEFTAR_INBOUND_URL (http://127.0.0.1:3000/api/whatsapp/inbound; "off" to ignore replies).
 */
import makeWASocket, { Browsers, DisconnectReason, fetchLatestBaileysVersion, useMultiFileAuthState as loadAuthState } from "@whiskeysockets/baileys";
import { createServer } from "node:http";
import { rmSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import pino from "pino";
import QRCode from "qrcode";

const PORT = Number(process.env.WA_GATEWAY_PORT || 3101);
const TOKEN = process.env.WA_GATEWAY_TOKEN || "";
const AUTH = process.env.WA_GATEWAY_AUTH_DIR || "./auth";
const MAX_PER_MIN = Number(process.env.WA_GATEWAY_MAX_PER_MIN || 20);
const INBOUND = process.env.DEFTAR_INBOUND_URL || "http://127.0.0.1:3000/api/whatsapp/inbound";
if (TOKEN.length < 24) { console.error("WA_GATEWAY_TOKEN (24+ characters) is required"); process.exit(1); }

const log = pino({ level: process.env.WA_GATEWAY_LOG || "warn" });
let sock = null, qr = null, connected = false, me = null, lastError = null, connecting = false;
const sent = [];

async function connect() {
  if (connecting) return;
  connecting = true;
  try {
    const { state, saveCreds } = await loadAuthState(AUTH);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
    sock = makeWASocket({ auth: state, version, logger: log, browser: Browsers.ubuntu("Deftar"), markOnlineOnConnect: false, syncFullHistory: false, printQRInTerminal: false });
    sock.ev.on("creds.update", saveCreds);
    sock.ev.on("messages.upsert", (u) => { if (u.type === "notify" || u.type === "append") for (const m of u.messages || []) onInbound(m).catch((e) => console.error("[wa] inbound failed:", e?.message || e)); });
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

/* ----------------------------- replies ----------------------------- */

const userOf = (jid) => String(jid || "").split("@")[0].split(":")[0];
const isPn = (jid) => /@s\.whatsapp\.net$/.test(String(jid || ""));
const isLid = (jid) => /@lid$/.test(String(jid || ""));
const lastReply = new Map();
/** ids of the messages this gateway sent: in the "Message yourself" chat they come back as inbound, never answer them */
const botSent = new Set();
/** ...and their texts: the echo can arrive before sendMessage returns its id */
const botTexts = new Set();
const rememberText = (t) => { if (!t) return; botTexts.add(t); if (botTexts.size > 200) botTexts.delete(botTexts.values().next().value); };
const remember = (id) => { if (!id) return; botSent.add(id); if (botSent.size > 2000) botSent.delete(botSent.values().next().value); };
/** the linked number's own chat ("Message yourself"): lets the owner test the bot from the same phone */
const isSelfChat = (jid) => { const u = userOf(jid); return !!u && (u === me || u === userOf(sock?.user?.lid)); };
const room = () => {
  const now = Date.now();
  while (sent.length && now - sent[0] > 60_000) sent.shift();
  return sent.length < MAX_PER_MIN;
};
/** The sender's phone number: WhatsApp may address a chat by a private "LID" instead, so try the alternatives. */
async function phoneOf(key) {
  for (const j of [key.remoteJid, key.remoteJidAlt, key.senderPn]) if (isPn(j)) return userOf(j);
  if (isLid(key.remoteJid)) {
    try { const pn = await sock?.signalRepository?.lidMapping?.getPNForLID?.(key.remoteJid); if (pn) return userOf(pn); } catch { /* unknown */ }
  }
  return null;
}
const textOf = (m) => m?.conversation || m?.extendedTextMessage?.text || m?.ephemeralMessage?.message?.conversation || m?.ephemeralMessage?.message?.extendedTextMessage?.text || "";

async function onInbound(msg) {
  const key = msg?.key;
  if (!key || INBOUND === "off") return;
  const chat = String(key.remoteJid || "");
  const self = isSelfChat(chat);
  if (key.fromMe && (!self || botSent.has(key.id))) return; // our own messages; only the owner's notes to self count
  if (!isPn(chat) && !isLid(chat)) return; // groups, status, newsletters, broadcasts: never
  const ts = Number(msg.messageTimestamp || 0) * 1000;
  if (ts && Date.now() - ts > 5 * 60_000) return; // old messages replayed after a reconnect
  const body = String(textOf(msg.message)).trim();
  if (!body || body.length > 500) return;
  if (key.fromMe && botTexts.has(body)) return;
  const from = self ? me : await phoneOf(key);
  if (!from) return;
  const prev = lastReply.get(from) || 0;
  if (Date.now() - prev < 3000) return; // one answer every 3 s per person at most
  let r;
  try {
    const res = await fetch(INBOUND, { method: "POST", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: `+${from}`, text: body }), signal: AbortSignal.timeout(8000) });
    r = await res.json().catch(() => ({}));
    if (!res.ok) return console.error(`[wa] Deftar refused the reply: ${res.status}`);
  } catch (e) { return console.error("[wa] Deftar unreachable:", e?.message || e); }
  if (typeof r.reply !== "string" || !r.reply || !connected || !room()) return;
  lastReply.set(from, Date.now());
  rememberText(r.reply.slice(0, 2000).trim());
  if (lastReply.size > 5000) lastReply.clear();
  // the last receipt comes back as its photo, the answer as its caption
  const img = typeof r.imageBase64 === "string" && r.imageBase64 ? Buffer.from(r.imageBase64, "base64") : null;
  const out = await sock.sendMessage(chat, img && img.length < 5 * 1024 * 1024 ? { image: img, mimetype: "image/png", caption: r.reply.slice(0, 1000) } : { text: r.reply.slice(0, 2000) });
  remember(out?.key?.id);
  sent.push(Date.now());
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
    if (req.method === "POST" && (url.pathname === "/send" || url.pathname === "/pair" || url.pathname === "/text")) {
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
      const isText = url.pathname === "/text";
      if (isText ? typeof b.text !== "string" || !b.text.trim() : typeof b.imageBase64 !== "string" || !b.imageBase64) return json(res, 400, { ok: false, error: isText ? "missing text" : "missing image" });
      if (!room()) return json(res, 429, { ok: false, error: "too many messages, slow down", retryable: true });
      const [hit] = await sock.onWhatsApp(`${to}@s.whatsapp.net`);
      if (!hit?.exists) return json(res, 404, { ok: false, error: "not on WhatsApp", notOnWhatsApp: true });
      if (isText) rememberText(b.text.slice(0, 2000).trim());
      const msg = await sock.sendMessage(hit.jid, isText
        ? { text: b.text.slice(0, 2000) }
        : { image: Buffer.from(b.imageBase64, "base64"), mimetype: "image/png", caption: String(b.caption || "").slice(0, 1000) });
      remember(msg?.key?.id);
      sent.push(Date.now());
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
