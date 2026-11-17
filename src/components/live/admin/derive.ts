/**
 * Admin console: turn the live ledger (entries + fraud alerts) into switch-style transaction rows.
 * Everything here is pure and deterministic: the same entry always gets the same auth code,
 * latency, risk score and pipeline timestamps, so every screen and every refresh agree.
 */
import { balanceOf, type Customer, type Entry, type FraudAlert, type LiveState, type ReceiptLine } from "@/lib/live/model";

export type TxnType = "credit" | "payment" | "topup" | "transfer";
export type TxnMethod = "qr" | "tap" | "wallet" | "card" | "cash" | "voice" | "manual";
export type TxnStatus = "pending" | "signed" | "approved" | "settled" | "queued" | "rejected" | "flagged";
export type StepState = "done" | "active" | "waiting" | "failed" | "skipped";

export type Step = { id: "init" | "sign" | "switch" | "risk" | "settle" | "receipt"; title: string; detail: string; vars?: Record<string, string | number>; state: StepState; at?: number };

export type Txn = {
  id: string;
  short: string;
  at: number;
  customer?: Customer;
  customerName: string;
  shop: string;
  type: TxnType;
  method: TxnMethod;
  offline: boolean;
  amount: number;
  status: TxnStatus;
  risk: number;
  reasons: { label: string; weight: number }[];
  latency: number; // ms, switch round-trip (0 when nothing was routed)
  authCode: string;
  rrn: string;
  lines?: ReceiptLine[];
  items?: string;
  signedWith?: Entry["signedWith"];
  entry?: Entry;
  alert?: FraudAlert;
};

