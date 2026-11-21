import "server-only";
import { maskPhone, normalizePhone, signToken, verifyToken } from "@/lib/auth/core";
import { secret } from "@/lib/auth/session";
import { counterOf, mutate as mutateAuth, read as readAuth, verificationOf, type User } from "@/lib/auth/store";
import { renderVisualReceipt, type ReceiptCardLine } from "@/lib/counter/visual-receipt";
import { balanceText, COPY_MESSAGE, lastReceiptText, menu, NOT_LINKED, parseCommand, pendingText, type ShopBalance, type WaitingItem } from "@/lib/counter/wa-bot";
import { LANG_CONFIRM, LANG_PROMPT, PIN_HERE, type WaLang } from "@/lib/counter/wa-lang";
import { pinBody, sendVisualPin, sendWaText, waConfig } from "@/lib/counter/whatsapp-cloud";
import { translate } from "@/lib/i18n/translate";
import { localItemName } from "@/lib/items/local-name";
import { readItemImage } from "@/lib/items/storage";
import { database } from "@/lib/live/database";
import { balanceOf, type ConfirmedBy, type Entry, type LiveState } from "@/lib/live/model";
import { dispatch, snapshot, storesOfCustomer, syncCounter } from "@/lib/live/server-store";
import { amountText, mail } from "@/lib/notify/hooks";
import { itemsSummary, renderCaregiverSms, renderElderCounterSms, renderElderVerifySms, type NotifyLang } from "@/lib/notify/messages";
import { notifyConfig, sendSms } from "@/lib/notify/providers";
import { canResendElderOtp, checkElderOtp, createElderOtp, ELDER_OTP_MAX_ATTEMPTS, ELDER_OTP_MAX_SENDS, ELDER_OTP_RESEND_MS, ELDER_OTP_TTL_MS, generateElderCode, type ElderOtpRecord } from "./otp";

/**
 * Counter codes, server side (Close Elder accounts and counter-confirmed customers):
 *  - Close Elder sign-up: a 4-digit code (SMS, or WhatsApp photo + PIN) proves the elder's phone is active and that
 *    the elder agrees;
 *  - counter: a credit on a counter-confirmed karné stays "pending_elder_otp" (off the balance, out of the audit chain)
 *    until the shop types the 4-digit code the person received, by SMS or as a WhatsApp visual receipt (photos of the
 *    items + "Deftar PIN: 1234"). Right code → sealed + caregiver told; 5 minutes or 3 wrong codes → "expired" /
 *    "rejected", it never counts. WhatsApp unavailable → the same code goes by SMS.
 *  - account settings: a WhatsApp number is checked with a 4-digit test PIN before it is used.
 * Codes are stored only as salted SHA-256 hashes, in their own table (never in the ledger state sent to apps).
 */

const g = globalThis as unknown as { __elderInit?: boolean; __elderTimers?: Map<string, ReturnType<typeof setTimeout>>; __waPreviews?: Map<string, { png: Buffer; exp: number }>; __waVerifyCard?: Promise<Buffer> };
const timers = (g.__elderTimers ??= new Map());

