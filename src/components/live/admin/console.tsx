"use client";

import { motion } from "motion/react";
import { Activity, LogOut, Radio, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LangSwitch, useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Mark } from "@/components/dafter/ui";
import { newId, useLive } from "@/lib/live/client";
import { ClickFxLayer, DotMatrix, DotMatrixField, fx, MascotDock } from "../fx2";
import { ease, ToastProvider, useToast } from "../kit";
import { useRequireRole } from "../login";
import { logout, useMe } from "../auth-client";
import { Panel } from "./bits";
import { kpis, toTxns, type Txn } from "./derive";
import { TxnDrawer } from "./drawer";
import { CustomersPanel, DemoControls, FraudPanel, NetworkPanel, SwitchLog } from "./panels";
import { TxnTable } from "./table";

export function AdminConsole() {
  return <ToastProvider><Console /></ToastProvider>;
}

function Console() {
  const { t } = useLang();
  const allowed = useRequireRole("admin");
  const live = useLive();
  const toast = useToast();
  const { me } = useMe();
  // the clock starts after mount, so nothing time-dependent runs during prerender
  const [now, setNow] = useState(0);
  useEffect(() => { const tick = () => setNow(Date.now()); tick(); const id = window.setInterval(tick, 10000); return () => clearInterval(id); }, []);
  const s = allowed ? live.state : null;
  const rows = useMemo(() => (s ? toTxns(s) : []), [s]);
  const k = useMemo(() => (s ? kpis(s, rows, now) : null), [s, rows, now]);
  const [openId, setOpenId] = useState<string | null>(null);
  const open: Txn | null = rows.find((r) => r.id === openId) ?? null;

  // flash rows that arrive after the first paint
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!rows.length) return;
    if (!seen.current) { seen.current = new Set(rows.map((r) => r.id)); return; }
    const added = rows.filter((r) => !seen.current!.has(r.id));
    if (!added.length) return;
    added.forEach((r) => seen.current!.add(r.id));
    setFresh((f) => new Set([...f, ...added.map((r) => r.id)]));
    const top = added[0];
    if (top.status === "flagged") fx.react("wow", t("Attack blocked. 0 DH moved."));
    else if (top.type === "payment") fx.react("happy", t("Payment through the switch"));
    window.setTimeout(() => setFresh((f) => { const n = new Set(f); added.forEach((r) => n.delete(r.id)); return n; }), 4200);
  }, [rows, t]);

  const notify = useCallback((ok: boolean, msg: string) => {
    toast(t(msg), ok ? "ok" : "err");
    fx.burst(ok ? "success" : "error");
  }, [toast, t]);

  const simulate = async (customerId: string, amount: number) => {
    const r = await live.send({ type: "simulateFraud", id: newId("fr"), customerId, amount });
    if (r.ok) { toast(t("Attack simulated and blocked. The customer was notified."), "warn"); fx.burst("error"); fx.react("wow", t("Attack blocked. 0 DH moved.")); }
    else notify(false, r.error ?? "Error");
  };
  const resolve = async (alertId: string, status: "confirmed" | "cleared") => {
    const r = await live.send({ type: "resolveFraud", alertId, status });
    if (r.ok) { notify(true, status === "confirmed" ? "Fraud confirmed. Device banned." : "Cleared. The wallet is unlocked."); fx.react(status === "confirmed" ? "think" : "happy"); }
    else notify(false, r.error ?? "Error");
  };
  const sync = async () => {
    const r = await live.send({ type: "sync" });
    if (r.ok) { notify(true, "Offline payments settled through the switch"); fx.burst("coins"); }
    else notify(false, r.error ?? "Error");
  };
  const reset = async () => {
    const r = await live.send({ type: "reset" });
    if (r.ok) { seen.current = null; setOpenId(null); notify(true, "Demo reset. Every phone is back to the seed."); fx.react("wave"); }
    else notify(false, r.error ?? "Error");
  };

  const adminName = me?.user?.name ?? t("Ops admin");

  return (
    <div className="app-modern relative min-h-dvh overflow-x-clip bg-[#0a0b11] text-[#f3f4fa]">
      <div aria-hidden className="pointer-events-none fixed inset-0">
        <DotMatrixField className="opacity-40" color="#7a6aff" />
        <div className="absolute -top-40 start-1/4 size-[520px] rounded-full bg-[#7a6aff]/[0.09] blur-[120px]" />
        <div className="absolute -top-20 end-0 size-[380px] rounded-full bg-[#14cc9e]/[0.05] blur-[110px]" />
      </div>

      {/* header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#0a0b11]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-6">
          <a href="/admin" className="flex items-center gap-2.5" aria-label={t("Dafter Switch · operations console")}>
            <Mark className="size-7" />
            <span className="flex flex-col leading-none">
              <span className="text-[15px] font-semibold tracking-[-0.01em]">Dafter <span className="text-[#a99fff]">{t("Switch")}</span></span>
              <span className="mt-0.5 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[#6b6f86]">{t("Operations console")}</span>
            </span>
          </a>
          <span className={cn("ms-1 hidden items-center gap-2 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold sm:flex", live.connected ? "border-[#14cc9e]/30 bg-[#14cc9e]/10 text-[#5ff0c8]" : "border-[#ffb020]/30 bg-[#ffb020]/10 text-[#ffcf73]")} role="status">
            <span className="relative flex size-2">
              <span className={cn("absolute inset-0 animate-ping rounded-full motion-reduce:hidden", live.connected ? "bg-[#14cc9e]" : "bg-[#ffb020]")} />
              <span className={cn("relative size-2 rounded-full", live.connected ? "bg-[#14cc9e]" : "bg-[#ffb020]")} />
            </span>
            {live.connected ? t("Live · HPS link up") : t("Reconnecting…")}
          </span>
          <div className="ms-auto flex items-center gap-2">
            <a href="/ops" className="flex items-center gap-1.5 rounded-full border border-[#7a6aff]/40 bg-[#7a6aff]/15 px-3 py-1.5 text-[12px] font-semibold text-[#b4abff]"><span className="size-1.5 animate-pulse rounded-full bg-[#5cf0c8]" />{t("Live network")}</a><a href="/transactions" className="rounded-full border border-mint/30 bg-mint/10 px-3 py-1.5 text-[12px] font-semibold text-mint">{t("Transaction database")}</a>
            <LangSwitch />
            <span className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] py-1 pe-3 ps-1 md:flex">
              <span className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-[#14cc9e] to-[#078a68]"><ShieldCheck className="size-3.5 text-white" /></span>
              <span className="text-[12px] font-medium text-[#e4e5ee]">{adminName}</span>
            </span>
            <button onClick={() => { fx.react("wave"); logout("staff"); }} className="inline-flex items-center gap-1.5 rounded-full border border-[#f04438]/35 bg-[#f04438]/10 px-3 py-1.5 text-[12.5px] font-semibold text-[#ff9b93] hover:bg-[#f04438]/20">
              <LogOut className="size-3.5 rtl:rotate-180" />{t("Log out")}
            </button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-[1600px] px-4 pb-16 pt-5 sm:px-6">
        {!s || !k || !now ? <Skeleton /> : (
          <>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h1 className="text-[22px] font-semibold tracking-[-0.02em] sm:text-[26px]">{t("Network command center")}</h1>
                <p className="mt-0.5 text-[13px] text-[#9b9fb4]">{t("Every ledger line, payment and attack across the network, as the switch sees it.")}</p>
              </div>
              <span className="flex items-center gap-1.5 text-[11.5px] text-[#6b6f86]"><Radio className="size-3.5 text-[#14cc9e]" />{t("Acquiring & switching via HPS (simulated)")}</span>
            </div>

            {/* KPI strip */}
            <section aria-label={t("Key figures")} className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">
              <Kpi i={0} label={t("Volume today")} value={fmt(k.volumeToday)} unit={t("DH")} sub={t("{v} DH all time", { v: fmt(k.volumeAll, 0) })} accent="#7a6aff" />
              <Kpi i={1} label={t("Transactions processed")} value={String(k.processed)} sub={t("{n} today", { n: k.processedToday })} accent="#a99fff" />
              <Kpi i={2} label={t("Approval rate")} value={`${(k.approval * 100).toFixed(1)}`} unit="%" sub={t("{n} awaiting signature", { n: k.pending })} accent="#14cc9e" />
              <Kpi i={3} label={t("Credit outstanding")} value={fmt(k.outstanding, 0)} unit={t("DH")} sub={t("co-signed, on the ledger")} accent="#ffb020" />
              <Kpi i={4} label={t("Fraud blocked")} value={String(k.fraudBlocked)} sub={t("{v} DH saved", { v: fmt(k.fraudAmount, 0) })} accent="#f04438" alert={k.fraudBlocked > 0} />
              <Kpi i={5} label={t("Offline queued / synced")} value={`${k.queued}/${k.synced}`} sub={t("capped at 500 DH")} accent="#4fb3ff" />
              <Kpi i={6} label={t("Avg switch time")} value={String(k.avgMs)} unit="ms" sub={t("0100 → 0110 round-trip")} accent="#5ff0c8" />
            </section>

            <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
              <div className="min-w-0 space-y-4">
                <Panel title={t("Live transactions")} icon={<Activity className="size-4 text-[#a99fff]" />} className="overflow-hidden"
                  aside={<span className="flex items-center gap-1.5 text-[11px] text-[#6b6f86]"><span className="size-1.5 animate-pulse rounded-full bg-[#14cc9e]" />{t("Streaming")}</span>}>
                  <TxnTable rows={rows} fresh={fresh} onOpen={setOpenId} selected={openId} now={now} />
                </Panel>
                <div className="grid gap-4 lg:grid-cols-2">
                  <SwitchLog events={live.events} />
                  <NetworkPanel s={s} />
                </div>
              </div>
              <aside className="min-w-0 space-y-4">
                <FraudPanel s={s} now={now} onSimulate={simulate} onResolve={resolve} onOpen={setOpenId} />
                <CustomersPanel s={s} send={live.send} notify={notify} />
                <DemoControls queued={k.queued} onSync={sync} onReset={reset} />
              </aside>
            </div>
          </>
        )}
      </main>

      <TxnDrawer txn={open} onClose={() => setOpenId(null)} actions={{ resolve, sync }} />
      <ClickFxLayer />
      <MascotDock />
    </div>
  );
}

