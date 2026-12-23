// Rosh Hashana (Rosh Hashana 2:5–7, 3:3–5): the witnesses of the new moon before the court, which sits in the Chel on a festival
// (sanhedrin.js seats it, from the beginning of rh-new-moon), and the shofar between two trumpets before the Nikanor gate.
import { festivalModule, CourtCrowd } from '../festival/kit.js';
import { Script, evalScript, walkPhaseFn } from '../g3/script.js';
import { Script as Walk, runScripts } from '../g2/lib.js';
import { places } from '../g3/places.js';
import { SHOFAR_SET } from '../../../audio/timeline.js';

// ------------------------------------------------------------------------------------------------ the new moon
const JUDGES = [32.6, 381, 3.2];                  // the front row, on the steps of the Gazit's flight
const STAND = [[26.2, 380.9, 0], [26.2, 379.7, 0]], WAIT = [19.4, 371.6, 0];
const SANCTIFY = 40;                               // FESTIVAL_ACTIONS 'rh-new-moon'
const T1 = { en: '"Tell us how you saw the moon: before the sun or behind it? North of it or south? How high was it, and which way did it lean?" (Rosh Hashana 2:6)', he: 'אֱמֹר, כֵּיצַד רָאִיתָ אֶת הַלְּבָנָה: לִפְנֵי הַחַמָּה אוֹ לְאַחַר הַחַמָּה? לִצְפוֹנָהּ אוֹ לִדְרוֹמָהּ? כַּמָּה הָיָה גָּבוֹהַּ, וּלְאַיִן הָיָה נוֹטֶה?' };
const T2 = { en: 'Then the second is brought in and asked the same. If their words agree, their testimony stands (Rosh Hashana 2:6)', he: 'וְאַחַר כָּךְ הָיוּ מַכְנִיסִים אֶת הַשֵּׁנִי וּבוֹדְקִים אוֹתוֹ. אִם נִמְצְאוּ דִבְרֵיהֶם מְכֻוָּנִים, עֵדוּתָן קַיֶּמֶת' };
const T3 = { en: 'The head of the court says: "It is sanctified!" (Rosh Hashana 2:7)', he: 'רֹאשׁ בֵּית דִּין אוֹמֵר: מְקֻדָּשׁ!' };
const T4 = { en: 'And all the people answer after him: "Sanctified! Sanctified!"', he: 'וְכָל הָעָם עוֹנִין אַחֲרָיו: מְקֻדָּשׁ! מְקֻדָּשׁ!' };

/** the two witnesses: each in his turn before the judges, his hand showing how the moon stood; then both to hear the word */
function witnesses(t0) {
  const A = Script.from(t0 - 2, [17.6, 362, 0], 0, 'witness1'), B = Script.from(t0 - 2, [18.6, 361, 0], 0, 'witness2');
  const tell = (S, until) => {
    for (let k = 0; S.now() < until - 0.9; k++) {
      S.until(Math.min(until, S.now() + 1.1 + 0.5 * (k % 3)), { pose: 'stand', face: JUDGES, sway: 4, seed: k });
      // north or south of the sun, and how high
      S.until(Math.min(until, S.now() + 0.45 + 0.2 * (k % 2)), { pose: 'point', heading: k % 3 === 1 ? 300 : k % 3 === 2 ? 240 : 272 });
    }
    S.until(until, { pose: 'stand', face: JUDGES });
  };
  A.walk([[19, 370, 0], [22, 378, 0], STAND[0]], { speed: 1 });
  B.walk([WAIT], { speed: 0.9 });
  tell(A, t0 + 10);
  A.walk([[22, 377, 0], [20.6, 372.6, 0]], { speed: 0.9 });
  B.until(t0 + 10.2, { pose: 'stand', heading: 40, sway: 14, seed: 3 });
  B.walk([[21.4, 377, 0], STAND[0]], { speed: 0.9 });
  tell(B, t0 + 20);
  B.walk([[24.4, 382.4, 0]], { speed: 0.7 });
  A.until(t0 + 20.2, { pose: 'stand', heading: 40, sway: 12, seed: 4 });
  A.walk([[22.6, 377.6, 0], [24.4, 379.4, 0]], { speed: 0.9 });
  for (const S of [A, B]) { S.until(t0 + SANCTIFY + 3 + (S === A ? 0 : 0.1), { pose: 'stand', face: JUDGES, sway: 6, seed: 5 }); S.walk([[22, 377, 0], [18.6, 366, 0], [18, 352, 0]], { speed: 1 }); }
  return [A, B];
}

// ------------------------------------------------------------------------------------------------ the shofar
const AT = [268.6, 330.5, 13.5];                 // the head of the fifteen steps, where the women's court sees them ⚙
const MOUTH = [AT[0], AT[1], AT[2] + 3.2];
// Each time one set, teki'ah teru'ah teki'ah: three of three (Rosh Hashana 4:9). Minutes into the event (FESTIVAL_ACTIONS
// 'rh-shofar'); the figures blow for as long as the set is heard (audio/timeline.js), at the clock's own pace.
const BLASTS = [0.7, 4, 7.5], RAISE = 0.03, END = SHOFAR_SET.at(-1), LONG = (END.t1 + 0.4) / 60, SHORT = (END.brass[1] + 0.4) / 60, END_AT = 9.4;
const TEXT = { en: 'The shofar sounds long and the trumpets short, for the commandment of the day is the shofar (Rosh Hashana 3:3)', he: 'שׁוֹפָר מַאֲרִיךְ וַחֲצוֹצְרוֹת מְקַצְּרוֹת, שֶׁמִּצְוַת הַיּוֹם בַּשּׁוֹפָר' };

