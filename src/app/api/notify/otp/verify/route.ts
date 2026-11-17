import { getSession } from "@/lib/auth/session";
import { body, clientIp, fail, json, rateLimit } from "@/lib/auth/http";
import { publicPrefs, verifyOtp } from "@/lib/notify/service";
import { isChannel, isLang } from "@/lib/notify/messages";
import { maskE164, toE164 } from "@/lib/notify/phone";

/** POST {channel, phone, code, consent: true, lang} → verifies the number, records consent and switches the channel on. */
export async function POST(req: Request) {
  const limited = rateLimit(req, "notify-otp-verify", 10, 60_000);
  if (limited) return limited;
  const b = await body(req, "notify");
  if ("res" in b) return b.res;
  const s = await getSession(req);
  if (!s?.customerId) return fail("Please sign in", 401);
  const { channel, phone, code, consent, lang } = b.data;
  if (!isChannel(channel)) return fail("Choose WhatsApp or SMS");
  if (consent !== true) return fail("Please accept to receive these messages");
  const e164 = toE164(phone);
  const via = channel === "whatsapp" ? "WhatsApp, and by SMS if WhatsApp cannot reach me" : "SMS";
  const text = `I agree to receive Dafter account notifications (new karne lines, payments, reminders) by ${via} at ${e164 ? maskE164(e164) : "my number"}. I can reply STOP or switch them off in the app at any time.`;
  const r = verifyOtp(s.customerId, channel, phone, code, { text, ip: clientIp(req), lang: isLang(lang) ? lang : "ar" });
  if (!r.ok) return fail(r.error, r.status);
  return json({ ok: true, prefs: publicPrefs(r.prefs) });
}
