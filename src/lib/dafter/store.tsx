"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type Customer = {
  id: string;
  name: string;
  short: string;
  hue: number;
  balance: number;
  limit: number;
  oldestDays: number;
  since: string;
  onTime: number;
};

export type EntryStatus = "pending" | "signed" | "settled" | "queued";
export type Method = "voice" | "qr" | "tap" | "cash" | "wallet";

export type Entry = {
  id: string;
  customerId: string;
  kind: "credit" | "payment";
  amount: number;
  items?: string;
  at: number;
  status: EntryStatus;
  method: Method;
};

export type RiskFactor = { label: string; weight: number };

export type Txn = {
  id: string;
  merchant: string;
  city: string;
  method: "QR" | "Tap" | "Wallet" | "Card" | "Ledger";
  amount: number;
  at: number;
  risk: number;
  status: "approved" | "blocked" | "queued" | "signed";
  ours?: boolean;
};

export type FraudCase = {
  id: string;
  amount: number;
  device: string;
  city: string;
  score: number;
  factors: RiskFactor[];
  at: number;
  resolution: "blocked" | "confirmed-fraud";
};

export type Offer = {
  amount: number;
  rate: string;
  repay: string;
  partner: string;
  status: "available" | "accepted";
};

export type MerchantScreen = "home" | "book" | "collect" | "grow";
export type CustomerScreen = "home" | "pay" | "pass";
export type ConsoleView = "live" | "risk" | "impact";

export type Overlay =
  | { kind: "none" }
  | { kind: "voice"; phase: "listening" | "parsed" }
  | { kind: "confirm"; entryId: string; phase: "ask" | "scanning" | "done" }
  | { kind: "pay"; phase: "choose" | "processing" | "done" }
  | { kind: "tap"; phase: "waiting" | "reading" | "done" }
  | { kind: "fraud" }
  | { kind: "offer"; phase: "view" | "accepted" };

export type State = {
  step: number;
  online: boolean;
  customers: Customer[];
  entries: Entry[];
  feed: Txn[];
  fraud: FraudCase | null;
  offer: Offer | null;
  score: number;
  takingsCash: number;
  takingsDigital: number;
  wallet: number;
  merchantScreen: MerchantScreen;
  customerScreen: CustomerScreen;
  consoleView: ConsoleView;
  merchantOverlay: Overlay;
  customerOverlay: Overlay;
  network: { merchants: number; volume: number; ledger: number; blocked: number };
  seq: number;
};

/* ------------------------------------------------------------------ */
/* Seed                                                                */
/* ------------------------------------------------------------------ */

export const MERCHANT = {
  name: "Hanout Si Ahmed",
  owner: "Ahmed Berrada",
  first: "Ahmed",
  city: "Fès · Bab Ftouh",
  since: 1998,
};

export const FATIMA = "c-fatima";

const seedCustomers = (): Customer[] => [
  { id: FATIMA, name: "Fatima Zahra B.", short: "FZ", hue: 274, balance: 312, limit: 1000, oldestDays: 9, since: "2019", onTime: 96 },
  { id: "c-youssef", name: "Youssef El Idrissi", short: "YE", hue: 27, balance: 1240, limit: 1200, oldestDays: 38, since: "2021", onTime: 71 },
  { id: "c-benali", name: "Mme Benali", short: "MB", hue: 165, balance: 540, limit: 800, oldestDays: 14, since: "2008", onTime: 93 },
  { id: "c-hamza", name: "Hamza (student)", short: "HA", hue: 75, balance: 120, limit: 300, oldestDays: 4, since: "2025", onTime: 88 },
  { id: "c-khadija", name: "Khadija Amrani", short: "KA", hue: 320, balance: 86, limit: 600, oldestDays: 2, since: "2016", onTime: 99 },
  { id: "c-omar", name: "Omar Tazi", short: "OT", hue: 220, balance: 0, limit: 500, oldestDays: 0, since: "2012", onTime: 100 },
];

