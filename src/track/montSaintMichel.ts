/**
 * Mont Saint-Michel (track 26): the abbey on its rock with the gilded archangel
 * on the spire, the ramparts and their round towers outside the cobbled road,
 * the slate-roofed village under the abbey, the King's Gate over the road, the
 * woods on the north side, the chapel on its own rock, and the sheep of the
 * salt meadows. Render only.
 *
 * Nothing here knows where the mount is: houses and walls find "downhill" from
 * the ground itself, so the same pieces work on any rock.
 */
import type * as THREE from 'three';
import { hash2 } from '../sim/rng';
import type { FlatBuilder } from './flatBuilder';
import type { LandmarkContext, Site } from './landmarks';

type V3 = [number, number, number];
type P = [number, number];
type Colour = THREE.ColorRepresentation;

const GRANITE = ['#a79f90', '#b0a899', '#9d9587', '#b7af9f'];
const GRANITE_DARK = ['#8e8779', '#978f81', '#857e71'];
const SLATE = ['#4c5763', '#55616e', '#46505b', '#5b6672'];
const RENDER = ['#d9cfb8', '#cfc3a8', '#e2d9c5', '#c4b596'];
const TIMBER = '#4a3a2c';
const WINDOW = '#2b3038';
const COPPER = '#5f7d74';
const GOLD = '#dcb43c';
const AWNING = ['#a8322c', '#2f4f7a', '#c9a227', '#3d6b4a', '#e8e2d2'];
const LEAVES = ['#4f6d38', '#5a7a3e', '#466232', '#688443', '#3f5a30'];
const pick = <T>(list: T[], a: number, b: number): T => list[Math.floor(hash2(a, b) * list.length) % list.length];

/** A four-sided panel seen from both sides. */
function panel(fb: FlatBuilder, a: V3, b: V3, c: V3, d: V3, colour: Colour) {
  fb.quad(a, b, c, d, colour);
  fb.quad(d, c, b, a, colour);
}
function leaf(fb: FlatBuilder, a: V3, b: V3, c: V3, colour: Colour) {
  fb.tri(a, b, c, colour);
  fb.tri(c, b, a, colour);
}

/** A round tower or a tapering one: `n` sides, radius r0 at y0 and r1 at y1, with a flat top. */
function drum(fb: FlatBuilder, x: number, z: number, y0: number, y1: number, r0: number, r1: number, n: number, colour: Colour, top?: Colour) {
  const ring = (r: number, y: number) => Array.from({ length: n }, (_, i): V3 => [x + Math.cos((i / n) * Math.PI * 2) * r, y, z + Math.sin((i / n) * Math.PI * 2) * r]);
  const [lo, hi] = [ring(r0, y0), ring(r1, y1)];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    fb.quad(lo[j], lo[i], hi[i], hi[j], colour);
    fb.tri([x, y1, z], hi[j], hi[i], top ?? colour);
  }
}
function cone(fb: FlatBuilder, x: number, z: number, y: number, r: number, h: number, n: number, colour: Colour) {
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    fb.tri([x + Math.cos(b) * r, y, z + Math.sin(b) * r], [x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x, y + h, z], colour);
  }
}

