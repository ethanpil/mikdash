// The camera's way through the next half minute. Every KEY half-seconds a few dozen places round the one to follow are
// weighed (is his face seen, are his hands, is anyone or any wall between, how large he is in the frame, where the light
// comes from), and the best chain of places is taken over the whole stretch at once: moving costs a little, moving fast or
// turning fast costs much, a cut costs enough to be rare. The chain is then drawn as one smooth way that keeps off walls.
//
//   planShot(story, sight, opts) -> generator; its return value: { dt, m, pos, aim: Float32Array(3m), cut: Uint8Array(m), seen, fov, keys }
//     opts: { fov, aspect, free: { w, h } (share of the picture not under a card), sun: { x, y, z } | null, still: no motion,
//             from: { pos, aim } | null (where the camera is now), opening: true (begin with where we are), bodies(k) }
import { PT } from './probe.js';
import { lying } from './story.js';

export const KEY = 3, DT = 0.25;
const DEG = Math.PI / 180, hyp = Math.hypot;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const AZ = 16, ELEV = [[3, 14, 30, 50], [5, 16, 32, 52], [8, 22, 38, 56], [30, 42, 56]];
const WHIRL = Math.cos(17 * DEG); // (a turn within one DT that no eye can follow)
const TAKE = 26, LOOKED = 90; // the good places kept at a key; how many are looked at in full to find them
const BODY = 0.24;
const CUT = 2.8, CLOSE_BODY = 1.05, CLOSE_WALL = 0.34;
const turn = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };

/** the mean of a track over time (Gaussian, sig in samples); never across a cut */
function smooth(a, n, c, sig, cut = null) {
  const out = a.slice(), w = Math.ceil(sig * 2.5);
  for (let i = 0; i < n; i++) {
    let lo = i, hi = i;
    while (lo > 0 && i - lo < w && !(cut && cut[lo])) lo--;
    while (hi < n - 1 && hi - i < w && !(cut && cut[hi + 1])) hi++;
    for (let q = 0; q < c; q++) {
      let s = 0, sw = 0;
      for (let j = i - w; j <= i + w; j++) {
        // (past an end the value there is mirrored, so that the ends do not lag)
        const g = Math.exp(-0.5 * ((j - i) / sig) ** 2), e = clamp(j, lo, hi);
        const v = j === e ? a[e * c + q] : 2 * a[e * c + q] - a[clamp(2 * e - j, lo, hi) * c + q];
        s += g * v; sw += g;
      }
      out[i * c + q] = s / sw;
    }
  }
  return out;
}

