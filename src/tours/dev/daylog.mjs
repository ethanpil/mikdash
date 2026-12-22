// What happens when: plays one kind of day through in the running app (nothing drawn) and writes down the moment every
// figure takes a new pose or object, every door, curtain and lamp moves and every sound is made. For choosing a stop's
// hour (a stop arrives a few seconds before what it names begins: `t`, `stay`).
//
//   node src/tours/dev/tourcheck.mjs --serve &              (the app, once)
//   node src/tours/dev/daylog.mjs weekday out.tsv [from to]  a kind of day, a file, two hours (default: all day)
//
// One line a change: clock, the hour from the nearest anchor (alot±, sunrise±, d…, sunset±, tzeit±, n…), who or what,
// what began, where (site amot). Steps of 3 s of the day.
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const [kind = 'weekday', file = 'daylog.tsv', from = '00:00', to = '23:59'] = process.argv.slice(2);
const b = await chromium.connectOverCDP(`http://127.0.0.1:${process.env.PORT || 9333}`);
const page = b.contexts()[0].pages().find((p) => /127\.0\.0\.1/.test(p.url()));
await page.evaluate(({ kind: k, from: f, to: g }) => {
  const ctx = globalThis.__mikdash, T = ctx.time, R = ctx.schedule.runtime, basic = ['weekday', 'friday', 'shabbat'].includes(k);
  const is = () => (basic ? T.dayType === k && !T.occasions.length : T.occasions.includes(k));
  if (basic) for (let i = 0; i < 60 && !is(); i++) { const d = new Date(Date.UTC(T.date.y, T.date.m - 1, T.date.d + 1)); T.setDate(d.toISOString().slice(0, 10)); } else if (!is()) T.setDate(T.nextOccasion(k));
  const L = globalThis.__daylog = { rows: [], done: false, t: 0 };
  const a = T.resolve(f), z = T.resolve(g);
  const len = ((z - a) % 1440 + 1440) % 1440;
  const last = new Map(), doors = new Map();
  const site = (p) => `${(p.x / 0.48).toFixed(1)},${(-p.z / 0.48).toFixed(1)},${(p.y / 0.48).toFixed(1)}`;
  const row = (who, what, where = '') => L.rows.push([T.t, who, what, where]);
  const au = ctx.audio, was = { cue: au?.cue, set: au?.tekiahSet, lib: au?.libation };
  if (au) {
    const w = (p) => (Array.isArray(p) ? p.map((v) => +v.toFixed(1)).join(',') : p?.isVector3 ? site(p) : '');
    au.cue = (id, p) => { row('SOUND', id, w(p)); };
    if (au.tekiahSet) au.tekiahSet = (p) => { row('SOUND', 'tekiahSet', w(p)); };
  }
  const off = ctx.bus.on('caption', (e) => row('CAPTION', e?.id || e?.text?.en || '', String(e?.text?.en || '').slice(0, 80)));
  ctx.engine.drawing = false;
  T.pause(false); T.set(a);
  let played = 0, prev = T.t, n = 0;
  const tick = () => {
    n++;
    const dt = ((T.t - prev) % 1440 + 1440) % 1440;
    prev = T.t; played += dt; L.t = T.t;
    if (n > 3) {
      T.setSpeed(Math.max(20, Math.min(600, T.speed * (dt > 0 ? 0.05 / dt : 1))));
      for (const e of R.entries) {
        e.nextAt = 0;
        if (!e.relevant) continue;
        for (let p = 0; p < e.pools.length; p++) {
          const pool = e.pools[p];
          pool.slots.forEach((s, i) => {
            s._dueAt = 0;
            const id = `${e.id}/${pool.spec?.role || pool.spec?.animal || p}#${p}.${i}`;
            const st = s.want && s.placed ? `${s._pose}${s._prop ? ` +${typeof s._prop === 'string' ? s._prop : s._prop.name || JSON.stringify(s._prop)}` : ''}` : '-';
            if ((last.get(id) ?? '-') !== st) { last.set(id, st); row(id, st, s.want ? site(s.pos) : ''); }
          });
        }
        e.crowds.forEach((c, i) => { const id = `${e.id}/crowd${i}`, st = c.want ? `${c._pose || c.poseName || c.crowd?.poseName || 'crowd'} ×${c.count ?? c.n ?? ''}` : '-'; if ((last.get(id) ?? '-') !== st) { last.set(id, st); row(id, st, c.pos ? site(c.pos) : ''); } });
      }
      ctx.movables.forEach((o, id) => {
        const u = o.userData || {}, v = u.openAmount ?? u.lit ?? u.raised ?? u.amount;
        if (v == null) return;
        const q = v === true ? 'lit' : v === false ? 'out' : v <= 0.001 ? 'shut' : v >= 0.999 ? 'open' : 'moving';
        if (doors.get(id) !== q) { doors.set(id, q); row(id, q); }
      });
    } else T.setSpeed(180);
    if (played < len) requestAnimationFrame(tick);
    else { ctx.engine.drawing = true; T.pause(true); T.setSpeed(1); if (au) { au.cue = was.cue; if (was.set) au.tekiahSet = was.set; } off?.(); L.done = true; L.z = T.zmanim; }
  };
  requestAnimationFrame(tick);
}, { kind, from, to });
for (;;) {
  await new Promise((r) => { setTimeout(r, 5000); });
  const st = await page.evaluate(() => ({ done: globalThis.__daylog.done, n: globalThis.__daylog.rows.length, t: globalThis.__daylog.t }));
  if (st.done) break;
  if (process.stdout.isTTY) process.stdout.write(`\r${Math.floor(st.t / 60)}:${String(Math.floor(st.t % 60)).padStart(2, '0')} ${st.n} lines `);
}
const { rows, z } = await page.evaluate(() => ({ rows: globalThis.__daylog.rows, z: globalThis.__daylog.z }));
const p2 = (x) => String(x).padStart(2, '0');
const sg = (n, k) => `${n}${k >= 0 ? '+' : ''}${k.toFixed(2)}`;
const rel = (t) => (t >= z.sunrise - 30 && t < z.sunrise + 260 ? sg('sunrise', t - z.sunrise) : t >= z.sunset - 45 && t < z.tzeit - 15 ? sg('sunset', t - z.sunset) : t >= z.tzeit - 15 && t < z.tzeit + 180 ? sg('tzeit', t - z.tzeit)
  : t >= z.sunrise && t < z.sunset ? `d${((t - z.sunrise) / z.shaahDay).toFixed(3)}` : t < z.alot + 60 && t > z.alot - 200 ? sg('alot', t - z.alot) : `n${((((t - z.sunset) % 1440 + 1440) % 1440) / z.shaahNight).toFixed(3)}`);
fs.writeFileSync(file, rows.map(([t, ...r]) => [`${p2(Math.floor(t / 60))}:${p2(Math.floor(t % 60))}:${p2(Math.floor((t * 60) % 60))}`, rel(t), ...r].join('\t')).join('\n'));
console.log(`${rows.length} lines → ${file}`);
await b.close();
