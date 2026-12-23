// festival-common: what the three pilgrim festivals and Yom Kippur share. Loaded on their dates only
// (choreo/festival-common.js). Staged here: the court filling before the cock crows, and the Hallel with the flute. The
// golden table shown to the pilgrims: a second table and its bread, carried out to the opening of the Ulam (the Kodesh's own
// is part of the building: it stays where it is, out of the view).
import { Group } from 'three';
import { festivalModule, datedSet, CourtCrowd, AREAS } from './kit.js';
import { Script, runScripts, evalScript } from '../g2/lib.js';
import { addFestivalPeople } from '../../../people/festival.js';
import { STAFF_PAIR } from '../../../people/festival-clips.js';
import { AMAH } from '../../../core/units.js';
import { places } from '../g3/places.js';
import { withLulav, WAVES } from '../g10/four-kinds.js';

const TEXT = {
  fills: { en: 'Before the cock crowed, the court was already full of Israel (Yoma 1:8)', he: 'לא היתה קריאת הגבר מגעת עד שהיתה עזרה מלאה מישראל' },
  shown: { en: '"See how dear you are to God": the kohanim lift the table and show the pilgrims its bread (Chagigah 26b)', he: 'מַגְבִּיהִין אוֹתוֹ וּמַרְאִין בּוֹ לְעוֹלֵי רְגָלִים לֶחֶם הַפָּנִים, וְאוֹמְרִים לָהֶם: רְאוּ חִבַּתְכֶם לִפְנֵי הַמָּקוֹם' },
  wave: { en: '"Give thanks to the Lord, for He is good": all the people wave their lulavim (Sukkah 3:9)', he: 'וְהֵיכָן הָיוּ מְנַעְנְעִין? בְּ״הוֹדוּ לַה׳״ תְּחִלָּה וָסוֹף' },
  waveAna: { en: '"Please, Lord, save us!": they wave their lulavim again (Sukkah 3:9)', he: 'וּבְ״אָנָּא ה׳ הוֹשִׁיעָה נָּא״' },
  hallel: { en: 'The Hallel. On twelve days of the year the flute plays before the altar (Arachin 2:3)', he: 'בִּשְׁנֵים עָשָׂר יוֹם בַּשָּׁנָה הֶחָלִיל מַכֶּה לִפְנֵי הַמִּזְבֵּחַ' },
};
// ---- the table (Chagigah 26b): four men, two poles along its length, on their shoulders ⚙ (the Torah's poles: Shemot 25:27–28)
const SHOWN = { x: 171.4, y: 330.6 }, UZ = 22, POLE = 0.06, SEE = 11.6;
const RING = 1.1;                                       // the poles' height on it, above its feet (amot) ⚙
/** a copy of the Kodesh's table as built there (its box, world/heichal/vessels.js goldTable), with its poles; the bread is
 * the real bread's own geometry. One group, moved as a whole from the table's place */
