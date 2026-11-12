import { body, json } from "@/lib/auth/http";
import { clearCookie, getSession, sessionCookie } from "@/lib/auth/session";

/** POST {scope: "all"|"customer"|"staff"} (default all). */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const scope = b.data.scope === "customer" || b.data.scope === "staff" ? b.data.scope : "all";
  const s = await getSession(req);
  if (!s || scope === "all") return json({ ok: true }, 200, clearCookie(req));
  const next = scope === "customer" ? { shop: s.shop, admin: s.admin } : { uid: s.uid, customerId: s.customerId };
  return json({ ok: true }, 200, await sessionCookie(req, next));
}
