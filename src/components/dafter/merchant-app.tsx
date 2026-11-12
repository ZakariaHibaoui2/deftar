"use client";

import { AnimatePresence, motion } from "motion/react";
import {

  ArrowUpRight,
  BookOpen,
  Check,
  Clock,
  House,
  LoaderCircle,
  Mic,
  Nfc,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Sprout,
  Truck,
  WifiOff,
} from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { FATIMA, MERCHANT, dh, hm, useDafter, type Entry, type MerchantScreen } from "@/lib/dafter/store";
import { Avatar, Cue, Money, Sheet } from "./ui";
import { QR } from "./qr";

const ease = [0.16, 1, 0.3, 1] as const;

export function MerchantApp() {
  const { s, dispatch } = useDafter();
  return (
    <div className="relative h-full">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={s.merchantScreen}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.28, ease }}
          className="no-scrollbar absolute inset-x-0 top-0 bottom-[84px] overflow-y-auto"
        >
          {s.merchantScreen === "home" && <Home />}
          {s.merchantScreen === "book" && <Book />}
          {s.merchantScreen === "collect" && <Collect />}
          {s.merchantScreen === "grow" && <Grow />}
        </motion.div>
      </AnimatePresence>
      <TabBar screen={s.merchantScreen} onChange={(screen) => dispatch({ type: "merchantScreen", screen })} />
      <VoiceSheet />
      <TapSheet />
      <OfferSheet />
    </div>
  );
}

function TabBar({ screen, onChange }: { screen: MerchantScreen; onChange: (s: MerchantScreen) => void }) {
  const tabs: { id: MerchantScreen; label: string; icon: typeof House }[] = [
    { id: "home", label: "Today", icon: House },
    { id: "book", label: "Karné", icon: BookOpen },
    { id: "collect", label: "Collect", icon: QrCode },
    { id: "grow", label: "Grow", icon: Sprout },
  ];
  return (
    <nav className="absolute inset-x-0 bottom-0 z-20 flex h-[84px] items-start justify-around border-t border-rule bg-paper-2/95 px-3 pt-2.5 backdrop-blur">
      {tabs.map((t) => {
        const on = t.id === screen;
        return (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            className={cn(
              "flex w-[72px] flex-col items-center gap-1 rounded-xl py-1 text-[11px] font-medium transition-colors duration-200",
              on ? "text-majorelle" : "text-ink-soft hover:text-ink",
            )}
          >
            <t.icon className="size-[22px]" strokeWidth={on ? 2.2 : 1.7} />
            {t.label}
          </button>
        );
      })}
    </nav>
  );
}

/* ------------------------------ Today ------------------------------ */

