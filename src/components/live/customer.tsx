"use client";

import { useT } from "@/lib/i18n";

import { AnimatePresence, motion } from "motion/react";
import { Receipt } from "./receipt";
import { api, brandLabel, ensureDemoSession, fetchMe, logout, useMe, type Card, type Preview } from "./auth-client";
import { ProfileSheet } from "./profile";
import { PreviewBubble } from "./login";
import { ArrowDownLeft, ArrowUpRight, BadgeCheck, Check, CreditCard, Delete, Fingerprint, KeyRound, LoaderCircle, LogOut, Mail, MessageSquareText, Plus, QrCode, Settings, ShieldAlert, Store, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Avatar, Mark, Money } from "@/components/dafter/ui";
import { newId, useLive } from "@/lib/live/client";
import { balanceOf, pendingOf, type Entry, type LiveState, type SignMethod } from "@/lib/live/model";
import { Tilt3D, AppShell, biometricAvailable, ConnectionPill, ease, GhostButton, inputCls, PrimaryButton, RealQR, useRelTime, Sheet, ToastProvider, useNow, useToast, verifyBiometric } from "./kit";
import { initials, StatusChip } from "./merchant";

import { CoinBurst, ScreenTransition } from "./fx";
import { ShopPhoto } from "./shop-photo";

type TabId = "tab" | "pay" | "pass";
const ME = "dafter-me";
const dhs = (n: number) => `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DH`;

export function CustomerLive() {
  const tr = useT();
  return (
    <ToastProvider>
      <Customer />
    </ToastProvider>
  );
}

