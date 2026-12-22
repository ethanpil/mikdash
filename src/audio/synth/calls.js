// Voices of the Mikdash: the lookout's "Barkai!" (Tamid 3:2), Gevini the crier (Yoma 20b; Shekalim 5:1),
// the Ish Har HaBayit's "Shalom alecha" (Middot 1:2) and the torch companies' "Shalom, hakol shalom"
// (Tamid 1:3), and the grinder's "hadek heitev" (Keritot 6b).
import { secs, addInto } from './dsp.js';
import { syllabify, buildSegments, renderVoice } from './voice.js';
import { pestle } from './foley.js';

export { CAPTIONS } from './meta.js';

const SHOUT = { type: 'tenor', effort: 1, open: 1, singer: 4, breath: 0.07, jitter: 0.008, shimmer: 0.08, glide: 0.05, drift: 6, ebb: 0.55 };

/**
 * Speak/call a line with a pitch contour. spec: [{ text, t, rate (s/syl), base (Hz), peak (Hz), hold (s), fall (ratio) }]
 * The last stressed syllable of each phrase is held and carries the call's peak, then falls.
 */
function callLine(out, sr, rng, phrases, voice) {
  for (const ph of phrases) {
    const syl = syllabify(ph.text);
    const lastStress = syl.map((s, i) => (s.stress ? i : -1)).filter((i) => i >= 0).pop() ?? syl.length - 1;
    let t = ph.t;
    const notes = syl.map((s, i) => {
      const held = i === lastStress;
      const dur = held ? ph.hold : (s.stress ? ph.rate * 1.35 : ph.rate);
      const step = (i / Math.max(1, syl.length - 1));
      const f = held ? null : ph.base * (1 + (ph.rise ?? 0.06) * step) * (s.stress ? 1.05 : 1);
      const n = held
        ? { t, dur, syl: s.syl, f0s: [[0, ph.base * 1.1], [0.12, ph.peak], [0.7, ph.peak * 0.98], [0.86, ph.peak * (ph.fall ?? 0.85)]], amp: 1 }
        : { t, dur, syl: s.syl, f0: f, amp: s.stress ? 1 : 0.85 };
      t += dur;
      return n;
    });
    const segs = buildSegments(notes, { type: voice.type, tract: voice.tract, open: voice.open, consScale: ph.cons ?? 0.9 });
    renderVoice(out, segs, { ...voice, sr, seed: rng.int(1, 1e9), vib: { rate: 5.6, depth: voice.vibDepth ?? 14, delay: 0.3 } });
  }
  return out;
}

export function barkai(sr, rng, o = {}) {
  if (o.variant === 'hebron') {
    const out = new Float32Array(secs(6, sr));
    // the officer calls up to the lookout; the lookout answers from above
    callLine(out, sr, rng, [{ text: 'He-ir pe-nei kol ha-miz-rach ad she-be-chev-ron?', t: 0.15, rate: 0.17, base: 150, peak: 205, hold: 0.4, fall: 1.06, rise: 0.15 }],
      { ...SHOUT, type: 'baritone', tract: 0.97, effort: 0.8, gain: 1 });
    callLine(out, sr, rng, [{ text: 'Hein!', t: 3.6, rate: 0.2, base: 230, peak: 285, hold: 0.45, fall: 0.86 }], { ...SHOUT, tract: 1.03, gain: 1.1 });
    return out;
  }
  const out = new Float32Array(secs(2.6, sr));
  return callLine(out, sr, rng, [{ text: 'Bar-kai!', t: 0.2, rate: 0.2, base: 245, peak: 312, hold: 0.6, fall: 0.84 }], { ...SHOUT, tract: 1.02, gain: 1 });
}

export function gevini(sr, rng) {
  const out = new Float32Array(secs(8, sr));
  // the crier's chant: phrases on a high reciting pitch, each closing on a carried note, kept short: the
  // synthesised voice moans when it is held (docs/decisions/sound-recordings.md); he was heard 3 parsaot away
  return callLine(out, sr, rng, [
    { text: 'Im-du ko-ha-nim la-a-vo-dat-chem,', t: 0.2, rate: 0.15, base: 205, peak: 262, hold: 0.45, fall: 0.88 },
    { text: 'u-le-vi-yim le-du-chan-chem,', t: 2.7, rate: 0.15, base: 210, peak: 270, hold: 0.45, fall: 0.87 },
    { text: 've-yis-ra-el le-ma-a-mad-chem!', t: 5.0, rate: 0.15, base: 215, peak: 290, hold: 0.75, fall: 0.78 },
  ], { ...SHOUT, type: 'baritone', tract: 1.0, gain: 1, vibDepth: 18 });
}

export function shalomCall(sr, rng, o = {}) {
  if (o.variant === 'all-well') {
    const out = new Float32Array(secs(4, sr));
    callLine(out, sr, rng, [{ text: 'Sha-lom!', t: 0.15, rate: 0.2, base: 160, peak: 195, hold: 0.36, fall: 0.85 }], { ...SHOUT, type: 'baritone', effort: 0.75, open: 0.5, tract: 0.98, gain: 1 });
    callLine(out, sr, rng, [{ text: 'Ha-kol sha-lom.', t: 1.35, rate: 0.19, base: 150, peak: 180, hold: 0.4, fall: 0.8 }], { ...SHOUT, type: 'bass', effort: 0.7, open: 0.4, tract: 0.95, gain: 1 });
    return out;
  }
  const out = new Float32Array(secs(2.8, sr));
  return callLine(out, sr, rng, [{ text: 'Sha-lom a-le*-cha!', t: 0.15, rate: 0.19, base: 170, peak: 215, hold: 0.36, fall: 0.86 }], { ...SHOUT, type: 'baritone', effort: 0.8, open: 0.6, tract: 0.99, gain: 1 });
}

/** The Beit Avtinas grinder (Keritot 6b): the words spoken in time with the pestle, which is the louder of the two. */
export function grinderChant(sr, rng, o = {}) {
  const cycles = o.cycles || 3, beat = 0.62;
  const out = new Float32Array(secs(cycles * beat * 4 + 1.5, sr));
  const line = [['ha', 132], ['dek', 150], ['hei', 146], ['tev', 128], ['hei', 134], ['tev', 142], ['ha', 118], ['dek', 124]];
  const notes = [];
  for (let c = 0; c < cycles; c++) {
    line.forEach(([syl, f], k) => {
      const onBeat = k % 2 === 1;
      const t = 0.3 + c * beat * 4 + Math.floor(k / 2) * beat + (onBeat ? beat * 0.45 : 0);
      notes.push({ t, dur: onBeat ? beat * 0.34 : beat * 0.4, syl, f0: f * (c === cycles - 1 && k === 7 ? 0.9 : 1), amp: onBeat ? 1 : 0.8 });
      if (onBeat) pestle(out, sr, rng, t - 0.01, rng.uni(0.8, 1));
    });
  }
  const segs = buildSegments(notes, { type: 'baritone', tract: 0.99 });
  const v = new Float32Array(out.length);
  renderVoice(v, segs, { sr, seed: rng.int(1, 1e9), type: 'baritone', effort: 0.6, singer: 1, breath: 0.12, vib: { rate: 5.2, depth: 0 }, glide: 0.09, ebb: 0.7 });
  addInto(out, v, 0, 0.8);
  return out;
}
