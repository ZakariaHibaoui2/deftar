import { getSession } from "@/lib/auth/session";
import { body, fail, json, rateLimit } from "@/lib/auth/http";
import { startOtp } from "@/lib/notify/service";
import { isChannel, isLang } from "@/lib/notify/messages";

/** POST {channel: "whatsapp"|"sms", phone, lang} → sends a 6-digit code on that channel. Rate-limited per IP and per number. */
export async function POST(req: Request) {
  const limited = rateLimit(req, "notify-otp-start", 5, 60_000);
  if (limited) return limited;
  const b = await body(req, "notify");
  if ("res" in b) return b.res;
  const s = await getSession(req);
  if (!s?.customerId) return fail("Please sign in", 401);
  if (!isChannel(b.data.channel)) return fail("Choose WhatsApp or SMS");
  const r = await startOtp(s.customerId, b.data.channel, b.data.phone, isLang(b.data.lang) ? b.data.lang : "ar");
  if (!r.ok) return fail(r.error, r.status, r.retryAfter ? { retryAfter: r.retryAfter } : {});
  return json(r);
}