/** the three: out of the court by the great gate to the head of the steps, the blasts, and in again */
function blowers(P, e) {
  const [W, ...out] = [P.doors.medichin, ...P.way.medichinOut.slice(0, 2), [203.4, 279.5, 16], [207.5, 275.4, 16], [231, 272, 16], [237.6, 298, 16], [239.5, 324, 16], [250, 330.5, 13.5]];
  return [0, -1, 1].map((d) => {
    const props = [d ? 'trumpet' : 'shofar_gold', null], at = [AT[0], AT[1] + d * 1.9, AT[2]], lane = (p) => [p[0], p[1] + d * 0.9, p[2]];
    const S = Walk.from(e - 1.7 + 0.04 * (d + 1), W, 0, 'blower').walk([...out.slice(0, -1), lane(out.at(-1)), at], { speed: 1.0, props, zExact: false });
    for (const b of BLASTS) S.until(e + b - RAISE, { pose: 'stand', heading: 90, props, sway: 3, seed: 4 + d }).until(e + b + (d ? SHORT : LONG), { pose: d ? 'blow_trumpet' : 'blow_shofar', heading: 90, props });
    S.until(e + END_AT + 0.04 * (d + 1), { pose: 'stand', heading: 90, props });
    return S.walk([lane(out.at(-1)), ...out.slice(0, -1).reverse(), W], { speed: 1.05, props, zExact: false }).hide(S.now() + 0.01);
  });
}

export default festivalModule({
  importance: 3,
  bounds: [[8, 300, 0], [300, 400, 20]],
  parts: {
    'rh-new-moon': {
      lead: 2, lag: 6,
      init: ({ sim }) => ({
        two: sim.pool({ name: 'rh-witnesses', role: 'israelite', count: 2, seed: 0x9220, importance: 3 }), out: {}, fns: [],
        people: [
          new CourtCrowd(sim, { min: [8, 384], max: [19, 396], z: 0, heading: 105 }, { count: 24, seed: 63, roles: { israelite: 5, elder: 1, child: 0.6 } }),
          new CourtCrowd(sim, { min: [6, 366], max: [15.6, 377], z: 0, heading: 72 }, { count: 22, seed: 64, roles: { israelite: 5, elder: 1, child: 0.6 } }),
        ],
      }),
      plan: (k, ev) => witnesses(ev.t0),
      update({ ctx, say, t }, m, S, ev) {
        S.plan?.forEach((s, i) => {
          const q = S.two.slot(i);
          evalScript(s, t, S.out, (S.fns[i] ||= walkPhaseFn(ctx, q)));
          if (S.out.vis) q.show(true).place(S.out.X, S.out.Y, S.out.Z).heading(S.out.h).pose(S.out.pose, S.out.ph);
        });
        const glad = m > SANCTIFY + 0.12 && m < SANCTIFY + 0.7;
        for (const c of S.people) c.show(glad ? 'raise_hands' : 'stand');
        const o = { id: 'rh-new-moon', dur: 10, range: 40 };
        say('rh-ask', ev.t0 + 1, STAND[0], T1, o);
        say('rh-ask2', ev.t0 + 11, STAND[0], T2, o);
        say('rh-holy', ev.t0 + SANCTIFY, JUDGES, T3, { ...o, dur: 5 });
        say('rh-holy2', ev.t0 + SANCTIFY + 0.12, JUDGES, T4, { ...o, dur: 7 });
      },
    },
    'rh-shofar': {
      lead: 3, lag: 3,
      init: ({ ctx, sim }) => ({
        P: places(ctx), out: {}, f: [],
        three: sim.pool({ name: 'rh-shofar', role: 'kohen', count: 3, seed: 0x9201, importance: 3 }),   // the shofar, and a trumpet at either side
        people: [new CourtCrowd(sim, 'israelSouth', { count: 40, seed: 60 }), new CourtCrowd(sim, 'israelNorth', { count: 40, seed: 61 }), new CourtCrowd(sim, 'womenWest', { count: 60, seed: 62, roles: { israelite: 3, woman: 3, child: 1 } })],
      }),
      plan: (k, ev, S) => blowers(S.P, ev.t0),
      update({ ctx, t, say }, m, S, ev) {
        // (in the last teki'ah the trumpets are let down while the shofar goes on)
        runScripts(ctx, S.three, S.plan, t, S.out, S.f);
        for (const c of S.people) c.show('stand');
        BLASTS.forEach((b, i) => say(`rh-shofar-${i}`, ev.t0 + b, AT, i ? null : TEXT, { id: 'rh-shofar', dur: 10, range: 120, sound: ['shofar-set', MOUTH] }));
      },
    },
  },
});
