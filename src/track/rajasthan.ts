/**
 * The India track's own pieces (track 14): the stepwell with seats cut into its
 * walls, the hilltop fort with its gates and palace, sand dunes, camels, stone
 * elephants, festival canopies and flags. Render only. It borrows from the
 * stepwell at Chand Baori (zigzag flights of steps down to a square pool) and
 * the sandstone hill forts of Rajasthan. Called from landmarks.ts, in the same
 * frame: `u` runs along the front, `v` back from it.
 */
import { hash2 } from '../sim/rng';
import type { FlatBuilder } from './flatBuilder';
import type { CrowdSpot, LandmarkContext, Site } from './landmarks';

type P = [number, number];
type V3 = [number, number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };

const STONE = '#e0ab86';
const STONE_LIGHT = '#eec3a0';
const STONE_DARK = '#bd7f5a';
const TRIM = '#fbeed6';
const SHADE = '#7a4632';
const DOME = '#fbf0dc';
const GOLD = '#e2b13c';
const FESTIVAL = ['#d8327a', '#f2b41f', '#1f9aa8', '#f08a24', '#7a3fa0', '#2c8a4b', '#c8262c'];
const TURN = Math.PI * 2;

/** An onion dome with a gold finial, its rim at height y. */
function dome(fb: FlatBuilder, [x, y, z]: V3, r: number, colour = DOME, n = 8) {
  const at = (k: number, f: number, h: number): V3 => [x + Math.cos((k / n) * TURN) * r * f, y + h * r, z + Math.sin((k / n) * TURN) * r * f];
  const bands: P[] = [[0.94, 0], [1.06, 0.35], [0.88, 0.8], [0.45, 1.18], [0.06, 1.5]];
  for (let b = 0; b + 1 < bands.length; b++)
    for (let k = 0; k < n; k++) fb.quad(at(k, ...bands[b]), at(k + 1, ...bands[b]), at(k + 1, ...bands[b + 1]), at(k, ...bands[b + 1]), k % 2 ? colour : '#efdfc2');
  fb.box(x, y + r * 1.4, z, 0, 0.12 * r + 0.05, r * 0.55, 0.12 * r + 0.05, GOLD);
}

/** A chhatri, the small domed pavilion on posts that tops Rajasthani walls and towers. */
function chhatri(s: Site, u: number, v: number, y: number, r: number, colour = DOME) {
  for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(u + a * r * 0.72, v + b * r * 0.72, y, r * 0.2, r * 0.2, r * 1.5, TRIM);
  s.box(u, v, y + r * 1.5, r * 2.3, r * 2.3, r * 0.18, STONE_LIGHT);
  dome(s.fb, s.p(u, v, y + r * 1.68), r * 0.86, colour);
}

/** A round tower, a little wider at the foot, with a moulded rim. */
function tower(fb: FlatBuilder, x: number, z: number, lo: number, top: number, r: number, n = 10) {
  const at = (k: number, q: number, y: number): V3 => [x + Math.cos((k / n) * TURN) * q, y, z + Math.sin((k / n) * TURN) * q];
  const ring = (q0: number, y0: number, q1: number, y1: number, a: string, b: string) => {
    for (let k = 0; k < n; k++) fb.quad(at(k, q0, y0), at(k + 1, q0, y0), at(k + 1, q1, y1), at(k, q1, y1), k % 2 ? a : b);
  };
  ring(r * 1.18, lo, r, top - 1.2, STONE, '#d59a74');
  ring(r, top - 1.2, r * 1.14, top - 0.7, TRIM, TRIM);
  ring(r * 1.14, top - 0.7, r * 1.14, top, STONE_LIGHT, STONE);
  ring(r * 1.14, top, 0, top, STONE_DARK, STONE_DARK);
}

/** Pointed battlements along a wall top, from p to q. */
function merlons(fb: FlatBuilder, p: V3, q: V3, thick: number) {
  const d = Math.hypot(q[0] - p[0], q[2] - p[2]);
  const n = Math.max(1, Math.round(d / 1.9));
  const yaw = Math.atan2(q[0] - p[0], q[2] - p[2]);
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n;
    fb.box(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, yaw, thick, 1.1, 1.15, STONE_LIGHT);
  }
}

