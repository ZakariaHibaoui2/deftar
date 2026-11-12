"use client";

import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from "motion/react";
import QRCode from "qrcode";
import { Toaster, toast as sonner } from "sonner";
import { Drawer } from "vaul";
import { LogOut, Wifi, WifiOff, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Wordmark } from "@/components/dafter/ui";

export const ease = [0.16, 1, 0.3, 1] as const;

/* ------------------------------ Shell ------------------------------ */

export type Tab<T extends string> = { id: T; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; badge?: number };

/**
 * Phone: full-bleed page + bottom tab bar (safe-area aware).
 * Tablet/desktop (md+): left rail + centred content column.
 */
export function AppShell<T extends string>({
  tabs, tab, onTab, title, status, children, aside, onLogout,
}: {
  tabs: Tab<T>[]; tab: T; onTab: (t: T) => void; title: string; status?: ReactNode; children: ReactNode; aside?: ReactNode; onLogout?: () => void;
}) {
  return (
    <div className="app-modern paper min-h-dvh bg-paper text-ink md:grid md:grid-cols-[232px_minmax(0,1fr)] lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="hidden md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:border-r md:border-rule md:bg-paper-2 md:px-4 md:py-6">
        <Wordmark tone="light" className="px-2" />
        <p className="mt-1 px-2 text-[12px] text-ink-soft">{title}</p>
        <nav className="mt-8 flex flex-col gap-1" aria-label="Sections">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => onTab(t.id)}
              aria-current={t.id === tab ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[14px] font-medium transition-colors duration-200",
                t.id === tab ? "bg-majorelle-soft text-majorelle" : "text-ink-soft hover:bg-paper-3 hover:text-ink",
              )}
            >
              <t.icon className="size-5" strokeWidth={t.id === tab ? 2.2 : 1.7} />
              {t.label}
              {!!t.badge && <span className="ml-auto grid min-w-5 place-items-center rounded-full bg-saffron px-1.5 text-[11px] font-bold text-ink">{t.badge}</span>}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-3">
          {status}
          {onLogout && (
            <button onClick={onLogout} className="flex w-full items-center gap-3 rounded-2xl border border-stamp/30 bg-stamp-soft px-3 py-2.5 text-[14px] font-semibold text-stamp-deep transition-colors hover:bg-stamp/20">
              <LogOut className="size-5" /> Log out
            </button>
          )}
        </div>
      </aside>

      <div className="min-w-0">
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-rule bg-paper/90 px-4 pb-2.5 pt-[max(env(safe-area-inset-top),10px)] backdrop-blur md:hidden">
          <Wordmark tone="light" className="scale-90 origin-left" />
          <div className="flex items-center gap-2">
            {status}
            {onLogout && <button onClick={onLogout} aria-label="Log out" className="grid size-9 place-items-center rounded-full border border-stamp/30 bg-stamp-soft text-stamp-deep"><LogOut className="size-4" /></button>}
          </div>
        </div>
        <main className={cn("mx-auto w-full px-4 pb-[calc(110px+env(safe-area-inset-bottom))] pt-4 sm:px-6 md:pb-12 md:pt-8", aside ? "max-w-6xl xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-8" : "max-w-3xl")}>
          <div className="@container min-w-0">{children}</div>
          {aside && <div className="hidden xl:block">{aside}</div>}
        </main>
      </div>

      {/* floating pill tab bar (phones) */}
      <nav
        className="fixed inset-x-3 bottom-[max(env(safe-area-inset-bottom),12px)] z-30 flex justify-between gap-1 rounded-full border border-white/10 bg-[#14151e]/80 p-1.5 shadow-[0_20px_50px_-12px_rgb(0_0_0/0.8)] backdrop-blur-xl md:hidden"
        aria-label="Sections"
      >
        {tabs.map((t) => {
          const on = t.id === tab;
          return (
            <button
              key={t.id}
              onClick={() => onTab(t.id)}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full text-[12.5px] font-semibold transition-colors duration-300",
                on ? "text-white" : "text-ink-soft",
              )}
            >
              {on && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-full bg-gradient-to-br from-[#8a7bff] to-[#5b4bff] shadow-[0_8px_20px_-8px_rgb(122_106_255/0.9)]" transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
              <t.icon className="relative size-[19px]" strokeWidth={on ? 2.3 : 1.8} />
              <span className={cn("relative", !on && "sr-only")}>{t.label}</span>
              {!!t.badge && <span className="absolute right-[18%] top-1.5 grid min-w-4 place-items-center rounded-full bg-saffron px-1 text-[10px] font-bold text-ink">{t.badge}</span>}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export function ConnectionPill({ connected, offline, queued, onToggle }: { connected: boolean; offline: boolean; queued: number; onToggle?: () => void }) {
  const label = offline ? (queued ? `Offline · ${queued} queued` : "Offline mode") : connected ? "Live" : "Connecting…";
  return (
    <button
      onClick={onToggle}
      title="Toggle offline mode (demo)"
      className={cn(
        "flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12px] font-semibold transition-colors",
        offline ? "bg-saffron-soft text-saffron-deep" : connected ? "bg-mint-soft text-mint-deep" : "bg-paper-3 text-ink-soft",
      )}
    >
      {offline ? <WifiOff className="size-3.5" /> : <Wifi className="size-3.5" />}
      {label}
    </button>
  );
}

/* ------------------------------ Sheet ------------------------------ */

/** Vaul drawer: drag down to dismiss on touch, Esc / overlay click on desktop. Centred column on wide screens. */
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; wide?: boolean }) {
  return (
    <Drawer.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }} shouldScaleBackground={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-[2px]" />
        <Drawer.Content
          aria-describedby={undefined}
          className={cn(
            "app-modern paper fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[94dvh] w-full flex-col rounded-t-[30px] bg-paper-2 text-ink shadow-[0_-24px_70px_-24px_oklch(0.2_0.03_272/0.5)] outline-none",
            wide ? "sm:max-w-xl" : "sm:max-w-md",
          )}
        >
          <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-rule" aria-hidden />
          <div className="flex items-center justify-between px-5 pt-2">
            <Drawer.Title className="text-[15px] font-semibold">{title ?? "Details"}</Drawer.Title>
            <button onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full text-ink-soft hover:bg-paper-3">
              <X className="size-4" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-2" data-vaul-no-drag={false}>{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/* ------------------------------ Toasts ----------------------------- */

type Tone = "ok" | "warn" | "err" | "info";
const ToastCtx = createContext<(text: string, tone?: Tone) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

/** Sonner toasts + a short haptic on phones that support it. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const push = useCallback((text: string, tone: Tone = "info") => {
    if (typeof navigator !== "undefined" && tone !== "info") navigator.vibrate?.(tone === "err" ? [30, 40, 30] : 18);
    if (tone === "ok") sonner.success(text);
    else if (tone === "warn") sonner.warning(text);
    else if (tone === "err") sonner.error(text);
    else sonner(text);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <Toaster
        position="top-center"
        richColors={false}
        offset={16}
        toastOptions={{
          classNames: {
            toast: "!rounded-2xl !border-0 !bg-ink !text-paper !shadow-[0_18px_44px_-18px_oklch(0.2_0.03_272/0.6)] !font-sans !text-[14px]",
            success: "[&_[data-icon]]:!text-mint",
            warning: "[&_[data-icon]]:!text-saffron",
            error: "!bg-stamp-deep",
          },
        }}
      />
    </ToastCtx.Provider>
  );
}

/* ----------------------------- Real QR ----------------------------- */

export function RealQR({ value, size = 220, className }: { value: string; size?: number; className?: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#1f2033", light: "#00000000" } })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(""));
    return () => { alive = false; };
  }, [value]);
  return (
    <div
      role="img"
      aria-label={`QR code for ${value}`}
      style={{ width: size, maxWidth: "100%", aspectRatio: "1" }}
      className={cn("[&_svg]:h-full [&_svg]:w-full", className)}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

/* --------------------------- Voice input --------------------------- */

type SR = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };

export function useSpeech(lang: string) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<SR | null>(null);
  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    setSupported(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);
  const start = useCallback(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) { setError("Voice input isn't supported in this browser. Type the entry instead."); return; }
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      let s = "";
      for (let i = 0; i < e.results.length; i++) s += e.results[i][0].transcript;
      setText(s);
    };
    r.onerror = (e) => setError(e.error === "not-allowed" ? "Microphone permission was refused." : e.error === "network" ? "Voice needs an internet connection." : `Voice error: ${e.error}`);
    r.onend = () => setListening(false);
    rec.current = r;
    setError(null);
    setText("");
    setListening(true);
    try { r.start(); } catch { setListening(false); }
  }, [lang]);
  const stop = useCallback(() => { rec.current?.stop(); setListening(false); }, []);
  return { supported, listening, text, setText, error, start, stop };
}

