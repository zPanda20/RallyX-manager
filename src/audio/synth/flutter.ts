/**
 * The turbo on a lift: the throttle shuts, the air has nowhere to go and barks
 * back through the compressor. Pew pew pew.
 *
 * The sound of one bark follows measurements of a recording Luke picked: most
 * of it sits low (230 to 900 Hz) with only a little air above, it starts at
 * once and is gone in about 40 ms, and a weaker one follows on its heels.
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
  /** Seconds until the last bark has rung out. */
  private tail = 0;

  constructor(
    private readonly sr: number,
    private readonly noise: Noise,
  ) {
    this.rings = RINGS.map(([f]) => new Svf(sr, f, 4));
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
    this.tail = 0.25;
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
    return this.soft * LOUD;
  }
}
