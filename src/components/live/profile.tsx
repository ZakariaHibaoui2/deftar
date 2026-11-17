"use client";

import { useT, LangSwitch } from "@/lib/i18n";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, BadgeCheck, CircleCheck, CreditCard, LoaderCircle, Lock, LogOut, Mail, ShieldCheck, Smartphone, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { inputCls, PrimaryButton, Sheet, useToast } from "./kit";
import { OtpInput, PreviewBubble } from "./login";
import { api, logout, type Card, type Me, type Preview, type PublicUser } from "./auth-client";
import { BankCard, BrandLogo, CardStack, detectBrand, expiryError, formatCardNumber, formatExpiry, luhnValid, onlyDigits } from "./cards";
import { fx } from "./fx2";

/** A saved card, drawn as a small physical card (optional remove button). */
export function MiniCard({ c, onRemove }: { c: Card; onRemove?: () => void }) {
  const tr = useT();
  return (
    <div className="relative">
      <BankCard card={c} compact />
      {onRemove && (
        <button onClick={onRemove} aria-label={tr("Remove card ending {v0}", { v0: c.last4 })}
          className="absolute end-2 top-[38%] grid size-8 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-stamp">
          <Trash2 className="size-3.5" />
        </button>
      )}
    </div>
  );
}

type Flow = null | { kind: "link"; channel: "phone" | "email" } | { kind: "card" };

