"use client";

import { useEffect, useState } from "react";
import { CircleCheck, Fingerprint, LoaderCircle, MessageCircle, MessageSquareText, ShieldCheck } from "lucide-react";
import { useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { checkPhone } from "@/lib/contact-check";
import { api } from "./auth-client";
import { FieldHint, PrimaryButton } from "./kit";
import { fx } from "./fx2";
import { OtpInput4, WhatsappPreview, type CodePreview } from "./elder-otp";

export type VerificationChannel = "IN_APP_PIN" | "SMS_OTP" | "WHATSAPP_VISUAL_PIN";
type View = { channel: VerificationChannel; whatsappPhone?: string; elder: boolean; elderPhone?: string; phone?: string; whatsappAvailable: boolean };

/**
 * Adds a WhatsApp number for the visual receipt + PIN: a 4-digit test PIN is sent there by WhatsApp and typed back.
 * A Close Elder account always uses the elder's own phone (read from the account on the server).
 */
export function WhatsappPinSetup({ defaultPhone = "", elderPhone, onDone, onCancel, cancelLabel }: { defaultPhone?: string; elderPhone?: string; onDone: () => void; onCancel?: () => void; cancelLabel?: string }) {
  const tr = useT();
  const { lang } = useLang();
  const [phone, setPhone] = useState(defaultPhone);
  const [sent, setSent] = useState<{ to: string; preview?: CodePreview } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const ok = !!elderPhone || checkPhone(phone).state === "ok";

  const start = async () => {
    setBusy(true); setErr("");
    const r = await api<{ sentTo: string; preview?: CodePreview }>("/api/account/counter", { op: "whatsapp_start", phone: elderPhone ? undefined : phone, lang });
    setBusy(false);
    if (!r.ok) { setErr(r.error ?? "Something went wrong"); fx.react("sad"); return; }
    setSent({ to: r.sentTo, preview: r.preview }); setCode("");
  };
  const verify = async (c: string) => {
    setBusy(true); setErr("");
    const r = await api("/api/account/counter", { op: "whatsapp_verify", code: c });
    setBusy(false); setCode("");
    if (!r.ok) { setErr(r.error ?? "Wrong code"); fx.react("sad"); return; }
    fx.burst("success"); fx.react("happy", tr("WhatsApp is ready"));
    onDone();
  };

  return (
    <div data-testid="wa-setup">
      {!sent ? (
        <>
          {elderPhone ? (
            <p className="text-[14px] text-ink-soft">{tr("We send a test PIN by WhatsApp to the elder's phone")} <b dir="ltr" className="text-ink">{elderPhone}</b>.</p>
          ) : (
            <label className="block">
              <span className="text-[13px] font-medium text-ink-soft">{tr("WhatsApp number")}</span>
              <div className="mt-1.5 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-4 transition-shadow focus-within:border-majorelle-bright/70 focus-within:ring-4 focus-within:ring-majorelle/25">
                <span dir="ltr" className="shrink-0 text-[16px] font-semibold text-ink-soft">🇲🇦 +212</span>
                <input dir="ltr" value={phone} onChange={(e) => { setPhone(e.target.value); setErr(""); }} inputMode="tel" autoComplete="tel" placeholder="6 / 7 12 34 56 78" aria-label={tr("WhatsApp number")} className="w-full min-w-0 bg-transparent py-3.5 text-[17px] outline-none placeholder:text-ink-soft/50 rtl:text-end" onKeyDown={(e) => e.key === "Enter" && ok && !busy && start()} />
              </div>
            </label>
          )}
          {!elderPhone && !err && <FieldHint check={checkPhone(phone)} />}
          {err && <p role="alert" className="mt-3 rounded-xl bg-stamp-soft px-3 py-2 text-[13px] font-medium text-stamp-deep">{tr(err)}</p>}
          <PrimaryButton className="mt-4" disabled={!ok || busy} onClick={start}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <MessageCircle className="size-4" />}{tr("Send a test PIN on WhatsApp")}</PrimaryButton>
        </>
      ) : (
        <>
          <p className="text-[14px] text-ink-soft">{tr("Sent on WhatsApp to")} <b dir="ltr" className="text-ink">{sent.to}</b>. {tr("Type the 4 digits under the photo.")}</p>
          {sent.preview && <WhatsappPreview p={sent.preview} />}
          <OtpInput4 value={code} onChange={(v) => { setCode(v); setErr(""); if (v.length === 4 && !busy) verify(v); }} disabled={busy} label={tr("4-digit WhatsApp PIN")} />
          {err && <p role="alert" className="mt-3 rounded-xl bg-stamp-soft px-3 py-2 text-center text-[13px] font-medium text-stamp-deep">{tr(err)}</p>}
          <button type="button" onClick={start} disabled={busy} className="press mt-4 w-full text-center text-[14px] font-semibold text-majorelle-bright disabled:opacity-40">{tr("Send a new PIN")}</button>
        </>
      )}
      {onCancel && <button type="button" onClick={onCancel} disabled={busy} className="press mt-2 w-full rounded-2xl py-3 text-[14px] font-semibold text-ink-soft hover:text-ink disabled:opacity-40">{tr(cancelLabel ?? "Cancel")}</button>}
    </div>
  );
}

