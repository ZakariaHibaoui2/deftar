// Darija house rules for every Arabic string in src/lib/i18n/dict-*.ts.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";

const entries = [];
for (const f of readdirSync("src/lib/i18n").filter((f) => f.startsWith("dict-"))) {
  const src = readFileSync("src/lib/i18n/" + f, "utf8");
  const re = /^\s*("(?:[^"\\]|\\.)*")\s*:\s*\{\s*"?ar"?\s*:\s*("(?:[^"\\]|\\.)*")/gm;
  for (const m of src.matchAll(re)) entries.push([f, JSON.parse(m[1]), JSON.parse(m[2])]);
}

const RULES = [
  [/PIN/, "say الكود السري, not PIN"],
  [/(^|[^A-Za-z])DH([^A-Za-z]|$)/, "write درهم, not DH"],
  [/تليفون/, "spell تيليفون"],
  [/صايب|يصايب|نصايبو/, "use صاوب"],
  [/(^|\s)اختار/, "use the Darija imperative ختار"],
  [/الكليان/, "say الزبناء"],
  [/فالإنتظار/, "spell فالانتظار"],
  [/\d(kg|g)\b/, "write كيلو / غرام"],
  [/(^|\s)(تمّ|إلغاء)[!.]?$/, "Standard Arabic button word, use Darija (صافي / لغي)"],
  [/(^|\s)نتا(\s|$)/, "avoid gendered نتا in UI text"],
];

test("Arabic strings follow the Darija house rules", () => {
  const bad = [];
  for (const [f, key, ar] of entries)
    for (const [re, why] of RULES) if (re.test(ar)) bad.push(`${f}: "${key}" → "${ar}" (${why})`);
  assert.deepEqual(bad, []);
});

test("no English key is translated twice with different Arabic", () => {
  const seen = new Map(), clash = [];
  for (const [f, key, ar] of entries) {
    if (seen.has(key) && seen.get(key)[1] !== ar) clash.push(`"${key}": ${seen.get(key)[0]} "${seen.get(key)[1]}" vs ${f} "${ar}"`);
    else seen.set(key, [f, ar]);
  }
  assert.deepEqual(clash, []);
});
