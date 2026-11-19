/**
 * ISO 8583 (1987) authorisation messages for a Deftar payment, as the switch would exchange them.
 * Built deterministically from the ledger line so the same payment always shows the same message.
 * 0100 = authorisation request (acquirer → switch), 0110 = response (switch → acquirer).
 */
import type { Entry } from "./model";

export type IsoField = { de: number; name: string; value: string };
export type IsoMessage = { mti: string; label: string; bitmap: string; fields: IsoField[] };

const pad = (s: string | number, n: number, c = "0") => String(s).padStart(n, c).slice(-n);
/** Small stable hash → digits (for STAN, RRN, auth code, card digits). */
function digits(seed: string, n: number) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  let out = "";
  while (out.length < n) { h = Math.imul(h ^ (h >>> 13), 1274126177); out += String(Math.abs(h) % 10); }
  return out.slice(0, n);
}

const PROC: Record<string, string> = { qr: "000000", tap: "000000", card: "000000", wallet: "400000", cash: "000000" };
const ENTRY_MODE: Record<string, string> = { qr: "031", tap: "071", card: "051", wallet: "101", cash: "011" };

export function isoPair(e: Entry, merchantId: string): [IsoMessage, IsoMessage] | null {
  if (e.kind === "credit" && !e.checkoutId) return null; // a karné line is not a card authorisation
  const d = new Date(e.createdAt);
  const mmdd = pad(d.getUTCMonth() + 1, 2) + pad(d.getUTCDate(), 2);
  const hhmmss = pad(d.getUTCHours(), 2) + pad(d.getUTCMinutes(), 2) + pad(d.getUTCSeconds(), 2);
  const method = String(e.source);
  const pan = `4${digits(e.customerId, 5)}******${digits(e.customerId + "x", 4)}`;
  const stan = digits(e.id, 6);
  const rrn = digits(e.id + "rrn", 12);
  const auth = digits(e.id + "auth", 6);
  const amount = pad(Math.round(e.amount * 100), 12); // minor units (centimes)
  const approved = e.status !== "rejected";
  const request: IsoField[] = [
    { de: 2, name: "Primary account number (masked)", value: pan },
    { de: 3, name: "Processing code", value: PROC[method] ?? "000000" },
    { de: 4, name: "Amount, transaction (centimes)", value: amount },
    { de: 7, name: "Transmission date & time (UTC)", value: mmdd + hhmmss },
    { de: 11, name: "System trace audit number (STAN)", value: stan },
    { de: 12, name: "Local transaction time", value: hhmmss },
    { de: 13, name: "Local transaction date", value: mmdd },
    { de: 22, name: "POS entry mode", value: ENTRY_MODE[method] ?? "011" },
    { de: 41, name: "Card acceptor terminal ID", value: "DFTR0001" },
    { de: 42, name: "Card acceptor ID (merchant)", value: pad(merchantId.toUpperCase().replace(/[^A-Z0-9]/g, ""), 15, " ") },
    { de: 49, name: "Currency code (MAD)", value: "504" },
  ];
  const response: IsoField[] = [
    ...request.filter((f) => [2, 3, 4, 7, 11, 41, 42, 49].includes(f.de)),
    { de: 37, name: "Retrieval reference number (RRN)", value: rrn },
    { de: 38, name: "Authorisation code", value: approved ? auth : "      " },
    { de: 39, name: "Response code", value: approved ? "00" : "05" },
  ].sort((a, b) => a.de - b.de);
  return [
    { mti: "0100", label: "Authorisation request · acquirer → switch", bitmap: bitmap(request), fields: request },
    { mti: "0110", label: approved ? "Authorisation response · approved (00)" : "Authorisation response · declined (05)", bitmap: bitmap(response), fields: response },
  ];
}

/** Primary bitmap (fields 1-64) as 16 hex digits. */
function bitmap(fields: IsoField[]) {
  const bits = new Array(64).fill(0);
  for (const f of fields) if (f.de >= 1 && f.de <= 64) bits[f.de - 1] = 1;
  let hex = "";
  for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4).join(""), 2).toString(16).toUpperCase();
  return hex;
}
