import { connection } from "next/server";
import { maskPhone } from "@/lib/auth/core";
import { needPin, pinFresh } from "@/lib/auth/devices";
import { body, fail, json } from "@/lib/auth/http";
import { getSession } from "@/lib/auth/session";
import { read, verificationOf } from "@/lib/auth/store";
import { waConfig } from "@/lib/counter/whatsapp-cloud";
import { setVerificationChannel, startWhatsappCheck, verifyWhatsappCheck } from "@/lib/elder/service";

/**
 * How this customer's purchases are confirmed at the shop counter.
 * GET or POST { op: "status" } → { channel, whatsappPhone?, elder, whatsappAvailable }
 * POST { op: "set", channel: "IN_APP_PIN" | "SMS_OTP" }               (PIN check first)
 * POST { op: "whatsapp_start", phone? }  → 4-digit test PIN by WhatsApp (a Close Elder account: to the elder's phone)
 * POST { op: "whatsapp_verify", code }   → that number now gets the visual receipt + PIN for every purchase
 */
async function view(uid: string) {
  const u = (await read()).users.find((x) => x.id === uid);
  if (!u) return null;
  return {
    channel: verificationOf(u),
    whatsappPhone: u.whatsappPhone && u.whatsappVerifiedAt ? maskPhone(u.whatsappPhone) : undefined,
    elder: u.accountType === "CLOSE_ELDER",
    elderPhone: u.accountType === "CLOSE_ELDER" && u.elderPhone ? maskPhone(u.elderPhone) : undefined,
    phone: u.phone && u.phoneVerified ? maskPhone(u.phone) : undefined,
    whatsappAvailable: waConfig().mode !== "off",
  };
}

export async function GET(req: Request) {
  await connection();
  const s = await getSession(req);
  if (!s?.uid || !s.customerId) return fail("Please sign in", 401);
  const v = await view(s.uid);
  return v ? json({ ok: true, ...v }) : fail("Account not found", 404);
}

export async function POST(req: Request) {
  await connection();
  const b = await body(req, "counter-settings");
  if ("res" in b) return b.res;
  const s = await getSession(req);
  if (!s?.uid || !s.customerId) return fail("Please sign in", 401);
  if (b.data.op === "status") {
    const v = await view(s.uid);
    return v ? json({ ok: true, ...v }) : fail("Account not found", 404);
  }
  // changing how purchases are confirmed is a security setting: a recent PIN first
  if (!pinFresh(s)) return needPin();
  switch (b.data.op) {
    case "set": {
      const r = await setVerificationChannel(s.uid, b.data.channel);
      return r.ok ? json({ ok: true, ...(await view(s.uid)) }) : fail(r.error, r.status);
    }
    case "whatsapp_start": {
      const r = await startWhatsappCheck(s.uid, b.data.phone, b.data.lang);
      return r.ok ? json({ ok: true, sentTo: r.sentTo, ...(r.preview ? { preview: r.preview } : {}) }) : fail(r.error, r.status, r.retryAfter ? { retryAfter: r.retryAfter } : {});
    }
    case "whatsapp_verify": {
      const r = await verifyWhatsappCheck(s.uid, b.data.code);
      return r.ok ? json({ ok: true, ...(await view(s.uid)) }) : fail(r.error, r.status);
    }
    default:
      return fail("Invalid action");
  }
}
