/** From a planned race to a RaceSpec, and running a spec without watching it. */
import type { RaceOutcome, RaceSpec, Weather } from '../contracts/raceSpec';
import { setupFromSpec } from '../contracts/raceSpec';
import { aiCalls, DRIVERS } from '../sim/field';
import { KNOBS } from '../sim/knobs';
import { initPhysics } from '../sim/physics';
import { createSimContext, simulateRace, type SimContext } from '../sim/raceSim';
import { createRng } from '../sim/rng';
import type { DriverDef, RaceCalls } from '../sim/types';
import { Track } from '../track/track';
import { trackDef } from '../track/tracks';
import { conditionsAt } from './conditions';
import { seedName } from './driverIds';
import type { RacePlan } from './format';
import { seedFrom } from './seeds';

export interface SpecOptions {
  seasonSeed: number;
  trackId: string;
  weather: Weather;
  eventName?: string;
  /** The player's calls by driver id. Everyone else gets AI calls. */
  calls?: Record<string, RaceCalls>;
  /** What each team's oil partner does to its failures, by team id. Leave out for none. */
  engineRisk?: Record<string, number>;
  /** One-off livery ids by driver id. */
  liveries?: Record<string, string>;
  /** Car ids of the teams that have changed manufacturer, by team id. */
  cars?: Record<string, string>;
  focusDriverIds?: string[];
  returnUrl: string;
  /** Defaults to the game's field. */
  drivers?: DriverDef[];
}

export function buildSpec(race: RacePlan, o: SpecOptions): RaceSpec {
  if (!race.grid) throw new Error(`${race.id}: the grid isn't known yet`);
  const drivers = o.drivers ?? DRIVERS;
  const on = conditionsAt(o.trackId, o.weather);
  return {
    id: race.id,
    trackId: o.trackId,
    seed: seedFrom(o.seasonSeed, race.id),
    laps: race.laps,
    entries: race.grid.map((id) => {
      const driver = drivers.find((d) => d.id === id);
      if (!driver) throw new Error(`${race.id}: unknown driver "${id}"`);
      // A generator per driver: one driver's calls never change what the others pick.
      const calls = o.calls?.[id] ?? aiCalls(driver, createRng(seedFrom(o.seasonSeed, `${race.id}/calls/${seedName(id)}`)), on);
      const livery = o.liveries?.[id];
      const car = o.cars?.[driver.team];
      const engineRisk = o.engineRisk?.[driver.team] ?? 1;
      return { driver, calls, ...(engineRisk === 1 ? {} : { engineRisk }), ...(livery ? { livery } : {}), ...(car ? { car } : {}) };
    }),
    weather: o.weather,
    round: race.round === 'quarter' ? 'semi' : race.round,
    raceName: race.name,
    eventName: o.eventName,
    focusDriverIds: (o.focusDriverIds ?? []).filter((id) => race.grid!.includes(id)),
    returnUrl: o.returnUrl,
  };
}

const contexts = new Map<string, SimContext>();

/** Simulate a race without showing it. The result is what the broadcast would have shown. */
export async function runSpec(spec: RaceSpec): Promise<RaceOutcome> {
  await initPhysics();
  let ctx = contexts.get(spec.trackId);
  if (!ctx) contexts.set(spec.trackId, (ctx = createSimContext(new Track(trackDef(spec.trackId)))));
  const { results } = simulateRace(ctx, setupFromSpec(spec), KNOBS, { frames: false });
  // The contract wants entry order; the sim returns finishing order.
  return { specId: spec.id, results: [...results].sort((a, b) => a.car - b.car), skipped: true };
}
