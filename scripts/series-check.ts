/**
 * npm run series-check -- [season seed] [--quick]
 * Checks the event format:
 *   1. field sizes from 16 to 80 with made-up results (retirements, ties), no sim
 *   2. the regions, and made-up seasons with their World Championships: entries, standings, calendar, saving and loading after every race
 *   3. careers: five seasons in a row with off-seasons, and 40 winters
 *   4. a full regional season through the real race sim (--quick stops after the first event)
 * Exits with an error if anything is wrong.
 */
import { isDeepStrictEqual } from 'node:util';
import { carOf, CARS } from '../src/sim/cars';
import { DRIVERS, FREE_AGENTS, TEAMS } from '../src/sim/field';
import { KNOBS } from '../src/sim/knobs';
import { initPhysics } from '../src/sim/physics';
import { createSimContext, simulateRace } from '../src/sim/raceSim';
import { createRng } from '../src/sim/rng';
import { Track } from '../src/track/track';
import { TRACKS, trackDef } from '../src/track/tracks';
import type { MarketDecision } from 'race-manager-3d-engine/market';
import { setupFromSpec, type RaceOutcome } from '../src/contracts/raceSpec';
import marketJson from '../config/market.json';
import driverIds from '../data/driverIds.json';
import liveryFile from '../liveries/liveries.json';
import { FORMAT, POINTS, pointsFor, type OldPointsConfig, type PointsTable } from '../src/series/config';
import { eventShape, eventState, recordResult, rowsFromResults, type EventRecord, type EventState, type RacePlan, type RaceRow } from '../src/series/format';
import { makeOf } from '../src/series/manufacturers';
import { REGIONS, roundsIn, seasonTracks } from '../src/series/regions';
import { applyOtherOutcome, joinOthers, otherRaces } from '../src/series/others';
import { decideSeat, seatQuestions, withoutSeat } from '../src/series/midSeason';
import { placesPerRegion, qualifiers, startWorld } from '../src/series/world';
import { isComplete, nextSeason, withMakers, withMidSeason, yearOf } from '../src/series/career';
import { carPrice, entryDraw, isFactory, MAKER_TEAMS, OIL_PARTNERS, oilPartner, oilPays, overall, PAINTED, PRICES, prizeFor, type Money } from '../src/series/money';
import { available, backingOf, decide, ending, interest, left, openSeats, outOfReach, paidBy, question, runOffSeason, settled, teamOf } from '../src/series/offSeason';
import { everyone, freeAgentsOf, winterAfter } from '../src/series/winter';
import { clearSlot, continueSeason, listSlots, readSlot, SAVE_VERSION, startSeason, writeSlot } from '../src/series/saves';
import { addPlayerCar, applyOutcome, championshipName, createSeason, entryChoice, eventName, liveryChoice, playerDrivers, racing, seasonState, seasonTeam, seated, specFor, teamAt, wearLivery, type SeasonRecord, type SeasonState } from '../src/series/season';
import { shuffled } from '../src/series/seeds';
import { RacePool } from './series-pool';
import type { CarResult, DriverDef, TeamDef } from '../src/sim/types';

const args = process.argv.slice(2);
const quick = args.includes('--quick');
const seasonSeed = Number(args.find((a) => !a.startsWith('--')) ?? 1);

let checks = 0;
const failures: string[] = [];
function check(ok: boolean, what: string) {
  checks++;
  if (!ok) failures.push(what);
}
const sameSet = (a: string[], b: string[]) => a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));

/** Everything that must hold for a finished event, whoever won it. */
function checkEvent(ev: EventRecord, st: EventState) {
  const n = ev.seeding.length;
  const at = `${ev.id} (${n} drivers)`;
  const { shape } = st;
  const stage = (key: string) => st.stages.find((s) => s.key === key);
  const inStage = (key: string) => (stage(key)?.races ?? []).flatMap((r) => r.grid!);
  const finishers = (key: string, from: number, to: number) =>
    (stage(key)?.races ?? []).flatMap((r) => r.result!.filter((x) => x.position >= from && x.position <= to).map((x) => x.driverId));

  check(st.nextRace === null && st.stages.every((s) => s.done), `${at}: not finished`);
  for (const s of st.stages) for (const r of s.races) {
    check(r.grid!.length === r.size, `${r.id}: ${r.grid!.length} cars, planned ${r.size}`);
    check(sameSet(r.grid!, r.result!.map((x) => x.driverId)), `${r.id}: result and grid have different drivers`);
  }
  const heatKeys = st.stages.filter((s) => s.round === 'heat').map((s) => s.key);
  check(heatKeys.length === FORMAT.heats.rounds, `${at}: wrong number of heat rounds`);
  for (const k of heatKeys) check(sameSet(inStage(k), ev.seeding), `${at}: ${k} doesn't have every driver exactly once`);

  checkHeatGrids(ev, st);

  // Heat points, counted again from the raw results.
  for (const h of st.heatRanking) {
    const want = heatKeys.flatMap((k) => stage(k)!.races.flatMap((r) => r.result!)).filter((r) => r.driverId === h.driverId)
      .reduce((a, r) => a + pointsFor(POINTS.heat, r.position, r.dnf), 0);
    check(h.points === want, `${at}: ${h.driverId} has ${h.points} heat points, expected ${want}`);
  }
  check(st.heatRanking.every((h, i) => h.rank === i + 1 && (i === 0 || st.heatRanking[i - 1].points >= h.points)), `${at}: heat ranking out of order`);

  // Who goes through, worked out again from the results.
  const ranked = st.heatRanking.map((h) => h.driverId);
  check(sameSet(inStage('quarter'), ranked.slice(0, shape.quarterCars)), `${at}: the quarter-finals aren't the top ${shape.quarterCars} on heat points`);
  check(sameSet(inStage('semi'), finishers('quarter', 1, shape.quarterAdvance)), `${at}: wrong drivers in the semis`);
  const direct = finishers('semi', 1, shape.semiAdvance);
  const lcq = inStage('lcq');
  const fromSemis = lcq.slice(0, shape.lcqFromSemis);
  const fromPoints = lcq.slice(shape.lcqFromSemis);
  check(new Set(lcq).size === lcq.length && !lcq.some((id) => direct.includes(id)), `${at}: a finalist or a repeat in the Last Chance Qualifier`);
  check(sameSet(fromSemis, finishers('semi', shape.semiAdvance + 1, shape.semiAdvance + FORMAT.lastChance.fromEachSemi)), `${at}: wrong drivers in the Last Chance Qualifier from the semis`);
  const others = ranked.filter((id) => !direct.includes(id) && !fromSemis.includes(id));
  check(sameSet(fromPoints, others.slice(0, shape.lcqFromPoints)), `${at}: wrong drivers in the Last Chance Qualifier on heat points`);
  check(sameSet(inStage('final'), [...direct, ...finishers('lcq', 1, shape.lcqAdvance)]), `${at}: wrong drivers in the final`);
  check(finishers('semi', 1, 1).includes(inStage('final')[0]), `${at}: final pole isn't a semi-final winner`);

  // The classification.
  const c = st.classification!;
  check(sameSet(c.map((x) => x.driverId), ev.seeding), `${at}: classification doesn't have every driver exactly once`);
  check(c.every((x, i) => x.position === i + 1), `${at}: classification positions have gaps`);
  const entered: [string, string[]][] = [['final', inStage('final')], ['lcq', lcq], ['semi', inStage('semi')], ['quarter', inStage('quarter')], ['heats', ev.seeding]];
  check(c.every((x) => x.reached === entered.find(([, ids]) => ids.includes(x.driverId))![0]), `${at}: a driver has the wrong stage reached`);
  const final = stage('final')!.races[0].result!.map((r) => r.driverId);
  const { fromFinal, byPosition } = POINTS.championship;
  check(c.slice(0, fromFinal).map((x) => x.driverId).join() === final.slice(0, fromFinal).join(), `${at}: the top ${fromFinal} isn't the finishing order of the final`);

  // Event points, counted again over every race.
  const tables: [string, PointsTable][] = [...heatKeys.map((k): [string, PointsTable] => [k, POINTS.heat]), ['quarter', POINTS.quarter], ['semi', POINTS.semi], ['lcq', POINTS.lastChance], ['final', POINTS.final]];
  const total = racePoints(st, tables);
  check(c.every((x) => x.eventPoints === (total.get(x.driverId) ?? 0)), `${at}: a driver's event points don't add up`);
  check(st.eventRanking!.every((x, i) => x.points === (total.get(x.driverId) ?? 0) && x.rank === i + 1), `${at}: the event points ranking is wrong`);
  check(c.every((x, i) => i <= fromFinal || c[i - 1].eventPoints! >= x.eventPoints!), `${at}: places after the top ${fromFinal} don't go by event points`);
  check(c.every((x, i) => x.points === (byPosition[i] ?? 0)), `${at}: championship points don't go by place`);
}

