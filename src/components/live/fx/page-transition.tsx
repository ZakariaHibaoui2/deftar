"use client";

import { AnimatePresence, motion, useReducedMotion, type Variants } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ScreenTransitionProps = {
  /** Changing this swaps the screen: the old one leaves while the new one arrives. */
  id: string | number;
  /** 1 = forward (deeper), -1 = back. Mirrored automatically when the document is right-to-left. */
  dir?: 1 | -1;
  /** Animate the very first screen too. Off by default so first paint is instant. */
  appear?: boolean;
  className?: string;
  children: ReactNode;
};

type Custom = { travel: number; fadeOnly: boolean };

const DISTANCE = 28;

const variants: Variants = {
  enter: ({ travel, fadeOnly }: Custom) =>
    fadeOnly ? { opacity: 0 } : { opacity: 0, x: travel * DISTANCE, scale: 0.985, filter: "blur(6px)" },
  center: ({ fadeOnly }: Custom) =>
    fadeOnly
      ? { opacity: 1, transition: { duration: 0.18, ease: "linear" } }
      : {
          opacity: 1,
          x: 0,
          scale: 1,
          filter: "blur(0px)",
          transition: {
            // critically damped spring, visually settled in 320 ms; springs retarget mid-flight
            x: { type: "spring", visualDuration: 0.32, bounce: 0 },
            scale: { type: "spring", visualDuration: 0.32, bounce: 0 },
            opacity: { duration: 0.22, ease: [0.16, 1, 0.3, 1] },
            filter: { duration: 0.26, ease: [0.16, 1, 0.3, 1] },
          },
          // drop the filter once settled so `position: fixed` children are not trapped by it
          transitionEnd: { filter: "none" },
        },
  exit: ({ travel, fadeOnly }: Custom) =>
    fadeOnly
      ? { opacity: 0, transition: { duration: 0.14, ease: "linear" } }
      : {
          opacity: 0,
          x: -travel * DISTANCE * 0.7,
          scale: 0.985,
          filter: "blur(4px)",
          // exits are quicker than entrances: get out of the way
          transition: { duration: 0.2, ease: [0.4, 0, 1, 1] },
        },
};

function useIsRtl(): boolean {
  const [rtl, setRtl] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setRtl((root.dir || getComputedStyle(root).direction) === "rtl");
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ["dir"] });
    return () => mo.disconnect();
  }, []);
  return rtl;
}

/**
 * Shared-axis screen transition: a short slide with blur and a touch of scale.
 * Outgoing and incoming screens overlap, so the container never collapses.
 * Reduced motion gets a plain cross-fade.
 */
export function ScreenTransition({ id, dir = 1, appear = false, className, children }: ScreenTransitionProps) {
  const fadeOnly = !!useReducedMotion();
  const rtl = useIsRtl();
  const custom: Custom = { travel: dir * (rtl ? -1 : 1), fadeOnly };

  return (
    <div className={cn("relative", className)}>
      <AnimatePresence mode="popLayout" initial={appear} custom={custom}>
        <motion.div
          key={id}
          custom={custom}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          style={{ willChange: "transform, opacity" }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export default ScreenTransition;
