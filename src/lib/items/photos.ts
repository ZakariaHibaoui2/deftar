/**
 * Which studio photo shows a grocery item (pure: shared by the app's product cards and the server's
 * WhatsApp visual receipt). Exact catalog names first, then keywords in English, French, Darija and Arabic,
 * so "Atay", "Thé vert" or "أتاي" still get the tea photo. Unknown items get the generic basket photo.
 */

/** Catalog name → photo slug (public/img/p-<slug>.webp). */
export const PRODUCT_PHOTOS: Record<string, string> = {
  "Bread": "bread", "Milk 1L": "milk", "Eggs ×6": "eggs", "Sugar 2kg": "sugar",
  "Olive oil 1L": "olive-oil", "Tea 200g": "tea", "Flour 5kg": "flour", "Rice 1kg": "rice",
  "Tomatoes 1kg": "tomatoes", "Butane gas": "gas", "Soap": "soap", "Water 1.5L": "water",
  "Coffee 250g": "coffee", "Yogurt ×4": "yogurt", "Butter 250g": "butter", "Cheese portions": "cheese",
  "Sardines can": "sardines", "Tomato paste": "tomato-paste", "Pasta 500g": "pasta", "Couscous 1kg": "couscous",
  "Lentils 1kg": "lentils", "Chickpeas 1kg": "chickpeas", "Fresh mint": "mint", "Olives 500g": "olives",
  "Dates 500g": "dates", "Biscuits": "biscuits", "Soda 1L": "soda", "Detergent 1kg": "detergent",
  "Bleach 1L": "bleach", "Toilet paper ×4": "toilet-paper", "Candles": "candles", "Phone top-up 20": "topup",
};

/** The generic grocery photo for anything unknown. */
export const FALLBACK_PHOTO = "placeholder";

/** [slug, keywords]: checked in order, so "olive oil" wins over "olive", "tomato paste" over "tomato". */
export const KEYWORDS: [string, string[]][] = [
  ["olive-oil", ["olive oil", "huile d'olive", "huile", "zit", "zitoun", "زيت"]],
  ["tomato-paste", ["tomato paste", "concentré", "concentre", "ma3jouna", "معجون"]],
  ["toilet-paper", ["toilet paper", "papier toilette", "papier hygiénique", "كلينيكس"]],
  ["tea", ["tea", "thé", "the vert", "atay", "atai", "اتاي", "أتاي", "شاي"]],
  ["sugar", ["sugar", "sucre", "sukkar", "sokkar", "skar", "سكر", "قالب"]],
  ["bread", ["bread", "pain", "khobz", "khoubz", "khubz", "خبز", "كسرة"]],
  ["milk", ["milk", "lait", "hlib", "7lib", "halib", "حليب"]],
  ["eggs", ["egg", "oeuf", "œuf", "bid", "beyd", "بيض"]],
  ["flour", ["flour", "farine", "dqiq", "d9i9", "دقيق", "فارينة"]],
  ["rice", ["rice", "riz", "rouz", "ruz", "روز", "أرز"]],
  ["coffee", ["coffee", "café", "cafe", "9ahwa", "qahwa", "قهوة"]],
  ["couscous", ["couscous", "kesksou", "seksou", "كسكس"]],
  ["tomatoes", ["tomato", "tomate", "matecha", "ماطيشة", "طماطم"]],
  ["water", ["water", "eau", "lma", "ma2", "ماء", "الما"]],
  ["yogurt", ["yogurt", "yoghurt", "yaourt", "danone", "رايب", "ياغورت"]],
  ["butter", ["butter", "beurre", "zebda", "زبدة"]],
  ["cheese", ["cheese", "fromage", "jben", "فرماج", "جبن"]],
  ["sardines", ["sardine", "sardin", "سردين"]],
  ["pasta", ["pasta", "pâtes", "pates", "macaroni", "spaghetti", "معكرونة"]],
  ["lentils", ["lentil", "lentille", "3des", "aades", "عدس"]],
  ["chickpeas", ["chickpea", "pois chiche", "hommos", "hummus", "حمص"]],
  ["mint", ["mint", "menthe", "na3na3", "nanaa", "نعناع"]],
  ["olives", ["olive", "zitoun", "زيتون"]],
  ["dates", ["date", "datte", "tmer", "tmar", "تمر"]],
  ["biscuits", ["biscuit", "gâteau", "gateau", "بيسكوي"]],
  ["soda", ["soda", "coca", "limonade", "مونادا"]],
  ["detergent", ["detergent", "lessive", "tide", "omo", "صابون الغسيل"]],
  ["bleach", ["bleach", "javel", "جافيل"]],
  ["soap", ["soap", "savon", "sabon", "صابون"]],
  ["gas", ["gas", "gaz", "butane", "bouta", "بوطة", "غاز"]],
  ["candles", ["candle", "bougie", "chem3a", "شمعة"]],
  ["topup", ["top-up", "topup", "recharge", "ta3bi2a", "تعبئة"]],
];

export const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[ً-ٟ]/g, "").trim();

/** Photo slug for an item name (exact catalog name, then keywords, then the generic basket). */
export function photoSlugFor(name: string): string {
  if (PRODUCT_PHOTOS[name]) return PRODUCT_PHOTOS[name];
  const n = fold(name);
  if (!n) return FALLBACK_PHOTO;
  for (const [slug, words] of KEYWORDS) if (words.some((w) => n.includes(fold(w)))) return slug;
  return FALLBACK_PHOTO;
}
