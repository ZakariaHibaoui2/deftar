"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { FxBoundary, useActive, usePrefersReducedMotion } from "./shared";

export type AuroraBgProps = {
  /** 0..1, how present the ribbons are. Text contrast is protected at every value. */
  intensity?: number;
  className?: string;
};

/** Painted first and kept underneath the canvas: it is also the no-WebGL / reduced-data look. */
const FALLBACK_BG =
  "radial-gradient(120% 70% at 18% 8%, rgba(91,75,255,0.34) 0%, rgba(91,75,255,0) 60%)," +
  "radial-gradient(90% 60% at 88% 38%, rgba(20,204,158,0.13) 0%, rgba(20,204,158,0) 62%)," +
  "radial-gradient(50% 36% at 80% 92%, rgba(255,176,32,0.10) 0%, rgba(255,176,32,0) 70%)," +
  "repeating-linear-gradient(180deg, rgba(243,244,250,0) 0 35px, rgba(243,244,250,0.035) 35px 36px)," +
  "#0a0b11";

const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;
uniform float uIntensity;
uniform float uDpr;

float hash(vec2 p){
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return s;
}

// One silk ribbon: a crisp lit edge that falls away softly on the other side,
// folded by a slow sine and shot through with fine striations.
float ribbon(vec2 p, float t, float off, float freq, float amp, float sharp, float soft, float seed){
  float warp = fbm(vec2(p.x * 0.55 + seed, t * 0.35 + seed)) * 2.0 - 1.0;
  float y = p.y - off - amp * sin(p.x * freq + t + seed * 6.0) - 0.26 * warp;
  float edge = y > 0.0 ? exp(-y * sharp) : exp(y * soft);
  float fold = 0.5 + 0.5 * sin(p.x * freq * 2.6 + t * 1.3 + warp * 4.0 + seed * 3.0);
  float stri = 0.5 + 0.5 * noise(vec2(p.x * 11.0 + warp * 3.0 + seed * 10.0, t * 0.5 + y * 1.5));
  return edge * (0.5 + 0.5 * fold) * (0.62 + 0.38 * stri);
}