/** Points per driver over these stages, from the raw results. */
function racePoints(st: EventState, tables: [string, PointsTable][]): Map<string, number> {
  const out = new Map<string, number>();
  for (const [key, table] of tables) {
    for (const r of st.stages.find((s) => s.key === key)!.races.flatMap((x) => x.result!)) {
      out.set(r.driverId, (out.get(r.driverId) ?? 0) + pointsFor(table, r.position, r.dnf));
    }
  }
  return out;
}

/** The points of seasons started before every race gave event points. */
const OLD_POINTS: OldPointsConfig = {
  heat: { byPosition: [15, 12, 10, 8, 7, 6, 5, 4, 3, 2], dnfScores: false },
  championship: {
    semi: { byPosition: [6, 5, 4, 3, 2, 1], dnfScores: false },
    final: { byPosition: [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3], dnfScores: true },
  },
};

/** The same results in a season from before: nobody is placed ahead of a driver who got further, and semis and final give the points. */
function checkOldPoints(ev: EventRecord) {
  const st = eventState(ev, FORMAT, OLD_POINTS);
  const c = st.classification!;
  const depth = ['final', 'lcq', 'semi', 'quarter', 'heats'];
  check(st.eventRanking === null && c.every((x) => x.eventPoints === undefined), `${ev.id}: an older season got event points for every race`);
  check(c.every((x, i) => i === 0 || depth.indexOf(c[i - 1].reached) <= depth.indexOf(x.reached)), `${ev.id}: an older season places someone ahead of a driver who got further`);
  const want = racePoints(st, [['semi', OLD_POINTS.championship.semi], ['final', OLD_POINTS.championship.final]]);
  check(c.every((x) => x.points === (want.get(x.driverId) ?? 0)), `${ev.id}: an older season's championship points changed`);
}

/** Heat 1 is a draw, heat 2 turns it round, heat 3 goes by the championship and heat 4 by event points. */
function checkHeatGrids(ev: EventRecord, st: EventState) {
  const at = `${ev.id} (${ev.seeding.length} drivers)`;
  const grids = st.stages.filter((s) => s.round === 'heat').map((s) => s.races.map((r) => r.grid!));
  const starts = grids.map((races) => new Map(races.flatMap((g) => g.map((id, i) => [id, i + 1] as const))));
  const k = grids[0].length;
  const biggest = grids[0][0].length;
  const even = ev.seeding.length % k === 0;
  for (const id of ev.seeding) {
    const total = starts[0].get(id)! + starts[1].get(id)!;
    // With races of different sizes, the reversed start can be one place out.
    check(even ? total === biggest + 1 : total >= biggest && total <= biggest + 1, `${at}: ${id} started heats 1 and 2 from ${starts[0].get(id)} and ${starts[1].get(id)}`);
  }
  // With two small races, chance alone can pick the same split.
  if (k > 2 && biggest >= 8) check(!grids[1].some((g) => grids[0].some((old) => sameSet(g, old))), `${at}: a heat 2 race has the same cars as a heat 1 race`);
  const scorers = ev.scorers ?? 0;
  ev.seeding.slice(0, scorers).forEach((id, i) => check(starts[2].get(id) === Math.floor(i / k) + 1, `${at}: number ${i + 1} in the championship starts heat 3 from ${starts[2].get(id)}`));
  // Heat 4: the ranking after three rounds, worked out from an event that stops there.
  const three: EventRecord = { ...ev, results: Object.fromEntries(st.stages.slice(0, 3).flatMap((s) => s.races.map((r) => [r.id, r.result!]))) };
  eventState(three, FORMAT, POINTS).heatRanking.forEach((h, i) => check(starts[3].get(h.driverId) === Math.floor(i / k) + 1, `${at}: number ${i + 1} on heat points starts heat 4 from ${starts[3].get(h.driverId)}`));
}

async function runEvent(ev: EventRecord, run: (races: RacePlan[]) => RaceRow[][] | Promise<RaceRow[][]>): Promise<EventState> {
  for (;;) {
    const st = eventState(ev, FORMAT, POINTS);
    const stage = st.stages.find((s) => !s.done);
    if (!stage) return st;
    const rows = await run(stage.races);
    stage.races.forEach((r, i) => recordResult(ev, r, rows[i]));
  }
}

// --- 1. Every field size, made-up results -----------------------------------------------------

for (const gridSlots of [12, 15]) {
  for (let n = 16; n <= 80; n++) {
    const s = eventShape(FORMAT, n, gridSlots);
    check(Math.max(...s.heatRaces, ...s.quarterRaces, ...s.semiRaces, s.lcqFromSemis + s.lcqFromPoints, s.finalSize) <= gridSlots, `${n} drivers: a race is bigger than a ${gridSlots}-car grid`);
    if (n >= FORMAT.entry.min && n <= FORMAT.entry.max) {
      check(Math.min(...s.heatRaces) >= 10, `${n} drivers: a heat race has fewer than 10 cars`);
      check(s.quarterRaces.join() === '12,12,12,12' && s.semiRaces.join() === '12,12' && s.lcqFromSemis === 10 && s.lcqFromPoints === (gridSlots === 15 ? 4 : 2), `${n} drivers: wrong knockout sizes`);
      check(s.finalSize === (gridSlots === 15 ? 13 : 12), `${n} drivers: final of ${s.finalSize}`);
    }
    for (let k = 0; k < 8; k++) {
      const rng = createRng(n * 1000 + k * 2 + (gridSlots === 15 ? 1 : 0));
      const ev: EventRecord = { id: `fake${k}-n${n}-g${gridSlots}`, gridSlots, seeding: shuffled(Array.from({ length: n }, (_, i) => `d${i + 1}`), rng), results: {} };
      const st = await runEvent(ev, (races) => races.map((race) => {
        const order = shuffled(race.grid!, rng);
        const out = rng() < 0.3 ? 1 + Math.floor(rng() * 3) : 0;
        return order.map((driverId, i) => {
          const dnf = i >= order.length - out;
          // Rounded laps, so that ties on every count do happen.
          return { driverId, position: i + 1, dnf, time: dnf ? null : 200 + i, penalty: 0, bestLap: dnf ? null : 45 + Math.floor(rng() * 3), jokerLap: 1 };
        });
      }));
      checkEvent(ev, st);
      checkOldPoints(ev);
      check(JSON.stringify(eventState(JSON.parse(JSON.stringify(ev)), FORMAT, POINTS)) === JSON.stringify(st), `${ev.id}: a saved and loaded event gives a different state`);
    }
  }
}
console.log('Field sizes 16 to 80: 1,040 made-up events checked.');

// --- 2. Made-up seasons -------------------------------------------------------------------------

/** Everything that must hold for the championship tables, counted again from the events. */
function checkStandings(s: SeasonRecord, st: SeasonState) {
  const done = st.events.filter((e) => e.classification);
  const want = new Map<string, number>();
  for (const c of done.flatMap((e) => e.classification!)) want.set(c.driverId, (want.get(c.driverId) ?? 0) + c.points);
  const total = [...want.values()].reduce((a, b) => a + b, 0);
  check(sameSet(st.drivers.map((d) => d.id), s.drivers.map((d) => d.id)), `${s.id}: standings don't have every driver exactly once`);
  check(st.drivers.every((d) => d.points === (want.get(d.id) ?? 0)), `${s.id}: a driver's championship points don't add up`);
  for (const t of st.teams) {
    const p = done.flatMap((e, i) => e.classification!.filter((c) => teamAt(s, c.driverId, i) === t.id)).reduce((a, c) => a + c.points, 0);
    check(t.points === p, `${s.id}: team ${t.id} has ${t.points} points, its drivers have ${p}`);
  }
  for (const table of [st.drivers, st.teams]) {
    check(table.reduce((a, x) => a + x.points, 0) === total, `${s.id}: standings don't add up to the points handed out`);
    check(table.reduce((a, x) => a + x.wins, 0) === done.length, `${s.id}: wins don't add up to the events run`);
    check(table.every((x, i) => x.position === i + 1 && (i === 0 || table[i - 1].points >= x.points)), `${s.id}: standings out of order`);
    check(table.every((x) => x.events.reduce((a, p) => a + p, 0) === x.points), `${s.id}: points per event don't add up`);
  }
}

class MemoryStore {
  private data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
  removeItem(k: string) { this.data.delete(k); }
}

