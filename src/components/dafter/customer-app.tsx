"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  BadgeCheck,
  Check,
  CreditCard,
  Delete,
  Fingerprint,
  KeyRound,
  MessageSquareText,
  Lock,
  PhoneCall,
  QrCode,
  ScanLine,
  ShieldAlert,
  Store,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { FATIMA, MERCHANT, dh, hm, useDafter } from "@/lib/dafter/store";
import { Cue, Money, Sheet } from "./ui";
import { QR } from "./qr";

const ease = [0.16, 1, 0.3, 1] as const;

export function CustomerApp() {
  const { s, dispatch } = useDafter();
  return (
    <div className="relative h-full">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={s.customerScreen}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.28, ease }}
          className="no-scrollbar absolute inset-x-0 top-0 bottom-[84px] overflow-y-auto"
        >
          {s.customerScreen === "pass" ? <Pass /> : <Home />}
        </motion.div>
      </AnimatePresence>
      <nav className="absolute inset-x-0 bottom-0 z-20 flex h-[84px] items-start justify-around border-t border-rule bg-paper-2/95 px-3 pt-2.5 backdrop-blur">
        {(
          [
            { id: "home", label: "My tabs", icon: Store },
            { id: "pay", label: "Pay", icon: QrCode },
            { id: "pass", label: "Pass", icon: BadgeCheck },
          ] as const
        ).map((t) => {
          const on = t.id === s.customerScreen || (t.id === "pay" && s.customerOverlay.kind === "pay");
          return (
            <button
              key={t.id}
              onClick={() =>
                t.id === "pay"
                  ? dispatch({ type: "customerOverlay", overlay: { kind: "pay", phase: "choose" } })
                  : dispatch({ type: "customerScreen", screen: t.id })
              }
              className={cn(
                "flex w-[80px] flex-col items-center gap-1 rounded-xl py-1 text-[11px] font-medium transition-colors duration-200",
                on ? "text-majorelle" : "text-ink-soft hover:text-ink",
              )}
            >
              <t.icon className="size-[22px]" strokeWidth={on ? 2.2 : 1.7} />
              {t.label}
            </button>
          );
        })}
      </nav>
      <ConfirmSheet />
      <PaySheet />
      <FraudSheet />
    </div>
  );
}