/** A building's own axes: `a` metres along its ridge, `c` metres towards its front. */
function local(fb: FlatBuilder, x: number, z: number, yaw: number) {
  const [sn, cs] = [Math.sin(yaw), Math.cos(yaw)];
  const p = (a: number, c: number, y: number): V3 => [x + cs * a + sn * c, y, z - sn * a + cs * c];
  const box = (a: number, c: number, y: number, da: number, dc: number, h: number, colour: Colour, top?: Colour) => {
    const [px, , pz] = p(a, c, 0);
    fb.box(px, y, pz, yaw, da, h, dc, colour, top);
  };
  /** A pitched roof over a0..a1 and c0..c1, its ridge along `a` (or along `c` with `turned`). */
  const roof = (a0: number, a1: number, c0: number, c1: number, y: number, h: number, colour: Colour, wall: Colour, turned = false) => {
    if (turned) {
      const am = (a0 + a1) / 2;
      panel(fb, p(a0, c0, y), p(a0, c1, y), p(am, c1, y + h), p(am, c0, y + h), colour);
      panel(fb, p(a1, c1, y), p(a1, c0, y), p(am, c0, y + h), p(am, c1, y + h), colour);
      for (const c of [c0, c1]) leaf(fb, p(a0, c, y), p(a1, c, y), p(am, c, y + h), wall);
    } else {
      const cm = (c0 + c1) / 2;
      panel(fb, p(a0, c0, y), p(a1, c0, y), p(a1, cm, y + h), p(a0, cm, y + h), colour);
      panel(fb, p(a1, c1, y), p(a0, c1, y), p(a0, cm, y + h), p(a1, cm, y + h), colour);
      for (const a of [a0, a1]) leaf(fb, p(a, c0, y), p(a, c1, y), p(a, cm, y + h), wall);
    }
  };
  return { p, box, roof };
}

/** Which way the ground falls at a place: a unit vector, and how steeply. */
function downhill(ctx: LandmarkContext, x: number, z: number, reach = 12): { dx: number; dz: number; slope: number } {
  const gx = ctx.groundAt(x + reach, z) - ctx.groundAt(x - reach, z);
  const gz = ctx.groundAt(x, z + reach) - ctx.groundAt(x, z - reach);
  const l = Math.hypot(gx, gz) || 1;
  return { dx: -gx / l, dz: -gz / l, slope: l / (reach * 2) };
}

// --- The abbey ------------------------------------------------------------------------------

/**
 * The abbey: three storeys of granite walls and buttresses wrapped round the top of
 * the rock, the church on the platform they carry, and the spire with Saint Michael.
 * The front of the site is its south side (the one the causeway sees).
 */
