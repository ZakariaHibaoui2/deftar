"use client";
/**
 * Mascot "Dafti": a living violet notebook (SVG + motion, no WebGL). Eyes blink and follow the
 * pointer; moods change body, arms, eyes and mouth with springs.
 *   idle (breathing, blinking) · happy (bounce, sparkle eyes) · sad (droop) · wave (arm wave)
 *   think (eyes up, thought dots) · wow (jump, open mouth) · sleep (eyes shut, Zzz)
 * Renders a <button> when onClick is passed, otherwise a role="img".
 */
import { motion, useSpring } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import type { MascotMood, MascotProps } from "./bus";
import { useReducedMotionPref } from "./shared";
import { Character } from "./character";

const EASE = [0.45, 0, 0.55, 1] as const;
const SPRING = { type: "spring", stiffness: 260, damping: 16 } as const;

function bodyAnim(m: MascotMood, rm: boolean) {
  if (rm) return { y: m === "sad" || m === "sleep" ? 2 : 0, rotate: 0, scaleY: 1, scaleX: 1, transition: { duration: 0.2 } };
  switch (m) {
    case "happy": return { y: [0, -11, 0, -6, 0], rotate: [0, -4, 3, 0, 0], scaleY: [1, 1.04, 0.95, 1.02, 1], scaleX: [1, 0.97, 1.04, 0.99, 1], transition: { duration: 0.95, repeat: Infinity, repeatDelay: 0.25, ease: EASE } };
    case "sad": return { y: 4, rotate: -5, scaleY: 0.95, scaleX: 1.02, transition: SPRING };
    case "wave": return { y: [0, -2, 0], rotate: [0, 3, 0], scaleY: 1, scaleX: 1, transition: { duration: 1.1, repeat: Infinity, ease: EASE } };
    case "think": return { y: -1, rotate: 6, scaleY: 1, scaleX: 1, transition: SPRING };
    case "wow": return { y: [0, -18, 0, 0], scaleY: [1, 1.08, 0.92, 1], scaleX: [1, 0.95, 1.06, 1], rotate: 0, transition: { duration: 0.75, repeat: Infinity, repeatDelay: 0.9, ease: EASE } };
    case "sleep": return { y: 3, rotate: -4, scaleY: [0.98, 1.012, 0.98], scaleX: 1, transition: { duration: 3.6, repeat: Infinity, ease: EASE } };
    default: return { y: [0, -1.6, 0], rotate: 0, scaleY: [1, 1.018, 1], scaleX: [1, 0.993, 1], transition: { duration: 3.2, repeat: Infinity, ease: EASE } };
  }
}
function armAnim(m: MascotMood, side: 1 | -1, rm: boolean) {
  // side 1 = right arm (rotates negative to lift), -1 = left
  const r = (deg: number) => deg * side;
  if (rm) return { rotate: m === "wave" && side === 1 ? -125 : 0, transition: { duration: 0.2 } };
  switch (m) {
    case "wave": return side === 1 ? { rotate: [-120, -150, -110, -150, -120], transition: { duration: 1.1, repeat: Infinity, ease: EASE } } : { rotate: 6, transition: SPRING };
    case "happy": return { rotate: [r(-55), r(-80), r(-55)], transition: { duration: 0.95, repeat: Infinity, repeatDelay: 0.25 } };
    case "wow": return { rotate: r(-105), transition: SPRING };
    case "sad": return { rotate: r(12), transition: SPRING };
    case "think": return side === -1 ? { rotate: 120, transition: SPRING } : { rotate: 0, transition: SPRING };
    case "sleep": return { rotate: r(8), transition: SPRING };
    default: return { rotate: [r(0), r(-6), r(0)], transition: { duration: 3.2, repeat: Infinity, ease: EASE } };
  }
}

const show = (on: boolean, extra: object = {}) => ({ opacity: on ? 1 : 0, scale: on ? 1 : 0.4, ...extra });

/** Dafti as the rendered 3D character (studio render + motion). The vector version stays as MascotSvg. */
export function Mascot(props: MascotProps & { title?: string }) {
  return <Character id="dafti" size={props.size ?? 64} {...props} />;
}

