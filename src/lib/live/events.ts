import { linesTotal, type Action, type LiveState } from "./model";

export type LiveEvent = {
  seq: number;
  at: number;
  type: Action["type"];
  summary: string;
  ok: boolean;
  error?: string;
  customerId?: string;
  amount?: number;
};

export type Snapshot = { state: LiveState; events: LiveEvent[] };

const dh = (n: number) => `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DH`;

/** One short human line per action, written against the state *after* it was applied. */
export function summarize(a: Action, s: LiveState, ok: boolean, error?: string): Pick<LiveEvent, "summary" | "customerId" | "amount"> {
  const name = (id?: string) => s.customers.find((c) => c.id === id)?.name ?? "a customer";
  if (!ok) return { summary: `Refused: ${error ?? "invalid action"}` };
  switch (a.type) {
    case "createCheckout": return { summary: "Checkout QR created", customerId: a.customerId, amount: linesTotal(a.lines) };
    case "payCheckout": {
      const c = s.checkouts?.find((c) => c.id === a.checkoutId);
      return { summary: "Instant purchase paid", customerId: a.customerId, amount: c?.amount };
    }
    case "addCredit":
    {
      const amt = a.lines?.length ? linesTotal(a.lines) : a.amount;
      const made = s.entries.find((x) => x.id === a.id);
      if (made?.status === "pending_elder_otp") return { summary: made.counterChannel === "whatsapp" ? `Credit ${dh(amt)} for ${name(a.customerId)}, awaiting the WhatsApp PIN` : `Credit ${dh(amt)} for ${name(a.customerId)}, awaiting the elder's SMS code`, customerId: a.customerId, amount: amt };
      return { summary: `Credit ${dh(amt)} for ${name(a.customerId)}, awaiting signature`, customerId: a.customerId, amount: amt };
    }
    case "confirmElderOtp": {
      const e = s.entries.find((x) => x.id === a.entryId);
      return { summary: `${name(e?.customerId)} confirmed ${dh(e?.amount ?? 0)} with the ${e?.confirmedBy === "WHATSAPP_VISUAL_PIN" ? "WhatsApp PIN" : "SMS code"}`, customerId: e?.customerId, amount: e?.amount };
    }
    case "closeElderOtp": {
      const e = s.entries.find((x) => x.id === a.entryId);
      return { summary: a.status === "expired" ? `A ${dh(e?.amount ?? 0)} purchase for ${name(e?.customerId)} expired without the ${e?.counterChannel === "whatsapp" ? "WhatsApp PIN" : "SMS code"}` : `A ${dh(e?.amount ?? 0)} purchase for ${name(e?.customerId)} was cancelled`, customerId: e?.customerId, amount: e?.amount };
    }
    case "sign": {
      const e = s.entries.find((x) => x.id === a.entryId);
      if (e?.kind === "payment") return { summary: `${name(e.customerId)} confirmed a cash payment of ${dh(e.amount)}`, customerId: e.customerId, amount: e.amount };
      return { summary: `${name(e?.customerId)} signed ${dh(e?.amount ?? 0)} by ${a.method}`, customerId: e?.customerId, amount: e?.amount };
    }
    case "reject": {
      const e = s.entries.find((x) => x.id === a.entryId);
      if (e?.kind === "payment") return { summary: `${name(e.customerId)} says a cash payment of ${dh(e.amount)} isn't right`, customerId: e.customerId, amount: e.amount };
      return { summary: `${name(e?.customerId)} refused a ${dh(e?.amount ?? 0)} line`, customerId: e?.customerId, amount: e?.amount };
    }
    case "pay":
      if (a.payer && a.payer !== a.customerId) return { summary: `Family payment ${dh(a.amount)} from ${name(a.payer)} for ${name(a.customerId)}'s tab`, customerId: a.customerId, amount: a.amount };
      return { summary: `Payment ${dh(a.amount)} by ${a.method.toUpperCase()} from ${name(a.customerId)}${a.offline ? " (offline, queued)" : ""}`, customerId: a.customerId, amount: a.amount };
    case "sync":
      return { summary: "Offline payments synced and settled" };
    case "topUp":
      return { summary: `${name(a.customerId)} topped up the wallet with ${dh(a.amount)}`, customerId: a.customerId, amount: a.amount };
    case "addCustomer":
      return { summary: `New customer ${a.name} added (limit ${dh(a.limit)})` };
    case "anonymizeCustomer":
      return { summary: "A customer deleted their account", customerId: a.customerId };
    case "setCounter":
      return { summary: `${name(a.customerId)} now confirms purchases ${a.counter === "whatsapp" ? "with a WhatsApp photo + PIN" : a.counter === "sms" ? "with an SMS code" : "in the app"}`, customerId: a.customerId };
    case "setCustomerPin":
      return { summary: `${name(a.customerId)} reset their PIN`, customerId: a.customerId };
    case "setLimit":
      return { summary: `Limit for ${name(a.customerId)} set to ${dh(a.limit)}`, customerId: a.customerId };
    case "simulateFraud":
      return { summary: `Blocked ${dh(a.amount)} transfer on ${name(a.customerId)}'s wallet (risk 0.94)`, customerId: a.customerId, amount: a.amount };
    case "resolveFraud":
      return { summary: `Fraud case marked ${a.status}` };
    case "acceptOffer":
      return { summary: `Stock financing accepted, ${dh(s.offer?.amount ?? 0)} paid to ${s.offer?.partner ?? "supplier"}`, amount: s.offer?.amount };
    case "openShop":
      return { summary: `Shop opened: ${s.merchant.name}` };
    case "saveItem":
      return { summary: `Item ${a.status === "published" ? "published" : "saved as draft"}: ${a.name.trim()} (${dh(a.price)})`, amount: a.price };
    case "deleteItem":
      return { summary: "Item deleted" };
    case "grantConsent":
      return { summary: `${name(a.customerId)} shared their Pass with ${a.lender} for ${a.hours} h`, customerId: a.customerId };
    case "revokeConsent":
      return { summary: `${name(a.customerId)} revoked a Pass share`, customerId: a.customerId };
    case "setPayoutAccount":
      return { summary: "Bank account added for withdrawals (usable in 24 h)" };
    case "withdraw":
      return { summary: a.to === "agent" ? `Withdrawal of ${dh(a.amount)} as cash at an agent` : `Withdrawal of ${dh(a.amount)} to the bank${a.speed === "nextday" ? ", arriving tomorrow" : ""}`, amount: a.amount };
    case "failPayout":
      return { summary: "A withdrawal was returned; the money is back in the balance" };
  }
}
