/**
 * npm run sound -- [folder]
 * Writes the game's sounds as WAV files, to check them without playing a race:
 * each engine, each surface, a few crashes, a landing and the crowd. Prints how
 * loud and how bright each one is, and how fast the mixer runs with 15 cars.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { clamp } from '../src/audio/synth/dsp';
import { ENGINES } from '../src/audio/synth/engineVoice';
import { RaceMixer } from '../src/audio/synth/mixer';
import { C, CAR_STRIDE, MATERIALS, type MixerMessage } from '../src/audio/synth/protocol';
import { readRecording } from '../src/audio/synth/recorded';
import { measure, wav } from './lib/wav';

const SR = 48000;
const BLOCK = 128;
const dir = resolve(process.argv[2] ?? 'sounds');
mkdirSync(dir, { recursive: true });
const wavFile = readFileSync(resolve(import.meta.dirname, '../assets/sounds/deep-engine.wav'));
const recording = readRecording(wavFile.buffer.slice(wavFile.byteOffset, wavFile.byteOffset + wavFile.byteLength) as ArrayBuffer);

type CarValues = Partial<Record<keyof typeof C, number>>;
interface Scene {
  seconds: number;
  engines?: number[];
  /** What car `i` does at time t. */
  car?: (t: number, i: number) => CarValues;
  crowd?: number;
  rain?: number;
  at?: [number, MixerMessage][];
}

const REST: CarValues = { rpm: 1700, ignition: 1, material: 0, gain: 1, cutoff: 15000, pitch: 1, behind: 0.6, gear: 3 };

function render(name: string, scene: Scene) {
  const { seconds, engines = [], car, crowd = 0, rain = 0, at = [] } = scene;
  const mixer = new RaceMixer(SR);
  mixer.message({ type: 'recording', recording });
  mixer.message({ type: 'grid', engines });
  const n = Math.ceil((seconds * SR) / BLOCK) * BLOCK;
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const todo = [...at];
  const t0 = performance.now();
  for (let i = 0; i < n; i += BLOCK) {
    const t = i / SR;
    if ((i / BLOCK) % 6 === 0) {
      const cars = new Float32Array(engines.length * CAR_STRIDE);
      engines.forEach((_, k) => {
        for (const [key, v] of Object.entries({ ...REST, ...car?.(t, k) })) cars[k * CAR_STRIDE + C[key as keyof typeof C]] = v;
      });
      mixer.message({ type: 'frame', cars, crowd, crowdPan: 0, rain: t < seconds - 0.4 ? rain : 0, pace: 1 });
    }
    while (todo.length && todo[0][0] <= t) mixer.message(todo.shift()![1]);
    mixer.process(left.subarray(i, i + BLOCK), right.subarray(i, i + BLOCK), BLOCK);
  }
  const took = (performance.now() - t0) / 1000;
  writeFileSync(resolve(dir, `${name}.wav`), wav(left, right, SR));
  const m = measure(left, SR);
  console.log(`${name.padEnd(18)} ${m.db.toFixed(1).padStart(6)} dB  peak ${m.peak.toFixed(2)}  spikiness ${m.crest.toFixed(1).padStart(5)}  centre ${m.centre.toFixed(0).padStart(5)} Hz  ${((100 * took) / seconds).toFixed(1).padStart(5)}% of one core`);
}

/** Up through the gears, off the throttle, back down: one run on a straight. */
function run(t: number): CarValues {
  const up = 7.2;
  if (t < 0.8) return { rpm: 4700, load: 0.95, limiter: 1, gear: 1, speed: 0 };
  if (t < up) {
    const u = (t - 0.8) / 1.28;
    const gear = Math.min(5, Math.floor(u) + 1);
    const w = u - gear + 1;
    return { rpm: (gear === 1 ? 4600 : 5100) + (gear === 1 ? 2300 : 1800) * Math.min(1, w) ** 0.8, load: 1, gear, speed: 6 + 32 * ((t - 0.8) / 6.4) ** 0.7 };
  }
  const u = (t - up) / 0.55;
  const gear = Math.max(2, 4 - Math.floor(u));
  return { rpm: t < 9.4 ? 6200 - 1500 * (u % 1) : 4000, load: 0, gear, speed: clamp(38 - (t - up) * 11, 12, 38) };
}

ENGINES.forEach((e, i) => render(`engine-${e.name}`, { seconds: 10, engines: [i], car: run }));
// On and off the throttle: what the turbo does on every lift.
render('turbo', { seconds: 7, engines: [0], car: (t) => ({ rpm: t % 2.3 < 1.2 ? 4200 + 2100 * (t % 2.3) : 5600 - 1100 * ((t % 2.3) - 1.2), load: t % 2.3 < 1.2 ? 1 : 0, speed: 24 }) });
for (const [m, name] of MATERIALS.entries()) {
  // The engine off: only the tyres. Rolling, then sliding.
  render(`tyres-${name}`, { seconds: 5, engines: [0], car: (t) => ({ ignition: 0, rpm: 0, material: m, speed: 8 + 5 * t, slip: t > 2.5 && t < 4 ? 0.6 : 0.05 }) });
}
// Ten cars nose to tail on gravel, engines off: a pack must not drown everything.
render('gravel-ten-cars', { seconds: 4, engines: Array(10).fill(0), car: (_, i) => ({ ignition: 0, rpm: 0, material: 1, speed: 24, slip: 0.2, gain: i ? 0.55 : 1 }) });
render('scrape', { seconds: 2, engines: [0], car: (t) => ({ ignition: 0, rpm: 0, speed: 24, scrape: t > 0.3 && t < 1.4 ? 1 : 0 }) });
render('flat-tyre', { seconds: 3, engines: [0], car: () => ({ ignition: 0, rpm: 0, speed: 14, puncture: 1 }) });
const hit = (kind: 'crash' | 'landing', force: number): MixerMessage => ({ type: 'hit', kind, force, gain: 0.45 + 0.75 * force, pan: 0, cutoff: 15000, pitch: 1 });
render('crashes', { seconds: 11, at: [0.05, 0.25, 0.5, 0.75, 1, 1].map((f, i) => [0.3 + i * 1.8, hit('crash', f)]) });
render('landings', { seconds: 5, at: [0.3, 0.45, 0.8, 1].map((f, i) => [0.2 + i * 1.2, hit('landing', f)]) });
render('crowd', { seconds: 9, crowd: 1, at: [[3, { type: 'cheer', amount: 1 }]] });
render('rain', { seconds: 6, rain: 1 });
render('fifteen-cars', { seconds: 8, engines: Array.from({ length: 15 }, (_, i) => i % 2), crowd: 0.5, car: (t, i) => ({ ...run((t + i * 0.37) % 9.5), material: i % 6, slip: 0.3, pan: ((i % 5) - 2) * 0.3, gain: i === 0 ? 1 : 0.5 / (1 + i * 0.4) }) });
console.log(`\nWritten to ${dir}`);
