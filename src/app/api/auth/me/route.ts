import { connection } from "next/server";
import { currentUser } from "@/lib/auth/flows";
import { json } from "@/lib/auth/http";
import { toPublic } from "@/lib/auth/store";
import { storeOwnerUid } from "@/lib/live/server-store";

export async function GET(req: Request) {
  await connection();
  const { session, user } = await currentUser(req);
  return json({
    ok: true,
    user: user ? toPublic(user) : null,
    customerId: session?.customerId ?? null,
    shop: !!session?.shop,
    admin: !!session?.admin,
    /** the shop has been opened by its owner */
    storeOpen: !!(await storeOwnerUid()),
  });
}
