"use client";

import { money } from "@/lib/money";
import { useT, LangSwitch } from "@/lib/i18n";

import { AnimatePresence, motion } from "motion/react";
import { Activity, CircleDot, Leaf, ShieldAlert, ShieldCheck, Wifi, WifiOff } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Money, Wordmark } from "@/components/dafter/ui";
import { newId, useLive } from "@/lib/live/client";
import { balanceOf, digitalToday, scoreOf, totalOwed, walletBalance, type LiveState } from "@/lib/live/model";
import type { LiveEvent } from "@/lib/live/events";
import { ease, useRelTime, ToastProvider, useNow, useToast } from "./kit";
import { useRequireRole } from "./login";
import { logout } from "./auth-client";

type View = "live" | "risk" | "impact";
const dhs = (n: number) => money(n);

export function NetworkLive() {
  const tr = useT();
  return <ToastProvider><Ops /></ToastProvider>;
}

function Ops() {
  const tr = useT();
  const allowed = useRequireRole("admin");
  const live = useLive();
  const [view, setView] = useState<View>("live");
  const s = allowed ? live.state : null;
  const open = s?.alerts.filter((a) => a.status === "blocked").length ?? 0;
  return (
    <div className="app-modern min-h-dvh bg-ink-950 text-ink-100">
      <header className="sticky top-0 z-20 border-b border-ink-800 bg-ink-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <Wordmark /><LangSwitch />
          <span className="hidden text-[13px] text-ink-500 sm:inline">{tr("Network console · acquiring & switching via HPS (simulated)")}</span>
          <span className={cn("ms-auto flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold", live.connected ? "bg-mint/15 text-[oklch(0.82_0.1_165)]" : "bg-ink-800 text-ink-300")}>
            {live.connected ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}{live.connected ? tr("Live") : tr("Connecting…")}
          </span>
          <button onClick={() => { logout("staff"); }} className="rounded-full border border-stamp/40 bg-stamp-soft px-3.5 py-1.5 text-[12px] font-semibold text-stamp-deep">{tr("Log out")}</button>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2 sm:px-6" aria-label={tr("Views")}>
          {([["live", "Live network", Activity], ["risk", "Risk", ShieldAlert], ["impact", "Impact & model", Leaf]] as const).map(([id, label, Icon]) => (
            <button key={id} onClick={() => setView(id)} aria-current={view === id ? "page" : undefined} className={cn("relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-[13px] font-medium", view === id ? "bg-ink-800 text-ink-100" : "text-ink-500 hover:text-ink-300")}>
              <Icon className="size-4" />{tr(label)}{id === "risk" && open > 0 && <span className="size-1.5 rounded-full bg-stamp" />}
            </button>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
        {!s ? <p className="text-ink-500">{tr("Loading…")}</p> : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={view} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease }}>
              {view === "live" && <LiveView s={s} events={live.events} />}
              {view === "risk" && <RiskView s={s} />}
              {view === "impact" && <ImpactView />}
            </motion.div>
          </AnimatePresence>
        )}
      </main>
    </div>
  );
}

function Kpi({ label, children, alert }: { label: string; children: React.ReactNode; alert?: boolean }) {
  const tr = useT();
  return (
    <div className="rounded-2xl border border-ink-800 bg-ink-900 px-4 py-3">
      <p className="text-[12px] text-ink-500">{tr(label)}</p>
      <p className={cn("mt-1 text-[20px] font-semibold", alert ? "text-[oklch(0.75_0.15_27)]" : "text-ink-100")}>{children}</p>
    </div>
  );
}

