/**
 * Dafter emails: one responsive HTML layout (tables + inline styles, so it holds up in Gmail web/iOS/Android)
 * in the app's design system: Majorelle header, paper background, Geist / IBM Plex Sans Arabic, 16px radii,
 * the Majorelle gradient button. Dark mode: `color-scheme` + prefers-color-scheme rules (Apple Mail, Gmail iOS
 * honour them); in clients that force-invert (Gmail Android) the colours are chosen to stay legible.
 * Pure (no imports): tests render every template in Node and in a browser.
 */

export type EmailLang = "ar" | "fr" | "en";
export type EmailKind =
  | "welcome" | "shop_opened" | "credit_added" | "purchase" | "payment_received" | "refund"
  | "line_signed" | "line_rejected" | "topup" | "item_published" | "security" | "fraud_blocked" | "payment_request";
export type SecurityWhat = "signin" | "card_added" | "card_removed" | "email_added" | "phone_added" | "pass_shared" | "pass_revoked" | "pin_changed";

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
  /** app path for the button instead of the default one (e.g. /pay/<id>) */
  link?: string;
  /** welcome email: the details saved on the new account, shown back to confirm them */
  account?: { contact: string; contactKind: "phone" | "email"; role: "customer" | "shop"; lang: EmailLang; since: number };
};

export type RenderedEmail = { subject: string; preheader: string; html: string; text: string };

/* ------------------------------------------------------------------ */
/* Copy                                                                */
/* ------------------------------------------------------------------ */
type Copy = { chip: string; subject: string; title: string; intro: string; cta?: string; path?: string };
type L3 = Record<EmailLang, string>;
const t3 = (en: string, fr: string, ar: string): L3 => ({ en, fr, ar });

