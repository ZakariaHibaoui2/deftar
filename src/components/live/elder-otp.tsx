"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { CircleCheck, LoaderCircle, MessageSquareText, RotateCcw, ShieldCheck, X } from "lucide-react";
import { digitsOnly } from "@/lib/digits";
import { useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { api } from "./auth-client";
import { PrimaryButton, useNow } from "./kit";
import { DotMatrix, fx } from "./fx2";

/** Four LED cells for a 4-digit code (Close Elder accounts). Paste-friendly, numeric keyboard. */
export function OtpInput4({ value, onChange, disabled, label }: { value: string; onChange: (v: string) => void; disabled?: boolean; label?: string }) {
  const tr = useT();
  const { lang } = useLang();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div dir="ltr" role="group" lang={lang} className="relative mx-auto mt-5 grid w-full max-w-[300px] grid-cols-4 gap-2.5" aria-label={label ?? tr("4-digit code")}>
      {Array.from({ length: 4 }).map((_, i) => (
        <span key={i} className={cn("grid h-16 place-items-center rounded-2xl border bg-white/[0.04] transition-[border-color,box-shadow] duration-200", value.length === i && !disabled ? "border-majorelle-bright shadow-[0_0_0_4px_rgb(91_75_255/0.3)]" : value[i] ? "border-mint/50" : "border-white/10")}>
          {value[i] ? (
            <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", duration: 0.35, bounce: 0.4 }}>
              <DotMatrix text={value[i]} dot={3} gap={1} color="#5cf0c8" ariaLabel={value[i]} className="text-[26px] font-semibold" />
            </motion.span>
          ) : value.length === i && !disabled ? <span className="h-6 w-0.5 animate-pulse rounded-full bg-majorelle-bright" /> : null}
        </span>
      ))}
      <input ref={ref} value={value} disabled={disabled} onChange={(e) => onChange(digitsOnly(e.target.value).slice(0, 4))} inputMode="numeric" autoComplete="one-time-code" maxLength={4} className="absolute inset-0 opacity-0" aria-label={label ?? tr("4-digit code")} />
    </div>
  );
}

/** Development machines only (DAFTER_ALLOW_SCREEN_CODES=1): the SMS that couldn't really be sent. */
export function SmsPreview({ p }: { p: { to: string; message: string } }) {
  const tr = useT();
  return (
    <div className="mt-4 rounded-2xl rounded-ss-md border border-mint/25 bg-mint-soft p-3.5">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-mint-deep"><MessageSquareText className="size-3.5" />{tr("SMS to {v0} · simulated", { v0: p.to })}</p>
      <p dir="auto" className="mt-1.5 text-[14px] leading-snug">{p.message}</p>
    </div>
  );
}

export type CounterStatus = {
  entryId: string;
  status: "pending_elder_otp" | "signed" | "expired" | "rejected" | "missing";
  sentTo?: string; expiresAt?: number; resendAt?: number; attemptsLeft?: number; canResend?: boolean;
  amount?: number; elderName?: string; preview?: { to: string; message: string }; error?: string;
};

/**
 * Shop side of a purchase on a Close Elder karné: the elder received a 4-digit code by SMS and reads it aloud;
 * the shop types it here. Right code → the purchase is sealed on the karné and the caregiver is told.
 * The code lives 5 minutes, 3 tries; "Resend SMS" after 60 s; "Cancel" drops the purchase.
 */