export function* planShot(S, sight, o) {
  const { n, step } = S, people = S.kind === 'people';
  const tV = Math.tan((o.fov * DEG) / 2) * clamp(o.free.h, 0.3, 1), tH = Math.tan((o.fov * DEG) / 2) * o.aspect * clamp(o.free.w, 0.3, 1);
  const fit = (w, h) => Math.max(h / (2 * tV), w / (2 * tH));
  const room = sight.roomAt(S.focus.x, S.focus.y, S.focus.z), keys = Math.floor((n - 1) / KEY) + 1;
  const hint = S.hint || {}, scale = clamp(hint.dist || 1, 0.4, 3);
  const sun = o.sun && !room && o.sun.y > 0.05 ? o.sun : null, sunH = sun ? hyp(sun.x, sun.z) : 1;

  // ---------------- what to frame, step by step: base (the camera moves round it) and aim, for each size of picture
  // a jump of the subject: the view passes to someone far off
  const jump = new Uint8Array(n);
  let base, aim, dist, wants;
  if (people) {
    for (let k = 1; k < n; k++) if (S.lead[k] !== S.lead[k - 1] && hyp(S.chest[3 * k] - S.chest[3 * k - 3], S.chest[3 * k + 2] - S.chest[3 * k - 1]) > 3.5) jump[k] = 1;
    const G = new Float64Array(3 * n), E = new Float64Array(3 * n), C = new Float64Array(3 * n);
    for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) {
      const i = 3 * k + c, m = S.mates[k].length >= 2 ? 0.75 : 0.4;
      G[i] = S.group[4 * k + c] * m + S.chest[i] * (1 - m);
      const f = c === 0 ? S.focus.x : c === 1 ? S.focus.y : S.focus.z;
      // (from above: towards the place of the rite, but never so far that he leaves the picture)
      E[i] = G[i] + (f - G[i]) * 0.4 * Math.min(1, 9 / (hyp(S.focus.x - G[3 * k], S.focus.z - G[3 * k + 2]) + 1e-6));
      C[i] = S.low[k] ? S.chest[i] : S.head[i] * 0.42 + S.work[i] * 0.58;
    }
    const chest = smooth(S.chest, n, 3, 2.4, jump), g = smooth(G, n, 3, 3, jump), e = smooth(E, n, 3, 5, jump);
    base = [chest, chest, g, e];
    aim = [smooth(C, n, 3, 1.3, jump), smooth(S.chest, n, 3, 1.4, jump), g, e];
    dist = (k, s) => {
      const r = S.group[4 * k + 3], many = S.mates[k].length >= 2;
      return scale * (s === 0 ? Math.max(1.9, fit(1.5, 1.75)) : s === 1 ? Math.max(2.8, fit(2.5, 2.8)) : s === 2 ? clamp(Math.max(fit(5, 4.6), many ? fit(2 * r + 0.8, 2.6) : 0), 4.6, 15) : clamp(fit(15, 13), 13, 24));
    };
    wants = wanted(S, room, o.opening && !o.from, hint);
  } else {
    const B = new Float64Array(3 * n);
    for (let k = 0; k < n; k++) { B[3 * k] = S.focus.x; B[3 * k + 1] = S.focus.y; B[3 * k + 2] = S.focus.z; }
    base = aim = [B, B, B, B];
    wants = null;
  }
  const azStand = Math.atan2(S.stand.x - S.focus.x, -(S.stand.z - S.focus.z)), dStand = hyp(S.stand.x - S.focus.x, S.stand.z - S.focus.z);
  const front = hint.side === 'left' ? -80 * DEG : hint.side === 'right' ? 80 * DEG : hint.side === 'back' ? Math.PI : null;

  // ---------------- is a line of sight open? (asked again and again for the same few places: remembered)
  const memo = new Map();
  const see = (x, y, z, X, Y, Z) => {
    const q = (v, m, b) => ((Math.round(v * b) % m) + m) % m;
    const key = (((((q(x, 512, 6) * 512 + q(y, 512, 6)) * 512 + q(z, 512, 6)) * 256 + q(X, 256, 5)) * 256 + q(Y, 256, 5)) * 256) + q(Z, 256, 5);
    let r = memo.get(key);
    if (r === undefined) memo.set(key, r = sight.clear(x, y, z, X, Y, Z) ? 1 : 0);
    return r;
  };
  const airy = new Map();
  /** room to be: 0 … GAP metres, or −1 where a camera may not be */
  const airAt = (x, y, z) => {
    const key = (Math.round(x * 5) + 4096) * 67108864 + (Math.round(z * 5) + 4096) * 4096 + Math.round(y * 5) + 1024;
    let r = airy.get(key);
    if (r === undefined) { r = sight.gap(x, y, z); if (r >= CLOSE_WALL * 0.8 && !sight.free(x, y, z)) r = -1; airy.set(key, r); }
    return r;
  };
  /** the people in the way at step k: does one of them stand across the line? */
  const bodies = o.bodies;
  function across(k, x, y, z, X, Y, Z, self) {
    const B = bodies(k), dx = X - x, dz = Z - z, dy = Y - y, L2 = dx * dx + dz * dz || 1e-9;
    for (let i = 0; i < B.length; i += 5) {
      if (B[i + 4] === self) continue;
      const t = ((B[i] - x) * dx + (B[i + 2] - z) * dz) / L2;
      if (t <= 0.02 || t >= 0.97) continue;
      if ((x + dx * t - B[i]) ** 2 + (z + dz * t - B[i + 2]) ** 2 > BODY * BODY) continue;
      const h = y + dy * t - B[i + 1];
      if (h > 0 && h < B[i + 3]) return true;
    }
    return false;
  }
  function nearest(k, x, y, z) {
    const B = bodies(k);
    let d = 9;
    for (let i = 0; i < B.length; i += 5) {
      const h = Math.max(0, B[i + 1] - y, y - B[i + 1] - B[i + 3]), q = hyp(B[i] - x, B[i + 2] - z, h);
      if (q < d) d = q;
    }
    return d;
  }

  // ---------------- what a place is worth at step k. cheap: without a look through the scene
  function cheap(k, x, y, z, s) {
    const i = 3 * k;
    if (!people) return 0;
    const b = base[s], X = b[i], Y = b[i + 1], Z = b[i + 2], dx = x - X, dz = z - Z, d = hyp(dx, dz) || 1e-6, az = Math.atan2(dx, -dz), el = Math.atan2(y - Y, d) / DEG;
    let c = 0;
    const phi = Math.abs(turn(az, S.heading[k] * DEG + (front ?? 0))) / DEG, act = S.act[k];
    if (!S.low[k] && s < 3) c += (front != null ? (phi / 60) ** 2 : phi < 15 ? 0.35 : phi <= 80 ? 0.15 * Math.abs(phi - (act ? 52 : 40)) / 40 : phi <= 110 ? 0.35 + ((phi - 80) / 30) * 0.55 : 0.9 + ((phi - 110) / 70) * 1.4) * (act ? 1.15 : 0.9);
    const w = wants[k];
    c += [0, 0.75, 2.3, 5][Math.abs(s - w)] * (s > w ? 1 : 0.9);
    c += 0.75 * ((el - (s === 3 ? 42 : s === 2 ? 20 : 13)) / 28) ** 2;
    if (sun) {
      const lit = (dx * sun.x + dz * sun.z) / (hyp(dx, dz) * sunH);
      c -= 0.28 * lit;
      const L = hyp(x - X, y - Y, z - Z), g = Math.acos(clamp(-((x - X) * sun.x + (y - Y) * sun.y + (z - Z) * sun.z) / L, -1, 1)) / DEG;
      if (g < 32) c += 1.6 * (1 - g / 32);
    }
    // the place of the rite behind him, and the side the stop was made for
    const fx = S.focus.x - x, fz = S.focus.z - z, fl = hyp(fx, fz) || 1;
    c -= 0.22 * (-(dx * fx + dz * fz) / (d * fl)) + 0.22 * Math.cos(turn(az, azStand));
    const nb = nearest(k, x, y, z);
    if (nb < CLOSE_BODY) return Infinity;
    if (nb < 1.7) c += 0.8 * (1.7 - nb);
    return c;
  }
  /** and what it sees */
  function full(k, x, y, z, s) {
    const air = airAt(x, y, z);
    if (air < CLOSE_WALL) return Infinity;
    let c = air < 0.6 ? 0.35 : 0;
    if (sight.swept(x, y, z)) c += 1.3; // (a door may come that way)
    if (sight.roomAt(x, y, z) !== room) c += room ? 2.2 : 1.2;
    const i = 3 * k;
    if (!people) {
      const r = S.radius * 0.6, X = S.focus.x, Y = S.focus.y, Z = S.focus.z, L = hyp(X - x, Z - z) || 1, ux = -(Z - z) / L, uz = (X - x) / L;
      const pull = Math.min(0.25, r / 4) + 0.15, tx = X - ((X - x) / L) * pull, tz = Z - ((Z - z) / L) * pull;
      let hid = 0;
      if (!seeFar(x, y, z, tx, Y, tz)) hid += s === 2 && S.kind === 'place' ? 5 : 2;
      if (!seeFar(x, y, z, tx + ux * r, Y, tz + uz * r)) hid++;
      if (!seeFar(x, y, z, tx - ux * r, Y, tz - uz * r)) hid++;
      if (!seeFar(x, y, z, tx, Y + r, tz)) hid++;
      return c + hid * 1.3 + 2.5 * sight.smoke(x, y, z, X, Y, Z);
    }
    const id = S.lead[k], H = S.head, W = S.work, act = S.act[k];
    const head = see(x, y, z, H[i], H[i + 1], H[i + 2]) && !across(k, x, y, z, H[i], H[i + 1], H[i + 2], id);
    const hand = see(x, y, z, W[i], W[i + 1], W[i + 2]) && !across(k, x, y, z, W[i], W[i + 1], W[i + 2], id);
    if (!head) c += 4.5;
    // (his body too: a lying man is all body, and a post before a standing one is in the way)
    if (!see(x, y, z, S.chest[i], S.chest[i + 1], S.chest[i + 2])) c += S.low[k] ? 2.5 : 1.2;
    if (!hand) c += act ? 4 : 2; else if (s < 2 && !S.low[k]) {
      // his own back between the camera and his hands
      const bx = S.chest[i], bz = S.chest[i + 2], dx = W[i] - x, dz = W[i + 2] - z, L2 = dx * dx + dz * dz || 1e-9, t = ((bx - x) * dx + (bz - z) * dz) / L2;
      if (t > 0 && t < 0.97 && hyp(x + dx * t - bx, z + dz * t - bz) < 0.17) c += act ? 1.5 : 0.4;
    }
    // some of the place round him, or he is only seen through a slit
    if (s >= 1) {
      const lx = z - S.chest[i + 2], lz = S.chest[i] - x, l = hyp(lx, lz) || 1, w = s === 1 ? 0.8 : s === 2 ? 1.5 : 2.4, Y = S.chest[i + 1] + 0.2;
      for (const q of [-w, w]) { const X = S.chest[i] + (lx / l) * q, Z = S.chest[i + 2] + (lz / l) * q; if (!see(x, y, z, X, Y, Z)) c += s === 1 ? 0.35 : 0.7; }
    }
    if (s >= 2 && S.mates[k].length) {
      let hid = 0;
      const M = S.mates[k], jn = Math.min(4, M.length);
      for (let j = 0; j < jn; j++) { const A = S.tracks[M[Math.floor((j * M.length) / jn)]].at, p = k * PT; if (!see(x, y, z, A[p + 3], A[p + 4], A[p + 5])) hid++; }
      c += (1.6 * hid) / jn;
    }
    if (act && s < 2 && hyp(S.focus.x - W[i], S.focus.z - W[i + 2]) < 5 && !see(x, y, z, S.focus.x + (x - S.focus.x) * 0.12, S.focus.y + (y - S.focus.y) * 0.12, S.focus.z + (z - S.focus.z) * 0.12)) c += 0.5;
    return c + 3 * sight.smoke(x, y, z, H[i], H[i + 1], H[i + 2]);
  }
  const seeFar = (x, y, z, X, Y, Z) => (sight.clear(x, y, z, X, Y, Z, 0.6) ? 1 : 0);

  // ---------------- the places to choose from at step k (world), cheapest first
  function places(k) {
    const out = [], i = 3 * k;
    const put = (x, y, z, s, c) => { if (c < Infinity) out.push({ x, y, z, s, c, k }); };
    if (people) {
      const w = wants[k];
      for (let s = 0; s < 4; s++) {
        if (Math.abs(s - w) > 1 + (room ? 1 : 0) && !(w === 3 && s === 1 && room)) continue;
        const d = dist(k, s), b = base[s];
        for (const el of ELEV[s]) for (let a = 0; a < AZ; a++) {
          const az = (a / AZ) * 2 * Math.PI, ce = Math.cos(el * DEG) * d, x = b[i] + Math.sin(az) * ce, y = b[i + 1] + Math.sin(el * DEG) * d, z = b[i + 2] - Math.cos(az) * ce;
          put(x, y, z, s, cheap(k, x, y, z, s));
        }
      }
    } else {
      const T = k * step, prog = clamp(T / 14, 0, 1), F = S.focus, r = S.radius;
      if (S.kind === 'place' && dStand > 25) {
        const fx = -Math.sin(azStand), fz = Math.cos(azStand), run = Math.min(0.35 * dStand, 30), side = Math.min(0.12 * dStand, 9), up0 = room ? 2.4 : 13, up1 = room ? 2 : 4.5, up = up0 * (up1 / up0) ** Math.min(1, T / 6);
        for (const f of [-0.15, 0, 0.3, 0.6, 1]) for (const l of [-1, -0.4, 0, 0.4, 1]) for (const u of [2, 3.5, 6, 10, 15]) {
          put(S.stand.x + fx * f * run - fz * l * side, S.stand.y + u, S.stand.z + fz * f * run + fx * l * side, 2, 2.2 * (f - prog) ** 2 + 0.7 * Math.log(u / up) ** 2 + 0.25 * Math.abs(l));
        }
      } else {
        const d0 = clamp(scale * fit(2.3 * r, 2.3 * r), 1.6, Math.max(2.4, dStand * 1.25)), swing = Math.sin(((T - 2) / 16) * Math.PI) * 24;
        for (const off of [-70, -50, -34, -20, -8, 8, 20, 34, 50, 70]) for (const q of [0.62, 0.8, 1, 1.4, 2]) for (const el of [-24, -12, -3, 6, 16, 30]) {
          const d = d0 * q, az = azStand + off * DEG, y = F.y + Math.sin(el * DEG) * d, want = o.opening && !o.from && T < 1.6 ? (room ? 1.15 : 1.9) : 1;
          const ideal = o.opening && T < 1.6 && !room ? 24 : 4;
          put(F.x + Math.sin(az) * Math.cos(el * DEG) * d, y, F.z - Math.cos(az) * Math.cos(el * DEG) * d, 2, 0.9 * ((off - swing) / 40) ** 2 + 2.4 * Math.log(q / want) ** 2 + 0.6 * ((el - ideal) / 22) ** 2);
        }
      }
    }
    return out.sort((a, b) => a.c - b.c);
  }
  const towards = (p, k, s) => { const a = aim[s], i = 3 * k, x = a[i] - p.x, y = a[i + 1] - p.y, z = a[i + 2] - p.z, l = hyp(x, y, z) || 1; return [x / l, y / l, z / l]; };

  // ---------------- still pictures: one place for each stretch, chosen to serve all of it
  if (o.still) {
    const parts = [];
    for (let a = 0; a < n;) {
      let b = a + 1;
      while (b < n && b - a < 18 && !jump[b] && !(people && S.lead[b] !== S.lead[a] && b - a >= 8)) b++;
      if (n - b < 8 && !jump[b]) b = n;
      parts.push([a, b]); a = b;
    }
    const m = Math.round((n - 1) * step / DT) + 1, pos = new Float32Array(3 * m), aims = new Float32Array(3 * m), cut = new Uint8Array(m), seen = new Float32Array(n);
    let last = null;
    for (const [a, b] of parts) {
      const mid = Math.floor((a + b) / 2), at = [a, Math.floor((a + mid) / 2), mid, Math.floor((mid + b) / 2), b - 1].map((k) => clamp(k, 0, n - 1));
      let best = null, bc = Infinity, looked = 0;
      for (const p of places(mid)) {
        if (best && (p.c > bc || looked > LOOKED)) break;
        looked++;
        let c = 0;
        for (const k of at) { c += Math.min(9, cheap(k, p.x, p.y, p.z, p.s)) + full(k, p.x, p.y, p.z, p.s); if (c > bc * at.length) break; }
        c = c / at.length + (last && hyp(last.x - p.x, last.z - p.z) < 1.5 ? 1 : 0);
        if (c < bc) { bc = c; best = p; }
        if (!(looked % 6)) yield;
      }
      best ||= fallback(mid);
      last = best;
      const A = aim[best.s], c = [0, 0, 0];
      for (let k = a; k < b; k++) for (let q = 0; q < 3; q++) c[q] += A[3 * k + q] / (b - a);
      for (let j = Math.round((a * step) / DT); j < m && j * DT < b * step - 1e-6 + (b === n ? 1 : 0); j++) { pos[3 * j] = best.x; pos[3 * j + 1] = best.y; pos[3 * j + 2] = best.z; for (let q = 0; q < 3; q++) aims[3 * j + q] = c[q]; }
      if (a) cut[Math.round((a * step) / DT)] = 1;
    }
    for (let k = 0; k < n; k++) { const j = 3 * Math.min(m - 1, Math.round((k * step) / DT)); seen[k] = people ? view(k, pos[j], pos[j + 1], pos[j + 2]) : 1; }
    return { dt: DT, m, pos, aim: aims, cut, seen, fov: o.fov, still: true, room };
  }

  // ---------------- a place, a door, a crowd: one slow glide, chosen whole
  if (!people) return yield* glide();
  function* glide() {
    const F = S.focus, R = S.radius, D = Math.max(dStand, 0.5), vista = S.kind === 'place' && dStand > 25, T = (n - 1) * step, m = Math.round(T / DT) + 1;
    const fx = -Math.sin(azStand), fz = Math.cos(azStand), LOOKS = 9;
    const way = (g, u, out) => {
      const e = u * (1.35 - 0.35 * u); // (under way at once, slower towards the end)
      if (vista) {
        const f = g.f0 + (g.f1 - g.f0) * e, l = g.l0 + (g.l1 - g.l0) * e, h = g.u0 + (g.u1 - g.u0) * e;
        out[0] = S.stand.x + fx * f - fz * l; out[1] = S.stand.y + h; out[2] = S.stand.z + fz * f + fx * l;
      } else {
        const az = azStand + (g.a0 + (g.a1 - g.a0) * e) * DEG, d = g.d0 + (g.d1 - g.d0) * e, el = (g.e0 + (g.e1 - g.e0) * e) * DEG;
        out[0] = F.x + Math.sin(az) * Math.cos(el) * d; out[1] = F.y + Math.sin(el) * d; out[2] = F.z - Math.cos(az) * Math.cos(el) * d;
      }
      if (o.from) { const w = (1 - u) ** 3; out[0] += (o.from.pos.x - g.o[0]) * w; out[1] += (o.from.pos.y - g.o[1]) * w; out[2] += (o.from.pos.z - g.o[2]) * w; }
      return out;
    };
    const list = [], slow = Math.min(1, T / 20);
    if (vista) {
      const run = Math.min(0.12 * D, 9) * slow; // (what the stop tells of may lie right before one's feet)
      for (const f0 of [-15, -10, -5, 0]) for (const l0 of [-10, -5, -3, 0, 3, 5, 10]) for (const u0 of room ? [1.7, 2.4, 3.4] : [2, 4, 7, 11, 16]) for (const dl of [-6, -3, 3, 6]) for (const k of [0.4, 0.7, 1]) {
        list.push({ f0, f1: f0 + run, l0, l1: l0 + dl * slow, u0, u1: Math.max(1.8, u0 * k), c: 0.3 * Math.abs(Math.log(u0 / (room ? 2.4 : 10))) + 0.03 * Math.abs(l0 + dl / 2) + (Math.abs(dl) < 5 ? 0.06 : 0) + (k === 1 ? 0.1 : 0) + (k === 0.4 ? 0.05 : 0) });
      }
    } else {
      const d0 = Math.max(clamp(scale * fit(2.3 * R, 2.3 * R), 1.6, Math.max(2.4, D * 1.25)), S.kind === 'place' ? 0.8 * D : 0);
      for (const a0 of [-62, -46, -32, -20, -8, 8, 20, 32, 46, 62]) for (const da of [-20, -11, 11, 20]) for (const q of [0.62, 0.8, 1, 1.3, 1.7]) for (const e0 of [-20, -8, 2, 12, 24, 38]) for (const de of [0, -9]) {
        list.push({ a0, a1: a0 + da * slow, d0: d0 * q * 1.12, d1: d0 * q * 0.92, e0, e1: e0 + de * slow, c: 0.5 * ((a0 + da / 2) / 45) ** 2 + 2 * Math.log(q) ** 2 + 0.5 * ((e0 + de / 2 - (room ? 4 : 10)) / 22) ** 2 + (Math.abs(da) < 15 ? 0 : 0.08) });
      }
    }
    if (o.from) for (const g of list) { const P = way({ ...g, o: [0, 0, 0] }, 0, [0, 0, 0]); g.o = [0, 0, 0]; const back = o.from; o.from = null; way(g, 0, P); o.from = back; g.o = P; g.c += 0.12 * hyp(P[0] - back.pos.x, P[1] - back.pos.y, P[2] - back.pos.z); }
    list.sort((a, b) => a.c - b.c);
    const p = [0, 0, 0], q = [0, 0, 0];
    let best = null, bc = Infinity, looked = 0;
    for (const g of list) {
      if (g.c >= bc || looked > 420) break;
      looked++;
      let c = g.c;
      for (let j = 0; j < LOOKS && c < bc; j++) {
        const u = j / (LOOKS - 1);
        way(g, u, p);
        if (vista) { // the ground before the visitor's feet belongs to the picture: the stop speaks of it too
          const ahead = 7 - (p[0] - S.stand.x) * fx - (p[2] - S.stand.z) * fz, below = Math.atan2(p[1] - S.stand.y, Math.max(0.5, ahead)) / DEG, up = Math.atan2(F.y - p[1], hyp(F.x - p[0], F.z - p[2])) / DEG;
          c += (0.2 * Math.max(0, below + up - (o.fov / 2 - 3))) / LOOKS;
        }
        c += full(Math.round(u * (n - 1)), p[0], p[1], p[2], 2) / LOOKS * 1.6;
        if (nearest(Math.round(u * (n - 1)), p[0], p[1], p[2]) < 1) c += 0.5;
        if (sun) { const L = hyp(F.x - p[0], F.y - p[1], F.z - p[2]), a = Math.acos(clamp(((F.x - p[0]) * sun.x + (F.y - p[1]) * sun.y + (F.z - p[2]) * sun.z) / L, -1, 1)) / DEG; if (a < 25) c += 0.12 * (1 - a / 25); }
        if (j && c < bc && !sight.clear(q[0], q[1], q[2], p[0], p[1], p[2], 0)) c = Infinity;
        if (j && c < bc) for (const w of [0.25, 0.5, 0.75]) if (airAt(q[0] + (p[0] - q[0]) * w, q[1] + (p[1] - q[1]) * w, q[2] + (p[2] - q[2]) * w) < CLOSE_WALL) c = Infinity;
        q[0] = p[0]; q[1] = p[1]; q[2] = p[2];
      }
      if (c < bc) { bc = c; best = g; }
      if (!(looked % 2)) yield;
    }
    const pos = new Float32Array(3 * m), aims = new Float32Array(3 * m), cut = new Uint8Array(m);
    let still = null;
    if (!best) { still = o.from?.pos || fallback(0); }
    for (let j = 0; j < m; j++) {
      if (best) way(best, j / (m - 1), p); else { p[0] = still.x; p[1] = still.y; p[2] = still.z; }
      pos.set(p, 3 * j);
      aims[3 * j] = F.x; aims[3 * j + 1] = F.y; aims[3 * j + 2] = F.z;
      if (o.from?.aim) { const w = Math.max(0, 1 - (j * DT) / 5) ** 2; aims[3 * j] += (o.from.aim.x - F.x) * w; aims[3 * j + 1] += (o.from.aim.y - F.y) * w; aims[3 * j + 2] += (o.from.aim.z - F.z) * w; }
    }
    return { dt: DT, m, pos, aim: aims, cut, seen: new Float32Array(n).fill(1), fov: o.fov, room };
  }

  // ---------------- the chain of places
  const chain = [], extra = new Map();
  function* weigh() {
    for (let q = 0; q < keys; q++) {
      const k = q * KEY;
      if (chain[q]) continue;
      const good = [];
      let looked = 0, open = 0;
      for (const p of places(k)) {
        if ((open >= TAKE && looked >= LOOKED * 0.5) || looked >= LOOKED * 2.5) break;
        looked++;
        const f = full(k, p.x, p.y, p.z, p.s);
        if (!(looked % 5)) yield;
        if (f === Infinity) continue;
        p.c += f; p.full = f;
        good.push(p);
        if (f < 1.5) open++;
      }
      // (men stand close round him: looked for more finely, from nearer and higher, between their shoulders)
      if (people && !good.some((p) => p.full < 1.5)) {
        let looks = 0;
        for (const p of between(k)) {
          if (looks++ > 160 || good.filter((q) => q.full < 1.5).length > 6) break;
          p.full = full(k, p.x, p.y, p.z, p.s);
          if (!(looks % 5)) yield;
          if (p.full < Infinity) { p.c += p.full; good.push(p); }
        }
      }
      if (!good.length) good.push(fallback(k));
      good.sort((a, b) => a.c - b.c);
      good.length = Math.min(good.length, TAKE + 8);
      chain[q] = good;
    }
  }
  function between(k) {
    const out = [], i = 3 * k, B = base[1], d1 = dist(k, 1);
    for (const q of [0.55, 0.75, 1, 1.35, 1.8]) for (const el of [8, 16, 26, 38, 50, 62]) for (let a = 0; a < 32; a++) {
      const d = d1 * q, az = (a / 32) * 2 * Math.PI, ce = Math.cos(el * DEG) * d, x = B[i] + Math.sin(az) * ce, y = B[i + 1] + Math.sin(el * DEG) * d, z = B[i + 2] - Math.cos(az) * ce, c = cheap(k, x, y, z, 1);
      if (c < Infinity) out.push({ x, y, z, s: 1, c: c + 0.5 * Math.abs(Math.log(q)), k });
    }
    return out.sort((a, b) => a.c - b.c);
  }
  /** everything is blocked: over the heads, or close to the man himself, from wherever there is air */
  function fallback(k) {
    const B = base[people ? 1 : 2], i = 3 * k;
    let best = null, bc = Infinity;
    for (const d of [1.3, 2, 3, 5, 8]) for (const el of [20, 45, 70, 85]) for (let a = 0; a < 12; a++) {
      const az = (a / 12) * 2 * Math.PI, x = B[i] + Math.sin(az) * Math.cos(el * DEG) * d, y = B[i + 1] + Math.sin(el * DEG) * d, z = B[i + 2] - Math.cos(az) * Math.cos(el * DEG) * d;
      const air = airAt(x, y, z);
      if (air < 0.2) continue;
      const c = (seeFar(x, y, z, B[i], B[i + 1], B[i + 2]) ? 0 : 6) + Math.abs(Math.log(d / 3)) + el / 60 + (air < CLOSE_WALL ? 1 : 0) + (people && nearest(k, x, y, z) < 0.8 ? 4 : 0);
      if (c < bc) { bc = c; best = { x, y, z, s: people ? 1 : 2, c: 6 + c, k }; }
    }
    // (no air at all: where the visitor's own eyes are)
    return best || { x: S.stand.x, y: S.stand.y + 1.62, z: S.stand.z, s: 2, c: 20, k };
  }
  const SPAN = KEY * step;
  /** from place a (step ka) to place b: [cost, is it a cut] */
  function pass(a, b, ka, kb, first) {
    const A = a.dir || (a.dir = towards(a, ka, a.s)), B = b.dir || (b.dir = towards(b, kb, b.s));
    const D = hyp(b.x - a.x, b.y - a.y, b.z - a.z), v = D / SPAN, w = Math.acos(clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1)) / DEG / SPAN;
    let hop = 0;
    for (let k = ka + 1; k <= kb; k++) hop |= jump[k];
    const top = first ? 9.5 : 4.6;
    let c = hop || v > top || w > 34 ? Infinity : (first ? (v / 7) ** 2 : 0.7 * Math.max(0, v - 1.3) ** 2) + (w / 22) ** 2 + (Math.abs(a.s - b.s) ? 0.12 : 0);
    if (c < Infinity && !linked(a, b, ka)) c = Infinity;
    // a cut has to change the picture, or it looks like a slip
    const other = w * SPAN > 32 || Math.abs(a.s - b.s) >= 1 || hop;
    const cutCost = first && !o.opening ? Infinity : hop ? 0.4 : other ? CUT : Infinity;
    return c <= cutCost ? [c, 0] : [cutCost, 1];
  }
  const links = new Map();
  function linked(a, b, ka) {
    if (hyp(b.x - a.x, b.y - a.y, b.z - a.z) < 0.3) return true;
    a.id ||= ++ids; b.id ||= ++ids;
    const key = a.id * 1e6 + b.id;
    let r = links.get(key);
    if (r === undefined) {
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, mz = (a.z + b.z) / 2;
      // (the way itself bends round the one it follows: its middle is asked for there)
      const c = base[a.s], i = 3 * ka, d = (hyp(a.x - c[i], a.z - c[i + 2]) + hyp(b.x - c[i], b.z - c[i + 2])) / 2, l = hyp(mx - c[i], mz - c[i + 2]) || 1, g = d / l < 1.8 ? d / l : 1;
      const X = c[i] + (mx - c[i]) * g, Z = c[i + 2] + (mz - c[i + 2]) * g;
      r = nearest(ka, X, my, Z) > 0.8 && see(a.x, a.y, a.z, X, my, Z) === 1 && see(X, my, Z, b.x, b.y, b.z) === 1;
      links.set(key, r);
    }
    return r;
  }
  let ids = 0;
  function* best() {
    let was = null;
    for (let q = 0; q < keys; q++) {
      const P = chain[q], k = q * KEY;
      for (const b of P) {
        const own = b.c + (extra.get(b) || 0);
        b.back = null; b.sum = own; b.cutIn = 0;
        if (q === 0) {
          if (o.from) { const a = { x: o.from.pos.x, y: o.from.pos.y, z: o.from.pos.z, s: b.s, dir: b.dir || (b.dir = towards(b, 0, b.s)) }; const D = hyp(b.x - a.x, b.y - a.y, b.z - a.z); b.sum += 2.2 * Math.min(D, 6) ** 1.2 * (sight.clear(a.x, a.y, a.z, b.x, b.y, b.z) ? 1 : 2); }
          continue;
        }
        let bs = Infinity;
        // (the likeliest first; the scene is asked only for those that could win)
        for (const a of was) {
          if (a.sum >= bs) break;
          const [c, cut] = pass(a, b, k - KEY, k, q <= 3 && a.s === 3);
          if (a.sum + c < bs) { bs = a.sum + c; b.back = a; b.cutIn = cut; }
        }
        if (!b.back) { b.back = was[0]; b.cutIn = 1; bs = was[0].sum + 8; }
        b.sum = bs + own;
      }
      was = [...P].sort((a, b) => a.sum - b.sum);
      yield;
    }
    const way = [];
    for (let p = was[0]; p; p = p.back) way.unshift(p);
    return way;
  }

  // ---------------- the chain drawn as one way
  const m = Math.round(((n - 1) * step) / DT) + 1;
  const at = (a, t, c) => { const i = Math.min(n - 2, Math.floor(t + 1e-6)), f = jump[i + 1] && t - i < 1 - 1e-6 ? 0 : t - i; return a[3 * i + c] * (1 - f) + a[3 * i + 3 + c] * f; };
  function* draw(way, sway) {
    const pos = new Float64Array(3 * m), am = new Float64Array(3 * m), cut = new Uint8Array(m);
    // when each cut falls: at the subject's own jump, else half way between the two places
    const cuts = way.map((p, q) => { if (!q || !p.cutIn) return null; for (let k = (q - 1) * KEY + 1; k <= q * KEY; k++) if (jump[k]) return k * step; return (q - 0.5) * SPAN; });
    // (a cut may fall just at a place of the chain, so it is marked here and not on the way through)
    for (const c of cuts) if (c != null) { const j = Math.ceil(c / DT - 1e-6); if (j < m) cut[j] = 1; }
    const rel = way.map((p, q) => { const b = base[p.s], i = 3 * q * KEY; const dx = p.x - b[i], dy = p.y - b[i + 1], dz = p.z - b[i + 2]; return { az: Math.atan2(dx, -dz), d: hyp(dx, dz), y: dy, s: p.s }; });
    for (let j = 0; j < m; j++) {
      const t = j * DT, q = Math.min(keys - 1, Math.floor(t / SPAN + 1e-9)), k = t / step;
      let a = rel[q], b = rel[Math.min(keys - 1, q + 1)], f = clamp(t / SPAN - q, 0, 1);
      const ct = cuts[q + 1];
      if (ct != null) { if (t < ct - 1e-6) b = a; else a = b; }
      if (a === b) f = 0;
      // (never quite at rest: a slow arc of a few degrees, and a little nearer)
      const az = a.az + turn(b.az, a.az) * f + sway * 6 * DEG * Math.sin((t * 2 * Math.PI) / 26), d = (a.d + (b.d - a.d) * f) * (1 - sway * 0.07 * Math.sin((t * Math.PI) / 26)), y = a.y + (b.y - a.y) * f;
      const v = [0, 0, 0];
      for (let c = 0; c < 3; c++) { v[c] = at(base[a.s], k, c) * (1 - f) + at(base[b.s], k, c) * f; am[3 * j + c] = at(aim[a.s], k, c) * (1 - f) + at(aim[b.s], k, c) * f; }
      pos[3 * j] = v[0] + Math.sin(az) * d; pos[3 * j + 1] = v[1] + y; pos[3 * j + 2] = v[2] - Math.cos(az) * d;
    }
    if (o.from) { pos[0] = o.from.pos.x; pos[1] = o.from.pos.y; pos[2] = o.from.pos.z; if (o.from.aim) { am[0] = o.from.aim.x; am[1] = o.from.aim.y; am[2] = o.from.aim.z; } }
    let p = pos;
    const w = { x: 0, y: 0, z: 0 };
    for (let it = 0; it < 6; it++) {
      p = smooth(p, m, 3, it === 5 ? 0.7 : it ? 1.6 : 3.2, cut);
      if (o.from) for (let c = 0; c < 3; c++) p[c] = pos[c];
      for (let j = o.from ? 1 : 0; j < m; j++) {
        const i = 3 * j, d = sight.gap(p[i], p[i + 1], p[i + 2]);
        if (d < (it === 5 ? 0.3 : 0.44)) { sight.away(p[i], p[i + 1], p[i + 2], w); const u = (it === 5 ? 0.32 : 0.48) - d; p[i] += w.x * u; p[i + 1] += w.y * u; p[i + 2] += w.z * u; }
        // and off the people it passes
        if (people) {
          const B = bodies(Math.min(n - 1, Math.round((j * DT) / step)));
          for (let q = 0; q < B.length; q += 5) {
            if (p[i + 1] < B[q + 1] - 0.4 || p[i + 1] > B[q + 1] + B[q + 3] + 0.5) continue;
            const dx = p[i] - B[q], dz = p[i + 2] - B[q + 2], r = hyp(dx, dz);
            if (r < 1 && r > 1e-3) { const u = (1 - r) / r; p[i] += dx * u; p[i + 2] += dz * u; }
          }
        }
      }
      yield;
    }
    // never through anything: where the line still touches something it waits before it, and goes on from beyond with a cut
    let ok = -1, held = false, bad = -1;
    for (let j = 0; j < m; j++) {
      const i = 3 * j, q = 3 * ok, x = p[i], y = p[i + 1], z = p[i + 2];
      if (cut[j]) bad = -1;
      const good = sight.gap(x, y, z) > 0.12 && (ok >= 0 && !cut[j] && !held || sight.free(x, y, z)) && (ok < 0 || cut[j] || held || sight.clear(p[q], p[q + 1], p[q + 2], x, y, z, 0));
      if (good) { if (held && hyp(x - p[q], y - p[q + 1], z - p[q + 2]) > 0.3) cut[j] = 1; if (bad >= 0) for (let e = bad; e < j; e++) { p[3 * e] = x; p[3 * e + 1] = y; p[3 * e + 2] = z; } ok = j; held = false; bad = -1; continue; }
      // (a stretch that begins in something begins where it first comes out)
      if (cut[j]) ok = -1;
      if (ok < 0) { if (bad < 0) bad = j; held = false; continue; }
      held = true;
      p[i] = p[q]; p[i + 1] = p[q + 1]; p[i + 2] = p[q + 2];
      // (stopping dead at the wall: the cut comes at once)
      if (sight.gap(x, y, z) > 0.12) { p[i] = x; p[i + 1] = y; p[i + 2] = z; cut[j] = 1; ok = j; held = false; }
    }
    yield;
    let aims = smooth(am, m, 3, 1.8, cut);
    if (people) {
      // a man who walks into the camera: it is already where it will be when he has passed
      const near = (j, i) => nearest(Math.min(n - 1, Math.round((j * DT) / step)), p[i], p[i + 1], p[i + 2]);
      for (let j = o.from ? 2 : 0; j < m; j++) {
        if (near(j, 3 * j) >= 0.6) continue;
        let e = j;
        while (e < m && near(e, 3 * e) < 0.6) e++;
        const go = e < m ? [3 * e, j ? 3 * (j - 1) : 3 * e] : j ? [3 * (j - 1)] : [];
        let to = -1, td = 0.6;
        for (const g of go) { let d = 9; for (let q = j; q < e; q++) d = Math.min(d, near(q, g)); if (d > td && sight.gap(p[g], p[g + 1], p[g + 2]) > 0.12) { to = g; td = d; break; } }
        if (to < 0) { j = e; continue; }
        const x = p[to], y = p[to + 1], z = p[to + 2], early = to === 3 * e;
        for (let q = j; q < e; q++) { p[3 * q] = x; p[3 * q + 1] = y; p[3 * q + 2] = z; }
        cut[early ? j : e] = 1;
        j = e;
      }
      // and what would be a whirl is a cut
      const dir = (j) => { const i = 3 * j, x = aims[i] - p[i], y = aims[i + 1] - p[i + 1], z = aims[i + 2] - p[i + 2], L = hyp(x, y, z) || 1; return [x / L, y / L, z / L]; };
      const whirl = [];
      for (let j = 1, A = dir(0); j < m; j++) {
        const B = dir(j);
        if (!cut[j] && A[0] * B[0] + A[1] * B[1] + A[2] * B[2] < WHIRL) whirl.push(j);
        A = B;
      }
      // (one cut for the whole of it: the camera is at once where the turning ends)
      for (let q = 0; q < whirl.length;) {
        const a = whirl[q];
        let e = a;
        while (q < whirl.length && whirl[q] - e <= 8) e = whirl[q++];
        for (let j = a; j < e; j++) for (let c = 0; c < 3; c++) { p[3 * j + c] = p[3 * e + c]; am[3 * j + c] = am[3 * e + c]; }
        for (let j = a + 1; j <= e; j++) cut[j] = 0;
        cut[a] = 1;
      }
      if (whirl.length) aims = smooth(am, m, 3, 1.8, cut);
      yield;
    }
    return { pos: Float32Array.from(p), aim: Float32Array.from(aims), cut };
  }
  /** what a place shows at step k: 1 his head and his hands, 0.5 one of them, 0 neither */
  function view(k, x, y, z) {
    const i = 3 * k, id = S.lead[k], H = S.head, W = S.work;
    return 0.5 * (sight.clear(x, y, z, H[i], H[i + 1], H[i + 2]) && !across(k, x, y, z, H[i], H[i + 1], H[i + 2], id)) + 0.5 * (sight.clear(x, y, z, W[i], W[i + 1], W[i + 2]) && !across(k, x, y, z, W[i], W[i + 1], W[i + 2], id));
  }

  yield* weigh();
  let done = null, seen = null;
  for (let round = 0; round < 3; round++) {
    const way = yield* best();
    const line = yield* draw(way, 1 - round / 2);
    const s = new Float32Array(n).fill(1);
    let sum = 0, bad = 0;
    for (let k = 0; k < n; k++) {
      const j = 3 * Math.min(m - 1, Math.round((k * step) / DT));
      if (people) s[k] = view(k, line.pos[j], line.pos[j + 1], line.pos[j + 2]);
      if (sight.gap(line.pos[j], line.pos[j + 1], line.pos[j + 2]) < 0.15) s[k] = 0;
      sum += s[k];
      if (s[k] < 1) {
        bad++;
        // (this stretch did not hold between its places: they cost more in the next round)
        const q = Math.min(keys - 1, Math.round(k / KEY));
        for (const w of [way[q]]) for (const p of chain[q]) if (hyp(p.x - w.x, p.y - w.y, p.z - w.z) < 1.2) extra.set(p, (extra.get(p) || 0) + 2.2 * (1 - s[k]));
      }
      if (!(k % 8)) yield;
    }
    if (!done || sum > done.sum + 0.4) { done = { ...line, sum, way }; seen = s; }
    if (bad < n * 0.04) break;
  }
  return { dt: DT, m, pos: done.pos, aim: done.aim, cut: done.cut, seen, fov: o.fov, room, way: done.way };
}

