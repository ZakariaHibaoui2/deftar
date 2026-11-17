"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Inbox, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useLang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ease, relTimeT, useDh } from "../kit";
import { Avatar, MethodTag, RiskBar, STATUS_META, StatusChip, TYPE_META, TypeChip } from "./bits";
import { startOfDay, type Txn, type TxnStatus, type TxnType } from "./derive";

type SortKey = "at" | "short" | "customerName" | "shop" | "type" | "method" | "amount" | "status" | "risk";
const PAGE = 12;

const COLS: { key: SortKey; label: string; cls?: string; end?: boolean }[] = [
  { key: "at", label: "Time", cls: "w-[100px]" },
  { key: "short", label: "Txn ID", cls: "w-[110px]" },
  { key: "customerName", label: "Customer" },
  { key: "shop", label: "Shop", cls: "hidden 2xl:table-cell" },
  { key: "type", label: "Type", cls: "w-[96px]" },
  { key: "method", label: "Method", cls: "w-[150px]" },
  { key: "amount", label: "Amount", end: true, cls: "w-[130px]" },
  { key: "status", label: "Status", cls: "w-[170px]" },
  { key: "risk", label: "Risk", cls: "w-[104px]" },
];

const STATUS_ORDER: TxnStatus[] = ["flagged", "pending", "queued", "signed", "approved", "settled", "rejected"];

