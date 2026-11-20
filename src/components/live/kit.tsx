"use client";

import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from "motion/react";
import QRCode from "qrcode";
import NumberFlow from "@number-flow/react";
import { Toaster, toast as sonner } from "sonner";
import { Drawer } from "vaul";
import { LogOut, Wifi, WifiOff, X } from "lucide-react";
import { createContext, Fragment, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { unitOf } from "@/lib/money";
import { Wordmark } from "@/components/dafter/ui";
import { LangSwitch, useLang, useT, type Lang } from "@/lib/i18n";
import { DICT_SHARED } from "@/lib/i18n/dict-shared";
import { ClickFxLayer, DotMatrix, DotMatrixField, MascotDock } from "./fx2";
import { useReducedMotionPref } from "./fx2/shared";

export const ease = [0.16, 1, 0.3, 1] as const;

/* ------------------------------ i18n helpers ----------------------- */

export type TFn = (s: string, vars?: Record<string, string | number>) => string;

/** BCP 47 locale for Intl date formatting. Digits stay Latin in every language. */
export const localeOf = (lang: Lang) => (lang === "ar" ? "ar-MA-u-nu-latn" : lang === "fr" ? "fr-FR" : "en-GB");

/** Money as text ("86.50 DH"). In Arabic it is wrapped in LTR isolates so the amount never reorders. */
export function useDh() {
  const { lang } = useLang();
  return useCallback((n: number, digits = 2) => {
    const s = `${n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })} DH`;
    return lang === "ar" ? `\u2066${s}\u2069` : s;
  }, [lang]);
}

/**
 * Plural-aware lookup (CLDR categories through Intl.PluralRules).
 * English picks `one` or `other`. Other languages first try the key "<source>|<category>"
 * (e.g. "{n} days ago|two"), then fall back to the plain source key.
 */
export function pluralT(t: TFn, lang: Lang, n: number, one: string, other: string, vars: Record<string, string | number> = {}) {
  const v = { n, ...vars };
  if (lang === "en") return t(n === 1 ? one : other, v);
  const cat = new Intl.PluralRules(lang).select(n);
  const base = cat === "one" ? one : other;
  const k = `${base}|${cat}`;
  return t(k) !== k ? t(k, v) : t(base, v);
}

/** Puts React nodes into a translated template: rich(t("{name} paid {amount}"), { name: <b>…</b>, amount: … }) */
export function rich(template: string, nodes: Record<string, ReactNode>): ReactNode[] {
  return template.split(/(\{\w+\})/).map((part, i) => {
    const m = /^\{(\w+)\}$/.exec(part);
    return <Fragment key={i}>{m && m[1] in nodes ? nodes[m[1]] : part}</Fragment>;
  });
}

/** Server strings carry dynamic parts; match the fixed part, translate it, put the values back. */
const SERVER_PATTERNS: [RegExp, string, string[]][] = [
  [/^Over (.+)'s limit of (.+) DH$/, "Over {name}'s limit of {limit} DH", ["name", "limit"]],
  [/^The tab is only (.+) DH$/, "The tab is only {amount} DH", ["amount"]],
  [/^Your wallet has only (.+) DH\. Top up first\.$/, "Your wallet has only {amount} DH. Top up first.", ["amount"]],
  [/^(\d+) months$/, "{n} months", ["n"]],
  [/^Refused: (.+)$/, "Refused: {reason}", ["reason"]],
  [/^Credit (.+ DH) for (.+), awaiting signature$/, "Credit {amount} for {name}, awaiting signature", ["amount", "name"]],
  [/^(.+) signed (.+ DH) by (.+)$/, "{name} signed {amount} by {method}", ["name", "amount", "method"]],
  [/^(.+) refused a (.+ DH) line$/, "{name} refused a {amount} line", ["name", "amount"]],
  [/^Payment (.+ DH) by (\w+) from (.+) \(offline, queued\)$/, "Payment {amount} by {method} from {name} (offline, queued)", ["amount", "method", "name"]],
  [/^Payment (.+ DH) by (\w+) from (.+)$/, "Payment {amount} by {method} from {name}", ["amount", "method", "name"]],
  [/^(.+) topped up the wallet with (.+ DH)$/, "{name} topped up the wallet with {amount}", ["name", "amount"]],
  [/^New customer (.+) added \(limit (.+ DH)\)$/, "New customer {name} added (limit {amount})", ["name", "amount"]],
  [/^Limit for (.+) set to (.+ DH)$/, "Limit for {name} set to {amount}", ["name", "amount"]],
  [/^Blocked (.+ DH) transfer on (.+)'s wallet \(risk (.+)\)$/, "Blocked {amount} transfer on {name}'s wallet (risk {risk})", ["amount", "name", "risk"]],
  [/^Fraud case marked (\w+)$/, "Fraud case marked {status}", ["status"]],
  [/^Stock financing accepted, (.+ DH) paid to (.+)$/, "Stock financing accepted, {amount} paid to {name}", ["amount", "name"]],
];

/** Translates an error or event line that came from the shared model (English on the wire). */
export function tServer(t: TFn, s: string): string {
  const direct = t(s);
  if (direct !== s) return direct;
  for (const [re, key, names] of SERVER_PATTERNS) {
    const m = re.exec(s);
    if (!m) continue;
    const vars: Record<string, string> = {};
    // small values (method, status, reason, "a customer") are themselves translatable
    names.forEach((n, i) => { vars[n] = n === "amount" || n === "limit" || n === "risk" || n === "n" ? m[i + 1] : tServer(t, m[i + 1]); });
    return t(key, vars);
  }
  return s;
}

/** "Flour 5kg ×2, Olive oil 1L" -> each item through the dictionary, quantity kept. */
export function tItems(t: TFn, lang: Lang, items: string): string {
  return items.split(", ").map((part) => {
    const whole = t(part);
    if (whole !== part) return whole;
    const m = /^(.*) ×(\d+)$/.exec(part);
    return m ? `${t(m[1])} ×${m[2]}` : part;
  }).join(lang === "ar" ? "، " : ", ");
}

/* ------------------------------ Shell ------------------------------ */

/** `short`: label for the phone tab bar when the full one is too long */
export type Tab<T extends string> = { id: T; label: string; short?: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; badge?: number };

/**
 * The Deftar app frame.
 * Phone: full-bleed screen, glass top bar (language + obvious log out) and a floating tab dock.
 * Laptop / tablet (md+): the app floats as one window over a living dot field, with a side rail.
 * ClickFxLayer (feedback on every press) and MascotDock (Dafti) are mounted here, once.
 */
export function AppShell<T extends string>({
  tabs, tab, onTab, title, status, children, aside, onLogout, wide,
}: {
  tabs: Tab<T>[]; tab: T; onTab: (t: T) => void; title: string; status?: ReactNode; children: ReactNode; aside?: ReactNode; onLogout?: () => void;
  /** desk apps (the shop) use the full width on laptops; phone-first apps stay narrow */
  wide?: boolean;
}) {
  const tr = useT();
  const go = (id: T) => { if (id !== tab) { onTab(id); haptic("tap"); } };
  const pullRef = useRef<HTMLDivElement>(null);
  useElasticPull(pullRef);
  return (
    <div vaul-drawer-wrapper="" className="app-modern paper relative min-h-dvh text-ink md:flex md:h-dvh md:items-stretch md:justify-center md:overflow-hidden md:p-5 lg:p-7">
      <div aria-hidden className="zellige pointer-events-none fixed inset-0 opacity-[0.035]" />
      <div aria-hidden className="pointer-events-none fixed inset-0 hidden md:block"><DotMatrixField color="#8f84ff" /></div>
      <ClickFxLayer />

      <div className="relative min-h-dvh md:grid md:h-full md:min-h-0 md:w-full md:max-w-[1240px] md:grid-cols-[236px_minmax(0,1fr)] md:overflow-hidden md:rounded-[34px] md:glass-strong lg:grid-cols-[256px_minmax(0,1fr)]">
        {/* side rail (md+) */}
        <aside className="hidden md:flex md:min-h-0 md:flex-col md:border-e md:border-white/[0.07] md:bg-white/[0.02] md:px-4 md:py-6">
          <span dir="ltr" className="flex px-2 rtl:justify-end"><Wordmark tone="light" /></span>
          <p className="mt-1.5 truncate px-2 text-[12px] text-ink-soft">{title}</p>
          <nav className="mt-8 flex flex-col gap-1.5" aria-label={tr("Sections")}>
            {tabs.map((t) => {
              const on = t.id === tab;
              return (
                <button key={t.id} onClick={() => go(t.id)} aria-current={on ? "page" : undefined}
                  className={cn("press relative flex items-center gap-3 rounded-2xl px-3 py-3 text-[14.5px] font-semibold transition-colors duration-200", on ? "text-white" : "text-ink-soft hover:bg-white/[0.05] hover:text-ink")}>
                  {on && <motion.span layoutId="rail-pill" className="absolute inset-0 rounded-2xl bg-gradient-to-br from-[#7a6aff] to-[#4433f0] shadow-[0_14px_30px_-14px_rgb(91_75_255/0.95),inset_0_1px_0_rgb(255_255_255/0.25)]" transition={{ type: "spring", duration: 0.45, bounce: 0.18 }} />}
                  <t.icon className="relative size-5" strokeWidth={on ? 2.3 : 1.8} />
                  <span className="relative">{tr(t.label)}</span>
                  {!!t.badge && <span className="relative ms-auto grid min-w-5 place-items-center rounded-full bg-saffron px-1.5 text-[11px] font-bold text-[#2a1a00]">{t.badge}</span>}
                </button>
              );
            })}
          </nav>
          <div className="mt-auto space-y-3">
            {status && <div className="flex">{status}</div>}
            <LangSwitch />
            {onLogout && (
              <button onClick={onLogout} className="press flex w-full items-center gap-3 rounded-2xl border border-stamp/35 bg-stamp-soft px-3 py-3 text-[14px] font-semibold text-stamp-deep transition-colors hover:bg-stamp/25">
                <LogOut className="size-5 rtl:rotate-180" /> {tr("Log out")}
              </button>
            )}
          </div>
        </aside>

        <div className="relative min-w-0 md:min-h-0 md:overflow-y-auto md:overscroll-contain" data-app-scroll>
          {/* top bar (phones) */}
          <div className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-white/[0.06] bg-[#070820]/75 px-4 pb-2.5 pt-[max(env(safe-area-inset-top),10px)] backdrop-blur-xl md:hidden">
            <span dir="ltr" className="inline-flex shrink-0"><Wordmark tone="light" className="origin-left scale-90" /></span>
            <div className="flex min-w-0 items-center gap-1.5">
              {status}
              <LangSwitch />
              {onLogout && (
                <button onClick={onLogout} aria-label={tr("Log out")} className="press flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-stamp/40 bg-stamp-soft px-2.5 text-[12.5px] font-semibold text-stamp-deep">
                  <LogOut className="size-4 rtl:rotate-180" />
                </button>
              )}
            </div>
          </div>
          <main className={cn("mx-auto w-full px-4 pb-[calc(120px+env(safe-area-inset-bottom))] pt-4 sm:px-6 md:px-8 md:pb-14 md:pt-8", aside ? "max-w-[1000px] xl:grid xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-7" : wide ? "max-w-[1120px] md:px-10" : "max-w-[760px]")}>
            <div ref={pullRef} className="@container min-w-0">{children}</div>
            {aside && <div className="hidden xl:block">{aside}</div>}
          </main>
        </div>
      </div>

      {/* floating tab dock (phones) */}
      <nav
        className="glass-strong fixed inset-x-3 bottom-[max(env(safe-area-inset-bottom),12px)] z-40 mx-auto flex max-w-[480px] justify-between gap-1 rounded-[26px] p-1.5 md:hidden"
        aria-label={tr("Sections")}
      >
        {tabs.map((t) => {
          const on = t.id === tab;
          return (
            <button key={t.id} onClick={() => go(t.id)} aria-current={on ? "page" : undefined}
              className={cn("press relative flex h-[54px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] font-semibold transition-colors duration-200", tabs.length > 5 ? "text-[10.5px]" : "text-[11px]", on ? "text-white" : "text-ink-soft")}>
              {on && <motion.span layoutId="tab-pill" className="absolute inset-0 rounded-[20px] bg-gradient-to-br from-[#7a6aff] to-[#4433f0] shadow-[0_10px_24px_-10px_rgb(91_75_255/0.95),inset_0_1px_0_rgb(255_255_255/0.25)]" transition={{ type: "spring", duration: 0.42, bounce: 0.2 }} />}
              <motion.span key={on ? "on" : "off"} initial={on ? { scale: 0.8, rotate: -12 } : false} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", duration: 0.45, bounce: 0.45 }} className="relative">
                <t.icon className="size-[21px]" strokeWidth={on ? 2.3 : 1.8} />
              </motion.span>
              <span className="relative max-w-full truncate px-0.5">{t.short ?? tr(t.label)}</span>
              {!!t.badge && <span className="absolute end-[16%] top-1 grid min-w-[18px] place-items-center rounded-full bg-saffron px-1 text-[10px] font-bold text-[#2a1a00] ring-2 ring-[#11133a]">{t.badge}</span>}
            </button>
          );
        })}
      </nav>
      <MascotDock />
    </div>
  );
}

/** Screen title block used at the top of every tab. */
export function ScreenHead({ kicker, title, children, className }: { kicker?: ReactNode; title: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        {kicker && <p className="text-[13px] font-medium text-ink-soft">{kicker}</p>}
        <h1 className="mt-0.5 text-[30px] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-[36px]">{title}</h1>
      </div>
      {children}
    </header>
  );
}

/**
 * Staggered scroll entrance for a list of blocks (max 4 steps of 60 ms): each block swings up out of
 * depth (a few degrees of rotateX in perspective) as it scrolls into view. Reduced motion: a plain fade.
 */
export function Rise({ i = 0, children, className }: { i?: number; children: ReactNode; className?: string }) {
  const rm = useReducedMotionPref();
  return (
    <motion.div initial={rm ? { opacity: 0 } : { opacity: 0, y: 26, rotateX: 9, scale: 0.97 }} whileInView={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.12 }} transition={{ duration: 0.7, ease, delay: Math.min(i, 4) * 0.06 }}
      style={{ transformPerspective: 1100, transformOrigin: "50% 100%" }} className={className}>
      {children}
    </motion.div>
  );
}

/** Money as LED dot-matrix numerals + a small "DH". The accessible name is the plain amount. */
export function DotMoney({ value, digits = 2, className, unit = true, color }: { value: number; digits?: number; className?: string; dot?: number; unit?: boolean; color?: string }) {
  const { lang } = useLang();
  const locale = lang === "fr" ? "fr-FR" : "en-US";
  // whole-dirham totals drop the ",00" so big numbers stay calm; cents still show when present
  const d = digits === 2 && Math.abs(value - Math.round(value)) < 0.005 ? 0 : digits;
  const fmt = { minimumFractionDigits: d, maximumFractionDigits: d };
  const n = value.toLocaleString(locale, fmt);
  return (
    <span role="img" aria-label={`${n} ${unitOf(lang)}`} style={{ color }} className={cn("amount-display flex max-w-full items-baseline gap-[0.18em] leading-none", className)}>
      {/* the number always reads left to right; the unit follows it in reading order (after it in RTL too) */}
      <NumberFlow aria-hidden dir="ltr" value={value} locales={locale} format={fmt} className="min-w-0 tracking-[-0.045em]" />
      {unit && <span aria-hidden className="mb-[0.06em] shrink-0 text-[0.36em] font-semibold leading-none tracking-normal opacity-70">{unitOf(lang)}</span>}
    </span>
  );
}

export function ConnectionPill({ connected, offline, queued, onToggle }: { connected: boolean; offline: boolean; queued: number; onToggle?: () => void }) {
  const t = useT();
  const label = offline ? (queued ? t("Offline · {n} queued", { n: queued }) : t("Offline mode")) : connected ? t("Live") : t("Connecting…");
  return (
    <button
      onClick={onToggle}
      title={t("Toggle offline mode (demo)")}
      aria-label={label}
      className={cn(
        "press flex h-9 min-w-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[12px] font-semibold transition-colors",
        offline ? "bg-saffron-soft text-saffron-deep" : connected ? "bg-mint-soft text-mint-deep" : "bg-paper-3 text-ink-soft",
      )}
    >
      <span className="relative grid size-3.5 place-items-center">
        {!offline && connected && <span className="absolute inset-0 animate-ping rounded-full bg-mint/40" />}
        {offline ? <WifiOff className="size-3.5" /> : <Wifi className="relative size-3.5" />}
      </span>
      <span className="hidden min-[420px]:inline md:inline">{label}</span>
    </button>
  );
}

/* ------------------------------ Sheet ------------------------------ */

/** Vaul drawer: drag down to dismiss on touch, Esc / overlay click on desktop. Centred column on wide screens. */
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; wide?: boolean }) {
  const t = useT();
  const { dir } = useLang();
  return (
    // handleOnly: only the grab bar drags the sheet, so swipes inside lists scroll them
    // instead of being taken by the drawer gesture (the customer picker could not scroll on phones).
    <Drawer.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }} shouldScaleBackground setBackgroundColorOnScale={false} handleOnly>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[#03041a]/60 backdrop-blur-[3px]" />
        <Drawer.Content
          aria-describedby={undefined}
          dir={dir}
          style={{ background: "radial-gradient(120% 60% at 100% 0%, rgb(91 75 255 / 0.28), transparent 55%), radial-gradient(90% 50% at 0% 100%, rgb(20 184 176 / 0.14), transparent 60%), linear-gradient(180deg, #15174a 0%, #0b0c2e 100%)" }}
          className={cn(
            "app-modern paper fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[94dvh] w-full flex-col rounded-t-[32px] border-t border-white/10 text-ink shadow-[0_-30px_80px_-20px_rgb(0_0_0/0.85)] outline-none md:bottom-5 md:max-h-[88dvh] md:rounded-[32px] md:border",
            wide ? "sm:max-w-xl" : "sm:max-w-md",
          )}
        >
          <Drawer.Handle className="!mx-auto !mt-3 !h-1.5 !w-12 shrink-0 !rounded-full !bg-white/25" />
          <div className="flex items-center justify-between gap-3 px-5 pt-2">
            <Drawer.Title className="text-[17px] font-semibold tracking-[-0.02em]">{title ?? t("Details")}</Drawer.Title>
            <button onClick={onClose} aria-label={t("Close")} className="press grid size-9 shrink-0 place-items-center rounded-full bg-white/[0.06] text-ink-soft hover:bg-white/10 hover:text-ink">
              <X className="size-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-5 pb-[max(env(safe-area-inset-bottom),20px)] pt-2" data-vaul-no-drag>{children}</div>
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
  const t = useT();
  const push = useCallback((text: string, tone: Tone = "info") => {
    text = t(text);
    if (typeof navigator !== "undefined" && tone !== "info") navigator.vibrate?.(tone === "err" ? [30, 40, 30] : 18);
    if (tone === "ok") sonner.success(text);
    else if (tone === "warn") sonner.warning(text);
    else if (tone === "err") sonner.error(text);
    else sonner(text);
  }, [t]);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <Toaster
        containerAriaLabel={t("Notifications")}
        hotkey={[]}
        position="top-center"
        richColors={false}
        offset={16}
        toastOptions={{
          classNames: {
            toast: "!rounded-2xl !border !border-white/10 !bg-[#1a1c52]/95 !text-[#f6f4ff] !shadow-[0_24px_50px_-18px_rgb(0_0_0/0.85)] !backdrop-blur-xl !font-sans !text-[14px]",
            success: "[&_[data-icon]]:!text-[#19d3a2]",
            warning: "[&_[data-icon]]:!text-[#ffb020]",
            error: "!bg-[#5a1626]/95 [&_[data-icon]]:!text-[#ff9a90]",
          },
        }}
      />
    </ToastCtx.Provider>
  );
}

