"use client";
/**
 * SnowGlobe: glass globe on a dark base with a tiny hanout inside, snow, gold coins and the
 * `items` emoji floating. Drag to rotate; a quick drag, a back-and-forth shake or a tap stirs
 * everything (swirl, then settle) and calls onShake. `label` shows beneath.
 * Size with a width class (e.g. "w-64"); the globe is square, the label adds ~28px.
 */
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { SnowGlobeProps } from "./bus";
import { webglAvailable } from "./shared";

const SnowGlobeGL = dynamic(() => import("./snow-globe-gl"), { ssr: false, loading: () => null });

function GlobeFallback({ items }: { items: string[] }) {
  const list = (items.length ? items : ["🪙", "❄️", "🪙"]).slice(0, 4);
  return (
    <div aria-hidden className="absolute inset-0">
      <style href="fx2-globe" precedence="default">{`@keyframes fx2-float{0%,100%{transform:translateY(0) rotate(-6deg)}50%{transform:translateY(-8px) rotate(6deg)}}@media (prefers-reduced-motion:reduce){.fx2-float{animation:none!important}}`}</style>
      <div className="absolute left-[11%] right-[11%] top-[4%] aspect-square rounded-full"
        style={{ background: "radial-gradient(circle at 32% 26%, rgba(255,255,255,.55) 0 6%, rgba(255,255,255,.08) 22%, transparent 40%), radial-gradient(circle at 50% 60%, rgba(122,106,255,.25), rgba(20,21,30,.35) 70%)", boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,.18), inset -14px -18px 40px rgba(0,0,0,.35), 0 0 60px rgba(122,106,255,.25)" }}>
        {list.map((e, i) => (
          <span key={i} className="fx2-float absolute text-2xl" style={{ left: `${22 + i * 16}%`, top: `${30 + (i % 2) * 22}%`, animation: `fx2-float ${3 + i * 0.6}s ease-in-out ${i * 0.3}s infinite` }}>{e}</span>
        ))}
      </div>
      <div className="absolute bottom-[3%] left-[22%] right-[22%] h-[14%] rounded-b-[40%] rounded-t-md bg-gradient-to-b from-[#20223a] to-[#0f1020] shadow-[inset_0_2px_0_#ffb020]" />
    </div>
  );
}

export function SnowGlobe({ className = "", items = [], label, showLabel = true, onShake, drop }: SnowGlobeProps) {
  const box = useRef<HTMLDivElement>(null);
  const [gl, setGl] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState(true);

  useEffect(() => { setGl(webglAvailable()); }, []);
  // pause rendering when offscreen or the tab is hidden
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let on = true;
    const upd = () => setActive(on && document.visibilityState === "visible");
    const io = new IntersectionObserver(([e]) => { on = e.isIntersecting; upd(); }, { rootMargin: "80px" });
    io.observe(el);
    document.addEventListener("visibilitychange", upd);
    return () => { io.disconnect(); document.removeEventListener("visibilitychange", upd); };
  }, []);

  return (
    <div className={`relative flex flex-col items-center ${className}`}>
      <div ref={box} className="relative aspect-square w-full select-none">
        <div aria-hidden className="pointer-events-none absolute inset-[8%] rounded-full bg-[radial-gradient(circle,rgba(122,106,255,.28),transparent_65%)] blur-2xl" />
        <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: ready ? 0 : 1 }}><GlobeFallback items={items} /></div>
        {gl && (
          <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: ready ? 1 : 0 }}>
            <SnowGlobeGL items={items} label={label ?? "Snow globe"} onShake={onShake} onReady={() => setReady(true)} active={active} drop={drop} />
          </div>
        )}
        {gl === false && (
          <button type="button" aria-label={label ?? "Snow globe"} className="absolute inset-0 rounded-full" onClick={onShake} />
        )}
      </div>
      {label && showLabel && <div className="mt-1 text-center text-[13px] font-medium text-[#9b9fb4]">{label}</div>}
    </div>
  );
}
export default SnowGlobe;
