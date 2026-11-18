"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, Smartphone } from "lucide-react";
import { LangSwitch, useT } from "@/lib/i18n";
import { RealQR } from "@/components/live/kit";
import { InstallApp, IosSteps, useInstall } from "@/components/install-app";

/** /download: a QR code to open Dafter on a phone, and how to put it on the home screen (Android and iPhone). */
export function DownloadPage() {
  const tr = useT();
  const { mode } = useInstall();
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${window.location.origin}/login`), []);

  return (
    <div className="min-h-dvh bg-[#070820] px-4 pb-16 pt-[max(env(safe-area-inset-top),20px)] text-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
        <Link href="/login" className="flex items-center gap-2 text-[17px] font-semibold" dir="ltr">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="size-8 rounded-[10px]" />Dafter
        </Link>
        <LangSwitch />
      </div>

      <main className="mx-auto mt-10 grid max-w-5xl items-center gap-10 md:mt-16 md:grid-cols-[1.1fr_0.9fr]">
        <section>
          <h1 className="text-[36px] font-semibold leading-[1.05] tracking-[-0.04em] md:text-[52px]">{tr("Dafter on your phone")}</h1>
          <p className="mt-4 max-w-md text-[17px] leading-relaxed text-white/70">{tr("No store needed. Install it from the website in two taps, and it opens full screen like any app.")}</p>

          {mode === "installed" ? (
            <p className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#5cf0c8]/15 px-4 py-2 text-[15px] font-semibold text-[#5cf0c8]">{tr("Dafter is installed on this device")}</p>
          ) : (
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {(mode === "prompt" || mode === "ios") && <InstallApp />}
              <Link href="/login" className="press inline-flex items-center gap-2 rounded-full px-4 py-3 text-[15px] font-semibold text-white/80 hover:text-white">
                {tr("Open in the browser")}<ArrowRight className="size-4 rtl:rotate-180" />
              </Link>
            </div>
          )}

          <div className="mt-12 grid gap-8 sm:grid-cols-2">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-semibold uppercase tracking-[0.08em] text-white/50"><Smartphone className="size-4" />Android</h2>
              <ol className="mt-4 space-y-3 text-[15px] leading-snug">
                <li className="flex items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 text-[14px] font-semibold">1</span>{tr("Open this page in Chrome")}</li>
                <li className="flex items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10"><Download className="size-[18px]" /></span>{tr("Tap “Install the Dafter app”, then Install")}</li>
              </ol>
            </div>
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-semibold uppercase tracking-[0.08em] text-white/50"><Smartphone className="size-4" />iPhone</h2>
              <IosSteps className="mt-4" />
            </div>
          </div>
        </section>

        <aside className="flex flex-col items-center">
          <div className="rounded-[32px] bg-[#f6f1e6] p-6 shadow-[0_30px_80px_-30px_rgb(91_75_255/0.7)]">
            {url ? <RealQR value={url} size={240} /> : <div className="size-[240px]" />}
          </div>
          <p className="mt-5 text-center text-[15px] text-white/70">{tr("Scan with your phone's camera")}</p>
          <p className="mt-1 break-all text-center text-[13px] text-white/45" dir="ltr">{url.replace(/^https?:\/\//, "")}</p>
        </aside>
      </main>
    </div>
  );
}
