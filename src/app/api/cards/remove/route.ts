import { currentUser } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { mutate, toPublic } from "@/lib/auth/store";

/** POST {cardId} → removes one of the signed-in user's cards. */
export async function POST(req: Request) {
  const b = await body(req, "cards");
  if ("res" in b) return b.res;
  const { user } = await currentUser(req);
  if (!user) return fail("Please sign in", 401);
  const out = await mutate((d) => {
    const u = d.users.find((x) => x.id === user.id);
    if (!u || !u.cards.some((c) => c.id === b.data.cardId)) return null;
    u.cards = u.cards.filter((c) => c.id !== b.data.cardId);
    return toPublic(u);
  });
  if (!out) return fail("Card not found", 404);
  return json({ ok: true, user: out });
}
