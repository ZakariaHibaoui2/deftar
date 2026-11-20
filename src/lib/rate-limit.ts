import "server-only";

/**
 * Per-account limits on actions that reach other people (SMS, emails, new karné lines). Kept in memory: the app is a
 * single process; a restart simply starts the counts again. Sign-in codes have their own, stricter limits.
 */
const g = globalThis as unknown as { __dafterRate?: Map<string, number[]> };
const hits = (): Map<string, number[]> => (g.__dafterRate ??= new Map<string, number[]>());

export const LIMITS = {
  addCustomer: { max: 30, windowMs: 3600_000 },      // adding customers (each gets a message)
  saveItem: { max: 60, windowMs: 3600_000 },         // publishing / editing items (customers are told about new ones)
  paymentRequest: { max: 40, windowMs: 3600_000 },   // QR / remote payment requests (SMS + email)
  addCredit: { max: 200, windowMs: 3600_000 },       // credit lines (each asks the customer to sign)
  receiptEmail: { max: 20, windowMs: 3600_000 },     // emailing receipts
  remind: { max: 40, windowMs: 3600_000 },           // payment reminders
} as const;
export type LimitName = keyof typeof LIMITS;

/** Counts one use; returns a friendly error when the account went over the limit for this action. */
export function rateLimit(name: LimitName, who: string, now = Date.now()): string | null {
  const { max, windowMs } = LIMITS[name];
  const key = `${name}:${who}`;
  const recent = (hits().get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    const wait = Math.ceil((windowMs - (now - recent[0])) / 60_000);
    hits().set(key, recent);
    return `Too many in a short time. Try again in ${wait} min.`;
  }
  recent.push(now);
  hits().set(key, recent);
  return null;
}
