import "server-only";
import { translate } from "@/lib/i18n/translate";
import { balanceOf, type Action, type LiveState } from "@/lib/live/model";
import { getPrefs, notify, notifyEmail, notifyEmailAllCustomers, type EmailTarget, type NotifyResult } from "./service";
import type { EmailData, EmailKind, EmailLang } from "./email-templates";
import type { NotifyEvent, NotifyLang } from "./messages";
import { sendSms } from "./providers";
import { read as readAuth } from "@/lib/auth/store";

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

/** Fire-and-forget account email (never blocks or breaks the ledger action). */
export function mail(target: EmailTarget, kind: EmailKind, data: EmailData, key: string, lang?: EmailLang) {
  void notifyEmail(target, kind, data, key, lang).catch((e) => console.error("[notify] email not queued", e));
}

/** A text to the shop owner, on their account phone and in their language. Never throws, never blocks the ledger. */
export async function smsOwner(who: { phone?: string; lang?: NotifyLang } | string | undefined, text: string, vars: Record<string, string>) {
  try {
    const u = typeof who === "string" ? (await readAuth()).users.find((x) => x.id === who) : who;
    if (!u?.phone) return;
    const r = await sendSms(u.phone, translate(u.lang ?? "ar", text, vars));
    if (!r.ok) console.error("[notify] owner SMS not sent", r);
  } catch (e) { console.error("[notify] owner SMS not sent", e); }
}

/** Absolute URL for an item photo in emails. */
const abs = (u?: string) => (u ? `${(process.env.PUBLIC_BASE_URL || "http://localhost:3000").replace(/\/$/, "")}${u}` : undefined);

/**
 * Called after a ledger action was committed. The ledger line id is the idempotency key: a retried action never notifies twice.
 * WhatsApp/SMS follow the customer's own channel settings; account emails go to the account's verified email.
 */
export function onLedgerAction(a: Action, s: LiveState) {
  const shop = s.merchant.name;
  const entry = (id: string) => s.entries.find((e) => e.id === id);
  const bal = (c: string) => Math.max(0, balanceOf(s, c));
  switch (a.type) {
    case "createCheckout": {
      // a QR addressed to one customer: they can also pay it remotely from the link in this email
      if (!a.customerId) return;
      const c = s.checkouts?.find((x) => x.id === a.id);
      if (!c) return;
      return mail({ customerId: a.customerId }, "payment_request", { shop, amount: c.amount, lines: c.lines, link: `/pay/${c.id}`, at: c.expiresAt }, `payment_request:${c.id}`);
    }
    case "addCredit": {
      const e = entry(a.id);
      // a Close Elder purchase: the elder gets the counter code by SMS; the caregiver hears once it is confirmed
      if (e?.status === "pending_elder_otp") return;
      mail({ customerId: a.customerId }, "credit_added", { shop, amount: e?.amount ?? a.amount, balance: bal(a.customerId), lines: e?.lines, ref: a.id, at: e?.createdAt }, `credit_added:${a.id}`);
      return notifyEvent(s, a.customerId, "credit_added", `credit_added:${a.id}`, e?.amount ?? a.amount);
    }
    case "sign":
    case "reject": {
      const e = entry(a.entryId);
      if (!e) return;
      return mail({ customerId: e.customerId }, a.type === "sign" ? "line_signed" : "line_rejected", { shop, amount: e.amount, balance: bal(e.customerId), lines: e.lines, ...(a.type === "sign" ? { method: a.method } : {}), ref: e.id, at: Date.now() }, `${a.type}:${e.id}`);
    }
    case "pay": {
      const e = entry(a.id);
      const amount = e?.amount ?? a.amount;
      mail({ customerId: a.customerId }, "payment_received", { shop, amount, method: a.method, balance: bal(a.customerId), ref: a.id, at: e?.createdAt }, `payment_received:${a.id}`);
      if (a.payer && a.payer !== a.customerId) mail({ customerId: a.payer }, "purchase", { shop, amount, method: a.method, detail: s.customers.find((c) => c.id === a.customerId)?.name, ref: a.id, at: e?.createdAt }, `family_payment:${a.id}`);
      return notifyEvent(s, a.customerId, "payment_received", `payment_received:${a.id}`, amount);
    }
    case "payCheckout": {
      const c = s.checkouts?.find((x) => x.id === a.checkoutId);
      if (!c) return;
      mail({ customerId: a.customerId }, "purchase", { shop, amount: c.amount, lines: c.lines, method: a.method, ref: c.paymentId ?? c.id, at: c.paidAt }, `purchase:${a.checkoutId}`);
      return notifyEvent(s, a.customerId, "payment_received", `payment_received:checkout:${a.checkoutId}`, c.amount);
    }
    case "topUp": {
      const c = s.customers.find((x) => x.id === a.customerId);
      return mail({ customerId: a.customerId }, "topup", { amount: a.amount, wallet: c?.wallet, method: "qr", ref: a.id, at: Date.now() }, `topup:${a.id}`);
    }
    case "grantConsent":
      return mail({ customerId: a.customerId }, "security", { what: "pass_shared", detail: `${a.lender} · ${a.hours} h`, at: Date.now() }, `consent:${a.id}`);
    case "revokeConsent":
      return mail({ customerId: a.customerId }, "security", { what: "pass_revoked", at: Date.now() }, `revoke:${a.grantId}`);
    case "simulateFraud": {
      const al = s.alerts.find((x) => x.id === a.id);
      return mail({ customerId: a.customerId }, "fraud_blocked", { amount: a.amount, detail: al ? `${al.city} · ${al.device}` : undefined, at: al?.at }, `fraud:${a.id}`);
    }
    case "failPayout": {
      const p = s.payouts?.find((x) => x.id === a.id);
      if (!p) return;
      void smsOwner(s.merchant.ownerUid, "Deftar: your withdrawal of {amount} DH could not be paid. The money is back in your Deftar balance.", { amount: amountText(p.amount + p.fee) });
      return;
    }
    case "openShop":
      return mail({ uid: a.ownerUid }, "shop_opened", { shop, name: s.merchant.owner }, `shop_opened:${a.ownerUid}:${shop}`);
    case "saveItem": {
      const it = (s.items ?? []).find((x) => x.id === a.id);
      // first time it goes public: tell every customer of the store
      if (!it || it.status !== "published" || it.publishedAt !== it.updatedAt) return;
      void notifyEmailAllCustomers(s.customers.map((c) => c.id), "item_published", { shop, item: it.name, price: it.price, description: it.description || undefined, image: abs(it.image) }, `item:${it.id}`).catch(() => {});
      return;
    }
  }
}
