// On a festival date the ordinary modules may only show what the day's order has: every half hour of the day (and at each
// of the day's events), any module with figures out while none of its events is near is listed. __idle = { dates, step }.
// Run: node src/sim/dev/run.mjs --q low --timeout 900 --script src/sim/dev/tests/festival-idle.js "date=2027-10-11&t=sunrise+100"
const rt = ctx.schedule.runtime, time = ctx.time;
const { near } = await import('/src/sim/lib/core.js');
const W = globalThis.__idle || {};
ctx.engine.drawing = false;
const out = {};
for (const d of W.dates || ['2027-10-11']) {
  time.setDate(d); await frames(3); await rt.loads; await frames(2);
  const o = {};
  for (let t = 0; t < 1440; t += W.step || 15) {
    time.set(t); await frames(2);
    for (const e of rt.entries) {
      if (e.mod.load || !e.relevant) continue;
      const pools = e.pools.map((p) => [p.name, p.slots.filter((s) => s.want).length]).concat(e.crowds.map((c, i) => [`crowd${i}`, c.want ? c.count : 0])).filter(([, n]) => n);
      if (!pools.length) continue;
      const evs = e.events.filter((v) => Number.isFinite(v.t0) && near(t, v.t0, v.t1, 3, 3)).map((v) => v.id);
      const k = `${e.id} | ${evs.join('+') || (e.mod.always ? '(always)' : 'NO EVENT')} | ${pools.map(([n]) => n).join(',')}`;
      (o[k] ||= []).push(time.format(t));
    }
  }
  out[d] = Object.entries(o).map(([k, l]) => `${k} @ ${l[0]}–${l[l.length - 1]} ×${l.length}`);
}
ctx.engine.drawing = true;
return out;
