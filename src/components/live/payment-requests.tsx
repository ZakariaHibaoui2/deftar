"use client";
/**
 * Payment requests: when the shop makes a QR for a named customer, it also appears here, on that customer's
 * own dashboard, so they can pay remotely without scanning. Fetched privately (/api/checkouts/mine), never broadcast.
 */
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BellRing, Clock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLang, useT } from "@/lib/i18n";
import { useLive } from "@/lib/live/client";
import type { ReceiptLine } from "@/lib/live/model";
import { money } from "@/lib/money";
import { localeOf, useToast } from "./kit";
import { fx } from "./fx2";

type Request = { id: string; amount: number; lines: ReceiptLine[]; createdAt: number; expiresAt: number; shop: string };

export function PaymentRequests() {
  const tr = useT();
  const { lang } = useLang();
  const live = useLive();
  const toast = useToast();
  const [reqs, setReqs] = useState<Request[]>([]);
  const seen = useRef<Set<string> | null>(null);
  const version = live.state?.version ?? 0;
  const [tick, setTick] = useState(0);

  // refetch whenever the ledger changes (a new QR, a payment) and every 20 s as a fallback
  useEffect(() => { const t = setInterval(() => setTick((v) => v + 1), 20_000); return () => clearInterval(t); }, []);
  useEffect(() => {
    let on = true;
    fetch("/api/checkouts/mine", { cache: "no-store", credentials: "same-origin" })
      .then((r) => r.json())
      .then((j: { ok: boolean; requests?: Request[] }) => {
        if (!on || !j.ok) return;
        const list = j.requests ?? [];
        if (seen.current) {
          const fresh = list.filter((r) => !seen.current!.has(r.id));
          if (fresh.length) { toast(tr("{shop} asks you to pay {amount}", { shop: fresh[0].shop, amount: money(fresh[0].amount) }), "warn"); fx.react("wow"); }
        }
        seen.current = new Set(list.map((r) => r.id));
        setReqs(list);
      })
      .catch(() => {});
    return () => { on = false; };
  }, [version, tick, toast, tr]);

  if (!reqs.length) return null;
  const until = (n: number) => new Date(n).toLocaleString(localeOf(lang), { weekday: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <section aria-label={tr("Payment requests")} className="mt-4 space-y-2">
      <AnimatePresence initial={false}>
        {reqs.map((r) => (
          <motion.a key={r.id} href={`/pay/${r.id}`} layout initial={{ opacity: 0, y: -10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, height: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="press relative flex items-center gap-3 overflow-hidden rounded-[24px] border border-saffron/40 bg-[linear-gradient(135deg,rgb(255_176_32/0.16),rgb(255_176_32/0.04))] p-4 shadow-[0_18px_40px_-24px_rgb(255_176_32/0.8)]">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-saffron text-[#2a1200]"><BellRing className="size-5" /></span>
            <span className="min-w-0 flex-1">
              <b className="block text-[15px] leading-snug">{tr("{shop} asks you to pay {amount}", { shop: r.shop, amount: money(r.amount) })}</b>
              <span className="mt-0.5 block truncate text-[12px] text-ink-soft">{r.lines.map((l) => `${tr(l.name)} ×${l.qty}`).join(", ")}</span>
              <span className="mt-1 flex items-center gap-1 text-[11px] text-saffron-deep"><Clock className="size-3" />{tr("Pay before {time}", { time: until(r.expiresAt) })}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-saffron px-3.5 py-2 text-[13px] font-semibold text-[#2a1200]">{tr("Pay")}<ArrowRight className="size-4 rtl:rotate-180" /></span>
          </motion.a>
        ))}
      </AnimatePresence>
    </section>
  );
}
