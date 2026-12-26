/**
 * The off-season: who drives where next, and with which oil partner. The driver market in
 * race-manager-3d-engine runs it. This file turns a finished season into a market and back, and lets the
 * player decide for their own team.
 *
 * Only the player's decisions are saved. Everything else follows from the season, so the off-season is
 * worked out again when a page needs it.
 */
import {
  offerScore, startOffSeason, stepOffSeason,
  type ContractStatus, type MarketDecision, type MarketDriver, type MarketState, type MarketTeam, type MoveReason, type Offer,
} from 'race-manager-3d-engine/market';
import { carOf } from '../sim/cars';
import { createRng } from '../sim/rng';
import type { DriverDef, FreeAgentDef } from '../sim/types';
import { CONFIG, isFactory, OIL_PARTNERS, oilPartner, oilPays, overall, PAINTED, PRICES, prizeFor, salaries, tenths, WORLD_BONUS, type Accounts, type Contract, type Money, type Rated } from './money';
import { regionOfTeam } from './regions';
import { seasonState, seasonTeam, type SeasonRecord } from './season';
import { seedFrom } from './seeds';
import type { Winter } from './winter';

export interface OffSeasonRecord {
  /** The team the player decides for. It can be another one than last season's. */
  team: string;
  /** What they decided, step by step. */
  steps: MarketDecision[][];
}

export interface Transfer {
  driver: string;
  /** Team ids. Null: without a team. */
  from: string | null;
  to: string | null;
  reason: MoveReason;
}

/** What came of an offer of the player's. `to`: the team the driver signed for instead, or null when they are still free. */
export interface Answer {
  offer: Offer;
  yes: boolean;
  to: string | null;
}

export interface OffSeasonRun {
  state: MarketState;
  /** The team the player decides for, if any. */
  team: string | null;
  /** Everybody, a year older, by id. */
  drivers: Map<string, DriverDef | FreeAgentDef>;
  /** From the worst of all drivers (0) to the best (1). */
  places: Map<string, number>;
  /** What a driver of that place usually earns. */
  usual: Map<string, number>;
  /** The answers to the player's latest offers. */
  answers: Answer[];
  /** What every team had before the winter, and its prize money. */
  income: Record<string, Pick<Accounts, 'before' | 'prize' | 'world'>>;
  /** The seats, in the order of the season before. */
  seats: string[];
}

/** What the player can be asked. `partners`: an oil partner. `retain`: their own drivers. `bid`: free agents. */
export type Question = 'partners' | 'retain' | 'bid';

/** What a driver is like to deal with. It stays the same all their career, so it isn't saved. */
function character(id: string): Pick<MarketDriver, 'loyalty' | 'ambition' | 'brandTies' | 'backing'> {
  const rng = createRng(seedFrom(0, `character/${id}`));
  const makes = Object.keys(PRICES);
  const percent = () => Math.floor(rng() * 101);
  const [loyalty, ambition] = [percent(), percent()];
  const brandTies = rng() < 0.4 ? { [makes[Math.floor(rng() * makes.length)]]: percent() } : {};
  return { loyalty, ambition, brandTies, backing: rng() < 0.1 ? 1 + Math.floor(rng() * 9) : 0 };
}

export const backingOf = (driverId: string): number => character(driverId).backing;

function boss(teamId: string): MarketTeam['boss'] {
  const rng = createRng(seedFrom(0, `boss/${teamId}`));
  return { patience: Math.floor(rng() * 101), loyalty: Math.floor(rng() * 101) };
}

/** Manufacturers don't change yet, so every deal runs on. */
const NEVER = 1e6;

const byRating = (a: Rated, b: Rated): number => overall(b) - overall(a) || (a.id < b.id ? -1 : 1);
const seatId = (d: { team: string; seat: number }): string => `${d.team}/${d.seat}`;

