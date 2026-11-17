"use client";
/**
 * Ctrl/⌘ + K command menu (cmdk): jump to any customer, screen or action by typing.
 * cmdk handles filtering, keyboard focus and arrow navigation; the look is Dafter's own
 * (Majorelle surface, mint accents, Darija labels, right-to-left aware).
 */
import { Command } from "cmdk";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Database, House, Plus, QrCode, Search, ShoppingBasket, Sprout, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { useLang } from "@/lib/i18n";
import { balanceOf, type LiveState } from "@/lib/live/model";
import { money } from "@/lib/money";

type Tab = "today" | "book" | "items" | "collect" | "grow" | "transactions";
export function CommandMenu({ s, onTab, onAdd, onInstant, onCustomer }: { s: LiveState; onTab: (t: Tab) => void; onAdd: (customerId?: string) => void; onInstant: () => void; onCustomer: (id: string) => void }) {
  const { t, dir } = useLang();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const run = (f: () => void) => { setOpen(false); f(); };
  const item = "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] text-ink-soft outline-none data-[selected=true]:bg-majorelle/25 data-[selected=true]:text-white";
  const group = "px-1 py-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.08em] [&_[cmdk-group-heading]]:text-ink-soft";
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={t("Search everything")} className="press fixed bottom-[calc(96px+env(safe-area-inset-bottom))] start-4 z-30 md:start-auto md:left-1/2 md:-translate-x-1/2 flex items-center gap-2 rounded-full border border-white/10 bg-[#0d0f35]/85 px-3.5 py-2.5 text-[13px] text-ink-soft shadow-[0_14px_30px_-14px_rgb(0_0_0/0.9)] backdrop-blur-xl md:bottom-6">
        <Search className="size-4" />{t("Search everything")}<kbd dir="ltr" className="hidden rounded-md border border-white/15 px-1.5 py-0.5 font-mono text-[10px] md:inline">Ctrl K</kbd>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-[80] grid place-items-start bg-[#03041a]/60 px-4 pt-[12vh] backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div dir={dir} onClick={(e) => e.stopPropagation()} initial={{ y: -12, scale: 0.97, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: -8, scale: 0.98, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 32 }}
              className="mx-auto w-full max-w-xl overflow-hidden rounded-[22px] border border-white/10 bg-[linear-gradient(180deg,#17194d_0%,#0d0f35_100%)] shadow-[0_40px_90px_-30px_rgb(0_0_0/0.95)]">
              <Command label={t("Search everything")} loop>
                <div className="flex items-center gap-2 border-b border-white/10 px-4">
                  <Search className="size-4 text-ink-soft" />
                  <Command.Input autoFocus placeholder={t("Type a customer, a screen or an action…")} className="w-full bg-transparent py-4 text-[16px] text-white !shadow-none !outline-none placeholder:text-ink-soft focus:!outline-none focus-visible:!outline-none" />
                </div>
                <Command.List className="max-h-[52vh] overflow-y-auto overscroll-contain p-2">
                  <Command.Empty className="px-3 py-6 text-center text-[13px] text-ink-soft">{t("No results")}</Command.Empty>
                  <Command.Group heading={t("Actions")} className={group}>
                    <Command.Item value={`instant qr ${t("Instant QR")}`} onSelect={() => run(onInstant)} className={item}><QrCode className="size-4 text-mint" />{t("Instant QR")}</Command.Item>
                    <Command.Item value={`add credit ${t("Add to the karné")}`} onSelect={() => run(() => onAdd())} className={item}><Plus className="size-4 text-majorelle-bright" />{t("Add to the karné")}</Command.Item>
                  </Command.Group>
                  <Command.Group heading={t("Customers")} className={group}>
                    {s.customers.map((c) => (
                      <Command.Item key={c.id} value={`${c.name} ${t(c.name)} ${c.phone}`} onSelect={() => run(() => onCustomer(c.id))} className={item}>
                        <UserRound className="size-4" /><span className="flex-1">{t(c.name)}</span><span className="tnum text-[12px]">{money(balanceOf(s, c.id), "auto")}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                  <Command.Group heading={t("Screens")} className={group}>
                    {([["today", "Today", House], ["book", "Karné", BookOpen], ["items", "My items", ShoppingBasket], ["collect", "Collect", QrCode], ["grow", "Grow", Sprout], ["transactions", "Transactions", Database]] as const).map(([id, label, Icon]) => (
                      <Command.Item key={id} value={`${label} ${t(label)}`} onSelect={() => run(() => onTab(id))} className={item}><Icon className="size-4" />{t(label)}</Command.Item>
                    ))}
                  </Command.Group>
                </Command.List>
              </Command>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
