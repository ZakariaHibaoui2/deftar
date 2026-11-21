/**
 * Deftar live model: the single source of truth shared by server and clients.
 * Pure and deterministic: no Date.now / Math.random inside; callers pass `now` and ids.
 */

export type SignMethod = "fingerprint" | "pin" | "sms";
export type PayMethod = "qr" | "tap" | "cash" | "wallet";

export type ReceiptLine = { name: string; qty: number; price: number };
export type Checkout = {
  id: string; amount: number; lines: ReceiptLine[]; customerId?: string;
  createdAt: number; expiresAt: number; status: "open" | "paid";
  paidAt?: number; paidBy?: string; paymentId?: string;
};

/** Everyday hanout products with typical prices (DH), for one-tap receipts. */
export const CATALOG: { name: string; price: number; emoji: string }[] = [
  { name: "Bread", price: 1.5, emoji: "🥖" },
  { name: "Milk 1L", price: 7, emoji: "🥛" },
  { name: "Eggs ×6", price: 9, emoji: "🥚" },
  { name: "Sugar 2kg", price: 14, emoji: "🧂" },
  { name: "Olive oil 1L", price: 72.5, emoji: "🫒" },
  { name: "Tea 200g", price: 15, emoji: "🍵" },
  { name: "Flour 5kg", price: 30, emoji: "🌾" },
  { name: "Rice 1kg", price: 12, emoji: "🍚" },
  { name: "Tomatoes 1kg", price: 8, emoji: "🍅" },
  { name: "Butane gas", price: 50, emoji: "🔥" },
  { name: "Soap", price: 6, emoji: "🧼" },
  { name: "Water 1.5L", price: 6, emoji: "💧" },
  { name: "Coffee 250g", price: 28, emoji: "☕" },
  { name: "Yogurt ×4", price: 12, emoji: "🥛" },
  { name: "Butter 250g", price: 22, emoji: "🧈" },
  { name: "Cheese portions", price: 16, emoji: "🧀" },
  { name: "Sardines can", price: 8, emoji: "🐟" },
  { name: "Tomato paste", price: 7, emoji: "🥫" },
  { name: "Pasta 500g", price: 8, emoji: "🍝" },
  { name: "Couscous 1kg", price: 14, emoji: "🍲" },
  { name: "Lentils 1kg", price: 16, emoji: "🫘" },
  { name: "Chickpeas 1kg", price: 18, emoji: "🫘" },
  { name: "Fresh mint", price: 3, emoji: "🌿" },
  { name: "Olives 500g", price: 15, emoji: "🫒" },
  { name: "Dates 500g", price: 25, emoji: "🌴" },
  { name: "Biscuits", price: 5, emoji: "🍪" },
  { name: "Soda 1L", price: 10, emoji: "🥤" },
  { name: "Detergent 1kg", price: 25, emoji: "🧺" },
  { name: "Bleach 1L", price: 8, emoji: "🧴" },
  { name: "Toilet paper ×4", price: 14, emoji: "🧻" },
  { name: "Candles", price: 5, emoji: "🕯️" },
  { name: "Phone top-up 20", price: 20, emoji: "📱" },
];

/** A QR shown at the counter expires fast; one sent to a named customer can be paid remotely for a day. */
export const CHECKOUT_COUNTER_MS = 10 * 60_000;
export const CHECKOUT_REMOTE_MS = 24 * 3600_000;

export const linesTotal = (l: ReceiptLine[]) => Math.round(l.reduce((a, x) => a + x.qty * x.price, 0) * 100) / 100;

export type Customer = {
  id: string;
  name: string;
  phone: string; // display only, masked
  hue: number;
  limit: number;
  since: string;
  pin: string; // demo PIN for the prototype (never do this in production)
  wallet: number; // money the customer holds in their Deftar wallet (DH)
  /** relatives who may pay this tab (one household, several payers) */
  family?: string[];
  /** who may see this customer's Deftar Pass, for how long (Law 09-08: explicit, time-boxed, revocable) */
  grants?: Grant[];
  /** a Close Elder karné: run by a caregiver's account; each credit needs the elder's SMS code at the counter */
  accountType?: "CLOSE_ELDER";
  /**
   * How a credit on this karné is confirmed at the counter (set by the server from the account's choice):
   * "sms" = 4-digit code by SMS, "whatsapp" = WhatsApp photo receipt + 4-digit PIN. Missing = the customer
   * co-signs in the app (a Close Elder karné without it uses "sms").
   */
  counter?: CounterChannel;
};
export type CounterChannel = "sms" | "whatsapp";
/** Who finalized a counter purchase: the elder's SMS code, a customer's SMS code, or the WhatsApp visual receipt PIN. */
export type ConfirmedBy = "ELDER_SMS_OTP" | "SMS_OTP" | "WHATSAPP_VISUAL_PIN";
export type Grant = { id: string; lender: string; scope: "score" | "score+totals"; at: number; until: number; revokedAt?: number };

export type Entry = {
  id: string;
  customerId: string;
  kind: "credit" | "payment" | "topup";
  amount: number;
  items?: string;
  /** itemised receipt: what was actually taken, so the customer can check before signing */
  lines?: ReceiptLine[];
  source: "manual" | PayMethod;
  /**
   * pending_elder_otp: a counter purchase waiting for its 4-digit code (Close Elder SMS code, or the WhatsApp visual
   * receipt PIN): not on the balance, not in the audit chain until the shop types the right code.
   */
  status: "pending" | "signed" | "rejected" | "settled" | "queued" | "pending_elder_otp" | "expired";
  createdAt: number;
  signedWith?: SignMethod;
  signedAt?: number;
  /** a counter purchase finalized with the code read aloud at the counter */
  confirmedBy?: ConfirmedBy;
  /** how the counter code of this purchase was first sent (a Close Elder or counter-confirmed karné) */
  counterChannel?: CounterChannel;
  /** when a Close Elder purchase was refused or its code expired */
  closedAt?: number;
  offline?: boolean;
  /** An immediate purchase, separate from repayment of an existing credit tab. */
  checkoutId?: string;
  /** a cash repayment the shop recorded: the customer confirms it on their phone, or says it isn't right */
  confirm?: "waiting" | "confirmed" | "disputed";
};