export function ElderOtpPanel({ entryId, elderName, total, preview, onDone }: { entryId: string; elderName: string; total: string; preview?: { to: string; message: string }; onDone: (confirmed: boolean) => void }) {
  const tr = useT();
  const now = useNow(1000);
  const [st, setSt] = useState<CounterStatus | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const call = (op: "status" | "verify" | "resend" | "cancel", extra: Record<string, unknown> = {}) => api<CounterStatus>("/api/elder/otp", { op, entryId, ...extra });

  useEffect(() => {
    let alive = true;
    call("status").then((r) => { if (alive) { if (r.ok) setSt(r); else setErr(r.error ?? "Something went wrong"); } });
    return () => { alive = false; };
  }, [entryId]); // eslint-disable-line react-hooks/exhaustive-deps

  const left = st?.expiresAt ? Math.max(0, Math.ceil((st.expiresAt - now) / 1000)) : 0;
  const pending = st?.status === "pending_elder_otp";
  // the 5 minutes ran out: the server closes the purchase, the screen shows it
  useEffect(() => {
    if (pending && st?.expiresAt && left === 0) call("status").then((r) => r.ok && setSt(r));
  }, [pending, left === 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const verify = async (c: string) => {
    setBusy(true); setErr("");
    const r = await call("verify", { code: c });
    setBusy(false); setCode("");
    if (r.ok) {
      setSt({ ...r, status: "signed" });
      fx.burst("success"); fx.react("happy", tr("Confirmed by {v0}", { v0: elderName }));
      window.setTimeout(() => onDone(true), 1200);
      return;
    }
    fx.react("sad");
    setErr(r.error ?? "Wrong code");
    if (r.status) setSt((v) => ({ ...(v ?? r), ...r }));
  };

  const resend = async () => {
    setBusy(true); setErr("");
    const r = await call("resend");
    setBusy(false);
    if (r.status) setSt(r);
    if (r.error) setErr(r.error);
  };
  const cancel = async () => {
    setBusy(true);
    await call("cancel");
    setBusy(false);
    onDone(false);
  };

  if (!st) return <div className="grid place-items-center py-16">{err ? <p role="alert" className="text-[14px] text-stamp-deep">{tr(err)}</p> : <LoaderCircle className="size-6 animate-spin text-ink-soft" />}</div>;

  if (st.status === "signed") return (
    <div className="py-6 text-center">
      <span className="mx-auto grid size-20 place-items-center rounded-[28px] bg-[#5cf0c8]/15 text-[#5cf0c8]"><CircleCheck className="size-11" /></span>
      <h2 className="mt-4 text-[24px] font-semibold tracking-[-0.04em]">{tr("Confirmed by {v0}", { v0: elderName })}</h2>
      <p className="mt-1 text-[14px] text-ink-soft">{tr("{v0} is on the karné. The caregiver got the receipt.", { v0: total })}</p>
    </div>
  );

  if (!pending) return (
    <div className="py-6 text-center">
      <span className="mx-auto grid size-20 place-items-center rounded-[28px] bg-stamp-soft text-stamp-deep"><X className="size-11" /></span>
      <h2 className="mt-4 text-[22px] font-semibold tracking-[-0.04em]">{tr(st.status === "expired" ? "The code expired" : "Purchase not added")}</h2>
      <p className="mt-1 text-[14px] text-ink-soft">{tr("Nothing was added to the karné. Ring up the items again to send a new code.")}</p>
      {err && <p role="alert" className="mt-3 text-[13px] text-stamp-deep">{tr(err)}</p>}
      <PrimaryButton className="mt-5" onClick={() => onDone(false)}>{tr("Close")}</PrimaryButton>
    </div>
  );

  const resendIn = st.resendAt ? Math.max(0, Math.ceil((st.resendAt - now) / 1000)) : 0;
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <div className="text-center">
      <span className="hero-saffron mx-auto grid size-16 place-items-center rounded-2xl text-[#2a1200] shadow-[inset_0_1px_0_rgb(255_255_255/0.4)]"><ShieldCheck className="size-8" /></span>
      <h2 className="mt-4 text-[24px] font-semibold leading-tight tracking-[-0.04em]">{tr("Ask {v0} for the code", { v0: elderName })}</h2>
      <p className="mx-auto mt-1 max-w-sm text-[14px] text-ink-soft">
        {tr("A 4-digit code for {v0} was sent by SMS to", { v0: total })} <b dir="ltr" className="text-ink">{st.sentTo}</b>. {tr("Type the code they read out to you.")}
      </p>
      <p className="mt-3 flex items-center justify-center gap-2 text-[12px] font-medium text-ink-soft">
        {tr("Code expires in")}
        <DotMatrix text={clock} dot={2} gap={1} color={left < 60 ? "#ff9a90" : "#5cf0c8"} ariaLabel={clock} className="text-[15px] font-semibold" />
      </p>
      {(st.preview ?? preview) && <SmsPreview p={(st.preview ?? preview)!} />}
      <OtpInput4 value={code} onChange={(v) => { setCode(v); setErr(""); if (v.length === 4 && !busy) verify(v); }} disabled={busy} label={tr("Elder's 4-digit code")} />
      {err && <p role="alert" className="mt-3 rounded-xl bg-stamp-soft px-3 py-2 text-[13px] font-medium text-stamp-deep">{tr(err)}</p>}
      {!err && st.attemptsLeft !== undefined && st.attemptsLeft < 3 && <p className="mt-3 text-[13px] text-ink-soft">{tr("{v0} tries left", { v0: st.attemptsLeft })}</p>}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" onClick={cancel} disabled={busy} className="press flex items-center justify-center gap-2 rounded-2xl bg-white/[0.06] py-3 text-[14px] font-semibold text-ink-soft hover:text-ink disabled:opacity-40"><X className="size-4" />{tr("Cancel")}</button>
        <button type="button" onClick={resend} disabled={busy || resendIn > 0 || !st.canResend} className="press flex items-center justify-center gap-2 rounded-2xl bg-majorelle/20 py-3 text-[14px] font-semibold text-majorelle-bright disabled:opacity-40">
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <RotateCcw className="size-4" />}{resendIn > 0 ? tr("Resend SMS in {v0} s", { v0: resendIn }) : tr("Resend SMS")}
        </button>
      </div>
    </div>
  );
}
