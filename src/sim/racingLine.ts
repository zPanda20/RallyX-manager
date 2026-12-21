/**
 * The ideal racing line for a route, its curvature, a braking-aware speed
 * cap along it, and the list of corners. Computed once per track.
 *
 * Everything is indexed by the route's centreline samples (about 1 m apart),
 * so a car at centreline distance s looks up index path.indexAt(s).
 */
import type { Track } from '../track/track';
import type { TrackPath } from '../track/trackPath';
import type { PathId, SurfaceType } from '../track/trackTypes';
import * as D from './dmath';

export const GRIP: Record<SurfaceType, number> = { asphalt: 1.2, dirt: 0.95 };
export const BRAKE: Record<SurfaceType, number> = { asphalt: 10.5, dirt: 8.5 };
export const V_MAX = 44;
/** Keep the line this far from the road edge (m). */
const EDGE_MARGIN = 1.4;

export interface Corner {
  /** Centreline distances. */
  entry: number;
  apex: number;
  exit: number;
  /** +1 right-hander, -1 left-hander. */
  dir: number;
  /** Tightest radius on the line (m). */
  radius: number;
}

export interface RacingLine {
  pathId: PathId;
  path: TrackPath;
  /** Ideal lateral offset (m, right of the centreline) per sample. */
  d: Float64Array;
  /** Curvature of the line itself per sample (1/m, + = right). */
  k: Float64Array;
  /** Surface per sample. */
  dirt: Uint8Array;
  /** Speed cap per sample (m/s): cornering limit, with braking zones before corners. */
  vCap: Float64Array;
  corners: Corner[];
}

export function buildRacingLine(track: Track, pathId: PathId): RacingLine {
  const path = track.paths[pathId];
  const n = path.count;
  const hw = path.width / 2 - EDGE_MARGIN;
  const closed = path.closed;
  const wrap = (i: number) => (closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)));
  const nx = (i: number) => -path.tzs[i];
  const nz = (i: number) => path.txs[i];

  // Relax the line towards the chord of its neighbours (multi-scale), clamped
  // to the road. That straightens corners into outside-inside-outside lines.
  const d = new Float64Array(n);
  for (const w of [40, 24, 14, 8, 5]) {
    for (let it = 0; it < 60; it++) {
      for (let i = 0; i < n; i++) {
        if (!closed && (i < w || i >= n - w)) continue;
        const a = wrap(i - w);
        const b = wrap(i + w);
        const ax = path.xs[a] + nx(a) * d[a];
        const az = path.zs[a] + nz(a) * d[a];
        const bx = path.xs[b] + nx(b) * d[b];
        const bz = path.zs[b] + nz(b) * d[b];
        const mx = (ax + bx) / 2 - path.xs[i];
        const mz = (az + bz) / 2 - path.zs[i];
        const target = mx * nx(i) + mz * nz(i);
        d[i] = Math.max(-hw, Math.min(hw, d[i] + 0.6 * (target - d[i])));
      }
    }
  }
  // Open routes start and end on the centre so they hand over cleanly.
  if (!closed) {
    const ramp = 25;
    for (let i = 0; i < n; i++) {
      const f = Math.min(1, i / ramp, (n - 1 - i) / ramp);
      d[i] *= f * f * (3 - 2 * f);
    }
  }

  // Line points, their spacing and curvature.
  const px = new Float64Array(n);
  const pz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    px[i] = path.xs[i] + nx(i) * d[i];
    pz[i] = path.zs[i] + nz(i) * d[i];
  }
  const k = new Float64Array(n);
  const W = 4;
  for (let i = 0; i < n; i++) {
    const a = wrap(i - W);
    const b = wrap(i + W);
    const a2 = wrap(a + 1);
    const b2 = wrap(b - 1);
    const h0 = D.atan2(pz[a2] - pz[a], px[a2] - px[a]);
    const h1 = D.atan2(pz[b] - pz[b2], px[b] - px[b2]);
    let dh = h1 - h0;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    let len = 0;
    for (let j = a; j !== b; j = wrap(j + 1)) {
      const j2 = wrap(j + 1);
      len += D.hypot(px[j2] - px[j], pz[j2] - pz[j]);
      if (!closed && j2 === n - 1) break;
    }
    k[i] = len > 0.5 ? dh / len : 0;
  }

  const dirt = new Uint8Array(n);
  for (let i = 0; i < n; i++) dirt[i] = track.surfaceAt(pathId, path.ss[i]) === 'dirt' ? 1 : 0;

  // Speed cap: cornering limit, then a backward braking pass.
  const vCap = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const mu = dirt[i] ? GRIP.dirt : GRIP.asphalt;
    const kk = Math.abs(k[i]);
    vCap[i] = Math.min(V_MAX, kk > 1e-4 ? Math.sqrt((mu * 9.81) / kk) : V_MAX);
  }
  const passes = closed ? 2 : 1;
  for (let p = 0; p < passes; p++) {
    for (let j = n - 2 + (closed ? 1 : 0); j >= 0; j--) {
      const i = wrap(j);
      const next = wrap(i + 1);
      if (!closed && i === n - 1) continue;
      const ds = D.hypot(px[next] - px[i], pz[next] - pz[i]);
      const brake = dirt[i] ? BRAKE.dirt : BRAKE.asphalt;
      vCap[i] = Math.min(vCap[i], Math.sqrt(D.sqr(vCap[next]) + 2 * brake * ds));
    }
  }

  // Corners: runs where the line is meaningfully curved.
  const corners: Corner[] = [];
  const K_IN = 1 / 70;
  let i = 0;
  // On a closed loop, start scanning from a straight bit so no corner is split.
  let start = 0;
  if (closed) {
    for (let j = 0; j < n; j++) if (Math.abs(k[j]) < K_IN / 2) { start = j; break; }
  }
  while (i < n) {
    const a = wrap(start + i);
    if (Math.abs(k[a]) >= K_IN) {
      const dir = Math.sign(k[a]);
      let j = i;
      let apex = a;
      while (j < n && Math.abs(k[wrap(start + j)]) >= K_IN * 0.6 && Math.sign(k[wrap(start + j)]) === dir) {
        if (Math.abs(k[wrap(start + j)]) > Math.abs(k[apex])) apex = wrap(start + j);
        j++;
      }
      if (j - i >= 4) {
        corners.push({ entry: path.ss[a], apex: path.ss[apex], exit: path.ss[wrap(start + j - 1)], dir, radius: 1 / Math.abs(k[apex]) });
      }
      i = j + 1;
    } else i++;
  }
  corners.sort((x, y) => x.entry - y.entry);

  return { pathId, path, d, k, dirt, vCap, corners };
}

/** Lap-time estimate for a route's line with a given top-speed and acceleration. */
export function estimateTime(line: RacingLine, accel = 7): number {
  const { path, vCap } = line;
  const n = path.count;
  let v = path.closed ? vCap[0] : 0;
  let t = 0;
  for (let i = 0; i < n - (path.closed ? 0 : 1); i++) {
    const next = (i + 1) % n;
    const ds = (path.closed && next === 0 ? path.length : path.ss[next]) - path.ss[i];
    const vNext = Math.min(vCap[next], Math.sqrt(v * v + 2 * accel * (1 - D.sqr(v / V_MAX)) * ds));
    t += ds / Math.max(1, (v + vNext) / 2);
    v = vNext;
  }
  return t;
}
