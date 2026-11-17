import { randomBytes } from "node:crypto";
import { getSession } from "@/lib/auth/session";
import { body, fail, json } from "@/lib/auth/http";
import { checkoutById, dispatch, validate } from "@/lib/live/server-store";

export async function POST(req: Request) {
  const session = await getSession(req);
  if (!session?.shop && !session?.admin) return fail("Please sign in", 401);
  const b = await body(req);
  if ("res" in b) return b.res;
  const id = randomBytes(24).toString("hex");
  const action = { type: "createCheckout", id, lines: b.data.lines, customerId: typeof b.data.customerId === "string" ? b.data.customerId : undefined };
  if (!validate(action)) return fail("Check the item quantities and prices");
  const result = await dispatch(action);
  if (!result.ok) return fail(result.error || "Could not create checkout", 422);
  return json({ ok: true, checkout: await checkoutById(id) });
}
