/**
 * npm run series-check -- [season seed] [--quick]
 * Checks the event format:
 *   1. every field size from 16 to 40 with made-up results (retirements, ties), no sim
 *   2. one full event and one full season through the real race sim
 * --quick leaves out the season. Exits with an error if anything is wrong.
 */
import { DRIVERS } from '../src/sim/field';
import { KNOBS } from '../src/sim/knobs';
import { createSimContext, simulateRace } from '../src/sim/raceSim';
import { createRng } from '../src/sim/rng';
import { Track } from '../src/track/track';
import { TRACKS, trackName } from '../src/track/tracks';
import { setupFromSpec } from '../src/contracts/raceSpec';
import { FORMAT, POINTS, pointsFor } from '../src/series/config';
import { eventShape, eventState, recordResult, rowsFromResults, type EventRecord, type EventState, type RacePlan, type RaceRow } from '../src/series/format';
import { buildSpec, runSpec } from '../src/series/races';
import { seedFrom } from '../src/series/seeds';

const SEASON_EVENTS = 8;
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

// --- 2. The real sim ---------------------------------------------------------------------------

const code = new Map(DRIVERS.map((d) => [d.id, d.code]));
const ids = DRIVERS.map((d) => d.id);
const totals = new Map<string, number>(ids.map((id) => [id, 0]));
const wins = new Map<string, number>();
let handedOut = 0;
let races = 0;
let dnfs = 0;
let penalties = 0;

async function realEvent(n: number, print: boolean): Promise<EventState> {
  const track = TRACKS[(n - 1) % TRACKS.length];
  const draw = shuffled(ids, createRng(seedFrom(seasonSeed, 'draw')));
  // Later events are seeded by the championship; the draw splits ties.
  const seeding = n === 1 ? draw : [...draw].sort((a, b) => totals.get(b)! - totals.get(a)!);
  const ev: EventRecord = { id: `s1-e${n}`, seeding, results: {} };
  const st = await runEvent(ev, async (race) => {
    const spec = buildSpec(race, { seasonSeed, trackId: track.id, weather: 'dry', returnUrl: './' });
    const { results } = await runSpec(spec);
    const rows = rowsFromResults(race.grid!, results);
    races++;
    dnfs += rows.filter((r) => r.dnf).length;
    penalties += rows.filter((r) => r.penalty > 0).length;
    const timed = rows.filter((r) => !r.dnf);
    check(timed.every((r, i) => i === 0 || timed[i - 1].time! <= r.time!), `${race.id}: finishers aren't in order of time with penalties`);
    check(rows.every((r, i) => !r.dnf || i >= timed.length), `${race.id}: a retired car is ahead of a finisher`);
    check(JSON.stringify(rowsFromResults(race.grid!, [...results].reverse())) === JSON.stringify(rows), `${race.id}: rows depend on the order of the results`);
    return rows;
  });
  checkEvent(ev, st);
  if (print) {
    const s = st.shape;
    console.log(`\n${trackName(track)}, ${s.field} drivers: heats of ${s.heatRaces.join('/')}, Last Chance ${s.lcrSize} (${s.lcrAdvance} go through), semis of ${s.semiRaces.join('/')} (${s.semiAdvance} each go through), final of ${s.finalSize}.`);
    const heat = new Map(st.heatRanking.map((h) => [h.driverId, h]));
    console.log('Pos  Driver  Heat rank  Heat pts  Reached  Champ pts');
    for (const c of st.classification!) {
      const h = heat.get(c.driverId)!;
      console.log(`${String(c.position).padStart(3)}  ${code.get(c.driverId)!.padEnd(6)}  ${String(h.rank).padStart(9)}  ${String(h.points).padStart(8)}  ${c.reached.padEnd(7)}  ${String(c.points).padStart(9)}`);
    }
  }
  return st;
}

function score(st: EventState) {
  for (const c of st.classification!) {
    totals.set(c.driverId, totals.get(c.driverId)! + c.points);
    handedOut += c.points;
  }
  const w = st.classification![0].driverId;
  wins.set(w, (wins.get(w) ?? 0) + 1);
}

const t0 = performance.now();
const first = await realEvent(1, true);

// Skipping must match watching: the same spec with frames recorded, as the broadcast runs it.
{
  const race = first.stages[0].races[0];
  const spec = buildSpec(race, { seasonSeed, trackId: TRACKS[0].id, weather: 'dry', returnUrl: './' });
  const watched = simulateRace(createSimContext(new Track(TRACKS[0])), setupFromSpec(JSON.parse(JSON.stringify(spec))), KNOBS);
  check(JSON.stringify(rowsFromResults(race.grid!, watched.results)) === JSON.stringify(race.result), 'a skipped race and a watched race differ');
}

if (!quick) {
  score(first);
  for (let n = 2; n <= SEASON_EVENTS; n++) score(await realEvent(n, false));
  const table = [...totals].sort((a, b) => b[1] - a[1]);
  check(table.reduce((a, [, p]) => a + p, 0) === handedOut, 'season totals don\'t add up to the points handed out');
  console.log(`\nSeason of ${SEASON_EVENTS} events, seed ${seasonSeed}: ${races} races, ${dnfs} retirements, ${penalties} time penalties, ${((performance.now() - t0) / 1000).toFixed(0)} s.`);
  console.log('Top 10: ' + table.slice(0, 10).map(([id, p]) => `${code.get(id)} ${p}${wins.has(id) ? ` (${wins.get(id)}W)` : ''}`).join(', '));
}

if (failures.length) {
  console.error(`\nFAILED: ${failures.length} of ${checks} checks.`);
  for (const f of failures.slice(0, 20)) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`\nAll ${checks} checks passed.`);
