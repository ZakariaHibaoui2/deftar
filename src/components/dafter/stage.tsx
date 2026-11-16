"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { STEPS, useDafter } from "@/lib/dafter/store";
import { Console } from "./console";
import { CustomerApp } from "./customer-app";
import { MerchantApp } from "./merchant-app";
import { Phone, Wordmark } from "./ui";

const ease = [0.16, 1, 0.3, 1] as const;

export function Stage() {
  const { s, next, prev, goTo } = useDafter();
  const [auto, setAuto] = useState(false);
  const [pane, setPane] = useState<"merchant" | "customer" | "console">("merchant");
  const actor = STEPS[s.step].actor;

  // keyboard: → / space / PageDown next, ← / PageUp prev, R reset, P autoplay (PageUp/Down = presentation clickers)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      // Keep native control activation and widget navigation inside the apps.
      if (e.key === " " && target?.closest('button, a[href], summary, [role="button"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"]')) return;
      if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && target?.closest('[role="tablist"], [role="slider"], [role="spinbutton"], [role="menu"], [role="listbox"]')) return;
      const key = e.key.toLowerCase();
      if (!["arrowright", "arrowleft", "pagedown", "pageup", " ", "r", "p"].includes(key)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") {
        next();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") prev();
      else if (key === "r") goTo(0);
      else if (key === "p") setAuto((a) => !a);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, goTo]);

  const playing = auto && s.step < STEPS.length - 1;
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(next, s.step === 0 ? 5000 : 9000);
    return () => clearTimeout(id);
  }, [playing, s.step, next]);

  // follow the action on small screens (adjust state during render when the actor changes)
  const [seenActor, setSeenActor] = useState(actor);
  if (actor !== seenActor) {
    setSeenActor(actor);
    if (actor === "merchant" || actor === "customer") setPane(actor);
    else if (actor === "network") setPane("console");
  }

  return (
    <div dir="ltr" lang="en" className="flex h-dvh min-h-[640px] flex-col overflow-hidden">
      <header className="flex items-center gap-4 px-6 pb-2 pt-4">
        <Wordmark />
        <span className="hidden h-5 w-px bg-ink-800 md:block" />
        <p className="hidden text-[13px] text-ink-500 md:block">The hanout credit notebook, made bankable</p>
        <p className="ml-auto hidden text-[12px] text-ink-500 sm:block">
          Interactive prototype · <span className="text-ink-300">HPS ImpactPay Africa 2026</span>
        </p>
      </header>

      {/* small-screen pane switcher */}
      <div className="mx-4 mt-1 grid grid-cols-3 rounded-xl bg-ink-900 p-1 text-[12px] font-medium xl:hidden">
        {(["merchant", "customer", "console"] as const).map((p) => (
          <button
            key={p}
            onClick={() => setPane(p)}
            className={cn("rounded-lg py-1.5 capitalize transition-colors", pane === p ? "bg-ink-800 text-ink-100" : "text-ink-500")}
          >
            {p === "merchant" ? "Ahmed · shop" : p === "customer" ? "Fatima · customer" : "Network"}
          </button>
        ))}
      </div>

      <main className="relative grid min-h-0 flex-1 grid-cols-1 gap-5 px-4 pb-3 pt-3 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,1.9fr)] xl:px-6">
        <div className={cn("min-h-0", pane !== "merchant" && "hidden xl:block")}>
          <Phone label="Ahmed" sub="hanout owner · Fès" online={s.online} active={actor === "merchant" || actor === "all"}>
            <MerchantApp />
          </Phone>
        </div>
        <div className={cn("min-h-0", pane !== "customer" && "hidden xl:block")}>
          <Phone label="Fatima" sub="customer" active={actor === "customer" || actor === "all"}>
            <CustomerApp />
          </Phone>
        </div>
        <div className={cn("flex min-h-0 flex-col gap-3", pane !== "console" && "hidden xl:flex")}>
          <div className="flex items-baseline justify-center gap-2 xl:justify-start">
            <span className={cn("size-1.5 translate-y-[-2px] rounded-full transition-colors duration-500", actor === "network" || actor === "all" ? "bg-saffron" : "bg-ink-700")} />
            <span className="text-[13px] font-medium text-ink-100">Network</span>
            <span className="text-[13px] text-ink-500">risk, ops and impact</span>
          </div>
          <div className={cn("min-h-0 flex-1 rounded-[22px] transition-shadow duration-700", (actor === "network") && "shadow-[0_0_0_1.5px_oklch(0.68_0.17_274/0.45),0_30px_70px_-30px_oklch(0.52_0.21_274/0.5)]")}>
            <Console />
          </div>
        </div>

        <AnimatePresence>{s.step === 0 && <Karne onStart={() => goTo(1)} />}</AnimatePresence>
      </main>

      <Director auto={playing} setAuto={setAuto} />
    </div>
  );
}

/* --------------------------- Director bar -------------------------- */

