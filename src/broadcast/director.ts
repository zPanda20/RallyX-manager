/**
 * AI TV director. The race is simulated before it plays, so the director plans
 * its shots for the whole race up front (moments.ts scores what happens,
 * shotPlan.ts turns that into shots) and then only looks up the current one.
 * That keeps it right after any jump in playback.
 */
import type { RaceTimeline } from '../sim/types';
import type { Track } from '../track/track';
import type { CameraSpot } from './cameraSpots';
import { findMoments, type Moment } from './moments';
import { planShots, type Shot } from './shotPlan';
import { DIRECTOR } from './tuning';

export class Director {
  readonly moments: Moment[];
  /** The shot on air. */
  shot: Shot;
  private readonly plans = new Map<string, Shot[]>();
  private onAirFor = Infinity;

  constructor(
    private readonly tl: RaceTimeline,
    private readonly track: Track,
    private readonly spots: CameraSpot[],
    focusCars: number[] = [],
  ) {
    this.moments = findMoments(tl, focusCars);
    this.shot = this.plan(1)[0];
  }

  /** The running order for a playback speed, for everyone or for one car. */
  plan(speed: number, only: number | null = null): Shot[] {
    const key = `${speed}|${only}`;
    let p = this.plans.get(key);
    if (!p) {
      p = planShots({ tl: this.tl, track: this.track, spots: this.spots, moments: this.moments, speed, only });
      this.plans.set(key, p);
    }
    return p;
  }

  /** Playback jumped: cut straight to whatever belongs there. */
  reset() {
    this.onAirFor = Infinity;
  }

  /** The shot for time t. `dt` is real time, so cuts keep their distance at any speed. */
  update(t: number, dt: number, speed: number, only: number | null = null): Shot {
    this.onAirFor += dt;
    const plan = this.plan(speed, only);
    const next = plan.find((s) => t < s.to) ?? plan[plan.length - 1];
    if (next !== this.shot && (this.onAirFor >= DIRECTOR.minShot - 0.05 || this.onAirFor === Infinity)) {
      this.shot = next;
      this.onAirFor = 0;
    }
    return this.shot;
  }
}
