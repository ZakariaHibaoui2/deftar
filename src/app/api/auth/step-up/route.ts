import { verifyPin } from "@/lib/auth/core";
import { clearFails, currentUser, lockError, recordFail } from "@/lib/auth/flows";
import { body, fail, json, sameOrigin } from "@/lib/auth/http";
import { sessionCookie } from "@/lib/auth/session";
import { mutate, read } from "@/lib/auth/store";
import { logEvent } from "@/lib/auth/devices";

/**
 * POST {pin} -> confirms the PIN on this device (for 10 minutes). Needed before money-moving or account-changing
 * actions when the session was opened with a fingerprint or a code: someone else enrolled on the phone's biometrics
 * can't do those.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Cross-site request refused", 403);
  const b = await body(req);
  if ("res" in b) return b.res;
  const { session, user } = await currentUser(req);
  if (!session?.uid || !user) return fail("Please sign in", 401);
  const key = `pin:${user.id}`;
  const locked = lockError(await read(), key, Date.now());
  if (locked) return fail(locked, 429);
  if (!verifyPin(b.data.pin, user.pinHash, user.pinSalt)) return fail(await mutate((d, now) => recordFail(d, key, now)), 401);
  await mutate((d, now) => { clearFails(d, key); const u = d.users.find((x) => x.id === user.id); if (u) logEvent(u, { at: now, kind: "pin_confirmed" }); });
  const cookie = await sessionCookie(req, { uid: session.uid, customerId: session.customerId, admin: session.admin }, { keep: session, pin: true });
  return json({ ok: true }, 200, cookie);
}
