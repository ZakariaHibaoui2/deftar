import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { applyWithRewards as applyAction } from "./rewards-agent";
import { balanceOf, pendingOf, seedState, MERCHANT_ID, type Action, type CounterChannel, type LiveState } from "./model";
import { summarize, type LiveEvent, type Snapshot } from "./events";
import { scoreTransfer } from "./fraud-model";
import { commitStore, deleteDemoTransactions, deleteStore, loadStores } from "./database";
import { buildDemo, clearDemo, hasDemo } from "./demo.ts";
import { onLedgerAction } from "@/lib/notify/hooks";
import { read as readAuth } from "@/lib/auth/store";

/**
 * Several shops, one ledger each. A shop's ledger is exactly the single-shop state the app always had
 * (merchant, items, customers, entries…), so the reducer and the shop screens are unchanged.
 * A customer keeps the same customer id in every shop they join: one karné per shop, one balance per shop.
 */
type Listener = (snap: Snapshot) => void;
type Store = { id: string; state: LiveState; events: LiveEvent[]; seq: number; listeners: Set<Listener> };
type Hub = { stores: Map<string, Store>; loaded: Promise<void> };

const FILE = path.join(process.env.DAFTER_DATA_DIR || path.join(process.cwd(), ".data"), "live.json");
const TYPES = new Set<Action["type"]>(["createCheckout", "payCheckout", "addCredit", "topUp", "sign", "reject", "pay", "sync", "addCustomer", "setLimit", "simulateFraud", "resolveFraud", "acceptOffer", "grantConsent", "revokeConsent", "openShop", "saveItem", "deleteItem", "setPayoutAccount", "withdraw", "failPayout"]);

const g = globalThis as unknown as { __dafterHub?: Hub };

const fresh = (id: string, state?: LiveState, events: LiveEvent[] = []): Store => {
  const st = state ?? seedState(Date.now());
  return { id, state: { ...st, merchant: { ...st.merchant, id } }, events: events.slice(-200), seq: events.at(-1)?.seq ?? 0, listeners: new Set() };
};

function hub(): Hub {
  if (!g.__dafterHub) {
    const h: Hub = { stores: new Map(), loaded: Promise.resolve() };
    h.loaded = (async () => {
      let saved = loadStores();
      if (!saved.length) {
        // very old installs kept the ledger in live.json
        try {
          const data = JSON.parse(await fs.readFile(FILE, "utf8")) as { state?: LiveState; events?: LiveEvent[] };
          if (data.state?.customers && data.state.entries && data.state.customers.every((c) => typeof c.wallet === "number")) {
            saved = [{ id: data.state.merchant?.id || MERCHANT_ID, state: data.state, events: data.events ?? [] }];
            commitStore(saved[0].id, saved[0].state, saved[0].events);
          }
        } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
      }
      for (const s of saved) h.stores.set(s.id, fresh(s.id, s.state, s.events));
    })();
    g.__dafterHub = h;
  }
  return g.__dafterHub;
}

async function getStore(id: string): Promise<Store | undefined> {
  const h = hub();
  await h.loaded;
  return h.stores.get(id);
}

/** The shop a request is about, or undefined if it doesn't exist. */
export async function storeExists(id: string | null | undefined): Promise<boolean> {
  return !!id && !!(await getStore(id));
}

/** Copy of the state safe to send to clients: customer PINs are blanked (kept only in memory and on disk). */
export function redact(state: LiveState): LiveState {
  return { ...state, checkouts: undefined, customers: state.customers.map((c) => ({ ...c, pin: "" })) };
}

const EMPTY: Snapshot = { state: seedState(0), events: [] };

/** Public snapshot of one shop (what /api/live/state and /api/live/stream send): PINs redacted. */
export async function snapshot(storeId?: string | null): Promise<Snapshot> {
  const s = storeId ? await getStore(storeId) : await defaultStore();
  return s ? { state: redact(s.state), events: s.events.slice(-60) } : EMPTY;
}

/** All open shops (for the "join a shop" list). */
export async function listStores() {
  const h = hub();
  await h.loaded;
  return [...h.stores.values()]
    .filter((s) => s.state.merchant.ownerUid && s.state.merchant.name)
    .map((s) => ({ id: s.id, name: s.state.merchant.name, city: s.state.merchant.city, owner: s.state.merchant.first || s.state.merchant.owner, customers: s.state.customers.length }));
}

