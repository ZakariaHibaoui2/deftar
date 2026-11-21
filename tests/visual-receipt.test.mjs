// The WhatsApp visual receipt card (src/lib/counter/visual-receipt.ts): node --test tests/visual-receipt.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { CARD_H, CARD_W, cardsFor, dh, MAX_CARDS, renderVisualReceipt } from "../src/lib/counter/visual-receipt.ts";
import { FALLBACK_PHOTO, photoSlugFor, PRODUCT_PHOTOS } from "../src/lib/items/photos.ts";

const L = (name, qty, price) => ({ name, qty, price });
const total = (ls) => ls.reduce((a, l) => a + l.qty * l.price, 0);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function check(png) {
  assert.ok(Buffer.isBuffer(png));
  assert.deepEqual(png.subarray(0, 8), PNG, "a real PNG");
  assert.ok(png.length < 5 * 1024 * 1024, "under WhatsApp's 5 MB image limit");
  const m = await sharp(png).metadata();
  assert.equal(m.format, "png");
  assert.equal(m.width, CARD_W); assert.ok(m.height >= CARD_H, `height ${m.height}`);
  assert.equal(m.depth, "uchar", "8-bit channels");
  assert.ok(m.channels === 3 || m.channels === 4, "RGB / RGBA");
  return m;
}
/** Average colour of a box (to prove photos and the total strip were really drawn). */
async function avg(png, left, top, width, height) {
  const { data, info } = await sharp(png).extract({ left, top, width, height }).raw().toBuffer({ resolveWithObject: true });
  const c = [0, 0, 0];
  for (let i = 0; i < data.length; i += info.channels) for (let k = 0; k < 3; k++) c[k] += data[i + k];
  const n = data.length / info.channels;
  return c.map((v) => v / n);
}

test("1 item: a valid PNG (1200 wide) with the photo, the price and the total", async () => {
  const lines = [L("Tea 200g", 1, 15)];
  const png = await renderVisualReceipt({ shop: "Hanout Si Ahmed", lines, total: total(lines) });
  await check(png);
  // the bottom strip is saffron (the total badge)
  const H = (await sharp(png).metadata()).height;
  const [r, g, b] = await avg(png, 600, H - 92, 150, 30);
  assert.ok(r > 200 && g > 130 && b < 90, `total strip is saffron (${r | 0},${g | 0},${b | 0})`);
  // the centre card holds a real photo: not the flat card colour
  const [pr, pg, pb] = await avg(png, CARD_W / 2 - 60, 380, 120, 80);
  assert.ok(Math.abs(pr - 0x1d) + Math.abs(pg - 0x1b) + Math.abs(pb - 0x52) > 30, "the product photo is composited");
});

test("3 items with quantities: one card each, side by side", async () => {
  const lines = [L("Milk 1L", 2, 7), L("Bread", 4, 1.5), L("Atay", 1, 15)];
  assert.deepEqual(cardsFor(lines), { shown: lines, more: 0 });
  const png = await renderVisualReceipt({ shop: "Hanout Si Ahmed", lines, total: total(lines) });
  await check(png);
});

test("long baskets: every product is drawn (rows of 5, the image grows); only above 40 a \"+N\" card", async () => {
  const lines = [L("Milk 1L", 2, 7), L("Bread", 4, 1.5), L("Tea 200g", 1, 15), L("Sugar 2kg", 1, 14), L("Olive oil 1L", 1, 72.5), L("Eggs ×6", 1, 9), L("Flour 5kg", 1, 30), L("Rice 1kg", 2, 12), L("Couscous 1kg", 1, 14), L("Coffee 250g", 1, 28)];
  assert.deepEqual(cardsFor(lines.slice(0, 5)), { shown: lines.slice(0, 5), more: 0 }, "5 lines: one row");
  assert.deepEqual(cardsFor(lines), { shown: lines, more: 0 }, "10 lines: all shown");
  const twelve = [...lines, L("Soap", 1, 6), L("Water 1.5L", 3, 6)];
  assert.deepEqual(cardsFor(twelve), { shown: twelve, more: 0 }, "12 lines: all shown");
  const many = Array.from({ length: 45 }, (_, i) => L(`Item ${i + 1}`, 1, 2));
  const { shown, more } = cardsFor(many);
  assert.equal(shown.length, MAX_CARDS - 1); assert.equal(more, 6);
  // the image grows with the list: more rows → taller, never cut
  const h = async (ls) => (await sharp(await renderVisualReceipt({ shop: "Hanout", lines: ls, total: total(ls) })).metadata()).height;
  const h10 = await h(lines), h12 = await h(twelve), h45 = await h(many);
  assert.ok(h12 > h10 && h45 > h12, `heights ${h10} < ${h12} < ${h45}`);
  assert.ok(h45 < 2600, "still a reasonable image");
  for (const ls of [lines.slice(0, 7), lines, twelve]) await check(await renderVisualReceipt({ shop: "حانوت السي أحمد", lines: ls, total: total(ls) }));
  // the tenth product's photo is really drawn (bottom-right card of the second row)
  const png = await renderVisualReceipt({ shop: "Hanout", lines, total: total(lines) });
  const [r, g, b] = await avg(png, 980, 600, 60, 30);
  assert.ok(Math.abs(r - 0x1d) + Math.abs(g - 0x1b) + Math.abs(b - 0x52) > 25, "the 10th product photo is composited");
});

