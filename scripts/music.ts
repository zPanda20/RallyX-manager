/**
 * npm run music -- [track-12] [--laps 4] [--speed 1] [--seed 1]
 * Checks a track's song in assets/music/songs.json, then simulates a race and
 * prints which part of the song plays when, and how close to the line each change is.
 */
import { existsSync } from 'node:fs';
import { Conductor, raceMoments } from '../src/audio/music/conductor';
import { barSeconds, songFor, type Bars } from '../src/audio/music/songs';
import { drawGrid, DRIVERS, pickField } from '../src/sim/field';
import { KNOBS } from '../src/sim/knobs';
import { initPhysics } from '../src/sim/physics';
import { createSimContext, simulateRace } from '../src/sim/raceSim';
import { dirtShare } from '../src/sim/weather';
import { Track } from '../src/track/track';
import { trackDef } from '../src/track/tracks';

const argv = process.argv.slice(2);
const option = (name: string, or: number) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? Number(argv.splice(i, 2)[1]) : or;
};
const laps = option('laps', 4);
const speed = option('speed', 1);
const seed = option('seed', 1);
const id = argv[0] ?? 'track-12';
const song = songFor(id);
if (!song) throw new Error(`${id} has no song in assets/music/songs.json`);

const wrong: string[] = [];
if (!existsSync(`assets/music/${song.file}`)) wrong.push(`assets/music/${song.file} is missing`);
const check = (name: string, [a, b]: Bars) => {
  if (!(Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b > a)) wrong.push(`${name}: [${a}, ${b}] is not a run of whole bars`);
};
check('grid', song.grid);
check('build', song.build.bars);
check('end', song.end);
for (const [i, l] of [...song.levels, song.last].entries()) {
  const name = i < song.levels.length ? `level ${i + 1}` : 'last';
  check(name, l.loop);
  if (l.from >= l.loop[1]) wrong.push(`${name}: starts at bar ${l.from}, after its loop`);
}
if (song.build.enterAt.some((b) => b < song.build.bars[0] || b >= song.build.bars[1])) wrong.push('build: enterAt is outside its bars');
if (!song.levels[song.reel]) wrong.push(`reel: there is no level ${song.reel}`);
if (wrong.length) throw new Error(wrong.join('\n'));

await initPhysics();
const track = new Track(trackDef(id));
const entries = drawGrid(pickField(DRIVERS, 12, seed), seed, { weather: 'dry', dirt: dirtShare(track) });
const tl = simulateRace(createSimContext(track), { seed, laps, entries, weather: 'dry' }, KNOBS);
const race = raceMoments(tl);
console.log(`${song.title}: ${laps} laps at ${speed}×, a bar is ${barSeconds(song).toFixed(3)} s`);
console.log(`Lights ${race.lights.toFixed(1)}, laps start at ${race.lines.map((l) => l.toFixed(1)).join(', ')}, finish ${race.finish.toFixed(1)}\n`);

const conductor = new Conductor(song, race);
const length = barSeconds(song) * speed;
const pickup = conductor.pickup(0, speed);
let bar: number | null = pickup === null ? null : Math.floor(pickup);
let t = pickup === null ? 0 : (Math.floor(pickup) + 1 - pickup) * length;
console.log(`${(0).toFixed(1).padStart(6)} s  grid      from bar ${pickup?.toFixed(2) ?? '-'}`);
let part = conductor.part;
for (; t < tl.endTime; t += length) {
  const cue = conductor.next(bar, t, speed);
  if (conductor.part !== part || (bar !== null && cue.bar !== bar + 1)) {
    const near = [...race.lines, race.finish].reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));
    const off = (t - near) / speed;
    const what = conductor.part === part ? 'round again' : conductor.part;
    console.log(`${t.toFixed(1).padStart(6)} s  ${what.padEnd(12)} bar ${String(cue.bar ?? '-').padStart(3)}  ${cue.gainDb.toFixed(1)} dB  ${Math.abs(off) < 2 ? `${off >= 0 ? '+' : ''}${off.toFixed(2)} s from the line` : ''}`);
  }
  part = conductor.part;
  bar = cue.bar;
}
