import type { Action, LiveState } from "./model";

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
    case "addCredit":
      return { summary: `Credit ${dh(a.amount)} for ${name(a.customerId)}, awaiting signature`, customerId: a.customerId, amount: a.amount };
    case "sign": {
      const e = s.entries.find((x) => x.id === a.entryId);
      return { summary: `${name(e?.customerId)} signed ${dh(e?.amount ?? 0)} by ${a.method}`, customerId: e?.customerId, amount: e?.amount };
    }
    case "reject": {
      const e = s.entries.find((x) => x.id === a.entryId);
      return { summary: `${name(e?.customerId)} refused a ${dh(e?.amount ?? 0)} line`, customerId: e?.customerId, amount: e?.amount };
    }
    case "pay":
      return { summary: `Payment ${dh(a.amount)} by ${a.method.toUpperCase()} from ${name(a.customerId)}${a.offline ? " (offline, queued)" : ""}`, customerId: a.customerId, amount: a.amount };
    case "sync":
      return { summary: "Offline payments synced and settled" };
    case "topUp":
      return { summary: `${name(a.customerId)} topped up the wallet with ${dh(a.amount)}`, customerId: a.customerId, amount: a.amount };
    case "addCustomer":
      return { summary: `New customer ${a.name} added (limit ${dh(a.limit)})` };
    case "setLimit":
      return { summary: `Limit for ${name(a.customerId)} set to ${dh(a.limit)}`, customerId: a.customerId };
    case "simulateFraud":
      return { summary: `Blocked ${dh(a.amount)} transfer on ${name(a.customerId)}'s wallet (risk 0.94)`, customerId: a.customerId, amount: a.amount };
    case "resolveFraud":
      return { summary: `Fraud case marked ${a.status}` };
    case "acceptOffer":
      return { summary: `Stock financing accepted, ${dh(s.offer?.amount ?? 0)} paid to ${s.offer?.partner ?? "supplier"}`, amount: s.offer?.amount };
    case "reset":
      return { summary: "Demo data reset" };
  }
}
