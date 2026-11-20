import { enableSmsForPhoneAccount } from "@/lib/notify/service";
import { mail } from "@/lib/notify/hooks";
import { ensureCustomer } from "@/lib/live/server-store";
import { SIGNUP_TOKEN_TTL_MS, normalizeTarget, signToken, type Channel } from "@/lib/auth/core";
import { consumeCode, staffFlags } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { getSession, secret, sessionCookie } from "@/lib/auth/session";
import { findByTarget, read, toPublic } from "@/lib/auth/store";

/**
 * POST {channel, target, code} → existing user: signs in only if the code was really delivered
 * (else {isNew:false, needPin:true}, no session: the UI continues with /api/auth/pin);
 * new target: returns a 15-minute signupToken.
 */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const channel = b.data.channel as Channel;
  const target = normalizeTarget(channel, b.data.target);
  if (!target) return fail("Enter a valid email or phone number");
  const res = await consumeCode(`login:${channel}:${target}`, b.data.code);
  if (!res.ok) return fail(res.error, 401);

  const user = findByTarget(await read(), channel, target);
  if (user) {
    // a preview code was shown on screen, not delivered: it proves nothing about owning the account
    if (!res.delivered) return json({ ok: true, isNew: false, needPin: true });
    await ensureCustomer(user);
    mail({ uid: user.id }, "security", { what: "signin", detail: `${channel === "email" ? "email" : "SMS"} code`, at: Date.now() }, `signin:${user.id}:${Date.now()}`);
    if (user.phoneVerified) enableSmsForPhoneAccount(user.customerId, user.phone, user.lang ?? "ar");
    const cookie = await sessionCookie(req, { ...staffFlags(await getSession(req)), uid: user.id, customerId: user.customerId }, { method: "code" });
    // proof of owning the email/phone also allows choosing a new PIN for the next 10 minutes
    const resetToken = signToken({ purpose: "pin_reset", uid: user.id, exp: Date.now() + 10 * 60_000 }, await secret());
    return json({ ok: true, isNew: false, user: toPublic(user), resetToken }, 200, cookie);
  }
  // a new account needs a code that really reached the phone/email (not one shown on screen),
  // except on a development/test server that explicitly allows it
  if (!res.delivered && process.env.DAFTER_ALLOW_SCREEN_CODES !== "1") {
    return fail("We couldn't deliver a real code to this address yet, so the account can't be created. Try email, or ask the shop to switch SMS on.", 503);
  }
  const signupToken = signToken({ purpose: "signup", channel, target, exp: Date.now() + SIGNUP_TOKEN_TTL_MS }, await secret());
  return json({ ok: true, isNew: true, signupToken });
}
