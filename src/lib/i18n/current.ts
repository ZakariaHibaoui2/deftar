import type { Lang } from "./index";

/** The UI language for plain helpers that format text outside React (money, dates). Kept in step by LangProvider. */
let current: Lang = "ar";
export const setCurrentLang = (l: Lang) => { current = l; };
export const currentLang = (): Lang => current;
