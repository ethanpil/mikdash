// The shofar of Rosh Hashana between the two silver trumpets (Rosh Hashana 3:3; Rambam Shofar 1:2), all three sounding
// at the same time. Synthesised: no shofar recording that is free to use was found (docs/decisions/sound-recordings.md
// "The shofar"). How an animal's horn speaks is measured from a CC0 recording of a man blowing a cow's horn
// (USC sound library, R12-46): the lips catch a low note first, slide and jump up to the note that is held, the strong
// partials are uneven, and the pitch wanders by a hundredth or so. The cow's horn itself is not played: it is no
// shofar (Rosh Hashana 3:2). Pure, as the rest of synth/.
import { Rng, SVF, OnePole, Drift, TAU, cents, clamp, db, secs, smooth01 } from './dsp.js';
import { trumpetNote } from './instruments.js';
import { SHOFAR_SET, D_SHOFAR_SET } from '../timeline.js';

/** the partials (dB) of the held note, and of the low note it is caught from (there the second is the strongest) */
const HELD = [0, -2, -7, -9, -7, -12, -15, -16, -20, -26, -27, -32, -36, -41, -46, -50].map(db);
const LOW = [-13, 0, -9, -6, -13, -10, -14, -12, -18, -22, -21, -25, -30, -35, -40, -45].map(db);

/**
 * One blast of the horn into out. o: { t, dur (s), f the held note, lo the note it is caught from (Hz), grace (s on the
 * low note), push (cents of the last rise), amp }
 */
function hornNote(out, sr, rng, o) {
  const short = o.dur < 0.6, rel = short ? 0.05 : 0.11, start = Math.round(o.t * sr), n = Math.min(out.length - start, secs(o.dur + rel, sr));
  const K = Math.min(HELD.length, Math.floor(sr * 0.44 / (o.f * 1.05)));
  const jump = short ? 0.028 : 0.07, att = short ? 0.02 : 0.045;
  const wander = new Drift(rng, 2.2, sr), flutter = new Drift(rng, 9, sr), swell = new Drift(rng, 1.1, sr), rough = new Drift(rng, 3.5, sr);
  const tone = Array.from({ length: K }, () => new Drift(rng, rng.uni(3, 9), sr / 32));   // each partial lives by itself
  const air = new SVF(2300, 0.8, sr), spit = new SVF(900, 1.2, sr), g = new Float32Array(K), hold = clamp(o.dur - o.grace, 0.1, 9);
  let ph = 0, odd = 1, sh0 = 1, sh1 = 1, jit = 1, A = 0, buzz = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, up = smooth01((t - o.grace) / jump), end = clamp((t - (o.dur - 0.32)) / 0.32, 0, 1);
    const w = wander.next(), fl = flutter.next(), s = swell.next(), q = rough.next();
    if ((i & 31) === 0) {
      // the breath: a hard start, a dip while the lips look for the higher note, a slow growth, a push at the end, cut off
      A = Math.min(1, t / att) ** 1.3 * (0.72 + 0.28 * up) * (1 - 0.3 * Math.exp(-(((t - o.grace - jump * 0.4) / (jump * 0.5)) ** 2)));
      if (!short) A *= 0.86 + 0.1 * Math.min(1, (t - o.grace) / (hold * 0.7)) * up + 0.07 * end + 0.05 * s + 0.05 * fl;
      if (t > o.dur) A *= Math.max(0, 1 - (t - o.dur) / rel) ** 1.6;
      // the lips beat unevenly while the note is caught and again as it is let go; a little of it all along: the rasp
      buzz = 0.1 + 0.05 * q + 0.5 * Math.exp(-t / 0.05) + 0.3 * Math.exp(-Math.abs(t - o.grace - jump * 0.5) / 0.05) + (t > o.dur ? 0.3 : 0);
      for (let k = 0; k < K; k++) g[k] = (LOW[k] + (HELD[k] - LOW[k]) * up) * Math.pow(A, 1 + 0.2 * Math.min(k, 9)) * (1 + (k ? 0.5 : 0.15) * tone[k].next());
    }
    const low = o.lo * (1 + 0.1 * smooth01(t / Math.max(0.05, o.grace)));
    const held = o.f * cents(-32 * Math.exp(-(t - o.grace) / 0.09) + 13 * w + 11 * fl + 8 * s + (short ? 0 : o.push * end * end));
    const f = (low * Math.pow(held / low, up)) * (t > o.dur ? 1 - 0.05 * (t - o.dur) / rel : 1);
    ph += f * jit / sr;
    if (ph >= 1) { ph -= 1; odd = -odd; sh0 = sh1; sh1 = Math.max(0.2, 1 + buzz * (0.55 * odd + 0.5 * rng.gauss())); jit = 1 + buzz * 0.03 * rng.gauss(); }
    const th = TAU * ph, c2 = 2 * Math.cos(th), sh = sh0 + (sh1 - sh0) * ph;
    let a = 0, b = Math.sin(th), y = 0;
    for (let k = 0; k < K; k++) { y += g[k] * b * (k ? sh : 0.6 + 0.4 * sh); const c = c2 * b - a; a = b; b = c; }
    // breath through the narrow bore: it comes in puffs, one each time the lips open
    const nz = rng.bi(), puff = 0.35 + 0.65 * (1 - ph) ** 3;
    air.process(nz); spit.process(nz);
    y += (air.bp * 0.5 + spit.bp * 0.35) * puff * (0.16 + 0.9 * Math.exp(-t / 0.03) + (t > o.dur ? 0.35 : 0)) * Math.sqrt(A);
    out[start + i] += y * o.amp;
  }
}

/**
 * One set, teki'ah teru'ah teki'ah: the shofar's blasts long, the trumpets' beside it short, each pair begun together
 * (timeline.js SHOFAR_SET). o: { trumpets: false leaves the horn alone }
 */
export function shofarSet(sr, rng, o = {}) {
  const out = new Float32Array(secs(D_SHOFAR_SET, sr)), brass = new Float32Array(out.length);
  const f = 556 * cents(rng.uni(-14, 14));   // ⚙ no measure of its pitch is recorded; a ram's horn holds a note about here
  for (const [i, b] of SHOFAR_SET.entries()) {
    const long = b.kind === 'tekiah';
    hornNote(out, sr, rng.fork(i + 1), { t: b.t0, dur: b.t1 - b.t0, f: long ? f : f * cents(rng.uni(-16, 16)), lo: f / 1.5, grace: long ? rng.uni(0.24, 0.34) : rng.uni(0.03, 0.055), push: rng.uni(25, 50), amp: 0.3 * (long ? 1 : rng.uni(0.86, 1)) });
  }
  if (o.trumpets !== false) for (let p = 0; p < 2; p++) {
    const r = rng.fork(p + 30), det = p ? cents(r.uni(5, 11)) : 1, lag = p ? r.uni(0.015, 0.04) : 0;
    for (const b of SHOFAR_SET) if (b.brass) trumpetNote(brass, sr, r, { t: b.brass[0] + lag, dur: b.brass[1] - b.brass[0], staccato: b.kind !== 'tekiah', f: 440.5 * det, amp: 0.085 });
  }
  const hpH = new OnePole(260, sr), hpB = new OnePole(320, sr);
  for (let i = 0; i < out.length; i++) out[i] = hpH.hp(out[i]) + hpB.hp(brass[i]);
  return out;
}
