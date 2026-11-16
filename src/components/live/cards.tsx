"use client";
/**
 * Realistic bank cards (CONTRACT FILE — implemented by the Cards specialist).
 * Never stores or shows a full PAN or real CVC: the number is masked to last4 and the CVC is "•••".
 *
 *  <BankCard card={c} />                       front face, tilt + sheen
 *  <BankCard card={c} flippable />             tap to flip; back shows magstripe, signature, CVC •••
 *  <BankCard draft={{ number, holder, exp }} />live preview while typing (shows the typed digits only on this device)
 *  <CardStack cards={cards} onSelect />        wallet stack in the account; the newest card animates in
 */
import type { Card } from "./auth-client";

export type CardDraft = { number?: string; holder?: string; exp?: string; cvcFocus?: boolean };
export type BankCardProps = { card?: Card; draft?: CardDraft; flippable?: boolean; flipped?: boolean; className?: string; compact?: boolean; selected?: boolean; onClick?: () => void };
export type CardStackProps = { cards: Card[]; selectedId?: string; onSelect?: (c: Card) => void; onAdd?: () => void; className?: string; highlightId?: string };

export function BankCard({ card, className = "", onClick }: BankCardProps) {
  return (
    <button type="button" onClick={onClick} className={`aspect-[1.586] w-full rounded-2xl bg-gradient-to-br from-[#2b2350] to-[#0b0c14] p-4 text-start text-white ${className}`}>
      <span className="font-mono tnum">•••• {card?.last4 ?? "0000"}</span>
    </button>
  );
}
export function CardStack({ cards, onSelect, className = "" }: CardStackProps) {
  return <div className={`grid gap-3 ${className}`}>{cards.map((c) => <BankCard key={c.id} card={c} onClick={() => onSelect?.(c)} />)}</div>;
}
