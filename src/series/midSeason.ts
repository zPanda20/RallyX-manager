/**
 * What happens to drivers between the rounds of a regional season: rumours, last chances, injuries and
 * the rare change of driver. The driver market in race-manager-3d-engine decides it, from what happened
 * on the track and never at random. Each region has a market of its own, so no region waits for another.
 *
 * What came of it is saved, so a later version of the game can't change a season under way.
 */
import { afterRound, type Form, type InSeason, type MarketDecision, type MarketNews, type MarketState, type RejectedDecision, type RoundReport, type RoundStep } from 'race-manager-3d-engine/market';
import type { CarResult, DriverDef, FreeAgentDef } from '../sim/types';
import { eventState, type Classified, type EventRecord } from './format';
import { CONFIG, OIL_PARTNERS, tenths } from './money';
import { marketContract, marketDriver, marketMakers, marketTeam, savedContracts, seatId } from './offSeason';
import { enterAgain, racing, seasonState, seated, type SeasonRecord } from './season';

/** Somebody took a seat or left one. */
export interface SeatChange {
  /** How many rounds had been raced. */
  after: number;
  driver: string;
  /** "red-bull/2". Null: they weren't racing. */
  from: string | null;
  to: string | null;
}

/** What the market remembers that can't be worked out from the results. */
type Memory = Pick<InSeason, 'clashes' | 'broken' | 'unbacked' | 'pressure' | 'approaches' | 'newcomers'>;

export interface MidSeason {
  /** Injured driver to the driver who stands in. */
  covers: Record<string, string>;
  /** Driver to the last round they miss. */
  out: Record<string, number>;
  memory: Memory;
  changes: SeatChange[];
  news: Omit<MarketNews, 'id' | 'season'>[];
  /** What the player decided after the last round. */
  choices?: MarketDecision[];
  /** How things were when that round ended, so the player can change their mind until the next one starts. */
  before?: Before;
}

type Before = Pick<SeasonRecord, 'drivers' | 'freeAgents' | 'money' | 'contracts'> & { midSeason: MidSeason };

const nothing = (): Memory => ({ clashes: {}, broken: {}, unbacked: {}, pressure: {}, approaches: {}, newcomers: {} });
const memoryOf = ({ clashes, broken, unbacked, pressure, approaches, newcomers }: InSeason): Memory => ({ clashes, broken, unbacked, pressure, approaches, newcomers });

export const newMidSeason = (): MidSeason => ({ covers: {}, out: {}, memory: nothing(), changes: [], news: [] });

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Keep the hits of a race that a team could care about. */
export function noteCrashes(s: SeasonRecord, ev: EventRecord, grid: string[], results: CarResult[]): void {
  const teams = new Map(s.drivers.map((d) => [d.id, d.team]));
  const { clashSpeed, injury } = CONFIG.midSeason;
  for (const { car, hits } of results) {
    for (const hit of hits ?? []) {
      const drivers = [grid[car], grid[hit.car]];
      const mates = teams.get(drivers[0]) === teams.get(drivers[1]);
      if (hit.speed >= injury.speed || (mates && hit.speed >= clashSpeed)) (ev.crashes ??= []).push({ drivers, speed: hit.speed });
    }
  }
}

/** Drivers without a seat, by region of the season they are in. */
export function withoutSeat(s: SeasonRecord): FreeAgentDef[] {
  const has = new Set(seated(s).map((d) => d.id));
  const lost = s.drivers.filter((d) => !has.has(d.id)).map(({ team: _team, seat: _seat, ...d }): FreeAgentDef => ({ ...d, region: s.region! }));
  return [...(s.freeAgents ?? []), ...lost];
}

const classified = (s: SeasonRecord): Classified[][] => s.events.map((e) => eventState(e, s.format, s.points).classification).filter((c) => c !== null);

