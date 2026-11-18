import type { Dict } from "./index";

/** English source -> Arabic (Moroccan Darija) + French. */
export const DICT_CARDS: Dict = {
  "{v0} card ending {v1}, expires {v2}": { ar: "كارط {v0} اللي كتسالي ب {v1}، صالحة حتى {v2}", fr: "Carte {v0} se terminant par {v1}, expire {v2}" },
  "Card preview": { ar: "معاينة الكارط", fr: "Aperçu de la carte" },
  "Card front": { ar: "الوجه", fr: "Recto" },
  "Card back": { ar: "الضهر", fr: "Verso" },
  "Remove": { ar: "حيّد", fr: "Retirer" },
  "Tap again to remove": { ar: "ورك عاوتاني باش تحيّدها", fr: "Touchez encore pour retirer" },
  "Link a bank card to pay your tab in one tap. Only the last 4 digits are kept.": {
    ar: "زيد كارط بنكية باش تخلّص الكريدي ديالك بضغطة وحدة. كنحتافظو غير ب 4 الأرقام الأخيرة.",
    fr: "Ajoutez une carte bancaire pour régler votre ardoise en un geste. Seuls les 4 derniers chiffres sont conservés.",
  },
  "Expires": { ar: "كتسالي", fr: "Expire" },
  "Expiry": { ar: "تاريخ الصلاحية", fr: "Expiration" },
  "MM/YY": { ar: "شهر/سنة", fr: "MM/AA" },
  "Security code (CVC)": { ar: "رمز الأمان (CVC)", fr: "Code de sécurité (CVC)" },
  "As printed on the card": { ar: "بحال اللي مكتوب على الكارط", fr: "Tel qu'imprimé sur la carte" },
  "Back to profile": { ar: "رجع للبروفيل", fr: "Retour au profil" },
  "Use another card": { ar: "استعمل كارط خرا", fr: "Utiliser une autre carte" },
  "Checking with your bank…": { ar: "كنتأكدو مع البنك ديالك…", fr: "Vérification auprès de votre banque…" },
  "Card verified by your bank": { ar: "البنك ديالك أكّد الكارط", fr: "Carte vérifiée par votre banque" },
  "Adding it to your wallet…": { ar: "كنزيدوها للمحفظة ديالك…", fr: "Ajout à votre portefeuille…" },
  "Card added!": { ar: "تزادت الكارط!", fr: "Carte ajoutée !" },
  "Phone verified": { ar: "التيليفون تأكّد", fr: "Téléphone vérifié" },
  "Email verified": { ar: "الإيميل تأكّد", fr: "E-mail vérifié" },
};
