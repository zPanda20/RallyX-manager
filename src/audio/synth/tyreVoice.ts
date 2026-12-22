/**
 * What the wheels run on. Each kind of ground is made of different stuff:
 *
 * - asphalt: a low hum, and a squeal when the tyres slide
 * - gravel:  hundreds of separate stones, some of them hitting the floor of the car
 * - sand:    a soft, smooth hiss with no stones in it
 * - dirt:    a low rumble with clods thumping about
 * - ice:     a thin, glassy scrape
 * - water:   a rushing splash
 *
 * Scraping a wall and running on a flat tyre are here too.
 */
import { clamp, decay, Noise, soft, Svf } from './dsp';
import { MATERIALS, type Material } from './protocol';

export interface TyreTarget {
  /** Index into MATERIALS, or -1 in the air. */
  material: number;
  speed: number;
  slip: number;
  scrape: number;
  puncture: number;
}

const M = Object.fromEntries(MATERIALS.map((m, i) => [m, i])) as Record<Material, number>;

export class TyreVoice {
  private readonly noise: Noise;
  private readonly level = new Float32Array(MATERIALS.length);
  private slip = 0;
  private scrape = 0;
  private speed = 0;

  private readonly hum: Svf;
  private readonly squealF: Svf;
  private squeal = 0;
  private squealWander = 0;
  private readonly stones: Svf[];
  private readonly floor: Svf;
  private readonly bed: Svf;
  private readonly hiss: Svf;
  private readonly plough: Svf;
  private readonly rumble: Svf;
  private readonly clod: Svf;
  private readonly soil: Svf;
  private readonly glass: Svf[];
  private readonly splash: Svf;
  private readonly slosh: Svf;
  private readonly steel: Svf[];
  private readonly rubber: Svf;

  /** Slow random movement, so nothing drones: three speeds of it. */
  private bumpy = 0;
  private swell = 0;
  private grab = 0;
  private bumpyTo = 0;
  private swellTo = 0;
  private grabTo = 0;
  private flap = 0;
  private flapEnv = 0;
  private readonly flapK: number;

  constructor(
    private readonly sr: number,
    seed: number,
  ) {
    this.noise = new Noise(seed * 104729 + 7);
    const at = (f: number, q: number) => new Svf(sr, f * (1 + 0.06 * this.noise.next()), q);
    this.hum = at(420, 0.7);
    this.squealF = at(1500, 1.2);
    this.stones = [at(1700, 5), at(2900, 6), at(4500, 7), at(7000, 6)];
    this.floor = at(620, 9);
    this.bed = at(1300, 0.6);
    this.hiss = at(1900, 0.55);
    this.plough = at(210, 0.8);
    this.rumble = at(150, 0.8);
    this.clod = at(125, 2.2);
    this.soil = at(520, 0.7);
    this.glass = [at(3300, 11), at(5200, 13)];
    this.splash = at(1500, 0.5);
    this.slosh = at(500, 1.5);
    this.steel = [at(870, 14), at(1740, 16), at(2930, 14), at(4350, 12)];
    this.rubber = at(95, 1.6);
    this.flapK = decay(0.03, sr);
  }

