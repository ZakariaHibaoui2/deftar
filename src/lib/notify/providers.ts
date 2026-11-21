import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { database } from "@/lib/live/database";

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
      provider: (e.SMS_PROVIDER || "android") as "twilio" | "infobip" | "android" | "textbee" | "httpsms",
      twilioSid: e.TWILIO_ACCOUNT_SID || "",
      twilioToken: e.TWILIO_AUTH_TOKEN || "",
      twilioFrom: e.TWILIO_FROM || "",
      twilioService: e.TWILIO_MESSAGING_SERVICE_SID || "",
      twilioBase: (e.TWILIO_API_BASE || "https://api.twilio.com").replace(/\/$/, ""),
      infobipBase: (e.INFOBIP_BASE_URL || "").replace(/\/$/, ""),
      infobipKey: e.INFOBIP_API_KEY || "",
      infobipFrom: e.INFOBIP_FROM || "Deftar",
      webhookToken: e.SMS_WEBHOOK_TOKEN || "",
      // Android phone as SMS gateway (SMS Gateway for Android, sms-gate.app): cloud relay or the phone's local server
      gatewayUrl: (e.SMSGATE_URL || "https://api.sms-gate.app/3rdparty/v1").replace(/\/$/, ""),
      gatewayUser: e.SMSGATE_USERNAME || "",
      gatewayPass: e.SMSGATE_PASSWORD || "",
      gatewaySigningKey: e.SMSGATE_SIGNING_KEY || "",
      // textbee.dev (free: 50 SMS/day, 300/month) and httpSMS (free: ~200/month): also send from your own Android phone
      textbeeBase: (e.TEXTBEE_API_BASE || "https://api.textbee.dev").replace(/\/$/, ""),
      textbeeKey: e.TEXTBEE_API_KEY || "",
      httpsmsBase: (e.HTTPSMS_API_BASE || "https://api.httpsms.com").replace(/\/$/, ""),
      httpsmsKey: e.HTTPSMS_API_KEY || "",
      httpsmsFrom: e.HTTPSMS_FROM || "",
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
/**
 * SMS budget. The free textbee plan stops at 50 SMS a day and 300 a month; past that EVERY SMS fails, sign-in
 * codes included. So we count each SMS that really left (per UTC day, in SQLite, survives restarts) and, once the
 * budget gets close, stop "info" texts (receipts, reminders: those customers also get email) to keep the rest
 * for "code" texts (sign-in, elder counter codes). Limits: SMS_DAILY_LIMIT / SMS_MONTHLY_LIMIT (0 = no limit).
 */
export type SmsKind = "code" | "info";
const SMS_RESERVE_DAY = 15, SMS_RESERVE_MONTH = 40;
const smsLimits = () => ({ day: Number(process.env.SMS_DAILY_LIMIT ?? 50), month: Number(process.env.SMS_MONTHLY_LIMIT ?? 300) });
const gu = globalThis as unknown as { __smsUsageInit?: boolean };
function usageDb() {
  const d = database();
  if (!gu.__smsUsageInit) { d.exec("CREATE TABLE IF NOT EXISTS sms_usage (day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind))"); gu.__smsUsageInit = true; }
  return d;
}
const utcDay = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
/** SMS really sent today and in the last 30 days (rolling, whatever day the provider's month starts). */
export function smsUsage(): { today: number; month: number; limits: { day: number; month: number } } {
  try {
    const d = usageDb();
    const today = Number((d.prepare("SELECT COALESCE(SUM(n),0) AS n FROM sms_usage WHERE day=?").get(utcDay()) as { n: number }).n);
    const month = Number((d.prepare("SELECT COALESCE(SUM(n),0) AS n FROM sms_usage WHERE day>=?").get(utcDay(Date.now() - 29 * 86400_000)) as { n: number }).n);
    return { today, month, limits: smsLimits() };
  } catch { return { today: 0, month: 0, limits: smsLimits() }; }
}
function countSms(kind: SmsKind) {
  try { usageDb().prepare("INSERT INTO sms_usage (day, kind, n) VALUES (?,?,1) ON CONFLICT(day, kind) DO UPDATE SET n=n+1").run(utcDay(), kind); } catch (e) { console.error("[sms] usage not counted", e); }
}
function overBudget(kind: SmsKind): string | null {
  const u = smsUsage(), { day, month } = u.limits;
  if (kind === "info" && ((day > 0 && u.today >= day - SMS_RESERVE_DAY) || (month > 0 && u.month >= month - SMS_RESERVE_MONTH)))
    return `SMS budget kept for sign-in codes (${u.today}/${day} today, ${u.month}/${month} in 30 days)`;
  return null;
}

