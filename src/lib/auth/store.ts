import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { CardBrand, Channel, CodeRecord } from "./core";

export type Card = { id: string; brand: CardBrand; last4: string; exp: string; holder: string; addedAt: number };

export type User = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  /** the person's karné at the store; a store owner who isn't also a customer has none */
  customerId?: string;
  /** language chosen at sign-up (emails are written in it) */
  lang?: "ar" | "fr" | "en";
  pinHash: string;
  pinSalt: string;
  /** the shop owner's own admin console code (scrypt hash), set in the shop app */
  consoleCodeHash?: string;
  consoleCodeSalt?: string;
  /** fingerprint / face sign-in keys (one per phone); public keys only */
  passkeys?: import("./passkey").Passkey[];
  cards: Card[];
  createdAt: number;
  /** signed-in devices (the session cookie carries one of these ids) */
  sessions?: import("./devices").DeviceRecord[];
  /** sign-in history shown to the person */
  events?: import("./devices").AuthEvent[];
  /** "sign out other devices": session cookies issued before this (or without a device id) stop working */
  sessionsResetAt?: number;
  /**
   * CLOSE_ELDER: the karné belongs to an elderly relative on a basic phone and this account (the caregiver: its own
   * verified phone or email, PIN, cards) runs and pays it. Missing = PERSONAL. Shops see the elder's name; every
   * purchase on it is finalized with a 4-digit code texted to the elder's phone.
   */
  accountType?: "PERSONAL" | "CLOSE_ELDER";
  elderName?: string;
  /** E.164, verified by a 4-digit SMS code at sign-up */
  elderPhone?: string;
  elderPhoneVerifiedAt?: number;
  /** the caregiver's relationship to the elder (optional, free text) */
  relationship?: string;
  /**
   * How this account's purchases are confirmed at the shop counter. Missing = the default: IN_APP_PIN for a
   * personal account (co-sign in the app), SMS_OTP for a Close Elder account (code texted to the elder).
   * WHATSAPP_VISUAL_PIN: a photo receipt of the items + a 4-digit PIN on WhatsApp (for people who don't read).
   */
  verificationChannel?: VerificationChannel;
  /** E.164 WhatsApp number that receives the visual receipt + PIN (the elder's phone for a Close Elder account) */
  whatsappPhone?: string;
  /** when that WhatsApp number answered a 4-digit test PIN */
  whatsappVerifiedAt?: number;
};

export type VerificationChannel = "IN_APP_PIN" | "SMS_OTP" | "WHATSAPP_VISUAL_PIN";
/** The account's effective counter verification (defaults by account type). */
export const verificationOf = (u: Pick<User, "accountType" | "verificationChannel">): VerificationChannel =>
  u.verificationChannel ?? (u.accountType === "CLOSE_ELDER" ? "SMS_OTP" : "IN_APP_PIN");
/**
 * What the shops' ledgers store for this account (Customer.counter): "whatsapp" once a WhatsApp number answered its
 * test PIN, "sms" for a personal account that chose SMS codes, nothing otherwise (a Close Elder karné is SMS by default).
 */
export function counterOf(u: Pick<User, "accountType" | "verificationChannel" | "whatsappPhone" | "whatsappVerifiedAt" | "phone" | "phoneVerified">): "sms" | "whatsapp" | undefined {
  const v = verificationOf(u);
  if (v === "WHATSAPP_VISUAL_PIN" && u.whatsappPhone && u.whatsappVerifiedAt) return "whatsapp";
  if (v === "SMS_OTP" && u.accountType !== "CLOSE_ELDER" && u.phone && u.phoneVerified) return "sms";
  return undefined;
}

export type PublicUser = Pick<User, "id" | "name" | "email" | "phone" | "emailVerified" | "phoneVerified" | "customerId" | "cards" | "accountType" | "elderName" | "whatsappPhone"> & { hasPin: boolean; verificationChannel: VerificationChannel };

export type PendingCard = { id: string; uid: string; brand: CardBrand; last4: string; exp: string; holder: string; code: CodeRecord; createdAt: number };
export type Lock = { fails: number; until: number; at: number };

