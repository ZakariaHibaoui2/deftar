// Product names on the WhatsApp receipt, in the customer's language: node --test tests/local-name.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { localItemName } from "../src/lib/items/local-name.ts";

// a stand-in for the app's dictionary (src/lib/i18n): catalog names only
const DICT = { "Milk 1L": { ar: "حليب 1L", fr: "Lait 1L" }, "Bread": { ar: "الخبز", fr: "Pain" } };
const tr = (lang, s) => (lang !== "en" && DICT[s] ? DICT[s][lang] : s);
const name = (lang, s) => localItemName(lang, s, tr);

test("catalog names: the app's own translation", () => {
  assert.equal(name("ar", "Milk 1L"), "حليب 1L");
  assert.equal(name("fr", "Bread"), "Pain");
  assert.equal(name("en", "Milk 1L"), "Milk 1L");
});

test("a typed product word + size: translated, the size kept (Darija units in Arabic)", () => {
  assert.equal(name("ar", "Sugar 1kg"), "سكر 1 كيلو");
  assert.equal(name("fr", "Sugar 1kg"), "Sucre 1kg");
  assert.equal(name("en", "skar 1kg"), "Sugar 1kg");
  assert.equal(name("en", "Huile d'olive 1L"), "Olive oil 1L");
  assert.equal(name("ar", "Coffee 250 g"), "قهوة 250 غرام");
  assert.equal(name("fr", "Yogurt"), "Yaourt");
  assert.equal(name("en", "Oeufs x6"), "Eggs ×6");
  assert.equal(name("fr", "Eggs"), "Œufs", "a plural ending is part of the word");
  assert.equal(name("en", "حليب"), "Milk");
  assert.equal(name("fr", "أتاي"), "Thé");
});

test("anything more specific stays exactly as the shop typed it", () => {
  for (const s of ["Pain complet", "Harcha maison", "Lait de coco", "Msemen", "Gâteau d'anniversaire 1kg", "7up 1L"])
    for (const l of ["ar", "fr", "en"]) assert.equal(name(l, s), s, `${l}: ${s}`);
  assert.equal(name("ar", "  "), "");
});
