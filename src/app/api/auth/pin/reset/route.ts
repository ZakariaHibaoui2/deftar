import { mail } from "@/lib/notify/hooks";
import { ensureCustomer, setCustomerPinServer } from "@/lib/live/server-store";
import { hashPin, isPin, verifyToken } from "@/lib/auth/core";
import { clearFails } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { secret } from "@/lib/auth/session";
import { mutate, toPublic, type User } from "@/lib/auth/store";

type ResetToken = { purpose: "pin_reset"; uid: string; exp: number };

/**
 * POST {resetToken, pin} → sets a new 4-digit PIN. The token comes from /api/auth/verify after a code
 * really reached the account's email/phone (10 minutes). Also updates the karné signing PIN, clears
 * PIN lockouts and emails a "PIN changed" security notice.
 */
export async function POST(req: Request) {
  const b = await body(req);
  if ("res" in b) return b.res;
  const tok = verifyToken<ResetToken>(b.data.resetToken, await secret(), Date.now());
  if (!tok || tok.purpose !== "pin_reset" || typeof tok.uid !== "string") return fail("This reset link expired. Ask for a new code.", 401);
  if (!isPin(b.data.pin)) return fail("Choose a 4-digit PIN");
  const pin = b.data.pin as string;
  const { hash, salt } = hashPin(pin);

  const user = await mutate((d) => {
    const u = d.users.find((x) => x.id === tok.uid);
    if (!u) return null;
    u.pinHash = hash;
    u.pinSalt = salt;
    clearFails(d, `pin:${u.id}`);
    return { ...u } as User;
  });
  if (!user) return fail("Account not found", 404);
  if (user.customerId) {
    await ensureCustomer(user, pin);
    await setCustomerPinServer(user.customerId, pin);
  }
  mail({ uid: user.id }, "security", { what: "pin_changed", detail: "PIN", at: Date.now() }, `pin:${user.id}:${Date.now()}`);
  return json({ ok: true, user: toPublic(user) });
}
