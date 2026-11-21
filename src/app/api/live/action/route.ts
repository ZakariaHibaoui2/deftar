import { connection } from "next/server";
import { sameOrigin } from "@/lib/auth/http";
import { getSession, sessionCookie, type Session } from "@/lib/auth/session";
import type { Action } from "@/lib/live/model";
import { checkoutById, customerWithPin, dispatch, entryOwner, joinStore, openStore, storeOfOwner, validate } from "@/lib/live/server-store";
import { verifyPin } from "@/lib/auth/core";
import { storeForRequest } from "@/lib/live/store-context";
import { counterOf, read as readAuth } from "@/lib/auth/store";
import { needPin, pinFresh } from "@/lib/auth/devices";
import { rateLimit, type LimitName } from "@/lib/rate-limit";
import { sendCounterOtp } from "@/lib/elder/service";
import { randomInt } from "node:crypto";
import { amountText, smsOwner } from "@/lib/notify/hooks";

/** Money-moving or account-changing: needs the PIN confirmed on this device in the last 10 minutes. */
function needsPin(a: Action): boolean {
  switch (a.type) {
    case "topUp": case "grantConsent": case "acceptOffer": case "setLimit": case "setPayoutAccount": case "withdraw": return true;
    case "pay": case "payCheckout": return a.method === "wallet";
    default: return false;
  }
}
/** Actions that reach other people are counted per account. */
function limitOf(a: Action): LimitName | null {
  switch (a.type) {
    case "addCustomer": return "addCustomer";
    case "saveItem": return "saveItem";
    case "createCheckout": return "paymentRequest";
    case "addCredit": return a.offline ? null : "addCredit";
    default: return null;
  }
}

