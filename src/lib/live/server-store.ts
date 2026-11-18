import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { applyAction, seedState, type Action, type LiveState } from "./model";
import { summarize, type LiveEvent, type Snapshot } from "./events";
import { scoreTransfer } from "./fraud-model";
import { commitLedger, loadLedger } from "./database";
import { onLedgerAction } from "@/lib/notify/hooks";

type Listener = (snap: Snapshot) => void;
type Store = { state: LiveState; events: LiveEvent[]; seq: number; listeners: Set<Listener>; saveTimer?: NodeJS.Timeout; loaded: Promise<void> };

const FILE = path.join(process.env.DAFTER_DATA_DIR || path.join(process.cwd(), ".data"), "live.json");
const TYPES = new Set<Action["type"]>(["createCheckout", "payCheckout", "addCredit", "topUp", "sign", "reject", "pay", "sync", "addCustomer", "setLimit", "simulateFraud", "resolveFraud", "acceptOffer", "grantConsent", "revokeConsent", "openShop", "saveItem", "deleteItem"]);

const g = globalThis as unknown as { __dafterLive?: Store };

function store(): Store {
  if (!g.__dafterLive) {
    const s: Store = { state: seedState(Date.now()), events: [], seq: 0, listeners: new Set(), loaded: Promise.resolve() };
    s.loaded = (async () => {
        const saved = loadLedger();
        let data: { state?: LiveState; events?: LiveEvent[] } = saved ?? {};
        if (!saved) {
          try { data = JSON.parse(await fs.readFile(FILE, "utf8")); }
          catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
        }
        // data saved before wallets existed is not loaded (the store starts empty)
        if (data.state?.customers && data.state.entries && data.state.customers.every((c) => typeof c.wallet === "number")) s.state = data.state;
        if (Array.isArray(data.events)) { s.events = data.events.slice(-200); s.seq = s.events.at(-1)?.seq ?? 0; }
        if (!saved) commitLedger(s.state, s.events);
      })();
    g.__dafterLive = s;
  }
  return g.__dafterLive;
}

/** Copy of the state safe to send to clients: customer PINs are blanked (kept only in memory and on disk). */
export function redact(state: LiveState): LiveState {
  return { ...state, checkouts: undefined, customers: state.customers.map((c) => ({ ...c, pin: "" })) };
}

/** Public snapshot (what /api/live/state and /api/live/stream send): PINs redacted. */
export async function snapshot(): Promise<Snapshot> {
  const s = store();
  await s.loaded;
  return { state: redact(s.state), events: s.events.slice(-60) };
}

/** The store owner's account id (undefined until a verified user opens the shop). */
export async function storeOwnerUid() {
  const s = store();
  await s.loaded;
  return s.state.merchant.ownerUid;
}

/** Server-only: a live customer including the real PIN, for server-side PIN checks. */
export async function customerWithPin(id: string) {
  const s = store();
  await s.loaded;
  return s.state.customers.find((c) => c.id === id);
}

/** Shape check before anything reaches the reducer. */
export function validate(a: unknown): a is Action {
  if (!a || typeof a !== "object") return false;
  const t = (a as { type?: unknown }).type;
  if (typeof t !== "string" || !TYPES.has(t as Action["type"])) return false;
  for (const [k, v] of Object.entries(a as Record<string, unknown>)) {
    if (typeof v === "string" && v.length > 200) return false;
    if (k === "lines") {
      // itemised receipt: up to 30 lines of { name, qty, price }
      if (!Array.isArray(v) || v.length > 30) return false;
      for (const l of v) {
        if (!l || typeof l !== "object") return false;
        const { name, qty, price } = l as Record<string, unknown>;
        if (typeof name !== "string" || name.length > 40 || typeof qty !== "number" || typeof price !== "number") return false;
      }
      continue;
    }
    if (v !== null && typeof v === "object") return false;
  }
  return true;
}