/* ----------------------------- Real QR ----------------------------- */

export function RealQR({ value, size = 220, className }: { value: string; size?: number; className?: string }) {
  const t = useT();
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#14164a", light: "#00000000" } })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(""));
    return () => { alive = false; };
  }, [value]);
  return (
    <div
      role="img"
      dir="ltr"
      aria-label={t("QR code for {value}", { value })}
      style={{ width: size, maxWidth: "100%", aspectRatio: "1" }}
      className={cn("[&_svg]:h-full [&_svg]:w-full", className)}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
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
          challenge, rp: { name: "Deftar" },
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
  "w-full rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 text-[16px] text-ink outline-none transition-[border-color,box-shadow,background-color] duration-200 placeholder:text-ink-soft/70 focus:border-majorelle-bright/70 focus:bg-white/[0.07] focus:ring-4 focus:ring-majorelle/25";

export function PrimaryButton({ className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button data-fx-click
      {...p}
      className={cn(
        "relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-b from-[#7d6dff] to-[#4a39f2] px-5 py-4 text-[15.5px] font-semibold text-white shadow-[0_16px_34px_-14px_rgb(91_75_255/0.95),inset_0_1px_0_rgb(255_255_255/0.3)] transition-[transform,filter,opacity] duration-150 ease-out hover:brightness-110 active:scale-[0.97] disabled:opacity-40 disabled:shadow-none",
        className,
      )}
    />
  );
}

export function GhostButton({ className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...p}
      className={cn("flex w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] px-5 py-4 text-[15px] font-semibold text-ink transition-[transform,background-color] duration-150 ease-out hover:bg-white/[0.1] active:scale-[0.97] disabled:opacity-40", className)}
    />
  );
}

