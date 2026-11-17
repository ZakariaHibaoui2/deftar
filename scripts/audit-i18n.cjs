const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const mod = { exports: {} };
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  new Function('require', 'module', 'exports', outputText)(name => name.startsWith('.') ? load(path.resolve(path.dirname(file), name + '.ts')) : require(name), mod, mod.exports);
  cache.set(file, mod.exports);
  return mod.exports;
}
const { translate } = load(path.resolve('src/lib/i18n/translate.ts'));
const files = [];
function walk(dir) { for (const d of fs.readdirSync(dir, { withFileTypes: true })) { const f = path.join(dir, d.name); if (d.isDirectory()) walk(f); else if (/\.tsx?$/.test(f)) files.push(f); } }
walk('src/components/live');
walk('src/lib/auth');
walk('src/app/api');
files.push('src/lib/live/model.ts');
const missing = new Set(), literals = [];
for (const file of files) {
  const ast = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function visit(n) {
    if (ts.isCallExpression(n) && ['t', 'tr'].includes(n.expression.getText(ast)) && n.arguments[0]) {
      function check(arg) {
      if (ts.isStringLiteral(arg)) {
      const s = arg.text;
      if (/[A-Za-z]{2}/.test(s) && translate('ar', s) === s && !['Dafter', 'QR', 'DH', 'PIN', 'SMS', 'NFC', 'RRN', 'Visa', 'Mastercard', 'CMI', 'HPS'].includes(s)) missing.add(s);
      } else if (ts.isConditionalExpression(arg)) { check(arg.whenTrue); check(arg.whenFalse); }
      else if (ts.isBinaryExpression(arg)) check(arg.right);
      }
      check(n.arguments[0]);
    }
    if (ts.isJsxText(n)) { const s = n.text.trim(); if (/[A-Za-z]{3}/.test(s)) literals.push([file, s]); }
    if (ts.isPropertyAssignment(n) && n.name.getText(ast) === 'error' && ts.isStringLiteral(n.initializer)) {
      const s = n.initializer.text;
      if (/[A-Za-z]{2}/.test(s) && !/[#\[\]]/.test(s) && translate('ar', s) === s) missing.add(s);
    }
    ts.forEachChild(n, visit);
    if (ts.isCallExpression(n) && n.expression.getText(ast) === 'fail') {
      for (const arg of n.arguments) if (ts.isStringLiteral(arg) && /[A-Za-z]{2}/.test(arg.text) && translate('ar', arg.text) === arg.text) missing.add(arg.text);
    }
  }
  visit(ast);
}
console.log(JSON.stringify({ missing: [...missing].sort(), literals }, null, 2));