/** The shop's bank account for withdrawals. The ledger is visible to the shop's customers, so only the bank code and last 4 digits are kept. */
export type PayoutAccount = { holder: string; bank: string; last4: string; addedAt: number; demo?: true };
/** Money the shop owner takes out of their Deftar balance: to their bank account, or as cash at an agent. */
export type Payout = { id: string; amount: number; fee: number; to: "bank" | "agent"; speed: "instant" | "nextday"; createdAt: number; eta: number; failedAt?: number; reason?: string };

export type FraudAlert = {
  /** which model scored it (kind, trees, held-out AUC, training rows) */
  model?: { kind: string; trees: number; auc: number; trainedOn: number };
  id: string;
  customerId: string;
  amount: number;
  city: string;
  device: string;
  score: number;
  factors: { label: string; weight: number }[];
  at: number;
  status: "blocked" | "confirmed" | "cleared";
};

export type Offer = {
  amount: number;
  rate: string;
  repay: string;
  partner: string;
  status: "available" | "accepted";
  acceptedAt?: number;
};

/** An item the store owner publishes: shown to every customer of the store when published. */
export type StoreItem = {
  id: string;
  name: string;
  price: number;
  description: string;
  /** URL of the optimized WebP photo (uploaded by the owner), or none */
  image?: string;
  /** units left; null = no stock tracking ("available") */
  stock: number | null;
  status: "draft" | "published";
  createdAt: number;
  updatedAt: number;
  publishedAt?: number;
};

/**
 * Baraka points from the rewards agent (rewards-agent.ts). "earn": points from one bank payment; "cash": points the
 * agent turned into wallet money when the customer reached their goal. Paid by Deftar, outside the shop's balance.
 */
export type RewardEvent = {
  id: string; customerId: string; kind: "earn" | "cash"; points: number; at: number;
  /** earn: the bank payment and its amount */
  paymentId?: string; paid?: number;
  /** earn: why it earned less (or more) than 1 point per DH */
  note?: "trusted" | "capped" | "round_trip" | "paused";
  /** cash: DH added to the wallet, and the goal that was reached */
  amount?: number; goal?: number;
};

export type LiveState = {
  /** rewards agent ledger: points earned and converted to wallet cash */
  rewards?: RewardEvent[];
  checkouts?: Checkout[];
  version: number;
  /** The store. Empty until a real, verified user opens it (ownerUid = that user's account id). */
  merchant: { id: string; name: string; owner: string; first: string; city: string; since: number; cashToday: number; ownerUid?: string };
  /** items published by the owner (drafts are hidden from customers) */
  items?: StoreItem[];
  customers: Customer[];
  entries: Entry[];
  alerts: FraudAlert[];
  offer: Offer | null;
  /** months of signed history before the app (seeded) — feeds the score */
  historyMonths: number;
  payoutAccount?: PayoutAccount;
  payouts?: Payout[];
};

export type Action =
  | { type: "createCheckout"; id: string; customerId?: string; lines: ReceiptLine[] }
  | { type: "payCheckout"; checkoutId: string; customerId: string; method: "qr" | "wallet" }
  | { type: "addCredit"; id: string; customerId: string; amount: number; items?: string; lines?: ReceiptLine[]; source: "manual"; offline?: boolean }
  | { type: "topUp"; id: string; customerId: string; amount: number }
  | { type: "sign"; entryId: string; method: SignMethod; pin?: string }
  | { type: "reject"; entryId: string }
  | { type: "pay"; id: string; customerId: string; amount: number; method: PayMethod; offline?: boolean; payer?: string }
  | { type: "grantConsent"; id: string; customerId: string; lender: string; scope: Grant["scope"]; hours: number }
  | { type: "revokeConsent"; customerId: string; grantId: string }
  | { type: "sync" } // settles queued offline payments
  | { type: "addCustomer"; id: string; name: string; phone: string; limit: number; pin: string; accountType?: "CLOSE_ELDER"; counter?: CounterChannel }
  /** server only: the counter code was right (seals the purchase), or it expired / was refused */
  | { type: "confirmElderOtp"; entryId: string; by?: ConfirmedBy }
  /** server only: the account chose how its purchases are confirmed at the counter (null = in the app) */
  | { type: "setCounter"; customerId: string; counter: CounterChannel | null }
  | { type: "closeElderOtp"; entryId: string; status: "expired" | "rejected" }
  | { type: "setLimit"; customerId: string; limit: number }
  | { type: "setCustomerPin"; customerId: string; pin: string } // server only (PIN reset)
  | { type: "anonymizeCustomer"; customerId: string } // server only (account deleted)
  | { type: "simulateFraud"; id: string; customerId: string; amount: number; verdict?: { score: number; factors: { label: string; weight: number }[]; model?: FraudAlert["model"] } }
  | { type: "resolveFraud"; alertId: string; status: "confirmed" | "cleared" }
  | { type: "acceptOffer" }
  /** a signed-in user opens the store; ownerUid is set by the server from the session, never by the client */
  | { type: "openShop"; name: string; city: string; owner: string; ownerUid: string }
  | { type: "saveItem"; id: string; name: string; price: number; description: string; image?: string; stock: number | null; status: StoreItem["status"] }
  | { type: "deleteItem"; id: string }
  /** the shop owner's bank account (RIB, 24 digits): it can receive money 24 h after it was added */
  | { type: "setPayoutAccount"; rib: string }
  | { type: "withdraw"; id: string; amount: number; to: Payout["to"]; speed: Payout["speed"] }
  /** admin only: the bank sent a next-day transfer back; the money returns to the shop's balance */
  | { type: "failPayout"; id: string; reason?: string };

