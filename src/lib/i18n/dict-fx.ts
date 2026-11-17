import type { Dict } from "./index";

/** English source -> Arabic (Moroccan Darija) + French. */
export const DICT_FX: Dict = {
  // Dafti the mascot
  "Dafti": { ar: "دفتي", fr: "Dafti" },
  "Tap me for a tip": { ar: "كليكي عليّ نعطيك نصيحة", fr: "Touchez-moi pour une astuce" },
  "Hide Dafti": { ar: "خبّي دفتي", fr: "Masquer Dafti" },
  "Show Dafti": { ar: "بيّن دفتي", fr: "Afficher Dafti" },
  "Tap a customer to see their full tab.": { ar: "كليكي على الزبون باش تشوف الكريدي ديالو كامل.", fr: "Touchez un client pour voir tout son carnet." },
  "Scan a QR to settle a debt in seconds.": { ar: "سكاني الـQR وخلّص الكريدي ف ثواني.", fr: "Scannez un QR pour régler une dette en quelques secondes." },
  "Every entry is co-signed: no more arguments.": { ar: "كل عملية موقّعة من الجوج: صافي ما بقاش الصداع.", fr: "Chaque ligne est co-signée : fini les disputes." },
  "Works offline. I sync when the network is back.": { ar: "خدّام بلا ريزو. كنزامن ملّي يرجع الريزو.", fr: "Fonctionne hors ligne. Je synchronise dès que le réseau revient." },
  "Pay on time to grow your credit limit.": { ar: "خلّص ف الوقت باش يكبر السقف ديال الكريدي ديالك.", fr: "Payez à temps pour augmenter votre plafond de crédit." },
  "Set a reminder and I will nudge your customers politely.": { ar: "دير تذكير وأنا نفكّر الزبناء بالذوق.", fr: "Programmez un rappel et je relancerai vos clients poliment." },
  "Your notebook is backed up. Nothing gets lost.": { ar: "الكارني ديالك محفوظ. والو ما كيضيع.", fr: "Votre carnet est sauvegardé. Rien ne se perd." },
  "Shake the snow globe for luck!": { ar: "حرّك كورة الثلج باش يجيك الزهر!", fr: "Secouez la boule à neige pour la chance !" },
  // ready-made reactions for fx.react(mood, text)
  "Payment received!": { ar: "توصّلنا بالخلاص!", fr: "Paiement reçu !" },
  "Done!": { ar: "صافي!", fr: "C'est fait !" },
  "Well done!": { ar: "مزيان بزاف!", fr: "Bravo !" },
  "Oops, try again.": { ar: "أوبس، عاود جرّب.", fr: "Oups, réessayez." },
  "Let me think…": { ar: "خليني نفكّر…", fr: "Laissez-moi réfléchir…" },
  "Wow!": { ar: "واو!", fr: "Waouh !" },
  "Welcome back!": { ar: "مرحبا بيك من جديد!", fr: "Bon retour !" },
  "Debt cleared. Clean notebook!": { ar: "الكريدي تخلّص. الكارني نقي!", fr: "Dette réglée. Carnet propre !" },
  "Good night…": { ar: "تصبح على خير…", fr: "Bonne nuit…" },
  // snow globe
  "Snow globe": { ar: "كورة الثلج", fr: "Boule à neige" },
  "Drag or shake me": { ar: "جرّني ولا حرّكني", fr: "Glissez ou secouez-moi" },
  // fx lab
  "Effects lab": { ar: "مختبر المؤثرات", fr: "Labo des effets" },
};
