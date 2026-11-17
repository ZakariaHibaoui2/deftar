import "server-only";
import { escapeHtml, maskTarget, type Channel } from "./core";
import { sendSms } from "@/lib/notify/providers";

/** Returned to clients only when a message was not actually delivered. */
export type ClientPreview = { channel: "sms" | "email"; to: string; message: string; code: string };

const FROM = () => process.env.DAFTER_EMAIL_FROM || "Dafter <onboarding@resend.dev>";

/** Sends through Resend when RESEND_API_KEY is set. Returns true only if Resend accepted it. */
export async function sendEmail(to: string, subject: string, html: string, text: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM(), to: [to], subject, html, text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error(`[dafter-auth] Resend refused the email (${res.status}):`, (await res.text().catch(() => "")).slice(0, 300));
      return false;
    }
    return true;
  } catch (e) {
    console.error("[dafter-auth] Resend request failed:", e instanceof Error ? e.message : e);
    return false;
  }
}

/** Shared branded shell for every Dafter email (table layout, inline styles for mail clients). */
export function emailShell(title: string, inner: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f4f1ea;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0d0e14">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 1px 0 #e6e0d4">
<tr><td style="padding:22px 28px;background:#1f2a8a;color:#ffffff;font-size:20px;font-weight:700;letter-spacing:-0.01em">Dafter</td></tr>
<tr><td style="padding:28px">${inner}</td></tr>
<tr><td style="padding:18px 28px;border-top:1px solid #eee7da;font-size:12px;line-height:18px;color:#7a7568">Dafter, the shop credit book. If you did not ask for this email you can ignore it.</td></tr>
</table></td></tr></table></body></html>`;
}

/**
 * Delivers a one-time code. Email goes through Resend when configured; SMS is always simulated.
 * Returns a preview only when the message was NOT actually delivered.
 */
export async function deliverCode(channel: Channel, to: string, code: string): Promise<ClientPreview | undefined> {
  if (channel === "phone") {
    const message = `Dafter: your code is ${code}. It is valid for 5 minutes. Never share it.`;
    // real SMS through the configured provider (Twilio / Infobip) when NOTIFY_DRY_RUN=0; otherwise shown on screen as before
    const r = await sendSms(to, message);
    if (r.ok && !r.dryRun) return undefined;
    if (!r.ok) console.error("[dafter-auth] SMS code not sent:", r.error);
    return { channel: "sms", to: maskTarget("phone", to), message, code };
  }
  const text = `Your Dafter code is ${code}, valid 5 minutes. Never share it with anyone, including the shop.`;
  const html = emailShell(
    "Your Dafter code",
    `<p style="margin:0 0 8px;font-size:16px;line-height:24px">Your Dafter code is</p>
<p style="margin:0 0 18px;font-size:36px;line-height:44px;font-weight:700;letter-spacing:0.18em;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace">${code}</p>
<p style="margin:0;font-size:14px;line-height:22px;color:#4a4740">It is valid for 5 minutes. Never share it with anyone, including the shop.</p>`,
  );
  const sent = await sendEmail(to, `Your Dafter code is ${code}`, html, text);
  return sent ? undefined : { channel: "email", to: maskTarget("email", to), message: text, code };
}

/** Simulated bank SMS for card verification (always a preview). */
export function bankSms(phone: string, last4: string, code: string): ClientPreview {
  return { channel: "sms", to: maskTarget("phone", phone), message: `CIH BANK: Your verification code to add your card ••${last4} to Dafter is ${code}. Never share it.`, code };
}
