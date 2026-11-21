/**
 * Deftar emails: one responsive HTML layout (tables + inline styles, so it holds up in Gmail web/iOS/Android)
 * in the app's design system: Majorelle header, paper background, Geist / IBM Plex Sans Arabic, 16px radii,
 * the Majorelle gradient button. Dark mode: `color-scheme` + prefers-color-scheme rules (Apple Mail, Gmail iOS
 * honour them); in clients that force-invert (Gmail Android) the colours are chosen to stay legible.
 * Pure (no imports): tests render every template in Node and in a browser.
 */

export type EmailLang = "ar" | "fr" | "en";
export type EmailKind =
  | "welcome" | "shop_opened" | "credit_added" | "purchase" | "payment_received" | "refund"
  | "line_signed" | "line_rejected" | "topup" | "item_published" | "security" | "fraud_blocked" | "payment_request" | "login_code" | "shop_joined" | "elder_purchase" | "elder_pending";
export type SecurityWhat = "signin" | "card_added" | "card_removed" | "email_added" | "phone_added" | "pass_shared" | "pass_revoked" | "pin_changed" | "account_deleted";

export type EmailData = {
  name?: string;
  shop?: string;
  amount?: number;
  balance?: number;
  wallet?: number;
  method?: string;
  item?: string;
  price?: number;
  description?: string;
  /** absolute https URL of an image (item photo) */
  image?: string;
  lines?: { name: string; qty: number; price: number }[];
  what?: SecurityWhat;
  /** free detail, e.g. the card "Visa ••4242", the lender, the city */
  detail?: string;
  /** transaction / reference id shown in the details */
  ref?: string;
  at?: number;
  /** sign-in / verification code (login_code email) */
  code?: string;
  /** app path for the button instead of the default one (e.g. /pay/<id>) */
  link?: string;
  /** welcome email: the details saved on the new account, shown back to confirm them */
  account?: { contact: string; contactKind: "phone" | "email"; role: "customer" | "shop"; lang: EmailLang; since: number };
};

export type RenderedEmail = { subject: string; preheader: string; html: string; text: string; character: "dafti" | "flous" | "aman" };

/* ------------------------------------------------------------------ */
/* Copy                                                                */
/* ------------------------------------------------------------------ */
type Copy = { chip: string; subject: string; title: string; intro: string; cta?: string; path?: string };
type L3 = Record<EmailLang, string>;
const t3 = (en: string, fr: string, ar: string): L3 => ({ en, fr, ar });

