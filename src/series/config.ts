/** The event format and points tables, from config/format.json and config/points.json. */
import type { Weather } from '../contracts/raceSpec';
import formatJson from '../../config/format.json';
import pointsJson from '../../config/points.json';

export interface FormatConfig {
  /** `raceSize` is the size to aim for; races grow up to `maxRaceSize` before another race is added. */
  heats: { rounds: number; raceSize: number; maxRaceSize: number; laps: number };
  lastChance: { size: number; advance: number; laps: number };
  /** `advance` is how many go through to the final from each semi. */
  semis: { races: number; directQualifiers: number; advance: number; laps: number };
  final: { laps: number };
  /** Number of events, and how likely each kind of weather is (relative weights). */
  season: { events: number; weather: Record<Weather, number> };
}

export interface PointsTable {
  byPosition: number[];
  /** Whether a retired car keeps the points for its classified position. */
  dnfScores: boolean;
}

export interface PointsConfig {
  heat: PointsTable;
  championship: { semi: PointsTable; final: PointsTable };
}

export const FORMAT: FormatConfig = formatJson;
export const POINTS: PointsConfig = pointsJson;

export function pointsFor(table: PointsTable, position: number, dnf: boolean): number {
  if (dnf && !table.dnfScores) return 0;
  return table.byPosition[position - 1] ?? 0;
}
