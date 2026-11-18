import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { snapshot } from "@/lib/live/server-store";
import { scopedStore } from "@/lib/live/store-context";
import { readDatabase } from "@/lib/live/database";

export async function GET(req: Request) {
  await connection();
  const session = await getSession(req);
  if (!session?.admin && !session?.shop) return Response.json({ ok: false, error: "Please sign in" }, { status: 401 });
  const storeId = await scopedStore(req, session);
  await snapshot(storeId);
  return Response.json({ ok: true, storeId: storeId ?? null, ...readDatabase(storeId) }, { headers: { "Cache-Control": "no-store" } });
}
