#!/usr/bin/env node
// Offline checks of the recorded background (docs/decisions/sound-recordings.md), node + ffmpeg, no browser:
//   node src/audio/dev/recordings-test.mjs
// 1. every loop and cue that names a recording has its file and its place in the table; the files' whole weight;
// 2. each file decodes to at least the table's length; loops are periodic (the seam is the recording itself), level,
//    peak; and none of the beds "moans": the share of the 100–900 Hz energy in narrow tones held for 0.4 s or more;
// 3. the hour's life (ambience.js lifeOfHour): silence of birds by night, near-silence before dawn, the dawn chorus.
import { statSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RECORDINGS } from '../recordings-data.js';
import { recordingFor, takeFor } from '../recordings.js';
import { CUE_LIB, LOOP_LIB } from '../library.js';
import { lifeOfHour } from '../ambience.js';
import { fft } from '../synth/dsp.js';

const dir = fileURLToPath(new URL('../../../public/assets/audio/', import.meta.url)), SR = 32000;
const fails = [], check = (ok, m) => { if (!ok) fails.push(m); };
const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));

// ---- 1
const files = readdirSync(dir).filter((f) => f.endsWith('.mp3')), used = new Set();
for (const [id, o] of [['wind'], ['sparrows'], ['night-insects'], ['water-channel'], ['torch'], ['fire', { size: 1 }], ['fire', { size: 0.35 }], ['crowd-murmur'], ['crowd-murmur', { far: true }]]) {
  const n = recordingFor('loop', id, o || {});
  check(LOOP_LIB[id] && RECORDINGS[n]?.len > 0, `loop ${id}: no recording`); used.add(n);
}
for (const [id, kinds] of [['songbird'], ['doves'], ['swifts'], ['sheep', ['lamb', 'ram', 'ewe']]]) for (const kind of kinds || [undefined]) for (let v = 0; v < CUE_LIB[id].variants; v++) {
  const T = takeFor(id, { kind, v }); check(RECORDINGS[T?.name]?.takes?.[T.take], `cue ${id} ${kind || ''} ${v}: no take`); used.add(T?.name);
}
for (const f of files) check(used.has(f.slice(0, -4)), `${f} is not used`);
const total = files.reduce((s, f) => s + statSync(dir + f).size, 0);
check(files.length === used.size && total < 1.5e6, `${files.length} files, ${total} bytes`);
console.log(`${files.length} files, ${(total / 1000).toFixed(0)} kB`);

// ---- 2
function decode(f, ch) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-af', ch === 2 ? 'pan=mono|c0=0.5*c0+0.5*c1' : 'anull', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(String(r.error || r.stderr));
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + (r.stdout.length & ~3)));
}
function moan(x) {
  const N = 2048, hop = 1024, a = Math.floor(100 * N / SR), b = Math.ceil(900 * N / SR), run = new Uint8Array(N), need = Math.round(0.4 * SR / hop);
  let held = 0, all = 0;
  for (let i = 0; i + N <= x.length; i += hop) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let j = 0; j < N; j++) re[j] = x[i + j] * (0.5 - 0.5 * Math.cos(2 * Math.PI * j / N));
    fft(re, im);
    const p = []; for (let k = a - 6; k <= b + 6; k++) p.push(re[k] * re[k] + im[k] * im[k]);
    for (let k = 6; k < p.length - 6; k++) {
      const med = p.slice(k - 6, k + 7).sort((u, v) => u - v)[6], tone = p[k] > 12 * med;
      run[k] = tone ? Math.min(250, run[k] + 1) : 0; all += p[k]; if (run[k] >= need) held += p[k];
    }
  }
  return 100 * held / all;
}
for (const [name, R] of Object.entries(RECORDINGS)) {
  const x = decode(`${dir}${name}.mp3`, ['wind', 'insects', 'sparrows'].includes(name) ? 2 : 1), rms = (a, n) => { let e = 0; for (let i = a; i < a + n; i++) e += x[i] * x[i]; return Math.sqrt(e / n); };
  let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v));
  check(pk < 1.26, `${name}: peaks at ${db(pk).toFixed(1)} dBFS`);
  if (R.len) {
    const s = Math.round(R.start * SR), L = Math.round(R.len * SR), w = Math.round(0.15 * SR);
    check(x.length >= s + L, `${name}: shorter than its loop`);
    let ab = 0, aa = 0, bb = 0; for (let i = 0; i < w; i++) { const p = x[s + i], q = x[s + L + i]; ab += p * q; aa += p * p; bb += q * q; }
    const seam = ab / Math.sqrt(aa * bb), lev = db(rms(s, L)), m = moan(x.subarray(s, s + L));
    check(seam > 0.9, `${name}: the loop's seam (${seam.toFixed(2)})`);
    check(lev > -26 && lev < -18, `${name}: level ${lev.toFixed(1)}`);
    check(m < 1, `${name}: held tones ${m.toFixed(1)} %`);
    console.log(`${name.padEnd(12)} loop ${R.len} s  rms ${lev.toFixed(1)}  peak ${db(pk).toFixed(1)}  seam ${seam.toFixed(3)}  held tones ${m.toFixed(1)} %`);
  } else {
    const [t, d] = R.takes[R.takes.length - 1];
    check(x.length / SR >= t + d, `${name}: shorter than its takes`);
    for (const [a, len] of R.takes) check(db(rms(Math.round((a - 0.07) * SR), Math.round(0.03 * SR))) < -45, `${name}: no silence before the take at ${a}`);
    console.log(`${name.padEnd(12)} ${R.takes.length} takes  peak ${db(pk).toFixed(1)}`);
  }
}

// ---- 3
const zm = { alot: 268, sunrise: 342, sunset: 1141 };
for (const t of [0, 120, 240, 280, 1200, 1400]) { const l = lifeOfHour(t, zm, 4); check(l.song + l.sparrows + l.doves + l.swifts === 0, `birds at ${t}`); }
check(lifeOfHour(275, zm, 4).insects < 0.2 && lifeOfHour(1260, zm, 4).insects === 1, 'the insects before dawn / in the evening');
check(lifeOfHour(340, zm, 4).song > 0.9 && lifeOfHour(740, zm, 4).song < 0.5, 'the dawn chorus');
check(lifeOfHour(385, zm, 10).swifts === 0 && lifeOfHour(385, zm, 4).swifts > 0.5, 'the swifts’ season');
for (let t = 0; t < 1440; t++) for (const [k, v] of Object.entries(lifeOfHour(t, zm, 4))) check(v >= 0 && v <= 1, `${k} at ${t}`);

console.log(fails.length ? `FAIL\n${fails.join('\n')}` : 'all checks passed');
process.exit(fails.length ? 1 : 0);
