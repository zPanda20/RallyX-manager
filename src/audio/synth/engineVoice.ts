/**
 * One rally engine, built the way the real sound is: every cylinder that fires
 * sends a pulse down an exhaust that rings at its own pitches. On top come the
 * turbo's whistle and its pews when the driver lifts, a little gear whine, and the bangs of the
 * anti-lag and the rev limiter.
 */
import { clamp, decay, Noise, soft, Svf } from './dsp';

interface EngineKind {
  name: string;
  /** When each cylinder fires, as a share of the two turns a cycle takes. */
  fires: number[];
  /** How strong each cylinder's pulse is at the tailpipe. */
  amps: number[];
  /** Ringing time of the long pipe and of the manifold (ms). */
  pipe: number;
  manifold: number;
  /** Where the body of the sound and its rasp sit (Hz). */
  body: number;
  rasp: number;
  /** How loud its supercharger whines, for an engine that has one. */
  charger?: number;
  /** How much turbo there is, 0..1: whistle, and the air on every lift. 1 if left out. */
  turbo?: number;
  /** How much longer than normal its turbo takes to wake up. */
  lag?: number;
  /** Revs against the other engines. */
  revs?: number;
  /** How loud the air going in is. */
  intake?: number;
  /** How many Hz more of the top end comes through. */
  bright?: number;
  /** Chance of a pop from each cylinder off the throttle. */
  pops?: number;
}

/** One character for each make of car. */
export const ENGINES: EngineKind[] = [
  // Straight five: the old Group B warble. Uneven cylinders put a growl under the note.
  { name: 'straight-five', fires: [0, 0.2, 0.4, 0.6, 0.8], amps: [1.1, 0.62, 1, 0.7, 0.9], pipe: 7.6, manifold: 2.1, body: 420, rasp: 1150 },
  // Flat four with uneven pipes: an off-beat burble.
  { name: 'flat-four', fires: [0, 0.275, 0.5, 0.775], amps: [1.15, 0.55, 1.05, 0.62], pipe: 8.6, manifold: 2.4, body: 350, rasp: 980 },
  // A supercharged straight four, no turbo: even and hard, with a whine that rises with the revs.
  { name: 'supercharged-four', fires: [0, 0.25, 0.5, 0.75], amps: [1.1, 0.82, 1, 0.76], pipe: 7, manifold: 1.9, body: 455, rasp: 1220, charger: 0.26, turbo: 0 },
  // A big turbo on a straight four: deep and lazy, then it all arrives at once.
  { name: 'big-turbo-four', fires: [0, 0.25, 0.5, 0.75], amps: [1.3, 0.55, 1.1, 0.6], pipe: 9.3, manifold: 2.6, body: 330, rasp: 900, lag: 2.2 },
  // A straight four with no turbo that revs far higher than the rest, with its open throttles roaring.
  { name: 'high-rev-four', fires: [0, 0.25, 0.5, 0.75], amps: [1.05, 0.9, 1, 0.86], pipe: 5.9, manifold: 1.7, body: 540, rasp: 1450, turbo: 0, revs: 1.3, intake: 2.2, bright: 700 },
  // A small turbo four: raspy, eager, and it pops on every lift.
  { name: 'raspy-four', fires: [0, 0.25, 0.5, 0.75], amps: [1.15, 0.6, 0.95, 0.72], pipe: 6.5, manifold: 1.9, body: 490, rasp: 1380, revs: 1.08, bright: 250, pops: 0.24 },
];

/** The place of an engine in ENGINES. */
export function engineIndex(name: string): number {
  const i = ENGINES.findIndex((e) => e.name === name);
  if (i < 0) throw new Error(`no engine called ${name}`);
  return i;
}

/** Values the voice glides towards. */
export interface EngineTarget {
  rpm: number;
  load: number;
  ignition: number;
  limiter: number;
  misfire: number;
  speed: number;
  behind: number;
}

export class EngineVoice {
  private readonly noise: Noise;
  private readonly kind: EngineKind;
  private readonly pipe: Float32Array;
  private readonly mask: number;
  private at = 0;
  private readonly pipeLen: number;
  private readonly manifoldLen: number;
  private pipeLow = 0;
  private manifoldLow = 0;

