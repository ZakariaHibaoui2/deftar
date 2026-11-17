import { connection } from "next/server";
import { sameOrigin } from "@/lib/auth/http";
import { getSession, type Session } from "@/lib/auth/session";
import type { Action } from "@/lib/live/model";
import { dispatch, entryOwner, validate } from "@/lib/live/server-store";
import { read as readAuth } from "@/lib/auth/store";

/** DAFTER_SHOP_OWNERS (comma-separated emails / +212 phones) limits who may open the store. Empty = any verified account. */
async function mayOpenShop(uid: string) {
  const allow = (process.env.DAFTER_SHOP_OWNERS ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!allow.length) return true;
  const u = (await readAuth()).users.find((x) => x.id === uid);
  return !!u && ((!!u.email && u.emailVerified && allow.includes(u.email.toLowerCase())) || (!!u.phone && u.phoneVerified && allow.includes(u.phone)));
}

const hits = new Map<string, number[]>();

type Verdict = "ok" | "signin" | "forbidden";

/** Who may do what: customers act on their own tab, the shop runs the till, admins run the console. */
async function authorize(a: Action, s: Session | null): Promise<Verdict> {
  const asCustomer = async (customerId: string | undefined): Promise<Verdict> => {
    if (!s?.customerId) return s ? "forbidden" : "signin";
    return customerId && customerId === s.customerId ? "ok" : "forbidden";
  };
  const asRole = (role: "shop" | "admin"): Verdict => (!s ? "signin" : s[role] ? "ok" : "forbidden");

  switch (a.type) {
    case "sign":
    case "reject":
      return asCustomer(await entryOwner(a.entryId));
    case "topUp":
    case "payCheckout":
      return asCustomer(a.customerId);
    case "pay":
      // a relative paying a family tab acts as themself (the model checks the family link)
      return a.method === "qr" || a.method === "wallet" ? asCustomer(a.payer ?? a.customerId) : asRole("shop");
    case "grantConsent":
    case "revokeConsent":
      return asCustomer(a.customerId);
    case "addCredit":
    case "createCheckout":
    case "setLimit":
    case "sync":
      return s?.admin ? "ok" : asRole("shop");
    case "addCustomer":
    case "acceptOffer":
      return asRole("shop");
    case "simulateFraud":
    case "resolveFraud":
      return asRole("admin");
    case "openShop":
      // any verified account may open the store while it has no owner (or only the listed owners: DAFTER_SHOP_OWNERS)
      return !s?.uid ? "signin" : (await mayOpenShop(s.uid)) ? "ok" : "forbidden";
    case "saveItem":
    case "deleteItem":
      // only the store owner manages the store's items (not the admin console)
      return asRole("shop");
    default:
      return "forbidden";
  }
}

export async function POST(req: Request) {
  await connection();
  if (!sameOrigin(req)) return Response.json({ ok: false, error: "Cross-site request refused" }, { status: 403 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10_000);
  if (recent.length >= 40) return Response.json({ ok: false, error: "Too many actions, slow down" }, { status: 429 });
  hits.set(ip, [...recent, now]);

  let body: unknown;
  try { body = await req.json(); } catch { return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 }); }
  const action = (body as { action?: unknown })?.action;
  if (!validate(action)) return Response.json({ ok: false, error: "Invalid action" }, { status: 400 });

  const verdict = await authorize(action, await getSession(req));
  if (verdict === "signin") return Response.json({ ok: false, error: "Please sign in" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (verdict === "forbidden") return Response.json({ ok: false, error: "Not allowed for this account" }, { status: 403, headers: { "Cache-Control": "no-store" } });

  const session = await getSession(req);
  // the owner is always the signed-in account, never what the client sends
  const res = await dispatch(action.type === "openShop" ? { ...action, ownerUid: session?.uid ?? "" } : action);
  return Response.json(res.ok ? { ok: true, state: res.state } : { ok: false, error: res.error }, { status: res.ok ? 200 : 422, headers: { "Cache-Control": "no-store" } });
}