export type SmsOpts = { sim?: number; onResend?: (smsId: string) => void };
export async function sendSms(toE164: string, text: string, kind: SmsKind = "info", opts: SmsOpts = {}): Promise<SendResult> {
  const c = notifyConfig();
  const provider = c.sms.provider;
  if (c.dryRun) return dry(provider);
  const held = overBudget(kind);
  if (held) { console.warn(`[sms] ${kind} SMS not sent: ${held}`); return { ok: false, provider, error: held, retryable: false }; }
  const r = provider === "textbee" ? await sendTextbee(toE164, text, opts.sim)
    : provider === "httpsms" ? await sendHttpSms(toE164, text)
    : provider === "infobip" ? await sendInfobip(toE164, text) : provider === "android" ? await sendAndroid(toE164, text) : await sendTwilio(toE164, text);
  if (r.ok && !r.dryRun) countSms(kind);
  if (r.ok && !r.dryRun && provider === "textbee" && kind === "code" && opts.sim === undefined) backupIfUndelivered(toE164, text, r.providerId, opts.onResend);
  return r;
}

/**
 * Some numbers never get SMS from our SIM's network (the phone sends it, the network never delivers it).
 * 20 s after a code SMS, if no delivery report came back, send it again through the phone's OTHER SIM
 * (another operator: put an Inwi or Orange SIM in the second slot). No second SIM in service: nothing happens.
 */
