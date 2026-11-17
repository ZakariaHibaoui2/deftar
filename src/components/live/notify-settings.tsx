"use client";
/**
 * WhatsApp / SMS notifications.
 * - NotifySettings: the customer switches channels on (6-digit code + consent the first time), picks message types.
 * - AutoRemind: the shop sends a payment reminder through the customer's own channel.
 * - MessagesLog: every message and its delivery status (the notifications table).
 */
import { AnimatePresence, motion } from "motion/react";
import { BellRing, CheckCheck, LoaderCircle, Mail, MessageCircle, MessageSquareText, Send, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { api } from "./auth-client";
import { inputCls, useToast } from "./kit";
import { fx } from "./fx2";

type Channel = "whatsapp" | "sms";
type EventId = "credit_added" | "payment_received" | "payment_reminder";
type Prefs = {
  phone: string | null; whatsapp: boolean; sms: boolean; preferred: Channel; fallbackSms: boolean;
  types: Record<EventId, boolean>; verified: Record<Channel, boolean>; optedOut: Record<Channel, boolean>; dryRun: boolean;
};
const EVENT_LABEL: Record<EventId, string> = { credit_added: "New line on my karné", payment_received: "Payment received", payment_reminder: "Payment reminders" };
const CH = {
  whatsapp: { name: "WhatsApp", icon: MessageCircle, tint: "text-[#5be58f]", ring: "border-[#25d366]/35 bg-[#25d366]/[0.08]" },
  sms: { name: "SMS", icon: MessageSquareText, tint: "text-sky-300", ring: "border-sky-400/30 bg-sky-400/[0.07]" },
} as const;

function Switch({ on, onChange, label, busy }: { on: boolean; onChange: (v: boolean) => void; label: string; busy?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} disabled={busy}
      className={cn("relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-200", on ? "border-mint/60 bg-mint/80" : "border-white/15 bg-white/10")}>
      <motion.span layout transition={{ type: "spring", stiffness: 520, damping: 34 }} className={cn("absolute top-[3px] size-5 rounded-full bg-white shadow", on ? "end-[3px]" : "start-[3px]")} />
    </button>
  );
}

