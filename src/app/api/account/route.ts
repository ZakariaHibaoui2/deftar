import { verifyPin } from "@/lib/auth/core";
import { clearFails, currentUser, lockError, recordFail } from "@/lib/auth/flows";
import { body, fail, json, sameOrigin } from "@/lib/auth/http";
import { clearCookie } from "@/lib/auth/session";
import { mutate, read } from "@/lib/auth/store";
import { accountHolds, eraseFromLedgers } from "@/lib/live/server-store";
import { forgetNotifications, sendEmailNow } from "@/lib/notify/service";
import { deleteShopDocs } from "@/lib/shop-docs/storage";

/** GET → can this account be deleted now? (no money owed, nothing to sign, no money held) and, if not, why. */
export async function GET(req: Request) {
  const { user } = await currentUser(req);
  if (!user) return fail("Please sign in", 401);
  const holds = await accountHolds(user);
  return json({ ok: true, canDelete: holds.length === 0, holds });
}

/**
 * POST {action: "delete", pin} → deletes the signed-in account (customer or shop owner) when nothing financial
 * is open. The PIN confirms it's really them. Shops keep their settled records (anonymised); an owner's shop closes.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Cross-site request refused", 403);
  const b = await body(req);
  if ("res" in b) return b.res;
  if (b.data.action !== "delete") return fail("Unknown action");
  const { user } = await currentUser(req);
  if (!user) return fail("Please sign in", 401);

  const key = `pin:${user.id}`;
  const locked = lockError(await read(), key, Date.now());
  if (locked) return fail(locked, 429);
  if (!verifyPin(b.data.pin, user.pinHash, user.pinSalt)) return fail((await mutate((d, now) => recordFail(d, key, now))), 401);
  await mutate((d) => clearFails(d, key));

  const holds = await accountHolds(user);
  if (holds.length) return json({ ok: false, error: "Settle these first", holds }, 409);

  // a last email to confirm it (sent now: the address is gone right after)
  if (user.email && user.emailVerified) {
    try { await sendEmailNow(user.email, "security", { what: "account_deleted", at: Date.now() }, user.lang ?? "ar"); } catch { /* best effort */ }
  }
  await eraseFromLedgers(user);
  await deleteShopDocs(user.id);
  forgetNotifications([user.customerId ?? "", user.id]);
  await mutate((d) => {
    d.users = d.users.filter((u) => u.id !== user.id);
    for (const k of Object.keys(d.locks)) if (k.includes(user.id)) delete d.locks[k];
  });
  return json({ ok: true, deleted: true }, 200, clearCookie(req));
}