const BACKUP_AFTER_MS = Number(process.env.SMS_BACKUP_AFTER_MS ?? 20_000);
function backupIfUndelivered(to: string, text: string, batchId: string, onResend?: (smsId: string) => void) {
  const t = setTimeout(async () => {
    try {
      const first = await textbeeSmsInfo(batchId);
      if (first.state === "delivered") return;
      const other = first.sims.find((s) => s !== first.sim);
      if (other === undefined) { console.warn(`[sms] code SMS not confirmed after ${BACKUP_AFTER_MS / 1000}s (${first.state}); no second SIM in service to retry on`); return; }
      const r = await sendSms(to, text, "code", { sim: other });
      if (r.ok) { console.log(`[sms] code SMS not confirmed (${first.state}): sent again on SIM ${other}`); onResend?.(r.providerId); }
      else console.error("[sms] backup SIM send failed:", r.error);
    } catch (e) { console.error("[sms] backup check failed", e); }
  }, BACKUP_AFTER_MS);
  t.unref?.();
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

/**
 * Android phone as the SMS gateway: the "SMS Gateway for Android" app sends the text from the phone's own SIM.
 * POST {SMSGATE_URL}/message, Basic auth (username/password shown in the app), body { textMessage: { text }, phoneNumbers }.
 * Cloud mode: https://api.sms-gate.app/3rdparty/v1 (phone online anywhere). Local mode: http://<phone-ip>:8080.
 */
async function sendAndroid(to: string, text: string): Promise<SendResult> {
  const c = notifyConfig().sms;
  if (!c.gatewayUser || !c.gatewayPass) return { ok: false, provider: "android", error: "SMS gateway is not configured (SMSGATE_USERNAME, SMSGATE_PASSWORD)", retryable: false };
  const r = await post(`${c.gatewayUrl}/message`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${c.gatewayUser}:${c.gatewayPass}`).toString("base64"), "Content-Type": "application/json" },
    body: JSON.stringify({ textMessage: { text }, phoneNumbers: [to], withDeliveryReport: true }),
  });
  if (r.status === 0) return { ok: false, provider: "android", error: `Network: ${r.error}`, retryable: true };
  const id = typeof r.body.id === "string" ? r.body.id : undefined;
  if (r.status < 300 && id) return { ok: true, provider: "android", providerId: id, dryRun: false };
  return {
    ok: false,
    provider: "android",
    error: `SMS gateway ${r.status}: ${String(r.body.message ?? r.body.error ?? "refused")}`.slice(0, 300),
    // the phone may be offline or busy: the cloud relay answers 5xx/429, try again later
    retryable: r.status >= 500 || r.status === 429,
  };
}

/**
 * textbee.dev: the textbee Android app sends from the phone's SIM. POST {base}/api/v1/gateway/send-sms,
 * header x-api-key (dashboard), body { recipients: [e164], message }. 200 = queued for the phone ({ data: { smsBatchId } }).
 */
const gt = globalThis as unknown as { __textbeeHealth?: { at: number; online: boolean } };
/**
 * Can the Android phone that sends the SMS take one? (an enabled device exists; cached 60 s)
 * A stale heartbeat doesn't count as offline: Android battery saving often spaces the textbee app's
 * heartbeats past 15+ minutes, yet textbee queues the SMS and pushes it to the phone, which wakes and sends it.
 */
export async function textbeeOnline(): Promise<boolean> {
  const c = notifyConfig().sms;
  const now = Date.now();
  if (gt.__textbeeHealth && now - gt.__textbeeHealth.at < 60_000) return gt.__textbeeHealth.online;
  try {
    const r = await fetch(`${c.textbeeBase}/api/v1/gateway/devices`, { headers: { "x-api-key": c.textbeeKey }, signal: AbortSignal.timeout(6000) });
    const j = (await r.json()) as { data?: { enabled?: boolean; lastHeartbeat?: string }[] };
    const devices = j.data ?? [];
    const online = devices.some((d) => d.enabled !== false);
    const fresh = devices.some((d) => d.enabled !== false && (!d.lastHeartbeat || now - Date.parse(d.lastHeartbeat) < 15 * 60_000));
    if (online && !fresh) console.warn("[textbee] SMS phone's last heartbeat is over 15 min old; sending anyway (textbee queues it)");
    gt.__textbeeHealth = { at: now, online };
    return online;
  } catch {
    return true; // can't tell: try to send, textbee queues it for the phone
  }
}

async function sendTextbee(to: string, text: string, sim?: number): Promise<SendResult> {
  const c = notifyConfig().sms;
  if (!c.textbeeKey) return { ok: false, provider: "textbee", error: "textbee is not configured (TEXTBEE_API_KEY)", retryable: false };
  if (!c.textbeeBase.includes("127.0.0.1") && !c.textbeeBase.includes("localhost") && !(await textbeeOnline()))
    return { ok: false, provider: "textbee", error: "The SMS phone is offline right now", retryable: true };
  const r = await post(`${c.textbeeBase}/api/v1/gateway/send-sms`, {
    method: "POST",
    headers: { "x-api-key": c.textbeeKey, "Content-Type": "application/json" },
    body: JSON.stringify({ recipients: [to], message: text, ...(sim !== undefined ? { simSubscriptionId: sim } : {}) }),
  });
  if (r.status === 0) return { ok: false, provider: "textbee", error: `Network: ${r.error}`, retryable: true };
  const data = (r.body.data ?? {}) as Record<string, unknown>;
  if (r.status < 300 && data.success !== false) return { ok: true, provider: "textbee", providerId: String(data.smsBatchId ?? data.id ?? `tb_${Date.now()}`), dryRun: false };
  return { ok: false, provider: "textbee", error: `textbee ${r.status}: ${String(r.body.message ?? r.body.error ?? data.message ?? "refused")}`.slice(0, 300), retryable: r.status >= 500 || r.status === 429 };
}

/**
 * What happened to a textbee SMS batch: "delivered" (the carrier confirmed it), "failed", "sent" (left the phone,
 * no delivery report yet: some numbers/networks never confirm), "queued" (still waiting for the phone) or "unknown".
 */
export type SmsState = "delivered" | "failed" | "sent" | "queued" | "unknown";
export async function textbeeSmsState(batchId: string): Promise<SmsState> {
  return (await textbeeSmsInfo(batchId)).state;
}

type TbSim = { subscriptionId?: number; serviceState?: string };
type TbDevice = { _id?: string; simInfo?: { sims?: TbSim[] } };
/** State of a batch, the SIM it went out on, and the device's SIMs that have mobile service. */
export async function textbeeSmsInfo(batchId: string): Promise<{ state: SmsState; sim?: number; sims: number[] }> {
  const c = notifyConfig().sms;
  if (!c.textbeeKey || !/^[a-f0-9]{24}$/i.test(batchId)) return { state: "unknown", sims: [] };
  try {
    const devs = await fetch(`${c.textbeeBase}/api/v1/gateway/devices`, { headers: { "x-api-key": c.textbeeKey }, signal: AbortSignal.timeout(5000) });
    const list = ((await devs.json()) as { data?: TbDevice[] }).data ?? [];
    for (const dev of list) {
      if (!dev._id) continue;
      const r = await fetch(`${c.textbeeBase}/api/v1/gateway/devices/${dev._id}/sms-batch/${batchId}`, { headers: { "x-api-key": c.textbeeKey }, signal: AbortSignal.timeout(5000) });
      if (!r.ok) continue;
      const data = ((await r.json()) as { data?: { batch?: Record<string, number | string>; messages?: { simUsed?: { subscriptionId?: number } }[] } }).data;
      const b = data?.batch;
      if (!b) continue;
      const sims = (dev.simInfo?.sims ?? []).filter((s) => s.serviceState === "IN_SERVICE" && typeof s.subscriptionId === "number").map((s) => s.subscriptionId!);
      const sim = data?.messages?.[0]?.simUsed?.subscriptionId;
      const state: SmsState = Number(b.deliveredCount) > 0 ? "delivered" : Number(b.failureCount) > 0 ? "failed"
        : Number(b.sentCount) > 0 || Number(b.successCount) > 0 ? "sent" : "queued";
      return { state, sim, sims };
    }
  } catch { /* textbee unreachable: say nothing */ }
  return { state: "unknown", sims: [] };
}

/**
 * httpSMS (httpsms.com): the httpSMS Android app sends from the phone's SIM. POST {base}/v1/messages/send,
 * header x-api-key, body { from: <the phone's own number>, to, content }.
 */
async function sendHttpSms(to: string, text: string): Promise<SendResult> {
  const c = notifyConfig().sms;
  if (!c.httpsmsKey || !c.httpsmsFrom) return { ok: false, provider: "httpsms", error: "httpSMS is not configured (HTTPSMS_API_KEY, HTTPSMS_FROM)", retryable: false };
  const r = await post(`${c.httpsmsBase}/v1/messages/send`, {
    method: "POST",
    headers: { "x-api-key": c.httpsmsKey, "Content-Type": "application/json" },
    body: JSON.stringify({ from: c.httpsmsFrom, to, content: text, encrypted: false }),
  });
  if (r.status === 0) return { ok: false, provider: "httpsms", error: `Network: ${r.error}`, retryable: true };
  const data = (r.body.data ?? {}) as Record<string, unknown>;
  if (r.status < 300 && r.body.status !== "error") return { ok: true, provider: "httpsms", providerId: String(data.id ?? `hs_${Date.now()}`), dryRun: false };
  return { ok: false, provider: "httpsms", error: `httpSMS ${r.status}: ${String(r.body.message ?? "refused")}`.slice(0, 300), retryable: r.status >= 500 || r.status === 429 };
}

/** SMS Gateway webhooks: X-Signature = hex HMAC-SHA256(signingKey, rawBody + X-Timestamp); timestamp within ±5 min. */
export function verifyGatewaySignature(raw: string, signature: string | null, timestamp: string | null, key: string, now = Date.now()): boolean {
  if (!signature || !timestamp || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const want = createHmac("sha256", key).update(raw + timestamp, "utf8").digest();
  const got = Buffer.from(signature, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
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
export type InlineImage = { filename: string; content: string /* base64 */; contentId: string };

/** Gmail (or any) SMTP: SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS. Takes priority over Resend when set. */
const smtpReady = () => !!(process.env.SMTP_USER && process.env.SMTP_PASS);
/** Email is sent through SMTP (e.g. Gmail) or Resend when configured, unless EMAIL_DRY_RUN=1 (then it is only logged). */
export const emailDryRun = () => process.env.EMAIL_DRY_RUN === "1" || (!smtpReady() && !process.env.RESEND_API_KEY);
export const emailProvider = () => (smtpReady() ? "smtp" : "resend");

type Mailer = { sendMail(o: Record<string, unknown>): Promise<{ messageId?: string }> };
const gm = globalThis as unknown as { __dafterSmtp?: Mailer };
async function smtp(): Promise<Mailer> {
  if (!gm.__dafterSmtp) {
    const nodemailer = (await import("nodemailer")).default;
    const port = Number(process.env.SMTP_PORT || 465);
    gm.__dafterSmtp = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com", port, secure: port === 465, pool: true, maxConnections: 3, maxMessages: 100,
      // a sign-in code must never wait forever on a stalled connection
      connectionTimeout: 10_000, greetingTimeout: 8_000, socketTimeout: 20_000,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    }) as unknown as Mailer;
  }
  return gm.__dafterSmtp;
}

async function sendSmtp(to: string, subject: string, html: string, text: string, inline: InlineImage[], retried = false): Promise<SendResult> {
  try {
    const from = process.env.DAFTER_EMAIL_FROM || `Deftar <${process.env.SMTP_USER}>`;
    const info = await (await smtp()).sendMail({
      from, to, subject, html, text, ...(process.env.DAFTER_EMAIL_REPLY_TO ? { replyTo: process.env.DAFTER_EMAIL_REPLY_TO } : {}),
      attachments: inline.map((a) => ({ filename: a.filename, content: Buffer.from(a.content, "base64"), cid: a.contentId })),
    });
    return { ok: true, provider: "smtp", providerId: String(info.messageId ?? `smtp_${Date.now()}`), dryRun: false };
  } catch (e) {
    const err = e as { responseCode?: number; code?: string; message?: string };
    // the pooled connection died (Gmail closes idle ones): open a fresh one and try once more right away
    if (!retried && !err.responseCode && ["ECONNECTION", "ESOCKET", "ETIMEDOUT", "EPIPE", "ECONNRESET"].includes(err.code ?? "")) {
      gm.__dafterSmtp = undefined;
      return sendSmtp(to, subject, html, text, inline, true);
    }
    // 4xx SMTP replies and network errors are temporary (Gmail rate limit 421/454); 5xx (bad login, refused address) are not
    const temporary = !err.responseCode || (err.responseCode >= 400 && err.responseCode < 500) || ["ETIMEDOUT", "ECONNECTION", "ESOCKET"].includes(err.code ?? "");
    return { ok: false, provider: "smtp", error: `SMTP ${err.responseCode ?? err.code ?? ""}: ${err.message ?? "refused"}`.slice(0, 300), retryable: temporary };
  }
}

export async function sendEmailMessage(to: string, subject: string, html: string, text: string, inline: InlineImage[] = []): Promise<SendResult> {
  if (emailDryRun()) return dry(emailProvider());
  if (smtpReady()) return sendSmtp(to, subject, html, text, inline);
  const from = process.env.DAFTER_EMAIL_FROM || "Deftar <onboarding@resend.dev>";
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
