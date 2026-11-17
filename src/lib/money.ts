import { currentLang } from "@/lib/i18n/current";
import type { Lang } from "@/lib/i18n";

/**
 * One money format for the whole app.
 *   en  2,083.50 DH     fr  2 083,50 DH     ar  2,083.50 درهم (Western digits, number isolated LTR)
 * `digits` "auto" drops ",00" on whole dirhams (summaries); ledger lines pass 2.
 */
export function fmtNum(n: number, digits: number | "auto" = 2, lang: Lang = currentLang(), sign = false) {
  const d = digits === "auto" ? (Math.abs(n - Math.round(n)) < 0.005 ? 0 : 2) : digits;
  const s = n.toLocaleString(lang === "fr" ? "fr-FR" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d, signDisplay: sign ? "always" : "auto" });
  return s.replace("-", "−"); // a true minus sign, same width as "+"
}
export const unitOf = (lang: Lang = currentLang()) => (lang === "ar" ? "درهم" : "DH");
/**
 * Plain-text amount for sentences, lists and toasts. In Arabic the whole amount is an RTL isolate holding an
 * LTR-isolated number, so it reads "number then درهم" even inside `.tnum` cells (which force direction: ltr).
 */
export function money(n: number, digits: number | "auto" = 2, lang: Lang = currentLang(), sign = false) {
  const s = fmtNum(n, digits, lang, sign);
  return lang === "ar" ? `⁧⁦${s}⁩ ${unitOf(lang)}⁩` : `${s} ${unitOf(lang)}`;
}
