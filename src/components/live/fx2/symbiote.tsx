"use client";
/**
 * Symbiote: organic black / violet tendrils (domain-warped noise with glossy ridges) that lean
 * toward the pointer. Full-bleed absolute background: put it first inside a `relative` parent.
 * Cheap: ~160k shaded pixels at 30 fps, paused offscreen. CSS gradient fallback.
 */
import dynamic from "next/dynamic";
import { useState } from "react";
import type { FieldProps } from "./bus";

const SymbioteGL = dynamic(() => import("./symbiote-gl"), { ssr: false, loading: () => null });

export function Symbiote({ className = "", color }: FieldProps) {
  const [gl, setGl] = useState<boolean | null>(null);
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      <div className="absolute inset-0"
        style={{
          background:
            "radial-gradient(60% 50% at 75% 20%, rgba(122,106,255,.22), transparent 70%)," +
            "radial-gradient(50% 45% at 15% 85%, rgba(122,106,255,.14), transparent 70%)," +
            "radial-gradient(40% 30% at 40% 50%, rgba(20,204,158,.05), transparent 70%), #07070c",
        }} />
      <div className="absolute inset-0 transition-opacity duration-1000" style={{ opacity: gl ? 1 : 0 }}>
        <SymbioteGL color={color} onReady={setGl} />
      </div>
    </div>
  );
}
export default Symbiote;