const T0 = Date.UTC(2026, 10, 12, 9, 14);

const seedEntries = (): Entry[] => [
  { id: "e-3", customerId: "c-khadija", kind: "credit", amount: 86, items: "Bread, milk, eggs", at: T0 - 38 * 60e3, status: "signed", method: "voice" },
  { id: "e-2", customerId: "c-omar", kind: "payment", amount: 150, at: T0 - 71 * 60e3, status: "settled", method: "qr" },
  { id: "e-1", customerId: "c-benali", kind: "credit", amount: 64.5, items: "Tea, sugar", at: T0 - 125 * 60e3, status: "signed", method: "voice" },
];

const CITIES: [string, string][] = [
  ["Épicerie Nour", "Casablanca"],
  ["Hanout Bab Doukkala", "Marrakech"],
  ["Superette Al Amal", "Rabat"],
  ["Boutique Diallo", "Dakar"],
  ["Alimentation Yao", "Abidjan"],
  ["Hanout Tafraout", "Agadir"],
  ["Kiosque Rif", "Tanger"],
  ["Épicerie Ifrane", "Ifrane"],
  ["Mini-market Sow", "Thiès"],
  ["Hanout Oulad Ziane", "Casablanca"],
  ["Droguerie Atlas", "Meknès"],
  ["Boutique Koné", "Bamako"],
];
const METHODS: Txn["method"][] = ["QR", "Tap", "Wallet", "Card", "Ledger"];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function makeNetworkTxn(seq: number, at: number): Txn {
  const r = rng(seq * 7919 + 17);
  const [merchant, city] = CITIES[Math.floor(r() * CITIES.length)];
  const method = METHODS[Math.floor(r() * METHODS.length)];
  const amount = Math.round((8 + r() ** 2 * 420) * 2) / 2;
  const risk = Math.min(0.62, r() ** 3 * 0.7);
  return {
    id: `n-${seq}`,
    merchant,
    city,
    method,
    amount,
    at,
    risk,
    status: method === "Ledger" ? "signed" : "approved",
  };
}

const seedFeed = (): Txn[] =>
  Array.from({ length: 14 }, (_, i) => makeNetworkTxn(1000 - i, T0 - i * 41e3));

export const initialState = (): State => ({
  step: 0,
  online: true,
  customers: seedCustomers(),
  entries: seedEntries(),
  feed: seedFeed(),
  fraud: null,
  offer: null,
  score: 584,
  takingsCash: 1180,
  takingsDigital: 236,
  wallet: 236,
  merchantScreen: "home",
  customerScreen: "home",
  consoleView: "live",
  merchantOverlay: { kind: "none" },
  customerOverlay: { kind: "none" },
  network: { merchants: 18432, volume: 2_846_120, ledger: 41_908_550, blocked: 312 },
  seq: 1001,
});

/* ------------------------------------------------------------------ */
/* Scenario                                                            */
/* ------------------------------------------------------------------ */

export type Step = {
  id: string;
  title: string;
  darija?: string;
  caption: string;
  pillar: string;
  actor: "merchant" | "customer" | "network" | "all";
};

