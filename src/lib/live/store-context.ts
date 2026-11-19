import "server-only";
import type { Session } from "@/lib/auth/session";
import { defaultStoreId, storeExists, storeOfOwner, storesOfCustomer } from "./server-store";

/** The shop id a request asked for (?store=… or the x-dafter-store header), unchecked. */
export function requestedStore(req: Request): string | null {
  return new URL(req.url).searchParams.get("store") || req.headers.get("x-dafter-store");
}

/**
 * Which shop a request is about: the one it asked for (if it exists), else the account's own shop,
 * else the first shop the customer belongs to, else the default shop. Authorization is checked separately.
 */
export async function storeForRequest(req: Request, s: Session | null): Promise<string | undefined> {
  // shop owners (and their admin console) are locked to their own shop
  if (s?.shop && !s.customerId) {
    const mine = await storeOfOwner(s.uid);
    if (mine) return mine;
  }
  const q = requestedStore(req);
  if (q && (await storeExists(q))) return q;
  const own = await storeOfOwner(s?.uid);
  if (own) return own;
  const mine = await storesOfCustomer(s?.customerId);
  if (mine.length) return mine[0].id;
  return defaultStoreId();
}

/** Shop-side screens: a shop owner always sees their own shop; admins and customers see the shop they asked for. */
export async function scopedStore(req: Request, s: Session | null): Promise<string | undefined> {
  if (s?.shop) {
    const own = await storeOfOwner(s.uid);
    if (own) return own;
  }
  return storeForRequest(req, s);
}
