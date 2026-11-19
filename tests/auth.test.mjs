// Unit tests for the pure auth helpers. Run: node --test tests/auth.test.mjs  (Node 24 strips TS types)
import assert from "node:assert/strict";
import test from "node:test";
import {
  CODE_MAX_ATTEMPTS, CODE_TTL_MS, canSend, checkCode, createCodeRecord, detectBrand, generateCode, hashPin,
  luhn, maskEmail, maskPhone, normalizeEmail, normalizePhone, receiptCode, signToken, validateCard, verifyPin, verifyToken,
} from "../src/lib/auth/core.ts";

const NOW = Date.UTC(2026, 10, 12, 10, 0, 0);

test("Luhn accepts valid numbers and rejects typos", () => {
  for (const n of ["4242424242424242", "5555555555554444", "2223003122003222", "378282246310005", "6011111111111117"]) assert.ok(luhn(n), n);
  for (const n of ["4242424242424241", "1234567812345678", "", "42a2"]) assert.ok(!luhn(n), n);
});

test("brand detection", () => {
  assert.equal(detectBrand("4242424242424242"), "visa");
  assert.equal(detectBrand("5105105105105100"), "mastercard");
  assert.equal(detectBrand("5555555555554444"), "mastercard");
  assert.equal(detectBrand("2221000000000009"), "mastercard");
  assert.equal(detectBrand("2720990000000000"), "mastercard");
  assert.equal(detectBrand("2721000000000000"), "other");
  assert.equal(detectBrand("5600000000000000"), "other");
  assert.equal(detectBrand("6011111111111117"), "cmi"); // demo CMI presentation convention
  assert.equal(detectBrand("9000000000000000"), "cmi");
  assert.equal(detectBrand("378282246310005"), "other");
});

test("card validation never keeps the full number and checks expiry, cvc, holder", () => {
  const ok = validateCard({ number: "4242 4242 4242 4242", exp: "12/28", cvc: "123", holder: "  Fatima  Zahra " }, NOW);
  assert.deepEqual(ok, { ok: true, brand: "visa", last4: "4242", exp: "12/28", holder: "Fatima Zahra" });
  assert.equal(validateCard({ number: "4242424242424242", exp: "11/26", cvc: "123", holder: "AB" }, NOW).ok, true); // current month is valid
  assert.equal(validateCard({ number: "4242424242424242", exp: "10/26", cvc: "123", holder: "AB" }, NOW).ok, false);
  assert.equal(validateCard({ number: "4242424242424242", exp: "13/28", cvc: "123", holder: "AB" }, NOW).ok, false);
  assert.equal(validateCard({ number: "4242424242424241", exp: "12/28", cvc: "123", holder: "AB" }, NOW).ok, false);
  assert.equal(validateCard({ number: "424242424242", exp: "12/28", cvc: "123", holder: "AB" }, NOW).ok, false);
  assert.equal(validateCard({ number: "4242424242424242", exp: "12/28", cvc: "12", holder: "AB" }, NOW).ok, false);
  assert.equal(validateCard({ number: "4242424242424242", exp: "12/28", cvc: "123", holder: "A" }, NOW).ok, false);
});

test("Moroccan phone normalisation to E.164", () => {
  for (const [input, out] of [
    ["0612345678", "+212612345678"], ["07 12 34 56 78", "+212712345678"], ["+212 6 12 34 56 78", "+212612345678"],
    ["00212712345678", "+212712345678"], ["+212-0612345678", "+212612345678"], ["(06) 12.34.56.78", "+212612345678"],
    // every way people type Moroccan mobiles, 06 and 07 alike
    ["+212712345678", "+212712345678"], ["+212 7 12 34 56 78", "+212712345678"], ["212712345678", "+212712345678"],
    ["712345678", "+212712345678"], ["7 12 34 56 78", "+212712345678"], ["0712345678", "+212712345678"],
    ["+212 (0)7 12 34 56 78", "+212712345678"], ["07-12-34-56-78", "+212712345678"], ["٠٧١٢٣٤٥٦٧٨", "+212712345678"],
    ["612345678", "+212612345678"], ["00212 6 12 34 56 78", "+212612345678"], ["٠٦١٢٣٤٥٦٧٨", "+212612345678"],
  ]) assert.equal(normalizePhone(input), out, input);
  // landlines (05), 08 numbers and foreign numbers are not mobiles
  for (const bad of ["0522123456", "0812345678", "+212 5 22 12 34 56", "+2126123456"]) assert.equal(normalizePhone(bad), null, bad);
  for (const bad of ["0512345678", "061234567", "06123456789", "+33612345678", "abc", "", "06+12345678", null, 612345678]) assert.equal(normalizePhone(bad), null, String(bad));
});

