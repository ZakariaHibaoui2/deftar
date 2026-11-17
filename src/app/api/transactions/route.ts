import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { snapshot } from "@/lib/live/server-store";
import { readDatabase } from "@/lib/live/database";

export async function GET(req: Request) {
  await connection();
  const session = await getSession(req);
  if (!session?.admin && !session?.shop) return Response.json({ ok: false, error: "Please sign in" }, { status: 401 });
  await snapshot();
  return Response.json({ ok: true, ...readDatabase() }, { headers: { "Cache-Control": "no-store" } });
}
