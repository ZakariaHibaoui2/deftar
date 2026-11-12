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
  const out = await mutate((d) => {
    const owner = findByTarget(d, channel, target);
    if (owner && owner.id !== user.id) return null;
    const u = d.users.find((x) => x.id === user.id);
    if (!u) return null;
    if (channel === "email") { u.email = target; u.emailVerified = true; } else { u.phone = target; u.phoneVerified = true; }
    return toPublic(u);
  });
  if (!out) return fail("This email or number is already used by another account", 409);
  return json({ ok: true, user: out });
}
