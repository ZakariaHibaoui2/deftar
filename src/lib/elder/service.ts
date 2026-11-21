import "server-only";
import { maskPhone, normalizePhone } from "@/lib/auth/core";
import { read as readAuth, type User } from "@/lib/auth/store";
import { database } from "@/lib/live/database";
import { balanceOf } from "@/lib/live/model";
import { dispatch, snapshot } from "@/lib/live/server-store";
import { amountText, mail } from "@/lib/notify/hooks";
import { itemsSummary, renderCaregiverSms, renderElderCounterSms, renderElderVerifySms, type NotifyLang } from "@/lib/notify/messages";
import { notifyConfig, sendSms } from "@/lib/notify/providers";
import { canResendElderOtp, checkElderOtp, createElderOtp, ELDER_OTP_MAX_ATTEMPTS, ELDER_OTP_MAX_SENDS, ELDER_OTP_RESEND_MS, generateElderCode, type ElderOtpRecord } from "./otp";

/**
 * Close Elder accounts, server side:
 *  - sign-up: a 4-digit SMS code proves the elder's phone is active and that the elder agrees;
 *  - counter: a credit on an elder's karné stays "pending_elder_otp" (off the balance, out of the audit chain)
 *    until the shop types the 4-digit code the elder received by SMS. Right code → sealed + caregiver told;
 *    5 minutes or 3 wrong codes → "expired" / "rejected", it never counts.
 * Codes are stored only as salted SHA-256 hashes, in their own table (never in the ledger state sent to apps).
 */

const g = globalThis as unknown as { __elderInit?: boolean; __elderTimers?: Map<string, ReturnType<typeof setTimeout>> };
const timers = (g.__elderTimers ??= new Map());

function db() {
  const d = database();
  if (!g.__elderInit) {
    d.exec(`CREATE TABLE IF NOT EXISTS elder_otps (key TEXT PRIMARY KEY, store_id TEXT, entry_id TEXT, record TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS elder_otps_entry ON elder_otps(store_id, entry_id);`);
    g.__elderInit = true;
  }
  return d;
}

const getRec = (key: string) => {
  const r = db().prepare("SELECT record FROM elder_otps WHERE key=?").get(key) as { record: string } | undefined;
  return r ? (JSON.parse(r.record) as ElderOtpRecord) : undefined;
};
const putRec = (key: string, rec: ElderOtpRecord, storeId: string | null = null, entryId: string | null = null) =>
  db().prepare("INSERT INTO elder_otps (key, store_id, entry_id, record, created_at) VALUES (?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET record=excluded.record")
    .run(key, storeId, entryId, JSON.stringify(rec), Date.now());
const dropRec = (key: string) => db().prepare("DELETE FROM elder_otps WHERE key=?").run(key);

const langOf = (l: unknown): NotifyLang => (l === "fr" || l === "en" ? l : "ar");
/** Development / test machines only (DAFTER_ALLOW_SCREEN_CODES=1): a code that couldn't really be sent is shown. */
const screenCodes = () => process.env.DAFTER_ALLOW_SCREEN_CODES === "1";

export type ElderPreview = { channel: "sms"; to: string; message: string; code: string };

/** Sends one SMS (one retry when the provider says it's worth it). Delivered = really left the server. */
async function text(phone: string, message: string): Promise<{ delivered: boolean; error?: string }> {
  let r = await sendSms(phone, message, "code");
  if (!r.ok && r.retryable) r = await sendSms(phone, message, "code");
  if (!r.ok) { console.error("[elder] SMS not sent:", r.error); return { delivered: false, error: r.error }; }
  return { delivered: !r.dryRun };
}

/* ------------------------------------------------------------------ */
/* Sign-up: the elder's phone                                          */
/* ------------------------------------------------------------------ */

const signupKey = (phone: string) => `signup:${phone}`;

export async function startElderPhoneCheck(phoneInput: unknown, nameInput: unknown, lang: unknown): Promise<{ ok: true; sentTo: string; phone: string; preview?: ElderPreview } | { ok: false; error: string; status: number; retryAfter?: number }> {
  const phone = normalizePhone(phoneInput);
  if (!phone) return { ok: false, error: "Enter the elder's Moroccan mobile number (06… or 07…)", status: 400 };
  const name = cleanName(nameInput);
  if (!name) return { ok: false, error: "Enter the elder's name (2 to 40 characters)", status: 400 };
  const now = Date.now();
  const prev = getRec(signupKey(phone));
  if (prev && now < prev.expiresAt) {
    const gate = canResendElderOtp(prev, now);
    if (!gate.ok) return { ok: false, error: gate.error, status: 429, retryAfter: gate.retryAfter };
  }
  const code = generateElderCode();
  putRec(signupKey(phone), createElderOtp(code, now, prev && now < prev.expiresAt ? prev.sends + 1 : 1));
  const message = renderElderVerifySms(langOf(lang), { name, code });
  const r = await text(phone, message);
  if (r.delivered) return { ok: true, sentTo: maskPhone(phone), phone };
  if (screenCodes()) return { ok: true, sentTo: maskPhone(phone), phone, preview: { channel: "sms", to: maskPhone(phone), message, code } };
  dropRec(signupKey(phone));
  return { ok: false, error: "We couldn't send the SMS to the elder's phone. Try again in a moment.", status: 502 };
}

