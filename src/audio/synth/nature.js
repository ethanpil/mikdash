// Ambient beds: the altar pyre and torches, the amah channel, gentle wind. They stand in for the recordings
// (../recordings.js) where those cannot be fetched or decoded. The synthesised crowd, insects, doves and sheep are gone:
// a visitor heard them as moaning, and without their recordings those layers are silent. Beds are rendered a little
// longer than their loop and cross-faded into seamless loops by the caller (index.js).
import { Biquad, OnePole, SVF, Pink, Brown, Drift, clamp, secs, burst, addInto } from './dsp.js';
import { bubble } from './foley.js';

/** Altar pyre (ma'arachah): low roar, flame flutter, crackles, pops, fat sizzle. Mono. */
export function fire(sr, rng, dur, o = {}) {
  const n = secs(dur, sr), out = new Float32Array(n);
  const size = o.size ?? 1; // 1 = the great pyre, ~0.3 = a hearth
  const br = new Brown(rng), pk = new Pink(rng);
  const lp1 = new Biquad('lowpass', 180 + 120 * (1 - size), 0.8, 0, sr), lp2 = new Biquad('lowpass', 260, 0.7, 0, sr), sub = new Biquad('highpass', 70, 0.7, 0, sr);
  const body = new SVF(650, 0.7, sr), sizzle = new Biquad('highpass', 4200, 0.7, 0, sr);
  const am = new Drift(rng.fork(1), 0.6, sr), flut = new Drift(rng.fork(2), 9, sr), gust = new Drift(rng.fork(3), 0.12, sr), siz = new Drift(rng.fork(4), 18, sr), sizSw = new Drift(rng.fork(5), 0.25, sr);
  for (let i = 0; i < n; i++) {
    const g = 0.75 + 0.25 * gust.next();
    const roar = lp2.process(lp1.process(br.next() * 3)) * (0.8 + 0.3 * am.next()) * g;
    body.process(pk.next());
    const fl = body.bp * (0.55 + 0.45 * flut.next()) * 0.5 * g;
    const sz = sizzle.process(rng.bi()) * Math.max(0, 0.35 + 0.65 * siz.next()) * Math.max(0, 0.4 + 0.6 * sizSw.next()) * 0.05 * size;
    out[i] = sub.process(roar) * 0.55 * size + fl * (0.7 + 0.4 * size) + sz;
  }
  // crackles: Poisson micro-bursts, often in small clusters
  for (let t = rng.exp(16); t < dur; t += rng.exp(16 * (0.5 + size * 0.7))) {
    const cl = rng.chance(0.3) ? rng.int(2, 6) : 1;
    for (let c = 0; c < cl; c++) {
      const at = t + c * rng.uni(0.002, 0.012), len = rng.uni(0.0006, 0.004);
      const b = burst(rng, sr, len * 4, len);
      const f = new Biquad('bandpass', rng.uni(1400, 7500), 1.1, 0, sr); f.run(b);
      addInto(out, b, at * sr, Math.pow(10, rng.uni(-1.6, 0)) * 2.4);
    }
  }
  // pops: sap steam / splitting wood — a thump and a sharp crack
  for (let t = rng.exp(0.5); t < dur; t += rng.exp(0.45 * (0.4 + size))) {
    addInto(out, burst(rng, sr, 0.04, 0.008, 900), t * sr, rng.uni(0.4, 1));
    const c = burst(rng, sr, 0.01, 0.0015);
    const h = new Biquad('highpass', 2000, 0.7, 0, sr); h.run(c);
    addInto(out, c, t * sr, rng.uni(1, 2.4));
  }
  return [out];
}

/** Torch: fluttering flame, soft roar, sparse crackle. Mono. */
export function torch(sr, rng, dur) {
  const n = secs(dur, sr), out = new Float32Array(n);
  const pk = new Pink(rng), br = new Brown(rng);
  const bp = new SVF(520, 0.8, sr), lp = new Biquad('lowpass', 240, 0.7, 0, sr);
  const flut = new Drift(rng.fork(1), 11, sr), slow = new Drift(rng.fork(2), 0.4, sr), whoosh = new Drift(rng.fork(3), 0.15, sr);
  for (let i = 0; i < n; i++) {
    const w = Math.max(0, whoosh.next()) ** 2;
    bp.process(pk.next());
    out[i] = bp.bp * (0.5 + 0.5 * flut.next()) * (0.7 + 0.3 * slow.next() + w * 0.8) * 0.8 + lp.process(br.next() * 2) * (0.25 + 0.6 * w);
  }
  for (let t = rng.exp(4); t < dur; t += rng.exp(4)) {
    const b = burst(rng, sr, 0.01, rng.uni(0.0005, 0.002));
    const f = new Biquad('bandpass', rng.uni(1800, 6500), 1.2, 0, sr); f.run(b);
    addInto(out, b, t * sr, Math.pow(10, rng.uni(-1.4, -0.2)) * 1.2);
  }
  const hp = new Biquad('highpass', 80, 0.7, 0, sr); hp.run(out);
  return [out];
}

/** The amah: water running in a stone channel — Minnaert bubbles over a soft flow bed. Mono. */
export function water(sr, rng, dur) {
  const n = secs(dur, sr), out = new Float32Array(n);
  const pk = new Pink(rng), bp = new SVF(900, 0.5, sr), hp = new Biquad('highpass', 2500, 0.7, 0, sr), sw = new Drift(rng.fork(1), 0.5, sr);
  for (let i = 0; i < n; i++) {
    const p = pk.next();
    bp.process(p);
    out[i] = bp.bp * 0.25 * (0.85 + 0.15 * sw.next()) + hp.process(p) * 0.03;
  }
  const dens = new Drift(rng.fork(2), 0.7, sr);
  for (let t = 0; t < dur; t += rng.exp(110 * (0.75 + 0.25 * dens.next()))) {
    const f = 300 * Math.pow(9, Math.pow(rng.next(), 1.4));
    bubble(out, sr, rng, t, f, 0.22 * Math.pow(300 / f, 0.35) * rng.uni(0.3, 1));
  }
  const lp = new OnePole(6500, sr), rumble = new Biquad('highpass', 180, 0.7, 0, sr);
  for (let i = 0; i < n; i++) out[i] = rumble.process(lp.process(out[i]));
  return [out];
}

/** Gentle wind around stone walls: slow gusts (no edge-whistle: it moaned). Stereo (partly decorrelated). */
export function wind(sr, rng, dur) {
  const n = secs(dur, sr), L = new Float32Array(n), R = new Float32Array(n);
  const gust = new Drift(rng.fork(1), 0.07, sr), gust2 = new Drift(rng.fork(2), 0.19, sr);
  const ch = [0, 1].map((k) => ({ pk: new Pink(rng.fork(10 + k)), lp: new SVF(400, 0.6, sr), lp2: new OnePole(900, sr), cut: new Drift(rng.fork(20 + k), 0.25, sr) }));
  const common = new Pink(rng.fork(5));
  for (let i = 0; i < n; i++) {
    const g = clamp(0.45 + 0.4 * gust.next() + 0.15 * gust2.next(), 0.08, 1);
    const cm = common.next();
    for (let k = 0; k < 2; k++) {
      const c = ch[k];
      if ((i & 31) === 0) { c.lp.set(260 + 520 * g + 120 * c.cut.next(), 0.6); }
      const x = c.pk.next() * 0.6 + cm * 0.4;
      c.lp.process(x);
      const y = c.lp2.process(c.lp.lp) * g * 0.9;
      (k ? R : L)[i] = y;
    }
  }
  return [L, R];
}
