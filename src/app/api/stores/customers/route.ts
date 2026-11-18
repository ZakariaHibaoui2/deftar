import { detectChannel, normalizeTarget } from "@/lib/auth/core";
import { body, fail, json, sameOrigin } from "@/lib/auth/http";
import { getSession } from "@/lib/auth/session";
import { findByTarget, read } from "@/lib/auth/store";
import { dispatch, joinStore, storeOfOwner } from "@/lib/live/server-store";

/**
 * POST {contact, limit} → the shop owner adds a registered Dafter customer to their shop, found by the phone
 * or email of their account. The shop shows up in the customer's list after the first purchase or credit.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Cross-site request refused", 403);
  const b = await body(req);
  if ("res" in b) return b.res;
  const session = await getSession(req);
  if (!session?.shop || !session.uid) return fail("Please sign in", 401);
  const storeId = await storeOfOwner(session.uid);
  if (!storeId) return fail("Open your shop first", 403);

  const channel = detectChannel(b.data.contact);
  const target = channel ? normalizeTarget(channel, b.data.contact) : null;
  if (!channel || !target) return fail("Enter the customer's phone number or email");
  const user = findByTarget(await read(), channel, target);
  if (!user || !user.customerId || !(user.emailVerified || user.phoneVerified)) return fail("No Dafter customer with this phone or email. Ask them to sign up on Dafter first.", 404);
  if (user.id === session.uid) return fail("You can't add yourself as a customer", 422);

  const limit = Number(b.data.limit);
  const r = await joinStore(storeId, { customerId: user.customerId, name: user.name, phone: user.phone }, "");
  if (!r.ok) return fail(r.error ?? "Couldn't add", 422);
  if (Number.isFinite(limit) && limit > 0) await dispatch(storeId, { type: "setLimit", customerId: user.customerId, limit });
  return json({ ok: true, customerId: user.customerId, name: user.name });
}
