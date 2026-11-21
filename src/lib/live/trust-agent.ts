/**
 * Aman, the trust agent: grades each customer of a shop from their confirmed karné history, explains the grade in
 * plain words, and proposes a credit-limit change that the shop owner approves (never applied on its own).
 *
 * Rules, not a black box: every point comes from one reason the shop can read. Only what the customer confirmed
 * counts (co-signed credits, repayments not disputed), and "round trips" (a credit paid back within minutes, the
 * classic trick to fake a good history) are ignored.
 */
import { balanceOf, oldestOpenDays, type Entry, type LiveState } from "./model.ts";

const DAY = 86400e3;
/** a credit cleared within this many days counts as paid on time */
export const ON_TIME_DAYS = 30;
/** a credit paid back faster than this is a round trip: it proves nothing */
const ROUND_TRIP_MS = 10 * 60_000;
const LIMIT_CAP = 3000;

export type TrustLevel = "new" | "good" | "watch" | "risky";
export type TrustReason = { text: string; vars?: Record<string, string | number>; tone: "good" | "bad" | "info" };
export type TrustSuggestion = { kind: "raise" | "lower"; from: number; to: number };
export type TrustVerdict = {
  points: number; // 0–100
  stars: 1 | 2 | 3 | 4 | 5;
  level: TrustLevel;
  reasons: TrustReason[];
  suggestion?: TrustSuggestion;
  /** shown before the shop adds more credit for this customer */
  warn?: TrustReason;
  stats: { confirmed: number; onTime: number; late: number; avgDays: number; disputes: number; openDays: number; balance: number; ignored: number };
};

const ceil50 = (n: number) => Math.ceil(n / 50) * 50;
const counts = (p: Entry) => p.kind === "payment" && !p.checkoutId && (p.status === "settled" || p.status === "queued") && p.confirm !== "disputed";