export const STEPS: Step[] = [
  {
    id: "karne",
    title: "The paper karné",
    caption:
      "Every hanout runs a credit notebook. It is unsigned, it gets lost, it causes disputes, and banks cannot see any of it.",
    pillar: "Problem",
    actor: "all",
  },
  {
    id: "voice",
    title: "Record credit by voice",
    darija: "« Zid l Fatima 86 dirham, zit w sukkar »",
    caption:
      "Ahmed speaks in Darija. Dafter parses customer, amount and items, then sends the entry to Fatima to co-sign. No typing, no literacy barrier.",
    pillar: "Inclusion · AI",
    actor: "merchant",
  },
  {
    id: "sign",
    title: "Fatima co-signs",
    caption:
      "The entry only counts once Fatima approves it: fingerprint on a smartphone, a PIN if her phone has no sensor, or an SMS reply from any basic phone. A signed ledger ends disputes and becomes verifiable credit data.",
    pillar: "Trust · Digital ID",
    actor: "customer",
  },
  {
    id: "pay",
    title: "Settle the tab by QR",
    caption:
      "Fatima pays 200 DH from her bank card through the HPS switch. Ahmed is settled in seconds and both ledgers update together.",
    pillar: "Payments",
    actor: "customer",
  },
  {
    id: "offline",
    title: "Offline in the medina",
    caption:
      "The connection drops. Ahmed still accepts a tap-on-phone payment using a signed offline token (capped at 500 DH), and it syncs as soon as he is back online.",
    pillar: "Resilience",
    actor: "merchant",
  },
  {
    id: "fraud",
    title: "Stop the SIM-swap attack",
    caption:
      "Someone tries to spend 2,400 DH from Fatima's wallet on a new device in another city. The risk engine scores it 0.94 and blocks it, with reasons a human can read.",
    pillar: "Security · AI",
    actor: "network",
  },
  {
    id: "credit",
    title: "The notebook becomes credit",
    caption:
      "Fourteen months of signed entries lift Ahmed's Dafter Score to 712. That unlocks 15,000 DH of stock financing, repaid automatically at 6% of each day's digital takings.",
    pillar: "Business model",
    actor: "merchant",
  },
  {
    id: "impact",
    title: "Measured impact",
    caption:
      "Every signed entry is measurable: informal credit made visible, merchants financed, women-led shops, fraud prevented. These are the KPIs we report to HPS and Bank Al-Maghrib.",
    pillar: "Impact",
    actor: "network",
  },
];

/* ------------------------------------------------------------------ */
/* Reducer                                                             */
/* ------------------------------------------------------------------ */

export type Action =
  | { type: "reset" }
  | { type: "tick"; at: number }
  | { type: "merchantScreen"; screen: MerchantScreen }
  | { type: "customerScreen"; screen: CustomerScreen }
  | { type: "consoleView"; view: ConsoleView }
  | { type: "merchantOverlay"; overlay: Overlay }
  | { type: "customerOverlay"; overlay: Overlay }
  | { type: "setStep"; step: number }
  | { type: "prepareStep"; step: number; at: number }
  // scenario mutations
  | { type: "voiceRecord"; at: number }
  | { type: "sign"; at: number }
  | { type: "pay"; at: number; amount?: number }
  | { type: "goOffline" }
  | { type: "tapOffline"; at: number }
  | { type: "goOnline"; at: number }
  | { type: "fraud"; at: number }
  | { type: "scoreUp" }
  | { type: "acceptOffer"; at: number }
  | { type: "impact" };

const VOICE_ENTRY = "e-voice";
const PAY_ENTRY = "e-pay";
const TAP_ENTRY = "e-tap";

function adjust(customers: Customer[], id: string, delta: number) {
  return customers.map((c) =>
    c.id === id ? { ...c, balance: Math.max(0, Math.round((c.balance + delta) * 100) / 100) } : c,
  );
}

function pushFeed(feed: Txn[], t: Txn) {
  return [t, ...feed].slice(0, 40);
}

