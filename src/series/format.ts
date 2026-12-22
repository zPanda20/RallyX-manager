/**
 * The event format engine: heats, Last Chance Race, semi-finals, final.
 *
 * An event is an EventRecord (who takes part, in what seeding order, plus the
 * results so far). Everything else (grids, rankings, who goes through, the
 * next race) is worked out from it by eventState(), so there is no second copy
 * of the truth to save or to get out of step. No UI and no simulation here.
 */
import type { RaceRound } from '../contracts/raceSpec';
import type { CarResult } from '../sim/types';
import { pointsFor, type FormatConfig, type PointsConfig } from './config';

/** One driver's result in one race. The compact form that gets saved. */
export interface RaceRow {
  driverId: string;
  position: number;
  dnf: boolean;
  /** Race time including penalties (s); null after a retirement. */
  time: number | null;
  penalty: number;
  bestLap: number | null;
  jokerLap: number | null;
}

export interface EventRecord {
  /** Unique in the season, e.g. "s1-e3". Race ids start with it. */
  id: string;
  /** Driver ids, top seed first (championship order, or a draw for the first event). */
  seeding: string[];
  /** Finished races by race id, in finishing order. */
  results: Record<string, RaceRow[]>;
}

export interface RacePlan {
  id: string;
  round: RaceRound;
  /** "Heat 2 · Race 1", "Semi-final 1", "Final"... */
  name: string;
  laps: number;
  /** Number of cars, known before the grid is. */
  size: number;
  /** Driver ids, pole first. Null until the races that decide it are done. */
  grid: string[] | null;
  result: RaceRow[] | null;
}

export interface Stage {
  /** "heat1", "heat2", "lcr", "semi", "final". */
  key: string;
  name: string;
  round: RaceRound;
  races: RacePlan[];
  done: boolean;
}

export interface HeatStanding {
  driverId: string;
  rank: number;
  points: number;
  /** Per heat round: the result, or null if not raced yet. */
  rounds: ({ position: number; dnf: boolean; points: number } | null)[];
  bestLap: number | null;
}

/** How far a driver got. */
export type Reached = 'heats' | 'lcr' | 'semi' | 'final';

export interface Classified {
  driverId: string;
  position: number;
  reached: Reached;
  /** Championship points from this event. */
  points: number;
}

export interface EventState {
  shape: EventShape;
  stages: Stage[];
  /** Ranking over the heats run so far (seeding order before the first one). */
  heatRanking: HeatStanding[];
  /** The next race to run, or null when the event is over. */
  nextRace: RacePlan | null;
  /** Full event result, once the final is done. */
  classification: Classified[] | null;
}

/** Race sizes and cut lines for a given field size. */
export interface EventShape {
  field: number;
  heatRaces: number[];
  /** Ranks 1..direct go straight to the semis. */
  direct: number;
  /** Cars in the Last Chance Race; 0 when there isn't one. */
  lcrSize: number;
  lcrAdvance: number;
  /** Drivers out after the heats. */
  outAfterHeats: number;
  semiRaces: number[];
  semiAdvance: number;
  finalSize: number;
}

/** Split n cars over k races as evenly as possible, bigger races first. */
function evenSizes(n: number, k: number): number[] {
  return Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0));
}

export function eventShape(f: FormatConfig, field: number): EventShape {
  if (field < f.semis.races * 2) throw new Error(`a field of ${field} is too small for ${f.semis.races} semi-finals`);
  const heats = Math.max(1, Math.round(field / f.heats.raceSize), Math.ceil(field / f.heats.maxRaceSize));
  // A field that fits in the semis goes straight there: a Last Chance Race nobody can lose is no race.
  const semiPlaces = f.semis.directQualifiers + f.lastChance.advance;
  const lcr = field > semiPlaces;
  const direct = lcr ? f.semis.directQualifiers : field;
  const lcrSize = lcr ? Math.min(f.lastChance.size, field - direct) : 0;
  const lcrAdvance = lcr ? Math.min(f.lastChance.advance, lcrSize) : 0;
  const semiRaces = evenSizes(direct + lcrAdvance, f.semis.races);
  return {
    field,
    heatRaces: evenSizes(field, heats),
    direct,
    lcrSize,
    lcrAdvance,
    outAfterHeats: field - direct - lcrSize,
    semiRaces,
    semiAdvance: f.semis.advance,
    finalSize: semiRaces.reduce((a, n) => a + Math.min(n, f.semis.advance), 0),
  };
}

