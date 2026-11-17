/**
 * Dafter live model: the single source of truth shared by server and clients.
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

export const linesTotal = (l: ReceiptLine[]) => Math.round(l.reduce((a, x) => a + x.qty * x.price, 0) * 100) / 100;

export type Customer = {
  id: string;
  name: string;
  phone: string; // display only, masked
  hue: number;
  limit: number;
  since: string;
  pin: string; // demo PIN for the prototype (never do this in production)
  wallet: number; // money the customer holds in their Dafter wallet (DH)
  /** relatives who may pay this tab (one household, several payers) */
  family?: string[];
  /** who may see this customer's Dafter Pass, for how long (Law 09-08: explicit, time-boxed, revocable) */
  grants?: Grant[];
};
export type Grant = { id: string; lender: string; scope: "score" | "score+totals"; at: number; until: number; revokedAt?: number };

export type Entry = {
  id: string;
  customerId: string;
  kind: "credit" | "payment" | "topup";
  amount: number;
  items?: string;
  /** itemised receipt: what was actually taken, so the customer can check before signing */
  lines?: ReceiptLine[];
  source: "voice" | "manual" | PayMethod;
  status: "pending" | "signed" | "rejected" | "settled" | "queued";
  createdAt: number;
  signedWith?: SignMethod;
  signedAt?: number;
  offline?: boolean;
  /** An immediate purchase, separate from repayment of an existing credit tab. */
  checkoutId?: string;
};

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

export type LiveState = {
  checkouts?: Checkout[];
  version: number;
  merchant: { id: string; name: string; owner: string; first: string; city: string; since: number; cashToday: number };
  customers: Customer[];
  entries: Entry[];
  alerts: FraudAlert[];
  offer: Offer | null;
  /** months of signed history before the app (seeded) — feeds the score */
  historyMonths: number;
};

export type Action =
  | { type: "createCheckout"; id: string; customerId?: string; lines: ReceiptLine[] }
  | { type: "payCheckout"; checkoutId: string; customerId: string; method: "qr" | "wallet" }
  | { type: "addCredit"; id: string; customerId: string; amount: number; items?: string; lines?: ReceiptLine[]; source: "voice" | "manual"; offline?: boolean }
  | { type: "topUp"; id: string; customerId: string; amount: number }
  | { type: "sign"; entryId: string; method: SignMethod; pin?: string }
  | { type: "reject"; entryId: string }
  | { type: "pay"; id: string; customerId: string; amount: number; method: PayMethod; offline?: boolean; payer?: string }
  | { type: "grantConsent"; id: string; customerId: string; lender: string; scope: Grant["scope"]; hours: number }
  | { type: "revokeConsent"; customerId: string; grantId: string }
  | { type: "sync" } // settles queued offline payments
  | { type: "addCustomer"; id: string; name: string; phone: string; limit: number; pin: string }
  | { type: "setLimit"; customerId: string; limit: number }
  | { type: "simulateFraud"; id: string; customerId: string; amount: number; verdict?: { score: number; factors: { label: string; weight: number }[]; model?: FraudAlert["model"] } }
  | { type: "resolveFraud"; alertId: string; status: "confirmed" | "cleared" }
  | { type: "acceptOffer" }
  | { type: "reset" };

export type ApplyResult = { state: LiveState; error?: string };

/* ------------------------------------------------------------------ */
/* Seed                                                                */
/* ------------------------------------------------------------------ */

export const MERCHANT_ID = "hanout-si-ahmed";

