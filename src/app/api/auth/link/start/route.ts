import { normalizeTarget, type Channel } from "@/lib/auth/core";
import { needPin, pinFresh } from "@/lib/auth/devices";
import { currentUser, issueCode } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { findByTarget, read } from "@/lib/auth/store";

/** POST {channel, target} (signed-in user) → sends a code to the new email/phone. */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const { session, user } = await currentUser(req);
  if (user && !pinFresh(session)) return needPin();
  if (!user) return fail("Please sign in", 401);
  const channel = b.data.channel as Channel;
  const target = normalizeTarget(channel, b.data.target);
  if (!target) return fail(channel === "email" ? "Enter a valid email address" : channel === "phone" ? "Enter a Moroccan mobile number (06… or 07…)" : "Choose email or phone");
  const owner = findByTarget(await read(), channel, target);
  const what = channel === "email" ? "email" : "number";
  if (owner && owner.id !== user.id) return fail(`This ${what} is already used by another account`, 409);
  if (owner) return fail(`This ${what} is already verified on your account`, 409);
  const r = await issueCode(`link:${user.id}:${channel}:${target}`, channel, target, user.lang ?? "ar");
  if (!r.ok) return fail(r.error, r.status ?? 429, r.retryAfter ? { retryAfter: r.retryAfter } : {});
  return json(r);
}