/** A save as version 1 made it, with drivers' old ids and no seats, comes back as the season it was. */
function checkVersion1(s: SeasonRecord, store: MemoryStore) {
  const oldIds = new Map(Object.entries(driverIds).map(([old, id]) => [id, old]));
  const load = (whole: SeasonRecord) => {
    const season = withMakers(withMidSeason(whole));
    const old = JSON.stringify(whole).replace(/"seat":\d,/g, '').replace(/"([^"]*)"/g, (text, id: string) => (oldIds.has(id) ? `"${oldIds.get(id)}"` : text));
    check(old.includes('-driver-1"') && !old.includes('"seat"') && !old.includes(`"${season.drivers[0].id}"`), `${s.id}: the version 1 save was not made right`);
    store.setItem('rx.save.5', `{"version":1,"savedAt":"","season":${old}}`);
    const slot = readSlot(5, store);
    return slot.status === 'ok' && isDeepStrictEqual(slot.season, JSON.parse(JSON.stringify(season)));
  };
  check(load(s), `${s.id}: a version 1 save came back different`);
  // Drivers keep their seats when their teammates aren't all there.
  check(load({ ...s, drivers: s.drivers.filter((_, i) => i % 3 === 0) }), `${s.id}: part of a team came back in other seats`);
  clearSlot(5, store);
}

const noMakers = { makers: undefined, cars: undefined };
const noMidSeason = { freeAgents: undefined, midSeason: undefined, ...noMakers };

/** Saves from before money, oil partners, deals with manufacturers or changes during a season get what they lack: the same every time, and nothing else changes. */
function checkBeforeMoney(s: SeasonRecord, store: MemoryStore) {
  for (const [version, missing] of [[2, { money: undefined, contracts: undefined, oil: undefined, ...noMidSeason }], [3, { oil: undefined, ...noMidSeason }], [4, noMidSeason], [5, noMakers]] as const) {
    const without = (r: SeasonRecord): SeasonRecord => ({ ...r, ...missing, ...(r.others ? { others: r.others.map(without) } : {}) });
    const old = JSON.stringify({ version, savedAt: '', season: without(s) });
    const load = () => {
      store.setItem('rx.save.5', old);
      const slot = readSlot(5, store);
      if (slot.status !== 'ok') throw new Error(`a version ${version} save could not be read`);
      return slot.season;
    };
    const got = load();
    checkMoney(got);
    check(JSON.stringify(load()) === JSON.stringify(got), `${s.id}: a version ${version} save got something else the second time`);
    check(isDeepStrictEqual(JSON.parse(JSON.stringify(without(got))), JSON.parse(JSON.stringify(without(s)))), `${s.id}: something else changed in a version ${version} save`);
  }
  clearSlot(5, store);
}

/** Every team has money, an oil partner and cars, and every driver a contract that counts this season. */
function checkMoney(s: SeasonRecord) {
  const regions = [s, ...(s.others ?? [])];
  const makes = regions.flatMap((r) => r.teams.map((t) => makeOf(r, t.id)));
  check(!s.others || Object.keys(PRICES).every((m) => makes.includes(m) && makes.filter((x) => x === m).length <= MAKER_TEAMS), `${s.id}: a manufacturer without teams, or with too many`);
  for (const r of regions) {
    check(sameSet(Object.keys(r.makers!), r.teams.filter((t) => !isFactory(t.id)).map((t) => t.id)) && Object.values(r.makers!).every((m) => m.until >= yearOf(s) && m.until < yearOf(s) + 3), `${r.id}: a wrong deal with a manufacturer`);
    check(Object.entries(r.cars!).every(([id, car]) => !isFactory(id) && CARS.some((c) => c.id === car) && TEAMS.find((t) => t.id === id)!.car !== car), `${r.id}: a wrong car`);
    check(sameSet(Object.keys(r.money!), r.teams.map((t) => t.id)) && Object.values(r.money!).every(Number.isFinite), `${r.id}: not every team has money`);
    check(r.teams.every((t) => {
      const { partner, until } = r.oil![t.id];
      return OIL_PARTNERS.some((p) => p.id === partner) && until >= yearOf(s) && until < yearOf(s) + 3 && (!PAINTED[t.id] || PAINTED[t.id] === partner);
    }) && Object.keys(r.oil!).length === r.teams.length, `${r.id}: a wrong oil partner`);
    check(sameSet(Object.keys(r.contracts!), seated(r).map((d) => d.id)) && seated(r).length === r.teams.length * 4, `${r.id}: not one contract for every seat`);
    check(Object.values(r.contracts!).every((c) => c.until >= yearOf(s) && c.until < yearOf(s) + 3 && c.salary >= 0 && c.salary <= 50), `${r.id}: an impossible contract`);
  }
}

function fakeOutcome(id: string, cars: number, rng: () => number): RaceOutcome {
  const results: CarResult[] = shuffled(Array.from({ length: cars }, (_, i) => i), rng).map((car, i) => ({
    car, position: i + 1, finishTime: 200 + i, penalty: 0, totalTime: 200 + i, lapTimes: [], bestLap: 45 + rng(), jokerLap: 1, gridPosition: car + 1, status: 'finished',
    // About as many as in a real race, and as rarely a very hard one.
    ...(rng() < 0.08 ? { hits: [{ car: (car + 1 + Math.floor(rng() * (cars - 1))) % cars, speed: 5 + 17 * rng() ** 10 }] } : {}),
  }));
  return { specId: id, results, skipped: true };
}

// Every team and track is in exactly one region, and each region can fill an event.
check(sameSet(REGIONS.flatMap((r) => r.teams), TEAMS.map((t) => t.id)), 'the regions don\'t have every team exactly once');
check(sameSet(REGIONS.flatMap((r) => r.tracks), TRACKS.map((t) => t.id)), 'the regions don\'t have every track exactly once');
const known = [...DRIVERS, ...FREE_AGENTS];
for (const key of ['id', 'name', 'code', 'number'] as const) check(new Set(known.map((d) => String(d[key]))).size === known.length, `two drivers have the same ${key}`);
for (const d of known) check(d.age !== undefined && d.age >= 16 && d.age < 70, `${d.id}: no sensible age`);
for (const d of FREE_AGENTS) check(!('team' in d) && !('seat' in d) && REGIONS.some((r) => r.id === d.region), `${d.id}: a free agent needs a region and no team`);
for (const r of REGIONS) check(DRIVERS.filter((d) => r.teams.includes(d.team)).length >= FORMAT.regional!.entry, `${r.id}: too few drivers to fill an event`);

/** A regional season has its number of rounds, on different tracks of the region. */
function checkCalendar(s: SeasonRecord) {
  const { tracks } = REGIONS.find((r) => r.id === s.region)!;
  const visits = s.calendar.map((c) => c.trackId);
  check(visits.length === Math.min(FORMAT.regional!.rounds!, tracks.length) && new Set(visits).size === visits.length && visits.every((id) => tracks.includes(id)), `${s.id}: wrong tracks in the ${s.region} calendar`);
}

// The rotation: nobody sits out twice running, every track gets its turn, and a new track is raced straight away.
check(new Set(REGIONS.map((r) => roundsIn(r))).size === 1, 'the regions don\'t all have the same number of rounds');
for (const n of [5, 6, 7, 8]) {
  const tracks = Array.from({ length: n }, (_, i) => `t${i}`);
  const rounds = Math.min(6, n);
  const satOut = new Set<string>();
  let last: string[] = [];
  let resting: string[] = [];
  for (let year = 0; year < 200; year++) {
    const now = seasonTracks(tracks, 6, last, createRng(year));
    check(now.length === rounds && new Set(now).size === rounds && now.every((id) => tracks.includes(id)), `${n} tracks, year ${year}: raced ${now.join()}`);
    check(resting.every((id) => now.includes(id)), `${n} tracks, year ${year}: a track sat out twice running`);
    last = now;
    resting = tracks.filter((id) => !now.includes(id));
    resting.forEach((id) => satOut.add(id));
  }
  check(satOut.size === (n > 6 ? n : 0), `${n} tracks: ${satOut.size} of them ever sat out`);
  check(['new1', 'new2'].every((id) => seasonTracks([...tracks, 'new1', 'new2'], 6, last, createRng(n)).includes(id)), `${n} tracks: a new track sat out its first season`);
}

