/**
 * The Deftar WhatsApp bot: what someone can ask from their phone, and the answers' wording.
 *   0 menu · 1/2/3 language · 4 my credit · 5 last receipt · 6 what's waiting
 * Words work too, in Darija, French and English ("solde", "الكريدي", "receipt"…).
 * The numbers come from the ledger (src/lib/elder/service.ts gathers them); this module only words them.
 * Pure module (relative imports only) so node:test can exercise it.
 */
import { parseLangChoice, looksLikePin, type WaLang } from "./wa-lang.ts";

export type BotCommand = { type: "lang"; lang: WaLang } | { type: "menu" | "balance" | "receipt" | "pending" | "pin" };

const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
const clean = (s: string) => latin(s).normalize("NFKD").toLowerCase().replace(/[̀-ًͯ-ٟـ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const WORDS: [BotCommand["type"], string[]][] = [
  ["menu", ["0", "menu", "help", "aide", "start", "hi", "hello", "salam", "slm", "bonjour", "bonsoir", "مساعدة", "قائمة", "القائمة", "سلام", "السلام", "مرحبا", "اهلا", "أهلا"]],
  ["balance", ["4", "balance", "solde", "credit", "compte", "dette", "kridi", "كريدي", "الكريدي", "رصيد", "الرصيد", "الحساب", "حسابي", "شحال", "الدين", "عليا"]],
  ["receipt", ["5", "receipt", "recu", "ticket", "facture", "last", "dernier", "wasl", "وصل", "الوصل", "اخر", "آخر", "فاكتورة"]],
  ["pending", ["6", "pending", "attente", "waiting", "en attente", "معلق", "كيتسنا", "تسنا", "باقي", "انتظار"]],
];

/** One inbound message → what it asks for (null: not a command). */
export function parseCommand(input: unknown): BotCommand | null {
  if (typeof input !== "string" || input.length > 80) return null;
  const lang = parseLangChoice(input);
  if (lang) return { type: "lang", lang };
  if (looksLikePin(input)) return { type: "pin" };
  const s = clean(input);
  if (!s) return null;
  const first = s.split(" ")[0];
  for (const [type, words] of WORDS) if (words.includes(s) || words.includes(first) || (s.length <= 30 && words.some((w) => w.length > 3 && s.includes(w)))) return { type } as BotCommand;
  return null;
}

/* ----------------------------- wording ----------------------------- */

/** 1234.5 → "1,234.50" (digits left to right in every language) */
export const money = (n: number) => {
  const r = Math.round(n * 100) / 100;
  const [i, d] = r.toFixed(2).split(".");
  return `${i.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${d === "00" ? "" : `.${d}`}`;
};
/** amounts: "درهم" in Darija (never "DH"), "DH" otherwise */
export const amt = (lang: WaLang, n: number) => (lang === "ar" ? `${money(n)} درهم` : `${money(n)} DH`);
/** "21/11 14:05", Morocco time */
export function when(ts: number) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`;
}

export function menu(lang: WaLang, name?: string): string {
  const n = name?.trim() ? ` ${name.trim()}` : "";
  if (lang === "fr") return [`Bonjour${n} 👋 Ici Deftar.`, "Envoyez un chiffre :", "", "4️⃣  Mon crédit (combien je dois)", "5️⃣  Mon dernier reçu", "6️⃣  Ce qui attend (achats, signatures, paiements)", "0️⃣  Ce menu", "", "1️⃣ العربية · 2️⃣ Français · 3️⃣ English"].join("\n");
  if (lang === "en") return [`Hi${n} 👋 This is Deftar.`, "Send a number:", "", "4️⃣  My credit (how much I owe)", "5️⃣  My last receipt", "6️⃣  What's waiting (purchases, signatures, payments)", "0️⃣  This menu", "", "1️⃣ العربية · 2️⃣ Français · 3️⃣ English"].join("\n");
  return [`سلام${n} 👋 هنا دفتر.`, "صيفط الرقم:", "", "4️⃣  الكريدي ديالي (شحال عليا)", "5️⃣  آخر وصل ديالي", "6️⃣  اللي كيتسنا (شرا، توقيع، خلاص)", "0️⃣  هاد القائمة", "", "1️⃣ العربية · 2️⃣ Français · 3️⃣ English"].join("\n");
}

export const NOT_LINKED: Record<WaLang, string> = {
  ar: "هاد الرقم ما مربوط بحتى حساب ف دفتر.\nسجل ف التطبيق بنفس الرقم، ومن بعد صيفط 4.",
  fr: "Ce numéro n'est lié à aucun compte Deftar.\nInscrivez-vous dans l'application avec ce numéro, puis envoyez 4.",
  en: "This number isn't linked to a Deftar account.\nSign up in the app with this number, then send 4.",
};

export type ShopBalance = { shop: string; balance: number; limit: number; waiting: number };

/** 4 → what is owed in each shop, or "all clear". */
export function balanceText(lang: WaLang, shops: ShopBalance[], name?: string): string {
  const L = {
    ar: { title: "📒 الكريدي ديالك", none: "حتى حانوت ما حل ليك كارني ف دفتر مازال.", owe: (s: ShopBalance) => `🏪 ${s.shop}: عليك ${amt("ar", s.balance)} (السقف: ${amt("ar", s.limit)})`, clear: (s: ShopBalance) => `🏪 ${s.shop}: خالص ✅ ما عليك والو`, total: (n: number) => `المجموع: ${amt("ar", n)}`, allClear: "✅ نتا خالص ف كاع الحوانت.", wait: (n: number) => `⏳ ${n} حاجة كتسنا: صيفط 6` },
    fr: { title: "📒 Votre crédit", none: "Aucun magasin ne vous a encore ouvert de carnet Deftar.", owe: (s: ShopBalance) => `🏪 ${s.shop} : vous devez ${amt("fr", s.balance)} (plafond ${amt("fr", s.limit)})`, clear: (s: ShopBalance) => `🏪 ${s.shop} : à jour ✅ rien à payer`, total: (n: number) => `Total : ${amt("fr", n)}`, allClear: "✅ Vous êtes à jour dans tous vos magasins.", wait: (n: number) => `⏳ ${n} élément(s) en attente : envoyez 6` },
    en: { title: "📒 Your credit", none: "No shop has opened a Deftar karné for you yet.", owe: (s: ShopBalance) => `🏪 ${s.shop}: you owe ${amt("en", s.balance)} (limit ${amt("en", s.limit)})`, clear: (s: ShopBalance) => `🏪 ${s.shop}: all clear ✅ nothing to pay`, total: (n: number) => `Total: ${amt("en", n)}`, allClear: "✅ You're all clear in every shop.", wait: (n: number) => `⏳ ${n} item(s) waiting: send 6` },
  }[lang];
  const head = name?.trim() ? `${L.title} · ${name.trim()}` : L.title;
  if (!shops.length) return `${head}\n\n${L.none}`;
  const owed = Math.round(shops.reduce((a, s) => a + s.balance, 0) * 100) / 100;
  const waiting = shops.reduce((a, s) => a + s.waiting, 0);
  const lines = [head, "", ...shops.map((s) => (s.balance > 0 ? L.owe(s) : L.clear(s)))];
  lines.push("", owed > 0 ? (shops.length > 1 ? L.total(owed) : "") : L.allClear);
  if (waiting) lines.push(L.wait(waiting));
  return lines.filter((l, i, a) => !(l === "" && (a[i - 1] === "" || i === a.length - 1))).join("\n").trim();
}

export type EntryStatus = "pending" | "signed" | "rejected" | "settled" | "queued" | "pending_elder_otp" | "expired";
const STATUS: Record<WaLang, Partial<Record<EntryStatus, string>>> = {
  ar: { signed: "مأكد ✅", pending_elder_otp: "كيتسنا الكود ف الحانوت ⏳", pending: "كيتسنا التوقيع ديالك ف التطبيق ⏳", rejected: "ملغي ❌", expired: "سالا الوقت ⌛" },
  fr: { signed: "confirmé ✅", pending_elder_otp: "attend le code au magasin ⏳", pending: "attend votre signature dans l'app ⏳", rejected: "refusé ❌", expired: "expiré ⌛" },
  en: { signed: "confirmed ✅", pending_elder_otp: "waiting for the code at the shop ⏳", pending: "waiting for your signature in the app ⏳", rejected: "refused ❌", expired: "expired ⌛" },
};
export const statusText = (lang: WaLang, s: EntryStatus) => STATUS[lang][s] ?? s;

export type ReceiptInfo = { shop: string; amount: number; at: number; status: EntryStatus; items: number };
/** 5 → the caption under the last receipt's photo (or the answer when there's none). */
export function lastReceiptText(lang: WaLang, r: ReceiptInfo | null): string {
  if (!r) return { ar: "ما كاين حتى وصل مازال.", fr: "Aucun reçu pour l'instant.", en: "No receipt yet." }[lang];
  const head = { ar: "🧾 آخر وصل ديالك", fr: "🧾 Votre dernier reçu", en: "🧾 Your last receipt" }[lang];
  const n = { ar: `${r.items} سلعة`, fr: `${r.items} article${r.items > 1 ? "s" : ""}`, en: `${r.items} item${r.items > 1 ? "s" : ""}` }[lang];
  return [head, `🏪 ${r.shop} · ${when(r.at)}`, `${amt(lang, r.amount)} · ${n}`, statusText(lang, r.status)].join("\n");
}

export type WaitingItem = { kind: "code" | "signature" | "cash"; shop: string; amount: number; at: number };
/** 6 → everything waiting on the person, with what to do. */
export function pendingText(lang: WaLang, items: WaitingItem[]): string {
  const L = {
    ar: { title: "⏳ اللي كيتسنا", none: "✅ والو كيتسنا. كلشي مزيان.", code: "شرا كيتسنا الكود: عطي الكود اللي ف الوصل للحانوتي (إلا سالا الوقت، طلب منو يعاود يصيفطو)", signature: "كريدي كيتسنا التوقيع ديالك ف التطبيق", cash: "خلاص بالكاش كيتسنا التأكيد ديالك ف التطبيق" },
    fr: { title: "⏳ En attente", none: "✅ Rien en attente. Tout est en ordre.", code: "achat qui attend le code : donnez le code du reçu au commerçant (s'il a expiré, demandez-lui de le renvoyer)", signature: "crédit qui attend votre signature dans l'app", cash: "paiement en espèces à confirmer dans l'app" },
    en: { title: "⏳ Waiting", none: "✅ Nothing waiting. All good.", code: "purchase waiting for the code: give the code from the receipt to the shopkeeper (if it expired, ask them to resend it)", signature: "credit waiting for your signature in the app", cash: "cash payment to confirm in the app" },
  }[lang];
  if (!items.length) return L.none;
  const sorted = [...items].sort((a, b) => b.at - a.at);
  return [L.title, "", ...sorted.map((x) => `• 🏪 ${x.shop} · ${amt(lang, x.amount)} · ${when(x.at)}\n  ${L[x.kind]}`)].join("\n");
}

/** The message panel on a past receipt (no code to give: it's a copy). */
export const COPY_MESSAGE = {
  ar: "نسخة من آخر شرا ديالك",
  fr: "Copie de votre dernier achat",
  en: "A copy of your last purchase",
};
