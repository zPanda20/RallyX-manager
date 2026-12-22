/**
 * What the wheels run on. Each kind of ground is made of different stuff:
 *
 * - asphalt: a rough tread rumble, and a raspy skid when the tyres slide
 * - gravel:  pebbles crunching and rolling under the tyre
 * - sand:    a soft, smooth hiss
 * - dirt:    a deep, soft roll with dull thuds
 * - ice:     a thin, glassy scrape
 * - water:   a rushing splash
 * - wet:     spray hissing off the tyres, with no skid in it (damp is part this, part asphalt)
 * - mud:     a heavy, squelching roll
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
  private readonly iceHum: Svf;
  private readonly skid: Svf[];
  private readonly pebbles: Svf[];
  private tread = 0;
  private treadOff = 0;
  private treadEnv = 0;
  private readonly treadK: number;
  private slipAt = 0;
  private slipOff = 0;
  private slipEnv = 0;
  private readonly slipK: number;
  private crunchEnv = 0;
  private readonly crunchK: number;
  private thud = 0;
  private thudTo = 0;
  private thudPhase = 0;
  private readonly thudK: number;
  private readonly floor: Svf;
  private readonly bed: Svf;
  private readonly hiss: Svf;
  private readonly plough: Svf;
  private readonly rumble: Svf;
  private readonly soil: Svf;
  private readonly soil2: Svf;
  private readonly glass: Svf[];
  private readonly splash: Svf;
  private readonly slosh: Svf;
  private readonly spray: Svf;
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
    this.hum = at(900, 0.6);
    this.iceHum = at(420, 0.7);
    this.skid = [at(780, 2.2), at(1350, 2.6), at(2300, 2.4)];
    this.pebbles = [at(280, 0.9), at(620, 0.9), at(1150, 1)];
    this.floor = at(240, 4);
    this.bed = at(1700, 0.6);
    this.hiss = at(1900, 0.55);
    this.plough = at(210, 0.8);
    this.rumble = at(150, 0.8);
    this.soil = at(780, 0.6);
    this.soil2 = at(780, 0.6);
    this.glass = [at(3300, 11), at(5200, 13)];
    this.splash = at(1500, 0.5);
    this.slosh = at(500, 1.5);
    this.spray = at(1900, 0.6);
    this.steel = [at(870, 14), at(1740, 16), at(2930, 14), at(4350, 12)];
    this.rubber = at(95, 1.6);
    this.flapK = decay(0.03, sr);
    this.treadK = decay(0.0022, sr);
    this.slipK = decay(0.0009, sr);
    this.crunchK = decay(0.0045, sr);
    this.thudK = decay(0.05, sr);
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
    const asphalt = level[M.asphalt] + 0.8 * level[M.damp];
    const wet = level[M.wet] + 0.3 * level[M.damp];
    const mud = level[M.mud];
    const gravel = level[M.gravel];
    const sand = level[M.sand];
    const dirt = level[M.dirt];
    const ice = level[M.ice];
    const water = level[M.water];
    /** How hard the wheels work the loose stuff. */
    const work = fast * (0.55 + 0.45 * fast) + slip * 0.55 * Math.min(1, fast * 3);

    const crunchRate = ((50 + 190 * fast + 90 * slip) * Math.min(1, fast * 6)) / sr;
    const knockRate = ((2 + 7 * fast + 8 * slip) * Math.min(1, fast * 6)) / sr;
    /** Tread blocks and slips a second, as a share of a sample. */
    const treadInc = Math.min(260, this.speed * 7.5) / sr;
    const slipInc = ((330 + 120 * slip) * pitch) / sr;
    const clodRate = ((4 + 9 * fast + 7 * slip) * Math.min(1, fast * 6)) / sr;
    const screech = (level[M.asphalt] + 0.45 * level[M.damp]) * clamp((slip - 0.12) * 1.5, 0, 1) * clamp(fast * 3, 0, 1);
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
        // Tread blocks slapping the road, no two alike. Noise alone would sound like wind.
        this.tread += treadInc * (1 + 0.5 * this.treadOff);
        if (this.tread >= 1) {
          this.tread -= 1;
          this.treadOff = noise.next();
          this.treadEnv += 0.6 + 0.4 * noise.unit();
        }
        this.treadEnv *= this.treadK;
        this.hum.run(this.treadEnv * (0.5 + 0.7 * w));
        y += this.hum.low * asphalt * fast * 0.2;
        if (screech > 0.004) {
          // Rubber grabbing and letting go: an uneven rattle of little slips, not a note.
          this.slipAt += slipInc * (1 + 0.55 * this.slipOff);
          if (this.slipAt >= 1) {
            this.slipAt -= 1;
            this.slipOff = noise.next();
            this.slipEnv = 0.5 + 0.5 * noise.unit();
          }
          this.slipEnv *= this.slipK;
          const rub = this.slipEnv * (0.35 + 1.1 * w);
          let k = 0;
          for (const f of this.skid) {
            f.run(rub);
            k += f.band;
          }
          y += k * screech * (0.45 + 0.55 * this.grab) * 0.5;
        }
      }
      if (gravel > 0.004) {
        // Pebbles pressed together under the tyre: a dense crunch that comes in clumps, low and dry.
        if (noise.unit() < crunchRate) this.crunchEnv = Math.min(1.6, this.crunchEnv + 0.25 + 0.75 * noise.unit() ** 2);
        this.crunchEnv *= this.crunchK;
        const press = w * this.crunchEnv * (0.45 + 0.9 * this.bumpy);
        let g = 0;
        for (const f of this.pebbles) {
          f.run(press);
          g += f.band;
        }
        this.bed.run(g);
        this.rumble.run(w);
        // Now and then one flicks up against the floor: a dull knock.
        this.floor.run(noise.unit() < knockRate ? noise.range(4, 12) : 0);
        y += (this.bed.low * 1.1 + this.rumble.low * 0.9 + this.floor.band * 0.22) * gravel * (0.2 + 0.8 * work) * 0.7;
      }
      if (sand > 0.004) {
        this.hiss.run(w);
        this.plough.run(w);
        y += (this.hiss.band * (0.3 + 0.55 * this.swell) * 0.95 + this.plough.low * 0.7) * sand * work * 1.5;
      }
      if (dirt > 0.004) {
        // Soft earth: everything is dull and moves slowly. Fast flicker or treble turns it into static.
        if (noise.unit() < clodRate) this.thudTo = noise.range(0.4, 1);
        this.thudTo *= this.thudK;
        this.thud += (this.thudTo - this.thud) * 0.012;
        this.rumble.run(w);
        this.soil.run(w);
        this.soil2.run(this.soil.low);
        this.thudPhase += (58 + 55 * this.thud) / sr;
        if (this.thudPhase >= 1) this.thudPhase -= 1;
        y += (this.rumble.low * 0.9 + this.soil2.low * (1.0 + 0.8 * this.swell) + Math.sin(6.2831853 * this.thudPhase) * this.thud * 0.24) * dirt * work * 1.25;
      }
      if (ice > 0.004) {
        const bite = w * (0.2 + 1.6 * this.grab * this.grab);
        this.glass[0].run(bite);
        this.glass[1].run(bite);
        this.iceHum.run(w);
        y += ((this.glass[0].band + this.glass[1].band * 0.8) * (0.5 + 1.4 * slip) + this.iceHum.low * 0.22) * ice * fast * 0.9;
      }
      if (water > 0.004) {
        this.splash.run(w * (0.5 + 0.9 * this.bumpy));
        if ((i & 31) === 0) this.slosh.set(260 + 900 * this.grab, 2.2);
        this.slosh.run(w);
        y += (this.splash.band * 0.8 + this.splash.high * 0.28 + this.slosh.band * 0.8) * water * Math.min(1, fast * 2) * 0.9;
      }
      if (wet > 0.004) {
        // Smooth like the sand, but brighter and with water rushing in it. It swells when the car slides.
        this.spray.run(w);
        if ((i & 31) === 0) this.slosh.set(420 + 500 * this.grab, 1.4);
        this.slosh.run(w);
        y += (this.spray.band * (0.55 + 0.35 * this.swell) + this.slosh.band * 0.35) * wet * (fast * (0.4 + 0.6 * fast) + slip * 0.35 * Math.min(1, fast * 3)) * 0.85;
      }
      if (mud > 0.004) {
        this.rumble.run(w);
        this.soil.run(w);
        this.soil2.run(this.soil.low);
        // The squelch: a wet, low gargle that opens and closes.
        if ((i & 31) === 0) this.slosh.set(230 + 620 * this.grab * this.grab, 2);
        this.slosh.run(w);
        y += (this.rumble.low * 0.8 + this.soil2.low * 0.8 + this.slosh.band * (0.35 + 0.9 * this.bumpy)) * mud * work * 1.6;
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
