import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { handleWaInbound } from "@/lib/elder/service";

/**
 * POST {from, text} → {reply}: one message someone sent to the linked Deftar WhatsApp number, forwarded by the
 * gateway (services/wa-gateway) with its token. The gateway sends `reply` back, if there is one.
 * Only numbers Deftar already wrote to get an answer (the language choice 1/2/3, or "give the code to the shop").
 */
export async function POST(req: Request) {
  await connection();
  const token = process.env.WHATSAPP_GATEWAY_TOKEN || "";
  const h = req.headers.get("authorization") || "";
  const a = Buffer.from(h.startsWith("Bearer ") ? h.slice(7) : "");
  const b = Buffer.from(token);
  if (token.length < 24 || a.length !== b.length || !timingSafeEqual(a, b)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  let body: { from?: unknown; text?: unknown };
  try { body = await req.json(); } catch { return Response.json({ ok: false, error: "bad json" }, { status: 400 }); }
  const r = handleWaInbound(body.from, typeof body.text === "string" ? body.text.slice(0, 500) : "");
  return Response.json({ ok: true, reply: r.reply, ...(r.lang ? { lang: r.lang } : {}) }, { headers: { "Cache-Control": "no-store" } });
}