// Seasons started one after another, as the pages do it, in all three regions and with the slot deleted each time.
{
  const store = new MemoryStore();
  let before = new Map<string, string[]>();
  for (let year = 0; year < 12; year++) {
    startSeason(1, { seed: 900 + year, teamId: null, region: REGIONS[year % REGIONS.length].id }, store);
    const slot = readSlot(1, store);
    if (slot.status !== 'ok') throw new Error('a new season was not saved');
    const all = [slot.season, ...slot.season.others!];
    all.forEach(checkCalendar);
    const now = new Map(all.map((s) => [s.region!, s.calendar.map((c) => c.trackId)]));
    for (const r of REGIONS) check(r.tracks.every((id) => !before.has(r.id) || before.get(r.id)!.includes(id) || now.get(r.id)!.includes(id)), `${r.id}, year ${year}: a track sat out twice running`);
    before = now;
    clearSlot(1, store);
  }
  store.setItem('rx.lastTracks', '{oops');
  startSeason(1, { seed: 1, teamId: null, region: REGIONS[0].id }, store);
  check(readSlot(1, store).status === 'ok', 'a broken track history stops a new season');
}

function madeUpSeason(n: number): SeasonRecord {
  // Teams of up to 4 cars.
  const drivers: DriverDef[] = Array.from({ length: n }, (_, i) => ({ ...DRIVERS[i % DRIVERS.length], id: `d${i}`, team: `t${i >> 2}` }));
  const teams = Array.from({ length: Math.ceil(n / 4) }, (_, i) => ({ id: `t${i}`, name: `Team ${i}`, short: `T${i}`, colours: ['#fff', '#000'] as [string, string], car: 'rally-car-01' }));
  return createSeason({ seed: 100 + n, teamId: 't0', drivers, teams });
}
const madeUp = [
  ...[16, 34, 60, 72, 90, 108].map(madeUpSeason),
  ...REGIONS.map((r, i) => {
    const s = createSeason({ seed: 200 + i, teamId: r.teams[i], region: r.id });
    check(sameSet(s.teams.map((t) => t.id), r.teams) && s.drivers.every((d) => r.teams.includes(d.team)), `${r.id}: a season with teams from another region`);
    checkCalendar(s);
    return s;
  }),
];

const count = { rounds: 0, sacked: 0, poached: 0, injured: 0, lastChances: 0, asked: 0, decided: 0 };

/** Every change of driver has a reason the player can read, and everybody races for the team they are said to. */
function checkMidSeason(s: SeasonRecord, sackedByPlayer: Set<string>): void {
  const { changes, news, covers, before } = s.midSeason!;
  const rounds = seasonState(s).events.filter((e) => e.classification).length;
  check(!before && !Object.keys(covers).length, `${s.id}: something is left open after the last round`);
  check(sameSet([...s.drivers.map((d) => d.id), ...withoutSeat(s).filter((d) => !s.drivers.some((x) => x.id === d.id)).map((d) => d.id)], [...new Set([...s.drivers, ...withoutSeat(s)].map((d) => d.id))]), `${s.id}: a driver twice`);
  // Back from the last line-up to the first.
  const at = new Map(racing(s).map((d) => [d.id, `${d.team}/${d.seat}`]));
  for (let round = rounds; round >= 0; round--) {
    check(at.size === s.teams.length * 4 && new Set(at.values()).size === at.size, `${s.id}: not one driver for every seat in round ${round + 1}`);
    if (round < rounds) {
      check(s.events[round].seeding.every((id) => at.has(id)), `${s.id}: someone without a seat raced in round ${round + 1}`);
      check([...at].every(([id, seat]) => teamAt(s, id, round) === seat.split('/')[0]), `${s.id}: wrong teams in round ${round + 1}`);
    }
    const now = changes.filter((c) => c.after === round);
    const said = news.filter((n) => n.round === round);
    for (const c of now) {
      // Stand-ins leave quietly after the last round if their team wasn't in it.
      const over = round === rounds && news.some((n) => n.type === 'injured' && n.drivers.includes(c.driver));
      check(over || said.some((n) => ['sacked', 'signed', 'poached', 'injured', 'returned'].includes(n.type) && (n.drivers.includes(c.driver) || n.teams.some((t) => c.from?.startsWith(`${t}/`) && c.to?.startsWith(`${t}/`)))), `${s.id}: no news of why ${c.driver} went from ${c.from} to ${c.to} after round ${round}`);
      if (c.to) at.delete(c.driver);
    }
    for (const c of now) if (c.from) at.set(c.driver, c.from);
  }
  for (const n of news) {
    const [driver] = n.drivers;
    if (n.type === 'sacked') {
      check(n.round! >= 2 && n.round! <= 4 && !!n.facts.reason, `${s.id}: ${driver} was sacked after round ${n.round}`);
      const warned = news.some((x) => x.round! < n.round! && x.drivers[0] === driver && ['rumour', 'final-chance'].includes(x.type));
      // Losing the seat to a better stand-in comes without one.
      check(n.teams[0] === s.teamId ? sackedByPlayer.has(driver) : warned || Number(n.facts.coverPosition) < Number(n.facts.position), `${s.id}: ${driver} was sacked ${n.teams[0] === s.teamId ? 'without the player' : 'without a warning'} after round ${n.round}: ${JSON.stringify(news.filter((x) => x.drivers.includes(driver)))}`);
    }
    if (n.type === 'injured') {
      const out = Number(n.facts.rounds);
      check(out >= 1 && out <= 4 && s.events.slice(n.round!, n.round! + out).every((e) => !e.seeding.includes(driver)), `${s.id}: ${driver} raced while ruled out`);
    }
  }
  const said = (type: string) => news.filter((n) => n.type === type).length;
  count.rounds += rounds;
  count.sacked += said('sacked');
  count.poached += said('poached');
  count.injured += said('injured');
  count.lastChances += said('final-chance');
}

/** The player looks at every seat, tries somebody and sometimes changes their mind. Returns whom they replaced. */
function playSeats(s: SeasonRecord, rng: () => number): string[] {
  return seatQuestions(s).flatMap(({ seat }) => {
    // One decision can change who is free for the next.
    const q = seatQuestions(s).find((x) => x.seat === seat)!;
    count.asked++;
    check(q.seat.startsWith(`${s.teamId}/`) && q.chosen === null, `${s.id}: a wrong question about ${q.seat}`);
    if (!q.candidates.length) return [];
    const driver = q.candidates[Math.floor(rng() * q.candidates.length)];
    const before = JSON.stringify(s);
    decideSeat(s, q.seat, { type: q.kind === 'injury' ? 'cover' : 'replace', seat: q.seat, driver });
    const now = racing(s).find((d) => `${d.team}/${d.seat}` === q.seat);
    check(now?.id === driver && seatQuestions(s).find((x) => x.seat === q.seat)?.chosen === driver, `${s.id}: ${driver} didn't get the seat ${q.seat}`);
    check(q.kind === 'injury' || !racing(s).some((d) => d.id === q.driver), `${s.id}: ${q.driver} was replaced and still races`);
    if (rng() < 0.5) {
      decideSeat(s, q.seat, null);
      check(JSON.stringify(s) === before, `${s.id}: taking a decision back left something behind`);
      return [];
    }
    count.decided++;
    return q.kind === 'injury' ? [] : [q.driver];
  });
}

/** Run the other regions as far as the player's season allows, with made-up results. */
function runOthers(s: SeasonRecord, rng: () => number) {
  const others = s.others ?? [];
  for (;;) {
    const open = otherRaces(s);
    if (!open.length) break;
    check(new Set(open.map((r) => r.id)).size === open.length, `${s.id}: the same race twice in the other regions`);
    // Any order, as the workers finish when they finish.
    for (const spec of shuffled(open, rng)) {
      const before = others.map((o) => seasonState(o).events.filter((e) => e.classification).length);
      const outcome = fakeOutcome(spec.id, spec.entries.length, rng);
      const roundDone = applyOtherOutcome(s, outcome);
      const after = others.map((o) => seasonState(o).events.filter((e) => e.classification).length);
      check(after.reduce((a, b) => a + b, 0) - before.reduce((a, b) => a + b, 0) === (roundDone ? 1 : 0), `${spec.id}: a round finished without saying so`);
      check(!applyOtherOutcome(s, outcome), `${spec.id}: the same outcome was taken twice`);
    }
  }
  for (const o of others) {
    const st = seasonState(o);
    const done = st.events.filter((e) => e.classification).length;
    checkStandings(o, st);
    check(done === s.events.length, `${o.id}: ${done} rounds run while the player is in round ${s.events.length}`);
    check(o.events.slice(0, done).every((e) => e.final!.length === FORMAT.regional!.entry && Object.keys(e.results).length === 0), `${o.id}: a finished round isn't kept as its classification only`);
  }
}

