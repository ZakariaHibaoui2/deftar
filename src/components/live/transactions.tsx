"use client";
/**
 * Transaction database: every receipt, payment and top-up saved in SQLite (data/dafter.db), shown live.
 * Summary strip · filters · a database grid on laptops / cards on phones · rows flash in as they arrive ·
 * a detail sheet with the full life of a transaction (created → sent → co-signed → settled), the route it
 * took through the (simulated) HPS switch, the itemised basket and a SHA-256 fingerprint of the stored record.
 */
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Banknote, Check, CircleDashed, Clock3, Database, Fingerprint, HardDrive, QrCode, ReceiptText, RefreshCw, Search, Send, ShieldAlert, ShieldCheck, Smartphone, Wallet, Wrench, X } from "lucide-react";
import { LangSwitch, useLang } from "@/lib/i18n";
import { useLive } from "@/lib/live/client";
import type { Entry } from "@/lib/live/model";
import { fmtNum, money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { DotMoney, localeOf, Sheet, tServer } from "./kit";
import { BasketLines } from "./checkout";
import { useMe } from "./auth-client";
import { fx } from "./fx2";
import { MEDIA } from "./media";
import { isoPair } from "@/lib/live/iso8583";
import { MessagesLog } from "./notify-settings";

type Row = { id: string; customer_id: string; kind: string; amount: number; status: string; created_at: number; entry: Entry & { customerName?: string } };
type Audit = { id: number; at: number; action: string; ok: number; summary: string; customer_id?: string; amount?: number };
type Data = { transactions: Row[]; events: Audit[]; count: number };
const ease = [0.16, 1, 0.3, 1] as const;

const typeOf = (r: Row) => (r.entry.checkoutId ? "Instant purchase" : r.kind === "credit" ? "Credit" : r.kind === "payment" ? "Payment" : "Wallet top-up");
const done = (s: string) => s === "settled" || s === "signed";
const tone = (s: string) => (done(s) ? "text-mint bg-mint/10 border-mint/25" : s === "rejected" ? "text-stamp-deep bg-stamp-soft border-stamp/30" : "text-saffron bg-saffron-soft border-saffron/30");
const KIND_ICON = { credit: ReceiptText, payment: Banknote, topup: Wallet } as const;

export function TransactionDatabase({ embedded = false }: { embedded?: boolean }) {
  const { t, lang } = useLang();
  const live = useLive();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const known = useRef<Set<string> | null>(null);

  useEffect(() => {
    const ctl = new AbortController();
    // never spin forever: a slow or blocked request turns into an error with a retry button
    let timedOut = false;
    const timer = window.setTimeout(() => { timedOut = true; ctl.abort(); setError("Can't reach the server"); }, 10_000);
    fetch("/api/transactions", { cache: "no-store", signal: ctl.signal }).then((r) => r.json()).then((j: { ok: boolean; error?: string } & Data) => {
      window.clearTimeout(timer);
      if (ctl.signal.aborted) return;
      if (!j.ok) { setError(j.error ?? "Error"); return; }
      // rows that were not there on the previous fetch flash in as they "pass" through the database
      const ids = new Set(j.transactions.map((r) => r.id));
      if (known.current) {
        const added = j.transactions.filter((r) => !known.current!.has(r.id)).map((r) => r.id);
        if (added.length) { setFresh(new Set(added)); window.setTimeout(() => setFresh(new Set()), 2600); }
      }
      known.current = ids;
      setData(j); setError("");
    }).catch(() => { window.clearTimeout(timer); if (!ctl.signal.aborted || timedOut) setError("Can't reach the server"); });
    return () => { window.clearTimeout(timer); ctl.abort(); };
  }, [live.state?.version, refresh]);

  const nameOf = (id: string) => live.state?.customers.find((c) => c.id === id)?.name ?? data?.transactions.find((r) => r.customer_id === id)?.entry.customerName ?? "Customer";
  const rows = useMemo(() => (data?.transactions ?? []).filter((r) => {
    const name = nameOf(r.customer_id);
    const kind = r.entry.checkoutId ? "instant" : r.kind;
    return (filter === "all" || kind === filter || (filter === "payment" && kind === "instant")) && `${name} ${t(name)} ${r.id} ${r.amount} ${r.status} ${t(r.status)}`.toLowerCase().includes(query.toLowerCase());
  }), [data, filter, query, live.state, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const stats = useMemo(() => {
    const all = data?.transactions ?? [];
    const sum = (f: (r: Row) => boolean) => all.filter(f).reduce((a, r) => a + r.amount, 0);
    return {
      volume: sum(() => true),
      credit: sum((r) => r.kind === "credit"),
      paid: sum((r) => r.kind !== "credit"),
      ok: all.length ? Math.round((all.filter((r) => done(r.status)).length / all.length) * 100) : 0,
    };
  }, [data]);

  const chosen = data?.transactions.find((r) => r.id === selected);
  const date = (n: number) => new Date(n).toLocaleString(localeOf(lang), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const filters: [string, string][] = [["all", "All"], ["credit", "Credit"], ["payment", "Payment"], ["instant", "Instant purchase"], ["topup", "Wallet top-up"]];

  return <div className={embedded ? "" : "mx-auto max-w-6xl"}>
    {/* header over the network render (Freefield) */}
    <section className="relative isolate mb-5 overflow-hidden rounded-[28px] border border-white/10 p-5 sm:p-6">
      <img src={MEDIA.consoleBg} alt="" aria-hidden className="absolute inset-0 -z-10 size-full object-cover opacity-70" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(7_8_32/0.95)_0%,rgb(7_8_32/0.75)_55%,rgb(7_8_32/0.35)_100%)] rtl:bg-[linear-gradient(270deg,rgb(7_8_32/0.95)_0%,rgb(7_8_32/0.75)_55%,rgb(7_8_32/0.35)_100%)]" />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="mb-1 flex items-center gap-2 text-[12px] font-medium text-mint"><span className="relative grid size-2"><span className="absolute inset-0 animate-ping rounded-full bg-mint/60" /><span className="size-2 rounded-full bg-mint" /></span>{t("Live")} · <HardDrive className="size-3.5" />SQLite</p>
          <h1 className="text-[28px] font-semibold tracking-[-0.035em] sm:text-[34px]">{t("Transaction database")}</h1>
          <p className="mt-1 max-w-[520px] text-[13px] text-white/75">{t("Every receipt, payment and status change, saved and searchable.")}</p>
        </div>
        <button aria-label={t("Refresh transactions")} onClick={() => setRefresh((v) => v + 1)} className="press grid size-11 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/10 backdrop-blur"><RefreshCw className="size-4" /></button>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { k: "Records", v: <span className="tnum">{fmtNum(data?.count ?? 0, 0)}</span> },
          { k: "Total volume", v: <DotMoney value={stats.volume} digits={0} className="text-[22px]" /> },
          { k: "Credit recorded", v: <DotMoney value={stats.credit} digits={0} className="text-[22px]" color="#ffcc6b" /> },
          { k: "Signed or settled", v: <span className="tnum">{stats.ok}%</span> },
        ].map((x, i) => (
          <motion.div key={x.k} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 4) * 0.06, duration: 0.5, ease }}
            className="rounded-2xl border border-white/10 bg-white/[0.06] p-3 backdrop-blur-md">
            <dt className="text-[11px] text-white/65">{t(x.k)}</dt>
            <dd className="mt-1 text-[22px] font-semibold leading-none">{x.v}</dd>
          </motion.div>
        ))}
      </dl>
    </section>

    <AuditPanel refreshKey={live.state?.version ?? 0} />
    <MessagesLog />

    <div className="glass-strong overflow-hidden rounded-[26px]">
      <div className="flex flex-wrap items-center gap-3 p-4">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-white/5 px-3 py-2.5"><Search className="size-4 text-ink-soft" /><input value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t("Search transactions")} placeholder={t("Search customer, reference or amount")} className="w-full min-w-0 bg-transparent text-[14px] outline-none" />{query && <button onClick={() => setQuery("")} aria-label={t("Clear search")}><X className="size-4 text-ink-soft" /></button>}</label>
        <span className="text-[12px] text-ink-soft">{t("{n} records", { n: rows.length })}</span>
      </div>
      <div className="flex flex-wrap gap-2 px-4 pb-4">{filters.map(([key, text]) => <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)} className={cn("rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors", filter === key ? "border-majorelle-bright bg-majorelle-soft text-white" : "border-white/10 text-ink-soft hover:text-ink")}>{t(text)}</button>)}</div>
      {error && <p role="alert" className="m-4 flex items-center justify-between gap-3 rounded-xl bg-stamp-soft p-3 text-[13px] text-stamp-deep">{t(error)}<button onClick={() => { setError(""); setRefresh((v) => v + 1); }} className="press shrink-0 rounded-full bg-white/10 px-3 py-1.5 font-semibold text-ink">{t("Try again")}</button></p>}
      {!data && !error && <div role="status" aria-label={t("Loading…")} className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-white/[0.04]" />)}</div>}

      {/* laptops: a database grid */}
      {data && rows.length > 0 && <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-[13px]">
          <thead><tr className="border-y border-white/[0.06] text-[11px] uppercase tracking-[0.06em] text-ink-soft">
            {["Reference", "Customer", "Type", "Method", "Time", "Status", "Amount"].map((h, i) => <th key={h} scope="col" className={cn("px-4 py-2.5 font-medium", i === 6 ? "text-end" : "text-start")}>{t(h)}</th>)}
          </tr></thead>
          <tbody>
            <AnimatePresence initial={false}>
              {rows.map((r) => {
                const Icon = r.entry.checkoutId ? QrCode : KIND_ICON[r.kind as keyof typeof KIND_ICON] ?? ReceiptText;
                return <motion.tr key={r.id} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.35, ease }}
                  onClick={() => setSelected(r.id)} onKeyDown={(e) => { if (e.key === "Enter") setSelected(r.id); }} tabIndex={0}
                  className={cn("cursor-pointer border-b border-white/[0.05] outline-none transition-colors hover:bg-white/[0.04] focus-visible:bg-white/[0.06]", fresh.has(r.id) && "row-fresh")}>
                  <td className="px-4 py-3 font-mono text-[11px] text-ink-soft" dir="ltr">{r.id}</td>
                  <td className="px-4 py-3 font-semibold">{t(nameOf(r.customer_id))}</td>
                  <td className="px-4 py-3"><span className="flex items-center gap-2"><Icon className={cn("size-4", r.kind === "credit" && !r.entry.checkoutId ? "text-majorelle-bright" : "text-mint")} />{t(typeOf(r))}</span></td>
                  <td className="px-4 py-3 text-ink-soft">{t(r.entry.source)}</td>
                  <td className="px-4 py-3 tabular-nums text-ink-soft">{date(r.created_at)}</td>
                  <td className="px-4 py-3"><span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold", tone(r.status))}>{t(r.status)}</span></td>
                  <td className="tnum px-4 py-3 text-end text-[15px] font-semibold">{money(r.amount)}</td>
                </motion.tr>;
              })}
            </AnimatePresence>
          </tbody>
        </table>
      </div>}

      {/* phones: cards */}
      <div className="divide-y divide-white/[0.06] md:hidden">
        {rows.map((r) => {
          const Icon = r.entry.checkoutId ? QrCode : KIND_ICON[r.kind as keyof typeof KIND_ICON] ?? ReceiptText;
          return <button key={r.id} onClick={() => setSelected(r.id)} className={cn("group flex w-full items-center gap-3 px-4 py-4 text-start transition-colors hover:bg-white/[0.05]", fresh.has(r.id) && "row-fresh")}>
            <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", r.kind === "credit" && !r.entry.checkoutId ? "bg-majorelle-soft text-majorelle-bright" : "bg-mint-soft text-mint-deep")}><Icon className="size-5" /></span>
            <span className="min-w-0 flex-1"><b className="block truncate text-[14px] font-semibold">{t(nameOf(r.customer_id))}</b><span className="mt-1 block text-[11px] text-ink-soft">{t(typeOf(r))} · {date(r.created_at)}</span></span>
            <span className="shrink-0 text-end"><span className="tnum block text-[15px] font-semibold">{money(r.amount)}</span><span className={cn("mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold", tone(r.status))}>{t(r.status)}</span></span>
          </button>;
        })}
      </div>
      {data && !rows.length && <p className="p-8 text-center text-[14px] text-ink-soft">{t("No transactions found")}</p>}
    </div>

    {!!data?.events.length && <section className="glass mt-5 rounded-[26px] p-4 sm:p-5">
      <h2 className="mb-3 flex items-center gap-2 text-[16px] font-semibold"><Database className="size-4 text-mint" />{t("Recorded activity")}</h2>
      <ol className="relative space-y-3 border-s border-white/10 ps-4">
        {data?.events.slice(0, 15).map((e) => <li key={e.id} className="relative flex gap-3 text-[12px]">
          <span className={cn("absolute -start-[21px] top-1.5 size-2.5 rounded-full ring-4 ring-[#0d0f35]", e.ok ? "bg-mint" : "bg-stamp")} />
          <span className="min-w-0 flex-1"><span className="block">{tServer(t, e.summary)}</span><span className="text-[10px] tabular-nums text-ink-soft">{date(e.at)}</span></span>
          {e.amount != null && <span className="tnum shrink-0 font-semibold">{money(e.amount)}</span>}
        </li>)}
      </ol>
    </section>}

    <Sheet open={!!chosen} onClose={() => setSelected(null)} title={t("Transaction details")} wide>
      {chosen && <TxDetails r={chosen} name={t(nameOf(chosen.customer_id))} date={date} events={(data?.events ?? []).filter((e) => e.customer_id === chosen.customer_id && Math.abs(e.at - chosen.created_at) < 6 * 3600_000)} />}
    </Sheet>
  </div>;
}

