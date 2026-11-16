"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { FxBoundary, maxDpr } from "./shared";

export type CoinBurstProps = {
  /** Plays once every time this becomes a new non-zero number (e.g. `setPlay(n => n + 1)` or `Date.now()`). */
  play: number;
  className?: string;
  /** Where the burst starts, as fractions of the box. Default: centre, a little below the middle. */
  origin?: { x: number; y: number };
};

const DURATION = 1.4;
const CONFETTI = ["#7a6aff", "#5b4bff", "#14cc9e", "#ffb020", "#f3f4fa"];

type Particle = {
  coin: boolean;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  rot: number; vrot: number;
  spin: number; vspin: number;
  size: number;
  color: string;
  delay: number;
  sway: number;
};

/** Pre-render one dirham face: bimetal look, rim, and the five-pointed star of the Moroccan seal. */
function coinFace(back: boolean): HTMLCanvasElement {
  const s = 128;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  const r = s / 2;
  const outer = g.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r);
  outer.addColorStop(0, "#fff1c2");
  outer.addColorStop(0.45, "#ffc64a");
  outer.addColorStop(0.8, "#f09a10");
  outer.addColorStop(1, "#a85f04");
  g.fillStyle = outer;
  g.beginPath();
  g.arc(r, r, r - 1, 0, Math.PI * 2);
  g.fill();
  // milled rim
  g.strokeStyle = "rgba(120,62,0,0.55)";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(r, r, r - 7, 0, Math.PI * 2);
  g.stroke();
  // inner disc, paler: the two-metal dirham
  const inner = g.createRadialGradient(r * 0.75, r * 0.65, 2, r, r, r * 0.66);
  inner.addColorStop(0, "#fffbe8");
  inner.addColorStop(0.6, "#ffe08a");
  inner.addColorStop(1, "#e9a92a");
  g.fillStyle = inner;
  g.beginPath();
  g.arc(r, r, r * 0.64, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(140,78,0,0.5)";
  g.lineWidth = 2;
  g.stroke();
  g.lineJoin = "round";
  if (back) {
    g.fillStyle = "rgba(124,66,0,0.78)";
    g.font = "800 44px ui-sans-serif, system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("DH", r, r + 3);
  } else {
    g.strokeStyle = "rgba(124,66,0,0.8)";
    g.lineWidth = 4.5;
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
      const px = r + Math.cos(a) * r * 0.42;
      const py = r + 2 + Math.sin(a) * r * 0.42;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.stroke();
  }
  // top-left specular wash
  const hi = g.createLinearGradient(0, 0, s, s);
  hi.addColorStop(0, "rgba(255,255,255,0.5)");
  hi.addColorStop(0.4, "rgba(255,255,255,0)");
  g.fillStyle = hi;
  g.beginPath();
  g.arc(r, r, r - 1, 0, Math.PI * 2);
  g.fill();
  return c;
}

function spawn(w: number, h: number): Particle[] {
  const small = w < 520;
  const unit = Math.min(1.25, Math.max(0.72, Math.min(w, h) / 620));
  const coins = small ? 16 : 24;
  const confetti = small ? 34 : 56;
  const out: Particle[] = [];
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  for (let i = 0; i < coins + confetti; i++) {
    const coin = i < coins;
    const ang = rnd(-1, 1) * (coin ? 0.85 : 1.15); // radians off straight-up
    const speed = (coin ? rnd(560, 1040) : rnd(380, 1180)) * unit;
    out.push({
      coin,
      x: rnd(-10, 10), y: 0, z: 0,
      vx: Math.sin(ang) * speed,
      vy: -Math.cos(ang) * speed,
      vz: rnd(-420, 380) * unit,
      rot: rnd(0, Math.PI * 2),
      vrot: rnd(-3, 3),
      spin: rnd(0, Math.PI * 2),
      vspin: rnd(7, 15) * (Math.random() < 0.5 ? -1 : 1),
      size: (coin ? rnd(17, 27) : rnd(7, 12)) * unit,
      color: CONFETTI[i % CONFETTI.length],
      delay: coin ? rnd(0, 0.07) : rnd(0, 0.12),
      sway: rnd(0, Math.PI * 2),
    });
  }
  return out;
}

function step(ps: Particle[], t: number, dt: number) {
  for (const p of ps) {
    if (t < p.delay) continue;
    const drag = p.coin ? 0.7 : 2.4;
    const gravity = p.coin ? 2050 : 1050;
    const k = Math.exp(-drag * dt);
    p.vx *= k;
    p.vy = p.vy * k + gravity * dt;
    p.vz *= k;
    if (!p.coin) p.vx += Math.sin(t * 9 + p.sway) * 260 * dt; // flutter
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.rot += p.vrot * dt;
    p.spin += p.vspin * dt;
  }
}