/** The best of each region go through, to one round per region, from zero points. */
function checkWorldStart(s: SeasonRecord): SeasonRecord {
  const all = [s, ...s.others!];
  const unfinished = JSON.parse(JSON.stringify(s)) as SeasonRecord;
  unfinished.others![1].events.pop();
  unfinished.others![1].events.push({ ...s.others![1].events[5], final: undefined });
  check(qualifiers(unfinished) === null, `${s.id}: the World Championship can start before every region has finished`);
  const world = startWorld(s);
  const want = all.flatMap((r) => seasonState(r).drivers.map((d) => d.id).filter((id) => seated(r).some((d) => d.id === id)).slice(0, 24));
  check(startWorld(s) === world && s.world === world, `${s.id}: the World Championship was started twice`);
  check(placesPerRegion(s) === 24 && sameSet(world.drivers.map((d) => d.id), want), `${world.id}: not the top 24 of each region`);
  check(world.calendar.length === 3 && all.every((r) => world.calendar.filter((c) => r.calendar.some((x) => x.trackId === c.trackId)).length === 1), `${world.id}: not one round per region`);
  check(seasonState(world).drivers.every((d) => d.points === 0) && world.events[0].scorers === 0 && world.events[0].seeding.length === 72, `${world.id}: doesn't start from zero with 72 cars`);
  check(sameSet(playerDrivers(world), playerDrivers(s).filter((id) => want.includes(id))), `${world.id}: wrong drivers for the player`);
  check(championshipName(world) === 'World Championship', `${world.id}: wrong name`);
  return world;
}

/** To the end, with made-up results. */
function finish(s: SeasonRecord, rng: () => number, betweenRounds = () => {}): void {
  for (;;) {
    betweenRounds();
    const { current, events } = seasonState(s);
    if (current === null) return;
    for (const r of events[current].stages.find((y) => !y.done)!.races) applyOutcome(s, fakeOutcome(r.id, r.size, rng));
  }
}

let biggestSave = 0;
let added = 0;
/** The World Championships join the list when their regional season ends. */
const parents = new Map<string, SeasonRecord>();
for (let s of madeUp) {
  const n = s.drivers.length;
  const rng = createRng(s.seed);
  check(joinOthers(s) === !!s.region && !joinOthers(s), `${s.id}: the other regions weren't added once`);
  if (s.others) check(sameSet([s, ...s.others].map((x) => x.region!), REGIONS.map((r) => r.id)), `${s.id}: wrong other regions`);
  const store = new MemoryStore();
  const entries = new Set<string>();
  const replaced = new Set<string>();
  let looked = 1;
  check(s.calendar.length === s.format.season.events, `${s.id}: wrong number of events`);
  check(TRACKS.length < 2 || s.calendar.every((c, i) => i === 0 || c.trackId !== s.calendar[i - 1].trackId), `${s.id}: the same track twice running`);
  for (;;) {
    if (s.midSeason && s.events.length > looked) {
      looked = s.events.length;
      for (const id of playSeats(s, rng)) replaced.add(id);
    }
    const st = seasonState(s);
    checkStandings(s, st);
    if (st.current === null) break;
    if (s.others && Object.keys(s.events[st.current].results).length === 2) runOthers(s, rng);
    const race = st.events[st.current].nextRace!;
    if (race.id.endsWith('heat1-r1')) {
      const entry = s.events[st.current].seeding;
      const { min, max, automatic } = s.format.entry;
      check(!s.region || entry.length === FORMAT.regional!.entry, `${race.id}: ${entry.length} cars in a regional event`);
      check(new Set(entry).size === entry.length && (n < min ? entry.length === n : entry.length >= min && entry.length <= Math.min(n, max)), `${race.id}: ${entry.length} cars entered`);
      // Whoever is ruled out isn't there, and the next in line is.
      const fit = new Set(racing(s).map((d) => d.id));
      const table = st.drivers.filter((d) => fit.has(d.id));
      if (st.current > 0) check(table.slice(0, automatic).every((d) => entry.includes(d.id)), `${race.id}: a driver in the top ${automatic} isn't entered`);
      // Bring the player's team up to the minimum, and check who made way.
      const auto = st.current > 0 ? table.slice(0, automatic).map((d) => d.id) : [];
      for (;;) {
        const { entered, canAdd, places } = entryChoice(s);
        check(places === Math.min(canAdd.length, Math.max(0, FORMAT.entry.playerMinimum - entered.length)), `${race.id}: wrong number of places for the player`);
        if (!places) break;
        addPlayerCar(s, canAdd[0]);
        added++;
      }
      const now = s.events[st.current].seeding;
      check(now.length === entry.length && new Set(now).size === now.length && auto.every((id) => now.includes(id)), `${race.id}: adding a player's car broke the entry list`);
      check(now.filter((id) => playerDrivers(s).includes(id)).length >= Math.min(FORMAT.entry.playerMinimum, playerDrivers(s).length), `${race.id}: the player has too few cars`);
      if (now !== entry) continue; // grids changed: read the race again
      entries.add(entry.join());
    }
    if (race.id.endsWith('heat3-r1')) {
      const ev = s.events[st.current];
      check(ev.scorers === ev.seeding.filter((id) => st.drivers.find((d) => d.id === id)!.points > 0).length, `${race.id}: wrong number of drivers with championship points`);
      if (st.current > 0) check(race.grid![0] === st.drivers.find((d) => ev.seeding.includes(d.id))!.id, `${race.id}: the championship leader isn't on pole in heat 3`);
    }
    const spec = specFor(s, race.id, './');
    const mine = race.grid!.filter((id) => playerDrivers(s).includes(id));
    check(sameSet(spec.focusDriverIds, mine), `${race.id}: wrong focus drivers`);
    const outcome = fakeOutcome(race.id, race.size, rng);
    check(applyOutcome(s, outcome), `${race.id}: the outcome wasn't taken`);
    check(entryChoice(s).places === 0 || Object.keys(s.events[s.events.length - 1].results).length === 0, `${race.id}: cars can be added after the first race`);
    check(!applyOutcome(s, outcome), `${race.id}: the same outcome was taken twice`);
    // Save, reload, carry on from the loaded copy.
    writeSlot(2, s, store);
    const slot = readSlot(2, store);
    check(slot.status === 'ok' && JSON.stringify(slot.season) === JSON.stringify(s), `${race.id}: saving and loading changed the season`);
    if (slot.status === 'ok') s = slot.season;
  }
  const st = seasonState(s);
  st.events.forEach((e, i) => checkEvent(s.events[i], e));
  check(st.events.length === s.calendar.length, `${s.id}: the season stopped early`);
  check(entries.size === s.calendar.length, `${s.id}: two events with the same entry list`);
  biggestSave = Math.max(biggestSave, store.getItem('rx.save.2')!.length);
  if (s.region) {
    checkMidSeason(s, replaced);
    for (const other of s.others!) checkMidSeason(other, new Set());
    const world = checkWorldStart(s);
    parents.set(world.id, s);
    madeUp.push(world);
  }
  const parent = parents.get(s.id);
  if (parent) biggestSave = Math.max(biggestSave, JSON.stringify({ ...parent, world: s }).length);
  check(listSlots(store).filter((x) => x.status === 'ok').length === 1, 'saving one slot touched another');
  store.setItem('rx.save.3', '{oops');
  store.setItem('rx.save.4', JSON.stringify({ version: SAVE_VERSION + 1, season: {} }));
  check(readSlot(3, store).status === 'broken' && readSlot(4, store).status === 'newer', 'a bad save was not spotted');
  if (s.region) {
    // Older versions had no changes during a season, so play one without them.
    const plain = createSeason({ seed: s.seed, teamId: s.teamId, region: s.region });
    joinOthers(plain);
    for (const r of [plain, ...plain.others!]) {
      Object.assign(r, noMidSeason);
      finish(r, rng);
    }
    checkVersion1(plain, store);
    checkBeforeMoney(plain, store);
  }
  clearSlot(2, store);
  check(readSlot(2, store).status === 'empty', 'a cleared slot is not empty');
}
check(added > 0, 'no season needed the player to add a car, so that was not tested');
console.log(`Seasons: ${madeUp.length} made-up seasons checked, ${REGIONS.length} of them regional and ${parents.size} World Championships, saved and reloaded after every race (biggest save ${Math.round(biggestSave / 1024)} KB).`);

// --- 3. Careers: one season after another -----------------------------------------------------------

/** To the end of its World Championship, with made-up results. */
function playOut(s: SeasonRecord, rng: () => number): void {
  const replaced = new Set<string>();
  finish(s, rng, () => playSeats(s, rng).forEach((id) => replaced.add(id)));
  for (const other of s.others!) finish(other, rng);
  for (const r of [s, ...s.others!]) checkMidSeason(r, replaced);
  check(!isComplete(s), `${s.id}: complete without a World Championship`);
  finish(startWorld(s), rng);
  check(isComplete(s), `${s.id}: not complete after the World Championship`);
}