/** The shop this account owns, if any. */
export async function storeOfOwner(uid: string | undefined): Promise<string | undefined> {
  if (!uid) return undefined;
  const h = hub();
  await h.loaded;
  for (const s of h.stores.values()) if (s.state.merchant.ownerUid === uid) return s.id;
  return undefined;
}

/** Accounts that exist and verified their phone or email (a shop only counts if a registered owner runs it). */
async function registeredOwners(): Promise<Set<string>> {
  return new Set((await readAuth()).users.filter((u) => u.emailVerified || u.phoneVerified).map((u) => u.id));
}

/**
 * Shops in this customer's list, with the balance in each (what the customer's "My shops" shows).
 * A shop is listed once that shop added the customer (or the customer paid the shop's QR), and only if a
 * registered Deftar account owns it. Customers can't add shops themselves. `fresh` = no purchase or credit yet.
 */
export async function storesOfCustomer(customerId: string | undefined) {
  if (!customerId) return [];
  const h = hub();
  await h.loaded;
  const owners = await registeredOwners();
  const out: { id: string; name: string; city: string; balance: number; limit: number; wallet: number; pending: number; fresh: boolean }[] = [];
  for (const s of h.stores.values()) {
    const c = s.state.customers.find((x) => x.id === customerId);
    if (!c) continue;
    if (!s.state.merchant.ownerUid || !owners.has(s.state.merchant.ownerUid)) continue;
    out.push({ id: s.id, name: s.state.merchant.name || "Deftar", city: s.state.merchant.city, balance: balanceOf(s.state, customerId), limit: c.limit, wallet: c.wallet, pending: pendingOf(s.state, customerId).length, fresh: !s.state.entries.some((e) => e.customerId === customerId) });
  }
  return out;
}

/** A shop's display name (for notifications). */
export async function storeName(id: string) {
  return (await getStore(id))?.state.merchant.name ?? "";
}

/** Fallback shop for screens that didn't say which one: the first open shop, else the first shop. */
async function defaultStore(): Promise<Store | undefined> {
  const h = hub();
  await h.loaded;
  const all = [...h.stores.values()];
  return all.find((s) => s.state.merchant.ownerUid) ?? all[0];
}

export async function defaultStoreId(): Promise<string | undefined> {
  return (await defaultStore())?.id;
}

