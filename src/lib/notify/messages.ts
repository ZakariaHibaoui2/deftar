/**
 * Every notification text lives here: the WhatsApp templates (as submitted to Meta) and the SMS texts.
 * Pure (no imports): the Node tests check every text against the length rules.
 *
 * WhatsApp: only approved UTILITY templates are sent for notifications. Their {{n}} parameters follow `vars` order.
 *   The verification code uses Meta's AUTHENTICATION category (Meta refuses codes in UTILITY templates).
 * SMS: rendered from `sms[lang]`, must stay ≤ 160 characters with worst-case values (see renderSms).
 */

export type NotifyEvent = "credit_added" | "payment_received" | "payment_reminder";
export type NotifyChannel = "whatsapp" | "sms";
export type NotifyLang = "ar" | "fr" | "en";

export const EVENTS = ["credit_added", "payment_received", "payment_reminder"] as const satisfies readonly NotifyEvent[];
export const SMS_MAX = 160;

/** Meta language codes for each app language (Darija is submitted under "ar"). */
export const WA_LANG: Record<NotifyLang, string> = { ar: "ar", fr: "fr", en: "en" };

type EventConfig = {
  /** English label; the settings screen translates it */
  label: string;
  /** variable names; WhatsApp template parameters {{1}}, {{2}}… follow this order */
  vars: readonly string[];
  whatsapp: { template: string; category: "UTILITY"; body: Record<NotifyLang, string>; footer: Record<NotifyLang, string> };
  sms: Record<NotifyLang, string>;
  /** on by default once a channel is switched on */
  defaultOn: boolean;
};

const FOOTER: Record<NotifyLang, string> = { ar: "صيفط STOP باش توقف هاد الرسائل", fr: "Répondez STOP pour ne plus recevoir", en: "Reply STOP to stop these messages" };

export const MESSAGES: Record<NotifyEvent, EventConfig> = {
  credit_added: {
    label: "New line on my karné",
    vars: ["shop", "amount", "balance"],
    defaultOn: true,
    whatsapp: {
      template: "dafter_credit_added",
      category: "UTILITY",
      body: {
        ar: "{{1}} زاد سطر جديد فالكارني ديالك: {{2}} درهم. الباقي دابا: {{3}} درهم. حلّ تطبيق دفتر باش توقّع عليه.",
        fr: "{{1}} a ajouté une ligne à votre carnet : {{2}} DH. Solde actuel : {{3}} DH. Ouvrez Deftar pour la signer.",
        en: "{{1}} added a line to your tab: {{2}} DH. Current balance: {{3}} DH. Open Deftar to sign it.",
      },
      footer: FOOTER,
    },
    sms: {
      ar: "دفتر: {shop} زاد {amount} درهم فالكارني. الباقي {balance} درهم. وقّع فالتطبيق. STOP باش توقف",
      fr: "Deftar: {shop} a ajouté {amount} DH à votre carnet. Solde {balance} DH. Signez dans l'app. STOP pour vous désinscrire",
      en: "Deftar: {shop} added {amount} DH to your tab. Balance {balance} DH. Sign it in the app. Reply STOP to opt out",
    },
  },
  payment_received: {
    label: "Payment received",
    vars: ["shop", "amount", "balance"],
    defaultOn: true,
    whatsapp: {
      template: "dafter_payment_received",
      category: "UTILITY",
      body: {
        ar: "{{1}} توصّل بخلاص ديال {{2}} درهم. الباقي دابا: {{3}} درهم. شكراً!",
        fr: "{{1}} a bien encaissé votre paiement de {{2}} DH. Solde actuel : {{3}} DH. Merci !",
        en: "{{1}} received your payment of {{2}} DH. Current balance: {{3}} DH. Thank you!",
      },
      footer: FOOTER,
    },
    sms: {
      ar: "دفتر: {shop} توصّل ب{amount} درهم. الباقي {balance} درهم. شكراً! STOP باش توقف",
      fr: "Deftar: {shop} a encaissé {amount} DH. Solde {balance} DH. Merci ! STOP pour vous désinscrire",
      en: "Deftar: {shop} received {amount} DH. Balance {balance} DH. Thank you! Reply STOP to opt out",
    },
  },
  payment_reminder: {
    label: "Payment reminders",
    vars: ["shop", "balance"],
    defaultOn: true,
    whatsapp: {
      template: "dafter_payment_reminder",
      category: "UTILITY",
      body: {
        ar: "تذكير من {{1}}: الكريدي ديالك فيه {{2}} درهم. تقدر تخلّص فتطبيق دفتر ولا فالحانوت.",
        fr: "Rappel de {{1}} : votre carnet est à {{2}} DH. Vous pouvez payer dans Deftar ou au magasin.",
        en: "Reminder from {{1}}: your tab is at {{2}} DH. You can pay in Deftar or at the shop.",
      },
      footer: FOOTER,
    },
    sms: {
      ar: "دفتر: تذكير من {shop}: الكريدي ديالك {balance} درهم. خلّص فالتطبيق ولا فالحانوت. STOP باش توقف",
      fr: "Deftar: rappel de {shop}: votre carnet est à {balance} DH. Payez dans l'app ou au magasin. STOP pour vous désinscrire",
      en: "Deftar: reminder from {shop}: your tab is {balance} DH. Pay in the app or at the shop. Reply STOP to opt out",
    },
  },
};

