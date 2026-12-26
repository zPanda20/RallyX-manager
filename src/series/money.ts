/**
 * Money and contracts. Every team of a regional season has money in the bank and every driver a
 * contract. They are paid once a year, in the winter (offSeason.ts). The numbers are in config/market.json,
 * and what a driver is worth comes from the shared driver market in race-manager-3d-engine.
 */
import { DEFAULT_MARKET, OIL_TYPES, usualSalary, type ContractStatus, type MarketConfig, type OilPartner } from 'race-manager-3d-engine/market';
import marketJson from '../../config/market.json';
import { carOf } from '../sim/cars';
import { createRng } from '../sim/rng';
import type { DriverDef, DriverRatings, TeamDef } from '../sim/types';
import { seedFrom } from './seeds';

export interface Contract {
  /** The last season it counts for, by year of the career. */
  until: number;
  /** For each season, in credits. */
  salary: number;
  /** Their place in the team. Missing: equal to the others. */
  status?: Exclude<ContractStatus, 'equal'>;
  /** The manufacturer that pays them, for a driver it has placed at one of its customer teams. */
  maker?: string;
}

export interface OilDeal {
  /** An oil partner from config/market.json. */
  partner: string;
  until: number;
}

/** A customer team's deal with the manufacturer of its cars. */
export interface MakerDeal {
  until: number;
  /** Seasons it has raced with each manufacturer. A long history makes it more likely to stay. */
  years: Record<string, number>;
}

export interface Money {
  /** By team id, with the season's cars and drivers paid for. */
  money: Record<string, number>;
  /** By driver id. */
  contracts: Record<string, Contract>;
  /** By team id. */
  oil: Record<string, OilDeal>;
  /** By team id, without the factory teams. */
  makers: Record<string, MakerDeal>;
  /** Car ids of the teams that no longer race the car in data/teams.json, by team id. */
  cars: Record<string, string>;
}

/** A team's winter, in credits. */
export interface Accounts {
  before: number;
  prize: number;
  /** For its drivers in the World Championship. */
  world: number;
  /** From its oil partner, for next season. The rest is for next season too. */
  oil: number;
  /** What its drivers bring along. */
  backing: number;
  car: number;
  salaries: number;
  after: number;
}

export type Wealth = keyof typeof marketJson.start;
export type Rated = { id: string; ratings: DriverRatings };

/** All cars are equal, so the market changes only how reliable they are. */
export const CONFIG: MarketConfig = {
  ...DEFAULT_MARKET,
  effects: { pace: false, reliability: true, fuel: false },
  maxSeasons: marketJson.contracts.maxSeasons,
  restless: marketJson.restless,
  weights: marketJson.weights,
  deals: { ...DEFAULT_MARKET.deals, weights: marketJson.makers.weights },
  oil: { ...DEFAULT_MARKET.oil, weights: { ...DEFAULT_MARKET.oil.weights, reliability: marketJson.oil.reliability } },
  midSeason: { ...DEFAULT_MARKET.midSeason, ...marketJson.midSeason },
  salary: marketJson.salary,
  prize: marketJson.prize,
};
/** How many teams a manufacturer has cars for. */
export const MAKER_TEAMS = marketJson.makers.teams;
export const WORLD_BONUS = marketJson.worldBonus;
export const PRICES: Record<string, number> = marketJson.carPrice;
export const OIL_PARTNERS = marketJson.oil.partners as OilPartner[];
/** Teams with an oil brand painted on their cars, which they never change. */
export const PAINTED: Partial<Record<string, string>> = marketJson.oil.painted;

/** Money is kept in tenths of a credit. */
export const tenths = (v: number): number => Math.round(v * 10) / 10;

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
export function salaries(all: Rated[]): Map<string, number> {
  const order = [...all].sort((a, b) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1));
  return new Map(order.map((d, i) => [d.id, tenths(usualSalary(1 - i / (order.length - 1), CONFIG))]));
}

/** What an oil partner pays a team with this many cars, for a season. */
export const oilPays = (p: OilPartner, cars: number): number => tenths(p.cash * OIL_TYPES[p.type].cash * cars);

export function oilPartner(id: string): OilPartner {
  const found = OIL_PARTNERS.find((p) => p.id === id);
  if (!found) throw new Error(`oil partner "${id}" is not in config/market.json`);
  return found;
}

/** What the oil partners do to the chance of a failure, by team id. */
export const engineRisks = (oil: Record<string, OilDeal>): Record<string, number> =>
  Object.fromEntries(Object.entries(oil).map(([team, d]) => [team, OIL_TYPES[oilPartner(d.partner).type].engineRisk]));

/** The start of a career. `all` has every driver there is, with or without a team. */
export function openingMoney(teams: TeamDef[], drivers: DriverDef[], all: Rated[], seed: number, year: number): Money {
  const usual = salaries(all);
  const { start, spread } = marketJson;
  /** A deal or contract made up to three seasons ago, or this year. */
  const ends = (name: string, seasons: number) => year + Math.floor(createRng(seedFrom(seed, name))() * seasons);
  const partnerOf = (t: TeamDef) => PAINTED[t.id] ?? OIL_PARTNERS[Math.floor(createRng(seedFrom(seed, `oil/${t.id}`))() * OIL_PARTNERS.length)].id;
  return {
    money: Object.fromEntries(teams.map((t) => [t.id, tenths(start[startsAs(t.id)].money + spread * (2 * createRng(seedFrom(seed, `money/${t.id}`))() - 1))])),
    contracts: Object.fromEntries(drivers.map((d) => [d.id, { until: ends(`contract/${d.id}`, CONFIG.maxSeasons), salary: usual.get(d.id)! }])),
    oil: Object.fromEntries(teams.map((t) => [t.id, { partner: partnerOf(t), until: ends(`oil/until/${t.id}`, CONFIG.oil.maxSeasons) }])),
    makers: Object.fromEntries(teams.filter((t) => !isFactory(t.id)).map((t) => [t.id, { until: ends(`maker/${t.id}`, CONFIG.deals.seasons.max), years: { [carOf(t).make]: marketJson.makers.history } }])),
    cars: {},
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
