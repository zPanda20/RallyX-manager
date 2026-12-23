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
import { DRY_GRIP, type SurfaceGrip } from './weather';
import * as D from './dmath';

export const GRIP: Record<SurfaceType, number> = { asphalt: 0.95, dirt: 0.75, ice: 0.45 };
export const BRAKE: Record<SurfaceType, number> = { asphalt: 10.5, dirt: 8.5, ice: 5 };
export const V_MAX = 44;
/** Keep the line this far from the road edge (m). */
const EDGE_MARGIN = 1.7;

/** A stretch of road to find a line along: a route, or one route running on into another. */
interface Road {
  closed: boolean;
  count: number;
  xs: Float64Array;
  zs: Float64Array;
  txs: Float64Array;
  tzs: Float64Array;
  /** 1 on dirt, and on ice too: both are loose. */
  dirt: Uint8Array;
  ice: Uint8Array;
  /** Grip from the road's tilt, as a share of the surface's usual grip (1 on most roads). */
  tilt: Float64Array;
  /** How far left and right of the centreline the line may go, per sample. */
  lo: Float64Array;
  hi: Float64Array;
}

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
  /** Surface per sample: 1 on dirt, and on ice too (both are loose). */
  dirt: Uint8Array;
  /** 1 on ice. */
  ice: Uint8Array;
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
function smoothLine(path: Road): Float64Array {
  const n = path.count;
  const closed = path.closed;
  let d = path.lo.map((lo, i) => Math.max(lo, Math.min(path.hi[i], 0)));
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
        e[j] = Math.max(path.lo[i], Math.min(path.hi[i], e[j] - (1.5 * (gx * rx + gz * rz)) / w));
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
const NUDGE_WIDTHS = [16, 30, 50];
const NUDGE_STEP = 1.6;

/**
 * The quickest line along a road. Starts from the smoothest line, then nudges
 * it sideways a stretch at a time, keeping what makes the run quicker: that
 * finds the apexes the smoothest line leaves room at.
 */
function quickestLine(road: Road): Float64Array {
  let best = smoothLine(road);
  let bestT = timeAlong(road, best);
  const n = road.count;
  for (let step = NUDGE_STEP; step > 0.1; step /= 2) {
    for (const half of NUDGE_WIDTHS) {
      // An open road's ends stay as they are: other roads carry on from there.
      const margin = road.closed ? 0 : half;
      for (let c = margin; c < n - margin; c += half / 2) {
        for (const amount of [step, -step]) {
          const d = best.slice();
          for (let o = -half + 1; o < half; o++) {
            const i = (c + o + n) % n;
            const f = 1 - (o / half) * (o / half);
            d[i] = Math.max(road.lo[i], Math.min(road.hi[i], d[i] + amount * f * f));
          }
          const t = timeAlong(road, d);
          if (t < bestT - 1e-3) {
            best = d;
            bestT = t;
            break;
          }
        }
      }
    }
  }
  return best;
}

/** A route as a road, with the line free to use all of its width up to the margin. */
function roadOf(track: Track, pathId: PathId): Road {
  const path = track.paths[pathId];
  const { closed, count, xs, zs, txs, tzs } = path;
  const hw = path.width / 2 - EDGE_MARGIN;
  const dirt = new Uint8Array(count);
  const ice = new Uint8Array(count);
  const tilt = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const surface = track.surfaceAt(pathId, path.ss[i]);
    dirt[i] = surface === 'asphalt' ? 0 : 1;
    ice[i] = surface === 'ice' ? 1 : 0;
    tilt[i] = track.tiltGrip(pathId, path.ss[i]);
  }
  return { closed, count, xs, zs, txs, tzs, dirt, ice, tilt, lo: new Float64Array(count).fill(-hw), hi: new Float64Array(count).fill(hw) };
}

/** The racing line for a route on its own. */
export function buildRacingLine(track: Track, pathId: PathId): RacingLine {
  const road = roadOf(track, pathId);
  const d = quickestLine(road);
  return finish(track.paths[pathId], pathId, road, d, speeds(road, d));
}

/** How far past the merge (m) a car from the joker has its own line, before it is on the lap's. */
const REJOIN_LENGTH = 150;
/** The last of that (samples) is the lap's line exactly. */
const REJOIN_SETTLE = 10;

/**
 * The joker's line, and the line on the lap for a car coming back from it.
 * They are one line, found along the joker and on into the lap: a car comes
 * back at the speed and in the place that suit the next corner, rather than
 * swerving onto the lap's line at the merge.
 */
export function buildJokerLines(track: Track, main: RacingLine): { joker: RacingLine; rejoin: RejoinLine } {
  const a = roadOf(track, 'joker');
  const b = roadOf(track, 'main');
  const { road, on } = jokerRoad(track, a, b);
  for (let o = REJOIN_LENGTH - REJOIN_SETTLE; o < REJOIN_LENGTH; o++) road.lo[a.count + o] = road.hi[a.count + o] = main.d[on[o]];
  return splitJoker(track, main, a, b, road, on, quickestLine(road), DRY_GRIP);
}

/** The joker and the start of the lap after it as one road. `on` holds the lap's samples in it. */
function jokerRoad(track: Track, a: Road, b: Road): { road: Road; on: number[] } {
  const nj = a.count;
  const from = track.paths.main.indexAt(track.jokerIn.mainS) + 1;
  const on = Array.from({ length: REJOIN_LENGTH }, (_, o) => (from + o) % b.count);
  const join = (p: Float64Array, q: Float64Array) => Float64Array.from([...p, ...on.map((i) => q[i])]);
  const road: Road = {
    closed: false,
    count: nj + REJOIN_LENGTH,
    xs: join(a.xs, b.xs),
    zs: join(a.zs, b.zs),
    txs: join(a.txs, b.txs),
    tzs: join(a.tzs, b.tzs),
    dirt: Uint8Array.from([...a.dirt, ...on.map((i) => b.dirt[i])]),
    ice: Uint8Array.from([...a.ice, ...on.map((i) => b.ice[i])]),
    tilt: join(a.tilt, b.tilt),
    lo: join(a.lo, b.lo),
    hi: join(a.hi, b.hi),
  };
  return { road, on };
}