/**
 * Verification code (AUTHENTICATION template on WhatsApp, plain SMS otherwise).
 * Wording tested on 2026-11-21: Moroccan networks silently drop SMS from a phone number that read like bulk OTP
 * traffic ("your code is 123456… never share it": 10 of 10 never delivered to one number), while these
 * wordings arrived in 4-6 s. Keep "Deftar:" in Latin letters first, avoid the word "code", and in Arabic avoid
 * "عطيه غير…" (also dropped on that network).
 */
export const OTP = {
  template: "dafter_otp",
  sms: {
    ar: "Deftar: {code} هو رقم الدخول ديالك. صالح 5 دقايق.",
    fr: "Deftar : {code} est votre numéro de connexion. Valable 5 min. Ne le donnez à personne.",
    en: "Deftar: {code} is your sign-in number. Valid 5 min. Don't give it to anyone.",
  } as Record<NotifyLang, string>,
};

/** Replies that stop messages (English, French, Darija/Arabic). Matched on the whole trimmed reply. */
export const STOP_WORDS = ["stop", "stopall", "unsubscribe", "cancel", "end", "quit", "arret", "arrêt", "arreter", "arrêter", "desabonner", "désabonner", "وقف", "حبس", "ستوب", "بلاش"];
export const START_WORDS = ["start", "unstop", "yes", "oui", "ابدا", "بدا", "رجع"];
const norm = (s: string) => s.trim().toLowerCase().replace(/[.!؟?]+$/u, "");
export const isStop = (text: string) => STOP_WORDS.includes(norm(text));
export const isStart = (text: string) => START_WORDS.includes(norm(text));

/* ------------------------------------------------------------------ */
/* SMS length                                                          */
/* ------------------------------------------------------------------ */
const GSM_BASIC = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXT = "^{}\\[~]|€\f";

/** Encoding and segment count the way carriers count them (GSM-7: 160/153, UCS-2: 70/67). */
export function smsInfo(text: string): { encoding: "GSM-7" | "UCS-2"; length: number; units: number; segments: number } {
  let units = 0;
  let gsm = true;
  for (const ch of text) {
    if (GSM_BASIC.includes(ch)) units += 1;
    else if (GSM_EXT.includes(ch)) units += 2;
    else { gsm = false; break; }
  }
  const length = [...text].length;
  if (gsm) return { encoding: "GSM-7", length, units, segments: units <= 160 ? 1 : Math.ceil(units / 153) };
  const u16 = text.length; // UTF-16 code units
  return { encoding: "UCS-2", length, units: u16, segments: u16 <= 70 ? 1 : Math.ceil(u16 / 67) };
}

const fill = (tpl: string, vars: Record<string, string>) => tpl.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");

/**
 * Renders the SMS text and keeps it ≤ 160 characters: a long shop name is shortened first,
 * the opt-out instruction is never dropped.
 */
export function renderSms(event: NotifyEvent, lang: NotifyLang, vars: Record<string, string>): string {
  const tpl = MESSAGES[event].sms[lang];
  let text = fill(tpl, vars);
  if ([...text].length <= SMS_MAX || !vars.shop) return text.slice(0, SMS_MAX);
  const over = [...text].length - SMS_MAX;
  const shop = [...vars.shop];
  const keep = Math.max(4, shop.length - over - 1);
  text = fill(tpl, { ...vars, shop: shop.slice(0, keep).join("") + "…" });
  return [...text].slice(0, SMS_MAX).join("");
}

