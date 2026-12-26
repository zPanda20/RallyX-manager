/**
 * What a winter does to the drivers. Everybody gets a year older and their ratings move a little, some
 * retire, and newcomers join the free agents. All of it follows from the season's seed, so every page
 * works out the same winter. Who drives where next is settled after this, in offSeason.ts.
 */
import careerJson from '../../config/career.json';
import namesJson from '../../data/names.json';
import { DRIVERS, FREE_AGENTS } from '../sim/field';
import { createRng } from '../sim/rng';
import type { DriverDef, DriverRatings, FreeAgentDef } from '../sim/types';
import { overall } from './money';
import { REGIONS, regionOfTeam } from './regions';
import { withoutSeat } from './midSeason';
import { seasonDriver, seated, type SeasonRecord } from './season';
import { seedFrom } from './seeds';

const NAMES = namesJson.nationalities as Record<string, { first: string[]; last: string[] }>;
const RATINGS = Object.keys(careerJson.spread) as (keyof DriverRatings)[];

export interface Winter {
  /** Everyone who had a seat and races on, still in that seat. */
  drivers: DriverDef[];
  /** With the newcomers. */
  freeAgents: FreeAgentDef[];
  /** As they were in their last season. */
  retired: (DriverDef | FreeAgentDef)[];
  /** Ids of the free agents who are new to the game. */
  newcomers: string[];
  /** Ids of everybody who has ever retired, so that nobody gets their name. */
  gone: string[];
}

/** Everyone with a seat in a regional season, and in the other regions' too. */
export const everyone = (s: SeasonRecord): DriverDef[] => [s, ...(s.others ?? [])].flatMap((r) => seated(r).map((d) => seasonDriver(r, d.id)));

/** Everyone without a seat in any region, with those who lost theirs or only stood in. */
export const freeAgentsOf = (s: SeasonRecord): FreeAgentDef[] => [s, ...(s.others ?? [])].flatMap(withoutSeat);

/** Between -1 and 1 most of the time, about 0 on average, with a standard deviation of 1. */
const bell = (rng: () => number): number => (rng() + rng() + rng() + rng() + rng() + rng() - 3) * Math.SQRT2;

/** A driver's usual rating at an age. */
function typical(rating: keyof DriverRatings, age: number): number {
  const { ages } = careerJson;
  const at = careerJson.typical[rating];
  const i = Math.max(1, ages.findIndex((a) => a >= age));
  if (age <= ages[0]) return at[0];
  if (age >= ages[ages.length - 1]) return at[at.length - 1];
  return at[i - 1] + ((at[i] - at[i - 1]) * (age - ages[i - 1])) / (ages[i] - ages[i - 1]);
}

const whole = (v: number): number => Math.round(Math.max(careerJson.limits[0], Math.min(careerJson.limits[1], v)));

function yearOlder<T extends DriverDef | FreeAgentDef>(d: T, seed: number): T {
  const rng = createRng(seedFrom(seed, `winter/ratings/${d.id}`));
  const age = d.age ?? 30;
  const { keep, spread } = careerJson;
  const ratings = Object.fromEntries(RATINGS.map((k) =>
    [k, whole(typical(k, age + 1) + keep * (d.ratings[k] - typical(k, age)) + Math.sqrt(1 - keep * keep) * spread[k] * bell(rng))])) as unknown as DriverRatings;
  return { ...d, age: age + 1, ratings };
}

/** Lower case, without accents, and with - for everything that isn't a letter: "Åsa O'Neil" is "asa-o-neil". */
const idFrom = (name: string): string =>
  name.toLowerCase().replaceAll('ø', 'o').replaceAll('ł', 'l').replaceAll('ß', 'ss').replaceAll('æ', 'ae').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z]+/g, '-');