void main(){
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = frag / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  // keep the composition readable on tall phone screens
  p *= mix(1.0, 1.55, smoothstep(1.0, 0.5, aspect));
  float t = uTime * 0.11;

  // the whole field leans, so ribbons sweep diagonally across the screen
  float ca = cos(-0.38), sa = sin(-0.38);
  vec2 q = vec2(ca * p.x - sa * p.y, sa * p.x + ca * p.y);
  q.x += 0.12 * sin(q.y * 1.6 + t * 0.7);

  float r1 = ribbon(q, t, 0.30, 1.25, 0.16, 7.0, 2.1, 0.13);
  float r2 = ribbon(q + vec2(0.4, 0.0), t * 0.8, -0.02, 0.95, 0.20, 9.0, 2.8, 0.57);
  float r3 = ribbon(q + vec2(-0.3, 0.0), t * 1.15, -0.30, 1.6, 0.11, 14.0, 4.5, 0.91);

  vec3 base = vec3(0.039, 0.043, 0.067);
  vec3 violet = vec3(0.478, 0.416, 1.0);
  vec3 deep = vec3(0.357, 0.294, 1.0);
  vec3 mint = vec3(0.078, 0.80, 0.62);
  vec3 saffron = vec3(1.0, 0.69, 0.125);

  vec3 col = base * (0.85 + 0.3 * uv.y);
  float k = uIntensity;
  col += violet * r1 * 0.46 * k;
  col += deep * r2 * 0.36 * k;
  col += mint * r3 * 0.22 * k;
  // where violet and mint silk overlap, a cool highlight
  col += vec3(0.55, 0.75, 1.0) * r1 * r3 * 0.25 * k;

  // one faint saffron ember, breathing
  vec2 e = p - vec2(0.36 * aspect, -0.36);
  float ember = exp(-dot(e, e) * 7.0) * (0.8 + 0.2 * sin(uTime * 0.6));
  col += saffron * ember * 0.11 * (0.4 + 0.6 * k);

  // ruled paper: drifting lines that only really show where the silk lights them
  float lit = clamp(r1 + r2 + r3, 0.0, 1.0);
  float py = frag.y / uDpr + uTime * 3.0;
  float d = abs(fract(py / 36.0) - 0.5) * 36.0;
  float line = 1.0 - smoothstep(0.35, 1.1, d);
  col += vec3(0.80, 0.82, 1.0) * line * (0.016 + 0.05 * lit);
  // the notebook margin
  float mx = abs(frag.x / uDpr - uRes.x / uDpr * 0.085);
  col += saffron * (1.0 - smoothstep(0.35, 1.1, mx)) * 0.035;

  // vignette keeps the edges, and the text on them, calm
  vec2 v = uv - 0.5;
  col *= 1.0 - 0.55 * dot(v, v);

  // contrast guard: soft-limit luminance so white text always clears 4.5:1
  float lum = dot(col * col, vec3(0.2126, 0.7152, 0.0722));
  col *= min(1.0, sqrt(0.105 / max(lum, 0.0001)));

  // film grain
  col += (hash(frag + fract(uTime) * 91.7) - 0.5) * 0.032;

  gl_FragColor = vec4(col, 1.0);
}`;

function AuroraCanvas({ intensity }: { intensity: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const reduced = usePrefersReducedMotion();
  const active = useActive(canvasRef);
  const live = useRef({ intensity, reduced, active });
  useEffect(() => { live.current = { intensity, reduced, active }; }, [intensity, reduced, active]);
  const kick = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let raf = 0;
    let disposed = false;
    let gl: WebGLRenderingContext | null = null;
    let uRes: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uInt: WebGLUniformLocation | null = null;
    let uDpr: WebGLUniformLocation | null = null;
    let dpr = 1;
    let clock = 0;
    let last = 0;

    const setup = () => {
      gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
      if (!gl) return false;
      const compile = (type: number, src: string) => {
        const s = gl!.createShader(type)!;
        gl!.shaderSource(s, src);
        gl!.compileShader(s);
        if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(s) || "shader");
        return s;
      };
      const prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      // one oversized triangle covers the screen: a single draw call, no seam
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      uRes = gl.getUniformLocation(prog, "uRes");
      uTime = gl.getUniformLocation(prog, "uTime");
      uInt = gl.getUniformLocation(prog, "uIntensity");
      uDpr = gl.getUniformLocation(prog, "uDpr");
      return true;
    };

    const resize = () => {
      // soft content: 1.5 is plenty on any screen and keeps fill-rate low
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    const draw = () => {
      if (!gl || gl.isContextLost()) return;
      resize();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, clock);
      gl.uniform1f(uInt, Math.min(1, Math.max(0, live.current.intensity)));
      gl.uniform1f(uDpr, dpr);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const loop = (now: number) => {
      raf = 0;
      if (disposed) return;
      const { reduced: still, active: on } = live.current;
      if (!still) clock += Math.min(0.05, (now - last) / 1000);
      last = now;
      draw();
      if (on && !still) raf = requestAnimationFrame(loop);
    };

    const start = () => {
      if (raf || disposed) return;
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };
    kick.current = start;

    const onLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(raf);
      raf = 0;
      setReady(false);
    };
    const onRestored = () => {
      try {
        if (setup()) {
          setReady(true);
          start();
        }
      } catch {
        /* stay on the CSS fallback */
      }
    };

    try {
      if (!setup()) return;
    } catch {
      return;
    }
    // a pleasing, non-zero starting phase (also the frozen reduced-motion frame)
    clock = 23;
    draw();
    setReady(true);
    start();

    const ro = new ResizeObserver(() => (raf ? undefined : start()));
    ro.observe(canvas);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  // wake the loop when we come back on screen, motion is re-allowed, or intensity changes
  useEffect(() => {
    kick.current();
  }, [active, reduced, intensity]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        display: "block",
        opacity: ready ? 1 : 0,
        transition: "opacity 700ms cubic-bezier(0.16, 1, 0.3, 1)",
      }}
    />
  );
}

/**
 * Full-bleed aurora: violet and mint silk over near-black, a saffron ember, film grain and
 * faint ruled-paper lines. One draw call, no textures. Falls back to a CSS gradient.
 */
export default function AuroraBg({ intensity = 0.7, className }: AuroraBgProps) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
      style={{ background: FALLBACK_BG, contain: "strict" }}
    >
      <FxBoundary>
        <AuroraCanvas intensity={intensity} />
      </FxBoundary>
    </div>
  );
}
