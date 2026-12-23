// The healed metzora's asham at Sha'ar Nikanor (Negaim 14:7–10): the rite's clock and the walk of the kohen who takes
// its blood in a vessel to the altar (the NE corner, then the SW, below the red line, the rest on the southern yesod —
// Zevachim 5:5). nikanor-stations stages it; private-offerings (G5) books the altar's corners for exactly the minutes this
// kohen holds them, before it lays the day's offerings — so both read the same pure itinerary from here.
import { landing } from '../../../people/contents.js';
import { Itin } from './lib.js';
import { altarCorner, southernYesod, thrown } from '../g2/blood.js';
import { stations } from '../g5/beast.js';

/** the rite's clock, minutes from the metzora event's start — the sources give the order, the minutes are ⚙ */
export const METZORA_T = { atGate: 15, wave: [16, 16.9], lean: [17.05, 17.75], lead: 17.85, slaughter: 19.0, blood: 19.52, bohen: [20.6, 22.6], oil: [23.6, 28] };

// Pinchas' chamber door to Ezrat Yisrael (the kohanim's way in and out) ⚙
export const PINCHAS = [[251.5, 341.5, 13.5], [246.6, 341.5, 13.5], [246.2, 337.0, 13.5]];
// the asham: from Nikanor over the duchan to its ring in the north ⚙
export const TO_RING = [[253.4, 330.0, 13.5], [246.0, 334.6, 13.5], [244.4, 335.0, 13.5], [241.6, 336.2, 16], [234.5, 345.5, 16], [230.6, 352.4, 16], [229.8, 354.4, 16]];
/** … where it lies bound, and the men round it (g5/beast.js: as at every slaughter) */
export const ASHAM = [229.6, 355.4, 16], AT_RING = stations('lamb', ASHAM);
// the asham's blood to the altar: the NE corner and the SW corner below the red line, the rest on the southern yesod
// (g2/blood.js: where every offering's blood is thrown from)
const BASE = { yesod: { min: [201, 305.5], max: [233, 337.5] } }, cNE = altarCorner(BASE, 'ne'), cSW = altarCorner(BASE, 'sw'), YS = southernYesod(BASE);
export const NE = cNE.stand, SW = cSW.stand;
export const BLOOD_WAY = [AT_RING.recv.p, AT_RING.recvIn, [231.5, 351, 16], [235.6, 345, 16], NE];
export const NE_TO_SW = [NE, [236.2, 318, 16], [236.2, 273.0, 16], [206.5, 273.0, 16], [203.6, 279, 16], [199.4, 300.6, 16], SW];
export const SW_BACK = [YS.stand, [199.4, 300.6, 16], [203.6, 279, 16], [206.5, 273.0, 16], [236.2, 273.0, 16], [236.2, 318, 16], [241.6, 326.6, 16], [244.4, 327.0, 13.5], [252.2, 328.4, 13.5]];

/** where the log of oil stands while the blood is brought: the man who set it down stood here, facing so ⚙ */
export const FLASK = { at: [252.2, 328.4, 13.5], h: 250 };
/** … and the minutes a man takes to bend for it and come up */
export const TAKE = 0.08;
/** the touching of the ear, the thumb and the toe (minutes for each) with the blood, and after the oil (from its beginning) ⚙ */
export const TOUCH = { blood: 0.66, oil: 1.55, each: 0.55, head: 3.4 };

/** minutes from the event's start at which the vessel kohen's itinerary begins (out of Pinchas' door) */
export const VESSEL_START = METZORA_T.atGate - 1.5;

/**
 * Kohen B: out of Pinchas' door with the mizrak; waits; follows to the ring; receives; the NE and SW corners; back for
 * the oil (Negaim 14:8–10). Minutes from VESSEL_START. Pure: the same itinerary for the stager and for G5's booking.
 */
