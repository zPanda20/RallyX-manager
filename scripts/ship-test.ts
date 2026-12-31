/**
 * npx tsx scripts/ship-test.ts [--drop 7] [--dune 5] [--cars 15] [--races 20] [--out file.json]
 *
 * A rough test track for the cargo ship idea, built in memory (it is not one of
 * the game's tracks): a figure 8 whose crossing is a beached ship. The lap goes
 * through a hole in the hull, loops round the stern, climbs a ramp onto the
 * deck, runs the length of it over the hole and jumps off the bow.
 *
 * It answers: do cars keep their line, lap count and order where the two levels
 * overlap, do cars on deck and cars in the hull leave each other alone, and do
 * they fly off the bow and land?
 */
import { writeFileSync } from 'node:fs';
import { Track } from '../src/track/track';
import type { BridgeDef, TrackDef } from '../src/track/trackTypes';
import { TrackPath } from '../src/track/trackPath';
import { createSimContext, simulateRace } from '../src/sim/raceSim';
import { initPhysics } from '../src/sim/physics';
import { drawGrid, DRIVERS, pickField } from '../src/sim/field';
import { KNOBS } from '../src/sim/knobs';
import { dirtShare } from '../src/sim/weather';
import { F, FLAG, FRAME_STRIDE } from '../src/sim/types';
import { control, eased, nearest, resampled, round, rounded, smoothed, type Corner, type P } from './lib/trackDesign';

const arg = (name: string, d: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : d;
};
const outI = process.argv.indexOf('--out');
const DROP = arg('drop', 7);
const DUNE = arg('dune', 3.5);
const CARS = arg('cars', 15);
const RACES = arg('races', 20);
const LAPS = arg('laps', 5);
const KICK = arg('kick', 1);
const DUNE_AT = arg('duneAt', 35);
const DUNE_DOWN = arg('duneDown', 60);

// Ship coordinates: the ship lies along x with its bow at +x, the hole in the hull is at x = 0.
const START_LINE: P = [70, 110];
const at = (x: number, z: number): P => [round(x - START_LINE[0]), round(z - START_LINE[1])];
const corners = (list: Corner[]): Corner[] => list.map(([x, z, r]) => [...at(x, z), r]);
const HALF_DECK = 100;
const MAIN = corners([
  [70, 110, 0],
  // North through the hull, round the stern, and onto the ramp.
  [0, 110, 35], [0, -110, 40], [-230, -110, 45], [-230, 0, 40],
  // Along the deck, off the bow, and back round to the beach straight.
  [270, 0, 45], [270, 110, 45],
]);
const JOKER_OUT = at(205, 0);
const JOKER_IN = at(190, 110);
const JOKER = corners([[335, 0, 40], [335, 135, 40], [245, 135, 30]]);
const START = [at(172, 110), at(78, 110)];
// Only the span over the hole is a bridge. The rest of the deck is ground at deck height (road heights), so it can end in a kicker.
const BRIDGE: BridgeDef = { x: at(0, 0)[0], z: at(0, 0)[1], dirX: 1, dirZ: 0, up: 8, flat: 44, down: 8, base: DROP, top: DROP };

let mainLine = eased(resampled(rounded(MAIN, true), true), 2.5, true);
{
  const start = nearest(mainLine, [0, 0]);
  mainLine = [...mainLine.slice(start), ...mainLine.slice(0, start)];
}
const jokerLine = eased(resampled(rounded([[...mainLine[nearest(mainLine, JOKER_OUT)], 0], ...JOKER, [...mainLine[nearest(mainLine, JOKER_IN)], 0]], false), false), 2, false);
const startLine = resampled(START, false);
const mainPath = new TrackPath({ closed: true, width: 16, points: control(mainLine, true) });
const jokerPath = new TrackPath({ closed: false, width: 12, points: control(jokerLine, false) });
const sMain = (x: number, z: number) => Math.round(mainPath.project(...at(x, z)).s);
const bow = sMain(HALF_DECK, 0);
// Road heights along the ship's line, as [x, m]: the ramp at the stern, the deck, the kicker at the bow, the drop, the dune.
const SHAPE: [number, number][] = [[-180, 0], [-172, 0], [-164, 0.5], [-116, DROP - 0.5], [-108, DROP], [HALF_DECK - 26, DROP], [HALF_DECK - 12, DROP + KICK * 0.25], [HALF_DECK, DROP + KICK], [HALF_DECK + 3, 1.5], [HALF_DECK + 8, 0.2], [HALF_DECK + DUNE_AT - 20, DUNE * 0.4], [HALF_DECK + DUNE_AT, DUNE], [HALF_DECK + DUNE_AT + DUNE_DOWN, 0], [HALF_DECK + DUNE_AT + DUNE_DOWN + 5, 0]];
const through = (pts: [number, number][], q: number) => {
  const k = pts.findIndex((p) => p[0] >= q);
  if (k <= 0) return 0;
  const [a, b] = [pts[k - 1], pts[k]];
  return a[1] + ((b[1] - a[1]) * (q - a[0])) / (b[0] - a[0]);
};
const mainHeight = smoothed(mainLine.map(([x, z], i) => (Math.abs(z + START_LINE[1]) < 6 && Math.abs(mainLine[(i + 1) % mainLine.length][1] - z) < 0.3 ? through(SHAPE, x + START_LINE[0]) : 0)), 0.7, true).map((h) => round(h, 3));

