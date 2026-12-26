/**
 * What happens between two seasons. Everybody gets a year older and their ratings move a little, some
 * drivers retire, the best free agents of the region take their seats, and newcomers join the free
 * agents. All of it follows from the season's seed, so every page works out the same winter.
 */
import careerJson from '../../config/career.json';
import namesJson from '../../data/names.json';
import { DRIVERS, FREE_AGENTS } from '../sim/field';
import { createRng } from '../sim/rng';
import type { DriverDef, DriverRatings, FreeAgentDef } from '../sim/types';
import { moneyAfter, overall, type Accounts, type Money } from './money';
import { REGIONS, regionOfTeam } from './regions';
import { seasonDriver, seasonState, type SeasonRecord } from './season';
import { seedFrom } from './seeds';

const NAMES = namesJson.nationalities as Record<string, { first: string[]; last: string[] }>;
const RATINGS = Object.keys(careerJson.spread) as (keyof DriverRatings)[];

export interface Winter {
  /** Everyone with a seat next season, and the free agents. */
  drivers: DriverDef[];
  freeAgents: FreeAgentDef[];
  /** As they were in their last season. */
  retired: (DriverDef | FreeAgentDef)[];
  /** Free agents who got the seat of someone who retired. */
  signed: { driver: string; replaces: string }[];
  /** Ids of the free agents who are new to the game. */
  newcomers: string[];
  /** Ids of everybody who has ever retired, so that nobody gets their name. */
  gone: string[];
  /** What every team has and every driver earns next season. */
  market: Money;
  /** By team id, how its money got there. */
  accounts: Record<string, Accounts>;
}

/** All drivers of a regional season, with the other regions' too. */
export const everyone = (s: SeasonRecord): DriverDef[] => [s, ...(s.others ?? [])].flatMap((r) => r.drivers.map((d) => seasonDriver(r, d.id)));

/** Seasons from before free agents have today's. */
export function freeAgentsOf(s: SeasonRecord): FreeAgentDef[] {
  if (s.freeAgents) return s.freeAgents;
  const driving = new Set(everyone(s).map((d) => d.id));
  return FREE_AGENTS.filter((d) => !driving.has(d.id));
}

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

  let pool = free.filter((d) => !stops.has(d.id)).map((d) => yearOlder(d, s.seed));
  const next = new Map(drivers.filter((d) => !stops.has(d.id)).map((d) => [`${d.team}/${d.seat}`, yearOlder(d, s.seed)]));

  // The better a team finished, the earlier it chooses.
  const signed: Winter['signed'] = [];
  for (const region of [s, ...s.others]) {
    for (const team of seasonState(region).teams) {
      for (const old of drivers.filter((d) => d.team === team.id && stops.has(d.id)).sort((a, b) => a.seat - b.seat)) {
        const best = pool.filter((d) => d.region === region.region).sort((a, b) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1))[0];
        if (!best) throw new Error(`no free agent left in ${region.region}`);
        pool = pool.filter((d) => d !== best);
        const { region: _from, ...driver } = best;
        next.set(`${old.team}/${old.seat}`, { ...driver, team: old.team, seat: old.seat });
        signed.push({ driver: best.id, replaces: old.id });
      }
    }
  }

  const racing = [...next.values(), ...pool];
  const taken: Taken = {
    ids: new Set([...DRIVERS, ...FREE_AGENTS, ...racing].map((d) => d.id).concat(gone)),
    codes: new Set(racing.map((d) => d.code)),
    numbers: new Set(racing.map((d) => String(d.number))),
  };
  const newcomers = REGIONS.flatMap((r) => {
    const rng = createRng(seedFrom(s.seed, `winter/newcomers/${r.id}`));
    const left = retired.filter((d) => ('team' in d ? regionOfTeam(d.team).id : d.region) === r.id).length;
    return Array.from({ length: left }, () => newcomer(r.id, rng, taken));
  });

  // In the order of the season before: the order decides nothing, but it keeps teammates together.
  const seated = drivers.map((d) => next.get(`${d.team}/${d.seat}`)!);
  const freeAgents = [...pool, ...newcomers];
  return {
    drivers: seated,
    freeAgents,
    ...moneyAfter(s, seated, freeAgents),
    retired,
    signed,
    newcomers: newcomers.map((d) => d.id),
    gone,
  };
}