/** Every seat has one driver, and nobody shares an id, a code or a number. */
function checkField(s: SeasonRecord): void {
  const seats = everyone(s);
  const all = [...seats, ...freeAgentsOf(s)];
  check(sameSet(seats.map((d) => `${d.team}/${d.seat}`), DRIVERS.map((d) => `${d.team}/${d.seat}`)), `${s.id}: not one driver for every seat`);
  check(all.length === DRIVERS.length + FREE_AGENTS.length, `${s.id}: ${all.length} drivers`);
  for (const key of ['id', 'code', 'number'] as const) check(new Set(all.map((d) => String(d[key]))).size === all.length, `${s.id}: two drivers with the same ${key}`);
  check(all.every((d) => d.age! >= 16 && Object.values(d.ratings).every((v) => Number.isInteger(v) && v >= 30 && v <= 99)), `${s.id}: an impossible age or rating`);
  check(freeAgentsOf(s).every((d) => !('team' in d) && REGIONS.some((r) => r.id === d.region)), `${s.id}: a free agent with a team, or without a region`);
  check(!s.gone!.some((id) => all.some((d) => d.id === id)), `${s.id}: someone who retired is back`);
}

/** A team with the car it runs that season, whatever its region. */
const teamIn = (s: SeasonRecord, id: string): TeamDef => seasonTeam([s, ...s.others!].find((r) => r.teams.some((t) => t.id === id))!, id);

/** Nobody's money appears or disappears, nobody loses a contract that runs on (though a manufacturer can move its own drivers), and the transfers are the ones that happened. */
function checkWinterMoney(s: SeasonRecord, next: SeasonRecord): void {
  const all = <K extends keyof Money>(x: SeasonRecord, key: K): Money[K] => Object.assign({}, ...[x, ...x.others!].map((r) => r[key]));
  const money = (x: SeasonRecord): Money => ({ money: all(x, 'money'), contracts: all(x, 'contracts'), oil: all(x, 'oil'), makers: all(x, 'makers'), cars: all(x, 'cars') });
  const [old, now] = [money(s), money(next)];
  const through = new Set(s.world!.drivers.map((d) => d.id));
  for (const r of [s, ...s.others!]) for (const t of seasonState(r).teams) {
    const drivers = everyone(next).filter((d) => d.team === t.id);
    const paid = drivers.reduce((sum, d) => sum + paidBy(now.contracts[d.id]) - backingOf(d.id), 0);
    const want = old.money[t.id] + prizeFor(t.position, 24, 4) + 3 * r.drivers.filter((d) => d.team === t.id && through.has(d.id)).length
      + oilPays(oilPartner(now.oil[t.id].partner), 4) - carPrice(teamIn(next, t.id)) - paid;
    // The prize, the oil money and the bank are each rounded to a tenth.
    check(Math.abs(now.money[t.id] - want) < 0.16, `${next.id}: ${t.id} has ${now.money[t.id]} credits, expected ${want}`);
    if (old.oil[t.id].until > yearOf(s)) check(JSON.stringify(now.oil[t.id]) === JSON.stringify(old.oil[t.id]), `${next.id}: ${t.id} dropped a running oil deal`);
  }
  const swapped = TEAMS.filter((t) => teamIn(s, t.id).car !== teamIn(next, t.id).car);
  check(sameSet(next.swaps!.map((x) => x.team), swapped.map((t) => t.id)) && next.swaps!.every((x) => carOf(teamIn(s, x.team)).make === x.from && carOf(teamIn(next, x.team)).make === x.to), `${next.id}: the swaps aren't the ones that happened`);
  check(swapped.every((t) => !isFactory(t.id) && old.makers[t.id].until <= yearOf(s)), `${next.id}: a team left a manufacturer too early`);
  swaps += swapped.length;
  const lost = new Set(swapped.map((t) => t.id));
  const was = new Map(everyone(s).map((d) => [d.id, d.team]));
  const is = new Map(everyone(next).map((d) => [d.id, d.team]));
  const gone = new Set(next.gone);
  check(Object.entries(old.contracts).every(([id, c]) => c.until <= yearOf(s) || gone.has(id) || (c.maker && (lost.has(was.get(id)!) || next.transfers!.some((t) => t.driver === id && t.reason === 'placed'))) || (is.get(id) === was.get(id) && JSON.stringify(now.contracts[id]) === JSON.stringify(c))), `${next.id}: a running contract changed`);
  const moved = [...new Set([...was.keys(), ...is.keys()])].filter((id) => !gone.has(id) && was.get(id) !== is.get(id));
  check(sameSet(next.transfers!.map((t) => t.driver), moved) && next.transfers!.every((t) => (was.get(t.driver) ?? null) === t.from && (is.get(t.driver) ?? null) === t.to), `${next.id}: the transfers aren't the ones that happened`);
}

let swaps = 0;
let offersMade = 0;
let offersTaken = 0;

/** An off-season with a player who makes all sorts of offers. What the screens tell them must come true. */
function playOffSeason(s: SeasonRecord, team: string, rng: () => number): void {
  s.offSeason = { team, steps: [] };
  const run = runOffSeason(s, winterAfter(s));
  const wanted = new Map<string, number>();
  for (let asks = question(run); asks; asks = question(run)) {
    const decisions: MarketDecision[] = [];
    const says = new Map<string, number>();
    let make: string | null = null;
    if (asks === 'makers') {
      const makes = Object.keys(PRICES).filter((m) => outOfReach(run, m) === null);
      make = makes[Math.floor(rng() * makes.length)];
      decisions.push({ type: 'manufacturer', team, manufacturer: make, seasons: 2 });
    } else if (asks === 'partners') decisions.push({ type: 'partner', team, partner: OIL_PARTNERS[Math.floor(rng() * OIL_PARTNERS.length)].id, seasons: 2 });
    else {
      const drivers = asks === 'retain' ? ending(run) : openSeats(run).map((seat, i) => ({ seat, driver: available(run)[i * 12 + Math.floor(rng() * 12)].id }));
      let budget = left(run);
      for (const { seat, driver } of drivers) {
        const offer = { salary: Math.max(1, Math.round(run.usual.get(driver)! * (0.7 + rng()) * 10) / 10), status: rng() < 0.5 ? 'equal' as const : 'support' as const };
        if (offer.salary > budget || rng() < 0.15) decisions.push({ type: 'no-offer', seat });
        else {
          budget = Math.floor((budget - offer.salary) * 10) / 10;
          says.set(driver, interest(run, driver, offer));
          decisions.push({ type: 'offer', seat, driver, seasons: 1 + Math.floor(rng() * 3), ...offer });
        }
      }
    }
    decide(run, decisions);
    check(make === null || (teamOf(run).manufacturer === make ? run.refused === null : run.refused === make), `${s.id}: asked for ${make}, got ${teamOf(run).manufacturer}`);
    s.offSeason.steps.push(decisions);
    check(sameSet(run.answers.map((a) => a.offer.driver), [...says.keys()]), `${s.id}: an offer got no answer`);
    for (const { offer, yes, to } of run.answers) {
      const likes = says.get(offer.driver)!;
      check(yes ? likes >= -1e-9 : likes < 1e-9 || to !== null, `${s.id}: ${offer.driver} ${yes ? 'said yes' : 'said no'}, but looked like ${likes.toFixed(3)}`);
      offersMade++;
      if (yes) {
        offersTaken++;
        wanted.set(offer.driver, offer.salary);
      }
    }
    // Halfway, the page is closed and opened again.
    const again = runOffSeason(JSON.parse(JSON.stringify(s)), winterAfter(s));
    check(JSON.stringify([again.state, again.answers]) === JSON.stringify([run.state, run.answers]), `${s.id}: the off-season went another way the second time`);
  }
  check(teamOf(run).seats.every((x) => x.driver !== null), `${s.id}: the off-season left the player a seat empty`);
  const { drivers, market } = settled(run);
  check([...wanted].every(([id, salary]) => market.contracts[id].salary === salary && drivers.find((d) => d.id === id)!.team === team), `${s.id}: a driver who said yes isn't in the team`);
}

