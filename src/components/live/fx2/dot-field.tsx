"use client";
/**
 * DotMatrixField: full-bleed dot grid (canvas 2D) behind content. Dots brighten and swell
 * around the pointer, a ripple rings out on every tap, and slow waves roll across the grid.
 * Cost: dots are bucketed into 6 brightness levels -> 6 fill calls per frame, 30 fps, paused offscreen.
 */
import { useEffect, useRef } from "react";
import type { FieldProps } from "./bus";
import { bindPointer, hexToRgb, pointer, useReducedMotionPref, useVisibleLoop } from "./shared";

const LEVELS = 6;

export function DotMatrixField({ className = "", color = "#7a6aff", spacing = 20 }: FieldProps & { spacing?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotionPref();
  const state = useRef({ w: 0, h: 0, dpr: 1, ripples: [] as { x: number; y: number; t0: number }[], lastDown: 0, ctx: null as CanvasRenderingContext2D | null });
  const [r, g, b] = hexToRgb(color).map((v) => Math.round(v * 255));

  useEffect(() => {
    bindPointer();
    const c = ref.current!;
    const s = state.current;
    s.ctx = c.getContext("2d");
    const fit = () => {
      s.dpr = Math.min(window.devicePixelRatio || 1, 2);
      s.w = c.clientWidth; s.h = c.clientHeight;
      c.width = Math.round(s.w * s.dpr); c.height = Math.round(s.h * s.dpr);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  const draw = (t: number) => {
    const s = state.current, ctx = s.ctx, c = ref.current;
    if (!ctx || !c || !s.w) return;
    const rect = c.getBoundingClientRect();
    const px = pointer.x - rect.left, py = pointer.y - rect.top;
    const idle = performance.now() - pointer.t;
    const pAmt = Math.max(0, 1 - Math.max(0, idle - 1200) / 1500); // fade the hover glow when the pointer rests
    if (pointer.down > s.lastDown) {
      s.lastDown = pointer.down;
      if (px > -50 && py > -50 && px < s.w + 50 && py < s.h + 50) s.ripples.push({ x: px, y: py, t0: t });
    }
    // ambient wave origins drift slowly
    if (!reduced && (s.ripples.length === 0 || t - s.ripples[s.ripples.length - 1].t0 > 5.5) && Math.random() < 0.02) {
      s.ripples.push({ x: Math.random() * s.w, y: Math.random() * s.h, t0: t });
    }
    s.ripples = s.ripples.filter((q) => t - q.t0 < 3.2);

    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    ctx.clearRect(0, 0, s.w, s.h);
    const paths: Path2D[] = Array.from({ length: LEVELS }, () => new Path2D());
    const sp = spacing;
    const ox = (s.w % sp) / 2 + sp / 2, oy = (s.h % sp) / 2 + sp / 2;
    const R2 = 150 * 150;
    for (let y = oy; y < s.h; y += sp) {
      for (let x = ox; x < s.w; x += sp) {
        let v = reduced ? 0.12 : 0.1 + 0.06 * Math.sin(x * 0.012 + y * 0.008 + t * 0.6);
        const dx = x - px, dy = y - py, d2 = dx * dx + dy * dy;
        if (d2 < R2 * 2.2) v += pAmt * 0.85 * Math.exp(-d2 / R2);
        for (let k = 0; k < s.ripples.length; k++) {
          const q = s.ripples[k], age = t - q.t0;
          const rx = x - q.x, ry = y - q.y;
          const dist = Math.sqrt(rx * rx + ry * ry), front = age * 260;
          const band = Math.abs(dist - front);
          if (band < 40) v += (1 - band / 40) * (1 - age / 3.2) * 0.6;
        }
        const lvl = Math.min(LEVELS - 1, Math.floor(v * LEVELS));
        if (lvl < 0) continue;
        const sz = 1.2 + lvl * 0.42;
        paths[lvl].rect(x - sz / 2, y - sz / 2, sz, sz);
      }
    }
    for (let l = 0; l < LEVELS; l++) {
      const a = 0.12 + (l / (LEVELS - 1)) * 0.78;
      ctx.fillStyle = l >= LEVELS - 2 ? `rgba(${Math.min(255, r + 70)},${Math.min(255, g + 70)},${Math.min(255, b + 40)},${a})` : `rgba(${r},${g},${b},${a})`;
      ctx.fill(paths[l]);
    }
  };

  useVisibleLoop(ref, (t) => draw(t), { fps: 30 });

  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
export default DotMatrixField;
