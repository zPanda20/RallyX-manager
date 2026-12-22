/**
 * What each engine does through a race. The timeline only knows how fast a car
 * goes, so the gears, revs and throttle are worked out from that once, when the
 * race loads. After that any moment can be looked up, in any order: replays
 * and jumps need nothing special.
 */
import { F, FLAG, FRAME_STRIDE, type RaceTimeline } from '../sim/types';

/** Top speed in each gear at the shift point (m/s). Short gears: rallycross never gets past 40 m/s or so. */
const GEARS = [11, 16.5, 22, 28, 34.5, 42];
const SHIFT_UP = 7700;
const SHIFT_DOWN = 4700;
/** On the brakes the driver goes down as soon as the lower gear can take it. */
const BRAKE_DOWN = 6900;
const IDLE = 1700;
/** Launch control holds the engine here on the grid. */
const LAUNCH = 5600;
/** Seconds between two gear changes. */
const DWELL = 0.24;

export interface EngineState {
  rpm: number;
  load: number;
  ignition: number;
  limiter: number;
  misfire: number;
  gear: number;
}

const T = { rpm: 0, load: 1, ignition: 2, limiter: 3, misfire: 4, gear: 5 } as const;
const STRIDE = 6;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class DriveTrace {
  private readonly data: Float32Array;

  constructor(private readonly tl: RaceTimeline) {
    this.data = new Float32Array(tl.frameCount * tl.carCount * STRIDE);
    for (let c = 0; c < tl.carCount; c++) this.car(c);
  }

  private car(c: number) {
    const { tl, data } = this;
    const { frames, frameDt: dt, frameCount } = tl;
    const at = (i: number, k: number) => frames[(clamp(i, 0, frameCount - 1) * tl.carCount + c) * FRAME_STRIDE + k];
    const own = tl.events.filter((e) => e.cars[0] === c);
    const stall = own.some((e) => e.type === 'stall');
    const engineGone = own.find((e) => e.type === 'failure' && e.note === 'engine')?.t ?? Infinity;

    let gear = 1;
    let dwell = 0;
    let rpm = IDLE;
    let load = 0;
    let flare = 0;
    let moved = false;
    for (let i = 0; i < frameCount; i++) {
      const t = i * dt;
      const v = at(i, F.speed);
      const flags = at(i, F.flags);
      // Over 0.2 s, so a bump doesn't read as the brakes.
      const accel = (at(i + 3, F.speed) - at(i - 3, F.speed)) / (6 * dt);
      const spinning = (flags & FLAG.spinning) !== 0;
      const air = (flags & FLAG.airborne) !== 0;
      const slide = Math.abs(at(i, F.slide));
      if (v > 1) moved = true;
      let ignition = 1;
      let limiter = 0;

      if (t < tl.startTime) {
        // The grid: a few blips, then up on launch control.
        const left = tl.startTime - t;
        const own = 0.5 + 0.5 * Math.sin(t * (6.1 + (c % 5) * 0.7) + c * 2.4);
        const hold = left < 1.25 - (c % 4) * 0.12;
        const to = hold ? LAUNCH + (c % 3) * 160 : IDLE + 600 + 3000 * own ** 3;
        rpm += (to - rpm) * (hold ? 0.3 : 0.22);
        load = hold ? 0.95 : own > 0.6 ? 0.7 : 0.05;
        limiter = hold && rpm > LAUNCH - 350 ? 1 : 0;
        gear = 1;
      } else if (flags & FLAG.retired) {
        // Coasting to a stop with a dead engine.
        ignition = 0;
        load = 0;
        rpm *= 0.93;
      } else if (stall && !moved) {
        ignition = 0;
        load = 0;
        rpm *= 0.9;
      } else {
        dwell -= dt;
        const of = (g: number) => (v / GEARS[g - 1]) * SHIFT_UP;
        if (dwell <= 0 && !air && !spinning) {
          if (of(gear) > SHIFT_UP && accel > 0 && gear < GEARS.length) {
            gear++;
            dwell = DWELL;
          } else if (gear > 1 && (of(gear) < SHIFT_DOWN || (accel < -4 && of(gear - 1) < BRAKE_DOWN))) {
            gear--;
            dwell = DWELL;
          }
        }
        // Full throttle still gains less speed the faster you go.
        const full = clamp(7 - v * 0.15, 1.1, 6);
        let want = accel < -2 ? 0 : clamp(0.38 + (0.62 * accel) / full, 0.12, 1);
        // Drifting, the driver works the throttle to hold the slide.
        if (slide > 0.14 && accel > -5) want = clamp(0.62 + 0.45 * Math.sin(t * 13 + c * 1.7) + 0.2 * Math.sin(t * 21.3 + c), 0, 1);
        if (spinning) want = clamp(0.4 + 0.7 * Math.sin(t * 6 + c), 0, 1);
        if (air) want = 1;
        if (flags & FLAG.finished) want = Math.min(want, 0.35);
        load += (want - load) * 0.45;
        // Wheels turning faster than the road: off the line, sliding, in the air, spinning.
        const slip = air ? 0.24 : spinning ? 0.3 * load : (flags & FLAG.tyreSmoke ? 0.14 : 0) * load + Math.min(0.12, slide * 0.3) * load;
        flare += (slip - flare) * (air ? 0.2 : 0.25);
        // Slipping the clutch keeps the revs up while the car gets going.
        const floor = moved && t - tl.startTime < 4 && gear === 1 ? 5300 : IDLE + 900 * load;
        const to = Math.max(floor, of(gear) * (1 + flare));
        rpm += (Math.min(to, 8350) - rpm) * 0.6;
        limiter = to > 8300 ? 1 : 0;
      }

      const o = (i * tl.carCount + c) * STRIDE;
      data[o + T.rpm] = rpm;
      data[o + T.load] = load;
      data[o + T.ignition] = ignition;
      data[o + T.limiter] = limiter;
      data[o + T.misfire] = t >= engineGone ? 1 : 0;
      data[o + T.gear] = gear;
    }
  }

  at(t: number, car: number, out: EngineState): EngineState {
    const { tl, data } = this;
    const f = clamp(t / tl.frameDt, 0, tl.frameCount - 1.001);
    const i = Math.floor(f);
    const u = f - i;
    const a = (i * tl.carCount + car) * STRIDE;
    const b = a + tl.carCount * STRIDE;
    out.rpm = data[a + T.rpm] + (data[b + T.rpm] - data[a + T.rpm]) * u;
    out.load = data[a + T.load] + (data[b + T.load] - data[a + T.load]) * u;
    out.ignition = data[a + T.ignition];
    out.limiter = data[a + T.limiter];
    out.misfire = data[a + T.misfire];
    out.gear = data[a + T.gear];
    return out;
  }
}