function Home() {
  const { s, goTo } = useDafter();
  const me = s.customers.find((c) => c.id === FATIMA)!;
  const bakery = 45;
  const total = me.balance + bakery;
  const mine = s.entries.filter((e) => e.customerId === FATIMA);
  return (
    <div className="px-5 pb-6 pt-3">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-[13px] text-ink-soft">Salam,</p>
          <h2 className="text-[19px] font-semibold tracking-[-0.01em]">Fatima Zahra</h2>
        </div>
        <span className={cn("flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] font-semibold", s.fraud ? "bg-stamp-soft text-stamp-deep" : "bg-mint-soft text-mint-deep")}>
          {s.fraud ? <Lock className="size-3.5" /> : <BadgeCheck className="size-3.5" />}
          {s.fraud ? "Transfers locked" : "CNIE verified"}
        </span>
      </header>

      <section className="mt-5">
        <p className="text-[12px] text-ink-soft">You owe, across 2 shops</p>
        <Money value={total} className="mt-1 font-serif text-[48px] leading-none tracking-[-0.02em]" />
        <p className="mt-2 text-[12px] text-ink-soft">
          Payday in <span className="font-semibold text-ink">6 days</span> · no interest, ever, on a shop tab
        </p>
      </section>

      <ul className="mt-5 space-y-2.5">
        <li className="rounded-[22px] bg-paper-2 p-4 shadow-[0_1px_0_var(--color-rule)]">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-2xl bg-majorelle text-white">
              <Store className="size-5" />
            </span>
            <div className="flex-1">
              <p className="text-[14px] font-semibold">{MERCHANT.name}</p>
              <p className="text-[12px] text-ink-soft">Bab Ftouh · since 2019</p>
            </div>
            <Money value={me.balance} className="text-[17px] font-semibold" />
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-paper-3">
            <motion.div animate={{ width: `${(me.balance / me.limit) * 100}%` }} transition={{ duration: 0.7, ease }} className="h-full rounded-full bg-majorelle" />
          </div>
          <p className="mt-1.5 text-[11px] text-ink-soft">
            <span className="tnum">{dh(me.limit - me.balance, 0)}</span> left of the limit Ahmed set for you
          </p>
        </li>
        <li className="flex items-center gap-3 rounded-[22px] bg-paper-2 p-4 shadow-[0_1px_0_var(--color-rule)]">
          <span className="grid size-10 place-items-center rounded-2xl bg-saffron-soft text-saffron-deep">
            <Store className="size-5" />
          </span>
          <div className="flex-1">
            <p className="text-[14px] font-semibold">Boulangerie Amal</p>
            <p className="text-[12px] text-ink-soft">Bread on account</p>
          </div>
          <Money value={bakery} className="text-[17px] font-semibold" />
        </li>
      </ul>

      <Cue on={s.step === 2} className="mt-4 block rounded-[20px]">
        <button
          onClick={() => goTo(3)}
          disabled={!!s.fraud}
          className="flex w-full items-center justify-center gap-2 rounded-[20px] bg-ink py-4 text-[15px] font-semibold text-paper transition-transform duration-200 active:scale-[0.98] disabled:opacity-50"
        >
          <ScanLine className="size-4" /> Scan to pay a tab
        </button>
      </Cue>

      <h3 className="mt-6 text-[14px] font-semibold">Lines in your name</h3>
      <ul className="mt-1">
        <AnimatePresence initial={false}>
          {mine.length === 0 && <li className="py-3 text-[12px] text-ink-soft">Nothing new this week.</li>}
          {mine.map((e) => (
            <motion.li
              key={e.id}
              layout
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.45, ease }}
              className="overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-rule py-3 text-[13px]">
                <div>
                  <p className="font-medium">{e.kind === "credit" ? e.items : "Paid by card"}</p>
                  <p className="text-[11px] text-ink-soft">
                    {hm(e.at)} · {e.status === "pending" ? "needs your signature" : e.status === "signed" ? "signed by you" : "settled"}
                  </p>
                </div>
                <span className={cn("tnum font-semibold", e.kind === "credit" ? "text-saffron-deep" : "text-mint-deep")}>
                  {e.kind === "credit" ? "+" : "−"}
                  {dh(e.amount)}
                </span>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

function Pass() {
  const { s } = useDafter();
  return (
    <div className="px-5 pb-6 pt-3">
      <h2 className="font-serif text-[34px] leading-none">Dafter Pass</h2>
      <p className="mt-1 text-[13px] text-ink-soft">Your shop tabs, turned into a credit history you own.</p>
      <motion.div
        initial={{ rotateX: 18, opacity: 0, y: 16 }}
        animate={{ rotateX: 0, opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease }}
        style={{ transformPerspective: 900 }}
        className="relative mt-5 overflow-hidden rounded-[26px] bg-majorelle p-5 text-white shadow-[0_24px_40px_-18px_oklch(0.52_0.21_274/0.7)]"
      >
        <svg className="absolute -right-10 -top-10 size-48 opacity-[0.13]" viewBox="0 0 100 100" aria-hidden>
          {Array.from({ length: 8 }).map((_, i) => (
            <path key={i} d={`M50 50 L${50 + 48 * Math.cos((i * Math.PI) / 4)} ${50 + 48 * Math.sin((i * Math.PI) / 4)}`} stroke="white" strokeWidth="1" />
          ))}
          <rect x="22" y="22" width="56" height="56" fill="none" stroke="white" />
          <rect x="22" y="22" width="56" height="56" fill="none" stroke="white" transform="rotate(45 50 50)" />
        </svg>
        <p className="text-[12px] text-white/70">Fatima Zahra B. · CNIE ••• 4471</p>
        <p className="mt-5 font-serif text-[56px] leading-none">668</p>
        <p className="text-[12px] text-white/70">Personal score · up 41 this quarter</p>
        <div className="mt-5 grid grid-cols-3 gap-2 text-[11px]">
          {[
            ["14 mo", "history"],
            ["96%", "on time"],
            ["3,610", "DH repaid"],
          ].map(([a, b]) => (
            <div key={b} className="rounded-2xl bg-white/12 px-2.5 py-2">
              <p className="tnum text-[15px] font-semibold">{a}</p>
              <p className="text-white/70">{b}</p>
            </div>
          ))}
        </div>
      </motion.div>
      <div className="mt-4 rounded-[22px] bg-paper-2 p-4 shadow-[0_1px_0_var(--color-rule)]">
        <p className="text-[14px] font-semibold">First loan you now qualify for</p>
        <div className="mt-2 flex items-baseline justify-between">
          <p className="text-[12px] text-ink-soft">Micro-loan via partner MFI</p>
          <Money value={2000} digits={0} className="text-[18px] font-semibold" />
        </div>
      </div>
      <div className="mt-3 flex items-center gap-4 rounded-[22px] bg-paper-2 p-4 shadow-[0_1px_0_var(--color-rule)]">
        <QR seed={9} size={74} className="shrink-0 text-ink" />
        <p className="text-[12px] text-ink-soft">
          Share your Pass with a lender for <span className="font-semibold text-ink">24 hours</span>. They see the score and the totals, never your shopping list.
        </p>
      </div>
      {s.fraud && (
        <p className="mt-3 text-center text-[11px] text-ink-soft">The blocked transfer from Tanger has no effect on your score.</p>
      )}
    </div>
  );
}

/* ----------------------------- Sheets ------------------------------ */

function ConfirmSheet() {
  const { s, dispatch, goTo } = useDafter();
  const o = s.customerOverlay;
  const open = o.kind === "confirm";
  const phase = o.kind === "confirm" ? o.phase : "ask";
  const [method, setMethod] = useState<"bio" | "pin" | "sms">("bio");
  const [pin, setPin] = useState("");
  const signedWith = { bio: "fingerprint", pin: "PIN", sms: "SMS reply" }[method];
  return (
    <Sheet open={open} onClose={() => dispatch({ type: "customerOverlay", overlay: { kind: "none" } })}>
      {phase === "done" ? (
        <div className="flex flex-col items-center py-4 text-center">
          <motion.span
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 22 }}
            className="grid size-20 place-items-center rounded-full bg-majorelle text-white"
          >
            <Check className="size-10" strokeWidth={2.5} />
          </motion.span>
          <p className="mt-4 font-serif text-[28px] leading-tight">Signed</p>
          <p className="mt-1 text-[13px] text-ink-soft">Signed by {signedWith}. You and Ahmed now hold the same copy.</p>
        </div>
      ) : (
        <>
          <p className="text-[13px] font-semibold text-ink-soft">{MERCHANT.name} added a line</p>
          <Money value={86.5} className="mt-1 font-serif text-[52px] leading-none" />
          <div className="mt-4 rounded-[22px] bg-paper-3 p-4 text-[13px]">
            <div className="flex justify-between py-1">
              <span className="text-ink-soft">Items</span>
              <span className="font-medium">Olive oil 1L · Sugar 2kg</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-ink-soft">Recorded</span>
              <span className="font-medium">By voice, just now</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-ink-soft">New tab total</span>
              <span className="tnum font-semibold">{dh((s.customers.find((c) => c.id === FATIMA)?.balance ?? 0) + (phase === "ask" || phase === "scanning" ? 86.5 : 0))}</span>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-3 rounded-2xl bg-paper-3 p-1 text-[12px] font-semibold" role="tablist" aria-label="How to sign">
            {(
              [
                { id: "bio", label: "Fingerprint", icon: Fingerprint },
                { id: "pin", label: "PIN", icon: KeyRound },
                { id: "sms", label: "Basic phone", icon: MessageSquareText },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                role="tab"
                aria-selected={method === m.id}
                onClick={() => {
                  setMethod(m.id);
                  setPin("");
                }}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-xl py-2 transition-colors duration-200",
                  method === m.id ? "bg-paper-2 text-ink shadow-[0_1px_3px_oklch(0.2_0.03_272/0.12)]" : "text-ink-soft",
                )}
              >
                <m.icon className="size-3.5" />
                {m.label}
              </button>
            ))}
          </div>

          {method === "bio" && (
            <div className="mt-3 grid grid-cols-[1fr_2fr] gap-2.5">
              <button className="rounded-[18px] bg-paper-3 py-4 text-[14px] font-semibold text-ink-soft">Not mine</button>
              <Cue on={s.step === 1 && phase === "ask"} className="block rounded-[18px]">
                <button
                  onClick={() => goTo(2)}
                  className="flex w-full items-center justify-center gap-2 rounded-[18px] bg-majorelle py-4 text-[14px] font-semibold text-white"
                >
                  {phase === "scanning" ? (
                    <>
                      <motion.span animate={{ opacity: [1, 0.3, 1] }} transition={{ repeat: Infinity, duration: 0.9 }}>
                        <Fingerprint className="size-5" />
                      </motion.span>
                      Verifying…
                    </>
                  ) : (
                    <>
                      <Fingerprint className="size-5" /> Sign with fingerprint
                    </>
                  )}
                </button>
              </Cue>
            </div>
          )}

          {method === "pin" && (
            <div className="mt-3">
              <div className="flex justify-center gap-3" aria-label={`${pin.length} of 4 digits entered`}>
                {[0, 1, 2, 3].map((i) => (
                  <motion.span
                    key={i}
                    animate={{ scale: pin.length > i ? 1 : 0.8 }}
                    className={cn("size-3 rounded-full", pin.length > i ? "bg-majorelle" : "bg-paper-3 ring-1 ring-rule")}
                  />
                ))}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((k, i) =>
                  k === "" ? (
                    <span key={i} />
                  ) : (
                    <button
                      key={i}
                      aria-label={k === "⌫" ? "Delete" : k}
                      disabled={phase !== "ask"}
                      onClick={() => {
                        if (k === "⌫") return setPin((p) => p.slice(0, -1));
                        const nextPin = (pin + k).slice(0, 4);
                        setPin(nextPin);
                        if (nextPin.length === 4) goTo(2);
                      }}
                      className="tnum grid h-10 place-items-center rounded-xl bg-paper-3 text-[17px] font-semibold transition-colors duration-150 active:bg-rule"
                    >
                      {k === "⌫" ? <Delete className="size-4" /> : k}
                    </button>
                  ),
                )}
              </div>
              <p className="mt-2 text-center text-[11px] text-ink-soft">{phase === "scanning" ? "Checking PIN…" : "For phones without a fingerprint reader"}</p>
            </div>
          )}

          {method === "sms" && (
            <div className="mt-3">
              <div className="rounded-[14px] border-[3px] border-ink/80 bg-[oklch(0.86_0.05_130)] p-3 font-mono text-[11.5px] leading-snug text-[oklch(0.25_0.04_130)]">
                <p className="flex justify-between text-[10px] opacity-70">
                  <span>SMS · DAFTER</span>
                  <span>09:14</span>
                </p>
                <p className="mt-1.5">
                  Si Ahmed added 86.50 DH (zit, sukkar). New total 398.50 DH.
                  <br />
                  Reply 1 = OK · 2 = Not mine
                </p>
                {phase !== "ask" && <p className="mt-1.5 font-semibold">&gt; 1 · Sent</p>}
              </div>
              <div className="mt-2.5 grid grid-cols-[1fr_2fr] gap-2.5">
                <button className="rounded-[18px] bg-paper-3 py-3.5 text-[13px] font-semibold text-ink-soft">Reply 2</button>
                <Cue on={s.step === 1 && phase === "ask"} className="block rounded-[18px]">
                  <button
                    onClick={() => goTo(2)}
                    className="flex w-full items-center justify-center gap-2 rounded-[18px] bg-majorelle py-3.5 text-[13px] font-semibold text-white"
                  >
                    <MessageSquareText className="size-4" /> {phase === "scanning" ? "Sending…" : "Reply 1 to confirm"}
                  </button>
                </Cue>
              </div>
              <p className="mt-2 text-center text-[11px] text-ink-soft">Works on any phone, no internet. Also by USSD: *555#</p>
            </div>
          )}

          <p className="mt-3 text-center text-[11px] text-ink-soft">
            {method === "bio"
              ? "Your fingerprint never leaves your phone. Dafter only receives yes or no."
              : "If you do nothing, the line is not added. Your tab, your consent."}
          </p>
        </>
      )}
    </Sheet>
  );
}

