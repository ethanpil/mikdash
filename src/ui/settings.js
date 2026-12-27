// ctx.settings = { get(key), set(key, value), all(), defs, define(def), isSet(key) } — persisted as localStorage
// 'mikdash.<key>' (raw strings, so core/quality.js and core/units.js can read 'mikdash.quality' / 'mikdash.amah'
// themselves). Emits bus 'settings:change' { key, value }. Values are cached: other systems call get() per mouse event.
// In screenshot mode (shot=1) stored values are ignored so renders stay deterministic.
// Module settings (docs/interface-core.md §5) are declared with define({ key: 'module.<id>.<key>', type, values?, min?, max?, default }).

const mq = (q) => { try { return globalThis.matchMedia?.(q).matches || false; } catch { return false; } };

export const PACES = [0.5, 1, 2, 5, 10];

export const SETTING_DEFS = {
  quality: { type: 'enum', values: ['auto', 'low', 'medium', 'high', 'ultra'], def: 'auto', reload: true },
  amah: { type: 'enum', values: ['naeh', 'feinstein', 'chazonish'], def: 'naeh', reload: true },
  volume: { type: 'number', min: 0, max: 1, def: 0.8 },
  /** the background (people, birds, wind, fire) against the service's own sounds; the default is the mixer's own balance */
  ambienceVolume: { type: 'number', min: 0, max: 1, def: 0.6 },
  captions: { type: 'bool', def: true },
  musicStyle: { type: 'enum', values: ['mishnah', 'sg1612'], def: 'mishnah' },
  mouseSensitivity: { type: 'number', min: 0.2, max: 3, def: 1 },
  invertY: { type: 'bool', def: false },
  /** the battery saver: 30 frames a second, a little less sharp (core/saver.js) */
  saver: { type: 'bool', def: false },
  fov: { type: 'number', min: 40, max: 95, def: 62 },
  headBob: { type: 'bool', def: (s) => !s.get('reducedMotion') },
  /** signs over what is happening, in the view; off: the view stays clean, the Now panel and the map show it */
  labels: { type: 'bool', def: false },
  aggadah: { type: 'bool', def: true },
  reducedMotion: { type: 'bool', def: () => mq('(prefers-reduced-motion: reduce)') },
  travelWay: { type: 'enum', values: ['walk', 'run'], def: 'walk' },
  travelPace: { type: 'enum-num', values: PACES, def: 1 },
  /** how a tour goes on by itself: on foot after "Walk there" was chosen, until "Next" is */
  /** the map on a tour: 'brief' on arriving and on the way, then gone; 'stay'; 'off' */
  tourMapShow: { type: 'enum', values: ['brief', 'stay', 'off'], def: 'brief' },
  /** a phone: the small map while one walks outside a tour (src/ui/shell/walkmap.js) */
  walkMap: { type: 'bool', def: true },
  tourDrone: { type: 'bool', def: false }, // the view follows the action from the air (src/tours/drone.js)
  /** a tour goes on by itself when a stop's time is up; its words fold into one line once they have been read; its card kept that small */
  tourAuto: { type: 'bool', def: true },
  tourFold: { type: 'bool', def: true },
  tourMini: { type: 'bool', def: false },
  tourWay: { type: 'enum', values: ['auto', 'walk'], def: 'auto' },
  /** read by the player: 'drag' never captures the mouse; 'lock' (pointer lock) is an option */
  lookMode: { type: 'enum', values: ['drag', 'lock'], def: 'drag' },
  /** a thumb stick (left walks, right looks round): on by itself where fingers are the first way to point; without it a finger
   * anywhere looks round. A tap on the ground walks there in both */
  joystick: { type: 'bool', def: () => mq('(pointer: coarse)') },
  restrictedNotices: { type: 'bool', def: true },
  /** the look: 'auto' follows the scene's own hour (light by day, dark by night) */
  theme: { type: 'enum', values: ['light', 'dark', 'auto'], def: 'light' },
  textSize: { type: 'enum-num', values: [100, 115, 130, 150], def: 100 },
  contrast: { type: 'bool', def: () => mq('(prefers-contrast: more)') },
  language: { type: 'enum', values: ['en', 'he'], def: () => /[?&]lang=(he|en)\b/.exec(globalThis.location?.search || '')?.[1] || (/^(he|iw)\b/i.test(globalThis.navigator?.language || '') ? 'he' : 'en') }, // (?lang= is kept by index.html)
  /** 'simple': plain words; 'scholar': the terms, sources, measures and confidence of the research */
  level: { type: 'enum', values: ['simple', 'scholar'], def: 'simple' },
};

