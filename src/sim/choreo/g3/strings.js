// The Levites' fingers in time with what is heard: the lyres' clips (people/lyres.js: one turn = its plucks, each let go at
// pluckPhase) run on the clock of the melody the audio renders for that section (audio/synth/chant.js psalmMelody, pure), a
// pluck falling on a syllable's first note. The kinnor goes with the melody, the nevel sounds the stressed notes and the
// cadences (docs/decisions/audio.md "Texture"). Between far-apart notes the hand waits, lifted. ⚙ which note, which string.
import { psalmMelody } from '../../../audio/synth/chant.js';
import { songId, sectionText } from '../../../audio/songs.js';
import { LYRES, PLUCK } from '../../../people/lyres.js';

const GAP = { kinnor: 0.62, nevel: 1.1 };        // s, no two plucks of one hand nearer than this
const _notes = new Map();

/** the moments (s from the section's start) at which this instrument's strings sound in section s of a song, and its end */
export function plucksOf(inst, song, s) {
  const id = songId(song), key = `${inst}:${id}:${s}`;
  let r = _notes.get(key);
  if (r) return r;
  const { events, length } = psalmMelody(sectionText(id, s), {});
  const at = [];
  for (const want of [(e) => e.cadence || e.stress, (e) => inst === 'kinnor' && !(e.cadence || e.stress)]) {
    for (const e of events) if (want(e) && at.every((t) => Math.abs(t - e.t) >= GAP[inst])) at.push(e.t);
  }
  at.sort((a, b) => a - b);
  r = { at, length: length + 0.4 };
  _notes.set(key, r);
  return r;
}

/**
 * The phase of play_kinnor / play_nevel for one player: a function of the minutes since the section began. first: which
 * pluck of the turn he starts with (each player another string at the same note).
 */
export function playClock(inst, song, s, first = 0) {
  const L = LYRES[inst], n = L.plucks.length, { at, length } = plucksOf(inst, song, s), N = at.length;
  return (min) => {
    const sec = min * 60, turn = Math.floor(sec / length), x = sec - turn * length;
    let lo = 0, hi = N;                                   // the first note after x
    while (lo < hi) { const m = (lo + hi) >> 1; if (at[m] <= x) lo = m + 1; else hi = m; }
    const a = lo > 0 ? at[lo - 1] : at[N - 1] - length, b = lo < N ? at[lo] : at[0] + length, gap = b - a;
    // from the string let go to the hand lifted; there until it is time to go to the next one
    const up = Math.min(gap * 0.45, 0.4), down = Math.min(gap * 0.55, 0.5), u = x - a;
    const f = u < up ? (1 - PLUCK.let) * (u / up) : u > gap - down ? 1 - PLUCK.let + PLUCK.let * ((u - gap + down) / down) : 1 - PLUCK.let;
    const q = (turn * N + lo - 1 + first + PLUCK.let + f) / n;
    return q - Math.floor(q);
  };
}
