/**
 * The field: placeholder teams and drivers (data/teams.json), AI pre-race
 * calls, and grid draws. Seeded, like everything else in the sim.
 */
import teamsJson from '../../data/teams.json';
import { createRng } from './rng';
import type { DriverDef, Entry, JokerPlan, RaceCalls, TeamDef } from './types';

const data = teamsJson as unknown as { teams: TeamDef[]; drivers: DriverDef[] };
export const TEAMS: TeamDef[] = data.teams;
export const DRIVERS: DriverDef[] = data.drivers;

export function teamOf(driver: DriverDef): TeamDef | undefined {
  return TEAMS.find((t) => t.id === driver.team);
}

/** AI joker plan from personality: hot-heads go early, cool heads wait. */
export function aiCalls(driver: DriverDef, rng: () => number): RaceCalls {
  const r = driver.ratings;
  const w: [JokerPlan, number][] = [
    ['early', 0.15 + (r.aggression / 100) * 0.35],
    ['mid', 0.3],
    ['late', 0.1 + (r.consistency / 100) * 0.3],
    ['reactive', 0.1 + (r.racecraft / 100) * 0.4],
  ];
  const total = w.reduce((a, [, v]) => a + v, 0);
  let x = rng() * total;
  for (const [plan, v] of w) {
    if ((x -= v) <= 0) return { joker: plan };
  }
  return { joker: 'mid' };
}

/**
 * A seeded selection of drivers for one race (until the event format picks
 * heats from rankings in milestone 5).
 */
export function pickField(drivers: DriverDef[], count: number, seed: number): DriverDef[] {
  const rng = createRng(seed ^ 0x5bd1e995);
  const pool = [...drivers];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}

/** A grid of the given drivers in a seeded random order, with AI calls. */
export function drawGrid(drivers: DriverDef[], seed: number): Entry[] {
  const rng = createRng(seed ^ 0x9e3779b9);
  const order = [...drivers];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.map((driver) => ({ driver, calls: aiCalls(driver, rng) }));
}
