// The recorded background sounds (docs/decisions/sound-recordings.md): public-domain field recordings prepared by
// tools/bake/sounds.py → public/assets/audio/*.mp3. They are levelled as the synthesised buffers are, so library.js's
// levels hold for both. Fetched only when a sound is first asked for, and never before the first view ('firstFrame');
// decoded at a low rate (nothing in them lies above 12 kHz that is worth a phone's memory).
import { RECORDINGS } from './recordings-data.js';

/** decode rate per tier (Hz) */
const RATE = { low: 24000, medium: 32000, high: 32000, ultra: 32000 };

/** which recording a loop or cue plays (null: it is synthesised) */
export function recordingFor(kind, id, opts = {}) {
  if (kind === 'loop') {
    switch (id) {
      case 'wind': return 'wind';
      case 'sparrows': return 'sparrows';
      case 'night-insects': return 'insects';
      case 'water-channel': return 'water';
      case 'torch': return 'campfire';
      case 'fire': return (opts.size ?? 1) < 0.6 ? 'campfire' : 'fire';
      case 'crowd-murmur': return opts.far ? 'crowd-far' : 'crowd-court';
      default: return null;
    }
  }
  if (kind === 'cue') return { songbird: 'songbird', doves: 'dove', swifts: 'swift', sheep: 'sheep' }[id] || null;
  return null;
}
/** the sounds the synthesiser can stand in for when their file cannot be had; the others are then silent */
const SYNTH_TOO = new Set(['wind', 'water-channel', 'torch', 'fire']);
export const hasSynth = (id) => SYNTH_TOO.has(id);

/** the take of a one-shot for variant v: { name, take } — sheep by kind (lamb | ram; a ewe or a goat: any) */
export function takeFor(id, opts = {}) {
  const name = recordingFor('cue', id, opts), R = RECORDINGS[name];
  if (!R?.takes) return null;
  const set = R.sets?.[opts.kind] || R.takes.map((_, i) => i);
  return { name, take: set[(opts.v | 0) % set.length] };
}

export class Recordings {
  /** ready: Promise after which files may be fetched (the first view is drawn) */
  constructor({ tier = 'medium', ready = Promise.resolve(), base = `${import.meta.env?.BASE_URL ?? '/'}assets/audio/` } = {}) {
    this.tier = tier; this.ready = ready; this.base = base;
    this.shots = new Map(); // name → Promise<AudioBuffer[]>: a file's takes, cut once
    this.stats = { files: 0, bytes: 0, failures: 0 };
  }

  async decode(name) {
    await this.ready;
    const r = await fetch(`${this.base}${name}.mp3`);
    if (!r.ok) throw new Error(`${name}.mp3: ${r.status}`);
    const data = await r.arrayBuffer();
    this.stats.files++; this.stats.bytes += data.byteLength;
    let oc;
    try { oc = new OfflineAudioContext(1, 1, RATE[this.tier] || 32000); } catch { oc = new OfflineAudioContext(1, 1, 44100); }
    return oc.decodeAudioData(data);
  }

  /** Promise<AudioBuffer> for a loop or a cue that recordingFor() names */
  async load(kind, id, opts = {}) {
    try {
      if (kind === 'loop') {
        const name = recordingFor(kind, id, opts), R = RECORDINGS[name];
        return slice(await this.decode(name), R.start, R.len);
      }
      const { name, take } = takeFor(id, opts);
      let p = this.shots.get(name);
      if (!p) {
        p = this.decode(name).then((b) => RECORDINGS[name].takes.map(([t, d]) => slice(b, t - 0.04, d + 0.12)));
        this.shots.set(name, p);
        p.catch(() => this.shots.delete(name));
      }
      return (await p)[take];
    } catch (e) { this.stats.failures++; throw e; }
  }

  setTier(tier) { if ((RATE[tier] || 32000) !== (RATE[this.tier] || 32000)) this.shots.clear(); this.tier = tier; }
}

function slice(b, start, len) {
  const sr = b.sampleRate, a = Math.max(0, Math.round(start * sr)), n = Math.min(Math.round(len * sr), b.length - a);
  const out = new AudioBuffer({ length: n, numberOfChannels: b.numberOfChannels, sampleRate: sr });
  for (let c = 0; c < b.numberOfChannels; c++) out.copyToChannel(b.getChannelData(c).subarray(a, a + n), c);
  return out;
}