const COPY: Record<EmailKind, Record<EmailLang, Copy>> = {
  welcome: {
    en: { chip: "Welcome", subject: "Welcome to Dafter, {name}", title: "Marhba, {name}!", intro: "Your account is confirmed. Here are the details we saved for you. Every line a shop adds to your karné waits for your signature, and every payment is recorded on both sides.", cta: "Open my karné", path: "/c" },
    fr: { chip: "Bienvenue", subject: "Bienvenue sur Dafter, {name}", title: "Marhba, {name} !", intro: "Votre compte est confirmé. Voici les informations enregistrées. Chaque ligne ajoutée à votre carnet attend votre signature, et chaque paiement est enregistré des deux côtés.", cta: "Ouvrir mon carnet", path: "/c" },
    ar: { chip: "مرحبا", subject: "مرحبا بيك فدفتر، {name}", title: "مرحبا، {name}!", intro: "الحساب ديالك تأكّد. هادي المعلومات اللي سجّلنا. كل سطر كيزيدو الحانوت فالكارني ديالك كيتسنى التوقيع ديالك، وكل خلاص كيتسجّل عند جوج الجهات.", cta: "حلّ الكارني ديالي", path: "/c" },
  },
  shop_opened: {
    en: { chip: "Your shop", subject: "{shop} is open on Dafter", title: "{shop} is open", intro: "Your customers can now sign their lines, pay by QR and see what you publish. Add your first items so they see what you sell.", cta: "Open my shop", path: "/m" },
    fr: { chip: "Votre boutique", subject: "{shop} est ouverte sur Dafter", title: "{shop} est ouverte", intro: "Vos clients peuvent signer leurs lignes, payer par QR et voir ce que vous publiez. Ajoutez vos premiers articles.", cta: "Ouvrir ma boutique", path: "/m" },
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
  line_rejected: {
    en: { chip: "Refused", subject: "You refused a {amount} line at {shop}", title: "Line refused", intro: "You refused a {amount} line at {shop}. It does not count on your karné. Talk to the shop if something was wrong.", cta: "See my karné", path: "/c" },
    fr: { chip: "Refusé", subject: "Vous avez refusé une ligne de {amount} chez {shop}", title: "Ligne refusée", intro: "Vous avez refusé une ligne de {amount} chez {shop}. Elle ne compte pas sur votre carnet.", cta: "Voir mon carnet", path: "/c" },
    ar: { chip: "رفضتي", subject: "رفضتي سطر ديال {amount} عند {shop}", title: "السطر ترفض", intro: "رفضتي سطر ديال {amount} عند {shop}. ما كيتحسبش فالكارني ديالك. هضر مع الحانوت إلا كان شي غلط.", cta: "شوف الكارني ديالي", path: "/c" },
  },
  topup: {
    en: { chip: "Wallet", subject: "Wallet topped up: {amount}", title: "Your wallet is topped up", intro: "You added {amount} to your Dafter wallet.", cta: "Open my wallet", path: "/c" },
    fr: { chip: "Portefeuille", subject: "Portefeuille rechargé : {amount}", title: "Portefeuille rechargé", intro: "Vous avez ajouté {amount} à votre portefeuille Dafter.", cta: "Ouvrir mon portefeuille", path: "/c" },
    ar: { chip: "البزطام", subject: "عمّرتي البزطام: {amount}", title: "البزطام ديالك تعمّر", intro: "زدتي {amount} فالبزطام ديال دفتر.", cta: "حلّ البزطام ديالي", path: "/c" },
  },
  item_published: {
    en: { chip: "New at your shop", subject: "New at {shop}: {item}", title: "New at {shop}", intro: "{shop} just published a new item.", cta: "See it in the app", path: "/c" },
    fr: { chip: "Nouveau", subject: "Nouveau chez {shop} : {item}", title: "Nouveau chez {shop}", intro: "{shop} vient de publier un nouvel article.", cta: "Voir dans l'app", path: "/c" },
    ar: { chip: "جديد", subject: "جديد عند {shop}: {item}", title: "جديد عند {shop}", intro: "{shop} نشر سلعة جديدة دابا.", cta: "شوفها فالتطبيق", path: "/c" },
  },
  security: {
    en: { chip: "Security", subject: "Security alert: {what}", title: "{what}", intro: "This happened on your Dafter account. If it was you, there's nothing to do. If not, change your PIN and contact the shop.", cta: "Check my account", path: "/c" },
    fr: { chip: "Sécurité", subject: "Alerte sécurité : {what}", title: "{what}", intro: "Ceci s'est produit sur votre compte Dafter. Si c'était vous, rien à faire. Sinon, changez votre PIN et contactez le magasin.", cta: "Vérifier mon compte", path: "/c" },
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
    "You get this email because you have a Dafter account. Account emails can't be switched off; WhatsApp and SMS messages are managed in the app (Pass → Messages from the shop).",
    "Vous recevez cet e-mail car vous avez un compte Dafter. Les e-mails de compte ne peuvent pas être désactivés ; WhatsApp et SMS se gèrent dans l'app (Pass → Messages du magasin).",
    "كتوصلك هاد الرسالة حيت عندك حساب فدفتر. رسائل الحساب ما كتطفاش؛ الواتساب والSMS كتحكم فيهم من التطبيق (البطاقة ← رسائل من الحانوت).",
  ),
  tagline: t3("The hanout notebook, signed by both sides.", "Le carnet du hanout, signé des deux côtés.", "كارني الحانوت، موقّع من جوج الجهات."),
  button_hint: t3("Button not working? Open:", "Le bouton ne marche pas ? Ouvrez :", "البوطونة ما خدّاماش؟ حلّ:"),
};
const METHOD: Record<string, L3> = {
  qr: t3("Bank card (QR)", "Carte bancaire (QR)", "بطاقة بنكية (QR)"),
  tap: t3("Tap to pay", "Sans contact", "بلا تماس"),
  cash: t3("Cash", "Espèces", "كاش"),
  wallet: t3("Dafter wallet", "Portefeuille Dafter", "بزطام دفتر"),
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
/* Render                                                              */
/* ------------------------------------------------------------------ */
/** `logoSrc`: where the logo comes from; "cid:dafter-mark" when it travels inside the email as an inline image. */
export function renderEmail(kind: EmailKind, lang: EmailLang, d: EmailData, baseUrl: string, logoSrc?: string): RenderedEmail {
  const rtl = lang === "ar";
  const font = rtl ? FONT_AR : FONT_LATIN;
  const align = rtl ? "right" : "left";
  const copy = COPY[kind][lang];
  const vars: Record<string, string> = {
    name: d.name ?? "", shop: d.shop || (lang === "ar" ? "الحانوت" : lang === "fr" ? "le magasin" : "the shop"),
    amount: d.amount !== undefined ? moneyText(d.amount, lang) : "", item: d.item ?? "",
    what: d.what ? WHAT[d.what][lang] : "",
  };
  const subject = fill(copy.subject, vars);
  const title = fill(copy.title, vars);
  const intro = fill(copy.intro, vars);
  const base = baseUrl.replace(/\/$/, "");
  const ctaUrl = d.link ? `${base}${d.link}` : copy.path ? `${base}${copy.path}` : "";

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
  if (d.shop && kind !== "shop_opened") rows.push([LBL.shop[lang], d.shop]);
  if (d.amount !== undefined && !["credit_added", "purchase", "payment_request"].includes(kind)) rows.push([LBL.amount[lang], moneyText(d.amount, lang)]);
  if (d.method) rows.push([LBL.method[lang], METHOD[d.method]?.[lang] ?? d.method]);
  if (d.balance !== undefined) rows.push([LBL.balance[lang], moneyText(d.balance, lang)]);
  if (d.wallet !== undefined) rows.push([LBL.wallet[lang], moneyText(d.wallet, lang)]);
  if (d.detail) rows.push([LBL.detail[lang], d.detail]);
  if (d.at) rows.push([kind === "payment_request" ? LBL.expires[lang] : LBL.date[lang], dateText(d.at, lang)]);
  if (d.ref) rows.push([LBL.ref[lang], d.ref]);

  const cell = `font-family:${font};`;
  const rowHtml = rows.map(([k, v]) => `<tr>
<td class="soft line" style="${cell}padding:10px 0;border-bottom:1px solid ${C.line};font-size:14px;line-height:20px;color:${C.soft};text-align:${align};">${esc(k)}</td>
<td class="ink line" style="${cell}padding:10px 0;border-bottom:1px solid ${C.line};font-size:14px;line-height:20px;color:${C.ink};font-weight:600;text-align:${rtl ? "left" : "right"};" dir="auto">${esc(v)}</td></tr>`).join("");

  const lines = d.lines?.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 4px;">
<tr><td colspan="2" class="soft" style="${cell}padding:0 0 6px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:${C.soft};text-align:${align};">${esc(LBL.items[lang])}</td></tr>
${d.lines.map((l) => `<tr><td class="ink line" style="${cell}padding:9px 0;border-bottom:1px solid ${C.line};font-size:15px;line-height:21px;color:${C.ink};text-align:${align};" dir="auto">${esc(l.name)} <span class="soft" style="color:${C.soft};">×${l.qty}</span></td>
<td class="ink line" style="${cell}padding:9px 0;border-bottom:1px solid ${C.line};font-size:15px;line-height:21px;color:${C.ink};text-align:${rtl ? "left" : "right"};white-space:nowrap;">${esc(moneyText(l.qty * l.price, lang))}</td></tr>`).join("")}
<tr><td class="ink" style="${cell}padding:12px 0 0;font-size:16px;font-weight:700;color:${C.ink};text-align:${align};">${esc(LBL.total[lang])}</td>
<td class="ink" style="${cell}padding:12px 0 0;font-size:16px;font-weight:700;color:${C.ink};text-align:${rtl ? "left" : "right"};white-space:nowrap;">${esc(moneyText(d.lines.reduce((t, l) => t + l.qty * l.price, 0), lang))}</td></tr></table>` : "";

  const big = d.amount !== undefined && ["credit_added", "purchase", "payment_received", "refund", "topup", "fraud_blocked", "payment_request"].includes(kind)
    ? `<p class="amount ink" style="${cell}margin:6px 0 18px;font-size:40px;line-height:46px;font-weight:700;letter-spacing:-0.02em;color:${kind === "fraud_blocked" ? C.stamp : C.ink};text-align:${align};" dir="ltr">${esc(moneyText(d.amount, lang))}</p>` : "";

  const item = kind === "item_published" ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="line" style="margin:6px 0 18px;border:1px solid ${C.line};border-radius:18px;overflow:hidden;">
${d.image ? `<tr><td style="padding:0;"><img src="${esc(d.image)}" width="488" alt="${esc(d.item ?? "")}" style="display:block;width:100%;max-width:488px;height:auto;border:0;"></td></tr>` : ""}
<tr><td style="${cell}padding:14px 18px;text-align:${align};"><p class="ink" style="margin:0;font-size:18px;line-height:24px;font-weight:700;color:${C.ink};" dir="auto">${esc(d.item ?? "")}</p>
${d.price !== undefined ? `<p style="margin:4px 0 0;font-size:16px;line-height:22px;font-weight:700;color:${C.majorelle};">${esc(moneyText(d.price, lang))}</p>` : ""}
${d.description ? `<p class="soft" style="margin:6px 0 0;font-size:14px;line-height:21px;color:${C.soft};" dir="auto">${esc(d.description)}</p>` : ""}</td></tr></table>` : "";

  const button = ctaUrl && copy.cta ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px;" align="${align}"><tr>
<td align="center" bgcolor="${C.majorelle}" style="border-radius:16px;background:${C.majorelle};background-image:linear-gradient(180deg,#7d6dff,#4a39f2);">
<a href="${esc(ctaUrl)}" target="_blank" style="display:inline-block;padding:15px 26px;font-family:${font};font-size:16px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:16px;">${esc(copy.cta)}</a></td></tr></table>
<p class="soft" style="${cell}clear:both;margin:10px 0 0;font-size:12px;line-height:18px;color:${C.soft};text-align:${align};">${esc(LBL.button_hint[lang])} <a href="${esc(ctaUrl)}" style="color:${C.majorelle};word-break:break-all;">${esc(ctaUrl)}</a></p>` : "";

  const chipBg = kind === "security" || kind === "fraud_blocked" ? "#fde8e5" : kind === "item_published" || kind === "shop_opened" ? "#fff1d6" : C.majorelleSoft;
  const chipInk = kind === "security" || kind === "fraud_blocked" ? C.stamp : kind === "item_published" || kind === "shop_opened" ? C.saffronDeep : C.majorelleDeep;
  const preheader = intro.length > 110 ? intro.slice(0, 107) + "…" : intro;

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
a{color:${C.majorelle}}
@media (max-width:620px){
  .px{padding-left:22px!important;padding-right:22px!important}
  .h1{font-size:25px!important;line-height:31px!important}
  .amount{font-size:34px!important;line-height:40px!important}
  .wrap{padding:12px 8px!important}
}
@media (prefers-color-scheme:dark){
  .bg{background:#070820!important}
  .card{background:#12143a!important}
  .ink{color:#f6f4ff!important}
  .soft{color:#a7a9d6!important}
  .line{border-color:#2a2d63!important}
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
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="card" style="max-width:560px;background:${C.card};border-radius:24px;overflow:hidden;box-shadow:0 1px 0 #e6e0d4;">
<tr><td bgcolor="${C.majorelleDeep}" style="background:${C.majorelleDeep};background-image:linear-gradient(135deg,#6a5bff 0%,#3a2fc2 100%);padding:20px 28px;" class="px">
<table role="presentation" cellpadding="0" cellspacing="0" dir="ltr"><tr>
<td style="padding:0;vertical-align:middle;"><img src="${esc(logoSrc ?? `${base}/email/mark.png`)}" width="38" height="38" alt="" style="display:block;border:0;border-radius:10px;"></td>
<td style="padding:0 0 0 10px;vertical-align:middle;font-family:${SERIF};font-size:28px;line-height:30px;color:#ffffff;">dafter</td>
<td style="padding:0 0 0 8px;vertical-align:middle;font-family:${FONT_AR};font-size:13px;line-height:16px;color:#d9d4ff;">دفتر</td>
</tr></table></td></tr>
<tr><td class="px" style="padding:30px 36px 26px;text-align:${align};font-family:${font};">
<span style="display:inline-block;padding:5px 11px;border-radius:999px;background:${chipBg};color:${chipInk};font-family:${font};font-size:12px;line-height:14px;font-weight:600;letter-spacing:.02em;">${esc(copy.chip)}</span>
<h1 class="h1 ink" style="margin:14px 0 8px;font-family:${font};font-size:28px;line-height:34px;font-weight:700;letter-spacing:-0.02em;color:${C.ink};text-align:${align};" dir="auto">${esc(title)}</h1>
<p class="soft" style="margin:0 0 14px;font-family:${font};font-size:16px;line-height:25px;color:${C.soft};text-align:${align};">${esc(intro)}</p>
${big}${item}${lines}
${rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 0;">${rowHtml}</table>` : ""}
${button}
</td></tr>
<tr><td class="px foot" style="padding:18px 36px 22px;background:#faf8f3;border-top:1px solid ${C.line};font-family:${font};font-size:12px;line-height:18px;color:${C.soft};text-align:${align};">
<p class="soft" style="margin:0 0 6px;color:${C.soft};"><b class="ink" style="color:${C.ink};">Dafter</b> · ${esc(LBL.tagline[lang])}</p>
<p class="soft" style="margin:0;color:${C.soft};">${esc(LBL.footer[lang])}</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    title, "", intro, "",
    ...(d.lines ?? []).map((l) => `- ${l.name} ×${l.qty}: ${moneyText(l.qty * l.price, lang)}`),
    ...rows.map(([k, v]) => `${k}: ${v}`),
    ...(ctaUrl && copy.cta ? ["", `${copy.cta}: ${ctaUrl}`] : []),
    "", `Dafter · ${LBL.tagline[lang]}`, LBL.footer[lang],
  ].join("\n");

  return { subject, preheader, html, text };
}

export const EMAIL_KINDS = Object.keys(COPY) as EmailKind[];