/** The market as the season ended. */
function marketOf(s: SeasonRecord, winter: Winter): Pick<OffSeasonRun, 'state' | 'income' | 'seats'> {
  const season = s.year ?? 1;
  const regions = [s, ...s.others!];
  const inWorld = new Set(s.world!.drivers.map((d) => d.id));
  const home = (d: DriverDef | FreeAgentDef) => ('team' in d ? regionOfTeam(d.team).id : d.region);
  const standings = regions.map((r) => seasonState(r).teams.map((t) => t.id));
  const income: OffSeasonRun['income'] = {};
  const teams = regions.flatMap((r, i) => r.teams.map((t): MarketTeam => {
    const drivers = r.drivers.filter((d) => d.team === t.id).sort((a, b) => a.seat - b.seat);
    const { make } = carOf(seasonTeam(r, t.id));
    const before = r.money![t.id];
    const world = WORLD_BONUS * drivers.filter((d) => inWorld.has(d.id)).length;
    income[t.id] = { before, world, prize: prizeFor(standings[i].indexOf(t.id) + 1, standings[i].length, drivers.length) };
    return {
      id: t.id,
      kind: isFactory(t.id) ? 'factory' : 'customer',
      manufacturer: make,
      manufacturerUntil: NEVER,
      setupKnowledge: 1,
      brandHistory: {},
      oil: { ...r.oil![t.id] },
      tyre: 'control',
      money: before + world,
      region: r.region!,
      boss: boss(t.id),
      seats: drivers.map((d) => ({ id: seatId(d), driver: d.id })),
    };
  }));
  return {
    income,
    seats: teams.flatMap((t) => t.seats.map((x) => x.id)),
    state: {
      version: 1,
      seed: s.seed,
      season,
      // The market makes everybody a year older, which winter.ts has already done.
      drivers: [...winter.drivers, ...winter.freeAgents].map((d) => ({ id: d.id, overall: overall(d), age: (d.age ?? 30) - 1, region: home(d), ...character(d.id) })),
      teams,
      manufacturers: Object.entries(PRICES).map(([id, price]) => ({ id, carLevel: 50, price, support: 50, customerSlots: teams.length })),
      oilPartners: OIL_PARTNERS,
      contracts: regions.flatMap((r) => r.drivers.map((d) => {
        const { until, salary, status, maker } = r.contracts![d.id];
        const { make } = carOf(seasonTeam(r, d.team));
        const by = isFactory(d.team) ? make : maker;
        return {
          driver: d.id,
          ...(by ? { holder: { type: 'manufacturer' as const, id: by }, placedAt: d.team } : { holder: { type: 'team' as const, id: d.team } }),
          from: 1, until, salary, buyout: tenths(salary * CONFIG.buyout), status: status ?? 'equal',
        };
      })),
      standings,
      inSeason: null,
      offSeason: null,
      moves: [],
    },
  };
}

/** The player's seats without a driver. */
export const openSeats = (run: OffSeasonRun): string[] => teamOf(run).seats.filter((x) => x.driver === null).map((x) => x.id);

/** The player's team in the market. */
export function teamOf(run: OffSeasonRun): MarketTeam {
  return run.state.teams.find((t) => t.id === run.team)!;
}

/** The player's drivers whose contract has ended, by seat. */
export function ending(run: OffSeasonRun): { seat: string; driver: string }[] {
  const open = new Set(openSeats(run));
  const signed = new Set(run.state.contracts.map((c) => c.driver));
  return Object.entries(run.state.offSeason?.from ?? {})
    .filter(([driver, seat]) => open.has(seat) && run.drivers.has(driver) && !signed.has(driver))
    .map(([driver, seat]) => ({ driver, seat }))
    .sort((a, b) => (a.seat < b.seat ? -1 : 1));
}

/** What the player has to decide now, or null when it's not up to them. */
export function question(run: OffSeasonRun): Question | null {
  const { offSeason, season } = run.state;
  if (!offSeason || run.team === null) return null;
  switch (offSeason.phase) {
    case 'partners': return teamOf(run).oil.until <= season && !PAINTED[run.team] ? 'partners' : null;
    case 'retain': return ending(run).length ? 'retain' : null;
    case 'bid': return openSeats(run).length ? 'bid' : null;
    default: return null;
  }
}

