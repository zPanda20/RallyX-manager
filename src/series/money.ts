/**
 * Money and contracts. Every team of a regional season has money in the bank and every driver a
 * contract. They are paid once a year, in the winter. The numbers are in config/market.json, and what a
 * driver is worth comes from the shared driver market in race-manager-3d-engine.
 */
import { DEFAULT_MARKET, usualSalary, type MarketConfig } from 'race-manager-3d-engine/market';
import marketJson from '../../config/market.json';
import { carOf } from '../sim/cars';
import { createRng } from '../sim/rng';
import type { DriverDef, DriverRatings, TeamDef } from '../sim/types';
import { seasonState, seasonTeam, type SeasonRecord } from './season';
import { seedFrom } from './seeds';

export interface Contract {
  /** The last season it counts for, by year of the career. */
  until: number;
  /** For each season, in credits. */
  salary: number;
}

export interface Money {
  /** By team id, with the season's cars and drivers paid for. */
  money: Record<string, number>;
  /** By driver id. */
  contracts: Record<string, Contract>;
}

/** A team's winter, in credits. */
export interface Accounts {
  before: number;
  prize: number;
  /** For its drivers in the World Championship. */
  world: number;
  /** For next season. */
  car: number;
  salaries: number;
  after: number;
}

export type Wealth = keyof typeof marketJson.start;
/** Teams that could pay this many times the usual salaries sign for more than one season. */
const CAREFREE = 1.2;
/** From this many times, they pay more than usual. */
const RICH = 2;
type Rated = { id: string; ratings: DriverRatings };

const CONFIG: MarketConfig = { ...DEFAULT_MARKET, salary: marketJson.salary, prize: marketJson.prize };
const PRICES: Record<string, number> = marketJson.carPrice;

/** Money is kept in tenths of a credit. */
const tenths = (v: number): number => Math.round(v * 10) / 10;

/** The average of a driver's ratings. */
export function overall(d: { ratings: DriverRatings }): number {
  const ratings: number[] = Object.values(d.ratings);
  return ratings.reduce((a, b) => a + b, 0) / ratings.length;
}

/** How a team starts a career. */
export function startsAs(teamId: string): Wealth {
  const found = (Object.keys(marketJson.start) as Wealth[]).find((w) => marketJson.start[w].teams.includes(teamId));
  if (!found) throw new Error(`team "${teamId}" is not in config/market.json`);
  return found;
}

export const isFactory = (teamId: string): boolean => marketJson.factory.includes(teamId);

/** What a team pays for its cars each season. */
export function carPrice(team: TeamDef): number {
  if (isFactory(team.id)) return 0;
  const { make } = carOf(team);
  const price = PRICES[make];
  if (price === undefined) throw new Error(`no price for a ${make} in config/market.json`);
  return price;
}

/** Prize money for the team in this place of its region's championship. */
export const prizeFor = (position: number, teams: number, cars: number): number =>
  tenths(cars * (marketJson.prize.first + ((marketJson.prize.last - marketJson.prize.first) * (position - 1)) / (teams - 1)));

/** What each of these drivers usually earns, by where they stand among all of them. */
function salaries(all: Rated[]): Map<string, number> {
  const order = [...all].sort((a, b) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1));
  return new Map(order.map((d, i) => [d.id, tenths(usualSalary(1 - i / (order.length - 1), CONFIG))]));
}

/** How many seasons a new contract lasts. */
const lasts = (seed: number, driverId: string): number => 1 + Math.floor(createRng(seedFrom(seed, `contract/${driverId}`))() * marketJson.contracts.maxSeasons);

/** The start of a career. `all` has every driver there is, with or without a team. */
export function openingMoney(teams: TeamDef[], drivers: DriverDef[], all: Rated[], seed: number, year: number): Money {
  const usual = salaries(all);
  const { start, spread } = marketJson;
  return {
    money: Object.fromEntries(teams.map((t) => [t.id, tenths(start[startsAs(t.id)].money + spread * (2 * createRng(seedFrom(seed, `money/${t.id}`))() - 1))])),
    contracts: Object.fromEntries(drivers.map((d) => [d.id, { until: year - 1 + lasts(seed, d.id), salary: usual.get(d.id)! }])),
  };
}

/** Where a team stands among these for money: 1 is the richest. Teams with the same money are equal. */
export const richPlace = (money: Record<string, number>, teamId: string): number =>
  1 + Object.values(money).filter((m) => m > money[teamId]).length;

/**
 * All drivers in the order they are drawn for an event. A car of the richest team is `richest` times
 * as likely to come next as one of the poorest, and the teams in between are spread evenly.
 */
export function entryDraw(drivers: { id: string; team: string }[], money: Record<string, number>, richest: number, rng: () => number): string[] {
  const last = Math.max(1, Object.keys(money).length - 1);
  const chance = new Map(Object.keys(money).map((id) => [id, richest - ((richest - 1) * (richPlace(money, id) - 1)) / last]));
  return drivers
    .map((d) => ({ id: d.id, at: -Math.log(1 - rng()) / chance.get(d.team)! }))
    .sort((a, b) => a.at - b.at)
    .map((d) => d.id);
}

/**
 * The winter after a finished season. Teams get their prize money, and pay for next season's cars and
 * drivers. A driver whose contract has ended signs a new one with the same team. A rich team pays up to
 * half more than usual. One that is short of money pays less, and signs for one season only.
 */
export function moneyAfter(s: SeasonRecord, drivers: DriverDef[], freeAgents: Rated[]): { market: Money; accounts: Record<string, Accounts> } {
  const year = s.year ?? 1;
  const usual = salaries([...drivers, ...freeAgents]);
  const inWorld = new Set(s.world?.drivers.map((d) => d.id));
  const market: Money = { money: {}, contracts: {} };
  const accounts: Record<string, Accounts> = {};
  for (const region of [s, ...s.others!]) {
    const { teams } = seasonState(region);
    for (const { id, position } of teams) {
      const old = region.drivers.filter((d) => d.team === id);
      const now = drivers.filter((d) => d.team === id);
      const before = region.money![id];
      const prize = prizeFor(position, teams.length, old.length);
      const world = marketJson.worldBonus * old.filter((d) => inWorld.has(d.id)).length;
      const car = carPrice(seasonTeam(region, id));

      const running = now.filter((d) => region.contracts![d.id]?.until > year);
      for (const d of running) market.contracts[d.id] = region.contracts![d.id];
      const signing = now.filter((d) => !running.includes(d));
      const left = before + prize + world - car - running.reduce((sum, d) => sum + market.contracts[d.id].salary, 0);
      // How many times the usual salaries the team could pay, and still have something for the year after.
      const could = Math.max(0, left - marketJson.contracts.reserve) / signing.reduce((sum, d) => sum + usual.get(d.id)!, 0);
      const pays = Math.min(could, 1 + 0.25 * Math.max(0, Math.min(2, could - RICH)));
      for (const d of signing) {
        market.contracts[d.id] = {
          until: year + (could < CAREFREE ? 1 : lasts(s.seed, d.id)),
          salary: tenths(Math.max(CONFIG.salary.min, usual.get(d.id)! * pays)),
        };
      }

      const paid = tenths(now.reduce((sum, d) => sum + market.contracts[d.id].salary, 0));
      const after = tenths(before + prize + world - car - paid);
      market.money[id] = after;
      accounts[id] = { before, prize, world, car, salaries: paid, after };
    }
  }
  return { market, accounts };
}
