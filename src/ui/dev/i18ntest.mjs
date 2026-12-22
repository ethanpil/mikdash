// Every string the interface shows has its Hebrew: `node src/ui/dev/i18ntest.mjs [--missing]`.
// The English text is the key, so the check reads the sources: each t('…'), tr('…'), tn(n, '…', '…') and N('…') literal
// in src/ui and src/tours must be in i18n/he.js with the same {placeholders}; entries nothing uses are listed too.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const files = [];
const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (!/^(dev|i18n)$/.test(f.name)) walk(p); } else if (f.name.endsWith('.js')) files.push(p); } };
walk(path.join(src, 'ui')); walk(path.join(src, 'tours'));

const STR = `'((?:[^'\\\\]|\\\\.)*)'`;
const used = new Map();
const add = (raw, f) => { const s = raw.replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/\\\\/g, '\\'); if (s.trim()) (used.get(s) || used.set(s, new Set()).get(s)).add(path.relative(src, f)); };
/** the arguments of a call that starts at i (just after its bracket): every string literal at its own depth */
function literals(text, i, f) {
  let depth = 1;
  for (; i < text.length && depth > 0; i++) {
    const c = text[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (c === "'" || c === '`' || c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === '\\' ? 2 : 1;
      if (c === "'" && depth === 1 && !/(===|!==)\s*$/.test(text.slice(Math.max(0, i - 5), i))) add(text.slice(i + 1, j), f);
      i = j;
    }
  }
}
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  for (const m of text.matchAll(/(?<![\w$.])(?:t|tr|tn|N)\(/g)) literals(text, m.index + m[0].length, f);
}
// the cards' headings and measures: written as { en: '…' } by the describers and the objects' data, translated by card.js
for (const f of ['sim/inspect-describe.js', 'ui/console/describe.js', 'data/objects.js'].map((x) => path.join(src, x))) {
  const text = fs.readFileSync(f, 'utf8');
  const of = /(?:sections\.push\(\{\s*id: '[^']*',\s*title: \{ en: ('[^']*'|`[^`]*`) \}|label: \{ en: '[^']*' \}, amot)/g;
  for (const m of text.matchAll(of)) for (const k of m[0].matchAll(/(?:title|label): \{ en: (?:'([^']*)'|`([^`]*)`)/g)) add((k[1] ?? k[2]).replace(/\$\{[^}]*\}/g, '{n}'), f);
}
const { HE } = await import('../i18n/he.js');
const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
let bad = 0;
const missing = [...used].filter(([s]) => !(s in HE));
for (const [s, fs_] of missing) { bad++; console.log(process.argv.includes('--missing') ? JSON.stringify(s) : `MISSING ${JSON.stringify(s)}  (${[...fs_].join(', ')})`); }
for (const [s] of used) {
  if (!(s in HE)) continue;
  // a singular ("1 minute") may drop its number
  if (holes(HE[s]) !== holes(s)) { bad++; console.log(`PLACEHOLDERS ${JSON.stringify(s)} → ${JSON.stringify(HE[s])}`); }
  if (/[A-Za-z]{3,}/.test(HE[s].replace(/\{\w+\}/g, '')) && !/Esc|Tab|Enter|Shift|Ctrl|Space|WASD|Page|Sefaria/.test(HE[s])) console.log(`note: Latin letters in ${JSON.stringify(HE[s])}`);
}
const unused = Object.keys(HE).filter((s) => !used.has(s));
if (unused.length) console.log(`unused: ${unused.map((s) => JSON.stringify(s)).join(', ')}`);
console.log(`${used.size} strings, ${bad} problem(s)`);
process.exit(bad ? 1 : 0);
