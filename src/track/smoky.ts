/**
 * Tail of the Dragon at Deals Gap (track 28): the big metal dragon the joker
 * goes round, the Tree of Shame hung with parts of crashed motorbikes, the
 * bikers' resort on top of the pass, the signs at the state line, the arch
 * over the way out of the paddock, and parked motorbikes. Render only.
 */
import * as THREE from 'three';
import { hash2 } from '../sim/rng';
import type { FlatBuilder } from './flatBuilder';
import { panel } from './istanbul';
import type { LandmarkContext, Site } from './landmarks';
import { ROAD_LIFT } from './track';

type V3 = [number, number, number];
type P = [number, number];
type Ground = (u0: number, u1: number, v0?: number, v1?: number) => { lo: number; hi: number };
type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void;

const FONT = '"Titillium Web", "Eurostile", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
const STEEL = ['#8d949b', '#a7aeb5', '#7a8188', '#b9c0c6', '#969da4'];
const DARK_STEEL = ['#4c5258', '#5d646b', '#565c63'];
const BIKES = ['#c4262b', '#f3bd12', '#1d6fb8', '#efefeb', '#2a9d5c', '#e76f1c', '#25272b', '#7d2fa8'];
const pick = <T>(list: T[], a: number, b: number): T => list[Math.floor(hash2(a, b) * list.length) % list.length];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function leaf(fb: FlatBuilder, a: V3, b: V3, c: V3, colour: THREE.ColorRepresentation) {
  fb.tri(a, b, c, colour);
  fb.tri(c, b, a, colour);
}
function sheet(fb: FlatBuilder, a: V3, b: V3, c: V3, d: V3, colour: THREE.ColorRepresentation) {
  fb.quad(a, b, c, d, colour);
  fb.quad(d, c, b, a, colour);
}
/** A straight bar between two points in space, `t` thick. */
function bar(fb: FlatBuilder, a: V3, b: V3, t: number, colour: THREE.ColorRepresentation) {
  fb.wall(a[0], a[2], a[1], b[0], b[2], b[1], t, t, colour, colour, 0);
}
/** A bent pipe with five flat sides through the points, each ring with its own radius and each band with its own colour. */
function tube(fb: FlatBuilder, pts: V3[], radius: (i: number) => number, colour: (i: number) => THREE.ColorRepresentation, sides = 5) {
  const rings = pts.map((p, i) => {
    const t = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    const ref: V3 = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const n = norm(cross(t, ref));
    const b = cross(t, n);
    const r = radius(i);
    return Array.from({ length: sides }, (_, k): V3 => {
      const a = (k / sides) * Math.PI * 2;
      return [p[0] + r * (Math.cos(a) * n[0] + Math.sin(a) * b[0]), p[1] + r * (Math.cos(a) * n[1] + Math.sin(a) * b[1]), p[2] + r * (Math.cos(a) * n[2] + Math.sin(a) * b[2])];
    });
  });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) sheet(fb, rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k], colour(i * 3 + k));
}

/** A board with writing that faces along `normal` (in plan), its middle at `c`. */
function sign(group: THREE.Group, name: string, c: V3, normal: P, w: number, h: number, px: [number, number], paint: Paint) {
  const l = Math.hypot(...normal) || 1;
  const right: V3 = [(normal[1] / l) * w, 0, (-normal[0] / l) * w];
  panel(group, name, [c[0] - right[0] / 2, c[1] - h / 2, c[2] - right[2] / 2], right, [0, h, 0], px, paint);
}
const lettering = (lines: [string, number][], ground: string, ink: string, edge = ink): Paint => (g, w, h) => {
  g.fillStyle = ground;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = edge;
  g.lineWidth = h * 0.05;
  g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1);
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const total = lines.reduce((s, [, size]) => s + size, 0);
  let y = h * (0.5 - (total * 1.15) / 2);
  for (const [text, size] of lines) {
    g.font = `800 ${h * size}px ${FONT}`;
    y += h * size * 0.575;
    g.fillText(text, w / 2, y, w * 0.9);
    y += h * size * 0.575;
  }
};

// --- The dragon ---------------------------------------------------------------------------

/**
 * The big metal dragon of Deals Gap, much larger than life: a body of steel
 * scales, a tail that curls up over its back in a spiral, wings half open and
 * its head turned along the road. It stands along the site's front, on a low
 * plinth of stone.
 */
