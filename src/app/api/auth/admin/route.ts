import { sameSecret } from "@/lib/auth/core";
import { clearFails, lockError, recordFail } from "@/lib/auth/flows";
import { body, clientIp, fail, json } from "@/lib/auth/http";
import { getSession, sessionCookie } from "@/lib/auth/session";
import { mutate, read } from "@/lib/auth/store";

/** The operations console code comes only from .env (DAFTER_ADMIN_CODE, 6+ characters). Without it, admin sign-in is off. */
const ADMIN_CODE = () => process.env.DAFTER_ADMIN_CODE ?? "";

/** POST {code} → operations console session, merged into the current session. Locked after repeated wrong codes. */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const expected = ADMIN_CODE();
  if (expected.length < 6) return fail("The admin console is switched off on this server (set DAFTER_ADMIN_CODE)", 403);
  const lockKey = `staff:admin:${clientIp(req)}`;
  const locked = lockError(await read(), lockKey, Date.now());
  if (locked) return fail(locked, 429);
  if (!sameSecret(b.data.code, expected)) return fail((await mutate((x, now) => recordFail(x, lockKey, now))).replace("Wrong PIN", "Wrong code"), 401);
  await mutate((x) => clearFails(x, lockKey));
  const s = await getSession(req);
  const cookie = await sessionCookie(req, { uid: s?.uid, customerId: s?.customerId, admin: true });
  return json({ ok: true, admin: true }, 200, cookie);
}
