import { snapshot, storeOfOwner } from "@/lib/live/server-store";
import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { fail, json } from "@/lib/auth/http";
import { listNotifications, tick } from "@/lib/notify/service";
import { notifyConfig } from "@/lib/notify/providers";

/** GET → the notifications table with each message's status history. Shop/admin see all, a customer sees their own. */
export async function GET(req: Request) {
  await connection();
  const s = await getSession(req);
  if (!s) return fail("Please sign in", 401);
  await tick(); // also nudges the queue
  // a shop owner (shop app or their console) sees their own customers only; the server-wide test admin sees all
  let items = s.customerId && !s.shop ? listNotifications({ customerId: s.customerId, limit: 30 }) : s.shop || s.admin ? listNotifications({ limit: 500 }) : [];
  if (s.shop) {
    const own = await storeOfOwner(s.uid);
    const mine = new Set(own ? (await snapshot(own)).state.customers.map((c) => c.id) : []);
    // plus the owner's own account emails (recorded under their account id)
    items = items.filter((m) => mine.has(String(m.customerId)) || m.customerId === s.uid);
  }
  items = items.slice(0, 100);
  const c = notifyConfig();
  return json({ ok: true, dryRun: c.dryRun, whatsappConfigured: !!(c.wa.token && c.wa.phoneNumberId), smsProvider: c.sms.provider, items });
}
