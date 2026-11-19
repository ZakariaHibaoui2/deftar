"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Plus, Store } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { money } from "@/lib/money";
import type { LiveState } from "@/lib/live/model";
import type { MyStore } from "./auth-client";
import { Sheet } from "./kit";

export type OpenShop = { id: string; name: string; city: string; owner: string; customers: number; joined: boolean };

/**
 * The customer's shops (one karné and one balance per shop). Refreshed on every update of the open shop, and
 * checked every few seconds so a shop that just added this customer shows up without reloading.
 * `onAdded` fires for each shop that appears after the first load ("Hanout X added you").
 */
export function useMyShops(live: LiveState | null, onAdded?: (shop: MyStore) => void) {
  const [mine, setMine] = useState<MyStore[]>([]);
  const [all, setAll] = useState<OpenShop[]>([]);
  const [loaded, setLoaded] = useState(false);
  const known = useRef<Set<string> | null>(null);
  const added = useRef(onAdded);
  useEffect(() => { added.current = onAdded; });
  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/stores", { cache: "no-store", credentials: "same-origin" });
      const j = (await r.json()) as { ok: boolean; mine?: MyStore[]; all?: OpenShop[] };
      if (j.ok) {
        const list = j.mine ?? [];
        if (known.current) for (const m of list) if (!known.current.has(m.id)) added.current?.(m);
        known.current = new Set(list.map((m) => m.id));
        setMine(list); setAll(j.all ?? []);
      }
    } catch { /* offline: keep the last list */ }
    setLoaded(true);
  }, []);
  useEffect(() => { void refresh(); }, [refresh, live]);
  // a shop can add me at any time: check often while I have no shop, then every 15 s
  useEffect(() => {
    const id = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, mine.length ? 15000 : 4000);
    const onShow = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", onShow); };
  }, [refresh, mine.length]);
  return { mine, all, loaded, refresh };
}

const owedTone = (owed: number, limit: number) => (owed <= 0 ? "text-mint-deep" : owed / Math.max(1, limit) > 0.8 ? "text-stamp-deep" : "text-ink");

