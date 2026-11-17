"use client";
/**
 * DotMatrix: LED dot-matrix text (5x7 font) drawn as SVG circles.
 * Lit dots glow (halo + core), unlit dots stay dim. When `animate` and the text changes,
 * only the dots that changed state flip, cascading left to right like an LED/split-flap board.
 * Size: pass `dot` (px diameter) for a fixed size; without it the matrix is 1em tall and
 * follows the font-size of its container (so `text-4xl` works).
 */
import { useEffect, useId, useMemo, useRef } from "react";
import type { DotMatrixProps } from "./bus";
import { useReducedMotionPref } from "./shared";

type Glyph = { w: number; rows: number[] };
const G = (rows: number[], w = 5): Glyph => ({ w, rows });
const FONT: Record<string, Glyph> = {
  "0": G([0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e]),
  "1": G([0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e]),
  "2": G([0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f]),
  "3": G([0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e]),
  "4": G([0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02]),
  "5": G([0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e]),
  "6": G([0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e]),
  "7": G([0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08]),
  "8": G([0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e]),
  "9": G([0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c]),
  A: G([0x0e, 0x11, 0x11, 0x11, 0x1f, 0x11, 0x11]),
  B: G([0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e]),
  C: G([0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e]),
  D: G([0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c]),
  E: G([0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f]),
  F: G([0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10]),
  G: G([0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f]),
  H: G([0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11]),
  I: G([0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e]),
  J: G([0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c]),
  K: G([0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11]),
  L: G([0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f]),
  M: G([0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11]),
  N: G([0x11, 0x11, 0x19, 0x15, 0x13, 0x11, 0x11]),
  O: G([0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e]),
  P: G([0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10]),
  Q: G([0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d]),
  R: G([0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11]),
  S: G([0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e]),
  T: G([0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04]),
  U: G([0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e]),
  V: G([0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04]),
  W: G([0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0a]),
  X: G([0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11]),
  Y: G([0x11, 0x11, 0x11, 0x0a, 0x04, 0x04, 0x04]),
  Z: G([0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f]),
  "-": G([0, 0, 0, 0x0f, 0, 0, 0], 4),
  "+": G([0, 0x04, 0x04, 0x1f, 0x04, 0x04, 0]),
  ".": G([0, 0, 0, 0, 0, 3, 3], 2),
  ",": G([0, 0, 0, 0, 3, 1, 2], 2),
  ":": G([0, 3, 3, 0, 3, 3, 0], 2),
  "/": G([0, 0x01, 0x02, 0x04, 0x08, 0x10, 0]),
  "%": G([0x18, 0x19, 0x02, 0x04, 0x08, 0x13, 0x03]),
  "'": G([1, 1, 0, 0, 0, 0, 0], 1),
  " ": G([0, 0, 0, 0, 0, 0, 0], 3),
};
// common look-alikes so numbers formatted by Intl never render as blanks
const ALIAS: Record<string, string> = { " ": " ", " ": " ", "−": "-", "٫": ".", "٬": ",", "،": "," };
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

function layout(text: string) {
  const dots: { x: number; y: number; on: boolean }[] = [];
  let col = 0;
  const chars = [...text.toUpperCase()].map((c) => {
    const ai = AR_DIGITS.indexOf(c);
    return ai >= 0 ? String(ai) : ALIAS[c] ?? c;
  });
  chars.forEach((c, i) => {
    const g = FONT[c] ?? FONT[" "];
    for (let r = 0; r < 7; r++) for (let x = 0; x < g.w; x++) dots.push({ x: col + x, y: r, on: ((g.rows[r] >> (g.w - 1 - x)) & 1) === 1 });
    col += g.w + (i < chars.length - 1 ? 1 : 0);
  });
  return { dots, cols: Math.max(1, col) };
}

const CSS = `
.dm-c{transform-box:fill-box;transform-origin:center}
.dm-on{animation:dm-on .42s cubic-bezier(.2,.9,.25,1.25) both}
.dm-off{animation:dm-off .36s ease-out both}
.dm-h{animation:dm-h .5s ease-out both}
@keyframes dm-on{0%{transform:scaleY(.05);fill:#fff}55%{transform:scaleY(1.25);fill:#fff}100%{transform:scaleY(1)}}
@keyframes dm-off{0%{transform:scaleY(1);fill:var(--dm-lit)}50%{transform:scaleY(.08)}100%{transform:scaleY(1)}}
@keyframes dm-h{0%{opacity:0}40%{opacity:1}100%{opacity:1}}
@media (prefers-reduced-motion:reduce){.dm-on,.dm-off,.dm-h{animation:none}}
`;

export function DotMatrix({ text, className = "", dot, gap, color = "#14cc9e", dim = "rgba(255,255,255,0.08)", animate = true, style, ariaLabel }: DotMatrixProps) {
  const uid = useId().replace(/:/g, "");
  const reduced = useReducedMotionPref();
  const { dots, cols } = useMemo(() => layout(text), [text]);
  const d = 10, g = gap !== undefined && dot ? (gap / dot) * d : 3; // viewBox units
  const pitch = d + g;
  const W = cols * pitch - g, H = 7 * pitch - g;
  // first paint stays calm (no cascade); afterwards only dots whose state changed flip
  const keyOf = (p: { x: number; y: number; on: boolean }, i: number) => `${i}-${p.x}-${p.on ? 1 : 0}`;
  const prevKeys = useRef<Set<string> | null>(null);
  const fresh = useMemo(() => {
    const prev = prevKeys.current;
    if (!prev) return null;
    return new Set(dots.map(keyOf).filter((k) => !prev.has(k)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dots]);
  useEffect(() => { prevKeys.current = new Set(dots.map(keyOf)); }, [dots]);
  const doAnim = animate && !reduced && !!fresh;
  const sizeStyle: React.CSSProperties = dot
    ? { width: (W / d) * dot, height: (H / d) * dot }
    : { height: "1em", width: `${W / H}em` };
  const delay = (x: number, y: number) => `${x * 14 + y * 8}ms`;

  return (
    <span role="img" aria-label={ariaLabel ?? text} dir="ltr" className={`inline-block align-middle leading-none ${className}`} style={{ ...sizeStyle, maxWidth: "100%", ...style }}>
      <style href="fx2-dot-matrix" precedence="default">{CSS}</style>
      <svg viewBox={`${-g / 2} ${-g / 2} ${W + g} ${H + g}`} width="100%" height="100%" aria-hidden focusable="false" style={{ overflow: "visible", display: "block", ["--dm-lit" as string]: color }}>
        <defs>
          <radialGradient id={`h${uid}`}>
            <stop offset="0" stopColor={color} stopOpacity="0.55" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
        </defs>
        <g>
          {dots.map((p, i) => p.on ? (
            <circle key={`h${keyOf(p, i)}`} className={doAnim && fresh!.has(keyOf(p, i)) ? "dm-h" : undefined} style={{ animationDelay: delay(p.x, p.y) }}
              cx={p.x * pitch + d / 2} cy={p.y * pitch + d / 2} r={d * 1.15} fill={`url(#h${uid})`} />
          ) : null)}
        </g>
        <g>
          {dots.map((p, i) => (
            <circle key={keyOf(p, i)}
              className={doAnim && fresh!.has(keyOf(p, i)) ? `dm-c ${p.on ? "dm-on" : "dm-off"}` : undefined}
              style={{ animationDelay: delay(p.x, p.y) }}
              cx={p.x * pitch + d / 2} cy={p.y * pitch + d / 2} r={d / 2} fill={p.on ? color : dim} />
          ))}
        </g>
      </svg>
    </span>
  );
}
export default DotMatrix;