/** A fort wall through the points, `height` m tall, with a round tower at every bend. The ends stay open for a gate. */
export function fortWall(fb: FlatBuilder, points: P[], height: number, ctx: LandmarkContext) {
  const g = (p: P) => ctx.groundAt(p[0], p[1]);
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(d / 8));
    for (let k = 0; k < n; k++) {
      const at = (t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [p, q] = [at(k / n), at((k + 1) / n)];
      // Level lengths of wall, stepping with the hill.
      const y = Math.max(g(p), g(q)) + height;
      const low = Math.min(g(p), g(q));
      fb.wall(p[0], p[1], low, q[0], q[1], low, y - low, 1.8, k % 2 ? STONE : '#d9a27c', STONE_DARK, 2);
      fb.wall(p[0], p[1], y - 1.5, q[0], q[1], y - 1.5, 0.35, 2.1, TRIM, TRIM, 0);
      merlons(fb, [p[0], y, p[1]], [q[0], y, q[1]], 0.7);
    }
  }
  points.forEach((p, i) => {
    if (i === 0 || i === points.length - 1) return;
    tower(fb, p[0], p[1], g(p) - 3, g(p) + height + 2.6, 3.4);
  });
}

/** Height of a pointed arch at `t` (-1..1) across its opening: `spring` at the sides, `rise` more in the middle. */
const archAt = (t: number, spring: number, rise: number) => spring + rise * (1 - Math.abs(t) ** 1.9) ** 0.72;

/** A gate over the road, its front running across it: two round towers, a pointed arch between them and three domes on top. */
export function fortGate(s: Site, length: number, depth: number, ctx: LandmarkContext) {
  const mid = length / 2;
  const ground = [0, mid, length].map((u) => ctx.groundAt(...s.at(u, 0)));
  const y = Math.max(...ground);
  const lo = Math.min(...ground) - 1.5;
  const R = 2;
  const half = mid - R + 0.4; // the opening, tower to tower
  const top = y + 12;
  const N = 18;
  for (let k = 0; k < N; k++) {
    const [t0, t1] = [(k / N) * 2 - 1, ((k + 1) / N) * 2 - 1];
    const h = Math.min(archAt(t0, 5.4, 4.2), archAt(t1, 5.4, 4.2));
    const u = mid + ((t0 + t1) / 2) * half;
    const w = (2 * half) / N;
    s.box(u, 0, y + h, w, depth, top - y - h, STONE);
    // A pale edge round the arch, on both faces.
    for (const v of [-depth / 2 - 0.08, depth / 2 + 0.08]) s.box(u, v, y + h, w, 0.18, 0.8, TRIM);
  }
  for (const v of [-depth / 2, depth / 2]) {
    s.box(mid, v, y + 10.7, half * 2, 0.4, 0.35, TRIM);
    merlons(s.fb, s.p(mid - half, v * 0.86, top), s.p(mid + half, v * 0.86, top), 0.6);
    // A row of painted niches over the arch.
    for (let k = -3; k <= 3; k++) if (k) s.box(mid + k * 2.9, v * 1.05, y + 11.15 - 0.2, 1.5, 0.16, 0.7, k % 2 ? '#c4552d' : '#1f8f95');
  }
  for (const u of [0, length]) {
    const [x, z] = s.at(u, 0);
    tower(s.fb, x, z, lo, top + 1.2, R);
    chhatri(s, u, 0, top + 1.2, 1.7);
  }
  chhatri(s, mid, 0, top, 2.3);
  // Marigold garlands hang across the arch.
  for (const v of [-depth / 2 - 0.25, depth / 2 + 0.25])
    for (let k = 0; k < 12; k++) {
      const sag = (t: number) => y + 9.9 - 1.1 * Math.abs(Math.sin(t * Math.PI * 3));
      const [t0, t1] = [k / 12, (k + 1) / 12];
      s.beam(mid - half + t0 * half * 2, v, sag(t0), mid - half + t1 * half * 2, v, sag(t1), 0.28, k % 2 ? '#f08a24' : '#f2b41f');
    }
}

