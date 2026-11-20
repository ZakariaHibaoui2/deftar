import { canSend, createCodeRecord, generateCode, randomId, validateCard } from "@/lib/auth/core";
import { needPin, pinFresh } from "@/lib/auth/devices";
import { bankSms } from "@/lib/auth/delivery";
import { currentUser } from "@/lib/auth/flows";
import { body, fail, json } from "@/lib/auth/http";
import { mutate } from "@/lib/auth/store";

const MAX_CARDS = 5;

/** POST {number, exp, cvc, holder} → validates, sends a simulated bank SMS code. Never stores the number or CVC. */
export async function POST(req: Request) {
  const b = await body(req, "cards");
  if ("res" in b) return b.res;
  const { session, user } = await currentUser(req);
  if (!user) return fail("Please sign in", 401);
  if (!pinFresh(session)) return needPin();
  if (!user.phone || !user.phoneVerified) return fail("Add and verify your phone number first, your bank sends the code there", 403);
  const card = validateCard(b.data, Date.now());
  if (!card.ok) return fail(card.error);
  if (user.cards.length >= MAX_CARDS) return fail(`You can keep up to ${MAX_CARDS} cards`);
  if (user.cards.some((c) => c.last4 === card.last4 && c.exp === card.exp && c.brand === card.brand)) return fail("This card is already on your account", 409);

  const phone = user.phone;
  const code = generateCode();
  const pendingId = randomId("pc-", 9);
  const gate = await mutate((d, now) => {
    const sendKey = `bank:${phone}`;
    const ok = canSend(d.sends[sendKey] ?? [], now);
    if (!ok.ok) return ok;
    d.sends[sendKey] = [...(d.sends[sendKey] ?? []), now];
    d.pendingCards = d.pendingCards.filter((p) => p.uid !== user.id); // one pending card at a time
    d.pendingCards.push({ id: pendingId, uid: user.id, brand: card.brand, last4: card.last4, exp: card.exp, holder: card.holder, code: createCodeRecord(code, now), createdAt: now });
    return { ok: true as const };
  });
  if (!gate.ok) return fail(gate.error, 429, { retryAfter: gate.retryAfter });
  return json({ ok: true, pendingId, preview: bankSms(phone, card.last4, code), brand: card.brand, last4: card.last4 });
}