// The draw for the entry list: the richest team's cars come first twice as often as the poorest's.
{
  const { drivers, money } = createSeason({ seed: 3, teamId: null, region: 'europe' });
  const order = Object.keys(money!).sort((a, b) => money![b] - money![a]);
  const rng = createRng(4);
  const first = new Map(order.map((id) => [id, 0]));
  const DRAWS = 40000;
  for (let i = 0; i < DRAWS; i++) {
    const drawn = entryDraw(drivers, money!, 2, rng);
    if (i === 0) check(sameSet(drawn, drivers.map((d) => d.id)), 'the entry draw loses drivers');
    const { team } = drivers.find((d) => d.id === drawn[0])!;
    first.set(team, first.get(team)! + 1);
  }
  const share = (teams: string[]) => teams.reduce((sum, id) => sum + first.get(id)!, 0) / DRAWS;
  // Chances fall evenly from 2 to 1 over the 24 teams, so the richest six have 11.35 of 36.
  check(Math.abs(share(order.slice(0, 6)) - 0.315) < 0.015 && Math.abs(share(order.slice(-6)) - 0.185) < 0.015, `the richest teams come first ${share(order.slice(0, 6))} of the time, the poorest ${share(order.slice(-6))}`);
  const listed = Object.values(marketJson.start).flatMap((x) => x.teams);
  check(sameSet(listed, TEAMS.map((t) => t.id)), 'config/market.json doesn\'t have every team exactly once');
  check(marketJson.factory.every((id) => listed.includes(id)) && TEAMS.every((t) => carPrice(t) >= 0), 'a factory team or a price is wrong in config/market.json');
}

{
  const store = new MemoryStore();
  startSeason(1, { seed: 77, teamId: 'red-bull', region: 'americas' }, store);
  const teams = ['red-bull', 'red-bull', 'mugen', 'mugen', 'audi-sport'];
  const load = () => {
    const slot = readSlot(1, store);
    if (slot.status !== 'ok') throw new Error('a career could not be read');
    return slot.season;
  };
  for (const [i, team] of teams.entries()) {
    const s = load();
    check(yearOf(s) === i + 1 && (s.past?.length ?? 0) === i, `${s.id}: not season ${i + 1}`);
    // Some calls to take along.
    const race = seasonState(s).events[0].nextRace!;
    s.calls[race.id] = Object.fromEntries(playerDrivers(s).map((id) => [id, { joker: 'late', aggression: 'clean', start: 'safe', setup: { surfaceBias: 0.5, suspension: 0 }, tyres: 'dry' }]));
    playOut(s, createRng(s.seed));
    if (i % 2 === 0) playOffSeason(s, team, createRng(s.seed + 1));
    const old = everyone(s);
    const before = JSON.stringify(s);
    // An older save has no ages and no free agents. It must be able to go on as well.
    const older = JSON.parse(before) as SeasonRecord;
    for (const d of [older, ...older.others!].flatMap((r) => r.drivers)) delete d.age;
    if (i === 0) checkField(nextSeason(older, team));
    continueSeason(1, s, team, store);
    check(JSON.stringify(s) === before, `${s.id}: starting the next season changed it`);
    const next = load();
    check(JSON.stringify(next) === JSON.stringify(nextSeason(s, team)), `${next.id}: the same season gives two different next ones`);
    checkField(next);
    checkMoney(next);
    // Swapped teams race their new car, also in the World Championship.
    for (const r of [next, ...next.others!]) {
      const spec = specFor(r, seasonState(r).events[0].nextRace!.id, './');
      check(spec.entries.every((e) => e.car === r.cars![e.driver.team]), `${r.id}: a team races the wrong car`);
    }
    check(isDeepStrictEqual(s.world!.cars, Object.assign({}, ...[s, ...s.others!].map((r) => r.cars))), `${s.id}: other cars in the World Championship`);
    checkWinterMoney(s, next);
    [next, ...next.others!].forEach(checkCalendar);
    const region = REGIONS.find((r) => r.teams.includes(team))!;
    check(next.region === region.id && next.teamId === team && sameSet([next, ...next.others!].map((r) => r.region!), REGIONS.map((r) => r.id)), `${next.id}: in the wrong region`);
    for (const r of [next, ...next.others!]) {
      const last = [s, ...s.others!].find((x) => x.region === r.region)!.calendar.map((c) => c.trackId);
      check(REGIONS.find((x) => x.id === r.region)!.tracks.every((id) => last.includes(id) || r.calendar.some((c) => c.trackId === id)), `${r.id}: a track sat out twice running`);
    }
    const now = [...everyone(next), ...freeAgentsOf(next)];
    check(old.every((d) => now.some((x) => x.id === d.id && x.age === d.age! + 1) || next.gone!.includes(d.id)), `${next.id}: a driver disappeared, or didn't get older`);
    check(playerDrivers(next).filter((id) => s.calls[race.id][id] && playerDrivers(s).includes(id)).every((id) => next.calls['last season'][id].joker === 'late'), `${next.id}: the player's calls weren't kept`);
    const { past } = next;
    const champion = seasonState(s.world!).drivers[0].id;
    check(past!.length === i + 1 && past![i].year === i + 1 && past![i].regions.length === 3 && past![i].world.driver === old.find((d) => d.id === champion)!.name, `${next.id}: wrong champions kept`);
    check(past![i].mine!.team === s.teamId, `${next.id}: the player's result wasn't kept`);
  }
  console.log(`Careers: ${teams.length} seasons in a row, saved and reloaded. A new season starts at ${Math.round(store.getItem('rx.save.1')!.length / 1024)} KB. The player's offers: ${offersTaken} of ${offersMade} taken. ${(swaps / teams.length).toFixed(1)} teams change manufacturer each winter.`);

  const { rounds, sacked, poached, injured, lastChances, asked, decided } = count;
  check(sacked > 0 && poached > 0 && injured > 0 && decided > 0 && sacked < lastChances / 2, `an odd set of changes during the seasons: ${JSON.stringify(count)}`);
  console.log(`During the seasons, per region and season: ${[lastChances, sacked, poached, injured].map((n) => (n * 6 / rounds).toFixed(1)).join(', ')} last chances, sackings, drivers poached and drivers injured. The player was asked ${asked} times and replaced someone ${decided} times.`);

  // Winter after winter: the grid must stay as old, as good and as varied as it is today.
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const today = [...DRIVERS, ...FREE_AGENTS];
  let drivers: DriverDef[] = DRIVERS;
  let freeAgents = FREE_AGENTS;
  let gone: string[] = [];
  let retired = 0;
  const WINTERS = 40;
  for (let year = 1; year <= WINTERS; year++) {
    const s = createSeason({ seed: 5000 + year, teamId: null, region: 'europe', drivers, freeAgents });
    joinOthers(s, {}, drivers, undefined, freeAgents);
    s.gone = gone;
    checkField(s);
    const winter = winterAfter(s);
    gone = winter.gone;
    retired += gone.length - s.gone!.length;
    // Without results there is no market, so the best free agents take the seats that are left.
    const pool = [...winter.freeAgents].sort((a, b) => overall(b) - overall(a));
    const seats = DRIVERS.filter(({ team, seat }) => !winter.drivers.some((d) => d.team === team && d.seat === seat));
    drivers = [...winter.drivers, ...seats.map(({ team, seat }): DriverDef => {
      const { region: _region, ...def } = pool.shift()!;
      return { ...def, team, seat };
    })];
    freeAgents = pool;
    const all = [...drivers, ...freeAgents];
    check(Math.abs(mean(all.map((d) => d.age!)) - mean(today.map((d) => d.age!))) < 2.5, `winter ${year}: the average age is ${mean(all.map((d) => d.age!)).toFixed(1)}`);
    for (const k of Object.keys(all[0].ratings) as (keyof DriverDef['ratings'])[]) check(Math.abs(mean(all.map((d) => d.ratings[k])) - mean(today.map((d) => d.ratings[k]))) < 3.5, `winter ${year}: the average ${k} has moved to ${mean(all.map((d) => d.ratings[k])).toFixed(1)}`);
  }
  console.log(`Winters: ${WINTERS} in a row, ${(retired / WINTERS).toFixed(1)} drivers retire in each.`);
}

// --- 4. The real sim ---------------------------------------------------------------------------

const code = new Map([...DRIVERS, ...FREE_AGENTS].map((d) => [d.id, d.code]));
/** Another seed, another region. */
const region = REGIONS[seasonSeed % REGIONS.length].id;
const season = createSeason({ seed: seasonSeed, teamId: null, region });
check(JSON.stringify(season) === JSON.stringify(createSeason({ seed: seasonSeed, teamId: null, region })), 'the same seed gives two different seasons');
const pool = new RacePool();
const t0 = performance.now();
let races = 0;
let dnfs = 0;
let penalties = 0;

