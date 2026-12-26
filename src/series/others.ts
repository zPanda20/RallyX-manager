/**
 * The other regions. Their seasons run alongside the player's, round for round:
 * a round's races can be run as soon as the player's season reaches that round.
 * Each one is an ordinary SeasonRecord without a player, except that a finished
 * event keeps only its classification, or a save would grow three times as big.
 */
import type { RaceOutcome, RaceSpec } from '../contracts/raceSpec';
import { REGIONS } from './regions';
import type { DriverDef, FreeAgentDef } from '../sim/types';
import type { Money } from './money';
import { applyOutcome, createSeason, findRace, seasonState, specFor, type SeasonRecord } from './season';
import { seedFrom } from './seeds';

/**
 * Start the other regions' seasons if this is a regional season that doesn't have them yet. True if it did.
 * `lastTracks` has the tracks of each region's last season, by region id. `drivers` defaults to the game's,
 * and `market` and `freeAgents` have the rest of a season that follows another.
 */
export function joinOthers(s: SeasonRecord, lastTracks: Record<string, string[]> = {}, drivers?: DriverDef[], market?: Money, freeAgents?: FreeAgentDef[]): boolean {
  if (s.region === undefined || s.others) return false;
  s.others = REGIONS.filter((r) => r.id !== s.region).map((r) =>
    createSeason({ seed: seedFrom(s.seed, r.id), teamId: null, region: r.id, lastTracks: lastTracks[r.id], drivers, market, freeAgents, format: s.format, points: s.points }));
  if (s.year) for (const r of s.others) r.year = s.year;
  return true;
}

/** Where another region is: the round its next races belong to, or null when it has caught up with the player. */
export function roundUnderWay(s: SeasonRecord, other: SeasonRecord): { index: number; done: number; races: number } | null {
  const st = seasonState(other);
  if (st.current === null || st.current >= s.events.length) return null;
  const races = st.events[st.current].stages.flatMap((x) => x.races);
  return { index: st.current, done: races.filter((r) => r.result).length, races: races.length };
}

/** Every race of the other regions that can be run now. They don't depend on each other. */
export function otherRaces(s: SeasonRecord): RaceSpec[] {
  return (s.others ?? []).flatMap((other) => {
    const round = roundUnderWay(s, other);
    if (!round) return [];
    const stage = seasonState(other).events[round.index].stages.find((x) => !x.done)!;
    return stage.races.filter((r) => !r.result).map((r) => specFor(other, r.id, './'));
  });
}

/** Put the outcome of one of otherRaces() into its season. True if that finished a round. */
export function applyOtherOutcome(s: SeasonRecord, outcome: RaceOutcome): boolean {
  for (const other of s.others ?? []) {
    const found = findRace(other, outcome.specId);
    if (!found) continue;
    if (!applyOutcome(other, outcome)) return false;
    const { classification } = seasonState(other).events[found.event];
    if (!classification) return false;
    const { id, seeding, scorers, gridSlots } = other.events[found.event];
    other.events[found.event] = { id, seeding, scorers, gridSlots, results: {}, final: classification };
    return true;
  }
  return false;
}
