/**
 * A loaded track: its routes, the height field, surfaces, junctions and grid.
 * No three.js here, so the race simulation can use it as is.
 */
import { RoadProfile } from './roadProfile';
import { TrackPath } from './trackPath';
import type { BankDef, BridgeDef, PathId, RidgeDef, SurfaceType, TrackDef } from './trackTypes';
import * as D from '../sim/dmath';

const smoothstep = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Height a ridge (jump) adds at (x, z). Smooth, with a crest sharp enough to fly off at speed. */
export function ridgeHeight(r: RidgeDef, x: number, z: number): number {
  const dx = x - r.x;
  const dz = z - r.z;
  const u = dx * r.dirX + dz * r.dirZ;
  if (u < -r.up || u > r.down) return 0;
  const w = Math.abs(dx * -r.dirZ + dz * r.dirX);
  const across = 1 - smoothstep((w - r.halfWidth) / r.edge);
  if (across <= 0) return 0;
  const along = u <= 0 ? smoothstep(1 + u / r.up) : 1 - smoothstep(u / r.down);
  return r.h * along * across;
}

/** Height of a bridge's road at (x, z), or null off its ends. */
export function bridgeHeight(b: BridgeDef, x: number, z: number): number | null {
  const u = (x - b.x) * b.dirX + (z - b.z) * b.dirZ;
  const half = b.flat / 2;
  if (u < -half - b.up || u > half + b.down) return null;
  const k = u < -half ? smoothstep(1 + (u + half) / b.up) : u > half ? 1 - smoothstep((u - half) / b.down) : 1;
  return b.base + (b.top - b.base) * k;
}

/** Where the lap runs over a bridge, and the stretch of it that passes underneath (m along the lap). */
export interface Crossing {
  over: [number, number];
  under: [number, number];
}

/** How far either side of the bridge the road underneath counts as the lower level (m). */
const UNDER_REACH = 60;

function findCrossing(b: BridgeDef, main: TrackPath): Crossing {
  let over: [number, number] | null = null;
  let mid = -1;
  let best = Infinity;
  for (let i = 0; i < main.count; i++) {
    const dx = main.xs[i] - b.x;
    const dz = main.zs[i] - b.z;
    const along = main.txs[i] * b.dirX + main.tzs[i] * b.dirZ;
    const across = Math.abs(dx * -b.dirZ + dz * b.dirX);
    if (along > 0.95 && across < 2 && bridgeHeight(b, main.xs[i], main.zs[i]) !== null) over = over ? [over[0], main.ss[i]] : [main.ss[i], main.ss[i]];
    const d = D.hypot(dx, dz);
    if (Math.abs(along) < 0.7 && d < best) {
      best = d;
      mid = main.ss[i];
    }
  }
  if (!over || best > 3) throw new Error('the bridge is not where the lap crosses itself');
  return { over, under: [mid - UNDER_REACH, mid + UNDER_REACH] };
}

const TAU = 2 * Math.PI;

/** Height a banked corner adds at (x, z): zero on its centreline, up outside, down inside. */
export function bankHeight(b: BankDef, x: number, z: number): number {
  const dx = x - b.x;
  const dz = z - b.z;
  const d = D.hypot(dx, dz) - b.r;
  const ad = Math.abs(d);
  if (ad >= b.halfWidth + b.edge) return 0;
  const across = 1 - smoothstep((ad - b.halfWidth) / b.edge);
  const span = (((b.a1 - b.a0) % TAU) + TAU) % TAU;
  const u = (((D.atan2(dz, dx) - b.a0) % TAU) + TAU) % TAU;
  if (u > span) return 0;
  const along = smoothstep(u / b.fade) * smoothstep((span - u) / b.fade);
  return b.slope * d * across * along;
}

/** Road surface height above the ground field, per route (keeps overlapping roads from flickering). */
export const ROAD_LIFT: Record<PathId, number> = { main: 0.16, joker: 0.13, start: 0.13 };

export interface GridSlot {
  index: number;
  x: number;
  z: number;
  /** Unit heading (direction the car faces). */
  tx: number;
  tz: number;
}

export interface Junction {
  /** Distance along the main lap. */
  mainS: number;
}

