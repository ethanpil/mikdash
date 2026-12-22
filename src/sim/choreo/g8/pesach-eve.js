// The eve of Pesach (Pesachim 1:5, 5:5–10). An example of an object that exists on this date only and changes at a set
// minute: the two loaves on the roof of the stoa. The other events of the day (ep-group-1 … ep-washing) are still to be
// staged: add a part for each (docs/decisions/festivals.md).
import { CylinderGeometry } from 'three';
import { festivalModule, datedSet } from '../festival/kit.js';
import { m2w } from '../../../core/units.js';
import { since } from '../../lib/core.js';

const ROOF = 21.67;                               // the top of the roof's parapet, where all can see them ⚙
const LOAVES = [[247, 478.4], [253, 478.4]];
const TEXT = [
  { en: 'One loaf is taken away: stop eating leaven, but do not burn it yet (Pesachim 1:5)', he: 'נִטְּלָה אַחַת, תּוֹלִין, לֹא אוֹכְלִין וְלֹא שׂוֹרְפִין' },
  { en: 'Both are taken away: now all the people burn their leaven (Pesachim 1:5)', he: 'נִטְּלוּ שְׁתֵּיהֶן, הִתְחִילוּ כָּל הָעָם שׂוֹרְפִין' },
];
/** a round flat loaf, 0.6 m across: far larger than a loaf is, so that it can be seen from the Mount ⚙ */
function loaf(X, Y) {
  const g = new CylinderGeometry(0.26, 0.3, 0.14, 24, 1);
  const p = m2w(X, Y, ROOF);
  return g.translate(p.x, p.y + 0.07, p.z);
}

export default festivalModule({
  importance: 1,
  bounds: [[230, 440, 0], [270, 480, 22]],
  parts: {
    'ep-two-loaves': {
      lead: 230, lag: 0,                          // they lie there from the morning
      init: ({ ctx }) => ({ sets: LOAVES.map((at, i) => datedSet(ctx, `ep.loaf-${i}`, (b) => b.geo(loaf(...at), 'terrain_soil'))) }),
      plan: ({ z }) => ({ taken: [4, 5].map((h) => z.sunrise + (h * (z.sunset - z.sunrise)) / 12) }),
      update({ ctx, t, say }, m, S) {
        void ctx;
        S.plan.taken.forEach((tk, i) => {
          S.sets[i].show(since(t, tk) > 720);     // still before the minute it is taken
          say(`ep-loaf-${i}`, tk + 0.02, [250, 480, 20], TEXT[i], { id: 'ep-loaf', dur: 9, range: 140 });
        });
      },
      hide: (k, S) => { for (const s of S.sets) s.show(false); },
    },
  },
});
