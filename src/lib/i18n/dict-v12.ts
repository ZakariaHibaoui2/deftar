import type { Dict } from "./index";

/** Aman, the trust agent: per-customer grade, reasons, limit suggestions and the warning before more credit. */
export const DICT_V12: Dict = {
  "Aman": { ar: "أمان", fr: "Aman" },
  "Aman · trust check": { ar: "أمان · فحص الثقة", fr: "Aman · contrôle de confiance" },
  "Trusted payer": { ar: "كيخلّص مزيان", fr: "Bon payeur" },
  "Keep an eye": { ar: "رد البال", fr: "À surveiller" },
  "Risky: be careful": { ar: "فيه الخطر: رد البال", fr: "Risqué : prudence" },
  "{n} of 5 stars": { ar: "{n} من 5 نجوم", fr: "{n} étoiles sur 5" },
  "Paid {n} tabs on time": { ar: "خلّص {n} ديال الكريديات فالوقت", fr: "A payé {n} ardoises à temps" },
  "Pays back in {n} days on average": { ar: "كيخلّص في {n} يوم فالمتوسط", fr: "Rembourse en {n} jours en moyenne" },
  "Paid late {n} times": { ar: "خلّص معطّل {n} مرات", fr: "A payé en retard {n} fois" },
  "Owes {amount} for {n} days": { ar: "عليه {amount} هادي {n} يوم", fr: "Doit {amount} depuis {n} jours" },
  "{n} entries disputed": { ar: "{n} ديال السطور فيهم مشكل", fr: "{n} lignes contestées" },
  "Uses almost all of the limit": { ar: "قرّب يكمّل الحد ديالو", fr: "Utilise presque toute sa limite" },
  "Customer for {n} months": { ar: "زبون هادي {n} شهور", fr: "Client depuis {n} mois" },
  "{n} entries paid back within minutes were ignored": { ar: "{n} ديال السطور تخلّصو فدقايق وما تحسبوش", fr: "{n} lignes remboursées en quelques minutes ont été ignorées" },
  "New customer: not enough confirmed history yet": { ar: "زبون جديد: مازال ما عندوش تاريخ مأكد كافي", fr: "Nouveau client : pas encore assez d'historique confirmé" },
  "Owes {amount} and pays late. Ask for cash today, or keep this credit small.": { ar: "عليه {amount} وكيخلّص معطّل. طلب الكاش اليوم، ولا خلّي الكريدي صغير.", fr: "Doit {amount} et paie en retard. Demandez du cash aujourd'hui, ou gardez ce crédit petit." },
  "Still owes {amount} from {n} days ago.": { ar: "مازال عليه {amount} من هادي {n} يوم.", fr: "Doit encore {amount} depuis {n} jours." },
  "Raise {v0}'s limit from {v1} to {v2}?": { ar: "نطلّعو الحد ديال {v0} من {v1} حتى {v2}؟", fr: "Augmenter la limite de {v0} de {v1} à {v2} ?" },
  "Lower {v0}'s limit from {v1} to {v2}?": { ar: "نقصو الحد ديال {v0} من {v1} حتى {v2}؟", fr: "Baisser la limite de {v0} de {v1} à {v2} ?" },
  "{v0}'s limit is now {v1}": { ar: "الحد ديال {v0} ولّى {v1}", fr: "La limite de {v0} est maintenant de {v1}" },
  "Couldn't change the limit": { ar: "ما قدرناش نبدلو الحد", fr: "Impossible de changer la limite" },
  "Approve": { ar: "وافق", fr: "Approuver" },
  "Only purchases the customer confirmed and payments not disputed count. You decide.": { ar: "كيتحسب غير الشرية اللي أكدها الزبون والخلاص اللي ما فيهش مشكل. القرار ديالك.", fr: "Seuls les achats confirmés par le client et les paiements non contestés comptent. C'est vous qui décidez." },
};
