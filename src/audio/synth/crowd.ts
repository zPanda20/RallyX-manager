/**
 * The crowd: people talking and clapping a little all the time, and a roar with
 * applause when something happens. Voices here are mostly breath with only a
 * little buzz: many steady buzzes together sound like a beehive. Kept quiet on
 * purpose.
 */
import { clamp, decay, Noise, Svf } from './dsp';

/** The three lowest resonances of a few vowels (Hz): what makes a sound a voice. */
const VOWELS = [
  [730, 1090, 2440],
  [570, 840, 2410],
  [660, 1720, 2410],
  [530, 1840, 2480],
  [490, 1350, 1690],
  [440, 1020, 2240],
];

/** Somebody talking: short syllables that jump between vowels, with pauses. Somebody shouting: long ones that rise and fall. */
function voice(out: Float32Array, sr: number, rnd: Noise, shout: boolean) {
  const size = rnd.range(0.92, 1.2);
  const f = [new Svf(sr, 600, 5), new Svf(sr, 1200, 7), new Svf(sr, 2400, 7)];
  const consonant = new Svf(sr, rnd.range(3200, 5200), 0.9);
  const thin = new Svf(sr, 260, 0.7);
  const base = shout ? rnd.range(210, 400) : rnd.range(95, 220);
  const amp = rnd.range(0.35, 1);
  let phase = rnd.unit();
  let throat = 0;
  let i = 0;
  while (i < out.length) {
    if (rnd.unit() < (shout ? 0.3 : 0.4)) {
      i += Math.floor(sr * (shout ? rnd.range(0.2, 0.9) : rnd.range(0.08, 0.7)));
      continue;
    }
    const len = Math.floor(sr * (shout ? rnd.range(0.35, 1.1) : rnd.range(0.07, 0.2)));
    const v = VOWELS[Math.floor(rnd.unit() * VOWELS.length) % VOWELS.length];
    f.forEach((x, k) => x.set(v[k] * size, 5 + k));
    const p0 = base * rnd.range(0.85, 1.25);
    const p1 = p0 * (shout ? rnd.range(0.8, 1.45) : rnd.range(0.72, 1.1));
    const loud = amp * rnd.range(0.4, 1);
    const hiss = shout ? 0 : rnd.unit() * 0.5;
    for (let k = 0; k < len && i < out.length; k++, i++) {
      const u = k / len;
      const e = Math.min(1, u * 9) * (1 - u) ** 0.7 * loud;
      phase += ((p0 + (p1 - p0) * u) * (1 + 0.03 * rnd.next())) / sr;
      if (phase >= 1) phase -= 1;
      // A soft buzz (treble rounded off) and a lot of breath.
      throat += (phase * 2 - 1 - throat) * 0.22;
      const x = (throat * 0.75 + rnd.next() * 0.6) * e;
      let y = 0;
      for (let q = 0; q < 3; q++) {
        f[q].run(x);
        y += f[q].band * (q === 0 ? 1 : 0.65);
      }
      consonant.run(rnd.next() * hiss * loud * clamp(1 - u * 5, 0, 1));
      thin.run(y + consonant.band * 0.5);
      out[i] += thin.high;
    }
  }
}

/** Hands: every clap is a tiny dry slap. */
function claps(out: Float32Array, sr: number, rnd: Noise, people: number, amp: number) {
  for (let p = 0; p < people; p++) {
    const tone = new Svf(sr, rnd.range(850, 2300), 1.6);
    const k = decay(rnd.range(0.002, 0.005), sr);
    const beat = rnd.range(0.19, 0.29) * sr;
    const loud = amp * rnd.range(0.3, 1);
    for (let at = rnd.unit() * beat; at < out.length; at += beat * rnd.range(0.86, 1.14)) {
      let e = loud * rnd.range(0.6, 1);
      const from = Math.floor(at);
      for (let i = from; i < Math.min(out.length, from + 0.03 * sr); i++) {
        tone.run(rnd.next() * e);
        out[i] += tone.band;
        e *= k;
      }
    }
  }
}

