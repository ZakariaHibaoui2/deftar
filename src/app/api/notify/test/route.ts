import { getSession } from "@/lib/auth/session";
import { body, fail, json, rateLimit } from "@/lib/auth/http";
import { notifyEvent } from "@/lib/notify/hooks";
import { snapshot } from "@/lib/live/server-store";
import { scopedStore } from "@/lib/live/store-context";

/** POST → sends the signed-in customer a real "payment reminder" on their channel (max 3 a minute). */
export async function POST(req: Request) {
  const limited = rateLimit(req, "notify-test", 3, 60_000);
  if (limited) return limited;
  const b = await body(req, "notify");
  if ("res" in b) return b.res;
  const s = await getSession(req);
  if (!s?.customerId) return fail("Please sign in", 401);
  const snap = await snapshot(await scopedStore(req, s));
  const r = notifyEvent(snap.state, s.customerId, "payment_reminder", `test:${s.customerId}:${Date.now()}`);
  if (r.queued) return json({ ok: true, ...r });
  return fail(r.reason === "type-off" ? "Reminders are switched off in your settings" : "Switch on WhatsApp or SMS first", 409, { reason: r.reason });
}