function metalDragon(s: Site, length: number, depth: number, ground: Ground) {
  const fb = s.fb;
  const k = length / 19;
  const g = ground(0, length, 0, depth);
  const base = g.hi + 0.5;
  /** Dragon coordinates: `a` metres from the back of the coil towards the head, `c` to its right, `y` above the plinth. */
  const p = (a: number, c: number, y: number): V3 => s.p(a * k, depth / 2 + c * k, base + y * k);
  s.box(length * 0.52, depth / 2, g.lo - 0.6, length * 0.72, depth * 0.5, base - g.lo + 0.6, '#9b958a', '#b3ad9f');

  // The tail's spiral, from its tip in the middle out to where it meets the body.
  const TURNS = 1.55;
  const spine: V3[] = [];
  const girth: number[] = [];
  const N = 30;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const r = 1.1 + 3.4 * t;
    const angle = -Math.PI / 2 + (1 - t) * TURNS * Math.PI * 2;
    spine.push(p(4.6 + r * Math.cos(angle), 1.5 * (1 - t), 5.5 + r * Math.sin(angle)));
    girth.push((0.22 + 0.62 * t) * k);
  }
  // Body, chest, neck.
  const body: [number, number, number, number][] = [[6.6, 0, 1.25, 0.95], [8.4, 0, 1.55, 1.2], [10.2, 0, 1.95, 1.3], [11.8, 0, 2.6, 1.15], [13, 0.1, 3.7, 0.85], [13.7, 0.3, 5, 0.66], [14.3, 0.6, 6.1, 0.56], [15.2, 0.9, 6.7, 0.5]];
  for (const [a, c, y, r] of body) {
    spine.push(p(a, c, y));
    girth.push(r * k);
  }
  tube(fb, spine, (i) => girth[i], (i) => STEEL[(i * 7 + Math.floor(i / 3)) % STEEL.length], 6);
  // A row of plates down its back.
  for (let i = N - 6; i + 1 < spine.length; i++) {
    const [a, b] = [spine[i], spine[i + 1]];
    const mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + girth[i] + 0.55 * k, (a[2] + b[2]) / 2];
    leaf(fb, [a[0], a[1] + girth[i] * 0.8, a[2]], [b[0], b[1] + girth[i + 1] * 0.8, b[2]], mid, DARK_STEEL[i % 3]);
  }
  // Head: skull, snout, open jaw, horns.
  tube(fb, [p(15, 0.85, 6.75), p(16.1, 1.2, 6.9), p(17.6, 1.7, 6.55)], (i) => [0.62, 0.66, 0.3][i] * k, (i) => STEEL[(i + 1) % STEEL.length], 5);
  tube(fb, [p(15.4, 1, 6.2), p(16.4, 1.3, 5.75), p(17.2, 1.6, 5.6)], (i) => [0.4, 0.34, 0.16][i] * k, () => DARK_STEEL[1], 4);
  for (const e of [-1, 1]) {
    bar(fb, p(15.3, 0.9 + e * 0.4, 7.1), p(13.9, 0.5 + e * 0.95, 8.2), 0.16 * k, '#d9d4c7');
    leaf(fb, p(15.6, 1 + e * 0.6, 6.9), p(14.6, 0.7 + e * 1.5, 7), p(15, 0.8 + e * 0.6, 6.5), DARK_STEEL[0]);
    fb.box(...(p(16.5, 1.3 + e * 0.5, 7.15) as V3), 0, 0.2 * k, 0.2 * k, 0.2 * k, '#c4262b');
  }
  // Wings: an arm up from the shoulder, three fingers, and plates between them.
  for (const e of [-1, 1]) {
    const shoulder = p(11.2, e * 0.9, 3.2);
    const elbow = p(9.6, e * 3.4, 7.3);
    const tips = [p(5.4, e * 5.4, 9.4), p(6.6, e * 7.2, 6.2), p(8.8, e * 7.4, 3.9), p(10.6, e * 5.6, 2.9)];
    bar(fb, shoulder, elbow, 0.34 * k, STEEL[2]);
    tips.forEach((t) => bar(fb, elbow, t, 0.2 * k, STEEL[0]));
    for (let i = 0; i + 1 < tips.length; i++) leaf(fb, elbow, tips[i], tips[i + 1], DARK_STEEL[i % 3]);
    leaf(fb, shoulder, elbow, tips[3], DARK_STEEL[2]);
  }
  // Legs and claws.
  for (const e of [-1, 1]) {
    const legs: [V3, V3, V3][] = [
      [p(11.6, e * 0.9, 2.3), p(12.6, e * 1.7, 1.3), p(12.2, e * 1.9, 0)],
      [p(7.4, e * 1, 1.6), p(6.6, e * 2.2, 2.1), p(7.6, e * 2.4, 0)],
    ];
    for (const [hip, knee, foot] of legs) {
      bar(fb, hip, knee, 0.5 * k, STEEL[4]);
      bar(fb, knee, foot, 0.38 * k, STEEL[2]);
      for (const toe of [-0.5, 0, 0.5]) bar(fb, [foot[0], foot[1] + 0.12, foot[2]], s.p((foot === legs[0][2] ? 13.4 : 8.8) * k, depth / 2 + (e * (foot === legs[0][2] ? 1.9 : 2.4) + toe) * k, base + 0.1), 0.16 * k, '#d9d4c7');
    }
  }
}

