import { applyStatus, inboundKeyword } from "@/lib/notify/service";
import { isStart, isStop } from "@/lib/notify/messages";
import { notifyConfig, safeEqual, verifyTwilioSignature } from "@/lib/notify/providers";

const TWIML = () => new Response("<?xml version=\"1.0\" encoding=\"UTF-8\"?><Response></Response>", { headers: { "Content-Type": "text/xml" } });

/**
 * SMS provider webhook: delivery reports and inbound replies (STOP / START).
 * Twilio posts a signed form (X-Twilio-Signature). Infobip posts JSON; it is checked with ?token=SMS_WEBHOOK_TOKEN.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 64_000) return new Response("Too large", { status: 413 });
  const c = notifyConfig();
  const url = new URL(req.url);
  const isJson = (req.headers.get("content-type") ?? "").includes("json");

  if (!isJson) {
    // ---------- Twilio ----------
    const params = Object.fromEntries(new URLSearchParams(raw));
    if (c.sms.twilioToken) {
      const signedUrl = (c.publicUrl ? c.publicUrl + url.pathname : url.origin + url.pathname) + url.search;
      if (!verifyTwilioSignature(signedUrl, params, req.headers.get("x-twilio-signature"), c.sms.twilioToken)) return new Response("Bad signature", { status: 401 });
    } else if (!c.dryRun) return new Response("TWILIO_AUTH_TOKEN is not set", { status: 401 });

    const status = params.MessageStatus;
    if (status && status !== "received") {
      const map: Record<string, "sent" | "delivered" | "read" | "failed" | undefined> = { sent: "sent", delivered: "delivered", read: "read", undelivered: "failed", failed: "failed" };
      const to = map[status];
      if (to && params.MessageSid) applyStatus(params.MessageSid, to, params.ErrorCode ? `#${params.ErrorCode}` : status);
      return new Response(null, { status: 204 });
    }
    if (params.From && typeof params.Body === "string") {
      if (isStop(params.Body)) inboundKeyword(params.From, "sms", "stop");
      else if (isStart(params.Body)) inboundKeyword(params.From, "sms", "start");
    }
    return TWIML();
  }

  // ---------- Infobip ----------
  const token = c.sms.webhookToken;
  if (token) { if (!safeEqual(url.searchParams.get("token") ?? "", token)) return new Response("Bad token", { status: 401 }); }
  else if (!c.dryRun) return new Response("SMS_WEBHOOK_TOKEN is not set", { status: 401 });
  let body: { results?: { messageId?: string; status?: { groupName?: string; description?: string }; from?: string; text?: string; cleanText?: string }[] };
  try { body = JSON.parse(raw); } catch { return new Response("Invalid JSON", { status: 400 }); }
  for (const r of body.results ?? []) {
    if (r.status?.groupName && r.messageId) {
      const g = r.status.groupName;
      if (g === "DELIVERED") applyStatus(r.messageId, "delivered");
      else if (g === "UNDELIVERABLE" || g === "EXPIRED" || g === "REJECTED") applyStatus(r.messageId, "failed", r.status.description ?? g);
    } else if (r.from) {
      const text = r.cleanText ?? r.text ?? "";
      if (isStop(text)) inboundKeyword(r.from, "sms", "stop");
      else if (isStart(text)) inboundKeyword(r.from, "sms", "start");
    }
  }
  return Response.json({ ok: true });
}
