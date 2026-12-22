// Rosh Hashana (Rosh Hashana 2:5–7, 3:3). An example of figures in a scene of a few minutes: the shofar between two
// trumpets before the Nikanor gate. rh-new-moon (the witnesses, the court) is still to be staged (docs/decisions/festivals.md).
import { festivalModule, CourtCrowd } from '../festival/kit.js';

const AT = [268.6, 330.5, 13.5];                 // the head of the fifteen steps, where the women's court sees them ⚙
const BLASTS = [0.7, 4, 7.5], LONG = 1.5;         // minutes into the event (FESTIVAL_ACTIONS 'rh-shofar')
const TEXT = { en: 'The shofar sounds long and the trumpets short, for the commandment of the day is the shofar (Rosh Hashana 3:3)', he: 'שׁוֹפָר מַאֲרִיךְ וַחֲצוֹצְרוֹת מְקַצְּרוֹת, שֶׁמִּצְוַת הַיּוֹם בַּשּׁוֹפָר' };

export default festivalModule({
  importance: 3,
  bounds: [[244, 300, 6], [300, 360, 20]],
  parts: {
    'rh-shofar': {
      lead: 3, lag: 3,
      init: ({ sim }) => ({
        shofar: sim.pool({ name: 'rh-shofar', role: 'kohen', count: 1, seed: 0x9201, importance: 3 }),
        trumpets: sim.pool({ name: 'rh-trumpets', role: 'kohen', count: 2, seed: 0x9210, importance: 3 }),
        people: [new CourtCrowd(sim, 'israelSouth', { count: 40, seed: 60 }), new CourtCrowd(sim, 'israelNorth', { count: 40, seed: 61 }), new CourtCrowd(sim, 'womenWest', { count: 60, seed: 62, roles: { israelite: 3, woman: 3, child: 1 } })],
      }),
      update({ say }, m, S, ev) {
        const k = BLASTS.findIndex((b) => m >= b && m < b + LONG);
        // the shofar goes on after the trumpets have stopped
        const horn = k >= 0, trumpet = k >= 0 && m < BLASTS[k] + LONG * 0.4;
        S.shofar.slot(0).show(true).place(AT[0], AT[1], AT[2]).heading(90).prop('shofar').pose(horn ? 'blow_shofar' : 'stand');
        for (let i = 0; i < 2; i++) S.trumpets.slot(i).show(true).place(AT[0], AT[1] + (i ? 1.9 : -1.9), AT[2]).heading(90).prop('trumpet').pose(trumpet ? 'blow_trumpet' : 'stand');
        for (const c of S.people) c.show('stand');
        // the audio has no shofar yet: the trumpets are heard (docs/decisions/festivals.md "Sounds")
        BLASTS.forEach((b, i) => say(`rh-shofar-${i}`, ev.t0 + b, AT, i ? null : TEXT, { id: 'rh-shofar', dur: 10, range: 120, sound: ['trumpet-set', AT] }));
      },
    },
  },
});
