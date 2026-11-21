// WhatsApp Cloud API client for the visual receipt + PIN: node --test tests/whatsapp-cloud.test.mjs
// Live mode is exercised against a local fake of Meta's Graph API (no network, no real messages).
import assert from "node:assert/strict";
import { createServer } from "node:http";
import test, { after, before } from "node:test";
import { buildVisualPinPayload, mockOutbox, pinBody, sendVisualPin, waConfig } from "../src/lib/counter/whatsapp-cloud.ts";

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(2048, 7)]);

test("the UTILITY template payload: image header (media id) + one body variable, the PIN", () => {
  const p = buildVisualPinPayload("+212661000011", "MEDIA123", "4829", "deftar_visual_pin_receipt", "en");
  assert.deepEqual(p, {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: "212661000011",
    type: "template",
    template: {
      name: "deftar_visual_pin_receipt",
      language: { code: "en" },
      components: [
        { type: "header", parameters: [{ type: "image", image: { id: "MEDIA123" } }] },
        { type: "body", parameters: [{ type: "text", text: "4829" }] },
      ],
    },
  });
  assert.equal(pinBody("4829"), "Deftar PIN: 4829", "the body text under the photo");
  assert.throws(() => buildVisualPinPayload("+212661000011", "M", "48291"), /4 digits/);
  assert.throws(() => buildVisualPinPayload("not a phone", "M", "4829"), /Invalid/);
  assert.throws(() => buildVisualPinPayload("+212661000011", "", "4829"), /media/);
});

