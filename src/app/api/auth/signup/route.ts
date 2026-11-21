import { mail } from "@/lib/notify/hooks";
import { enableSmsForPhoneAccount } from "@/lib/notify/service";
import { hashPin, isPin, randomId, verifyToken, type Channel } from "@/lib/auth/core";
import { staffFlags } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { getSession, secret, sessionCookie } from "@/lib/auth/session";
import { findByTarget, mutate, toPublic, type User } from "@/lib/auth/store";
import type { ElderToken } from "@/lib/elder/otp";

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
  // Close Elder account: the elder's phone was verified first (elderToken); this account is the caregiver's
  let elder: ElderToken | null = null;
  if (b.data.elderToken !== undefined && b.data.elderToken !== "") {
    elder = verifyToken<ElderToken>(b.data.elderToken, await secret(), Date.now());
    if (!elder || elder.purpose !== "elder" || typeof elder.phone !== "string" || typeof elder.name !== "string") return fail("The elder's phone check expired. Start again.", 401);
    if (asOwner) return fail("A shop account can't manage an elder's karné", 422);
    if (tok.channel === "phone" && tok.target === elder.phone) return fail("Use your own phone or email, not the elder's", 422);
  }
  const relationship = typeof b.data.relationship === "string" ? b.data.relationship.trim().replace(/\s+/g, " ").slice(0, 30) : "";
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
      ...(elder ? { accountType: "CLOSE_ELDER" as const, elderName: elder.name, elderPhone: elder.phone, elderPhoneVerifiedAt: elder.verifiedAt, ...(relationship ? { relationship } : {}) } : {}),
      // the elder's code came as a WhatsApp test: purchases will be confirmed with the WhatsApp visual receipt + PIN
      ...(elder?.channel === "whatsapp" ? { verificationChannel: "WHATSAPP_VISUAL_PIN" as const, whatsappPhone: elder.phone, whatsappVerifiedAt: elder.verifiedAt } : {}),
    };
    d.users.push(user);
    return user;
  });
  if (!reserved) return fail("An account already uses this email or phone. Sign in instead.", 409);

  // a new customer starts with no shop: a shop appears in their list after their first purchase or credit with it
  // (the shop adds them by phone or email, or they pay the shop's QR)
  // signed up with a phone: karné updates arrive by SMS (an email account gets emails)
  if (tok.channel === "phone") enableSmsForPhoneAccount(customerId, tok.target, lang);
  // welcome email confirming the details saved on the account (sent when the account has a verified email)
  mail({ uid: reserved.id }, "welcome", { name, account: { contact: tok.target, contactKind: tok.channel === "phone" ? "phone" : "email", role: asOwner ? "shop" : "customer", lang, since: reserved.createdAt } }, `welcome:${reserved.id}`, lang);
  const cookie = await sessionCookie(req, { ...staffFlags(await getSession(req)), uid: reserved.id, customerId }, { method: "signup", pin: true });
  return json({ ok: true, user: toPublic(reserved) }, 200, cookie);
}
