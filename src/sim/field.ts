/**
 * The field: teams and drivers (data/teams.json), AI pre-race
 * calls, and grid draws. Seeded, like everything else in the sim.
 */
import teamsJson from '../../data/teams.json';
import { createRng } from './rng';
import { usualTyres, type TrackConditions } from './weather';
import type { AggressionCall, DriverDef, Entry, FreeAgentDef, JokerPlan, RaceCalls, StartCall, TeamDef } from './types';

const data = teamsJson as unknown as { teams: TeamDef[]; drivers: DriverDef[]; freeAgents: FreeAgentDef[] };
export const TEAMS: TeamDef[] = data.teams;
/** Every driver with a seat. Races and seasons are drawn from these. */
export const DRIVERS: DriverDef[] = data.drivers;
/** Drivers without a team. They don't race yet: the driver market will sign them. */
export const FREE_AGENTS: FreeAgentDef[] = data.freeAgents;

export function teamOf(driver: DriverDef): TeamDef | undefined {
  return TEAMS.find((t) => t.id === driver.team);
}

/**
 * AI pre-race calls from personality: hot-heads go early on the joker, drive
 * elbows-out and go for big launches; cool heads wait and keep it clean.
 * Tyres follow the weather. On a damp track the best choice depends on how much
 * of the lap is dirt, and teams misjudge that a little, so a close call splits the grid.
 */
export function aiCalls(driver: DriverDef, rng: () => number, on: TrackConditions = { weather: 'dry', dirt: 0 }): RaceCalls {
  const r = driver.ratings;
  const w: [JokerPlan, number][] = [
    ['early', 0.15 + (r.aggression / 100) * 0.35],
    ['mid', 0.3],
    ['late', 0.1 + (r.consistency / 100) * 0.3],
    ['reactive', 0.1 + (r.racecraft / 100) * 0.4],
  ];
  const total = w.reduce((a, [, v]) => a + v, 0);
  let x = rng() * total;
  let joker: JokerPlan = 'mid';
  for (const [plan, v] of w) {
    if ((x -= v) <= 0) {
      joker = plan;
      break;
    }
  }
  const aggr = r.aggression + (rng() - 0.5) * 20;
  const aggression: AggressionCall = aggr > 78 ? 'elbows' : aggr < 58 ? 'clean' : 'balanced';
  const st = r.starts + (rng() - 0.5) * 20;
  const start: StartCall = st > 84 ? 'big' : st < 66 ? 'safe' : 'normal';
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  const setup = {
    surfaceBias: Math.round(clamp((r.tarmac - r.gravel) / 25 + (rng() - 0.5) * 0.4) * 10) / 10,
    suspension: Math.round(clamp((75 - r.jumps) / -25 + (rng() - 0.5) * 0.6) * 10) / 10,
  };
  const misjudged = on.weather === 'damp' ? (rng() + rng() - 1) * 0.15 : 0;
  return { joker, aggression, start, setup, tyres: usualTyres(on.weather, on.dirt + misjudged) };
}

/** Sensible defaults (what management mode starts from). */
export function defaultCalls(): RaceCalls {
  return { joker: 'mid', aggression: 'balanced', start: 'normal', setup: { surfaceBias: 0, suspension: 0 }, tyres: 'dry' };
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
export function drawGrid(drivers: DriverDef[], seed: number, on?: TrackConditions): Entry[] {
  const rng = createRng(seed ^ 0x9e3779b9);
  const order = [...drivers];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.map((driver) => ({ driver, calls: aiCalls(driver, rng, on) }));
}
