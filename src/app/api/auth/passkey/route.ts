import { enableSmsForPhoneAccount } from "@/lib/notify/service";
import { signToken, verifyToken } from "@/lib/auth/core";
import { currentUser, staffFlags } from "@/lib/auth/flows";
import { body, fail, json, sameOrigin } from "@/lib/auth/http";
import { getSession, secret, sessionCookie } from "@/lib/auth/session";
import { mutate, read, toPublic } from "@/lib/auth/store";
import { newChallenge, relyingParty, verifyAssertion, verifyRegistration, type Passkey } from "@/lib/auth/passkey";
import { storeOfOwner } from "@/lib/live/server-store";
import { mail } from "@/lib/notify/hooks";

const TTL = 3 * 60_000;
type Challenge = { purpose: "pk-reg" | "pk-login"; challenge: string; uid?: string; exp: number };

/**
 * Fingerprint sign-in (passkeys). POST {action}:
 *   "register-options" (signed in) → challenge for this phone to create its key
 *   "register" {token, id, clientDataJSON, authenticatorData, publicKey, alg} → key saved on the account
 *   "login-options" → challenge to sign
 *   "login" {token, id, clientDataJSON, authenticatorData, signature} → signed in (no phone code, no PIN)
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("Cross-site request refused", 403);
  const b = await body(req);
  if ("res" in b) return b.res;
  const d = b.data;
  const rp = relyingParty(req);
  const key = await secret();

  if (d.action === "register-options") {
    const { user } = await currentUser(req);
    if (!user) return fail("Please sign in", 401);
    const challenge = newChallenge();
    return json({
      ok: true,
      token: signToken({ purpose: "pk-reg", challenge, uid: user.id, exp: Date.now() + TTL }, key),
      options: {
        challenge, rp: { id: rp.rpId, name: "Deftar" },
        user: { id: Buffer.from(user.id).toString("base64url"), name: user.email || user.phone || user.name, displayName: user.name },
        excludeCredentials: (user.passkeys ?? []).map((p) => p.id),
      },
    });
  }

  if (d.action === "register") {
    const { user } = await currentUser(req);
    const tok = verifyToken<Challenge>(d.token, key, Date.now());
    if (!user || !tok || tok.purpose !== "pk-reg" || tok.uid !== user.id) return fail("This request expired. Try again.", 401);
    if (typeof d.id !== "string" || d.id.length < 16 || d.id.length > 1400) return fail("Bad response");
    const r = verifyRegistration({ clientDataJSON: d.clientDataJSON, authenticatorData: d.authenticatorData, publicKey: d.publicKey, alg: d.alg }, tok.challenge, rp);
    if (!r.ok) return fail(r.error, 400);
    await mutate((data, now) => {
      const u = data.users.find((x) => x.id === user.id);
      if (!u) return;
      const pk: Passkey = { id: d.id as string, publicKey: r.publicKey, alg: r.alg, counter: r.counter, createdAt: now };
      u.passkeys = [...(u.passkeys ?? []).filter((p) => p.id !== pk.id), pk].slice(-5);
    });
    mail({ uid: user.id }, "security", { what: "signin", detail: "fingerprint sign-in turned on", at: Date.now() }, `pk-reg:${user.id}:${Date.now()}`);
    return json({ ok: true });
  }

  if (d.action === "login-options") {
    const challenge = newChallenge();
    return json({ ok: true, token: signToken({ purpose: "pk-login", challenge, exp: Date.now() + TTL }, key), options: { challenge, rpId: rp.rpId } });
  }

  if (d.action === "login") {
    const tok = verifyToken<Challenge>(d.token, key, Date.now());
    if (!tok || tok.purpose !== "pk-login") return fail("This request expired. Try again.", 401);
    const users = (await read()).users;
    const user = users.find((u) => (u.passkeys ?? []).some((p) => p.id === d.id) && (u.phoneVerified || u.emailVerified));
    const pk = user?.passkeys?.find((p) => p.id === d.id);
    if (!user || !pk) return fail("This fingerprint isn't linked to a Deftar account on this phone. Sign in with your code.", 404);
    const r = verifyAssertion({ clientDataJSON: d.clientDataJSON, authenticatorData: d.authenticatorData, signature: d.signature }, pk, tok.challenge, rp);
    if (!r.ok) return fail(r.error, 401);
    await mutate((data, now) => {
      const p = data.users.find((x) => x.id === user.id)?.passkeys?.find((x) => x.id === pk.id);
      if (p) { p.counter = r.counter; p.lastUsedAt = now; }
    });
    mail({ uid: user.id }, "security", { what: "signin", detail: "fingerprint", at: Date.now() }, `signin:${user.id}:${Date.now()}`);
    if (user.phoneVerified) enableSmsForPhoneAccount(user.customerId, user.phone, user.lang ?? "ar");
    const cookie = await sessionCookie(req, { ...staffFlags(await getSession(req)), uid: user.id, customerId: user.customerId }, { method: "passkey" });
    return json({ ok: true, user: toPublic(user), shop: !!(await storeOfOwner(user.id)), customerId: user.customerId ?? null }, 200, cookie);
  }

  return fail("Unknown action");
}
