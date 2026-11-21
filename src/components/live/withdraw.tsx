"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Banknote, Building2, Check, Clock, KeyRound, LoaderCircle, Undo2 } from "lucide-react";
import { useLang, useT } from "@/lib/i18n";
import { digitsOnly, parseAmount } from "@/lib/digits";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { newId, useLive } from "@/lib/live/client";
import {
  heldBalance, HOLD_MS, PAYOUT_FEE, PAYOUT_MIN, payoutLimit, payoutStatus, validRib, withdrawable, withdrawnToday,
  type LiveState, type Payout,
} from "@/lib/live/model";
import { DotMoney, inputCls, PrimaryButton, Sheet, useNow, useRelTime, useToast } from "./kit";
import { fx } from "./fx2";

/**
 * The shop owner takes their digital takings out: to their bank account (instant for 2 DH, or free the next morning)
 * or as cash at any agent with a one-time code. New bank accounts and payments under a fraud check wait 24 h.
 */
export function WithdrawSheet({ s, open, onClose }: { s: LiveState; open: boolean; onClose: () => void }) {
  const tr = useT();
  const { lang } = useLang();
  const live = useLive();
  const toast = useToast();
  const now = useNow();
  const relTime = useRelTime();
  const [to, setTo] = useState<Payout["to"]>("bank");
  const [speed, setSpeed] = useState<Payout["speed"]>("instant");
  const [amount, setAmount] = useState("");
  const [rib, setRib] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<{ code: string; amount: number } | null>(null);

  const acct = s.payoutAccount;
  const readyAt = acct ? acct.addedAt + HOLD_MS : 0;
  const waiting = to === "bank" && !!acct && now < readyAt;
  const fee = to === "agent" || speed === "instant" ? PAYOUT_FEE : 0;
  const free = withdrawable(s, now);
  const held = heldBalance(s, now);
  const left = Math.max(0, payoutLimit(s) - withdrawnToday(s, now));
  const max = Math.max(0, Math.floor(Math.min(free - fee, left) * 100) / 100);
  const amt = parseAmount(amount);
  const tooMuch = amt > max + 0.001;
  const when = (t: number) => new Date(t).toLocaleString(lang === "ar" ? "ar-MA-u-nu-latn" : lang === "fr" ? "fr-MA" : "en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const ribDigits = digitsOnly(rib).slice(0, 24);
  const needAccount = to === "bank" && (!acct || editing);
  const canSend = !busy && !needAccount && !waiting && amt >= PAYOUT_MIN && !tooMuch;

  const saveRib = async () => {
    setBusy(true);
    const r = await live.send({ type: "setPayoutAccount", rib: ribDigits });
    setBusy(false);
    if (r.ok) { setRib(""); setEditing(false); toast(tr("Bank account saved. It can receive money in 24 hours."), "ok"); }
    else toast(r.error ?? "Couldn't save", "err");
  };

  const send = async () => {
    setBusy(true);
    const r = await live.send({ type: "withdraw", id: newId("w"), amount: amt, to, speed: to === "agent" ? "instant" : speed });
    setBusy(false);
    if (!r.ok) { fx.react("sad"); toast(r.error ?? "Withdrawal refused", "err"); return; }
    fx.burst("coins"); fx.react("happy");
    setAmount("");
    if (r.pickupCode) setCode({ code: r.pickupCode, amount: amt });
    else toast(speed === "instant" ? tr("{v0} sent to your bank account", { v0: money(amt) }) : tr("{v0} arrives in your bank account tomorrow morning", { v0: money(amt) }), "ok");
  };

  const close = () => { setCode(null); setEditing(false); onClose(); };
  const payouts = s.payouts ?? [];

  return (
    <Sheet open={open} onClose={close} title={tr("Withdraw")}>
      {code ? (
        <div className="flex flex-col items-center py-4 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-mint text-[#03302a]"><KeyRound className="size-6" /></span>
          <p className="mt-4 text-[14px] text-ink-soft">{tr("Pickup code for {v0}", { v0: money(code.amount) })}</p>
          <p dir="ltr" className="tnum mt-1 font-mono text-[34px] font-semibold tracking-[0.12em]">{code.code.slice(0, 4)} {code.code.slice(4)}</p>
          <p className="mt-3 max-w-xs text-[13px] text-ink-soft">{tr("Show this code with your ID at any cash agent. We also sent it to your phone by SMS. Never share it.")}</p>
          <PrimaryButton className="mt-5" onClick={() => setCode(null)}>{tr("Done")}</PrimaryButton>
        </div>
      ) : (
        <>
          <div className="hero-night relative overflow-hidden rounded-[24px] border border-white/10 p-4">
            <p className="text-[13px] text-ink-soft">{tr("Ready to withdraw")}</p>
            <DotMoney value={free} className="mt-2 text-[32px]" />
            {held > 0 && <p className="mt-2 flex items-center gap-1.5 text-[12px] text-saffron-deep"><Clock className="size-3.5" />{tr("{v0} on hold for 24 h after a blocked fraud attempt", { v0: money(held) })}</p>}
            <p className="mt-1 text-[12px] text-ink-soft">{tr("Daily limit {v0} · {v1} left today", { v0: money(payoutLimit(s), 0), v1: money(left) })}</p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2" role="radiogroup" aria-label={tr("Where to")}>
            {([["bank", Building2, "Bank account", acct ? `•••• ${acct.last4}` : "Add your RIB"], ["agent", Banknote, "Cash at an agent", "Code by SMS"]] as const).map(([k, Icon, t, d]) => (
              <button key={k} role="radio" aria-checked={to === k} onClick={() => setTo(k)} className={cn("press flex items-center gap-2.5 rounded-[20px] border p-3 text-start transition-[border-color,background-color] duration-200", to === k ? "border-majorelle-bright/70 bg-majorelle/15" : "border-white/10 bg-white/[0.04] hover:bg-white/[0.07]")}>
                <Icon className="size-5 shrink-0 text-majorelle-bright" />
                <span className="min-w-0"><span className="block truncate text-[14px] font-semibold">{tr(t)}</span><span dir="auto" className="block truncate text-[11.5px] text-ink-soft">{tr(d)}</span></span>
              </button>
            ))}
          </div>

          {to === "bank" && (needAccount ? (
            <div className="mt-3">
              <input inputMode="numeric" autoComplete="off" value={ribDigits} onChange={(e) => setRib(e.target.value)} placeholder={tr("RIB, 24 digits")} aria-label={tr("RIB, 24 digits")} className={cn(inputCls, "tnum font-mono tracking-wider")} dir="ltr" />
              <p className="mt-1.5 text-[12px] text-ink-soft">{tr("In the name of {v0}. For your safety, a new account can receive money 24 hours after it's added.", { v0: s.merchant.owner })}</p>
              {ribDigits.length === 24 && !validRib(ribDigits) && <p className="mt-1 text-[12px] text-stamp-deep">{tr("This RIB isn't valid. Check the 24 digits.")}</p>}
              <PrimaryButton className="mt-3" onClick={saveRib} disabled={busy || !validRib(ribDigits)}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}{tr("Save bank account")}</PrimaryButton>
              {acct && <button onClick={() => setEditing(false)} className="press mt-2 w-full rounded-2xl py-2 text-[13px] font-semibold text-ink-soft">{tr("Cancel")}</button>}
            </div>
          ) : acct && (
            <>
              <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-white/[0.04] px-4 py-3 text-[13px]">
                <span className="min-w-0 truncate"><span dir="ltr">{tr("Bank")} {acct.bank} · •••• {acct.last4}</span> · {acct.holder}</span>
                <button onClick={() => setEditing(true)} className="press shrink-0 text-[13px] font-semibold text-majorelle-bright">{tr("Change")}</button>
              </div>
              {waiting && <p className="mt-2 flex items-center gap-1.5 rounded-2xl bg-saffron-soft px-4 py-3 text-[13px] text-saffron-deep"><Clock className="size-4 shrink-0" />{tr("New account: it can receive money from {v0}. Cash pickup works now.", { v0: when(readyAt) })}</p>}
              <div className="mt-3 grid grid-cols-2 rounded-2xl bg-white/[0.06] p-1 text-[13px] font-semibold" role="tablist">
                {([["instant", "Instant · 2 DH"], ["nextday", "Tomorrow 9:00 · free"]] as const).map(([k, label]) => (
                  <button key={k} role="tab" aria-selected={speed === k} onClick={() => setSpeed(k)} className={cn("relative rounded-xl py-2.5 transition-colors", speed === k ? "text-white" : "text-ink-soft")}>
                    {speed === k && <motion.span layoutId="payout-speed" className="absolute inset-0 rounded-xl bg-gradient-to-b from-[#7d6dff] to-[#4a39f2]" transition={{ type: "spring", duration: 0.4, bounce: 0.2 }} />}
                    <span className="relative">{tr(label)}</span>
                  </button>
                ))}
              </div>
            </>
          ))}

          {!needAccount && !waiting && (
            <>
              <div className="mt-4 flex gap-2">
                <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,٠-٩]/g, ""))} placeholder={tr("Amount (DH)")} aria-label={tr("Amount (DH)")} className={inputCls} />
                <button onClick={() => setAmount(max.toFixed(2))} disabled={max < PAYOUT_MIN} className="press shrink-0 rounded-2xl bg-white/[0.08] px-4 text-[14px] font-semibold disabled:opacity-40">{tr("All")}</button>
              </div>
              <p className={cn("mt-1.5 text-[12px]", tooMuch ? "text-stamp-deep" : "text-ink-soft")}>
                {tooMuch ? tr("You can withdraw up to {v0}", { v0: money(max) }) : fee ? tr("Fee {v0}, taken from your balance", { v0: money(fee) }) : tr("No fee")}
              </p>
              <PrimaryButton className="mt-3" onClick={send} disabled={!canSend}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Banknote className="size-4" />}{amt >= PAYOUT_MIN ? tr("Withdraw {v0}", { v0: money(amt) }) : tr("Withdraw at least 10 DH")}</PrimaryButton>
            </>
          )}

          {payouts.length > 0 && (
            <>
              <h3 className="mt-6 text-[14px] font-semibold">{tr("Withdrawals")}</h3>
              <ul className="mt-1">
                {payouts.slice(0, 10).map((p) => {
                  // the screen clock ticks every 30 s: never older than the withdrawal itself
                  const st = payoutStatus(p, Math.max(now, p.createdAt));
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-3 border-b border-white/[0.07] py-2.5 text-[13px]">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{p.to === "agent" ? tr("Cash pickup") : tr("To the bank")}</span>
                        <span className="text-[11px] text-ink-soft">{relTime(p.createdAt, now)} · </span>
                        <span className={cn("inline-flex items-center gap-1 text-[11px] font-medium", st === "paid" ? "text-mint-deep" : st === "failed" ? "text-stamp-deep" : "text-saffron-deep")}>
                          {st === "paid" ? <Check className="size-3" /> : st === "failed" ? <Undo2 className="size-3" /> : <Clock className="size-3" />}
                          {st === "paid" ? tr("Paid") : st === "failed" ? tr("Returned · money back in your balance") : tr("Arrives {v0}", { v0: when(p.eta) })}
                        </span>
                      </span>
                      <span className={cn("tnum shrink-0 font-semibold", st === "failed" && "line-through opacity-50")}>{money(-(p.amount + p.fee), 2, undefined, true)}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
