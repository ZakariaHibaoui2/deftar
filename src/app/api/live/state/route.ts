import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { snapshot } from "@/lib/live/server-store";
import { storeForRequest } from "@/lib/live/store-context";

/** One shop's live state (?store=…; defaults to the account's own shop, else their first shop, else the first shop). */
export async function GET(req: Request) {
  await connection();
  const storeId = await storeForRequest(req, await getSession(req));
  return Response.json({ ...(await snapshot(storeId)), storeId: storeId ?? null }, { headers: { "Cache-Control": "no-store" } });
}
