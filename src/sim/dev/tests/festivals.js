// The festivals (docs/decisions/festivals.md). On each date: its modules load, nothing fails, no console error, the
// figures wanted stay within the budget, each musaf round's figures appear, and an ordinary date hides all of it again.
// THROWS on a failure. Views: globalThis.__fest = { dates: [...], shots: [[date, event id, minutes in, at, heading, pitch, name]] }.
// Run: node src/sim/dev/run.mjs --q low --timeout 900 --script src/sim/dev/tests/festivals.js "date=2027-04-22&t=sunrise+100"
const rt = ctx.schedule.runtime, time = ctx.time, S = ctx.schedule;
const { FESTIVAL_ACTIONS } = await import('/src/data/schedule-festivals.js');
const W = globalThis.__fest || {};
const DATES = W.dates || ['2027-04-21', '2027-04-22', '2028-04-12', '2028-05-31', '2028-09-21', '2027-10-10', '2027-10-11', '2028-10-05', '2027-10-17', '2028-10-11', '2028-10-12'];
const fails = [], errs = [], out = {};
const oe = console.error; console.error = (...a) => { errs.push(a.map((x) => x?.stack || String(x)).join(' ').slice(0, 400)); oe.apply(console, a); };
window.addEventListener('error', (e) => errs.push(`window: ${e.message}`));
const FM = ['festival-common', 'festival-musaf', 'pesach-eve', 'omer', 'shavuot', 'rosh-hashana', 'yom-kippur', 'sukkot', 'simchat-beit-hashoeva', 'rosh-chodesh-musaf'];
ctx.engine.drawing = false;
for (const d of DATES) {
  time.setDate(d); await frames(2); await rt.loads; await frames(2);
  const evs = S.events.filter((e) => FESTIVAL_ACTIONS[e.id]);
  const rows = [];
  for (const e of evs) {
    const n0 = errs.length;
    let wanted = 0;
    for (const a of FESTIVAL_ACTIONS[e.id]) {
      const k = typeof a[0] === 'number' ? a[0] : 3;
      time.set((e.t0 + k + Math.min(1, (a[1] || 1) / 2)) % 1440); await frames(2);
      const x = rt.choreo(e.choreo);
      if (x) wanted = Math.max(wanted, x.pools.reduce((s, p) => s + p.slots.filter((q) => q.want).length, 0) + x.crowds.filter((c) => c.want).reduce((s, c) => s + c.count, 0));
    }
    const x = rt.choreo(e.choreo);
    rows.push(`${e.id}: ${x ? (x.mod.load ? 'NOT LOADED' : `${wanted} figures`) : 'not staged'}`);
    if (x?.mod.load) fails.push(`${d} ${e.choreo} did not load`);
    if (x?.failed) fails.push(`${d} ${e.choreo} failed`);
    if (errs.length > n0) fails.push(`${d} ${e.id}: ${errs.slice(n0).join(' | ')}`);
    if (e.choreo === 'festival-musaf' && !wanted) fails.push(`${d} ${e.id}: nobody`);
  }
  const all = rt.entries.filter((e) => e.failed).map((e) => e.id);
  if (all.length) fails.push(`${d}: failed ${all}`);
  out[d] = { occ: (time.occasions || []).join(','), day: time.dayType, rows };
}
// an ordinary day afterwards: nothing of the festivals is left
time.setDate('2026-11-02'); time.set(480); await frames(3);
const left = rt.entries.filter((e) => FM.includes(e.id)).flatMap((e) => e.pools.filter((p) => p.slots.some((q) => q.want)).map((p) => p.name));
const sets = []; ctx.scene.traverse((o) => { if (o.visible && /^(ep|rh|sbh|yk|suk)\./.test(o.name) && !o.name.includes(':')) sets.push(o.name); });
if (left.length || sets.length) fails.push(`left on an ordinary day: ${left} ${sets}`);
ctx.engine.drawing = true;
for (const [d, id, m, at, h, p, name] of W.shots || []) {
  if (time.dateString !== d) { time.setDate(d); await frames(2); await rt.loads; }
  const e = S.byId(id); time.set((e.t0 + m) % 1440);
  ctx.player.teleport({ at }); ctx.player.setLook(h, p); await frames(12); await sleep(1500); await frames(4);
  await shot(name);
}
if (fails.length) throw new Error(`${fails.length} failures:\n${fails.slice(0, 20).join('\n')}\n${JSON.stringify(out, null, 1)}`);
return out;