/** One step of the market, with what the game itself decides. */
function step(run: OffSeasonRun, decisions: MarketDecision[]): void {
  const { state, team } = run;
  const { phase, offers } = state.offSeason!;
  const own: MarketDecision[] = [...decisions];
  if (phase === 'partners') {
    for (const t of state.teams) if (PAINTED[t.id] && t.oil.until <= state.season) own.push({ type: 'partner', team: t.id, partner: PAINTED[t.id]!, seasons: CONFIG.oil.maxSeasons });
  }
  // Only the player says who drives for them, not their manufacturer.
  if (phase === 'place' && team !== null) own.push(...openSeats(run).map((seat): MarketDecision => ({ type: 'no-offer', seat })));
  const { state: next, rejected } = stepOffSeason(state, own, CONFIG);
  if (rejected.length) throw new Error(`the off-season refused ${JSON.stringify(rejected[0])}`);
  run.state = next;
  const seats = new Set(team === null ? [] : teamOf(run).seats.map((x) => x.id));
  const asked = offers.filter((o) => seats.has(o.seat));
  if (asked.length && (phase === 'retain-answers' || phase === 'answers')) {
    const at = new Map(next.contracts.map((c) => [c.driver, c]));
    run.answers = asked.map((offer) => {
      const contract = at.get(offer.driver);
      const to = contract ? contract.placedAt ?? contract.holder.id : null;
      return { offer, yes: to === team, to };
    });
  }
}

/** On to the next thing the player has to decide, or to the end. */
function goOn(run: OffSeasonRun): void {
  while (run.state.offSeason && question(run) === null) step(run, []);
}

/** The player's decisions for the question they were asked. */
export function decide(run: OffSeasonRun, decisions: MarketDecision[]): void {
  if (question(run) === null) throw new Error('there is nothing to decide');
  run.answers = [];
  step(run, decisions);
  goOn(run);
}

/** The off-season as far as the player has got. `team`: whose decisions are the player's, null for nobody's. */
export function runOffSeason(s: SeasonRecord, winter: Winter, team: string | null = s.offSeason?.team ?? null): OffSeasonRun {
  const everybody = [...winter.drivers, ...winter.freeAgents];
  const { state, income, seats } = marketOf(s, winter);
  const order = [...everybody].sort(byRating);
  const run: OffSeasonRun = { state: startOffSeason(state, CONFIG), team, income, seats, answers: [], drivers: new Map(everybody.map((d) => [d.id, d])), places: new Map(order.map((d, i) => [d.id, 1 - i / (order.length - 1)])), usual: salaries(everybody) };
  goOn(run);
  if (s.offSeason && s.offSeason.team === team) for (const decisions of s.offSeason.steps) decide(run, decisions);
  return run;
}

export interface NextField {
  drivers: DriverDef[];
  freeAgents: FreeAgentDef[];
  market: Money;
  transfers: Transfer[];
  accounts: Record<string, Accounts>;
}

