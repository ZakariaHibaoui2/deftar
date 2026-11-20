import { mail } from "@/lib/notify/hooks";
import { needPin, pinFresh } from "@/lib/auth/devices";
import { currentUser } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { mutate, toPublic } from "@/lib/auth/store";

/** POST {cardId} → removes one of the signed-in user's cards. */
export async function POST(req: Request) {
  const b = await body(req, "cards");
  if ("res" in b) return b.res;
  const { session, user } = await currentUser(req);
  if (!user) return fail("Please sign in", 401);
  if (!pinFresh(session)) return needPin();
  const gone = user.cards.find((c) => c.id === b.data.cardId);
  const out = await mutate((d) => {
    const u = d.users.find((x) => x.id === user.id);
    if (!u || !u.cards.some((c) => c.id === b.data.cardId)) return null;
    u.cards = u.cards.filter((c) => c.id !== b.data.cardId);
    return toPublic(u);
  });
  if (!out) return fail("Card not found", 404);
  if (gone) mail({ uid: user.id }, "security", { what: "card_removed", detail: `${gone.brand.toUpperCase()} ••${gone.last4}`, at: Date.now() }, `card_removed:${gone.id}`);
  return json({ ok: true, user: out });
}