/** The part of a cheer where no single voice can be made out. */
function roar(out: Float32Array, sr: number, rnd: Noise, amp: number) {
  const bands = [new Svf(sr, 620, 1.1), new Svf(sr, 1150, 1.3), new Svf(sr, 2500, 1.4)];
  const level = [1, 0.8, 0.35];
  const now = [0.5, 0.5, 0.5];
  const to = [0.5, 0.5, 0.5];
  for (let i = 0; i < out.length; i++) {
    const x = rnd.next();
    for (let b = 0; b < 3; b++) {
      if (rnd.unit() * sr < 5) to[b] = rnd.range(0.55, 1);
      now[b] += (to[b] - now[b]) * 0.0006;
      bands[b].run(x);
      out[i] += bands[b].band * now[b] * level[b] * amp;
    }
  }
}

/** A loop at a third of the sample rate: nothing in it is higher than that needs. */
function loopOf(sr: number, seconds: number, cheer: boolean): Float32Array {
  const rnd = new Noise(cheer ? 991 : 613);
  const n = Math.floor(seconds * sr);
  const out = new Float32Array(n);
  for (let v = 0; v < (cheer ? 26 : 38); v++) voice(out, sr, rnd, cheer);
  claps(out, sr, rnd, cheer ? 40 : 1, cheer ? 1.5 : 0.35);
  roar(out, sr, rnd, cheer ? 1.1 : 0.28);
  // Cross-fade the end into the start, then set the level.
  const fade = Math.floor(0.4 * sr);
  const loop = out.slice(0, n - fade);
  let power = 0;
  for (let i = 0; i < fade; i++) {
    const u = i / fade;
    loop[i] = out[i] * Math.sqrt(u) + out[n - fade + i] * Math.sqrt(1 - u);
  }
  for (const s of loop) power += s * s;
  const norm = 1 / Math.sqrt(power / loop.length);
  for (let i = 0; i < loop.length; i++) loop[i] *= norm;
  return loop;
}

const THIN = 3;

export class Crowd {
  private readonly talk: Float32Array;
  private readonly shout: Float32Array;
  private at = 0;
  private near = 0;
  private pan = 0;
  private cheerTo = 0;
  private cheerNow = 0;

  constructor(private readonly sr: number) {
    this.talk = loopOf(sr / THIN, 6.3, false);
    this.shout = loopOf(sr / THIN, 5.1, true);
  }

  cheer(amount: number) {
    this.cheerTo = Math.min(1, Math.max(this.cheerTo, amount));
  }

  /** Add `n` samples. `near` 0..1 is how close the stands are. */
  render(left: Float32Array, right: Float32Array, n: number, near: number, pan: number) {
    const dt = n / this.sr;
    this.near += (near - this.near) * (1 - Math.exp(-dt / 0.25));
    this.pan += (pan - this.pan) * (1 - Math.exp(-dt / 0.25));
    this.cheerTo *= decay(1.5, 1 / dt);
    this.cheerNow += (this.cheerTo - this.cheerNow) * (1 - Math.exp(-dt / 0.22));
    if (this.near < 0.002) return;
    const talk = 0.03 * this.near;
    const shout = 0.085 * this.cheerNow * this.near;
    const l = Math.sqrt(0.5 - 0.35 * this.pan) * 1.41;
    const r = Math.sqrt(0.5 + 0.35 * this.pan) * 1.41;
    // The two ears hear the same loop from different places in it: a wide crowd from one recording.
    for (let i = 0; i < n; i++) {
      this.at += 1 / THIN;
      const L = read(this.talk, this.at) * talk + read(this.shout, this.at) * shout;
      const R = read(this.talk, this.at + 23000) * talk + read(this.shout, this.at + 17000) * shout;
      left[i] += L * l;
      right[i] += R * r;
    }
    if (this.at > 1e7) this.at -= this.talk.length * Math.floor(this.at / this.talk.length);
  }
}

function read(loop: Float32Array, at: number): number {
  const i = Math.floor(at);
  const a = loop[i % loop.length];
  return a + (loop[(i + 1) % loop.length] - a) * (at - i);
}
