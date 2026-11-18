import { verifyPin } from "@/lib/auth/core";
import { clearFails, lockError, recordFail } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { currentUser } from "@/lib/auth/flows";
import { mutate, read } from "@/lib/auth/store";
import { joinStore, listStores, storesOfCustomer } from "@/lib/live/server-store";

/**
 * POST {storeId, pin} → the signed-in customer opens a karné in another shop.
 * The PIN confirms it's really them; the same PIN then signs their lines in that shop too.
 */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const { session, user } = await currentUser(req);
  if (!session?.customerId || !user?.customerId) return fail("Please sign in as a customer", 401);
  const storeId = typeof b.data.storeId === "string" ? b.data.storeId : "";
  if (!(await listStores()).some((s) => s.id === storeId)) return fail("This shop doesn't exist", 404);

  const key = `pin:${user.id}`;
  const locked = lockError(await read(), key, Date.now());
  if (locked) return fail(locked, 429);
  if (!verifyPin(b.data.pin, user.pinHash, user.pinSalt)) return fail(await mutate((d, now) => recordFail(d, key, now)), 401);
  await mutate((d) => clearFails(d, key));

  const r = await joinStore(storeId, { customerId: user.customerId, name: user.name, phone: user.phone }, String(b.data.pin));
  if (!r.ok) return fail(r.error ?? "Could not join this shop", 422);
  return json({ ok: true, stores: await storesOfCustomer(user.customerId) });
}
