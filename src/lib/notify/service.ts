import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { canSend, checkCode, createCodeRecord, generateCode, type CodeRecord } from "@/lib/auth/core";
import { read as readAuth, mutate as mutateAuth } from "@/lib/auth/store";
import { database } from "@/lib/live/database";
import { EVENTS, MESSAGES, OTP, renderOtpSms, renderSms, renderWhatsApp, templateParams, WA_LANG, type NotifyChannel, type NotifyEvent, type NotifyLang } from "./messages";
import { isMobile, maskE164, toE164 } from "./phone";
import { emailDryRun, emailProvider, notifyConfig, sendEmailMessage, sendSms, sendWhatsAppTemplate, type InlineImage, type SendResult } from "./providers";
import { renderEmail, type EmailData, type EmailKind, type EmailLang } from "./email-templates";

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */
const g = globalThis as unknown as { __notifyInit?: boolean; __notifyWorker?: { timer: ReturnType<typeof setInterval>; running: boolean } };

function db() {
  const d = database();
  if (!g.__notifyInit) {
    d.exec(`
      CREATE TABLE IF NOT EXISTS notification_prefs (
        customer_id TEXT PRIMARY KEY, phone TEXT,
        whatsapp INTEGER NOT NULL DEFAULT 0, sms INTEGER NOT NULL DEFAULT 0,
        whatsapp_verified_at INTEGER, sms_verified_at INTEGER,
        preferred TEXT NOT NULL DEFAULT 'whatsapp', fallback_sms INTEGER NOT NULL DEFAULT 1,
        types TEXT NOT NULL DEFAULT '{}', lang TEXT NOT NULL DEFAULT 'ar',
        consent_at INTEGER, consent_text TEXT, consent_ip TEXT,
        whatsapp_opt_out_at INTEGER, sms_opt_out_at INTEGER, updated_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS prefs_phone ON notification_prefs(phone);
      CREATE TABLE IF NOT EXISTS notification_otps (key TEXT PRIMARY KEY, record TEXT, sends TEXT NOT NULL DEFAULT '[]');
      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY, idem_key TEXT NOT NULL UNIQUE, customer_id TEXT NOT NULL, event TEXT NOT NULL, channel TEXT NOT NULL,
        to_phone TEXT NOT NULL, lang TEXT NOT NULL, vars TEXT NOT NULL, body TEXT NOT NULL,
        status TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL,
        provider TEXT, provider_id TEXT, error TEXT, fallback_of TEXT, dry_run INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS notif_due ON notifications(status, next_at);
      CREATE INDEX IF NOT EXISTS notif_provider ON notifications(provider_id);
      CREATE INDEX IF NOT EXISTS notif_created ON notifications(created_at DESC);
      CREATE TABLE IF NOT EXISTS notification_status_log (id INTEGER PRIMARY KEY AUTOINCREMENT, notification_id TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL, detail TEXT);
      CREATE INDEX IF NOT EXISTS notif_log_id ON notification_status_log(notification_id);`);
    g.__notifyInit = true;
    void normalizeExistingPhones().catch((e) => console.error("[notify] phone normalization failed", e));
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Preferences                                                         */
/* ------------------------------------------------------------------ */
export type Prefs = {
  customerId: string;
  phone: string | null;
  whatsapp: boolean;
  sms: boolean;
  whatsappVerifiedAt: number | null;
  smsVerifiedAt: number | null;
  preferred: NotifyChannel;
  fallbackSms: boolean;
  types: Record<NotifyEvent, boolean>;
  lang: NotifyLang;
  consentAt: number | null;
  consentText: string | null;
  whatsappOptOutAt: number | null;
  smsOptOutAt: number | null;
  updatedAt: number;
};

const defaultTypes = () => Object.fromEntries(EVENTS.map((e) => [e, MESSAGES[e].defaultOn])) as Record<NotifyEvent, boolean>;

type Row = Record<string, unknown>;
function fromRow(r: Row): Prefs {
  const n = (v: unknown) => (v == null ? null : Number(v));
  return {
    customerId: String(r.customer_id),
    phone: (r.phone as string) ?? null,
    whatsapp: !!r.whatsapp,
    sms: !!r.sms,
    whatsappVerifiedAt: n(r.whatsapp_verified_at),
    smsVerifiedAt: n(r.sms_verified_at),
    preferred: r.preferred === "sms" ? "sms" : "whatsapp",
    fallbackSms: !!r.fallback_sms,
    types: { ...defaultTypes(), ...JSON.parse(String(r.types || "{}")) },
    lang: (["ar", "fr", "en"].includes(String(r.lang)) ? r.lang : "ar") as NotifyLang,
    consentAt: n(r.consent_at),
    consentText: (r.consent_text as string) ?? null,
    whatsappOptOutAt: n(r.whatsapp_opt_out_at),
    smsOptOutAt: n(r.sms_opt_out_at),
    updatedAt: Number(r.updated_at),
  };
}

export function getPrefs(customerId: string): Prefs {
  const r = db().prepare("SELECT * FROM notification_prefs WHERE customer_id=?").get(customerId) as Row | undefined;
  if (r) return fromRow(r);
  return { customerId, phone: null, whatsapp: false, sms: false, whatsappVerifiedAt: null, smsVerifiedAt: null, preferred: "whatsapp", fallbackSms: true, types: defaultTypes(), lang: "ar", consentAt: null, consentText: null, whatsappOptOutAt: null, smsOptOutAt: null, updatedAt: 0 };
}

export function savePrefs(p: Prefs) {
  db().prepare(`INSERT INTO notification_prefs (customer_id, phone, whatsapp, sms, whatsapp_verified_at, sms_verified_at, preferred, fallback_sms, types, lang, consent_at, consent_text, whatsapp_opt_out_at, sms_opt_out_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(customer_id) DO UPDATE SET phone=excluded.phone, whatsapp=excluded.whatsapp, sms=excluded.sms, whatsapp_verified_at=excluded.whatsapp_verified_at,
      sms_verified_at=excluded.sms_verified_at, preferred=excluded.preferred, fallback_sms=excluded.fallback_sms, types=excluded.types, lang=excluded.lang,
      consent_at=excluded.consent_at, consent_text=excluded.consent_text, whatsapp_opt_out_at=excluded.whatsapp_opt_out_at, sms_opt_out_at=excluded.sms_opt_out_at, updated_at=excluded.updated_at`)
    .run(p.customerId, p.phone, p.whatsapp ? 1 : 0, p.sms ? 1 : 0, p.whatsappVerifiedAt, p.smsVerifiedAt, p.preferred, p.fallbackSms ? 1 : 0, JSON.stringify(p.types), p.lang, p.consentAt, p.consentText, p.whatsappOptOutAt, p.smsOptOutAt, Date.now());
}

/**
 * Accounts verified by phone get their karné messages by SMS, the way email accounts get emails: switched on once,
 * at sign-up / sign-in, unless the person already chose (on or off) or replied STOP. They can turn it off in the app.
 */
export function enableSmsForPhoneAccount(customerId: string | undefined, phoneE164: string | undefined, lang: NotifyLang = "ar") {
  if (!customerId || !phoneE164) return;
  try {
    const p = getPrefs(customerId);
    if (p.consentAt || p.smsOptOutAt || p.updatedAt) return;
    const now = Date.now();
    savePrefs({ ...p, phone: phoneE164, sms: true, smsVerifiedAt: now, preferred: "sms", lang, consentAt: now,
      consentText: "Signed up with this phone number: Deftar texts karné updates (new lines, payments, reminders). Reply STOP or switch it off in the app." });
  } catch (e) { console.error("[notify] could not switch SMS on", e); }
}

/** Account deleted: message settings and anything still waiting to be sent are removed. */
export function forgetNotifications(ids: string[]) {
  for (const id of ids.filter(Boolean)) {
    db().prepare("DELETE FROM notification_prefs WHERE customer_id=?").run(id);
    db().prepare("DELETE FROM notifications WHERE customer_id=? AND status IN ('queued','retrying')").run(id);
  }
}

/** What the owner sees (their own number in full). */
export const publicPrefs = (p: Prefs) => ({
  ...p,
  verified: { whatsapp: !!p.whatsappVerifiedAt, sms: !!p.smsVerifiedAt },
  optedOut: { whatsapp: !!p.whatsappOptOutAt, sms: !!p.smsOptOutAt },
  dryRun: notifyConfig().dryRun,
});

/**
 * One-time migration, runs when the tables are first opened:
 * every phone stored on an account is rewritten in E.164, and customers without notification
 * settings get their account's number pre-filled (still unverified for WhatsApp/SMS).
 */
export async function normalizeExistingPhones() {
  const data = await readAuth();
  const fixes = data.users.filter((u) => u.phone && toE164(u.phone) && toE164(u.phone) !== u.phone).length;
  if (fixes) {
    await mutateAuth((d) => { for (const u of d.users) { const e = u.phone ? toE164(u.phone) : null; if (u.phone && e) u.phone = e; } });
    console.log(`[notify] normalized ${fixes} account phone number(s) to E.164`);
  }
  const d = database();
  const seed = d.prepare("INSERT OR IGNORE INTO notification_prefs (customer_id, phone, types, updated_at) VALUES (?,?,?,?)");
  for (const u of (await readAuth()).users) {
    const e = u.phone ? toE164(u.phone) : null;
    if (u.customerId && e) seed.run(u.customerId, e, JSON.stringify(defaultTypes()), Date.now());
  }
}

/* ------------------------------------------------------------------ */
/* OTP (verify a number before a channel is switched on)               */
/* ------------------------------------------------------------------ */
const otpKey = (customerId: string, channel: NotifyChannel, phone: string) => `${customerId}:${channel}:${phone}`;

export type OtpStart = { ok: true; sentTo: string; dryRun: boolean; preview?: { channel: NotifyChannel; to: string; message: string; code: string } } | { ok: false; error: string; status: number; retryAfter?: number };

export async function startOtp(customerId: string, channel: NotifyChannel, phoneInput: unknown, lang: NotifyLang): Promise<OtpStart> {
  const phone = toE164(phoneInput);
  if (!phone) return { ok: false, error: "Enter a valid mobile number (06…, 07… or +country code)", status: 400 };
  if (!isMobile(phone)) return { ok: false, error: "This looks like a landline. Use a mobile number.", status: 400 };
  const d = db();
  const now = Date.now();
  // per-number limit (30 s between codes, 6 per hour), shared by every account
  const sendKey = `sends:${phone}`;
  const row = d.prepare("SELECT sends FROM notification_otps WHERE key=?").get(sendKey) as { sends: string } | undefined;
  const sends = (JSON.parse(row?.sends ?? "[]") as number[]).filter((t) => now - t < 3600_000);
  const gate = canSend(sends, now);
  if (!gate.ok) return { ok: false, error: gate.error, status: 429, retryAfter: gate.retryAfter };
  d.prepare("INSERT OR REPLACE INTO notification_otps (key, record, sends) VALUES (?, NULL, ?)").run(sendKey, JSON.stringify([...sends, now]));

  const code = generateCode();
  d.prepare("INSERT OR REPLACE INTO notification_otps (key, record, sends) VALUES (?, ?, '[]')").run(otpKey(customerId, channel, phone), JSON.stringify(createCodeRecord(code, now)));

  const text = renderOtpSms(lang, code);
  let r: SendResult = channel === "whatsapp" ? await sendWhatsAppTemplate(phone, OTP.template, WA_LANG[lang], [code], code) : await sendSms(phone, text, "code");
  if (!r.ok && r.retryable) r = channel === "whatsapp" ? await sendWhatsAppTemplate(phone, OTP.template, WA_LANG[lang], [code], code) : await sendSms(phone, text, "code");
  logOtp(customerId, channel, phone, lang, r);
  if (!r.ok) return { ok: false, error: r.notOnWhatsApp ? "This number can't receive WhatsApp messages. Try SMS." : "We couldn't send the code. Try again in a moment.", status: 502 };
  return { ok: true, sentTo: maskE164(phone), dryRun: r.dryRun, ...(r.dryRun ? { preview: { channel, to: maskE164(phone), message: text, code } } : {}) };
}

/** The code itself is never stored in the log. */
function logOtp(customerId: string, channel: NotifyChannel, phone: string, lang: NotifyLang, r: SendResult) {
  const id = newId();
  const now = Date.now();
  db().prepare(`INSERT INTO notifications (id, idem_key, customer_id, event, channel, to_phone, lang, vars, body, status, attempts, next_at, provider, provider_id, error, dry_run, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,?,?,?)`).run(id, `otp:${id}`, customerId, "otp", channel, phone, lang, "{}", renderOtpSms(lang, "••••••"), r.ok ? "sent" : "failed", now, r.provider, r.ok ? r.providerId : null, r.ok ? null : r.error, r.ok && r.dryRun ? 1 : 0, now, now);
  statusLog(id, r.ok ? "sent" : "failed", r.ok ? (r.dryRun ? "dry run" : r.provider) : r.error);
}

export function verifyOtp(customerId: string, channel: NotifyChannel, phoneInput: unknown, code: unknown, consent: { text: string; ip: string; lang: NotifyLang }): { ok: true; prefs: Prefs } | { ok: false; error: string; status: number } {
  const phone = toE164(phoneInput);
  if (!phone) return { ok: false, error: "Enter a valid mobile number", status: 400 };
  const d = db();
  const key = otpKey(customerId, channel, phone);
  const row = d.prepare("SELECT record FROM notification_otps WHERE key=?").get(key) as { record: string | null } | undefined;
  const rec = row?.record ? (JSON.parse(row.record) as CodeRecord) : undefined;
  const res = checkCode(rec, code, Date.now());
  if (!res.ok) {
    if (res.spent) d.prepare("DELETE FROM notification_otps WHERE key=?").run(key);
    else if (rec) d.prepare("UPDATE notification_otps SET record=? WHERE key=?").run(JSON.stringify(rec), key); // attempts++ was applied in place
    return { ok: false, error: res.error, status: 400 };
  }
  d.prepare("DELETE FROM notification_otps WHERE key=?").run(key);
  const p = getPrefs(customerId);
  const now = Date.now();
  if (p.phone !== phone) { p.whatsappVerifiedAt = null; p.smsVerifiedAt = null; p.whatsapp = false; p.sms = false; } // new number: start over
  p.phone = phone;
  if (channel === "whatsapp") { p.whatsappVerifiedAt = now; p.whatsapp = true; p.whatsappOptOutAt = null; }
  else { p.smsVerifiedAt = now; p.sms = true; p.smsOptOutAt = null; }
  if (!(channel === "whatsapp" ? p.sms : p.whatsapp)) p.preferred = channel;
  p.consentAt = now;
  p.consentText = consent.text.slice(0, 500);
  p.lang = consent.lang;
  savePrefs(p);
  d.prepare("UPDATE notification_prefs SET consent_ip=? WHERE customer_id=?").run(consent.ip, customerId);
  return { ok: true, prefs: getPrefs(customerId) };
}

/* ------------------------------------------------------------------ */
/* notify(): the one entry point                                       */
/* ------------------------------------------------------------------ */
const newId = () => `n_${Date.now().toString(36)}${randomBytes(4).toString("hex")}`;
const usable = (p: Prefs, ch: NotifyChannel) => (ch === "whatsapp" ? p.whatsapp && !!p.whatsappVerifiedAt && !p.whatsappOptOutAt : p.sms && !!p.smsVerifiedAt && !p.smsOptOutAt);
/** SMS can rescue a failed WhatsApp message when SMS is on, or when the customer allowed "SMS if WhatsApp can't reach me". */
const smsFallbackAllowed = (p: Prefs) => !!p.phone && !p.smsOptOutAt && (usable(p, "sms") || (p.fallbackSms && !!p.consentAt && !!(p.whatsappVerifiedAt || p.smsVerifiedAt)));

export type NotifyResult = { queued: true; id: string; channel: NotifyChannel } | { queued: false; reason: "no-channel" | "type-off" | "duplicate" | "no-phone" };

/**
 * Sends `event` to the customer on their preferred channel (WhatsApp, else SMS), through the queue.
 * `idempotencyKey` makes repeats harmless: the same key is only ever sent once.
 */
export function notify(customerId: string, event: NotifyEvent, vars: Record<string, string>, idempotencyKey?: string): NotifyResult {
  const p = getPrefs(customerId);
  if (!p.phone) return { queued: false, reason: "no-phone" };
  if (!p.types[event]) return { queued: false, reason: "type-off" };
  const order: NotifyChannel[] = p.preferred === "sms" ? ["sms", "whatsapp"] : ["whatsapp", "sms"];
  const channel = order.find((c) => usable(p, c));
  if (!channel) return { queued: false, reason: "no-channel" };
  const key = idempotencyKey ?? `${event}:${customerId}:${createHash("sha256").update(JSON.stringify(vars)).digest("hex").slice(0, 16)}`;
  const id = enqueue({ customerId, event, channel, phone: p.phone, lang: p.lang, vars, key });
  if (!id) return { queued: false, reason: "duplicate" };
  kick();
  return { queued: true, id, channel };
}

function enqueue(j: { customerId: string; event: NotifyEvent; channel: NotifyChannel; phone: string; lang: NotifyLang; vars: Record<string, string>; key: string; fallbackOf?: string }): string | null {
  const id = newId();
  const now = Date.now();
  const body = j.channel === "whatsapp" ? renderWhatsApp(j.event, j.lang, j.vars) : renderSms(j.event, j.lang, j.vars);
  const r = db().prepare(`INSERT OR IGNORE INTO notifications (id, idem_key, customer_id, event, channel, to_phone, lang, vars, body, status, attempts, next_at, fallback_of, dry_run, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?, 'queued', 0, ?, ?, 0, ?, ?)`).run(id, j.key, j.customerId, j.event, j.channel, j.phone, j.lang, JSON.stringify(j.vars), body, now, j.fallbackOf ?? null, now, now);
  if (!r.changes) return null;
  statusLog(id, "queued", j.fallbackOf ? `fallback for ${j.fallbackOf}` : j.channel);
  return id;
}

function statusLog(id: string, status: string, detail?: string | null) {
  db().prepare("INSERT INTO notification_status_log (notification_id, at, status, detail) VALUES (?,?,?,?)").run(id, Date.now(), status, detail ?? null);
}

/* ------------------------------------------------------------------ */
/* Worker: claims due jobs, retries with backoff, falls back to SMS    */
/* ------------------------------------------------------------------ */
export const MAX_ATTEMPTS = 5;
/** 5 s, 20 s, 80 s, 5 min… (×4 each time, capped at 15 min) plus up to 20 % jitter. NOTIFY_RETRY_BASE_MS changes the 5 s (tests). */
export const backoffMs = (attempts: number) => Math.min(15 * 60_000, (Number(process.env.NOTIFY_RETRY_BASE_MS) || 5_000) * 4 ** (attempts - 1)) * (1 + Math.random() * 0.2);

type Job = { id: string; idem_key: string; customer_id: string; event: NotifyEvent; channel: NotifyChannel | "email"; to_phone: string; lang: NotifyLang; vars: string; body: string; status: string; attempts: number };

export function startWorker() {
  if (g.__notifyWorker) return;
  const timer = setInterval(() => void tick(), 2000);
  (timer as { unref?: () => void }).unref?.();
  g.__notifyWorker = { timer, running: false };
}
function kick() { startWorker(); void tick(); }

export async function tick() {
  startWorker();
  const w = g.__notifyWorker!;
  if (w.running) return;
  w.running = true;
  try {
    const d = db();
    const now = Date.now();
    // a job stuck in "sending" (server stopped mid-send) goes back to the queue
    d.prepare("UPDATE notifications SET status='retrying', next_at=? WHERE status='sending' AND updated_at < ?").run(now, now - 120_000);
    const due = d.prepare("SELECT * FROM notifications WHERE status IN ('queued','retrying') AND next_at <= ? ORDER BY next_at LIMIT 20").all(now) as unknown as Job[];
    for (const job of due) {
      const claimed = d.prepare("UPDATE notifications SET status='sending', updated_at=? WHERE id=? AND status=?").run(Date.now(), job.id, job.status);
      if (claimed.changes) await deliver(job);
    }
  } catch (e) {
    console.error("[notify] worker error", e);
  } finally {
    w.running = false;
  }
}

async function deliver(job: Job) {
  const d = db();
  if (job.channel === "email") return deliverEmail(job);
  const p = getPrefs(job.customer_id);
  if (job.channel === "whatsapp" ? p.whatsappOptOutAt : p.smsOptOutAt) {
    d.prepare("UPDATE notifications SET status='cancelled', error='Opted out (STOP)', updated_at=? WHERE id=?").run(Date.now(), job.id);
    statusLog(job.id, "cancelled", "opted out before sending");
    return;
  }
  const vars = JSON.parse(job.vars) as Record<string, string>;
  const r: SendResult = job.channel === "whatsapp"
    ? await sendWhatsAppTemplate(job.to_phone, MESSAGES[job.event].whatsapp.template, WA_LANG[job.lang], templateParams(job.event, vars))
    : await sendSms(job.to_phone, job.body);
  settle(job, r);
}

/** Records a send result: sent, retry later with backoff, or failed (+ SMS fallback for WhatsApp). */
function settle(job: Job, r: SendResult) {
  const d = db();
  const attempts = job.attempts + 1;
  const now = Date.now();
  if (r.ok) {
    d.prepare("UPDATE notifications SET status='sent', attempts=?, provider=?, provider_id=?, error=NULL, dry_run=?, updated_at=? WHERE id=?").run(attempts, r.provider, r.providerId, r.dryRun ? 1 : 0, now, job.id);
    statusLog(job.id, "sent", r.dryRun ? "dry run: not sent to the provider" : `${r.provider} ${r.providerId}`);
    return;
  }
  if (r.optedOut && job.channel !== "email") optOut(job.customer_id, job.channel, "provider says the number opted out");
  if (r.retryable && attempts < MAX_ATTEMPTS) {
    d.prepare("UPDATE notifications SET status='retrying', attempts=?, next_at=?, provider=?, error=?, updated_at=? WHERE id=?").run(attempts, now + backoffMs(attempts), r.provider, r.error, now, job.id);
    statusLog(job.id, "retrying", r.error);
    return;
  }
  d.prepare("UPDATE notifications SET status='failed', attempts=?, provider=?, error=?, updated_at=? WHERE id=?").run(attempts, r.provider, r.error, now, job.id);
  statusLog(job.id, "failed", r.error);
  if (job.channel === "whatsapp") fallbackToSms(job);
}

/** WhatsApp didn't make it: send the same event by SMS (once, with its own idempotency key). */
function fallbackToSms(job: Pick<Job, "id" | "idem_key" | "customer_id" | "event" | "lang" | "vars">) {
  if (!(EVENTS as readonly string[]).includes(job.event)) return;
  const p = getPrefs(job.customer_id);
  if (!smsFallbackAllowed(p)) { statusLog(job.id, "no-fallback", "SMS fallback not allowed by the customer's settings"); return; }
  const id = enqueue({ customerId: job.customer_id, event: job.event, channel: "sms", phone: p.phone!, lang: job.lang, vars: JSON.parse(job.vars), key: `${job.idem_key}:sms`, fallbackOf: job.id });
  if (id) { statusLog(job.id, "fallback", `SMS ${id}`); kick(); }
}

/* ------------------------------------------------------------------ */
/* Webhooks: delivery status and STOP replies                          */
/* ------------------------------------------------------------------ */
const RANK: Record<string, number> = { queued: 0, retrying: 0, sending: 1, sent: 2, delivered: 3, read: 4 };

/** Applies a provider status to the message. Never moves backwards (a late "sent" can't undo "read"). */
export function applyStatus(providerId: string, status: "sent" | "delivered" | "read" | "failed", detail?: string, unreachable = false): boolean {
  const d = db();
  const row = d.prepare("SELECT * FROM notifications WHERE provider_id=?").get(providerId) as unknown as Job | undefined;
  if (!row) return false;
  if (status === "failed") {
    if ((RANK[row.status] ?? 0) >= 3 || row.status === "failed") return true;
    d.prepare("UPDATE notifications SET status='failed', error=?, updated_at=? WHERE id=?").run(detail ?? "failed", Date.now(), row.id);
    statusLog(row.id, "failed", detail);
    if (row.channel === "whatsapp" && unreachable) fallbackToSms(row);
    return true;
  }
  if ((RANK[status] ?? 0) <= (RANK[row.status] ?? -1) || row.status === "failed") { statusLog(row.id, `late:${status}`, detail); return true; }
  d.prepare("UPDATE notifications SET status=?, updated_at=? WHERE id=?").run(status, Date.now(), row.id);
  statusLog(row.id, status, detail);
  return true;
}

const findByPhone = (phone: string) => (db().prepare("SELECT customer_id FROM notification_prefs WHERE phone=?").all(phone) as { customer_id: string }[]).map((r) => r.customer_id);

export function optOut(customerId: string, channel: NotifyChannel, why: string) {
  const col = channel === "whatsapp" ? "whatsapp_opt_out_at" : "sms_opt_out_at";
  db().prepare(`UPDATE notification_prefs SET ${col}=COALESCE(${col}, ?), updated_at=? WHERE customer_id=?`).run(Date.now(), Date.now(), customerId);
  // anything still waiting on that channel is cancelled
  const pending = db().prepare("SELECT id FROM notifications WHERE customer_id=? AND channel=? AND status IN ('queued','retrying')").all(customerId, channel) as { id: string }[];
  for (const r of pending) { db().prepare("UPDATE notifications SET status='cancelled', error='Opted out (STOP)', updated_at=? WHERE id=?").run(Date.now(), r.id); statusLog(r.id, "cancelled", why); }
}

/** A STOP / START reply from `from` (any format) on `channel`. Returns the customers it applied to. */
export function inboundKeyword(fromRaw: string, channel: NotifyChannel, kind: "stop" | "start"): string[] {
  // providers send "+2126…", "2126…" (WhatsApp), "whatsapp:+2126…" (Twilio) or "06…" (an Android phone)
  const clean = fromRaw.replace(/^whatsapp:/, "").trim();
  const phone = clean.startsWith("+") || clean.startsWith("0") ? toE164(clean) : toE164(`+${clean}`);
  if (!phone) return [];
  const ids = findByPhone(phone);
  for (const id of ids) {
    if (kind === "stop") optOut(id, channel, `STOP reply on ${channel}`);
    else {
      const col = channel === "whatsapp" ? "whatsapp_opt_out_at" : "sms_opt_out_at";
      db().prepare(`UPDATE notification_prefs SET ${col}=NULL, updated_at=? WHERE customer_id=?`).run(Date.now(), id);
    }
  }
  return ids;
}

/* ------------------------------------------------------------------ */
/* Reading the log                                                     */
/* ------------------------------------------------------------------ */
export function listNotifications(opts: { customerId?: string; limit?: number } = {}) {
  const d = db();
  const rows = (opts.customerId
    ? d.prepare("SELECT * FROM notifications WHERE customer_id=? ORDER BY created_at DESC LIMIT ?").all(opts.customerId, opts.limit ?? 50)
    : d.prepare("SELECT * FROM notifications ORDER BY created_at DESC LIMIT ?").all(opts.limit ?? 100)) as Row[];
  const log = d.prepare("SELECT at, status, detail FROM notification_status_log WHERE notification_id=? ORDER BY id");
  return rows.map((r) => ({
    id: r.id, key: r.idem_key, customerId: r.customer_id, event: r.event, channel: r.channel, to: r.channel === "email" ? maskEmail(String(r.to_phone)) : maskE164(String(r.to_phone)), lang: r.lang,
    body: r.body, status: r.status, attempts: r.attempts, provider: r.provider, providerId: r.provider_id, error: r.error, fallbackOf: r.fallback_of,
    dryRun: !!r.dry_run, createdAt: r.created_at, updatedAt: r.updated_at, history: log.all(String(r.id)),
  }));
}

/* ------------------------------------------------------------------ */
/* Email: one call per account event                                   */
/* ------------------------------------------------------------------ */
const maskEmail = (e: string) => { const [u, dom] = e.split("@"); return `${u.slice(0, 2)}•••@${dom ?? ""}`; };

export type EmailTarget = { uid?: string; customerId?: string };

/**
 * Queues an account email (welcome, receipt, payment, security…) to the account's verified email address.
 * Same queue, retries and idempotency as WhatsApp/SMS. New event types: one call to notifyEmail().
 * Returns false when the account has no verified email (nothing to send) or the key was already used.
 */
export async function notifyEmail(target: EmailTarget, kind: EmailKind, data: EmailData, idempotencyKey: string, lang?: EmailLang): Promise<boolean> {
  const users = (await readAuth()).users;
  const u = users.find((x) => (target.uid && x.id === target.uid) || (target.customerId && x.customerId === target.customerId));
  if (!u?.email || !u.emailVerified) return false;
  // explicit language > the language saved on the WhatsApp/SMS settings > the one chosen at sign-up
  const prefs = u.customerId ? getPrefs(u.customerId) : null;
  const l: EmailLang = lang ?? (prefs?.updatedAt && (prefs.whatsapp || prefs.sms) ? prefs.lang : u.lang ?? prefs?.lang ?? "ar");
  const id = newId();
  const now = Date.now();
  const base = notifyConfig().publicUrl || "http://localhost:3000";
  const preview = renderEmail(kind, l, data, base);
  const r = db().prepare(`INSERT OR IGNORE INTO notifications (id, idem_key, customer_id, event, channel, to_phone, lang, vars, body, status, attempts, next_at, dry_run, created_at, updated_at)
    VALUES (?,?,?,?, 'email', ?,?,?,?, 'queued', 0, ?, 0, ?, ?)`).run(id, `email:${idempotencyKey}`, u.customerId ?? u.id, kind, u.email, l, JSON.stringify({ kind, data, base }), preview.subject, now, now, now);
  if (!r.changes) return false;
  statusLog(id, "queued", "email");
  kick();
  return true;
}

/** The same email to every customer of the store who has a verified email (e.g. a newly published item). */
export async function notifyEmailAllCustomers(customerIds: string[], kind: EmailKind, data: EmailData, keyPrefix: string) {
  let n = 0;
  for (const c of customerIds) if (await notifyEmail({ customerId: c }, kind, data, `${keyPrefix}:${c}`)) n++;
  return n;
}

/** Pictures travel inside each email as inline attachments (cid:), so they show in Gmail without a public site:
 * the logo, the animated character of this email (GIF) and the three small characters of the footer. */
const assetCache = new Map<string, InlineImage | null>();
async function inlineAsset(file: string, contentId: string): Promise<InlineImage | null> {
  if (assetCache.has(file)) return assetCache.get(file)!;
  let out: InlineImage | null = null;
  try {
    const { readFile } = await import("node:fs/promises");
    out = { filename: file, content: (await readFile(`${process.cwd()}/public/email/${file}`)).toString("base64"), contentId };
  } catch { /* falls back to the public URL */ }
  assetCache.set(file, out);
  return out;
}

/** Renders an email with its pictures embedded (logo, the character's GIF, the footer characters) and sends it now. */
export async function sendEmailNow(to: string, kind: EmailKind, data: EmailData, lang: EmailLang, base = notifyConfig().publicUrl || "http://localhost:3000"): Promise<SendResult> {
  const character = renderEmail(kind, lang, data, base).character;
  const logo = await inlineAsset("mark.png", "dafter-mark");
  const mascot = await inlineAsset(`${character}.gif`, `dafter-${character}`);
  const minis = await Promise.all((["dafti", "flous", "aman"] as const).map(async (c) => [c, await inlineAsset(`${c}-mini.png`, `dafter-mini-${c}`)] as const));
  const m = renderEmail(kind, lang, data, base, {
    logo: logo ? "cid:dafter-mark" : undefined,
    mascot: mascot ? `cid:${mascot.contentId}` : undefined,
    mini: Object.fromEntries(minis.filter(([, a]) => a).map(([c, a]) => [c, `cid:${a!.contentId}`])),
  });
  const inline = [logo, mascot, ...minis.map(([, a]) => a)].filter((x): x is InlineImage => !!x);
  return sendEmailMessage(to, m.subject, m.html, m.text, inline);
}

async function deliverEmail(job: Job) {
  const v = JSON.parse(job.vars) as { kind: EmailKind; data: EmailData; base: string };
  settle(job, await sendEmailNow(job.to_phone, v.kind, v.data, job.lang as EmailLang, v.base));
}

export const emailMode = () => (emailDryRun() ? "dry-run" : emailProvider());