  private phase = 0;
  private next = 0;
  /** The pulse now in the pipe: slow minus fast decay, and the bang of unburnt fuel. */
  private slow = 0;
  private fast = 0;
  private bang = 0;
  private crack = 0;
  private readonly slowK: number;
  private readonly fastK: number;
  private readonly bangK: number;
  private readonly crackK: number;

  private rpm = 1500;
  private load = 0;
  private spool = 0;
  /** The pews after a lift: how many are left, where in this one we are (0..1), and how big and high it is. */
  private pews = 0;
  private pewAt = 0;
  private pewSize = 0;
  private pewTop = 0;
  private pewRest = 0;
  private pewRough = 0.5;
  private subPhase = 0;
  private smooth = 0;
  private whistle = 0;
  private gearPhase = 0;
  private shaftPhase = 0;
  private chargerPhase = 0;
  private limitPhase = 0;
  /** Seconds left of the ignition cut of an upshift. */
  private cut = 0;
  private bangNext = false;
  private dc = 0;

  private readonly bodyF: Svf;
  private readonly raspF: Svf;
  private readonly intakeF: Svf;
  private readonly pewF: Svf;
  private readonly pewLowF: Svf;
  private readonly chestF: Svf;
  private readonly toneF: Svf;

  /** @param tune small pitch difference between cars, around 1 */
  constructor(
    private readonly sr: number,
    kind: number,
    seed: number,
    private readonly tune: number,
  ) {
    this.noise = new Noise(seed * 7919 + 13);
    this.kind = ENGINES[kind % ENGINES.length];
    this.pipe = new Float32Array(1024);
    this.mask = 1023;
    this.pipeLen = Math.min(1000, Math.round((this.kind.pipe / tune / 1000) * sr));
    this.manifoldLen = Math.round((this.kind.manifold / tune / 1000) * sr);
    this.slowK = decay(0.0024, sr);
    this.fastK = decay(0.0004, sr);
    this.bangK = decay(0.011, sr);
    this.crackK = decay(0.0022, sr);
    this.bodyF = new Svf(sr, this.kind.body * tune, 0.9);
    this.raspF = new Svf(sr, this.kind.rasp * tune, 1.3);
    this.intakeF = new Svf(sr, 900, 1.1);
    this.pewF = new Svf(sr, 1800, 1.5);
    this.pewLowF = new Svf(sr, 760, 1.2);
    this.chestF = new Svf(sr, 165, 0.8);
    this.toneF = new Svf(sr, 2600, 0.6);
    this.phase = this.noise.unit();
    this.next = this.kind.fires.findIndex((f) => f > this.phase);
    if (this.next < 0) this.next = 0;
  }

  /** Up or down a gear: the ignition cuts for a moment, then the fuel left in the pipe goes off. */
  shift(up: boolean) {
    if (up) this.cut = 0.055;
    else this.bangNext = this.noise.unit() < 0.5;
  }

