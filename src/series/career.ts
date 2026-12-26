/** From one season to the next: when a season can be followed by another, and what is left of it. */
import { FREE_AGENTS } from '../sim/field';
import { newMidSeason } from './midSeason';
import { openingMoney } from './money';
import { joinOthers } from './others';
import { regionById, regionOfTeam } from './regions';
import { createSeason, playerDrivers, seasonDriver, seasonState, seasonTeam, type PastSeason, type SeasonRecord } from './season';
import { seedFrom } from './seeds';
import type { FreeAgentDef, RaceCalls } from '../sim/types';
import { runOffSeason, settled } from './offSeason';
import { everyone, winterAfter } from './winter';

/** Which season of its career this is, from 1. */
export const yearOf = (s: SeasonRecord): number => s.year ?? 1;

/** A regional season whose World Championship is over: the next one can start. */
export const isComplete = (s: SeasonRecord): boolean => s.region !== undefined && !!s.others && !!s.world && seasonState(s.world).current === null;

/** What stays of a finished season. Names are kept because drivers retire. */
export function summary(s: SeasonRecord): PastSeason {
  const champion = (r: SeasonRecord) => {
    const { name, team } = seasonDriver(r, seasonState(r).drivers[0].id);
    return { driver: name, team };
  };
  const teams = seasonState(s).teams;
  const mine = teams.find((t) => t.id === s.teamId);
  return {
    year: yearOf(s),
    regions: [s, ...s.others!].map((r) => ({ region: r.region!, ...champion(r), teams: seasonState(r).teams[0].id })),
    world: champion(s.world!),
    ...(mine ? { mine: { team: mine.id, region: s.region!, position: mine.position, points: mine.points } } : {}),
  };
}

/** The tracks each region has just raced on. Those that sat out come first next time. */
export const tracksRaced = (s: SeasonRecord): Record<string, string[]> =>
  Object.fromEntries([s, ...(s.others ?? [])].map((r) => [r.region!, r.calendar.map((c) => c.trackId)]));

/** Seasons from before free agents have today's. */
function allFreeAgents(s: SeasonRecord): FreeAgentDef[] {
  if (s.freeAgents) return s.freeAgents;
  const driving = new Set(everyone(s).map((d) => d.id));
  return FREE_AGENTS.filter((d) => !driving.has(d.id));
}

/** Give a season from before money, or from before oil partners, what it would have started with. */
export function withMoney(s: SeasonRecord): SeasonRecord {
  if (s.region === undefined || s.oil) return s;
  const all = [...everyone(s), ...allFreeAgents(s)];
  const add = (r: SeasonRecord): SeasonRecord => ({ ...openingMoney(r.teams, r.drivers, all, r.seed, yearOf(s)), ...r });
  return { ...add(s), ...(s.others ? { others: s.others.map(add) } : {}) };
}

/** Give a season from before teams could change manufacturer a deal for every team. An off-season under way starts again, as that comes first now. */
export function withMakers(s: SeasonRecord): SeasonRecord {
  if (s.region === undefined || s.makers) return s;
  const add = (r: SeasonRecord): SeasonRecord => {
    const { makers, cars } = openingMoney(r.teams, r.drivers, r.drivers, r.seed, yearOf(s));
    return { ...r, makers, cars };
  };
  return { ...add(s), ...(s.others ? { others: s.others.map(add) } : {}), ...(s.offSeason ? { offSeason: { ...s.offSeason, steps: [] } } : {}) };
}

/** Give a season from before mid-season changes what those need. They start with its next round. An off-season under way starts again, as others are free now. */
export function withMidSeason(s: SeasonRecord): SeasonRecord {
  if (s.region === undefined || s.midSeason) return s;
  const free = allFreeAgents(s);
  const add = (r: SeasonRecord): SeasonRecord => ({ ...r, ...(s.year ? { year: s.year } : {}), freeAgents: free.filter((d) => d.region === r.region), midSeason: newMidSeason() });
  return { ...add(s), ...(s.others ? { others: s.others.map(add) } : {}), ...(s.offSeason ? { offSeason: { ...s.offSeason, steps: [] } } : {}) };
}

/**
 * The season after this one, for this team or for another. A spectator (null) stays in the same region.
 * What the player hasn't decided in the off-season is decided for them.
 */
export function nextSeason(s: SeasonRecord, teamId: string | null): SeasonRecord {
  if (!isComplete(s)) throw new Error('the season is not over yet');
  if (teamId !== null) seasonTeam(s, teamId);
  const winter = winterAfter(s);
  const { drivers, freeAgents, market, transfers, swaps } = settled(runOffSeason(s, winter, teamId));
  const last = tracksRaced(s);
  const region = teamId === null ? regionById(s.region!) : regionOfTeam(teamId);
  const next = createSeason({ seed: seedFrom(s.seed, 'next season'), teamId, region: region.id, lastTracks: last[region.id], drivers, market, freeAgents });
  next.year = yearOf(s) + 1;
  joinOthers(next, last, drivers, market, freeAgents);
  next.transfers = transfers;
  next.swaps = swaps;
  next.gone = winter.gone;
  next.past = [...(s.past ?? []), summary(s)];
  // The player's calls start from what they last used, for the drivers who are still there.
  const calls: Record<string, RaceCalls> = {};
  for (const used of [...Object.values(s.calls), ...Object.values(s.world!.calls)]) Object.assign(calls, used);
  const mine = playerDrivers(next).filter((id) => calls[id]);
  if (mine.length) next.calls['last season'] = structuredClone(Object.fromEntries(mine.map((id) => [id, calls[id]])));
  return next;
}
