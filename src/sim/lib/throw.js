// Thrown on the altar's fire (Tamid 7:3 "zorkan"): what a kohen throws leaves his hands part way through the movement, and
// from that moment it is the fire's (world/altar/burning.js, ctx.altarFire.lay). The choreographies' timelines (g2/lib.js
// Script, g5/track.js Track) split a 'toss' or 'throw' of something that burns at LET_GO, empty his hands from there — the
// vessel it was in stays — and note the throw in `.thrown`; thrownItems() makes the fire's list of them.
export const LET_GO = 0.5625;
const BURNS = /^(limb|bird|dove|solet|eimurim|entrails|bull_|chavitin)/;
const VESSEL = /^(solet|eimurim|eimurim_goat|entrails_bazach|chavitin)(:|$)/;
/** does a hand's prop go on the fire? (not the mizrak whose blood is thrown on the wall) */
export const burns = (name) => !!name && BURNS.test(name);
/** what is left in the hand: the empty vessel, or nothing */
export const emptied = (name) => (!name ? null : VESSEL.test(name) ? `${name.split(':')[0]}_empty` : burns(name) ? null : name);

/**
 * throws: [{ t, at: [X, Y, Z] (his place), h, pose, props: [right, left] }] → the items for ctx.altarFire.lay: only those
 * thrown from the altar (its sovev and top, not the ash place's fire below). o: extra fields for each (burn …).
 */
export function thrownItems(throws, o = {}) {
  const out = [];
  for (const w of throws) {
    if (w.at[2] < 20 || w.at[1] < 300) continue;
    const a = w.h * Math.PI / 180, fx = Math.sin(a), fy = Math.cos(a), bird = w.props.some((n) => /^dove/.test(n || ''));
    // the hands at that moment (people/clips.js toss: 1.27 m up, 0.46 m before him; throw: a little lower)
    const two = w.props[0] && w.props[1], up = w.pose === 'throw' ? 2.5 : 2.65, fw = w.pose === 'throw' ? 1.15 : 1.0;
    w.props.forEach((name, q) => {
      if (!burns(name) || /^dove_crop/.test(name)) return;            // (the crop goes to the ash place: Vayikra 1:16)
      const s = two ? (q ? -0.32 : 0.32) : 0;
      // a bird's head, then its body (Vayikra 1:15–17; Zevachim 6:5)
      out.push({ name: bird ? (w.n ? 'bird' : 'bird_head') : name, t: (((w.t % 1440) + 1440) % 1440) + 0.003 * q, h: w.h, from: [w.at[0] + fx * fw + fy * s, w.at[1] + fy * fw - fx * s, w.at[2] + up], ...o });
    });
  }
  return out;
}
/** hand the throws of these timelines (Script | Track; empty places allowed) to the altar's fire as `owner`'s for the date */
export function layThrown(ctx, owner, lines, o) {
  ctx.altarFire?.lay(owner, thrownItems(lines.flatMap((s) => s?.thrown || []), o));
}
