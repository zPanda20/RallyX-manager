/**
 * npx tsx scripts/crossing-check.ts [--track track-25] [--cars 15] [--races 20] [--laps 5] [--weather dry]
 *
 * Races on a track whose lap crosses over itself (`elevation.bridge`) and jumps
 * off the end of the deck, and checks what must stay true there: cars keep
 * their lap count and progress where the two levels overlap, cars on top and
 * cars underneath leave each other alone, everyone is at the right height, and
 * they fly off the end and land. Written for Skeleton Coast's beached ship.
 */
import { Track } from '../src/track/track';
import { trackDef } from '../src/track/tracks';
import { createSimContext, simulateRace } from '../src/sim/raceSim';
import { initPhysics } from '../src/sim/physics';
import { drawGrid, DRIVERS, pickField } from '../src/sim/field';
import { KNOBS } from '../src/sim/knobs';
import { dirtShare } from '../src/sim/weather';
import { F, FLAG, FRAME_STRIDE } from '../src/sim/types';
import type { Weather } from '../src/sim/types';

const arg = (name: string, d: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : d;
};
const CARS = Number(arg('cars', '15'));
const RACES = Number(arg('races', '20'));
const LAPS = Number(arg('laps', '5'));
const weather = arg('weather', 'dry') as Weather;

await initPhysics();
const def = trackDef(arg('track', 'track-25'));
const track = new Track(def);
const b = def.elevation.bridge!;
const c = track.crossing!;
const main = track.paths.main;
const L = track.lapLength;
const jump = def.jumps[def.jumps.length - 1].s;
/** A place in the deck's own terms: metres along it from the crossing, and to the side. */
const onDeck = (x: number, z: number): [number, number] => [(x - b.x) * b.dirX + (z - b.z) * b.dirZ, (x - b.x) * -b.dirZ + (z - b.z) * b.dirX];
const [edge] = onDeck(...main.pointAt(jump));
console.log(`${def.name}: lap ${L.toFixed(0)} m, joker ${track.paths.joker.length.toFixed(0)} m (replaces ${track.jokerBypassedLength.toFixed(0)} m), ${weather}`);
console.log(`deck over the crossing: s ${c.over.map((v) => v.toFixed(0)).join(' to ')}, ${b.top} m up. Road underneath: s ${c.under.map((v) => v.toFixed(0)).join(' to ')}. The jump is at s ${jump}, ${edge.toFixed(0)} m past the crossing`);
const ctx = createSimContext(track);