/** How everybody did in the last rounds, as the market would have written it down after each. */
function formOf(s: SeasonRecord, rounds: Classified[][]): Record<string, Form[]> {
  const form: Record<string, Form[]> = {};
  const joined = new Map(s.midSeason!.changes.filter((c) => c.to !== null).map((c) => [c.driver, c]));
  const teamOf = new Map(s.drivers.map((d) => [d.id, d.team]));
  rounds.forEach((table, i) => {
    if (i < rounds.length - 5) return;
    const place = (k: number) => (table.length > 1 ? 1 - k / (table.length - 1) : 1);
    table.forEach((c, k) => {
      // What they did before they joined their team isn't held against them.
      if ((joined.get(c.driverId)?.after ?? 0) > i) return;
      const mate = table.findIndex((x) => x.driverId !== c.driverId && teamOf.get(x.driverId) === teamOf.get(c.driverId) && (joined.get(x.driverId)?.after ?? 0) <= i);
      (form[c.driverId] ??= []).push({ round: i + 1, position: k + 1, place: place(k), expected: 0.5, mate: mate < 0 ? null : { place: place(mate), position: mate + 1 }, points: scored(c), counts: true });
    });
  });
  return form;
}

const scored = (c: Classified): number => c.eventPoints ?? c.points;

/** The region as the market sees it, with everything up to the round before the last one. */
function marketNow(s: SeasonRecord, rounds: Classified[][]): MarketState {
  const mid = s.midSeason!;
  const teams = s.teams.map((t) => marketTeam(s, t.id, s.money![t.id]));
  for (const seat of teams.flatMap((t) => t.seats)) if (mid.covers[seat.driver!]) seat.cover = mid.covers[seat.driver!];
  return {
    version: 1,
    seed: s.seed,
    season: s.year ?? 1,
    drivers: [...s.drivers, ...s.freeAgents!].map((d) => ({ ...marketDriver(d, s.region!), ...(mid.out[d.id] ? { outUntilRound: mid.out[d.id] } : {}) })),
    teams,
    manufacturers: marketMakers(teams.length),
    oilPartners: OIL_PARTNERS,
    contracts: seated(s).map((d) => marketContract(s, d)),
    standings: [],
    // A good team to race for is one that is doing well now.
    inSeason: { previous: [seasonState(s).teams.map((t) => t.id)], rounds: {}, ...copy(mid.memory), form: formOf(s, rounds.slice(0, -1)) },
    offSeason: null,
    moves: mid.changes.length ? changesAsMoves(s) : [],
  };
}

/** The market counts the seats that have changed for good. */
function changesAsMoves(s: SeasonRecord): MarketState['moves'] {
  return s.midSeason!.news.filter((n) => n.type === 'signed' || n.type === 'poached').map((n) => (
    { season: s.year ?? 1, round: n.round, driver: n.drivers[0], from: null, to: n.teams[0], reason: 'results' as const, facts: {} }));
}

/** The market after the last round, for any decisions of the player's. It changes nothing. */
function market(s: SeasonRecord): (decisions: MarketDecision[]) => RoundStep {
  const rounds = classified(s);
  const table = rounds[rounds.length - 1];
  const seats = new Map(racing(s).map((d) => [d.id, seatId(d)]));
  const report: RoundReport = {
    round: rounds.length,
    rounds: s.calendar.length,
    races: [{ results: table.map((c) => ({ seat: seats.get(c.driverId)!, driver: c.driverId, points: scored(c) })), crashes: s.events[rounds.length - 1].crashes ?? [] }],
  };
  const now = marketNow(s, rounds);
  const own = seated(s).filter((d) => d.team === s.teamId).map(seatId);
  return (decisions) => {
    // Nobody sacks the player's drivers but the player.
    const decided = new Set(decisions.flatMap((d) => (d.type === 'replace' ? [d.seat] : [])));
    const keep = own.filter((seat) => !decided.has(seat)).map((seat): MarketDecision => ({ type: 'keep', seat }));
    return afterRound(now, report, [...decisions, ...keep], CONFIG);
  };
}

