"use client";
/** Shared helpers for FX2: render loops that pause offscreen / in hidden tabs, WebGL quad renderer, colour parsing. */
import { useEffect, useRef, useSyncExternalStore } from "react";

/** prefers-reduced-motion as a hook (SSR-safe, false on the server). */
const RM = "(prefers-reduced-motion: reduce)";
function subRM(cb: () => void) {
  const m = window.matchMedia(RM);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
export function useReducedMotionPref() {
  return useSyncExternalStore(subRM, () => window.matchMedia(RM).matches, () => false);
}

/**
 * rAF loop bound to an element: runs only while the element is on screen and the tab is visible.
 * `fps` caps the frame rate (backgrounds use 30). The callback gets (timeSeconds, dtSeconds).
 */
export function useVisibleLoop(
  ref: React.RefObject<Element | null>,
  cb: (t: number, dt: number) => void,
  { fps = 60, enabled = true }: { fps?: number; enabled?: boolean } = {},
) {
  const cbRef = useRef(cb);
  cbRef.current = cb;
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let raf = 0, onScreen = true, last = 0, prev = 0;
    const minDt = 1000 / fps - 2;
    const start = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < minDt) return;
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / fps;
      prev = now; last = now;
      cbRef.current((now - start) / 1000, dt);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      prev = 0;
      if (onScreen && document.visibilityState === "visible") raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; run(); }, { rootMargin: "64px" });
    io.observe(el);
    document.addEventListener("visibilitychange", run);
    run();
    return () => { cancelAnimationFrame(raf); io.disconnect(); document.removeEventListener("visibilitychange", run); };
  }, [ref, fps, enabled]);
}

let glOk: boolean | null = null;
export function webglAvailable() {
  if (glOk !== null) return glOk;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl") || c.getContext("experimental-webgl");
    glOk = !!gl;
    (gl as WebGLRenderingContext | null)?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch { glOk = false; }
  return glOk;
}

/** Hex "#rrggbb" / "#rgb" -> [r,g,b] in 0..1. Falls back to violet. */
export function hexToRgb(hex?: string): [number, number, number] {
  const h = (hex ?? "").trim().replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) return [122 / 255, 106 / 255, 1];
  const n = parseInt(full, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

/** Minimal full-screen-quad fragment shader runner (WebGL1, no three.js). Returns null when unavailable. */
export function createQuad(canvas: HTMLCanvasElement, frag: string) {
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" }) as WebGLRenderingContext | null;
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      console.warn("[fx2] shader:", gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  };
  const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, frag);
  if (!vs || !fs) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs); gl.attachShader(prog, fs);
  gl.bindAttribLocation(prog, 0, "p");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const locs = new Map<string, WebGLUniformLocation | null>();
  const u = (name: string) => {
    if (!locs.has(name)) locs.set(name, gl.getUniformLocation(prog, name));
    return locs.get(name) ?? null;
  };
  return {
    gl,
    u,
    /** Resize the backing store to css size * scale; returns [w,h] in device px. */
    resize(scale: number) {
      const w = Math.max(1, Math.round(canvas.clientWidth * scale));
      const h = Math.max(1, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      return [w, h] as const;
    },
    draw() { gl.drawArrays(gl.TRIANGLES, 0, 3); },
    dispose() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}

/** Last pointer position in client px (shared, one listener for every effect). */
export const pointer = { x: -9999, y: -9999, t: 0, down: 0 };
let pointerBound = false;
export function bindPointer() {
  if (pointerBound || typeof window === "undefined") return;
  pointerBound = true;
  const mv = (e: PointerEvent) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = performance.now(); };
  window.addEventListener("pointermove", mv, { passive: true });
  window.addEventListener("pointerdown", (e) => { mv(e); pointer.down = performance.now(); }, { passive: true });
}