export class Track {
  readonly def: TrackDef;
  readonly paths: Record<PathId, TrackPath>;
  /** Where the joker leaves and rejoins the main lap, and where the start spur joins it. */
  readonly jokerOut: Junction;
  readonly jokerIn: Junction;
  readonly startJoin: Junction;
  /** Levels the roads across, on tracks that give their heights. */
  private readonly roadProfile: RoadProfile | null;
  /** Where the lap crosses over itself, on tracks with a bridge. */
  readonly crossing: Crossing | null;

  constructor(def: TrackDef) {
    this.def = def;
    this.paths = {
      main: new TrackPath(def.paths.main),
      joker: new TrackPath(def.paths.joker),
      start: new TrackPath(def.paths.start),
    };
    this.crossing = def.elevation.bridge ? findCrossing(def.elevation.bridge, this.paths.main) : null;
    this.roadProfile = def.elevation.profiles ? new RoadProfile(this.paths, def.elevation.profiles, (path, s) => this.onBridge(path, s), def.elevation.tilts) : null;
    const main = this.paths.main;
    const joker = this.paths.joker;
    const start = this.paths.start;
    this.jokerOut = { mainS: main.project(joker.xs[0], joker.zs[0]).s };
    this.jokerIn = { mainS: main.project(joker.xs[joker.count - 1], joker.zs[joker.count - 1]).s };
    this.startJoin = { mainS: main.project(start.xs[start.count - 1], start.zs[start.count - 1]).s };
  }

  get lapLength(): number {
    return this.paths.main.length;
  }

  /** Length of the main lap between the joker's split and merge (what the joker replaces). */
  get jokerBypassedLength(): number {
    const L = this.lapLength;
    return (((this.jokerIn.mainS - this.jokerOut.mainS) % L) + L) % L;
  }

  /** Ground height (m) at a plan position. Smooth everywhere. */
  heightAt(x: number, z: number): number {
    const e = this.def.elevation;
    let h = e.plane.h0 + e.plane.dhdx * x + e.plane.dhdz * z;
    for (const b of e.bumps) {
      const d2 = (D.sqr(x - b.x) + D.sqr(z - b.z)) / (b.r * b.r);
      if (d2 < 9) h += b.h * D.exp(-d2);
    }
    if (this.roadProfile) h = this.roadProfile.heightAt(x, z, h);
    if (e.ridges) for (const r of e.ridges) h += ridgeHeight(r, x, z);
    if (e.banks) for (const b of e.banks) h += bankHeight(b, x, z);
    return h;
  }

  /** Is this place on a route up on the bridge or its ramps? */
  onBridge(path: PathId, s: number): boolean {
    const c = this.crossing;
    return c !== null && path === 'main' && s >= c.over[0] && s <= c.over[1];
  }

  /** Road height (m) at (x, z) for something at distance s along a route: the bridge if that is where it is, else the ground. */
  heightOn(path: PathId, s: number, x: number, z: number): number {
    const deck = this.onBridge(path, s) ? bridgeHeight(this.def.elevation.bridge!, x, z) : null;
    return deck ?? this.heightAt(x, z);
  }

  /** Which level of a crossing a place on a route is on: 1 on the bridge, -1 on the road underneath, 0 anywhere else. */
  levelOf(path: PathId, s: number): -1 | 0 | 1 {
    const c = this.crossing;
    if (c === null || path !== 'main') return 0;
    if (s >= c.over[0] && s <= c.over[1]) return 1;
    return s >= c.under[0] && s <= c.under[1] ? -1 : 0;
  }

  /** Unit normal [x, y, z] of the ground, or of the bridge for something up on it at `on`. */
  normalAt(x: number, z: number, on?: { path: PathId; s: number }): [number, number, number] {
    const e = 0.5;
    const h = (px: number, pz: number) => (on ? this.heightOn(on.path, on.s, px, pz) : this.heightAt(px, pz));
    const dhdx = (h(x + e, z) - h(x - e, z)) / (2 * e);
    const dhdz = (h(x, z + e) - h(x, z - e)) / (2 * e);
    const l = Math.sqrt(dhdx * dhdx + 1 + dhdz * dhdz);
    return [-dhdx / l, 1 / l, -dhdz / l];
  }

  surfaceAt(path: PathId, s: number): SurfaceType {
    const runs = this.def.surfaces[path];
    if (!runs) return path === 'joker' || path === 'start' ? 'asphalt' : 'asphalt';
    for (const r of runs) if (s >= r.from && s <= r.to) return r.type;
    // Small gaps between runs belong to the run before.
    let last: SurfaceType = 'asphalt';
    for (const r of runs) if (r.from <= s) last = r.type;
    return last;
  }

