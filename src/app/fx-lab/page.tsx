"use client";
/** /fx-lab — scratch page showing every FX2 effect (owned by the FX layer). */
import { useEffect, useState } from "react";
import { LangSwitch, useT } from "@/lib/i18n";
import { ClickFxLayer, DotMatrix, DotMatrixField, fx, Mascot, MascotDock, Mercury, SnowGlobe, Symbiote, type BurstKind, type MascotMood } from "@/components/live/fx2";

const MOODS: MascotMood[] = ["idle", "happy", "sad", "wave", "think", "wow", "sleep"];
const BURSTS: BurstKind[] = ["success", "coins", "error", "card"];

export default function FxLab() {
  const t = useT();
  const [amount, setAmount] = useState(1240.5);
  const [mood, setMood] = useState<MascotMood>("idle");
  const [shakes, setShakes] = useState(0);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("mood") as MascotMood | null;
    if (q && MOODS.includes(q)) setMood(q);
  }, []);
  const txt = amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <main className="relative min-h-dvh overflow-x-hidden bg-[#0a0b11] pb-40 text-[#f3f4fa]">
      <ClickFxLayer />
      <MascotDock />
      <header className="relative flex items-center justify-between px-4 pt-6 md:px-10">
        <h1 className="text-xl font-semibold">{t("Effects lab")}</h1>
        <LangSwitch />
      </header>

      <section className="relative mx-4 mt-6 overflow-hidden rounded-3xl border border-white/10 bg-[#14151e] p-6 md:mx-10">
        <DotMatrixField />
        <div className="relative flex flex-col items-center gap-5 md:flex-row md:justify-between">
          <div className="relative grid size-56 place-items-center md:size-72">
            <Mercury className="absolute inset-0" />
          </div>
          <div className="relative flex flex-col items-center gap-3 md:items-end">
            <div className="text-sm text-[#9b9fb4]">DotMatrix</div>
            <DotMatrix text={`${txt} DH`} dot={5} gap={1.4} color="#14cc9e" ariaLabel={`${txt} DH`} />
            <DotMatrix text="DEFTAR" className="text-[40px]" color="#ffd28a" />
            <DotMatrix text="-35 +80 A-Z" dot={3} gap={1} color="#7a6aff" />
            <div className="flex gap-2">
              <button className="rounded-full bg-[#7a6aff] px-4 py-2 text-sm font-semibold" onClick={(e) => { setAmount((a) => +(a + 37.25).toFixed(2)); fx.burst("coins", e.clientX, e.clientY); }}>+37.25</button>
              <button className="rounded-full border border-white/15 px-4 py-2 text-sm" onClick={() => setAmount((a) => Math.max(0, +(a - 120).toFixed(2)))}>-120</button>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-4 mt-6 grid gap-6 md:mx-10 md:grid-cols-2">
        <div className="rounded-3xl border border-white/10 bg-[#14151e] p-6">
          <div className="mb-3 text-sm text-[#9b9fb4]">Mascot · {mood}</div>
          <div className="flex justify-center py-4"><Mascot mood={mood} size={180} onClick={() => setMood("wave")} /></div>
          <div className="flex flex-wrap justify-center gap-2">
            {MOODS.map((m) => (
              <button key={m} onClick={() => { setMood(m); fx.react(m, m === "happy" ? "Payment received!" : m === "sad" ? "Oops, try again." : m === "think" ? "Let me think…" : m === "wow" ? "Wow!" : undefined); }}
                className={`rounded-full px-3 py-1.5 text-sm ${m === mood ? "bg-[#7a6aff]" : "border border-white/15"}`}>{m}</button>
            ))}
          </div>
        </div>
        <div className="rounded-3xl border border-white/10 bg-[#14151e] p-6">
          <div className="mb-3 text-sm text-[#9b9fb4]">SnowGlobe · shakes {shakes}</div>
          <div className="flex justify-center"><SnowGlobe className="w-64" items={["🪙", "🧾", "🍊"]} label={t("Drag or shake me")} onShake={() => { setShakes((s) => s + 1); fx.react("wow", "Shake the snow globe for luck!"); }} /></div>
        </div>
      </section>

      <section className="mx-4 mt-6 rounded-3xl border border-white/10 bg-[#14151e] p-6 md:mx-10">
        <div className="mb-3 text-sm text-[#9b9fb4]">Bursts (fx.burst)</div>
        <div className="flex flex-wrap gap-2">
          {BURSTS.map((b) => (
            <button key={b} onClick={(e) => { fx.burst(b, e.clientX, e.clientY); if (b === "success") fx.react("happy", "Debt cleared. Clean notebook!"); if (b === "error") fx.react("sad", "Oops, try again."); }}
              className="rounded-full border border-white/15 px-4 py-2 text-sm">{b}</button>
          ))}
          <button onClick={() => fx.burst("success")} className="rounded-full border border-white/15 px-4 py-2 text-sm">success (centre)</button>
        </div>
      </section>

      <section className="relative mx-4 mt-6 h-80 overflow-hidden rounded-3xl border border-white/10 md:mx-10">
        <Symbiote />
        <div className="relative grid h-full place-items-center text-sm text-white/70">Symbiote</div>
      </section>
    </main>
  );
}
