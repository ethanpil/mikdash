// Battery and memory care. Phones never draw more than 60 frames a second (many have 90 or 120 Hz screens). The battery
// saver (setting 'saver'; by itself while the battery is under 20 % and not charging, where the browser tells) draws 30, at a
// slightly smaller size. After the graphics memory ran out once (main.js 'mikdash.gfxReset'), and on phones with little
// memory, the next build is lighter (quality.js lean).
import { isMobile } from '../render/detect.js';

const LOW = 0.2;

export function createSaver(ctx) {
  const { engine, settings, bus, params } = ctx;
  if (params?.shot) return { active: false };
  const base = isMobile() ? 60 : 0;
  let battery = null;
  const api = { active: false, automatic: false };
  const apply = () => {
    api.automatic = !!battery && !battery.charging && battery.level < LOW;
    const was = api.active;
    api.active = !!settings?.get?.('saver') || api.automatic;
    engine.frameCap = api.active ? 30 : base;
    if (api.active !== was) bus.emit('saver:change', api);
  };
  bus.on('settings:change', (e) => { if (e?.key === 'saver') apply(); });
  apply();
  globalThis.navigator?.getBattery?.().then((b) => {
    battery = b;
    for (const ev of ['levelchange', 'chargingchange']) b.addEventListener(ev, apply);
    apply();
  }).catch(() => {});
  return api;
}
