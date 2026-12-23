/**
 * The turbo on a lift: the throttle shuts, the air has nowhere to go and barks
 * back through the compressor. Pew pew pew.
 *
 * The sound of one bark follows measurements of a recording Luke picked: most
 * of it sits low (230 to 900 Hz) with only a little air above, it starts at
 * once and is gone in about 40 ms, and a weaker one follows on its heels.
 *
 * Over each bark goes the push of air tuner cars are known for: stoow, stoow,
 * stoow. It is made like the word: a short hiss, then air through a mouth that
 * rounds and closes. Always noise and never a tone, or it turns into a laser.
 */
import { decay, type Noise, Svf } from './dsp';

/** Where a bark rings (Hz), and how strongly. */
const RINGS: [freq: number, amp: number][] = [
  [234, 1.15],
  [385, 0.55],
  [544, 0.6],
  [667, 0.45],
  [873, 0.42],
  [1201, 0.17],
  [3450, 0.12],
];
/** Level next to the engine. */
const LOUD = 2.5;
/** How much air is let through above the rings: less is duller. */
const AIR = 0.23;
/** The push of air over each bark. */
export interface TurboSound {
  /** The "oow": the main level. */
  air: number;
  /** The "st" at the front. */
  hiss: number;
  /** A last long breath once the flutter is over. */
  breath: number;
}
/** What each turbo sounds like on a lift, by engine name (ENGINES in engineVoice.ts). Luke liked all four. */
export const TURBOS: Record<string, TurboSound> = {
  // The big, full stoow.
  'straight-five': { air: 1.6, hiss: 0.8, breath: 0 },
  // A lighter one over the burble.
  'flat-four': { air: 0.8, hiss: 0.45, breath: 0 },
  // The biggest turbo: the big stoow, then one last long breath.
  'big-turbo-four': { air: 1.6, hiss: 0.8, breath: 2.6 },
  // A small, dry turbo: only the barks.
  'raspy-four': { air: 0, hiss: 0, breath: 0 },
  // The light stoow, then the long breath: a mix of the others.
  'bang-bang-four': { air: 0.8, hiss: 0.45, breath: 2.6 },
  // Quick and dry under the crackle.
  'crackle-four': { air: 0.5, hiss: 0.6, breath: 0 },
  // A quick, throaty one.
  'thrum-three': { air: 1, hiss: 0.35, breath: 0.6 },
  // The longest whoosh of all.
  'lazy-four': { air: 1.9, hiss: 0.5, breath: 3.4 },
  // Two small ones together: quick, bright, then a breath.
  'twin-turbo-six': { air: 1.3, hiss: 0.9, breath: 1.6 },
  // Two of them, one answering the other: a full one in front, a duller one behind.
  'twin-fours': { air: 1.1, hiss: 0.6, breath: 0 },
  'twin-fours-back': { air: 0.9, hiss: 0.2, breath: 1.2 },
  // Hardly a breath: the bangs do the talking.
  'anti-lag-four': { air: 0.35, hiss: 0.5, breath: 0 },
  // A dull, heavy push with a short breath.
  'gritty-four': { air: 1.2, hiss: 0.25, breath: 1.2 },
};
/** Seconds the "oow" takes to round off. */
const ROUND = 0.032;
/** Seconds the last breath takes to die. */
const BREATH = 0.13;
/** Barks a second. */
const RATE = 9;
/** The second hit of each bark: how much later (s) and how strong. */
const ECHO_AFTER = 0.026;
const ECHO = 0.62;
/** Seconds before the next flutter: a driver feathering the throttle in a slide would never stop. */
const REST = 2;

export class Flutter {
  private readonly rings: Svf[];
  private readonly body: number;
  private readonly click: number;
  private left = 0;
  /** Seconds since this bark began. */
  private at = 0;
  private echoed = false;
  private size = 0;
  private pitch = 1;
  private carPitch = 1;
  private rest = 0;
  private push = 0;
  private open = 0;
  private snap = 0;
  private soft = 0;
  private gust = 0;
  private sigh = 0;
  private mouthAt = 0;
  private readonly throat: Svf;
  private readonly lips: Svf;
  private readonly teeth: Svf;
  private readonly sighK: number;
  /** Seconds until the last bark has rung out. */
  private tail = 0;

