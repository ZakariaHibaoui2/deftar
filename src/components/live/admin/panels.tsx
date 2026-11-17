"use client";

import { parseAmount } from "@/lib/digits";
import { AnimatePresence, motion } from "motion/react";
import { Check, Globe2, Pencil, RotateCcw, ShieldAlert, ShieldCheck, Siren, Terminal, Users, X } from "lucide-react";
import { useState } from "react";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { balanceOf, type Action, type LiveState } from "@/lib/live/model";
import type { LiveEvent } from "@/lib/live/events";
import { ease, relTimeT, useDh } from "../kit";
import { Avatar, Panel } from "./bits";
import { customerScore } from "./derive";

type Send = (a: Action) => Promise<{ ok: boolean; error?: string }>;

/* ------------------------------ Fraud & risk ------------------------------ */

export function FraudPanel({ s, onSimulate, onResolve, onOpen, now }: {
  s: LiveState;
  now: number;
  onSimulate: (customerId: string, amount: number) => Promise<void>;
  onResolve: (alertId: string, status: "confirmed" | "cleared") => Promise<void>;
  onOpen: (id: string) => void;
}) {
  const { t, lang } = useLang();
  const dh = useDh();
  const [target, setTarget] = useState(s.customers[0]?.id ?? "");
  const [amount, setAmount] = useState(2400);
  const [busy, setBusy] = useState(false);
  const open = s.alerts.filter((a) => a.status === "blocked");
  const closed = s.alerts.filter((a) => a.status !== "blocked").slice(0, 3);
  const go = async () => { setBusy(true); try { await onSimulate(target, amount); } finally { setBusy(false); } };
  return (
    <Panel id="risk" title={t("Fraud & risk")} icon={<ShieldAlert className="size-4 text-[#f04438]" />}
      aside={<span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", open.length ? "bg-[#f04438] text-white" : "bg-[#14cc9e]/12 text-[#5ff0c8]")}>{open.length ? t("{n} open", { n: open.length }) : t("All clear")}</span>}>
      <div className="space-y-2 p-3">
        <AnimatePresence initial={false}>
          {open.map((a) => {
            const c = s.customers.find((x) => x.id === a.customerId);
            return (
              <motion.article key={a.id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, height: 0, marginTop: 0 }} transition={{ duration: 0.35, ease }}
                className="overflow-hidden rounded-xl border border-[#f04438]/35 bg-[#f04438]/[0.07] p-3">
                <button onClick={() => onOpen(a.id)} className="block w-full text-start">
                  <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#ffb4ae]"><Siren className="size-3.5" />{t("Account-takeover attempt")}</p>
                  <p className="mt-1 text-[12px] text-[#c9cbd8]"><bdi>{t(c?.name ?? "Customer")}</bdi> · <span dir="ltr" className="font-mono">{dh(a.amount).replace(/[⁦⁩]/g, "")}</span> · {t(a.city)}</p>
                  <p className="mt-0.5 text-[11px] text-[#9b9fb4]">{t("Risk {score} · money moved: 0 DH · {when}", { score: a.score.toFixed(2), when: relTimeT(t, a.at, now, lang) })}</p>
                </button>
                <div className="mt-2.5 flex gap-1.5">
                  <button onClick={() => onResolve(a.id, "confirmed")} className="flex-1 rounded-lg bg-[#f04438] px-2 py-1.5 text-[12px] font-semibold text-white hover:bg-[#ff5a4e]">{t("Confirm fraud")}</button>
                  <button onClick={() => onResolve(a.id, "cleared")} className="flex-1 rounded-lg border border-white/10 px-2 py-1.5 text-[12px] font-semibold text-[#e4e5ee] hover:bg-white/5">{t("Clear")}</button>
                </div>
              </motion.article>
            );
          })}
        </AnimatePresence>
        {open.length === 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <ShieldCheck className="size-5 shrink-0 text-[#14cc9e]" />
            <p className="text-[12px] text-[#9b9fb4]">{t("Every payment and ledger line is scored in real time. No open cases.")}</p>
          </div>
        )}
        {closed.map((a) => (
          <button key={a.id} onClick={() => onOpen(a.id)} className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-start text-[11.5px] text-[#9b9fb4] hover:bg-white/[0.03]">
            <span className="truncate">{t(s.customers.find((x) => x.id === a.customerId)?.name ?? "Customer")}</span>
            <span className={cn("shrink-0 font-semibold", a.status === "confirmed" ? "text-[#ff9b93]" : "text-[#5ff0c8]")}>{a.status === "confirmed" ? t("Confirmed fraud") : t("Cleared")}</span>
          </button>
        ))}
      </div>
      <div className="border-t border-white/[0.06] p-3">
        <p className="text-[12px] font-semibold text-[#e4e5ee]">{t("Simulate a SIM-swap attack")}</p>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6b6f86]">{t("A wallet transfer from a new device in another city. Watch the AI block it and the customer's phone get the alert.")}</p>
        <div className="mt-2.5 grid grid-cols-[1fr_auto] gap-2">
          <select value={target} onChange={(e) => setTarget(e.target.value)} aria-label={t("Target customer")} className="h-9 min-w-0 rounded-lg border border-white/[0.08] bg-[#0f1018] px-2 text-[12.5px] text-[#f3f4fa]">
            {s.customers.map((c) => <option key={c.id} value={c.id}>{t(c.name)}</option>)}
          </select>
          <select value={amount} onChange={(e) => setAmount(Number(e.target.value))} aria-label={t("Amount")} dir="ltr" className="h-9 rounded-lg border border-white/[0.08] bg-[#0f1018] px-2 font-mono text-[12.5px] text-[#f3f4fa]">
            {[900, 2400, 6800].map((n) => <option key={n} value={n}>{n.toLocaleString("en-US")} {t("DH")}</option>)}
          </select>
        </div>
        <button disabled={busy || !target} onClick={go} className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-b from-[#ff5a4e] to-[#d92d20] px-3 py-2.5 text-[13px] font-semibold text-white shadow-[0_8px_24px_-10px_#f04438] transition-transform active:scale-[0.98] disabled:opacity-50">
          <Siren className="size-4" />{busy ? t("Launching…") : t("Simulate fraud attempt")}
        </button>
      </div>
    </Panel>
  );
}

/* ------------------------------ Customers ------------------------------ */

export function CustomersPanel({ s, send, notify }: { s: LiveState; send: Send; notify: (ok: boolean, msg: string) => void }) {
  const { t } = useLang();
  const dh = useDh();
  const [edit, setEdit] = useState<string | null>(null);
  const [val, setVal] = useState("");
  const save = async (id: string) => {
    const n = parseAmount(val);
    if (!Number.isFinite(n) || n <= 0) { notify(false, "Set a credit limit"); return; }
    const r = await send({ type: "setLimit", customerId: id, limit: n });
    notify(r.ok, r.ok ? "Credit limit updated" : r.error ?? "Error");
    if (r.ok) setEdit(null);
  };
  const rows = [...s.customers].map((c) => ({ c, bal: balanceOf(s, c.id), score: customerScore(s, c) })).sort((a, b) => b.bal - a.bal);
  return (
    <Panel id="customers" title={t("Customers")} icon={<Users className="size-4 text-[#7a6aff]" />} aside={<span className="text-[11px] text-[#6b6f86]">{t("{n} on the ledger", { n: s.customers.length })}</span>}>
      <ul className="divide-y divide-white/[0.04]">
        {rows.map(({ c, bal, score }) => {
          const use = c.limit ? Math.min(1, bal / c.limit) : 0;
          const blocked = s.alerts.some((a) => a.customerId === c.id && a.status === "blocked");
          return (
            <li key={c.id} className="px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <Avatar name={c.name} hue={c.hue} size={28} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[13px] text-[#f3f4fa]"><bdi>{t(c.name)}</bdi>{blocked && <ShieldAlert className="size-3.5 shrink-0 text-[#f04438]" aria-label={t("Wallet locked")} />}</p>
                  <p className="text-[11px] text-[#6b6f86]">{t("Score")} <span dir="ltr" className={cn("font-mono font-semibold", score >= 700 ? "text-[#5ff0c8]" : score >= 600 ? "text-[#ffcf73]" : "text-[#ff9b93]")}>{score}</span> · {t("since {y}", { y: c.since })}</p>
                </div>
                <div className="text-end">
                  <p dir="ltr" className="tnum font-mono text-[12.5px] font-semibold text-[#f3f4fa]">{dh(bal, 0).replace(/[⁦⁩]/g, "")}</p>
                  {edit === c.id ? null : (
                    <button onClick={() => { setEdit(c.id); setVal(String(c.limit)); }} className="inline-flex items-center gap-1 text-[11px] text-[#9b9fb4] hover:text-[#b4abff]" aria-label={t("Edit limit for {name}", { name: t(c.name) })}>
                      {t("of")} <span dir="ltr" className="font-mono">{c.limit.toLocaleString("en-US")}</span><Pencil className="size-3" />
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                <motion.div className="h-full rounded-full" style={{ background: use > 0.85 ? "#f04438" : use > 0.6 ? "#ffb020" : "#7a6aff" }} animate={{ width: `${use * 100}%` }} transition={{ duration: 0.6, ease }} />
              </div>
              <AnimatePresence>
                {edit === c.id && (
                  <motion.form initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease }}
                    onSubmit={(e) => { e.preventDefault(); save(c.id); }} className="overflow-hidden">
                    <div className="mt-2 flex items-center gap-1.5">
                      <label className="sr-only" htmlFor={`lim-${c.id}`}>{t("Credit limit (DH)")}</label>
                      <input id={`lim-${c.id}`} autoFocus inputMode="decimal" dir="ltr" value={val} onChange={(e) => setVal(e.target.value)}
                        className="h-8 min-w-0 flex-1 rounded-lg border border-[#7a6aff]/50 bg-[#0f1018] px-2.5 font-mono text-[12.5px] text-[#f3f4fa] focus:outline-none focus:ring-2 focus:ring-[#7a6aff]/30" />
                      {[300, 800, 1500].map((n) => <button type="button" key={n} onClick={() => setVal(String(n))} className="h-8 rounded-lg border border-white/[0.08] px-2 font-mono text-[11px] text-[#9b9fb4] hover:bg-white/5" dir="ltr">{n}</button>)}
                      <button type="submit" aria-label={t("Save")} className="grid size-8 place-items-center rounded-lg bg-[#7a6aff] text-white hover:bg-[#8b7dff]"><Check className="size-4" /></button>
                      <button type="button" onClick={() => setEdit(null)} aria-label={t("Cancel")} className="grid size-8 place-items-center rounded-lg border border-white/[0.08] text-[#9b9fb4] hover:bg-white/5"><X className="size-4" /></button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/* ------------------------------ Network & impact ------------------------------ */

export function NetworkPanel({ s }: { s: LiveState }) {
  const { t } = useLang();
  const dh = useDh();
  const signedCredit = s.entries.filter((e) => e.kind === "credit" && e.status === "signed").reduce((a, e) => a + e.amount, 0);
  const pays = s.entries.filter((e) => e.kind === "payment" && e.status !== "rejected");
  const digital = pays.length ? pays.filter((e) => e.source !== "cash").length / pays.length : 0;
  const itemised = s.entries.filter((e) => e.lines?.length).length;
  const live: [string, string][] = [
    ["Shops live on this switch", "1"],
    ["Customers with a credit file", String(s.customers.length)],
    ["Credit digitised (co-signed)", dh(signedCredit, 0)],
    ["Repayments that went digital", `${Math.round(digital * 100)}%`],
    ["Itemised receipts issued", String(itemised)],
  ];
  const demo: [string, string][] = [
    ["Hanouts on Dafter (year 1)", "18.4k"],
    ["First-ever credit files", "61k"],
    ["Women-led shops financed", "34%"],
    ["Customers with no bank account", "68%"],
    ["Fraud loss", "0.031%"],
  ];
  return (
    <Panel id="network" title={t("Network & impact")} icon={<Globe2 className="size-4 text-[#14cc9e]" />}>
      <div className="p-4">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5ff0c8]"><span className="size-1.5 rounded-full bg-[#14cc9e]" />{t("Live from the ledger")}</p>
        <dl className="mt-2 space-y-1.5">
          {live.map(([k, v]) => <div key={k} className="flex justify-between gap-3 text-[12.5px]"><dt className="text-[#9b9fb4]">{t(k)}</dt><dd dir="ltr" className="tnum font-mono font-semibold text-[#f3f4fa]">{v.replace(/[⁦⁩]/g, "")}</dd></div>)}
        </dl>
        <p className="mt-4 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#ffcf73]"><span className="size-1.5 rounded-full bg-[#ffb020]" />{t("Demo figures · pilot projection")}</p>
        <dl className="mt-2 space-y-1.5">
          {demo.map(([k, v]) => <div key={k} className="flex justify-between gap-3 text-[12.5px]"><dt className="text-[#9b9fb4]">{t(k)}</dt><dd dir="ltr" className="tnum font-mono text-[#c9cbd8]">{v}</dd></div>)}
        </dl>
        <div className="mt-3 flex flex-wrap gap-1.5 text-[10.5px]">{["SDG 1", "SDG 5", "SDG 8", "SDG 10"].map((x) => <span key={x} className="rounded-full border border-white/[0.08] px-2 py-0.5 text-[#9b9fb4]">{x}</span>)}</div>
      </div>
    </Panel>
  );
}

/* ------------------------------ Switch log ------------------------------ */

export function SwitchLog({ events }: { events: LiveEvent[] }) {
  const { t } = useLang();
  const ev = [...events].reverse().slice(0, 14);
  return (
    <Panel title={t("Switch log")} icon={<Terminal className="size-4 text-[#9b9fb4]" />} aside={<span className="text-[11px] text-[#6b6f86]">{t("every action, every device")}</span>}>
      <ol className="max-h-64 overflow-y-auto px-4 py-2 font-mono text-[11.5px]" aria-live="polite">
        {ev.length === 0 && <li className="py-3 text-[#6b6f86]">{t("Waiting for traffic…")}</li>}
        <AnimatePresence initial={false}>
          {ev.map((e) => (
            <motion.li key={e.seq} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} transition={{ duration: 0.3, ease }} className="overflow-hidden">
              <div className="flex gap-2.5 py-1">
                <span dir="ltr" className="shrink-0 text-[#4a4e66]">{new Date(e.at).toLocaleTimeString("en-GB")}</span>
                <span className={cn("shrink-0", !e.ok || e.type === "simulateFraud" ? "text-[#f04438]" : e.type === "pay" ? "text-[#14cc9e]" : e.type === "sign" ? "text-[#a99fff]" : "text-[#ffb020]")}>{e.ok ? "OK " : "ERR"}</span>
                <span className="min-w-0 font-sans text-[12px] text-[#c9cbd8]">{t(e.summary)}</span>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </Panel>
  );
}

/* ------------------------------ Demo controls ------------------------------ */

export function DemoControls({ queued, onSync, onReset }: { queued: number; onSync: () => Promise<void>; onReset: () => Promise<void> }) {
  const { t } = useLang();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Panel title={t("Demo controls")} icon={<RotateCcw className="size-4 text-[#9b9fb4]" />}>
      <div className="space-y-2 p-3">
        <button disabled={!queued || busy} onClick={async () => { setBusy(true); try { await onSync(); } finally { setBusy(false); } }}
          className="flex w-full items-center justify-between rounded-lg border border-white/[0.08] px-3 py-2 text-[12.5px] font-medium text-[#e4e5ee] hover:bg-white/5 disabled:opacity-40">
          {t("Settle offline queue")}<span dir="ltr" className="font-mono text-[#8fd0ff]">{queued}</span>
        </button>
        <AnimatePresence mode="wait" initial={false}>
          {!confirm ? (
            <motion.button key="a" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirm(true)}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#f04438]/30 px-3 py-2 text-[12.5px] font-semibold text-[#ff9b93] hover:bg-[#f04438]/10">
              <RotateCcw className="size-3.5" />{t("Reset demo")}
            </motion.button>
          ) : (
            <motion.div key="b" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-lg border border-[#f04438]/40 bg-[#f04438]/[0.07] p-3" role="alertdialog" aria-label={t("Reset demo")}>
              <p className="text-[12.5px] font-semibold text-[#ffb4ae]">{t("Wipe every transaction and alert?")}</p>
              <p className="mt-0.5 text-[11.5px] text-[#9b9fb4]">{t("All phones go back to the seeded notebook. This can't be undone.")}</p>
              <div className="mt-2.5 flex gap-1.5">
                <button disabled={busy} onClick={async () => { setBusy(true); try { await onReset(); setConfirm(false); } finally { setBusy(false); } }} className="flex-1 rounded-lg bg-[#f04438] px-2 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50">{busy ? t("Resetting…") : t("Yes, reset")}</button>
                <button autoFocus onClick={() => setConfirm(false)} className="flex-1 rounded-lg border border-white/10 px-2 py-1.5 text-[12px] font-semibold text-[#e4e5ee]">{t("Cancel")}</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Panel>
  );
}
