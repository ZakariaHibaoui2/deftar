"use client";
/**
 * Rendered 3D companions (Dafti the notebook, Flous the coin, Aman the shield).
 * Studio renders (Freefield Z-Image, background removed) brought to life with motion:
 * pointer-driven 3D tilt with a moving specular glare, idle float, a contact shadow that
 * breathes with the jump, and per-mood choreography + small effects (sparkles, Zzz, thought dots).
 * Same API as the SVG mascot: { mood, size, onClick, className }.
 */
import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from "motion/react";
import { useRef, type PointerEvent } from "react";
import type { MascotMood } from "./bus";
import { useReducedMotionPref } from "./shared";

export type CharacterId = "dafti" | "flous" | "aman";
const SRC: Record<CharacterId, string> = { dafti: "/img/hf/web/dafti.webp", flous: "/img/hf/web/flous.webp", aman: "/img/hf/web/aman.webp" };
const GLOW: Record<CharacterId, string> = { dafti: "rgba(122,106,255,.55)", flous: "rgba(255,176,32,.5)", aman: "rgba(92,240,200,.5)" };
const NAME: Record<CharacterId, string> = { dafti: "Dafti", flous: "Flous", aman: "Aman" };
const EASE = [0.45, 0, 0.55, 1] as const;

function body(m: MascotMood, rm: boolean) {
  if (rm) return { y: 0, rotate: 0, scale: 1 };
  switch (m) {
    case "happy": return { y: [0, -14, 0, -7, 0], rotate: [0, -5, 4, 0, 0], scale: [1, 1.04, 0.97, 1.02, 1], transition: { duration: 0.95, repeat: Infinity, repeatDelay: 0.3, ease: EASE } };
    case "wave": return { y: [0, -4, 0], rotate: [0, -6, 6, -4, 0], scale: 1, transition: { duration: 1.2, repeat: Infinity, ease: EASE } };
    case "wow": return { y: [0, -22, 0, 0], scale: [1, 1.08, 0.94, 1], rotate: 0, transition: { duration: 0.8, repeat: Infinity, repeatDelay: 0.9, ease: EASE } };
    case "think": return { y: -2, rotate: 8, scale: 1, transition: { type: "spring" as const, stiffness: 220, damping: 16 } };
    case "sad": return { y: 6, rotate: -7, scale: 0.96, transition: { type: "spring" as const, stiffness: 220, damping: 16 } };
    case "sleep": return { y: 4, rotate: -6, scale: [0.98, 1.01, 0.98], transition: { duration: 3.6, repeat: Infinity, ease: EASE } };
    default: return { y: [0, -6, 0], rotate: [0, 1.2, 0], scale: 1, transition: { duration: 3.4, repeat: Infinity, ease: EASE } };
  }
}

