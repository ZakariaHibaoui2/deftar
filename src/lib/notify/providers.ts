import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** All secrets come from env vars (see .env.example). Read on every call so tests can switch them. */
export function notifyConfig() {
  const e = process.env;
  return {
    /** DRY_RUN is ON unless NOTIFY_DRY_RUN=0: nothing leaves the server, every message is logged as dry_run. */
    dryRun: e.NOTIFY_DRY_RUN !== "0" && e.NOTIFY_DRY_RUN !== "false",
    publicUrl: (e.PUBLIC_BASE_URL || "").replace(/\/$/, ""),
    wa: {
      token: e.WHATSAPP_TOKEN || "",
      phoneNumberId: e.WHATSAPP_PHONE_NUMBER_ID || "",
      appSecret: e.WHATSAPP_APP_SECRET || "",
      verifyToken: e.WHATSAPP_VERIFY_TOKEN || "",
      version: e.WHATSAPP_API_VERSION || "v21.0",
      base: (e.WHATSAPP_API_BASE || "https://graph.facebook.com").replace(/\/$/, ""),
    },
    sms: {
      provider: (e.SMS_PROVIDER || "twilio") as "twilio" | "infobip",
      twilioSid: e.TWILIO_ACCOUNT_SID || "",
      twilioToken: e.TWILIO_AUTH_TOKEN || "",
      twilioFrom: e.TWILIO_FROM || "",
      twilioService: e.TWILIO_MESSAGING_SERVICE_SID || "",
      twilioBase: (e.TWILIO_API_BASE || "https://api.twilio.com").replace(/\/$/, ""),
      infobipBase: (e.INFOBIP_BASE_URL || "").replace(/\/$/, ""),
      infobipKey: e.INFOBIP_API_KEY || "",
      infobipFrom: e.INFOBIP_FROM || "Dafter",
      webhookToken: e.SMS_WEBHOOK_TOKEN || "",
    },
  };
}

export type SendResult =
  | { ok: true; provider: string; providerId: string; dryRun: boolean }
  | { ok: false; provider: string; error: string; retryable: boolean; notOnWhatsApp?: boolean; optedOut?: boolean };

const dry = (provider: string): SendResult => ({ ok: true, provider, providerId: `dry_${randomBytes(6).toString("hex")}`, dryRun: true });

/** status 0 = network error (the request never got an answer). */
async function post(url: string, init: RequestInit): Promise<{ status: number; body: Record<string, unknown>; error?: string }> {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
    const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return { status: r.status, body };
  } catch (e) {
    return { status: 0, body: {}, error: e instanceof Error ? e.message : String(e) };
  }
}

/* ------------------------------------------------------------------ */
/* WhatsApp Cloud API                                                  */
/* ------------------------------------------------------------------ */
// Codes meaning "this number can't get WhatsApp messages from us" → fall back to SMS.
// 131026 undeliverable (not on WhatsApp / old app), 131030 not in the test allow-list, 131049 Meta chose not to deliver.
export const WA_UNREACHABLE = new Set([131026, 131030, 131049]);
const WA_RETRYABLE = new Set([1, 2, 4, 80007, 130429, 131000, 131016, 131048, 131056, 133004]);

export async function sendWhatsAppTemplate(toE164: string, template: string, lang: string, bodyParams: string[], buttonParam?: string): Promise<SendResult> {
  const c = notifyConfig();
  if (c.dryRun) return dry("whatsapp");
  if (!c.wa.token || !c.wa.phoneNumberId) return { ok: false, provider: "whatsapp", error: "WhatsApp is not configured (WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID)", retryable: false };
  const components: Record<string, unknown>[] = [{ type: "body", parameters: bodyParams.map((text) => ({ type: "text", text })) }];
  if (buttonParam) components.push({ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: buttonParam }] });
  const r = await post(`${c.wa.base}/${c.wa.version}/${c.wa.phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${c.wa.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: toE164.replace("+", ""), type: "template", template: { name: template, language: { code: lang }, components } }),
  });
  if (r.status === 0) return { ok: false, provider: "whatsapp", error: `Network: ${r.error}`, retryable: true };
  const id = (r.body.messages as { id?: string }[] | undefined)?.[0]?.id;
  if (r.status < 300 && id) return { ok: true, provider: "whatsapp", providerId: id, dryRun: false };
  const err = (r.body.error ?? {}) as { code?: number; message?: string; error_data?: { details?: string } };
  const code = Number(err.code ?? 0);
  return {
    ok: false,
    provider: "whatsapp",
    error: `WhatsApp ${r.status} #${code}: ${err.error_data?.details || err.message || "refused"}`.slice(0, 300),
    retryable: r.status >= 500 || r.status === 429 || WA_RETRYABLE.has(code),
    notOnWhatsApp: WA_UNREACHABLE.has(code),
  };
}

