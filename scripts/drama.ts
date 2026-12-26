/**
 * npm run drama -- [races] [laps] [--track track-02] [--cars 15] [--weather wet] [--json] [--set knob=value ...]
 *
 * Simulates seeded races (default 1,000 x 5 laps) on every track (or the one
 * given), spread over worker threads, and reports the entertainment numbers
 * per track against the targets in config/drama.json. --cars sets the field
 * size (default 10, at most the track's grid boxes). Tune the knobs in that file until the numbers hit;
 * --set tries a knob value without editing the file.
 */
import { cpus } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Track } from '../src/track/track';
import { TRACKS, trackDef, trackName } from '../src/track/tracks';
import { createSimContext, simulateRace } from '../src/sim/raceSim';
import { initPhysics } from '../src/sim/physics';
import { drawGrid, DRIVERS, pickField } from '../src/sim/field';
import { DRAMA, KNOBS } from '../src/sim/knobs';
import { dirtShare } from '../src/sim/weather';
import type { DramaKnobs, RaceTimeline, Weather } from '../src/sim/types';

interface RaceStats {
  seed: number;
  overtakes: number;
  /** Overtakes in the start window after lights out (the scramble into the first corners). */
  startOvertakes: number;
  leadChanges: number;
  leadViaJoker: number;
  /** The last lead change came on the final lap. */
  lastLapDecided: boolean;
  /** The winner took the lead for good through the joker. */
  jokerDecided: boolean;
  contacts: number;
  hardContacts: number;
  spins: number;
  punctures: number;
  engines: number;
  retirements: number;
  jumpStarts: number;
  stalls: number;
  badLandings: number;
  mistakes: number;
  notable: boolean;
  margin: number | null;
  winnerGrid: number;
  /** Cars that finished far behind (over STUCK_GAP s) with no failure, spin or penalty to explain it. */
  stuck: number;
  ms: number;
}

/**
 * Overtake counts leave out the start window: the scramble off the grid and
 * through the first corners is reported on its own (motorsport overtaking
 * stats usually leave out the opening lap's shuffle the same way).
 */
const START_WINDOW = (DRAMA.targets as { startWindow?: number }).startWindow ?? 20;
/**
 * The overtake target for a field size. The config gives it for a few sizes
 * (more cars means more passing); sizes in between are interpolated, and sizes
 * outside take the nearest one.
 */
function overtakeTarget(cars: number): [number, number] {
  const byCars = Object.entries((DRAMA.targets as { overtakesPerRace: Record<string, [number, number]> }).overtakesPerRace)
    .map(([n, range]) => ({ n: Number(n), range }))
    .sort((a, b) => a.n - b.n);
  const above = byCars.find((e) => e.n >= cars) ?? byCars[byCars.length - 1];
  const below = byCars.filter((e) => e.n <= cars).pop() ?? byCars[0];
  const u = above.n === below.n || above.n < cars || below.n > cars ? 0 : (cars - below.n) / (above.n - below.n);
  const mix = (i: 0 | 1) => Math.round(below.range[i] + (above.range[i] - below.range[i]) * u);
  return [mix(0), mix(1)];
}
/** A car this far behind the winner with nothing in the events to explain it was probably trapped. */
const STUCK_GAP = 30;

function statsOf(tl: RaceTimeline, ms: number): RaceStats {
  const ev = (type: string, note?: string) => tl.events.filter((e) => e.type === type && (note === undefined || e.note === note));
  const leads = ev('lead');
  const lastLead = leads[leads.length - 1];
  const winner = tl.results[0];
  const contacts = ev('contact');
  const hard = contacts.filter((e) => (e.value ?? 0) >= 3).length;
  const spins = ev('spin').length;
  const failures = ev('failure').length;
  const jumpStarts = ev('jump-start').length;
  const stalls = ev('stall').length;
  const badLandings = ev('landing').length;
  const [a, b] = tl.results;
  const explained = new Set(tl.events.filter((e) => e.type === 'failure' || e.type === 'spin' || e.type === 'penalty' || e.type === 'stall').map((e) => e.cars[0]));
  const stuck = tl.results.filter((r) => !explained.has(r.car) && (r.totalTime == null || (a.totalTime != null && r.totalTime - a.totalTime > STUCK_GAP))).length;
  return {
    seed: tl.seed,
    overtakes: ev('overtake').length,
    startOvertakes: ev('overtake').filter((e) => e.t < tl.startTime + START_WINDOW).length,
    leadChanges: leads.length,
    leadViaJoker: leads.filter((e) => e.note === 'joker').length,
    lastLapDecided: !!lastLead && (lastLead.value ?? 0) >= tl.laps,
    jokerDecided: !!lastLead && lastLead.note === 'joker' && lastLead.cars[0] === winner.car,
    contacts: contacts.length,
    hardContacts: hard,
    spins,
    punctures: ev('failure', 'puncture').length,
    engines: ev('failure', 'engine').length,
    retirements: ev('failure', 'retired').length,
    jumpStarts,
    stalls,
    badLandings,
    mistakes: ev('mistake').length,
    notable: spins + failures + jumpStarts + stalls + badLandings + hard > 0,
    margin: a?.totalTime != null && b?.totalTime != null ? b.totalTime - a.totalTime : null,
    winnerGrid: winner.gridPosition,
    stuck,
    ms,
  };
}

