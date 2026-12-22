// What is going on, as round badges: one for each act, joined into one with a count where they would come closer than a
// finger's width. From far off there is at most one for each court or area.
export const HIT = 44; // px: a badge's own target, and so the least distance between two

/** acts: [{ ev, X, Y, area }] (site amot); far: one badge an area; → [{ X, Y, acts: [...] }] */
export function groupActs(acts, k, { far = false, least = HIT } = {}) {
  let groups = [];
  if (far) {
    const by = new Map();
    for (const a of acts) { if (!by.has(a.area)) by.set(a.area, []); by.get(a.area).push(a); }
    for (const [area, list] of by) groups.push({ ...middle(list), acts: list, area });
    // the people of the open Mount are all round the courts: their badge stands at one of them, clear of the others
    const m = groups.find((g) => g.area === 'mount');
    if (m) {
      const others = groups.filter((g) => g !== m), clear = (a) => Math.min(1e9, ...others.map((o) => Math.hypot(o.X - a.X, o.Y - a.Y)));
      const best = m.acts.reduce((p, a) => (clear(a) > clear(p) ? a : p));
      m.X = best.X; m.Y = best.Y;
    }
  } else groups = acts.map((a) => ({ X: a.X, Y: a.Y, acts: [a] }));
  // the two closest join, again and again, until all are far enough apart
  const min = least / k;
  for (;;) {
    let bi = -1, bj = -1, bd = min;
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const d = Math.hypot(groups[i].X - groups[j].X, groups[i].Y - groups[j].Y);
      if (d < bd) { bd = d; bi = i; bj = j; }
    }
    if (bi < 0) break;
    const a = groups[bi], b = groups[bj], list = a.acts.concat(b.acts);
    groups.splice(bj, 1);
    groups[bi] = { ...middle(list), acts: list, area: a.area };
  }
  return groups;
}
function middle(list) {
  let X = 0, Y = 0;
  for (const a of list) { X += a.X; Y += a.Y; }
  return { X: X / list.length, Y: Y / list.length };
}
/** the box round a group's acts, and how far apart the farthest two are (amot) */
export function spanOf(acts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const a of acts) { x0 = Math.min(x0, a.X); y0 = Math.min(y0, a.Y); x1 = Math.max(x1, a.X); y1 = Math.max(y1, a.Y); }
  return { rect: [[x0, y0], [x1, y1]], span: Math.hypot(x1 - x0, y1 - y0) };
}
