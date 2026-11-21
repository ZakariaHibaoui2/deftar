/**
 * The WhatsApp visual receipt: a 1200×628 PNG that shows what was bought as photos, so someone who doesn't
 * read can check it before giving the 4-digit PIN. Deterministic and local: sharp (libvips + librsvg) draws an
 * SVG card and composites the catalog photos into it. No AI, no network, ~20-60 ms once warm.
 *
 * Layout: top banner (shop icon + shop name), a strip of up to 5 product cards (photo, ×qty badge, price pill;
 * more than 5 lines → 4 cards + a "+N" card), and a bottom strip with the total in big digits next to coins
 * and a banknote. Words are kept to the shop name, "DH" and digits.
 *
 * Pure module (relative imports only, no "server-only") so node:test can exercise it directly.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { FALLBACK_PHOTO, photoSlugFor } from "../items/photos.ts";

export const CARD_W = 1200;
export const CARD_H = 628;
/** Most product cards in the strip; above it the last card becomes "+N". */
export const MAX_CARDS = 5;

export type ReceiptCardLine = { name: string; qty: number; price: number; /** the shop's own photo of the item (any format sharp reads) */ photo?: Buffer };
export type ReceiptCardInput =
  | { kind?: "receipt"; shop: string; lines: ReceiptCardLine[]; total: number }
  /** the one-time test sent when a WhatsApp number is added: no items, a big check mark */
  | { kind: "verify"; shop?: string };

const C = { bg0: "#0a0b22", bg1: "#17154a", card: "#1d1b52", line: "#34317a", ink: "#ffffff", soft: "#c9c4ff", maj: "#6b5bff", mint: "#5cf0c8", saff: "#ffb020", saffInk: "#2a1200" };
const FONT = "DejaVu Sans, Arial, Helvetica, Noto Sans, sans-serif";

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c]!);
/** 12 → "12", 7.5 → "7.50", 1234.5 → "1,234.50" (digits only, left to right, readable in every language). */
export const dh = (n: number) => {
  const r = Math.round(n * 100) / 100;
  const [i, d] = r.toFixed(2).split(".");
  const int = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return d === "00" ? int : `${int}.${d}`;
};
const clip = (s: string, max: number) => ([...s].length > max ? `${[...s].slice(0, max - 1).join("")}…` : s);

/** Which product cards to draw: up to 5, or the first 4 + a "+N" card for the rest. */
export function cardsFor(lines: ReceiptCardLine[]): { shown: ReceiptCardLine[]; more: number } {
  const ls = lines.filter((l) => l && l.qty > 0);
  if (ls.length <= MAX_CARDS) return { shown: ls, more: 0 };
  return { shown: ls.slice(0, MAX_CARDS - 1), more: ls.length - (MAX_CARDS - 1) };
}

/* ----------------------------- photos ----------------------------- */

const imgDir = () => process.env.DAFTER_IMG_DIR || path.join(process.cwd(), "public", "img");
const g = globalThis as unknown as { __receiptTiles?: Map<string, Buffer> };
const tiles = (g.__receiptTiles ??= new Map());

