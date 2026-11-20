import { randomBytes } from "node:crypto";
import { rateLimit as accountLimit } from "@/lib/rate-limit";
import { getSession } from "@/lib/auth/session";
import { body, fail, json } from "@/lib/auth/http";
import { checkoutById, dispatch, storeOfOwner, validate } from "@/lib/live/server-store";
import { storeForRequest } from "@/lib/live/store-context";

export async function POST(req: Request) {
  const session = await getSession(req);
  if (!session?.shop && !session?.admin) return fail("Please sign in", 401);
  const over = session.uid && !session.admin ? accountLimit("paymentRequest", session.uid) : null;
  if (over) return fail(over, 429);
  const b = await body(req);
  if ("res" in b) return b.res;
  const id = randomBytes(24).toString("hex");
  const action = { type: "createCheckout", id, lines: b.data.lines, customerId: typeof b.data.customerId === "string" ? b.data.customerId : undefined };
  if (!validate(action)) return fail("Check the item quantities and prices");
  // the shop owner's own shop (the admin console uses the shop it is looking at)
  const storeId = session.shop ? await storeOfOwner(session.uid) : await storeForRequest(req, session);
  if (!storeId) return fail("No shop is open yet", 404);
  const result = await dispatch(storeId, action);
  if (!result.ok) return fail(result.error || "Could not create checkout", 422);
  return json({ ok: true, checkout: await checkoutById(id) });
}