// --- Worker: simulate the seeds it is given ---------------------------------------------

if (!isMainThread) {
  const { seeds, laps, knobs, track, cars, weather } = workerData as { seeds: number[]; weather: Weather; laps: number; knobs: DramaKnobs; track: string; cars: number };
  await initPhysics();
  const built = new Track(trackDef(track));
  const ctx = createSimContext(built);
  const on = { weather, dirt: dirtShare(built) };
  const out: RaceStats[] = [];
  for (const seed of seeds) {
    const entries = drawGrid(pickField(DRIVERS, cars, seed), seed, on);
    const t0 = performance.now();
    const tl = simulateRace(ctx, { seed, laps, entries, weather }, knobs, { frames: false });
    out.push(statsOf(tl, performance.now() - t0));
    parentPort!.postMessage({ progress: 1 });
  }
  parentPort!.postMessage({ done: out });
}

// --- Main: farm out, collect, report ------------------------------------------------------

if (isMainThread) {
  const argv = process.argv.slice(2);
  const knobs: DramaKnobs = { ...KNOBS };
  const changed: string[] = [];
  const args: string[] = [];
  let only: string | null = null;
  let cars = 10;
  let weather: Weather = 'dry';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--track') {
      only = argv[++i];
      if (!TRACKS.some((t) => t.id === only)) throw new Error(`--track: unknown track "${only}" (${TRACKS.map((t) => t.id).join(', ')})`);
    } else if (argv[i] === '--cars') {
      cars = Number(argv[++i]);
      if (!(cars >= 2)) throw new Error(`--cars: bad number "${argv[i]}"`);
    } else if (argv[i] === '--weather') {
      weather = argv[++i] as Weather;
      if (!['dry', 'damp', 'wet'].includes(weather)) throw new Error(`--weather: dry, damp or wet, not "${argv[i]}"`);
    } else if (argv[i] === '--set') {
      const [k, v] = argv[++i].split('=');
      if (!(k in knobs) || Number.isNaN(Number(v))) throw new Error(`--set: unknown knob or bad value "${argv[i]}"`);
      (knobs as unknown as Record<string, number>)[k] = Number(v);
      changed.push(`${k}=${v}`);
    } else if (!argv[i].startsWith('--')) args.push(argv[i]);
  }
  const json = argv.includes('--json');
  const races = Number(args[0] ?? 1000);
  const laps = Number(args[1] ?? 5);
  const threads = Math.max(1, Math.min(cpus().length, races));
  const results: Record<string, RaceStats[]> = {};
  for (const def of TRACKS.filter((t) => !only || t.id === only)) {
    if (cars > def.grid.slots) throw new Error(`--cars ${cars}: ${trackName(def)} has ${def.grid.slots} grid boxes`);
    const t0 = performance.now();
    const all: RaceStats[] = [];
    let done = 0;
    await Promise.all(
      Array.from({ length: threads }, (_, w) => {
        const seeds = Array.from({ length: races }, (_, i) => i + 1).filter((s) => s % threads === w);
        return new Promise<void>((ok, fail) => {
          const worker = new Worker(new URL(import.meta.url), { workerData: { seeds, laps, knobs, track: def.id, cars, weather } });
          worker.on('message', (m: { progress?: number; done?: RaceStats[] }) => {
            if (m.progress) {
              done++;
              if (!json && process.stdout.isTTY) process.stdout.write(`\r${trackName(def)}: ${done}/${races} races`);
            }
            if (m.done) {
              all.push(...m.done);
              ok();
            }
          });
          worker.on('error', fail);
        });
      }),
    );
    all.sort((x, y) => x.seed - y.seed);
    const wall = (performance.now() - t0) / 1000;
    results[def.id] = all;
    if (!json) {
      if (process.stdout.isTTY) process.stdout.write('\r\x1b[K');
      report(trackName(def), all, laps, cars, weather, wall, threads, changed);
    }
  }
  if (json) console.log(JSON.stringify(results));
}

