// The plan of what burns (burn-plan.js) worked out off the page's thread: where each part comes to rest and how it sinks as
// it burns, some 10 ms a part, three seconds for a full day (burning.js). In: { id, area, shapes: [[name, shape]], fresh,
// items }; out, a few at a time and in the plan's own order (those that lie there at midnight first): { id, done: [[k, {…}]], end }.
import { BurnPlan } from './burn-plan.js';

const shapes = new Map(), KEEP = ['yaw', 'roll', 'flips', 'moves', 'kt', 'keys', 'lean', 'fine'];
let now = 0;
const breath = () => new Promise((r) => { setTimeout(r, 0); });

/** every moment of its burning at which its place is settled, so that whoever draws it has nothing left to work out */
function fill(P, it) {
  const o = {};
  for (let n = 0; n < it.kt.length - 1; n++) P.at(it, it.kt[n] + 1e-7, o);
  for (let n = 0; n < it.kt.length; n++) if (!it.keys[n]) P._key(it, P.shapes(it.name), n);
}
// (an error must reach the page's onerror, which then works it out itself: a rejected promise would stay in here)
self.onmessage = (e) => { work(e.data).catch((err) => { setTimeout(() => { throw err; }, 0); }); };
async function work(data) {
  const id = (now = data.id);
  if (data.fresh) shapes.clear();
  for (const [n, s] of data.shapes) shapes.set(n, s);
  const P = new BurnPlan(data.area, (n) => shapes.get(n)), sent = new Set();
  P.set(data.items);
  let out = [], t0 = performance.now();
  const give = (it) => { const k = P.items.indexOf(it); if (sent.has(k)) return; sent.add(k); fill(P, it); out.push([k, Object.fromEntries(KEEP.map((q) => [q, it[q]]))]); };
  for (let k = 0; k < P.items.length; k++) {
    P._solve(k);
    P.solved = k + 1;
    if (!k) P.keep.forEach(give);
    give(P.items[k]);
    if (performance.now() - t0 < 40) continue;
    self.postMessage({ id, done: out });
    out = [];
    await breath();
    if (now !== id) return;            // (the day's list has changed: another is on its way)
    t0 = performance.now();
  }
  self.postMessage({ id, done: out, end: true });
}
