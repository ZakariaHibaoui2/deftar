"use client";

import { AnimatePresence, motion } from "motion/react";
import { Activity, CircleDot, Gauge, Leaf, RadioTower, ShieldAlert, ShieldCheck, Wifi, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { FATIMA, MERCHANT, clock, dh, useDafter, type ConsoleView, type Txn } from "@/lib/dafter/store";
import { Money } from "./ui";

const ease = [0.16, 1, 0.3, 1] as const;

export function Console() {
  const { s, dispatch } = useDafter();
  const views: { id: ConsoleView; label: string; icon: typeof Activity }[] = [
    { id: "live", label: "Live network", icon: Activity },
    { id: "risk", label: "Risk", icon: ShieldAlert },
    { id: "impact", label: "Impact & model", icon: Leaf },
  ];
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[22px] border border-ink-800 bg-ink-900">
      <header className="flex items-center gap-4 border-b border-ink-800 px-5 py-3">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-ink-100">Network console</p>
          <p className="truncate text-[11px] text-ink-500">Dafter ops · acquiring &amp; switching via HPS (simulated)</p>
        </div>
        <nav className="ml-auto flex rounded-xl bg-ink-950 p-1">
          {views.map((v) => (
            <button
              key={v.id}
              onClick={() => dispatch({ type: "consoleView", view: v.id })}
              className={cn(
                "relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors duration-200",
                s.consoleView === v.id ? "text-ink-100" : "text-ink-500 hover:text-ink-300",
              )}
            >
              {s.consoleView === v.id && (
                <motion.span layoutId="console-tab" className="absolute inset-0 rounded-lg bg-ink-800" transition={{ duration: 0.35, ease }} />
              )}
              <v.icon className="relative size-3.5" />
              <span className="relative">{v.label}</span>
              {v.id === "risk" && s.fraud && <span className="relative size-1.5 rounded-full bg-stamp" />}
            </button>
          ))}
        </nav>
      </header>
      <div className="relative min-h-0 flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={s.consoleView}
            initial={{ opacity: 0, filter: "blur(4px)" }}
            animate={{ opacity: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, filter: "blur(4px)" }}
            transition={{ duration: 0.3, ease }}
            className="absolute inset-0"
          >
            {s.consoleView === "live" && <Live />}
            {s.consoleView === "risk" && <Risk />}
            {s.consoleView === "impact" && <Impact />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ------------------------------ Live ------------------------------- */

function Kpis() {
  const { s } = useDafter();
  const items = [
    { l: "Hanouts live", v: <Money value={s.network.merchants} digits={0} unit={false} /> },
    { l: "Volume today", v: <Money value={s.network.volume} digits={0} /> },
    { l: "Shop credit made visible", v: <Money value={s.network.ledger} digits={0} /> },
    { l: "Fraud blocked today", v: <Money value={s.network.blocked} digits={0} unit={false} />, alert: !!s.fraud },
  ];
  return (
    <div className="grid grid-cols-4 divide-x divide-ink-800 border-b border-ink-800">
      {items.map((k) => (
        <div key={k.l} className="px-5 py-3.5">
          <p className="text-[11px] text-ink-500">{k.l}</p>
          <p className={cn("mt-1 text-[19px] font-semibold tracking-[-0.01em]", k.alert ? "text-[oklch(0.75_0.15_27)]" : "text-ink-100")}>{k.v}</p>
        </div>
      ))}
    </div>
  );
}

function Live() {
  const { s } = useDafter();
  return (
    <div className="flex h-full flex-col">
      <Kpis />
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(200px,0.42fr)]">
        <div className="flex min-h-0 flex-col border-r border-ink-800">
          <div className="grid grid-cols-[54px_minmax(0,1fr)_42px_72px_34px_60px] gap-2.5 px-5 pb-2 pt-3 text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-500">
            <span>Time</span>
            <span>Merchant</span>
            <span>Rail</span>
            <span className="text-right">Amount</span>
            <span>Risk</span>
            <span>Status</span>
          </div>
          <ul className="no-scrollbar min-h-0 flex-1 overflow-hidden">
            <AnimatePresence initial={false}>
              {s.feed.slice(0, 22).map((t) => (
                <Row key={t.id} t={t} />
              ))}
            </AnimatePresence>
          </ul>
        </div>
        <Merchant360 />
      </div>
    </div>
  );
}

function Row({ t }: { t: Txn }) {
  const statusTone = {
    approved: "text-[oklch(0.8_0.11_165)]",
    signed: "text-majorelle-bright",
    queued: "text-saffron",
    blocked: "text-[oklch(0.75_0.15_27)]",
  }[t.status];
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4, ease }}
      className="overflow-hidden"
    >
      <div
        className={cn(
          "grid grid-cols-[64px_1fr_64px_92px_70px_78px] items-center gap-3 px-5 py-[7px] text-[12px] transition-colors duration-700",
          t.ours && t.status !== "blocked" && "bg-majorelle/14",
          t.status === "blocked" && "bg-stamp/16",
        )}
      >
        <span className="tnum font-mono text-[11px] text-ink-500">{clock(t.at)}</span>
        <span className="truncate text-ink-100">
          {t.merchant}
        </span>
        <span className="text-ink-300">{t.method}</span>
        <span className="tnum text-right font-mono text-ink-100">{t.amount.toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
        <span className="flex items-center" title={`Risk ${t.risk.toFixed(2)}`}>
          <span className="h-1 w-8 overflow-hidden rounded-full bg-ink-800">
            <span
              style={{ width: `${Math.max(6, t.risk * 100)}%` }}
              className={cn("block h-full rounded-full", t.risk > 0.7 ? "bg-stamp" : t.risk > 0.35 ? "bg-saffron" : "bg-mint")}
            />
          </span>
        </span>
        <span className={cn("text-[11px] font-medium capitalize", statusTone)}>{t.status}</span>
      </div>
    </motion.li>
  );
}

