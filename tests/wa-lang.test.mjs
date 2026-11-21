// The WhatsApp bot's language question and answers: node --test tests/wa-lang.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { LANG_PROMPT, looksLikePin, parseLangChoice, pinCaption } from "../src/lib/counter/wa-lang.ts";

test("the choice: digits (Latin or Arabic), language names in any of the three languages", () => {
  for (const s of ["1", " 1 ", "١", "۱", "العربية", "عربية", "Darija", "arabe", "Arabic please", "1."]) assert.equal(parseLangChoice(s), "ar", s);
  for (const s of ["2", "٢", "Français", "francais", "FR", "french", "الفرنسية"]) assert.equal(parseLangChoice(s), "fr", s);
  for (const s of ["3", "٣", "English", "anglais", "EN", "الإنجليزية", "انجليزية"]) assert.equal(parseLangChoice(s), "en", s);
  for (const s of ["", "4", "1234", "salam", "شكرا", "hello there", 3, null, "x".repeat(80)]) assert.equal(parseLangChoice(s), null, String(s));
});

test("a 4-digit code sent to the bot is recognised (spaces, Arabic digits)", () => {
  for (const s of ["1234", "12 34", "١٢٣٤", " 0042 "]) assert.equal(looksLikePin(s), true, s);
  for (const s of ["123", "12345", "1", "abcd", "12a4"]) assert.equal(looksLikePin(s), false, s);
});

test("the question offers all three languages, numbered 1-2-3", () => {
  assert.match(LANG_PROMPT, /1️⃣\s+العربية/); assert.match(LANG_PROMPT, /2️⃣\s+Français/); assert.match(LANG_PROMPT, /3️⃣\s+English/);
  assert.ok(!/الكليان|PIN|DH/.test(LANG_PROMPT.split("\n").filter((l) => /[؀-ۿ]/.test(l)).join(" ")), "Darija house rules");
});

test("the photo caption, per language (no \"PIN\" in Darija)", () => {
  assert.equal(pinCaption("4829"), "Deftar PIN: 4829");
  assert.equal(pinCaption("4829", "fr"), "Deftar · code : 4829");
  assert.equal(pinCaption("4829", "ar"), "دفتر · الكود: 4829");
  for (const l of ["ar", "fr", "en"]) assert.ok(pinCaption("0042", l).endsWith("0042"), "the 4 digits come last");
});
