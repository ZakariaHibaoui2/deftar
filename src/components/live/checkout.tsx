"use client";
import { money } from "@/lib/money";
import { useEffect, useState } from "react";
import { Check, Clock, Copy, CreditCard, LoaderCircle, QrCode, ShieldCheck, Wallet, Send } from "lucide-react";
import { motion } from "motion/react";
import { LangSwitch, useT } from "@/lib/i18n";
import { type Checkout } from "@/lib/live/model";
import { useLive } from "@/lib/live/client";
import { api, useMe } from "./auth-client";
import { DotMoney, haptic, PrimaryButton, RealQR, useNow } from "./kit";
import { useBaseUrl } from "./use-base-url";
import { CardPickRow } from "./cards";
import { Mascot, fx } from "./fx2";

function useCheckout(id: string, initial?: Checkout) {
  const [checkout, setCheckout] = useState<Checkout | null>(initial ?? null);
  const [error, setError] = useState("");
  useEffect(() => {
    const ctl = new AbortController();
    const load = async () => {
      try {
        const r = await fetch(`/api/checkouts/${id}`, { cache: "no-store", signal: ctl.signal });
        const j = await r.json();
        if (!ctl.signal.aborted) { if (j.ok) { setCheckout(j.checkout); setError(""); } else setError(j.error); }
      } catch { if (!ctl.signal.aborted) setError("Can't reach the server"); }
    };
    load();
    const timer = window.setInterval(load, 1500);
    return () => { ctl.abort(); clearInterval(timer); };
  }, [id]);
  return { checkout, error };
}

export function BasketLines({ checkout }: { checkout: Pick<Checkout, "lines"> }) {
  const t = useT();
  return <ul className="divide-y divide-white/[0.07] rounded-2xl bg-white/[0.035] px-4">
    {checkout.lines.map((l, i) => <li key={i} className="flex items-center justify-between gap-4 py-3 text-[14px]">
      <span><b className="me-2 inline-grid size-7 place-items-center rounded-lg bg-white/[0.08] font-mono" dir="ltr">{l.qty}</b>{t(l.name)}</span>
      <span className="tnum shrink-0 font-semibold">{money(l.price * l.qty)}</span>
    </li>)}
  </ul>;
}