function Merchant360() {
  const { s } = useDafter();
  const owed = s.customers.reduce((a, c) => a + c.balance, 0);
  const fatima = s.customers.find((c) => c.id === FATIMA)!;
  const queued = s.entries.filter((e) => e.status === "queued").length;
  return (
    <aside className="no-scrollbar flex min-h-0 flex-col overflow-y-auto px-5 py-4">
      <p className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-500">Merchant 360</p>
      <p className="mt-1 text-[15px] font-semibold text-ink-100">{MERCHANT.name}</p>
      <p className="text-[12px] text-ink-500">{MERCHANT.city} · since {MERCHANT.since}</p>

      <div
        className={cn(
          "mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-[12px] font-medium transition-colors duration-500",
          s.online ? "bg-mint/12 text-[oklch(0.82_0.1_165)]" : "bg-saffron/14 text-saffron",
        )}
      >
        {s.online ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
        {s.online ? (queued ? `Syncing ${queued} offline payment` : "Online · in sync") : "Offline · accepting with tokens"}
      </div>

      <dl className="mt-4 space-y-3 text-[12px]">
        <Stat k="Dafter Score" v={<Money value={s.score} digits={0} unit={false} />} accent />
        <Stat k="Open karné" v={<Money value={owed} />} />
        <Stat k="Fatima's tab" v={<Money value={fatima.balance} />} />
        <Stat k="Wallet" v={<Money value={s.wallet} />} />
        <Stat
          k="Digital share today"
          v={<span className="tnum">{Math.round((s.takingsDigital / (s.takingsCash + s.takingsDigital)) * 100)}%</span>}
        />
      </dl>

      <p className="mt-5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-500">Ledger events</p>
      <ol className="mt-2 space-y-2">
        <AnimatePresence initial={false}>
          {s.entries.slice(0, 6).map((e) => (
            <motion.li
              key={e.id + e.status}
              initial={{ opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, ease }}
              className="flex items-start gap-2 text-[12px]"
            >
              <CircleDot
                className={cn(
                  "mt-0.5 size-3 shrink-0",
                  e.status === "pending" && "text-saffron",
                  e.status === "signed" && "text-majorelle-bright",
                  e.status === "settled" && "text-mint",
                  e.status === "queued" && "text-ink-500",
                )}
              />
              <span className="text-ink-300">
                {e.kind === "credit" ? "Credit" : "Repayment"} {dh(e.amount)} ·{" "}
                <span className="text-ink-500">
                  {e.status === "pending" ? "awaiting co-sign" : e.status === "signed" ? "co-signed, hash anchored" : e.status === "queued" ? "offline token" : "settled"}
                </span>
              </span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </aside>
  );
}

function Stat({ k, v, accent }: { k: string; v: React.ReactNode; accent?: boolean }) {
  return (
    <div className="flex items-baseline justify-between border-b border-ink-800 pb-2">
      <dt className="text-ink-500">{k}</dt>
      <dd className={cn("text-[14px] font-semibold", accent ? "text-majorelle-bright" : "text-ink-100")}>{v}</dd>
    </div>
  );
}

/* ------------------------------ Risk ------------------------------- */

function Risk() {
  const { s } = useDafter();
  const f = s.fraud;
  if (!f)
    return (
      <div className="grid h-full place-items-center p-8 text-center">
        <div>
          <ShieldCheck className="mx-auto size-8 text-mint" />
          <p className="mt-3 text-[15px] font-semibold text-ink-100">No open cases</p>
          <p className="mt-1 max-w-[340px] text-[12px] text-ink-500">
            Every payment and ledger entry is scored in under 50 ms. Blocks happen automatically above 0.85; anything between 0.6 and 0.85 goes to a human review queue.
          </p>
        </div>
      </div>
    );
  const timeline = [
    ["06:18", "Operator signal: SIM re-issued for +212 6•• •• 47"],
    ["09:20", "Login from unknown Android device · Tanger"],
    ["09:21", "Biometric binding missing, so the session is downgraded"],
    ["09:22", "Transfer of 2,400 DH to wallet W-77812 (2 days old)"],
    ["09:22", "Scored 0.94 · auto-blocked in 38 ms"],
    ["09:22", "Fatima notified by push and Darija SMS · transfers locked"],
  ];
  return (
    <div className="no-scrollbar grid h-full grid-cols-[1.15fr_1fr] overflow-y-auto">
      <section className="border-r border-ink-800 p-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-500">Case {f.id}</p>
            <p className="mt-1 text-[17px] font-semibold text-ink-100">Account-takeover attempt on Fatima Zahra B.</p>
            <p className="mt-0.5 text-[12px] text-ink-500">{f.device}</p>
          </div>
          <span className="rounded-full bg-stamp px-3 py-1 text-[12px] font-semibold text-white">Blocked</span>
        </div>
        <div className="mt-5 flex items-center gap-6">
          <ScoreDial v={f.score} />
          <div className="text-[12px] text-ink-300">
            <p>
              Attempted <span className="font-semibold text-ink-100">{dh(f.amount, 0)}</span>
            </p>
            <p className="mt-1">From {f.city}</p>
            <p className="mt-1">Money moved: <span className="font-semibold text-[oklch(0.8_0.11_165)]">0 DH</span></p>
          </div>
        </div>
        <p className="mt-6 text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-500">Why the model blocked it</p>
        <ul className="mt-3 space-y-2.5">
          {f.factors.map((x, i) => (
            <li key={x.label}>
              <div className="flex justify-between text-[12px]">
                <span className="text-ink-300">{x.label}</span>
                <span className="tnum font-mono text-ink-500">+{x.weight.toFixed(2)}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-ink-800">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${(x.weight / 0.31) * 100}%` }}
                  transition={{ delay: 0.15 + i * 0.08, duration: 0.7, ease }}
                  className="h-full rounded-full bg-stamp"
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="p-5">
        <p className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-500">Timeline</p>
        <ol className="mt-3 space-y-0">
          {timeline.map(([t, d], i) => (
            <motion.li
              key={i}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + Math.min(i, 3) * 0.06, duration: 0.35, ease }}
              className="relative flex gap-3 pb-3.5"
            >
              <span className="tnum w-10 shrink-0 font-mono text-[11px] text-ink-500">{t}</span>
              <span className={cn("relative mt-1.5 size-2 shrink-0 rounded-full", i === 4 ? "bg-stamp" : "bg-ink-700")} />
              <span className={cn("text-[12px]", i >= 4 ? "text-ink-100" : "text-ink-300")}>{d}</span>
            </motion.li>
          ))}
        </ol>
        <p className="mt-3 text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-500">Controls in play</p>
        <ul className="mt-2 grid grid-cols-2 gap-2 text-[11.5px] text-ink-300">
          {[
            "Device binding + biometrics",
            "SIM-swap feed from operators",
            "EMV tokenisation · PCI DSS",
            "Tiered KYC with CNIE",
            "Data stays in Morocco (Law 09-08)",
            "AML screening · BAM rules",
          ].map((c) => (
            <li key={c} className="rounded-lg bg-ink-850 px-2.5 py-2">
              {c}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ScoreDial({ v }: { v: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-[92px]">
      <svg viewBox="0 0 92 92" className="absolute inset-0 -rotate-90">
        <circle cx="46" cy="46" r={r} fill="none" stroke="var(--color-ink-800)" strokeWidth="8" />
        <motion.circle
          cx="46"
          cy="46"
          r={r}
          fill="none"
          stroke="var(--color-stamp)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - v) }}
          transition={{ duration: 1.1, ease }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="tnum font-mono text-[20px] font-semibold text-ink-100">{v.toFixed(2)}</p>
          <p className="text-[9.5px] text-ink-500">risk</p>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- Impact ------------------------------ */

const CURVE = [0.4, 0.9, 1.7, 2.9, 4.6, 6.8, 9.5, 12.9, 17.1, 22.2, 28.4, 35.6];

function Impact() {
  const metrics = [
    { l: "Hanouts on Dafter", now: "18.4k", y3: "150k", p: 0.12 },
    { l: "First-ever credit files", now: "61k", y3: "900k", p: 0.07 },
    { l: "Women-led shops financed", now: "34%", y3: "40%", p: 0.85 },
    { l: "Karné disputes", now: "−72%", y3: "−85%", p: 0.85 },
    { l: "Merchant digital share", now: "29%", y3: "55%", p: 0.53 },
    { l: "Fraud loss", now: "3.1 bps", y3: "< 2 bps", p: 0.64 },
  ];
  return (
    <div className="no-scrollbar grid h-full grid-cols-[1.15fr_1fr] overflow-y-auto">
      <section className="border-r border-ink-800 p-5">
        <p className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-500">Informal credit made visible · pilot projection</p>
        <p className="mt-1 text-[24px] font-semibold text-ink-100">
          35.6M DH <span className="text-[13px] font-normal text-ink-500">in 12 months, 3 cities</span>
        </p>
        <AreaChart data={CURVE} />
        <p className="mt-5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-500">What we measure, and the year-3 target</p>
        <table className="mt-2 w-full text-[12px]">
          <tbody>
            {metrics.map((m) => (
              <tr key={m.l} className="border-b border-ink-800">
                <td className="py-2 text-ink-300">{m.l}</td>
                <td className="tnum py-2 text-right font-semibold text-ink-100">{m.now}</td>
                <td className="w-[90px] py-2 pl-3">
                  <div className="h-1 rounded-full bg-ink-800">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${m.p * 100}%` }} transition={{ duration: 0.8, ease }} className="h-full rounded-full bg-majorelle-bright" />
                  </div>
                </td>
                <td className="tnum py-2 text-right text-ink-500">{m.y3}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 flex flex-wrap gap-1.5 text-[11px]">
          {["SDG 1 · No poverty", "SDG 5 · Gender equality", "SDG 8 · Decent work", "SDG 10 · Reduced inequality"].map((t) => (
            <span key={t} className="rounded-full border border-ink-700 px-2.5 py-1 text-ink-300">
              {t}
            </span>
          ))}
        </div>
      </section>
      <section className="p-5">
        <p className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-500">Unit economics · one hanout, per month</p>
        <ul className="mt-3 text-[12px]">
          {[
            ["QR + tap MDR at 0.9% on 18,000 DH", "+162"],
            ["Financing origination share (2% of loans)", "+25"],
            ["Karné Pro (29 DH, 30% take rate)", "+9"],
            ["Switching & scheme fees (HPS rails)", "−38"],
            ["Cloud, SMS, support", "−22"],
          ].map(([k, v]) => (
            <li key={k} className="flex justify-between border-b border-ink-800 py-2">
              <span className="text-ink-300">{k}</span>
              <span className={cn("tnum font-mono", v.startsWith("+") ? "text-ink-100" : "text-ink-500")}>{v}</span>
            </li>
          ))}
          <li className="flex justify-between py-2.5 text-[13px]">
            <span className="font-semibold text-ink-100">Contribution margin</span>
            <span className="tnum font-mono font-semibold text-[oklch(0.8_0.11_165)]">+136 DH</span>
          </li>
        </ul>
        <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
          {[
            ["350 DH", "CAC via wholesalers"],
            ["2.6 mo", "payback"],
            ["0 DH", "hardware per shop"],
          ].map(([a, b]) => (
            <div key={b} className="rounded-xl bg-ink-850 px-3 py-2.5">
              <p className="tnum text-[15px] font-semibold text-ink-100">{a}</p>
              <p className="text-ink-500">{b}</p>
            </div>
          ))}
        </div>
        <p className="mt-5 text-[10.5px] font-medium uppercase tracking-[0.06em] text-ink-500">Why HPS</p>
        <ul className="mt-2 space-y-2 text-[12px] text-ink-300">
          <li className="flex gap-2">
            <RadioTower className="mt-0.5 size-3.5 shrink-0 text-majorelle-bright" />
            Every Dafter payment is an acquiring and switching transaction on existing rails.
          </li>
          <li className="flex gap-2">
            <Gauge className="mt-0.5 size-3.5 shrink-0 text-majorelle-bright" />
            Signed karné data gives HPS bank clients a new, scored SME lending book.
          </li>
          <li className="flex gap-2">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-majorelle-bright" />
            Bank-grade fraud and tokenisation reach the last mile without a terminal.
          </li>
        </ul>
      </section>
    </div>
  );
}

function AreaChart({ data }: { data: number[] }) {
  const w = 460;
  const h = 150;
  const pad = 4;
  const max = Math.max(...data) * 1.08;
  const pts = data.map((v, i) => [pad + (i / (data.length - 1)) * (w - pad * 2), h - (v / max) * (h - 12)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const area = `${line} L${w - pad} ${h} L${pad} ${h} Z`;
  const months = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
  return (
    <div className="mt-3">
      <svg viewBox={`0 0 ${w} ${h + 18}`} className="w-full">
        <defs>
          <linearGradient id="ar" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--color-majorelle-bright)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--color-majorelle-bright)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((g) => (
          <line key={g} x1={0} x2={w} y1={h * g} y2={h * g} stroke="var(--color-ink-800)" strokeDasharray="2 4" />
        ))}
        <motion.path d={area} fill="url(#ar)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.4 }} />
        <motion.path
          d={line}
          fill="none"
          stroke="var(--color-majorelle-bright)"
          strokeWidth="2.2"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.2, ease }}
        />
        <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r="3.5" fill="var(--color-majorelle-bright)" />
        {months.map((m, i) => (
          <text key={i} x={pad + (i / 11) * (w - pad * 2)} y={h + 14} fontSize="9.5" textAnchor="middle" fill="var(--color-ink-500)">
            {m}
          </text>
        ))}
      </svg>
    </div>
  );
}