/** travelSpeed, an old key → travelWay + travelPace */
const SPEED_MIGRATION = {
  instant: ['walk', 1], slow: ['walk', 0.5], walk: ['walk', 1], fast: ['walk', 2], run: ['run', 1],
};

function coerce(def, v) {
  if (v === undefined || v === null) return undefined;
  if (def.type === 'bool') {
    if (typeof v === 'boolean') return v;
    if (v === 'true' || v === '1' || v === 1) return true;
    if (v === 'false' || v === '0' || v === 0) return false;
    return undefined;
  }
  if (def.type === 'number') {
    const n = typeof v === 'number' ? v : parseFloat(v);
    if (!Number.isFinite(n)) return undefined;
    return Math.min(def.max, Math.max(def.min, n));
  }
  if (def.type === 'enum') return def.values.includes(String(v)) ? String(v) : undefined;
  if (def.type === 'enum-num') { const n = +v; return def.values.includes(n) ? n : undefined; }
  if (def.type === 'select') return def.values.some(([k]) => String(k) === String(v)) ? String(v) : undefined;
  return v;
}

function parseLoose(raw) {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  const n = Number(raw);
  return raw !== '' && Number.isFinite(n) ? n : raw;
}

export function createSettings(bus, { ignoreStorage = false } = {}) {
  const cache = new Map();
  const defs = { ...SETTING_DEFS };
  const read = (key) => {
    if (ignoreStorage) return null;
    try { return globalThis.localStorage?.getItem(`mikdash.${key}`) ?? null; } catch { return null; }
  };
  const write = (key, value) => {
    if (ignoreStorage) return;
    try { globalThis.localStorage?.setItem(`mikdash.${key}`, String(value)); } catch { /* storage unavailable */ }
  };
  const remove = (key) => { try { globalThis.localStorage?.removeItem(`mikdash.${key}`); } catch { /* ignore */ } };

  // one-time migration of the old travel speed (then it is removed)
  const old = read('travelSpeed');
  if (old !== null) {
    const m = SPEED_MIGRATION[old];
    if (m && read('travelWay') === null) { write('travelWay', m[0]); write('travelPace', m[1]); }
    remove('travelSpeed');
  }

  const settings = {
    defs,
    get(key) {
      if (cache.has(key)) return cache.get(key);
      const def = defs[key];
      const raw = read(key);
      let v;
      if (def) {
        v = coerce(def, raw);
        if (v === undefined) return typeof def.def === 'function' ? def.def(settings) : def.def; // dynamic defaults stay live
      } else v = raw === null ? undefined : parseLoose(raw);
      cache.set(key, v);
      return v;
    },
    set(key, value) {
      const def = defs[key];
      const v = def ? coerce(def, value) : value;
      if (v === undefined) return false;
      const prev = settings.get(key);
      cache.set(key, v);
      write(key, v);
      if (prev !== v) bus?.emit('settings:change', { key, value: v });
      // dependent default: head-bob follows reduced motion until the user sets it explicitly
      if (key === 'reducedMotion' && prev !== v && !cache.has('headBob') && read('headBob') === null) bus?.emit('settings:change', { key: 'headBob', value: !v });
      return true;
    },
    /** is a value stored (vs. a default)? */
    isSet(key) { return read(key) !== null || (cache.has(key) && !defs[key]); },
    all() { return Object.fromEntries(Object.keys(defs).map((k) => [k, settings.get(k)])); },
    /**
     * Declare a setting (modules: key 'module.<id>.<key>'). def: { key, type: 'bool'|'number'|'enum'|'select',
     * values? (enum: strings; select: [[value, label]]), min?, max?, default }. Returns an undefine function; the stored
     * value is kept.
     */
    define(def) {
      if (!def?.key) return () => {};
      const type = def.type === 'toggle' ? 'bool' : def.type || 'bool';
      defs[def.key] = { type, values: def.values, min: def.min ?? 0, max: def.max ?? 1, def: def.default ?? def.def, module: true, ...def, type };
      cache.delete(def.key);
      return () => { if (defs[def.key]?.module) delete defs[def.key]; cache.delete(def.key); };
    },
  };
  return settings;
}