export function NotifySettings() {
  const tr = useT();
  const { lang } = useLang();
  const toast = useToast();
  const [p, setP] = useState<Prefs | null>(null);
  const [verify, setVerify] = useState<Channel | null>(null);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [sent, setSent] = useState<{ to: string; preview?: { message: string; code: string } } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let on = true;
    fetch("/api/notify/prefs", { cache: "no-store", credentials: "same-origin" })
      .then((r) => r.json())
      .then((j) => { if (on && j.ok) { setP(j.prefs); setPhone((v) => v || j.prefs.phone || ""); } })
      .catch(() => { /* offline */ });
    return () => { on = false; };
  }, []);

  const save = async (patch: Record<string, unknown>) => {
    setBusy(true);
    const r = await api<{ prefs: Prefs; needsOtp?: Channel }>("/api/notify/prefs", { ...patch, lang });
    setBusy(false);
    if (r.ok) { setP(r.prefs); return; }
    if (r.needsOtp) { setVerify(r.needsOtp); setSent(null); setCode(""); return; }
    toast(tr(r.error ?? "Error"), "err");
  };

  const sendCode = async () => {
    if (!verify) return;
    setBusy(true);
    const r = await api<{ sentTo: string; preview?: { message: string; code: string } }>("/api/notify/otp/start", { channel: verify, phone, lang });
    setBusy(false);
    if (!r.ok) { toast(tr(r.error ?? "Error"), "err"); return; }
    setSent({ to: r.sentTo, preview: r.preview });
  };

  const confirm = async () => {
    if (!verify) return;
    setBusy(true);
    const r = await api<{ prefs: Prefs }>("/api/notify/otp/verify", { channel: verify, phone, code, consent, lang });
    setBusy(false);
    if (!r.ok) { toast(tr(r.error ?? "Error"), "err"); return; }
    setP(r.prefs);
    toast(tr("{channel} notifications are on", { channel: CH[verify].name }), "ok");
    fx.react("happy");
    setVerify(null); setSent(null); setCode(""); setConsent(false);
  };

  const test = async () => {
    setBusy(true);
    const r = await api<{ channel: Channel }>("/api/notify/test", {});
    setBusy(false);
    if (r.ok) toast(tr("Test message sent by {channel}", { channel: CH[r.channel].name }), "ok");
    else toast(tr(r.error ?? "Error"), "err");
  };

  if (!p) return <section className="glass mt-4 h-40 animate-pulse rounded-[24px]" aria-busy />;
  const anyOn = p.whatsapp || p.sms;

  return (
    <section className="glass mt-4 rounded-[24px] p-4" aria-labelledby="notify-h">
      <h2 id="notify-h" className="flex items-center gap-2 text-[16px] font-semibold"><BellRing className="size-4 text-saffron" />{tr("Messages from the shop")}</h2>
      <p className="mt-1 text-[12px] text-ink-soft">{tr("Get a short message when the shop adds a line, when your payment arrives, and a reminder when it's time to pay.")}</p>

      <div className="mt-3 space-y-2">
        {(["whatsapp", "sms"] as const).map((ch) => {
          const C = CH[ch];
          return (
            <div key={ch} className={cn("flex items-center gap-3 rounded-2xl border px-3 py-2.5", p[ch] ? C.ring : "border-white/10 bg-white/[0.03]")}>
              <C.icon className={cn("size-5 shrink-0", C.tint)} />
              <span className="min-w-0 flex-1">
                <b className="block text-[14px]">{C.name}</b>
                <span className="text-[11px] text-ink-soft">
                  {p.optedOut[ch] ? tr("Stopped by your STOP reply") : p[ch] ? (p.phone ? <span dir="ltr">{p.phone}</span> : null) : p.verified[ch] ? tr("Off") : tr("Not verified yet")}
                </span>
              </span>
              <Switch on={p[ch] && !p.optedOut[ch]} busy={busy} label={C.name} onChange={(v) => save({ [ch]: v })} />
            </div>
          );
        })}
      </div>

      <AnimatePresence initial={false}>
        {verify && (
          <motion.div key="verify" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
            <div className="mt-3 rounded-2xl border border-majorelle/35 bg-majorelle/[0.08] p-3">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold"><ShieldCheck className="size-4 text-mint" />{tr("Confirm your number for {channel}", { channel: CH[verify].name })}</p>
              <div className="mt-2 flex gap-2">
                <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" dir="ltr" placeholder="06 12 34 56 78" aria-label={tr("Phone number")} className={cn(inputCls, "py-2.5 text-[15px]")} />
                <button onClick={sendCode} disabled={busy || !phone} className="press shrink-0 rounded-2xl bg-white/10 px-4 text-[13px] font-semibold disabled:opacity-50">{sent ? tr("Resend") : tr("Send code")}</button>
              </div>
              {sent && (
                <>
                  <p className="mt-2 text-[12px] text-ink-soft">{tr("Code sent to {v0}", { v0: sent.to })}</p>
                  {sent.preview && (
                    <div className="mt-2 rounded-xl border border-mint/25 bg-mint-soft p-2.5 text-[13px]">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-mint-deep">{tr("Test mode · not really sent")}</p>
                      <p className="mt-1">{sent.preview.message}</p>
                    </div>
                  )}
                  <input value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d٠-٩]/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" dir="ltr" placeholder="••••••" aria-label={tr("6-digit code")} className={cn(inputCls, "mt-2 text-center font-mono tracking-[0.4em]")} />
                  <label className="mt-2 flex items-start gap-2 text-[12px] leading-snug text-ink-soft">
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-4 accent-[#5cf0c8]" />
                    <span>{verify === "whatsapp" ? tr("I agree to get these messages on WhatsApp, and by SMS if WhatsApp can't reach me. I can reply STOP at any time.") : tr("I agree to get these messages by SMS. I can reply STOP at any time.")}</span>
                  </label>
                  <button onClick={confirm} disabled={busy || code.length !== 6 || !consent} className="press mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#7d6dff] to-[#4a39f2] py-3 text-[14px] font-semibold text-white disabled:opacity-50">
                    {busy ? <LoaderCircle className="size-4 animate-spin" /> : <CheckCheck className="size-4" />}{tr("Confirm and switch on")}
                  </button>
                </>
              )}
              <button onClick={() => setVerify(null)} className="mt-2 w-full text-center text-[12px] text-ink-soft underline-offset-2 hover:underline">{tr("Cancel")}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {anyOn && (
        <div className="mt-3 space-y-2">
          {p.whatsapp && p.sms && (
            <div className="flex items-center gap-2 text-[12px]">
              <span className="text-ink-soft">{tr("Send first by")}</span>
              {(["whatsapp", "sms"] as const).map((ch) => (
                <button key={ch} onClick={() => save({ preferred: ch })} aria-pressed={p.preferred === ch} className={cn("press rounded-full border px-3 py-1 font-semibold", p.preferred === ch ? "border-mint/50 bg-mint/15 text-mint" : "border-white/10 text-ink-soft")}>{CH[ch].name}</button>
              ))}
            </div>
          )}
          {(Object.keys(EVENT_LABEL) as EventId[]).map((e) => (
            <div key={e} className="flex items-center justify-between gap-3 rounded-xl px-1 py-1">
              <span className="text-[13px]">{tr(EVENT_LABEL[e])}</span>
              <Switch on={p.types[e]} busy={busy} label={tr(EVENT_LABEL[e])} onChange={(v) => save({ types: { [e]: v } })} />
            </div>
          ))}
          {p.whatsapp && (
            <div className="flex items-center justify-between gap-3 rounded-xl px-1 py-1">
              <span className="text-[13px]">{tr("SMS if WhatsApp can't reach me")}</span>
              <Switch on={p.fallbackSms} busy={busy} label={tr("SMS if WhatsApp can't reach me")} onChange={(v) => save({ fallbackSms: v })} />
            </div>
          )}
          <button onClick={test} disabled={busy} className="press mt-1 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] py-2.5 text-[13px] font-semibold"><Send className="size-4 rtl:-scale-x-100" />{tr("Send me a test message")}</button>
        </div>
      )}
      {p.dryRun && <p className="mt-2 text-[11px] text-ink-soft">{tr("Test mode: messages are written to the log, not sent.")}</p>}
    </section>
  );
}

/** Shop side: payment reminder through the customer's own channel (WhatsApp, else SMS). */
export function AutoRemind({ customerId }: { customerId: string }) {
  const tr = useT();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const r = await api<{ channel: Channel }>("/api/notify/remind", { customerId });
    setBusy(false);
    if (r.ok) { toast(tr("Reminder sent by {channel}", { channel: CH[r.channel].name }), "ok"); fx.react("happy"); }
    else toast(tr(r.error ?? "Error"), "err");
  };
  return (
    <button onClick={go} disabled={busy} data-fx-click className="press mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-saffron/35 bg-saffron/[0.08] py-3 text-[14px] font-semibold">
      {busy ? <LoaderCircle className="size-4 animate-spin" /> : <BellRing className="size-4 text-saffron" />}{tr("Send the reminder automatically (WhatsApp / SMS)")}
    </button>
  );
}

