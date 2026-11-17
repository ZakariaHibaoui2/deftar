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
const cases = [["welcome", "ar"], ["purchase", "fr"], ["purchase", "ar"], ["credit_added", "en"], ["security", "en"], ["item_published", "fr"]];
for (const [kind, lang] of cases) {
  const m = renderEmail(kind, lang, data, base);
  writeFileSync(path.resolve(out, `${kind}-${lang}.html`), m.html);
  console.log(`${kind}-${lang}	${m.subject}`);
}
