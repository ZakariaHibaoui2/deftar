"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Download, Share, SquarePlus, Smartphone, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
export type InstallMode = "installed" | "prompt" | "ios" | "other";

let deferred: PromptEvent | null = null;
const subs = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as PromptEvent; subs.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { deferred = null; subs.forEach((f) => f()); });
}

const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** How this device can install Deftar: Android/desktop Chrome prompt, iPhone "Add to Home Screen", already installed, or neither. */
export function useInstall() {
  const [mode, setMode] = useState<InstallMode>("other");
  useEffect(() => {
    const update = () => setMode(standalone() ? "installed" : deferred ? "prompt" : isIos() ? "ios" : "other");
    update();
    subs.add(update);
    return () => { subs.delete(update); };
  }, []);
  const install = async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    subs.forEach((f) => f());
    return outcome === "accepted";
  };
  return { mode, install };
}

/** Registers the service worker that makes Deftar installable (production only). */
export function RegisterSW() {
  useEffect(() => {
    // after a deploy, a page that stayed open may ask for code that changed: reload once to get the new version
    const stale = (msg: string) => /ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script failed/i.test(msg);
    const reloadOnce = (msg: string) => {
      if (!stale(msg)) return;
      try { if (sessionStorage.getItem("dafter-reloaded")) return; sessionStorage.setItem("dafter-reloaded", "1"); } catch { /* ignore */ }
      window.location.reload();
    };
    const onErr = (e: ErrorEvent) => reloadOnce(String(e.message || e.error));
    const onRej = (e: PromiseRejectionEvent) => reloadOnce(String((e.reason as Error)?.message ?? e.reason));
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => { window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onRej); };
  }, []);
  return null;
}

/** iPhone steps: Safari's Share button, then "Add to Home Screen". */
export function IosSteps({ className }: { className?: string }) {
  const tr = useT();
  return (
    <ol className={cn("space-y-3 text-[15px] leading-snug", className)}>
      <li className="flex items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10"><Share className="size-[18px]" /></span>{tr("Tap Share in Safari's toolbar")}</li>
      <li className="flex items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/10"><SquarePlus className="size-[18px]" /></span>{tr("Choose “Add to Home Screen”, then Add")}</li>
    </ol>
  );
}

/**
 * "Install the app" button. Android/Chrome: opens the system install sheet. iPhone: shows the two Safari steps.
 * Elsewhere (a laptop without install support): links to /download, which has a QR code for the phone.
 * Hidden inside the installed app.
 */
export function InstallApp({ className, compact = false }: { className?: string; compact?: boolean }) {
  const tr = useT();
  const { mode, install } = useInstall();
  const [sheet, setSheet] = useState(false);
  if (mode === "installed") return null;

  const cls = cn(
    "press inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.06] font-semibold text-white transition-colors hover:bg-white/[0.12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5cf0c8]",
    compact ? "px-3.5 py-2 text-[13px]" : "px-5 py-3 text-[15px]",
    className,
  );
  if (mode === "other") {
    return <Link href="/download" className={cls}><Smartphone className="size-4" />{tr("Get the app on your phone")}</Link>;
  }
  return (
    <>
      <button type="button" className={cls} onClick={() => (mode === "prompt" ? install() : setSheet(true))}>
        <Download className="size-4" />{tr("Install the Deftar app")}
      </button>
      <AnimatePresence>
        {sheet && (
          <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet(false)}>
            <motion.div
              role="dialog" aria-modal="true" aria-label={tr("Install the Deftar app")}
              className="w-full max-w-sm rounded-[28px] border border-white/10 bg-[#11123a] p-6 text-white shadow-2xl"
              initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/icons/icon-192.png" alt="" className="size-12 rounded-2xl" />
                  <div><p className="text-[17px] font-semibold">Deftar</p><p className="text-[13px] text-white/60">{tr("On your home screen, like any app")}</p></div>
                </div>
                <button type="button" onClick={() => setSheet(false)} aria-label={tr("Close")} className="press grid size-9 place-items-center rounded-full bg-white/10"><X className="size-4" /></button>
              </div>
              <IosSteps className="mt-6" />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
