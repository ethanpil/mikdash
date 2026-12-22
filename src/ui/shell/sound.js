// Sound on / off from one button: off keeps the volume that was set, on brings it back (and starts the audio, which a
// browser allows only inside a click or a tap).
const KEY = 'mikdash.soundVolume';
export const soundOn = (ctx) => ctx.settings.get('volume') > 0;
export function soundToggle(ctx, on = !soundOn(ctx)) {
  const S = ctx.settings;
  if (!on) {
    if (!soundOn(ctx)) return;
    try { localStorage.setItem(KEY, String(S.get('volume'))); } catch { /* ignore */ }
    S.set('volume', 0);
    return;
  }
  if (!soundOn(ctx)) {
    let v = 0.8;
    try { v = parseFloat(localStorage.getItem(KEY)) || 0.8; } catch { /* ignore */ }
    S.set('volume', v);
  }
  try { ctx.audio?.unlock?.()?.catch?.(() => {}); } catch { /* ignore */ }
}
