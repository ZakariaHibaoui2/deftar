"use client";

import { Banknote, CreditCard, Mic, Nfc, PenLine, QrCode, Wallet, WifiOff } from "lucide-react";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { TxnMethod, TxnStatus, TxnType } from "./derive";

export const TYPE_META: Record<TxnType, { label: string; cls: string; dot: string }> = {
  credit: { label: "Credit", cls: "bg-[#7a6aff]/14 text-[#b4abff] ring-[#7a6aff]/30", dot: "#7a6aff" },
  payment: { label: "Payment", cls: "bg-[#14cc9e]/12 text-[#5ff0c8] ring-[#14cc9e]/30", dot: "#14cc9e" },
  topup: { label: "Top-up", cls: "bg-[#4fb3ff]/12 text-[#8fd0ff] ring-[#4fb3ff]/30", dot: "#4fb3ff" },
  transfer: { label: "Transfer", cls: "bg-[#f04438]/12 text-[#ff9b93] ring-[#f04438]/30", dot: "#f04438" },
};

export const STATUS_META: Record<TxnStatus, { label: string; cls: string; dot: string; pulse?: boolean }> = {
  pending: { label: "Pending signature", cls: "bg-[#ffb020]/12 text-[#ffcf73] ring-[#ffb020]/30", dot: "#ffb020", pulse: true },
  signed: { label: "Signed", cls: "bg-[#7a6aff]/14 text-[#b4abff] ring-[#7a6aff]/30", dot: "#7a6aff" },
  approved: { label: "Approved", cls: "bg-[#14cc9e]/12 text-[#5ff0c8] ring-[#14cc9e]/30", dot: "#14cc9e" },
  settled: { label: "Settled", cls: "bg-[#14cc9e]/12 text-[#5ff0c8] ring-[#14cc9e]/30", dot: "#14cc9e" },
  queued: { label: "Queued offline", cls: "bg-[#4fb3ff]/12 text-[#8fd0ff] ring-[#4fb3ff]/30", dot: "#4fb3ff", pulse: true },
  rejected: { label: "Rejected", cls: "bg-white/[0.06] text-[#9b9fb4] ring-white/10", dot: "#6b6f86" },
  flagged: { label: "Flagged · blocked", cls: "bg-[#f04438]/15 text-[#ff9b93] ring-[#f04438]/40", dot: "#f04438", pulse: true },
};

export const METHOD_META: Record<TxnMethod, { label: string; Icon: typeof QrCode }> = {
  qr: { label: "QR", Icon: QrCode },
  tap: { label: "NFC tap", Icon: Nfc },
  wallet: { label: "Wallet", Icon: Wallet },
  card: { label: "Card", Icon: CreditCard },
  cash: { label: "Cash", Icon: Banknote },
  voice: { label: "Voice ledger", Icon: Mic },
  manual: { label: "Typed ledger", Icon: PenLine },
};

export function TypeChip({ type }: { type: TxnType }) {
  const t = useT();
  const m = TYPE_META[type];
  return <span className={cn("inline-flex items-center rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset", m.cls)}>{t(m.label)}</span>;
}

export function StatusChip({ status, className }: { status: TxnStatus; className?: string }) {
  const t = useT();
  const m = STATUS_META[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset", m.cls, className)}>
      <span className="relative flex size-1.5">
        {m.pulse && <span className="absolute inset-0 animate-ping rounded-full opacity-70 motion-reduce:hidden" style={{ background: m.dot }} />}
        <span className="relative size-1.5 rounded-full" style={{ background: m.dot }} />
      </span>
      {t(m.label)}
    </span>
  );
}

export function MethodTag({ method, offline }: { method: TxnMethod; offline?: boolean }) {
  const t = useT();
  const m = METHOD_META[method];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] text-[#c9cbd8]">
      <m.Icon className="size-3.5 shrink-0 text-[#9b9fb4]" aria-hidden />
      {t(m.label)}
      {offline && (
        <span className="inline-flex items-center gap-1 rounded bg-[#4fb3ff]/12 px-1 py-px text-[10.5px] font-semibold text-[#8fd0ff]" title={t("Accepted offline")}>
          <WifiOff className="size-3" aria-hidden />{t("Offline")}
        </span>
      )}
    </span>
  );
}

export const riskColor = (r: number) => (r >= 0.8 ? "#f04438" : r >= 0.35 ? "#ffb020" : "#14cc9e");

export function RiskBar({ risk, wide }: { risk: number; wide?: boolean }) {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-2" title={t("Risk score")}>
      <span className={cn("relative h-1.5 overflow-hidden rounded-full bg-white/[0.07]", wide ? "w-full" : "w-14")}>
        <span className="absolute inset-y-0 start-0 rounded-full" style={{ width: `${Math.max(4, risk * 100)}%`, background: riskColor(risk) }} />
      </span>
      <span dir="ltr" className="tnum w-8 font-mono text-[11.5px]" style={{ color: riskColor(risk) }}>{risk.toFixed(2)}</span>
    </span>
  );
}

export function Avatar({ name, hue, size = 28 }: { name: string; hue: number; size?: number }) {
  const ini = name.replace(/^(Mme|M\.)\s+/i, "").split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-full text-[11px] font-bold text-white/90"
      style={{ width: size, height: size, background: `linear-gradient(135deg, oklch(0.62 0.15 ${hue}), oklch(0.42 0.12 ${hue + 30}))` }}>
      {ini}
    </span>
  );
}

export function Panel({ title, icon, aside, children, className, id }: { title: string; icon?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} aria-label={title} className={cn("rounded-2xl border border-white/[0.07] bg-[#14151e]/90 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset] backdrop-blur", className)}>
      <header className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3">
        {icon}
        <h2 className="text-[13px] font-semibold tracking-[-0.005em] text-[#f3f4fa]">{title}</h2>
        <div className="ms-auto flex items-center gap-2">{aside}</div>
      </header>
      {children}
    </section>
  );
}