// --- The Tree of Shame --------------------------------------------------------------------

/** An old oak with what is left of crashed motorbikes hanging in it and nailed to its trunk. */
function treeOfShame(s: Site, ctx: LandmarkContext) {
  const fb = s.fb;
  const [x, z] = s.at(0, 0);
  const y = ctx.groundAt(x, z);
  const K = 1.7;
  const q = (dx: number, dy: number, dz: number): V3 => [x + dx * K, y + dy * K, z + dz * K];
  const BARK = ['#5a4632', '#4e3c2b', '#65503a'];
  tube(fb, [q(0, -0.5, 0), q(0.1, 2.5, 0), q(-0.1, 5.2, 0.1), q(0.2, 7.5, 0)], (i) => [0.75, 0.6, 0.5, 0.32][i] * K, (i) => BARK[i % 3], 6);
  const boughs: V3[] = [];
  for (let b = 0; b < 7; b++) {
    const a = (b / 7) * Math.PI * 2 + 0.4;
    const from = q(0, 3.6 + (b % 3) * 1.1, 0);
    const reach = 4.2 + hash2(b, 3) * 2;
    const to = q(Math.cos(a) * reach, 5.4 + hash2(b, 5) * 3, Math.sin(a) * reach);
    bar(fb, from, to, 0.42, BARK[b % 3]);
    boughs.push(to);
    // Leaves at the ends only, so that what hangs below can be seen.
    for (let c = 0; c < 3; c++) fb.box(to[0] + (hash2(b, 40 + c) - 0.5) * 3.4, to[1] + 0.4 + c * 0.9, to[2] + (hash2(b, 50 + c) - 0.5) * 3.4, a + c, 3.2 - c * 0.6, 1.5, 2.8 - c * 0.5, pick(['#4d6b34', '#58763a', '#446030', '#647f40'], b * 3 + c, 9));
    // What hangs from each bough.
    for (let h = 0; h < 4; h++) {
      const t = 0.35 + h * 0.17;
      const top: V3 = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
      const drop = 1 + hash2(b * 5 + h, 11) * 2.4;
      const low: V3 = [top[0], top[1] - drop, top[2]];
      bar(fb, top, low, 0.05, '#25272b');
      const kind = hash2(b * 5 + h, 13);
      const paint = pick(BIKES, b * 5 + h, 15);
      const yaw = hash2(b * 5 + h, 17) * Math.PI;
      // A fairing, a wheel, a tank or a mudguard.
      if (kind < 0.4) leaf(fb, low, [low[0] + Math.cos(yaw) * 1.5, low[1] - 0.8, low[2] + Math.sin(yaw) * 1.5], [low[0] - Math.cos(yaw) * 0.5, low[1] - 1.8, low[2] - Math.sin(yaw) * 0.5], paint);
      else if (kind < 0.65) fb.box(low[0], low[1] - 1, low[2], yaw, 0.2, 1, 1, '#1d1f22', '#b9c0c6');
      else if (kind < 0.85) fb.box(low[0], low[1] - 0.6, low[2], yaw, 0.6, 0.6, 1.1, paint);
      else sheet(fb, low, [low[0] + Math.cos(yaw) * 0.9, low[1], low[2] + Math.sin(yaw) * 0.9], [low[0] + Math.cos(yaw) * 0.9, low[1] - 1.3, low[2] + Math.sin(yaw) * 0.9], [low[0], low[1] - 1.3, low[2]], paint);
    }
  }
  fb.box(x + 0.3, y + 7.2 * K, z, 0.5, 4.4, 2.6, 4.4, '#58763a');
  // Number plates and panels nailed round the trunk.
  for (let n = 0; n < 12; n++) {
    const a = (n / 12) * Math.PI * 2;
    fb.box(x + Math.cos(a) * 1.12, y + 1 + hash2(n, 21) * 4, z + Math.sin(a) * 1.12, -a, 0.08, 0.5 + hash2(n, 23) * 0.4, 0.9, pick(BIKES, n, 25));
  }
}