export function verifyElderPhone(phoneInput: unknown, code: unknown): { ok: true; phone: string } | { ok: false; error: string; status: number } {
  const phone = normalizePhone(phoneInput);
  if (!phone) return { ok: false, error: "Enter the elder's Moroccan mobile number (06… or 07…)", status: 400 };
  const key = signupKey(phone);
  const rec = getRec(key);
  const res = checkElderOtp(rec, code, Date.now());
  if (!res.ok) {
    if (res.spent) dropRec(key); else if (rec) putRec(key, rec);
    return { ok: false, error: res.spent && res.reason !== "missing" ? "This code can't be used any more. Ask for a new one." : res.error, status: 400 };
  }
  dropRec(key);
  return { ok: true, phone };
}

export const cleanName = (v: unknown) => {
  const n = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  return n.length >= 2 && n.length <= 40 ? n : "";
};

/* ------------------------------------------------------------------ */
/* Counter: a purchase on an elder's karné                             */
/* ------------------------------------------------------------------ */

const counterKey = (storeId: string, entryId: string) => `counter:${storeId}:${entryId}`;

/** The caregiver account that runs this karné (its customer id), if it is a Close Elder account. */
async function elderAccount(customerId: string): Promise<User | undefined> {
  const u = (await readAuth()).users.find((x) => x.customerId === customerId);
  return u?.accountType === "CLOSE_ELDER" && u.elderPhone ? u : undefined;
}

async function pendingEntry(storeId: string, entryId: string) {
  const { state } = await snapshot(storeId);
  const entry = state.entries.find((e) => e.id === entryId);
  return { state, entry };
}

export type CounterStatus = {
  entryId: string;
  status: "pending_elder_otp" | "signed" | "expired" | "rejected" | "missing";
  sentTo?: string;
  expiresAt?: number;
  resendAt?: number;
  attemptsLeft?: number;
  canResend?: boolean;
  amount?: number;
  elderName?: string;
  preview?: ElderPreview;
  error?: string;
};

function statusOf(entryId: string, entryStatus: string | undefined, rec: ElderOtpRecord | undefined, phone?: string): CounterStatus {
  if (!entryStatus) return { entryId, status: "missing" };
  if (entryStatus !== "pending_elder_otp") return { entryId, status: entryStatus === "signed" ? "signed" : entryStatus === "expired" ? "expired" : "rejected" };
  return {
    entryId, status: "pending_elder_otp", sentTo: phone ? maskPhone(phone) : undefined, expiresAt: rec?.expiresAt,
    resendAt: rec ? rec.sentAt + ELDER_OTP_RESEND_MS : undefined, attemptsLeft: rec ? Math.max(0, ELDER_OTP_MAX_ATTEMPTS - rec.attempts) : 0,
    canResend: !!rec && rec.sends < ELDER_OTP_MAX_SENDS,
  };
}

/** Closes a pending purchase (expired / refused): it never touches the balance. Sealed in the audit chain as decided. */
async function close(storeId: string, entryId: string, status: "expired" | "rejected") {
  dropRec(counterKey(storeId, entryId));
  clearTimer(storeId, entryId);
  await dispatch(storeId, { type: "closeElderOtp", entryId, status });
}

const clearTimer = (storeId: string, entryId: string) => {
  const k = counterKey(storeId, entryId);
  const t = timers.get(k);
  if (t) { clearTimeout(t); timers.delete(k); }
};
/** The purchase closes itself when its code runs out, even if nobody looks at the screen again. */
function armTimer(storeId: string, entryId: string, at: number) {
  clearTimer(storeId, entryId);
  const t = setTimeout(() => { timers.delete(counterKey(storeId, entryId)); void sweep(storeId, entryId).catch((e) => console.error("[elder] expiry failed", e)); }, Math.max(0, at - Date.now()) + 500);
  (t as { unref?: () => void }).unref?.();
  timers.set(counterKey(storeId, entryId), t);
}

/** Expires the purchase if its code ran out (or was never stored). */
async function sweep(storeId: string, entryId: string) {
  const { entry } = await pendingEntry(storeId, entryId);
  if (entry?.status !== "pending_elder_otp") return;
  const rec = getRec(counterKey(storeId, entryId));
  if (!rec || Date.now() >= rec.expiresAt) await close(storeId, entryId, "expired");
}