/** FNV-1a: tiny stable hash so derived numbers never change between renders. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
const frac = (s: string) => (hash(s) % 10000) / 10000;

const shortId = (id: string) => {
  const core = id.replace(/^[a-z]+-/i, "").replace(/-/g, "");
  return `TX-${(hash(id).toString(36).toUpperCase() + core.toUpperCase()).slice(0, 6)}`;
};
const authCode = (id: string) => hash(`auth:${id}`).toString(36).toUpperCase().padStart(6, "0").slice(-6);
const rrn = (id: string, at: number) => `${new Date(at).toISOString().slice(2, 10).replace(/-/g, "")}${String(hash(`rrn:${id}`) % 1000000).padStart(6, "0")}`;

function riskOf(e: Entry, c: Customer | undefined): { risk: number; reasons: { label: string; weight: number }[] } {
  const reasons: { label: string; weight: number }[] = [];
  const base = 0.02 + frac(`risk:${e.id}`) * 0.07;
  reasons.push({ label: "Known device, biometric binding intact", weight: -0.05 });
  const limit = c?.limit || 1000;
  const share = e.amount / limit;
  if (share > 0.5) reasons.push({ label: "Ticket is a large share of the credit limit", weight: Math.min(0.22, share * 0.18) });
  else reasons.push({ label: "Ticket in line with this customer's history", weight: 0.01 });
  if (e.offline) reasons.push({ label: "Accepted offline, capped at 500 DH", weight: 0.07 });
  if (c && Number(c.since) >= 2025) reasons.push({ label: "Customer is new to the shop", weight: 0.06 });
  if (e.source === "voice") reasons.push({ label: "Entered by voice, itemised for co-signature", weight: 0.01 });
  if (e.status === "rejected") reasons.push({ label: "Customer refused this line", weight: 0.12 });
  const risk = Math.max(0.01, Math.min(0.99, base + reasons.reduce((a, r) => a + r.weight, 0)));
  return { risk: Math.round(risk * 100) / 100, reasons };
}

function methodOf(e: Entry): TxnMethod {
  if (e.kind === "topup") return "card";
  return e.source;
}

function statusOf(e: Entry): TxnStatus {
  if (e.status === "pending") return "pending";
  if (e.status === "rejected") return "rejected";
  if (e.status === "queued") return "queued";
  if (e.kind === "credit") return "signed";
  return "settled";
}

export function toTxns(s: LiveState): Txn[] {
  const cust = new Map(s.customers.map((c) => [c.id, c]));
  const shop = s.merchant.name;
  const rows: Txn[] = s.entries.map((e) => {
    const c = cust.get(e.customerId);
    const { risk, reasons } = riskOf(e, c);
    const routed = e.kind !== "credit" && e.source !== "cash";
    const latency = routed && !e.offline ? 140 + (hash(`lat:${e.id}`) % 260) : 0;
    return {
      id: e.id, short: shortId(e.id), at: e.createdAt, customer: c, customerName: c?.name ?? "Unknown", shop,
      type: e.kind, method: methodOf(e), offline: !!e.offline, amount: e.amount, status: statusOf(e),
      risk, reasons, latency, authCode: authCode(e.id), rrn: rrn(e.id, e.createdAt),
      lines: e.lines, items: e.items, signedWith: e.signedWith, entry: e,
    };
  });
  for (const a of s.alerts) {
    const c = cust.get(a.customerId);
    rows.push({
      id: a.id, short: shortId(a.id), at: a.at, customer: c, customerName: c?.name ?? "Unknown", shop,
      type: "transfer", method: "wallet", offline: false, amount: a.amount,
      status: a.status === "cleared" ? "approved" : a.status === "confirmed" ? "rejected" : "flagged",
      risk: a.score, reasons: a.factors, latency: 90 + (hash(`lat:${a.id}`) % 60), authCode: "------", rrn: rrn(a.id, a.at), alert: a,
    });
  }
  return rows.sort((x, y) => y.at - x.at);
}

/** The processing pipeline, step by step, with deterministic timestamps. */
export function pipeline(x: Txn): Step[] {
  const t0 = x.at;
  const d = (n: number) => t0 + n;
  const j = (k: string, lo: number, span: number) => lo + (hash(`${k}:${x.id}`) % span);
  if (x.alert) {
    const a = x.alert;
    const decided = a.status !== "blocked";
    return [
      { id: "init", title: "Initiated", detail: "Wallet transfer request from {device} · {city}", vars: { device: a.device, city: a.city }, state: "done", at: d(0) },
      { id: "sign", title: "Device signature", detail: "No bound key on this device: biometric challenge failed", state: "failed", at: d(j("s", 300, 400)) },
      { id: "switch", title: "HPS switch authorisation", detail: "Held before routing: risk hold requested (ISO 8583 0100, no 0110 issued)", state: "failed", at: d(j("w", 700, 200)) },
      { id: "risk", title: "AI risk check", detail: "Score {score} above the 0.80 block threshold", vars: { score: a.score.toFixed(2) }, state: "failed", at: d(j("r", 760, 80)) },
      { id: "settle", title: "Settlement", detail: a.status === "cleared" ? "Released by an analyst after review" : "Nothing moved: 0 DH left the wallet", state: a.status === "cleared" ? "done" : "skipped" },
      { id: "receipt", title: "Customer notified", detail: a.status === "blocked" ? "Push + SMS alert sent, awaiting analyst decision" : a.status === "confirmed" ? "Fraud confirmed, device banned, case closed" : "False alarm cleared, wallet unlocked", state: a.status === "blocked" ? "active" : "done", at: decided ? undefined : d(j("n", 900, 200)) },
    ];
  }
  const e = x.entry!;
  const routed = x.type !== "credit" && x.method !== "cash";
  const signAt = e.signedAt ?? d(j("s", 600, 900));
  const steps: Step[] = [];
  steps.push({
    id: "init", title: "Initiated",
    detail: x.type === "credit" ? (x.method === "voice" ? "Shop dictated the line by voice" : "Shop typed the line") : x.type === "topup" ? "Customer funded the wallet from a card" : x.method === "tap" ? "Customer paid by NFC tap-on-phone" : x.method === "qr" ? "Customer paid by QR scan" : x.method === "wallet" ? "Customer paid with the Dafter wallet" : "Customer paid cash at the counter",
    state: "done", at: d(0),
  });
  if (x.type === "credit") {
    steps.push(
      x.status === "pending" ? { id: "sign", title: "Customer co-signature", detail: "Waiting for the customer to sign on their phone", state: "active" }
        : x.status === "rejected" ? { id: "sign", title: "Customer co-signature", detail: "The customer refused this line", state: "failed" }
          : { id: "sign", title: "Customer co-signature", detail: "Signed by {method} on the customer's own device", vars: { method: e.signedWith ?? "fingerprint" }, state: "done", at: signAt },
    );
    steps.push({ id: "switch", title: "HPS switch authorisation", detail: "Not routed: a ledger entry, no money moves yet", state: "skipped" });
    steps.push({ id: "risk", title: "AI risk check", detail: "Score {score} · within limits", vars: { score: x.risk.toFixed(2) }, state: "done", at: d(j("r", 180, 120)) });
    steps.push(
      x.status === "signed" ? { id: "settle", title: "Ledger committed", detail: "Both signatures on file: the line is bankable history", state: "done", at: signAt + j("c", 40, 80) }
        : { id: "settle", title: "Ledger committed", detail: x.status === "rejected" ? "Discarded: never entered the ledger" : "Held until the customer signs", state: x.status === "rejected" ? "skipped" : "waiting" },
    );
    steps.push(
      x.status === "signed" ? { id: "receipt", title: "Receipt", detail: x.lines?.length ? "Itemised receipt sent to both phones" : "Receipt sent to both phones", state: "done", at: signAt + j("p", 200, 300) }
        : { id: "receipt", title: "Receipt", detail: "Not issued yet", state: x.status === "rejected" ? "skipped" : "waiting" },
    );
    return steps;
  }
  const signDetail = x.method === "tap" ? "EMV token from the phone's secure element" : x.method === "qr" ? "Dynamic QR signed with the customer's device key" : x.method === "wallet" ? "Wallet PIN + device binding" : x.method === "card" ? "3-D Secure challenge passed" : "Cash: counted by the shop";
  steps.push({ id: "sign", title: "Device signature", detail: signDetail, state: "done", at: d(j("s", 120, 200)) });
  if (!routed) steps.push({ id: "switch", title: "HPS switch authorisation", detail: "Not routed: cash at the counter", state: "skipped" });
  else if (x.offline) steps.push({ id: "switch", title: "HPS switch authorisation", detail: x.status === "queued" ? "Offline: approved on the device, will route when back online" : "Routed on sync · auth {code}", vars: { code: x.authCode }, state: x.status === "queued" ? "waiting" : "done" });
  else steps.push({ id: "switch", title: "HPS switch authorisation", detail: "ISO 8583 0100 → 0110 approved · auth {code} · {ms} ms", vars: { code: x.authCode, ms: x.latency }, state: "done", at: d(j("s", 120, 200) + x.latency) });
  steps.push({ id: "risk", title: "AI risk check", detail: "Score {score} · approved", vars: { score: x.risk.toFixed(2) }, state: "done", at: d(j("s", 120, 200) + x.latency + 12) });
  steps.push(
    x.status === "queued" ? { id: "settle", title: "Settlement", detail: "Queued in the offline vault, settles on sync", state: "active" }
      : { id: "settle", title: "Settlement", detail: x.type === "topup" ? "Credited to the Dafter wallet" : "Settled to the shop's wallet, tab reduced", state: "done", at: d(j("s", 120, 200) + x.latency + 60 + (hash(`st:${x.id}`) % 400)) },
  );
  steps.push(
    x.status === "queued" ? { id: "receipt", title: "Receipt", detail: "Offline receipt on both phones, final on sync", state: "waiting" }
      : { id: "receipt", title: "Receipt", detail: "Digital receipt sent to both phones", state: "done", at: d(j("s", 120, 200) + x.latency + 600) },
  );
  return steps;
}

