/**
 * WhatsApp Cloud API client for the visual receipt + 4-digit PIN.
 *
 * One Meta template does everything: a UTILITY template (AUTHENTICATION templates can't carry an image header)
 * named WHATSAPP_TEMPLATE_NAME (default "deftar_visual_pin_receipt"):
 *   header: IMAGE           ← the receipt PNG, uploaded first (POST /{version}/{phone-number-id}/media → media id)
 *   body:   "Deftar PIN: {{1}}"   ← nothing else, so the 4 digits sit right under the photo
 *
 * Modes (WHATSAPP_MODE):
 *   live     real sends through Meta; needs WHATSAPP_ACCESS_TOKEN (or WHATSAPP_TOKEN) + WHATSAPP_PHONE_NUMBER_ID
 *   gateway  real sends from a linked WhatsApp number (services/wa-gateway, free, no Meta account):
 *            the same photo with "Deftar PIN: 1234" as its caption; needs WHATSAPP_GATEWAY_URL + WHATSAPP_GATEWAY_TOKEN
 *   mock  nothing leaves the server: the exact payload and PNG are kept in memory for the demo / test viewer
 *   (unset) live when configured and NOTIFY_DRY_RUN=0, otherwise "off" (the caller falls back to SMS)
 *
 * Pure module (relative imports only, no "server-only") so node:test can exercise it directly.
 */

import { pinCaption, type WaLang } from "./wa-lang.ts";

export type WaMode = "live" | "gateway" | "mock" | "off";

export function waConfig(e: NodeJS.ProcessEnv = process.env) {
  const token = e.WHATSAPP_ACCESS_TOKEN || e.WHATSAPP_TOKEN || "";
  const phoneNumberId = e.WHATSAPP_PHONE_NUMBER_ID || "";
  const configured = !!token && !!phoneNumberId;
  const asked = (e.WHATSAPP_MODE || "").toLowerCase();
  const dryRun = e.NOTIFY_DRY_RUN !== "0" && e.NOTIFY_DRY_RUN !== "false";
  const gatewayUrl = (e.WHATSAPP_GATEWAY_URL || "").replace(/\/$/, "");
  const gatewayToken = e.WHATSAPP_GATEWAY_TOKEN || "";
  const mode: WaMode = asked === "mock" ? "mock"
    : asked === "gateway" ? (gatewayUrl && gatewayToken ? "gateway" : "off")
    : asked === "live" ? (configured ? "live" : "off")
    : configured && !dryRun ? "live" : "off";
  return {
    mode,
    token,
    phoneNumberId,
    businessAccountId: e.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
    template: e.WHATSAPP_TEMPLATE_NAME || "deftar_visual_pin_receipt",
    /** the language the template was approved in (its body is digits, so one language serves everyone) */
    templateLang: e.WHATSAPP_TEMPLATE_LANG || "en",
    version: e.WHATSAPP_API_VERSION || "v21.0",
    base: (e.WHATSAPP_API_BASE || "https://graph.facebook.com").replace(/\/$/, ""),
    gatewayUrl,
    gatewayToken,
  };
}

/** The text WhatsApp shows under the photo: only the code. */
export const pinBody = (pin: string) => `Deftar PIN: ${pin}`;

/** The template message (image header + one body variable), exactly as Meta's /messages expects it. */
export function buildVisualPinPayload(toE164: string, mediaId: string, pin: string, template = "deftar_visual_pin_receipt", lang = "en") {
  if (!/^\+?\d{8,15}$/.test(toE164)) throw new Error("Invalid WhatsApp number");
  if (!/^\d{4}$/.test(pin)) throw new Error("The PIN must be 4 digits");
  if (!mediaId) throw new Error("Missing media id");
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: toE164.replace(/^\+/, ""),
    type: "template",
    template: {
      name: template,
      language: { code: lang },
      components: [
        { type: "header", parameters: [{ type: "image", image: { id: mediaId } }] },
        { type: "body", parameters: [{ type: "text", text: pin }] },
      ],
    },
  };
}

export type WaSend =
  | { ok: true; mode: "live" | "gateway"; delivered: true; providerId: string; mediaId: string }
  | { ok: true; mode: "mock"; delivered: false; providerId: string; mediaId: string; payload: ReturnType<typeof buildVisualPinPayload> }
  | { ok: false; mode: WaMode; error: string; retryable: boolean; notOnWhatsApp?: boolean };

// "this number can't get WhatsApp messages from us" (not on WhatsApp, not in the test allow-list, Meta chose not to deliver)
const WA_UNREACHABLE = new Set([131026, 131030, 131049]);
const WA_RETRYABLE = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131048, 131056, 133004]);

type MockSent = { id: string; at: number; to: string; payload: ReturnType<typeof buildVisualPinPayload>; png: Buffer };
const g = globalThis as unknown as { __waMock?: MockSent[] };
/** What mock mode "sent" (newest last, 50 kept): for the demo viewer and the tests. */
export const mockOutbox = (): MockSent[] => (g.__waMock ??= []);

const rid = () => Math.random().toString(36).slice(2, 10);

async function call(url: string, init: RequestInit) {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
    const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: r.status, body };
  } catch (e) {
    return { status: 0, body: {} as Record<string, unknown>, error: e instanceof Error ? e.message : String(e) };
  }
}