/**
 * "just now" / "5 min ago" / "3 h ago" / "2 days ago" in the page language.
 * No hook needed: without `lang` it follows <html lang>. Components that have useLang() should pass it,
 * so the text switches in the same render as the rest of the screen.
 */
export function relTime(ts: number, now: number, lang?: Lang) {
  const doc = typeof document === "undefined" ? "ar" : document.documentElement.lang;
  const l: Lang = lang ?? (doc === "fr" || doc === "en" ? doc : "ar");
  const t: TFn = (s, vars) => {
    let out = l === "en" ? s : DICT_SHARED[s]?.[l] ?? s;
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
    return out;
  };
  return relTimeT(t, ts, now, l);
}

/** Same as relTime, with the caller's own t(). */
export function relTimeT(t: TFn, ts: number, now: number, lang: Lang) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 45) return t("just now");
  const m = Math.round(s / 60);
  if (m < 60) return pluralT(t, lang, m, "{n} min ago", "{n} min ago");
  const h = Math.round(m / 60);
  if (h < 24) return pluralT(t, lang, h, "{n} h ago", "{n} h ago");
  const d = Math.round(h / 24);
  return pluralT(t, lang, d, "{n} day ago", "{n} days ago");
}

/** Uses context so relative times switch in the same render as the page labels. */
export function useRelTime() {
  const { t, lang } = useLang();
  return useCallback((ts: number, now: number) => relTimeT(t, ts, now, lang), [t, lang]);
}

