/**
 * npx tsx scripts/track-info.ts [trackId]
 * Prints a track's lengths, heights, surfaces, junctions and an estimated lap time.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Track, speedProfile } from '../src/track/track';
import type { TrackDef } from '../src/track/trackTypes';

const id = process.argv[2] ?? 'track-01';
const def = JSON.parse(readFileSync(resolve(import.meta.dirname, `../tracks/${id}.json`), 'utf8')) as TrackDef;
const t = new Track(def);
const main = t.paths.main;
const f = (v: number, d = 1) => v.toFixed(d);
console.log(`${def.name}`);
console.log(`main lap ${f(main.length)} m, joker ${f(t.paths.joker.length)} m (replaces ${f(t.jokerBypassedLength)} m of the lap), start spur ${f(t.paths.start.length)} m`);
console.log(`joker leaves main at s=${f(t.jokerOut.mainS)}, rejoins at s=${f(t.jokerIn.mainS)}; spur joins at s=${f(t.startJoin.mainS)}`);
let hMin = Infinity, hMax = -Infinity, gMax = 0, gAt = 0;
for (let s = 0; s < main.length; s += 2) {
  const [x, z] = main.pointAt(s);
  const h = t.heightAt(x, z);
  hMin = Math.min(hMin, h); hMax = Math.max(hMax, h);
  const [x2, z2] = main.pointAt(s + 10);
  const g = (t.heightAt(x2, z2) - h) / 10;
  if (Math.abs(g) > Math.abs(gMax)) { gMax = g; gAt = s; }
}
console.log(`height range ${f(hMin)} .. ${f(hMax)} m (${f(hMax - hMin)} m), steepest ${f(gMax * 100)}% at s=${f(gAt, 0)}`);
const { time, v } = speedProfile(t, 'main');
const jp = speedProfile(t, 'joker');
console.log(`estimated lap ${f(time)} s (min corner speed ${f(Math.min(...v) * 3.6, 0)} km/h), joker route ${f(jp.time)} s`);
for (const r of def.surfaces.main ?? []) console.log(`  ${r.type.padEnd(7)} ${f(r.from, 0)}-${f(r.to, 0)} m`);
const k = Array.from(main.ks);
const tight = k.map((v, i) => [Math.abs(v), i]).sort((a, b) => b[0] - a[0]).slice(0, 1)[0];
console.log(`tightest corner radius ${f(1 / tight[0])} m at s=${f(main.ss[tight[1]], 0)}`);
