// Names on the map: where each one goes. A name is one line in the interface's language; it lies wholly on its own place,
// or (a small room, a gate, a thing) right beside it, or stands off with a thin line to it. It never runs across a wall, a
// room's outline, a ring or a table; 12 px stay clear between two names and between a name and a badge.
// Where that is not possible the name is left out: it comes when the visitor draws nearer, chooses the place, or in the
// list of places. mappanel.js decides which places ask for a name at the scale in view, and shows what is placed here.
export const FONT = "Assistant, 'Noto Sans Hebrew', Arial, sans-serif";
export const CLEAR = 13; // (12, and one for the rounding of letters)
const SIZE = { 3: 18, 2: 16, 1: 14.5 };
const LINE = 1.16;
const NONE = new Float32Array(0);
/** where a name may stand off: directions and how far (px), the nearest first */
const FAN = [14, 26, 42, 60, 84].flatMap((d) => [[0, -1], [0, 1], [1, 0], [-1, 0], [0.7, -1], [-0.7, -1], [0.7, 1], [-0.7, 1], [1, -0.7], [-1, -0.7], [1, 0.7], [-1, 0.7], [1, -1], [-1, -1], [1, 1], [-1, 1]].map(([u, v]) => [u, v, d]));
/** the point of a side nearest to x, a little inside it */
const near = (x, a, b) => { const i = Math.min(4, (b - a) / 2); return Math.max(a + i, Math.min(b - i, x)); };
/** the point of a place's own ground nearest to (x, y), well inside it where it is wide enough (amot from its box's corner) */
const cores = new WeakMap();
function ownNear(grid, x, y) {
  let c = cores.get(grid);
  if (!c) {
    const { nx, ny, cw, ch, sum } = grid, s = nx + 1;
    c = [];
    for (let m = 1; m >= 0 && !c.length; m--) for (let j = m; j < ny - m; j++) for (let i = m; i < nx - m; i++) {
      if (sum[(j + m + 1) * s + i + m + 1] - sum[(j - m) * s + i + m + 1] - sum[(j + m + 1) * s + i - m] + sum[(j - m) * s + i - m] === (2 * m + 1) ** 2) c.push((i + 0.5) * cw, (j + 0.5) * ch);
    }
    cores.set(grid, c);
  }
  let at = -1, bd = Infinity;
  for (let i = 0; i < c.length; i += 2) { const d = (c[i] - x) ** 2 + (c[i + 1] - y) ** 2; if (d < bd) { bd = d; at = i; } }
  return at < 0 ? null : [c[at], c[at + 1]];
}
const ALONG = [-0.46, -0.15, 0.15, 0.46]; // where along a name the ground under it is looked at

