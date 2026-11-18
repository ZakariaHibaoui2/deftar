"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, LogOut, Plus, Store } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { money } from "@/lib/money";
import type { LiveState } from "@/lib/live/model";
import type { MyStore } from "./auth-client";
import { Sheet } from "./kit";

export type OpenShop = { id: string; name: string; city: string; owner: string; customers: number; joined: boolean };

/** The customer's shops (one karné and one balance per shop) and every open shop they could join. */
export function useMyShops(live: LiveState | null) {
  const [mine, setMine] = useState<MyStore[]>([]);
  const [all, setAll] = useState<OpenShop[]>([]);
  const [loaded, setLoaded] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/stores", { cache: "no-store", credentials: "same-origin" });
      const j = (await r.json()) as { ok: boolean; mine?: MyStore[]; all?: OpenShop[] };
      if (j.ok) { setMine(j.mine ?? []); setAll(j.all ?? []); }
    } catch { /* offline: keep the last list */ }
    setLoaded(true);
  }, []);
  // balances change with every ledger update of the open shop; other shops are refreshed at the same time
  useEffect(() => { void refresh(); }, [refresh, live]);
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
      <p className="mt-5 flex items-start gap-2 rounded-2xl bg-ink/[0.04] p-3 text-[13px] text-ink-soft"><Plus className="mt-0.5 size-4 shrink-0" />{tr("A new shop appears here after your first purchase or credit with it.")}</p>
    </Sheet>
  );
}

/** A customer with no shop yet: shops are added by the shopkeeper (or by paying the shop's QR), never by the customer. */
export function NoShopYet({ contact, onLogout }: { contact?: string; onLogout: () => void }) {
  const tr = useT();
  return (
    <div className="app-modern min-h-dvh px-4 pb-10 pt-[max(env(safe-area-inset-top),24px)]">
      <div className="mx-auto max-w-md">
        <div className="flex items-center justify-between">
          <h1 className="text-[28px] font-semibold tracking-[-0.04em]">{tr("No shop yet")}</h1>
          <button type="button" onClick={onLogout} aria-label={tr("Sign out")} className="press grid size-10 place-items-center rounded-full bg-ink/5"><LogOut className="size-4" /></button>
        </div>
        <p className="mt-1 text-[15px] text-ink-soft">{tr("Your shops appear here after your first purchase or credit with them.")}</p>
        <ol className="mt-6 space-y-3 text-[15px]">
          <li className="flex items-start gap-3 rounded-2xl glass p-4"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-majorelle text-[14px] font-bold text-white">1</span><span>{tr("Give your shopkeeper the phone or email of your Dafter account:")} {contact && <span className="mt-1 block font-semibold text-ink" dir="ltr">{contact}</span>}</span></li>
          <li className="flex items-start gap-3 rounded-2xl glass p-4"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-majorelle text-[14px] font-bold text-white">2</span><span>{tr("They add you and record your first purchase or credit. You confirm it here.")}</span></li>
          <li className="flex items-start gap-3 rounded-2xl glass p-4"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-majorelle text-[14px] font-bold text-white">3</span><span>{tr("Or scan the shop's payment QR to pay for a purchase.")}</span></li>
        </ol>
      </div>
    </div>
  );
}
