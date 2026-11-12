import { connection } from "next/server";
import { snapshot } from "@/lib/live/server-store";

export async function GET() {
  await connection();
  return Response.json(await snapshot(), { headers: { "Cache-Control": "no-store" } });
}
