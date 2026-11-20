/** FX2 event bus + shared types. Re-exported unchanged from ./index (the contract). */
import type { CSSProperties } from "react";

export type MascotMood = "idle" | "happy" | "sad" | "wave" | "think" | "wow" | "sleep";
export type BurstKind = "success" | "coins" | "error" | "card";

export type DotMatrixProps = { text: string; className?: string; dot?: number; gap?: number; color?: string; dim?: string; animate?: boolean; style?: CSSProperties; ariaLabel?: string };
export type FieldProps = { className?: string; color?: string };
export type SnowGlobeProps = { className?: string; items?: string[]; label?: string; showLabel?: boolean; onShake?: () => void;
  /** change this number to drop the gold coins in from the top (e.g. after a wallet top-up) */
  drop?: number };
export type MascotProps = { mood?: MascotMood; size?: number; className?: string; onClick?: () => void };

export type ReactEvt = { mood: MascotMood; text?: string };
export type BurstEvt = { kind: BurstKind; x?: number; y?: number };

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