const COPY: Record<EmailKind, Record<EmailLang, Copy>> = {
  login_code: {
    en: { chip: "Sign-in code", subject: "{code} is your Deftar code", title: "Your sign-in code", intro: "Enter this code in Deftar to continue. It expires in 5 minutes. Never share it with anyone, not even the shop." },
    fr: { chip: "Code de connexion", subject: "{code} est votre code Deftar", title: "Votre code de connexion", intro: "Saisissez ce code dans Deftar pour continuer. Il expire dans 5 minutes. Ne le partagez avec personne, même pas le magasin." },
    ar: { chip: "كود الدخول", subject: "{code} هو الكود ديالك فدفتر", title: "الكود ديال الدخول", intro: "دخّل هاد الكود فدفتر باش تكمّل. كيسالي من بعد 5 دقايق. ما تعطيه لحتى واحد، حتى للحانوت." },
  },
  welcome: {
    en: { chip: "Welcome", subject: "Welcome to Deftar, {name}", title: "Marhba, {name}!", intro: "Your account is confirmed. Here are the details we saved for you. Every line a shop adds to your karné waits for your signature, and every payment is recorded on both sides.", cta: "Open my karné", path: "/c" },
    fr: { chip: "Bienvenue", subject: "Bienvenue sur Deftar, {name}", title: "Marhba, {name} !", intro: "Votre compte est confirmé. Voici les informations enregistrées. Chaque ligne ajoutée à votre carnet attend votre signature, et chaque paiement est enregistré des deux côtés.", cta: "Ouvrir mon carnet", path: "/c" },
    ar: { chip: "مرحبا", subject: "مرحبا بيك فدفتر، {name}", title: "مرحبا، {name}!", intro: "الحساب ديالك تأكّد. هادي المعلومات اللي سجّلنا. كل سطر كيزيدو الحانوت فالكارني ديالك كيتسنى التوقيع ديالك، وكل خلاص كيتسجّل عند جوج الجهات.", cta: "حلّ الكارني ديالي", path: "/c" },
  },
  shop_opened: {
    en: { chip: "Your shop", subject: "{shop} is open on Deftar", title: "{shop} is open", intro: "Your customers can now sign their lines, pay by QR and see what you publish. Add your first items so they see what you sell.", cta: "Open my shop", path: "/m" },
    fr: { chip: "Votre boutique", subject: "{shop} est ouverte sur Deftar", title: "{shop} est ouverte", intro: "Vos clients peuvent signer leurs lignes, payer par QR et voir ce que vous publiez. Ajoutez vos premiers articles.", cta: "Ouvrir ma boutique", path: "/m" },
    ar: { chip: "الحانوت ديالك", subject: "{shop} تحلّ فدفتر", title: "{shop} تحلّ", intro: "دابا الزبناء ديالك يقدرو يوقّعو السطور، يخلّصو بالQR ويشوفو داكشي اللي كتنشر. زيد السلعة الأولى ديالك.", cta: "حلّ الحانوت ديالي", path: "/m" },
  },
  credit_added: {
    en: { chip: "New line to sign", subject: "{shop} added {amount} to your karné", title: "A new line is waiting for you", intro: "{shop} added a line to your karné. Check the items, then sign it in the app. Nothing counts until you sign.", cta: "Review and sign", path: "/c" },
    fr: { chip: "Ligne à signer", subject: "{shop} a ajouté {amount} à votre carnet", title: "Une nouvelle ligne vous attend", intro: "{shop} a ajouté une ligne à votre carnet. Vérifiez les articles puis signez dans l'app. Rien ne compte avant votre signature.", cta: "Vérifier et signer", path: "/c" },
    ar: { chip: "سطر جديد للتوقيع", subject: "{shop} زاد {amount} فالكارني ديالك", title: "سطر جديد كيتسناك", intro: "{shop} زاد سطر فالكارني ديالك. شوف السلعة ووقّع فالتطبيق. حتى حاجة ما كتحسب قبل ما توقّع.", cta: "شوف ووقّع", path: "/c" },
  },
  purchase: {
    en: { chip: "Receipt", subject: "Your receipt from {shop}: {amount}", title: "Thanks for your purchase", intro: "Here is your receipt from {shop}. It is also saved in the app, signed by both sides.", cta: "See my receipts", path: "/c" },
    fr: { chip: "Reçu", subject: "Votre reçu de {shop} : {amount}", title: "Merci pour votre achat", intro: "Voici votre reçu de {shop}. Il est aussi enregistré dans l'app, signé des deux côtés.", cta: "Voir mes reçus", path: "/c" },
    ar: { chip: "الوصل", subject: "الوصل ديالك من {shop}: {amount}", title: "شكراً على الشرية", intro: "هادا الوصل ديالك من {shop}. محفوظ حتى فالتطبيق، موقّع من جوج الجهات.", cta: "شوف الوصولات ديالي", path: "/c" },
  },
  payment_received: {
    en: { chip: "Payment received", subject: "Payment received: {amount}", title: "We received your payment", intro: "{shop} received {amount}. Your karné is up to date.", cta: "See my karné", path: "/c" },
    fr: { chip: "Paiement reçu", subject: "Paiement reçu : {amount}", title: "Paiement bien reçu", intro: "{shop} a encaissé {amount}. Votre carnet est à jour.", cta: "Voir mon carnet", path: "/c" },
    ar: { chip: "وصل الخلاص", subject: "وصل الخلاص: {amount}", title: "توصّلنا بالخلاص ديالك", intro: "{shop} توصّل ب{amount}. الكارني ديالك محيّن.", cta: "شوف الكارني ديالي", path: "/c" },
  },
  refund: {
    en: { chip: "Refund", subject: "Refund of {amount} from {shop}", title: "You've been refunded", intro: "{shop} refunded {amount}. It's on your karné and in your receipts.", cta: "See my receipts", path: "/c" },
    fr: { chip: "Remboursement", subject: "Remboursement de {amount} par {shop}", title: "Vous avez été remboursé", intro: "{shop} vous a remboursé {amount}. C'est dans votre carnet et vos reçus.", cta: "Voir mes reçus", path: "/c" },
    ar: { chip: "رجوع الفلوس", subject: "{shop} رجّع ليك {amount}", title: "رجعو ليك الفلوس", intro: "{shop} رجّع ليك {amount}. كاين فالكارني وفالوصولات ديالك.", cta: "شوف الوصولات ديالي", path: "/c" },
  },
  line_signed: {
    en: { chip: "Signed", subject: "You signed a {amount} line at {shop}", title: "Line signed", intro: "You signed a {amount} line at {shop}. You and the shop now hold the same copy.", cta: "See my karné", path: "/c" },
    fr: { chip: "Signé", subject: "Vous avez signé une ligne de {amount} chez {shop}", title: "Ligne signée", intro: "Vous avez signé une ligne de {amount} chez {shop}. Vous et le magasin avez la même copie.", cta: "Voir mon carnet", path: "/c" },
    ar: { chip: "توقّع", subject: "وقّعتي سطر ديال {amount} عند {shop}", title: "السطر توقّع", intro: "وقّعتي سطر ديال {amount} عند {shop}. دابا عندك نفس النسخة اللي عند الحانوت.", cta: "شوف الكارني ديالي", path: "/c" },
  },
  elder_purchase: {
    en: { chip: "Confirmed at the counter", subject: "{name} bought {amount} at {shop}", title: "{name} confirmed a purchase", intro: "{name} gave the code at {shop}, so this purchase is now on the karné you manage. Check the items, download the receipt and settle it from your wallet or a saved card.", cta: "See the receipt", path: "/c" },
    fr: { chip: "Confirmé au comptoir", subject: "{name} a acheté {amount} chez {shop}", title: "{name} a confirmé un achat", intro: "{name} a donné le code chez {shop} : cet achat est maintenant sur le carnet que vous gérez. Vérifiez les articles, téléchargez le reçu et réglez-le depuis votre portefeuille ou une carte enregistrée.", cta: "Voir le reçu", path: "/c" },
    ar: { chip: "تأكد فالحانوت", subject: "{name} شرا ب{amount} عند {shop}", title: "{name} أكّد شرية", intro: "{name} عطى الكود عند {shop}، دابا هاد الشرية فالكارني اللي كتسيّر. شوف السلعة، حمّل الوصل وخلّصو من البزطام ولا من كارطة مسجلة.", cta: "شوف الوصل", path: "/c" },
  },
  elder_pending: {
    en: { chip: "Waiting for the PIN", subject: "{name} has a {amount} purchase waiting at {shop}", title: "A purchase is waiting for {name}'s PIN", intro: "{shop} sent {name} a WhatsApp photo of the items with a 4-digit PIN. It goes on the karné you manage only once {name} reads that PIN to the shop. If it isn't right, ask the shop to cancel it: without the PIN it never counts.", cta: "See the karné", path: "/c" },
    fr: { chip: "En attente du code", subject: "{name} a un achat de {amount} en attente chez {shop}", title: "Un achat attend le code de {name}", intro: "{shop} a envoyé à {name} une photo des articles sur WhatsApp avec un code à 4 chiffres. L'achat n'entre sur le carnet que vous gérez qu'une fois ce code donné au magasin. Si ce n'est pas juste, demandez au magasin de l'annuler : sans le code, il ne compte jamais.", cta: "Voir le carnet", path: "/c" },
    ar: { chip: "كنتسناو الكود", subject: "{name} عندو(ها) شرية ديال {amount} كتسنى عند {shop}", title: "شرية كتسنى الكود ديال {name}", intro: "{shop} صيفط ل{name} تصويرة ديال السلعة فواتساب مع كود ديال 4 أرقام. الشرية ما كتدخلش للكارني اللي كتسيّر حتى يعطي {name} الكود للحانوت. إلا ما كانتش صحيحة، قول للحانوت يلغيها: بلا الكود عمرها ما كتحسب.", cta: "شوف الكارني", path: "/c" },
  },
  line_rejected: {
    en: { chip: "Refused", subject: "You refused a {amount} line at {shop}", title: "Line refused", intro: "You refused a {amount} line at {shop}. It does not count on your karné. Talk to the shop if something was wrong.", cta: "See my karné", path: "/c" },
    fr: { chip: "Refusé", subject: "Vous avez refusé une ligne de {amount} chez {shop}", title: "Ligne refusée", intro: "Vous avez refusé une ligne de {amount} chez {shop}. Elle ne compte pas sur votre carnet.", cta: "Voir mon carnet", path: "/c" },
    ar: { chip: "رفضتي", subject: "رفضتي سطر ديال {amount} عند {shop}", title: "السطر ترفض", intro: "رفضتي سطر ديال {amount} عند {shop}. ما كيتحسبش فالكارني ديالك. هضر مع الحانوت إلا كان شي غلط.", cta: "شوف الكارني ديالي", path: "/c" },
  },
  topup: {
    en: { chip: "Wallet", subject: "Wallet topped up: {amount}", title: "Your wallet is topped up", intro: "You added {amount} to your Deftar wallet.", cta: "Open my wallet", path: "/c" },
    fr: { chip: "Portefeuille", subject: "Portefeuille rechargé : {amount}", title: "Portefeuille rechargé", intro: "Vous avez ajouté {amount} à votre portefeuille Deftar.", cta: "Ouvrir mon portefeuille", path: "/c" },
    ar: { chip: "البزطام", subject: "عمّرتي البزطام: {amount}", title: "البزطام ديالك تعمّر", intro: "زدتي {amount} فالبزطام ديال دفتر.", cta: "حلّ البزطام ديالي", path: "/c" },
  },
  shop_joined: {
    en: { chip: "New shop", subject: "{shop} added you as a customer", title: "You have a karné at {shop}", intro: "{shop} added you as a customer on Deftar. When they record a purchase or a credit, you'll see it in the app and confirm it before it counts.", cta: "Open my karné", path: "/c" },
    fr: { chip: "Nouvelle boutique", subject: "{shop} vous a ajouté comme client", title: "Vous avez un carnet chez {shop}", intro: "{shop} vous a ajouté comme client sur Deftar. Quand la boutique enregistre un achat ou un crédit, vous le voyez dans l'app et le confirmez avant qu'il compte.", cta: "Ouvrir mon carnet", path: "/c" },
    ar: { chip: "حانوت جديد", subject: "{shop} زادك كزبون", title: "عندك كارني عند {shop}", intro: "{shop} زادك كزبون فدفتر. ملي يسجل شي شرية ولا كريدي، غادي تشوفها فالتطبيق وتأكدها قبل ما تتحسب.", cta: "حلّ الكارني ديالي", path: "/c" },
  },
  item_published: {
    en: { chip: "New at your shop", subject: "New at {shop}: {item}", title: "New at {shop}", intro: "{shop} just published a new item.", cta: "See it in the app", path: "/c" },
    fr: { chip: "Nouveau", subject: "Nouveau chez {shop} : {item}", title: "Nouveau chez {shop}", intro: "{shop} vient de publier un nouvel article.", cta: "Voir dans l'app", path: "/c" },
    ar: { chip: "جديد", subject: "جديد عند {shop}: {item}", title: "جديد عند {shop}", intro: "{shop} نشر سلعة جديدة دابا.", cta: "شوفها فالتطبيق", path: "/c" },
  },
  security: {
    en: { chip: "Security", subject: "Security alert: {what}", title: "{what}", intro: "This happened on your Deftar account. If it was you, there's nothing to do. If not, change your PIN and contact the shop.", cta: "Check my account", path: "/c" },
    fr: { chip: "Sécurité", subject: "Alerte sécurité : {what}", title: "{what}", intro: "Ceci s'est produit sur votre compte Deftar. Si c'était vous, rien à faire. Sinon, changez votre PIN et contactez le magasin.", cta: "Vérifier mon compte", path: "/c" },
    ar: { chip: "الأمان", subject: "تنبيه الأمان: {what}", title: "{what}", intro: "هادشي وقع فالحساب ديالك فدفتر. إلا كان هادشي منك، ما خاصك تدير والو. إلا لا، بدّل الكود السري وتاصل بالحانوت.", cta: "شوف الحساب ديالي", path: "/c" },
  },
  payment_request: {
    en: { chip: "Payment request", subject: "{shop} asks you to pay {amount}", title: "Payment request from {shop}", intro: "{shop} sent you a basket to pay. You can pay it from your phone, wherever you are, before it expires.", cta: "Review and pay", path: "/c" },
    fr: { chip: "Demande de paiement", subject: "{shop} vous demande de payer {amount}", title: "Demande de paiement de {shop}", intro: "{shop} vous a envoyé un panier à régler. Vous pouvez le payer depuis votre téléphone, où que vous soyez, avant son expiration.", cta: "Vérifier et payer", path: "/c" },
    ar: { chip: "طلب خلاص", subject: "{shop} كيطلب منك تخلّص {amount}", title: "طلب خلاص من {shop}", intro: "{shop} صيفط ليك قفة باش تخلّصها. تقدر تخلّص من التيليفون ديالك، فين ما كنتي، قبل ما يسالي الوقت.", cta: "شوف وخلّص", path: "/c" },
  },
  fraud_blocked: {
    en: { chip: "Blocked", subject: "We blocked a {amount} transfer", title: "We stopped a suspicious transfer", intro: "Someone tried to move {amount} from your wallet. Our fraud model blocked it and no money moved. Wallet transfers stay locked until the team checks it.", cta: "See what happened", path: "/c" },
    fr: { chip: "Bloqué", subject: "Nous avons bloqué un transfert de {amount}", title: "Transfert suspect bloqué", intro: "Quelqu'un a tenté de retirer {amount} de votre portefeuille. Notre modèle l'a bloqué, rien n'a bougé.", cta: "Voir les détails", path: "/c" },
    ar: { chip: "تبلوكا", subject: "بلوكينا تحويل ديال {amount}", title: "وقّفنا تحويل مشكوك فيه", intro: "شي واحد بغا يحوّل {amount} من البزطام ديالك. النظام ديالنا بلوكاه وحتى درهم ما تحرّك.", cta: "شوف شنو وقع", path: "/c" },
  },
};