  render(out: Float32Array, n: number, to: TyreTarget, pitch: number) {
    const { sr, noise, level } = this;
    const dt = n / sr;
    const ease = 1 - Math.exp(-dt / 0.05);
    let any = 0;
    for (let m = 0; m < level.length; m++) {
      level[m] += ((m === to.material ? 1 : 0) - level[m]) * ease;
      any = Math.max(any, level[m]);
    }
    this.slip += (to.slip - this.slip) * ease;
    this.speed += (to.speed - this.speed) * ease;
    this.scrape += (to.scrape - this.scrape) * (1 - Math.exp(-dt / 0.03));
    const fast = clamp(this.speed / 36, 0, 1.2);
    if ((any < 0.01 || fast < 0.02) && this.scrape < 0.01) return;

    const { slip } = this;
    const asphalt = level[M.asphalt];
    const gravel = level[M.gravel];
    const sand = level[M.sand];
    const dirt = level[M.dirt];
    const ice = level[M.ice];
    const water = level[M.water];
    /** How hard the wheels work the loose stuff. */
    const work = fast * (0.55 + 0.45 * fast) + slip * 0.55 * Math.min(1, fast * 3);

    const stoneRate = ((60 + 620 * fast + 700 * slip) * Math.min(1, fast * 6)) / sr;
    const clodRate = ((6 + 34 * fast + 26 * slip) * Math.min(1, fast * 6)) / sr;
    const screech = asphalt * clamp((slip - 0.12) * 1.5, 0, 1) * clamp(fast * 3, 0, 1);
    const flat = to.puncture > 0.5 && this.speed > 1;
    const flapInc = this.speed / (2 * Math.PI * 0.33) / sr;

    for (let i = 0; i < n; i++) {
      const w = noise.next();
      // New random targets now and then, eased towards: about 40, 5 and 60 times a second.
      const r = noise.unit() * sr;
      if (r < 40) this.bumpyTo = noise.unit();
      else if (r < 45) this.swellTo = noise.unit();
      else if (r < 105) this.grabTo = noise.unit();
      this.bumpy += (this.bumpyTo - this.bumpy) * 0.004;
      this.swell += (this.swellTo - this.swell) * 0.0003;
      this.grab += (this.grabTo - this.grab) * 0.01;
      let y = 0;

      if (asphalt > 0.004) {
        this.hum.run(w);
        y += this.hum.low * asphalt * fast * fast * 0.5;
        if (screech > 0.004) {
          this.squealWander += (this.grab - 0.5 - this.squealWander) * 0.002;
          const f = (690 + 130 * slip + 210 * this.squealWander) * pitch;
          this.squeal += f / sr;
          if (this.squeal >= 1) this.squeal -= 1;
          const tone = soft(3.4 * Math.sin(6.2831853 * this.squeal + 0.35 * w)) + 0.4 * Math.sin(6.2831853 * 2 * this.squeal);
          this.squealF.run(tone * (0.65 + 0.5 * this.grab) + w * 0.6);
          y += (this.squealF.band * 0.6 + this.squealF.low * 0.15) * screech * 0.3;
        }
      }
      if (gravel > 0.004) {
        // Every stone is one tap on one of a few ringing filters. Few are big, most are small.
        const u = noise.unit();
        let pick = -1;
        let tap = 0;
        if (u < stoneRate) {
          const v = noise.unit();
          tap = (0.12 + v * v * v * 1.5) * (w > 0 ? 1 : -1);
          pick = Math.floor(noise.unit() * 4.35);
        }
        let g = 0;
        for (let k = 0; k < 4; k++) {
          this.stones[k].run(k === pick ? tap * 14 : 0);
          g += this.stones[k].band;
        }
        this.floor.run(pick === 4 ? tap * 34 : 0);
        this.bed.run(w * (0.55 + 0.9 * this.bumpy));
        y += (g * 0.85 + this.floor.band * 0.9 + this.bed.band * 0.3 * work) * gravel * (0.45 + 0.75 * work);
      }
      if (sand > 0.004) {
        this.hiss.run(w);
        this.plough.run(w);
        y += (this.hiss.band * (0.3 + 0.55 * this.swell) * 0.95 + this.plough.low * 0.7) * sand * work * 1.5;
      }
      if (dirt > 0.004) {
        const hit = noise.unit() < clodRate ? noise.range(0.3, 1) * (w > 0 ? 1 : -1) : 0;
        this.rumble.run(w * (0.25 + 1.5 * this.bumpy));
        this.clod.run(hit * 60);
        this.soil.run(w * (0.4 + 0.8 * this.bumpy) + hit * 5);
        y += (this.rumble.low * 1.9 + this.clod.band * 0.75 + this.soil.band * 0.34) * dirt * work * 1.8;
      }
      if (ice > 0.004) {
        const bite = w * (0.2 + 1.6 * this.grab * this.grab);
        this.glass[0].run(bite);
        this.glass[1].run(bite);
        this.hum.run(w);
        y += ((this.glass[0].band + this.glass[1].band * 0.8) * (0.5 + 1.4 * slip) + this.hum.low * 0.22) * ice * fast * 0.9;
      }
      if (water > 0.004) {
        this.splash.run(w * (0.5 + 0.9 * this.bumpy));
        if ((i & 31) === 0) this.slosh.set(260 + 900 * this.grab, 2.2);
        this.slosh.run(w);
        y += (this.splash.band * 0.8 + this.splash.high * 0.28 + this.slosh.band * 0.8) * water * Math.min(1, fast * 2) * 0.9;
      }
      if (this.scrape > 0.004) {
        const grind = w * (0.3 + 1.5 * this.grab);
        let g = 0;
        for (const f of this.steel) {
          f.run(grind);
          g += f.band;
        }
        this.bed.run(grind);
        y += (g * 1.1 + this.bed.band * 0.4) * this.scrape * (0.35 + 0.65 * Math.min(1, fast * 2));
      }
      if (flat) {
        this.flap += flapInc;
        if (this.flap >= 1) {
          this.flap -= 1;
          this.flapEnv = 1;
        }
        this.flapEnv *= this.flapK;
        this.rubber.run((this.flapEnv * 2 + w * 1.4) * this.flapEnv);
        y += soft(this.rubber.low * 1.6 + this.flapEnv * w * 0.16) * 0.6 * Math.min(1, fast * 4);
      }
      out[i] += y;
    }
  }
}