/** Who races in each seat. */
const lineUp = (s: SeasonRecord): Map<string, string> => new Map(racing(s).map((d) => [seatId(d), d.id]));

function apply(s: SeasonRecord, decisions: MarketDecision[]): RejectedDecision[] {
  const { state, news, rejected } = market(s)(decisions);
  const mid = s.midSeason!;
  const after = classified(s).length;
  const was = lineUp(s);
  const covers: MidSeason['covers'] = {};
  for (const team of state.teams) {
    for (const seat of team.seats) {
      // After the last round nobody needs a stand-in, whether their team raced in it or not.
      if (seat.cover && after < s.calendar.length) covers[seat.driver!] = seat.cover;
      for (const id of [seat.driver!, seat.cover]) if (id) sit(s, id, team.id, Number(seat.id.split('/')[1]));
    }
  }
  s.money = Object.fromEntries(state.teams.map((t) => [t.id, tenths(t.money)]));
  s.contracts = savedContracts(state.contracts);
  mid.covers = covers;
  mid.out = Object.fromEntries(state.drivers.filter((d) => (d.outUntilRound ?? 0) > after).map((d) => [d.id, d.outUntilRound!]));
  mid.memory = memoryOf(state.inSeason!);
  mid.news.push(...news.map(({ id: _id, season: _season, ...n }) => n));
  const is = lineUp(s);
  const seatWas = new Map([...was].map(([seat, id]) => [id, seat]));
  const seatIs = new Map([...is].map(([seat, id]) => [id, seat]));
  for (const driver of new Set([...was.values(), ...is.values()])) {
    const [from, to] = [seatWas.get(driver) ?? null, seatIs.get(driver) ?? null];
    if (from !== to) mid.changes.push({ after, driver, from, to });
  }
  return rejected;
}

/** Put a driver in a seat. A free agent joins the season's drivers. */
function sit(s: SeasonRecord, id: string, team: string, seat: number): void {
  const driver = s.drivers.find((d) => d.id === id);
  if (driver) Object.assign(driver, { team, seat });
  else {
    const { region: _region, ...def } = s.freeAgents!.find((d) => d.id === id)!;
    s.drivers.push({ ...def, team, seat } as DriverDef);
    s.freeAgents = s.freeAgents!.filter((d) => d.id !== id);
  }
}

/** The next round has started, so what was decided stands. */
export function noMoreChanges(s: SeasonRecord): void {
  delete s.midSeason!.choices;
  delete s.midSeason!.before;
}

/** A round is over: see what the teams make of it. season.ts calls this. */
export function roundOver(s: SeasonRecord): void {
  const mid = s.midSeason!;
  noMoreChanges(s);
  const { drivers, freeAgents, money, contracts } = s;
  // After the last round there is nothing left to decide.
  const before = s.teamId === null || s.events.length === s.calendar.length ? null : copy({ drivers, freeAgents, money, contracts, midSeason: mid });
  apply(s, []);
  if (before) mid.before = before;
}

// --- The player ----------------------------------------------------------------------------------

/** The season as it was when the last round ended, or null when it's too late to decide anything. */
function asItWas(s: SeasonRecord): SeasonRecord | null {
  const before = s.midSeason?.before;
  const open = s.events[s.events.length - 1];
  return before && s.events.length > 1 && !open.final && !Object.keys(open.results).length ? { ...s, events: s.events.slice(0, -1), ...copy(before) } : null;
}

/**
 * Decide something for the player's team after the last round. A decision about a seat replaces an earlier one, and null
 * takes it back. That can lead another team to sign a driver the player had chosen for another seat; that choice is dropped then.
 */
