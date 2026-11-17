// Lists every literal passed to t("…") / tr("…") / tServer(t, "…") that has no Arabic (Darija) + French entry.
// node --experimental-strip-types tests/missing-i18n.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const dicts = readdirSync("src/lib/i18n").filter((f) => f.startsWith("dict-"));
const keys = new Set();
for (const f of dicts) {
  const src = readFileSync(join("src/lib/i18n", f), "utf8");
  for (const m of src.matchAll(/^\s*("(?:[^"\\]|\\.)*")\s*:\s*\{/gm)) keys.add(JSON.parse(m[1]));
}
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p); } };
walk("src/components"); walk("src/app");
const missing = new Map();
const re = /\b(?:t|tr)\(\s*("(?:[^"\\]|\\.)*")/g;
for (const f of files) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(re)) {
    const k = JSON.parse(m[1]);
    if (!/[A-Za-z]{2}/.test(k) || keys.has(k)) continue;
    if (!missing.has(k)) missing.set(k, f.replace(/\\/g, "/"));
  }
}
for (const [k, f] of missing) console.log(`${f}\t${k}`);
console.log(`\n${missing.size} missing`);
