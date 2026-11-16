"use client";

import { Component, useEffect, useState, type ReactNode, type RefObject } from "react";

/** Brand palette shared by every fx piece. */
export const FX = {
  ink: "#0a0b11",
  violet: "#7a6aff",
  violetDeep: "#5b4bff",
  mint: "#14cc9e",
  saffron: "#ffb020",
  paper: "#f3f4fa",
  cream: "#f4eedd",
} as const;

/** Catches anything thrown below it (lost WebGL context, shader compile, driver bugs) and shows the fallback. */
export class FxBoundary extends Component<{ fallback?: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    /* swallowed on purpose: a decorative effect must never take the screen down */
  }

  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}

let webglCache: boolean | null = null;

/** True when a WebGL context can really be created (cached after the first probe). */
export function hasWebGL(): boolean {
  if (webglCache !== null) return webglCache;
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    webglCache = !!gl;
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    webglCache = false;
  }
  return webglCache;
}

/** Phones get a 1.5 pixel-ratio ceiling, everything else 2. */
export function maxDpr(): number {
  if (typeof window === "undefined") return 1;
  const phone = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
  return Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = () => setReduced(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);
  return reduced;
}

/** True while the element is on screen AND the tab is visible. */
export function useActive(ref: RefObject<Element | null>): boolean {
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    const onVis = () => setTabVisible(document.visibilityState !== "hidden");
    onVis();
    document.addEventListener("visibilitychange", onVis);
    let io: IntersectionObserver | undefined;
    if (el && "IntersectionObserver" in window) {
      io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "80px" });
      io.observe(el);
    }
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      io?.disconnect();
    };
  }, [ref]);
  return inView && tabVisible;
}
