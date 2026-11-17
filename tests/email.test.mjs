import assert from "node:assert/strict";
import test from "node:test";
import { EMAIL_KINDS, moneyText, renderEmail } from "../src/lib/notify/email-templates.ts";

const BASE = "https://dafter.example";
const DATA = {
  name: "Salma", shop: "Hanout Al Baraka", amount: 86.5, balance: 312, wallet: 40, method: "qr", item: "Argan oil 250ml", price: 95,
  description: "Cold-pressed, from Essaouira", image: `${BASE}/api/items/i-1/image`, what: "card_added", detail: "VISA ••4242",
  ref: "purchase-ck-123", at: Date.UTC(2026, 10, 17, 12), lines: [{ name: "Milk 1L", qty: 2, price: 7 }, { name: "Bread", qty: 4, price: 1.5 }],
};

test("every account email renders in Darija, French and English", () => {
  assert.ok(EMAIL_KINDS.length >= 12);
  for (const kind of EMAIL_KINDS) for (const lang of ["ar", "fr", "en"]) {
    const m = renderEmail(kind, lang, DATA, BASE);
    assert.ok(m.subject.length > 3 && !/\{\w+\}/.test(m.subject), `${kind}/${lang} subject: ${m.subject}`);
    assert.ok(!/\{\w+\}/.test(m.html.replace(/<style>[\s\S]*?<\/style>/, "")), `${kind}/${lang} left a placeholder`);
    assert.match(m.html, lang === "ar" ? /<html lang="ar" dir="rtl"/ : new RegExp(`<html lang="${lang}" dir="ltr"`));
    assert.match(m.html, /name="color-scheme" content="light dark"/);
    assert.match(m.html, /prefers-color-scheme:dark/);
    assert.match(m.html, new RegExp(`${BASE}/email/mark.png`));
    assert.ok(m.text.length > 40 && !/<[a-z]/i.test(m.text), `${kind}/${lang} plain-text part`);
  }
});

test("receipts carry items, total, payment method and transaction id", () => {
  const m = renderEmail("purchase", "en", DATA, BASE);
  for (const s of ["Milk 1L", "×2", "Total", "20 DH", "Bank card (QR)", "purchase-ck-123", `${BASE}/c`]) assert.ok(m.html.includes(s), s);
});

test("user-supplied text is escaped", () => {
  const m = renderEmail("item_published", "en", { ...DATA, item: '<img src=x onerror="alert(1)">', description: "<script>x</script>" }, BASE);
  assert.ok(!m.html.includes("<script>x") && !m.html.includes('<img src=x'));
  assert.ok(m.html.includes("&lt;script&gt;"));
});

test("money is written with Latin digits in every language", () => {
  assert.equal(moneyText(1240.5, "en"), "1,240.50 DH");
  assert.equal(moneyText(1240.5, "fr"), "1 240,50 DH");
  assert.equal(moneyText(1240, "ar"), "1,240 درهم");
});