function report(name: string, all: RaceStats[], laps: number, cars: number, weather: Weather, wall: number, threads: number, changed: string[]) {
  const T = DRAMA.targets as {
    leadChangeShare: number;
    incidentShare: number;
    closeFinishShare: number;
    closeFinishMargin: number;
  };
  const n = all.length;
  const sum = (f: (s: RaceStats) => number) => all.reduce((a, s) => a + f(s), 0);
  const per = (f: (s: RaceStats) => number) => sum(f) / n;
  const share = (f: (s: RaceStats) => boolean) => all.filter(f).length / n;
  const pct = (v: number) => `${(v * 100).toFixed(0)}%`;
  const [minOvertakes, maxOvertakes] = overtakeTarget(cars);
  const ok = (b: boolean) => (b ? 'ok ' : 'OFF');
  const margins = all.map((s) => s.margin).filter((m): m is number => m !== null).sort((a, b) => a - b);
  const close = margins.filter((m) => m < T.closeFinishMargin).length / margins.length;
  const meanMargin = margins.reduce((a, b) => a + b, 0) / margins.length;
  const overtakes = per((s) => s.overtakes - s.startOvertakes);
  const leadShare = share((s) => s.leadChanges > 0);
  const notable = share((s) => s.notable);
  const ms = all.map((s) => s.ms).sort((a, b) => a - b);

  console.log(`${name}: ${n} races x ${laps} laps x ${cars} cars, ${weather} · ${threads} threads · ${wall.toFixed(0)} s (${ms[Math.floor(n / 2)].toFixed(0)} ms per race, median)`);
  console.log(changed.length ? `Knobs changed for this run: ${changed.join(', ')}\n` : '');
  console.log('Targets (config/drama.json)');
  console.log(`  ${ok(overtakes >= minOvertakes && overtakes <= maxOvertakes)} overtakes per race         ${overtakes.toFixed(2)}   (target ${minOvertakes}-${maxOvertakes} with ${cars} cars, after the start)`);
  console.log(`  ${ok(leadShare >= T.leadChangeShare)} races with a lead change   ${pct(leadShare)}   (target >= ${pct(T.leadChangeShare)})`);
  console.log(`  ${ok(notable >= T.incidentShare)} races with an incident      ${pct(notable)}   (target >= ${pct(T.incidentShare)})`);
  console.log(`  ${ok(Math.abs(close - T.closeFinishShare) <= 0.1)} won by < ${T.closeFinishMargin} s              ${pct(close)}   (target about ${pct(T.closeFinishShare)})`);
  console.log('\nThe rest');
  console.log(`  places changed at the start ${per((s) => s.startOvertakes).toFixed(2)} (first ${START_WINDOW} s after lights out)`);
  console.log(`  lead changes per race       ${per((s) => s.leadChanges).toFixed(2)} (${per((s) => s.leadViaJoker).toFixed(2)} through the joker)`);
  console.log(`  decided on the last lap     ${pct(share((s) => s.lastLapDecided))}`);
  console.log(`  joker decided the winner    ${pct(share((s) => s.jokerDecided))}`);
  console.log(`  winning margin              mean ${meanMargin.toFixed(2)} s, median ${margins[Math.floor(margins.length / 2)].toFixed(2)} s`);
  console.log(`  winner from pole            ${pct(share((s) => s.winnerGrid === 1))}, from the front row ${pct(share((s) => s.winnerGrid <= 3))}`);
  console.log(`  contacts per race           ${per((s) => s.contacts).toFixed(2)} (${per((s) => s.hardContacts).toFixed(2)} hard)`);
  console.log(`  spins per race              ${per((s) => s.spins).toFixed(2)}`);
  console.log(`  failures per race           ${per((s) => s.punctures + s.engines + s.retirements).toFixed(2)} (punctures ${per((s) => s.punctures).toFixed(2)}, engine ${per((s) => s.engines).toFixed(2)}, retirements ${per((s) => s.retirements).toFixed(2)})`);
  console.log(`  starts                      jump starts ${per((s) => s.jumpStarts).toFixed(2)}, stalls ${per((s) => s.stalls).toFixed(2)} per race`);
  console.log(`  bad landings per race       ${per((s) => s.badLandings).toFixed(2)}`);
  console.log(`  mistakes per race           ${per((s) => s.mistakes).toFixed(2)}`);
  console.log(`  trapped cars                ${sum((s) => s.stuck)} in ${all.filter((s) => s.stuck > 0).length} races (over ${STUCK_GAP} s behind with no failure, spin, stall or penalty)`);
}