export function useNow(ms = 30000) {
  // Keep prerendering and the first client render deterministic.
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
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

/* ------------------------------------------------------------------ */
/* Micro-interactions: loading -> success button, live field hint, shimmer skeleton, undo toast */
/* ------------------------------------------------------------------ */

export type ActionState = "idle" | "busy" | "done" | "error";

/**
 * Runs an action and shows its outcome on the button: a spinner while it works, then a drawn tick (success) or a
 * short shake (failure). `run` resolves after the tick has been seen, so a sheet can close right after.
 */
export function useAction() {
  const [state, setState] = useState<ActionState>("idle");
  const [shake, setShake] = useState(0);
  const run = useCallback(async (fn: () => Promise<boolean>) => {
    setState("busy");
    let ok = false;
    try { ok = await fn(); } catch { ok = false; }
    if (ok) {
      setState("done"); haptic("success");
      await new Promise((r) => window.setTimeout(r, 650));
      window.setTimeout(() => setState("idle"), 400);
    } else {
      setState("error"); setShake((n) => n + 1); haptic("error");
      window.setTimeout(() => setState("idle"), 700);
    }
    return ok;
  }, []);
  return { state, shake, run, busy: state === "busy" || state === "done" };
}

/** The primary button, aware of an action's state (see useAction). */
export function ActionButton({ action, icon, children, doneLabel, className, disabled, ...p }:
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { action: { state: ActionState; shake: number }; icon?: ReactNode; children: ReactNode; doneLabel?: ReactNode }) {
  const t = useT();
  const { state, shake } = action;
  return (
    <motion.div key={shake} animate={shake ? { x: [0, -9, 8, -6, 4, 0] } : undefined} transition={{ duration: 0.38 }}>
      <PrimaryButton {...p} disabled={disabled || state === "busy" || state === "done"} aria-live="polite"
        className={cn(className, state === "done" && "from-[#3fe0b6] to-[#11a884] !opacity-100 shadow-[0_16px_34px_-14px_rgb(25_211_162/0.9)]", state === "error" && "from-[#ff7a6e] to-[#e2483c]")}>
        {state === "busy" ? <span className="size-4 animate-spin rounded-full border-2 border-white/35 border-t-white" aria-hidden /> :
          state === "done" ? (
            <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
              <motion.path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"
                initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, ease: [0.65, 0, 0.35, 1] }} />
            </svg>
          ) : icon}
        <span>{state === "done" ? (doneLabel ?? t("Done")) : children}</span>
      </PrimaryButton>
    </motion.div>
  );
}

