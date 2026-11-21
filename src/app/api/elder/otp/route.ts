import { connection } from "next/server";
import { body, fail, json } from "@/lib/auth/http";
import { getSession } from "@/lib/auth/session";
import { cancelCounterOtp, counterStatus, sendCounterOtp, verifyCounterOtp } from "@/lib/elder/service";
import { storeOfOwner } from "@/lib/live/server-store";

/**
 * Counter code for a purchase on a counter-confirmed karné (Close Elder SMS code, or WhatsApp visual receipt + PIN).
 * Shop owner only, always on their own shop.
 * POST {op: "status" | "verify" | "resend" | "sms" | "cancel", entryId, code?}   ("sms": send the code by SMS instead of WhatsApp)
 */
export async function POST(req: Request) {
  await connection();
  const b = await body(req, "elder-otp");
  if ("res" in b) return b.res;
  const session = await getSession(req);
  if (!session?.uid) return fail("Please sign in", 401);
  if (!session.shop) return fail("Not allowed for this account", 403);
  const storeId = await storeOfOwner(session.uid);
  if (!storeId) return fail("Open your shop first", 403);
  const entryId = typeof b.data.entryId === "string" && b.data.entryId.length <= 100 ? b.data.entryId : "";
  if (!entryId) return fail("Entry not found", 404);

  switch (b.data.op) {
    case "status": return json({ ok: true, ...(await counterStatus(storeId, entryId)) });
    case "resend": {
      const r = await sendCounterOtp(storeId, entryId, true);
      return json({ ok: !r.error, ...r });
    }
    case "sms": {
      const r = await sendCounterOtp(storeId, entryId, true, "sms");
      return json({ ok: !r.error, ...r });
    }
    case "cancel": return json({ ok: true, ...(await cancelCounterOtp(storeId, entryId)) });
    case "verify": {
      const r = await verifyCounterOtp(storeId, entryId, b.data.code);
      return json(r, r.ok ? 200 : 422);
    }
    default: return fail("Invalid action");
  }
}
