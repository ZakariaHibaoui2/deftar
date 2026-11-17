"use client";
/**
 * /demo: the judges' stage. Three real apps side by side (shop phone, customer phone, network console)
 * plus an AUTOPILOT that plays the whole story through the same live API every device uses:
 *   credit by voice → co-signed by PIN → tab repaid by QR → instant-QR purchase → SIM-swap blocked → financing.
 * Dafti narrates each step (Darija / French / English). Space = play/pause, → = next step, R = reset.
 * Nothing is faked on screen: every step is a real action, so every frame updates live.
 */
import { AnimatePresence, motion } from "motion/react";
import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LangSwitch, useLang, useT } from "@/lib/i18n";
import { newId, useLive } from "@/lib/live/client";
import { pendingOf, balanceOf } from "@/lib/live/model";
import { cn } from "@/lib/utils";
import { DemoWall } from "./demo-wall";
import { Character } from "./fx2";
import { useBaseUrl } from "./use-base-url";
import { MEDIA } from "./media";

type Step = { id: string; who: "shop" | "customer" | "ops"; title: string; say: string; run: (ctx: Ctx) => Promise<string | null>; hold: number };
type Ctx = { send: ReturnType<typeof useLive>["send"]; live: ReturnType<typeof useLive> };

const FATIMA = "c-fatima";
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const STEPS: Step[] = [
  {
    id: "credit", who: "shop", hold: 5200, title: "Ahmed records a credit by voice",
    say: "“Zid l Fatima: milk, bread and tea.” The shop says it, Dafter writes the receipt line by line.",
    run: async ({ send }) => {
      const r = await send({ type: "addCredit", id: newId("e"), customerId: FATIMA, amount: 0, source: "voice", lines: [{ name: "Milk 1L", qty: 2, price: 7 }, { name: "Bread", qty: 4, price: 1.5 }, { name: "Tea 200g", qty: 1, price: 15 }] });
      return r.ok ? null : r.error ?? "error";
    },
  },
  {
    id: "sign", who: "customer", hold: 5200, title: "Fatima checks and co-signs on her phone",
    say: "Fatima sees the exact items and signs with her PIN. No signature, no debt: no more arguments.",
    run: async ({ send, live }) => {
      await wait(400);
      const s = live.state;
      const e = s ? pendingOf(s, FATIMA)[0] : undefined;
      if (!e) return "Nothing to sign";
      const r = await send({ type: "sign", entryId: e.id, method: "pin", pin: "1234" });
      return r.ok ? null : r.error ?? "error";
    },
  },
  {
    id: "pay", who: "customer", hold: 5200, title: "She repays part of her tab by QR",
    say: "Any Moroccan bank card through the HPS switch. The shop is paid instantly, the karné updates on both phones.",
    run: async ({ send, live }) => {
      const owed = live.state ? balanceOf(live.state, FATIMA) : 0;
      const amount = Math.max(1, Math.min(100, Math.round(owed)));
      const r = await send({ type: "pay", id: newId("p"), customerId: FATIMA, amount, method: "qr" });
      return r.ok ? null : r.error ?? "error";
    },
  },
  {
    id: "instant", who: "shop", hold: 5600, title: "Instant QR: pay now, no credit",
    say: "A neighbour buys sugar and oil and pays on the spot. A one-time QR is made for this basket only, valid 10 minutes.",
    run: async ({ send }) => {
      const id = newId("co");
      const a = await send({ type: "createCheckout", id, lines: [{ name: "Sugar 2kg", qty: 1, price: 14 }, { name: "Olive oil 1L", qty: 1, price: 72.5 }] });
      if (!a.ok) return a.error ?? "error";
      await wait(1600);
      const b = await send({ type: "payCheckout", checkoutId: id, customerId: FATIMA, method: "qr" });
      return b.ok ? null : b.error ?? "error";
    },
  },
  {
    id: "fraud", who: "ops", hold: 6000, title: "A SIM-swap attack is blocked live",
    say: "Someone swapped Fatima's SIM and tries to empty her wallet from Tanger. The AI scores it 0.94 and blocks it. 0 DH moved.",
    run: async ({ send }) => {
      const r = await send({ type: "simulateFraud", id: newId("fa"), customerId: FATIMA, amount: 2400 });
      return r.ok ? null : r.error ?? "error";
    },
  },
  {
    id: "grow", who: "shop", hold: 6000, title: "The notebook becomes credit",
    say: "Every signed line builds Ahmed's Dafter Score. Above 650, a partner bank finances his stock: the paper karné becomes a credit history.",
    run: async ({ send, live }) => {
      if (live.state?.offer && live.state.offer.status !== "accepted") { const r = await send({ type: "acceptOffer" }); return r.ok ? null : r.error ?? "error"; }
      return null;
    },
  },
];

