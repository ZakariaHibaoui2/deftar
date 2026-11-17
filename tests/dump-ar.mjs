// Dumps every English key with its Arabic (Darija) text: node tests/dump-ar.mjs > ar.tsv
import { readFileSync, readdirSync } from "node:fs";

for (const f of readdirSync("src/lib/i18n").filter((f) => f.startsWith("dict-"))) {
  const src = readFileSync("src/lib/i18n/" + f, "utf8");
  const re = /^\s*("(?:[^"\\]|\\.)*")\s*:\s*\{\s*"?ar"?\s*:\s*("(?:[^"\\]|\\.)*")/gm;
  for (const m of src.matchAll(re)) console.log(`${f.replace("dict-", "").replace(".ts", "")}\t${JSON.parse(m[1])}\t${JSON.parse(m[2])}`);
}