test("email normalisation and masking", () => {
  assert.equal(normalizeEmail("  Fatima.Z@Example.MA "), "fatima.z@example.ma");
  for (const bad of ["fatima", "a@b", "a@@b.ma", "a..b@x.ma", ".a@x.ma", "a b@x.ma", 42]) assert.equal(normalizeEmail(bad), null, String(bad));
  assert.equal(maskEmail("fatima@example.ma"), "fa••••@example.ma");
  assert.equal(maskPhone("+212612345647"), "+212 6•• •• 47");
});

test("one-time codes: 6 digits, hashed, single record per send", () => {
  for (let i = 0; i < 50; i++) assert.match(generateCode(), /^\d{6}$/);
  const rec = createCodeRecord("123456", NOW);
  assert.ok(!JSON.stringify(rec).includes("123456"));
  assert.equal(rec.expiresAt, NOW + CODE_TTL_MS);
  assert.deepEqual(checkCode(rec, "123456", NOW + 1000), { ok: true });
});

test("one-time codes expire after 5 minutes", () => {
  const rec = createCodeRecord("123456", NOW);
  const r = checkCode(rec, "123456", NOW + CODE_TTL_MS);
  assert.equal(r.ok, false);
  assert.equal(r.spent, true);
});

test("one-time codes allow at most 5 attempts", () => {
  const rec = createCodeRecord("123456", NOW);
  for (let i = 1; i < CODE_MAX_ATTEMPTS; i++) {
    const r = checkCode(rec, "000000", NOW);
    assert.equal(r.ok, false);
    assert.equal(r.spent, false);
  }
  const last = checkCode(rec, "000000", NOW);
  assert.equal(last.spent, true);
  // even the right code is refused once attempts are used up
  assert.equal(checkCode(rec, "123456", NOW).ok, false);
  assert.equal(checkCode(null, "123456", NOW).ok, false);
});

test("send throttling: 30 s between sends, 6 per hour", () => {
  assert.equal(canSend([], NOW).ok, true);
  assert.equal(canSend([NOW - 10_000], NOW).ok, false);
  assert.equal(canSend([NOW - 31_000], NOW).ok, true);
  const six = Array.from({ length: 6 }, (_, i) => NOW - 3000_000 + i * 60_000);
  assert.equal(canSend(six, NOW).ok, false);
  assert.equal(canSend(six.slice(1), NOW).ok, true);
});

test("signed tokens round-trip and detect tampering and expiry", () => {
  const secret = "s".repeat(32);
  const t = signToken({ customerId: "c-fatima", shop: true, exp: NOW + 1000 }, secret);
  assert.deepEqual(verifyToken(t, secret, NOW), { customerId: "c-fatima", shop: true, exp: NOW + 1000 });
  assert.equal(verifyToken(t, secret, NOW + 1000), null, "expired");
  assert.equal(verifyToken(t, "x".repeat(32), NOW), null, "wrong secret");
  const [body, sig] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ customerId: "c-fatima", shop: true, admin: true, exp: NOW + 1000 })).toString("base64url");
  assert.equal(verifyToken(`${forged}.${sig}`, secret, NOW), null, "payload swap");
  assert.equal(verifyToken(`${body}.${sig.slice(0, -2)}AA`, secret, NOW), null, "signature edit");
  for (const junk of ["", "abc", "a.b.c", null, 5]) assert.equal(verifyToken(junk, secret, NOW), null);
});

test("PIN hashing uses a per-user salt and verifies correctly", () => {
  const a = hashPin("1234");
  const b = hashPin("1234");
  assert.notEqual(a.salt, b.salt);
  assert.notEqual(a.hash, b.hash);
  assert.ok(verifyPin("1234", a.hash, a.salt));
  assert.ok(!verifyPin("1235", a.hash, a.salt));
  assert.ok(!verifyPin("12345", a.hash, a.salt));
  assert.ok(!verifyPin(1234, a.hash, a.salt));
});

test("receipt code matches the UI algorithm", () => {
  assert.match(receiptCode({ id: "s-1", amount: 214, customerId: "c-fatima" }), /^[0-9A-Z]{7}$/);
  assert.equal(receiptCode({ id: "s-1", amount: 214, customerId: "c-fatima" }), receiptCode({ id: "s-1", amount: 214, customerId: "c-fatima" }));
});
