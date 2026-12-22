/**
 * npm run series-check -- [season seed] [--quick]
 * Checks the event format:
 *   1. every field size from 16 to 40 with made-up results (retirements, ties), no sim
 *   2. made-up seasons: standings, calendar, saving and loading after every race
 *   3. one full event, then the rest of the season, through the real race sim
 * --quick stops after the first event. Exits with an error if anything is wrong.
 */
import { DRIVERS } from '../src/sim/field';
import { KNOBS } from '../src/sim/knobs';
import { createSimContext, simulateRace } from '../src/sim/raceSim';
import { createRng } from '../src/sim/rng';
import { Track } from '../src/track/track';
import { TRACKS, trackDef } from '../src/track/tracks';
import { setupFromSpec, type RaceOutcome } from '../src/contracts/raceSpec';
import { FORMAT, POINTS, pointsFor } from '../src/series/config';
import { eventShape, eventState, recordResult, rowsFromResults, type EventRecord, type EventState, type RacePlan, type RaceRow } from '../src/series/format';
import { runSpec } from '../src/series/races';
import { clearSlot, listSlots, readSlot, SAVE_VERSION, writeSlot } from '../src/series/saves';
import { applyOutcome, createSeason, eventName, playerDrivers, seasonState, shuffled, specFor, type SeasonRecord, type SeasonState } from '../src/series/season';
import type { CarResult, DriverDef } from '../src/sim/types';

const args = process.argv.slice(2);
const seasonSeed = Number(args.find((a) => !a.startsWith('--')) ?? 1);
const quick = args.includes('--quick');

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

  // Heat points, counted again from the raw results.
  for (const h of st.heatRanking) {
    const want = heatKeys.flatMap((k) => stage(k)!.races.flatMap((r) => r.result!)).filter((r) => r.driverId === h.driverId)
      .reduce((a, r) => a + pointsFor(POINTS.heat, r.position, r.dnf), 0);
    check(h.points === want, `${at}: ${h.driverId} has ${h.points} heat points, expected ${want}`);
  }
  check(st.heatRanking.every((h, i) => h.rank === i + 1 && (i === 0 || st.heatRanking[i - 1].points >= h.points)), `${at}: heat ranking out of order`);

  // Who goes through.
  const ranked = st.heatRanking.map((h) => h.driverId);
  check(sameSet(inStage('lcr'), ranked.slice(shape.direct, shape.direct + shape.lcrSize)), `${at}: wrong drivers in the Last Chance Race`);
  check(sameSet(inStage('semi'), [...ranked.slice(0, shape.direct), ...finishers('lcr', 1, shape.lcrAdvance)]), `${at}: wrong drivers in the semis`);
  check(sameSet(inStage('final'), finishers('semi', 1, shape.semiAdvance)), `${at}: wrong drivers in the final`);
  const pole = inStage('final')[0];
  check(finishers('semi', 1, 1).includes(pole), `${at}: final pole isn't a semi-final winner`);

  // The classification.
  const c = st.classification!;
  check(sameSet(c.map((x) => x.driverId), ev.seeding), `${at}: classification doesn't have every driver exactly once`);
  check(c.every((x, i) => x.position === i + 1), `${at}: classification positions have gaps`);
  const count = (r: string) => c.filter((x) => x.reached === r).length;
  const semiCars = shape.semiRaces.reduce((a, b) => a + b, 0);
  check(count('final') === shape.finalSize, `${at}: ${count('final')} finalists`);
  check(count('semi') === semiCars - shape.finalSize, `${at}: ${count('semi')} out in the semis`);
  check(count('lcr') === shape.lcrSize - shape.lcrAdvance, `${at}: ${count('lcr')} out in the Last Chance Race`);
  check(count('heats') === shape.outAfterHeats, `${at}: ${count('heats')} out after the heats`);
  const winner = stage('final')!.races[0].result![0].driverId;
  check(c[0].driverId === winner, `${at}: the event winner didn't win the final`);

  // Championship points: the total handed out must be what the tables say.
  const raceTotal = (key: string, table: typeof POINTS.heat) =>
    stage(key)!.races.flatMap((r) => r.result!).reduce((a, r) => a + pointsFor(table, r.position, r.dnf), 0);
  const want = raceTotal('semi', POINTS.championship.semi) + raceTotal('final', POINTS.championship.final);
  const got = c.reduce((a, x) => a + x.points, 0);
  check(got === want, `${at}: ${got} championship points handed out, expected ${want}`);
}