function shownTable(ctx) {
  const b = ctx.el('heichal.shulchan').box, [x0, y0, z0] = b.min, [x1, y1, zt] = b.max, L = 0.1, half = (y1 - y0) / 2 + POLE;
  const c = [(x0 + x1) / 2, (y0 + y1) / 2];
  const set = datedSet(ctx, 'fest.shulchan-shown', (q) => {
    q.box([x0, y0, zt - 0.12], [x1, y1, zt], 'gold_plate');
    for (const [a, e] of [[y0 - 0.02, y0 + 0.04], [y1 - 0.04, y1 + 0.02]]) q.box([x0 - 0.02, a, zt - 0.05], [x1 + 0.02, e, zt + 0.06], 'gold_plate');
    for (const [a, e] of [[x0 - 0.02, x0 + 0.04], [x1 - 0.04, x1 + 0.02]]) q.box([a, y0 + 0.04, zt - 0.05], [e, y1 - 0.04, zt + 0.06], 'gold_plate');
    for (const lx of [x0 + 0.04, x1 - 0.04 - L]) for (const ly of [y0 + 0.04, y1 - 0.04 - L]) q.box([lx, ly, z0], [lx + L, ly + L, zt - 0.12], 'gold_plate');
    for (const y of [y0 + 0.06, y1 - 0.09]) q.box([x0 + 0.06, y, z0 + 0.22], [x1 - 0.06, y + 0.03, z0 + 0.39], 'gold_plate');
    for (const x of [x0 + 0.06, x1 - 0.09]) q.box([x, y0 + 0.06, z0 + 0.22], [x + 0.03, y1 - 0.06, z0 + 0.39], 'gold_plate');
    for (const s of [-1, 1]) q.box([x0 - 2.1, c[1] + s * half - 0.028, z0 + RING - 0.028], [x1 + 2.1, c[1] + s * half + 0.028, z0 + RING + 0.028], 'gold_plate');
    for (const s of [-1, 1]) for (const x of [x0 + 0.1, x1 - 0.1]) q.box([x - 0.02, c[1] + s * half - 0.055, z0 + RING - 0.055], [x + 0.02, c[1] + s * half + 0.055, z0 + RING + 0.055], 'gold_plate');
  });
  const bread = ctx.movables?.get?.('heichal.shulchan.bread');
  if (bread) { const g = new Group(); for (const m of bread.children) { const k = m.clone(); k.castShadow = false; g.add(k); } set.group.add(g); }
  return { set, c, z0, half };
}
function planTable(e, T) {
  const lat = T.half + STAFF_PAIR.side / AMAH, fwd = 0.8333 + 1.05, men = [], pose = ['bear_r', 'bear_l'];
  // where the middle of the table goes: from its place, out through the gate of the Heichal to the opening, and back
  const way = [[T.c[0], 334.6], [140, 331.6], [152, SHOWN.y], [SHOWN.x, SHOWN.y]];
  for (const dx of [fwd, -fwd]) for (const sn of [1, -1]) {
    const at = ([x, y]) => [x + dx, y + sn * lat, UZ], i = sn > 0 ? 0 : 1, turn = e + SEE + men.length * 0.05;
    const S = Script.from(e - 1.6, at(way[0]), 90, 'bearer').exact();
    S.until(e + 0.2, { pose: pose[i], heading: 90 }).walk(way.slice(1).map(at), { until: e + 2.1, pose: `${pose[i]}_walk` });
    S.until(turn, { pose: pose[i], heading: 90 }).act(0.045, { pose: 'stand', heading: 270, turn: 0.04 });
    S.until(e + SEE + 0.25, { pose: pose[1 - i], heading: 270 }).walk([...way].reverse().slice(1).map(at), { until: e + SEE + 2.2, pose: `${pose[1 - i]}_walk` });
    men.push(S);
  }
  return { men };
}
const FLUTES = 40, FLUTE_STEP = 0.22;   // phrases of the flute, minutes apart (one phrase is 6 s) ⚙
const FULL = 60;                 // minutes the stream goes on until the court is full (FESTIVAL_ACTIONS)
/** a strip's half next to the gate of Nikanor, or the far one: they fill from the gate outward, so it is dense where they come in */
const half = (id, far) => { const A = AREAS[id], y = id === 'israelSouth' ? 288 : 368, low = (id === 'israelSouth') === far; return { ...A, min: [A.min[0], low ? A.min[1] : y], max: [A.max[0], low ? y : A.max[1]] }; };

/** the Levites of the morning's incense and song (ketoret-morning) are on the platform now */
const songStands = (ctx) => !!ctx.schedule?.runtime?.choreo?.('ketoret-morning')?.pools?.some((p) => p.name === 'levites' && p.slots.some((q) => q.want));

