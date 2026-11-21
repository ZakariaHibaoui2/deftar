"use client";

import { digitsOnly, latinDigits, parseAmount } from "@/lib/digits";
import { useT, useLang } from "@/lib/i18n";

import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Check, Clock, House, LoaderCircle, Plus, QrCode, Search, Send, ShieldCheck, Smartphone, Sprout, Truck, UserPlus, Wallet, X, Banknote, TrendingUp, ReceiptText, ShoppingBasket } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { fmtNum, money } from "@/lib/money";
import { Avatar } from "@/components/dafter/ui";
import { newId, useLive } from "@/lib/live/client";
import {
  balanceOf, digitalToday, linesTotal, oldestOpenDays, OFFER_THRESHOLD, pendingOf, scoreCoach, scoreOf, totalOwed, walletBalance,
  type Entry, type LiveState, type ReceiptLine, type Checkout,
} from "@/lib/live/model";
import { liftHero, landHero } from "./hero-flight";
import { tabTransition, tabVariants, useTabDirection } from "./kit";
import { ActionButton, AppShell, ConnectionPill, DotMoney, FieldHint, Skeleton, Tilt3D, ease, Field, inputCls, PrimaryButton, RealQR, Rise, ScreenHead, useAction, useRelTime, Sheet, ToastProvider, useNow, useToast } from "./kit";
import { checkContact } from "@/lib/contact-check";
import { useBaseUrl } from "./use-base-url";
import { useRequireRole } from "./login";
import { logout, api, useBackButtonLogout } from "./auth-client";
import { DeleteAccount } from "./delete-account";
import { DemoCard } from "./demo-card";
import { SecurityCard } from "./security-card";
import { CheckoutQR } from "./checkout";
import { ElderOtpPanel, type CodePreview } from "./elder-otp";
import { TransactionDatabase } from "./transactions";
import { DotMatrix, fx, Mascot, SnowGlobe } from "./fx2";
import { AutoRemind } from "./notify-settings";
import { ProductPhoto, ShopPhoto } from "./shop-photo";
import { OwnerItems } from "./items";
import { LoopVideo, MEDIA } from "./media";
import { WithdrawSheet } from "./withdraw";
import { TrustAgentCard, TrustWarning } from "./trust-agent";

type TabId = "today" | "book" | "items" | "collect" | "grow" | "transactions";
const dhs = (n: number) => money(n);
const SOURCE: Record<string, string> = { qr: "QR · bank card", tap: "tap on phone", cash: "cash", wallet: "wallet", manual: "typed" };

export function MerchantLive() {
  return (
    <ToastProvider>
      <Merchant />
    </ToastProvider>
  );
}

function Merchant() {
  useBackButtonLogout("staff");
  const tr = useT();
  const allowed = useRequireRole("shop");
  const live = useLive();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>("today");
  const [adding, setAdding] = useState<{ customerId?: string; instant?: boolean } | null>(null);
  const [openCustomer, setOpenCustomer] = useState<string | null>(null);
  const s = allowed ? live.state : null;

  // announce signatures / refusals / payments that arrive from other devices
  const seen = useRef<Map<string, Entry["status"]>>(new Map());
  const seenConfirm = useRef<Map<string, Entry["confirm"]>>(new Map());
  useEffect(() => {
    if (!s) return;
    const first = seen.current.size === 0;
    for (const e of s.entries) {
      const was = seenConfirm.current.get(e.id);
      if (!first && was === "waiting" && e.confirm !== was) {
        const who = tr(s.customers.find((c) => c.id === e.customerId)?.name.split(" ")[0] ?? "Customer");
        if (e.confirm === "confirmed") { toast(tr("{v0} confirmed the cash payment of {v1} ✓", { v0: who, v1: dhs(e.amount) }), "ok"); fx.react("happy"); }
        else toast(tr("{v0} says the cash payment of {v1} isn't right", { v0: who, v1: dhs(e.amount) }), "warn");
      }
      seenConfirm.current.set(e.id, e.confirm);
      const prev = seen.current.get(e.id);
      if (!first && prev !== e.status) {
        const who = tr(s.customers.find((c) => c.id === e.customerId)?.name.split(" ")[0] ?? "Customer");
        if (e.kind === "credit" && prev === "pending" && e.status === "signed") { toast(tr("{v0} signed {v1} ✓", { v0: who, v1: dhs(e.amount) }), "ok"); fx.burst("success"); fx.react("happy"); }
        if (e.kind === "credit" && e.status === "rejected" && prev !== "pending_elder_otp") { toast(tr("{v0} refused a {v1} line", { v0: who, v1: dhs(e.amount) }), "warn"); fx.react("sad"); }
        if (e.kind === "payment" && prev === undefined && e.source !== "cash") { toast(tr("{v0} paid {v1} by {v2}", { v0: who, v1: dhs(e.amount), v2: e.source.toUpperCase() }), "ok"); fx.burst("coins"); fx.react("happy"); }
      }
      seen.current.set(e.id, e.status);
    }
  }, [s, toast, tr]);

  const pendingCount = s ? s.entries.filter((e) => e.status === "pending").length : 0;
  const { dir: pageDir } = useLang();
  const tabDir = useTabDirection(["today", "book", "items", "collect", "grow", "transactions"] as const, tab) * (pageDir === "rtl" ? -1 : 1);
  const tabs = [
    { id: "today" as const, label: tr("Today"), icon: House },
    { id: "book" as const, label: tr("Karné"), icon: BookOpen, badge: pendingCount },
    { id: "items" as const, label: tr("My items"), short: tr("Items"), icon: ShoppingBasket },
    { id: "collect" as const, label: tr("Collect"), icon: QrCode },
    { id: "grow" as const, label: tr("Grow"), short: tr("Growth"), icon: Sprout },
    { id: "transactions" as const, label: tr("Transactions"), short: tr("History"), icon: ReceiptText },
  ];

  return (
    <AppShell
      wide tabs={tabs} tab={tab} onTab={setTab} title={`${tr("Shop app")}${s?.merchant.name ? ` · ${s.merchant.name}` : ""}`} onLogout={() => logout("staff")}
      status={<ConnectionPill connected={live.connected} offline={live.offline} queued={live.queued} onToggle={() => live.setForcedOffline(!live.forcedOffline)} />}
    >
      {!s ? (
        <Loading />
      ) : (
        <AnimatePresence mode="wait" initial={false} custom={tabDir}>
          <motion.div key={tab} custom={tabDir} variants={tabVariants} initial="enter" animate="center" exit="exit" transition={tabTransition}>
            {tab === "today" && <Today s={s} onOpen={setOpenCustomer} />}
            {tab === "book" && <Book s={s} onOpen={setOpenCustomer} onAdd={(id) => setAdding({ customerId: id })} />}
            {tab === "collect" && <Collect s={s} offline={live.offline} onCheckout={() => setAdding({ instant: true })} />}
            {tab === "items" && <OwnerItems s={s} />}
            {tab === "grow" && <Grow s={s} />}
            {tab === "transactions" && <TransactionDatabase embedded />}
          </motion.div>
        </AnimatePresence>
      )}
      {s && <AddCreditSheet s={s} open={!!adding} instant={adding?.instant} preset={adding?.customerId} onClose={() => setAdding(null)} />}
      {s && <CustomerSheet s={s} id={openCustomer} onClose={() => setOpenCustomer(null)} onAdd={(id) => { setOpenCustomer(null); setAdding({ customerId: id }); }} />}
    </AppShell>
  );
}

function Loading() {
  const tr = useT();
  return (
    <div aria-busy="true" aria-label={tr("Loading the karné")}>
      <Skeleton className="h-4 w-40" />
      <Skeleton className="mt-3 h-9 w-64" />
      <div className="mt-6 grid gap-3 sm:grid-cols-[1.4fr_1fr]">
        <Skeleton className="h-56 rounded-[30px] sm:row-span-2" />
        <Skeleton className="h-[106px] rounded-[24px]" />
        <Skeleton className="h-[106px] rounded-[24px]" />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-40 rounded-[26px]" />
        <Skeleton className="h-40 rounded-[26px]" />
      </div>
    </div>
  );
}

/* ------------------------------ Today ------------------------------ */