function db() {
  const d = database();
  if (!g.__elderInit) {
    d.exec(`CREATE TABLE IF NOT EXISTS elder_otps (key TEXT PRIMARY KEY, store_id TEXT, entry_id TEXT, record TEXT NOT NULL, created_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS elder_otps_entry ON elder_otps(store_id, entry_id);
      CREATE TABLE IF NOT EXISTS wa_prefs (phone TEXT PRIMARY KEY, lang TEXT, prompted_at INTEGER, updated_at INTEGER NOT NULL);`);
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

/* ------------------------------------------------------------------ */
/* WhatsApp language: asked on the first message, kept per number      */
/* ------------------------------------------------------------------ */

const waId = (phone: string) => "+" + phone.replace(/\D/g, "");
type WaPref = { lang: WaLang | null; promptedAt: number | null };
function waPref(phone: string): WaPref | undefined {
  const r = db().prepare("SELECT lang, prompted_at FROM wa_prefs WHERE phone=?").get(waId(phone)) as { lang: string | null; prompted_at: number | null } | undefined;
  if (!r) return undefined;
  return { lang: r.lang === "ar" || r.lang === "fr" || r.lang === "en" ? r.lang : null, promptedAt: r.prompted_at };
}
function saveWaPref(phone: string, patch: { lang?: WaLang; promptedAt?: number }) {
  const now = Date.now();
  db().prepare(`INSERT INTO wa_prefs (phone, lang, prompted_at, updated_at) VALUES (?,?,?,?)
    ON CONFLICT(phone) DO UPDATE SET lang=COALESCE(excluded.lang, wa_prefs.lang), prompted_at=COALESCE(excluded.prompted_at, wa_prefs.prompted_at), updated_at=excluded.updated_at`)
    .run(waId(phone), patch.lang ?? null, patch.promptedAt ?? null, now);
}
/** The language this WhatsApp number chose, if it answered the question. */
export const waLangOf = (phone: string | undefined): WaLang | null => (phone ? waPref(phone)?.lang ?? null : null);

const PROMPT_AGAIN_MS = 24 * 60 * 60 * 1000;
/**
 * After a WhatsApp message really left: the number is now one Deftar wrote to (the bot may answer it), and if it
 * hasn't picked a language yet, the question follows the photo (again a day later at most, if it was ignored).
 */
async function afterWaSend(phone: string) {
  const p = waPref(phone);
  if (p?.lang) return;
  const now = Date.now();
  if (p?.promptedAt && now - p.promptedAt < PROMPT_AGAIN_MS) return;
  saveWaPref(phone, { promptedAt: now });
  const r = await sendWaText(waId(phone), LANG_PROMPT);
  if (!r.ok) console.error("[wa] language question not sent:", r.error);
}

/**
 * The Deftar account behind a WhatsApp number: the number must be verified on it (the account's phone, its WhatsApp
 * receipts number, or a Close Elder's phone). WhatsApp itself vouches for who sends from a number.
 */
async function accountByPhone(phone: string): Promise<{ user: User; name: string } | undefined> {
  const id = waId(phone);
  const users = (await readAuth()).users.filter((u) => u.customerId);
  const by = (f: (u: User) => boolean) => users.find(f);
  const u =
    by((u) => !!u.whatsappPhone && !!u.whatsappVerifiedAt && waId(u.whatsappPhone) === id) ??
    by((u) => u.accountType === "CLOSE_ELDER" && !!u.elderPhone && waId(u.elderPhone) === id) ??
    by((u) => !!u.phone && u.phoneVerified && waId(u.phone) === id);
  if (!u) return undefined;
  const elder = u.accountType === "CLOSE_ELDER" && !!u.elderPhone && waId(u.elderPhone) === id;
  return { user: u, name: ((elder ? u.elderName : u.name) ?? u.name ?? "").split(" ")[0] };
}

/** What the person owes, their last purchase and what's waiting on them, in every shop that opened them a karné. */
export async function accountSnapshot(customerId: string) {
  const shops: ShopBalance[] = [];
  const waiting: WaitingItem[] = [];
  let last: { state: LiveState; entry: Entry } | null = null;
  for (const st of await storesOfCustomer(customerId)) {
    // a code that ran out while nothing was watching (a restart) is closed first: never report a dead code as waiting
    const before = await snapshot(st.id);
    for (const e of before.state.entries) if (e.customerId === customerId && e.status === "pending_elder_otp") await sweep(st.id, e.id);
    const { state } = await snapshot(st.id);
    const mine = state.entries.filter((e) => e.customerId === customerId);
    const shop = state.merchant.name || "Deftar";
    const w: WaitingItem[] = [
      ...mine.filter((e) => e.kind === "credit" && e.status === "pending_elder_otp").map((e) => ({ kind: "code" as const, shop, amount: e.amount, at: e.createdAt })),
      ...mine.filter((e) => e.kind === "credit" && e.status === "pending").map((e) => ({ kind: "signature" as const, shop, amount: e.amount, at: e.createdAt })),
      ...mine.filter((e) => e.kind === "payment" && e.confirm === "waiting" && e.status !== "rejected").map((e) => ({ kind: "cash" as const, shop, amount: e.amount, at: e.createdAt })),
    ];
    waiting.push(...w);
    shops.push({ shop, balance: balanceOf(state, customerId), limit: st.limit, waiting: w.length });
    for (const e of mine) if (e.kind === "credit" && (!last || e.createdAt > last.entry.createdAt)) last = { state, entry: e };
  }
  return { shops, waiting, last };
}

const NUDGE_MS = 10 * 60 * 1000;
export type WaInboundReply = { reply: string | null; lang?: WaLang; image?: Buffer };

/**
 * One message someone sent to the Deftar WhatsApp number (from the gateway). Strangers never get an answer; a number
 * Deftar wrote to can pick its language; a number verified on an account can also ask for its credit, last receipt
 * and what's waiting. A message that isn't a command gets the menu, at most once every 10 minutes.
 */
export async function handleWaInbound(from: unknown, body: unknown): Promise<WaInboundReply> {
  const digits = typeof from === "string" ? from.replace(/\D/g, "") : "";
  if (digits.length < 8 || digits.length > 15) return { reply: null };
  const p = waPref(digits);
  const acct = await accountByPhone(digits);
  if (!p && !acct) return { reply: null };
  const lang: WaLang = p?.lang ?? (acct ? langOf(acct.user.lang) : "ar");
  const cmd = parseCommand(body);
  if (cmd?.type === "lang") {
    saveWaPref(digits, { lang: cmd.lang });
    return { reply: LANG_CONFIRM[cmd.lang] + (acct ? `\n\n${menu(cmd.lang, acct.name)}` : ""), lang: cmd.lang };
  }
  if (cmd?.type === "pin") return { reply: PIN_HERE[lang] + (p?.lang || acct ? "" : `\n\n${PIN_HERE.fr}\n\n${PIN_HERE.en}`) };
  if (cmd && cmd.type !== "menu") {
    // no account: in their language, or all three while they haven't chosen one
    if (!acct?.user.customerId) return { reply: p?.lang ? NOT_LINKED[p.lang] : [NOT_LINKED.ar, NOT_LINKED.fr, NOT_LINKED.en].join("\n\n") };
    const snap = await accountSnapshot(acct.user.customerId);
    if (cmd.type === "balance") return { reply: balanceText(lang, snap.shops, acct.name) };
    if (cmd.type === "pending") return { reply: pendingText(lang, snap.waiting) };
    const l = snap.last;
    if (!l) return { reply: lastReceiptText(lang, null) };
    const caption = lastReceiptText(lang, { shop: l.state.merchant.name || "Deftar", amount: l.entry.amount, at: l.entry.createdAt, status: l.entry.status, items: (l.entry.lines ?? []).reduce((a, x) => a + x.qty, 0) || 1 });
    try {
      return { reply: caption, image: await receiptCard(l.state, l.entry, lang, COPY_MESSAGE) };
    } catch (e) {
      console.error("[wa] receipt copy failed", e);
      return { reply: caption };
    }
  }
  if (cmd?.type !== "menu" && p?.promptedAt && Date.now() - p.promptedAt < NUDGE_MS) return { reply: null };
  if (cmd?.type !== "menu") saveWaPref(digits, { promptedAt: Date.now() });
  if (acct) return { reply: menu(lang, acct.name) };
  return { reply: p?.lang ? LANG_CONFIRM[p.lang].split("\n").pop()! : LANG_PROMPT };
}

/** Development / test machines only (DAFTER_ALLOW_SCREEN_CODES=1): a code that couldn't really be sent is shown. */
const screenCodes = () => process.env.DAFTER_ALLOW_SCREEN_CODES === "1";

export type Channel = "sms" | "whatsapp";
/**
 * A code that didn't really leave the server, shown on screen: SMS on a test machine (DAFTER_ALLOW_SCREEN_CODES=1),
 * WhatsApp only in mock mode (WHATSAPP_MODE=mock), where `imageUrl` is the exact receipt photo the person would get.
 */
export type CounterPreview = { channel: Channel; to: string; message: string; code: string; imageUrl?: string };
export type ElderPreview = CounterPreview;

/** Sends one SMS (one retry when the provider says it's worth it). Delivered = really left the server. */
async function text(phone: string, message: string): Promise<{ delivered: boolean; error?: string }> {
  let r = await sendSms(phone, message, "code");
  if (!r.ok && r.retryable) r = await sendSms(phone, message, "code");
  if (!r.ok) { console.error("[elder] SMS not sent:", r.error); return { delivered: false, error: r.error }; }
  return { delivered: !r.dryRun };
}

/* ------------------------------------------------------------------ */
/* WhatsApp mock previews (demo / test viewer)                         */
/* ------------------------------------------------------------------ */

const previews = (g.__waPreviews ??= new Map());
const PREVIEW_TTL_MS = ELDER_OTP_TTL_MS + 60_000;

/** Keeps the mock-mode PNG for a while and returns a signed, expiring URL to it. */
async function previewUrl(key: string, png: Buffer) {
  const now = Date.now();
  for (const [k, v] of previews) if (v.exp < now) previews.delete(k);
  previews.set(key, { png, exp: now + PREVIEW_TTL_MS });
  const t = signToken({ purpose: "wa_preview", k: key, exp: now + PREVIEW_TTL_MS }, await secret());
  return `/api/counter/preview?k=${encodeURIComponent(key)}&t=${encodeURIComponent(t)}`;
}

/** The PNG behind a signed preview URL (null when the link is wrong or expired). */
export async function previewImage(key: string, token: string): Promise<Buffer | null> {
  const t = verifyToken<{ purpose: string; k: string; exp: number }>(token, await secret(), Date.now());
  if (!t || t.purpose !== "wa_preview" || t.k !== key) return null;
  const p = previews.get(key);
  return p && p.exp > Date.now() ? p.png : null;
}

/* ------------------------------------------------------------------ */
/* Delivery: SMS or WhatsApp visual receipt (with SMS fallback)        */
/* ------------------------------------------------------------------ */

type Delivery = { ok: boolean; channel: Channel; delivered: boolean; preview?: CounterPreview; fellBack?: boolean; error?: string; notOnWhatsApp?: boolean };

async function deliver(o: { channel: Channel; code: string; smsPhone?: string; waPhone?: string; smsText: string; png: () => Promise<Buffer>; previewKey: string; lang?: WaLang }): Promise<Delivery> {
  const bySms = async (fellBack = false): Promise<Delivery> => {
    if (!o.smsPhone) return { ok: false, channel: "sms", delivered: false, error: "There's no phone number to text the code to." };
    const r = await text(o.smsPhone, o.smsText);
    if (r.delivered) return { ok: true, channel: "sms", delivered: true, fellBack };
    if (screenCodes()) return { ok: true, channel: "sms", delivered: false, fellBack, preview: { channel: "sms", to: maskPhone(o.smsPhone), message: o.smsText, code: o.code } };
    return { ok: false, channel: "sms", delivered: false, fellBack, error: "We couldn't send the SMS. Try again in a moment." };
  };
  if (o.channel === "sms" || !o.waPhone) return bySms(o.channel === "whatsapp");
  const cfg = waConfig();
  if (cfg.mode === "off") return bySms(true);
  let png: Buffer;
  try { png = await o.png(); } catch (e) { console.error("[counter] receipt image failed", e); return bySms(true); }
  const r = await sendVisualPin(o.waPhone, png, o.code, cfg, o.lang ?? waLangOf(o.waPhone) ?? undefined);
  if (r.ok && (r.mode === "live" || r.mode === "gateway")) {
    if (r.mode === "gateway") void afterWaSend(o.waPhone).catch((e) => console.error("[wa] language question failed", e));
    return { ok: true, channel: "whatsapp", delivered: true };
  }
  if (r.ok && r.mode === "mock") return { ok: true, channel: "whatsapp", delivered: false, preview: { channel: "whatsapp", to: maskPhone(o.waPhone), message: pinBody(o.code), code: o.code, imageUrl: await previewUrl(o.previewKey, png) } };
  console.error("[counter] WhatsApp not sent:", !r.ok ? r.error : "");
  if (o.smsPhone) return bySms(true);
  return { ok: false, channel: "whatsapp", delivered: false, notOnWhatsApp: !r.ok && r.notOnWhatsApp, error: !r.ok && r.notOnWhatsApp ? "This number can't get WhatsApp messages." : "We couldn't send the WhatsApp message. Try again in a moment." };
}

/** The WhatsApp test card is the same for everyone: drawn once. */
const verifyCard = () => (g.__waVerifyCard ??= renderVisualReceipt({ kind: "verify", shop: "Deftar" }).catch((e) => { g.__waVerifyCard = undefined; throw e; }));

/* ------------------------------------------------------------------ */
/* Sign-up: the elder's phone                                          */
/* ------------------------------------------------------------------ */

const signupKey = (phone: string) => `signup:${phone}`;

export async function startElderPhoneCheck(phoneInput: unknown, nameInput: unknown, lang: unknown, channelInput?: unknown): Promise<{ ok: true; sentTo: string; phone: string; channel: Channel; preview?: CounterPreview } | { ok: false; error: string; status: number; retryAfter?: number }> {
  const phone = normalizePhone(phoneInput);
  if (!phone) return { ok: false, error: "Enter the elder's Moroccan mobile number (06… or 07…)", status: 400 };
  const name = cleanName(nameInput);
  if (!name) return { ok: false, error: "Enter the elder's name (2 to 40 characters)", status: 400 };
  const channel: Channel = channelInput === "whatsapp" ? "whatsapp" : "sms";
  if (channel === "whatsapp" && waConfig().mode === "off") return { ok: false, error: "WhatsApp isn't available yet. Choose the SMS code for now.", status: 503 };
  const now = Date.now();
  const prev = getRec(signupKey(phone));
  if (prev && now < prev.expiresAt) {
    const gate = canResendElderOtp(prev, now);
    if (!gate.ok) return { ok: false, error: gate.error, status: 429, retryAfter: gate.retryAfter };
  }
  const code = generateElderCode();
  putRec(signupKey(phone), createElderOtp(code, now, prev && now < prev.expiresAt ? prev.sends + 1 : 1, channel));
  if (channel === "whatsapp") {
    // the WhatsApp test: a check-mark card + "Deftar PIN: 1234" (no SMS: this proves the WhatsApp number works)
    const d = await deliver({ channel: "whatsapp", code, waPhone: phone, smsText: "", png: verifyCard, previewKey: `signup:${phone}` });
    if (d.ok && d.channel === "whatsapp") return { ok: true, sentTo: maskPhone(phone), phone, channel, ...(d.preview ? { preview: d.preview } : {}) };
    dropRec(signupKey(phone));
    return { ok: false, error: d.notOnWhatsApp ? "This number can't get WhatsApp messages. Choose the SMS code." : "We couldn't send the WhatsApp message. Try again, or choose the SMS code.", status: 502 };
  }
  const message = renderElderVerifySms(langOf(lang), { name, code });
  const r = await text(phone, message);
  if (r.delivered) return { ok: true, sentTo: maskPhone(phone), phone, channel };
  if (screenCodes()) return { ok: true, sentTo: maskPhone(phone), phone, channel, preview: { channel: "sms", to: maskPhone(phone), message, code } };
  dropRec(signupKey(phone));
  return { ok: false, error: "We couldn't send the SMS to the elder's phone. Try again in a moment.", status: 502 };
}

export function verifyElderPhone(phoneInput: unknown, code: unknown): { ok: true; phone: string; channel: Channel } | { ok: false; error: string; status: number } {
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
  return { ok: true, phone, channel: rec?.channel === "whatsapp" ? "whatsapp" : "sms" };
}

export const cleanName = (v: unknown) => {
  const n = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  return n.length >= 2 && n.length <= 40 ? n : "";
};

/* ------------------------------------------------------------------ */
/* Account settings: how purchases are confirmed at the counter        */
/* ------------------------------------------------------------------ */

const waKey = (uid: string) => `wa:${uid}`;
type Fail = { ok: false; error: string; status: number; retryAfter?: number };

/** Sends a 4-digit test PIN by WhatsApp (a check-mark card) to the number that will get the visual receipts. */
export async function startWhatsappCheck(uid: string, phoneInput: unknown, lang: unknown): Promise<{ ok: true; sentTo: string; preview?: CounterPreview } | Fail> {
  void lang;
  const u = (await readAuth()).users.find((x) => x.id === uid);
  if (!u?.customerId) return { ok: false, error: "Only a customer account can do this", status: 403 };
  // a Close Elder karné: the receipts go to the elder's own phone
  const phone = u.accountType === "CLOSE_ELDER" ? u.elderPhone : normalizePhone(phoneInput) ?? (u.phoneVerified ? u.phone : undefined);
  if (!phone) return { ok: false, error: "Enter a Moroccan mobile number (06… or 07…) that has WhatsApp", status: 400 };
  if (waConfig().mode === "off") return { ok: false, error: "WhatsApp isn't available yet. Choose the SMS code for now.", status: 503 };
  const now = Date.now();
  const prev = getRec(waKey(uid));
  if (prev && now < prev.expiresAt && prev.to === phone) {
    const gate = canResendElderOtp(prev, now);
    if (!gate.ok) return { ok: false, error: gate.error, status: 429, retryAfter: gate.retryAfter };
  }
  const code = generateElderCode();
  putRec(waKey(uid), { ...createElderOtp(code, now, prev && now < prev.expiresAt && prev.to === phone ? prev.sends + 1 : 1, "whatsapp"), to: phone });
  const d = await deliver({ channel: "whatsapp", code, waPhone: phone, smsText: "", png: verifyCard, previewKey: waKey(uid) });
  if (d.ok && d.channel === "whatsapp") return { ok: true, sentTo: maskPhone(phone), ...(d.preview ? { preview: d.preview } : {}) };
  dropRec(waKey(uid));
  return { ok: false, error: d.notOnWhatsApp ? "This number can't get WhatsApp messages." : "We couldn't send the WhatsApp message. Try again in a moment.", status: 502 };
}

/** The test PIN was right: purchases are now confirmed with the WhatsApp visual receipt, in every shop. */
export async function verifyWhatsappCheck(uid: string, code: unknown): Promise<{ ok: true; user: User } | Fail> {
  const key = waKey(uid);
  const rec = getRec(key);
  const res = checkElderOtp(rec, code, Date.now());
  if (!res.ok) {
    if (res.spent) dropRec(key); else if (rec) putRec(key, rec);
    return { ok: false, error: res.spent && res.reason !== "missing" ? "This code can't be used any more. Ask for a new one." : res.error, status: 400 };
  }
  dropRec(key);
  const user = await mutateAuth((d, now) => {
    const u = d.users.find((x) => x.id === uid);
    if (!u || !rec?.to) return null;
    u.verificationChannel = "WHATSAPP_VISUAL_PIN";
    u.whatsappPhone = rec.to;
    u.whatsappVerifiedAt = now;
    return { ...u };
  });
  if (!user) return { ok: false, error: "Account not found", status: 404 };
  if (user.customerId) await syncCounter(user.customerId, counterOf(user) ?? null);
  return { ok: true, user };
}

/** In the app (personal accounts) or an SMS code: no number check needed (the account's phone is already verified). */
export async function setVerificationChannel(uid: string, channel: unknown): Promise<{ ok: true; user: User } | Fail> {
  if (channel !== "IN_APP_PIN" && channel !== "SMS_OTP") return { ok: false, error: "Choose how purchases are confirmed", status: 400 };
  const r = await mutateAuth((d) => {
    const u = d.users.find((x) => x.id === uid);
    if (!u?.customerId) return { error: "Only a customer account can do this" };
    const elder = u.accountType === "CLOSE_ELDER";
    if (elder && channel === "IN_APP_PIN") return { error: "An elder's purchases are confirmed with a code on the elder's phone" };
    if (!elder && channel === "SMS_OTP" && !(u.phone && u.phoneVerified)) return { error: "Add and verify a phone number first" };
    if (channel === (elder ? "SMS_OTP" : "IN_APP_PIN")) delete u.verificationChannel; else u.verificationChannel = channel;
    return { user: { ...u } };
  });
  if ("error" in r) return { ok: false, error: r.error ?? "Error", status: 422 };
  if (r.user.customerId) await syncCounter(r.user.customerId, counterOf(r.user) ?? null);
  return { ok: true, user: r.user };
}

/* ------------------------------------------------------------------ */
/* Counter: a purchase on a counter-confirmed karné                    */
/* ------------------------------------------------------------------ */

const counterKey = (storeId: string, entryId: string) => `counter:${storeId}:${entryId}`;

type CounterAccount = { user: User; elder: boolean; name: string; smsPhone?: string; waPhone?: string; channel: Channel };

/** The account behind a counter-confirmed karné (Close Elder, or a customer who chose SMS / WhatsApp codes). */
async function counterAccount(customerId: string): Promise<CounterAccount | undefined> {
  const u = (await readAuth()).users.find((x) => x.customerId === customerId);
  if (!u) return undefined;
  const elder = u.accountType === "CLOSE_ELDER" && !!u.elderPhone;
  const v = verificationOf(u);
  if (!elder && v === "IN_APP_PIN") return undefined;
  const smsPhone = elder ? u.elderPhone : u.phone && u.phoneVerified ? u.phone : undefined;
  const waPhone = u.whatsappPhone && u.whatsappVerifiedAt ? u.whatsappPhone : undefined;
  if (!smsPhone && !waPhone) return undefined;
  return { user: u, elder, name: (elder ? u.elderName : u.name) ?? u.name, smsPhone, waPhone, channel: v === "WHATSAPP_VISUAL_PIN" && waPhone ? "whatsapp" : "sms" };
}

async function pendingEntry(storeId: string, entryId: string) {
  const { state } = await snapshot(storeId);
  const entry = state.entries.find((e) => e.id === entryId);
  return { state, entry };
}

export type CounterStatus = {
  entryId: string;
  status: "pending_elder_otp" | "signed" | "expired" | "rejected" | "missing";
  /** how the current code was sent */
  channel?: Channel;
  sentTo?: string;
  expiresAt?: number;
  resendAt?: number;
  attemptsLeft?: number;
  canResend?: boolean;
  /** a WhatsApp code can be re-sent by SMS instead */
  canUseSms?: boolean;
  /** WhatsApp wasn't possible, so the code went by SMS */
  fellBack?: boolean;
  amount?: number;
  elderName?: string;
  preview?: CounterPreview;
  error?: string;
};

function statusOf(entryId: string, entryStatus: string | undefined, rec: ElderOtpRecord | undefined, acct?: CounterAccount): CounterStatus {
  if (!entryStatus) return { entryId, status: "missing" };
  if (entryStatus !== "pending_elder_otp") return { entryId, status: entryStatus === "signed" ? "signed" : entryStatus === "expired" ? "expired" : "rejected" };
  const channel: Channel = rec?.channel === "whatsapp" ? "whatsapp" : "sms";
  const phone = channel === "whatsapp" ? acct?.waPhone : acct?.smsPhone;
  return {
    entryId, status: "pending_elder_otp", channel, sentTo: phone ? maskPhone(phone) : undefined, expiresAt: rec?.expiresAt,
    resendAt: rec ? rec.sentAt + ELDER_OTP_RESEND_MS : undefined, attemptsLeft: rec ? Math.max(0, ELDER_OTP_MAX_ATTEMPTS - rec.attempts) : 0,
    canResend: !!rec && rec.sends < ELDER_OTP_MAX_SENDS,
    canUseSms: !!rec && channel === "whatsapp" && !!acct?.smsPhone && rec.sends < ELDER_OTP_MAX_SENDS,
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

/**
 * The visual receipt of one purchase: its lines, with the shop's own item photos when it has them, each named in
 * `lang` (catalog names and plain product words are translated; anything more specific is printed as the shop typed it).
 */
async function receiptCard(state: LiveState, entry: Entry, lang: WaLang, message?: { ar: string; fr: string; en: string }) {
  const lines = entry.lines?.length ? entry.lines : [{ name: entry.items || "Purchase", qty: 1, price: entry.amount }];
  const out: ReceiptCardLine[] = [];
  for (const l of lines) {
    const own = (state.items ?? []).find((i) => i.name === l.name)?.image?.match(/^\/api\/items\/([\w-]+)\/image/)?.[1];
    const photo = own ? await readItemImage(own) : null;
    out.push({ name: l.name, label: localItemName(lang, l.name, translate), qty: l.qty, price: l.price, ...(photo ? { photo } : {}) });
  }
  return renderVisualReceipt({ shop: state.merchant.name || "Deftar", lines: out, total: entry.amount, lang, ...(message ? { message } : {}) });
}

/**
 * Sends (or re-sends) the counter code for a purchase, right after the shop rang it up. `via` switches the channel
 * (the shop's "Send by SMS instead"); otherwise the purchase keeps the channel it started with.
 */
export async function sendCounterOtp(storeId: string, entryId: string, resend = false, via?: Channel): Promise<CounterStatus> {
  const { state, entry } = await pendingEntry(storeId, entryId);
  if (!entry || entry.status !== "pending_elder_otp") return statusOf(entryId, entry?.status, undefined);
  const acct = await counterAccount(entry.customerId);
  if (!acct) { await close(storeId, entryId, "rejected"); return { entryId, status: "rejected", error: "This karné has no phone to send the code to" }; }
  const key = counterKey(storeId, entryId);
  const now = Date.now();
  const prev = getRec(key);
  if (prev && !resend && !via) return statusOf(entryId, entry.status, prev, acct); // already sent (a retried request)
  if (resend || via) {
    const gate = canResendElderOtp(prev, now);
    // switching to SMS doesn't wait the 60 s (the WhatsApp message may never come); it still counts as a send
    const waitOnly = !gate.ok && gate.retryAfter !== undefined;
    if (!gate.ok && !(via === "sms" && prev?.channel === "whatsapp" && waitOnly)) {
      if (!prev || now >= prev.expiresAt) { await close(storeId, entryId, "expired"); return { entryId, status: "expired", error: gate.error }; }
      return { ...statusOf(entryId, entry.status, prev, acct), error: gate.error };
    }
  }
  const channel: Channel = via ?? prev?.channel ?? entry.counterChannel ?? acct.channel;
  const code = generateElderCode();
  // a new code replaces the old one: a fresh 5 minutes and 3 tries
  const rec = createElderOtp(code, now, (prev?.sends ?? 0) + 1, channel);
  putRec(key, rec, storeId, entryId);
  armTimer(storeId, entryId, rec.expiresAt);
  const lines = entry.lines?.length ? entry.lines : [{ name: entry.items || "Purchase", qty: 1 }];
  const smsText = renderElderCounterSms(langOf(acct.user.lang), { shop: state.merchant.name || "Deftar", items: itemsSummary(lines), amount: amountText(entry.amount), code });
  // the language the number chose on WhatsApp; until it answers, the account's own
  const waLang: WaLang = waLangOf(acct.waPhone) ?? langOf(acct.user.lang);
  const d = await deliver({ channel, code, smsPhone: acct.smsPhone, waPhone: acct.waPhone, smsText, png: () => receiptCard(state, entry, waLang), previewKey: key, lang: waLang });
  if (d.channel !== channel) { rec.channel = d.channel; putRec(key, rec, storeId, entryId); }
  const out = { ...statusOf(entryId, entry.status, rec, acct), ...(d.fellBack && channel === "whatsapp" ? { fellBack: true } : {}) };
  if (d.ok && acct.elder && d.channel === "whatsapp" && !resend && !via) notifyCaregiverPending(state, entry, acct.user);
  if (d.delivered) return out;
  if (d.preview) return { ...out, preview: d.preview };
  // the code never left: let the shop try again right away
  putRec(key, { ...rec, sentAt: now - ELDER_OTP_RESEND_MS }, storeId, entryId);
  return { ...out, resendAt: now, error: d.error ?? "We couldn't send the code. Try again in a moment." };
}

export async function counterStatus(storeId: string, entryId: string): Promise<CounterStatus> {
  await sweep(storeId, entryId);
  const { entry } = await pendingEntry(storeId, entryId);
  const acct = entry ? await counterAccount(entry.customerId) : undefined;
  return { ...statusOf(entryId, entry?.status, getRec(counterKey(storeId, entryId)), acct), amount: entry?.amount, elderName: acct?.name };
}

/** The shop types the code the person reads aloud. */
export async function verifyCounterOtp(storeId: string, entryId: string, code: unknown): Promise<CounterStatus & { ok: boolean }> {
  const { entry } = await pendingEntry(storeId, entryId);
  if (!entry || entry.status !== "pending_elder_otp") return { ok: entry?.status === "signed", ...statusOf(entryId, entry?.status, undefined) };
  const key = counterKey(storeId, entryId);
  const rec = getRec(key);
  const res = checkElderOtp(rec, code, Date.now());
  const acct = await counterAccount(entry.customerId);
  if (!res.ok) {
    if (res.spent) {
      await close(storeId, entryId, res.reason === "attempts" ? "rejected" : "expired");
      return { ok: false, entryId, status: res.reason === "attempts" ? "rejected" : "expired", error: res.error };
    }
    if (rec) putRec(key, rec, storeId, entryId);
    return { ok: false, ...statusOf(entryId, entry.status, rec, acct), error: res.error };
  }
  dropRec(key);
  clearTimer(storeId, entryId);
  const by: ConfirmedBy = rec?.channel === "whatsapp" ? "WHATSAPP_VISUAL_PIN" : acct?.elder === false ? "SMS_OTP" : "ELDER_SMS_OTP";
  const done = await dispatch(storeId, { type: "confirmElderOtp", entryId, by });
  if (!done.ok) return { ok: false, entryId, status: "rejected", error: done.error };
  if (acct?.elder) void notifyCaregiver(storeId, entryId).catch((e) => console.error("[elder] caregiver not notified", e));
  return { ok: true, entryId, status: "signed" };
}

export async function cancelCounterOtp(storeId: string, entryId: string): Promise<CounterStatus> {
  const { entry } = await pendingEntry(storeId, entryId);
  if (entry?.status === "pending_elder_otp") await close(storeId, entryId, "rejected");
  return statusOf(entryId, (await pendingEntry(storeId, entryId)).entry?.status, undefined);
}

/** A WhatsApp purchase is waiting for the elder's PIN: the caregiver hears about it by email (no SMS: it costs). */
function notifyCaregiverPending(state: LiveState, entry: Entry, u: User) {
  if (!(u.email && u.emailVerified)) return;
  mail({ uid: u.id }, "elder_pending", { shop: state.merchant.name, name: u.elderName, amount: entry.amount, lines: entry.lines, ref: entry.id, at: entry.createdAt, link: "/c" }, `elder_pending:${entry.id}`);
}

/**
 * The elder confirmed: the caregiver gets the itemised receipt, the new balance and a link to the receipt in the
 * app (PDF download there). Email when the account has one, else an SMS. The live karné updates by itself in the app.
 */
async function notifyCaregiver(storeId: string, entryId: string) {
  const { state, entry } = await pendingEntry(storeId, entryId);
  if (!entry) return;
  const acct = await counterAccount(entry.customerId);
  if (!acct?.elder) return;
  const u = acct.user;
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