export function TxnTable({ rows, fresh, onOpen, selected, now }: { rows: Txn[]; fresh: Set<string>; onOpen: (id: string) => void; selected?: string | null; now: number }) {
  const { t, lang } = useLang();
  const dh = useDh();
  const [q, setQ] = useState("");
  const [typeF, setTypeF] = useState<TxnType | "all">("all");
  const [statusF, setStatusF] = useState<TxnStatus | "all">("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "at", dir: -1 });
  const [page, setPage] = useState(0);
  const sod = startOfDay(now);

  const counts = useMemo(() => {
    const ty: Record<string, number> = {}, st: Record<string, number> = {};
    for (const r of rows) { ty[r.type] = (ty[r.type] ?? 0) + 1; st[r.status] = (st[r.status] ?? 0) + 1; }
    return { ty, st };
  }, [rows]);

  const view = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = rows.filter((r) =>
      (typeF === "all" || r.type === typeF) && (statusF === "all" || r.status === statusF) &&
      (!needle || [r.short, r.id, r.customerName, r.shop, r.items ?? "", String(r.amount), r.authCode, r.rrn].some((v) => v.toLowerCase().includes(needle))));
    const val = (r: Txn): string | number => (sort.key === "status" ? STATUS_ORDER.indexOf(r.status) : r[sort.key]);
    return out.sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : b.at - a.at) * sort.dir; });
  }, [rows, q, typeF, statusF, sort]);

  const pages = Math.max(1, Math.ceil(view.length / PAGE));
  const p = Math.min(page, pages - 1);
  const slice = view.slice(p * PAGE, p * PAGE + PAGE);
  const toggle = (key: SortKey) => { setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === "at" || key === "amount" || key === "risk" ? -1 : 1 })); setPage(0); };
  const timeOf = (at: number) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const filtered = typeF !== "all" || statusF !== "all" || q.trim() !== "";

  return (
    <div>
      {/* toolbar */}
      <div className="flex flex-col gap-3 border-b border-white/[0.06] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative flex min-w-0 flex-1 basis-56 items-center">
            <Search className="pointer-events-none absolute start-3 size-4 text-[#6b6f86]" aria-hidden />
            <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder={t("Search ID, customer, amount, auth code…")} aria-label={t("Search transactions")}
              className="h-9 w-full rounded-xl border border-white/[0.08] bg-[#0f1018] ps-9 pe-8 text-[13px] text-[#f3f4fa] placeholder:text-[#6b6f86] focus:border-[#7a6aff]/60 focus:outline-none focus:ring-2 focus:ring-[#7a6aff]/25" />
            {q && <button onClick={() => setQ("")} aria-label={t("Clear search")} className="absolute end-2 grid size-6 place-items-center rounded-md text-[#9b9fb4] hover:bg-white/5"><X className="size-3.5" /></button>}
          </label>
          <span className="text-[12px] text-[#6b6f86]" aria-live="polite">{t("{n} of {total} transactions", { n: view.length, total: rows.length })}</span>
        </div>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
          <Chip on={typeF === "all"} onClick={() => { setTypeF("all"); setPage(0); }}>{t("All types")}</Chip>
          {(Object.keys(TYPE_META) as TxnType[]).map((k) => (
            <Chip key={k} on={typeF === k} dot={TYPE_META[k].dot} n={counts.ty[k] ?? 0} onClick={() => { setTypeF(typeF === k ? "all" : k); setPage(0); }}>{t(TYPE_META[k].label)}</Chip>
          ))}
          <span className="mx-1 w-px shrink-0 bg-white/[0.08]" aria-hidden />
          <Chip on={statusF === "all"} onClick={() => { setStatusF("all"); setPage(0); }}>{t("All statuses")}</Chip>
          {STATUS_ORDER.filter((k) => counts.st[k]).map((k) => (
            <Chip key={k} on={statusF === k} dot={STATUS_META[k].dot} n={counts.st[k] ?? 0} onClick={() => { setStatusF(statusF === k ? "all" : k); setPage(0); }}>{t(STATUS_META[k].label)}</Chip>
          ))}
        </div>
      </div>

      {/* desktop table */}
      <div className="hidden md:block">
        <table className="w-full table-fixed border-collapse text-[13px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-[0.06em] text-[#6b6f86]">
              {COLS.map((c) => {
                const on = sort.key === c.key;
                return (
                  <th key={c.key} scope="col" aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={cn("h-9 border-b border-white/[0.06] px-3 font-medium first:ps-4 last:pe-4", c.end ? "text-end" : "text-start", c.cls)}>
                    <button onClick={() => toggle(c.key)} className={cn("inline-flex items-center gap-1 rounded hover:text-[#c9cbd8]", on && "text-[#c9cbd8]")}>
                      {t(c.label)}
                      {on ? (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ArrowDown className="size-3 opacity-0" />}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {slice.map((r) => {
                const isNew = fresh.has(r.id);
                return (
                  <motion.tr key={r.id}
                    initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease }}
                    onClick={() => onOpen(r.id)}
                    className={cn("group relative cursor-pointer border-b border-white/[0.04] transition-colors hover:bg-white/[0.035]", selected === r.id && "bg-[#7a6aff]/[0.08]", r.status === "flagged" && "bg-[#f04438]/[0.06]")}>
                    <td className="relative px-3 py-2.5 ps-4 align-middle">
                      {isNew && <Flash color={r.status === "flagged" ? "#f04438" : TYPE_META[r.type].dot} />}
                      <span dir="ltr" className="tnum block font-mono text-[12px] text-[#c9cbd8]">{timeOf(r.at)}</span>
                      <span className="block text-[11px] text-[#6b6f86]">{r.at >= sod ? t("Today") : relTimeT(t, r.at, now, lang)}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <button onClick={(e) => { e.stopPropagation(); onOpen(r.id); }} className="rounded font-mono text-[12px] text-[#b4abff] underline-offset-2 hover:underline focus-visible:outline-2" aria-label={t("Open {id}", { id: r.short })} dir="ltr">{r.short}</button>
                      {isNew && <span className="ms-1.5 rounded bg-[#7a6aff] px-1 py-px text-[9.5px] font-bold uppercase text-white">{t("New")}</span>}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="flex min-w-0 items-center gap-2">
                        {r.customer && <Avatar name={r.customer.name} hue={r.customer.hue} size={24} />}
                        <bdi className="truncate text-[#f3f4fa]">{t(r.customerName)}</bdi>
                      </span>
                    </td>
                    <td className="hidden truncate px-3 py-2.5 text-[#9b9fb4] 2xl:table-cell">{t(r.shop)}</td>
                    <td className="px-3 py-2.5"><TypeChip type={r.type} /></td>
                    <td className="px-3 py-2.5"><MethodTag method={r.method} offline={r.offline} /></td>
                    <td className="px-3 py-2.5 text-end"><span dir="ltr" className={cn("tnum whitespace-nowrap font-mono text-[13px] font-semibold", r.type === "credit" ? "text-[#f3f4fa]" : r.status === "flagged" || r.status === "rejected" ? "text-[#6b6f86] line-through decoration-[#f04438]/60" : "text-[#5ff0c8]")}>{r.type === "credit" ? "" : r.type === "transfer" ? "−" : "+"}{dh(r.amount).replace(/[⁦⁩]/g, "")}</span></td>
                    <td className="px-3 py-2.5"><StatusChip status={r.status} /></td>
                    <td className="px-3 py-2.5 pe-4"><RiskBar risk={r.risk} /></td>
                  </motion.tr>
                );
              })}
            </AnimatePresence>
          </tbody>
        </table>
      </div>

      {/* phone cards */}
      <ul className="divide-y divide-white/[0.05] md:hidden">
        <AnimatePresence initial={false}>
          {slice.map((r) => (
            <motion.li key={r.id} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease }} className="relative">
              {fresh.has(r.id) && <Flash color={r.status === "flagged" ? "#f04438" : TYPE_META[r.type].dot} />}
              <button onClick={() => onOpen(r.id)} className={cn("flex w-full items-start gap-3 px-4 py-3 text-start active:bg-white/[0.04]", r.status === "flagged" && "bg-[#f04438]/[0.06]")}>
                {r.customer && <Avatar name={r.customer.name} hue={r.customer.hue} size={34} />}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <bdi className="truncate text-[14px] font-medium text-[#f3f4fa]">{t(r.customerName)}</bdi>
                    <span dir="ltr" className={cn("tnum shrink-0 font-mono text-[14px] font-semibold", r.type === "credit" ? "text-[#f3f4fa]" : r.status === "flagged" || r.status === "rejected" ? "text-[#6b6f86] line-through" : "text-[#5ff0c8]")}>{dh(r.amount).replace(/[⁦⁩]/g, "")}</span>
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <TypeChip type={r.type} /><MethodTag method={r.method} offline={r.offline} />
                  </span>
                  <span className="mt-1.5 flex items-center justify-between gap-2">
                    <StatusChip status={r.status} />
                    <span className="flex items-center gap-2 text-[11px] text-[#6b6f86]"><span dir="ltr" className="font-mono">{r.short}</span>· {relTimeT(t, r.at, now, lang)}</span>
                  </span>
                </span>
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      {slice.length === 0 && (
        <div className="grid place-items-center px-4 py-14 text-center">
          <Inbox className="size-7 text-[#3a3d52]" aria-hidden />
          <p className="mt-3 text-[14px] font-medium text-[#c9cbd8]">{filtered ? t("No transactions match these filters") : t("No transactions yet")}</p>
          <p className="mt-1 max-w-sm text-[12.5px] text-[#6b6f86]">{filtered ? t("Clear the search or pick another chip.") : t("Pay or record a line from a phone and it lands here in real time.")}</p>
          {filtered && <button onClick={() => { setQ(""); setTypeF("all"); setStatusF("all"); }} className="mt-4 rounded-lg border border-white/10 px-3 py-1.5 text-[12.5px] font-medium text-[#c9cbd8] hover:bg-white/5">{t("Reset filters")}</button>}
        </div>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-2.5 text-[12px] text-[#9b9fb4]" aria-label={t("Pages")}>
          <span>{t("Page {p} of {n}", { p: p + 1, n: pages })}</span>
          <span className="flex gap-1">
            <button disabled={p === 0} onClick={() => setPage(p - 1)} aria-label={t("Previous page")} className="grid size-8 place-items-center rounded-lg border border-white/[0.08] hover:bg-white/5 disabled:opacity-30"><ChevronLeft className="size-4 rtl:rotate-180" /></button>
            <button disabled={p >= pages - 1} onClick={() => setPage(p + 1)} aria-label={t("Next page")} className="grid size-8 place-items-center rounded-lg border border-white/[0.08] hover:bg-white/5 disabled:opacity-30"><ChevronRight className="size-4 rtl:rotate-180" /></button>
          </span>
        </nav>
      )}
    </div>
  );
}

function Flash({ color }: { color: string }) {
  return (
    <motion.span aria-hidden className="pointer-events-none absolute inset-y-0 start-0 w-[100vw] max-w-none"
      style={{ background: `${color}2a`, boxShadow: `inset 3px 0 0 ${color}` }}
      initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 2.6, ease: "easeOut", delay: 0.4 }} />
  );
}

function Chip({ on, onClick, children, dot, n }: { on: boolean; onClick: () => void; children: React.ReactNode; dot?: string; n?: number }) {
  return (
    <button onClick={onClick} aria-pressed={on}
      className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors",
        on ? "border-[#7a6aff]/60 bg-[#7a6aff]/15 text-[#f3f4fa]" : "border-white/[0.08] text-[#9b9fb4] hover:border-white/15 hover:text-[#c9cbd8]")}>
      {dot && <span className="size-1.5 rounded-full" style={{ background: dot }} aria-hidden />}
      {children}
      {n !== undefined && <span className="tnum font-mono text-[10.5px] opacity-60">{n}</span>}
    </button>
  );
}