/* --------------------------- Biometrics ---------------------------- */

const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** True when this device can do a real platform biometric check (WebAuthn needs HTTPS or localhost). */
export async function biometricAvailable(): Promise<boolean> {
  try {
    return typeof window !== "undefined" && window.isSecureContext && !!window.PublicKeyCredential &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch { return false; }
}

/** Registers once per customer on this device, then asks for fingerprint / face on every signature. */
export async function verifyBiometric(customerId: string, displayName: string): Promise<boolean> {
  const key = `dafter-cred-${customerId}`;
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  try {
    let id = localStorage.getItem(key);
    if (!id) {
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge, rp: { name: "Dafter" },
          user: { id: new TextEncoder().encode(customerId), name: customerId, displayName },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;
      if (!cred) return false;
      id = b64(cred.rawId);
      localStorage.setItem(key, id);
      return true; // registration itself required the biometric
    }
    const got = await navigator.credentials.get({
      publicKey: { challenge, allowCredentials: [{ type: "public-key", id: unb64(id) }], userVerification: "required", timeout: 60000 },
    });
    return !!got;
  } catch {
    return false;
  }
}

/* ------------------------------ Misc ------------------------------- */

export function Field({ label, children, hint, group }: { label: string; children: ReactNode; hint?: string; group?: boolean }) {
  if (group)
    return (
      <div role="group" aria-label={label} className="block">
        <span className="text-[13px] font-medium text-ink-soft">{label}</span>
        <div className="mt-1.5">{children}</div>
        {hint && <span className="mt-1 block text-[12px] text-ink-soft">{hint}</span>}
      </div>
    );
  return (
    <label className="block">
      <span className="text-[13px] font-medium text-ink-soft">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-[12px] text-ink-soft">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-2xl border border-rule bg-paper-2 px-4 py-3 text-[16px] text-ink outline-none transition-colors placeholder:text-ink-soft focus:border-majorelle focus:ring-2 focus:ring-majorelle/20";

export function PrimaryButton({ className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...p}
      className={cn(
        "flex w-full items-center justify-center gap-2 rounded-2xl bg-majorelle px-5 py-4 text-[15px] font-semibold text-white transition-[transform,background-color,opacity] duration-200 hover:bg-[oklch(0.56_0.21_274)] active:scale-[0.98] disabled:opacity-40",
        className,
      )}
    />
  );
}

export function GhostButton({ className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...p}
      className={cn("flex w-full items-center justify-center gap-2 rounded-2xl bg-paper-3 px-5 py-4 text-[15px] font-semibold text-ink transition-transform duration-200 active:scale-[0.98] disabled:opacity-40", className)}
    />
  );
}

export function relTime(t: number, now: number) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? "s" : ""} ago`;
}

export function useNow(ms = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/* ------------------------------ 3D tilt ---------------------------- */

/**
 * Physical card feel: tilts toward the pointer (desktop) or with the phone (Android gyro),
 * with a moving glossy highlight. Flat when the visitor prefers reduced motion.
 */
export function Tilt3D({ children, className, max = 9, round = "rounded-[28px]" }: { children: ReactNode; className?: string; max?: number; round?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 160, damping: 18 });
  const sy = useSpring(py, { stiffness: 160, damping: 18 });
  const rotY = useTransform(sx, [0, 1], [-max, max]);
  const rotX = useTransform(sy, [0, 1], [max, -max]);
  const gx = useTransform(sx, [0, 1], ["15%", "85%"]);
  const gy = useTransform(sy, [0, 1], ["0%", "100%"]);
  const glare = useMotionTemplate`radial-gradient(420px circle at ${gx} ${gy}, rgb(255 255 255 / 0.22), transparent 45%)`;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      px.set(Math.min(1, Math.max(0, 0.5 + e.gamma / 50)));
      py.set(Math.min(1, Math.max(0, 0.5 + (e.beta - 45) / 60)));
    };
    window.addEventListener("deviceorientation", onTilt);
    return () => window.removeEventListener("deviceorientation", onTilt);
  }, [px, py]);

  const move = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
  };
  const leave = () => { px.set(0.5); py.set(0.5); };

  return (
    <div style={{ perspective: 1100 }} className={className}>
      <motion.div
        ref={ref}
        onPointerMove={move}
        onPointerLeave={leave}
        style={{ rotateX: rotX, rotateY: rotY, transformStyle: "preserve-3d" }}
        className={cn("relative h-full motion-reduce:!transform-none", round)}
      >
        {children}
        <motion.div aria-hidden style={{ background: glare }} className={cn("pointer-events-none absolute inset-0 mix-blend-overlay", round)} />
      </motion.div>
    </div>
  );
}