test("modes: mock when asked; live only when configured and not in dry run; otherwise off (→ SMS fallback)", () => {
  assert.equal(waConfig({ WHATSAPP_MODE: "mock" }).mode, "mock");
  assert.equal(waConfig({}).mode, "off");
  assert.equal(waConfig({ WHATSAPP_ACCESS_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1" }).mode, "off", "dry run by default");
  assert.equal(waConfig({ WHATSAPP_ACCESS_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1", NOTIFY_DRY_RUN: "0" }).mode, "live");
  assert.equal(waConfig({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1", NOTIFY_DRY_RUN: "0" }).mode, "live", "the older WHATSAPP_TOKEN name works too");
  assert.equal(waConfig({ WHATSAPP_MODE: "live" }).mode, "off", "live without credentials is off");
  assert.equal(waConfig({}).template, "deftar_visual_pin_receipt");
});

test("mock mode: nothing leaves the server; the exact payload and PNG are kept for the demo viewer", async () => {
  const before = mockOutbox().length;
  const r = await sendVisualPin("+212661000011", png, "1234", waConfig({ WHATSAPP_MODE: "mock" }));
  assert.equal(r.ok, true); assert.equal(r.mode, "mock"); assert.equal(r.delivered, false);
  assert.match(r.mediaId, /^mock-media-/);
  assert.equal(r.payload.template.components[1].parameters[0].text, "1234");
  assert.equal(r.payload.template.components[0].parameters[0].image.id, r.mediaId);
  const box = mockOutbox();
  assert.equal(box.length, before + 1);
  assert.equal(box.at(-1).png, png); assert.equal(box.at(-1).to, "+212661000011");
});

test("off: refused without sending (the caller falls back to SMS)", async () => {
  const r = await sendVisualPin("+212661000011", png, "1234", waConfig({}));
  assert.equal(r.ok, false); assert.equal(r.mode, "off");
});

test("an image over 5 MB is refused before any call", async () => {
  const r = await sendVisualPin("+212661000011", Buffer.alloc(5 * 1024 * 1024 + 1), "1234", waConfig({ WHATSAPP_MODE: "mock" }));
  assert.equal(r.ok, false); assert.match(r.error, /5 MB/);
});

/* ---------------- live mode against a fake Graph API ---------------- */
let server, base;
const seen = [];
let messageReply = { status: 200, body: { messages: [{ id: "wamid.TEST" }] } };
before(async () => {
  server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, type: req.headers["content-type"], body });
      res.setHeader("Content-Type", "application/json");
      if (req.url.endsWith("/media")) { res.end(JSON.stringify({ id: "MEDIA-777" })); return; }
      res.statusCode = messageReply.status;
      res.end(JSON.stringify(messageReply.body));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server?.close());

const live = () => waConfig({ WHATSAPP_MODE: "live", WHATSAPP_ACCESS_TOKEN: "TOKEN", WHATSAPP_PHONE_NUMBER_ID: "PNID", WHATSAPP_API_BASE: base, WHATSAPP_API_VERSION: "v26.0" });

test("live: uploads the PNG (multipart), then sends the template with that media id", async () => {
  seen.length = 0;
  messageReply = { status: 200, body: { messages: [{ id: "wamid.TEST" }] } };
  const r = await sendVisualPin("+212661000011", png, "4829", live());
  assert.deepEqual({ ok: r.ok, mode: r.mode, delivered: r.delivered, providerId: r.providerId, mediaId: r.mediaId }, { ok: true, mode: "live", delivered: true, providerId: "wamid.TEST", mediaId: "MEDIA-777" });
  assert.equal(seen.length, 2);
  const [up, msg] = seen;
  assert.equal(up.url, "/v26.0/PNID/media"); assert.equal(up.auth, "Bearer TOKEN");
  assert.match(up.type, /^multipart\/form-data/);
  const form = up.body.toString("latin1");
  assert.match(form, /name="messaging_product"\r\n\r\nwhatsapp/);
  assert.match(form, /name="type"\r\n\r\nimage\/png/);
  assert.match(form, /name="file"; filename="deftar-receipt.png"/);
  assert.ok(up.body.includes(png), "the PNG bytes are uploaded unchanged");
  assert.equal(msg.url, "/v26.0/PNID/messages"); assert.equal(msg.type, "application/json");
  const payload = JSON.parse(msg.body.toString());
  assert.deepEqual(payload, buildVisualPinPayload("+212661000011", "MEDIA-777", "4829"));
});

test("live: Meta's 'not on WhatsApp' error is flagged so the code goes by SMS instead", async () => {
  messageReply = { status: 400, body: { error: { code: 131026, message: "Message undeliverable" } } };
  const r = await sendVisualPin("+212661000011", png, "4829", live());
  assert.equal(r.ok, false); assert.equal(r.notOnWhatsApp, true); assert.equal(r.retryable, false);
  assert.match(r.error, /131026/);
  messageReply = { status: 429, body: { error: { code: 130429, message: "Rate limit" } } };
  const busy = await sendVisualPin("+212661000011", png, "4829", live());
  assert.equal(busy.ok, false); assert.equal(busy.retryable, true); assert.ok(!busy.notOnWhatsApp);
});

test("live: an unreachable API is a retryable network error, never a crash", async () => {
  const cfg = { ...live(), base: "http://127.0.0.1:9" };
  const r = await sendVisualPin("+212661000011", png, "4829", cfg);
  assert.equal(r.ok, false); assert.equal(r.retryable, true); assert.match(r.error, /network/i);
});

/* ---------------- gateway mode (linked WhatsApp number, services/wa-gateway) ---------------- */
test("gateway mode: chosen only with its URL and token", () => {
  assert.equal(waConfig({ WHATSAPP_MODE: "gateway", WHATSAPP_GATEWAY_URL: "http://127.0.0.1:3101", WHATSAPP_GATEWAY_TOKEN: "x".repeat(32) }).mode, "gateway");
  assert.equal(waConfig({ WHATSAPP_MODE: "gateway", WHATSAPP_GATEWAY_URL: "http://127.0.0.1:3101" }).mode, "off", "no token → off (SMS fallback)");
  assert.equal(waConfig({ WHATSAPP_MODE: "gateway" }).mode, "off");
});

test("gateway mode: posts the photo + \"Deftar PIN\" caption with the token; maps not-on-WhatsApp and not-linked", async () => {
  const hits = [];
  let reply = { status: 200, body: { ok: true, id: "3EB0ABC" } };
  const gw = createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => { hits.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(Buffer.concat(chunks).toString()) }); res.statusCode = reply.status; res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(reply.body)); });
  });
  await new Promise((r) => gw.listen(0, "127.0.0.1", r));
  const cfg = waConfig({ WHATSAPP_MODE: "gateway", WHATSAPP_GATEWAY_URL: `http://127.0.0.1:${gw.address().port}/`, WHATSAPP_GATEWAY_TOKEN: "T".repeat(32) });
  try {
    const r = await sendVisualPin("+212661000011", png, "4829", cfg);
    assert.deepEqual({ ok: r.ok, mode: r.mode, delivered: r.delivered, providerId: r.providerId }, { ok: true, mode: "gateway", delivered: true, providerId: "3EB0ABC" });
    assert.equal(hits[0].url, "/send"); assert.equal(hits[0].auth, `Bearer ${"T".repeat(32)}`);
    assert.equal(hits[0].body.to, "+212661000011"); assert.equal(hits[0].body.caption, "Deftar PIN: 4829");
    assert.deepEqual(Buffer.from(hits[0].body.imageBase64, "base64"), png, "the exact PNG");
    reply = { status: 404, body: { ok: false, error: "not on WhatsApp", notOnWhatsApp: true } };
    const no = await sendVisualPin("+212661000011", png, "4829", cfg);
    assert.equal(no.ok, false); assert.equal(no.notOnWhatsApp, true); assert.equal(no.retryable, false);
    reply = { status: 503, body: { ok: false, error: "WhatsApp is not linked", retryable: true } };
    const down = await sendVisualPin("+212661000011", png, "4829", cfg);
    assert.equal(down.ok, false); assert.equal(down.retryable, true);
    assert.equal((await sendVisualPin("+212661000011", png, "48291", cfg)).ok, false, "a bad PIN never leaves");
  } finally { gw.close(); }
});