/** One quiet line under a field: what's still needed while typing, a tick when it's right, a clear fix when wrong. */
export function FieldHint({ check, id }: { check: { state: "empty" | "typing" | "ok" | "bad"; message?: string; vars?: Record<string, string> }; id?: string }) {
  const t = useT();
  if (check.state === "empty" || !check.message) return <p id={id} className="mt-1.5 min-h-[18px]" />;
  const tone = check.state === "ok" ? "text-mint" : check.state === "bad" ? "text-stamp-deep" : "text-ink-soft";
  return (
    <motion.p id={id} key={check.state} initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}
      role={check.state === "bad" ? "alert" : "status"} className={cn("mt-1.5 flex min-h-[18px] items-center gap-1.5 text-[12.5px] font-medium", tone)}>
      {check.state === "ok" && <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" aria-hidden><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /></svg>}
      {check.state === "bad" && <span aria-hidden className="grid size-3.5 shrink-0 place-items-center rounded-full bg-stamp-deep text-[9px] font-bold text-white">!</span>}
      <span dir="auto">{t(check.message, check.vars)}</span>
    </motion.p>
  );
}

/** Placeholder block with a moving shimmer (reduced motion: a still block). */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton rounded-2xl", className)} />;
}

/** A toast with an Undo button: `commit` runs after `ms` unless Undo is pressed (then `undo` runs instead). */
export function undoToast(text: string, undoLabel: string, commit: () => void, undo: () => void, ms = 5000) {
  let undone = false;
  const timer = window.setTimeout(() => { if (!undone) commit(); }, ms);
  sonner(text, { duration: ms, action: { label: undoLabel, onClick: () => { undone = true; window.clearTimeout(timer); undo(); } } });
}