function Customer() {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const [me, setMe] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<TabId>("tab");
  const [signing, setSigning] = useState<string | null>(null);
  const [fraudSeen, setFraudSeen] = useState<string | null>(null);
  const [topUp, setTopUp] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [profile, setProfile] = useState(false);
  const { me: meFull, refresh: refreshMe } = useMe();
  const s = live.state;

  useEffect(() => {
    (async () => {
      const q = new URLSearchParams(window.location.search);
      // ?as=<customerId> = projector demo frame: get a demo session first
      if (q.get("as")) await ensureDemoSession();
      const m = await fetchMe();
      setMe(m.customerId);
      if (q.get("pay")) setTab("pay");
      setReady(true);
    })();
  }, []);

  // new signature request for me → buzz + open it
  const known = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!s || !me) return;
    const pend = pendingOf(s, me);
    const fresh = pend.filter((e) => !known.current.has(e.id));
    if (known.current.size > 0 && fresh.length) {
      toast(tr("{v0} added {v1}. Please confirm.", { v0: s.merchant.name, v1: dhs(fresh[0].amount) }), "warn");
      setSigning(fresh[0].id);
    }
    pend.forEach((e) => known.current.add(e.id));
    if (known.current.size === 0) known.current.add("__init__");
  }, [s, me, toast]);

  if (!ready || !s) return <div className="paper grid min-h-dvh place-items-center bg-paper text-ink-soft"><LoaderCircle className="size-6 animate-spin" /></div>;
  const customer = s.customers.find((c) => c.id === me);
  if (!customer) {
    if (typeof window !== "undefined") window.location.replace(`/login?role=customer&next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    return <div className="app-modern paper grid min-h-dvh place-items-center bg-paper text-ink-soft"><LoaderCircle className="size-6 animate-spin" /></div>;
  }

  const pend = pendingOf(s, customer.id);
  const alert = s.alerts.find((a) => a.customerId === customer.id && a.status === "blocked");
  const tabs = [
    { id: "tab" as const, label: tr("Account"), icon: Wallet, badge: pend.length },
    { id: "pay" as const, label: tr("Pay"), icon: QrCode },
    { id: "pass" as const, label: tr("Pass"), icon: BadgeCheck },
  ];

  return (
    <AppShell
      tabs={tabs} tab={tab} onTab={setTab} title={tr("Customer app · {v0}", { v0: customer.name })} onLogout={() => logout("customer")}
      status={<ConnectionPill connected={live.connected} offline={live.offline} queued={live.queued} onToggle={() => live.setForcedOffline(!live.forcedOffline)} />}
    >
      <ScreenTransition id={tab}>
          {alert && fraudSeen !== alert.id && (
            <button onClick={() => setFraudSeen(alert.id)} className="mb-4 flex w-full items-start gap-3 rounded-[22px] bg-stamp-soft p-4 text-start">
              <ShieldAlert className="mt-0.5 size-6 shrink-0 text-stamp" />
              <span>
                <span className="block text-[15px] font-semibold text-stamp-deep">{tr("We stopped a {amount} transfer", { amount: dhs(alert.amount) })}</span>
                <span className="block text-[13px] text-ink-soft">{tr("New Android phone in {v0}, right after your SIM was re-issued. Your money did not move. Wallet transfers are locked; shop tabs still work.", { v0: alert.city })}</span>
              </span>
            </button>
          )}
          {tab === "tab" && <MyTab s={s} id={customer.id} onSign={setSigning} onPay={() => setTab("pay")} onTopUp={() => setTopUp(true)} onReceipt={setReceipt} onProfile={() => setProfile(true)} />}
          {tab === "pay" && <Pay s={s} id={customer.id} locked={!!alert} offline={live.offline} cards={meFull?.user?.cards ?? []} onAddCard={() => setProfile(true)} />}
          {tab === "pass" && <Pass s={s} id={customer.id} onLogout={() => logout("customer")} />}
        </ScreenTransition>
      <SignSheet s={s} entryId={signing} onClose={() => setSigning(null)} />
      <TopUpSheet s={s} id={customer.id} open={topUp} onClose={() => setTopUp(false)} />
      <ReceiptSheet s={s} entryId={receipt} onClose={() => setReceipt(null)} canEmail={!!meFull?.user?.emailVerified} onAddEmail={() => { setReceipt(null); setProfile(true); }} />
      <ProfileSheet open={profile} onClose={() => setProfile(false)} me={meFull} refresh={refreshMe} />
    </AppShell>
  );
}

/* ------------------------------ Login ------------------------------ */

function Login({ s, onDone }: { s: LiveState; onDone: (id: string) => void }) {
  const tr = useT();
  const [pick, setPick] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");
  const c = s.customers.find((x) => x.id === pick);
  useEffect(() => {
    if (pin.length !== 4 || !c) return;
    if (pin === c.pin) onDone(c.id);
    else { setErr(tr("Wrong PIN. The demo PIN is 1234.")); setPin(""); }
  }, [pin, c, onDone]);
  return (
    <div className="paper min-h-dvh bg-paper px-5 pb-10 pt-[max(env(safe-area-inset-top),24px)] text-ink">
      <div className="mx-auto max-w-md">
        <p className="text-[14px] text-ink-soft">{tr("Dafter · customer")}</p>
        <h1 className="mt-2 font-serif text-[40px] leading-[1.02]">{tr("Your shop tabs, signed and in your pocket.")}</h1>
        {!c ? (
          <>
            <p className="mt-6 text-[14px] font-semibold">{tr("Who are you?")}</p>
            <ul className="mt-2 space-y-2">
              {s.customers.map((x) => (
                <li key={x.id}>
                  <button onClick={() => { setPick(x.id); setErr(""); }} className="flex w-full items-center gap-3 rounded-2xl bg-paper-2 p-3 text-start shadow-[0_1px_0_var(--color-rule)] active:scale-[0.99]">
                    <Avatar short={initials(x.name)} hue={x.hue} />
                    <span className="flex-1"><span className="block text-[15px] font-medium">{tr(x.name)}</span><span className="text-[12px] text-ink-soft">{x.phone}</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="mt-8">
            <button onClick={() => { setPick(null); setPin(""); }} className="text-[13px] text-majorelle">{tr("← Not")} {c.name.split(" ")[0]}?</button>
            <p className="mt-3 text-[16px] font-semibold">{tr("Enter your 4-digit PIN")}</p>
            <p className="text-[13px] text-ink-soft">{tr("Demo PIN: 1234")}</p>
            <PinPad value={pin} onChange={setPin} />
            {err && <p className="mt-3 text-center text-[13px] text-stamp-deep">{tr(err)}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

export function PinPad({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const tr = useT();
  return (
    <div dir="ltr" className="mx-auto mt-4 max-w-xs">
      <div className="flex justify-center gap-3" aria-label={tr("{v0} of 4 digits entered", { v0: value.length })}>
        {[0, 1, 2, 3].map((i) => <span key={i} className={cn("size-3.5 rounded-full transition-colors", value.length > i ? "bg-majorelle" : "bg-paper-3 ring-1 ring-rule")} />)}
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map((k, i) =>
          k === "" ? <span key={i} /> : (
            <button
              key={i}
              disabled={disabled}
              aria-label={k === "del" ? tr("Delete") : k}
              onClick={() => onChange(k === "del" ? value.slice(0, -1) : (value + k).slice(0, 4))}
              className="tnum grid h-14 place-items-center rounded-2xl bg-paper-3 text-[22px] font-semibold active:bg-rule disabled:opacity-40"
            >
              {k === "del" ? <Delete className="size-5" /> : k}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

/* ------------------------------ My tab ----------------------------- */

function MyTab({ s, id, onSign, onPay, onTopUp, onReceipt, onProfile }: { s: LiveState; id: string; onSign: (id: string) => void; onPay: () => void; onTopUp: () => void; onReceipt: (id: string) => void; onProfile: () => void }) {
  const tr = useT();
  const relTime = useRelTime();
  const now = useNow();
  const c = s.customers.find((x) => x.id === id)!;
  const owed = balanceOf(s, id);
  const pend = pendingOf(s, id);
  const mine = s.entries.filter((e) => e.customerId === id && e.status !== "pending").sort((a, b) => b.createdAt - a.createdAt).slice(0, 12);
  const label = (e: Entry) => (e.kind === "credit" ? e.items || "On credit" : e.kind === "topup" ? "Wallet top-up" : `Paid by ${e.source === "wallet" ? "wallet" : e.source === "cash" ? "cash" : "card"}`);
  return (
    <div>
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[13px] text-ink-soft">{tr("Salam,")}</p>
          <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.04em]">{c.name.split(" ")[0]}</h1>
        </div>
        <button onClick={onProfile} aria-label={tr("Profile, cards and log out")} className="relative rounded-full ring-2 ring-majorelle/50 ring-offset-2 ring-offset-paper transition-transform active:scale-95"><Avatar short={initials(c.name)} hue={c.hue} size={46} /><span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-majorelle text-white"><Settings className="size-3" /></span></button>
      </header>

      {/* the two numbers that matter */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Tilt3D max={6}>
          <section className="relative h-full overflow-hidden rounded-[28px] p-5 text-white shadow-[0_30px_60px_-30px_rgb(91_75_255/0.8)]" style={{ background: "linear-gradient(145deg, #7a6bff 0%, #5b4bff 40%, #2b1f8f 100%)" }}>
            <div aria-hidden className="pointer-events-none absolute -right-14 -top-16 size-52 rounded-full bg-white/20 blur-2xl" />
            <p className="relative text-[13px] font-medium text-white/80">{tr("You owe Hanout Si Ahmed")}</p>
            <Money value={owed} className="relative mt-2 text-[44px] font-semibold leading-none tracking-[-0.05em]" />
            <p className="relative mt-2 text-[12px] text-white/70">{owed > 0 ? tr("{v0} left of your {v1} limit · no interest", { v0: dhs(Math.max(0, c.limit - owed)), v1: dhs(c.limit) }) : tr("All settled. Shukran!")}</p>
            <button onClick={onPay} disabled={owed <= 0} className="relative mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-[15px] font-semibold text-[#2b1f8f] transition-transform active:scale-[0.98] disabled:opacity-50">
              <QrCode className="size-4" />  {tr("Pay my tab")}</button>
          </section>
        </Tilt3D>
        <Tilt3D max={6}>
          <section className="relative h-full overflow-hidden rounded-[28px] p-5 text-white shadow-[0_30px_60px_-30px_rgb(13_14_20/0.8)]" style={{ background: "linear-gradient(150deg, #1f2233 0%, #0d0e14 70%)" }}>
            <div aria-hidden className="pointer-events-none absolute -bottom-16 -right-10 size-52 rounded-full bg-[#14cc9e]/25 blur-2xl" />
            <p className="relative flex items-center gap-1.5 text-[13px] font-medium text-white/80"><Wallet className="size-4" />  {tr("My wallet")}</p>
            <Money value={c.wallet} className="relative mt-2 text-[44px] font-semibold leading-none tracking-[-0.05em]" />
            <p className="relative mt-2 text-[12px] text-white/70">{tr("Money you have, ready to pay any shop")}</p>
            <button onClick={onTopUp} className="relative mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#14cc9e] py-3.5 text-[15px] font-semibold text-[#06281f] transition-transform active:scale-[0.98]">
              <Plus className="size-4" strokeWidth={2.6} />  {tr("Top up")}</button>
          </section>
        </Tilt3D>
      </div>

      {/* waiting for my signature */}
      {pend.map((e) => (
        <motion.button key={e.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} onClick={() => onSign(e.id)} className="cue mt-3 flex w-full items-center gap-3 rounded-[22px] bg-saffron-soft p-4 text-start">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-saffron text-ink"><Fingerprint className="size-5" /></span>
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{tr("Check & sign")} {dhs(e.amount)}</span><span className="block truncate text-[12px] text-ink-soft">{tr(e.items || "On credit")} · {relTime(e.createdAt, now)}</span></span>
          <span className="text-[13px] font-semibold text-saffron-deep">{tr("Review")}</span>
        </motion.button>
      ))}

      <div className="mt-7 flex items-baseline justify-between"><h2 className="text-[16px] font-semibold">{tr("My receipts")}</h2><span className="text-[12px] text-ink-soft">{tr("Tap to see items")}</span></div>
      <ul className="mt-2 overflow-hidden rounded-[22px] bg-paper-2 shadow-[0_1px_0_var(--color-rule)]">
        {mine.length === 0 && <li className="p-4 text-[13px] text-ink-soft">{tr("No receipts yet.")}</li>}
        {mine.map((e) => {
          const plus = e.kind === "credit";
          const top = e.kind === "topup";
          return (
            <li key={e.id} className="border-b border-rule last:border-0">
              <button onClick={() => onReceipt(e.id)} className="flex w-full items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-paper-3">
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", plus ? "bg-saffron-soft text-saffron-deep" : top ? "bg-mint-soft text-mint-deep" : "bg-majorelle-soft text-majorelle")}>
                  {plus ? <ArrowUpRight className="size-[18px]" /> : top ? <Plus className="size-[18px]" /> : <ArrowDownLeft className="size-[18px]" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[14px] font-medium", e.status === "rejected" && "line-through opacity-50")}>{tr(label(e))}</span>
                  <span className="text-[12px] text-ink-soft">{relTime(e.createdAt, now)}{e.status === "rejected" ? tr(" · refused") : e.lines ? tr(" · {v0} item{v1}", { v0: e.lines.length, v1: e.lines.length > 1 ? "s" : "" }) : ""}</span>
                </span>
                <span className={cn("tnum text-[15px] font-semibold", plus ? "text-ink" : "text-mint-deep")}>{plus ? "+" : top ? "+" : "−"}{dhs(e.amount)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TopUpSheet({ s, id, open, onClose }: { s: LiveState; id: string; open: boolean; onClose: () => void }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const [amount, setAmount] = useState(100);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const c = s.customers.find((x) => x.id === id);
  useEffect(() => { if (open) { setDone(false); setAmount(100); } }, [open]);
  const go = async () => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 700));
    const r = await live.send({ type: "topUp", id: newId("t"), customerId: id, amount });
    setBusy(false);
    if (r.ok) { setDone(true); window.setTimeout(onClose, 1500); } else toast(r.error ?? "Top up failed", "err");
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr("Top up my wallet")}>
      {done ? (
        <div className="flex flex-col items-center py-6 text-center">
          <Celebrate />
          <p className="mt-4 text-[26px] font-semibold tracking-[-0.04em]">+{dhs(amount)}</p>
          <p className="text-[14px] text-ink-soft">{tr("Your wallet now has")} {dhs(c?.wallet ?? 0)}</p>
        </div>
      ) : (
        <>
          <p className="text-center text-[13px] text-ink-soft">{tr("Wallet balance")} {dhs(c?.wallet ?? 0)}</p>
          <p className="mt-1 text-center text-[52px] font-semibold tracking-[-0.05em]">{amount} <span className="text-[24px] text-ink-soft">{tr("DH")}</span></p>
          <div className="mt-4 grid grid-cols-4 gap-2">
            {[50, 100, 200, 500].map((v) => (
              <button key={v} onClick={() => setAmount(v)} className={cn("tnum rounded-2xl py-3 text-[15px] font-semibold transition-colors", amount === v ? "bg-ink text-paper" : "bg-paper-3")}>{v}</button>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-rule bg-paper-2 p-4">
            <CreditCard className="size-5 text-majorelle" />
            <span className="flex-1"><span className="block text-[14px] font-semibold">{tr("Bank card •• 4821")}</span><span className="block text-[12px] text-ink-soft">{tr("Any Moroccan bank · through the HPS switch")}</span></span>
            <Check className="size-4 text-majorelle" />
          </div>
          <PrimaryButton className="mt-4" onClick={go} disabled={busy}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}  {tr("Add")} {dhs(amount)}</PrimaryButton>
        </>
      )}
    </Sheet>
  );
}

function ReceiptSheet({ s, entryId, onClose, canEmail, onAddEmail }: { s: LiveState; entryId: string | null; onClose: () => void; canEmail: boolean; onAddEmail: () => void }) {
  const tr = useT();
  const e = s.entries.find((x) => x.id === entryId);
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  useEffect(() => setPreview(null), [entryId]);
  const email = async () => {
    if (!canEmail) return onAddEmail();
    setSending(true);
    const r = await api<{ sentTo: string; preview?: Preview }>("/api/receipts/email", { entryId });
    setSending(false);
    if (r.ok) { toast(tr("Receipt sent to {v0}", { v0: r.sentTo }), "ok"); setPreview(r.preview ?? null); } else toast(r.error ?? "Couldn't send", "err");
  };
  return (
    <Sheet open={!!e} onClose={onClose} title={e?.kind === "credit" ? tr("Receipt") : e?.kind === "topup" ? tr("Wallet top-up") : tr("Payment")}>
      {e && <Receipt s={s} e={e} />}
      {e && e.kind === "credit" && (
        <button onClick={email} disabled={sending} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-paper-3 py-3.5 text-[14px] font-semibold">{sending ? <LoaderCircle className="size-4 animate-spin" /> : <Mail className="size-4" />} {canEmail ? tr("Email me this receipt") : tr("Add your email to get receipts")}</button>
      )}
      {preview && <PreviewBubble p={preview} />}
    </Sheet>
  );
}

/** Small burst of brand-coloured dots around a check: success moments. */
export function Celebrate() {
  const tr = useT();
  const dots = Array.from({ length: 14 }, (_, i) => i);
  const colors = ["#5b4bff", "#14cc9e", "#ffb020", "#f04438", "#8b7fff"];
  return (
    <span className="relative grid size-20 place-items-center">
      {dots.map((i) => {
        const a = (i / dots.length) * Math.PI * 2;
        return (
          <motion.span key={i} aria-hidden className="absolute size-2 rounded-full" style={{ background: colors[i % colors.length] }}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }} animate={{ x: Math.cos(a) * 64, y: Math.sin(a) * 64, opacity: 0, scale: 0.4 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.1 }} />
        );
      })}
      <motion.span initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 18 }} className="grid size-20 place-items-center rounded-full bg-mint text-white shadow-[0_16px_30px_-12px_rgb(20_204_158/0.7)]">
        <Check className="size-10" strokeWidth={3} />
      </motion.span>
    </span>
  );
}

/* ------------------------------- Sign ------------------------------ */

function SignSheet({ s, entryId, onClose }: { s: LiveState; entryId: string | null; onClose: () => void }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const e: Entry | undefined = s.entries.find((x) => x.id === entryId);
  const c = e ? s.customers.find((x) => x.id === e.customerId) : undefined;
  const [method, setMethod] = useState<SignMethod>("pin");
  const [bioOk, setBioOk] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<SignMethod | null>(null);

  useEffect(() => { biometricAvailable().then((ok) => { setBioOk(ok); if (ok) setMethod("fingerprint"); }); }, []);
  useEffect(() => { if (entryId) { setPin(""); setDone(null); } }, [entryId]);

  const sign = async (m: SignMethod, p?: string) => {
    if (!e || !c) return;
    setBusy(true);
    if (m === "fingerprint") {
      const ok = await verifyBiometric(c.id, c.name);
      if (!ok) { setBusy(false); toast(tr("Fingerprint not confirmed. Try again or use your PIN."), "err"); return; }
    }
    const r = await live.send({ type: "sign", entryId: e.id, method: m, pin: p });
    setBusy(false);
    if (r.ok) { setDone(m); window.setTimeout(onClose, 1600); }
    else { toast(r.error ?? "Couldn't sign", "err"); setPin(""); }
  };
  useEffect(() => { if (pin.length === 4) sign("pin", pin); }, [pin]); // eslint-disable-line react-hooks/exhaustive-deps

  const reject = async () => {
    if (!e) return;
    const r = await live.send({ type: "reject", entryId: e.id });
    toast(r.ok ? tr("Refused. {v0} has been told.", { v0: s.merchant.first }) : r.error ?? "Error", r.ok ? "warn" : "err");
    onClose();
  };

  return (
    <Sheet open={!!e} onClose={onClose} title={done ? undefined : tr("{v0} added a line", { v0: s.merchant.name })}>
      {!e || !c ? null : done || e.status === "signed" ? (
        <div className="flex flex-col items-center py-6 text-center">
          <Celebrate />
          <p className="mt-4 font-serif text-[30px]">{tr("Signed")}</p>
          <p className="text-[14px] text-ink-soft">{tr("By {v0}. You and {v1} now hold the same copy.", { v0: tr(done ?? e.signedWith ?? "PIN"), v1: s.merchant.first })}</p>
        </div>
      ) : (
        <>
          <p className="text-[14px] font-medium">{tr("Check every item. Only sign if this is what you took.")}</p>
          <div className="mt-3"><Receipt s={s} e={e} compact /></div>
          <p className="mt-2 text-center text-[12px] text-ink-soft">{tr("Your tab becomes")} <b className="tnum text-ink">{dhs(balanceOf(s, c.id) + e.amount)}</b>  {tr("after signing")}</p>
          <div className="mt-4 grid grid-cols-3 rounded-2xl bg-paper-3 p-1 text-[12px] font-semibold" role="tablist">
            {([["fingerprint", "Fingerprint", Fingerprint], ["pin", "PIN", KeyRound], ["sms", "Basic phone", MessageSquareText]] as const).map(([m, label, Icon]) => (
              <button key={m} role="tab" aria-selected={method === m} onClick={() => { setMethod(m); setPin(""); }} className={cn("flex items-center justify-center gap-1.5 rounded-xl py-2", method === m ? "bg-paper-2 text-ink shadow-[0_1px_3px_oklch(0.2_0.03_272/0.12)]" : "text-ink-soft")}>
                <Icon className="size-3.5" />{tr(label)}
              </button>
            ))}
          </div>
          {method === "fingerprint" && (
            <div className="mt-4">
              <PrimaryButton onClick={() => sign("fingerprint")} disabled={!bioOk || busy}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Fingerprint className="size-5" />}  {tr("Sign with fingerprint")}</PrimaryButton>
              <p className="mt-2 text-center text-[12px] text-ink-soft">{bioOk ? tr("Your fingerprint never leaves your phone. Dafter only receives yes or no.") : tr("This device or connection can't do a fingerprint check (it needs HTTPS). Use your PIN.")}</p>
            </div>
          )}
          {method === "pin" && <><PinPad value={pin} onChange={setPin} disabled={busy} /><p className="mt-2 text-center text-[12px] text-ink-soft">{tr("Demo PIN: 1234")}</p></>}
          {method === "sms" && (
            <div className="mt-4">
              <div className="rounded-[14px] border-[3px] border-ink/80 bg-[oklch(0.86_0.05_130)] p-3 font-mono text-[12px] leading-snug text-[oklch(0.25_0.04_130)]">
                {tr("SMS · DAFTER")}<br />{s.merchant.first}  {tr("added")} {dhs(e.amount)}{e.items ? tr(" ({v0})", { v0: e.items }) : ""}{tr(". New total")} {dhs(balanceOf(s, c.id) + e.amount)}.<br />{tr("Reply 1 = OK · 2 = Not mine")}</div>
              <div className="mt-3 grid grid-cols-[1fr_2fr] gap-2">
                <GhostButton onClick={reject}>{tr("Reply 2")}</GhostButton>
                <PrimaryButton onClick={() => sign("sms")} disabled={busy}><MessageSquareText className="size-4" />  {tr("Reply 1")}</PrimaryButton>
              </div>
            </div>
          )}
          {method !== "sms" && <button onClick={reject} className="mt-4 w-full text-center text-[14px] font-semibold text-stamp-deep">{tr("Not mine, refuse this line")}</button>}
        </>
      )}
    </Sheet>
  );
}

/* -------------------------------- Pay ------------------------------ */

function Pay({ s, id, locked, offline, cards, onAddCard }: { s: LiveState; id: string; locked: boolean; offline: boolean; cards: Card[]; onAddCard: () => void }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const c = s.customers.find((x) => x.id === id)!;
  const owed = balanceOf(s, id);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<string>("card:default");
  const [phase, setPhase] = useState<"form" | "processing" | "done">("form");
  const [paid, setPaid] = useState(0);
  const amt = parseFloat(amount.replace(",", "."));
  const viaWallet = method === "wallet";
  const short = viaWallet && amt > c.wallet;
  const pay = async () => {
    setPhase("processing");
    await new Promise((r) => setTimeout(r, 900));
    const r = await live.send({ type: "pay", id: newId("p"), customerId: id, amount: amt, method: viaWallet ? "wallet" : "qr" });
    if (r.ok) { setPaid(amt); setPhase("done"); setAmount(""); }
    else { setPhase("form"); toast(r.error ?? "Payment refused", "err"); }
  };

  if (phase !== "form") {
    const steps = viaWallet ? ["Paid from your Dafter wallet", `Tab updated for you and ${s.merchant.first}`, offline ? "Queued: settles when you're back online" : `Settled to ${s.merchant.first} instantly`]
      : ["Card tokenised on this device", "Authorised through the HPS switch", `Tab updated for you and ${s.merchant.first}`, offline ? "Queued: settles when you're back online" : `Settled to ${s.merchant.first} instantly`];
    return (
      <div className="relative mx-auto flex max-w-md flex-col items-center py-8 text-center">
        {phase === "done" && <CoinBurst play={1} />}
        {phase === "done" ? <Celebrate /> : <span className="grid size-20 place-items-center rounded-full bg-paper-2"><LoaderCircle className="size-8 animate-spin text-majorelle-bright" /></span>}
        <p className="mt-5 text-[34px] font-semibold tracking-[-0.05em]">{phase === "done" ? tr("Paid {v0}", { v0: dhs(paid) }) : tr("Paying…")}</p>
        <p className="text-[14px] text-ink-soft">{tr(s.merchant.name)}</p>
        <ol className="mt-6 w-full space-y-3 text-start">
          {steps.map((t, i) => (
            <motion.li key={t} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.15, duration: 0.3, ease }} className="flex items-center gap-3 rounded-2xl bg-paper-2 px-4 py-3 text-[14px]">
              <span className={cn("grid size-6 place-items-center rounded-full", phase === "done" || i === 0 ? "bg-mint text-[#06281f]" : "bg-paper-3")}>{(phase === "done" || i === 0) && <Check className="size-3.5" strokeWidth={3} />}</span>{tr(t)}
            </motion.li>
          ))}
        </ol>
        {phase === "done" && <PrimaryButton className="mt-6" onClick={() => setPhase("form")}>{tr("Done")}</PrimaryButton>}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-[#8a7bff] to-[#5b4bff] text-white shadow-[0_12px_24px_-12px_rgb(122_106_255/0.9)]"><Store className="size-6" /></span>
        <div><p className="text-[13px] text-ink-soft">{tr("Paying")}</p><h1 className="text-[22px] font-semibold tracking-[-0.03em]">{tr(s.merchant.name)}</h1></div>
      </div>

      <section className="relative mt-5 overflow-hidden rounded-[28px] bg-paper-2 px-5 pb-5 pt-6 text-center">
        <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 size-64 -translate-x-1/2 rounded-full bg-majorelle/25 blur-3xl" />
        <p className="relative text-[13px] text-ink-soft">{owed > 0 ? <>{tr("You owe")} <b className="tnum text-ink">{dhs(owed)}</b></> : tr("Your tab is settled")}</p>
        <label className="relative mt-2 flex items-baseline justify-center gap-2">
          <input aria-label={tr("Amount in dirhams")} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} placeholder={tr("0")} className="w-[6ch] max-w-full bg-transparent text-center text-[64px] font-semibold leading-none tracking-[-0.05em] outline-none placeholder:text-ink-soft/40" />
          <span className="text-[24px] font-semibold text-ink-soft">{tr("DH")}</span>
        </label>
        <div className="relative mt-4 flex flex-wrap justify-center gap-2">
          {[50, 100, 200].filter((v) => v < owed).map((v) => <button key={v} onClick={() => setAmount(String(v))} className={cn("tnum rounded-full px-4 py-2 text-[14px] font-semibold transition-colors", amt === v ? "bg-majorelle text-white" : "bg-paper-3")}>{tr("{v0} DH", { v0: v })}</button>)}
          {owed > 0 && <button onClick={() => setAmount(owed.toFixed(2))} className={cn("rounded-full px-4 py-2 text-[14px] font-semibold transition-colors", Math.abs(amt - owed) < 0.005 ? "bg-majorelle text-white" : "bg-paper-3")}>{tr("Whole tab")}</button>}
        </div>
      </section>

      <h2 className="mt-6 text-[15px] font-semibold">{tr("Pay with")}</h2>
      <div className="mt-2 space-y-2">
        {[{ key: "card:default", t: "Bank card •• 4821", d: "Any Moroccan bank · via the HPS switch", icon: CreditCard }, ...cards.map((k) => ({ key: `card:${k.id}`, t: `${brandLabel(k.brand)} •• ${k.last4}`, d: `Verified card · expires ${k.exp}`, icon: CreditCard })), { key: "wallet", t: "Dafter wallet", d: locked ? "Locked after a blocked attack" : `Balance ${dhs(c.wallet)}`, icon: Wallet }].map((m) => {
          const on = method === m.key;
          const disabled = m.key === "wallet" && locked;
          return (
            <button key={m.key} disabled={disabled} onClick={() => setMethod(m.key)} className={cn("flex w-full items-center gap-3 rounded-[20px] border p-4 text-start transition-colors disabled:opacity-50", on ? "border-majorelle bg-majorelle-soft" : "border-rule bg-paper-2")}>
              <span className={cn("grid size-10 place-items-center rounded-xl", on ? "bg-majorelle text-white" : "bg-paper-3 text-majorelle-bright")}><m.icon className="size-5" /></span>
              <span className="flex-1"><span className="block text-[15px] font-semibold">{tr(m.t)}</span><span className="block text-[12px] text-ink-soft">{tr(m.d)}</span></span>
              <span className={cn("size-5 rounded-full border-2 transition-all", on ? "border-[6px] border-majorelle" : "border-rule")} />
            </button>
          );
        })}
        <button onClick={onAddCard} className="flex w-full items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-rule py-3.5 text-[14px] font-semibold text-ink-soft hover:border-majorelle hover:text-majorelle-bright"><Plus className="size-4" />  {tr("Add a bank card")}</button>
      </div>
      {short && <p className="mt-3 rounded-2xl bg-saffron-soft px-4 py-3 text-[13px] text-saffron-deep">{tr("Your wallet has")} {dhs(c.wallet)}{tr(". Top up or pay by card.")}</p>}
      <PrimaryButton className="mt-5" onClick={pay} disabled={!(amt > 0) || owed <= 0 || short}>{amt > 0 ? tr("Pay {v0}", { v0: dhs(amt) }) : tr("Enter an amount")}</PrimaryButton>
      {offline && <p className="mt-2 text-center text-[12px] text-saffron-deep">{tr("You're offline. Payments up to 500 DH are queued and settle when you reconnect.")}</p>}
    </div>
  );
}

/* ------------------------------- Pass ------------------------------ */

function Pass({ s, id, onLogout }: { s: LiveState; id: string; onLogout: () => void }) {
  const tr = useT();
  const c = s.customers.find((x) => x.id === id)!;
  const mine = s.entries.filter((e) => e.customerId === id);
  const signed = mine.filter((e) => e.kind === "credit" && e.status === "signed").length;
  const decided = mine.filter((e) => e.kind === "credit" && (e.status === "signed" || e.status === "rejected")).length;
  const repaid = mine.filter((e) => e.kind === "payment").reduce((a, e) => a + e.amount, 0);
  const score = Math.min(850, 520 + signed * 18 + Math.min(120, Math.round(repaid / 10)));
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="font-serif text-[38px] leading-none">{tr("Dafter Pass")}</h1>
      <p className="mt-1 text-[14px] text-ink-soft">{tr("Your shop tabs, turned into a credit history you own.")}</p>
      <div className="relative isolate mt-6 overflow-hidden rounded-[28px] bg-majorelle bg-[radial-gradient(ellipse_at_top_right,oklch(0.68_0.17_274),transparent_65%)] p-5 text-white shadow-[0_24px_40px_-24px_oklch(0.52_0.21_274/0.65)] sm:p-7">
        <ShopPhoto name="counter-notebook" className="-z-10 opacity-20 mix-blend-luminosity" />
        <Mark className="pointer-events-none absolute -right-5 -top-4 -z-10 size-52 -rotate-12 text-white/10" />
        <div className="flex items-start justify-between gap-3">
          <div><p className="text-[15px] font-semibold">{tr(c.name)}</p><p className="mt-1 font-mono text-[12px] text-white/75">{c.phone}</p></div>
          <BadgeCheck className="size-6 shrink-0 text-white/80" />
        </div>
        <p className="mt-7 text-[12px] font-medium text-white/75">{tr("Personal score")}</p>
        <p className="mt-1 font-serif text-[76px] leading-none tracking-[-0.025em]">{score}<span className="ms-2 font-sans text-[13px] tracking-normal text-white/65">/ 850</span></p>
        <p className="mt-2 text-[12px] text-white/75">{tr("Updates with every signed line")}</p>
        <div className="mt-6 grid grid-cols-3 divide-x divide-white/20 border-t border-white/20 pt-4 text-[11px]">
          {[[`${signed}`, "lines signed"], [decided ? `${Math.round((signed / decided) * 100)}%` : "—", "co-signed"], [`${Math.round(repaid)}`, "DH repaid"]].map(([a, b]) => (
            <div key={b} className="px-3 first:ps-0 last:pe-0"><p className="tnum text-[19px] font-semibold">{tr(a)}</p><p className="mt-1 text-white/75">{tr(b)}</p></div>
          ))}
        </div>
      </div>
      <div className="mt-4 flex items-center gap-4 rounded-[22px] bg-paper-2 p-4 shadow-[0_1px_0_var(--color-rule)]">
        <RealQR value={`dafter-pass:${c.id}:${score}`} size={86} className="shrink-0" />
        <p className="text-[13px] text-ink-soft">{tr("Share your Pass with a lender for")} <span className="font-semibold text-ink">{tr("24 hours")}</span>{tr(". They see your score and totals, never your shopping list.")}</p>
      </div>
      <button onClick={onLogout} className="mt-6 flex items-center gap-2 text-[14px] font-semibold text-ink-soft"><LogOut className="size-4" />  {tr("Switch customer")}</button>
    </div>
  );
}
