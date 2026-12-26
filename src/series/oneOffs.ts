/**
 * One-off liveries: now and then one of a team's cars runs a special design for
 * a whole event. Only teams with entries marked "oneOff" in liveries.json have
 * them, and only their own cars wear them. Looks only: it never changes a race.
 * The player picks for their own team (wearLivery in season.ts); the rest are drawn here.
 */
import liveryFile from '../../liveries/liveries.json';
import { createRng } from '../sim/rng';
import type { DriverDef } from '../sim/types';
import { seedFrom } from './seeds';

/** Livery ids by team, read from the JSON because liveries.ts needs a browser. */
const ONE_OFFS = new Map<string, string[]>();
for (const l of liveryFile.liveries as { id: string; team?: string; oneOff?: boolean }[]) {
  if (l.oneOff && l.team) ONE_OFFS.set(l.team, [...(ONE_OFFS.get(l.team) ?? []), l.id]);
}

/** A team's one-off livery ids. Most teams have none. */
export const oneOffsOf = (team: string): string[] => ONE_OFFS.get(team) ?? [];

/** Livery id by driver id for one event, from its entry list. The same seed and entries always give the same pick. */
export function drawOneOffs(seed: number, eventId: string, entered: string[], drivers: DriverDef[], chance: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [team, liveries] of ONE_OFFS) {
    const cars = drivers.filter((d) => d.team === team && entered.includes(d.id));
    // A generator per team, apart from every other draw: adding liveries never changes the racing.
    const rng = createRng(seedFrom(seed, `${eventId}/one-off/${team}`));
    if (rng() >= chance || !cars.length) continue;
    const car = cars[Math.floor(rng() * cars.length)];
    out[car.id] = liveries[Math.floor(rng() * liveries.length)];
  }
  return out;
}
