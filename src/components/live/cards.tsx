"use client";
/**
 * Realistic bank cards.
 * Never stores or shows a full PAN or real CVC: saved cards show last4 only and the CVC box is always "•••".
 *
 *  <BankCard card={c} />                       front face, pointer tilt + holographic sheen
 *  <BankCard card={c} flippable />             tap to flip; back shows magstripe, signature, CVC •••, hologram
 *  <BankCard draft={{ number, holder, exp, cvcFocus }} />  live preview while typing (digits only shown on this device)
 *  <CardStack cards={cards} onSelect onAdd onRemove highlightId />  wallet stack; highlightId flies in with sparkles
 */
import { digitsOnly } from "@/lib/digits";
import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { Check, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useLang, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Card } from "./auth-client";
import { fx } from "./fx2";

export type CardBrand = Card["brand"];
export type CardDraft = { number?: string; holder?: string; exp?: string; cvcFocus?: boolean; /** how many CVC digits were typed (never the value) */ cvcLength?: number };
export type BankCardProps = {
  card?: Card; draft?: CardDraft; flippable?: boolean; flipped?: boolean; className?: string; compact?: boolean; selected?: boolean; onClick?: () => void;
  /** pointer tilt + moving sheen (default: on unless compact) */ tilt?: boolean;
  /** called when a flippable card flips itself */ onFlip?: (flipped: boolean) => void;
  style?: CSSProperties;
};
export type CardStackProps = {
  cards: Card[]; selectedId?: string; onSelect?: (c: Card) => void; onAdd?: () => void; className?: string; highlightId?: string;
  /** shows a two-step "Remove" action under the front card */ onRemove?: (c: Card) => void;
  /** label of the add slot (default "Add card") */ addLabel?: string;
};

/* ------------------------------------------------------------------ */
/* Helpers (shared with the add-card flow)                             */
/* ------------------------------------------------------------------ */

export const onlyDigits = (s: string) => digitsOnly(s);
export function luhnValid(n: string) {
  if (!/^\d{13,19}$/.test(n)) return false;
  let s = 0, alt = false;
  for (let i = n.length - 1; i >= 0; i--) { let d = +n[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } s += d; alt = !alt; }
  return s % 10 === 0;
}
/** Brand from the number prefix: 4 Visa · 51-55 / 2221-2720 Mastercard · 6 / 9 CMI (Moroccan domestic) · else other. */
export function detectBrand(n: string): CardBrand {
  const d = onlyDigits(n);
  if (/^4/.test(d)) return "visa";
  const two = Number(d.slice(0, 2)), four = Number(d.slice(0, 4));
  if (d.length >= 2 && two >= 51 && two <= 55) return "mastercard";
  if (d.length >= 4 && four >= 2221 && four <= 2720) return "mastercard";
  if (/^[69]/.test(d)) return "cmi";
  return "other";
}
/** "4242424242424242" -> "4242 4242 4242 4242" (max 19 digits). */
export const formatCardNumber = (s: string) => onlyDigits(s).slice(0, 19).replace(/(\d{4})(?=\d)/g, "$1 ");
/** "1227" -> "12/27" */
export function formatExpiry(s: string) { const d = onlyDigits(s).slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; }
/** null when fine, else the English error key (same wording as the server). */
export function expiryError(exp: string, now = Date.now()): string | null {
  const m = /^(\d{2})\/(\d{2})$/.exec(exp);
  if (!m) return "Enter the expiry as MM/YY";
  const mo = +m[1], yr = 2000 + +m[2];
  if (mo < 1 || mo > 12) return "Enter the expiry as MM/YY";
  const d = new Date(now), cy = d.getUTCFullYear(), cm = d.getUTCMonth() + 1;
  if (yr < cy || (yr === cy && mo < cm)) return "This card has expired";
  if (yr > cy + 20) return "Check the expiry date";
  return null;
}
export const brandName = (b: CardBrand) => ({ visa: "Visa", mastercard: "Mastercard", cmi: "CMI", other: "Deftar" })[b];

/* ------------------------------------------------------------------ */
/* Textures (computed once, cached as data URIs)                       */
/* ------------------------------------------------------------------ */

const svgUri = (svg: string) => `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
const NOISE = svgUri(`<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .55 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`);

/** Banknote-style rosette: concentric rings modulated by a sine. */
function rosette(cx: number, cy: number, color: string, rings = 22, lobes = 18, amp = 5) {
  let d = "";
  for (let k = 0; k < rings; k++) {
    const r = 18 + k * 13;
    for (let i = 0; i <= 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      const rr = r + amp * Math.sin(a * lobes + k * 0.55);
      d += `${i ? "L" : "M"}${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
    }
  }
  return svgUri(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 428 270' preserveAspectRatio='none'><path d='${d}' fill='none' stroke='${color}' stroke-width='.6'/></svg>`);
}

