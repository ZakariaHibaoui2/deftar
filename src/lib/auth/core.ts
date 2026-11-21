/**
 * Pure auth helpers (no I/O, no Next imports) so they can be unit-tested with node:test.
 * Every function that needs time takes `now` explicitly.
 */
import { createHash, createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";

export const CODE_TTL_MS = 5 * 60_000;
export const CODE_MAX_ATTEMPTS = 5;
export const RESEND_AFTER_MS = 30_000;
export const MAX_SENDS_PER_HOUR = 6;
export const PIN_MAX_FAILS = 5;
export const PIN_LOCK_MS = 10 * 60_000;
// stay signed in on your own phone; the fingerprint brings you back in when it runs out
export const SESSION_TTL_MS = 60 * 24 * 3600_000;
/** shop owners handle money: their sessions last a week (a fingerprint or PIN opens a new one) */
export const SHOP_SESSION_TTL_MS = 7 * 24 * 3600_000;
export const SIGNUP_TOKEN_TTL_MS = 15 * 60_000;

export type Channel = "email" | "phone";
export type CardBrand = "visa" | "mastercard" | "cmi" | "other";

/* ------------------------------------------------------------------ */
/* base64url + signed tokens                                           */
/* ------------------------------------------------------------------ */

export const b64url = (buf: Buffer | string) => Buffer.from(buf).toString("base64url");
export const fromB64url = (s: string) => Buffer.from(s, "base64url");

function safeEqual(a: string | Buffer, b: string | Buffer) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** `base64url(json).base64url(HMAC-SHA256(secret, first part))` */
export function signToken(payload: Record<string, unknown> & { exp: number }, secret: string | Buffer): string {
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

/** Returns the payload if the signature is valid and it has not expired, else null. */
export function verifyToken<T extends { exp: number }>(token: unknown, secret: string | Buffer, now: number): T | null {
  if (typeof token !== "string" || token.length > 4096) return null;
  const dot = token.indexOf(".");
  if (dot <= 0 || dot !== token.lastIndexOf(".")) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", secret).update(body).digest("base64url");
  if (!safeEqual(sig, expected)) return null;
  try {
    const payload = JSON.parse(fromB64url(body).toString("utf8")) as T;
    if (!payload || typeof payload !== "object" || typeof payload.exp !== "number" || payload.exp <= now) return null;
    return payload;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Targets: email + Moroccan mobile numbers                            */
/* ------------------------------------------------------------------ */

export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const e = input.trim().toLowerCase();
  if (e.length < 6 || e.length > 254) return null;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(e)) return null;
  const [local] = e.split("@");
  if (local.length > 64 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return null;
  return e;
}

/** Moroccan mobile → E.164 (+2126XXXXXXXX / +2127XXXXXXXX). Accepts 06.., 07.., +212.., 00212.., 2126... */
/** Arabic-Indic / Persian digits → 0-9 (an Arabic phone keyboard types "٠٦…"). Kept inline: this file has no imports. */
const latinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

export function normalizePhone(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const raw = latinDigits(input.trim()); // "٠٦١٢٣٤٥٦٧٨" from an Arabic keyboard is a valid number too
  if (!/^[+\d\s().-]+$/.test(raw)) return null;
  let d = raw.replace(/[\s().-]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "212" + d.slice(1);
  else if (/^[67]\d{8}$/.test(d)) d = "212" + d; // typed after the "+212" shown in the field: "6 12 34 56 78"
  if (d.includes("+")) return null;
  if (d.startsWith("2120")) d = "212" + d.slice(4); // "+212 06..." typed by mistake
  if (!/^212[67]\d{8}$/.test(d)) return null;
  return "+" + d;
}

export function normalizeTarget(channel: unknown, target: unknown): string | null {
  if (channel === "email") return normalizeEmail(target);
  if (channel === "phone") return normalizePhone(target);
  return null;
}

/** Guess the channel of a free-form identifier (used by PIN login). */
export function detectChannel(target: unknown): Channel | null {
  if (typeof target !== "string") return null;
  return target.includes("@") ? "email" : "phone";
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  const keep = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${keep}${"•".repeat(Math.max(2, Math.min(6, local.length - keep.length)))}@${domain}`;
}

/** "+212612345647" → "+212 6•• •• 47" (same style as the demo customers). */
export function maskPhone(e164: string): string {
  return `+212 ${e164.charAt(4)}•• •• ${e164.slice(-2)}`;
}

export const maskTarget = (channel: Channel, t: string) => (channel === "email" ? maskEmail(t) : maskPhone(t));

/* ------------------------------------------------------------------ */
/* One-time codes                                                      */
/* ------------------------------------------------------------------ */

/** `delivered` is true only when the code really left the server (Resend accepted the email). */
export type CodeRecord = { hash: string; salt: string; expiresAt: number; attempts: number; delivered?: boolean; smsId?: string };

export const generateCode = () => randomInt(0, 1_000_000).toString().padStart(6, "0");

export const hashCode = (code: string, salt: string) => createHash("sha256").update(`${salt}:${code}`).digest("hex");

export function createCodeRecord(code: string, now: number, ttl = CODE_TTL_MS): CodeRecord {
  const salt = randomBytes(16).toString("hex");
  return { hash: hashCode(code, salt), salt, expiresAt: now + ttl, attempts: 0 };
}

export type CodeCheck = { ok: true } | { ok: false; error: string; spent: boolean };

/**
 * Checks a code and mutates `rec.attempts`. `spent: true` means the record must be thrown away
 * (expired or out of attempts). A successful check should also discard the record (single use).
 */
export function checkCode(rec: CodeRecord | undefined | null, code: unknown, now: number): CodeCheck {
  if (!rec) return { ok: false, error: "No code was sent, or it was already used. Ask for a new one.", spent: true };
  if (now >= rec.expiresAt) return { ok: false, error: "This code expired. Ask for a new one.", spent: true };
  if (rec.attempts >= CODE_MAX_ATTEMPTS) return { ok: false, error: "Too many wrong codes. Ask for a new one.", spent: true };
  rec.attempts += 1;
  if (typeof code !== "string" || !/^\d{6}$/.test(code.trim()) || !safeEqual(hashCode(code.trim(), rec.salt), rec.hash)) {
    const left = CODE_MAX_ATTEMPTS - rec.attempts;
    return left > 0
      ? { ok: false, error: `Wrong code. ${left} ${left === 1 ? "try" : "tries"} left.`, spent: false }
      : { ok: false, error: "Too many wrong codes. Ask for a new one.", spent: true };
  }
  return { ok: true };
}

/** Send throttling: `sends` are timestamps of earlier sends to the same target. */
export function canSend(sends: number[], now: number): { ok: true } | { ok: false; error: string; retryAfter: number } {
  const hour = sends.filter((t) => now - t < 3600_000);
  const last = hour.at(-1);
  if (last !== undefined && now - last < RESEND_AFTER_MS) {
    const s = Math.ceil((RESEND_AFTER_MS - (now - last)) / 1000);
    return { ok: false, error: `Wait ${s} s before asking for another code.`, retryAfter: s };
  }
  if (hour.length >= MAX_SENDS_PER_HOUR) {
    const s = Math.ceil((3600_000 - (now - hour[0])) / 1000);
    return { ok: false, error: "Too many codes requested. Try again later.", retryAfter: s };
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* PIN                                                                 */
/* ------------------------------------------------------------------ */

export const isPin = (p: unknown): p is string => typeof p === "string" && /^\d{4}$/.test(p);

export function hashPin(pin: string, salt = randomBytes(16).toString("hex")): { hash: string; salt: string } {
  const hash = scryptSync(pin, salt, 32, { N: 16384, r: 8, p: 1 }).toString("hex");
  return { hash, salt };
}

export function verifyPin(pin: unknown, hash: string, salt: string): boolean {
  if (!isPin(pin)) return false;
  return safeEqual(hashPin(pin, salt).hash, hash);
}

/** A shop owner's console code: 6 to 32 characters. */
export const isConsoleCode = (c: unknown): c is string => typeof c === "string" && c.trim().length >= 6 && c.length <= 32;
export const hashSecret = (secret: string, salt?: string) => hashPin(secret, salt);
export const verifySecret = (secret: unknown, hash: string, salt: string) => typeof secret === "string" && safeEqual(hashPin(secret, salt).hash, hash);

/** Constant-ish string compare for short secrets (demo PINs). */
export const sameSecret = (a: unknown, b: string) => typeof a === "string" && safeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

export function luhn(number: string): boolean {
  if (!/^\d+$/.test(number)) return false;
  let sum = 0;
  let dbl = false;
  for (let i = number.length - 1; i >= 0; i--) {
    let n = number.charCodeAt(i) - 48;
    if (dbl) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

export function detectBrand(number: string): CardBrand {
  if (/^4/.test(number)) return "visa";
  const two = Number(number.slice(0, 2));
  const four = Number(number.slice(0, 4));
  if ((two >= 51 && two <= 55) || (four >= 2221 && four <= 2720)) return "mastercard";
  if (/^[69]/.test(number)) return "cmi";
  return "other";
}

export type CardInput = { number?: unknown; exp?: unknown; cvc?: unknown; holder?: unknown };
export type CardCheck =
  | { ok: true; brand: CardBrand; last4: string; exp: string; holder: string }
  | { ok: false; error: string };

export function validateCard(input: CardInput, now: number): CardCheck {
  const number = typeof input.number === "string" ? input.number.replace(/[\s-]/g, "") : "";
  if (!/^\d{13,19}$/.test(number)) return { ok: false, error: "Enter a card number of 13 to 19 digits" };
  if (!luhn(number)) return { ok: false, error: "This card number is not valid" };
  const m = typeof input.exp === "string" ? /^\s*(\d{2})\s*\/\s*(\d{2})\s*$/.exec(input.exp) : null;
  if (!m) return { ok: false, error: "Enter the expiry as MM/YY" };
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return { ok: false, error: "Enter the expiry as MM/YY" };
  const d = new Date(now);
  const cy = d.getUTCFullYear();
  const cm = d.getUTCMonth() + 1;
  if (year < cy || (year === cy && month < cm)) return { ok: false, error: "This card has expired" };
  if (year > cy + 20) return { ok: false, error: "Check the expiry date" };
  if (typeof input.cvc !== "string" || !/^\d{3,4}$/.test(input.cvc.trim())) return { ok: false, error: "Enter the 3 or 4 digit security code" };
  const holder = typeof input.holder === "string" ? input.holder.trim().replace(/\s+/g, " ") : "";
  if (holder.length < 2 || holder.length > 60) return { ok: false, error: "Enter the name on the card" };
  return { ok: true, brand: detectBrand(number), last4: number.slice(-4), exp: `${m[1]}/${m[2]}`, holder };
}

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */

export const randomId = (prefix: string, bytes = 6) => `${prefix}${randomBytes(bytes).toString("hex")}`;

/** Same deterministic receipt number as the UI (src/components/live/receipt.tsx). */
export function receiptCode(e: { id: string; amount: number; customerId: string }) {
  let h = 2166136261;
  for (const ch of `${e.id}|${e.amount}|${e.customerId}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36).toUpperCase().padStart(7, "0").slice(0, 7);
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