/** The palace along the back of the fort: blocks of different heights, rows of arched windows, hanging balconies, and domes along the roof. */
export function fortPalace(s: Site, length: number, depth: number, ground: Ground) {
  const n = Math.round(length / 15);
  const bay = length / n;
  const g = ground(0, length, 0, depth);
  const y = ground(0, length, 0, 4).hi;
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) * bay;
    const centre = 1 - Math.abs((k + 0.5) / n - 0.5) * 2;
    // Taller towards the middle, up and down on the way.
    const h = 13 + Math.round(centre * 13) + (k % 2 ? 4.5 : 0);
    const set = k % 2 ? 0 : 2.4;
    const colour = [STONE, STONE_LIGHT, '#dc9f7a'][k % 3];
    s.box(u, (set + depth) / 2, g.lo - 6, bay + 0.05, depth - set, y - g.lo + 6 + h, colour, STONE_DARK);
    for (const v of [set - 0.1, depth + 0.1]) {
      s.box(u, v, y + h - 1.6, bay, 0.5, 0.45, TRIM);
      s.box(u, v, y + 4.6, bay, 0.35, 0.3, TRIM);
      merlons(s.fb, s.p(u - bay / 2, v, y + h), s.p(u + bay / 2, v, y + h), 0.6);
      // Arched windows, floor by floor.
      for (let f = 0; f * 4.4 + 8.4 < h; f++)
        for (let w = -2; w <= 2; w++) {
          const o = w * 2.5;
          s.box(u + o, v, y + 5.7 + f * 4.4, 1.5, 0.3, 2.1, TRIM);
          s.box(u + o, v + (v < depth / 2 ? -0.1 : 0.1), y + 5.8 + f * 4.4, 1, 0.3, 1.8, SHADE);
        }
    }
    // The arcade at courtyard level.
    for (let w = -2; w <= 2; w++) {
      s.box(u + w * 2.7, set - 0.1, y, 2, 0.3, 3.2, SHADE);
      s.box(u + w * 2.7, set - 0.16, y + 3, 1.2, 0.3, 0.8, SHADE);
    }
    if (k % 2) {
      // A hanging balcony (jharokha) with its own little dome.
      const by = y + Math.min(h - 7, 12);
      s.box(u, set - 1.1, by, 4.4, 2.2, 0.4, TRIM);
      s.box(u, set - 0.9, by - 0.9, 2.8, 1.4, 0.9, STONE_DARK);
      for (const a of [-1.9, 0, 1.9]) s.box(u + a, set - 1.95, by + 0.4, 0.25, 0.25, 2.5, TRIM);
      s.box(u, set - 1.95, by + 0.4, 4.2, 0.18, 0.9, STONE_LIGHT);
      s.box(u, set - 1.1, by + 2.9, 4.9, 2.7, 0.3, TRIM);
      dome(s.fb, s.p(u, set - 1.1, by + 3.2), 1.25);
      for (const a of [-bay * 0.36, bay * 0.36]) chhatri(s, u + a, set + 2, y + h, 1.7);
    } else chhatri(s, u, set + 4, y + h, 2.6);
    // Bastions along the outer face, dropping down the hill.
    const [x, z] = s.at(u, depth);
    if (k % 2 === 0) tower(s.fb, x, z, g.lo - 7, y + h * 0.72, 5, 12);
  }
  // The great dome over the middle, on its own drum.
  const mid = length / 2;
  s.box(mid, depth * 0.55, y + 20, 17, 17, 15, STONE_LIGHT, STONE_DARK);
  for (const v of [depth * 0.55 - 8.6]) for (let w = -2; w <= 2; w++) s.box(mid + w * 3, v, y + 29.5, 1.6, 0.3, 3, SHADE);
  s.box(mid, depth * 0.55, y + 34.2, 18.2, 18.2, 0.7, TRIM);
  dome(s.fb, s.p(mid, depth * 0.55, y + 34.9), 7, DOME, 14);
  for (const a of [-1, 1]) for (const b of [-1, 1]) chhatri(s, mid + a * 7.4, depth * 0.55 + b * 7.4, y + 34.9, 1.5);
}

/** Room for a paved edge round the top of the pit; the terrain drops away behind it (m). */
const EDGE = 5.5;
const RUN = 2.2;
const RISE = 1.1;
const RINGS = 8;
/** Height of the water. */
const WATER = -7.4;