/** DAFTER_SHOP_OWNERS (comma-separated emails / +212 phones) limits who may open a shop. Empty = any verified account. */
async function mayOpenShop(uid: string) {
  const allow = (process.env.DAFTER_SHOP_OWNERS ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  if (!allow.length) return true;
  const u = (await readAuth()).users.find((x) => x.id === uid);
  return !!u && ((!!u.email && u.emailVerified && allow.includes(u.email.toLowerCase())) || (!!u.phone && u.phoneVerified && allow.includes(u.phone)));
}

const hits = new Map<string, number[]>();

type Verdict = "ok" | "signin" | "forbidden";

/** Actions only a shop owner runs, always on their own shop. */
const SHOP_ACTIONS = new Set<Action["type"]>(["addCredit", "createCheckout", "setLimit", "sync", "addCustomer", "acceptOffer", "saveItem", "deleteItem", "setPayoutAccount", "withdraw"]);

/** Who may do what: customers act on their own karné, each shop owner runs their own shop, admins run the console. */
async function authorize(a: Action, s: Session | null, storeId: string): Promise<Verdict> {
  const asCustomer = async (customerId: string | undefined): Promise<Verdict> => {
    if (!s?.customerId) return s ? "forbidden" : "signin";
    return customerId && customerId === s.customerId ? "ok" : "forbidden";
  };
  const asRole = (role: "shop" | "admin"): Verdict => (!s ? "signin" : s[role] ? "ok" : "forbidden");

  switch (a.type) {
    case "sign":
    case "reject":
      return asCustomer(await entryOwner(storeId, a.entryId));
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
    case "failPayout":
      return asRole("admin");
    case "setPayoutAccount":
    case "withdraw":
      // only the owner moves the shop's money out (not the admin console)
      return asRole("shop");
    case "openShop":
      // any verified account may open its own shop (or only the listed owners: DAFTER_SHOP_OWNERS)
      // (customer accounts have a karné, not a shop: they can't open one)
      return !s?.uid ? "signin" : s.customerId ? "forbidden" : (await mayOpenShop(s.uid)) ? "ok" : "forbidden";
    case "saveItem":
    case "deleteItem":
      // only the shop owner manages the shop's items (not the admin console)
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

  const session = await getSession(req);
  const noStore = { "Cache-Control": "no-store" };

  // opening a shop creates that account's own shop; the owner is always the signed-in account
  if (action.type === "openShop") {
    const verdict = await authorize(action, session, "");
    if (verdict !== "ok") return Response.json({ ok: false, error: verdict === "signin" ? "Please sign in" : "Not allowed for this account" }, { status: verdict === "signin" ? 401 : 403, headers: noStore });
    const res = await openStore(session!.uid!, action);
    // now a shop owner: the session is reissued with the shorter shop lifetime (7 days from sign-in)
    const headers = new Headers(noStore);
    if (res.ok) headers.append("Set-Cookie", await sessionCookie(req, { uid: session!.uid, customerId: session!.customerId, admin: session!.admin }, { keep: session }));
    return Response.json(res.ok ? { ok: true, state: res.state, storeId: res.storeId } : { ok: false, error: res.error }, { status: res.ok ? 200 : 422, headers });
  }

  // a shop owner's actions always land on their own shop, whatever the request says
  const own = await storeOfOwner(session?.uid);
  const shopSide = SHOP_ACTIONS.has(action.type) || (action.type === "pay" && action.method !== "qr" && action.method !== "wallet");
  // a payment QR belongs to the shop that made it
  const qrShop = action.type === "payCheckout" ? (await checkoutById(action.checkoutId))?.storeId : undefined;
  const storeId = qrShop ?? (shopSide && session?.shop && own ? own : await storeForRequest(req, session));
  if (!storeId) return Response.json({ ok: false, error: "No shop is open yet" }, { status: 404, headers: noStore });

  const verdict = await authorize(action, session, storeId);
  if (verdict === "signin") return Response.json({ ok: false, error: "Please sign in" }, { status: 401, headers: noStore });
  if (verdict === "forbidden") return Response.json({ ok: false, error: "Not allowed for this account" }, { status: 403, headers: noStore });
  if (needsPin(action) && session?.uid && !session.admin && !pinFresh(session)) return needPin();
  const limit = limitOf(action);
  const over = limit && session?.uid ? rateLimit(limit, session.uid) : null;
  if (over) return Response.json({ ok: false, error: over }, { status: 429, headers: noStore });

  let act: Action = action;
  const user = session?.uid ? (await readAuth()).users.find((u) => u.id === session.uid) : undefined;
  // paying a shop's QR from a shop you haven't joined yet opens your karné there first
  if (act.type === "payCheckout" && user?.customerId === act.customerId) {
    await joinStore(storeId, { ...user, customerId: act.customerId, counter: counterOf(user) }, "");
  }
  // only the server marks a karné as a Close Elder one (when the elder's caregiver account joins a shop)
  // (and how its purchases are confirmed at the counter: the account's choice, never the app's)
  if (act.type === "addCustomer" && (act.accountType || act.counter)) act = { ...act, accountType: undefined, counter: undefined };
  // one PIN for every shop: a PIN signature is checked against the account's PIN, then matched to this shop's karné
  if (act.type === "sign" && act.method === "pin" && user?.customerId && verifyPin(act.pin, user.pinHash, user.pinSalt)) {
    const karne = await customerWithPin(storeId, user.customerId);
    if (karne) act = { ...act, pin: karne.pin };
  }

  const res = await dispatch(storeId, act);
  // a purchase on a counter-confirmed karné (Close Elder, SMS or WhatsApp PIN): send the 4-digit code right away
  const creditId = act.type === "addCredit" ? act.id : undefined;
  const elderOtp = res.ok && creditId && res.state.entries.find((e) => e.id === creditId)?.status === "pending_elder_otp"
    ? await sendCounterOtp(storeId, creditId) : undefined;
  // cash pickup: a one-time code for the agent, shown once to the owner and texted to their phone (never kept in the shared ledger)
  const pickupCode = res.ok && act.type === "withdraw" && act.to === "agent" ? String(randomInt(10_000_000, 100_000_000)) : undefined;
  if (pickupCode && act.type === "withdraw") void smsOwner(user, "Deftar: your cash pickup code is {code}. Show it with your ID at any cash agent to collect {amount} DH. Never share it.", { code: pickupCode, amount: amountText(act.amount) });
  return Response.json(res.ok ? { ok: true, state: res.state, ...(elderOtp ? { elderOtp } : {}), ...(pickupCode ? { pickupCode } : {}) } : { ok: false, error: res.error }, { status: res.ok ? 200 : 422, headers: noStore });
}