/** The end of an off-season. Whatever is still open is decided without the player. */
export function settled(run: OffSeasonRun): NextField {
  while (run.state.offSeason) step(run, []);
  const { state, drivers } = run;
  const seatOf = new Map(state.teams.flatMap((t) => t.seats.map((x, i) => [x.id, { driver: x.driver!, team: t.id, seat: Number(x.id.split('/')[1]) || i + 1 }] as const)));
  const racing = run.seats.map((id): DriverDef => {
    const { driver, team, seat } = seatOf.get(id)!;
    const { region: _region, ...def } = drivers.get(driver) as DriverDef & Partial<FreeAgentDef>;
    return { ...def, team, seat };
  });
  const taken = new Set(racing.map((d) => d.id));
  const freeAgents = [...drivers.values()].filter((d) => !taken.has(d.id)).map((d): FreeAgentDef => {
    if (!('team' in d)) return d;
    const { team, seat: _seat, ...def } = d;
    return { ...def, region: regionOfTeam(team).id };
  });

  const contracts = Object.fromEntries(state.contracts.map((c): [string, Contract] => [c.driver, {
    until: c.until,
    salary: c.salary,
    ...(c.status === 'equal' ? {} : { status: c.status }),
    ...(c.holder.type === 'manufacturer' && !isFactory(c.placedAt!) ? { maker: c.holder.id } : {}),
  }]));
  const market: Money = { money: {}, contracts, oil: Object.fromEntries(state.teams.map((t) => [t.id, t.oil])) };
  const accounts: Record<string, Accounts> = {};
  for (const t of state.teams) {
    const theirs = racing.filter((d) => d.team === t.id);
    market.money[t.id] = tenths(t.money);
    accounts[t.id] = {
      ...run.income[t.id],
      oil: oilPays(oilPartner(t.oil.partner), theirs.length),
      backing: theirs.reduce((sum, d) => sum + backingOf(d.id), 0),
      car: isFactory(t.id) ? 0 : PRICES[t.manufacturer],
      salaries: tenths(theirs.reduce((sum, d) => sum + paidBy(contracts[d.id]), 0)),
      after: market.money[t.id],
    };
  }
  const transfers = state.moves
    .filter((m) => m.reason !== 'retired' && m.from !== m.to)
    .map(({ driver, from, to, reason }): Transfer => ({ driver, from, to, reason }));
  return { drivers: racing, freeAgents, market, transfers, accounts };
}

/** What the team itself pays: nothing for a driver whose manufacturer does. */
export const paidBy = (c: Contract): number => (c.maker ? 0 : c.salary);

/** What the player can still promise for next season, with these offers out. */
export function left(run: OffSeasonRun, offers: Pick<Offer, 'salary'>[] = []): number {
  const team = teamOf(run);
  const signed = new Map(run.state.contracts.map((c) => [c.driver, c]));
  const pays = team.seats.reduce((sum, x) => {
    const c = x.driver === null ? null : signed.get(x.driver)!;
    return sum + (!c || (c.holder.type === 'manufacturer' && team.kind === 'customer') ? 0 : c.salary);
  }, 0);
  const car = team.kind === 'factory' ? 0 : PRICES[team.manufacturer];
  return Math.floor((team.money + oilPays(oilPartner(team.oil.partner), team.seats.length) - car - pays - offers.reduce((sum, o) => sum + o.salary, 0)) * 10) / 10;
}

/** The free agents, the best first. */
export function available(run: OffSeasonRun): (DriverDef | FreeAgentDef)[] {
  const signed = new Set(run.state.contracts.map((c) => c.driver));
  return [...run.drivers.values()].filter((d) => !signed.has(d.id)).sort(byRating);
}

/**
 * How a driver feels about an offer: above 0 they would say yes, if nobody offers something better. The
 * sums are the market's own (value.ts and offSeason.ts there), which series-check compares.
 */
export function interest(run: OffSeasonRun, driverId: string, offer: { salary: number; status: ContractStatus }): number {
  const { state } = run;
  const place = run.places.get(driverId)!;
  const table = state.standings.find((t) => t.includes(run.team!))!;
  const result = 1 - table.indexOf(run.team!) / (table.length - 1);
  const view = { config: CONFIG, place: () => place, appeal: () => result } as unknown as Parameters<typeof offerScore>[0];
  const from = state.offSeason!.from[driverId]?.split('/')[0] ?? null;
  const least = 0.24 + 0.24 * place + (state.offSeason!.phase === 'retain' ? CONFIG.restless : -0.03 * (state.offSeason!.bidRound - 1) - 0.02);
  return offerScore(view, state.drivers.find((d) => d.id === driverId)!, teamOf(run), offer, from) - least;
}
