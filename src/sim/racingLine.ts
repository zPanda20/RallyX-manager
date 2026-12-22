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

export const GRIP: Record<SurfaceType, number> = { asphalt: 0.95, dirt: 0.75 };
export const BRAKE: Record<SurfaceType, number> = { asphalt: 10.5, dirt: 8.5 };
export const V_MAX = 44;
/** Keep the line this far from the road edge (m). */
const EDGE_MARGIN = 1.7;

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
  /** How far the line moves sideways per metre of route (m/m), per sample. */
  slope: Float64Array;
}

/**
 * The lateral offsets that make the route as straight as the road allows: wide
 * on the way in, clipping the inside at the apex, and running out wide again.
 *
 * It minimises the summed squared bend (the second difference of the line's
 * points), each point sliding across the road between the edges. Neighbours
 * only pass information a step at a time, so it solves on widely spaced
 * stations first and refines. (Relaxing each point towards the middle of its
 * neighbours instead gives the shortest way round, which hugs the inside from
 * corner entry to exit.) Open routes are free to start and end anywhere on the
 * road.
 */
function smoothLine(path: TrackPath, hw: number): Float64Array {
  const n = path.count;
  const closed = path.closed;
  let d = new Float64Array(n);
  for (const spacing of [16, 8, 4, 2, 1]) {
    // Stations: sample indices about `spacing` apart.
    const m = closed ? Math.round(n / spacing) : Math.round((n - 1) / spacing) + 1;
    const at = Array.from({ length: m }, (_, j) => Math.round(closed ? (j * n) / m : (j * (n - 1)) / (m - 1)));
    const px = new Float64Array(m);
    const pz = new Float64Array(m);
    const e = new Float64Array(m);
    for (let j = 0; j < m; j++) {
      const i = at[j];
      e[j] = d[i];
      px[j] = path.xs[i] - path.tzs[i] * e[j];
      pz[j] = path.zs[i] + path.txs[i] * e[j];
    }
    const id = (j: number) => (closed ? (j + m) % m : j);
    for (let sweep = 0; sweep < 300; sweep++) {
      for (let j = 0; j < m; j++) {
        // The bends this point takes part in: at the point before, itself and the point after.
        let gx = 0;
        let gz = 0;
        let w = 0;
        for (let o = -1; o <= 1; o++) {
          if (!closed && (j + o < 1 || j + o > m - 2)) continue;
          const a = id(j + o - 1);
          const b = id(j + o);
          const c = id(j + o + 1);
          const f = o === 0 ? -2 : 1;
          gx += f * (px[a] - 2 * px[b] + px[c]);
          gz += f * (pz[a] - 2 * pz[b] + pz[c]);
          w += f * f;
        }
        const i = at[j];
        const rx = -path.tzs[i];
        const rz = path.txs[i];
        e[j] = Math.max(-hw, Math.min(hw, e[j] - (1.5 * (gx * rx + gz * rz)) / w));
        px[j] = path.xs[i] + rx * e[j];
        pz[j] = path.zs[i] + rz * e[j];
      }
    }
    // Back to every sample.
    const next = new Float64Array(n);
    for (let j = 0; j < (closed ? m : m - 1); j++) {
      const i0 = at[j];
      const i1 = closed && j === m - 1 ? n : at[j + 1];
      const e1 = e[id(j + 1)];
      for (let i = i0; i < i1; i++) next[i] = e[j] + ((e1 - e[j]) * (i - i0)) / (i1 - i0);
    }
    if (!closed) next[n - 1] = e[m - 1];
    d = next;
  }
  return d;
}

/** Half-widths (m) and first step (m) of the nudges that fine-tune the line. */
const NUDGE_WIDTHS = [30, 16];
const NUDGE_STEP = 1.6;

/**
 * The racing line for a route. Starts from the smoothest line, then nudges it
 * sideways a stretch at a time, keeping what makes the lap quicker: that finds
 * the apexes the smoothest line leaves room at.
 */
