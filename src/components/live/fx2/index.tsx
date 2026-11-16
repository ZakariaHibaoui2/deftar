"use client";
/**
 * FX2 — the Dafter visual language (CONTRACT FILE).
 * Signatures here are the shared contract between the app screens and the effects.
 * Implementations live in sibling files and are lazy-loaded (ssr:false) where they use WebGL.
 *
 *  <DotMatrix text="1,240.50" />          LED dot-matrix numerals/text (SVG/canvas, cheap)
 *  <DotMatrixField />                      full-bleed dot grid background that ripples under the pointer
 *  <Mercury />                             liquid-chrome metaball shader (WebGL) with CSS fallback
 *  <SnowGlobe items={["🪙","🧾"]} />      3D glass globe; drag/shake stirs coins & snow
 *  <Symbiote />                            organic tendril shader that follows the pointer
 *  <Mascot mood="happy" />                 "Dafti", the living notebook character
 *  <MascotDock />                          floating mascot that reacts to fx.say()/fx.react() events
 *  <ClickFxLayer />                        global ripple + particle feedback on every button press
 *  fx.react(mood, text?)                   make the mascot react from anywhere
 *  fx.burst(kind, x?, y?)                  fire a success/coin/error burst
 */
import type { CSSProperties } from "react";

export type MascotMood = "idle" | "happy" | "sad" | "wave" | "think" | "wow" | "sleep";
export type BurstKind = "success" | "coins" | "error" | "card";

export type DotMatrixProps = { text: string; className?: string; dot?: number; gap?: number; color?: string; dim?: string; animate?: boolean; style?: CSSProperties; ariaLabel?: string };
export type FieldProps = { className?: string; color?: string };
export type SnowGlobeProps = { className?: string; items?: string[]; label?: string; onShake?: () => void };
export type MascotProps = { mood?: MascotMood; size?: number; className?: string; onClick?: () => void };

// ---- event bus -------------------------------------------------------------
type ReactEvt = { mood: MascotMood; text?: string };
type BurstEvt = { kind: BurstKind; x?: number; y?: number };
const bus = typeof window !== "undefined" ? new EventTarget() : null;
export const fx = {
  react(mood: MascotMood, text?: string) { bus?.dispatchEvent(new CustomEvent<ReactEvt>("react", { detail: { mood, text } })); },
  burst(kind: BurstKind, x?: number, y?: number) { bus?.dispatchEvent(new CustomEvent<BurstEvt>("burst", { detail: { kind, x, y } })); },
  on<T>(type: "react" | "burst", cb: (d: T) => void) {
    const h = (e: Event) => cb((e as CustomEvent<T>).detail);
    bus?.addEventListener(type, h);
    return () => bus?.removeEventListener(type, h);
  },
};

// ---- placeholder implementations (replaced by the FX specialist) -----------
export function DotMatrix({ text, className = "", style, ariaLabel }: DotMatrixProps) {
  return <span className={`font-mono tnum ${className}`} style={style} aria-label={ariaLabel ?? text}>{text}</span>;
}
export function DotMatrixField({ className = "" }: FieldProps) { return <div aria-hidden className={`pointer-events-none absolute inset-0 ${className}`} />; }
export function Mercury({ className = "" }: FieldProps) { return <div aria-hidden className={`rounded-full bg-gradient-to-br from-white/70 to-white/10 ${className}`} />; }
export function SnowGlobe({ className = "" }: SnowGlobeProps) { return <div aria-hidden className={`rounded-full bg-white/10 ${className}`} />; }
export function Symbiote({ className = "" }: FieldProps) { return <div aria-hidden className={`pointer-events-none absolute inset-0 ${className}`} />; }
export function Mascot({ size = 64, className = "", onClick }: MascotProps) {
  return <button type="button" aria-label="Dafti" onClick={onClick} className={className} style={{ width: size, height: size }}>📒</button>;
}
export function MascotDock() { return null; }
export function ClickFxLayer() { return null; }
