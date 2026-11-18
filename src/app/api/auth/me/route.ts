import { connection } from "next/server";
import { currentUser } from "@/lib/auth/flows";
import { json } from "@/lib/auth/http";
import { toPublic } from "@/lib/auth/store";
import { listStores, storeOfOwner, storesOfCustomer } from "@/lib/live/server-store";

export async function GET(req: Request) {
  await connection();
  const { session, user } = await currentUser(req);
  const ownStore = await storeOfOwner(session?.uid);
  return json({
    ok: true,
    user: user ? toPublic(user) : null,
    customerId: session?.customerId ?? null,
    shop: !!session?.shop,
    admin: !!session?.admin,
    /** the shop this account owns (shop owners) */
    ownStore: ownStore ?? null,
    /** shops where this customer has a karné, with the balance in each */
    stores: await storesOfCustomer(session?.customerId),
    /** at least one shop is open (kept for older screens) */
    storeOpen: (await listStores()).length > 0,
  });
}