const def = {
  id: 'ship-test',
  name: 'Ship test',
  paths: {
    main: { closed: true, width: 16, points: control(mainLine, true) },
    joker: { closed: false, width: 12, points: control(jokerLine, false), from: { path: 'main' }, to: { path: 'main' } },
    start: { closed: false, width: 16, points: control(startLine, false), to: { path: 'main' } },
  },
  surfaces: { main: [{ from: 0, to: round(mainPath.length), type: 'dirt' }], joker: [{ from: 0, to: round(jokerPath.length), type: 'dirt' }], start: [{ from: 0, to: 100, type: 'dirt' }] },
  elevation: {
    plane: { h0: 0, dhdx: 0, dhdz: 0 },
    bumps: [],
    profiles: { main: mainHeight, joker: jokerLine.map(() => 0), start: startLine.map(() => 0) },
    ridges: [],
    banks: [],
    bridge: BRIDGE,
  },
  startLine: { path: 'main', s: 0 },
  grid: { path: 'start', frontRowGap: 34, rowSpacing: 7.5, perRow: 3, lateralSpacing: 4.6, stagger: 1.5, poleSide: 'right', slots: 15 },
  jumps: [{ path: 'main', s: bow, note: 'Off the bow' }],
  cameras: [],
  scenery: [],
} as unknown as TrackDef;

if (outI >= 0) writeFileSync(process.argv[outI + 1], JSON.stringify(def));

await initPhysics();
const track = new Track(def);
const c = track.crossing!;
const L = track.lapLength;
console.log(`lap ${L.toFixed(0)} m, joker ${jokerPath.length.toFixed(0)} m (replaces ${track.jokerBypassedLength.toFixed(0)} m)`);
console.log(`deck: s ${c.over.map((v) => v.toFixed(0)).join(' to ')}, ${DROP} m up. Hull: s ${c.under.map((v) => v.toFixed(0)).join(' to ')}. Bow at s ${bow}, kicker ${KICK} m, dune ${DUNE} m`);
const ctx = createSimContext(track);