async function realEvent(index: number): Promise<EventState> {
  for (;;) {
    const st = seasonState(season).events[index];
    const stage = st.stages.find((s) => !s.done);
    if (!stage) {
      checkEvent(season.events[index], st);
      return st;
    }
    const outcomes = await pool.run(stage.races.map((r) => specFor(season, r.id, './')));
    outcomes.forEach((outcome, i) => {
      const race = stage.races[i];
      const rows = rowsFromResults(race.grid!, outcome.results);
      const timed = rows.filter((r) => !r.dnf);
      races++;
      dnfs += rows.length - timed.length;
      penalties += rows.filter((r) => r.penalty > 0).length;
      check(timed.every((r, j) => j === 0 || timed[j - 1].time! <= r.time!), `${race.id}: finishers aren't in order of time with penalties`);
      check(rows.every((r, j) => !r.dnf || j >= timed.length), `${race.id}: a retired car is ahead of a finisher`);
      check(JSON.stringify(rowsFromResults(race.grid!, [...outcome.results].reverse())) === JSON.stringify(rows), `${race.id}: rows depend on the order of the results`);
      applyOutcome(season, outcome);
    });
  }
}

// A season started before the grids changed keeps the old ones: championship order, then event points.
{
  const old = JSON.parse(JSON.stringify(createSeason({ seed: seasonSeed, teamId: null }))) as SeasonRecord;
  delete old.format.heats.grids;
  delete old.events[0].scorers;
  const [ev] = old.events;
  const grids = seasonState(old).events[0].stages[0].races.map((r) => r.grid!);
  ev.seeding.forEach((id, i) => check(grids.some((g) => g[Math.floor(i / grids.length)] === id), `${ev.id}: an older save got new grids`));
}

// One-off liveries: about as often as the config says, on the team's own cars, and never part of the racing.
{
  const oneOffs = new Map((liveryFile.liveries as { id: string; team?: string; oneOff?: boolean }[]).filter((l) => l.oneOff).map((l) => [l.id, l.team]));
  const teams = new Set(oneOffs.values());
  let chances = 0;
  let used = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const s = createSeason({ seed, teamId: null });
    const ev = s.events[0];
    const picks = Object.entries(ev.liveries!);
    const team = (id: string) => s.drivers.find((d) => d.id === id)!.team;
    chances += [...teams].filter((t) => ev.seeding.some((id) => team(id) === t)).length;
    used += picks.length;
    check(picks.every(([id, l]) => ev.seeding.includes(id) && oneOffs.get(l) === team(id)), `${ev.id}: a one-off livery on the wrong car`);
    check(new Set(picks.map(([id]) => team(id))).size === picks.length, `${ev.id}: a team has two one-offs`);
    const race = seasonState(s).events[0].nextRace!;
    const spec = specFor(s, race.id, './');
    check(spec.entries.every((e) => e.livery === ev.liveries![e.driver.id]), `${race.id}: the race doesn't carry the one-offs`);
    // A season saved before one-offs existed: no picks, no chance in its format.
    const old = JSON.parse(JSON.stringify(s)) as SeasonRecord;
    delete old.events[0].liveries;
    delete old.format.oneOffLiveries;
    const store = new MemoryStore();
    writeSlot(1, old, store);
    const slot = readSlot(1, store);
    const plain = slot.status === 'ok' ? specFor(slot.season, race.id, './') : null;
    check(JSON.stringify(plain) === JSON.stringify({ ...spec, entries: spec.entries.map(({ livery: _livery, ...e }) => e) }), `${race.id}: an older save doesn't give the same race`);
  }
  const share = used / chances;
  check(Math.abs(share - FORMAT.oneOffLiveries!.chance) < 0.06, `one-off liveries turned up ${(share * 100).toFixed(0)}% of the time`);
  // The player's team never gets one from the draw, and the other teams' draw stays the same.
  for (const teamId of teams) for (let seed = 1; seed <= 40; seed++) {
    const s = createSeason({ seed, teamId: teamId! });
    const drawn = createSeason({ seed, teamId: null }).events[0].liveries!;
    const [ev] = s.events;
    const mine = playerDrivers(s);
    check(JSON.stringify(ev.liveries) === JSON.stringify(Object.fromEntries(Object.entries(drawn).filter(([id]) => !mine.includes(id)))), `${ev.id}: ${teamId} got a one-off it didn't pick, or changed the others'`);
    const { liveries, drivers } = liveryChoice(s)!;
    check(liveries.length > 0 && liveries.every((l) => oneOffs.get(l) === teamId) && drivers.every((id) => mine.includes(id) && ev.seeding.includes(id)), `${ev.id}: wrong choice of one-offs for ${teamId}`);
    const other = liveryFile.liveries.find((l) => 'oneOff' in l && l.team !== teamId)!.id;
    const refused = (id: string, l: string) => { try { wearLivery(s, id, l); return false; } catch { return true; } };
    check(refused(ev.seeding.find((id) => !mine.includes(id))!, liveries[0]), `${ev.id}: a one-off on another team's car`);
    if (!drivers.length) continue;
    check(refused(drivers[0], other), `${ev.id}: another team's one-off on ${teamId}`);
    for (const id of drivers) wearLivery(s, id, liveries[0]);
    // Adding a car draws the others' again, and keeps the player's.
    const { canAdd, places } = entryChoice(s);
    if (places) addPlayerCar(s, canAdd[0]);
    check(drivers.every((id) => ev.liveries![id] === liveries[0]), `${ev.id}: a picked one-off was lost`);
    wearLivery(s, drivers[0], null);
    check(!(drivers[0] in ev.liveries!) && drivers.slice(1).every((id) => ev.liveries![id] === liveries[0]), `${ev.id}: the usual livery didn't come back`);
  }
  console.log(`One-off liveries: on ${used} of ${chances} team entries (${(share * 100).toFixed(0)}%).`);
}

const first = await realEvent(0);
printEvent(`${eventName(season, 0)} (${season.calendar[0].weather})`, first);

function printEvent(name: string, e: EventState) {
  const s = e.shape;
  console.log(`\n${name}, ${s.field} drivers: ${FORMAT.heats.rounds} heat rounds of ${s.heatRaces.join('/')}, quarters of ${s.quarterRaces.join('/')} (top ${s.quarterAdvance}), semis of ${s.semiRaces.join('/')} (top ${s.semiAdvance}), Last Chance of ${s.lcqFromSemis}+${s.lcqFromPoints} (top ${s.lcqAdvance}), final of ${s.finalSize}.`);
  const heat = new Map(e.heatRanking.map((h) => [h.driverId, h]));
  console.log('Pos  Driver  Heat rank  Event pts  Reached  Champ pts');
  for (const c of e.classification!.slice(0, 26)) {
    const h = heat.get(c.driverId)!;
    console.log(`${String(c.position).padStart(3)}  ${code.get(c.driverId)!.padEnd(6)}  ${String(h.rank).padStart(9)}  ${String(c.eventPoints).padStart(9)}  ${c.reached.padEnd(7)}  ${String(c.points).padStart(9)}`);
  }
}

// Skipping must match watching: the same spec with frames recorded, as the broadcast runs it.
{
  const race = first.stages[0].races[0];
  const spec = specFor(season, race.id, './');
  await initPhysics();
  const watched = simulateRace(createSimContext(new Track(trackDef(spec.trackId))), setupFromSpec(JSON.parse(JSON.stringify(spec))), KNOBS);
  check(JSON.stringify(rowsFromResults(race.grid!, watched.results)) === JSON.stringify(race.result), 'a skipped race and a watched race differ');
}

if (!quick) {
  for (let i = 1; i < season.calendar.length; i++) await realEvent(i);
  const st = seasonState(season);
  check(st.current === null, 'the season did not finish');
  checkStandings(season, st);
  checkMidSeason(season, new Set());
  console.log(`\n${championshipName(season)}, ${season.calendar.length} events, seed ${seasonSeed}: ${races} races, ${dnfs} retirements, ${penalties} time penalties, ${((performance.now() - t0) / 1000).toFixed(0)} s.`);
  console.log(`Calendar: ${season.calendar.map((c) => `${c.trackId} ${c.weather}`).join(', ')}`);
  console.log('Drivers: ' + st.drivers.slice(0, 10).map((d) => `${code.get(d.id)} ${d.points}${d.wins ? ` (${d.wins}W)` : ''}`).join(', '));
  console.log('Teams: ' + st.teams.slice(0, 5).map((t) => `${season.teams.find((x) => x.id === t.id)!.short} ${t.points}`).join(', '));
  const news = season.midSeason!.news.filter((n) => n.type !== 'rumour');
  console.log(`News: ${season.midSeason!.news.length - news.length} rumours, ${news.map((n) => `${n.type} ${code.get(n.drivers[0])} (${n.round})`).join(', ')}`);
}

pool.close();
if (failures.length) {
  console.error(`\nFAILED: ${failures.length} of ${checks} checks.`);
  for (const f of failures.slice(0, 20)) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`\nAll ${checks} checks passed.`);
