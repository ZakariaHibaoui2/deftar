import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../src/lib/i18n/", import.meta.url));
const cache = new Map();
function load(filename) {
  if (cache.has(filename)) return cache.get(filename);
  const loaded = { exports: {} };
  const require = createRequire(filename);
  const local = name => name.startsWith(".") ? load(path.resolve(path.dirname(filename), name + ".ts")) : require(name);
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  new Function("require", "module", "exports", outputText)(local, loaded, loaded.exports);
  cache.set(filename, loaded.exports);
  return loaded.exports;
}
const { translate } = load(path.join(root, "translate.ts"));
const { DICT_SHARED } = load(path.join(root, "dict-shared.ts"));
const allDictionaries = Object.assign({}, ...fs.readdirSync(root).filter(f => /^dict-.*\.ts$/.test(f)).flatMap(f => Object.values(load(path.join(root, f)))));
test("payment and signature controls preserve English and translate to Arabic and French", () => {
  assert.equal(translate("en", "Pay {v0}", { v0: "100.00 DH" }), "Pay 100.00 DH");
  assert.equal(translate("ar", "Pay {v0}", { v0: "100.00 DH" }), "خلّص 100.00 DH");
  assert.equal(translate("fr", "Pay {v0}", { v0: "100.00 DH" }), "Payer 100.00 DH");
  assert.equal(translate("ar", "Wrong PIN"), "الكود السري غالط");
});
test("dynamic model errors and event summaries translate without changing amounts or names", () => {
  assert.equal(translate("fr", "Your wallet has only 54.00 DH. Top up first."), "Votre portefeuille contient seulement 54.00 DH. Rechargez-le d'abord.");
  assert.equal(translate("ar", "Wrong code. 3 tries left."), "الكود غالط. بقاو 3 محاولات.");
  assert.equal(translate("fr", "Fatima signed 86.50 DH by pin"), "Fatima a signé 86,50 DH par PIN");
  assert.equal(translate("ar", "Bread, milk, eggs"), "الخبز، حليب، بيض");
});
test("interpolation never interprets braces in a customer's name", () => {
  assert.equal(translate("en", "{v0} signed {v1} ✓", { v0: "{v1}", v1: "86.50 DH" }), "{v1} signed 86.50 DH ✓");
});
test("all translations are nonempty and keep every required interpolation slot", () => {
  for (const [key, langs] of Object.entries(allDictionaries)) {
    const slots = [...key.matchAll(/\{(\w+)\}/g)].map(m => m[1]);
    for (const lang of ["ar", "fr"]) {
      assert.ok(langs[lang].trim(), `${key}: ${lang} is empty`);
      // English plural suffixes are deliberately absent in Arabic and French.
      const expected = slots.filter(slot => !(slot === "v1" && /item\{|day\{/.test(key)));
      for (const slot of expected) assert.ok(langs[lang].includes(`{${slot}}`), `${key}: ${lang} lost ${slot}`);
    }
  }
});
