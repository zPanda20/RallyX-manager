/**
 * Crashes and landings, made once at the start and then played back.
 *
 * A crash is layers of things breaking: a thump, a crunch of small pieces
 * giving way, sheet metal bending (its ringing slides down as it warps),
 * plastic bumpers clacking, and carbon fibre snapping with a spray of
 * splinters. Harder hits have more of each, last longer and end with bits
 * landing on the road.
 */
import { clamp, decay, Noise, soft, Svf } from './dsp';

/** Ringing pitches of a loose metal panel, against its lowest. */
const PANEL = [1, 1.58, 2.23, 2.92, 3.61, 4.68, 6.13];

/** A layer: adds itself into the sound. */
class Clip {
  readonly data: Float32Array;
  constructor(
    readonly sr: number,
    seconds: number,
    readonly rnd: Noise,
  ) {
    this.data = new Float32Array(Math.ceil(seconds * sr));
  }

  /** A burst of filtered noise. `attack` and `fall` in seconds. */
  burst(at: number, amp: number, freq: number, q: number, fall: number, part: 'band' | 'high' | 'low' = 'band') {
    const { sr, data, rnd } = this;
    const f = new Svf(sr, freq, q);
    const k = decay(fall, sr);
    let e = amp;
    const end = Math.min(data.length, Math.ceil((at + fall * 5) * sr));
    for (let i = Math.floor(at * sr); i < end; i++) {
      f.run(rnd.next() * e);
      data[i] += f[part];
      e *= k;
    }
  }

  /** A ringing pitch that can slide from `freq` to `freq * bend`. */
  ring(at: number, amp: number, freq: number, fall: number, bend = 1, bendTime = 0.1, wobble = 0) {
    const { sr, data, rnd } = this;
    // A turning arrow gives the sine; its speed is brought up to date every few samples.
    const STEP = 24;
    const k = decay(fall, sr);
    const bk = decay(bendTime, sr / STEP);
    let b = 1;
    let shake = 0;
    let shakeTo = 0;
    let x = 0;
    let y = amp;
    const end = Math.min(data.length, Math.ceil((at + fall * 5) * sr));
    for (let i = Math.floor(at * sr); i < end; i += STEP) {
      if (wobble && (rnd.unit() * sr) / STEP < 55) shakeTo = rnd.next() * wobble;
      shake += (shakeTo - shake) * 0.21;
      const w = (6.2831853 * freq * (bend + (1 - bend) * b) * (1 + shake)) / sr;
      const c = Math.cos(w) * k;
      const s = Math.sin(w) * k;
      const stop = Math.min(end, i + STEP);
      for (let j = i; j < stop; j++) {
        data[j] += x;
        const nx = x * c + y * s;
        y = y * c - x * s;
        x = nx;
      }
      b *= bk;
    }
  }

  /** Even out the peak and round off the top. */
  finish(peak: number, squash: number): Float32Array {
    const { data, sr } = this;
    let top = 1e-6;
    for (const v of data) top = Math.max(top, Math.abs(v));
    const fade = Math.floor(0.02 * sr);
    const norm = soft(squash);
    for (let i = 0; i < data.length; i++) {
      data[i] = (soft((data[i] / top) * squash) / norm) * peak * clamp((data.length - i) / fade, 0, 1);
    }
    return data;
  }
}

/** Sheet metal: hit once, then buckling a few more times as it gives way. */
function metal(c: Clip, force: number) {
  const { rnd } = c;
  const panels = 2 + Math.round(2 * force);
  for (let p = 0; p < panels; p++) {
    const base = rnd.range(170, 430);
    const hits = 1 + Math.round(rnd.range(1, 2 + 5 * force));
    let at = rnd.range(0, 0.02);
    for (let h = 0; h < hits; h++) {
      const amp = (h === 0 ? 0.3 : 0.2 * rnd.range(0.4, 1)) * (0.6 + 0.4 * force);
      // Bent metal rings lower and shorter each time.
      const sunk = 1 - 0.07 * h;
      for (const m of PANEL) {
        c.ring(at, (amp * rnd.range(0.4, 1)) / m ** 0.45, base * m * sunk * rnd.range(0.985, 1.015), (0.05 + 0.11 * force) / m ** 0.5, 1 - rnd.range(0.12, 0.34), rnd.range(0.03, 0.1), 0.03 + 0.05 * force);
      }
      at += rnd.range(0.02, 0.09);
    }
  }
}

/** The long creak of a body panel folding. */
function groan(c: Clip, force: number) {
  const { rnd, sr, data } = c;
  const from = Math.floor(rnd.range(0.05, 0.12) * sr);
  const len = Math.floor((0.2 + 0.45 * force) * sr);
  const bodies = [new Svf(sr, rnd.range(480, 700), 9), new Svf(sr, rnd.range(1100, 1500), 11), new Svf(sr, rnd.range(2200, 2900), 9)];
  let phase = 0;
  let f = rnd.range(120, 210);
  let to = f;
  for (let i = 0; i < len && from + i < data.length; i++) {
    if (rnd.unit() * sr < 22) to = rnd.range(70, 230);
    f += (to - f) * 0.0012;
    phase += f / sr;
    let tick = 0;
    if (phase >= 1) {
      phase -= 1;
      tick = rnd.range(0.5, 1.2);
    }
    const u = i / len;
    const e = Math.sin(Math.PI * Math.sqrt(u)) * 0.34 * force;
    for (const b of bodies) {
      b.run(tick * 26);
      data[from + i] += b.band * e;
    }
  }
}

