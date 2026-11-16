import { DICT_SHARED } from "./dict-shared";
import { DICT_CUSTOMER } from "./dict-customer";
import { DICT_MERCHANT } from "./dict-merchant";
import { DICT_CARDS } from "./dict-cards";
import { DICT_ADMIN } from "./dict-admin";
import { DICT_FX } from "./dict-fx";
import type { Dict, Lang } from "./index";

const dictionary: Dict = { ...DICT_SHARED, ...DICT_CUSTOMER, ...DICT_MERCHANT, ...DICT_CARDS, ...DICT_ADMIN, ...DICT_FX };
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
  const entry = dictionary[source];
  if (entry) return interpolate(entry[lang], vars);
  if (source.includes(", ")) {
    const items = source.split(", ");
    if (items.every(item => dictionary[item])) return items.map(item => dictionary[item][lang]).join(lang === "ar" ? "، " : ", ");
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
