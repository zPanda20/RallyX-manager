/**
 * Decides which bar of the song comes next. The song keeps its own tempo at any
 * playback speed; only the choice of bars follows the race. Because the race is
 * on a timeline, it knows how long the leader still needs to the next line, so
 * the build-up can start early and end on it. No browser code.
 */
import type { RaceTimeline } from '../../sim/types';
import { barSeconds, type Bars, type Loop, type Song } from './songs';

/** The first lap is this much quieter than the last (dB), with even steps between. */
const FIRST_LAP_DB = -3;
/** The build-up takes at most this share of the lap before the last. */
const BUILD_SHARE = 0.6;
/** Out by this many bars, the build-up jumps to where it should be. Less is a slow computer dropping frames. */
const RESYNC = 3;

export interface RaceMoments {
  lights: number;
  /** When the leader starts each lap: lines[0] is lap 1, at lights out. */
  lines: number[];
  finish: number;
}

export function raceMoments(tl: RaceTimeline): RaceMoments {
  const lines = [tl.startTime];
  for (let lap = 2; lap <= tl.laps; lap++) {
    const ev = tl.events.find((e) => e.type === 'lap' && e.value === lap);
    // Nobody got that far.
    if (!ev) break;
    lines.push(ev.t);
  }
  const finish = tl.events.find((e) => e.type === 'finish')?.t ?? tl.endTime;
  return { lights: tl.startTime, lines, finish };
}

export interface Cue {
  /** Null: silence. */
  bar: number | null;
  gainDb: number;
}

const inside = (bar: number | null, [a, b]: Bars): bar is number => bar !== null && bar >= a && bar < b;

export class Conductor {
  /** The part that is playing. */
  part = '';
  private readonly bar: number;
  private readonly lastLine: number;

  constructor(
    private readonly song: Song,
    readonly race: RaceMoments,
  ) {
    this.bar = barSeconds(song);
    this.lastLine = race.lines[race.lines.length - 1];
  }

  /** Where in the song (bars, not whole) to come in right now so that lights out lands on the beat. Null: on a whole bar. */
  pickup(t: number, rate: number): number | null {
    const left = (this.race.lights - t) / (rate * this.bar);
    const [a, b] = this.song.grid;
    if (!(left > 0 && left <= b - a)) return null;
    this.part = 'grid';
    return b - left;
  }

  /**
   * The bar to play next.
   * @param cur the bar that is ending, or null when nothing plays
   * @param t race time when the next bar starts
   * @param rate race seconds per real second: 0 while the race waits for a replay
   */
  next(cur: number | null, t: number, rate: number, reel = false): Cue {
    const { song, race } = this;
    if (reel) return { bar: this.loop('reel', song.levels[song.reel], cur), gainDb: FIRST_LAP_DB };
    // Whichever bar line is nearest counts, so changes are at most half a bar off.
    const at = t + (rate * this.bar) / 2;
    if (at >= race.finish) return { bar: this.once('end', song.end, cur), gainDb: 0 };
    if (at >= this.lastLine) return { bar: this.loop('last', song.last, cur), gainDb: 0 };
    if (at < race.lights) return { bar: this.onGrid(t, rate), gainDb: FIRST_LAP_DB };

    const lap = race.lines.filter((l) => at >= l).length;
    const laps = race.lines.length;
    const gainDb = FIRST_LAP_DB * (1 - (lap - 1) / (laps - 1));
    const build = lap === laps - 1 ? this.buildUp(cur, t, rate) : null;
    if (build !== null) return { bar: build, gainDb };
    const n = laps - 1;
    const level = n > 1 ? Math.round(((lap - 1) / (n - 1)) * (song.levels.length - 1)) : 0;
    return { bar: this.loop(`level ${level + 1}`, song.levels[level], cur), gainDb };
  }

  /** Whole bars from race time t to `to`. */
  private barsTo(to: number, t: number, rate: number): number {
    return rate > 0 ? Math.round((to - t) / (rate * this.bar)) : Infinity;
  }

  private onGrid(t: number, rate: number): number {
    this.part = 'grid';
    const [a, b] = this.song.grid;
    return Math.max(a, b - Math.max(1, this.barsTo(this.race.lights, t, rate)));
  }

  /** The next bar of the build-up, or null when it isn't time for it. */
  private buildUp(cur: number | null, t: number, rate: number): number | null {
    const { bars, enterAt } = this.song.build;
    const left = this.barsTo(this.lastLine, t, rate);
    const want = bars[1] - left;
    if (want < bars[0]) return null;
    if (this.part === 'build' && inside(cur, bars)) {
      const on = cur + 1;
      // Close enough: play on. If it gets there early, the last bar waits for the leader.
      if (Math.abs(want - on) < RESYNC) return Math.min(on, bars[1] - 1);
      // The playback speed changed, or the viewer jumped.
      return want;
    }
    const lap = this.lastLine - this.race.lines[this.race.lines.length - 2];
    if (!enterAt.includes(want) || this.lastLine - t > lap * BUILD_SHARE) return null;
    this.part = 'build';
    return want;
  }

  private loop(part: string, { from, loop }: Loop, cur: number | null): number {
    const going = this.part === part && inside(cur, [Math.min(from, loop[0]), loop[1]]);
    this.part = part;
    if (!going) return from;
    return cur + 1 === loop[1] ? loop[0] : cur + 1;
  }

  /** Plays through and then stays silent. */
  private once(part: string, bars: Bars, cur: number | null): number | null {
    const started = this.part === part;
    this.part = part;
    if (!started) return bars[0];
    return inside(cur, [bars[0], bars[1] - 1]) ? cur + 1 : null;
  }
}
