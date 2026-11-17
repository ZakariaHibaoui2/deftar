"use client";
/**
 * Mercury: liquid-chrome metaball orb. Five blobs orbit and merge; a sixth follows the pointer
 * softly. The chrome reflects a violet / mint / saffron studio. CSS chrome orb shows while the
 * shader loads and stays when WebGL is unavailable. Size it with className (e.g. "size-64").
 */
import dynamic from "next/dynamic";
import { useState } from "react";
import type { FieldProps } from "./bus";

const MercuryGL = dynamic(() => import("./mercury-gl"), { ssr: false, loading: () => null });

export function MercuryFallback({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`absolute inset-[14%] rounded-full ${className}`}
      style={{
        background:
          "radial-gradient(circle at 34% 28%, #fff 0 4%, rgba(255,255,255,.75) 9%, transparent 26%)," +
          "radial-gradient(circle at 60% 78%, rgba(255,176,32,.75), transparent 40%)," +
          "radial-gradient(circle at 25% 65%, rgba(20,204,158,.55), transparent 38%)," +
          "radial-gradient(circle at 50% 45%, #b9b2ff 0%, #6a5ae8 45%, #1b1840 78%, #0a0b11 100%)",
        boxShadow: "0 0 60px 6px rgba(122,106,255,.35), inset -10px -14px 30px rgba(0,0,0,.55), inset 8px 10px 24px rgba(255,255,255,.25)",
      }} />
  );
}

export function Mercury({ className = "" }: FieldProps) {
  const [gl, setGl] = useState<boolean | null>(null);
  return (
    <div aria-hidden className={`pointer-events-none ${/\b(absolute|fixed|sticky)\b/.test(className) ? "" : "relative"} ${className}`}>
      <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: gl ? 0 : 1 }}><MercuryFallback /></div>
      <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: gl ? 1 : 0 }}>
        <MercuryGL onReady={setGl} />
      </div>
    </div>
  );
}
export default Mercury;
