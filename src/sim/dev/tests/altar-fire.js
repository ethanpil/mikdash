// What burns on the altar on every kind of day (altar-fire): node src/sim/dev/run.mjs --w 480 --h 320 --timeout 1200
//   --script src/sim/dev/tests/altar-fire.js "date=2026-11-02&t=sunrise%2B80"
// 1. every part the rites throw reaches the fire (ctx.altarFire), and lies there: no air under it, no log through it, not past
//    the wood (world/altar/dev/check-core.js), all through its burning;
// 2. nothing in a hand after it has left it, and nothing on the fire before;
// 3. the same picture whichever way the clock came to a minute, and on both sides of midnight.
const { checkPlan, failures } = await import('/src/world/altar/dev/check-core.js');
const F = ctx.altarFire, time = ctx.time, res = [], fails = [];
const key = (L) => L.map((x) => `${x.name} ${x.X.toFixed(2)} ${x.Y.toFixed(2)} ${x.Z.toFixed(2)} ${x.char.toFixed(2)}`).join('|');
const see = async (t, n = 3) => { time.set(((t % 1440) + 1440) % 1440); await frames(n); };
const settle = async () => { for (let i = 0; i < 60; i++) { await frames(2); if (ctx.schedule.runtime.choreo('private-offerings')?.state?.plan || time.dayType === 'shabbat') break; await sleep(200); } };
ctx.engine && (ctx.engine.drawing = false);
await import('/src/people/limbs.js').then((m) => m.loadLimbs());
const wants = { weekday: ['tamid', 'night', 'private'], friday: ['tamid', 'night', 'private'], shabbat: ['tamid', 'night', 'musaf', 'bazichin'] };
for (const [date, more] of [['2026-11-02', []], ['2026-11-06', []], ['2026-11-07', []], ['2026-11-11', ['rosh-chodesh']], ['2026-10-12', ['rosh-chodesh']]]) {
  time.setDate(date);
  await see(time.zmanim.sunrise + 120); await settle();
  for (const t of [100, time.zmanim.sunrise - 40, 700, 1000, 1200]) await see(t);
  F.plan.upTo(1e5);
  const by = {};
  for (const it of F.plan.items) by[it.owner] = (by[it.owner] || 0) + 1;
  for (const o of [...(wants[time.dayType] || []), ...more]) if (!by[o]) fails.push(`${date}: nothing of ${o} on the fire`);
  const r = checkPlan(F.plan), f = failures(r), mx = (k) => +(Math.max(0, ...r.map((w) => w[k])) * 48).toFixed(1);
  for (const w of f.slice(0, 5)) fails.push(`${date} ${w.key} ${w.name}: air ${(w.float * 48).toFixed(1)} cut ${(w.cut * 48).toFixed(1)} out ${(w.out * 48).toFixed(1)} cm`);
  // the clock back and forth
  const at = time.zmanim.sunrise + 130;
  await see(at); const a = key(F.list(at));
  await see(at + 300); await see(60); await see(at);
  if (key(F.list(at)) !== a) fails.push(`${date}: another picture after a jump`);
  // midnight: what lies there at 23:59:30 is there at 0:00:30
  const n0 = F.list(1439.5), n1 = F.list(0.5);
  for (const x of n0) if (!n1.some((y) => y.name === x.name && Math.hypot(x.X - y.X, x.Y - y.Y, x.Z - y.Z) < 0.25)) fails.push(`${date}: ${x.name} is elsewhere after midnight`);
  res.push({ date, day: time.dayType, parts: by, lying: [100, at, 720, 1000, 1200].map((t) => F.list(t).length), air: mx('float'), cut: mx('cut'), out: mx('out'), heap: mx('high') });
  if (mx('high') > 110) fails.push(`${date}: a heap ${mx('high')} cm over the wood`);
}
return { ok: !fails.length, fails, res };
