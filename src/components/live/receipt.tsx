"use client";

import { motion } from "motion/react";
import { BadgeCheck, Clock, X } from "lucide-react";
import { Fragment, useMemo, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/i18n";
import { CATALOG, type Entry, type LiveState } from "@/lib/live/model";
import { RealQR } from "./kit";
import { ReceiptDownload } from "./receipt-download";

const rawDhs = (n: number) => `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DH`;
const icon = (name: string) => CATALOG.find((c) => c.name === name)?.emoji ?? "🛒";

/* ------------------------------------------------------------------ */
/* i18n helpers shared by the customer-side screens                    */
/* ------------------------------------------------------------------ */

/** Unicode isolates: keep "100.00 DH", codes and phone numbers left-to-right inside Arabic sentences. */
const LRI = "⁦";
const PDI = "⁩";

type TFn = (s: string, vars?: Record<string, string | number>) => string;

/** Server / model errors arrive in English, some with a number inside. Map them to dictionary keys. */
function translateError(msg: string, t: TFn, ltr: (s: string) => string): string {
  let m: RegExpMatchArray | null;
  if ((m = msg.match(/^Wrong code\. (\d+) (?:try|tries) left\.$/))) return m[1] === "1" ? t("Wrong code. 1 try left.") : t("Wrong code. {n} tries left.", { n: m[1] });
  if ((m = msg.match(/^Wait (\d+) s before asking for another code\.$/))) return t("Wait {n} s before asking for another code.", { n: m[1] });
  if ((m = msg.match(/^Too many wrong PINs\. Try again in (\d+) minutes?\.$/))) return m[1] === "1" ? t("Too many wrong PINs. Try again in 1 minute.") : t("Too many wrong PINs. Try again in {n} minutes.", { n: m[1] });
  if ((m = msg.match(/^Your wallet has only ([\d.,]+ DH)\. Top up first\.$/))) return t("Your wallet has only {amount}. Top up first.", { amount: ltr(m[1]) });
  if ((m = msg.match(/^The tab is only ([\d.,]+ DH)$/))) return t("The tab is only {amount}", { amount: ltr(m[1]) });
  if ((m = msg.match(/^You can keep up to (\d+) cards$/))) return t("You can keep up to {n} cards", { n: m[1] });
  return t(msg);
}

/**
 * Translation + locale formatting for one screen.
 * - t: dictionary lookup · te: same, for English server errors · dhs: money, isolated LTR in Arabic
 * - ltr: isolate any code / phone / number · rel: relative time · locale: BCP 47 tag for Intl
 */
export function useFmt() {
  const { t, lang, dir } = useLang();
  return useMemo(() => {
    const ltr = (s: string) => (dir === "rtl" ? `${LRI}${s}${PDI}` : s);
    const dhs = (n: number, sign = "") => ltr(sign + rawDhs(n));
    const locale = lang === "ar" ? "ar-MA" : lang === "fr" ? "fr-MA" : "en-GB";
    const te = (msg: string | null | undefined, fallback = "") => (msg ? translateError(msg, t, ltr) : fallback);
    const time = (d: Date | number) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const rel = (at: number, now: number) => {
      const s = Math.max(0, Math.round((now - at) / 1000));
      if (s < 45) return t("just now");
      const m = Math.round(s / 60);
      const h = Math.round(m / 60);
      const d = Math.round(h / 24);
      if (lang === "en") return m < 60 ? `${m} min ago` : h < 24 ? `${h} h ago` : `${d} day${d > 1 ? "s" : ""} ago`;
      // CLDR handles the Arabic dual / plural forms and the French wording
      const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "always", style: lang === "fr" ? "short" : "long" });
      return m < 60 ? rtf.format(-m, "minute") : h < 24 ? rtf.format(-h, "hour") : rtf.format(-d, "day");
    };
    return { t, te, lang, dir, ltr, dhs, locale, time, rel };
  }, [t, lang, dir]);
}

/** Put React nodes into a translated sentence: fill(t("You owe {amount}"), { amount: <b>…</b> }). */
export function fill(sentence: string, slots: Record<string, ReactNode>): ReactNode {
  return sentence.split(/(\{\w+\})/).map((part, i) => {
    const k = /^\{(\w+)\}$/.exec(part)?.[1];
    return <Fragment key={i}>{k && k in slots ? slots[k] : part}</Fragment>;
  });
}

