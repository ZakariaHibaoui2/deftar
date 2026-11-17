import { connection } from "next/server";
import { applyStatus, inboundKeyword } from "@/lib/notify/service";
import { isStart, isStop } from "@/lib/notify/messages";
import { notifyConfig, safeEqual, verifyMetaSignature, WA_UNREACHABLE } from "@/lib/notify/providers";

/** Meta's one-time check when you register the webhook URL: echo hub.challenge if the verify token matches. */
export async function GET(req: Request) {
  await connection();
  const u = new URL(req.url);
  const token = notifyConfig().wa.verifyToken;
  if (u.searchParams.get("hub.mode") === "subscribe" && token && safeEqual(u.searchParams.get("hub.verify_token") ?? "", token)) {
    return new Response(u.searchParams.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

type Status = { id: string; status: string; errors?: { code?: number; title?: string; message?: string }[] };
type Inbound = { from: string; type: string; text?: { body?: string }; button?: { text?: string; payload?: string }; interactive?: { button_reply?: { title?: string } } };

/** Delivery statuses (sent/delivered/read/failed) and customer replies. Signed by Meta with the app secret. */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 256_000) return new Response("Too large", { status: 413 });
  const c = notifyConfig();
  if (c.wa.appSecret) {
    if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"), c.wa.appSecret)) return new Response("Bad signature", { status: 401 });
  } else if (!c.dryRun) {
    return new Response("WHATSAPP_APP_SECRET is not set", { status: 401 });
  }
  let payload: { entry?: { changes?: { value?: { statuses?: Status[]; messages?: Inbound[] } }[] }[] };
  try { payload = JSON.parse(raw); } catch { return new Response("Invalid JSON", { status: 400 }); }

  let statuses = 0, stops = 0, starts = 0;
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const st of change.value?.statuses ?? []) {
        const err = st.errors?.[0];
        if (st.status === "failed") applyStatus(st.id, "failed", err ? `#${err.code} ${err.title ?? err.message ?? ""}`.trim() : "failed", WA_UNREACHABLE.has(Number(err?.code)));
        else if (st.status === "sent" || st.status === "delivered" || st.status === "read") applyStatus(st.id, st.status);
        statuses++;
      }
      for (const m of change.value?.messages ?? []) {
        const text = m.text?.body ?? m.button?.text ?? m.button?.payload ?? m.interactive?.button_reply?.title ?? "";
        if (isStop(text)) { inboundKeyword(m.from, "whatsapp", "stop"); stops++; }
        else if (isStart(text)) { inboundKeyword(m.from, "whatsapp", "start"); starts++; }
      }
    }
  }
  // Meta retries anything that isn't a 200, so always acknowledge a well-formed payload
  return Response.json({ ok: true, statuses, stops, starts });
}
