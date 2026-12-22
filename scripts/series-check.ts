/**
 * npm run series-check -- [seed]
 * Checks the event format:
 *   1. field sizes from 16 to 80 with made-up results (retirements, ties), no sim
 *   2. one full event through the real race sim
 * Exits with an error if anything is wrong.
 */
import { DRIVERS } from '../src/sim/field';
import { KNOBS } from '../src/sim/knobs';
import { initPhysics } from '../src/sim/physics';
import { createSimContext, simulateRace } from '../src/sim/raceSim';
import { createRng } from '../src/sim/rng';
import { Track } from '../src/track/track';
import { TRACKS, trackName } from '../src/track/tracks';
import { setupFromSpec } from '../src/contracts/raceSpec';
import { FORMAT, POINTS, pointsFor } from '../src/series/config';
import { eventShape, eventState, recordResult, rowsFromResults, type EventRecord, type EventState, type RacePlan, type RaceRow } from '../src/series/format';
import { buildSpec } from '../src/series/races';
import { seedFrom } from '../src/series/seeds';
import { RacePool } from './series-pool';
import type { DriverDef } from '../src/sim/types';

const args = process.argv.slice(2);
const seasonSeed = Number(args.find((a) => !a.startsWith('--')) ?? 1);

let checks = 0;
const failures: string[] = [];
function check(ok: boolean, what: string) {
  checks++;
  if (!ok) failures.push(what);
}
const sameSet = (a: string[], b: string[]) => a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));

function shuffled<T>(list: T[], rng: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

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

  // Who goes through, worked out again from the results.
  const ranked = st.heatRanking.map((h) => h.driverId);
  check(sameSet(inStage('quarter'), ranked.slice(0, shape.quarterCars)), `${at}: the quarter-finals aren't the top ${shape.quarterCars} on event points`);
  check(sameSet(inStage('semi'), finishers('quarter', 1, shape.quarterAdvance)), `${at}: wrong drivers in the semis`);
  const direct = finishers('semi', 1, shape.semiAdvance);
  const lcq = inStage('lcq');
  const fromSemis = lcq.slice(0, shape.lcqFromSemis);
  const fromPoints = lcq.slice(shape.lcqFromSemis);
  const semiPlace = new Map(stage('semi')!.races.flatMap((r) => r.result!).map((r) => [r.driverId, r.position]));
  const missed = [...semiPlace.keys()].filter((id) => !direct.includes(id) && !fromSemis.includes(id));
  check(new Set(lcq).size === lcq.length && !lcq.some((id) => direct.includes(id)), `${at}: a finalist or a repeat in the Last Chance Qualifier`);
  check(fromSemis.every((id) => missed.every((m) => semiPlace.get(id)! < semiPlace.get(m)! || (semiPlace.get(id) === semiPlace.get(m) && ranked.indexOf(id) < ranked.indexOf(m)))),
    `${at}: a better semi-finalist missed the Last Chance Qualifier`);
  const others = ranked.filter((id) => !direct.includes(id) && !fromSemis.includes(id));
  check(sameSet(fromPoints, others.slice(0, shape.lcqFromPoints)), `${at}: wrong drivers in the Last Chance Qualifier on event points`);
  check(sameSet(inStage('final'), [...direct, ...finishers('lcq', 1, shape.lcqAdvance)]), `${at}: wrong drivers in the final`);
  check(finishers('semi', 1, 1).includes(inStage('final')[0]), `${at}: final pole isn't a semi-final winner`);

  // The classification.
  const c = st.classification!;
  check(sameSet(c.map((x) => x.driverId), ev.seeding), `${at}: classification doesn't have every driver exactly once`);
  check(c.every((x, i) => x.position === i + 1), `${at}: classification positions have gaps`);
  const entered: [string, string[]][] = [['final', inStage('final')], ['lcq', lcq], ['semi', inStage('semi')], ['quarter', inStage('quarter')], ['heats', ev.seeding]];
  check(c.every((x) => x.reached === entered.find(([, ids]) => ids.includes(x.driverId))![0]), `${at}: a driver has the wrong stage reached`);
  const depth = entered.map(([r]) => r);
  check(c.every((x, i) => i === 0 || depth.indexOf(c[i - 1].reached) <= depth.indexOf(x.reached)), `${at}: someone is placed ahead of a driver who got further`);
  const winner = stage('final')!.races[0].result![0].driverId;
  check(c[0].driverId === winner, `${at}: the event winner didn't win the final`);

  // Championship points: the total handed out must be what the tables say.
  const raceTotal = (key: string, table: typeof POINTS.heat) =>
    stage(key)!.races.flatMap((r) => r.result!).reduce((a, r) => a + pointsFor(table, r.position, r.dnf), 0);
  const want = raceTotal('semi', POINTS.championship.semi) + raceTotal('final', POINTS.championship.final);
  const got = c.reduce((a, x) => a + x.points, 0);
  check(got === want, `${at}: ${got} championship points handed out, expected ${want}`);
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
      check(s.quarterRaces.join() === '12,12,12,12' && s.semiRaces.join() === '12,12' && s.lcqFromSemis + s.lcqFromPoints === 9, `${n} drivers: wrong knockout sizes`);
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
      check(JSON.stringify(eventState(JSON.parse(JSON.stringify(ev)), FORMAT, POINTS)) === JSON.stringify(st), `${ev.id}: a saved and loaded event gives a different state`);
    }
  }
}
console.log('Field sizes 16 to 80: 1,040 made-up events checked.');

