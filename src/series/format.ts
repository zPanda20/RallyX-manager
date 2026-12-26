/**
 * The event format engine: heats, quarter-finals, semi-finals, Last
 * Chance Qualifier, final.
 *
 * An event is an EventRecord (who takes part, in what seeding order, plus the
 * results so far). Everything else (grids, rankings, who goes through, the
 * next race) is worked out from it by eventState(), so there is no second copy
 * of the truth to save or to get out of step. No UI and no simulation here.
 */
import type { RaceRound } from '../contracts/raceSpec';
import type { CarResult } from '../sim/types';
import { createRng } from '../sim/rng';
import { everyRaceScores, pointsFor, type FormatConfig, type HeatGrid, type PointsTable, type SeasonPoints } from './config';
import { seedFrom, shuffled } from './seeds';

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

/** The contract has no round for quarter-finals yet; buildSpec() sends them as semis (docs/requests/series.md). */
export type StageRound = Exclude<RaceRound, 'exhibition'> | 'quarter';

export interface EventRecord {
  /** Unique in the season, e.g. "s1-e3". Race ids start with it. */
  id: string;
  /** Driver ids, top seed first (championship order, or a draw for the first event). */
  seeding: string[];
  /** How many of them, from the top, have championship points. Missing in events saved before heat 3 used it. */
  scorers?: number;
  /** Grid boxes at the track, which cap the race sizes. */
  gridSlots: number;
  /** Finished races by race id, in finishing order. */
  results: Record<string, RaceRow[]>;
  /** One-off liveries by driver id. Missing in seasons saved before they existed. */
  liveries?: Record<string, string>;
  /** Hits that could matter to the teams: hard enough to rule a driver out, or between teammates (midSeason.ts). */
  crashes?: { drivers: string[]; speed: number }[];
  /** A finished event kept as its classification only, to save space. Its `results` are gone. */
  final?: Classified[];
}

export interface RacePlan {
  id: string;
  round: StageRound;
  /** "Heat 2 · Race 1", "Quarter-final 3", "Final"... */
  name: string;
  laps: number;
  /** Number of cars, known before the grid is. */
  size: number;
  /** Driver ids, pole first. Null until the races that decide it are done. */
  grid: string[] | null;
  result: RaceRow[] | null;
}

