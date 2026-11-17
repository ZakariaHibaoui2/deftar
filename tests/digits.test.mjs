import assert from "node:assert/strict";
import test from "node:test";
import { digitsOnly, latinDigits, parseAmount } from "../src/lib/digits.ts";
import { normalizePhone } from "../src/lib/auth/core.ts";

test("Arabic-keyboard digits are read as numbers", () => {
  assert.equal(latinDigits("٨٦٫٥"), "86.5");
  assert.equal(latinDigits("۱۲۳"), "123");
  assert.equal(parseAmount("٨٦"), 86);
  assert.equal(parseAmount("١٢٫٥"), 12.5);
  assert.equal(parseAmount("12,5"), 12.5);
  assert.equal(parseAmount("1,250.50"), 1250.5);
  assert.equal(parseAmount("1 250,50"), 1250.5);
  assert.ok(Number.isNaN(parseAmount("abc")));
  assert.equal(digitsOnly("١٢٣٤"), "1234");
});

test("phone numbers typed with Arabic digits are accepted", () => {
  assert.equal(normalizePhone("٠٦١٢٣٤٥٦٧٨"), "+212612345678");
  assert.equal(normalizePhone("0612345678"), "+212612345678");
});

test("a number typed after the +212 prefix (no leading 0) is accepted", () => {
  assert.equal(normalizePhone("6 12 34 56 78"), "+212612345678");
  assert.equal(normalizePhone("700112233"), "+212700112233");
  assert.equal(normalizePhone("512345678"), null);
});