function failure(status: number, body: Record<string, unknown>, what: string, netError?: string): Extract<WaSend, { ok: false }> {
  if (status === 0) return { ok: false, mode: "live", error: `WhatsApp network error (${what}): ${netError ?? "no answer"}`, retryable: true };
  const err = (body.error ?? {}) as { code?: number; message?: string; error_data?: { details?: string } };
  const code = Number(err.code ?? 0);
  return {
    ok: false, mode: "live",
    error: `WhatsApp ${what} ${status} #${code}: ${err.error_data?.details || err.message || "refused"}`.slice(0, 300),
    retryable: status >= 500 || status === 429 || WA_RETRYABLE.has(code),
    notOnWhatsApp: WA_UNREACHABLE.has(code),
  };
}

/** Uploads the PNG to Meta (it keeps media 30 days) and returns its id. */
export async function uploadMedia(png: Buffer, cfg = waConfig()): Promise<{ ok: true; id: string } | Extract<WaSend, { ok: false }>> {
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", "image/png");
  form.append("file", new Blob([new Uint8Array(png)], { type: "image/png" }), "deftar-receipt.png");
  const r = await call(`${cfg.base}/${cfg.version}/${cfg.phoneNumberId}/media`, { method: "POST", headers: { Authorization: `Bearer ${cfg.token}` }, body: form });
  const id = typeof r.body.id === "string" ? r.body.id : "";
  return r.status >= 200 && r.status < 300 && id ? { ok: true, id } : failure(r.status, r.body, "media upload", r.error);
}

/** Sends the receipt photo + "Deftar PIN: 1234" to one WhatsApp number. */
export async function sendVisualPin(toE164: string, png: Buffer, pin: string, cfg = waConfig(), lang?: WaLang): Promise<WaSend> {
  if (png.length > 5 * 1024 * 1024) return { ok: false, mode: cfg.mode, error: "The receipt image is over WhatsApp's 5 MB limit", retryable: false };
  if (cfg.mode === "off") return { ok: false, mode: "off", error: "WhatsApp is not configured (WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID)", retryable: false };
  if (cfg.mode === "mock") {
    const mediaId = `mock-media-${rid()}`;
    const payload = buildVisualPinPayload(toE164, mediaId, pin, cfg.template, cfg.templateLang);
    const id = `mock-wamid-${rid()}`;
    const box = mockOutbox();
    box.push({ id, at: Date.now(), to: toE164, payload, png });
    if (box.length > 50) box.splice(0, box.length - 50);
    return { ok: true, mode: "mock", delivered: false, providerId: id, mediaId, payload };
  }
  if (cfg.mode === "gateway") return sendViaGateway(toE164, png, pin, cfg, lang);
  const up = await uploadMedia(png, cfg);
  if (!up.ok) return up;
  const payload = buildVisualPinPayload(toE164, up.id, pin, cfg.template, cfg.templateLang);
  const r = await call(`${cfg.base}/${cfg.version}/${cfg.phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const id = (r.body.messages as { id?: string }[] | undefined)?.[0]?.id;
  if (r.status >= 200 && r.status < 300 && id) return { ok: true, mode: "live", delivered: true, providerId: id, mediaId: up.id };
  return failure(r.status, r.body, "message", r.error);
}

/** The free path: the linked WhatsApp number sends the photo with "Deftar PIN: 1234" as its caption. */
async function sendViaGateway(toE164: string, png: Buffer, pin: string, cfg: ReturnType<typeof waConfig>, lang?: WaLang): Promise<WaSend> {
  if (!/^\+?\d{8,15}$/.test(toE164)) return { ok: false, mode: "gateway", error: "Invalid WhatsApp number", retryable: false };
  if (!/^\d{4}$/.test(pin)) return { ok: false, mode: "gateway", error: "The PIN must be 4 digits", retryable: false };
  const r = await call(`${cfg.gatewayUrl}/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.gatewayToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ to: toE164, caption: lang ? pinCaption(pin, lang) : pinBody(pin), imageBase64: png.toString("base64") }),
  });
  if (r.status >= 200 && r.status < 300 && r.body.ok) return { ok: true, mode: "gateway", delivered: true, providerId: String(r.body.id || ""), mediaId: "" };
  if (r.status === 0) return { ok: false, mode: "gateway", error: `WhatsApp gateway unreachable: ${r.error ?? "no answer"}`, retryable: true };
  return { ok: false, mode: "gateway", error: `WhatsApp gateway ${r.status}: ${String(r.body.error || "refused")}`.slice(0, 300), retryable: r.status >= 500 || r.status === 429, notOnWhatsApp: r.status === 404 && !!r.body.notOnWhatsApp };
}

/** A plain text message from the linked number (gateway mode only: the language question, the bot's answers). */
export async function sendWaText(toE164: string, body: string, cfg = waConfig()): Promise<{ ok: boolean; error?: string }> {
  if (cfg.mode !== "gateway") return { ok: false, error: "text messages need the WhatsApp gateway" };
  if (!/^\+?\d{8,15}$/.test(toE164) || !body.trim()) return { ok: false, error: "invalid message" };
  const r = await call(`${cfg.gatewayUrl}/text`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.gatewayToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ to: toE164, text: body.slice(0, 2000) }),
  });
  return r.status >= 200 && r.status < 300 && r.body.ok ? { ok: true } : { ok: false, error: `gateway ${r.status}: ${String(r.body.error || r.error || "refused")}`.slice(0, 200) };
}
