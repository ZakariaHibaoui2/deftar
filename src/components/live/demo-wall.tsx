"use client";

import { useT, useLang } from "@/lib/i18n";

import { AnimatePresence, motion } from "motion/react";
import { Check, Maximize2, QrCode, RotateCcw, Smartphone, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useLive } from "@/lib/live/client";
import { RealQR } from "./kit";

const ease = [0.16, 1, 0.3, 1] as const;

/* ---------------------------- Device frames ---------------------------- */

/** Renders `src` at a real device size, scaled to whatever width the parent gives it. */
function Scaled({ src, w, h, title }: { src: string; w: number; h: number; title: string }) {
  const tr = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.6);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setK(e.contentRect.width / w));
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  return (
    <div ref={ref} className="relative w-full overflow-hidden" style={{ height: h * k }}>
      <iframe
        src={src}
        title={tr(title)}
        style={{ width: w, height: h, transform: `scale(${k})`, transformOrigin: "0 0" }}
        className="absolute left-0 top-0 border-0 bg-paper"
        allow="microphone; publickey-credentials-get; publickey-credentials-create"
      />
    </div>
  );
}

function Phone({ src, title, active }: { src: string; title: string; active: boolean }) {
  const tr = useT();
  return (
    <div
      className={cn(
        "rounded-[44px] bg-[oklch(0.12_0.01_272)] p-[9px] transition-shadow duration-700",
        active ? "shadow-[0_0_0_2px_oklch(0.68_0.17_274/0.8),0_40px_90px_-30px_oklch(0.52_0.21_274/0.75)]" : "shadow-[0_0_0_1.5px_oklch(0.32_0.02_272),0_40px_80px_-36px_oklch(0_0_0/0.9)]",
      )}
    >
      <div className="relative overflow-hidden rounded-[36px] bg-paper">
        <div dir="ltr" aria-hidden className="relative flex h-9 items-center justify-between px-6 text-[11px] font-semibold text-ink">
          <span className="tnum">9:41</span>
          <span className="absolute left-1/2 top-2 h-[22px] w-[30%] -translate-x-1/2 rounded-full bg-black" />
          <span className="flex items-center gap-1">
            <span className="flex items-end gap-[1.5px]">{[4, 6, 8, 10].map((h) => <span key={h} style={{ height: h }} className="w-[2.5px] rounded-[1px] bg-ink" />)}</span>
            <span className="ms-1 h-[9px] w-[18px] rounded-[3px] border border-ink/60 p-[1px]"><span className="block h-full w-[70%] rounded-[1px] bg-ink" /></span>
          </span>
        </div>
        <Scaled src={src} w={390} h={800} title={tr(title)} />
      </div>
    </div>
  );
}

function Laptop({ src, title, url, active }: { src: string; title: string; url: string; active: boolean }) {
  const tr = useT();
  return (
    <div className={cn("rounded-[18px] bg-ink-900 transition-shadow duration-700", active ? "shadow-[0_0_0_2px_oklch(0.68_0.17_274/0.8),0_40px_90px_-30px_oklch(0.52_0.21_274/0.6)]" : "shadow-[0_0_0_1.5px_oklch(0.32_0.02_272),0_40px_80px_-36px_oklch(0_0_0/0.9)]")}>
      <div className="flex items-center gap-2 border-b border-ink-800 px-3 py-2.5">
        <span className="flex gap-1.5" aria-hidden>{["bg-stamp", "bg-saffron", "bg-mint"].map((c) => <span key={c} className={cn("size-2.5 rounded-full opacity-80", c)} />)}</span>
        <span className="mx-auto truncate rounded-md bg-ink-950 px-3 py-1 font-mono text-[11px] text-ink-500">{url}</span>
      </div>
      <div className="overflow-hidden rounded-b-[18px]"><Scaled src={src} w={1280} h={860} title={tr(title)} /></div>
    </div>
  );
}

/* ------------------------------ Walkthrough ----------------------------- */

type StepDef = { id: string; who: "shop" | "customer" | "ops"; title: string; how: string; done: (t: { type: string; ok: boolean; summary: string }) => boolean };

