/**
 * 4-digit codes for Close Elder accounts (pure: no I/O, no Next imports, unit-tested with node:test).
 * Used twice: to check the elder's phone at sign-up, and at the counter, where the elder reads the code
 * aloud so the shop can finalize a purchase on the elder's karné.
 * Only a salted SHA-256 hash is ever stored. Every function that needs time takes `now`.
 */
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export const ELDER_OTP_TTL_MS = 5 * 60_000;
export const ELDER_OTP_MAX_ATTEMPTS = 3;
export const ELDER_OTP_RESEND_MS = 60_000;
/** sends of one code (first SMS + resends) */
export const ELDER_OTP_MAX_SENDS = 3;

/** Signed proof (15 min) that the elder's phone answered the sign-up code; /api/auth/signup consumes it. */
export type ElderToken = { purpose: "elder"; phone: string; name: string; verifiedAt: number; exp: number; /** how the code reached the elder (and how later purchases are confirmed); missing = SMS */ channel?: "sms" | "whatsapp" };

export type ElderOtpRecord = { hash: string; salt: string; expiresAt: number; attempts: number; sentAt: number; sends: number; /** how this code was sent (missing = SMS) */ channel?: "sms" | "whatsapp"; /** the number it was sent to (WhatsApp number checks) */ to?: string };

/** Cryptographically random, 0000 to 9999. */
export const generateElderCode = () => randomInt(0, 10_000).toString().padStart(4, "0");

export const hashElderCode = (code: string, salt: string) => createHash("sha256").update(`${salt}:${code}`).digest("hex");

export function createElderOtp(code: string, now: number, sends = 1, channel?: "sms" | "whatsapp"): ElderOtpRecord {
  const salt = randomBytes(16).toString("hex");
  return { hash: hashElderCode(code, salt), salt, expiresAt: now + ELDER_OTP_TTL_MS, attempts: 0, sentAt: now, sends, ...(channel ? { channel } : {}) };
}

export type ElderOtpCheck =
  | { ok: true }
  | { ok: false; error: string; spent: boolean; reason: "missing" | "expired" | "attempts" | "wrong"; left?: number };

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Checks a code and counts the attempt on `rec`. `spent: true` = the code is finished (expired, or the
 * third wrong try): the purchase it protects must be closed. A correct code must also be discarded.
 */
export function checkElderOtp(rec: ElderOtpRecord | undefined | null, code: unknown, now: number): ElderOtpCheck {
  if (!rec) return { ok: false, error: "No code is waiting for this purchase", spent: true, reason: "missing" };
  if (now >= rec.expiresAt) return { ok: false, error: "The code expired. The purchase was not added.", spent: true, reason: "expired" };
  if (rec.attempts >= ELDER_OTP_MAX_ATTEMPTS) return { ok: false, error: "Too many wrong codes. The purchase was not added.", spent: true, reason: "attempts" };
  rec.attempts += 1;
  const c = typeof code === "string" ? code.trim() : "";
  if (!/^\d{4}$/.test(c) || !same(hashElderCode(c, rec.salt), rec.hash)) {
    const left = ELDER_OTP_MAX_ATTEMPTS - rec.attempts;
    return left > 0
      ? { ok: false, error: `Wrong code. ${left} ${left === 1 ? "try" : "tries"} left.`, spent: false, reason: "wrong", left }
      : { ok: false, error: "Too many wrong codes. The purchase was not added.", spent: true, reason: "attempts", left: 0 };
  }
  return { ok: true };
}

/** A new SMS for the same purchase: 60 s after the last one, at most 3 in all, never after expiry. */
export function canResendElderOtp(rec: ElderOtpRecord | undefined | null, now: number): { ok: true } | { ok: false; error: string; retryAfter?: number } {
  if (!rec || now >= rec.expiresAt) return { ok: false, error: "The code expired. The purchase was not added." };
  const wait = rec.sentAt + ELDER_OTP_RESEND_MS - now;
  if (wait > 0) {
    const s = Math.ceil(wait / 1000);
    return { ok: false, error: `Wait ${s} s before asking for another code.`, retryAfter: s };
  }
  if (rec.sends >= ELDER_OTP_MAX_SENDS) return { ok: false, error: "Too many codes requested. Try again later." };
  return { ok: true };
}