  constructor(
    private readonly sr: number,
    private readonly noise: Noise,
    private readonly sound: TurboSound = TURBOS['straight-five'],
  ) {
    this.rings = RINGS.map(([f]) => new Svf(sr, f, 4));
    this.throat = new Svf(sr, 420, 2);
    this.lips = new Svf(sr, 1700, 2.6);
    this.teeth = new Svf(sr, 5200, 0.9);
    this.sighK = decay(BREATH, sr);
    this.body = decay(0.027, sr);
    this.click = decay(0.0016, sr);
  }

  get playing(): boolean {
    return this.tail > 0;
  }

  /** Once per block. `pitch` is the car's own: coming or going, or in slow motion. */
  tick(dt: number, pitch: number) {
    this.rest -= dt;
    this.carPitch = pitch;
  }

  /** The driver lifted with the turbo at `spool` (0..1). */
  lift(spool: number) {
    if (this.left > 0 || this.rest > 0) return;
    this.left = 4 + Math.round(2 * this.noise.unit());
    this.rest = REST;
    this.size = 0.55 + 0.45 * spool;
    this.pitch = this.noise.range(0.96, 1.08);
    this.bark(1);
    this.at = 0;
    this.echoed = false;
  }

  private bark(strength: number) {
    const s = strength * this.size * this.noise.range(0.85, 1.1);
    this.push += s;
    this.snap += s;
    this.tail = this.sound.breath > 0 ? 0.8 : 0.25;
    // Each is a shade lower than the one before.
    this.rings.forEach((r, i) => r.set(RINGS[i][0] * this.pitch * this.carPitch, 4));
  }

  /** One sample. `w` is white noise. */
  next(w: number): number {
    const dt = 1 / this.sr;
    this.tail -= dt;
    if (this.left > 0) {
      this.at += dt;
      if (!this.echoed && this.at >= ECHO_AFTER) {
        this.echoed = true;
        this.bark(ECHO);
      }
      if (this.at >= 1 / RATE) {
        this.at -= 1 / RATE;
        this.echoed = false;
        this.size *= 0.88;
        this.pitch *= 0.97;
        if (--this.left > 0) this.bark(1);
        else this.sigh = this.size * this.sound.breath;
      }
    }
    this.push *= this.body;
    this.snap *= this.click;
    this.open += (this.push - this.open) * 0.02;
    const x = w * this.open * 1.5 + this.snap * (0.6 + 0.4 * w);
    let y = 0;
    for (let i = 0; i < this.rings.length; i++) {
      this.rings[i].run(x);
      y += this.rings[i].band * RINGS[i][1];
    }
    this.soft += (y - this.soft) * AIR;
    return this.soft * LOUD + this.stoow(w);
  }

  /** The push of air: "st", then "oow". */
  private stoow(w: number): number {
    const t = this.at;
    const pitch = this.pitch * this.carPitch;
    if (++this.mouthAt >= 16) {
      this.mouthAt = 0;
      // The mouth rounds: both rings of the vowel slide down, the upper one most.
      const round = this.left > 0 ? Math.exp(-t / ROUND) : 0;
      this.throat.set((330 + 190 * round) * pitch, 2);
      this.lips.set((this.left > 0 ? 720 + 1250 * round : 2100) * pitch, this.left > 0 ? 2.6 : 0.8);
    }
    // Swells in, holds, and closes just before the next one.
    const u = t * RATE;
    const to = this.left > 0 ? Math.min(1, t / 0.012) * Math.max(0, 1 - u * u) ** 1.2 * this.size : 0;
    this.gust += (to - this.gust) * 0.004;
    this.sigh *= this.sighK;
    const st = this.left > 0 ? Math.exp(-t / 0.011) * this.size : 0;
    this.throat.run(w * this.gust);
    this.lips.run(w * (this.gust + this.sigh * 0.5));
    this.teeth.run(w * (st + this.sigh * 0.35));
    return (this.throat.band * 1.5 + this.lips.band * 2.1) * this.sound.air + this.teeth.band * this.sound.hiss;
  }
}