async function runEvent(ev: EventRecord, race: (r: RacePlan) => RaceRow[] | Promise<RaceRow[]>): Promise<EventState> {
  for (;;) {
    const st = eventState(ev, FORMAT, POINTS);
    if (!st.nextRace) return st;
    recordResult(ev, st.nextRace, await race(st.nextRace));
  }
}

// --- The config itself ----------------------------------------------------------------------

const slots = Math.min(...TRACKS.map((t) => t.grid.slots));
for (let n = 16; n <= 40; n++) {
  const s = eventShape(FORMAT, n);
  check(Math.max(...s.heatRaces, s.lcrSize, ...s.semiRaces, s.finalSize) <= slots, `${n} drivers: a race is bigger than the smallest grid (${slots})`);
}

// --- 1. Every field size, made-up results -----------------------------------------------------

for (let n = 16; n <= 40; n++) {
  for (let k = 0; k < 40; k++) {
    const rng = createRng(n * 1000 + k);
    const ev: EventRecord = { id: `fake${k}-n${n}`, seeding: shuffled(Array.from({ length: n }, (_, i) => `d${i + 1}`), rng), results: {} };
    const st = await runEvent(ev, (race) => {
      const order = shuffled(race.grid!, rng);
      const out = rng() < 0.3 ? 1 + Math.floor(rng() * 3) : 0;
      return order.map((driverId, i) => {
        const dnf = i >= order.length - out;
        // Rounded laps, so that ties on every count do happen.
        return { driverId, position: i + 1, dnf, time: dnf ? null : 200 + i, penalty: 0, bestLap: dnf ? null : 45 + Math.floor(rng() * 3), jokerLap: 1 };
      });
    });
    checkEvent(ev, st);
    check(JSON.stringify(eventState(JSON.parse(JSON.stringify(ev)), FORMAT, POINTS)) === JSON.stringify(st), `${ev.id}: a saved and loaded event gives a different state`);
  }
}
console.log(`Field sizes 16 to 40: 1,000 made-up events checked.`);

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
    const p = s.drivers.filter((d) => d.team === t.id).reduce((a, d) => a + (want.get(d.id) ?? 0), 0);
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

function fakeOutcome(id: string, cars: number, rng: () => number): RaceOutcome {
  const results: CarResult[] = shuffled(Array.from({ length: cars }, (_, i) => i), rng).map((car, i) => ({
    car, position: i + 1, finishTime: 200 + i, penalty: 0, totalTime: 200 + i, lapTimes: [], bestLap: 45 + rng(), jokerLap: 1, gridPosition: car + 1, status: 'finished',
  }));
  return { specId: id, results, skipped: true };
}