/* ------------------------------------------------------------------ */
/* Motion helpers: haptics, motion permission, tab direction, elastic pull */
/* ------------------------------------------------------------------ */

/** Short vibrations matched to motion (Android; iPhone browsers don't allow vibration, so it's silently skipped). */
export function haptic(kind: "tap" | "success" | "error" | "seal" | "coins" | "flip") {
  if (typeof navigator === "undefined" || !navigator.vibrate) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches && kind !== "error") return;
  const p: Record<typeof kind, number | number[]> = { tap: 8, flip: 12, success: [12, 50, 24], error: [30, 40, 30], seal: [6, 40, 70], coins: [6, 60, 6, 60, 6, 60, 10] };
  try { navigator.vibrate(p[kind]); } catch { /* ignore */ }
}

/** iPhone asks once before a page can read the motion sensor; call this inside a tap handler. */
export function requestMotionPermission() {
  const D = typeof window !== "undefined" ? (window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }) : undefined;
  if (D && typeof D.requestPermission === "function") D.requestPermission().catch(() => {});
}

/** Which way the new tab sits from the previous one: +1 = further along (content slides in from the end side). */
export function useTabDirection<T extends string>(order: readonly T[], tab: T) {
  const prev = useRef(tab);
  const dir = useRef(1);
  if (prev.current !== tab) {
    dir.current = order.indexOf(tab) >= order.indexOf(prev.current) ? 1 : -1;
    prev.current = tab;
  }
  return dir.current;
}
/**
 * Tab content enter / exit, sliding with the direction (mirrored in Arabic). Pass `custom={d}` to both AnimatePresence
 * and the keyed motion element so the leaving screen also knows which way to go.
 */