type Theme = { base: string; art?: string; layers: string[]; sizes: string[]; ink: string; tier: string; glow: string };
/** Rendered card faces (Higgsfield + Freefield art, cropped to the ISO card ratio 1.586). */
const art = (name: string) => `url("/img/hf/web/card-${name}.webp")`;
let themeCache: Record<CardBrand, Theme> | null = null;
function themes(): Record<CardBrand, Theme> {
  if (themeCache) return themeCache;
  themeCache = {
    visa: {
      base: "linear-gradient(135deg,#0b1846 0%,#13308a 42%,#0d2266 64%,#070f33 100%)",
      art: art("majorelle"),
      layers: [
        "linear-gradient(115deg,transparent 28%,rgba(130,180,255,.16) 44%,rgba(255,255,255,.05) 50%,transparent 62%)",
        "radial-gradient(120% 90% at 0% 100%,rgba(7,15,51,.55),transparent 60%)",
      ],
      sizes: ["cover", "cover"],
      ink: "#eef3ff", tier: "PLATINUM", glow: "rgba(40,80,255,.45)",
    },
    mastercard: {
      base: "linear-gradient(145deg,#33343a 0%,#1a1b1f 46%,#0e0e11 100%)",
      art: art("black"),
      layers: [
        "repeating-linear-gradient(90deg,rgba(255,255,255,.022) 0 1px,transparent 1px 3px)",
        "radial-gradient(90% 80% at 100% 0%,rgba(255,120,40,.12),transparent 60%)",
      ],
      sizes: ["auto", "cover"],
      ink: "#f2f2f4", tier: "DEBIT", glow: "rgba(255,95,0,.25)",
    },
    cmi: {
      base: "linear-gradient(135deg,#063a2c 0%,#0b5a42 45%,#0a4434 70%,#3b0e14 118%)",
      art: art("mint"),
      layers: [
        "linear-gradient(135deg,rgba(4,48,36,.78) 0%,rgba(6,70,52,.5) 55%,rgba(6,58,44,.2) 100%)",
        "radial-gradient(80% 70% at 100% 100%,rgba(193,39,45,.45),transparent 62%)",
        "linear-gradient(115deg,transparent 30%,rgba(255,215,140,.14) 46%,transparent 60%)",
      ],
      sizes: ["cover", "cover", "cover"],
      ink: "#f3fbf6", tier: "CLASSIC", glow: "rgba(20,160,110,.35)",
    },
    other: {
      base: "linear-gradient(135deg,#1a1440 0%,#3a2c9e 48%,#5b4be0 78%,#7a6aff 100%)",
      layers: [
        "radial-gradient(70% 90% at 100% 0%,rgba(20,204,158,.35),transparent 55%)",
        rosette(60, 250, "rgba(255,255,255,.1)", 20, 12, 4),
        "radial-gradient(60% 70% at 0% 100%,rgba(255,176,32,.18),transparent 60%)",
      ],
      sizes: ["cover", "100% 100%", "cover"],
      ink: "#f5f3ff", tier: "PAY", glow: "rgba(122,106,255,.5)",
    },
  };
  return themeCache;
}

/* ------------------------------------------------------------------ */
/* Vector marks (drawn, no image files)                                 */
/* ------------------------------------------------------------------ */