export type ApplyResult = { state: LiveState; error?: string };

/* ------------------------------------------------------------------ */
/* Seed                                                                */
/* ------------------------------------------------------------------ */

export const MERCHANT_ID = "store-1";

/** A new install: no store owner, no customers, no lines. Everything is created by real, verified users. */
export function seedState(now: number): LiveState {
  return {
    version: 1,
    merchant: { id: MERCHANT_ID, name: "", owner: "", first: "", city: "", since: new Date(now).getUTCFullYear(), cashToday: 0 },
    customers: [],
    entries: [],
    items: [],
    alerts: [],
    offer: null,
    historyMonths: 0,
  };
}

/** Items customers can see: published ones, newest first. */
export const publishedItems = (s: LiveState) => (s.items ?? []).filter((x) => x.status === "published");

/**
 * A shop can only charge what it published in "My items": every line must be a published item, at its published
 * price (the client's price is ignored), within the stock left. Returns the clean lines, or why not.
 */
export function shopLines(s: LiveState, lines: ReceiptLine[]): { lines: ReceiptLine[] } | { error: string } {
  const pub = publishedItems(s);
  const out: ReceiptLine[] = [];
  for (const l of lines) {
    const name = String(l.name ?? "").trim();
    const qty = Math.round(Number(l.qty));
    if (!name || !Number.isFinite(qty) || qty < 1 || qty > 999) return { error: "Check the item quantities and prices" };
    const item = pub.find((x) => x.name.trim().toLowerCase() === name.toLowerCase());
    if (!item) return { error: "Only items published in My items can be charged" };
    const already = out.filter((x) => x.name === item.name).reduce((a, x) => a + x.qty, 0);
    if (item.stock !== null && already + qty > item.stock) return { error: "Not enough stock for this item" };
    out.push({ name: item.name, qty, price: round2(item.price) });
  }
  return { lines: out };
}

/* ------------------------------------------------------------------ */
/* Derived values                                                      */
/* ------------------------------------------------------------------ */

const round2 = (n: number) => Math.round(n * 100) / 100;

export function balanceOf(s: LiveState, customerId: string): number {
  let b = 0;
  for (const x of s.entries) {
    if (x.customerId !== customerId) continue;
    if (x.kind === "credit" && x.status === "signed") b += x.amount;
    if (x.kind === "payment" && !x.checkoutId && (x.status === "settled" || x.status === "queued")) b -= x.amount;
  }
  return Math.max(0, round2(b));
}

/** credits awaiting the customer's signature */
export function pendingOf(s: LiveState, customerId: string): Entry[] {
  return s.entries.filter((x) => x.customerId === customerId && x.kind === "credit" && x.status === "pending");
}

/** Close Elder purchases waiting for the elder's SMS code at the counter */
export function elderPendingOf(s: LiveState, customerId: string): Entry[] {
  return s.entries.filter((x) => x.customerId === customerId && x.kind === "credit" && x.status === "pending_elder_otp");
}

/** A line goes into the SHA-256 audit chain once it is decided: a purchase still waiting for the elder's code is not sealed yet. */
export const chainable = (e: Pick<Entry, "status">) => e.status !== "pending_elder_otp";

export function oldestOpenDays(s: LiveState, customerId: string, now: number): number {
  if (balanceOf(s, customerId) <= 0) return 0;
  const credits = s.entries.filter((x) => x.customerId === customerId && x.kind === "credit" && x.status === "signed").sort((a, b) => a.createdAt - b.createdAt);
  // FIFO: payments clear the oldest credit first
  let paid = s.entries.filter((x) => x.customerId === customerId && x.kind === "payment" && !x.checkoutId && x.status !== "rejected").reduce((a, x) => a + x.amount, 0);
  for (const c of credits) {
    if (paid >= c.amount) { paid -= c.amount; continue; }
    return Math.max(0, Math.floor((now - c.createdAt) / 86400e3));
  }
  return 0;
}

export function totalOwed(s: LiveState): number {
  return round2(s.customers.reduce((a, c) => a + balanceOf(s, c.id), 0));
}

export function digitalToday(s: LiveState, now: number): number {
  const start = now - (now % 86400e3);
  return round2(s.entries.filter((x) => x.kind === "payment" && x.createdAt >= start && x.source !== "cash" && x.status !== "rejected").reduce((a, x) => a + x.amount, 0));
}

const DAY = 86400e3;
const dayStart = (now: number) => now - (now % DAY);

/** cash repayments waiting for this customer to confirm them */
export function toConfirmOf(s: LiveState, customerId: string): Entry[] {
  return s.entries.filter((x) => x.customerId === customerId && x.kind === "payment" && x.confirm === "waiting");
}

/* ---------------------------- Withdrawals ---------------------------- */

