"use client";

import { useT, LangSwitch } from "@/lib/i18n";

import { AnimatePresence, motion } from "motion/react";
import { BadgeCheck, CreditCard, LoaderCircle, LogOut, Mail, Plus, ShieldCheck, Smartphone, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { inputCls, PrimaryButton, Sheet, useToast } from "./kit";
import { OtpInput, PreviewBubble } from "./login";
import { api, brandLabel, logout, type Card, type Me, type Preview, type PublicUser } from "./auth-client";

const luhn = (n: string) => { let s = 0, alt = false; for (let i = n.length - 1; i >= 0; i--) { let d = +n[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } s += d; alt = !alt; } return n.length >= 13 && s % 10 === 0; };
const brandOf = (n: string): Card["brand"] => (/^4/.test(n) ? "visa" : /^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(n) ? "mastercard" : "other");

/** A saved card, drawn like a small physical card. */
export function MiniCard({ c, onRemove }: { c: Card; onRemove?: () => void }) {
  const tr = useT();
  const bg = c.brand === "visa" ? "linear-gradient(135deg,#1f3fff,#0b1a8f)" : c.brand === "mastercard" ? "linear-gradient(135deg,#ff7a45,#c4281c)" : "linear-gradient(135deg,#3a3d52,#14151e)";
  return (
    <div className="relative aspect-[1.586] w-full overflow-hidden rounded-[18px] p-4 text-white shadow-[0_18px_36px_-18px_rgb(0_0_0/0.9)]" style={{ background: bg }}>
      <div aria-hidden className="absolute -right-10 -top-10 size-32 rounded-full bg-white/20 blur-2xl" />
      <div className="relative flex h-full flex-col justify-between">
        <div className="flex items-start justify-between">
          <span className="h-6 w-8 rounded-md bg-gradient-to-br from-[#ffe08a] to-[#c9962b]" aria-hidden />
          {onRemove && <button onClick={onRemove} aria-label={tr("Remove card ending {v0}", { v0: c.last4 })} className="grid size-7 place-items-center rounded-full bg-black/25"><Trash2 className="size-3.5" /></button>}
        </div>
        <p className="font-mono text-[15px] tracking-[0.16em]">•••• {c.last4}</p>
        <div className="flex items-end justify-between text-[11px]"><span className="truncate uppercase text-white/80">{c.holder}</span><span className="font-semibold">{brandLabel(c.brand)} · {c.exp}</span></div>
      </div>
    </div>
  );
}

type Flow = null | { kind: "link"; channel: "phone" | "email" } | { kind: "card" };

export function ProfileSheet({ open, onClose, me, refresh }: { open: boolean; onClose: () => void; me: Me | null; refresh: () => Promise<Me> }) {
  const tr = useT();
  const toast = useToast();
  const [flow, setFlow] = useState<Flow>(null);
  const u = me?.user ?? null;
  useEffect(() => { if (!open) setFlow(null); }, [open]);

  const removeCard = async (id: string) => {
    const r = await api("/api/cards/remove", { cardId: id });
    if (r.ok) { await refresh(); toast(tr("Card removed"), "info"); } else toast(r.error ?? "Couldn't remove", "err");
  };

  return (
    <Sheet open={open} onClose={onClose} title={tr(flow ? (flow.kind === "card" ? "Add a bank card" : flow.channel === "phone" ? "Add your phone" : "Add your email") : "Profile & security")}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={flow ? JSON.stringify(flow) : "main"} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.25 }}>
          {flow?.kind === "link" && <LinkFlow channel={flow.channel} done={async () => { await refresh(); setFlow(null); toast(`${flow.channel === "phone" ? "Phone" : "Email"} verified`, "ok"); }} />}
          {flow?.kind === "card" && <CardFlow user={u} done={async () => { await refresh(); setFlow(null); toast("Card added and verified by your bank", "ok"); }} />}
          {!flow && (
            <div className="space-y-5">
              <div className="flex items-center justify-between rounded-2xl bg-paper-3 p-3"><span className="text-[14px] font-medium">{tr("Language")}</span><LangSwitch /></div>
              {!u ? (
                <p className="rounded-2xl bg-paper-3 p-4 text-[14px] text-ink-soft">{tr("You're using a demo account. Sign in with your phone or email to add cards, get receipts by email and secure your account.")}</p>
              ) : (
                <>
                  <div>
                    <p className="text-[22px] font-semibold tracking-[-0.03em]">{tr(u.name)}</p>
                    <p className="flex items-center gap-1.5 text-[13px] text-mint-deep"><ShieldCheck className="size-4" />  {tr("Account protected by PIN")}{u.phoneVerified || u.emailVerified ? tr(" + verified contact") : ""}</p>
                  </div>
                  <ul className="overflow-hidden rounded-2xl bg-paper-2">
                    {(["phone", "email"] as const).map((ch) => {
                      const val = ch === "phone" ? u.phone : u.email;
                      const ok = ch === "phone" ? u.phoneVerified : u.emailVerified;
                      const Icon = ch === "phone" ? Smartphone : Mail;
                      return (
                        <li key={ch} className="flex items-center gap-3 border-b border-rule px-4 py-3.5 last:border-0">
                          <Icon className="size-5 text-majorelle-bright" />
                          <span className="min-w-0 flex-1"><span className="block text-[12px] text-ink-soft">{ch === "phone" ? tr("Phone") : tr("Email")}</span><span className="block truncate text-[15px] font-medium">{val || tr("Not added")}</span></span>
                          {ok ? <span className="flex items-center gap-1 rounded-full bg-mint-soft px-2.5 py-1 text-[12px] font-semibold text-mint-deep"><BadgeCheck className="size-3.5" />  {tr("Verified")}</span>
                            : <button onClick={() => setFlow({ kind: "link", channel: ch })} className="rounded-full bg-majorelle px-3 py-1.5 text-[12px] font-semibold text-white">{tr("Add")}</button>}
                        </li>
                      );
                    })}
                  </ul>
                  {!u.emailVerified && <p className="-mt-3 text-[12px] text-ink-soft">{tr("Add a verified email to receive your receipts by email.")}</p>}

                  <div>
                    <div className="flex items-baseline justify-between"><h3 className="text-[15px] font-semibold">{tr("My cards")}</h3><span className="text-[12px] text-ink-soft">{tr("{v0} saved", { v0: u.cards.length })}</span></div>
                    <div className="mt-2 grid grid-cols-2 gap-3">
                      {u.cards.map((c) => <MiniCard key={c.id} c={c} onRemove={() => removeCard(c.id)} />)}
                      <button onClick={() => setFlow({ kind: "card" })} className="grid aspect-[1.586] place-items-center rounded-[18px] border-2 border-dashed border-rule text-ink-soft transition-colors hover:border-majorelle hover:text-majorelle-bright">
                        <span className="flex flex-col items-center gap-1 text-[13px] font-semibold"><Plus className="size-5" />  {tr("Add card")}</span>
                      </button>
                    </div>
                    {!u.phoneVerified && <p className="mt-2 text-[12px] text-ink-soft">{tr("Your bank sends a verification code to your phone, so add your phone first.")}</p>}
                  </div>
                </>
              )}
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
      <p className="text-[14px] text-ink-soft">{tr("Code sent to")} <b className="text-ink">{sent.sentTo}</b></p>
      {sent.preview && <PreviewBubble p={sent.preview} />}
      <OtpInput value={code} onChange={setCode} disabled={busy} />
      {err && <p className="mt-3 text-center text-[13px] text-stamp-deep">{tr(err)}</p>}
    </div>
  ) : (
    <div>
      <input autoFocus className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)} inputMode={channel === "phone" ? "tel" : "email"} placeholder={channel === "phone" ? "+212 6 12 34 56 78" : tr("you@example.com")} />
      {err && <p className="mt-2 text-[13px] text-stamp-deep">{tr(err)}</p>}
      <PrimaryButton className="mt-3" disabled={busy || target.trim().length < 5} onClick={start}>{busy && <LoaderCircle className="size-4 animate-spin" />}  {tr("Send verification code")}</PrimaryButton>
    </div>
  );
}