  /** Add `n` samples into `out`. */
  render(out: Float32Array, n: number, to: EngineTarget, pitch: number) {
    const { sr, noise, kind, pipe, mask } = this;
    const dt = n / sr;
    // Revs and throttle glide, so 60 updates a second don't step.
    const rpm0 = this.rpm;
    this.rpm += (to.rpm - this.rpm) * (1 - Math.exp(-dt / 0.022));
    const load0 = this.load;
    this.load += (to.load - this.load) * (1 - Math.exp(-dt / 0.03));
    // Lifting off with the turbo spinning: the air has nowhere to go and barks back through it. Pew pew pew.
    // Not again straight away: a driver feathering the throttle in a slide would never stop.
    this.pewRest -= dt;
    if (to.load < 0.25 && this.load > 0.25 && this.spool * (this.kind.turbo ?? 1) > 0.5 && this.pews === 0 && this.pewRest <= 0) {
      this.pews = 4 + Math.round(2 * noise.unit());
      this.pewRest = 2;
      this.pewAt = 0;
      this.pewSize = 0.55 + 0.45 * this.spool;
      this.pewTop = noise.range(1750, 2150);
    }
    this.spool += (clamp((this.rpm - 2600) / 3800, 0, 1) * (0.25 + 0.75 * to.load) * to.ignition - this.spool) * (1 - Math.exp(-dt / (to.load > 0.5 ? 0.28 * (this.kind.lag ?? 1) : 0.5)));

    const running = to.ignition > 0.5;
    const off = this.load < 0.2 && this.rpm > 3800;
    const pops = kind.pops ?? 0.1;
    const drive = 1.3 + 2.4 * this.load;
    const level = 0.42 + 0.58 * this.load;
    const rear = 0.5 + 0.5 * to.behind;
    const raspMix = (0.25 + 0.6 * this.load) * (0.7 + 0.6 * rear);
    const cycle = (kind.revs ?? 1) / (120 * sr);
    const whistleInc = ((3100 + 5600 * this.spool) * pitch * 2 * Math.PI) / sr;
    const whistleAmp = 0.009 * (kind.turbo ?? 1) * this.spool * this.spool * (0.45 + 0.55 * this.load) * (1.3 - 0.6 * rear);
    const gearInc = ((to.speed / (2 * Math.PI * 0.33)) * 41 * pitch * 2 * Math.PI) / sr;
    const shaftInc = ((this.rpm / 60) * 19 * pitch * 2 * Math.PI) / sr;
    const gearAmp = 0.005 * clamp(to.speed / 25, 0, 1) * (0.35 + 0.65 * this.load);
    // Off the engine's own notes, or it would hide behind them.
    const chargerInc = ((this.rpm / 60) * 11.3 * pitch * 2 * Math.PI) / sr;
    const chargerAmp = (kind.charger ?? 0) * to.ignition * clamp(this.rpm / 3500, 0, 1) * (0.12 + 0.88 * this.load) * (1.25 - 0.5 * rear);
    this.intakeF.set(280 + this.rpm * 0.05, 1.1);
    // Opening the throttle opens the sound; it never gets shrill.
    this.toneF.set(1700 + (kind.bright ?? 0) + 1500 * this.load, 0.6);

    for (let i = 0; i < n; i++) {
      const u = i / n;
      const load = load0 + (this.load - load0) * u;
      const step = (rpm0 + (this.rpm - rpm0) * u) * cycle * pitch * this.tune;
      this.phase += step;
      if (this.cut > 0) this.cut -= 1 / sr;
      this.limitPhase += 15 / sr;
      if (this.limitPhase >= 1) this.limitPhase -= 1;

      // Has the next cylinder fired?
      const due = kind.fires[this.next];
      const wrapped = this.phase >= 1;
      if (wrapped || (this.next !== 0 && this.phase >= due)) {
        const cyl = this.next;
        // It fired a little before this sample: that keeps the top of the note clean.
        const late = clamp((wrapped && cyl === 0 ? this.phase - 1 : this.phase - due) / step, 0, 1);
        if (wrapped && cyl === 0) this.phase -= 1;
        this.next = (cyl + 1) % kind.fires.length;
        if (running) {
          const cutOut = this.cut > 0 || (to.limiter > 0.5 && this.limitPhase > 0.45);
          const miss = to.misfire > 0 && noise.unit() < to.misfire * 0.4;
          if (cutOut || miss) {
            // Unburnt fuel goes down the pipe...
            this.bangNext ||= noise.unit() < 0.6;
          } else {
            let a = kind.amps[cyl] * (0.42 + 0.58 * load) * (1 + 0.07 * noise.next());
            if (off && noise.unit() < pops) this.bangNext = true;
            if (this.bangNext) {
              // ...and goes off with a bang.
              this.bangNext = false;
              const force = 0.35 + 0.65 * noise.unit() ** 1.5;
              this.bang += force;
              this.crack += force;
              a *= 1.5;
            }
            this.slow += a * (1 - late * (1 - this.slowK));
            this.fast += a * (1 - late * (1 - this.fastK));
          }
        }
      }

      const w = noise.next();
      this.slow *= this.slowK;
      this.fast *= this.fastK;
      this.bang *= this.bangK;
      this.crack *= this.crackK;
      const pulse = this.slow - this.fast;
      const x = pulse * (1 + 0.2 * w * (0.4 + load)) + this.bang * w * 1.5 + this.bang * 0.5;

      // The exhaust: a long pipe closed at the engine, and the manifold's short ring.
      const back = pipe[(this.at - this.pipeLen) & mask];
      const near = pipe[(this.at - this.manifoldLen) & mask];
      this.pipeLow += (back - this.pipeLow) * 0.24;
      this.manifoldLow += (near - this.manifoldLow) * 0.3;
      const p = x - 0.55 * this.pipeLow + 0.2 * this.manifoldLow;
      pipe[this.at & mask] = p;
      this.at = (this.at + 1) & mask;
      this.dc += (p - this.dc) * 0.006;
      const s = p - this.dc;

      this.bodyF.run(s);
      this.raspF.run(s);
      this.chestF.run(s);
      // Weight under the note: half the firing rate, and the chest of the exhaust.
      this.subPhase += step * kind.fires.length * 0.5;
      if (this.subPhase >= 1) this.subPhase -= 1;
      const sub = Math.sin(6.2831853 * this.subPhase) * this.smooth;
      this.smooth += ((running ? 0.09 + 0.1 * load : 0) - this.smooth) * 0.0008;
      const thick = s * 0.3 + this.chestF.low * 0.45 + this.bodyF.band * 1.25 + this.raspF.band * raspMix * 1.5 + sub;
      this.toneF.run(soft(thick * drive) * level + soft(this.crack * w * 2.4) * 0.5);
      let y = this.toneF.low;

      // Air going in, the turbo and the gears.
      this.intakeF.run(w * this.slow);
      y += this.intakeF.band * 0.3 * (kind.intake ?? 1) * load * (1.2 - 0.6 * rear);
      this.whistle += whistleInc;
      if (this.whistle > 6.2831853) this.whistle -= 6.2831853;
      y += Math.sin(this.whistle) * whistleAmp * (1 + 0.5 * w);
      if (gearAmp > 0.001) {
        this.gearPhase += gearInc;
        if (this.gearPhase > 6.2831853) this.gearPhase -= 6.2831853;
        this.shaftPhase += shaftInc;
        if (this.shaftPhase > 6.2831853) this.shaftPhase -= 6.2831853;
        y += (Math.sin(this.gearPhase) + 0.6 * Math.sin(this.shaftPhase) + 0.35 * Math.sin(2 * this.gearPhase)) * gearAmp;
      }
      if (chargerAmp > 0.0005) {
        this.chargerPhase += chargerInc;
        if (this.chargerPhase > 6.2831853) this.chargerPhase -= 6.2831853;
        // A little noise in it: lobes chopping air, not a flute.
        y += (Math.sin(this.chargerPhase) + 0.45 * Math.sin(2 * this.chargerPhase) + 0.18 * Math.sin(3 * this.chargerPhase)) * chargerAmp * (0.8 + 0.5 * w);
      }
      if (this.pews > 0) {
        // One pew: air chuffing back through the compressor wheel. All breath and no
        // note, and it only sags a little in pitch: a clean slide sounds like a laser.
        const u = this.pewAt;
        if ((i & 15) === 0) {
          const sag = this.pewTop * (1 - 0.3 * Math.sqrt(u)) * pitch;
          this.pewF.set(sag, 1.5);
          this.pewLowF.set(sag * 0.42, 1.2);
        }
        // Rough air: the noise itself flutters.
        this.pewRough += (Math.abs(w) - this.pewRough) * 0.05;
        const puff = w * (0.5 + this.pewRough);
        this.pewF.run(puff);
        this.pewLowF.run(puff);
        const e = Math.min(1, u * 14) * Math.exp(-3.6 * u) * (1 - u) * this.pewSize;
        y += (this.pewF.band * 3.4 + this.pewLowF.band * 3 + this.pewF.high * 0.2) * e;
        this.pewAt += 9 / sr;
        if (this.pewAt >= 1) {
          this.pewAt = 0;
          this.pews--;
          this.pewSize *= 0.86;
          this.pewTop *= 0.95;
        }
      }
      out[i] += y;
    }
  }
}
