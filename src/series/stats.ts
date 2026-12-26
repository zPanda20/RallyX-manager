/** What a driver has done in a season so far. */
import type { Classified } from './format';
import type { SeasonState } from './season';

export interface DriverSeason {
  position: number;
  points: number;
  wins: number;
  /** Finished events they were in, and the finals they reached. */
  starts: number;
  finals: number;
  /** Best place in an event, or null before the first one. */
  best: number | null;
  /** Per finished event: their result, or null if they weren't in it. */
  rounds: (Classified | null)[];
}

export function driverSeason(st: SeasonState, id: string): DriverSeason {
  const { position, points, wins } = st.drivers.find((d) => d.id === id)!;
  const rounds = st.events.filter((e) => e.classification).map((e) => e.classification!.find((c) => c.driverId === id) ?? null);
  const raced = rounds.filter((r) => r !== null);
  return { position, points, wins, starts: raced.length, finals: raced.filter((r) => r.reached === 'final').length, best: raced.length ? Math.min(...raced.map((r) => r.position)) : null, rounds };
}
