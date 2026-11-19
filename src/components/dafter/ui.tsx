"use client";

import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion } from "motion/react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

/* Logo: a notebook whose last ruled line becomes a tick */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="5" y="3.5" width="22" height="25" rx="5" fill="currentColor" opacity="0.14" />
      <rect x="5" y="3.5" width="22" height="25" rx="5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 3.5v25" stroke="currentColor" strokeWidth="1.8" />
      <path d="M14 11h8M14 15.5h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M14 21l2.4 2.4L22 18" stroke="var(--color-saffron)" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ className, tone = "light" }: { className?: string; tone?: "light" | "dark" }) {
  return (
    <span className={cn("inline-flex items-center gap-2", tone === "light" ? "text-ink-100" : "text-ink", className)}>
      <Mark className="size-7" />
      <span className="keep-serif font-serif text-[1.65rem] leading-none tracking-[-0.01em]">deftar</span>
      <span className="font-arabic text-[0.8rem] leading-none opacity-55">دفتر</span>
    </span>
  );
}

/* Scale a fixed-size design to whatever room the parent gives it */
export function Fit({ w, h, children, className }: { w: number; h: number; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.8);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      setScale(Math.min(width / w, height / h, 1.15));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, h]);
  return (
    <div ref={ref} className={cn("relative grid min-h-0 min-w-0 place-items-center", className)}>
      <div style={{ width: w * scale, height: h * scale }} className="relative">
        <div style={{ width: w, height: h, transform: `scale(${scale})`, transformOrigin: "top left" }} className="absolute left-0 top-0">
          {children}
        </div>
      </div>
    </div>
  );
}

export const PHONE_W = 380;
export const PHONE_H = 800;

export function Phone({
  children,
  online = true,
  label,
  sub,
  active,
}: {
  children: ReactNode;
  online?: boolean;
  label: string;
  sub: string;
  active?: boolean;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col items-center gap-3">
      <div className="flex w-full items-baseline justify-center gap-2 text-center">
        <span
          className={cn(
            "size-1.5 translate-y-[-2px] rounded-full transition-colors duration-500",
            active ? "bg-saffron" : "bg-ink-700",
          )}
        />
        <span className="text-[13px] font-medium text-ink-100">{label}</span>
        <span className="text-[13px] text-ink-500">{sub}</span>
      </div>
      <Fit w={PHONE_W} h={PHONE_H} className="w-full flex-1">
        <div
          className={cn(
            "relative h-full w-full rounded-[58px] bg-[oklch(0.1_0.01_272)] p-[11px] transition-shadow duration-700",
            active
              ? "shadow-[0_40px_80px_-30px_oklch(0.52_0.21_274/0.55),0_0_0_1.5px_oklch(0.68_0.17_274/0.45)]"
              : "shadow-[0_30px_70px_-30px_oklch(0_0_0/0.8),0_0_0_1.5px_oklch(0.3_0.02_272)]",
          )}
        >
          <div className="paper relative h-full w-full overflow-hidden rounded-[47px] bg-paper text-ink">
            <StatusBar online={online} />
            <div className="absolute inset-x-0 bottom-0 top-[50px]">{children}</div>
            <div className="pointer-events-none absolute bottom-2 left-1/2 z-50 h-[5px] w-[130px] -translate-x-1/2 rounded-full bg-ink/80" />
          </div>
        </div>
      </Fit>
    </div>
  );
}

function StatusBar({ online }: { online: boolean }) {
  return (
    <div className="absolute inset-x-0 top-0 z-40 flex h-[50px] items-center justify-between px-8 pt-1 text-[14px] font-semibold text-ink">
      <span className="tnum">9:41</span>
      <div className="absolute left-1/2 top-[11px] h-[30px] w-[108px] -translate-x-1/2 rounded-full bg-black" />
      <span className="flex items-center gap-1.5">
        <AnimatePresence mode="wait" initial={false}>
          {online ? (
            <motion.span key="on" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-end gap-[2px]">
              {[5, 7, 9, 11].map((h) => (
                <span key={h} style={{ height: h }} className="w-[3px] rounded-[1px] bg-ink" />
              ))}
              <span className="ml-1 text-[12px]">4G</span>
            </motion.span>
          ) : (
            <motion.span key="off" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-1 text-[12px] text-stamp">
              <WifiOff className="size-3.5" /> SOS
            </motion.span>
          )}
        </AnimatePresence>
        <span className="ml-1 flex h-[12px] w-[24px] items-center rounded-[3.5px] border border-ink/50 p-[1.5px]">
          <span className="h-full w-[70%] rounded-[1.5px] bg-ink" />
        </span>
      </span>
    </div>
  );
}

export function Avatar({ short, hue, size = 36 }: { short: string; hue: number; size?: number }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        background: `oklch(0.9 0.05 ${hue})`,
        color: `oklch(0.38 0.12 ${hue})`,
        fontSize: size * 0.36,
      }}
      className="grid shrink-0 place-items-center rounded-full font-semibold"
    >
      {short}
    </span>
  );
}

export function Money({
  value,
  className,
  digits = 2,
  unit = true,
}: {
  value: number;
  className?: string;
  digits?: number;
  unit?: boolean;
}) {
  return (
    <span className={cn("tnum inline-flex items-baseline gap-[0.25em] whitespace-nowrap", className)}>
      <NumberFlow
        locales="en-US"
        value={value}
        format={{ minimumFractionDigits: digits, maximumFractionDigits: digits }}
        transformTiming={{ duration: 700, easing: "cubic-bezier(0.16,1,0.3,1)" }}
        spinTiming={{ duration: 700, easing: "cubic-bezier(0.16,1,0.3,1)" }}
      />
      {unit && <span className="text-[0.62em] font-medium opacity-60">DH</span>}
    </span>
  );
}

/* Bottom sheet inside a phone */
export function Sheet({
  open,
  children,
  tone = "paper",
  onClose,
}: {
  open: boolean;
  children: ReactNode;
  tone?: "paper" | "ink" | "stamp";
  onClose?: () => void;
}) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            aria-label="Close"
            onClick={onClose}
            className="absolute inset-0 z-30 cursor-default bg-ink/35 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          />
          <motion.div
            role="dialog"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 38, mass: 0.9 }}
            className={cn(
              "absolute inset-x-0 bottom-0 z-40 rounded-t-[30px] px-6 pb-9 pt-3 shadow-[0_-20px_50px_-20px_oklch(0.2_0.03_272/0.4)]",
              tone === "paper" && "bg-paper-2 text-ink",
              tone === "ink" && "bg-ink-900 text-ink-100",
              tone === "stamp" && "bg-paper-2 text-ink",
            )}
          >
            <div className={cn("mx-auto mb-4 h-1 w-10 rounded-full", tone === "ink" ? "bg-ink-700" : "bg-rule")} />
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

export function Cue({ on, children, className }: { on: boolean; children: ReactNode; className?: string }) {
  return <span className={cn("rounded-full", on && "cue", className)}>{children}</span>;
}
