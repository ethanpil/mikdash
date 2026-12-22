// Group G7 — the musaf of the festivals: the module's body (choreo/festival-musaf.js registers it). The rounds and their
// plans are g7/rounds.js, the figures g7/stage.js, the concert g7/concert.js. Its figures are made only on a date that
// has a musaf of its own.
import { buildFestivalMusaf } from './rounds.js';
import { concertOf } from './concert.js';
import { createMusafStage } from './stage.js';
import { say } from '../g6/common.js';
import { festivalMusaf as inspectHooks } from '../describe/rosh-chodesh.js';

/** the song the audio has for a festival's musaf: Psalm 81 is Rosh Hashana's own (Rosh Hashana 30b), else a stand-in ⚙ */
export const FEST_SONG = 'psalm-81';

/** the plan of the date, cached on the runtime's generation */
export function festPlan(ctx, sim) {
  const c = ctx.__g7fest;
  if (c && c.gen === sim.generation) return c.plan;
  let plan = null;
  try { plan = buildFestivalMusaf(ctx, sim); } catch (e) { console.warn('[sim] g7 festival musaf plan failed', e); }
  ctx.__g7fest = { gen: sim.generation, plan, concert: undefined };
  return plan;
}

/** for libation-song (g3/song.js): the concert at the last round's wine (concert.js concertOf) */
export function festConcert(ctx, sim) {
  const P = festPlan(ctx, sim), c = ctx.__g7fest;
  if (!P) return null;
  if (c.concert === undefined) c.concert = concertOf(ctx, sim, P.last, { song: FEST_SONG, event: 'fest-musaf-song' });
  return c.concert;
}

const TEXT = {
  brought: { en: 'The musaf of the festival comes in by Sha\'ar HaKorban, each animal led by a kohen', he: 'וְהִקְרַבְתֶּם אִשֶּׁה עֹלָה לַה׳' },
  cut: { en: 'After the morning tamid, the musaf: every burnt offering is done as the tamid, in the north (Rambam TuM 7:1–2)', he: 'מַקְרִיבִין מוּסָף אַחַר תָּמִיד שֶׁל שַׁחַר' },
  goat: { en: 'The goat of the festival: its blood is put on the four horns of the altar, and what is left on the southern base (Zevachim 5:3)', he: 'שְׂעִירֵי רָאשֵׁי חֳדָשִׁים וְשֶׁל מוֹעֲדוֹת' },
  laid: { en: 'The limbs of a musaf are laid on the lower half of the ramp, on its east side (Rambam TuM 6:3)', he: 'וְשֶׁל מוּסָפִין נִתָּנִין מֵחֲצִי כֶּבֶשׁ וּלְמַטָּה בְּמִזְרָחוֹ' },
  song: { en: 'The wine of the musaf is poured: nine more blasts, and the Levites sing (Sukkah 5:5)', he: 'וּבַמּוּסָפִין הָיוּ מוֹסִיפִין עוֹד תֵּשַׁע' },
};
const CR = { teams: 'slaughterers', bullA: 'bull-a', bullB: 'bull-b', ram: 'ram-crew', lambs: 'lamb-crews', goat: 'goat-crew' };

export default {
  lead: 9, lag: 4, importance: 3,
  describe: inspectHooks.describe,
  locate: inspectHooks.locate,

  init(ctx, events, sim) {
    sim.setBounds([150, 262, 0], [252, 426, 30]);
    return { stages: new Map(), planGen: -1, plan: null };
  },
  update(ctx, S, t, dt, sim) {
    if (S.planGen !== sim.generation) {
      S.planGen = sim.generation;
      S.plan = festPlan(ctx, sim);
      for (const st of S.stages.values()) st.setPlan(null);
      S.plan?.rounds.forEach((P, i) => {
        // rounds share nothing: each has its own men and animals (the men of the first are still going home)
        let st = S.stages.get(i);
        if (!st) { st = createMusafStage(ctx, sim, { prefix: `fm${i}`, names: CR, seed: 0x7d00 + 0x40 * i }); S.stages.set(i, st); }
        st.setPlan(P);
      });
    }
    if (!S.plan) return;
    for (const st of S.stages.values()) st.update(t);
    S.plan.rounds.forEach((P, i) => {
      const w = (x) => ((x % 1440) + 1440) % 1440, at = P.at, T = P.t;
      say(ctx, S, sim, `fm-brought-${i}`, w(P.M0 - 8), at.gate, i ? null : TEXT.brought, { id: 'fm-brought', dur: 9, range: 70, sound: ['sheep', null, { kind: 'ram' }] });
      const first = Math.min(...Object.values(T.cut));
      if (!i) say(ctx, S, sim, 'fm-cut', w(first + 0.05), at.rings, TEXT.cut, { id: 'fm-cut', dur: 8, range: 45 });
      if (T.blood.goat) say(ctx, S, sim, 'fm-goat', w(T.blood.goat[0]), at.horns, TEXT.goat, { id: 'fm-goat', dur: 9, range: 60 });
      const lay = P.procs[0]?.lay;
      if (!i && lay) say(ctx, S, sim, 'fm-laid', w(lay[0]), at.ramp, TEXT.laid, { id: 'fm-laid', dur: 8, range: 60 });
    });
    const tp = S.plan.last.t.tPour;
    if (Number.isFinite(tp)) say(ctx, S, sim, 'fm-song', ((tp + 0.05) % 1440 + 1440) % 1440, S.plan.last.at.duchan, TEXT.song, { id: 'fm-song', dur: 9, range: 140 });
  },

  release(ctx, S) { for (const st of S.stages.values()) st.hideAll(); },
  debug(S) {
    const P = S.plan;
    return P ? P.rounds.map((r) => `${r.key} ${JSON.stringify(r.n)} ${ctxFmt(r.M0)}–${ctxFmt(r.end)}${r.warn.length ? ` ⚠ ${r.warn.slice(0, 3).join(' · ')}` : ''}`).join('\n   ') : 'no musaf today';
  },
};
const ctxFmt = (x) => `${Math.floor((x / 60) % 24)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
