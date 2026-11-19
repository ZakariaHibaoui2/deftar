"use client";

import { api } from "./auth-client";

/**
 * What this phone remembers about fingerprint sign-in, one entry per account (no secret: which account and its key
 * id). Two people sharing a phone (the owner and a friend) each get their own passkey and their own button.
 */
export type SavedPasskey = { id: string; uid: string; name: string; role: "customer" | "shop" };
const KEY = "dafter-passkeys";
const OLD_KEY = "dafter-passkey"; // before: a single account per phone

const toBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const toB64u = (b: ArrayBuffer | null) => (b ? btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "");

const valid = (v: unknown): v is SavedPasskey => !!v && typeof v === "object" && typeof (v as SavedPasskey).id === "string" && typeof (v as SavedPasskey).uid === "string";
/** Every account that turned fingerprint sign-in on, on this phone (most recent first). */
export function savedPasskeys(): SavedPasskey[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    const out: SavedPasskey[] = Array.isArray(list) ? list.filter(valid) : [];
    const old = JSON.parse(localStorage.getItem(OLD_KEY) || "null");
    if (valid(old) && !out.some((x) => x.uid === old.uid)) { out.push(old); localStorage.setItem(KEY, JSON.stringify(out)); }
    if (old) localStorage.removeItem(OLD_KEY);
    return out;
  } catch { return []; }
}
function store(list: SavedPasskey[]) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignore */ } }
/** Forget one account's fingerprint on this phone (or every account's, with no uid). */
export function forgetPasskey(uid?: string) {
  if (!uid) { try { localStorage.removeItem(KEY); localStorage.removeItem(OLD_KEY); } catch { /* ignore */ } return; }
  store(savedPasskeys().filter((x) => x.uid !== uid));
}

/** The phone has a fingerprint / face sensor the browser can use (needs https, or localhost). */
export async function fingerprintAvailable(): Promise<boolean> {
  try {
    return typeof window !== "undefined" && window.isSecureContext && !!window.PublicKeyCredential &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch { return false; }
}

/** After a sign-in: create this phone's key (asks for the fingerprint once) and link it to the account. */
export async function registerFingerprint(who: { uid: string; name: string; role: "customer" | "shop" }): Promise<{ ok: boolean; error?: string }> {
  const o = await api<{ token: string; options: { challenge: string; rp: { id: string; name: string }; user: { id: string; name: string; displayName: string }; excludeCredentials: string[] } }>("/api/auth/passkey", { action: "register-options" });
  if (!o.ok) return { ok: false, error: o.error };
  let cred: PublicKeyCredential | null;
  try {
    cred = (await navigator.credentials.create({
      publicKey: {
        challenge: toBytes(o.options.challenge),
        rp: o.options.rp,
        user: { id: toBytes(o.options.user.id), name: o.options.user.name, displayName: o.options.user.displayName },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
        excludeCredentials: o.options.excludeCredentials.map((id) => ({ type: "public-key" as const, id: toBytes(id) })),
        attestation: "none",
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;
  } catch { return { ok: false, error: "Fingerprint wasn't set up" }; }
  if (!cred) return { ok: false, error: "Fingerprint wasn't set up" };
  const res = cred.response as AuthenticatorAttestationResponse;
  const r = await api("/api/auth/passkey", {
    action: "register", token: o.token, id: cred.id,
    clientDataJSON: toB64u(res.clientDataJSON), authenticatorData: toB64u(res.getAuthenticatorData()),
    publicKey: toB64u(res.getPublicKey()), alg: res.getPublicKeyAlgorithm(),
  });
  if (r.ok) store([{ id: cred.id, ...who }, ...savedPasskeys().filter((x) => x.uid !== who.uid)]);
  return r;
}

/** Sign in with the fingerprint as this account: the phone signs a fresh challenge with that account's key only. */
export async function signInWithFingerprint(saved?: SavedPasskey): Promise<{ ok: boolean; error?: string; shop?: boolean; customerId?: string | null }> {
  const o = await api<{ token: string; options: { challenge: string; rpId: string } }>("/api/auth/passkey", { action: "login-options" });
  if (!o.ok) return { ok: false, error: o.error };
  let cred: PublicKeyCredential | null;
  try {
    cred = (await navigator.credentials.get({
      publicKey: {
        challenge: toBytes(o.options.challenge), rpId: o.options.rpId, userVerification: "required", timeout: 60000,
        allowCredentials: saved ? [{ type: "public-key", id: toBytes(saved.id) }] : [],
      },
    })) as PublicKeyCredential | null;
  } catch { return { ok: false, error: "Fingerprint not recognised" }; }
  if (!cred) return { ok: false, error: "Fingerprint not recognised" };
  const res = cred.response as AuthenticatorAssertionResponse;
  const r = await api<{ shop: boolean; customerId: string | null }>("/api/auth/passkey", {
    action: "login", token: o.token, id: cred.id,
    clientDataJSON: toB64u(res.clientDataJSON), authenticatorData: toB64u(res.authenticatorData), signature: toB64u(res.signature),
  });
  if (!r.ok && /isn't linked/.test(r.error ?? "")) forgetPasskey(saved?.uid);
  return r;
}
