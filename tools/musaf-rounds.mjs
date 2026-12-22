#!/usr/bin/env node
// The festivals' musaf as it is staged (sim/choreo/g7/rounds.js), on every festival date the data tools check: the
// rounds, and a check that the plan has no warning, that the first cut, the goat's blood and the first file fall where
// FESTIVAL_ACTIONS promises them (± 1 min), and that everything ends before the song. node tools/musaf-rounds.mjs [-v]
import { SITE } from '../src/data/site.js';
import { computeZmanim } from '../src/time/zmanim.js';
import { eventsFor } from '../src/data/schedule.js';
import { FESTIVAL_ACTIONS } from '../src/data/schedule-festivals.js';
import { buildFestivalMusaf } from '../src/sim/choreo/g7/rounds.js';
import { festivalDays } from './festival-days.mjs';

const V = process.argv.includes('-v');
const wrap = (t) => ((t % 1440) + 1440) % 1440;
const hm = (t) => { const m = Math.round(wrap(t)) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
let bad = 0;
for (const D of festivalDays()) {
  const [y, m, d] = D.date.split('-').map(Number), z = computeZmanim({ y, m, d });
  const R = (w) => (w.clock ? w.clock.split(':').reduce((a, b, i) => a + Number(b) * [60, 1, 1 / 60][i], 0) : Number.isFinite(w.dayHour) ? z.sunrise + (w.dayHour * (z.sunset - z.sunrise)) / 12 : z[w.at] + (w.offset || 0));
  const evs = eventsFor(D.dt, { occasions: D.occ, weekday: D.wd }).map((e) => ({ ...e, t0: wrap(R(e.when.start)), t1: wrap(R(e.when.end)) }));
  const byId = (id) => evs.find((e) => e.id === id) || null;
  const ctx = { elOpt: (id) => SITE.elements[id] || null, site: SITE, time: { zmanim: z, occasions: D.occ, hebrew: D.hebrew } };
  const F = buildFestivalMusaf(ctx, { generation: 1, event: byId });
  if (!F) continue;
  const errs = F.rounds.flatMap((P) => P.warn);
  const near = (what, t, id, k) => { const want = byId(id).t0 + FESTIVAL_ACTIONS[id][k][0]; if (!(Math.abs(t - want) <= 1)) errs.push(`${what} at ${hm(t)}, promised ${hm(want)}`); };
  const P0 = F.rounds[0], PL = F.last;
  near('first cut', Math.min(...Object.values(P0.t.cut)), 'fest-musaf-slaughter', 0);
  near('first blood', Math.min(...Object.values(P0.t.blood).map((b) => b[0])), 'fest-musaf-slaughter', 1);
  near('goat blood', PL.t.blood.goat[0], 'fest-musaf-goat', 0);
  near('first file on the ramp', P0.procs[0].lay[0], 'fest-musaf-limbs', 0);
  if (PL.end > byId('fest-musaf-song').t0 + 0.5) errs.push(`ends ${hm(PL.end)}, the song starts ${hm(byId('fest-musaf-song').t0)}`);
  bad += errs.length;
  if (V || errs.length) console.log(`${D.date} ${D.dt} ${D.name}: ${F.rounds.map((P) => `${P.n.bulls}b ${P.n.rams}r ${P.n.lambs}l ${P.n.goats}g ${hm(P.M0)}–${hm(P.end)}`).join(' | ')}${F.left.bulls ? ` (${F.left.bulls} of ${F.total.bulls} bulls not shown)` : ''}; song's wine ${hm(F.wine.pick)}${errs.length ? `\n   ✗ ${errs.join('\n   ✗ ')}` : ''}`);
}
console.log(bad ? `${bad} problems` : 'festival musaf: every round fits, and the actions are where they are promised');
process.exit(bad ? 1 : 0);