/** The first three letters of the surname, or the nearest thing that nobody has. */
function codeFor(first: string, last: string, taken: Set<string>): string {
  const letters = (text: string) => idFrom(text).replaceAll('-', '').toUpperCase();
  const [f, l] = [letters(first), letters(last)];
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const options = [l.slice(0, 3), ...[...l.slice(2)].map((c) => l.slice(0, 2) + c), f[0] + l.slice(0, 2), ...[...alphabet].map((c) => l.slice(0, 2) + c), ...[...alphabet].flatMap((b) => [...alphabet].map((c) => l[0] + b + c))];
  return options.find((c) => c.length === 3 && !taken.has(c))!;
}

/** Where a region's drivers come from: one entry for each driver of today, so common ones come up more. */
const originsIn = (region: string): string[] =>
  [...DRIVERS.filter((d) => regionOfTeam(d.team).id === region), ...FREE_AGENTS.filter((d) => d.region === region)].map((d) => d.nationality).filter((n) => NAMES[n]);

interface Taken { ids: Set<string>; codes: Set<string>; numbers: Set<string> }

function newcomer(region: string, rng: () => number, taken: Taken): FreeAgentDef {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  const origins = originsIn(region);
  for (;;) {
    const nationality = pick(origins);
    const first = pick(NAMES[nationality].first);
    const last = pick(NAMES[nationality].last);
    const id = idFrom(`${first} ${last}`);
    const number = 100 + Math.floor(rng() * 900);
    if (taken.ids.has(id) || taken.numbers.has(String(number))) continue;
    const [from, to] = careerJson.newcomers.ages;
    const age = from + Math.floor(rng() * (to - from + 1));
    const code = codeFor(first, last, taken.codes);
    const ratings = Object.fromEntries(RATINGS.map((k) => [k, whole(typical(k, age) + careerJson.spread[k] * bell(rng))])) as unknown as DriverRatings;
    taken.ids.add(id);
    taken.codes.add(code);
    taken.numbers.add(String(number));
    return { id, region, name: `${first} ${last}`, nationality, age, code, number, ratings };
  }
}

export function winterAfter(s: SeasonRecord): Winter {
  if (s.region === undefined || !s.others) throw new Error('only a regional season has a next one');
  const drivers = everyone(s);
  const free = freeAgentsOf(s);
  const all = [...drivers, ...free];
  const middle = all.map(overall).sort((a, b) => a - b)[all.length >> 1];
  const { after, perYear, weaker, better } = careerJson.retirement;
  const stops = new Set(all.filter((d) => {
    const chance = ((d.age ?? 30) - after) * perYear * (overall(d) < middle ? weaker : better);
    return createRng(seedFrom(s.seed, `winter/retires/${d.id}`))() < chance;
  }).map((d) => d.id));
  const retired = all.filter((d) => stops.has(d.id));
  const gone = [...(s.gone ?? []), ...stops];

  const staying = drivers.filter((d) => !stops.has(d.id)).map((d) => yearOlder(d, s.seed));
  const pool = free.filter((d) => !stops.has(d.id)).map((d) => yearOlder(d, s.seed));
  const racing = [...staying, ...pool];
  const taken: Taken = {
    ids: new Set([...DRIVERS, ...FREE_AGENTS, ...racing].map((d) => d.id).concat(gone)),
    codes: new Set(racing.map((d) => d.code)),
    numbers: new Set(racing.map((d) => String(d.number))),
  };
  // Everyone who retires makes room for a newcomer, in the region with the fewest drivers to choose from.
  const waiting = new Map(REGIONS.map((r) => [r.id, pool.filter((d) => d.region === r.id).length]));
  const rng = createRng(seedFrom(s.seed, 'winter/newcomers'));
  const newcomers = retired.map(() => {
    const [region, n] = [...waiting].reduce((a, b) => (b[1] < a[1] ? b : a));
    waiting.set(region, n + 1);
    return newcomer(region, rng, taken);
  });

  return { drivers: staying, freeAgents: [...pool, ...newcomers], retired, newcomers: newcomers.map((d) => d.id), gone };
}
