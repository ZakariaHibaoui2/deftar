import "server-only";
import { PIN_LOCK_MS, PIN_MAX_FAILS, canSend, checkCode, createCodeRecord, generateCode, maskTarget, type Channel } from "./core";
import { deliverCode, type ClientPreview } from "./delivery";
import { findByTarget, mutate, read, type AuthData, type User } from "./store";
import { getSession, type Session } from "./session";

export type Issued = { ok: true; sentTo: string; preview?: ClientPreview; via?: "email" } | { ok: false; error: string; retryAfter?: number; status?: number };

/** Throttles, stores a hashed code under `key`, and delivers it. */
export async function issueCode(key: string, channel: Channel, target: string, lang: "ar" | "fr" | "en" = "ar"): Promise<Issued> {
  const code = generateCode();
  const gate = await mutate((d, now) => {
    const sendKey = `${channel}:${target}`;
    const sends = d.sends[sendKey] ?? [];
    const ok = canSend(sends, now);
    if (!ok.ok) return ok;
    d.sends[sendKey] = [...sends, now];
    d.codes[key] = createCodeRecord(code, now);
    return { ok: true as const };
  });
  if (!gate.ok) return gate;
  // a resend on the second SIM: the code screen then follows that SMS's delivery
  const d = await deliverCode(channel, target, code, lang, (smsId) => void mutate((x) => { const rec = x.codes[key]; if (rec) rec.smsId = smsId; }));
  if (d.delivered) {
    // really delivered: remember it, so /verify may sign an existing user in with this code alone
    await mutate((x) => { const rec = x.codes[key]; if (rec) { rec.delivered = true; if (d.smsId) rec.smsId = d.smsId; } });
    return { ok: true, sentTo: maskTarget(channel, target) };
  }
  // SMS couldn't go out (the SMS phone is offline…): a known account with a verified email gets the same code by email
  if (channel === "phone") {
    const u = findByTarget(await read(), "phone", target);
    if (u?.email && u.emailVerified) {
      const e = await deliverCode("email", u.email, code, lang);
      if (e.delivered) {
        await mutate((x) => { const rec = x.codes[key]; if (rec) rec.delivered = true; });
        return { ok: true, sentTo: maskTarget("email", u.email), via: "email" };
      }
    }
  }
  if (d.preview) return { ok: true, sentTo: maskTarget(channel, target), preview: d.preview }; // development machines only
  // nothing was sent: forget the code and this attempt, so the person can try again right away
  await mutate((x) => { delete x.codes[key]; const k = `${channel}:${target}`; x.sends[k] = (x.sends[k] ?? []).slice(0, -1); });
  return { ok: false, error: d.error, status: 502 };
}

/** Checks and (on success or exhaustion) discards the code stored under `key`. */
export function consumeCode(key: string, code: unknown): Promise<{ ok: true; delivered: boolean } | { ok: false; error: string }> {
  return mutate((d, now) => {
    const rec = d.codes[key];
    const res = checkCode(rec, code, now);
    if (res.ok || res.spent) delete d.codes[key];
    return res.ok ? { ok: true as const, delivered: rec?.delivered === true } : { ok: false as const, error: res.error };
  });
}

/* ------------------------------------------------------------------ */
/* PIN lockout (5 wrong → 10 minutes)                                 */
/* ------------------------------------------------------------------ */

export function lockError(d: AuthData, key: string, now: number): string | null {
  const l = d.locks[key];
  if (l && l.until > now) {
    const m = Math.ceil((l.until - now) / 60_000);
    return `Too many wrong PINs. Try again in ${m} minute${m === 1 ? "" : "s"}.`;
  }
  return null;
}

export function recordFail(d: AuthData, key: string, now: number): string {
  const prev = d.locks[key];
  // a finished lock or an old streak starts a new count
  const fresh = !prev || (prev.until > 0 && prev.until <= now) || now - prev.at > PIN_LOCK_MS;
  const fails = (fresh ? 0 : prev.fails) + 1;
  if (fails >= PIN_MAX_FAILS) {
    d.locks[key] = { fails: 0, until: now + PIN_LOCK_MS, at: now };
    return "Too many wrong PINs. Try again in 10 minutes.";
  }
  d.locks[key] = { fails, until: 0, at: now };
  const left = PIN_MAX_FAILS - fails;
  return `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.`;
}

export const clearFails = (d: AuthData, key: string) => { delete d.locks[key]; };

/* ------------------------------------------------------------------ */
/* Session → user                                                      */
/* ------------------------------------------------------------------ */

export async function currentUser(req: Request): Promise<{ session: Session | null; user: User | null }> {
  const session = await getSession(req);
  if (!session?.uid) return { session, user: null };
  const d = await read();
  return { session, user: d.users.find((u) => u.id === session.uid) ?? null };
}

/** Keeps staff flags (shop/admin) that were already on this device. */
export const staffFlags = (s: Session | null) => ({ ...(s?.admin ? { admin: true } : {}) });
