import "server-only";
import { escapeHtml, maskTarget, type Channel } from "./core";
import { sendEmailMessage, sendSms } from "@/lib/notify/providers";
import { sendEmailNow } from "@/lib/notify/service";
import { renderOtpSms } from "@/lib/notify/messages";

/** Returned to clients only when a message was not actually delivered. */
export type ClientPreview = { channel: "sms" | "email"; to: string; message: string; code: string };

/** Sends through the configured email provider (Gmail SMTP or Resend). True only if it was really sent (not a dry run). */
export async function sendEmail(to: string, subject: string, html: string, text: string): Promise<boolean> {
  const r = await sendEmailMessage(to, subject, html, text);
  if (!r.ok) console.error("[dafter-auth] email not sent:", r.error);
  return r.ok && !r.dryRun;
}

/** Shared branded shell for every Deftar email (table layout, inline styles for mail clients). */
export function emailShell(title: string, inner: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0d0e14">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 1px 0 #e6e0d4">
<tr><td style="padding:22px 28px;background:#1f2a8a;color:#ffffff;font-size:20px;font-weight:700;letter-spacing:-0.01em">Deftar</td></tr>
<tr><td style="padding:28px">${inner}</td></tr>
<tr><td style="padding:18px 28px;border-top:1px solid #eee7da;font-size:12px;line-height:18px;color:#7a7568">Deftar, the shop credit book. If you did not ask for this email you can ignore it.</td></tr>
</table></td></tr></table></body></html>`;
}

export type Delivery = { delivered: true; smsId?: string } | { delivered: false; error: string; preview?: ClientPreview };

/**
 * Delivers a one-time code: email through Gmail SMTP (designed "login_code" email), phone through the SMS provider.
 * The code is NEVER shown on screen, except on a development/test machine with DAFTER_ALLOW_SCREEN_CODES=1.
 */
export async function deliverCode(channel: Channel, to: string, code: string, lang: "ar" | "fr" | "en" = "ar", onResend?: (smsId: string) => void): Promise<Delivery> {
  const devScreen = process.env.DAFTER_ALLOW_SCREEN_CODES === "1";
  if (channel === "phone") {
    const message = renderOtpSms(lang, code); // wording networks deliver (see OTP in notify/messages)
    const r = await sendSms(to, message, "code", { onResend });
    if (r.ok && !r.dryRun) return { delivered: true, ...(r.provider === "textbee" ? { smsId: r.providerId } : {}) };
    if (!r.ok) console.error("[dafter-auth] SMS code not sent:", r.error);
    return { delivered: false, error: "SMS codes aren't available yet. Sign in with your email.", ...(devScreen ? { preview: { channel: "sms", to: maskTarget("phone", to), message, code } } : {}) };
  }
  const r = await sendEmailNow(to, "login_code", { code }, lang);
  if (r.ok && !r.dryRun) return { delivered: true };
  if (!r.ok) console.error("[dafter-auth] email code not sent:", r.error);
  const message = `Your Deftar code is ${code}, valid 5 minutes. Never share it with anyone, including the shop.`;
  return { delivered: false, error: "We couldn't send the email. Check the address and try again in a minute.", ...(devScreen ? { preview: { channel: "email", to: maskTarget("email", to), message, code } } : {}) };
}

/** Simulated bank SMS for card verification (always a preview). */
export function bankSms(phone: string, last4: string, code: string): ClientPreview {
  return { channel: "sms", to: maskTarget("phone", phone), message: `CIH BANK: Your verification code to add your card ••${last4} to Deftar is ${code}. Never share it.`, code };
}
