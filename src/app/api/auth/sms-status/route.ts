import { normalizePhone } from "@/lib/auth/core";
import { body, fail, json } from "@/lib/auth/http";
import { read } from "@/lib/auth/store";
import { textbeeSmsState } from "@/lib/notify/providers";

/**
 * POST {target} → did the sign-in SMS reach the phone? { state: delivered | sent | queued | failed | unknown }.
 * The code screen polls this, so a person whose network never delivers our SMS is offered email right away.
 */
export async function POST(req: Request) {
  const b = await body(req, "sms-status");
  if ("res" in b) return b.res;
  const target = normalizePhone(b.data.target);
  if (!target) return fail("Enter a Moroccan mobile number (06… or 07…)");
  const rec = (await read()).codes[`login:phone:${target}`];
  if (!rec?.smsId || Date.now() >= rec.expiresAt) return json({ ok: true, state: "unknown" });
  return json({ ok: true, state: await textbeeSmsState(rec.smsId) });
}