test("fast once warm (under 150 ms), deterministic size", async () => {
  const lines = [L("Milk 1L", 2, 7), L("Bread", 4, 1.5), L("Tea 200g", 1, 15)];
  await renderVisualReceipt({ shop: "Hanout", lines, total: total(lines) });
  const times = [];
  let size = 0;
  for (let i = 0; i < 5; i++) {
    const t = performance.now();
    const png = await renderVisualReceipt({ shop: "Hanout", lines, total: total(lines) });
    times.push(performance.now() - t);
    if (size) assert.equal(png.length, size, "same input → same image"); else size = png.length;
  }
  times.sort((a, b) => a - b);
  assert.ok(times[2] < 150, `median ${times[2].toFixed(0)} ms`);
});

test("the shop's own item photo is used when it has one; a broken photo doesn't break the card", async () => {
  const own = await sharp({ create: { width: 400, height: 300, channels: 3, background: "#ff0000" } }).jpeg().toBuffer();
  const png = await renderVisualReceipt({ shop: "Hanout", lines: [{ ...L("Homemade msemen", 2, 3), photo: own }], total: 6 });
  await check(png);
  const [r, g, b] = await avg(png, CARD_W / 2 - 40, 400, 80, 60);
  assert.ok(r > 200 && g < 60 && b < 60, "the red uploaded photo is on the card");
  // a corrupt upload falls back to the catalog photo for that name (Bread): the receipt still goes out
  await check(await renderVisualReceipt({ shop: "Hanout", lines: [{ ...L("Bread", 1, 3), photo: Buffer.from("not an image") }], total: 3 }));
});

test("the WhatsApp number test card", async () => {
  const png = await renderVisualReceipt({ kind: "verify" });
  await check(png);
  const [r, g, b] = await avg(png, 520, 430, 30, 20);
  assert.ok(g > 180 && r < 150, `the big mint check mark (${r | 0},${g | 0},${b | 0})`);
});

test("item names map to the right studio photo in English, French, Darija and Arabic", () => {
  for (const [name, slug] of Object.entries(PRODUCT_PHOTOS)) assert.equal(photoSlugFor(name), slug);
  const cases = { "Atay": "tea", "Thé vert": "tea", "أتاي": "tea", "Sukkar": "sugar", "Khobz": "bread", "خبز": "bread", "Huile d'olive": "olive-oil", "Zit": "olive-oil", "Olives noires": "olives", "Lait": "milk", "7lib": "milk", "Bid": "eggs", "Dqiq": "flour", "Concentré de tomate": "tomato-paste", "Tomates": "tomatoes", "Bouta gaz": "gas" };
  for (const [name, slug] of Object.entries(cases)) assert.equal(photoSlugFor(name), slug, name);
  assert.equal(photoSlugFor("Something nobody sells"), FALLBACK_PHOTO);
  assert.equal(photoSlugFor(""), FALLBACK_PHOTO);
});

test("amounts are digits only, left to right", () => {
  assert.equal(dh(15), "15"); assert.equal(dh(7.5), "7.50"); assert.equal(dh(1234.5), "1,234.50"); assert.equal(dh(0.1 + 0.2), "0.30");
});

test("the receipt uses the fonts shipped with the app (the server has none of its own)", async () => {
  const { readFileSync, existsSync } = await import("node:fs");
  assert.ok(process.env.FONTCONFIG_FILE, "font config set at load");
  const conf = readFileSync(process.env.FONTCONFIG_FILE, "utf8");
  const dir = conf.match(/<dir>([^<]+)<\/dir>/)[1];
  for (const f of ["NotoKufiArabic-Regular.ttf", "NotoKufiArabic-Bold.ttf", "InstrumentSerif-Regular.ttf"]) assert.ok(existsSync(`${dir}/${f}`), f);
  const { RECEIPT_MESSAGE } = await import("../src/lib/counter/visual-receipt.ts");
  assert.ok(/[؀-ۿ]/.test(RECEIPT_MESSAGE.ar) && RECEIPT_MESSAGE.fr && RECEIPT_MESSAGE.en, "the message is in Darija, French and English");
});