export function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "reset":
      return initialState();
    case "setStep":
      return { ...s, step: a.step };
    case "prepareStep":
      return prepareStep(s, a.step, a.at);
    case "tick": {
      const t = makeNetworkTxn(s.seq, a.at);
      return {
        ...s,
        seq: s.seq + 1,
        feed: pushFeed(s.feed, t),
        network: {
          ...s.network,
          volume: s.network.volume + t.amount,
          ledger: s.network.ledger + (t.method === "Ledger" ? t.amount : 0),
          merchants: s.network.merchants + (t.amount > 400 ? 1 : 0),
        },
      };
    }
    case "merchantScreen":
      return { ...s, merchantScreen: a.screen };
    case "customerScreen":
      return { ...s, customerScreen: a.screen };
    case "consoleView":
      return { ...s, consoleView: a.view };
    case "merchantOverlay":
      return { ...s, merchantOverlay: a.overlay };
    case "customerOverlay":
      return { ...s, customerOverlay: a.overlay };

    case "voiceRecord": {
      if (s.entries.some((e) => e.id === VOICE_ENTRY)) return s;
      const entry: Entry = {
        id: VOICE_ENTRY,
        customerId: FATIMA,
        kind: "credit",
        amount: 86.5,
        items: "Olive oil 1L, sugar 2kg",
        at: a.at,
        status: "pending",
        method: "voice",
      };
      return {
        ...s,
        entries: [entry, ...s.entries],
        merchantScreen: "home",
        merchantOverlay: { kind: "voice", phase: "parsed" },
        customerOverlay: { kind: "confirm", entryId: VOICE_ENTRY, phase: "ask" },
        consoleView: "live",
        feed: pushFeed(s.feed, {
          id: "o-voice",
          merchant: MERCHANT.name,
          city: "Fès",
          method: "Ledger",
          amount: 86.5,
          at: a.at,
          risk: 0.04,
          status: "queued",
          ours: true,
        }),
      };
    }
    case "sign": {
      const entry = s.entries.find((e) => e.id === VOICE_ENTRY);
      if (!entry || entry.status !== "pending") return s;
      return {
        ...s,
        entries: s.entries.map((e) => (e.id === VOICE_ENTRY ? { ...e, status: "signed" } : e)),
        customers: adjust(s.customers, entry.customerId, entry.amount),
        merchantOverlay: { kind: "none" },
        customerOverlay: { kind: "confirm", entryId: VOICE_ENTRY, phase: "done" },
        feed: s.feed.map((t) => (t.id === "o-voice" ? { ...t, status: "signed", at: a.at } : t)),
        network: { ...s.network, ledger: s.network.ledger + entry.amount },
      };
    }
    case "pay": {
      if (s.entries.some((e) => e.id === PAY_ENTRY)) return s;
      const requested = a.amount ?? 200;
      const balance = s.customers.find((c) => c.id === FATIMA)?.balance ?? 0;
      if (!Number.isFinite(requested) || requested <= 0 || requested > balance) return s;
      const amt = Math.round(requested * 100) / 100;
      if (amt <= 0 || amt > balance) return s;
      const entry: Entry = {
        id: PAY_ENTRY,
        customerId: FATIMA,
        kind: "payment",
        amount: amt,
        at: a.at,
        status: "settled",
        method: "qr",
      };
      return {
        ...s,
        entries: [entry, ...s.entries],
        customers: adjust(s.customers, FATIMA, -amt),
        takingsDigital: s.takingsDigital + amt,
        wallet: s.wallet + amt,
        customerOverlay: { kind: "pay", phase: "done" },
        merchantScreen: "home",
        feed: pushFeed(s.feed, {
          id: "o-pay",
          merchant: MERCHANT.name,
          city: "Fès",
          method: "QR",
          amount: amt,
          at: a.at,
          risk: 0.03,
          status: "approved",
          ours: true,
        }),
        network: { ...s.network, volume: s.network.volume + amt },
      };
    }
    case "goOffline":
      return {
        ...s,
        online: false,
        merchantScreen: "collect",
        customerOverlay: { kind: "none" },
        merchantOverlay: { kind: "tap", phase: "waiting" },
      };
    case "tapOffline": {
      if (s.online || s.entries.some((e) => e.id === TAP_ENTRY)) return s;
      return {
        ...s,
        entries: [
          { id: TAP_ENTRY, customerId: "c-khadija", kind: "payment", amount: 45, at: a.at, status: "queued", method: "tap" },
          ...s.entries,
        ],
        customers: adjust(s.customers, "c-khadija", -45),
        takingsDigital: s.takingsDigital + 45,
        merchantOverlay: { kind: "tap", phase: "done" },
      };
    }
    case "goOnline": {
      const pending = s.entries.find((e) => e.id === TAP_ENTRY && e.status === "queued");
      return {
        ...s,
        online: true,
        wallet: s.wallet + (pending?.amount ?? 0),
        entries: s.entries.map((e) => (pending && e.id === pending.id ? { ...e, status: "settled" } : e)),
        network: { ...s.network, volume: s.network.volume + (pending?.amount ?? 0) },
        feed: !pending || s.feed.some((t) => t.id === "o-tap")
          ? s.feed
          : pushFeed(s.feed, {
              id: "o-tap",
              merchant: MERCHANT.name,
              city: "Fès",
              method: "Tap",
              amount: pending.amount,
              at: a.at,
              risk: 0.08,
              status: "approved",
              ours: true,
            }),
      };
    }
    case "fraud": {
      if (s.fraud) return s;
      const fc: FraudCase = {
        id: "FR-20931",
        amount: 2400,
        device: "Unknown Android · first seen 4 min ago",
        city: "Tanger (Fatima is in Fès)",
        score: 0.94,
        at: a.at,
        resolution: "blocked",
        factors: [
          { label: "SIM re-issued 3h ago (operator signal)", weight: 0.31 },
          { label: "New device, no biometric binding", weight: 0.24 },
          { label: "Geo jump of 300 km in 40 min", weight: 0.18 },
          { label: "Amount is 11× her median ticket", weight: 0.13 },
          { label: "Beneficiary wallet is 2 days old", weight: 0.08 },
        ],
      };
      return {
        ...s,
        fraud: fc,
        consoleView: "risk",
        merchantOverlay: { kind: "none" },
        merchantScreen: "home",
        customerOverlay: { kind: "fraud" },
        customerScreen: "home",
        feed: pushFeed(s.feed, {
          id: "o-fraud",
          merchant: "Wallet transfer → W-77812",
          city: "Tanger",
          method: "Wallet",
          amount: 2400,
          at: a.at,
          risk: 0.94,
          status: "blocked",
          ours: true,
        }),
        network: { ...s.network, blocked: s.network.blocked + 1 },
      };
    }
    case "scoreUp":
      return {
        ...s,
        score: 712,
        merchantScreen: "grow",
        merchantOverlay: { kind: "offer", phase: "view" },
        customerOverlay: { kind: "none" },
        customerScreen: "pass",
        consoleView: "live",
        offer: s.offer ?? {
          amount: 15000,
          rate: "1.4% / month",
          repay: "6% of daily digital takings",
          partner: "Grossiste Atlas Distribution",
          status: "available",
        },
      };
    case "acceptOffer":
      if (!s.offer || s.offer.status === "accepted") return s;
      return {
        ...s,
        offer: s.offer ? { ...s.offer, status: "accepted" } : s.offer,
        merchantOverlay: { kind: "offer", phase: "accepted" },
        feed: s.feed.some((t) => t.id === "o-loan")
          ? s.feed
          : pushFeed(s.feed, {
              id: "o-loan",
              merchant: "Stock financing → Atlas Distribution",
              city: "Fès",
              method: "Wallet",
              amount: 15000,
              at: a.at,
              risk: 0.11,
              status: "approved",
              ours: true,
            }),
      };
    case "impact":
      return { ...s, consoleView: "impact", merchantOverlay: { kind: "none" } };
    default:
      return s;
  }
}

