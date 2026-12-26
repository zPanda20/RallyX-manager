/**
 * The World Championship. When all three regions have run their seasons, the best
 * drivers of each meet for one round per region, starting again from zero points.
 * It is a SeasonRecord of its own, kept in the player's season as `world`, so its
 * standings never mix with a region's.
 */
import type { RaceCalls } from '../sim/types';
import { createRng } from '../sim/rng';
import { FORMAT } from './config';
import { createSeason, drawCalendar, playerDrivers, racing, seasonState, type SeasonRecord } from './season';
import { seedFrom, shuffled } from './seeds';

/** Drivers who go through from each region. Seasons from before the World Championship use today's number. */
export const placesPerRegion = (s: SeasonRecord): number => (s.format.world ?? FORMAT.world!).perRegion;

/** Who goes through, region by region, or null until every region has finished. */
export function qualifiers(s: SeasonRecord): { region: string; drivers: string[] }[] | null {
  if (s.region === undefined || !s.others) return null;
  const out: { region: string; drivers: string[] }[] = [];
  for (const r of [s, ...s.others]) {
    const st = seasonState(r);
    if (st.current !== null) return null;
    // Whoever has lost their seat stays at home.
    const field = new Set(racing(r).map((d) => d.id));
    out.push({ region: r.region!, drivers: st.drivers.filter((d) => field.has(d.id)).slice(0, placesPerRegion(s)).map((d) => d.id) });
  }
  return out;
}

/** Start the World Championship. Everyone who qualified races in every round. */
export function startWorld(s: SeasonRecord): SeasonRecord {
  if (s.world) return s.world;
  const through = qualifiers(s);
  if (!through) throw new Error('the regions have not finished yet');
  const ids = new Set(through.flatMap((q) => q.drivers));
  const regions = [s, ...s.others!];
  const seed = seedFrom(s.seed, 'world');
  const rng = createRng(seedFrom(seed, 'tracks'));
  // Only tracks the region raced on: the ones sitting out sit this out too.
  const tracks = regions.map((r) => shuffled(r.calendar.map((c) => c.trackId), rng)[0]);
  const format = {
    ...s.format,
    entry: { ...s.format.entry, min: ids.size, max: ids.size, automatic: ids.size },
    season: { ...s.format.season, events: tracks.length },
  };
  const world = createSeason({
    seed,
    teamId: s.teamId,
    calendar: drawCalendar(seed, format, tracks),
    drivers: regions.flatMap((r) => r.drivers).filter((d) => ids.has(d.id)),
    teams: regions.flatMap((r) => r.teams),
    format,
    points: s.points,
  });
  world.level = 'world';
  world.cars = Object.assign({}, ...regions.map((r) => r.cars));
  // The player's calls start from what they last used in the regional season.
  const last: Record<string, RaceCalls> = {};
  for (const calls of Object.values(s.calls)) Object.assign(last, calls);
  const mine = playerDrivers(world).filter((id) => last[id]);
  if (mine.length) world.calls.regional = structuredClone(Object.fromEntries(mine.map((id) => [id, last[id]])));
  s.world = world;
  return world;
}