/** the size of picture wanted at each step: 3 from above, 2 the place and all who are in it, 1 the man, 0 his hands and what is in them */
function wanted(S, room, opening, hint) {
  const { n, step } = S, w = new Uint8Array(n).fill(1);
  let first = 0;
  while (first < n && !S.act[first]) first++;
  const est = opening ? Math.round(clamp(first * step - 2.6, 1.2, 2.6) / step) : 0;
  let since = 0, was = null;
  for (let k = 0; k < n; k++) {
    if (k < est) { w[k] = room ? 2 : 3; continue; }
    const many = S.mates[k].length >= 3, state = `${S.lead[k]}|${S.act[k]}|${many}`;
    if (state !== was) { since = k; was = state; }
    const t = (k - since) * step, run = S.act[k];
    if (hint.wide) { w[k] = 2; continue; }
    if (many) w[k] = t < 5 ? 2 : (t - 5) % 13 < 6 ? 1 : 2;
    else if (run) w[k] = t < 0.6 ? 1 : (t - 0.6) % 13 < 7 ? 0 : 1;
    else w[k] = t < 7 ? 1 : (t - 7) % 14 < 5 ? 2 : 1;
  }
  return w;
}

/** the people of a story as rows of [x, y (feet), z, height, track] at each step, with those who stand still about them */
export function bodiesOf(S, still) {
  const rows = [];
  for (let k = 0; k < S.n; k++) {
    const r = still.slice();
    for (let j = 0; j < S.tracks.length; j++) {
      const t = S.tracks[j], p = k * PT;
      if (!t.on[k]) continue;
      const low = lying(t.pose[k]);
      r.push(t.at[p], t.at[p + 1], t.at[p + 2], t.animal ? Math.min(1.2, t.at[p + 13]) : low ? 0.6 : Math.max(0.9, Math.min(1.72, t.at[p + 4] - t.at[p + 1] + 0.12)), j);
    }
    rows.push(r);
  }
  return (k) => rows[k];
}
