import { DICT_SHARED } from "./dict-shared";
import { DICT_CUSTOMER } from "./dict-customer";
import { DICT_MERCHANT } from "./dict-merchant";
import { DICT_CARDS } from "./dict-cards";
import { DICT_ADMIN } from "./dict-admin";
import { DICT_FX } from "./dict-fx";
import { DICT_CHECKOUT } from "./dict-checkout";
import { DICT_V3 } from "./dict-v3";
import { DICT_V4 } from "./dict-v4";
import { DICT_V5 } from "./dict-v5";
import { DICT_V6 } from "./dict-v6";
import { DICT_V7 } from "./dict-v7";
import { DICT_V8 } from "./dict-v8";
import { DICT_V9 } from "./dict-v9";
import { DICT_V10 } from "./dict-v10";
import { DICT_V11 } from "./dict-v11";
import { DICT_V12 } from "./dict-v12";
import { DICT_V13 } from "./dict-v13";
import type { Dict, Lang } from "./index";

const dictionary: Dict = { ...DICT_SHARED, ...DICT_CUSTOMER, ...DICT_MERCHANT, ...DICT_CARDS, ...DICT_ADMIN, ...DICT_FX, ...DICT_CHECKOUT, ...DICT_V3, ...DICT_V4, ...DICT_V5, ...DICT_V6, ...DICT_V7, ...DICT_V8, ...DICT_V9, ...DICT_V10, ...DICT_V11, ...DICT_V12, ...DICT_V13 };
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Dynamic server messages keep their English wire format. Match their sentence
// templates here so errors/events translate without changing the shared model.
const patterns = Object.entries(dictionary).filter(([k]) => /\{\w+\}/.test(k) && k.replace(/\{\w+\}/g, "").length >= 8)
  .sort(([a], [b]) => b.replace(/\{\w+\}/g, "").length - a.replace(/\{\w+\}/g, "").length)
  .map(([key, value]) => {
    const names = [...key.matchAll(/\{(\w+)\}/g)].map(m => m[1]);
    const chunks = key.split(/\{\w+\}/).map(escape);
    return { re: new RegExp(`^${chunks.join("(.+?)")}$`), names, value };
  });

export function translate(lang: Lang, source: string, vars?: Record<string, string | number>, depth = 0): string {
  if (lang === "en") return interpolate(source, vars);
  // a bare amount from a server message ("2,400.00 DH"): same format as the app's money
  const amt = /^([−+-]?[\d,.]+) DH$/.exec(source);
  if (amt) return lang === "ar" ? `⁧⁦${amt[1]}⁩ درهم⁩` : `${amt[1].replace(/,/g, " ").replace(/\.(\d+)$/, ",$1")} DH`;
  const entry = dictionary[source];
  if (entry) return interpolate(entry[lang], vars);
  // Basket summaries: "Milk 1L ×2, Bread ×4" → each item translated, its quantity kept.
  const item = (s: string) => {
    if (dictionary[s]) return dictionary[s][lang];
    const m = /^(.*?)\s*(×\s?\d+)$/.exec(s);
    return m && dictionary[m[1]] ? `${dictionary[m[1]][lang]} ${m[2].replace(/\s/g, "")}` : null;
  };
  if (source.includes(", ") || / ×\s?\d+$/.test(source)) {
    const items = source.split(", ").map(item);
    if (items.every((x) => x !== null)) return items.join(lang === "ar" ? "، " : ", ");
  }
  for (const { re, names, value } of depth < 4 ? patterns : []) {
    const match = re.exec(source);
    if (!match) continue;
    const values: Record<string, string> = {};
    names.forEach((name, i) => { values[name] = translate(lang, match[i + 1], undefined, depth + 1); });
    return interpolate(value[lang], values);
  }
  return interpolate(source, vars);
}

function interpolate(source: string, vars?: Record<string, string | number>): string {
  // Single pass: user-provided values containing braces are never interpreted again.
  return source.replace(/\{(\w+)\}/g, (token, key) => vars && key in vars ? String(vars[key]) : token);
}