function abbey(s: Site, length: number, depth: number, ctx: LandmarkContext) {
  const fb = s.fb;
  /** `a` metres east of the middle, `c` metres south of it. */
  const at = (a: number, c: number): P => s.at(length / 2 - a, depth / 2 - c);
  const [mx, mz] = at(0, 0);
  // The site's own direction says where east is; build in a frame turned to match.
  const [ex, ez] = [at(1, 0)[0] - mx, at(1, 0)[1] - mz];
  const b = local(fb, mx, mz, Math.atan2(-ez, ex));
  const T = ctx.groundAt(mx, mz) + 3;
  const stone = (k: number) => pick(GRANITE, k, 3);
  const dark = (k: number) => pick(GRANITE_DARK, k, 5);
  /** A block from a0..a1 and c0..c1. */
  const block = (a0: number, a1: number, c0: number, c1: number, y0: number, y1: number, colour: Colour, top?: Colour) => b.box((a0 + a1) / 2, (c0 + c1) / 2, y0, a1 - a0, c1 - c0, y1 - y0, colour, top);
  /** Buttresses along a face: slim piers that lean back in two steps. */
  const buttresses = (a0: number, a1: number, c: number, out: number, y0: number, y1: number, every: number) => {
    const n = Math.max(1, Math.round((a1 - a0) / every));
    for (let k = 0; k <= n; k++) {
      const a = a0 + ((a1 - a0) * k) / n;
      b.box(a, c + out * 1.1, y0, 1.8, 2.2, (y1 - y0) * 0.6, dark(k));
      b.box(a, c + out * 0.6, y0, 1.5, 1.2, y1 - y0, dark(k + 1));
    }
  };
  const windows = (a0: number, a1: number, c: number, out: number, y: number, h: number, every: number) => {
    for (let a = a0 + every / 2; a < a1; a += every) b.box(a, c + out * 0.06, y, 1.1, 0.3, h, WINDOW);
  };

  // The lowest storey: almonry and cellars, sunk into the rock where it stands higher.
  block(-37, 37, -27, 28, T - 38, T - 15, dark(1), stone(1));
  buttresses(-34, 34, 28, 1, T - 38, T - 17, 8.5);
  windows(-34, 34, 28, 1, T - 23, 3, 8.5);
  // The middle storey.
  block(-31, 33, -21, 21, T - 15, T - 4, stone(2), stone(3));
  buttresses(-28, 30, 21, 1, T - 15, T - 5, 7.2);
  windows(-28, 30, 21, 1, T - 11, 3.4, 7.2);
  // The Merveille on the north side: one tall wall of buttresses from the trees to the cloister.
  block(-10, 35, -32, -19, T - 38, T + 3, stone(4));
  buttresses(-8, 33, -32, -1, T - 38, T + 1, 5.8);
  windows(-8, 33, -32, -1, T - 9, 6, 5.8);
  windows(-8, 33, -32, -1, T - 22, 5, 5.8);
  b.roof(-10, 35, -32, -19, T + 3, 6.5, pick(SLATE, 1, 1), stone(4));
  // The lodgings on the south side, stepping down towards the village.
  block(-22, 16, 21, 30, T - 26, T - 6, stone(5));
  b.roof(-22, 16, 21, 30, T - 6, 5.5, pick(SLATE, 2, 1), stone(5));
  windows(-20, 14, 30, 1, T - 14, 2.6, 5.2);
  windows(-20, 14, 30, 1, T - 21, 2.6, 5.2);
  block(16, 27, 17, 29, T - 26, T + 1, dark(6));
  b.roof(16, 27, 17, 29, T + 1, 7, pick(SLATE, 3, 1), dark(6), true);
  // The fortified entrance at the east end: two round towers with pointed roofs.
  for (const c of [-5.5, 5.5]) {
    const [x, , z] = b.p(38.5, c + 9, 0);
    drum(fb, x, z, T - 38, T - 12, 3.8, 3.6, 8, stone(7));
    cone(fb, x, z, T - 12, 4.3, 8, 8, pick(SLATE, 4, c > 0 ? 1 : 2));
  }

  // The platform, and the west terrace in front of the church.
  block(-34, 34, -15, 15, T - 4, T, stone(8), '#b9b2a4');
  for (let a = -33; a <= -14; a += 2.4) for (const c of [-15, 15]) b.box(a, c, T, 1.2, 0.7, 1, dark(9));
  for (let c = -13.8; c <= 14; c += 2.4) b.box(-34, c, T, 0.7, 1.2, 1, dark(9));

  // The church: nave and aisles, transept, the tall choir with its ring of pinnacles.
  const roofs = pick(SLATE, 5, 1);
  block(-13, 9, -6, 6, T, T + 14, stone(10));
  b.roof(-13, 9, -6, 6, T + 14, 6.5, roofs, stone(10));
  block(-13, 9, -10, -6, T, T + 7.5, stone(11), roofs);
  block(-13, 9, 6, 10, T, T + 7.5, stone(11), roofs);
  for (const side of [-1, 1]) windows(-12, 8, side * 6, side, T + 9, 3.6, 4.4);
  for (const side of [-1, 1]) windows(-12, 8, side * 10, side, T + 2, 3.6, 4.4);
  b.box(-13.2, 0, T + 6, 0.4, 3.2, 5.5, WINDOW);
  b.box(-13.2, 0, T, 0.4, 2.6, 4, '#4a3526');
  block(8, 18, -16, 16, T, T + 14, stone(12));
  b.roof(8, 18, -16, 16, T + 14, 6.5, roofs, stone(12), true);
  for (const side of [-1, 1]) b.box(13, side * 16.2, T + 4, 3, 0.4, 7.5, WINDOW);
  block(18, 30, -6, 6, T, T + 17.5, stone(13));
  b.roof(18, 30, -6, 6, T + 17.5, 7, roofs, stone(13));
  {
    const [x, , z] = b.p(30, 0, 0);
    drum(fb, x, z, T, T + 17.5, 6, 6, 10, stone(13));
    cone(fb, x, z, T + 17.5, 6.3, 7, 10, roofs);
    drum(fb, x, z, T, T + 7, 11.5, 11.5, 12, stone(14), roofs);
    for (let k = 0; k < 9; k++) {
      const t = -Math.PI * 0.62 + (k / 8) * Math.PI * 1.24;
      const [px, , pz] = b.p(30 + Math.cos(t) * 11.2, Math.sin(t) * 11.2, 0);
      drum(fb, px, pz, T + 7, T + 15, 0.75, 0.6, 4, dark(k));
      cone(fb, px, pz, T + 15, 0.85, 4, 4, dark(k + 2));
      // A flying buttress back to the choir wall.
      const [qx, , qz] = b.p(30 + Math.cos(t) * 6.1, Math.sin(t) * 6.1, 0);
      fb.wall(px, pz, T + 11, qx, qz, T + 14.5, 0.7, 0.5, dark(k + 1), dark(k + 1), 0);
    }
  }
  for (const side of [-1, 1]) windows(19, 29, side * 6, side, T + 9, 6, 3.6);

  // The tower over the crossing, and the spire.
  const [tx, , tz] = b.p(13, 0, 0);
  block(8.5, 17.5, -4.5, 4.5, T + 14, T + 31, stone(15));
  for (const [a, c, da, dc] of [[13, 4.6, 2.2, 0.3], [13, -4.6, 2.2, 0.3], [17.6, 0, 0.3, 2.2], [8.4, 0, 0.3, 2.2]]) {
    for (const off of [-2.2, 2.2]) b.box(a + (dc > 1 ? 0 : off), c + (dc > 1 ? off : 0), T + 21, da, dc, 7, WINDOW);
  }
  block(8, 18, -5, 5, T + 31, T + 32.2, dark(16));
  for (const a of [8.6, 17.4]) for (const c of [-4.4, 4.4]) {
    const [px, , pz] = b.p(a, c, 0);
    drum(fb, px, pz, T + 32.2, T + 35, 0.7, 0.6, 4, dark(17));
    cone(fb, px, pz, T + 35, 0.8, 3.5, 4, COPPER);
  }
  drum(fb, tx, tz, T + 32.2, T + 36, 4.2, 3.6, 8, COPPER);
  cone(fb, tx, tz, T + 36, 3.6, 27, 8, COPPER);
  // Saint Michael, gilded, with his wings and his sword up.
  const top = T + 63;
  fb.box(tx, top - 0.4, tz, 0, 0.5, 2.6, 0.5, GOLD);
  fb.box(tx, top + 2.2, tz, 0, 0.42, 0.45, 0.42, GOLD);
  for (const side of [-1, 1]) {
    const w = (a: number, y: number) => b.p(13 + a * side, 0.1, top + y);
    leaf(fb, w(0.2, 1.9), w(1.7, 3.1), w(0.9, 0.5), GOLD);
  }
  const [h0, h1] = [b.p(13.4, 0, top + 1.8), b.p(13.9, 0, top + 4)];
  fb.wall(h0[0], h0[2], h0[1], h1[0], h1[2], h1[1], 0.14, 0.14, GOLD, GOLD, 0);
}

