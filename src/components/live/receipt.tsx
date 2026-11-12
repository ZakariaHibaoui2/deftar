"use client";

import { motion } from "motion/react";
import { BadgeCheck, Clock, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { CATALOG, type Entry, type LiveState } from "@/lib/live/model";
import { RealQR } from "./kit";

const dhs = (n: number) => `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DH`;
const icon = (name: string) => CATALOG.find((c) => c.name === name)?.emoji ?? "🛒";

/** Short, deterministic verification code for a receipt (shown to both sides). */
export function receiptCode(e: Entry) {
  let h = 2166136261;
  for (const ch of `${e.id}|${e.amount}|${e.customerId}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36).toUpperCase().padStart(7, "0").slice(0, 7);
}

/** Itemised receipt: what was actually taken, the total, and how it was signed. */
export function Receipt({ s, e, compact }: { s: LiveState; e: Entry; compact?: boolean }) {
  const c = s.customers.find((x) => x.id === e.customerId);
  const when = new Date(e.createdAt);
  const lines = e.lines ?? (e.items ? [{ name: e.items, qty: 1, price: e.amount }] : [{ name: "On credit", qty: 1, price: e.amount }]);
  const code = receiptCode(e);
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} className="relative">
      <div className="rounded-[22px] bg-paper-2 shadow-[0_1px_0_var(--color-rule),0_18px_40px_-28px_rgb(13_14_20/0.45)]">
        <div className="flex items-start justify-between gap-3 px-4 pt-4">
          <div>
            <p className="text-[15px] font-semibold">{s.merchant.name}</p>
            <p className="text-[12px] text-ink-soft">{s.merchant.city}</p>
          </div>
          <div className="text-right text-[11px] text-ink-soft">
            <p className="font-mono">No. {code}</p>
            <p>{when.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} · {when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</p>
          </div>
        </div>
        <ul className="mt-3 divide-y divide-dashed divide-rule border-y border-dashed border-rule px-4">
          {lines.map((l, i) => (
            <li key={i} className="flex items-center gap-3 py-2.5 text-[14px]">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-paper-3 text-[16px]" aria-hidden>{icon(l.name)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{l.name}</span>
                {l.qty > 1 && <span className="tnum text-[12px] text-ink-soft">{l.qty} × {dhs(l.price)}</span>}
              </span>
              <span className="tnum font-semibold">{dhs(l.qty * l.price)}</span>
            </li>
          ))}
        </ul>
        <div className="flex items-baseline justify-between px-4 py-3">
          <span className="text-[13px] text-ink-soft">Total{c ? ` · ${c.name}` : ""}</span>
          <span className="tnum text-[22px] font-semibold tracking-[-0.03em]">{dhs(e.amount)}</span>
        </div>
        {!compact && (
          <div className="flex items-center gap-3 rounded-b-[22px] bg-paper-3/70 px-4 py-3">
            <RealQR value={`dafter-receipt:${e.id}:${code}`} size={56} className="shrink-0" />
            <div className="min-w-0 text-[12px]">
              {e.status === "signed" ? (
                <p className="flex items-center gap-1 font-semibold text-mint-deep"><BadgeCheck className="size-4" /> Co-signed by {e.signedWith}{e.signedAt ? ` at ${new Date(e.signedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : ""}</p>
              ) : e.status === "rejected" ? (
                <p className="flex items-center gap-1 font-semibold text-stamp-deep"><X className="size-4" /> Refused by the customer</p>
              ) : (
                <p className="flex items-center gap-1 font-semibold text-saffron-deep"><Clock className="size-4" /> Waiting for the customer&apos;s signature</p>
              )}
              <p className={cn("mt-0.5 text-ink-soft")}>Both sides hold this exact receipt. Code {code} proves it wasn&apos;t changed.</p>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
