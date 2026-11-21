// The WhatsApp bot's commands and answers: node --test tests/wa-bot.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { amt, balanceText, lastReceiptText, menu, NOT_LINKED, parseCommand, pendingText, when } from "../src/lib/counter/wa-bot.ts";

const type = (s) => parseCommand(s)?.type ?? null;

test("commands: numbers (Latin or Arabic digits) and words in Darija, French, English", () => {
  for (const s of ["4", "٤", "solde", "Mon crédit", "balance", "الكريدي", "شحال عليا", "kridi"]) assert.equal(type(s), "balance", s);
  for (const s of ["5", "٥", "reçu", "dernier reçu", "receipt", "last receipt", "الوصل", "آخر وصل"]) assert.equal(type(s), "receipt", s);
  for (const s of ["6", "pending", "en attente", "waiting", "شنو كيتسنا", "باقي"]) assert.equal(type(s), "pending", s);
  for (const s of ["0", "menu", "Salam", "السلام عليكم", "bonjour", "hi", "help"]) assert.equal(type(s), "menu", s);
  assert.deepEqual(parseCommand("2"), { type: "lang", lang: "fr" });
  assert.equal(type("4829"), "pin");
  for (const s of ["", "7", "ok merci", "👍", null, 42]) assert.equal(type(s), null, String(s));
});

test("amounts: درهم in Darija (never DH), DH otherwise; thousands and cents", () => {
  assert.equal(amt("ar", 2300), "2,300 درهم");
  assert.equal(amt("fr", 250.5), "250.50 DH");
  assert.equal(amt("en", 7), "7 DH");
  const local = (ts) => new Date(ts).toLocaleTimeString("en-GB", { timeZone: "Africa/Casablanca", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  assert.equal(when(Date.UTC(2026, 10, 21, 11, 5)), `21/11 ${local(Date.UTC(2026, 10, 21, 11, 5))}`, "Morocco time, from the time-zone database");
});

test("4 → per shop: what is owed or 'all clear'; total only with several shops; waiting hint", () => {
  const one = balanceText("en", [{ shop: "Hanout Si Ahmed", balance: 250.5, limit: 1000, waiting: 1 }], "Fatima");
  assert.equal(one, "📒 Your credit · Fatima\n\n🏪 Hanout Si Ahmed: you owe 250.50 DH (limit 1,000 DH)\n\n⏳ 1 item(s) waiting: send 6");
  const clear = balanceText("fr", [{ shop: "Hanout A", balance: 0, limit: 500, waiting: 0 }]);
  assert.match(clear, /Hanout A : à jour ✅ rien à payer/); assert.match(clear, /Vous êtes à jour/);
  const two = balanceText("ar", [{ shop: "A", balance: 100, limit: 500, waiting: 0 }, { shop: "B", balance: 0, limit: 300, waiting: 0 }]);
  assert.match(two, /🏪 A: عليك 100 درهم/); assert.match(two, /🏪 B: خالص ✅/); assert.match(two, /المجموع: 100 درهم/);
  assert.ok(!/DH|PIN|الكليان/.test(two), "Darija house rules");
  assert.match(balanceText("en", []), /No shop has opened/);
});

test("5 → the caption: shop, time, amount, items, status", () => {
  const at = Date.UTC(2026, 10, 21, 11, 5);
  const hm = when(at);
  assert.equal(lastReceiptText("en", { shop: "Hanout Test", amount: 250.5, at, status: "pending_elder_otp", items: 17 }), `🧾 Your last receipt\n🏪 Hanout Test · ${hm}\n250.50 DH · 17 items\nwaiting for the code at the shop ⏳`);
  assert.match(lastReceiptText("fr", { shop: "X", amount: 35, at, status: "signed", items: 1 }), /35 DH · 1 article\nconfirmé ✅/);
  assert.equal(lastReceiptText("ar", null), "ما كاين حتى وصل مازال.");
});

test("6 → everything waiting, newest first, with what to do", () => {
  const t = pendingText("en", [
    { kind: "signature", shop: "A", amount: 20, at: Date.UTC(2026, 10, 20, 9, 0) },
    { kind: "code", shop: "B", amount: 250.5, at: Date.UTC(2026, 10, 21, 11, 5) },
    { kind: "cash", shop: "A", amount: 100, at: Date.UTC(2026, 10, 19, 9, 0) },
  ]);
  const lines = t.split("\n");
  assert.equal(lines[0], "⏳ Waiting");
  assert.ok(lines[2].includes(`B · 250.50 DH · ${when(Date.UTC(2026, 10, 21, 11, 5))}`)); assert.match(lines[3], /give the code/);
  assert.match(lines[4], /A · 20 DH/); assert.match(lines[5], /signature/);
  assert.match(lines[6], /A · 100 DH/); assert.match(lines[7], /cash payment/);
  assert.equal(pendingText("fr", []), "✅ Rien en attente. Tout est en ordre.");
});

test("menu and 'not linked', in each language", () => {
  for (const l of ["ar", "fr", "en"]) { const m = menu(l, "Fatima"); assert.match(m, /Fatima/); for (const d of ["4️⃣", "5️⃣", "6️⃣", "0️⃣"]) assert.ok(m.includes(d)); assert.ok(NOT_LINKED[l].includes("4")); }
  assert.ok(!/PIN|DH|الكليان/.test(menu("ar")));
});