/** Meta signs every webhook POST with the app secret: X-Hub-Signature-256: sha256=<hex HMAC of the raw body>. */
export function verifyMetaSignature(raw: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const want = createHmac("sha256", appSecret).update(raw, "utf8").digest();
  const got = Buffer.from(header.slice(7), "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

/* ------------------------------------------------------------------ */
/* SMS: Twilio or Infobip                                              */
/* ------------------------------------------------------------------ */
export async function sendSms(toE164: string, text: string): Promise<SendResult> {
  const c = notifyConfig();
  const provider = c.sms.provider;
  if (c.dryRun) return dry(provider);
  return provider === "infobip" ? sendInfobip(toE164, text) : sendTwilio(toE164, text);
}

async function sendTwilio(to: string, text: string): Promise<SendResult> {
  const c = notifyConfig().sms;
  const pub = notifyConfig().publicUrl;
  if (!c.twilioSid || !c.twilioToken || !(c.twilioFrom || c.twilioService)) return { ok: false, provider: "twilio", error: "Twilio is not configured (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM)", retryable: false };
  const form = new URLSearchParams({ To: to, Body: text });
  if (c.twilioService) form.set("MessagingServiceSid", c.twilioService);
  else form.set("From", c.twilioFrom);
  if (pub) form.set("StatusCallback", `${pub}/api/webhooks/sms`);
  const r = await post(`${c.twilioBase}/2010-04-01/Accounts/${c.twilioSid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${c.twilioSid}:${c.twilioToken}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  if (r.status === 0) return { ok: false, provider: "twilio", error: `Network: ${r.error}`, retryable: true };
  if (r.status < 300 && typeof r.body.sid === "string") return { ok: true, provider: "twilio", providerId: r.body.sid, dryRun: false };
  const code = Number(r.body.code ?? 0);
  return {
    ok: false,
    provider: "twilio",
    error: `Twilio ${r.status} #${code}: ${String(r.body.message ?? "refused")}`.slice(0, 300),
    retryable: r.status >= 500 || r.status === 429 || code === 20429,
    optedOut: code === 21610, // the number replied STOP to this sender
  };
}

async function sendInfobip(to: string, text: string): Promise<SendResult> {
  const c = notifyConfig().sms;
  const pub = notifyConfig().publicUrl;
  if (!c.infobipBase || !c.infobipKey) return { ok: false, provider: "infobip", error: "Infobip is not configured (INFOBIP_BASE_URL, INFOBIP_API_KEY)", retryable: false };
  const message: Record<string, unknown> = { destinations: [{ to: to.replace("+", "") }], from: c.infobipFrom, text };
  if (pub) { message.notifyUrl = `${pub}/api/webhooks/sms?token=${encodeURIComponent(c.webhookToken)}`; message.notifyContentType = "application/json"; }
  const r = await post(`${c.infobipBase}/sms/2/text/advanced`, {
    method: "POST",
    headers: { Authorization: `App ${c.infobipKey}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ messages: [message] }),
  });
  if (r.status === 0) return { ok: false, provider: "infobip", error: `Network: ${r.error}`, retryable: true };
  const m = (r.body.messages as { messageId?: string; status?: { groupName?: string; description?: string } }[] | undefined)?.[0];
  if (r.status < 300 && m?.messageId && m.status?.groupName !== "REJECTED") return { ok: true, provider: "infobip", providerId: m.messageId, dryRun: false };
  const req = (r.body.requestError as { serviceException?: { text?: string } } | undefined)?.serviceException?.text;
  return { ok: false, provider: "infobip", error: `Infobip ${r.status}: ${m?.status?.description || req || "refused"}`.slice(0, 300), retryable: r.status >= 500 || r.status === 429 };
}

/** Twilio signs webhooks: base64(HMAC-SHA1(authToken, fullUrl + each POST param name+value, sorted by name)). */
export function verifyTwilioSignature(url: string, params: Record<string, string>, header: string | null, authToken: string): boolean {
  if (!header) return false;
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const want = createHmac("sha1", authToken).update(data, "utf8").digest();
  const got = Buffer.from(header, "base64");
  return got.length === want.length && timingSafeEqual(got, want);
}

export const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/* ------------------------------------------------------------------ */
/* Email: Resend                                                       */
/* ------------------------------------------------------------------ */
/** Email is sent when RESEND_API_KEY is set, unless EMAIL_DRY_RUN=1 (then it is only logged). */
export const emailDryRun = () => process.env.EMAIL_DRY_RUN === "1" || !process.env.RESEND_API_KEY;

export type InlineImage = { filename: string; content: string /* base64 */; contentId: string };

export async function sendEmailMessage(to: string, subject: string, html: string, text: string, inline: InlineImage[] = []): Promise<SendResult> {
  if (emailDryRun()) return dry("resend");
  const from = process.env.DAFTER_EMAIL_FROM || "Dafter <onboarding@resend.dev>";
  const r = await post("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, html, text, ...(process.env.DAFTER_EMAIL_REPLY_TO ? { reply_to: process.env.DAFTER_EMAIL_REPLY_TO } : {}),
      // inline images (referenced as cid:<contentId>) load in Gmail even when the app has no public address
      ...(inline.length ? { attachments: inline.map((a) => ({ filename: a.filename, content: a.content, content_id: a.contentId })) } : {}) }),
  });
  if (r.status === 0) return { ok: false, provider: "resend", error: `Network: ${r.error}`, retryable: true };
  if (r.status < 300 && typeof r.body.id === "string") return { ok: true, provider: "resend", providerId: r.body.id, dryRun: false };
  return { ok: false, provider: "resend", error: `Resend ${r.status}: ${String(r.body.message ?? r.body.name ?? "refused")}`.slice(0, 300), retryable: r.status >= 500 || r.status === 429 };
}