export function customerTrust(s: LiveState, customerId: string, now: number): TrustVerdict {
  const c = s.customers.find((x) => x.id === customerId);
  const mine = s.entries.filter((e) => e.customerId === customerId);
  const credits = mine.filter((e) => e.kind === "credit" && e.status === "signed").sort((a, b) => a.createdAt - b.createdAt);
  const payments = mine.filter(counts).sort((a, b) => a.createdAt - b.createdAt);
  const disputes = mine.filter((e) => (e.kind === "credit" && e.status === "rejected") || (e.kind === "payment" && e.confirm === "disputed")).length;

  // round trips: a credit with a payment of the same amount within minutes (not a real repayment)
  const used = new Set<string>();
  const roundTrip = new Set<string>();
  for (const cr of credits) {
    const p = payments.find((x) => !used.has(x.id) && Math.abs(x.amount - cr.amount) < 0.005 && x.createdAt >= cr.createdAt && x.createdAt - cr.createdAt < ROUND_TRIP_MS);
    if (p) { used.add(p.id); roundTrip.add(cr.id); roundTrip.add(p.id); }
  }
  const real = credits.filter((x) => !roundTrip.has(x.id));
  const realPays = payments.filter((x) => !roundTrip.has(x.id));

  // FIFO: each payment clears the oldest credit first; record how many days each credit took to clear
  let onTime = 0, late = 0, daysSum = 0;
  let qi = 0, left = real[0]?.amount ?? 0;
  for (const p of realPays) {
    let amt = p.amount;
    while (amt > 0.004 && qi < real.length) {
      const take = Math.min(amt, left);
      amt -= take; left -= take;
      if (left <= 0.004) {
        const d = Math.max(0, (p.createdAt - real[qi].createdAt) / DAY);
        daysSum += d;
        if (d <= ON_TIME_DAYS) onTime++; else late++;
        qi++; left = real[qi]?.amount ?? 0;
      }
    }
  }
  const cleared = onTime + late;
  const avgDays = cleared ? Math.round(daysSum / cleared) : 0;
  const balance = balanceOf(s, customerId);
  const openDays = oldestOpenDays(s, customerId, now);
  const limit = c?.limit ?? 0;
  const usage = limit > 0 ? balance / limit : 0;
  const historyDays = real.length ? (now - real[0].createdAt) / DAY : 0;
  // the highest the tab ever went: a raise only helps someone who actually gets close to the limit
  let run = 0, peak = 0;
  for (const e of [...real, ...realPays].sort((a, b) => a.createdAt - b.createdAt)) { run = Math.max(0, run + (e.kind === "credit" ? e.amount : -e.amount)); peak = Math.max(peak, run); }

  const reasons: TrustReason[] = [];
  let pts = 50;
  if (onTime) { pts += Math.min(30, onTime * 6); reasons.push({ text: "Paid {n} tabs on time", vars: { n: onTime }, tone: "good" }); }
  if (cleared) reasons.push({ text: "Pays back in {n} days on average", vars: { n: avgDays }, tone: avgDays <= ON_TIME_DAYS ? "good" : "bad" });
  if (late) { pts -= Math.min(30, late * 10); reasons.push({ text: "Paid late {n} times", vars: { n: late }, tone: "bad" }); }
  if (openDays > 60) { pts -= 30; reasons.push({ text: "Owes {amount} for {n} days", vars: { amount: balance, n: openDays }, tone: "bad" }); }
  else if (openDays > ON_TIME_DAYS) { pts -= 18; reasons.push({ text: "Owes {amount} for {n} days", vars: { amount: balance, n: openDays }, tone: "bad" }); }
  if (disputes) { pts -= Math.min(15, disputes * 5); reasons.push({ text: "{n} entries disputed", vars: { n: disputes }, tone: "bad" }); }
  if (usage > 0.9) { pts -= 10; reasons.push({ text: "Uses almost all of the limit", tone: "bad" }); }
  if (historyDays >= 60) { pts += 10; reasons.push({ text: "Customer for {n} months", vars: { n: Math.floor(historyDays / 30) }, tone: "good" }); }
  if (roundTrip.size) reasons.push({ text: "{n} entries paid back within minutes were ignored", vars: { n: roundTrip.size / 2 }, tone: "info" });
  pts = Math.max(0, Math.min(100, pts));

  const isNew = real.length < 3 && cleared < 2;
  const stars = (isNew ? 3 : Math.max(1, Math.min(5, Math.round(pts / 20)))) as TrustVerdict["stars"];
  const level: TrustLevel = isNew ? "new" : stars >= 4 ? "good" : stars === 3 ? "watch" : "risky";
  if (isNew) reasons.unshift({ text: "New customer: not enough confirmed history yet", tone: "info" });

  let suggestion: TrustSuggestion | undefined;
  if (level === "good" && onTime >= 3 && openDays <= ON_TIME_DAYS && limit < LIMIT_CAP && Math.max(peak, balance) >= limit * 0.6) {
    const to = Math.min(LIMIT_CAP, ceil50(Math.max(limit * 1.5, limit + 100)));
    if (to > limit) suggestion = { kind: "raise", from: limit, to };
  } else if (level === "risky") {
    const to = Math.max(100, ceil50(balance));
    if (to < limit) suggestion = { kind: "lower", from: limit, to };
  }

  let warn: TrustReason | undefined;
  if (level === "risky") warn = { text: "Owes {amount} and pays late. Ask for cash today, or keep this credit small.", vars: { amount: balance }, tone: "bad" };
  else if (openDays > ON_TIME_DAYS) warn = { text: "Still owes {amount} from {n} days ago.", vars: { amount: balance, n: openDays }, tone: "bad" };

  return { points: pts, stars, level, reasons, suggestion, warn, stats: { confirmed: real.length, onTime, late, avgDays, disputes, openDays, balance, ignored: roundTrip.size / 2 } };
}
