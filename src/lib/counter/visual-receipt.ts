/**
 * The WhatsApp visual receipt: a PNG that shows what was bought as photos, so someone who doesn't read can check it
 * before giving the 4-digit PIN. Deterministic and local: sharp (libvips + librsvg) draws an SVG card and composites
 * the catalog photos into it. No AI, no network.
 *
 * Layout, top to bottom (1200 px wide; the height grows with the list):
 *   1. header: the Deftar logo + wordmark, and the shop's name
 *   2. one short message in Darija, French and English: "check your items, then give the PIN to the shop"
 *   3. the products: one row of big cards up to 5, then rows of 5 smaller cards, so EVERY product is seen;
 *      each card: the photo, the product's name (in the language the person chose on WhatsApp), the price
 *      (only an extreme basket, over 40 lines, ends with a "+N" card)
 *   4. the total in big digits next to coins and a banknote
 *
 * Fonts ship with the app (public/fonts/receipt, OFL): the server has no system fonts, and Arabic must render
 * the same everywhere. Pure module (relative imports only, no "server-only") so node:test can exercise it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { FALLBACK_PHOTO, photoSlugFor } from "../items/photos.ts";

export const CARD_W = 1200;
/** Smallest height (the WhatsApp test card; receipts are taller and grow with the list). */
export const CARD_H = 628;
export const ROW_MAX = 5;
/** Products drawn at most (8 rows of 5); above it the last card becomes "+N". */
export const MAX_CARDS = 40;

export type ReceiptCardLine = {
  name: string; qty: number; price: number;
  /** the name printed under the photo (already translated); defaults to `name`, which also picks the catalog photo */
  label?: string;
  /** the shop's own photo of the item (any format sharp reads) */ photo?: Buffer;
};
export type ReceiptLang = "ar" | "fr" | "en";
export type ReceiptCardInput =
  | { kind?: "receipt"; shop: string; lines: ReceiptCardLine[]; total: number; /** the person's language: shown first */ lang?: ReceiptLang; /** another message (a copy sent by the bot: no code to give) */ message?: { ar: string; fr: string; en: string } }
  /** the one-time test sent when a WhatsApp number is added: no items, a big check mark */
  | { kind: "verify"; shop?: string };

/** The one message on every receipt, in the three languages of the app. */
export const RECEIPT_MESSAGE = {
  ar: "تأكد من السلعة، ومن بعد عطي الكود للحانوت",
  fr: "Vérifiez vos articles, puis donnez le code au magasin",
  en: "Check your items, then give the PIN to the shop",
};
export const VERIFY_MESSAGE = {
  ar: "هاد الكود كيأكد الواتساب ديالك",
  fr: "Ce code confirme votre WhatsApp",
  en: "This PIN confirms your WhatsApp",
};

const C = { bg0: "#0a0b22", bg1: "#17154a", card: "#1d1b52", line: "#34317a", panel: "#221f63", ink: "#ffffff", soft: "#c9c4ff", maj: "#6b5bff", lav: "#a99dff", mint: "#5cf0c8", saff: "#ffb020", saffInk: "#2a1200" };
/** Noto Kufi Arabic (Arabic + Latin + digits), as two static files: Regular and Bold (see public/fonts/receipt). */
const SANS = "Deftar Kufi";
const SERIF = "Instrument Serif";

/* ----------------------------- fonts ----------------------------- */

const publicDir = () => process.env.DAFTER_PUBLIC_DIR || path.join(process.cwd(), "public");
const fontDir = () => process.env.DAFTER_FONT_DIR || path.join(publicDir(), "fonts", "receipt");
/**
 * librsvg finds fonts through fontconfig. Point it at the app's own font folder (plus the system's, when there is
 * one) before the first drawing: done once, at load, unless FONTCONFIG_FILE is already set by the environment.
 */