export function vesselKohen(T = METZORA_T) {
  const C0 = VESSEL_START;
  const KB = new Itin();
  KB.walkTo([...PINCHAS, [251.4, 334.6, 13.5]], 1.1, { prop: 'mizrak_silver' });
  KB.stand(T.lead + 0.15 - C0, 300, { prop: 'mizrak_silver' });
  KB.walkTo([[251.4, 334.6, 13.5], ...TO_RING.slice(1, -1), AT_RING.recvIn, AT_RING.recv.p], 1.0, { prop: 'mizrak_silver' });
  const bRing = KB.T;
  KB.stand(Math.max(0.05, T.blood - 0.34 - C0 - bRing), AT_RING.recv.h, { prop: 'mizrak_silver' });
  KB.stand(0.34, AT_RING.recv.h, { pose: 'receive', phase: (q, m) => Math.min(1, (m ?? 0) / 0.28), prop: landing('mizrak_silver:blood/0>0.8', ...AT_RING.slay.throat) });
  const bBlood = KB.T;
  const MZ = (f) => ({ prop: `mizrak_silver:blood/${f}` }), one = (q) => q;
  KB.walkTo(BLOOD_WAY, 1.1, MZ(0.8));
  KB.stand(0.12, cNE.h, { pose: 'throw', phase: one, prop: thrown('mizrak_silver', 0.8, 0.5, cNE.at) });
  KB.stand(0.1, cNE.h, MZ(0.5));
  KB.walkTo(NE_TO_SW, 1.15, MZ(0.5));
  KB.stand(0.12, cSW.h, { pose: 'throw', phase: one, prop: thrown('mizrak_silver', 0.5, 0.3, cSW.at) });
  KB.stand(0.1, cSW.h, MZ(0.3));
  KB.walkTo([SW, YS.stand], 0.7, MZ(0.3));
  KB.stand(0.14, (Math.atan2(YS.at[0] - YS.stand[0], YS.at[1] - YS.stand[1]) * 180) / Math.PI, { pose: 'pour_out', phase: one, prop: thrown('mizrak_silver', 0.3, 0, YS.at) });
  // the emptied vessel in his left hand; at the gate he takes up the log of oil from where his colleague stood it
  KB.walkTo(SW_BACK, 1.15, { prop: 'mizrak_silver:none' });
  const bBack = KB.T;
  KB.stand(Math.max(0.3, T.oil[0] - 0.55 - C0 - bBack), 90, { prop: null, left: 'mizrak_silver:none' });
  KB.stand(0.55 * TAKE, FLASK.h, { pose: 'reach_down', phase: (q) => 0.55 * q, prop: null, left: 'mizrak_silver:none' });
  const bFlask = KB.T;
  KB.stand(0.45 * TAKE, FLASK.h, { pose: 'reach_down', phase: (q) => 0.55 + 0.45 * q, prop: 'oil_flask', left: 'mizrak_silver:none' });
  KB.stand(0.12, FLASK.h, { prop: 'oil_flask', left: 'mizrak_silver:none' });
  KB.walkTo([FLASK.at, [253.0, 329.2, 13.5]], 0.6, { prop: 'oil_flask', left: 'mizrak_silver:none' });
  KB.stand(Math.max(0.05, T.oil[0] - C0 - KB.T), 50, { at: [253.0, 329.2, 13.5], prop: 'oil_flask', left: 'mizrak_silver:none' });
  KB.stand(0.3, 50, { at: [253.0, 329.2, 13.5], pose: 'pour', phase: (q) => q, prop: landing('oil_flask:oil/0.8>0.5', 253.56, 329.67, 15.7), left: 'mizrak_silver:none' });
  KB.stand(T.oil[1] - T.oil[0] + 1.2, 70, { at: [253.0, 329.2, 13.5], prop: 'oil_flask:oil/0.5', left: 'mizrak_silver:none' });
  KB.walkTo([[253.0, 329.2, 13.5], [250.0, 336.0, 13.5], ...[...PINCHAS].reverse()], 1.1, { prop: 'oil_flask:oil/0.5', left: 'mizrak_silver:none' });
  KB.done();
  return { it: KB, flask: bFlask, blood: [bBlood, bBack] };
}

const _s = {};
/**
 * The minutes [a, b] (absolute, from the event's start w0) in which the vessel kohen is within r amot of each place
 * { c: [X, Y], r, z: [z0, z1] } while he takes the blood round the altar — sampled every 0.01 min, edges refined by
 * bisection to 1e-4 min. null for a place he never reaches.
 */
export function vesselAt(w0, places, T = METZORA_T) {
  const { it, blood } = vesselKohen(T);
  const t0 = w0 + VESSEL_START;
  const inside = (u, P) => { it.sample(u, _s); return _s.Z > P.z[0] && _s.Z < P.z[1] && Math.hypot(_s.X - P.c[0], _s.Y - P.c[1]) < P.r; };
  const edge = (a, b, P, inA) => { for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (inside(m, P) === inA) a = m; else b = m; } return (a + b) / 2; };
  return places.map((P) => {
    let a = NaN, b = NaN, prev = inside(blood[0], P), u0 = blood[0];
    for (let u = blood[0] + 0.01; u <= blood[1] + 1e-9; u += 0.01) {
      const cur = inside(u, P);
      if (cur && !prev && !(a === a)) a = edge(u0, u, P, false);
      if (!cur && prev) b = edge(u0, u, P, true);
      prev = cur; u0 = u;
    }
    if (prev && !(b === b)) b = blood[1];
    return a === a && b === b ? [t0 + a, t0 + b] : null;
  });
}
