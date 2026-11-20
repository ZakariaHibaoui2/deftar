"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useT } from "@/lib/i18n";
import { DotMatrix, Mascot, Symbiote } from "./fx2";

const ease = [0.22, 1, 0.36, 1] as const;
/** Set once the opening animation has played in this app launch (a tab, or one run of the installed app). */
export const LAUNCH_KEY = "dafter-launched";
const START_KEY = "dafter-launch-start";
const SPLASH_MS = 1700;
export function markLaunched() { try { sessionStorage.setItem(LAUNCH_KEY, "1"); } catch { /* private mode */ } }

/** The opening animation: Dafti waves, DEFTAR lights up, the tagline, a loading bar. */
export function SplashScreen() {
  const tr = useT();
  return (
    <motion.div key="splash" exit={{ opacity: 0, scale: 1.04, filter: "blur(8px)" }} transition={{ duration: 0.5, ease }}
      className="launch-splash app-modern fixed inset-0 z-[70] grid place-items-center overflow-hidden" role="status" aria-label={tr("Opening Deftar")}>
      <Symbiote className="opacity-90" />
      <div aria-hidden className="zellige pointer-events-none absolute inset-0 opacity-[0.05]" />
      <div className="relative flex flex-col items-center px-6 text-center">
        <motion.div initial={{ opacity: 0, y: 30, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", duration: 0.8, bounce: 0.35 }}>
          <Mascot mood="wave" size={150} />
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.6, ease }} className="mt-6">
          <DotMatrix text="DEFTAR" dot={5} gap={1.5} color="#ffd28a" animate ariaLabel="Deftar" className="text-[40px] font-bold tracking-[0.2em]" />
        </motion.div>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.6 }} className="mt-3 max-w-[280px] text-[15px] text-ink-soft">{tr("The hanout notebook, signed by both sides.")}</motion.p>
        <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 }} className="mt-8 h-1 w-28 overflow-hidden rounded-full bg-white/10">
          <motion.span className="block h-full w-1/2 rounded-full bg-gradient-to-r from-[#7a6aff] via-[#ffb020] to-[#19d3a2]" animate={{ x: ["-100%", "220%"] }} transition={{ duration: 1.1, repeat: Infinity, ease: [0.77, 0, 0.175, 1] }} />
        </motion.span>
      </div>
    </motion.div>
  );
}

/**
 * Plays the opening animation once per app launch on whichever page the app opens: phones usually open the sign-in
 * page or the customer / shop app directly, not the home page. It is in the first paint (no flash of the page
 * underneath); if it already played in this launch, a tiny script in <head> hides it before anything is drawn.
 */
export function LaunchSplash() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    let played = false;
    try { played = sessionStorage.getItem(LAUNCH_KEY) === "1"; } catch { /* ignore */ }
    if (played) { setShow(false); return; }
    // one animation per launch, even across a redirect (signed out on /m -> /login): the next page continues it from
    // where it was instead of starting over, and it counts as played once it has run its full length
    let start = Date.now();
    try {
      const prev = Number(sessionStorage.getItem(START_KEY));
      if (prev && Date.now() - prev < 4000) start = prev; else sessionStorage.setItem(START_KEY, String(start));
    } catch { /* ignore */ }
    const left = SPLASH_MS - (Date.now() - start);
    if (left < 250) { markLaunched(); setShow(false); return; }
    const t = window.setTimeout(() => { markLaunched(); setShow(false); }, left);
    return () => window.clearTimeout(t);
  }, []);
  return <AnimatePresence>{show && <SplashScreen />}</AnimatePresence>;
}

/** Runs in <head> before the first paint: hides the splash if it already played in this launch, */
// also when this page was reached by a redirect after most of the animation already ran on the previous page
export const LAUNCH_HEAD_SCRIPT = `try{var s=sessionStorage,t=+s.getItem("${START_KEY}");if(s.getItem("${LAUNCH_KEY}")==="1"||(t&&Date.now()-t>${SPLASH_MS - 250}))document.documentElement.setAttribute("data-launched","")}catch(e){}`;
