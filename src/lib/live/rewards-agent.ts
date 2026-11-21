/**
 * Flous, the rewards agent: every dirham a customer pays from their bank (card, QR or tap-on-phone) earns
 * Baraka points. The agent decides each customer's goal, and the moment the points reach it they turn into cash in
 * the customer's Deftar wallet, on their own, with no button to press.
 *
 * How the agent decides (plain rules, every number explained to the customer):
 *  - earn: 1 point per DH paid by bank; 1.5 points per DH for a payer Aman trusts (tabs paid on time).
 *  - goal: set at the start of each cycle (first points, then after each conversion) to about one month of the
 *    customer's own bank spending (last 60 days), between 200 and 1,000 points, and held until reached.
 *    No history yet: 300. A trusted payer's goal is 20% closer.
 *  - value: 100 points = 1 DH (1% back). Paid by Deftar, never taken from the shop's balance.
 *
 * Guard rails, so points can't be farmed: cash and wallet payments earn nothing (the wallet is already Deftar
 * money), neither does the part of a payment that tops up the wallet; a credit paid back within minutes (a round
 * trip) earns nothing; at most 300 points a day and 3,000 in 30 days; a customer with a blocked fraud attempt earns
 * nothing and converts nothing until the case is reviewed. Offline tap payments earn once they settle.
 */
import { applyAction, type Action, type ApplyResult, type Entry, type LiveState, type RewardEvent } from "./model.ts";
import { customerTrust } from "./trust-agent.ts";

const DAY = 86400e3;
/** 100 points = 1 DH */
export const POINT_VALUE_DH = 0.01;
export const DAILY_CAP = 300;
export const MONTHLY_CAP = 3000;
export const GOAL_MIN = 200;
export const GOAL_MAX = 1000;
export const GOAL_NEW = 300;
const ROUND_TRIP_MS = 10 * 60_000;
const round2 = (n: number) => Math.round(n * 100) / 100;
const round50 = (n: number) => Math.round(n / 50) * 50;

export type RewardReason = { text: string; vars?: Record<string, string | number>; tone: "good" | "bad" | "info" };
export type RewardPlan = {
  points: number;
  goal: number;
  /** what the goal is worth in DH */
  goalValue: number;
  /** points per DH paid by bank (0 while paused) */
  rate: number;
  paused: boolean;
  /** the customer's average bank spending per month (DH), what the goal is built on */
  monthly: number;
  reasons: RewardReason[];
  /** last conversions to cash, newest first */
  cashed: RewardEvent[];
  /** last points earned, newest first */
  earned: RewardEvent[];
  totalCashed: number;
};

/** A payment made from the customer's bank, settled (an offline tap counts once it syncs). */
export const isBankPayment = (e: Entry) => e.kind === "payment" && (e.source === "qr" || e.source === "tap") && e.status === "settled";

const rewardsOf = (s: LiveState, customerId: string) => (s.rewards ?? []).filter((r) => r.customerId === customerId);

export function pointsOf(s: LiveState, customerId: string): number {
  return rewardsOf(s, customerId).reduce((a, r) => a + (r.kind === "earn" ? r.points : -r.points), 0);
}

const pausedFor = (s: LiveState, customerId: string) => s.alerts.some((x) => x.customerId === customerId && x.status === "blocked");

function earnRate(s: LiveState, customerId: string, now: number): { rate: number; trusted: boolean; paused: boolean } {
  if (pausedFor(s, customerId)) return { rate: 0, trusted: false, paused: true };
  const trusted = customerTrust(s, customerId, now).level === "good";
  return { rate: trusted ? 1.5 : 1, trusted, paused: false };
}

/** When the current goal was set: the last conversion to cash, else the first points ever earned. */
function cycleStart(s: LiveState, customerId: string, now: number): number {
  const mine = rewardsOf(s, customerId);
  const cash = mine.filter((r) => r.kind === "cash");
  if (cash.length) return Math.max(...cash.map((r) => r.at));
  return mine.length ? Math.min(...mine.map((r) => r.at)) : now;
}

/**
 * The goal the agent sets at the start of a cycle, from what it knew then: about one month of the customer's own
 * bank spending. It holds still until it is reached, then the agent sets the next one.
 */
function goalAt(s: LiveState, customerId: string, at: number): { goal: number; monthly: number; trusted: boolean } {
  const trusted = !pausedFor(s, customerId) && customerTrust(s, customerId, at).level === "good";
  const recent = s.entries.filter((e) => e.customerId === customerId && isBankPayment(e) && e.createdAt <= at && at - e.createdAt <= 60 * DAY);
  let monthly = 0;
  let goal = GOAL_NEW;
  if (recent.length >= 2) {
    const first = Math.min(...recent.map((e) => e.createdAt));
    // spread over at least one month, so two payments on day one don't look like a fortune
    const months = Math.max(1, (at - first) / (30 * DAY));
    monthly = round2(recent.reduce((a, e) => a + e.amount, 0) / months);
    goal = Math.min(GOAL_MAX, Math.max(GOAL_MIN, round50(monthly * (trusted ? 1.5 : 1))));
  }
  if (trusted) goal = Math.max(GOAL_MIN, round50(goal * 0.8));
  return { goal, monthly, trusted };
}