/** The stepwell: steps down on all four sides to a pool. Its footprint is the track's `pit`. */
export function stepwell(s: Site, length: number, depth: number, ctx: LandmarkContext) {
  const fb = s.fb;
  const natural = (u: number, v: number) => ctx.groundAt(...s.at(u, v));
  // The four sides: a corner to start from, the way along, and the way in.
  const sides: { o: P; a: P; i: P; len: number }[] = [
    { o: [0, 0], a: [1, 0], i: [0, 1], len: length },
    { o: [length, 0], a: [0, 1], i: [-1, 0], len: depth },
    { o: [length, depth], a: [-1, 0], i: [0, -1], len: length },
    { o: [0, depth], a: [0, -1], i: [1, 0], len: depth },
  ];
  for (const { o, a, i, len } of sides) {
    const at = (t: number, inset: number): P => [o[0] + a[0] * t + i[0] * inset, o[1] + a[1] * t + i[1] * inset];
    const p = (t: number, inset: number, y: number) => s.p(...at(t, inset), y);
    const n = Math.round(len / RUN);
    /** Top of ring k (0 is the outermost) beside `t`: level steps, but never standing above the ground at the edge. */
    const level = (t: number, k: number) => (k >= RINGS ? WATER - 0.6 : Math.min(WATER + 0.5 + (RINGS - k) * RISE, natural(...at(t, 0)) - 0.35 * (k + 1)));
    for (let q = 0; q < n; q++) {
      const [t0, t1] = [(q / n) * len, ((q + 1) / n) * len];
      const tm = (t0 + t1) / 2;
      const cut = (t: number, inset: number) => Math.max(inset, Math.min(len - inset, t));
      // The paved edge, following the ground, with a low kerb on the outside.
      const y = (t: number) => natural(...at(t, 0)) + 0.45;
      const [e0, e1] = [y(t0), y(t1)];
      fb.quad(p(t0, 0, e0), p(cut(t0, EDGE), EDGE, e0), p(cut(t1, EDGE), EDGE, e1), p(t1, 0, e1), q % 2 ? STONE_LIGHT : '#e7b993');
      fb.quad(p(t0, 0, e0 - 1.6), p(t0, 0, e0), p(t1, 0, e1), p(t1, 0, e1 - 1.6), STONE_DARK);
      // The wall under the edge, then ring by ring down to the water.
      let above: P = [e0, e1];
      for (let k = 0; k <= RINGS; k++) {
        const inset = EDGE + k * RUN;
        const top = level(tm, k);
        const [c0, c1] = [cut(t0, inset), cut(t1, inset)];
        if (c1 <= c0) break;
        // Two flights meet at the foot of every V, as at Chand Baori: their steps are the darker ones.
        const wave = Math.abs((q % 8) - 3.5) - 0.5;
        const flight = wave === (k + 1) % 4 || wave === k % 4;
        fb.quad(p(c0, inset, above[0]), p(c0, inset, top), p(c1, inset, top), p(c1, inset, above[1]), flight ? SHADE : k % 2 ? STONE : '#d59a74');
        if (k === 0 && above[0] - top > 3 && q % 3 === 1) fb.quad(p(c0 + 0.3, inset + 0.06, top + 2.4), p(c0 + 0.3, inset + 0.06, top), p(c1 - 0.3, inset + 0.06, top), p(c1 - 0.3, inset + 0.06, top + 2.4), SHADE);
        if (k < RINGS) {
          const next = inset + RUN;
          fb.quad(p(c0, inset, top), p(cut(t0, next), next, top), p(cut(t1, next), next, top), p(c1, inset, top), flight ? STONE_DARK : STONE_LIGHT);
        }
        above = [top, top];
      }
    }
  }
  const w = EDGE + RINGS * RUN;
  fb.quad(s.p(w, w, WATER), s.p(w, depth - w, WATER), s.p(length - w, depth - w, WATER), s.p(length - w, w, WATER), '#2f8f93');
  // Four pavilions on the corners of the edge.
  for (const u of [3, length - 3]) for (const v of [3, depth - 3]) chhatri(s, u, v, natural(u, v) + 0.45, 1.9);
}

