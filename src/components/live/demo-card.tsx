"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, Sparkles, Trash2 } from "lucide-react";
import { useT } from "@/lib/i18n";
import { api } from "./auth-client";
import { confirmDialog } from "./confirm-logout";
import { fx } from "./fx2";
import { useToast } from "./kit";

const REMOVE = {
  ar: { title: "نحيّد بيانات العرض؟", body: "الزبناء والسلع والسطور ديال العرض كيتمسحو. الحسابات الحقيقية ديالك ما كتّمسّش.", stay: "لا", out: "إيه، حيّدهم" },
  fr: { title: "Retirer les données de démo ?", body: "Les voisins, articles et lignes de démo sont effacés. Vos vraies données ne sont pas touchées.", stay: "Non", out: "Oui, retirer" },
  en: { title: "Remove the demo data?", body: "The demo neighbours, items and lines are erased. Your real data is not touched.", stay: "No", out: "Yes, remove it" },
};

/** Growth tab: one click fills the shop with a month of demo life for the judges, one click removes it. */
export function DemoCard() {
  const tr = useT();
  const toast = useToast();
  const [active, setActive] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch("/api/shop/demo", { cache: "no-store", credentials: "same-origin" }).then((r) => r.json()).then((j) => setActive(!!j.active)).catch(() => setActive(false));
  }, []);
  const run = async (action: "fill" | "clear") => {
    if (action === "clear" && !(await confirmDialog(REMOVE))) return;
    setBusy(true);
    const r = await api<{ active: boolean; counts?: { items: number; customers: number; lines: number } }>("/api/shop/demo", { action });
    setBusy(false);
    if (!r.ok) return toast(tr(r.error ?? "Couldn't do that"), "err");
    setActive(r.active);
    if (action === "fill" && r.counts) { toast(tr("Demo ready: {c} neighbours, {i} items, {l} lines over 30 days", { c: r.counts.customers, i: r.counts.items, l: r.counts.lines }), "ok"); fx.burst("coins"); fx.react("wow"); }
    else toast(tr("Demo data removed"), "info");
  };
  return (
    <section className="glass mt-6 rounded-[30px] p-5" aria-labelledby="demo-h">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-saffron-soft text-saffron-deep"><Sparkles className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="demo-h" className="text-[16px] font-semibold">{tr("Demo for the judges")}</h2>
          <p className="mt-1 text-[13px] text-ink-soft">
            {active
              ? tr("Your shop shows a month of demo life: neighbours, items, signed lines, payments and an overdue tab. Remove it when the pitch is over.")
              : tr("One click fills your shop with a month of believable activity, so every screen has something to show. Your real data stays as it is.")}
          </p>
          {active === null ? <LoaderCircle className="mt-3 size-5 animate-spin text-ink-soft" /> : active ? (
            <button type="button" onClick={() => run("clear")} disabled={busy} className="press mt-4 flex items-center gap-2 rounded-2xl border border-stamp/40 bg-stamp-soft px-4 py-3 text-[14px] font-semibold text-stamp-deep disabled:opacity-60">
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}{tr("Remove demo data")}
            </button>
          ) : (
            <button type="button" onClick={() => run("fill")} disabled={busy} className="press mt-4 flex items-center gap-2 rounded-2xl bg-gradient-to-b from-[#ffcf5a] to-[#ff8a3d] px-4 py-3 text-[14px] font-semibold text-[#2a1200] shadow-[0_14px_30px_-14px_rgb(255_138_61/0.8)] disabled:opacity-60">
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{tr("Fill with demo data")}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
