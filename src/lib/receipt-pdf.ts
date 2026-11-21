import type { Entry, LiveState } from "./live/model";

type Translate = (key: string, vars?: Record<string, string | number>) => string;
type ReceiptOptions = { t: Translate; locale: string; rtl: boolean; code: string };
const W = 420, H = 660, PAD = 28, SCALE = 3;
const ink = "#14152e", muted = "#55596a", accent = "#5843bf";

/** A small PDF container for browser-rendered JPEG pages. Canvas keeps Arabic
 * shaping and the app's own fonts intact without downloading a PDF/font library.
 * The accessible, selectable receipt remains available in the HTML view. */
export function receiptPdfBytes(pages: Uint8Array[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let length = 0;
  const offsets: number[] = [0];
  const append = (data: string | Uint8Array) => {
    const bytes = typeof data === "string" ? encoder.encode(data) : data;
    chunks.push(bytes); length += bytes.length;
  };
  const object = (id: number, body: string, stream?: Uint8Array) => {
    offsets[id] = length;
    append(`${id} 0 obj\n${body}`);
    if (stream) { append("\nstream\n"); append(stream); append("\nendstream"); }
    append("\nendobj\n");
  };
  append("%PDF-1.4\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`);
  pages.forEach((jpeg, i) => {
    const id = 3 + i * 3;
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Receipt ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    object(id + 1, `<< /Type /XObject /Subtype /Image /Width ${W * SCALE} /Height ${H * SCALE} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
    const content = encoder.encode(`q\n${W} 0 0 ${H} 0 0 cm\n/Receipt Do\nQ`);
    object(id + 2, `<< /Length ${content.length} >>`, content);
  });
  const xref = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) append(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const result = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) { result.set(chunk, at); at += chunk.length; }
  return result;
}

export async function createReceiptPdf(s: LiveState, e: Entry, options: ReceiptOptions): Promise<Blob> {
  const { locale, rtl, code } = options;
  const labels: Record<string, { ar: string; fr: string }> = {
    Items: { ar: "السلعة", fr: "Articles" },
    "Payment method": { ar: "طريقة الخلاص", fr: "Mode de paiement" },
    "Transaction ID": { ar: "رقم العملية", fr: "Identifiant de transaction" },
    Signature: { ar: "التوقيع", fr: "Signature" },
    Paid: { ar: "تخلّص", fr: "Payé" },
    "Pending sync": { ar: "كيتسنى يتزامن", fr: "Synchronisation en attente" },
    "QR code": { ar: "كود QR", fr: "Code QR" },
    "Tap to pay": { ar: "الخلاص بالتلامس", fr: "Sans contact" },
  };
  const lang = locale.startsWith("ar") ? "ar" : locale.startsWith("fr") ? "fr" : null;
  const t: Translate = (key, vars) => (lang && labels[key] ? labels[key][lang] : options.t(key, vars));
  const style = getComputedStyle(document.documentElement);
  const font = [style.getPropertyValue("--font-plex-ar"), style.getPropertyValue("--font-geist-sans"), "sans-serif"].filter((x) => x.trim()).join(",");
  // fonts are a nicety: a phone that can't load them still gets its PDF (with system fonts)
  try { await document.fonts.load(`500 16px ${font}`, "دفتر Receipt"); await document.fonts.ready; } catch { /* system font */ }
  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE; canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.scale(SCALE, SCALE);
  const pages: Uint8Array[] = [];
  let y = 0;
  const money = (n: number) => {
    const number = n.toLocaleString(lang === "fr" ? "fr-MA" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    // Draw Arabic currency separately: WebKit canvas can reorder mixed equations.
    return lang === "ar" ? number : `${number} DH`;
  };
  const text = (value: string, x: number, top: number, size = 14, color = ink, bold = false, align: CanvasTextAlign = "left", direction: CanvasDirection = "inherit") => {
    ctx.font = `${bold ? 600 : 400} ${size}px ${font}`;
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "top"; ctx.direction = direction;
    ctx.fillText(value, x, top);
  };
  const wrap = (value: string, width: number, size = 14, bold = false): string[] => {
    ctx.font = `${bold ? 600 : 400} ${size}px ${font}`;
    const lines: string[] = []; let line = "";
    // Break oversized identifiers as well as whitespace-separated names.
    for (const word of value.replace(/[\r\n]+/g, " ").split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= width) { line = candidate; continue; }
      if (line) { lines.push(line); line = ""; }
      for (const ch of word) {
        if (line && ctx.measureText(line + ch).width > width) { lines.push(line); line = ""; }
        line += ch;
      }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [""];
  };
  const paragraph = (value: string, size = 14, color = ink, bold = false) => {
    for (const line of wrap(value, W - PAD * 2, size, bold)) {
      ensure(size + 8);
      text(line, rtl ? W - PAD : PAD, y, size, color, bold, rtl ? "right" : "left", rtl ? "rtl" : "ltr");
      y += size + 8;
    }
  };
  const savePage = () => {
    text(`deftar · ${code}`, PAD, H - 27, 10, muted);
    text(String(pages.length + 1), W - PAD, H - 27, 10, muted, false, "right", "ltr");
    const raw = atob(canvas.toDataURL("image/jpeg", 0.94).split(",")[1]);
    pages.push(Uint8Array.from(raw, (ch) => ch.charCodeAt(0)));
  };
  const newPage = () => {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = ink; ctx.fillRect(0, 0, W, 68);
    text("deftar", PAD, 14, 28, "#ffffff", true, "left", "ltr");
    text(t("Receipt"), W - PAD, 24, 15, "#ffffff", false, "right", rtl ? "rtl" : "ltr");
    y = 88;
  };
  function ensure(height: number) {
    if (y + height > H - 48) { savePage(); newPage(); }
  }
  newPage();
  paragraph(s.merchant.name, 23, ink, true);
  paragraph(t(s.merchant.city), 13, muted);
  y += 10;
  const customer = s.customers.find((c) => c.id === e.customerId);
  if (customer) paragraph(`${t("Customer")}: ${customer.name}`, 14);
  paragraph(new Date(e.createdAt).toLocaleString(locale, { dateStyle: "long", timeStyle: "short" }), 13, muted);
  paragraph(`${t("No. {code}", { code })}`, 13, accent, true);
  y += 16;
  paragraph(t("Items"), 15, ink, true);
  const lines = e.lines?.length ? e.lines : [{ name: e.items || t(e.kind === "credit" ? "On credit" : e.kind === "topup" ? "Wallet top-up" : "Payment"), qty: 1, price: e.amount }];
  for (const line of lines) {
    const details = wrap(`${line.qty} × ${money(line.price)} = ${money(line.qty * line.price)}`, W - PAD * 2 - (rtl ? 50 : 0), 14);
    const rowHeight = wrap(t(line.name), W - PAD * 2, 16, true).length * 24 + details.length * 24 + 15;
    // Keep each normal item and its quantities together across page breaks.
    ensure(Math.min(rowHeight, H - 48 - 88));
    y += 6;
    paragraph(t(line.name), 16, ink, true);
    // Keep all numerals LTR, including inside an Arabic receipt.
    for (const detail of details) {
      ensure(24); text(detail, PAD, y, 14, muted, false, "left", "ltr");
      if (lang === "ar") text("درهم", W - PAD, y, 13, muted, false, "right", "rtl");
      y += 24;
    }
    ensure(9);
    ctx.fillStyle = "#e5e2ed"; ctx.fillRect(PAD, y, W - PAD * 2, 1); y += 9;
  }
  ensure(94); y += 10;
  ctx.fillStyle = "#eeeafa"; ctx.fillRect(PAD, y, W - PAD * 2, 74);
  text(t("Total"), PAD + 14, y + 10, 14, accent);
  text(money(e.amount), W - PAD - 14, y + 33, 27, ink, true, "right", "ltr");
  if (lang === "ar") text("درهم", PAD + 14, y + 40, 16, accent, false, "left", "rtl");
  y += 92;
  const method = e.kind === "credit" ? "On credit" : ({ qr: "QR code", tap: "Tap to pay", cash: "Cash", wallet: "Wallet" }[e.source as string] ?? "Payment");
  paragraph(`${t("Payment method")}: ${t(method)}`, 14);
  paragraph(`${t("Status")}: ${t({ signed: "Co-signed", settled: "Paid", rejected: "Refused by the customer", queued: "Pending sync", pending: "Waiting for the customer's signature", pending_elder_otp: "Waiting for the elder's SMS code", expired: "Not added: the elder's code was not given in time" }[e.status])}`, 14);
  if (e.confirmedBy) paragraph(t(e.confirmedBy === "WHATSAPP_VISUAL_PIN" ? "Confirmed with the WhatsApp PIN" : e.confirmedBy === "SMS_OTP" ? "Confirmed with the SMS code" : "Confirmed with the elder's SMS code"), 13, muted);
  if (e.signedWith) paragraph(`${t("Signature")}: ${t(e.signedWith)}`, 13, muted);
  y += 8;
  paragraph(t("Transaction ID"), 12, muted);
  for (const part of wrap(e.id, W - PAD * 2, 12)) { ensure(20); text(part, PAD, y, 12, muted, false, "left", "ltr"); y += 20; }
  savePage();
  return new Blob([receiptPdfBytes(pages).buffer as ArrayBuffer], { type: "application/pdf" });
}