export function CheckoutQR({ initial, onNew }: { initial: Checkout; onNew: () => void }) {
  const t = useT();
  const { base } = useBaseUrl();
  const { checkout: fresh, error } = useCheckout(initial.id, initial);
  const checkout = fresh ?? initial;
  const now = useNow(1000);
  const expired = now > checkout.expiresAt;
  const paid = checkout.status === "paid";
  const [copied, setCopied] = useState(false);
  const url = base ? `${base}/pay/${checkout.id}` : "";
  useEffect(() => { if (paid) { fx.burst("coins"); fx.react("happy", "Payment received"); } }, [paid]);
  const seconds = Math.max(0, Math.ceil((checkout.expiresAt - now) / 1000));
  return <div className="space-y-4 pb-3 text-center">
    <div className="flex items-center justify-center gap-2 rounded-full bg-mint-soft px-3 py-2 text-[13px] font-medium text-mint-deep" role="status">
      {paid ? <Check className="size-4" /> : <Clock className="size-4" />}{t(paid ? "Payment received" : expired ? "QR expired" : "Waiting for the customer")}
    </div>
    <DotMoney value={checkout.amount} className="justify-center text-[48px]" color="#fff" />
    {initial.customerId && !paid && !expired && <p className="mx-auto flex max-w-xs items-center justify-center gap-1.5 text-[13px] text-mint"><Send className="size-3.5 rtl:-scale-x-100" />{t("Also sent to the customer's app: they can pay from anywhere.")}</p>}
    <div className="relative mx-auto w-fit">
      <div className="absolute -inset-3 rounded-[36px] bg-mint/15 blur-xl" aria-hidden />
      {paid ? <div className="relative grid size-[250px] place-items-center rounded-[28px] border border-mint/30 bg-mint-soft"><Mascot mood="happy" size={180} /></div>
        : expired ? <div className="relative grid size-[250px] place-items-center rounded-[28px] border border-white/10 bg-white/5 text-ink-soft"><Clock className="size-14" /></div>
        : <motion.div style={{ transformPerspective: 900, backfaceVisibility: "hidden" }} initial={{ rotateY: -110, scale: 0.9, opacity: 0 }} animate={{ rotateY: 0, scale: 1, opacity: 1 }} transition={{ type: "spring", duration: 0.9, bounce: 0.28 }} onAnimationStart={() => haptic("flip")} className="relative rounded-[28px] bg-white p-5 shadow-[0_22px_60px_-15px_#000]">{url ? <RealQR value={url} size={220} /> : <LoaderCircle className="m-20 size-8 animate-spin text-black" />}</motion.div>}
    </div>
    {paid && <p className="mx-auto max-w-xs text-[14px] text-ink-soft">{t("The receipt is saved. Your customer can leave with their shopping.")}</p>}
    {!paid && !expired && <p className="text-[12px] text-saffron" dir="ltr">{t("Expires in")} {seconds >= 3600 ? `${Math.floor(seconds / 3600)} h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")} min` : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`}</p>}
    <BasketLines checkout={checkout} />
    {error && <p role="alert" className="text-[13px] text-stamp-deep">{t(error)}</p>}
    {!paid && !expired && <div className="flex items-center justify-center gap-4 text-[13px]">
      <a className="rounded-full px-3 py-2 font-semibold text-majorelle-bright underline underline-offset-4" href={`/pay/${checkout.id}`}>{t("Open payment page")}</a>
      <button className="flex items-center gap-1 rounded-full px-3 py-2 text-ink-soft" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); } }}><Copy className="size-3.5" />{t(copied ? "Copied" : "Copy link")}</button>
    </div>}
    <PrimaryButton onClick={onNew}><QrCode className="size-4" />{t("New checkout")}</PrimaryButton>
  </div>;
}

export function CheckoutPayment({ id }: { id: string }) {
  const t = useT();
  const { checkout, error } = useCheckout(id);
  const { me } = useMe();
  const shopName = useLive().state?.merchant.name ?? "";
  const now = useNow(1000);
  const [method, setMethod] = useState<"qr" | "wallet">("qr");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [done, setDone] = useState(false);
  const pay = async () => {
    if (!me?.customerId) return;
    setBusy(true); setFailure("");
    const r = await api("/api/live/action", { action: { type: "payCheckout", checkoutId: id, customerId: me.customerId, method } });
    setBusy(false);
    if (r.ok) { setDone(true); fx.burst("coins"); } else setFailure(r.error ?? "Payment refused");
  };
  const paid = done || checkout?.status === "paid";
  const expired = !!checkout && now > checkout.expiresAt;
  return <div className="app-modern min-h-dvh px-4 py-5 text-ink sm:py-10">
    <header className="mx-auto flex max-w-lg items-center justify-between"><a className="font-serif text-2xl" href="/">Deftar</a><LangSwitch /></header>
    <main className="glass-strong mx-auto mt-6 max-w-lg rounded-[32px] p-5 sm:p-7">
      <div className="mb-4 flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-mint-soft text-mint-deep"><ShieldCheck className="size-6" /></span><div><h1 className="text-[22px] font-semibold">{t(paid ? "Payment received" : "Pay your shopping")}</h1><p className="text-[13px] text-ink-soft">{shopName}</p></div></div>
      {!checkout ? <p role="status">{error ? t(error) : t("Loading…")}</p> : <>
        {paid && <div className="flex justify-center"><Mascot mood="happy" size={130} /></div>}
        <DotMoney value={checkout.amount} className="mb-5 text-[48px]" color="#fff" />
        <BasketLines checkout={checkout} />
        <p className="mt-3 text-[13px] text-ink-soft">{t("This is today's shopping. Your existing credit tab stays the same.")}</p>
        {paid ? <a href="/c" className="mt-5 block rounded-2xl bg-mint py-4 text-center font-semibold text-[#07372c]">{t("Back to my account")}</a> : expired ? <p role="alert" className="mt-5 text-saffron">{t("This QR has expired. Ask the shop for a new one.")}</p> : !me?.customerId ?
          <a href={`/login?role=customer&next=${encodeURIComponent(`/pay/${id}`)}`} className="mt-5 block rounded-2xl bg-majorelle py-4 text-center font-semibold text-white">{t("Sign in to pay")}</a> : <>
            <fieldset className="mt-5 space-y-2"><legend className="mb-2 text-[14px] font-semibold">{t("How would you like to pay?")}</legend>
              <button onClick={() => setMethod("wallet")} aria-pressed={method === "wallet"} className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-start ${method === "wallet" ? "border-mint bg-mint-soft" : "border-white/10"}`}><Wallet className="size-5 text-mint" />{t("My Deftar wallet")}{method === "wallet" && <Check className="ms-auto size-4" />}</button>
              {me.user?.cards.length ? me.user.cards.map((card) => <CardPickRow key={card.id} card={card} selected={method === "qr"} onClick={() => setMethod("qr")} />) : <button onClick={() => setMethod("qr")} aria-pressed={method === "qr"} className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-start ${method === "qr" ? "border-mint bg-mint-soft" : "border-white/10"}`}><CreditCard className="size-5" />{t("Bank card · demo payment")}</button>}
            </fieldset>
            <p className="mt-3 text-[12px] text-ink-soft">{t("Bank processing is simulated for this demonstration.")}</p>
            <PrimaryButton className="mt-5" disabled={busy} onClick={pay}>{busy && <LoaderCircle className="size-4 animate-spin" />}{t(busy ? "Confirming payment…" : "Confirm payment")}</PrimaryButton>
          </>}
      </>}
      {(failure || error) && <p role="alert" className="mt-4 rounded-xl bg-stamp-soft p-3 text-[13px] text-stamp-deep">{t(failure || error)}</p>}
    </main>
  </div>;
}
