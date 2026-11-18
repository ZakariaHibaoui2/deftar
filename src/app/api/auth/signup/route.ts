import { mail } from "@/lib/notify/hooks";
import { hashPin, isPin, randomId, verifyToken, type Channel } from "@/lib/auth/core";
import { staffFlags } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { getSession, secret, sessionCookie } from "@/lib/auth/session";
import { findByTarget, mutate, toPublic, type User } from "@/lib/auth/store";
import { joinStore, storeExists, listStores } from "@/lib/live/server-store";

type SignupToken = { purpose: "signup"; channel: Channel; target: string; exp: number };

/**
 * POST {signupToken, name, pin, role?} → creates the user account (only after the phone/email code was verified) and signs in.
 * role "customer" (default) also opens their karné at the store; role "shop" is a store owner, who then opens the shop.
 */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const tok = verifyToken<SignupToken>(b.data.signupToken, await secret(), Date.now());
  if (!tok || tok.purpose !== "signup" || (tok.channel !== "email" && tok.channel !== "phone") || typeof tok.target !== "string") {
    return fail("Your verification expired. Start again.", 401);
  }
  const name = typeof b.data.name === "string" ? b.data.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 40) return fail("Enter your name (2 to 40 characters)");
  if (!isPin(b.data.pin)) return fail("Choose a 4-digit PIN");
  const pin = b.data.pin;

  const { hash, salt } = hashPin(pin);
  const asOwner = b.data.role === "shop";
  const lang = b.data.lang === "fr" || b.data.lang === "en" ? b.data.lang : "ar";
  const customerId = asOwner ? undefined : randomId("c-");
  // reserve the target first so two parallel signups with the same token cannot both win
  const reserved = await mutate((d, now) => {
    if (findByTarget(d, tok.channel, tok.target)) return null;
    const user: User = {
      id: randomId("u-", 8),
      name,
      ...(tok.channel === "email" ? { email: tok.target } : { phone: tok.target }),
      emailVerified: tok.channel === "email",
      phoneVerified: tok.channel === "phone",
      ...(customerId ? { customerId } : {}),
      lang,
      pinHash: hash,
      pinSalt: salt,
      cards: [],
      createdAt: now,
    };
    d.users.push(user);
    return user;
  });
  if (!reserved) return fail("An account already uses this email or phone. Sign in instead.", 409);

  // a new customer gets a karné in the shop they came from (?store / join QR), or in the only open shop;
  // with several shops and no choice yet, they pick their shops in the app
  const wanted = typeof b.data.store === "string" && (await storeExists(b.data.store)) ? b.data.store : undefined;
  const open = await listStores();
  const first = wanted ?? (open.length === 1 ? open[0].id : undefined);
  const live = customerId && first ? await joinStore(first, { customerId, name, phone: tok.channel === "phone" ? tok.target : undefined }, pin) : { ok: true as const, error: undefined };
  if (!live.ok) {
    await mutate((d) => { d.users = d.users.filter((u) => u.id !== reserved.id); });
    return fail(live.error ?? "Could not create your account", 422);
  }
  // welcome email confirming the details saved on the account (sent when the account has a verified email)
  mail({ uid: reserved.id }, "welcome", { name, account: { contact: tok.target, contactKind: tok.channel === "phone" ? "phone" : "email", role: asOwner ? "shop" : "customer", lang, since: reserved.createdAt } }, `welcome:${reserved.id}`, lang);
  const cookie = await sessionCookie(req, { ...staffFlags(await getSession(req)), uid: reserved.id, customerId });
  return json({ ok: true, user: toPublic(reserved) }, 200, cookie);
}