export function BrandLogo({ brand, className = "" }: { brand: CardBrand; className?: string }) {
  const id = useId().replace(/:/g, "");
  if (brand === "visa")
    return (
      <svg viewBox="0 0 64 22" className={className} role="img" aria-label="Visa">
        <text x="1" y="19" textLength="61" lengthAdjust="spacingAndGlyphs" fill="#fff" style={{ font: "italic 900 22px 'Arial Black',Arial,Helvetica,sans-serif" }}>VISA</text>
      </svg>
    );
  if (brand === "mastercard")
    return (
      <svg viewBox="0 0 52 32" className={className} role="img" aria-label="Mastercard">
        <defs><clipPath id={`mc${id}`}><circle cx="16" cy="16" r="15" /></clipPath></defs>
        <circle cx="16" cy="16" r="15" fill="#eb001b" />
        <circle cx="36" cy="16" r="15" fill="#f79e1b" />
        <circle cx="36" cy="16" r="15" fill="#ff5f00" clipPath={`url(#mc${id})`} />
      </svg>
    );
  if (brand === "cmi")
    return (
      <svg viewBox="0 0 60 26" className={className} role="img" aria-label="CMI">
        <rect x=".5" y=".5" width="59" height="25" rx="5" fill="rgba(255,255,255,.1)" stroke="rgba(255,255,255,.55)" />
        <text x="30" y="16.5" textAnchor="middle" fill="#fff" style={{ font: "800 13px Arial,Helvetica,sans-serif", letterSpacing: "1.5px" }}>CMI</text>
        <rect x="9" y="20" width="20" height="2" rx="1" fill="#1fa06a" />
        <rect x="31" y="20" width="20" height="2" rx="1" fill="#e0343b" />
      </svg>
    );
  return (
    <svg viewBox="0 0 70 24" className={className} role="img" aria-label="Deftar">
      <rect x="1" y="3" width="16" height="18" rx="3.5" fill="none" stroke="#fff" strokeWidth="1.6" />
      <path d="M5 3v18M8.5 9h5M8.5 13h5" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
      <text x="22" y="17" fill="#fff" style={{ font: "700 14px ui-sans-serif,system-ui,sans-serif", letterSpacing: "-.3px" }}>deftar</text>
    </svg>
  );
}

