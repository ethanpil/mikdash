// The day before Yom Kippur and its night (Yoma 1:3–7; Rambam Avodat Yom HaKippurim 1:5–8): the animals led past the High Priest at
// the eastern gate, the oath in the upper room of Avtinas, and the night in his chamber when he may not sleep. The pools are the
// day's own (yk/stage.js); he wears plain white of his own ⚙. ⚙ = staging.
import { Z, bringIn } from './stage.js';

/** the eve's morning and its late afternoon */
export function buildEve(C, sim) {
  const z = C.ctx.time.zmanim, sr = z.sunrise, near = (e) => { const x = sim.event(e); return x ? sr + ((((x.t0 - sr) % 1440) + 1440) % 1440) : NaN; };
  const res = {};
  const t0 = near('yk-animals-pass');
  if (Number.isFinite(t0)) {
    // he stands with two elders of the court inside the east gate; one after another they pass from the south to the north
    const K = C.start('white', 0, t0 - 3, [462, 330.5, 0], 90);
    K.walk([[471, 333.4, 0]], { speed: 0.9 });
    const E = [0, 1].map((i) => C.start('elders', i, t0 - 3.1, [461, 332 + 2 * i, 0], 90));
    E.forEach((e, i) => { e.walk([[469.2 + 0.2 * i, 331.2 + 5.2 * i, 0]], { speed: 0.9 }); });
    const files = [['bull', 0, 2.7], ['bull', 1, 2.7], ['bull', 2, 2.7], ['ram', 0, 1.8], ['ram', 1, 1.8], ['ram', 2, 1.8], ['lamb', 0, 1.5], ['lamb', 1, 1.5], ['lamb', 2, 1.5], ['lamb', 3, 1.5], ['lamb', 4, 1.5], ['lamb', 5, 1.5], ['lamb', 6, 1.5]];
    const pass = [], gap = 1.35, rounds = 3;
    for (let r = 0; r < rounds; r++) files.forEach(([kind, i, back], k) => {
      const t = t0 + 0.4 + gap * (r * (files.length + 0.6) + k), slot = (r * files.length + k) % 12, lane = 474.4;
      const L = C.start('men', slot, t, [lane, 290, 0], 0);
      const b = bringIn(C, L, 'men', slot, kind, i, [[lane, 312, 0], [lane, 333.4, 0], [lane, 356, 0], [462, 372, 0]], [464, 371, 0], 330, back, 0);
      b.rope.t1 = L.now();
      pass.push(t + L.walkMin([]) + ((333.4 - 290) * 0.48) / (0.85 * 60));
    });
    // his eyes go with each, and an elder tells him of it
    pass.sort((a, b) => a - b);
    for (const p of pass) { K.until(p - 0.5, { pose: 'stand', heading: 150 }); K.until(p + 0.35, { pose: 'stand', heading: 78, turn: 0.7 }); }
    const end = pass.at(-1) + 1;
    E.forEach((e, i) => {
      pass.forEach((p, j) => { if (j % 2 === i && p - 0.4 > e.now()) { e.until(p - 0.4, { pose: 'stand', heading: 100, sway: 10, seed: j }); e.until(p + 0.4, { pose: 'point', heading: 92 }); } });
      e.until(end, { pose: 'stand', heading: 90 }); e.walk([[455, 331 + 2 * i, 0], [408, 330.5 + 2 * i, 0]]);
    });
    K.until(end, { pose: 'stand', heading: 90 }); K.walk([[455, 330, 0], [408, 329.5, 0]]);
    res.pass = [pass[0], pass.at(-1)];
    C.cue('eve-pass', pass[0], [471, 333, 0], { en: 'Bulls, rams and lambs, one after another, so that tomorrow he will know them (Yoma 1:3)', he: 'מַעֲבִירִין לְפָנָיו פָּרִים וְאֵילִים וּכְבָשִׂים, כְּדֵי שֶׁיְּהֵא מַכִּיר וְרָגִיל בָּעֲבוֹדָה' }, { dur: 9, range: 40, sound: ['sheep', [474, 334, 1]] });
  }
  const t1 = near('yk-oath');
  if (Number.isFinite(t1)) {
    const y = 260.6, X = 205.4, Zr = 36;
    const K = C.start('white', 0, t1 - 1.5, [203.4, 258.6, Zr], 60);
    K.walk([[X, y, Zr]], { speed: 0.6 });
    const pos = [[2.4, 0.4], [1.9, -1.4], [1.7, 1.9], [3.6, -0.7], [3.4, 1.5]];
    const E = pos.map((p, i) => C.start('elders', i, t1 - 1.4 + 0.05 * i, [X + p[0] + 0.7, y + p[1], Zr], 270));
    E.forEach((e, i) => { e.walk([[X + pos[i][0], y + pos[i][1], Zr]], { speed: 0.5 }); });
    K.until(t1 + 5.8, { pose: 'stand', face: E[0].cur }); K.act(0.6, { pose: 'raise_hands_low', face: E[0].cur });
    K.until(t1 + 7.9, { pose: 'stand', face: E[0].cur });
    E[0].until(t1 + 1, { pose: 'stand', face: K.cur }); E[0].until(t1 + 5.6, { pose: 'point', face: K.cur }); E[0].until(t1 + 8.3, { pose: 'stand', face: K.cur });
    E.slice(1).forEach((e, i) => e.until(t1 + 8.3 + 0.12 * i, { pose: 'stand', face: K.cur, sway: 5, seed: i }));
    // he turns aside and weeps, and they turn aside and weep: a corner of the garment to the eyes
    K.act(0.2, { pose: 'stand', heading: 250, turn: 0.18 }); K.act(4, { pose: 'wipe', heading: 250, turn: 0 });
    E.forEach((e, i) => { const h = [80, 120, 40, 100, 60][i]; e.act(0.2, { pose: 'stand', heading: h, turn: 0.18 }); e.act(3.6 + 0.1 * i, { pose: i % 2 ? 'stand' : 'wipe', heading: h, turn: 0 }); });
    K.until(t1 + 14, { pose: 'stand', heading: 200, sway: 5, seed: 4 }); K.walk([[203.2, 258.6, Zr]], { speed: 0.5 });
    E.forEach((e, i) => { e.until(t1 + 14 + 0.1 * i, { pose: 'stand', face: [X, y] }); e.walk([[X + pos[i][0] + 0.8, y + pos[i][1], Zr]], { speed: 0.5 }); });
    C.cue('eve-oath', t1 + 1, [X, y, Zr], { en: '"We make you swear, by the One who caused His Name to rest in this house, that you will change nothing of all we have told you" (Yoma 1:5)', he: 'מַשְׁבִּיעִין אָנוּ עָלֶיךָ בְּמִי שֶׁשִּׁכֵּן שְׁמוֹ בַּבַּיִת הַזֶּה, שֶׁלֹּא תְשַׁנֶּה דָּבָר מִכָּל מַה שֶּׁאָמַרְנוּ לָךְ' }, { dur: 11, range: 18 });
    C.cue('eve-weep', t1 + 8.4, [X, y, Zr], { en: 'He turns aside and weeps, and they turn aside and weep (Yoma 1:5)', he: 'הוּא פּוֹרֵשׁ וּבוֹכֶה, וְהֵן פּוֹרְשִׁין וּבוֹכִין' }, { dur: 8, range: 18 });
  }
  return Object.assign(res, buildVigil(C, sim));
}

