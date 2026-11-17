/**
 * Phone numbers → E.164. Pure (no imports) so the Node tests load it directly.
 * Morocco is the default country: "06 12 34 56 78", "+212 6…", "00212 6…", "٠٦١٢…" all give +2126XXXXXXXX.
 * Other countries must be typed with + or 00.
 */
const latinDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

export function toE164(input: unknown, defaultCountry = "212"): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const raw = latinDigits(input.trim());
  if (!/^[+\d\s().-]+$/.test(raw)) return null;
  let d = raw.replace(/[\s().-]/g, "");
  let intl = false;
  if (d.startsWith("+")) { d = d.slice(1); intl = true; }
  else if (d.startsWith("00")) { d = d.slice(2); intl = true; }
  if (!d || d.includes("+")) return null;
  if (!intl) {
    if (d.startsWith("0")) d = defaultCountry + d.slice(1);
    else if (!d.startsWith(defaultCountry)) d = defaultCountry + d;
  }
  if (d.startsWith("2120")) d = "212" + d.slice(4); // "+212 06…" typed by mistake
  if (d.startsWith("212")) return /^212[5-7]\d{8}$/.test(d) ? "+" + d : null;
  return /^[1-9]\d{7,14}$/.test(d) ? "+" + d : null;
}

/** Moroccan mobiles (06/07) are the only Moroccan numbers that can get WhatsApp or SMS. */
export const isMobile = (e164: string) => !e164.startsWith("+212") || /^\+212[67]\d{8}$/.test(e164);

/** +212612345678 → +212 6•• •• 78 */
export const maskE164 = (e164: string) => (e164.startsWith("+212") ? `+212 ${e164[4]}•• •• ${e164.slice(-2)}` : `${e164.slice(0, 4)}•••••${e164.slice(-2)}`);
