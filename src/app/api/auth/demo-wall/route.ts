import { body, fail, json } from "@/lib/auth/http";
import { sessionCookie } from "@/lib/auth/session";

/** POST {} → judges' projector: Fatima + shop + admin on one device. Turn off with DAFTER_DISABLE_DEMO_WALL=1. */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  if (process.env.DAFTER_DISABLE_DEMO_WALL === "1") return fail("Demo wall is turned off", 403);
  const cookie = await sessionCookie(req, { customerId: "c-fatima", shop: true, admin: true, demoWall: true });
  return json({ ok: true, user: null, customerId: "c-fatima", shop: true, admin: true }, 200, cookie);
}