// --- 2. The real sim ---------------------------------------------------------------------------

/** Until data/teams.json has enough drivers for a full field, stand-ins fill it up. */
const drivers: DriverDef[] = [...DRIVERS];
for (let i = 0; drivers.length < 72; i++) drivers.push({ ...DRIVERS[i % DRIVERS.length], id: `stand-in-${i + 1}`, code: `S${String(i + 1).padStart(2, '0')}` });
const code = new Map(drivers.map((d) => [d.id, d.code]));
const track = TRACKS[0];
const pool = new RacePool();
const t0 = performance.now();
let races = 0;
const seeding = shuffled(drivers.map((d) => d.id), createRng(seedFrom(seasonSeed, 'draw'))).slice(0, 72);
const ev: EventRecord = { id: 's1-e1', gridSlots: track.grid.slots, seeding, results: {} };
const specOf = (race: RacePlan) => buildSpec(race, { seasonSeed, trackId: track.id, weather: 'dry', returnUrl: './', drivers });
const st = await runEvent(ev, async (list) => {
  const outcomes = await pool.run(list.map(specOf));
  races += list.length;
  return outcomes.map(({ results }, i) => {
    const race = list[i];
    const rows = rowsFromResults(race.grid!, results);
    const timed = rows.filter((r) => !r.dnf);
    check(timed.every((r, j) => j === 0 || timed[j - 1].time! <= r.time!), `${race.id}: finishers aren't in order of time with penalties`);
    check(rows.every((r, j) => !r.dnf || j >= timed.length), `${race.id}: a retired car is ahead of a finisher`);
    check(JSON.stringify(rowsFromResults(race.grid!, [...results].reverse())) === JSON.stringify(rows), `${race.id}: rows depend on the order of the results`);
    return rows;
  });
});
pool.close();
checkEvent(ev, st);
printEvent(trackName(track), st);
console.log(`${races} races in ${((performance.now() - t0) / 1000).toFixed(0)} s.`);

function printEvent(name: string, e: EventState) {
  const s = e.shape;
  console.log(`\n${name}, ${s.field} drivers: ${FORMAT.heats.rounds} heat rounds of ${s.heatRaces.join('/')}, quarters of ${s.quarterRaces.join('/')} (top ${s.quarterAdvance}), semis of ${s.semiRaces.join('/')} (top ${s.semiAdvance}), Last Chance of ${s.lcqFromSemis}+${s.lcqFromPoints} (top ${s.lcqAdvance}), final of ${s.finalSize}.`);
  const heat = new Map(e.heatRanking.map((h) => [h.driverId, h]));
  console.log('Pos  Driver  Heat rank  Event pts  Reached  Champ pts');
  for (const c of e.classification!.slice(0, 26)) {
    const h = heat.get(c.driverId)!;
    console.log(`${String(c.position).padStart(3)}  ${code.get(c.driverId)!.padEnd(6)}  ${String(h.rank).padStart(9)}  ${String(h.points).padStart(9)}  ${c.reached.padEnd(7)}  ${String(c.points).padStart(9)}`);
  }
}

// Skipping must match watching: the same spec with frames recorded, as the broadcast runs it.
{
  const race = st.stages[0].races[0];
  await initPhysics();
  const watched = simulateRace(createSimContext(new Track(track)), setupFromSpec(JSON.parse(JSON.stringify(specOf(race)))), KNOBS);
  check(JSON.stringify(rowsFromResults(race.grid!, watched.results)) === JSON.stringify(race.result), 'a skipped race and a watched race differ');
}

if (failures.length) {
  console.error(`\nFAILED: ${failures.length} of ${checks} checks.`);
  for (const f of failures.slice(0, 20)) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`\nAll ${checks} checks passed.`);
