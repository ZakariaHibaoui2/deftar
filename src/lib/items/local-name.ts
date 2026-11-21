/**
 * A product's name in the customer's language, for the WhatsApp photo receipt.
 * 1. a catalog name ("Milk 1L") → the app's own translation (src/lib/i18n)
 * 2. a name the shop typed that is just a known product + a size ("skar 1kg", "Huile d'olive 1L", "Yogurt")
 *    → that product's word in the language + the size, as typed
 * 3. anything more specific ("Pain complet", "Harcha maison") → exactly as the shop typed it: never lose a detail
 * Pure module (relative imports only) so node:test can exercise it.
 */
import { fold, KEYWORDS } from "./photos.ts";

export type NameLang = "ar" | "fr" | "en";

/** photo slug → [Darija, French, English] */
const WORD: Record<string, [string, string, string]> = {
  "olive-oil": ["زيت العود", "Huile d'olive", "Olive oil"], "tomato-paste": ["معجون الطماطم", "Concentré de tomate", "Tomato paste"],
  "toilet-paper": ["ورق الطواليت", "Papier toilette", "Toilet paper"], tea: ["أتاي", "Thé", "Tea"], sugar: ["سكر", "Sucre", "Sugar"],
  bread: ["خبز", "Pain", "Bread"], milk: ["حليب", "Lait", "Milk"], eggs: ["بيض", "Œufs", "Eggs"], flour: ["فارينة", "Farine", "Flour"],
  rice: ["روز", "Riz", "Rice"], coffee: ["قهوة", "Café", "Coffee"], couscous: ["كسكس", "Couscous", "Couscous"],
  tomatoes: ["مطيشة", "Tomates", "Tomatoes"], water: ["الما", "Eau", "Water"], yogurt: ["رايب", "Yaourt", "Yogurt"],
  butter: ["زبدة", "Beurre", "Butter"], cheese: ["فرماج", "Fromage", "Cheese"], sardines: ["سردين", "Sardines", "Sardines"],
  pasta: ["معكرونة", "Pâtes", "Pasta"], lentils: ["عدس", "Lentilles", "Lentils"], chickpeas: ["حمص", "Pois chiches", "Chickpeas"],
  mint: ["نعناع", "Menthe", "Mint"], olives: ["زيتون", "Olives", "Olives"], dates: ["تمر", "Dattes", "Dates"],
  biscuits: ["بيسكوي", "Biscuits", "Biscuits"], soda: ["مونادا", "Soda", "Soda"], detergent: ["صابون الغسيل", "Lessive", "Detergent"],
  bleach: ["جافيل", "Javel", "Bleach"], soap: ["صابون", "Savon", "Soap"], gas: ["بوطة", "Bouteille de gaz", "Butane gas"],
  candles: ["شمع", "Bougies", "Candles"], topup: ["تعبئة", "Recharge", "Phone top-up"],
};
const IDX: Record<NameLang, 0 | 1 | 2> = { ar: 0, fr: 1, en: 2 };

/** "1kg", "250 g", "1.5L", "×6", "x4" (the size or count the shop typed) */
const SIZE = /(?:[×x]\s?\d+|\d+(?:[.,]\d+)?\s?(?:kg|gr|g|ml|cl|l|litres?|كيلو|كلغ|غرام|لتر)?)(?![\p{L}])/giu;

function sizeIn(lang: NameLang, size: string) {
  const s = size.replace(/\s+/g, "").replace(/^x/i, "×");
  if (lang !== "ar") return s.replace(/(\d)(kg|gr|g|ml|cl)$/i, (_, d, u) => `${d}${u.toLowerCase()}`);
  // Darija: "1 كيلو", "250 غرام"; litres stay "1L" like the app's catalog names
  return s.replace(/(\d)kg$/i, "$1 كيلو").replace(/(\d)(?:gr|g)$/i, "$1 غرام").replace(/(\d)l$/i, "$1L");
}

export function localItemName(lang: NameLang, name: string, translate: (lang: NameLang, s: string) => string): string {
  const typed = String(name ?? "").trim();
  if (!typed) return typed;
  const t = translate(lang, typed);
  if (t !== typed) return t;
  const n = fold(typed);
  for (const [slug, words] of KEYWORDS) {
    const w = words.map(fold).find((k) => n.includes(k));
    if (!w) continue;
    const sizes = typed.match(SIZE) ?? [];
    // what's left once the product word and the sizes are gone must be nothing (or punctuation)
    // (a plural ending stays with the word: "eggs", "tomates")
    const word = new RegExp(`${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\p{L}{0,2}`, "u");
    const rest = n.replace(word, " ").replace(SIZE, " ").replace(/[^\p{L}\p{N}]+/gu, "");
    if (rest || !WORD[slug]) return typed;
    return [WORD[slug][IDX[lang]], ...sizes.map((s) => sizeIn(lang, s))].join(" ");
  }
  return typed;
}