function CardFlow({ user, done }: { user: PublicUser | null; done: () => void }) {
  const tr = useT();
  const [f, setF] = useState({ number: "", exp: "", cvc: "", holder: user?.name ?? "" });
  const [pending, setPending] = useState<{ pendingId: string; preview?: Preview; last4: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const digits = f.number.replace(/\D/g, "");
  const brand = brandOf(digits);
  const numOk = luhn(digits);
  const expOk = /^(0[1-9]|1[0-2])\/\d{2}$/.test(f.exp);
  const ok = numOk && expOk && /^\d{3,4}$/.test(f.cvc) && f.holder.trim().length >= 2;
  const start = async () => {
    setBusy(true); setErr("");
    const r = await api<{ pendingId: string; preview?: Preview; last4: string }>("/api/cards/start", { number: digits, exp: f.exp, cvc: f.cvc, holder: f.holder });
    setBusy(false);
    if (r.ok) setPending({ pendingId: r.pendingId, preview: r.preview, last4: r.last4 }); else setErr(r.error ?? "Card refused");
  };
  useEffect(() => {
    if (code.length !== 6 || !pending) return;
    (async () => {
      setBusy(true);
      const r = await api("/api/cards/confirm", { pendingId: pending.pendingId, code });
      setBusy(false);
      if (r.ok) done(); else { setErr(r.error ?? "Wrong code"); setCode(""); }
    })();
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  if (pending) return (
    <div>
      <div className="flex items-center gap-3 rounded-2xl bg-paper-3 p-3"><ShieldCheck className="size-6 text-mint-deep" /><p className="text-[13px]"><b>{tr("Your bank wants to confirm it's you.")}</b>  {tr("Enter the code sent to your phone to add card ••")}{pending.last4}.</p></div>
      {pending.preview && <PreviewBubble p={pending.preview} />}
      <OtpInput value={code} onChange={setCode} disabled={busy} />
      {err && <p className="mt-3 text-center text-[13px] text-stamp-deep">{tr(err)}</p>}
    </div>
  );
  return (
    <div>
      <div className="mx-auto max-w-[300px]">
        <MiniCard c={{ id: "preview", brand: digits ? brand : "other", last4: digits.slice(-4).padStart(4, "•"), exp: f.exp || "MM/YY", holder: f.holder || "YOUR NAME" }} />
      </div>
      <div className="mt-4 space-y-3">
        <div>
          <input className={cn(inputCls, "font-mono tracking-[0.08em]", digits.length >= 13 && !numOk && "border-stamp")} inputMode="numeric" autoComplete="cc-number" placeholder={tr("Card number")} value={f.number}
            onChange={(e) => setF({ ...f, number: e.target.value.replace(/\D/g, "").slice(0, 19).replace(/(.{4})/g, "$1 ").trim() })} />
          {digits.length >= 13 && !numOk && <p className="mt-1 text-[12px] text-stamp-deep">{tr("This card number isn't valid. Check the digits.")}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <input className={inputCls} inputMode="numeric" autoComplete="cc-exp" placeholder={tr("MM/YY")} value={f.exp} onChange={(e) => { const d = e.target.value.replace(/\D/g, "").slice(0, 4); setF({ ...f, exp: d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }); }} />
          <input className={inputCls} inputMode="numeric" autoComplete="cc-csc" placeholder={tr("CVC")} value={f.cvc} onChange={(e) => setF({ ...f, cvc: e.target.value.replace(/\D/g, "").slice(0, 4) })} />
        </div>
        <input className={inputCls} autoComplete="cc-name" placeholder={tr("Name on card")} value={f.holder} onChange={(e) => setF({ ...f, holder: e.target.value })} />
        {err && <p className="text-[13px] text-stamp-deep">{tr(err)}</p>}
        <PrimaryButton disabled={!ok || busy} onClick={start}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <CreditCard className="size-4" />}  {tr("Verify with my bank")}</PrimaryButton>
        <p className="text-center text-[11px] text-ink-soft">{tr("Card details are checked and never stored. Only the last 4 digits are kept. Test card: 4242 4242 4242 4242.")}</p>
      </div>
    </div>
  );
}
