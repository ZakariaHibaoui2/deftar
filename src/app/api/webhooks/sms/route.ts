import { applyStatus, inboundKeyword } from "@/lib/notify/service";
import { isStart, isStop } from "@/lib/notify/messages";
import { notifyConfig, safeEqual, verifyGatewaySignature, verifyTwilioSignature } from "@/lib/notify/providers";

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

  // ---------- Android SMS gateway (SMS Gateway for Android): signed JSON events ----------
  if (req.headers.get("x-signature") || /"event"\s*:\s*"sms:/.test(raw)) {
    const key = c.sms.gatewaySigningKey;
    if (key) { if (!verifyGatewaySignature(raw, req.headers.get("x-signature"), req.headers.get("x-timestamp"), key)) return new Response("Bad signature", { status: 401 }); }
    else if (!c.dryRun) return new Response("SMSGATE_SIGNING_KEY is not set", { status: 401 });
    let ev: { event?: string; payload?: { messageId?: string; message?: string; sender?: string; reason?: string } };
    try { ev = JSON.parse(raw); } catch { return new Response("Invalid JSON", { status: 400 }); }
    const pl = ev.payload ?? {};
    if (ev.event === "sms:received" && pl.sender) {
      const text = pl.message ?? "";
      if (isStop(text)) inboundKeyword(pl.sender, "sms", "stop");
      else if (isStart(text)) inboundKeyword(pl.sender, "sms", "start");
    } else if (pl.messageId && (ev.event === "sms:sent" || ev.event === "sms:delivered")) {
      applyStatus(pl.messageId, ev.event === "sms:sent" ? "sent" : "delivered");
    } else if (pl.messageId && (ev.event === "sms:failed" || ev.event === "sms:cancelled")) {
      applyStatus(pl.messageId, "failed", pl.reason ?? ev.event);
    }
    return Response.json({ ok: true });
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