export function MascotSvg({ mood = "idle", size = 64, className = "", onClick, title }: MascotProps & { title?: string }) {
  const uid = useId().replace(/:/g, "");
  const rm = useReducedMotionPref();
  const svgRef = useRef<SVGSVGElement>(null);
  const px = useSpring(0, { stiffness: 180, damping: 18 });
  const py = useSpring(0, { stiffness: 180, damping: 18 });
  const [blink, setBlink] = useState(false);
  const fixedLook = mood === "think" ? [2.4, -4] : mood === "sad" ? [0, 3] : null;
  const fixedRef = useRef(fixedLook);
  fixedRef.current = fixedLook;
  useEffect(() => { if (fixedLook) { px.set(fixedLook[0]); py.set(fixedLook[1]); } else { px.set(0); py.set(0); } }, [mood]); // eslint-disable-line react-hooks/exhaustive-deps

  // pupils follow the pointer (rAF-throttled, one rect read per frame)
  useEffect(() => {
    let raf = 0, cx = 0, cy = 0;
    const mv = (e: PointerEvent) => {
      cx = e.clientX; cy = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const el = svgRef.current;
        if (!el || fixedRef.current) return;
        const r = el.getBoundingClientRect();
        const dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height * 0.47);
        const d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160);
        px.set((dx / d) * 3.2 * k); py.set((dy / d) * 3.4 * k);
      });
    };
    window.addEventListener("pointermove", mv, { passive: true });
    window.addEventListener("pointerdown", mv, { passive: true });
    return () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerdown", mv); cancelAnimationFrame(raf); };
  }, [px, py]);

  // natural blinking: 2.2–5.5 s apart, sometimes a double blink
  useEffect(() => {
    if (rm) return;
    let t: ReturnType<typeof setTimeout>;
    const once = (after: () => void) => { setBlink(true); t = setTimeout(() => { setBlink(false); after(); }, 130); };
    const loop = () => { t = setTimeout(() => once(() => { if (Math.random() < 0.25) t = setTimeout(() => once(loop), 160); else loop(); }), 2200 + Math.random() * 3300); };
    loop();
    return () => clearTimeout(t);
  }, [rm]);

  const openEyes = mood !== "happy" && mood !== "sleep";
  const pupilR = mood === "wow" ? 5.6 : 4.6;
  const cover = `c${uid}`, shine = `s${uid}`;

  const svg = (
    <svg ref={svgRef} viewBox="0 0 120 120" width={size} height={size} aria-hidden focusable="false" style={{ overflow: "visible", display: "block" }}>
      <defs>
        <linearGradient id={cover} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a194ff" />
          <stop offset="0.55" stopColor="#7a6aff" />
          <stop offset="1" stopColor="#5443d8" />
        </linearGradient>
        <linearGradient id={shine} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* ground shadow */}
      <motion.ellipse cx="60" cy="113" rx="27" ry="4.5" fill="#000" initial={false}
        animate={rm ? { opacity: 0.35 } : mood === "wow" ? { scaleX: [1, 0.6, 1, 1], opacity: [0.35, 0.15, 0.35, 0.35], transition: { duration: 0.75, repeat: Infinity, repeatDelay: 0.9 } } : mood === "happy" ? { scaleX: [1, 0.7, 1, 0.85, 1], opacity: 0.3, transition: { duration: 0.95, repeat: Infinity, repeatDelay: 0.25 } } : { scaleX: 1, opacity: 0.35 }} />
      <motion.g initial={false} animate={bodyAnim(mood, rm)} style={{ originX: 0.5, originY: 1 }}>
        {/* feet */}
        <ellipse cx="47" cy="106" rx="8" ry="4.5" fill="#3b2fa6" />
        <ellipse cx="75" cy="106" rx="8" ry="4.5" fill="#3b2fa6" />
        {/* arms (behind the cover) */}
        <g transform="translate(29 62)">
          <motion.g initial={false} animate={armAnim(mood, -1, rm)} style={{ originX: 1, originY: 0 }}>
            <path d="M0 0 Q-7 6 -9 15" stroke="#4a3bc2" strokeWidth="5.5" strokeLinecap="round" fill="none" />
            <circle cx="-9" cy="16" r="4" fill="#f6efe0" />
          </motion.g>
        </g>
        <g transform="translate(91 62)">
          <motion.g initial={false} animate={armAnim(mood, 1, rm)} style={{ originX: 0, originY: 0 }}>
            <path d="M0 0 Q7 6 9 15" stroke="#4a3bc2" strokeWidth="5.5" strokeLinecap="round" fill="none" />
            <circle cx="9" cy="16" r="4" fill="#f6efe0" />
          </motion.g>
        </g>
        {/* pages peeking out (gives the 3D book thickness) */}
        <rect x="31" y="21" width="64" height="83" rx="10" fill="#d9cfb8" />
        <rect x="30" y="20" width="63" height="82" rx="10" fill="#f6efe0" />
        <path d="M86 30 V94 M89.5 32 V92" stroke="#d8ccb2" strokeWidth="0.8" />
        {/* cover */}
        <rect x="24" y="17" width="64" height="83" rx="11" fill={`url(#${cover})`} stroke="#3d30a8" strokeWidth="1.2" />
        <rect x="24" y="17" width="13" height="83" rx="6" fill="#4a3bc2" opacity="0.9" />
        {[30, 46, 62, 78].map((y) => <rect key={y} x="27" y={y} width="7" height="3.4" rx="1.7" fill="#c8c0ff" opacity="0.85" />)}
        <path d="M44 20 L62 20 L42 98 L36 98 Z" fill={`url(#${shine})`} opacity="0.55" />
        {/* label sticker */}
        <rect x="50" y="26" width="28" height="11" rx="3" fill="#f6efe0" opacity="0.95" />
        <path d="M54 30.5 H74 M54 33.5 H68" stroke="#7a6aff" strokeWidth="1.3" strokeLinecap="round" />
        {/* cheeks */}
        <motion.ellipse cx="46" cy="70" rx="4.5" ry="2.6" fill="#ff8fb0" initial={false} animate={{ opacity: mood === "sad" || mood === "sleep" ? 0.15 : mood === "happy" || mood === "wow" ? 0.75 : 0.45 }} />
        <motion.ellipse cx="80" cy="70" rx="4.5" ry="2.6" fill="#ff8fb0" initial={false} animate={{ opacity: mood === "sad" || mood === "sleep" ? 0.15 : mood === "happy" || mood === "wow" ? 0.75 : 0.45 }} />

        {/* open eyes */}
        <motion.g initial={false} animate={{ scaleY: !openEyes ? 0.1 : blink ? 0.08 : 1, opacity: openEyes ? 1 : 0, scale: mood === "wow" ? 1.12 : 1 }}
          transition={{ duration: blink ? 0.07 : 0.18 }} style={{ originX: 0.5, originY: 0.5 }}>
          {[51, 75].map((cx) => (
            <g key={cx}>
              <ellipse cx={cx} cy="56" rx="9" ry="10.5" fill="#fff" />
              <motion.g style={{ x: px, y: py }}>
                <circle cx={cx + 0.5} cy="57" r={pupilR} fill="#14152a" />
                <circle cx={cx + 2.2} cy="55" r="1.7" fill="#fff" />
                <circle cx={cx - 1} cy="59.4" r="0.8" fill="#fff" opacity="0.8" />
              </motion.g>
            </g>
          ))}
          {/* sad lids */}
          <motion.path d="M41 46 Q51 44 61 50 L61 44 L41 44 Z" fill="#8f81ff" initial={false} animate={{ opacity: mood === "sad" ? 1 : 0, y: mood === "sad" ? 2 : -4 }} />
          <motion.path d="M65 50 Q75 44 85 46 L85 44 L65 44 Z" fill="#8576ff" initial={false} animate={{ opacity: mood === "sad" ? 1 : 0, y: mood === "sad" ? 2 : -4 }} />
        </motion.g>
        {/* happy ^ ^ eyes */}
        <motion.g initial={false} animate={show(mood === "happy")} style={{ originX: 0.5, originY: 0.5 }}>
          <path d="M44 59 Q51 49 58 59" stroke="#14152a" strokeWidth="3.4" strokeLinecap="round" fill="none" />
          <path d="M68 59 Q75 49 82 59" stroke="#14152a" strokeWidth="3.4" strokeLinecap="round" fill="none" />
        </motion.g>
        {/* sleeping eyes */}
        <motion.g initial={false} animate={show(mood === "sleep")}>
          <path d="M44 57 Q51 62 58 57" stroke="#14152a" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M68 57 Q75 62 82 57" stroke="#14152a" strokeWidth="3" strokeLinecap="round" fill="none" />
        </motion.g>

        {/* mouths */}
        <motion.path d="M56 75 Q63 81 70 75" stroke="#14152a" strokeWidth="2.6" strokeLinecap="round" fill="none" initial={false} animate={show(mood === "idle" || mood === "wave")} />
        <motion.g initial={false} animate={show(mood === "happy")} style={{ originX: 0.5, originY: 0 }}>
          <path d="M54.5 73 Q63 86 71.5 73 Z" fill="#14152a" />
          <path d="M58 79.5 Q63 77 68 79.5 Q63 83.5 58 79.5 Z" fill="#ff7a9a" />
        </motion.g>
        <motion.path d="M57 79 Q63 73.5 69 79" stroke="#14152a" strokeWidth="2.6" strokeLinecap="round" fill="none" initial={false} animate={show(mood === "sad")} />
        <motion.path d="M59 77 Q64 75.5 68 77.5" stroke="#14152a" strokeWidth="2.4" strokeLinecap="round" fill="none" initial={false} animate={show(mood === "think")} />
        <motion.ellipse cx="63" cy="78" rx="4.2" ry="5.2" fill="#14152a" initial={false} animate={show(mood === "wow")} />
        <motion.ellipse cx="63" cy="77" rx="2.4" ry="2" fill="#14152a" initial={false} animate={show(mood === "sleep")} />
      </motion.g>

      {/* extras: sparkles / thought dots / Zzz */}
      {mood === "happy" && !rm && [[20, 30, 0], [100, 24, 0.3], [104, 64, 0.6]].map(([x, y, d]) => (
        <motion.path key={x} d={`M${x} ${y - 6} L${x + 1.6} ${y - 1.6} L${x + 6} ${y} L${x + 1.6} ${y + 1.6} L${x} ${y + 6} L${x - 1.6} ${y + 1.6} L${x - 6} ${y} L${x - 1.6} ${y - 1.6} Z`}
          fill="#ffb020" initial={{ scale: 0, opacity: 0 }} animate={{ scale: [0, 1.1, 0], opacity: [0, 1, 0], rotate: [0, 45] }}
          transition={{ duration: 1.1, repeat: Infinity, delay: d }} style={{ originX: 0.5, originY: 0.5 }} />
      ))}
      {mood === "think" && [0, 1, 2].map((i) => (
        <motion.circle key={i} cx={96 + i * 7} cy={22 - i * 6} r={2 + i * 0.9} fill="#c8c0ff" initial={{ opacity: 0 }}
          animate={rm ? { opacity: 0.8 } : { opacity: [0.15, 1, 0.15] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.25 }} />
      ))}
      {mood === "sleep" && [0, 1, 2].map((i) => (
        <motion.text key={i} x={92 + i * 6} y={30 - i * 8} fontSize={9 + i * 3} fontWeight="700" fill="#c8c0ff" fontFamily="system-ui, sans-serif"
          initial={{ opacity: 0, y: 6 }} animate={rm ? { opacity: 0.8, y: 0 } : { opacity: [0, 1, 0], y: [6, -4, -10] }}
          transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.7 }}>z</motion.text>
      ))}
      {mood === "wow" && !rm && (
        <motion.g initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0] }} transition={{ duration: 0.75, repeat: Infinity, repeatDelay: 0.9 }}>
          <path d="M14 34 L22 40 M12 50 L21 50 M106 34 L98 40 M108 50 L99 50" stroke="#ffb020" strokeWidth="2.4" strokeLinecap="round" />
        </motion.g>
      )}
    </svg>
  );

  const label = title ?? "Dafti";
  if (onClick) {
    return (
      <button type="button" aria-label={label} onClick={onClick}
        className={`inline-grid place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#7a6aff] ${className}`}
        style={{ width: size, height: size, WebkitTapHighlightColor: "transparent" }}>
        {svg}
      </button>
    );
  }
  return <div role="img" aria-label={label} className={`inline-grid place-items-center ${className}`} style={{ width: size, height: size }}>{svg}</div>;
}
export default Mascot;
