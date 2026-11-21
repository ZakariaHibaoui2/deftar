"use client";
/**
 * Aman, the trust agent (shield sticker): grades a customer from their confirmed karné, explains why, and proposes a
 * limit change. The shop owner approves; nothing changes on its own.
 */
import { useState } from "react";
import { Check, ShieldAlert, Star, TrendingDown, TrendingUp } from "lucide-react";
import { useT } from "@/lib/i18n";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { useLive } from "@/lib/live/client";
import type { LiveState } from "@/lib/live/model";
import { customerTrust, type TrustReason, type TrustVerdict } from "@/lib/live/trust-agent";
import { Companion, fx, type MascotMood } from "./fx2";
import { useNow, useToast } from "./kit";

const MOOD: Record<TrustVerdict["level"], MascotMood> = { good: "happy", new: "wave", watch: "think", risky: "sad" };
const LABEL: Record<TrustVerdict["level"], string> = { good: "Trusted payer", new: "New customer", watch: "Keep an eye", risky: "Risky: be careful" };
const TONE: Record<TrustVerdict["level"], string> = { good: "text-mint-deep", new: "text-ink-soft", watch: "text-saffron-deep", risky: "text-stamp-deep" };

function useReason() {
  const tr = useT();
  return (r: TrustReason) => {
    const v = r.vars ? { ...r.vars, ...(r.vars.amount !== undefined ? { amount: money(Number(r.vars.amount), 0) } : {}) } : undefined;
    return tr(r.text, v);
  };
}

export function Stars({ n, className }: { n: number; className?: string }) {
  const tr = useT();
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} role="img" aria-label={tr("{n} of 5 stars", { n })} dir="ltr">
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} aria-hidden className={cn("size-3.5", i <= n ? "fill-[#ffb020] text-[#ffb020]" : "text-white/25")} />)}
    </span>
  );
}

/** The full card in the customer sheet: grade, reasons and the limit suggestion to approve. */
export function TrustAgentCard({ s, customerId }: { s: LiveState; customerId: string }) {
  const tr = useT();
  const reason = useReason();
  const live = useLive();
  const toast = useToast();
  const now = useNow();
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const c = s.customers.find((x) => x.id === customerId);
  if (!c) return null;
  const v = customerTrust(s, customerId, now);
  const sug = v.suggestion;
  const sugKey = sug ? `${customerId}:${sug.kind}:${sug.to}` : null;
  const first = tr(c.name.split(" ")[0]);

  const approve = async () => {
    if (!sug) return;
    setBusy(true);
    const r = await live.send({ type: "setLimit", customerId, limit: sug.to });
    setBusy(false);
    if (r.ok) { toast(tr("{v0}'s limit is now {v1}", { v0: first, v1: money(sug.to, 0) }), "ok"); fx.react(sug.kind === "raise" ? "happy" : "think"); }
    else toast(r.error ?? tr("Couldn't change the limit"), "err");
  };

  return (
    <section className="mt-3 rounded-[22px] border border-white/10 bg-white/[0.04] p-4" aria-label={tr("Aman · trust check")}>
      <div className="flex items-center gap-3">
        <span className="-my-2 shrink-0" aria-hidden><Companion id="aman" size={60} mood={MOOD[v.level]} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] text-ink-soft">{tr("Aman · trust check")}</p>
          <p className={cn("text-[15px] font-semibold", TONE[v.level])}>{tr(LABEL[v.level])}</p>
          <Stars n={v.stars} className="mt-1" />
        </div>
      </div>
      <ul className="mt-3 space-y-1.5">
        {v.reasons.slice(0, 4).map((r, i) => (
          <li key={i} className="flex items-start gap-2 text-[13px]">
            <span aria-hidden className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", r.tone === "good" ? "bg-mint" : r.tone === "bad" ? "bg-stamp" : "bg-white/40")} />
            <span className="min-w-0">{reason(r)}</span>
          </li>
        ))}
      </ul>
      {sug && dismissed !== sugKey && (
        <div className={cn("mt-3 rounded-2xl border px-3 py-3", sug.kind === "raise" ? "border-mint/25 bg-mint/10" : "border-stamp/25 bg-stamp-soft")}>
          <p className="flex items-center gap-2 text-[13px] font-semibold">
            {sug.kind === "raise" ? <TrendingUp className="size-4 shrink-0 text-mint-deep" /> : <TrendingDown className="size-4 shrink-0 text-stamp-deep" />}
            <span>{sug.kind === "raise" ? tr("Raise {v0}'s limit from {v1} to {v2}?", { v0: first, v1: money(sug.from, 0), v2: money(sug.to, 0) }) : tr("Lower {v0}'s limit from {v1} to {v2}?", { v0: first, v1: money(sug.from, 0), v2: money(sug.to, 0) })}</span>
          </p>
          <div className="mt-2.5 flex gap-2">
            <button onClick={approve} disabled={busy} className="press flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-[#070820] disabled:opacity-50"><Check className="size-4" />{tr("Approve")}</button>
            <button onClick={() => setDismissed(sugKey)} className="press rounded-full bg-white/10 px-4 py-2 text-[13px] font-semibold">{tr("Not now")}</button>
          </div>
        </div>
      )}
      <p className="mt-3 text-[11px] text-ink-soft">{tr("Only purchases the customer confirmed and payments not disputed count. You decide.")}</p>
    </section>
  );
}

/** The short warning in "Add credit" before giving more credit to a customer Aman is worried about. */
export function TrustWarning({ s, customerId }: { s: LiveState; customerId: string }) {
  const reason = useReason();
  const tr = useT();
  const now = useNow();
  const v = customerTrust(s, customerId, now);
  if (!v.warn) return null;
  return (
    <div role="status" className="mt-3 flex items-center gap-3 rounded-2xl border border-stamp/25 bg-stamp-soft px-3 py-2">
      <span className="-my-1 shrink-0" aria-hidden><Companion id="aman" size={40} mood="sad" /></span>
      <p className="min-w-0 flex-1 text-[13px]"><ShieldAlert aria-hidden className="me-1 inline size-4 align-[-3px] text-stamp-deep" /><b className="font-semibold">{tr("Aman")}:</b> {reason(v.warn)}</p>
      <Stars n={v.stars} className="shrink-0" />
    </div>
  );
}