export function ProfileSheet({ open, onClose, me, refresh }: { open: boolean; onClose: () => void; me: Me | null; refresh: () => Promise<Me> }) {
  const tr = useT();
  const toast = useToast();
  const [flow, setFlow] = useState<Flow>(null);
  const [newCardId, setNewCardId] = useState<string | undefined>();
  const u = me?.user ?? null;
  useEffect(() => { if (!open) { setFlow(null); setNewCardId(undefined); } }, [open]);

  const removeCard = async (c: Card) => {
    const r = await api("/api/cards/remove", { cardId: c.id });
    if (r.ok) { await refresh(); toast(tr("Card removed"), "info"); } else toast(tr(r.error ?? "Couldn't remove"), "err");
  };

  return (
    <Sheet open={open} onClose={onClose} title={tr(flow ? (flow.kind === "card" ? "Add a bank card" : flow.channel === "phone" ? "Add your phone" : "Add your email") : "Profile & security")}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={flow ? JSON.stringify(flow) : "main"} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.25 }}>
          {flow?.kind === "link" && <LinkFlow channel={flow.channel} done={async () => { await refresh(); setFlow(null); toast(tr(flow.channel === "phone" ? "Phone verified" : "Email verified"), "ok"); }} />}
          {flow?.kind === "card" && (
            <CardFlow user={u} cancel={() => setFlow(null)}
              done={async (card) => { setNewCardId(card?.id); await refresh(); setFlow(null); toast(tr("Card added and verified by your bank"), "ok"); }} />
          )}
          {!flow && (
            <div className="space-y-6">
              {!u ? (
                <div className="space-y-3">
                  <p className="rounded-2xl bg-paper-3 p-4 text-[14px] text-ink-soft">{tr("You're using a demo account. Sign in with your phone or email to add cards, get receipts by email and secure your account.")}</p>
                  <PrimaryButton onClick={() => window.location.assign("/login?role=customer")}>{tr("Sign in or create an account")}</PrimaryButton>
                </div>
              ) : (
                <>
                  <div>
                    <p className="text-[22px] font-semibold tracking-[-0.03em]">{tr(u.name)}</p>
                    <p className="flex items-center gap-1.5 text-[13px] text-mint-deep"><ShieldCheck className="size-4" />  {tr("Account protected by PIN")}{u.phoneVerified || u.emailVerified ? tr(" + verified contact") : ""}</p>
                  </div>

                  <section aria-labelledby="my-cards">
                    <div className="mb-3 flex items-baseline justify-between">
                      <h3 id="my-cards" className="text-[17px] font-semibold tracking-[-0.02em]">{tr("My cards")}</h3>
                      <span className="text-[12px] text-ink-soft">{tr("{v0} saved", { v0: u.cards.length })}</span>
                    </div>
                    <div className="mx-auto max-w-[400px]">
                      <CardStack cards={u.cards} highlightId={newCardId} onAdd={() => setFlow({ kind: "card" })} onRemove={removeCard} />
                    </div>
                    {!u.phoneVerified && <p className="mt-2 text-[12px] text-ink-soft">{tr("Your bank sends a verification code to your phone, so add your phone first.")}</p>}
                  </section>

                  <div>
                    <ul className="overflow-hidden rounded-2xl bg-paper-3/60">
                      {(["phone", "email"] as const).map((ch) => {
                        const val = ch === "phone" ? u.phone : u.email;
                        const ok = ch === "phone" ? u.phoneVerified : u.emailVerified;
                        const Icon = ch === "phone" ? Smartphone : Mail;
                        return (
                          <li key={ch} className="flex items-center gap-3 border-b border-rule px-4 py-3.5 last:border-0">
                            <Icon className="size-5 text-majorelle-bright" />
                            <span className="min-w-0 flex-1"><span className="block text-[12px] text-ink-soft">{ch === "phone" ? tr("Phone") : tr("Email")}</span><span dir={val ? "ltr" : undefined} className="block truncate text-start text-[15px] font-medium">{val || tr("Not added")}</span></span>
                            {ok ? <span className="flex items-center gap-1 rounded-full bg-mint-soft px-2.5 py-1 text-[12px] font-semibold text-mint-deep"><BadgeCheck className="size-3.5" />  {tr("Verified")}</span>
                              : <button onClick={() => setFlow({ kind: "link", channel: ch })} className="rounded-full bg-majorelle px-3.5 py-2 text-[12px] font-semibold text-white">{tr("Add")}</button>}
                          </li>
                        );
                      })}
                    </ul>
                    {!u.emailVerified && <p className="mt-2 text-[12px] text-ink-soft">{tr("Add a verified email to receive your receipts by email.")}</p>}
                  </div>
                </>
              )}
              <div className="flex items-center justify-between rounded-2xl bg-paper-3/60 p-3"><span className="text-[14px] font-medium">{tr("Language")}</span><LangSwitch /></div>
              <button onClick={() => logout("customer")} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-stamp/40 bg-stamp-soft py-4 text-[15px] font-semibold text-stamp-deep transition-colors hover:bg-stamp/20">
                <LogOut className="size-5" />  {tr("Log out")}</button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </Sheet>
  );
}

function LinkFlow({ channel, done }: { channel: "phone" | "email"; done: () => void }) {
  const tr = useT();
  const [target, setTarget] = useState("");
  const [sent, setSent] = useState<{ sentTo: string; preview?: Preview } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const start = async () => {
    setBusy(true); setErr("");
    const r = await api<{ sentTo: string; preview?: Preview }>("/api/auth/link/start", { channel, target });
    setBusy(false);
    if (r.ok) setSent({ sentTo: r.sentTo, preview: r.preview }); else setErr(r.error ?? "Couldn't send");
  };
  useEffect(() => {
    if (code.length !== 6) return;
    (async () => {
      setBusy(true);
      const r = await api("/api/auth/link/verify", { channel, target, code });
      setBusy(false);
      if (r.ok) done(); else { setErr(r.error ?? "Wrong code"); setCode(""); }
    })();
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  return sent ? (
    <div>
      <p className="text-[14px] text-ink-soft">{tr("Code sent to")} <b dir="ltr" className="text-ink">{sent.sentTo}</b></p>
      {sent.preview && <PreviewBubble p={sent.preview} />}
      <OtpInput value={code} onChange={setCode} disabled={busy} />
      {err && <p className="mt-3 text-center text-[13px] text-stamp-deep">{tr(err)}</p>}
    </div>
  ) : (
    <div>
      <input autoFocus className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)} dir="ltr" inputMode={channel === "phone" ? "tel" : "email"} placeholder={channel === "phone" ? "+212 6 12 34 56 78" : tr("you@example.com")} />
      {err && <p className="mt-2 text-[13px] text-stamp-deep">{tr(err)}</p>}
      <PrimaryButton className="mt-3" disabled={busy || target.trim().length < 5} onClick={start}>{busy && <LoaderCircle className="size-4 animate-spin" />}  {tr("Send verification code")}</PrimaryButton>
    </div>
  );
}