// --- The ramparts -----------------------------------------------------------------------------

/** One stretch of curtain wall between two places, with merlons, from `drop` m below its walk. */
function curtain(fb: FlatBuilder, a: V3, b: V3, foot: number, k: number) {
  const h = Math.max(a[1], b[1]) - foot + 1;
  const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
  fb.wall(a[0], a[2], a[1] - h, b[0], b[2], b[1] - h, h, 2.2, pick(GRANITE, k, 21), pick(GRANITE_DARK, k, 22), 0);
  const n = Math.max(1, Math.floor(len / 2.6));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const [x, y, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    fb.box(x, y - 0.05, z, Math.atan2(b[0] - a[0], b[2] - a[2]), 2.2, 1, 1.3, pick(GRANITE, k + i, 23));
  }
}

/** A round bastion that stands out from the wall; every other one has a slate cap. */
function bastion(fb: FlatBuilder, x: number, walk: number, z: number, foot: number, k: number) {
  const r = 5.6 + hash2(k, 31) * 1.6;
  drum(fb, x, z, foot - 1, walk + 2.2, r + 0.5, r, 10, pick(GRANITE, k, 24), pick(GRANITE_DARK, k, 25));
  drum(fb, x, z, walk + 1.2, walk + 2.6, r + 0.5, r + 0.5, 10, pick(GRANITE_DARK, k, 26), pick(GRANITE_DARK, k, 25));
  if (k % 2 === 0) {
    drum(fb, x, z, walk + 2.6, walk + 5, r - 1.2, r - 1.2, 10, pick(GRANITE, k, 27));
    cone(fb, x, z, walk + 5, r - 0.6, 5.5, 10, pick(SLATE, k, 28));
  } else {
    for (let i = 0; i < 10; i += 1) {
      const t = ((i + 0.5) / 10) * Math.PI * 2;
      fb.box(x + Math.cos(t) * (r + 0.1), walk + 2.6, z + Math.sin(t) * (r + 0.1), -t, 0.8, 1, 1.5, pick(GRANITE, k + i, 29));
    }
  }
}

