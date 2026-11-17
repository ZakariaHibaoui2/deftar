import { mail } from "@/lib/notify/hooks";
import { checkCode, randomId } from "@/lib/auth/core";
import { currentUser } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { mutate, toPublic, type Card, type PublicUser } from "@/lib/auth/store";

type Out = { error: string } | { card: Card; user: PublicUser };

/** POST {pendingId, code} → adds the pending card to the signed-in user. */
export async function POST(req: Request) {
  const b = await body(req, "cards");
  if ("res" in b) return b.res;
  const { user } = await currentUser(req);
  if (!user) return fail("Please sign in", 401);
  const out = await mutate((d, now): Out => {
    const p = d.pendingCards.find((x) => x.id === b.data.pendingId && x.uid === user.id);
    if (!p) return { error: "This card request expired. Start again." };
    const res = checkCode(p.code, b.data.code, now);
    if (!res.ok) {
      if (res.spent) d.pendingCards = d.pendingCards.filter((x) => x.id !== p.id);
      return { error: res.error };
    }
    d.pendingCards = d.pendingCards.filter((x) => x.id !== p.id);
    const u = d.users.find((x) => x.id === user.id);
    if (!u) return { error: "Please sign in" };
    const card: Card = { id: randomId("card-"), brand: p.brand, last4: p.last4, exp: p.exp, holder: p.holder, addedAt: now };
    u.cards.push(card);
    return { card, user: toPublic(u) };
  });
  if ("error" in out) return fail(out.error, 401);
  mail({ uid: user.id }, "security", { what: "card_added", detail: `${out.card.brand.toUpperCase()} ••${out.card.last4}`, at: Date.now() }, `card_added:${out.card.id}`);
  return json({ ok: true, card: out.card, user: out.user });
}
