#!/usr/bin/env node
// Offline check of the shofar between the trumpets (synth/shofar.js), no browser: node src/audio/dev/shofar-test.mjs
// The blasts lie where timeline.js SHOFAR_SET says (the poses follow it); each pair begins together and the trumpets stop
// first (Rosh Hashana 3:3); the horn is caught from its low note, and is no pure tone.
import { synthesize } from '../synth/index.js';
import { fft } from '../synth/dsp.js';
import { SHOFAR_SET, D_SHOFAR_SET } from '../timeline.js';
import { CUE_LIB } from '../library.js';

const SR = 32000, fails = [], check = (ok, m) => { if (!ok) fails.push(m); };
const level = (x, a, b) => { let e = 0, n = 0; for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) { e += x[i] * x[i]; n++; } return 10 * Math.log10(e / n + 1e-12); };
function spectrum(x, t) {
  const N = 8192, re = new Float64Array(N), im = new Float64Array(N), a = Math.round(t * SR);
  for (let j = 0; j < N; j++) re[j] = x[a + j] * (0.5 - 0.5 * Math.cos(2 * Math.PI * j / N));
  fft(re, im);
  return (lo, hi) => { let p = 0, at = 0, sum = 0; for (let k = Math.ceil(lo * N / SR); k <= hi * N / SR; k++) { const e = re[k] ** 2 + im[k] ** 2; sum += e; if (e > p) { p = e; at = k; } } return { f: at * SR / N, p, sum }; };
}
for (const kind of ['tekiah', 'teruah']) { // each whole blast (a teru'ah is its nine together): the trumpets' is the shorter
  const g = SHOFAR_SET.filter((b) => b.kind === kind);
  for (const s of kind === 'teruah' ? [g] : g.map((b) => [b])) {
    check(Math.abs(s[0].brass[0] - s[0].t0) < 0.03, `${kind}: they do not begin together`);
    check(s.at(-1).brass[1] - s[0].brass[0] < 0.7 * (s.at(-1).t1 - s[0].t0), `${kind}: the trumpets are not short`);
  }
}
for (let v = 0; v < CUE_LIB['shofar-set'].variants; v++) {
  const make = (o) => synthesize({ kind: 'cue', id: 'shofar-set', opts: { v, ...o }, sr: SR }).channels[0];
  const set = make({}), horn = make({ trumpets: false });
  check(Math.abs(set.length / SR - D_SHOFAR_SET) < 0.05, `length ${set.length / SR}`);
  let pk = 0; for (const s of set) { check(Number.isFinite(s), 'not a number'); pk = Math.max(pk, Math.abs(s)); }
  check(pk < 0.9, `peak ${pk}`);
  const on = level(horn, 1, 4);
  for (const b of SHOFAR_SET) check(level(horn, b.t0 + 0.08, b.t1 - 0.02) > on - 8, `v${v}: silent at ${b.t0.toFixed(2)} s`);
  for (const [a, b] of [[4.95, 5.4], [8.75, 9.05]]) check(level(horn, a, b) < on - 40, `v${v}: sound between the blasts at ${a} s`);
  const S = spectrum(horn, 2.6), f = S(450, 700).f, low = spectrum(horn, 0.05)(250, 450).f, pure = S(f * 0.94, f * 1.06).sum / S(100, 12000).sum;
  const brass = spectrum(set, 1)(430, 452).p / spectrum(set, 3)(430, 452).p; // the trumpets' own note, before and after they stop
  check(low < 0.8 * f, `v${v}: not caught from below (${low} → ${f})`);
  check(pure < 0.65, `v${v}: ${(100 * pure).toFixed(0)} % of it is one tone`);
  check(brass > 100, `v${v}: the trumpets do not stop`);
  console.log(`v${v}: ${low.toFixed(0)} → ${f.toFixed(0)} Hz; the first partial holds ${(100 * pure).toFixed(0)} % of the energy; peak ${pk.toFixed(2)}; trumpets fall by ${(10 * Math.log10(brass)).toFixed(0)} dB`);
}
console.log(fails.length ? `FAILED\n${[...new Set(fails)].join('\n')}` : 'all checks passed');
process.exit(fails.length ? 1 : 0);
