import { sameSecret, verifySecret } from "@/lib/auth/core";
import { clearFails, currentUser, lockError, recordFail } from "@/lib/auth/flows";
import { body, clientIp, fail, json } from "@/lib/auth/http";
import { sessionCookie } from "@/lib/auth/session";
import { mutate, read } from "@/lib/auth/store";
import { storeOfOwner } from "@/lib/live/server-store";

/**
 * POST {code} → admin console session. Only shop owners: signed in to their shop, with the console code they set
 * in the shop app. The console then shows their own shop only. Locked after repeated wrong codes.
 * (DAFTER_ADMIN_CODE still opens it on development/test machines, i.e. with DAFTER_ALLOW_SCREEN_CODES=1.)
 */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const { session, user } = await currentUser(req);
  const own = await storeOfOwner(user?.id);

  const lockKey = `staff:admin:${user?.id ?? clientIp(req)}`;
  const locked = lockError(await read(), lockKey, Date.now());
  if (locked) return fail(locked, 429);
  const wrong = async () => fail((await mutate((x, now) => recordFail(x, lockKey, now))).replace("Wrong PIN", "Wrong code"), 401);

  if (user && own) {
    if (!user.consoleCodeHash) return fail("Set your console code in the shop app first (Shop app → Admin console).", 403);
    if (!verifySecret(b.data.code, user.consoleCodeHash, user.consoleCodeSalt ?? "")) return wrong();
    await mutate((x) => clearFails(x, lockKey));
    const cookie = await sessionCookie(req, { uid: user.id, customerId: session?.customerId, admin: true }, { keep: session });
    return json({ ok: true, admin: true }, 200, cookie);
  }

  const dev = process.env.DAFTER_ALLOW_SCREEN_CODES === "1" ? process.env.DAFTER_ADMIN_CODE ?? "" : "";
  if (dev.length >= 6 && sameSecret(b.data.code, dev)) {
    await mutate((x) => clearFails(x, lockKey));
    const cookie = await sessionCookie(req, { uid: session?.uid, customerId: session?.customerId, admin: true }, { keep: session });
    return json({ ok: true, admin: true }, 200, cookie);
  }
  if (!user || !own) return fail("The admin console is for shop owners. Sign in to your shop first, then open the console.", 403);
  return wrong();
}
