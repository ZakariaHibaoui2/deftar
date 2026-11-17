"use client";
/**
 * MascotDock: Dafti floating in the bottom end corner (logical `end`, above a bottom tab bar).
 *  - fx.react(mood, text?) -> shows the mood + a speech bubble, then returns to idle
 *  - tap -> waves and says a random tip
 *  - falls asleep after 45 s without interaction, wakes on the next tap anywhere
 *  - collapsible (remembered per device)
 * Pass `bottom` to change the offset (default "6rem" on phones, 1.5rem from md up).
 */
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { fx, type MascotMood, type ReactEvt } from "./bus";
import { Mascot } from "./mascot";
import { Companion, COMPANIONS, type CompanionId } from "./companions";

export const DAFTI_TIPS = [
  "Tap a customer to see their full tab.",
  "Scan a QR to settle a debt in seconds.",
  "Every entry is co-signed: no more arguments.",
  "Works offline. I sync when the network is back.",
  "Pay on time to grow your credit limit.",
  "Set a reminder and I will nudge your customers politely.",
  "Your notebook is backed up. Nothing gets lost.",
  "Shake the snow globe for luck!",
];
const KEY = "dafter-dafti-collapsed";
const SLEEP_AFTER = 45000;

export function MascotDock({ className = "", size = 68 }: { className?: string; size?: number }) {
  const t = useT();
  const [mood, setMood] = useState<MascotMood>("idle");
  const [msg, setMsg] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [helper, setHelper] = useState<CompanionId>("dafti");
  const [choosing, setChoosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTip = useRef(-1);
  const moodRef = useRef(mood);
  moodRef.current = mood;

  useEffect(() => { try { setCollapsed(localStorage.getItem(KEY) === "1"); const h = localStorage.getItem("dafter-helper"); if (h === "flous" || h === "aman") setHelper(h); } catch { /* ignore */ } }, []);
  const toggle = () => setCollapsed((c) => { try { localStorage.setItem(KEY, c ? "0" : "1"); } catch { /* ignore */ } return !c; });

  const show = useCallback((m: MascotMood, text?: string) => {
    clearTimeout(timer.current);
    setMood(m);
    setMsg(text ?? null);
    const ms = Math.min(6000, Math.max(2500, (text?.length ?? 0) * 55));
    timer.current = setTimeout(() => { setMood("idle"); setMsg(null); }, ms);
  }, []);

  useEffect(() => fx.on<ReactEvt>("react", (d) => show(d.mood, d.text)), [show]);
  useEffect(() => () => clearTimeout(timer.current), []);

  // doze off when nobody interacts; wake on any tap
  useEffect(() => {
    let sleepT: ReturnType<typeof setTimeout>;
    const arm = () => { clearTimeout(sleepT); sleepT = setTimeout(() => { if (moodRef.current === "idle") setMood("sleep"); }, SLEEP_AFTER); };
    const wake = () => { if (moodRef.current === "sleep") setMood("idle"); arm(); };
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", wake);
    arm();
    return () => { clearTimeout(sleepT); window.removeEventListener("pointerdown", wake); window.removeEventListener("keydown", wake); };
  }, []);

  const tap = () => {
    if (collapsed) { toggle(); show("happy"); return; }
    if (helper !== "dafti") { show("wave", COMPANIONS.find((c) => c.id === helper)!.tip); return; }
    let i = Math.floor(Math.random() * DAFTI_TIPS.length);
    if (i === lastTip.current) i = (i + 1) % DAFTI_TIPS.length;
    lastTip.current = i;
    show("wave", DAFTI_TIPS[i]);
  };

  const s = collapsed ? 40 : size;
  return (
    <div className={`companion-dock pointer-events-none fixed end-4 z-[40] bottom-[calc(6rem+env(safe-area-inset-bottom))] md:bottom-6 ${className}`}>
      <div className="relative flex flex-col items-end">
        {choosing && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="pointer-events-auto absolute bottom-full end-0 mb-3 w-[260px] rounded-3xl border border-white/15 bg-[#11132a]/95 p-3 shadow-2xl backdrop-blur-xl">
          <p className="mb-2 px-2 text-[13px] font-semibold text-white">{t("Choose your helper")}</p>
          {COMPANIONS.map((c) => <button key={c.id} onClick={() => { setHelper(c.id); setChoosing(false); try { localStorage.setItem("dafter-helper", c.id); } catch {} show("happy", c.tip); }} className={`flex w-full items-center gap-3 rounded-2xl px-2 py-1 text-start text-[12px] text-white ${helper === c.id ? "bg-white/10" : "hover:bg-white/5"}`}><Companion id={c.id} size={52} mood="wave" /><span>{t(c.name)}</span></button>)}
        </motion.div>}
        <AnimatePresence>
          {msg && !choosing && (
            <motion.div key={msg} role="status" aria-live="polite"
              initial={{ opacity: 0, y: 8, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 4, scale: 0.92 }}
              transition={{ type: "spring", stiffness: 420, damping: 28 }}
              className="pointer-events-auto absolute bottom-full end-0 mb-2 w-max max-w-[min(250px,72vw)] origin-bottom rounded-2xl rounded-ee-md border border-white/10 bg-[#1c1d2b]/95 px-3.5 py-2.5 text-[13.5px] leading-snug font-medium text-white shadow-[0_12px_40px_-8px_rgba(0,0,0,.6),0_0_0_1px_rgba(122,106,255,.15)] backdrop-blur-md"
              onClick={() => { clearTimeout(timer.current); setMsg(null); setMood("idle"); }}>
              {t(msg)}
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div className="pointer-events-auto relative" initial={{ opacity: 0, scale: 0.6, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 22, delay: 0.4 }}>
          <motion.div animate={{ width: s, height: s }} transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className={`grid place-items-center rounded-full ${collapsed ? "border border-white/10 bg-[#1c1d2b]/90 shadow-lg backdrop-blur-md" : ""}`}>
            <button type="button" onClick={tap} aria-label={collapsed ? t("Show Dafti") : t("Tap me for a tip")}><Companion id={helper} mood={mood} size={collapsed ? 34 : size} /></button>
          </motion.div>
          {!collapsed && (
            <button type="button" onClick={() => setChoosing((v) => !v)} aria-expanded={choosing} aria-label={t("Choose your helper")} className="absolute -top-1 -end-1 grid size-7 place-items-center rounded-full border border-mint/25 bg-[#101b2c] text-mint shadow-lg"><span aria-hidden>✦</span></button>
          )}
          {!collapsed && (
            <button type="button" onClick={toggle} aria-label={t("Hide Dafti")} data-fx-off
              className="absolute -top-1 -start-1 grid size-6 place-items-center rounded-full border border-white/10 bg-[#1c1d2b]/90 text-[#9b9fb4] shadow backdrop-blur-md transition-colors hover:text-white">
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d="M2 2 L8 8 M8 2 L2 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </button>
          )}
        </motion.div>
      </div>
    </div>
  );
}
export default MascotDock;