function Today({ s, onOpen }: { s: LiveState; onOpen: (id: string) => void }) {
  const tr = useT();
  const now = useNow();
  const { lang: uiLang } = useLang();
  const owed = totalOwed(s);
  const aging = [0, 0, 0];
  s.customers.forEach((c) => {
    const b = balanceOf(s, c.id);
    const d = oldestOpenDays(s, c.id, now);
    aging[d > 30 ? 2 : d > 7 ? 1 : 0] += b;
  });
  const digital = digitalToday(s, now);
  const takings = s.merchant.cashToday + digital;
  const [withdrawing, setWithdrawing] = useState(false);
  const date = new Date(now).toLocaleDateString(uiLang === "ar" ? "ar-MA-u-nu-latn" : uiLang === "fr" ? "fr-MA" : "en-GB", { weekday: "long", day: "numeric", month: "long" });
  return (
    <div>
      <ScreenHead kicker={<>{date} · {tr("Sbah lkhir,")} {tr(s.merchant.first)}</>} title={<span className="text-gradient">{tr(s.merchant.name)}</span>} />

      <div className="mt-6 grid grid-cols-2 gap-3 @min-[640px]:grid-cols-6">
        <Rise i={0} className="col-span-2 @min-[640px]:col-span-4">
          <Tilt3D max={6} round="rounded-[30px]" className="h-full">
            <section className="hero-majorelle relative h-full overflow-hidden rounded-[30px] p-5 text-white shadow-[0_34px_70px_-34px_rgb(91_75_255/0.95),inset_0_1px_0_rgb(255_255_255/0.3)] sm:p-6">
              <ShopPhoto name="hf/web/hero-hanout-night-sm" className="opacity-[0.22] mix-blend-luminosity" />
              <span aria-hidden className="zellige pointer-events-none absolute inset-0 opacity-[0.1]" />
              <div className="relative flex items-center justify-between gap-3">
                <p className="text-[13px] text-white/80">{tr("Owed to you · {v0} neighbours", { v0: s.customers.filter((c) => balanceOf(s, c.id) > 0).length })}</p>
                <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold backdrop-blur"><span className="size-1.5 animate-pulse rounded-full bg-[#5cf0c8]" />{tr("Karné · live")}</span>
              </div>
              <DotMoney value={owed} className="relative mt-4 text-[44px]" color="#ffffff" />
              <div className="relative mt-6 flex h-2.5 gap-1 overflow-hidden rounded-full" aria-hidden>
                {aging.map((v, i) => <motion.span key={i} layout transition={{ duration: 0.6, ease }} style={{ flexGrow: Math.max(v, 0.001) }} className={cn("rounded-full", i === 0 && "bg-[#5cf0c8]", i === 1 && "bg-[#ffb020]", i === 2 && "bg-[#ff5a4e]")} />)}
              </div>
              <dl className="relative mt-3 grid grid-cols-3 gap-2 text-[12px]">
                {(["Under 7 days", "7–30 days", "Over 30 days"] as const).map((l, i) => (
                  <div key={l} className="min-w-0">
                    <dt className="flex items-center gap-1.5 truncate text-white/75"><span className={cn("size-1.5 shrink-0 rounded-full", i === 0 ? "bg-[#5cf0c8]" : i === 1 ? "bg-[#ffb020]" : "bg-[#ff5a4e]")} />{tr(l)}</dt>
                    <dd className="tnum mt-0.5 text-[14px] font-semibold text-white">{money(aging[i], 0)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </Tilt3D>
        </Rise>
        <div className="col-span-2 grid grid-cols-2 gap-3 @min-[640px]:col-span-2 @min-[640px]:grid-cols-1">
          <Rise i={1}><Kpi icon={<Banknote className="size-4" />} tone="text-[#ffcc6b] bg-saffron-soft" label={tr("Takings today")} value={takings} note={tr("{v0}% digital", { v0: takings ? Math.round((digital / takings) * 100) : 0 })} /></Rise>
          <Rise i={2}><Kpi icon={<Wallet className="size-4" />} tone="text-[#5cf0c8] bg-mint-soft" label={tr("Deftar wallet")} value={walletBalance(s)} note={tr("Tap to withdraw")} onClick={() => setWithdrawing(true)} /></Rise>
        </div>

        <Attention s={s} now={now} onOpen={onOpen} />
        <WeekFlow s={s} now={now} />
      </div>
      <WithdrawSheet s={s} open={withdrawing} onClose={() => setWithdrawing(false)} />
    </div>
  );
}

function Kpi({ label, value, note, icon, tone, onClick }: { label: string; value: number; note: string; icon: React.ReactNode; tone: string; onClick?: () => void }) {
  const body = (
    <>
      <p className="flex items-center gap-2 text-[13px] text-ink-soft"><span className={cn("grid size-7 place-items-center rounded-xl", tone)}>{icon}</span>{label}</p>
      <DotMoney value={value} digits={0} className="mt-3 text-[22px]" />
      <p className={cn("mt-1.5 text-[12px]", onClick ? "font-semibold text-mint-deep" : "text-ink-soft")}>{note}</p>
    </>
  );
  return onClick
    ? <button onClick={onClick} className="glass press block h-full w-full rounded-[24px] p-4 text-start sm:p-5">{body}</button>
    : <div className="glass h-full rounded-[24px] p-4 sm:p-5">{body}</div>;
}

/** What the shopkeeper should act on now: unsigned lines and debts older than 30 days. */
function Attention({ s, now, onOpen }: { s: LiveState; now: number; onOpen: (id: string) => void }) {
  const tr = useT();
  const relTime = useRelTime();
  const pending = s.entries.filter((e) => e.status === "pending" || e.confirm === "disputed");
  const late = s.customers.filter((c) => balanceOf(s, c.id) > 0 && oldestOpenDays(s, c.id, now) > 30);
  return (
    <section className="glass col-span-2 rounded-[26px] p-5 @min-[640px]:col-span-3">
      <div className="flex items-baseline justify-between"><h2 className="text-[15px] font-semibold">{tr("Needs attention")}</h2><span className="tnum grid min-w-6 place-items-center rounded-full bg-white/10 px-1.5 text-[12px] font-semibold">{pending.length + late.length}</span></div>
      {pending.length + late.length === 0 ? (
        <p className="mt-6 flex items-center gap-2 text-[14px] text-ink-soft"><Check className="size-4 text-mint-deep" />{tr("All lines signed and nothing overdue.")}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {pending.map((e) => {
            const c = s.customers.find((x) => x.id === e.customerId)!;
            return (
              <li key={e.id}>
                {e.confirm === "disputed" ? (
                  <button onClick={() => onOpen(c.id)} className="press flex w-full items-center gap-3 rounded-2xl border border-stamp/25 bg-stamp-soft px-3 py-2.5 text-start">
                    <X className="size-4 shrink-0 text-stamp-deep" />
                    <span className="min-w-0 flex-1 truncate text-[13px]">{tr("{v0} says the cash payment of {v1} isn't right", { v0: tr(c.name.split(" ")[0]), v1: dhs(e.amount) })}</span>
                    <span className="shrink-0 text-[12px] text-ink-soft">{relTime(e.createdAt, now)}</span>
                  </button>
                ) : (
                <button onClick={() => onOpen(c.id)} className="press flex w-full items-center gap-3 rounded-2xl border border-saffron/25 bg-saffron-soft px-3 py-2.5 text-start">
                  <LoaderCircle className="size-4 shrink-0 animate-spin text-saffron-deep" />
                  <span className="min-w-0 flex-1 truncate text-[13px]"><b className="font-semibold">{tr(c.name.split(" ")[0])}</b> {tr("hasn't signed")} <span className="tnum">{dhs(e.amount)}</span> {tr("yet")}</span>
                  <span className="shrink-0 text-[12px] text-ink-soft">{relTime(e.createdAt, now)}</span>
                </button>
                )}
              </li>
            );
          })}
          {late.map((c) => {
            const b = balanceOf(s, c.id);
            const msg = tr("Salam {name}, this is {shop}. Your tab is {amount}. You can pay any time by scanning our Deftar QR code. Shukran!", { name: c.name.split(" ")[0], shop: s.merchant.name, amount: dhs(b) });
            return (
              <li key={c.id} className="flex items-center gap-3 rounded-2xl border border-stamp/25 bg-stamp-soft px-3 py-2.5">
                <Clock className="size-4 shrink-0 text-stamp-deep" />
                <button onClick={() => onOpen(c.id)} className="min-w-0 flex-1 truncate text-start text-[13px]"><b className="font-semibold">{tr(c.name)}</b> · <span className="tnum">{dhs(b)}</span> · {oldestOpenDays(s, c.id, now)} {tr("days")}</button>
                <a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" onClick={() => fx.react("happy")} className="press flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-stamp-deep"><Send className="size-3 rtl:-scale-x-100" />{tr("Remind")}</a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Credit given vs repayments received, last 7 days, from the live ledger. */
function WeekFlow({ s, now }: { s: LiveState; now: number }) {
  const tr = useT();
  const { lang } = useLang();
  const day = 86400e3;
  const start = now - (now % day) - 6 * day;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d0 = start + i * day;
    const inDay = s.entries.filter((e) => e.createdAt >= d0 && e.createdAt < d0 + day && e.status !== "rejected");
    return {
      label: new Date(d0).toLocaleDateString(lang === "ar" ? "ar-MA" : lang === "fr" ? "fr-MA" : "en-GB", { weekday: "narrow" }),
      credit: inDay.filter((e) => e.kind === "credit").reduce((a, e) => a + e.amount, 0),
      paid: inDay.filter((e) => e.kind === "payment").reduce((a, e) => a + e.amount, 0),
    };
  });
  const max = Math.max(1, ...days.flatMap((d) => [d.credit, d.paid]));
  const tc = days.reduce((a, d) => a + d.credit, 0);
  const tp = days.reduce((a, d) => a + d.paid, 0);
  return (
    <section className="glass col-span-2 rounded-[26px] p-5 @min-[640px]:col-span-3">
      <div className="flex items-baseline justify-between"><h2 className="text-[15px] font-semibold">{tr("Last 7 days")}</h2><span className="flex items-center gap-1.5 text-[12px] text-ink-soft"><TrendingUp className="size-3.5 text-mint" />{tr("Live")}</span></div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[12px]">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-saffron" />{tr("Credit given")} <b className="tnum">{money(tc, 0)}</b></span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-mint" />{tr("Repaid")} <b className="tnum">{money(tp, 0)}</b></span>
      </div>
      <div dir="ltr" className="mt-4 grid h-28 grid-cols-7 items-end gap-2" role="img" aria-label={tr("Last 7 days: {v0} DH credit given, {v1} DH repaid", { v0: Math.round(tc), v1: Math.round(tp) })}>
        {days.map((d, i) => (
          <div key={i} className="flex h-full flex-col items-center justify-end gap-1.5">
            <div className="flex h-full w-full items-end justify-center gap-[3px]">
              <motion.span initial={{ height: 0 }} animate={{ height: `${(d.credit / max) * 100}%` }} transition={{ duration: 0.7, ease, delay: i * 0.03 }} className="w-2.5 rounded-t-md bg-gradient-to-t from-[#ff8a3d] to-[#ffcf5a] sm:w-3" />
              <motion.span initial={{ height: 0 }} animate={{ height: `${(d.paid / max) * 100}%` }} transition={{ duration: 0.7, ease, delay: i * 0.03 }} className="w-2.5 rounded-t-md bg-gradient-to-t from-[#0fa98a] to-[#5cf0c8] sm:w-3" />
            </div>
            <span className={cn("text-[11px]", i === 6 ? "font-semibold text-ink" : "text-ink-soft")}>{tr(d.label)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function StatusChip({ e }: { e: Entry }) {
  const tr = useT();
  const map: Record<Entry["status"], { t: string; c: string; i: React.ReactNode }> = {
    pending: { t: "Awaiting signature", c: "text-saffron-deep", i: <LoaderCircle className="size-3 animate-spin" /> },
    signed: { t: e.confirmedBy === "WHATSAPP_VISUAL_PIN" ? "Confirmed · WhatsApp PIN" : e.signedWith ? tr("Signed · {method}", { method: tr(e.signedWith) }) : "Co-signed", c: "text-majorelle-bright", i: <Check className="size-3" /> },
    rejected: { t: "Refused", c: "text-stamp-deep", i: <X className="size-3" /> },
    settled: { t: "Settled", c: "text-mint-deep", i: <Check className="size-3" /> },
    queued: { t: "Offline · queued", c: "text-ink-soft", i: <Clock className="size-3" /> },
    pending_elder_otp: { t: e.counterChannel === "whatsapp" ? "Waiting for the WhatsApp PIN" : "Waiting for the elder's SMS code", c: "text-saffron-deep", i: <LoaderCircle className="size-3 animate-spin" /> },
    expired: { t: "Expired", c: "text-stamp-deep", i: <X className="size-3" /> },
  };
  // a cash repayment shows whether the customer confirmed it
  const cash = { waiting: { t: "Waiting for the customer to confirm", c: "text-saffron-deep", i: <LoaderCircle className="size-3 animate-spin" /> }, confirmed: { t: "Confirmed by the customer", c: "text-majorelle-bright", i: <Check className="size-3" /> }, disputed: { t: "The customer says this isn't right", c: "text-stamp-deep", i: <X className="size-3" /> } };
  const m = e.confirm && e.status !== "queued" ? cash[e.confirm] : map[e.status];
  return <span className={cn("mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium", m.c)}>{m.i}{tr(m.t)}</span>;
}

export const initials = (n: string) => n.replace(/^(Mme|M\.)\s+/i, "").split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

/* ------------------------------ Karné ------------------------------ */

function Book({ s, onOpen, onAdd }: { s: LiveState; onOpen: (id: string) => void; onAdd: (id?: string) => void }) {
  const tr = useT();
  const now = useNow();
  const [q, setQ] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const list = s.customers.filter((c) => c.name.toLowerCase().includes(q.toLowerCase())).sort((a, b) => balanceOf(s, b.id) - balanceOf(s, a.id));
  const owing = list.filter((c) => balanceOf(s, c.id) > 0 || pendingOf(s, c.id).length);
  const settled = list.filter((c) => !owing.includes(c));
  return (
    <div>
      <ScreenHead title={tr("Karné")} kicker={tr("Every line counts only once the customer co-signs it.")}>
        {s.customers.length > 0 && <div className="flex gap-2">
          <button onClick={() => setNewOpen(true)} className="press flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 py-2.5 text-[14px] font-semibold"><UserPlus className="size-4" />{tr("New customer")}</button>
          <button onClick={() => onAdd()} className="press hidden items-center gap-2 rounded-full bg-gradient-to-b from-[#7d6dff] to-[#4a39f2] px-4 py-2.5 text-[14px] font-semibold text-white shadow-[0_12px_26px_-12px_rgb(91_75_255/0.9)] md:flex"><Plus className="size-4" />{tr("Add credit")}</button>
        </div>}
      </ScreenHead>
      {s.customers.length > 0 && <label className="mt-5 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 text-ink-soft transition-shadow focus-within:border-majorelle-bright/70 focus-within:ring-4 focus-within:ring-majorelle/25">
        <Search className="size-4" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search a neighbour")} className="w-full bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-soft/70" />
      </label>}
      {owing.length > 0 && <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft">{tr("Owing · {v0}", { v0: owing.length })}</p>}
      <ul className="mt-2 grid gap-2 @min-[620px]:grid-cols-2 @min-[940px]:grid-cols-3">
        {owing.map((c, idx) => {
          const b = balanceOf(s, c.id);
          const pend = pendingOf(s, c.id);
          const days = oldestOpenDays(s, c.id, now);
          const late = days > 30;
          const ratio = Math.min(1, b / c.limit);
          return (
            <motion.li key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(idx, 4) * 0.06, duration: 0.35, ease }}>
              <button onClick={(ev) => { liftHero(c.id, ev.currentTarget); onOpen(c.id); }} className={cn("press glass w-full rounded-[22px] p-4 text-start transition-colors hover:bg-white/[0.08]", late && "border-stamp/30")}>
                <div className="flex items-center gap-3">
                  <span data-hero="avatar" className="shrink-0"><Avatar short={initials(c.name)} hue={c.hue} size={44} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{tr(c.name)}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {late && <span className="rounded-full bg-stamp-soft px-2 py-0.5 text-[11px] font-semibold text-stamp-deep">{tr("{v0} days overdue", { v0: days })}</span>}
                      {!late && b > 0 && <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[11px] font-medium text-ink-soft">{tr("Since")} {days === 0 ? tr("today") : tr("{v0} day{v1}", { v0: days, v1: days > 1 ? "s" : "" })}</span>}
                      {pend.length > 0 && <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[11px] font-semibold text-saffron-deep">{tr("{v0} to sign", { v0: pend.length })}</span>}
                      {ratio > 0.85 && <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[11px] font-semibold text-saffron-deep">{tr("Near limit")}</span>}
                    </div>
                  </div>
                  <span data-hero="amount" className={cn("tnum shrink-0 text-[17px] font-semibold", late && "text-stamp-deep")}>{dhs(b)}</span>
                </div>
                <div className="mt-3 flex items-center gap-3 ps-[56px]">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${ratio * 100}%` }} transition={{ duration: 0.7, ease }} className={cn("h-full rounded-full", late ? "bg-stamp" : ratio > 0.85 ? "bg-saffron" : "bg-gradient-to-r from-[#7a6aff] to-[#5cf0c8]")} />
                  </div>
                  <span className="tnum shrink-0 text-[11px] text-ink-soft">{tr("of")} {money(c.limit, 0)}</span>
                </div>
              </button>
            </motion.li>
          );
        })}
      </ul>
      {settled.length > 0 && (
        <>
          <p className="mt-7 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft">{tr("All settled · {v0}", { v0: settled.length })}</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {settled.map((c) => (
              <li key={c.id}>
                <button onClick={() => onOpen(c.id)} className="press flex w-full items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-start hover:bg-white/[0.06]">
                  <Avatar short={initials(c.name)} hue={c.hue} size={34} />
                  <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{tr(c.name)}</span>
                  <span className="flex items-center gap-1 rounded-full bg-mint-soft px-2 py-0.5 text-[11px] font-semibold text-mint-deep"><Check className="size-3" strokeWidth={3} />{tr("Settled")}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {s.customers.length === 0 ? (
        <div className="glass mt-6 flex flex-col items-center rounded-[28px] px-6 py-10 text-center">
          <motion.div initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", duration: 0.7, bounce: 0.35 }}><Mascot mood="wave" size={110} /></motion.div>
          <h2 className="mt-4 text-[19px] font-semibold">{tr("Your karné is empty")}</h2>
          <p className="mt-1.5 max-w-[340px] text-[14px] text-ink-soft">{tr("Add your first customer with the phone or email of their Deftar account. Then every line they take is signed by both of you.")}</p>
          <PrimaryButton className="mt-5 w-auto px-6" onClick={() => setNewOpen(true)}><UserPlus className="size-4" />{tr("Add your first customer")}</PrimaryButton>
        </div>
      ) : list.length === 0 && <p className="mt-8 text-center text-[14px] text-ink-soft">{tr("No neighbour matches “{v0}”.", { v0: q })}</p>}
      <div className="h-20 md:hidden" aria-hidden />
      {s.customers.length > 0 && <button onClick={() => onAdd()} className="press fixed bottom-[calc(96px+env(safe-area-inset-bottom))] end-4 z-30 grid size-16 place-items-center rounded-[22px] bg-gradient-to-br from-[#8a7bff] to-[#4433f0] text-white shadow-[0_18px_36px_-12px_rgb(91_75_255/0.95),inset_0_1px_0_rgb(255_255_255/0.35)] md:hidden" aria-label={tr("Add to the karné")}><Plus className="size-7" /></button>}
      <NewCustomerSheet open={newOpen} onClose={() => setNewOpen(false)} />
    </div>
  );
}

function CustomerSheet({ s, id, onClose, onAdd }: { s: LiveState; id: string | null; onClose: () => void; onAdd: (id: string) => void }) {
  const tr = useT();
  const relTime = useRelTime();
  const live = useLive();
  const toast = useToast();
  const now = useNow();
  const c = s.customers.find((x) => x.id === id);
  const [cash, setCash] = useState("");
  const { base } = useBaseUrl();
  const heroRef = useRef<HTMLDivElement>(null);
  // the avatar and balance fly in from the karné card (if the sheet was opened from one)
  useEffect(() => {
    if (!id) return;
    let tries = 0, raf = 0;
    const land = () => { if (heroRef.current) landHero(id, heroRef.current); else if (tries++ < 20) raf = requestAnimationFrame(land); };
    raf = requestAnimationFrame(land);
    return () => cancelAnimationFrame(raf);
  }, [id]);
  if (!c) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  const b = balanceOf(s, c.id);
  const entries = s.entries.filter((e) => e.customerId === c.id && e.kind !== "topup").sort((x, y) => y.createdAt - x.createdAt);
  const reminder = tr("Salam {name}, this is {shop}. Your tab is {amount}. You can pay any time by scanning our Deftar QR code. Shukran!", { name: c.name.split(" ")[0], shop: s.merchant.name, amount: dhs(b) });
  const recordCash = async () => {
    const amount = parseAmount(cash);
    const r = await live.send({ type: "pay", id: newId("p"), customerId: c.id, amount, method: "cash" });
    if (r.ok) { toast(tr("Cash payment of {v0} recorded. {v1} confirms it on their phone.", { v0: dhs(amount), v1: tr(c.name.split(" ")[0]) }), "ok"); fx.burst("coins"); fx.react("happy"); setCash(""); } else { fx.react("sad"); toast(r.error ?? "Couldn't record", "err"); }
  };
  return (
    <Sheet open={!!id} onClose={onClose} title={tr(c.name)} wide>
      <div ref={heroRef} className="hero-night relative overflow-hidden rounded-[24px] border border-white/10 p-4">
        <div className="relative flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] text-ink-soft">{tr("Owes you")}</p>
            <div data-hero="amount" className="mt-2 w-fit"><DotMoney value={b} className="text-[32px]" /></div>
            <p className="mt-2 text-[12px] text-ink-soft">{tr("Limit")} <span className="tnum">{dhs(c.limit)}</span> {tr("· customer since")} {c.since} · <span dir="ltr">{c.phone}</span></p>
          </div>
          <span data-hero="avatar" className="shrink-0"><Avatar short={initials(c.name)} hue={c.hue} size={52} /></span>
        </div>
      </div>
      <TrustAgentCard s={s} customerId={c.id} />
      <div className="mt-3">
        <PrimaryButton onClick={() => onAdd(c.id)}><Plus className="size-4" />{tr("Add credit")}</PrimaryButton>
      </div>
      {pendingOf(s, c.id).length > 0 && <WhatsAppSend text={tr("{shop} added {amount} to your karné. Check the items and sign here: {link}", { shop: tr(s.merchant.name), amount: dhs(pendingOf(s, c.id).reduce((t, x) => t + x.amount, 0)), link: `${base}/c` })} label={tr("Send the signature request on WhatsApp")} />}
      <AutoRemind customerId={c.id} />
      <WhatsAppSend text={reminder} label={tr("Send the reminder on WhatsApp")} />
      <a href={`/statement?c=${c.id}`} target="_blank" rel="noreferrer" className="press mt-3 flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-[14px] font-semibold"><ReceiptText className="size-4" />{tr("Monthly statement")}</a>
      {b > 0 && (
        <div className="mt-3 flex gap-2">
          <input inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} placeholder={tr("Cash received (DH)")} className={inputCls} />
          <button onClick={recordCash} disabled={!cash} className="press flex shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-b from-[#5cf0c8] to-[#14b8b0] px-4 text-[14px] font-semibold text-[#03302a] disabled:opacity-40"><Wallet className="size-4" />{tr("Record")}</button>
        </div>
      )}
      <h3 className="mt-5 text-[14px] font-semibold">{tr("History")}</h3>
      <ul className="mt-1">
        {entries.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-3 border-b border-white/[0.07] py-2.5 text-[13px]">
            <span className="min-w-0">
              <span className="block truncate font-medium">{e.kind === "credit" ? tr(e.items || "On credit") : tr("Payment by {v0}", { v0: tr(SOURCE[e.source]) })}</span>
              <span className="text-[11px] text-ink-soft">{relTime(e.createdAt, now)} · </span><StatusChip e={e} />
            </span>
            <span className={cn("tnum shrink-0 font-semibold", e.kind === "credit" ? "text-saffron-deep" : "text-mint-deep", e.status === "rejected" && "line-through opacity-50")}>{money(e.kind === "credit" ? e.amount : -e.amount, 2, undefined, true)}</span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function NewCustomerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const tr = useT();
  const toast = useToast();
  const [f, setF] = useState({ contact: "", limit: "500" });
  const [touched, setTouched] = useState(false);
  const adding = useAction();
  const check = checkContact(f.contact);
  const shown = touched || check.state === "ok" ? check : check.state === "bad" ? check : { state: "empty" as const };
  // only registered Deftar customers: found by the phone or email of their account
  const submit = async () => {
    setTouched(true);
    if (check.state !== "ok") { await adding.run(async () => false); return; }
    let name = "", err = "";
    const ok = await adding.run(async () => {
      const r = await api<{ name?: string }>("/api/stores/customers", { contact: latinDigits(f.contact.trim()), limit: parseAmount(f.limit) });
      if (r.ok) { name = r.name ?? ""; return true; }
      err = r.error ?? "Couldn't add"; return false;
    });
    if (ok) { toast(tr("{v0} added to the karné", { v0: name }), "ok"); fx.burst("success"); fx.react("happy"); setF({ contact: "", limit: "500" }); setTouched(false); onClose(); }
    else if (err) { fx.react("sad"); toast(tr(err), "err"); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr("New customer")}>
      <div className="space-y-3">
        <p className="text-[13px] text-ink-soft">{tr("Add a customer who has a Deftar account. Your shop appears in their app after the first purchase or credit.")}</p>
        <div>
          <Field label={tr("Their phone or email on Deftar")}>
            <input className={inputCls} dir="ltr" autoComplete="off" value={f.contact} aria-describedby="nc-hint" aria-invalid={shown.state === "bad"}
              onChange={(e) => setF({ ...f, contact: e.target.value })} onBlur={() => setTouched(true)} onKeyDown={(e) => e.key === "Enter" && submit()} placeholder={tr("06… or name@email.com")} />
          </Field>
          <FieldHint id="nc-hint" check={shown} />
        </div>
        <Field label={tr("Credit limit (DH)")}><input className={inputCls} inputMode="decimal" value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value })} /></Field>
        <ActionButton action={adding} onClick={submit} disabled={!f.contact.trim()} icon={<UserPlus className="size-4" />} doneLabel={tr("Added")}>{tr("Add customer")}</ActionButton>
      </div>
    </Sheet>
  );
}

/* ---------------------------- Add credit --------------------------- */

function AddCreditSheet({ s, open, preset, instant, onClose }: { s: LiveState; open: boolean; preset?: string; instant?: boolean; onClose: () => void }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const [purchase, setPurchase] = useState(!!instant);
  const [search, setSearch] = useState("");
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [customerId, setCustomerId] = useState<string | undefined>(preset);
  const [lines, setLines] = useState<ReceiptLine[]>([]);
  const [busy, setBusy] = useState(false);
  const [itemQuery, setItemQuery] = useState("");
  const shopItems = (s.items ?? []).filter((i) => i.status === "published" && (i.stock === null || i.stock > 0)).map((i) => ({ name: i.name, price: i.price, emoji: "🛍️", image: i.image }));
  // only what the shop published in My items (the server refuses anything else)
  const items = shopItems.filter((p) => !itemQuery || `${p.name} ${tr(p.name)}`.toLowerCase().includes(itemQuery.trim().toLowerCase()));

  useEffect(() => { if (open) { setPurchase(!!instant); setSearch(""); setCheckout(null); setCustomerId(preset); setLines([]); setItemQuery(""); } }, [open, preset, instant]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (name: string, price: number) => setLines((ls) => {
    const i = ls.findIndex((l) => l.name === name && l.price === price);
    if (i >= 0) return ls.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l));
    return [...ls, { name, qty: 1, price }];
  });
  const bump = (i: number, d: number) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0));
  const qtyOf = (name: string) => lines.filter((l) => l.name === name).reduce((a, l) => a + l.qty, 0);

  const c = s.customers.find((x) => x.id === customerId);
  const total = linesTotal(lines);
  const headroom = c ? c.limit - balanceOf(s, c.id) - pendingOf(s, c.id).reduce((t, x) => t + x.amount, 0) : 0;
  const over = !!c && total > headroom + 0.001;

  const sending = useAction();
  // a Close Elder karné: the purchase waits for the 4-digit code the elder got by SMS
  const [elderEntry, setElderEntry] = useState<string | null>(null);
  const [elderPreview, setElderPreview] = useState<CodePreview | undefined>(undefined);
  const elder = c?.accountType === "CLOSE_ELDER";
  // a counter-confirmed karné (Close Elder SMS code, or WhatsApp photo receipt + PIN): the shop types the code
  const hold = c?.counter ?? (elder ? "sms" : undefined);
  const wa = hold === "whatsapp";
  const submit = async () => {
    if (!c || !lines.length) return;
    let r: Awaited<ReturnType<typeof live.send>> = { ok: false };
    const id = newId("e");
    await sending.run(async () => { r = await live.send({ type: "addCredit", id, customerId: c.id, amount: total, lines, source: "manual" }); return r.ok; });
    if (r.ok && hold) { setElderPreview(r.elderPreview); setElderEntry(id); return; }
    if (r.ok) {
      toast(live.offline ? tr("Saved offline. {v0} signs when you're back online.", { v0: c.name.split(" ")[0] }) : tr("Receipt sent to {v0} to co-sign", { v0: c.name.split(" ")[0] }), "ok");
      fx.burst("success"); fx.react("happy", tr("Sent! Waiting for the signature."));
      onClose();
    } else { fx.burst("error"); fx.react("sad"); toast(r.error ?? "Couldn't add", "err"); }
  };

  const generate = async () => {
    setBusy(true);
    const r = await api<{ checkout: Checkout }>("/api/checkouts", { lines, customerId });
    setBusy(false);
    if (r.ok) { setCheckout(r.checkout); fx.react("wow", "Your QR is ready"); fx.burst("success"); }
    else toast(tr(r.error ?? "Could not create checkout"), "err");
  };

  if (checkout) return <Sheet open={open} onClose={onClose} title={tr("Scan and pay this basket")}><CheckoutQR initial={checkout} onNew={() => { setCheckout(null); setLines([]); }} /></Sheet>;
  if (elderEntry && c) return (
    // closing the sheet leaves the purchase waiting: it expires by itself when the code runs out
    <Sheet open={open} onClose={() => { setElderEntry(null); onClose(); }} title={tr(wa ? "WhatsApp PIN" : elder ? "Elder's SMS code" : "Counter code")}>
      <ElderOtpPanel entryId={elderEntry} elderName={c.name} total={dhs(total)} preview={elderPreview} elder={elder} onDone={(confirmed) => {
        if (confirmed) toast(tr("Confirmed by {v0}", { v0: c.name }), "ok");
        setElderEntry(null);
        if (confirmed) onClose();
      }} />
    </Sheet>
  );

  return (
    <Sheet open={open} onClose={onClose} title={tr(purchase ? "Instant checkout" : "Add to the karné")} wide>
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-white/[0.04] p-1" role="group" aria-label={tr("Payment timing")}>
        {[[false, "On credit"], [true, "Pay now"]].map(([value, label]) => <button key={String(value)} onClick={() => setPurchase(value as boolean)} aria-pressed={purchase === value} className={cn("rounded-xl px-3 py-3 text-[14px] font-semibold transition-colors", purchase === value ? "bg-majorelle text-white shadow-lg" : "text-ink-soft")}>{tr(label as string)}</button>)}
      </div>
      <Field label={tr("Who is buying?")} group>
        <label className="mb-2 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5"><Search className="size-4 text-ink-soft" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr("Find a customer")} aria-label={tr("Find a customer")} className="w-full bg-transparent text-[16px] outline-none" /></label>
        <div className="customer-picker grid max-h-[min(32dvh,260px)] touch-pan-y grid-cols-1 gap-1.5 overflow-y-auto overscroll-contain rounded-2xl border border-white/[0.06] bg-black/10 p-2 sm:grid-cols-2" tabIndex={0} role="group" aria-label={tr("Customers")} data-vaul-no-drag>
          {purchase && <button onClick={() => setCustomerId(undefined)} aria-pressed={!customerId} className={cn("flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2.5 text-start text-[13px] font-medium", !customerId ? "border-mint/50 bg-mint-soft text-mint-deep" : "border-white/[0.06]")}><QrCode className="size-5" />{tr("Any customer can scan")}</button>}
          {s.customers.filter((x) => `${x.name} ${tr(x.name)} ${x.phone}`.toLowerCase().includes(search.toLowerCase())).map((x) => (
            <button key={x.id} aria-label={`${initials(x.name)} ${tr(x.name.split(" ")[0] === "Mme" ? x.name : x.name.split(" ")[0])}`} aria-pressed={customerId === x.id} onClick={() => { setCustomerId(x.id); fx.react("idle"); }} className={cn("press flex min-h-[58px] items-center gap-3 rounded-xl border px-2.5 py-2 text-start text-[13px] font-semibold transition-colors", customerId === x.id ? "border-majorelle-bright bg-majorelle/30 text-white" : "border-white/[0.06] bg-white/[0.025]")}>
              <Avatar short={initials(x.name)} hue={x.hue} size={32} /><span className="min-w-0 flex-1"><span className="block truncate">{tr(x.name)}</span><span className="tnum mt-0.5 block text-[11px] font-normal text-ink-soft">{money(balanceOf(s, x.id))}{x.counter === "whatsapp" ? <> · <span className="font-semibold text-[#25d366]">{tr("WhatsApp PIN")}</span></> : x.accountType === "CLOSE_ELDER" ? <> · <span className="font-semibold text-saffron-deep">{tr("Elder · SMS code")}</span></> : x.counter === "sms" ? <> · <span className="font-semibold text-saffron-deep">{tr("SMS code")}</span></> : null}</span></span>{customerId === x.id && <Check className="size-4 text-mint" />}
            </button>))}
          {search && !s.customers.some((x) => `${x.name} ${tr(x.name)} ${x.phone}`.toLowerCase().includes(search.toLowerCase())) && <p className="p-4 text-[13px] text-ink-soft">{tr("No customers found")}</p>}
        </div>
      </Field>
      {c && !purchase && <TrustWarning s={s} customerId={c.id} />}

      <>
        <label className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5"><Search className="size-4 text-ink-soft" /><input value={itemQuery} onChange={(e) => setItemQuery(e.target.value)} placeholder={tr("Find an item")} aria-label={tr("Find an item")} className="w-full bg-transparent text-[16px] outline-none" />{itemQuery && <button onClick={() => setItemQuery("")} aria-label={tr("Clear search")}><X className="size-4 text-ink-soft" /></button>}</label>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {items.length === 0 && <p className="col-span-full p-4 text-center text-[13px] text-ink-soft">{shopItems.length ? tr("No items found") : tr("You haven't published any items yet. Add them in My items, then charge them here.")}</p>}
          {items.map((p) => {
            const q = qtyOf(p.name);
            return (
              <button key={p.name} onClick={() => add(p.name, p.price)} aria-label={tr("{v0}, {v1} DH", { v0: tr(p.name), v1: p.price })} className={cn("group relative flex flex-col items-stretch rounded-[20px] border p-1.5 pb-2 text-center transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out active:scale-[0.94]", q ? "border-majorelle-bright/70 bg-majorelle/20 shadow-[0_0_0_3px_rgb(91_75_255/0.2)]" : "border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.07]")}>
                <ProductPhoto name={p.name} emoji={p.emoji} src={p.image} />
                <span className="mt-1 line-clamp-1 px-1 text-[12px] font-semibold">{tr(p.name)}</span>
                <span className="tnum text-[11px] text-ink-soft">{fmtNum(p.price)}</span>
                <AnimatePresence>{q > 0 && <motion.span key={q} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ type: "spring", duration: 0.35, bounce: 0.5 }} className="absolute -end-1.5 -top-1.5 grid size-7 place-items-center rounded-full bg-gradient-to-b from-[#ffcf5a] to-[#ff8a3d] text-[12px] font-bold text-[#2a1200] ring-2 ring-[#11133a]">{q}</motion.span>}</AnimatePresence>
              </button>
            );
          })}
        </div>
      </>


      {lines.length > 0 && (
        <ul className="mt-4 divide-y divide-dashed divide-white/10 rounded-[20px] border border-dashed border-white/15 bg-[#fdf8ec]/[0.04] px-3">
          <AnimatePresence initial={false}>
            {lines.map((l, i) => (
              <motion.li key={`${l.name}-${l.price}`} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.22, ease }} className="flex items-center gap-2 overflow-hidden py-2 text-[14px]">
                <span className="min-w-0 flex-1 truncate font-medium">{tr(l.name)}</span>
                <span className="flex items-center gap-1" dir="ltr">
                  <button onClick={() => bump(i, -1)} aria-label={tr("Remove one {v0}", { v0: l.name })} className="press grid size-8 place-items-center rounded-full bg-white/[0.08] text-[16px] font-semibold">−</button>
                  <span className="tnum w-6 text-center font-semibold">{l.qty}</span>
                  <button onClick={() => bump(i, 1)} aria-label={tr("Add one {v0}", { v0: l.name })} className="press grid size-8 place-items-center rounded-full bg-white/[0.08] text-[16px] font-semibold">+</button>
                </span>
                <span className="tnum w-20 text-end font-semibold">{fmtNum(l.qty * l.price)}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}

      <div className="sticky bottom-0 -mx-5 mt-4 border-t border-white/10 bg-[#0d0f35]/90 px-5 pb-1 pt-3 backdrop-blur-xl">
        <div className="mb-2 flex items-center justify-between gap-3">
          <span className={cn("min-w-0 text-[13px]", !purchase && over ? "font-semibold text-stamp-deep" : "text-ink-soft")}>{purchase ? tr("Pay now. No credit added.") : c ? tr("{v0} DH left under {v1}'s limit", { v0: Math.max(0, headroom).toFixed(2), v1: tr(c.name.split(" ")[0]) }) : tr("Choose who is buying")}</span>
          <DotMoney value={total} className="shrink-0 text-[22px]" color={over ? "#ff9a90" : "#ffffff"} />
        </div>
        <ActionButton action={sending} onClick={purchase ? generate : submit} disabled={(!purchase && (!c || over)) || !lines.length || busy}
          icon={busy ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4 rtl:-scale-x-100" />} doneLabel={tr("Sent for signature")}>
          {purchase ? tr("Generate payment QR") : c && lines.length && wa ? tr("Send {v0} the WhatsApp PIN for {v1}", { v0: tr(c.name.split(" ")[0]), v1: dhs(total) }) : c && lines.length && hold ? tr("Text {v0} the code for {v1}", { v0: tr(c.name.split(" ")[0]), v1: dhs(total) }) : c && lines.length ? tr("Send {v0} to {v1} to sign", { v0: dhs(total), v1: tr(c.name.split(" ")[0]) }) : tr("Pick a customer and items")}
        </ActionButton>
        <p className="mt-2 text-center text-[12px] text-ink-soft">{purchase ? tr("A new QR for this basket. Valid for 10 minutes. Paid only once.") : wa ? tr("They get a WhatsApp photo of the items and a 4-digit PIN to read to you. Nothing counts until you type it.") : elder ? tr("Elder's karné: they get a 4-digit SMS code and read it to you. Nothing counts until you type it.") : hold ? tr("They get a 4-digit SMS code and read it to you. Nothing counts until you type it.") : <>{c ? tr(c.name.split(" ")[0]) : tr("The customer")} {tr("sees this exact receipt and must approve it.")}</>}</p>
      </div>
    </Sheet>
  );
}

/* ----------------------------- Collect ----------------------------- */

/**
 * The instant QR, made obvious: a cinematic card (Higgsfield Seedance clip of a real scan at a
 * hanout counter) with the three steps spelled out. Tapping opens the basket → one-time QR flow.
 */
function InstantQrCard({ onClick, big }: { onClick: () => void; big?: boolean }) {
  const tr = useT();
  const steps = [
    { n: 1, t: "Pick what they bought", Icon: ShoppingBasket },
    { n: 2, t: "A new QR appears", Icon: QrCode },
    { n: 3, t: "They scan and pay", Icon: Smartphone },
  ];
  return (
    <motion.button data-fx-click onClick={() => { onClick(); fx.react("wow"); }} whileHover={{ y: -3 }} whileTap={{ scale: 0.985 }} transition={{ type: "spring", stiffness: 300, damping: 22 }}
      className="group relative block w-full overflow-hidden rounded-[28px] border border-mint/25 text-start shadow-[0_30px_60px_-30px_rgb(20_204_158/0.55)] outline-none focus-visible:ring-2 focus-visible:ring-mint">
      <LoopVideo src={MEDIA.qrPay.src} poster={MEDIA.qrPay.poster} rounded="rounded-none" overlay={false} className="!absolute inset-0" />
      <span aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,rgb(5_22_26/0.96)_0%,rgb(5_22_26/0.82)_45%,rgb(5_22_26/0.2)_100%)] rtl:bg-[linear-gradient(270deg,rgb(5_22_26/0.96)_0%,rgb(5_22_26/0.82)_45%,rgb(5_22_26/0.2)_100%)]" />
      <span className={cn("relative flex flex-col gap-4 p-5 sm:p-6", big && "sm:py-8")}>
        <span className="flex items-center gap-3">
          <span className="checkout-cube grid size-14 shrink-0 place-items-center rounded-2xl bg-mint text-[#052e25] shadow-[0_10px_30px_-8px_#14cc9e80]"><QrCode className="size-8" /></span>
          <span className="min-w-0">
            <span className="flex items-center gap-2"><span className="block text-[19px] font-semibold tracking-[-0.02em] text-white sm:text-[22px]">{tr("Instant QR")}</span><span className="rounded-full bg-mint/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-mint">{tr("New")}</span></span>
            <span className="mt-0.5 block text-[13px] text-white/75">{tr("Customer pays now, no credit. The QR is made for this basket only.")}</span>
          </span>
        </span>
        <ol className="grid max-w-[520px] grid-cols-3 gap-2">
          {steps.map(({ n, t, Icon }) => (
            <li key={n} className="flex flex-col gap-1.5 rounded-2xl border border-white/10 bg-white/[0.06] p-2.5 backdrop-blur-md">
              <span className="flex items-center gap-1.5 text-mint"><span className="grid size-5 place-items-center rounded-full bg-mint text-[11px] font-bold text-[#052e25]">{n}</span><Icon className="size-4" /></span>
              <span className="text-[12px] font-medium leading-snug text-white/90">{tr(t)}</span>
            </li>
          ))}
        </ol>
        <span className="inline-flex w-fit items-center gap-2 rounded-full bg-mint px-4 py-2.5 text-[14px] font-semibold text-[#052e25] shadow-[0_12px_28px_-10px_#14cc9e] transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5">
          <Plus className="size-4" />{tr("Make a QR now")}
        </span>
      </span>
    </motion.button>
  );
}

function Collect({ s, offline, onCheckout }: { s: LiveState; offline: boolean; onCheckout: () => void }) {
  const tr = useT();
  const { base } = useBaseUrl();
  const live = useLive();
  const toast = useToast();
  const [tapFor, setTapFor] = useState<string>("");
  const [tapAmt, setTapAmt] = useState("");
  const [tapping, setTapping] = useState(false);
  const url = base ? `${base}/c?pay=${s.merchant.id}` : "";
  const tap = async () => {
    const amount = parseAmount(tapAmt);
    const extra = Math.round((amount - balanceOf(s, tapFor)) * 100) / 100;
    setTapping(true);
    fx.react("think");
    await new Promise((r) => setTimeout(r, 650));
    const r = await live.send({ type: "pay", id: newId("p"), customerId: tapFor, amount, method: "tap" });
    setTapping(false);
    if (r.ok) { toast(offline ? tr("Tap accepted offline ({v0}). It will sync later.", { v0: dhs(amount) }) : extra > 0.009 ? tr("Tap payment {v0} settled. {v1} went to the customer's wallet.", { v0: dhs(amount), v1: dhs(extra) }) : tr("Tap payment {v0} settled", { v0: dhs(amount) }), "ok"); fx.burst("coins"); fx.react("happy"); setTapAmt(""); }
    else { fx.burst("error"); fx.react("sad"); toast(r.error ?? "Payment refused", "err"); }
  };
  return (
    <div>
      <ScreenHead title={tr("Collect")} kicker={tr("Any Moroccan bank card or wallet. No terminal needed.")} />
      <div className="mt-5"><InstantQrCard onClick={onCheckout} big /></div>
      <div className="mt-5 grid gap-4 @min-[620px]:grid-cols-2">
        <Rise i={0}>
          <section className="hero-majorelle relative flex h-full flex-col items-center overflow-hidden rounded-[30px] p-5 text-center text-white shadow-[0_34px_70px_-34px_rgb(91_75_255/0.95),inset_0_1px_0_rgb(255_255_255/0.3)] sm:p-6">
            <span aria-hidden className="zellige pointer-events-none absolute inset-0 opacity-[0.1]" />
            <p className="relative flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-white/85"><QrCode className="size-4" />{tr("Scan to pay")}</p>
            <div className="relative mt-4 w-full max-w-[260px] rounded-[26px] bg-white p-4 shadow-[0_24px_50px_-20px_rgb(0_0_0/0.7)]">
              {url ? <RealQR value={url} size={228} className="mx-auto aspect-square h-auto w-full max-w-[228px]" /> : <div className="aspect-square w-full" />}
              <span aria-hidden className="scan-line pointer-events-none absolute inset-x-4 top-4 h-0.5 rounded-full bg-gradient-to-r from-transparent via-[#5b4bff] to-transparent shadow-[0_0_14px_#5b4bff]" style={{ ["--scan" as string]: "220px" }} />
              {["start-2 top-2 border-s-4 border-t-4 rounded-ss-xl", "end-2 top-2 border-e-4 border-t-4 rounded-se-xl", "start-2 bottom-2 border-s-4 border-b-4 rounded-es-xl", "end-2 bottom-2 border-e-4 border-b-4 rounded-ee-xl"].map((k) => <span key={k} aria-hidden className={cn("absolute size-7 border-[#5b4bff]", k)} />)}
            </div>
            <p className="relative mt-4 text-[24px] font-semibold leading-none tracking-[-0.03em]">{tr(s.merchant.name)}</p>
          </section>
        </Rise>
        <Rise i={1}>
          <section className="glass h-full rounded-[30px] p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-[17px] font-semibold"><span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-[#2fe0d0] to-[#0b7f86] text-white"><Smartphone className="size-4" /></span>{tr("Tap on phone")}</h2>
            <p className="mt-1.5 text-[13px] text-ink-soft">{offline ? tr("Offline: signed tokens, capped at 500 DH, synced later.") : tr("Contactless card or phone wallet.")}</p>
            <div className="mt-4 space-y-3">
              <Field label={tr("Customer")} group>
                <div className="flex flex-wrap gap-2">
                  {s.customers.filter((c) => balanceOf(s, c.id) > 0).map((c) => (
                    <button key={c.id} onClick={() => setTapFor(c.id)} aria-pressed={tapFor === c.id} className={cn("press flex items-center gap-2 rounded-full border py-1 ps-1 pe-3 text-start text-[13px] transition-colors", tapFor === c.id ? "border-majorelle-bright bg-majorelle/25" : "border-white/10 bg-white/[0.04]")}>
                      <Avatar short={initials(c.name)} hue={c.hue} size={26} />
                      <span><span className="font-semibold">{tr(c.name.startsWith("Mme") ? c.name : c.name.split(" ")[0])}</span> <span className="tnum text-ink-soft">{money(balanceOf(s, c.id), 0)}</span></span>
                    </button>
                  ))}
                </div>
              </Field>
              <Field label={tr("Amount (DH)")}><input className={inputCls} inputMode="decimal" value={tapAmt} onChange={(e) => setTapAmt(e.target.value)} placeholder={tr("0.00")} /></Field>
              <PrimaryButton onClick={tap} disabled={!tapFor || !(parseAmount(tapAmt) > 0) || tapping}>{tapping ? <LoaderCircle className="size-4 animate-spin" /> : <Smartphone className="size-4" />}{tr("Accept tap")}</PrimaryButton>
            </div>
            <label className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-white/[0.05] px-4 py-3 text-[13px]">
              <span><span className="block font-semibold">{tr("Simulate no network")}</span><span className="text-ink-soft">{live.queued ? tr("{v0} payment(s) waiting to sync", { v0: live.queued }) : tr("Test offline acceptance")}</span></span>
              <input type="checkbox" role="switch" className="peer sr-only" checked={live.forcedOffline} onChange={(e) => live.setForcedOffline(e.target.checked)} />
              <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-white/15 transition-colors duration-300 after:absolute after:start-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:shadow-[0_1px_3px_rgb(0_0_0/0.3)] after:transition-transform after:duration-300 after:ease-[cubic-bezier(0.16,1,0.3,1)] peer-checked:bg-saffron peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-majorelle" />
            </label>
          </section>
        </Rise>
      </div>
    </div>
  );
}

/* ------------------------------ Grow ------------------------------- */

function Grow({ s }: { s: LiveState }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const { score, factors } = scoreOf(s);
  const p = Math.max(0, Math.min(1, (score - 300) / 550));
  const r = 92;
  const len = Math.PI * r;
  const signed = s.entries.filter((e) => e.kind === "credit" && e.status === "signed").length;
  const accept = async () => {
    const res = await live.send({ type: "acceptOffer" });
    if (res.ok) { fx.burst("coins"); fx.react("wow", tr("Stock on the way!")); } else fx.react("sad");
    toast(res.ok ? "Supplier paid. Stock arrives tomorrow." : res.error ?? "Error", res.ok ? "ok" : "err");
  };
  return (
    <div>
      <ScreenHead title={tr("Grow")} kicker={tr("Your karné, read as a credit history.")} />
      <div className="mt-5 grid gap-4 @min-[620px]:grid-cols-2">
        <Rise i={0}>
          <section className="glass h-full rounded-[30px] p-6">
            <div className="relative mx-auto h-[128px] w-[220px]">
              <svg viewBox="0 0 220 118" className="absolute inset-0" aria-hidden>
                <defs><linearGradient id="growg" x1="0" x2="1"><stop offset="0" stopColor="#7a6aff" /><stop offset="0.6" stopColor="#5cf0c8" /><stop offset="1" stopColor="#ffd28a" /></linearGradient></defs>
                <path d="M18 110 A92 92 0 0 1 202 110" fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="12" strokeLinecap="round" />
                <motion.path d="M18 110 A92 92 0 0 1 202 110" fill="none" stroke="url(#growg)" strokeWidth="12" strokeLinecap="round" strokeDasharray={len} initial={{ strokeDashoffset: len }} animate={{ strokeDashoffset: len * (1 - p) }} transition={{ duration: 1.1, ease }} />
              </svg>
              <div className="absolute inset-x-0 bottom-0 flex flex-col items-center text-center">
                <DotMatrix text={String(score)} dot={4} gap={1.2} color="#ffffff" animate ariaLabel={String(score)} className="text-[44px] font-semibold" />
                <p className="mt-1 text-[11px] text-ink-soft">{tr("Deftar Score · financing opens at {v0}", { v0: OFFER_THRESHOLD })}</p>
              </div>
            </div>
            <ul className="mt-5 space-y-3">
              {factors.map((f) => (
                <li key={f.label}>
                  <div className="flex justify-between gap-3 text-[13px]"><span className="text-ink-soft">{tr(f.label)}</span><span className="tnum font-semibold">{/^\d+ months$/.test(f.value) ? tr("{n} months", { n: f.value.split(" ")[0] }) : f.value}</span></div>
                  <div className="mt-1 h-1.5 rounded-full bg-white/[0.08]"><motion.div initial={{ width: 0 }} animate={{ width: `${Math.round(f.weight * 100)}%` }} transition={{ duration: 0.8, ease }} className="h-full rounded-full bg-gradient-to-r from-[#7a6aff] to-[#5cf0c8]" /></div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[12px] text-ink-soft">{tr("Every co-signed line and every repayment moves this score. It updates live.")}</p>
          </section>
        </Rise>
        <Rise i={1}>
          <section className={cn("relative h-full overflow-hidden rounded-[30px] p-6 shadow-[0_34px_70px_-34px_rgb(0_0_0/0.9),inset_0_1px_0_rgb(255_255_255/0.25)]", s.offer ? "hero-saffron text-[#2a1200]" : "hero-night border border-white/10 text-white")}>
            <span aria-hidden className="zellige pointer-events-none absolute inset-0 opacity-[0.12]" />
            {s.offer ? (
              <div className="relative">
                <p className="text-[13px] font-semibold opacity-80">{s.offer.status === "accepted" ? tr("Financing active") : tr("Offer unlocked by your karné")}</p>
                <DotMoney value={s.offer.amount} digits={0} className="mt-3 text-[40px]" color="#2a1200" />
                <dl className="mt-4 space-y-2 text-[13px]">
                  {[["Paid to", s.offer.partner], ["Cost", s.offer.rate], ["Repayment", s.offer.repay], ["Lender", "Licensed partner bank"]].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 border-b border-black/10 pb-2"><dt className="opacity-70">{tr(k)}</dt><dd className="text-end font-semibold">{tr(v)}</dd></div>
                  ))}
                </dl>
                {s.offer.status === "accepted" ? (
                  <p className="mt-5 flex items-center gap-2 rounded-2xl bg-black/15 px-4 py-3 text-[14px] font-semibold"><Truck className="size-4 rtl:-scale-x-100" />{tr("Atlas Distribution paid · delivery tomorrow")}</p>
                ) : (
                  <button onClick={accept} className="press mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#14164a] px-5 py-4 text-[15px] font-semibold text-white shadow-[0_16px_30px_-14px_rgb(0_0_0/0.8)]"><Truck className="size-4 rtl:-scale-x-100" />{tr("Accept and pay supplier")}</button>
                )}
              </div>
            ) : (
              <div className="relative">
                <p className="text-[13px] text-ink-soft">{tr("Stock financing")}</p>
                <p className="mt-2 text-[28px] font-semibold leading-tight tracking-[-0.03em]">{tr("Opens at a score of {v0}.", { v0: OFFER_THRESHOLD })}</p>
                <p className="mt-3 text-[14px] text-ink-soft">{tr("You are")} {Math.max(0, OFFER_THRESHOLD - score)} {tr("points away. Signed entries and digital repayments raise it fastest.")}</p>
              </div>
            )}
          </section>
        </Rise>
        <Rise i={2} className="@min-[620px]:col-span-2">
          <section className="glass flex items-center gap-5 rounded-[30px] p-5">
            <SnowGlobe className="size-[120px] shrink-0" items={Array.from({ length: Math.max(3, Math.min(24, signed)) }, (_, i) => (i % 3 === 0 ? "🪙" : "🧾"))} label={tr("Shake the karné globe")} onShake={() => fx.react("wow", tr("{n} signed receipts in your karné!", { n: signed }))} />
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold">{tr("Shake the karné globe")}</h2>
              <p className="mt-1 text-[13px] text-ink-soft">{tr("Every co-signed receipt is inside. The more you have, the higher your score.")}</p>
              <p className="mt-2 flex items-baseline gap-2"><DotMatrix text={String(signed)} dot={3} gap={1} color="#ffd28a" ariaLabel={String(signed)} className="text-[26px] font-semibold" /><span className="text-[12px] text-ink-soft">{tr("lines signed")}</span></p>
            </div>
          </section>
        </Rise>
        <Rise i={3}><ScoreCoach s={s} /></Rise>
        <Rise i={4}><Restock s={s} /></Rise>
      </div>
      {/* settings cards: side by side on a laptop, stacked on a phone */}
      <div className="grid items-start @min-[900px]:grid-cols-2 @min-[900px]:gap-x-5">
        <DemoCard />
        <SecurityCard className="mt-6" />
        <ConsoleCodeCard />
        <div className="glass mt-6 rounded-[30px] p-3"><DeleteAccount role="shop" /></div>
      </div>
    </div>
  );
}

/** The admin console is for shop owners only: each owner sets their own console code here, then opens the console. */
function ConsoleCodeCard() {
  const tr = useT();
  const toast = useToast();
  const [hasCode, setHasCode] = useState<boolean | null>(null);
  const [f, setF] = useState({ current: "", code: "", again: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    fetch("/api/shop/console-code", { cache: "no-store", credentials: "same-origin" }).then((r) => r.json()).then((j) => setHasCode(!!j.hasCode)).catch(() => setHasCode(false));
  }, []);
  const tooShort = f.code.trim().length < 6;
  const mismatch = f.again.length > 0 && f.again !== f.code;
  const save = async () => {
    setErr("");
    if (tooShort) return setErr(tr("Choose a code of 6 to 32 characters"));
    if (f.again !== f.code) return setErr(tr("The two codes don't match"));
    setBusy(true);
    const r = await api("/api/shop/console-code", { code: f.code, current: f.current });
    setBusy(false);
    if (!r.ok) return setErr(tr(r.error ?? "Couldn't save"));
    setHasCode(true); setF({ current: "", code: "", again: "" });
    toast(tr("Console code saved"), "ok"); fx.burst("success");
  };
  return (
    <section className="glass mt-6 rounded-[30px] p-5" aria-labelledby="console-h">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-majorelle/15 text-majorelle-bright"><ShieldCheck className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="console-h" className="text-[16px] font-semibold">{tr("Admin console")}</h2>
          <p className="mt-1 text-[13px] text-ink-soft">{tr("Only you, the shop owner, can open it, with your own code. It shows your shop's transactions, messages and audit.")}</p>
        </div>
        {hasCode && <span className="shrink-0 rounded-full bg-mint/15 px-2.5 py-1 text-[12px] font-semibold text-mint-deep">{tr("Code set")}</span>}
      </div>
      {hasCode !== null && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {hasCode && <Field label={tr("Current console code")}><input className={inputCls} type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>}
          <Field label={hasCode ? tr("New console code") : tr("Choose a console code")} hint={tr("6 to 32 characters")}><input className={inputCls} type="password" autoComplete="new-password" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
          <Field label={tr("Repeat the code")}><input className={cn(inputCls, mismatch && "border-stamp")} type="password" autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} /></Field>
        </div>
      )}
      {err && <p role="alert" className="mt-2 text-[13px] text-stamp">{err}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={save} disabled={busy || hasCode === null} className="press flex items-center gap-2 rounded-2xl bg-gradient-to-b from-[#7d6dff] to-[#4a39f2] px-5 py-3 text-[14px] font-semibold text-white disabled:opacity-50">
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}{hasCode ? tr("Change my code") : tr("Save my code")}
        </button>
        {hasCode && <a href="/login?role=admin" className="press flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-5 py-3 text-[14px] font-semibold">{tr("Open the admin console")}</a>}
      </div>
    </section>
  );
}

/** Opens WhatsApp with the message ready, to any number typed here (free click-to-chat, no business API). */
export function WhatsAppSend({ text, label }: { text: string; label: string }) {
  const tr = useT();
  const [num, setNum] = useState("");
  const digits = latinDigits(num).replace(/\D/g, "");
  const intl = digits.startsWith("0") ? "212" + digits.slice(1) : digits.startsWith("212") ? digits : digits ? "212" + digits : "";
  const href = `https://wa.me/${intl.length >= 11 ? intl : ""}?text=${encodeURIComponent(text)}`;
  return (
    <div className="mt-3 rounded-2xl border border-[#25d366]/30 bg-[#25d366]/[0.07] p-3">
      <p className="mb-2 text-[12px] font-semibold text-[#5be58f]">{label}</p>
      <div className="flex gap-2">
        <input value={num} onChange={(e) => setNum(e.target.value)} inputMode="tel" dir="ltr" placeholder="06 12 34 56 78" aria-label={tr("Phone number")} className={cn(inputCls, "py-2.5 text-[15px]")} />
        <a href={href} target="_blank" rel="noreferrer" onClick={() => fx.react("happy")} className="press flex shrink-0 items-center gap-2 rounded-2xl bg-[#25d366] px-4 text-[14px] font-semibold text-[#062b14]"><Send className="size-4 rtl:-scale-x-100" />WhatsApp</a>
      </div>
      <p className="mt-2 text-[11px] text-ink-soft">{tr("Opens WhatsApp with the message written. Leave the number empty to pick a contact.")}</p>
    </div>
  );
}


/** How to raise the Deftar Score: each action with the exact points it would add (scoreCoach re-runs the score). */
function ScoreCoach({ s }: { s: LiveState }) {
  const tr = useT();
  const tips = scoreCoach(s);
  const score = scoreOf(s).score;
  const gap = Math.max(0, OFFER_THRESHOLD - score);
  return (
    <section className="glass h-full rounded-[30px] p-5">
      <h2 className="flex items-center gap-2 text-[16px] font-semibold"><TrendingUp className="size-4 text-mint" />{tr("How to raise your score")}</h2>
      <p className="mt-1 text-[13px] text-ink-soft">{gap > 0 ? tr("{n} points to unlock stock financing.", { n: gap }) : tr("Financing is unlocked. Keep signing to keep a good rate.")}</p>
      <ul className="mt-4 space-y-2">
        {tips.map((x) => (
          <li key={x.action} className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-3.5 py-3">
            <span className="text-[14px]">{tr(x.action, { n: x.n })}</span>
            <span className="tnum shrink-0 rounded-full bg-mint/15 px-2.5 py-1 text-[13px] font-semibold text-mint">+{x.points}</span>
          </li>
        ))}
        {!tips.length && <li className="text-[13px] text-ink-soft">{tr("Your score is at its best for now.")}</li>}
      </ul>
    </section>
  );
}

/** What sells most on credit in the last 14 days → a reorder suggestion from the grossiste. */
function Restock({ s }: { s: LiveState }) {
  const tr = useT();
  const now = useNow();
  const since = now - 14 * 86_400_000;
  const tally = new Map<string, number>();
  for (const e of s.entries) if (e.createdAt >= since) for (const l of e.lines ?? []) tally.set(l.name, (tally.get(l.name) ?? 0) + l.qty);
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const max = top[0]?.[1] ?? 1;
  return (
    <section className="glass h-full rounded-[30px] p-5">
      <h2 className="flex items-center gap-2 text-[16px] font-semibold"><Truck className="size-4 text-saffron rtl:-scale-x-100" />{tr("What to reorder")}</h2>
      <p className="mt-1 text-[13px] text-ink-soft">{tr("Best sellers on your karné, last 14 days. Reorder from the grossiste, paid by your financing.")}</p>
      <ul className="mt-4 space-y-3">
        {top.map(([name, q]) => (
          <li key={name}>
            <div className="flex justify-between gap-3 text-[13px]"><span className="font-medium">{tr(name)}</span><span className="tnum text-ink-soft">×{q}</span></div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><motion.div initial={{ width: 0 }} whileInView={{ width: `${(q / max) * 100}%` }} viewport={{ once: true }} transition={{ duration: 0.7, ease }} className="h-full rounded-full bg-gradient-to-r from-[#ffcf5a] to-[#ff8a3d]" /></div>
          </li>
        ))}
        {!top.length && <li className="text-[13px] text-ink-soft">{tr("Itemised receipts will show what to reorder.")}</li>}
      </ul>
    </section>
  );
}

