"use client";
/**
 * ClickFxLayer: mount once (root layout or app shell).
 *  - pointerdown on button / [role=button] / a  -> ripple + 5 sparks at the pointer + tiny press scale
 *  - fx.burst(kind, x?, y?)                    -> success (mint confetti + check), coins (gold arcs),
 *                                                 error (red shake ring + cross), card (violet sparkles)
 * Pure DOM + Web Animations API (transform/opacity only). Nodes remove themselves when done.
 * Opt out per element with data-fx-off; custom ripple colour with data-fx-color="#hex".
 */
import { useEffect, useRef } from "react";
import { fx, type BurstEvt, type BurstKind } from "./bus";

const SEL = 'button, [role="button"], a[href], summary, label[for]';
const MAX_NODES = 240;

type Pt = { x: number; y: number };

function canVibrate() {
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return typeof navigator.vibrate === "function" && (!ua || ua.hasBeenActive);
}
function vibrate(p: number | number[]) { try { if (canVibrate()) navigator.vibrate(p); } catch { /* ignore */ } }

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: T[]) => arr[(Math.random() * arr.length) | 0];

export function ClickFxLayer() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let live = 0;
    const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const node = (css: string, html = "") => {
      const el = document.createElement("div");
      el.style.cssText = `position:absolute;left:0;top:0;will-change:transform,opacity;${css}`;
      if (html) el.innerHTML = html;
      return el;
    };
    const play = (el: HTMLElement, frames: Keyframe[], opts: KeyframeAnimationOptions) => {
      if (live >= MAX_NODES) return null;
      root.appendChild(el);
      live++;
      const a = el.animate(frames, { fill: "both", ...opts });
      const done = () => { if (el.isConnected) { el.remove(); live--; } };
      a.onfinish = done; a.oncancel = done;
      return a;
    };
    const at = (x: number, y: number, extra = "") => `translate3d(${x}px,${y}px,0) ${extra}`;

    /** ballistic particle: keyframes sampled from x0 + v t, y0 + v t + g t^2 / 2 */
    const ballistic = (el: HTMLElement, p: Pt, half: number, vx: number, vy: number, g: number, dur: number, spin: number, flutter: boolean, delay = 0) => {
      const frames: Keyframe[] = [];
      const N = 12;
      for (let i = 0; i <= N; i++) {
        const k = i / N, t = (k * dur) / 1000;
        const x = p.x + vx * t - half, y = p.y + vy * t + 0.5 * g * t * t - half;
        const fl = flutter ? Math.max(0.15, Math.abs(Math.cos(t * 9 + spin))) : 1;
        frames.push({ transform: at(x, y, `rotate(${spin * 360 * k}deg) scaleY(${fl})`), opacity: k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3 });
      }
      play(el, frames, { duration: dur, easing: "linear", delay });
    };

    // ---- click feedback ------------------------------------------------------
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const target = (e.target as Element | null)?.closest?.(SEL) as HTMLElement | null;
      // one standout effect per page: sparks only on main actions that opt in (data-fx-click), not on every tap
      if (!target || target.closest("[data-fx-off]") || !target.closest("[data-fx-click]")) return;
      if ((target as HTMLButtonElement).disabled || target.getAttribute("aria-disabled") === "true") return;
      const p = { x: e.clientX, y: e.clientY };
      const color = target.closest<HTMLElement>("[data-fx-color]")?.dataset.fxColor ?? "#c8c0ff";
      vibrate(10);

      const rect = target.getBoundingClientRect();
      const big = rect.width > 360 || rect.height > 180;
      try {
        target.animate([{ transform: "scale(1)" }, { transform: `scale(${big ? 0.988 : 0.955})`, offset: 0.3 }, { transform: "scale(1)" }],
          { duration: 300, easing: "cubic-bezier(.3,.7,.4,1)", composite: "add" });
      } catch { /* composite unsupported */ }

      if (reduced()) {
        play(node(`width:28px;height:28px;border-radius:50%;background:${color};`), [{ transform: at(p.x - 14, p.y - 14), opacity: 0.25 }, { transform: at(p.x - 14, p.y - 14), opacity: 0 }], { duration: 260 });
        return;
      }
      play(node(`width:20px;height:20px;border-radius:50%;border:1.5px solid ${color};background:radial-gradient(circle, ${color}55, transparent 70%);`),
        [{ transform: at(p.x - 10, p.y - 10, "scale(.3)"), opacity: 0.9 }, { transform: at(p.x - 10, p.y - 10, "scale(4.2)"), opacity: 0 }],
        { duration: 520, easing: "cubic-bezier(.2,.7,.3,1)" });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + rand(-0.4, 0.4), d = rand(18, 34), s = rand(3, 5);
        play(node(`width:${s}px;height:${s}px;border-radius:50%;background:${i % 2 ? "#fff" : color};box-shadow:0 0 6px ${color};`),
          [{ transform: at(p.x - s / 2, p.y - s / 2, "scale(1)"), opacity: 1 }, { transform: at(p.x - s / 2 + Math.cos(a) * d, p.y - s / 2 + Math.sin(a) * d, "scale(.2)"), opacity: 0 }],
          { duration: rand(380, 520), easing: "cubic-bezier(.15,.8,.3,1)" });
      }
    };

    // ---- bursts --------------------------------------------------------------
    const badge = (p: Pt, bg: string, glyph: string, shake = false) => {
      const rm = reduced();
      const el = node(`width:68px;height:68px;border-radius:50%;background:${bg};display:grid;place-items:center;box-shadow:0 10px 40px -6px ${bg}, inset 0 2px 0 rgba(255,255,255,.35);`,
        `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${glyph}</svg>`);
      const b = (s: number, dx = 0) => at(p.x - 34 + dx, p.y - 34, `scale(${s})`);
      const frames: Keyframe[] = rm
        ? [{ transform: b(1), opacity: 0 }, { transform: b(1), opacity: 1, offset: 0.2 }, { transform: b(1), opacity: 1, offset: 0.8 }, { transform: b(1), opacity: 0 }]
        : shake
          ? [{ transform: b(0.3), opacity: 0 }, { transform: b(1.1), opacity: 1, offset: 0.14 }, { transform: b(1, -9), offset: 0.24 }, { transform: b(1, 8), offset: 0.34 }, { transform: b(1, -6), offset: 0.44 }, { transform: b(1, 4), offset: 0.54 }, { transform: b(1), opacity: 1, offset: 0.82 }, { transform: b(0.8), opacity: 0 }]
          : [{ transform: b(0.2), opacity: 0 }, { transform: b(1.18), opacity: 1, offset: 0.2 }, { transform: b(0.96), offset: 0.32 }, { transform: b(1), opacity: 1, offset: 0.82 }, { transform: b(0.85), opacity: 0 }];
      play(el, frames, { duration: rm ? 900 : 1250, easing: "cubic-bezier(.3,.7,.3,1)" });
      const path = el.querySelector("path, polyline");
      if (path && !rm) {
        const len = 30;
        (path as SVGElement).style.strokeDasharray = `${len}`;
        path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 380, delay: 160, easing: "cubic-bezier(.6,0,.2,1)", fill: "both" });
      }
    };
    const ring = (p: Pt, color: string, size: number, dur: number, delay = 0, shake = false) => {
      const h = size / 2;
      const frames: Keyframe[] = shake
        ? [0, 0.15, 0.3, 0.45, 0.6, 1].map((o, i) => ({ transform: at(p.x - h + [0, -8, 7, -5, 3, 0][i], p.y - h, `scale(${0.3 + o * 2.4})`), opacity: 1 - o, offset: o }))
        : [{ transform: at(p.x - h, p.y - h, "scale(.3)"), opacity: 0.9 }, { transform: at(p.x - h, p.y - h, "scale(2.6)"), opacity: 0 }];
      play(node(`width:${size}px;height:${size}px;border-radius:50%;border:3px solid ${color};box-shadow:0 0 24px ${color}, inset 0 0 18px ${color}66;`), frames, { duration: dur, delay, easing: "cubic-bezier(.2,.7,.3,1)" });
    };

    const burst = (kind: BurstKind, p: Pt) => {
      const rm = reduced();
      if (kind === "success") {
        vibrate(14);
        badge(p, "#14cc9e", '<polyline points="5 12.5 10 17.5 19 7"/>');
        if (rm) return;
        ring(p, "#14cc9e", 80, 700);
        const colors = ["#14cc9e", "#7af0cf", "#ffffff", "#ffb020", "#7a6aff"];
        for (let i = 0; i < 34; i++) {
          const w = rand(5, 8), h = rand(8, 13), round = Math.random() < 0.3;
          const ang = rand(-Math.PI * 0.92, -Math.PI * 0.08), sp = rand(300, 620);
          ballistic(node(`width:${w}px;height:${round ? w : h}px;border-radius:${round ? "50%" : "2px"};background:${pick(colors)};`),
            p, w / 2, Math.cos(ang) * sp, Math.sin(ang) * sp, 1100, rand(1300, 1800), rand(-2, 2), !round, rand(0, 60));
        }
      } else if (kind === "coins") {
        vibrate([8, 30, 8]);
        const n = rm ? 1 : 16;
        for (let i = 0; i < n; i++) {
          const s = rand(20, 28);
          const el = node(`width:${s}px;height:${s}px;border-radius:50%;display:grid;place-items:center;font:800 ${s * 0.32}px/1 system-ui,sans-serif;color:#8a5600;letter-spacing:-.5px;` +
            "background:radial-gradient(circle at 34% 30%,#fff6cf 0 12%,#ffd45a 32%,#f0a417 64%,#a86a05 100%);box-shadow:inset 0 0 0 1.5px #ffe7a0,inset 0 -2px 3px rgba(120,70,0,.5),0 4px 10px rgba(0,0,0,.35);", "DH");
          if (rm) { play(el, [{ transform: at(p.x - s / 2, p.y - s / 2), opacity: 0 }, { transform: at(p.x - s / 2, p.y - s / 2), opacity: 1, offset: 0.3 }, { transform: at(p.x - s / 2, p.y - s / 2), opacity: 0 }], { duration: 900 }); continue; }
          const ang = rand(-Math.PI * 0.85, -Math.PI * 0.15), sp = rand(380, 700);
          ballistic(el, p, s / 2, Math.cos(ang) * sp, Math.sin(ang) * sp, 1500, rand(1300, 1750), 0, true, i * 25);
        }
        if (!rm) ring(p, "#ffb020", 60, 650);
      } else if (kind === "error") {
        vibrate([12, 40, 12]);
        badge(p, "#f04438", '<path d="M7 7 L17 17 M17 7 L7 17"/>', true);
        if (rm) return;
        ring(p, "#f04438", 90, 800, 0, true);
        ring(p, "#f04438", 90, 800, 120, true);
      } else {
        vibrate(10);
        play(node("width:160px;height:160px;border-radius:50%;background:radial-gradient(circle,rgba(122,106,255,.55),transparent 65%);"),
          [{ transform: at(p.x - 80, p.y - 80, "scale(.4)"), opacity: 0 }, { transform: at(p.x - 80, p.y - 80, "scale(1)"), opacity: 1, offset: 0.25 }, { transform: at(p.x - 80, p.y - 80, "scale(1.3)"), opacity: 0 }],
          { duration: rm ? 600 : 900 });
        if (rm) return;
        const colors = ["#7a6aff", "#c8c0ff", "#ffffff", "#a194ff"];
        for (let i = 0; i < 18; i++) {
          const s = rand(10, 20), a = (i / 18) * Math.PI * 2 + rand(-0.2, 0.2), d = rand(50, 120);
          const c = pick(colors);
          const el = node(`width:${s}px;height:${s}px;filter:drop-shadow(0 0 4px ${c});`,
            `<svg viewBox="0 0 20 20" width="${s}" height="${s}"><path d="M10 0 L12 8 L20 10 L12 12 L10 20 L8 12 L0 10 L8 8 Z" fill="${c}"/></svg>`);
          const x0 = p.x - s / 2, y0 = p.y - s / 2, x1 = x0 + Math.cos(a) * d, y1 = y0 + Math.sin(a) * d;
          play(el, [
            { transform: at(x0, y0, "scale(0) rotate(0deg)"), opacity: 1 },
            { transform: at(x0 + (x1 - x0) * 0.7, y0 + (y1 - y0) * 0.7, "scale(1) rotate(90deg)"), opacity: 1, offset: 0.45 },
            { transform: at(x1, y1, "scale(0) rotate(180deg)"), opacity: 0 },
          ], { duration: rand(700, 1000), delay: rand(0, 120), easing: "cubic-bezier(.2,.8,.3,1)" });
        }
      }
    };

    document.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    const off = fx.on<BurstEvt>("burst", (d) => burst(d.kind, { x: d.x ?? window.innerWidth / 2, y: d.y ?? window.innerHeight / 2 }));
    return () => { document.removeEventListener("pointerdown", onDown, { capture: true }); off(); root.replaceChildren(); };
  }, []);

  return <div ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[90] overflow-hidden" style={{ contain: "strict" }} />;
}
export default ClickFxLayer;