export function seedState(now: number): LiveState {
  const h = 3600e3;
  const d = 24 * h;
  const customers: Customer[] = [
    { id: "c-fatima", name: "Fatima Zahra B.", phone: "+212 6•• •• 47", hue: 274, limit: 1000, since: "2019", pin: "1234", wallet: 54, family: ["c-hamza"] },
    { id: "c-youssef", name: "Youssef El Idrissi", phone: "+212 6•• •• 12", hue: 27, limit: 1300, since: "2021", pin: "1234", wallet: 0 },
    { id: "c-benali", name: "Mme Benali", phone: "+212 6•• •• 80", hue: 165, limit: 800, since: "2008", pin: "1234", wallet: 120 },
    { id: "c-hamza", name: "Hamza A.", phone: "+212 7•• •• 03", hue: 75, limit: 300, since: "2025", pin: "1234", wallet: 35, family: ["c-fatima"] },
    { id: "c-khadija", name: "Khadija Amrani", phone: "+212 6•• •• 59", hue: 320, limit: 600, since: "2016", pin: "1234", wallet: 80 },
    { id: "c-omar", name: "Omar Tazi", phone: "+212 6•• •• 31", hue: 220, limit: 500, since: "2012", pin: "1234", wallet: 210 },
  ];
  const e = (id: string, customerId: string, kind: Entry["kind"], amount: number, ago: number, items?: string, source: Entry["source"] = kind === "credit" ? "voice" : "qr"): Entry => ({
    id, customerId, kind, amount, items, source,
    status: kind === "credit" ? "signed" : "settled",
    createdAt: now - ago, signedWith: kind === "credit" ? "fingerprint" : undefined, signedAt: kind === "credit" ? now - ago + 60e3 : undefined,
  });
  const entries: Entry[] = [
    { ...e("s-1", "c-fatima", "credit", 214, 9 * d, "Flour, oil, tea"), lines: [{ name: "Flour 5kg", qty: 2, price: 30 }, { name: "Olive oil 1L", qty: 2, price: 72.5 }, { name: "Tea 200g", qty: 1, price: 9 }] },
    { ...e("s-2", "c-fatima", "credit", 98, 4 * d, "Milk, eggs, bread"), lines: [{ name: "Milk 1L", qty: 8, price: 7 }, { name: "Eggs ×6", qty: 4, price: 9 }, { name: "Bread", qty: 4, price: 1.5 }] },
    e("s-3", "c-youssef", "credit", 860, 38 * d, "Monthly groceries"),
    e("s-4", "c-youssef", "credit", 380, 21 * d, "Gas bottle, rice"),
    e("s-5", "c-benali", "credit", 540, 14 * d, "Groceries"),
    e("s-6", "c-hamza", "credit", 120, 4 * d, "Bread, milk"),
    e("s-7", "c-khadija", "credit", 86, 2 * d, "Bread, milk, eggs"),
    e("s-8", "c-omar", "credit", 150, 12 * d, "Groceries"),
    e("s-9", "c-omar", "payment", 150, 3 * d, undefined, "qr"),
  ];
  return {
    version: 1,
    merchant: { id: MERCHANT_ID, name: "Hanout Si Ahmed", owner: "Ahmed Berrada", first: "Ahmed", city: "Fès · Bab Ftouh", since: 1998, cashToday: 1180 },
    customers,
    entries,
    alerts: [],
    offer: null,
    historyMonths: 13,
  };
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

export function walletBalance(s: LiveState): number {
  return round2(s.entries.filter((x) => x.kind === "payment" && x.status === "settled" && x.source !== "cash").reduce((a, x) => a + x.amount, 0));
}

/** Dafter Score 300–850 from signed history, co-sign rate and repayments. Explainable on purpose. */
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
 * Score coach: what each concrete action would add to the Dafter Score, computed by re-running scoreOf on a
 * "what if" copy of the ledger. Only actions that actually move the score are returned, best first.
 */
export function scoreCoach(s: LiveState, now = Date.now()): { action: string; n: number; points: number }[] {
  const base = scoreOf(s).score;
  const pending = s.entries.filter((x) => x.kind === "credit" && x.status === "pending");
  const fake = (k: number, kind: Entry["kind"], source: Entry["source"], status: Entry["status"]): Entry[] =>
    Array.from({ length: k }, (_, i) => ({ id: `coach-${kind}-${i}`, customerId: s.customers[0]?.id ?? "x", kind, amount: 10, source, status, createdAt: now }));
  const tries: { action: string; n: number; next: LiveState }[] = [
    { action: "Get the {n} waiting lines signed", n: pending.length, next: { ...s, entries: s.entries.map((x) => (x.status === "pending" && x.kind === "credit" ? { ...x, status: "signed" } : x)) } },
    { action: "Record {n} more co-signed lines", n: 6, next: { ...s, entries: [...fake(6, "credit", "voice", "signed"), ...s.entries] } },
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
      if (a.lines.some((l) => !l.name.trim() || l.name.length > 40 || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > 999 || !money(l.price))) return fail(s, "Check the item quantities and prices");
      if ((s.checkouts ?? []).some((c) => c.id === a.id)) return { state: s };
      const lines = a.lines.map((l) => ({ name: l.name.trim(), qty: l.qty, price: round2(l.price) }));
      const amount = linesTotal(lines);
      if (!money(amount)) return fail(s, "Enter an amount above 0");
      const checkout: Checkout = { id: a.id, customerId: a.customerId, amount, lines, createdAt: now, expiresAt: now + 10 * 60_000, status: "open" };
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
    case "reset":
      return { state: { ...seedState(now), version: s.version + 1 } };

    case "addCredit": {
      const c = s.customers.find((x) => x.id === a.customerId);
      if (!c) return fail(s, "Unknown customer");
      const lines = a.lines?.filter((l) => l.qty > 0 && l.price > 0 && l.name.trim()).map((l) => ({ name: l.name.trim().slice(0, 40), qty: Math.round(l.qty), price: round2(l.price) }));
      const amt = lines?.length ? linesTotal(lines) : a.amount;
      if (!money(amt)) return fail(s, "Enter an amount above 0");
      if (s.entries.some((x) => x.id === a.id)) return ok(s);
      const amount = round2(amt);
      const exposure = balanceOf(s, c.id) + pendingOf(s, c.id).reduce((t, x) => t + x.amount, 0);
      if (exposure + amount > c.limit) return fail(s, `Over ${c.name.split(" ")[0]}'s limit of ${c.limit} DH`);
      const items = a.items?.trim() || (lines?.length ? lines.map((l) => (l.qty > 1 ? `${l.name} ×${l.qty}` : l.name)).join(", ") : undefined);
      const entry: Entry = { id: a.id, customerId: c.id, kind: "credit", amount, items, lines: lines?.length ? lines : undefined, source: a.source, status: "pending", createdAt: now, offline: a.offline };
      return ok({ ...s, entries: [entry, ...s.entries] });
    }

    case "sign": {
      const entry = s.entries.find((x) => x.id === a.entryId);
      if (!entry || entry.kind !== "credit") return fail(s, "Entry not found");
      if (entry.status === "signed") return ok(s);
      if (entry.status !== "pending") return fail(s, "This entry can no longer be signed");
      const c = s.customers.find((x) => x.id === entry.customerId)!;
      if (a.method === "pin" && a.pin !== c.pin) return fail(s, "Wrong PIN");
      return ok({ ...s, entries: s.entries.map((x) => (x.id === entry.id ? { ...x, status: "signed", signedWith: a.method, signedAt: now } : x)) });
    }

    case "reject": {
      const entry = s.entries.find((x) => x.id === a.entryId);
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
      if (a.amount - owed > 0.009) return fail(s, `The tab is only ${owed.toFixed(2)} DH`);
      if (a.offline && amount > 500) return fail(s, "Offline payments are capped at 500 DH");
      const entry: Entry = {
        id: a.id, customerId: c.id, kind: "payment", amount, source: a.method,
        status: a.offline ? "queued" : "settled", createdAt: now, offline: a.offline,
      };
      if (a.method === "wallet" && c.wallet + 0.001 < amount) return fail(s, `Your wallet has only ${c.wallet.toFixed(2)} DH. Top up first.`);
      const cashToday = a.method === "cash" ? s.merchant.cashToday + amount : s.merchant.cashToday;
      const customers = a.method === "wallet" ? s.customers.map((x) => (x.id === c.id ? { ...x, wallet: round2(x.wallet - amount) } : x)) : s.customers;
      return ok({ ...s, customers, merchant: { ...s.merchant, cashToday }, entries: [entry, ...s.entries] });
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

    case "addCustomer": {
      const name = a.name.trim();
      if (name.length < 2) return fail(s, "Enter the customer's name");
      if (!/^\d{4}$/.test(a.pin)) return fail(s, "PIN must be 4 digits");
      if (!money(a.limit)) return fail(s, "Set a credit limit");
      if (s.customers.some((x) => x.id === a.id)) return ok(s);
      const hue = (s.customers.length * 67 + 40) % 360;
      return ok({ ...s, customers: [...s.customers, { id: a.id, name, phone: a.phone || "—", hue, limit: round2(a.limit), since: "2026", pin: a.pin, wallet: 0 }] });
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

    case "acceptOffer":
      if (!s.offer) return fail(s, "No offer yet");
      if (s.offer.status === "accepted") return ok(s);
      return ok({ ...s, offer: { ...s.offer, status: "accepted", acceptedAt: now } });
  }
}

/* ------------------------------------------------------------------ */
/* Voice / text parsing: "zid l fatima 86 dirham w nos, zit w sukkar" */
/* ------------------------------------------------------------------ */

const NUM_WORDS: Record<string, number> = {
  wahed: 1, jouj: 2, tlata: 3, rb3a: 4, khamsa: 5, stta: 6, sb3a: 7, tmenya: 8, ts3oud: 9, "3achra": 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  un: 1, deux: 2, trois: 3, cinq: 5, dix: 10, vingt: 20, trente: 30, cinquante: 50, cent: 100,
};

export type ParsedEntry = { customerId?: string; customerName?: string; amount?: number; items?: string };

export function parseSpokenEntry(text: string, customers: Customer[]): ParsedEntry {
  const t = text.toLowerCase().replace(/[،,]/g, " ").replace(/\s+/g, " ").trim();
  // customer: best match on first name
  let best: Customer | undefined;
  for (const c of customers) {
    const first = c.name.toLowerCase().split(/[ .]/)[0];
    const alt = c.name.toLowerCase().replace(/^m(me|adame)\s+/, "").split(" ")[0];
    if (t.includes(first) || (alt.length > 2 && t.includes(alt))) { best = c; break; }
  }
  // amount: digits (86, 86.5, 86,5) + "w nos"/"et demi"/"and a half"
  let amount: number | undefined;
  const m = t.match(/(\d+(?:[.,]\d{1,2})?)/);
  if (m) amount = parseFloat(m[1].replace(",", "."));
  else for (const [w, v] of Object.entries(NUM_WORDS)) if (new RegExp(`\\b${w}\\b`).test(t)) { amount = (amount ?? 0) + v; }
  if (amount !== undefined && /(w nos|wa nos|nouss|et demi|and a half|w nss)/.test(t)) amount += 0.5;
  // items: what follows the currency word
  let items: string | undefined;
  const im = t.match(/(?:dirham|dh|درهم|dirhams)\s*(?:w nos|wa nos|et demi|and a half)?\s*(.*)$/);
  if (im && im[1]) items = im[1].replace(/^(w |wa |et |and )/, "").trim();
  if (items) items = items.replace(/\bzit\b/g, "oil").replace(/\bsukkar\b|\bsokkar\b/g, "sugar").replace(/\bkhobz\b/g, "bread").replace(/\bhlib\b|\bhalib\b/g, "milk").replace(/\batay\b/g, "tea").replace(/\bw\b/g, "&");
  return { customerId: best?.id, customerName: best?.name, amount, items: items ? items.charAt(0).toUpperCase() + items.slice(1) : undefined };
}
