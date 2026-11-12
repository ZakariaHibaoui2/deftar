"use client";

import { useMemo } from "react";

/** Deterministic decorative QR (prototype only). */
export function QR({ seed = 7, size = 200, className }: { seed?: number; size?: number; className?: string }) {
  const n = 29;
  const cells = useMemo(() => {
    let s = seed >>> 0;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const out: [number, number][] = [];
    const inFinder = (x: number, y: number) =>
      (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
    const inLogo = (x: number, y: number) => x > 10 && x < 18 && y > 10 && y < 18;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!inFinder(x, y) && !inLogo(x, y) && r() > 0.52) out.push([x, y]);
    return out;
  }, [seed]);
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={7} height={7} rx={1.6} fill="currentColor" />
      <rect x={x + 1} y={y + 1} width={5} height={5} rx={1.1} fill="var(--color-paper-2)" />
      <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.8} fill="currentColor" />
    </g>
  );
  return (
    <svg viewBox={`0 0 ${n} ${n}`} width={size} height={size} className={className} aria-label="Payment QR code">
      {cells.map(([x, y]) => (
        <rect key={`${x}.${y}`} x={x + 0.08} y={y + 0.08} width={0.84} height={0.84} rx={0.3} fill="currentColor" />
      ))}
      {finder(0, 0)}
      {finder(n - 7, 0)}
      {finder(0, n - 7)}
      <rect x={11} y={11} width={7} height={7} rx={2} fill="var(--color-majorelle)" />
      <path d="M13.2 14.6l1.2 1.2 2.4-2.6" stroke="white" strokeWidth={0.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
