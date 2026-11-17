"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, CircleDashed, Cpu, Fingerprint, LockKeyhole, Minus, Play, ReceiptText, Route, Server, ShieldAlert, ShieldCheck, Sparkles, X, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ease, useDh } from "../kit";
import { Avatar, MethodTag, riskColor, StatusChip, TypeChip } from "./bits";
import { pipeline, type Step, type Txn } from "./derive";

const STEP_ICON: Record<Step["id"], typeof Cpu> = { init: Zap, sign: Fingerprint, switch: Server, risk: Cpu, settle: Route, receipt: ReceiptText };

export type DrawerActions = {
  resolve: (alertId: string, status: "confirmed" | "cleared") => Promise<void>;
  sync: () => Promise<void>;
};

export function TxnDrawer({ txn, onClose, actions }: { txn: Txn | null; onClose: () => void; actions: DrawerActions }) {
  const { t, dir } = useLang();
  const panel = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!txn) return;
    const prev = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [txn?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const off = dir === "rtl" ? "-100%" : "100%";
  return (
    <AnimatePresence>
      {txn && (
        <>
          <motion.div key="ov" className="fixed inset-0 z-50 bg-[#05060a]/60 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={onClose} aria-hidden />
          <motion.div key="panel" ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t("Transaction {id}", { id: txn.short })}
            initial={reduce ? { opacity: 0 } : { x: off }} animate={reduce ? { opacity: 1 } : { x: 0 }} exit={reduce ? { opacity: 0 } : { x: off }} transition={{ duration: 0.42, ease }}
            className="fixed inset-y-0 end-0 z-50 flex w-full max-w-[540px] flex-col border-s border-white/[0.08] bg-[#0f1018] text-[#f3f4fa] shadow-[0_0_80px_-20px_rgba(122,106,255,0.35)] outline-none">
            <DrawerBody txn={txn} onClose={onClose} actions={actions} />
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function DrawerBody({ txn: x, onClose, actions }: { txn: Txn; onClose: () => void; actions: DrawerActions }) {
  const { t } = useLang();
  const dh = useDh();
  const [replay, setReplay] = useState(0);
  const [busy, setBusy] = useState(false);
  const steps = pipeline(x);
  const run = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } finally { setBusy(false); } };
  const tv = (vars?: Record<string, string | number>) => vars && Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, typeof v === "string" ? t(v) : v]));
  const fmt = (at: number) => new Date(at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const ms = (at: number) => `+${Math.max(0, at - x.at).toLocaleString("en-US")} ms`;

  return (
    <>
      <header className="relative overflow-hidden border-b border-white/[0.06] px-5 pb-5 pt-4">
        <div aria-hidden className="pointer-events-none absolute -top-24 end-[-60px] size-64 rounded-full opacity-40 blur-3xl" style={{ background: x.status === "flagged" ? "#f04438" : "#7a6aff" }} />
        <div className="relative flex items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6b6f86]">{t("Transaction")}</span>
          <span dir="ltr" className="font-mono text-[12px] text-[#b4abff]">{x.short}</span>
          <button onClick={onClose} aria-label={t("Close")} className="ms-auto grid size-9 place-items-center rounded-full text-[#9b9fb4] hover:bg-white/5"><X className="size-4" /></button>
        </div>
        <div className="relative mt-2 flex flex-wrap items-end justify-between gap-3">
          <p dir="ltr" className="tnum font-mono text-[34px] font-semibold leading-none tracking-[-0.02em]">{dh(x.amount).replace(/[⁦⁩]/g, "")}</p>
          <StatusChip status={x.status} className="text-[12.5px]" />
        </div>
        <div className="relative mt-3 flex flex-wrap items-center gap-2">
          <TypeChip type={x.type} /><MethodTag method={x.method} offline={x.offline} />
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-5 py-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[12.5px]">
          <Meta k={t("Customer")}><span className="flex items-center gap-2">{x.customer && <Avatar name={x.customer.name} hue={x.customer.hue} size={20} />}<bdi className="truncate">{t(x.customerName)}</bdi></span></Meta>
          <Meta k={t("Shop")}>{t(x.shop)}</Meta>
          <Meta k={t("Created")}><span dir="ltr" className="font-mono">{fmt(x.at)}</span></Meta>
          <Meta k={t("Switch latency")}><span dir="ltr" className="font-mono">{x.latency ? `${x.latency} ms` : "—"}</span></Meta>
          <Meta k={t("Auth code")}><span dir="ltr" className="font-mono">{x.type === "credit" || x.method === "cash" || x.alert ? "—" : x.authCode}</span></Meta>
          <Meta k={t("RRN")}><span dir="ltr" className="font-mono">{x.rrn}</span></Meta>
        </dl>

        {/* pipeline */}
        <section className="mt-6" aria-label={t("Processing pipeline")}>
          <div className="flex items-center justify-between">
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#9b9fb4]">{t("Processing pipeline")}</h3>
            <button onClick={() => setReplay((n) => n + 1)} className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] px-2.5 py-1 text-[11.5px] font-medium text-[#c9cbd8] hover:bg-white/5">
              <Play className="size-3 rtl:rotate-180" />{t("Replay")}
            </button>
          </div>
          <ol key={replay} className="relative mt-4">
            {steps.map((s, i) => {
              const Icon = STEP_ICON[s.id];
              const c = s.state === "done" ? "#14cc9e" : s.state === "failed" ? "#f04438" : s.state === "active" ? "#ffb020" : "#3a3d52";
              const last = i === steps.length - 1;
              return (
                <motion.li key={s.id} className="relative flex gap-3.5 pb-5 last:pb-0"
                  initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35, ease, delay: 0.08 + i * 0.16 }}>
                  {!last && (
                    <span aria-hidden className="absolute start-[15px] top-8 h-[calc(100%-28px)] w-px bg-white/[0.07]">
                      <motion.span className="absolute inset-x-0 top-0 origin-top" style={{ background: s.state === "done" ? "#14cc9e" : s.state === "failed" ? "#f04438" : "transparent", height: "100%" }}
                        initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.3, ease, delay: 0.2 + i * 0.16 }} />
                    </span>
                  )}
                  <motion.span className="relative z-[1] grid size-8 shrink-0 place-items-center rounded-full border" style={{ borderColor: `${c}66`, background: `${c}1a`, color: c }}
                    initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 22, delay: 0.08 + i * 0.16 }}>
                    {s.state === "done" ? <Check className="size-4" strokeWidth={2.5} /> : s.state === "failed" ? <X className="size-4" strokeWidth={2.5} /> : s.state === "skipped" ? <Minus className="size-4" /> : s.state === "waiting" ? <CircleDashed className="size-4" /> : <Icon className="size-4" />}
                    {s.state === "active" && <span className="absolute inset-0 animate-ping rounded-full border motion-reduce:hidden" style={{ borderColor: c }} />}
                  </motion.span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="flex items-center gap-1.5 text-[13.5px] font-semibold"><Icon className="size-3.5 text-[#6b6f86]" aria-hidden />{t(s.title)}</p>
                      {s.at !== undefined && <span dir="ltr" className="tnum shrink-0 font-mono text-[11px] text-[#6b6f86]" title={fmt(s.at)}>{i === 0 ? fmt(s.at).split(" ").pop() : ms(s.at)}</span>}
                    </div>
                    <p className={cn("mt-0.5 text-[12.5px] leading-relaxed", s.state === "failed" ? "text-[#ff9b93]" : s.state === "skipped" ? "text-[#6b6f86]" : "text-[#9b9fb4]")}>{t(s.detail, tv(s.vars))}</p>
                    {s.id === "risk" && <RiskDetail x={x} />}
                  </div>
                </motion.li>
              );
            })}
          </ol>
        </section>

        {/* receipt */}
        {(x.lines?.length || x.items) && (
          <section className="mt-6 rounded-xl border border-dashed border-white/[0.1] bg-white/[0.02] p-4" aria-label={t("Receipt")}>
            <h3 className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#9b9fb4]"><ReceiptText className="size-3.5" />{t("Itemised receipt")}</h3>
            {x.lines?.length ? (
              <table className="mt-3 w-full text-[12.5px]">
                <tbody>
                  {x.lines.map((l, i) => (
                    <tr key={i} className="border-b border-white/[0.04] last:border-0">
                      <td className="py-1.5 text-[#c9cbd8]">{t(l.name)}</td>
                      <td dir="ltr" className="tnum py-1.5 text-end font-mono text-[#6b6f86]">{l.qty} × {l.price.toFixed(2)}</td>
                      <td dir="ltr" className="tnum w-24 py-1.5 text-end font-mono">{(l.qty * l.price).toFixed(2)}</td>
                    </tr>
                  ))}
                  <tr><td className="pt-2 font-semibold">{t("Total")}</td><td /><td dir="ltr" className="tnum pt-2 text-end font-mono font-semibold">{dh(x.amount).replace(/[⁦⁩]/g, "")}</td></tr>
                </tbody>
              </table>
            ) : <p className="mt-2 text-[13px] text-[#c9cbd8]">{t(x.items ?? "")}</p>}
          </section>
        )}
      </div>

      {/* actions */}
      <footer className="border-t border-white/[0.06] bg-[#0b0c13] px-5 py-4">
        {x.alert && x.alert.status === "blocked" ? (
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} onClick={() => run(() => actions.resolve(x.alert!.id, "confirmed"))} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#f04438] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#ff5a4e] disabled:opacity-50">
              <ShieldAlert className="size-4" />{t("Confirm fraud · reject")}
            </button>
            <button disabled={busy} onClick={() => run(() => actions.resolve(x.alert!.id, "cleared"))} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-[13.5px] font-semibold hover:bg-white/[0.08] disabled:opacity-50">
              <ShieldCheck className="size-4 text-[#14cc9e]" />{t("False alarm · approve")}
            </button>
          </div>
        ) : x.status === "queued" ? (
          <button disabled={busy} onClick={() => run(actions.sync)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#7a6aff] px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#8b7dff] disabled:opacity-50">
            <Sparkles className="size-4" />{t("Settle the offline queue now")}
          </button>
        ) : x.status === "pending" ? (
          <p className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-[#9b9fb4]"><LockKeyhole className="mt-0.5 size-4 shrink-0 text-[#ffb020]" />{t("Only the customer can co-sign this line, from their own phone. Admins can watch, never sign for them.")}</p>
        ) : (
          <p className="flex items-center gap-2.5 text-[12.5px] text-[#9b9fb4]"><ShieldCheck className="size-4 shrink-0 text-[#14cc9e]" />{x.status === "rejected" ? t("Closed. Nothing left to do.") : t("Processed end to end. No action needed.")}</p>
        )}
      </footer>
    </>
  );
}