export function Character({ id = "dafti", mood = "idle", size = 120, className = "", onClick, title }: { id?: CharacterId; mood?: MascotMood; size?: number; className?: string; onClick?: () => void; title?: string }) {
  const rm = useReducedMotionPref();
  const ref = useRef<HTMLDivElement>(null);
  const mx = useMotionValue(0), my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [14, -14]), { stiffness: 150, damping: 15 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-18, 18]), { stiffness: 150, damping: 15 });
  const gx = useTransform(mx, [-0.5, 0.5], [20, 80]), gy = useTransform(my, [-0.5, 0.5], [15, 70]);
  const glare = useMotionTemplate`radial-gradient(circle at ${gx}% ${gy}%, rgba(255,255,255,.38), transparent 42%)`;
  const move = (e: PointerEvent) => {
    if (rm || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5); my.set((e.clientY - r.top) / r.height - 0.5);
  };
  const leave = () => { mx.set(0); my.set(0); };
  const label = title ?? NAME[id];
  const jumping = mood === "happy" || mood === "wow";

  const inner = (
    <div ref={ref} onPointerMove={move} onPointerLeave={leave} className="relative" style={{ width: size, height: size, perspective: size * 5 }}>
      {/* contact shadow */}
      <motion.span aria-hidden className="absolute inset-x-[22%] bottom-[2%] h-[7%] rounded-[50%] bg-black/45 blur-[6px]"
        animate={rm ? {} : { scaleX: jumping ? [1, 0.7, 1] : [1, 0.92, 1], opacity: jumping ? [0.55, 0.25, 0.55] : [0.5, 0.38, 0.5] }}
        transition={{ duration: jumping ? 0.95 : 3.4, repeat: Infinity, ease: EASE }} />
      {/* rim glow */}
      <span aria-hidden className="absolute inset-[14%] rounded-full blur-2xl" style={{ background: GLOW[id], opacity: 0.35 }} />
      <motion.div className="absolute inset-0" style={{ rotateX: rx, rotateY: ry, transformStyle: "preserve-3d" }}>
        <motion.div className="absolute inset-0" animate={body(mood, rm)} style={{ transformOrigin: "50% 90%" }}>
          <img src={SRC[id]} alt="" draggable={false} width={size} height={size}
            className="pointer-events-none size-full select-none object-contain drop-shadow-[0_18px_22px_rgba(0,0,0,.45)]"
            style={{ filter: mood === "sleep" ? "saturate(.75) brightness(.9)" : mood === "sad" ? "saturate(.85)" : undefined }} />
          {/* moving specular highlight, clipped to the character silhouette */}
          <motion.span aria-hidden className="absolute inset-0 mix-blend-soft-light"
            style={{ backgroundImage: glare, WebkitMaskImage: `url(${SRC[id]})`, maskImage: `url(${SRC[id]})`, WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", WebkitMaskPosition: "center", maskPosition: "center" }} />
        </motion.div>
      </motion.div>
      <MoodFx mood={mood} size={size} rm={rm} />
    </div>
  );

  if (onClick) return <button type="button" aria-label={label} onClick={onClick} className={`press inline-grid place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-majorelle-bright ${className}`}>{inner}</button>;
  return <div role="img" aria-label={label} className={`inline-grid place-items-center ${className}`}>{inner}</div>;
}

function MoodFx({ mood, size, rm }: { mood: MascotMood; size: number; rm: boolean }) {
  const s = Math.max(10, size * 0.11);
  return (
    <AnimatePresence>
      {mood === "happy" && !rm && [0, 1, 2].map((i) => (
        <motion.span key={`sp${i}`} aria-hidden className="absolute text-[#ffd45a]" style={{ fontSize: s, top: `${8 + i * 9}%`, insetInlineEnd: `${4 + i * 12}%` }}
          initial={{ opacity: 0, scale: 0 }} animate={{ opacity: [0, 1, 0], scale: [0.4, 1.2, 0.6], rotate: [0, 90] }} exit={{ opacity: 0 }}
          transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.3 }}>✦</motion.span>
      ))}
      {mood === "think" && [0, 1, 2].map((i) => (
        <motion.span key={`th${i}`} aria-hidden className="absolute rounded-full bg-white/85" style={{ width: s * (0.35 + i * 0.18), height: s * (0.35 + i * 0.18), top: `${12 - i * 6}%`, insetInlineEnd: `${10 - i * 4}%` }}
          initial={{ opacity: 0, y: 4 }} animate={{ opacity: [0.3, 1, 0.3], y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.25 }} />
      ))}
      {mood === "sleep" && [0, 1].map((i) => (
        <motion.span key={`z${i}`} aria-hidden className="absolute font-bold text-white/80" style={{ fontSize: s * (1 + i * 0.3), top: `${6 - i * 4}%`, insetInlineEnd: `${14 - i * 8}%` }}
          initial={{ opacity: 0 }} animate={rm ? { opacity: 0.8 } : { opacity: [0, 1, 0], y: [6, -10] }} exit={{ opacity: 0 }} transition={{ duration: 2.2, repeat: Infinity, delay: i * 1.1 }}>z</motion.span>
      ))}
      {mood === "wow" && (
        <motion.span key="wow" aria-hidden className="absolute grid place-items-center rounded-full bg-[#ffb020] font-black text-[#2a1200]" style={{ width: s * 1.6, height: s * 1.6, fontSize: s, top: "4%", insetInlineEnd: "6%" }}
          initial={{ scale: 0 }} animate={{ scale: [0.9, 1.1, 0.9] }} exit={{ scale: 0 }} transition={{ duration: 0.8, repeat: Infinity }}>!</motion.span>
      )}
      {mood === "sad" && (
        <motion.span key="tear" aria-hidden className="absolute rounded-full bg-[#8fd8ff]" style={{ width: s * 0.45, height: s * 0.65, top: "42%", insetInlineStart: "36%" }}
          initial={{ opacity: 0 }} animate={rm ? { opacity: 0.8 } : { opacity: [0, 1, 0], y: [0, s * 2] }} exit={{ opacity: 0 }} transition={{ duration: 1.6, repeat: Infinity }} />
      )}
    </AnimatePresence>
  );
}