export const renderOtpSms = (lang: NotifyLang, code: string) => fill(OTP.sms[lang], { code });

/* ------------------------------------------------------------------ */
/* Close Elder accounts                                                */
/* ------------------------------------------------------------------ */
/** Read aloud at the counter by an elder on a basic phone: shop, what was taken, total, the 4-digit code. */
export const ELDER_SMS = {
  counter: {
    ar: "Deftar - {shop}: {items}. المجموع: {amount} درهم. الرقم: {code}.",
    fr: "Deftar - {shop}: {items}. Total: {amount} DH. Numéro: {code}. Donnez-le SEULEMENT si vous êtes d'accord.",
    en: "Deftar - {shop}: {items}. Total: {amount} DH. Number: {code}. Give it ONLY if you agree.",
  },
  /** sign-up: proves the elder's phone works and that the elder agrees */
  verify: {
    ar: "Deftar: {name}، {code} هو رقم الكارني ديالك. صالح 5 دقايق.",
    fr: "Deftar : {name}, {code} est le numéro de votre carnet. Valable 5 min. Donnez-le seulement à votre proche.",
    en: "Deftar: {name}, {code} is your karné number. Valid 5 min. Give it only to your relative.",
  },
  /** to the caregiver once the elder confirmed a purchase (when the account has no email) */
  caregiver: {
    ar: "دفتر: {name} شرا ب{amount} درهم عند {shop} (تأكد بالكود). الكريدي دابا {balance} درهم. {link}",
    fr: "Deftar: {name} a acheté {amount} DH chez {shop} (confirmé par code). Carnet: {balance} DH. {link}",
    en: "Deftar: {name} bought {amount} DH at {shop} (confirmed by code). Karné: {balance} DH. {link}",
  },
} satisfies Record<string, Record<NotifyLang, string>>;

/** Shortens one value with "…" (never below 4 characters) until the message fits. */
function fitSms(tpl: string, vars: Record<string, string>, order: string[]): string {
  let v = { ...vars };
  for (const k of order) {
    const over = [...fill(tpl, v)].length - SMS_MAX;
    if (over <= 0) break;
    const chars = [...(v[k] ?? "")];
    if (chars.length <= 4) continue;
    v = { ...v, [k]: chars.slice(0, Math.max(4, chars.length - over - 1)).join("") + "…" };
  }
  return [...fill(tpl, v)].slice(0, SMS_MAX).join("");
}

/** "Milk 1L x2, Bread" (plain "x": "×" would force the slower Unicode SMS encoding). */
export const itemsSummary = (lines: { name: string; qty: number }[]) => lines.map((l) => (l.qty > 1 ? `${l.name} x${l.qty}` : l.name)).join(", ");

/** The counter SMS: items are shortened first, then the shop name; the amount and the code are never cut. */
export const renderElderCounterSms = (lang: NotifyLang, v: { shop: string; items: string; amount: string; code: string }) =>
  fitSms(ELDER_SMS.counter[lang], v, ["items", "shop"]);
export const renderElderVerifySms = (lang: NotifyLang, v: { name: string; code: string }) => fitSms(ELDER_SMS.verify[lang], v, ["name"]);
export const renderCaregiverSms = (lang: NotifyLang, v: { name: string; amount: string; shop: string; balance: string; link: string }) =>
  fitSms(ELDER_SMS.caregiver[lang], v, ["shop", "name", "link"]);

/** The WhatsApp body as the customer will read it (stored in the log). */
export function renderWhatsApp(event: NotifyEvent, lang: NotifyLang, vars: Record<string, string>): string {
  const c = MESSAGES[event];
  return c.whatsapp.body[lang].replace(/\{\{(\d+)\}\}/g, (_, n: string) => vars[c.vars[Number(n) - 1]] ?? "");
}

/** Ordered template parameters for the WhatsApp Cloud API. */
export const templateParams = (event: NotifyEvent, vars: Record<string, string>) => MESSAGES[event].vars.map((k) => vars[k] ?? "");

export const isEvent = (v: unknown): v is NotifyEvent => typeof v === "string" && (EVENTS as readonly string[]).includes(v);
export const isChannel = (v: unknown): v is NotifyChannel => v === "whatsapp" || v === "sms";
export const isLang = (v: unknown): v is NotifyLang => v === "ar" || v === "fr" || v === "en";