export async function dispatch(a: Action): Promise<{ ok: boolean; error?: string; state: LiveState }> {
  const s = store();
  await s.loaded;
  // fraud attempts are scored here, on the server, by the trained model (never trusted from a client)
  if (a.type === "simulateFraud") {
    const target = a.customerId;
    const paid = s.state.entries.filter((x) => x.customerId === target && x.kind !== "credit").map((x) => x.amount).sort((p, q) => p - q);
    const median = paid.length ? paid[Math.floor(paid.length / 2)] : 100;
    a = { ...a, verdict: scoreTransfer({ simSwapHours: 3, newDevice: 1, distanceKm: 300, amountRatio: Math.round((a.amount / Math.max(median, 1)) * 10) / 10, beneficiaryDays: 2, nightHour: 0 }) };
  }
  const res = applyAction(s.state, a, Date.now());
  const ok = !res.error;
  const ev: LiveEvent = { seq: s.seq + 1, at: Date.now(), type: a.type, ok, error: res.error, ...summarize(a, res.state, ok, res.error) };
  const events = [...s.events, ev].slice(-200);
  commitLedger(res.state, events, ev);
  s.state = res.state;
  s.events = events;
  s.seq = ev.seq;
  const pub = redact(s.state);
  const snap = { state: pub, events: s.events.slice(-60) };
  for (const l of s.listeners) {
    try { l(snap); } catch { /* listener gone */ }
  }
  // a deleted item's photo goes with it
  if (ok && a.type === "deleteItem") void import("@/lib/items/storage").then((m) => m.deleteItemImage(a.id)).catch(() => {});
  // WhatsApp / SMS notifications go through the queue; a failure there never affects the ledger
  if (ok) {
    try { onLedgerAction(a, s.state); } catch (e) { console.error("[notify] could not queue a notification", e); }
  }
  // the returned state goes to clients (POST /api/live/action), so it is redacted too
  return { ok, error: res.error, state: pub };
}

/**
 * A signed-in account whose karné is missing from the ledger (e.g. after the data cleanup) gets an empty one back.
 * `pin` is the account's real PIN when we have it (PIN sign-in); otherwise a random one (they sign lines by fingerprint or SMS).
 */
export async function ensureCustomer(u: { customerId?: string; name: string; phone?: string }, pin?: string) {
  if (!u.customerId) return;
  const s = store();
  await s.loaded;
  if (s.state.customers.some((c) => c.id === u.customerId)) return;
  const masked = u.phone ? `${u.phone.slice(0, 5)} ${u.phone[5]}•• •• ${u.phone.slice(-2)}` : "—";
  await dispatch({ type: "addCustomer", id: u.customerId, name: u.name, phone: masked, limit: 500, pin: pin && /^\d{4}$/.test(pin) ? pin : String(Math.floor(1000 + Math.random() * 9000)) });
}

/** Server-side PIN reset for a customer's karné (used by /api/auth/pin/reset only). */
export function setCustomerPinServer(customerId: string, pin: string) {
  return dispatch({ type: "setCustomerPin", customerId, pin });
}

/** Server-side customer creation (used by /api/auth/signup; bypasses the HTTP authorization layer). */
export function addCustomerServer(c: { id: string; name: string; phone: string; limit: number; pin: string }) {
  return dispatch({ type: "addCustomer", ...c });
}

/** Open, unexpired payment requests addressed to one customer (sent only to that customer, never broadcast). */
export async function openCheckoutsFor(customerId: string) {
  const s = store();
  await s.loaded;
  const now = Date.now();
  return (s.state.checkouts ?? []).filter((c) => c.customerId === customerId && c.status === "open" && c.expiresAt > now)
    .map((c) => ({ id: c.id, amount: c.amount, lines: c.lines, createdAt: c.createdAt, expiresAt: c.expiresAt, shop: s.state.merchant.name }));
}

export async function checkoutById(id: string) {
  const s = store();
  await s.loaded;
  return s.state.checkouts?.find((c) => c.id === id);
}

/** Read-only lookup of an entry's owner, for authorization checks. */
export async function entryOwner(entryId: string): Promise<string | undefined> {
  const s = store();
  await s.loaded;
  return s.state.entries.find((e) => e.id === entryId)?.customerId;
}

export function subscribe(l: Listener) {
  const s = store();
  s.listeners.add(l);
  return () => s.listeners.delete(l);
}