/** Rounded-corner photo tile (top corners), cached per photo and size. */
async function tile(line: ReceiptCardLine, w: number, h: number): Promise<Buffer> {
  const slug = line.photo ? "" : photoSlugFor(line.name);
  const key = line.photo ? "" : `${slug}:${w}x${h}`;
  if (key && tiles.has(key)) return tiles.get(key)!;
  let src: Buffer | undefined = line.photo;
  if (!src) {
    try { src = await readFile(path.join(imgDir(), `p-${slug}.webp`)); }
    catch { try { src = await readFile(path.join(imgDir(), `p-${FALLBACK_PHOTO}.webp`)); } catch { src = undefined; } }
  }
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path d="M0 26 Q0 0 26 0 H${w - 26} Q${w} 0 ${w} 26 V${h} H0 Z" fill="#fff"/></svg>`);
  const flat = () => sharp({ create: { width: w, height: h, channels: 4, background: "#2a2870" } }).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  let out: Buffer;
  try {
    out = src
      ? await sharp(src, { failOn: "none" }).rotate().resize(w, h, { fit: "cover", position: "attention" }).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer()
      : await flat();
  } catch {
    // a broken uploaded photo: show the catalog photo for that name instead of failing the whole receipt
    out = line.photo ? await tile({ name: line.name, qty: line.qty, price: line.price }, w, h) : await flat();
  }
  if (key) { if (tiles.size > 200) tiles.clear(); tiles.set(key, out); }
  return out;
}

/* ----------------------------- drawing ----------------------------- */

/** The Deftar notebook mark (white book, saffron check). */
const logo = (x: number, y: number, s: number) => `
  <g transform="translate(${x} ${y}) scale(${s / 64})">
    <rect x="6" y="2" width="52" height="60" rx="12" fill="none" stroke="${C.ink}" stroke-width="6"/>
    <line x1="20" y1="4" x2="20" y2="60" stroke="${C.ink}" stroke-width="5"/>
    <line x1="28" y1="18" x2="48" y2="18" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>
    <line x1="28" y1="28" x2="48" y2="28" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>
    <path d="M28 42 L35 49 L49 35" fill="none" stroke="${C.saff}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`;

/** A little shop (awning + door) for the banner. */
const shopIcon = (x: number, y: number) => `
  <g transform="translate(${x} ${y})">
    <rect x="0" y="0" width="76" height="76" rx="22" fill="${C.maj}"/>
    <path d="M14 30 L20 16 H56 L62 30 Z" fill="${C.ink}"/>
    <path d="M14 30 Q20 38 26 30 Q32 38 38 30 Q44 38 50 30 Q56 38 62 30" fill="none" stroke="${C.ink}" stroke-width="4"/>
    <rect x="18" y="36" width="40" height="26" rx="3" fill="none" stroke="${C.ink}" stroke-width="4"/>
    <rect x="31" y="44" width="14" height="18" rx="2" fill="${C.ink}"/>
  </g>`;

/** Moroccan dirham cues: three coins and a banknote. */
const money = (x: number, y: number) => `
  <g transform="translate(${x} ${y})">
    <rect x="0" y="14" width="118" height="66" rx="10" fill="#2f9e6e" stroke="#bff2d9" stroke-width="3"/>
    <circle cx="59" cy="47" r="18" fill="none" stroke="#bff2d9" stroke-width="3"/>
    <text x="59" y="54" text-anchor="middle" font-family="${FONT}" font-size="18" font-weight="700" fill="#e8fff4">DH</text>
    <circle cx="140" cy="62" r="26" fill="#f2c14e" stroke="#9a6b12" stroke-width="3"/>
    <circle cx="160" cy="44" r="26" fill="#f6cf62" stroke="#9a6b12" stroke-width="3"/>
    <circle cx="150" cy="24" r="24" fill="#ffd977" stroke="#9a6b12" stroke-width="3"/>
    <text x="150" y="31" text-anchor="middle" font-family="${FONT}" font-size="18" font-weight="800" fill="#7a5208">DH</text>
  </g>`;

function frame(inner: string, shopName: string) {
  const name = esc(clip(shopName || "Deftar", 26));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}" viewBox="0 0 ${CARD_W} ${CARD_H}">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.bg1}"/><stop offset="1" stop-color="${C.bg0}"/></linearGradient></defs>
    <rect width="${CARD_W}" height="${CARD_H}" fill="url(#bg)"/>
    <rect x="0" y="0" width="${CARD_W}" height="112" fill="#000" fill-opacity="0.22"/>
    ${shopIcon(36, 18)}
    <text x="132" y="74" font-family="${FONT}" font-size="44" font-weight="700" fill="${C.ink}">${name}</text>
    ${logo(1112, 26, 60)}
    ${inner}
  </svg>`;
}

/** Renders the visual receipt (or the WhatsApp number test card) as a PNG buffer. */
export async function renderVisualReceipt(input: ReceiptCardInput): Promise<Buffer> {
  if (input.kind === "verify") {
    const inner = `
      <circle cx="600" cy="330" r="150" fill="${C.mint}" fill-opacity="0.14"/>
      <circle cx="600" cy="330" r="112" fill="${C.mint}"/>
      <path d="M548 332 L586 370 L656 296" fill="none" stroke="#063a2c" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="250" y="510" width="700" height="80" rx="40" fill="${C.card}" stroke="${C.line}" stroke-width="3"/>
      <text x="600" y="565" text-anchor="middle" font-family="${FONT}" font-size="40" font-weight="800" fill="${C.ink}" letter-spacing="6">WhatsApp ✓  Deftar</text>`;
    return sharp(Buffer.from(frame(inner, input.shop ?? "Deftar"))).png({ compressionLevel: 6 }).toBuffer();
  }

  const { shown, more } = cardsFor(input.lines);
  const slots = shown.length + (more ? 1 : 0) || 1;
  const gap = 22;
  const cw = Math.min(320, Math.floor((CARD_W - 80 - gap * (slots - 1)) / slots));
  const top = 132, ph = Math.round(cw * 0.78), ch = ph + 92;
  const left = Math.round((CARD_W - (cw * slots + gap * (slots - 1))) / 2);

  const parts: string[] = [];
  /** drawn above the photos (a second SVG layer) */
  const badges: string[] = [];
  const composites: OverlayOptions[] = [];
  for (let i = 0; i < shown.length; i++) {
    const l = shown[i];
    const x = left + i * (cw + gap);
    parts.push(`<rect x="${x}" y="${top}" width="${cw}" height="${ch}" rx="26" fill="${C.card}" stroke="${C.line}" stroke-width="3"/>`);
    // price pill under the photo
    const price = `${dh(l.price * l.qty)} DH`;
    const fs = price.length > 9 ? 30 : 36;
    parts.push(`<rect x="${x + 14}" y="${top + ph + 16}" width="${cw - 28}" height="60" rx="30" fill="${C.maj}"/>`);
    parts.push(`<text x="${x + cw / 2}" y="${top + ph + 16 + 42}" text-anchor="middle" font-family="${FONT}" font-size="${fs}" font-weight="800" fill="${C.ink}">${price}</text>`);
    if (l.qty > 1) {
      // ×qty badge on the photo's top-right corner
      const q = `×${l.qty}`;
      const bw = 34 + q.length * 20;
      badges.push(`<rect x="${x + cw - bw - 10}" y="${top + 10}" width="${bw}" height="58" rx="29" fill="${C.saff}" stroke="${C.saffInk}" stroke-width="3"/>`);
      badges.push(`<text x="${x + cw - 10 - bw / 2}" y="${top + 50}" text-anchor="middle" font-family="${FONT}" font-size="36" font-weight="900" fill="${C.saffInk}">${q}</text>`);
    }
    composites.push({ input: await tile(l, cw - 6, ph), left: x + 3, top: top + 3 });
  }
  if (more) {
    const x = left + shown.length * (cw + gap);
    parts.push(`<rect x="${x}" y="${top}" width="${cw}" height="${ch}" rx="26" fill="${C.card}" stroke="${C.saff}" stroke-width="4" stroke-dasharray="14 10"/>`);
    parts.push(`<text x="${x + cw / 2}" y="${top + ch / 2 + 30}" text-anchor="middle" font-family="${FONT}" font-size="96" font-weight="900" fill="${C.saff}">+${more}</text>`);
  }

  const total = `${dh(input.total)} DH`;
  const tf = total.length > 11 ? 66 : 80;
  parts.push(`
    <rect x="40" y="${CARD_H - 128}" width="${CARD_W - 80}" height="104" rx="52" fill="${C.saff}"/>
    ${money(84, CARD_H - 128 + 6)}
    <text x="${CARD_W - 90}" y="${CARD_H - 128 + 79}" text-anchor="end" font-family="${FONT}" font-size="${tf}" font-weight="900" fill="${C.saffInk}">= ${esc(total)}</text>`);
  // photos go on top of the card layer; the ×qty badges on top of the photos
  const svg = frame(parts.join(""), input.shop);
  const over = `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}">${badges.join("")}</svg>`;
  return sharp(Buffer.from(svg)).composite([...composites, { input: Buffer.from(over), left: 0, top: 0 }]).png({ compressionLevel: 6 }).toBuffer();
}