function applyBundledFonts() {
  if (process.env.FONTCONFIG_FILE) return;
  try {
    const dir = path.join(tmpdir(), "deftar-fontconfig");
    mkdirSync(path.join(dir, "cache"), { recursive: true });
    const conf = path.join(dir, "fonts.conf");
    const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const xml = `<?xml version="1.0"?>\n<!DOCTYPE fontconfig SYSTEM "fonts.dtd">\n<fontconfig>\n  <dir>${xmlEsc(fontDir())}</dir>\n  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>\n  <cachedir>${xmlEsc(path.join(dir, "cache"))}</cachedir>\n</fontconfig>\n`;
    if (!existsSync(conf) || readFileSync(conf, "utf8") !== xml) writeFileSync(conf, xml);
    process.env.FONTCONFIG_FILE = conf;
  } catch { /* the system's fonts, if any */ }
}
applyBundledFonts();

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&#39;" })[c]!);
/** 12 → "12", 7.5 → "7.50", 1234.5 → "1,234.50" (digits only, left to right, readable in every language). */
export const dh = (n: number) => {
  const r = Math.round(n * 100) / 100;
  const [i, d] = r.toFixed(2).split(".");
  const int = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return d === "00" ? int : `${int}.${d}`;
};
const clip = (s: string, max: number) => ([...s].length > max ? `${[...s].slice(0, max - 1).join("")}…` : s);
const text = (x: number, y: number, s: string, size: number, o: { weight?: number; fill?: string; anchor?: "start" | "middle" | "end"; family?: string; rtl?: boolean } = {}) =>
  `<text x="${x}" y="${y}" font-family="${o.family ?? SANS}" font-size="${size}" font-weight="${(o.weight ?? 700) >= 600 ? 700 : 400}" fill="${o.fill ?? C.ink}" text-anchor="${o.anchor ?? "start"}"${o.rtl ? ' direction="rtl"' : ""}>${esc(s)}</text>`;

/** Which product cards to draw: every line up to 40, or the first 39 + a "+N" card for the rest. */
export function cardsFor(lines: ReceiptCardLine[]): { shown: ReceiptCardLine[]; more: number } {
  const ls = lines.filter((l) => l && l.qty > 0);
  if (ls.length <= MAX_CARDS) return { shown: ls, more: 0 };
  return { shown: ls.slice(0, MAX_CARDS - 1), more: ls.length - (MAX_CARDS - 1) };
}

/* ----------------------------- photos ----------------------------- */

const imgDir = () => process.env.DAFTER_IMG_DIR || path.join(publicDir(), "img");
const g = globalThis as unknown as { __receiptTiles?: Map<string, Buffer>; __receiptLogo?: Promise<Buffer | null> };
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
  const r = Math.min(22, Math.round(w / 9));
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path d="M0 ${r} Q0 0 ${r} 0 H${w - r} Q${w} 0 ${w} ${r} V${h} H0 Z" fill="#fff"/></svg>`);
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
  if (key) { if (tiles.size > 300) tiles.clear(); tiles.set(key, out); }
  return out;
}

/** The app icon (the Deftar notebook), rounded, for the header. */
const logo = () => (g.__receiptLogo ??= (async () => {
  try {
    const s = 84;
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="22" fill="#fff"/></svg>`);
    return await sharp(await readFile(path.join(publicDir(), "icons", "icon-512.png"))).resize(s, s).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  } catch { return null; }
})());

/* ----------------------------- drawing ----------------------------- */

/** Moroccan dirham cues: a banknote and three coins. */
const money = (x: number, y: number) => `
  <g transform="translate(${x} ${y})">
    <rect x="0" y="14" width="118" height="66" rx="10" fill="#2f9e6e" stroke="#bff2d9" stroke-width="3"/>
    <circle cx="59" cy="47" r="18" fill="none" stroke="#bff2d9" stroke-width="3"/>
    ${text(59, 54, "DH", 17, { anchor: "middle", fill: "#e8fff4", weight: 800 })}
    <circle cx="140" cy="62" r="26" fill="#f2c14e" stroke="#9a6b12" stroke-width="3"/>
    <circle cx="160" cy="44" r="26" fill="#f6cf62" stroke="#9a6b12" stroke-width="3"/>
    <circle cx="150" cy="24" r="24" fill="#ffd977" stroke="#9a6b12" stroke-width="3"/>
    ${text(150, 31, "DH", 17, { anchor: "middle", fill: "#7a5208", weight: 800 })}
  </g>`;