/** Top of the customer app: which shop's karné is open, what I owe there, and how many shops I have. */
export function ShopSwitcher({ mine, currentId, onOpen }: { mine: MyStore[]; currentId: string | null; onOpen: () => void }) {
  const tr = useT();
  const cur = mine.find((m) => m.id === currentId) ?? mine[0];
  if (!cur) return null;
  const otherPending = mine.filter((m) => m.id !== cur.id).reduce((n, m) => n + m.pending, 0);
  const total = mine.reduce((n, m) => n + m.balance, 0);
  return (
    <button type="button" onClick={onOpen} className="press mb-4 flex w-full items-center gap-3 rounded-[22px] glass p-3 text-start transition-colors hover:bg-white/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-majorelle" aria-label={tr("My shops")}>
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-majorelle/12 text-majorelle"><Store className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-ink">{cur.name}</span>
        <span className="block text-[13px] text-ink-soft">
          {mine.length > 1
            ? tr("{n} shops · {total} owed in all", { n: mine.length, total: money(total) })
            : cur.city || tr("Your shop")}
        </span>
      </span>
      {otherPending > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-saffron px-1.5 text-[12px] font-bold text-[#2a1200]" title={tr("Lines to sign in your other shops")}>{otherPending}</span>}
      <span className="flex items-center gap-1 rounded-full bg-ink/5 px-3 py-1.5 text-[13px] font-semibold text-ink-soft">{tr("Change shop")}<ChevronDown className="size-4" /></span>
    </button>
  );
}

/** One row: a shop and my balance there. */
function ShopRow({ m, current, onPick }: { m: MyStore; current: boolean; onPick: () => void }) {
  const tr = useT();
  const used = Math.min(1, m.balance / Math.max(1, m.limit));
  return (
    <button type="button" onClick={onPick} aria-current={current || undefined} className={cn("press flex w-full items-center gap-3 rounded-2xl border p-3 text-start transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-majorelle", current ? "border-majorelle/50 bg-majorelle/8" : "border-white/10 hover:bg-ink/[0.03]")}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink/5 text-ink-soft"><Store className="size-[18px]" /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[15px] font-semibold text-ink">{m.name}</span>
          {m.pending > 0 && <span className="rounded-full bg-saffron px-2 py-0.5 text-[11px] font-bold text-[#2a1200]">{tr("{n} to sign", { n: m.pending })}</span>}
          {m.fresh && <span className="rounded-full bg-mint/20 px-2 py-0.5 text-[11px] font-bold text-mint-deep">{tr("New")}</span>}
        </span>
        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-ink/8"><span className={cn("block h-full rounded-full", used > 0.8 ? "bg-stamp" : "bg-majorelle")} style={{ width: `${Math.round(used * 100)}%` }} /></span>
        <span className="mt-1 block text-[12px] text-ink-soft">{tr("Limit {v}", { v: money(m.limit) })}{m.city ? ` · ${m.city}` : ""}</span>
      </span>
      <span className="text-end">
        <span className={cn("block text-[17px] font-semibold tabular-nums", owedTone(m.balance, m.limit))} dir="ltr">{money(m.balance)}</span>
        <span className="block text-[11px] text-ink-soft">{m.balance > 0 ? tr("owed") : tr("all paid")}</span>
      </span>
      {current && <Check className="size-4 shrink-0 text-majorelle" aria-label={tr("Open")} />}
    </button>
  );
}

/** My shops: each karné with what I owe there; tap to open it. */
export function MyShopsSheet({ open, onClose, mine, currentId, onPick }: {
  open: boolean; onClose: () => void; mine: MyStore[]; currentId: string | null; onPick: (id: string) => void;
}) {
  const tr = useT();
  const total = mine.reduce((n, m) => n + m.balance, 0);
  return (
    <Sheet open={open} onClose={onClose} title={tr("My shops")}>
      <p className="mb-3 text-center text-[13px] text-ink-soft">{tr("Total owed in all shops")} <span className="font-semibold text-ink tabular-nums" dir="ltr">{money(total)}</span></p>
      <div className="space-y-2">
        {mine.map((m) => <ShopRow key={m.id} m={m} current={m.id === currentId} onPick={() => { onPick(m.id); onClose(); }} />)}
      </div>
      <p className="mt-5 flex items-start gap-2 rounded-2xl bg-ink/[0.04] p-3 text-[13px] text-ink-soft"><Plus className="mt-0.5 size-4 shrink-0" />{tr("A new shop appears here as soon as it adds you.")}</p>
    </Sheet>
  );
}

/** How a customer gets their first shop (shown inside the dashboard while they have none). */
export function GetStarted({ contact }: { contact?: string }) {
  const tr = useT();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!contact) return;
    try { await navigator.clipboard.writeText(contact); setCopied(true); window.setTimeout(() => setCopied(false), 1600); } catch { /* no clipboard */ }
  };
  const steps = [
    tr("Give your shopkeeper the phone or email of your Deftar account:"),
    tr("They add you and record your first purchase or credit. You confirm it here."),
    tr("Or scan the shop's payment QR to pay for a purchase."),
  ];
  return (
    <section className="hero-majorelle relative mt-5 overflow-hidden rounded-[30px] p-5 text-white shadow-[0_34px_70px_-34px_rgb(91_75_255/0.95),inset_0_1px_0_rgb(255_255_255/0.3)] sm:p-6">
      <span aria-hidden className="zellige pointer-events-none absolute inset-0 opacity-[0.1]" />
      <div className="relative flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-white/15"><Store className="size-5" /></span>
        <div>
          <h2 className="text-[19px] font-semibold tracking-[-0.02em]">{tr("No shop yet")}</h2>
          <p className="text-[13px] text-white/80">{tr("Your shops appear here as soon as a shop adds you.")}</p>
        </div>
      </div>
      <ol className="relative mt-5 space-y-3">
        {steps.map((t, i) => (
          <li key={i} className="flex items-start gap-3 rounded-2xl bg-white/10 p-3.5 text-[14.5px] leading-snug">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-[13px] font-bold text-[#2a1fa8]">{i + 1}</span>
            <span className="min-w-0">
              {t}
              {i === 0 && contact && (
                <button type="button" onClick={copy} className="press mt-2 flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-[15px] font-semibold text-[#2a1fa8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5cf0c8]">
                  <span dir="ltr">{contact}</span>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                </button>
              )}
            </span>
          </li>
        ))}
      </ol>
      <p className="relative mt-4 flex items-center gap-2 text-[12.5px] text-white/75"><span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-[#5cf0c8] opacity-70 motion-reduce:animate-none" /><span className="relative inline-flex size-2 rounded-full bg-[#5cf0c8]" /></span>{tr("This screen updates by itself when a shop adds you.")}</p>
    </section>
  );
}

/** A shop that added me but where nothing happened yet. */
export function FreshShopNote({ shop }: { shop: MyStore }) {
  const tr = useT();
  return (
    <p className="mb-4 flex items-start gap-2 rounded-2xl border border-mint/30 bg-mint/10 p-3 text-[13.5px] text-ink">
      <Check className="mt-0.5 size-4 shrink-0 text-mint-deep" />
      <span>{tr("{v} added you as a customer. Your first purchase or credit will appear here, and you confirm it before it counts.", { v: shop.name })}</span>
    </p>
  );
}