/** Short, deterministic verification code for a receipt (shown to both sides). */
export function receiptCode(e: Entry) {
  let h = 2166136261;
  for (const ch of `${e.id}|${e.amount}|${e.customerId}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36).toUpperCase().padStart(7, "0").slice(0, 7);
}

/** Itemised receipt: what was actually taken, the total, and how it was signed. */
export function Receipt({ s, e, compact }: { s: LiveState; e: Entry; compact?: boolean }) {
  const { t, dhs, ltr, locale, time } = useFmt();
  const c = s.customers.find((x) => x.id === e.customerId);
  const when = new Date(e.createdAt);
  const fallback = e.kind === "payment" ? (e.source === "cash" ? "Cash payment" : "Payment") : e.kind === "topup" ? "Wallet top-up" : "On credit";
  const lines = e.lines ?? [{ name: e.items || fallback, qty: 1, price: e.amount }];
  const code = receiptCode(e);
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className="relative">
      <div className="rounded-[22px] bg-paper-2 shadow-[0_1px_0_var(--color-rule),0_18px_40px_-28px_rgb(13_14_20/0.45)]">
        <div className="flex items-start justify-between gap-3 px-4 pt-4">
          <div>
            <p className="text-[15px] font-semibold">{s.merchant.name}</p>
            <p className="text-[12px] text-ink-soft">{t(s.merchant.city)}</p>
          </div>
          <div className="text-end text-[11px] text-ink-soft">
            <p className="font-mono rtl:[direction:rtl]!">{fill(t("No. {code}"), { code: <span dir="ltr">{code}</span> })}</p>
            <p>{when.toLocaleDateString(locale, { day: "numeric", month: "short" })} · {time(when)}</p>
          </div>
        </div>
        <ul className="mt-3 divide-y divide-dashed divide-rule border-y border-dashed border-rule px-4">
          {lines.map((l, i) => (
            <li key={i} className="flex items-center gap-3 py-2.5 text-[14px]">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-paper-3 text-[16px]" aria-hidden>{icon(l.name)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{t(l.name)}</span>
                {l.qty > 1 && <span className="tnum text-[12px] text-ink-soft">{l.qty} × {dhs(l.price)}</span>}
              </span>
              <span className="tnum font-semibold">{dhs(l.qty * l.price)}</span>
            </li>
          ))}
        </ul>
        <div className="flex items-baseline justify-between px-4 py-3">
          <span className="text-[13px] text-ink-soft">{t("Total")}{c ? <> · <bdi>{c.name}</bdi></> : ""}</span>
          <span className="tnum text-[22px] font-semibold tracking-[-0.03em]">{dhs(e.amount)}</span>
        </div>
        {!compact && (
          <div className="flex items-center gap-3 rounded-b-[22px] bg-paper-3/70 px-4 py-3">
            <RealQR value={`dafter-receipt:${e.id}:${code}`} size={56} className="shrink-0" />
            <div className="min-w-0 text-[12px]">
              {e.status === "signed" && e.confirmedBy ? (
                <p className="flex items-center gap-1 font-semibold text-mint-deep"><BadgeCheck className="size-4" /> {t(e.confirmedBy === "WHATSAPP_VISUAL_PIN" ? "Confirmed with the WhatsApp PIN" : e.confirmedBy === "SMS_OTP" ? "Confirmed with the SMS code" : "Confirmed with the elder's SMS code")}{e.signedAt ? <> · {ltr(time(e.signedAt))}</> : null}</p>
              ) : e.status === "pending_elder_otp" ? (
                <p className="flex items-center gap-1 font-semibold text-saffron-deep"><Clock className="size-4" /> {t(e.counterChannel === "whatsapp" ? "Waiting for the WhatsApp PIN" : "Waiting for the elder's SMS code")}</p>
              ) : e.status === "expired" ? (
                <p className="flex items-center gap-1 font-semibold text-stamp-deep"><X className="size-4" /> {t(e.counterChannel === "whatsapp" ? "Not added: the WhatsApp PIN was not given in time" : "Not added: the elder's code was not given in time")}</p>
              ) : e.status === "signed" || e.confirm === "confirmed" ? (
                <p className="flex items-center gap-1 font-semibold text-mint-deep"><BadgeCheck className="size-4" /> {e.signedAt ? t("Co-signed by {method} at {time}", { method: t(String(e.signedWith)), time: ltr(time(e.signedAt)) }) : t("Co-signed by {method}", { method: t(String(e.signedWith)) })}</p>
              ) : e.confirm === "waiting" ? (
                <p className="flex items-center gap-1 font-semibold text-saffron-deep"><Clock className="size-4" /> {t("Waiting for the customer to confirm")}</p>
              ) : e.confirm === "disputed" ? (
                <p className="flex items-center gap-1 font-semibold text-stamp-deep"><X className="size-4" /> {t("The customer says this isn't right")}</p>
              ) : e.kind !== "credit" ? (
                <p className="flex items-center gap-1 font-semibold text-mint-deep"><BadgeCheck className="size-4" /> {t(e.status === "queued" ? "Offline · queued" : "Settled")}</p>
              ) : e.status === "rejected" ? (
                <p className="flex items-center gap-1 font-semibold text-stamp-deep"><X className="size-4" /> {t("Refused by the customer")}</p>
              ) : (
                <p className="flex items-center gap-1 font-semibold text-saffron-deep"><Clock className="size-4" /> {t("Waiting for the customer's signature")}</p>
              )}
              <p className={cn("mt-0.5 text-ink-soft")}>{t("Both sides hold this exact receipt. Code {code} proves it wasn't changed.", { code: ltr(code) })}</p>
            </div>
          </div>
        )}
      </div>
      {!compact && <ReceiptDownload s={s} e={e} code={code} />}
    </motion.div>
  );
}