/** the night in Lishkat Parhedrin: the evening's half on the eve, the rest on the day itself (the date changes at midnight) */
export function buildVigil(C, sim) {
  const ev = sim.event('yk-vigil') || sim.event('yk-vigil-late');
  if (!ev) return {};
  const late = ev.id === 'yk-vigil-late', a = ev.t0, b = late ? ev.t1 : ev.t1 + (ev.t1 < ev.t0 ? 1440 : 0);
  const X = 80, Y = 398, seat = [X - 2.4, Y + 1.2, Z], floor = [X + 0.4, Y - 0.4, Z];
  const K = C.start('white', 0, a, seat, 105);
  // the sage and the reader before him, two who listen; four young kohanim at the side
  const sage = [[X + 3.2, Y + 0.6, 268], [X + 2.8, Y + 3.0, 245], [X + 2.2, Y - 2.8, 305]];
  const E = sage.map(([x, y, h], i) => C.start('elders', i, a, [x, y, Z], h, i === 0 ? ['scroll', null] : null));
  E.forEach((e, i) => e.until(b, { pose: i === 0 ? 'stand' : 'sit', heading: sage[i][2], sway: i === 0 ? 7 : 3, seed: i }));
  const young = [[X - 3.0, Y - 2.2, 50], [X - 1.8, Y - 3.2, 25], [X - 4.6, Y - 1.0, 70], [X - 4.4, Y + 3.6, 130]];
  const near = [seat[0] + 1.35, seat[1] - 1.5, Z];
  const Yg = young.map(([x, y, h], i) => C.start('men', i, a, [x, y, Z], h));
  // every half hour his eyes grow heavy, one snaps his fingers before him, and he stands barefoot on the marble for a moment (Yoma 1:7)
  const first = late ? 4 : 34, up = [];
  for (let t = a + first; t < b - 4; t += 30) up.push(t);
  for (const t of up) {
    const q = Yg[0];
    q.until(t - 0.35, { pose: 'stand', heading: young[0][2], sway: 7, seed: 5 });
    q.walk([near], { speed: 0.8 });
    q.until(t + 0.35, { pose: 'point', face: seat });
    q.until(t + 1.6, { pose: 'stand', face: floor });
    q.walk([[young[0][0], young[0][1], Z]], { speed: 0.7 });
    K.until(t + 0.25, { pose: 'sit', heading: 105 });
    K.act(0.06, { pose: 'stand', heading: 105 });
    K.walk([floor], { speed: 0.6 });
    K.until(t + 2.2, { pose: 'stand', heading: 95, sway: 6, seed: 6 });
    K.walk([seat], { speed: 0.6 });
    K.act(0.06, { pose: 'stand', heading: 105, turn: 0.05 });
    C.cue(`vigil-${Math.round(t)}`, t, seat, { en: '"My lord High Priest, stand up and cool yourself on the floor for a moment" (Yoma 1:7)', he: 'אִישִׁי כֹהֵן גָּדוֹל, עֲמֹד וְהָפֵג אַחַת עַל הָרִצְפָּה' }, { dur: 9, range: 20 });
  }
  K.until(b, { pose: 'sit', heading: 105 });
  Yg.forEach((q, i) => q.until(b, { pose: 'stand', heading: young[i][2], sway: 7, seed: 5 + i }));
  return { vigil: { a, b, seat: [seat[0], seat[1], 105], seats: [[seat[0], seat[1], 105], ...sage.slice(1)] } };
}
