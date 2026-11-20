import { enableSmsForPhoneAccount } from "@/lib/notify/service";
import { mail } from "@/lib/notify/hooks";
import { ensureCustomer } from "@/lib/live/server-store";
import { detectChannel, hashPin, normalizeTarget, verifyPin } from "@/lib/auth/core";
import { clearFails, lockError, recordFail, staffFlags } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { getSession, sessionCookie } from "@/lib/auth/session";
import { findByTarget, mutate, read, toPublic } from "@/lib/auth/store";

let dummy: { hash: string; salt: string } | null = null;

/** POST {target, pin} → returning users sign in with email/phone + PIN (no code). */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const channel = detectChannel(b.data.target);
  const target = channel ? normalizeTarget(channel, b.data.target) : null;
  if (!channel || !target) return fail("Enter your email or Moroccan mobile number");

  const d = await read();
  const user = findByTarget(d, channel, target);
  // locked per account, or per typed target when no account exists, so the answers look the same
  const lockKey = user ? `pin:${user.id}` : `pin:${channel}:${target}`;
  const locked = lockError(d, lockKey, Date.now());
  if (locked) return fail(locked, 429);

  let good = false;
  if (user) good = verifyPin(b.data.pin, user.pinHash, user.pinSalt);
  else { dummy ??= hashPin("0000"); verifyPin(b.data.pin, dummy.hash, dummy.salt); } // same cost either way
  if (!good || !user) {
    const msg = await mutate((x, now) => recordFail(x, lockKey, now));
    return fail(msg.replace("Wrong PIN", "Wrong email, phone or PIN"), 401);
  }
  await mutate((x) => clearFails(x, lockKey));
  await ensureCustomer(user, String(b.data.pin));
  mail({ uid: user.id }, "security", { what: "signin", detail: "PIN", at: Date.now() }, `signin:${user.id}:${Date.now()}`);
  if (user.phoneVerified) enableSmsForPhoneAccount(user.customerId, user.phone, user.lang ?? "ar");
  const cookie = await sessionCookie(req, { ...staffFlags(await getSession(req)), uid: user.id, customerId: user.customerId }, { method: "pin", pin: true });
  return json({ ok: true, user: toPublic(user) }, 200, cookie);
}
