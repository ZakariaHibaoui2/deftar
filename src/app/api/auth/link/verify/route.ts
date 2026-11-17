import { mail } from "@/lib/notify/hooks";
import { normalizeTarget, type Channel } from "@/lib/auth/core";
import { consumeCode, currentUser } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { findByTarget, mutate, toPublic } from "@/lib/auth/store";

/** POST {channel, target, code} → attaches the email/phone to the signed-in user, marked verified. */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const { user } = await currentUser(req);
  if (!user) return fail("Please sign in", 401);
  const channel = b.data.channel as Channel;
  const target = normalizeTarget(channel, b.data.target);
  if (!target) return fail("Enter a valid email or phone number");
  const res = await consumeCode(`link:${user.id}:${channel}:${target}`, b.data.code);
  if (!res.ok) return fail(res.error, 401);
  // only a code that really reached the new email/phone proves it belongs to this person
  if (!res.delivered && process.env.DAFTER_ALLOW_SCREEN_CODES !== "1") return fail("We couldn't deliver a real code to this address yet, so it can't be added.", 503);
  const out = await mutate((d) => {
    const owner = findByTarget(d, channel, target);
    if (owner && owner.id !== user.id) return null;
    const u = d.users.find((x) => x.id === user.id);
    if (!u) return null;
    if (channel === "email") { u.email = target; u.emailVerified = true; } else { u.phone = target; u.phoneVerified = true; }
    return toPublic(u);
  });
  if (!out) return fail("This email or number is already used by another account", 409);
  mail({ uid: user.id }, "security", { what: channel === "email" ? "email_added" : "phone_added", detail: channel === "email" ? target : `${target.slice(0, 5)}•••${target.slice(-2)}`, at: Date.now() }, `linked:${user.id}:${channel}:${target}`);
  return json({ ok: true, user: out });
}
