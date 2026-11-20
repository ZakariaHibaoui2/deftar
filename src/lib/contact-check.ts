/**
 * Live checks for the phone / email fields (same rules as the server's normalizePhone, without node imports):
 * a Moroccan mobile is 06… or 07… (10 digits), or +212 6… / +212 7…; Arabic-keyboard digits count too.
 */
const latin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

export function moroccanMobile(input: string): string | null {
  const raw = latin(input.trim());
  if (!raw || !/^[+\d\s().-]+$/.test(raw)) return null;
  let d = raw.replace(/[\s().-]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = "212" + d.slice(1);
  else if (/^[67]\d{8}$/.test(d)) d = "212" + d;
  if (d.startsWith("2120")) d = "212" + d.slice(4);
  return /^212[67]\d{8}$/.test(d) ? "+" + d : null;
}

/** "+212612345678" -> "+212 6 12 34 56 78" */
export function prettyPhone(e164: string) {
  const n = e164.replace("+212", "");
  return `+212 ${n[0]} ${n.slice(1, 3)} ${n.slice(3, 5)} ${n.slice(5, 7)} ${n.slice(7, 9)}`;
}

export const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

export type Check = { state: "empty" | "typing" | "ok" | "bad"; message?: string; vars?: Record<string, string> };

/** Phone only (sign-in "Phone" tab). Quiet while the person is still typing a plausible number. */
export function checkPhone(v: string): Check {
  const digits = latin(v).replace(/\D/g, "");
  if (!digits) return { state: "empty" };
  const ok = moroccanMobile(v);
  if (ok) return { state: "ok", message: "Moroccan mobile {n}", vars: { n: prettyPhone(ok) } };
  const local = digits.replace(/^(00)?212/, "").replace(/^0/, "");
  if (local.length && !/^[67]/.test(local)) return { state: "bad", message: "Moroccan mobiles start with 06 or 07" };
  if (local.length > 9) return { state: "bad", message: "That's too many digits: a mobile has 10 (06 12 34 56 78)" };
  return { state: "typing", message: "{n} more digits", vars: { n: String(9 - local.length) } };
}

export function checkEmail(v: string): Check {
  const s = v.trim();
  if (!s) return { state: "empty" };
  if (validEmail(s)) return { state: "ok", message: "Looks good" };
  if (!s.includes("@")) return { state: "typing", message: "Add the @ and the domain (name@gmail.com)" };
  return { state: s.split("@")[1]?.includes(".") ? "bad" : "typing", message: "Check the address (name@gmail.com)" };
}

/** Phone or email in one field (shop adds a customer). */
export function checkContact(v: string): Check {
  const s = v.trim();
  if (!s) return { state: "empty" };
  if (/[@a-z]/i.test(s)) return checkEmail(s);
  return checkPhone(s);
}