function LiveView({ s, events }: { s: LiveState; events: LiveEvent[] }) {
  const tr = useT();
  const relTime = useRelTime();
  const now = useNow(15000);
  const pending = s.entries.filter((e) => e.status === "pending").length;
  const queued = s.entries.filter((e) => e.status === "queued").length;
  const ev = [...events].reverse();
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={tr("Shop credit made visible")}><Money value={totalOwed(s)} /></Kpi>
        <Kpi label={tr("Digital payments today")}><Money value={digitalToday(s, now)} /></Kpi>
        <Kpi label={tr("Awaiting co-signature")}>{pending}</Kpi>
        <Kpi label={tr("Attacks blocked")} alert={s.alerts.length > 0}>{s.alerts.length}</Kpi>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-2xl border border-ink-800 bg-ink-900">
          <h2 className="border-b border-ink-800 px-4 py-3 text-[13px] font-semibold">{tr("Event stream")} <span className="font-normal text-ink-500">{tr("· every action from every device")}</span></h2>
          <ul className="max-h-[62dvh] overflow-y-auto">
            {ev.length === 0 && <li className="px-4 py-6 text-[13px] text-ink-500">{tr("No events yet. Add a line from the shop app to see it here.")}</li>}
            <AnimatePresence initial={false}>
              {ev.map((e) => (
                <motion.li key={e.seq} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} transition={{ duration: 0.35, ease }} className="overflow-hidden">
                  <div className={cn("flex items-start gap-3 border-b border-ink-800/70 px-4 py-2.5 text-[13px]", !e.ok && "bg-stamp/10", e.type === "simulateFraud" && "bg-stamp/15")}>
                    <span className="tnum w-16 shrink-0 font-mono text-[11px] text-ink-500">{new Date(e.at).toLocaleTimeString("en-GB")}</span>
                    <CircleDot className={cn("mt-0.5 size-3.5 shrink-0", !e.ok || e.type === "simulateFraud" ? "text-stamp" : e.type === "sign" ? "text-majorelle-bright" : e.type === "pay" ? "text-mint" : "text-saffron")} />
                    <span className="min-w-0 text-ink-300">{tr(e.summary)}</span>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </section>
        <aside className="rounded-2xl border border-ink-800 bg-ink-900 p-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-500">{tr("Merchant 360")}</p>
          <p className="mt-1 text-[16px] font-semibold">{tr(s.merchant.name)}</p>
          <p className="text-[12px] text-ink-500">{tr("{v0} · since {v1}", { v0: s.merchant.city, v1: s.merchant.since })}</p>
          <dl className="mt-4 space-y-2.5 text-[13px]">
            {([["Deftar Score", String(scoreOf(s).score)], ["Open karné", dhs(totalOwed(s))], ["Wallet", dhs(walletBalance(s))], ["Offline payments to sync", String(queued)], ["Stock financing", s.offer ? (s.offer.status === "accepted" ? "Active" : "Offered") : "Not yet"]] as const).map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-ink-800 pb-2"><dt className="text-ink-500">{tr(k)}</dt><dd className="tnum font-semibold">{tr(v)}</dd></div>
            ))}
          </dl>
          <p className="mt-5 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-500">{tr("Customers")}</p>
          <ul className="mt-2 space-y-1.5 text-[13px]">
            {s.customers.map((c) => (
              <li key={c.id} className="flex justify-between"><span className="truncate text-ink-300">{tr(c.name)}</span><span className="tnum">{dhs(balanceOf(s, c.id))}</span></li>
            ))}
          </ul>
          <p className="mt-4 text-[11px] text-ink-500">{tr("Updated")} {relTime(Math.max(...s.entries.map((e) => e.createdAt)), now)}</p>
        </aside>
      </div>
    </div>
  );
}

