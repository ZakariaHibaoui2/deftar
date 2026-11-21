import { body, fail, json, rateLimit } from "@/lib/auth/http";
import { startElderPhoneCheck } from "@/lib/elder/service";

/** POST {phone, name, lang, channel?} → a 4-digit code to the elder's phone: by SMS, or as a WhatsApp test (channel "whatsapp"). Close Elder sign-up, step A. */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const limited = rateLimit(req, "elder-start", 6, 3600_000);
  if (limited) return limited;
  const r = await startElderPhoneCheck(b.data.phone, b.data.name, b.data.lang, b.data.channel);
  if (!r.ok) return fail(r.error, r.status, r.retryAfter ? { retryAfter: r.retryAfter } : {});
  return json({ ok: true, sentTo: r.sentTo, channel: r.channel, ...(r.preview ? { preview: r.preview } : {}) });
}
