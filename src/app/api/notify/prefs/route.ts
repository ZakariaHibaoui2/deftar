import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { body, fail, json } from "@/lib/auth/http";
import { getPrefs, publicPrefs, savePrefs } from "@/lib/notify/service";
import { EVENTS, isChannel, isLang } from "@/lib/notify/messages";

/** GET → the signed-in customer's notification settings. */
export async function GET(req: Request) {
  await connection();
  const s = await getSession(req);
  if (!s?.customerId) return fail("Please sign in", 401);
  return json({ ok: true, prefs: publicPrefs(getPrefs(s.customerId)) });
}

/**
 * POST {whatsapp?, sms?, preferred?, fallbackSms?, types?, lang?}
 * Switching a channel ON needs a verified number for that channel (409 needsOtp → /api/notify/otp/start).
 * Switching OFF, choosing the preferred channel and per-type choices are always allowed.
 */
export async function POST(req: Request) {
  const b = await body(req, "notify");
  if ("res" in b) return b.res;
  const s = await getSession(req);
  if (!s?.customerId) return fail("Please sign in", 401);
  const p = getPrefs(s.customerId);
  const d = b.data;
  for (const ch of ["whatsapp", "sms"] as const) {
    if (typeof d[ch] !== "boolean") continue;
    const verified = ch === "whatsapp" ? p.whatsappVerifiedAt : p.smsVerifiedAt;
    if (d[ch] && !verified) return fail("Verify your number first", 409, { needsOtp: ch });
    p[ch] = d[ch] as boolean;
    // switching a channel back on in the app after a STOP is a fresh opt-in
    if (d[ch]) { if (ch === "whatsapp") p.whatsappOptOutAt = null; else p.smsOptOutAt = null; }
  }
  if (isChannel(d.preferred)) p.preferred = d.preferred;
  if (typeof d.fallbackSms === "boolean") p.fallbackSms = d.fallbackSms;
  if (isLang(d.lang)) p.lang = d.lang;
  if (d.types && typeof d.types === "object") for (const e of EVENTS) { const v = (d.types as Record<string, unknown>)[e]; if (typeof v === "boolean") p.types[e] = v; }
  savePrefs(p);
  return json({ ok: true, prefs: publicPrefs(getPrefs(s.customerId)) });
}
