// The prepared parts for the checks that run in Node (covercheck, geotime: --prepared low|medium|high): lod → parts, or null
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { parseParts, LEVELS } from '../prepared.js';

export function partsFor(args = process.argv) {
  const i = args.indexOf('--prepared');
  if (i < 0) return () => null;
  const lv = LEVELS[{ low: 0, medium: 1, high: 2 }[args[i + 1]] ?? 2], got = {};
  for (const l of lv) {
    if (got[l]) continue;
    const b = gunzipSync(readFileSync(new URL(`../../../public/assets/people/people-${l}.bin`, import.meta.url)));
    got[l] = parseParts(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  }
  return (lod) => got[lv[Math.min(3, lod)]];
}
