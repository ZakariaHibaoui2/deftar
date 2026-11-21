/**
 * The WhatsApp bot's language: on the first message Deftar sends to a number, the person is asked which language the
 * receipts should use (1 العربية · 2 Français · 3 English). Their answer names the products on every photo receipt.
 * Pure module (no imports) so node:test can exercise it.
 */
export type WaLang = "ar" | "fr" | "en";

/** Sent once, right after the first WhatsApp message to a number (and again if they write something we don't know). */
export const LANG_PROMPT = [
  "مرحبا بيك ف دفتر 👋",
  "بأي لغة نكتبو ليك سميات السلعة ف الوصل؟ جاوب بالرقم:",
  "",
  "1️⃣  العربية",
  "2️⃣  Français",
  "3️⃣  English",
  "",
  "Deftar : répondez 1, 2 ou 3 pour la langue de vos reçus.",
  "Deftar: reply 1, 2 or 3 for the language of your receipts.",
].join("\n");

export const LANG_CONFIRM: Record<WaLang, string> = {
  ar: "مزيان ✅ غادي نكتبو ليك سميات السلعة بالعربية ف كل وصل.\nباش تبدل اللغة، صيفط 1 أو 2 أو 3.",
  fr: "Parfait ✅ Les noms des articles seront écrits en français sur chaque reçu.\nPour changer de langue, envoyez 1, 2 ou 3.",
  en: "Done ✅ Item names will be written in English on every receipt.\nTo change the language, send 1, 2 or 3.",
};

/** Someone sent their 4-digit code to the bot instead of saying it at the counter. */
export const PIN_HERE: Record<WaLang, string> = {
  ar: "ما تصيفطش الكود هنا 🙏\nعطيه للحانوتي ف الحانوت، هو اللي كيدخلو باش يتأكد الشرا.",
  fr: "N'envoyez pas le code ici 🙏\nDonnez-le au commerçant, au magasin : c'est lui qui le saisit pour confirmer l'achat.",
  en: "Don't send the code here 🙏\nGive it to the shopkeeper at the counter: they type it in to confirm the purchase.",
};

/** The caption under the photo receipt (no "PIN" in Darija: الكود). */
export const pinCaption = (pin: string, lang: WaLang = "en") =>
  lang === "ar" ? `دفتر · الكود: ${pin}` : lang === "fr" ? `Deftar · code : ${pin}` : `Deftar PIN: ${pin}`;

const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
const clean = (s: string) => latin(s).normalize("NFKC").toLowerCase().replace(/[ً-ٟـ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const WORDS: Record<WaLang, string[]> = {
  ar: ["1", "ar", "arabe", "arabic", "arabi", "darija", "عربية", "العربية", "عربي", "العربي", "الدارجة", "دارجة", "داريجة"],
  fr: ["2", "fr", "francais", "français", "french", "fransawi", "فرنسية", "الفرنسية", "فرنساوية", "بالفرنسية"],
  en: ["3", "en", "english", "anglais", "ang", "انجليزية", "الانجليزية", "إنجليزية", "الإنجليزية", "انجليزي", "نجليزية"],
};

/** "1", "١", "Français", "english please"… → the language; anything else → null. */
export function parseLangChoice(input: unknown): WaLang | null {
  if (typeof input !== "string" || input.length > 60) return null;
  const s = clean(input);
  if (!s) return null;
  const first = s.split(" ")[0];
  for (const lang of ["ar", "fr", "en"] as const) if (WORDS[lang].includes(s) || WORDS[lang].includes(first)) return lang;
  return null;
}

/** A message that is just a 4-digit code (spaces allowed: "12 34"). */
export const looksLikePin = (input: unknown) => typeof input === "string" && /^\d{4}$/.test(latin(input).replace(/[\s-]/g, ""));

/** What the bot answers to one inbound message. `known` = a number Deftar already wrote to (never reply to strangers). */
export function botReply(text: unknown, o: { known: boolean; lang: WaLang | null; promptedRecently: boolean }): { reply: string | null; setLang?: WaLang; prompted?: boolean } {
  if (!o.known) return { reply: null };
  const choice = parseLangChoice(text);
  if (choice) return { reply: LANG_CONFIRM[choice], setLang: choice };
  if (looksLikePin(text)) return { reply: PIN_HERE[o.lang ?? "ar"] + (o.lang ? "" : `\n\n${PIN_HERE.fr}\n\n${PIN_HERE.en}`) };
  if (o.promptedRecently) return { reply: null };
  return { reply: LANG_PROMPT, prompted: true };
}
