"use client";
/** Cinematic media from the Higgsfield / Freefield asset set (public/img/hf/web, public/video/hf/web). */
import { motion, useScroll, useTransform } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useReducedMotionPref } from "./fx2/shared";

export const MEDIA = {
  heroLoop: { src: "/video/hf/web/hero-loop.mp4", poster: "/video/hf/web/hero-loop-poster.webp" },
  qrPay: { src: "/video/hf/web/qr-pay.mp4", poster: "/video/hf/web/qr-pay-poster.webp" },
  heroNight: "/img/hf/web/hero-hanout-night.webp",
  heroNightSm: "/img/hf/web/hero-hanout-night-sm.webp",
  instantQr: "/img/hf/web/instant-qr.webp",
  consoleBg: "/img/hf/web/console-bg.webp",
} as const;

/**
 * Muted looping video that only plays while on screen. Reduced motion shows the poster.
 * `parallax` drifts the footage slower than the page while it scrolls past (depth).
 */
export function LoopVideo({ src, poster, className, children, parallax = false, overlay = true, rounded = "rounded-[30px]" }: { src: string; poster: string; className?: string; children?: ReactNode; parallax?: boolean; overlay?: boolean; rounded?: string }) {
  const rm = useReducedMotionPref();
  const box = useRef<HTMLDivElement>(null);
  const vid = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const { scrollYProgress } = useScroll({ target: box, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["-8%", "8%"]);
  useEffect(() => {
    const v = vid.current, b = box.current;
    if (!v || !b || rm) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.15 });
    io.observe(b);
    return () => io.disconnect();
  }, [rm]);
  return (
    <div ref={box} className={cn("relative isolate overflow-hidden", rounded, className)}>
      <motion.div className="absolute inset-[-10%_0]" style={parallax && !rm ? { y } : undefined}>
        {/* the poster stays underneath until the first frame is decoded: no black flash */}
        <img src={poster} alt="" aria-hidden className="absolute inset-0 size-full object-cover" />
        {!rm && <video ref={vid} src={src} poster={poster} muted loop playsInline preload="metadata" aria-hidden onLoadedData={() => setReady(true)}
          className={cn("absolute inset-0 size-full object-cover transition-opacity duration-700", ready ? "opacity-100" : "opacity-0")} />}
      </motion.div>
      {overlay && <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgb(7_8_32/0.1)_0%,rgb(7_8_32/0.35)_55%,rgb(7_8_32/0.92)_100%)]" />}
      {children && <div className="relative h-full">{children}</div>}
    </div>
  );
}

/** A still with a slow scroll parallax and a soft zoom-in when it enters (Ken Burns). */
export function ParallaxImage({ src, className, alt = "", children, rounded = "rounded-[30px]", strength = 10 }: { src: string; className?: string; alt?: string; children?: ReactNode; rounded?: string; strength?: number }) {
  const rm = useReducedMotionPref();
  const box = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: box, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [`-${strength}%`, `${strength}%`]);
  return (
    <div ref={box} className={cn("relative isolate overflow-hidden", rounded, className)}>
      <motion.img src={src} alt={alt} aria-hidden={!alt} className="absolute inset-x-0 top-[-12%] h-[124%] w-full object-cover"
        style={rm ? undefined : { y }} initial={rm ? false : { scale: 1.12, opacity: 0 }} whileInView={{ scale: 1, opacity: 1 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }} />
      {children && <div className="relative h-full">{children}</div>}
    </div>
  );
}