function PaySheet() {
  const { s, dispatch, schedule, now } = useDafter();
  const tab = s.customers.find((c) => c.id === FATIMA)?.balance ?? 0;
  const o = s.customerOverlay;
  const open = o.kind === "pay";
  const phase = o.kind === "pay" ? o.phase : "choose";
  const [amount, setAmount] = useState(200);
  const [method, setMethod] = useState<"card" | "wallet">("card");

  const steps = ["Card tokenised on device", "Authorised through the HPS switch", "Tab updated for both sides", "Settled to Ahmed's wallet"];

  return (
    <Sheet open={open} onClose={() => dispatch({ type: "customerOverlay", overlay: { kind: "none" } })}>
      {phase === "choose" && (
        <>
          <p className="text-[13px] font-semibold text-ink-soft">Pay {MERCHANT.name}</p>
          <Money value={amount} className="mt-1 font-serif text-[52px] leading-none" />
          <div className="mt-3 flex gap-2">
            {[100, 200, tab].filter((a, i, arr) => a > 0 && arr.indexOf(a) === i).map((a, i) => (
              <button
                key={a}
                onClick={() => setAmount(a)}
                className={cn(
                  "tnum rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors duration-200",
                  amount === a ? "bg-ink text-paper" : "bg-paper-3 text-ink-soft",
                )}
              >
                {i === 2 || a === tab ? "Whole tab" : `${a} DH`}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-2">
            {(
              [
                { id: "card", icon: CreditCard, t: "Bank card •• 4821", d: "Any Moroccan bank · via HPS switch" },
                { id: "wallet", icon: Wallet, t: "Dafter wallet", d: "Balance 54.00 DH" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => setMethod(m.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-[18px] border p-3.5 text-left transition-colors duration-200",
                  method === m.id ? "border-majorelle bg-majorelle-soft/60" : "border-rule bg-paper-2",
                )}
              >
                <m.icon className="size-5 text-majorelle" />
                <span className="flex-1">
                  <span className="block text-[14px] font-semibold">{m.t}</span>
                  <span className="block text-[12px] text-ink-soft">{m.d}</span>
                </span>
                <span className={cn("size-4 rounded-full border-2", method === m.id ? "border-[5px] border-majorelle" : "border-rule")} />
              </button>
            ))}
          </div>
          <Cue on={s.step === 3} className="mt-4 block rounded-[20px]">
            <button
              onClick={() => {
                dispatch({ type: "customerOverlay", overlay: { kind: "pay", phase: "processing" } });
                schedule(1600, () => dispatch({ type: "pay", at: now(), amount: Math.min(amount, tab) }));
                schedule(4200, () => dispatch({ type: "customerOverlay", overlay: { kind: "none" } }));
              }}
              className="flex w-full items-center justify-center gap-2 rounded-[20px] bg-majorelle py-4 text-[15px] font-semibold text-white"
            >
              <Fingerprint className="size-5" /> Pay {dh(amount)}
            </button>
          </Cue>
        </>
      )}
      {phase !== "choose" && (
        <div className="py-2">
          <div className="flex items-center gap-4">
            {phase === "done" ? (
              <motion.span
                initial={{ scale: 0.5 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 22 }}
                className="grid size-14 place-items-center rounded-full bg-mint text-white"
              >
                <Check className="size-7" strokeWidth={2.5} />
              </motion.span>
            ) : (
              <span className="relative grid size-14 place-items-center">
                <QR seed={42} size={56} className="text-ink opacity-30" />
                <motion.span
                  className="absolute inset-x-0 h-0.5 bg-majorelle"
                  animate={{ top: ["0%", "100%", "0%"] }}
                  transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
                />
              </span>
            )}
            <div>
              <p className="font-serif text-[28px] leading-none">{phase === "done" ? `Paid ${dh(amount)}` : "Paying…"}</p>
              <p className="mt-1 text-[12px] text-ink-soft">{phase === "done" ? "Ahmed was paid instantly" : "Hanout Si Ahmed · QR"}</p>
            </div>
          </div>
          <ol className="mt-5 space-y-2.5">
            {steps.map((t, i) => {
              const done = phase === "done" || i === 0;
              return (
                <motion.li
                  key={t}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.18, duration: 0.35, ease }}
                  className="flex items-center gap-3 text-[13px]"
                >
                  <span className={cn("grid size-5 place-items-center rounded-full", done ? "bg-mint text-white" : "bg-paper-3")}>
                    {done && <Check className="size-3" strokeWidth={3} />}
                  </span>
                  <span className={done ? "text-ink" : "text-ink-soft"}>{t}</span>
                </motion.li>
              );
            })}
          </ol>
        </div>
      )}
    </Sheet>
  );
}

function FraudSheet() {
  const { s, dispatch } = useDafter();
  const open = s.customerOverlay.kind === "fraud" && !!s.fraud;
  return (
    <Sheet open={open} tone="stamp" onClose={() => dispatch({ type: "customerOverlay", overlay: { kind: "none" } })}>
      <div className="flex items-center gap-3">
        <motion.span
          initial={{ rotate: -12, scale: 0.6 }}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 380, damping: 16 }}
          className="grid size-12 place-items-center rounded-2xl bg-stamp text-white"
        >
          <ShieldAlert className="size-6" />
        </motion.span>
        <div>
          <p className="text-[13px] font-semibold text-stamp-deep">We stopped a transfer</p>
          <p className="text-[12px] text-ink-soft">Your money did not move</p>
        </div>
      </div>
      <Money value={2400} className="mt-4 font-serif text-[48px] leading-none text-ink line-through decoration-stamp decoration-2" />
      <div className="mt-4 rounded-[22px] bg-stamp-soft p-4 text-[13px]">
        <div className="flex justify-between py-1">
          <span className="text-ink-soft">Where</span>
          <span className="font-medium">Tanger · new Android phone</span>
        </div>
        <div className="flex justify-between py-1">
          <span className="text-ink-soft">Why</span>
          <span className="font-medium">Your SIM was re-issued 3h ago</span>
        </div>
        <div className="flex justify-between py-1">
          <span className="text-ink-soft">Now</span>
          <span className="font-medium">Outgoing transfers locked</span>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          onClick={() => dispatch({ type: "customerOverlay", overlay: { kind: "none" } })}
          className="rounded-[18px] bg-ink py-4 text-[13px] font-semibold text-paper"
        >
          It wasn&apos;t me
        </button>
        <button className="flex items-center justify-center gap-2 rounded-[18px] bg-paper-3 py-4 text-[13px] font-semibold text-ink">
          <PhoneCall className="size-4" /> Call me
        </button>
      </div>
      <p className="mt-3 text-center text-[11px] text-ink-soft">Shop tabs and QR payments in your own neighbourhood still work.</p>
    </Sheet>
  );
}
