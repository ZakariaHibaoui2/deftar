import { normalizeTarget, type Channel } from "@/lib/auth/core";
import { issueCode } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";

/** POST {channel, target} → sends a 6-digit sign-in code. Same answer whether or not an account exists. */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const channel = b.data.channel as Channel;
  const target = normalizeTarget(channel, b.data.target);
  if (!target) return fail(channel === "email" ? "Enter a valid email address" : channel === "phone" ? "Enter a Moroccan mobile number (06… or 07…)" : "Choose email or phone");
  const lang = b.data.lang === "fr" || b.data.lang === "en" ? b.data.lang : "ar";
  const r = await issueCode(`login:${channel}:${target}`, channel, target, lang);
  if (!r.ok) return fail(r.error, r.status ?? 429, r.retryAfter ? { retryAfter: r.retryAfter } : {});
  return json(r);
}