function BurstCanvas({ play, origin }: { play: number; origin?: { x: number; y: number } }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const faces = useRef<[HTMLCanvasElement, HTMLCanvasElement] | null>(null);
  const ox = origin?.x ?? 0.5;
  const oy = origin?.y ?? 0.56;

  useEffect(() => {
    const canvas = ref.current;
    if (!play || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w < 2 || h < 2) return;
    const dpr = maxDpr();
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (!faces.current) faces.current = [coinFace(false), coinFace(true)];
    const [front, back] = faces.current;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ps = spawn(w, h);
    const cx = w * ox;
    const cy = h * oy;
    const F = 720; // perspective focal length, px

    // reduced motion: no flight, just a settled scatter that fades in and out
    if (still) for (let t = 0; t < 0.42; t += 1 / 60) step(ps, t, 1 / 60);

    const render = (t: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const fade = still
        ? Math.sin(Math.min(1, t / 1.0) * Math.PI) ** 0.6
        : t < 1.02 ? 1 : Math.max(0, 1 - (t - 1.02) / (DURATION - 1.02)) ** 2;

      // the flash the coins come out of
      const ft = Math.min(1, t / 0.34);
      if (ft < 1) {
        const radius = (60 + 220 * (1 - (1 - ft) ** 3)) * Math.min(1, w / 520 + 0.3);
        const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
        const a = (1 - ft) ** 2 * 0.55;
        glow.addColorStop(0, `rgba(255,214,120,${a})`);
        glow.addColorStop(0.35, `rgba(255,176,32,${a * 0.5})`);
        glow.addColorStop(1, "rgba(255,176,32,0)");
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = glow;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
        ctx.globalCompositeOperation = "source-over";
      }

      ps.sort((a, b) => b.z - a.z);
      for (const p of ps) {
        if (t < p.delay) continue;
        const s = F / Math.max(180, F + p.z);
        const sx = cx + p.x * s;
        const sy = cy + p.y * s;
        if (sy > h + 60 || sx < -60 || sx > w + 60) continue;
        const appear = Math.min(1, (t - p.delay) / 0.08);
        const c = Math.cos(p.spin);
        ctx.globalAlpha = fade * appear;
        ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
        ctx.rotate(p.rot);
        if (p.coin) {
          const r = p.size * s;
          const flat = Math.max(0.07, Math.abs(c));
          // edge thickness: the darker body peeks out on the side turning away
          const edge = Math.sin(p.spin) * r * 0.13;
          ctx.fillStyle = "#9a5a06";
          ctx.beginPath();
          ctx.ellipse(edge, 0, r * flat, r, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#c98212";
          ctx.beginPath();
          ctx.ellipse(edge * 0.5, 0, r * flat, r, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.save();
          ctx.scale(flat, 1);
          ctx.drawImage(c > 0 ? front : back, -r, -r, r * 2, r * 2);
          ctx.restore();
          // glint as the face swings square to the viewer
          const glint = flat ** 10;
          if (glint > 0.02) {
            ctx.globalAlpha = fade * appear * glint * 0.55;
            ctx.fillStyle = "#fff";
            ctx.beginPath();
            ctx.ellipse(0, 0, r * flat, r, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          const cw = p.size * s;
          const ch = p.size * 1.7 * s * Math.max(0.1, Math.abs(c));
          ctx.fillStyle = p.color;
          ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
          // the back of the paper is a shade darker
          if (c < 0) {
            ctx.fillStyle = "rgba(10,11,17,0.28)";
            ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
          }
        }
      }
      ctx.globalAlpha = 1;
    };

    let raf = 0;
    const t0 = performance.now();
    let prev = 0;
    const total = still ? 1.0 : DURATION;
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      if (t >= total) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        raf = 0;
        return;
      }
      if (!still) {
        // fixed sub-steps keep the arc identical at 60 Hz, 120 Hz or after a dropped frame
        let remaining = Math.min(0.1, t - prev);
        while (remaining > 0) {
          const dt = Math.min(remaining, 1 / 120);
          step(ps, t - remaining, dt);
          remaining -= dt;
        }
      }
      prev = t;
      render(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [play, ox, oy]);

  return <canvas ref={ref} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} />;
}

/**
 * Success celebration: ~1.4 s of spinning dirham coins and brand confetti with perspective and gravity.
 * Canvas 2D, so it needs no WebGL. Never intercepts clicks; idle cost is zero (no loop between bursts).
 */
export default function CoinBurst({ play, className, origin }: CoinBurstProps) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 z-50 overflow-hidden", className)}>
      <FxBoundary>
        <BurstCanvas play={play} origin={origin} />
      </FxBoundary>
    </div>
  );
}