export default festivalModule({
  importance: 2,
  bounds: [[120, 263, 6], [300, 398, 26]],
  parts: {
    'fest-court-fills': {
      lead: 0, lag: 116,        // the people stay on through the morning tamid ⚙
      init: ({ sim }) => ({
        // four bands fill one after another, so the court is seen to fill
        bands: ['israelSouth', 'israelNorth', 'israelSouth', 'israelNorth'].map((a, i) => new CourtCrowd(sim, half(a, i > 1), { count: i > 1 ? 40 : 60, seed: 10 + i })),
        women: [[336, 366], [296, 325]].map(([y0, y1], i) => new CourtCrowd(sim, { ...AREAS.womenWest, min: [281, y0], max: [297, y1] }, { count: 34, roles: { woman: 5, child: 1 }, seed: 20 + i })),
        stream: new CourtCrowd(sim, 'nikanorIn', { count: 12, seed: 30, room: false }),
      }),
      update({ ctx, say }, m, S, ev) {
        const come = S.bands.filter((b, i) => m > 3 + (i * FULL) / 4);
        if (!withLulav(ctx, come)) for (const b of come) b.show('stand');
        if (m > 8) for (const w of S.women) w.show('stand');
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
          people: ['israelSouth', 'israelNorth'].map((a, i) => new CourtCrowd(sim, half(a, false), { count: 50, seed: 40 + i })),
        };
      },
      update(k, m, S, ev) {
        const { ctx, say } = k;
        const D = S.P.duchan, on = m > 0.5 && m < 9.8;
        const free = !songStands(k.ctx);     // the Levites of the daily song leave the platform first
        for (let i = 0; free && i < 12; i++) {
          const y = 330.5 + (i - 5.5) * 2.1 + (i < 6 ? -1.2 : 1.2);
          S.levites.slot(i).show(true).place(D.X, y, S.P.duchanZ(D.X)).heading(270).pose(on ? 'sing' : 'stand');
        }
        // the flutes stand on the pavement before the choir, toward the altar (Arachin 2:3 "before the altar") ⚙
        for (let i = 0; i < 2; i++) S.flutes.slot(i).show(true).place(D.efX - 2.2, 330.5 + (i ? 3.2 : -3.2), S.P.AZ).heading(270).pose(on ? 'play_chalil' : 'stand').prop('chalil');
        if (!withLulav(ctx, S.people, m)) for (const c of S.people) c.show('stand');
        else WAVES.forEach(([a], i) => say(`fest-wave-${i}`, ev.t0 + a, [250, 330.5, 14], i === 1 ? TEXT.waveAna : TEXT.wave, { id: 'fest-wave', dur: 9, range: 60 }));
        say('fest-hallel', ev.t0 + 0.55, [240, 330.5, 16], TEXT.hallel, { id: 'fest-hallel', dur: 9, range: 90 });
        for (let i = 0; i < FLUTES; i++) say(`fest-flute-${i}`, ev.t0 + 0.6 + i * FLUTE_STEP, [240, 330.5, 16], null, { sound: ['chalil', [D.efX - 2.2, 330.5 + (i % 2 ? 3.2 : -3.2), 17]] });
      },
    },
    'fest-table-shown': {
      lead: 1.5, lag: 0,
      init: ({ ctx, sim }) => {
        addFestivalPeople(ctx);
        return {
          T: shownTable(ctx), out: {}, f: [],
          men: sim.pool({ name: 'table-bearers', role: 'kohen', count: 4, seed: 0x9140, importance: 3, scale: 1 }),
          // the pilgrims before the steps, north and south of them ⚙
          people: [[[182, 342.5], [197.5, 352], 228], [[202.6, 340], [214, 344.6], 252], [[180.5, 297], [186, 312], 335]].map(([min, max, heading], i) => new CourtCrowd(sim, { min, max, z: 16, heading }, { count: [30, 12, 12][i], seed: 50 + i, room: false })),
        };
      },
      plan: (k, ev, S) => planTable(ev.t0, S.T),
      update({ ctx, t, say }, m, S, ev) {
        for (const c of S.people) c.show(m > 2 && m < 6 ? 'raise_hands_low' : 'stand');
        const n = runScripts(ctx, S.men, S.plan.men, t, S.out, S.f), T = S.T, g = T.set.group;
        T.set.show(n > 0);
        // the table is where its bearers are: between the first and the last, on their shoulders
        const a = evalScript(S.plan.men[0], t, S.out), ax = a.X, ay = a.Y;
        const c = evalScript(S.plan.men[3], t, S.out);
        if (c.vis) { g.position.set(((ax + c.X) / 2 - T.c[0]) * AMAH, STAFF_PAIR.y - RING * AMAH, -((ay + c.Y) / 2 - T.c[1]) * AMAH); T.set.moved(); }
        say('fest-table', ev.t0 + 2.1, [170, 331, UZ], TEXT.shown, { id: 'fest-table', dur: 11, range: 70 });
      },
      hide: (k, S) => S.T.set.show(false),
    },
  },
});
