import { connection } from "next/server";
import { getSession } from "@/lib/auth/session";
import { json } from "@/lib/auth/http";
import { listStores, storesOfCustomer } from "@/lib/live/server-store";

/** GET → every open shop (name, city), and for a signed-in customer the shops they belong to with their balance in each. */
export async function GET(req: Request) {
  await connection();
  const s = await getSession(req);
  const mine = await storesOfCustomer(s?.customerId);
  const joined = new Set(mine.map((m) => m.id));
  return json({ ok: true, mine, all: (await listStores()).map((x) => ({ ...x, joined: joined.has(x.id) })) });
}