function RiskView({ s }: { s: LiveState }) {
  const tr = useT();
  const live = useLive();
  const toast = useToast();
  const [target, setTarget] = useState(s.customers[0]?.id ?? "");
  const simulate = async () => {
    const r = await live.send({ type: "simulateFraud", id: newId("fr"), customerId: target, amount: 2400 });
    toast(r.ok ? tr("Attack simulated and blocked. The customer was notified.") : r.error ?? "Error", r.ok ? "warn" : "err");
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="space-y-3">
        {s.alerts.length === 0 && (
          <div className="rounded-2xl border border-ink-800 bg-ink-900 p-8 text-center">
            <ShieldCheck className="mx-auto size-8 text-mint" />
            <p className="mt-3 text-[15px] font-semibold">{tr("No open cases")}</p>
            <p className="mx-auto mt-1 max-w-md text-[13px] text-ink-500">{tr("Every payment and ledger entry is scored in real time. Simulate an attack on the right to see a case.")}</p>
          </div>
        )}
        {s.alerts.map((a) => {
          const c = s.customers.find((x) => x.id === a.customerId);
          return (
            <article key={a.id} className="rounded-2xl border border-ink-800 bg-ink-900 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.06em] text-ink-500">{tr("Case")} {a.id.slice(0, 11)}</p>
                  <h3 className="mt-1 text-[17px] font-semibold">{tr("Account-takeover attempt on {v0}", { v0: c?.name ?? tr("Customer") })}</h3>
                  <p className="text-[12px] text-ink-500">{a.device} · {a.city}</p>
                </div>
                <span className={cn("rounded-full px-3 py-1 text-[12px] font-semibold", a.status === "blocked" ? "bg-stamp text-white" : a.status === "confirmed" ? "bg-ink-700 text-ink-100" : "bg-mint/20 text-[oklch(0.82_0.1_165)]")}>{a.status === "blocked" ? tr("Blocked") : a.status === "confirmed" ? tr("Confirmed fraud") : tr("Cleared")}</span>
              </div>
              <p className="mt-3 text-[13px] text-ink-300">{tr("Attempted")} <b className="text-ink-100">{dhs(a.amount)}</b>  {tr("· risk")} <b className="text-ink-100">{a.score.toFixed(2)}</b>  {tr("· money moved:")} <b className="text-[oklch(0.8_0.11_165)]">{tr("0 DH")}</b></p>
              {a.model && <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-[#7a6aff]/10 px-3 py-2 text-[12px] text-[#c9c3ff]"><span className="font-semibold">{tr("Why the AI blocked it")}</span><span className="text-ink-500">·</span><span>{tr("Gradient-boosted model · {trees} trees · AUC {auc} on held-out data", { trees: a.model.trees, auc: a.model.auc.toFixed(3) })}</span></p>}
              <ul className="mt-4 space-y-2.5">
                {a.factors.map((f) => (
                  <li key={tr(f.label)}>
                    <div className="flex justify-between gap-3 text-[12px]"><span className="text-ink-300">{tr(f.label)}</span><span className="tnum font-mono text-ink-500">{Math.round(f.weight * 100)}%</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-ink-800"><motion.div initial={{ width: 0 }} animate={{ width: `${(f.weight / Math.max(...a.factors.map((x) => x.weight))) * 100}%` }} transition={{ duration: 0.7, ease }} className="h-full rounded-full bg-stamp" /></div>
                  </li>
                ))}
              </ul>
              {a.status === "blocked" && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button onClick={() => live.send({ type: "resolveFraud", alertId: a.id, status: "confirmed" })} className="rounded-xl bg-stamp px-4 py-2 text-[13px] font-semibold text-white">{tr("Confirm fraud")}</button>
                  <button onClick={() => live.send({ type: "resolveFraud", alertId: a.id, status: "cleared" })} className="rounded-xl bg-ink-800 px-4 py-2 text-[13px] font-semibold">{tr("False alarm, unlock")}</button>
                </div>
              )}
            </article>
          );
        })}
      </section>
      <aside className="h-fit rounded-2xl border border-ink-800 bg-ink-900 p-4">
        <p className="text-[13px] font-semibold">{tr("Simulate a SIM-swap attack")}</p>
        <p className="mt-1 text-[12px] text-ink-500">{tr("Sends a 2,400 DH wallet transfer from a new device in another city. Watch it get blocked, and the customer's phone get the alert.")}</p>
        <select value={target} onChange={(e) => setTarget(e.target.value)} className="mt-3 w-full rounded-xl border border-ink-700 bg-ink-850 px-3 py-2.5 text-[14px] text-ink-100">
          {s.customers.map((c) => <option key={c.id} value={c.id}>{tr(c.name)}</option>)}
        </select>
        <button onClick={simulate} className="mt-3 w-full rounded-xl bg-stamp px-4 py-3 text-[14px] font-semibold text-white">{tr("Launch attack")}</button>
        <p className="mt-5 text-[11px] font-medium uppercase tracking-[0.06em] text-ink-500">{tr("Controls in play")}</p>
        <ul className="mt-2 grid grid-cols-2 gap-2 text-[12px] text-ink-300">
          {["Device binding + biometrics", "SIM-swap feed from operators", "EMV tokenisation · PCI DSS", "Tiered KYC with CNIE", "Data kept in Morocco (Law 09-08)", "AML screening · BAM rules"].map((c) => <li key={c} className="rounded-lg bg-ink-850 px-2.5 py-2">{tr(c)}</li>)}
        </ul>
      </aside>
    </div>
  );
}

function ImpactView() {
  const tr = useT();
  const rows = [
    ["Hanouts on Deftar", "18.4k", "150k"], ["First-ever credit files", "61k", "900k"], ["Women-led shops financed", "34%", "40%"],
    ["Karné disputes", "−72%", "−85%"], ["Merchant digital share", "29%", "55%"], ["Fraud loss", "3.1 bps", "< 2 bps"],
  ];
  const econ = [["QR + tap MDR at 0.9% on 18,000 DH", "+162"], ["Financing origination share (2% of loans)", "+25"], ["Karné Pro (29 DH, 30% take rate)", "+9"], ["Switching & scheme fees (HPS rails)", "−38"], ["Cloud, SMS, support", "−22"]];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-2xl border border-ink-800 bg-ink-900 p-5">
        <h2 className="text-[13px] font-semibold">{tr("What we measure · pilot targets (projected)")}</h2>
        <table className="mt-3 w-full text-[13px]">
          <thead><tr className="text-start text-[11px] uppercase tracking-[0.06em] text-ink-500"><th className="pb-2 font-medium">{tr("KPI")}</th><th className="pb-2 text-end font-medium">{tr("Year 1")}</th><th className="pb-2 text-end font-medium">{tr("Year 3")}</th></tr></thead>
          <tbody>{rows.map(([k, a, b]) => <tr key={k} className="border-t border-ink-800"><td className="py-2 text-ink-300">{tr(k)}</td><td className="tnum py-2 text-end font-semibold">{a}</td><td className="tnum py-2 text-end text-ink-500">{b}</td></tr>)}</tbody>
        </table>
        <div className="mt-4 flex flex-wrap gap-1.5 text-[11px]">{["SDG 1", "SDG 5", "SDG 8", "SDG 10"].map((t) => <span key={t} className="rounded-full border border-ink-700 px-2.5 py-1 text-ink-300">{t}</span>)}</div>
      </section>
      <section className="rounded-2xl border border-ink-800 bg-ink-900 p-5">
        <h2 className="text-[13px] font-semibold">{tr("Unit economics · one hanout, per month (projected)")}</h2>
        <ul className="mt-3 text-[13px]">
          {econ.map(([k, v]) => <li key={k} className="flex justify-between gap-3 border-b border-ink-800 py-2"><span className="text-ink-300">{tr(k)}</span><span className={cn("tnum font-mono", v.startsWith("+") ? "text-ink-100" : "text-ink-500")}>{tr(v)}</span></li>)}
          <li className="flex justify-between py-2.5 text-[14px]"><span className="font-semibold">{tr("Contribution margin")}</span><span className="tnum font-mono font-semibold text-[oklch(0.8_0.11_165)]">{tr("+136 DH")}</span></li>
        </ul>
      </section>
    </div>
  );
}