export function DemoStage() {
  const t = useT();
  const { lang } = useLang();
  const live = useLive();
  const { base } = useBaseUrl();
  const [ready, setReady] = useState(false);
  const [i, setI] = useState(-1);          // current step (-1 = not started)
  const [playing, setPlaying] = useState(false);
  const [err, setErr] = useState("");
  const busy = useRef(false);

  // judges' device: one session holding shop + customer + admin
  useEffect(() => { fetch("/api/auth/demo-wall", { method: "POST" }).finally(() => setReady(true)); }, []);

  // live data changes on every event; read it through refs so the step timer is not reset by updates
  const liveRef = useRef(live); liveRef.current = live;
  const tRef = useRef(t); tRef.current = t;
  const runStep = useCallback(async (k: number) => {
    if (busy.current || k >= STEPS.length) return;
    busy.current = true; setErr(""); setI(k);
    const ctx: Ctx = { send: (a) => liveRef.current.send(a), get live() { return liveRef.current; } };
    const e = await STEPS[k].run(ctx);
    if (e) setErr(tRef.current(e));
    busy.current = false;
  }, []);

  // autopilot: advance after each step's hold time
  useEffect(() => {
    if (!playing || i >= STEPS.length - 1) { if (i >= STEPS.length - 1) setPlaying(false); return; }
    const id = window.setTimeout(() => runStep(i + 1), i < 0 ? 300 : STEPS[i].hold);
    return () => window.clearTimeout(id);
  }, [playing, i, runStep]);

  const reset = useCallback(async () => {
    setPlaying(false); setI(-1); setErr("");
    await liveRef.current.send({ type: "reset" });
  }, []);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea")) return;
      if (e.code === "Space") { e.preventDefault(); setPlaying((p) => !p); }
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); runStep(i + 1); }
      else if (e.key.toLowerCase() === "r") reset();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [i, runStep, reset]);

  const step = i >= 0 ? STEPS[i] : null;
  const done = i === STEPS.length - 1 && !busy.current;
  const who = step?.who === "customer" ? "flous" : step?.who === "ops" ? "aman" : "dafti";

  return (
    <div className="app-modern relative min-h-dvh px-4 py-5 text-ink sm:px-8">
      <img src={MEDIA.consoleBg} alt="" aria-hidden className="pointer-events-none fixed inset-0 -z-10 size-full object-cover opacity-25" />
      <header className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-[family-name:var(--font-instrument)] text-[30px] italic leading-none">dafter</span>
          <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-soft">{t("Live demo")}</span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={reset} className="press flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-2 text-[13px] font-medium text-ink-soft hover:text-ink"><RotateCcw className="size-3.5" />{t("Reset")}</button>
          <button onClick={() => runStep(i + 1)} disabled={i >= STEPS.length - 1 || !ready} className="press flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-2 text-[13px] font-medium disabled:opacity-40"><SkipForward className="size-3.5 rtl:-scale-x-100" />{t("Next step")}</button>
          <button onClick={() => (done ? reset().then(() => setPlaying(true)) : setPlaying((p) => !p))} disabled={!ready} className="press flex items-center gap-2 rounded-full bg-gradient-to-b from-[#7d6dff] to-[#4a39f2] px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_12px_28px_-10px_rgb(91_75_255/0.9)] disabled:opacity-50">
            {playing ? <Pause className="size-4" /> : <Play className="size-4" />}{playing ? t("Pause") : done ? t("Play again") : t("Play the story")}
          </button>
          <LangSwitch />
        </div>
      </header>

      {/* narrator */}
      <section className="mx-auto mt-5 flex max-w-[1500px] items-center gap-4 overflow-hidden rounded-[26px] border border-white/10 bg-[#0d0f35]/80 p-4 backdrop-blur-xl sm:p-5">
        <div className="shrink-0"><Character id={who} size={96} mood={err ? "sad" : step ? (step.id === "fraud" ? "wow" : "happy") : "wave"} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {STEPS.map((s, k) => <span key={s.id} className={cn("h-1.5 flex-1 rounded-full transition-colors duration-500", k < i ? "bg-mint" : k === i ? "bg-majorelle-bright" : "bg-white/10")} />)}
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={step?.id ?? "intro"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }} className="mt-3">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-majorelle-bright">{step ? `${i + 1} / ${STEPS.length}` : t("Live demo")}</p>
              <h1 className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.03em] sm:text-[28px]">{t(step?.title ?? "One karné, three apps, live.")}</h1>
              <p className="mt-1.5 max-w-[900px] text-[14px] leading-relaxed text-ink-soft sm:text-[15px]">{t(step?.say ?? "Press Play: every step below is a real action, and all three apps update together.")}</p>
              {err && <p role="alert" className="mt-2 text-[13px] text-stamp-deep">{err}</p>}
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      <div className="mx-auto mt-6 max-w-[1500px]">{ready && base ? <DemoWall base={base} key={lang} hideSteps /> : <div className="h-[60vh] animate-pulse rounded-[26px] bg-white/[0.03]" />}</div>
      <p className="mx-auto mt-4 max-w-[1500px] text-center text-[12px] text-ink-soft">{t("Space: play / pause · →: next step · R: reset")}</p>
    </div>
  );
}