export function startOfDay(now: number) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export type Kpis = {
  volumeToday: number; volumeAll: number; processed: number; processedToday: number; approval: number;
  outstanding: number; fraudBlocked: number; fraudAmount: number; queued: number; synced: number; avgMs: number; pending: number;
};

export function kpis(s: LiveState, rows: Txn[], now: number): Kpis {
  const sod = startOfDay(now);
  const live = rows.filter((r) => r.status !== "rejected" && r.status !== "flagged");
  const today = rows.filter((r) => r.at >= sod);
  const decided = rows.filter((r) => r.status !== "pending");
  const approved = decided.filter((r) => r.status !== "rejected" && r.status !== "flagged");
  const routed = rows.filter((r) => r.latency > 0);
  return {
    volumeToday: round2(today.filter((r) => r.status !== "rejected" && r.status !== "flagged").reduce((a, r) => a + r.amount, 0)),
    volumeAll: round2(live.reduce((a, r) => a + r.amount, 0)),
    processed: rows.length,
    processedToday: today.length,
    approval: decided.length ? approved.length / decided.length : 1,
    outstanding: round2(s.customers.reduce((a, c) => a + balanceOf(s, c.id), 0)),
    fraudBlocked: s.alerts.length,
    fraudAmount: round2(s.alerts.reduce((a, x) => a + x.amount, 0)),
    queued: s.entries.filter((e) => e.status === "queued").length,
    synced: s.entries.filter((e) => e.offline && e.status === "settled").length,
    avgMs: routed.length ? Math.round(routed.reduce((a, r) => a + r.latency, 0) / routed.length) : 0,
    pending: rows.filter((r) => r.status === "pending").length,
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A per-customer score (300–850) from their own ledger lines. Explainable, like the shop score. */
export function customerScore(s: LiveState, c: Customer): number {
  const mine = s.entries.filter((e) => e.customerId === c.id);
  const signed = mine.filter((e) => e.kind === "credit" && e.status === "signed").length;
  const refused = mine.filter((e) => e.status === "rejected").length;
  const paid = mine.filter((e) => e.kind === "payment" && e.status !== "rejected").length;
  const years = Math.max(0, 2026 - Number(c.since || 2026));
  const util = c.limit ? balanceOf(s, c.id) / c.limit : 0;
  const fraud = s.alerts.some((a) => a.customerId === c.id && a.status === "confirmed") ? 40 : 0;
  const v = 520 + Math.min(120, years * 8) + Math.min(90, signed * 15) + Math.min(80, paid * 25) - refused * 30 - Math.round(util * 90) - fraud;
  return Math.max(300, Math.min(850, v));
}