const LOG_CH = { ...CH, email: { name: "Email", icon: Mail, tint: "text-saffron", ring: "" } } as const;
type LogItem = { id: string; event: string; channel: Channel | "email"; to: string; body: string; status: string; attempts: number; error?: string | null; fallbackOf?: string | null; dryRun: boolean; createdAt: number; history: { at: number; status: string; detail?: string | null }[] };
const STATUS_TINT: Record<string, string> = { sent: "text-sky-300", delivered: "text-mint", read: "text-mint", failed: "text-stamp", retrying: "text-saffron", queued: "text-ink-soft", sending: "text-ink-soft", cancelled: "text-ink-soft" };

/** Shop / admin: the notifications table, refreshed every few seconds. */
export function MessagesLog() {
  const tr = useT();
  const [data, setData] = useState<{ items: LogItem[]; dryRun: boolean } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    const load = async () => {
      try { const j = await (await fetch("/api/notify/log", { cache: "no-store", credentials: "same-origin" })).json(); if (on && j.ok) setData(j); } catch { /* offline */ }
    };
    load();
    const t = setInterval(load, 4000);
    return () => { on = false; clearInterval(t); };
  }, []);
  return (
    <section className="glass mt-4 rounded-[24px] p-4">
      <h2 className="flex items-center gap-2 text-[16px] font-semibold"><BellRing className="size-4 text-saffron" />{tr("WhatsApp, SMS & email")}{data?.dryRun && <span className="rounded-full border border-saffron/40 px-2 py-0.5 text-[10px] font-semibold text-saffron">DRY RUN</span>}</h2>
      {!data ? <p className="mt-2 text-[12px] text-ink-soft">…</p> : !data.items.length ? <p className="mt-2 text-[12px] text-ink-soft">{tr("No messages yet.")}</p> : (
        <ul className="mt-3 divide-y divide-white/[0.06]">
          {data.items.map((m) => {
            const C = LOG_CH[m.channel] ?? CH.sms;
            return (
              <li key={m.id} className="py-2">
                <button onClick={() => setOpen(open === m.id ? null : m.id)} className="flex w-full items-center gap-3 text-start">
                  <C.icon className={cn("size-4 shrink-0", C.tint)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{m.event}{m.fallbackOf ? " · fallback" : ""}</span>
                    <span dir="ltr" className="block truncate text-[11px] text-ink-soft rtl:text-end">{m.to} · {new Date(m.createdAt).toLocaleTimeString()}</span>
                  </span>
                  <span className={cn("text-[12px] font-semibold", STATUS_TINT[m.status] ?? "text-ink")}>{m.status}{m.dryRun ? " (dry)" : ""}</span>
                </button>
                {open === m.id && (
                  <div className="mt-2 rounded-xl bg-white/[0.04] p-2.5 text-[12px]">
                    <p className="whitespace-pre-wrap">{m.body}</p>
                    {m.error && <p className="mt-1 text-stamp">{m.error}</p>}
                    <ol dir="ltr" className="mt-2 space-y-0.5 font-mono text-[10.5px] text-ink-soft">
                      {m.history.map((h, i) => <li key={i}>{new Date(h.at).toLocaleTimeString()} {h.status}{h.detail ? ` · ${h.detail}` : ""}</li>)}
                    </ol>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
