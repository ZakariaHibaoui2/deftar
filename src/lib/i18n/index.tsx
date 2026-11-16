"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DICT_SHARED } from "./dict-shared";
import { DICT_CUSTOMER } from "./dict-customer";
import { DICT_MERCHANT } from "./dict-merchant";

export type Lang = "ar" | "fr" | "en";
export type Dict = Record<string, { ar: string; fr: string }>;

/** Keys are the English source strings. Missing entries fall back to English. */
const DICT: Dict = { ...DICT_SHARED, ...DICT_CUSTOMER, ...DICT_MERCHANT };
const KEY = "dafter-lang";
export const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: "ar", label: "العربية", short: "ع" },
  { id: "fr", label: "Français", short: "FR" },
  { id: "en", label: "English", short: "EN" },
];

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (s: string, vars?: Record<string, string | number>) => string; dir: "rtl" | "ltr" };
const LangCtx = createContext<Ctx>({ lang: "en", setLang: () => {}, t: (s) => s, dir: "ltr" });

function read(): Lang {
  try {
    const q = new URLSearchParams(window.location.search).get("lang");
    if (q === "ar" || q === "fr" || q === "en") return q;
    const v = localStorage.getItem(KEY);
    if (v === "ar" || v === "fr" || v === "en") return v;
  } catch { /* ignore */ }
  return "ar"; // hanout owners and their neighbours read Arabic first
}

export function LangProvider({ children }: { children: ReactNode }) {
  // server render + first paint use Arabic; the stored choice applies right after mount
  const [lang, setLangState] = useState<Lang>("ar");
  useEffect(() => { setLangState(read()); }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);
  // keep every tab / embedded frame in the same language
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === KEY && e.newValue) setLangState(read()); };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);
  const setLang = useCallback((l: Lang) => { try { localStorage.setItem(KEY, l); } catch { /* ignore */ } setLangState(l); }, []);
  const t = useCallback((s: string, vars?: Record<string, string | number>) => {
    let out = lang === "en" ? s : DICT[s]?.[lang] ?? s;
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
    return out;
  }, [lang]);
  const value = useMemo(() => ({ lang, setLang, t, dir: (lang === "ar" ? "rtl" : "ltr") as "rtl" | "ltr" }), [lang, setLang, t]);
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);
/** const t = useT();  t("Pay my tab")  ·  t("Pay {amount}", { amount: "25.00 DH" }) */
export const useT = () => useContext(LangCtx).t;

/** Compact language switch: ع · FR · EN */
export function LangSwitch({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLang();
  return (
    <div role="group" aria-label="Language / اللغة / Langue" dir="ltr" className={`inline-flex rounded-full border border-white/10 bg-white/5 p-0.5 text-[12px] font-semibold ${className}`}>
      {LANGS.map((l) => (
        <button key={l.id} onClick={() => setLang(l.id)} aria-pressed={lang === l.id} title={l.label}
          className={`min-w-9 rounded-full px-2.5 py-1.5 transition-colors ${lang === l.id ? "bg-[#7a6aff] text-white" : "text-[#9b9fb4] hover:text-white"}`}>
          {l.short}
        </button>
      ))}
    </div>
  );
}