// --- The resort ---------------------------------------------------------------------------

function motorbike(fb: FlatBuilder, x: number, y: number, z: number, yaw: number, paint: string) {
  const along = (d: number): P => [x + Math.sin(yaw) * d, z + Math.cos(yaw) * d];
  for (const d of [-0.72, 0.72]) fb.box(along(d)[0], y, along(d)[1], yaw, 0.16, 0.64, 0.64, '#1d1f22');
  fb.box(x, y + 0.34, z, yaw, 0.34, 0.42, 1.25, paint);
  fb.box(along(-0.3)[0], y + 0.76, along(-0.3)[1], yaw, 0.3, 0.12, 0.6, '#25272b');
  fb.box(along(0.5)[0], y + 0.95, along(0.5)[1], yaw, 0.72, 0.06, 0.06, '#b9c0c6');
}

function motorbikes(fb: FlatBuilder, points: P[], ctx: LandmarkContext) {
  points.forEach(([x, z], i) => {
    // A row of three or four, leaning the same way.
    const yaw = hash2(i, 31) * Math.PI * 2;
    const n = 3 + Math.floor(hash2(i, 33) * 2);
    for (let b = 0; b < n; b++) {
      const [bx, bz] = [x + Math.cos(yaw) * b * 1.15, z - Math.sin(yaw) * b * 1.15];
      // Never on a road or its verge.
      if (ctx.drivableDist(bx, bz) < 3) continue;
      motorbike(fb, bx, ctx.groundAt(bx, bz), bz, yaw + (hash2(i * 7 + b, 35) - 0.5) * 0.2, pick(BIKES, i * 7 + b, 37));
    }
  });
}

/**
 * The bikers' resort: a long motel with a porch, the store with its sign, a
 * fuel canopy and rows of parked motorbikes. Its front runs along the road and
 * the buildings stand at the back of the lot, facing it.
 */
