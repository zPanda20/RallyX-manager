/** The regional championships, from config/regions.json: which teams and tracks belong to each region. */
import regionsJson from '../../config/regions.json';

export interface Region {
  id: string;
  name: string;
  /** The region's rounds: a season visits each track once. */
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