let biggestSave = 0;
for (const n of [16, 20, 24, 32, 34, 40]) {
  const rng = createRng(n);
  const drivers: DriverDef[] = Array.from({ length: n }, (_, i) => ({ ...DRIVERS[i % DRIVERS.length], id: `d${i}`, team: `t${i >> 1}` }));
  const teams = Array.from({ length: n / 2 }, (_, i) => ({ id: `t${i}`, name: `Team ${i}`, short: `T${i}`, colours: ['#fff', '#000'] as [string, string] }));
  let s = createSeason({ seed: 100 + n, teamId: 't0', drivers, teams });
  const store = new MemoryStore();
  check(s.calendar.length === FORMAT.season.events, `${s.id}: wrong number of events`);
  check(TRACKS.length < 2 || s.calendar.every((c, i) => i === 0 || c.trackId !== s.calendar[i - 1].trackId), `${s.id}: the same track twice running`);
  for (;;) {
    const st = seasonState(s);
    checkStandings(s, st);
    if (st.current === null) break;
    const race = st.events[st.current].nextRace!;
    if (st.current > 0 && race.id.endsWith('heat1-r1')) {
      check(race.grid![0] === st.drivers[0].id, `${race.id}: the championship leader isn't on pole for the first heat`);
    }
    const spec = specFor(s, race.id, './');
    const mine = race.grid!.filter((id) => playerDrivers(s).includes(id));
    check(sameSet(spec.focusDriverIds, mine), `${race.id}: wrong focus drivers`);
    const outcome = fakeOutcome(race.id, race.size, rng);
    check(applyOutcome(s, outcome), `${race.id}: the outcome wasn't taken`);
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
  biggestSave = Math.max(biggestSave, store.getItem('rx.save.2')!.length);
  check(listSlots(store).filter((x) => x.status === 'ok').length === 1, 'saving one slot touched another');
  store.setItem('rx.save.3', '{oops');
  store.setItem('rx.save.4', JSON.stringify({ version: SAVE_VERSION + 1, season: {} }));
  check(readSlot(3, store).status === 'broken' && readSlot(4, store).status === 'newer', 'a bad save was not spotted');
  clearSlot(2, store);
  check(readSlot(2, store).status === 'empty', 'a cleared slot is not empty');
}
console.log(`Seasons: 6 made-up seasons checked, saved and reloaded after every race (biggest save ${Math.round(biggestSave / 1024)} KB).`);

// --- 3. The real sim ---------------------------------------------------------------------------

const code = new Map(DRIVERS.map((d) => [d.id, d.code]));
const season = createSeason({ seed: seasonSeed, teamId: null });
check(JSON.stringify(season) === JSON.stringify(createSeason({ seed: seasonSeed, teamId: null })), 'the same seed gives two different seasons');
let races = 0;
let dnfs = 0;
let penalties = 0;

async function realEvent(index: number): Promise<EventState> {
  for (;;) {
    const st = seasonState(season).events[index];
    if (!st.nextRace) {
      checkEvent(season.events[index], st);
      return st;
    }
    const race = st.nextRace;
    const outcome = await runSpec(specFor(season, race.id, './'));
    const rows = rowsFromResults(race.grid!, outcome.results);
    races++;
    dnfs += rows.filter((r) => r.dnf).length;
    penalties += rows.filter((r) => r.penalty > 0).length;
    const timed = rows.filter((r) => !r.dnf);
    check(timed.every((r, i) => i === 0 || timed[i - 1].time! <= r.time!), `${race.id}: finishers aren't in order of time with penalties`);
    check(rows.every((r, i) => !r.dnf || i >= timed.length), `${race.id}: a retired car is ahead of a finisher`);
    check(JSON.stringify(rowsFromResults(race.grid!, [...outcome.results].reverse())) === JSON.stringify(rows), `${race.id}: rows depend on the order of the results`);
    applyOutcome(season, outcome);
  }
}

const t0 = performance.now();
const first = await realEvent(0);
{
  const s = first.shape;
  console.log(`\n${eventName(season, 0)} (${season.calendar[0].weather}), ${s.field} drivers: heats of ${s.heatRaces.join('/')}, Last Chance ${s.lcrSize} (${s.lcrAdvance} go through), semis of ${s.semiRaces.join('/')} (${s.semiAdvance} each go through), final of ${s.finalSize}.`);
  const heat = new Map(first.heatRanking.map((h) => [h.driverId, h]));
  console.log('Pos  Driver  Heat rank  Heat pts  Reached  Champ pts');
  for (const c of first.classification!) {
    const h = heat.get(c.driverId)!;
    console.log(`${String(c.position).padStart(3)}  ${code.get(c.driverId)!.padEnd(6)}  ${String(h.rank).padStart(9)}  ${String(h.points).padStart(8)}  ${c.reached.padEnd(7)}  ${String(c.points).padStart(9)}`);
  }
}

// Skipping must match watching: the same spec with frames recorded, as the broadcast runs it.
{
  const race = first.stages[0].races[0];
  const spec = specFor(season, race.id, './');
  const watched = simulateRace(createSimContext(new Track(trackDef(spec.trackId))), setupFromSpec(JSON.parse(JSON.stringify(spec))), KNOBS);
  check(JSON.stringify(rowsFromResults(race.grid!, watched.results)) === JSON.stringify(race.result), 'a skipped race and a watched race differ');
}

if (!quick) {
  for (let i = 1; i < season.calendar.length; i++) await realEvent(i);
  const st = seasonState(season);
  check(st.current === null, 'the season did not finish');
  checkStandings(season, st);
  console.log(`\nSeason of ${season.calendar.length} events, seed ${seasonSeed}: ${races} races, ${dnfs} retirements, ${penalties} time penalties, ${((performance.now() - t0) / 1000).toFixed(0)} s.`);
  console.log(`Calendar: ${season.calendar.map((c) => `${c.trackId} ${c.weather}`).join(', ')}`);
  console.log('Drivers: ' + st.drivers.slice(0, 10).map((d) => `${code.get(d.id)} ${d.points}${d.wins ? ` (${d.wins}W)` : ''}`).join(', '));
  console.log('Teams: ' + st.teams.slice(0, 5).map((t) => `${season.teams.find((x) => x.id === t.id)!.short} ${t.points}`).join(', '));
}

if (failures.length) {
  console.error(`\nFAILED: ${failures.length} of ${checks} checks.`);
  for (const f of failures.slice(0, 20)) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`\nAll ${checks} checks passed.`);
