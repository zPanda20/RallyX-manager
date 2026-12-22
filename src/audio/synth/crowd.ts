/** The crowd: many made-up voices, talking all the time and shouting when something happens. Kept quiet on purpose. */
import { decay, Noise, Svf } from './dsp';

/** The two lowest resonances of a few vowels (Hz): what makes a buzz sound like a voice. */
const VOWELS = [
  [730, 1090],
  [570, 840],
  [660, 1720],
  [440, 1020],
  [300, 870],
];

/** A loop of voices at a third of the sample rate: nothing in it is higher than that needs. */
function voices(sr: number, seconds: number, count: number, shout: boolean): Float32Array {
  const rnd = new Noise(shout ? 991 : 613);
  const n = Math.floor(seconds * sr);
  const out = new Float32Array(n);
  for (let v = 0; v < count; v++) {
    const pitch = shout ? rnd.range(190, 480) : rnd.range(95, 235);
    const [f1, f2] = VOWELS[Math.floor(rnd.unit() * VOWELS.length) % VOWELS.length];
    const a = new Svf(sr, f1 * rnd.range(0.9, 1.2), 6);
    const b = new Svf(sr, f2 * rnd.range(0.9, 1.2), 8);
    const amp = rnd.range(0.4, 1);
    const wobble = rnd.range(4, 6.5);
    let phase = rnd.unit();
    let level = 0;
    let to = 0;
    let bend = 1;
    let bendTo = 1;
    let left = 0;
    let shake = 1;
    for (let i = 0; i < n; i++) {
      if (--left <= 0) {
        // The next syllable, or a breath.
        const speak = rnd.unit() < (shout ? 0.85 : 0.6);
        left = Math.floor(sr * (shout ? rnd.range(0.35, 1.3) : rnd.range(0.07, 0.3)));
        to = speak ? rnd.range(0.3, 1) : 0;
        bendTo = shout ? rnd.range(0.85, 1.3) : rnd.range(0.85, 1.18);
      }
      level += (to - level) * 0.0016;
      bend += (bendTo - bend) * 0.0006;
      if ((i & 31) === 0) shake = 1 + 0.012 * Math.sin((6.2831853 * wobble * i) / sr);
      phase += (pitch * bend * shake) / sr;
      if (phase >= 1) phase -= 1;
      const buzz = (phase * 2 - 1) * level + rnd.next() * 0.25 * level;
      a.run(buzz);
      b.run(buzz);
      out[i] += (a.band + b.band * 0.55) * amp;
    }
  }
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
    this.talk = voices(sr / THIN, 5.5, 26, false);
    this.shout = voices(sr / THIN, 4.7, 22, true);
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
