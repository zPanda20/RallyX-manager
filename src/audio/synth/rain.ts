/** Falling rain, all around the camera: a soft wash with drops landing in it. */
import { decay, Noise, Svf } from './dsp';

/** Drops you can pick out, per second and ear. */
const DROPS = 70;

class Ear {
  private readonly noise: Noise;
  private readonly wash: Svf;
  private readonly ground: Svf;
  private readonly drop: Svf;
  private readonly air: Svf;
  private gust = 0.5;
  private gustTo = 0.5;
  private env = 0;

  constructor(
    private readonly sr: number,
    seed: number,
  ) {
    this.noise = new Noise(seed);
    this.wash = new Svf(sr, 1700, 0.5);
    this.ground = new Svf(sr, 700, 0.6);
    this.air = new Svf(sr, 4200, 0.7);
    this.drop = new Svf(sr, 2000, 2.5);
  }

  render(out: Float32Array, n: number, from: number, to: number, pace: number) {
    const { noise, sr } = this;
    const k = decay(0.0035 / pace, sr);
    // Slow motion: fewer, deeper drops.
    const tone = Math.sqrt(pace);
    this.wash.set(1700 * tone, 0.5);
    this.air.set(4200 * tone, 0.7);
    for (let i = 0; i < n; i++) {
      const w = noise.next();
      const r = noise.unit() * sr;
      if (r < 0.7) this.gustTo = noise.unit();
      this.gust += (this.gustTo - this.gust) * 0.00004;
      if (r > sr - DROPS * pace) {
        this.env = 0.3 + 0.7 * noise.unit() ** 3;
        this.drop.set(noise.range(900, 3200) * tone, 2.5);
      }
      this.env *= k;
      this.wash.run(w);
      this.ground.run(w);
      this.drop.run(w * this.env);
      // Take the edge off: bright noise is static, not rain.
      this.air.run(this.wash.band);
      out[i] += (this.air.low * 0.85 + this.ground.low * 0.4 + this.drop.band * 0.75) * (0.75 + 0.5 * this.gust) * (from + ((to - from) * i) / n);
    }
  }
}

export class Rain {
  private readonly left: Ear;
  private readonly right: Ear;
  private level = 0;
  private pace = 1;

  constructor(private readonly sr: number) {
    this.left = new Ear(sr, 71);
    this.right = new Ear(sr, 172);
  }

  render(left: Float32Array, right: Float32Array, n: number, amount: number, pace: number) {
    const ease = 1 - Math.exp(-n / this.sr / 0.15);
    const from = this.level;
    this.level += (amount - this.level) * ease;
    this.pace += (pace - this.pace) * ease;
    if (this.level < 0.0003 && from < 0.0003) return;
    this.left.render(left, n, from, this.level, this.pace);
    this.right.render(right, n, from, this.level, this.pace);
  }
}