/**
 * The ramparts. With one point, [from, to], they follow the lap between those places,
 * `out` metres from its middle on the downhill side. With more, the points are the wall's
 * own course. A bastion stands every `every` metres.
 */
function ramparts(fb: FlatBuilder, points: P[], out: number, every: number, ctx: LandmarkContext) {
  const course: { x: number; z: number; walk: number; foot: number }[] = [];
  const main = ctx.pathById('main');
  if (points.length === 1 && main) {
    const [from, to] = points[0];
    const n = Math.max(1, Math.round((to - from) / 9));
    for (let k = 0; k <= n; k++) {
      const s = from + ((to - from) * k) / n;
      const [l, r] = [main.pointAt(s, out + 30), main.pointAt(s, -out - 30)];
      const side = ctx.groundAt(l[0], l[1]) < ctx.groundAt(r[0], r[1]) ? 1 : -1;
      const [x, z] = main.pointAt(s, side * out);
      const [ex, ez] = main.pointAt(s, side * (out - 5));
      const [ox, oz] = main.pointAt(s, side * (out + 7));
      course.push({ x, z, walk: ctx.groundAt(ex, ez) + 1.2, foot: Math.min(ctx.groundAt(ox, oz), ctx.groundAt(x, z)) - 1.5 });
    }
  } else {
    points.forEach(([x, z], k) => {
      const [px, pz] = points[Math.max(0, k - 1)];
      const [nx, nz] = points[Math.min(points.length - 1, k + 1)];
      const l = Math.hypot(nx - px, nz - pz) || 1;
      // The mount lies on the left of the course.
      const [ix, iz] = [-(nz - pz) / l, (nx - px) / l];
      course.push({ x, z, walk: ctx.groundAt(x + ix * 8, z + iz * 8) + 1.2, foot: Math.min(ctx.groundAt(x - ix * 7, z - iz * 7), ctx.groundAt(x, z)) - 1.5 });
    });
  }
  let since = every / 2;
  for (let k = 0; k + 1 < course.length; k++) {
    const [a, b] = [course[k], course[k + 1]];
    if (ctx.drivableDist(a.x, a.z) < 3 || ctx.drivableDist(b.x, b.z) < 3) continue;
    curtain(fb, [a.x, a.walk, a.z], [b.x, b.walk, b.z], Math.min(a.foot, b.foot), k);
    since += Math.hypot(b.x - a.x, b.z - a.z);
    if (since >= every && ctx.drivableDist(b.x, b.z) > 5) {
      bastion(fb, b.x, b.walk, b.z, b.foot, k);
      since = 0;
    }
  }
}

// --- The village ------------------------------------------------------------------------------