const sum = { races: 0, starters: 0, finished: 0, dnf: 0, flights: 0, air: [] as number[], bad: 0, contacts: 0, spins: 0, overtakes: 0, lap: [] as number[], speed: [] as number[], range: [] as number[], jokers: 0 };
const odd: string[] = [];
let both = 0; // frames with a car on deck right above a car underneath
let closest = Infinity;
for (let seed = 1; seed <= RACES; seed++) {
  const entries = drawGrid(pickField(DRIVERS, CARS, seed), seed, { weather, dirt: dirtShare(track) });
  const tl = simulateRace(ctx, { seed, laps: LAPS, entries, weather }, KNOBS);
  sum.races++;
  sum.starters += entries.length;
  for (const r of tl.results) {
    if (r.status === 'finished') sum.finished++;
    else sum.dnf++;
    if (r.status === 'finished' && r.lapTimes.length !== LAPS) odd.push(`seed ${seed} car ${r.car}: ${r.lapTimes.length} laps timed`);
    for (const t of r.lapTimes.slice(1)) sum.lap.push(t);
  }
  for (const e of tl.events) {
    if (e.type === 'jump') {
      sum.flights++;
      sum.air.push(e.value ?? 0);
    }
    if (e.type === 'landing') sum.bad++;
    if (e.type === 'contact') sum.contacts++;
    if (e.type === 'spin') sum.spins++;
    if (e.type === 'overtake') sum.overtakes++;
    if (e.type === 'joker-in') sum.jokers++;
  }
  const n = tl.carCount;
  const fr = tl.frames;
  const wasAir = new Array(n).fill(false);
  const tookOff = new Array(n).fill(NaN);
  for (let f = 1; f < tl.frameCount; f++) {
    const under: number[] = [];
    const over: number[] = [];
    for (let k = 0; k < n; k++) {
      const o = (f * n + k) * FRAME_STRIDE;
      const p = o - n * FRAME_STRIDE;
      const dp = fr[o + F.progress] - fr[p + F.progress];
      const [u, v] = onDeck(fr[o + F.x], fr[o + F.z]);
      // Progress never jumps, except by the joker's own rescaling as a car enters or leaves it.
      if ((dp < -1 || dp > 60 * tl.frameDt + 3) && ((fr[o + F.flags] ^ fr[p + F.flags]) & FLAG.onJoker) === 0) odd.push(`seed ${seed} car ${k} t ${(f * tl.frameDt).toFixed(1)}: progress moved ${dp.toFixed(1)} m in a frame, ${u.toFixed(0)} m along the deck and ${v.toFixed(0)} m to the side`);
      const y = fr[o + F.y];
      const air = (fr[o + F.flags] & FLAG.airborne) !== 0;
      if (air && !wasAir[k]) {
        tookOff[k] = u;
        if (Math.abs(u - edge) < 14) sum.speed.push(fr[o + F.speed]);
      }
      if (!air && wasAir[k] && Math.abs(tookOff[k] - edge) < 20) sum.range.push(u - edge);
      wasAir[k] = air;
      if (Math.abs(u) < 9 && Math.abs(v) < 9) (y > b.top / 2 ? over : under).push(k);
      // A car on the deck's line is at deck height; a car on the road underneath is on the ground.
      if (Math.abs(v) < 4 && Math.abs(u) > 12 && u > -edge + 12 && u < edge - 28 && Math.abs(y - b.top) > 0.6) odd.push(`seed ${seed} car ${k}: on the deck's line ${u.toFixed(0)} m along but ${y.toFixed(1)} m up`);
      if (Math.abs(u) < 4 && Math.abs(v) > 12 && Math.abs(v) < 50 && y > 1.5) odd.push(`seed ${seed} car ${k}: on the road underneath ${v.toFixed(0)} m to the side but ${y.toFixed(1)} m up`);
    }
    if (under.length && over.length) {
      both++;
      for (const a of under) for (const d of over) closest = Math.min(closest, Math.hypot(fr[(f * n + a) * FRAME_STRIDE + F.x] - fr[(f * n + d) * FRAME_STRIDE + F.x], fr[(f * n + a) * FRAME_STRIDE + F.z] - fr[(f * n + d) * FRAME_STRIDE + F.z]));
    }
  }
  // Contact between a car on deck and one underneath would be a bug.
  for (const e of tl.events.filter((e) => e.type === 'contact')) {
    const f = Math.min(tl.frameCount - 1, Math.round(e.t / tl.frameDt));
    const ys = e.cars.map((k) => fr[(f * n + k) * FRAME_STRIDE + F.y]);
    if (Math.abs(ys[0] - ys[1]) > 2) odd.push(`seed ${seed} t ${e.t.toFixed(1)}: contact between cars ${ys.map((y) => y.toFixed(1)).join(' and ')} m up, ${e.cars.map((k) => onDeck(fr[(f * n + k) * FRAME_STRIDE + F.x], fr[(f * n + k) * FRAME_STRIDE + F.z])[0].toFixed(0)).join(' and ')} m along the deck`);
  }
}
const avg = (v: number[]) => (v.length ? v.reduce((a, d) => a + d, 0) / v.length : NaN);
const q = (v: number[], p: number) => [...v].sort((a, d) => a - d)[Math.floor((v.length - 1) * p)] ?? NaN;
console.log(`${sum.races} races of ${CARS} cars and ${LAPS} laps: ${sum.finished} finished, ${sum.dnf} retired, ${sum.jokers} joker laps`);
console.log(`lap time (after lap 1): average ${avg(sum.lap).toFixed(1)} s, quickest ${q(sum.lap, 0).toFixed(1)} s`);
console.log(`per race: ${(sum.overtakes / sum.races).toFixed(1)} overtakes, ${(sum.contacts / sum.races).toFixed(1)} contacts, ${(sum.spins / sum.races).toFixed(1)} spins`);
console.log(`flights: ${sum.flights} (${(sum.flights / (sum.starters * LAPS)).toFixed(2)} per car per lap), airtime ${q(sum.air, 0.05).toFixed(2)} / ${q(sum.air, 0.5).toFixed(2)} / ${q(sum.air, 0.95).toFixed(2)} s (5%, middle, 95%)`);
console.log(`speed at the jump: ${(q(sum.speed, 0.05) * 3.6).toFixed(0)} / ${(q(sum.speed, 0.5) * 3.6).toFixed(0)} / ${(q(sum.speed, 0.95) * 3.6).toFixed(0)} km/h; they land ${q(sum.range, 0.05).toFixed(0)} / ${q(sum.range, 0.5).toFixed(0)} / ${q(sum.range, 0.95).toFixed(0)} m past it`);
console.log(`bad landings: ${sum.bad} (${((sum.bad / Math.max(1, sum.flights)) * 100).toFixed(1)}% of flights)`);
console.log(`frames with one car on deck right above another underneath: ${both}; closest in plan ${closest.toFixed(1)} m`);
console.log(odd.length ? `ODD (${odd.length}):\n  ${odd.slice(0, 25).join('\n  ')}` : 'Nothing odd: no jumps in progress, no wrong heights, no contact between the two levels.');
