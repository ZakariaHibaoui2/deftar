import { sameSecret } from "@/lib/auth/core";
import { clearFails, lockError, recordFail } from "@/lib/auth/flows";
import { body, clientIp, fail, json } from "@/lib/auth/http";
import { getSession, sessionCookie } from "@/lib/auth/session";
import { mutate, read } from "@/lib/auth/store";
import { customerWithPin } from "@/lib/live/server-store";

const SHOP_PIN = () => process.env.DAFTER_SHOP_PIN || "0000";
const ADMIN_CODE = () => process.env.DAFTER_ADMIN_CODE || "2026";

/** POST {role: "customer"|"shop"|"admin", customerId?, pin} → demo sign-in, merged into the current session. */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const { role, pin } = b.data;
  const s = await getSession(req);
  const flags = { uid: s?.uid, customerId: s?.customerId, shop: s?.shop, admin: s?.admin, demoWall: s?.demoWall };

  if (role === "customer") {
    const customerId = typeof b.data.customerId === "string" ? b.data.customerId : "";
    const c = customerId ? await customerWithPin(customerId) : undefined;
    if (!c) return fail("Unknown customer", 404);
    const d = await read();
    if (d.users.some((u) => u.customerId === c.id)) return fail("This account signs in with its email or phone", 403);
    const lockKey = `demo:${c.id}`;
    const locked = lockError(d, lockKey, Date.now());
    if (locked) return fail(locked, 429);
    if (!sameSecret(pin, c.pin)) return fail(await mutate((x, now) => recordFail(x, lockKey, now)), 401);
    await mutate((x) => clearFails(x, lockKey));
    // switching customer drops any signed-in user account on this device
    const cookie = await sessionCookie(req, { ...flags, uid: undefined, customerId: c.id });
    return json({ ok: true, user: null, customerId: c.id }, 200, cookie);
  }

  if (role === "shop" || role === "admin") {
    const lockKey = `staff:${role}:${clientIp(req)}`;
    const locked = lockError(await read(), lockKey, Date.now());
    if (locked) return fail(locked, 429);
    if (!sameSecret(pin, role === "shop" ? SHOP_PIN() : ADMIN_CODE())) {
      const msg = await mutate((x, now) => recordFail(x, lockKey, now));
      return fail(role === "admin" ? msg.replace("Wrong PIN", "Wrong code") : msg, 401);
    }
    await mutate((x) => clearFails(x, lockKey));
    const cookie = await sessionCookie(req, { ...flags, [role]: true });
    return json({ ok: true, user: null, customerId: flags.customerId ?? null, shop: role === "shop" || !!flags.shop, admin: role === "admin" || !!flags.admin }, 200, cookie);
  }
  return fail("Choose customer, shop or admin");
}
