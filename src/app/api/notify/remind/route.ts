import { getSession } from "@/lib/auth/session";
import { rateLimit as accountLimit } from "@/lib/rate-limit";
import { body, fail, json } from "@/lib/auth/http";
import { notifyEvent } from "@/lib/notify/hooks";
import { snapshot } from "@/lib/live/server-store";
import { scopedStore } from "@/lib/live/store-context";

const WHY = {
  duplicate: "A reminder already went out today",
  "no-channel": "This customer hasn't switched on WhatsApp or SMS",
  "no-phone": "This customer hasn't switched on WhatsApp or SMS",
  "type-off": "This customer switched reminders off",
} as const;

/** POST {customerId} (shop) → payment reminder on the customer's channel. One per customer per day (idempotency key). */
export async function POST(req: Request) {
  const b = await body(req, "notify");
  if ("res" in b) return b.res;
  const s = await getSession(req);
  if (!s) return fail("Please sign in", 401);
  if (!s.shop && !s.admin) return fail("Not allowed for this account", 403);
  const over = s.uid && !s.admin ? accountLimit("remind", s.uid) : null;
  if (over) return fail(over, 429);
  const customerId = String(b.data.customerId ?? "");
  const snap = await snapshot(await scopedStore(req, s));
  if (!snap.state.customers.some((c) => c.id === customerId)) return fail("Unknown customer", 404);
  const day = new Date().toISOString().slice(0, 10);
  const r = notifyEvent(snap.state, customerId, "payment_reminder", `payment_reminder:${customerId}:${day}`);
  if (r.queued) return json({ ok: true, ...r });
  return fail(WHY[r.reason], 409, { reason: r.reason });
}