/** The full life of one record: timeline, route through the switch, basket and stored fingerprint. */
function TxDetails({ r, name, date, events }: { r: Row; name: string; date: (n: number) => string; events: Audit[] }) {
  const { t } = useLang();
  const [hash, setHash] = useState("");
  useEffect(() => {
    // SHA-256 of the exact JSON stored in the database row: any change to the record changes it
    const bytes = new TextEncoder().encode(JSON.stringify(r.entry));
    crypto.subtle?.digest("SHA-256", bytes).then((d) => setHash([...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join(""))).catch(() => {});
  }, [r.entry]);
  const e = r.entry;
  const steps = r.kind === "credit" && !e.checkoutId
    ? [
        { label: "Recorded by the shop", at: e.createdAt, ok: true, Icon: ReceiptText, note: e.source === "voice" ? t("By voice") : t("Picked items") },
        { label: "Sent to the customer to check", at: e.createdAt, ok: true, Icon: Send },
        { label: "Co-signed by the customer", at: e.signedAt, ok: !!e.signedAt, Icon: Fingerprint, note: e.signedWith ? t(e.signedWith) : undefined },
        { label: "Saved on the ledger", at: e.signedAt ?? e.createdAt, ok: done(r.status), Icon: ShieldCheck },
      ]
    : [
        { label: e.checkoutId ? "QR generated for the basket" : "Payment started", at: e.createdAt, ok: true, Icon: e.checkoutId ? QrCode : Smartphone, note: t(e.source) },
        { label: "Authorised through the HPS switch", at: e.createdAt, ok: r.status !== "rejected", Icon: ShieldCheck, note: e.offline ? t("Offline token, synced later") : undefined },
        { label: "Settled to the shop wallet", at: e.signedAt ?? e.createdAt, ok: r.status === "settled", Icon: Wallet },
      ];
  return <div className="space-y-5 pb-3">
    <div className="flex items-start justify-between gap-3">
      <div><p className="text-[15px] font-semibold">{name}</p><p className="mt-0.5 text-[12px] text-ink-soft">{t(typeOf(r))} · {date(r.created_at)}</p></div>
      <span className={cn("rounded-full border px-2.5 py-1 text-[12px] font-semibold", tone(r.status))}>{t(r.status)}</span>
    </div>
    <DotMoney value={r.amount} className="text-[44px]" color="#fff" />

    <ol className="space-y-0">
      {steps.map((s, i) => <motion.li key={s.label} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 4) * 0.06, duration: 0.35, ease }} className="relative flex gap-3 pb-4 last:pb-0">
        {i < steps.length - 1 && <span aria-hidden className={cn("absolute start-[15px] top-8 h-[calc(100%-24px)] w-px", s.ok ? "bg-mint/40" : "bg-white/10")} />}
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full border", s.ok ? "border-mint/40 bg-mint/15 text-mint" : "border-white/15 bg-white/5 text-ink-soft")}>{s.ok ? <s.Icon className="size-4" /> : <CircleDashed className="size-4" />}</span>
        <span className="min-w-0 pt-1"><span className={cn("block text-[14px] font-medium", !s.ok && "text-ink-soft")}>{t(s.label)}</span><span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-soft">{s.ok && s.at ? <span className="flex items-center gap-1 tabular-nums"><Clock3 className="size-3" />{date(s.at)}</span> : <span>{t("Waiting")}</span>}{s.note && <span>· {s.note}</span>}</span></span>
      </motion.li>)}
    </ol>

    {r.kind !== "credit" || e.checkoutId ? <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <p className="mb-3 text-[12px] font-semibold text-ink-soft">{t("Route (simulated HPS switch)")}</p>
      <div className="flex items-center justify-between gap-1 text-center text-[11px]" dir="ltr">
        {["Customer phone", "Dafter", "HPS switch", "Bank", "Shop wallet"].map((n, i, a) => <div key={n} className="flex flex-1 items-center gap-1">
          <span className="flex flex-1 flex-col items-center gap-1"><span className={cn("grid size-7 place-items-center rounded-full", i === 2 ? "bg-majorelle text-white" : "bg-white/10")}><Check className="size-3.5" /></span><span className="leading-tight text-ink-soft">{t(n)}</span></span>
          {i < a.length - 1 && <motion.span aria-hidden className="mb-4 h-0.5 w-4 rounded-full bg-mint" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.2 + i * 0.12, duration: 0.3 }} style={{ transformOrigin: "left" }} />}
        </div>)}
      </div>
    </div> : null}

    <IsoViewer r={r} />

    {e.lines?.length ? <BasketLines checkout={{ lines: e.lines }} /> : e.items ? <p className="rounded-2xl bg-white/[0.04] p-3 text-[14px]">{t(e.items)}</p> : null}

    <dl className="space-y-2.5 rounded-2xl bg-white/5 p-4 text-[13px]">
      {([[t("Reference"), r.id], [t("Method"), t(e.source)], ...(e.checkoutId ? [[t("Checkout reference"), e.checkoutId]] : []), [t("Record fingerprint (SHA-256)"), hash ? `${hash.slice(0, 16)}…${hash.slice(-8)}` : "…"]] as [string, string][]).map(([k, v]) => <div key={k} className="flex flex-wrap justify-between gap-2"><dt className="text-ink-soft">{k}</dt><dd className="max-w-full break-all text-end font-mono text-[12px]" dir="ltr">{v}</dd></div>)}
    </dl>

    {events.length > 0 && <div><p className="mb-2 text-[12px] font-semibold text-ink-soft">{t("Database events")}</p><ul className="space-y-1.5 text-[12px]">{events.slice(0, 6).map((ev) => <li key={ev.id} className="flex gap-2"><span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", ev.ok ? "bg-mint" : "bg-stamp")} /><span className="flex-1">{tServer(t, ev.summary)}</span><span className="shrink-0 tabular-nums text-ink-soft">{date(ev.at)}</span></li>)}</ul></div>}
    <p className="text-[12px] text-ink-soft">{t("This record remains available after the server restarts.")}</p>
  </div>;
}

export function TransactionsPage() {
  const { t } = useLang();
  const { me } = useMe();
  useEffect(() => { if (me && !me.shop && !me.admin) window.location.replace("/login?role=shop&next=/transactions"); }, [me]);
  return <div className="app-modern min-h-dvh px-4 py-5 text-ink sm:px-6"><header className="mx-auto mb-7 flex max-w-6xl items-center justify-between"><a href={me?.admin ? "/admin" : "/m"} className="flex items-center gap-2 text-[14px] font-medium"><ArrowLeft className="size-4 rtl:rotate-180" />{t("Back")}</a><LangSwitch /></header>{me && (me.shop || me.admin) && <TransactionDatabase />}</div>;
}

/* ------------------------------------------------------------------ */
/* Tamper-evident audit chain                                          */
/* ------------------------------------------------------------------ */
type ChainReport = { ok: boolean; links: number; lines: number; head: string; checkedAt: number; broken?: { kind: "link" | "record"; entryId: string; seq?: number; expected: string; found: string } };

/** SHA-256 hash chain over every ledger line. Verify recomputes it; the admin can tamper with a row to show detection. */
function AuditPanel({ refreshKey }: { refreshKey: number }) {
  const { t } = useLang();
  const { me } = useMe();
  const [r, setR] = useState<ChainReport | null>(null);
  const [busy, setBusy] = useState(false);
  const verify = async () => {
    setBusy(true);
    const j = await fetch("/api/audit", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    setBusy(false);
    if (j?.ok) { setR(j.report); if (!j.report.ok) { fx.burst("error"); fx.react("sad"); } }
  };
  const act = async (action: "tamper" | "repair") => {
    setBusy(true);
    const j = await fetch("/api/audit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).then((x) => x.json()).catch(() => null);
    setBusy(false);
    if (j?.ok) { setR(j.report); if (j.report.ok) { fx.burst("success"); fx.react("happy"); } else { fx.burst("error"); fx.react("wow"); } }
  };
  useEffect(() => { verify(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const ok = r?.ok;
  return (
    <section className={cn("mb-5 rounded-[24px] border p-4 transition-colors duration-500 sm:p-5", !r ? "border-white/10 bg-white/[0.03]" : ok ? "border-mint/30 bg-mint/[0.07]" : "border-stamp/50 bg-stamp-soft")}>
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl", ok === false ? "bg-stamp text-white" : "bg-mint/20 text-mint")}>{ok === false ? <ShieldAlert className="size-5" /> : <ShieldCheck className="size-5" />}</span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">{!r ? t("Checking the audit chain…") : ok ? t("Audit chain intact: no record was edited") : t("Tampering detected")}</p>
          <p className="mt-0.5 text-[12px] text-ink-soft">
            {r ? t("{n} links · {m} ledger lines · SHA-256", { n: r.links, m: r.lines }) : "SHA-256"}
            {r && <> · <span dir="ltr" className="font-mono">{r.head.slice(0, 12)}…</span></>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={verify} disabled={busy} className="press rounded-full border border-white/15 bg-white/10 px-3.5 py-2 text-[13px] font-semibold disabled:opacity-50">{t("Verify integrity")}</button>
          {me?.admin && (ok === false
            ? <button onClick={() => act("repair")} disabled={busy} className="press flex items-center gap-1.5 rounded-full bg-mint px-3.5 py-2 text-[13px] font-semibold text-[#052e25] disabled:opacity-50"><Wrench className="size-4" />{t("Restore from the ledger")}</button>
            : <button onClick={() => act("tamper")} disabled={busy} className="press rounded-full border border-stamp/40 px-3.5 py-2 text-[13px] font-semibold text-stamp-deep disabled:opacity-50">{t("Try to tamper (demo)")}</button>)}
        </div>
      </div>
      {r?.broken && (
        <div className="mt-3 rounded-2xl bg-black/25 p-3 text-[12px]">
          <p className="font-semibold text-stamp-deep">{r.broken.kind === "record" ? t("A stored record no longer matches its signed hash") : t("A link in the chain was rewritten")}</p>
          <dl className="mt-2 grid gap-1 font-mono text-[11px]" dir="ltr">
            <div className="flex gap-2"><dt className="text-ink-soft">record</dt><dd className="break-all">{r.broken.entryId}</dd></div>
            <div className="flex gap-2"><dt className="text-ink-soft">expected</dt><dd className="break-all text-mint">{r.broken.expected.slice(0, 32)}…</dd></div>
            <div className="flex gap-2"><dt className="text-ink-soft">found</dt><dd className="break-all text-stamp-deep">{r.broken.found.slice(0, 32)}…</dd></div>
          </dl>
        </div>
      )}
    </section>
  );
}

/** The two ISO 8583 messages behind a card / QR / tap payment, field by field. */
function IsoViewer({ r }: { r: Row }) {
  const { t } = useLang();
  const live = useLive();
  const [tab, setTab] = useState(0);
  const pair = isoPair(r.entry, live.state?.merchant.id ?? "hanout");
  if (!pair) return null;
  const m = pair[tab];
  return (
    <div className="overflow-hidden rounded-2xl border border-[#7a6aff]/30 bg-[#070820]">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <p className="text-[12px] font-semibold text-[#b4abff]">{t("ISO 8583 messages (simulated HPS switch)")}</p>
        <div className="flex gap-1" dir="ltr">{pair.map((x, k) => <button key={x.mti} onClick={() => setTab(k)} aria-pressed={tab === k} className={cn("rounded-lg px-2.5 py-1 font-mono text-[12px] font-semibold", tab === k ? "bg-[#7a6aff] text-white" : "text-ink-soft hover:text-ink")}>{x.mti}</button>)}</div>
      </div>
      <div dir="ltr" className="px-3 py-2 font-mono text-[11.5px]">
        <p className="text-ink-soft">MTI <span className="text-white">{m.mti}</span> · {t(m.label)}</p>
        <p className="mt-0.5 text-ink-soft">BITMAP <span className="text-mint">{m.bitmap}</span></p>
        <table className="mt-2 w-full">
          <tbody>
            {m.fields.map((f) => <tr key={f.de} className="border-t border-white/[0.06]">
              <td className="w-12 py-1 pe-2 text-[#b4abff]">DE{String(f.de).padStart(2, "0")}</td>
              <td className="py-1 pe-2 text-ink-soft">{t(f.name)}</td>
              <td className={cn("py-1 text-end text-white", f.de === 39 && (f.value === "00" ? "text-mint" : "text-stamp-deep"))}>{f.value}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
    </div>
  );
}