/** Server-only: a live customer including the real PIN, for server-side PIN checks. */
export async function customerWithPin(storeId: string, id: string) {
  return (await getStore(storeId))?.state.customers.find((c) => c.id === id);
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

export async function dispatch(storeId: string, a: Action): Promise<{ ok: boolean; error?: string; state: LiveState }> {
  const s = await getStore(storeId);
  if (!s) return { ok: false, error: "This shop doesn't exist", state: EMPTY.state };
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
  commitStore(s.id, res.state, events, ev);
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
  // WhatsApp / SMS / email notifications go through the queue; a failure there never affects the ledger
  if (ok) {
    try { onLedgerAction(a, s.state); } catch (e) { console.error("[notify] could not queue a notification", e); }
  }
  // the returned state goes to clients (POST /api/live/action), so it is redacted too
  return { ok, error: res.error, state: pub };
}

/**
 * A verified account opens its own shop: a new, empty ledger owned by that account.
 * The very first shop reuses the existing empty ledger ("store-1"), so a fresh install behaves as before.
 */
export async function openStore(ownerUid: string, a: Extract<Action, { type: "openShop" }>) {
  const h = hub();
  await h.loaded;
  if (await storeOfOwner(ownerUid)) return { ok: false, error: "You already have a shop", state: EMPTY.state, storeId: undefined };
  const unclaimed = [...h.stores.values()].find((s) => !s.state.merchant.ownerUid && s.state.customers.length === 0 && s.state.entries.length === 0);
  let id = unclaimed?.id;
  if (!id) {
    id = h.stores.size === 0 ? MERCHANT_ID : `s-${randomBytes(4).toString("hex")}`;
    h.stores.set(id, fresh(id));
  }
  const res = await dispatch(id, { ...a, ownerUid });
  return { ...res, storeId: id };
}

/**
 * Gives a customer a karné in a shop (same customer id in every shop). Used when a customer joins a shop,
 * and at sign-up / sign-in when there is only one open shop (the app's original single-shop behaviour).
 */
export async function joinStore(storeId: string, u: { customerId: string; name: string; phone?: string; accountType?: "PERSONAL" | "CLOSE_ELDER"; elderName?: string; elderPhone?: string; counter?: CounterChannel }, pin: string): Promise<{ ok: boolean; error?: string; already?: boolean }> {
  const s = await getStore(storeId);
  if (!s) return { ok: false, error: "This shop doesn't exist" };
  const had = s.state.customers.find((c) => c.id === u.customerId);
  if (had) {
    // keep the shop's copy of "how purchases are confirmed" in step with the account
    if ((had.counter ?? null) !== (u.counter ?? null)) await dispatch(storeId, { type: "setCounter", customerId: u.customerId, counter: u.counter ?? null });
    return { ok: true, already: true };
  }
  // a Close Elder karné is the elder's: the shop sees the elder's name and phone
  const elder = u.accountType === "CLOSE_ELDER" && !!u.elderName;
  const phone = elder ? u.elderPhone : u.phone;
  const masked = phone ? `${phone.slice(0, 5)} ${phone[5]}•• •• ${phone.slice(-2)}` : "—";
  return dispatch(storeId, { type: "addCustomer", id: u.customerId, name: elder ? u.elderName! : u.name, phone: masked, limit: 500, pin: /^\d{4}$/.test(pin) ? pin : String(Math.floor(1000 + Math.random() * 9000)), ...(elder ? { accountType: "CLOSE_ELDER" as const } : {}), ...(u.counter ? { counter: u.counter } : {}) });
}

/**
 * Kept for the sign-in routes: customers are no longer added to shops automatically.
 * A shop adds a registered customer (addCustomerByContact) or the customer pays the shop's QR.
 */
export async function ensureCustomer(_u: { customerId?: string; name: string; phone?: string }, _pin?: string) { // eslint-disable-line @typescript-eslint/no-unused-vars
  return;
}

/** The account changed how its purchases are confirmed at the counter: every shop's karné follows. */
export async function syncCounter(customerId: string, counter: CounterChannel | null) {
  const h = hub();
  await h.loaded;
  for (const s of h.stores.values()) {
    const c = s.state.customers.find((x) => x.id === customerId);
    if (c && (c.counter ?? null) !== counter) await dispatch(s.id, { type: "setCounter", customerId, counter });
  }
}

/** Server-side PIN reset: the new PIN signs lines in every shop the customer has a karné in. */
export async function setCustomerPinServer(customerId: string, pin: string) {
  const h = hub();
  await h.loaded;
  for (const s of h.stores.values()) if (s.state.customers.some((c) => c.id === customerId)) await dispatch(s.id, { type: "setCustomerPin", customerId, pin });
}

/** Open, unexpired payment requests addressed to one customer, from every shop (never broadcast). */
export async function openCheckoutsFor(customerId: string) {
  const h = hub();
  await h.loaded;
  const now = Date.now();
  return [...h.stores.values()].flatMap((s) => (s.state.checkouts ?? [])
    .filter((c) => c.customerId === customerId && c.status === "open" && c.expiresAt > now)
    .map((c) => ({ id: c.id, storeId: s.id, amount: c.amount, lines: c.lines, createdAt: c.createdAt, expiresAt: c.expiresAt, shop: s.state.merchant.name })));
}

/** A checkout and the shop it belongs to. */
export async function checkoutById(id: string) {
  const h = hub();
  await h.loaded;
  for (const s of h.stores.values()) {
    const c = s.state.checkouts?.find((x) => x.id === id);
    if (c) return { ...c, storeId: s.id, shop: s.state.merchant.name };
  }
  return undefined;
}

/** Read-only lookup of an entry's owner in a shop, for authorization checks. */
export async function entryOwner(storeId: string, entryId: string): Promise<string | undefined> {
  return (await getStore(storeId))?.state.entries.find((e) => e.id === entryId)?.customerId;
}

export async function subscribe(storeId: string, l: Listener) {
  const s = await getStore(storeId);
  if (!s) return () => {};
  s.listeners.add(l);
  return () => { s.listeners.delete(l); };
}

/* ------------------------------------------------------------------ */
/* Account deletion                                                    */
/* ------------------------------------------------------------------ */

export type Hold = { text: string; vars?: Record<string, string | number> };

/** Why this account can't be deleted yet: money owed, lines to sign, money held in a wallet. Empty = free to delete. */
export async function accountHolds(u: { id: string; customerId?: string }): Promise<Hold[]> {
  const h = hub();
  await h.loaded;
  const holds: Hold[] = [];
  const own = await storeOfOwner(u.id);
  if (own) {
    const s = h.stores.get(own)!.state;
    const owed = round(s.customers.reduce((a, c) => a + balanceOf(s, c.id), 0));
    const pending = s.entries.filter((e) => e.kind === "credit" && e.status === "pending").length;
    const wallets = round(s.customers.reduce((a, c) => a + (c.wallet || 0), 0));
    const queued = s.entries.filter((e) => e.status === "queued").length;
    if (owed > 0) holds.push({ text: "Your customers still owe your shop {amount} DH", vars: { amount: owed } });
    if (pending) holds.push({ text: "{n} lines are waiting for a customer's signature", vars: { n: pending } });
    if (wallets > 0) holds.push({ text: "Customers hold {amount} DH in their wallets at your shop", vars: { amount: wallets } });
    if (queued) holds.push({ text: "{n} offline payments haven't synced yet", vars: { n: queued } });
  }
  if (u.customerId) {
    for (const st of h.stores.values()) {
      const c = st.state.customers.find((x) => x.id === u.customerId);
      if (!c) continue;
      const shop = st.state.merchant.name || "a shop";
      const owe = balanceOf(st.state, c.id);
      const pend = pendingOf(st.state, c.id).length;
      if (owe > 0) holds.push({ text: "You still owe {amount} DH at {shop}", vars: { amount: owe, shop } });
      if (pend) holds.push({ text: "{n} lines at {shop} are waiting for your signature", vars: { n: pend, shop } });
      if ((c.wallet || 0) > 0) holds.push({ text: "Your wallet at {shop} still holds {amount} DH", vars: { amount: c.wallet, shop } });
      if (st.state.entries.some((e) => e.customerId === c.id && e.status === "queued")) holds.push({ text: "A payment at {shop} hasn't synced yet", vars: { shop } });
    }
  }
  return holds;
}
const round = (n: number) => Math.round(n * 100) / 100;

/** Deletes the account's footprint in the ledgers: the karnés are anonymised, an owner's shop is closed. */
export async function eraseFromLedgers(u: { id: string; customerId?: string }) {
  const h = hub();
  await h.loaded;
  if (u.customerId) {
    for (const st of [...h.stores.values()]) if (st.state.customers.some((c) => c.id === u.customerId)) await dispatch(st.id, { type: "anonymizeCustomer", customerId: u.customerId });
  }
  const own = await storeOfOwner(u.id);
  if (own) {
    h.stores.delete(own);
    deleteStore(own);
  }
}

/* ------------------------------------------------------------------ */
/* Demo data for the judges                                            */
/* ------------------------------------------------------------------ */

/** Fills the shop with a month of demo life, or removes it. Only "demo-" records are ever added or removed. */
export async function shopDemo(storeId: string, action: "fill" | "clear" | "status"): Promise<{ ok: boolean; error?: string; active: boolean; counts?: { items: number; customers: number; lines: number } }> {
  const s = await getStore(storeId);
  if (!s) return { ok: false, error: "This shop doesn't exist", active: false };
  if (action === "status") return { ok: true, active: hasDemo(s.state) };
  let next: LiveState; let summary: string; let counts;
  if (action === "fill") {
    if (hasDemo(s.state)) return { ok: false, error: "The demo data is already there", active: true };
    const r = buildDemo(s.state, Date.now());
    next = r.state; counts = r.counts;
    summary = `Demo data added: ${r.counts.customers} neighbours, ${r.counts.items} items, ${r.counts.lines} lines`;
  } else {
    if (!hasDemo(s.state)) return { ok: true, active: false };
    const r = clearDemo(s.state);
    deleteDemoTransactions(s.id, r.removedEntryIds);
    next = r.state;
    summary = "Demo data removed";
  }
  const ev: LiveEvent = { seq: s.seq + 1, at: Date.now(), type: "sync", ok: true, summary };
  const events = [...s.events, ev].slice(-200);
  commitStore(s.id, next, events, ev);
  s.state = next; s.events = events; s.seq = ev.seq;
  const snap = { state: redact(s.state), events: s.events.slice(-60) };
  for (const l of s.listeners) { try { l(snap); } catch { /* listener gone */ } }
  return { ok: true, active: action === "fill", counts };
}
