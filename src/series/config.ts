/** The event format and points tables, from config/format.json and config/points.json. */
import type { Weather } from '../contracts/raceSpec';
import formatJson from '../../config/format.json';
import pointsJson from '../../config/points.json';

/**
 * How a heat round's grids are set:
 * - draw: at random
 * - reverse: new opponents, and the start positions of the round before turned round
 * - championship: championship order, with a random draw for everyone without points
 * - event: event points so far
 */
export type HeatGrid = 'draw' | 'reverse' | 'championship' | 'event';

export interface FormatConfig {
  /**
   * Cars per event (drawn between min and max), and how many get in on season points.
   * The player may bring their own team up to `playerMinimum` cars at an event. In the draw for the other
   * places of a regional season, a car of the richest team is `richest` times as likely to get in as one
   * of the poorest. Missing in older saved seasons, which use today's.
   */
  entry: { min: number; max: number; automatic: number; playerMinimum: number; richest?: number };
  /** Everyone races once per round, in as few races as `maxRaceSize` allows. */
  heats: {
    rounds: number;
    maxRaceSize: number;
    laps: number;
    /** How each round's grids are set. Missing in older saved seasons, which keep the grids they started with. */
    grids?: HeatGrid[];
  };
  /** The top races x size on event points get in. `advance` is per race. */
  quarters: { races: number; size: number; advance: number; laps: number };
  /** `advance` is how many go straight to the final from each semi. */
  semis: { races: number; advance: number; laps: number };
  /** The next `fromEachSemi` finishers of every semi, plus the `fromPoints` best on event points not yet through. */
  lastChance: { fromEachSemi: number; fromPoints: number; advance: number; laps: number };
  final: { laps: number };
  /**
   * Number of events, and how likely each kind of weather is (relative weights).
   * The `desert` tracks have their own weights, as rain is rare there. Missing in older saved seasons.
   */
  season: {
    events: number;
    weather: Record<Weather, number>;
    desert?: { tracks: string[]; weather: Record<Weather, number> };
  };
  /**
   * Cars at every event of a regional season, and its number of rounds. In a region with more tracks
   * than rounds, the rest sit the season out. Missing in older saved seasons (`rounds` also in newer ones).
   */
  regional?: { entry: number; rounds?: number };
  /** The World Championship: how many drivers go through from each region. Missing in older saved seasons. */
  world?: { perRegion: number };
  /** How likely a team that has one-off liveries is to run one at an event. Missing in older saved seasons. */
  oneOffLiveries?: { chance: number };
}

export interface PointsTable {
  byPosition: number[];
  /** Whether a retired car keeps the points for its classified position. */
  dnfScores: boolean;
}

/** Championship points by place in the event. */
export interface ChampionshipPoints {
  byPosition: number[];
  /** The final's finishing order decides this many places. Everyone else is placed on event points. */
  fromFinal: number;
}

/** Seasons started before every race gave event points: only the heats did, and the semis and final gave championship points. */
export interface OldPointsConfig {
  heat: PointsTable;
  championship: { semi: PointsTable; final: PointsTable };
}

export interface PointsConfig {
  /** Event points, for each kind of race. */
  heat: PointsTable;
  quarter: PointsTable;
  semi: PointsTable;
  lastChance: PointsTable;
  final: PointsTable;
  championship: ChampionshipPoints;
}

/** What a season can hold: it keeps the points it started with. */
export type SeasonPoints = PointsConfig | OldPointsConfig;

/** Whether every race gives event points. */
export const everyRaceScores = (p: SeasonPoints): p is PointsConfig => 'byPosition' in p.championship;

export const FORMAT: FormatConfig = formatJson as FormatConfig;
export const POINTS: PointsConfig = pointsJson;

export function pointsFor(table: PointsTable, position: number, dnf: boolean): number {
  if (dnf && !table.dnfScores) return 0;
  return table.byPosition[position - 1] ?? 0;
}