const WHAT: Record<SecurityWhat, L3> = {
  signin: t3("New sign-in to your account", "Nouvelle connexion à votre compte", "دخول جديد للحساب ديالك"),
  card_added: t3("A bank card was added", "Une carte bancaire a été ajoutée", "تزادت بطاقة بنكية"),
  card_removed: t3("A bank card was removed", "Une carte bancaire a été retirée", "تحيّدات بطاقة بنكية"),
  email_added: t3("An email address was added", "Une adresse e-mail a été ajoutée", "تزاد إيميل"),
  phone_added: t3("A phone number was added", "Un numéro de téléphone a été ajouté", "تزادت نمرة تيليفون"),
  pass_shared: t3("Your Pass was shared", "Votre Pass a été partagé", "البطاقة ديالك تبارطاجات"),
  pass_revoked: t3("Pass access was revoked", "L'accès à votre Pass a été retiré", "تحيّد الوصول للبطاقة ديالك"),
  pin_changed: t3("Your PIN was changed", "Votre PIN a été modifié", "الكود السري تبدّل"),
  account_deleted: t3("Your Deftar account was deleted", "Votre compte Deftar a été supprimé", "الحساب ديالك فديفتار تمسح"),
};

const LBL = {
  amount: t3("Amount", "Montant", "المبلغ"),
  balance: t3("Balance", "Solde", "الباقي"),
  wallet: t3("Wallet", "Portefeuille", "البزطام"),
  method: t3("Payment method", "Moyen de paiement", "طريقة الخلاص"),
  shop: t3("Shop", "Magasin", "الحانوت"),
  date: t3("Date", "Date", "التاريخ"),
  ref: t3("Transaction ID", "N° de transaction", "رقم العملية"),
  name: t3("Name", "Nom", "السمية"),
  phone: t3("Phone (verified)", "Téléphone (vérifié)", "التيليفون (متأكّد)"),
  email: t3("Email (verified)", "E-mail (vérifié)", "الإيميل (متأكّد)"),
  role: t3("Account", "Compte", "الحساب"),
  customer: t3("Customer", "Client", "زبون"),
  owner: t3("Shop owner", "Propriétaire de boutique", "مول الحانوت"),
  language: t3("Language", "Langue", "اللغة"),
  since: t3("Member since", "Membre depuis", "عضو من"),
  expires: t3("Pay before", "À payer avant", "خلّص قبل"),
  detail: t3("Details", "Détails", "التفاصيل"),
  price: t3("Price", "Prix", "الثمن"),
  items: t3("Items", "Articles", "السلعة"),
  total: t3("Total", "Total", "المجموع"),
  footer: t3(
    "You get this email because you have a Deftar account. Account emails can't be switched off; WhatsApp and SMS messages are managed in the app (Pass → Messages from the shop).",
    "Vous recevez cet e-mail car vous avez un compte Deftar. Les e-mails de compte ne peuvent pas être désactivés ; WhatsApp et SMS se gèrent dans l'app (Pass → Messages du magasin).",
    "كتوصلك هاد الرسالة حيت عندك حساب فدفتر. رسائل الحساب ما كتطفاش؛ الواتساب والSMS كتحكم فيهم من التطبيق (البطاقة ← رسائل من الحانوت).",
  ),
  tagline: t3("The hanout notebook, signed by both sides.", "Le carnet du hanout, signé des deux côtés.", "كارني الحانوت، موقّع من جوج الجهات."),
  button_hint: t3("Button not working? Open:", "Le bouton ne marche pas ? Ouvrez :", "البوطونة ما خدّاماش؟ حلّ:"),
};
const METHOD: Record<string, L3> = {
  qr: t3("Bank card (QR)", "Carte bancaire (QR)", "بطاقة بنكية (QR)"),
  tap: t3("Tap to pay", "Sans contact", "بلا تماس"),
  cash: t3("Cash", "Espèces", "كاش"),
  wallet: t3("Deftar wallet", "Portefeuille Deftar", "بزطام دفتر"),
  fingerprint: t3("Fingerprint", "Empreinte", "البصمة"),
  pin: t3("PIN", "PIN", "الكود السري"),
  sms: t3("SMS", "SMS", "SMS"),
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

/** "1,240.50 DH" / "1 240,50 DH" / "1,240.50 درهم": Latin digits everywhere (readable in every client). */
export function moneyText(n: number, lang: EmailLang) {
  const fixed = Math.abs(n) % 1 ? n.toFixed(2) : String(Math.round(n));
  const [int, dec] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, lang === "fr" ? " " : ",");
  const num = dec ? `${grouped}${lang === "fr" ? "," : "."}${dec}` : grouped;
  return lang === "ar" ? `${num} درهم` : `${num} DH`;
}