/**
 * Deal a ranked list into k races in a snake (1-2-3-4, then 4-3-2-1...), so the
 * races are equally strong. Each race comes out in ranking order: its grid.
 */
export function snake(ranked: string[], k: number): string[][] {
  const races: string[][] = Array.from({ length: k }, () => []);
  ranked.forEach((id, i) => {
    const row = Math.floor(i / k);
    const col = i % k;
    // The last row can be short; deal it forwards so the bigger races come first, as in evenSizes().
    const short = (row + 1) * k > ranked.length;
    races[row % 2 === 0 || short ? col : k - 1 - col].push(id);
  });
  return races;
}

/**
 * Heat ranking. Ties on points are split by the best finishes, then the most
 * recent round, then the fastest lap, then the seeding.
 */
function rankHeats(ev: EventRecord, rounds: RacePlan[][], points: PointsConfig): HeatStanding[] {
  const seed = new Map(ev.seeding.map((id, i) => [id, i]));
  const table = new Map<string, HeatStanding>(
    ev.seeding.map((id) => [id, { driverId: id, rank: 0, points: 0, rounds: rounds.map(() => null), bestLap: null }]),
  );
  rounds.forEach((races, r) => {
    for (const row of races.flatMap((race) => race.result ?? [])) {
      const s = table.get(row.driverId)!;
      const p = pointsFor(points.heat, row.position, row.dnf);
      s.rounds[r] = { position: row.position, dnf: row.dnf, points: p };
      s.points += p;
      if (row.bestLap !== null) s.bestLap = Math.min(s.bestLap ?? Infinity, row.bestLap);
    }
  });
  const place = (r: HeatStanding['rounds'][number]) => (r === null ? 1000 : r.dnf ? 500 + r.position : r.position);
  const compare = (a: HeatStanding, b: HeatStanding): number => {
    if (a.points !== b.points) return b.points - a.points;
    const pa = a.rounds.map(place).sort((x, y) => x - y);
    const pb = b.rounds.map(place).sort((x, y) => x - y);
    for (let i = 0; i < pa.length; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
    for (let i = a.rounds.length - 1; i >= 0; i--) {
      const d = place(a.rounds[i]) - place(b.rounds[i]);
      if (d) return d;
    }
    const la = a.bestLap ?? Infinity;
    const lb = b.bestLap ?? Infinity;
    if (la !== lb) return la - lb;
    return seed.get(a.driverId)! - seed.get(b.driverId)!;
  };
  const out = [...table.values()].sort(compare);
  out.forEach((s, i) => (s.rank = i + 1));
  return out;
}

const byPosition = (rows: RaceRow[]) => [...rows].sort((a, b) => a.position - b.position);

/** Everything about an event, worked out from its record. */
export function eventState(ev: EventRecord, format: FormatConfig, points: PointsConfig): EventState {
  const shape = eventShape(format, ev.seeding.length);
  const race = (key: string, round: RaceRound, name: string, laps: number, size: number, grid: string[] | null): RacePlan => {
    const id = `${ev.id}-${key}`;
    return { id, round, name, laps, size, grid, result: grid ? (ev.results[id] ?? null) : null };
  };
  const stage = (key: string, name: string, round: RaceRound, races: RacePlan[]): Stage => ({
    key, name, round, races, done: races.every((r) => r.result !== null),
  });
  const stages: Stage[] = [];

  // Heats: the first round is gridded by seeding, each later one by the ranking so far.
  const heatRounds: RacePlan[][] = [];
  let ranked: string[] | null = ev.seeding;
  for (let h = 1; h <= format.heats.rounds; h++) {
    const grids: string[][] | null = ranked && snake(ranked, shape.heatRaces.length);
    const st = stage(`heat${h}`, `Heat ${h}`, 'heat', shape.heatRaces.map((size, i) =>
      race(`heat${h}-r${i + 1}`, 'heat', `Heat ${h} · Race ${i + 1}`, format.heats.laps, size, grids?.[i] ?? null)));
    stages.push(st);
    heatRounds.push(st.races);
    ranked = st.done ? rankHeats(ev, heatRounds, points).map((s) => s.driverId) : null;
  }
  const heatRanking = rankHeats(ev, heatRounds, points);

  // Last Chance Race.
  let lcrRows: RaceRow[] = [];
  let semiField: string[] | null = ranked;
  if (shape.lcrSize > 0) {
    const grid = ranked && ranked.slice(shape.direct, shape.direct + shape.lcrSize);
    const st = stage('lcr', 'Last Chance Race', 'lcr', [race('lcr', 'lcr', 'Last Chance Race', format.lastChance.laps, shape.lcrSize, grid)]);
    stages.push(st);
    lcrRows = byPosition(st.races[0].result ?? []);
    semiField = ranked && st.done ? [...ranked.slice(0, shape.direct), ...lcrRows.slice(0, shape.lcrAdvance).map((r) => r.driverId)] : null;
  }

  // Semi-finals.
  const semiGrids = semiField && snake(semiField, shape.semiRaces.length);
  const semis = stage('semi', 'Semi-finals', 'semi', shape.semiRaces.map((size, i) =>
    race(`semi${i + 1}`, 'semi', `Semi-final ${i + 1}`, format.semis.laps, size, semiGrids?.[i] ?? null)));
  stages.push(semis);

  // Final: semi winners first, then the second places, and so on. The better-ranked driver goes ahead.
  const semiSeed = new Map((semiField ?? []).map((id, i) => [id, i]));
  const semiOrder = semis.done
    ? semis.races.flatMap((r) => r.result!).sort((a, b) => a.position - b.position || semiSeed.get(a.driverId)! - semiSeed.get(b.driverId)!)
    : [];
  const finalGrid = semis.done ? semiOrder.filter((r) => r.position <= shape.semiAdvance).map((r) => r.driverId) : null;
  const final = stage('final', 'Final', 'final', [race('final', 'final', 'Final', format.final.laps, shape.finalSize, finalGrid)]);
  stages.push(final);

  let classification: Classified[] | null = null;
  if (final.done) {
    const champ = new Map<string, number>();
    const score = (rows: RaceRow[], table: PointsConfig['heat']) => {
      for (const r of rows) champ.set(r.driverId, (champ.get(r.driverId) ?? 0) + pointsFor(table, r.position, r.dnf));
    };
    score(semiOrder, points.championship.semi);
    score(final.races[0].result!, points.championship.final);
    const order: [Reached, string[]][] = [
      ['final', byPosition(final.races[0].result!).map((r) => r.driverId)],
      ['semi', semiOrder.filter((r) => r.position > shape.semiAdvance).map((r) => r.driverId)],
      ['lcr', lcrRows.slice(shape.lcrAdvance).map((r) => r.driverId)],
      ['heats', ranked!.slice(shape.direct + shape.lcrSize)],
    ];
    classification = order
      .flatMap(([reached, ids]) => ids.map((driverId) => ({ driverId, reached })))
      .map((c, i) => ({ ...c, position: i + 1, points: champ.get(c.driverId) ?? 0 }));
  }

  const nextRace = stages.flatMap((s) => s.races).find((r) => r.result === null) ?? null;
  return { shape, stages, heatRanking, nextRace, classification };
}

/**
 * Turn sim results into rows, in finishing order. Goes by `car` (the entry
 * index), never by array order: the sim returns results sorted by position.
 */
export function rowsFromResults(grid: string[], results: CarResult[]): RaceRow[] {
  const rows = results.map((r) => ({
    driverId: grid[r.car],
    position: r.position,
    dnf: r.status === 'dnf',
    time: r.totalTime,
    penalty: r.penalty,
    bestLap: r.bestLap,
    jokerLap: r.jokerLap,
  }));
  return byPosition(rows);
}

/** Store a race's result in the event. Throws if it doesn't fit the race. */
export function recordResult(ev: EventRecord, race: RacePlan, rows: RaceRow[]): void {
  if (!race.grid) throw new Error(`${race.id}: the grid isn't known yet`);
  if (ev.results[race.id]) throw new Error(`${race.id}: already has a result`);
  const sorted = byPosition(rows);
  const drivers = new Set(sorted.map((r) => r.driverId));
  if (sorted.length !== race.grid.length || drivers.size !== sorted.length || !race.grid.every((id) => drivers.has(id))) {
    throw new Error(`${race.id}: the result doesn't match the grid`);
  }
  if (sorted.some((r, i) => r.position !== i + 1)) throw new Error(`${race.id}: positions must run 1 to ${sorted.length}`);
  ev.results[race.id] = sorted;
}