/** A tall narrow house of the Grande Rue: granite or half-timbered, a steep slate roof, a shop below. */
function house(fb: FlatBuilder, x: number, z: number, k: number, ctx: LandmarkContext) {
  const { dx, dz } = downhill(ctx, x, z);
  // The front looks downhill; the ridge runs along the slope.
  const b = local(fb, x, z, Math.atan2(dx, dz));
  const w = 6.5 + hash2(k, 41) * 3.5;
  const d = 7 + hash2(k, 42) * 2.5;
  const h = 7.5 + hash2(k, 43) * 5.5;
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, c]) => {
    const [px, , pz] = b.p(a, c, 0);
    return ctx.groundAt(px, pz);
  });
  const y = Math.min(...corners) - 0.8;
  const floor = Math.max(...corners) - 0.3;
  const kind = Math.floor(hash2(k, 44) * 5);
  const wall = kind < 2 ? pick(GRANITE, k, 45) : pick(RENDER, k, 45);
  b.box(0, 0, y, w, d, floor - y + h, wall);
  const eaves = floor + h;
  const steep = 4 + hash2(k, 46) * 2.5;
  const slate = pick(SLATE, k, 47);
  const turned = hash2(k, 48) < 0.4;
  b.roof(-w / 2 - 0.3, w / 2 + 0.3, -d / 2 - 0.3, d / 2 + 0.3, eaves, steep, slate, wall, turned);
  b.box((hash2(k, 49) - 0.5) * w * 0.6, -d * 0.2, eaves + steep * 0.3, 0.9, 0.9, steep * 0.75 + 1.2, pick(GRANITE_DARK, k, 50));
  // The front: a shop with its awning, two rows of windows, timbers on some.
  const face = d / 2 + 0.06;
  const ground = Math.min(corners[2], corners[3]);
  b.box(0, face, ground + 0.2, w * 0.7, 0.2, 2.6, WINDOW);
  const awning = pick(AWNING, k, 51);
  panel(fb, b.p(-w * 0.4, face, ground + 3.4), b.p(w * 0.4, face, ground + 3.4), b.p(w * 0.4, face + 1.5, ground + 2.7), b.p(-w * 0.4, face + 1.5, ground + 2.7), awning);
  for (let row = 0; ground + 4.6 + row * 3 + 1.8 < eaves; row++) {
    for (const a of [-w * 0.25, w * 0.25]) b.box(a, face, ground + 4.6 + row * 3, 1.1, 0.16, 1.7, WINDOW);
    if (kind >= 3) b.box(0, face, ground + 4.1 + row * 3, w, 0.14, 0.28, TIMBER);
  }
  if (kind >= 3) for (const a of [-w / 2 + 0.15, 0, w / 2 - 0.15]) b.box(a, face, ground + 4, 0.28, 0.14, eaves - ground - 4, TIMBER);
}

/** The parish church of the village: a short nave and a square tower with a slate cap. */
function chapel(s: Site, length: number, depth: number, ctx: LandmarkContext) {
  const [x, z] = s.at(length / 2, depth / 2);
  const b = local(s.fb, x, z, s.yaw);
  const y = ctx.groundAt(x, z) - 1;
  const stone = pick(GRANITE, 3, 61);
  b.box(0, 0, y, depth, length, 5.5, stone);
  b.roof(-depth / 2, depth / 2, -length / 2, length / 2, y + 5.5, 3.6, pick(SLATE, 1, 62), stone, true);
  b.box(0, -length / 2 - 0.1, y + 1, 1.2, 0.2, 2.6, '#4a3526');
  b.box(0, length / 2 - 1, y + 5.5, 1.5, 1.5, 4.5, pick(GRANITE_DARK, 1, 63));
  const [tx, , tz] = b.p(0, length / 2 - 1, 0);
  cone(s.fb, tx, tz, y + 10, 1.2, 2.6, 4, pick(SLATE, 2, 64));
}