function Home() {
  const { s, goTo, dispatch } = useDafter();
  const owed = s.customers.reduce((a, c) => a + c.balance, 0);
  const aging = useMemo(() => {
    const b = [0, 0, 0];
    s.customers.forEach((c) => {
      if (c.oldestDays > 30) b[2] += c.balance;
      else if (c.oldestDays > 7) b[1] += c.balance;
      else b[0] += c.balance;
    });
    return b;
  }, [s.customers]);
  const voiceNext = s.step === 0;

  return (
    <div className="px-5 pb-6 pt-3">
      <header className="flex items-start justify-between">
        <div>
          <p className="text-[13px] text-ink-soft">
            Sbah lkhir, {MERCHANT.first} <span className="font-arabic text-[12px]">· صباح الخير</span>
          </p>
          <h2 className="mt-0.5 text-[19px] font-semibold tracking-[-0.01em]">{MERCHANT.name}</h2>
        </div>
        <button
          onClick={() => dispatch({ type: "merchantScreen", screen: "grow" })}
          className="flex items-center gap-1.5 rounded-full bg-majorelle-soft px-2.5 py-1.5 text-[12px] font-semibold text-majorelle"
        >
          <ShieldCheck className="size-3.5" />
          Score <span className="tnum">{s.score}</span>
        </button>
      </header>

      <section className="mt-5 rounded-[26px] bg-ink px-5 pb-5 pt-4 text-paper">
        <p className="text-[12px] text-ink-300">Owed to you, across {s.customers.filter((c) => c.balance > 0).length} neighbours</p>
        <Money value={owed} className="mt-1 font-serif text-[46px] leading-none tracking-[-0.02em]" />
        <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-ink-800">
          {aging.map((v, i) => (
            <motion.span
              key={i}
              layout
              transition={{ duration: 0.6, ease }}
              style={{ flexGrow: v }}
              className={cn("h-full", i === 0 && "bg-mint", i === 1 && "bg-saffron", i === 2 && "bg-stamp")}
            />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-ink-300">
          <span>Under 7 days</span>
          <span>7–30</span>
          <span className="text-[oklch(0.78_0.12_27)]">Over 30 days</span>
        </div>
      </section>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-[20px] bg-paper-2 p-4 shadow-[0_1px_0_var(--color-rule)]">
          <p className="text-[12px] text-ink-soft">Takings today</p>
          <Money value={s.takingsCash + s.takingsDigital} digits={0} className="mt-1 text-[22px] font-semibold" />
          <p className="mt-1 text-[11px] text-ink-soft">
            <span className="tnum text-mint-deep">{Math.round((s.takingsDigital / (s.takingsCash + s.takingsDigital)) * 100)}%</span> digital
          </p>
        </div>
        <div className="rounded-[20px] bg-paper-2 p-4 shadow-[0_1px_0_var(--color-rule)]">
          <p className="text-[12px] text-ink-soft">Dafter wallet</p>
          <Money value={s.wallet} digits={0} className="mt-1 text-[22px] font-semibold" />
          <p className="mt-1 text-[11px] text-ink-soft">Settled instantly</p>
        </div>
      </div>

      <Cue on={voiceNext} className="mt-4 block rounded-[22px]">
        <button
          onClick={() => goTo(1)}
          className="flex w-full items-center gap-3.5 rounded-[22px] bg-majorelle px-4 py-3.5 text-left text-white transition-transform duration-200 active:scale-[0.98]"
        >
          <span className="grid size-11 place-items-center rounded-full bg-white/15">
            <Mic className="size-5" />
          </span>
          <span className="flex-1">
            <span className="block text-[15px] font-semibold">Add to the karné</span>
            <span className="block text-[12px] text-white/75">Hold and speak · Darija, Arabic, French</span>
          </span>
          <span className="font-arabic text-[13px] text-white/80">زيد</span>
        </button>
      </Cue>

      <div className="mt-6 flex items-baseline justify-between">
        <h3 className="text-[14px] font-semibold">Activity</h3>
        <span className="text-[12px] text-ink-soft">Today</span>
      </div>
      <ul className="mt-2">
        <AnimatePresence initial={false}>
          {s.entries.slice(0, 5).map((e) => (
            <EntryRow key={e.id} e={e} />
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

function EntryRow({ e }: { e: Entry }) {
  const { s } = useDafter();
  const c = s.customers.find((x) => x.id === e.customerId)!;
  const credit = e.kind === "credit";
  return (
    <motion.li
      layout
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.45, ease }}
      className="overflow-hidden"
    >
      <div className="flex items-center gap-3 border-b border-rule py-3">
        <Avatar short={c.short} hue={c.hue} size={38} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-medium">{c.name}</p>
          <p className="truncate text-[12px] text-ink-soft">
            {credit ? e.items ?? "On credit" : methodLabel(e.method)} · {hm(e.at)}
          </p>
        </div>
        <div className="text-right">
          <p className={cn("tnum text-[14px] font-semibold", credit ? "text-saffron-deep" : "text-mint-deep")}>
            {credit ? "+" : "−"}
            {dh(e.amount)}
          </p>
          <StatusChip status={e.status} />
        </div>
      </div>
    </motion.li>
  );
}

const methodLabel = (m: Entry["method"]) =>
  ({ voice: "Voice", qr: "QR · bank card", tap: "Tap on phone", cash: "Cash", wallet: "Wallet" })[m];

function StatusChip({ status }: { status: Entry["status"] }) {
  const map = {
    pending: { t: "Awaiting signature", c: "text-saffron-deep", i: <LoaderCircle className="size-3 animate-spin" /> },
    signed: { t: "Co-signed", c: "text-majorelle", i: <Check className="size-3" /> },
    settled: { t: "Settled", c: "text-mint-deep", i: <Check className="size-3" /> },
    queued: { t: "Offline · queued", c: "text-ink-soft", i: <Clock className="size-3" /> },
  }[status];
  return (
    <span className={cn("mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium", map.c)}>
      {map.i}
      {map.t}
    </span>
  );
}

/* ------------------------------ Karné ------------------------------ */

function Book() {
  const { s } = useDafter();
  const [q, setQ] = useState("");
  const list = s.customers
    .filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.balance - a.balance);
  return (
    <div className="px-5 pb-6 pt-3">
      <h2 className="font-serif text-[34px] leading-none">Karné</h2>
      <p className="mt-1 text-[13px] text-ink-soft">Every line is co-signed by the customer.</p>
      <label className="mt-4 flex items-center gap-2 rounded-2xl bg-paper-3 px-3.5 py-2.5 text-ink-soft">
        <Search className="size-4" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search a neighbour"
          className="w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-soft"
        />
      </label>
      <ul className="mt-3">
        {list.map((c) => {
          const pct = Math.min(1, c.balance / c.limit);
          const late = c.oldestDays > 30;
          return (
            <li key={c.id} className="border-b border-rule py-3.5">
              <div className="flex items-center gap-3">
                <Avatar short={c.short} hue={c.hue} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">{c.name}</p>
                  <p className="text-[12px] text-ink-soft">
                    {c.balance === 0 ? "All settled" : `Oldest line ${c.oldestDays} days`} · {c.onTime}% on time
                  </p>
                </div>
                <Money value={c.balance} className={cn("text-[15px] font-semibold", late ? "text-stamp-deep" : "text-ink")} />
              </div>
              <div className="mt-2.5 flex items-center gap-3 pl-[48px]">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-3">
                  <motion.div
                    animate={{ width: `${pct * 100}%` }}
                    transition={{ duration: 0.7, ease }}
                    className={cn("h-full rounded-full", late ? "bg-stamp" : pct > 0.75 ? "bg-saffron" : "bg-majorelle")}
                  />
                </div>
                {late ? (
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-stamp-deep">
                    <Send className="size-3" /> Gentle reminder sent
                  </span>
                ) : (
                  <span className="tnum text-[11px] text-ink-soft">limit {c.limit}</span>
                )}
              </div>
              {c.id === FATIMA && <FatimaTrail />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function FatimaTrail() {
  const { s } = useDafter();
  const mine = s.entries.filter((e) => e.customerId === FATIMA);
  if (!mine.length) return null;
  return (
    <ul className="ml-[48px] mt-2 space-y-1 border-l border-dashed border-rule pl-3">
      {mine.map((e) => (
        <li key={e.id} className="flex justify-between text-[12px] text-ink-soft">
          <span>{e.kind === "credit" ? e.items : methodLabel(e.method)}</span>
          <span className="tnum">{e.kind === "credit" ? "+" : "−"}{dh(e.amount)}</span>
        </li>
      ))}
    </ul>
  );
}

/* ----------------------------- Collect ----------------------------- */

function Collect() {
  const { s, dispatch } = useDafter();
  const [mode, setMode] = useState<"qr" | "tap">(s.online ? "qr" : "tap");
  const effective = s.online ? mode : "tap";
  return (
    <div className="px-5 pb-6 pt-3">
      <h2 className="font-serif text-[34px] leading-none">Collect</h2>
      <p className="mt-1 text-[13px] text-ink-soft">Any Moroccan bank card or wallet. No terminal needed.</p>

      <div className="mt-4 grid grid-cols-2 rounded-2xl bg-paper-3 p-1 text-[13px] font-semibold">
        {(["qr", "tap"] as const).map((m) => (
          <button
            key={m}
            disabled={!s.online && m === "qr"}
            onClick={() => setMode(m)}
            className={cn(
              "flex items-center justify-center gap-1.5 rounded-xl py-2 transition-colors duration-200 disabled:opacity-40",
              effective === m ? "bg-paper-2 text-ink shadow-[0_1px_3px_oklch(0.2_0.03_272/0.12)]" : "text-ink-soft",
            )}
          >
            {m === "qr" ? <QrCode className="size-4" /> : <Nfc className="size-4" />}
            {m === "qr" ? "QR code" : "Tap on phone"}
          </button>
        ))}
      </div>

      {!s.online && (
        <div className="mt-3 flex items-start gap-2.5 rounded-2xl bg-saffron-soft px-3.5 py-3 text-[12px] text-ink">
          <WifiOff className="mt-0.5 size-4 shrink-0 text-saffron-deep" />
          <p>
            <span className="font-semibold">Offline mode.</span> Payments are signed on the device with a pre-issued token and sync when you reconnect. Cap: <span className="tnum font-semibold">500 DH</span>.
          </p>
        </div>
      )}

      {effective === "qr" ? (
        <div className="mt-5 flex flex-col items-center rounded-[28px] bg-paper-2 px-5 pb-5 pt-6 shadow-[0_1px_0_var(--color-rule)]">
          <QR seed={42} size={210} className="text-ink" />
          <p className="mt-4 text-[15px] font-semibold">{MERCHANT.name}</p>
          <p className="text-[12px] text-ink-soft">Fès · ID DFT-0412-77</p>
          <div className="mt-4 flex w-full items-center justify-between rounded-2xl bg-paper-3 px-4 py-3 text-[12px]">
            <span className="text-ink-soft">Amount</span>
            <span className="font-semibold">Customer chooses</span>
          </div>
        </div>
      ) : (
        <button
          onClick={() => dispatch({ type: "merchantOverlay", overlay: { kind: "tap", phase: "waiting" } })}
          className="mt-5 flex w-full flex-col items-center rounded-[28px] bg-paper-2 px-5 py-8 shadow-[0_1px_0_var(--color-rule)]"
        >
          <NfcWaves />
          <p className="mt-4 text-[15px] font-semibold">Ready to accept a tap</p>
          <p className="text-[12px] text-ink-soft">Contactless card or phone wallet</p>
        </button>
      )}
    </div>
  );
}

function NfcWaves({ active = true }: { active?: boolean }) {
  return (
    <div className="relative grid size-28 place-items-center">
      {active &&
        [0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="absolute inset-0 rounded-full border-2 border-majorelle/50"
            initial={{ scale: 0.5, opacity: 0.8 }}
            animate={{ scale: 1.25, opacity: 0 }}
            transition={{ duration: 2, repeat: Infinity, delay: i * 0.6, ease: "easeOut" }}
          />
        ))}
      <span className="grid size-16 place-items-center rounded-full bg-majorelle text-white">
        <Nfc className="size-8" />
      </span>
    </div>
  );
}

/* ------------------------------ Grow ------------------------------- */

function Grow() {
  const { s, dispatch } = useDafter();
  const factors = [
    { l: "Signed karné history", v: s.score > 600 ? "14 months" : "3 months", p: s.score > 600 ? 0.92 : 0.3 },
    { l: "Customers repaying on time", v: "91%", p: 0.91 },
    { l: "Share of digital takings", v: s.score > 600 ? "34%" : "17%", p: s.score > 600 ? 0.34 : 0.17 },
    { l: "Co-sign rate on entries", v: "98%", p: 0.98 },
  ];
  return (
    <div className="px-5 pb-6 pt-3">
      <h2 className="font-serif text-[34px] leading-none">Grow</h2>
      <p className="mt-1 text-[13px] text-ink-soft">Your karné, read as a credit history.</p>
      <div className="mt-4 rounded-[28px] bg-paper-2 px-5 pb-5 pt-4 shadow-[0_1px_0_var(--color-rule)]">
        <Gauge value={s.score} />
        <ul className="mt-2 space-y-3">
          {factors.map((f) => (
            <li key={f.l}>
              <div className="flex justify-between text-[12px]">
                <span className="text-ink-soft">{f.l}</span>
                <span className="tnum font-semibold">{f.v}</span>
              </div>
              <div className="mt-1 h-1 rounded-full bg-paper-3">
                <motion.div animate={{ width: `${f.p * 100}%` }} transition={{ duration: 0.9, ease }} className="h-full rounded-full bg-majorelle" />
              </div>
            </li>
          ))}
        </ul>
      </div>
      {s.offer ? (
        <button
          onClick={() => dispatch({ type: "merchantOverlay", overlay: { kind: "offer", phase: s.offer!.status === "accepted" ? "accepted" : "view" } })}
          className="mt-3 flex w-full items-center gap-3 rounded-[22px] bg-ink px-4 py-4 text-left text-paper"
        >
          <Truck className="size-5 text-saffron" />
          <span className="flex-1">
            <span className="block text-[14px] font-semibold">
              {s.offer.status === "accepted" ? "Stock financing active" : "You qualify for stock financing"}
            </span>
            <span className="block text-[12px] text-ink-300">{s.offer.partner}</span>
          </span>
          <Money value={s.offer.amount} digits={0} className="text-[17px] font-semibold" />
        </button>
      ) : (
        <p className="mt-3 rounded-[22px] bg-paper-3 px-4 py-3.5 text-[12px] text-ink-soft">
          Keep signing entries. Financing opens at a score of 650.
        </p>
      )}
    </div>
  );
}

function Gauge({ value }: { value: number }) {
  const min = 300;
  const max = 850;
  const p = (value - min) / (max - min);
  const r = 92;
  const len = Math.PI * r;
  return (
    <div className="relative mx-auto h-[118px] w-[220px]">
      <svg viewBox="0 0 220 118" className="absolute inset-0">
        <path d="M18 110 A92 92 0 0 1 202 110" fill="none" stroke="var(--color-paper-3)" strokeWidth="12" strokeLinecap="round" />
        <motion.path
          d="M18 110 A92 92 0 0 1 202 110"
          fill="none"
          stroke="var(--color-majorelle)"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={len}
          animate={{ strokeDashoffset: len * (1 - p) }}
          transition={{ duration: 1.2, ease }}
        />
        <line x1="157" y1="28" x2="151" y2="38" stroke="var(--color-saffron-deep)" strokeWidth="2" />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <Money value={value} digits={0} unit={false} className="font-serif text-[46px] leading-none" />
        <p className="text-[11px] text-ink-soft">Dafter Score · 300–850</p>
      </div>
    </div>
  );
}

/* ------------------------------ Sheets ----------------------------- */

const TRANSCRIPT = "Zid l Fatima 86 dirham w nos, zit w sukkar";

function VoiceSheet() {
  const { s, dispatch } = useDafter();
  const o = s.merchantOverlay;
  const open = o.kind === "voice";
  const phase = o.kind === "voice" ? o.phase : "listening";
  const pending = s.entries.find((e) => e.id === "e-voice");
  return (
    <Sheet open={open} onClose={() => dispatch({ type: "merchantOverlay", overlay: { kind: "none" } })}>
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-semibold text-ink-soft">{phase === "listening" ? "Listening…" : "Understood"}</p>
        <span className="rounded-full bg-paper-3 px-2.5 py-1 text-[11px] font-medium text-ink-soft">Darija · on-device</span>
      </div>
      <Waveform live={phase === "listening"} />
      <p className="min-h-[52px] font-serif text-[23px] leading-[1.15]">
        <Typed text={TRANSCRIPT} />
      </p>
      <p dir="rtl" className="font-arabic text-[13px] text-ink-soft">زيد لفاطمة 86 درهم ونص، زيت وسكر</p>
      <AnimatePresence>
        {phase === "parsed" && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease }}
            className="mt-4 rounded-[22px] bg-paper-3 p-4"
          >
            <Field k="Customer" v="Fatima Zahra B." />
            <Field k="Amount" v="86.50 DH" strong />
            <Field k="Items" v="Olive oil 1L · Sugar 2kg" />
            <div className="mt-3 flex items-center gap-2 border-t border-rule pt-3 text-[12px] font-medium">
              {pending?.status === "pending" ? (
                <>
                  <LoaderCircle className="size-4 animate-spin text-saffron-deep" />
                  <span>Sent to Fatima. Waiting for her signature.</span>
                </>
              ) : (
                <>
                  <Check className="size-4 text-mint-deep" />
                  <span>Co-signed by Fatima</span>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}

function Field({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex justify-between py-1 text-[13px]">
      <span className="text-ink-soft">{k}</span>
      <span className={cn("tnum", strong ? "text-[15px] font-semibold" : "font-medium")}>{v}</span>
    </div>
  );
}

function Typed({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((w, i) => (
        <motion.span
          key={i}
          initial={{ opacity: 0, filter: "blur(6px)" }}
          animate={{ opacity: 1, filter: "blur(0px)" }}
          transition={{ delay: 0.25 + i * 0.2, duration: 0.35 }}
          className="inline-block pr-[0.25em]"
        >
          {w}
        </motion.span>
      ))}
    </>
  );
}

function Waveform({ live }: { live: boolean }) {
  return (
    <div className="my-4 flex h-12 items-center justify-center gap-[3px]">
      {Array.from({ length: 34 }).map((_, i) => (
        <motion.span
          key={i}
          className="w-[4px] rounded-full bg-majorelle"
          animate={
            live
              ? { height: [6, 8 + ((i * 37) % 36), 6 + ((i * 13) % 14), 6] }
              : { height: 4, opacity: 0.35 }
          }
          transition={live ? { duration: 0.9 + (i % 5) * 0.12, repeat: Infinity, ease: "easeInOut" } : { duration: 0.4 }}
        />
      ))}
    </div>
  );
}

function TapSheet() {
  const { s, dispatch, act } = useDafter();
  const o = s.merchantOverlay;
  const open = o.kind === "tap";
  const phase = o.kind === "tap" ? o.phase : "waiting";
  return (
    <Sheet open={open} onClose={() => dispatch({ type: "merchantOverlay", overlay: { kind: "none" } })}>
      <div className="flex flex-col items-center pb-2 text-center">
        <p className="text-[13px] font-semibold text-ink-soft">Khadija Amrani · 45.00 DH</p>
        <div className="my-5">
          {phase === "done" ? (
            <motion.span
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 22 }}
              className="grid size-28 place-items-center rounded-full bg-mint-soft"
            >
              <Check className="size-12 text-mint-deep" strokeWidth={2.5} />
            </motion.span>
          ) : (
            <button onClick={() => act("tap")} aria-label="Simulate a tap">
              <NfcWaves />
            </button>
          )}
        </div>
        <p className="font-serif text-[26px] leading-tight">
          {phase === "waiting" && "Hold the card near the phone"}
          {phase === "reading" && "Reading card…"}
          {phase === "done" && (s.online ? "Paid and synced" : "Paid. Will sync")}
        </p>
        <p className="mt-1 max-w-[270px] text-[12px] text-ink-soft">
          {s.online
            ? "Settled to your Dafter wallet."
            : "Signed with an offline token on this device. Visa/Mastercard offline data authentication, EMV compliant."}
        </p>
        {!s.online && phase === "done" && (
          <div className="mt-4 flex w-full items-center justify-between rounded-2xl bg-paper-3 px-4 py-3 text-[12px]">
            <span className="flex items-center gap-2 text-ink-soft">
              <WifiOff className="size-4" /> Offline allowance left
            </span>
            <span className="tnum font-semibold">455 / 500 DH</span>
          </div>
        )}
      </div>
    </Sheet>
  );
}

function OfferSheet() {
  const { s, dispatch, act } = useDafter();
  const o = s.merchantOverlay;
  const open = o.kind === "offer" && !!s.offer;
  const accepted = s.offer?.status === "accepted";
  if (!s.offer) return null;
  return (
    <Sheet open={open} onClose={() => dispatch({ type: "merchantOverlay", overlay: { kind: "none" } })}>
      <p className="text-[13px] font-semibold text-ink-soft">{accepted ? "Financing active" : "Offer unlocked by your karné"}</p>
      <Money value={s.offer.amount} digits={0} className="mt-1 font-serif text-[52px] leading-none" />
      <p className="mt-1 text-[13px] text-ink-soft">Stock financing, paid straight to your wholesaler</p>
      <div className="mt-4 rounded-[22px] bg-paper-3 p-4">
        <Field k="Paid to" v={s.offer.partner} />
        <Field k="Cost" v={s.offer.rate} />
        <Field k="Repayment" v="6% of each day's digital takings" />
        <Field k="Typical payoff" v="≈ 5 months" />
      </div>
      {accepted ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 flex items-center gap-3 rounded-[20px] bg-mint-soft px-4 py-3.5 text-[13px]"
        >
          <span className="grid size-9 place-items-center rounded-full bg-mint text-white">
            <Truck className="size-4" />
          </span>
          <span>
            <span className="block font-semibold">Atlas Distribution paid</span>
            <span className="text-ink-soft">Delivery tomorrow before 10:00</span>
          </span>
        </motion.div>
      ) : (
        <Cue on={s.step === 6} className="mt-4 block rounded-[20px]">
          <button onClick={() => act("accept")} className="flex w-full items-center justify-center gap-2 rounded-[20px] bg-majorelle py-4 text-[15px] font-semibold text-white">
            Accept and pay supplier <ArrowUpRight className="size-4" />
          </button>
        </Cue>
      )}
      <p className="mt-3 text-center text-[11px] text-ink-soft">
        Funded by a licensed partner bank. Dafter never lends on its own balance sheet.
      </p>
    </Sheet>
  );
}


