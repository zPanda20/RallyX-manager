/**
 * Reading a RaceTimeline at any playback time: interpolated car states,
 * standings and gaps. No three.js, so a server or a test can use it too.
 */
import { F, FLAG, FRAME_STRIDE, type RaceTimeline } from './types';

export interface CarSample {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steer: number;
  slide: number;
  progress: number;
  lap: number;
  flags: number;
  pitch: number;
  roll: number;
  smoke: number;
}

export interface Standing {
  car: number;
  position: number;
  lap: number;
  /** Seconds behind the leader on the road (null for the leader). */
  gap: number | null;
  onJoker: boolean;
  jokerDone: boolean;
  finished: boolean;
  retired: boolean;
}

const lerpAngle = (a: number, b: number, t: number) => {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * t;
};

export function sampleCar(tl: RaceTimeline, t: number, car: number, out: CarSample = blank()): CarSample {
  const f = Math.max(0, Math.min(tl.frameCount - 1.0001, t / tl.frameDt));
  const i0 = Math.floor(f);
  const a = f - i0;
  const o0 = (i0 * tl.carCount + car) * FRAME_STRIDE;
  const o1 = ((i0 + 1) * tl.carCount + car) * FRAME_STRIDE;
  const fr = tl.frames;
  const L = (k: number) => fr[o0 + k] + (fr[o1 + k] - fr[o0 + k]) * a;
  out.x = L(F.x);
  out.y = L(F.y);
  out.z = L(F.z);
  out.yaw = lerpAngle(fr[o0 + F.yaw], fr[o1 + F.yaw], a);
  out.speed = L(F.speed);
  out.steer = L(F.steer);
  out.slide = L(F.slide);
  out.progress = L(F.progress);
  out.lap = fr[(a < 0.5 ? o0 : o1) + F.lap];
  out.flags = fr[(a < 0.5 ? o0 : o1) + F.flags];
  out.pitch = L(F.pitch);
  out.roll = L(F.roll);
  out.smoke = L(F.smoke);
  return out;
}

function blank(): CarSample {
  return { x: 0, y: 0, z: 0, yaw: 0, speed: 0, steer: 0, slide: 0, progress: 0, lap: 0, flags: 0, pitch: 0, roll: 0, smoke: 0 };
}

/** Time the first car reached a race distance (interpolated between split marks). */
export function firstReachAt(tl: RaceTimeline, progress: number): number {
  const f = progress / tl.splitStep;
  const i = Math.floor(f);
  if (i < 0) return 0;
  if (i + 1 >= tl.firstReach.length) return tl.firstReach[tl.firstReach.length - 1];
  const a = tl.firstReach[i];
  const b = tl.firstReach[i + 1];
  if (a < 0 || b < 0) return a;
  return a + (b - a) * (f - i);
}

/**
 * Standings at playback time t. Finished cars keep their finishing order;
 * everyone else is ordered by race distance. The gap is how long ago the
 * first car was where this car is now.
 */
export function standingsAt(tl: RaceTimeline, t: number): Standing[] {
  const s: CarSample = blank();
  const rows = [] as (Standing & { key: number })[];
  const finishOrder = new Map<number, number>();
  for (const e of tl.events) {
    if (e.type === 'finish' && e.t <= t) finishOrder.set(e.cars[0], finishOrder.size);
  }
  for (let c = 0; c < tl.carCount; c++) {
    sampleCar(tl, t, c, s);
    const finished = finishOrder.has(c);
    const retired = (s.flags & FLAG.retired) !== 0;
    // Finished cars by total time (penalties included), retired cars last.
    const total = tl.results.find((x) => x.car === c)?.totalTime ?? 0;
    const key = finished ? 1e9 - total : retired ? -1e6 + s.progress : s.progress;
    rows.push({
      car: c,
      position: 0,
      lap: s.lap,
      gap: null,
      onJoker: (s.flags & FLAG.onJoker) !== 0,
      jokerDone: (s.flags & FLAG.jokerDone) !== 0,
      finished,
      retired,
      key,
    });
  }
  rows.sort((a, b) => b.key - a.key || a.car - b.car);
  rows.forEach((r, i) => {
    r.position = i + 1;
    if (i === 0) return;
    if (r.finished) {
      const me = tl.results.find((x) => x.car === r.car);
      const win = tl.results[0];
      r.gap = me?.totalTime != null && win?.totalTime != null ? me.totalTime - win.totalTime : null;
    } else if (r.retired) {
      r.gap = null;
    } else if (t > tl.startTime + 1) {
      const p = sampleCar(tl, t, r.car, s).progress;
      if (p >= 0) r.gap = Math.max(0, t - firstReachAt(tl, p));
      else {
        // Still on the start run (before the line, where no split times are
        // kept): the distance to the leader at the leader's speed.
        const lead = sampleCar(tl, t, rows[0].car, blank());
        r.gap = Math.max(0, (lead.progress - p) / Math.max(5, lead.speed));
      }
    }
  });
  return rows.map(({ key: _k, ...r }) => r);
}

/** Race lap shown on the broadcast: the leader's lap, capped at the race length. */
export function leaderLap(tl: RaceTimeline, t: number): number {
  let lap = 0;
  const s = blank();
  for (let c = 0; c < tl.carCount; c++) lap = Math.max(lap, sampleCar(tl, t, c, s).lap);
  return Math.min(tl.laps, Math.max(1, lap));
}
