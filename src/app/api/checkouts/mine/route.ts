import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { fail, json } from "@/lib/auth/http";
import { openCheckoutsFor } from "@/lib/live/server-store";

/** GET → the signed-in customer's open payment requests (QRs the shop addressed to them), so they can pay remotely. */
export async function GET(req: Request) {
  await connection();
  const s = await getSession(req);
  if (!s?.customerId) return fail("Please sign in", 401);
  return json({ ok: true, requests: await openCheckoutsFor(s.customerId) });
}
