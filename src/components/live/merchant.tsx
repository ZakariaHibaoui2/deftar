"use client";

import { useT, useLang } from "@/lib/i18n";

import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Check, Clock, House, Keyboard, LoaderCircle, Mic, MicOff, Plus, QrCode, Search, Send, ShieldCheck, Sprout, Truck, UserPlus, Wallet, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Avatar, Money } from "@/components/dafter/ui";
import { newId, useLive } from "@/lib/live/client";
import {
  balanceOf, CATALOG, digitalToday, linesTotal, oldestOpenDays, OFFER_THRESHOLD, parseSpokenEntry, pendingOf, scoreOf, totalOwed, walletBalance,
  type Customer, type Entry, type LiveState, type ReceiptLine,
} from "@/lib/live/model";
import { AppShell, ConnectionPill, Tilt3D, ease, Field, GhostButton, inputCls, PrimaryButton, RealQR, useRelTime, Sheet, ToastProvider, useNow, useSpeech, useToast } from "./kit";
import { useBaseUrl } from "./use-base-url";
import { useRequireRole } from "./login";
import { logout } from "./auth-client";

import { ProductPhoto, ShopPhoto } from "./shop-photo";
import { ScreenTransition } from "./fx";

type TabId = "today" | "book" | "collect" | "grow";
const dhs = (n: number) => `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} DH`;

export function MerchantLive() {
  const tr = useT();
  return (
    <ToastProvider>
      <Merchant />
    </ToastProvider>
  );
}

function Merchant() {
  const tr = useT();
  const allowed = useRequireRole("shop");
  const live = useLive();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>("today");
  const [adding, setAdding] = useState<{ customerId?: string } | null>(null);
  const [openCustomer, setOpenCustomer] = useState<string | null>(null);
  const s = allowed ? live.state : null;

  // announce signatures / refusals / payments that arrive from other devices
  const seen = useRef<Map<string, Entry["status"]>>(new Map());
  useEffect(() => {
    if (!s) return;
    const first = seen.current.size === 0;
    for (const e of s.entries) {
      const prev = seen.current.get(e.id);
      if (!first && prev !== e.status) {
        const who = s.customers.find((c) => c.id === e.customerId)?.name.split(" ")[0] ?? "Customer";
        if (e.kind === "credit" && prev === "pending" && e.status === "signed") toast(tr("{v0} signed {v1} ✓", { v0: who, v1: dhs(e.amount) }), "ok");
        if (e.kind === "credit" && e.status === "rejected") toast(tr("{v0} refused a {v1} line", { v0: who, v1: dhs(e.amount) }), "warn");
        if (e.kind === "payment" && prev === undefined && e.source !== "cash") toast(tr("{v0} paid {v1} by {v2}", { v0: who, v1: dhs(e.amount), v2: e.source.toUpperCase() }), "ok");
      }
      seen.current.set(e.id, e.status);
    }
  }, [s, toast]);

  const pendingCount = s ? s.entries.filter((e) => e.status === "pending").length : 0;
  const tabs = [
    { id: "today" as const, label: tr("Today"), icon: House },
    { id: "book" as const, label: tr("Karné"), icon: BookOpen, badge: pendingCount },
    { id: "collect" as const, label: tr("Collect"), icon: QrCode },
    { id: "grow" as const, label: tr("Grow"), icon: Sprout },
  ];

  return (
    <AppShell
      tabs={tabs} tab={tab} onTab={setTab} title={tr("Shop app · Hanout Si Ahmed")} onLogout={() => logout("staff")}
      status={<ConnectionPill connected={live.connected} offline={live.offline} queued={live.queued} onToggle={() => live.setForcedOffline(!live.forcedOffline)} />}
      aside={s && tab !== "book" ? <ActivityPanel s={s} /> : undefined}
    >
      {!s ? (
        <Loading />
      ) : (
        <ScreenTransition id={tab}>
            {tab === "today" && <Today s={s} onAdd={() => setAdding({})} onOpen={setOpenCustomer} onGo={setTab} />}
            {tab === "book" && <Book s={s} onOpen={setOpenCustomer} onAdd={(id) => setAdding({ customerId: id })} />}
            {tab === "collect" && <Collect s={s} offline={live.offline} />}
            {tab === "grow" && <Grow s={s} />}
          </ScreenTransition>
      )}
      {s && <AddCreditSheet s={s} open={!!adding} preset={adding?.customerId} onClose={() => setAdding(null)} />}
      {s && <CustomerSheet s={s} id={openCustomer} onClose={() => setOpenCustomer(null)} onAdd={(id) => { setOpenCustomer(null); setAdding({ customerId: id }); }} />}
    </AppShell>
  );
}

function Loading() {
  const tr = useT();
  const bar = "animate-pulse rounded-2xl bg-paper-3";
  return (
    <div aria-busy="true" aria-label={tr("Loading the karné")}>
      <div className={cn(bar, "h-4 w-40")} />
      <div className={cn(bar, "mt-3 h-7 w-64")} />
      <div className="mt-6 grid gap-3 sm:grid-cols-[1.4fr_1fr]">
        <div className="h-44 animate-pulse rounded-[26px] bg-ink/10 sm:row-span-2" />
        <div className={cn(bar, "h-24 rounded-[22px]")} />
        <div className={cn(bar, "h-24 rounded-[22px]")} />
      </div>
      <div className={cn(bar, "mt-4 h-20 rounded-[22px]")} />
    </div>
  );
}

/* ------------------------------ Today ------------------------------ */