/** Finish interrupted prerequisites before the presenter enters the next scene. */
function prepareStep(s: State, step: number, at: number): State {
  let ready = s;
  if (step >= 2) ready = reducer(ready, { type: "voiceRecord", at });
  if (step >= 3) ready = reducer(ready, { type: "sign", at });
  if (step >= 4) ready = reducer(ready, { type: "pay", at });
  if (step >= 5) {
    if (!ready.entries.some((e) => e.id === TAP_ENTRY)) {
      ready = reducer(ready, { type: "goOffline" });
      ready = reducer(ready, { type: "tapOffline", at });
    }
    ready = reducer(ready, { type: "goOnline", at });
  }
  if (step >= 6) ready = reducer(ready, { type: "fraud", at });
  if (step >= 7) ready = reducer(ready, { type: "scoreUp" });
  return { ...ready, merchantOverlay: { kind: "none" }, customerOverlay: { kind: "none" } };
}

/* ------------------------------------------------------------------ */
/* Provider                                                            */
/* ------------------------------------------------------------------ */

type Ctx = {
  s: State;
  dispatch: React.Dispatch<Action>;
  goTo: (step: number) => void;
  next: () => void;
  prev: () => void;
  act: (kind: StepAction) => void;
  now: () => number;
  schedule: (ms: number, fn: () => void) => void;
};

