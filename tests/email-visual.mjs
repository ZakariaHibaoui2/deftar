// Renders account emails and screenshots them like Gmail would show them:
// desktop (680px) and phone (375px), light, dark (prefers-color-scheme), and Gmail-Android style forced inversion.
// node tests/email-visual.mjs → tests/shots/email/*.html, then python -X utf8 tests/email-visual.py → screenshots
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { renderEmail } from "../src/lib/notify/email-templates.ts";

const out = "tests/shots/email";
mkdirSync(out, { recursive: true });
const base = pathToFileURL(path.resolve("public")).href; // logo from public/email/mark.png
const data = {
  name: "Salma", shop: "Hanout Al Baraka", amount: 86.5, balance: 312, method: "qr", ref: "purchase-ck-7f3a", at: Date.UTC(2026, 10, 17, 12, 30),
  lines: [{ name: "Milk 1L", qty: 2, price: 7 }, { name: "Olive oil 1L", qty: 1, price: 72.5 }], item: "Argan oil 250ml", price: 95,
  description: "Cold-pressed, from Essaouira.", what: "signin", detail: "SMS code",
};
// the welcome email only carries the confirmed account details; the payment request links to its basket
const per = {
  login_code: { code: "482913" },
  welcome: { name: "Salma Bennani", account: { contact: "salma@example.test", contactKind: "email", role: "customer", lang: "fr", since: Date.UTC(2026, 10, 18, 9, 5) } },
  payment_request: { shop: "Hanout Al Baraka", amount: 8.5, lines: [{ name: "Bread", qty: 1, price: 1.5 }, { name: "Milk 1L", qty: 1, price: 7 }], link: "/pay/abc123", at: Date.UTC(2026, 10, 19, 17, 22) },
};
const cases = [["login_code", "fr"], ["login_code", "ar"], ["welcome", "fr"], ["payment_request", "ar"], ["payment_request", "en"], ["welcome", "ar"], ["purchase", "fr"], ["purchase", "ar"], ["credit_added", "en"], ["security", "en"], ["item_published", "fr"]];
for (const [kind, lang] of cases) {
  const m = renderEmail(kind, lang, per[kind] ?? data, base);
  writeFileSync(path.resolve(out, `${kind}-${lang}.html`), m.html);
  console.log(`${kind}-${lang}	${m.subject}`);
}
