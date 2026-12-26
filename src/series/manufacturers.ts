/**
 * The manufacturers' championship. Brands have a different number of teams, so only the best
 * cars of each brand count at every event.
 */
import { carOf } from '../sim/cars';
import { rank, seasonState, seasonTeam, teamAt, type SeasonRecord, type SeasonState, type Standing } from './season';

/** Cars per manufacturer that count at an event. */
export const CARS_THAT_COUNT = 2;

/** The make of the car a team runs, e.g. "Audi". */
export const makeOf = (s: SeasonRecord, teamId: string): string => carOf(seasonTeam(s, teamId)).make;

/**
 * All manufacturers, the best first, over every region of a finished season. A region counts only if a
 * manufacturer has teams there, so it doesn't matter where they are.
 */
export function makersOverall(s: SeasonRecord): string[] {
  const points = new Map<string, number[]>();
  for (const r of [s, ...(s.others ?? [])]) {
    for (const x of makerStandings(r, seasonState(r))) points.set(x.id, [...(points.get(x.id) ?? []), x.points]);
  }
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  return [...points].sort(([a, x], [b, y]) => mean(y) - mean(x) || (a < b ? -1 : 1)).map(([make]) => make);
}

export interface MakerStanding extends Standing {
  /** The best driver of this make in the drivers' championship. */
  driver: string;
}

/** The table after the finished events. Each standing's id is the make. */
export function makerStandings(s: SeasonRecord, st: SeasonState): MakerStanding[] {
  const make = new Map(s.drivers.map((d) => [d.id, makeOf(s, d.team)]));
  const makes = [...new Set(make.values())].sort();
  const results = new Map(makes.map((m) => [m, [] as { points: number; place: number }[][]]));
  st.events.forEach((e, i) => {
    if (!e.classification) return;
    for (const m of makes) {
      const best = e.classification.filter((c) => makeOf(s, teamAt(s, c.driverId, i)) === m).slice(0, CARS_THAT_COUNT);
      results.get(m)!.push(best.map((c) => ({ points: c.points, place: c.position })));
    }
  });
  return rank(makes, results, makes).map((x) => ({ ...x, driver: st.drivers.find((d) => make.get(d.id) === x.id)!.id }));
}
