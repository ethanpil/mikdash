// festival-common: what the three pilgrim festivals and Yom Kippur share. Loaded on their dates only
// (choreo/festival-common.js). Staged here: the court filling before the cock crows, and the Hallel with the flute. The
// golden table shown to the pilgrims (fest-table-shown) is not staged yet (docs/decisions/festivals.md "Owners").
import { festivalModule, CourtCrowd, AREAS } from './kit.js';
import { places } from '../g3/places.js';

const TEXT = {
  fills: { en: 'Before the cock crowed, the court was already full of Israel (Yoma 1:8)', he: 'לא היתה קריאת הגבר מגעת עד שהיתה עזרה מלאה מישראל' },
  hallel: { en: 'The Hallel. On twelve days of the year the flute plays before the altar (Arachin 2:3)', he: 'בִּשְׁנֵים עָשָׂר יוֹם בַּשָּׁנָה הֶחָלִיל מַכֶּה לִפְנֵי הַמִּזְבֵּחַ' },
};
const FLUTES = 40, FLUTE_STEP = 0.22;   // phrases of the flute, minutes apart (one phrase is 6 s) ⚙
const FULL = 60;                 // minutes the stream goes on until the court is full (FESTIVAL_ACTIONS)
/** the west or the east half of a strip */
const half = (id, east) => { const A = AREAS[id], x = (A.min[0] + A.max[0]) / 2; return { ...A, min: [east ? x : A.min[0], A.min[1]], max: [east ? A.max[0] : x, A.max[1]] }; };

export default festivalModule({
  importance: 2,
  bounds: [[240, 263, 6], [300, 398, 24]],
  parts: {
    'fest-court-fills': {
      lead: 0, lag: 116,        // the people stay on through the morning tamid ⚙
      init: ({ sim }) => ({
        // four bands fill one after another, so the court is seen to fill
        bands: ['israelSouth', 'israelNorth', 'israelSouth', 'israelNorth'].map((a, i) => new CourtCrowd(sim, half(a, i > 1), { count: 24, seed: 10 + i })),
        women: ['womenWest'].map((a) => new CourtCrowd(sim, a, { count: 40, roles: { woman: 5, child: 1 }, seed: 20 })),
        stream: new CourtCrowd(sim, 'nikanorIn', { count: 12, seed: 30, room: false }),
      }),
      update({ say }, m, S, ev) {
        S.bands.forEach((b, i) => { if (m > 3 + (i * FULL) / 4) b.show('stand'); });
        if (m > 8) S.women[0].show('stand');
        if (m > 0.3 && m < FULL) S.stream.show('walk');
        say('fest-fills', ev.t0 + 1, [250, 340, 13.5], TEXT.fills, { id: 'fest-fills', dur: 9, range: 90 });
      },
    },
    'fest-hallel': {
      lead: 3, lag: 4,
      init: ({ ctx, sim }) => {
        const P = places(ctx);
        return {
          P,
          levites: sim.pool({ name: 'hallel-levites', role: 'levi', count: 12, seed: 0x9100, importance: 2 }),
          flutes: sim.pool({ name: 'hallel-flutes', role: 'levi', count: 2, seed: 0x9120, importance: 3, prop: 'chalil' }),
          people: ['israelSouth', 'israelNorth'].map((a, i) => new CourtCrowd(sim, a, { count: 40, seed: 40 + i })),
        };
      },
      update({ say }, m, S, ev) {
        const D = S.P.duchan, on = m > 0.5 && m < 9.8;
        for (let i = 0; i < 12; i++) {
          const y = 330.5 + (i - 5.5) * 2.1 + (i < 6 ? -1.2 : 1.2);
          S.levites.slot(i).show(true).place(D.X, y, S.P.duchanZ(D.X)).heading(270).pose(on ? 'sing' : 'stand');
        }
        // the flutes stand on the pavement before the choir, toward the altar (Arachin 2:3 "before the altar") ⚙
        for (let i = 0; i < 2; i++) S.flutes.slot(i).show(true).place(D.efX - 2.2, 330.5 + (i ? 3.2 : -3.2), S.P.AZ).heading(270).pose(on ? 'play_chalil' : 'stand').prop('chalil');
        for (const c of S.people) c.show('stand');
        say('fest-hallel', ev.t0 + 0.55, [240, 330.5, 16], TEXT.hallel, { id: 'fest-hallel', dur: 9, range: 90 });
        for (let i = 0; i < FLUTES; i++) say(`fest-flute-${i}`, ev.t0 + 0.6 + i * FLUTE_STEP, [240, 330.5, 16], null, { sound: ['chalil', [D.efX - 2.2, 330.5 + (i % 2 ? 3.2 : -3.2), 17]] });
      },
    },
  },
});