const OPTIONS: { id: VerificationChannel; title: string; sub: string; icon: typeof Fingerprint }[] = [
  { id: "IN_APP_PIN", title: "In the app", sub: "You sign each line on your phone with your PIN or fingerprint.", icon: Fingerprint },
  { id: "SMS_OTP", title: "SMS code at the counter", sub: "You get a 4-digit code by SMS and read it to the shop.", icon: MessageSquareText },
  { id: "WHATSAPP_VISUAL_PIN", title: "WhatsApp photo receipt + 4-digit PIN", sub: "Best for elders & visual confirmation: photos of the items, the total, and the PIN to read to the shop.", icon: MessageCircle },
];

/** Customer / caregiver setting: how purchases are confirmed at the shop counter. */
export function CounterSettings() {
  const tr = useT();
  const [v, setV] = useState<View | null>(null);
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState<VerificationChannel | null>(null);
  const [err, setErr] = useState("");
  const load = () => api<View>("/api/account/counter", { op: "status" }).then((r) => { if (r.ok) setV(r); });
  useEffect(() => { load(); }, []);
  if (!v) return null;

  const choose = async (c: VerificationChannel) => {
    setErr("");
    if (c === "WHATSAPP_VISUAL_PIN") { setSetup(true); return; }
    setSetup(false); setBusy(c);
    const r = await api<View>("/api/account/counter", { op: "set", channel: c });
    setBusy(null);
    if (r.ok) { setV(r); fx.react("happy"); } else setErr(r.error ?? "Something went wrong");
  };
  const options = OPTIONS.filter((o) => !(v.elder && o.id === "IN_APP_PIN"));

  return (
    <section className="glass mt-4 rounded-[24px] p-4" data-testid="counter-settings">
      <h2 className="flex items-center gap-2 text-[16px] font-semibold"><ShieldCheck className="size-4 text-mint" />{tr("How purchases are confirmed")}</h2>
      <p className="mt-1 text-[12px] text-ink-soft">{v.elder ? tr("Each purchase on the elder's karné counts only after the elder gives the code to the shop.") : tr("A purchase on your karné counts only after you confirm it.")}</p>
      <div role="radiogroup" aria-label={tr("How purchases are confirmed")} className="mt-3 space-y-2">
        {options.map((o) => {
          const on = v.channel === o.id;
          const disabled = (o.id === "SMS_OTP" && !v.elder && !v.phone) || (o.id === "WHATSAPP_VISUAL_PIN" && !v.whatsappAvailable);
          const Icon = o.icon;
          return (
            <button key={o.id} type="button" role="radio" aria-checked={on} disabled={disabled || !!busy} onClick={() => !on && choose(o.id)}
              className={cn("press flex w-full items-start gap-3 rounded-2xl border p-3 text-start transition-colors disabled:opacity-45", on ? "border-mint/50 bg-mint/[0.08]" : "border-white/[0.08] bg-white/[0.03] hover:border-white/20")}>
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", o.id === "WHATSAPP_VISUAL_PIN" ? "bg-[#25d366]/15 text-[#25d366]" : "bg-majorelle/20 text-majorelle-bright")}>{busy === o.id ? <LoaderCircle className="size-5 animate-spin" /> : <Icon className="size-5" />}</span>
              <span className="min-w-0 flex-1">
                <b className="block text-[14.5px] leading-snug">{tr(o.title)}</b>
                <span className="block text-[12px] text-ink-soft">
                  {o.id === "SMS_OTP" && v.elder ? tr("The elder gets a 4-digit code by SMS and reads it to the shop.") : tr(o.sub)}
                  {o.id === "WHATSAPP_VISUAL_PIN" && on && v.whatsappPhone ? <> · <span dir="ltr" className="font-semibold text-ink">{v.whatsappPhone}</span></> : null}
                  {o.id === "WHATSAPP_VISUAL_PIN" && !v.whatsappAvailable ? <> · {tr("Not available yet")}</> : null}
                </span>
              </span>
              {on && <CircleCheck className="mt-1 size-5 shrink-0 text-mint" />}
            </button>
          );
        })}
      </div>
      {err && <p role="alert" className="mt-3 rounded-xl bg-stamp-soft px-3 py-2 text-[13px] font-medium text-stamp-deep">{tr(err)}</p>}
      {setup && (
        <div className="mt-4 rounded-2xl border border-[#25d366]/20 bg-[#25d366]/[0.05] p-3.5">
          <WhatsappPinSetup elderPhone={v.elder ? v.elderPhone : undefined} onDone={() => { setSetup(false); load(); }} onCancel={() => setSetup(false)} />
        </div>
      )}
    </section>
  );
}
