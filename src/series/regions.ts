/** The regional championships, from config/regions.json: which teams and tracks belong to each region. */
import regionsJson from '../../config/regions.json';
import { FORMAT, type FormatConfig } from './config';
import { shuffled } from './seeds';

export interface Region {
  id: string;
  name: string;
  /** A season visits each track at most once. With more tracks than rounds, some sit out (seasonTracks). */
  tracks: string[];
  teams: string[];
}

export const REGIONS: Region[] = regionsJson.regions;

export function regionById(id: string): Region {
  const region = REGIONS.find((r) => r.id === id);
  if (!region) throw new Error(`unknown region "${id}"`);
  return region;
}

export function regionOfTeam(teamId: string): Region {
  const region = REGIONS.find((r) => r.teams.includes(teamId));
  if (!region) throw new Error(`team "${teamId}" has no region`);
  return region;
}

/** Rounds in a season of this region. Seasons from before the rotation use today's number. */
export const roundsIn = (region: Region, format: FormatConfig = FORMAT): number =>
  Math.min(region.tracks.length, format.regional?.rounds ?? FORMAT.regional!.rounds!);

/**
 * The tracks a season visits. Those that weren't in the region's last season go
 * first, so a track never sits out twice running and a new one is raced straight
 * away. The other places are drawn.
 */
export function seasonTracks(tracks: string[], rounds: number, lastTracks: string[], rng: () => number): string[] {
  if (tracks.length <= rounds) return tracks;
  const raced = (id: string) => lastTracks.includes(id);
  const picked = [...shuffled(tracks.filter((id) => !raced(id)), rng), ...shuffled(tracks.filter(raced), rng)].slice(0, rounds);
  return tracks.filter((id) => picked.includes(id));
}