export const tabVariants = {
  enter: (d: number) => ({ opacity: 0, x: 34 * d, filter: "blur(4px)" }),
  center: { opacity: 1, x: 0, filter: "blur(0px)" },
  exit: (d: number) => ({ opacity: 0, x: -26 * d, filter: "blur(4px)" }),
};
export const tabTransition = { duration: 0.26, ease: [0.22, 1, 0.36, 1] as const };

/**
 * Pulling down past the top of a screen stretches the content a little and springs back (Android: iPhones already
 * bounce natively). Only transforms the element; scrolling itself is never blocked.
 */
export function useElasticPull(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || /iPhone|iPad|iPod/.test(navigator.userAgent) || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let y0 = -1, pulled = 0;
    const atTop = () => {
      const sc = el.closest<HTMLElement>("[data-app-scroll]");
      return window.scrollY <= 0 && (!sc || sc.scrollTop <= 0);
    };
    const start = (e: TouchEvent) => { y0 = atTop() ? e.touches[0].clientY : -1; pulled = 0; };
    const move = (e: TouchEvent) => {
      if (y0 < 0) return;
      const dy = e.touches[0].clientY - y0;
      if (dy <= 0 || !atTop()) { if (pulled) { el.style.transform = ""; pulled = 0; } return; }
      pulled = 70 * (1 - Math.exp(-dy / 220)); // rubber band: firm at first, then it resists
      el.style.transition = "none";
      el.style.transform = `translateY(${pulled}px) scaleY(${1 + pulled / 2400})`;
      el.style.transformOrigin = "50% 0";
    };
    const end = () => {
      if (!pulled) return;
      el.style.transition = "transform .55s cubic-bezier(.2, 1.5, .35, 1)";
      el.style.transform = "";
      if (pulled > 40) haptic("tap");
      pulled = 0; y0 = -1;
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end, { passive: true });
    window.addEventListener("touchcancel", end, { passive: true });
    return () => {
      window.removeEventListener("touchstart", start); window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end); window.removeEventListener("touchcancel", end);
    };
  }, [ref]);
}