const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

function Kpi({ label, value, unit, sub, accent, alert, i }: { label: string; value: string; unit?: string; sub: string; accent: string; alert?: boolean; i: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease, delay: Math.min(i, 3) * 0.06 }}
      className={cn("relative overflow-hidden rounded-2xl border bg-[#14151e]/90 px-3.5 py-3", i === 6 && "col-span-2 sm:col-span-1", alert ? "border-[#f04438]/40" : "border-white/[0.07]")}>
      <span aria-hidden className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
      <p className="truncate text-[11.5px] font-medium text-[#9b9fb4]">{label}</p>
      <p dir="ltr" className="mt-1.5 flex items-baseline gap-1 rtl:justify-end">
        <motion.span key={value} initial={{ opacity: 0.6, y: 4 }} animate={{ opacity: 1, y: 0 }} style={{ color: accent }} className="font-mono text-[25px] font-semibold leading-none tracking-[-0.05em] tabular-nums">{value}</motion.span>
        {unit && <span className="text-[11px] font-semibold text-[#6b6f86]">{unit}</span>}
      </p>
      <p className="mt-1.5 truncate text-[11px] text-[#6b6f86]">{sub}</p>
    </motion.div>
  );
}

function Skeleton() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="h-12 w-72 animate-pulse rounded-xl bg-white/[0.04]" />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-7">{Array.from({ length: 7 }, (_, i) => <div key={i} className="h-[92px] animate-pulse rounded-2xl bg-white/[0.04]" />)}</div>
      <div className="h-[480px] animate-pulse rounded-2xl bg-white/[0.04]" />
    </div>
  );
}