/** A round-crowned tree of the north side's wood, `tall` metres high. */
function tree(fb: FlatBuilder, x: number, z: number, tall: number, k: number, ctx: LandmarkContext) {
  const y = ctx.groundAt(x, z);
  const h = tall * (0.75 + hash2(k, 71) * 0.6);
  const r = h * (0.36 + hash2(k, 72) * 0.12);
  fb.box(x, y - 0.6, z, hash2(k, 73) * 3, 0.5, h * 0.5 + 0.6, 0.5, '#5b4a3a');
  const leaves = pick(LEAVES, k, 74);
  drum(fb, x, z, y + h * 0.34, y + h * 0.62, r * 0.55, r, 6, leaves);
  drum(fb, x, z, y + h * 0.62, y + h * 0.84, r, r * 0.75, 6, pick(LEAVES, k, 75));
  cone(fb, x, z, y + h * 0.84, r * 0.75, h * 0.2, 6, leaves);
}

// --- The King's Gate --------------------------------------------------------------------------

/**
 * The gate the lap drives through: a pointed arch as wide as the road between two square
 * gatehouses with slate roofs, and a round tower on each flank. `length` is the opening.
 */
function kingsGate(s: Site, length: number, depth: number, ctx: LandmarkContext) {
  const fb = s.fb;
  const y = ctx.groundAt(...s.at(length / 2, depth / 2));
  const stone = (k: number) => pick(GRANITE, k, 81);
  const spring = 7.2;
  const crown = 11;
  const top = 15.5;
  const arch = (u: number) => y + spring + (crown - spring) * (1 - Math.abs((u - length / 2) / (length / 2)) ** 1.6);
  // The wall over the road, cut to the arch.
  const n = 12;
  for (let k = 0; k < n; k++) {
    const [u0, u1] = [(length * k) / n, (length * (k + 1)) / n];
    for (const v of [0, depth]) panel(fb, s.p(u0, v, arch(u0)), s.p(u1, v, arch(u1)), s.p(u1, v, y + top), s.p(u0, v, y + top), stone(k));
    panel(fb, s.p(u0, 0, arch(u0)), s.p(u0, depth, arch(u0)), s.p(u1, depth, arch(u1)), s.p(u1, 0, arch(u1)), pick(GRANITE_DARK, k, 82));
  }
  panel(fb, s.p(0, 0, y + top), s.p(length, 0, y + top), s.p(length, depth, y + top), s.p(0, depth, y + top), pick(GRANITE_DARK, 1, 83));
  for (let u = 0.8; u < length; u += 2.6) for (const v of [0.4, depth - 0.4]) s.box(u, v, y + top, 1.3, 0.8, 1.1, stone(Math.round(u)));
  // The arms over the arch, on the side the cars come from and the side they leave by.
  for (const v of [-0.15, depth + 0.15]) {
    s.box(length / 2, v, y + crown + 1.2, 2.4, 0.2, 2.8, '#2f4f8a');
    s.box(length / 2, v * 1.02 - 0.02, y + crown + 1.9, 1.2, 0.24, 1.4, GOLD);
  }
  // The gatehouses and the round towers beside them.
  for (const side of [-1, 1]) {
    const u = side < 0 ? -3.6 : length + 3.6;
    s.box(u, depth / 2, y - 3, 7.2, depth + 3, top + 6, stone(side + 5));
    s.box(u, depth / 2, y + top + 1.6, 8, depth + 3.8, 1.4, pick(GRANITE_DARK, side + 5, 84));
    s.hipRoof(u - 4.1, u + 4.1, -2, depth + 2, y + top + 3, 7.5, 1.6, pick(SLATE, side + 5, 85));
    for (const v of [-1.6, depth + 1.6]) for (const h of [5, 10]) s.box(u, v, y + h, 1, 0.2, 2, WINDOW);
    const [x, z] = s.at(side < 0 ? -11.5 : length + 11.5, depth / 2);
    const foot = ctx.groundAt(x, z);
    drum(fb, x, z, foot - 4, y + 12, 5.4, 5, 10, stone(side + 8), pick(GRANITE_DARK, 2, 86));
    drum(fb, x, z, y + 11, y + 12.4, 5.5, 5.5, 10, pick(GRANITE_DARK, 3, 86));
    cone(fb, x, z, y + 12.4, 5.9, 8, 10, pick(SLATE, side + 7, 87));
  }
  // The tricolour over the gate.
  const [fx, fz] = s.at(length / 2, depth / 2);
  fb.box(fx, y + top, fz, 0, 0.2, 9, 0.2, '#e8eaeb');
  tricolour(fb, (a, h) => s.p(length / 2 + 0.1 + a * 4.5, depth / 2 + a * 0.5, y + top + 5.8 + h * 3));
}