/** Cut the line along that road back into the joker's and the lap's. */
function splitJoker(track: Track, main: RacingLine, a: Road, b: Road, road: Road, on: number[], d: Float64Array, grip: SurfaceGrip): { joker: RacingLine; rejoin: RejoinLine } {
  const nj = a.count;
  const from = on[0];
  const sp = speeds(road, d, grip, main.vCap[on[REJOIN_LENGTH - 1]]);
  const joker = finish(track.paths.joker, 'joker', a, d.slice(0, nj), { k: sp.k.slice(0, nj), vCap: sp.vCap.slice(0, nj) });

  // The lap's line with that stretch put in.
  const rd = main.d.slice();
  const rk = main.k.slice();
  const rv = main.vCap.slice();
  on.forEach((i, o) => {
    rd[i] = d[nj + o];
    rk[i] = sp.k[nj + o];
    rv[i] = sp.vCap[nj + o];
  });
  // Just before the merge, so that the slope at the merge comes out right.
  for (let o = 1; o <= 3; o++) rd[(from - o + b.count) % b.count] = d[nj] - o * (d[nj + 1] - d[nj]);
  return { joker, rejoin: { line: finish(main.path, 'main', b, rd, { k: rk, vCap: rv }), length: REJOIN_LENGTH } };
}

/** Every line on a track. */
export interface TrackLines {
  lines: Record<PathId, RacingLine>;
  rejoin: RejoinLine;
}

/** The same lines with the speeds for another amount of grip. Quick: the lines themselves stay where they are. */
export function withGrip(track: Track, { lines, rejoin }: TrackLines, grip: SurfaceGrip): TrackLines {
  const regrip = (id: PathId): RacingLine => ({ ...lines[id], vCap: speeds(roadOf(track, id), lines[id].d, grip).vCap });
  const main = regrip('main');
  const a = roadOf(track, 'joker');
  const b = roadOf(track, 'main');
  const { road, on } = jokerRoad(track, a, b);
  const d = Float64Array.from([...lines.joker.d, ...on.map((i) => rejoin.line.d[i])]);
  const back = splitJoker(track, main, a, b, road, on, d, grip);
  return { lines: { main, joker: back.joker, start: regrip('start') }, rejoin: back.rejoin };
}

export interface RejoinLine {
  line: RacingLine;
  /** Use it up to this far past the merge (m). */
  length: number;
}

/** Curvature and speed cap along a line, with a share of the dry grip. */
function speeds(path: Road, d: Float64Array, grip = DRY_GRIP, endSpeed = V_MAX): { k: Float64Array; vCap: Float64Array } {
  const n = path.count;
  const { closed } = path;
  const surface = (i: number): SurfaceType => (path.ice[i] ? 'ice' : path.dirt[i] ? 'dirt' : 'asphalt');
  const wrap = (i: number) => (closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)));

  // Line points, their spacing and curvature.
  const px = new Float64Array(n);
  const pz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    px[i] = path.xs[i] - path.tzs[i] * d[i];
    pz[i] = path.zs[i] + path.txs[i] * d[i];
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
    const mu = GRIP[surface(i)] * grip[surface(i)] * path.tilt[i];
    const kk = Math.abs(k[i]);
    vCap[i] = Math.min(V_MAX, kk > 1e-4 ? Math.sqrt((mu * 9.81) / kk) : V_MAX);
  }
  if (!closed) vCap[n - 1] = Math.min(vCap[n - 1], endSpeed);
  const passes = closed ? 2 : 1;
  for (let p = 0; p < passes; p++) {
    for (let j = n - 2 + (closed ? 1 : 0); j >= 0; j--) {
      const i = wrap(j);
      const next = wrap(i + 1);
      if (!closed && i === n - 1) continue;
      const ds = D.hypot(px[next] - px[i], pz[next] - pz[i]);
      // Trail braking: grip spent on turning isn't there for slowing down.
      const mu = GRIP[surface(i)] * grip[surface(i)] * path.tilt[i];
      const turning = Math.min(1, (D.sqr(vCap[next]) * Math.abs(k[i])) / (mu * 9.81));
      const brake = BRAKE[surface(i)] * grip[surface(i)] * path.tilt[i] * Math.max(0.3, Math.sqrt(1 - turning * turning));
      vCap[i] = Math.min(vCap[i], Math.sqrt(D.sqr(vCap[next]) + 2 * brake * ds));
    }
  }

  return { k, vCap };
}

/** Add what the sim needs besides the speeds: the corners, and how the line moves across the road. */
function finish(path: TrackPath, pathId: PathId, { dirt, ice }: Pick<Road, 'dirt' | 'ice'>, d: Float64Array, { k, vCap }: { k: Float64Array; vCap: Float64Array }): RacingLine {
  const n = path.count;
  const closed = path.closed;
  const wrap = (i: number) => (closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)));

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

  return { pathId, path, d, k, dirt, ice, vCap, corners, slope };
}

/** Time for a run along a line: from a flying start on a lap, from a standstill on an open road. */
function timeAlong(path: Road, d: Float64Array, accel = 7): number {
  const { vCap } = speeds(path, d);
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
