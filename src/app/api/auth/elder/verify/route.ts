import { SIGNUP_TOKEN_TTL_MS, signToken } from "@/lib/auth/core";
import { body, fail, json } from "@/lib/auth/http";
import { secret } from "@/lib/auth/session";
import type { ElderToken } from "@/lib/elder/otp";
import { cleanName, verifyElderPhone } from "@/lib/elder/service";

/**
 * POST {phone, name, code} → the elder's phone answered: returns a 15-minute elderToken that /api/auth/signup
 * turns into a Close Elder account once the caregiver verified their own phone or email.
 */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const name = cleanName(b.data.name);
  if (!name) return fail("Enter the elder's name (2 to 40 characters)");
  const r = verifyElderPhone(b.data.phone, b.data.code);
  if (!r.ok) return fail(r.error, r.status);
  const now = Date.now();
  const elderToken = signToken({ purpose: "elder", phone: r.phone, name, verifiedAt: now, exp: now + SIGNUP_TOKEN_TTL_MS, channel: r.channel } satisfies ElderToken, await secret());
  return json({ ok: true, elderToken });
}