function bikerResort(group: THREE.Group, s: Site, length: number, depth: number, ground: Ground, ctx: LandmarkContext) {
  const fb = s.fb;
  const at = (u: number, v: number) => ctx.groundAt(...s.at(u, v));
  // The motel.
  const [m0, m1] = [3, length * 0.6];
  const my = ground(m0, m1, depth - 13, depth - 3);
  s.box((m0 + m1) / 2, depth - 8, my.lo - 0.5, m1 - m0, 9, my.hi - my.lo + 0.8, '#8d8a84');
  s.box((m0 + m1) / 2, depth - 7, my.hi + 0.3, m1 - m0, 7, 3.1, '#d9cdb4');
  s.hipRoof(m0 - 0.8, m1 + 0.8, depth - 14, depth - 2.6, my.hi + 3.4, 2.3, m1 - m0 - 9, '#7a2f25');
  for (let u = m0 + 2; u < m1 - 1; u += 4.2) {
    s.box(u, depth - 10.55, my.hi + 0.3, 1, 0.12, 2.1, pick(['#3f5a4a', '#7a2f25', '#2c4a6a'], Math.round(u), 41));
    s.box(u + 1.7, depth - 10.55, my.hi + 1.2, 1.3, 0.12, 1.1, '#4a6070');
    s.box(u - 1.2, depth - 13.4, my.hi + 0.3, 0.16, 0.16, 3.1, '#efefeb');
  }
  // The store.
  const [t0, t1] = [length * 0.68, length - 3];
  const ty = ground(t0, t1, depth - 20, depth - 3);
  s.box((t0 + t1) / 2, depth - 11, ty.lo - 0.5, t1 - t0, 16, ty.hi - ty.lo + 0.8, '#8d8a84');
  s.box((t0 + t1) / 2, depth - 10.5, ty.hi + 0.3, t1 - t0 - 1, 13, 4.4, '#6b4a32');
  s.hipRoof(t0 - 0.6, t1 + 0.6, depth - 20.5, depth - 3.4, ty.hi + 4.7, 3, t1 - t0 - 14, '#2f4d3a');
  for (let u = t0 + 2; u < t1 - 1; u += 4.4) {
    s.box(u, depth - 17.1, ty.hi + 1.3, 2.6, 0.12, 2, '#4a6070');
    s.box(u - 2, depth - 20, ty.hi + 0.3, 0.2, 0.2, 4.4, '#efe6d2');
  }
  const front = s.at((t0 + t1) / 2, depth - 20.7);
  const back = s.at((t0 + t1) / 2, depth - 10);
  const out: P = [front[0] - back[0], front[1] - back[1]];
  sign(group, 'ResortSign', [front[0], ty.hi + 6.4, front[1]], out, t1 - t0 - 6, 2.6, [1024, 192], lettering([['DEALS GAP', 0.5], ['MOTORCYCLE RESORT', 0.24]], '#1d1f22', '#f3bd12'));
  s.box((t0 + t1) / 2, depth - 20.55, ty.hi + 5, t1 - t0 - 5.6, 0.2, 2.9, '#1d1f22');
  // Fuel: a flat roof on four posts over two pumps.
  const [f0, fv] = [length * 0.42, depth * 0.32];
  const fy = at(f0, fv);
  for (const du of [-4, 4]) for (const dv of [-2.6, 2.6]) s.box(f0 + du, fv + dv, fy - 0.4, 0.3, 0.3, 4.9, '#efefeb');
  s.box(f0, fv, fy + 4.4, 10.4, 7, 0.7, '#efefeb', '#d8d5cd');
  s.box(f0, fv - 3.55, fy + 4.5, 10.5, 0.1, 0.5, '#c4262b');
  s.box(f0, fv + 3.55, fy + 4.5, 10.5, 0.1, 0.5, '#c4262b');
  for (const du of [-2, 2]) s.box(f0 + du, fv, fy, 0.7, 0.5, 1.6, '#c4262b', '#efefeb');
  // Motorbikes nose in along both porches, and a few by the pumps.
  let n = 0;
  for (let u = m0 + 1.5; u < m1 - 1; u += 1.5, n++) {
    if (hash2(n, 43) < 0.22) continue;
    const [x, z] = s.at(u, depth - 16.6);
    const a = s.at(u, depth - 10);
    motorbike(fb, x, ctx.groundAt(x, z), z, Math.atan2(a[0] - x, a[1] - z) + (hash2(n, 45) - 0.5) * 0.3, pick(BIKES, n, 47));
  }
  for (let u = t0 + 1; u < t1 - 1; u += 1.6, n++) {
    if (hash2(n, 43) < 0.3) continue;
    const [x, z] = s.at(u, depth - 23.4);
    const a = s.at(u, depth - 10);
    motorbike(fb, x, ctx.groundAt(x, z), z, Math.atan2(a[0] - x, a[1] - z) + (hash2(n, 45) - 0.5) * 0.3, pick(BIKES, n, 47));
  }
  // Picnic tables on the grass beside the lot.
  for (let i = 0; i < 5; i++) {
    const [u, v] = [6 + i * 6.5, depth * 0.42 + (i % 2) * 3];
    const y = at(u, v);
    s.box(u, v, y + 0.7, 2.2, 0.9, 0.1, '#8a6a45');
    for (const dv of [-0.85, 0.85]) s.box(u, v + dv, y + 0.4, 2.2, 0.32, 0.08, '#7a5c3b');
    for (const du of [-0.8, 0.8]) s.box(u + du, v, y, 0.1, 1.9, 0.7, '#6b5034');
  }
}

// --- Signs --------------------------------------------------------------------------------

/**
 * The state line: a sign on either side of the road, both read by the cars as
 * they come. The site's front runs across the road, from one verge to the
 * other; the cars come from its right.
 */
