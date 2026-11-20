"use client";

/**
 * Shared-element transition ("hero flight"): tapping a customer in the karné lifts their avatar and balance out of the
 * card and flies them into the detail sheet, landing exactly on the sheet's own avatar and balance. The clones follow
 * their target every frame, so they land right even while the sheet itself is still sliding up.
 * Plain DOM + requestAnimationFrame (no layout library); reduced motion: no flight, the sheet just opens.
 */
type Piece = { from: DOMRect; node: HTMLElement };
let pending: { key: string; pieces: Record<string, Piece>; at: number } | null = null;

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => 1 - Math.pow(1 - t, 3.2); // fast start, soft landing

/** Call in the tap handler, with the elements to lift (marked data-hero="avatar" / "amount" inside `card`). */
export function liftHero(key: string, card: HTMLElement | null) {
  if (!card || reduced()) { pending = null; return; }
  const pieces: Record<string, Piece> = {};
  card.querySelectorAll<HTMLElement>("[data-hero]").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width && r.height) pieces[el.dataset.hero!] = { from: r, node: el };
  });
  pending = Object.keys(pieces).length ? { key, pieces, at: performance.now() } : null;
}

/** Call once the destination has mounted, with its matching elements (data-hero="avatar" / "amount" inside `root`). */
export function landHero(key: string, root: HTMLElement | null) {
  const p = pending;
  pending = null;
  if (!p || p.key !== key || !root || performance.now() - p.at > 1500) return;
  const targets: { el: HTMLElement; clone: HTMLElement; from: DOMRect }[] = [];
  for (const [name, piece] of Object.entries(p.pieces)) {
    const el = root.querySelector<HTMLElement>(`[data-hero="${name}"]`);
    if (!el) continue;
    const clone = piece.node.cloneNode(true) as HTMLElement;
    const cs = getComputedStyle(piece.node);
    Object.assign(clone.style, {
      position: "fixed", left: `${piece.from.left}px`, top: `${piece.from.top}px`, width: `${piece.from.width}px`, height: `${piece.from.height}px`,
      margin: "0", zIndex: "2147482000", pointerEvents: "none", transformOrigin: "0 0", willChange: "transform",
      color: cs.color, font: cs.font, letterSpacing: cs.letterSpacing, whiteSpace: "nowrap",
    } as Partial<CSSStyleDeclaration>);
    clone.removeAttribute("data-hero");
    document.body.appendChild(clone);
    el.style.visibility = "hidden";
    targets.push({ el, clone, from: piece.from });
  }
  if (!targets.length) return;
  const DUR = 520, t0 = performance.now();
  const frame = (now: number) => {
    const k = ease(Math.min(1, (now - t0) / DUR));
    for (const { el, clone, from } of targets) {
      const to = el.getBoundingClientRect(); // follows the sheet while it slides in
      const dx = (to.left - from.left) * k, dy = (to.top - from.top) * k;
      const sx = 1 + (to.width / from.width - 1) * k, sy = 1 + (to.height / from.height - 1) * k;
      // a slight arc: up a little in the middle of the flight
      const lift = Math.sin(k * Math.PI) * -18;
      clone.style.transform = `translate(${dx}px, ${dy + lift}px) scale(${sx}, ${sy})`;
    }
    if (now - t0 < DUR) requestAnimationFrame(frame);
    else for (const { el, clone } of targets) { el.style.visibility = ""; clone.remove(); }
  };
  requestAnimationFrame(frame);
}