/** instant bank transfer or cash pickup; next-day bank transfers are free */
export const PAYOUT_FEE = 2;
export const PAYOUT_MIN = 10;
/** a new bank account, and payments from a customer with a blocked fraud attempt, wait 24 h */
export const HOLD_MS = 24 * 3600_000;
/** how much the shop can withdraw per day: more once the Deftar Score is strong */
export const payoutLimit = (s: LiveState) => (scoreOf(s).score >= 700 ? 5000 : 2000);

/** A Moroccan RIB: 24 digits (bank 3, city 3, account 16, key 2), the whole number divisible by 97. */
export function validRib(rib: string): boolean {
  if (!/^\d{24}$/.test(rib)) return false;
  let r = 0;
  for (const d of rib) r = (r * 10 + Number(d)) % 97;
  return r === 0;
}

export const payoutStatus = (p: Payout, now: number): "processing" | "paid" | "failed" => (p.failedAt ? "failed" : now >= p.eta ? "paid" : "processing");

/** Digital money the shop received and hasn't withdrawn (a failed withdrawal comes back). */
export function walletBalance(s: LiveState): number {
  const received = s.entries.filter((x) => x.kind === "payment" && x.status === "settled" && x.source !== "cash").reduce((a, x) => a + x.amount, 0);
  const out = (s.payouts ?? []).filter((p) => !p.failedAt).reduce((a, p) => a + p.amount + p.fee, 0);
  return round2(received - out);
}

/** Digital payments from a customer with an open (blocked) fraud attempt stay on hold for 24 h, or until the case is reviewed. */
export function heldBalance(s: LiveState, now: number): number {
  const flagged = new Set(s.alerts.filter((x) => x.status === "blocked").map((x) => x.customerId));
  return round2(s.entries.filter((x) => x.kind === "payment" && x.status === "settled" && x.source !== "cash" && flagged.has(x.customerId) && now - x.createdAt < HOLD_MS).reduce((a, x) => a + x.amount, 0));
}

export const withdrawable = (s: LiveState, now: number) => round2(Math.max(0, walletBalance(s) - heldBalance(s, now)));

export const withdrawnToday = (s: LiveState, now: number) => round2((s.payouts ?? []).filter((p) => !p.failedAt && p.createdAt >= dayStart(now)).reduce((a, p) => a + p.amount, 0));

/** Deftar Score 300–850 from signed history, co-sign rate and repayments. Explainable on purpose. */
export function scoreOf(s: LiveState): { score: number; factors: { label: string; value: string; weight: number }[] } {
  const credits = s.entries.filter((x) => x.kind === "credit");
  const signed = credits.filter((x) => x.status === "signed").length;
  const decided = credits.filter((x) => x.status === "signed" || x.status === "rejected").length;
  const coSign = decided ? signed / decided : 1;
  const payments = s.entries.filter((x) => x.kind === "payment" && x.status !== "rejected");
  const digital = payments.filter((x) => x.source !== "cash").length;
  const digitalShare = payments.length ? digital / payments.length : 0;
  const months = s.historyMonths + Math.floor(signed / 6);
  const historyPts = Math.min(1, months / 18) * 160;
  const coSignPts = coSign * 90;
  const repayPts = Math.min(1, payments.length / 4) * 90;
  const digitalPts = digitalShare * 60;
  const score = Math.round(Math.min(850, 300 + 150 + historyPts + coSignPts + repayPts + digitalPts - 60));
  return {
    score,
    factors: [
      { label: "Signed karné history", value: `${months} months`, weight: historyPts / 160 },
      { label: "Entries co-signed", value: `${Math.round(coSign * 100)}%`, weight: coSign },
      { label: "Repayments recorded", value: `${payments.length}`, weight: Math.min(1, payments.length / 4) },
      { label: "Digital repayments", value: `${Math.round(digitalShare * 100)}%`, weight: digitalShare },
    ],
  };
}

/**
 * Score coach: what each concrete action would add to the Deftar Score, computed by re-running scoreOf on a
 * "what if" copy of the ledger. Only actions that actually move the score are returned, best first.
 */
export function scoreCoach(s: LiveState, now = Date.now()): { action: string; n: number; points: number }[] {
  const base = scoreOf(s).score;
  const pending = s.entries.filter((x) => x.kind === "credit" && x.status === "pending");
  const fake = (k: number, kind: Entry["kind"], source: Entry["source"], status: Entry["status"]): Entry[] =>
    Array.from({ length: k }, (_, i) => ({ id: `coach-${kind}-${i}`, customerId: s.customers[0]?.id ?? "x", kind, amount: 10, source, status, createdAt: now }));
  const tries: { action: string; n: number; next: LiveState }[] = [
    { action: "Get the {n} waiting lines signed", n: pending.length, next: { ...s, entries: s.entries.map((x) => (x.status === "pending" && x.kind === "credit" ? { ...x, status: "signed" } : x)) } },
    { action: "Record {n} more co-signed lines", n: 6, next: { ...s, entries: [...fake(6, "credit", "manual", "signed"), ...s.entries] } },
    { action: "Collect {n} repayments by QR instead of cash", n: 3, next: { ...s, entries: [...fake(3, "payment", "qr", "settled"), ...s.entries] } },
  ];
  return tries.filter((t) => t.n > 0).map((t) => ({ action: t.action, n: t.n, points: scoreOf(t.next).score - base })).filter((t) => t.points > 0).sort((a, b) => b.points - a.points);
}

export const OFFER_THRESHOLD = 650;

/* ------------------------------------------------------------------ */
/* Reducer                                                             */
/* ------------------------------------------------------------------ */

const fail = (state: LiveState, error: string): ApplyResult => ({ state, error });
const ok = (state: LiveState): ApplyResult => ({ state: withOffer({ ...state, version: state.version + 1 }) });