const widths = new Map();
let mg = null;
/** the width of a line (the canvas font cache is only right once the web fonts have loaded: clearMeasureCache) */
export function textWidth(font, text) {
  const key = `${font}|${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    mg ||= document.createElement('canvas').getContext('2d');
    if (mg.font !== font) mg.font = font;
    w = Math.ceil(mg.measureText(text).width) + 1;
    if (widths.size > 4000) widths.clear();
    widths.set(key, w);
  }
  return w;
}
export function clearMeasureCache() { widths.clear(); }
export const fontOf = (tier, scale) => `${tier === 1 ? 600 : 700} ${Math.round(SIZE[tier] * scale * 10) / 10}px/${LINE} ${FONT}`;
/** measure a place's name and sort its ground ahead of time (idle time after the first view) */
export function warmPlace(name, z, scale = 1) {
  textWidth(fontOf(1, scale), name);
  if (z.tier > 1) { textWidth(fontOf(2, scale), name); textWidth(fontOf(3, scale), name); }
  if (z.grid) orderOf(z.grid, z.main, z.anchor);
}

/** the cells of a place's grid from its anchor outward, once per place (as cell numbers) */
const orders = new WeakMap();
function orderOf(grid, main, anchor) {
  let o = orders.get(grid);
  if (o) return o;
  const { nx, ny, cw, ch, sum } = grid, ax = (anchor[0] - main[0][0]) / cw - 0.5, ay = (anchor[1] - main[0][1]) / ch - 0.5;
  o = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const own = sum[(j + 1) * (nx + 1) + i + 1] - sum[j * (nx + 1) + i + 1] - sum[(j + 1) * (nx + 1) + i] + sum[j * (nx + 1) + i];
    if (own) o.push(j * nx + i);
  }
  const d = (c) => ((c % nx - ax) * cw) ** 2 + ((((c / nx) | 0) - ay) * ch) ** 2;
  o.sort((a, b) => d(a) - d(b));
  orders.set(grid, o);
  return o;
}

/**
 * items, the most important first: { id, name, tier, main: [[x0,y0],[x1,y1]], anchor: [X,Y], grid? (model.js: its own
 *   ground; without one the whole box is its own), inside, on? (without a grid): (X, Y) → may it lie on this ground?,
 *   beside: may it stand there?, gap? px from its mark, edge? amot of wall round it, force,
 *   again?: only if the item of the same id before it found no room }
 * T: view.tf(); taken: [{ l, t, r, b, c }] what is there already (c: px to keep clear of it)
 * bars: Float32Array of [l, t, r, b, solid] px: what no name may run across (plan.js obstacles)
 * lead: how many names may stand off with a line; room(it) → { id, area } of the room a thing stands in: its names take a fifth of it at most
 * clearOf(id, X, Y): may a name that stands off lie on this ground?
 * open(id, X, Y): may the name of id stand on this ground beside its place?
 * → { placed: [{ id, x, y, w, h, rot, font, item, l, t, r, b, line? [x0, y0, x1, y1] }] (x, y: the middle, css px), next() } next places one name and
 *   answers whether more are waiting, so that the work can be spread over frames
 */
export function labelPlacer(items, T, taken, scale, { open, bars = NONE, lead = 0, room, clearOf } = {}) {
  const { k, W, H } = T, placed = [];
  let at = 0;
  const used = new Map();
  /** does a name here run across something? on a solid thing never; an outline must be wholly round it or wholly clear */
  const crosses = (l, t, r, b) => {
    for (let i = 0; i < bars.length; i += 5) {
      if (l >= bars[i + 2] + 1 || r <= bars[i] - 1 || t >= bars[i + 3] + 1 || b <= bars[i + 1] - 1) continue;
      if (bars[i + 4] || l < bars[i] + 1 || r > bars[i + 2] - 1 || t < bars[i + 1] + 1 || b > bars[i + 3] - 1) return true;
    }
    return false;
  };
  const inWall = (x, y) => { for (let i = 0; i < bars.length; i += 5) if (bars[i + 4] && x > bars[i] && x < bars[i + 2] && y > bars[i + 1] && y < bars[i + 3]) return true; return false; };
  const free = (l, t, r, b) => {
    if (l < 6 || t < 4 || r > W - 6 || b > H - 4) return false;
    for (let i = 0; i < taken.length; i++) { const o = taken[i], c = o.c ?? CLEAR; if (l < o.r + c && r > o.l - c && t < o.b + c && b > o.t - c) return false; }
    return true;
  };
  function one(it) {
    if (it.again && placed.some((p) => p.id === it.id)) return;
    const sx0 = T.x(it.main[0][0]), sx1 = T.x(it.main[1][0]), sy0 = T.y(it.main[1][1]), sy1 = T.y(it.main[0][1]);
    if (sx1 < 0 || sx0 > W || sy1 < 0 || sy0 > H) return;
    const sw = sx1 - sx0, sh = sy1 - sy0;
    if (Math.max(sw, sh) < 7 && !it.force) return;
    const font = fontOf(it.tier, scale), w = textWidth(font, it.name), h = Math.ceil(SIZE[it.tier] * scale * LINE);
    let hit = null;
    const rm = room?.(it) || null, size = (w + CLEAR) * (h + CLEAR);
    if (rm && (used.get(rm.id) || 0) + size > rm.area * 0.2 && used.has(rm.id)) return;
    const put = (x, y, rot, ground) => {
      const a = (rot ? h : w) / 2, b = (rot ? w : h) / 2;
      if (!free(x - a, y - b, x + a, y + b) || crosses(x - a, y - b + 2, x + a, y + b - 2) || (ground && !ground(x, y))) return false;
      hit = { id: it.id, x, y, w, h, rot, font, item: it, l: x - a, t: y - b, r: x + a, b: y + b, c: CLEAR };
      return true;
    };
    // on its own ground, as near its middle as may be; a long narrow place takes its name along it
    if (it.inside) {
      for (const rot of sh > sw * 2 ? [false, true] : [false]) {
        const a = (rot ? h : w) / 2 + 2, b = (rot ? w : h) / 2;
        if (hit || a * 2 > sw || b * 2 > sh) continue;
        const g = it.grid;
        if (g) {
          const { nx, ny, cw, ch, sum } = g, order = orderOf(g, it.main, it.anchor), pw = cw * k, ph = ch * k;
          for (let n = 0; n < order.length; n++) {
            const c = order[n], i = c % nx, j = (c / nx) | 0, y = sy1 - (j + 0.5) * ph;
            let x = sx0 + (i + 0.5) * pw;
            if (Math.abs(x - (sx0 + sx1) / 2) <= pw * 0.51) x = (sx0 + sx1) / 2; // (a tight place takes its name exactly in its middle)
            if (x < a || y < b || x > W - a || y > H - b) continue;
            const i0 = Math.floor((x - a - sx0) / pw + 0.12), i1 = Math.floor((x + a - sx0) / pw - 0.12), j0 = Math.floor((sy1 - y - b) / ph + 0.12), j1 = Math.floor((sy1 - y + b) / ph - 0.12);
            if (i0 < 0 || j0 < 0 || i1 >= nx || j1 >= ny) continue;
            const s = nx + 1, own = sum[(j1 + 1) * s + i1 + 1] - sum[j0 * s + i1 + 1] - sum[(j1 + 1) * s + i0] + sum[j0 * s + i0];
            if (own === (i1 - i0 + 1) * (j1 - j0 + 1) && put(x, y, rot)) break;
          }
        } else {
          const ax = T.x(it.anchor[0]), ay = T.y(it.anchor[1]), rx = sw / 2 - a, ry = sh / 2 - b, mx = (sx0 + sx1) / 2, my = (sy0 + sy1) / 2;
          const own = it.on && ((x, y) => ALONG.every((f) => [-0.3, 0.3].every((g) => it.on(T.X(x + (rot ? g * h : f * w)), T.Y(y + (rot ? f * w : g * h))))));
          const fit = (x, y) => put(Math.max(mx - rx, Math.min(mx + rx, x)), Math.max(my - ry, Math.min(my + ry, y)), rot, own);
          if (!fit(ax, ay)) for (let n = 1; n <= 6 && !hit; n++) for (const [u, v] of [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) if (fit(mx + (u * rx * n) / 6, my + (v * ry * n) / 6)) break;
        }
      }
    }
    // right beside it, where nothing else could claim the name
    if (!hit && it.beside) {
      const g = (it.gap ?? 2) + (it.edge || 0) * k, mx = (sx0 + sx1) / 2, my = (sy0 + sy1) / 2, dx = Math.max(0, (sw - w) / 2), dy = Math.max(0, (sh - h) / 2);
      const spots = [[mx, sy1 + g + h / 2], [mx, sy0 - g - h / 2], [sx1 + g + w / 2, my], [sx0 - g - w / 2, my]];
      if (dx > 8) spots.push([mx - dx, sy1 + g + h / 2], [mx + dx, sy1 + g + h / 2], [mx - dx, sy0 - g - h / 2], [mx + dx, sy0 - g - h / 2]);
      if (dy > 8) spots.push([sx1 + g + w / 2, my - dy], [sx1 + g + w / 2, my + dy], [sx0 - g - w / 2, my - dy], [sx0 - g - w / 2, my + dy]);
      // a name wider than a narrow mark may lean to one side of it
      if (w > sw + 16) { const s = (w - sw) / 2 - 4; spots.push([mx + s, sy1 + g + h / 2], [mx - s, sy1 + g + h / 2], [mx + s, sy0 - g - h / 2], [mx - s, sy0 - g - h / 2]); }
      // or stand off to a corner of it (a small one: past the corner of a court it would read as its neighbour's)
      const cx = (sw + w) / 2 - Math.min(10, sw * 0.6);
      if (sw < w * 1.5) spots.push([mx + cx, sy1 + g + h / 2], [mx - cx, sy1 + g + h / 2], [mx + cx, sy0 - g - h / 2], [mx - cx, sy0 - g - h / 2]);
      const ground = open && ((x, y) => {
        for (const f of ALONG) { const X = T.X(x + f * w); if (!open(it.id, X, T.Y(y - h * 0.35)) || !open(it.id, X, T.Y(y + h * 0.35))) return false; }
        return true;
      });
      for (const [x, y] of spots) if (put(x, y, false, ground)) break;
    }
    // or a little way off, with a thin line to it
    if (!hit && it.lead && lead > 0) {
      const vx0 = Math.max(4, sx0), vx1 = Math.min(W - 4, sx1), vy0 = Math.max(4, sy0), vy1 = Math.min(H - 4, sy1), mx = (vx0 + vx1) / 2, my = (vy0 + vy1) / 2;
      if (vx1 > vx0 && vy1 > vy0) for (let n = 0; n < FAN.length && !hit; n++) {
        const [u, v, d] = FAN[n], x = mx + u * ((vx1 - vx0) / 2 + d + w / 2), y = my + v * ((vy1 - vy0) / 2 + d + h / 2);
        if (!free(x - w / 2, y - h / 2, x + w / 2, y + h / 2) || crosses(x - w / 2, y - h / 2 + 2, x + w / 2, y + h / 2 - 2)) continue;
        // from just inside the shape to the nearest edge of the name
        let px = near(x, vx0, vx1), py = near(y, vy0, vy1);
        if (it.grid) { const o = ownNear(it.grid, (Math.max(vx0, Math.min(vx1, x)) - sx0) / k, (sy1 - Math.max(vy0, Math.min(vy1, y))) / k); if (!o) continue; px = sx0 + o[0] * k; py = sy1 - o[1] * k; if (px < vx0 || px > vx1 || py < vy0 || py > vy1 || inWall(px, py)) continue; }
        const qx = Math.max(x - w / 2, Math.min(x + w / 2, px)), qy = Math.max(y - h / 2 + 2, Math.min(y + h / 2 - 2, py)), len = Math.hypot(qx - px, qy - py);
        if (len < 6 || len > 110) continue;
        let clear = true;
        for (let i = 0; i <= 6 && clear; i++) { const X = px + ((qx - px) * i) / 6, Y = py + ((qy - py) * i) / 6; for (const o of taken) if (X > o.l - 5 && X < o.r + 5 && Y > o.t - 5 && Y < o.b + 5) { clear = false; break; } }
        if (!clear || !put(x, y, false, clearOf && ((X, Y) => ALONG.every((f) => clearOf(it.id, T.X(X + f * w), T.Y(Y)))))) continue;
        hit.line = [px, py, qx, qy];
        lead--;
        for (let i = 1; i <= 5; i++) { const X = px + ((qx - px) * i) / 6, Y = py + ((qy - py) * i) / 6; taken.push({ l: X - 1, r: X + 1, t: Y - 1, b: Y + 1, c: 3 }); }
      }
    }
    if (hit) { taken.push(hit); placed.push(hit); if (rm) used.set(rm.id, (used.get(rm.id) || 0) + size); }
  }
  return { placed, next() { if (at < items.length) one(items[at++]); return at < items.length; } };
}
/** all of them at once */
export function layoutLabels(...a) { const p = labelPlacer(...a); while (p.next()); return p.placed; }
