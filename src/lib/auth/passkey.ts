import "server-only";
import { createHash, createPublicKey, randomBytes, verify } from "node:crypto";

/**
 * Fingerprint / face sign-in with passkeys (WebAuthn), verified with Node's own crypto (no extra package).
 * The fingerprint never leaves the phone: the phone's secure chip signs a fresh server challenge with a key that
 * only it holds; the server stores the matching public key and checks the signature.
 */
export type Passkey = { id: string; publicKey: string; alg: number; counter: number; createdAt: number; lastUsedAt?: number };

export const b64u = (b: Buffer | Uint8Array) => Buffer.from(b).toString("base64url");
export const fromB64u = (s: unknown) => (typeof s === "string" && s.length < 20000 ? Buffer.from(s, "base64url") : Buffer.alloc(0));
export const newChallenge = () => b64u(randomBytes(32));
const sha256 = (b: Buffer | string) => createHash("sha256").update(b).digest();

/** The site the passkey belongs to (rpId) and the page origin the phone must report, taken from the request. */
export function relyingParty(req: Request): { rpId: string; origin: string } {
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host).split(",")[0].trim();
  const hostname = host.replace(/:\d+$/, "");
  const local = hostname === "localhost" || hostname === "127.0.0.1";
  const proto = (req.headers.get("x-forwarded-proto") || (local ? "http" : "https")).split(",")[0].trim();
  return { rpId: hostname, origin: `${proto}://${host}` };
}

type ClientData = { type: string; challenge: string; origin: string };

function checkClientData(raw: Buffer, type: "webauthn.create" | "webauthn.get", challenge: string, origin: string): string | null {
  let c: ClientData;
  try { c = JSON.parse(raw.toString("utf8")); } catch { return "Bad response"; }
  if (c.type !== type) return "Bad response";
  if (c.challenge !== challenge) return "This request expired. Try again.";
  if (c.origin !== origin) return "Wrong site";
  return null;
}

/** authenticatorData: rpIdHash (32) | flags (1) | signCount (4) | … ; UP = 0x01 (touched), UV = 0x04 (fingerprint/face/PIN). */
function checkAuthData(authData: Buffer, rpId: string): { counter: number } | string {
  if (authData.length < 37) return "Bad response";
  if (!authData.subarray(0, 32).equals(sha256(rpId))) return "Wrong site";
  const flags = authData[32];
  if (!(flags & 0x01) || !(flags & 0x04)) return "Your fingerprint wasn't checked";
  return { counter: authData.readUInt32BE(33) };
}

/** Registration: the browser gives the public key directly (AuthenticatorAttestationResponse.getPublicKey()). */
export function verifyRegistration(input: { clientDataJSON: unknown; authenticatorData: unknown; publicKey: unknown; alg: unknown }, challenge: string, rp: { rpId: string; origin: string }):
  { ok: true; publicKey: string; alg: number; counter: number } | { ok: false; error: string } {
  const err = checkClientData(fromB64u(input.clientDataJSON), "webauthn.create", challenge, rp.origin);
  if (err) return { ok: false, error: err };
  const ad = checkAuthData(fromB64u(input.authenticatorData), rp.rpId);
  if (typeof ad === "string") return { ok: false, error: ad };
  const alg = Number(input.alg);
  if (alg !== -7 && alg !== -257) return { ok: false, error: "This phone's key type isn't supported" };
  const spki = fromB64u(input.publicKey);
  try { createPublicKey({ key: spki, format: "der", type: "spki" }); } catch { return { ok: false, error: "Bad key" }; }
  return { ok: true, publicKey: b64u(spki), alg, counter: ad.counter };
}

/** Sign-in: the phone signed authenticatorData | SHA-256(clientDataJSON) with the stored key. */
export function verifyAssertion(input: { clientDataJSON: unknown; authenticatorData: unknown; signature: unknown }, key: Passkey, challenge: string, rp: { rpId: string; origin: string }):
  { ok: true; counter: number } | { ok: false; error: string } {
  const clientData = fromB64u(input.clientDataJSON);
  const err = checkClientData(clientData, "webauthn.get", challenge, rp.origin);
  if (err) return { ok: false, error: err };
  const authData = fromB64u(input.authenticatorData);
  const ad = checkAuthData(authData, rp.rpId);
  if (typeof ad === "string") return { ok: false, error: ad };
  // a counter that goes backwards means a cloned key
  if (ad.counter > 0 && key.counter > 0 && ad.counter <= key.counter) return { ok: false, error: "This key was used elsewhere. Sign in with your code." };
  const pub = createPublicKey({ key: fromB64u(key.publicKey), format: "der", type: "spki" });
  const data = Buffer.concat([authData, sha256(clientData)]);
  const good = key.alg === -7
    ? verify("sha256", data, { key: pub, dsaEncoding: "der" }, fromB64u(input.signature))
    : verify("sha256", data, pub, fromB64u(input.signature));
  return good ? { ok: true, counter: ad.counter } : { ok: false, error: "Fingerprint not recognised" };
}
