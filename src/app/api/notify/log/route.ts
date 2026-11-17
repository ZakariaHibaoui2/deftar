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
  const items = s.shop || s.admin ? listNotifications({ limit: 100 }) : s.customerId ? listNotifications({ customerId: s.customerId, limit: 30 }) : [];
  const c = notifyConfig();
  return json({ ok: true, dryRun: c.dryRun, whatsappConfigured: !!(c.wa.token && c.wa.phoneNumberId), smsProvider: c.sms.provider, items });
}
