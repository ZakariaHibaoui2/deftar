/**
 * Numbers typed on an Arabic phone keyboard arrive as Arabic-Indic (٠١٢…٩) or Persian (۰۱۲…۹) digits,
 * with "٫" as the decimal mark and "٬" for thousands. Everything that reads digits from a field goes
 * through here first, so "١٢٫٥", "12,5" and "12.5" all mean 12.5.
 */
export function latinDigits(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/[٬    ]/g, "");
}

/** A typed amount → number (NaN when it is not a number). Accepts "1 250,50", "١٢٥٠٫٥", "1250.5". */
export function parseAmount(s: string): number {
  let v = latinDigits(String(s ?? "")).trim();
  // "1,250.50" (comma thousands) vs "12,5" (comma decimal)
  if (v.includes(",") && v.includes(".")) v = v.replace(/,/g, "");
  else v = v.replace(",", ".");
  return /^\d*\.?\d+$|^\d+\.$/.test(v) ? parseFloat(v) : NaN;
}

/** Only the digits of a field (PIN, OTP, phone, card number), whatever keyboard typed them. */
export const digitsOnly = (s: string) => latinDigits(s).replace(/\D/g, "");