const STEPS: StepDef[] = [
  { id: "credit", who: "shop", title: "Ahmed records a credit", how: "Shop phone → Add to the karné → pick Fatima, type an amount, send.", done: (e) => e.ok && e.type === "addCredit" },
  { id: "sign", who: "customer", title: "Fatima co-signs it", how: "Customer phone → the request pops up → sign with PIN 1234 or SMS.", done: (e) => e.ok && e.type === "sign" },
  { id: "pay", who: "customer", title: "Fatima pays her tab", how: "Customer phone → Pay my tab → any amount → Pay.", done: (e) => e.ok && e.type === "pay" },
  { id: "fraud", who: "ops", title: "A SIM-swap attack is stopped", how: "Console → Risk → Launch attack. Watch Fatima's phone get the alert.", done: (e) => e.ok && e.type === "simulateFraud" },
];

/* --------------------------------- Wall --------------------------------- */

export function DemoWall({ base, hideSteps = false }: { base: string; hideSteps?: boolean }) {
  const { lang } = useLang();
  const localized = (path: string) => `${path}${path.includes("?") ? "&" : "?"}lang=${lang}`;
  const tr = useT();
  const live = useLive();
  const [from, setFrom] = useState<number | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [focus, setFocus] = useState<"shop" | "customer" | "ops" | null>(null);
  const [epoch, setEpoch] = useState(0);

  // the walkthrough only counts what happens after this page opened (or after a restart)
  const maxSeq = live.events.at(-1)?.seq ?? 0;
  useEffect(() => { if (from === null && live.state) setFrom(maxSeq); }, [from, live.state, maxSeq]);
  const after = useMemo(() => live.events.filter((e) => from !== null && e.seq > from), [live.events, from]);
  const done = STEPS.map((s) => after.some(s.done));
  const current = done.indexOf(false);
  const activeWho = current === -1 ? null : STEPS[current].who;

  const restart = async () => {
    if (!window.confirm("Reset the demo data on every device and restart the walkthrough?")) return;
    await live.send({ type: "reset" });
    setFrom(null);
    setEpoch((n) => n + 1); // reload every frame so no stale sheet survives
  };

  const devices = [
    { id: "shop" as const, label: "Shop app", who: "Ahmed · hanout owner", path: "/m?demo=1" },
    { id: "customer" as const, label: "Customer app", who: "Fatima · neighbour", path: "/c?as=c-fatima" },
    { id: "ops" as const, label: "Network console", who: "Dafter · HPS operations", path: "/ops?demo=1" },
  ];

  return (
    <div>
      {/* walkthrough */}
      {!hideSteps && <section className="rounded-[26px] border border-white/10 bg-ink-900/70 p-5 backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold">{tr("Try it in 4 steps")}</h2>
            <p className="text-[13px] text-ink-300">{tr("Everything below is the real app. Each step ticks itself when it really happens.")}</p>
          </div>
          <button onClick={restart} className="flex items-center gap-2 rounded-full border border-white/10 px-3.5 py-2 text-[13px] font-medium text-ink-300 hover:text-ink-100"><RotateCcw className="size-3.5" />  {tr("Restart demo")}</button>
        </div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((s, i) => {
            const isDone = done[i];
            const isNow = i === current;
            return (
              <li key={s.id} className={cn("relative rounded-2xl border p-3.5 transition-colors duration-500", isDone ? "border-mint/30 bg-mint/10" : isNow ? "border-majorelle-bright/60 bg-majorelle/15" : "border-white/8 bg-white/[0.03]")}>
                <div className="flex items-center gap-2.5">
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-bold", isDone ? "bg-mint text-ink" : isNow ? "bg-majorelle-bright text-white" : "bg-ink-800 text-ink-300")}>
                    <AnimatePresence mode="wait" initial={false}>
                      {isDone ? <motion.span key="d" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 20 }}><Check className="size-4" strokeWidth={3} /></motion.span> : <motion.span key="n">{i + 1}</motion.span>}
                    </AnimatePresence>
                  </span>
                  <p className="text-[14px] font-semibold text-ink-100">{tr(s.title)}</p>
                </div>
                <p className="mt-2 text-[12.5px] leading-snug text-ink-300">{tr(s.how)}</p>
                {isNow && <span className="absolute end-3 top-3 size-2 animate-pulse rounded-full bg-majorelle-bright" aria-label={tr("Current step")} />}
              </li>
            );
          })}
        </ol>
        <AnimatePresence>
          {current === -1 && (
            <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease }} className="mt-3 rounded-xl bg-mint/15 px-4 py-2.5 text-[14px] text-[oklch(0.85_0.1_165)]">{tr("Full loop done: credit recorded, co-signed, paid, and an attack stopped. All live, across three apps.")}</motion.p>
          )}
        </AnimatePresence>
      </section>}

      {/* device wall */}
      <div className={cn("grid items-start gap-6 lg:grid-cols-[minmax(0,0.62fr)_minmax(0,0.62fr)_minmax(0,1.6fr)]", !hideSteps && "mt-6")}>
        {devices.map((d) => {
          const url = `${base}${localized(d.path)}`;
          return (
            <figure key={d.id} className="min-w-0">
              <figcaption className="mb-3 flex items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-[14px] font-semibold text-ink-100">
                    <span className={cn("size-1.5 rounded-full transition-colors", activeWho === d.id ? "animate-pulse bg-saffron" : "bg-ink-700")} />{tr(d.label)}
                  </span>
                  <span className="block truncate text-[12px] text-ink-500">{tr(d.who)}</span>
                </span>
                <span className="flex shrink-0 gap-1">
                  <button onClick={() => setQr(url)} aria-label={tr("Open the {v0} on your phone", { v0: d.label })} className="grid size-8 place-items-center rounded-full border border-white/10 text-ink-300 hover:text-ink-100"><QrCode className="size-4" /></button>
                  <button onClick={() => setFocus(d.id)} aria-label={tr("Enlarge the {v0}", { v0: d.label })} className="grid size-8 place-items-center rounded-full border border-white/10 text-ink-300 hover:text-ink-100"><Maximize2 className="size-3.5" /></button>
                </span>
              </figcaption>
              <div key={`${d.id}-${epoch}`}>{d.id === "ops" ? <Laptop src={localized(d.path)} title={tr(d.label)} url={url.replace(/^https?:\/\//, "")} active={activeWho === d.id} /> : <Phone src={localized(d.path)} title={tr(d.label)} active={activeWho === d.id} />}</div>
            </figure>
          );
        })}
      </div>

      {/* QR: open on your own phone */}
      <Overlay open={!!qr} onClose={() => setQr(null)}>
        <div className="flex flex-col items-center text-center">
          <Smartphone className="size-6 text-majorelle-bright" />
          <p className="mt-2 text-[18px] font-semibold">{tr("Open it on your phone")}</p>
          <p className="mt-1 max-w-xs text-[13px] text-ink-300">{tr("Point the camera at the code. Your phone joins the same live demo.")}</p>
          <div className="mt-5 rounded-2xl bg-paper-2 p-4">{qr && <RealQR value={qr} size={240} />}</div>
          <p className="mt-3 break-all font-mono text-[11px] text-ink-500">{qr}</p>
        </div>
      </Overlay>

      {/* enlarge one device */}
      <Overlay open={!!focus} onClose={() => setFocus(null)} wide={focus === "ops"}>
        {focus && (
          <div className={cn("mx-auto", focus === "ops" ? "w-full" : "w-[min(400px,80vw)]")}>
            {focus === "ops" ? <Laptop src={localized("/ops?demo=1")} title={tr("Network console")} url={`${base.replace(/^https?:\/\//, "")}/ops`} active={false} /> : <Phone src={localized(focus === "shop" ? "/m?demo=1" : "/c?as=c-fatima")} title={focus} active={false} />}
          </div>
        )}
      </Overlay>
    </div>
  );
}

function Overlay({ open, onClose, children, wide }: { open: boolean; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const tr = useT();
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div role="dialog" aria-modal="true" className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-ink-950/80 p-4 backdrop-blur-md" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div initial={{ scale: 0.96, y: 10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, opacity: 0 }} transition={{ duration: 0.35, ease }} onClick={(e) => e.stopPropagation()} className={cn("relative w-full rounded-[28px] border border-white/10 bg-ink-900 p-6 text-ink-100", wide ? "max-w-6xl" : "max-w-md")}>
            <button onClick={onClose} aria-label={tr("Close")} className="absolute end-4 top-4 grid size-9 place-items-center rounded-full text-ink-300 hover:bg-ink-800"><X className="size-4" /></button>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