/** Stone seats cut into the side of the stepwell: a wall with niches at the foot, then rows of people up to the rim. */
export function stepSeats(s: Site, length: number, tiers: number, ctx: LandmarkContext, crowd: CrowdSpot[], rng: () => number) {
  const n = Math.max(1, Math.round(length / 8));
  const bay = length / n;
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) * bay;
    const g = (v: number) => Math.max(ctx.groundAt(...s.at(u - bay / 2, v)), ctx.groundAt(...s.at(u + bay / 2, v)));
    const lo = ctx.groundAt(...s.at(u, 0)) - 2;
    const foot = g(0) + 3.2;
    for (let t = 0; t < tiers; t++) {
      const v = t * 2;
      const y = Math.max(foot + t * 1.05, g(v + 2) + 0.3);
      s.box(u, v + 1, lo, bay, 2, y - lo, (t + k) % 2 ? STONE : '#d9a27c', STONE_LIGHT);
      for (let q = u - bay / 2 + 0.4; q < u + bay / 2 - 0.3; q += 0.66)
        for (const row of [0.5, 1.4]) {
          if (rng() < 0.3) continue;
          const [x, z] = s.at(q, v + row);
          crowd.push({ x, y, z, yaw: s.yaw });
        }
    }
    s.box(u, -0.12, foot - 0.4, bay, 0.35, 0.45, TRIM);
    for (const o of [-bay / 4, bay / 4]) {
      s.box(u + o, -0.08, foot - 3, 1.7, 0.3, 1.8, SHADE);
      s.box(u + o, -0.08, foot - 1.2, 1, 0.3, 0.45, SHADE);
    }
  }
}

/** Crescent dunes about `size` m across: a long bright slope up to a sharp crest, and a steep side in shade. */
export function dunes(fb: FlatBuilder, points: P[], size: number, ctx: LandmarkContext) {
  points.forEach(([x, z], i) => {
    const w = size * (0.85 + hash2(i, 31) * 0.35);
    const tall = w * (0.11 + hash2(i, 32) * 0.04);
    const turn = 0.5 + (hash2(i, 33) - 0.5) * 0.8;
    const [c, si] = [Math.cos(turn), Math.sin(turn)];
    const N = 14;
    /** `a` across the wind (-1..1), `b` downwind in metres, `h` above the ground. */
    const at = (a: number, b: number, h: number): V3 => {
      // The horns trail downwind.
      const down = b + a * a * w * 0.3;
      const across = a * w * 0.5;
      const [px, pz] = [x + down * c - across * si, z + down * si + across * c];
      return [px, ctx.groundAt(px, pz) + h, pz];
    };
    for (let k = 0; k < N; k++) {
      const [a0, a1] = [(k / N) * 2 - 1, ((k + 1) / N) * 2 - 1];
      const rows = (a: number) => {
        const f = (1 - a * a) ** 0.8;
        const wander = Math.sin(a * 5 + i) * w * 0.02;
        return [at(a, -w * 0.42 * f, -0.4), at(a, -w * 0.18 * f + wander, tall * 0.55 * f), at(a, wander, tall * f), at(a, w * 0.15 * f + wander, -0.4)];
      };
      const [p, q] = [rows(a0), rows(a1)];
      ['#e8bd72', '#efc77e', '#cf9b52'].forEach((colour, r) => fb.quad(p[r], q[r], q[r + 1], p[r + 1], k % 2 && r < 2 ? '#e4b86c' : colour));
    }
  });
}

/** Turn a spot into a small animal's own frame: boxes placed `along` its back and `across` it. */
function animal(fb: FlatBuilder, x: number, z: number, yaw: number, scale: number, ctx: LandmarkContext) {
  const y = ctx.groundAt(x, z);
  return (along: number, across: number, h: number, w: number, tall: number, d: number, colour: string) =>
    fb.box(x + (Math.sin(yaw) * along + Math.cos(yaw) * across) * scale, y + h * scale, z + (Math.cos(yaw) * along - Math.sin(yaw) * across) * scale, yaw, w * scale, tall * scale, d * scale, colour);
}

/** Camels in bright saddle cloths. */
export function camels(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], k) => {
    const box = animal(fb, x, z, 0.6 + hash2(k, 17) * 1.2, 1, ctx);
    const coat = ['#c79a62', '#b98a54', '#d3aa74'][k % 3];
    const cloth = FESTIVAL[k % FESTIVAL.length];
    box(0, 0, 1.3, 0.75, 0.85, 1.9, coat);
    box(-0.05, 0, 2.1, 0.55, 0.55, 0.75, coat);
    box(-0.05, 0, 1.55, 0.86, 0.75, 1.05, cloth);
    box(-0.05, 0, 1.5, 0.9, 0.14, 1.12, '#f2b41f');
    for (const a of [-0.75, 0.75]) for (const c of [-0.24, 0.24]) box(a, c, -0.2, 0.17, 1.6, 0.17, coat);
    box(1.1, 0, 1.5, 0.3, 0.4, 0.6, coat);
    box(1.4, 0, 1.6, 0.28, 1.25, 0.3, coat);
    box(1.65, 0, 2.65, 0.32, 0.34, 0.75, coat);
    box(1.42, 0, 2.2, 0.36, 0.14, 0.38, FESTIVAL[(k + 2) % FESTIVAL.length]);
  });
}