function stateLine(group: THREE.Group, s: Site, length: number, ctx: LandmarkContext) {
  const band: P[] = [];
  for (let u = 0; u <= length; u += 1.5) band.push(s.at(Math.min(u, length), 0));
  roadLines(s.fb, band, ctx, '#f2f2ee', 0.8);
  const [a, b] = [s.at(0, 0), s.at(0, 6)];
  const towards: P = [b[0] - a[0], b[1] - a[1]];
  const boards: [number, Paint, number, number][] = [
    [-3.2, lettering([['WELCOME TO', 0.2], ['NORTH CAROLINA', 0.34], ['STATE LINE', 0.2]], '#1f5a34', '#f6f6f2'), 7, 3.2],
    [length + 3.2, lettering([['US 129', 0.4], ['DEALS GAP  ELEV 1962 FT', 0.2]], '#f6f6f2', '#1d1f22'), 6, 2.6],
  ];
  for (const [u, paint, w, h] of boards) {
    const [x, z] = s.at(u, 0);
    const y = ctx.groundAt(x, z);
    for (const du of [-w * 0.36, w * 0.36]) s.box(u + du, 0, y - 0.4, 0.2, 0.2, 2.6 + h, '#6b5034');
    s.box(u, -0.14, y + 2.1, w + 0.2, 0.1, h + 0.2, '#3a3f45');
    const [fx, fz] = s.at(u, 0.14);
    sign(group, 'StateLineSign', [fx, y + 2.2 + h / 2, fz], towards, w, h, [768, Math.round((768 * h) / w)], paint);
  }
}

/** A public road's yellow centre line, painted on the road along `points`. */
function roadLines(fb: FlatBuilder, points: P[], ctx: LandmarkContext, colour = '#e6b422', width = 0.32) {
  const edge = (i: number, o: number): V3 => {
    const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [x, z] = [points[i][0] - ((b[1] - a[1]) / l) * o, points[i][1] + ((b[0] - a[0]) / l) * o];
    return [x, ctx.groundAt(x, z) + ROAD_LIFT.main + 0.04, z];
  };
  for (let i = 0; i + 1 < points.length; i++) sheet(fb, edge(i, -width / 2), edge(i, width / 2), edge(i + 1, width / 2), edge(i + 1, -width / 2), colour);
}

/** A banner on two timber posts across a road: the name of the place, read from both sides. */
function dragonArch(group: THREE.Group, s: Site, length: number, ctx: LandmarkContext) {
  const ys = [0, length].map((u) => ctx.groundAt(...s.at(u, 0)));
  const top = Math.max(...ys) + 6.2;
  [0, length].forEach((u, i) => {
    s.box(u, 0, ys[i] - 0.5, 0.7, 0.7, top - ys[i] + 3.6, '#6b5034', '#8a6a45');
  });
  s.box(length / 2, 0, top, length + 1.6, 0.5, 0.4, '#6b5034');
  s.box(length / 2, 0, top + 2.7, length + 1.6, 0.5, 0.4, '#6b5034');
  const paint = lettering([['TAIL OF THE DRAGON', 0.46], ['318 CURVES IN 11 MILES', 0.22]], '#1d1f22', '#f3bd12', '#c4262b');
  const mid = s.at(length / 2, 0);
  for (const e of [-1, 1]) {
    const [fx, fz] = s.at(length / 2, e * 0.3);
    sign(group, 'DragonArch', [fx, top + 1.55, fz], [fx - mid[0], fz - mid[1]], length - 1, 2.3, [1280, Math.round((1280 * 2.3) / (length - 1))], paint);
  }
}

/** Build one landmark if it is one of this track's; false if it isn't. */
export function smokyLandmarks(group: THREE.Group, ctx: LandmarkContext) {
  return (l: { style: string; length: number; points?: P[] }, s: Site, depth: number, ground: Ground): boolean => {
    if (l.style === 'metal-dragon') metalDragon(s, l.length, depth, ground);
    else if (l.style === 'tree-of-shame') treeOfShame(s, ctx);
    else if (l.style === 'biker-resort') bikerResort(group, s, l.length, depth, ground, ctx);
    else if (l.style === 'motorbikes') motorbikes(s.fb, l.points ?? [], ctx);
    else if (l.style === 'state-line') stateLine(group, s, l.length, ctx);
    else if (l.style === 'road-lines') roadLines(s.fb, l.points ?? [], ctx);
    else if (l.style === 'dragon-arch') dragonArch(group, s, l.length, ctx);
    else return false;
    return true;
  };
}