function Meta({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-[#6b6f86]">{k}</dt>
      <dd className="mt-0.5 truncate text-[#e4e5ee]">{children}</dd>
    </div>
  );
}

function RiskDetail({ x }: { x: Txn }) {
  const { t } = useLang();
  const max = Math.max(0.05, ...x.reasons.map((r) => Math.abs(r.weight)));
  return (
    <div className="mt-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
      <div className="flex items-center gap-3">
        <span dir="ltr" className="tnum font-mono text-[22px] font-semibold leading-none" style={{ color: riskColor(x.risk) }}>{x.risk.toFixed(2)}</span>
        <div className="flex-1">
          <div className="relative h-2 overflow-hidden rounded-full bg-gradient-to-r from-[#14cc9e]/25 via-[#ffb020]/25 to-[#f04438]/30 rtl:bg-gradient-to-l">
            <motion.span className="absolute inset-y-0 start-0 rounded-full" style={{ background: riskColor(x.risk) }} initial={{ width: 0 }} animate={{ width: `${Math.max(3, x.risk * 100)}%` }} transition={{ duration: 0.8, ease, delay: 0.6 }} />
          </div>
          <p className="mt-1 text-[11px] text-[#6b6f86]">{x.risk >= 0.8 ? t("Blocked above 0.80") : x.risk >= 0.35 ? t("Step-up check between 0.35 and 0.80") : t("Auto-approved under 0.35")}</p>
        </div>
      </div>
      <ul className="mt-3 space-y-2">
        {x.reasons.map((r) => (
          <li key={r.label}>
            <div className="flex justify-between gap-3 text-[11.5px]"><span className="text-[#c9cbd8]">{t(r.label)}</span><span dir="ltr" className="tnum font-mono text-[#6b6f86]">{r.weight >= 0 ? "+" : "−"}{Math.abs(r.weight).toFixed(2)}</span></div>
            <div className="mt-1 h-1 rounded-full bg-white/[0.05]">
              <motion.div className="h-full rounded-full" style={{ background: r.weight < 0 ? "#14cc9e" : riskColor(Math.min(0.99, r.weight * 3.2)) }} initial={{ width: 0 }} animate={{ width: `${(Math.abs(r.weight) / max) * 100}%` }} transition={{ duration: 0.6, ease, delay: 0.7 }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