export function decideSeat(s: SeasonRecord, seat: string, decision: MarketDecision | null): void {
  let was = asItWas(s);
  if (!was || !seat.startsWith(`${s.teamId}/`)) throw new Error(`nothing to decide for ${seat}`);
  const before = s.midSeason!.before!;
  let choices = [...(s.midSeason!.choices ?? []).filter((d) => !('seat' in d && d.seat === seat)), ...(decision ? [decision] : [])];
  for (;;) {
    const refused = apply(was, choices).filter((r) => choices.includes(r.decision));
    if (!refused.length) break;
    if (refused.some((r) => r.decision === decision)) throw new Error(`the market refused ${JSON.stringify(refused)}`);
    choices = choices.filter((c) => !refused.some((r) => r.decision === c));
    was = asItWas(s)!;
  }
  const { drivers, freeAgents, money, contracts, midSeason } = was;
  Object.assign(s, { drivers, freeAgents, money, contracts, midSeason });
  s.midSeason!.before = before;
  if (choices.length) s.midSeason!.choices = choices;
  enterAgain(s);
}

/** A seat of the player's team that something is going on with. */
export interface SeatQuestion {
  seat: string;
  /** Whose seat it is, or was before the player replaced them. */
  driver: string;
  /** `pressure`: they do badly. `injury`: they are out, and somebody has to stand in. */
  kind: 'pressure' | 'injury';
  /** What the paddock says. */
  news: MidSeason['news'][number];
  /** Free agents who would come. */
  candidates: string[];
  /** It's too early or too late in the season, or there have been too many changes. */
  closed: boolean;
  /** Who the player chose. */
  chosen: string | null;
}

/** The questions take a moment to work out, and pages ask often. */
const asked = new WeakMap<SeasonRecord, { key: string; questions: SeatQuestion[] }>();

/** What the player can decide after the last round, for each seat with a problem. */
export function seatQuestions(s: SeasonRecord): SeatQuestion[] {
  if (!s.midSeason?.before) return [];
  const open = s.events[s.events.length - 1];
  const key = JSON.stringify([open.id, Object.keys(open.results).length > 0, s.midSeason.choices]);
  const known = asked.get(s);
  if (known?.key === key) return known.questions;
  const questions = findQuestions(s);
  asked.set(s, { key, questions });
  return questions;
}

function findQuestions(s: SeasonRecord): SeatQuestion[] {
  const was = asItWas(s);
  if (!was) return [];
  const choices = s.midSeason!.choices ?? [];
  const after = market(was);
  const base = after([]);
  const free = withoutSeat(was).map((d) => d.id);
  return seated(was).filter((d) => d.team === s.teamId).flatMap((d): SeatQuestion[] => {
    const seat = seatId(d);
    const injured = base.news.find((n) => n.type === 'injured' && n.drivers[0] === d.id);
    const pressed = base.state.inSeason!.pressure[seat];
    const told = [...was.midSeason!.news, ...base.news].reverse().find((n) => n.drivers[0] === d.id && (n.type === 'rumour' || n.type === 'final-chance') && n.facts.reason !== 'poached');
    const news = injured ?? (pressed ? told : undefined);
    if (!news) return [];
    const type = injured ? 'cover' : 'replace';
    const rest = choices.filter((x) => !('seat' in x && x.seat === seat));
    let closed = false;
    const candidates: string[] = [];
    for (const driver of free) {
      const wish: MarketDecision = { type, seat, driver };
      const refused = after([...rest, wish]).rejected.find((r) => r.decision === wish)?.reason;
      if (!refused) candidates.push(driver);
      // The same for everybody, so there's no need to ask on.
      closed = refused === 'closed' || refused === 'too-many-changes';
      if (closed || refused === 'no-reason') break;
    }
    const choice = choices.find((x) => 'seat' in x && x.seat === seat);
    return [{ seat, driver: d.id, kind: injured ? 'injury' : 'pressure', news, candidates, closed, chosen: choice && 'driver' in choice ? choice.driver : null }];
  });
}
