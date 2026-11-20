import type { Dict } from "./index";

/** Shop owners: optional legal documents at sign-in ("Make your store recognized!") and their server errors. */
export const DICT_V7: Dict = {
  "Make your store recognized!": { ar: "خلّي الحانوت ديالك معترف بيه!", fr: "Faites reconnaître votre boutique !" },
  "Optional. Add the 3 papers that show your shop operates legally in Morocco. Recognized stores earn more trust from customers and lenders.": {
    ar: "اختياري. زيد 3 الوراق اللي كيبيّنو بلي الحانوت ديالك خدام بشكل قانوني فالمغرب. الحوانت المعترف بيها كتربح ثقة كثر من الزبناء والممولين.",
    fr: "Facultatif. Ajoutez les 3 documents qui prouvent que votre boutique exerce légalement au Maroc. Les boutiques reconnues inspirent plus confiance aux clients et aux prêteurs.",
  },
  "Optional: show your papers so customers and lenders trust your shop.": { ar: "اختياري: ورّي الوراق ديالك باش يتيقو فيك الزبناء والممولين.", fr: "Facultatif : montrez vos papiers pour gagner la confiance des clients et des prêteurs." },
  "National ID card (CIN)": { ar: "البطاقة الوطنية (CIN)", fr: "Carte nationale d'identité (CIN)" },
  "The owner's CIN, front side": { ar: "البطاقة الوطنية ديال مول الحانوت، الوجه القدامي", fr: "La CIN du propriétaire, recto" },
  "Trade Register certificate (RC)": { ar: "شهادة السجل التجاري (RC)", fr: "Certificat du Registre de Commerce (RC)" },
  "Registre de Commerce extract, or auto-entrepreneur card": { ar: "مستخرج السجل التجاري، ولا بطاقة المقاول الذاتي", fr: "Extrait du Registre de Commerce, ou carte d'auto-entrepreneur" },
  "Professional tax certificate": { ar: "شهادة الضريبة المهنية", fr: "Attestation de taxe professionnelle" },
  "Taxe professionnelle (ex-patente), with your IF / ICE": { ar: "الضريبة المهنية (الباتانطا سابقا)، فيها IF / ICE ديالك", fr: "Taxe professionnelle (ex-patente), avec votre IF / ICE" },
  "Sent": { ar: "تصيفط", fr: "Envoyé" },
  "Change file": { ar: "بدّل الملف", fr: "Changer le fichier" },
  "Upload photo or PDF": { ar: "طلّع صورة ولا PDF", fr: "Envoyer une photo ou un PDF" },
  "Encrypted on our server and used only to verify your store. JPG, PNG, HEIC or PDF, 8 MB max each.": {
    ar: "مشفّرين فالسيرفور ديالنا وكنستعملوهم غير باش نتأكدو من الحانوت ديالك. JPG، PNG، HEIC ولا PDF، 8 ميغا ماكس لكل واحد.",
    fr: "Chiffrés sur notre serveur et utilisés uniquement pour vérifier votre boutique. JPG, PNG, HEIC ou PDF, 8 Mo max chacun.",
  },
  "Upload and continue": { ar: "صيفط وكمّل", fr: "Envoyer et continuer" },
  "Continue": { ar: "كمّل", fr: "Continuer" },
  "Skip for now": { ar: "فوّت دابا", fr: "Passer pour l'instant" },
  "They'll be sent right after you sign in.": { ar: "غادي يتصيفطو مباشرة من بعد ما تدخل.", fr: "Ils seront envoyés dès que vous serez connecté." },
  // server errors
  "The file is too large (8 MB max)": { ar: "الملف كبير بزاف (8 ميغا ماكس)", fr: "Le fichier est trop lourd (8 Mo max)" },
  "Use a photo (JPG, PNG, WebP, HEIC) or a PDF": { ar: "استعمل صورة (JPG، PNG، WebP، HEIC) ولا PDF", fr: "Utilisez une photo (JPG, PNG, WebP, HEIC) ou un PDF" },
  "Upload failed. Check your connection": { ar: "ما تصيفطش. شوف الكونيكسيون", fr: "Échec de l'envoi. Vérifiez votre connexion" },
  "This file isn't a PDF": { ar: "هاد الملف ماشي PDF", fr: "Ce fichier n'est pas un PDF" },
  "This PDF looks damaged": { ar: "هاد PDF باين خاسر", fr: "Ce PDF semble endommagé" },
  "This PDF contains active content. Export it again or send a photo": { ar: "هاد PDF فيه محتوى نشيط. عاود صدّرو ولا صيفط صورة", fr: "Ce PDF contient du contenu actif. Exportez-le à nouveau ou envoyez une photo" },
  "The photo is too small to read (at least 300 px)": { ar: "الصورة صغيرة بزاف باش تتقرا (300 px على الأقل)", fr: "La photo est trop petite pour être lue (300 px minimum)" },
  "Only the store owner can upload documents": { ar: "غير مول الحانوت اللي يقدر يطلّع الوراق", fr: "Seul le propriétaire peut envoyer des documents" },
  "Only the store owner can see this": { ar: "غير مول الحانوت اللي يقدر يشوف هادشي", fr: "Seul le propriétaire peut voir ceci" },
  "Unknown document": { ar: "وثيقة ما معروفاش", fr: "Document inconnu" },
  "Choose a file": { ar: "ختار ملف", fr: "Choisissez un fichier" },
  "Send the document as a file": { ar: "صيفط الوثيقة كملف", fr: "Envoyez le document sous forme de fichier" },
  "Invalid account": { ar: "حساب ماشي صالح", fr: "Compte invalide" },
};