const sum = { races: 0, starters: 0, finished: 0, dnf: 0, flights: 0, air: [] as number[], bad: 0, contacts: 0, spins: 0, overtakes: 0, lap: [] as number[], bowSpeed: [] as number[], range: [] as number[] };
const odd: string[] = [];
let both = 0; // frames with a car on deck right above a car in the hull
let closest = Infinity;
for (let seed = 1; seed <= RACES; seed++) {
  const entries = drawGrid(pickField(DRIVERS, CARS, seed), seed, { weather: 'dry', dirt: dirtShare(track) });
  const tl = simulateRace(ctx, { seed, laps: LAPS, entries, weather: 'dry' }, KNOBS);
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
  }
  // Frame by frame: progress never jumps, and what happens where deck and hull overlap.
  const n = tl.carCount;
  const fr = tl.frames;
  const wasAir = new Array(n).fill(false);
  const tookOff = new Array(n).fill(0);
  for (let f = 1; f < tl.frameCount; f++) {
    const hull: number[] = [];
    const deck: number[] = [];
    for (let k = 0; k < n; k++) {
      const o = (f * n + k) * FRAME_STRIDE;
      const p = (o - n * FRAME_STRIDE);
      const dp = fr[o + F.progress] - fr[p + F.progress];
      const x = fr[o + F.x] + START_LINE[0];
      const z = fr[o + F.z] + START_LINE[1];
      if ((dp < -1 || dp > 60 * tl.frameDt + 3) && ((fr[o + F.flags] ^ fr[p + F.flags]) & FLAG.onJoker) === 0) odd.push(`seed ${seed} car ${k} t ${(f * tl.frameDt).toFixed(1)}: progress moved ${dp.toFixed(1)} m in a frame at ${x.toFixed(0)}, ${z.toFixed(0)}, flags ${fr[o + F.flags]}`);
      if (process.argv.includes('--trace') && seed === 1 && k === 0 && x > 85 && x < 190 && Math.abs(z) < 5) console.log(`  t ${(f * tl.frameDt).toFixed(2)} x ${x.toFixed(1)} y ${fr[o + F.y].toFixed(2)} v ${fr[o + F.speed].toFixed(1)} ground ${track.heightAt(fr[o + F.x], fr[o + F.z]).toFixed(2)} ${(fr[o + F.flags] & FLAG.airborne) ? 'air' : ''}`);
      const y = fr[o + F.y];
      const air = (fr[o + F.flags] & FLAG.airborne) !== 0;
      if (air && !wasAir[k]) {
        tookOff[k] = x;
        if (Math.abs(x - HALF_DECK) < 14) sum.bowSpeed.push(fr[o + F.speed]);
      }
      if (!air && wasAir[k] && tookOff[k] > 80 && tookOff[k] < 112) sum.range.push(x - HALF_DECK);
      wasAir[k] = air;
      if (Math.abs(x) < 9 && Math.abs(z) < 9) (y > DROP / 2 ? deck : hull).push(k);
      // A car on the deck must be at deck height, a car in the hull on the sand.
      if (Math.abs(z) < 4 && Math.abs(x) > 12 && Math.abs(x) < HALF_DECK - 28 && Math.abs(y - DROP) > 0.6) odd.push(`seed ${seed} car ${k}: on the deck's line at x ${x.toFixed(0)} but ${y.toFixed(1)} m up`);
      if (Math.abs(x) < 4 && Math.abs(z) > 12 && Math.abs(z) < 50 && y > 1) odd.push(`seed ${seed} car ${k}: in the hull's line at z ${z.toFixed(0)} but ${y.toFixed(1)} m up`);
    }
    if (hull.length && deck.length) {
      both++;
      for (const a of hull) for (const b of deck) closest = Math.min(closest, Math.hypot(fr[(f * n + a) * FRAME_STRIDE + F.x] - fr[(f * n + b) * FRAME_STRIDE + F.x], fr[(f * n + a) * FRAME_STRIDE + F.z] - fr[(f * n + b) * FRAME_STRIDE + F.z]));
    }
  }
  // Contacts between a car on deck and one in the hull would be a bug: look for contact events at the crossing with cars on two levels.
  for (const e of tl.events.filter((e) => e.type === 'contact')) {
    const f = Math.min(tl.frameCount - 1, Math.round(e.t / tl.frameDt));
    const ys = e.cars.map((k) => fr[(f * n + k) * FRAME_STRIDE + F.y]);
    if (Math.abs(ys[0] - ys[1]) > 2) odd.push(`seed ${seed} t ${e.t.toFixed(1)}: contact between cars ${ys.map((y) => y.toFixed(1)).join(' and ')} m up at x ${e.cars.map((k) => (fr[(f * n + k) * FRAME_STRIDE + F.x] + START_LINE[0]).toFixed(0)).join(', ')}`);
  }
}
const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
const q = (v: number[], p: number) => [...v].sort((a, b) => a - b)[Math.floor((v.length - 1) * p)] ?? NaN;
console.log(`${sum.races} races of ${CARS} cars and ${LAPS} laps: ${sum.finished} finished, ${sum.dnf} retired`);
console.log(`lap time (after lap 1): average ${avg(sum.lap).toFixed(1)} s, quickest ${q(sum.lap, 0).toFixed(1)} s`);
console.log(`per race: ${(sum.overtakes / sum.races).toFixed(1)} overtakes, ${(sum.contacts / sum.races).toFixed(1)} contacts, ${(sum.spins / sum.races).toFixed(1)} spins`);
console.log(`flights: ${sum.flights} (${(sum.flights / (sum.starters * LAPS)).toFixed(2)} per car per lap), airtime ${q(sum.air, 0.05).toFixed(2)} / ${q(sum.air, 0.5).toFixed(2)} / ${q(sum.air, 0.95).toFixed(2)} s (5%, middle, 95%)`);
console.log(`speed at the bow: ${(q(sum.bowSpeed, 0.05) * 3.6).toFixed(0)} / ${(q(sum.bowSpeed, 0.5) * 3.6).toFixed(0)} / ${(q(sum.bowSpeed, 0.95) * 3.6).toFixed(0)} km/h; they land ${q(sum.range, 0.05).toFixed(0)} / ${q(sum.range, 0.5).toFixed(0)} / ${q(sum.range, 0.95).toFixed(0)} m past it`);
console.log(`bad landings: ${sum.bad} (${((sum.bad / Math.max(1, sum.flights)) * 100).toFixed(1)}% of flights)`);
console.log(`frames with one car on deck right above another in the hull: ${both}; closest in plan ${closest.toFixed(1)} m`);
console.log(odd.length ? `ODD (${odd.length}):\n  ${odd.slice(0, 25).join('\n  ')}` : 'Nothing odd: no jumps in progress, no wrong heights, no contact between the two levels.');

if (process.argv.includes('--ground')) {
  const g = (x: number, z: number) => track.heightAt(...at(x, z)).toFixed(1);
  console.log('hull road, z 60 to -60 at x 0:', [60, 40, 30, 20, 12, 8, 4, 0, -4, -8, -12, -20, -30, -40, -60].map((z) => g(0, z)).join(' '));
  console.log('hull road edges x ±8 at z 0, ±6:', [-8, 8].flatMap((x) => [-6, 0, 6].map((z) => g(x, z))).join(' '));
  console.log('ground under the deck line, x -40 to 40:', [-40, -34, -30, -26, -20, -10, 0, 10, 20, 26, 30, 34, 40].map((x) => g(x, 0)).join(' '));
  console.log('bow, x 70 to 200 by 5:', Array.from({ length: 27 }, (_, i) => g(70 + i * 5, 0)).join(' '));
}