type Pending = { pendingId: string; preview?: Preview; last4: string; brand: Card["brand"]; exp: string; holder: string };

/** Add a card: live card preview → bank code → success, then the card flies into the stack. */
function CardFlow({ user, done, cancel }: { user: PublicUser | null; done: (card?: Card) => void; cancel: () => void }) {
  const tr = useT();
  // number + CVC live only in this component's memory and are cleared as soon as the bank step starts
  const [f, setF] = useState({ number: "", exp: "", cvc: "", holder: user?.name ?? "" });
  const [focus, setFocus] = useState<"number" | "exp" | "cvc" | "holder" | null>(null);
  const [touched, setTouched] = useState({ number: false, exp: false });
  const [pending, setPending] = useState<Pending | null>(null);
  const [success, setSuccess] = useState<Card | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const expRef = useRef<HTMLInputElement>(null), cvcRef = useRef<HTMLInputElement>(null), holderRef = useRef<HTMLInputElement>(null);

  const digits = onlyDigits(f.number);
  const brand = detectBrand(digits);
  const numOk = luhnValid(digits);
  const numFull = digits.length >= 16;
  const numErr = (numFull || (touched.number && digits.length > 0)) && !numOk;
  const expErr = f.exp.length === 5 || (touched.exp && f.exp) ? expiryError(f.exp) : null;
  const ok = numOk && f.exp.length === 5 && !expiryError(f.exp) && /^\d{3,4}$/.test(f.cvc) && f.holder.trim().length >= 2;

  const start = async () => {
    if (!ok || busy) return;
    setBusy(true); setErr("");
    const r = await api<{ pendingId: string; preview?: Preview; last4: string; brand?: Card["brand"] }>("/api/cards/start", { number: digits, exp: f.exp, cvc: f.cvc, holder: f.holder.trim() });
    setBusy(false);
    if (r.ok) {
      setPending({ pendingId: r.pendingId, preview: r.preview, last4: r.last4, brand: r.brand ?? brand, exp: f.exp, holder: f.holder.trim() });
      setF((x) => ({ ...x, number: "", cvc: "" })); // forget the full number and CVC
    } else { setErr(r.error ?? "Card refused"); fx.react("sad"); }
  };

  useEffect(() => {
    if (code.length !== 6 || !pending) return;
    (async () => {
      setBusy(true); setErr("");
      const r = await api<{ card: Card }>("/api/cards/confirm", { pendingId: pending.pendingId, code });
      setBusy(false);
      if (r.ok) {
        const card = r.card ?? { id: pending.pendingId, brand: pending.brand, last4: pending.last4, exp: pending.exp, holder: pending.holder };
        setSuccess(card);
        fx.react("happy", tr("Card added!"));
        setTimeout(() => done(r.card), 1500);
      } else { setErr(r.error ?? "Wrong code"); setCode(""); }
    })();
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  /* -------- success -------- */
  if (success) return (
    <div className="flex flex-col items-center pb-4 pt-2 text-center">
      <motion.div className="w-full max-w-[320px]" initial={{ scale: 0.9, rotateY: -20 }} animate={{ scale: 1, rotateY: 0 }} transition={{ type: "spring", stiffness: 180, damping: 16 }}>
        <BankCard card={success} selected />
      </motion.div>
      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 16, delay: 0.15 }}
        className="mt-6 grid size-14 place-items-center rounded-full bg-mint text-[#06231a] shadow-[0_10px_30px_-8px_rgba(20,204,158,.7)]">
        <CircleCheck className="size-8" strokeWidth={2.4} />
      </motion.span>
      <p className="mt-3 text-[18px] font-semibold tracking-[-0.02em]">{tr("Card verified by your bank")}</p>
      <p className="mt-1 text-[13px] text-ink-soft">{tr("Adding it to your wallet…")}</p>
    </div>
  );

  /* -------- bank code -------- */
  if (pending) return (
    <div>
      <div className="relative mx-auto w-full max-w-[280px]">
        <BankCard card={{ id: "pending", brand: pending.brand, last4: pending.last4, exp: pending.exp, holder: pending.holder }} />
        <motion.div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[13px]">
          <motion.div className="absolute inset-x-0 h-1/3 bg-[linear-gradient(180deg,transparent,rgba(20,204,158,.28),transparent)]" animate={{ top: ["-35%", "105%"] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }} />
        </motion.div>
      </div>
      <div className="mt-4 flex items-center gap-3 rounded-2xl bg-paper-3 p-3">
        <ShieldCheck className="size-6 shrink-0 text-mint-deep" />
        <p className="text-[13px]"><b>{tr("Your bank wants to confirm it's you.")}</b>  {tr("Enter the code sent to your phone to add card ••")}<span dir="ltr" className="font-mono tnum">{pending.last4}</span>.</p>
      </div>
      {pending.preview && <PreviewBubble p={pending.preview} />}
      <OtpInput value={code} onChange={setCode} disabled={busy} />
      {busy && <p className="mt-3 flex items-center justify-center gap-2 text-[13px] text-ink-soft"><LoaderCircle className="size-4 animate-spin" />{tr("Checking with your bank…")}</p>}
      {err && <p className="mt-3 text-center text-[13px] text-stamp-deep" role="alert">{tr(err)}</p>}
      <button type="button" onClick={() => { setPending(null); setCode(""); setErr(""); }} className="mx-auto mt-4 flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] font-semibold text-ink-soft hover:text-ink">
        <ArrowLeft className="size-4 rtl:rotate-180" />{tr("Use another card")}
      </button>
    </div>
  );

  /* -------- card details -------- */
  const label = "mb-1.5 block text-[12.5px] font-medium text-ink-soft";
  return (
    <form onSubmit={(e) => { e.preventDefault(); start(); }} noValidate>
      <div className="mx-auto w-full max-w-[330px] pt-1">
        <BankCard draft={{ number: digits, holder: f.holder, exp: f.exp, cvcFocus: focus === "cvc", cvcLength: f.cvc.length }} />
      </div>
      <div className="mt-5 space-y-3">
        <label className="block">
          <span className={label}>{tr("Card number")}</span>
          <span className="relative block">
            <input className={cn(inputCls, "pe-16 font-mono tnum tracking-[0.06em]", numErr && "border-stamp focus:border-stamp focus:ring-stamp/20", numOk && "border-mint/60")}
              dir="ltr" inputMode="numeric" autoComplete="cc-number" placeholder="0000 0000 0000 0000" value={f.number} autoFocus
              aria-invalid={numErr || undefined}
              onFocus={() => setFocus("number")} onBlur={() => { setFocus(null); setTouched((x) => ({ ...x, number: true })); }}
              onChange={(e) => {
                const v = formatCardNumber(e.target.value);
                setF({ ...f, number: v });
                const d = onlyDigits(v);
                if (d.length >= 16 && luhnValid(d)) expRef.current?.focus();
              }} />
            <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center gap-1.5" dir="ltr">
              <AnimatePresence mode="popLayout" initial={false}>
                {digits.length > 0 && (
                  <motion.span key={brand} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }}
                    className={cn("grid h-6 w-10 place-items-center rounded-md", brand === "visa" ? "bg-[#13308a]" : brand === "mastercard" ? "bg-[#1a1b1f]" : brand === "cmi" ? "bg-[#0b5a42]" : "bg-[#3a2c9e]")}>
                    <BrandLogo brand={brand} className={brand === "mastercard" ? "h-4 w-auto" : "h-3 w-auto"} />
                  </motion.span>
                )}
              </AnimatePresence>
              {numOk && <CircleCheck className="size-4 text-mint" />}
            </span>
          </span>
          {numErr && <span className="mt-1 block text-[12px] text-stamp-deep" role="alert">{tr("This card number isn't valid. Check the digits.")}</span>}
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className={label}>{tr("Expiry")}</span>
            <input ref={expRef} className={cn(inputCls, "font-mono tnum", expErr && "border-stamp focus:border-stamp focus:ring-stamp/20")} dir="ltr" inputMode="numeric" autoComplete="cc-exp" placeholder={tr("MM/YY")} value={f.exp}
              aria-invalid={!!expErr || undefined}
              onFocus={() => setFocus("exp")} onBlur={() => { setFocus(null); setTouched((x) => ({ ...x, exp: true })); }}
              onChange={(e) => {
                let v = formatExpiry(e.target.value);
                if (v.length === 1 && +v > 1 && e.target.value.length > f.exp.length) v = `0${v}`; // "4" -> "04"
                setF({ ...f, exp: v });
                if (v.length === 5 && !expiryError(v)) cvcRef.current?.focus();
              }} />
          </label>
          <label className="block">
            <span className={cn(label, "flex items-center gap-1")}>{tr("Security code (CVC)")}<Lock className="size-3" /></span>
            <input ref={cvcRef} className={cn(inputCls, "font-mono tnum tracking-[0.2em]")} dir="ltr" type="password" inputMode="numeric" autoComplete="cc-csc" placeholder="•••" value={f.cvc}
              onFocus={() => setFocus("cvc")} onBlur={() => setFocus(null)}
              onChange={(e) => {
                const v = onlyDigits(e.target.value).slice(0, 4);
                setF({ ...f, cvc: v });
                if (v.length === 3 && f.cvc.length < 3 && f.holder.trim().length < 2) holderRef.current?.focus();
              }} />
          </label>
        </div>
        {expErr && <p className="-mt-1 text-[12px] text-stamp-deep" role="alert">{tr(expErr)}</p>}

        <label className="block">
          <span className={label}>{tr("Name on card")}</span>
          <input ref={holderRef} className={cn(inputCls, "uppercase placeholder:normal-case")} autoComplete="cc-name" autoCapitalize="characters" placeholder={tr("As printed on the card")} value={f.holder} maxLength={40}
            onFocus={() => setFocus("holder")} onBlur={() => setFocus(null)}
            onChange={(e) => setF({ ...f, holder: e.target.value })} />
        </label>

        {err && <p className="rounded-xl bg-stamp-soft px-3 py-2 text-[13px] text-stamp-deep" role="alert">{tr(err)}</p>}
        <PrimaryButton type="submit" disabled={!ok || busy}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <CreditCard className="size-4" />}  {tr("Verify with my bank")}</PrimaryButton>
        <p className="flex items-start justify-center gap-1.5 text-center text-[11px] leading-relaxed text-ink-soft"><Lock className="mt-0.5 size-3 shrink-0" />{tr("Card details are checked and never stored. Only the last 4 digits are kept. Test card: 4242 4242 4242 4242.")}</p>
        <button type="button" onClick={cancel} className="mx-auto flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] font-semibold text-ink-soft hover:text-ink">
          <ArrowLeft className="size-4 rtl:rotate-180" />{tr("Back to profile")}
        </button>
      </div>
    </form>
  );
}