export type StepAction =
  | "voice"
  | "sign"
  | "pay"
  | "offline"
  | "tap"
  | "online"
  | "fraud"
  | "credit"
  | "accept"
  | "impact";

const DafterContext = createContext<Ctx | null>(null);

export function DafterProvider({ children }: { children: ReactNode }) {
  const [s, send] = useReducer(reducer, undefined, initialState);
  const timers = useRef<number[]>([]);
  const clock = useRef(T0);
  const now = useCallback(() => (clock.current += 7_000), []);

  const later = useCallback((ms: number, fn: () => void) => {
    const timer = window.setTimeout(() => {
      timers.current = timers.current.filter((id) => id !== timer);
      fn();
    }, ms);
    timers.current.push(timer);
  }, []);

  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
  }, []);

  const dispatch = useCallback(
    (action: Action) => {
      if (action.type === "reset") {
        clearTimers();
        clock.current = T0;
      }
      send(action);
    },
    [clearTimers],
  );

  // background network ticker
  useEffect(() => {
    const id = window.setInterval(() => dispatch({ type: "tick", at: (clock.current += 2_300) }), 2300);
    return () => clearInterval(id);
  }, [dispatch]);

  /** Animated (presenter-facing) versions of each action. */
  const act = useCallback(
    (kind: StepAction) => {
      switch (kind) {
        case "voice":
          dispatch({ type: "merchantScreen", screen: "home" });
          dispatch({ type: "merchantOverlay", overlay: { kind: "voice", phase: "listening" } });
          later(2600, () => dispatch({ type: "voiceRecord", at: now() }));
          break;
        case "sign":
          dispatch({ type: "customerOverlay", overlay: { kind: "confirm", entryId: VOICE_ENTRY, phase: "scanning" } });
          later(1300, () => dispatch({ type: "sign", at: now() }));
          later(3400, () => dispatch({ type: "customerOverlay", overlay: { kind: "none" } }));
          break;
        case "pay":
          dispatch({ type: "merchantScreen", screen: "collect" });
          dispatch({ type: "customerOverlay", overlay: { kind: "pay", phase: "choose" } });
          break;
        case "offline":
          dispatch({ type: "goOffline" });
          break;
        case "tap":
          dispatch({ type: "merchantOverlay", overlay: { kind: "tap", phase: "reading" } });
          later(1500, () => dispatch({ type: "tapOffline", at: now() }));
          break;
        case "online":
          dispatch({ type: "goOnline", at: now() });
          later(900, () => dispatch({ type: "merchantOverlay", overlay: { kind: "none" } }));
          later(900, () => dispatch({ type: "merchantScreen", screen: "home" }));
          break;
        case "fraud":
          dispatch({ type: "fraud", at: now() });
          break;
        case "credit":
          dispatch({ type: "scoreUp" });
          break;
        case "accept":
          dispatch({ type: "acceptOffer", at: now() });
          break;
        case "impact":
          dispatch({ type: "impact" });
          break;
      }
    },
    [dispatch, later, now],
  );

  /** Instantly apply everything a step implies (for jumping / going back). */
  const applyInstant = useCallback(
    (step: number) => {
      dispatch({ type: "reset" });
      clock.current = T0;
      const at = () => (clock.current += 7_000);
      if (step >= 1) dispatch({ type: "voiceRecord", at: at() });
      if (step >= 2) dispatch({ type: "sign", at: at() });
      if (step >= 3) {
        dispatch({ type: "pay", at: at() });
        dispatch({ type: "customerOverlay", overlay: { kind: "none" } });
      }
      if (step >= 4) {
        dispatch({ type: "goOffline" });
        dispatch({ type: "tapOffline", at: at() });
        dispatch({ type: "goOnline", at: at() });
        dispatch({ type: "merchantOverlay", overlay: { kind: "none" } });
        dispatch({ type: "merchantScreen", screen: "home" });
      }
      if (step >= 5) dispatch({ type: "fraud", at: at() });
      if (step >= 6) {
        dispatch({ type: "scoreUp" });
        dispatch({ type: "acceptOffer", at: at() });
        dispatch({ type: "merchantOverlay", overlay: { kind: "none" } });
      }
      if (step >= 7) dispatch({ type: "impact" });
      // leave the screens as a sensible resting state for the target step
      if (step === 1 || step === 2) {
        dispatch({ type: "merchantOverlay", overlay: { kind: "none" } });
      }
      if (step === 2) dispatch({ type: "customerOverlay", overlay: { kind: "none" } });
      dispatch({ type: "setStep", step });
    },
    [dispatch],
  );

  /** Moving forward one step plays the entry animation for that step. */
  const enter = useCallback(
    (step: number) => {
      clearTimers();
      dispatch({ type: "setStep", step });
      switch (STEPS[step]?.id) {
        case "voice":
          act("voice");
          break;
        case "sign":
          act("sign");
          break;
        case "pay":
          act("pay");
          later(1400, () => {
            dispatch({ type: "customerOverlay", overlay: { kind: "pay", phase: "processing" } });
            later(1600, () => dispatch({ type: "pay", at: now() }));
            later(4200, () => dispatch({ type: "customerOverlay", overlay: { kind: "none" } }));
          });
          break;
        case "offline":
          act("offline");
          later(1500, () => act("tap"));
          later(4600, () => act("online"));
          break;
        case "fraud":
          act("fraud");
          break;
        case "credit":
          act("credit");
          break;
        case "impact":
          act("impact");
          break;
      }
    },
    [act, clearTimers, dispatch, later, now],
  );

  const goTo = useCallback(
    (step: number) => {
      clearTimers();
      const clamped = Number.isFinite(step) ? Math.max(0, Math.min(STEPS.length - 1, Math.trunc(step))) : 0;
      if (clamped === s.step + 1) {
        dispatch({ type: "prepareStep", step: clamped, at: now() });
        enter(clamped);
      }
      else applyInstant(clamped);
    },
    [applyInstant, clearTimers, dispatch, enter, now, s.step],
  );

  const next = useCallback(() => goTo(s.step + 1), [goTo, s.step]);
  const prev = useCallback(() => goTo(s.step - 1), [goTo, s.step]);

  useEffect(() => clearTimers, [clearTimers]);

  const value = useMemo(() => ({ s, dispatch, goTo, next, prev, act, now, schedule: later }), [s, dispatch, goTo, next, prev, act, now, later]);
  return <DafterContext.Provider value={value}>{children}</DafterContext.Provider>;
}

export function useDafter() {
  const ctx = useContext(DafterContext);
  if (!ctx) throw new Error("useDafter must be used inside DafterProvider");
  return ctx;
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

export const dh = (n: number, digits = 2) =>
  `${n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })} DH`;

export const clock = (t: number) => {
  const d = new Date(t);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}:${String(d.getUTCSeconds()).padStart(2, "0")}`;
};

export const hm = (t: number) => clock(t).slice(0, 5);