export function buildRacingLine(track: Track, pathId: PathId): RacingLine {
  const path = track.paths[pathId];
  const hw = path.width / 2 - EDGE_MARGIN;
  const dirt = new Uint8Array(path.count);
  for (let i = 0; i < path.count; i++) dirt[i] = track.surfaceAt(pathId, path.ss[i]) === 'dirt' ? 1 : 0;
  let best = lineAlong(path, pathId, dirt, smoothLine(path, hw));
  let bestT = estimateTime(best);
  const n = path.count;
  for (let step = NUDGE_STEP; step > 0.3; step /= 2) {
    for (const half of NUDGE_WIDTHS) {
      // An open route's ends stay as they are: other roads carry on from there.
      const margin = path.closed ? 0 : half;
      for (let c = margin; c < n - margin; c += half / 2) {
        for (const amount of [step, -step]) {
          const d = best.d.slice();
          for (let o = -half + 1; o < half; o++) {
            const i = (c + o + n) % n;
            const f = 1 - (o / half) * (o / half);
            d[i] = Math.max(-hw, Math.min(hw, d[i] + amount * f * f));
          }
          const line = lineAlong(path, pathId, dirt, d);
          const t = estimateTime(line);
          if (t < bestT - 1e-3) {
            best = line;
            bestT = t;
            break;
          }
        }
      }
    }
  }
  return best;
}

/** Everything the sim needs to know about driving a line `d`. */
function lineAlong(path: TrackPath, pathId: PathId, dirt: Uint8Array, d: Float64Array): RacingLine {
  const n = path.count;
  const closed = path.closed;
  const wrap = (i: number) => (closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)));
  const nx = (i: number) => -path.tzs[i];
  const nz = (i: number) => path.txs[i];

  // Line points, their spacing and curvature.
  const px = new Float64Array(n);
  const pz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    px[i] = path.xs[i] + nx(i) * d[i];
    pz[i] = path.zs[i] + nz(i) * d[i];
  }
  // Curvature of the circle through each point and its neighbours 4 samples away.
  const k = new Float64Array(n);
  const W = 4;
  for (let i = closed ? 0 : W; i < (closed ? n : n - W); i++) {
    const a = wrap(i - W);
    const b = wrap(i + W);
    const ax = px[i] - px[a];
    const az = pz[i] - pz[a];
    const bx = px[b] - px[i];
    const bz = pz[b] - pz[i];
    const cx = ax + bx;
    const cz = az + bz;
    const l = Math.sqrt((ax * ax + az * az) * (bx * bx + bz * bz) * (cx * cx + cz * cz));
    k[i] = l > 0.1 ? (2 * (ax * bz - az * bx)) / l : 0;
  }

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
      // Trail braking: grip spent on turning isn't there for slowing down.
      const mu = dirt[i] ? GRIP.dirt : GRIP.asphalt;
      const turning = Math.min(1, (D.sqr(vCap[next]) * Math.abs(k[i])) / (mu * 9.81));
      const brake = (dirt[i] ? BRAKE.dirt : BRAKE.asphalt) * Math.max(0.3, Math.sqrt(1 - turning * turning));
      vCap[i] = Math.min(vCap[i], Math.sqrt(D.sqr(vCap[next]) + 2 * brake * ds));
    }
  }

  // Corners: runs where the line is meaningfully curved.
  const corners: Corner[] = [];
  const K_IN = 1 / 45;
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

  const slope = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 2);
    const b = wrap(i + 2);
    slope[i] = (d[b] - d[a]) / (closed ? 4 * (path.length / n) : path.ss[b] - path.ss[a]);
  }

  return { pathId, path, d, k, dirt, vCap, corners, slope };
}

/** Lap-time estimate for a route's line with a given top-speed and acceleration. */
export function estimateTime(line: RacingLine, accel = 7): number {
  const { path, vCap, d } = line;
  const n = path.count;
  let v = path.closed ? vCap[0] : 0;
  let t = 0;
  for (let i = 0; i < n - (path.closed ? 0 : 1); i++) {
    const next = (i + 1) % n;
    // Along the line itself: the inside of a corner is shorter.
    const ds = D.hypot(
      path.xs[next] - path.tzs[next] * d[next] - path.xs[i] + path.tzs[i] * d[i],
      path.zs[next] + path.txs[next] * d[next] - path.zs[i] - path.txs[i] * d[i],
    );
    const vNext = Math.min(vCap[next], Math.sqrt(v * v + 2 * accel * (1 - D.sqr(v / V_MAX)) * ds));
    t += ds / Math.max(1, (v + vNext) / 2);
    v = vNext;
  }
  return t;
}