function Today({ s, onAdd, onOpen, onGo }: { s: LiveState; onAdd: () => void; onOpen: (id: string) => void; onGo: (t: TabId) => void }) {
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
  const score = scoreOf(s).score;
  const date = new Date(now).toLocaleDateString(uiLang === "ar" ? "ar-MA-u-nu-latn" : uiLang === "fr" ? "fr-MA" : "en-GB", { weekday: "long", day: "numeric", month: "long" });
  return (
    <div>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-ink-soft">{date}  {tr("· Sbah lkhir,")} {s.merchant.first} {uiLang === "en" && <span className="font-arabic">· صباح الخير</span>}</p>
          <h1 className="mt-1 font-serif text-[34px] leading-none tracking-[-0.01em] sm:text-[42px]">{tr(s.merchant.name)}</h1>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-majorelle-soft px-3 py-1.5 text-[13px] font-semibold text-majorelle"><ShieldCheck className="size-4" />  {tr("Dafter Score")} <span className="tnum">{score}</span></span>
      </header>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-6">
        <Tilt3D className="col-span-2 md:col-span-4" max={7}>
        <section className="relative h-full overflow-hidden rounded-[28px] px-5 pb-5 pt-5 text-white shadow-[0_30px_60px_-30px_rgb(59_47_220/0.75)] sm:px-6" style={{ background: "linear-gradient(140deg, #6d5cff 0%, #4a3be8 38%, #24196f 72%, #0d0e14 100%)" }}>
          <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.12]" style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent 0 27px, rgb(255 255 255 / 0.9) 27px 28px)" }} />
          <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-[#b7aaff]/40 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 size-64 rounded-full bg-[#14cc9e]/20 blur-3xl" />
          <div className="relative flex items-center justify-between"><p className="text-[13px] text-white/75">{tr("Owed to you · {v0} neighbours", { v0: s.customers.filter((c) => balanceOf(s, c.id) > 0).length })}</p><span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">{tr("Karné · live")}</span></div>
          <ShopPhoto className="opacity-[0.12] mix-blend-luminosity" />
          <Money value={owed} className="relative mt-3 font-serif text-[52px] leading-none sm:text-[66px]" />
          <div className="relative mt-6 flex h-2.5 gap-1 overflow-hidden rounded-full">
            {aging.map((v, i) => <motion.span key={i} layout transition={{ duration: 0.6, ease }} style={{ flexGrow: Math.max(v, 0.001) }} className={cn("rounded-full", i === 0 && "bg-mint", i === 1 && "bg-saffron", i === 2 && "bg-stamp")} />)}
          </div>
          <dl className="relative mt-3 grid grid-cols-3 gap-2 text-[12px]">
            {(["Under 7 days", "7–30 days", "Over 30 days"] as const).map((l, i) => (
              <div key={l}>
                <dt className="flex items-center gap-1.5 text-white/70"><span className={cn("size-1.5 rounded-full", i === 0 ? "bg-mint" : i === 1 ? "bg-saffron" : "bg-stamp")} />{tr(l)}</dt>
                <dd className="tnum mt-0.5 text-[14px] font-semibold text-white">{Math.round(aging[i]).toLocaleString("en-US")}  {tr("DH")}</dd>
              </div>
            ))}
          </dl>
        </section>
        </Tilt3D>
        <div className="col-span-2 grid grid-cols-2 gap-3 md:col-span-2 md:grid-cols-1">
          <Stat label={tr("Takings today")} value={takings} note={tr("{v0}% digital", { v0: takings ? Math.round((digital / takings) * 100) : 0 })} />
          <Stat label={tr("Dafter wallet")} value={walletBalance(s)} note={tr("Settled instantly")} />
        </div>

        <nav aria-label={tr("Quick actions")} className="col-span-2 grid grid-cols-4 gap-2 py-1 md:col-span-6">
          {([
            ["Add credit", Mic, onAdd, true],
            ["Collect", QrCode, () => onGo("collect"), false],
            ["Remind", Send, () => onGo("book"), false],
            ["Karné", BookOpen, () => onGo("book"), false],
          ] as const).map(([label, Icon, go, primary]) => (
            <button key={label} onClick={go} aria-label={label === "Add credit" ? tr("Add to the karné") : tr(label)} className="group flex flex-col items-center gap-2">
              <span className={cn("grid size-[58px] place-items-center rounded-full transition-transform duration-200 group-active:scale-95 sm:size-16", primary ? "bg-majorelle text-white shadow-[0_14px_28px_-12px_rgb(91_75_255/0.8)]" : "bg-paper-2 text-ink shadow-[0_1px_0_var(--color-rule),0_10px_24px_-18px_rgb(13_14_20/0.5)]")}>
                <Icon className="size-[22px]" strokeWidth={1.9} />
              </span>
              <span className="text-[12px] font-semibold">{tr(label)}</span>
            </button>
          ))}
        </nav>

        <Attention s={s} now={now} onOpen={onOpen} />
        <WeekFlow s={s} now={now} />
      </div>

      <div className="mt-8 xl:hidden"><ActivityList s={s} onOpen={onOpen} limit={8} /></div>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: number; note: string }) {
  const tr = useT();
  return (
    <div className="rounded-[24px] bg-paper-2 p-4 shadow-[0_1px_0_var(--color-rule),0_10px_30px_-24px_oklch(0.2_0.03_272/0.4)] sm:p-5">
      <p className="text-[13px] text-ink-soft">{tr(label)}</p>
      <Money value={value} digits={0} className="mt-1 text-[26px] font-semibold tracking-[-0.01em]" />
      <p className="mt-1 text-[12px] text-ink-soft">{tr(note)}</p>
    </div>
  );
}

