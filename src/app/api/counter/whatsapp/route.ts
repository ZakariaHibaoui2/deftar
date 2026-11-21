import { connection } from "next/server";
import { waConfig } from "@/lib/counter/whatsapp-cloud";

/** GET → { available }: whether the WhatsApp photo receipt + PIN can be offered at sign-up (no secrets, no details). */
export async function GET() {
  await connection();
  return Response.json({ available: waConfig().mode !== "off" }, { headers: { "Cache-Control": "no-store" } });
}
