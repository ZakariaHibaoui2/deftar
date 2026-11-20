import "server-only";
import { randomBytes } from "node:crypto";
import { fail } from "./http";
import type { Session } from "./session";
import type { AuthData, User } from "./store";

/** How a session was opened. Only "pin" and "signup" prove the person knows the PIN. */
export type SignInMethod = "pin" | "code" | "passkey" | "signup";

/** One signed-in device of an account (the cookie carries its id; removing it signs that device out). */
export type DeviceRecord = { sid: string; createdAt: number; lastSeenAt: number; method: SignInMethod; device: string };
/** Security history shown to the person: sign-ins and sign-outs of other devices. */
export type AuthEvent = { at: number; kind: "signin" | "signout_others" | "signout_device" | "pin_confirmed"; method?: SignInMethod; device?: string };

export const MAX_DEVICES = 8;
const MAX_EVENTS = 30;
/** A PIN confirmation covers money-moving and account-changing actions for this long. */
export const PIN_FRESH_MS = 10 * 60_000;

export const newSid = () => randomBytes(12).toString("base64url");

/** "iPhone · Safari", "Android · Chrome", "Windows · Edge"… from the User-Agent (nothing else is kept). */
export function deviceLabel(ua: string | null | undefined): string {
  const u = ua ?? "";
  const os = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /Mac OS X|Macintosh/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : "Device";
  const br = /Edg\//.test(u) ? "Edge" : /SamsungBrowser/.test(u) ? "Samsung Internet" : /OPR\//.test(u) ? "Opera" : /Firefox\//.test(u) ? "Firefox" : /CriOS|Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "Browser";
  return `${os} · ${br}`;
}

/** Records a new signed-in device (oldest beyond MAX_DEVICES is signed out) and the sign-in event. */
export function recordDevice(d: AuthData, uid: string, rec: DeviceRecord) {
  const u = d.users.find((x) => x.id === uid);
  if (!u) return;
  u.sessions = [rec, ...(u.sessions ?? []).filter((x) => x.sid !== rec.sid)].slice(0, MAX_DEVICES);
  logEvent(u, { at: rec.createdAt, kind: "signin", method: rec.method, device: rec.device });
}

export function logEvent(u: User, e: AuthEvent) {
  u.events = [e, ...(u.events ?? [])].slice(0, MAX_EVENTS);
}

/** Money-moving and account-changing actions need the PIN confirmed in the last 10 minutes. */
export function pinFresh(s: Session | null) {
  return !!s?.pinAt && Date.now() - s.pinAt < PIN_FRESH_MS;
}

/** The answer when a recent PIN is needed: the app asks for it and retries by itself. */
export function needPin() {
  return Response.json({ ok: false, needPin: true, error: "Confirm with your PIN" }, { status: 403, headers: { "Cache-Control": "no-store" } });
}
export { fail };
