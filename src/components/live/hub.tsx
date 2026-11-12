"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight, MonitorPlay } from "lucide-react";
import { Wordmark } from "@/components/dafter/ui";
import { RealQR } from "./kit";
import { useBaseUrl } from "./use-base-url";
import { DemoWall } from "./demo-wall";
import { useSyncExternalStore } from "react";

const WIDE = "(min-width: 1024px)";
const subWide = (cb: () => void) => { const m = window.matchMedia(WIDE); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };
/** Only wide screens mount the live demo wall (three embedded apps); phones get the light QR cards. */
function useWide() { return useSyncExternalStore(subWide, () => window.matchMedia(WIDE).matches, () => false); }

const HubBackground = dynamic(() => import("./hub-bg"), { ssr: false });

const APPS = [
  { path: "/m", title: "Shop app", who: "Ahmed, the hanout owner", note: "Record credit by voice, collect by QR or tap, unlock financing." },
  { path: "/c", title: "Customer app", who: "Fatima or any neighbour", note: "Co-sign lines, pay the tab, see your credit Pass. Demo PIN 1234." },
  { path: "/ops", title: "Network console", who: "Dafter / HPS operations", note: "Live event stream, fraud cases, impact." },
];

export function Hub() {
  const { base, isLocal } = useBaseUrl();
  const wide = useWide();
  return (
    <div className="relative isolate min-h-dvh bg-ink-950 px-4 py-8 text-ink-100 sm:px-8">
      <HubBackground />
      <div className="mx-auto max-w-[1500px]">
        <Wordmark />
        <motion.h1 initial={{ opacity: 0, y: 24, filter: "blur(12px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} className="mt-8 max-w-3xl font-serif text-[clamp(38px,6vw,72px)] leading-[0.98] tracking-[-0.015em] text-balance">One karné, three apps, <em className="text-saffron">live.</em></motion.h1>
        <p className="mt-4 max-w-2xl text-[16px] text-ink-300">{wide ? "These are the real apps, running side by side. Use them right here, or open any of them on your own phone: every device stays in sync." : "Scan a code with a phone camera. Every phone, tablet and laptop on the same Wi-Fi shares one karné in real time."}</p>
        {wide && base ? <div className="mt-8"><DemoWall base={base} /></div> : (
        <ul className="mt-10 grid gap-4 md:grid-cols-3">
          {APPS.map((a) => {
            const url = base ? `${base}${a.path}` : "";
            return (
              <motion.li key={a.path} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.25 + APPS.indexOf(a) * 0.06, ease: [0.16, 1, 0.3, 1] }} className="flex flex-col rounded-[26px] border border-white/10 bg-ink-900/70 p-5 backdrop-blur-xl">
                <div className="self-center rounded-2xl bg-paper-2 p-3">{url ? <RealQR value={url} size={170} /> : <div className="size-[170px]" />}</div>
                <h2 className="mt-5 text-[20px] font-semibold">{a.title}</h2>
                <p className="text-[13px] text-saffron">{a.who}</p>
                <p className="mt-2 flex-1 text-[14px] text-ink-300">{a.note}</p>
                <Link href={a.path} className="mt-4 flex items-center justify-between rounded-xl bg-ink-800 px-4 py-3 text-[14px] font-semibold hover:bg-ink-700">
                  Open here <ArrowUpRight className="size-4" />
                </Link>
                {url && <p className="mt-2 break-all font-mono text-[11px] text-ink-500">{url}</p>}
              </motion.li>
            );
          })}
        </ul>
        )}
        <Link href="/" className="mt-6 inline-flex items-center gap-2 text-[14px] text-ink-300 hover:text-ink-100"><MonitorPlay className="size-4" /> Guided presentation (projector)</Link>
        {isLocal && <p className="mt-3 text-[12px] text-ink-500">Devices must be on the same Wi-Fi as this computer. If a phone can't open the link, allow Node.js through the Windows firewall.</p>}
      </div>
    </div>
  );
}