export type AuthData = {
  users: User[];
  /** one-time codes keyed by purpose, e.g. "login:email:a@b.ma" or "link:<uid>:phone:+2126..." */
  codes: Record<string, CodeRecord>;
  /** send timestamps per target, for resend/hourly throttling */
  sends: Record<string, number[]>;
  pendingCards: PendingCard[];
  /** failed PIN attempts per account (or per unknown target / staff IP) */
  locks: Record<string, Lock>;
};

const FILE = path.join(process.env.DAFTER_DATA_DIR || path.join(process.cwd(), ".data"), "auth.json");
const empty = (): AuthData => ({ users: [], codes: {}, sends: {}, pendingCards: [], locks: {} });

type Store = { data: AuthData; loaded: Promise<void>; chain: Promise<unknown> };
const g = globalThis as unknown as { __dafterAuth?: Store };

function store(): Store {
  if (!g.__dafterAuth) {
    const s: Store = { data: empty(), loaded: Promise.resolve(), chain: Promise.resolve() };
    s.loaded = fs
      .readFile(FILE, "utf8")
      .then((raw) => {
        const d = JSON.parse(raw) as Partial<AuthData>;
        s.data = {
          users: Array.isArray(d.users) ? d.users : [],
          codes: d.codes && typeof d.codes === "object" ? d.codes : {},
          sends: d.sends && typeof d.sends === "object" ? d.sends : {},
          pendingCards: Array.isArray(d.pendingCards) ? d.pendingCards : [],
          locks: d.locks && typeof d.locks === "object" ? d.locks : {},
        };
      })
      .catch(() => {});
    g.__dafterAuth = s;
  }
  return g.__dafterAuth;
}

function prune(d: AuthData, now: number) {
  for (const [k, c] of Object.entries(d.codes)) if (c.expiresAt <= now) delete d.codes[k];
  for (const [k, v] of Object.entries(d.sends)) {
    const keep = v.filter((t) => now - t < 3600_000);
    if (keep.length) d.sends[k] = keep; else delete d.sends[k];
  }
  d.pendingCards = d.pendingCards.filter((p) => p.code.expiresAt > now);
  for (const [k, l] of Object.entries(d.locks)) if (l.until <= now && now - l.at > 3600_000) delete d.locks[k];
}

async function persist(d: AuthData) {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(d), { encoding: "utf8", mode: 0o600 });
  await fs.rename(tmp, FILE);
}

/** Read-only access to the current data (do not mutate). */
export async function read(): Promise<AuthData> {
  const s = store();
  await s.loaded;
  return s.data;
}

/**
 * Serialised read-modify-write. `fn` may mutate `data`; the result is written atomically
 * (temp file + rename) before the promise resolves.
 */
export function mutate<T>(fn: (data: AuthData, now: number) => T | Promise<T>): Promise<T> {
  const s = store();
  const run = s.chain.then(async () => {
    await s.loaded;
    const now = Date.now();
    prune(s.data, now);
    const out = await fn(s.data, now);
    try {
      await persist(s.data);
    } catch (e) {
      console.error("[dafter-auth] save failed", e);
    }
    return out;
  });
  s.chain = run.catch(() => {});
  return run;
}

export function toPublic(u: User): PublicUser {
  return {
    id: u.id,
    name: u.name,
    ...(u.email ? { email: u.email } : {}),
    ...(u.phone ? { phone: u.phone } : {}),
    emailVerified: u.emailVerified,
    phoneVerified: u.phoneVerified,
    customerId: u.customerId ?? "",
    cards: u.cards.map((c) => ({ ...c })),
    hasPin: Boolean(u.pinHash),
    ...(u.accountType === "CLOSE_ELDER" ? { accountType: u.accountType, elderName: u.elderName } : {}),
    verificationChannel: verificationOf(u),
    ...(u.whatsappPhone && u.whatsappVerifiedAt ? { whatsappPhone: u.whatsappPhone } : {}),
  };
}

export const findByTarget = (d: AuthData, channel: Channel, target: string) =>
  d.users.find((u) => (channel === "email" ? u.email === target && u.emailVerified : u.phone === target && u.phoneVerified));
