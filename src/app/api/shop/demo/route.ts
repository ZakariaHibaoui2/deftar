import { body, fail, json, sameOrigin } from "@/lib/auth/http";
import { currentUser } from "@/lib/auth/flows";
import { shopDemo, storeOfOwner } from "@/lib/live/server-store";

/** GET → is the demo data in this owner's shop. POST {action: "fill" | "clear"} → adds a month of demo life, or removes it. */
export async function GET(req: Request) {
  const { user } = await currentUser(req);
  const store = user ? await storeOfOwner(user.id) : undefined;
  if (!store) return fail("Shop owners only", 403);
  return json(await shopDemo(store, "status"));
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Cross-site request refused", 403);
  const b = await body(req);
  if ("res" in b) return b.res;
  const { user } = await currentUser(req);
  const store = user ? await storeOfOwner(user.id) : undefined;
  if (!store) return fail("Shop owners only", 403);
  if (b.data.action !== "fill" && b.data.action !== "clear") return fail("Unknown action");
  const r = await shopDemo(store, b.data.action);
  return json(r, r.ok ? 200 : 409);
}
