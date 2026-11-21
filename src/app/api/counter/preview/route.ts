import { connection } from "next/server";
import { previewImage } from "@/lib/elder/service";

/**
 * GET ?k=<key>&t=<signed token> → the WhatsApp visual receipt exactly as it would be sent, in mock mode only
 * (WHATSAPP_MODE=mock: the demo / test viewer). The link is signed and expires with the code; nothing is listed.
 */
export async function GET(req: Request) {
  await connection();
  const u = new URL(req.url);
  const k = u.searchParams.get("k") ?? "";
  const t = u.searchParams.get("t") ?? "";
  if (!k || k.length > 200 || !t || t.length > 2000) return new Response("Not found", { status: 404 });
  const png = await previewImage(k, t);
  if (!png) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
