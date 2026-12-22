/**
 * npm run race -- [seed] [laps] [event types] [--track track-02] [--cars 15] [--weather wet]
 * Simulates one race and prints the result, events and timing,
 * then runs it again to check it comes out identical (determinism).
 */
import { Track } from '../src/track/track';
import { trackDef, trackName } from '../src/track/tracks';
import { createSimContext, simulateRace } from '../src/sim/raceSim';
import { initPhysics } from '../src/sim/physics';
import { drawGrid, DRIVERS, pickField } from '../src/sim/field';
import { KNOBS } from '../src/sim/knobs';
import { dirtShare } from '../src/sim/weather';
import type { RaceTimeline, Weather } from '../src/sim/types';

const argv = process.argv.slice(2);
const ti = argv.indexOf('--track');
const def = trackDef(ti >= 0 ? argv.splice(ti, 2)[1] : 'track-01');
const ci = argv.indexOf('--cars');
const cars = ci >= 0 ? Number(argv.splice(ci, 2)[1]) : 10;
const wi = argv.indexOf('--weather');
const weather = (wi >= 0 ? argv.splice(wi, 2)[1] : 'dry') as Weather;
process.argv.splice(2, process.argv.length, ...argv);
const seed = Number(process.argv[2] ?? 1);
const laps = Number(process.argv[3] ?? 5);
await initPhysics();
const track = new Track(def);
const ctx = createSimContext(track);
const entries = drawGrid(pickField(DRIVERS, cars, seed), seed, { weather, dirt: dirtShare(track) });

const t0 = performance.now();
const tl = simulateRace(ctx, { seed, laps, entries, weather }, KNOBS);
const ms = performance.now() - t0;
const tl2 = simulateRace(ctx, { seed, laps, entries, weather }, KNOBS);

const fmt = (v: number | null, d = 3) => (v === null ? '-' : v.toFixed(d));
const code = (i: number) => entries[i].driver.code;
console.log(`${trackName(def)}, seed ${seed}, ${laps} laps, ${entries.length} cars, ${weather}. Simulated in ${ms.toFixed(0)} ms (${tl.endTime.toFixed(0)} s of racing).`);
console.log('\nPos  Car          Grid  Joker  Time       Best lap  Joker    Driving  Start   Tyres');
for (const r of tl.results) {
  const e = entries[r.car];
  const gap = r.status === 'dnf' ? 'DNF' : r.position === 1 ? fmt(r.totalTime) : `+${fmt((r.totalTime ?? 0) - (tl.results[0].totalTime ?? 0))}`;
  console.log(
    `${String(r.position).padStart(2)}   #${String(e.driver.number).padEnd(3)} ${e.driver.code}     ${String(r.gridPosition).padStart(2)}    L${r.jokerLap ?? '-'}     ${gap.padEnd(10)} ${fmt(r.bestLap)}    ${e.calls.joker.padEnd(8)} ${e.calls.aggression.padEnd(8)} ${e.calls.start.padEnd(6)}  ${e.calls.tyres}${r.penalty ? `  +${r.penalty}s pen` : ''}`,
  );
}
const counts: Record<string, number> = {};
for (const e of tl.events) counts[e.type] = (counts[e.type] ?? 0) + 1;
console.log('\nEvents:', counts);
const show = (process.argv[4] ?? 'overtake,contact,spin,failure,landing,jump-start,stall,lead').split(',');
for (const e of tl.events.filter((e) => show.includes(e.type)).slice(0, 60)) {
  const v = e.value !== undefined ? ` ${e.value.toFixed(1)}` : '';
  console.log(`  ${e.t.toFixed(1).padStart(6)} s  ${e.type.padEnd(10)} ${e.cars.map(code).join(' -> ')}${v}${e.note ? ` (${e.note})` : ''}`);
}
console.log(`\nDeterministic: ${same(tl, tl2) ? 'yes, two runs identical' : 'NO, runs differ'}`);

function same(a: RaceTimeline, b: RaceTimeline) {
  if (a.frames.length !== b.frames.length || a.events.length !== b.events.length) return false;
  for (let i = 0; i < a.frames.length; i++) if (a.frames[i] !== b.frames[i]) return false;
  return JSON.stringify(a.results) === JSON.stringify(b.results);
}