/** Sends (or re-sends) the counter code to the elder's phone. Called right after the shop rang up the purchase. */
export async function sendCounterOtp(storeId: string, entryId: string, resend = false): Promise<CounterStatus> {
  const { state, entry } = await pendingEntry(storeId, entryId);
  if (!entry || entry.status !== "pending_elder_otp") return statusOf(entryId, entry?.status, undefined);
  const elder = await elderAccount(entry.customerId);
  if (!elder) { await close(storeId, entryId, "rejected"); return { entryId, status: "rejected", error: "This karné has no elder phone to send the code to" }; }
  const key = counterKey(storeId, entryId);
  const now = Date.now();
  const prev = getRec(key);
  if (prev && !resend) return statusOf(entryId, entry.status, prev, elder.elderPhone); // already sent (a retried request)
  if (resend) {
    const gate = canResendElderOtp(prev, now);
    if (!gate.ok) {
      if (!prev || now >= prev.expiresAt) { await close(storeId, entryId, "expired"); return { entryId, status: "expired", error: gate.error }; }
      return { ...statusOf(entryId, entry.status, prev, elder.elderPhone), error: gate.error };
    }
  }
  const code = generateElderCode();
  // a new code replaces the old one: a fresh 5 minutes and 3 tries
  const rec = createElderOtp(code, now, (prev?.sends ?? 0) + 1);
  putRec(key, rec, storeId, entryId);
  armTimer(storeId, entryId, rec.expiresAt);
  const lines = entry.lines?.length ? entry.lines : [{ name: entry.items || "Purchase", qty: 1 }];
  const message = renderElderCounterSms(langOf(elder.lang), { shop: state.merchant.name || "Deftar", items: itemsSummary(lines), amount: amountText(entry.amount), code });
  const r = await text(elder.elderPhone!, message);
  const out = statusOf(entryId, entry.status, rec, elder.elderPhone);
  if (r.delivered) return out;
  if (screenCodes()) return { ...out, preview: { channel: "sms", to: maskPhone(elder.elderPhone!), message, code } };
  // the code never left: let the shop try again right away
  putRec(key, { ...rec, sentAt: now - ELDER_OTP_RESEND_MS }, storeId, entryId);
  return { ...out, resendAt: now, error: "We couldn't send the SMS to the elder's phone. Try again in a moment." };
}

export async function counterStatus(storeId: string, entryId: string): Promise<CounterStatus> {
  await sweep(storeId, entryId);
  const { entry } = await pendingEntry(storeId, entryId);
  const elder = entry ? await elderAccount(entry.customerId) : undefined;
  return { ...statusOf(entryId, entry?.status, getRec(counterKey(storeId, entryId)), elder?.elderPhone), amount: entry?.amount, elderName: elder?.elderName };
}

/** The shop types the code the elder reads aloud. */
export async function verifyCounterOtp(storeId: string, entryId: string, code: unknown): Promise<CounterStatus & { ok: boolean }> {
  const { entry } = await pendingEntry(storeId, entryId);
  if (!entry || entry.status !== "pending_elder_otp") return { ok: entry?.status === "signed", ...statusOf(entryId, entry?.status, undefined) };
  const key = counterKey(storeId, entryId);
  const rec = getRec(key);
  const res = checkElderOtp(rec, code, Date.now());
  if (!res.ok) {
    if (res.spent) {
      await close(storeId, entryId, res.reason === "attempts" ? "rejected" : "expired");
      return { ok: false, entryId, status: res.reason === "attempts" ? "rejected" : "expired", error: res.error };
    }
    if (rec) putRec(key, rec, storeId, entryId);
    const elder = await elderAccount(entry.customerId);
    return { ok: false, ...statusOf(entryId, entry.status, rec, elder?.elderPhone), error: res.error };
  }
  dropRec(key);
  clearTimer(storeId, entryId);
  const done = await dispatch(storeId, { type: "confirmElderOtp", entryId });
  if (!done.ok) return { ok: false, entryId, status: "rejected", error: done.error };
  void notifyCaregiver(storeId, entryId).catch((e) => console.error("[elder] caregiver not notified", e));
  return { ok: true, entryId, status: "signed" };
}

export async function cancelCounterOtp(storeId: string, entryId: string): Promise<CounterStatus> {
  const { entry } = await pendingEntry(storeId, entryId);
  if (entry?.status === "pending_elder_otp") await close(storeId, entryId, "rejected");
  return statusOf(entryId, (await pendingEntry(storeId, entryId)).entry?.status, undefined);
}

/**
 * The elder confirmed: the caregiver gets the itemised receipt, the new balance and a link to the receipt in the
 * app (PDF download there). Email when the account has one, else an SMS. The live karné updates by itself in the app.
 */
async function notifyCaregiver(storeId: string, entryId: string) {
  const { state, entry } = await pendingEntry(storeId, entryId);
  if (!entry) return;
  const u = await elderAccount(entry.customerId);
  if (!u) return;
  const shop = state.merchant.name;
  const balance = Math.max(0, balanceOf(state, entry.customerId));
  const link = `/c?receipt=${encodeURIComponent(entry.id)}`;
  if (u.email && u.emailVerified) {
    mail({ uid: u.id }, "elder_purchase", { shop, name: u.elderName, amount: entry.amount, balance, lines: entry.lines, ref: entry.id, at: entry.signedAt, link }, `elder_purchase:${entry.id}`);
    return;
  }
  if (u.phone && u.phoneVerified) {
    const base = notifyConfig().publicUrl;
    await text(u.phone, renderCaregiverSms(langOf(u.lang), { name: u.elderName ?? "", amount: amountText(entry.amount), shop, balance: amountText(balance), link: base ? `${base}/c` : "" }));
  }
}
