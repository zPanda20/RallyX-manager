/**
 * AI TV director. A stub for now: it stays on the leader and only follows a
 * change of leader once it has lasted a couple of seconds. The real one (scored
 * moments, shot choice) replaces this class.
 */
import { standingsAt } from '../sim/timelineReader';
import type { RaceTimeline } from '../sim/types';

const HOLD = 2;

export class Director {
  /** The car the broadcast is on. */
  car = 0;
  private since = 0;

  constructor(private readonly tl: RaceTimeline) {}

  /** Forget the past after a jump in playback. */
  reset(t: number) {
    this.car = standingsAt(this.tl, t)[0].car;
    this.since = t;
  }

  update(t: number) {
    const leader = standingsAt(this.tl, t)[0].car;
    if (leader === this.car) this.since = t;
    else if (t - this.since > HOLD) this.reset(t);
  }
}