function plastic(c: Clip, force: number) {
  const { rnd } = c;
  const n = 2 + Math.round(5 * force);
  let at = 0.004;
  for (let k = 0; k < n; k++) {
    const amp = rnd.range(0.25, 0.6);
    const base = rnd.range(430, 900);
    // Hollow and dull: a few close pitches that die at once.
    for (const m of [1, 1.43, 2.1]) c.ring(at, (amp * 0.6) / m, base * m, rnd.range(0.009, 0.022), 0.85, 0.01);
    c.burst(at, amp * 0.8, base * 2.6, 1.2, 0.007);
    at += rnd.range(0.015, 0.07);
  }
}

/** Carbon fibre: dry, sharp cracks, each with a shower of splinters. */
function carbon(c: Clip, force: number) {
  const { rnd } = c;
  const n = 1 + Math.round(8 * force);
  for (let k = 0; k < n; k++) {
    const at = 0.006 + rnd.unit() ** 1.4 * (0.05 + 0.4 * force);
    const amp = rnd.range(0.9, 1.9);
    c.burst(at, amp * 1.4, 2600, 0.7, 0.0011, 'high');
    c.burst(at, amp, rnd.range(1800, 3200), 1.8, 0.005);
    const bits = Math.round(rnd.range(6, 14 + 22 * force));
    for (let b = 0; b < bits; b++) c.burst(at + rnd.unit() ** 2 * 0.09, amp * rnd.range(0.08, 0.35), rnd.range(3500, 9000), 3, rnd.range(0.0006, 0.0025));
  }
}

function crunch(c: Clip, force: number) {
  const { rnd } = c;
  const n = Math.round(26 + 130 * force);
  const span = 0.05 + 0.33 * force;
  for (let k = 0; k < n; k++) {
    const v = rnd.unit();
    c.burst(rnd.unit() ** 1.7 * span, 0.12 + 0.75 * v * v, 420 * 11 ** rnd.unit(), rnd.range(0.8, 2.6), rnd.range(0.002, 0.012));
  }
}

/** Pieces bouncing on the road afterwards. */
function debris(c: Clip, force: number, seconds: number) {
  const { rnd } = c;
  const pieces = Math.round(3 + 8 * force);
  for (let p = 0; p < pieces; p++) {
    let at = rnd.range(0.25, 0.6);
    let gap = rnd.range(0.07, 0.22);
    let amp = rnd.range(0.06, 0.2);
    const base = rnd.range(900, 3600);
    while (gap > 0.012 && at < seconds - 0.05) {
      c.burst(at, amp, base * rnd.range(0.95, 1.05), 5, 0.004);
      c.ring(at, amp * 0.35, base * 1.31, 0.012);
      at += gap;
      gap *= rnd.range(0.55, 0.75);
      amp *= 0.75;
    }
  }
}

/** One crash. `force` 0 (a nudge) .. 1 (a big one). */
export function makeCrash(sr: number, force: number, seed: number): Float32Array {
  const seconds = 0.45 + 1.25 * force;
  const c = new Clip(sr, seconds, new Noise(seed));
  c.ring(0, 0.65 + 0.4 * force, 105, 0.045 + 0.06 * force, 0.5, 0.05);
  c.burst(0, 1.6, 240, 0.8, 0.02 + 0.02 * force, 'low');
  crunch(c, force);
  metal(c, force);
  plastic(c, force);
  if (force > 0.2) carbon(c, force);
  if (force > 0.35) {
    groan(c, force);
    debris(c, force, seconds);
  }
  return c.finish(0.45 + 0.5 * force, 1.6 + 0.8 * force);
}

/** A landing: the springs bottom out and everything loose rattles. Hard ones scrape the floor. */
export function makeLanding(sr: number, force: number, seed: number): Float32Array {
  const rnd = new Noise(seed);
  const c = new Clip(sr, 0.5 + 0.4 * force, rnd);
  for (const at of [0, rnd.range(0.05, 0.075)]) {
    c.ring(at, at ? 0.7 : 1, 88, 0.06, 0.5, 0.05);
    c.burst(at, 1.8, 260, 0.8, 0.022, 'low');
  }
  const rattles = 4 + Math.round(10 * force);
  for (let k = 0; k < rattles; k++) {
    const at = rnd.unit() * (0.09 + 0.2 * force);
    const f = rnd.range(600, 2400);
    c.ring(at, rnd.range(0.05, 0.16), f, 0.018);
    c.burst(at, rnd.range(0.1, 0.3), f * 1.7, 2.5, 0.005);
  }
  if (force > 0.5) {
    crunch(c, force * 0.35);
    plastic(c, 0.2);
    for (const m of PANEL) c.ring(0.01, 0.07 / m ** 0.4, 310 * m, 0.08 / m ** 0.5, 0.85, 0.05, 0.05);
  }
  return c.finish(0.4 + 0.5 * force, 1.7);
}

const FORCES = [0.05, 0.25, 0.5, 0.75, 1];
const TAKES = 3;

/** Every crash and landing the mixer can play, a few takes of each. */
export class ImpactBank {
  private readonly crashes: Float32Array[][];
  private readonly landings: Float32Array[][];
  private readonly rnd = new Noise(4242);
  private last = -1;

  constructor(sr: number) {
    const takes = (make: typeof makeCrash) => FORCES.map((f, i) => Array.from({ length: TAKES }, (_, k) => make(sr, f, 100 * i + k + 1)));
    this.crashes = takes(makeCrash);
    this.landings = takes(makeLanding);
  }

  pick(kind: 'crash' | 'landing', force: number): Float32Array {
    const i = Math.round(clamp(force, 0, 1) * (FORCES.length - 1));
    let k = Math.floor(this.rnd.unit() * TAKES) % TAKES;
    // Never the same take twice in a row.
    if (k === this.last) k = (k + 1) % TAKES;
    this.last = k;
    return (kind === 'crash' ? this.crashes : this.landings)[i][k];
  }
}