/** Painted stone elephants on plinths. */
export function elephants(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  const stone = '#a9a096';
  points.forEach(([x, z], k) => {
    const box = animal(fb, x, z, 0, 1.25, ctx);
    box(0.2, 0, -0.6, 2.4, 1.2, 4.2, STONE_LIGHT);
    for (const a of [-0.9, 0.8]) for (const c of [-0.5, 0.5]) box(a, c, 0.6, 0.5, 1.2, 0.5, stone);
    box(0, 0, 1.6, 1.6, 1.35, 2.7, stone);
    box(1.6, 0, 1.9, 1.05, 1.15, 0.9, stone);
    box(2.1, 0, 0.8, 0.34, 1.6, 0.34, stone);
    for (const c of [-0.72, 0.72]) box(1.45, c, 1.95, 0.12, 0.95, 0.75, '#b8aea2');
    for (const c of [-0.34, 0.34]) box(2.2, c, 1.75, 0.12, 0.14, 0.8, '#f6f1e4');
    box(-0.1, 0, 2.0, 1.7, 1.02, 1.5, FESTIVAL[k % FESTIVAL.length]);
    box(-0.1, 0, 1.95, 1.74, 0.16, 1.56, GOLD);
    box(1.72, 0, 2.95, 0.7, 0.16, 0.8, GOLD);
  });
}

/** Festival canopies (shamianas): a row of striped cloth roofs on poles. */
export function shamianas(s: Site, length: number, depth: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 9));
  const bay = length / n;
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) * bay;
    const y = Math.max(...[0, depth].flatMap((v) => [-1, 1].map((e) => ctx.groundAt(...s.at(u + e * bay * 0.45, v)))));
    const [a, b] = [FESTIVAL[k % FESTIVAL.length], k % 2 ? '#f6f1e4' : '#f2b41f'];
    const hw = bay * 0.46;
    for (const e of [-1, 1]) for (const v of [0.2, depth - 0.2]) s.box(u + e * hw, v, y - 2.5, 0.14, 0.14, 5.6, '#8a6240');
    const peak = s.p(u, depth / 2, y + 5);
    const rim: P[] = [[u - hw, 0], [u + hw, 0], [u + hw, depth], [u - hw, depth]];
    rim.forEach((p, i) => {
      const q = rim[(i + 1) % 4];
      for (let j = 0; j < 4; j++) {
        const at = (t: number, h: number) => s.p(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, y + h);
        const c = j % 2 ? b : a;
        s.fb.tri(at(j / 4, 3.1), at((j + 1) / 4, 3.1), peak, c);
        // The scalloped edge.
        s.fb.tri(at(j / 4, 3.1), at((j + 0.5) / 4, 2.4), at((j + 1) / 4, 3.1), c);
      }
    });
  }
}

/** Tall poles with long pennants in festival colours, and strings of little flags between them. */
export function festivalFlags(s: Site, length: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 14));
  const pole = (k: number) => (length * k) / n;
  const ground = (u: number) => ctx.groundAt(...s.at(u, 0));
  for (let k = 0; k <= n; k++) {
    const u = pole(k);
    const y = ground(u);
    const c = FESTIVAL[k % FESTIVAL.length];
    s.box(u, 0, y - 0.6, 0.16, 0.16, 9.6, '#e8dcc6');
    s.fb.tri(s.p(u, 0, y + 9), s.p(u, 0, y + 7), s.p(u + 3.8, 0.6, y + 7.7), c);
    if (k === n) continue;
    const next = pole(k + 1);
    const yn = ground(next);
    const N = 14;
    const at = (t: number, drop = 0) => s.p(u + (next - u) * t, 0, y + (yn - y) * t + 6.6 - 5.2 * t * (1 - t) - drop);
    for (let j = 0; j < N; j++) s.fb.tri(at(j / N), at((j + 1) / N), at((j + 0.5) / N, 0.75), FESTIVAL[(j + k) % FESTIVAL.length]);
  }
}
