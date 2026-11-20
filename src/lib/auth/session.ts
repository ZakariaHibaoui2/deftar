import "server-only";
import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { SESSION_TTL_MS, SHOP_SESSION_TTL_MS, signToken, verifyToken } from "./core";
import { storeOfOwner } from "@/lib/live/server-store";
import { mutate, read as readAuth } from "./store";
import { deviceLabel, newSid, recordDevice, type SignInMethod } from "./devices";

export const COOKIE = "dafter_s";

/** `shop` is never stored in the cookie: it is true only while `uid` owns a shop (checked on every request). */
export type Session = {
  uid?: string; customerId?: string; shop?: boolean; admin?: boolean; exp: number;
  /** device id (listed on the account; removing it signs this device out) */
  sid?: string;
  /** when this sign-in happened */
  iat?: number;
  /** when the PIN was last confirmed on this device (sign-in with PIN, or a PIN check) */
  pinAt?: number;
};

const SECRET_FILE = path.join(process.env.DAFTER_DATA_DIR || path.join(process.cwd(), ".data"), "secret");
const g = globalThis as unknown as { __dafterSecret?: Promise<Buffer> };

/** DAFTER_SECRET, or a random 32-byte secret generated once and kept in .data/secret. Never sent to clients. */
export function secret(): Promise<Buffer> {
  if (!g.__dafterSecret) {
    g.__dafterSecret = (async () => {
      const env = process.env.DAFTER_SECRET;
      if (env && env.length >= 16) return Buffer.from(env, "utf8");
      if (env) console.warn("[dafter-auth] DAFTER_SECRET is shorter than 16 chars, ignoring it");
      try {
        const hex = (await fs.readFile(SECRET_FILE, "utf8")).trim();
        if (/^[0-9a-f]{64}$/.test(hex)) return Buffer.from(hex, "hex");
      } catch { /* first run */ }
      const key = randomBytes(32);
      await fs.mkdir(path.dirname(SECRET_FILE), { recursive: true });
      try {
        await fs.writeFile(SECRET_FILE, key.toString("hex"), { encoding: "utf8", mode: 0o600, flag: "wx" });
        return key;
      } catch {
        // another worker won the race: use its secret
        return Buffer.from((await fs.readFile(SECRET_FILE, "utf8")).trim(), "hex");
      }
    })();
    g.__dafterSecret.catch(() => { g.__dafterSecret = undefined; });
  }
  return g.__dafterSecret;
}

function cookieValue(req: Request, name: string): string | undefined {
  const header = req.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

export async function getSession(req: Request): Promise<Session | null> {
  const raw = cookieValue(req, COOKIE);
  if (!raw) return null;
  const s = verifyToken<Session>(raw, await secret(), Date.now());
  if (!s) return null;
  // the account must still exist and be verified: a cookie of a deleted account keeps nothing but staff flags
  let user = typeof s.uid === "string" ? (await readAuth()).users.find((u) => u.id === s.uid && (u.phoneVerified || u.emailVerified)) : undefined;
  const now = Date.now();
  const iat = typeof s.iat === "number" ? s.iat : s.exp - SESSION_TTL_MS;
  if (user) {
    // signed out from another device: the device id is no longer on the account, or the cookie predates
    // "sign out other devices"
    if (s.sid ? !(user.sessions ?? []).some((x) => x.sid === s.sid) : !!user.sessionsResetAt) user = undefined;
    else if (user.sessionsResetAt && iat < user.sessionsResetAt && !s.sid) user = undefined;
  }
  // shop owners: a week at most, whatever the cookie says
  if (user && now - iat > SHOP_SESSION_TTL_MS && (await storeOfOwner(user.id))) user = undefined;
  // a customer session only ever belongs to its own account's karné
  const customerId = user?.customerId && s.customerId === user.customerId ? user.customerId : undefined;
  // `shop` = this account owns a shop (each shop owner runs their own shop)
  const owner = !!user && !!(await storeOfOwner(user.id));
  return {
    exp: s.exp,
    ...(user ? { uid: user.id, sid: s.sid, iat, ...(typeof s.pinAt === "number" ? { pinAt: s.pinAt } : {}) } : {}),
    ...(customerId ? { customerId } : {}),
    ...(owner ? { shop: true } : {}),
    ...(s.admin === true ? { admin: true } : {}),
  };
}

export function isHttps(req: Request) {
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (proto) return proto === "https";
  try { return new URL(req.url).protocol === "https:"; } catch { return false; }
}

/**
 * Set-Cookie header value for a session. A new sign-in (`method`) gets a new device id, recorded on the account;
 * otherwise the current device keeps its id and sign-in time (`keep`). `pin: true` = the PIN was just confirmed.
 * Shop owners get 7 days, everyone else 60. Empty sessions clear the cookie.
 */
export async function sessionCookie(req: Request, s: Omit<Session, "exp">, opts: { method?: SignInMethod; pin?: boolean; keep?: Session | null } = {}): Promise<string> {
  const clean: Omit<Session, "exp"> = {};
  if (s.uid) clean.uid = s.uid;
  if (s.customerId) clean.customerId = s.customerId;
  if (s.admin) clean.admin = true;
  if (!Object.keys(clean).length) return clearCookie(req);
  const now = Date.now();
  const same = !!opts.keep?.uid && opts.keep.uid === clean.uid && !opts.method;
  if (clean.uid) {
    clean.sid = same && opts.keep?.sid ? opts.keep.sid : newSid();
    clean.iat = same && opts.keep?.iat ? opts.keep.iat : now;
    const pinAt = opts.pin ? now : same ? opts.keep?.pinAt : undefined;
    if (pinAt) clean.pinAt = pinAt;
    if (!same || !opts.keep?.sid) {
      const uid = clean.uid, sid = clean.sid, device = deviceLabel(req.headers.get("user-agent"));
      await mutate((d) => recordDevice(d, uid, { sid, createdAt: now, lastSeenAt: now, method: opts.method ?? "code", device }));
    }
  }
  const ttl = clean.uid && (await storeOfOwner(clean.uid)) ? SHOP_SESSION_TTL_MS : SESSION_TTL_MS;
  const exp = (clean.iat ?? now) + ttl;
  const token = signToken({ ...clean, exp }, await secret());
  return `${COOKIE}=${token}; Path=/; Max-Age=${Math.max(0, Math.floor((exp - now) / 1000))}; HttpOnly; SameSite=Lax${isHttps(req) ? "; Secure" : ""}`;
}

export function clearCookie(req: Request) {
  return `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${isHttps(req) ? "; Secure" : ""}`;
}