// --- Flags and sheep ----------------------------------------------------------------------------

/** The French flag on a pole: `at(a, h)` runs 0 to 1 along the fly and up the hoist. */
function tricolour(fb: FlatBuilder, at: (a: number, h: number) => V3) {
  ['#0055a4', '#ffffff', '#ef4135'].forEach((colour, i) => {
    const [a0, a1] = [i / 3, (i + 1) / 3];
    leaf(fb, at(a0, 0), at(a1, 0), at(a1, 1), colour);
    leaf(fb, at(a0, 0), at(a1, 1), at(a0, 1), colour);
  });
}

function franceFlags(s: Site, length: number, ctx: LandmarkContext) {
  const n = Math.max(1, Math.round(length / 12));
  for (let k = 0; k <= n; k++) {
    const u = (length * k) / n;
    const y = ctx.groundAt(...s.at(u, 0));
    s.box(u, 0, y - 0.5, 0.18, 0.18, 11.5, '#e8eaeb');
    const sway = 0.3 + hash2(k, 91) * 0.5;
    tricolour(s.fb, (a, h) => s.p(u + 0.1 + a * 4.2, a * sway, y + 8 + h * 2.8));
  }
}

/** The salt meadow lambs: woolly, black-faced, grazing in small flocks. */
function sheep(fb: FlatBuilder, points: P[], count: number, ctx: LandmarkContext) {
  points.forEach(([cx, cz], n) => {
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(hash2(i, n * 9 + 1)) * (6 + count * 1.4);
      const t = hash2(i, n * 9 + 2) * Math.PI * 2;
      const [x, z] = [cx + Math.cos(t) * r, cz + Math.sin(t) * r];
      if (ctx.drivableDist(x, z) < 8) continue;
      const b = local(fb, x, z, hash2(i, n * 9 + 3) * Math.PI * 2);
      const y = ctx.groundAt(x, z);
      const wool = ['#ece6d6', '#e3dccb', '#f1ece0'][i % 3];
      const grazing = hash2(i, n * 9 + 4) < 0.6;
      b.box(0, 0, y + 0.42, 0.62, 1.1, 0.58, wool);
      b.box(0, grazing ? 0.72 : 0.66, y + (grazing ? 0.12 : 0.78), 0.26, 0.4, 0.3, '#26221f');
      for (const a of [-0.2, 0.2]) for (const c of [-0.36, 0.36]) b.box(a, c, y, 0.1, 0.1, 0.44, '#26221f');
    }
  });
}

/** Everything of Mont Saint-Michel's that a landmark tag can ask for. Returns false for other styles. */
export function montSaintMichelLandmarks(ctx: LandmarkContext) {
  return (l: { style: string; length: number; points?: P[] }, s: Site, depth: number): boolean => {
    const points = l.points ?? [];
    if (l.style === 'mont-abbey') abbey(s, l.length, depth, ctx);
    else if (l.style === 'mont-ramparts') ramparts(s.fb, points, l.length, depth, ctx);
    else if (l.style === 'mont-village') points.forEach(([x, z], k) => ctx.drivableDist(x, z) > 9 && house(s.fb, x, z, k, ctx));
    else if (l.style === 'mont-woods') points.forEach(([x, z], k) => ctx.drivableDist(x, z) > 6 && tree(s.fb, x, z, l.length, k, ctx));
    else if (l.style === 'kings-gate') kingsGate(s, l.length, depth, ctx);
    else if (l.style === 'mont-chapel') chapel(s, l.length, depth, ctx);
    else if (l.style === 'france-flags') franceFlags(s, l.length, ctx);
    else if (l.style === 'salt-sheep') sheep(s.fb, points, l.length, ctx);
    else return false;
    return true;
  };
}
