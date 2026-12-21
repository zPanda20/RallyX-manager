/**
 * npm run drama -- [races] [laps]
 * Simulates many seeded races on track 1 and reports the entertainment numbers
 * against the targets in config/drama.json. (Early version: the full harness,
 * with contact physics, spins and failures, comes with milestone 3.)
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Track } from '../src/track/track';
import type { TrackDef } from '../src/track/trackTypes';
import { createSimContext, simulateRace } from '../src/sim/raceSim';
import { drawGrid, DRIVERS, pickField } from '../src/sim/field';
import { DRAMA, KNOBS } from '../src/sim/knobs';
import { F, FRAME_STRIDE, type RaceTimeline } from '../src/sim/types';

const races = Number(process.argv[2] ?? 100);
const laps = Number(process.argv[3] ?? 5);
const def = JSON.parse(readFileSync(resolve(import.meta.dirname, '../tracks/track-01.json'), 'utf8')) as TrackDef;
const ctx = createSimContext(new Track(def));

const stats = { overtakes: 0, leadChangeRaces: 0, leadChanges: 0, incidentRaces: 0, contacts: 0, mistakes: 0, margins: [] as number[], jokerLeadSwaps: 0, winnerFromGrid: [] as number[], time: 0 };
const t0 = performance.now();
for (let seed = 1; seed <= races; seed++) {
  const entries = drawGrid(pickField(DRIVERS, 10, seed), seed);
  const tl = simulateRace(ctx, { seed, laps, entries }, KNOBS);
  const count = (t: string) => tl.events.filter((e) => e.type === t).length;
  stats.overtakes += count('overtake');
  stats.contacts += count('contact');
  stats.mistakes += count('mistake');
  if (count('contact') + count('mistake') > 0) stats.incidentRaces++;
  const lc = leadChanges(tl);
  stats.leadChanges += lc.changes;
  stats.jokerLeadSwaps += lc.viaJoker;
  if (lc.changes > 0) stats.leadChangeRaces++;
  const [a, b] = tl.results;
  if (a?.totalTime != null && b?.totalTime != null) stats.margins.push(b.totalTime - a.totalTime);
  stats.winnerFromGrid.push(a.gridPosition);
}
stats.time = performance.now() - t0;

const T = DRAMA.targets as { overtakesPerRace: [number, number]; leadChangeShare: number; incidentShare: number; closeFinishShare: number; closeFinishMargin: number };
const pct = (v: number) => `${(v * 100).toFixed(0)}%`;
const per = (v: number) => (v / races).toFixed(2);
const close = stats.margins.filter((m) => m < T.closeFinishMargin).length / stats.margins.length;
const sorted = [...stats.margins].sort((x, y) => x - y);
const ok = (b: boolean) => (b ? 'ok ' : 'OFF');
console.log(`${races} races x ${laps} laps on track 1 (${(stats.time / races).toFixed(0)} ms per race)\n`);
console.log(`${ok(+per(stats.overtakes) >= T.overtakesPerRace[0] && +per(stats.overtakes) <= T.overtakesPerRace[1])} overtakes per race     ${per(stats.overtakes)}   (target ${T.overtakesPerRace.join('-')})`);
console.log(`${ok(stats.leadChangeRaces / races >= T.leadChangeShare)} races with a lead change ${pct(stats.leadChangeRaces / races)}   (target >= ${pct(T.leadChangeShare)}; ${per(stats.leadChanges)} per race, ${per(stats.jokerLeadSwaps)} via the joker)`);
console.log(`${ok(stats.incidentRaces / races >= T.incidentShare)} races with an incident   ${pct(stats.incidentRaces / races)}   (target >= ${pct(T.incidentShare)}; contacts ${per(stats.contacts)}, mistakes ${per(stats.mistakes)} per race)`);
console.log(`${ok(Math.abs(close - T.closeFinishShare) < 0.15)} wins by < ${T.closeFinishMargin} s         ${pct(close)}   (target about ${pct(T.closeFinishShare)}; median margin ${sorted[Math.floor(sorted.length / 2)].toFixed(2)} s)`);
const fromPole = stats.winnerFromGrid.filter((g) => g === 1).length / races;
const fromFront = stats.winnerFromGrid.filter((g) => g <= 3).length / races;
console.log(`    winner from pole ${pct(fromPole)}, from the front row ${pct(fromFront)}`);

/** Leader changes from the frames (held for 2 s), and how many involved a joker. */
function leadChanges(tl: RaceTimeline) {
  const n = tl.carCount;
  let leader = -1;
  let candidate = -1;
  let since = 0;
  let changes = 0;
  let viaJoker = 0;
  for (let f = 0; f < tl.frameCount; f++) {
    const t = f * tl.frameDt;
    if (t < tl.startTime + 3) continue;
    let best = 0;
    for (let c = 1; c < n; c++) if (tl.frames[(f * n + c) * FRAME_STRIDE + F.progress] > tl.frames[(f * n + best) * FRAME_STRIDE + F.progress]) best = c;
    if (leader < 0) leader = best;
    if (best !== candidate) {
      candidate = best;
      since = t;
    }
    if (candidate !== leader && t - since > 2) {
      changes++;
      if (tl.events.some((e) => (e.type === 'joker-in' || e.type === 'joker-out') && Math.abs(e.t - since) < 4 && (e.cars[0] === leader || e.cars[0] === candidate))) viaJoker++;
      leader = candidate;
    }
    if (tl.frames[(f * n + leader) * FRAME_STRIDE + F.lap] > tl.laps) break;
  }
  return { changes, viaJoker };
}
