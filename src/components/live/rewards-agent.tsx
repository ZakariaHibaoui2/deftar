"use client";
/**
 * Flous, the rewards agent, on the customer's home: Baraka points from bank payments, the goal the agent set and
 * why, and the cash it already put into the wallet. Converting needs no tap: it happens the moment the goal is met.
 */
import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { LiveState, RewardEvent } from "@/lib/live/model";
import { rewardPlan, type RewardReason } from "@/lib/live/rewards-agent";
import { Companion, fx } from "./fx2";
import { ease, useNow, useRelTime } from "./kit";

const NOTE: Record<NonNullable<RewardEvent["note"]>, string | null> = { trusted: null, capped: "Daily limit reached", round_trip: "No points: paid back within minutes", paused: "No points while paused" };

export function RewardsAgentCard({ s, customerId }: { s: LiveState; customerId: string }) {
  const tr = useT();
  const now = useNow();
  const relTime = useRelTime();
  const plan = rewardPlan(s, customerId, now);
  const reason = (r: RewardReason) => tr(r.text, r.vars ? { ...r.vars, ...(r.vars.amount !== undefined ? { amount: money(Number(r.vars.amount), 0) } : {}) } : undefined);
  const pct = Math.min(1, plan.points / Math.max(1, plan.goal));
  const last = plan.cashed[0];

  // a conversion just happened while the app is open: Flous says so (the wallet's coins drop on their own)
  const seen = useRef(last?.id);
  useEffect(() => {
    if (!last || last.id === seen.current) return;
    seen.current = last.id;
    fx.react("wow", tr("Flous: {amount} of Baraka points went into your wallet!", { amount: money(last.amount ?? 0) }));
  }, [last, tr]);

  return (
    <section className="glass mt-3 rounded-[24px] p-4 sm:p-5" aria-label={tr("Flous · rewards agent")}>
      <div className="flex items-center gap-3">
        <span className="-my-2 shrink-0" aria-hidden><Companion id="flous" size={56} mood={plan.paused ? "sad" : pct >= 0.75 ? "happy" : "wave"} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] text-ink-soft">{tr("Flous · rewards agent")}</p>
          <p className="flex items-center gap-1.5 text-[15px] font-semibold"><Sparkles aria-hidden className="size-4 text-saffron" />{tr("Baraka points")}</p>
        </div>
        <p className="tnum shrink-0 text-end text-[13px] text-ink-soft" dir="ltr"><b className="text-[22px] font-semibold text-ink">{plan.points}</b> / {plan.goal}</p>
      </div>

      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={plan.goal} aria-valuenow={plan.points} aria-label={tr("{n} of {goal} points", { n: plan.points, goal: plan.goal })}>
        <motion.div initial={{ width: 0 }} animate={{ width: `${pct * 100}%` }} transition={{ duration: 0.9, ease }} className={cn("h-full rounded-full", plan.paused ? "bg-white/30" : "bg-gradient-to-r from-[#ffb020] to-[#5cf0c8]")} />
      </div>
      <p className="mt-2 text-[12.5px] text-ink-soft">
        {tr("At {goal} points, {amount} goes into your wallet on its own", { goal: plan.goal, amount: money(plan.goalValue) })}
        {plan.points < plan.goal && <> · <span className="tnum">{tr("{n} points to go", { n: plan.goal - plan.points })}</span></>}
      </p>

      <ul className="mt-3 space-y-1.5">
        {plan.reasons.map((r, i) => (
          <li key={i} className="flex items-start gap-2 text-[13px]">
            <span aria-hidden className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", r.tone === "good" ? "bg-mint" : r.tone === "bad" ? "bg-stamp" : "bg-white/40")} />
            <span className="min-w-0">{reason(r)}</span>
          </li>
        ))}
      </ul>

      {(plan.cashed.length > 0 || plan.earned.length > 0) ? (
        <ul className="mt-3 divide-y divide-white/[0.06] rounded-2xl bg-white/[0.04]">
          {plan.cashed.slice(0, 1).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-[13px]">
              <span className="font-semibold text-mint">{tr("+{amount} added to your wallet", { amount: money(r.amount ?? 0) })}</span>
              <span className="shrink-0 text-[12px] text-ink-soft">{relTime(r.at, now)}</span>
            </li>
          ))}
          {plan.earned.map((r) => {
            const note = r.note ? NOTE[r.note] : null;
            return (
              <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-[13px]">
                <span className="min-w-0">
                  <span className="tnum block">{tr("+{n} points · {amount} paid by bank", { n: r.points, amount: money(r.paid ?? 0) })}</span>
                  {note && <span className="block text-[11.5px] text-saffron-deep">{tr(note)}</span>}
                </span>
                <span className="shrink-0 text-[12px] text-ink-soft">{relTime(r.at, now)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 rounded-2xl bg-white/[0.04] px-3 py-2.5 text-[13px] text-ink-soft">{tr("Pay by card or QR to start earning")}</p>
      )}

      <p className="mt-3 text-[11px] text-ink-soft">
        {plan.totalCashed > 0 && <>{tr("So far: {amount} back in your wallet", { amount: money(plan.totalCashed) })} · </>}
        {tr("100 points = 1 DH. Paid by Deftar, never by the shop.")}
      </p>
    </section>
  );
}