const HEADER_H = 124;
/** Header: logo + "deftar دفتر" on the left, the shop's name on the right. */
function header(shopName: string) {
  return `
    <rect x="0" y="0" width="${CARD_W}" height="${HEADER_H}" fill="#000" fill-opacity="0.24"/>
    ${text(144, 82, "deftar", 62, { family: SERIF, weight: 400 })}
    ${text(330, 80, "دفتر", 34, { fill: C.lav, weight: 700 })}
    ${text(CARD_W - 40, 78, clip(shopName || "Deftar", 24), 36, { anchor: "end" })}`;
}

const hasArabic = (s: string) => /[؀-ۿ]/.test(s);

/** The three-language message panel, with arrows pointing down to what follows; the person's language comes first. */
function messagePanel(y: number, m: { ar: string; fr: string; en: string }, lang: ReceiptLang = "ar") {
  const order = [lang, ...(["ar", "fr", "en"] as const).filter((l) => l !== lang)];
  const h = 176;
  const arrow = (x: number) => `<path d="M${x - 16} ${y + h / 2 - 10} L${x} ${y + h / 2 + 10} L${x + 16} ${y + h / 2 - 10}" fill="none" stroke="${C.mint}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
  return {
    h,
    svg: `
    <rect x="40" y="${y}" width="${CARD_W - 80}" height="${h}" rx="28" fill="${C.panel}" stroke="${C.line}" stroke-width="3"/>
    ${arrow(92)}${arrow(CARD_W - 92)}
    ${order.map((l, i) => i === 0
      ? text(CARD_W / 2, y + 62, m[l], l === "ar" ? 38 : 34, { anchor: "middle", weight: 800, rtl: l === "ar" })
      : text(CARD_W / 2, y + (i === 1 ? 112 : 152), m[l], l === "ar" ? 30 : 28, { anchor: "middle", weight: 600, fill: C.soft, rtl: l === "ar" })).join("")}`,
  };
}

function frame(height: number, inner: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${height}" viewBox="0 0 ${CARD_W} ${height}">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.bg1}"/><stop offset="1" stop-color="${C.bg0}"/></linearGradient></defs>
    <rect width="${CARD_W}" height="${height}" fill="url(#bg)"/>
    ${inner}
  </svg>`;
}