export function rewardPlan(s: LiveState, customerId: string, now: number): RewardPlan {
  const { rate, trusted, paused } = earnRate(s, customerId, now);
  const set = goalAt(s, customerId, cycleStart(s, customerId, now));
  const reasons: RewardReason[] = [];
  if (set.monthly > 0) reasons.push({ text: "You pay about {amount} a month by card or QR, so your goal is about one month away", vars: { amount: set.monthly }, tone: "info" });
  else reasons.push({ text: "New here: your first goal is {n} points. It adapts to how you pay.", vars: { n: set.goal }, tone: "info" });
  if (paused) reasons.push({ text: "Paused: a payment on your account was blocked. Points resume once it is reviewed.", tone: "bad" });
  else if (trusted || set.trusted) reasons.push({ text: "Trusted payer: 1.5 points per DH and a closer goal", tone: "good" });
  else reasons.push({ text: "1 point per DH you pay by card, QR or tap. Pay your tab on time to earn 1.5.", tone: "info" });
  const mine = rewardsOf(s, customerId).sort((a, b) => b.at - a.at);
  const cashed = mine.filter((r) => r.kind === "cash");
  return {
    points: pointsOf(s, customerId), goal: set.goal, goalValue: round2(set.goal * POINT_VALUE_DH), rate, paused, monthly: set.monthly, reasons,
    cashed: cashed.slice(0, 3), earned: mine.filter((r) => r.kind === "earn").slice(0, 3),
    totalCashed: round2(cashed.reduce((a, r) => a + (r.amount ?? 0), 0)),
  };
}

/** a credit of the same amount added minutes before this repayment: money going round, it proves nothing */
function roundTrip(s: LiveState, p: Entry): boolean {
  if (p.checkoutId) return false;
  return s.entries.some((c) => c.customerId === p.customerId && c.kind === "credit" && Math.abs(c.amount - p.amount) < 0.005 && p.createdAt >= c.createdAt && p.createdAt - c.createdAt < ROUND_TRIP_MS);
}

/** Points a new bank payment earns, after the guard rails. */
function earnFor(s: LiveState, p: Entry, now: number): { points: number; note?: RewardEvent["note"] } {
  const { rate, trusted, paused } = earnRate(s, p.customerId, now);
  if (paused) return { points: 0, note: "paused" };
  if (roundTrip(s, p)) return { points: 0, note: "round_trip" };
  const earns = rewardsOf(s, p.customerId).filter((r) => r.kind === "earn");
  const dayStart = now - (now % DAY);
  const today = earns.filter((r) => r.at >= dayStart).reduce((a, r) => a + r.points, 0);
  const month = earns.filter((r) => now - r.at < 30 * DAY).reduce((a, r) => a + r.points, 0);
  const raw = Math.floor(p.amount * rate);
  const points = Math.max(0, Math.min(raw, DAILY_CAP - today, MONTHLY_CAP - month));
  return { points, note: points < raw ? "capped" : trusted ? "trusted" : undefined };
}

/**
 * Runs after every action: new bank payments earn points, and any customer whose points reached the agent's goal
 * gets them converted into wallet cash right away (whole goals only; the rest keeps counting).
 */
export function runRewards(prev: LiveState, next: LiveState, now: number): LiveState {
  const before = new Map(prev.entries.map((e) => [e.id, e.status]));
  const seen = new Set((next.rewards ?? []).map((r) => r.id));
  let s = next;
  const touched = new Set<string>();
  // oldest first, so the daily cap is applied in the order money arrived
  const fresh = next.entries.filter((e) => isBankPayment(e) && before.get(e.id) !== "settled" && !seen.has(`rw-${e.id}`)).sort((a, b) => a.createdAt - b.createdAt);
  for (const p of fresh) {
    const { points, note } = earnFor(s, p, now);
    const ev: RewardEvent = { id: `rw-${p.id}`, customerId: p.customerId, kind: "earn", points, at: now, paymentId: p.id, paid: p.amount, ...(note ? { note } : {}) };
    s = { ...s, rewards: [...(s.rewards ?? []), ev] };
    touched.add(p.customerId);
  }
  // convert: also after a fraud case is cleared, so check everyone holding points
  const holders = new Set([...touched, ...(s.rewards ?? []).map((r) => r.customerId)]);
  for (const id of holders) {
    if (!s.customers.some((c) => c.id === id) || pausedFor(s, id)) continue;
    const plan = rewardPlan(s, id, now);
    if (plan.points < plan.goal) continue;
    const pts = Math.floor(plan.points / plan.goal) * plan.goal;
    const amount = round2(pts * POINT_VALUE_DH);
    const n = (s.rewards ?? []).filter((r) => r.customerId === id && r.kind === "cash").length;
    const ev: RewardEvent = { id: `rc-${id}-${n + 1}`, customerId: id, kind: "cash", points: pts, amount, goal: plan.goal, at: now };
    s = {
      ...s,
      rewards: [...(s.rewards ?? []), ev],
      customers: s.customers.map((c) => (c.id === id ? { ...c, wallet: round2(c.wallet + amount) } : c)),
    };
  }
  return s;
}

/** applyAction with the rewards agent running after it (server, client replay and demo all use this). */
export function applyWithRewards(s: LiveState, a: Action, now: number): ApplyResult {
  const res = applyAction(s, a, now);
  if (res.error || res.state === s) return res;
  return { state: runRewards(s, res.state, now) };
}
