"use client";

import { parseAmount } from "@/lib/digits";
import { useLang, useT } from "@/lib/i18n";

import { AnimatePresence, motion } from "motion/react";
import { Receipt } from "./receipt";
import { api, brandLabel, fetchMe, logout, useBackButtonLogout, useMe, type Card, type Preview } from "./auth-client";
import { ProfileSheet } from "./profile";
import { PreviewBubble } from "./login";
import { ArrowDownLeft, ArrowUpRight, BadgeCheck, Check, CreditCard, Delete, Fingerprint, KeyRound, LoaderCircle, Mail, MessageSquareText, Plus, QrCode, ReceiptText, Settings, ShieldCheck, Sparkles, Store, Users, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { money } from "@/lib/money";
import { Avatar } from "@/components/dafter/ui";
import { newId, useLive } from "@/lib/live/client";
import { balanceOf, pendingOf, toConfirmOf, type Entry, type LiveState, type SignMethod } from "@/lib/live/model";
import { haptic, requestMotionPermission, tabTransition, tabVariants, useTabDirection } from "./kit";
import { Tilt3D, AppShell, biometricAvailable, ConnectionPill, DotMoney, ease, GhostButton, inputCls, PrimaryButton, RealQR, Rise, ScreenHead, Skeleton, useRelTime, Sheet, ToastProvider, useNow, useToast, verifyBiometric } from "./kit";
import { initials } from "./merchant";
import { Companion, DotMatrix, fx, Mercury, SnowGlobe } from "./fx2";
import { ShopPhoto } from "./shop-photo";
import { NotifySettings } from "./notify-settings";
import { ShopShelf } from "./items";
import { PaymentRequests } from "./payment-requests";
import { FreshShopNote, GetStarted, MyShopsSheet, ShopSwitcher, useMyShops } from "./my-shops";

type TabId = "tab" | "pay" | "pass";
const dhs = (n: number) => money(n);

export function CustomerLive() {
  return (
    <ToastProvider>
      <Customer />
    </ToastProvider>
  );
}

function Customer() {
  useBackButtonLogout("customer");
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const [me, setMe] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<TabId>("tab");
  const { dir: pageDir } = useLang();
  const tabOrderDir = useTabDirection(["tab", "pay", "pass"] as const, tab);
  const [signing, setSigning] = useState<string | null>(null);
  const [fraudSeen, setFraudSeen] = useState<string | null>(null);
  const [topUp, setTopUp] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [profile, setProfile] = useState(false);
  const { me: meFull, refresh: refreshMe } = useMe();
  const s = live.state;
  // one karné per shop: the shops I belong to, with my balance in each
  const shops = useMyShops(s, (shop) => {
    // a shop just added me: say so, celebrate, and open that shop's karné
    toast(tr("{v} added you as a customer", { v: shop.name }), "ok");
    fx.burst("success");
    fx.react("happy", tr("You have a karné at {v}", { v: shop.name }));
    live.setStore(shop.id);
  });
  const [shopsOpen, setShopsOpen] = useState(false);
  const inMine = !!live.storeId && shops.mine.some((m) => m.id === live.storeId);
  useEffect(() => {
    if (shops.loaded && shops.mine.length && !inMine) live.setStore(shops.mine[0].id);
  }, [shops.loaded, shops.mine, inMine]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    (async () => {
      const q = new URLSearchParams(window.location.search);
      const m = await fetchMe();
      setMe(m.customerId);
      if (q.get("pay")) setTab("pay");
      // "See the receipt" from an email opens that receipt
      if (q.get("receipt")) setReceipt(q.get("receipt"));
      setReady(true);
    })();
  }, []);

  // new signature request for me → buzz + open it
  const known = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!s || !me) return;
    const pend = [...pendingOf(s, me), ...toConfirmOf(s, me)];
    const fresh = pend.filter((e) => !known.current.has(e.id));
    if (known.current.size > 0 && fresh.length) {
      toast(tr(fresh[0].kind === "payment" ? "{v0} recorded your cash payment of {v1}. Please confirm." : "{v0} added {v1}. Please confirm.", { v0: s.merchant.name, v1: dhs(fresh[0].amount) }), "warn");
      fx.react("wow");
      setSigning(fresh[0].id);
    }
    pend.forEach((e) => known.current.add(e.id));
    if (known.current.size === 0) known.current.add("__init__");
  }, [s, me, toast, tr]);

  // "the card appears in my account": a card added in the profile sheet lands in the stack
  const cardIds = useRef<Set<string> | null>(null);
  const cards = meFull?.user?.cards ?? [];
  useEffect(() => {
    if (!meFull) return;
    const ids = new Set(cards.map((c) => c.id));
    if (cardIds.current) {
      const added = cards.find((c) => !cardIds.current!.has(c.id));
      if (added) {
        // cards live in the profile sheet, which shows the new card itself
        fx.burst("card");
        fx.react("happy", tr("Your new card is in your wallet"));
      }
    }
    cardIds.current = ids;
  }, [meFull]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready || !shops.loaded) return <Booting />;
  if (!me) {
    if (typeof window !== "undefined") window.location.replace(`/login?role=customer&next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    return <Booting />;
  }
  // no shop has added me yet: the real dashboard, with how to get started (it updates by itself)
  if (!shops.mine.length) {
    const name = meFull?.user?.name ?? "";
    return (
      <AppShell
        tabs={[{ id: "tab" as const, label: tr("Account"), icon: Wallet }]} tab="tab" onTab={() => {}} title={tr("Customer app · {v0}", { v0: name })} onLogout={() => logout("customer")}
        status={<ConnectionPill connected={live.connected} offline={live.offline} queued={live.queued} />}
      >
        <ScreenHead kicker={tr("Salam,")} title={<span className="text-gradient">{name.split(" ")[0]}</span>}>
          <button onClick={() => setProfile(true)} aria-label={tr("Profile and cards")} className="press relative rounded-full ring-2 ring-majorelle-bright/60 ring-offset-2 ring-offset-[#070820]">
            <Avatar short={initials(name || "?")} hue={250} size={48} />
            <span className="absolute -bottom-0.5 -end-0.5 grid size-5 place-items-center rounded-full bg-majorelle text-white ring-2 ring-[#070820]"><Settings className="size-3" /></span>
          </button>
        </ScreenHead>
        <PaymentRequests />
        <ManagedBadge user={meFull?.user} />
        <GetStarted contact={meFull?.user?.phone || meFull?.user?.email} />
        <ProfileSheet open={profile} onClose={() => setProfile(false)} me={meFull} refresh={refreshMe} />
      </AppShell>
    );
  }
  if (!s || !inMine) return <Booting />;
  const customer = s.customers.find((c) => c.id === me);
  if (!customer) return <Booting />;

  const pend = pendingOf(s, customer.id);
  const tabDir = tabOrderDir * (pageDir === "rtl" ? -1 : 1);
  const alert = s.alerts.find((a) => a.customerId === customer.id && a.status === "blocked");
  const tabs = [
    { id: "tab" as const, label: tr("Account"), icon: Wallet, badge: pend.length },
    { id: "pay" as const, label: tr("Pay"), icon: QrCode },
    { id: "pass" as const, label: tr("Pass"), icon: BadgeCheck },
  ];

  return (
    <AppShell
      tabs={tabs} tab={tab} onTab={setTab} title={tr("Customer app · {v0}", { v0: tr(customer.name) })} onLogout={() => logout("customer")}
      status={<ConnectionPill connected={live.connected} offline={live.offline} queued={live.queued} onToggle={() => live.setForcedOffline(!live.forcedOffline)} />}
    >
      <ShopSwitcher mine={shops.mine} currentId={live.storeId} onOpen={() => setShopsOpen(true)} />
      <ManagedBadge user={meFull?.user} />
      {(() => { const cur = shops.mine.find((m) => m.id === live.storeId); return cur?.fresh ? <FreshShopNote shop={cur} /> : null; })()}
      {alert && fraudSeen !== alert.id && (
        <motion.button initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} onClick={() => setFraudSeen(alert.id)} className="press mb-4 flex w-full items-start gap-3 rounded-[24px] border border-stamp/40 bg-stamp-soft p-4 text-start shadow-[0_20px_40px_-24px_rgb(255_90_78/0.6)]">
          <span className="-my-2 shrink-0" aria-hidden><Companion id="aman" size={64} mood="wow" /></span>
          <span>
            <span className="block text-[15px] font-semibold text-stamp-deep">{tr("We stopped a {amount} transfer", { amount: dhs(alert.amount) })}</span>
            <span className="block text-[13px] text-ink-soft">{tr("New Android phone in {v0}, right after your SIM was re-issued. Your money did not move. Wallet transfers are locked; shop tabs still work.", { v0: tr(alert.city) })}</span>
          </span>
        </motion.button>
      )}
      <AnimatePresence mode="wait" initial={false} custom={tabDir}>
        <motion.div key={tab} custom={tabDir} variants={tabVariants} initial="enter" animate="center" exit="exit" transition={tabTransition}>
          {tab === "tab" && <MyTab s={s} id={customer.id} onSign={setSigning} onTopUp={() => setTopUp(true)} onReceipt={(rid) => { requestMotionPermission(); setReceipt(rid); }} onProfile={() => setProfile(true)} />}
          {tab === "pay" && <Pay s={s} id={customer.id} locked={!!alert} offline={live.offline} cards={cards} onAddCard={() => setProfile(true)} />}
          {tab === "pass" && <Pass s={s} id={customer.id} />}
        </motion.div>
      </AnimatePresence>
      <SignSheet s={s} entryId={signing} onClose={() => setSigning(null)} />
      <TopUpSheet s={s} id={customer.id} cards={cards} open={topUp} onClose={() => setTopUp(false)} />
      <ReceiptSheet s={s} entryId={receipt} onClose={() => setReceipt(null)} canEmail={!!meFull?.user?.emailVerified} onAddEmail={() => { setReceipt(null); setProfile(true); }} />
      <ProfileSheet open={profile} onClose={() => setProfile(false)} me={meFull} refresh={refreshMe} />
      <MyShopsSheet open={shopsOpen} onClose={() => setShopsOpen(false)} mine={shops.mine} currentId={live.storeId}
        onPick={(id) => { known.current = new Set(); live.setStore(id); }} />
    </AppShell>
  );
}

function Booting() {
  const tr = useT();
  return (
    <div className="app-modern min-h-dvh px-4 pb-10 pt-[max(env(safe-area-inset-top),18px)]" aria-busy="true" aria-label={tr("Loading…")}>
      <div className="mx-auto max-w-[520px]">
        <Skeleton className="h-16 rounded-[22px]" />
        <div className="mt-6 flex items-end justify-between"><div><Skeleton className="h-3.5 w-16" /><Skeleton className="mt-2 h-8 w-32" /></div><Skeleton className="size-12 rounded-full" /></div>
        <Skeleton className="mt-6 h-48 rounded-[30px]" />
        <Skeleton className="mt-4 h-40 rounded-[30px]" />
        <div className="mt-6 grid grid-cols-3 gap-2">{[0, 1, 2].map((k) => <Skeleton key={k} className="h-28 rounded-[20px]" />)}</div>
      </div>
    </div>
  );
}

/* ------------------------------ PIN pad ----------------------------- */

export function PinPad({ value, onChange, disabled, error }: { value: string; onChange: (v: string) => void; disabled?: boolean; error?: boolean }) {
  const tr = useT();
  return (
    <div dir="ltr" className="mx-auto mt-4 max-w-[300px]">
      <motion.div className="flex justify-center gap-3.5" aria-label={tr("{v0} of 4 digits entered", { v0: value.length })} animate={error ? { x: [0, -8, 8, -5, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn("size-4 rounded-full transition-[background-color,box-shadow,transform] duration-200", value.length > i ? "scale-110 bg-gradient-to-br from-[#b0a6ff] to-[#5b4bff] shadow-[0_0_14px_rgb(122_106_255/0.9)]" : error ? "bg-stamp/30 ring-1 ring-stamp/60" : "bg-white/[0.06] ring-1 ring-white/15")} />
        ))}
      </motion.div>
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map((k, i) =>
          k === "" ? <span key={i} /> : (
            <button
              key={i}
              disabled={disabled}
              aria-label={k === "del" ? tr("Delete") : k}
              onClick={() => onChange(k === "del" ? value.slice(0, -1) : (value + k).slice(0, 4))}
              className={cn("tnum grid h-[58px] place-items-center rounded-[20px] text-[24px] font-semibold transition-[transform,background-color] duration-150 ease-out active:scale-[0.94] disabled:opacity-40", k === "del" ? "text-ink-soft hover:bg-white/[0.06]" : "border border-white/[0.08] bg-gradient-to-b from-white/[0.09] to-white/[0.03] shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] hover:from-white/[0.13] active:bg-majorelle/40")}
            >
              {k === "del" ? <Delete className="size-5 rtl:-scale-x-100" /> : k}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

/* ------------------------------ My tab ----------------------------- */

function MyTab({ s, id, onSign, onTopUp, onReceipt, onProfile }: { s: LiveState; id: string; onSign: (id: string) => void; onTopUp: () => void; onReceipt: (id: string) => void; onProfile: () => void }) {
  const tr = useT();
  const relTime = useRelTime();
  const now = useNow();
  const c = s.customers.find((x) => x.id === id)!;
  const owed = balanceOf(s, id);
  const pend = pendingOf(s, id);
  const used = Math.min(1, owed / Math.max(1, c.limit));
  const mine = s.entries.filter((e) => e.customerId === id && e.status !== "pending").sort((a, b) => b.createdAt - a.createdAt).slice(0, 12);
  const label = (e: Entry) => (e.kind === "credit" ? e.items || "On credit" : e.kind === "topup" ? "Wallet top-up" : `Paid by ${e.source === "wallet" ? "wallet" : e.source === "cash" ? "cash" : "card"}`);
  const coins = Math.max(3, Math.min(24, Math.round(c.wallet / 25)));
  // the wallet grew (a top-up): once its sheet has closed, coins fall into the globe with a little jingle
  const [coinDrop, setCoinDrop] = useState(0);
  const lastWallet = useRef(c.wallet);
  useEffect(() => {
    const grew = c.wallet > lastWallet.current + 0.001;
    lastWallet.current = c.wallet;
    if (!grew) return;
    const t = window.setTimeout(() => { setCoinDrop((n) => n + 1); haptic("coins"); }, 1900);
    return () => window.clearTimeout(t);
  }, [c.wallet]);
  return (
    <div>
      <ScreenHead kicker={tr("Salam,")} title={<span className="text-gradient">{tr(c.name.split(" ")[0])}</span>}>
        <button onClick={onProfile} aria-label={tr("Profile and cards")} className="press relative rounded-full ring-2 ring-majorelle-bright/60 ring-offset-2 ring-offset-[#070820]">
          <Avatar short={initials(c.name)} hue={c.hue} size={48} />
          <span className="absolute -bottom-0.5 -end-0.5 grid size-5 place-items-center rounded-full bg-majorelle text-white ring-2 ring-[#070820]"><Settings className="size-3" /></span>
        </button>
      </ScreenHead>

      {/* QRs the shop addressed to me: pay remotely, no scan needed (first thing on the screen) */}
      <PaymentRequests />

      {/* the two numbers that matter */}
      <div className="mt-5 grid gap-3 @min-[620px]:grid-cols-[1.2fr_1fr]">
        <Rise i={0}>
          <Tilt3D max={6} round="rounded-[30px]">
            <section className="hero-majorelle relative h-full overflow-hidden rounded-[30px] p-5 text-white shadow-[0_34px_70px_-34px_rgb(91_75_255/0.95),inset_0_1px_0_rgb(255_255_255/0.3)] sm:p-6">
              <span aria-hidden className="zellige pointer-events-none absolute inset-0 opacity-[0.1]" />
              <p className="relative text-[13px] font-medium text-white/80">{tr("You owe {shop}", { shop: s.merchant.name ? tr(s.merchant.name) : tr("the shop") })}</p>
              <DotMoney value={owed} className="relative mt-3 text-[38px]" color="#ffffff" />
              <div className="relative mt-4 h-2 overflow-hidden rounded-full bg-white/15" aria-hidden>
                <motion.div initial={{ width: 0 }} animate={{ width: `${used * 100}%` }} transition={{ duration: 0.9, ease }} className={cn("h-full rounded-full", used > 0.85 ? "bg-[#ffb020]" : "bg-gradient-to-r from-[#5cf0c8] to-[#ffffff]")} />
              </div>
              <p className="relative mt-2 text-[12px] text-white/75">{owed > 0 ? tr("{v0} left of your {v1} limit · no interest", { v0: dhs(Math.max(0, c.limit - owed)), v1: dhs(c.limit) }) : tr("All settled. Shukran!")}</p>
            </section>
          </Tilt3D>
        </Rise>
        <Rise i={1}>
          <section className="hero-zellige relative h-full overflow-hidden rounded-[30px] p-5 text-white shadow-[0_34px_70px_-34px_rgb(20_184_176/0.8),inset_0_1px_0_rgb(255_255_255/0.25)] sm:p-6">
            <span aria-hidden className="zellige pointer-events-none absolute inset-0 opacity-[0.12]" />
            <div className="relative flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[13px] font-medium text-white/85"><Wallet className="size-4" />{tr("My wallet")}</p>
                <DotMoney value={c.wallet} className="mt-3 text-[28px]" color="#eafff8" />
                <p className="mt-2 text-[12px] text-white/75">{tr("Money you have, ready to pay any shop")}</p>
              </div>
              <div className="flex shrink-0 flex-col items-center">
                <SnowGlobe className="size-[92px]" showLabel={false} drop={coinDrop} items={Array.from({ length: coins }, () => "🪙")} label={tr("Shake to count your coins")} onShake={() => fx.react("wow", tr("{n} coins jingling in your wallet!", { n: coins }))} />
                <span className="mt-1 text-[10.5px] font-semibold text-white/70">{tr("Shake me")}</span>
              </div>
            </div>
            <button onClick={onTopUp} className="press relative mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#5cf0c8] py-3.5 text-[15px] font-semibold text-[#03302a] shadow-[0_14px_30px_-14px_rgb(0_0_0/0.6)]">
              <Plus className="size-4" strokeWidth={2.6} />{tr("Top up")}
            </button>
          </section>
        </Rise>
      </div>

      {/* waiting for my signature */}
      {pend.map((e) => (
        <motion.button key={e.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} onClick={() => onSign(e.id)} className="cue press mt-3 flex w-full items-center gap-3 rounded-[24px] border border-saffron/40 bg-saffron-soft p-4 text-start">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-saffron text-[#2a1a00]"><Fingerprint className="size-5" /></span>
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{tr("Check & sign")} <span className="tnum">{dhs(e.amount)}</span></span><span className="block truncate text-[12px] text-ink-soft">{tr(e.items || "On credit")} · {relTime(e.createdAt, now)}</span></span>
          <span className="rounded-full bg-saffron px-3 py-1.5 text-[12px] font-bold text-[#2a1a00]">{tr("Review")}</span>
        </motion.button>
      ))}
      {/* cash I paid at the counter: I confirm it, so both sides hold the same record */}
      {toConfirmOf(s, id).map((e) => (
        <motion.button key={e.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} onClick={() => onSign(e.id)} className="cue press mt-3 flex w-full items-center gap-3 rounded-[24px] border border-mint/40 bg-mint-soft p-4 text-start">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-mint text-[#03302a]"><Wallet className="size-5" /></span>
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{tr("Confirm cash payment")} <span className="tnum">{dhs(e.amount)}</span></span><span className="block truncate text-[12px] text-ink-soft">{tr(s.merchant.name)} · {relTime(e.createdAt, now)}</span></span>
          <span className="rounded-full bg-mint px-3 py-1.5 text-[12px] font-bold text-[#03302a]">{tr("Review")}</span>
        </motion.button>
      ))}

      {/* the store's items: published by the owner, next to the everyday catalog */}
      <Rise i={2}><ShopShelf s={s} /></Rise>


      <Rise i={3}>
        <div className="mt-7 flex items-baseline justify-between"><h2 className="text-[17px] font-semibold tracking-[-0.02em]">{tr("My receipts")}</h2><span className="text-[12px] text-ink-soft">{tr("Tap to see items")}</span></div>
        <ul className="glass mt-3 overflow-hidden rounded-[24px]">
          {mine.length === 0 && (
            <li className="flex items-center gap-3 p-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-majorelle/20 text-majorelle-bright"><ReceiptText className="size-5" /></span>
              <span className="text-[13.5px]"><b className="block font-semibold">{tr("No receipts yet")}</b><span className="text-ink-soft">{tr("When the shop adds what you took, it appears here for you to sign.")}</span></span>
            </li>
          )}
          {mine.map((e) => {
            const plus = e.kind === "credit";
            const top = e.kind === "topup";
            return (
              <li key={e.id} className="border-b border-white/[0.06] last:border-0">
                <button onClick={() => onReceipt(e.id)} className="flex w-full items-center gap-3 px-4 py-3.5 text-start transition-colors duration-150 hover:bg-white/[0.04] active:bg-white/[0.07]">
                  <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl", plus ? "bg-saffron-soft text-saffron-deep" : top ? "bg-mint-soft text-mint-deep" : "bg-majorelle-soft text-majorelle-bright")}>
                    {plus ? <ArrowUpRight className="size-[18px]" /> : top ? <Plus className="size-[18px]" /> : <ArrowDownLeft className="size-[18px]" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[14.5px] font-medium", (e.status === "rejected" || e.status === "expired") && "line-through opacity-50")}>{tr(label(e))}</span>
                    <span className="text-[12px] text-ink-soft">{relTime(e.createdAt, now)}{e.status === "pending_elder_otp" ? tr(" · waiting for the elder's SMS code") : e.status === "expired" ? tr(" · expired, not added") : e.confirmedBy === "ELDER_SMS_OTP" ? tr(" · confirmed by the elder's code") : e.status === "rejected" ? tr(" · refused") : e.lines ? tr(" · {v0} item{v1}", { v0: e.lines.length, v1: e.lines.length > 1 ? "s" : "" }) : ""}</span>
                  </span>
                  <span className={cn("tnum text-[15px] font-semibold", plus ? "text-ink" : "text-mint-deep")}>{money(plus || top ? e.amount : -e.amount, 2, undefined, true)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Rise>
    </div>
  );
}

/* ------------------------------ Top up ----------------------------- */

function TopUpSheet({ s, id, cards, open, onClose }: { s: LiveState; id: string; cards: Card[]; open: boolean; onClose: () => void }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const [amount, setAmount] = useState(100);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const c = s.customers.find((x) => x.id === id);
  const card = cards[cards.length - 1];
  useEffect(() => { if (open) { setDone(false); setAmount(100); } }, [open]);
  const go = async () => {
    setBusy(true);
    fx.react("think");
    await new Promise((r) => setTimeout(r, 700));
    const r = await live.send({ type: "topUp", id: newId("t"), customerId: id, amount });
    setBusy(false);
    if (r.ok) { setDone(true); fx.burst("coins"); fx.react("happy", tr("More coins in the globe!")); window.setTimeout(onClose, 1700); }
    else { fx.react("sad"); toast(r.error ?? "Top up failed", "err"); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={tr("Top up my wallet")}>
      {done ? (
        <div className="flex flex-col items-center py-6 text-center">
          <Celebrate />
          <p className="mt-4 text-[28px] font-semibold tracking-[-0.04em]"><span className="tnum">+{dhs(amount)}</span></p>
          <p className="text-[14px] text-ink-soft">{tr("Your wallet now has")} <span className="tnum">{dhs(c?.wallet ?? 0)}</span></p>
        </div>
      ) : (
        <>
          <p className="text-center text-[13px] text-ink-soft">{tr("Wallet balance")} <span className="tnum">{dhs(c?.wallet ?? 0)}</span></p>
          <div className="mt-2 flex items-baseline justify-center gap-2" dir="ltr">
            <DotMatrix text={String(amount)} dot={5} gap={1.4} color="#5cf0c8" animate ariaLabel={`${amount} DH`} className="text-[56px] font-semibold" />
            <span className="text-[22px] font-semibold text-ink-soft">{tr("DH")}</span>
          </div>
          <div className="mt-5 grid grid-cols-4 gap-2">
            {[50, 100, 200, 500].map((v) => (
              <button key={v} onClick={() => setAmount(v)} className={cn("press tnum rounded-2xl py-3 text-[15px] font-semibold transition-colors", amount === v ? "bg-gradient-to-b from-[#5cf0c8] to-[#14b8b0] text-[#03302a]" : "border border-white/10 bg-white/[0.05]")}>{v}</button>
            ))}
          </div>
          <div className="mt-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <span className="grid h-9 w-12 place-items-center rounded-lg bg-gradient-to-br from-[#2b2350] to-[#0b0c2c]"><CreditCard className="size-4 text-majorelle-bright" /></span>
            <span className="flex-1"><span className="block text-[14px] font-semibold">{card ? `${brandLabel(card.brand)} •• ${card.last4}` : tr("Bank card •• 4821")}</span><span className="block text-[12px] text-ink-soft">{tr("Any Moroccan bank · through the HPS switch")}</span></span>
            <Check className="size-4 text-mint" />
          </div>
          <PrimaryButton className="mt-4" onClick={go} disabled={busy}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}{tr("Add")} <span className="tnum">{dhs(amount)}</span></PrimaryButton>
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
    if (r.ok) { toast(tr("Receipt sent to {v0}", { v0: r.sentTo }), "ok"); fx.react("happy"); setPreview(r.preview ?? null); } else toast(r.error ?? "Couldn't send", "err");
  };
  return (
    <Sheet open={!!e} onClose={onClose} title={e?.kind === "credit" ? tr("Receipt") : e?.kind === "topup" ? tr("Wallet top-up") : tr("Payment")}>
      {/* the receipt tilts with the phone (motion sensor) and catches a light sheen */}
      {e && <Tilt3D max={6} round="rounded-[22px]"><Receipt s={s} e={e} /></Tilt3D>}
      {e && e.kind === "credit" && (
        <GhostButton onClick={email} disabled={sending} className="mt-3 py-3.5 text-[14px]">{sending ? <LoaderCircle className="size-4 animate-spin" /> : <Mail className="size-4" />} {canEmail ? tr("Email me this receipt") : tr("Add your email to get receipts")}</GhostButton>
      )}
      {preview && <PreviewBubble p={preview} />}
    </Sheet>
  );
}

/** Burst of brand-coloured dots around a check: success moments. */
export function Celebrate() {
  const dots = Array.from({ length: 16 }, (_, i) => i);
  const colors = ["#7a6aff", "#19d3a2", "#ffb020", "#ff7a4d", "#b25cff", "#14b8b0"];
  return (
    <span className="relative grid size-24 place-items-center">
      {dots.map((i) => {
        const a = (i / dots.length) * Math.PI * 2;
        return (
          <motion.span key={i} aria-hidden className="absolute size-2 rounded-full" style={{ background: colors[i % colors.length] }}
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }} animate={{ x: Math.cos(a) * 72, y: Math.sin(a) * 72, opacity: 0, scale: 0.4 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.1 }} />
        );
      })}
      <motion.span initial={{ scale: 0.5, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 16 }} className="grid size-24 place-items-center rounded-full bg-gradient-to-b from-[#5cf0c8] to-[#0fa98a] text-white shadow-[0_18px_40px_-12px_rgb(25_211_162/0.8),inset_0_2px_0_rgb(255_255_255/0.4)]">
        <Check className="size-11" strokeWidth={3} />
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
  // a cash repayment the shop recorded: the customer confirms it the same way they sign a line
  const cash = e?.kind === "payment";
  const [method, setMethod] = useState<SignMethod>("pin");
  const [bioOk, setBioOk] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const [done, setDone] = useState<SignMethod | null>(null);

  useEffect(() => { biometricAvailable().then((ok) => { setBioOk(ok); if (ok) setMethod("fingerprint"); }); }, []);
  useEffect(() => { if (entryId) { setPin(""); setDone(null); setBad(false); } }, [entryId]);

  const sign = async (m: SignMethod, p?: string) => {
    if (!e || !c) return;
    setBusy(true); setBad(false);
    if (m === "fingerprint") {
      const ok = await verifyBiometric(c.id, c.name);
      if (!ok) { setBusy(false); fx.react("sad"); toast(tr("Fingerprint not confirmed. Try again or use your PIN."), "err"); return; }
    }
    const r = await live.send({ type: "sign", entryId: e.id, method: m, pin: p });
    setBusy(false);
    if (r.ok) { setDone(m); haptic("seal"); fx.burst("success"); fx.react("happy", tr("Same receipt on both phones.")); window.setTimeout(onClose, 1700); }
    else { setBad(true); fx.react("sad"); toast(r.error ?? "Couldn't sign", "err"); setPin(""); }
  };
  useEffect(() => { if (pin.length === 4) sign("pin", pin); }, [pin]); // eslint-disable-line react-hooks/exhaustive-deps

  const reject = async () => {
    if (!e) return;
    const r = await live.send({ type: "reject", entryId: e.id });
    toast(r.ok ? tr(cash ? "{v0} has been told the payment isn't right." : "Refused. {v0} has been told.", { v0: s.merchant.first }) : r.error ?? "Error", r.ok ? "warn" : "err");
    fx.react("think");
    onClose();
  };

  return (
    <Sheet open={!!e} onClose={onClose} title={done ? undefined : cash ? tr("{v0} recorded a cash payment", { v0: tr(s.merchant.name) }) : tr("{v0} added a line", { v0: tr(s.merchant.name) })}>
      {!e || !c ? null : done || (cash ? e.confirm === "confirmed" : e.status === "signed") ? (
        <div className="flex flex-col items-center py-6 text-center">
          <Celebrate />
          <p className="mt-4 text-[30px] font-semibold tracking-[-0.04em]">{tr(cash ? "Confirmed" : "Signed")}</p>
          <p className="text-[14px] text-ink-soft">{tr("By {v0}. You and {v1} now hold the same copy.", { v0: tr(done ?? e.signedWith ?? "PIN"), v1: tr(s.merchant.first) })}</p>
        </div>
      ) : (
        <>
          <p className="flex items-center gap-2 text-[14px] font-medium"><ShieldCheck className="size-4 shrink-0 text-mint" />{tr(cash ? "Only confirm if you gave this cash to the shop." : "Check every item. Only sign if this is what you took.")}</p>
          <div className="mt-3"><Receipt s={s} e={e} compact /></div>
          {cash
            ? <p className="mt-2 text-center text-[12px] text-ink-soft">{tr("Your tab is now")} <b className="tnum text-ink">{dhs(balanceOf(s, c.id))}</b></p>
            : <p className="mt-2 text-center text-[12px] text-ink-soft">{tr("Your tab becomes")} <b className="tnum text-ink">{dhs(balanceOf(s, c.id) + e.amount)}</b> {tr("after signing")}</p>}
          <div className="mt-4 grid grid-cols-3 rounded-2xl bg-white/[0.06] p-1 text-[12px] font-semibold" role="tablist">
            {([["fingerprint", "Fingerprint", Fingerprint], ["pin", "PIN", KeyRound], ["sms", "Basic phone", MessageSquareText]] as const).map(([m, label, Icon]) => (
              <button key={m} role="tab" aria-selected={method === m} onClick={() => { setMethod(m); setPin(""); }} className={cn("relative flex items-center justify-center gap-1.5 rounded-xl py-2.5 transition-colors", method === m ? "text-white" : "text-ink-soft")}>
                {method === m && <motion.span layoutId="sign-tab" className="absolute inset-0 rounded-xl bg-gradient-to-b from-[#7d6dff] to-[#4a39f2]" transition={{ type: "spring", duration: 0.4, bounce: 0.2 }} />}
                <Icon className="relative size-3.5" /><span className="relative">{tr(label)}</span>
              </button>
            ))}
          </div>
          {method === "fingerprint" && (
            <div className="mt-4">
              <PrimaryButton onClick={() => sign("fingerprint")} disabled={!bioOk || busy}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Fingerprint className="size-5" />}{tr("Sign with fingerprint")}</PrimaryButton>
              <p className="mt-2 text-center text-[12px] text-ink-soft">{bioOk ? tr("Your fingerprint never leaves your phone. Deftar only receives yes or no.") : tr("This device or connection can't do a fingerprint check (it needs HTTPS). Use your PIN.")}</p>
            </div>
          )}
          {method === "pin" && <><PinPad value={pin} onChange={(v) => { setPin(v); setBad(false); }} disabled={busy} error={bad} /><p className="mt-2 text-center text-[12px] text-ink-soft">{tr("Demo PIN: 1234")}</p></>}
          {method === "sms" && (
            <div className="mt-4">
              <div className="rounded-[14px] border-[3px] border-[#0b0c2c] bg-[oklch(0.86_0.05_130)] p-3 font-mono text-[12px] leading-snug text-[oklch(0.25_0.04_130)]" style={{ direction: "ltr" }}>
                {tr("SMS · DEFTAR")}<br />
                {cash
                  ? <>{tr("{v0} recorded your cash payment of {v1}. Your tab is now {v2}.", { v0: s.merchant.first, v1: dhs(e.amount), v2: dhs(balanceOf(s, c.id)) })}<br />{tr("Reply 1 = OK · 2 = Not right")}</>
                  : <>{s.merchant.first} {tr("added")} {dhs(e.amount)}{e.items ? tr(" ({v0})", { v0: e.items }) : ""}{tr(". New total")} {dhs(balanceOf(s, c.id) + e.amount)}.<br />{tr("Reply 1 = OK · 2 = Not mine")}</>}</div>
              <div className="mt-3 grid grid-cols-[1fr_2fr] gap-2">
                <GhostButton onClick={reject}>{tr("Reply 2")}</GhostButton>
                <PrimaryButton onClick={() => sign("sms")} disabled={busy}><MessageSquareText className="size-4" />{tr("Reply 1")}</PrimaryButton>
              </div>
            </div>
          )}
          {method !== "sms" && <button onClick={reject} className="press mt-4 w-full rounded-2xl py-2 text-center text-[14px] font-semibold text-stamp-deep hover:bg-stamp-soft">{tr(cash ? "Not right, tell the shop" : "Not mine, refuse this line")}</button>}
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
  const [method, setMethod] = useState<string>(cards.length ? `card:${cards[cards.length - 1].id}` : "card:default");
  const [phase, setPhase] = useState<"form" | "processing" | "done">("form");
  const [paid, setPaid] = useState(0);
  const amt = parseAmount(amount);
  const viaWallet = method === "wallet";
  const short = viaWallet && amt > c.wallet;
  // more than the tab: by card the rest goes to my wallet; from the wallet itself (or offline) it can't
  const extra = owed > 0 ? Math.round((amt - owed) * 100) / 100 : 0;
  const over = extra > 0.009;
  const [extraPaid, setExtraPaid] = useState(0);
  const pay = async () => {
    setPhase("processing");
    fx.react("think");
    await new Promise((r) => setTimeout(r, 900));
    const r = await live.send({ type: "pay", id: newId("p"), customerId: id, amount: amt, method: viaWallet ? "wallet" : "qr" });
    if (r.ok) { setPaid(amt); setExtraPaid(over ? extra : 0); setPhase("done"); setAmount(""); fx.burst("coins"); fx.react("happy", tr("Shukran! Your tab just got lighter.")); }
    else { setPhase("form"); fx.react("sad"); toast(r.error ?? "Payment refused", "err"); }
  };

  if (phase !== "form") {
    const steps = viaWallet ? ["Paid from your Deftar wallet", `Tab updated for you and ${s.merchant.first}`, offline ? "Queued: settles when you're back online" : `Settled to ${s.merchant.first} instantly`]
      : ["Card tokenised on this device", "Authorised through the HPS switch", `Tab updated for you and ${s.merchant.first}`, offline ? "Queued: settles when you're back online" : `Settled to ${s.merchant.first} instantly`,
        ...(phase === "done" && extraPaid > 0 ? [`${dhs(extraPaid)} added to your wallet`] : [])];
    return (
      <div className="relative mx-auto flex max-w-md flex-col items-center py-6 text-center">
        {phase === "done" ? <Celebrate /> : (
          <span className="relative grid size-28 place-items-center">
            <Mercury className="absolute inset-0 size-28" />
            <LoaderCircle className="relative size-8 animate-spin text-white" />
          </span>
        )}
        <p className="mt-5 text-[34px] font-semibold tracking-[-0.05em]">{phase === "done" ? tr("Paid {v0}", { v0: dhs(paid) }) : tr("Paying…")}</p>
        <p className="text-[14px] text-ink-soft">{tr(s.merchant.name)}</p>
        <ol className="mt-6 w-full space-y-2 text-start">
          {steps.map((t, i) => (
            <motion.li key={t} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 4) * 0.06, duration: 0.3, ease }} className="glass flex items-center gap-3 rounded-2xl px-4 py-3 text-[14px]">
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", phase === "done" || i === 0 ? "bg-mint text-[#03302a]" : "bg-white/10")}>{(phase === "done" || i === 0) ? <Check className="size-3.5" strokeWidth={3} /> : <LoaderCircle className="size-3 animate-spin text-ink-soft" />}</span>{tr(t)}
            </motion.li>
          ))}
        </ol>
        {phase === "done" && <PrimaryButton className="mt-6" onClick={() => setPhase("form")}>{tr("Done")}</PrimaryButton>}
      </div>
    );
  }

  const methods = [
    { key: "card:default", t: "Bank card •• 4821", d: "Any Moroccan bank · via the HPS switch", icon: CreditCard, tone: "from-[#2b2350] to-[#0b0c2c]" },
    ...cards.map((k) => ({ key: `card:${k.id}`, t: `${brandLabel(k.brand)} •• ${k.last4}`, d: `Verified card · expires ${k.exp}`, icon: CreditCard, tone: k.brand === "visa" ? "from-[#1f3fff] to-[#0b1a8f]" : k.brand === "mastercard" ? "from-[#ff7a45] to-[#c4281c]" : "from-[#3a3d52] to-[#14151e]" })),
    { key: "wallet", t: "Deftar wallet", d: locked ? "Locked after a blocked attack" : `Balance ${dhs(c.wallet)}`, icon: Wallet, tone: "from-[#14b8b0] to-[#0a2c4d]" },
  ];

  return (
    <div className="mx-auto max-w-xl">
      <Rise i={0}>
        <div className="flex items-center gap-3">
          <span className="relative size-14 shrink-0 overflow-hidden rounded-2xl bg-majorelle shadow-[0_14px_30px_-14px_rgb(91_75_255/0.95)] ring-1 ring-white/15">
            <ShopPhoto className="opacity-90" />
            <span className="absolute inset-0 grid place-items-center bg-gradient-to-t from-black/50 to-transparent"><Store className="size-6 text-white" /></span>
          </span>
          <div className="min-w-0"><p className="text-[13px] text-ink-soft">{tr("Paying")}</p><h1 className="truncate text-[24px] font-semibold tracking-[-0.03em]">{tr(s.merchant.name)}</h1></div>
        </div>
      </Rise>

      <Rise i={1}>
        <section className="hero-night relative mt-5 overflow-hidden rounded-[30px] border border-white/10 px-5 pb-5 pt-6 text-center">
          <span aria-hidden className="zellige pointer-events-none absolute inset-0 opacity-[0.06]" />
          <p className="relative text-[13px] text-ink-soft">{owed > 0 ? <>{tr("You owe")} <b className="tnum text-ink">{dhs(owed)}</b></> : tr("Your tab is settled")}</p>
          <label className="relative mt-2 flex items-baseline justify-center gap-2" dir="ltr">
            <input aria-label={tr("Amount in dirhams")} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0" className="tnum w-[6ch] max-w-full bg-transparent text-center text-[64px] font-semibold leading-none tracking-[-0.05em] text-white outline-none placeholder:text-white/25" />
            <span className="text-[24px] font-semibold text-ink-soft">{tr("DH")}</span>
          </label>
          <div className="relative mt-4 flex flex-wrap justify-center gap-2">
            {[50, 100, 200].filter((v) => v < owed).map((v) => <button key={v} onClick={() => setAmount(String(v))} className={cn("press tnum rounded-full px-4 py-2 text-[14px] font-semibold transition-colors", amt === v ? "bg-white text-[#2a1fa8]" : "bg-white/[0.08] hover:bg-white/[0.14]")}>{tr("{v0} DH", { v0: v })}</button>)}
            {owed > 0 && <button onClick={() => setAmount(owed.toFixed(2))} className={cn("press rounded-full px-4 py-2 text-[14px] font-semibold transition-colors", Math.abs(amt - owed) < 0.005 ? "bg-saffron text-[#2a1a00]" : "bg-saffron-soft text-saffron-deep")}>{tr("Whole tab")}</button>}
          </div>
        </section>
      </Rise>

      <Rise i={2}>
        <h2 className="mt-6 text-[15px] font-semibold">{tr("Pay with")}</h2>
        <div className="mt-2 space-y-2" role="radiogroup" aria-label={tr("Pay with")}>
          {methods.map((m) => {
            const on = method === m.key;
            const disabled = m.key === "wallet" && locked;
            return (
              <button key={m.key} role="radio" aria-checked={on} disabled={disabled} onClick={() => setMethod(m.key)} className={cn("press flex w-full items-center gap-3 rounded-[22px] border p-3.5 text-start transition-[border-color,background-color] duration-200 disabled:opacity-50", on ? "border-majorelle-bright/70 bg-majorelle/15 shadow-[0_0_0_4px_rgb(91_75_255/0.15)]" : "border-white/10 bg-white/[0.04] hover:bg-white/[0.07]")}>
                <span className={cn("grid h-10 w-14 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.2)]", m.tone)}><m.icon className="size-5" /></span>
                <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{tr(m.t)}</span><span className="block truncate text-[12px] text-ink-soft">{tr(m.d)}</span></span>
                <span className={cn("grid size-6 shrink-0 place-items-center rounded-full border-2 transition-colors", on ? "border-majorelle-bright bg-majorelle" : "border-white/20")}>{on && <Check className="size-3.5 text-white" strokeWidth={3} />}</span>
              </button>
            );
          })}
          <button onClick={onAddCard} className="press flex w-full items-center justify-center gap-2 rounded-[22px] border-2 border-dashed border-white/15 py-3.5 text-[14px] font-semibold text-ink-soft hover:border-majorelle-bright/60 hover:text-majorelle-bright"><Plus className="size-4" />{tr("Add a bank card")}</button>
        </div>
      </Rise>
      {short && <p className="mt-3 rounded-2xl bg-saffron-soft px-4 py-3 text-[13px] text-saffron-deep">{tr("Your wallet has")} <span className="tnum">{dhs(c.wallet)}</span>{tr(". Top up or pay by card.")}</p>}
      {over && !short && (viaWallet || offline
        ? <p className="mt-3 rounded-2xl bg-saffron-soft px-4 py-3 text-[13px] text-saffron-deep">{tr("The tab is only {amount}", { amount: dhs(owed) })}</p>
        : <p className="mt-3 flex items-center gap-2 rounded-2xl bg-mint-soft px-4 py-3 text-[13px] text-mint-deep"><Wallet className="size-4 shrink-0" />{tr("{v0} pays your tab. The other {v1} goes to your wallet.", { v0: dhs(owed), v1: dhs(extra) })}</p>)}
      <PrimaryButton className="mt-5" onClick={pay} disabled={!(amt > 0) || owed <= 0 || short || (over && (viaWallet || offline))}>{amt > 0 ? tr("Pay {v0}", { v0: dhs(amt) }) : tr("Enter an amount")}</PrimaryButton>
      {offline && <p className="mt-2 text-center text-[12px] text-saffron-deep">{tr("You're offline. Payments up to 500 DH are queued and settle when you reconnect.")}</p>}
    </div>
  );
}

/* ------------------------------- Pass ------------------------------ */

function Pass({ s, id }: { s: LiveState; id: string }) {
  const tr = useT();
  const c = s.customers.find((x) => x.id === id)!;
  const mine = s.entries.filter((e) => e.customerId === id);
  const signed = mine.filter((e) => e.kind === "credit" && e.status === "signed").length;
  const decided = mine.filter((e) => e.kind === "credit" && (e.status === "signed" || e.status === "rejected")).length;
  const repaid = mine.filter((e) => e.kind === "payment").reduce((a, e) => a + e.amount, 0);
  const score = Math.min(850, 520 + signed * 18 + Math.min(120, Math.round(repaid / 10)));
  const p = (score - 300) / 550;
  const R = 70;
  const len = 2 * Math.PI * R;
  return (
    <div className="mx-auto max-w-xl">
      <ScreenHead title={tr("Deftar Pass")} kicker={tr("Your shop tabs, turned into a credit history you own.")} />
      <Rise i={0}>
        <Tilt3D max={7} round="rounded-[30px]" className="mt-5">
          <div className="hero-majorelle relative isolate overflow-hidden rounded-[30px] p-5 text-white shadow-[0_34px_70px_-34px_rgb(91_75_255/0.95),inset_0_1px_0_rgb(255_255_255/0.3)] sm:p-7">
            <ShopPhoto name="counter-notebook" className="-z-10 opacity-15 mix-blend-luminosity" />
            <span aria-hidden className="zellige pointer-events-none absolute inset-0 -z-10 opacity-[0.1]" />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><p className="truncate text-[16px] font-semibold">{tr(c.name)}</p><p dir="ltr" className="mt-1 font-mono text-[12px] text-white/75 rtl:text-end">{c.phone}</p></div>
              <span className="flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold backdrop-blur"><BadgeCheck className="size-3.5" />{tr("Verified")}</span>
            </div>
            <div className="mt-5 flex items-center gap-5">
              <div className="relative size-[160px] shrink-0">
                <svg viewBox="0 0 160 160" className="absolute inset-0 -rotate-90" aria-hidden>
                  <circle cx="80" cy="80" r={R} fill="none" stroke="rgb(255 255 255 / 0.15)" strokeWidth="10" />
                  <motion.circle cx="80" cy="80" r={R} fill="none" stroke="url(#passg)" strokeWidth="10" strokeLinecap="round" strokeDasharray={len} initial={{ strokeDashoffset: len }} animate={{ strokeDashoffset: len * (1 - p) }} transition={{ duration: 1.2, ease }} />
                  <defs><linearGradient id="passg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#5cf0c8" /><stop offset="1" stopColor="#ffd28a" /></linearGradient></defs>
                </svg>
                <div className="absolute inset-0 grid place-items-center text-center">
                  <div>
                    <DotMatrix text={String(score)} dot={4} gap={1.2} color="#ffffff" animate ariaLabel={`${score} / 850`} className="text-[40px] font-semibold" />
                    <p className="mt-1 text-[11px] text-white/70">/ 850</p>
                  </div>
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-white/75">{tr("Personal score")}</p>
                <p className="mt-1 text-[14px] leading-snug text-white/90">{tr("Updates with every signed line")}</p>
              </div>
            </div>
            <div className="mt-6 grid grid-cols-3 divide-x divide-white/20 border-t border-white/20 pt-4 text-[11px] rtl:divide-x-reverse">
              {[[`${signed}`, "lines signed"], [decided ? `${Math.round((signed / decided) * 100)}%` : "—", "co-signed"], [`${Math.round(repaid)}`, "DH repaid"]].map(([a, b]) => (
                <div key={b} className="px-3 first:ps-0 last:pe-0"><p className="tnum text-[20px] font-semibold">{tr(a)}</p><p className="mt-1 text-white/75">{tr(b)}</p></div>
              ))}
            </div>
          </div>
        </Tilt3D>
      </Rise>
      <Rise i={1}>
        <div className="glass mt-4 flex items-center gap-4 rounded-[24px] p-4">
          <span className="shrink-0 rounded-2xl bg-white p-2"><RealQR value={`dafter-pass:${c.id}:${score}`} size={86} /></span>
          <p className="text-[13px] text-ink-soft">{tr("Share your Pass with a lender for")} <span className="font-semibold text-ink">{tr("24 hours")}</span>{tr(". They see your score and totals, never your shopping list.")}</p>
        </div>
      </Rise>
      <Rise i={2}><NotifySettings /></Rise>
      <Rise i={2}><ConsentManager s={s} id={id} /></Rise>
      <Rise i={3}><FamilyTabs s={s} id={id} /></Rise>
      <Rise i={3}>
        <a href={`/statement?c=${id}`} target="_blank" rel="noreferrer" className="press glass mt-4 flex items-center gap-3 rounded-[24px] p-4">
          <span className="grid size-10 place-items-center rounded-xl bg-majorelle/25 text-majorelle-bright"><ReceiptText className="size-5" /></span>
          <span className="min-w-0 flex-1"><b className="block text-[15px]">{tr("Monthly statement")}</b><span className="text-[12px] text-ink-soft">{tr("Every line of the month, ready to save as PDF or share.")}</span></span>
        </a>
      </Rise>
      <Rise i={4}>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[12px] text-ink-soft"><Sparkles className="size-3.5 text-saffron" />{tr("Pay on time and sign every line to grow your score.")}</p>
      </Rise>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Consent: who can see my Pass, for how long (Law 09-08)              */
/* ------------------------------------------------------------------ */
const LENDERS = ["Partner bank (pilot)", "Al Barid Bank", "Grossiste Atlas Distribution"];
function ConsentManager({ s, id }: { s: LiveState; id: string }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const now = useNow(30_000);
  const [lender, setLender] = useState(LENDERS[0]);
  const [hours, setHours] = useState(24);
  const c = s.customers.find((x) => x.id === id);
  const grants = c?.grants ?? [];
  const active = grants.filter((g) => !g.revokedAt && g.until > now);
  const past = grants.filter((g) => g.revokedAt || g.until <= now).slice(0, 4);
  const grant = async () => {
    const r = await live.send({ type: "grantConsent", id: newId("g"), customerId: id, lender, scope: "score+totals", hours });
    if (r.ok) { toast(tr("{who} can see your Pass for {h} hours", { who: tr(lender), h: hours }), "ok"); fx.react("happy"); } else toast(r.error ?? "Error", "err");
  };
  const revoke = async (grantId: string) => {
    const r = await live.send({ type: "revokeConsent", customerId: id, grantId });
    if (r.ok) { toast(tr("Access revoked"), "ok"); fx.react("happy"); } else toast(r.error ?? "Error", "err");
  };
  const left = (until: number) => { const h = Math.max(0, Math.round((until - now) / 3_600_000)); return h >= 24 ? tr("{n} days left", { n: Math.round(h / 24) }) : tr("{n} h left", { n: h }); };
  return (
    <section className="glass mt-4 rounded-[24px] p-4">
      <h2 className="flex items-center gap-2 text-[16px] font-semibold"><ShieldCheck className="size-4 text-mint" />{tr("Who can see my Pass")}</h2>
      <p className="mt-1 text-[12px] text-ink-soft">{tr("You choose who, and for how long. They see your score and totals, never what you bought. You can stop it at any time (Law 09-08).")}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <select value={lender} onChange={(e) => setLender(e.target.value)} aria-label={tr("Lender")} className={inputCls}>{LENDERS.map((l) => <option key={l} value={l}>{tr(l)}</option>)}</select>
        <select value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label={tr("Duration")} className={inputCls}>{[24, 72, 168].map((h) => <option key={h} value={h}>{h === 24 ? tr("24 hours") : h === 72 ? tr("3 days") : tr("7 days")}</option>)}</select>
        <button onClick={grant} className="press rounded-2xl bg-gradient-to-b from-[#7d6dff] to-[#4a39f2] px-4 py-3 text-[14px] font-semibold text-white">{tr("Share")}</button>
      </div>
      <ul className="mt-3 space-y-2">
        {active.map((g) => (
          <li key={g.id} className="flex items-center gap-3 rounded-2xl border border-mint/25 bg-mint/[0.07] px-3 py-2.5">
            <span className="size-2 animate-pulse rounded-full bg-mint" />
            <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{tr(g.lender)}</b><span className="text-[11px] text-ink-soft">{left(g.until)}</span></span>
            <button onClick={() => revoke(g.id)} className="press rounded-full border border-stamp/40 px-3 py-1.5 text-[12px] font-semibold text-stamp-deep">{tr("Revoke")}</button>
          </li>
        ))}
        {past.map((g) => (
          <li key={g.id} className="flex items-center gap-3 px-3 py-1.5 text-[12px] text-ink-soft">
            <span className="size-1.5 rounded-full bg-white/25" /><span className="flex-1 truncate">{tr(g.lender)}</span><span>{g.revokedAt ? tr("Revoked") : tr("Expired")}</span>
          </li>
        ))}
        {!grants.length && <li className="text-[12px] text-ink-soft">{tr("Nobody can see your Pass right now.")}</li>}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Family karné: pay a relative's tab                                  */
/* ------------------------------------------------------------------ */
function FamilyTabs({ s, id }: { s: LiveState; id: string }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const me = s.customers.find((x) => x.id === id);
  const family = s.customers.filter((x) => (x.family ?? []).includes(id) || (me?.family ?? []).includes(x.id));
  if (!family.length) return null;
  const payFor = async (who: string, amount: number) => {
    const r = await live.send({ type: "pay", id: newId("p"), customerId: who, amount, method: "qr", payer: id });
    if (r.ok) { toast(tr("Paid {amount} on {name}'s tab", { amount: dhs(amount), name: tr(s.customers.find((x) => x.id === who)?.name ?? "") }), "ok"); fx.burst("coins"); fx.react("happy"); }
    else toast(r.error ?? "Payment refused", "err");
  };
  return (
    <section className="glass mt-4 rounded-[24px] p-4">
      <h2 className="flex items-center gap-2 text-[16px] font-semibold"><Users className="size-4 text-saffron" />{tr("Family karné")}</h2>
      <p className="mt-1 text-[12px] text-ink-soft">{tr("One household, several payers: settle a relative's tab from your phone.")}</p>
      <ul className="mt-3 space-y-2">
        {family.map((f) => {
          const owed = balanceOf(s, f.id);
          return (
            <li key={f.id} className="flex items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5">
              <Avatar short={f.name.split(" ").map((w) => w[0]).join("").slice(0, 2)} hue={f.hue} size={34} />
              <span className="min-w-0 flex-1"><b className="block truncate text-[14px]">{tr(f.name)}</b><span className="tnum text-[12px] text-ink-soft">{owed > 0 ? money(owed) : tr("All settled")}</span></span>
              {owed > 0 && <button onClick={() => payFor(f.id, Math.min(owed, 50))} className="press rounded-full bg-mint px-3 py-1.5 text-[12px] font-semibold text-[#052e25]">{tr("Pay {amount}", { amount: money(Math.min(owed, 50)) })}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Close Elder account: the karné shown here is the elder's, run and paid by this (caregiver) account. */
function ManagedBadge({ user }: { user?: { accountType?: "PERSONAL" | "CLOSE_ELDER"; elderName?: string } | null }) {
  const tr = useT();
  if (user?.accountType !== "CLOSE_ELDER") return null;
  return (
    <div className="mb-4 flex items-start gap-3 rounded-[22px] border border-saffron/35 bg-saffron-soft px-4 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-saffron/20 text-saffron-deep"><Users className="size-5" /></span>
      <span className="min-w-0">
        <b className="block truncate text-[14.5px] text-saffron-deep">{tr("Managed karné · {v0}", { v0: user.elderName ?? "" })}</b>
        <span className="block text-[12.5px] text-ink-soft">{tr("You manage and pay this karné. Each purchase is confirmed by an SMS code on the elder's phone.")}</span>
      </span>
    </div>
  );
}