function withOffer(s: LiveState): LiveState {
  if (s.offer) return s;
  if (scoreOf(s).score < OFFER_THRESHOLD) return s;
  return { ...s, offer: { amount: 15000, rate: "1.4% / month", repay: "6% of each day's digital takings", partner: "Grossiste Atlas Distribution", status: "available" } };
}

const money = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n > 0 && n <= 100000;

export function applyAction(s: LiveState, a: Action, now: number): ApplyResult {
  switch (a.type) {
    case "createCheckout": {
      if (!a.id || a.id.length > 100 || !Array.isArray(a.lines) || !a.lines.length || a.lines.length > 30) return fail(s, "Choose at least one item");
      if (a.customerId && !s.customers.some((c) => c.id === a.customerId)) return fail(s, "Unknown customer");
      if (a.lines.some((l) => !Number.isInteger(l.qty) || l.qty < 1 || l.qty > 999)) return fail(s, "Check the item quantities and prices");
      if ((s.checkouts ?? []).some((c) => c.id === a.id)) return { state: s };
      const shop = shopLines(s, a.lines);
      if ("error" in shop) return fail(s, shop.error);
      const lines = shop.lines;
      const amount = linesTotal(lines);
      if (!money(amount)) return fail(s, "Enter an amount above 0");
      const checkout: Checkout = { id: a.id, customerId: a.customerId, amount, lines, createdAt: now, expiresAt: now + (a.customerId ? CHECKOUT_REMOTE_MS : CHECKOUT_COUNTER_MS), status: "open" };
      return ok({ ...s, checkouts: [...(s.checkouts ?? []).filter((c) => c.status === "paid" || c.expiresAt > now), checkout] });
    }
    case "payCheckout": {
      const checkout = s.checkouts?.find((c) => c.id === a.checkoutId);
      const c = s.customers.find((c) => c.id === a.customerId);
      if (!checkout) return fail(s, "Checkout not found");
      if (!c) return fail(s, "Please sign in");
      if (checkout.customerId && checkout.customerId !== c.id) return fail(s, "This checkout belongs to another customer");
      if (checkout.status === "paid") return checkout.paidBy === c.id ? { state: s } : fail(s, "This checkout has already been paid");
      if (checkout.expiresAt <= now) return fail(s, "This QR has expired. Ask the shop for a new one.");
      if (a.method !== "qr" && a.method !== "wallet") return fail(s, "Choose a payment method");
      if (a.method === "wallet" && s.alerts.some((x) => x.customerId === c.id && x.status === "blocked")) return fail(s, "Wallet transfers are locked after a blocked attack");
      if (a.method === "wallet" && c.wallet < checkout.amount) return fail(s, `Your wallet has only ${c.wallet.toFixed(2)} DH. Top up first.`);
      const id = `purchase-${checkout.id}`;
      const entry: Entry = { id, checkoutId: checkout.id, customerId: c.id, kind: "payment", amount: checkout.amount, source: a.method, status: "settled", createdAt: now, lines: checkout.lines, items: checkout.lines.map((l) => `${l.name} ×${l.qty}`).join(", ") };
      return ok({ ...s,
        customers: a.method === "wallet" ? s.customers.map((x) => x.id === c.id ? { ...x, wallet: round2(x.wallet - checkout.amount) } : x) : s.customers,
        entries: [entry, ...s.entries],
        checkouts: s.checkouts!.map((x) => x.id === checkout.id ? { ...x, status: "paid", paidAt: now, paidBy: c.id, paymentId: id } : x),
      });
    }
    case "openShop": {
      const name = a.name.trim().replace(/\s+/g, " ");
      const owner = a.owner.trim().replace(/\s+/g, " ");
      if (!a.ownerUid) return fail(s, "Please sign in");
      if (s.merchant.ownerUid && s.merchant.ownerUid !== a.ownerUid) return fail(s, "This shop already has an owner");
      if (name.length < 2 || name.length > 40) return fail(s, "Enter your shop's name (2 to 40 characters)");
      if (a.city.trim().length > 40) return fail(s, "City name is too long");
      return ok({ ...s, merchant: { ...s.merchant, name, city: a.city.trim(), owner: owner || s.merchant.owner, first: (owner || s.merchant.owner).split(" ")[0] ?? "", ownerUid: a.ownerUid, since: s.merchant.ownerUid ? s.merchant.since : new Date(now).getUTCFullYear() } });
    }
    case "saveItem": {
      const name = a.name.trim().replace(/\s+/g, " ");
      if (!a.id || a.id.length > 60) return fail(s, "Invalid item");
      if (name.length < 2 || name.length > 40) return fail(s, "Enter the item's name (2 to 40 characters)");
      if (!money(a.price)) return fail(s, "Enter a price above 0");
      if (typeof a.description !== "string" || a.description.length > 200) return fail(s, "Keep the description under 200 characters");
      if (a.stock !== null && (!Number.isInteger(a.stock) || a.stock < 0 || a.stock > 100000)) return fail(s, "Stock must be a whole number");
      if (a.status !== "draft" && a.status !== "published") return fail(s, "Choose draft or published");
      if (a.image !== undefined && (typeof a.image !== "string" || !/^\/api\/items\/[\w-]+\/image(\?v=\d+)?$/.test(a.image))) return fail(s, "Invalid image");
      const items = s.items ?? [];
      const prev = items.find((x) => x.id === a.id);
      const item: StoreItem = {
        id: a.id, name, price: round2(a.price), description: a.description.trim(), image: a.image ?? prev?.image, stock: a.stock, status: a.status,
        createdAt: prev?.createdAt ?? now, updatedAt: now,
        publishedAt: a.status === "published" ? (prev?.publishedAt ?? now) : prev?.publishedAt,
      };
      return ok({ ...s, items: prev ? items.map((x) => (x.id === a.id ? item : x)) : [item, ...items] });
    }
    case "deleteItem": {
      if (!(s.items ?? []).some((x) => x.id === a.id)) return fail(s, "Item not found");
      return ok({ ...s, items: (s.items ?? []).filter((x) => x.id !== a.id) });
    }

    case "addCredit": {
      const c = s.customers.find((x) => x.id === a.customerId);
      if (!c) return fail(s, "Unknown customer");
      let lines: ReceiptLine[] | undefined;
      if (a.lines?.length) {
        const r = shopLines(s, a.lines);
        if ("error" in r) return fail(s, r.error);
        lines = r.lines;
      }
      const amt = lines?.length ? linesTotal(lines) : a.amount;
      if (!money(amt)) return fail(s, "Enter an amount above 0");
      if (s.entries.some((x) => x.id === a.id)) return ok(s);
      const elder = c.accountType === "CLOSE_ELDER";
      // a counter-confirmed karné: the purchase waits for a 4-digit code (SMS, or WhatsApp photo receipt + PIN)
      const hold: CounterChannel | undefined = c.counter ?? (elder ? "sms" : undefined);
      if (hold && a.offline) return fail(s, hold === "whatsapp" ? "This purchase needs a connection: the customer confirms it with a WhatsApp PIN" : "An elder's purchase needs a connection: the elder confirms it with an SMS code");
      const amount = round2(amt);
      const exposure = balanceOf(s, c.id) + pendingOf(s, c.id).reduce((t, x) => t + x.amount, 0) + elderPendingOf(s, c.id).reduce((t, x) => t + x.amount, 0);
      if (exposure + amount > c.limit) return fail(s, `Over ${c.name.split(" ")[0]}'s limit of ${c.limit} DH`);
      const items = a.items?.trim() || (lines?.length ? lines.map((l) => (l.qty > 1 ? `${l.name} ×${l.qty}` : l.name)).join(", ") : undefined);
      const entry: Entry = { id: a.id, customerId: c.id, kind: "credit", amount, items, lines: lines?.length ? lines : undefined, source: a.source, status: hold ? "pending_elder_otp" : "pending", createdAt: now, offline: a.offline, ...(hold ? { counterChannel: hold } : {}) };
      return ok({ ...s, entries: [entry, ...s.entries] });
    }

    case "confirmElderOtp": {
      const entry = s.entries.find((x) => x.id === a.entryId);
      if (!entry || entry.kind !== "credit") return fail(s, "Entry not found");
      if (entry.status === "signed" && entry.confirmedBy) return ok(s);
      if (entry.status !== "pending_elder_otp") return fail(s, "This purchase can no longer be confirmed");
      const by: ConfirmedBy = a.by === "WHATSAPP_VISUAL_PIN" || a.by === "SMS_OTP" ? a.by : "ELDER_SMS_OTP";
      return ok({ ...s, entries: s.entries.map((x) => (x.id === entry.id ? { ...x, status: "signed", signedWith: "sms", signedAt: now, confirmedBy: by } : x)) });
    }

    case "closeElderOtp": {
      const entry = s.entries.find((x) => x.id === a.entryId);
      if (!entry || entry.kind !== "credit") return fail(s, "Entry not found");
      if (entry.status === a.status) return ok(s);
      if (entry.status !== "pending_elder_otp") return fail(s, "This purchase can no longer be confirmed");
      if (a.status !== "expired" && a.status !== "rejected") return fail(s, "Invalid action");
      return ok({ ...s, entries: s.entries.map((x) => (x.id === entry.id ? { ...x, status: a.status, closedAt: now } : x)) });
    }

    case "sign": {
      // a credit line is signed; a cash repayment is confirmed (both sides then hold the same record)
      const entry = s.entries.find((x) => x.id === a.entryId);
      const cash = entry?.kind === "payment" && !!entry.confirm;
      if (!entry || (entry.kind !== "credit" && !cash)) return fail(s, "Entry not found");
      if (cash ? entry.confirm === "confirmed" : entry.status === "signed") return ok(s);
      if (!cash && entry.status !== "pending") return fail(s, "This entry can no longer be signed");
      const c = s.customers.find((x) => x.id === entry.customerId)!;
      if (a.method === "pin" && a.pin !== c.pin) return fail(s, "Wrong PIN");
      const done = cash ? { confirm: "confirmed" as const } : { status: "signed" as const };
      return ok({ ...s, entries: s.entries.map((x) => (x.id === entry.id ? { ...x, ...done, signedWith: a.method, signedAt: now } : x)) });
    }

    case "reject": {
      const entry = s.entries.find((x) => x.id === a.entryId);
      // "this cash payment isn't right": the shop is told; the amount stays until they sort it out together
      if (entry?.kind === "payment" && entry.confirm) {
        if (entry.confirm === "disputed") return ok(s);
        if (entry.confirm !== "waiting") return fail(s, "This payment is already confirmed");
        return ok({ ...s, entries: s.entries.map((x) => (x.id === entry.id ? { ...x, confirm: "disputed" } : x)) });
      }
      if (!entry || entry.status !== "pending") return fail(s, "Entry not found");
      return ok({ ...s, entries: s.entries.map((x) => (x.id === entry.id ? { ...x, status: "rejected" } : x)) });
    }

    case "pay": {
      const c = s.customers.find((x) => x.id === a.customerId);
      if (!c) return fail(s, "Unknown customer");
      if (a.payer && a.payer !== c.id && !(c.family ?? []).includes(a.payer)) return fail(s, "Only family members linked to this tab can pay it");
      if (a.payer && a.payer !== c.id && a.method === "wallet") return fail(s, "Choose a payment method");
      if (!money(a.amount)) return fail(s, "Enter an amount above 0");
      if (s.entries.some((x) => x.id === a.id)) return ok(s);
      if (s.alerts.some((x) => x.customerId === c.id && x.status === "blocked") && a.method === "wallet") return fail(s, "Wallet transfers are locked after a blocked attack");
      const owed = balanceOf(s, c.id);
      if (owed <= 0) return fail(s, "Nothing to pay: the tab is settled");
      const amount = round2(Math.min(a.amount, owed));
      // paying more than the tab by card or tap: the rest goes to the customer's own wallet (never someone else's, never offline)
      const extra = round2(a.amount - amount);
      const toWallet = (a.method === "qr" || a.method === "tap") && !a.offline && (!a.payer || a.payer === c.id);
      if (extra > 0.009 && !toWallet) return fail(s, `The tab is only ${owed.toFixed(2)} DH`);
      if (extra > 5000) return fail(s, "Top up between 1 and 5,000 DH");
      if (a.offline && amount > 500) return fail(s, "Offline payments are capped at 500 DH");
      const entry: Entry = {
        id: a.id, customerId: c.id, kind: "payment", amount, source: a.method,
        status: a.offline ? "queued" : "settled", createdAt: now, offline: a.offline,
        ...(a.method === "cash" ? { confirm: "waiting" as const } : {}),
      };
      if (a.method === "wallet" && c.wallet + 0.001 < amount) return fail(s, `Your wallet has only ${c.wallet.toFixed(2)} DH. Top up first.`);
      const topup: Entry[] = extra > 0.009 ? [{ id: `${a.id}-wallet`, customerId: c.id, kind: "topup", amount: extra, source: a.method, status: "settled", createdAt: now }] : [];
      const walletDelta = a.method === "wallet" ? -amount : topup.length ? extra : 0;
      const cashToday = a.method === "cash" ? s.merchant.cashToday + amount : s.merchant.cashToday;
      const customers = walletDelta ? s.customers.map((x) => (x.id === c.id ? { ...x, wallet: round2(x.wallet + walletDelta) } : x)) : s.customers;
      return ok({ ...s, customers, merchant: { ...s.merchant, cashToday }, entries: [...topup, entry, ...s.entries] });
    }

    case "topUp": {
      const c = s.customers.find((x) => x.id === a.customerId);
      if (!c) return fail(s, "Unknown customer");
      if (!money(a.amount) || a.amount > 5000) return fail(s, "Top up between 1 and 5,000 DH");
      if (s.entries.some((x) => x.id === a.id)) return ok(s);
      const amount = round2(a.amount);
      const entry: Entry = { id: a.id, customerId: c.id, kind: "topup", amount, source: "qr", status: "settled", createdAt: now };
      return ok({ ...s, customers: s.customers.map((x) => (x.id === c.id ? { ...x, wallet: round2(x.wallet + amount) } : x)), entries: [entry, ...s.entries] });
    }

    case "sync": {
      if (!s.entries.some((x) => x.status === "queued")) return ok(s);
      return ok({ ...s, entries: s.entries.map((x) => (x.status === "queued" ? { ...x, status: "settled" } : x)) });
    }

    case "anonymizeCustomer": {
      // the shop keeps its (settled) records; the person's name, phone and PIN are gone
      return ok({ ...s, customers: s.customers.map((x) => (x.id === a.customerId ? { ...x, name: "Deleted account", phone: "—", pin: "", limit: 0 } : x)) });
    }
    case "setCustomerPin": {
      if (!/^\d{4}$/.test(a.pin)) return fail(s, "PIN must be 4 digits");
      if (!s.customers.some((x) => x.id === a.customerId)) return ok(s);
      return ok({ ...s, customers: s.customers.map((x) => (x.id === a.customerId ? { ...x, pin: a.pin } : x)) });
    }
    case "addCustomer": {
      const name = a.name.trim();
      if (name.length < 2) return fail(s, "Enter the customer's name");
      if (!/^\d{4}$/.test(a.pin)) return fail(s, "PIN must be 4 digits");
      if (!money(a.limit)) return fail(s, "Set a credit limit");
      if (s.customers.some((x) => x.id === a.id)) return ok(s);
      const hue = (s.customers.length * 67 + 40) % 360;
      return ok({ ...s, customers: [...s.customers, { id: a.id, name, phone: a.phone || "—", hue, limit: round2(a.limit), since: "2026", pin: a.pin, wallet: 0, ...(a.accountType === "CLOSE_ELDER" ? { accountType: a.accountType } : {}), ...(a.counter === "sms" || a.counter === "whatsapp" ? { counter: a.counter } : {}) }] });
    }

    case "setCounter": {
      if (a.counter !== null && a.counter !== "sms" && a.counter !== "whatsapp") return fail(s, "Invalid action");
      if (!s.customers.some((x) => x.id === a.customerId)) return fail(s, "Customer not found");
      return ok({ ...s, customers: s.customers.map((x) => {
        if (x.id !== a.customerId) return x;
        const { counter: _old, ...rest } = x; // eslint-disable-line @typescript-eslint/no-unused-vars
        return a.counter ? { ...rest, counter: a.counter } : rest;
      }) });
    }

    case "setLimit": {
      if (!money(a.limit)) return fail(s, "Set a credit limit");
      return ok({ ...s, customers: s.customers.map((x) => (x.id === a.customerId ? { ...x, limit: round2(a.limit) } : x)) });
    }

    case "simulateFraud": {
      const c = s.customers.find((x) => x.id === a.customerId);
      if (!c) return fail(s, "Unknown customer");
      if (s.alerts.some((x) => x.id === a.id)) return ok(s);
      // scored on the server by the trained model (fraud-model.ts, attached in server-store); rules as fallback
      const verdict = a.verdict ?? { score: 0.94, factors: [{ label: "SIM re-issued recently", weight: 0.31 }, { label: "New device, no biometric binding", weight: 0.24 }, { label: "Impossible travel", weight: 0.18 }, { label: "Unusual amount", weight: 0.13 }, { label: "Brand-new beneficiary wallet", weight: 0.08 }], model: undefined };
      const alert: FraudAlert = {
        id: a.id, customerId: c.id, amount: round2(a.amount), city: "Tanger", device: "Unknown Android · first seen 4 min ago", score: verdict.score, at: now, status: "blocked",
        factors: verdict.factors, model: verdict.model,
      };
      return ok({ ...s, alerts: [alert, ...s.alerts] });
    }

    case "grantConsent": {
      const c = s.customers.find((x) => x.id === a.customerId);
      if (!c) return fail(s, "Unknown customer");
      if (!a.lender.trim() || a.lender.length > 60 || !(a.hours > 0 && a.hours <= 24 * 30)) return fail(s, "Choose who can see it and for how long");
      if ((c.grants ?? []).some((g) => g.id === a.id)) return ok(s);
      const g: Grant = { id: a.id, lender: a.lender.trim(), scope: a.scope === "score" ? "score" : "score+totals", at: now, until: now + a.hours * 3_600_000 };
      return ok({ ...s, customers: s.customers.map((x) => (x.id === c.id ? { ...x, grants: [g, ...(x.grants ?? [])] } : x)) });
    }
    case "revokeConsent": {
      const c = s.customers.find((x) => x.id === a.customerId);
      if (!c || !(c.grants ?? []).some((g) => g.id === a.grantId)) return fail(s, "Entry not found");
      return ok({ ...s, customers: s.customers.map((x) => (x.id === c.id ? { ...x, grants: (x.grants ?? []).map((g) => (g.id === a.grantId && !g.revokedAt ? { ...g, revokedAt: now } : g)) } : x)) });
    }

    case "resolveFraud":
      return ok({ ...s, alerts: s.alerts.map((x) => (x.id === a.alertId ? { ...x, status: a.status } : x)) });

    case "setPayoutAccount": {
      const rib = String(a.rib ?? "").replace(/[\s-]/g, "");
      if (!validRib(rib)) return fail(s, "This RIB isn't valid. Check the 24 digits.");
      if (!s.merchant.owner) return fail(s, "Open your shop first");
      const prev = s.payoutAccount;
      if (prev && !prev.demo && prev.bank === rib.slice(0, 3) && prev.last4 === rib.slice(-4)) return { state: s };
      return ok({ ...s, payoutAccount: { holder: s.merchant.owner, bank: rib.slice(0, 3), last4: rib.slice(-4), addedAt: now } });
    }

    case "withdraw": {
      if (!a.id || a.id.length > 100) return fail(s, "Invalid withdrawal");
      if ((s.payouts ?? []).some((p) => p.id === a.id)) return { state: s };
      if (a.to !== "bank" && a.to !== "agent") return fail(s, "Choose where the money goes");
      const speed = a.to === "agent" ? "instant" : a.speed;
      if (speed !== "instant" && speed !== "nextday") return fail(s, "Choose instant or tomorrow");
      if (!money(a.amount) || a.amount < PAYOUT_MIN) return fail(s, "Withdraw at least 10 DH");
      const amount = round2(a.amount);
      if (a.to === "bank") {
        if (!s.payoutAccount) return fail(s, "Add your bank account (RIB) first");
        if (now < s.payoutAccount.addedAt + HOLD_MS) return fail(s, "A new bank account can receive money 24 hours after it was added");
      }
      const fee = speed === "instant" ? PAYOUT_FEE : 0;
      const free = withdrawable(s, now);
      if (amount + fee > free + 0.001) return fail(s, `You can withdraw up to ${Math.max(0, free - fee).toFixed(2)} DH`);
      const left = payoutLimit(s) - withdrawnToday(s, now);
      if (amount > left + 0.001) return fail(s, `Daily limit reached: ${Math.max(0, left).toFixed(2)} DH left today`);
      // next-day transfers arrive at 09:00 Morocco time (08:00 UTC) the next day
      const p: Payout = { id: a.id, amount, fee, to: a.to, speed, createdAt: now, eta: speed === "instant" ? now : dayStart(now) + DAY + 8 * 3600_000 };
      return ok({ ...s, payouts: [p, ...(s.payouts ?? [])] });
    }

    case "failPayout": {
      const p = (s.payouts ?? []).find((x) => x.id === a.id);
      if (!p) return fail(s, "Withdrawal not found");
      if (p.failedAt) return { state: s };
      if (payoutStatus(p, now) !== "processing") return fail(s, "This withdrawal was already paid");
      const reason = String(a.reason ?? "").trim().slice(0, 80) || "Returned by the bank";
      return ok({ ...s, payouts: s.payouts!.map((x) => (x.id === p.id ? { ...x, failedAt: now, reason } : x)) });
    }

    case "acceptOffer":
      if (!s.offer) return fail(s, "No offer yet");
      if (s.offer.status === "accepted") return ok(s);
      return ok({ ...s, offer: { ...s.offer, status: "accepted", acceptedAt: now } });
  }
}