function Director({ auto, setAuto }: { auto: boolean; setAuto: (f: (a: boolean) => boolean) => void }) {
  const { s, next, prev, goTo } = useDafter();
  const step = STEPS[s.step];
  return (
    <footer className="relative z-30 border-t border-ink-800 bg-ink-950/90 px-4 pb-4 pt-3 backdrop-blur md:px-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:gap-6">
        <div className="min-w-0 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step.id}
              initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
              transition={{ duration: 0.4, ease }}
            >
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h1 className="font-serif text-[24px] md:text-[30px] leading-none tracking-[-0.01em] text-ink-100">{step.title}</h1>
                {step.darija && <span className="hidden font-serif text-[18px] md:inline italic text-saffron">{step.darija}</span>}
                <span className="rounded-full border border-ink-700 px-2.5 py-0.5 text-[11px] font-medium text-ink-300">{step.pillar}</span>
              </div>
              <p className="mt-1.5 line-clamp-3 max-w-[92ch] text-[13px] leading-snug text-ink-300 text-pretty md:line-clamp-none md:text-[14px]">{step.caption}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <IconBtn label="Restart (R)" className="hidden md:grid" onClick={() => goTo(0)}>
            <RotateCcw className="size-4" />
          </IconBtn>
          <IconBtn label={auto ? "Pause autoplay (P)" : "Autoplay (P)"} onClick={() => setAuto((a) => !a)}>
            {auto ? <Pause className="size-4" /> : <Play className="size-4" />}
          </IconBtn>
          <IconBtn label="Previous (←)" onClick={prev} disabled={s.step === 0}>
            <ArrowLeft className="size-4" />
          </IconBtn>
          <button
            onClick={next}
            disabled={s.step === STEPS.length - 1}
            className="ml-auto flex h-11 min-w-0 items-center gap-2 rounded-full bg-majorelle pl-5 pr-4 text-[14px] font-semibold text-white transition-[transform,background-color] duration-200 hover:bg-[oklch(0.56_0.21_274)] active:scale-[0.97] disabled:opacity-40"
          >
            <span className="truncate">{s.step === STEPS.length - 1 ? "End of demo" : `Next: ${STEPS[s.step + 1].title}`}</span>
            <ArrowRight className="size-4" />
          </button>
        </div>
      </div>
      <ol className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))` }}>
        {STEPS.map((st, i) => (
          <li key={st.id}>
            <button onClick={() => goTo(i)} className="group block w-full text-left" aria-label={`Step ${i + 1}: ${st.title}`} aria-current={i === s.step ? "step" : undefined}>
              <span className="block h-[3px] overflow-hidden rounded-full bg-ink-800">
                <motion.span
                  className="block h-full rounded-full bg-majorelle-bright"
                  animate={{ width: i < s.step ? "100%" : i === s.step ? "100%" : "0%", opacity: i === s.step ? 1 : 0.55 }}
                  transition={{ duration: 0.5, ease }}
                />
              </span>
              <span
                className={cn(
                  "mt-1.5 hidden truncate text-[11px] md:block transition-colors duration-200",
                  i === s.step ? "text-ink-100" : "text-ink-500 group-hover:text-ink-300",
                )}
              >
                {st.title}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </footer>
  );
}

function IconBtn({ children, label, onClick, disabled, className }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cn("grid size-11 shrink-0 place-items-center rounded-full border border-ink-800 text-ink-300 transition-colors duration-200 hover:border-ink-700 hover:text-ink-100 disabled:opacity-30", className)}
    >
      {children}
    </button>
  );
}

/* ------------------------- The paper karné ------------------------- */

const LINES: { name: string; amt: string; note: string; struck?: boolean; flag?: string }[] = [
  { name: "Fatima", amt: "86,5", note: "zit + sukkar" },
  { name: "Youssef", amt: "1240", note: "?? (since Ramadan)", flag: "Disputed" },
  { name: "Mme Benali", amt: "64,5", note: "atay, sukkar" },
  { name: "Hamza", amt: "120", note: "khobz, halib", struck: true },
  { name: "Khadija", amt: "86", note: "", flag: "Page torn" },
  { name: "Omar", amt: "150", note: "khlass", struck: true },
];

function Karne({ onStart }: { onStart: () => void }) {
  return (
    <motion.div
      className="absolute inset-0 z-20 grid grid-cols-1 items-center gap-10 overflow-y-auto bg-ink-950 px-6 py-6 lg:grid-cols-[1fr_minmax(0,560px)] lg:px-16"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.7, ease, delay: 0.25 } }}
    >
      <motion.div exit={{ opacity: 0, y: -16, transition: { duration: 0.35 } }} className="max-w-[620px]">
        <h2 className="font-serif text-[clamp(44px,5.6vw,88px)] leading-[0.95] tracking-[-0.02em] text-ink-100 text-balance">
          Every hanout keeps a notebook. <span className="italic text-saffron">No bank can read it.</span>
        </h2>
        <p className="mt-6 max-w-[54ch] text-[16px] leading-relaxed text-ink-300 text-pretty">
          Across Morocco, neighbourhood shops lend groceries on trust and write it down in a paper <em>karné</em>. That
          is millions of dirhams of real credit, repaid every month, that never turns into a credit history for the shop or the family.
        </p>
        <ul className="mt-7 space-y-2.5 text-[14px] text-ink-300">
          <li className="flex gap-3">
            <span className="tnum w-14 shrink-0 font-semibold text-ink-100">56%</span>
            of Moroccan adults have no formal account (World Bank Findex 2021)
          </li>
          <li className="flex gap-3">
            <span className="tnum w-14 shrink-0 font-semibold text-ink-100">0</span>
            lines of shop credit ever reach a credit bureau
          </li>
          <li className="flex gap-3">
            <span className="tnum w-14 shrink-0 font-semibold text-ink-100">1</span>
            notebook, no copy: lose it and the debt is gone
          </li>
        </ul>
        <button
          onClick={onStart}
          className="cue mt-9 flex h-14 items-center gap-3 rounded-full bg-majorelle pl-7 pr-5 text-[16px] font-semibold text-white transition-transform duration-200 active:scale-[0.97]"
        >
          Turn the karné into Dafter <ArrowRight className="size-5" />
        </button>
        <p className="mt-3 text-[12px] text-ink-500">Presenter: → or Space to advance, ← back, P autoplay, R restart</p>
      </motion.div>

      <motion.div
        initial={{ rotate: -3, y: 30, opacity: 0 }}
        animate={{ rotate: -2.2, y: 0, opacity: 1 }}
        exit={{ scale: 0.35, rotate: 6, x: -380, y: 120, opacity: 0, filter: "blur(10px)", transition: { duration: 0.8, ease } }}
        transition={{ duration: 1, ease }}
        className="relative mx-auto hidden w-full max-w-[540px] lg:block"
      >
        <div className="ruled relative rounded-[6px] px-10 pb-12 pt-[46px] shadow-[0_40px_80px_-30px_oklch(0_0_0/0.8),0_2px_0_oklch(0.85_0.03_88)]">
          <div className="pointer-events-none absolute -left-3 top-0 bottom-0 flex flex-col justify-around">
            {Array.from({ length: 9 }).map((_, i) => (
              <span key={i} className="size-5 rounded-full bg-ink-950 shadow-[inset_0_2px_3px_oklch(0_0_0/0.6)]" />
            ))}
          </div>
          <p className="pl-[34px] font-hand text-[30px] leading-[34px] text-[oklch(0.35_0.12_255)]">Karné · Novembre</p>
          {LINES.map((l, i) => (
            <motion.div
              key={l.name}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5 + i * 0.12, duration: 0.4 }}
              className="relative flex h-[34px] items-end gap-3 pl-[34px] font-hand text-[25px] leading-[30px] text-[oklch(0.33_0.12_255)]"
            >
              <span className={cn("w-[130px]", l.struck && "line-through decoration-[oklch(0.35_0.12_255)]/70")}>{l.name}</span>
              <span className={cn("w-[70px] text-right", l.struck && "line-through")}>{l.amt}</span>
              <span className="truncate text-[21px] opacity-80">{l.note}</span>
              {l.flag && (
                <motion.span
                  initial={{ scale: 1.4, opacity: 0, rotate: -14 }}
                  animate={{ scale: 1, opacity: 1, rotate: -8 }}
                  transition={{ delay: 1.4 + i * 0.15, type: "spring", stiffness: 300, damping: 14 }}
                  className="absolute right-0 top-1 rounded-[4px] border-2 border-stamp px-2 py-0.5 font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-stamp"
                >
                  {l.flag}
                </motion.span>
              )}
            </motion.div>
          ))}
          <div className="h-[34px]" />
          <div className="flex h-[34px] items-end gap-3 pl-[34px] font-hand text-[25px] text-[oklch(0.33_0.12_255)]">
            <span className="w-[130px]">Total?</span>
            <span className="w-[70px] text-right">2 3??</span>
          </div>
          <span className="absolute bottom-10 right-12 size-24 rounded-full bg-[oklch(0.6_0.08_60/0.12)] blur-[2px]" />
          <motion.span
            initial={{ scale: 1.5, opacity: 0, rotate: 4 }}
            animate={{ scale: 1, opacity: 1, rotate: 9 }}
            transition={{ delay: 2.4, type: "spring", stiffness: 260, damping: 14 }}
            className="absolute -right-4 bottom-6 rounded-[6px] border-[2.5px] border-stamp bg-[oklch(0.955_0.03_88)] px-3 py-1.5 font-sans text-[12px] font-bold uppercase tracking-[0.1em] text-stamp"
          >
            Invisible to banks
          </motion.span>
        </div>
      </motion.div>
    </motion.div>
  );
}