function Chip({ className = "" }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 50 38" className={className} aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbe9b0" /><stop offset=".35" stopColor="#dcb055" /><stop offset=".6" stopColor="#f4d68a" /><stop offset="1" stopColor="#a87a26" />
        </linearGradient>
        <linearGradient id={`h${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".45" /><stop offset=".5" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <rect x=".5" y=".5" width="49" height="37" rx="7" fill={`url(#g${id})`} stroke="#8c6420" strokeOpacity=".5" />
      <g fill="none" stroke="#7a561b" strokeOpacity=".6" strokeWidth=".9">
        <path d="M0 12.5h16M0 25.5h16M34 12.5h16M34 25.5h16M25 0v8M25 30v8M16 19H0M34 19h16" />
        <rect x="16" y="8" width="18" height="22" rx="4.5" />
      </g>
      <rect x=".5" y=".5" width="49" height="18" rx="7" fill={`url(#h${id})`} />
    </svg>
  );
}

function Contactless({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <path d="M6.5 8.5a5 5 0 0 1 0 7" /><path d="M10 6a9 9 0 0 1 0 12" /><path d="M13.5 3.5a13 13 0 0 1 0 17" /><path d="M17 1.5a16.5 16.5 0 0 1 0 21" opacity=".55" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* BankCard                                                             */
/* ------------------------------------------------------------------ */

type Ch = { ch: string; on: boolean };
function numberGroups(card?: Card, draft?: CardDraft): Ch[][] {
  if (card) return [0, 1, 2, 3].map((g) => (g < 3 ? "••••" : card.last4.slice(-4).padStart(4, "•")).split("").map((ch) => ({ ch, on: g === 3 })));
  const d = onlyDigits(draft?.number ?? "").slice(0, 19);
  const len = Math.max(16, d.length);
  const out: Ch[][] = [];
  for (let i = 0; i < len; i++) {
    if (i % 4 === 0) out.push([]);
    out[out.length - 1].push(i < d.length ? { ch: d[i], on: true } : { ch: "•", on: false });
  }
  return out;
}

export function BankCard({ card, draft, flippable, flipped, className = "", compact, selected, onClick, tilt, onFlip, style }: BankCardProps) {
  const t = useT();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const brand: CardBrand = card?.brand ?? (draft ? detectBrand(draft.number ?? "") : "other");
  const th = themes()[brand];
  const [selfFlip, setSelfFlip] = useState(false);
  const isFlipped = draft ? !!draft.cvcFocus : flipped ?? selfFlip;
  const tiltOn = (tilt ?? !compact) && !reduce;

  // pointer position (0..1), hover intensity, flip angle
  const px = useMotionValue(0.5), py = useMotionValue(0.5), hover = useMotionValue(0);
  const cfg = { stiffness: 170, damping: 18, mass: 0.6 };
  const rx = useSpring(useTransform(py, [0, 1], [9, -9]), cfg);
  const ryTilt = useSpring(useTransform(px, [0, 1], [-12, 12]), cfg);
  const flip = useSpring(0, { stiffness: 120, damping: 17 });
  useEffect(() => { flip.set(isFlipped ? 180 : 0); }, [isFlipped, flip]);
  const ry = useTransform(() => (tiltOn ? ryTilt.get() : 0) + flip.get());
  const sx = useTransform(px, (v) => `${(v * 100).toFixed(1)}%`), sy = useTransform(py, (v) => `${(v * 100).toFixed(1)}%`);
  const glare = useMotionTemplate`radial-gradient(farthest-corner circle at ${sx} ${sy}, rgba(255,255,255,.3) 0%, rgba(255,255,255,.07) 28%, transparent 62%)`;
  const holoPos = useMotionTemplate`${sx} ${sy}`;
  const holoOpacity = useSpring(useTransform(hover, [0, 1], [0.16, 0.5]), cfg);

  const move = (e: React.PointerEvent) => {
    if (!tiltOn || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    px.set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    py.set(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
    hover.set(1);
  };
  const leave = () => { px.set(0.5); py.set(0.5); hover.set(0); };

  const holder = ((card?.holder ?? draft?.holder) || "").trim() || t("YOUR NAME");
  const exp = card?.exp ?? (draft?.exp || "MM/YY");
  const groups = numberGroups(card, draft);
  const last4 = card?.last4 ?? onlyDigits(draft?.number ?? "").slice(-4);
  const label = card ? t("{v0} card ending {v1}, expires {v2}", { v0: brandName(brand), v1: card.last4, v2: card.exp }) : t("Card preview");
  const interactive = !!onClick || (!!flippable && !draft);
  const activate = () => {
    if (flippable && flipped === undefined && !draft) { const n = !selfFlip; setSelfFlip(n); onFlip?.(n); }
    onClick?.();
  };
  const key = (e: KeyboardEvent) => { if (interactive && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); activate(); } };

  const face = "absolute inset-0 overflow-hidden rounded-[4.6cqw] [backface-visibility:hidden] [-webkit-backface-visibility:hidden]";
  const faceStyle = (rot: number): CSSProperties => ({
    transform: rot ? `rotateY(${rot}deg)` : "rotateY(0deg)",
    backgroundImage: [...th.layers, ...(th.art ? [th.art] : []), th.base].join(","),
    backgroundSize: [...th.sizes, ...(th.art ? ["cover"] : []), "cover"].join(","),
    color: th.ink,
    boxShadow: compact
      ? "0 10px 22px -12px rgba(0,0,0,.85), inset 0 1px 0 rgba(255,255,255,.14), inset 0 0 0 1px rgba(255,255,255,.08)"
      : `0 28px 50px -24px rgba(0,0,0,.9), 0 18px 46px -30px ${th.glow}, inset 0 1px 0 rgba(255,255,255,.18), inset 0 0 0 1px rgba(255,255,255,.09)`,
  });
  const emboss: CSSProperties = { textShadow: "0 1px 0 rgba(0,0,0,.55), 0 -1px 0 rgba(255,255,255,.22), 0 2px 6px rgba(0,0,0,.3)" };

  return (
    <div
      ref={ref}
      dir="ltr"
      role={interactive ? "button" : "img"}
      tabIndex={interactive ? 0 : undefined}
      aria-label={label}
      aria-pressed={interactive && flippable ? isFlipped : undefined}
      onPointerMove={move}
      onPointerLeave={leave}
      onPointerCancel={leave}
      onClick={interactive ? activate : undefined}
      onKeyDown={key}
      className={cn("group/card relative w-full select-none font-[family-name:var(--font-geist-sans)] rounded-[4.6cqw] [container-type:inline-size] [perspective:1200px] [-webkit-tap-highlight-color:transparent]",
        interactive && "cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-majorelle-bright focus-visible:ring-offset-2 focus-visible:ring-offset-paper-2", className)}
      style={{ aspectRatio: "1.586", ...style }}
    >
      <motion.div className="absolute inset-0 [transform-style:preserve-3d]" style={{ rotateX: tiltOn ? rx : 0, rotateY: ry }}>
        {/* ---------------- front ---------------- */}
        <div className={face} style={faceStyle(0)}>
          <div aria-hidden className="absolute inset-0 opacity-[.13] mix-blend-overlay" style={{ backgroundImage: NOISE, backgroundSize: "180px" }} />
          <motion.div aria-hidden className="absolute inset-0 mix-blend-color-dodge"
            style={{ opacity: holoOpacity, backgroundImage: "linear-gradient(115deg,transparent 20%,rgba(255,80,200,.35) 34%,rgba(80,240,255,.35) 44%,rgba(255,240,120,.3) 54%,rgba(140,120,255,.3) 63%,transparent 76%)", backgroundSize: "260% 260%", backgroundPosition: holoPos }} />
          <motion.div aria-hidden className="absolute inset-0" style={{ backgroundImage: glare, opacity: tiltOn ? 1 : 0.5 }} />

          <div className="absolute inset-x-[6.5cqw] top-[5.6cqw] flex items-start justify-between">
            <div className="flex items-baseline gap-[1.8cqw]">
              <span className="font-[family-name:var(--font-instrument)] text-[7cqw] italic leading-none [letter-spacing:-0.01em]" style={emboss}>Deftar</span>
              <span className="text-[2cqw] font-semibold [letter-spacing:0.24em] opacity-70">{t(th.tier)}</span>
            </div>
            <BrandLogo brand={brand} className={brand === "mastercard" ? "h-[8.6cqw] w-auto" : brand === "visa" ? "mt-[.8cqw] h-[6.2cqw] w-auto" : "h-[6.8cqw] w-auto"} />
          </div>

          <div className="absolute start-[7.5cqw] top-[22.5cqw] flex items-center gap-[3cqw]">
            <Chip className="h-auto w-[12.6cqw] drop-shadow-[0_1px_1px_rgba(0,0,0,.35)]" />
            <Contactless className="w-[6cqw] opacity-80" />
          </div>

          <p className="absolute inset-x-[7.5cqw] top-[38.5cqw] flex justify-between font-mono text-[6.1cqw] font-medium leading-none" style={emboss} aria-hidden>
            {groups.map((g, i) => (
              <span key={i} className="flex">
                {g.map((c, j) => <span key={j} className={cn("inline-block w-[3.75cqw] text-center transition-opacity duration-200", !c.on && "opacity-55")}>{c.ch}</span>)}
              </span>
            ))}
          </p>

          <div className="absolute inset-x-[7.5cqw] bottom-[6cqw] flex items-end gap-[2.4cqw]">
            <div className="min-w-0 flex-1">
              <p className="text-[2.2cqw] font-semibold [letter-spacing:0.16em] opacity-70">{t("CARDHOLDER")}</p>
              <p className="mt-[1cqw] truncate font-mono text-[3.7cqw] font-medium uppercase leading-none [letter-spacing:0.08em]" style={emboss}>{holder}</p>
            </div>
            <p className="max-w-[12cqw] shrink-0 text-end text-[2cqw] font-semibold leading-[1.2] [letter-spacing:0.08em] opacity-70">{t("VALID THRU")}</p>
            <p className="shrink-0 font-mono text-[4cqw] font-medium leading-none" style={emboss}>{exp}</p>
          </div>

          {selected && (
            <>
              <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[4.6cqw] shadow-[inset_0_0_0_2.5px_#14cc9e,inset_0_0_28px_rgba(20,204,158,.35)]" />
              <span className="absolute end-[3.4cqw] top-[18cqw] grid size-[7.4cqw] min-h-5 min-w-5 place-items-center rounded-full bg-[#14cc9e] text-[#06231a] shadow-[0_4px_14px_rgba(20,204,158,.5)]">
                <Check className="size-[62%]" strokeWidth={3.2} />
              </span>
            </>
          )}
        </div>

        {/* ---------------- back ---------------- */}
        <div className={face} style={faceStyle(180)}>
          <div aria-hidden className="absolute inset-0 opacity-[.13] mix-blend-overlay" style={{ backgroundImage: NOISE, backgroundSize: "180px" }} />
          <p className="absolute inset-x-[6.5cqw] top-[2.8cqw] truncate text-[1.6cqw] [letter-spacing:0.06em] opacity-55">{t("FOR CUSTOMER SERVICE, CALL THE NUMBER ON YOUR BANK STATEMENT")}</p>
          <div className="absolute inset-x-0 top-[7.2cqw] h-[12.8cqw] bg-[linear-gradient(180deg,#1c1c20,#060607_40%,#141417)]" />
          <p className="absolute start-[7cqw] top-[23.2cqw] text-[1.55cqw] [letter-spacing:0.08em] opacity-55">{t("AUTHORIZED SIGNATURE · NOT VALID UNLESS SIGNED")}</p>
          <div className="absolute start-[7cqw] top-[26.6cqw] flex h-[9.6cqw] w-[86cqw] overflow-hidden rounded-[.9cqw] shadow-[0_1px_2px_rgba(0,0,0,.4)]">
            <div className="flex-1 bg-[repeating-linear-gradient(-45deg,#f3efe4_0_1.2cqw,#e2dccd_1.2cqw_2.4cqw)]" />
            <div className="grid w-[17cqw] place-items-center bg-white font-mono text-[4cqw] font-semibold italic [letter-spacing:0.1em] text-[#1a1b22]">
              {draft?.cvcLength ? "•".repeat(Math.min(4, draft.cvcLength)).padEnd(3, "_") : "•••"}
            </div>
          </div>
          <p className="absolute end-[9.5cqw] top-[37cqw] text-[1.7cqw] font-semibold [letter-spacing:0.2em] opacity-70">CVC</p>
          <div aria-hidden className="absolute end-[7cqw] top-[40.5cqw] h-[10cqw] w-[15cqw] overflow-hidden rounded-[1cqw] shadow-[inset_0_0_0_1px_rgba(255,255,255,.4),0_1px_3px_rgba(0,0,0,.4)]"
            style={{ background: "conic-gradient(from 40deg,#c9f2ff,#f6c8ff,#fff4b8,#b9ffd9,#c9d4ff,#c9f2ff)", opacity: 0.88 }}>
            <motion.div className="absolute inset-0 mix-blend-overlay" style={{ backgroundImage: "linear-gradient(115deg,transparent 25%,rgba(255,255,255,.9) 50%,transparent 75%)", backgroundSize: "300% 300%", backgroundPosition: holoPos }} />
            <div className="absolute inset-[16%] rounded-full border border-white/70 mix-blend-overlay" />
            <div className="absolute inset-[34%] rounded-full border border-white/70 mix-blend-overlay" />
          </div>
          <p className="absolute start-[7cqw] top-[40.5cqw] w-[58cqw] text-[1.65cqw] leading-[1.4] opacity-55">
            {t("This card remains the property of the issuing bank and is used subject to the cardholder agreement. Linked to Deftar for tab repayments only. If found, please return it to any branch.")}
          </p>
          <div className="absolute inset-x-[7cqw] bottom-[5.5cqw] flex items-end justify-between">
            <span className="font-mono text-[2.8cqw] [letter-spacing:0.14em] opacity-75">•••• {last4 || "0000"}</span>
            <BrandLogo brand={brand} className={brand === "mastercard" ? "h-[7cqw] w-auto" : "h-[5cqw] w-auto"} />
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* CardStack — Apple Wallet-style                                       */
/* ------------------------------------------------------------------ */

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.getBoundingClientRect().width);
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const SPARKS = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2 + 0.3;
  return { x: 50 + Math.cos(a) * (48 + (i % 3) * 5), y: 50 + Math.sin(a) * (46 + (i % 2) * 12), s: 10 + (i % 4) * 5, d: (i % 5) * 0.05 };
});

function Sparkles({ show, radius }: { show: boolean; radius: number }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div className="pointer-events-none absolute inset-0 z-50" initial={{ opacity: 1 }} exit={{ opacity: 0 }} aria-hidden>
          <motion.div className="absolute inset-0" style={{ borderRadius: radius }} initial={{ boxShadow: "0 0 0 0 rgba(20,204,158,.7)" }} animate={{ boxShadow: "0 0 0 18px rgba(20,204,158,0)" }} transition={{ duration: 0.9, ease: "easeOut" }} />
          <div className="absolute inset-0 overflow-hidden" style={{ borderRadius: radius }}>
            <motion.div className="absolute inset-y-0 w-1/2 bg-[linear-gradient(100deg,transparent,rgba(255,255,255,.42),transparent)]"
              initial={{ left: "-60%" }} animate={{ left: "130%" }} transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }} />
          </div>
          {SPARKS.map((p, i) => (
            <motion.svg key={i} viewBox="0 0 24 24" className="absolute" style={{ left: `${p.x}%`, top: `${p.y}%`, width: p.s, height: p.s, marginLeft: -p.s / 2, marginTop: -p.s / 2 }}
              initial={{ scale: 0, rotate: -40, opacity: 0 }} animate={{ scale: [0, 1.2, 0], rotate: 40, opacity: [0, 1, 0] }} transition={{ duration: 1.1, delay: p.d, ease: "easeOut" }}>
              <path d="M12 0c.8 6.5 4.7 10.9 12 12-7.3 1.1-11.2 5.5-12 12-.8-6.5-4.7-10.9-12-12C7.3 10.9 11.2 6.5 12 0Z" fill={i % 3 === 0 ? "#ffb020" : i % 3 === 1 ? "#14cc9e" : "#fff"} />
            </motion.svg>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function CardStack({ cards, selectedId, onSelect, onAdd, className = "", highlightId, onRemove, addLabel }: CardStackProps) {
  const t = useT();
  const { dir } = useLang();
  const [ref, w] = useWidth<HTMLDivElement>();
  const [activeId, setActiveId] = useState<string | undefined>(highlightId ?? selectedId ?? cards[cards.length - 1]?.id);
  const [flippedId, setFlippedId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [sparkle, setSparkle] = useState(false);
  const landed = useRef<string | null>(null);
  const dragged = useRef(false);
  const cardRefs = useRef(new Map<string, HTMLDivElement>());

  // jump to a newly highlighted card; keep the active card valid
  useEffect(() => { if (highlightId && cards.some((c) => c.id === highlightId)) setActiveId(highlightId); }, [highlightId, cards]);
  useEffect(() => { if (!cards.some((c) => c.id === activeId)) setActiveId(cards[cards.length - 1]?.id); }, [cards, activeId]);
  useEffect(() => { setConfirmId(null); setFlippedId(null); }, [activeId]);
  useEffect(() => { if (!confirmId) return; const id = setTimeout(() => setConfirmId(null), 3500); return () => clearTimeout(id); }, [confirmId]);

  const ai = Math.max(0, cards.findIndex((c) => c.id === activeId));
  const cardH = w / 1.586;
  const peek = Math.max(40, Math.round(cardH * 0.21));
  const gap = 14;
  const ys: number[] = [];
  let acc = 0;
  cards.forEach((_, i) => { ys.push(acc); acc += i === ai ? cardH + gap : peek; });
  const height = cards.length ? ys[cards.length - 1] + cardH : 0;

  const pick = (i: number) => { const c = cards[i]; if (!c) return; setActiveId(c.id); onSelect?.(c); };
  const go = (delta: number) => { if (cards.length > 1) pick((ai + delta + cards.length) % cards.length); };

  const land = (id: string) => {
    if (id !== highlightId || landed.current === id) return;
    landed.current = id;
    setSparkle(true);
    setTimeout(() => setSparkle(false), 1500);
    const r = cardRefs.current.get(id)?.getBoundingClientRect();
    fx.burst("card", r ? r.left + r.width / 2 : undefined, r ? r.top + r.height / 2 : undefined);
  };

  if (!cards.length)
    return (
      <div ref={ref} className={className}>
        <button type="button" onClick={onAdd} disabled={!onAdd}
          className="group relative grid aspect-[1.586] w-full place-items-center overflow-hidden rounded-[22px] border-2 border-dashed border-rule bg-paper-3/40 text-ink-soft transition-colors hover:border-majorelle hover:text-majorelle-bright focus-visible:border-majorelle">
          <span aria-hidden className="absolute inset-[12%] rounded-[16px] border border-white/[.05] bg-[linear-gradient(135deg,rgba(122,106,255,.1),transparent_70%)]" />
          <span className="relative flex flex-col items-center gap-2 px-6 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-majorelle/15 text-majorelle-bright transition-transform duration-300 group-hover:scale-110"><Plus className="size-6" /></span>
            <span className="text-[15px] font-semibold text-ink">{addLabel ?? t("Add card")}</span>
            <span className="max-w-[250px] text-[12.5px] leading-snug">{t("Link a bank card to pay your tab in one tap. Only the last 4 digits are kept.")}</span>
          </span>
        </button>
      </div>
    );

  const active = cards[ai];
  const cardLabel = (c: Card) => t("{v0} card ending {v1}, expires {v2}", { v0: brandName(c.brand), v1: c.last4, v2: c.exp });
  return (
    <div className={className}>
      <div ref={ref} data-vaul-no-drag className="relative w-full [perspective:1400px]" style={{ height: w ? height : 220, transition: "height .45s cubic-bezier(.16,1,.3,1)" }}>
        {w > 0 && cards.map((c, i) => {
          const isActive = i === ai;
          const isNew = c.id === highlightId && landed.current !== c.id;
          return (
            <motion.div
              key={c.id}
              ref={(el: HTMLDivElement | null) => { if (el) cardRefs.current.set(c.id, el); else cardRefs.current.delete(c.id); }}
              className="absolute inset-x-0 top-0 touch-pan-y outline-none focus-visible:[&>div]:ring-2 focus-visible:[&>div]:ring-majorelle-bright"
              style={{ zIndex: i + 1 }}
              initial={isNew ? { y: ys[i] + cardH * 2.2, rotate: -18, rotateX: 42, scale: 0.78, opacity: 0 } : false}
              animate={{ y: ys[i], rotate: 0, rotateX: 0, scale: isActive ? 1 : 0.985, opacity: 1 }}
              transition={isNew ? { type: "spring", stiffness: 62, damping: 11.5, mass: 1, delay: 0.3, opacity: { duration: 0.35, delay: 0.3 } } : { type: "spring", stiffness: 300, damping: 32 }}
              onAnimationComplete={() => land(c.id)}
              drag={isActive && cards.length > 1 ? "x" : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.5}
              dragSnapToOrigin
              onTapStart={() => { dragged.current = false; }}
              onDragStart={() => { dragged.current = true; }}
              onDragEnd={(_, info) => {
                const s = dir === "rtl" ? -1 : 1;
                const dx = info.offset.x * s, v = info.velocity.x * s;
                if (dx < -60 || v < -450) go(1); else if (dx > 60 || v > 450) go(-1);
              }}
              onTap={() => { if (!dragged.current) pick(i); }}
              role="button"
              tabIndex={0}
              aria-current={isActive || undefined}
              aria-label={cardLabel(c)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(i); }
                else if (e.key === "ArrowDown") { e.preventDefault(); go(1); }
                else if (e.key === "ArrowUp") { e.preventDefault(); go(-1); }
              }}
            >
              <BankCard card={c} selected={selectedId === c.id} flipped={isActive && flippedId === c.id} tilt={isActive} compact={!isActive} />
              {c.id === highlightId && <Sparkles show={sparkle} radius={w * 0.046} />}
            </motion.div>
          );
        })}
      </div>

      {/* pager + actions for the front card */}
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-0.5" aria-label={t("My cards")}>
          {cards.length > 1 && cards.map((c, i) => (
            <button key={c.id} type="button" aria-pressed={i === ai} aria-label={cardLabel(c)} onClick={() => pick(i)} className="grid h-8 place-items-center px-1">
              <span className={cn("block h-1.5 rounded-full transition-all duration-300", i === ai ? "w-5 bg-majorelle-bright" : "w-1.5 bg-ink-soft/40")} />
            </button>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => setFlippedId((f) => (f === active.id ? null : active.id))}
            className="flex h-9 items-center gap-1.5 rounded-full bg-paper-3 px-3.5 text-[12.5px] font-semibold text-ink-soft transition-colors hover:text-ink">
            <RotateCcw className="size-3.5" />{flippedId === active.id ? t("Card front") : t("Card back")}
          </button>
          {onRemove && (
            <button type="button" onClick={() => { if (confirmId === active.id) { setConfirmId(null); onRemove(active); } else setConfirmId(active.id); }}
              aria-label={t("Remove card ending {v0}", { v0: active.last4 })}
              className={cn("flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-colors", confirmId === active.id ? "bg-stamp text-white" : "bg-paper-3 text-stamp-deep hover:bg-stamp-soft")}>
              <Trash2 className="size-3.5" />{confirmId === active.id ? t("Tap again to remove") : t("Remove")}
            </button>
          )}
        </div>
      </div>

      {onAdd && (
        <button type="button" onClick={onAdd}
          className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-rule text-[14px] font-semibold text-ink-soft transition-colors hover:border-majorelle hover:text-majorelle-bright">
          <Plus className="size-4" />{addLabel ?? t("Add card")}
        </button>
      )}
    </div>
  );
}

/** A compact selectable row (for payment pickers): thumbnail card + brand, last4, expiry. */
export function CardPickRow({ card, selected, onClick, children }: { card: Card; selected?: boolean; onClick?: () => void; children?: ReactNode }) {
  const t = useT();
  return (
    <button type="button" onClick={onClick} aria-pressed={selected}
      className={cn("flex w-full items-center gap-3 rounded-2xl border p-2.5 text-start transition-colors", selected ? "border-mint bg-mint-soft" : "border-rule bg-paper-2 hover:bg-paper-3")}>
      <BankCard card={card} compact className="w-[72px] shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">{brandName(card.brand)} <span dir="ltr" className="font-mono tnum">•• {card.last4}</span></span>
        <span className="block text-[12px] text-ink-soft">{t("Expires")} <span dir="ltr" className="font-mono tnum">{card.exp}</span></span>
      </span>
      {children ?? (selected && <span className="grid size-6 place-items-center rounded-full bg-mint text-[#06231a]"><Check className="size-4" strokeWidth={3} /></span>)}
    </button>
  );
}
