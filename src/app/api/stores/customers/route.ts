import { detectChannel, normalizeTarget } from "@/lib/auth/core";
import { rateLimit as accountLimit } from "@/lib/rate-limit";
import { body, fail, json, sameOrigin } from "@/lib/auth/http";
import { getSession } from "@/lib/auth/session";
import { counterOf, findByTarget, read } from "@/lib/auth/store";
import { dispatch, joinStore, storeName, storeOfOwner } from "@/lib/live/server-store";
import { mail } from "@/lib/notify/hooks";
import { sendSms } from "@/lib/notify/providers";

/**
 * POST {contact, limit} → the shop owner adds a registered Deftar customer to their shop, found by the phone
 * or email of their account. The shop appears in the customer's app right away, and they're told by email or SMS.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Cross-site request refused", 403);
  const b = await body(req);
  if ("res" in b) return b.res;
  const session = await getSession(req);
  if (!session?.shop || !session.uid) return fail("Please sign in", 401);
  const storeId = await storeOfOwner(session.uid);
  if (!storeId) return fail("Open your shop first", 403);
  const over = accountLimit("addCustomer", session.uid);
  if (over) return fail(over, 429);

  const channel = detectChannel(b.data.contact);
  const target = channel ? normalizeTarget(channel, b.data.contact) : null;
  if (!channel || !target) return fail("Enter the customer's phone number or email");
  const all = await read();
  // a Close Elder karné is also found by the elder's own (verified) phone
  const user = findByTarget(all, channel, target) ?? (channel === "phone" ? all.users.find((u) => u.accountType === "CLOSE_ELDER" && u.elderPhone === target && u.elderPhoneVerifiedAt) : undefined);
  if (!user || !user.customerId || !(user.emailVerified || user.phoneVerified)) return fail("No Deftar customer with this phone or email. Ask them to sign up on Deftar first.", 404);
  if (user.id === session.uid) return fail("You can't add yourself as a customer", 422);

  const limit = Number(b.data.limit);
  const r = await joinStore(storeId, { ...user, customerId: user.customerId, counter: counterOf(user) }, "");
  if (!r.ok) return fail(r.error ?? "Couldn't add", 422);
  if (Number.isFinite(limit) && limit > 0) await dispatch(storeId, { type: "setLimit", customerId: user.customerId, limit });
  // tell the customer right away: email if they have one, otherwise a text message to their verified phone
  if (!r.already) {
    const shop = await storeName(storeId);
    const lang = user.lang === "fr" || user.lang === "en" ? user.lang : "ar";
    if (user.email && user.emailVerified) mail({ uid: user.id }, "shop_joined", { shop, name: user.name, balance: 0 }, `shop_joined:${storeId}:${user.id}`, lang);
    else if (user.phone && user.phoneVerified) {
      const url = (process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
      const text = lang === "fr" ? `Deftar : ${shop} t'a ajouté comme client. Ouvre l'app pour voir ton carnet. ${url}`
        : lang === "en" ? `Deftar: ${shop} added you as a customer. Open the app to see your karné. ${url}`
        : `Deftar: ${shop} زادك كزبون. حل التطبيق باش تشوف الكارني ديالك. ${url}`;
      void sendSms(user.phone, text.trim()).catch(() => {});
    }
  }
  return json({ ok: true, customerId: user.customerId, name: user.accountType === "CLOSE_ELDER" && user.elderName ? user.elderName : user.name });
}