export interface Stage {
  /** "heat1" to "heat4", "quarter", "semi", "lcq", "final". */
  key: string;
  name: string;
  round: StageRound;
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

export type Knockout = 'quarter' | 'semi' | 'lcq' | 'final';

/** Event points from every race so far. */
export interface EventStanding {
  driverId: string;
  rank: number;
  points: number;
  heats: number;
  /** Points per knockout race, for the ones this driver has finished. */
  knockouts: Partial<Record<Knockout, number>>;
}

/** How far a driver got. */
export type Reached = 'heats' | 'quarter' | 'semi' | 'lcq' | 'final';

export interface Classified {
  driverId: string;
  position: number;
  reached: Reached;
  /** Championship points from this event. */
  points: number;
  /** Missing in seasons where only the heats gave event points. */
  eventPoints?: number;
}

export interface EventState {
  shape: EventShape;
  stages: Stage[];
  /** Ranking over the heats run so far (seeding order before the first one). */
  heatRanking: HeatStanding[];
  /** Ranking over every race run so far. Null in seasons where only the heats gave event points. */
  eventRanking: EventStanding[] | null;
  /** The next race to run, or null when the event is over. */
  nextRace: RacePlan | null;
  /** Full event result, once the final is done. */
  classification: Classified[] | null;
}

/** Race sizes and cut lines for a given field size. */
export interface EventShape {
  field: number;
  heatRaces: number[];
  /** Ranks 1..quarterCars on event points go to the quarter-finals. */
  quarterCars: number;
  quarterRaces: number[];
  quarterAdvance: number;
  semiRaces: number[];
  /** Straight to the final, per semi. */
  semiAdvance: number;
  /** Next finishers per semi, all of them together, and the best on event points, into the Last Chance Qualifier. */
  lcqFromEachSemi: number;
  lcqFromSemis: number;
  lcqFromPoints: number;
  lcqAdvance: number;
  finalSize: number;
}

/** Split n cars over k races as evenly as possible, bigger races first. */
function evenSizes(n: number, k: number): number[] {
  return Array.from({ length: k }, (_, i) => Math.floor(n / k) + (i < n % k ? 1 : 0));
}

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
/** Cars that get through when up to `advance` go through from each race. */
const through = (races: number[], advance: number) => sum(races.map((n) => Math.min(n, advance)));

export function eventShape(f: FormatConfig, field: number, gridSlots: number): EventShape {
  const heatRaces = evenSizes(field, Math.ceil(field / Math.min(f.heats.maxRaceSize, gridSlots)));
  const quarterCars = Math.min(field, f.quarters.races * f.quarters.size);
  const quarterRaces = evenSizes(quarterCars, f.quarters.races);
  const semiCars = through(quarterRaces, f.quarters.advance);
  const semiRaces = evenSizes(semiCars, f.semis.races);
  const direct = through(semiRaces, f.semis.advance);
  if (field < f.quarters.races * 3 || direct >= gridSlots) throw new Error(`the format doesn't work for ${field} cars on a ${gridSlots}-car grid`);
  const lcqFromSemis = through(semiRaces, f.semis.advance + f.lastChance.fromEachSemi) - direct;
  // A full Last Chance Qualifier needs 14 grid boxes and a full final 13. With fewer boxes there are
  // fewer places on event points, and fewer places in the final from the Last Chance Qualifier.
  const lcqFromPoints = Math.min(f.lastChance.fromPoints, field - direct - lcqFromSemis, gridSlots - lcqFromSemis);
  if (lcqFromPoints < 0) throw new Error(`the Last Chance Qualifier doesn't fit on a ${gridSlots}-car grid`);
  const lcqAdvance = Math.min(f.lastChance.advance, gridSlots - direct, lcqFromSemis + lcqFromPoints);
  return {
    field,
    heatRaces,
    quarterCars,
    quarterRaces,
    quarterAdvance: f.quarters.advance,
    semiRaces,
    semiAdvance: f.semis.advance,
    lcqFromEachSemi: f.lastChance.fromEachSemi,
    lcqFromSemis,
    lcqFromPoints,
    lcqAdvance,
    finalSize: direct + lcqAdvance,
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

/** Split a list into races of these sizes, in order. */
function split(list: string[], sizes: number[]): string[][] {
  let from = 0;
  return sizes.map((n) => list.slice(from, (from += n)));
}

/**
 * Reverse grids with new opponents. Everyone who shared a start position is spread
 * at random over the races, and the last start position goes to the front.
 */
function reversed(previous: string[][], rng: () => number): string[][] {
  const k = previous.length;
  const backFirst: string[] = [];
  for (let p = Math.max(...previous.map((g) => g.length)) - 1; p >= 0; p--) {
    backFirst.push(...shuffled(previous.flatMap((g) => g[p] ?? []), rng));
  }
  const races: string[][] = previous.map(() => []);
  for (let i = 0; i < backFirst.length; i += k) {
    const row = backFirst.slice(i, i + k);
    // A short last row goes to the first races, the bigger ones.
    const cars = row.length === k ? shuffled(row, rng) : row;
    cars.forEach((id, j) => races[j].push(id));
  }
  return races;
}

/** The grids of one heat round. `ranked` is the event ranking so far, `previous` the grids of the round before. */
function heatGrids(ev: EventRecord, how: HeatGrid | undefined, h: number, sizes: number[], ranked: string[], previous: string[][] | null): string[][] {
  // The same draw every time the event is worked out, so it needn't be saved.
  const rng = createRng(seedFrom(0, `${ev.id}/heat${h}/grid`));
  if (how === 'draw') return split(shuffled(ev.seeding, rng), sizes);
  if (how === 'reverse' && previous) return reversed(previous, rng);
  if (how === 'championship') {
    // Most drivers have no points, and their order in the table means nothing.
    const scorers = ev.scorers ?? 0;
    return snake([...ev.seeding.slice(0, scorers), ...shuffled(ev.seeding.slice(scorers), rng)], sizes.length);
  }
  return snake(ranked, sizes.length);
}

/**
 * The ranking over the heats, which decides who goes through and the seeding. Ties on points are split by the best finishes, then the most
 * recent round, then the fastest lap, then the seeding.
 */
function rankHeats(ev: EventRecord, rounds: RacePlan[][], table: PointsTable): HeatStanding[] {
  const seed = new Map(ev.seeding.map((id, i) => [id, i]));
  const standings = new Map<string, HeatStanding>(
    ev.seeding.map((id) => [id, { driverId: id, rank: 0, points: 0, rounds: rounds.map(() => null), bestLap: null }]),
  );
  rounds.forEach((races, r) => {
    for (const row of races.flatMap((race) => race.result ?? [])) {
      const s = standings.get(row.driverId)!;
      const p = pointsFor(table, row.position, row.dnf);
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
  const out = [...standings.values()].sort(compare);
  out.forEach((s, i) => (s.rank = i + 1));
  return out;
}

/** Event points over every race. Ties go to the driver who got further, then to the better heat ranking. */
function rankEvent(heats: HeatStanding[], knockouts: [Knockout, RaceRow[], PointsTable][]): EventStanding[] {
  const table = new Map<string, EventStanding>(heats.map((h) => [h.driverId, { driverId: h.driverId, rank: 0, points: h.points, heats: h.points, knockouts: {} }]));
  for (const [key, rows, points] of knockouts) {
    for (const row of rows) {
      const s = table.get(row.driverId)!;
      const p = pointsFor(points, row.position, row.dnf);
      s.knockouts[key] = p;
      s.points += p;
    }
  }
  const depth = (s: EventStanding) => Math.max(-1, ...knockouts.map(([key], i) => (s.knockouts[key] === undefined ? -1 : i)));
  // The list starts in heat order, and sorting keeps it where the rest is equal.
  const out = [...table.values()].sort((a, b) => b.points - a.points || depth(b) - depth(a));
  out.forEach((s, i) => (s.rank = i + 1));
  return out;
}

const byPosition = (rows: RaceRow[]) => [...rows].sort((a, b) => a.position - b.position);

/** Everything about an event, worked out from its record. */
export function eventState(ev: EventRecord, format: FormatConfig, points: SeasonPoints): EventState {
  const shape = eventShape(format, ev.seeding.length, ev.gridSlots);
  if (ev.final) return { shape, stages: [], heatRanking: [], eventRanking: null, nextRace: null, classification: ev.final };
  const race = (key: string, round: StageRound, name: string, laps: number, size: number, grid: string[] | null): RacePlan => {
    const id = `${ev.id}-${key}`;
    return { id, round, name, laps, size, grid, result: grid ? (ev.results[id] ?? null) : null };
  };
  const stage = (key: string, name: string, round: StageRound, races: RacePlan[]): Stage => ({
    key, name, round, races, done: races.every((r) => r.result !== null),
  });
  const stages: Stage[] = [];

  // Heats: `format.heats.grids` says how each round is gridded. Older seasons go by the ranking so far, which starts as the seeding.
  const heatRounds: RacePlan[][] = [];
  let ranked: string[] | null = ev.seeding;
  let grids: string[][] | null = null;
  for (let h = 1; h <= format.heats.rounds; h++) {
    grids = ranked && heatGrids(ev, format.heats.grids?.[h - 1], h, shape.heatRaces, ranked, grids);
    const st = stage(`heat${h}`, `Heat ${h}`, 'heat', shape.heatRaces.map((size, i) =>
      race(`heat${h}-r${i + 1}`, 'heat', `Heat ${h} · Race ${i + 1}`, format.heats.laps, size, grids?.[i] ?? null)));
    stages.push(st);
    heatRounds.push(st.races);
    ranked = st.done ? rankHeats(ev, heatRounds, points.heat).map((s) => s.driverId) : null;
  }
  const heatRanking = rankHeats(ev, heatRounds, points.heat);

  /** The better finish goes ahead; the same finish in different races goes by heat points. */
  const eventRank = new Map(heatRanking.map((r) => [r.driverId, r.rank]));
  const finishers = (st: Stage) => st.races.flatMap((r) => r.result ?? [])
    .sort((a, b) => a.position - b.position || eventRank.get(a.driverId)! - eventRank.get(b.driverId)!);
  const names = (rows: RaceRow[]) => rows.map((r) => r.driverId);

  // Quarter-finals: the top of the heat points.
  const quarterGrids = ranked && snake(ranked.slice(0, shape.quarterCars), shape.quarterRaces.length);
  const quarters = stage('quarter', 'Quarter-finals', 'quarter', shape.quarterRaces.map((size, i) =>
    race(`quarter${i + 1}`, 'quarter', `Quarter-final ${i + 1}`, format.quarters.laps, size, quarterGrids?.[i] ?? null)));
  const quarterOrder = finishers(quarters);

  // Semi-finals: quarter-final winners are the top seeds, then the second places, and so on.
  const semiGrids = quarters.done ? snake(names(quarterOrder.filter((r) => r.position <= shape.quarterAdvance)), shape.semiRaces.length) : null;
  const semis = stage('semi', 'Semi-finals', 'semi', shape.semiRaces.map((size, i) =>
    race(`semi${i + 1}`, 'semi', `Semi-final ${i + 1}`, format.semis.laps, size, semiGrids?.[i] ?? null)));
  const semiOrder = finishers(semis);
  const direct = names(semiOrder.filter((r) => r.position <= shape.semiAdvance));

  // Last Chance Qualifier: the next finishers of each semi, then the most heat points among everyone else. (On all
  // event points these places would mostly go to the last cars of the semis, which already have points from two knockout races.)
  let lcqGrid: string[] | null = null;
  if (semis.done) {
    const next = names(semiOrder.filter((r) => r.position > shape.semiAdvance && r.position <= shape.semiAdvance + shape.lcqFromEachSemi));
    const taken = new Set([...direct, ...next]);
    lcqGrid = [...next, ...ranked!.filter((id) => !taken.has(id)).slice(0, shape.lcqFromPoints)];
  }
  const lcq = stage('lcq', 'Last Chance Qualifier', 'lcr', [
    race('lcq', 'lcr', 'Last Chance Qualifier', format.lastChance.laps, shape.lcqFromSemis + shape.lcqFromPoints, lcqGrid)]);
  const lcqOrder = finishers(lcq);

  // Final: the semi-finalists in finishing order, then the Last Chance qualifiers at the back.
  const finalGrid = lcq.done ? [...direct, ...names(lcqOrder.slice(0, shape.lcqAdvance))] : null;
  const final = stage('final', 'Final', 'final', [race('final', 'final', 'Final', format.final.laps, shape.finalSize, finalGrid)]);
  stages.push(quarters, semis, lcq, final);

  const eventRanking = everyRaceScores(points)
    ? rankEvent(heatRanking, [['quarter', quarterOrder, points.quarter], ['semi', semiOrder, points.semi], ['lcq', lcqOrder, points.lastChance], ['final', finishers(final), points.final]])
    : null;

  let classification: Classified[] | null = null;
  if (final.done) {
    const finalOrder = names(byPosition(final.races[0].result!));
    // Everyone at the furthest stage they reached. The Last Chance Qualifier comes after the semis.
    const order: [Reached, string[]][] = [
      ['final', finalOrder],
      ['lcq', names(lcqOrder)],
      ['semi', names(semiOrder)],
      ['quarter', names(quarterOrder)],
      ['heats', ranked!],
    ];
    const placed = new Set<string>();
    const byStage = order.flatMap(([reached, ids]) => ids.filter((id) => !placed.has(id) && placed.add(id)).map((driverId) => ({ driverId, reached })));
    if (everyRaceScores(points)) {
      // The front of the final keeps its finishing order. Event points place everyone else, the rest of the final too.
      const { byPosition: table, fromFinal } = points.championship;
      const front = finalOrder.slice(0, fromFinal);
      const reached = new Map(byStage.map((c) => [c.driverId, c.reached]));
      const total = new Map(eventRanking!.map((r) => [r.driverId, r.points]));
      classification = [...front, ...eventRanking!.map((r) => r.driverId).filter((id) => !front.includes(id))]
        .map((driverId, i) => ({ driverId, reached: reached.get(driverId)!, position: i + 1, points: table[i] ?? 0, eventPoints: total.get(driverId)! }));
    } else {
      const champ = new Map<string, number>();
      const score = (rows: RaceRow[], table: PointsTable) => {
        for (const r of rows) champ.set(r.driverId, (champ.get(r.driverId) ?? 0) + pointsFor(table, r.position, r.dnf));
      };
      score(semiOrder, points.championship.semi);
      score(final.races[0].result!, points.championship.final);
      classification = byStage.map((c, i) => ({ ...c, position: i + 1, points: champ.get(c.driverId) ?? 0 }));
    }
  }

  const nextRace = stages.flatMap((s) => s.races).find((r) => r.result === null) ?? null;
  return { shape, stages, heatRanking, eventRanking, nextRace, classification };
}

/** Whole milliseconds: enough to tell cars apart (the sim steps at 60 Hz), and a smaller save. */
const ms = (t: number) => Math.round(t * 1000) / 1000;

/**
 * Turn sim results into rows, in finishing order. Goes by `car` (the entry
 * index), never by array order: the sim returns results sorted by position.
 */
export function rowsFromResults(grid: string[], results: CarResult[]): RaceRow[] {
  const rows = results.map((r) => ({
    driverId: grid[r.car],
    position: r.position,
    dnf: r.status === 'dnf',
    time: r.totalTime === null ? null : ms(r.totalTime),
    penalty: r.penalty,
    bestLap: r.bestLap === null ? null : ms(r.bestLap),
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