/** What the shopkeeper should act on now: unsigned lines and debts older than 30 days. */
function Attention({ s, now, onOpen }: { s: LiveState; now: number; onOpen: (id: string) => void }) {
  const tr = useT();
  const relTime = useRelTime();
  const pending = s.entries.filter((e) => e.status === "pending");
  const late = s.customers.filter((c) => balanceOf(s, c.id) > 0 && oldestOpenDays(s, c.id, now) > 30);
  return (
    <section className="col-span-2 rounded-[24px] bg-paper-2 p-5 shadow-[0_1px_0_var(--color-rule)] md:col-span-3">
      <div className="flex items-baseline justify-between"><h2 className="text-[15px] font-semibold">{tr("Needs attention")}</h2><span className="tnum text-[12px] text-ink-soft">{pending.length + late.length}</span></div>
      {pending.length + late.length === 0 ? (
        <p className="mt-6 flex items-center gap-2 text-[14px] text-ink-soft"><Check className="size-4 text-mint-deep" />  {tr("All lines signed and nothing overdue.")}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {pending.map((e) => {
            const c = s.customers.find((x) => x.id === e.customerId)!;
            return (
              <li key={e.id}>
                <button onClick={() => onOpen(c.id)} className="flex w-full items-center gap-3 rounded-2xl bg-saffron-soft px-3 py-2.5 text-start">
                  <LoaderCircle className="size-4 shrink-0 animate-spin text-saffron-deep" />
                  <span className="min-w-0 flex-1 truncate text-[13px]"><b className="font-semibold">{c.name.split(" ")[0]}</b>  {tr("hasn't signed")} {dhs(e.amount)}  {tr("yet")}</span>
                  <span className="text-[12px] text-ink-soft">{relTime(e.createdAt, now)}</span>
                </button>
              </li>
            );
          })}
          {late.map((c) => {
            const b = balanceOf(s, c.id);
            const msg = tr("Salam {name}, this is {shop}. Your tab is {amount}. You can pay any time by scanning our Dafter QR code. Shukran!", { name: c.name.split(" ")[0], shop: s.merchant.name, amount: dhs(b) });
            return (
              <li key={c.id} className="flex items-center gap-3 rounded-2xl bg-stamp-soft px-3 py-2.5">
                <Clock className="size-4 shrink-0 text-stamp-deep" />
                <button onClick={() => onOpen(c.id)} className="min-w-0 flex-1 truncate text-start text-[13px]"><b className="font-semibold">{tr(c.name)}</b> · {dhs(b)} · {oldestOpenDays(s, c.id, now)}  {tr("days")}</button>
                <a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className="flex shrink-0 items-center gap-1 rounded-full bg-paper-2 px-3 py-1.5 text-[12px] font-semibold text-stamp-deep"><Send className="size-3" />  {tr("Remind")}</a>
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
    <section className="col-span-2 rounded-[24px] bg-paper-2 p-5 shadow-[0_1px_0_var(--color-rule)] md:col-span-3">
      <div className="flex items-baseline justify-between"><h2 className="text-[15px] font-semibold">{tr("Last 7 days")}</h2><span className="text-[12px] text-ink-soft">{tr("Live")}</span></div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[12px]">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-saffron" />{tr("Credit given")} <b className="tnum">{Math.round(tc).toLocaleString("en-US")}  {tr("DH")}</b></span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-sm bg-mint" />{tr("Repaid")} <b className="tnum">{Math.round(tp).toLocaleString("en-US")}  {tr("DH")}</b></span>
      </div>
      <div dir="ltr" className="mt-4 grid h-28 grid-cols-7 items-end gap-2" role="img" aria-label={tr("Last 7 days: {v0} DH credit given, {v1} DH repaid", { v0: Math.round(tc), v1: Math.round(tp) })}>
        {days.map((d, i) => (
          <div key={i} className="flex h-full flex-col items-center justify-end gap-1.5">
            <div className="flex h-full w-full items-end justify-center gap-[3px]">
              <motion.span initial={{ height: 0 }} animate={{ height: `${(d.credit / max) * 100}%` }} transition={{ duration: 0.7, ease, delay: i * 0.03 }} className="w-2.5 rounded-t-md bg-saffron sm:w-3" />
              <motion.span initial={{ height: 0 }} animate={{ height: `${(d.paid / max) * 100}%` }} transition={{ duration: 0.7, ease, delay: i * 0.03 }} className="w-2.5 rounded-t-md bg-mint sm:w-3" />
            </div>
            <span className={cn("text-[11px]", i === 6 ? "font-semibold text-ink" : "text-ink-soft")}>{tr(d.label)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function ActivityPanel({ s }: { s: LiveState }) {
  const tr = useT();
  return (
    <div className="sticky top-8 rounded-[26px] bg-paper-2 p-5 shadow-[0_1px_0_var(--color-rule),0_20px_40px_-32px_oklch(0.2_0.03_272/0.5)]">
      <ActivityList s={s} limit={10} />
    </div>
  );
}

const dayLabel = (t: number, now: number, locale: string) => {
  const d = new Date(t).toDateString();
  if (d === new Date(now).toDateString()) return "Today";
  if (d === new Date(now - 86400e3).toDateString()) return "Yesterday";
  return new Date(t).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "short" });
};

function ActivityList({ s, onOpen, limit = 8 }: { s: LiveState; onOpen?: (id: string) => void; limit?: number }) {
  const tr = useT();
  const relTime = useRelTime();
  const now = useNow(20000);
  const { lang } = useLang();
  const locale = lang === "ar" ? "ar-MA-u-nu-latn" : lang === "fr" ? "fr-MA" : "en-GB";
  const list = s.entries.filter((e) => e.kind !== "topup").sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
  const labels = list.map((e, i) => {
    const dl = dayLabel(e.createdAt, now, locale);
    return i === 0 || dayLabel(list[i - 1].createdAt, now, locale) !== dl ? dl : null;
  });
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold">{tr("Activity")}</h2>
        <span className="flex items-center gap-1.5 text-[12px] text-ink-soft"><span className="size-1.5 animate-pulse rounded-full bg-mint" />{tr("Live")}</span>
      </div>
      <ul className="mt-1">
        <AnimatePresence initial={false}>
          {list.map((e, i) => {
            const c = s.customers.find((x) => x.id === e.customerId)!;
            const head = labels[i];
            const credit = e.kind === "credit";
            return (
              <motion.li key={e.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.4, ease }} className="overflow-hidden">
                {head && <p className="pb-1 pt-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft">{tr(head)}</p>}
                <button onClick={() => onOpen?.(c.id)} className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-2xl px-2 py-2.5 text-start transition-colors hover:bg-paper-3">
                  <span className="relative">
                    <Avatar short={initials(c.name)} hue={c.hue} size={40} />
                    <span className={cn("absolute -bottom-0.5 -right-0.5 grid size-[18px] place-items-center rounded-full ring-2 ring-paper-2", credit ? "bg-saffron text-ink" : "bg-mint text-white")}>
                      {credit ? <Plus className="size-3" strokeWidth={3} /> : <Check className="size-3" strokeWidth={3} />}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{tr(c.name)}</span>
                    <span className="block truncate text-[12px] text-ink-soft">{credit ? tr(e.items || "On credit") : tr("Repaid by {v0}", { v0: tr(({ qr: "QR · bank card", tap: "tap on phone", cash: "cash", wallet: "wallet", voice: "voice", manual: "typed" } as Record<string, string>)[e.source]) })} · {relTime(e.createdAt, now)}</span>
                  </span>
                  <span className="text-end">
                    <span className={cn("tnum block text-[14px] font-semibold", credit ? "text-ink" : "text-mint-deep", e.status === "rejected" && "line-through opacity-50")}>{credit ? "+" : "−"}{dhs(e.amount)}</span>
                    <StatusChip e={e} />
                  </span>
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </div>
  );
}

export function StatusChip({ e }: { e: Entry }) {
  const tr = useT();
  const map: Record<Entry["status"], { t: string; c: string; i: React.ReactNode }> = {
    pending: { t: "Awaiting signature", c: "text-saffron-deep", i: <LoaderCircle className="size-3 animate-spin" /> },
    signed: { t: e.signedWith ? tr("Signed · {method}", { method: tr(e.signedWith) }) : "Co-signed", c: "text-majorelle", i: <Check className="size-3" /> },
    rejected: { t: "Refused", c: "text-stamp-deep", i: <X className="size-3" /> },
    settled: { t: "Settled", c: "text-mint-deep", i: <Check className="size-3" /> },
    queued: { t: "Offline · queued", c: "text-ink-soft", i: <Clock className="size-3" /> },
  };
  const m = map[e.status];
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
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-[38px] leading-none">{tr("Karné")}</h1>
          <p className="mt-1 text-[14px] text-ink-soft">{tr("Every line counts only once the customer co-signs it.")}</p>
        </div>
        <button onClick={() => setNewOpen(true)} className="flex items-center gap-2 rounded-full bg-paper-3 px-4 py-2.5 text-[14px] font-semibold"><UserPlus className="size-4" />  {tr("New customer")}</button>
      </div>
      <label className="mt-4 flex items-center gap-2 rounded-2xl border border-rule bg-paper-2 px-4 py-3 text-ink-soft focus-within:border-majorelle">
        <Search className="size-4" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search a neighbour")} className="w-full bg-transparent text-[16px] text-ink outline-none placeholder:text-ink-soft" />
      </label>
      {(() => {
        const owing = list.filter((c) => balanceOf(s, c.id) > 0 || pendingOf(s, c.id).length);
        const settled = list.filter((c) => !owing.includes(c));
        return (
          <>
            {owing.length > 0 && <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft">{tr("Owing · {v0}", { v0: owing.length })}</p>}
            <ul className="mt-1 grid gap-x-6 md:grid-cols-2">
              {owing.map((c) => {
                const b = balanceOf(s, c.id);
                const pend = pendingOf(s, c.id);
                const days = oldestOpenDays(s, c.id, now);
                const late = days > 30;
                const ratio = Math.min(1, b / c.limit);
                return (
                  <li key={c.id} className="border-b border-rule">
                    <button onClick={() => onOpen(c.id)} className="-mx-2 w-[calc(100%+16px)] rounded-2xl px-2 py-3.5 text-start transition-colors hover:bg-paper-3">
                      <div className="flex items-center gap-3">
                        <Avatar short={initials(c.name)} hue={c.hue} size={42} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold">{tr(c.name)}</p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {late && <span className="rounded-full bg-stamp-soft px-2 py-0.5 text-[11px] font-semibold text-stamp-deep">{tr("{v0} days overdue", { v0: days })}</span>}
                            {!late && b > 0 && <span className="rounded-full bg-paper-3 px-2 py-0.5 text-[11px] font-medium text-ink-soft">{tr("Since")} {days === 0 ? tr("today") : tr("{v0} day{v1}", { v0: days, v1: days > 1 ? "s" : "" })}</span>}
                            {pend.length > 0 && <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[11px] font-semibold text-saffron-deep">{tr("{v0} to sign", { v0: pend.length })}</span>}
                            {ratio > 0.85 && <span className="rounded-full bg-saffron-soft px-2 py-0.5 text-[11px] font-semibold text-saffron-deep">{tr("Near limit")}</span>}
                          </div>
                        </div>
                        <Money value={b} className={cn("text-[17px] font-semibold", late && "text-stamp-deep")} />
                      </div>
                      <div className="mt-3 flex items-center gap-3 ps-[54px]">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-3">
                          <motion.div animate={{ width: `${ratio * 100}%` }} transition={{ duration: 0.6, ease }} className={cn("h-full rounded-full", late ? "bg-stamp" : ratio > 0.85 ? "bg-saffron" : "bg-majorelle")} />
                        </div>
                        <span className="tnum text-[11px] text-ink-soft">{tr("of")} {c.limit.toLocaleString("en-US")}  {tr("DH")}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            {settled.length > 0 && (
              <>
                <p className="mt-7 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-soft">{tr("All settled · {v0}", { v0: settled.length })}</p>
                <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                  {settled.map((c) => (
                    <li key={c.id}>
                      <button onClick={() => onOpen(c.id)} className="flex w-full items-center gap-3 rounded-2xl bg-paper-2 px-3 py-2.5 text-start shadow-[0_1px_0_var(--color-rule)]">
                        <Avatar short={initials(c.name)} hue={c.hue} size={34} />
                        <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{tr(c.name)}</span>
                        <span className="flex items-center gap-1 rounded-full bg-mint-soft px-2 py-0.5 text-[11px] font-semibold text-mint-deep"><Check className="size-3" strokeWidth={3} />  {tr("Settled")}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {list.length === 0 && <p className="mt-8 text-center text-[14px] text-ink-soft">{tr("No neighbour matches “{v0}”.", { v0: q })}</p>}
            <div className="h-20 md:hidden" aria-hidden />
          </>
        );
      })()}
      <button onClick={() => onAdd()} className="fixed bottom-[calc(84px+env(safe-area-inset-bottom))] end-4 z-20 grid size-14 place-items-center rounded-full bg-majorelle text-white shadow-[0_14px_30px_-10px_oklch(0.52_0.21_274/0.7)] md:hidden" aria-label={tr("Add to the karné")}><Plus className="size-6" /></button>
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
  if (!c) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  const b = balanceOf(s, c.id);
  const entries = s.entries.filter((e) => e.customerId === c.id && e.kind !== "topup").sort((x, y) => y.createdAt - x.createdAt);
  const reminder = tr("Salam {name}, this is {shop}. Your tab is {amount}. You can pay any time by scanning our Dafter QR code. Shukran!", { name: c.name.split(" ")[0], shop: s.merchant.name, amount: dhs(b) });
  const recordCash = async () => {
    const amount = parseFloat(cash.replace(",", "."));
    const r = await live.send({ type: "pay", id: newId("p"), customerId: c.id, amount, method: "cash" });
    if (r.ok) { toast(tr("Cash payment of {v0} recorded", { v0: dhs(amount) }), "ok"); setCash(""); } else toast(r.error ?? "Couldn't record", "err");
  };
  return (
    <Sheet open={!!id} onClose={onClose} title={tr(c.name)} wide>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[13px] text-ink-soft">{tr("Owes you")}</p>
          <Money value={b} className="font-serif text-[44px] leading-none" />
          <p className="mt-1 text-[12px] text-ink-soft">{tr("Limit")} {dhs(c.limit)}  {tr("· customer since")} {c.since} · {c.phone}</p>
        </div>
        <Avatar short={initials(c.name)} hue={c.hue} size={52} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <PrimaryButton onClick={() => onAdd(c.id)}><Plus className="size-4" />  {tr("Add credit")}</PrimaryButton>
        <a href={`https://wa.me/?text=${encodeURIComponent(reminder)}`} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 rounded-2xl bg-paper-3 px-4 py-4 text-[15px] font-semibold"><Send className="size-4" />  {tr("Remind")}</a>
      </div>
      {b > 0 && (
        <div className="mt-3 flex gap-2">
          <input inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} placeholder={tr("Cash received (DH)")} className={inputCls} />
          <button onClick={recordCash} disabled={!cash} className="shrink-0 rounded-2xl bg-ink px-4 text-[14px] font-semibold text-paper disabled:opacity-40"><Wallet className="inline size-4" />  {tr("Record")}</button>
        </div>
      )}
      <h3 className="mt-5 text-[14px] font-semibold">{tr("History")}</h3>
      <ul className="mt-1">
        {entries.map((e) => (
          <li key={e.id} className="flex items-center justify-between border-b border-rule py-2.5 text-[13px]">
            <span className="min-w-0">
              <span className="block truncate font-medium">{e.kind === "credit" ? e.items || "On credit" : tr("Payment by {v0}", { v0: tr(({ qr: "QR · bank card", tap: "tap on phone", cash: "cash", wallet: "wallet", voice: "voice", manual: "typed" } as Record<string, string>)[e.source]) })}</span>
              <span className="text-[11px] text-ink-soft">{relTime(e.createdAt, now)} · </span><StatusChip e={e} />
            </span>
            <span className={cn("tnum shrink-0 font-semibold", e.kind === "credit" ? "text-saffron-deep" : "text-mint-deep", e.status === "rejected" && "line-through opacity-50")}>{e.kind === "credit" ? "+" : "−"}{dhs(e.amount)}</span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function NewCustomerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const [f, setF] = useState({ name: "", phone: "", limit: "500", pin: "" });
  const submit = async () => {
    const r = await live.send({ type: "addCustomer", id: newId("c"), name: f.name, phone: f.phone, limit: parseFloat(f.limit), pin: f.pin });
    if (r.ok) { toast(tr("{v0} added to the karné", { v0: f.name }), "ok"); setF({ name: "", phone: "", limit: "500", pin: "" }); onClose(); } else toast(r.error ?? "Couldn't add", "err");
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr("New customer")}>
      <div className="space-y-3">
        <Field label={tr("Full name")}><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={tr("e.g. Salma Bennani")} /></Field>
        <Field label={tr("Phone")}><input className={inputCls} inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder={tr("+212 6…")} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={tr("Credit limit (DH)")}><input className={inputCls} inputMode="decimal" value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value })} /></Field>
          <Field label={tr("Their 4-digit PIN")} hint="Used to co-sign"><input className={inputCls} inputMode="numeric" maxLength={4} value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, "") })} /></Field>
        </div>
        <PrimaryButton onClick={submit} disabled={!f.name || f.pin.length !== 4}>{tr("Add customer")}</PrimaryButton>
      </div>
    </Sheet>
  );
}

/* ---------------------------- Add credit --------------------------- */

const LANGS = [
  { id: "ar-MA", label: "Darija" },
  { id: "fr-FR", label: "Français" },
  { id: "en-US", label: "English" },
];

function AddCreditSheet({ s, open, preset, onClose }: { s: LiveState; open: boolean; preset?: string; onClose: () => void }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const [lang, setLang] = useState("fr-FR");
  const sp = useSpeech(lang);
  const [mode, setMode] = useState<"items" | "voice">("items");
  const [customerId, setCustomerId] = useState<string | undefined>(preset);
  const [lines, setLines] = useState<ReceiptLine[]>([]);
  const [other, setOther] = useState({ name: "", price: "" });
  const [busy, setBusy] = useState(false);
  const source = useRef<"voice" | "manual">("manual");

  useEffect(() => { if (open) { setCustomerId(preset); setLines([]); setOther({ name: "", price: "" }); sp.setText(""); source.current = "manual"; } }, [open, preset]); // eslint-disable-line react-hooks/exhaustive-deps
  // voice fills the receipt with what was said
  useEffect(() => {
    if (!sp.text) return;
    const p = parseSpokenEntry(sp.text, s.customers);
    source.current = "voice";
    if (p.customerId) setCustomerId(p.customerId);
    if (p.amount !== undefined) setLines([{ name: p.items || "Groceries", qty: 1, price: p.amount }]);
  }, [sp.text, s.customers]);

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

  const submit = async () => {
    if (!c || !lines.length) return;
    setBusy(true);
    const r = await live.send({ type: "addCredit", id: newId("e"), customerId: c.id, amount: total, lines, source: source.current });
    setBusy(false);
    if (r.ok) { toast(live.offline ? tr("Saved offline. {v0} signs when you're back online.", { v0: c.name.split(" ")[0] }) : tr("Receipt sent to {v0} to co-sign", { v0: c.name.split(" ")[0] }), "ok"); onClose(); }
    else toast(r.error ?? "Couldn't add", "err");
  };

  return (
    <Sheet open={open} onClose={onClose} title={tr("Add to the karné")} wide>
      <Field label={tr("Who is buying?")} group>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {s.customers.map((x) => (
            <button key={x.id} onClick={() => setCustomerId(x.id)} className={cn("flex shrink-0 items-center gap-2 rounded-full border py-1 ps-1 pe-3 text-[13px] font-medium transition-colors", customerId === x.id ? "border-majorelle bg-majorelle text-white" : "border-rule bg-paper-2")}>
              <Avatar short={initials(x.name)} hue={x.hue} size={28} />{x.name.split(" ")[0] === "Mme" ? tr(x.name) : x.name.split(" ")[0]}
            </button>
          ))}
        </div>
      </Field>

      <div className="mt-4 grid grid-cols-2 rounded-2xl bg-paper-3 p-1 text-[13px] font-semibold">
        {(["items", "voice"] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} disabled={m === "voice" && !sp.supported} className={cn("flex items-center justify-center gap-1.5 rounded-xl py-2 disabled:opacity-40", mode === m ? "bg-paper-2 shadow-[0_1px_3px_rgb(13_14_20/0.12)]" : "text-ink-soft")}>
            {m === "items" ? <Keyboard className="size-4" /> : <Mic className="size-4" />}{m === "items" ? tr("Pick items") : tr("Speak")}
          </button>
        ))}
      </div>

      {mode === "voice" ? (
        <div className="mt-3 rounded-[22px] bg-paper-3 p-4">
          <div className="flex flex-wrap gap-1.5">
            {LANGS.map((l) => <button key={l.id} onClick={() => setLang(l.id)} className={cn("rounded-full px-3 py-1.5 text-[12px] font-semibold", lang === l.id ? "bg-ink text-paper" : "bg-paper-2 text-ink-soft")}>{tr(l.label)}</button>)}
          </div>
          <div className="mt-4 flex items-center gap-4">
            <button onClick={sp.listening ? sp.stop : () => { source.current = "voice"; sp.start(); }} aria-label={sp.listening ? tr("Stop listening") : tr("Start speaking")} className={cn("grid size-16 shrink-0 place-items-center rounded-full text-white transition-colors", sp.listening ? "cue bg-stamp" : "bg-majorelle")}>
              {sp.listening ? <MicOff className="size-6" /> : <Mic className="size-6" />}
            </button>
            <p className="min-h-[3em] text-[18px] font-medium leading-snug">{sp.text || <span className="text-ink-soft">{tr("“Zid l Fatima 86 dirham w nos, zit w sukkar”")}</span>}</p>
          </div>
          {sp.error && <p className="mt-3 text-[13px] text-stamp-deep">{tr(sp.error)}</p>}
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {CATALOG.map((p) => {
            const q = qtyOf(p.name);
            return (
              <button key={p.name} onClick={() => add(p.name, p.price)} aria-label={tr("{v0}, {v1} DH", { v0: tr(p.name), v1: p.price })} className={cn("group relative flex flex-col items-center rounded-2xl border px-1.5 py-2.5 text-center transition-[transform,background-color,border-color] duration-200 active:scale-95", q ? "border-majorelle bg-majorelle-soft" : "border-rule bg-paper-2")}>
                <ProductPhoto name={p.name} emoji={p.emoji} />
                <span className="mt-1.5 line-clamp-1 text-[12px] font-semibold">{tr(p.name)}</span>
                <span className="tnum text-[11px] text-ink-soft">{p.price.toFixed(2)}</span>
                {q > 0 && <motion.span key={q} initial={{ scale: 0.4 }} animate={{ scale: 1 }} className="absolute -right-1 -top-1 grid size-6 place-items-center rounded-full bg-majorelle text-[12px] font-bold text-white">{q}</motion.span>}
              </button>
            );
          })}
        </div>
      )}

      {mode === "items" && (
        <div className="mt-3 flex gap-2">
          <input className={cn(inputCls, "py-2.5 text-[14px]")} placeholder={tr("Other item")} value={other.name} onChange={(e) => setOther({ ...other, name: e.target.value })} />
          <input className={cn(inputCls, "w-28 py-2.5 text-[14px]")} placeholder={tr("Price")} inputMode="decimal" value={other.price} onChange={(e) => setOther({ ...other, price: e.target.value })} />
          <button onClick={() => { const pr = parseFloat(other.price.replace(",", ".")); if (other.name.trim() && pr > 0) { add(other.name.trim(), pr); setOther({ name: "", price: "" }); } }} aria-label={tr("Add other item")} className="grid shrink-0 place-items-center rounded-2xl bg-ink px-4 text-paper"><Plus className="size-4" /></button>
        </div>
      )}

      {lines.length > 0 && (
        <ul className="mt-4 divide-y divide-dashed divide-rule rounded-2xl border border-dashed border-rule bg-paper-2 px-3">
          {lines.map((l, i) => (
            <li key={`${l.name}-${l.price}`} className="flex items-center gap-2 py-2 text-[14px]">
              <span className="min-w-0 flex-1 truncate font-medium">{tr(l.name)}</span>
              <span className="flex items-center gap-1">
                <button onClick={() => bump(i, -1)} aria-label={tr("Remove one {v0}", { v0: l.name })} className="grid size-7 place-items-center rounded-full bg-paper-3 text-[16px] font-semibold">−</button>
                <span className="tnum w-6 text-center font-semibold">{l.qty}</span>
                <button onClick={() => bump(i, 1)} aria-label={tr("Add one {v0}", { v0: l.name })} className="grid size-7 place-items-center rounded-full bg-paper-3 text-[16px] font-semibold">+</button>
              </span>
              <span className="tnum w-24 text-end font-semibold">{(l.qty * l.price).toFixed(2)}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="sticky bottom-0 -mx-5 mt-4 border-t border-rule bg-paper-2/95 px-5 pb-1 pt-3 backdrop-blur">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-[13px] text-ink-soft">{c ? tr("{v0} DH left under {v1}'s limit", { v0: Math.max(0, headroom).toFixed(2), v1: c.name.split(" ")[0] }) : tr("Choose who is buying")}</span>
          <Money value={total} className="text-[24px] font-semibold tracking-[-0.03em]" />
        </div>
        <PrimaryButton onClick={submit} disabled={!c || !lines.length || busy}>
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4" />}
          {c && lines.length ? tr("Send {v0} to {v1} to sign", { v0: dhs(total), v1: c.name.split(" ")[0] }) : tr("Pick a customer and items")}
        </PrimaryButton>
        <p className="mt-2 text-center text-[12px] text-ink-soft">{c ? c.name.split(" ")[0] : tr("The customer")}  {tr("sees this exact receipt and must approve it.")}</p>
      </div>
    </Sheet>
  );
}

/* ----------------------------- Collect ----------------------------- */

function Collect({ s, offline }: { s: LiveState; offline: boolean }) {
  const tr = useT();
  const { base, isLocal } = useBaseUrl();
  const live = useLive();
  const toast = useToast();
  const [tapFor, setTapFor] = useState<string>("");
  const [tapAmt, setTapAmt] = useState("");
  const url = base ? `${base}/c?pay=${s.merchant.id}` : "";
  const tap = async () => {
    const amount = parseFloat(tapAmt.replace(",", "."));
    const r = await live.send({ type: "pay", id: newId("p"), customerId: tapFor, amount, method: "tap" });
    if (r.ok) { toast(offline ? tr("Tap accepted offline ({v0}). It will sync later.", { v0: dhs(amount) }) : tr("Tap payment {v0} settled", { v0: dhs(amount) }), "ok"); setTapAmt(""); }
    else toast(r.error ?? "Payment refused", "err");
  };
  return (
    <div>
      <h1 className="font-serif text-[38px] leading-none">{tr("Collect")}</h1>
      <p className="mt-1 text-[14px] text-ink-soft">{tr("Any Moroccan bank card or wallet. No terminal needed.")}</p>
      <div className="mt-5 grid gap-4 @min-[600px]:grid-cols-2">
        <section className="flex flex-col items-center rounded-[28px] bg-majorelle p-5 text-center text-white shadow-[0_24px_48px_-26px_oklch(0.52_0.21_274/0.9)] sm:p-6">
          <p className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.08em] text-white/80"><QrCode className="size-4" />  {tr("Scan to pay")}</p>
          <div className="mt-4 w-full max-w-[260px] rounded-[22px] bg-paper-2 p-4">
            {url ? <RealQR value={url} size={228} className="mx-auto aspect-square h-auto w-full max-w-[228px]" /> : <div className="aspect-square w-full" />}
          </div>
          <p className="mt-4 font-serif text-[26px] leading-none">{tr(s.merchant.name)}</p>
          <p className="mt-1.5 text-[13px] text-white/75">{tr("Point any phone camera here · all Moroccan bank cards")}</p>
          {url && <p className="mt-4 max-w-full break-all rounded-xl bg-white/10 px-3 py-2 font-mono text-[11px] text-white/70">{url}</p>}
          {isLocal && !url.includes("localhost") && url && <p className="mt-2 text-[11px] text-white/60">{tr("Phones must be on the same Wi-Fi as this computer.")}</p>}
        </section>
        <section className="rounded-[28px] bg-paper-2 p-6 shadow-[0_1px_0_var(--color-rule)]">
          <h2 className="text-[16px] font-semibold">{tr("Tap on phone")}</h2>
          <p className="mt-1 text-[13px] text-ink-soft">{offline ? tr("Offline: signed tokens, capped at 500 DH, synced later.") : tr("Contactless card or phone wallet.")}</p>
          <div className="mt-4 space-y-3">
            <Field label={tr("Customer")} group>
              <div className="flex flex-wrap gap-2">
                {s.customers.filter((c) => balanceOf(s, c.id) > 0).map((c) => (
                  <button key={c.id} onClick={() => setTapFor(c.id)} aria-pressed={tapFor === c.id} className={cn("flex items-center gap-2 rounded-full border py-1 ps-1 pe-3 text-start text-[13px] transition-colors", tapFor === c.id ? "border-majorelle bg-majorelle-soft text-majorelle" : "border-rule bg-paper-2")}>
                    <Avatar short={initials(c.name)} hue={c.hue} size={26} />
                    <span><span className="font-medium">{c.name.startsWith("Mme") ? tr(c.name) : c.name.split(" ")[0]}</span> <span className="tnum text-ink-soft">{Math.round(balanceOf(s, c.id))}  {tr("DH")}</span></span>
                  </button>
                ))}
              </div>
            </Field>
            <Field label={tr("Amount (DH)")}><input className={inputCls} inputMode="decimal" value={tapAmt} onChange={(e) => setTapAmt(e.target.value)} placeholder={tr("0.00")} /></Field>
            <PrimaryButton onClick={tap} disabled={!tapFor || !(parseFloat(tapAmt) > 0)}>{tr("Accept tap")}</PrimaryButton>
          </div>
          <label className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-paper-3 px-4 py-3 text-[13px]">
            <span><span className="block font-semibold">{tr("Simulate no network")}</span><span className="text-ink-soft">{live.queued ? tr("{v0} payment(s) waiting to sync", { v0: live.queued }) : tr("Test offline acceptance")}</span></span>
            <input type="checkbox" role="switch" className="peer sr-only" checked={live.forcedOffline} onChange={(e) => live.setForcedOffline(e.target.checked)} />
            <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-rule transition-colors duration-300 after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-paper-2 after:shadow-[0_1px_3px_oklch(0.2_0.03_272/0.3)] after:transition-transform after:duration-300 after:ease-[cubic-bezier(0.16,1,0.3,1)] peer-checked:bg-saffron peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-majorelle" />
          </label>
        </section>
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
  const p = (score - 300) / 550;
  const r = 92;
  const len = Math.PI * r;
  return (
    <div>
      <h1 className="font-serif text-[38px] leading-none">{tr("Grow")}</h1>
      <p className="mt-1 text-[14px] text-ink-soft">{tr("Your karné, read as a credit history.")}</p>
      <div className="mt-5 grid gap-4 @min-[600px]:grid-cols-2">
        <section className="rounded-[28px] bg-paper-2 p-6 shadow-[0_1px_0_var(--color-rule)]">
          <div className="relative mx-auto h-[118px] w-[220px]">
            <svg viewBox="0 0 220 118" className="absolute inset-0">
              <path d="M18 110 A92 92 0 0 1 202 110" fill="none" stroke="var(--color-paper-3)" strokeWidth="12" strokeLinecap="round" />
              <motion.path d="M18 110 A92 92 0 0 1 202 110" fill="none" stroke="var(--color-majorelle)" strokeWidth="12" strokeLinecap="round" strokeDasharray={len} animate={{ strokeDashoffset: len * (1 - p) }} transition={{ duration: 1.1, ease }} />
            </svg>
            <div className="absolute inset-x-0 bottom-0 text-center">
              <Money value={score} digits={0} unit={false} className="font-serif text-[48px] leading-none" />
              <p className="text-[11px] text-ink-soft">{tr("Dafter Score · financing opens at {v0}", { v0: OFFER_THRESHOLD })}</p>
            </div>
          </div>
          <ul className="mt-4 space-y-3">
            {factors.map((f) => (
              <li key={f.label}>
                <div className="flex justify-between text-[13px]"><span className="text-ink-soft">{tr(f.label)}</span><span className="tnum font-semibold">{f.value}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-paper-3"><motion.div animate={{ width: `${Math.round(f.weight * 100)}%` }} transition={{ duration: 0.8, ease }} className="h-full rounded-full bg-majorelle" /></div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[12px] text-ink-soft">{tr("Every co-signed line and every repayment moves this score. It updates live.")}</p>
        </section>
        <section className="rounded-[28px] bg-ink p-6 text-paper">
          {s.offer ? (
            <>
              <p className="text-[13px] text-ink-300">{s.offer.status === "accepted" ? tr("Financing active") : tr("Offer unlocked by your karné")}</p>
              <Money value={s.offer.amount} digits={0} className="mt-1 font-serif text-[52px] leading-none" />
              <dl className="mt-4 space-y-2 text-[13px]">
                {[["Paid to", s.offer.partner], ["Cost", s.offer.rate], ["Repayment", s.offer.repay], ["Lender", "Licensed partner bank"]].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-ink-800 pb-2"><dt className="text-ink-300">{k}</dt><dd className="text-end font-medium">{v}</dd></div>
                ))}
              </dl>
              {s.offer.status === "accepted" ? (
                <p className="mt-5 flex items-center gap-2 rounded-2xl bg-mint/15 px-4 py-3 text-[14px] text-[oklch(0.85_0.1_165)]"><Truck className="size-4" />  {tr("Atlas Distribution paid · delivery tomorrow")}</p>
              ) : (
                <PrimaryButton className="mt-5" onClick={async () => { const r = await live.send({ type: "acceptOffer" }); toast(r.ok ? "Supplier paid. Stock arrives tomorrow." : r.error ?? "Error", r.ok ? "ok" : "err"); }}>{tr("Accept and pay supplier")}</PrimaryButton>
              )}
            </>
          ) : (
            <>
              <p className="text-[13px] text-ink-300">{tr("Stock financing")}</p>
              <p className="mt-2 font-serif text-[30px] leading-tight">{tr("Opens at a score of {v0}.", { v0: OFFER_THRESHOLD })}</p>
              <p className="mt-3 text-[14px] text-ink-300">{tr("You are")} {Math.max(0, OFFER_THRESHOLD - score)}  {tr("points away. Signed entries and digital repayments raise it fastest.")}</p>
            </>
          )}
        </section>
      </div>
      <div className="mt-6 flex flex-wrap gap-2"><GhostButton className="sm:w-auto" onClick={() => { logout("staff"); }}>{tr("Log out")}</GhostButton><GhostButton className="sm:w-auto" onClick={async () => { if (confirmReset()) { await live.send({ type: "reset" }); toast("Demo data reset", "info"); } }}>{tr("Reset demo data")}</GhostButton></div>
    </div>
  );
}

function confirmReset() {
  return typeof window !== "undefined" && window.confirm("Reset all demo data for every device?");
}

