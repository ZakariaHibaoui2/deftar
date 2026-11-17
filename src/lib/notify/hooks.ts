import "server-only";
import { translate } from "@/lib/i18n/translate";
import { balanceOf, seedState, type Action, type LiveState } from "@/lib/live/model";
import { getPrefs, notify, resetDemoNotifications, type NotifyResult } from "./service";
import type { NotifyEvent } from "./messages";

/** Plain amount for a text message: "1240" or "86.50" (Latin digits, read the same in every language). */
export const amountText = (n: number) => (Math.round(n * 100) % 100 === 0 ? String(Math.round(n)) : n.toFixed(2));

function varsFor(s: LiveState, customerId: string, amount?: number) {
  const lang = getPrefs(customerId).lang;
  return {
    shop: translate(lang, s.merchant.name),
    balance: amountText(Math.max(0, balanceOf(s, customerId))),
    ...(amount !== undefined ? { amount: amountText(amount) } : {}),
  };
}

export function notifyEvent(s: LiveState, customerId: string, event: NotifyEvent, key: string, amount?: number): NotifyResult {
  return notify(customerId, event, varsFor(s, customerId, amount), key);
}

/** Called after a ledger action was committed. The ledger line id is the idempotency key: a retried action never notifies twice. */
export function onLedgerAction(a: Action, s: LiveState) {
  switch (a.type) {
    case "reset":
      return resetDemoNotifications(seedState(Date.now()).customers.map((c) => c.id));
    case "addCredit":
      return notifyEvent(s, a.customerId, "credit_added", `credit_added:${a.id}`, s.entries.find((e) => e.id === a.id)?.amount ?? a.amount);
    case "pay":
      return notifyEvent(s, a.customerId, "payment_received", `payment_received:${a.id}`, s.entries.find((e) => e.id === a.id)?.amount ?? a.amount);
    case "payCheckout": {
      const c = s.checkouts?.find((x) => x.id === a.checkoutId);
      if (!c) return;
      return notifyEvent(s, a.customerId, "payment_received", `payment_received:checkout:${a.checkoutId}`, c.amount);
    }
  }
}