  /** Share of the usual grip at distance s along a route: 1, or as the track's `tiltGrip` says. */
  tiltGrip(path: PathId, s: number): number {
    for (const o of this.def.tiltGrip ?? []) if (o.path === path && s >= o.from && s <= o.to) return o.grip;
    return 1;
  }

  /** Grid boxes, pole first. Rows of `perRow` back from the start line, staggered. */
  gridSlots(): GridSlot[] {
    const g = this.def.grid;
    const path = this.paths[g.path];
    const slots: GridSlot[] = [];
    for (let i = 0; i < g.slots; i++) {
      const row = Math.floor(i / g.perRow);
      const col = i % g.perRow;
      const back = g.frontRowGap + row * g.rowSpacing + col * g.stagger;
      const s = path.length - back;
      const lateral = (g.poleSide === 'right' ? -1 : 1) * (col - (g.perRow - 1) / 2) * g.lateralSpacing;
      const p = path.sample(s);
      slots.push({ index: i, x: p.x - p.tz * lateral, z: p.z + p.tx * lateral, tx: p.tx, tz: p.tz });
    }
    return slots;
  }

  /** Plan-view bounds of every route, [minX, minZ, maxX, maxZ]. */
  bounds(): [number, number, number, number] {
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (const p of Object.values(this.paths)) {
      for (let i = 0; i < p.count; i++) {
        minX = Math.min(minX, p.xs[i]);
        maxX = Math.max(maxX, p.xs[i]);
        minZ = Math.min(minZ, p.zs[i]);
        maxZ = Math.max(maxZ, p.zs[i]);
      }
    }
    return [minX, minZ, maxX, maxZ];
  }

  /**
   * Distance from (x, z) to the nearest road edge (negative inside a road),
   * over every route. Brute force over samples; fine for building scenery.
   */
  roadDistance(x: number, z: number): number {
    let best = Infinity;
    for (const p of Object.values(this.paths)) {
      const hw = p.width / 2;
      for (let i = 0; i < p.count; i += 2) {
        const d = D.hypot(p.xs[i] - x, p.zs[i] - z) - hw;
        if (d < best) best = d;
      }
    }
    return best;
  }
}

/**
 * A simple speed profile along a path: cornering limit from curvature and
 * surface grip, then acceleration and braking passes. Used for the preview
 * ride-along and as a first estimate of lap time; the race sim refines it.
 */
export function speedProfile(
  track: Track,
  pathId: PathId,
  opts: { vMax?: number; accel?: number; brake?: number; gripAsphalt?: number; gripDirt?: number; gripIce?: number } = {},
): { v: Float64Array; time: number } {
  const { vMax = 38, accel = 6.5, brake = 10, gripAsphalt = 1.15, gripDirt = 0.9, gripIce = 0.54 } = opts;
  const path = track.paths[pathId];
  const n = path.count;
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const surface = track.surfaceAt(pathId, path.ss[i]);
    const mu = surface === 'ice' ? gripIce : surface === 'dirt' ? gripDirt : gripAsphalt;
    const k = Math.abs(path.ks[i]);
    v[i] = Math.min(vMax, k > 1e-4 ? Math.sqrt((mu * 9.81) / k) : vMax);
  }
  const ds = (i: number) => (i + 1 < n ? path.ss[i + 1] - path.ss[i] : path.length - path.ss[i]);
  const passes = path.closed ? 2 : 1;
  for (let p = 0; p < passes; p++) {
    for (let j = 1; j <= n; j++) {
      const i = j % n;
      const prev = (i - 1 + n) % n;
      if (!path.closed && j === n) break;
      v[i] = Math.min(v[i], Math.sqrt(D.sqr(v[prev]) + 2 * accel * ds(prev)));
    }
    for (let j = n - 2; j >= -1; j--) {
      const i = (j + n) % n;
      const next = (i + 1) % n;
      if (!path.closed && j < 0) break;
      v[i] = Math.min(v[i], Math.sqrt(D.sqr(v[next]) + 2 * brake * ds(i)));
    }
  }
  if (!path.closed) v[0] = Math.max(v[0], 1);
  let time = 0;
  for (let i = 0; i < (path.closed ? n : n - 1); i++) time += ds(i) / Math.max(1, (v[i] + v[(i + 1) % n]) / 2);
  return { v, time };
}