/** Renders the visual receipt (or the WhatsApp number test card) as a PNG buffer. */
export async function renderVisualReceipt(input: ReceiptCardInput): Promise<Buffer> {
  const lg = await logo();
  const logoLayer: OverlayOptions[] = lg ? [{ input: lg, left: 40, top: 20 }] : [];

  if (input.kind === "verify") {
    const msg = messagePanel(HEADER_H + 18, VERIFY_MESSAGE);
    const cy = HEADER_H + 18 + msg.h + 150;
    const H = Math.max(CARD_H, cy + 170);
    const inner = `${header(input.shop ?? "Deftar")}${msg.svg}
      <circle cx="600" cy="${cy}" r="132" fill="${C.mint}" fill-opacity="0.14"/>
      <circle cx="600" cy="${cy}" r="100" fill="${C.mint}"/>
      <path d="M552 ${cy + 2} L586 ${cy + 36} L650 ${cy - 30}" fill="none" stroke="#063a2c" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>`;
    return sharp(Buffer.from(frame(H, inner))).composite(logoLayer).png({ compressionLevel: 6 }).toBuffer();
  }

  const { shown, more } = cardsFor(input.lines);
  const slots = shown.length + (more ? 1 : 0) || 1;
  const big = slots <= ROW_MAX;
  const perRow = big ? slots : ROW_MAX;
  const rows = Math.ceil(slots / perRow);
  const gx = big ? 22 : 18, gy = 14;
  const cw = Math.min(big ? 300 : 212, Math.floor((CARD_W - 80 - gx * (perRow - 1)) / perRow));
  const ph = big ? Math.round(cw * 0.8) : 136;
  const pillH = big ? 58 : 44, pillGap = big ? 14 : 10;
  const nameF = big ? 26 : 19, nameH = big ? 40 : 30, nameMax = big ? 17 : 15;
  const ch = ph + nameH + pillH + pillGap * 2;
  const qH = big ? 54 : 40, qF = big ? 34 : 26;

  const msg = messagePanel(HEADER_H + 18, input.message ?? RECEIPT_MESSAGE, input.lang);
  const gridTop = HEADER_H + 18 + msg.h + 22;
  const gridH = rows * ch + (rows - 1) * gy;
  const stripY = gridTop + gridH + 26, stripH = 104;
  const H = Math.max(CARD_H, stripY + stripH + 28);
  const slotXY = (i: number) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, slots - row * perRow);
    const rowLeft = Math.round((CARD_W - (cw * inRow + gx * (inRow - 1))) / 2);
    return { x: rowLeft + (i - row * perRow) * (cw + gx), y: gridTop + row * (ch + gy) };
  };

  const parts: string[] = [header(input.shop), msg.svg];
  /** drawn above the photos (a second SVG layer) */
  const badges: string[] = [];
  const composites: OverlayOptions[] = [...logoLayer];
  const tilesP = shown.map((l) => tile(l, cw - 6, ph));
  for (let i = 0; i < shown.length; i++) {
    const l = shown[i];
    const { x, y } = slotXY(i);
    parts.push(`<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="${big ? 24 : 18}" fill="${C.card}" stroke="${C.line}" stroke-width="3"/>`);
    // the product's name under the photo, then the price pill
    const name = clip((l.label ?? l.name).trim() || l.name, nameMax);
    parts.push(text(x + cw / 2, y + ph + pillGap + nameF * 0.95, name, nameF, { anchor: "middle", weight: 700, fill: C.soft, rtl: hasArabic(name) }));
    const pillY = y + ph + pillGap + nameH;
    const price = `${dh(l.price * l.qty)} DH`;
    const fs = big ? (price.length > 9 ? 28 : 34) : price.length > 9 ? 21 : 25;
    parts.push(`<rect x="${x + 10}" y="${pillY}" width="${cw - 20}" height="${pillH}" rx="${pillH / 2}" fill="${C.maj}"/>`);
    parts.push(text(x + cw / 2, pillY + pillH / 2 + fs * 0.36, price, fs, { anchor: "middle", weight: 800 }));
    if (l.qty > 1) {
      // ×qty badge on the photo's top-right corner
      const q = `×${l.qty}`;
      const bw = (big ? 30 : 22) + q.length * (big ? 20 : 15);
      badges.push(`<rect x="${x + cw - bw - 8}" y="${y + 8}" width="${bw}" height="${qH}" rx="${qH / 2}" fill="${C.saff}" stroke="${C.saffInk}" stroke-width="3"/>`);
      badges.push(text(x + cw - 8 - bw / 2, y + 8 + qH / 2 + qF * 0.36, q, qF, { anchor: "middle", weight: 900, fill: C.saffInk }));
    }
  }
  const done = await Promise.all(tilesP);
  done.forEach((t, i) => { const { x, y } = slotXY(i); composites.push({ input: t, left: x + 3, top: y + 3 }); });
  if (more) {
    const { x, y } = slotXY(shown.length);
    parts.push(`<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="18" fill="${C.card}" stroke="${C.saff}" stroke-width="4" stroke-dasharray="14 10"/>`);
    parts.push(text(x + cw / 2, y + ch / 2 + 22, `+${more}`, 62, { anchor: "middle", weight: 900, fill: C.saff }));
  }

  const total = `${dh(input.total)} DH`;
  const tf = total.length > 11 ? 64 : 76;
  parts.push(`
    <rect x="40" y="${stripY}" width="${CARD_W - 80}" height="${stripH}" rx="${stripH / 2}" fill="${C.saff}"/>
    ${money(78, stripY + 6)}
    ${text(298, stripY + 46, "المجموع", 26, { fill: C.saffInk, weight: 800, rtl: true, anchor: "end" })}
    ${text(298, stripY + 82, "Total", 24, { fill: C.saffInk, weight: 700 })}
    ${text(CARD_W - 90, stripY + stripH / 2 + tf * 0.36, `= ${total}`, tf, { anchor: "end", weight: 900, fill: C.saffInk })}`);
  // photos go on top of the card layer; the ×qty badges on top of the photos
  const svg = frame(H, parts.join(""));
  const over = `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${H}">${badges.join("")}</svg>`;
  return sharp(Buffer.from(svg)).composite([...composites, { input: Buffer.from(over), left: 0, top: 0 }]).png({ compressionLevel: 6 }).toBuffer();
}