function dateText(at: number, lang: EmailLang) {
  const loc = lang === "ar" ? "ar-MA-u-nu-latn" : lang === "fr" ? "fr-MA" : "en-GB";
  try { return new Intl.DateTimeFormat(loc, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Casablanca" }).format(at); } catch { return new Date(at).toISOString().slice(0, 16).replace("T", " "); }
}

/* Design tokens (from src/app/globals.css) */
const C = {
  paper: "#f4f1ea", card: "#ffffff", ink: "#1b1d3a", soft: "#5d5f80", line: "#ebe6da",
  majorelle: "#5b4bff", majorelleDeep: "#3a2fc2", majorelleSoft: "#ecebff", saffron: "#ffb020", saffronDeep: "#8a5a00",
  mint: "#0f9f78", stamp: "#d93b2b",
};
const FONT_LATIN = "Geist, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_AR = "'IBM Plex Sans Arabic', 'Noto Kufi Arabic', Tahoma, 'Segoe UI', Arial, sans-serif";
const SERIF = "'Instrument Serif', Georgia, 'Times New Roman', serif";

/* ------------------------------------------------------------------ */
/* Characters: who "speaks" in each email                              */
/* ------------------------------------------------------------------ */
export type Character = "dafti" | "flous" | "aman";
const CHARACTER: Record<EmailKind, Character> = {
  welcome: "dafti", shop_opened: "dafti", shop_joined: "dafti", credit_added: "dafti", line_signed: "dafti", line_rejected: "dafti", item_published: "dafti",
  purchase: "flous", elder_purchase: "flous", elder_pending: "aman", payment_received: "flous", refund: "flous", topup: "flous", payment_request: "flous",
  security: "aman", fraud_blocked: "aman", login_code: "aman",
};
const CHAR_NAME: Record<Character, string> = { dafti: "Dafti", flous: "Flous", aman: "Aman" };
/** What the character says in each email: short, warm, about this moment. */
const SAYS: Record<EmailKind, L3> = {
  login_code: t3("Here's your code. Only you should ever see it.", "Voici ton code. Toi seul dois le voir.", "هاد الكود ديالك. غير نتوما اللي خاصكم تشوفوه."),
  welcome: t3("Marhba! I'm Dafti, your karné. Nothing counts until you sign it.", "Marhba ! Moi c'est Dafti, ton carnet. Rien ne compte sans ta signature.", "مرحبا! أنا دفتي، الكارني ديالك. حتى حاجة ما كتحسب بلا التوقيع ديالك."),
  shop_opened: t3("Your shop is open! I'll keep every line straight for you.", "Ta boutique est ouverte ! Je tiens chaque ligne pour toi.", "الحانوت ديالك تحلّ! غادي نحضي ليك كل سطر."),
  credit_added: t3("A new line for you. Check the items before you sign.", "Une nouvelle ligne pour toi. Vérifie les articles avant de signer.", "سطر جديد ليك. شوف السلعة قبل ما توقّع."),
  line_signed: t3("Signed! You and the shop now hold the same copy.", "Signé ! Toi et le magasin avez la même copie.", "توقّع! دابا عندك نفس النسخة اللي عند الحانوت."),
  line_rejected: t3("Refused: it doesn't count on your karné.", "Refusé : ça ne compte pas sur ton carnet.", "ترفض: ما كيتحسبش فالكارني ديالك."),
  shop_joined: t3("A new karné, just for you. Every line waits for your signature.", "Un nouveau carnet, rien que pour toi. Chaque ligne attend ta signature.", "كارني جديد ليك. كل سطر كيتسنى التوقيع ديالك."),
  item_published: t3("Something new on the shelf. Have a look!", "Du nouveau en rayon. Jette un œil !", "حاجة جديدة فالرف. شوف!"),
  elder_purchase: t3("Your elder said yes with the code. Here is the receipt.", "Votre proche a dit oui avec le code. Voici le reçu.", "الوالد(ة) قال(ت) إيه بالكود. ها هو الوصل."),
  elder_pending: t3("Nothing counts until your elder gives the PIN.", "Rien ne compte tant que votre proche n'a pas donné le code.", "والو ما كيتحسب حتى يعطي الوالد(ة) الكود."),
  purchase: t3("Your receipt, counted on both sides.", "Ton reçu, compté des deux côtés.", "الوصل ديالك، محسوب عند جوج الجهات."),
  payment_received: t3("Payment received, your karné is up to date.", "Paiement reçu, ton carnet est à jour.", "توصّلنا بالخلاص، الكارني ديالك محيّن."),
  refund: t3("Your money is back, nothing lost.", "Ton argent est revenu, rien de perdu.", "الفلوس ديالك رجعات، والو ما ضاع."),
  topup: t3("Your wallet is full and ready to pay.", "Ton portefeuille est rechargé et prêt.", "البزطام ديالك عامر وواجد."),
  payment_request: t3("Your basket is ready. Pay it from wherever you are.", "Ton panier est prêt. Paie-le où que tu sois.", "القفة ديالك واجدة. خلّصها من فين ما كنتي."),
  security: t3("Just checking it was you. I keep an eye on your account.", "Je vérifie que c'était bien toi. Je veille sur ton compte.", "غير كنتأكّد بلي نتوما. كنحرس الحساب ديالك."),
  fraud_blocked: t3("I stopped it. Not a single dirham moved.", "Je l'ai bloqué. Pas un dirham n'a bougé.", "وقّفتو. حتى درهم ما تحرّك."),
};
const CREW = t3("Your karné crew", "Ton équipe du carnet", "الفريق ديال الكارني ديالك");

/** Where each picture comes from: inline attachments ("cid:…") when sent, plain URLs in previews. */
export type EmailAssets = { logo?: string; mascot?: string; mini?: Partial<Record<Character, string>> };

/* ------------------------------------------------------------------ */
/* Render                                                              */
/* ------------------------------------------------------------------ */
export function renderEmail(kind: EmailKind, lang: EmailLang, d: EmailData, baseUrl: string, assets: EmailAssets = {}): RenderedEmail {
  const rtl = lang === "ar";
  const font = rtl ? FONT_AR : FONT_LATIN;
  const align = rtl ? "right" : "left";
  const opp = rtl ? "left" : "right";
  const copy = COPY[kind][lang];
  const character = CHARACTER[kind];
  const vars: Record<string, string> = {
    name: d.name ?? "", shop: d.shop || (lang === "ar" ? "الحانوت" : lang === "fr" ? "le magasin" : "the shop"),
    amount: d.amount !== undefined ? moneyText(d.amount, lang) : "", item: d.item ?? "",
    what: d.what ? WHAT[d.what][lang] : "", code: d.code ?? "",
  };
  const subject = fill(copy.subject, vars);
  const title = fill(copy.title, vars);
  const intro = fill(copy.intro, vars);
  const base = baseUrl.replace(/\/$/, "");
  const ctaUrl = d.link ? `${base}${d.link}` : copy.path ? `${base}${copy.path}` : "";
  const src = {
    logo: assets.logo ?? `${base}/email/mark.png`,
    mascot: assets.mascot ?? `${base}/email/${character}.gif`,
    mini: (c: Character) => assets.mini?.[c] ?? `${base}/email/${c}-mini.png`,
  };
  const danger = kind === "security" || kind === "fraud_blocked";

  // detail rows
  const rows: [string, string][] = [];
  if (d.account) {
    const LANG_NAME: Record<EmailLang, string> = { ar: "الدارجة", fr: "Français", en: "English" };
    rows.push([LBL.name[lang], d.name ?? ""]);
    rows.push([d.account.contactKind === "phone" ? LBL.phone[lang] : LBL.email[lang], `${d.account.contact} ✓`]);
    rows.push([LBL.role[lang], d.account.role === "shop" ? LBL.owner[lang] : LBL.customer[lang]]);
    rows.push([LBL.language[lang], LANG_NAME[d.account.lang]]);
    rows.push([LBL.since[lang], dateText(d.account.since, lang)]);
  }
  const showAmount = d.amount !== undefined && ["credit_added", "elder_purchase", "elder_pending", "purchase", "payment_received", "refund", "topup", "fraud_blocked", "payment_request"].includes(kind);
  // the receipt already names the shop; repeat it in the details only when there is no receipt
  if (d.shop && kind !== "shop_opened" && !showAmount) rows.push([LBL.shop[lang], d.shop]);
  if (d.method) rows.push([LBL.method[lang], METHOD[d.method]?.[lang] ?? d.method]);
  if (d.balance !== undefined) rows.push([LBL.balance[lang], moneyText(d.balance, lang)]);
  if (d.wallet !== undefined) rows.push([LBL.wallet[lang], moneyText(d.wallet, lang)]);
  if (d.detail) rows.push([LBL.detail[lang], d.detail]);
  // the receipt head carries the date; a payment request keeps its deadline as its own row
  if (d.at && (!showAmount || kind === "payment_request")) rows.push([kind === "payment_request" ? LBL.expires[lang] : LBL.date[lang], dateText(d.at, lang)]);
  if (d.ref) rows.push([LBL.ref[lang], d.ref]);

  const cell = `font-family:${font};`;
  const rowHtml = rows.map(([k, v], i) => `<tr>
<td class="soft line" style="${cell}padding:11px 0;${i ? `border-top:1px solid ${C.line};` : ""}font-size:14px;line-height:20px;color:${C.soft};text-align:${align};">${esc(k)}</td>
<td class="ink line" style="${cell}padding:11px 0;${i ? `border-top:1px solid ${C.line};` : ""}font-size:14px;line-height:20px;color:${C.ink};font-weight:600;text-align:${opp};" dir="auto">${esc(v)}</td></tr>`).join("");

  // one paper receipt: who and when, what was taken, then the amount that matters
  const amountColor = danger ? C.stamp : kind === "credit_added" || kind === "payment_request" ? C.ink : C.mint;
  const amountLabel = d.lines?.length ? LBL.total[lang] : LBL.amount[lang];
  const receipt = showAmount ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="line" style="margin:0 0 20px;border-top:2px dashed #d9d2c2;border-bottom:2px dashed #d9d2c2;">
<tr><td style="padding:14px 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td class="ink" style="${cell}font-size:14px;line-height:20px;font-weight:700;color:${C.ink};text-align:${align};" dir="auto">${esc(d.shop ?? "Deftar")}</td>
<td class="soft" style="${cell}font-size:12px;line-height:20px;color:${C.soft};text-align:${opp};white-space:nowrap;">${d.at && kind !== "payment_request" ? esc(dateText(d.at, lang)) : ""}</td>
</tr></table></td></tr>
${d.lines?.length ? `<tr><td style="padding:8px 0 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${d.lines.map((l) => `<tr><td class="ink" style="${cell}padding:6px 0;font-size:15px;line-height:21px;color:${C.ink};text-align:${align};" dir="auto">${esc(l.name)} <span class="soft" style="color:${C.soft};">×${l.qty}</span></td>
<td class="ink" style="${cell}padding:6px 0;font-size:15px;line-height:21px;color:${C.ink};text-align:${opp};white-space:nowrap;" dir="ltr">${esc(moneyText(l.qty * l.price, lang))}</td></tr>`).join("")}
</table></td></tr>` : ""}
<tr><td style="padding:10px 0 14px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px dashed #d9d2c2;" class="line"><tr>
<td class="soft" style="${cell}padding:12px 0 0;font-size:13px;line-height:18px;font-weight:600;color:${C.soft};text-align:${align};vertical-align:bottom;">${esc(amountLabel)}</td>
<td class="amount${amountColor === C.ink ? " ink" : ""}" style="${cell}padding:10px 0 0;font-size:34px;line-height:38px;font-weight:700;letter-spacing:-0.02em;color:${amountColor};text-align:${opp};white-space:nowrap;" dir="ltr">${esc(moneyText(d.lines?.length ? d.lines.reduce((t, l) => t + l.qty * l.price, 0) : d.amount!, lang))}</td>
</tr></table></td></tr></table>` : "";

  const item = kind === "item_published" ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="line" style="margin:0 0 18px;border:1px solid ${C.line};border-radius:20px;overflow:hidden;">
${d.image ? `<tr><td style="padding:0;"><img src="${esc(d.image)}" width="488" alt="${esc(d.item ?? "")}" style="display:block;width:100%;max-width:488px;height:auto;border:0;"></td></tr>` : ""}
<tr><td style="${cell}padding:16px 18px;text-align:${align};"><p class="ink" style="margin:0;font-size:18px;line-height:24px;font-weight:700;color:${C.ink};" dir="auto">${esc(d.item ?? "")}</p>
${d.price !== undefined ? `<p style="margin:6px 0 0;"><span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#fff1d6;color:${C.saffronDeep};font-size:15px;font-weight:700;">${esc(moneyText(d.price, lang))}</span></p>` : ""}
${d.description ? `<p class="soft" style="margin:8px 0 0;font-size:14px;line-height:21px;color:${C.soft};" dir="auto">${esc(d.description)}</p>` : ""}</td></tr></table>` : "";

  const arrow = rtl ? "←" : "→";
  const button = ctaUrl && copy.cta ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 4px;"><tr><td align="center">
<table role="presentation" cellpadding="0" cellspacing="0" class="btn"><tr>
<td align="center" bgcolor="${C.majorelle}" class="cta" style="border-radius:999px;background:${C.majorelle};background-image:linear-gradient(135deg,#8a7bff 0%,#4433f0 100%);box-shadow:0 8px 18px -8px rgba(0,0,0,.28);">
<a href="${esc(ctaUrl)}" target="_blank" class="cta-a" style="display:block;padding:17px 36px;font-family:${font};font-size:17px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:999px;">${esc(copy.cta)} &nbsp;${arrow}</a></td></tr></table>
</td></tr></table>
<p class="soft" style="${cell}margin:14px 0 0;font-size:12px;line-height:18px;color:${C.soft};text-align:center;">${esc(LBL.button_hint[lang])}<br><a href="${esc(ctaUrl)}" class="quiet soft" style="color:${C.soft};text-decoration:underline;text-underline-offset:2px;word-break:break-all;">${esc(ctaUrl.replace(/^https?:\/\//, ""))}</a></p>` : "";

  const stageBg = "#f1efff";
  const bubbleInk = danger ? C.stamp : C.majorelleDeep;
  const preheader = intro.length > 110 ? intro.slice(0, 107) + "…" : intro;
  const chipColors = danger ? "background:rgba(255,155,147,.22);color:#ffe3e0;" : "background:rgba(255,255,255,.18);color:#ffffff;";

  const html = `<!doctype html>
<html lang="${lang}" dir="${rtl ? "rtl" : "ltr"}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;600;700&family=IBM+Plex+Sans+Arabic:wght@400;600;700&family=Instrument+Serif&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;supported-color-schemes:light dark}
body{margin:0;padding:0;width:100%;-webkit-text-size-adjust:100%;}
a{color:${C.majorelle};text-underline-offset:3px}
.cta:hover{background-image:linear-gradient(135deg,#9d90ff 0%,#5b4bff 100%)!important;box-shadow:0 10px 22px -8px rgba(0,0,0,.34)!important}
.cta-a:active{transform:translateY(1px)}
.cta-a:focus-visible{outline:3px solid #5cf0c8;outline-offset:3px;border-radius:999px}
.quiet:hover{color:${C.majorelle}!important}
/* clients that run CSS animation (Apple Mail, iOS Mail): a gentle glow on the button and a floating bubble */
@keyframes glow{0%,100%{filter:brightness(1)}50%{filter:brightness(1.08)}}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@media (prefers-reduced-motion:no-preference){.cta{animation:glow 2.6s ease-in-out infinite}.bubble{animation:float 3.2s ease-in-out infinite}}
@media (max-width:620px){
  .px{padding-left:20px!important;padding-right:20px!important}
  .h1{font-size:25px!important;line-height:31px!important}
  .amount{font-size:34px!important;line-height:40px!important}
  .wrap{padding:10px 6px!important}
  .btn{width:100%!important}
  .stage-c{display:block!important;width:100%!important;text-align:center!important}
  .bubble{margin:4px auto 0!important}
}
@media (prefers-color-scheme:dark){
  .bg{background:#070820!important}
  .card{background:#12143a!important}
  .ink{color:#f6f4ff!important}
  .soft{color:#a7a9d6!important}
  .line{border-color:#2a2d63!important}
  .paper{background:#0d0f2e!important;border-color:#2a2d63!important}
  .foot{background:#0d0f2e!important}
}
[data-ogsc] .ink{color:#f6f4ff!important}
[data-ogsc] .soft{color:#a7a9d6!important}
[data-ogsb] .card{background:#12143a!important}
[data-ogsb] .bg{background:#070820!important}
</style>
</head>
<body class="bg" style="margin:0;padding:0;background:${C.paper};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg" style="background:${C.paper};">
<tr><td align="center" class="wrap" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="card" style="max-width:560px;background:${C.card};border-radius:28px;overflow:hidden;box-shadow:0 18px 40px -24px rgba(0,0,0,.28);">

<!-- header -->
<tr><td bgcolor="${C.majorelleDeep}" class="px" style="background:${C.majorelleDeep};background-image:linear-gradient(135deg,#6a5bff 0%,#3a2fc2 100%);padding:18px 26px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="ltr"><tr>
<td style="padding:0;vertical-align:middle;width:44px;"><img src="${esc(src.logo)}" width="40" height="40" alt="" style="display:block;border:0;border-radius:11px;"></td>
<td style="padding:0 0 0 10px;vertical-align:middle;font-family:${SERIF};font-size:28px;line-height:30px;color:#ffffff;">deftar <span style="font-family:${FONT_AR};font-size:13px;color:#d9d4ff;">دفتر</span></td>
<td align="right" style="padding:0;vertical-align:middle;"><span style="display:inline-block;padding:6px 12px;border-radius:999px;${chipColors}font-family:${font};font-size:12px;line-height:14px;font-weight:700;letter-spacing:.02em;" dir="auto">${esc(copy.chip)}</span></td>
</tr></table></td></tr>

<!-- the character speaks -->
<tr><td bgcolor="${stageBg}" style="background:${stageBg};padding:14px 20px 10px;" align="center">
<table role="presentation" cellpadding="0" cellspacing="0" dir="${rtl ? "rtl" : "ltr"}"><tr>
<td class="stage-c" style="vertical-align:bottom;padding:0;"><img src="${esc(src.mascot)}" width="140" height="121" alt="${CHAR_NAME[character]}" style="display:block;border:0;margin:0 auto;"></td>
<td class="stage-c" style="vertical-align:middle;padding:0 0 10px;">
<div class="bubble" style="max-width:300px;margin:0 0 0 ${rtl ? "0" : "4px"};background:#ffffff;border:1px solid #e3defc;border-radius:20px;border-${rtl ? "bottom-right" : "bottom-left"}-radius:6px;padding:12px 16px;text-align:${align};box-shadow:0 8px 18px -12px rgba(0,0,0,.25);">
<p style="${cell}margin:0 0 3px;font-size:12px;line-height:16px;font-weight:700;color:${bubbleInk};">${CHAR_NAME[character]}</p>
<p style="${cell}margin:0;font-size:15px;line-height:22px;color:#1b1d3a;">${esc(SAYS[kind][lang])}</p>
</div></td>
</tr></table></td></tr>

<!-- message -->
<tr><td class="px" style="padding:26px 34px 26px;text-align:${align};font-family:${font};">
<h1 class="h1 ink" style="margin:0 0 8px;font-family:${font};font-size:28px;line-height:34px;font-weight:700;letter-spacing:-0.02em;color:${C.ink};text-align:${align};" dir="auto">${esc(title)}</h1>
<p class="soft" style="margin:0 0 18px;font-family:${font};font-size:16px;line-height:25px;color:${C.soft};text-align:${align};">${esc(intro)}</p>
${d.code ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 22px;"><tr><td align="center" bgcolor="#14164a" style="background:#14164a;background-image:linear-gradient(135deg,#1d1a6b 0%,#0d0f35 100%);border-radius:22px;padding:22px 12px;">
<p style="${cell}margin:0 0 8px;font-size:12px;line-height:16px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#5cf0c8;">${esc(copy.chip)}</p>
<p dir="ltr" style="margin:0;font-family:Geist,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:40px;line-height:46px;font-weight:700;letter-spacing:.32em;color:#ffffff;padding-left:.32em;">${esc(d.code)}</p>
<p style="${cell}margin:10px 0 0;font-size:13px;line-height:18px;color:#b9b6ff;">${esc(t3("Valid for 5 minutes", "Valable 5 minutes", "صالح 5 دقايق")[lang])}</p>
</td></tr></table>` : ""}${receipt}${item}
${rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0;">${rowHtml}</table>` : ""}
${button}
</td></tr>

<!-- the crew -->
<tr><td class="px foot" style="padding:18px 34px 22px;background:#faf8f3;border-top:1px solid ${C.line};font-family:${font};text-align:center;">
<table role="presentation" cellpadding="0" cellspacing="0" align="center" dir="ltr"><tr>
${(["flous", "dafti", "aman"] as Character[]).map((c) => `<td style="padding:0 4px;vertical-align:bottom;"><img src="${esc(src.mini(c))}" width="${c === "dafti" ? 48 : 40}" height="${c === "dafti" ? 48 : 40}" alt="${CHAR_NAME[c]}" style="display:block;border:0;"></td>`).join("")}
</tr></table>
<p class="ink" style="margin:8px 0 2px;font-size:13px;line-height:18px;font-weight:700;color:${C.ink};">${esc(CREW[lang])} · Dafti, Flous &amp; Aman</p>
<p class="soft" style="margin:0 0 8px;font-size:12px;line-height:18px;color:${C.soft};">${esc(LBL.tagline[lang])}</p>
<p class="soft" style="margin:0;font-size:12px;line-height:18px;color:${C.soft};">${esc(LBL.footer[lang])}</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    title, "", intro, "",
    ...(d.amount !== undefined && showAmount ? [moneyText(d.amount, lang), ""] : []),
    ...(d.lines ?? []).map((l) => `- ${l.name} ×${l.qty}: ${moneyText(l.qty * l.price, lang)}`),
    ...rows.map(([k, v]) => `${k}: ${v}`),
    ...(ctaUrl && copy.cta ? ["", `${copy.cta}: ${ctaUrl}`] : []),
    "", `${CHAR_NAME[character]}: ${SAYS[kind][lang]}`,
    "", `Deftar · ${LBL.tagline[lang]}`, LBL.footer[lang],
  ].join("\n");

  return { subject, preheader, html, text, character };
}

export const EMAIL_KINDS = Object.keys(COPY) as EmailKind[];
